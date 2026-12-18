import { useState } from "react";
import {
    Bell,
    CheckCircle2,
    CircleDot,
    ClipboardCheck,
    Clock,
    FileText,
    MessageSquare,
    Paperclip,
    Pencil,
    RefreshCw,
    Tag,
    Trash2,
    UserRound,
} from "lucide-react";

import { formatDateTime } from "../../../utils/taskFormatters";
import { activityItems } from "../../../utils/taskPageHelpers";

const ACTIVITY_FILTERS = [
    { label: "All", value: "all" },
    { label: "Comments", value: "comment" },
    { label: "Checklist", value: "checklist" },
    { label: "Subtasks", value: "subtask" },
    { label: "Attachments", value: "attachment" },
    { label: "Task", value: "task" },
];

export default function TaskActivitySection({ comments, data, task }) {
    const items = activityItems(task, { ...data, comments });
    const [activeFilter, setActiveFilter] = useState("all");
    const counts = items.reduce((summary, item) => {
        const key = activityStyle(item).key;
        summary[key] = (summary[key] || 0) + 1;

        return summary;
    }, {});
    const filters = ACTIVITY_FILTERS.filter((filter) => filter.value === "all" || counts[filter.value] > 0);
    const visibleItems = activeFilter === "all" ? items : items.filter((item) => activityStyle(item).key === activeFilter);

    return (
        <section>
            {items.length > 0 ? (
                <div className="mb-4 flex flex-wrap gap-2">
                    {filters.map((filter) => {
                        const isActive = activeFilter === filter.value;
                        const count = filter.value === "all" ? items.length : counts[filter.value];

                        return (
                            <button
                                key={filter.value}
                                type="button"
                                title={`Show ${filter.label.toLowerCase()} activity`}
                                className={isActive
                                    ? "inline-flex h-8 items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-3 text-xs font-semibold text-sky-700"
                                    : "inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-700"}
                                onClick={() => setActiveFilter(filter.value)}
                            >
                                {filter.label}
                                <span className={isActive ? "text-sky-500" : "text-slate-400"}>{count}</span>
                            </button>
                        );
                    })}
                </div>
            ) : null}
            <div className="space-y-0">
                {visibleItems.map((item, index) => (
                    <ActivityTimelineItem
                        isLast={index === visibleItems.length - 1}
                        item={item}
                        key={item.id}
                    />
                ))}
                {items.length === 0 ? (
                    <div className="rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
                        <Clock className="mx-auto h-8 w-8 text-slate-300" />
                        <p className="mt-2 text-sm font-medium text-slate-500">No activity yet</p>
                        <p className="mt-1 text-xs text-slate-400">Updates, comments, reminders, and checklist changes will appear here.</p>
                    </div>
                ) : null}
                {items.length > 0 && visibleItems.length === 0 ? (
                    <div className="rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
                        <Clock className="mx-auto h-8 w-8 text-slate-300" />
                        <p className="mt-2 text-sm font-medium text-slate-500">No matching activity</p>
                    </div>
                ) : null}
            </div>
        </section>
    );
}

function ActivityTimelineItem({ isLast = false, item }) {
    const style = activityStyle(item);
    const actor = item.user?.name || "System";

    return (
        <div className="grid grid-cols-[32px_minmax(0,1fr)] gap-3">
            <div className="relative flex justify-center">
                <span className={`relative z-10 mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full ${style.iconClassName}`}>
                    <style.icon size={15} />
                </span>
                {!isLast ? <span className="absolute left-1/2 top-9 h-[calc(100%-1rem)] w-px -translate-x-1/2 bg-slate-200" /> : null}
            </div>
            <div className="min-w-0 pb-4">
                <div className="rounded-md border border-slate-100 bg-white px-3 py-2 shadow-sm">
                    <div className="flex min-w-0 items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-700">{item.label}</p>
                            <p className="mt-0.5 text-xs text-slate-400">{actor}, {formatDateTime(item.at)}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${style.badgeClassName}`}>
                            {style.label}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

function activityStyle(item = {}) {
    const haystack = `${item.event || ""} ${item.label || ""}`.toLowerCase();

    if (haystack.includes("comment")) {
        return {
            badgeClassName: "bg-sky-50 text-sky-700",
            icon: MessageSquare,
            iconClassName: "bg-sky-50 text-sky-700",
            key: "comment",
            label: "Comment",
        };
    }

    if (haystack.includes("checklist")) {
        return {
            badgeClassName: "bg-indigo-50 text-indigo-700",
            icon: ClipboardCheck,
            iconClassName: "bg-indigo-50 text-indigo-700",
            key: "checklist",
            label: "Checklist",
        };
    }

    if (haystack.includes("subtask")) {
        return {
            badgeClassName: haystack.includes("completed") ? "bg-emerald-50 text-emerald-700" : "bg-violet-50 text-violet-700",
            icon: ClipboardCheck,
            iconClassName: haystack.includes("completed") ? "bg-emerald-50 text-emerald-700" : "bg-violet-50 text-violet-700",
            key: "subtask",
            label: "Subtask",
        };
    }

    if (haystack.includes("complete")) {
        return {
            badgeClassName: "bg-emerald-50 text-emerald-700",
            icon: CheckCircle2,
            iconClassName: "bg-emerald-50 text-emerald-700",
            key: "task",
            label: "Done",
        };
    }

    if (haystack.includes("assignee")) {
        return {
            badgeClassName: "bg-violet-50 text-violet-700",
            icon: UserRound,
            iconClassName: "bg-violet-50 text-violet-700",
            key: "task",
            label: "Assignee",
        };
    }

    if (haystack.includes("reminder")) {
        return {
            badgeClassName: "bg-amber-50 text-amber-700",
            icon: Bell,
            iconClassName: "bg-amber-50 text-amber-700",
            key: "task",
            label: "Reminder",
        };
    }

    if (haystack.includes("attachment")) {
        return {
            badgeClassName: "bg-cyan-50 text-cyan-700",
            icon: Paperclip,
            iconClassName: "bg-cyan-50 text-cyan-700",
            key: "attachment",
            label: "File",
        };
    }

    if (haystack.includes("tag")) {
        return {
            badgeClassName: "bg-fuchsia-50 text-fuchsia-700",
            icon: Tag,
            iconClassName: "bg-fuchsia-50 text-fuchsia-700",
            key: "task",
            label: "Tags",
        };
    }

    if (haystack.includes("delete") || haystack.includes("removed")) {
        return {
            badgeClassName: "bg-red-50 text-red-700",
            icon: Trash2,
            iconClassName: "bg-red-50 text-red-700",
            key: "task",
            label: "Removed",
        };
    }

    if (haystack.includes("created")) {
        return {
            badgeClassName: "bg-slate-100 text-slate-700",
            icon: FileText,
            iconClassName: "bg-slate-100 text-slate-700",
            key: "task",
            label: "Created",
        };
    }

    if (haystack.includes("updated") || haystack.includes("changed")) {
        return {
            badgeClassName: "bg-orange-50 text-orange-700",
            icon: Pencil,
            iconClassName: "bg-orange-50 text-orange-700",
            key: "task",
            label: "Updated",
        };
    }

    return {
        badgeClassName: "bg-slate-100 text-slate-700",
        icon: haystack.includes("reopen") ? RefreshCw : CircleDot,
        iconClassName: "bg-slate-100 text-slate-700",
        key: "task",
        label: "Activity",
    };
}
