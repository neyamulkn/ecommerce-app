import { useEffect, useState } from "react";

import PaymentMethodSelect from "@backend/components/input/PaymentMethodSelect";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

const today = () => getAdminDateInputValue();
const inputClass = (error) => `w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cPrimary500/20 ${error ? "border-rose-300" : "border-slate-200"}`;

function emptyPayment(amount = "") {
    return {
        amount,
        date: today(),
        method: "",
        reference_no: "",
        note: "",
        payment_details: {},
        attachment: null,
    };
}

function Field({ label, required = false, error, children, className = "" }) {
    return (
        <label className={`block text-sm font-medium text-slate-700 ${className}`}>
            <span>{label}{required ? <span className="text-rose-500" aria-hidden="true"> *</span> : null}</span>
            <div className="mt-1">{children}</div>
            {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
        </label>
    );
}

export default function ExpensePaymentModal({ open, expense, saving, errors = {}, onClose, onSubmit }) {
    const [form, setForm] = useState(() => emptyPayment());
    const currency = expense?.currency || getDefaultCurrencyCode();

    useEffect(() => {
        if (open) setForm(emptyPayment(String(expense?.due_amount || "")));
    }, [open, expense?.due_amount]);

    const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));
    const submit = (event) => {
        event.preventDefault();
        onSubmit({
            amount: Number(form.amount),
            date: form.date,
            method: form.method,
            reference_no: form.reference_no || null,
            note: form.note || null,
            meta: { payment_details: form.payment_details },
            attachment: form.attachment,
        });
    };

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <DialogContent className="w-[min(600px,calc(100vw-2rem))]">
                <DialogHeader><DialogTitle>Pay Expense</DialogTitle></DialogHeader>
                <form className="space-y-4" onSubmit={submit}>
                    <div className="grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-4 text-sm">
                        <div><p className="text-xs text-slate-400">Total</p><p className="font-bold">{money(expense?.total_amount, currency)}</p></div>
                        <div><p className="text-xs text-slate-400">Paid</p><p className="font-bold text-emerald-600">{money(expense?.paid_amount, currency)}</p></div>
                        <div><p className="text-xs text-slate-400">Due</p><p className="font-bold text-rose-600">{money(expense?.due_amount, currency)}</p></div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Payment Amount" required error={errors.amount}>
                            <input type="number" min="0.01" max={expense?.due_amount} step="0.01" required value={form.amount} className={inputClass(errors.amount)} onChange={(event) => set("amount", event.target.value)} />
                        </Field>
                        <Field label="Payment Date" required error={errors.date}>
                            <input type="date" required value={form.date} className={inputClass(errors.date)} onChange={(event) => set("date", event.target.value)} />
                        </Field>
                        <div className="sm:col-span-2">
                            <p className="text-sm font-medium text-slate-700">Payment Method <span className="text-rose-500" aria-hidden="true">*</span></p>
                            <div className="mt-1">
                                <PaymentMethodSelect
                                    usage="pay"
                                    value={form.method}
                                    className={inputClass(errors.method)}
                                    detailsValue={form.payment_details}
                                    detailsErrors={{
                                        method_info: errors["meta.payment_details.method_info"],
                                    }}
                                    referenceValue={form.reference_no}
                                    resetDetailsOnChange={false}
                                    onChange={(method) => setForm((current) => ({ ...current, method, reference_no: "", payment_details: {} }))}
                                    onDetailsChange={(value) => set("payment_details", value)}
                                    onReferenceChange={(value) => set("reference_no", value)}
                                    required
                                />
                            </div>
                        </div>
                        <Field label="Payment Proof">
                            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className={inputClass()} onChange={(event) => set("attachment", event.target.files?.[0] || null)} />
                        </Field>
                        <Field label="Note" error={errors.note}>
                            <textarea rows={2} value={form.note} className={inputClass(errors.note)} onChange={(event) => set("note", event.target.value)} />
                        </Field>
                    </div>

                    <div className="flex justify-end gap-2 border-t pt-4">
                        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                        <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Record Payment"}</Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
