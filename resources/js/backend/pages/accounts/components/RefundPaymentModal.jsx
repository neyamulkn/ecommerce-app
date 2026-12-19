import { RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

import PaymentMethodSelect from "@backend/components/input/PaymentMethodSelect";
import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";

import { formatMoney } from "../shared";

const today = () => getAdminDateInputValue();

const initialForm = (payment, storeCredit, gatewayName) => ({
    amount: payment?.refundable_amount || "",
    refund_destination: storeCredit?.enabled
        && (!gatewayName || storeCredit.default_refund_destination === "store_credit")
        ? storeCredit.default_refund_destination || "original_payment"
        : gatewayName
          ? "gateway"
          : "original_payment",
    method: gatewayName ? "" : payment?.method || "",
    method_info: "",
    reference_no: "",
    refund_date: today(),
    reason: "",
    payment_details: {},
});

function inputClass(error) {
    return `mt-1 w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-cPrimary400 ${error ? "border-rose-400" : "border-slate-200"}`;
}

export default function RefundPaymentModal({
    open,
    payment,
    saving = false,
    errors = {},
    storeCredit = null,
    // Set when the money can be sent back through the online gateway it came from.
    gatewayName = null,
    onClose,
    onSubmit,
}) {
    const [form, setForm] = useState(() => initialForm(payment, storeCredit, gatewayName));

    useEffect(() => {
        if (open) setForm(initialForm(payment, storeCredit, gatewayName));
    }, [open, payment, storeCredit, gatewayName]);

    if (!payment) return null;

    const throughGateway = form.refund_destination === "gateway";
    const requiresExternalSettlement = Boolean(payment.gateway_transaction_id);

    const patch = (values) => setForm((current) => ({ ...current, ...values }));
    const submit = () => onSubmit?.(throughGateway ? {
        through_gateway: true,
        amount: Number(form.amount),
        reason: form.reason.trim(),
    } : {
        amount: Number(form.amount),
        refund_destination: form.refund_destination,
        method: form.refund_destination === "store_credit" ? "store_credit" : form.method,
        method_info: form.refund_destination === "store_credit" ? "Refunded to customer Store Credit" : form.method_info || null,
        reference_no: form.reference_no || null,
        refund_date: form.refund_date,
        reason: form.reason.trim(),
        meta: { payment_details: form.payment_details },
    });

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
            <DialogContent className="w-[min(620px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <RotateCcw size={18} className="text-rose-600" />
                        Issue Refund — {payment.payment_no}
                    </DialogTitle>
                </DialogHeader>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                            <p className="text-xs text-slate-400">Original Payment</p>
                            <p className="mt-1 font-bold text-slate-900">{formatMoney(payment.amount, payment.currency)}</p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-400">Already Refunded</p>
                            <p className="mt-1 font-semibold text-amber-600">{formatMoney(payment.refunded_amount, payment.currency)}</p>
                        </div>
                        <div>
                            <p className="text-xs text-slate-400">Refundable Balance</p>
                            <p className="mt-1 font-bold text-rose-600">{formatMoney(payment.refundable_amount, payment.currency)}</p>
                        </div>
                    </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-sm font-medium text-slate-700">
                        Refund Amount <span className="text-rose-600">*</span>
                        <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            max={payment.refundable_amount}
                            value={form.amount}
                            className={inputClass(errors.amount)}
                            onChange={(event) => patch({ amount: event.target.value })}
                        />
                        {errors.amount ? <span className="mt-1 block text-xs text-rose-600">{errors.amount}</span> : null}
                    </label>

                    {throughGateway ? null : <label className="text-sm font-medium text-slate-700">
                        Refund Date <span className="text-rose-600">*</span>
                        <input
                            type="date"
                            max={today()}
                            value={form.refund_date}
                            className={inputClass(errors.refund_date)}
                            onChange={(event) => patch({ refund_date: event.target.value })}
                        />
                        {errors.refund_date ? <span className="mt-1 block text-xs text-rose-600">{errors.refund_date}</span> : null}
                    </label>}

                    {storeCredit?.enabled || gatewayName ? (
                        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                            {gatewayName ? (
                                <DestinationOption
                                    selected={throughGateway}
                                    title={`Send back with ${gatewayName}`}
                                    note="To the card or wallet the customer paid with. Nothing else to do."
                                    onClick={() => patch({ refund_destination: "gateway" })}
                                />
                            ) : null}
                            <DestinationOption
                                selected={form.refund_destination === "original_payment"}
                                title={gatewayName ? "I paid it back myself" : "Original payment method"}
                                note={gatewayName ? "Only records cash, a bank or a mobile transfer you already sent." : "Return funds using the original or selected payout method."}
                                onClick={() => patch({ refund_destination: "original_payment" })}
                            />
                            {storeCredit?.enabled ? (
                                <DestinationOption
                                    selected={form.refund_destination === "store_credit"}
                                    title="Store Credit"
                                    note={`Available immediately. Current balance: ${formatMoney(storeCredit.balance, payment.currency)}`}
                                    onClick={() => patch({ refund_destination: "store_credit" })}
                                />
                            ) : null}
                        </div>
                    ) : null}

                    {form.refund_destination === "original_payment" ? <div className="sm:col-span-2">
                        <p className="text-sm font-medium text-slate-700">
                            Refund Method <span className="text-rose-600">*</span>
                        </p>
                        <PaymentMethodSelect
                            usage="refund"
                            key={`${payment.id}-${open}`}
                            value={form.method}
                            className={inputClass(errors.method)}
                            error={Boolean(errors.method)}
                            detailsContext="refund"
                            detailsValue={form.payment_details}
                            referenceValue={form.reference_no}
                            detailsErrors={errors}
                            referenceError={errors.reference_no}
                            onChange={(method) => patch({ method })}
                            onDetailsChange={(payment_details) => patch({
                                payment_details,
                                method_info: payment_details?.method_info || "",
                            })}
                            onReferenceChange={(reference_no) => patch({ reference_no })}
                        />
                        {errors.method ? <span className="mt-1 block text-xs text-rose-600">{errors.method}</span> : null}
                        {errors.method_info ? <span className="mt-1 block text-xs text-rose-600">{errors.method_info}</span> : null}
                    </div> : null}

                    <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                        Refund Reason <span className="text-rose-600">*</span>
                        <textarea
                            rows={3}
                            maxLength={1000}
                            value={form.reason}
                            className={inputClass(errors.reason)}
                            placeholder="Why is this valid customer payment being returned?"
                            onChange={(event) => patch({ reason: event.target.value })}
                        />
                        {errors.reason ? <span className="mt-1 block text-xs text-rose-600">{errors.reason}</span> : null}
                    </label>

                </div>

                {errors.payment ? (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                        {errors.payment}
                    </div>
                ) : null}

                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                    {throughGateway
                        ? `${gatewayName} sends the money back and the refund is recorded here. Banks can take 7 to 10 working days.`
                        : form.refund_destination === "store_credit"
                        ? "The approved amount will be added instantly to this customer's Store Credit. It can be used at checkout but cannot be withdrawn or transferred."
                        : requiresExternalSettlement && !gatewayName
                        ? "Online payment detected. Complete the refund in the payment provider first. This action only records that completed provider refund and recalculates the linked balance."
                        : "Return the money using the selected method before submitting. This action records the refund as completed and recalculates the linked balance; it does not initiate a bank, card, or mobile transfer."}
                </div>

                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                    <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
                    <Button type="button" variant="destructive" disabled={saving} onClick={submit}>
                        {throughGateway
                            ? saving ? "Sending refund..." : "Send refund"
                            : saving
                            ? "Recording Refund..."
                            : requiresExternalSettlement && !gatewayName
                              ? "I've refunded it — record"
                              : "Record completed refund"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function DestinationOption({ selected, title, note, onClick }) {
    return (
        <button type="button" onClick={onClick} className={`rounded-xl border p-4 text-left ${selected ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500" : "border-slate-200 hover:bg-slate-50"}`}>
            <span className="block font-semibold text-slate-900">{title}</span>
            <span className="mt-1 block text-xs leading-5 text-slate-500">{note}</span>
        </button>
    );
}
