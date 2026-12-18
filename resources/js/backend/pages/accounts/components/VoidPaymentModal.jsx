import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";

import { formatMoney } from "../shared";

export default function VoidPaymentModal({ open, payment, saving = false, onClose, onConfirm }) {
    const [reason, setReason] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        if (open) {
            setReason("");
            setError("");
        }
    }, [open, payment?.id]);

    if (!payment) return null;

    const submit = () => {
        const cancellationReason = reason.trim();
        if (!cancellationReason) {
            setError("Cancellation reason is required.");
            return;
        }

        setError("");
        onConfirm?.(cancellationReason);
    };

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
            <DialogContent className="w-[min(480px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-rose-600">
                        <AlertTriangle size={18} /> Cancel Payment {payment.payment_no}
                    </DialogTitle>
                </DialogHeader>

                <p className="text-sm text-slate-600">
                    This will mark the payment of <strong>{formatMoney(payment.amount, payment.currency)}</strong> as cancelled and
                    recalculate the linked record balance. The payment remains in history for audit purposes.
                </p>

                <label className="block text-sm font-medium text-slate-700">
                    <span>Cancellation Reason <span className="text-rose-600">*</span></span>
                    <textarea
                        value={reason}
                        onChange={(event) => {
                            setReason(event.target.value);
                            if (error) setError("");
                        }}
                        rows={3}
                        className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-rose-400 ${error ? "border-rose-400" : "border-slate-200"}`}
                        placeholder="e.g. Duplicate entry, wrong amount, customer dispute..."
                    />
                    {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : null}
                </label>

                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                    <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Keep Payment</Button>
                    <Button type="button" variant="destructive" disabled={saving} onClick={submit}>
                        {saving ? "Cancelling..." : "Cancel Payment"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
