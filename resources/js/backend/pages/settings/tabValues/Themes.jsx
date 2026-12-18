import { Check, ChevronDown, RefreshCcw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import InfoAlert from "@/backend/components/alert/InfoAlert";
import CommonButton from "@/backend/components/button/Button";
import SecondaryButton from "@/backend/components/button/SecondaryButton";

import api from "@backend/api/axios";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import { toastNotify } from "@backend/utils/toast";

import { SettingsCard } from "../components";
import { buttonColors, colorPresets, isValidHex, readabilityWarnings, readableTextOn, tint } from "./themeColors";

const defaultTheme = {
    active_theme: "default",
    primary_color: "#2563EB",
    secondary_color: "#0F766E",
    accent_color: "#F59E0B",
    background_color: "#FFFFFF",
    text_color: "#111827",
    corner_style: "soft",
    button_background_color: "",
    button_text_color: "",
    secondary_button_color: "",
};

const colorFields = {
    primary_color: {
        label: "Primary Color",
        description: "Your main brand color: buttons, selected tabs and filters, icons and links. Light tabs use a pale version of it.",
    },
    text_color: {
        label: "Text Color",
        description: "Paragraphs and other reading text.",
    },
    background_color: {
        label: "Background Color",
        description: "Page and card background.",
    },
    secondary_color: {
        label: "Secondary Color",
        description: "Supporting brand color.",
    },
    accent_color: {
        label: "Accent Color",
        description: "Highlights such as badges.",
    },
    button_background_color: {
        label: "Button Color",
        description: "Only if main buttons should differ from Primary.",
        automatic: "Same as Primary",
    },
    button_text_color: {
        label: "Button Text Color",
        description: "White or dark is chosen for you so the text stays readable.",
        automatic: "Chosen for you",
    },
    secondary_button_color: {
        label: "Outline Button Color",
        description: "The border and text of secondary buttons.",
        automatic: "Same as Primary",
    },
};

const basicColors = ["primary_color", "text_color", "background_color"];
const optionalColors = ["secondary_color", "accent_color"];
const advancedColors = ["button_background_color", "button_text_color", "secondary_button_color"];
const automaticColors = new Set(advancedColors);

const cornerOptions = [
    { value: "soft", label: "Soft", radius: "10px" },
    { value: "balanced", label: "Balanced", radius: "6px" },
    { value: "sharp", label: "Sharp", radius: "2px" },
];

const samePreset = (theme, preset) =>
    ["primary_color", "text_color", "background_color"].every(
        (key) => normalizeHex(theme[key]) === normalizeHex(preset[key])
    );

export default function ThemeSettings() {
    const [theme, setTheme] = useState(defaultTheme);
    const [themeOptions, setThemeOptions] = useState([
        { value: "default", label: "Default" },
    ]);
    const [styleDefaults, setStyleDefaults] = useState({});
    const [styleSettings, setStyleSettings] = useState([]);
    const [advancedOpen, setAdvancedOpen] = useState(false);
    const [originalPayload, setOriginalPayload] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const { refresh } = useSettingsContext();

    const setValue = (key, value) => {
        setTheme((prev) => ({ ...prev, [key]: value }));
    };

    const errors = useMemo(() => {
        return Object.fromEntries(
            Object.keys(colorFields).map((key) => [
                key,
                isValidHex(theme[key]) || (automaticColors.has(key) && !theme[key])
                    ? ""
                    : "Use a color code like #2563EB.",
            ])
        );
    }, [theme]);

    const isValid = useMemo(() => {
        return Object.values(errors).every((message) => !message);
    }, [errors]);

    const warnings = useMemo(() => (isValid ? readabilityWarnings(theme) : []), [isValid, theme]);

    const buildPayload = useCallback(() => {
        return {
            active_theme: theme.active_theme,
            primary_color: normalizeHex(theme.primary_color),
            secondary_color: normalizeHex(theme.secondary_color),
            accent_color: normalizeHex(theme.accent_color),
            background_color: normalizeHex(theme.background_color),
            text_color: normalizeHex(theme.text_color),
            corner_style: theme.corner_style,
            button_background_color: normalizeHex(theme.button_background_color),
            button_text_color: normalizeHex(theme.button_text_color),
            secondary_button_color: normalizeHex(theme.secondary_button_color),
        };
    }, [theme]);

    const applySettings = useCallback((settings = {}) => {
        // Keep only the fields this page edits, so settings saved by older versions never look like unsaved changes.
        const next = Object.fromEntries(
            Object.keys(defaultTheme).map((key) => [key, settings?.[key] ?? defaultTheme[key]])
        );

        setTheme(next);
        setOriginalPayload(next);
        // A saved override is opened so it cannot be missed.
        if (advancedColors.some((key) => next[key])) setAdvancedOpen(true);
    }, []);

    const isDirty = useMemo(() => {
        if (!originalPayload) {
            return false;
        }

        return serializePayload(buildPayload()) !== serializePayload(originalPayload);
    }, [buildPayload, originalPayload]);

    const loadSettings = useCallback(async () => {
        setLoading(true);
        try {
            const response = await api.get("/settings/theme");
            const availableThemes = response.data?.available_themes;

            if (Array.isArray(availableThemes) && availableThemes.length > 0) {
                setThemeOptions(availableThemes);
            }

            setStyleDefaults(response.data?.meta?.style_defaults || {});
            setStyleSettings(response.data?.meta?.style_settings || []);
            applySettings(response.data?.data || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load theme settings.");
        } finally {
            setLoading(false);
        }
    }, [applySettings]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const handleSave = useCallback(async () => {
        if (!isValid) {
            toastNotify.error("Please fix theme setting errors before saving.");
            return;
        }

        if (!isDirty) {
            toastNotify.info("No theme changes to save.");
            return;
        }

        setSaving(true);
        try {
            const payload = buildPayload();
            const response = await api.put("/settings/theme", payload);
            applySettings(response.data?.data || payload);
            await refresh?.();
            toastNotify.success(response.data?.message || "Theme settings saved successfully.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save theme settings.");
        } finally {
            setSaving(false);
        }
    }, [applySettings, buildPayload, isDirty, isValid, refresh]);

    const activeThemeLabel = useMemo(() => {
        const active = originalPayload?.active_theme || theme.active_theme;

        return themeOptions.find((option) => option.value === active)?.label || active;
    }, [originalPayload, theme.active_theme, themeOptions]);

    const handleReset = useCallback(() => {
        applySettings(originalPayload || {});
    }, [applySettings, originalPayload]);

    const applyPreset = (preset) => {
        setTheme((prev) => ({
            ...prev,
            primary_color: preset.primary_color,
            text_color: preset.text_color,
            background_color: preset.background_color,
            button_background_color: "",
            button_text_color: "",
            secondary_button_color: "",
        }));
    };

    const useThemeDefaults = () => {
        setTheme((prev) => ({
            ...prev,
            ...Object.fromEntries(
                Object.keys(styleDefaults).map((key) => [key, styleDefaults[key] ?? defaultTheme[key]])
            ),
        }));
    };

    // The default theme uses these two; another theme shows them once its theme.json connects them.
    const visibleOptionalColors = optionalColors.filter(
        (key) => (originalPayload?.active_theme || theme.active_theme) === "default" || styleSettings.includes(key)
    );

    return (
        <div className="space-y-6">
            <SettingsCard title="Active Theme">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-cGray600">
                        Your website currently uses{" "}
                        <span className="font-semibold text-cPageTitle">{activeThemeLabel}</span>. The colors and
                        styles below apply to it.
                    </p>
                    <Link to="/admin/themes" className="text-sm font-semibold text-primary hover:underline">
                        Change theme
                    </Link>
                </div>
            </SettingsCard>

            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="space-y-6">
                    <SettingsCard title="Color Presets">
                        <p className="text-sm text-cGray500">Start from a ready color set, then adjust if you need to.</p>
                        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                            {colorPresets.map((preset) => {
                                const selected = samePreset(theme, preset);
                                return (
                                    <button
                                        key={preset.key}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => applyPreset(preset)}
                                        className={`flex items-center gap-3 rounded-xl border p-3 text-left transition hover:border-cGray300 ${selected ? "border-primary ring-1 ring-primary" : "common-border-color"}`}
                                    >
                                        <span
                                            className="grid size-9 shrink-0 place-items-center rounded-full"
                                            style={{ backgroundColor: preset.primary_color, color: readableTextOn(preset.primary_color) }}
                                        >
                                            {selected ? <Check size={16} /> : null}
                                        </span>
                                        <span className="text-sm font-semibold text-cPageTitle">{preset.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </SettingsCard>

                    <SettingsCard title="Brand Colors">
                        <div className="grid gap-4 2xl:grid-cols-2">
                            {[...basicColors, ...visibleOptionalColors].map((key) => (
                                <ColorField
                                    key={key}
                                    name={key}
                                    value={theme[key]}
                                    error={errors[key]}
                                    onChange={(value) => setValue(key, value)}
                                />
                            ))}
                        </div>
                        <div>
                            <button
                                type="button"
                                onClick={useThemeDefaults}
                                className="text-sm font-semibold text-primary hover:underline"
                            >
                                Use theme default colors
                            </button>
                        </div>
                    </SettingsCard>

                    <SettingsCard title="Corner Style">
                        <div className="grid grid-cols-3 gap-3">
                            {cornerOptions.map((option) => {
                                const selected = theme.corner_style === option.value;
                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => setValue("corner_style", option.value)}
                                        className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition hover:border-cGray300 ${selected ? "border-primary ring-1 ring-primary" : "common-border-color"}`}
                                    >
                                        <span
                                            className="h-8 w-full max-w-24"
                                            style={{ backgroundColor: theme.primary_color, borderRadius: option.radius }}
                                        />
                                        <span className="text-sm font-semibold text-cPageTitle">{option.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </SettingsCard>

                    <SettingsCard title="Advanced Button Colors">
                        <button
                            type="button"
                            aria-expanded={advancedOpen}
                            onClick={() => setAdvancedOpen((open) => !open)}
                            className="flex w-full items-center justify-between gap-3 text-left"
                        >
                            <span className="text-sm text-cGray500">
                                Most websites do not need these. Leave them empty and buttons follow Primary.
                            </span>
                            <ChevronDown size={18} className={`shrink-0 text-cGray500 transition ${advancedOpen ? "rotate-180" : ""}`} />
                        </button>
                        {advancedOpen ? (
                            <div className="grid gap-4 2xl:grid-cols-2">
                                {advancedColors.map((key) => (
                                    <ColorField
                                        key={key}
                                        name={key}
                                        value={theme[key]}
                                        fallback={automaticFallback(key, theme)}
                                        error={errors[key]}
                                        onChange={(value) => setValue(key, value)}
                                    />
                                ))}
                            </div>
                        ) : null}
                    </SettingsCard>
                </div>

                <div className="space-y-4 xl:sticky xl:top-4">
                    <SettingsCard title="Live Preview">
                        <ThemePreview theme={theme} />
                        {warnings.map((warning) => (
                            <p key={warning} role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                                {warning}
                            </p>
                        ))}
                        <InfoAlert message="Emails and invoices also use your Primary color." />
                    </SettingsCard>
                </div>
            </div>

            <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-start gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
                <SecondaryButton
                    label="Reset"
                    leftSvgIcon={<RefreshCcw size={16} />}
                    onClick={handleReset}
                    isDisabled={!isDirty || saving || loading}
                />
                <CommonButton
                    label="Save Changes"
                    loadingText="Saving..."
                    onClick={handleSave}
                    isDisabled={!isDirty || !isValid || loading}
                    isLoading={saving}
                />
            </div>
        </div>
    );
}

/** What an empty advanced color resolves to, shown in its swatch. */
function automaticFallback(key, theme) {
    const colors = buttonColors({ ...theme, [key]: "" });

    return { button_background_color: colors.background, button_text_color: colors.text, secondary_button_color: colors.outline }[key];
}

/** A small search box with the site's own kinds of controls, so admins see what each color changes. */
function ThemePreview({ theme }) {
    const valid = (key, fallback) => (isValidHex(theme[key]) ? theme[key] : fallback);
    const primary = valid("primary_color", defaultTheme.primary_color);
    const text = valid("text_color", defaultTheme.text_color);
    const background = valid("background_color", defaultTheme.background_color);
    const button = buttonColors({ ...theme, primary_color: primary });
    const radius = cornerOptions.find((option) => option.value === theme.corner_style)?.radius || "10px";
    // Corner Style shapes buttons; tabs and filters keep their pill shape.
    const selected = { backgroundColor: primary, color: readableTextOn(primary), borderRadius: "100px" };
    const light = { backgroundColor: tint(primary, 0.1), color: primary, borderRadius: "100px" };

    return (
        <div className="rounded-xl border common-border-color p-4" style={{ backgroundColor: background, color: text }}>
            <div className="flex flex-wrap gap-2 text-sm font-semibold">
                <span className="px-3 py-1.5" style={selected}>Products</span>
                <span className="px-3 py-1.5" style={light}>Deals</span>
                <span className="px-3 py-1.5" style={light}>Brands</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                <span className="border px-2.5 py-1" style={{ borderColor: tint(text, 0.2), borderRadius: "100px" }}>In stock</span>
                <span className="px-2.5 py-1" style={selected}>On sale</span>
            </div>
            <div className="mt-3 flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate border px-3 py-2.5 text-sm" style={{ borderColor: tint(text, 0.2), borderRadius: "10px" }}>
                    Search products
                </span>
                <span
                    className="inline-flex shrink-0 items-center gap-1.5 px-4 py-2.5 text-sm font-semibold"
                    style={{ backgroundColor: button.background, color: button.text, borderRadius: radius }}
                >
                    <Search size={15} /> Search
                </span>
            </div>
            <p className="mt-3 text-sm">
                Looking for your next adventure? <span className="font-semibold" style={{ color: primary }}>Shop now</span>
            </p>
            <span
                className="mt-3 inline-block border px-3 py-1.5 text-sm font-semibold"
                style={{ borderColor: button.outline, color: button.outline, borderRadius: radius }}
            >
                Outline button
            </span>
        </div>
    );
}

function ColorField({ name, value, fallback = "", error, onChange }) {
    const field = colorFields[name];
    const automatic = Boolean(field.automatic) && !value;

    return (
        <div className="rounded-xl border common-border-color p-4">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="text-sm font-semibold text-cPageTitle">{field.label}</p>
                    <p className="mt-1 text-xs text-cGray500">{field.description}</p>
                </div>
                <input
                    type="color"
                    aria-label={`Choose ${field.label}`}
                    title={`Choose ${field.label}`}
                    value={isValidHex(value) ? value : isValidHex(fallback) ? fallback : "#000000"}
                    onChange={(event) => onChange(event.target.value.toUpperCase())}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-cGray200 bg-white p-1"
                />
            </div>

            <input
                type="text"
                aria-label={`${field.label} code`}
                value={value || ""}
                onChange={(event) => onChange(event.target.value.toUpperCase())}
                placeholder={automatic ? field.automatic : "#2563EB"}
                maxLength={7}
                className={`mt-3 h-10 w-full rounded-lg border px-3 text-sm font-semibold outline-none ${
                    error ? "border-red-400 text-red-600" : "border-cGray200 text-cGray700"
                }`}
            />

            {field.automatic && value ? (
                <button type="button" onClick={() => onChange("")} className="mt-2 text-xs font-semibold text-primary hover:underline">
                    Back to automatic
                </button>
            ) : null}

            {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
        </div>
    );
}

function normalizeHex(value) {
    return String(value || "").toUpperCase();
}

function serializePayload(payload) {
    return JSON.stringify(payload || {});
}
