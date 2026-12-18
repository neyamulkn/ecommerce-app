import { useMemo } from 'react';

import { sanitizeHtml } from './utils/html';

const hasHtml = (value) => /<\/?[a-z][\s\S]*>/i.test(String(value || ''));

const escapeHtml = (value) => String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const formatRichText = (value) => {
    const content = String(value || '').trim();
    if (!content) return '';

    if (hasHtml(content)) {
        const html = sanitizeHtml(content);
        if (!/<table\b/i.test(html)) return html;

        const parsed = new DOMParser().parseFromString(html, 'text/html');
        parsed.body.querySelectorAll('table').forEach((table) => {
            const referenceRow = Array.from(table.rows).find((row) => row.cells.length > 0);
            if (!referenceRow) return;
            const widths = Array.from(referenceRow.cells, (cell) => (
                /^\d+(?:\.\d+)?px$/.test(cell.style.width) ? parseFloat(cell.style.width) : 0
            ));
            const total = widths.reduce((sum, width) => sum + width, 0);
            if (!table.style.width && total && widths.every((width) => width > 0)) {
                table.style.width = `${total}px`;
            }
            // Preserve the table's saved width, but let its columns shrink
            // proportionally when the display container is narrower.
            if (total && widths.every((width) => width > 0)) {
                Array.from(table.rows).forEach((row) => {
                    if (row.cells.length !== widths.length) return;
                    Array.from(row.cells).forEach((cell, index) => {
                        if (cell.colSpan !== 1 || cell.rowSpan !== 1) return;
                        cell.style.width = `${(widths[index] / total) * 100}%`;
                    });
                });
            }
        });
        return parsed.body.innerHTML;
    }

    return escapeHtml(content).replace(/\r?\n/g, '<br>');
};

export const richTextContentStyles = `
    .rich-text-content { min-width: 0; max-width: 100%; overflow-x: auto; }
    .rich-text-content p { margin: 0 0 0.65em; }
    .rich-text-content p:last-child { margin-bottom: 0; }
    .rich-text-content h1 { margin: 0 0 0.55em; font-size: 1.75em; font-weight: 750; line-height: 1.2; }
    .rich-text-content h2 { margin: 1.15em 0 0.5em; font-size: 1.4em; font-weight: 700; line-height: 1.25; }
    .rich-text-content h3 { margin: 1em 0 0.45em; font-size: 1.15em; font-weight: 700; }
    .rich-text-content h4,
    .rich-text-content h5,
    .rich-text-content h6 { margin: 0.9em 0 0.4em; font-weight: 700; }
    .rich-text-content ul,
    .rich-text-content ol { margin: 0.5em 0 0.75em 1.25em; padding-left: 1em; }
    .rich-text-content ul { list-style: disc; }
    .rich-text-content ol { list-style: decimal; }
    .rich-text-content li[data-list='bullet'] { list-style-type: disc; }
    .rich-text-content li[data-list='ordered'] { list-style-type: decimal; }
    .rich-text-content li { margin: 0.2em 0; }
    .rich-text-content a { color: #2563eb; text-decoration: underline; text-underline-offset: 2px; }
    .rich-text-content blockquote { margin: 0.8em 0; border-left: 3px solid #cbd5e1; padding-left: 1em; color: #475569; }
    .rich-text-content hr { margin: 1.25em 0; border: 0; border-top: 1px solid #cbd5e1; }
    .rich-text-content img { display: block; max-width: 100%; height: auto; margin: 1em 0; border-radius: 0.5rem; }
    .rich-text-content .ql-align-center img { margin-left: auto; margin-right: auto; }
    .rich-text-content .ql-align-right img { margin-left: auto; margin-right: 0; }
    .rich-text-content table { width: 100%; max-width: 100%; table-layout: fixed; margin: 1em 0; border-collapse: collapse; }
    .rich-text-content th,
    .rich-text-content td { box-sizing: border-box; overflow-wrap: anywhere; border: 1px solid #e2e8f0; padding: 1px 5px; vertical-align: top; }
    .rich-text-content th { background: #f8fafc; font-weight: 700; }
    .rich-text-content .ql-soft-break { display: block; }
    .rich-text-content pre { overflow-x: auto; border-radius: 0.5rem; background: #0f172a; padding: 0.9em; color: #f8fafc; }
    .rich-text-content .ql-align-center { text-align: center; }
    .rich-text-content .ql-align-right { text-align: right; }
    .rich-text-content .ql-align-justify { text-align: justify; }
`;

export default function RichTextContent({ value, className = '', style }) {
    const html = useMemo(() => formatRichText(value), [value]);

    if (!html) return null;

    return (
        <>
            <style>{richTextContentStyles}</style>
            <div
                className={`rich-text-content ${className}`.trim()}
                style={style}
                dangerouslySetInnerHTML={{ __html: html }}
            />
        </>
    );
}
