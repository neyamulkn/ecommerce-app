import {
    getRuntimeModulePackages,
    getRuntimeModuleThemePackages,
} from '@/package-loader/packageRegistry';

const normalizeModuleName = (value) => String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();

const normalizePagePath = (value) => String(value || '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.jsx$/i, '')
    .toLowerCase();

export function resolveActiveModulePage(moduleName, pagePath) {
    const normalizedModule = normalizeModuleName(moduleName);
    const normalizedPagePath = normalizePagePath(pagePath);
    const runtimeThemePage = getRuntimeModuleThemePackages()
        .filter((definition) => normalizeModuleName(definition.module) === normalizedModule)
        .map((definition) => definition.pages?.[normalizedPagePath])
        .filter(Boolean)
        .pop();
    const runtimeDefaultPage = getRuntimeModulePackages()
        .filter((definition) => normalizeModuleName(definition.module || definition.key) === normalizedModule)
        .map((definition) => definition.pages?.[normalizedPagePath])
        .filter(Boolean)
        .pop();
    if (runtimeThemePage) return runtimeThemePage;

    return runtimeDefaultPage || null;
}

/** Whether a module is installed and active on this site. */
export function isModuleActive(moduleName) {
    const wanted = normalizeModuleName(moduleName);

    return getRuntimeModulePackages().some((definition) => normalizeModuleName(definition.module || definition.key) === wanted);
}
