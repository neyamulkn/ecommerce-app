import { useEffect, useState } from "react";

import PaymentMethodSelect from "@backend/components/input/PaymentMethodSelect";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

import { runPeriodLabel } from "../payrollPeriod";

const today = () => getAdminDateInputValue();
const inputClass = (error) => `w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-cPrimary500/20 ${error ? "border-rose-300" : "border-slate-200"}`;

function emptyPayment() {
    return { date: today(), method: "", reference_no: "", note: "", payment_details: {}, attachment: null };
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

export default function MarkPayrollPaidModal({ open, run, saving, errors = {}, onClose, onSubmit }) {
    const [form, setForm] = useState(() => emptyPayment());
    const currency = getDefaultCurrencyCode();

    useEffect(() => { if (open) setForm(emptyPayment()); }, [open]);

    const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));
    const submit = (event) => {
        event.preventDefault();
        onSubmit({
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
                <DialogHeader><DialogTitle>Mark Payroll as Paid</DialogTitle></DialogHeader>
                <form className="space-y-4" onSubmit={submit}>
                    <div className="rounded-lg bg-slate-50 p-4 text-sm">
                        <p className="text-xs text-slate-400">{run ? `${runPeriodLabel(run)} · Net Payable` : "Net Payable"}</p>
                        <p className="text-lg font-bold text-emerald-600">{money(run?.total_net, currency)}</p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Payment Amount" required>
                            <input type="text" disabled value={money(run?.total_net, currency)} className={`${inputClass()} bg-slate-50 text-slate-500`} />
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
                                    detailsErrors={{ method_info: errors["meta.payment_details.method_info"] }}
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
                        <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Mark as Paid"}</Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
