import { AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";

export default function OrderCancellationDialog({ open, orderNumber, saving, onClose, onConfirm }) {
    const [reason, setReason] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        if (open) {
            setReason("");
            setError("");
        }
    }, [open]);

    const submit = () => {
        const value = reason.trim();
        if (!value) {
            setError("Enter a short cancellation reason.");
            return;
        }
        onConfirm(value);
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent className="w-[min(500px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-rose-700">
                        <AlertTriangle className="size-5" /> Cancel order {orderNumber}
                    </DialogTitle>
                </DialogHeader>
                <p className="text-sm leading-6 text-slate-600">
                    Tracked stock will be returned automatically. A paid or partially paid order must be refunded first.
                </p>
                <label className="text-sm font-semibold text-slate-700">
                    Cancellation reason <span className="text-rose-600">*</span>
                    <textarea
                        rows={3}
                        maxLength={500}
                        value={reason}
                        onChange={(event) => { setReason(event.target.value); setError(""); }}
                        placeholder="For example: Customer requested cancellation"
                        className={`mt-1.5 w-full rounded-xl border p-3 font-normal outline-none focus:border-rose-400 ${error ? "border-rose-400" : "border-slate-200"}`}
                    />
                    {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : null}
                </label>
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                    <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Keep order</Button>
                    <Button type="button" variant="destructive" disabled={saving} onClick={submit}>
                        {saving ? "Cancelling..." : "Cancel order"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
