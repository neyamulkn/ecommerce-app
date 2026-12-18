import { Badge } from "@backend/components/ui/badge";
import { display } from "../../utils/crmFormatters";

export function CrmOptionBadge({ value, group, meta, fallbackClassName }) {
    const option = optionForValue(meta, group, value);
    const color = option?.color || defaultOptionColor(group, value);

    return (
        <Badge variant="outline" className={fallbackClassName || fallbackBadgeClassName(group, value)} style={badgeStyle(color)}>
            {option?.name || display(value)}
        </Badge>
    );
}

export function CrmBooleanBadge({ value, trueLabel = "Yes", falseLabel = "No" }) {
    const active = value === true || value === 1 || value === "1" || value === "true";
    const className = active
        ? "border-violet-200 bg-violet-50 text-violet-700"
        : "border-slate-200 bg-slate-50 text-slate-600";

    return (
        <Badge variant="outline" className={className}>
            {active ? trueLabel : falseLabel}
        </Badge>
    );
}

export function CrmStatusBadge({ entity, value, meta }) {
    const group = {
        customers: "customer_statuses",
        "follow-ups": "follow_up_statuses",
        tasks: "task_statuses",
    }[entity];
    const pipelineStage = entity === "leads"
        ? (meta?.pipeline_stages?.lead || []).find((stage) => sameOption(stage, value))
        : null;
    const option = pipelineStage || optionForValue(meta, group, value);

    return (
        <Badge variant="outline" className={statusBadgeClassName(value)} style={badgeStyle(option?.color)}>
            {option?.name || display(value)}
        </Badge>
    );
}

export function CrmPriorityBadge({ value }) {
    return (
        <Badge variant="outline" className={`capitalize ${priorityBadgeClassName(value)}`}>
            {display(value)}
        </Badge>
    );
}

function optionForValue(meta = {}, group, value) {
    if (!group) {
        return null;
    }

    return (meta.setting_options?.[group] || []).find((option) => sameOption(option, value)) || null;
}

function sameOption(option, value) {
    const current = normalizeOptionValue(value);

    return [option?.key, option?.name, option?.value]
        .filter((item) => item !== undefined && item !== null)
        .some((item) => normalizeOptionValue(item) === current);
}

function normalizeOptionValue(value) {
    return String(value || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

function fallbackBadgeClassName(group, value) {
    if (group?.includes("status")) {
        return statusBadgeClassName(value);
    }

    return "border-slate-200 bg-slate-50 text-slate-700";
}

function statusBadgeClassName(value) {
    const key = String(value || "").toLowerCase();

    if (["completed", "closed", "accepted", "converted", "active"].includes(key)) {
        return "border-emerald-200 bg-emerald-50 text-emerald-700";
    }

    if (["in_progress", "contacted", "sent", "waiting", "pending", "open", "draft"].includes(key)) {
        return "border-sky-200 bg-sky-50 text-sky-700";
    }

    if (["missed", "expired"].includes(key)) {
        return "border-amber-200 bg-amber-50 text-amber-700";
    }

    if (["cancelled", "rejected", "blocked", "lost"].includes(key)) {
        return "border-red-200 bg-red-50 text-red-700";
    }

    return "border-slate-200 bg-slate-50 text-slate-700";
}

function priorityBadgeClassName(value) {
    return {
        urgent: "border-red-200 bg-red-50 text-red-700",
        high: "border-orange-200 bg-orange-50 text-orange-700",
        medium: "border-amber-200 bg-amber-50 text-amber-700",
        low: "border-slate-200 bg-slate-50 text-slate-600",
    }[value] || "border-slate-200 bg-slate-50 text-slate-700";
}

function defaultOptionColor(group, value) {
    const key = normalizeOptionValue(value);
    const colors = {
        follow_up_types: {
            call: "#0ea5e9",
            email: "#2563eb",
            whatsapp: "#16a34a",
            meeting: "#7c3aed",
        },
        document_types: {
            passport: "#0891b2",
            nid: "#ca8a04",
            company: "#7c3aed",
            general: "#64748b",
        },
    };

    return colors[group]?.[key] || null;
}

function badgeStyle(color) {
    if (!isHexColor(color)) {
        return undefined;
    }

    return {
        borderColor: hexToRgba(color, 0.35),
        backgroundColor: hexToRgba(color, 0.1),
        color,
    };
}

function hexToRgba(hex, alpha) {
    const normalized = hex.replace("#", "");
    const full = normalized.length === 3
        ? normalized.split("").map((part) => `${part}${part}`).join("")
        : normalized;
    const value = Number.parseInt(full, 16);
    const red = (value >> 16) & 255;
    const green = (value >> 8) & 255;
    const blue = value & 255;

    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function isHexColor(value) {
    return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(value || ""));
}
