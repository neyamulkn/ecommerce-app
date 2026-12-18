import { useMemo } from 'react';

import { resolveTypographyStyle } from './helpers/typographyStyle';

const sanitizeHtml = (value) => {
    const source = String(value || '');

    return source
        .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
        .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '')
        .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '')
        .replace(/javascript:/gi, '');
};

const withImageCaptions = (value) => {
    if (typeof document === 'undefined') return String(value || '');

    const root = document.createElement('div');
    root.innerHTML = String(value || '');

    // Keep persisted formatter metadata usable even when the wrapper class is absent.
    root.querySelectorAll('img[data-blot-align]').forEach((image) => {
        const alignment = String(image.getAttribute('data-blot-align') || '');
        if (!['left', 'center', 'right'].includes(alignment)) return;

        const wrapper = image.parentElement;
        if (wrapper?.tagName === 'SPAN') {
            wrapper.classList.add(`ql-image-align-${alignment}`);
        }
    });

    // Handle blot-formatter wrappers with data-title caption metadata.
    root.querySelectorAll('span[data-title]').forEach((wrapper) => {
        const image = wrapper.querySelector('img');
        const caption = String(wrapper.getAttribute('data-title') || '').trim();
        if (!image || !caption) return;

        const wrapperClasses = String(wrapper.className || '')
            .split(/\s+/)
            .filter(Boolean);
        const alignClass = wrapperClasses.find((className) => className.startsWith('ql-image-align-'));

        const figure = document.createElement('figure');
        figure.className = alignClass ? `builder-figure ${alignClass}` : 'builder-figure';

        const imageClone = image.cloneNode(true);
        imageClone.removeAttribute('data-title');
        figure.appendChild(imageClone);

        const figcaption = document.createElement('figcaption');
        figcaption.className = 'builder-figcaption';
        figcaption.textContent = caption;
        figure.appendChild(figcaption);

        wrapper.replaceWith(figure);
    });

    // Handle plain images that carry a title attribute.
    root.querySelectorAll('img[title]').forEach((image) => {
        if (image.closest('figure')) return;

        const caption = String(image.getAttribute('title') || '').trim();
        if (!caption) return;

        const figure = document.createElement('figure');
        figure.className = 'builder-figure';

        const imageClone = image.cloneNode(true);
        figure.appendChild(imageClone);

        const figcaption = document.createElement('figcaption');
        figcaption.className = 'builder-figcaption';
        figcaption.textContent = caption;
        figure.appendChild(figcaption);

        image.replaceWith(figure);
    });

    // Apply responsive + lazy attributes to every image in output HTML.
    root.querySelectorAll('img').forEach((image) => {
        image.setAttribute('loading', 'lazy');
        image.setAttribute('decoding', 'async');
        if (!image.getAttribute('alt')) {
            image.setAttribute('alt', '');
        }
    });

    return root.innerHTML;
};

export default function TextEditor({ data = {}, settings = {}, deviceType }) {
    const html = useMemo(() => withImageCaptions(sanitizeHtml(data?.html)), [data?.html]);
    const style = resolveTypographyStyle(settings, deviceType, {
        color: '#374151',
        fontSize: 16,
        fontWeight: 400,
        lineHeight: 1.7,
    });

    return (
        <>
            <style>
                {`
                    .builder-richtext h1 { font-size: 2em; font-weight: 700; line-height: 1.2; }
                    .builder-richtext h2 { font-size: 1.5em; font-weight: 700; line-height: 1.3; }
                    .builder-richtext h3 { font-size: 1.25em; font-weight: 700; line-height: 1.35; }
                    .builder-richtext h4 { font-size: 1.125em; font-weight: 700; line-height: 1.4; }
                    .builder-richtext h5 { font-size: 1em; font-weight: 700; line-height: 1.45; }
                    .builder-richtext h6 { font-size: 0.875em; font-weight: 700; line-height: 1.5; }
                    .builder-richtext h1, .builder-richtext h2, .builder-richtext h3, .builder-richtext h4, .builder-richtext h5, .builder-richtext h6 { margin: 1em 0 0.45em; }
                    .builder-richtext > :first-child { margin-top: 0; }
                    .builder-richtext p { margin: 0 0 0.75em; }
                    .builder-richtext ul, .builder-richtext ol { margin: 0.5em 0 0.9em; padding-left: 1.5em; }
                    .builder-richtext ul { list-style: disc; }
                    .builder-richtext ol { list-style: decimal; }
                    .builder-richtext li { margin: 0.25em 0; }
                    .builder-richtext .ql-size-small { font-size: 0.75em; }
                    .builder-richtext .ql-size-large { font-size: 1.5em; }
                    .builder-richtext .ql-size-huge { font-size: 2.5em; }
                    .builder-richtext .ql-align-center { text-align: center; }
                    .builder-richtext .ql-align-right { text-align: right; }
                    .builder-richtext .ql-align-justify { text-align: justify; }
                    .builder-richtext [class*="ql-image-align-"] {
                        display: flex;
                        flex-wrap: wrap;
                        width: var(--resize-width, fit-content);
                        max-width: 100%;
                    }
                    .builder-richtext [class*="ql-image-align-"] > img {
                        flex: 1 1 auto;
                        width: 100%;
                        max-width: 100%;
                        height: auto;
                        z-index: 1;
                    }
                    .builder-richtext .ql-image-align-left {
                        margin: 0.5rem 1rem 0.5rem 0;
                        float: left;
                    }
                    .builder-richtext .ql-image-align-center {
                        margin: 1rem auto;
                    }
                    .builder-richtext .ql-image-align-right {
                        margin: 0.5rem 0 0.5rem 1rem;
                        float: right;
                    }
                    .builder-richtext [class*="ql-image-align-"][data-title] {
                        margin-bottom: 0;
                    }
                    .builder-richtext [class*="ql-image-align-"][data-title]::after {
                        content: attr(data-title);
                        padding: 0.25rem 0.2rem;
                        font-size: 0.9rem;
                        line-height: 1.1;
                        background-color: white;
                        width: 100%;
                    }
                    .builder-richtext .ql-image-align-left[data-title]::after { text-align: left; }
                    .builder-richtext .ql-image-align-center[data-title]::after { text-align: center; }
                    .builder-richtext .ql-image-align-right[data-title]::after { text-align: right; }
                    .builder-richtext pre,
                    .builder-richtext pre.ql-syntax,
                    .builder-richtext .ql-code-block-container {
                        margin: 1rem 0;
                        border-radius: 0.5rem;
                        background: #111827;
                        color: #f9fafb;
                        overflow-x: auto;
                    }
                    .builder-richtext pre,
                    .builder-richtext pre.ql-syntax {
                        padding: 0.875rem 1rem;
                        white-space: pre;
                        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace;
                        font-size: 0.875rem;
                        line-height: 1.6;
                    }
                    .builder-richtext .ql-code-block-container {
                        padding: 0.5rem 0;
                    }
                    .builder-richtext .ql-code-block {
                        padding: 0 1rem;
                        white-space: pre;
                        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace;
                        font-size: 0.875rem;
                        line-height: 1.6;
                    }
                    .builder-richtext .ql-code-block[data-language]::before {
                        content: attr(data-language);
                        display: inline-block;
                        margin: 0 0 0.5rem;
                        padding: 0.1rem 0.4rem;
                        border-radius: 0.25rem;
                        background: rgba(255, 255, 255, 0.14);
                        color: #d1d5db;
                        font-size: 0.7rem;
                        text-transform: uppercase;
                        letter-spacing: 0.02em;
                    }
                    .builder-richtext code {
                        padding: 0.1rem 0.3rem;
                        border-radius: 0.25rem;
                        background: #f3f4f6;
                        color: #111827;
                        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace;
                        font-size: 0.875em;
                    }
                    .builder-richtext img { max-width: 100%; height: auto; }
                    .builder-richtext table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
                    .builder-richtext td, .builder-richtext th { border: 1px solid #d1d5db; padding: 0.5rem; vertical-align: top; }
                    .builder-richtext th { background: #f9fafb; font-weight: 600; }
                    .builder-richtext .builder-figure { margin: 1rem 0; }
                    .builder-richtext .builder-figure img { display: block; max-width: 100%; height: auto; }
                    .builder-richtext .builder-figcaption { margin-top: 0.5rem; font-size: 0.875em; opacity: 0.8; }
                    .builder-richtext .builder-figure.ql-image-align-left { margin: 0.5rem 1rem 0.5rem 0; float: left; }
                    .builder-richtext .builder-figure.ql-image-align-center { margin: 1rem auto; float: none; }
                    .builder-richtext .builder-figure.ql-image-align-right { margin: 0.5rem 0 0.5rem 1rem; float: right; }
                `}
            </style>
            <div className="builder-richtext max-w-none" style={style} dangerouslySetInnerHTML={{ __html: html }} />
        </>
    );
}
