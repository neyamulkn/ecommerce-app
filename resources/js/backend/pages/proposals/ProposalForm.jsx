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
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import {
    calculateCommercialTotals,
    validateCommercialItemDiscounts,
} from "@backend/utils/commercialCalc";
import { getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { customerDocument } from "@backend/utils/documentCurrency";
import { toastNotify } from "@backend/utils/toast";

import CustomerBillingCard from "../invoice/components/CustomerBillingCard";
import InvoiceFormActions from "../invoice/components/InvoiceFormActions";
import InvoiceNotesSection from "../invoice/components/InvoiceNotesSection";

const today = () => getAdminDateInputValue();
const addDays = (date, days) => {
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
};
const emptyBilling = {
    billing_name: "",
    billing_email: "",
    billing_phone: "",
    billing_address: "",
};
const hasRichContent = (value) => {
    const html = String(value || "");
    const text = html
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .trim();
    return Boolean(text || /<img\b/i.test(html));
};

function initialState() {
    return {
        sourceType: "customer",
        sourceId: "",
        customerId: null,
        leadId: "",
        assignedTo: "",
        assignedStaff: null,
        billing: emptyBilling,
        title: "",
        content: "",
        referenceNo: "",
        proposalDate: today(),
        validUntil: addDays(today(), 14),
        expectedStartDate: "",
        includePricing: false,
        currency: getDefaultCurrencyCode(),
        exchangeRate: 1,
        exchangeRateDate: "",
        businessCurrency: getDefaultCurrencyCode(),
        items: [emptyCommercialItem()],
        totals: {
            discount_type: "fixed",
            discount_value: 0,
            tax_type: "percentage",
            tax_value: 0,
            additional_charge: 0,
        },
        internalNote: "",
        terms: "",
    };
}

function Field({ label, required = false, error, className = "", hint, children }) {
    return (
        <label className={`block text-sm font-medium text-slate-700 ${className}`}>
            <span>
                {label}
                {required ? <span className="text-rose-500"> *</span> : null}
            </span>
            <div className="mt-1">{children}</div>
            {hint ? <p className="mt-1 text-[11px] text-slate-400">{hint}</p> : null}
            {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
        </label>
    );
}

const inputClass = (error) =>
    `w-full rounded-lg border bg-white px-3 py-2 text-sm outline-none focus:ring-2 ${error ? "border-rose-300 focus:ring-rose-500/20" : "border-slate-200 focus:ring-cPrimary500/20"}`;

export default function ProposalForm() {
    const { id = null } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const can = useCan();
    const formRef = useRef(null);
    const prefillRequestRef = useRef(null);
    const isEdit = Boolean(id);
    const profileCustomerId = isEdit ? null : searchParams.get("customer_id");
    const profileLeadId = isEdit ? null : searchParams.get("lead_id");
    const profileSourceType = profileCustomerId ? "customer" : profileLeadId ? "lead" : null;
    const profileSourceId = profileCustomerId || profileLeadId;
    const recipientLocked = Boolean(
        profileSourceId &&
        (searchParams.get("lock_recipient") === "1" || searchParams.get("lock_customer") === "1")
    );
    const profileRecipientPrefillRef = useRef(null);
    const [form, setForm] = useState(initialState());
    const [proposalMeta, setProposalMeta] = useState(null);
    const [catalogProviders, setCatalogProviders] = useState([]);
    const [formDefaults, setFormDefaults] = useState({ validity_days: 14, terms: "" });
    const [leadAvailable, setLeadAvailable] = useState(false);
    const [optionsLoaded, setOptionsLoaded] = useState(false);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [resolvingRecipient, setResolvingRecipient] = useState(false);
    const [pageErrors, setPageErrors] = useState([]);

    const patch = useCallback((next) => setForm((current) => ({ ...current, ...next })), []);
    const onCancel = useCallback(() => {
        if (recipientLocked && profileSourceType === "customer") {
            navigate(ROUTES.customers.profile(profileSourceId));
            return;
        }

        if (recipientLocked && profileSourceType === "lead") {
            navigate(`/admin/crm/leads/${profileSourceId}`);
            return;
        }

        navigate(ROUTES.proposal.list);
    }, [navigate, profileSourceId, profileSourceType, recipientLocked]);
    const {
        errors: fieldErrors,
        setErrors: setFieldErrors,
        validateAllInputs,
    } = useValidatorHook(formRef, `${loading}:${form.items.length}`);
    const fieldError = useCallback(
        (name) => (Array.isArray(fieldErrors[name]) ? fieldErrors[name][0] : fieldErrors[name]),
        [fieldErrors]
    );

    useEffect(() => {
        const controller = new AbortController();
        proposalService
            .options({ signal: controller.signal })
            .then((data) => {
                setCatalogProviders(data.catalog_providers || []);
                const businessCurrency = (data.currency_options || []).find(
                    (option) => option.is_base
                )?.value;
                setLeadAvailable(Boolean(data.lead_source_available));
                const defaults = { validity_days: 14, terms: "", ...(data.form_defaults || {}) };
                setFormDefaults(defaults);
                if (!isEdit) {
                    setForm((current) => ({
                        ...current,
                        currency: businessCurrency || current.currency,
                        validUntil: addDays(current.proposalDate, defaults.validity_days),
                        terms: current.terms || defaults.terms,
                    }));
                }
            })
            .catch(() => {
                setLeadAvailable(false);
            })
            .finally(() => {
                if (!controller.signal.aborted) setOptionsLoaded(true);
            });
        return () => controller.abort();
    }, [isEdit]);

    useEffect(() => {
        if (!isEdit || !optionsLoaded) return;
        let active = true;
        proposalService
            .show(id)
            .then((record) => {
                const proposal = customerDocument(record);
                if (!active) return;
                if (proposal.status !== "draft") {
                    toastNotify.error(
                        "Only draft proposals can be edited. Create a revision from the details page."
                    );
                    navigate(ROUTES.proposal.details(id), { replace: true });
                    return;
                }
                setProposalMeta(proposal);
                const sourceType =
                    proposal.customer_type === "lead" && leadAvailable
                        ? "lead"
                        : proposal.customer_type === "walk_in"
                          ? "walk_in"
                          : "customer";
                setForm({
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
                    title: proposal.title || "",
                    content: proposal.content || "",
                    referenceNo: proposal.reference_no || "",
                    proposalDate: proposal.proposal_date || today(),
                    validUntil: proposal.expiry_date || "",
                    expectedStartDate: proposal.expected_start_date || "",
                    includePricing: Boolean(proposal.items?.length),
                    currency: proposal.currency || getDefaultCurrencyCode(),
                    exchangeRate: proposal.currency_snapshot?.rate || 1,
                    exchangeRateDate: proposal.currency_snapshot?.date || "",
                    businessCurrency: proposal.currency_snapshot?.base_currency || getDefaultCurrencyCode(),
                    items: proposal.items?.length
                        ? proposal.items.map((item) => ({
                              title: item.title,
                              description: item.description || "",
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
                        discount_type: proposal.discount_type || "fixed",
                        discount_value: proposal.discount_value || 0,
                        tax_type: proposal.tax_type || "percentage",
                        tax_value: proposal.tax_value || 0,
                        additional_charge: proposal.additional_charge || 0,
                    },
                    internalNote: proposal.internal_note || "",
                    terms: proposal.terms || "",
                });
            })
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || "Unable to load proposal.")
            )
            .finally(() => active && setLoading(false));
        return () => {
            active = false;
        };
    }, [id, isEdit, leadAvailable, navigate, optionsLoaded]);

    useEffect(() => () => prefillRequestRef.current?.abort(), []);

    const previewTotals = useMemo(
        () =>
            calculateCommercialTotals(form.items, form.totals.additional_charge, {
                discountType: form.totals.discount_type,
                discountValue: form.totals.discount_value,
                taxType: form.totals.tax_type,
                taxValue: form.totals.tax_value,
            }),
        [form.items, form.totals]
    );

    const changeSourceType = (sourceType) => {
        prefillRequestRef.current?.abort();
        setResolvingRecipient(false);
        patch({
            sourceType,
            sourceId: "",
            customerId: null,
            leadId: "",
            billing: emptyBilling,
        });
    };
    const resolveSourceId = useCallback(
        (sourceId, sourceType) => {
            prefillRequestRef.current?.abort();
            patch({ sourceType, sourceId, customerId: null, leadId: "" });
            if (!sourceId) {
                setResolvingRecipient(false);
                return;
            }

            const controller = new AbortController();
            prefillRequestRef.current = controller;
            setResolvingRecipient(true);
            proposalService
                .prefill(
                    { source_type: sourceType, source_id: sourceId },
                    { signal: controller.signal }
                )
                .then((resolved) =>
                    setForm((current) => {
                        if (
                            current.sourceType !== sourceType ||
                            String(current.sourceId) !== String(sourceId)
                        ) {
                            return current;
                        }

                        return {
                            ...current,
                            customerId: sourceType === "customer" ? resolved.customer_id : null,
                            assignedTo: resolved.assigned_to
                                ? String(resolved.assigned_to)
                                : current.assignedTo,
                            assignedStaff: resolved.assigned_to
                                ? resolved.assigned_staff || null
                                : current.assignedStaff,
                            leadId:
                                sourceType === "lead" ? String(resolved.lead_id || sourceId) : "",
                            billing: {
                                billing_name: resolved.billing_name || "",
                                billing_email: resolved.billing_email || "",
                                billing_phone: resolved.billing_phone || "",
                                billing_address: resolved.billing_address || "",
                            },
                        };
                    })
                )
                .catch((error) => {
                    if (!controller.signal.aborted) {
                        toastNotify.error(
                            error.response?.data?.message || "Unable to load recipient."
                        );
                    }
                })
                .finally(() => {
                    if (!controller.signal.aborted) setResolvingRecipient(false);
                });
        },
        [patch]
    );

    const changeSourceId = useCallback(
        (sourceId) => resolveSourceId(sourceId, form.sourceType),
        [form.sourceType, resolveSourceId]
    );

    useEffect(() => {
        if (!profileSourceId || !profileSourceType) return;

        const prefillKey = `${profileSourceType}:${profileSourceId}`;
        if (profileRecipientPrefillRef.current === prefillKey) return;

        profileRecipientPrefillRef.current = prefillKey;
        resolveSourceId(String(profileSourceId), profileSourceType);
    }, [profileSourceId, profileSourceType, resolveSourceId]);

    const payload = (action) => ({
        customer_type: form.sourceType === "customer" ? "existing" : form.sourceType,
        customer_id: form.sourceType === "customer" ? form.customerId : null,
        ...form.billing,
        lead_id: form.sourceType === "lead" ? form.leadId || null : null,
        assigned_to: form.assignedTo || null,
        reference_no: form.referenceNo || null,
        title: form.title,
        content: form.content,
        currency: form.currency,
        exchange_rate: form.exchangeRate || null,
        exchange_rate_date: form.exchangeRateDate || today(),
        proposal_date: form.proposalDate,
        expiry_date: form.validUntil,
        expected_start_date: form.expectedStartDate || null,
        items: form.includePricing ? form.items : [],
        discount_type: form.totals.discount_type,
        discount_value: form.includePricing ? Number(form.totals.discount_value || 0) : 0,
        tax_type: form.totals.tax_type,
        tax_value: form.includePricing ? Number(form.totals.tax_value || 0) : 0,
        additional_charge: form.includePricing ? Number(form.totals.additional_charge || 0) : 0,
        action,
        internal_note: form.internalNote || null,
        terms: form.terms || null,
    });

    const submit = async (action) => {
        setPageErrors([]);
        setFieldErrors({});
        if (Object.keys(validateAllInputs()).length > 0) return;
        if (!hasRichContent(form.content)) {
            setFieldErrors({ content: ["Add proposal content before saving."] });
            setPageErrors(["Add proposal content before saving."]);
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
                    : "Additional discount cannot exceed the proposal item total."
            );
        }
        if (form.totals.tax_type === "percentage" && Number(form.totals.tax_value || 0) > 100) {
            financialErrors.push("Tax percentage cannot exceed 100%.");
        }
        if (financialErrors.length) {
            setPageErrors(financialErrors);
            return;
        }
        setSaving(true);
        try {
            const saved = isEdit
                ? await proposalService.update(id, payload(action))
                : await proposalService.create(payload(action));
            toastNotify.success(
                action === "issue" ? "Proposal saved and marked sent." : "Proposal draft saved."
            );
            navigate(ROUTES.proposal.details(saved.id), { replace: true });
        } catch (error) {
            const errors = error.response?.data?.errors || {};
            setFieldErrors(errors);
            setPageErrors(
                Object.values(errors).flat().length
                    ? Object.values(errors).flat()
                    : [error.response?.data?.message || "Unable to save proposal."]
            );
            toastNotify.error(
                error.response?.data?.message || "Please review the highlighted fields."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading)
        return (
            <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">
                Loading proposal...
            </div>
        );

    return (
        <div className="min-h-screen">
            <header className="mb-6 flex items-start gap-3">
                <button
                    type="button"
                    onClick={onCancel}
                    title="Back to proposals"
                    className="mt-1 rounded-lg border border-slate-200 bg-white p-2 text-slate-600"
                >
                    <ArrowLeft size={16} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">
                        {isEdit ? proposalMeta?.proposal_no : "New Proposal"}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Explain the solution clearly, price it once, and send a customer-ready
                        proposal.
                    </p>
                </div>
            </header>
            {pageErrors.length ? (
                <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    <ul className="list-inside list-disc">
                        {pageErrors.map((message, index) => (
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
                <div className="grid items-start gap-5 lg:grid-cols-2">
                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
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
                                the related profile for this proposal.
                            </p>
                        ) : null}
                        <input
                            type="hidden"
                            name="customer_id"
                            required={form.sourceType === "customer"}
                            value={form.customerId || ""}
                            readOnly
                        />
                        {fieldError("customer_id") ? (
                            <p className="mt-1 text-xs text-rose-600">
                                {fieldError("customer_id")}
                            </p>
                        ) : null}
                        <input
                            type="hidden"
                            name="lead_id"
                            required={form.sourceType === "lead"}
                            value={form.leadId || ""}
                            readOnly
                        />
                        {fieldError("lead_id") ? (
                            <p className="mt-1 text-xs text-rose-600">{fieldError("lead_id")}</p>
                        ) : null}
                        <CustomerBillingCard
                            billing={form.billing}
                            disabled={resolvingRecipient}
                            errors={fieldErrors}
                            variant="recipient"
                            onChange={(billing) => patch({ billing })}
                        />
                        {resolvingRecipient ? (
                            <p className="mt-2 text-xs text-slate-400">
                                Loading recipient details...
                            </p>
                        ) : null}
                    </section>
                    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h2 className="font-bold text-slate-900">Proposal Information</h2>
                                <p className="mt-1 text-xs text-slate-500">
                                    Set the title, validity and customer reference.
                                </p>
                            </div>
                            <CurrencyBadge label="Default Currency" />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                label="Proposal Title"
                                required
                                error={fieldError("title")}
                                className="sm:col-span-2"
                                hint="Use an outcome-focused title the customer will immediately understand."
                            >
                                <input
                                    name="title"
                                    required
                                    maxLength={255}
                                    value={form.title}
                                    className={inputClass(fieldError("title"))}
                                    placeholder="Enter a clear title for this proposal"
                                    onChange={(event) => patch({ title: event.target.value })}
                                />
                            </Field>
                            <Field
                                label="Proposal Date"
                                required
                                error={fieldError("proposal_date")}
                            >
                                <input
                                    type="date"
                                    name="proposal_date"
                                    required
                                    value={form.proposalDate}
                                    className={inputClass(fieldError("proposal_date"))}
                                    onChange={(event) => {
                                        const proposalDate = event.target.value;
                                        patch({
                                            proposalDate,
                                            validUntil:
                                                form.validUntil >= proposalDate
                                                    ? form.validUntil
                                                    : addDays(
                                                          proposalDate,
                                                          formDefaults.validity_days
                                                      ),
                                        });
                                    }}
                                />
                            </Field>
                            <Field label="Valid Until" required error={fieldError("expiry_date")}>
                                <input
                                    type="date"
                                    name="expiry_date"
                                    required
                                    min={form.proposalDate}
                                    value={form.validUntil}
                                    className={inputClass(fieldError("expiry_date"))}
                                    onChange={(event) => patch({ validUntil: event.target.value })}
                                />
                            </Field>
                            <CurrencySelect label="Currency" value={form.currency} isCloseable={false} showExchangeRate exchangeRateError={fieldError("exchange_rate")} exchangeRate={form.exchangeRate} businessCurrency={form.businessCurrency} rateDate={form.exchangeRateDate} onChange={(currency) => setForm((current) => ({ ...current, currency, exchangeRateDate: today() }))} onExchangeRateChange={(exchangeRate, exchangeRateDate = today()) => setForm((current) => ({ ...current, exchangeRate, exchangeRateDate }))} />
                            <Field
                                label="Customer Reference / RFQ"
                                error={fieldError("reference_no")}
                            >
                                <input
                                    name="reference_no"
                                    maxLength={120}
                                    value={form.referenceNo}
                                    className={inputClass(fieldError("reference_no"))}
                                    placeholder="Enquiry, RFQ or external reference"
                                    onChange={(event) => patch({ referenceNo: event.target.value })}
                                />
                            </Field>
                            <Field
                                label="Expected Start Date"
                                error={fieldError("expected_start_date")}
                                hint="Optional planned start after approval."
                            >
                                <input
                                    type="date"
                                    name="expected_start_date"
                                    min={form.proposalDate}
                                    value={form.expectedStartDate}
                                    className={inputClass(fieldError("expected_start_date"))}
                                    onChange={(event) =>
                                        patch({ expectedStartDate: event.target.value })
                                    }
                                />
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
                    </section>
                </div>

                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="mb-4 flex items-start gap-3">
                        <span className="rounded-lg bg-violet-50 p-2 text-violet-600">
                            <FileText size={18} />
                        </span>
                        <div>
                            <h2 className="font-bold text-slate-900">
                                Proposal Content <span className="text-rose-500">*</span>
                            </h2>
                            <p className="mt-1 text-xs text-slate-500">
                                Build any proposal using headings, paragraphs, lists, links, tables
                                and images.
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

                <section>
                    {form.includePricing ? (
                        <>
                            <div className="mb-3">
                                <h2 className="font-bold text-slate-900">Proposal Items</h2>
                                <p className="mt-1 text-xs text-slate-500">
                                    Add services or products from an available catalog, or enter any
                                    custom item manually.
                                </p>
                            </div>
                            <CommercialItemsTable
                                items={form.items}
                                providers={catalogProviders}
                                addActionDisabled={!optionsLoaded}
                                catalogEndpoint="/proposals/catalog-items"
                                contextParams={form.leadId ? { lead_id: form.leadId } : {}}
                                contextLabel="related lead service"
                                documentLabel="Proposal"
                                errors={fieldErrors}
                                currency={form.currency}
                        exchangeRate={form.exchangeRate}
                                onChange={(items) => {
                                    if (items.length) {
                                        patch({ items });
                                        return;
                                    }

                                    setForm((current) => ({
                                        ...current,
                                        includePricing: false,
                                        items: [emptyCommercialItem()],
                                        totals: {
                                            ...current.totals,
                                            discount_value: 0,
                                            tax_value: 0,
                                            additional_charge: 0,
                                        },
                                    }));
                                }}
                            />
                        </>
                    ) : (
                        <div className="flex flex-col gap-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 className="font-bold text-slate-900">Pricing (Optional)</h2>
                                <p className="mt-1 text-xs text-slate-500">
                                    Add itemized pricing when this proposal includes a commercial
                                    offer. You can also save it without pricing.
                                </p>
                            </div>
                            <button
                                type="button"
                                title="Add pricing items to this proposal"
                                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-cPrimary500 px-4 text-sm font-semibold text-white transition hover:bg-cPrimary600"
                                onClick={() =>
                                    patch({
                                        includePricing: true,
                                        items: form.items.length
                                            ? form.items
                                            : [emptyCommercialItem()],
                                    })
                                }
                            >
                                Add Pricing
                            </button>
                        </div>
                    )}
                </section>

                <div className="grid gap-5 lg:grid-cols-12">
                    <div className={form.includePricing ? "lg:col-span-7" : "lg:col-span-12"}>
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
                                    ? `${ROUTES.financeSettings}?document=proposal`
                                    : ""
                            }
                            onChange={patch}
                        />
                    </div>
                    {form.includePricing ? (
                        <div className="lg:col-span-5">
                            <CommercialTotalsPanel
                                totals={previewTotals}
                                additionalCharge={form.totals.additional_charge}
                                adjustments={form.totals}
                                showRoundOff={false}
                                currency={form.currency}
                            businessCurrency={form.businessCurrency}
                            exchangeRate={form.exchangeRate}
                                onAdditionalChargeChange={(value) =>
                                    setForm((current) => ({
                                        ...current,
                                        totals: { ...current.totals, additional_charge: value },
                                    }))
                                }
                                onAdjustmentChange={(field, value) =>
                                    setForm((current) => ({
                                        ...current,
                                        totals: { ...current.totals, [field]: value },
                                    }))
                                }
                            />
                        </div>
                    ) : null}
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
