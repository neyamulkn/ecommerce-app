import { CircleHelp } from "lucide-react";

import ClipboardCopyButton from "@backend/components/ui/clipboard-copy-button";
import { cn } from "@backend/lib/utils";

export function Notice({ type = "info", children }) {
    const tones = {
        danger: "border-red-200 bg-red-50 text-red-700",
        success: "border-emerald-200 bg-emerald-50 text-emerald-700",
        warning: "border-amber-200 bg-amber-50 text-amber-800",
        info: "border-sky-200 bg-sky-50 text-sky-800",
    };

    return <div className={cn("rounded-lg border px-4 py-3 text-sm", tones[type] || tones.info)}>{children}</div>;
}

export function Panel({ title, action, children }) {
    return (
        <section className="rounded-lg border bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
                <h2 className="text-base font-semibold text-slate-900">{title}</h2>
                {action}
            </div>
            <div className="p-5">{children}</div>
        </section>
    );
}

export function CopyBlock({ label, value }) {
    return (
        <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950 text-white">
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
                <span className="text-xs font-semibold capitalize text-slate-300">{label}</span>
                <ClipboardCopyButton
                    text={value}
                    className="text-xs font-medium text-slate-300 hover:text-white"
                />
            </div>
            <pre className="overflow-auto p-3 text-xs">{value}</pre>
        </div>
    );
}

function HelpIcon({ text }) {
    if (!text) return null;

    return (
        <span className="group relative inline-flex">
            <CircleHelp className="h-4 w-4 cursor-help text-slate-400 transition-colors group-hover:text-sky-600" />
            <span className="pointer-events-none absolute left-1/2 top-6 z-20 hidden w-64 -translate-x-1/2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-normal leading-relaxed text-slate-600 shadow-lg group-hover:block">
                {text}
            </span>
        </span>
    );
}

export function Field({ label, help, children }) {
    return (
        <label className="space-y-1.5 text-sm font-medium text-slate-700">
            <span className="flex items-center gap-1.5">{label}<HelpIcon text={help} /></span>
            {children}
        </label>
    );
}

export function Select({ value, onChange, children }) {
    return (
        <select
            value={value ?? ""}
            onChange={(event) => onChange(event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-ring"
        >
            {children}
        </select>
    );
}

export function Metric({ label, value, tone = "slate" }) {
    const tones = {
        slate: "border-slate-200 bg-slate-50 text-slate-900",
        green: "border-emerald-200 bg-emerald-50 text-emerald-700",
        yellow: "border-amber-200 bg-amber-50 text-amber-700",
        red: "border-red-200 bg-red-50 text-red-700",
    };

    return (
        <div className={cn("rounded-lg border p-4", tones[tone])}>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-75">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value ?? 0}</p>
        </div>
    );
}

export function SimpleTable({ columns, rows, renderActions }) {
    return (
        <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                        {columns.map((column) => <th key={column.key} className="px-3 py-3 font-semibold">{column.label}</th>)}
                        {renderActions && <th className="px-3 py-3 font-semibold">Actions</th>}
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {(rows || []).map((row, index) => (
                        <tr key={row.row_key || row.id || row.uuid || row.command_name || index}>
                            {columns.map((column) => (
                                <td key={column.key} className="max-w-96 px-3 py-3 align-top">
                                    {column.render ? column.render(row) : row[column.key]}
                                </td>
                            ))}
                            {renderActions && <td className="px-3 py-3">{renderActions(row)}</td>}
                        </tr>
                    ))}
                    {(!rows || rows.length === 0) && (
                        <tr>
                            <td className="px-3 py-8 text-center text-slate-500" colSpan={columns.length + (renderActions ? 1 : 0)}>No records found.</td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}
