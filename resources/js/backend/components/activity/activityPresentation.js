import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

export const ACTIVITY_TONES = {
    amber: "border-amber-200 bg-amber-50 text-amber-700",
    blue: "border-blue-200 bg-blue-50 text-blue-700",
    cyan: "border-cyan-200 bg-cyan-50 text-cyan-700",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
    indigo: "border-indigo-200 bg-indigo-50 text-indigo-700",
    orange: "border-orange-200 bg-orange-50 text-orange-700",
    red: "border-red-200 bg-red-50 text-red-700",
    rose: "border-rose-200 bg-rose-50 text-rose-700",
    sky: "border-sky-200 bg-sky-50 text-sky-700",
    slate: "border-slate-200 bg-slate-50 text-slate-700",
    teal: "border-teal-200 bg-teal-50 text-teal-700",
    violet: "border-violet-200 bg-violet-50 text-violet-700",
};

const TIMELINE_PRESENTATION = {
    activity: { icon: "Activity", tone: "slate" },
    appointment: { icon: "Landmark", tone: "indigo" },
    order: { icon: "ShoppingBag", tone: "sky" },
    checklist: { icon: "ClipboardCheck", tone: "violet" },
    comment: { icon: "MessageSquare", tone: "sky" },
    document: { icon: "FileCheck2", tone: "cyan" },
    note: { icon: "NotebookPen", tone: "slate" },
    payment: { icon: "WalletCards", tone: "emerald" },
    stage: { icon: "Route", tone: "amber" },
    status: { icon: "CheckCircle", tone: "teal" },
    task: { icon: "ClipboardCheck", tone: "violet" },
};

const AUDIT_PRESENTATION = {
    alert: { icon: "AlertTriangle", tone: "red" },
    created: { icon: "Plus", tone: "blue" },
    deleted: { icon: "Trash2", tone: "rose" },
    event: { icon: "Activity", tone: "slate" },
    login: { icon: "LogIn", tone: "emerald" },
    logout: { icon: "LogOut", tone: "slate" },
    security: { icon: "Shield", tone: "red" },
    updated: { icon: "RefreshCw", tone: "amber" },
};

const MODULE_TONES = ["blue", "emerald", "amber", "violet", "sky", "teal", "indigo", "rose"];

export function labelizeActivity(value, fallback = "Activity") {
    const segment = String(value || fallback).split(".").pop();

    return segment.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function normalizeActivityKind(item = {}) {
    const haystack = `${item.group || ""} ${item.type || ""} ${item.event_key || item.eventKey || ""} ${item.title || ""}`.toLowerCase();

    if (haystack.includes("appointment")) return "appointment";
    if (haystack.includes("order")) return "order";
    if (haystack.includes("checklist")) return "checklist";
    if (haystack.includes("comment")) return "comment";
    if (haystack.includes("document") || haystack.includes("file")) return "document";
    if (haystack.includes("note")) return "note";
    if (haystack.includes("payment") || haystack.includes("invoice") || haystack.includes("refund")) return "payment";
    if (haystack.includes("stage") || haystack.includes("workflow")) return "stage";
    if (haystack.includes("status")) return "status";
    if (haystack.includes("task")) return "task";

    return "activity";
}

export function auditAction(item = {}) {
    const value = `${item.type || ""} ${item.event_key || item.eventKey || ""}`.toLowerCase();

    if (item.severity === "critical" || value.includes("permission") || value.includes("password") || value.includes("role_")) return "security";
    if (item.severity === "warning" || value.includes("failed") || value.includes("alert") || value.includes("error")) return "alert";
    if (value.includes("logout")) return "logout";
    if (value.includes("login")) return "login";
    if (value.includes("delete") || value.includes("remove") || value.includes("cancel")) return "deleted";
    if (value.includes("create") || value.includes("generate") || value.includes("record")) return "created";
    if (value.includes("update") || value.includes("change") || value.includes("approve") || value.includes("complete") || value.includes("reset")) return "updated";

    return "event";
}

export function activityPresentation(item = {}, mode = "timeline") {
    const key = mode === "audit" ? auditAction(item) : (item.kind || normalizeActivityKind(item));
    const presentation = mode === "audit" ? AUDIT_PRESENTATION[key] : TIMELINE_PRESENTATION[key];
    const color = normalizeColor(item.color) || presentation?.tone || "slate";

    return {
        icon: item.icon || presentation?.icon || "Activity",
        key,
        label: mode === "audit" ? labelizeActivity(item.type || key) : labelizeActivity(key),
        tone: ACTIVITY_TONES[color] || ACTIVITY_TONES.slate,
    };
}

export function moduleTone(moduleKey) {
    const hash = [...String(moduleKey || "general")].reduce((total, character) => total + character.charCodeAt(0), 0);

    return ACTIVITY_TONES[MODULE_TONES[hash % MODULE_TONES.length]];
}

export function severityTone(severity) {
    if (severity === "critical") return ACTIVITY_TONES.red;
    if (severity === "warning") return ACTIVITY_TONES.amber;

    return ACTIVITY_TONES.slate;
}

export function activityActor(item = {}) {
    const actor = item.actor_name || item.user?.name || item.actor?.name || item.actor || item.staff || item.created_by_name;

    return typeof actor === "string" && actor.trim() ? actor : "System";
}

export function activityActorRole(item = {}) {
    return item.actor_role || item.user?.roles?.join(", ") || (item.user ? "Staff" : labelizeActivity(item.actor_type || "system"));
}

export function activityInitials(item = {}) {
    return String(activityActor(item)).split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export function activityDevice(userAgent) {
    if (!userAgent) return "System / unavailable";

    const browser = userAgent.includes("Edg/") ? "Edge" : userAgent.includes("Firefox/") ? "Firefox" : userAgent.includes("Chrome/") ? "Chrome" : userAgent.includes("Safari/") ? "Safari" : "Browser";
    const platform = userAgent.includes("Windows") ? "Windows" : userAgent.includes("Android") ? "Android" : /iPhone|iPad/.test(userAgent) ? "iOS" : userAgent.includes("Mac OS") ? "macOS" : userAgent.includes("Linux") ? "Linux" : "Unknown OS";

    return `${browser} · ${platform}`;
}

export function activityDayLabel(value) {
    const date = new Date(value);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (sameDay(date, today)) return "Today";
    if (sameDay(date, yesterday)) return "Yesterday";

    return formatDateTime(value, null, "date");
}

function sameDay(first, second) {
    return first.getFullYear() === second.getFullYear()
        && first.getMonth() === second.getMonth()
        && first.getDate() === second.getDate();
}

function normalizeColor(color) {
    if (color === "green") return "emerald";
    if (color === "purple") return "violet";

    return color;
}
