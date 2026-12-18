const STORAGE_KEY = "settings:theme";

export const ADMIN_THEME_STORAGE_KEY = STORAGE_KEY;

export const COLOR_PRESETS = {
    primary: ["#0E7CF0", "#2563EB", "#0F766E", "#DC2626", "#7C3AED", "#EA580C"],
    accent: ["#F97316", "#14B8A6", "#EC4899", "#EAB308", "#8B5CF6", "#22C55E"],
};

export const FONT_OPTIONS = [
    {
        value: "system",
        label: "System Sans",
        description: "Neutral default stack for operational consistency.",
        body: 'Inter, "Segoe UI", sans-serif',
        heading: 'Inter, "Segoe UI", sans-serif',
    },
    {
        value: "sora",
        label: "Sora",
        description: "Sharper modern headlines with a premium feel.",
        body: '"Sora", "Segoe UI", sans-serif',
        heading: '"Sora", "Segoe UI", sans-serif',
    },
    {
        value: "manrope",
        label: "Manrope",
        description: "Friendly rounded forms suited for dashboards.",
        body: '"Manrope", "Segoe UI", sans-serif',
        heading: '"Manrope", "Segoe UI", sans-serif',
    },
    {
        value: "mono",
        label: "IBM Plex Sans",
        description: "Technical and structured rhythm for dense admin work.",
        body: '"IBM Plex Sans", "Segoe UI", sans-serif',
        heading: '"IBM Plex Sans", "Segoe UI", sans-serif',
    },
];

export const RADIUS_OPTIONS = [
    {
        value: "compact",
        label: "Compact",
        description: "Tighter corners for a sharper operational interface.",
        radius: "0.5rem",
    },
    {
        value: "balanced",
        label: "Balanced",
        description: "The default mix of polish and structure.",
        radius: "0.625rem",
    },
    {
        value: "relaxed",
        label: "Relaxed",
        description: "Softer rounding for a more approachable feel.",
        radius: "0.875rem",
    },
];

export const MODE_OPTIONS = [
    {
        value: "light",
        label: "Light Mode",
        description: "Bright surfaces for daytime administration.",
    },
    {
        value: "dark",
        label: "Dark Mode",
        description: "Lower-glare interface for extended sessions.",
    },
];

export const DEFAULT_ADMIN_THEME = {
    primaryColor: "#0E7CF0",
    accentColor: "#F97316",
    mode: "light",
    radius: "balanced",
    fontFamily: "system",
};

const HEX_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const fontMap = Object.fromEntries(FONT_OPTIONS.map((option) => [option.value, option]));
const radiusMap = Object.fromEntries(RADIUS_OPTIONS.map((option) => [option.value, option]));
const modeSet = new Set(MODE_OPTIONS.map((option) => option.value));

function expandShortHex(value) {
    if (value.length !== 4) return value;
    return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`;
}

function normalizeHex(value, fallback) {
    if (typeof value !== "string") return fallback;

    const trimmed = value.trim();
    const hex = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;

    if (!HEX_PATTERN.test(hex)) return fallback;

    return expandShortHex(hex).toUpperCase();
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function hexToRgb(hex) {
    const normalized = expandShortHex(hex);
    const value = normalized.slice(1);

    return {
        r: Number.parseInt(value.slice(0, 2), 16),
        g: Number.parseInt(value.slice(2, 4), 16),
        b: Number.parseInt(value.slice(4, 6), 16),
    };
}

function rgbToHex({ r, g, b }) {
    return `#${[r, g, b]
        .map((channel) => clamp(Math.round(channel), 0, 255).toString(16).padStart(2, "0"))
        .join("")}`.toUpperCase();
}

function mixHex(baseHex, mixHexValue, weight) {
    const base = hexToRgb(baseHex);
    const mix = hexToRgb(mixHexValue);

    return rgbToHex({
        r: base.r * (1 - weight) + mix.r * weight,
        g: base.g * (1 - weight) + mix.g * weight,
        b: base.b * (1 - weight) + mix.b * weight,
    });
}

function getContrastingText(hex) {
    const { r, g, b } = hexToRgb(hex);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.6 ? "#0F172A" : "#FFFFFF";
}

export function normalizeAdminTheme(input = {}) {
    return {
        primaryColor: normalizeHex(input.primaryColor, DEFAULT_ADMIN_THEME.primaryColor),
        accentColor: normalizeHex(input.accentColor, DEFAULT_ADMIN_THEME.accentColor),
        mode: modeSet.has(input.mode) ? input.mode : DEFAULT_ADMIN_THEME.mode,
        radius: radiusMap[input.radius] ? input.radius : DEFAULT_ADMIN_THEME.radius,
        fontFamily: fontMap[input.fontFamily] ? input.fontFamily : DEFAULT_ADMIN_THEME.fontFamily,
    };
}

export function loadStoredAdminTheme() {
    if (typeof window === "undefined") return DEFAULT_ADMIN_THEME;

    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_ADMIN_THEME;

        return normalizeAdminTheme(JSON.parse(raw));
    } catch {
        return DEFAULT_ADMIN_THEME;
    }
}

export function saveAdminTheme(theme) {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeAdminTheme(theme)));
}

export function applyAdminTheme(themeInput) {
    if (typeof document === "undefined") return;

    const theme = normalizeAdminTheme(themeInput);
    const root = document.documentElement;
    const radius = radiusMap[theme.radius] || radiusMap[DEFAULT_ADMIN_THEME.radius];
    const font = fontMap[theme.fontFamily] || fontMap[DEFAULT_ADMIN_THEME.fontFamily];
    const primarySoft =
        theme.mode === "dark"
            ? mixHex(theme.primaryColor, "#FFFFFF", 0.26)
            : mixHex(theme.primaryColor, "#FFFFFF", 0.72);
    const primaryDeep =
        theme.mode === "dark"
            ? mixHex(theme.primaryColor, "#0F172A", 0.18)
            : mixHex(theme.primaryColor, "#0F172A", 0.18);
    const focusColor =
        theme.mode === "dark"
            ? mixHex(theme.primaryColor, "#FFFFFF", 0.36)
            : mixHex(theme.primaryColor, "#FFFFFF", 0.5);

    root.classList.toggle("dark", theme.mode === "dark");
    root.style.setProperty("--primary", theme.primaryColor);
    root.style.setProperty("--primary-foreground", getContrastingText(theme.primaryColor));
    root.style.setProperty("--accent", theme.accentColor);
    root.style.setProperty("--accent-foreground", getContrastingText(theme.accentColor));
    root.style.setProperty("--settings-brand", theme.primaryColor);
    root.style.setProperty("--settings-brand-deep", primaryDeep);
    root.style.setProperty("--settings-brand-soft", primarySoft);
    root.style.setProperty("--settings-focus", focusColor);
    root.style.setProperty("--radius", radius.radius);
    root.style.setProperty("--admin-font-sans", font.body);
    root.style.setProperty("--admin-font-heading", font.heading);
    root.dataset.adminThemeFont = theme.fontFamily;
}

export function applyStoredAdminTheme() {
    const theme = loadStoredAdminTheme();
    applyAdminTheme(theme);
    return theme;
}
