import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const FrontendSettingsContext = createContext(null);

const normalizeLanguage = (language = {}) => ({
    code: String(language.code || "")
        .trim()
        .toLowerCase(),
    label: String(language.label || "").trim() || String(language.code || "").toUpperCase(),
    is_default: Boolean(Number(language.is_default)),
    rtl: Boolean(Number(language.rtl)),
});

const currencyCode = (currency) =>
    String(typeof currency === "string" ? currency : currency?.code || "")
        .trim()
        .toUpperCase();

const normalizeSettings = (payload = {}) => {
    const source = payload;
    const languages = (Array.isArray(source?.languages) ? source.languages : [])
        .map(normalizeLanguage)
        .filter((language) => language.code !== "");
    const site = source?.site_settings || {};
    const currencies = Array.isArray(source?.currencies) ? source.currencies : [];
    const configuredCurrencyCode =
        currencyCode(source?.default_currency) || currencyCode(site?.currency);
    const currency =
        currencies.find((item) => currencyCode(item) === configuredCurrencyCode) ||
        source?.default_currency ||
        currencies.find((item) => Boolean(Number(item?.is_base))) ||
        (configuredCurrencyCode ? { code: configuredCurrencyCode } : null);
    const configuredDefault = String(site?.default_language || source?.default_language || "")
        .trim()
        .toLowerCase();
    const defaultLocale =
        languages.find((language) => language.is_default)?.code ||
        languages.find((language) => language.code === configuredDefault)?.code ||
        languages[0]?.code ||
        configuredDefault ||
        "";

    return {
        settings: source || {},
        branding: source?.branding_settings || {},
        site,
        theme: source?.theme_settings || {},
        seo: source?.seo_settings || {},
        analytics: source?.analytics_settings || {},
        languages,
        currencies,
        currency,
        currencyCode: currencyCode(currency),
        defaultLocale,
        version: String(source?._cache_versions?.settings || ""),
        translationVersion: String(source?._cache_versions?.translations || "1"),
    };
};

let settingsCache = normalizeSettings(globalThis.__FRONTEND_SETTINGS__ || {});
let settingsRequest = null;
let settingsEtag = "";
const hasBootstrappedSettings = settingsCache.languages.length > 0;
const settingsRevalidationIntervalMs = 60 * 1000;
let lastSettingsCheckAt = hasBootstrappedSettings ? Date.now() : 0;

const shouldRevalidateSettings = () =>
    Date.now() - lastSettingsCheckAt >= settingsRevalidationIntervalMs;

const requestSettings = () => {
    if (settingsRequest) return settingsRequest;

    lastSettingsCheckAt = Date.now();

    const headers = { Accept: "application/json" };
    if (settingsEtag) headers["If-None-Match"] = settingsEtag;

    settingsRequest = fetch("/api/v1/get/site-settings", {
        headers,
        credentials: "same-origin",
        cache: "no-cache",
    })
        .then(async (response) => {
            if (response.status === 304) return settingsCache;
            if (!response.ok) throw new Error("Frontend settings are unavailable.");

            settingsCache = normalizeSettings(await response.json());
            settingsEtag = response.headers.get("ETag") || settingsEtag;
            return settingsCache;
        })
        .finally(() => {
            settingsRequest = null;
        });

    return settingsRequest;
};

export function FrontendSettingsProvider({ children }) {
    const [value, setValue] = useState(settingsCache);
    const [loadingSettings, setLoadingSettings] = useState(!hasBootstrappedSettings);

    const refresh = useCallback(
        () =>
            requestSettings()
                .then((next) => {
                    setValue((current) =>
                        current.version === next.version &&
                        current.translationVersion === next.translationVersion
                            ? current
                            : next
                    );
                })
                .catch(() => {
                    // Keep server-bootstrapped or last successfully loaded public settings.
                })
                .finally(() => setLoadingSettings(false)),
        []
    );

    useEffect(() => {
        if (!hasBootstrappedSettings) refresh();
        const handleVisibility = () => {
            if (document.visibilityState === "visible" && shouldRevalidateSettings()) refresh();
        };
        const handleFocus = () => {
            if (shouldRevalidateSettings()) refresh();
        };

        document.addEventListener("visibilitychange", handleVisibility);
        window.addEventListener("focus", handleFocus);

        return () => {
            document.removeEventListener("visibilitychange", handleVisibility);
            window.removeEventListener("focus", handleFocus);
        };
    }, [refresh]);

    const contextValue = useMemo(
        () => ({
            ...value,
            loadingSettings,
            refresh,
        }),
        [loadingSettings, refresh, value]
    );

    return (
        <FrontendSettingsContext.Provider value={contextValue}>
            {children}
        </FrontendSettingsContext.Provider>
    );
}

export function useFrontendSettings() {
    const context = useContext(FrontendSettingsContext);

    if (!context) {
        throw new Error("useFrontendSettings must be used inside FrontendSettingsProvider.");
    }

    return context;
}

export function useOptionalFrontendSettings() {
    return useContext(FrontendSettingsContext);
}
