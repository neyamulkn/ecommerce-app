import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { composeTranslationKey, humanizeTranslationKey } from "@/shared/utils/translationHelpers";

import apiFetch from "@frontend/api/apiFetch";
import { useFrontendSettings } from "@frontend/context/FrontendSettingsContext";

const LocaleContext = createContext({
    locale: "",
    setLocale: () => {},
    languages: [],
    defaultLocale: "",
    translations: {},
    translate: (key, fallback) => fallback ?? key,
    loading: false,
});

const translationGroup = "frontend";
const normalizeLocaleCode = (locale) => {
    return String(locale || "")
        .trim()
        .toLowerCase();
};
const storageKeyForLocale = (locale) => `frontendTranslations:${translationGroup}:${locale}`;
const browserCacheTtlMs = 7 * 24 * 60 * 60 * 1000;

const readCachedTranslations = (locale, version) => {
    if (!locale) return null;

    try {
        const cached = localStorage.getItem(storageKeyForLocale(locale));
        if (!cached) return null;

        const parsed = JSON.parse(cached);

        if (parsed && typeof parsed === "object" && "translations" in parsed && parsed?.cachedAt) {
            const expired = Date.now() - parsed.cachedAt > browserCacheTtlMs;
            const staleVersion = String(parsed.version || "") !== String(version || "1");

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

const writeCachedTranslations = (locale, version, translations) => {
    localStorage.setItem(
        storageKeyForLocale(locale),
        JSON.stringify({
            cachedAt: Date.now(),
            version: String(version || "1"),
            translations,
        })
    );
};

export function LocaleProvider({ children }) {
    const location = useLocation();
    const navigate = useNavigate();
    const { defaultLocale, languages, loadingSettings, translationVersion } = useFrontendSettings();
    const storedLocaleRef = useRef(normalizeLocaleCode(localStorage.getItem("selectedLocale")));
    const initialLocale = languages.some((language) => language.code === storedLocaleRef.current)
        ? storedLocaleRef.current
        : defaultLocale;
    const initialTranslations = readCachedTranslations(initialLocale, translationVersion);
    const activeLocaleRef = useRef(initialLocale);
    const activeTranslationVersionRef = useRef(translationVersion);
    const [locale, setLocaleState] = useState(initialLocale);
    const [translations, setTranslations] = useState(initialTranslations || {});
    const [loading, setLoading] = useState(initialTranslations === null);
    const pendingKeysRef = useRef(new Set());
    const loadingRef = useRef(new Map());
    const hasLoadedLocaleRef = useRef(initialTranslations !== null);

    useEffect(() => {
        if (!locale) return;

        const language = languages.find((item) => item.code === locale);
        document.documentElement.lang = locale;
        document.documentElement.dir = language?.rtl ? "rtl" : "ltr";
        document.cookie = `frontend_locale=${encodeURIComponent(locale)}; path=/; max-age=31536000; SameSite=Lax`;
        activeLocaleRef.current = locale;
        activeTranslationVersionRef.current = translationVersion;
        pendingKeysRef.current = new Set();
        const cachedTranslations = readCachedTranslations(locale, translationVersion);
        hasLoadedLocaleRef.current = cachedTranslations !== null;
        setTranslations(cachedTranslations || {});
        setLoading(cachedTranslations === null);
        localStorage.setItem("selectedLocale", locale);
    }, [languages, locale, translationVersion]);

    useEffect(() => {
        if (loadingSettings) return;

        if (languages.length === 0) {
            setLoading(false);
            return;
        }

        const storedLocale = storedLocaleRef.current;
        const nextLocale = languages.some((language) => language.code === storedLocale)
            ? storedLocale
            : defaultLocale;

        if (nextLocale && nextLocale !== locale) {
            setLocaleState(nextLocale);
        }
    }, [defaultLocale, languages, loadingSettings, locale]);

    useEffect(() => {
        if (!locale) return;

        const pathMatch = location.pathname.match(/\/pages\/[^/]+\/(\w{2})/);
        let newPath = location.pathname;

        if (pathMatch) {
            if (pathMatch[1] !== locale) {
                newPath = newPath.replace(/(\/pages\/[^/]+)\/\w{2}/, `$1/${locale}`);
                navigate({ pathname: newPath, search: location.search }, { replace: true });
            }
        } else {
            const match = newPath.match(/^(\/pages\/[^/]+)/);
            if (match) {
                newPath = `${match[1]}/${locale}`;
                navigate({ pathname: newPath, search: location.search }, { replace: true });
            }
        }
    }, [locale, location.pathname, location.search, navigate]);

    const setLocale = useCallback((nextLocale) => {
        if (!nextLocale) return;
        const normalizedLocale = normalizeLocaleCode(nextLocale);
        storedLocaleRef.current = normalizedLocale;
        setLocaleState(normalizedLocale);
    }, []);

    const cacheTranslation = useCallback(
        (key, value) => {
            setTranslations((current) => {
                const next = {
                    ...current,
                    [key]: value,
                };

                const cachedTranslations = readCachedTranslations(locale, translationVersion) || {};
                writeCachedTranslations(locale, translationVersion, {
                    ...cachedTranslations,
                    [key]: value,
                });

                return next;
            });
        },
        [locale, translationVersion]
    );

    const loadTranslations = useCallback(async () => {
        if (!locale) return;

        const requestedLocale = locale;
        const requestedVersion = translationVersion;
        const loadingKey = `${requestedLocale}:${requestedVersion}`;

        if (loadingRef.current.has(loadingKey)) {
            return loadingRef.current.get(loadingKey);
        }

        const cachedTranslations = readCachedTranslations(requestedLocale, requestedVersion);
        if (cachedTranslations !== null) {
            if (activeLocaleRef.current === requestedLocale) {
                hasLoadedLocaleRef.current = true;
                setTranslations(cachedTranslations);
                setLoading(false);
            }
            return;
        }

        setLoading(true);

        const request = (async () => {
            const response = await apiFetch.get(
                `/translations/${requestedLocale}?group=${translationGroup}`
            );
            const nextTranslations = response?.translations || {};

            if (
                activeLocaleRef.current !== requestedLocale ||
                activeTranslationVersionRef.current !== requestedVersion
            ) {
                return;
            }

            hasLoadedLocaleRef.current = true;
            setTranslations(nextTranslations);
            writeCachedTranslations(requestedLocale, requestedVersion, nextTranslations);
        })();

        loadingRef.current.set(loadingKey, request);

        try {
            await request;
        } catch (error) {
            console.error("Failed to load frontend translations:", error);
            if (
                activeLocaleRef.current === requestedLocale &&
                activeTranslationVersionRef.current === requestedVersion
            ) {
                setTranslations({});
            }
        } finally {
            loadingRef.current.delete(loadingKey);
            if (
                activeLocaleRef.current === requestedLocale &&
                activeTranslationVersionRef.current === requestedVersion
            ) {
                setLoading(false);
            }
        }
    }, [locale, translationVersion]);

    useEffect(() => {
        loadTranslations();
    }, [loadTranslations]);

    const resolveMissingKey = useCallback(
        async (key, fallback) => {
            const requestKey = String(key || "").trim();
            if (!requestKey || pendingKeysRef.current.has(requestKey)) return;
            if (
                String(locale || "")
                    .trim()
                    .toLowerCase() !== "en"
            )
                return;

            pendingKeysRef.current.add(requestKey);

            try {
                const response = await apiFetch.post("/translation/resolve", {
                    locale,
                    group: translationGroup,
                    key: requestKey,
                    value: fallback,
                });

                const responseKey = response?.key || requestKey;
                cacheTranslation(responseKey, response?.value || fallback);
            } catch (error) {
                console.error("Failed to resolve frontend translation key:", error);
            } finally {
                pendingKeysRef.current.delete(requestKey);
            }
        },
        [cacheTranslation, locale]
    );

    const translate = useCallback(
        (key, fallback) => {
            if (!key) return "";

            const rawKey = String(key || "").trim();
            const normalizedKey = composeTranslationKey(key);
            const resolvedFallback =
                fallback !== undefined && fallback !== null
                    ? fallback
                    : humanizeTranslationKey(rawKey);
            const value = translations[normalizedKey];

            if (
                value !== undefined &&
                value !== null &&
                String(value).trim() !== "" &&
                String(value).trim() !== normalizedKey
            ) {
                return value;
            }

            if (!hasLoadedLocaleRef.current) {
                return resolvedFallback;
            }

            if (
                String(locale || "")
                    .trim()
                    .toLowerCase() === "en"
            ) {
                setTimeout(() => {
                    resolveMissingKey(normalizedKey, resolvedFallback);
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
            languages,
            defaultLocale,
            translations,
            translate,
            loading: loadingSettings || loading,
        }),
        [
            defaultLocale,
            languages,
            loading,
            loadingSettings,
            locale,
            setLocale,
            translations,
            translate,
        ]
    );

    return <LocaleContext.Provider value={contextValue}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
    return useContext(LocaleContext);
}

export function useFrontendTranslate() {
    const { translate } = useLocale();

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
}
