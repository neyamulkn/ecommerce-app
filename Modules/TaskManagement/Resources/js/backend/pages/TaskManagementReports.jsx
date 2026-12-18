import {
    AlertTriangle,
    BarChart3,
    CircleX,
    CircleDot,
    CheckCircle2,
    ClipboardList,
    Download,
    FilterX,
    Loader2,
    Maximize2,
    TimerReset,
    UserRoundCheck,
    UsersRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@backend/components/ui/chart";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@backend/components/ui/table";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import TaskStaffPerformanceLink from "../components/common/TaskStaffPerformanceLink";
import { taskManagementService } from "../services/taskManagementService";
import { label } from "../utils/taskFormatters";

export default function TaskManagementReports() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [loading, setLoading] = useState(true);
    const [reports, setReports] = useState({});
    const [isStaffReportOpen, setIsStaffReportOpen] = useState(false);
    const [filters, setFilters] = useState({
        date_range: searchParams.get("date_range") || "",
        from_date: searchParams.get("from_date") || "",
        to_date: searchParams.get("to_date") || "",
        assigned_to: searchParams.get("assigned_to") || "",
        source: "",
        status: "",
    });
    const summary = reports.summary || {};
    const reportMeta = reports.meta || {};
    const reportFilters = reports.filters || {};
    const statusItems = reports.status_breakdown || [];
    const sourceItems = useMemo(
        () => (reports.related_breakdown || []).map((item) => ({
            ...item,
            name: sourceLabel(item.name),
        })),
        [reports.related_breakdown],
    );
    const sourceChartItems = useMemo(() => groupTopItems(sourceItems, 6, "Other origins"), [sourceItems]);
    const staffPerformance = reports.staff_performance || [];
    const fullStaffPerformance = reports.staff_performance_full || [];
    const completionTrend = reports.completion_trend || [];
    const completionTrendMeta = reports.completion_trend_meta || {};
    const completionTrendChartData = useMemo(
        () => completionTrend.map((item) => ({
            ...item,
            label: shortDate(item.date),
            fullDate: longDate(item.date),
            total: Number(item.total || 0),
        })),
        [completionTrend],
    );
    const hasActiveFilters = Object.values(filters).some(Boolean);
    const dateRangeOptions = reportFilters.date_range_options || [];
    const staffOptions = reportFilters.staff_options || [];
    const sourceOptions = reportFilters.source_options || [];
    const statusOptions = reportFilters.status_options || [];
    const visibleStaffCount = staffPerformance.length;
    const fullStaffCount = fullStaffPerformance.length;

    useEffect(() => {
        let active = true;

        setLoading(true);

        taskManagementService.reports(compactFilters(filters))
            .then((response) => {
                if (active) {
                    setReports(response.data?.data || {});
                }
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load task reports"))
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [filters]);

    const handleFilterChange = (key) => (event) => {
        const value = event.target.value;

        setFilters((current) => ({
            ...current,
            [key]: value,
            ...(key === "date_range" && value !== "custom" ? { from_date: "", to_date: "" } : {}),
        }));
    };

    const resetFilters = () => {
        setFilters({
            date_range: "",
            from_date: "",
            to_date: "",
            assigned_to: "",
            source: "",
            status: "",
        });
        setSearchParams({}, { replace: true });
    };

    const handleExport = () => {
        const sections = [
            ["Task Reports"],
            [`Generated At`, formatDateTime(new Date())],
            [],
            ["Applied Filters"],
            ["Date Range", selectedLabel(dateRangeOptions, filters.date_range) || "All"],
            ["From Date", filters.date_range === "custom" ? filters.from_date || "Not set" : ""],
            ["To Date", filters.date_range === "custom" ? filters.to_date || "Not set" : ""],
            ["Staff", selectedLabel(staffOptions, filters.assigned_to) || "All"],
            ["Source", selectedLabel(sourceOptions, filters.source, sourceLabel) || "All"],
            ["Status", selectedLabel(statusOptions, filters.status, label) || "All"],
            [],
            ["Summary", "Value"],
            ["Total Tasks", summary.total || 0],
            ["Completion Rate", `${Number(summary.completion_rate || 0)}%`],
            ["Overdue", summary.overdue || 0],
            ["Due Today", summary.due_today || 0],
            ["Avg Completion Time", formatDays(summary.avg_completion_days)],
            ["Active Staff", summary.active_staff || 0],
            [],
            ["Completion Trend", "Completed"],
            ...completionTrendChartData.map((item) => [item.fullDate, item.total]),
            [],
            ["Assignee Workload", "Total", "Completed", "Open", "Overdue"],
            ...staffPerformance.map((item) => [item.name, item.total, item.completed, item.open, item.overdue]),
            [],
            ["Status Breakdown", "Total"],
            ...statusItems.map((item) => [label(item.name), item.total]),
            [],
            ["Task Origins", "Total"],
            ...sourceItems.map((item) => [item.name, item.total]),
        ];

        downloadCsv("task-reports.csv", sections);
    };

    return (
        <div className="space-y-4">
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="bg-[linear-gradient(135deg,#f8fafc_0%,#eef6ff_48%,#f8fafc_100%)] p-5 md:p-6">
                    <div className="flex flex-col gap-2">
                        <h1 className="text-2xl font-semibold text-slate-950">Task Reports</h1>
                        <p className="text-sm text-slate-600">Historical analytics for workload, completion, deadlines, and task sources.</p>
                    </div>
                </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
                    <div className="grid flex-1 gap-3 grid-cols-2 xl:grid-cols-4">
                        <ReportFilterSelect
                            labelText="Date Range"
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
                            labelText="Staff"
                            value={String(filters.assigned_to || "")}
                            onChange={handleFilterChange("assigned_to")}
                            options={staffOptions}
                            formatter={(item) => `${item.label} (${item.total})`}
                        />
                        <ReportFilterSelect
                            labelText="Source"
                            value={filters.source}
                            onChange={handleFilterChange("source")}
                            options={sourceOptions}
                            formatter={(item) => `${sourceLabel(item.label)} (${item.total})`}
                        />
                        <ReportFilterSelect
                            labelText="Status"
                            value={filters.status}
                            onChange={handleFilterChange("status")}
                            options={statusOptions}
                            formatter={(item) => `${label(item.label)} (${item.total})`}
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {hasActiveFilters ? (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                            >
                                <FilterX className="size-4" />
                                Reset filters
                            </button>
                        ) : null}
                        <button
                            type="button"
                            onClick={handleExport}
                            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
                        >
                            <Download className="size-4" />
                            Export CSV
                        </button>
                    </div>
                </div>

                <ActiveFilterChips
                    filters={filters}
                    dateRangeOptions={dateRangeOptions}
                    staffOptions={staffOptions}
                    sourceOptions={sourceOptions}
                    statusOptions={statusOptions}
                    onClear={resetFilters}
                />
            </section>

            {loading ? (
                <div className="flex min-h-48 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500">
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Loading reports
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-3 xl:grid-cols-6">
                        <MetricCard label="Total Tasks" value={summary.total} icon={ClipboardList} tone="slate" />
                        <MetricCard label="Completion Rate" value={`${Number(summary.completion_rate || 0)}%`} icon={CheckCircle2} tone="emerald" />
                        <MetricCard label="Overdue" value={summary.overdue} icon={AlertTriangle} tone="red" />
                        <MetricCard label="Due Today" value={summary.due_today} icon={TimerReset} tone="violet" />
                        <MetricCard label="Avg Completion Time" value={formatDays(summary.avg_completion_days)} icon={BarChart3} tone="sky" />
                        <MetricCard label="Active Staff" value={summary.active_staff} icon={UsersRound} tone="amber" />
                    </div>

                    <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <PanelHeader
                                title="Completion Trend"
                                description="Completed tasks during the last 7 days."
                            />
                            <CompletionTrendChart data={completionTrendChartData} />
                            <TrendComparison meta={completionTrendMeta} />
                        </section>

                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <PanelHeader
                                title="Status"
                                description="Current distribution of task stages across the selected report scope."
                            />
                            <div className="mt-4">
                                <BreakdownDonutCard
                                    items={statusItems}
                                    formatter={label}
                                    emptyText="No status data found."
                                    colorMap={{
                                        pending: "#f59e0b",
                                        in_progress: "#0ea5e9",
                                        completed: "#10b981",
                                        cancelled: "#94a3b8",
                                        on_hold: "#8b5cf6",
                                    }}
                                />
                            </div>
                        </section>
                    </div>

                    <div className="grid gap-4 xl:grid-cols-2">
                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <PanelHeader
                                title="Assignee Workload"
                                description="Completed, open, and overdue counts grouped by assigned staff."
                                action={(
                                    <Link
                                        to="/admin/task-management/reports/staff-performance"
                                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                                        title="View full staff performance report"
                                    >
                                        <Maximize2 className="size-4" />
                                        View All
                                    </Link>
                                )}
                            />
                            <div className="mt-4 overflow-hidden rounded-lg border border-slate-100">
                                {staffPerformance.length === 0 ? (
                                    <EmptyState text="No staff performance data found." />
                                ) : (
                                    <StaffPerformanceTable items={staffPerformance} />
                                )}
                            </div>
                            {fullStaffCount > visibleStaffCount ? (
                                <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-sm">
                                    <span className="text-slate-500">
                                        Showing top <span className="font-semibold text-slate-700">{visibleStaffCount}</span> of{" "}
                                        <span className="font-semibold text-slate-700">{fullStaffCount}</span> staff rows.
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setIsStaffReportOpen(true)}
                                        className="font-medium text-sky-600 transition hover:text-sky-700"
                                        title="Open full staff performance report"
                                    >
                                        Open full table
                                    </button>
                                </div>
                            ) : null}
                        </section>

                        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                            <PanelHeader
                                title="Task Origin"
                                description="Tasks grouped by linked module or record type."
                            />
                            <div className="mt-4">
                                <BreakdownDonutCard
                                    title="Task Origin Report"
                                    items={sourceChartItems}
                                    formatter={(value) => value}
                                    emptyText="No origin data found."
                                    colorMap={{
                                        General: "#94a3b8",
                                        Lead: "#0ea5e9",
                                        Customer: "#10b981",
                                        Order: "#8b5cf6",
                                        Model: "#f59e0b",
                                        "Other origins": "#64748b",
                                    }}
                                />
                            </div>
                        </section>
                    </div>
                </>
            )}

            <StaffPerformanceDialog
                open={isStaffReportOpen}
                onOpenChange={setIsStaffReportOpen}
                items={fullStaffPerformance}
                filters={filters}
                dateRangeOptions={dateRangeOptions}
                staffOptions={staffOptions}
                sourceOptions={sourceOptions}
                statusOptions={statusOptions}
            />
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
                    <p className={`mt-3 text-3xl font-semibold leading-none ${colors.text}`}>{formatValue(value)}</p>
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

function ReportScopeStrip({ items = [] }) {
    return (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {items.map((item) => (
                <div key={item.label} className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3">
                    <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</div>
                    <div className="mt-1.5 text-sm font-semibold text-slate-900">{item.value}</div>
                </div>
            ))}
        </div>
    );
}

function ActiveFilterChips({
    dateRangeOptions = [],
    filters = {},
    onClear,
    sourceOptions = [],
    staffOptions = [],
    statusOptions = [],
}) {
    const chips = [
        filters.date_range ? { label: "Date", value: selectedLabel(dateRangeOptions, filters.date_range) } : null,
        filters.date_range === "custom" && filters.from_date ? { label: "From", value: filters.from_date } : null,
        filters.date_range === "custom" && filters.to_date ? { label: "To", value: filters.to_date } : null,
        filters.assigned_to ? { label: "Staff", value: selectedLabel(staffOptions, filters.assigned_to) } : null,
        filters.source ? { label: "Source", value: selectedLabel(sourceOptions, filters.source, sourceLabel) } : null,
        filters.status ? { label: "Status", value: selectedLabel(statusOptions, filters.status, label) } : null,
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

function BreakdownDonutCard({ colorMap = {}, emptyText, formatter = (value) => value, items = [], title }) {
    const chartRows = items.map((item, index) => ({
        key: item.name,
        label: formatter(item.label || item.name),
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
                <div className="mt-4">
                    <EmptyState text={emptyText} compact />
                </div>
            ) : (
                <div className="mt-4 grid gap-4 sm:grid-cols-[150px_minmax(0,1fr)]">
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
                            <div key={`${title}-${item.key}`} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-2">
                                <div className="flex min-w-0 items-center gap-2">
                                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.fill }} />
                                    <span className="truncate text-xs font-medium text-slate-600">{item.label}</span>
                                </div>
                                <div className="shrink-0 text-right">
                                    <div className="text-sm font-semibold text-slate-900">{formatValue(item.value)}</div>
                                    <div className="text-[11px] text-slate-400">{formatPercent(item.value, totalValue)}</div>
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
    const change = Number(meta.change_percent || 0);
    const tone = change > 0 ? "text-emerald-600" : change < 0 ? "text-red-600" : "text-slate-500";
    const prefix = change > 0 ? "+" : "";

    return (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
            <div className="text-slate-500">
                <span className="font-medium text-slate-700">{formatValue(meta.current_total || 0)}</span> completed in the current 7-day window
            </div>
            <div className={tone}>
                {prefix}
                {change.toFixed(1)}% vs previous 7 days
            </div>
        </div>
    );
}

function CompletionTrendChart({ data = [] }) {
    const chartConfig = {
        total: {
            label: "Completed",
            color: "#0ea5e9",
        },
    };

    return (
        <div className="mt-4">
            {data.length === 0 ? (
                <EmptyState text="No completion trend data found." compact />
            ) : (
                <ChartContainer config={chartConfig} className="aspect-auto h-72 w-full">
                    <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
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
                            width={30}
                            tick={{ fontSize: 11 }}
                        />
                        <ChartTooltip
                            cursor={{ fill: "currentColor", opacity: 0.04 }}
                            content={(
                                <ChartTooltipContent
                                    labelKey="total"
                                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullDate || ""}
                                    formatter={(value) => (
                                        <div className="flex w-full items-center justify-between gap-3">
                                            <span className="text-slate-500">Completed</span>
                                            <span className="font-mono font-medium text-slate-900">
                                                {Number(value || 0).toLocaleString()}
                                            </span>
                                        </div>
                                    )}
                                />
                            )}
                        />
                        <Bar dataKey="total" fill="#0ea5e9" radius={[6, 6, 0, 0]} maxBarSize={44} />
                    </BarChart>
                </ChartContainer>
            )}
        </div>
    );
}

function ReportFilterSelect({ formatter = (option) => option.label, labelText, onChange, options = [], value }) {
    return (
        <label className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{labelText}</span>
            <select
                value={value}
                onChange={onChange}
                className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
            >
                <option value="">All {labelText}</option>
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

function StaffPerformanceTable({ items = [] }) {
    return (
        <div className="overflow-x-auto">
            <div className="min-w-[560px]">
                <div className="grid grid-cols-[minmax(0,1.4fr)_88px_88px_88px_88px] gap-3 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <span>Staff</span>
                    <span className="text-center">Total</span>
                    <span className="text-center">Completed</span>
                    <span className="text-center">Open</span>
                    <span className="text-center">Overdue</span>
                </div>
                {items.map((item) => (
                    <StaffPerformanceRow key={item.name} item={item} />
                ))}
            </div>
        </div>
    );
}

function StaffPerformanceRow({ item }) {
    return (
        <div className="grid grid-cols-[minmax(0,1.4fr)_88px_88px_88px_88px] items-center gap-3 border-t border-slate-100 px-4 py-3 text-sm">
            <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                    <UserRoundCheck className="size-4" />
                </span>
                <div className="min-w-0">
                    <StaffPerformanceLink item={item} />
                    <p className="truncate text-xs text-slate-500">Assigned task workload</p>
                </div>
            </div>
            <div className="text-center font-medium text-slate-700">{formatValue(item.total)}</div>
            <PerformanceCell tone="emerald" value={item.completed} />
            <PerformanceCell tone="sky" value={item.open} />
            <PerformanceCell tone="red" value={item.overdue} />
        </div>
    );
}

function StaffPerformanceDialog({
    dateRangeOptions = [],
    filters = {},
    items = [],
    onOpenChange,
    open,
    sourceOptions = [],
    staffOptions = [],
    statusOptions = [],
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="w-[min(1100px,96vw)] max-w-[1100px] p-0">
                <div className="border-b border-slate-200 px-5 py-4 pr-14">
                    <DialogHeader className="text-left">
                        <DialogTitle>Full Assignee Workload Report</DialogTitle>
                        <DialogDescription>
                            Review assigned staff workload for the current report scope.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <ScopePill label="Date" value={selectedLabel(dateRangeOptions, filters.date_range) || "All deadlines"} />
                        <ScopePill label="Staff" value={selectedLabel(staffOptions, filters.assigned_to) || "All staff"} />
                        <ScopePill label="Source" value={selectedLabel(sourceOptions, filters.source, sourceLabel) || "All sources"} />
                        <ScopePill label="Status" value={selectedLabel(statusOptions, filters.status, label) || "All statuses"} />
                    </div>
                </div>
                <div className="max-h-[70vh] overflow-auto p-5">
                    {items.length === 0 ? (
                        <EmptyState text="No staff performance data found." compact />
                    ) : (
                        <Table className="min-w-[720px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Rank</TableHead>
                                    <TableHead>Staff</TableHead>
                                    <TableHead className="text-center">Total</TableHead>
                                    <TableHead className="text-center">Completed</TableHead>
                                    <TableHead className="text-center">Open</TableHead>
                                    <TableHead className="text-center">Overdue</TableHead>
                                    <TableHead className="text-center">Completion %</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {items.map((item, index) => (
                                    <TableRow key={`staff-report-${item.name}-${index}`}>
                                        <TableCell className="px-4 py-3 text-sm font-medium text-slate-500">#{index + 1}</TableCell>
                                        <TableCell className="px-4 py-3">
                                            <div className="flex items-center gap-3">
                                                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                                                    <UserRoundCheck className="size-4" />
                                                </span>
                                                <div className="min-w-0">
                                                    <StaffPerformanceLink item={item} />
                                                    <div className="truncate text-xs text-slate-500">Assigned task workload</div>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="px-4 py-3 text-center font-semibold text-slate-700">{formatValue(item.total)}</TableCell>
                                        <TableCell className="px-4 py-3 text-center">
                                            <span className="inline-flex min-w-14 items-center justify-center rounded-md bg-emerald-50 px-2.5 py-1.5 text-sm font-semibold text-emerald-700">
                                                {formatValue(item.completed)}
                                            </span>
                                        </TableCell>
                                        <TableCell className="px-4 py-3 text-center">
                                            <span className="inline-flex min-w-14 items-center justify-center rounded-md bg-sky-50 px-2.5 py-1.5 text-sm font-semibold text-sky-700">
                                                {formatValue(item.open)}
                                            </span>
                                        </TableCell>
                                        <TableCell className="px-4 py-3 text-center">
                                            <span className="inline-flex min-w-14 items-center justify-center rounded-md bg-red-50 px-2.5 py-1.5 text-sm font-semibold text-red-700">
                                                {formatValue(item.overdue)}
                                            </span>
                                        </TableCell>
                                        <TableCell className="px-4 py-3 text-center font-semibold text-slate-900">
                                            {formatPercent(item.completed, item.total)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </div>
                <div className="flex items-center justify-end border-t border-slate-200 px-5 py-3">
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                        title="Close full staff performance report"
                    >
                        <CircleX className="size-4" />
                        Close
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function ScopePill({ label: title, value }) {
    return (
        <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm">
            <span className="font-medium text-slate-500">{title}:</span>
            <span className="font-semibold text-slate-900">{value}</span>
        </div>
    );
}

function StaffPerformanceLink({ item }) {
    if (!item?.user_id) {
        return <p className="truncate font-semibold text-slate-900">{item?.name || "Unassigned"}</p>;
    }

    return (
        <span className="block truncate font-semibold"><TaskStaffPerformanceLink staffId={item.user_id} name={item.name} /></span>
    );
}

function PerformanceCell({ tone, value }) {
    const colors = toneClasses(tone);

    return (
        <div className="flex justify-center">
            <span className={`inline-flex min-w-14 items-center justify-center rounded-md px-2.5 py-1.5 text-sm font-semibold ${colors.bg} ${colors.text}`}>
                {formatValue(value)}
            </span>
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

function sourceLabel(value) {
    if (!value || value === "none") {
        return "General";
    }

    return label(String(value).split("\\").pop().replace(/^Crm/, ""));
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

function groupTopItems(items, limit = 6, otherLabel = "Other") {
    if (items.length <= limit) {
        return items;
    }

    const sortedItems = [...items].sort((first, second) => Number(second.total || 0) - Number(first.total || 0));
    const visibleItems = sortedItems.slice(0, limit - 1);
    const otherTotal = sortedItems.slice(limit - 1).reduce((sum, item) => sum + Number(item.total || 0), 0);

    if (otherTotal <= 0) {
        return visibleItems;
    }

    return [
        ...visibleItems,
        {
            name: otherLabel,
            total: otherTotal,
        },
    ];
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
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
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
    const normalized = String(value ?? "").replace(/"/g, "\"\"");
    return `"${normalized}"`;
}

function shortDate(value) {
    if (!value) return "";
    const formatted = formatDateTime(value, "D d", "date");
    return formatted === "-" ? "" : formatted;
}

function longDate(value) {
    if (!value) return "";
    const formatted = formatDateTime(value, "D M d", "date");
    return formatted === "-" ? "" : formatted;
}

const donutColors = ["#0ea5e9", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444", "#64748b"];
