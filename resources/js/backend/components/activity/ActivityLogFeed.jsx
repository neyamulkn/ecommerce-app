import { Clock, Eye, Laptop2 } from "lucide-react";

import ActivityEventBadge from "@backend/components/activity/ActivityEventBadge";
import ActivityEventIcon from "@backend/components/activity/ActivityEventIcon";
import {
    activityActor,
    activityActorRole,
    activityDayLabel,
    activityDevice,
    activityInitials,
    activityPresentation,
    labelizeActivity,
    moduleTone,
    severityTone,
} from "@backend/components/activity/activityPresentation";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

function AuditBadges({ log }) {
    const presentation = activityPresentation(log, "audit");

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <ActivityEventBadge label={presentation.label} tone={presentation.tone} />
            <ActivityEventBadge label={labelizeActivity(log.module_key)} tone={moduleTone(log.module_key)} />
            <ActivityEventBadge label={labelizeActivity(log.severity || "info")} tone={severityTone(log.severity)} />
        </div>
    );
}

export default function ActivityLogFeed({ logs, onSelect }) {
    const groups = logs.reduce((result, log) => {
        const day = activityDayLabel(log.created_at);
        result[day] = [...(result[day] || []), log];
        return result;
    }, {});

    return (
        <div className="space-y-6">
            {Object.entries(groups).map(([day, entries]) => (
                <section key={day}>
                    <div className="mb-3 flex items-center gap-3">
                        <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-600">{day}</span>
                        <div className="flex-1 border-t border-slate-200" />
                        <span className="text-xs text-slate-400">{entries.length} event{entries.length === 1 ? "" : "s"}</span>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                        <div className="divide-y divide-slate-100">
                            {entries.map((log) => {
                                const actor = activityActor(log);
                                const role = activityActorRole(log);
                                const showRole = role && role.toLocaleLowerCase() !== actor.toLocaleLowerCase();
                                return (
                                    <article key={log.id} className={`group flex items-start gap-3 px-4 py-4 transition hover:bg-slate-50 md:gap-4 md:px-5 ${log.severity === "critical" ? "bg-red-50/30" : ""}`}>
                                        <ActivityEventIcon item={log} mode="audit" className="mt-0.5 size-9" size={16} />
                                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">{activityInitials(log)}</span>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-sm font-semibold text-slate-900">{actor}</span>
                                                {showRole ? <><span className="text-xs text-slate-300">·</span><span className="text-xs text-slate-500">{role}</span></> : null}
                                                <AuditBadges log={log} />
                                            </div>
                                            <p className="mt-1 text-sm font-semibold text-slate-800">{log.title}</p>
                                            {log.description ? <p className="mt-0.5 text-sm leading-5 text-slate-500">{log.description}</p> : null}
                                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                                                <span className="flex items-center gap-1"><Clock size={11} />{formatDateTime(log.created_at)}</span>
                                                <span title={log.user_agent || ""} className="flex items-center gap-1"><Laptop2 size={11} />{activityDevice(log.user_agent)}</span>
                                                {log.ip_address ? <span className="font-mono">{log.ip_address}</span> : null}
                                                <span className="hidden font-mono text-[10px] text-slate-300 sm:inline">{log.event_key}</span>
                                            </div>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-1">
                                            <button type="button" title="View event details" onClick={() => onSelect(log)} className="inline-flex size-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                                                <Eye size={16} />
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ))}
        </div>
    );
}
