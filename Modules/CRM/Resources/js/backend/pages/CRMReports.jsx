import { useEffect, useMemo, useState } from "react";
import { formatDateTime, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { useNavigate } from "react-router-dom";
import {
    BadgeCheck,
    Download,
    FilterX,
    Gauge,
    Loader2,
    Maximize2,
    TrendingDown,
    TrendingUp,
    UserRoundCheck,
    UsersRound,
    Wallet,
    XCircle,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@backend/components/ui/chart";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";
import { PipelineOverviewChart, LeadSourcePerformanceChart } from "../components/dashboard/DashboardWidgets";
import FollowUpOverviewChart from "../components/dashboard/FollowUpOverviewChart";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import { crmService } from "../services/crmService";
import { formatMoney } from "../utils/crmFormatters";

function labelize(value) {
    return String(value || "-").replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const priorityColors = { low: "#64748b", medium: "#0ea5e9", high: "#f59e0b", urgent: "#ef4444" };
const donutColors = ["#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#64748b", "#14b8a6", "#6366f1"];

export default function CRMReports() {
    const can = useCan();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [retryKey, setRetryKey] = useState(0);
    const [reports, setReports] = useState({});
    const [filters, setFilters] = useState({
        date_range: "",
        from_date: "",
        to_date: "",
        source: "",
        status: "",
        priority: "",
        assigned_to: "",
    });

    const summary = reports.summary || {};
    const reportFilters = reports.filters || {};
    const priorityItems = reports.priority_breakdown || [];
    const sourcePerformance = reports.source_performance || [];
    const pipeline = reports.pipeline || [];
    const staffPerformance = reports.staff_performance || [];
    const followUpStaff = reports.follow_up_staff || [];
    const canViewFollowUps = can("crm-follow-ups");
    const followUpReport = reports.follow_up_report || {};
    const leadTrend = reports.lead_trend || [];
    const leadTrendMeta = reports.lead_trend_meta || {};
    const leadTrendChartData = useMemo(
        () => leadTrend.map((item) => ({
            ...item,
            label: shortDate(item.date),
            fullDate: longDate(item.date),
            leads: Number(item.leads || 0),
        })),
        [leadTrend],
    );

    const dateRangeOptions = reportFilters.date_range_options || [];
    const sourceOptions = reportFilters.source_options || [];
    const statusOptions = reportFilters.status_options || [];
    const priorityOptions = reportFilters.priority_options || [];
    const staffOptions = reportFilters.staff_options || [];

    useEffect(() => {
        let active = true;

        setLoading(true);
        setError("");

        crmService.reports(compactFilters(filters))
            .then((response) => {
                if (active) {
                    setReports(response.data?.data || {});
                }
            })
            .catch((requestError) => {
                if (active) setError(requestError.response?.data?.message || "Failed to load CRM reports.");
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [filters, retryKey]);

    const handleFilterChange = (key) => (event) => {
        const value = event.target.value;
        const today = key === "date_range" && value === "custom" ? getAdminDateInputValue(new Date()) : "";

        setLoading(true);
        setFilters((current) => ({
            ...current,
            [key]: value,
            ...(key === "date_range" ? { from_date: today, to_date: today } : {}),
        }));
    };

    const resetFilters = () => {
        setLoading(true);
        setFilters({
            date_range: "",
            from_date: "",
            to_date: "",
            source: "",
            status: "",
            priority: "",
            assigned_to: "",
        });
    };

    const handleExport = () => {
        if (loading || error) return;

        const sections = [
            ["CRM Reports"],
            ["Generated At", formatDateTime(reports.meta?.generated_at || new Date())],
            [],
            ["Applied Filters"],
            ["Date Range", selectedLabel(dateRangeOptions, filters.date_range) || "All"],
            ["Date Basis", "Lead creation date; conversions are current outcomes of those leads"],
            ["From Date", filters.date_range === "custom" ? filters.from_date || "Not set" : ""],
            ["To Date", filters.date_range === "custom" ? filters.to_date || "Not set" : ""],
            ["Source", selectedLabel(sourceOptions, filters.source, labelize) || "All"],
            ["Status", selectedLabel(statusOptions, filters.status, labelize) || "All"],
            ["Priority", selectedLabel(priorityOptions, filters.priority, labelize) || "All"],
            ["Staff", selectedLabel(staffOptions, filters.assigned_to) || "All"],
            [],
            ["Summary", "Value"],
            ["Total Leads", summary.total_leads || 0],
            ["Active Leads", summary.active_leads || 0],
            ["Converted Leads", summary.converted_leads || 0],
            ["Lost Leads", summary.lost_leads || 0],
            ["Conversion Rate", `${Number(summary.conversion_rate || 0)}%`],
            ["Estimated Pipeline Value", summary.pipeline_value || 0],
            ["Estimated Won Value", summary.won_value || 0],
            ["Avg Conversion Days", summary.avg_conversion_days || 0],
            ["Avg Lead Score", summary.avg_lead_score || 0],
            ["Customers Gained", summary.customers_gained || 0],
            [],
            ["Lead Trend", `${leadTrendMeta.window_start || ""} to ${leadTrendMeta.window_end || ""}${leadTrendMeta.truncated ? " (last 90 days of selected range)" : ""}`],
            ["Date", "Leads"],
            ...leadTrendChartData.map((item) => [item.fullDate, item.leads]),
            [],
            ["Current Follow-ups", "Count (independent of lead filters)"],
            ["Due Today", followUpReport.today || 0],
            ["Overdue", followUpReport.missed || 0],
            ["Upcoming (7 days)", followUpReport.upcoming || 0],
            ["Completed (all time)", followUpReport.completed || 0],
            [],
            ["Source Performance", "Leads", "Converted", "Conversion Rate", "Estimated Won Value"],
            ...sourcePerformance.map((item) => [labelize(item.source), item.lead_count, item.converted_count, `${item.conversion_rate}%`, item.revenue_generated]),
            [],
            ["Pipeline Stage", "Leads", "Estimated Value", "Share"],
            ...pipeline.map((item) => [item.label, item.lead_count, item.total_value, `${item.conversion_rate}%`]),
            [],
            ["Top Lead Performance by Staff", "Assigned", "Open", "Converted", "Lost", "Conversion Rate", "Avg Conversion Days", "Estimated Won Lead Value"],
            ...staffPerformance.map((item) => [
                item.name,
                item.leads_handled,
                item.open_leads,
                item.conversion_count,
                item.lost_count,
                `${item.conversion_rate}%`,
                item.avg_conversion_days,
                item.won_value,
            ]),
            [],
            ["Follow-up Work by Assigned Staff", "Assigned (all statuses)", "Ongoing", "Overdue", "Completed (all time)"],
            ...followUpStaff.map((item) => [item.name, item.assigned_count, item.ongoing_count, item.overdue_count, item.completed_count]),
            [],
            ["Priority Breakdown", "Total"],
            ...priorityItems.map((item) => [labelize(item.name), item.total]),
        ];

        downloadCsv("crm-reports.csv", sections);
    };

    return (
        <div className="space-y-4">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="bg-[linear-gradient(135deg,#f8fafc_0%,#eef6ff_48%,#f8fafc_100%)] p-5 md:p-6">
                    <div className="flex flex-col gap-2">
                        <h1 className="text-2xl font-semibold text-slate-950">CRM Reports</h1>
                        <p className="text-sm text-slate-600">Track leads, conversions, sources, and staff follow-ups.</p>
                    </div>
                </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
                    <div className="grid flex-1 gap-3 grid-cols-2 md:grid-cols-5">
                        <ReportFilterSelect
                            labelText="Lead Created Date"
                            allLabel="All time"
                            value={filters.date_range}
                            onChange={handleFilterChange("date_range")}
                            options={dateRangeOptions}
                        />
                        {filters.date_range === "custom" ? (
                            <>
                                <ReportDateInput
                                    labelText="From"
                                    value={filters.from_date}
                                    max={filters.to_date || undefined}
                                    onChange={handleFilterChange("from_date")}
                                />
                                <ReportDateInput
                                    labelText="To"
                                    value={filters.to_date}
                                    min={filters.from_date || undefined}
                                    onChange={handleFilterChange("to_date")}
                                />
                            </>
                        ) : null}
                        <ReportFilterSelect
                            labelText="Source"
                            value={filters.source}
                            onChange={handleFilterChange("source")}
                            options={sourceOptions}
                            formatter={(item) => `${labelize(item.label)} (${item.total})`}
                        />
                        <ReportFilterSelect
                            labelText="Status"
                            value={filters.status}
                            onChange={handleFilterChange("status")}
                            options={statusOptions}
                            formatter={(item) => `${labelize(item.label)} (${item.total})`}
                        />
                        <ReportFilterSelect
                            labelText="Priority"
                            value={filters.priority}
                            onChange={handleFilterChange("priority")}
                            options={priorityOptions}
                            formatter={(item) => `${labelize(item.label)} (${item.total})`}
                        />
                        {staffOptions.length > 0 ? (
                            <ReportFilterSelect
                                labelText="Lead Owner"
                                value={String(filters.assigned_to || "")}
                                onChange={handleFilterChange("assigned_to")}
                                options={staffOptions}
                                formatter={(item) => `${item.label} (${item.total})`}
                            />
                        ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {can("crm-reports-export") ? (
                            <button
                                type="button"
                                onClick={handleExport}
                                disabled={loading || Boolean(error)}
                                title="Export the currently displayed CRM report"
                                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <Download className="size-4" />
                                Export CSV
                            </button>
                        ) : null}
                    </div>
                </div>

                <ActiveFilterChips
                    filters={filters}
                    dateRangeOptions={dateRangeOptions}
                    sourceOptions={sourceOptions}
                    statusOptions={statusOptions}
                    priorityOptions={priorityOptions}
                    staffOptions={staffOptions}
                    onClear={resetFilters}
                />
                <p className="mt-3 text-xs leading-5 text-slate-500">Date range applies to when leads were created. Conversion totals show the current results of those leads.</p>
            </section>

            {loading ? (
                <div className="flex min-h-48 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500">
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Loading reports
                </div>
            ) : error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
                    <p>{error}</p>
                    <button type="button" title="Retry loading CRM reports" onClick={() => setRetryKey((current) => current + 1)} className="mt-3 rounded-lg bg-red-700 px-3 py-2 font-medium text-white hover:bg-red-800">
                        Try again
                    </button>
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
                        <MetricCard label="Total Leads" value={summary.total_leads} icon={UsersRound} tone="slate" />
                        <MetricCard label="Active Leads" value={summary.active_leads} icon={Gauge} tone="sky" />
                        <MetricCard label="Converted" value={summary.converted_leads} icon={BadgeCheck} tone="emerald" />
                        <MetricCard label="Lost" value={summary.lost_leads} icon={XCircle} tone="red" />
                        <MetricCard label="Conversion Rate" value={`${Number(summary.conversion_rate || 0)}%`} icon={TrendingUp} tone="emerald" />
                        <MetricCard label="Est. Pipeline Value" value={formatMoney(summary.pipeline_value)} icon={Wallet} tone="violet" />
                    </div>

                    <div className="grid gap-4 xl:grid-cols-2">
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <PanelHeader
                                title="Lead Trend"
                                description={`Leads created from ${longDate(leadTrendMeta.window_start)} to ${longDate(leadTrendMeta.window_end)}.${leadTrendMeta.truncated ? " Showing the last 90 days of the selected range." : ""}`}
                            />
                            <LeadTrendChart data={leadTrendChartData} />
                            <TrendComparison meta={leadTrendMeta} />
                            <div className="mt-4 border-t border-slate-100 pt-4">
                                <h3 className="text-sm font-semibold text-slate-900">Conversion Summary</h3>
                                <dl className="mt-3 grid grid-cols-2 gap-4 text-sm">
                                    <div>
                                        <dt className="text-slate-500">Est. Won Value</dt>
                                        <dd className="mt-1 font-semibold text-slate-900">{formatMoney(summary.won_value)}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-500">Avg Conversion Time</dt>
                                        <dd className="mt-1 font-semibold text-slate-900">{formatDays(summary.avg_conversion_days)}</dd>
                                    </div>
                                </dl>
                            </div>
                        </section>
                        <LeadSourcePerformanceChart rows={sourcePerformance} showRevenue />
                    </div>

                    <div className={`grid gap-4 xl:grid-cols-2 ${canViewFollowUps ? "2xl:grid-cols-3" : ""}`}>
                        <PipelineOverviewChart stages={pipeline} />
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <PanelHeader
                                title="Priority Breakdown"
                                description="Leads grouped by assigned priority level."
                            />
                            <div className="mt-4">
                                <BreakdownDonutCard
                                    items={priorityItems}
                                    formatter={labelize}
                                    colorMap={priorityColors}
                                    emptyText="No priority data found."
                                />
                            </div>
                        </section>
                        {canViewFollowUps ? <FollowUpOverviewChart report={followUpReport} /> : null}
                    </div>
                    <div className={`grid grid-cols-1 gap-4 ${canViewFollowUps ? "lg:grid-cols-2" : ""}`}>
                        <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <PanelHeader
                                title="Lead Performance by Staff"
                                description="Top 10 assigned staff, showing leads and conversions for the selected filters."
                                action={(
                                    <button
                                        type="button"
                                        onClick={() => navigate("/admin/crm/reports/staff-performance")}
                                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                                        title="View detailed lead performance report"
                                    >
                                        <Maximize2 className="size-4" />
                                        View full report
                                    </button>
                                )}
                            />
                            <div className="mt-4 overflow-hidden rounded-lg border border-slate-100">
                                {staffPerformance.length === 0 ? (
                                    <EmptyState text="No staff performance data found." />
                                ) : (
                                    <StaffPerformanceTable
                                        items={staffPerformance}
                                        onView={(staffId) => navigate(`/admin/crm/reports/staff-performance/${staffId}`)}
                                    />
                                )}
                            </div>
                        </section>

                        {canViewFollowUps ? (
                            <section className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                <PanelHeader title="Follow-up Work by Staff" description="Top 10 follow-up assignees across leads and customers, overdue work first. All time; lead filters above do not apply." />
                                <DataTable
                                    columns={[{ label: "Staff", minWidth: "180px" }, { label: "Assigned", minWidth: "100px" }, { label: "Ongoing", minWidth: "100px" }, { label: "Overdue", minWidth: "100px" }, { label: "Completed", minWidth: "100px" }]}
                                    data={followUpStaff}
                                    renderRow={(row) => (
                                        <DataTableRow key={row.id}>
                                            <DataTableCell truncate title={row.name}>{row.name}</DataTableCell>
                                            <DataTableCell>{formatValue(row.assigned_count)}</DataTableCell>
                                            <DataTableCell>{formatValue(row.ongoing_count)}</DataTableCell>
                                            <DataTableCell className={row.overdue_count ? "text-red-600" : ""}>{formatValue(row.overdue_count)}</DataTableCell>
                                            <DataTableCell>{formatValue(row.completed_count)}</DataTableCell>
                                        </DataTableRow>
                                    )}
                                    notFoundMessage="No assigned follow-ups found."
                                />
                                <p className="text-xs text-slate-500">Assigned includes all statuses. Completed includes successful results and contacted follow-ups with a next follow-up scheduled.</p>
                            </section>
                        ) : null}
                    </div>

                </>
            )}

        </div>
    );
}

function MetricCard({ icon: Icon, label: title, tone = "slate", value }) {
    const colors = toneClasses(tone);

    return (
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-500">{title}</p>
                    <p className={`mt-3 text-2xl font-semibold leading-none ${colors.text}`}>{formatValue(value)}</p>
                </div>
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-md ${colors.bg}`}>
                    <Icon className={`size-5 ${colors.icon}`} />
                </span>
            </div>
        </div>
    );
}

function PanelHeader({ action = null, description, title }) {
    return (
        <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-950">{title}</h2>
                <p className="mt-1 text-sm text-slate-500">{description}</p>
            </div>
            {action}
        </div>
    );
}

function ActiveFilterChips({
    dateRangeOptions = [],
    filters = {},
    onClear,
    priorityOptions = [],
    sourceOptions = [],
    staffOptions = [],
    statusOptions = [],
}) {
    const chips = [
        filters.date_range ? { label: "Date", value: selectedLabel(dateRangeOptions, filters.date_range) } : null,
        filters.date_range === "custom" && filters.from_date ? { label: "From", value: filters.from_date } : null,
        filters.date_range === "custom" && filters.to_date ? { label: "To", value: filters.to_date } : null,
        filters.source ? { label: "Source", value: selectedLabel(sourceOptions, filters.source, labelize) } : null,
        filters.status ? { label: "Status", value: selectedLabel(statusOptions, filters.status, labelize) } : null,
        filters.priority ? { label: "Priority", value: selectedLabel(priorityOptions, filters.priority, labelize) } : null,
        filters.assigned_to ? { label: "Staff", value: selectedLabel(staffOptions, filters.assigned_to) } : null,
    ].filter(Boolean);

    if (chips.length === 0) {
        return null;
    }

    return (
        <div className="mt-3 flex flex-wrap items-center gap-2">
            {chips.map((chip) => (
                <div key={`${chip.label}-${chip.value}`} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-600">
                    <span className="font-medium text-slate-500">{chip.label}:</span>
                    <span className="font-semibold text-slate-900">{chip.value}</span>
                </div>
            ))}
            <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                title="Clear all active filters"
            >
                <FilterX className="size-4" />
                Clear all
            </button>
        </div>
    );
}

function BreakdownDonutCard({ colorMap = {}, emptyText, formatter = (value) => value, items = [] }) {
    const chartRows = items.map((item, index) => ({
        key: item.name,
        label: item.label || formatter(item.name),
        value: Number(item.total || 0),
        fill: item.color || colorMap[item.name] || donutColors[index % donutColors.length],
    }));
    const hasValues = chartRows.some((item) => item.value > 0);
    const chartData = hasValues
        ? chartRows.filter((item) => item.value > 0)
        : [{ key: "empty", label: "No data", value: 1, fill: "#e2e8f0" }];
    const chartConfig = chartRows.reduce((config, item) => ({
        ...config,
        [item.key]: {
            label: item.label,
            color: item.fill,
        },
    }), {});
    const totalValue = chartRows.reduce((sum, item) => sum + item.value, 0);

    return (
        <div className="rounded-lg border border-slate-100 bg-slate-50/50 p-4">
            {items.length === 0 ? (
                <EmptyState text={emptyText} compact />
            ) : (
                <div className="grid gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
                    <div className="flex items-center justify-center">
                        <ChartContainer config={chartConfig} className="aspect-square h-36 w-full max-w-40">
                            <PieChart>
                                <ChartTooltip cursor={false} content={<ChartTooltipContent nameKey="label" hideLabel />} />
                                <Pie
                                    data={chartData}
                                    dataKey="value"
                                    nameKey="label"
                                    innerRadius={40}
                                    outerRadius={62}
                                    paddingAngle={2}
                                    strokeWidth={0}
                                >
                                    {chartData.map((item) => (
                                        <Cell key={item.key} fill={item.fill} />
                                    ))}
                                </Pie>
                                <text x="50%" y="47%" textAnchor="middle" dominantBaseline="middle" className="fill-slate-950 text-lg font-semibold">
                                    {totalValue}
                                </text>
                                <text x="50%" y="58%" textAnchor="middle" dominantBaseline="middle" className="fill-slate-400 text-[10px]">
                                    Total
                                </text>
                            </PieChart>
                        </ChartContainer>
                    </div>
                    <div className="grid content-center gap-2">
                        {chartRows.map((item) => (
                            <div key={item.key} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-1">
                                <div className="flex min-w-0 items-center gap-2">
                                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.fill }} />
                                    <span className="truncate text-xs font-medium text-slate-600">{item.label}</span>
                                </div>
                                <div className="shrink-0 text-right">
                                    <div className="text-sm font-semibold text-slate-900">{formatValue(item.value)} <span className="text-[10px] text-slate-400">({formatPercent(item.value, totalValue)})</span></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

function TrendComparison({ meta = {} }) {
    const change = meta.change_percent === null ? null : Number(meta.change_percent || 0);
    const isNewActivity = Number(meta.previous_total || 0) === 0 && Number(meta.current_total || 0) > 0;
    const tone = change > 0 ? "text-emerald-600" : change < 0 ? "text-red-600" : "text-slate-500";
    const Icon = change > 0 ? TrendingUp : change < 0 ? TrendingDown : TrendingUp;
    const prefix = change > 0 ? "+" : "";

    return (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
            <div className="text-slate-500">
                <span className="font-medium text-slate-700">{formatValue(meta.current_total || 0)}</span> new leads in this trend period
            </div>
            <div className={`inline-flex items-center gap-1 ${tone}`}>
                <Icon className="size-3.5" />
                {isNewActivity ? "No leads in the previous period" : `${prefix}${change.toFixed(1)}% vs previous period`}
            </div>
        </div>
    );
}

function LeadTrendChart({ data = [] }) {
    const chartConfig = {
        leads: {
            label: "Leads",
            color: "#0ea5e9",
        },
    };

    return (
        <div className="mt-4">
            {data.length === 0 ? (
                <EmptyState text="No lead trend data found." compact />
            ) : (
                <ChartContainer config={chartConfig} className="aspect-auto h-72 w-full">
                    <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.08} />
                        <XAxis
                            dataKey="label"
                            tickLine={false}
                            axisLine={false}
                            tickMargin={10}
                            tick={{ fontSize: 12 }}
                        />
                        <YAxis
                            allowDecimals={false}
                            tickLine={false}
                            axisLine={false}
                            tickMargin={8}
                            width={32}
                            tick={{ fontSize: 11 }}
                        />
                        <ChartTooltip
                            cursor={{ fill: "currentColor", opacity: 0.04 }}
                            content={(
                                <ChartTooltipContent
                                    labelKey="leads"
                                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate || ""}
                                    formatter={(value) => (
                                        <div className="flex w-full items-center justify-between gap-3">
                                            <span className="text-slate-500">Leads</span>
                                            <span className="font-mono font-medium text-slate-900">{value}</span>
                                        </div>
                                    )}
                                />
                            )}
                        />
                        <Bar dataKey="leads" fill="#0ea5e9" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                </ChartContainer>
            )}
        </div>
    );
}

function ReportFilterSelect({ allLabel, formatter = (option) => option.label, labelText, onChange, options = [], value }) {
    return (
        <label className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{labelText}</span>
            <select
                value={value}
                onChange={onChange}
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
            >
                <option value="">{allLabel || `All ${labelText}`}</option>
                {options.map((option) => (
                    <option key={`${labelText}-${option.value}`} value={String(option.value)}>
                        {formatter(option)}
                    </option>
                ))}
            </select>
        </label>
    );
}

function ReportDateInput({ labelText, max, min, onChange, value }) {
    return (
        <label className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{labelText}</span>
            <input
                type="date"
                value={value || ""}
                min={min}
                max={max}
                onChange={onChange}
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
            />
        </label>
    );
}

function StaffPerformanceTable({ items = [], onView }) {
    return (
        <div className="overflow-x-auto">
            <div className="min-w-[650px]">
                <div className="grid grid-cols-[minmax(180px,1.4fr)_90px_90px_100px_140px] gap-3 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <span>Staff</span>
                    <span className="text-center">Assigned</span>
                    <span className="text-center">Converted</span>
                    <span className="text-center">Conv. Rate</span>
                    <span className="text-center">Est. Won Value</span>
                </div>
                {items.map((item) => (
                    <StaffPerformanceRow key={item.id} item={item} onView={onView} />
                ))}
            </div>
        </div>
    );
}

function StaffPerformanceRow({ item, onView }) {
    return (
        <div className="grid grid-cols-[minmax(180px,1.4fr)_90px_90px_100px_140px] items-center gap-3 border-t border-slate-100 px-4 py-3 text-sm">
            <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                    <UserRoundCheck className="size-4" />
                </span>
                <button
                    type="button"
                    className="truncate text-left font-semibold text-sky-700 hover:text-sky-800 hover:underline"
                    title={`View ${item.name}'s lead performance`}
                    onClick={() => onView?.(item.id)}
                >
                    {item.name}
                </button>
            </div>
            <div className="text-center font-medium text-slate-700">{formatValue(item.leads_handled)}</div>
            <div className="text-center font-medium text-slate-700">{formatValue(item.conversion_count)}</div>
            <div className="text-center font-semibold text-slate-900">{item.conversion_rate}%</div>
            <div className="text-center font-medium text-slate-700">{formatMoney(item.won_value)}</div>
        </div>
    );
}

function EmptyState({ compact = false, text }) {
    return (
        <div className={`rounded-lg bg-slate-50 text-center text-sm text-slate-500 ${compact ? "px-3 py-5" : "px-3 py-8"}`}>
            {text}
        </div>
    );
}

function toneClasses(tone) {
    const tones = {
        amber: { bg: "bg-amber-50", icon: "text-amber-700", text: "text-amber-700" },
        emerald: { bg: "bg-emerald-50", icon: "text-emerald-700", text: "text-emerald-700" },
        red: { bg: "bg-red-50", icon: "text-red-700", text: "text-red-700" },
        sky: { bg: "bg-sky-50", icon: "text-sky-700", text: "text-sky-700" },
        slate: { bg: "bg-slate-100", icon: "text-slate-600", text: "text-slate-950" },
        violet: { bg: "bg-violet-50", icon: "text-violet-700", text: "text-violet-700" },
    };

    return tones[tone] || tones.slate;
}

function formatValue(value) {
    if (typeof value === "string") {
        const normalized = value.trim();
        const numericValue = Number(normalized.replace(/,/g, ""));

        return Number.isFinite(numericValue) ? numericValue.toLocaleString() : normalized || "0";
    }

    return safeNumber(value).toLocaleString();
}

function formatDays(value) {
    const days = safeNumber(value);

    if (days <= 0) {
        return "0d";
    }

    return `${days}d`;
}

function safeNumber(value) {
    const number = Number(value || 0);

    return Number.isFinite(number) ? number : 0;
}

function formatPercent(value, total) {
    const amount = safeNumber(value);
    const denominator = safeNumber(total);

    if (denominator <= 0) {
        return "0%";
    }

    return `${Math.round((amount / denominator) * 100)}%`;
}

function compactFilters(filters) {
    return Object.entries(filters).reduce((carry, [key, value]) => {
        if (value !== "" && value !== null && value !== undefined) {
            carry[key] = value;
        }

        return carry;
    }, {});
}

function selectedLabel(options, value, formatter = (item) => item) {
    const match = options.find((item) => String(item.value) === String(value));
    const selected = match?.label ?? match?.value ?? "";

    return match ? formatter(selected) : "";
}

function downloadCsv(filename, rows) {
    const content = rows
        .map((row) => row.map(csvCell).join(","))
        .join("\n");
    const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

function csvCell(value) {
    const safeValue = typeof value === "string" && /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
    const normalized = String(safeValue ?? "").replace(/"/g, "\"\"");
    return `"${normalized}"`;
}

function shortDate(value) {
    return value ? formatDateTime(value, "M d", "date") : "";
}

function longDate(value) {
    return value ? formatDateTime(value, "D M d", "date") : "";
}
