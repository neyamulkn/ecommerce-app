import {
    AlertTriangle, ArrowRight, CheckCircle2, Clock,
    Inbox, LifeBuoy, TrendingUp, UserCheck, Users, Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toastNotify } from "@backend/utils/toast";
import { labelize, supportTicketService } from "../services/supportTicketService";

const card  = "rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-cDarkView";

function KpiCard({ icon: Icon, label, value, sub, tone = "bg-blue-50 text-blue-600" }) {
    return (
        <div className={`${card} p-5`}>
            <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={20} /></div>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-0.5 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
            {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
        </div>
    );
}

const EMPTY_DASHBOARD = {
    total: 0,
    open: 0,
    in_progress: 0,
    pending: 0,
    resolved: 0,
    urgent: 0,
    assigned_to_me: 0,
    unassigned: 0,
    by_priority: {},
    by_module: {},
    recent: [],
};
const statusCfg = { open: "bg-blue-50 text-blue-700", in_progress: "bg-violet-50 text-violet-700", pending: "bg-amber-50 text-amber-700", resolved: "bg-emerald-50 text-emerald-700", closed: "bg-slate-100 text-slate-500" };
const prioCfg   = { low: "text-slate-400", medium: "text-blue-500", high: "text-amber-500", urgent: "text-red-600" };

export default function SupportTicketDashboard() {
    const [data, setData] = useState(EMPTY_DASHBOARD);

    useEffect(() => {
        supportTicketService.dashboard()
            .then(res => setData(res.data?.data || EMPTY_DASHBOARD))
            .catch((error) => toastNotify.error(error.response?.data?.message || "Could not load support dashboard."));
    }, []);

    return (
        <div className="space-y-6">
            {/* header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Support Tickets</h1>
                    <p className="mt-1 text-sm text-slate-500">Monitor open tickets, urgent issues and team workload across all modules.</p>
                </div>
                <Link to="/admin/support-tickets/tickets" className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
                    <Inbox size={15} />View all tickets
                </Link>
            </div>

            {/* KPI row */}
            <div className="grid gap-4 sm:grid-cols-4 lg:grid-cols-4">
                <KpiCard icon={Inbox}       label="Total tickets"     value={data.total}            sub="All time"                 tone="bg-blue-50 text-blue-600"   />
                <KpiCard icon={AlertTriangle} label="Urgent open"      value={data.urgent}           sub="Needs immediate action"   tone="bg-red-50 text-red-600"     />
                <KpiCard icon={UserCheck}   label="My assigned"       value={data.assigned_to_me}   sub="Assigned to you"          tone="bg-violet-50 text-violet-600"/>
                <KpiCard icon={Users}       label="Unassigned"        value={data.unassigned}       sub="Waiting for assignment"   tone="bg-amber-50 text-amber-600" />
            </div>

            {/* status pipeline */}
            <section className={card}>
                <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                    <h2 className="font-bold text-slate-900 dark:text-white">Ticket pipeline</h2>
                    <p className="text-xs text-slate-500">{data.total} total tickets across all stages</p>
                </div>
                <div className="divide-y divide-slate-50 dark:divide-slate-800">
                    {[
                        { key: "open",        label: "Open",        count: data.open,        color: "bg-blue-500",    pct: data.total ? Math.round((data.open / data.total) * 100) : 0        },
                        { key: "in_progress", label: "In Progress", count: data.in_progress, color: "bg-violet-500",  pct: data.total ? Math.round((data.in_progress / data.total) * 100) : 0 },
                        { key: "pending",     label: "Pending",     count: data.pending,     color: "bg-amber-400",   pct: data.total ? Math.round((data.pending / data.total) * 100) : 0     },
                        { key: "resolved",    label: "Resolved",    count: data.resolved,    color: "bg-emerald-500", pct: data.total ? Math.round((data.resolved / data.total) * 100) : 0   },
                    ].map(s => (
                        <div key={s.key} className="grid grid-cols-[1fr_60px_100px] items-center gap-4 px-5 py-3">
                            <div className="flex items-center gap-2.5">
                                <span className={`h-2.5 w-2.5 rounded-full ${s.color}`} />
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{s.label}</span>
                            </div>
                            <span className="text-sm font-bold text-slate-900 dark:text-white">{s.count}</span>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div className={`h-full rounded-full ${s.color}`} style={{ width: `${s.pct}%` }} />
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* recent tickets + module breakdown */}
            <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
                {/* recent */}
                <section className={card}>
                    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                        <h2 className="font-bold text-slate-900 dark:text-white">Recent tickets</h2>
                        <Link to="/admin/support-tickets/tickets" className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">View all <ArrowRight size={13} /></Link>
                    </div>
                    <div className="divide-y divide-slate-50 dark:divide-slate-800">
                        {(data.recent || []).map(t => (
                            <div key={t.id} className="flex items-start gap-3 px-5 py-3.5">
                                <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${prioCfg[t.priority] || ""}`}>●</span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold text-slate-800 dark:text-white">{t.subject}</p>
                                    <p className="text-xs text-slate-400">{t.ticket_number} · {t.customer_name}</p>
                                </div>
                                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusCfg[t.status] || "bg-slate-100 text-slate-500"}`}>
                                    {labelize(t.status)}
                                </span>
                            </div>
                        ))}
                    </div>
                </section>

                {/* by module */}
                <section className={card}>
                    <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                        <h2 className="font-bold text-slate-900 dark:text-white">Open tickets by module</h2>
                    </div>
                    <div className="p-5 space-y-3">
                        {Object.entries(data.by_module || {}).map(([mod, count]) => {
                            const total = Object.values(data.by_module || {}).reduce((s, n) => s + n, 0);
                            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                            return (
                                <div key={mod}>
                                    <div className="mb-1 flex justify-between text-xs">
                                        <span className="font-medium text-slate-600 dark:text-slate-300">{labelize(mod)}</span>
                                        <span className="font-bold text-slate-900 dark:text-white">{count}</span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                        <div className="h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            </div>
        </div>
    );
}
