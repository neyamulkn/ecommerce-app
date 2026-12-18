import { useEffect, useState } from "react";

import useCan from "@backend/hooks/useCan";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";

import { minEditableDatetime, permissionsFor, selectOptions } from "./leadDetailHelpers.jsx";
import LeadManageTab from "./LeadManageTab";
import { openFollowUpOutcomeModal } from "../../../../components/common/FollowUpOutcomeModal";
import FollowUpResultModal from "../../../../components/common/FollowUpResultModal";
import { crmService } from "../../../../services/crmService";
import { toDatetimeLocal } from "../../../../utils/crmFormatters";
import { initialFormData, normalizePayload } from "../../../../utils/crmFormHelpers";

const FALLBACK_REMINDER_OFFSET = "60";

const REMINDER_OFFSET_OPTIONS = [
    { value: "30", label: "30 minutes before" },
    { value: "60", label: "1 hour before" },
    { value: "120", label: "2 hours before" },
    { value: "1440", label: "1 day before" },
];

const config = {
    title: "Follow-up",
    entity: "follow-ups",
    columns: ["follow_up_type", "description", "follow_up_at", "reminder", "status", "result", "assigned_to"],
    columnLabels: { description: "Purpose", result: "Remarks" },
    optionGroups: { status: "follow_up_statuses", follow_up_type: "follow_up_types" },
    showPreviewAction: false,
};

export default function LeadFollowUpsTab({ lead, rows = [], meta, options = {}, onChanged, autoOpenCreate, readOnly = false }) {
    const can = useCan();
    const confirmModal = useConfirmAlertModalHook();
    const [viewFollowUp, setViewFollowUp] = useState(null);
    const [showDetails, setShowDetails] = useState(false);
    const basePermissions = permissionsFor(can, "follow-ups");
    const permissions = readOnly
        ? { ...basePermissions, create: false, delete: false }
        : basePermissions;

    useEffect(() => {
        if (autoOpenCreate) {
            openForm();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoOpenCreate]);

    const openForm = (row = null) => openLeadFollowUpForm({ lead, options, row, onChanged });
    const logOutcome = (row) => openFollowUpOutcomeModal({ followUp: { ...row, related: lead }, options, onChanged });

    const removeFollowUp = async (row) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Follow-up",
            message: "This record will be deleted from the lead workspace.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) return;

        try {
            await crmService.remove("follow-ups", row.id);
            toastNotify.success("Follow-up deleted.");
            onChanged?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete follow-up");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return (
        <>
            <LeadManageTab
                config={{ ...config, permissions }}
                followUpStatuses={options.follow_up_status}
                meta={meta}
                rows={rows}
                onAdd={() => openForm()}
                onEdit={openForm}
                onDelete={removeFollowUp}
                onLogOutcome={logOutcome}
                onViewResult={(row) => { setShowDetails(false); setViewFollowUp({ ...row, related: lead }); }}
                onDetails={(row) => { setShowDetails(true); setViewFollowUp({ ...row, related: lead }); }}
            />
            <FollowUpResultModal followUp={viewFollowUp} meta={meta} details={showDetails} hideRelatedRecord onClose={() => setViewFollowUp(null)} />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}

export function openLeadFollowUpForm({ lead, options = {}, row = null, onChanged }) {
    const editing = Boolean(row);
    const fields = followUpFormFields(options, row);

    return openFormModal({
        mode: editing ? "edit" : "create",
        title: editing ? "Edit Follow-up Schedule" : "Schedule Follow-up",
        description: editing ? "Update the follow-up time, assigned staff, or purpose. Use Update Follow-up to record the contact outcome and remarks." : undefined,
        buttonName: editing ? "Save Changes" : "Schedule",
        maxWidth: "w-[min(560px,calc(100vw-2rem))]",
        formColumns: 2,
        initialData: followUpInitialData(fields, options, row || { assigned_to: lead.assigned_to }),
        fields,
        onSubmit: async ({ inputValues }) => {
            const payload = followUpPayload(inputValues, lead);
            const response = editing
                ? await crmService.update("follow-ups", row.id, payload)
                : await crmService.create("follow-ups", payload);

            toastNotify.success(response.data?.message || "Follow-up saved.");
            onChanged?.();
            return response;
        },
    });
}

function followUpFormFields(options = {}, row = null) {
    const editing = Boolean(row);
    const reminderOptions = reminderConfig(options);
    const minFollowUpAt = editing ? minEditableDatetime(row.follow_up_at, toDatetimeLocal) : "now";

    return [
        { name: "follow_up_type", label: "Contact Method", errorMessage: "Contact method is required", type: "select", required: true, options: selectOptions(options.follow_up_type), colSpan: "full" },
        { name: "follow_up_at", label: "Contact / Follow-up Time", type: "datetime-local", required: true, min: minFollowUpAt, placeholder: "Select date and time" },
        { name: "assigned_to", label: "Assigned To", type: "select", options: selectOptions(options.assigned_to) },
        {
            name: "description",
            label: "Follow-up Purpose",
            type: "textarea",
            placeholder: "Enter why staff should follow up.",
            rows: 2,
            colSpan: "full",
        },
        {
            name: "send_reminder",
            label: "",
            type: "checkbox",
            options: [{ value: "true", label: "Send reminder" }],
            default: reminderOptions.enabled ? ["true"] : [],
            colSpan: "full",
        },
        {
            name: "reminder_offset_minutes",
            label: "Remind Before",
            type: "select",
            options: REMINDER_OFFSET_OPTIONS,
            default: reminderOptions.offset,
            onDepend: { dependField: "send_reminder", value: "true" },
        },
        ...(reminderOptions.channels.length > 0 ? [{
            name: "reminder_channels",
            label: "Additional Channels",
            type: "checkbox",
            options: reminderOptions.channels,
            default: reminderOptions.defaultChannels,
            onDepend: { dependField: "send_reminder", value: "true" },
        }] : []),
    ];
}

function followUpInitialData(fields, options, row = {}) {
    const values = initialFormData(fields, row);
    const optionsField = fields.find((field) => field.name === "reminder_channels") || {};
    const defaultChannels = optionsField.default || [];
    const defaultOffset = fields.find((field) => field.name === "reminder_offset_minutes")?.default || FALLBACK_REMINDER_OFFSET;
    const sendReminderDefault = fields.find((field) => field.name === "send_reminder")?.default || [];

    values.send_reminder = row.id ? (row.remind_at ? ["true"] : []) : sendReminderDefault;
    values.reminder_offset_minutes = String(row.reminder_offset_minutes || defaultOffset);
    values.reminder_channels = Array.isArray(row.reminder_channels) && row.reminder_channels.length > 0
        ? row.reminder_channels
        : defaultChannels;

    return values;
}

function followUpPayload(inputValues, lead) {
    const values = {
        ...inputValues,
        related_entity: "lead",
        related_id: lead.id,
        send_reminder: Array.isArray(inputValues.send_reminder) && inputValues.send_reminder.includes("true"),
    };

    if (!values.send_reminder) {
        values.reminder_channels = [];
        delete values.reminder_offset_minutes;
    }

    return normalizePayload("follow-ups", values);
}

function reminderConfig(options = {}) {
    const crmReminderDefaults = options.crm_settings?.notifications || {};
    const channels = options.notification_channels || [];
    const configuredChannels = new Set(channels.map((option) => option.value));
    const defaultChannels = (crmReminderDefaults.follow_up_reminder_channels || [])
        .filter((channel) => configuredChannels.has(channel));

    return {
        enabled: crmReminderDefaults.follow_up_reminders_enabled !== false,
        offset: String(crmReminderDefaults.follow_up_reminder_offset_minutes || FALLBACK_REMINDER_OFFSET),
        channels,
        defaultChannels,
    };
}
