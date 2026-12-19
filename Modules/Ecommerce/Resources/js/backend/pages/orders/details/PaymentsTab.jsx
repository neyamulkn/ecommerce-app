import { CreditCard, FileText } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { CollectPaymentModal } from "@backend/components/input/payment";
import { formatCurrency as money } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import OrderPaymentHistory from "../../../components/orders/OrderPaymentHistory";
import { ecommerceOrderService } from "../../../services/ecommerceOrderService";
import { firstError, titleCase } from "./detailHelpers";
import OnlinePaymentsCard from "./OnlinePaymentsCard";
import { OrderTabError, OrderTabLoading } from "./OrderTabState";
import StatusBadge from "./StatusBadge";

export default function PaymentsTab({ orderId, canManage, canRefund, canViewInvoice, refreshKey, onOrderChanged }) {
    const navigate = useNavigate();
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);
    const [collectOpen, setCollectOpen] = useState(false);
    const [collectErrors, setCollectErrors] = useState({});
    const [rejecting, setRejecting] = useState(false);
    const [rejectReason, setRejectReason] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const { data } = await ecommerceOrderService.payments(orderId);
            setOrder(data.data);
        } catch (requestError) {
            setError(firstError(requestError, "Unable to load payment details."));
        } finally {
            setLoading(false);
        }
    }, [orderId, refreshKey]);

    useEffect(() => { load(); }, [load]);
    if (loading) return <OrderTabLoading label="payments" />;
    if (error || !order) return <OrderTabError message={error} onRetry={load} />;

    const refresh = async () => {
        await onOrderChanged?.();
    };

    const collect = async (payload) => {
        setSaving(true);
        setCollectErrors({});
        try {
            const { data } = await ecommerceOrderService.collectPayment(order.id, { ...payload, invoice_id: order.invoice.id });
            setCollectOpen(false);
            toastNotify.success(data.message || "Payment collected successfully.");
            await refresh();
        } catch (requestError) {
            setCollectErrors(Object.fromEntries(Object.entries(requestError.response?.data?.errors || {}).map(([field, messages]) => [field, Array.isArray(messages) ? messages[0] : messages])));
            toastNotify.error(firstError(requestError, "Unable to collect payment."));
        } finally {
            setSaving(false);
        }
    };

    const review = async (action) => {
        setSaving(true);
        try {
            const { data } = action === "verify"
                ? await ecommerceOrderService.verifyPayment(order.id)
                : await ecommerceOrderService.rejectPayment(order.id, rejectReason.trim());
            setRejecting(false);
            setRejectReason("");
            toastNotify.success(data.message);
            await refresh();
        } catch (requestError) {
            toastNotify.error(firstError(requestError, "Unable to review payment."));
        } finally {
            setSaving(false);
        }
    };

    const openProof = async () => {
        try {
            const response = await ecommerceOrderService.paymentProof(order.id, order.payment_proof.id);
            const url = URL.createObjectURL(response.data);
            window.open(url, "_blank", "noopener,noreferrer");
            window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (requestError) {
            toastNotify.error(firstError(requestError, "Unable to open payment proof."));
        }
    };

    const submission = order.payment_submission;
    const canReview = canManage && submission?.status === "pending_review" && order.payment_status !== "paid";

    return (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex items-center gap-2"><CreditCard className="size-5 text-violet-600" /><div><h2 className="font-bold text-slate-900">Payment history</h2><p className="text-xs text-slate-500">Receipts, corrections and refunds for this order.</p></div></div>
                {order.invoice?.payments?.length ? <OrderPaymentHistory order={order} canManage={canManage} canRefund={canRefund} onChanged={refresh} /> : <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">No payments recorded yet.</div>}
            </section>

            <aside className="space-y-5">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-3"><h2 className="font-bold text-slate-900">Payment summary</h2><StatusBadge value={order.payment_status} /></div>
                    <dl className="mt-4 space-y-3 text-sm">
                        <Row label="Method" value={order.payment_method_name || titleCase(order.payment_method) || "Pay later"} />
                        {order.invoice ? <><Row label="Total" value={money(order.invoice.total, order.currency)} /><Row label="Paid" value={money(order.invoice.paid_amount, order.currency)} /><Row label="Due" value={money(order.invoice.due_amount, order.currency)} strong /></> : null}
                    </dl>
                    {canManage && order.invoice && Number(order.invoice.due_amount) > 0 && order.order_status !== "cancelled" ? <button type="button" onClick={() => setCollectOpen(true)} className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700"><CreditCard className="size-4" /> Record payment</button> : null}
                    {canViewInvoice && order.invoice ? <button type="button" onClick={() => navigate(`/admin/invoices/${order.invoice.id}`)} className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-semibold text-blue-700 hover:bg-blue-100"><FileText className="size-4" /> Open invoice</button> : null}
                </section>

                <OnlinePaymentsCard order={order} canManage={canManage} canRefund={canRefund} onChanged={refresh} />

                {submission ? (
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <div className="flex items-center justify-between gap-3"><h2 className="font-bold text-slate-900">Customer submission</h2><StatusBadge value={submission.status} /></div>
                        {submission.reference ? <p className="mt-3 break-all text-sm text-slate-600">Reference: <strong>{submission.reference}</strong></p> : null}
                        {submission.note ? <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{submission.note}</p> : null}
                        {order.payment_proof ? <button type="button" onClick={openProof} className="mt-3 text-sm font-semibold text-blue-600 hover:underline">View payment proof</button> : null}
                        {canReview && Number(order.cod_advance) > 0 ? <p className="mt-3 text-sm text-slate-600">Verifying records the advance of <strong>{money(order.cod_advance, order.currency)}</strong>. The rest is collected on delivery.</p> : null}
                        {canReview && !rejecting ? <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" onClick={() => setRejecting(true)} className="h-10 rounded-xl border border-rose-200 font-semibold text-rose-700">Needs attention</button><button type="button" disabled={saving} onClick={() => review("verify")} className="h-10 rounded-xl bg-emerald-600 font-semibold text-white disabled:opacity-50">Verify payment</button></div> : null}
                        {canReview && rejecting ? <div className="mt-4 space-y-2"><textarea rows={3} value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} placeholder="Explain what the customer needs to correct" className="w-full rounded-xl border border-rose-200 p-3 text-sm outline-none focus:border-rose-400" /><div className="grid grid-cols-2 gap-2"><button type="button" onClick={() => setRejecting(false)} className="h-9 rounded-lg border border-slate-200 text-sm font-semibold">Back</button><button type="button" disabled={saving || !rejectReason.trim()} onClick={() => review("reject")} className="h-9 rounded-lg bg-rose-600 text-sm font-semibold text-white disabled:opacity-50">Send update</button></div></div> : null}
                    </section>
                ) : null}
            </aside>

            <CollectPaymentModal open={collectOpen} title={`Collect payment — ${order.order_number}`} context={order.invoice || { currency: order.currency }} excludedMethods={["cash_on_delivery"]} defaultMethod={order.payment_method || ""} saving={saving} errors={collectErrors} onClose={() => { setCollectOpen(false); setCollectErrors({}); }} onSubmit={collect} />
        </div>
    );
}

function Row({ label, value, strong = false }) {
    return <div className="flex items-start justify-between gap-4"><dt className="text-slate-500">{label}</dt><dd className={`text-right text-slate-800 ${strong ? "font-bold" : "font-semibold"}`}>{value}</dd></div>;
}
