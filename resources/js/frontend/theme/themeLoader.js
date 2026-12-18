import { getRuntimeGlobalThemePackages } from '@/package-loader/packageRegistry';

const DEFAULT_THEME = 'default';

export const normalizeThemeName = (value) => String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toLowerCase();

export const getActiveThemeName = () => (
    document.documentElement.dataset.frontendTheme
    || normalizeThemeName(window.__APP_THEME__)
    || DEFAULT_THEME
);

export async function loadFrontendTheme(requestedTheme = window.__APP_THEME__) {
    const requested = normalizeThemeName(requestedTheme) || DEFAULT_THEME;
    const runtimeGlobalTheme = getRuntimeGlobalThemePackages().find((definition) => (
        normalizeThemeName(definition.theme || definition.key) === requested
    ));
    const activeTheme = runtimeGlobalTheme?.theme || runtimeGlobalTheme?.key || DEFAULT_THEME;
    const normalizedActiveTheme = normalizeThemeName(activeTheme);

    document.documentElement.dataset.frontendTheme = normalizedActiveTheme;

    return activeTheme;
}

export { DEFAULT_THEME };
