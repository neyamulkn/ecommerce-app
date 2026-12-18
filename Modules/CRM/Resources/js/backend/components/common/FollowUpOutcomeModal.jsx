import { openFormModal } from "@backend/modal/ModalFormProvider";
import { toastNotify } from "@backend/utils/toast";

import FollowUpContactCard from "./FollowUpContactCard";
import { crmService } from "../../services/crmService";
import { toDatetimeLocal, toOptions } from "../../utils/crmFormatters";
import { normalizePayload } from "../../utils/crmFormHelpers";

const FOLLOW_UP_BEHAVIORS = new Set(["open", "contacted", "final"]);
const NEXT_CONTACT_OPTIONS = [
    { value: "1", label: "Tomorrow" },
    { value: "3", label: "In 3 days" },
    { value: "7", label: "In 1 week" },
    { value: "custom", label: "Choose a date" },
];

// 10 AM in the business time zone, which can differ from the browser's.
function daysFromNow(days) {
    const today = toDatetimeLocal(new Date().toISOString()).slice(0, 10);
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);

    return `${date.toISOString().slice(0, 10)}T10:00`;
}

export function followUpBehavior(status, statuses = []) {
    const key = String((status?.value ?? status?.key ?? status) || "").toLowerCase();
    const option = toOptions(statuses).find((item) => String(item.value).toLowerCase() === key);
    const configured = option?.metadata?.follow_up_behavior;

    return FOLLOW_UP_BEHAVIORS.has(configured) ? configured : "open";
}

export function isFollowUpResolved(status, statuses = []) {
    return followUpBehavior(status, statuses) === "final";
}

export function hasClosedFollowUpResult(followUp, statuses = []) {
    return isFollowUpResolved(followUp.status, statuses)
        || Boolean(followUp.metadata?.next_follow_up_id);
}

export function suggestsNextFollowUp(status, statuses = []) {
    const key = String(status || "").toLowerCase();
    const option = toOptions(statuses).find((item) => String(item.value).toLowerCase() === key);
    return [true, "true"].includes(option?.metadata?.suggest_next_follow_up);
}

export function openFollowUpOutcomeModal({ followUp, options = {}, onChanged }) {
    const outcomeOptions = buildOutcomeOptions(options.follow_up_status);
    const currentStatus = String(followUp.status || "");
    const initialStatus = followUpBehavior(currentStatus, options.follow_up_status) !== "open"
        && outcomeOptions.some((option) => option.value === currentStatus)
        ? currentStatus
        : "";
    const hasNextFollowUp = Boolean(followUp.next_follow_up_at);
    const suggestNextFollowUp = hasNextFollowUp || suggestsNextFollowUp(initialStatus, options.follow_up_status);

    return openFormModal({
        mode: "edit",
        title: "Update Follow-up",
        description: "Choose the contact outcome, add remarks, and schedule the next action if needed.",
        beforeFields: <FollowUpContactCard followUp={followUp} showPurpose horizontal />,
        buttonName: "Save Follow-up",
        maxWidth: "w-[min(560px,calc(100vw-2rem))]",
        formColumns: 2,
        initialData: {
            status: initialStatus,
            result: followUp.result || "",
            schedule_next: suggestNextFollowUp ? ["true"] : [],
            next_when: followUp.next_follow_up_at ? "custom" : "1",
            next_follow_up_at: followUp.next_follow_up_at ? toDatetimeLocal(followUp.next_follow_up_at) : daysFromNow(1),
            next_assigned_to: String(followUp.assigned_to || ""),
            next_follow_up_purpose: followUp.description || "Follow up with the customer.",
        },
        fields: [
            {
                name: "status",
                label: "Contact Outcome",
                type: "select",
                required: true,
                options: [{ value: "", label: "Choose contact outcome" }, ...outcomeOptions],
                colSpan: "full",
            },
            {
                name: "result",
                label: "Remarks",
                type: "textarea",
                required: true,
                maxLength: 2000,
                rows: 3,
                placeholder: "Example: Customer received the quotation and asked for a call tomorrow after discussing it with their team.",
                colSpan: "full",
            },
            {
                name: "schedule_next",
                label: "",
                type: "checkbox",
                options: [{ value: "true", label: "Schedule another follow-up" }],
                colSpan: "full",
            },
            {
                name: "next_when",
                label: "Contact Again",
                type: "select",
                options: NEXT_CONTACT_OPTIONS,
                onDepend: { dependField: "schedule_next", value: "true" },
            },
            {
                name: "next_follow_up_at",
                label: "Next Follow-up Time",
                type: "datetime-local",
                required: true,
                min: "now",
                placeholder: "Select the next contact time",
                onDepend: { dependField: "schedule_next", value: "true" },
            },
            {
                name: "next_assigned_to",
                label: "Assign Next Follow-up To",
                type: "select",
                required: true,
                options: toOptions(options.assigned_to),
                onDepend: { dependField: "schedule_next", value: "true" },
                colSpan: "full",
            },
            {
                name: "next_follow_up_purpose",
                label: "Next Action / Purpose",
                type: "textarea",
                required: true,
                maxLength: 2000,
                rows: 2,
                placeholder: "Example: Confirm the customer received the quotation and discuss pricing.",
                onDepend: { dependField: "schedule_next", value: "true" },
                colSpan: "full",
            },
        ],
        onValuesChange: ({ name, value }) => {
            if (name === "status") {
                return { schedule_next: suggestsNextFollowUp(value, options.follow_up_status) ? ["true"] : [] };
            }
            if (name === "next_when" && value !== "custom") {
                return { next_follow_up_at: daysFromNow(Number(value)) };
            }
            if (name === "next_follow_up_at") {
                return { next_when: "custom" };
            }

            return {};
        },
        onSubmit: async ({ inputValues }) => {
            const response = await crmService.update(
                "follow-ups",
                followUp.id,
                outcomePayload(followUp, inputValues),
            );

            toastNotify.success(response.data?.message || "Follow-up updated.");
            onChanged?.(response.data?.data);

            return response;
        },
    });
}

function buildOutcomeOptions(statuses = []) {
    return toOptions(statuses)
        .filter((option) => followUpBehavior(option, statuses) !== "open");
}

function outcomePayload(followUp, inputValues) {
    const scheduleNext = Array.isArray(inputValues.schedule_next)
        && inputValues.schedule_next.includes("true");

    const payload = normalizePayload("follow-ups", {
        follow_up_type: followUp.follow_up_type,
        related_entity: followUp.related_entity,
        related_type: followUp.related_type,
        related_id: followUp.related_id,
        follow_up_at: followUp.follow_up_at,
        description: followUp.description,
        assigned_to: followUp.assigned_to,
        status: inputValues.status,
        result: inputValues.result,
        next_follow_up_at: scheduleNext ? inputValues.next_follow_up_at : null,
        next_assigned_to: scheduleNext ? inputValues.next_assigned_to : null,
        next_follow_up_purpose: scheduleNext ? inputValues.next_follow_up_purpose : null,
        send_reminder: Boolean(followUp.remind_at),
        reminder_offset_minutes: followUp.reminder_offset_minutes,
        reminder_channels: Array.isArray(followUp.reminder_channels) ? followUp.reminder_channels : [],
    });

    if (!scheduleNext) {
        payload.next_follow_up_at = null;
    }

    return payload;
}
