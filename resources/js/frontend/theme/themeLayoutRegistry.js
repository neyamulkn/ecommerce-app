import { getRuntimeGlobalThemePackages } from '@/package-loader/packageRegistry';

import { DEFAULT_THEME, getActiveThemeName, normalizeThemeName } from './themeLoader';

export function resolveActiveThemeLayout(layoutName) {
    const activeTheme = normalizeThemeName(getActiveThemeName());

    if (activeTheme === DEFAULT_THEME) {
        return null;
    }

    return getRuntimeGlobalThemePackages()
        .map((definition) => definition.layouts?.[layoutName])
        .filter(Boolean)
        .pop() || null;
}
