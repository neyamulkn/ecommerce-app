import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";
import { getPaymentDisplayStatus } from "@backend/utils/paymentStatus";

function formatDate(value) {
    if (!value) return "-";
    return adminFormatDate(value);
}

function titleCase(value) {
    return String(value || "-")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatusBadge({ value }) {
    const color = {
        paid: "border-emerald-100 bg-emerald-50 text-emerald-700",
        partial: "border-amber-100 bg-amber-50 text-amber-700",
        partially_refunded: "border-red-200 bg-red-100 text-red-700",
        completed: "border-emerald-100 bg-emerald-50 text-emerald-700",
        pending: "border-amber-100 bg-amber-50 text-amber-700",
        failed: "border-rose-100 bg-rose-50 text-rose-700",
        cancelled: "border-red-200 bg-red-100 text-red-700",
        refunded: "border-red-200 bg-red-100 text-red-700",
        refund_completed: "border-red-200 bg-red-100 text-red-700",
    }[value] || "border-slate-100 bg-slate-50 text-slate-700";

    return (
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${color}`}>
            {titleCase(value)}
        </span>
    );
}

export default function PaymentHistoryTable({ invoice, renderActions = null }) {
    const payments = invoice?.payments || [];
    const currency = invoice?.currency || getDefaultCurrencyCode();
    const hasActions = typeof renderActions === "function";

    return (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                    <tr>
                        <th className="px-4 py-3 font-semibold">Payment No</th>
                        <th className="px-4 py-3 font-semibold">Date</th>
                        <th className="px-4 py-3 font-semibold">Method</th>
                        <th className="px-4 py-3 font-semibold">Amount</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Received By</th>
                        {hasActions ? <th className="px-4 py-3 font-semibold">Actions</th> : null}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {payments.length === 0 ? (
                        <tr>
                            <td colSpan={hasActions ? 7 : 6} className="px-4 py-8 text-center text-slate-500">
                                No payments recorded yet.
                            </td>
                        </tr>
                    ) : (
                        payments.map((payment) => (
                            <tr key={payment.id} className="hover:bg-slate-50">
                                <td className="px-4 py-3 font-semibold text-slate-900">
                                    <span className="block">{payment.payment_no}</span>
                                    {payment.type === "refund" && payment.original_payment_no ? (
                                        <span className="mt-0.5 block text-xs font-normal text-slate-500">
                                            Refund of {payment.original_payment_no}
                                        </span>
                                    ) : null}
                                </td>
                                <td className="px-4 py-3 text-slate-600">{formatDate(payment.paid_at || payment.created_at)}</td>
                                <td className="px-4 py-3 text-slate-600">
                                    <span className="block">{formatPaymentMethod(payment.method)}</span>
                                    {payment.type === "refund" && payment.settlement_mode ? (
                                        <span className="mt-0.5 block text-[11px] text-slate-400">
                                            {payment.settlement_mode === "gateway"
                                                ? "Sent back online"
                                                : payment.settlement_mode === "gateway_manual_confirmation"
                                                ? "Provider refund recorded"
                                                : "Manual refund record"}
                                        </span>
                                    ) : null}
                                </td>
                                <td className={`px-4 py-3 font-semibold ${payment.direction === "debit" ? "text-rose-600" : "text-slate-900"}`}>
                                    {payment.direction === "debit" ? "-" : ""}{money(payment.amount, currency)}
                                </td>
                                <td className="px-4 py-3"><StatusBadge value={getPaymentDisplayStatus(payment)} /></td>
                                <td className="px-4 py-3 text-slate-600">{payment.receiver || "-"}</td>
                                {hasActions ? <td className="px-4 py-3">{renderActions(payment)}</td> : null}
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
}
