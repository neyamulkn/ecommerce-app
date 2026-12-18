import { Download, Search } from "lucide-react";

import { formatCurrency } from "@backend/utils/currencyFormat";
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";

export function formatMoney(value, currency = null) {
    return formatCurrency(value, currency);
}

export function formatDate(value) {
    if (!value) return "-";
    return adminFormatDate(value);
}

export function titleCase(value) {
    return String(value || "-").replaceAll("_", " ").replaceAll("-", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const STATUS_COLORS = {
    paid: "bg-emerald-50 text-emerald-700 border-emerald-100",
    completed: "bg-emerald-50 text-emerald-700 border-emerald-100",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-100",
    processed: "bg-emerald-50 text-emerald-700 border-emerald-100",
    posted: "bg-emerald-50 text-emerald-700 border-emerald-100",
    active: "bg-emerald-50 text-emerald-700 border-emerald-100",
    partial: "bg-amber-50 text-amber-700 border-amber-100",
    partially_refunded: "bg-red-100 text-red-700 border-red-200",
    partially_paid: "bg-amber-50 text-amber-700 border-amber-100",
    pending: "bg-amber-50 text-amber-700 border-amber-100",
    draft: "bg-amber-50 text-amber-700 border-amber-100",
    "pending approval": "bg-amber-50 text-amber-700 border-amber-100",
    unpaid: "bg-rose-50 text-rose-700 border-rose-100",
    overdue: "bg-red-50 text-red-700 border-red-100",
    rejected: "bg-rose-50 text-rose-700 border-rose-100",
    failed: "bg-rose-50 text-rose-700 border-rose-100",
    inactive: "bg-slate-100 text-slate-500 border-slate-200",
    refunded: "bg-red-100 text-red-700 border-red-200",
    refund_completed: "bg-red-100 text-red-700 border-red-200",
    cancelled: "bg-red-100 text-red-700 border-red-200",
};

export function Badge({ value }) {
    const color = STATUS_COLORS[String(value || "").toLowerCase()] || "bg-slate-50 text-slate-700 border-slate-100";
    return <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${color}`}>{titleCase(value)}</span>;
}

export function StatCard({ title, value, subtitle, icon: Icon, tone = "emerald", active = false, onClick }) {
    const tones = {
        emerald: "bg-emerald-50 text-emerald-600",
        rose: "bg-rose-50 text-rose-600",
        amber: "bg-amber-50 text-amber-600",
        sky: "bg-sky-50 text-sky-600",
        slate: "bg-slate-100 text-slate-600",
    };

    const Component = onClick ? "button" : "div";

    return (
        <Component
            type={onClick ? "button" : undefined}
            onClick={onClick}
            className={`w-full rounded-lg border bg-white p-4 text-left shadow-sm transition ${active ? "border-cPrimary400 ring-2 ring-cPrimary100" : "border-slate-200"} ${onClick ? "hover:border-cPrimary300 hover:shadow-md" : ""}`}
        >
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-sm text-slate-500">{title}</p>
                    <h3 className="mt-1 text-2xl font-bold text-slate-900">{value}</h3>
                    {subtitle ? <p className="mt-1 text-xs text-slate-400">{subtitle}</p> : null}
                </div>
                {Icon ? (
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tones[tone] || tones.emerald}`}>
                        <Icon size={20} />
                    </div>
                ) : null}
            </div>
        </Component>
    );
}

export function PageHeader({title, subtitle, icon: Icon, onExport, actions }) {
    return (
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
                <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
                    {Icon ? <Icon size={22} className="text-slate-400" /> : null}
                    {title}
                </h1>
                {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
            </div>
            <div className="flex gap-2">
                {actions}
                {onExport ? (
                    <button onClick={onExport} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                        <Download size={16} /> Export
                    </button>
                ) : null}
            </div>
        </div>
    );
}

export function SearchInput({ value, onChange, placeholder = "Search" }) {
    return (
        <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 text-slate-400" size={16} />
            <input
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="h-10 rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
                placeholder={placeholder}
            />
        </div>
    );
}

export function FilterChips({ options, value, onChange }) {
    return (
        <>
            {options.map((option) => (
                <button
                    key={option.label}
                    onClick={() => onChange(option.value)}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap ${value === option.value ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                >
                    {option.label}
                </button>
            ))}
        </>
    );
}

export function Select({ value, onChange, options, className = "" }) {
    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className={`h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-emerald-500 ${className}`}
        >
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
    );
}

export function Panel({ title, subtitle, toolbar, children, className = "" }) {
    return (
        <div className={`rounded-lg border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
            {(title || toolbar) ? (
                <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                    <div>
                        {title ? <h2 className="text-lg font-bold text-slate-900">{title}</h2> : null}
                        {subtitle ? <p className="text-sm text-slate-500">{subtitle}</p> : null}
                    </div>
                    {toolbar ? <div className="flex flex-wrap gap-2">{toolbar}</div> : null}
                </div>
            ) : null}
            {children}
        </div>
    );
}

export function DataTable({ columns, rows, emptyLabel = "No records found." }) {
    return (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                    <tr>
                        {columns.map((column) => (
                            <th key={column.key} className={`px-4 py-3 font-semibold ${column.className || ""}`}>{column.label}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {rows.length === 0 ? (
                        <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-slate-500">{emptyLabel}</td></tr>
                    ) : rows}
                </tbody>
            </table>
        </div>
    );
}

export function useFilteredRows(rows, { search, searchKeys = [], filters = [] }) {
    return rows.filter((row) => {
        const matchesSearch = !search || searchKeys.some((key) => String(row[key] ?? "").toLowerCase().includes(search.toLowerCase()));
        const matchesFilters = filters.every(([key, val]) => !val || row[key] === val);
        return matchesSearch && matchesFilters;
    });
}
