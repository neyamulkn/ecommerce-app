import {
    Activity,
    ArrowLeftRight,
    CalendarCheck,
    ChevronRight,
    CircleAlert,
    CircleDollarSign,
    FileCheck2,
    FileText,
    LayoutDashboard,
    Mail,
    ReceiptText,
    ShieldCheck,
    TrendingDown,
    TrendingUp,
    Truck,
    Undo2,
    Users,
    WalletCards,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

import { Badge } from "@backend/components/ui/badge";
import { Card, CardContent, CardHeader } from "@backend/components/ui/card";
import { formatCompactCurrency, formatCurrency } from "@backend/utils/currencyFormat";

const statusStyles = {
    active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    approved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    confirmed: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    paid: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    pending: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    processing: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
    partial: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    unpaid: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
    cancelled: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    rejected: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

/* Soft tile colours. Text on them is always dark, in light and dark mode. */
const tones = {
    lavender: "bg-[#e9eaff]",
    green: "bg-[#d9f7c4]",
    cream: "bg-[#ffeba2]",
    pink: "bg-[#fde2ea]",
    grey: "bg-[#f0f0f0]",
};

const seriesColors = [
    "#2563eb",
    "#8b5cf6",
    "#14b8a6",
    "#f59e0b",
    "#64748b",
    "#ec4899",
    "#ef4444",
    "#06b6d4",
];

const number = (value = 0) => new Intl.NumberFormat().format(Number(value || 0));

function money(value = 0, currency = null, compact = false) {
    return compact
        ? formatCompactCurrency(value, currency, { locale: "en" })
        : formatCurrency(value, currency, { decimal_places: 0 });
}

const titleCase = (value = "") =>
    value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function StatusBadge({ status }) {
    return (
        <Badge
            className={`h-6 rounded-full border-0 px-2.5 font-semibold ${statusStyles[status] || "bg-muted text-muted-foreground"}`}
        >
            {titleCase(status || "unknown")}
        </Badge>
    );
}

/** Every dashboard block: title and short explanation on the left, one optional link or control on the right. */
function SectionCard({ title, description, href, linkLabel = "View details", action, className = "", children }) {
    return (
        <Card className={`min-w-0 gap-0 py-0 ${className}`}>
            <CardHeader className="flex items-center justify-between gap-3 px-[22px] pt-5">
                <div className="min-w-0">
                    <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
                    {description ? (
                        <p className="text-[13px] text-muted-foreground">{description}</p>
                    ) : null}
                </div>
                {href ? (
                    <Link
                        to={href}
                        title={linkLabel}
                        className="group/link inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-primary"
                    >
                        {linkLabel}
                        <ChevronRight className="size-3.5 transition-transform duration-300 group-hover/link:translate-x-[3px]" />
                    </Link>
                ) : null}
                {action}
            </CardHeader>
            <CardContent className="px-[22px] pt-[18px] pb-[22px]">{children}</CardContent>
        </Card>
    );
}

/** Big number tile. `tone: "ink"` is the dark tile; the others are soft colours. */
function KpiTile({ label, value, foot, icon: Icon, tone = "lavender", chip, href }) {
    const dark = tone === "ink";
    const subtle = dark ? "text-white/70" : "text-[#3d3d3d]";
    const tile = (
        <article
            className={`flex h-full min-h-44 flex-col rounded-2xl p-5 ${dark ? "bg-[#101010] text-white" : `${tones[tone]} text-[#101010]`}`}
        >
            <div className="flex items-center justify-between gap-2">
                <span
                    className={`flex size-[38px] items-center justify-center rounded-xl ${dark ? "bg-white/12" : "bg-white/65"}`}
                >
                    <Icon className="size-[18px]" strokeWidth={1.7} />
                </span>
                {chip ? (
                    <span
                        className={`inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-semibold ${dark ? "bg-white text-[#101010]" : "bg-white/70"}`}
                    >
                        {chip}
                    </span>
                ) : null}
            </div>
            <p className={`mt-[18px] text-sm font-medium ${subtle}`}>{label}</p>
            <p className="font-admin-heading mt-0.5 text-[28px] leading-[1.15] font-semibold tracking-tight break-words tabular-nums 2xl:text-[32px]">
                {value}
            </p>
            <p className={`mt-auto pt-2.5 text-xs ${subtle}`}>{foot}</p>
        </article>
    );

    return href ? (
        <Link to={href} title={`Open ${label}`} className="block transition-transform duration-300 hover:-translate-y-0.5">
            {tile}
        </Link>
    ) : (
        tile
    );
}

/** One line of a list: icon tile, title with a short note, and the number that matters on the right. */
function QueueRow({ href, icon: Icon, tone = "grey", title, sub, count, hot = false }) {
    const row = (
        <>
            <span
                className={`flex size-[38px] items-center justify-center rounded-[10px] text-[#101010] ${tones[tone]}`}
            >
                <Icon className="size-[18px]" strokeWidth={1.7} />
            </span>
            <div className="min-w-0">
                <strong className="block truncate text-sm font-semibold transition-colors duration-300 group-hover/row:text-primary">
                    {title}
                </strong>
                <span className="block truncate text-xs text-muted-foreground">{sub}</span>
            </div>
            <b
                className={`font-admin-heading min-w-[34px] rounded-full px-2.5 py-[3px] text-center text-sm font-semibold tabular-nums ${hot ? "bg-destructive text-white" : "bg-muted"}`}
            >
                {count}
            </b>
        </>
    );
    const className =
        "group/row grid grid-cols-[38px_minmax(0,1fr)_auto] items-center gap-3 border-t py-3 first:border-t-0 first:pt-0 last:pb-0";

    return href ? (
        <Link to={href} title={`Open ${title}`} className={className}>
            {row}
        </Link>
    ) : (
        <div className={className}>{row}</div>
    );
}

/** Label on the left, its total on the right, above a bar. */
function MeterRow({ label, value }) {
    return (
        <div className="flex justify-between gap-3 text-xs text-muted-foreground">
            <span>{label}</span>
            <b className="font-semibold text-foreground tabular-nums">{value}</b>
        </div>
    );
}

/** Bar split into coloured parts. `max` lets two bars share one scale. */
function StackedBar({ parts, max }) {
    const total = max || parts.reduce((sum, part) => sum + part.value, 0) || 1;

    return (
        <div className="flex h-3.5 overflow-hidden rounded-full bg-muted">
            {parts.map((part) => (
                <i
                    key={part.label}
                    className="h-full"
                    style={{ width: `${(part.value / total) * 100}%`, backgroundColor: part.color }}
                />
            ))}
        </div>
    );
}

function BarLegend({ parts }) {
    return (
        <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-xs text-muted-foreground">
            {parts.map((part) => (
                <span key={part.label} className="inline-flex items-center gap-1.5">
                    <i className="size-2.5 rounded-[3px]" style={{ backgroundColor: part.color }} />
                    {part.label} <b className="font-semibold text-foreground">{part.display}</b>
                </span>
            ))}
        </div>
    );
}

/** Short plain-language conclusion under the numbers. */
function Notice({ tone = "info", children }) {
    const bad = tone === "bad";
    const Icon = bad ? CircleAlert : ShieldCheck;

    return (
        <div
            className={`flex gap-2.5 rounded-[10px] px-3.5 py-3 text-[13px] text-foreground/80 ${bad ? "bg-destructive/10" : "bg-primary/10"}`}
        >
            <Icon className={`mt-px size-[18px] shrink-0 ${bad ? "text-destructive" : "text-primary"}`} strokeWidth={1.7} />
            <span>{children}</span>
        </div>
    );
}

/** Dark bubble above the bar under the pointer: the amount first, then which day and how many orders. */
function ChartTooltip({ active, payload, currency }) {
    const point = active ? payload?.[0]?.payload : null;

    if (!point) return null;

    return (
        <div className="min-w-[150px] rounded-xl bg-[#101010] px-3 py-2.5 text-xs leading-[1.45] text-white shadow-lg">
            <strong className="font-admin-heading block text-sm font-semibold">
                {money(point.value, currency)}
            </strong>
            <span className="text-white/65">
                {point.full_label || point.label} · {number(point.orders)}{" "}
                {point.orders === 1 ? "order" : "orders"}
            </span>
        </div>
    );
}

const chartViews = {
    daily: { tab: "30 days", unit: "days", average: "Daily average", best: "Best day", current: "Today so far" },
    monthly: { tab: "6 months", unit: "months", average: "Monthly average", best: "Best month", current: "This month so far" },
};

/** Order value as one bar per day (or month). The last bar is still filling up, so it is drawn lighter. */
function OrderChart({ daily = [], monthly = [], currency }) {
    const available = Object.keys(chartViews).filter((key) => (key === "daily" ? daily : monthly).length);
    const [view, setView] = useState(available[0]);
    const [hovered, setHovered] = useState(null);
    const labels = chartViews[view];
    const data = view === "daily" ? daily : monthly;
    const lastIndex = data.length - 1;
    const totalValue = data.reduce((sum, point) => sum + Number(point.value || 0), 0);
    const totalOrders = data.reduce((sum, point) => sum + Number(point.orders || 0), 0);
    const best = data.reduce(
        (top, point) => (Number(point.value || 0) > Number(top?.value || 0) ? point : top),
        null
    );
    const facts = [
        { label: `Last ${data.length} ${labels.unit}`, value: money(totalValue, currency, true) },
        { label: labels.average, value: money(totalValue / (data.length || 1), currency, true) },
        { label: "Orders", value: number(totalOrders) },
        { label: labels.best, value: best?.label || "—" },
    ];

    return (
        <SectionCard
            title="Order sales"
            description={`Gross value of orders placed per ${view === "daily" ? "day" : "month"}`}
            action={
                available.length > 1 ? (
                    <div className="inline-flex shrink-0 rounded-full bg-muted p-1">
                        {available.map((key) => (
                            <button
                                key={key}
                                type="button"
                                title={`Show the last ${chartViews[key].tab}`}
                                aria-pressed={view === key}
                                onClick={() => setView(key)}
                                className={`h-8 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-300 ${view === key ? "bg-card text-foreground shadow-[0_1px_3px_rgb(16_16_16/0.1)]" : "text-muted-foreground hover:text-foreground"}`}
                            >
                                {chartViews[key].tab}
                            </button>
                        ))}
                    </div>
                ) : null
            }
        >
            <div className="mb-2 flex flex-wrap items-end gap-x-6 gap-y-3">
                {facts.map((fact) => (
                    <div key={fact.label}>
                        <span className="block text-xs text-muted-foreground">{fact.label}</span>
                        <strong className="font-admin-heading text-xl leading-[1.3] font-semibold tabular-nums">
                            {fact.value}
                        </strong>
                    </div>
                ))}
                <div className="ml-auto flex gap-3.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                        <i className="size-2.5 rounded-[3px] bg-primary" /> Orders
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <i className="size-2.5 rounded-[3px] bg-primary/20" /> {labels.current}
                    </span>
                </div>
            </div>
            <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={data}
                        margin={{ top: 12, right: 4, left: 0, bottom: 0 }}
                        onMouseMove={(state) =>
                            setHovered(state?.isTooltipActive ? Number(state.activeTooltipIndex) : null)
                        }
                        onMouseLeave={() => setHovered(null)}
                    >
                        <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.07} />
                        <XAxis
                            dataKey="label"
                            tickLine={false}
                            axisLine={false}
                            fontSize={11}
                            tickMargin={8}
                            interval={view === "daily" ? 2 : 0}
                            tick={{ fill: "var(--muted-foreground)" }}
                        />
                        <YAxis
                            tickLine={false}
                            axisLine={false}
                            fontSize={11}
                            width={56}
                            tickCount={5}
                            tick={{ fill: "var(--muted-foreground)" }}
                            tickFormatter={(value) => money(value, currency, true)}
                        />
                        <Tooltip
                            cursor={false}
                            offset={14}
                            isAnimationActive={false}
                            content={<ChartTooltip currency={currency} />}
                        />
                        <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={view === "daily" ? 22 : 44}>
                            {data.map((point, index) => (
                                <Cell
                                    key={point.period || point.label}
                                    fill="var(--primary)"
                                    fillOpacity={index === lastIndex ? 0.2 : 1}
                                    opacity={hovered === null || hovered === index ? 1 : 0.35}
                                    className="transition-opacity duration-300"
                                />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </SectionCard>
    );
}

function NeedsAttention({ sales, finance, enquiries, orders, currency }) {
    const overdueInvoices = Number(sales?.invoices?.overdue || 0);
    const overduePayments = finance?.attention?.overdue_supplier_payments;
    const rows = [
        sales?.invoices && {
            href: "/admin/invoices?status=overdue",
            icon: ReceiptText,
            tone: "pink",
            title: "Overdue invoices",
            sub: `${money(sales.invoices.receivable, currency, true)} still to collect`,
            count: number(overdueInvoices),
            hot: overdueInvoices > 0,
        },
        overduePayments && {
            href: "/admin/expenses?payment_status=overdue",
            icon: WalletCards,
            tone: "cream",
            title: "Overdue supplier payments",
            sub: "Supplier bills past their due date",
            count: number(overduePayments.count),
            hot: Number(overduePayments.count || 0) > 0,
        },
        enquiries && {
            href: "/admin/inbox?source=enquiries",
            icon: Mail,
            tone: "lavender",
            title: "Unread enquiries",
            sub: "Messages waiting for a reply",
            count: number(enquiries.unread),
        },
        orders && {
            href: "/admin/ecommerce/orders",
            icon: CalendarCheck,
            tone: "green",
            title: "Open orders",
            sub: `${number(orders.this_month)} placed this month`,
            count: number(orders.open),
        },
    ].filter(Boolean);

    if (!rows.length) return null;

    return (
        <SectionCard title="Needs attention" description="Work waiting for your team">
            <nav aria-label="Work queue">
                {rows.map((row) => (
                    <QueueRow key={row.title} {...row} />
                ))}
            </nav>
        </SectionCard>
    );
}

function RecentOrders({ orders = [] }) {
    return (
        <SectionCard
            title="Recent orders"
            description="Latest orders from your store"
            href="/admin/ecommerce/orders"
            linkLabel="All orders"
        >
            {orders.length ? (
                <div>
                    {orders.slice(0, 5).map((order) => (
                        <Link
                            key={order.id}
                            to={`/admin/ecommerce/orders/${order.id}`}
                            title={`Open order ${order.order_number || order.id}`}
                            className="group/row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t py-3 first:border-t-0 first:pt-0 last:pb-0"
                        >
                            <div className="min-w-0">
                                <strong className="block truncate text-sm font-semibold transition-colors duration-300 group-hover/row:text-primary">
                                    {order.order_number || `#${order.id}`}
                                </strong>
                                <span className="block truncate text-xs text-muted-foreground">
                                    {order.customer} ·{" "}
                                    {order.placed_at || "Date not set"}
                                </span>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    <StatusBadge status={order.order_status} />
                                    <StatusBadge status={order.payment_status} />
                                </div>
                            </div>
                            <div className="text-right tabular-nums">
                                <b className="block text-sm font-semibold">
                                    {money(order.grand_total ?? order.total, order.currency)}
                                </b>
                                <span
                                    className={`text-xs ${order.due_amount > 0 ? "text-destructive" : "text-muted-foreground"}`}
                                >
                                    Due {money(order.due_amount, order.currency)}
                                </span>
                            </div>
                        </Link>
                    ))}
                </div>
            ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">
                    No orders have been placed yet.
                </p>
            )}
        </SectionCard>
    );
}

function OrderOperations({ orders }) {
    const parts = Object.entries(orders.status_counts || {})
        .filter(([, count]) => Number(count) > 0)
        .sort(([, a], [, b]) => b - a)
        .map(([status, count], index) => ({
            label: titleCase(status),
            value: Number(count),
            display: number(count),
            color: seriesColors[index % seriesColors.length],
        }));
    const total = parts.reduce((sum, part) => sum + part.value, 0);

    return (
        <SectionCard
            title="Order operations"
            description="Current workload by status"
            href="/admin/ecommerce/orders"
        >
            {parts.length ? (
                <div className="flex flex-col gap-2.5">
                    <MeterRow label="All orders" value={number(total)} />
                    <StackedBar parts={parts} />
                    <BarLegend parts={parts} />
                    <Notice>
                        {number(orders.open)} still open, {number(orders.this_month)} placed this
                        month.
                    </Notice>
                </div>
            ) : (
                <p className="py-10 text-center text-sm text-muted-foreground">No records yet.</p>
            )}
        </SectionCard>
    );
}

function MoneyPosition({ finance, currency }) {
    const summary = finance.summary || {};
    const operations = finance.operations || {};
    const receivables = Number(summary.receivables?.amount || 0);
    const payables = Number(summary.payables?.amount || 0);
    const max = Math.max(receivables, payables) || 1;
    const covered = receivables >= payables;
    const difference = money(Math.abs(receivables - payables), currency, true);
    const receivablePart = [
        { label: "Receivables", value: receivables, display: money(receivables, currency, true), color: "var(--primary)" },
    ];
    const payablePart = [
        { label: "Payables", value: payables, display: money(payables, currency, true), color: "#f43f5e" },
    ];
    const monthFigures = [
        { label: "Income", value: money(summary.income?.amount, currency, true), href: "/admin/transactions" },
        { label: "Expenses", value: money(operations.expenses?.amount, currency, true), href: "/admin/expenses" },
        { label: "Net profit", value: money(summary.profit?.amount, currency, true), href: "/admin/profit-loss-report" },
    ];

    return (
        <SectionCard
            title="Money position"
            description="What you are owed against what you owe"
            href="/admin/accounts-dashboard"
            linkLabel="Finance"
        >
            <div className="flex flex-col gap-2.5">
                <MeterRow label="To collect" value={money(receivables, currency)} />
                <StackedBar parts={receivablePart} max={max} />
                <MeterRow label="To pay" value={money(payables, currency)} />
                <StackedBar parts={payablePart} max={max} />
                <BarLegend parts={[...receivablePart, ...payablePart]} />
                <Notice tone={covered ? "info" : "bad"}>
                    {covered
                        ? `Covered. Receivables are ${difference} above payables.`
                        : `Payables are ${difference} above receivables. Collect overdue invoices first.`}
                </Notice>
                <div className="grid grid-cols-3 gap-2 rounded-[10px] bg-muted p-3">
                    {monthFigures.map((figure) => (
                        <Link key={figure.label} to={figure.href} title={`Open ${figure.label}`} className="min-w-0">
                            <span className="block truncate text-[11px] text-muted-foreground">
                                {figure.label} · month
                            </span>
                            <strong className="font-admin-heading block truncate text-[15px] font-semibold tabular-nums">
                                {figure.value}
                            </strong>
                        </Link>
                    ))}
                </div>
            </div>
        </SectionCard>
    );
}

function SalesDocuments({ sales, currency }) {
    const documents = [
        { key: "proposals", title: "Proposals", icon: FileText, tone: "lavender", href: "/admin/proposals" },
        { key: "quotations", title: "Quotations", icon: FileCheck2, tone: "cream", href: "/admin/quotations" },
        { key: "invoices", title: "Invoices", icon: ReceiptText, tone: "green", href: "/admin/invoices" },
    ].filter((document) => sales?.[document.key]);

    if (!documents.length) return null;

    return (
        <SectionCard title="Sales documents" description="Current document pipeline">
            {documents.map(({ key, ...document }) => (
                <QueueRow
                    key={key}
                    {...document}
                    sub={`${number(sales[key].this_month)} this month · ${money(sales[key].value, currency, true)}`}
                    count={number(sales[key].total)}
                />
            ))}
        </SectionCard>
    );
}

function AccountsActivity({ finance, currency }) {
    const operations = finance.operations || {};
    const rows = [
        {
            href: "/admin/refunds",
            icon: Undo2,
            tone: "pink",
            title: "Refunds",
            sub: `${number(operations.refunds?.count)} completed`,
            count: money(operations.refunds?.amount, currency, true),
        },
        {
            href: "/admin/transactions",
            icon: ArrowLeftRight,
            tone: "lavender",
            title: "Transactions",
            sub: "Completed this month",
            count: number(operations.transactions?.count),
        },
        {
            href: "/admin/suppliers",
            icon: Truck,
            tone: "green",
            title: "Suppliers",
            sub: `${number(operations.suppliers?.total)} in total`,
            count: `${number(operations.suppliers?.active)} active`,
        },
    ];

    return (
        <SectionCard
            title="Accounts activity"
            description="Refunds, transactions and suppliers"
            href="/admin/accounts-dashboard"
            linkLabel="Finance"
        >
            {rows.map((row) => (
                <QueueRow key={row.title} {...row} />
            ))}
        </SectionCard>
    );
}

function LiveOperations({ items = [] }) {
    if (!items.length) return null;

    return (
        <SectionCard title="Live operations" description="Workload from enabled business services">
            {items.map((item) => (
                <QueueRow
                    key={item.key}
                    href={item.route}
                    icon={Activity}
                    title={item.label}
                    sub={
                        <>
                            {item.primary?.label}
                            {(item.metrics || []).map((metric) => (
                                <span key={metric.label}>
                                    {" · "}
                                    {metric.label}{" "}
                                    <b className={`font-semibold ${metric.attention ? "text-destructive" : "text-foreground"}`}>
                                        {number(metric.value)}
                                    </b>
                                </span>
                            ))}
                        </>
                    }
                    count={number(item.primary?.value)}
                />
            ))}
        </SectionCard>
    );
}

export default function DashboardOverview({ dashboard }) {
    const sections = dashboard?.sections || {};
    const {
        customers,
        orders,
        order_trend: orderTrend,
        order_daily: orderDaily,
        recent_orders: recentOrders,
        sales,
        finance,
        enquiries,
        operational_modules: operationalModules,
    } = sections;
    const currency = dashboard?.currency || finance?.currency || "USD";
    const incomeChange = Number(finance?.summary?.income?.change ?? 0);
    const TrendIcon = incomeChange < 0 ? TrendingDown : TrendingUp;
    const overdueInvoices = Number(sales?.invoices?.overdue || 0);
    const kpis = [
        finance && {
            label: "Income this month",
            value: money(finance.summary?.income?.amount, currency),
            foot: "Compared with the previous month",
            icon: CircleDollarSign,
            tone: "lavender",
            chip: (
                <>
                    <TrendIcon className="size-3" strokeWidth={2.4} />
                    {incomeChange > 0 ? "+" : ""}
                    {incomeChange}%
                </>
            ),
            href: "/admin/accounts-dashboard",
        },
        orders && {
            label: "Orders this month",
            value: number(orders.this_month),
            foot: `${number(orders.open)} currently open`,
            icon: CalendarCheck,
            tone: "green",
            chip: `${number(orders.open)} open`,
            href: "/admin/ecommerce/orders",
        },
        customers && {
            label: "Total customers",
            value: number(customers.total),
            foot: `${number(customers.new_this_month)} joined this month`,
            icon: Users,
            tone: "cream",
            chip: `${number(customers.new_this_month)} new`,
            href: "/admin/customers",
        },
        sales?.invoices && {
            label: "Receivables",
            value: money(sales.invoices.receivable, currency),
            foot: overdueInvoices > 0 ? "Some invoices are past their due date" : "No overdue invoices",
            icon: overdueInvoices > 0 ? CircleAlert : WalletCards,
            tone: overdueInvoices > 0 ? "pink" : "ink",
            chip: overdueInvoices > 0 ? `${number(overdueInvoices)} overdue` : "On track",
            href: "/admin/invoices",
        },
    ].filter(Boolean);

    if (Object.keys(sections).length === 0) {
        return (
            <Card className="border-dashed py-12 shadow-none">
                <CardContent className="flex flex-col items-center px-6 text-center">
                    <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
                        <LayoutDashboard className="size-6 text-muted-foreground" />
                    </div>
                    <h2 className="text-base font-semibold">Your dashboard is ready</h2>
                    <p className="mt-1 max-w-md text-sm text-muted-foreground">
                        Dashboard insights will appear here when you have access to related records.
                    </p>
                </CardContent>
            </Card>
        );
    }

    const attention =
        sales?.invoices || finance?.attention?.overdue_supplier_payments || enquiries || orders ? (
            <NeedsAttention
                sales={sales}
                finance={finance}
                enquiries={enquiries}
                orders={orders}
                currency={currency}
            />
        ) : null;
    const hasChart = Boolean(orderDaily?.length || orderTrend?.length);
    // Cards share the row equally and wrap by themselves, whichever sections this user may see.
    // Cards in one row stretch to the tallest, so their bottom edges line up.
    const autoGrid = "grid gap-5 lg:grid-cols-[repeat(auto-fit,minmax(340px,1fr))]";

    return (
        <div className="flex flex-col gap-5">
            {kpis.length ? (
                <section aria-label="Key numbers" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                    {kpis.map((kpi) => (
                        <KpiTile key={kpi.label} {...kpi} />
                    ))}
                </section>
            ) : null}
            {hasChart || attention ? (
                <div
                    className={`grid gap-5 ${hasChart && attention ? "xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]" : ""}`}
                >
                    {hasChart ? (
                        <OrderChart daily={orderDaily} monthly={orderTrend} currency={currency} />
                    ) : null}
                    {attention}
                </div>
            ) : null}
            {recentOrders || orders || finance ? (
                <div className={autoGrid}>
                    {recentOrders ? <RecentOrders orders={recentOrders} /> : null}
                    {orders ? <OrderOperations orders={orders} /> : null}
                    {finance ? <MoneyPosition finance={finance} currency={currency} /> : null}
                </div>
            ) : null}
            {sales || finance || operationalModules?.length ? (
                <div className={autoGrid}>
                    <SalesDocuments sales={sales} currency={currency} />
                    {finance ? <AccountsActivity finance={finance} currency={currency} /> : null}
                    <LiveOperations items={operationalModules} />
                </div>
            ) : null}
        </div>
    );
}
