import {
    AlertTriangle,
    ArrowDownToLine,
    CalendarDays,
    ChevronDown,
    Clock,
    Filter,
    History,
    RefreshCw,
    Search,
    Users,
    X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import ActivityLogDetailsDialog from "@backend/components/activity/ActivityLogDetailsDialog";
import ActivityLogFeed from "@backend/components/activity/ActivityLogFeed";
import { labelizeActivity } from "@backend/components/activity/activityPresentation";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { activityLogService } from "@backend/services/activityLogService";
import { getAdminCalendarDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

const EMPTY_META = { current_page: 1, last_page: 1, per_page: 20, total: 0, from: null, to: null };
const EMPTY_STATS = { total: 0, today: 0, alerts: 0, active_users: 0 };
const EMPTY_OPTIONS = { modules: [], types: [], users: [] };

const DATE_FILTERS = [
    { value: "all", label: "All time" },
    { value: "today", label: "Today" },
    { value: "yesterday", label: "Yesterday" },
    { value: "3", label: "Last 3 days" },
    { value: "7", label: "Last 7 days" },
];

function localDate(date) {
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function dateParams(filter) {
    if (filter === "all" || filter === "custom") return {};

    const today = getAdminCalendarDate();
    const from = new Date(today);

    if (filter === "yesterday") {
        from.setDate(from.getDate() - 1);
        return { date_from: localDate(from), date_to: localDate(from) };
    }

    if (filter !== "today") from.setDate(from.getDate() - (Number(filter) - 1));

    return { date_from: localDate(from), date_to: localDate(today) };
}

export default function ActivityLogs() {
    const [searchParams, setSearchParams] = useSearchParams();
    const initialDateRange = {
        date_from: searchParams.get("date_from") || undefined,
        date_to: searchParams.get("date_to") || undefined,
    };
    const [logs, setLogs] = useState([]);
    const [meta, setMeta] = useState(EMPTY_META);
    const [stats, setStats] = useState(EMPTY_STATS);
    const [options, setOptions] = useState(EMPTY_OPTIONS);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);
    const [selectedLog, setSelectedLog] = useState(null);
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [moduleKey, setModuleKey] = useState("");
    const [type, setType] = useState("");
    const [severity, setSeverity] = useState("");
    const [userId, setUserId] = useState(() => searchParams.get("user_id") || "");
    const [urlDateRange, setUrlDateRange] = useState(initialDateRange);
    const [dateFilter, setDateFilter] = useState(() => initialDateRange.date_from || initialDateRange.date_to ? "custom" : "all");
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(20);
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        const timeout = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
        return () => window.clearTimeout(timeout);
    }, [search]);

    const requestParams = useMemo(() => ({
        search: debouncedSearch || undefined,
        module_key: moduleKey || undefined,
        type: type || undefined,
        severity: severity || undefined,
        user_id: userId || undefined,
        ...(dateFilter === "custom" ? urlDateRange : dateParams(dateFilter)),
    }), [debouncedSearch, moduleKey, type, severity, userId, dateFilter, urlDateRange]);

    const loadLogs = useCallback(async (signal) => {
        void refreshKey;
        setLoading(true);
        try {
            const response = await activityLogService.list({ ...requestParams, page, per_page: perPage }, { signal });
            setLogs(response.data || []);
            setMeta(response.meta || EMPTY_META);
        } catch (error) {
            if (error.code !== "ERR_CANCELED") toastNotify.error(error.response?.data?.message || "Failed to load activity logs.");
        } finally {
            if (!signal.aborted) setLoading(false);
        }
    }, [requestParams, page, perPage, refreshKey]);

    const loadSummary = useCallback(async (signal) => {
        void refreshKey;
        try {
            const response = await activityLogService.summary({ signal });
            setStats(response.stats || EMPTY_STATS);
            setOptions(response.options || EMPTY_OPTIONS);
        } catch (error) {
            if (error.code !== "ERR_CANCELED") toastNotify.error(error.response?.data?.message || "Failed to load activity log summary.");
        }
    }, [refreshKey]);

    useEffect(() => {
        const controller = new AbortController();
        loadLogs(controller.signal);
        return () => controller.abort();
    }, [loadLogs]);

    useEffect(() => {
        const controller = new AbortController();
        loadSummary(controller.signal);
        return () => controller.abort();
    }, [loadSummary]);

    useEffect(() => {
        setPage(1);
        setSelectedLog(null);
    }, [debouncedSearch, moduleKey, type, severity, userId, dateFilter, perPage]);

    const hasFilters = Boolean(search || moduleKey || type || severity || userId || dateFilter !== "all");

    const clearFilters = () => {
        setSearch("");
        setDebouncedSearch("");
        setModuleKey("");
        setType("");
        setSeverity("");
        setUserId("");
        setDateFilter("all");
        setUrlDateRange({});
        setSearchParams({}, { replace: true });
    };

    const exportLogs = async () => {
        setExporting(true);
        try {
            await activityLogService.export(requestParams);
            toastNotify.success("Activity logs exported successfully.");
            setRefreshKey((value) => value + 1);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to export activity logs.");
        } finally {
            setExporting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50">
            <div className="bg-slate-950 px-4 py-5 md:px-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <div className="mb-1 flex items-center gap-2.5">
                            <History size={20} className="text-slate-400" />
                            <h1 className="text-xl font-bold text-white">Activity Logs</h1>
                        </div>
                        <p className="text-sm text-slate-400">Investigate user actions and system events across every module.</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button type="button" title="Export filtered logs" disabled={exporting || loading} onClick={exportLogs} className="flex items-center gap-1.5 rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-600 disabled:opacity-50">
                            <ArrowDownToLine size={13} /> {exporting ? "Exporting…" : "Export"}
                        </button>
                    </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                        ["Total events", stats.total, "text-white", History],
                        ["Today", stats.today, "text-emerald-400", Clock],
                        ["Security alerts", stats.alerts, "text-rose-400", AlertTriangle],
                        ["Active users", stats.active_users, "text-sky-400", Users],
                    ].map(([label, value, color, Icon]) => (
                        <div key={label} className="rounded-xl bg-slate-900 px-4 py-3">
                            <div className="flex items-center justify-between"><p className="text-xs text-slate-500">{label}</p><Icon size={13} className={color} /></div>
                            <p className={`mt-1 text-2xl font-bold ${color}`}>{Number(value).toLocaleString()}</p>
                        </div>
                    ))}
                </div>
            </div>

            <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3 shadow-sm md:px-6">
                <div className="flex flex-wrap items-center gap-2">
                    <label className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search events, actors, IP or request ID…" className="h-9 w-72 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-sm outline-none focus:border-slate-400 focus:bg-white" />
                    </label>

                    <div className="relative">
                        <CalendarDays className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                        <select value={dateFilter} onChange={(event) => { setDateFilter(event.target.value); setUrlDateRange({}); }} className="h-9 appearance-none rounded-lg border border-slate-200 bg-white pl-7 pr-7 text-sm outline-none">
                            {dateFilter === "custom" ? <option value="custom">Selected period</option> : null}
                            {DATE_FILTERS.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                    </div>

                    <div className="relative">
                        <Filter className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                        <select value={moduleKey} onChange={(event) => setModuleKey(event.target.value)} className="h-9 appearance-none rounded-lg border border-slate-200 bg-white pl-7 pr-7 text-sm outline-none">
                            <option value="">All modules</option>
                            {options.modules.map((module) => <option key={module} value={module}>{labelizeActivity(module)}</option>)}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                    </div>

                    <select value={type} onChange={(event) => setType(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none">
                        <option value="">All actions</option>
                        {options.types.map((item) => <option key={item} value={item}>{labelizeActivity(item)}</option>)}
                    </select>

                    <select value={severity} onChange={(event) => setSeverity(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none">
                        <option value="">All severity</option>
                        <option value="info">Info</option>
                        <option value="warning">Warning</option>
                        <option value="critical">Critical</option>
                    </select>

                    <select value={userId} onChange={(event) => setUserId(event.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none">
                        <option value="">All users</option>
                        {options.users.map((user) => <option key={user.value} value={user.value}>{user.label}</option>)}
                    </select>

                    {hasFilters ? (
                        <button type="button" title="Clear filters" onClick={clearFilters} className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-100">
                            <X size={12} /> Clear
                        </button>
                    ) : null}

                    <div className="ml-auto text-xs text-slate-500">{meta.total.toLocaleString()} event{meta.total === 1 ? "" : "s"} found</div>
                </div>
            </div>

            <div className="p-4 md:p-6">
                {loading && logs.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500"><RefreshCw className="mx-auto mb-3 animate-spin" /> Loading activity logs…</div>
                ) : logs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center">
                        <History size={36} className="mx-auto mb-3 text-slate-300" />
                        <p className="font-medium text-slate-500">No activity log entries match your filters.</p>
                        {hasFilters ? <button type="button" onClick={clearFilters} className="mt-4 text-sm font-semibold text-slate-600 hover:underline">Clear all filters</button> : null}
                    </div>
                ) : (
                    <div className={`space-y-6 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
                        <ActivityLogFeed logs={logs} onSelect={setSelectedLog} />
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                            <DataTablePagination type="paginate" meta={meta} page={page} setPage={setPage} loading={loading} perPage={perPage} onPerPageChange={setPerPage} perPageOptions={[20, 50, 100]} />
                        </div>
                    </div>
                )}
            </div>

            <ActivityLogDetailsDialog log={selectedLog} onClose={() => setSelectedLog(null)} />
        </div>
    );
}
