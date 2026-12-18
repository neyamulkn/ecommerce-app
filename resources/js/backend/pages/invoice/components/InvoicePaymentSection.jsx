import { memo, useCallback, useEffect, useRef } from "react";

import { usePaymentMethods } from "@backend/components/input/payment";
import PaymentMethodSelect from "@backend/components/input/PaymentMethodSelect";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

function inputClass(hasError = false) {
    return `w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2 ${
        hasError
            ? "border-rose-300 focus:ring-rose-500/20"
            : "border-slate-200 focus:ring-cPrimary500/20"
    }`;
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

function InvoicePaymentSection({ receivePayment, payment, dueAmount, currency = getDefaultCurrencyCode(), errors = {}, onReceivePaymentChange, onChange }) {
    const { methods: paymentMethods } = usePaymentMethods("receive");
    const set = useCallback((field, value) => onChange?.({ ...payment, [field]: value }), [onChange, payment]);
    const invoiceTotal = Number(dueAmount || 0);
    const receivedAmount = Number(payment.amount || 0);
    const hasReceivedAmount = receivedAmount > 0;
    const exceedsTotal = hasReceivedAmount && receivedAmount > invoiceTotal;
    const remainingDue = Math.max(0, invoiceTotal - receivedAmount);
    const hasRemainingDue = hasReceivedAmount && !exceedsTotal && remainingDue > 0;
    const autoFilledAmount = useRef(false);
    const error = useCallback((name) => {
        const messages = errors[name];
        return Array.isArray(messages) ? messages[0] : messages;
    }, [errors]);
    const paymentDetails = payment.payment_details || {};
    const paymentMethodType = paymentMethods.find((method) => method.value === payment.method)?.type || "other";
    const changeMethod = useCallback((method) => onChange?.({
        ...payment,
        method,
        reference_no: "",
        payment_details: {},
    }), [onChange, payment]);
    const changeDetails = useCallback((payment_details) => set("payment_details", payment_details), [set]);
    const changeReference = useCallback((reference_no) => set("reference_no", reference_no), [set]);
    const enableReceivePayment = useCallback(() => {
        onReceivePaymentChange?.(true);

        if (!payment.amount) {
            autoFilledAmount.current = true;
            if (invoiceTotal > 0) onChange?.({ ...payment, amount: invoiceTotal.toFixed(2) });
        }
    }, [invoiceTotal, onChange, onReceivePaymentChange, payment]);
    const changeAmount = useCallback((amount) => {
        autoFilledAmount.current = false;
        set("amount", amount);
    }, [set]);

    useEffect(() => {
        if (!receivePayment || !autoFilledAmount.current || invoiceTotal <= 0) return;

        const fullAmount = invoiceTotal.toFixed(2);
        if (String(payment.amount) !== fullAmount) {
            onChange?.({ ...payment, amount: fullAmount });
        }
    }, [invoiceTotal, onChange, payment, receivePayment]);

    return (
        <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4">
                <h3 className="text-sm font-bold text-slate-900">Payment</h3>
                <p className="mt-1 text-xs text-slate-500">Save as unpaid or record the customer payment while issuing this invoice.</p>
            </div>

            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:gap-6">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input type="radio" name="receive_payment" checked={!receivePayment} onChange={() => onReceivePaymentChange?.(false)} />
                    Save as Unpaid
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input type="radio" name="receive_payment" checked={receivePayment} onChange={enableReceivePayment} />
                    Receive Payment Now
                </label>
            </div>

            {receivePayment ? (
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Received Amount" required error={error("payment.amount")}>
                        <input
                            type="number"
                            name="payment.amount"
                            required
                            min="0.01"
                            step="0.01"
                            max={invoiceTotal > 0 ? invoiceTotal : undefined}
                            value={payment.amount ?? ""}
                            className={inputClass(exceedsTotal || error("payment.amount"))}
                            aria-invalid={Boolean(exceedsTotal || error("payment.amount"))}
                            placeholder={`Up to ${money(invoiceTotal, currency)}`}
                            onChange={(event) => changeAmount(event.target.value)}
                        />
                        {exceedsTotal ? <p className="mt-1 text-xs font-medium text-rose-600">Received amount cannot exceed the invoice total.</p> : null}
                    </Field>
                    <Field label={paymentMethodType === "bank" ? "Transfer Date" : "Payment Date"} required error={error("payment.date")}>
                        <input type="date" name="payment.date" required value={payment.date || ""} className={inputClass(error("payment.date"))} onChange={(event) => set("date", event.target.value)} />
                    </Field>
                    {hasRemainingDue ? (
                        <div className={`flex items-center justify-between gap-4 rounded-lg border px-4 py-3 sm:col-span-2 ${
                            exceedsTotal ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-slate-50"
                        }`}>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Due After Payment</p>
                                <p className="mt-1 text-xs text-slate-500">
                                    Total {money(invoiceTotal, currency)} - Received {money(receivedAmount, currency)}
                                </p>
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
                                value={payment.method || ""}
                                name="payment.method"
                                required
                                className={inputClass(error("payment.method"))}
                                detailsValue={paymentDetails}
                                referenceValue={payment.reference_no || ""}
                                detailsErrors={{
                                    method_info: error("payment.meta.payment_details.method_info"),
                                }}
                                referenceError={error("payment.reference_no")}
                                resetDetailsOnChange={false}
                                onChange={changeMethod}
                                onInput={(event) => changeMethod(event.currentTarget.value)}
                                onDetailsChange={changeDetails}
                                onReferenceChange={changeReference}
                            />
                        </div>
                        {error("payment.method") ? <p className="mt-1 text-xs text-rose-600">{error("payment.method")}</p> : null}
                    </div>
                    <Field label="Payment Note" error={error("payment.note")} className="sm:col-span-2">
                        <textarea name="payment.note" maxLength={1000} rows={2} value={payment.note || ""} className={`col-span-2 ${inputClass(error("payment.note"))}`} onChange={(event) => set("note", event.target.value)} />
                    </Field>
                </div>
            ) : null}
        </div>
    );
}

export default memo(InvoicePaymentSection);
