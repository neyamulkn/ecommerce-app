import { CalendarDays, CheckCircle2, Clock3, Inbox, ListTodo, UserRound } from "lucide-react";

import { cn } from "@backend/lib/utils";

const QUICK_SCOPES = [
    { key: "all", label: "Total Tasks", icon: ListTodo, tone: "slate", filters: { work_queue: "", status: "", date: "" } },
    { key: "mine", label: "My Tasks", icon: UserRound, tone: "sky", filters: { work_queue: "assigned_to_me", status: "", date: "" } },
    { key: "today", label: "Due Today", icon: CalendarDays, tone: "indigo", filters: { work_queue: "due_today", status: "", date: "" } },
    { key: "upcoming", label: "Upcoming", icon: Clock3, tone: "amber", filters: { work_queue: "upcoming", status: "", date: "" } },
    { key: "overdue", label: "Overdue", icon: Inbox, tone: "red", filters: { work_queue: "overdue", status: "", date: "" } },
    { key: "completed", label: "Completed", icon: CheckCircle2, tone: "emerald", filters: { work_queue: "", status: "completed", date: "" } },
];

export default function TaskQuickCards({ counts = {}, filters, onChange }) {
    const activeScope = quickScopeFromFilters(filters);

    return (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(145px,1fr))] gap-3">
            {QUICK_SCOPES.map((scope) => {
                const Icon = scope.icon;
                const active = activeScope === scope.key;
                const count = Number(counts?.[scope.key] ?? 0);
                const tone = scopeTone(scope.tone, active);

                return (
                    <button
                        key={scope.key}
                        type="button"
                        title={`${scope.label} tasks`}
                        onClick={() => onChange(scope)}
                        className="group min-w-0 rounded-lg border bg-white p-3 text-left shadow-sm cursor-pointer"
                    >
                        <span className="flex items-start justify-between gap-3">
                            <span className="min-w-0">
                                <span className="block truncate text-xs font-medium uppercase text-slate-500">
                                    {scope.label}
                                </span>
                                <span className={cn("mt-2 block text-2xl font-semibold leading-none", tone.count)}>
                                    {count}
                                </span>
                            </span>
                            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-md", tone.iconBg)}>
                                <Icon className={cn("size-4", tone.icon)} />
                            </span>
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

function quickScopeFromFilters(filters = {}) {
    const workQueue = filters.work_queue || "";
    const status = filters.status || "";
    const date = filters.date || "";

    if (status === "completed" && !workQueue && !date) {
        return "completed";
    }

    const match = QUICK_SCOPES.find((scope) => (
        scope.filters.work_queue === workQueue
        && scope.filters.status === status
        && scope.filters.date === date
    ));

    return match?.key || "";
}

function scopeTone(tone, active) {
    const tones = {
        amber: {
            activeBorder: "border-amber-300",
            count: "text-amber-700",
            icon: "text-amber-700",
            iconBg: "bg-amber-50",
            ring: "ring-amber-100",
        },
        emerald: {
            activeBorder: "border-emerald-300",
            count: "text-emerald-700",
            icon: "text-emerald-700",
            iconBg: "bg-emerald-50",
            ring: "ring-emerald-100",
        },
        indigo: {
            activeBorder: "border-indigo-300",
            count: "text-indigo-700",
            icon: "text-indigo-700",
            iconBg: "bg-indigo-50",
            ring: "ring-indigo-100",
        },
        red: {
            activeBorder: "border-red-300",
            count: "text-red-700",
            icon: "text-red-700",
            iconBg: "bg-red-50",
            ring: "ring-red-100",
        },
        sky: {
            activeBorder: "border-sky-300",
            count: "text-sky-700",
            icon: "text-sky-700",
            iconBg: "bg-sky-50",
            ring: "ring-sky-100",
        },
        slate: {
            activeBorder: "border-slate-300",
            count: "text-slate-900",
            icon: "text-slate-600",
            iconBg: "bg-slate-100",
            ring: "ring-slate-100",
        },
    };

    const fallback = tones.slate;
    const selected = tones[tone] || fallback;

    return active ? selected : {
        ...selected,
        count: "text-slate-900",
        icon: selected.icon,
        iconBg: selected.iconBg,
    };
}
