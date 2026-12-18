import { ArrowUpRight, CreditCard } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import RelatedRecord from '@backend/components/input/RelatedRecord';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import { Badge } from '@backend/components/ui/badge';
import { ROUTES } from '@backend/lib/routes';
import PaymentDetailsModal from '@backend/pages/accounts/components/PaymentDetailsModal';
import { formatCurrency } from '@backend/utils/currencyFormat';
import { formatPaymentMethod } from '@backend/utils/paymentMethod';
import { getPaymentDisplayStatus } from '@backend/utils/paymentStatus';

import { EmptyState } from './CustomerDetailsUi';
import { formatDate, titleCase } from './customerProfileUtils';
import FinanceHistoryFilters from './FinanceHistoryFilters';
import useCustomerFinance from './useCustomerFinance';

function PaymentStatusBadge({ payment }) {
    const normalized = String(getPaymentDisplayStatus(payment) || '').toLowerCase();
    const className = {
        completed: 'border-emerald-200 bg-emerald-50 text-emerald-700', pending: 'border-amber-200 bg-amber-50 text-amber-700',
        failed: 'border-rose-200 bg-rose-50 text-rose-700', cancelled: 'border-red-200 bg-red-50 text-red-700',
        refunded: 'border-sky-200 bg-sky-50 text-sky-700',
        paid: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        refund_completed: 'border-sky-200 bg-sky-50 text-sky-700',
        partially_refunded: 'border-amber-200 bg-amber-50 text-amber-700',
    }[normalized] || 'border-slate-200 bg-slate-50 text-slate-700';

    return <Badge variant="outline" className={className}>{titleCase(normalized)}</Badge>;
}

const refundFilters = { type: 'refund', status: 'completed' };

export default function PaymentsTab({ customerId, payments, meta, refundOnly = false }) {
    const history = useCustomerFinance({ customerId, section: 'transactions', initialRows: payments, initialMeta: meta, presetFilters: refundOnly ? refundFilters : undefined });
    const { rows, loading, error } = history;
    const [selectedPayment, setSelectedPayment] = useState(null);

    return (
        <>
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
                <FinanceHistoryFilters section="transactions" history={history} />
                {error ? <p role="alert" className="px-5 py-3 text-sm text-rose-600">{error}</p> : null}
                {loading ? <p className="px-5 py-8 text-center text-sm text-slate-400">Loading transactions...</p> : rows.length ? (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[880px] text-sm">
                            <thead><tr className="border-b border-slate-100 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400"><th className="px-4 py-3">Payment / Ref</th><th className="px-4 py-3">Related Record</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Recorded By</th></tr></thead>
                            <tbody className="divide-y divide-slate-50">
                                {rows.map((payment) => (
                                    <tr key={payment.id} className="hover:bg-slate-50/60">
                                        <td className="px-4 py-3"><button type="button" title={`View transaction ${payment.payment_no || payment.id}`} onClick={() => setSelectedPayment(payment)} className="font-mono text-xs font-semibold text-blue-700 hover:underline">{payment.payment_no || '—'}</button><p className="mt-0.5 text-[11px] font-medium text-slate-500">{titleCase(payment.type)}</p>{payment.reference ? <p className="mt-0.5 text-[11px] text-slate-400">Ref: {payment.reference}</p> : null}{payment.original_payment_no ? <p className="mt-0.5 text-[11px] text-slate-400">Original: {payment.original_payment_no}</p> : null}{payment.note ? <p className="mt-0.5 max-w-52 truncate text-[11px] text-slate-400" title={payment.note}>{payment.note}</p> : null}</td>
                                        <td className="px-4 py-3"><div className="space-y-1">{payment.invoice_id && payment.invoice_no ? <Link to={ROUTES.invoice.details(payment.invoice_id)} title={`View invoice ${payment.invoice_no}`} className="flex w-fit items-center gap-1 text-xs font-semibold text-primary hover:underline">{payment.invoice_no}<ArrowUpRight className="size-3" /></Link> : null}{payment.expense_id && payment.expense_no ? <Link to={ROUTES.expense.details(payment.expense_id)} title={`View expense ${payment.expense_no}`} className="flex w-fit items-center gap-1 text-xs font-semibold text-blue-700 hover:underline">{payment.expense_no}<ArrowUpRight className="size-3" /></Link> : null}{payment.related_record && payment.source_type !== 'customer' ? <div><RelatedRecord record={payment.related_record} showDescription={false} className="text-xs text-slate-500" /></div> : !payment.invoice_no && !payment.expense_no ? <span className="text-slate-400">—</span> : null}</div></td>
                                        <td className={`px-4 py-3 font-bold tabular-nums ${payment.direction === 'debit' ? 'text-rose-600' : 'text-emerald-700'}`}>{payment.direction === 'debit' ? '−' : ''}{formatCurrency(payment.amount, payment.currency)}</td>
                                        <td className="px-4 py-3 text-xs text-slate-600">{formatPaymentMethod(payment.method)}</td>
                                        <td className="px-4 py-3"><PaymentStatusBadge payment={payment} /></td>
                                        <td className="px-4 py-3 text-xs text-slate-500">{formatDate(payment.paid_at || payment.created_at)}</td>
                                        <td className="px-4 py-3 text-xs text-slate-500">{payment.receiver || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <EmptyState icon={CreditCard} title="No payment transactions" desc="Completed, pending, cancelled, and refunded payments will appear here." />}
                <DataTablePagination meta={history.meta} page={history.page} setPage={history.setPage} loading={loading} perPage={history.perPage} perPageOptions={[20, 50, 100]} onPerPageChange={history.changePerPage} className="border-t border-slate-100 p-4" />
            </div>
            <PaymentDetailsModal open={Boolean(selectedPayment)} payment={selectedPayment} showReceiptActions={false} onClose={() => setSelectedPayment(null)} />
        </>
    );
}
