import { useCallback, useEffect, useRef, useState } from 'react';

const apiCache = new Map();

function getNestedValue(obj, path) {
    if (!path || !path.trim()) return obj;
    return path.split('.').reduce((acc, key) => (acc != null ? acc[key] : undefined), obj);
}

function interpolate(template, item, index) {
    if (!template) return '';
    return template
        .replace(/\{\{index\}\}/g, index + 1)
        .replace(/\{\{([\w.]+)\}\}/g, (_, path) => {
            const val = getNestedValue(item, path);
            return val != null ? String(val) : '';
        });
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isImageLike(value) {
    if (typeof value !== 'string') return false;
    const v = value.trim();
    if (!v) return false;
    return /\.(png|jpe?g|gif|webp|svg|avif)(\?.*)?$/i.test(v) || /^https?:\/\/.+\/(image|thumbnail|avatar|photo)/i.test(v);
}

function buildAutoItemHtml(item, index) {
    if (!item || typeof item !== 'object') {
        return `<div style="padding:12px;border:1px solid #e5e7eb;border-radius:8px;background:#fff;">${escapeHtml(item ?? '')}</div>`;
    }

    const rows = Object.entries(item).map(([key, value]) => {
        const safeKey = escapeHtml(key);
        if (isImageLike(value)) {
            return `<div style="display:flex;flex-direction:column;gap:6px;padding:8px 0;border-bottom:1px solid #f1f5f9;"><span style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.04em;">${safeKey}</span><img src="${escapeHtml(value)}" alt="${safeKey}" style="max-width:100%;height:auto;border-radius:8px;border:1px solid #e5e7eb;" /></div>`;
        }

        const safeValue =
            value == null
                ? ''
                : typeof value === 'object'
                    ? escapeHtml(JSON.stringify(value))
                    : escapeHtml(value);

        return `<div style="display:grid;grid-template-columns:130px 1fr;gap:8px;padding:8px 0;border-bottom:1px solid #f1f5f9;"><span style="font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.04em;">${safeKey}</span><span style="font-size:13px;color:#111827;word-break:break-word;">${safeValue}</span></div>`;
    }).join('');

    return `<article style="padding:12px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;"><div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">Item #${index + 1}</div>${rows}</article>`;
}

const GRID_COLS = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5', 6: 'grid-cols-6' };

export default function DynamicApiContent({ data = {} }) {
    const url            = String(data?.url || '').trim();
    const method         = String(data?.method || 'GET').toUpperCase();
    const jsonPath       = String(data?.jsonPath || '').trim();
    const maxItems       = Number(data?.maxItems) || 0;
    const refreshInterval = Number(data?.refreshInterval) || 0;
    const displayMode    = String(data?.displayMode || 'list');
    const template       = String(data?.template || '');
    const emptyMessage   = String(data?.emptyMessage || 'No data found.');
    const errorMessage   = String(data?.errorMessage || 'Failed to load data.');
    const showLoading    = data?.showLoading !== false;
    const itemGapValue   = Number(data?.itemGap);
    const itemGap        = Number.isFinite(itemGapValue) ? itemGapValue : 12;
    const columns        = Number(data?.columns) || 3;
    const authType       = String(data?.authType || 'none');
    const bearerToken    = String(data?.bearerToken || '');
    const headersRaw     = String(data?.headersRaw || '');
    const bodyRaw        = String(data?.bodyRaw || '');
    const queryParams    = Array.isArray(data?.queryParams) ? data.queryParams : [];
    const cacheTTL       = Number(data?.cacheTTL) || 0;
    const enablePagination = data?.enablePagination === true;
    const itemsPerPage   = Math.max(1, Number(data?.itemsPerPage) || 10);
    // When client-side pagination is enabled, keep all fetched rows for paging.
    const effectiveMaxItems = enablePagination ? 0 : maxItems;

    const queryString = queryParams
        .filter((row) => String(row?.key || '').trim())
        .map((row) => [String(row?.key || '').trim(), String(row?.value || '').trim()]);

    const [items, setItems]   = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError]   = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const timerRef = useRef(null);
    const abortRef = useRef(null);

    const finalUrl = (() => {
        if (!url) return '';
        try {
            const base = new URL(url, window.location.origin);
            for (const [key, value] of queryString) {
                base.searchParams.set(key, value);
            }
            return base.toString();
        } catch {
            if (!queryString.length) return url;
            const usp = new URLSearchParams(queryString);
            return `${url}${url.includes('?') ? '&' : '?'}${usp.toString()}`;
        }
    })();

    const fetchData = useCallback(async () => {
        if (!finalUrl) return;

        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setLoading(true);
        setError(null);

        try {
            const headers = {};

            if (headersRaw) {
                try {
                    Object.assign(headers, JSON.parse(headersRaw));
                } catch (parseError) {
                    console.warn('Invalid dynamic API headers JSON; continuing without custom headers.', parseError);
                }
            }
            if (authType === 'bearer' && bearerToken) {
                headers['Authorization'] = `Bearer ${bearerToken}`;
            }

            const options = { method, headers, signal: controller.signal };

            if (method === 'POST' && bodyRaw) {
                options.body = bodyRaw;
                if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
            }

            const cacheKey = JSON.stringify({
                finalUrl,
                method,
                headers,
                body: options.body || '',
                jsonPath,
                maxItems: effectiveMaxItems,
            });

            if (cacheTTL > 0) {
                const cached = apiCache.get(cacheKey);
                if (cached && Date.now() - cached.timestamp < cacheTTL * 1000) {
                    setItems(cached.items);
                    setCurrentPage(1);
                    setLoading(false);
                    return;
                }
            }

            const res = await fetch(finalUrl, options);
            if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);

            const json = await res.json();
            const extracted = getNestedValue(json, jsonPath);

            let result = Array.isArray(extracted) ? extracted : extracted != null ? [extracted] : [];
            if (effectiveMaxItems > 0) result = result.slice(0, effectiveMaxItems);

            if (cacheTTL > 0) {
                apiCache.set(cacheKey, { timestamp: Date.now(), items: result });
            }

            setItems(result);
            setCurrentPage(1);
        } catch (err) {
            if (err.name === 'AbortError') return;
            setError(err.message || 'Network error');
            setItems([]);
        } finally {
            setLoading(false);
        }
    }, [finalUrl, method, jsonPath, effectiveMaxItems, authType, bearerToken, headersRaw, bodyRaw, cacheTTL]);

    useEffect(() => {
        fetchData();

        if (refreshInterval > 0) {
            timerRef.current = setInterval(fetchData, refreshInterval * 1000);
        }

        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
            if (abortRef.current) abortRef.current.abort();
        };
    }, [fetchData, refreshInterval]);

    if (!finalUrl) {
        return (
            <div className="flex items-center justify-center rounded border border-dashed border-gray-300 p-8 text-sm text-gray-400">
                Configure API URL in widget settings.
            </div>
        );
    }

    if (loading && showLoading && items === null) {
        return (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-gray-500">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-blue-500" />
                Loading…
            </div>
        );
    }

    if (error) {
        return (
            <div className="rounded border border-red-200 bg-red-50 p-4 text-sm text-red-600">
                <strong>{errorMessage}</strong>
                <div className="mt-1 font-mono text-xs text-red-400">{error}</div>
            </div>
        );
    }

    if (!items || items.length === 0) {
        return <div className="p-4 text-center text-sm text-gray-400">{emptyMessage}</div>;
    }

    const tpl = String(template || '').trim();
    const renderItemHtml = (item, index) => {
        if (!tpl) return buildAutoItemHtml(item, index);
        // Respect user template design whenever it is present.
        return interpolate(tpl, item, index);
    };

    if (displayMode === 'single') {
        return <div dangerouslySetInnerHTML={{ __html: renderItemHtml(items[0], 0) }} />;
    }

    const containerClass =
        displayMode === 'grid'
            ? `grid ${GRID_COLS[columns] ?? 'grid-cols-3'}`
            : 'flex flex-col';

    const totalPages = enablePagination ? Math.max(1, Math.ceil(items.length / itemsPerPage)) : 1;
    const safePage = Math.min(currentPage, totalPages);
    const pageStart = (safePage - 1) * itemsPerPage;
    const visibleItems = enablePagination ? items.slice(pageStart, pageStart + itemsPerPage) : items;

    return (
        <div className="space-y-3">
            <div className={containerClass} style={{ gap: `${itemGap}px` }}>
                {visibleItems.map((item, idx) => {
                    const absoluteIndex = enablePagination ? pageStart + idx : idx;
                    return <div key={absoluteIndex} dangerouslySetInnerHTML={{ __html: renderItemHtml(item, absoluteIndex) }} />;
                })}
            </div>

            {enablePagination && totalPages > 1 ? (
                <div className="flex items-center justify-center gap-2">
                    <button
                        type="button"
                        onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                        disabled={safePage <= 1}
                        className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs disabled:opacity-50"
                    >
                        Prev
                    </button>
                    <span className="text-xs text-gray-500">Page {safePage} of {totalPages}</span>
                    <button
                        type="button"
                        onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                        disabled={safePage >= totalPages}
                        className="rounded border border-gray-300 bg-white px-3 py-1.5 text-xs disabled:opacity-50"
                    >
                        Next
                    </button>
                </div>
            ) : null}
        </div>
    );
}
