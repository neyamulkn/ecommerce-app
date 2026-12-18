import Editor from '@monaco-editor/react';
import { Download, Maximize2, Minimize2, RefreshCw, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const clamp = (value, min, max, fallback) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
};

export default function CustomCode({ section, handleContentChange }) {
    const content = section?.content || {};
    const type = String(content?.type || 'html').toLowerCase();
    const [activeTab, setActiveTab] = useState('content');
    const [previewKey, setPreviewKey] = useState(0);
    const [logs, setLogs] = useState([]);
    const [fullscreen, setFullscreen] = useState(false);
    const logsRef = useRef(null);

    const singleCode = useMemo(() => {
        if (type === 'css') return String(content?.css ?? content?.code ?? '');
        if (type === 'js') return String(content?.js ?? content?.code ?? '');
        return String(content?.html ?? content?.code ?? '');
    }, [content?.code, content?.css, content?.html, content?.js, type]);

    const html = String(content?.html ?? (type === 'html' ? content?.code : '') ?? '');
    const css = String(content?.css ?? (type === 'css' ? content?.code : '') ?? '');
    const js = String(content?.js ?? (type === 'js' ? content?.code : '') ?? '');
    const externalCssRaw = String(content?.externalCss || '');
    const externalJsRaw = String(content?.externalJs || '');
    const livePreview = content?.livePreview !== false;
    const allowScripts = content?.allowScripts !== false;
    const showConsole = content?.showConsole !== false;
    const height = clamp(content?.height, 120, 900, 260);
    const mobileHeight = clamp(content?.mobileHeight, 120, 900, 340);

    const externalCss = useMemo(
        () =>
            externalCssRaw
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean),
        [externalCssRaw]
    );

    const externalJs = useMemo(
        () =>
            externalJsRaw
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean),
        [externalJsRaw]
    );

    const srcDoc = useMemo(() => {
        const safeJs = allowScripts ? js : '';
        const cssLinks = externalCss.map((url) => `<link rel="stylesheet" href="${url}">`).join('\n');
        const jsLinks = externalJs.map((url) => `<script src="${url}"><\\/script>`).join('\n');

        return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
${cssLinks}
<style>
html, body { margin: 0; padding: 0; }
${css}
</style>
</head>
<body>
${html}
<script>
(function(){
    const push = (level, args) => {
        try {
            parent.postMessage({ source: 'custom-code-editor', level, message: args.map(a => {
                if (typeof a === 'string') return a;
                try { return JSON.stringify(a); } catch (e) { return String(a); }
            }).join(' ') }, '*');
        } catch (e) {}
    };

    ['log', 'warn', 'error', 'info'].forEach((level) => {
        const original = console[level];
        console[level] = function(...args){
            push(level, args);
            return original.apply(console, args);
        };
    });

    window.addEventListener('error', function(e){
        push('error', ['JS Error:', e.message]);
    });

    window.addEventListener('unhandledrejection', function(e){
        push('error', ['Unhandled Promise:', e.reason]);
    });
})();
</script>
${jsLinks}
<script>
try {
${safeJs}
} catch (e) {
    console.error('Custom JS error:', e.message || e);
}
</script>
</body>
</html>`;
    }, [allowScripts, css, externalCss, externalJs, html, js]);

    const previewDoc = useMemo(
        () => (livePreview ? srcDoc : `${srcDoc}\n<!-- manual-refresh:${previewKey} -->`),
        [srcDoc, livePreview, previewKey]
    );

    useEffect(() => {
        const onMessage = (event) => {
            const payload = event?.data;
            if (!payload || payload.source !== 'custom-code-editor') return;
            setLogs((prev) => [...prev.slice(-199), { level: payload.level || 'log', message: String(payload.message || '') }]);
        };

        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    useEffect(() => {
        if (!logsRef.current) return;
        logsRef.current.scrollTop = logsRef.current.scrollHeight;
    }, [logs]);

    const updateSingleCode = useCallback((value) => {
        handleContentChange('code', value);
        if (type === 'css') handleContentChange('css', value);
        else if (type === 'js') handleContentChange('js', value);
        else handleContentChange('html', value);
    }, [type, handleContentChange]);

    const formatCode = (raw, currentType) => {
        const source = String(raw || '');
        if (!source.trim()) return '';

        if (currentType === 'html') {
            return source
                .replace(/>\s+</g, '>\n<')
                .split('\n')
                .map((line) => line.trim())
                .join('\n');
        }

        if (currentType === 'css') {
            return source
                .replace(/\{/g, ' {\n  ')
                .replace(/;/g, ';\n  ')
                .replace(/\n\s*\}/g, '\n}\n')
                .replace(/\n{2,}/g, '\n')
                .trim();
        }

        return source
            .replace(/;\s*/g, ';\n')
            .replace(/\{\s*/g, '{\n')
            .replace(/\}\s*/g, '}\n')
            .replace(/\n{2,}/g, '\n')
            .trim();
    };

    const onAutoFormat = useCallback(() => {
        if (type !== 'all') {
            updateSingleCode(formatCode(singleCode, type));
            return;
        }

        handleContentChange('html', formatCode(html, 'html'));
        handleContentChange('css', formatCode(css, 'css'));
        handleContentChange('js', formatCode(js, 'js'));
    }, [type, singleCode, updateSingleCode, html, css, js, handleContentChange]);

    const onExport = useCallback(() => {
        const blob = new Blob([srcDoc], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'custom-code-export.html';
        a.click();
        URL.revokeObjectURL(url);
    }, [srcDoc]);

    const manualRefresh = useCallback(() => {
        setPreviewKey((prev) => prev + 1);
        setLogs([]);
    }, []);

    const wrapperClass = useMemo(
        () => (fullscreen ? 'fixed top-12 inset-0 z-50 overflow-auto bg-white p-4' : 'space-y-3'),
        [fullscreen]
    );

    return (
        <div className={wrapperClass}>
            <div className="grid grid-cols-2 gap-2 rounded border border-gray-200 bg-white p-1">
                <button
                    type="button"
                    onClick={() => setActiveTab('content')}
                    className={`rounded px-3 py-2 text-sm font-medium ${
                        activeTab === 'content' ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                >
                    Custom Code
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className={`rounded px-3 py-2 text-sm font-medium ${
                        activeTab === 'settings' ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'
                    }`}
                >
                    Settings
                </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded border border-gray-200 bg-gray-50 p-2">
                <button
                    type="button"
                    onClick={() => setFullscreen((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                >
                    {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    {fullscreen ? 'Exit Fullscreen' : 'Fullscreen Editor'}
                </button>

                <button
                    type="button"
                    onClick={onExport}
                    className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                >
                    <Download className="h-3.5 w-3.5" />
                    Export Code
                </button>
            </div>

            {activeTab === 'content' && (
                <div className="space-y-3">
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Code Type</label>
                        <select
                            value={type}
                            onChange={(e) => handleContentChange('type', e.target.value)}
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        >
                            <option value="html">HTML</option>
                            <option value="css">CSS</option>
                            <option value="js">JavaScript</option>
                            <option value="all">All (HTML + CSS + JS)</option>
                        </select>
                    </div>

                    <div className="rounded border border-gray-200 p-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                            <label className="mb-2 flex items-center gap-1 text-sm text-gray-700">
                                <input
                                    type="checkbox"
                                    checked={livePreview}
                                    onChange={(e) => handleContentChange('livePreview', e.target.checked)}
                                />
                                Live Preview
                            </label>
                            <button
                                type="button"
                                onClick={manualRefresh}
                                className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1"
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Refresh
                            </button>
                            <button
                                type="button"
                                onClick={onAutoFormat}
                                className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs"
                            >
                                <Wand2 className="h-3.5 w-3.5" />
                                Format
                            </button>
                        </div>
                    </div>

                    {type !== 'all' ? (
                        <div className="rounded border border-gray-300 overflow-hidden" style={{ height: '300px' }}>
                            <label className="mb-1 block text-xs text-gray-600 px-3 pt-2">Code</label>
                            <Editor
                                height="270px"
                                language={type === 'html' ? 'html' : type === 'css' ? 'css' : 'javascript'}
                                value={singleCode}
                                onChange={(value) => updateSingleCode(value || '')}
                                theme="vs-dark"
                                options={{
                                    minimap: { enabled: false },
                                    fontSize: 12,
                                    fontFamily: "'Fira Code', 'Courier New', monospace",
                                    wordWrap: 'on',
                                    scrollBeyondLastLine: false,
                                    automaticLayout: true,
                                }}
                            />
                        </div>
                    ) : (
                        <>
                            <div className="rounded border border-gray-300 overflow-hidden" style={{ height: '240px' }}>
                                <label className="mb-1 block text-xs text-gray-600 px-3 pt-2">HTML</label>
                                <Editor
                                    height="210px"
                                    language="html"
                                    value={String(content?.html || '')}
                                    onChange={(value) => handleContentChange('html', value || '')}
                                    theme="vs-dark"
                                    options={{
                                        minimap: { enabled: false },
                                        fontSize: 12,
                                        fontFamily: "'Fira Code', 'Courier New', monospace",
                                        wordWrap: 'on',
                                        scrollBeyondLastLine: false,
                                        automaticLayout: true,
                                    }}
                                />
                            </div>

                            <div className="rounded border border-gray-300 overflow-hidden" style={{ height: '200px' }}>
                                <label className="mb-1 block text-xs text-gray-600 px-3 pt-2">CSS</label>
                                <Editor
                                    height="170px"
                                    language="css"
                                    value={String(content?.css || '')}
                                    onChange={(value) => handleContentChange('css', value || '')}
                                    theme="vs-dark"
                                    options={{
                                        minimap: { enabled: false },
                                        fontSize: 12,
                                        fontFamily: "'Fira Code', 'Courier New', monospace",
                                        wordWrap: 'on',
                                        scrollBeyondLastLine: false,
                                        automaticLayout: true,
                                    }}
                                />
                            </div>

                            <div className="rounded border border-gray-300 overflow-hidden" style={{ height: '200px' }}>
                                <label className="mb-1 block text-xs text-gray-600 px-3 pt-2">JavaScript</label>
                                <Editor
                                    height="170px"
                                    language="javascript"
                                    value={String(content?.js || '')}
                                    onChange={(value) => handleContentChange('js', value || '')}
                                    theme="vs-dark"
                                    options={{
                                        minimap: { enabled: false },
                                        fontSize: 12,
                                        fontFamily: "'Fira Code', 'Courier New', monospace",
                                        wordWrap: 'on',
                                        scrollBeyondLastLine: false,
                                        automaticLayout: true,
                                    }}
                                />
                            </div>
                        </>
                    )}
                    {livePreview && (
                    <div className="space-y-2 rounded border border-gray-200 p-2">
                        <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">Preview</div>

                            <iframe
                                key={`preview-${livePreview ? 'live' : `manual-${previewKey}`}`}
                                title="Custom Code Live Preview"
                                srcDoc={previewDoc}
                                sandbox={allowScripts ? 'allow-scripts allow-same-origin allow-forms allow-popups' : 'allow-forms'}
                                style={{ width: '100%', height: `${height}px`, border: '1px solid #e5e7eb', borderRadius: '8px' }}
                            />

                    </div> )}

                    <div>
                        <label className="mb-1 block text-xs text-gray-600">External CSS Libraries (one URL per line)</label>
                        <textarea
                            rows={3}
                            value={externalCssRaw}
                            onChange={(e) => handleContentChange('externalCss', e.target.value)}
                            placeholder="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css"
                            className="w-full rounded border border-gray-300 p-2 font-mono text-xs"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-xs text-gray-600">External JS Libraries (one URL per line)</label>
                        <textarea
                            rows={3}
                            value={externalJsRaw}
                            onChange={(e) => handleContentChange('externalJs', e.target.value)}
                            placeholder="https://cdn.jsdelivr.net/npm/chart.js"
                            className="w-full rounded border border-gray-300 p-2 font-mono text-xs"
                        />
                    </div>

                </div>
            )}

            {activeTab === 'settings' && (
                <div className="space-y-3">

                    <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={content?.useIframe !== false}
                            onChange={(e) => handleContentChange('useIframe', e.target.checked)}
                        />
                        Render in isolated iframe (recommended)
                    </label>

                    <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={content?.allowScripts !== false}
                            onChange={(e) => handleContentChange('allowScripts', e.target.checked)}
                        />
                        Allow JavaScript execution
                    </label>

                    <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={showConsole}
                            onChange={(e) => handleContentChange('showConsole', e.target.checked)}
                        />
                        Show Console Output Panel
                    </label>

                    <div className="space-y-2 rounded border border-gray-200 p-2">
                        {showConsole ? (
                            <div>
                                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-gray-600">
                                    Console Output
                                    <button type="button" onClick={() => setLogs([])} className="rounded border border-gray-300 bg-white px-2 py-1" > Clear Console </button>
                                </div>
                                <div ref={logsRef} className="max-h-44 overflow-auto rounded border border-gray-200 bg-gray-950 p-2 font-mono text-xs text-gray-100">
                                    {logs.length ? logs.map((row, idx) => (
                                        <div key={`${row.level}-${idx}`} className={row.level === 'error' ? 'text-red-300' : row.level === 'warn' ? 'text-amber-300' : 'text-gray-100'}>
                                            [{row.level}] {row.message}
                                        </div>
                                    )) : <div className="text-gray-400">No logs yet.</div>}
                                </div>
                            </div>
                        ) : null}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <label className="text-xs text-gray-700">Preview Height (px)</label>
                        <span className="text-right text-xs text-gray-500">{height}px</span>
                        <input
                            type="range"
                            min={120}
                            max={900}
                            step={10}
                            value={height}
                            onChange={(e) => handleContentChange('height', clamp(e.target.value, 120, 900, 260))}
                            className="col-span-2 w-full"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        <label className="text-xs text-gray-700">Mobile Preview Height (px)</label>
                        <span className="text-right text-xs text-gray-500">{mobileHeight}px</span>
                        <input
                            type="range"
                            min={120}
                            max={900}
                            step={10}
                            value={mobileHeight}
                            onChange={(e) => handleContentChange('mobileHeight', clamp(e.target.value, 120, 900, 340))}
                            className="col-span-2 w-full"
                        />
                    </div>

                    <p className="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-700">
                        Tip: Keep iframe enabled for safety. JS runs only inside widget preview frame.
                    </p>
                </div>
            )}
        </div>
    );
}
