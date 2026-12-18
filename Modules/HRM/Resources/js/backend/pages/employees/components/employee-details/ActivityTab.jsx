import { History } from "lucide-react";

import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

export default function ActivityTab({ employee }) {
    const logs = employee.activity_logs || [];

    return (
        <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Activity</h3>

            {logs.length ? (
                <ol className="relative space-y-4 rounded-xl border border-slate-200 bg-white py-5 pl-9 pr-5 shadow-sm before:absolute before:bottom-6 before:left-[19px] before:top-6 before:w-px before:bg-slate-200">
                    {logs.map((log) => (
                        <li key={log.id} className="relative">
                            <span className="absolute -left-[25px] top-1 flex size-3 items-center justify-center rounded-full bg-cPrimary500 ring-4 ring-white" />
                            <div className="text-sm font-medium capitalize text-slate-800">{log.action.replace(/_/g, " ")}</div>
                            {log.description && <p className="text-sm text-slate-600">{log.description}</p>}
                            <AttendanceChanges log={log} />
                            <div className="mt-0.5 text-xs text-slate-400">
                                {log.actor?.name ? `${log.actor.name} · ` : ""}{formatDateTime(log.created_at)}
                            </div>
                        </li>
                    ))}
                </ol>
            ) : (
                <p className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 p-6 text-sm text-slate-400">
                    <History size={16} /> No activity recorded yet.
                </p>
            )}
        </div>
    );
}

function AttendanceChanges({ log }) {
    if (log.action !== "attendance_updated") return null;

    const oldValues = log.meta?.old_values || {};
    const newValues = log.meta?.new_values || {};
    const changes = Object.keys(newValues)
        .filter((key) => String(oldValues[key] ?? "") !== String(newValues[key] ?? ""))
        .map((key) => ({ key, from: oldValues[key], to: newValues[key] }));

    if (!changes.length) return null;

    return (
        <div className="mt-2 grid gap-1 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600 sm:grid-cols-2">
            {changes.map((change) => (
                <div key={change.key}>
                    <span className="font-medium text-slate-700">{auditLabel(change.key)}:</span>{" "}
                    <span className="text-red-500 line-through">{auditValue(change.key, change.from)}</span>{" "}
                    <span aria-hidden="true">→</span>{" "}
                    <span className="text-emerald-700">{auditValue(change.key, change.to)}</span>
                </div>
            ))}
        </div>
    );
}

function auditLabel(value) {
    return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function auditValue(key, value) {
    if (value === null || value === undefined || value === "") return "None";
    if (key.endsWith("_minutes")) return `${value} min`;
    if (["check_in", "check_out"].includes(key)) {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? String(value) : formatDateTime(date);
    }

    return String(value).replace(/_/g, " ");
}
