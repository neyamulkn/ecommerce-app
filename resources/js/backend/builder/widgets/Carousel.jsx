import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';

import { resolveBuilderLink } from '@/shared/builderLink';

import DynamicIcon from '@backend/helpers/DynamicIcon';

import { resolveActiveDevice, resolveCountByDevice } from './helpers/useInlineStyle';

const clamp = (value, fallback, min, max) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

const getItems = (items) => (Array.isArray(items) ? items.filter(Boolean) : []);

const resolveCarouselLink = (item) => {
    const value = String(item?.linkValue || '').trim();
    if (!value) return '#';

    if (/^(#|\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(value)) {
        return resolveBuilderLink({ type: 'other', value });
    }

    // Preserve older saved carousel items while the editor now exposes one link field.
    return resolveBuilderLink({ type: item?.linkType || 'external', value });
};

function CarouselItem({ item, carousel, duplicate = false }) {
    const mediaType = ['icon', 'image', 'image-icon'].includes(item?.mediaType)
        ? item.mediaType
        : 'image';
    const image = String(item?.image || '').trim();
    const icon = String(item?.icon || 'Sparkles').trim();
    const title = String(item?.title || '').trim();
    const eyebrow = String(item?.eyebrow || '').trim();
    const description = String(item?.description || '').trim();
    const href = resolveCarouselLink(item);
    const hasLink = Boolean(String(item?.linkValue || '').trim());
    const clickableArea = carousel.clickableArea === 'title' ? 'title' : 'box';
    const hasImage = ['image', 'image-icon'].includes(mediaType) && Boolean(image);
    const hasIcon = ['icon', 'image-icon'].includes(mediaType) && Boolean(icon);
    const iconPosition = ['left', 'right'].includes(carousel.iconPosition)
        ? carousel.iconPosition
        : 'top';
    const Component = hasLink && !duplicate && clickableArea === 'box' ? 'a' : 'div';
    const linkProps = hasLink && !duplicate
        ? {
            href,
            target: item?.openInNewTab ? '_blank' : undefined,
            rel: item?.openInNewTab ? 'noopener noreferrer' : undefined,
        }
        : {};

    const iconElement = hasIcon ? (
        <span
            className={`${iconPosition === 'top' ? 'mb-3' : ''} flex shrink-0 items-center justify-center`}
            style={{
                width: `${clamp(carousel.iconBoxSize, 44, 20, 160)}px`,
                height: `${clamp(carousel.iconBoxSize, 44, 20, 160)}px`,
                borderRadius: `${clamp(carousel.iconBoxRadius, 14, 0, 80)}px`,
                color: carousel.iconColor || '#2563eb',
                background: carousel.iconBackground || '#eff6ff',
            }}
        >
            <DynamicIcon name={icon} size={clamp(carousel.iconSize, 21, 10, 80)} />
        </span>
    ) : null;

    const titleElement = title ? (
        clickableArea === 'title' && hasLink && !duplicate ? (
            <a {...linkProps} className="inline-flex items-center gap-1.5 no-underline" style={{ color: 'inherit' }}>
                <strong style={{ fontSize: `${clamp(carousel.titleSize, 17, 10, 64)}px`, lineHeight: 1.3 }}>{title}</strong>
                {carousel.showLinkArrow !== false ? <ArrowUpRight className="h-4 w-4 shrink-0" /> : null}
            </a>
        ) : (
            <strong style={{ fontSize: `${clamp(carousel.titleSize, 17, 10, 64)}px`, lineHeight: 1.3 }}>{title}</strong>
        )
    ) : null;

    const textElement = (
        <span className="min-w-0">
            {eyebrow ? (
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wider opacity-75">{eyebrow}</span>
            ) : null}
            {titleElement}
            {description ? (
                <span className="mt-1.5 block opacity-80" style={{ fontSize: `${clamp(carousel.descriptionSize, 14, 9, 40)}px`, lineHeight: 1.55 }}>
                    {description}
                </span>
            ) : null}
        </span>
    );

    return (
        <Component
            {...(clickableArea === 'box' ? linkProps : {})}
            className="group relative block shrink-0 overflow-hidden no-underline"
            style={{
                color: carousel.textColor || '#0f172a',
                background: carousel.itemBackground || '#ffffff',
                border: `${clamp(carousel.borderWidth, 1, 0, 10)}px solid ${carousel.borderColor || '#e2e8f0'}`,
                borderRadius: `${clamp(carousel.itemRadius, 18, 0, 80)}px`,
                minHeight: `${clamp(carousel.itemHeight, 180, 44, 800)}px`,
            }}
            aria-hidden={duplicate || undefined}
            tabIndex={duplicate ? -1 : undefined}
        >
            {hasImage ? (
                <img
                    src={image}
                    alt={item?.alt || title || 'Carousel item'}
                    className="absolute inset-0 h-full w-full transition-transform duration-500 group-hover:scale-[1.03]"
                    style={{ objectFit: carousel.imageFit || 'cover' }}
                />
            ) : null}

            {hasImage ? (
                <span
                    className="absolute inset-0"
                    style={{
                        background: `linear-gradient(180deg, transparent 20%, rgba(2, 6, 23, ${clamp(carousel.overlayOpacity, 65, 0, 100) / 100}) 100%)`,
                    }}
                />
            ) : null}

            <span
                className={`relative z-10 flex h-full ${hasImage ? 'justify-end' : 'justify-center'} p-5`}
                style={{
                    minHeight: `${clamp(carousel.itemHeight, 180, 44, 800)}px`,
                    flexDirection: 'column',
                    alignItems: carousel.contentAlign === 'center' ? 'center' : carousel.contentAlign === 'right' ? 'flex-end' : 'flex-start',
                    textAlign: carousel.contentAlign || 'left',
                    color: hasImage ? (carousel.overlayTextColor || '#ffffff') : (carousel.textColor || '#0f172a'),
                }}
            >
                {iconPosition === 'top' ? (
                    <>{iconElement}{textElement}</>
                ) : (
                    <span
                        className="flex w-full items-center"
                        style={{
                            flexDirection: iconPosition === 'right' ? 'row-reverse' : 'row',
                            gap: `${clamp(carousel.iconContentGap, 14, 0, 80)}px`,
                        }}
                    >
                        {iconElement}{textElement}
                    </span>
                )}
                {hasLink && clickableArea === 'box' && carousel.showLinkArrow !== false ? (
                    <ArrowUpRight className="absolute bottom-4 right-4 h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                ) : null}
            </span>
        </Component>
    );
}

export default function Carousel({ data = {}, settings = {}, deviceType }) {
    const items = useMemo(() => getItems(data?.items), [data?.items]);
    const carousel = settings?.carousel || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const visibleItems = resolveCountByDevice(carousel.itemsVisibleByDevice, activeDevice, 4, 1, 8);
    const movement = carousel.movement === 'marquee' ? 'marquee' : 'slide';
    const gap = clamp(carousel.gap, 20, 0, 100);
    const autoplay = carousel.autoplay !== false;
    const pauseOnHover = carousel.pauseOnHover !== false;
    const loop = carousel.loop !== false;
    const interval = clamp(carousel.interval, 3500, 1000, 30000);
    const transitionDuration = clamp(carousel.transitionDuration, 500, 100, 3000);
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const animationId = useId().replace(/:/g, '');
    const maximumIndex = Math.max(0, items.length - visibleItems);

    useEffect(() => {
        setIndex((current) => Math.min(current, maximumIndex));
    }, [maximumIndex]);

    useEffect(() => {
        if (movement !== 'slide' || !autoplay || paused || maximumIndex === 0) return undefined;

        const timer = window.setInterval(() => {
            setIndex((current) => {
                if (current >= maximumIndex) return loop ? 0 : current;
                return current + 1;
            });
        }, interval);

        return () => window.clearInterval(timer);
    }, [autoplay, interval, loop, maximumIndex, movement, paused]);

    if (items.length === 0) {
        return (
            <div className="flex min-h-28 items-center justify-center rounded border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500">
                Add carousel items
            </div>
        );
    }

    const itemWidth = `calc((100% - ${(visibleItems - 1) * gap}px) / ${visibleItems})`;
    const direction = carousel.direction === 'right' ? 'reverse' : 'normal';

    return (
        <section
            className="relative overflow-hidden"
            onMouseEnter={pauseOnHover ? () => setPaused(true) : undefined}
            onMouseLeave={pauseOnHover ? () => setPaused(false) : undefined}
            aria-label={data?.ariaLabel || 'Content carousel'}
        >
            {movement === 'marquee' ? (
                <>
                    <style>{`
                        @keyframes carouselMarquee${animationId} {
                            from { transform: translateX(0); }
                            to { transform: translateX(-50%); }
                        }
                    `}</style>
                    <div
                        className="flex w-max"
                        style={{
                            animation: `carouselMarquee${animationId} ${clamp(carousel.marqueeDuration, 28, 5, 180)}s linear infinite`,
                            animationDirection: direction,
                            animationPlayState: paused ? 'paused' : 'running',
                        }}
                    >
                        {[false, true].map((duplicate) => (
                            <div key={duplicate ? 'duplicate' : 'original'} className="flex" style={{ gap: `${gap}px`, paddingRight: `${gap}px` }}>
                                {items.map((item, itemIndex) => (
                                    <div
                                        key={`${duplicate ? 'duplicate' : 'original'}-${item?.id || itemIndex}`}
                                        className="shrink-0"
                                        style={{ width: `${clamp(carousel.marqueeItemWidth, 240, 80, 800)}px` }}
                                    >
                                        <CarouselItem item={item} carousel={carousel} duplicate={duplicate} />
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </>
            ) : (
                <>
                    <div
                        className="flex"
                        style={{
                            gap: `${gap}px`,
                            transform: `translateX(calc(${index} * -1 * (${itemWidth} + ${gap}px)))`,
                            transition: `transform ${transitionDuration}ms ease`,
                        }}
                    >
                        {items.map((item, itemIndex) => (
                            <div key={item?.id || itemIndex} className="shrink-0" style={{ width: itemWidth }}>
                                <CarouselItem item={item} carousel={carousel} />
                            </div>
                        ))}
                    </div>

                    {carousel.showArrows !== false && maximumIndex > 0 ? (
                        <>
                            <button
                                type="button"
                                title="Previous items"
                                aria-label="Previous items"
                                onClick={() => setIndex((current) => (current <= 0 ? (loop ? maximumIndex : 0) : current - 1))}
                                className="absolute left-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white/90 p-2 text-slate-700 shadow"
                            >
                                <ChevronLeft className="h-5 w-5" />
                            </button>
                            <button
                                type="button"
                                title="Next items"
                                aria-label="Next items"
                                onClick={() => setIndex((current) => (current >= maximumIndex ? (loop ? 0 : maximumIndex) : current + 1))}
                                className="absolute right-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-white/90 p-2 text-slate-700 shadow"
                            >
                                <ChevronRight className="h-5 w-5" />
                            </button>
                        </>
                    ) : null}

                    {carousel.showDots === true && maximumIndex > 0 ? (
                        <div className="mt-4 flex justify-center gap-1.5">
                            {Array.from({ length: maximumIndex + 1 }, (_, dotIndex) => (
                                <button
                                    key={`carousel-dot-${dotIndex}`}
                                    type="button"
                                    title={`Go to carousel position ${dotIndex + 1}`}
                                    aria-label={`Go to carousel position ${dotIndex + 1}`}
                                    onClick={() => setIndex(dotIndex)}
                                    className="h-2 rounded-full transition-all"
                                    style={{
                                        width: dotIndex === index ? '24px' : '8px',
                                        background: dotIndex === index ? (carousel.accentColor || '#2563eb') : '#cbd5e1',
                                    }}
                                />
                            ))}
                        </div>
                    ) : null}
                </>
            )}
        </section>
    );
}
