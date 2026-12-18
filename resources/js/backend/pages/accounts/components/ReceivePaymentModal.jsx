import { Search } from "lucide-react";
import { useEffect, useState } from "react";

import { CollectPaymentModal } from "@backend/components/input/payment";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { invoiceService } from "@backend/services/invoiceService";

import { formatMoney, titleCase } from "../shared";

export default function ReceivePaymentModal({ open, saving = false, errors = {}, onClose, onSubmit }) {
    const [search, setSearch] = useState("");
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [selected, setSelected] = useState(null);

    useEffect(() => {
        if (!open) {
            setSearch("");
            setResults([]);
            setSelected(null);
        }
    }, [open]);

    useEffect(() => {
        if (!open || selected) return undefined;

        const timeout = window.setTimeout(async () => {
            setLoading(true);
            try {
                const response = await invoiceService.list({ search, per_page: 8 });
                setResults((response.data || []).filter((invoice) => Number(invoice.due_amount) > 0));
            } catch {
                setResults([]);
            } finally {
                setLoading(false);
            }
        }, 300);

        return () => window.clearTimeout(timeout);
    }, [search, open, selected]);

    if (selected) {
        return (
            <CollectPaymentModal
                open={open}
                title={`Receive Payment - ${selected.invoice_no}`}
                context={{
                    total: selected.total,
                    paid_amount: selected.paid_amount,
                    due_amount: selected.due_amount,
                    currency: selected.currency,
                }}
                saving={saving}
                errors={errors}
                onClose={onClose}
                onSubmit={(payload) => onSubmit?.(selected, payload)}
            />
        );
    }

    return (
        <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
            <DialogContent className="w-[min(560px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle>Receive Payment - Select Invoice</DialogTitle>
                </DialogHeader>

                <div className="relative mb-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 text-slate-400" size={16} />
                    <input
                        autoFocus
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search invoice no, order no, customer"
                        className="h-10 w-full rounded-lg border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                    />
                </div>

                <div className="max-h-80 space-y-2 overflow-y-auto pt-2">
                    {loading ? (
                        <p className="py-8 text-center text-sm text-slate-500">Searching invoices...</p>
                    ) : results.length === 0 ? (
                        <p className="py-8 text-center text-sm text-slate-500">
                            {search ? "No unpaid invoices matched your search." : "Type to search invoices with an outstanding balance."}
                        </p>
                    ) : results.map((invoice) => (
                        <button
                            key={invoice.id}
                            onClick={() => setSelected(invoice)}
                            className="flex w-full items-center justify-between rounded-lg border border-slate-200 p-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50"
                        >
                            <div>
                                <p className="text-sm font-semibold text-slate-900">{invoice.invoice_no}</p>
                                <p className="text-xs text-slate-500">{invoice.billing_name} &middot; {invoice.source_reference || "Manual invoice"} &middot; {titleCase(invoice.module_key)}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-slate-400">Due</p>
                                <p className="text-sm font-bold text-rose-600">{formatMoney(invoice.due_amount, invoice.currency)}</p>
                            </div>
                        </button>
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
