import DOMPurify from 'dompurify';

export const EMPTY_HTML = '<p><br></p>';

DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
    if (data.attrName === 'style' && /(?:url\s*\(|expression\s*\(|@import|behavior\s*:|-moz-binding)/i.test(data.attrValue)) {
        data.keepAttr = false;
    }
    if (node.nodeName === 'IFRAME' && data.attrName === 'src') {
        try {
            const url = new URL(data.attrValue);
            data.keepAttr = url.protocol === 'https:' && ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'].includes(url.hostname);
        } catch {
            data.keepAttr = false;
        }
    }
    if (data.attrName === 'target' && data.attrValue === '_blank') {
        node.setAttribute('rel', 'noopener noreferrer');
    }
});

export const normalizeQuillLists = (value) => String(value || '').replace(
    /<ol([^>]*)>([\s\S]*?)<\/ol>/gi,
    (listHtml, attributes, itemsHtml) => {
        const types = Array.from(
            itemsHtml.matchAll(/<li\b[^>]*\bdata-list=['\x22]([^'\x22]+)['\x22]/gi),
            (match) => match[1].toLowerCase(),
        );
        return types.length && types.every((type) => type === 'bullet')
            ? '<ul' + attributes + '>' + itemsHtml + '</ul>'
            : listHtml;
    },
);

export const sanitizeHtml = (value) => {
    const source = String(value || '');

    const sanitized = DOMPurify.sanitize(source, {
        USE_PROFILES: { html: true },
        ADD_TAGS: ['iframe'],
        ADD_ATTR: ['allowfullscreen', 'frameborder'],
        FORBID_TAGS: ['form', 'input', 'button', 'textarea', 'select', 'option', 'style', 'object', 'embed'],
        FORBID_ATTR: ['srcdoc'],
    });

    return normalizeQuillLists(sanitized);
};

export const normalizeHtml = (value) => {
    const html = String(value || '').trim();
    return html === EMPTY_HTML ? '' : html;
};
