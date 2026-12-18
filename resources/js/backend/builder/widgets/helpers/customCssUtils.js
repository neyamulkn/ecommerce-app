const SAFE_IDENTIFIER_PATTERN = /[^a-zA-Z0-9_-]+/g;
const BLOCKED_CSS_PATTERN = /@import\b|expression\s*\(|(?:java|vb)script\s*:|-moz-binding\s*:|behavior\s*:/gi;
const BLOCKED_MARKUP_PATTERN = /<\/?(?:script|style|iframe|object|embed|link|meta)\b[^>]*>/gi;

export const getCustomCssScopeClass = (scopeId) => {
    const safeId = String(scopeId || 'element')
        .replace(SAFE_IDENTIFIER_PATTERN, '-')
        .replace(/^-+|-+$/g, '');

    return `customCSS-${safeId || 'element'}`;
};

/**
 * Entrance animation chosen in the builder. Themes that reveal `.wow` elements when they scroll into view
 * (animate.css class names) play it once; other themes ignore the extra classes.
 */
const getEntranceAnimation = (settings = {}) => {
    const animation = settings.animation || {};
    const type = /^[A-Za-z]+$/.test(String(animation.type || '')) ? animation.type : '';

    if (!type) return { className: '', data: {} };

    return {
        className: `wow animate ${type}`,
        data: {
            'data-wow-delay': `${Math.max(0, Number(animation.delay ?? 200))}ms`,
            'data-wow-duration': `${Math.max(100, Number(animation.duration ?? 1500))}ms`,
        },
    };
};

export const getCustomCssAttributes = (scopeId, settings = {}) => ({
    id: String(settings.cssId || '').trim() || undefined,
    className: [
        getCustomCssScopeClass(scopeId),
        String(settings.customClass || '').trim(),
        getEntranceAnimation(settings).className,
    ].filter(Boolean).join(' '),
    data: getEntranceAnimation(settings).data,
});

export const sanitizeCustomCss = (css = '') => String(css)
    .replace(BLOCKED_MARKUP_PATTERN, '')
    .replace(BLOCKED_CSS_PATTERN, '')
    .replace(/url\s*\(\s*(['"]?)\s*(?:java|vb)script:[\s\S]*?\1\s*\)/gi, 'none');

const findMatchingBrace = (css, openingIndex) => {
    let depth = 0;
    let quote = null;
    let escaped = false;

    for (let index = openingIndex; index < css.length; index += 1) {
        const character = css[index];

        if (escaped) {
            escaped = false;
            continue;
        }

        if (character === '\\') {
            escaped = true;
            continue;
        }

        if (quote) {
            if (character === quote) quote = null;
            continue;
        }

        if (character === '"' || character === "'") {
            quote = character;
            continue;
        }

        if (character === '{') depth += 1;
        if (character === '}') {
            depth -= 1;
            if (depth === 0) return index;
        }
    }

    return -1;
};

const splitSelectors = (selectorList) => {
    const selectors = [];
    let current = '';
    let depth = 0;
    let quote = null;

    for (const character of selectorList) {
        if (quote) {
            current += character;
            if (character === quote) quote = null;
            continue;
        }

        if (character === '"' || character === "'") {
            quote = character;
            current += character;
            continue;
        }

        if (character === '(' || character === '[') depth += 1;
        if (character === ')' || character === ']') depth = Math.max(0, depth - 1);

        if (character === ',' && depth === 0) {
            if (current.trim()) selectors.push(current.trim());
            current = '';
        } else {
            current += character;
        }
    }

    if (current.trim()) selectors.push(current.trim());
    return selectors;
};

const scopeSelector = (selector, scopeSelectorValue) => {
    if (selector.includes('&')) {
        return selector.replace(/&/g, scopeSelectorValue);
    }

    if (/^(?:html|body|:root)\b/.test(selector)) {
        return selector.replace(/^(?:html|body|:root)\b/, scopeSelectorValue);
    }

    return `${scopeSelectorValue} ${selector}`;
};

const scopeCssBlocks = (css, scopeSelectorValue) => {
    let output = '';
    let declarations = '';
    let cursor = 0;

    while (cursor < css.length) {
        const openingIndex = css.indexOf('{', cursor);

        if (openingIndex === -1) {
            declarations += css.slice(cursor);
            break;
        }

        const headerStart = Math.max(
            css.lastIndexOf('}', openingIndex - 1),
            css.lastIndexOf(';', openingIndex - 1)
        ) + 1;
        declarations += css.slice(cursor, headerStart);

        const header = css.slice(headerStart, openingIndex).trim();
        const closingIndex = findMatchingBrace(css, openingIndex);
        if (closingIndex === -1) {
            declarations += css.slice(headerStart);
            break;
        }

        const body = css.slice(openingIndex + 1, closingIndex);

        if (header.startsWith('@')) {
            if (/^@(media|supports|container|layer)\b/i.test(header)) {
                output += `${header}{${scopeCssBlocks(body, scopeSelectorValue)}}`;
            } else if (/^@(?:-\w+-)?keyframes\b/i.test(header)) {
                output += `${header}{${body}}`;
            }
        } else if (header) {
            const scopedSelectors = splitSelectors(header)
                .map((selector) => scopeSelector(selector, scopeSelectorValue))
                .join(', ');
            output += `${scopedSelectors}{${body}}`;
        }

        cursor = closingIndex + 1;
    }

    const trimmedDeclarations = declarations.trim();
    if (trimmedDeclarations) {
        output = `${scopeSelectorValue}{${trimmedDeclarations}}${output}`;
    }

    return output;
};

export const buildScopedCustomCss = (css, scopeId) => {
    const sanitized = sanitizeCustomCss(css).trim();
    if (!sanitized) return '';

    return scopeCssBlocks(sanitized, `.${getCustomCssScopeClass(scopeId)}`);
};
