import { ArrowUpRight, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';

import ExpenseChargeReference from "@backend/components/finance/ExpenseChargeReference";
import RelatedRecord from '@backend/components/input/RelatedRecord';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import { Badge } from '@backend/components/ui/badge';
import { ROUTES } from '@backend/lib/routes';
import { formatCurrency } from '@backend/utils/currencyFormat';

import { EmptyState } from './CustomerDetailsUi';
import { formatDate, titleCase } from './customerProfileUtils';
import FinanceHistoryFilters from './FinanceHistoryFilters';
import useCustomerFinance from './useCustomerFinance';

function DocumentStatus({ record }) {
    const paymentStatus = record.payment_status === 'partially_paid' ? 'partial' : record.payment_status;
    const status = ['draft', 'cancelled', 'void'].includes(record.status) ? record.status
        : ['partial', 'paid'].includes(paymentStatus) ? paymentStatus : 'unpaid';
    const tone = {
        paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        partial: 'border-amber-200 bg-amber-50 text-amber-700',
        unpaid: 'border-rose-200 bg-rose-50 text-rose-700',
        cancelled: 'border-rose-200 bg-rose-50 text-rose-700',
    }[status] || 'border-slate-200 bg-slate-50 text-slate-600';
    return <Badge variant="outline" className={tone}>{titleCase(status)}</Badge>;
}

export default function FinanceDocumentsTable({ customerId, section }) {
    const history = useCustomerFinance({ customerId, section });
    const isExpense = section === 'expenses';
    const label = isExpense ? 'expense' : 'invoice';

    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <FinanceHistoryFilters section={section} history={history} />
            {isExpense ? <p className="border-b border-slate-100 px-4 py-2 text-xs text-slate-500">All customer-related business costs and charges. Only issued charge invoices increase customer due.</p> : null}
            {history.error ? <p role="alert" className="px-4 py-3 text-sm text-rose-600">{history.error}</p> : null}
            {history.loading ? <p className="py-8 text-center text-sm text-slate-400">Loading {section}...</p> : history.rows.length ? (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-sm">
                        <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-400">
                            <tr><th className="px-4 py-3">{isExpense ? 'Expense / Payee' : 'Invoice'}</th><th className="px-4 py-3">Dates</th><th className="px-4 py-3">Paid / Total</th><th className="px-4 py-3">{isExpense ? 'Payable Due' : 'Due'}</th>{isExpense ? <th className="px-4 py-3">Customer Charge</th> : null}<th className="px-4 py-3">{isExpense ? 'Payment Status' : 'Status'}</th><th className="px-4 py-3">Actions</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {history.rows.map((record) => {
                                const number = isExpense ? record.expense_no : record.invoice_no;
                                const url = isExpense ? ROUTES.expense.details(record.id) : ROUTES.invoice.details(record.id);
                                const total = isExpense ? record.total_amount : record.total;
                                const sourceRecord = !isExpense && record.related_record ? record.related_record : null;
                                return (
                                    <tr key={record.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-3">
                                            <Link to={url} title={`View ${label} ${number}`} className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline">{number}<ArrowUpRight size={13} /></Link>
                                            {isExpense ? <p className="mt-0.5 text-xs text-slate-500">{record.supplier_name || record.paid_to || '—'}</p> : null}
                                            {isExpense && record.related_record ? <RelatedRecord record={record.related_record} showDescription={false} className="mt-1 max-w-64 text-xs" /> : null}
                                            {sourceRecord ? <div className="mt-1"><RelatedRecord record={sourceRecord} showDescription={false} className="max-w-64 text-xs text-slate-500" /></div> : null}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                                            <p><span className="text-slate-400">{isExpense ? 'Expense' : 'Issue'}: </span>{formatDate(isExpense ? record.expense_date : record.issue_date)}</p>
                                            <p className={record.is_overdue ? 'text-red-600' : undefined}><span className="text-slate-400">Due: </span>{formatDate(record.due_date)}</p>
                                            {record.is_overdue ? <p className="text-red-600">Overdue</p> : null}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-600">
                                            {isExpense ? <>{formatCurrency(record.paid_amount, record.currency)} / {formatCurrency(total, record.currency)}</> : <div className="space-y-1">
                                                <p><span className="text-slate-400">Total: </span><span className="font-semibold text-slate-800">{formatCurrency(total, record.currency)}</span></p>
                                                <p><span className="text-slate-400">Paid: </span>{formatCurrency(record.paid_amount, record.currency)}</p>
                                            </div>}
                                        </td>
                                        <td className={`whitespace-nowrap px-4 py-3 font-semibold tabular-nums ${Number(record.due_amount) > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{formatCurrency(record.due_amount, record.currency)}</td>
                                        {isExpense ? <td className="px-4 py-3"><ExpenseChargeReference expense={record} layout="column" /></td> : null}
                                        <td className="px-4 py-3"><DocumentStatus record={record} /></td>
                                        <td className="px-4 py-3"><Link to={url} title={`View ${label} ${number}`} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">View</Link></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ) : <EmptyState icon={FileText} title={`No ${section} found`} desc={isExpense ? 'Expenses linked to this customer or their related records will appear here.' : 'This customer’s invoices will appear here.'} />}
            <DataTablePagination meta={history.meta} page={history.page} setPage={history.setPage} loading={history.loading} perPage={history.perPage} perPageOptions={[20, 50, 100]} onPerPageChange={history.changePerPage} className="border-t border-slate-100 p-4" />
        </div>
    );
}
