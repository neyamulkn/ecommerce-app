import { CalendarDays, Download } from "lucide-react";

/* ── Shared badge ──────────────────────────────────────────── */
const badgeTones = {
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    blue:    "bg-blue-50 text-blue-700 ring-blue-600/20",
    amber:   "bg-amber-50 text-amber-700 ring-amber-600/20",
    rose:    "bg-rose-50 text-rose-700 ring-rose-600/20",
    violet:  "bg-violet-50 text-violet-700 ring-violet-600/20",
    slate:   "bg-slate-100 text-slate-600 ring-slate-500/20",
    sky:     "bg-sky-50 text-sky-700 ring-sky-600/20",
    teal:    "bg-teal-50 text-teal-700 ring-teal-600/20",
};
export function RBadge({ children, tone = "slate" }) {
    return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${badgeTones[tone] || badgeTones.slate}`}>{children}</span>;
}

/* ── Page header ───────────────────────────────────────────── */
export function ReportHeader({ eyebrow, title, description, period = true, onExport }) {
    return (
        <header className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-widest text-blue-600">{eyebrow}</p>
                <h1 className="text-2xl font-bold text-slate-950">{title}</h1>
                <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">{description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                {period && (
                    <button title="Select period" className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                        <CalendarDays size={15} />Jun 2026
                    </button>
                )}
                <button title="Export report" className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800">
                    <Download size={15} />Export
                </button>
            </div>
        </header>
    );
}

/* ── KPI card ──────────────────────────────────────────────── */
export function KpiCard({ icon: Icon, label, value, change, changeLabel, tone = "bg-blue-50 text-blue-600" }) {
    const isPositive = !String(change).startsWith("-");
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon size={20} /></div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-950">{value}</p>
            {change && (
                <p className={`mt-1 flex items-center gap-1 text-xs font-semibold ${isPositive ? "text-emerald-600" : "text-rose-600"}`}>
                    {isPositive ? "▲" : "▼"} {change} <span className="font-normal text-slate-400">{changeLabel}</span>
                </p>
            )}
        </div>
    );
}

/* ── Progress bar ──────────────────────────────────────────── */
export function RBar({ value, color = "bg-blue-500", height = "h-2" }) {
    return (
        <div className={`${height} overflow-hidden rounded-full bg-slate-100`}>
            <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
        </div>
    );
}

/* ── Section card ──────────────────────────────────────────── */
export function Section({ title, subtitle, action, children, className = "" }) {
    return (
        <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
            {(title || action) && (
                <div className="flex items-start justify-between border-b border-slate-100 px-5 py-4">
                    <div>
                        {title && <h2 className="font-bold text-slate-900">{title}</h2>}
                        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
                    </div>
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}

/* ── Simple bar chart ──────────────────────────────────────── */
export function BarChart({ data, valueKey, labelKey, color = "bg-blue-500", unit = "", height = 160 }) {
    const max = Math.max(...data.map(d => d[valueKey]));
    return (
        <div className="flex items-end gap-2" style={{ height: `${height}px` }}>
            {data.map((d, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] font-bold text-slate-600">{unit}{d[valueKey]}</span>
                    <div className={`w-full rounded-t-md ${color}`} style={{ height: `${(d[valueKey] / max) * (height - 30)}px` }} />
                    <span className="text-[10px] text-slate-400">{d[labelKey]}</span>
                </div>
            ))}
        </div>
    );
}

/* ── Shared layout wrapper ─────────────────────────────────── */
export function ReportPage({ children }) {
    return <div className="min-h-screen bg-slate-50 p-4 md:p-6">{children}</div>;
}

export const panel = "rounded-2xl border border-slate-200 bg-white shadow-sm";
