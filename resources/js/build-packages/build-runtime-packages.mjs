import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { build } from "vite";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "../../..");
const scriptArguments = process.argv.slice(2);
const argumentsMap = new Map();

for (let index = 0; index < scriptArguments.length; index++) {
    const argument = scriptArguments[index];
    const [key, ...value] = argument.replace(/^--/, "").split("=");
    let argumentValue = value.join("=");

    if (["module", "addon", "theme"].includes(key) && !argumentValue) {
        if (argument.includes("=")) {
            throw new Error(`A value is required for --${key}.`);
        }

        const nextArgument = scriptArguments[index + 1];

        if (!nextArgument || nextArgument.startsWith("--")) {
            throw new Error(`A value is required for --${key}.`);
        }

        argumentValue = nextArgument;
        index++;
    }

    argumentsMap.set(key, argumentValue || true);
}

const aliases = {
    "@": path.join(projectRoot, "resources/js"),
    "@backend": path.join(projectRoot, "resources/js/backend"),
    "@frontend": path.join(projectRoot, "resources/js/frontend"),
    "@customerPortal": path.join(projectRoot, "resources/js/customer-portal"),
    "@components": path.join(projectRoot, "resources/js/components"),
    "@addon": path.join(projectRoot, "Addons"),
    "@module": path.join(projectRoot, "Modules"),
};

const externalGlobals = {
    react: "GoFlyPackageHost.React",
    "react/jsx-runtime": "GoFlyPackageHost.jsxRuntime",
    "react-dom": "GoFlyPackageHost.ReactDOM",
    "react-dom/client": "GoFlyPackageHost.ReactDOMClient",
    "react-router-dom": "GoFlyPackageHost.ReactRouterDOM",
    "@backend/contexts/AuthContext": "GoFlyPackageHost.shared.AuthContext",
    "@backend/contexts/BackendTranslationContext":
        "GoFlyPackageHost.shared.BackendTranslationContext",
    "@backend/contexts/BuilderContext": "GoFlyPackageHost.shared.BuilderContext",
    "@backend/contexts/SettingsContext": "GoFlyPackageHost.shared.SettingsContext",
    "@backend/modal/ModalFormProvider": "GoFlyPackageHost.shared.ModalFormProvider",
    "@backend/builder/settings/controls/CollapseContext": "GoFlyPackageHost.shared.CollapseContext",
    "@backend/services/realtimeNotificationService":
        "GoFlyPackageHost.shared.realtimeNotificationService",
    // Heavy core components are shared with the host instead of being bundled into every package
    // (PageSectionsRenderer alone pulls in the builder, framer-motion and dnd-kit). To share another one,
    // add it here and register it in package-loader/load*Packages.js.
    "@frontend/components/builder/PageSectionsRenderer": "GoFlyPackageHost.shared.PageSectionsRenderer",
    "@frontend/pages/BuilderPage": "GoFlyPackageHost.shared.BuilderPage",
    "@backend/components/text-editor/RichTextContent": "GoFlyPackageHost.shared.RichTextContent",
    // React contexts must be the host's instance, otherwise a package gets its own copy with no provider above it.
    "@frontend/api/axios": "GoFlyPackageHost.shared.FrontendApi",
    "@frontend/context/FrontendSettingsContext": "GoFlyPackageHost.shared.FrontendSettingsContext",
    "@frontend/context/LocaleContext": "GoFlyPackageHost.shared.LocaleContext",
    "@frontend/components/FrontendBrandLogo": "GoFlyPackageHost.shared.FrontendBrandLogo",
    "@frontend/components/CustomerAccountActions": "GoFlyPackageHost.shared.CustomerAccountActions",
    "@frontend/components/CustomerHeaderBell": "GoFlyPackageHost.shared.CustomerHeaderBell",
    "@frontend/components/layout/FrontendFooterRegion":
        "GoFlyPackageHost.shared.FrontendFooterRegion",
    "@frontend/components/navigation/FrontendLink": "GoFlyPackageHost.shared.FrontendLink",
    "@frontend/components/navigation/FrontendLogoLink": "GoFlyPackageHost.shared.FrontendLogoLink",
    "@frontend/hooks/useFrontendMenu": "GoFlyPackageHost.shared.useFrontendMenu",
    "@frontend/hooks/useHeaderScrollState": "GoFlyPackageHost.shared.useHeaderScrollState",
    "@frontend/hooks/useLanguageSwitcher": "GoFlyPackageHost.shared.useLanguageSwitcher",
    // One wishlist store for the whole page: every package's hearts read and change the host's list.
    "@frontend/hooks/useWishlist": "GoFlyPackageHost.shared.useWishlist",
    "@customerPortal/api/axios": "GoFlyPackageHost.shared.CustomerPortalApi",
    // One account menu logic for the core header and every theme header.
    "@customerPortal/hooks/useCustomerAccountMenu": "GoFlyPackageHost.shared.useCustomerAccountMenu",
    // Booking-page help (contact buttons and messages), one copy for every module's booking pages.
    "@customerPortal/components/BookingSupport": "GoFlyPackageHost.shared.BookingSupport",
};

const slug = (value) =>
    String(value || "")
        .trim()
        .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase();

const sourceSpecifier = (file) => `/${path.relative(projectRoot, file).replace(/\\/g, "/")}`;

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

const assertProviderFolder = (manifest, packagePath, namespaceRoot) => {
    if (!manifest.provider) return;

    const segments = String(manifest.provider).split("\\");
    if (segments[0] !== namespaceRoot || segments[1] !== path.basename(packagePath) || segments.length < 3) {
        throw new Error(`${manifest.slug} provider namespace must match its ${namespaceRoot} folder exactly.`);
    }
};

const contentHash = (file) =>
    crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 12);

const filesUnder = (directory, matcher = () => true) => {
    if (!fs.existsSync(directory)) return [];

    return fs
        .readdirSync(directory, { withFileTypes: true })
        .flatMap((entry) => {
            const entryPath = path.join(directory, entry.name);
            return entry.isDirectory()
                ? filesUnder(entryPath, matcher)
                : matcher(entryPath)
                  ? [entryPath]
                  : [];
        })
        .sort((left, right) => left.localeCompare(right));
};

const jsxFiles = (directory) => filesUnder(directory, (file) => file.endsWith(".jsx"));
const topLevelJsxFiles = (directory) =>
    fs.existsSync(directory)
        ? fs
              .readdirSync(directory, { withFileTypes: true })
              .filter((entry) => entry.isFile() && entry.name.endsWith(".jsx"))
              .map((entry) => path.join(directory, entry.name))
              .sort((left, right) => left.localeCompare(right))
        : [];

const hasJavaScriptFiles = (directory) =>
    filesUnder(directory, (file) => /\.(js|jsx)$/i.test(file)).length > 0;

const packageSurfaces = (packagePath) => {
    const frontendRoot = path.join(packagePath, "Resources/js/frontend");
    const backendRoot = path.join(packagePath, "Resources/js/backend");
    const customerPortalRoot = path.join(packagePath, "Resources/js/customer-portal");
    const sellerPortalRoot = path.join(packagePath, "Resources/js/seller");
    const partnerPortalRoot = path.join(packagePath, "Resources/js/partner");
    const surfaces = [];

    if (hasJavaScriptFiles(frontendRoot)) {
        surfaces.push("frontend");
    }

    if (hasJavaScriptFiles(customerPortalRoot)) {
        surfaces.push("customer-portal");
    }

    if (hasJavaScriptFiles(sellerPortalRoot)) {
        surfaces.push("seller");
    }

    // Pages for the partner portal come from routes.js (VendorManagement's own portal app has none).
    if (fs.existsSync(path.join(partnerPortalRoot, "routes.js"))) {
        surfaces.push("partner");
    }

    // Any admin code counts, not only pages/routes: an addon may ship just components and
    // services that its host module reads (for example flight supplier settings).
    const builderRoot = path.resolve(backendRoot, "builder") + path.sep;
    const hasBackendFiles =
        filesUnder(
            backendRoot,
            (file) => /\.(js|jsx)$/i.test(file) && !path.resolve(file).startsWith(builderRoot)
        ).length > 0;

    if (hasBackendFiles) {
        surfaces.push("backend");
    }

    if (hasJavaScriptFiles(path.join(backendRoot, "builder"))) {
        surfaces.push("builder");
    }

    return surfaces;
};

const componentName = (file) => path.basename(file, path.extname(file));

const pageName = (file, pagesRoot) =>
    path
        .relative(pagesRoot, file)
        .replace(/\\/g, "/")
        .replace(/\.jsx$/i, "")
        .toLowerCase();

const backendPageName = (file) => {
    const name = componentName(file);
    return name.toLowerCase() === "index" ? path.basename(path.dirname(file)) : name;
};

const routePageNames = (routesFile) => {
    if (!fs.existsSync(routesFile)) return new Set();

    return new Set(
        Array.from(
            fs.readFileSync(routesFile, "utf8").matchAll(/\bpage\s*:\s*['"]([^'"]+)['"]/g),
            (match) => match[1]
        )
    );
};

const LAZY_IMPORT = 'import { lazy } from "react";';

class EntryBuilder {
    constructor() {
        this.imports = [];
        this.index = 0;
    }

    sideEffect(file) {
        if (fs.existsSync(file)) {
            this.imports.push(`import ${JSON.stringify(sourceSpecifier(file))};`);
        }
    }

    defaultImport(file, prefix = "entry") {
        const identifier = `${prefix}${this.index++}`;
        this.imports.push(`import ${identifier} from ${JSON.stringify(sourceSpecifier(file))};`);
        return identifier;
    }

    namespaceImport(file, prefix = "module") {
        const identifier = `${prefix}${this.index++}`;
        this.imports.push(
            `import * as ${identifier} from ${JSON.stringify(sourceSpecifier(file))};`
        );
        return identifier;
    }

    componentMap(files, keyResolver = componentName) {
        return Object.fromEntries(
            files.map((file) => [keyResolver(file), this.defaultImport(file, "component")])
        );
    }

    // Each component becomes its own chunk, downloaded the first time it renders (split builds only).
    lazyComponentMap(files, keyResolver = componentName) {
        if (files.length > 0 && !this.imports.includes(LAZY_IMPORT)) {
            this.imports.unshift(LAZY_IMPORT);
        }

        return Object.fromEntries(
            files.map((file) => [
                keyResolver(file),
                `lazy(() => import(${JSON.stringify(sourceSpecifier(file))}))`,
            ])
        );
    }

    objectLiteral(object) {
        return `{\n${Object.entries(object)
            .map(([key, identifier]) => `        ${JSON.stringify(key)}: ${identifier},`)
            .join("\n")}\n    }`;
    }

    source(definition) {
        return `${this.imports.join("\n")}

const definition = {
${definition}
};

if (!globalThis.GoFlyPackages?.register) {
    throw new Error('GoFly runtime package host is not available.');
}

globalThis.GoFlyPackages.register(definition);
`;
    }
}

const definitionLine = (key, value) => `    ${key}: ${value},`;

const createThemeEntry = (themePath, manifest) => {
    const entry = new EntryBuilder();
    const runtimeEntry = [path.join(themePath, "entry.js"), path.join(themePath, "theme.js")].find(
        (file) => fs.existsSync(file)
    );

    if (runtimeEntry) {
        entry.sideEffect(runtimeEntry);
    }

    // A static page keeps its widgets with it: pages/<Page>/widgets/*.jsx are theme widgets too.
    const pagesRoot = path.join(themePath, "pages");
    const pageDirectories = fs.existsSync(pagesRoot)
        ? fs
              .readdirSync(pagesRoot, { withFileTypes: true })
              .filter((item) => item.isDirectory())
              .map((item) => path.join(pagesRoot, item.name))
        : [];
    const pageWidgetFiles = pageDirectories.flatMap((directory) => topLevelJsxFiles(path.join(directory, "widgets")));
    const sections = entry.lazyComponentMap([
        ...topLevelJsxFiles(path.join(themePath, "widgets")),
        ...pageWidgetFiles,
    ]);
    const layouts = entry.componentMap(topLevelJsxFiles(path.join(themePath, "layouts")));
    // themes/<Theme>/pages/<Name>.jsx replaces a themeable core page (see frontend/theme/themePageRegistry.js).
    const pages = entry.lazyComponentMap(
        jsxFiles(pagesRoot).filter((file) => !/[\\/](widgets|components|builder)[\\/]/.test(file)),
        (file) => pageName(file, pagesRoot)
    );
    const contentSettings = entry.lazyComponentMap(
        [
            ...topLevelJsxFiles(path.join(themePath, "builder/settings/contents")),
            ...pageDirectories.flatMap((directory) => topLevelJsxFiles(path.join(directory, "builder/settings/contents"))),
        ]
    );
    const styleSettings = entry.lazyComponentMap(
        [
            ...topLevelJsxFiles(path.join(themePath, "builder/settings/style")),
            ...pageDirectories.flatMap((directory) => topLevelJsxFiles(path.join(directory, "builder/settings/style"))),
        ]
    );
    const widgetList = path.join(themePath, "builder/widgetList.js");
    const widgetGroups = fs.existsSync(widgetList)
        ? entry.defaultImport(widgetList, "widgets")
        : "[]";
    const pageGroups = pageDirectories
        .map((directory) => path.join(directory, "builder/widgetList.js"))
        .filter((file) => fs.existsSync(file))
        .map((file) => entry.defaultImport(file, "pageWidgets"));

    return entry.source(
        [
            definitionLine("kind", JSON.stringify("theme")),
            definitionLine("key", JSON.stringify(manifest.key)),
            definitionLine("theme", JSON.stringify(manifest.key)),
            definitionLine("version", JSON.stringify(manifest.version)),
            definitionLine("layouts", entry.objectLiteral(layouts)),
            definitionLine("pages", entry.objectLiteral(pages)),
            definitionLine("sections", entry.objectLiteral(sections)),
            definitionLine("widgetGroups", `[${[widgetGroups, ...pageGroups].join(', ')}].flat()`),
            definitionLine("contentSettings", entry.objectLiteral(contentSettings)),
            definitionLine("styleSettings", entry.objectLiteral(styleSettings)),
        ].join("\n")
    );
};

const createThemeModuleEntry = (adapterPath, themeManifest, moduleName) => {
    const entry = new EntryBuilder();
    const runtimeEntry = [
        path.join(adapterPath, "entry.js"),
        path.join(adapterPath, "theme.js"),
    ].find((file) => fs.existsSync(file));

    if (runtimeEntry) {
        entry.sideEffect(runtimeEntry);
    }

    const pagesRoot = path.join(adapterPath, "pages");
    const pages = entry.lazyComponentMap(jsxFiles(pagesRoot), (file) => pageName(file, pagesRoot));
    const sections = entry.lazyComponentMap(topLevelJsxFiles(path.join(adapterPath, "widgets")));
    const contentSettings = entry.lazyComponentMap(
        topLevelJsxFiles(path.join(adapterPath, "builder/settings/contents"))
    );
    const styleSettings = entry.lazyComponentMap(
        topLevelJsxFiles(path.join(adapterPath, "builder/settings/style"))
    );
    const widgetList = path.join(adapterPath, "builder/widgetList.js");
    const widgetGroups = fs.existsSync(widgetList)
        ? entry.defaultImport(widgetList, "widgets")
        : "[]";

    return entry.source(
        [
            definitionLine("kind", JSON.stringify("theme")),
            definitionLine("key", JSON.stringify(`${themeManifest.key}:${moduleName}`)),
            definitionLine("theme", JSON.stringify(themeManifest.key)),
            definitionLine("module", JSON.stringify(moduleName)),
            definitionLine("version", JSON.stringify(themeManifest.version)),
            definitionLine("pages", entry.objectLiteral(pages)),
            definitionLine("sections", entry.objectLiteral(sections)),
            definitionLine("widgetGroups", widgetGroups),
            definitionLine("contentSettings", entry.objectLiteral(contentSettings)),
            definitionLine("styleSettings", entry.objectLiteral(styleSettings)),
        ].join("\n")
    );
};

// `frontendOnly` leaves the backend folder out (admin pages, builder settings), which is what public visitors
// never need. The full bundle (everything) is still built for the admin and the page builder.
const createModuleEntry = (modulePath, manifest, { frontendOnly = false } = {}) => {
    const entry = new EntryBuilder();
    const frontendRoot = path.join(modulePath, "Resources/js/frontend");
    const backendRoot = frontendOnly
        ? path.join(modulePath, "Resources/js/__frontend-only-skips-backend__")
        : path.join(modulePath, "Resources/js/backend");
    const customerPortalRoot = path.join(modulePath, "Resources/js/customer-portal");
    const sellerPortalRoot = path.join(modulePath, "Resources/js/seller");
    const partnerPortalRoot = path.join(modulePath, "Resources/js/partner");
    const runtimeEntry = path.join(frontendRoot, "entry.js");
    const frontendPagesRoot = path.join(frontendRoot, "pages");
    const backendPagesRoot = path.join(backendRoot, "pages");
    const frontendRoutesFile = path.join(frontendRoot, "routes.js");
    const backendRoutesFile = path.join(backendRoot, "routes.js");
    const customerPortalRoutesFile = path.join(customerPortalRoot, "routes.js");
    const sellerPortalRoutesFile = path.join(sellerPortalRoot, "routes.js");
    const frontendRoutePages = routePageNames(frontendRoutesFile);
    const backendRoutePages = routePageNames(backendRoutesFile);
    const customerPortalRoutePages = routePageNames(customerPortalRoutesFile);
    const sellerPortalRoutePages = routePageNames(sellerPortalRoutesFile);
    const partnerPortalRoutesFile = path.join(partnerPortalRoot, "routes.js");
    const partnerPortalRoutePages = routePageNames(partnerPortalRoutesFile);

    entry.sideEffect(runtimeEntry);

    const pages = entry.lazyComponentMap(
        jsxFiles(frontendPagesRoot).filter(
            (file) =>
                frontendRoutePages.size === 0 ||
                frontendRoutePages.has(
                    path
                        .relative(frontendPagesRoot, file)
                        .replace(/\\/g, "/")
                        .replace(/\.jsx$/i, "")
                )
        ),
        (file) => pageName(file, frontendPagesRoot)
    );
    const backendPages = entry.lazyComponentMap(
        jsxFiles(backendPagesRoot).filter(
            (file) =>
                !file.replace(/\\/g, "/").includes("/components/") &&
                backendRoutePages.has(backendPageName(file))
        ),
        backendPageName
    );
    const customerPortalPages = entry.lazyComponentMap(
        jsxFiles(path.join(customerPortalRoot, "pages")).filter(
            (file) =>
                customerPortalRoutePages.size === 0 ||
                customerPortalRoutePages.has(
                    path
                        .relative(path.join(customerPortalRoot, "pages"), file)
                        .replace(/\\/g, "/")
                        .replace(/\.jsx$/i, "")
                )
        ),
        (file) => pageName(file, path.join(customerPortalRoot, "pages"))
    );
    const sellerPortalPages = entry.lazyComponentMap(
        jsxFiles(path.join(sellerPortalRoot, "pages")).filter(
            (file) =>
                sellerPortalRoutePages.size === 0 ||
                sellerPortalRoutePages.has(
                    path
                        .relative(path.join(sellerPortalRoot, "pages"), file)
                        .replace(/\\/g, "/")
                        .replace(/\.jsx$/i, "")
                )
        ),
        (file) => pageName(file, path.join(sellerPortalRoot, "pages"))
    );
    // Partner portal (VendorManagement) pages: only the ones its routes use.
    const partnerPortalPages = entry.lazyComponentMap(
        jsxFiles(path.join(partnerPortalRoot, "pages")).filter((file) =>
            partnerPortalRoutePages.has(
                path
                    .relative(path.join(partnerPortalRoot, "pages"), file)
                    .replace(/\\/g, "/")
                    .replace(/\.jsx$/i, "")
            )
        ),
        (file) => pageName(file, path.join(partnerPortalRoot, "pages"))
    );
    const frontendSections = entry.lazyComponentMap(
        topLevelJsxFiles(path.join(frontendRoot, "widgets"))
    );
    const backendSections = entry.lazyComponentMap(
        topLevelJsxFiles(path.join(backendRoot, "builder/widgets"))
    );
    const contentSettings = entry.lazyComponentMap(
        topLevelJsxFiles(path.join(backendRoot, "builder/settings/contents"))
    );
    const styleSettings = entry.lazyComponentMap(
        topLevelJsxFiles(path.join(backendRoot, "builder/settings/style"))
    );
    const widgetList = path.join(backendRoot, "builder/widgetList.js");
    const detailsBuilder = path.join(backendRoot, "builder/detailsBuilder.js");
    const widgetGroups = fs.existsSync(widgetList)
        ? entry.defaultImport(widgetList, "widgets")
        : "[]";
    const detailsBuilders = fs.existsSync(detailsBuilder)
        ? entry.defaultImport(detailsBuilder, "detailsBuilders")
        : "{}";
    const frontendRoutes = fs.existsSync(frontendRoutesFile)
        ? entry.defaultImport(frontendRoutesFile, "routes")
        : "[]";
    const backendRoutes = fs.existsSync(backendRoutesFile)
        ? entry.defaultImport(backendRoutesFile, "routes")
        : "[]";
    const customerPortalRoutes = fs.existsSync(customerPortalRoutesFile)
        ? entry.defaultImport(customerPortalRoutesFile, "routes")
        : "[]";
    const sellerPortalRoutes = fs.existsSync(sellerPortalRoutesFile)
        ? entry.defaultImport(sellerPortalRoutesFile, "routes")
        : "[]";
    const partnerPortalRoutes = fs.existsSync(partnerPortalRoutesFile)
        ? entry.defaultImport(partnerPortalRoutesFile, "routes")
        : "[]";

    return entry.source(
        [
            definitionLine("kind", JSON.stringify("module")),
            definitionLine("key", JSON.stringify(manifest.slug)),
            definitionLine("module", JSON.stringify(manifest.slug)),
            definitionLine("version", JSON.stringify(manifest.version)),
            definitionLine("pages", entry.objectLiteral(pages)),
            definitionLine("backendPages", entry.objectLiteral(backendPages)),
            definitionLine("customerPortalPages", entry.objectLiteral(customerPortalPages)),
            definitionLine("sellerPortalPages", entry.objectLiteral(sellerPortalPages)),
            definitionLine("partnerPortalPages", entry.objectLiteral(partnerPortalPages)),
            definitionLine("frontendSections", entry.objectLiteral(frontendSections)),
            definitionLine("backendSections", entry.objectLiteral(backendSections)),
            definitionLine("widgetGroups", widgetGroups),
            definitionLine("detailsBuilders", detailsBuilders),
            definitionLine("contentSettings", entry.objectLiteral(contentSettings)),
            definitionLine("styleSettings", entry.objectLiteral(styleSettings)),
            definitionLine("frontendRoutes", frontendRoutes),
            definitionLine("backendRoutes", backendRoutes),
            definitionLine("customerPortalRoutes", customerPortalRoutes),
            definitionLine("sellerPortalRoutes", sellerPortalRoutes),
            definitionLine("partnerPortalRoutes", partnerPortalRoutes),
        ].join("\n")
    );
};

const createAddonEntry = (addonPath, manifest) => {
    const entry = new EntryBuilder();
    const frontendRoot = path.join(addonPath, "Resources/js/frontend");
    const backendRoot = path.join(addonPath, "Resources/js/backend");
    const customerPortalRoot = path.join(addonPath, "Resources/js/customer-portal");
    const sellerPortalRoot = path.join(addonPath, "Resources/js/seller");
    const frontendPagesRoot = path.join(frontendRoot, "pages");
    const backendPagesRoot = path.join(backendRoot, "pages");
    const frontendRoutesFile = path.join(frontendRoot, "routes.js");
    const backendRoutesFile = path.join(backendRoot, "routes.js");
    const customerPortalRoutesFile = path.join(customerPortalRoot, "routes.js");
    const sellerPortalRoutesFile = path.join(sellerPortalRoot, "routes.js");
    const frontendRoutePages = routePageNames(frontendRoutesFile);
    const backendRoutePages = routePageNames(backendRoutesFile);
    const customerPortalRoutePages = routePageNames(customerPortalRoutesFile);
    const sellerPortalRoutePages = routePageNames(sellerPortalRoutesFile);

    const pages = entry.componentMap(
        jsxFiles(frontendPagesRoot).filter(
            (file) =>
                frontendRoutePages.size === 0 ||
                frontendRoutePages.has(
                    path
                        .relative(frontendPagesRoot, file)
                        .replace(/\\/g, "/")
                        .replace(/\.jsx$/i, "")
                )
        ),
        (file) => pageName(file, frontendPagesRoot)
    );
    const backendPages = entry.componentMap(
        jsxFiles(backendPagesRoot).filter(
            (file) =>
                !file.replace(/\\/g, "/").includes("/components/") &&
                backendRoutePages.has(backendPageName(file))
        ),
        backendPageName
    );
    const customerPortalPages = entry.componentMap(
        jsxFiles(path.join(customerPortalRoot, "pages")).filter(
            (file) =>
                customerPortalRoutePages.size === 0 ||
                customerPortalRoutePages.has(
                    path
                        .relative(path.join(customerPortalRoot, "pages"), file)
                        .replace(/\\/g, "/")
                        .replace(/\.jsx$/i, "")
                )
        ),
        (file) => pageName(file, path.join(customerPortalRoot, "pages"))
    );
    const sellerPortalPages = entry.componentMap(
        jsxFiles(path.join(sellerPortalRoot, "pages")).filter(
            (file) =>
                sellerPortalRoutePages.size === 0 ||
                sellerPortalRoutePages.has(
                    path
                        .relative(path.join(sellerPortalRoot, "pages"), file)
                        .replace(/\\/g, "/")
                        .replace(/\.jsx$/i, "")
                )
        ),
        (file) => pageName(file, path.join(sellerPortalRoot, "pages"))
    );
    const backendComponents = entry.componentMap(
        topLevelJsxFiles(path.join(backendRoot, "components"))
    );
    const backendServices = Object.fromEntries(
        filesUnder(path.join(backendRoot, "services"), (file) => /\.(js|jsx)$/i.test(file)).map(
            (file) => [componentName(file), entry.namespaceImport(file, "service")]
        )
    );
    const frontendSections = entry.componentMap(
        topLevelJsxFiles(path.join(frontendRoot, "widgets"))
    );
    const backendSections = entry.componentMap(
        topLevelJsxFiles(path.join(backendRoot, "builder/widgets"))
    );
    const contentSettings = entry.componentMap(
        topLevelJsxFiles(path.join(backendRoot, "builder/settings/contents"))
    );
    const styleSettings = entry.componentMap(
        topLevelJsxFiles(path.join(backendRoot, "builder/settings/style"))
    );
    const widgetList = path.join(backendRoot, "builder/widgetList.js");
    const widgetGroups = fs.existsSync(widgetList)
        ? entry.defaultImport(widgetList, "widgets")
        : "[]";
    const frontendRoutes = fs.existsSync(frontendRoutesFile)
        ? entry.defaultImport(frontendRoutesFile, "routes")
        : "[]";
    const backendRoutes = fs.existsSync(backendRoutesFile)
        ? entry.defaultImport(backendRoutesFile, "routes")
        : "[]";
    const customerPortalRoutes = fs.existsSync(customerPortalRoutesFile)
        ? entry.defaultImport(customerPortalRoutesFile, "routes")
        : "[]";
    const sellerPortalRoutes = fs.existsSync(sellerPortalRoutesFile)
        ? entry.defaultImport(sellerPortalRoutesFile, "routes")
        : "[]";

    return entry.source(
        [
            definitionLine("kind", JSON.stringify("addon")),
            definitionLine("key", JSON.stringify(manifest.slug)),
            definitionLine("addon", JSON.stringify(manifest.slug)),
            definitionLine("scope", JSON.stringify(manifest.scope || "global")),
            definitionLine(
                "module",
                JSON.stringify(manifest.module || manifest.module_slug || null)
            ),
            definitionLine("version", JSON.stringify(manifest.version)),
            definitionLine("productForm", JSON.stringify(manifest.product_form || {})),
            definitionLine("pages", entry.objectLiteral(pages)),
            definitionLine("backendPages", entry.objectLiteral(backendPages)),
            definitionLine("customerPortalPages", entry.objectLiteral(customerPortalPages)),
            definitionLine("sellerPortalPages", entry.objectLiteral(sellerPortalPages)),
            definitionLine("backendComponents", entry.objectLiteral(backendComponents)),
            definitionLine("backendServices", entry.objectLiteral(backendServices)),
            definitionLine("frontendSections", entry.objectLiteral(frontendSections)),
            definitionLine("backendSections", entry.objectLiteral(backendSections)),
            definitionLine("widgetGroups", widgetGroups),
            definitionLine("contentSettings", entry.objectLiteral(contentSettings)),
            definitionLine("styleSettings", entry.objectLiteral(styleSettings)),
            definitionLine("frontendRoutes", frontendRoutes),
            definitionLine("backendRoutes", backendRoutes),
            definitionLine("customerPortalRoutes", customerPortalRoutes),
            definitionLine("sellerPortalRoutes", sellerPortalRoutes),
        ].join("\n")
    );
};

const buildBundle = async (source, outputDirectory, fileBase) => {
    const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "gofly-package-"));
    const temporaryOutput = path.join(temporaryDirectory, "output");
    const entryFile = path.join(temporaryDirectory, "entry.jsx");
    fs.writeFileSync(entryFile, source, "utf8");

    try {
        await build({
            root: projectRoot,
            configFile: false,
            publicDir: false,
            logLevel: "warn",
            plugins: [react()],
            resolve: { alias: aliases },
            build: {
                emptyOutDir: true,
                outDir: temporaryOutput,
                assetsDir: "",
                target: "es2020",
                minify: "esbuild",
                sourcemap: false,
                cssCodeSplit: false,
                lib: {
                    entry: entryFile,
                    name: "GoFlyRuntimePackage",
                    formats: ["iife"],
                    fileName: () => `${fileBase}.js`,
                    cssFileName: fileBase,
                },
                rollupOptions: {
                    external: Object.keys(externalGlobals),
                    output: {
                        globals: externalGlobals,
                        inlineDynamicImports: true,
                    },
                },
            },
        });

        fs.mkdirSync(outputDirectory, { recursive: true });

        const outputFiles = fs.readdirSync(temporaryOutput);
        const builtJavaScript = `${fileBase}.js`;
        const builtStylesheet = `${fileBase}.css`;
        let publishedJavaScript = null;
        let publishedStylesheet = null;

        for (const file of outputFiles) {
            const sourceFile = path.join(temporaryOutput, file);
            let publishedFile = file;

            if (file === builtJavaScript || file === builtStylesheet) {
                const extension = path.extname(file);
                publishedFile = `${fileBase}.${contentHash(sourceFile)}${extension}`;
            }

            fs.cpSync(sourceFile, path.join(outputDirectory, publishedFile), { recursive: true });

            if (file === builtJavaScript) {
                publishedJavaScript = publishedFile;
            }

            if (file === builtStylesheet) {
                publishedStylesheet = publishedFile;
            }
        }

        if (!publishedJavaScript) {
            throw new Error(
                `Runtime package JavaScript output [${builtJavaScript}] was not created.`
            );
        }

        return {
            js: publishedJavaScript,
            css: publishedStylesheet,
        };
    } finally {
        rmSyncWithRetry(temporaryDirectory);
    }
};

const EXTERNAL_PREFIX = "gofly-external:";
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ES output cannot read host globals the way IIFE `globals` do, so each shared import becomes a tiny
// module that re-exports the host's value; named imports are read from it like the IIFE build did.
const hostExternalsPlugin = () => ({
    name: "gofly-host-externals",
    resolveId(source) {
        return source.startsWith(EXTERNAL_PREFIX) ? `\0${source}` : null;
    },
    load(id) {
        if (!id.startsWith(`\0${EXTERNAL_PREFIX}`)) return null;

        return {
            code: `export default globalThis.${externalGlobals[id.slice(EXTERNAL_PREFIX.length + 1)]};`,
            syntheticNamedExports: "default",
        };
    },
});

/**
 * Builds a package as an ES module with code splitting: lazy components get their own chunks and CSS,
 * and fonts/images are emitted as files instead of being inlined as base64. The browser only downloads
 * what the current page renders. Loaded with <script type="module"> (manifest "format": "es").
 */
const buildSplitBundle = async (source, outputDirectory, fileBase) => {
    const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "gofly-package-"));
    const temporaryOutput = path.join(temporaryDirectory, "output");
    const entryFile = path.join(temporaryDirectory, "entry.jsx");
    fs.writeFileSync(entryFile, source, "utf8");

    try {
        await build({
            root: projectRoot,
            base: "./",
            configFile: false,
            publicDir: false,
            logLevel: "warn",
            plugins: [hostExternalsPlugin(), react()],
            resolve: {
                // Shared imports must match before the general aliases rewrite them to file paths.
                alias: [
                    ...Object.keys(externalGlobals).map((id) => ({
                        find: new RegExp(`^${escapeRegExp(id)}$`),
                        replacement: `${EXTERNAL_PREFIX}${id}`,
                    })),
                    ...Object.entries(aliases).map(([find, replacement]) => ({ find, replacement })),
                ],
            },
            build: {
                emptyOutDir: true,
                outDir: temporaryOutput,
                assetsDir: "assets",
                target: "es2020",
                minify: "esbuild",
                sourcemap: false,
                cssCodeSplit: true,
                manifest: true,
                modulePreload: { polyfill: false },
                rollupOptions: {
                    input: { [fileBase]: entryFile },
                    preserveEntrySignatures: false,
                    output: {
                        format: "es",
                        entryFileNames: "[name].[hash].js",
                        chunkFileNames: "chunks/[name].[hash].js",
                        assetFileNames: "assets/[name].[hash][extname]",
                    },
                },
            },
        });

        const viteManifest = readJson(path.join(temporaryOutput, ".vite", "manifest.json"));
        const entry = Object.values(viteManifest).find((chunk) => chunk.isEntry);

        if (!entry) {
            throw new Error(`Runtime package entry for [${fileBase}] was not created.`);
        }

        rmSyncWithRetry(path.join(temporaryOutput, ".vite"));
        fs.mkdirSync(outputDirectory, { recursive: true });
        fs.cpSync(temporaryOutput, outputDirectory, { recursive: true });

        const entryStyles = entry.css || [];

        if (entryStyles.length > 1) {
            throw new Error(`Runtime package [${fileBase}] produced more than one entry stylesheet.`);
        }

        return {
            js: entry.file,
            css: entryStyles[0] || null,
        };
    } finally {
        rmSyncWithRetry(temporaryDirectory);
    }
};

const writeManifest = (distRoot, manifest) => {
    fs.mkdirSync(distRoot, { recursive: true });
    fs.writeFileSync(
        path.join(distRoot, "manifest.json"),
        `${JSON.stringify(manifest, null, 2)}\n`,
        "utf8"
    );
};

// On Windows, renaming a directory can transiently fail with EPERM/EBUSY/ENOTEMPTY
// if antivirus, search indexing, or another process still has a file inside it
// briefly open — even just for reading. Building many packages back-to-back (a full
// `buildAllPackages()` pass, or --watch's initial build) writes a burst of files in a
// few seconds, which makes this noticeably more likely to hit than a single one-off
// build — hence the wider budget (up to ~2.8s) rather than a quick couple of retries.
const RETRYABLE_RENAME_CODES = new Set(["EPERM", "EBUSY", "ENOTEMPTY"]);

const retrySync = (operation, attempts = 8, delayMs = 250) => {
    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            operation();
            return;
        } catch (error) {
            if (attempt === attempts || !RETRYABLE_RENAME_CODES.has(error.code)) {
                throw error;
            }

            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delayMs);
        }
    }
};

const renameWithRetry = (from, to) => retrySync(() => fs.renameSync(from, to));

const rmSyncWithRetry = (target) =>
    retrySync(() => fs.rmSync(target, { recursive: true, force: true }));

const publish = (distRoot, publicRoot) => {
    const suffix = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const stagedRoot = `${publicRoot}.tmp-${suffix}`;
    const backupRoot = `${publicRoot}.backup-${suffix}`;
    const hadPublishedAssets = fs.existsSync(publicRoot);

    fs.mkdirSync(path.dirname(publicRoot), { recursive: true });

    try {
        fs.cpSync(distRoot, stagedRoot, { recursive: true });

        if (hadPublishedAssets) {
            renameWithRetry(publicRoot, backupRoot);
        }

        renameWithRetry(stagedRoot, publicRoot);
        rmSyncWithRetry(backupRoot);
    } catch (error) {
        if (fs.existsSync(backupRoot)) {
            rmSyncWithRetry(publicRoot);
            renameWithRetry(backupRoot, publicRoot);
        }

        throw error;
    } finally {
        rmSyncWithRetry(stagedRoot);
    }
};

// Static pages (pages/<Page>/<name>.html) keep their markup outside the JavaScript bundle; it is served from
// <published theme>/pages/<name>.html and fetched on demand (components/StaticHtmlPage.jsx).
const publishThemePageMarkup = (themePath, publishedRoot) => {
    const pagesRoot = path.join(themePath, "pages");

    if (!fs.existsSync(pagesRoot)) return;

    for (const folder of fs.readdirSync(pagesRoot, { withFileTypes: true })) {
        if (!folder.isDirectory()) continue;

        for (const file of fs.readdirSync(path.join(pagesRoot, folder.name))) {
            if (!file.endsWith(".html")) continue;

            fs.mkdirSync(path.join(publishedRoot, "pages"), { recursive: true });
            fs.copyFileSync(
                path.join(pagesRoot, folder.name, file),
                path.join(publishedRoot, "pages", file)
            );
        }
    }
};

const buildTheme = async (themePath) => {
    const manifestPath = path.join(themePath, "theme.json");

    if (!fs.existsSync(manifestPath)) {
        throw new Error(`Theme manifest not found: ${manifestPath}`);
    }

    const manifest = readJson(manifestPath);
    const versionDirectory = path.join(themePath, "dist", manifest.version);
    rmSyncWithRetry(path.join(themePath, "dist"));

    const assets = await buildSplitBundle(
        createThemeEntry(themePath, manifest),
        versionDirectory,
        "theme"
    );
    const moduleAssets = {};
    const modulesDirectory = path.join(themePath, "modules");

    for (const adapterPath of fs.existsSync(modulesDirectory)
        ? fs
              .readdirSync(modulesDirectory, { withFileTypes: true })
              .filter((entry) => entry.isDirectory())
              .map((entry) => path.join(modulesDirectory, entry.name))
        : []) {
        const moduleName = path.basename(adapterPath);
        const moduleSlug = slug(moduleName);
        const moduleOutputDirectory = path.join(versionDirectory, "modules", moduleSlug);
        const builtAssets = await buildSplitBundle(
            createThemeModuleEntry(adapterPath, manifest, moduleName),
            moduleOutputDirectory,
            "adapter"
        );

        moduleAssets[moduleSlug] = {
            js: `${manifest.version}/modules/${moduleSlug}/${builtAssets.js}`,
            css: builtAssets.css
                ? `${manifest.version}/modules/${moduleSlug}/${builtAssets.css}`
                : null,
        };
    }

    writeManifest(path.join(themePath, "dist"), {
        schema: 1,
        format: "es",
        kind: "theme",
        key: manifest.key,
        version: manifest.version,
        surfaces: ["frontend", "builder"],
        assets: {
            js: `${manifest.version}/${assets.js}`,
            css: assets.css ? `${manifest.version}/${assets.css}` : null,
        },
        modules: moduleAssets,
    });
    const publishedRoot = path.join(projectRoot, "public/package-builds/themes", slug(manifest.key));

    // The page markup goes into dist (committed with the build), so a server that publishes the theme from dist
    // (RuntimePackageAssetService::publishTheme) serves it too, not only this machine.
    publishThemePageMarkup(themePath, path.join(themePath, "dist"));
    publish(path.join(themePath, "dist"), publishedRoot);
    process.stdout.write(`Built theme ${manifest.key}@${manifest.version}\n`);
};

const buildModule = async (modulePath) => {
    const manifest = readJson(path.join(modulePath, "module.json"));
    assertProviderFolder(manifest, modulePath, "Modules");
    const distRoot = path.join(modulePath, "dist");
    const versionDirectory = path.join(distRoot, manifest.version);
    rmSyncWithRetry(distRoot);

    const assets = await buildSplitBundle(
        createModuleEntry(modulePath, manifest),
        versionDirectory,
        "module"
    );

    // Public pages load this much smaller bundle (see RuntimePackageAssetService); older builds without it
    // keep working because the PHP side falls back to `assets`.
    const frontendAssets = fs.existsSync(path.join(modulePath, "Resources/js/frontend"))
        ? await buildSplitBundle(
              createModuleEntry(modulePath, manifest, { frontendOnly: true }),
              versionDirectory,
              "module.frontend"
          )
        : null;

    writeManifest(distRoot, {
        schema: 1,
        format: "es",
        kind: "module",
        key: manifest.slug,
        version: manifest.version,
        surfaces: packageSurfaces(modulePath),
        assets: {
            js: `${manifest.version}/${assets.js}`,
            css: assets.css ? `${manifest.version}/${assets.css}` : null,
        },
        ...(frontendAssets
            ? {
                  frontendAssets: {
                      js: `${manifest.version}/${frontendAssets.js}`,
                      css: frontendAssets.css ? `${manifest.version}/${frontendAssets.css}` : null,
                  },
              }
            : {}),
    });
    publish(distRoot, path.join(projectRoot, "public/package-builds/modules", slug(manifest.slug)));
    process.stdout.write(`Built module ${manifest.slug}@${manifest.version}\n`);
};

const buildAddon = async (addonPath) => {
    const manifest = readJson(path.join(addonPath, "addon.json"));
    assertProviderFolder(manifest, addonPath, "Addons");
    const distRoot = path.join(addonPath, "dist");
    const versionDirectory = path.join(distRoot, manifest.version);
    rmSyncWithRetry(distRoot);

    const assets = await buildBundle(
        createAddonEntry(addonPath, manifest),
        versionDirectory,
        "addon"
    );

    writeManifest(distRoot, {
        schema: 1,
        kind: "addon",
        key: manifest.slug,
        version: manifest.version,
        scope: manifest.scope || "global",
        module: manifest.module || manifest.module_slug || null,
        surfaces: packageSurfaces(addonPath),
        assets: {
            js: `${manifest.version}/${assets.js}`,
            css: assets.css ? `${manifest.version}/${assets.css}` : null,
        },
    });
    publish(distRoot, path.join(projectRoot, "public/package-builds/addons", slug(manifest.slug)));
    process.stdout.write(`Built addon ${manifest.slug}@${manifest.version}\n`);
};

const addonPaths = () => {
    const paths = [];
    const globalRoot = path.join(projectRoot, "Addons");
    const moduleRoot = path.join(projectRoot, "Modules");

    if (fs.existsSync(globalRoot)) {
        paths.push(
            ...fs
                .readdirSync(globalRoot, { withFileTypes: true })
                .filter(
                    (entry) =>
                        entry.isDirectory() &&
                        fs.existsSync(path.join(globalRoot, entry.name, "addon.json"))
                )
                .map((entry) => path.join(globalRoot, entry.name))
        );
    }

    if (fs.existsSync(moduleRoot)) {
        for (const moduleEntry of fs.readdirSync(moduleRoot, { withFileTypes: true })) {
            if (!moduleEntry.isDirectory()) continue;

            const moduleAddonRoot = path.join(moduleRoot, moduleEntry.name, "Addons");
            if (!fs.existsSync(moduleAddonRoot)) continue;

            paths.push(
                ...fs
                    .readdirSync(moduleAddonRoot, { withFileTypes: true })
                    .filter(
                        (entry) =>
                            entry.isDirectory() &&
                            fs.existsSync(path.join(moduleAddonRoot, entry.name, "addon.json"))
                    )
                    .map((entry) => path.join(moduleAddonRoot, entry.name))
            );
        }
    }

    return paths.sort((left, right) => left.localeCompare(right));
};

const packagePaths = (root, manifestName) => {
    if (!fs.existsSync(root)) return [];

    return fs
        .readdirSync(root, { withFileTypes: true })
        .filter(
            (entry) =>
                entry.isDirectory() && fs.existsSync(path.join(root, entry.name, manifestName))
        )
        .map((entry) => path.join(root, entry.name))
        .sort((left, right) => left.localeCompare(right));
};

const themeRoot = path.join(projectRoot, "resources/js/themes");
const moduleRoot = path.join(projectRoot, "Modules");

const buildAllPackages = async () => {
    for (const themePath of packagePaths(themeRoot, "theme.json")) {
        await buildTheme(themePath);
    }

    for (const modulePath of packagePaths(moduleRoot, "module.json")) {
        await buildModule(modulePath);
    }

    for (const addonPath of addonPaths()) {
        await buildAddon(addonPath);
    }
};

// Watch mode exists so `npm run dev` can rebuild a module/theme/addon's runtime
// package the moment its source changes — Vite's own dev server never touches these
// folders (they're compiled by a separate `build()` call, not part of its module
// graph), so without this, every edit under Modules/*, resources/js/themes/*, or
// Addons/* would otherwise need a manual rebuild to take effect in the browser.
const watchDebounceTimers = new Map();
const watchSuppressUntil = new Map();

const scheduleRebuild = (key, task) => {
    if (watchDebounceTimers.has(key)) {
        clearTimeout(watchDebounceTimers.get(key));
    }

    watchDebounceTimers.set(
        key,
        setTimeout(async () => {
            watchDebounceTimers.delete(key);

            try {
                await task();
                // Building writes into this same package's dist/, which the watcher
                // below would otherwise see and schedule another rebuild for — this
                // cooldown absorbs those self-triggered events.
                watchSuppressUntil.set(key, Date.now() + 1000);
                process.stdout.write(`[watch] Rebuilt ${key}\n`);
            } catch (error) {
                process.stderr.write(`[watch] Rebuild failed for ${key}: ${error.message}\n`);
            }
        }, 600)
    );
};

const watchPackage = (packagePath, key, task) => {
    const distRoot = path.join(packagePath, "dist") + path.sep;

    fs.watch(packagePath, { recursive: true }, (eventType, changedPath) => {
        if (changedPath && path.join(packagePath, changedPath).startsWith(distRoot)) {
            return;
        }

        if (Date.now() < (watchSuppressUntil.get(key) || 0)) {
            return;
        }

        scheduleRebuild(key, task);
    });
};

const watchAllPackages = () => {
    const themePaths = packagePaths(themeRoot, "theme.json");
    const modulePaths = packagePaths(moduleRoot, "module.json");
    const addonPathList = addonPaths();

    for (const themePath of themePaths) {
        const manifest = readJson(path.join(themePath, "theme.json"));
        watchPackage(themePath, `theme:${manifest.key}`, () => buildTheme(themePath));
    }

    for (const modulePath of modulePaths) {
        const manifest = readJson(path.join(modulePath, "module.json"));
        watchPackage(modulePath, `module:${manifest.slug}`, () => buildModule(modulePath));
    }

    for (const addonPath of addonPathList) {
        const manifest = readJson(path.join(addonPath, "addon.json"));
        watchPackage(addonPath, `addon:${manifest.slug}`, () => buildAddon(addonPath));
    }

    process.stdout.write(
        `\nWatching ${themePaths.length} theme(s), ${modulePaths.length} module(s), ` +
            `${addonPathList.length} addon(s) for changes. Press Ctrl+C to stop.\n`
    );
};

const watchMode = argumentsMap.has("watch");
const requestedTheme = argumentsMap.get("theme");
const requestedModule = argumentsMap.get("module");
const requestedAddon = argumentsMap.get("addon");

if (watchMode) {
    await buildAllPackages();
    watchAllPackages();
} else if (requestedTheme) {
    await buildTheme(path.join(themeRoot, String(requestedTheme)));
} else if (requestedModule) {
    const requestedSlug = slug(String(requestedModule));
    const modulePath = packagePaths(moduleRoot, "module.json").find((candidate) => {
        const manifest = readJson(path.join(candidate, "module.json"));
        return slug(manifest.slug) === requestedSlug || slug(path.basename(candidate)) === requestedSlug;
    });

    if (!modulePath) {
        throw new Error(`Module [${requestedModule}] was not found.`);
    }

    await buildModule(modulePath);
} else if (requestedAddon) {
    const requestedSlug = slug(String(requestedAddon));
    const addonPath = addonPaths().find((candidate) => {
        const manifest = readJson(path.join(candidate, "addon.json"));
        return (
            slug(manifest.slug) === requestedSlug ||
            slug(path.basename(candidate)) === requestedSlug
        );
    });

    if (!addonPath) {
        throw new Error(`Addon [${requestedAddon}] was not found.`);
    }

    await buildAddon(addonPath);
} else {
    await buildAllPackages();
}
