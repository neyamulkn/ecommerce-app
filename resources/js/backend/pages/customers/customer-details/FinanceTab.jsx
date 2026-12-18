import { ChartNoAxesCombined, CreditCard, FilePlus2, Receipt, RotateCcw, TrendingUp, Wallet } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

import { Button } from '@backend/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@backend/components/ui/tabs';
import useCan from '@backend/hooks/useCan';
import { ROUTES } from '@backend/lib/routes';

import { SummaryCard } from './CustomerDetailsUi';
import FinanceDocumentsTable from './FinanceDocumentsTable';
import PaymentsTab from './PaymentsTab';
import ProfileFinancialAmount from './ProfileFinancialAmount';

export default function FinanceTab({ customerId, stats, summary, counts, payments, paymentsMeta }) {
    const can = useCan();
    const [searchParams, setSearchParams] = useSearchParams();
    const sections = [
        ...(can('invoices') ? [{ value: 'invoices', label: 'Invoices' }] : []),
        { value: 'transactions', label: 'Transactions' },
        ...(can('expenses') ? [{ value: 'expenses', label: 'Expenses' }] : []),
    ];
    const requestedSection = searchParams.get('finance') || (searchParams.get('tab') === 'payments' ? 'transactions' : 'invoices');
    const section = sections.some((option) => option.value === requestedSection) ? requestedSection : sections[0].value;
    const refundOnly = searchParams.get('finance_view') === 'refunds';
    const expenses = can('expenses') ? (stats?.profit_totals || []).filter((total) => Number(total.total_expense) > 0) : [];
    const refunds = (summary || []).filter((total) => Number(total.refunded) > 0);
    const changeSection = (value, view = null) => {
        const next = new URLSearchParams(searchParams);
        next.set('tab', 'finance');
        next.set('finance', value);
        if (view) next.set('finance_view', view);
        else next.delete('finance_view');
        setSearchParams(next, { replace: true });
    };

    return (
        <TabsContent value="finance" className="mt-0 space-y-4">
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <SummaryCard icon={TrendingUp} label="Total Income" value={<ProfileFinancialAmount totals={stats?.financial_totals} field="total_spent" fallback={stats?.total_spent} currency={stats?.currency} />} sub="Recorded charges · draft invoices excluded" tone="blue" />
                <SummaryCard icon={CreditCard} label="Received" value={<ProfileFinancialAmount totals={summary} field="received" currency={stats?.currency} />} sub="Completed payments and deposits" tone="emerald" />
                <SummaryCard icon={Wallet} label="Due" value={<ProfileFinancialAmount totals={stats?.financial_totals} field="total_due" fallback={stats?.total_due} currency={stats?.currency} />} sub="Draft invoices excluded" tone={stats?.financial_totals?.some((total) => total.total_due > 0) ? 'red' : 'slate'} />
                {can('expenses') && stats?.profit_totals ? <SummaryCard icon={ChartNoAxesCombined} label="Profit / Loss" value={<ProfileFinancialAmount totals={stats.profit_totals} field="profit" currency={stats?.currency} />} sub="Recorded income minus approved expenses" tone={stats.profit_totals.some((total) => total.profit < 0) ? 'red' : 'emerald'} /> : null}
            </div>
            {expenses.length > 0 || refunds.length > 0 ? (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                    {expenses.length > 0 ? <button type="button" title="View customer-related expenses" onClick={() => changeSection('expenses')} className="inline-flex items-center gap-2 rounded-sm text-slate-600 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"><Receipt className="size-3.5" /><span>Total Expense:</span><span className="font-semibold tabular-nums"><ProfileFinancialAmount totals={expenses} field="total_expense" currency={stats?.currency} /></span></button> : null}
                    {refunds.length > 0 ? <button type="button" title="View completed customer refunds" onClick={() => changeSection('transactions', 'refunds')} className="inline-flex items-center gap-2 rounded-sm text-slate-600 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"><RotateCcw className="size-3.5" /><span>Refunded:</span><span className="font-semibold tabular-nums"><ProfileFinancialAmount totals={refunds} field="refunded" currency={stats?.currency} /></span></button> : null}
                </div>
            ) : null}
            <Tabs value={section} onValueChange={changeSection}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <TabsList className="h-auto gap-0 rounded-lg border border-slate-200 bg-slate-50 p-1">
                        {sections.map((option) => (
                            <TabsTrigger key={option.value} value={option.value} className="gap-0 rounded-md border-0 px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:text-slate-800 data-[state=active]:bg-white data-[state=active]:text-primary data-[state=active]:ring-1 data-[state=active]:ring-slate-200">
                                {option.label}<span className="ml-1 text-[10px] text-slate-400">{counts?.[option.value] || 0}</span>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                    <div className="flex flex-wrap items-center gap-2">
                        {section === 'expenses' && can('expenses-create') ? (
                            <Button asChild size="sm" variant="outline">
                                <Link to={`${ROUTES.expense.create}?source_type=customer&module_key=customer&source_id=${encodeURIComponent(customerId)}`} title="Add expense for this customer"><Receipt size={16} />Add Expense</Link>
                            </Button>
                        ) : null}
                        {can('invoices-create') ? (
                            <Button asChild size="sm">
                                <Link to={`${ROUTES.invoice.create}?customer_id=${encodeURIComponent(customerId)}&lock_customer=1`} title="Create invoice for this customer"><FilePlus2 size={16} />Create Invoice</Link>
                            </Button>
                        ) : null}
                    </div>
                </div>
                {can('invoices') ? <TabsContent value="invoices" className="mt-0"><FinanceDocumentsTable customerId={customerId} section="invoices" /></TabsContent> : null}
                <TabsContent value="transactions" className="mt-0"><PaymentsTab key={refundOnly ? 'refunds' : 'all'} customerId={customerId} payments={payments} meta={paymentsMeta} refundOnly={refundOnly} /></TabsContent>
                {can('expenses') ? <TabsContent value="expenses" className="mt-0"><FinanceDocumentsTable customerId={customerId} section="expenses" /></TabsContent> : null}
            </Tabs>
        </TabsContent>
    );
}
