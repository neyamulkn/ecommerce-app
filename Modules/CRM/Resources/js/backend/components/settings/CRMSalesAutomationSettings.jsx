import { SelectField, SettingsCard } from "./CRMSettingsFields";

const STAGE_RULES = [
    { key: "sent_stage", label: "When a quotation or proposal is sent, move the lead to" },
    { key: "viewed_stage", label: "When the customer opens it, move the lead to" },
    { key: "accepted_stage", label: "When the customer accepts it, move the lead to" },
    { key: "rejected_stage", label: "When the customer rejects it, move the lead to" },
    { key: "expired_stage", label: "When it expires, move the lead to" },
];

const REMINDER_OPTIONS = [
    { key: 4, name: "In 4 hours" },
    { key: 24, name: "Next day (recommended)" },
    { key: 48, name: "In 2 days" },
    { key: 72, name: "In 3 days" },
];

const CUSTOMER_TRIGGERS = [
    { key: "payment", name: "The first payment is received (recommended)" },
    { key: "accepted", name: "The customer accepts the quotation or proposal" },
    { key: "manual", name: "Only when staff do it themselves" },
];

export default function CRMSalesAutomationSettings({ value = {}, stages = [], onChange }) {
    const isDeletedStage = (stageKey) => Boolean(stageKey) && !stages.some((stage) => stage.key === stageKey);
    const stageOptions = (stageKey) => (isDeletedStage(stageKey)
        ? [...stages, { key: stageKey, name: `Deleted stage: ${stageKey}` }]
        : stages);
    const reminderHours = Number(value.recovery_follow_up_hours);
    const reminderOptions = !reminderHours || REMINDER_OPTIONS.some((option) => option.key === reminderHours)
        ? REMINDER_OPTIONS
        : [...REMINDER_OPTIONS, { key: reminderHours, name: `In ${reminderHours} hours` }];

    return (
        <SettingsCard title="Automatic Lead Updates" description="Leads update by themselves when a quotation, proposal, or payment changes. The recommended settings work for most agencies.">
            {STAGE_RULES.some(({ key }) => isDeletedStage(value[key])) ? (
                <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-800">
                    A stage chosen below was deleted, so that step is paused. Please choose another stage.
                </p>
            ) : null}
            {STAGE_RULES.map(({ key, label }) => (
                <SelectField
                    key={key}
                    label={label}
                    value={value[key]}
                    options={stageOptions(value[key])}
                    emptyLabel="Keep the lead where it is"
                    onChange={(stageKey) => onChange(key, stageKey || null)}
                />
            ))}
            <SelectField
                label="If it is rejected or expires, remind the lead owner to contact the customer"
                value={reminderHours}
                options={reminderOptions}
                emptyLabel="Do not remind"
                onChange={(hours) => onChange("recovery_follow_up_hours", Number(hours) || 0)}
            />
            <SelectField
                label="Turn the lead into a customer when"
                value={value.won_trigger}
                options={CUSTOMER_TRIGGERS}
                emptyLabel="Choose one"
                onChange={(trigger) => onChange("won_trigger", trigger || "manual")}
            />
            <p className="text-xs leading-5 text-muted-foreground">
                Leads never move backward, and converted or lost leads stay as they are. No reminder is created while another quotation or proposal is still active. If a customer with the same phone or email already exists, the lead owner is asked to check it first.
            </p>
        </SettingsCard>
    );
}
