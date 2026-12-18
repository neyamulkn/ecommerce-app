import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import { useAuth } from "@backend/contexts/AuthContext";

const SettingsContext = createContext();
const SETTINGS_CACHE_KEY = "siteSettings";

export const SettingsProvider = ({ children }) => {
    const { user } = useAuth();
    const [siteSettings, setSettings] = useState({});
    const [loadingSetting, setLoadingSetting] = useState(true);
    const fetchSettings = useCallback(async () => {
        try {
            setLoadingSetting(true);

            const protectedRequest = user
                ? api.get("/admin-settings/protected").catch((err) => {
                    if (err.response?.status !== 401) {
                        console.error("Protected settings error:", err);
                    }

                    return null;
                })
                : Promise.resolve(null);
            const [publicRes, protectedRes] = await Promise.all([
                api.get("/admin-settings"),
                protectedRequest,
            ]);
            const mergedSettings = {
                ...(publicRes.data || {}),
                ...(protectedRes?.data || {}),
            };

            setSettings(mergedSettings);
            localStorage.setItem(
                SETTINGS_CACHE_KEY,
                JSON.stringify({
                    data: mergedSettings,
                    version: mergedSettings?._cache_versions?.settings || null,
                    cachedAt: new Date().toISOString(),
                })
            );
        } catch (err) {
            if (err.response?.status !== 401) {
                console.error("Settings fetch failed:", err);
            }
        } finally {
            setLoadingSetting(false);
        }
    }, [user]);

    useEffect(() => {
        const cachedSettings = readSettingsCache();

        if (cachedSettings) {
            setSettings(cachedSettings.data);
            setLoadingSetting(false);
        }

        fetchSettings();

        const interval = setInterval(fetchSettings, 60000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                fetchSettings();
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);

        return () => {
            clearInterval(interval);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
        };
    }, [fetchSettings]);

    useEffect(() => {
        const branding = siteSettings?.branding_settings || {};
        const favicon = branding.favicon || branding.app_icon || "";
        const appIcon = branding.app_icon || favicon;

        updateHeadIcon("icon", favicon);
        updateHeadIcon("shortcut icon", favicon);
        updateHeadIcon("apple-touch-icon", appIcon);
    }, [siteSettings]);

    const contextValue = useMemo(
        () => ({
            siteSettings,
            loadingSetting,
            refresh: fetchSettings,
        }),
        [siteSettings, loadingSetting, fetchSettings]
    );

    return <SettingsContext.Provider value={contextValue}>{children}</SettingsContext.Provider>;
};

export const useSettingsContext = () => useContext(SettingsContext);

function readSettingsCache() {
    try {
        const cached = JSON.parse(localStorage.getItem(SETTINGS_CACHE_KEY) || "null");

        return cached?.data ? cached : null;
    } catch {
        return null;
    }
}

function updateHeadIcon(rel, href) {
    if (typeof document === "undefined" || !href) {
        return;
    }

    const selector = `link[rel="${rel}"]`;
    let link = document.head.querySelector(selector);

    if (!link) {
        link = document.createElement("link");
        link.setAttribute("rel", rel);
        document.head.appendChild(link);
    }

    link.setAttribute("href", href);
}
