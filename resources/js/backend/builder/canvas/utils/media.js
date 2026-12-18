export const extractYouTubeId = (urlOrId) => {
    if (!urlOrId) return null;

    const maybeId = String(urlOrId).trim();
    if (/^[\w-]{11}$/.test(maybeId)) return maybeId;

    const match = maybeId.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/))([\w-]{11})/i);
    return match ? match[1] : null;
};
