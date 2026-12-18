// STAND-IN for core resources/js/backend/contexts/BackendTranslationContext.jsx — same exports, same import line:
//   import { useTranslate } from '@backend/contexts/BackendTranslationContext';
//   const t = useTranslate();  t('Collect due')  → "বাকি আদায়" (bn) / "Collect due" (en)
// Same rules as core: key = composeTranslationKey(English phrase) ("Collect due" → collect_due); a found value is used
// only when it is not empty and not the key itself; otherwise the fallback (or humanizeTranslationKey, like core).
// Groups (the one addition core needs — docs/cross/core-reuse.md §৭): <BackendTranslationProvider group="pharmacy">
// loads `shared` + that group; the group's value wins. Files: src/lang/<group>/<locale>.json (core's module layout).
// Speed: `shared` comes with the app; each portal's list is its own small chunk, loaded once and kept in memory —
// a portal never downloads another portal's words. Core does the same from the API (+ 7-day localStorage cache).
// Language comes from the prototype store (store.lang); core keeps its own `backendLocale`.
// REAL BUILD: delete this file — core's file takes its place (with the `group` prop added there).

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { composeTranslationKey, humanizeTranslationKey } from '@/shared/utils/translationHelpers';
import { useStore } from '../../../mock/store';
import { SHARED_GROUP } from '../../../lib/translationGroups';

const sharedFiles = import.meta.glob('../../../lang/shared/*.json', { eager: true, import: 'default' });
const groupFiles = import.meta.glob(['../../../lang/*/*.json', '!../../../lang/shared/*.json'], { import: 'default' });

const fileOf = (group, locale) => `../../../lang/${group}/${locale}.json`;
const loaded = new Map(); // `${group}:${locale}` → map (kept for the whole visit, like core's loadedScopes)

const loadGroup = async (group, locale) => {
    const id = `${group}:${locale}`;
    if (loaded.has(id)) return loaded.get(id);
    const file = groupFiles[fileOf(group, locale)];
    const map = file ? await file() : {};
    loaded.set(id, map);
    return map;
};

const BackendTranslationContext = createContext({
    locale: 'bn',
    group: SHARED_GROUP,
    translate: (key, fallback) => fallback ?? key,
    loadTranslations: () => {},
    loading: false,
});

export function BackendTranslationProvider({ group = SHARED_GROUP, children }) {
    const { lang: locale } = useStore();
    const shared = sharedFiles[fileOf(SHARED_GROUP, locale)] || {};
    const id = `${group}:${locale}`;
    const [own, setOwn] = useState(() => loaded.get(id) || null);
    const [ownId, setOwnId] = useState(id);
    if (ownId !== id) {
        setOwnId(id);
        setOwn(loaded.get(id) || null);
    }

    useEffect(() => {
        if (group === SHARED_GROUP || loaded.has(id)) return;
        let live = true;
        loadGroup(group, locale).then((map) => live && setOwn(map));
        return () => {
            live = false;
        };
    }, [group, locale, id]);

    const translations = useMemo(() => (group === SHARED_GROUP ? shared : { ...shared, ...(own || {}) }), [group, shared, own]);
    const loading = group !== SHARED_GROUP && own === null;

    const translate = useCallback(
        (key, fallback) => {
            if (!key) return '';
            const requestKey = String(key).trim();
            const value = translations[requestKey];
            if (value != null && String(value).trim() !== '' && String(value).trim() !== requestKey) return value;
            if (import.meta.env.DEV && !loading) reportMissing(group, locale, requestKey, fallback);
            return fallback !== undefined && fallback !== null ? fallback : requestKey;
        },
        [translations, loading, group, locale]
    );

    const value = useMemo(
        () => ({ locale, group, translate, loadTranslations: () => loadGroup(group, locale), loading }),
        [locale, group, translate, loading]
    );

    return <BackendTranslationContext.Provider value={value}>{children}</BackendTranslationContext.Provider>;
}

// Dev only: a missing key is listed once in the console (core instead auto-creates it on the server) — add it to
// src/lang/<group>/<locale>.json.
const reported = new Set();
function reportMissing(group, locale, key, fallback) {
    const id = `${group}:${locale}:${key}`;
    if (reported.has(id)) return;
    reported.add(id);
    console.info(`[translation] missing ${locale} "${key}" (group ${group}) → src/lang/${group}/${locale}.json`, fallback ?? '');
}

export const useBackendTranslation = () => useContext(BackendTranslationContext);

export const useTranslate = () => {
    const { translate } = useBackendTranslation();

    return useCallback(
        (key, fallback) => {
            const rawKey = String(key || '').trim();
            const fullKey = composeTranslationKey(key);
            return translate(fullKey, fallback !== undefined ? fallback : humanizeTranslationKey(rawKey));
        },
        [translate]
    );
};
