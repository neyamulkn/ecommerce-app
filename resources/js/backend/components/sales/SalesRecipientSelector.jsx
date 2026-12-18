import { Building2, ContactRound, UserRound } from "lucide-react";

import RelatedRecordSelect from "@backend/components/input/RelatedRecordSelect";

const RECIPIENTS = {
    customer: {
        label: "Existing Customer",
        icon: Building2,
        moduleKey: "customer",
        resourceType: "customer",
        placeholder: "Search and select customer",
        searchPlaceholder: "Search by name, phone or email...",
    },
    lead: {
        label: "Lead",
        icon: ContactRound,
        moduleKey: "crm",
        resourceType: "lead",
        placeholder: "Search and select lead",
        searchPlaceholder: "Search by name, company, phone or email...",
    },
    walk_in: {
        label: "Walk-in Customer",
        icon: UserRound,
    },
};

export default function SalesRecipientSelector({
    disabled = false,
    leadAvailable = false,
    mode,
    value,
    onModeChange,
    onRecordChange,
}) {
    const choices = [
        ["customer", RECIPIENTS.customer],
        ...(leadAvailable ? [["lead", RECIPIENTS.lead]] : []),
        ["walk_in", RECIPIENTS.walk_in],
    ];
    const selected = RECIPIENTS[mode] || RECIPIENTS.customer;

    return (
        <div className="space-y-3">
            <div className="space-y-2">
                <div>
                    <p className="text-sm font-medium text-slate-800">
                        Recipient <span className="text-rose-500">*</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                        Choose a saved customer, CRM lead, or enter one-time contact details.
                    </p>
                </div>
                <div
                    className={`grid w-full gap-1 rounded-lg bg-slate-100 p-1 ${
                        choices.length === 3 ? "grid-cols-3" : "grid-cols-2"
                    }`}
                >
                    {choices.map(([choiceMode, choice]) => {
                        const Icon = choice.icon;
                        const active = mode === choiceMode;

                        return (
                            <button
                                key={choiceMode}
                                type="button"
                                title={`Use ${choice.label}`}
                                disabled={disabled}
                                onClick={() => onModeChange(choiceMode)}
                                className={`flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-md px-2 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${active ? "bg-white text-cPrimary600 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"}`}
                            >
                                <Icon size={15} />
                                <span className="min-w-0 text-center leading-tight">
                                    {choice.label}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {mode !== "walk_in" ? (
                <RelatedRecordSelect
                    className="grid-cols-1"
                    disabled={disabled || (mode === "lead" && !leadAvailable)}
                    moduleKey={selected.moduleKey}
                    resourceType={selected.resourceType}
                    value={value}
                    recordPlaceholder={selected.placeholder}
                    recordSearchPlaceholder={selected.searchPlaceholder}
                    onChange={onRecordChange}
                />
            ) : (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">
                    <UserRound className="mt-0.5 shrink-0" size={14} />
                    <span>
                        Enter the recipient details below. This will not create a customer or CRM
                        lead.
                    </span>
                </div>
            )}
        </div>
    );
}
