import { useEffect, useState } from 'react';

const layoutCache = new Map();
const layoutRequests = new Map();
const REVALIDATE_AFTER_MS = 60_000;

const loadLayout = (context, locale) => {
    const key = `${context}:${locale}`;

    if (layoutRequests.has(key)) return layoutRequests.get(key);

    const cached = layoutCache.get(key);
    if (cached?.checkedAt && Date.now() - cached.checkedAt < REVALIDATE_AFTER_MS) {
        return Promise.resolve(cached.sections);
    }
    const headers = { Accept: 'application/json' };
    if (cached?.etag) headers['If-None-Match'] = cached.etag;

    const request = fetch(
        `/api/v1/layout-templates/${encodeURIComponent(context)}?locale=${encodeURIComponent(locale)}`,
        { headers, credentials: 'same-origin', cache: 'no-cache' }
    )
        .then(async (response) => {
            if (response.status === 304 && cached) {
                layoutCache.set(key, { ...cached, checkedAt: Date.now() });
                return cached.sections;
            }
            if (!response.ok) throw new Error(`Layout ${context} is unavailable.`);
            const payload = await response.json();
            const data = payload?.data || {};
            const sections = Array.isArray(data.sections) ? data.sections : [];
            layoutCache.set(key, {
                sections,
                etag: response.headers.get('ETag') || '',
                version: String(data.version || ''),
                checkedAt: Date.now(),
            });
            return sections;
        })
        .finally(() => layoutRequests.delete(key));

    layoutRequests.set(key, request);
    return request;
};

export default function useLayoutTemplate(context, { enabled = true } = {}) {
    const locale = document.documentElement.lang || 'en';
    const cacheKey = `${context}:${locale}`;
    const cached = layoutCache.get(cacheKey);
    const [state, setState] = useState(() => ({
        sections: cached?.sections || [],
        loading: enabled && !cached,
    }));

    useEffect(() => {
        if (!enabled) return undefined;

        let active = true;

        if (!layoutCache.has(cacheKey)) {
            setState((current) => ({ ...current, loading: true }));
        }

        const refresh = () => loadLayout(context, locale)
            .then((sections) => {
                if (active) setState((current) => (
                    current.sections === sections && current.loading === false
                        ? current
                        : { sections, loading: false }
                ));
            })
            .catch(() => {
                if (!active) return;
                const lastKnown = layoutCache.get(cacheKey)?.sections;
                setState((current) => ({
                    sections: lastKnown || current.sections || [],
                    loading: false,
                }));
            });

        refresh();
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') refresh();
        };
        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('focus', refresh);

        return () => {
            active = false;
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('focus', refresh);
        };
    }, [cacheKey, context, enabled, locale]);

    return state;
}
