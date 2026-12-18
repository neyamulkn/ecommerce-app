import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import { composeTranslationKey, humanizeTranslationKey } from "@/shared/utils/translationHelpers";

import api from "@backend/api/axios";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import { getAdminInfo, hasAdminSession } from "@backend/lib/adminSession";

import apiFetch from "@frontend/api/apiFetch";

// Cookie sign-ins keep only adminInfo (no token); they must still use the signed-in endpoints, since the guest
// resolve endpoint is rate limited. A host app (the partner portal) has no admin translation endpoints.
const canUseAdminTranslationApi = () =>
    !globalThis.__GOFLY_BACKEND_API__ && (hasAdminSession() || Boolean(getAdminInfo()));

const BackendTranslationContext = createContext({
    locale: "en",
    setLocale: () => {},
    translate: (key, fallback) => fallback ?? key,
    loadTranslations: () => {},
    loading: false,
});

const translationGroup = "backend";
const translationCacheClearedEvent = "backend-translations-cache-cleared";
const translationCacheVersion = String(globalThis.__CACHE_VERSIONS__?.translations || "1");
const normalizePrefix = (prefix = "") =>
    String(prefix || "")
        .trim()
        .replace(/\.+$/g, "");
const storageKeyForLocale = (locale) => `backendTranslations:${translationGroup}:${locale || "en"}`;
const browserCacheTtlMs = 7 * 24 * 60 * 60 * 1000;
const translationDebugEnabled = () => {
    try {
        return localStorage.getItem("backendTranslationDebug") === "1";
    } catch {
        return false;
    }
};
const logTranslationDebug = (event, payload = {}) => {
    if (!translationDebugEnabled()) return;
    console.info(`[backend-translation] ${event}`, payload);
};

export const clearBackendTranslationCache = (locale = null) => {
    if (locale) {
        localStorage.removeItem(storageKeyForLocale(locale));
        Object.keys(localStorage)
            .filter((key) => key.startsWith(`backendTranslations:${translationGroup}:${locale}:`))
            .forEach((key) => localStorage.removeItem(key));
        window.dispatchEvent(new CustomEvent(translationCacheClearedEvent, { detail: { locale } }));
        return;
    }

    Object.keys(localStorage)
        .filter((key) => key.startsWith("backendTranslations:"))
        .forEach((key) => localStorage.removeItem(key));
    window.dispatchEvent(
        new CustomEvent(translationCacheClearedEvent, { detail: { locale: null } })
    );
};

const readCachedTranslations = (locale) => {
    try {
        const cached = localStorage.getItem(storageKeyForLocale(locale));
        if (!cached) return null;

        const parsed = JSON.parse(cached);

        if (parsed && typeof parsed === "object" && "translations" in parsed && parsed?.cachedAt) {
            const expired = Date.now() - parsed.cachedAt > browserCacheTtlMs;
            const staleVersion = String(parsed.version || "") !== translationCacheVersion;

            if (expired || staleVersion) {
                localStorage.removeItem(storageKeyForLocale(locale));
                return null;
            }

            return parsed.translations;
        }

        return null;
    } catch {
        localStorage.removeItem(storageKeyForLocale(locale));
        return null;
    }
};

const writeCachedTranslations = (locale, translations) => {
    localStorage.setItem(
        storageKeyForLocale(locale),
        JSON.stringify({
            cachedAt: Date.now(),
            version: translationCacheVersion,
            translations,
        })
    );
};

export function BackendTranslationProvider({ children }) {
    const defaultLocale = useSiteSetting("default_language", "en");
    const storedLocaleRef = useRef(localStorage.getItem("backendLocale"));
    const initialLocale = storedLocaleRef.current || defaultLocale || "en";
    const initialTranslations = readCachedTranslations(initialLocale);
    const activeLocaleRef = useRef(initialLocale);
    const [locale, setLocaleState] = useState(initialLocale);
    const [translations, setTranslations] = useState(initialTranslations || {});
    const [loading, setLoading] = useState(initialTranslations === null);
    const pendingKeysRef = useRef(new Set());
    const loadedScopesRef = useRef(new Set(initialTranslations !== null ? [""] : []));
    const loadingScopesRef = useRef(new Map());

    useEffect(() => {
        if (!storedLocaleRef.current && defaultLocale && defaultLocale !== locale) {
            setLocaleState(defaultLocale);
        }
    }, [defaultLocale, locale]);

    useEffect(() => {
        const cachedTranslations = readCachedTranslations(locale);
        loadedScopesRef.current = new Set(cachedTranslations !== null ? [""] : []);
        loadingScopesRef.current = new Map();
        pendingKeysRef.current = new Set();
        activeLocaleRef.current = locale;
        setTranslations(cachedTranslations || {});
        setLoading(cachedTranslations === null);
        localStorage.setItem("backendLocale", locale);
    }, [locale]);

    const setLocale = useCallback((nextLocale) => {
        if (!nextLocale) return;
        storedLocaleRef.current = nextLocale;
        setLocaleState(nextLocale);
    }, []);

    const cacheTranslation = useCallback(
        (key, value) => {
            setTranslations((current) => {
                const next = {
                    ...current,
                    [key]: value,
                };

                const cachedTranslations = readCachedTranslations(locale) || {};
                writeCachedTranslations(locale, {
                    ...cachedTranslations,
                    [key]: value,
                });

                return next;
            });
        },
        [locale]
    );

    const loadTranslations = useCallback(
        async (prefix = "") => {
            const scope = normalizePrefix(prefix);
            const requestedLocale = locale;
            const loadingKey = `${requestedLocale}:${scope || "all"}`;

            if (loadedScopesRef.current.has(scope)) return;

            const cachedTranslations = !scope ? readCachedTranslations(requestedLocale) : null;
            if (!scope && cachedTranslations !== null) {
                logTranslationDebug("browser_cache_hit", {
                    locale: requestedLocale,
                    group: translationGroup,
                    key_count: Object.keys(cachedTranslations).length,
                });
                loadedScopesRef.current.add(scope);
                if (activeLocaleRef.current === requestedLocale) {
                    setTranslations((current) => ({ ...current, ...cachedTranslations }));
                }
                return;
            }

            if (loadingScopesRef.current.has(loadingKey)) {
                return loadingScopesRef.current.get(loadingKey);
            }

            setLoading(true);

            const request = (async () => {
                logTranslationDebug("api_fetch_start", {
                    locale: requestedLocale,
                    group: translationGroup,
                    scope: scope || "all",
                });
                const params = {
                    ...(scope ? { prefix: scope } : {}),
                };
                const nextTranslations = canUseAdminTranslationApi()
                    ? (
                          await api.get(`/translation-map/${requestedLocale}`, {
                              params: {
                                  group: translationGroup,
                                  ...params,
                              },
                          })
                      ).data?.translations || {}
                    : (
                          await apiFetch.get(
                              `/admin-auth/translations/${requestedLocale}${scope ? `?prefix=${encodeURIComponent(scope)}` : ""}`
                          )
                      ).translations || {};
                logTranslationDebug("api_fetch_success", {
                    locale: requestedLocale,
                    group: translationGroup,
                    scope: scope || "all",
                    key_count: Object.keys(nextTranslations).length,
                });

                if (activeLocaleRef.current !== requestedLocale) {
                    return;
                }

                loadedScopesRef.current.add(scope);
                setTranslations((current) => ({ ...current, ...nextTranslations }));
                if (!scope) {
                    writeCachedTranslations(requestedLocale, nextTranslations);
                }
            })();

            loadingScopesRef.current.set(loadingKey, request);

            try {
                await request;
            } catch (error) {
                console.error("Failed to load backend translations:", error);
            } finally {
                loadingScopesRef.current.delete(loadingKey);
                setLoading(false);
            }
        },
        [locale]
    );

    useEffect(() => {
        const reloadClearedTranslations = (event) => {
            const clearedLocale = event.detail?.locale;

            if (clearedLocale && clearedLocale !== locale) return;

            loadedScopesRef.current = new Set();
            loadingScopesRef.current = new Map();
            pendingKeysRef.current = new Set();
            setTranslations({});
            loadTranslations("");
        };

        window.addEventListener(translationCacheClearedEvent, reloadClearedTranslations);

        return () =>
            window.removeEventListener(translationCacheClearedEvent, reloadClearedTranslations);
    }, [loadTranslations, locale]);

    useEffect(() => {
        loadTranslations("");
    }, [loadTranslations]);

    const resolveMissingKey = useCallback(
        async (key, fallback) => {
            if (!key) return;

            const requestKey = String(key || "").trim();
            if (!requestKey || pendingKeysRef.current.has(requestKey)) return;

            pendingKeysRef.current.add(requestKey);
            const fallbackValue =
                fallback !== undefined && fallback !== null ? String(fallback).trim() : "";
            const resolvedFallback =
                fallbackValue && fallbackValue !== requestKey
                    ? fallbackValue
                    : humanizeTranslationKey(requestKey);

            try {
                const response = canUseAdminTranslationApi()
                    ? await api.post("/translation/resolve", {
                          locale,
                          group: translationGroup,
                          key: requestKey,
                          value: resolvedFallback,
                      })
                    : await apiFetch.post("/admin-auth/translation/resolve", {
                          locale,
                          key: requestKey,
                          value: resolvedFallback,
                      });

                const responseData = response.data || response;
                const responseKey = responseData?.key || requestKey;
                logTranslationDebug("resolve_complete", {
                    locale,
                    group: translationGroup,
                    key: responseKey,
                    source: responseData?.source || "unknown",
                    created: Boolean(responseData?.created),
                });
                cacheTranslation(responseKey, responseData?.value || resolvedFallback);
            } catch (error) {
                console.error("Failed to resolve translation key:", error);
            } finally {
                pendingKeysRef.current.delete(requestKey);
            }
        },
        [cacheTranslation, locale]
    );

    const translate = useCallback(
        (key, fallback) => {
            if (!key) return "";

            const requestKey = String(key || "").trim();
            const resolvedFallback =
                fallback !== undefined && fallback !== null ? fallback : requestKey;
            const value = translations[requestKey];

            if (
                value !== undefined &&
                value !== null &&
                String(value).trim() !== "" &&
                String(value).trim() !== requestKey
            ) {
                return value;
            }

            if (!loadedScopesRef.current.has("")) {
                return resolvedFallback;
            }

            if (
                String(locale || "")
                    .trim()
                    .toLowerCase() === "en"
            ) {
                setTimeout(() => {
                    resolveMissingKey(requestKey, resolvedFallback);
                }, 0);
            }

            return resolvedFallback;
        },
        [locale, resolveMissingKey, translations]
    );

    const contextValue = useMemo(
        () => ({
            locale,
            setLocale,
            translate,
            loadTranslations,
            loading,
        }),
        [locale, setLocale, translate, loadTranslations, loading]
    );

    return (
        <BackendTranslationContext.Provider value={contextValue}>
            {children}
        </BackendTranslationContext.Provider>
    );
}

export const useBackendTranslation = () => useContext(BackendTranslationContext);

export const useTranslate = () => {
    const { translate } = useBackendTranslation();

    return useCallback(
        (key, fallback) => {
            const rawKey = String(key || "").trim();
            const fullKey = composeTranslationKey(key);
            return translate(
                fullKey,
                fallback !== undefined ? fallback : humanizeTranslationKey(rawKey)
            );
        },
        [translate]
    );
};
