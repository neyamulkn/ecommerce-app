import { formatDateTime as formatConfiguredDateTime, getDateTimeInputValue } from "@backend/utils/adminDateTimeFormat";

export function formatStatusBreakdown(counts = {}) {
    const entries = Object.entries(counts || {}).filter(([, count]) => Number(count) > 0);

    if (entries.length === 0) {
        return "No status activity";
    }

    return entries.map(([status, count]) => `${display(count)} ${label(status)}`).join(", ");
}

export function toOptions(values = []) {
    return values.map((option) => {
        if (typeof option === "object") return option;
        return { value: option, label: label(option) };
    });
}

export function label(value) {
    if (value === "interested_module") {
        return "Interested Service";
    }

    return String(value || "").replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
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

export function formatDate(value) {
    return formatConfiguredDateTime(value, null, "date");
}

export function formatDateOnly(value) {
    return formatDate(value);
}

export function formatDateTime(value) {
    return formatConfiguredDateTime(value);
}

export function formatMoney(value) {
    return Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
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
