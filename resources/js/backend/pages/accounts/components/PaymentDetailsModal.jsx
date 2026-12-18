import { Download, FileText, Printer, RotateCcw } from "lucide-react";

import RelatedRecord from "@backend/components/input/RelatedRecord";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { ROUTES } from "@backend/lib/routes";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";
import { getPaymentDisplayStatus } from "@backend/utils/paymentStatus";

import { Badge, formatDate, formatMoney, titleCase } from "../shared";

function Row({ label, value }) {
    return (
        <div>
            <p className="text-xs font-semibold uppercase text-slate-400">{label}</p>
            <p className="mt-0.5 text-sm font-medium text-slate-800">{value || "-"}</p>
        </div>
    );
}

function RelatedDocument({ label, record }) {
    if (!record) return null;

    return (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
            <p className="mb-1 text-xs font-semibold uppercase text-slate-400">{label}</p>
            <RelatedRecord record={record} showDescription={false} />
        </div>
    );
}

export default function PaymentDetailsModal({ open, payment, canVoid = false, canRefund = false, showInvoiceLink = true, showSourceLink = true, showReceiptActions = true, onClose, onPrint, onDownload, onVoid, onRefund }) {
    if (!payment) return null;

    const attachments = payment.attachments || [];
    const invoiceRecord = showInvoiceLink && payment.invoice_id
        ? {
            value: String(payment.invoice_id),
            label: payment.invoice_no || `Invoice #${payment.invoice_id}`,
            url: ROUTES.invoice.details(payment.invoice_id),
        }
        : null;
    const sourceRecord = showSourceLink && payment.source_id
        ? payment.related_record
        : null;
    const actorLabel = payment.type === "refund"
        ? "Refunded By"
        : (payment.type === "expense_payment" || payment.direction === "debit" ? "Recorded By" : "Received By");

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
            <DialogContent className="w-[min(600px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle>Payment {payment.payment_no}</DialogTitle>
                </DialogHeader>

                <div className="space-y-4 text-sm">
                    <div className="flex items-center justify-between rounded-lg bg-slate-50 p-4">
                        <div>
                            <p className="text-xs text-slate-400">Amount</p>
                            <p className="text-2xl font-bold text-slate-900">{formatMoney(payment.amount, payment.currency)}</p>
                        </div>
                        <Badge value={getPaymentDisplayStatus(payment)} />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <Row label="Date" value={formatDate(payment.paid_at || payment.created_at)} />
                        <Row label="Type" value={payment.display_type || titleCase(payment.type === "deposit" ? "advance" : payment.type)} />
                        <Row label="Method" value={formatPaymentMethod(payment.method)} />
                        <Row label={payment.type === "refund" ? "Refund Destination" : "Method Info"} value={payment.method_info} />
                        <Row label="Reference No." value={payment.reference_no} />
                        <Row label="Customer" value={payment.customer_name} />
                        <Row label={actorLabel} value={payment.receiver} />
                        {Number(payment.refunded_amount || 0) > 0 ? <Row label="Refunded" value={formatMoney(payment.refunded_amount, payment.currency)} /> : null}
                        {payment.refundable ? <Row label="Refundable Balance" value={formatMoney(payment.refundable_amount, payment.currency)} /> : null}
                        {payment.original_payment_no ? <Row label="Original Payment" value={payment.original_payment_no} /> : null}
                        { payment.expense_no && <Row label="Expense No." value={payment.expense_no} /> }
                    </div>

                    {invoiceRecord || sourceRecord ? (
                        <div>
                            <p className="mb-2 text-xs font-semibold uppercase text-slate-400">Related Records</p>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <RelatedDocument label="Invoice" record={invoiceRecord} />
                                <RelatedDocument label="Related record" record={sourceRecord} />
                            </div>
                        </div>
                    ) : null}

                    {payment.note ? (
                        <div>
                            <p className="text-xs font-semibold uppercase text-slate-400">Note</p>
                            <p className="mt-0.5 text-slate-700">{payment.note}</p>
                        </div>
                    ) : null}

                    {attachments.length ? (
                        <div>
                            <p className="text-xs font-semibold uppercase text-slate-400">Payment Proof</p>
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                {attachments.map((attachment) => (
                                    <a
                                        key={attachment.id}
                                        href={attachment.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                        <span className="flex min-w-0 items-center gap-2">
                                            <FileText size={16} className="shrink-0 text-slate-400" />
                                            <span className="truncate">{attachment.name}</span>
                                        </span>
                                        <Download size={15} className="shrink-0 text-slate-400" />
                                    </a>
                                ))}
                            </div>
                        </div>
                    ) : null}
                </div>

                <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                    {showReceiptActions ? (
                        <>
                            <button onClick={onPrint} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                                <Printer size={14} /> Print Receipt
                            </button>
                            <button onClick={onDownload} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                                <Download size={14} /> Download PDF
                            </button>
                        </>
                    ) : null}
                    {canVoid && payment.voidable ? (
                        <button onClick={onVoid} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100">
                            <RotateCcw size={14} /> Cancel Payment
                        </button>
                    ) : null}
                    {canRefund && payment.refundable ? (
                        <button onClick={onRefund} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100">
                            <RotateCcw size={14} /> Issue Refund
                        </button>
                    ) : null}
                </div>
            </DialogContent>
        </Dialog>
    );
}
