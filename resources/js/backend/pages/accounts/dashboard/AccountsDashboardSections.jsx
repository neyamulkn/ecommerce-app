import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    Building2,
    CircleDollarSign,
    Clock3,
    ReceiptText,
    RotateCcw,
    Tags,
    Users,
    WalletCards,
} from "lucide-react";
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import { formatCompactCurrency } from "@backend/utils/currencyFormat";
import { formatPaymentMethod } from "@backend/utils/paymentMethod";

import { Badge, formatDate, formatMoney, Panel, titleCase } from "../shared";

const CHART_COLORS = ["#0f766e", "#2563eb", "#7c3aed", "#ea580c", "#e11d48", "#64748b"];

function compactMoney(value, currency) {
    return formatCompactCurrency(value, currency);
}

export function DashboardSkeleton() {
    return (
        <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-xl bg-slate-200" />)}
            </div>
            <div className="grid gap-4 xl:grid-cols-3">
                <div className="h-80 animate-pulse rounded-xl bg-slate-200 xl:col-span-2" />
                <div className="h-80 animate-pulse rounded-xl bg-slate-200" />
            </div>
        </div>
    );
}

export function FinanceMetricCard({
    title,
    value,
    note,
    period,
    change,
    icon: Icon,
    tone = "emerald",
    positiveIsGood = true,
    onClick,
}) {
    const tones = {
        emerald: "bg-emerald-50 text-emerald-700",
        rose: "bg-rose-50 text-rose-700",
        amber: "bg-amber-50 text-amber-700",
        sky: "bg-sky-50 text-sky-700",
        violet: "bg-violet-50 text-violet-700",
        slate: "bg-slate-100 text-slate-700",
    };
    const hasChange = change !== undefined && change !== null;
    const rising = Number(change) >= 0;
    const favorable = positiveIsGood ? rising : !rising;

    const Component = onClick ? "button" : "div";

    return (
        <Component type={onClick ? "button" : undefined} onClick={onClick} className={`w-full rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm ${onClick ? "transition hover:border-cPrimary300 hover:shadow-md" : ""}`}>
            <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <p className="whitespace-nowrap text-xs font-semibold leading-4 text-slate-500">{title}</p>
                    {period ? <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{period}</p> : null}
                    <p className="mt-2 truncate text-xl font-bold tracking-tight text-slate-950">{value}</p>
                    <div className="mt-2 flex min-h-5 items-center gap-1.5 text-xs">
                        {hasChange ? (
                            <span className={`inline-flex items-center gap-0.5 font-semibold ${favorable ? "text-emerald-600" : "text-rose-600"}`}>
                                {rising ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                                {Math.abs(change)}%
                            </span>
                        ) : null}
                        <span className="text-slate-400">{note}</span>
                    </div>
                </div>
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[tone] || tones.slate}`}>
                    <Icon size={21} />
                </div>
            </div>
        </Component>
    );
}

export function TodayInvoiceExpenseSummary({ data, currency, onNavigate, showTransactions = false }) {
    const groups = [
        { key: "invoices", title: "Invoices Today", destination: "invoices", totalLabel: "Invoiced" },
        { key: "expenses", title: "Expenses Today", destination: "expenses", totalLabel: "Approved" },
    ];

    return (
        <Panel
            title="Today's Invoice & Expense"
            subtitle="Documents dated today, their current paid amount, and remaining due"
            toolbar={showTransactions ? <button type="button" onClick={() => onNavigate("payments")} className="text-sm font-semibold text-cPrimary600 hover:text-cPrimary700">View Transactions</button> : null}
        >
            <div className="grid gap-4 lg:grid-cols-2">
                {groups.map((group) => {
                    const values = data[group.key];
                    return (
                        <button key={group.key} type="button" onClick={() => onNavigate(group.destination)} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-cPrimary300 hover:shadow-sm">
                            <div className="flex items-center justify-between gap-3">
                                <p className="font-semibold text-slate-800">{group.title}</p>
                                <span className="text-xs font-medium text-slate-400">{values.count} records</span>
                            </div>
                            <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
                                <div><p className="text-xs text-slate-400">{group.totalLabel}</p><p className="mt-1 font-bold text-slate-900">{formatMoney(values.total, currency)}</p></div>
                                <div><p className="text-xs text-slate-400">Paid</p><p className="mt-1 font-bold text-emerald-700">{formatMoney(values.paid, currency)}</p></div>
                                <div><p className="text-xs text-slate-400">Due</p><p className="mt-1 font-bold text-amber-700">{formatMoney(values.due, currency)}</p></div>
                            </div>
                            <p className="mt-3 text-xs text-slate-400">{values.paid_count} paid · {values.partial_count} partial · {values.unpaid_count} unpaid</p>
                        </button>
                    );
                })}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-4">
                <div><p className="text-xs text-slate-400">Received Today</p><p className="mt-1 font-bold text-emerald-700">{formatMoney(data.cash.received, currency)}</p></div>
                <div><p className="text-xs text-slate-400">Advances Today</p><p className="mt-1 font-bold text-sky-700">{formatMoney(data.cash.advances, currency)}</p></div>
                <div><p className="text-xs text-slate-400">Expenses Paid Today</p><p className="mt-1 font-bold text-rose-700">{formatMoney(data.cash.paid, currency)}</p></div>
                <div><p className="text-xs text-slate-400">Refunded Today</p><p className="mt-1 font-bold text-amber-700">{formatMoney(data.cash.refunded, currency)}</p></div>
            </div>
        </Panel>
    );
}

export function PerformanceTrend({ data, currency }) {
    return (
        <Panel title="Income vs Expenses" subtitle="Completed customer payments compared with completed expense payments" className="xl:col-span-2">
            <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={data} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                    <defs>
                        <linearGradient id="accountsIncome" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="accountsExpense" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#e11d48" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#e11d48" stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                    <YAxis width={74} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#64748b" }} tickFormatter={(value) => compactMoney(value, currency)} />
                    <Tooltip formatter={(value) => formatMoney(value, currency)} />
                    <Legend />
                    <Area type="monotone" dataKey="income" name="Income Received" stroke="#059669" fill="url(#accountsIncome)" strokeWidth={2.5} />
                    <Area type="monotone" dataKey="expenses" name="Expenses Paid" stroke="#e11d48" fill="url(#accountsExpense)" strokeWidth={2.5} />
                </AreaChart>
            </ResponsiveContainer>
        </Panel>
    );
}

export function ProfitLossChart({ data, currency }) {
    const hasProfit = data.some((item) => Number(item.profit) > 0);
    const hasLoss = data.some((item) => Number(item.profit) < 0);
    const hasRefunds = data.some((item) => Number(item.refunds) > 0);
    const legendItems = [
        hasProfit && { label: "Profit", color: "#059669" },
        hasLoss && { label: "Loss", color: "#e11d48" },
        hasRefunds && { label: "Refunds", color: "#f59e0b" },
    ].filter(Boolean);

    return (
        <Panel title="Monthly Profit / Loss" subtitle="Income received minus expenses paid and refunds">
            <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} />
                    <YAxis width={66} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(value) => compactMoney(value, currency)} />
                    <Tooltip formatter={(value) => formatMoney(value, currency)} />
                    <Legend content={() => (
                        <div className="flex justify-center gap-4 text-sm text-slate-700">
                            {legendItems.map((item) => (
                                <span key={item.label} className="inline-flex items-center gap-1.5">
                                    <span className="h-3 w-3" style={{ backgroundColor: item.color }} />
                                    {item.label}
                                </span>
                            ))}
                        </div>
                    )} />
                    <Bar dataKey="profit" name="Profit / Loss" fill="#059669" radius={[4, 4, 0, 0]}>
                        {data.map((item) => <Cell key={item.period} fill={item.profit >= 0 ? "#059669" : "#e11d48"} />)}
                    </Bar>
                    <Bar dataKey="refunds" name="Refunds" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
            </ResponsiveContainer>
        </Panel>
    );
}

export function IncomeSourceBreakdown({ data, currency, onNavigate }) {
    const maxAmount = Math.max(...data.map((item) => item.amount), 1);

    return (
        <Panel
            title="Top Income Sources"
            subtitle="Top 5 services and invoice items generating cash income this month"
            toolbar={<button type="button" onClick={() => onNavigate("profitLoss")} className="text-sm font-semibold text-cPrimary600 hover:text-cPrimary700">View Full Report</button>}
        >
            <div className="space-y-4">
                {data.length ? data.map((item, index) => (
                    <div key={`${item.name}-${index}`}>
                        <div className="mb-1.5 flex items-center justify-between gap-3">
                            <p className="min-w-0 truncate text-sm font-semibold text-slate-800">{index + 1}. {item.name}</p>
                            <p className="shrink-0 text-sm font-bold text-slate-900">{formatMoney(item.amount, currency)}</p>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full" style={{ width: `${Math.max((item.amount / maxAmount) * 100, 3)}%`, backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                        </div>
                    </div>
                )) : <p className="py-10 text-center text-sm text-slate-400">No customer income received this month.</p>}
            </div>
        </Panel>
    );
}

export function PaymentMethodMix({ data, currency }) {
    const total = data.reduce((sum, item) => sum + Number(item.amount), 0);

    return (
        <Panel title="Collection Methods" subtitle="How customer payments were received this month">
            {data.length ? (
                <>
                    <ResponsiveContainer width="100%" height={190}>
                        <PieChart>
                            <Pie data={data} dataKey="amount" nameKey="method" innerRadius={52} outerRadius={78} paddingAngle={3}>
                                {data.map((item, index) => <Cell key={item.method} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}
                            </Pie>
                            <Tooltip formatter={(value) => formatMoney(value, currency)} />
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="space-y-2">
                        {data.map((item, index) => (
                            <div key={item.method} className="flex items-center justify-between text-sm">
                                <span className="flex items-center gap-2 text-slate-600">
                                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                                    {formatPaymentMethod(item.method)}
                                </span>
                                <span className="font-semibold text-slate-900">
                                    {total ? Math.round((item.amount / total) * 100) : 0}% · {item.count}
                                </span>
                            </div>
                        ))}
                    </div>
                </>
            ) : <p className="py-16 text-center text-sm text-slate-400">No completed customer payments this month.</p>}
        </Panel>
    );
}

export function DueSoonPanel({ data, currency, onOpenRecord, onNavigate }) {
    const groups = [
        {
            key: "customer",
            title: "Customer Invoices Due",
            icon: Users,
            tone: "bg-emerald-50 text-emerald-700",
            recordType: "invoice",
            destination: "invoices",
        },
        {
            key: "supplier",
            title: "Supplier Expenses Due",
            icon: Building2,
            tone: "bg-amber-50 text-amber-700",
            recordType: "expense",
            destination: "expenses",
        },
    ];

    return (
        <Panel title="Bills Due Soon" subtitle="Unpaid and partially paid bills due today or during the next 7 days">
            <div className="grid gap-4 lg:grid-cols-2">
                {groups.map((group) => {
                    const values = data[group.key];
                    const Icon = group.icon;
                    return (
                        <div key={group.key} className="rounded-xl border border-slate-200 p-4">
                            <div className="mb-3 flex items-start justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${group.tone}`}><Icon size={17} /></div>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800">{group.title}</p>
                                        <p className="text-xs text-slate-400">{values.count} due · {formatMoney(values.amount, currency)}</p>
                                    </div>
                                </div>
                                <button type="button" onClick={() => onNavigate(group.destination)} className="shrink-0 text-xs font-semibold text-cPrimary600 hover:text-cPrimary700">View all</button>
                            </div>
                            <div className="space-y-1">
                                {values.items.length ? values.items.map((item) => (
                                    <button key={item.id} type="button" onClick={() => onOpenRecord(group.recordType, item.id)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left hover:bg-slate-50">
                                        <span className="min-w-0">
                                            <span className="block truncate text-sm font-medium text-slate-700">{item.party || item.number}</span>
                                            <span className="block text-xs text-slate-400">{item.number} · {formatDate(item.due_date)}</span>
                                        </span>
                                        <span className="shrink-0 text-sm font-bold text-slate-900">{formatMoney(item.amount, currency)}</span>
                                    </button>
                                )) : <p className="py-5 text-center text-sm text-slate-400">Nothing due in the next 7 days.</p>}
                            </div>
                        </div>
                    );
                })}
            </div>
        </Panel>
    );
}

export function TopDuesPanel({ customers, suppliers, currency, onOpenRecord }) {
    const lists = [
        {
            key: "customers",
            title: "Top Customer Due",
            rows: customers,
            icon: Users,
            recordType: "customer",
            idKey: "customer_id",
            countLabel: "invoices",
        },
        {
            key: "suppliers",
            title: "Top Supplier Due",
            rows: suppliers,
            icon: Building2,
            recordType: "supplier",
            idKey: "supplier_id",
            countLabel: "expenses",
        },
    ];

    return (
        <Panel title="Largest Outstanding Balances" subtitle="Highest customer and supplier balances requiring follow-up" className="xl:col-span-2">
            <div className="grid gap-5 md:grid-cols-2">
                {lists.map((list) => {
                    const Icon = list.icon;
                    return (
                        <div key={list.key}>
                            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800"><Icon size={15} className="text-slate-400" /> {list.title}</p>
                            <div className="space-y-1">
                                {list.rows.length ? list.rows.map((row, index) => {
                                    const recordId = row[list.idKey];
                                    return (
                                        <button key={`${row.name}-${index}`} type="button" disabled={!recordId} onClick={() => recordId && onOpenRecord(list.recordType, recordId)} className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left enabled:hover:bg-slate-50 disabled:cursor-default">
                                            <span className="min-w-0">
                                                <span className="block truncate text-sm font-medium text-slate-700">{index + 1}. {row.name}</span>
                                                <span className="block text-xs text-slate-400">{row.count} open {list.countLabel}</span>
                                            </span>
                                            <span className="shrink-0 text-sm font-bold text-slate-900">{formatMoney(row.amount, currency)}</span>
                                        </button>
                                    );
                                }) : <p className="py-3 text-center text-sm text-slate-400">No outstanding balances.</p>}
                            </div>
                        </div>
                    );
                })}
            </div>
        </Panel>
    );
}

export function ExpenseCategoryBreakdown({ data, currency, onNavigate }) {
    const maxAmount = Math.max(...data.map((item) => item.amount), 1);

    return (
        <Panel
            title="Top Expense Categories"
            subtitle="Top 5 approved expense categories recorded this month"
            toolbar={<button type="button" onClick={() => onNavigate("profitLoss")} className="text-sm font-semibold text-cPrimary600 hover:text-cPrimary700">View Full Report</button>}
        >
            <div className="space-y-4">
                {data.length ? data.map((item, index) => (
                    <button key={item.id} type="button" onClick={() => onNavigate("expenses")} className="block w-full text-left">
                        <div className="mb-1.5 flex items-center justify-between gap-3">
                            <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-slate-700">
                                <Tags size={14} className="shrink-0 text-slate-400" />
                                <span className="truncate">{item.name}</span>
                            </span>
                            <span className="shrink-0 text-sm font-bold text-slate-900">{formatMoney(item.amount, currency)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full" style={{ width: `${Math.max((item.amount / maxAmount) * 100, 3)}%`, backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }} />
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{item.count} expense records</p>
                    </button>
                )) : <p className="py-12 text-center text-sm text-slate-400">No approved expenses recorded this month.</p>}
            </div>
        </Panel>
    );
}

export function AttentionPanel({ attention, currency, onNavigate }) {
    const items = [
        {
            key: "overdue_invoices",
            icon: AlertTriangle,
            title: `${attention.overdue_invoices.count} overdue invoices`,
            detail: `${formatMoney(attention.overdue_invoices.amount, currency)} requires collection`,
            tone: "border-rose-100 bg-rose-50 text-rose-700",
            route: "invoices",
        },
        {
            key: "overdue_supplier_payments",
            icon: Building2,
            title: `${attention.overdue_supplier_payments.count} overdue supplier bills`,
            detail: `${formatMoney(attention.overdue_supplier_payments.amount, currency)} outstanding`,
            tone: "border-amber-100 bg-amber-50 text-amber-700",
            route: "suppliers",
        },
        {
            key: "refunds_this_month",
            icon: RotateCcw,
            title: `${attention.refunds_this_month.count} refunds this month`,
            detail: `${formatMoney(attention.refunds_this_month.amount, currency)} returned`,
            tone: "border-sky-100 bg-sky-50 text-sky-700",
            route: "refunds",
        },
        {
            key: "cancelled_payments_this_month",
            icon: Clock3,
            title: `${attention.cancelled_payments_this_month.count} cancelled payments`,
            detail: `${formatMoney(attention.cancelled_payments_this_month.amount, currency)} cancelled this month`,
            tone: "border-slate-200 bg-slate-50 text-slate-700",
            route: "payments",
        },
    ];

    return (
        <Panel title="Attention Needed" subtitle="Items that need review or follow-up">
            <div className="space-y-3">
                {items.map((item) => {
                    const Icon = item.icon;
                    return (
                        <button key={item.key} type="button" onClick={() => onNavigate(item.route)} className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition hover:shadow-sm ${item.tone}`}>
                            <Icon size={18} className="mt-0.5 shrink-0" />
                            <span>
                                <span className="block text-sm font-semibold">{item.title}</span>
                                <span className="mt-0.5 block text-xs opacity-80">{item.detail}</span>
                            </span>
                        </button>
                    );
                })}
                {attention.draft_expenses ? (
                    <button type="button" onClick={() => onNavigate("expenses")} className="w-full rounded-xl border border-violet-100 bg-violet-50 p-3 text-left text-sm font-semibold text-violet-700">
                        {attention.draft_expenses} draft expenses awaiting completion
                    </button>
                ) : null}
            </div>
        </Panel>
    );
}

export function RecentTransactions({ rows, currency, onNavigate }) {
    const recentRows = rows.slice(0, 5);

    const iconFor = (type) => {
        if (type === "refund") return RotateCcw;
        if (type === "expense_payment") return WalletCards;
        return CircleDollarSign;
    };

    return (
        <Panel
            title="Recent Transactions"
            subtitle="Latest 5 customer collections, supplier payments, refunds, and cancellations"
            className="xl:col-span-2"
            toolbar={(
                <button
                    type="button"
                    onClick={() => onNavigate("payments")}
                    className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-cPrimary300 hover:text-cPrimary600"
                >
                    View All Transactions
                </button>
            )}
        >
            <div className="divide-y divide-slate-100">
                {recentRows.length ? recentRows.map((transaction) => {
                    const Icon = iconFor(transaction.type);
                    const debit = transaction.direction === "debit";
                    return (
                        <button key={transaction.id} type="button" onClick={() => onNavigate(transaction.type === "refund" ? "refunds" : "payments")} className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-slate-50">
                            <div className="flex min-w-0 items-center gap-3">
                                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${debit ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}`}>
                                    <Icon size={18} />
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-slate-800">
                                        {titleCase(transaction.type)}{transaction.party ? ` · ${transaction.party}` : ""}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-400">
                                        {transaction.payment_no} · {formatPaymentMethod(transaction.method)} · {formatDate(transaction.paid_at)}
                                    </p>
                                </div>
                            </div>
                            <div className="shrink-0 text-right">
                                <p className={`text-sm font-bold ${debit ? "text-rose-600" : "text-emerald-600"}`}>
                                    {debit ? "−" : "+"}{formatMoney(transaction.amount, currency)}
                                </p>
                                <div className="mt-1"><Badge value={transaction.status} /></div>
                            </div>
                        </button>
                    );
                }) : <p className="py-12 text-center text-sm text-slate-400">No payment transactions found in this currency.</p>}
            </div>
        </Panel>
    );
}

export const metricIcons = {
    income: ReceiptText,
    expense: WalletCards,
    profit: CircleDollarSign,
    receivable: Clock3,
    payable: Building2,
    refund: RotateCcw,
};
