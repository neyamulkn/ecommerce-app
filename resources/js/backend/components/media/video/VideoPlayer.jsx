const extractYouTubeId = (value) => {
    const input = String(value || "").trim();
    if (/^[\w-]{11}$/.test(input)) return input;

    return input.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/))([\w-]{11})/i)?.[1] || "";
};

const extractVimeoId = (value) => {
    const input = String(value || "").trim();
    if (/^\d+$/.test(input)) return input;

    return input.match(/vimeo\.com\/(?:video\/)?(\d+)/i)?.[1] || "";
};

export default function VideoPlayer({
    source = "url",
    url = "",
    title = "Video",
    className = "",
    fallback = null,
    controls = true,
    autoPlay = false,
    muted = false,
    loop = false,
}) {
    const videoUrl = String(url || "").trim();
    if (!videoUrl) return fallback;

    if (source === "youtube") {
        const videoId = extractYouTubeId(videoUrl);
        if (!videoId) return fallback;

        return <iframe title={title} src={`https://www.youtube-nocookie.com/embed/${videoId}`} className={className} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />;
    }

    if (source === "vimeo") {
        const videoId = extractVimeoId(videoUrl);
        if (!videoId) return fallback;

        return <iframe title={title} src={`https://player.vimeo.com/video/${videoId}`} className={className} loading="lazy" allow="autoplay; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />;
    }

    return <video src={videoUrl} title={title} className={className} controls={controls} autoPlay={autoPlay} muted={muted} loop={loop} playsInline preload="metadata">Your browser does not support this video.</video>;
}
