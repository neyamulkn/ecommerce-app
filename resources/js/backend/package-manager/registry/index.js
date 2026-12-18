import { getRuntimeExtensionPackages } from "@/package-loader/packageRegistry";

const packageComponents = createPageRegistry();
export const packageRoutes = createRouteRegistry();

export function getPackageComponent(page) {
    return packageComponents[page] || null;
}

function createPageRegistry() {
    const pages = {};

    for (const definition of getRuntimeExtensionPackages()) {
        Object.assign(pages, definition.backendPages || {});
    }

    return Object.freeze(pages);
}

function createRouteRegistry() {
    const routes = [];
    const paths = new Set();

    for (const definition of getRuntimeExtensionPackages()) {
        for (const route of definition.backendRoutes || []) {
            if (!route?.path || !route?.page) continue;

            const path = String(route.path).replace(/^\/+/, "");
            const existingIndex = routes.findIndex((item) => item.path === path);

            if (existingIndex >= 0) {
                routes.splice(existingIndex, 1);
            }

            routes.push({ ...route, path });
            paths.add(path);
        }
    }

    return Object.freeze(routes);
}
