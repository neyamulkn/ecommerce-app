import {
    ArrowLeft,
    BadgeCheck,
    BriefcaseBusiness,
    Clock3,
    Gauge,
    UserRoundCheck,
    Wallet,
    XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import { formatDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { crmService } from "../services/crmService";
import { formatMoney, label } from "../utils/crmFormatters";

const DATE_RANGE_OPTIONS = [
    { value: "today", label: "Today" },
    { value: "last_7_days", label: "Last 7 days" },
    { value: "last_30_days", label: "Last 30 days" },
    { value: "last_90_days", label: "Last 90 days" },
    { value: "this_month", label: "This month" },
    { value: "custom", label: "Custom range" },
];

const LEAD_SCOPES = [
    { value: "active", label: "Active", countKey: "active_leads" },
    { value: "converted", label: "Converted", countKey: "converted_leads" },
    { value: "lost", label: "Lost", countKey: "lost_leads" },
];

export default function CRMStaffPerformanceDetails() {
    const { user } = useAuth();
    const can = useCan();
    const navigate = useNavigate();
    const { staffId } = useParams();
    const [data, setData] = useState({});
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [filters, setFilters] = useState(defaultFilters);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);

        crmService.staffPerformanceDetails(staffId, { ...filters, page }, { signal: controller.signal })
            .then((response) => setData(response.data?.data || {}))
            .catch((error) => {
                if (error.code !== "ERR_CANCELED") {
                    toastNotify.error(error.response?.data?.message || "Failed to load staff lead performance");
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [filters, page, staffId]);

    const summary = data.summary || {};
    const staff = data.staff || {};
    const leads = data.leads?.items || [];
    const meta = data.leads?.meta || {};
    const filterFields = [
        { name: "date_range", type: "select", placeholder: "Created Date: All Time", options: DATE_RANGE_OPTIONS, showInToolbar: true },
        ...(filters.date_range === "custom" ? [
            { name: "from_date", type: "date", placeholder: "From", max: filters.to_date || undefined, showInToolbar: true },
            { name: "to_date", type: "date", placeholder: "To", min: filters.from_date || undefined, showInToolbar: true },
        ] : []),
    ];
    const updateFilters = (next) => {
        setPage(1);
        setFilters((current) => {
            const value = typeof next === "function" ? next(current) : next;
            return { ...value, ...(value.date_range !== "custom" ? { from_date: "", to_date: "" } : {}) };
        });
    };

    const updateFilter = (name, value) => {
        setPage(1);
        setFilters((current) => ({
            ...current,
            [name]: value,
            ...(name === "date_range" && value !== "custom" ? { from_date: "", to_date: "" } : {}),
        }));
    };

    return (
        <div className="space-y-5">
            <header className="flex min-w-0 flex-wrap items-start gap-3">
                <Button type="button" variant="outline" size="sm" title="Back to staff performance" onClick={() => navigate("/admin/crm/reports/staff-performance")}>
                    <ArrowLeft className="size-4" />
                </Button>
                <div className="min-w-0 flex-1">
                    <h1 className="truncate text-2xl font-semibold text-foreground">{staff.name || "Staff Lead Performance"}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {staff.email ? `${staff.email} · ` : ""}Assigned leads, follow-ups, and results.
                    </p>
                </div>
                {staff.id && (can("user-list") || Number(user?.id) === Number(staff.id)) ? (
                    <Button asChild variant="outline" size="sm" className="ml-auto shrink-0">
                        <Link to={`/admin/profile/${staff.id}`} title="View staff profile">View Profile</Link>
                    </Button>
                ) : null}
            </header>

            <div>
                <DataTableFilters title="Lead Performance" fields={filterFields} filters={filters} setFilters={updateFilters} variant="dropdown" manual={false} className="rounded-xl border-b" onReset={() => { setPage(1); setFilters(defaultFilters()); }} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                <SummaryCard icon={BriefcaseBusiness} label="Assigned Leads" value={summary.assigned_leads} />
                <SummaryCard icon={BadgeCheck} label="Converted" value={summary.converted_leads} tone="text-emerald-600" />
                <SummaryCard icon={XCircle} label="Lost" value={summary.lost_leads} tone="text-rose-600" />
                <SummaryCard icon={Gauge} label="Conversion Rate" value={`${Number(summary.conversion_rate || 0)}%`} />
                <SummaryCard icon={Clock3} label="Overdue Follow-ups" value={summary.overdue_follow_ups} tone="text-red-600" />
                <SummaryCard icon={Wallet} label="Won Lead Value" value={formatMoney(summary.won_value)} />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <BreakdownCard title="Lead Status" items={data.breakdowns?.status} />
                <BreakdownCard title="Lead Source" items={data.breakdowns?.source} />
                <BreakdownCard title="Priority" items={data.breakdowns?.priority} />
            </div>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 pt-4">
                    <div className="flex gap-1">
                        {LEAD_SCOPES.map((scope) => (
                            <button
                                key={scope.value}
                                type="button"
                                onClick={() => updateFilter("lead_scope", scope.value)}
                                className={`border-b-2 px-3 pb-3 text-sm font-medium transition ${filters.lead_scope === scope.value ? "border-sky-500 text-sky-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                            >
                                {scope.label} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs">{summary[scope.countKey] || 0}</span>
                            </button>
                        ))}
                    </div>
                    <div className="pb-3 text-xs text-slate-500">
                        Completed follow-ups: <strong className="text-slate-700">{summary.completed_follow_ups || 0}</strong>
                        <span className="mx-2">·</span>
                        Avg conversion: <strong className="text-slate-700">{formatDays(summary.avg_conversion_days)}</strong>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[980px] text-sm">
                        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <tr>
                                <th className="px-4 py-3 text-left">Lead</th>
                                <th className="px-3 py-3 text-left">Status</th>
                                <th className="px-3 py-3 text-left">Priority</th>
                                <th className="px-3 py-3 text-left">Source</th>
                                <th className="px-3 py-3 text-right">Value</th>
                                <th className="px-3 py-3 text-left">{filters.lead_scope === "lost" ? "Lost Reason" : "Follow-up"}</th>
                                <th className="px-3 py-3 text-left">Created</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? <LoadingRows /> : leads.length === 0 ? (
                                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">No {filters.lead_scope} leads found for this period.</td></tr>
                            ) : leads.map((lead) => (
                                <tr key={lead.id} className="transition hover:bg-slate-50/70">
                                    <td className="px-4 py-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600"><UserRoundCheck className="size-4" /></span>
                                            <div className="min-w-0">
                                                <Link to={`/admin/crm/leads/${lead.id}`} title={`View ${lead.name || "lead"} details`} className="block truncate font-semibold text-sky-700 underline-offset-4 hover:underline">{lead.name || "Unnamed lead"}</Link>
                                                <div className="truncate text-xs text-slate-500">{lead.lead_code || lead.email || "-"}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-3 py-3"><Badge value={lead.status} /></td>
                                    <td className="px-3 py-3"><Badge value={lead.priority} neutral /></td>
                                    <td className="px-3 py-3 text-slate-600">{label(lead.source) || "-"}</td>
                                    <td className="px-3 py-3 text-right font-semibold text-slate-800">{formatMoney(lead.estimated_deal_value)}</td>
                                    <td className="max-w-[220px] truncate px-3 py-3 text-slate-600">{filters.lead_scope === "lost" ? lead.lost_reason || "-" : formatDate(lead.follow_up_at)}</td>
                                    <td className="px-3 py-3 text-slate-600">{formatDate(lead.created_at)}</td>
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
                onPerPageChange={(value) => updateFilter("per_page", Number(value))}
                className="-mt-5 rounded-b border border-t-0 bg-white"
            />
        </div>
    );
}

function defaultFilters() {
    return { date_range: "", from_date: "", to_date: "", lead_scope: "active", per_page: 10 };
}

function SummaryCard({ icon: Icon, label: cardLabel, tone = "text-slate-900", value }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{cardLabel}</div>
                    <div className={`mt-2 text-2xl font-semibold ${tone}`}>{value ?? 0}</div>
                </div>
                <span className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Icon className="size-4" /></span>
            </div>
        </div>
    );
}

function BreakdownCard({ items = [], title }) {
    const total = items.reduce((sum, item) => sum + Number(item.total || 0), 0);

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-slate-900">{title}</h2>
            <div className="mt-3 space-y-3">
                {items.length === 0 ? <p className="py-4 text-sm text-slate-500">No data available.</p> : items.slice(0, 6).map((item) => {
                    const percent = total > 0 ? (Number(item.total || 0) / total) * 100 : 0;

                    return (
                        <div key={item.name}>
                            <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                                <span className="truncate text-slate-600">{label(item.name)}</span>
                                <strong className="text-slate-800">{item.total}</strong>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-500" style={{ width: `${percent}%` }} /></div>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

function Badge({ neutral = false, value }) {
    return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${neutral ? "bg-slate-100 text-slate-700" : "bg-sky-50 text-sky-700"}`}>{label(value) || "-"}</span>;
}

function LoadingRows() {
    return Array.from({ length: 5 }).map((_, index) => (
        <tr key={index}><td colSpan={7} className="px-4 py-3"><div className="h-10 animate-pulse rounded-md bg-slate-100" /></td></tr>
    ));
}

function formatDays(value) {
    const days = Number(value || 0);
    return `${days.toLocaleString(undefined, { maximumFractionDigits: 1 })} days`;
}
