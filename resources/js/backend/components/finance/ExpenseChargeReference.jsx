import { Link } from "react-router-dom";

import { Badge } from "@backend/components/ui/badge";
import { ROUTES } from "@backend/lib/routes";
import { formatCurrency } from "@backend/utils/currencyFormat";

export default function ExpenseChargeReference({ expense, layout = "inline", currentInvoiceId }) {
    if (layout === "column") {
        if (!expense.is_billable) return <span className="text-xs text-slate-400">Business Cost</span>;
        const invoice = expense.billed_invoice;
        const draft = invoice?.status === "draft";
        return <div className="space-y-1.5">
            <p className="font-semibold tabular-nums text-slate-800">{formatCurrency(expense.charge_amount, expense.currency)}</p>
            {invoice ? <div className="flex flex-wrap items-center gap-1.5">
                <Link to={ROUTES.invoice.details(invoice.id)} title="View charge invoice" className="text-xs text-primary hover:underline">{invoice.invoice_no}</Link>
                <Badge variant="outline" className={draft ? "border-amber-200 bg-amber-50 text-amber-700" : "border-blue-200 bg-blue-50 text-blue-700"}>{draft ? "Draft" : "Issued"}</Badge>
            </div> : <p className="text-xs text-slate-500">{expense.billing_status}</p>}
        </div>;
    }
    return <div className="mt-1 text-xs text-slate-500">
        <span>{expense.is_billable ? `Customer charge: ${formatCurrency(expense.charge_amount, expense.currency)}` : "Business cost"}</span>
        {expense.billed_invoice ? String(expense.billed_invoice.id) === String(currentInvoiceId)
            ? <span className="ml-2 text-slate-500">Added to this invoice</span>
            : <Link to={ROUTES.invoice.details(expense.billed_invoice.id)} title="View charge invoice" className="ml-2 text-primary hover:underline">{expense.billed_invoice.invoice_no} · {expense.billed_invoice.status === "draft" ? "Draft" : "Issued"}</Link>
            : expense.is_billable ? <span className="ml-2">{expense.billing_status}</span> : null}
    </div>;
}
