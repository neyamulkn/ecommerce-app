import { CreditCard, Eye } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { InvoicePaymentActivity } from "@backend/pages/invoice/components/InvoicePaymentHistoryModal";
import { invoiceService } from "@backend/services/invoiceService";

import { Badge, formatDate, formatMoney } from "../shared";

export default function InvoiceQuickViewModal({ open, invoiceId, initialInvoice = null, showPaymentHistory = false, onClose, onViewFull, onReceivePayment, onChanged }) {
    const [invoice, setInvoice] = useState(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!open || !invoiceId) {
            setInvoice(null);
            return;
        }

        if (Number(initialInvoice?.id) === Number(invoiceId)) {
            setInvoice(initialInvoice);
            setLoading(false);
            return;
        }

        setLoading(true);
        invoiceService.show(invoiceId)
            .then(setInvoice)
            .finally(() => setLoading(false));
    }, [initialInvoice, open, invoiceId]);

    const refreshInvoice = async () => {
        await onChanged?.();
        if (!invoiceId) return;
        const freshInvoice = await invoiceService.show(invoiceId);
        setInvoice(freshInvoice);
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
            <DialogContent className={`${showPaymentHistory ? "w-[min(960px,calc(100vw-2rem))]" : "w-[min(640px,calc(100vw-2rem))]"} max-h-[92vh] overflow-y-auto`}>
                <DialogHeader>
                    <DialogTitle>Invoice {invoice?.invoice_no || ""}</DialogTitle>
                </DialogHeader>

                {loading ? (
                    <p className="py-10 text-center text-sm text-slate-500">Loading invoice...</p>
                ) : !invoice ? (
                    <p className="py-10 text-center text-sm text-slate-500">Invoice not found.</p>
                ) : (
                    <div className="space-y-4 text-sm">
                        <div className="flex items-start justify-between rounded-lg bg-slate-50 p-4">
                            <div>
                                <p className="font-semibold text-slate-900">{invoice.billing_name}</p>
                                <p className="text-xs text-slate-500">Related record: {invoice.source_reference || "Manual invoice"}</p>
                                <p className="text-xs text-slate-500">Issue: {formatDate(invoice.issue_date)} &middot; Due: {formatDate(invoice.due_date)}</p>
                            </div>
                            <Badge value={invoice.payment_status} />
                        </div>

                        <div className="overflow-hidden rounded-lg border border-slate-200">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-50 text-slate-500">
                                    <tr>
                                        <th className="px-3 py-2 font-semibold">Item</th>
                                        <th className="px-3 py-2 font-semibold">Qty</th>
                                        <th className="px-3 py-2 text-right font-semibold">Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {(invoice.items || []).length === 0 ? (
                                        <tr><td colSpan={3} className="px-3 py-6 text-center text-slate-500">No line items.</td></tr>
                                    ) : invoice.items.map((item) => (
                                        <tr key={item.id}>
                                            <td className="px-3 py-2 text-slate-800">{item.title}</td>
                                            <td className="px-3 py-2 text-slate-600">{item.quantity}</td>
                                            <td className="px-3 py-2 text-right font-semibold text-slate-900">{formatMoney(item.total, invoice.currency)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="ml-auto w-full max-w-[240px] space-y-1.5 rounded-lg bg-slate-50 p-4 text-sm">
                            <div className="flex justify-between"><span className="text-slate-500">Total</span><span className="font-semibold">{formatMoney(invoice.total, invoice.currency)}</span></div>
                            <div className="flex justify-between"><span className="text-slate-500">Paid</span><span className="font-semibold text-emerald-600">{formatMoney(invoice.paid_amount, invoice.currency)}</span></div>
                            <div className="flex justify-between border-t border-slate-200 pt-1.5"><span className="font-bold text-slate-900">Due</span><span className="font-bold text-rose-600">{formatMoney(invoice.due_amount, invoice.currency)}</span></div>
                        </div>

                        {showPaymentHistory ? (
                            <div className="space-y-3 border-t border-slate-100 pt-4">
                                <div>
                                    <h3 className="font-bold text-slate-900">Payment History</h3>
                                    <p className="mt-1 text-xs text-slate-500">{invoice.payments?.length || 0} {(invoice.payments?.length || 0) === 1 ? "payment" : "payments"} recorded for this invoice.</p>
                                </div>
                                <InvoicePaymentActivity
                                    invoice={invoice}
                                    showInvoiceLink={false}
                                    showSourceLink={false}
                                    onChanged={refreshInvoice}
                                />
                            </div>
                        ) : null}

                        {onViewFull || (onReceivePayment && Number(invoice.due_amount || 0) > 0) ? (
                            <div className="flex justify-end border-t border-slate-100 pt-4">
                                <div className="flex flex-wrap justify-end gap-2">
                                    {onViewFull ? <Button type="button" variant="outline" onClick={onViewFull}><Eye size={15} /> View Full Invoice</Button> : null}
                                    {onReceivePayment && Number(invoice.due_amount || 0) > 0 ? <Button type="button" onClick={onReceivePayment}><CreditCard size={15} /> Receive Payment</Button> : null}
                                </div>
                            </div>
                        ) : null}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
