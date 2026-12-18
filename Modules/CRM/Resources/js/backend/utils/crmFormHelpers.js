import { toDatetimeLocal, toOptions } from "./crmFormatters";

export const BOOL_OPTIONS = [
    { value: "true", label: "Yes" },
    { value: "false", label: "No" },
];

export const CUSTOMER_TYPE_OPTIONS = [
    { value: "individual", label: "Individual" },
    { value: "company", label: "Company" },
];


export function buildCrmOptions(meta = {}) {
    const staticOptions = meta.static || {};
    const leadStages = meta.pipeline_stages?.lead || [];
    const staffOptions = (meta.staff || []).map((staff) => ({
        value: staff.id,
        label: staff.name || staff.email || `Staff #${staff.id}`,
        name: staff.name || "",
        email: staff.email || "",
        description: staff.email || "",
        is_default: Boolean(staff.is_default),
    }));

    return {
        assigned_to: staffOptions,
        staff_id: staffOptions,
        customer_type: CUSTOMER_TYPE_OPTIONS,
        customer_group: staticOptions.customer_groups || [],
        customer_source: staticOptions.customer_sources || [],
        preferred_contact_channel: staticOptions.preferred_contact_channels || ["phone", "email", "whatsapp", "sms"],
        preferred_language: staticOptions.preferred_languages || [],
        source: staticOptions.lead_sources || [],
        status: leadStages.map((stage) => ({
            value: stage.key,
            label: stage.name,
            color: stage.color,
            is_default: Boolean(stage.is_default),
        })),
        priority: staticOptions.priorities || [],
        tags: staticOptions.tags || staticOptions.lead_tags || [],
        task_status: staticOptions.task_statuses || [],
        follow_up_status: staticOptions.follow_up_statuses || [],
        interested_module: staticOptions.interested_services || [],
        follow_up_type: staticOptions.follow_up_types || [],
        document_type: staticOptions.document_types || [],
        is_private: BOOL_OPTIONS,
        is_pinned: BOOL_OPTIONS,
        notification_channels: meta.notification_channels || [],
        crm_settings: meta.crm_settings || {},
    };
}

export function initialFormData(fields, row = {}) {
    return fields.reduce((values, field) => {
        const name = typeof field === "string" ? field : field.name;
        const hasRowValue = Object.prototype.hasOwnProperty.call(row || {}, name);
        const defaultValue = typeof field === "string" ? undefined : field.default ?? defaultValueFromOptions(field);

        values[name] = normalizeInitialValue(name, hasRowValue ? row?.[name] : defaultValue, field);
        return values;
    }, {});
}

export function normalizePayload(entity, inputValues) {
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

function normalizeInitialValue(field, value, config = {}) {
    if (["multi-select", "tags-input"].includes(config?.type)) {
        if (Array.isArray(value)) {
            return value.map(String);
        }

        if (typeof value === "string") {
            return value.split(",").map((item) => item.trim()).filter(Boolean);
        }

        return [];
    }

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

function defaultValueFromOptions(field = {}) {
    if (!Array.isArray(field.options)) {
        return undefined;
    }

    const defaults = toOptions(field.options).filter((option) => isTruthy(option.is_default ?? option.default));

    if (defaults.length === 0) {
        return undefined;
    }

    if (["multi-select", "tags-input"].includes(field.type)) {
        return defaults.map((option) => option.value);
    }

    return defaults[0].value;
}

function isTruthy(value) {
    return value === true || value === 1 || value === "1" || value === "true";
}
