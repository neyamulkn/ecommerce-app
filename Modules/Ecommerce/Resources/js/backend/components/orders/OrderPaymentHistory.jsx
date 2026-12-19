import { Download, Eye, MoreVertical, Printer, RotateCcw, XCircle } from "lucide-react";
import { useState } from "react";

import PaymentHistoryTable from "@backend/components/input/payment/PaymentHistoryTable";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import PaymentDetailsModal from "@backend/pages/accounts/components/PaymentDetailsModal";
import RefundPaymentModal from "@backend/pages/accounts/components/RefundPaymentModal";
import VoidPaymentModal from "@backend/pages/accounts/components/VoidPaymentModal";
import { toastNotify } from "@backend/utils/toast";

import { ecommerceOrderService } from "../../services/ecommerceOrderService";

const firstError = (error, fallback) =>
    Object.values(error.response?.data?.errors || {})?.[0]?.[0] ||
    error.response?.data?.message ||
    fallback;

function openBlob(blob) {
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

export default function OrderPaymentHistory({ order, canManage, canRefund, onChanged }) {
    const [detailsPayment, setDetailsPayment] = useState(null);
    const [voidTarget, setVoidTarget] = useState(null);
    const [refundTarget, setRefundTarget] = useState(null);
    const [saving, setSaving] = useState(false);
    const [refundErrors, setRefundErrors] = useState({});

    const printReceipt = async (payment) => {
        try {
            const { data } = await ecommerceOrderService.paymentReceipt(order.id, payment.id);
            openBlob(data);
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to open payment receipt."));
        }
    };

    const downloadReceipt = async (payment) => {
        try {
            const { data } = await ecommerceOrderService.downloadPaymentReceipt(order.id, payment.id);
            downloadBlob(data, `${payment.payment_no || "payment-receipt"}.pdf`);
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to download payment receipt."));
        }
    };

    const voidPayment = async (reason) => {
        setSaving(true);
        try {
            const { data } = await ecommerceOrderService.voidPayment(order.id, voidTarget.id, reason);
            onChanged?.(data.data);
            setVoidTarget(null);
            setDetailsPayment(null);
            toastNotify.success(data.message || "Payment cancelled successfully.");
        } catch (error) {
            toastNotify.error(firstError(error, "Unable to cancel payment."));
        } finally {
            setSaving(false);
        }
    };

    const refundPayment = async (payload) => {
        setSaving(true);
        setRefundErrors({});
        try {
            const { data } = payload.through_gateway
                ? await ecommerceOrderService.refundOnlinePayment(order.id, refundTarget.id, payload)
                : await ecommerceOrderService.refundPayment(order.id, refundTarget.id, payload);
            onChanged?.(data.data);
            setRefundTarget(null);
            setDetailsPayment(null);
            toastNotify.success(
                ["pending", "confirmed", "processing", "ready_to_ship"].includes(data.data.order_status)
                    ? "Refund recorded. Cancel the order to return its tracked stock."
                    : data.message || "Refund recorded successfully."
            );
        } catch (error) {
            setRefundErrors(
                Object.fromEntries(
                    Object.entries(error.response?.data?.errors || {}).map(([field, messages]) => [
                        field,
                        Array.isArray(messages) ? messages[0] : messages,
                    ])
                )
            );
            toastNotify.error(firstError(error, "Unable to process refund."));
        } finally {
            setSaving(false);
        }
    };

    const onlinePayment = refundTarget
        ? order.online?.payments.find((payment) => payment.can_refund && payment.payment_transaction_id === refundTarget.id)
        : null;

    const actions = (payment) => [
        { label: "View details", icon: Eye, action: () => setDetailsPayment(payment) },
        { label: "Print receipt", icon: Printer, action: () => printReceipt(payment) },
        { label: "Download receipt", icon: Download, action: () => downloadReceipt(payment) },
        canRefund && payment.refundable
            ? { label: "Issue refund", icon: RotateCcw, action: () => setRefundTarget(payment) }
            : null,
        canManage && payment.voidable
            ? { label: "Cancel payment", icon: XCircle, danger: true, action: () => setVoidTarget(payment) }
            : null,
    ].filter(Boolean);

    return (
        <>
            <PaymentHistoryTable
                invoice={order.invoice}
                renderActions={(payment) => (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                aria-label={`Payment actions for ${payment.payment_no}`}
                                className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
                            >
                                <MoreVertical className="size-4" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-52">
                            {actions(payment).map((item) => (
                                <DropdownMenuItem
                                    key={item.label}
                                    variant={item.danger ? "destructive" : undefined}
                                    onClick={item.action}
                                    className="flex items-center gap-2"
                                >
                                    <item.icon className="size-4" /> {item.label}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            />

            <PaymentDetailsModal
                open={Boolean(detailsPayment)}
                payment={detailsPayment}
                canVoid={canManage}
                canRefund={canRefund}
                showInvoiceLink={false}
                showSourceLink={false}
                onClose={() => setDetailsPayment(null)}
                onPrint={() => printReceipt(detailsPayment)}
                onDownload={() => downloadReceipt(detailsPayment)}
                onVoid={() => setVoidTarget(detailsPayment)}
                onRefund={() => setRefundTarget(detailsPayment)}
            />
            <VoidPaymentModal
                open={Boolean(voidTarget)}
                payment={voidTarget}
                saving={saving}
                onClose={() => setVoidTarget(null)}
                onConfirm={voidPayment}
            />
            <RefundPaymentModal
                open={Boolean(refundTarget)}
                payment={refundTarget}
                saving={saving}
                errors={refundErrors}
                storeCredit={order.store_credit}
                gatewayName={onlinePayment?.gateway}
                onClose={() => setRefundTarget(null)}
                onSubmit={refundPayment}
            />
        </>
    );
}
