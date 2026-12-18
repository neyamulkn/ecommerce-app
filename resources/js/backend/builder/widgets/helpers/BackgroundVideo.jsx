import { useEffect, useRef } from 'react';

import { extractVimeoId, extractYouTubeId } from '@backend/components/media/video/videoUtils';

/** Background-only player shared by Banner and the Advanced background renderer. */
export default function BackgroundVideo({
    url,
    source,
    poster,
    autoplay = true,
    loop = true,
    muted = true,
    playbackRate = 1,
    className = '',
}) {
    const videoRef = useRef(null);
    const youtubeId = source === 'youtube' || !source ? extractYouTubeId(url) : '';
    const vimeoId = source === 'vimeo' || (!source && !youtubeId) ? extractVimeoId(url) : '';

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        const rate = Number(playbackRate);
        if (Number.isFinite(rate) && rate > 0) video.playbackRate = rate;
        if (autoplay) video.play().catch(() => {});
        else video.pause();
    }, [url, playbackRate, autoplay]);

    if (!url) return null;
    let embedUrl = '';
    if (youtubeId) {
        const params = new URLSearchParams({
            autoplay: autoplay ? '1' : '0',
            mute: muted ? '1' : '0',
            loop: loop ? '1' : '0',
            controls: '0',
            playsinline: '1',
            rel: '0',
        });
        if (loop) params.set('playlist', youtubeId);
        embedUrl = `https://www.youtube.com/embed/${youtubeId}?${params}`;
    } else if (vimeoId) {
        const params = new URLSearchParams({
            autoplay: autoplay ? '1' : '0',
            muted: muted ? '1' : '0',
            loop: loop ? '1' : '0',
            controls: '0',
            title: '0',
            byline: '0',
            portrait: '0',
        });
        embedUrl = `https://player.vimeo.com/video/${vimeoId}?${params}`;
    } else if (source === 'youtube' || source === 'vimeo') {
        return null;
    }

    return (
        <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
            style={{
                containerType: 'size',
                backgroundImage: poster ? `url(${poster})` : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
            }}
        >
            {embedUrl ? (
                <iframe
                    key={embedUrl}
                    title="Background video"
                    src={embedUrl}
                    tabIndex={-1}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-0"
                    style={{ width: 'max(100cqw, 177.778cqh)', height: 'max(100cqh, 56.25cqw)' }}
                    allow="autoplay; encrypted-media; picture-in-picture"
                />
            ) : (
                <video
                    key={url}
                    ref={videoRef}
                    src={url}
                    poster={poster || undefined}
                    className="h-full w-full object-cover"
                    autoPlay={autoplay}
                    loop={loop}
                    muted={muted}
                    playsInline
                    preload="metadata"
                />
            )}
        </div>
    );
}
