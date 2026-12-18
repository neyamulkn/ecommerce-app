import { createElement, lazy, useState } from 'react';

import {
    getRuntimeAddonPackages,
    getRuntimeGlobalThemePackages,
    getRuntimeModulePackages,
    getRuntimeModuleThemePackages,
} from '@/package-loader/packageRegistry';

const backendModules = import.meta.glob('@backend/builder/widgets/*.jsx');
const frontendModules = import.meta.glob('@frontend/widgets/*.jsx');

const sectionMap = {};
let runtimeSectionsReady = false;

const componentNameFromPath = (path) => path.split('/').pop().replace('.jsx', '');

/**
 * A lazy section whose chunk can be fetched ahead of rendering (see preloadSections). Once fetched it renders the
 * module directly, so it never suspends into a second skeleton.
 */
const preloadable = (loader) => {
    let loaded = null;
    let request = null;
    const preload = () => {
        request ??= loader()
            .then((module) => {
                loaded = module.default;
                return module;
            })
            .catch((error) => {
                request = null;
                throw error;
            });

        return request;
    };
    const LazySection = lazy(preload);

    function Section(props) {
        const [Component] = useState(() => loaded || LazySection);

        return createElement(Component, props);
    }

    Section.preload = preload;

    return Section;
};

const registerMissing = (modules) => {
    for (const path in modules) {
        const name = componentNameFromPath(path);
        if (!sectionMap[name]) {
            sectionMap[name] = preloadable(modules[path]);
        }
    }
};

const registerPreferred = (modules) => {
    for (const path in modules) {
        sectionMap[componentNameFromPath(path)] = preloadable(modules[path]);
    }
};

const registerRuntimeSections = (definitions) => {
    definitions.forEach((definition) => {
        Object.assign(
            sectionMap,
            definition.frontendSections || definition.sections || {},
        );
    });
};

const syncRuntimeSections = () => {
    registerRuntimeSections(getRuntimeModulePackages());
    registerRuntimeSections(getRuntimeAddonPackages());
    registerRuntimeSections(getRuntimeGlobalThemePackages());
    registerRuntimeSections(getRuntimeModuleThemePackages());
};

registerPreferred(frontendModules);
registerMissing(backendModules);

export const resolveSectionComponent = (type) => {
    // This module can be imported by shared layout components before runtime
    // packages finish registering. Sync on lookup so theme/module sections use
    // the same registry regardless of import order.
    if (!runtimeSectionsReady) {
        syncRuntimeSections();
        runtimeSectionsReady = true;
    }

    return sectionMap[type];
};

const sectionWidgets = (section) => {
    const columns = Array.isArray(section?.columns) ? section.columns : section?.content?.columns;

    return Array.isArray(columns) ? columns.flatMap((column) => column?.widgets || []) : [section];
};

/**
 * Fetches what the given page sections need before their first render: the lazy section chunks, plus anything a
 * section declares through a static `preload(content)` (e.g. markup it fetches on mount). Failures are ignored, the
 * section then loads as usual.
 */
export const preloadSections = (sections = []) => Promise.allSettled(
    (Array.isArray(sections) ? sections : [])
        .flatMap(sectionWidgets)
        .filter(Boolean)
        .map((widget) => resolveSectionComponent(widget.type || widget.widget_type)?.preload?.(widget.content || {}))
);

export default sectionMap;
