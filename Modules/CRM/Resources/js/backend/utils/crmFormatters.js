import { formatDate, getDateTimeInputValue } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency } from "@backend/utils/currencyFormat";

export function formatStatusBreakdown(counts = {}) {
    const entries = Object.entries(counts || {}).filter(([, count]) => Number(count) > 0);

    if (entries.length === 0) {
        return "No status activity";
    }

    return entries.map(([status, count]) => `${display(count)} ${label(status)}`).join(", ");
}

export function toOptions(values = []) {
    return values.map((option) => {
        if (typeof option === "object" && option !== null) {
            const value = option.value ?? option.key ?? option.id ?? "";
            const optionLabel = option.label ?? option.name ?? option.title ?? value;

            return {
                ...option,
                value: String(value),
                label: String(optionLabel),
            };
        }

        return { value: option, label: label(option) };
    });
}

export function label(value) {
    if (value === "interested_module") {
        return "Interested Service";
    }

    return String(value || "").replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// interested_module stores one or more service keys as "electronics,fashion".
export function interestedServiceKeys(value) {
    const values = Array.isArray(value) ? value : String(value || "").split(",");

    return [...new Set(values.map((item) => String(item).trim()).filter(Boolean))];
}

export function interestedServiceLabel(value, options = []) {
    const labels = new Map(toOptions(options).map((option) => [String(option.value), option.label]));
    const names = interestedServiceKeys(value).map((key) => labels.get(key) || label(key));

    return names.length ? names.join(", ") : "";
}

export function display(value) {
    if (value === true) return "Yes";
    if (value === false) return "No";
    if (value === null || value === undefined || value === "") return "-";
    if (Array.isArray(value)) return value.length ? value.map(label).join(", ") : "-";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
}

export function formatTags(value) {
    if (!Array.isArray(value)) {
        return display(value);
    }

    return value.length ? value.map(label).join(", ") : "-";
}

export function dueLabel(value) {
    if (!value) return "No follow-up";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "No follow-up";
    return date < new Date() ? "Overdue" : "Upcoming";
}

export function formatDateOnly(value) {
    if (!value) return "-";

    const datePart = String(value).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        return formatDate(value);
    }

    return formatDate(datePart);
}

export function formatMoney(value) {
    return formatCurrency(value, null, { fallback: "0" });
}

export function formatSize(value) {
    const size = Number(value || 0);
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function toDatetimeLocal(value) {
    if (!value) return "";
    return getDateTimeInputValue(value);
}
