import { Play, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { extractVimeoId, extractYouTubeId, normalizeVideoSource } from '@backend/components/media/video/videoUtils';

import { resolveActiveDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';

export default function Video({ data = {}, settings = {}, deviceType }) {
    const [inlinePlaying, setInlinePlaying] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const video = settings?.video || {};
    const sourceType = normalizeVideoSource(data?.sourceType, 'youtube');
    const url = String(data?.url || '').trim();
    const activeDevice = resolveActiveDevice(deviceType);
    // Frame shape: a fixed height (the video fills and crops) or a ratio. Custom ratio is two numbers, width : height.
    const fixedHeight = video.heightMode === 'fixed' ? resolveResponsiveNumber(video.heightByDevice, activeDevice, 400, 120, 1200) : 0;
    const customRatio = `${Math.max(1, Number(video.ratioWidth) || 16)} / ${Math.max(1, Number(video.ratioHeight) || 9)}`;
    const ratio = video.aspectRatio === 'custom' ? customRatio : String(video.aspectRatio || '16 / 9');
    const frame = fixedHeight ? { height: fixedHeight } : { aspectRatio: ratio };
    const fallbackWidth = Number(video?.width ?? data?.width) || 100;
    const videoWidth = resolveResponsiveNumber(video?.widthByDevice ?? data?.widthByDevice, activeDevice, fallbackWidth, 20, 100);
    const playButtonSize = resolveResponsiveNumber(video?.playButtonSizeByDevice, activeDevice, 72, 36, 120);
    const displayMode = data.displayMode === 'thumbnail' ? 'thumbnail' : 'player';
    const playbackMode = data.playbackMode === 'inline' ? 'inline' : 'modal';
    const borderRadius = Math.min(40, Math.max(0, Number(video.borderRadius ?? 12)));
    const thumbnailBorderWidth = Math.min(8, Math.max(0, Number(video.thumbnailBorderWidth ?? 0)));
    const overlayOpacity = Math.min(80, Math.max(0, Number(video.overlayOpacity ?? 35))) / 100;
    const animation = ['none', 'pulse', 'ripple', 'blink'].includes(video.playAnimation) ? video.playAnimation : 'ripple';

    useEffect(() => {
        setInlinePlaying(false);
        setModalOpen(false);
    }, [displayMode, sourceType, url]);

    useEffect(() => {
        if (!modalOpen) return undefined;
        const closeOnEscape = (event) => { if (event.key === 'Escape') setModalOpen(false); };
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [modalOpen]);

    if (!url && displayMode !== 'thumbnail') {
        return (
            <div className="flex min-h-28 items-center justify-center rounded border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500">
                Video source not set
            </div>
        );
    }

    const renderPlayer = (forceAutoplay = false, className = '') => {
        if (sourceType === 'youtube') {
            const id = extractYouTubeId(url);
            if (!id) return <p className="text-sm text-red-500">Invalid YouTube URL or ID.</p>;
            const params = new URLSearchParams({
                autoplay: forceAutoplay || data?.autoplay ? '1' : '0',
                mute: data?.muted ? '1' : '0',
                controls: data?.controls === false ? '0' : '1',
                loop: data?.loop ? '1' : '0',
                rel: '0',
                modestbranding: '1',
                playsinline: '1',
                ...(data?.loop ? { playlist: id } : {}),
            });
            return <iframe title={`video-${id}`} src={`https://www.youtube.com/embed/${id}?${params.toString()}`} className={`h-full w-full bg-black ${className}`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />;
        }

        if (sourceType === 'vimeo') {
            const id = extractVimeoId(url);
            if (!id) return <p className="text-sm text-red-500">Invalid Vimeo URL or ID.</p>;
            const params = new URLSearchParams({ autoplay: forceAutoplay || data?.autoplay ? '1' : '0', muted: data?.muted ? '1' : '0', loop: data?.loop ? '1' : '0' });
            return <iframe title={`video-${id}`} src={`https://player.vimeo.com/video/${id}?${params.toString()}`} className={`h-full w-full bg-black ${className}`} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />;
        }

        return <video src={url} className={`h-full w-full bg-black object-cover ${className}`} controls={data?.controls !== false} autoPlay={forceAutoplay || Boolean(data?.autoplay)} muted={Boolean(data?.muted)} loop={Boolean(data?.loop)} playsInline />;
    };

    if (displayMode === 'player') {
        return <div className="flex w-full justify-center"><div className="overflow-hidden" style={{ width: `${videoWidth}%`, maxWidth: '100%', ...frame, borderRadius }}>{renderPlayer(false)}</div></div>;
    }

    if (inlinePlaying && url) {
        return <div className="flex w-full justify-center"><div className="overflow-hidden" style={{ width: `${videoWidth}%`, maxWidth: '100%', ...frame, borderRadius }}>{renderPlayer(true)}</div></div>;
    }

    const customThumbnail = String(data.thumbnail || '').trim();
    const youtubeId = sourceType === 'youtube' ? extractYouTubeId(url) : '';
    const automaticThumbnail = data.autoThumbnail !== false && youtubeId
        ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
        : '';
    const thumbnail = customThumbnail || automaticThumbnail;
    const openVideo = (event) => {
        event.stopPropagation();
        if (!url) return;
        if (playbackMode === 'inline') setInlinePlaying(true);
        else setModalOpen(true);
    };
    const thumbnailView = (
        <button type="button" onClick={openVideo} disabled={!url} className="group relative block w-full cursor-pointer bg-transparent text-left disabled:cursor-default" style={{ ...frame, overflow: thumbnail ? 'hidden' : 'visible', borderRadius: thumbnail ? borderRadius : 0, border: thumbnail ? `${thumbnailBorderWidth}px solid ${video.thumbnailBorderColor || '#ffffff'}` : 'none' }} aria-label={url ? 'Play video' : 'Video source not set'} title={url ? 'Play video' : 'Add a video source'}>
            {thumbnail ? <img src={thumbnail} alt={data.thumbnailAlt || 'Video thumbnail'} className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.025]" /> : null}
            {thumbnail ? <span className="absolute inset-0" style={{ backgroundColor: video.overlayColor || '#000000', opacity: overlayOpacity }} /> : null}
            <span className="absolute inset-0 grid place-items-center">
                {animation === 'ripple' ? [0, 1, 2].map((ring) => <i key={ring} className="absolute rounded-full border" style={{ width: playButtonSize, height: playButtonSize, borderColor: video.playRingColor || '#60a5fa', animation: 'builderVideoRipple 2.4s ease-out infinite', animationDelay: `${ring * .55}s` }} />) : null}
                {animation === 'blink' ? <i aria-hidden="true" className="builder-video-blink-ring absolute rounded-full" style={{ width: playButtonSize, height: playButtonSize, backgroundColor: video.playRingColor || '#2563eb' }} /> : null}
                <span className={`relative z-10 grid place-items-center rounded-full ${animation === 'blink' ? 'border border-gray-200' : 'shadow-xl'} transition-transform duration-200 group-hover:scale-105${animation === 'pulse' ? ' animate-pulse' : ''}`} style={{ width: playButtonSize, height: playButtonSize, backgroundColor: video.playButtonColor || '#2563eb', color: video.playIconColor || '#ffffff' }}>
                    <Play style={{ width: playButtonSize * .34, height: playButtonSize * .34 }} fill="currentColor" aria-hidden="true" />
                </span>
            </span>
        </button>
    );

    return <>
        <style>{`@keyframes builderVideoRipple { 0% { transform: scale(.85); opacity: .85; } 75%, 100% { transform: scale(2.45); opacity: 0; } }
            @keyframes builderVideoBlink { 0%, 100% { transform: scale(1); opacity: .6; } 50% { transform: scale(1.4); opacity: .1; } }
            .builder-video-blink-ring { animation: builderVideoBlink 1.5s ease-in-out infinite; }
            @media (prefers-reduced-motion: reduce) { .builder-video-blink-ring { animation: none; opacity: .15; } }
        `}</style>
        <div className="flex w-full justify-center"><div style={{ width: `${videoWidth}%`, maxWidth: '100%' }}>{thumbnailView}</div></div>
        {modalOpen && url && typeof document !== 'undefined' ? createPortal(
            <div className="fixed inset-0 z-[99999] grid place-items-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Video player" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }}>
                <div className="relative w-full max-w-5xl overflow-hidden bg-black shadow-2xl" style={{ aspectRatio: video.playerAspectRatio || ratio, maxHeight: '85vh', borderRadius }}>
                    {renderPlayer(true)}
                    <button type="button" onClick={() => setModalOpen(false)} className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-black/65 text-white transition hover:bg-black" aria-label="Close video"><X size={21} /></button>
                </div>
            </div>,
            document.body,
        ) : null}
    </>;
}
