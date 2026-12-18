import { lazy } from 'react';

import {
    getRuntimeAddonPackages,
    getRuntimeGlobalThemePackages,
    getRuntimeModulePackages,
    getRuntimeModuleThemePackages,
} from '@/package-loader/packageRegistry';

const modules = {
    ...import.meta.glob([
        '@backend/builder/settings/contents/*.jsx',
        '!@backend/builder/settings/contents/DynamicContentForm.jsx',
    ]),
};

const contentSettingMap = {};

const registerSettings = (entries) => {
    for (const path in entries) {
        const widgetType = path.split('/').pop().replace('.jsx', '');
        contentSettingMap[widgetType] = lazy(entries[path]);
    }
};

const registerRuntimeSettings = (definitions) => {
    definitions.forEach((definition) => {
        Object.assign(contentSettingMap, definition.contentSettings || {});
    });
};

registerSettings(modules);
registerRuntimeSettings(getRuntimeModulePackages());
registerRuntimeSettings(getRuntimeAddonPackages());
registerRuntimeSettings(getRuntimeGlobalThemePackages());
registerRuntimeSettings(getRuntimeModuleThemePackages());

// Link is a core builder primitive that supports both single and repeated links.
// Register it last so an incomplete runtime package cannot hide its content panel.
contentSettingMap.Link = lazy(() => import('./Link.jsx'));
contentSettingMap.InteractiveShowcase ||= contentSettingMap.BusinessHighlights;

const candidateKeys = (...values) => values
    .filter(Boolean)
    .flatMap((value) => {
        const normalized = String(value).trim();

        return [
            normalized,
            normalized.charAt(0).toUpperCase() + normalized.slice(1),
        ];
    });

export const getContentSettingComponent = (widgetType) => {
    for (const key of candidateKeys(widgetType)) {
        if (contentSettingMap[key]) return contentSettingMap[key];
    }

    return null;
};

export default contentSettingMap;
