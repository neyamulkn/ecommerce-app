import { lazy } from 'react';

import {
    getRuntimeAddonPackages,
    getRuntimeGlobalThemePackages,
    getRuntimeModulePackages,
    getRuntimeModuleThemePackages,
} from '@/package-loader/packageRegistry';

const modules = {
    ...import.meta.glob('@backend/builder/settings/style/*.jsx'),
};

const styleSettingMap = {};

const registerSettings = (entries) => {
    for (const path in entries) {
        const widgetType = path.split('/').pop().replace('.jsx', '');
        styleSettingMap[widgetType] = lazy(entries[path]);
    }
};

const registerRuntimeSettings = (definitions) => {
    definitions.forEach((definition) => {
        Object.assign(styleSettingMap, definition.styleSettings || {});
    });
};

registerSettings(modules);
registerRuntimeSettings(getRuntimeModulePackages());
registerRuntimeSettings(getRuntimeAddonPackages());
registerRuntimeSettings(getRuntimeGlobalThemePackages());
registerRuntimeSettings(getRuntimeModuleThemePackages());
styleSettingMap.InteractiveShowcase ||= styleSettingMap.BusinessHighlights;

const candidateKeys = (...values) => values
    .filter(Boolean)
    .flatMap((value) => {
        const normalized = String(value).trim();

        return [
            normalized,
            normalized.charAt(0).toUpperCase() + normalized.slice(1),
        ];
    });

const resolveStyleWidgetType = (widgetType) => {
    for (const key of candidateKeys(widgetType)) {
        if (styleSettingMap[key]) return key;
    }

    return null;
};

export const getStyleSettingComponent = (widgetType) => {
    const resolvedType = resolveStyleWidgetType(widgetType);

    return resolvedType ? styleSettingMap[resolvedType] || null : null;
};

export const hasStyleSettingComponent = (widgetType) => {
    const resolvedType = resolveStyleWidgetType(widgetType);

    return Boolean(resolvedType && styleSettingMap[resolvedType]);
};

export default styleSettingMap;
