import { ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";

import {
    activitySubject,
    auditDisplayValue,
    flattenAuditValue,
    sanitizeAuditValue,
} from "@backend/components/activity/activityAudit";
import {
    activityActor,
    activityActorRole,
    activityDevice,
    labelizeActivity,
} from "@backend/components/activity/activityPresentation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

function ChangeComparison({ oldValues, newValues }) {
    const before = flattenAuditValue(oldValues);
    const after = flattenAuditValue(newValues);
    const changes = [...new Set([...Object.keys(before), ...Object.keys(after)])]
        .filter((field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]))
        .sort()
        .map((field) => ({ field, before: before[field], after: after[field] }));

    if (changes.length === 0) return null;

    return (
        <section>
            <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">What changed</h3>
                <span className="text-xs text-slate-400">{changes.length} field{changes.length === 1 ? "" : "s"}</span>
            </div>
            <div className="overflow-hidden rounded-lg border border-slate-200">
                <div className="hidden grid-cols-[minmax(130px,0.7fr)_1fr_1fr] bg-slate-50 px-3 py-2 text-[10px] font-bold uppercase tracking-wide text-slate-400 sm:grid">
                    <span>Field</span><span>Before</span><span>After</span>
                </div>
                <div className="divide-y divide-slate-100">
                    {changes.map((change) => (
                        <div key={change.field} className="grid gap-2 px-3 py-3 text-sm sm:grid-cols-[minmax(130px,0.7fr)_1fr_1fr]">
                            <span className="font-medium text-slate-700">{labelizeActivity(change.field.replaceAll(".", " "))}</span>
                            <div><span className="mb-1 block text-[10px] font-bold uppercase text-slate-400 sm:hidden">Before</span><span className="break-words rounded bg-rose-50 px-1.5 py-0.5 text-slate-600">{auditDisplayValue(change.before)}</span></div>
                            <div><span className="mb-1 block text-[10px] font-bold uppercase text-slate-400 sm:hidden">After</span><span className="break-words rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-slate-800">{auditDisplayValue(change.after)}</span></div>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

function EventDetails({ data }) {
    const fields = Object.entries(flattenAuditValue(data))
        .filter(([, value]) => value !== undefined && value !== null && value !== "");

    if (fields.length === 0) return null;

    return (
        <section>
            <h3 className="mb-2 text-sm font-semibold text-slate-800">Event details</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {fields.map(([field, value]) => (
                    <div key={field} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{labelizeActivity(field.replaceAll(".", " "))}</p>
                        <p className="mt-1 break-words text-sm text-slate-700">{eventDetailValue(field, value)}</p>
                    </div>
                ))}
            </div>
        </section>
    );
}

function eventDetailValue(field, value) {
    if (/(^|\.)(.*_at|.*_date|date|timestamp)$/i.test(field) && typeof value === "string" && !Number.isNaN(Date.parse(value))) {
        return formatDateTime(value);
    }

    if (Array.isArray(value)) {
        return value.map((item) => auditDisplayValue(item)).join(", ");
    }

    return auditDisplayValue(value);
}

export default function ActivityLogDetailsDialog({ log, onClose }) {
    if (!log) return null;

    const subject = activitySubject(log);
    const details = [
        ["Event", log.event_key],
        ["Module", labelizeActivity(log.module_key)],
        ["Action", labelizeActivity(log.type)],
        ["Severity", labelizeActivity(log.severity)],
        ["Actor", activityActor(log)],
        ["Actor role", activityActorRole(log)],
        ["Actor type", labelizeActivity(log.actor_type)],
        ["Date", formatDateTime(log.created_at)],
        ["IP address", log.ip_address],
        ["Device", activityDevice(log.user_agent)],
        ["Request ID", log.request_id],
        ["Subject", subject?.label],
    ];

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-h-[90vh] w-[min(920px,calc(100vw-2rem))] overflow-y-auto p-0">
                <DialogHeader className="border-b border-slate-200 px-6 py-5">
                    <DialogTitle>{log.title}</DialogTitle>
                    <DialogDescription>{log.description || "Detailed audit event context."}</DialogDescription>
                </DialogHeader>

                <div className="space-y-5 px-6 pb-6">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {details.filter(([, value]) => value).map(([label, value]) => (
                            <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
                                <p className={`mt-1 break-all text-sm text-slate-700 ${label.includes("ID") || label === "IP address" ? "font-mono" : ""}`}>{value}</p>
                            </div>
                        ))}
                    </div>

                    {subject?.url ? (
                        <Link to={subject.url} title={`Open ${subject.label}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            Open {subject.label} <ExternalLink size={14} />
                        </Link>
                    ) : null}

                    <ChangeComparison oldValues={log.old_values} newValues={log.new_values} />
                    <EventDetails data={sanitizeAuditValue(log.data)} />
                </div>
            </DialogContent>
        </Dialog>
    );
}
