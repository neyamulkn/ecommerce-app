import { memo, useCallback, useEffect, useRef } from "react";

import { usePaymentMethods } from "@backend/components/input/payment";
import PaymentMethodSelect from "@backend/components/input/PaymentMethodSelect";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

import { inputClass } from "../expenseFormUtils";
import ExpenseFormField from "./ExpenseFormField";

function ExpensePaymentSection({ form, total, currency = getDefaultCurrencyCode(), errors, onPatch, onChange }) {
    const { methods: paymentMethods } = usePaymentMethods("pay");
    const payment = form.payment;
    const paymentDetails = payment.payment_details || {};
    const paymentMethodType = paymentMethods.find((method) => method.value === payment.method)?.type || "other";
    const existingPaidAmount = Number(form.existing_paid_amount || 0);
    const payableAmount = Math.max(0, total - existingPaidAmount);
    const paidAmount = Number(payment.amount || 0);
    const hasPaidAmount = paidAmount > 0;
    const exceedsTotal = hasPaidAmount && paidAmount > payableAmount;
    const remainingDue = Math.max(0, payableAmount - paidAmount);
    const hasRemainingDue = hasPaidAmount && !exceedsTotal && remainingDue > 0;
    const autoFilledAmount = useRef(false);

    const set = useCallback(
        (field, value) => onChange?.({ ...payment, [field]: value }),
        [onChange, payment],
    );
    const changeMethod = useCallback((method) => onChange?.({
        ...payment,
        method,
        reference_no: "",
        payment_details: {},
    }), [onChange, payment]);
    const changeDetails = useCallback(
        (payment_details) => set("payment_details", payment_details),
        [set],
    );
    const changeReference = useCallback(
        (reference_no) => set("reference_no", reference_no),
        [set],
    );
    const enablePayNow = useCallback(() => {
        onPatch({ pay_now: true });

        if (!payment.amount) {
            autoFilledAmount.current = true;
            if (payableAmount > 0) onChange?.({ ...payment, amount: payableAmount.toFixed(2) });
        }
    }, [onChange, onPatch, payment, payableAmount]);
    const changeAmount = useCallback((amount) => {
        autoFilledAmount.current = false;
        set("amount", amount);
    }, [set]);

    useEffect(() => {
        if (!form.pay_now || !autoFilledAmount.current || payableAmount <= 0) return;

        const fullAmount = payableAmount.toFixed(2);
        if (String(payment.amount) !== fullAmount) {
            onChange?.({ ...payment, amount: fullAmount });
        }
    }, [form.pay_now, onChange, payment, payableAmount]);

    return (
        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 font-bold text-slate-900">Payment Option</h2>
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:gap-6">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input type="radio" name="pay_now" checked={!form.pay_now} onChange={() => onPatch({ pay_now: false })} /> {existingPaidAmount > 0 ? "No additional payment" : "Unpaid"}
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input type="radio" name="pay_now" checked={form.pay_now} onChange={enablePayNow} /> Pay Now
                </label>
            </div>

            {form.pay_now ? (
                <div className="grid gap-4 sm:grid-cols-2">
                    <ExpenseFormField label={`Payment Amount (${currency})`} required error={errors["payment.amount"]}>
                        <input
                            type="number"
                            name="payment.amount"
                            required
                            min="1"
                            max={payableAmount}
                            step="1"
                            value={payment.amount ?? ""}
                            className={inputClass(errors["payment.amount"] || exceedsTotal)}
                            aria-invalid={Boolean(errors["payment.amount"] || exceedsTotal)}
                            placeholder={`Up to ${money(payableAmount, currency)}`}
                            onChange={(event) => changeAmount(event.target.value)}
                        />
                        {exceedsTotal ? <p className="mt-1 text-xs font-medium text-rose-600">Payment amount cannot exceed the remaining expense balance.</p> : null}
                    </ExpenseFormField>
                    <ExpenseFormField label={paymentMethodType === "bank" ? "Transfer Date" : "Payment Date"} required error={errors["payment.date"]}>
                        <input type="date" name="payment.date" required value={payment.date || ""} className={inputClass(errors["payment.date"])} onChange={(event) => set("date", event.target.value)} />
                    </ExpenseFormField>

                    {hasRemainingDue ? (
                        <div className={`flex items-center justify-between gap-4 rounded-lg border px-4 py-3 sm:col-span-2 ${
                            exceedsTotal ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-slate-50"
                        }`}>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Due After Payment</p>
                                <p className="mt-1 text-xs text-slate-500">Total {money(total, currency)} - Paid {money(existingPaidAmount + paidAmount, currency)}</p>
                            </div>
                            <p className={`shrink-0 text-lg font-bold tabular-nums ${exceedsTotal ? "text-rose-700" : "text-slate-900"}`}>
                                {money(remainingDue, currency)}
                            </p>
                        </div>
                    ) : null}

                    <div className="sm:col-span-2">
                        <p className="text-sm font-medium text-slate-700">Payment Method <span className="text-rose-500" aria-hidden="true">*</span></p>
                        <div className="mt-1">
                            <PaymentMethodSelect
                                usage="pay"
                                value={payment.method || ""}
                                name="payment.method"
                                required
                                className={inputClass(errors["payment.method"])}
                                detailsValue={paymentDetails}
                                detailsErrors={{
                                    method_info: errors["payment.meta.payment_details.method_info"],
                                }}
                                referenceValue={payment.reference_no || ""}
                                resetDetailsOnChange={false}
                                onChange={changeMethod}
                                onInput={(event) => changeMethod(event.currentTarget.value)}
                                onDetailsChange={changeDetails}
                                onReferenceChange={changeReference}
                            />
                        </div>
                        {errors["payment.method"] ? <p className="mt-1 text-xs text-rose-600">{errors["payment.method"]}</p> : null}
                    </div>

                    <ExpenseFormField label="Payment Proof" className="sm:col-span-2">
                        <input type="file" name="payment_attachment" accept=".pdf,.jpg,.jpeg,.png,.webp" data-max-size="10MB" className={inputClass()} onChange={(event) => onPatch({ payment_attachment: event.target.files?.[0] || null })} />
                    </ExpenseFormField>
                    <ExpenseFormField label="Payment Note" className="sm:col-span-2">
                        <textarea name="payment.note" maxLength={1000} rows={2} value={payment.note || ""} className={inputClass()} onChange={(event) => set("note", event.target.value)} />
                    </ExpenseFormField>
                </div>
            ) : null}
        </section>
    );
}

export default memo(ExpensePaymentSection);
