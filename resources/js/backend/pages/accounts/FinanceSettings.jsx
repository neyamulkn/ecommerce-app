import {
    ArrowRight,
    Building2,
    FileCheck2,
    FileText,
    Landmark,
    ReceiptText,
    Save,
    ScrollText,
    WalletCards,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import MiniTextEditor from "@backend/components/text-editor/MiniTextEditor";
import { Switch } from "@backend/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@backend/components/ui/tabs";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import useCan from "@backend/hooks/useCan";
import { useValidatorHook } from "@backend/hooks/useValidatorHook";
import { ROUTES } from "@backend/lib/routes";
import { financeSettingsService } from "@backend/services/financeSettingsService";
import { toastNotify } from "@backend/utils/toast";

const DEFAULTS = {
    invoice_prefix: "INV-",
    invoice_due_days: 7,
    invoice_terms: "",
    quotation_prefix: "QTN-",
    quotation_validity_days: 7,
    quotation_terms: "",
    proposal_prefix: "PRP-",
    proposal_validity_days: 14,
    proposal_terms: "",
    expense_prefix: "EXP-",
    expense_due_days: 7,
    enable_customer_charges: true,
    customer_charge_method: "whole_expense",
    customer_charge_invoice_creation: "manual",
    customer_charge_invoice_status: "draft",
    payment_prefix: "PAY-",
    supplier_prefix: "SUP-",
    supplier_payment_terms_days: 15,
};

const SALES_FIELDS = new Set([
    "invoice_prefix",
    "invoice_due_days",
    "invoice_terms",
    "quotation_prefix",
    "quotation_validity_days",
    "quotation_terms",
    "proposal_prefix",
    "proposal_validity_days",
    "proposal_terms",
]);
const FINANCE_OPERATION_FIELDS = new Set([
    "expense_prefix",
    "expense_due_days",
    "enable_customer_charges",
    "customer_charge_method",
    "customer_charge_invoice_creation",
    "customer_charge_invoice_status",
    "supplier_prefix",
    "supplier_payment_terms_days",
    "payment_prefix",
]);

function tabForErrors(errors) {
    const fields = Object.keys(errors || {});
    if (fields.some((field) => FINANCE_OPERATION_FIELDS.has(field))) return "finance-operations";
    if (fields.some((field) => SALES_FIELDS.has(field))) return "sales-documents";
    return "finance-operations";
}

function salesDocumentForErrors(errors) {
    const fields = Object.keys(errors || {});
    if (fields.some((field) => field.startsWith("proposal_"))) return "proposal";
    if (fields.some((field) => field.startsWith("quotation_"))) return "quotation";
    return "invoice";
}

const inputClass = (error) =>
    `w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-cPrimary500/20 ${error ? "border-rose-300" : "border-slate-200 focus:border-cPrimary500"}`;

function Field({ label, hint, error, children, className = "", asLabel = true, htmlFor }) {
    const Wrapper = asLabel ? "label" : "div";

    return (
        <Wrapper htmlFor={asLabel ? htmlFor : undefined} className={`grid gap-3 px-5 py-4 ${asLabel ? "sm:grid-cols-[minmax(0,1fr)_minmax(180px,300px)] sm:items-center" : "grid-cols-1"} ${className}`}>
            <div className="min-w-0">
                <span className="text-sm font-semibold text-slate-800">{label}</span>
                {hint ? <span className="mt-1 block text-xs leading-5 text-slate-500">{hint}</span> : null}
            </div>
            <div className="min-w-0">
                {children}
                {error ? <p className="mt-1 text-xs font-medium text-rose-600">{error}</p> : null}
            </div>
        </Wrapper>
    );
}

function PrefixField({ name, label, value, example, error, disabled, onChange }) {
    const maxInputLength = String(value || "").endsWith("-") ? 11 : 10;

    return (
        <Field
            label={label}
            hint="Start document numbers with this prefix. Use letters, numbers or hyphens."
            error={error}
        >
            <div className="space-y-1.5">
                <input
                    name={name}
                    required
                    maxLength={maxInputLength}
                    value={value}
                    disabled={disabled}
                    className={inputClass(error)}
                    onChange={(event) => onChange(event.target.value)}
                />
                <div className="text-xs text-slate-500">
                    Example:{" "}
                    <span className="font-medium text-slate-600">{`${String(value || "").replace(/-?$/, "-")}${example}`}</span>
                </div>
            </div>
        </Field>
    );
}

function DaysField({ name, label, hint, value, error, min = 0, disabled, onChange }) {
    return (
        <Field label={label} hint={hint} error={error}>
            <div className="flex items-center gap-2 sm:justify-end">
                <div className="w-24"><input type="number" name={name} required min={min} max="365" value={value} disabled={disabled} className={inputClass(error)} onChange={(event) => onChange(Number(event.target.value))} /></div>
                <span className="text-xs text-slate-500">days</span>
            </div>
        </Field>
    );
}

function Section({ icon: Icon, title, description, children }) {
    return (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            <div className="flex items-start gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4">
                <span className="rounded-lg bg-white p-2 text-cPrimary600 shadow-sm ring-1 ring-slate-200">
                    <Icon size={18} />
                </span>
                <div>
                    <h2 className="font-bold text-slate-900">{title}</h2>
                    <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
                </div>
            </div>
            <div className="divide-y divide-slate-100">{children}</div>
        </section>
    );
}

function NavigationTab({ value, icon: Icon, title, description }) {
    return (
        <TabsTrigger
            value={value}
            className="group h-11 flex-none justify-start gap-2.5 px-3 text-left whitespace-normal data-[state=active]:bg-cPrimary50 data-[state=active]:text-cPrimary700 data-[state=active]:shadow-none lg:h-auto lg:min-h-16 lg:w-full lg:py-3"
        >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm ring-1 ring-slate-200 group-data-[state=active]:text-cPrimary600 group-data-[state=active]:ring-cPrimary200">
                <Icon size={16} />
            </span>
            <span className="min-w-0">
                <span className="block text-sm font-semibold">{title}</span>
                <span className="mt-0.5 hidden text-[11px] font-normal leading-4 text-slate-500 lg:block">
                    {description}
                </span>
            </span>
        </TabsTrigger>
    );
}

export default function FinanceSettings() {
    const [searchParams] = useSearchParams();
    const requestedSalesDocument = ["invoice", "proposal", "quotation"].includes(
        searchParams.get("document")
    )
        ? searchParams.get("document")
        : "invoice";
    const can = useCan();
    const canEdit = can("finance-settings-edit");
    const { refresh } = useSettingsContext();
    const formRef = useRef(null);
    const [form, setForm] = useState(DEFAULTS);
    const [savedForm, setSavedForm] = useState(DEFAULTS);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [activeTab, setActiveTab] = useState("sales-documents");
    const [activeSalesDocument, setActiveSalesDocument] = useState(requestedSalesDocument);
    const { errors, setErrors, validateAllInputs } = useValidatorHook(formRef, loading);
    const isDirty = useMemo(
        () => JSON.stringify(form) !== JSON.stringify(savedForm),
        [form, savedForm]
    );
    const error = (name) => (Array.isArray(errors[name]) ? errors[name][0] : errors[name]);
    const patch = (name, value) => setForm((current) => ({ ...current, [name]: value }));

    useEffect(() => {
        const controller = new AbortController();
        financeSettingsService
            .show({ signal: controller.signal })
            .then((data) => {
                const loadedForm = { ...DEFAULTS, ...data };
                setForm(loadedForm);
                setSavedForm(loadedForm);
            })
            .catch((requestError) => {
                if (requestError.code !== "ERR_CANCELED")
                    toastNotify.error(
                        requestError.response?.data?.message || "Unable to load finance settings."
                    );
            })
            .finally(() => setLoading(false));
        return () => controller.abort();
    }, []);

    useEffect(() => {
        const warnBeforeUnload = (event) => {
            if (!isDirty) return;
            event.preventDefault();
            event.returnValue = "";
        };

        window.addEventListener("beforeunload", warnBeforeUnload);
        return () => window.removeEventListener("beforeunload", warnBeforeUnload);
    }, [isDirty]);

    const submit = async (event) => {
        event.preventDefault();
        if (Object.keys(validateAllInputs()).length > 0) return;
        setSaving(true);
        setErrors({});
        try {
            const saved = await financeSettingsService.update(form);
            const savedSettings = { ...DEFAULTS, ...saved };
            setForm(savedSettings);
            setSavedForm(savedSettings);
            await refresh();
            toastNotify.success("Finance settings saved successfully.");
        } catch (requestError) {
            const responseErrors = requestError.response?.data?.errors || {};
            setErrors(responseErrors);
            if (Object.keys(responseErrors).length) {
                const errorTab = tabForErrors(responseErrors);
                setActiveTab(errorTab);
                if (errorTab === "sales-documents")
                    setActiveSalesDocument(salesDocumentForErrors(responseErrors));
            }
            toastNotify.error(
                requestError.response?.data?.message || "Unable to save finance settings."
            );
        } finally {
            setSaving(false);
        }
    };

    if (loading)
        return (
            <div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">
                Loading finance settings...
            </div>
        );

    return (
        <form ref={formRef} onSubmit={submit} className="min-h-screen">
            <div className="mx-auto space-y-5">
                <header className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-xl bg-cPrimary50 text-cPrimary600 ring-1 ring-cPrimary100">
                        <Landmark size={21} />
                    </span>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-slate-950">
                            Finance Settings
                        </h1>
                        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
                            Manage document numbering, payment terms and customer expense charges.
                        </p>
                    </div>
                </header>

                <Tabs
                    value={activeTab}
                    onValueChange={setActiveTab}
                    className="gap-5 lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start"
                >
                    <aside className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-sm lg:sticky lg:top-5 lg:overflow-visible lg:p-3">
                        <div className="hidden px-2 pb-3 pt-1 lg:block">
                            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                                Settings
                            </p>
                            <p className="mt-1 text-xs leading-5 text-slate-500">
                                Choose what you want to configure.
                            </p>
                        </div>
                        <TabsList className="h-auto min-w-max justify-start gap-1 bg-transparent p-0 lg:w-full lg:min-w-0 lg:flex-col lg:items-stretch">
                            <NavigationTab
                                value="sales-documents"
                                icon={FileText}
                                title="Invoices & Quotes"
                                description="Invoices, quotations and proposals"
                            />
                            <NavigationTab
                                value="finance-operations"
                                icon={WalletCards}
                                title="Expenses & Payments"
                                description="Expenses, suppliers and payments"
                            />
                        </TabsList>
                        <div className="mt-3 hidden border-t border-slate-100 px-2 pt-3 lg:block">
                            <p className="text-xs leading-5 text-slate-500">
                                Currency, payment methods, company details and invoice branding are
                                shared across the system.
                            </p>
                            <Link
                                to={`${ROUTES.setting.list}?tab=general`}
                                title="Open shared company, currency and payment settings"
                                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-cPrimary600 hover:text-cPrimary700"
                            >
                                Open Global Settings <ArrowRight size={14} />
                            </Link>
                        </div>
                    </aside>

                    <TabsContent value="sales-documents" className="mt-0 space-y-5">
                        <Tabs
                            value={activeSalesDocument}
                            onValueChange={setActiveSalesDocument}
                            className="gap-4"
                        >
                            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                                <TabsList className="h-10 min-w-max justify-start gap-1 bg-slate-100 p-1">
                                    <TabsTrigger value="invoice" className="h-8 min-w-28 px-4">
                                        <ReceiptText size={15} /> Invoice
                                    </TabsTrigger>
                                    <TabsTrigger value="proposal" className="h-8 min-w-28 px-4">
                                        <ScrollText size={15} /> Proposal
                                    </TabsTrigger>
                                    <TabsTrigger value="quotation" className="h-8 min-w-28 px-4">
                                        <FileCheck2 size={15} /> Quotation
                                    </TabsTrigger>
                                </TabsList>
                            </div>

                            <TabsContent value="invoice" className="mt-0">
                                <Section
                                    icon={ReceiptText}
                                    title="Invoice Defaults"
                                    description="Default numbering, due dates and terms for new invoices."
                                >
                                    <PrefixField
                                        name="invoice_prefix"
                                        label="Invoice Prefix"
                                        value={form.invoice_prefix}
                                        example="2026-00001"
                                        error={error("invoice_prefix")}
                                        disabled={!canEdit}
                                        onChange={(value) => patch("invoice_prefix", value)}
                                    />
                                    <DaysField
                                        label="Invoice Due Days"
                                        hint="Use 0 when invoices are normally due immediately."
                                        error={error("invoice_due_days")}
                                        name="invoice_due_days"
                                        value={form.invoice_due_days}
                                        disabled={!canEdit}
                                        onChange={(value) => patch("invoice_due_days", value)}
                                    />
                                    <Field
                                        label="Invoice Terms"
                                        hint="Payment expectations and standard invoice conditions."
                                        error={error("invoice_terms")}
                                        asLabel={false}
                                    >
                                        <MiniTextEditor
                                            value={form.invoice_terms || ""}
                                            disabled={!canEdit}
                                            semanticHtml
                                            resizable
                                            maxHeight={360}
                                            placeholder="Payment is due by the date shown on this invoice."
                                            onChange={(value) => patch("invoice_terms", value)}
                                        />
                                    </Field>
                                </Section>
                            </TabsContent>

                            <TabsContent value="proposal" className="mt-0">
                                <Section
                                    icon={ScrollText}
                                    title="Proposal Defaults"
                                    description="Default numbering, validity and terms for new proposals."
                                >
                                    <PrefixField
                                        name="proposal_prefix"
                                        label="Proposal Prefix"
                                        value={form.proposal_prefix}
                                        example="2026-00001"
                                        error={error("proposal_prefix")}
                                        disabled={!canEdit}
                                        onChange={(value) => patch("proposal_prefix", value)}
                                    />
                                    <DaysField
                                        label="Proposal Validity"
                                        hint="Days customers normally have to review a proposal."
                                        error={error("proposal_validity_days")}
                                        name="proposal_validity_days"
                                        min={1}
                                        value={form.proposal_validity_days}
                                        disabled={!canEdit}
                                        onChange={(value) => patch("proposal_validity_days", value)}
                                    />
                                    <Field
                                        label="Proposal Terms"
                                        hint="Standard conditions added before a proposal is sent."
                                        error={error("proposal_terms")}
                                        asLabel={false}
                                    >
                                        <MiniTextEditor
                                            value={form.proposal_terms || ""}
                                            disabled={!canEdit}
                                            semanticHtml
                                            resizable
                                            maxHeight={360}
                                            placeholder="Scope and pricing are valid until the proposal expiry date."
                                            onChange={(value) => patch("proposal_terms", value)}
                                        />
                                    </Field>
                                </Section>
                            </TabsContent>

                            <TabsContent value="quotation" className="mt-0">
                                <Section
                                    icon={FileCheck2}
                                    title="Quotation Defaults"
                                    description="Default numbering, validity and terms for new quotations."
                                >
                                    <PrefixField
                                        name="quotation_prefix"
                                        label="Quotation Prefix"
                                        value={form.quotation_prefix}
                                        example="2026-00001"
                                        error={error("quotation_prefix")}
                                        disabled={!canEdit}
                                        onChange={(value) => patch("quotation_prefix", value)}
                                    />
                                    <DaysField
                                        label="Quotation Validity"
                                        hint="Days customers normally have to accept a quotation."
                                        error={error("quotation_validity_days")}
                                        name="quotation_validity_days"
                                        min={1}
                                        value={form.quotation_validity_days}
                                        disabled={!canEdit}
                                        onChange={(value) => patch("quotation_validity_days", value)}
                                    />
                                    <Field
                                        label="Quotation Terms"
                                        hint="Validity, scope and price confirmation conditions."
                                        error={error("quotation_terms")}
                                        asLabel={false}
                                    >
                                        <MiniTextEditor
                                            value={form.quotation_terms || ""}
                                            disabled={!canEdit}
                                            semanticHtml
                                            resizable
                                            maxHeight={360}
                                            placeholder="Prices remain valid until the date shown above."
                                            onChange={(value) => patch("quotation_terms", value)}
                                        />
                                    </Field>
                                </Section>
                            </TabsContent>
                        </Tabs>
                    </TabsContent>

                    <TabsContent value="finance-operations" className="mt-0 space-y-5">
                        <Section
                            icon={ReceiptText}
                            title="Expenses"
                            description="Default numbering and payment terms for expenses."
                        >
                            <PrefixField
                                name="expense_prefix"
                                label="Expense Prefix"
                                value={form.expense_prefix}
                                example="2026-00001"
                                error={error("expense_prefix")}
                                disabled={!canEdit}
                                onChange={(value) => patch("expense_prefix", value)}
                            />
                            <DaysField
                                label="Default Expense Due Days"
                                hint="Used for one-time payees. Supplier expenses use the supplier's own payment terms."
                                error={error("expense_due_days")}
                                name="expense_due_days"
                                value={form.expense_due_days}
                                disabled={!canEdit}
                                onChange={(value) => patch("expense_due_days", value)}
                            />
                        </Section>

                        <Section
                            icon={FileCheck2}
                            title="Customer Charges"
                            description="Choose how customer expenses are charged and invoiced."
                        >
                            <Field label="Make Expenses Billable" hint="Allow expenses to be added to customer invoices." htmlFor="enable-customer-charges" error={error("enable_customer_charges")}>
                                <div className="flex sm:justify-end">
                                    <Switch id="enable-customer-charges" checked={Boolean(form.enable_customer_charges)} disabled={!canEdit || saving} onCheckedChange={(value) => patch("enable_customer_charges", value)} />
                                </div>
                            </Field>
                            {form.enable_customer_charges ? <div className="divide-y divide-slate-100 border-l-2 border-cPrimary200 bg-slate-50/40">
                            <Field label="Customer Charge Method" hint="One charge amount for the whole expense." htmlFor="customer-charge-method" error={error("customer_charge_method")}>
                                <select id="customer-charge-method" className={inputClass(error("customer_charge_method"))} value={form.customer_charge_method} disabled={!canEdit || saving || !form.enable_customer_charges} onChange={(event) => patch("customer_charge_method", event.target.value)}>
                                    <option value="whole_expense">Whole Expense</option>
                                </select>
                            </Field>
                            <Field label="Invoice Creation" hint="Create invoices manually or automatically after expense approval." htmlFor="customer-charge-invoice-creation" error={error("customer_charge_invoice_creation")}>
                                <select id="customer-charge-invoice-creation" className={inputClass(error("customer_charge_invoice_creation"))} value={form.customer_charge_invoice_creation} disabled={!canEdit || saving || !form.enable_customer_charges} onChange={(event) => patch("customer_charge_invoice_creation", event.target.value)}>
                                    <option value="manual">Manual — Add to Invoice</option>
                                    <option value="automatic">Automatically after expense approval</option>
                                </select>
                            </Field>
                            <Field label="New Invoice Status" hint="Draft requires review. Issued adds the charge to customer due." htmlFor="customer-charge-invoice-status" error={error("customer_charge_invoice_status")}>
                                <select id="customer-charge-invoice-status" className={inputClass(error("customer_charge_invoice_status"))} value={form.customer_charge_invoice_status} disabled={!canEdit || saving || !form.enable_customer_charges} onChange={(event) => patch("customer_charge_invoice_status", event.target.value)}>
                                    <option value="draft">Draft</option>
                                    <option value="issued">Issued</option>
                                </select>
                            </Field>
                            <p className="px-5 py-3 text-xs leading-5 text-slate-500">Automatic invoicing requires invoice creation permission. These settings apply to new charge invoices; existing invoice status stays unchanged.</p>
                            </div> : null}
                        </Section>

                        <Section
                            icon={Building2}
                            title="Suppliers"
                            description="Default numbering and payment terms for new suppliers."
                        >
                            <PrefixField
                                name="supplier_prefix"
                                label="Supplier Prefix"
                                value={form.supplier_prefix}
                                example="00001"
                                error={error("supplier_prefix")}
                                disabled={!canEdit}
                                onChange={(value) => patch("supplier_prefix", value)}
                            />
                            <DaysField
                                label="Default Payment Terms (Days)"
                                hint="Automatically filled for new suppliers. Enter 0 when payment is due immediately."
                                error={error("supplier_payment_terms_days")}
                                name="supplier_payment_terms_days"
                                value={form.supplier_payment_terms_days}
                                disabled={!canEdit}
                                onChange={(value) => patch("supplier_payment_terms_days", value)}
                            />
                        </Section>

                        <Section
                            icon={ReceiptText}
                            title="Payments & Receipts"
                            description="Shared numbering for customer payments, supplier payments and refunds."
                        >
                            <PrefixField
                                name="payment_prefix"
                                label="Payment / Receipt Prefix"
                                value={form.payment_prefix}
                                example="2026-00001"
                                error={error("payment_prefix")}
                                disabled={!canEdit}
                                onChange={(value) => patch("payment_prefix", value)}
                            />
                        </Section>
                    </TabsContent>
                </Tabs>

                <div className="sticky bottom-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-3.5 shadow-lg shadow-slate-900/5 backdrop-blur lg:ml-[300px]">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <ReceiptText size={16} />
                        <span>
                            {isDirty ? "You have unsaved changes." : "All changes are saved."}{" "}
                            Changes affect new documents only.
                        </span>
                    </div>
                    <button
                        type="submit"
                        title={isDirty ? "Save finance settings" : "No changes to save"}
                        disabled={!canEdit || saving || !isDirty}
                        className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-cPrimary500 px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Save size={16} /> {saving ? "Saving..." : "Save Settings"}
                    </button>
                </div>
            </div>
        </form>
    );
}
