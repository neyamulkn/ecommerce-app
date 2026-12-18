import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import useCan from "@backend/hooks/useCan";
import InvoicePaymentSection from "@backend/pages/invoice/components/InvoicePaymentSection";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";

const today = () => getAdminDateInputValue();
const addDays = (date, days) => {
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
};
const inputClass = "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-cPrimary500 focus:ring-2 focus:ring-cPrimary500/20";

export function SendQuotationModal({ open, quotation, saving, onClose, onSend, onMarkSent }) {
    const [email, setEmail] = useState("");
    useEffect(() => { if (open) setEmail(quotation?.billing_email || ""); }, [open, quotation?.billing_email]);

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <DialogContent className="w-[min(520px,calc(100vw-2rem))]">
                <DialogHeader><DialogTitle>Send Quotation</DialogTitle><DialogDescription>Email the customer a professional PDF, or only record that it was sent outside the system.</DialogDescription></DialogHeader>
                <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); onSend(email); }}>
                    <label className="block text-sm font-medium text-slate-700">Customer Email <span className="text-rose-500">*</span><input type="email" required value={email} placeholder="customer@example.com" className={`mt-1 ${inputClass}`} onChange={(event) => setEmail(event.target.value)} /></label>
                    <div className="rounded-lg border border-sky-100 bg-sky-50 p-3 text-xs leading-5 text-sky-800">The quotation PDF will be attached automatically. Status changes to Sent only after the email is handed to the mail system successfully.</div>
                    <div className="flex flex-wrap justify-between gap-2 border-t pt-4"><Button type="button" variant="ghost" disabled={saving} onClick={onMarkSent}>Mark Sent Without Email</Button><div className="flex gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Sending..." : "Send Email"}</Button></div></div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function ExtendQuotationModal({ open, quotation, saving, onClose, onSubmit }) {
    const [expiryDate, setExpiryDate] = useState("");
    useEffect(() => { if (open) setExpiryDate(quotation?.expiry_date || addDays(today(), 7)); }, [open, quotation?.expiry_date]);

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <DialogContent className="w-[min(460px,calc(100vw-2rem))]">
                <DialogHeader><DialogTitle>Update Validity</DialogTitle><DialogDescription>Give the customer more time. An expired quotation will reopen as Sent automatically.</DialogDescription></DialogHeader>
                <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); onSubmit(expiryDate); }}>
                    <label className="block text-sm font-medium text-slate-700">Valid Until <span className="text-rose-500">*</span><input type="date" min={today()} required value={expiryDate} className={`mt-1 ${inputClass}`} onChange={(event) => setExpiryDate(event.target.value)} /></label>
                    <div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Updating..." : "Update Validity"}</Button></div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function CancelQuotationModal({ open, quotation, saving, onClose, onSubmit }) {
    const [reason, setReason] = useState("");
    useEffect(() => { if (open) setReason(""); }, [open]);

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <DialogContent className="w-[min(500px,calc(100vw-2rem))]">
                <DialogHeader><DialogTitle>Cancel Quotation</DialogTitle><DialogDescription>Cancel {quotation?.quotation_no} before removing it. The reason will remain in the activity history.</DialogDescription></DialogHeader>
                <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); onSubmit(reason); }}>
                    <label className="block text-sm font-medium text-slate-700">Cancellation Reason <span className="text-rose-500">*</span><textarea required maxLength={1000} rows={4} value={reason} className={`mt-1 ${inputClass}`} placeholder="Why is this quotation being cancelled?" onChange={(event) => setReason(event.target.value)} /></label>
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">After cancellation, this quotation becomes read-only and cannot be accepted, revised, or converted. It can then be deleted if it is no longer required.</div>
                    <div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Keep Quotation</Button><Button type="submit" variant="destructive" disabled={saving || !reason.trim()}>{saving ? "Cancelling..." : "Cancel Quotation"}</Button></div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function ConvertQuotationModal({ open, quotation, saving, errors = {}, onClose, onSubmit }) {
    const can = useCan();
    const invoiceDueDays = Number(useSiteSetting("finance_settings.invoice_due_days", 7));
    const [form, setForm] = useState({});
    useEffect(() => {
        if (!open) return;
        const invoiceDate = today();
        setForm({ invoice_date: invoiceDate, due_date: addDays(invoiceDate, invoiceDueDays), action: "issue", receive_payment: false, payment: { amount: "", date: invoiceDate, method: "", reference_no: "", note: "", payment_details: {} } });
    }, [invoiceDueDays, open]);
    const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));
    const submit = (event) => {
        event.preventDefault();
        const payment = form.payment || {};
        onSubmit({ ...form, payment: form.receive_payment ? { ...payment, meta: { payment_details: payment.payment_details || {} } } : undefined });
    };

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <DialogContent className="max-h-[92vh] w-[min(720px,calc(100vw-2rem))] overflow-y-auto">
                <DialogHeader><DialogTitle>Convert to Invoice</DialogTitle><DialogDescription>Create the invoice from {quotation?.quotation_no}. Items, customer, currency, totals, notes, and terms will carry over automatically.</DialogDescription></DialogHeader>
                <form className="space-y-4" onSubmit={submit}>
                    <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-sm"><div><p className="text-xs text-slate-500">Customer</p><p className="mt-1 font-semibold">{quotation?.billing_name}</p></div><div className="text-right"><p className="text-xs text-slate-500">Invoice Total</p><p className="mt-1 font-bold">{formatCurrency(quotation?.total, quotation?.currency)}</p></div></div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="text-sm font-medium text-slate-700">Invoice Date <span className="text-rose-500">*</span><input type="date" required value={form.invoice_date || ""} className={`mt-1 ${inputClass}`} onChange={(event) => set("invoice_date", event.target.value)} /></label>
                        <label className="text-sm font-medium text-slate-700">Due Date <span className="text-rose-500">*</span><input type="date" min={form.invoice_date} required value={form.due_date || ""} className={`mt-1 ${inputClass}`} onChange={(event) => set("due_date", event.target.value)} /></label>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-4"><p className="text-sm font-semibold text-slate-800">Invoice Status</p><div className="mt-3 flex flex-wrap gap-5 text-sm"><label className="flex items-center gap-2"><input type="radio" checked={form.action === "issue"} onChange={() => set("action", "issue")} /> Issue Invoice Now</label><label className="flex items-center gap-2"><input type="radio" checked={form.action === "draft"} onChange={() => set("action", "draft")} /> Save as Draft</label></div></div>
                    {can("invoices-collect-payment") ? <InvoicePaymentSection receivePayment={Boolean(form.receive_payment)} payment={form.payment || {}} dueAmount={quotation?.total} currency={quotation?.currency} errors={errors} onReceivePaymentChange={(value) => set("receive_payment", value)} onChange={(payment) => set("payment", payment)} /> : null}
                    <div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Creating Invoice..." : "Create Invoice"}</Button></div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
