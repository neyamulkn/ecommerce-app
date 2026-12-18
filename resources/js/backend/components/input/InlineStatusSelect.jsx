import { ChevronDown, LoaderCircle } from "lucide-react";

import { cn } from "@backend/lib/utils";

export default function InlineStatusSelect({
    onChange,
    options = [],
    value = "",
    placeholder = "Select status",
    radius = "full",
    size = "sm",
    title = "Change status",
    className = "",
    disabled = false,
    loading = false,
}) {
    const normalizedOptions = normalizeOptions(options);
    const selectedOption = normalizedOptions.find((option) => String(option.value) === String(value)) || null;
    const sizeStyles = sizeStyle(size);
    const radiusStyles = radiusStyle(radius);

    return (
        <div className="relative inline-flex max-w-full items-center">
            <select
                value={value || ""}
                disabled={disabled || loading}
                title={title}
                className={cn(
                    "w-full appearance-none border border-slate-200 bg-slate-50 font-semibold outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-70",
                    loading ? "cursor-wait disabled:cursor-wait" : "cursor-pointer disabled:cursor-not-allowed",
                    sizeClassName(size),
                    radiusClassName(radius),
                    className
                )}
                style={{
                    ...(statusStyle(selectedOption?.color) || {}),
                    ...(sizeStyles || {}),
                    ...(radiusStyles || {}),
                }}
                onChange={(event) => onChange?.(event.target.value)}
            >
                {placeholder && !value ? <option value="">{placeholder}</option> : null}
                {normalizedOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
            {loading ? (
                <LoaderCircle className="pointer-events-none absolute right-2 size-3.5 animate-spin text-current" />
            ) : (
                <ChevronDown className="pointer-events-none absolute right-2 size-3.5 text-current opacity-70" />
            )}
        </div>
    );
}

function sizeClassName(size) {
    return {
        sm: "h-8 min-w-32 max-w-44 pl-3 pr-6 text-xs",
        md: "h-10 min-w-40 max-w-56 pl-3 pr-6 text-sm",
    }[size] || "min-w-32 max-w-44 pl-3 pr-6 text-xs";
}

function radiusClassName(radius) {
    return {
        full: "rounded-full",
        lg: "rounded-lg",
        md: "rounded-md",
        sm: "rounded-sm",
    }[radius] || "";
}

function sizeStyle(size) {
    return sizeClassName(size).startsWith("h-") ? undefined : { height: size };
}

function radiusStyle(radius) {
    return radiusClassName(radius) ? undefined : { borderRadius: radius };
}

function normalizeOptions(options = []) {
    return options
        .map((option) => {
            if (typeof option !== "object" || option === null) {
                return {
                    value: option,
                    label: humanize(option),
                    color: "",
                };
            }

            return {
                value: option.value ?? option.key ?? option.id ?? "",
                label: option.label ?? option.name ?? humanize(option.value ?? option.key ?? option.id),
                color: option.color || "",
            };
        })
        .filter((option) => option.value !== "");
}

function statusStyle(color) {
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

function humanize(value) {
    return String(value || "")
        .replace(/[_-]+/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
