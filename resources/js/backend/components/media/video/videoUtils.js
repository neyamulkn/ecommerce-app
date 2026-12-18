export const VIDEO_SOURCE_OPTIONS = [
    { value: "local", label: "Local Upload" },
    { value: "youtube", label: "YouTube" },
    { value: "vimeo", label: "Vimeo" },
    { value: "url", label: "Direct URL" },
];

export const normalizeVideoSource = (source, fallback = "youtube") => {
    const value = String(source || "").trim();
    return VIDEO_SOURCE_OPTIONS.some((option) => option.value === value) ? value : fallback;
};

export const extractYouTubeId = (value) => {
    const input = String(value || "").trim();
    if (!input) return "";
    if (/^[\w-]{11}$/.test(input)) return input;

    const match = input.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/))([\w-]{11})/i);
    return match?.[1] || "";
};

export const isDirectVideoUrl = (value) => /\.(mp4|webm|ogg)(\?.*)?$/i.test(String(value || "").trim());

export const extractVimeoId = (value) => {
    const input = String(value || "").trim();
    if (!input) return "";
    if (/^\d+$/.test(input)) return input;

    const match = input.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
    return match?.[1] || "";
};

