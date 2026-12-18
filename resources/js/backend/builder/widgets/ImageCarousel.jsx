import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

const getSafeImages = (items) => {
    if (!Array.isArray(items)) return [];
    return items
        .map((item) => ({
            ...item,
            src: String(item?.image || item?.url || '').trim(),
        }))
        .filter((item) => item.src);
};

const getValue = (settings, key, fallback) => settings?.[key] ?? fallback;

export default function ImageCarousel({ data = {}, settings = {} }) {
    const images = useMemo(() => getSafeImages(data?.images), [data?.images]);
    const [index, setIndex] = useState(0);
    const [isHover, setIsHover] = useState(false);

    const autoplay = getValue(settings, 'autoplay', true) !== false;
    const interval = Math.max(1000, Number(getValue(settings, 'interval', 3000)) || 3000);
    const transitionDuration = Math.max(100, Number(getValue(settings, 'transitionDuration', 450)) || 450);
    const showArrows = getValue(settings, 'showArrows', true) !== false;
    const showDots = getValue(settings, 'showDots', true) !== false;
    const loop = getValue(settings, 'loop', true) !== false;
    const pauseOnHover = Boolean(getValue(settings, 'pauseOnHover', false));
    const objectFit = getValue(settings, 'objectFit', 'cover');
    const height = Math.max(120, Number(getValue(settings, 'height', 420)) || 420);
    const radius = Math.max(0, Number(getValue(settings, 'radius', 10)) || 10);

    useEffect(() => {
        setIndex(0);
    }, [images.length]);

    useEffect(() => {
        if (!autoplay || images.length <= 1 || (pauseOnHover && isHover)) return undefined;

        const timer = setInterval(() => {
            setIndex((prev) => {
                const next = prev + 1;
                if (next >= images.length) {
                    return loop ? 0 : prev;
                }
                return next;
            });
        }, interval);

        return () => clearInterval(timer);
    }, [autoplay, interval, images.length, loop, pauseOnHover, isHover]);

    if (images.length === 0) {
        return (
            <div className="flex min-h-36 items-center justify-center rounded border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500">
                Add images (URL or Upload) to carousel
            </div>
        );
    }

    const current = images[index] || images[0];
    const canGoPrev = loop || index > 0;
    const canGoNext = loop || index < images.length - 1;

    return (
        <section
            className="relative overflow-hidden"
            style={{ borderRadius: `${radius}px` }}
            onMouseEnter={() => setIsHover(true)}
            onMouseLeave={() => setIsHover(false)}
        >
            <style>
                {`@keyframes carouselFadeIn { from { opacity: 0.25; } to { opacity: 1; } }`}
            </style>
            <img
                key={`${current.src}-${index}`}
                src={current.src}
                alt={current.alt || `Slide ${index + 1}`}
                className="w-full"
                style={{
                    height: `${height}px`,
                    objectFit,
                    animation: `carouselFadeIn ${transitionDuration}ms ease`,
                }}
            />

            {current.caption ? (
                <div className="absolute bottom-0 left-0 right-0 bg-black/45 px-4 py-2 text-sm text-white">{current.caption}</div>
            ) : null}

            {showArrows && images.length > 1 ? (
                <>
                    <button
                        type="button"
                        onClick={() => {
                            if (!canGoPrev) return;
                            setIndex((prev) => {
                                if (prev <= 0) return loop ? images.length - 1 : 0;
                                return prev - 1;
                            });
                        }}
                        disabled={!canGoPrev}
                        className={`absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1.5 text-gray-700 ${!canGoPrev ? 'cursor-not-allowed opacity-40' : ''}`}
                    >
                        <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            if (!canGoNext) return;
                            setIndex((prev) => {
                                const next = prev + 1;
                                if (next >= images.length) return loop ? 0 : prev;
                                return next;
                            });
                        }}
                        disabled={!canGoNext}
                        className={`absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1.5 text-gray-700 ${!canGoNext ? 'cursor-not-allowed opacity-40' : ''}`}
                    >
                        <ChevronRight className="h-5 w-5" />
                    </button>
                </>
            ) : null}

            {showDots && images.length > 1 ? (
                <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
                    {images.map((_, dotIndex) => (
                        <button
                            key={`dot-${dotIndex}`}
                            type="button"
                            onClick={() => setIndex(dotIndex)}
                            className={`h-2 rounded-full transition-all ${dotIndex === index ? 'w-6 bg-white' : 'w-2 bg-white/60'}`}
                        />
                    ))}
                </div>
            ) : null}
        </section>
    );
}
