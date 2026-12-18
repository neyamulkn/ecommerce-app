// Match meaningful content rather than truthiness: zero is valid, empty editor HTML is not.
export const hasContent = (value) => {
    if (value == null || value === false) return false;
    if (typeof value === 'number') return Number.isFinite(value);
    if (Array.isArray(value)) return value.some(hasContent);
    if (typeof value === 'object') return Object.values(value).some(hasContent);
    const text = String(value).trim();
    return /<(?:img|video|iframe|audio)\b/i.test(text)
        || Boolean(text.replace(/<[^>]*>/g, '').replace(/&(?:nbsp|#160|#xA0);/gi, ' ').trim());
};

export const hasMedia = (media = {}) => media.imageSource !== 'none' && hasContent(media.image);
