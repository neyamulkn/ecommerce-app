import { ChevronLeft, ChevronRight, Quote, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { resolveBrandColor } from '@/shared/brandColors';

import { extractYouTubeId, extractVimeoId } from '@backend/components/media/video/videoUtils';

import api from '@frontend/api/axios';

import TestimonialRatingSummary from './helpers/TestimonialRatingSummary';
import {
    clampNumber,
    resolveActiveDevice,
    resolveCountByDevice,
} from './helpers/useInlineStyle';
import Video from './Video';


const CAROUSEL_INTERVAL_MS = 4200;

const getOption = (settings, data, key, fallback) => settings?.[key] ?? data?.[key] ?? fallback;

const normalizeItems = (data) => {
    return (Array.isArray(data?.testimonials) ? data.testimonials : [])
        .filter((item) => String(item?.quote || '').trim() || String(item?.name || '').trim());
};

const hexToRgba = (hex, opacity) => {
    const normalized = String(resolveBrandColor(hex) || '').replace('#', '');
    if (!/^[\da-f]{6}$/i.test(normalized)) return `rgba(15, 23, 42, ${opacity})`;
    const value = Number.parseInt(normalized, 16);
    return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${opacity})`;
};

const shadowValue = (style, color) => {
    if (style === 'none') return 'none';
    if (style === 'strong') return `0 22px 55px -24px ${hexToRgba(color, 0.42)}`;
    return `0 14px 35px -22px ${hexToRgba(color, 0.3)}`;
};

function Stars({ rating, color, size }) {
    const value = clampNumber(rating, 0, 5, 5);

    return (
        <span className="inline-flex items-center gap-0.5" style={{ color }} aria-label={`${value} out of 5 stars`}>
            {Array.from({ length: 5 }, (_, index) => (
                <Star
                    key={`star-${index}`}
                    size={size}
                    className={index < value ? 'fill-current' : ''}
                    strokeWidth={1.5}
                />
            ))}
        </span>
    );
}

export default function Testimonial({ data = {}, settings = {}, deviceType }) {
    const manualTestimonials = useMemo(() => normalizeItems(data), [data]);
    const [savedTestimonials, setSavedTestimonials] = useState([]);
    const [savedLoading, setSavedLoading] = useState(false);
    const [savedError, setSavedError] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const activeDevice = resolveActiveDevice(deviceType);
    const sourceMode = data?.sourceMode === 'saved' ? 'saved' : 'manual';
    const savedFilter = ['all', 'featured', 'selected'].includes(data?.savedFilter)
        ? data.savedFilter
        : 'all';
    const savedLimit = clampNumber(data?.savedLimit, 1, 50, 12);
    const savedIds = Array.isArray(data?.savedTestimonialIds)
        ? data.savedTestimonialIds.map(Number).filter(Number.isInteger)
        : [];
    const savedIdsKey = savedIds.join(',');

    useEffect(() => {
        if (sourceMode !== 'saved') {
            setSavedTestimonials([]);
            setSavedError(false);
            setSavedLoading(false);
            return undefined;
        }

        if (savedFilter === 'selected' && savedIdsKey === '') {
            setSavedTestimonials([]);
            setSavedError(false);
            setSavedLoading(false);
            return undefined;
        }

        const controller = new AbortController();
        setSavedLoading(true);
        setSavedError(false);

        api.get('/testimonials', {
            params: {
                featured_only: savedFilter === 'featured' ? 1 : undefined,
                ids: savedFilter === 'selected' ? savedIdsKey.split(',').map(Number) : undefined,
                limit: savedLimit,
            },
            signal: controller.signal,
        }).then((response) => {
            const items = response.data?.data?.items || [];
            setSavedTestimonials(items.map((item) => ({
                quote: item.testimonial_text,
                name: item.name,
                role: [item.designation, item.company].filter(Boolean).join(' · '),
                avatar: item.photo,
                rating: item.rating,
            })));
        }).catch((error) => {
            if (error?.code === 'ERR_CANCELED') return;
            setSavedTestimonials([]);
            setSavedError(true);
        }).finally(() => {
            if (!controller.signal.aborted) setSavedLoading(false);
        });

        return () => controller.abort();
    }, [savedFilter, savedIdsKey, savedLimit, sourceMode]);

    const testimonials = sourceMode === 'saved' ? savedTestimonials : manualTestimonials;

    const displayMode = ['grid', 'list', 'carousel', 'marquee'].includes(settings?.displayMode)
        ? settings.displayMode
        : 'grid';
    const defaultColumns = clampNumber(getOption(settings, data, 'columns', 3), 1, 4, 3);
    const columns = displayMode === 'list'
        ? 1
        : resolveCountByDevice(settings?.columnsByDevice, activeDevice, defaultColumns, 1, 4);
    const cardsPerSlide = Math.min(columns, Math.max(1, testimonials.length));
    const maxStartIndex = Math.max(0, testimonials.length - cardsPerSlide);

    const cardGap = clampNumber(getOption(settings, data, 'cardGap', 20), 0, 80, 20);
    const cardPadding = clampNumber(getOption(settings, data, 'cardPadding', 24), 0, 64, 24);
    const cardRadius = clampNumber(getOption(settings, data, 'cardRadius', 22), 0, 64, 22);
    const avatarSize = clampNumber(getOption(settings, data, 'avatarSize', 44), 24, 96, 44);
    const quoteFontSize = clampNumber(getOption(settings, data, 'quoteFontSize', 15), 11, 32, 15);
    const nameFontSize = clampNumber(getOption(settings, data, 'nameFontSize', 14), 11, 28, 14);
    const roleFontSize = clampNumber(getOption(settings, data, 'roleFontSize', 12), 9, 22, 12);
    const headingSize = clampNumber(getOption(settings, data, 'headingSize', 40), 18, 80, 40);
    const descriptionSize = clampNumber(getOption(settings, data, 'descriptionSize', 16), 10, 32, 16);
    const ratingSize = clampNumber(getOption(settings, data, 'ratingSize', 16), 10, 28, 16);
    const contentWidth = clampNumber(getOption(settings, data, 'contentWidth', 1152), 320, 1800, 1152);
    const carouselSpeed = clampNumber(getOption(settings, data, 'carouselSpeed', 450), 150, 1500, 450);

    const colors = {
        eyebrow: getOption(settings, data, 'eyebrowColor', '#2563eb'),
        heading: getOption(settings, data, 'headingColor', '#0f172a'),
        description: getOption(settings, data, 'descriptionColor', '#64748b'),
        card: getOption(settings, data, 'cardBackground', '#ffffff'),
        border: getOption(settings, data, 'cardBorderColor', '#e2e8f0'),
        quote: getOption(settings, data, 'quoteColor', '#334155'),
        name: getOption(settings, data, 'nameColor', '#0f172a'),
        role: getOption(settings, data, 'roleColor', '#64748b'),
        rating: getOption(settings, data, 'ratingColor', '#f59e0b'),
        accent: getOption(settings, data, 'accentColor', '#2563eb'),
        avatarBg: getOption(settings, data, 'avatarBackground', '#2563eb'),
        avatarText: getOption(settings, data, 'avatarTextColor', '#ffffff'),
        shadow: getOption(settings, data, 'shadowColor', '#0f172a'),
    };

    const showAvatar = getOption(settings, data, 'showAvatar', true) !== false;
    const showRole = getOption(settings, data, 'showRole', true) !== false;
    const showRating = getOption(settings, data, 'showRating', true) !== false;
    const showQuoteIcon = getOption(settings, data, 'showQuoteIcon', true) !== false;
    const pauseOnHover = getOption(settings, data, 'pauseOnHover', true) !== false;
    const headingAlign = getOption(settings, data, 'headingAlign', 'left');
    const cardAlign = getOption(settings, data, 'cardAlign', 'left');
    const avatarShape = getOption(settings, data, 'avatarShape', 'round');

    useEffect(() => setActiveIndex(0), [testimonials.length, displayMode, cardsPerSlide]);

    useEffect(() => {
        if (displayMode !== 'carousel' || settings?.carouselAutoplay === false) return undefined;
        if (testimonials.length <= cardsPerSlide || (pauseOnHover && paused)) return undefined;

        const timer = window.setInterval(() => {
            setActiveIndex((current) => (current >= maxStartIndex ? 0 : current + 1));
        }, CAROUSEL_INTERVAL_MS);

        return () => window.clearInterval(timer);
    }, [cardsPerSlide, displayMode, maxStartIndex, pauseOnHover, paused, settings?.carouselAutoplay, testimonials.length]);

    const cardStyle = {
        background: colors.card,
        border: `${clampNumber(settings?.cardBorderWidth, 0, 8, 1)}px solid ${colors.border}`,
        borderRadius: `${cardRadius}px`,
        boxShadow: shadowValue(settings?.cardShadow || 'soft', colors.shadow),
        padding: `${cardPadding}px`,
        textAlign: cardAlign,
    };
    const carouselArrowStyle = {
        background: 'rgba(255, 255, 255, 0.82)',
        borderColor: colors.border,
        color: colors.name,
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
    };

    const renderCard = (item, index, repeated = false) => {
        const hasAvatar = Boolean(String(item?.avatar || '').trim());
        const hasVideo = !repeated && Boolean(String(item.videoUrl || '').trim());
        const initial = String(item?.name || 'Customer').trim().charAt(0).toUpperCase();

        return (
            <article
                key={`${repeated ? 'repeat-' : ''}${item?.name || 'testimonial'}-${index}`}
                className="relative flex h-full min-w-0 flex-col"
                style={cardStyle}
            >
                <div className="mb-4 flex items-center justify-between gap-3">
                    {showRating ? <Stars rating={item?.rating} color={colors.rating} size={ratingSize} /> : <span />}
                    {showQuoteIcon && !hasVideo ? <Quote size={28} style={{ color: colors.accent, opacity: 0.24 }} /> : null}
                </div>

                {item.title ? <h3 className="m-0 text-lg font-semibold leading-relaxed" style={{ color: colors.name }}>{item.title}</h3> : null}
                {item?.quote ? (
                    <blockquote
                        className="mx-0 mb-0 mt-4 flex-1 leading-relaxed"
                        style={{ color: colors.quote, fontSize: `${quoteFontSize}px` }}
                    >
                        {item.quote}
                    </blockquote>
                ) : null}


                <footer className="mt-10 flex items-center gap-3">
                    {showAvatar ? (
                        hasAvatar ? (
                            <img
                                src={item.avatar}
                                alt=""
                                loading="lazy"
                                className="shrink-0 object-cover"
                                style={{
                                    width: `${avatarSize}px`,
                                    height: `${avatarSize}px`,
                                    borderRadius: avatarShape === 'square' ? `${Math.min(avatarSize / 4, 14)}px` : '999px',
                                }}
                            />
                        ) : (
                            <span
                                className="grid shrink-0 place-items-center font-bold"
                                aria-hidden="true"
                                style={{
                                    width: `${avatarSize}px`,
                                    height: `${avatarSize}px`,
                                    borderRadius: avatarShape === 'square' ? `${Math.min(avatarSize / 4, 14)}px` : '999px',
                                    background: colors.avatarBg,
                                    color: colors.avatarText,
                                }}
                            >
                                {initial}
                            </span>
                        )
                    ) : null}

                    <div className="min-w-0 flex-1">
                        <p className="font-bold" style={{ color: colors.name, fontSize: `${nameFontSize}px` }}>{item?.name || 'Customer'}</p>
                        {showRole && item?.role ? <p style={{ color: colors.role, fontSize: `${roleFontSize}px` }}>{item.role}</p> : null}
                    </div>
                    {hasVideo ? <div className="w-10 shrink-0">
                        <Video data={{ url: item.videoUrl, sourceType: item.videoSource || (extractYouTubeId(item.videoUrl) ? 'youtube' : extractVimeoId(item.videoUrl) ? 'vimeo' : 'url'), displayMode: 'thumbnail', playbackMode: 'modal', controls: true, autoThumbnail: false }} settings={{ video: { aspectRatio: '1 / 1', playerAspectRatio: '16 / 9', playButtonSizeByDevice: { desktop: 40 }, playAnimation: 'blink', playButtonColor: '#f0f0f0', playIconColor: colors.accent, playRingColor: colors.accent } }} deviceType={deviceType} />
                    </div> : null}
                </footer>
            </article>
        );
    };

    const title = String(data?.title || '').trim();
    const eyebrow = String(data?.eyebrow || '').trim();
    const subtitle = String(data?.subtitle || '').trim();
    const summaryText = String(data?.reviewText || '').trim();
    const summaryRating = String(data?.rating || '').trim();
    const summaryLogo = String(data?.ratingLogo || '').trim();

    return (
        <section
            className="mx-auto w-full"
            style={{ maxWidth: `${contentWidth}px` }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
        >
            {(eyebrow || title || subtitle || summaryText || summaryRating || summaryLogo) ? (
                <header className="mb-8 flex flex-wrap items-end justify-between gap-5" style={{ textAlign: headingAlign }}>
                    <div className={headingAlign === 'center' ? 'mx-auto' : ''}>
                        {eyebrow ? <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: colors.eyebrow }}>{eyebrow}</p> : null}
                        {title ? <h2 className="mt-2 font-extrabold leading-tight" style={{ color: colors.heading, fontSize: `${headingSize}px` }}>{title}</h2> : null}
                        {subtitle ? <p className="mt-3 max-w-2xl leading-relaxed" style={{ color: colors.description, fontSize: `${descriptionSize}px` }}>{subtitle}</p> : null}
                    </div>

                    <TestimonialRatingSummary data={data} settings={settings} colors={colors} />
                </header>
            ) : null}

            {sourceMode === 'saved' && savedLoading ? (
                <div
                    className="h-48 animate-pulse rounded-2xl bg-slate-100"
                    aria-label="Loading testimonials"
                />
            ) : sourceMode === 'saved' && savedError ? (
                <p className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-700">
                    Reviews are temporarily unavailable.
                </p>
            ) : !testimonials.length ? (
                <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                    No testimonials are available yet.
                </p>
            ) : displayMode === 'carousel' ? (
                <div>
                    <div className="relative">
                        <div className="overflow-hidden">
                            <div
                                className="flex"
                                style={{
                                    gap: `${cardGap}px`,
                                    transform: `translateX(calc(-${(activeIndex * 100) / cardsPerSlide}% - ${(activeIndex * cardGap) / cardsPerSlide}px))`,
                                    transition: `transform ${carouselSpeed}ms ease`,
                                }}
                            >
                                {testimonials.map((item, index) => (
                                    <div
                                        key={`${item?.name || 'testimonial'}-${index}`}
                                        className="shrink-0"
                                        style={{ width: `calc((100% - ${(cardsPerSlide - 1) * cardGap}px) / ${cardsPerSlide})` }}
                                    >
                                        {renderCard(item, index)}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {settings?.carouselShowArrows !== false && testimonials.length > cardsPerSlide ? (
                            <>
                                <button type="button" aria-label="Previous testimonials" onClick={() => setActiveIndex((current) => (current <= 0 ? maxStartIndex : current - 1))} className="absolute top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border shadow-md transition hover:scale-105" style={{ ...carouselArrowStyle, left: '-20px' }}>
                                    <ChevronLeft size={19} />
                                </button>
                                <button type="button" aria-label="Next testimonials" onClick={() => setActiveIndex((current) => (current >= maxStartIndex ? 0 : current + 1))} className="absolute top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border shadow-md transition hover:scale-105" style={{ ...carouselArrowStyle, right: '-20px' }}>
                                    <ChevronRight size={19} />
                                </button>
                            </>
                        ) : null}
                    </div>

                    {settings?.carouselShowDots !== false && maxStartIndex > 0 ? (
                        <div className="mt-5 flex justify-center gap-1.5">
                            {Array.from({ length: maxStartIndex + 1 }, (_, index) => (
                                <button key={`testimonial-dot-${index}`} type="button" aria-label={`Show testimonial slide ${index + 1}`} onClick={() => setActiveIndex(index)} className="h-2 rounded-full transition-all" style={{ width: activeIndex === index ? '24px' : '8px', background: activeIndex === index ? colors.accent : colors.border }} />
                            ))}
                        </div>
                    ) : null}
                </div>
            ) : displayMode === 'marquee' ? (
                <div className="overflow-hidden" style={{ maskImage: 'linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent)' }}>
                    <style>{`@keyframes testimonial-marquee { from { transform: translateX(0); } to { transform: translateX(calc(-50% - ${cardGap / 2}px)); } }`}</style>
                    <div
                        className="flex w-max py-3"
                        style={{
                            gap: `${cardGap}px`,
                            animation: `testimonial-marquee ${clampNumber(settings?.marqueeDuration, 12, 120, 40)}s linear infinite`,
                            animationPlayState: pauseOnHover && paused ? 'paused' : 'running',
                        }}
                    >
                        {[...testimonials, ...testimonials].map((item, index) => (
                            <div key={`marquee-${index}`} style={{ width: `${clampNumber(settings?.marqueeCardWidth, 240, 560, 320)}px` }}>
                                {renderCard(item, index, index >= testimonials.length)}
                            </div>
                        ))}
                    </div>
                </div>
            ) : (
                <div
                    className="grid"
                    style={{
                        gap: `${cardGap}px`,
                        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                    }}
                >
                    {testimonials.map((item, index) => renderCard(item, index))}
                </div>
            )}
        </section>
    );
}
