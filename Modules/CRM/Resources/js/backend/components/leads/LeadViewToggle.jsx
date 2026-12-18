import { Kanban, ListChecks } from "lucide-react";
import { useNavigate } from "react-router-dom";

import useCan from "@backend/hooks/useCan";

const views = [
    {
        key: "list",
        label: "List",
        title: "Switch to lead list view",
        icon: ListChecks,
        permission: "crm-leads",
        href: "/admin/crm/leads",
    },
    {
        key: "kanban",
        label: "Pipeline",
        title: "Switch to lead pipeline view",
        icon: Kanban,
        permission: "crm-pipeline",
        href: "/admin/crm/pipeline",
    },
];

export default function LeadViewToggle({ active }) {
    const can = useCan();
    const navigate = useNavigate();
    const availableViews = views.filter((view) => view.key === active || can(view.permission));

    if (availableViews.length <= 1) {
        return null;
    }

    return (
        <div className="inline-flex h-10 rounded-md border border-slate-200 bg-slate-50 p-1" role="tablist" aria-label="Lead view">
            {availableViews.map((view) => {
                const Icon = view.icon;
                const isActive = view.key === active;

                return (
                    <button
                        key={view.key}
                        type="button"
                        title={view.title}
                        aria-selected={isActive}
                        className={[
                            "inline-flex h-8 items-center gap-2 rounded px-3 text-sm font-medium transition",
                            isActive
                                ? "bg-white text-slate-950 shadow-sm"
                                : "text-muted-foreground hover:bg-white/70 hover:text-slate-900",
                        ].join(" ")}
                        onClick={() => {
                            if (!isActive) {
                                navigate(view.href);
                            }
                        }}
                    >
                        <Icon className="h-4 w-4" />
                        <span>{view.label}</span>
                    </button>
                );
            })}
        </div>
    );
}
