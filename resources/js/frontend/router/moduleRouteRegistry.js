import { createElement } from 'react';

import { getRuntimeExtensionPackages } from '@/package-loader/packageRegistry';

import BuilderPage from '@frontend/pages/BuilderPage';
import { resolveActiveModulePage } from '@frontend/theme/modulePageRegistry';

const corePages = Object.freeze({
    BuilderPage,
});

let routeCache;

const missingPageElement = (moduleName, page) => createElement(
    'div',
    {
        className: 'flex min-h-[50vh] items-center justify-center text-gray-500',
    },
    `${moduleName} page [${page}] is not available.`,
);

const routeDefinitions = () => {
    if (routeCache) return routeCache;

    const runtimeRoutes = getRuntimeExtensionPackages().flatMap((definition) => (
        (Array.isArray(definition.frontendRoutes) ? definition.frontendRoutes : [])
            .filter((route) => route && typeof route.path === 'string' && route.page)
            .map((route, index) => {
                const {
                    id,
                    page,
                    props = {},
                    // A standalone route brings its own full-page layout instead of the site's header and footer.
                    standalone = false,
                    ...routeProps
                } = route;
                const Page = resolveActiveModulePage(definition.module || definition.key, page)
                    || corePages[page]
                    || definition.pages?.[String(page).toLowerCase()];

                return {
                    ...routeProps,
                    standalone: Boolean(standalone),
                    id: id || `runtime:${definition.key}:${route.path}:${index}`,
                    element: Page
                        ? createElement(Page, props)
                        : missingPageElement(definition.module || definition.key, page),
                };
            })
    ));

    routeCache = runtimeRoutes;

    return routeCache;
};

export function getActiveModuleRoutes() {
    return routeDefinitions();
}
