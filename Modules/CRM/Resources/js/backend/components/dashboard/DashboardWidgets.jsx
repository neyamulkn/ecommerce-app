import { Link } from "react-router-dom";
import { ArrowRight, CalendarClock, Trophy } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";

import { Card, CardContent } from "@backend/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@backend/components/ui/chart";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import useCan from "@backend/hooks/useCan";
import FollowUpContactCard from "../common/FollowUpContactCard";

export function MetricCard({ label, value, icon: Icon, href, tone, muted }) {
    const card = (
        <Card className={`h-full rounded-lg border transition hover:-translate-y-0.5 hover:shadow-sm ${tone}`}>
            <CardContent className="flex h-full items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                    <div className="text-sm font-medium opacity-80">{label}</div>
                    <div className="mt-2 text-2xl font-semibold text-foreground">{value}</div>
                    {href ? (
                        <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium opacity-80">
                            View details
                            <ArrowRight className="size-3.5" />
                        </div>
                    ) : null}
                </div>
                <div className={`rounded-lg bg-white/70 p-2 ${muted ? "opacity-50" : ""}`}>
                    <Icon className="size-7" />
                </div>
            </CardContent>
        </Card>
    );

    if (!href) {
        return card;
    }

    return (
        <Link to={href} title={`View ${label}`} className="block h-full">
            {card}
        </Link>
    );
}

export function Section({ title, icon: Icon, children }) {
    return (
        <div className="space-y-3">
            <div className="flex items-center gap-2">
                <Icon className="size-5 text-sky-600" />
                <h2 className="text-lg font-semibold text-foreground">{title}</h2>
            </div>
            {children}
        </div>
    );
}

export function AnalyticsTable({ title, rows, columns }) {
    return (
        <Card className="rounded-lg">
            <CardContent className="p-0">
                <div className="border-b px-4 py-3 text-sm font-semibold text-foreground">{title}</div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-sm">
                        <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                            <tr>{columns.map((column) => <th key={column} className="px-4 py-3">{label(column)}</th>)}</tr>
                        </thead>
                        <tbody>
                            {rows.length === 0 ? (
                                <tr><td className="px-4 py-6 text-muted-foreground" colSpan={columns.length}>No data yet.</td></tr>
                            ) : rows.map((row, index) => (
                                <tr key={row.id || row.source || row.label || index} className="border-t">
                                    {columns.map((column) => <td key={column} className="px-4 py-3">{formatValue(row?.[column], column)}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </CardContent>
        </Card>
    );
}

export function MiniDashboard({ title, description, data = {}, items }) {
    return (
        <Card className="rounded-lg">
            <CardContent className="p-4">
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
                {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
                <div className="mt-4 grid grid-cols-2 gap-3">
                    {items.map(([key, itemLabel]) => (
                        <div key={key} className="rounded-md border bg-slate-50 p-3">
                            <div className="text-xs text-muted-foreground">{itemLabel}</div>
                            <div className="mt-1 text-xl font-semibold">{formatValue(data?.[key], key)}</div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}

export function StatusDonutDashboard({ title, data = {}, items, centerLabel = "Total" }) {
    const chartRows = items.map(([key, itemLabel, color, includeInChart = true], index) => ({
        key,
        label: itemLabel,
        value: Number(data?.[key]) || 0,
        fill: color || dashboardColors[index % dashboardColors.length],
        includeInChart,
    }));
    const chartableRows = chartRows.filter((item) => item.includeInChart);
    const chartTotal = chartableRows.reduce((sum, item) => sum + item.value, 0);
    const chartData = chartableRows.some((item) => item.value > 0)
        ? chartableRows.filter((item) => item.value > 0)
        : [{ key: "empty", label: "No data", value: 1, fill: "#e2e8f0" }];
    const chartConfig = chartRows.reduce((config, item) => ({
        ...config,
        [item.key]: {
            label: item.label,
            color: item.fill,
        },
    }), {});

    return (
        <Card className="rounded-lg">
            <CardContent className="p-4">
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-[150px_minmax(0,1fr)] xl:grid-cols-1 2xl:grid-cols-[150px_minmax(0,1fr)]">
                    <div className="flex items-center justify-center p-3">
                        <ChartContainer config={chartConfig} className="aspect-square h-36 w-full max-w-40">
                            <PieChart>
                                <ChartTooltip cursor={false} content={<ChartTooltipContent nameKey="label" hideLabel />} />
                                <Pie data={chartData} dataKey="value" nameKey="label" innerRadius={42} outerRadius={62} paddingAngle={2} strokeWidth={0}>
                                    {chartData.map((item) => <Cell key={item.key} fill={item.fill} />)}
                                </Pie>
                                <text x="50%" y="47%" textAnchor="middle" dominantBaseline="middle" className="fill-slate-950 text-lg font-semibold">
                                    {chartTotal}
                                </text>
                                <text x="50%" y="58%" textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-[10px]">
                                    {centerLabel}
                                </text>
                            </PieChart>
                        </ChartContainer>
                    </div>
                    <div className="grid content-center gap-2">
                        {chartRows.map((item) => (
                            <div key={item.key} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
                                <div className="flex min-w-0 items-center gap-2">
                                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.fill }} />
                                    <span className="truncate text-xs text-muted-foreground">{item.label}</span>
                                </div>
                                <span className="shrink-0 text-sm font-semibold text-foreground">{formatValue(data?.[item.key], item.key)}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

export function PipelineOverviewChart({ stages = [] }) {
    const chartRows = stages.map((stage, index) => ({
        ...stage,
        fill: stage.color || pipelineColors[index % pipelineColors.length],
        lead_count: Number(stage.lead_count) || 0,
        conversion_rate: Number(stage.conversion_rate) || 0,
    }));
    const totalLeads = chartRows.reduce((sum, stage) => sum + stage.lead_count, 0);
    const activeStages = chartRows.filter((stage) => stage.lead_count > 0);
    const chartData = activeStages.length > 0 ? activeStages : [{ label: "No leads", lead_count: 1, fill: "#e2e8f0", conversion_rate: 0 }];
    const chartConfig = chartRows.reduce((config, stage) => ({
        ...config,
        [stage.stage]: {
            label: stage.label,
            color: stage.fill,
        },
    }), {});

    return (
        <Card className="rounded-lg">
            <CardContent className="p-0">
                <div className="border-b px-4 py-3">
                    <h2 className="text-sm font-semibold text-foreground">Lead Status Overview</h2>
                </div>
                <div className="grid gap-4 p-4 lg:grid-cols-[minmax(220px,0.95fr)_minmax(0,1.05fr)]">
                    <div className="flex min-w-0 flex-col items-center justify-center p-2">
                        <ChartContainer config={chartConfig} className="aspect-square h-56 w-full max-w-64 sm:h-60 lg:h-64">
                            <PieChart>
                                <ChartTooltip cursor={false} content={<ChartTooltipContent nameKey="label" hideLabel />} />
                                <Pie
                                    data={chartData}
                                    dataKey="lead_count"
                                    nameKey="label"
                                    innerRadius="58%"
                                    outerRadius="82%"
                                    paddingAngle={2}
                                    strokeWidth={0}
                                >
                                    {chartData.map((stage) => (
                                        <Cell key={stage.stage || stage.label} fill={stage.fill} />
                                    ))}
                                </Pie>
                                <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle" className="fill-slate-950 text-2xl font-semibold">
                                    {totalLeads}
                                </text>
                                <text x="50%" y="56%" textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-sm">
                                    Leads
                                </text>
                            </PieChart>
                        </ChartContainer>
                    </div>
                    <div className="flex min-w-0 items-center">
                        <div className="w-full space-y-3">
                            {chartRows.length === 0 ? (
                                <div className="py-4 text-sm text-muted-foreground">No pipeline stages yet.</div>
                            ) : chartRows.map((stage) => (
                                <div key={stage.stage} className="flex items-center justify-between gap-4">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: stage.fill }} />
                                        <span className="truncate text-sm text-foreground">{stage.label}</span>
                                    </div>
                                    <span className="shrink-0 text-sm font-semibold tabular-nums" style={{ color: stage.fill }}>
                                        {stage.lead_count}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}

export function LeadSourcePerformanceChart({ rows = [], showRevenue = false }) {
    const chartRows = rows.slice(0, 7).map((row) => ({
        source: titleLabel(row.source || "Unknown"),
        lead_count: Number(row.lead_count) || 0,
        conversion_rate: Number(row.conversion_rate) || 0,
        revenue_generated: Number(row.revenue_generated) || 0,
    }));
    const chartConfig = {
        lead_count: {
            label: "Leads",
            color: "#0ea5e9",
        },
        conversion_rate: {
            label: "Conversion %",
            color: "#14b8a6",
        },
    };

    return (
        <Card className="rounded-lg">
            <CardContent className="p-0">
                <div className="border-b px-4 py-3">
                    <h2 className="text-sm font-semibold text-foreground">Lead Source Analytics</h2>
                </div>
                {chartRows.length === 0 ? (
                    <div className="px-4 py-6 text-sm text-muted-foreground">No lead source data yet.</div>
                ) : (
                    <div className="p-4">
                        <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
                            <BarChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                                <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.08} />
                                <XAxis dataKey="source" tickLine={false} axisLine={false} tickMargin={8} tick={{ fontSize: 11 }} />
                                <YAxis yAxisId="leads" allowDecimals={false} tickLine={false} axisLine={false} tickMargin={6} width={34} tick={{ fontSize: 11 }} />
                                <YAxis yAxisId="conversion" orientation="right" domain={[0, 100]} tickFormatter={(value) => `${value}%`} tickLine={false} axisLine={false} width={42} tick={{ fontSize: 11 }} />
                                <ChartTooltip cursor={{ fill: "currentColor", opacity: 0.04 }} content={<ChartTooltipContent indicator="dot" />} />
                                <Bar yAxisId="leads" dataKey="lead_count" fill="#0ea5e9" radius={[4, 4, 0, 0]} maxBarSize={28} />
                                <Bar yAxisId="conversion" dataKey="conversion_rate" fill="#14b8a6" radius={[4, 4, 0, 0]} maxBarSize={28} />
                            </BarChart>
                        </ChartContainer>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
                            <span><span className="mr-1.5 inline-block size-2 rounded-full bg-sky-500" />Leads (left axis)</span>
                            <span><span className="mr-1.5 inline-block size-2 rounded-full bg-teal-500" />Conversion % (right axis)</span>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-3">
                            {chartRows.slice(0, 6).map((row) => (
                                <div key={row.source} className="rounded-md border bg-slate-50 px-3 py-2 text-xs text-muted-foreground">
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="truncate font-medium text-foreground">{row.source}</span>
                                        <span>{row.conversion_rate}%</span>
                                    </div>
                                    {showRevenue ? <div className="mt-1">Est. won value {formatValue(row.revenue_generated, "revenue_generated")}</div> : null}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export function Leaderboard({ rows }) {
    return (
        <Card className="rounded-lg">
            <CardContent className="p-4">
                <div className="flex items-center gap-2">
                    <Trophy className="size-5 text-amber-500" />
                    <h2 className="text-base font-semibold text-foreground">Staff Performance</h2>
                </div>
                <div className="mt-4 space-y-3">
                    {rows.length === 0 ? <div className="text-sm text-muted-foreground">No staff performance yet.</div> : rows.map((row, index) => (
                        <div key={row.id || index} className="rounded-md border p-3">
                            <div className="flex items-center justify-between gap-3">
                                <div className="font-medium">{index + 1}. {row.name}</div>
                                <div className="text-sm text-muted-foreground">{row.conversion_count} conversions</div>
                            </div>
                            <div className="mt-2 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
                                <span>Leads {row.leads_handled}</span>
                                <span>Follow-ups {row.follow_up_completion_rate}%</span>
                                <span>Tasks {row.task_completion_rate}%</span>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}

export function Timeline({ rows }) {
    return (
        <Card className="rounded-lg">
            <CardContent className="p-4">
                <h2 className="text-base font-semibold text-foreground">Recent Activities Timeline</h2>
                <div className="mt-4 space-y-3">
                    {rows.length === 0 ? <div className="text-sm text-muted-foreground">No recent activity.</div> : rows.map((row, index) => (
                        <div key={`${row.action}-${row.id}-${index}`} className="flex gap-3">
                            <div className="mt-1 size-2 rounded-full bg-sky-500" />
                            <div>
                                <div className="text-sm font-medium">{row.action}</div>
                                <div className="text-xs text-muted-foreground">{row.label} - {formatDateTime(row.at)}</div>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    );
}

export function CalendarWidget({ data }) {
    const can = useCan();
    const rows = [...(data.follow_ups || []), ...(data.meetings || [])]
        .sort((first, second) => new Date(first.follow_up_at || first.start_at) - new Date(second.follow_up_at || second.start_at))
        .slice(0, 6);

    return (
        <Card className="rounded-lg">
            <CardContent className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                    <CalendarClock className="size-5 text-sky-600" />
                    <h2 className="text-base font-semibold text-foreground">Upcoming Activities</h2>
                    </div>
                    {can("crm-calendar") ? <Link to="/admin/crm/calendar" title="View all activities in CRM calendar" className="text-xs font-medium text-sky-700 hover:underline">View Calendar</Link> : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Next 6 scheduled items from today. Follow-ups cover the next 14 days.</p>
                <div className="mt-4 max-h-[520px] space-y-3 overflow-y-auto">
                    {rows.length === 0 ? <p className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">No upcoming activities found.</p> : rows.map((row) => {
                        const related = row.related || {};
                        const href = related.entity === "lead" && can("crm-leads") ? `/admin/crm/leads/${related.id}`
                            : related.entity === "customer" && can("crm-customers") ? `/admin/crm/customers/${related.id}` : null;

                        return (
                            <div key={`follow-up-${row.id}`} className="space-y-2 rounded-lg border common-border-color p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                    <span className="font-medium text-foreground">{titleLabel(row.follow_up_type)}</span>
                                    <span className="text-muted-foreground">{formatDateTime(row.follow_up_at || row.start_at)}</span>
                                </div>
                                <FollowUpContactCard followUp={row} horizontal compact showPurpose showAssignee />
                                {href ? <Link to={href} title={`View linked ${related.entity}`} className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline">{related.entity === "lead" ? "View Lead" : "View Customer"}<ArrowRight className="size-3" /></Link> : null}
                            </div>
                        );
                    })}
                </div>
            </CardContent>
        </Card>
    );
}

const pipelineColors = ["#0ea5e9", "#14b8a6", "#f59e0b", "#8b5cf6", "#ef4444", "#22c55e", "#64748b"];
const dashboardColors = ["#0ea5e9", "#f59e0b", "#14b8a6", "#ef4444", "#8b5cf6", "#64748b"];

export function formatValue(value, key) {
    if (value === null || value === undefined || value === "") return key?.includes("rate") || key?.includes("progress") ? "0%" : 0;
    if (key?.includes("rate") || key?.includes("progress")) return `${value}%`;
    if (key?.includes("revenue") || key?.includes("value") || key?.includes("payments") || key?.includes("invoices")) return Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
    return value;
}

function label(value) {
    const names = { today_revenue: "Received Today", monthly_revenue: "Received This Month", pending_payments: "Outstanding Order Payments", value: "Order Value" };
    if (names[value]) return names[value];
    return String(value || "").replace(/_/g, " ");
}

function titleLabel(value) {
    return label(value).replace(/\b\w/g, (letter) => letter.toUpperCase());
}
