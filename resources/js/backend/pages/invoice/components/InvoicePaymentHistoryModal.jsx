import { Download, Eye, MoreVertical, Printer, RotateCcw } from "lucide-react";
import { useState } from "react";

import PaymentHistoryTable from "@backend/components/input/payment/PaymentHistoryTable";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import useCan from "@backend/hooks/useCan";
import PaymentDetailsModal from "@backend/pages/accounts/components/PaymentDetailsModal";
import RefundPaymentModal from "@backend/pages/accounts/components/RefundPaymentModal";
import VoidPaymentModal from "@backend/pages/accounts/components/VoidPaymentModal";
import { paymentTransactionService } from "@backend/services/paymentTransactionService";
import { toastNotify } from "@backend/utils/toast";

export function InvoicePaymentActivity({ invoice, showInvoiceLink = true, showSourceLink = true, onChanged }) {
    const can = useCan();
    const [detailsPayment, setDetailsPayment] = useState(null);
    const [voidTarget, setVoidTarget] = useState(null);
    const [voiding, setVoiding] = useState(false);
    const [refundTarget, setRefundTarget] = useState(null);
    const [refunding, setRefunding] = useState(false);
    const [refundErrors, setRefundErrors] = useState({});

    if (!invoice) return null;

    const confirmVoid = async (reason) => {
        setVoiding(true);
        try {
            await paymentTransactionService.void(voidTarget.id, reason);
            toastNotify.success("Payment cancelled successfully.");
            setVoidTarget(null);
            setDetailsPayment(null);
            onChanged?.();
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to cancel payment.");
        } finally {
            setVoiding(false);
        }
    };

    const issueRefund = async (payload) => {
        setRefunding(true);
        setRefundErrors({});
        try {
            await paymentTransactionService.refund(refundTarget.id, payload);
            toastNotify.success("Refund processed successfully.");
            setRefundTarget(null);
            setDetailsPayment(null);
            await onChanged?.();
        } catch (err) {
            setRefundErrors(Object.fromEntries(Object.entries(err.response?.data?.errors || {}).map(([field, messages]) => [
                field,
                Array.isArray(messages) ? messages[0] : messages,
            ])));
            toastNotify.error(err.response?.data?.message || "Unable to process refund.");
        } finally {
            setRefunding(false);
        }
    };

    const rowActions = (payment) => ([
        { label: "View Details", icon: Eye, onClick: () => setDetailsPayment(payment) },
        { label: "Print Receipt", icon: Printer, onClick: () => paymentTransactionService.printReceipt(payment.id).catch(() => toastNotify.error("Unable to open receipt.")) },
        { label: "Download Receipt PDF", icon: Download, onClick: () => paymentTransactionService.downloadReceipt(payment.id, payment.payment_no).catch(() => toastNotify.error("Unable to download receipt.")) },
        can("refunds") && payment.refundable ? { label: "Issue Refund", icon: RotateCcw, onClick: () => setRefundTarget(payment) } : null,
        can("transactions-void") && payment.voidable ? { label: "Cancel Payment", icon: RotateCcw, danger: true, onClick: () => setVoidTarget(payment) } : null,
    ]);

    return (
        <>
                <PaymentHistoryTable
                    invoice={invoice}
                    renderActions={(payment) => (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50">
                                    <MoreVertical size={16} />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-52">
                                {rowActions(payment).filter(Boolean).map((item) => (
                                    <DropdownMenuItem
                                        key={item.label}
                                        variant={item.danger ? "destructive" : undefined}
                                        onClick={item.onClick}
                                        className="flex items-center gap-2"
                                    >
                                        <item.icon size={14} /> {item.label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                />

                <PaymentDetailsModal
                    open={Boolean(detailsPayment)}
                    payment={detailsPayment}
                    canVoid={can("transactions-void")}
                    canRefund={can("refunds")}
                    showInvoiceLink={showInvoiceLink}
                    showSourceLink={showSourceLink}
                    onClose={() => setDetailsPayment(null)}
                    onPrint={() => paymentTransactionService.printReceipt(detailsPayment.id).catch(() => toastNotify.error("Unable to open receipt."))}
                    onDownload={() => paymentTransactionService.downloadReceipt(detailsPayment.id, detailsPayment.payment_no).catch(() => toastNotify.error("Unable to download receipt."))}
                    onVoid={() => setVoidTarget(detailsPayment)}
                    onRefund={() => setRefundTarget(detailsPayment)}
                />

                <VoidPaymentModal
                    open={Boolean(voidTarget)}
                    payment={voidTarget}
                    saving={voiding}
                    onClose={() => setVoidTarget(null)}
                    onConfirm={confirmVoid}
                />

                <RefundPaymentModal
                    open={Boolean(refundTarget)}
                    payment={refundTarget}
                    saving={refunding}
                    errors={refundErrors}
                    onClose={() => setRefundTarget(null)}
                    onSubmit={issueRefund}
                />
        </>
    );
}

export default function InvoicePaymentHistoryModal({ open, invoice, showInvoiceLink = true, onClose, onChanged }) {
    if (!invoice) return null;

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
            <DialogContent className="w-[min(920px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle>Payment History — {invoice.invoice_no}</DialogTitle>
                </DialogHeader>
                <InvoicePaymentActivity
                    invoice={invoice}
                    showInvoiceLink={showInvoiceLink}
                    onChanged={onChanged}
                />
            </DialogContent>
        </Dialog>
    );
}
