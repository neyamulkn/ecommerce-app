import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import CommercialItemsTable, {
    emptyCommercialItem,
} from "@backend/components/finance/CommercialItemsTable";
import CurrencySelect from "@backend/components/input/CurrencySelect";
import { usePaymentMethods } from "@backend/components/input/payment";
import useCan from "@backend/hooks/useCan";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { ROUTES } from "@backend/lib/routes";
import { invoiceService } from "@backend/services/invoiceService";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { validateCommercialItemDiscounts } from "@backend/utils/commercialCalc";
import { formatCurrency, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { customerDocument } from "@backend/utils/documentCurrency";
import { calculateInvoiceTotals } from "@backend/utils/invoiceCalc";
import { toastNotify } from "@backend/utils/toast";

import CustomerBillingCard from "./components/CustomerBillingCard";
import InvoiceFormActions from "./components/InvoiceFormActions";
import InvoiceNotesSection from "./components/InvoiceNotesSection";
import InvoicePaymentSection from "./components/InvoicePaymentSection";
import InvoiceSourceSelector from "./components/InvoiceSourceSelector";
import InvoiceTotalsPanel from "./components/InvoiceTotalsPanel";

function today() {
    return getAdminDateInputValue();
}

function addDays(date, days) {
    if (!date) return "";
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate() + Number(days || 0));
    return value.toISOString().slice(0, 10);
}

function inputClass(hasError = false) {
    return `w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${
        hasError
            ? "border-rose-300 focus:ring-rose-500/20"
            : "border-slate-200 focus:ring-cPrimary500/20"
    }`;
}

function Field({ label, required = false, error, children }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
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
        sourceRecord: null,
        customerId: null,
        billing: { billing_name: "", billing_email: "", billing_phone: "", billing_address: "" },
        referenceNo: "",
        invoiceDate: today(),
        dueDate: addDays(today(), 7),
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
        receivePayment: false,
        payment: {
            amount: "",
            date: today(),
            method: "",
            reference_no: "",
            note: "",
            payment_details: {},
        },
        customerNote: "",
        internalNote: "",
        terms: "",
        attachments: [],
        existingAttachments: [],
    };
}

export default function InvoiceForm() {
    const { methods: paymentMethods } = usePaymentMethods("receive");
    const { id: invoiceId = null } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const can = useCan();
    const formRef = useRef(null);
    const profileCustomerPrefillRef = useRef(null);
    const isEdit = Boolean(invoiceId);
    const profileCustomerId = isEdit ? null : searchParams.get("customer_id");
    const customerLocked = Boolean(
        profileCustomerId && searchParams.get("lock_customer") === "1"
    );
    const [form, setForm] = useState(initialState());
    const [invoiceMeta, setInvoiceMeta] = useState(null);
    const [catalogProviders, setCatalogProviders] = useState([]);
    const [catalogReady, setCatalogReady] = useState(false);
    const [formDefaults, setFormDefaults] = useState({ due_days: 7, terms: "" });
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState([]);

    const patch = useCallback((next) => setForm((current) => ({ ...current, ...next })), []);
    const onCancel = useCallback(
        () =>
            navigate(
                customerLocked
                    ? `${ROUTES.customers.profile(profileCustomerId)}?tab=payments`
                    : ROUTES.invoice.list
            ),
        [customerLocked, navigate, profileCustomerId]
    );
    const changeReceivePayment = useCallback(
        (receivePayment) => patch({ receivePayment }),
        [patch]
    );
    const changePayment = useCallback((payment) => patch({ payment }), [patch]);
    const changeTotals = useCallback((field, value) => {
        setForm((current) => ({
            ...current,
            totals: { ...current.totals, [field]: value },
        }));
    }, []);
    const validationDependency = `${loading}:${form.items.length}:${form.receivePayment}`;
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
        invoiceService
            .options({ signal: controller.signal })
            .then((data) => {
                const defaults = { due_days: 7, terms: "", ...(data.form_defaults || {}) };
                setCatalogProviders(data.catalog_providers || []);
                setCatalogReady(true);
                setFormDefaults(defaults);
                if (!isEdit) {
                    setForm((current) => ({
                        ...current,
                        dueDate: addDays(current.invoiceDate, defaults.due_days),
                        terms: current.terms || defaults.terms,
                    }));
                }
            })
            .catch((error) => {
                if (error.code !== "ERR_CANCELED") {
                    setCatalogReady(true);
                }
            });

        return () => controller.abort();
    }, [isEdit]);

    useEffect(() => {
        if (!isEdit) return;

        let active = true;
        setLoading(true);

        invoiceService
            .show(invoiceId)
            .then((record) => {
                const invoice = customerDocument(record);
                if (!active) return;

                setForm({
                    sourceType: invoice.source_type || "walk_in",
                    sourceId: invoice.source_id ? String(invoice.source_id) : "",
                    sourceRecord: invoice.related_record || null,
                    customerId: invoice.customer_id,
                    billing: {
                        billing_name: invoice.billing_name || "",
                        billing_email: invoice.billing_email || "",
                        billing_phone: invoice.billing_phone || "",
                        billing_address: invoice.billing_address || "",
                    },
                    referenceNo: invoice.reference_no || "",
                    invoiceDate: invoice.issue_date || today(),
                    dueDate: invoice.due_date || "",
                    currency: invoice.currency || getDefaultCurrencyCode(),
                    exchangeRate: invoice.currency_snapshot?.rate || 1,
                    exchangeRateDate: invoice.currency_snapshot?.date || "",
                    businessCurrency: invoice.currency_snapshot?.base_currency || getDefaultCurrencyCode(),
                    items: invoice.items?.length
                        ? invoice.items.map((item) =>
                              emptyCommercialItem({
                                  title: item.title,
                                  expense_id: item.expense_id || null,
                                  business_unit_price: record.items?.find((row) => row.id === item.id)?.unit_price,
                                  description: item.description || "",
                                  quantity: item.quantity,
                                  unit: item.unit || "Item",
                                  unit_price: item.unit_price,
                                  discount_type: item.discount_type || "fixed",
                                  discount_value: item.discount_value || 0,
                                  source_type: item.source_type || null,
                                  source_id: item.source_id || null,
                              })
                          )
                        : [emptyCommercialItem()],
                    totals: {
                        discount_type: invoice.discount_type || "fixed",
                        discount_value: invoice.discount_value || 0,
                        tax_type: invoice.tax_type || "fixed",
                        tax_value: invoice.tax_value || 0,
                        additional_charge: invoice.additional_charge || 0,
                        round_off: invoice.round_off || 0,
                    },
                    receivePayment: false,
                    payment: {
                        amount: "",
                        date: today(),
                        method: "",
                        reference_no: "",
                        note: "",
                        payment_details: {},
                    },
                    customerNote: invoice.customer_note || "",
                    internalNote: invoice.internal_note || "",
                    terms: invoice.terms || "",
                    attachments: [],
                    existingAttachments: invoice.attachments || [],
                });
                setInvoiceMeta(invoice);
            })
            .catch((err) => {
                toastNotify.error(err.response?.data?.message || "Unable to load invoice.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [invoiceId, isEdit]);

    useEffect(() => {
        if (!profileCustomerId || profileCustomerPrefillRef.current === profileCustomerId) {
            return;
        }

        const selectedCustomerId = String(profileCustomerId);
        let active = true;
        profileCustomerPrefillRef.current = selectedCustomerId;
        setLoading(true);
        setForm((current) => ({
            ...current,
            sourceType: "customer",
            sourceId: selectedCustomerId,
            sourceRecord: null,
            customerId: null,
        }));

        invoiceService
            .prefill({ source_type: "customer", source_id: selectedCustomerId })
            .then((resolved) => {
                if (!active) return;

                setForm((current) => {
                    if (
                        current.sourceType !== "customer" ||
                        String(current.sourceId) !== selectedCustomerId
                    ) {
                        return current;
                    }

                    return {
                        ...current,
                        customerId: resolved.customer_id,
                        billing: {
                            billing_name: resolved.billing_name || "",
                            billing_email: resolved.billing_email || "",
                            billing_phone: resolved.billing_phone || "",
                            billing_address: resolved.billing_address || "",
                        },
                    };
                });
            })
            .catch((error) => {
                if (active) {
                    toastNotify.error(
                        error.response?.data?.message || "Unable to load the selected customer."
                    );
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [profileCustomerId]);

    const changeSourceType = (nextType) => {
        patch({
            sourceType: nextType,
            sourceId: "",
            sourceRecord: null,
            customerId: null,
            billing: {
                billing_name: "",
                billing_email: "",
                billing_phone: "",
                billing_address: "",
            },
        });
    };

    const changeSourceId = (nextId) => {
        patch({ sourceId: nextId });

        if (!nextId) return;

        invoiceService
            .prefill({ source_type: form.sourceType, source_id: nextId })
            .then((resolved) => {
                setForm((current) => ({
                    ...current,
                    customerId: resolved.customer_id,
                    billing: {
                        billing_name: resolved.billing_name || "",
                        billing_email: resolved.billing_email || "",
                        billing_phone: resolved.billing_phone || "",
                        billing_address: resolved.billing_address || "",
                    },
                    items: resolved.items?.length ? resolved.items : current.items,
                }));
            })
            .catch((err) => {
                toastNotify.error(
                    err.response?.data?.message || "Unable to load the selected record."
                );
            });
    };

    const previewTotals = useMemo(
        () =>
            calculateInvoiceTotals(form.items, {
                discountType: form.totals.discount_type,
                discountValue: form.totals.discount_value,
                taxType: form.totals.tax_type,
                taxValue: form.totals.tax_value,
                additionalCharge: form.totals.additional_charge,
                roundOff: form.totals.round_off,
            }),
        [form.items, form.totals]
    );

    const dueAmountForPayment = previewTotals.total;
    const lockedByPayment = isEdit && invoiceMeta && invoiceMeta.payment_status !== "unpaid";
    const receivedNow = form.receivePayment ? Number(form.payment.amount || 0) : 0;
    const balanceAfterPayment = lockedByPayment
        ? Number(invoiceMeta?.due_amount || 0)
        : Math.max(0, previewTotals.total - receivedNow);
    const needsDueDate = lockedByPayment
        ? balanceAfterPayment > 0
        : !form.receivePayment || receivedNow < previewTotals.total;

    const buildPayload = (action) => ({
        currency: form.currency,
        exchange_rate: form.exchangeRate || null,
        exchange_rate_date: form.exchangeRateDate || today(),
        source_type: form.sourceType,
        source_id: form.sourceId || null,
        customer_id: form.customerId,
        billing_name: form.billing.billing_name,
        billing_email: form.billing.billing_email,
        billing_phone: form.billing.billing_phone,
        billing_address: form.billing.billing_address,
        reference_no: form.referenceNo,
        invoice_date: form.invoiceDate,
        due_date: form.dueDate || null,
        items: form.items.map((item) => ({
            expense_id: item.expense_id || null,
            title: item.title,
            description: item.description || null,
            quantity: Number(item.quantity || 0),
            unit: item.unit || "Item",
            unit_price: Number(item.unit_price || 0),
            discount_type: item.discount_type || "fixed",
            discount_value: Number(item.discount_value || 0),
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
        receive_payment: form.receivePayment,
        payment: form.receivePayment
            ? {
                  amount: Number(form.payment.amount || 0),
                  date: form.payment.date,
                  method: form.payment.method,
                  reference_no: form.payment.reference_no,
                  note: form.payment.note,
                  meta: { payment_details: form.payment.payment_details || {} },
              }
            : undefined,
        customer_note: form.customerNote,
        internal_note: form.internalNote,
        terms: form.terms,
        attachments: form.attachments,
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
                    : "Additional discount cannot exceed the invoice item total."
            );
        }

        if (form.receivePayment && Number(form.payment.amount || 0) > previewTotals.total) {
            financialErrors.push("Received amount cannot exceed the invoice total.");
        }

        if (form.receivePayment) {
            const type =
                paymentMethods.find((method) => method.value === form.payment.method)?.type ||
                "other";

            if (
                form.payment.method &&
                type !== "cash" &&
                !form.payment.payment_details?.method_info?.trim()
            ) {
                financialErrors.push("Payment / provider information is required.");
            }

            if (
                ["bank", "mobile_wallet", "card", "cheque"].includes(type) &&
                !form.payment.reference_no?.trim()
            ) {
                financialErrors.push(
                    "Reference / Transaction No. is required for this payment method."
                );
            }
        }

        if (financialErrors.length > 0) {
            setErrors(financialErrors);
            return;
        }

        setSaving(true);

        try {
            const payload = buildPayload(action);
            const saved = isEdit
                ? await invoiceService.update(invoiceId, payload)
                : await invoiceService.create(payload);
            const documentNo = saved.invoice_no;
            toastNotify.success(
                isEdit
                    ? `Invoice ${documentNo} updated successfully.`
                    : `${documentNo} created · ${formatCurrency(saved.total, saved.currency)}`
            );
            navigate(ROUTES.invoice.details(saved.id), { replace: true });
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
                    err.response?.data?.message || err.message || "Unable to save invoice.",
                ]);
            }
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">
                Loading invoice...
            </div>
        );
    }

    return (
        <div className="mx-auto min-h-screen max-w-[1600px] py-5 md:py-6">
            <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <header className="flex items-start gap-3">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="mt-0.5 rounded-lg border border-slate-200 bg-white p-2.5 text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900"
                        title={customerLocked ? "Back to customer payments" : "Back to invoices"}
                    >
                        <ArrowLeft size={17} />
                    </button>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                            {isEdit ? invoiceMeta?.invoice_no : "New Invoice"}
                        </h1>
                        <p className="mt-1 text-sm text-slate-500">
                            Add the customer, invoice items and payment details in one place.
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

            {lockedByPayment ? (
                <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-700">
                    This invoice already has payments recorded. Only notes, due date and attachments
                    can be updated.
                </div>
            ) : null}

            <form
                ref={formRef}
                noValidate
                onSubmit={(event) => event.preventDefault()}
                className="space-y-6 pb-2"
            >
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
                    <div className="grid items-start gap-6 xl:grid-cols-12 xl:gap-0">
                        <div className="xl:col-span-7 xl:pr-6">
                            <InvoiceSourceSelector
                                sourceType={form.sourceType}
                                sourceId={form.sourceId}
                                sourceRecord={form.sourceRecord}
                                disabled={lockedByPayment || customerLocked}
                                onSourceTypeChange={changeSourceType}
                                onSourceIdChange={changeSourceId}
                            />
                            {customerLocked ? (
                                <p className="mt-2 text-xs font-medium text-slate-500">
                                    Customer is fixed from the customer profile for this invoice.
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
                            {fieldError("customer_id") ? (
                                <p className="mt-1 text-xs text-rose-600">
                                    {fieldError("customer_id")}
                                </p>
                            ) : null}
                            <CustomerBillingCard
                                billing={form.billing}
                                errors={fieldErrors}
                                disabled={lockedByPayment}
                                onChange={(billing) => patch({ billing })}
                            />
                        </div>

                        <div className="border-t border-slate-200 pt-6 xl:col-span-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
                            <div className="mb-4">
                                <h3 className="text-sm font-bold text-slate-900">
                                    Invoice Information
                                </h3>
                                <p className="mt-1 text-xs text-slate-500">
                                    Invoice date, payment deadline and customer reference.
                                </p>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field
                                    label="Invoice Date"
                                    required
                                    error={fieldError("invoice_date")}
                                >
                                    <input
                                        type="date"
                                        name="invoice_date"
                                        required
                                        value={form.invoiceDate}
                                        disabled={lockedByPayment}
                                        className={inputClass(fieldError("invoice_date"))}
                                        onChange={(event) => {
                                            const invoiceDate = event.target.value;
                                            patch({
                                                invoiceDate,
                                                dueDate: addDays(
                                                    invoiceDate,
                                                    formDefaults.due_days
                                                ),
                                            });
                                        }}
                                    />
                                </Field>
                                <Field
                                    label="Due Date"
                                    required={needsDueDate}
                                    error={fieldError("due_date")}
                                >
                                    <input
                                        type="date"
                                        name="due_date"
                                        required={needsDueDate}
                                        min={form.invoiceDate}
                                        value={form.dueDate}
                                        className={inputClass(fieldError("due_date"))}
                                        onChange={(event) => patch({ dueDate: event.target.value })}
                                    />
                                    {previewTotals.total > 0 ? (
                                        <p
                                            className={`mt-1.5 text-[11px] ${needsDueDate ? "text-amber-600" : "text-emerald-600"}`}
                                        >
                                            {needsDueDate
                                                ? `${formatCurrency(balanceAfterPayment, form.currency)} will remain due. Choose the expected payment date.`
                                                : "No due date is required because this invoice will be fully paid."}
                                        </p>
                                    ) : null}
                                </Field>
                                <CurrencySelect label="Currency" value={form.currency} isCloseable={false} showExchangeRate exchangeRateError={fieldError("exchange_rate")} exchangeRate={form.exchangeRate} businessCurrency={form.businessCurrency} rateDate={form.exchangeRateDate} onChange={(currency) => setForm((current) => ({ ...current, currency, exchangeRateDate: today() }))} onExchangeRateChange={(exchangeRate, exchangeRateDate = today()) => setForm((current) => ({ ...current, exchangeRate, exchangeRateDate, items: current.items.map((item) => item.expense_id && item.business_unit_price != null ? { ...item, unit_price: Number(exchangeRate) > 0 ? Math.round(Number(item.business_unit_price) / Number(exchangeRate) * 100) / 100 : "" } : item) }))} disabled={lockedByPayment} />
                                <Field
                                    label="Customer Reference / PO No."
                                    error={fieldError("reference_no")}
                                >
                                    <input
                                        name="reference_no"
                                        maxLength={120}
                                        value={form.referenceNo}
                                        disabled={lockedByPayment}
                                        className={inputClass(fieldError("reference_no"))}
                                        placeholder="PO number or external reference"
                                        onChange={(event) =>
                                            patch({ referenceNo: event.target.value })
                                        }
                                    />
                                </Field>
                            </div>
                        </div>
                    </div>
                </section>
                <div>
                    <div className="mb-3">
                        <h3 className="text-sm font-bold text-slate-900">Invoice Items</h3>
                        <p className="mt-1 text-xs text-slate-500">
                            Add a product or service from an available catalog, or enter a custom
                            item.
                        </p>
                    </div>
                    <CommercialItemsTable
                        items={form.items}
                        providers={catalogProviders}
                        addActionDisabled={!catalogReady}
                        catalogEndpoint="/invoices/catalog-items"
                        documentLabel="Invoice"
                        errors={fieldErrors}
                        currency={form.currency}
                        exchangeRate={form.exchangeRate}
                        readOnly={lockedByPayment}
                        onChange={(items) => patch({ items })}
                    />
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="lg:col-span-7">
                        <InvoiceNotesSection
                            customerNote={form.customerNote}
                            internalNote={form.internalNote}
                            terms={form.terms}
                            attachments={form.attachments}
                            existingAttachments={form.existingAttachments}
                            showAttachments={false}
                            showTerms
                            showCustomerNote={false}
                            showTitle={false}
                            internalNoteAfterTerms
                            internalNoteOptional
                            richTerms
                            termsSettingsUrl={
                                can("finance-settings") && can("finance-settings-edit")
                                    ? `${ROUTES.financeSettings}?document=invoice`
                                    : ""
                            }
                            onChange={(next) => patch(next)}
                        />
                    </div>

                    <div className="space-y-5 lg:col-span-5">
                        <InvoiceTotalsPanel
                            items={form.items}
                            totals={form.totals}
                            calculatedTotals={previewTotals}
                            currency={form.currency}
                            businessCurrency={form.businessCurrency}
                            exchangeRate={form.exchangeRate}
                            readOnly={lockedByPayment}
                            fullWidth
                            onChange={changeTotals}
                        />

                        {lockedByPayment || !can("invoices-collect-payment") ? null : (
                            <InvoicePaymentSection
                                receivePayment={form.receivePayment}
                                payment={form.payment}
                                dueAmount={dueAmountForPayment}
                                currency={form.currency}
                                errors={fieldErrors}
                                onReceivePaymentChange={changeReceivePayment}
                                onChange={changePayment}
                            />
                        )}
                    </div>
                </div>

                <InvoiceFormActions
                    saving={saving}
                    onSaveDraft={() => submit("draft")}
                    onSaveAndIssue={() => submit("issue")}
                />
            </form>
        </div>
    );
}
