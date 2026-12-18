import { ArrowRight } from "lucide-react";

/**
 * Shared page chrome for HRM screens — header, card, empty-state, and icon-chip
 * primitives matching the HRM Dashboard's visual language (rounded-2xl,
 * shadow-sm, tone-colored icon chips). Kept here instead of duplicated across
 * ~20 HRM pages/tabs.
 */
export function PageHeader({ eyebrow, title, description, actions }) {
    return (
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
                {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cPrimary600">{eyebrow}</p> : null}
                <h1 className="mt-1 text-2xl font-bold text-slate-900">{title}</h1>
                {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </header>
    );
}

export function Card({ className = "", children }) {
    return <div className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</div>;
}

export function CardHeader({ title, description, action }) {
    return (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
                <h2 className="font-semibold text-slate-900">{title}</h2>
                {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
            </div>
            {action}
        </div>
    );
}

export function IconChip({ icon: Icon, tone = "bg-slate-100 text-slate-600", iconSize = 18 }) {
    return <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone}`}><Icon size={iconSize} /></span>;
}

export function EmptyState({ icon: Icon, title, description, action }) {
    return (
        <div className="flex min-h-52 flex-col items-center justify-center px-6 py-10 text-center">
            {Icon ? <span className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400"><Icon size={22} /></span> : null}
            <p className="mt-3 font-semibold text-slate-800">{title}</p>
            {description ? <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p> : null}
            {action ? <div className="mt-4">{action}</div> : null}
        </div>
    );
}

export function NavRow({ onClick, children, className = "" }) {
    return (
        <button type="button" onClick={onClick} className={`group flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition hover:bg-slate-50 ${className}`}>
            {children}
            <ArrowRight className="ml-auto shrink-0 text-slate-300 group-hover:text-cPrimary600" size={15} />
        </button>
    );
}

export function Pill({ tone = "bg-slate-100 text-slate-600", children }) {
    return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${tone}`}>{children}</span>;
}
