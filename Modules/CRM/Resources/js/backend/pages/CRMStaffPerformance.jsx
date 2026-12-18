import { useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, Clock3, Search, UserRoundCheck, UsersRound, Wallet } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";
import { crmService } from "../services/crmService";
import { formatMoney } from "../utils/crmFormatters";

const DATE_RANGE_OPTIONS = [
    { value: "", label: "All time" },
    { value: "today", label: "Today" },
    { value: "last_7_days", label: "Last 7 days" },
    { value: "last_30_days", label: "Last 30 days" },
    { value: "last_90_days", label: "Last 90 days" },
    { value: "this_month", label: "This month" },
    { value: "custom", label: "Custom range" },
];

const SORT_OPTIONS = [
    { value: "conversion_count", label: "Converted leads" },
    { value: "conversion_rate", label: "Conversion rate" },
    { value: "leads_handled", label: "Assigned leads" },
    { value: "completed_follow_ups", label: "Completed follow-ups" },
    { value: "overdue_follow_ups", label: "Overdue follow-ups" },
    { value: "avg_conversion_days", label: "Average conversion time" },
    { value: "won_value", label: "Won lead value" },
    { value: "name", label: "Staff name" },
];

export default function CRMStaffPerformance() {
    const navigate = useNavigate();
    const [rows, setRows] = useState([]);
    const [meta, setMeta] = useState({});
    const [summary, setSummary] = useState({});
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [filters, setFilters] = useState(defaultFilters);

    const load = (currentPage = page, currentFilters = filters, signal = undefined) => {
        setLoading(true);

        crmService.staffPerformance({ ...currentFilters, page: currentPage }, signal ? { signal } : {})
            .then((response) => {
                const payload = response.data?.data || {};
                setRows(payload.items || []);
                setMeta(payload.meta || {});
                setSummary(payload.summary || {});
            })
            .catch((error) => {
                if (error.code !== "ERR_CANCELED") {
                    toastNotify.error(error.response?.data?.message || "Failed to load staff performance");
                }
            })
            .finally(() => {
                if (!signal?.aborted) setLoading(false);
            });
    };

    useEffect(() => {
        const controller = new AbortController();
        load(page, filters, controller.signal);

        return () => controller.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, filters]);

    const updateFilter = (name, value) => {
        setPage(1);
        setFilters((current) => ({
            ...current,
            [name]: value,
            ...(name === "date_range" && value !== "custom" ? { from_date: "", to_date: "" } : {}),
        }));
    };

    const submitSearch = (event) => {
        event.preventDefault();
        updateFilter("search", search.trim());
    };

    const resetFilters = () => {
        setSearch("");
        setPage(1);
        setFilters(defaultFilters());
    };

    const changePerPage = (perPage) => {
        setPage(1);
        setFilters((current) => ({ ...current, per_page: Number(perPage) }));
    };

    const rowStart = ((meta.current_page || page) - 1) * Number(filters.per_page) + 1;

    return (
        <div className="space-y-5 p-4 md:p-6">
            <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                    <Button type="button" variant="outline" size="sm" title="Back to CRM reports" onClick={() => navigate("/admin/crm/reports")}>
                        <ArrowLeft className="size-4" />
                    </Button>
                    <div>
                        <h1 className="text-2xl font-semibold text-foreground">Lead Performance by Staff</h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Compare lead ownership, outcomes, follow-up execution, conversion time, and estimated won value.
                        </p>
                    </div>
                </div>
            </header>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
                <SummaryCard icon={UsersRound} label="Staff" value={summary.staff_count} />
                <SummaryCard icon={UsersRound} label="Assigned Leads" value={summary.assigned_leads} />
                <SummaryCard icon={BadgeCheck} label="Converted" value={summary.converted_leads} />
                <SummaryCard icon={BadgeCheck} label="Conversion Rate" value={`${Number(summary.conversion_rate || 0)}%`} />
                <SummaryCard icon={Clock3} label="Overdue Follow-ups" value={summary.overdue_follow_ups} tone="text-red-600" />
                <SummaryCard icon={Wallet} label="Won Lead Value" value={formatMoney(summary.won_value)} />
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <form className="grid gap-3 lg:grid-cols-[minmax(220px,1fr)_180px_180px_140px_auto]" onSubmit={submitSearch}>
                    <label className="space-y-1.5">
                        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Search staff</span>
                        <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Name or email"
                                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                            />
                        </div>
                    </label>
                    <FilterSelect label="Date range" value={filters.date_range} options={DATE_RANGE_OPTIONS} onChange={(value) => updateFilter("date_range", value)} />
                    <FilterSelect label="Sort by" value={filters.sort_by} options={SORT_OPTIONS} onChange={(value) => updateFilter("sort_by", value)} />
                    <FilterSelect label="Direction" value={filters.sort_direction} options={[{ value: "desc", label: "Highest first" }, { value: "asc", label: "Lowest first" }]} onChange={(value) => updateFilter("sort_direction", value)} />
                    <div className="flex items-end gap-2">
                        <Button type="submit">Search</Button>
                        <Button type="button" variant="outline" onClick={resetFilters}>Reset</Button>
                    </div>
                </form>

                {filters.date_range === "custom" ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:max-w-md">
                        <DateInput label="From" value={filters.from_date} max={filters.to_date || undefined} onChange={(value) => updateFilter("from_date", value)} />
                        <DateInput label="To" value={filters.to_date} min={filters.from_date || undefined} onChange={(value) => updateFilter("to_date", value)} />
                    </div>
                ) : null}
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1160px] text-sm">
                        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <tr>
                                <th className="px-4 py-3 text-left">Rank</th>
                                <th className="px-4 py-3 text-left">Staff</th>
                                <th className="px-3 py-3 text-center">Assigned</th>
                                <th className="px-3 py-3 text-center">Open</th>
                                <th className="px-3 py-3 text-center">Converted</th>
                                <th className="px-3 py-3 text-center">Lost</th>
                                <th className="px-3 py-3 text-center">Conv. Rate</th>
                                <th className="px-3 py-3 text-center">Follow-ups</th>
                                <th className="px-3 py-3 text-center">Overdue</th>
                                <th className="px-3 py-3 text-center">Avg Days</th>
                                <th className="px-4 py-3 text-right">Won Value</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? <LoadingRows /> : rows.length === 0 ? (
                                <tr><td colSpan={11} className="px-4 py-12 text-center text-sm text-slate-500">No staff performance data found.</td></tr>
                            ) : rows.map((row, index) => (
                                <tr key={row.id} className="transition hover:bg-slate-50/70">
                                    <td className="px-4 py-3 font-medium text-slate-400">#{rowStart + index}</td>
                                    <td className="px-4 py-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                                                <UserRoundCheck className="size-4" />
                                            </span>
                                            <div className="min-w-0">
                                                <Link to={`/admin/crm/reports/staff-performance/${row.id}`} title={`View ${row.name} performance`} className="block truncate font-semibold text-sky-700 underline-offset-4 hover:underline">{row.name}</Link>
                                                <div className="truncate text-xs text-slate-500">{row.email || "-"}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <MetricCell value={row.leads_handled} />
                                    <MetricCell value={row.open_leads} />
                                    <MetricCell value={row.conversion_count} />
                                    <MetricCell value={row.lost_count} />
                                    <MetricCell value={`${row.conversion_rate}%`} strong />
                                    <MetricCell value={row.completed_follow_ups} />
                                    <MetricCell value={row.overdue_follow_ups} tone="text-red-600" />
                                    <MetricCell value={formatDays(row.avg_conversion_days)} />
                                    <td className="px-4 py-3 text-right font-semibold text-slate-800">{formatMoney(row.won_value)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <DataTablePagination
                meta={meta}
                page={page}
                setPage={setPage}
                loading={loading}
                perPage={filters.per_page}
                onPerPageChange={changePerPage}
                className="-mt-5 rounded-b border border-t-0 bg-white"
            />
        </div>
    );
}

function defaultFilters() {
    return {
        search: "",
        date_range: "",
        from_date: "",
        to_date: "",
        sort_by: "conversion_count",
        sort_direction: "desc",
        per_page: 20,
    };
}

function SummaryCard({ icon: Icon, label, tone = "text-slate-900", value }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
                    <div className={`mt-2 text-2xl font-semibold ${tone}`}>{value ?? 0}</div>
                </div>
                <span className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Icon className="size-4" /></span>
            </div>
        </div>
    );
}

function FilterSelect({ label, onChange, options, value }) {
    return (
        <label className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
            <select value={value} onChange={(event) => onChange(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100">
                {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
        </label>
    );
}

function DateInput({ label, max, min, onChange, value }) {
    return (
        <label className="space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
            <input type="date" value={value || ""} min={min} max={max} onChange={(event) => onChange(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100" />
        </label>
    );
}

function MetricCell({ strong = false, tone = "text-slate-700", value }) {
    return <td className={`px-3 py-3 text-center ${strong ? "font-semibold" : "font-medium"} ${tone}`}>{value ?? 0}</td>;
}

function LoadingRows() {
    return Array.from({ length: 5 }).map((_, index) => (
        <tr key={index}>
            <td colSpan={11} className="px-4 py-3"><div className="h-10 animate-pulse rounded-md bg-slate-100" /></td>
        </tr>
    ));
}

function formatDays(value) {
    const days = Number(value || 0);
    return `${days.toLocaleString(undefined, { maximumFractionDigits: 1 })}d`;
}
