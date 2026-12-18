import { Download, Eye, MoreVertical, Printer, RotateCcw } from "lucide-react";
import { useState } from "react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import useCan from "@backend/hooks/useCan";
import PaymentDetailsModal from "@backend/pages/accounts/components/PaymentDetailsModal";
import VoidPaymentModal from "@backend/pages/accounts/components/VoidPaymentModal";
import { paymentTransactionService } from "@backend/services/paymentTransactionService";
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";
import { toastNotify } from "@backend/utils/toast";

function formatDate(value) {
    return value
        ? adminFormatDate(value)
        : "-";
}

function titleCase(value) {
    return String(value || "-")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatusBadge({ status }) {
    const style = {
        completed: "border-emerald-100 bg-emerald-50 text-emerald-700",
        pending: "border-amber-100 bg-amber-50 text-amber-700",
        failed: "border-rose-100 bg-rose-50 text-rose-700",
        cancelled: "border-red-200 bg-red-50 text-red-700",
    }[status] || "border-slate-200 bg-slate-50 text-slate-700";

    return (
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${style}`}>
            {titleCase(status)}
        </span>
    );
}

export default function ExpensePaymentHistory({ payments = [], currency = getDefaultCurrencyCode(), onChanged }) {
    const can = useCan();
    const [detailsPayment, setDetailsPayment] = useState(null);
    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelling, setCancelling] = useState(false);

    const printReceipt = (payment) => {
        if (!payment) return;
        paymentTransactionService.printReceipt(payment.id)
            .catch(() => toastNotify.error("Unable to open the payment receipt."));
    };

    const downloadReceipt = (payment) => {
        if (!payment) return;
        paymentTransactionService.downloadReceipt(payment.id, payment.payment_no)
            .catch(() => toastNotify.error("Unable to download the payment receipt."));
    };

    const confirmCancellation = async (reason) => {
        if (!cancelTarget) return;

        setCancelling(true);
        try {
            await paymentTransactionService.void(cancelTarget.id, reason);
            toastNotify.success("Payment cancelled successfully.");
            setCancelTarget(null);
            setDetailsPayment(null);
            await onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to cancel the payment.");
        } finally {
            setCancelling(false);
        }
    };

    return (
        <section id="expense-payment-history" className="rounded-lg border bg-white p-5 shadow-sm">
            <div className="mb-4">
                <h2 className="font-bold text-slate-900">Payment History</h2>
                <p className="mt-1 text-xs text-slate-500">
                    {payments.length} {payments.length === 1 ? "payment" : "payments"} recorded for this expense.
                </p>
            </div>

            {payments.length ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[760px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                                <th className="px-4 py-3">Payment</th>
                                <th className="px-4 py-3">Date</th>
                                <th className="px-4 py-3">Method</th>
                                <th className="px-4 py-3">Reference</th>
                                <th className="px-4 py-3 text-right">Amount</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {payments.map((payment) => (
                                <tr key={payment.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-slate-900">{payment.payment_no}</p>
                                        <p className="text-xs text-slate-400">{payment.receiver || "System"}</p>
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">{formatDate(payment.paid_at || payment.created_at)}</td>
                                    <td className="px-4 py-3">
                                        <p className="font-medium text-slate-800">{formatPaymentMethod(payment.method)}</p>
                                        {payment.method_info ? <p className="max-w-40 truncate text-xs text-slate-400">{payment.method_info}</p> : null}
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">{payment.reference_no || "-"}</td>
                                    <td className="px-4 py-3 text-right font-bold text-rose-600">{money(payment.amount, currency)}</td>
                                    <td className="px-4 py-3"><StatusBadge status={payment.status} /></td>
                                    <td className="px-4 py-3 text-center">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <button type="button" title="Payment actions" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50">
                                                    <MoreVertical size={16} />
                                                </button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="min-w-52">
                                                <DropdownMenuItem onClick={() => setDetailsPayment(payment)} className="flex items-center gap-2">
                                                    <Eye size={14} /> View Details
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => printReceipt(payment)} className="flex items-center gap-2">
                                                    <Printer size={14} /> Print Receipt
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => downloadReceipt(payment)} className="flex items-center gap-2">
                                                    <Download size={14} /> Download Receipt PDF
                                                </DropdownMenuItem>
                                                {can("transactions-void") && payment.voidable ? (
                                                    <DropdownMenuItem
                                                        variant="destructive"
                                                        onClick={() => setCancelTarget(payment)}
                                                        className="flex items-center gap-2"
                                                    >
                                                        <RotateCcw size={14} /> Cancel Payment
                                                    </DropdownMenuItem>
                                                ) : null}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                    No payment has been made for this expense.
                </div>
            )}

            <PaymentDetailsModal
                open={Boolean(detailsPayment)}
                payment={detailsPayment}
                canVoid={can("transactions-void")}
                showInvoiceLink={false}
                showSourceLink={false}
                onClose={() => setDetailsPayment(null)}
                onPrint={() => printReceipt(detailsPayment)}
                onDownload={() => downloadReceipt(detailsPayment)}
                onVoid={() => setCancelTarget(detailsPayment)}
            />

            <VoidPaymentModal
                open={Boolean(cancelTarget)}
                payment={cancelTarget}
                saving={cancelling}
                onClose={() => setCancelTarget(null)}
                onConfirm={confirmCancellation}
            />
        </section>
    );
}
