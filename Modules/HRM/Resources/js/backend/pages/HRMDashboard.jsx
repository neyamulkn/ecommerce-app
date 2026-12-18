import {
    AlertCircle,
    ArrowRight,
    CalendarCheck,
    CalendarDays,
    CalendarPlus,
    CheckCircle2,
    ClipboardCheck,
    Clock3,
    LoaderCircle,
    PartyPopper,
    Plus,
    Settings,
    UserMinus,
    UserPlus,
    Users,
    Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { formatCurrency } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { hrmService } from "../services/hrmService";

const QUICK_ACTIONS = [
    { label: "Add employee", description: "Create a staff profile", icon: UserPlus, path: "/admin/hrm/employees/create", permission: "hrm-employees-create", tone: "bg-indigo-50 text-indigo-700" },
    { label: "Mark attendance", description: "Update today's records", icon: ClipboardCheck, path: "/admin/hrm/attendance?tab=daily", permission: "hrm-attendance", tone: "bg-cyan-50 text-cyan-700" },
    { label: "Add leave", description: "Record or review leave", icon: CalendarPlus, path: "/admin/hrm/leave", permission: "hrm-leave", tone: "bg-emerald-50 text-emerald-700" },
    { label: "Run payroll", description: "Prepare monthly payroll", icon: Wallet, path: "/admin/hrm/payroll", permission: "hrm-payroll", tone: "bg-violet-50 text-violet-700" },
    { label: "Create holiday", description: "Add a company holiday", icon: PartyPopper, path: "/admin/hrm/holidays?action=create", permission: "hrm-holidays", tone: "bg-rose-50 text-rose-700" },
];

const ACTION_PERMISSIONS = {
    pending_leave: "hrm-requests",
    attendance_corrections: "hrm-requests",
    missing_checkout: "hrm-attendance",
    probation_ending: "hrm-employees",
    contract_ending: "hrm-employees",
    document_expiry: "hrm-employees",
    payroll_pending: "hrm-payroll",
    salary_advance_pending: "hrm-payroll",
};

export default function HRMDashboard() {
    const navigate = useNavigate();
    const can = useCan();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        hrmService.dashboard()
            .then((response) => setData(response.data?.data || null))
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load dashboard"))
            .finally(() => setLoading(false));
    }, []);

    if (loading) {
        return (
            <div className="flex min-h-96 items-center justify-center">
                <div className="text-center">
                    <LoaderCircle className="mx-auto animate-spin text-cPrimary600" size={28} />
                    <p className="mt-3 text-sm text-slate-500">Preparing your HR overview...</p>
                </div>
            </div>
        );
    }

    const summary = data?.summary || {};
    const actions = (data?.action_required || []).filter((item) => Number(item.count) > 0 && can(ACTION_PERMISSIONS[item.key]));
    const quickActions = QUICK_ACTIONS.filter((action) => can(action.permission));
    const activeEmployees = Number(summary.active_employees || 0);
    const attendanceRecorded = Number(summary.present_today || 0) + Number(summary.absent_today || 0) + Number(summary.on_leave_today || 0);
    const attendanceRate = activeEmployees ? Math.min(100, Math.round((Number(summary.present_today || 0) / activeEmployees) * 100)) : 0;

    return (
        <div className="space-y-6 p-1 md:p-2">
            <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cPrimary600">People operations</p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">Good day, HR team</h1>
                    <p className="mt-1 text-sm text-slate-500">Here is what is happening across your workforce today.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {can("hrm-settings") ? (
                        <Button type="button" variant="outline" className="gap-2" onClick={() => navigate("/admin/hrm/settings")}>
                            <Settings size={16} /> HRM settings
                        </Button>
                    ) : null}
                    {can("hrm-employees-create") ? (
                        <Button type="button" className="gap-2" onClick={() => navigate("/admin/hrm/employees/create")}>
                            <Plus size={16} /> Add employee
                        </Button>
                    ) : null}
                </div>
            </header>

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard icon={Users} label="Active workforce" value={activeEmployees} helper={`${summary.total_employees || 0} total employee records`} tone="indigo" onClick={can("hrm-employees") ? () => navigate("/admin/hrm/employees?status=active") : null} />
                <MetricCard icon={CalendarCheck} label="Present today" value={summary.present_today || 0} helper={`${attendanceRate}% of active workforce`} tone="emerald" onClick={can("hrm-attendance") ? () => navigate("/admin/hrm/attendance?tab=daily") : null} />
                <MetricCard icon={AlertCircle} label="Pending requests" value={summary.pending_requests || 0} helper={actions.length ? `${actions.length} areas need attention` : "Nothing waiting for review"} tone="amber" onClick={can("hrm-requests") ? () => navigate("/admin/hrm/requests") : null} />
                <MetricCard icon={Wallet} label="Monthly payroll" value={formatCurrency(summary.current_month_payroll || 0)} helper={payrollLabel(summary.current_month_payroll_status)} tone="violet" onClick={can("hrm-payroll") ? () => navigate("/admin/hrm/payroll") : null} />
            </section>

            <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.65fr)]">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                        <div>
                            <h2 className="font-semibold text-slate-900">Today at a glance</h2>
                            <p className="mt-0.5 text-xs text-slate-500">Live workforce and attendance position</p>
                        </div>
                        <Button type="button" variant="ghost" size="sm" className="gap-1 text-cPrimary600" onClick={() => navigate("/admin/hrm/attendance?tab=daily")}>
                            View attendance <ArrowRight size={14} />
                        </Button>
                    </div>
                    <div className="grid gap-px bg-slate-100 sm:grid-cols-2 lg:grid-cols-3">
                        <Snapshot icon={CheckCircle2} label="Present" value={summary.present_today} tone="text-emerald-600 bg-emerald-50" />
                        <Snapshot icon={Clock3} label="Late arrivals" value={summary.late_today} tone="text-amber-600 bg-amber-50" />
                        <Snapshot icon={UserMinus} label="Absent" value={summary.absent_today} tone="text-rose-600 bg-rose-50" />
                        <Snapshot icon={CalendarDays} label="On leave" value={summary.on_leave_today} tone="text-sky-600 bg-sky-50" />
                        <Snapshot icon={UserPlus} label="Joined this month" value={summary.new_joiners} tone="text-indigo-600 bg-indigo-50" />
                        <Snapshot icon={UserMinus} label="Left this month" value={summary.resigned_employees} tone="text-slate-600 bg-slate-100" />
                    </div>
                    <div className="px-5 py-4">
                        <div className="mb-2 flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-600">Attendance coverage</span>
                            <span className="text-slate-500">{attendanceRecorded} of {activeEmployees} employees recorded</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-cPrimary600 transition-all" style={{ width: `${activeEmployees ? Math.min(100, Math.round((attendanceRecorded / activeEmployees) * 100)) : 0}%` }} />
                        </div>
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
                        <div>
                            <h2 className="font-semibold text-slate-900">Action required</h2>
                            <p className="mt-0.5 text-xs text-slate-500">Items that need an admin decision</p>
                        </div>
                        {actions.length ? <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">{actions.reduce((total, item) => total + Number(item.count || 0), 0)}</span> : null}
                    </div>
                    {actions.length ? (
                        <div className="divide-y divide-slate-100 px-2 py-1">
                            {actions.slice(0, 6).map((item) => (
                                <button key={item.key} type="button" onClick={() => navigate(item.link)} className="group flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition hover:bg-slate-50">
                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600"><AlertCircle size={17} /></span>
                                    <span className="min-w-0 flex-1 text-sm font-medium text-slate-700 group-hover:text-slate-900">{item.label}</span>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">{item.count}</span>
                                    <ArrowRight className="text-slate-300 group-hover:text-cPrimary600" size={15} />
                                </button>
                            ))}
                        </div>
                    ) : (
                        <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
                            <span className="flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 size={24} /></span>
                            <p className="mt-3 font-semibold text-slate-800">You are all caught up</p>
                            <p className="mt-1 text-sm text-slate-500">No HR items need attention right now.</p>
                        </div>
                    )}
                </div>
            </section>

            <section>
                <div className="mb-3">
                    <h2 className="font-semibold text-slate-900">Quick actions</h2>
                    <p className="text-xs text-slate-500">Common tasks for the HR team</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                    {quickActions.map((action) => {
                        const Icon = action.icon;
                        return (
                            <button key={action.label} type="button" onClick={() => navigate(action.path)} className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-cPrimary200 hover:shadow-md">
                                <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${action.tone}`}><Icon size={20} /></span>
                                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">{action.label}</span><span className="mt-0.5 block text-xs text-slate-500">{action.description}</span></span>
                                <ArrowRight className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-cPrimary600" size={16} />
                            </button>
                        );
                    })}
                </div>
            </section>
        </div>
    );
}

function MetricCard({ icon: Icon, label, value, helper, tone, onClick }) {
    const tones = {
        indigo: "bg-indigo-50 text-indigo-700",
        emerald: "bg-emerald-50 text-emerald-700",
        amber: "bg-amber-50 text-amber-700",
        violet: "bg-violet-50 text-violet-700",
    };

    return (
        <button type="button" onClick={onClick || undefined} disabled={!onClick} className={`group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition ${onClick ? "hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md" : "cursor-default"}`}>
            <div className="flex items-start justify-between gap-3">
                <span className={`flex size-10 items-center justify-center rounded-xl ${tones[tone]}`}><Icon size={20} /></span>
                {onClick ? <ArrowRight className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-cPrimary600" size={16} /> : null}
            </div>
            <p className="mt-4 text-sm font-medium text-slate-500">{label}</p>
            <p className="mt-1 truncate text-2xl font-bold tabular-nums text-slate-900" title={String(value)}>{value}</p>
            <p className="mt-1 truncate text-xs text-slate-500">{helper}</p>
        </button>
    );
}

function Snapshot({ icon: Icon, label, value = 0, tone }) {
    return (
        <div className="flex items-center gap-3 bg-white p-5">
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon size={19} /></span>
            <div><p className="text-2xl font-bold tabular-nums text-slate-900">{value || 0}</p><p className="text-xs text-slate-500">{label}</p></div>
        </div>
    );
}

function payrollLabel(status) {
    if (!status) return "Not generated yet";
    return `Status: ${String(status).replaceAll("_", " ")}`;
}
