import { toDatetimeLocal } from "./taskFormatters";

export const BOOL_OPTIONS = [
    { value: "true", label: "Yes" },
    { value: "false", label: "No" },
];

export const NOTIFICATION_CHANNEL_OPTIONS = [
    { value: "email", label: "Email" },
    { value: "sms", label: "SMS" },
];

export function buildTaskOptions(meta = {}) {
    const staticOptions = meta.static || {};
    const settingOptions = meta.setting_options || {};
    const leadStages = meta.pipeline_stages?.lead || [];
    const staffOptions = (meta.staff || []).map((staff) => ({
        value: staff.id,
        label: staff.name || staff.email || `Staff #${staff.id}`,
        name: staff.name || "",
        email: staff.email || "",
        description: staff.email || "",
    }));

    return {
        assigned_to: staffOptions,
        staff_id: staffOptions,
        customer_type: staticOptions.customer_types || [],
        customer_group: staticOptions.customer_groups || [],
        customer_source: staticOptions.customer_sources || [],
        preferred_contact_channel: staticOptions.preferred_contact_channels || ["phone", "email", "whatsapp", "sms"],
        preferred_language: staticOptions.preferred_languages || [],
        source: staticOptions.lead_sources || [],
        status: leadStages.map((stage) => ({ value: stage.key, label: stage.name })),
        priority: optionRows(settingOptions.task_priorities || staticOptions.priorities || []),
        tags: staticOptions.lead_tags || [],
        task_status: staticOptions.task_statuses || [],
        follow_up_status: staticOptions.follow_up_statuses || [],
        interested_module: staticOptions.interested_services || [],
        follow_up_type: staticOptions.follow_up_types || [],
        document_type: staticOptions.document_types || [],
        currency: staticOptions.currencies || [],
        is_private: BOOL_OPTIONS,
        is_pinned: BOOL_OPTIONS,
        notification_channels: NOTIFICATION_CHANNEL_OPTIONS,
        crm_settings: meta.crm_settings || {},
    };
}

export function defaultOptionValue(options = []) {
    const rows = Array.isArray(options) ? options : [];
    const defaultOption = rows.find((option) => option?.is_default);
    const option = defaultOption || rows[0];

    if (!option) {
        return "";
    }

    return String(option.value ?? option.key ?? option.name ?? option);
}

export function initialTaskFormData(fields, row = {}) {
    return fields.reduce((values, field) => {
        const name = typeof field === "string" ? field : field.name;

        values[name] = normalizeInitialValue(name, row?.[name]);
        return values;
    }, {});
}

export function normalizeTaskPayload(entity, inputValues) {
    const source = Object.fromEntries(
        Object.entries(inputValues).filter(([, value]) => value !== "" && value !== null && value !== undefined)
    );

    ["is_private", "is_pinned", "portal_enabled"].forEach((field) => {
        if (source[field] !== undefined) {
            source[field] = source[field] === true || source[field] === "true";
        }
    });

    if (typeof source.tags === "string") {
        source.tags = source.tags.split(",").map((value) => value.trim()).filter(Boolean);
    }

    ["contacts", "addresses", "custom_fields", "metadata"].forEach((field) => {
        if (typeof source[field] === "string") {
            try {
                source[field] = JSON.parse(source[field]);
            } catch {
                delete source[field];
            }
        }
    });

    if (entity === "documents") {
        const formData = new FormData();
        Object.entries(source).forEach(([key, value]) => formData.append(key, value));
        return formData;
    }

    return source;
}

function normalizeInitialValue(field, value) {
    if (["is_private", "is_pinned", "portal_enabled"].includes(field)) {
        return String(value === true || value === 1 || value === "1" || value === "true");
    }

    if (field.endsWith("_at")) {
        return toDatetimeLocal(value);
    }

    if (["expected_closing_date", "valid_until"].includes(field)) {
        return value ? String(value).slice(0, 10) : "";
    }

    if (field === "tags" && Array.isArray(value)) {
        return value.join(", ");
    }

    if (["contacts", "addresses", "custom_fields", "metadata"].includes(field) && value) {
        return JSON.stringify(value, null, 2);
    }

    return value ?? "";
}

function optionRows(values = []) {
    return values.map((option) => {
        if (typeof option === "object") {
            return {
                ...option,
                value: option.value ?? option.key,
                label: option.label ?? option.name ?? option.key,
            };
        }

        return option;
    });
}
