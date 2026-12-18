import { ChevronLeft, ChevronRight, WalletCards } from "lucide-react";
import { useEffect, useState } from "react";

import { formatCurrency } from "@/shared/utils/currencyFormat";
import { formatDateTime } from "@frontend/utils/frontendDateTimeFormat";

import { storeCreditService } from "../services/storeCreditService";

export default function CustomerStoreCredit() {
    const [data, setData] = useState(null);
    const [page, setPage] = useState(1);
    const [error, setError] = useState("");

    useEffect(() => {
        setError("");
        storeCreditService.show({ page }).then(setData).catch(() => setError("Store Credit could not be loaded."));
    }, [page]);

    if (!data && !error) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />;

    return (
        <div className="space-y-6">
            <header>
                <h2 className="text-2xl font-bold text-slate-950">Store Credit</h2>
                <p className="mt-1 text-sm text-slate-500">Use your available credit on future purchases.</p>
            </header>

            {error ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700">{error}</div> : (
                <>
                    <section className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 p-6 text-white shadow-sm">
                        <div className="flex items-center gap-3 text-blue-100"><WalletCards size={22} /><span className="font-semibold">Available balance</span></div>
                        <p className="mt-5 text-4xl font-black">{formatCurrency(data.balance, data.currency)}</p>
                        <p className="mt-2 text-sm text-blue-100">Store Credit cannot be withdrawn or transferred.</p>
                    </section>

                    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div className="border-b border-slate-200 px-5 py-4"><h3 className="font-bold text-slate-900">Credit history</h3></div>
                        {data.transactions.length ? data.transactions.map((item) => (
                            <div key={item.id} className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 last:border-0">
                                <div><p className="font-semibold text-slate-900">{item.description || (item.type === "credit" ? "Store Credit added" : "Store Credit used")}</p><p className="mt-1 text-xs text-slate-500">{formatDateTime(item.created_at)}</p></div>
                                <div className="text-right"><p className={`font-bold ${item.type === "credit" ? "text-emerald-600" : "text-slate-900"}`}>{item.type === "credit" ? "+" : "-"}{formatCurrency(item.amount, data.currency)}</p><p className="mt-1 text-xs text-slate-500">Balance {formatCurrency(item.balance_after, data.currency)}</p></div>
                            </div>
                        )) : <div className="p-10 text-center text-sm text-slate-500">No Store Credit activity yet.</div>}
                    </section>

                    {data.meta.last_page > 1 ? <div className="flex justify-end gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border p-2 disabled:opacity-40"><ChevronLeft size={18} /></button><button type="button" disabled={page >= data.meta.last_page} onClick={() => setPage((value) => value + 1)} className="rounded-lg border p-2 disabled:opacity-40"><ChevronRight size={18} /></button></div> : null}
                </>
            )}
        </div>
    );
}
