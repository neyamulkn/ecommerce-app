import { useMemo } from 'react';

const clamp = (value, min, max, fallback) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
};

export default function CustomCode({ data = {}, deviceType }) {
    const type = String(data?.type || 'html').toLowerCase();
    const html = String(data?.html ?? (type === 'html' ? data?.code : '') ?? '');
    const css = String(data?.css ?? (type === 'css' ? data?.code : '') ?? '');
    const js = String(data?.js ?? (type === 'js' ? data?.code : '') ?? '');

    const frameHeightDesktop = clamp(data?.height, 120, 900, 260);
    const frameHeightMobile = clamp(data?.mobileHeight, 120, 900, 340);
    const frameHeight = deviceType === 'mobile' ? frameHeightMobile : frameHeightDesktop;
    const useIframe = data?.useIframe !== false;
    const allowScripts = data?.allowScripts !== false;
    const externalCss = String(data?.externalCss || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
    const externalJs = String(data?.externalJs || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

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
            console.error('Custom JS error:', e);
        }
        </script>
        </body>
        </html>`;
    }, [allowScripts, css, externalCss, externalJs, html, js]);

    if (!html && !css && !js) {
        return (
            <div className="rounded border border-dashed border-gray-300 p-4 text-sm text-gray-500">
                Custom Code is empty. Add HTML, CSS, or JS from settings.
            </div>
        );
    }

    if (useIframe) {
        return (
            <iframe
                title="Custom Code Preview"
                srcDoc={srcDoc}
                style={{ width: '100%', height: `${frameHeight}px`, border: '1px solid #e5e7eb', borderRadius: '8px' }}
                sandbox={allowScripts ? 'allow-scripts allow-forms allow-popups' : 'allow-forms'}
            />
        );
    }

    return (
        <div className="rounded border border-gray-200 p-3">
            {css ? <style>{css}</style> : null}
            <div dangerouslySetInnerHTML={{ __html: html }} />
        </div>
    );
}
