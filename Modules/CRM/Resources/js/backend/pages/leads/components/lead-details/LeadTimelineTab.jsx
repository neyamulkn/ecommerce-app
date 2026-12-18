import {
    Activity,
    ArrowRightLeft,
    CalendarClock,
    CheckCircle2,
    CircleDot,
    ClipboardList,
    FileText,
    NotebookText,
    UserRoundPlus,
} from "lucide-react";

import { Badge } from "@backend/components/ui/badge";
import { cn } from "@backend/lib/utils";
import { formatDate, formatDateTime, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { label } from "../../../../utils/crmFormatters";
import EmptyState from "./EmptyState";

export default function LeadTimelineTab({ items = [], transfers = [] }) {
    const hasTransfers = transfers.length > 0;
    const merged = [
        ...items.filter((item) => !hasTransfers || normalizeType(item.type) !== "transfer"),
        ...transfers.map((row) => ({
            type: "transfer",
            label: row.from_user?.name ? "Lead reassigned" : "Lead assigned",
            detail: `${row.from_user?.name || "Unassigned"} to ${row.to_user?.name || "Unassigned"}`,
            status: "reassigned",
            actor: row.transferred_by_user?.name,
            at: row.created_at,
        })),
    ]
        .filter((item) => item.at)
        .sort((a, b) => new Date(b.at) - new Date(a.at));
    const grouped = groupByDay(merged);
    const latest = merged[0];

    return (
        <section className="rounded-md border bg-white">
            <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <Activity className="size-5 text-sky-600" />
                        <h2 className="text-base font-semibold text-foreground">Activity Timeline</h2>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Complete lead history with follow-ups, tasks, notes, files, and assignment changes.
                    </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                    <SummaryPill label="Activities" value={merged.length} />
                    <SummaryPill label="Latest" value={latest ? shortDate(latest.at) : "-"} />
                </div>
            </div>

            <div className="p-4">
                {merged.length === 0 ? (
                    <EmptyState message="No timeline activity found." />
                ) : (
                    <div className="space-y-6">
                        {Object.entries(grouped).map(([day, rows]) => (
                            <div key={day} className="grid gap-4 lg:grid-cols-[160px_minmax(0,1fr)]">
                                <div className="lg:pt-1">
                                    <div className="sticky top-4 rounded-md border bg-slate-50 px-3 py-2">
                                        <div className="text-sm font-semibold text-foreground">{day}</div>
                                        <div className="mt-0.5 text-xs text-muted-foreground">{rows.length} activities</div>
                                    </div>
                                </div>
                                <div className="relative space-y-4 before:absolute before:left-5 before:top-2 before:h-[calc(100%-1rem)] before:w-px before:bg-slate-200">
                                    {rows.map((item, index) => (
                                        <TimelineItem key={`${item.type}-${item.at}-${index}`} item={item} />
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

function TimelineItem({ item }) {
    const kind = activityKind(item);
    const Icon = kind.icon;
    const status = item.status || statusFromDetail(item);
    const actor = item.actor || item.staff || item.user || item.created_by_name || item.assigned_to_name;
    const detail = detailText(item, kind.key);

    return (
        <article className="relative pl-12">
            <div className={cn("absolute left-0 top-1 z-10 flex size-10 items-center justify-center rounded-md border bg-white shadow-sm", kind.iconClass)}>
                <Icon className="size-5" />
            </div>
            <div className="rounded-md border bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow-md">
                <div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground">{titleText(item, kind)}</h3>
                            <Badge variant="outline" className={cn("h-6 rounded-md px-2 text-[11px] font-medium", kind.badgeClass)}>
                                {kind.label}
                            </Badge>
                            {status ? (
                                <Badge variant="outline" className={cn("h-6 rounded-md px-2 text-[11px] font-medium", statusClass(status))}>
                                    {label(status)}
                                </Badge>
                            ) : null}
                        </div>
                        {detail ? <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{detail}</p> : null}
                    </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
                    <span>{actor ? `By ${actor}` : "System activity"}</span>
                    <span className="size-1 rounded-full bg-slate-300" />
                    <span>{formatDateTime(item.at)}</span>
                    <span className="size-1 rounded-full bg-slate-300" />
                    <span>{timelineHint(kind.key, item)}</span>
                </div>
            </div>
        </article>
    );
}

function SummaryPill({ label: pillLabel, value }) {
    return (
        <div className="rounded-md border bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium uppercase text-muted-foreground">{pillLabel}</div>
            <div className="mt-0.5 text-sm font-semibold text-foreground">{value}</div>
        </div>
    );
}

function activityKind(item) {
    const type = normalizeType(item.type);
    const kinds = {
        lead: {
            key: "lead",
            label: "Lead",
            icon: UserRoundPlus,
            iconClass: "text-sky-700",
            badgeClass: "border-sky-200 bg-sky-50 text-sky-700",
        },
        follow_up: {
            key: "follow_up",
            label: "Follow-up",
            icon: CalendarClock,
            iconClass: "text-indigo-700",
            badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
        },
        task: {
            key: "task",
            label: "Task",
            icon: ClipboardList,
            iconClass: "text-amber-700",
            badgeClass: "border-amber-200 bg-amber-50 text-amber-700",
        },
        note: {
            key: "note",
            label: "Note",
            icon: NotebookText,
            iconClass: "text-violet-700",
            badgeClass: "border-violet-200 bg-violet-50 text-violet-700",
        },
        document: {
            key: "document",
            label: "Document",
            icon: FileText,
            iconClass: "text-cyan-700",
            badgeClass: "border-cyan-200 bg-cyan-50 text-cyan-700",
        },
        transfer: {
            key: "transfer",
            label: "Assignment",
            icon: ArrowRightLeft,
            iconClass: "text-rose-700",
            badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
        },
        status_change: {
            key: "status_change",
            label: "Status Change",
            icon: CheckCircle2,
            iconClass: "text-teal-700",
            badgeClass: "border-teal-200 bg-teal-50 text-teal-700",
        },
    };

    return kinds[type] || {
        key: "activity",
        label: "Activity",
        icon: CircleDot,
        iconClass: "text-slate-700",
        badgeClass: "border-slate-200 bg-slate-50 text-slate-700",
    };
}

function normalizeType(type) {
    const value = String(type || "").toLowerCase();

    if (value.includes("followup") || value.includes("follow-up") || value.includes("follow_up")) return "follow_up";
    if (value.includes("task")) return "task";
    if (value.includes("note")) return "note";
    if (value.includes("document") || value.includes("file")) return "document";
    if (value.includes("status")) return "status_change";
    if (value.includes("transfer") || value.includes("assign")) return "transfer";
    if (value.includes("lead")) return "lead";

    return "activity";
}

function titleText(item, kind) {
    if (kind.key === "follow_up") return item.label || "Follow-up scheduled";
    if (kind.key === "task") return item.label || "Task activity";
    if (kind.key === "note") return item.label || "Note added";
    if (kind.key === "document") return item.label || "Document uploaded";

    return item.label || kind.label;
}

function detailText(item, kind) {
    if (kind === "transfer") return item.detail;
    if (kind === "note") return item.detail && item.detail !== item.status ? item.detail : "Internal note added to this lead.";
    if (kind === "document") return item.detail && !statusFromDetail(item) ? item.detail : "File linked with this lead.";

    return item.description || item.result || item.detail;
}

function statusFromDetail(item) {
    const detail = String(item.detail || "").toLowerCase();
    const statuses = ["pending", "completed", "done", "missed", "cancelled", "in_progress", "sent", "accepted", "rejected", "draft", "reassigned"];

    return statuses.includes(detail) ? detail : null;
}

function statusClass(status) {
    const value = String(status || "").toLowerCase();

    if (["completed", "done", "accepted", "converted", "won"].includes(value)) return "border-emerald-200 bg-emerald-50 text-emerald-700";
    if (["missed", "rejected", "cancelled", "lost"].includes(value)) return "border-red-200 bg-red-50 text-red-700";
    if (["pending", "draft"].includes(value)) return "border-amber-200 bg-amber-50 text-amber-700";
    if (["in_progress", "sent", "reassigned"].includes(value)) return "border-sky-200 bg-sky-50 text-sky-700";
    if (["private"].includes(value)) return "border-violet-200 bg-violet-50 text-violet-700";

    return "border-slate-200 bg-slate-50 text-slate-700";
}

function timelineHint(kind, item) {
    const hints = {
        lead: "Lead lifecycle",
        follow_up: "Customer contact",
        task: "Team work item",
        note: "Internal context",
        document: "Attached file",
        transfer: "Ownership change",
        status_change: "Status change",
    };

    return item.hint || hints[kind] || "Lead activity";
}

function groupByDay(rows) {
    return rows.reduce((groups, row) => {
        const day = dayLabel(row.at);
        return {
            ...groups,
            [day]: [...(groups[day] || []), row],
        };
    }, {});
}

function dayLabel(value) {
    const date = getAdminDateInputValue(value);
    const today = getAdminDateInputValue(new Date());
    const yesterday = new Date(`${today}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);

    if (date === today) return "Today";
    if (date === yesterday.toISOString().slice(0, 10)) return "Yesterday";

    return formatDate(value);
}

function shortDate(value) {
    return formatDate(value);
}
