import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import api from "@frontend/api/axios";
import PageSectionsRenderer from "@frontend/components/builder/PageSectionsRenderer";
import LoadingSkeleton from "@frontend/components/LoadingSkeleton";
import ThemeablePage from "@frontend/components/ThemeablePage";
import { preloadSections } from "@frontend/widgets/sectionImport";
import NotFound from "@frontend/pages/NotFound";
import { resolveBuilderPageName } from "@frontend/theme/themePageRegistry";
import { About, Contact } from "@frontend/utils/pageLazyImport";
// Through the alias so a module that renders this page uses the host's locale context, not a copy without a provider.
import { useLocale } from "@frontend/context/LocaleContext";

const pageCache = new Map();
const pageRequests = new Map();
const bootstrapKeys = new Set();
const bootstrapPage = globalThis.__FRONTEND_PAGE__;
const REVALIDATE_AFTER_MS = 60_000;
const coreBuilderPages = { About, Contact };

if (bootstrapPage?.slug && bootstrapPage?.locale) {
    const cacheEntry = {
        payload: bootstrapPage,
        etag: bootstrapPage.version ? `"${bootstrapPage.version}"` : "",
        checkedAt: Date.now(),
    };
    pageCache.set(`${bootstrapPage.slug}:${bootstrapPage.locale}`, cacheEntry);
    bootstrapKeys.add(`${bootstrapPage.slug}:${bootstrapPage.locale}`);
    if (globalThis.location?.pathname === "/") {
        pageCache.set(`home:${bootstrapPage.locale}`, cacheEntry);
        bootstrapKeys.add(`home:${bootstrapPage.locale}`);
    }
}

// `fallback` renders instead of the 404 page when the builder page does not exist yet (e.g. a module page on a site
// that updated the module without re-running its seeder).
export default function BuilderPage({ pageSlug = null, fallback = null }) {
    const { locale: routeLocale, slug: routeSlug } = useParams();
    const slug = pageSlug || routeSlug;
    const { locale } = useLocale();
    const requestedLocale = routeLocale || locale;
    return <BuilderPageContent key={`${slug}:${requestedLocale}`} slug={slug} requestedLocale={requestedLocale} fallback={fallback} />;
}

function BuilderPageContent({ slug, requestedLocale, fallback }) {
    const cachedPage = pageCache.get(`${slug}:${requestedLocale}`)?.payload;
    const pageName = resolveBuilderPageName(slug);
    const [sections, setSections] = useState(() => cachedPage?.sections || []);
    const [meta, setMeta] = useState(() => cachedPage?.meta || null);
    const [loading, setLoading] = useState(!cachedPage);
    const [notFound, setNotFound] = useState(false);
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!slug || !requestedLocale) return undefined;

        const cacheKey = `${slug}:${requestedLocale}`;
        const cached = pageCache.get(cacheKey);
        if (cached?.payload) {
            setSections(cached.payload.sections || []);
            setMeta(cached.payload.meta || null);
            setLoading(false);
            setNotFound(false);
        }

        let active = true;
        setError(false);
        if (!cached) setLoading(true);
        setNotFound(false);

        const refresh = () => {
            const current = pageCache.get(cacheKey);
            if (current?.checkedAt && Date.now() - current.checkedAt < REVALIDATE_AFTER_MS) {
                setLoading(false);
                return Promise.resolve();
            }

            if (!pageRequests.has(cacheKey)) {
                const latest = pageCache.get(cacheKey);
                pageRequests.set(
                    cacheKey,
                    api
                        .get(`/pages/${slug}`, {
                            params: { locale: requestedLocale },
                            headers: latest?.etag ? { "If-None-Match": latest.etag } : undefined,
                            validateStatus: (status) =>
                                status === 304 || (status >= 200 && status < 300),
                        })
                        // Section chunks load behind the page skeleton instead of showing a skeleton each.
                        .then((res) => (res.status === 304 ? res : preloadSections(res.data?.sections).then(() => res)))
                        .finally(() => pageRequests.delete(cacheKey))
                );
            }

            return pageRequests
                .get(cacheKey)
                .then((res) => {
                    if (!active) return;
                    if (res.status === 304) {
                        const current = pageCache.get(cacheKey);
                        if (current) {
                            pageCache.set(cacheKey, { ...current, checkedAt: Date.now() });
                        }
                        setLoading(false);
                        return;
                    }
                    const payload = res.data || {};
                    pageCache.set(cacheKey, {
                        payload,
                        etag: res.headers?.etag || (payload.version ? `"${payload.version}"` : ""),
                        checkedAt: Date.now(),
                    });
                    setSections(Array.isArray(payload.sections) ? payload.sections : []);
                    setMeta(payload.meta || null);
                    setError(false);
                    setNotFound(false);
                })
                .catch((error) => {
                    if (!active) return;
                    if (error?.response?.status === 404) setNotFound(true);
                    else if (!pageCache.get(cacheKey)?.payload) setError(true);
                })
                .finally(() => {
                    if (active) setLoading(false);
                });
        };

        if (bootstrapKeys.has(cacheKey)) {
            bootstrapKeys.delete(cacheKey);
        } else {
            refresh();
        }

        const handleVisibility = () => {
            if (document.visibilityState === "visible") refresh();
        };
        document.addEventListener("visibilitychange", handleVisibility);
        window.addEventListener("focus", refresh);

        return () => {
            active = false;
            document.removeEventListener("visibilitychange", handleVisibility);
            window.removeEventListener("focus", refresh);
        };
    }, [requestedLocale, slug, retry]);

    useEffect(() => {
        if (meta?.title) document.title = meta.title;
    }, [meta]);

    if (loading) {
        return <LoadingSkeleton page />;
    }

    if (error) return (
        <div className="flex min-h-[65svh] flex-col items-center justify-center gap-4 px-4 text-center" role="alert">
            <p>This page could not be loaded. Please try again.</p>
            <button type="button" onClick={() => setRetry((value) => value + 1)} className="rounded-lg bg-blue-600 px-5 py-2 text-white">Retry</button>
        </div>
    );

    if (notFound) {
        if (fallback) return fallback;
        return <ThemeablePage name="NotFound" fallback={NotFound} />;
    }

    return (
        <ThemeablePage
            name={pageName}
            fallback={coreBuilderPages[pageName] || PageSectionsRenderer}
            sections={sections}
            contextData={{
                context: "page",
                page: {
                    ...meta,
                    slug,
                },
            }}
        />
    );
}
