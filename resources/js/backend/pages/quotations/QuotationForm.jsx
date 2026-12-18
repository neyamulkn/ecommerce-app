import { ArrowLeft, FileText } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import CommercialItemsTable, {
    emptyCommercialItem,
} from "@backend/components/finance/CommercialItemsTable";
import CommercialTotalsPanel from "@backend/components/finance/CommercialTotalsPanel";
import CurrencyBadge from "@backend/components/finance/CurrencyBadge";
import CurrencySelect from "@backend/components/input/CurrencySelect";
import StaffSelect from "@backend/components/input/StaffSelect";
import SalesRecipientSelector from "@backend/components/sales/SalesRecipientSelector";
import TextEditor from "@backend/components/text-editor/TextEditor";
import useCan from "@backend/hooks/useCan";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { ROUTES } from "@backend/lib/routes";
import { proposalService } from "@backend/services/proposalService";
import { quotationService } from "@backend/services/quotationService";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import {
    calculateCommercialTotals,
    validateCommercialItemDiscounts,
} from "@backend/utils/commercialCalc";
import {
    formatCurrency,
    getDefaultCurrencyCode,
} from "@backend/utils/currencyFormat";
import { customerDocument } from "@backend/utils/documentCurrency";
import { toastNotify } from "@backend/utils/toast";

import CustomerBillingCard from "../invoice/components/CustomerBillingCard";
import InvoiceFormActions from "../invoice/components/InvoiceFormActions";
import InvoiceNotesSection from "../invoice/components/InvoiceNotesSection";

function today() {
    return getAdminDateInputValue();
}

function addDays(date, days) {
    if (!date) return "";
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
}

function defaultValidUntil() {
    return addDays(today(), 7);
}

function inputClass(hasError = false) {
    return `w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${
        hasError
            ? "border-rose-300 focus:ring-rose-500/20"
            : "border-slate-200 focus:ring-cPrimary500/20"
    }`;
}

function Field({ label, required = false, error, className = "", children }) {
    return (
        <label className={`block text-sm font-medium text-slate-700 ${className}`}>
            <span>
                {label}
                {required ? (
                    <span className="text-rose-500" aria-hidden="true">
                        {" "}
                        *
                    </span>
                ) : null}
            </span>
            <div className="mt-1">{children}</div>
            {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
        </label>
    );
}

function initialState() {
    return {
        sourceType: "customer",
        sourceId: "",
        customerId: null,
        leadId: "",
        assignedTo: "",
        assignedStaff: null,
        billing: { billing_name: "", billing_email: "", billing_phone: "", billing_address: "" },
        subject: "",
        content: "",
        moduleKey: "general",
        referenceNo: "",
        quotationDate: today(),
        validUntil: defaultValidUntil(),
        serviceDate: "",
        currency: getDefaultCurrencyCode(),
        exchangeRate: 1,
        exchangeRateDate: "",
        businessCurrency: getDefaultCurrencyCode(),
        items: [emptyCommercialItem()],
        totals: {
            discount_type: "fixed",
            discount_value: 0,
            tax_type: "fixed",
            tax_value: 0,
            additional_charge: 0,
            round_off: 0,
        },
        internalNote: "",
        terms: "",
    };
}

export default function QuotationForm() {
    const { id: quotationId = null } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const can = useCan();
    const formRef = useRef(null);
    const prefillRequestRef = useRef(null);
    const isEdit = Boolean(quotationId);
    const proposalId = isEdit ? null : searchParams.get("proposal_id");
    const profileCustomerId = isEdit || proposalId ? null : searchParams.get("customer_id");
    const profileLeadId = isEdit || proposalId ? null : searchParams.get("lead_id");
    const profileSourceType = profileCustomerId ? "customer" : profileLeadId ? "lead" : null;
    const profileSourceId = profileCustomerId || profileLeadId;
    const recipientLocked = Boolean(
        profileSourceId &&
            (searchParams.get("lock_recipient") === "1" ||
                searchParams.get("lock_customer") === "1")
    );
    const profileRecipientPrefillRef = useRef(null);
    const documentLabel = "Quotation";
    const service = quotationService;
    const listRoute = ROUTES.quotation.list;
    const [form, setForm] = useState(initialState());
    const [quotationMeta, setQuotationMeta] = useState(null);
    const [catalogProviders, setCatalogProviders] = useState([]);
    const [formDefaults, setFormDefaults] = useState({ validity_days: 7, terms: "" });
    const [leadAvailable, setLeadAvailable] = useState(false);
    const [optionsLoaded, setOptionsLoaded] = useState(false);
    const [loading, setLoading] = useState(isEdit || Boolean(proposalId));
    const [saving, setSaving] = useState(false);
    const [resolvingRecipient, setResolvingRecipient] = useState(false);
    const [errors, setErrors] = useState([]);


    const patch = useCallback((next) => setForm((current) => ({ ...current, ...next })), []);
    const onCancel = useCallback(() => {
        if (proposalId) {
            navigate(ROUTES.proposal.details(proposalId));
            return;
        }

        if (recipientLocked && profileSourceType === "customer") {
            navigate(ROUTES.customers.profile(profileSourceId));
            return;
        }

        if (recipientLocked && profileSourceType === "lead") {
            navigate(`/admin/crm/leads/${profileSourceId}`);
            return;
        }

        navigate(listRoute);
    }, [listRoute, navigate, profileSourceId, profileSourceType, proposalId, recipientLocked]);
    const changeTotals = useCallback((field, value) => {
        setForm((current) => ({
            ...current,
            totals: { ...current.totals, [field]: value },
        }));
    }, []);
    const validationDependency = `${loading}:${form.items.length}`;
    const {
        errors: fieldErrors,
        setErrors: setFieldErrors,
        validateAllInputs,
    } = useValidatorHook(formRef, validationDependency);
    const fieldError = useCallback(
        (name) => {
            const messages = fieldErrors[name];
            return Array.isArray(messages) ? messages[0] : messages;
        },
        [fieldErrors]
    );

    useEffect(() => {
        const controller = new AbortController();
        service
            .options({ signal: controller.signal })
            .then((data) => {
                const defaults = { validity_days: 7, terms: "", ...(data.form_defaults || {}) };
                setCatalogProviders(data.catalog_providers || []);
                const businessCurrency = (data.currency_options || []).find(
                    (option) => option.is_base
                )?.value;
                setLeadAvailable(Boolean(data.lead_source_available));
                setFormDefaults(defaults);
                if (!isEdit) {
                    setForm((current) => ({
                        ...current,
                        currency: businessCurrency || current.currency,
                        validUntil: addDays(current.quotationDate, defaults.validity_days),
                        terms: current.terms || defaults.terms,
                    }));
                }
            })
            .catch((error) => {
                if (error.code !== "ERR_CANCELED") {
                    setLeadAvailable(false);
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setOptionsLoaded(true);
            });

        return () => controller.abort();
    }, [isEdit, service]);

    useEffect(() => {
        if (!isEdit || !optionsLoaded) return;

        let active = true;
        setLoading(true);

        service
            .show(quotationId)
            .then((record) => {
                const quotation = customerDocument(record);
                if (!active) return;

                const sourceType =
                    quotation.customer_type === "lead" && leadAvailable
                        ? "lead"
                        : quotation.customer_type === "existing"
                          ? "customer"
                          : "walk_in";
                setForm({
                    sourceType,
                    sourceId:
                        sourceType === "lead"
                            ? String(quotation.lead_id || "")
                            : sourceType === "customer"
                              ? String(quotation.customer_id || "")
                              : "",
                    customerId: sourceType === "customer" ? quotation.customer_id : null,
                    leadId: sourceType === "lead" ? String(quotation.lead_id || "") : "",
                    assignedTo: quotation.assigned_to ? String(quotation.assigned_to) : "",
                    assignedStaff: quotation.assignee || null,
                    billing: {
                        billing_name: quotation.billing_name || "",
                        billing_email: quotation.billing_email || "",
                        billing_phone: quotation.billing_phone || "",
                        billing_address: quotation.billing_address || "",
                    },
                    subject: quotation.subject || "",
                    content: quotation.content || "",
                    moduleKey: quotation.module_key || "general",
                    referenceNo: quotation.reference_no || "",
                    quotationDate: quotation.issue_date || today(),
                    validUntil: quotation.expiry_date || "",
                    serviceDate: quotation.service_date || "",
                    currency: quotation.currency || getDefaultCurrencyCode(),
                    exchangeRate: quotation.currency_snapshot?.rate || 1,
                    exchangeRateDate: quotation.currency_snapshot?.date || "",
                    businessCurrency: quotation.currency_snapshot?.base_currency || getDefaultCurrencyCode(),
                    items: quotation.items?.length
                        ? quotation.items.map((item) => ({
                              title: item.title,
                              description: item.description,
                              quantity: item.quantity,
                              unit: item.unit || "Item",
                              unit_price: item.unit_price,
                              discount_type: item.discount_type || "fixed",
                              discount_value: item.discount_value || 0,
                              tax_type: "percentage",
                              tax_value: 0,
                              source_type: item.source_type || null,
                              source_id: item.source_id || null,
                          }))
                        : [emptyCommercialItem()],
                    totals: {
                        discount_type: quotation.discount_type || "fixed",
                        discount_value: quotation.discount_value || 0,
                        tax_type: quotation.tax_type || "fixed",
                        tax_value: quotation.tax_value || 0,
                        additional_charge: quotation.additional_charge || 0,
                        round_off: quotation.round_off || 0,
                    },
                    internalNote: quotation.internal_note || "",
                    terms: quotation.terms || "",
                });
                setQuotationMeta(quotation);
            })
            .catch((err) => {
                toastNotify.error(
                    err.response?.data?.message || `Unable to load ${documentLabel.toLowerCase()}.`
                );
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [documentLabel, quotationId, isEdit, leadAvailable, optionsLoaded, service]);

    useEffect(() => {
        if (isEdit || !optionsLoaded || !proposalId) return;

        let active = true;
        setLoading(true);
        proposalService
            .show(proposalId)
            .then((record) => {
                const proposal = customerDocument(record);
                if (!active) return;

                const sourceType =
                    proposal.customer_type === "lead" && leadAvailable
                        ? "lead"
                        : proposal.customer_type === "existing"
                          ? "customer"
                          : "walk_in";

                setForm((current) => ({
                    ...current,
                    sourceType,
                    sourceId:
                        sourceType === "lead"
                            ? String(proposal.lead_id || "")
                            : sourceType === "customer"
                              ? String(proposal.customer_id || "")
                              : "",
                    customerId: sourceType === "customer" ? proposal.customer_id : null,
                    leadId: sourceType === "lead" ? String(proposal.lead_id || "") : "",
                    assignedTo: proposal.assigned_to ? String(proposal.assigned_to) : "",
                    assignedStaff: proposal.assignee || null,
                    billing: {
                        billing_name: proposal.billing_name || "",
                        billing_email: proposal.billing_email || "",
                        billing_phone: proposal.billing_phone || "",
                        billing_address: proposal.billing_address || "",
                    },
                    subject: proposal.title || "",
                    content: proposal.content || "",
                    moduleKey: proposal.module_key || "general",
                    referenceNo: proposal.proposal_no || "",
                    serviceDate: proposal.expected_start_date || "",
                    currency: proposal.currency || current.currency,
                    exchangeRate: proposal.currency_snapshot?.rate || 1,
                    exchangeRateDate: proposal.currency_snapshot?.date || "",
                    businessCurrency: proposal.currency_snapshot?.base_currency || getDefaultCurrencyCode(),
                    items: [emptyCommercialItem()],
                    totals: {
                        discount_type: "fixed",
                        discount_value: 0,
                        tax_type: "fixed",
                        tax_value: 0,
                        additional_charge: 0,
                        round_off: 0,
                    },
                    internalNote: proposal.internal_note || "",
                    terms: proposal.terms || current.terms,
                }));
            })
            .catch((error) => {
                toastNotify.error(error.response?.data?.message || "Unable to load proposal.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [isEdit, leadAvailable, optionsLoaded, proposalId]);

    useEffect(() => () => prefillRequestRef.current?.abort(), []);

    const changeSourceType = (nextType) => {
        prefillRequestRef.current?.abort();
        setResolvingRecipient(false);
        patch({
            sourceType: nextType,
            sourceId: "",
            customerId: null,
            leadId: "",
            billing: {
                billing_name: "",
                billing_email: "",
                billing_phone: "",
                billing_address: "",
            },
        });
    };

    const resolveSourceId = useCallback((nextId, sourceType) => {
        prefillRequestRef.current?.abort();
        patch({ sourceType, sourceId: nextId, customerId: null, leadId: "" });
        if (!nextId) {
            setResolvingRecipient(false);
            return;
        }

        const controller = new AbortController();
        prefillRequestRef.current = controller;
        setResolvingRecipient(true);
        quotationService
            .prefill({ source_type: sourceType, source_id: nextId }, { signal: controller.signal })
            .then((resolved) => {
                setForm((current) => {
                    if (
                        current.sourceType !== sourceType ||
                        String(current.sourceId) !== String(nextId)
                    ) {
                        return current;
                    }

                    return {
                        ...current,
                        customerId: sourceType === "customer" ? resolved.customer_id : null,
                        assignedTo:
                            resolved.assigned_to
                                ? String(resolved.assigned_to)
                                : current.assignedTo,
                        assignedStaff:
                            resolved.assigned_to
                                ? resolved.assigned_staff || null
                                : current.assignedStaff,
                        leadId: sourceType === "lead" ? String(resolved.lead_id || nextId) : "",
                        billing: {
                            billing_name: resolved.billing_name || "",
                            billing_email: resolved.billing_email || "",
                            billing_phone: resolved.billing_phone || "",
                            billing_address: resolved.billing_address || "",
                        },
                        items: resolved.items?.length ? resolved.items : current.items,
                    };
                });
            })
            .catch((err) => {
                if (!controller.signal.aborted) {
                    toastNotify.error(
                        err.response?.data?.message || "Unable to load the selected recipient."
                    );
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setResolvingRecipient(false);
            });
    }, [patch]);

    const changeSourceId = useCallback(
        (nextId) => resolveSourceId(nextId, form.sourceType),
        [form.sourceType, resolveSourceId]
    );

    useEffect(() => {
        if (!profileSourceId || !profileSourceType) return;

        const prefillKey = `${profileSourceType}:${profileSourceId}`;
        if (profileRecipientPrefillRef.current === prefillKey) return;

        profileRecipientPrefillRef.current = prefillKey;
        resolveSourceId(String(profileSourceId), profileSourceType);
    }, [profileSourceId, profileSourceType, resolveSourceId]);

    const previewTotals = useMemo(
        () =>
            calculateCommercialTotals(form.items, form.totals.additional_charge, {
                discountType: form.totals.discount_type,
                discountValue: form.totals.discount_value,
                taxType: form.totals.tax_type,
                taxValue: form.totals.tax_value,
                roundOff: form.totals.round_off,
            }),
        [form.items, form.totals]
    );

    const buildPayload = (action) => ({
        currency: form.currency,
        exchange_rate: form.exchangeRate || null,
        exchange_rate_date: form.exchangeRateDate || today(),
        customer_type: form.sourceType === "customer" ? "existing" : form.sourceType,
        customer_id: form.sourceType === "customer" ? form.customerId : null,
        lead_id: form.sourceType === "lead" ? form.leadId || null : null,
        assigned_to: form.assignedTo || null,
        billing_name: form.billing.billing_name,
        billing_email: form.billing.billing_email,
        billing_phone: form.billing.billing_phone,
        billing_address: form.billing.billing_address,
        subject: form.subject || null,
        content: form.content || null,
        module_key: form.moduleKey,
        reference_no: form.referenceNo,
        quotation_date: form.quotationDate,
        expiry_date: form.validUntil || null,
        service_date: form.serviceDate || null,
        items: form.items.map((item) => ({
            title: item.title,
            description: item.description || null,
            quantity: Number(item.quantity || 0),
            unit: item.unit || "Item",
            unit_price: Number(item.unit_price || 0),
            discount_type: item.discount_type || "fixed",
            discount_value: Number(item.discount_value || 0),
            tax_type: "percentage",
            tax_value: 0,
            source_type: item.source_type || null,
            source_id: item.source_id || null,
        })),
        discount_type: form.totals.discount_type,
        discount_value: Number(form.totals.discount_value || 0),
        tax_type: form.totals.tax_type,
        tax_value: Number(form.totals.tax_value || 0),
        additional_charge: Number(form.totals.additional_charge || 0),
        round_off: Number(form.totals.round_off || 0),
        action,
        internal_note: form.internalNote,
        terms: form.terms,
    });

    const submit = async (action) => {
        setErrors([]);

        const inputErrors = validateAllInputs();
        if (Object.keys(inputErrors).length) {
            setErrors(Object.values(inputErrors).flat());
            toastNotify.warning("Please fix the highlighted fields.");
            return;
        }

        const financialErrors = validateCommercialItemDiscounts(form.items);
        const discountValue = Number(form.totals.discount_value || 0);
        const discountAmount =
            form.totals.discount_type === "percentage"
                ? (previewTotals.lineTotal * discountValue) / 100
                : discountValue;

        if (
            (form.totals.discount_type === "percentage" && discountValue > 100) ||
            discountAmount > previewTotals.lineTotal
        ) {
            financialErrors.push(
                form.totals.discount_type === "percentage"
                    ? "Discount percentage cannot exceed 100%."
                    : "Additional discount cannot exceed the quotation item total."
            );
        }
        if (form.totals.tax_type === "percentage" && Number(form.totals.tax_value || 0) > 100) {
            financialErrors.push("Tax percentage cannot exceed 100%.");
        }

        if (financialErrors.length > 0) {
            setErrors(financialErrors);
            return;
        }

        setSaving(true);

        try {
            const payload = buildPayload(action);
            const saved = isEdit
                ? await service.update(quotationId, payload)
                : proposalId
                  ? await proposalService.createQuotation(proposalId, payload)
                  : await service.create(payload);
            const documentNo = saved.quotation_no;
            toastNotify.success(
                isEdit
                    ? `${documentLabel} ${documentNo} updated successfully.`
                    : `${documentNo} created · ${formatCurrency(saved.total, saved.currency)}`
            );
            navigate(ROUTES.quotation.details(saved.id), { replace: true });
        } catch (err) {
            if (err.response?.status === 422) {
                const responseErrors = err.response.data?.errors || {};
                const messages = Object.values(responseErrors).flatMap((value) =>
                    Array.isArray(value) ? value : [value]
                );
                setFieldErrors(responseErrors);
                setErrors(
                    messages.length
                        ? messages
                        : [err.response.data?.message || "Please review the form and try again."]
                );
            } else {
                setErrors([
                    err.response?.data?.message ||
                        err.message ||
                        `Unable to save ${documentLabel.toLowerCase()}.`,
                ]);
            }
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">
                Loading {documentLabel.toLowerCase()}...
            </div>
        );
    }

    return (
        <div className="min-h-screen">
            <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <header className="flex items-start gap-3">
                    <button
                        onClick={onCancel}
                        className="mt-1 rounded-lg border bg-white p-2 text-slate-600"
                        title={`Back to ${documentLabel.toLowerCase()}s`}
                    >
                        <ArrowLeft size={16} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">
                            {isEdit ? quotationMeta?.quotation_no : "New Quotation"}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Prepare the final commercial offer; after acceptance the system opens
                            only the relevant order or invoice action.
                        </p>
                    </div>
                </header>
            </div>

            {errors.length ? (
                <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    <ul className="list-inside list-disc">
                        {errors.map((message, index) => (
                            <li key={index}>{message}</li>
                        ))}
                    </ul>
                </div>
            ) : null}

            <form
                ref={formRef}
                noValidate
                onSubmit={(event) => event.preventDefault()}
                className="space-y-5"
            >
                <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                        <SalesRecipientSelector
                            disabled={saving || resolvingRecipient || recipientLocked}
                            leadAvailable={leadAvailable}
                            mode={form.sourceType}
                            value={form.sourceId}
                            onModeChange={changeSourceType}
                            onRecordChange={changeSourceId}
                        />
                        {recipientLocked ? (
                            <p className="mt-2 text-xs font-medium text-slate-500">
                                {profileSourceType === "lead" ? "Lead" : "Customer"} is fixed from
                                the related profile for this quotation.
                            </p>
                        ) : null}
                        <input
                            type="hidden"
                            name="source_type"
                            required
                            value={form.sourceType}
                            readOnly
                        />
                        <input type="hidden" name="source_id" value={form.sourceId} readOnly />
                        <input
                            type="hidden"
                            name="customer_id"
                            required={form.sourceType === "customer"}
                            value={form.customerId || ""}
                            readOnly
                        />
                        <input
                            type="hidden"
                            name="lead_id"
                            required={form.sourceType === "lead"}
                            value={form.leadId}
                            readOnly
                        />
                        {fieldError("customer_id") ? (
                            <p className="mt-1 text-xs text-rose-600">
                                {fieldError("customer_id")}
                            </p>
                        ) : null}
                        {fieldError("lead_id") ? (
                            <p className="mt-1 text-xs text-rose-600">{fieldError("lead_id")}</p>
                        ) : null}
                        <CustomerBillingCard
                            billing={form.billing}
                            errors={fieldErrors}
                            disabled={resolvingRecipient}
                            onChange={(billing) => patch({ billing })}
                        />
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h3 className="text-sm font-bold text-slate-900">
                                    {documentLabel} Information
                                </h3>
                                <p className="mt-1 text-xs text-slate-500">
                                    Describe the offer, service timeline, validity, and customer
                                    reference.
                                </p>
                            </div>
                            <CurrencyBadge label="Default Currency" />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label="Quotation Subject"
                                error={fieldError("subject")}
                                className="sm:col-span-2"
                            >
                                <input
                                    name="subject"
                                    maxLength={255}
                                    value={form.subject}
                                    className={inputClass(fieldError("subject"))}
                                    placeholder="Enter a clear subject for this quotation"
                                    onChange={(event) => patch({ subject: event.target.value })}
                                />
                                <p className="mt-1 text-[11px] text-slate-400">
                                    Optional—if blank, the first quotation item becomes the subject
                                    automatically.
                                </p>
                            </Field>
                            <Field
                                label={`${documentLabel} Date`}
                                required
                                error={fieldError("quotation_date")}
                            >
                                <input
                                    type="date"
                                    name="quotation_date"
                                    required
                                    value={form.quotationDate}
                                    className={inputClass(fieldError("quotation_date"))}
                                    onChange={(event) => {
                                        const quotationDate = event.target.value;
                                        patch({
                                            quotationDate,
                                            validUntil: addDays(
                                                quotationDate,
                                                formDefaults.validity_days
                                            ),
                                            serviceDate:
                                                form.serviceDate >= quotationDate
                                                    ? form.serviceDate
                                                    : "",
                                        });
                                    }}
                                />
                            </Field>
                            <Field label="Valid Until" error={fieldError("expiry_date")}>
                                <input
                                    type="date"
                                    name="expiry_date"
                                    min={form.quotationDate}
                                    value={form.validUntil}
                                    className={inputClass(fieldError("expiry_date"))}
                                    onChange={(event) => patch({ validUntil: event.target.value })}
                                />
                            </Field>

                            <CurrencySelect label="Currency" value={form.currency} isCloseable={false} showExchangeRate exchangeRateError={fieldError("exchange_rate")} exchangeRate={form.exchangeRate} businessCurrency={form.businessCurrency} rateDate={form.exchangeRateDate} onChange={(currency) => setForm((current) => ({ ...current, currency, exchangeRateDate: today() }))} onExchangeRateChange={(exchangeRate, exchangeRateDate = today()) => setForm((current) => ({ ...current, exchangeRate, exchangeRateDate }))} />
                            <Field
                                label="Customer Reference / PO No."
                                error={fieldError("reference_no")}
                            >
                                <input
                                    name="reference_no"
                                    maxLength={120}
                                    value={form.referenceNo}
                                    className={inputClass(fieldError("reference_no"))}
                                    placeholder="RFQ, enquiry or external reference"
                                    onChange={(event) => patch({ referenceNo: event.target.value })}
                                />
                            </Field>
                            <Field label="Expected Service Date" error={fieldError("service_date")}>
                                <input
                                    type="date"
                                    name="service_date"
                                    min={form.quotationDate}
                                    value={form.serviceDate}
                                    className={inputClass(fieldError("service_date"))}
                                    onChange={(event) => patch({ serviceDate: event.target.value })}
                                />
                                <p className="mt-1 text-[11px] text-slate-400">
                                    Optional departure, appointment, delivery, or service date.
                                </p>
                            </Field>
                            <Field label="Assigned To" error={fieldError("assigned_to")}>
                                <StaffSelect
                                    value={form.assignedTo}
                                    initialStaff={form.assignedStaff}
                                    disabled={saving}
                                    portal
                                    onChange={(assignedTo, assignedStaff) =>
                                        patch({ assignedTo, assignedStaff })
                                    }
                                />
                            </Field>
                        </div>
                    </div>
                </div>
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-start gap-3">
                        <span className="rounded-lg bg-violet-50 p-2 text-violet-600">
                            <FileText size={18} />
                        </span>
                        <div>
                            <h2 className="font-bold text-slate-900">Quotation Details</h2>
                            <p className="mt-1 text-xs text-slate-500">
                                Optionally add an introduction, service scope, or special details for
                                the customer.
                            </p>
                        </div>
                    </div>
                    <TextEditor
                        content={form.content}
                        handleContentChange={(_field, content) => patch({ content })}
                    />
                    {fieldError("content") ? (
                        <p className="mt-2 text-xs text-rose-600">{fieldError("content")}</p>
                    ) : null}
                </section>

                <div>
                    <div className="mb-3">
                        <h3 className="text-sm font-bold text-slate-900">{documentLabel} Items</h3>
                        <p className="mt-1 text-xs text-slate-500">
                            Choose from your catalogs or add a custom item. Prices remain editable.
                        </p>
                    </div>
                    <CommercialItemsTable
                        items={form.items}
                        providers={catalogProviders}
                        addActionDisabled={!optionsLoaded}
                        catalogEndpoint="/quotations/catalog-items"
                        contextParams={form.leadId ? { lead_id: form.leadId } : {}}
                        contextLabel="related service"
                        documentLabel="Quotation"
                        errors={fieldErrors}
                        currency={form.currency}
                        onChange={(items) => patch({ items })}
                    />
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="lg:col-span-7">
                        <InvoiceNotesSection
                            internalNote={form.internalNote}
                            terms={form.terms}
                            showAttachments={false}
                            showTerms
                            showCustomerNote={false}
                            internalNoteOptional
                            richTerms
                            termsSettingsUrl={
                                can("finance-settings") && can("finance-settings-edit")
                                    ? `${ROUTES.financeSettings}?document=quotation`
                                    : ""
                            }
                            onChange={(next) => patch(next)}
                        />
                    </div>

                    <div className="space-y-5 lg:col-span-5">
                        <CommercialTotalsPanel
                            totals={previewTotals}
                            additionalCharge={form.totals.additional_charge}
                            adjustments={form.totals}
                            showRoundOff={false}
                            currency={form.currency}
                            businessCurrency={form.businessCurrency}
                            exchangeRate={form.exchangeRate}
                            onAdditionalChargeChange={(value) =>
                                changeTotals("additional_charge", value)
                            }
                            onAdjustmentChange={changeTotals}
                        />
                    </div>
                </div>

                <InvoiceFormActions
                    saving={saving}
                    onSaveDraft={() => submit("draft")}
                    onSaveAndIssue={() => submit("issue")}
                    issueLabel="Save & Send"
                />
            </form>
        </div>
    );
}
