import { formatCurrency } from "@backend/utils/currencyFormat";

export default function InvoiceProfitSummary({ summary }) {
    if (!summary) return null;
    return <section className="mt-5 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-bold text-slate-900">Profit / Loss</h3>
        <div className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><span className="text-slate-500">Invoice Income</span><span className="font-semibold tabular-nums">{formatCurrency(summary.invoice_income, summary.currency)}</span></div>
            {summary.expense_totals.map((row) => <div key={row.currency} className="flex justify-between gap-3"><span className="text-slate-500">Approved Expenses</span><span className="font-semibold tabular-nums">{Number(row.total) > 0 ? "-" : ""}{formatCurrency(row.total, row.currency)}</span></div>)}
            {summary.profit !== null ? <div className="flex justify-between gap-3 border-t border-slate-200 pt-2 font-bold"><span>{summary.profit < 0 ? "Loss" : "Profit"}</span><span className={`tabular-nums ${summary.profit < 0 ? "text-rose-600" : "text-emerald-700"}`}>{formatCurrency(summary.profit, summary.currency)}</span></div> : <p className="text-xs text-amber-700">Profit cannot be combined across different saved currencies.</p>}
        </div>
    </section>;
}
