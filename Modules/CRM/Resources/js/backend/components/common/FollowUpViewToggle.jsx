import { CalendarDays, List, ListChecks } from "lucide-react";
import { Link, useLocation } from "react-router-dom";

import useCan from "@backend/hooks/useCan";

const views = [
    { key: "list", label: "List", icon: List, permission: "crm-follow-ups", href: "/admin/crm/follow-ups" },
    { key: "month", label: "Month", icon: CalendarDays, permission: "crm-calendar", href: "/admin/crm/calendar" },
    { key: "agenda", label: "Schedule", icon: ListChecks, permission: "crm-calendar", href: "/admin/crm/calendar" },
];

export default function FollowUpViewToggle({ active }) {
    const can = useCan();
    const location = useLocation();
    const availableViews = views.filter((view) => view.key === active || can(view.permission));

    if (availableViews.length < 2) return null;

    return (
        <nav aria-label="Follow-up views" className="inline-flex shrink-0 items-center gap-1 rounded-lg border common-border-color bg-slate-50 p-1 dark:bg-cDarkGray">
            {availableViews.map((view) => {
                const Icon = view.icon;
                const selected = view.key === active;
                const query = new URLSearchParams(location.pathname === view.href ? location.search : "");
                if (view.key !== "list") query.set("view", view.key);
                const href = view.key === "list" ? view.href : `${view.href}?${query.toString()}`;

                return (
                    <Link
                        key={view.key}
                        to={href}
                        title={view.key === "list" ? "View follow-up list" : `View CRM calendar in ${view.label.toLowerCase()} view`}
                        aria-current={selected ? "page" : undefined}
                        className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${selected ? "bg-white text-sky-700 shadow-sm dark:bg-cDarkView dark:text-sky-300" : "text-muted-foreground hover:bg-white hover:text-foreground dark:hover:bg-cDarkView"}`}
                    >
                        <Icon className="size-4" />
                        {view.label}
                    </Link>
                );
            })}
        </nav>
    );
}
