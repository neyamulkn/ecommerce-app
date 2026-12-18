import { useMemo } from "react";

import { useSettingsContext } from "@backend/contexts/SettingsContext";

export const useSiteSetting = (key, defaultValue = null) => {
    const { siteSettings } = useSettingsContext() || {};

    return useMemo(() => {
        if (!key) return siteSettings ?? defaultValue;

        const value = key.split('.').reduce((obj, key) => obj?.[key], siteSettings);
        return value !== undefined && value !== null ? value : defaultValue;
    }, [siteSettings, key, defaultValue]);
};
