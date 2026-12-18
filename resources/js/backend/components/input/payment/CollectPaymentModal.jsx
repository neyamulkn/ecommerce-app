import { CreditCard } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { convertToBusinessCurrency, formatBusinessAmount as money } from "@backend/utils/documentCurrency";

import PaymentMethodSelect from "../PaymentMethodSelect";
import { usePaymentMethods } from "./usePaymentMethods";

function today() {
    return getAdminDateInputValue();
}

const emptyForm = {
    amount: "",
    paid_at: today(),
    method: "",
    reference_no: "",
    note: "",
    payment_details: {},
};

export default function CollectPaymentModal({ open, title = "Collect Payment", context = {}, excludedMethods = [], defaultMethod = "", saving = false, errors = {}, onClose, onSubmit }) {
    const { methods: paymentMethods } = usePaymentMethods("receive");
    const [form, setForm] = useState(emptyForm);
    const dueAmount = Number(context.due_amount || 0);
    const currency = context.currency || "BDT";
    const documentCurrency = context.currency_snapshot?.currency || currency;
    const invoiceRate = Number(context.currency_snapshot?.rate || 1);
    const differentCurrency = documentCurrency !== currency;
    const documentDue = Number(context.document_values?.due_amount ?? (dueAmount <= 0 ? 0
        : Math.max(0, Math.round((Number(context.currency_snapshot?.values?.total ?? Number(context.total || 0) / invoiceRate)
            - Number(context.paid_amount || 0) / invoiceRate) * 100) / 100)));
    const selectedCurrency = differentCurrency ? form.payment_currency || documentCurrency : currency;
    const selectedRate = selectedCurrency === currency ? 1 : invoiceRate;
    const selectedDue = selectedCurrency === currency ? dueAmount : documentDue;
    const businessAmount = Number(form.amount) === selectedDue
        ? dueAmount : convertToBusinessCurrency(form.amount || 0, selectedRate);

    useEffect(() => {
        if (!open) return;
        setForm({ ...emptyForm, payment_currency: documentCurrency, amount: dueAmount > 0 ? String(differentCurrency ? documentDue : dueAmount) : "", paid_at: today(), payment_details: {} });
    }, [open, dueAmount, documentDue, documentCurrency, differentCurrency]);

    // Start on the method the customer chose (e.g. Cash on an order paid on delivery), when it can receive money.
    useEffect(() => {
        if (!open || !defaultMethod || !paymentMethods.some((method) => method.value === defaultMethod)) return;
        setForm((current) => (current.method ? current : { ...current, method: defaultMethod }));
    }, [open, defaultMethod, paymentMethods]);

    const paymentDetails = form.payment_details || emptyForm.payment_details;
    const paymentMethodType = paymentMethods.find((method) => method.value === form.method)?.type || "other";
    const detailErrors = useMemo(
        () => Object.fromEntries(
            Object.entries(errors)
                .filter(([key]) => key.startsWith("meta.payment_details."))
                .map(([key, value]) => [key.replace("meta.payment_details.", ""), value])
        ),
        [errors]
    );
    const set = useCallback((field, value) => setForm((current) => ({ ...current, [field]: value })), []);
    const changeMethod = useCallback((method) => setForm((current) => ({
        ...current,
        method,
        reference_no: "",
        payment_details: {},
    })), []);
    const changeDetails = useCallback((value) => set("payment_details", value), [set]);
    const changeReference = useCallback((value) => set("reference_no", value), [set]);

    const submit = (event) => {
        event.preventDefault();
        onSubmit?.({
            amount: Number(form.amount || 0),
            ...(differentCurrency ? { payment_currency: selectedCurrency } : {}),
            method: form.method,
            paid_at: form.paid_at,
            reference_no: form.reference_no,
            note: form.note,
            meta: { payment_details: paymentDetails },
        });
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
            <DialogContent className="w-[min(560px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <CreditCard size={18} /> {title}
                    </DialogTitle>
                </DialogHeader>

                <form className="space-y-4" onSubmit={submit}>
                    <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-3">
                        <Summary label="Total" value={money(context.total, currency)} />
                        <Summary label="Paid" value={money(context.paid_amount, currency)} tone="emerald" />
                        <Summary label="Due" value={money(context.due_amount, currency)} tone={dueAmount > 0 ? "rose" : "emerald"} />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label={differentCurrency ? "Amount" : `Amount (${selectedCurrency})`} error={errors.amount}>
                            <div className={`flex overflow-hidden rounded-lg border focus-within:ring-2 focus-within:ring-cPrimary500/20 ${errors.amount || errors.payment_currency ? "border-rose-300" : "border-slate-200"}`}>
                                {differentCurrency ? (
                                    <select aria-label="Payment currency" title="Payment currency" value={selectedCurrency} className="w-24 shrink-0 border-0 border-r border-slate-200 bg-slate-50 px-2 py-2 text-sm font-medium text-slate-700 outline-none" onChange={(event) => {
                                        const nextCurrency = event.target.value;
                                        const nextRate = nextCurrency === currency ? 1 : invoiceRate;
                                        const nextDue = nextCurrency === currency ? dueAmount : documentDue;
                                        setForm((current) => ({ ...current, payment_currency: nextCurrency, amount: current.amount === "" ? "" : String(Number(current.amount) === selectedDue ? nextDue : Math.round(businessAmount / nextRate * 100) / 100) }));
                                    }}>
                                        <option value={documentCurrency}>{documentCurrency}</option>
                                        <option value={currency}>{currency}</option>
                                    </select>
                                ) : null}
                                <input aria-label={`Amount in ${selectedCurrency}`} type="number" min="0.01" max={selectedDue > 0 ? selectedDue : undefined} step="0.01" value={form.amount} className="min-w-0 flex-1 border-0 bg-white px-3 py-2 text-sm outline-none" onChange={(event) => set("amount", event.target.value)} required />
                            </div>
                            {errors.payment_currency ? <p className="mt-1 text-xs font-medium text-rose-600">{errors.payment_currency}</p> : null}
                            {differentCurrency && selectedCurrency !== currency ? (
                                <div className="mt-2 space-y-1 text-xs font-normal text-slate-500">
                                    <p>Exchange Rate: 1 {documentCurrency} = {invoiceRate} {currency} · Invoice rate</p>
                                    <p className="font-medium text-slate-700">{money(businessAmount, currency)} will be recorded.</p>
                                </div>
                            ) : null}
                        </Field>
                        <Field label={paymentMethodType === "bank" ? "Transfer Date" : "Payment Date"} error={errors.paid_at}>
                            <input type="date" value={form.paid_at} className={inputClass(errors.paid_at)} onChange={(event) => set("paid_at", event.target.value)} required />
                        </Field>
                        <div className="sm:col-span-2">
                            <p className="text-sm font-medium text-slate-700">Method</p>
                            <div className="mt-1">
                                <PaymentMethodSelect
                                    value={form.method}
                                    excludedValues={excludedMethods}
                                    className={inputClass(errors.method)}
                                    error={Boolean(errors.method)}
                                    detailsValue={paymentDetails}
                                    detailsErrors={detailErrors}
                                    referenceValue={form.reference_no}
                                    referenceError={errors.reference_no}
                                    resetDetailsOnChange={false}
                                    onChange={changeMethod}
                                    onDetailsChange={changeDetails}
                                    onReferenceChange={changeReference}
                                    required
                                />
                            </div>
                            {errors.method ? <p className="mt-1 text-xs font-medium text-rose-600">{errors.method}</p> : null}
                        </div>
                    </div>

                    <Field label="Note" error={errors.note}>
                        <textarea value={form.note} rows={3} className={inputClass(errors.note)} placeholder="Optional payment note" onChange={(event) => set("note", event.target.value)} />
                    </Field>

                    <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={saving}>{saving ? "Collecting..." : "Collect Payment"}</Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function Summary({ label, value, tone = "slate" }) {
    const toneClass = tone === "emerald" ? "text-emerald-600" : tone === "rose" ? "text-rose-600" : "text-slate-900";
    return (
        <div>
            <p className="text-xs font-semibold uppercase text-slate-400">{label}</p>
            <p className={`mt-1 text-sm font-bold ${toneClass}`}>{value}</p>
        </div>
    );
}

function Field({ label, error, children }) {
    return (
        <label className="block text-sm font-medium text-slate-700">
            <span>{label}</span>
            <div className="mt-1">{children}</div>
            {error ? <p className="mt-1 text-xs font-medium text-rose-600">{error}</p> : null}
        </label>
    );
}

function inputClass(error) {
    return `w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cPrimary500/20 ${error ? "border-rose-300" : "border-slate-200"}`;
}
