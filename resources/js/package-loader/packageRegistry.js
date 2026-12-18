const PACKAGE_REGISTRY_KEY = '__GOFLY_RUNTIME_PACKAGES__';

const normalizeKey = (value) => String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();

const registry = globalThis[PACKAGE_REGISTRY_KEY] || new Map();
globalThis[PACKAGE_REGISTRY_KEY] = registry;

const identityFor = (definition) => [
    normalizeKey(definition?.kind),
    normalizeKey(definition?.theme),
    normalizeKey(definition?.module),
    normalizeKey(definition?.key),
].join(':');

export const runtimePackageRegistry = {
    register(definition) {
        if (!definition || typeof definition !== 'object') {
            throw new TypeError('Runtime package definition must be an object.');
        }

        const identity = identityFor(definition);

        if (!normalizeKey(definition.kind) || !normalizeKey(definition.key)) {
            throw new TypeError('Runtime package definition requires kind and key.');
        }

        registry.set(identity, Object.freeze({ ...definition }));
    },

    all() {
        return Array.from(registry.values());
    },
};

globalThis.GoFlyPackages = runtimePackageRegistry;

const activeTheme = () => normalizeKey(
    document.documentElement.dataset.frontendTheme
    || globalThis.__APP_THEME__
    || 'default',
);

const enabledModules = () => new Set(
    (Array.isArray(globalThis.__ACTIVE_MODULES__) ? globalThis.__ACTIVE_MODULES__ : [])
        .map(normalizeKey),
);

const enabledAddons = () => new Set(
    (Array.isArray(globalThis.__ACTIVE_ADDONS__) ? globalThis.__ACTIVE_ADDONS__ : [])
        .map(normalizeKey),
);

export const getRuntimeModulePackages = () => {
    const enabled = enabledModules();

    return runtimePackageRegistry.all().filter((definition) => (
        normalizeKey(definition.kind) === 'module'
        && enabled.has(normalizeKey(definition.module || definition.key))
    ));
};

export const getRuntimeAddonPackages = () => {
    const modules = enabledModules();
    const addons = enabledAddons();

    return runtimePackageRegistry.all().filter((definition) => {
        if (normalizeKey(definition.kind) !== 'addon') return false;
        if (!addons.has(normalizeKey(definition.addon || definition.key))) return false;

        const moduleKey = normalizeKey(definition.module);

        return !moduleKey || modules.has(moduleKey);
    });
};

export const getRuntimeExtensionPackages = () => [
    ...getRuntimeModulePackages(),
    ...getRuntimeAddonPackages(),
];

export const getRuntimeDetailsBuilder = (context) => {
    const normalizedContext = String(context || '').trim().toLowerCase();

    for (const definition of getRuntimeExtensionPackages()) {
        const detailsBuilder = definition.detailsBuilders?.[normalizedContext];
        if (detailsBuilder) return detailsBuilder;
    }

    return null;
};

export const getRuntimeThemePackages = () => {
    const theme = activeTheme();
    const enabled = enabledModules();

    return runtimePackageRegistry.all().filter((definition) => {
        if (normalizeKey(definition.kind) !== 'theme') return false;
        if (normalizeKey(definition.theme || definition.key) !== theme) return false;

        const moduleKey = normalizeKey(definition.module);

        return !moduleKey || enabled.has(moduleKey);
    }).sort((left, right) => Number(Boolean(left.module)) - Number(Boolean(right.module)));
};

export const getRuntimeGlobalThemePackages = () => (
    getRuntimeThemePackages().filter((definition) => !definition.module)
);

export const getRuntimeModuleThemePackages = () => (
    getRuntimeThemePackages().filter((definition) => definition.module)
);

export const getActiveRuntimePackages = () => [
    ...getRuntimeExtensionPackages(),
    ...getRuntimeGlobalThemePackages(),
    ...getRuntimeModuleThemePackages(),
];
