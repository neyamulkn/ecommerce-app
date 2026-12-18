import { LayoutDashboard, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { accountsDashboardService } from "@backend/services/accountsDashboardService";
import { toastNotify } from "@backend/utils/toast";

import {
    AttentionPanel,
    DashboardSkeleton,
    DueSoonPanel,
    ExpenseCategoryBreakdown,
    FinanceMetricCard,
    metricIcons,
    IncomeSourceBreakdown,
    PaymentMethodMix,
    PerformanceTrend,
    ProfitLossChart,
    RecentTransactions,
    TodayInvoiceExpenseSummary,
    TopDuesPanel,
} from "./dashboard/AccountsDashboardSections";
import { formatMoney, PageHeader } from "./shared";

const destinationRoutes = {
    invoices: ROUTES.invoice.list,
    expenses: ROUTES.expense.list,
    suppliers: ROUTES.supplier.payments,
    payments: ROUTES.paymentTransactions,
    refunds: ROUTES.refunds,
    profitLoss: ROUTES.profitLoss,
};

function changeNote(change, fallback) {
    return change === null ? fallback : "vs previous month";
}

export default function AccountsDashboard() {
    const navigate = useNavigate();
    const can = useCan();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async ({ refresh = false } = {}) => {
        setLoading(true);
        try {
            const result = await accountsDashboardService.show({
                refresh: refresh ? 1 : undefined,
            });
            setData(result);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load accounts dashboard.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const metrics = useMemo(() => {
        if (!data) return [];
        const { summary } = data;

        return [
            {
                title: "Cash Received",
                value: formatMoney(summary.income.amount, data.currency),
                change: summary.income.change,
                note: changeNote(summary.income.change, "Payments and advances this month"),
                icon: metricIcons.income,
                tone: "emerald",
                destination: "profitLoss",
                period: "This month",
            },
            {
                title: "Expenses Paid",
                value: formatMoney(summary.expenses.amount, data.currency),
                change: summary.expenses.change,
                note: changeNote(summary.expenses.change, "Supplier and expense payments"),
                icon: metricIcons.expense,
                tone: "rose",
                positiveIsGood: false,
                destination: "expenses",
                period: "This month",
            },
            {
                title: "Net Cash Flow",
                value: formatMoney(summary.profit.amount, data.currency),
                change: summary.profit.change,
                note: `${summary.profit.margin}% cash margin`,
                icon: metricIcons.profit,
                tone: summary.profit.amount >= 0 ? "sky" : "rose",
                destination: "payments",
                period: "This month",
            },
            {
                title: "Customer Due",
                value: formatMoney(summary.receivables.amount, data.currency),
                note: `${summary.receivables.count} open invoices · ${formatMoney(summary.receivables.overdue_amount, data.currency)} overdue`,
                icon: metricIcons.receivable,
                tone: "amber",
                destination: "invoices",
                period: "As of today",
            },
            {
                title: "Supplier Due",
                value: formatMoney(summary.payables.amount, data.currency),
                note: `${summary.payables.count} open expenses · ${formatMoney(summary.payables.overdue_amount, data.currency)} overdue`,
                icon: metricIcons.payable,
                tone: "violet",
                destination: "suppliers",
                period: "As of today",
            },
            {
                title: "Refunds Paid",
                value: formatMoney(summary.refunds.amount, data.currency),
                change: summary.refunds.change,
                note: changeNote(summary.refunds.change, "Money returned to customers"),
                icon: metricIcons.refund,
                tone: "slate",
                positiveIsGood: false,
                destination: "refunds",
                period: "This month",
            },
        ];
    }, [data]);

    const goTo = (destination) => navigate(destinationRoutes[destination] || ROUTES.accountsDashboard);
    const openRecord = (type, id) => {
        const routes = {
            invoice: ROUTES.invoice.details,
            expense: ROUTES.expense.details,
            customer: ROUTES.customers.profile,
            supplier: ROUTES.supplier.details,
        };
        const route = routes[type];
        if (route && id) navigate(route(id));
    };

    return (
        <div className="min-h-screen">
            <PageHeader
                icon={LayoutDashboard}
                title="Accounts & Finance"
                subtitle="Monitor income, expenses, balances, and financial activity in one place."
                actions={(
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button type="button" variant="outline" disabled={loading} title="Refresh dashboard" onClick={() => load({ refresh: true })}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</Button>
                    </div>
                )}
            />

            {loading && !data ? <DashboardSkeleton /> : null}

            {data ? (
                <div className={loading ? "pointer-events-none opacity-60" : ""}>
                    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                        {metrics.map((metric) => (
                            <FinanceMetricCard
                                key={metric.title}
                                {...metric}
                                onClick={() => goTo(metric.destination)}
                            />
                        ))}
                    </div>

                    <div className="mb-6">
                        <TodayInvoiceExpenseSummary data={data.today} currency={data.currency} onNavigate={goTo} showTransactions={can("transactions")} />
                    </div>

                    <div className="mb-6 grid gap-4 xl:grid-cols-3">
                        <PerformanceTrend data={data.monthly_trend} currency={data.currency} />
                        <ProfitLossChart data={data.monthly_trend} currency={data.currency} />
                    </div>

                    <div className="mb-6">
                        <DueSoonPanel data={data.due_soon} currency={data.currency} onOpenRecord={openRecord} onNavigate={goTo} />
                    </div>

                    <div className="mb-6 grid gap-4 xl:grid-cols-3">
                        <IncomeSourceBreakdown data={data.income_sources} currency={data.currency} onNavigate={goTo} />
                        <PaymentMethodMix data={data.payment_methods} currency={data.currency} />
                        <ExpenseCategoryBreakdown data={data.expense_categories} currency={data.currency} onNavigate={goTo} />
                    </div>

                    <div className="mb-6 grid gap-4 xl:grid-cols-3">
                        <RecentTransactions rows={data.recent_transactions} currency={data.currency} onNavigate={goTo} />
                        <AttentionPanel attention={data.attention} currency={data.currency} onNavigate={goTo} />
                    </div>

                    <div className="grid gap-4 xl:grid-cols-3">
                        <TopDuesPanel
                            customers={data.top_customer_dues}
                            suppliers={data.top_supplier_dues}
                            currency={data.currency}
                            onOpenRecord={openRecord}
                        />
                        <div className="rounded-xl border border-slate-200 bg-slate-950 p-5 text-white shadow-sm">
                            <p className="text-sm font-medium text-slate-400">Supplier Overview</p>
                            <p className="mt-3 text-3xl font-bold">{data.supplier_summary.with_open_balance}</p>
                            <p className="mt-1 text-sm text-slate-300">suppliers currently have unpaid balances</p>
                            <div className="mt-6 border-t border-slate-800 pt-4">
                                <p className="text-2xl font-bold">{data.supplier_summary.active}</p>
                                <p className="text-sm text-slate-400">active suppliers in the directory</p>
                            </div>
                            <Button type="button" className="mt-6 w-full" onClick={() => goTo("suppliers")}>Review Supplier Dues</Button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
}
