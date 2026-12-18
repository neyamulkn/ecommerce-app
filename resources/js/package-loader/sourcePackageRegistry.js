import { lazy } from "react";

import { runtimePackageRegistry } from "./packageRegistry";

const valueOf = (module) => module?.default ?? module;
const normalizePath = (value) => String(value || "").replace(/\\/g, "/");
const normalizeKey = (value) =>
    String(value || "")
        .trim()
        .replace(/[^a-zA-Z0-9]/g, "")
        .toLowerCase();
const basename = (file) =>
    normalizePath(file)
        .split("/")
        .pop()
        ?.replace(/\.[^.]+$/, "") || "";
const activeTheme = normalizeKey(globalThis.__APP_THEME__ || "default");
const enabledModules = new Set(
    (Array.isArray(globalThis.__ACTIVE_MODULES__) ? globalThis.__ACTIVE_MODULES__ : []).map(
        normalizeKey
    )
);
const enabledAddons = new Set(
    (Array.isArray(globalThis.__ACTIVE_ADDONS__) ? globalThis.__ACTIVE_ADDONS__ : []).map(
        normalizeKey
    )
);

const moduleManifests = import.meta.glob("/Modules/*/module.json", { eager: true });
const moduleFrontendRoutes = import.meta.glob("/Modules/*/Resources/js/frontend/routes.js", {
    import: "default",
});
const moduleCustomerPortalRoutes = import.meta.glob(
    "/Modules/*/Resources/js/customer-portal/routes.js",
    { import: "default" }
);
const moduleSellerPortalRoutes = import.meta.glob(
    "/Modules/*/Resources/js/seller/routes.js",
    { import: "default" }
);
const moduleFrontendEntries = import.meta.glob("/Modules/*/Resources/js/frontend/entry.js");
const moduleBackendRoutes = import.meta.glob("/Modules/*/Resources/js/backend/routes.js", {
    import: "default",
});
const moduleFrontendPages = import.meta.glob("/Modules/*/Resources/js/frontend/pages/**/*.jsx", {
    import: "default",
});
const moduleBackendPages = import.meta.glob("/Modules/*/Resources/js/backend/pages/**/*.jsx", {
    import: "default",
});
const moduleCustomerPortalPages = import.meta.glob(
    "/Modules/*/Resources/js/customer-portal/pages/**/*.jsx",
    { import: "default" }
);
const moduleSellerPortalPages = import.meta.glob(
    "/Modules/*/Resources/js/seller/pages/**/*.jsx",
    { import: "default" }
);
const moduleFrontendSections = import.meta.glob("/Modules/*/Resources/js/frontend/widgets/*.jsx", {
    import: "default",
});
const moduleBackendSections = import.meta.glob(
    "/Modules/*/Resources/js/backend/builder/widgets/*.jsx",
    { import: "default" }
);
const moduleDetailsBuilders = import.meta.glob(
    "/Modules/*/Resources/js/backend/builder/detailsBuilder.js",
    { import: "default" }
);
const moduleContentSettings = import.meta.glob(
    "/Modules/*/Resources/js/backend/builder/settings/contents/*.jsx",
    { import: "default" }
);
const moduleStyleSettings = import.meta.glob(
    "/Modules/*/Resources/js/backend/builder/settings/style/*.jsx",
    { import: "default" }
);
const moduleWidgetLists = import.meta.glob(
    "/Modules/*/Resources/js/backend/builder/widgetList.js",
    { import: "default" }
);

const themeManifests = import.meta.glob("/resources/js/themes/*/theme.json", { eager: true });
const themeEntries = import.meta.glob([
    "/resources/js/themes/*/entry.js",
    "/resources/js/themes/*/theme.js",
]);
const themeLayouts = import.meta.glob("/resources/js/themes/*/layouts/*.jsx", {
    import: "default",
});
const themeSections = import.meta.glob("/resources/js/themes/*/widgets/*.jsx", {
    import: "default",
});
const themePages = import.meta.glob("/resources/js/themes/*/pages/**/*.jsx", {
    import: "default",
});
// A static page keeps its widgets with it: themes/<Theme>/pages/<Page>/widgets/*.jsx.
const themePageSections = import.meta.glob("/resources/js/themes/*/pages/*/widgets/*.jsx", {
    import: "default",
});
const themeContentSettings = import.meta.glob(
    "/resources/js/themes/*/builder/settings/contents/*.jsx",
    { import: "default" }
);
const themeStyleSettings = import.meta.glob("/resources/js/themes/*/builder/settings/style/*.jsx", {
    import: "default",
});
const themeWidgetLists = import.meta.glob("/resources/js/themes/*/builder/widgetList.js", {
    import: "default",
});

const themeModuleEntries = import.meta.glob("/resources/js/themes/*/modules/*/entry.js");
const themeModulePages = import.meta.glob("/resources/js/themes/*/modules/*/pages/**/*.jsx", {
    import: "default",
});
const themeModuleSections = import.meta.glob("/resources/js/themes/*/modules/*/widgets/*.jsx", {
    import: "default",
});
const themeModuleContentSettings = import.meta.glob(
    "/resources/js/themes/*/modules/*/builder/settings/contents/*.jsx",
    { import: "default" }
);
const themeModuleStyleSettings = import.meta.glob(
    "/resources/js/themes/*/modules/*/builder/settings/style/*.jsx",
    { import: "default" }
);
const themeModuleWidgetLists = import.meta.glob(
    "/resources/js/themes/*/modules/*/builder/widgetList.js",
    { import: "default" }
);

const addonManifests = {
    ...import.meta.glob("/Addons/*/addon.json", { eager: true }),
    ...import.meta.glob("/Modules/*/Addons/*/addon.json", { eager: true }),
};
const addonFrontendRoutes = {
    ...import.meta.glob("/Addons/*/Resources/js/frontend/routes.js", { import: "default" }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/frontend/routes.js", {
        import: "default",
    }),
};
const addonBackendRoutes = {
    ...import.meta.glob("/Addons/*/Resources/js/backend/routes.js", { import: "default" }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/backend/routes.js", {
        import: "default",
    }),
};
const addonCustomerPortalRoutes = {
    ...import.meta.glob("/Addons/*/Resources/js/customer-portal/routes.js", { import: "default" }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/customer-portal/routes.js", {
        import: "default",
    }),
};
const addonSellerPortalRoutes = {
    ...import.meta.glob("/Addons/*/Resources/js/seller/routes.js", { import: "default" }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/seller/routes.js", {
        import: "default",
    }),
};
const addonFrontendPages = {
    ...import.meta.glob("/Addons/*/Resources/js/frontend/pages/**/*.jsx", { import: "default" }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/frontend/pages/**/*.jsx", {
        import: "default",
    }),
};
const addonBackendPages = {
    ...import.meta.glob("/Addons/*/Resources/js/backend/pages/**/*.jsx", { import: "default" }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/backend/pages/**/*.jsx", {
        import: "default",
    }),
};
const addonCustomerPortalPages = {
    ...import.meta.glob("/Addons/*/Resources/js/customer-portal/pages/**/*.jsx", {
        import: "default",
    }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/customer-portal/pages/**/*.jsx", {
        import: "default",
    }),
};
const addonSellerPortalPages = {
    ...import.meta.glob("/Addons/*/Resources/js/seller/pages/**/*.jsx", {
        import: "default",
    }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/seller/pages/**/*.jsx", {
        import: "default",
    }),
};
const addonBackendComponents = {
    ...import.meta.glob("/Addons/*/Resources/js/backend/components/*.jsx", { import: "default" }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/backend/components/*.jsx", {
        import: "default",
    }),
};
const addonBackendServices = {
    ...import.meta.glob("/Addons/*/Resources/js/backend/services/*.{js,jsx}", { eager: true }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/backend/services/*.{js,jsx}", {
        eager: true,
    }),
};
const addonFrontendSections = {
    ...import.meta.glob("/Addons/*/Resources/js/frontend/widgets/*.jsx", { import: "default" }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/frontend/widgets/*.jsx", {
        import: "default",
    }),
};
const addonBackendSections = {
    ...import.meta.glob("/Addons/*/Resources/js/backend/builder/widgets/*.jsx", {
        import: "default",
    }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/backend/builder/widgets/*.jsx", {
        import: "default",
    }),
};
const addonContentSettings = {
    ...import.meta.glob("/Addons/*/Resources/js/backend/builder/settings/contents/*.jsx", {
        import: "default",
    }),
    ...import.meta.glob(
        "/Modules/*/Addons/*/Resources/js/backend/builder/settings/contents/*.jsx",
        { import: "default" }
    ),
};
const addonStyleSettings = {
    ...import.meta.glob("/Addons/*/Resources/js/backend/builder/settings/style/*.jsx", {
        import: "default",
    }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/backend/builder/settings/style/*.jsx", {
        import: "default",
    }),
};
const addonWidgetLists = {
    ...import.meta.glob("/Addons/*/Resources/js/backend/builder/widgetList.js", {
        import: "default",
    }),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/backend/builder/widgetList.js", {
        import: "default",
    }),
};
const addonStyles = {
    ...import.meta.glob("/Addons/*/Resources/js/**/*.css"),
    ...import.meta.glob("/Modules/*/Addons/*/Resources/js/**/*.css"),
};

const entriesBelow = (entries, root) =>
    Object.entries(entries).filter(([file]) => normalizePath(file).startsWith(root));

const lazyComponent = (loader) =>
    lazy(async () => ({
        default: await loader(),
    }));

const componentMap = (entries, root) =>
    Object.fromEntries(
        entriesBelow(entries, root).map(([file, loader]) => [basename(file), lazyComponent(loader)])
    );

const pageMap = (entries, root) =>
    Object.fromEntries(
        entriesBelow(entries, root).map(([file, loader]) => [
            normalizePath(file)
                .slice(root.length)
                .replace(/^\/+/, "")
                .replace(/\.jsx$/i, "")
                .toLowerCase(),
            lazyComponent(loader),
        ])
    );

// Theme pages: widgets/ and components/ folders of a page folder are parts of the page, not pages.
const themePageMap = (entries, root) =>
    pageMap(
        Object.fromEntries(
            entriesBelow(entries, root).filter(
                ([file]) => !/\/(widgets|components)\//.test(normalizePath(file))
            )
        ),
        root
    );

const backendPageMap = (entries, root) =>
    Object.fromEntries(
        entriesBelow(entries, root)
            .filter(([file]) => !normalizePath(file).includes("/components/"))
            .map(([file, loader]) => {
                const name = basename(file);
                const parts = normalizePath(file).split("/");
                return [
                    name.toLowerCase() === "index" ? parts.at(-2) : name,
                    lazyComponent(loader),
                ];
            })
    );

const loadFirstBelow = async (entries, root, fallback) => {
    const entry = entriesBelow(entries, root)[0];
    return entry ? entry[1]() : fallback;
};

const loadPreferredEntry = async (entries, candidates = []) => {
    const candidate = candidates.find((file) => entries[file]);

    return candidate ? entries[candidate]() : null;
};

const loadStylesBelow = (entries, root) =>
    Promise.all(entriesBelow(entries, root).map(([, loadStyle]) => loadStyle()));

const registerModules = async () => {
    await Promise.all(
        Object.entries(moduleManifests).map(async ([manifestFile, importedManifest]) => {
            const manifest = valueOf(importedManifest);
            if (!enabledModules.has(normalizeKey(manifest.slug))) return;

            const moduleName = normalizePath(manifestFile).split("/")[2];
            const frontendRoot = `/Modules/${moduleName}/Resources/js/frontend`;
            const backendRoot = `/Modules/${moduleName}/Resources/js/backend`;
            const customerPortalRoot = `/Modules/${moduleName}/Resources/js/customer-portal`;
            const [
                widgetGroups,
                detailsBuilders,
                frontendRoutes,
                backendRoutes,
                customerPortalRoutes,
            ] = await Promise.all([
                loadFirstBelow(moduleWidgetLists, `${backendRoot}/builder/widgetList.js`, []),
                loadFirstBelow(
                    moduleDetailsBuilders,
                    `${backendRoot}/builder/detailsBuilder.js`,
                    {}
                ),
                loadFirstBelow(moduleFrontendRoutes, `${frontendRoot}/routes.js`, []),
                loadFirstBelow(moduleBackendRoutes, `${backendRoot}/routes.js`, []),
                loadFirstBelow(moduleCustomerPortalRoutes, `${customerPortalRoot}/routes.js`, []),
                loadFirstBelow(moduleFrontendEntries, `${frontendRoot}/entry.js`, null),
            ]);

            runtimePackageRegistry.register({
                kind: "module",
                key: manifest.slug,
                module: manifest.slug,
                version: manifest.version,
                pages: pageMap(moduleFrontendPages, `${frontendRoot}/pages`),
                backendPages: backendPageMap(moduleBackendPages, `${backendRoot}/pages`),
                customerPortalPages: pageMap(
                    moduleCustomerPortalPages,
                    `${customerPortalRoot}/pages`
                ),
                frontendSections: componentMap(moduleFrontendSections, `${frontendRoot}/widgets`),
                backendSections: componentMap(
                    moduleBackendSections,
                    `${backendRoot}/builder/widgets`
                ),
                widgetGroups,
                detailsBuilders,
                contentSettings: componentMap(
                    moduleContentSettings,
                    `${backendRoot}/builder/settings/contents`
                ),
                styleSettings: componentMap(
                    moduleStyleSettings,
                    `${backendRoot}/builder/settings/style`
                ),
                frontendRoutes,
                backendRoutes,
                customerPortalRoutes,
            });
        })
    );
};

const registerThemes = async () => {
    await Promise.all(
        Object.entries(themeManifests).map(async ([manifestFile, importedManifest]) => {
            const manifest = valueOf(importedManifest);
            if (normalizeKey(manifest.key) !== activeTheme) return;

            const themeName = normalizePath(manifestFile).split("/")[4];
            const themeRoot = `/resources/js/themes/${themeName}`;
            const [widgetGroups] = await Promise.all([
                loadFirstBelow(themeWidgetLists, `${themeRoot}/builder/widgetList.js`, []),
                loadPreferredEntry(themeEntries, [
                    `${themeRoot}/entry.js`,
                    `${themeRoot}/theme.js`,
                ]),
            ]);

            runtimePackageRegistry.register({
                kind: "theme",
                key: manifest.key,
                theme: manifest.key,
                version: manifest.version,
                layouts: componentMap(themeLayouts, `${themeRoot}/layouts`),
                pages: themePageMap(themePages, `${themeRoot}/pages`),
                sections: {
                    ...componentMap(themeSections, `${themeRoot}/widgets`),
                    ...componentMap(themePageSections, `${themeRoot}/pages`),
                },
                widgetGroups,
                contentSettings: componentMap(
                    themeContentSettings,
                    `${themeRoot}/builder/settings/contents`
                ),
                styleSettings: componentMap(
                    themeStyleSettings,
                    `${themeRoot}/builder/settings/style`
                ),
            });

            const moduleNames = new Set(
                entriesBelow(themeModuleEntries, `${themeRoot}/modules/`).map(
                    ([file]) => normalizePath(file).split("/")[6]
                )
            );

            // An adapter is any theme module folder that ships a widget, page, entry or widget list.
            [themeModuleWidgetLists, themeModuleSections, themeModulePages].forEach((files) => {
                entriesBelow(files, `${themeRoot}/modules/`).forEach(([file]) => {
                    moduleNames.add(normalizePath(file).split("/")[6]);
                });
            });

            await Promise.all(
                Array.from(moduleNames).map(async (moduleName) => {
                    if (!enabledModules.has(normalizeKey(moduleName))) return;

                    const moduleRoot = `${themeRoot}/modules/${moduleName}`;
                    const [moduleWidgetGroups] = await Promise.all([
                        loadFirstBelow(
                            themeModuleWidgetLists,
                            `${moduleRoot}/builder/widgetList.js`,
                            []
                        ),
                        ...entriesBelow(themeModuleEntries, `${moduleRoot}/`).map(([, loadEntry]) =>
                            loadEntry()
                        ),
                    ]);

                    runtimePackageRegistry.register({
                        kind: "theme",
                        key: `${manifest.key}:${moduleName}`,
                        theme: manifest.key,
                        module: moduleName,
                        version: manifest.version,
                        pages: pageMap(themeModulePages, `${moduleRoot}/pages`),
                        sections: componentMap(themeModuleSections, `${moduleRoot}/widgets`),
                        widgetGroups: moduleWidgetGroups,
                        contentSettings: componentMap(
                            themeModuleContentSettings,
                            `${moduleRoot}/builder/settings/contents`
                        ),
                        styleSettings: componentMap(
                            themeModuleStyleSettings,
                            `${moduleRoot}/builder/settings/style`
                        ),
                    });
                })
            );
        })
    );
};

const registerAddons = async () => {
    await Promise.all(
        Object.entries(addonManifests).map(async ([manifestFile, importedManifest]) => {
            const manifest = valueOf(importedManifest);
            if (!enabledAddons.has(normalizeKey(manifest.slug))) return;
            const addonModule = manifest.module || manifest.module_slug || null;
            if (addonModule && !enabledModules.has(normalizeKey(addonModule))) return;

            const root = normalizePath(manifestFile).replace(/\/addon\.json$/, "");
            const frontendRoot = `${root}/Resources/js/frontend`;
            const backendRoot = `${root}/Resources/js/backend`;
            const customerPortalRoot = `${root}/Resources/js/customer-portal`;
            const [widgetGroups, frontendRoutes, backendRoutes, customerPortalRoutes] =
                await Promise.all([
                    loadFirstBelow(addonWidgetLists, `${backendRoot}/builder/widgetList.js`, []),
                    loadFirstBelow(addonFrontendRoutes, `${frontendRoot}/routes.js`, []),
                    loadFirstBelow(addonBackendRoutes, `${backendRoot}/routes.js`, []),
                    loadFirstBelow(
                        addonCustomerPortalRoutes,
                        `${customerPortalRoot}/routes.js`,
                        []
                    ),
                    loadStylesBelow(addonStyles, `${root}/Resources/js/`),
                ]);

            runtimePackageRegistry.register({
                kind: "addon",
                key: manifest.slug,
                addon: manifest.slug,
                scope: manifest.scope || "global",
                module: addonModule,
                version: manifest.version,
                productForm: manifest.product_form || {},
                pages: pageMap(addonFrontendPages, `${frontendRoot}/pages`),
                backendPages: backendPageMap(addonBackendPages, `${backendRoot}/pages`),
                customerPortalPages: pageMap(
                    addonCustomerPortalPages,
                    `${customerPortalRoot}/pages`
                ),
                backendComponents: componentMap(
                    addonBackendComponents,
                    `${backendRoot}/components`
                ),
                backendServices: Object.fromEntries(
                    entriesBelow(addonBackendServices, `${backendRoot}/services`).map(
                        ([file, service]) => [basename(file), service]
                    )
                ),
                frontendSections: componentMap(addonFrontendSections, `${frontendRoot}/widgets`),
                backendSections: componentMap(
                    addonBackendSections,
                    `${backendRoot}/builder/widgets`
                ),
                widgetGroups,
                contentSettings: componentMap(
                    addonContentSettings,
                    `${backendRoot}/builder/settings/contents`
                ),
                styleSettings: componentMap(
                    addonStyleSettings,
                    `${backendRoot}/builder/settings/style`
                ),
                frontendRoutes,
                backendRoutes,
                customerPortalRoutes,
            });
        })
    );
};

let registration;
let customerPortalRegistration;
let sellerPortalRegistration;

const registerCustomerPortalModules = async () => {
    await Promise.all(
        Object.entries(moduleManifests).map(async ([manifestFile, importedManifest]) => {
            const manifest = valueOf(importedManifest);
            if (!enabledModules.has(normalizeKey(manifest.slug))) return;

            const moduleName = normalizePath(manifestFile).split("/")[2];
            const customerPortalRoot = `/Modules/${moduleName}/Resources/js/customer-portal`;
            const customerPortalRoutes = await loadFirstBelow(
                moduleCustomerPortalRoutes,
                `${customerPortalRoot}/routes.js`,
                []
            );

            if (customerPortalRoutes.length === 0) return;

            runtimePackageRegistry.register({
                kind: "module",
                key: manifest.slug,
                module: manifest.slug,
                version: manifest.version,
                customerPortalPages: pageMap(
                    moduleCustomerPortalPages,
                    `${customerPortalRoot}/pages`
                ),
                customerPortalRoutes,
            });
        })
    );
};

const registerCustomerPortalAddons = async () => {
    await Promise.all(
        Object.entries(addonManifests).map(async ([manifestFile, importedManifest]) => {
            const manifest = valueOf(importedManifest);
            if (!enabledAddons.has(normalizeKey(manifest.slug))) return;

            const addonModule = manifest.module || manifest.module_slug || null;
            if (addonModule && !enabledModules.has(normalizeKey(addonModule))) return;

            const root = normalizePath(manifestFile).replace(/\/addon\.json$/, "");
            const customerPortalRoot = `${root}/Resources/js/customer-portal`;
            const customerPortalRoutes = await loadFirstBelow(
                addonCustomerPortalRoutes,
                `${customerPortalRoot}/routes.js`,
                []
            );

            if (customerPortalRoutes.length === 0) return;

            runtimePackageRegistry.register({
                kind: "addon",
                key: manifest.slug,
                addon: manifest.slug,
                module: addonModule,
                version: manifest.version,
                customerPortalPages: pageMap(
                    addonCustomerPortalPages,
                    `${customerPortalRoot}/pages`
                ),
                customerPortalRoutes,
            });
        })
    );
};

const registerCustomerPortalTheme = async () => {
    const activeManifest = Object.entries(themeManifests).find(([, importedManifest]) => {
        const manifest = valueOf(importedManifest);

        return normalizeKey(manifest.key) === activeTheme;
    });

    if (!activeManifest) return;

    const [manifestFile, importedManifest] = activeManifest;
    const manifest = valueOf(importedManifest);
    const themeName = normalizePath(manifestFile).split("/")[4];
    const themeRoot = `/resources/js/themes/${themeName}`;

    await loadPreferredEntry(themeEntries, [`${themeRoot}/entry.js`, `${themeRoot}/theme.js`]);

    runtimePackageRegistry.register({
        kind: "theme",
        key: manifest.key,
        theme: manifest.key,
        version: manifest.version,
        layouts: componentMap(themeLayouts, `${themeRoot}/layouts`),
    });
};

export async function registerSourcePackages() {
    registration ||= Promise.all([registerModules(), registerThemes(), registerAddons()]);

    await registration;
}

export async function registerCustomerPortalSourcePackages() {
    customerPortalRegistration ||= Promise.all([
        registerCustomerPortalTheme(),
        registerCustomerPortalModules(),
        registerCustomerPortalAddons(),
    ]);

    await customerPortalRegistration;
}

const registerSellerPortalModules = async () => {
    await Promise.all(
        Object.entries(moduleManifests).map(async ([manifestFile, importedManifest]) => {
            const manifest = valueOf(importedManifest);
            if (!enabledModules.has(normalizeKey(manifest.slug))) return;

            const moduleName = normalizePath(manifestFile).split("/")[2];
            const sellerPortalRoot = `/Modules/${moduleName}/Resources/js/seller`;
            const sellerPortalRoutes = await loadFirstBelow(
                moduleSellerPortalRoutes,
                `${sellerPortalRoot}/routes.js`,
                []
            );

            if (sellerPortalRoutes.length === 0) return;

            runtimePackageRegistry.register({
                kind: "module",
                key: manifest.slug,
                module: manifest.slug,
                version: manifest.version,
                sellerPortalPages: pageMap(moduleSellerPortalPages, `${sellerPortalRoot}/pages`),
                sellerPortalRoutes,
            });
        })
    );
};

const registerSellerPortalAddons = async () => {
    await Promise.all(
        Object.entries(addonManifests).map(async ([manifestFile, importedManifest]) => {
            const manifest = valueOf(importedManifest);
            if (!enabledAddons.has(normalizeKey(manifest.slug))) return;

            const addonModule = manifest.module || manifest.module_slug || null;
            if (addonModule && !enabledModules.has(normalizeKey(addonModule))) return;

            const root = normalizePath(manifestFile).replace(/\/addon\.json$/, "");
            const sellerPortalRoot = `${root}/Resources/js/seller`;
            const sellerPortalRoutes = await loadFirstBelow(
                addonSellerPortalRoutes,
                `${sellerPortalRoot}/routes.js`,
                []
            );

            if (sellerPortalRoutes.length === 0) return;

            runtimePackageRegistry.register({
                kind: "addon",
                key: manifest.slug,
                addon: manifest.slug,
                module: addonModule,
                version: manifest.version,
                sellerPortalPages: pageMap(addonSellerPortalPages, `${sellerPortalRoot}/pages`),
                sellerPortalRoutes,
            });
        })
    );
};

export async function registerSellerPortalSourcePackages() {
    sellerPortalRegistration ||= Promise.all([
        registerSellerPortalModules(),
        registerSellerPortalAddons(),
    ]);

    await sellerPortalRegistration;
}
