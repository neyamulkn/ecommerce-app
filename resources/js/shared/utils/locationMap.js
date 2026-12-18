export const isValidGoogleMapsEmbedUrl = (value) => {
    try {
        const url = new URL(String(value || '').trim());
        const hostname = url.hostname.toLowerCase();
        return ['http:', 'https:'].includes(url.protocol)
            && (hostname === 'google.com' || hostname.endsWith('.google.com'))
            && url.pathname.startsWith('/maps/embed');
    } catch {
        return false;
    }
};

/** Used by both admin previews and public maps; arbitrary URLs are never framed. */
export const buildLocationMapUrl = ({ source = 'address', embedUrl, query, zoom }) => {
    if (source === 'embed') return isValidGoogleMapsEmbedUrl(embedUrl) ? String(embedUrl).trim() : '';
    const search = String(query || '').trim();
    if (!search) return '';
    const number = Number(zoom ?? 13);
    const mapZoom = Number.isFinite(number) ? Math.min(22, Math.max(1, number)) : 13;
    return `https://www.google.com/maps?q=${encodeURIComponent(search)}&z=${mapZoom}&output=embed`;
};
