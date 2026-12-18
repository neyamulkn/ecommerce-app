import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import RelatedRecord from "@backend/components/input/RelatedRecord";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Badge } from "@backend/components/ui/badge";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { expenseService } from "@backend/services/expenseService";
import { formatCurrency } from "@backend/utils/currencyFormat";

import ExpenseChargeReference from "./ExpenseChargeReference";

export default function InvoiceRelatedExpenses({ invoiceId }) {
    const can = useCan();
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");
    useEffect(() => {
        const controller = new AbortController();
        setResult(null);
        setError("");
        expenseService.list({ related_invoice_id: invoiceId, page, per_page: 20, include_summary: 0 }, { signal: controller.signal })
            .then(setResult).catch((error) => { if (error.code !== "ERR_CANCELED") setError("Unable to load related expenses."); });
        return () => controller.abort();
    }, [invoiceId, page]);
    return <section className="mt-5 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold">Related Expenses</h2>{can("expenses-create") ? <Link to={`${ROUTES.expense.create}?source_type=invoice&module_key=invoice&source_id=${invoiceId}`} title="Add invoice expense" className="text-xs text-primary hover:underline">Add Expense</Link> : null}</div>
        <p className="mt-1 text-xs text-slate-500">Business costs and customer charges linked to this invoice.</p>
        {error ? <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p> : !result ? <p className="mt-3 text-xs text-slate-500">Loading expenses...</p> : result.data?.length ? (
            <div className="mt-3 divide-y divide-slate-100">
                {result.data.map((expense) => (
                    <div key={expense.id} className="py-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Link to={ROUTES.expense.details(expense.id)} title="View expense" className="text-sm font-semibold text-primary hover:underline">{expense.expense_no}</Link>
                                <Badge variant="outline" className="text-xs capitalize">{expense.status}</Badge>
                            </div>
                            <p className="text-xs text-slate-500">Expense Total: <span className="font-semibold tabular-nums text-slate-800">{formatCurrency(expense.total_amount, expense.currency)}</span></p>
                        </div>
                        {expense.related_record && !(expense.source_type === "invoice" && String(expense.source_id) === String(invoiceId)) ? <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                            <span>{expense.source_type === "invoice" ? "Source Invoice:" : expense.source_type === "order" ? "Source Order:" : "Source:"}</span>
                            <RelatedRecord record={expense.related_record} showDescription={false} className="text-xs" />
                        </div> : null}
                        <div className="mt-2"><ExpenseChargeReference expense={expense} currentInvoiceId={invoiceId} /></div>
                    </div>
                ))}
            </div>
        ) : <p className="mt-3 text-xs text-slate-500">No related expenses.</p>}
        {result?.meta?.last_page > 1 ? <DataTablePagination meta={result.meta} page={page} setPage={setPage} loading={!result} perPage={20} /> : null}
    </section>;
}
