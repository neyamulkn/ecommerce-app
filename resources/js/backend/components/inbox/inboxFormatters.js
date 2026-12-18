import {
    formatDate as formatAdminDate,
    formatDateTime as formatAdminDateTime,
    formatRelativeTime as formatAdminRelativeTime,
    formatTime as formatAdminTime,
} from "@backend/utils/adminDateTimeFormat";

export function sourceLabel(value) {
    return String(value || "Inbox")
        .replaceAll("_", " ")
        .replaceAll("-", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatDate(value) {
    return value ? formatAdminDate(value) : "-";
}

export function formatDateTime(value) {
    return value ? formatAdminDateTime(value) : "Not set";
}

export function formatTime(value) {
    return value ? formatAdminTime(value) : "";
}

export function timeAgo(value) {
    return value ? formatAdminRelativeTime(value) : "";
}