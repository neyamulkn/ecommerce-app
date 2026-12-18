import { loadRuntimePackageAssetUrls } from '@/package-loader/packageHost';
import {
    getRuntimeAddonPackages,
    getRuntimeGlobalThemePackages,
    getRuntimeModulePackages,
    getRuntimeModuleThemePackages,
} from '@/package-loader/packageRegistry';

import api from '@backend/api/axios';

import coreWidgetGroups from '../widgetList';
import { normalizeWidgetGroups } from './widgetRegistryContract';

let cachedGroups = null;
let pendingRequest = null;

const mergeWidgetsByType = (...widgetSets) => {
    const widgets = new Map();

    widgetSets.flat().forEach((widget) => {
        if (widget?.type) widgets.set(widget.type, widget);
    });

    return Array.from(widgets.values());
};

const mergeGroups = (...groupSets) => {
    const groups = new Map();

    normalizeWidgetGroups(groupSets.flat()).forEach((group) => {
        if (!group.id || group.widgets.length === 0) return;

        const existing = groups.get(group.id);
        groups.set(group.id, existing
            ? { ...existing, ...group, widgets: mergeWidgetsByType(existing.widgets, group.widgets) }
            : { ...group, widgets: mergeWidgetsByType(group.widgets) });
    });

    return Array.from(groups.values());
};

const filterGroupsByAllowedComponents = (groups, allowedComponents = []) => {
    const allowed = new Set((allowedComponents || []).map((component) => String(component || '').trim()).filter(Boolean));

    if (allowed.size === 0) {
        return groups;
    }

    return groups
        .map((group) => ({
            ...group,
            widgets: group.widgets.filter((widget) => allowed.has(widget.type)),
        }))
        .filter((group) => group.widgets.length > 0);
};

export const clearWidgetRegistryCache = () => {
    cachedGroups = null;
    pendingRequest = null;
};

export const getCachedWidgetGroups = () => cachedGroups;

export const loadWidgetGroups = async () => {
    if (cachedGroups) return cachedGroups;
    if (pendingRequest) return pendingRequest;

    pendingRequest = api.get('/page-builder/widget-sources')
        .then(async (response) => {
            const sources = response.data?.data || {};

            // The 'builder' surface (an active theme's widgets and its module widget overrides) is not preloaded
            // with the main backend bundle, which keeps other admin pages light. The Page Builder is reached by
            // client-side routing, so its package assets are fetched here (already loaded ones are skipped).
            await loadRuntimePackageAssetUrls(sources.packages);


            const runtimeModuleGroups = getRuntimeModulePackages()
                .flatMap((definition) => definition.widgetGroups || []);
            const runtimeAddonGroups = getRuntimeAddonPackages()
                .flatMap((definition) => definition.widgetGroups || []);
            const runtimeCoreThemeGroups = getRuntimeGlobalThemePackages()
                .flatMap((definition) => definition.widgetGroups || []);
            const runtimeModuleThemeGroups = getRuntimeModuleThemePackages()
                .flatMap((definition) => definition.widgetGroups || []);

            cachedGroups = filterGroupsByAllowedComponents(
                mergeGroups(
                    coreWidgetGroups,
                    runtimeModuleGroups,
                    runtimeAddonGroups,
                    runtimeCoreThemeGroups,
                    runtimeModuleThemeGroups,
                ),
                sources.allowedComponents
            );

            return cachedGroups;
        })
        .catch((error) => {
            pendingRequest = null;
            throw error;
        });

    return pendingRequest;
};
