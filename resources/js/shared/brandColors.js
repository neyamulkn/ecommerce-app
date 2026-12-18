// Theme colors in the Page Builder. A widget stores `var(--brand-primary, #0067ee)`: it follows Theme settings, and the
// color after the comma is the theme's own, used while the admin has not changed that color.
const BRAND_COLOR = /^var\(--brand-([a-z]+),\s*(#[0-9a-f]{6})\)$/i;

export const brandColors = () => (Array.isArray(globalThis.__BRAND_COLORS__) ? globalThis.__BRAND_COLORS__ : []);

export const brandColorValue = (color) => `var(--brand-${color.key}, ${color.fallback})`;

/** Which Theme color a stored value points at, or null for a Custom color. */
export const brandColorKey = (value) => String(value || '').trim().match(BRAND_COLOR)?.[1]?.toLowerCase() || null;

/** A stored value as a plain hex color, for code that has to work out shades or opacity from it. */
export const resolveBrandColor = (value) => {
    const match = String(value || '').trim().match(BRAND_COLOR);
    if (!match) return value;

    return brandColors().find((color) => color.key === match[1].toLowerCase())?.value || match[2];
};

/** The builder preview shows stored colors as the site does (see ThemeStyleService::builderColorMap). */
export const recolorForPreview = (sections) => {
    const entries = Object.entries(globalThis.__BRAND_COLOR_MAP__ || {});
    if (!entries.length || !Array.isArray(sections)) return sections;

    const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const lookup = new Map(entries.map(([from, to]) => [from.toLowerCase(), to]));
    const pattern = new RegExp(entries.map(([from]) => escape(from)).join('|'), 'gi');

    return JSON.parse(JSON.stringify(sections).replace(pattern, (found) => lookup.get(found.toLowerCase()) ?? found));
};
