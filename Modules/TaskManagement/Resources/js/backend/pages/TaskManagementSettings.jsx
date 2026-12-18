import { Settings2 } from "lucide-react";

import SettingOptionsManager from "@backend/components/settings/SettingOptionsManager";
import useCan from "@backend/hooks/useCan";

const TITLE_ONLY_FIELDS = ["name"];

const TASK_SETTING_TABS = [
    {
        group: "task_statuses",
        title: "Task Statuses",
        icon: "ListChecks",
        description: "Workflow states such as To Do, In Progress, Review, Completed, or Blocked.",
    },
    {
        group: "priorities",
        title: "Task Priorities",
        icon: "Flag",
        description: "Urgency levels such as Low, Medium, High, or Urgent used for planning and reports.",
    },
    {
        group: "tags",
        title: "Task Tags",
        icon: "Tags",
        description: "Reusable labels for grouping operational work such as Packing, Delivery, Payment, or Urgent.",
        fields: TITLE_ONLY_FIELDS,
    },
];

export default function TaskManagementSettings() {
    const can = useCan();
    const canManageSettings = can("task-management-settings-edit");

    return (
        <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Settings2 className="size-5" />
                    </span>
                    <div className="min-w-0">
                        <h1 className="text-2xl font-semibold text-slate-950">Task Settings</h1>
                        <p className="mt-1 text-sm text-muted-foreground">Manage reusable task options.</p>
                    </div>
                </div>
            </div>

            <section className="space-y-4">
                <div>
                    <h2 className="text-lg font-semibold text-slate-950">Task Options</h2>
                    <p className="mt-1 text-sm text-muted-foreground">These reusable options are shared across task forms, filters, workflow boards, and reports.</p>
                </div>

                <div className="grid items-stretch gap-4 xl:grid-cols-2">
                    {TASK_SETTING_TABS.map((tab) => (
                        <SettingOptionsManager
                            key={tab.group}
                            module="task_management"
                            group={tab.group}
                            title={tab.title}
                            description={tab.description}
                            fields={tab.fields}
                            canManage={canManageSettings}
                            layout="cards"
                        />
                    ))}
                </div>
            </section>
        </div>
    );
}
