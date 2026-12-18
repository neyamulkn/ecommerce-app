import { AlertTriangle, ArrowDownToLine, BarChart3, CheckCircle2, Clock, Loader2, RefreshCw, TrendingUp, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { getAdminCalendarDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { labelize, supportTicketService } from "../services/supportTicketService";

const card = "rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-cDarkView";
const inputClass = "h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cPrimary500 dark:border-slate-700 dark:bg-cDarkView";
const today = getAdminCalendarDate();
const monthStart = new Date(today);
monthStart.setDate(today.getDate() - 29);
const DEFAULT_FILTERS = { date_from: dateValue(monthStart), date_to: dateValue(today) };
const EMPTY = {
    period: DEFAULT_FILTERS,
    summary: {
        total: 0,
        open: 0,
        resolved: 0,
        closed: 0,
        resolution_rate: 0,
        avg_response_hours: 0,
        avg_resolution_hours: 0,
        first_response_breached: 0,
        resolution_breached: 0,
        currently_overdue: 0,
    },
    by_status: {},
    by_category: [],
    staff_performance: [],
};

export default function SupportTicketReports() {
    const [data, setData] = useState(EMPTY);
    const [draftFilters, setDraftFilters] = useState(DEFAULT_FILTERS);
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        setLoading(true);
        supportTicketService.reports(filters)
            .then((response) => {
                if (active) setData({ ...EMPTY, ...(response.data?.data || {}) });
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Could not load support reports."))
            .finally(() => active && setLoading(false));

        return () => { active = false; };
    }, [filters]);

    const summary = data.summary || EMPTY.summary;
    const categoryTotal = useMemo(
        () => (data.by_category || []).reduce((sum, category) => sum + Number(category.count || 0), 0),
        [data.by_category],
    );
    const statusTotal = useMemo(
        () => Object.values(data.by_status || {}).reduce((sum, count) => sum + Number(count || 0), 0),
        [data.by_status],
    );

    const applyFilters = (event) => {
        event.preventDefault();
        if (draftFilters.date_from && draftFilters.date_to && draftFilters.date_from > draftFilters.date_to) {
            toastNotify.error("Start date cannot be after end date.");
            return;
        }
        setFilters({ ...draftFilters });
    };

    const resetFilters = () => {
        setDraftFilters(DEFAULT_FILTERS);
        setFilters(DEFAULT_FILTERS);
    };

    const exportReport = () => {
        const rows = [
            ["Support Ticket Report"],
            ["Period", `${data.period?.date_from || filters.date_from} to ${data.period?.date_to || filters.date_to}`],
            [],
            ["Metric", "Value"],
            ["Total tickets", summary.total],
            ["Open tickets", summary.open],
            ["Resolved tickets", summary.resolved],
            ["Resolution rate", `${summary.resolution_rate}%`],
            ["Average first response hours", summary.avg_response_hours],
            ["Average resolution hours", summary.avg_resolution_hours],
            ["First-response SLA breaches", summary.first_response_breached],
            ["Resolution SLA breaches", summary.resolution_breached],
            ["Currently overdue", summary.currently_overdue],
            [],
            ["Status", "Tickets"],
            ...Object.entries(data.by_status || {}).map(([status, count]) => [labelize(status), count]),
            [],
            ["Category", "Tickets"],
            ...(data.by_category || []).map((category) => [category.name, category.count]),
            [],
            ["Staff", "Resolved", "Average resolution hours"],
            ...(data.staff_performance || []).map((staff) => [staff.name, staff.resolved, staff.avg_resolution_hours]),
        ];
        const csv = `\uFEFF${rows
            .map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(","))
            .join("\n")}`;
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `support-ticket-report-${filters.date_from}-${filters.date_to}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const stats = [
        { label: "Total tickets", value: summary.total, icon: BarChart3, tone: "bg-blue-50 text-blue-600" },
        { label: "Resolved tickets", value: summary.resolved, icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-600" },
        { label: "Avg. first response", value: `${summary.avg_response_hours} hrs`, icon: Clock, tone: "bg-amber-50 text-amber-600" },
        { label: "Avg. resolution", value: `${summary.avg_resolution_hours} hrs`, icon: TrendingUp, tone: "bg-violet-50 text-violet-600" },
        { label: "Resolution rate", value: `${summary.resolution_rate}%`, icon: CheckCircle2, tone: "bg-cyan-50 text-cyan-600" },
        { label: "Currently overdue", value: summary.currently_overdue, icon: AlertTriangle, tone: "bg-red-50 text-red-600" },
    ];

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Reports</h1>
                    <p className="mt-1 text-sm text-slate-500">Support workload, SLA health, response timing, and staff performance.</p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-2">
                        <label className="text-xs font-semibold text-slate-500">
                            <span className="mb-1 block">From</span>
                            <input type="date" value={draftFilters.date_from} max={draftFilters.date_to || undefined} onChange={(event) => setDraftFilters((current) => ({ ...current, date_from: event.target.value }))} className={inputClass} />
                        </label>
                        <label className="text-xs font-semibold text-slate-500">
                            <span className="mb-1 block">To</span>
                            <input type="date" value={draftFilters.date_to} min={draftFilters.date_from || undefined} onChange={(event) => setDraftFilters((current) => ({ ...current, date_to: event.target.value }))} className={inputClass} />
                        </label>
                        <button type="submit" disabled={loading} className="h-10 rounded-lg bg-cPrimary600 px-4 text-sm font-semibold text-white disabled:opacity-60">Apply</button>
                        <button type="button" title="Reset to the last 30 days" onClick={resetFilters} disabled={loading} className="grid size-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-cDarkView"><RefreshCw size={15} /></button>
                    </form>
                    <button type="button" title="Export current support report" onClick={exportReport} disabled={loading} className="flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-cDarkView">
                        <ArrowDownToLine size={15} />Export CSV
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="flex min-h-64 items-center justify-center"><Loader2 className="animate-spin text-cPrimary600" /></div>
            ) : (
                <>
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
                        {stats.map(({ label, value, icon: Icon, tone }) => (
                            <div key={label} className={`${card} p-5`}>
                                <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={20} /></div>
                                <p className="text-xs text-slate-500">{label}</p>
                                <p className="mt-0.5 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
                            </div>
                        ))}
                    </div>

                    <div className="grid gap-5 xl:grid-cols-2">
                        <BreakdownCard title="Tickets by status" items={Object.entries(data.by_status || {}).map(([name, count]) => ({ name: labelize(name), count }))} total={statusTotal} color="bg-violet-500" />
                        <BreakdownCard title="Tickets by category" items={data.by_category || []} total={categoryTotal} color="bg-blue-500" />
                    </div>

                    <section className={card}>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                            <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white"><Users size={16} />Staff performance</h2>
                            <span className="text-xs text-slate-400">Based on tickets resolved by each staff member</span>
                        </div>
                        <div className="divide-y divide-slate-50 dark:divide-slate-800">
                            {(data.staff_performance || []).map((staff, index) => (
                                <div key={staff.id} className="flex items-center gap-3 px-5 py-4">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">{index + 1}</span>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-slate-900 dark:text-white">{staff.name}</p>
                                        <p className="text-xs text-slate-400">Average resolution: {staff.avg_resolution_hours} hrs</p>
                                    </div>
                                    <span className="text-sm font-bold text-emerald-600">{staff.resolved} resolved</span>
                                </div>
                            ))}
                            {(data.staff_performance || []).length === 0 && <p className="px-5 py-10 text-center text-sm text-slate-400">No staff-resolved tickets in this period.</p>}
                        </div>
                    </section>
                </>
            )}
        </div>
    );
}

function BreakdownCard({ title, items, total, color }) {
    return (
        <section className={card}>
            <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800"><h2 className="font-bold text-slate-900 dark:text-white">{title}</h2></div>
            <div className="space-y-3 p-5">
                {items.map((item) => {
                    const count = Number(item.count || 0);
                    const percent = total > 0 ? Math.round((count / total) * 100) : 0;
                    return (
                        <div key={item.name}>
                            <div className="mb-1 flex items-center justify-between text-sm">
                                <span className="text-slate-600 dark:text-slate-300">{item.name}</span>
                                <span className="font-bold">{count} <span className="text-xs font-normal text-slate-400">({percent}%)</span></span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%` }} /></div>
                        </div>
                    );
                })}
                {items.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No ticket data available.</p>}
            </div>
        </section>
    );
}

function dateValue(date) {
    const local = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
    return local.toISOString().slice(0, 10);
}