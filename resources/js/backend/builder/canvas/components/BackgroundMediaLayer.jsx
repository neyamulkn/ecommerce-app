import { memo } from 'react';

import BackgroundMotionLayer from '../../widgets/helpers/BackgroundMotionLayer';
import { extractYouTubeId } from '../utils/media';

const BackgroundMediaLayer = memo(function BackgroundMediaLayer({ background }) {
    const bg = background || {};
    if (!bg.type || bg.type === 'none') return null;

    if (bg.type !== 'video' || !bg.video) {
        return (
            <>
                <BackgroundMotionLayer background={bg} />
                {bg.overlayColor && (
                    <div
                        className="pointer-events-none absolute inset-0 z-0"
                        style={{ backgroundColor: bg.overlayColor, opacity: bg.overlayOpacity || 0 }}
                    />
                )}
            </>
        );
    }

    const ytId = extractYouTubeId(bg.video) || extractYouTubeId(bg.youtube);
    const showOverlay = !!bg.overlayColor;

    return (
        <>
            <BackgroundMotionLayer background={bg} />
            {ytId ? (
                <iframe
                    src={`https://www.youtube.com/embed/${ytId}?autoplay=${bg.autoplay ? 1 : 0}&mute=${bg.muted ? 1 : 0}&controls=0&rel=0&modestbranding=1&playsinline=1&loop=${bg.loop ? 1 : 0}&playlist=${bg.loop ? ytId : ''}`}
                    title={`bg-yt-${ytId}`}
                    className="pointer-events-none absolute inset-0 h-full w-full z-0"
                    frameBorder="0"
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                />
            ) : (
                <video
                    src={bg.video}
                    poster={bg.poster}
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover z-0"
                    autoPlay={!!bg.autoplay}
                    loop={!!bg.loop}
                    muted={!!bg.muted}
                    playsInline
                />
            )}

            {showOverlay && (
                <div
                    className="pointer-events-none absolute inset-0 z-0"
                    style={{ backgroundColor: bg.overlayColor, opacity: bg.overlayOpacity || 0 }}
                />
            )}
        </>
    );
});

export default BackgroundMediaLayer;
