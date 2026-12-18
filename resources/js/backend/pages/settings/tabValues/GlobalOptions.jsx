import SettingOptionsManager from "@backend/components/settings/SettingOptionsManager";
import useCan from "@backend/hooks/useCan";

const MANAGEMENT_FIELDS = [
    { name: "sort_order", showOnCreate: false },
    { name: "is_default", showOnCreate: false },
    { name: "status", showOnCreate: false },
];

const VISUAL_OPTION_FIELDS = [
    "name",
    "color",
    "icon",
    ...MANAGEMENT_FIELDS,
];

const COLOR_OPTION_FIELDS = [
    "name",
    "color",
    ...MANAGEMENT_FIELDS,
];

const TITLE_ONLY_FIELDS = [
    "name",
    ...MANAGEMENT_FIELDS,
];

const GLOBAL_OPTION_GROUPS = [
    {
        group: "booking_sources",
        title: "Order Sources",
        description: "Where orders come from, such as walk-in, website, phone, social media, marketplace, or referral.",
        fields: COLOR_OPTION_FIELDS,
    },
    {
        group: "customer_types",
        title: "Customer Types",
        description: "Reusable customer profile types shared across CRM, order, invoice, and reporting screens.",
        fields: TITLE_ONLY_FIELDS,
    },
    {
        group: "customer_statuses",
        title: "Customer Statuses",
        description: "Business statuses for customer records, such as active, inactive, blocked, or prospect.",
        fields: VISUAL_OPTION_FIELDS,
    },
    {
        group: "priorities",
        title: "Priority",
        description: "Shared urgency labels for tasks, orders, support tickets, and operational follow-up.",
        fields: COLOR_OPTION_FIELDS,
    },
    {
        group: "tags",
        title: "Tags",
        description: "Reusable tags for segmentation, filtering, reporting, and quick internal classification.",
        fields: COLOR_OPTION_FIELDS,
    },
];

export default function GlobalOptions() {
    const can = useCan();
    const canManage = can("settings-edit");

    return (
        <div className="space-y-6">
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-950">Global Options</h2>
                <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                    Manage shared option lists once, then reuse them across modules. Module settings should only add extra values when a workflow needs module-specific choices.
                </p>
            </div>

            <div className="grid items-stretch gap-4 xl:grid-cols-2">
                {GLOBAL_OPTION_GROUPS.map((group) => (
                    <SettingOptionsManager
                        key={group.group}
                        module="global"
                        group={group.group}
                        title={group.title}
                        description={group.description}
                        fields={group.fields}
                        canManage={canManage}
                        layout="cards"
                    />
                ))}
            </div>
        </div>
    );
}
