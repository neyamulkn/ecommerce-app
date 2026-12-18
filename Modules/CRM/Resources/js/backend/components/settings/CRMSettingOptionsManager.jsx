import { useCallback, useEffect, useMemo, useState } from "react";

import SettingOptionsManager from "@backend/components/settings/SettingOptionsManager";
import { settingOptionService } from "@backend/services/settingOptionService";
import { toastNotify } from "@backend/utils/toast";

import { groupOptions } from "./crmSettingsHelpers";

const TITLE_ONLY_FIELDS = ["name"];
const FOLLOW_UP_STATUS_FIELDS = [
    "name",
    "color",
    {
        name: "follow_up_behavior",
        metadataKey: "follow_up_behavior",
        type: "select",
        label: "Behaviour",
        required: true,
        default: "open",
        options: [
            { value: "open", label: "Open — action still pending" },
            { value: "contacted", label: "Contacted — keep follow-up open" },
            { value: "final", label: "Final — close the follow-up" },
        ],
        helpText: "Controls whether staff can log another outcome and whether the follow-up is closed.",
        colSpan: 2,
    },
    {
        name: "follow_up_result_type",
        metadataKey: "follow_up_result_type",
        type: "select",
        label: "Contact Result",
        required: true,
        default: "successful",
        options: [
            { value: "successful", label: "Successful contact" },
            { value: "unsuccessful", label: "No successful contact" },
        ],
        helpText: "Successful contact updates the lead's last-contacted time.",
        onDepend: { dependField: "follow_up_behavior", value: "final" },
        colSpan: 2,
    },
    {
        name: "suggest_next_follow_up",
        metadataKey: "suggest_next_follow_up",
        type: "select",
        label: "Suggest Next Follow-up",
        default: "false",
        options: [
            { value: "true", label: "Yes" },
            { value: "false", label: "No" },
        ],
        helpText: "Select Yes when this outcome usually needs another attempt. Staff can change the suggestion before saving.",
        colSpan: 2,
    },
    "sort_order",
    "is_default",
    "status",
];

const CRM_SETTING_OPTION_GROUPS = [
    { group: "lead_sources", title: "Lead Sources", icon: "Megaphone", description: "Where new leads come from, such as website, phone, referral, or walk-in.", fields: { icon: false }},
    { group: "interested_services", title: "Interested Services", icon: "BriefcaseBusiness", description: "Products or services a lead may ask about, such as a product category, bulk order, or delivery.", fields: { icon: false } },
    { group: "tags", title: "Tags", icon: "Tags", description: "Reusable labels for leads and customers, such as VIP, repeat, corporate, or hot lead.", fields :{icon:false} },
    { group: "priorities", title: "Priorities", icon: "Tags", description: "Shared urgency labels for tasks, orders, support tickets, and operational follow-up.", fields :{icon:false} },
    { group: "follow_up_statuses", title: "Follow-up Statuses & Outcomes", icon: "ListChecks", description: "Manage pending statuses and contact outcomes. Behaviour controls whether an attempt stays open or closes; contact outcomes do not convert or lose the lead.", fields: FOLLOW_UP_STATUS_FIELDS },
    { group: "follow_up_types", title: "Follow-up Methods", icon: "PhoneCall", description: "How staff contact a lead or customer, such as call, email, WhatsApp, or meeting.", fields: TITLE_ONLY_FIELDS },
    { group: "document_types", title: "Document Types", icon: "File", description: "File categories for CRM attachments, such as passport, NID, company, or general.", fields: TITLE_ONLY_FIELDS },
];

export default function CRMSettingOptionsManager({ canManage, children }) {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const reloadOptions = useCallback(async ({ showLoading = false } = {}) => {
        if (showLoading) {
            setLoading(true);
        }

        setError("");
        try {
            const response = await settingOptionService.list({ module: "crm" });
            setRows(response.data?.data?.items || []);
        } catch (requestError) {
            const message = requestError.response?.data?.message || "Failed to load CRM options.";
            setError(message);
            toastNotify.error(message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        reloadOptions({ showLoading: true });
    }, [reloadOptions]);

    const optionGroups = useMemo(() => groupOptions(rows), [rows]);
    const visibleRows = useMemo(() => {
        const visibleGroups = new Set(CRM_SETTING_OPTION_GROUPS.map(({ group }) => group));

        return rows.filter((row) => visibleGroups.has(row.group));
    }, [rows]);
    const optionCount = visibleRows.length;
    const activeOptionCount = visibleRows.filter((row) => row.is_active).length;

    const optionsPanel = (
        <div className="space-y-6">
            <div>
                <h2 className="text-lg font-semibold text-slate-950">CRM Options</h2>
                <p className="mt-1 text-sm text-muted-foreground">These reusable options are shared across CRM forms, filters, profiles, and reports.</p>
            </div>

            <div className="grid items-stretch gap-4 xl:grid-cols-2">
                {CRM_SETTING_OPTION_GROUPS.map((group) => (
                    <SettingOptionsManager
                        key={group.group}
                        module="crm"
                        group={group.group}
                        title={group.title}
                        description={group.description}
                        fields={group.fields}
                        canManage={canManage}
                        layout="cards"
                        onChanged={() => reloadOptions()}
                    />
                ))}
            </div>
        </div>
    );

    if (typeof children === "function") {
        return children({
            activeOptionCount,
            error,
            loading,
            optionCount,
            optionGroups,
            optionsPanel,
            reloadOptions,
        });
    }

    return optionsPanel;
}
