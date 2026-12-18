import { KanbanSquare, ListChecks } from "lucide-react";

import { cn } from "@backend/lib/utils";

const views = [
    { key: "list", label: "List", icon: ListChecks },
    { key: "kanban", label: "Board", icon: KanbanSquare },
    // { key: "calendar", label: "Calendar", icon: CalendarDays },
];

export default function TaskViewSwitcher({ value, onChange }) {
    return (
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            {views.map((view) => {
                const Icon = view.icon;
                const active = value === view.key;

                return (
                    <button
                        key={view.key}
                        type="button"
                        title={`${view.label} view`}
                        className={cn(
                            "inline-flex h-8 items-center gap-2 rounded-md px-3 text-sm font-medium transition",
                            active
                                ? "bg-white text-slate-900 shadow-sm"
                                : "text-slate-500 hover:bg-white/70 hover:text-slate-800"
                        )}
                        onClick={() => onChange(view.key)}
                    >
                        <Icon className="size-4" />
                        {view.label}
                    </button>
                );
            })}
        </div>
    );
}
