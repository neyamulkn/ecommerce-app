import { AlertTriangle, Copy, Globe2 } from "lucide-react";
import { useState } from "react";

import { formatCurrency as money } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceOrderService } from "../../../services/ecommerceOrderService";
import { firstError } from "./detailHelpers";
import StatusBadge from "./StatusBadge";

/** What happened at the payment gateways, and the link a customer can pay with (also for phone orders). */
export default function OnlinePaymentsCard({ order, canManage, canRefund, onChanged }) {
    const [saving, setSaving] = useState(false);
    const online = order.online;

    if (!online || (!online.pay_url && !online.payments.length && !online.waiting)) return null;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(online.pay_url);
            toastNotify.success("Payment link copied. Send it to the customer.");
        } catch {
            toastNotify.error("Copy is blocked by the browser.");
        }
    };
    const run = async (request) => {
        setSaving(true);
        try {
            const { data } = await request();
            toastNotify.success(data.message);
            await onChanged();
        } catch (error) {
            toastNotify.error(firstError(error, "This did not work. Please try again."));
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-bold text-slate-900">
                <Globe2 className="size-5 text-blue-600" /> Online payment
            </h2>
            {online.waiting ? (
                <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-900">
                    The customer has not paid yet, so do not pack this order.
                </p>
            ) : null}
            {online.risky ? (
                <p className="mt-3 flex gap-2 rounded-xl bg-rose-50 p-3 text-sm leading-6 text-rose-800">
                    <AlertTriangle className="mt-1 size-4 shrink-0" /> Check this payment before shipping. See the note below.
                </p>
            ) : null}
            {online.pay_url && canManage ? (
                <button
                    type="button"
                    onClick={copy}
                    className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                >
                    <Copy className="size-4" /> Copy payment link ({money(online.amount_to_pay, order.currency)})
                </button>
            ) : null}
            {online.payments.length ? (
                <ul className="mt-4 space-y-4 text-sm">
                    {online.payments.map((payment) => (
                        <li key={payment.id} className="border-t border-slate-100 pt-4 first:border-0 first:pt-0">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="font-semibold text-slate-800">
                                        {payment.gateway}
                                        {payment.label ? ` · ${payment.label}` : ""}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {money(payment.charged_amount, payment.charged_currency)} · {payment.number}
                                    </p>
                                </div>
                                <StatusBadge value={payment.status} />
                            </div>
                            {payment.note ? <p className="mt-2 text-xs leading-5 text-slate-600">{payment.note}</p> : null}
                            {payment.refunds.map((refund) => (
                                <div key={refund.id} className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                                    <span className="flex items-center justify-between gap-2">
                                        Refund {money(refund.amount, order.currency)} <StatusBadge value={refund.status} />
                                    </span>
                                    {refund.note ? <span className="mt-1 block">{refund.note}</span> : null}
                                </div>
                            ))}
                            {payment.status === "review" ? (
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {canRefund && payment.can_refund ? (
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={() => run(() => ecommerceOrderService.refundOnlineReview(order.id, payment.id))}
                                            className="h-9 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white disabled:opacity-50"
                                        >
                                            Send the money back
                                        </button>
                                    ) : null}
                                    {canManage ? (
                                        <button
                                            type="button"
                                            disabled={saving}
                                            onClick={() => run(() => ecommerceOrderService.closeOnlineReview(order.id, payment.id))}
                                            className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 disabled:opacity-50"
                                        >
                                            I handled it
                                        </button>
                                    ) : null}
                                </div>
                            ) : null}
                        </li>
                    ))}
                </ul>
            ) : null}
        </section>
    );
}
