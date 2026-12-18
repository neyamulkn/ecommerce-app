import {
    ArrowUpRight,
    ClipboardCheck,
    LifeBuoy,
    ShoppingBag,
    UserRoundCheck,
    UsersRound,
    Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { ROUTES } from "@backend/lib/routes";
import { staffPerformanceService } from "@backend/services/staffPerformanceService";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

const DATE_OPTIONS = [
    { value: "", label: "All time" },
    { value: "today", label: "Today" },
    { value: "last_7_days", label: "Last 7 days" },
    { value: "last_30_days", label: "Last 30 days" },
    { value: "last_90_days", label: "Last 90 days" },
    { value: "this_month", label: "This month" },
    { value: "custom", label: "Custom range" },
];

const SORT_OPTIONS = [
    { value: "order_value", label: "Order value" },
    { value: "orders", label: "Orders" },
    { value: "customers", label: "Customers" },
    { value: "activity", label: "Recorded activity" },
    { value: "crm_converted", label: "CRM conversions" },
    { value: "tasks_completed", label: "Completed tasks" },
    { value: "tickets_resolved", label: "Resolved tickets" },
    { value: "conversations_closed", label: "Closed conversations" },
    { value: "name", label: "Staff name" },
];

export default function StaffPerformance() {
    const navigate = useNavigate();
    const [data, setData] = useState({});
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters);
    const [draftFilters, setDraftFilters] = useState(defaultFilters);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);

        staffPerformanceService.report({ ...filters, page }, { signal: controller.signal })
            .then((response) => setData(response.data?.data || {}))
            .catch((error) => {
                if (error.code !== "ERR_CANCELED") {
                    toastNotify.error(error.response?.data?.message || "Failed to load staff performance");
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [filters, page]);

    const rows = data.items || [];
    const summary = data.summary || {};
    const areas = data.areas || [];
    const meta = data.meta || {};
    const viewableAreas = new Map(areas.filter((area) => area.can_view).map((area) => [area.key, area]));

    const updateFilter = (name, value) => {
        setPage(1);
        setDraftFilters((current) => ({ ...current, [name]: value }));
        setFilters((current) => ({
            ...current,
            [name]: value,
            ...(name === "date_range" && value !== "custom" ? { from_date: "", to_date: "" } : {}),
        }));
    };

    const applyFilters = (nextFilters) => {
        const next = {
            ...nextFilters,
            search: nextFilters.search.trim(),
            sort_by: nextFilters.sort_by || "order_value",
            sort_direction: nextFilters.sort_direction || "desc",
        };
        setPage(1);
        setFilters((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
    };

    const filterFields = [
        { name: "search", type: "text", placeholder: "Search staff name or email...", showInToolbar: true },
        { name: "date_range", type: "select", label: "Date range", placeholder: "All time", options: DATE_OPTIONS.filter((option) => option.value !== "") },
        ...(draftFilters.date_range === "custom" ? [{ name: "period", type: "date-range", label: "Custom period", startName: "from_date", endName: "to_date", placeholder: "Select date range" }] : []),
        { name: "sort_by", type: "select", label: "Sort by", placeholder: "Order value", options: SORT_OPTIONS },
        { name: "sort_direction", type: "select", label: "Direction", placeholder: "Highest first", options: [{ value: "desc", label: "Highest first" }, { value: "asc", label: "Lowest first" }] },
    ];

    return (
        <div className="min-h-screen space-y-4">
            <header>
                <p className="text-xs font-bold uppercase tracking-widest text-sky-600">Reports & Analytics</p>
                <h1 className="mt-1 text-2xl font-bold text-slate-950">Staff Performance</h1>
                <p className="mt-1 max-w-4xl text-sm leading-6 text-slate-500">
                    Compare staff workload and results for the selected period.
                </p>
            </header>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                <SummaryCard icon={UsersRound} label="Active Staff" value={summary.active_staff} />
                <SummaryCard icon={UserRoundCheck} label="Assigned Customers" value={summary.customers} />
                <SummaryCard icon={ShoppingBag} label="Orders" value={summary.orders} />
                <SummaryCard icon={Wallet} label="Order Value" value={formatCurrency(summary.order_value || 0)} />
                <SummaryCard icon={ClipboardCheck} label="Staff Task Completions" value={summary.completed_tasks} note="Shared tasks count for each assignee." />
                <SummaryCard icon={LifeBuoy} label="Resolved Tickets" value={summary.resolved_tickets} />
            </div>

            <div className="relative z-20">
                <DataTableFilters
                    variant="dropdown"
                    fields={filterFields}
                    filters={draftFilters}
                    setFilters={setDraftFilters}
                    onChange={(name, value) => {
                        if (name === "date_range" && value !== "custom") {
                            setDraftFilters((current) => ({ ...current, from_date: "", to_date: "" }));
                        }
                    }}
                    manual={false}
                    debounceMs={500}
                    onSearch={applyFilters}
                    onReset={() => {
                        const next = { ...defaultFilters(), per_page: filters.per_page };
                        setDraftFilters(next);
                        applyFilters(next);
                    }}
                />
            </div>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1180px] text-sm">
                        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <tr>
                                <th className="px-4 py-3 text-left">Staff</th>
                                <th className="px-3 py-3 text-center">Customers</th>
                                <th className="px-3 py-3 text-center">Orders</th>
                                <th className="px-3 py-3 text-right">Order Value</th>
                                <th className="px-3 py-3 text-center">Proposals &amp; Quotations</th>
                                <th className="px-3 py-3 text-center">Activity</th>
                                <th className="px-4 py-3 text-left">Other Work &amp; Results</th>
                                <th className="px-4 py-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? <LoadingRows /> : rows.length === 0 ? (
                                <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">No staff performance data found.</td></tr>
                            ) : rows.map((row) => (
                                <tr key={row.id} className="align-top transition hover:bg-slate-50/70">
                                    <td className="px-4 py-3">
                                        <button
                                            type="button"
                                            title={`Open ${row.name}'s profile`}
                                            onClick={() => navigate(ROUTES.user.profile(row.id))}
                                            className="text-left font-semibold text-sky-700 hover:text-sky-800 hover:underline"
                                        >
                                            {row.name}
                                        </button>
                                        <div className="text-xs text-slate-500">{row.email}</div>
                                        <div className="mt-1 flex flex-wrap gap-1">{row.roles?.map((role) => <span key={role} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">{role}</span>)}</div>
                                    </td>
                                    <LinkedMetric
                                        enabled={viewableAreas.has("customers")}
                                        title="View this staff member's assigned customers"
                                        value={row.customers}
                                        onClick={() => navigate(staffFilterUrl("/admin/customers", row.id, meta.period))}
                                    />
                                    <LinkedMetric
                                        enabled={viewableAreas.has("orders")}
                                        title="Completed orders / total assigned orders"
                                        value={`${row.completed_orders}/${row.orders}`}
                                        onClick={() => navigate(staffFilterUrl("/admin/ecommerce/orders", row.id, meta.period))}
                                    />
                                    <td className="px-3 py-3 text-right font-semibold text-slate-800">{formatCurrency(row.order_value || 0)}</td>
                                    <SalesDocumentMetrics
                                        navigate={navigate}
                                        period={meta.period}
                                        row={row}
                                        viewableAreas={viewableAreas}
                                    />
                                    <LinkedMetric
                                        enabled={viewableAreas.has("activity")}
                                        title="View this staff member's activity logs"
                                        value={row.activity}
                                        onClick={() => navigate(staffFilterUrl("/admin/activity-logs", row.id, meta.period, {}, "user_id"))}
                                    />
                                    <td className="px-4 py-3"><ModuleOutcomes areas={areas} navigate={navigate} period={meta.period} row={row} /></td>
                                    <td className="px-4 py-3 text-right">
                                        <Button type="button" variant="outline" size="sm" onClick={() => navigate(ROUTES.user.profile(row.id))}>Profile</Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <DataTablePagination meta={meta} page={page} setPage={setPage} loading={loading} perPage={filters.per_page} onPerPageChange={(value) => updateFilter("per_page", Number(value))} className="-mt-5 rounded-b border border-t-0 bg-white" />
        </div>
    );
}

function defaultFilters() {
    return { search: "", date_range: "last_30_days", from_date: "", to_date: "", sort_by: "order_value", sort_direction: "desc", per_page: 20 };
}

function SummaryCard({ icon: Icon, label, value, note }) {
    return <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-start justify-between gap-3"><div><div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div><div className="mt-2 text-2xl font-semibold text-slate-950">{value ?? 0}</div></div><span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600"><Icon className="size-4" /></span></div>{note ? <p className="mt-2 text-xs text-slate-500">{note}</p> : null}</div>;
}

function ModuleOutcomes({ areas, navigate, period, row }) {
    const areaMap = new Map(areas.filter((area) => area.can_view).map((area) => [area.key, area]));
    const outcomes = [];
    if (row.crm && areaMap.has("crm")) outcomes.push({ key: "crm", name: "Leads", result: `${row.crm.converted}/${row.crm.assigned} converted`, note: row.crm.open ? `${row.crm.open} open` : null, url: staffFilterUrl(`/admin/crm/reports/staff-performance/${row.id}`, row.id, period) });
    if (row.tasks && areaMap.has("tasks")) outcomes.push({ key: "tasks", name: "Tasks", result: `${row.tasks.completed}/${row.tasks.assigned} completed`, note: row.tasks.overdue ? `${row.tasks.overdue} overdue` : null, url: taskReportUrl(areaMap.get("tasks").url, row.id, period) });
    if (row.tickets && areaMap.has("tickets")) outcomes.push({ key: "tickets", name: "Tickets", result: `${row.tickets.resolved}/${row.tickets.assigned} resolved`, note: row.tickets.open ? `${row.tickets.open} open` : null, url: staffFilterUrl(areaMap.get("tickets").url, row.id, period) });
    if (row.conversations && areaMap.has("conversations")) outcomes.push({ key: "conversations", name: "Conversations", result: `${row.conversations.closed}/${row.conversations.assigned} closed`, note: row.conversations.open ? `${row.conversations.open} open` : null, url: staffFilterUrl(areaMap.get("conversations").url, row.id, period) });
    if (row.attendance && areaMap.has("attendance")) outcomes.push({ key: "attendance", name: "Attendance", result: `${row.attendance.present_days}/${row.attendance.recorded_days} present`, note: null, url: hrmReportUrl(areaMap.get("attendance").url, row.attendance.employee_id, period) });

    if (outcomes.length === 0) return <span className="text-xs text-slate-400">No additional activity</span>;

    return (
        <div className="flex max-w-[440px] flex-wrap gap-1.5">
            {outcomes.map((outcome) => (
                <button
                    key={outcome.key}
                    type="button"
                    title={`Open ${outcome.name} report`}
                    onClick={() => navigate(outcome.url)}
                    className="group inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-left text-xs transition hover:border-sky-300 hover:bg-sky-50"
                >
                    <strong className="text-slate-700 group-hover:text-sky-700">{outcome.name}:</strong>
                    <span className="text-slate-600">{outcome.result}</span>
                    {outcome.note ? <span className="text-slate-400">· {outcome.note}</span> : null}
                    <ArrowUpRight className="size-3 text-slate-400 group-hover:text-sky-600" />
                </button>
            ))}
        </div>
    );
}

function Metric({ title, value }) {
    return <td className="px-3 py-3 text-center font-medium text-slate-700" title={title}>{value ?? 0}</td>;
}

function LinkedMetric({ enabled, onClick, title, value }) {
    if (!enabled) return <Metric value={value} title={title} />;

    return (
        <td className="px-3 py-3 text-center">
            <button type="button" title={title} onClick={onClick} className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:text-sky-800 hover:underline">
                {value ?? 0}<ArrowUpRight className="size-3" />
            </button>
        </td>
    );
}

function SalesDocumentMetrics({ navigate, period, row, viewableAreas }) {
    const items = [
        {
            key: "proposals",
            label: "Accepted proposals",
            value: `${row.proposals?.accepted || 0}/${row.proposals?.assigned || 0}`,
            title: "Accepted / assigned proposals",
            path: "/admin/proposals",
        },
        {
            key: "quotations",
            label: "Converted quotations",
            value: `${row.quotations?.converted || 0}/${row.quotations?.assigned || 0}`,
            title: "Converted / assigned quotations",
            path: "/admin/quotations",
        },
    ];

    return (
        <td className="px-3 py-3">
            <div className="mx-auto flex w-fit flex-col items-start gap-1 text-xs">
                {items.map((item) => {
                    const content = <><span className="text-slate-500">{item.label}</span><strong>{item.value}</strong></>;
                    if (!viewableAreas.has(item.key)) return <span key={item.key} title={item.title} className="inline-flex gap-1.5 text-slate-700">{content}</span>;

                    return (
                        <button
                            key={item.key}
                            type="button"
                            title={`${item.title}. View this staff member's documents`}
                            onClick={() => navigate(staffFilterUrl(item.path, row.id, period))}
                            className="inline-flex items-center gap-1.5 font-medium text-sky-700 hover:text-sky-800 hover:underline"
                        >
                            {content}<ArrowUpRight className="size-3" />
                        </button>
                    );
                })}
            </div>
        </td>
    );
}

function staffFilterUrl(path, staffId, period, extra = {}, staffKey = "assigned_to") {
    const params = new URLSearchParams({ [staffKey]: String(staffId), ...extra });
    if (period?.from) params.set("date_from", period.from);
    if (period?.to) params.set("date_to", period.to);

    return `${path}?${params.toString()}`;
}

function taskReportUrl(path, staffId, period) {
    const params = new URLSearchParams({ assigned_to: String(staffId) });
    if (period?.from || period?.to) params.set("date_range", "custom");
    if (period?.from) params.set("from_date", period.from);
    if (period?.to) params.set("to_date", period.to);
    return `${path}?${params.toString()}`;
}

function hrmReportUrl(path, employeeId, period) {
    const params = new URLSearchParams({ type: "attendance_details", employee_id: String(employeeId) });
    if (period?.from) params.set("date_from", period.from);
    if (period?.to) params.set("date_to", period.to);
    return `${path}?${params.toString()}`;
}

function LoadingRows() {
    return Array.from({ length: 5 }).map((_, index) => <tr key={index}><td colSpan={8} className="px-4 py-3"><div className="h-12 animate-pulse rounded bg-slate-100" /></td></tr>);
}
