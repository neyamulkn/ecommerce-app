import Editor from '@monaco-editor/react';
import { Play, RefreshCw, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';

function getNestedValue(obj, path) {
    if (!path || !path.trim()) return obj;
    return path.split('.').reduce((acc, key) => (acc != null ? acc[key] : undefined), obj);
}

function flattenFields(obj, prefix = '', depth = 0) {
    if (depth > 4 || obj == null) return [];

    if (Array.isArray(obj)) {
        if (!obj.length) return [];
        // Flatten first array item to make paths usable in {{items.0.image}} style templates.
        return flattenFields(obj[0], prefix ? `${prefix}.0` : '0', depth + 1);
    }

    if (typeof obj !== 'object') {
        return [{ key: prefix, example: String(obj).slice(0, 140) }];
    }

    const fields = [];
    for (const key of Object.keys(obj)) {
        const fullKey = prefix ? `${prefix}.${key}` : key;
        const val = obj[key];
        const example =
            val === null
                ? 'null'
                : typeof val === 'object'
                    ? Array.isArray(val)
                        ? '[array]'
                        : '[object]'
                    : String(val).slice(0, 140);

        fields.push({ key: fullKey, example });
        if (val !== null && typeof val === 'object') {
            fields.push(...flattenFields(val, fullKey, depth + 1));
        }
    }
    return fields;
}

const MONACO_OPTS_SMALL = {
    minimap: { enabled: false },
    fontSize: 11,
    wordWrap: 'on',
    scrollBeyondLastLine: false,
    automaticLayout: true,
    lineNumbers: 'off',
    folding: false,
};

const MONACO_OPTS_EDITOR = {
    minimap: { enabled: false },
    fontSize: 12,
    fontFamily: "'Fira Code', 'Courier New', monospace",
    wordWrap: 'on',
    scrollBeyondLastLine: false,
    automaticLayout: true,
};

function detectFieldType(key, example) {
    const k = String(key || '').toLowerCase();
    const e = String(example || '').trim().toLowerCase();

    const isImageKey = /(image|thumbnail|avatar|photo|picture|cover|logo|banner)/.test(k);
    const isVideoKey = /(video|movie|trailer|mp4|webm)/.test(k);
    const isAudioKey = /(audio|sound|voice|podcast|mp3|wav)/.test(k);
    const isFileKey = /(file|document|pdf|attachment|download)/.test(k);

    const isImageUrl = /\.(png|jpe?g|gif|webp|svg|avif)(\?.*)?$/.test(e) || e.startsWith('data:image/');
    const isVideoUrl = /\.(mp4|webm|ogg|m3u8)(\?.*)?$/.test(e);
    const isAudioUrl = /\.(mp3|wav|ogg|aac|m4a)(\?.*)?$/.test(e);
    const isFileUrl = /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z)(\?.*)?$/.test(e);

    if (isImageKey || isImageUrl) return 'image';
    if (isVideoKey || isVideoUrl) return 'video';
    if (isAudioKey || isAudioUrl) return 'audio';
    if (isFileKey || isFileUrl) return 'file';
    return 'text';
}

function buildFieldLine(key, example) {
    const safeKey = String(key).replace(/"/g, '&quot;');
    const kind = detectFieldType(key, example);

    if (kind === 'image') {
        return `  <div class="py-2 border-b border-gray-100">\n    <span class="text-[11px] uppercase tracking-wide text-gray-500">${safeKey}</span>\n    <img src="{{${safeKey}}}" alt="${safeKey}" class="mt-1 w-full max-h-52 object-cover rounded-md border border-gray-200" />\n  </div>`;
    }

    if (kind === 'video') {
        return `  <div class="py-2 border-b border-gray-100">\n    <span class="text-[11px] uppercase tracking-wide text-gray-500">${safeKey}</span>\n    <video src="{{${safeKey}}}" controls class="mt-1 w-full rounded-md border border-gray-200"></video>\n  </div>`;
    }

    if (kind === 'audio') {
        return `  <div class="py-2 border-b border-gray-100">\n    <span class="text-[11px] uppercase tracking-wide text-gray-500">${safeKey}</span>\n    <audio src="{{${safeKey}}}" controls class="mt-1 w-full"></audio>\n  </div>`;
    }

    if (kind === 'file') {
        return `  <div class="grid grid-cols-[140px_1fr] gap-2 py-2 border-b border-gray-100">\n    <span class="text-[11px] uppercase tracking-wide text-gray-500">${safeKey}</span>\n    <a href="{{${safeKey}}}" target="_blank" rel="noopener noreferrer" class="text-sm text-blue-600 underline break-all">{{${safeKey}}}</a>\n  </div>`;
    }

    return `  <div class="grid grid-cols-[140px_1fr] gap-2 py-1 border-b border-gray-100">\n    <span class="text-[11px] uppercase tracking-wide text-gray-500">${safeKey}</span>\n    <span class="text-sm text-gray-800 break-all">{{${safeKey}}}</span>\n  </div>`;
}

function createAutoTemplateFromFields(fields = []) {
    if (!Array.isArray(fields) || fields.length === 0) {
        return `<article class="rounded-xl border border-gray-200 bg-white p-3">\n  <p class="text-sm text-gray-500">No fields detected yet. Click Test Fetch first.</p>\n</article>`;
    }

    const lines = fields
        .filter((f) => String(f?.key || '').trim())
        .slice(0, 40)
        .map(({ key, example }) => buildFieldLine(key, example))
        .join('\n');

    return `<article class="rounded-xl border border-gray-200 bg-white p-3">\n  <h3 class="mb-2 text-sm font-semibold text-gray-800">{{title}}</h3>\n${lines}\n</article>`;
}

function splitUrlParts(rawUrl) {
    const value = String(rawUrl || '');
    const hashIndex = value.indexOf('#');
    const hasHash = hashIndex >= 0;
    const beforeHash = hasHash ? value.slice(0, hashIndex) : value;
    const hash = hasHash ? value.slice(hashIndex) : '';
    const queryIndex = beforeHash.indexOf('?');
    const base = queryIndex >= 0 ? beforeHash.slice(0, queryIndex) : beforeHash;
    const query = queryIndex >= 0 ? beforeHash.slice(queryIndex + 1) : '';
    return { base, query, hash };
}

function parseQueryParamsFromUrl(rawUrl) {
    const { query } = splitUrlParts(rawUrl);
    if (!query) return [];
    const params = [];
    const search = new URLSearchParams(query);
    for (const [key, value] of search.entries()) {
        params.push({ key, value });
    }
    return params;
}

function buildUrlWithParams(rawUrl, params) {
    const { base, hash } = splitUrlParts(rawUrl);
    const search = new URLSearchParams();

    (params || []).forEach((row) => {
        const key = String(row?.key || '').trim();
        if (!key) return;
        search.set(key, String(row?.value || ''));
    });

    const queryString = search.toString();
    return `${base}${queryString ? `?${queryString}` : ''}${hash}`;
}

function getJsonValidationError(raw, label, { allowEmpty = true, expectObject = false } = {}) {
    const input = String(raw ?? '').trim();
    if (!input) return allowEmpty ? '' : `${label} is required.`;

    try {
        const parsed = JSON.parse(input);
        if (expectObject && (parsed === null || Array.isArray(parsed) || typeof parsed !== 'object')) {
            return `${label} must be a JSON object.`;
        }
        return '';
    } catch (err) {
        return `${label} is invalid JSON: ${err?.message || 'parse error'}`;
    }
}

function collectSuggestedJsonPaths(payload) {
    const suggestions = [];
    const seen = new Set();

    const add = (path) => {
        const normalized = String(path || '').trim();
        if (seen.has(normalized)) return;
        seen.add(normalized);
        suggestions.push(normalized);
    };

    add(''); // root

    const walk = (node, path = '', depth = 0) => {
        if (depth > 4 || node == null) return;

        if (Array.isArray(node)) {
            // Arrays are good final targets for this widget.
            if (path) add(path);
            if (node.length) walk(node[0], path, depth + 1);
            return;
        }

        if (typeof node !== 'object') return;

        for (const [key, value] of Object.entries(node)) {
            const next = path ? `${path}.${key}` : key;
            if (Array.isArray(value)) add(next);
            walk(value, next, depth + 1);
        }
    };

    walk(payload);
    return suggestions.slice(0, 8);
}

export default function DynamicApiContent({ section, handleContentChange }) {
    const content = section?.content || {};

    const [activeTab, setActiveTab]         = useState('config');
    const [testLoading, setTestLoading]     = useState(false);
    const [testResult, setTestResult]       = useState(null);
    const [testError, setTestError]         = useState(null);
    const [availableFields, setAvailableFields] = useState([]);

    const url             = String(content?.url || '');
    const method          = String(content?.method || 'GET');
    const authType        = String(content?.authType || 'none');
    const jsonPath        = String(content?.jsonPath || '');
    const maxItemsValue   = Number(content?.maxItems);
    const maxItems        = Number.isFinite(maxItemsValue) ? maxItemsValue : 10;
    const refreshIntervalValue = Number(content?.refreshInterval);
    const refreshInterval = Number.isFinite(refreshIntervalValue) ? refreshIntervalValue : 0;
    const displayMode     = String(content?.displayMode || 'list');
    const columns         = Number(content?.columns) || 3;
    const itemGapValue    = Number(content?.itemGap);
    const itemGap         = Number.isFinite(itemGapValue) ? itemGapValue : 12;
    const template        = String(content?.template || '');
    const queryParams     = useMemo(
        () => (Array.isArray(content?.queryParams) ? content.queryParams : []),
        [content?.queryParams]
    );
    const cacheTTL        = Number(content?.cacheTTL) || 0;
    const enablePagination = content?.enablePagination === true;
    const itemsPerPage    = Math.max(1, Number(content?.itemsPerPage) || 10);
    const headersRaw      = String(content?.headersRaw || '{}');
    const bodyRaw         = String(content?.bodyRaw || '');
    const headersJsonError = getJsonValidationError(headersRaw, 'Custom Headers', { allowEmpty: true, expectObject: true });
    const bodyJsonError =
        method === 'POST'
            ? getJsonValidationError(bodyRaw, 'Request Body', { allowEmpty: true, expectObject: false })
            : '';
    const hasJsonErrors = Boolean(headersJsonError || bodyJsonError);
    const testedExtracted = testResult ? getNestedValue(testResult, jsonPath) : null;
    const testedItemCount = Array.isArray(testedExtracted) ? testedExtracted.length : testedExtracted ? 1 : 0;
    const shouldSuggestPagination = !enablePagination && testedItemCount > itemsPerPage;
    const suggestedJsonPaths = testResult ? collectSuggestedJsonPaths(testResult) : [];

    const runTestFetch = useCallback(async () => {
        const fetchUrl = buildUrlWithParams(url.trim(), queryParams);
        if (!fetchUrl) return;

        if (headersJsonError || bodyJsonError) {
            setTestError(headersJsonError || bodyJsonError);
            return;
        }

        setTestLoading(true);
        setTestResult(null);
        setTestError(null);

        try {
            const headers = headersRaw.trim() ? JSON.parse(headersRaw) : {};
            if (authType === 'bearer' && content?.bearerToken) {
                headers['Authorization'] = `Bearer ${content.bearerToken}`;
            }

            const options = { method, headers };
            if (method === 'POST' && bodyRaw.trim()) {
                options.body = bodyRaw;
                if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
            }

            const res = await fetch(fetchUrl, options);
            if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);

            const json = await res.json();
            setTestResult(json);

            const extracted = getNestedValue(json, jsonPath);
            const sample = Array.isArray(extracted) ? extracted[0] : extracted;
            if (sample && typeof sample === 'object') {
                const fields = flattenFields(sample);
                setAvailableFields(fields);
                // Keep template synced with latest API response shape after each test fetch.
                handleContentChange('template', createAutoTemplateFromFields(fields));
            } else {
                setAvailableFields([]);
            }
        } catch (err) {
            setTestError(err.message || 'Fetch failed');
        } finally {
            setTestLoading(false);
        }
    }, [url, queryParams, method, authType, content?.bearerToken, jsonPath, handleContentChange, headersRaw, bodyRaw, headersJsonError, bodyJsonError]);

    const addQueryParam = useCallback(() => {
        const next = [...queryParams, { key: '', value: '' }];
        handleContentChange('queryParams', next);
        handleContentChange('url', buildUrlWithParams(url, next));
    }, [queryParams, url, handleContentChange]);

    const updateQueryParam = useCallback((index, field, value) => {
        const next = queryParams.map((row, idx) => (idx === index ? { ...row, [field]: value } : row));
        handleContentChange('queryParams', next);
        handleContentChange('url', buildUrlWithParams(url, next));
    }, [queryParams, url, handleContentChange]);

    const removeQueryParam = useCallback((index) => {
        const next = queryParams.filter((_, idx) => idx !== index);
        handleContentChange('queryParams', next);
        handleContentChange('url', buildUrlWithParams(url, next));
    }, [queryParams, url, handleContentChange]);

        const applyAutoTemplate = useCallback(() => {
                handleContentChange('template', createAutoTemplateFromFields(availableFields));
    }, [availableFields, handleContentChange]);

    return (
        <div className="space-y-3">
            {/* ── Tab Navigation ── */}
            <div className="grid grid-cols-2 gap-2 rounded border border-gray-200 bg-white p-1">
                <button
                    type="button"
                    onClick={() => setActiveTab('config')}
                    className={`rounded px-3 py-2 text-sm font-medium ${activeTab === 'config' ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
                >
                    API Config
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('template')}
                    className={`rounded px-3 py-2 text-sm font-medium ${activeTab === 'template' ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
                >
                    Template
                </button>
            </div>

            {/* ══════════════════════ CONFIG TAB ══════════════════════ */}
            {activeTab === 'config' && (
                <div className="space-y-3">

                    {/* URL */}
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">API URL</label>
                        <input
                            type="text"
                            value={url}
                            onChange={(e) => {
                                const nextUrl = e.target.value;
                                handleContentChange('url', nextUrl);
                                handleContentChange('queryParams', parseQueryParamsFromUrl(nextUrl));
                            }}
                            placeholder="https://api.example.com/posts"
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>

                    <div className="space-y-2 rounded border border-gray-200 p-2">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-gray-600">Query Parameters</label>
                            <button
                                type="button"
                                onClick={addQueryParam}
                                className="rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                            >
                                Add Param
                            </button>
                        </div>

                        {queryParams.length === 0 ? (
                            <p className="text-xs text-gray-400">No query params. Example: page=1, limit=10, sort=desc</p>
                        ) : queryParams.map((row, idx) => (
                            <div key={idx} className="flex items-center justify-between gap-2">
                                <input
                                    type="text"
                                    value={String(row?.key || '')}
                                    onChange={(e) => updateQueryParam(idx, 'key', e.target.value)}
                                    placeholder="key"
                                    className="rounded border w-full border-gray-300 px-2 py-1.5 text-xs"
                                />
                                <input
                                    type="text"
                                    value={String(row?.value || '')}
                                    onChange={(e) => updateQueryParam(idx, 'value', e.target.value)}
                                    placeholder="value"
                                    className="rounded border w-full border-gray-300 px-2 py-1.5 text-xs"
                                />
                                <button
                                    type="button"
                                    onClick={() => removeQueryParam(idx)}
                                    className="rounded border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-600"
                                >
                                    <X className="h-5 w-4 " />
                                </button>
                            </div>
                        ))}
                    </div>

                    {/* Method + Auth */}
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Method</label>
                            <select
                                value={method}
                                onChange={(e) => handleContentChange('method', e.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            >
                                <option value="GET">GET</option>
                                <option value="POST">POST</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Auth Type</label>
                            <select
                                value={authType}
                                onChange={(e) => handleContentChange('authType', e.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            >
                                <option value="none">None</option>
                                <option value="bearer">Bearer Token</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Cache API Result</label>
                            <select
                                value={cacheTTL}
                                onChange={(e) => handleContentChange('cacheTTL', Number(e.target.value))}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            >
                                <option value={0}>No cache</option>
                                <option value={30}>30 seconds</option>
                                <option value={60}>60 seconds</option>
                            </select>
                        </div>
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Pagination</label>
                            <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
                                <input
                                    type="checkbox"
                                    checked={enablePagination}
                                    onChange={(e) => handleContentChange('enablePagination', e.target.checked)}
                                />
                                Enable Pagination
                            </label>
                        </div>
                    </div>

                    {enablePagination ? (
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Items Per Page</label>
                            <input
                                type="number"
                                min={1}
                                max={100}
                                value={itemsPerPage}
                                onChange={(e) => handleContentChange('itemsPerPage', Number(e.target.value))}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                        </div>
                    ) : null}

                    {shouldSuggestPagination ? (
                        <div className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                            Large result detected: <strong>{testedItemCount}</strong> items from current response.
                            <span className="ml-1">Consider enabling pagination (current page size: {itemsPerPage}).</span>
                            <button
                                type="button"
                                onClick={() => handleContentChange('enablePagination', true)}
                                className="ml-2 rounded border border-amber-300 bg-white px-2 py-0.5 text-xs text-amber-800"
                            >
                                Enable now
                            </button>
                        </div>
                    ) : null}

                    {/* Bearer token */}
                    {authType === 'bearer' && (
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Bearer Token</label>
                            <input
                                type="text"
                                value={String(content?.bearerToken || '')}
                                onChange={(e) => handleContentChange('bearerToken', e.target.value)}
                                placeholder="your-token-here"
                                className="w-full rounded border border-gray-300 px-3 py-2 font-mono text-sm"
                            />
                        </div>
                    )}

                    {/* Custom Headers */}
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Custom Headers (JSON)</label>
                        <div className="overflow-hidden rounded border border-gray-300" style={{ height: '90px' }}>
                            <Editor
                                height="90px"
                                language="json"
                                value={headersRaw}
                                onChange={(v) => handleContentChange('headersRaw', v || '')}
                                theme="vs-dark"
                                options={MONACO_OPTS_SMALL}
                            />
                        </div>
                        <p className="mt-0.5 text-xs text-gray-400">Ex. {`{ "Content-Type": "application/json" }`}</p>
                        {headersJsonError ? <p className="mt-1 text-xs text-red-600">{headersJsonError}</p> : null}
                    </div>

                    {/* Request Body (POST only) */}
                    {method === 'POST' && (
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Request Body (JSON)</label>
                            <div className="overflow-hidden rounded border border-gray-300" style={{ height: '120px' }}>
                                <Editor
                                    height="120px"
                                    language="json"
                                    value={bodyRaw}
                                    onChange={(v) => handleContentChange('bodyRaw', v || '')}
                                    theme="vs-dark"
                                    options={MONACO_OPTS_SMALL}
                                />
                            </div>
                            {bodyJsonError ? <p className="mt-1 text-xs text-red-600">{bodyJsonError}</p> : null}
                        </div>
                    )}

                    {/* JSON Path */}
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">JSON Path (e.g. data.items)</label>
                        <input
                            type="text"
                            value={jsonPath}
                            onChange={(e) => handleContentChange('jsonPath', e.target.value)}
                            placeholder="res.data or Leave empty for root"
                            className="w-full rounded border border-gray-300 px-3 py-2 font-mono text-xs"
                        />

                        {suggestedJsonPaths.length > 0 ? (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] text-gray-500">Suggested:</span>
                                {suggestedJsonPaths.map((path) => {
                                    const isActive = path === jsonPath;
                                    return (
                                        <button
                                            key={path || '__root__'}
                                            type="button"
                                            onClick={() => handleContentChange('jsonPath', path)}
                                            className={`rounded border px-2 py-0.5 text-[11px] ${
                                                isActive
                                                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                                                    : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                                            }`}
                                        >
                                            {path || '(root)'}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : null}
                    </div>

                    {/* Max items + Refresh */}
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Max Items (0 = all)</label>
                            <input
                                type="number"
                                min={0}
                                max={500}
                                value={maxItems}
                                onChange={(e) => handleContentChange('maxItems', Number(e.target.value))}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                            {enablePagination ? (
                                <p className="mt-1 text-xs text-amber-600">Max Items is ignored when Pagination is enabled.</p>
                            ) : null}
                        </div>
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Auto Refresh (sec, 0 = off)</label>
                            <input
                                type="number"
                                min={0}
                                max={3600}
                                value={refreshInterval}
                                onChange={(e) => handleContentChange('refreshInterval', Number(e.target.value))}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            />
                        </div>
                    </div>

                    {/* Test Fetch */}
                    <button
                        type="button"
                        onClick={runTestFetch}
                        disabled={!url.trim() || testLoading || hasJsonErrors}
                        className="inline-flex w-full items-center justify-center gap-2 rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                    >
                        {testLoading
                            ? <><RefreshCw className="h-4 w-4 animate-spin" /> Testing…</>
                            : <><Play className="h-4 w-4" /> Test Fetch</>
                        }
                    </button>

                    {testError && (
                        <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                            {testError}
                        </div>
                    )}

                    {testResult && (
                        <div>
                            <div className="mb-1 text-xs font-semibold text-gray-600">
                                Response Preview
                                {availableFields.length > 0 && (
                                    <span className="ml-1 font-normal text-gray-400">
                                        — {availableFields.length} fields detected. Switch to Template tab to use them.
                                    </span>
                                )}
                            </div>
                            <div className="overflow-hidden rounded border border-gray-300" style={{ height: '200px' }}>
                                <Editor
                                    height="200px"
                                    language="json"
                                    value={JSON.stringify(testResult, null, 2)}
                                    theme="vs-dark"
                                    options={{ ...MONACO_OPTS_SMALL, readOnly: true }}
                                />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ══════════════════════ TEMPLATE TAB ══════════════════════ */}
            {activeTab === 'template' && (
                <div className="space-y-3">

                    {/* Display mode + columns */}
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label className="mb-1 block text-xs text-gray-600">Display Mode</label>
                            <select
                                value={displayMode}
                                onChange={(e) => handleContentChange('displayMode', e.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                            >
                                <option value="list">List (vertical)</option>
                                <option value="grid">Grid</option>
                                <option value="single">Single Item</option>
                            </select>
                        </div>
                        {displayMode === 'grid' && (
                            <div>
                                <label className="mb-1 block text-xs text-gray-600">Grid Columns</label>
                                <select
                                    value={columns}
                                    onChange={(e) => handleContentChange('columns', Number(e.target.value))}
                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                >
                                    {[1, 2, 3, 4, 5, 6].map((n) => (
                                        <option key={n} value={n}>{n} Column{n > 1 ? 's' : ''}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    {/* Template editor */}
                    <div>
                        <div className="mb-1 flex items-center justify-between">
                            <label className="text-xs font-medium text-gray-600">Item Template (HTML)</label>
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-400">{'{{field}}'} syntax</span>
                                <button
                                    type="button"
                                    onClick={applyAutoTemplate}
                                    disabled={availableFields.length === 0}
                                    className="rounded border border-blue-300 bg-blue-50 px-2 py-1 text-xs text-blue-700 disabled:opacity-50"
                                >
                                    Auto Template
                                </button>
                            </div>
                        </div>
                        <div className="overflow-hidden rounded border border-gray-300" style={{ height: '280px' }}>
                            <Editor
                                height="280px"
                                language="html"
                                value={template || '<div class="p-3 border border-gray-200 rounded-lg">\n  <h3 class="font-semibold text-gray-800">{{title}}</h3>\n  <p class="text-gray-500 text-sm mt-1">{{description}}</p>\n</div>'}
                                onChange={(v) => handleContentChange('template', v || '')}
                                theme="vs-dark"
                                options={MONACO_OPTS_EDITOR}
                            />
                        </div>
                    </div>

                    {/* Available fields from last test */}
                    {availableFields.length > 0 && (
                        <div>
                            <div className="mb-1 text-xs font-semibold text-gray-600">Available Fields</div>
                            <div className="max-h-36 overflow-auto rounded border border-gray-200 bg-gray-50 p-2">
                                {availableFields.map(({ key, example }) => (
                                    <div key={key} className="flex items-start gap-2 py-0.5 text-xs">
                                        <code className="shrink-0 text-blue-600">{`{{${key}}}`}</code>
                                        <span className="truncate text-gray-400">{example}</span>
                                    </div>
                                ))}
                            </div>
                            <p className="mt-1 text-xs text-blue-500">
                                Auto Template inserts all detected fields and auto-renders media.
                                Example: <code>{'<img src="{{image}}" />'}</code>
                            </p>
                            <p className="mt-1 text-xs text-gray-400">Run Test Fetch in Config tab to refresh field list.</p>
                        </div>
                    )}

                    {/* Hint */}
                    <div className="rounded border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-700">
                        Variables: <code className="font-mono">{'{{field}}'}</code> · <code className="font-mono">{'{{nested.field}}'}</code> · <code className="font-mono">{'{{index}}'}</code> (row number)
                    </div>

                    {/* Empty / Error message */}
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Empty State Message</label>
                        <input
                            type="text"
                            value={String(content?.emptyMessage || 'No data found.')}
                            onChange={(e) => handleContentChange('emptyMessage', e.target.value)}
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Error State Message</label>
                        <input
                            type="text"
                            value={String(content?.errorMessage || 'Failed to load data.')}
                            onChange={(e) => handleContentChange('errorMessage', e.target.value)}
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>

                    {/* Show loading */}
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={content?.showLoading !== false}
                            onChange={(e) => handleContentChange('showLoading', e.target.checked)}
                        />
                        Show Loading Spinner
                    </label>

                    {/* Item gap */}
                    <div className="grid grid-cols-2 items-center gap-2">
                        <label className="text-xs text-gray-700">Item Gap</label>
                        <span className="text-right text-xs text-gray-500">{itemGap}px</span>
                        <input
                            type="range"
                            min={0}
                            max={48}
                            step={2}
                            value={itemGap}
                            onChange={(e) => handleContentChange('itemGap', Number(e.target.value))}
                            className="col-span-2 w-full"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
