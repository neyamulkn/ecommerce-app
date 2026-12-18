export const isValidHex = (value) => /^#[0-9A-Fa-f]{6}$/.test(String(value || ""));

const luminance = (hex) => {
    const [red, green, blue] = [1, 3, 5]
        .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
        .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

/** WCAG contrast ratio of two hex colors (1 to 21); 21 when a color is not valid, so nothing warns about it. */
export const contrastRatio = (first, second) => {
    if (!isValidHex(first) || !isValidHex(second)) return 21;
    const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);

    return (light + 0.05) / (dark + 0.05);
};

/** White or near-black, whichever is easier to read on the color. */
export const readableTextOn = (color) =>
    contrastRatio("#FFFFFF", color) >= contrastRatio("#111827", color) ? "#FFFFFF" : "#111827";

/** The color as an rgba() value, for the light tints that come from Primary. */
export const tint = (color, opacity) => {
    if (!isValidHex(color)) return "transparent";
    const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));

    return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
};

/** The button colors the settings give: an override when set, otherwise from Primary. */
export const buttonColors = (theme) => {
    const background = isValidHex(theme.button_background_color) ? theme.button_background_color : theme.primary_color;

    return {
        background,
        text: isValidHex(theme.button_text_color) ? theme.button_text_color : readableTextOn(background),
        outline: isValidHex(theme.secondary_button_color) ? theme.secondary_button_color : theme.primary_color,
    };
};

/** Plain-language warnings for color pairs that would be hard to read; they never block saving. */
export const readabilityWarnings = (theme) => {
    const button = buttonColors(theme);

    return [
        contrastRatio(button.text, button.background) < 4.5 ? "Button text may be hard to read on this button color." : null,
        contrastRatio(theme.primary_color, theme.background_color) < 3
            ? "Links, icons and light tabs in the Primary color may be hard to see on this background."
            : null,
        contrastRatio(theme.text_color, theme.background_color) < 4.5 ? "Text may be hard to read on this background." : null,
    ].filter(Boolean);
};

export const colorPresets = [
    { key: "ocean", label: "Ocean Blue", primary_color: "#0067EE", text_color: "#374151", background_color: "#FFFFFF" },
    { key: "emerald", label: "Emerald", primary_color: "#047857", text_color: "#374151", background_color: "#FFFFFF" },
    { key: "royal", label: "Royal Purple", primary_color: "#6D28D9", text_color: "#374151", background_color: "#FFFFFF" },
    { key: "sunset", label: "Sunset", primary_color: "#C2410C", text_color: "#44403C", background_color: "#FFFFFF" },
    { key: "crimson", label: "Crimson", primary_color: "#BE123C", text_color: "#44403C", background_color: "#FFFFFF" },
    { key: "midnight", label: "Midnight", primary_color: "#1E293B", text_color: "#334155", background_color: "#FFFFFF" },
];
