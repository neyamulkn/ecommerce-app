import './helpers/CardsMarquee.css';

import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

import { responsiveImageProps } from '@/shared/responsiveImage';

import CardsCategoryFilter from './helpers/CardsCategoryFilter';
import { resolveActiveDevice, resolveCountByDevice, resolveResponsiveNumber, resolveResponsiveValue } from './helpers/useInlineStyle';

const LazyRichTextContent = lazy(() => import('@backend/components/text-editor/RichTextContent'));
const LazyDynamicIcon = lazy(() => import('@backend/helpers/DynamicIcon'));

function getCardBaseStyle({ entrance, duration, delay, visible, reducedMotion }) {
    if (reducedMotion) {
        return {
            opacity: 1,
            transform: 'none',
            transition: 'none',
        };
    }

    const hidden = {
        fade: { opacity: 0, transform: 'none' },
        fadeUp: { opacity: 0, transform: 'translateY(20px)' },
        fadeDown: { opacity: 0, transform: 'translateY(-20px)' },
        slideLeft: { opacity: 0, transform: 'translateX(22px)' },
        slideRight: { opacity: 0, transform: 'translateX(-22px)' },
        zoomIn: { opacity: 0, transform: 'scale(0.94)' },
    };

    const from = hidden[entrance] || hidden.fadeUp;

    return {
        opacity: visible ? 1 : from.opacity,
        transform: visible ? 'none' : from.transform,
        transitionProperty: 'opacity, transform, box-shadow, filter',
        transitionDuration: `${duration}ms`,
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        transitionDelay: `${delay}ms`,
        willChange: 'transform, opacity',
    };
}

function getHoverEffectStyle(hoverEffect, isHovered, reducedMotion) {
    if (!isHovered || reducedMotion) return {};

    if (hoverEffect === 'lift') {
        return {
            transform: 'translateY(-6px)',
            boxShadow: '0 12px 28px rgba(15, 23, 42, 0.16)',
        };
    }

    if (hoverEffect === 'glow') {
        return {
            boxShadow: '0 0 0 2px rgba(59,130,246,0.24), 0 10px 24px rgba(59,130,246,0.25)',
            filter: 'saturate(1.08)',
        };
    }

    if (hoverEffect === 'tilt') {
        return {
            transform: 'perspective(700px) rotateX(5deg) rotateY(-6deg) translateY(-2px)',
            boxShadow: '0 12px 24px rgba(2, 6, 23, 0.18)',
        };
    }

    return {};
}

function normalizeCardLink(value) {
    const link = String(value || '').trim();
    if (!link) return '#';
    return /^(#|\/|https?:\/\/|mailto:|tel:)/i.test(link) ? link : '#';
}

const CARD_SHADOWS = {
    none: 'none',
    soft: '0 8px 24px rgba(15, 23, 42, 0.06)',
    medium: '0 12px 32px rgba(15, 23, 42, 0.12)',
    strong: '0 18px 48px rgba(15, 23, 42, 0.18)',
};

function hasSupportedCardLink(value) {
    const link = String(value || '').trim();
    return Boolean(link) && /^(#|\/|https?:\/\/|mailto:|tel:)/i.test(link);
}

function resolveAdditionalInfoValue(value) {
    const text = String(value || '').trim();

    if (!text) return null;

    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
        return { href: `mailto:${text}`, icon: 'Mail', text };
    }

    if (/^\+?[0-9][0-9\s().-]{6,}$/.test(text)) {
        return {
            href: `tel:${text.replace(/(?!^)\D/g, '')}`,
            icon: 'Phone',
            text,
        };
    }

    if (/^https?:\/\/[^\s]+$/i.test(text)) {
        return { href: text, icon: 'ExternalLink', newTab: true, text };
    }

    return { text };
}

function hasRichTextMarkup(value) {
    return /<\/?[a-z][\s\S]*>/i.test(String(value || ''));
}

function CardTextContent({ value, className = '', style }) {
    const content = String(value || '');
    if (!content) return null;

    if (!hasRichTextMarkup(content)) {
        return (
            <p className={`${className} whitespace-pre-line`} style={style}>
                {content}
            </p>
        );
    }

    return (
        <Suspense fallback={<div className={className} style={style} aria-hidden="true" />}>
            <LazyRichTextContent value={content} className={className} style={style} />
        </Suspense>
    );
}

function CardDynamicIcon({ size = 20, ...props }) {
    const resolvedSize = Math.max(1, Number(size) || 20);

    return (
        <Suspense
            fallback={(
                <span
                    aria-hidden="true"
                    className="inline-block shrink-0"
                    style={{ width: `${resolvedSize}px`, height: `${resolvedSize}px` }}
                />
            )}
        >
            <LazyDynamicIcon {...props} size={resolvedSize} />
        </Suspense>
    );
}

export default function Cards({ data = {}, settings = {}, deviceType }) {
    const cardSettings = settings?.cards || {};
    const getSetting = (key, fallback) => cardSettings?.[key] ?? fallback;
    const title = String(data?.title || '');
    const subtitle = String(data?.subtitle || '');
    const eyebrow = String(data?.eyebrow || '');
    const hasHeading = Boolean(eyebrow || title || subtitle);
    const motionEnabled = getSetting('motionEnabled', false) === true;
    const triggerMode = getSetting('triggerMode', 'viewport') === 'load' ? 'load' : 'viewport';
    const entrance = 'fadeUp';
    const hoverEffect = String(getSetting('hoverEffect', 'lift'));
    const duration = Math.max(100, Number(getSetting('duration', 520)) || 520);
    const activeDevice = resolveActiveDevice(deviceType);
    const displayAs = ['grid', 'list', 'carousel', 'marquee', 'wrap'].includes(String(getSetting('displayAs', 'grid')))
        ? String(getSetting('displayAs', 'grid'))
        : 'grid';
    const cardLinkMode = ['button', 'whole-card', 'disabled'].includes(String(getSetting('cardLinkMode', 'button')))
        ? String(getSetting('cardLinkMode', 'button'))
        : 'button';
    const wholeCardIndicator = getSetting('wholeCardIndicator', true) !== false;
    const columns = resolveCountByDevice(cardSettings?.columnsByDevice, activeDevice, 3, 1, 6);
    const imageWidthUnit = resolveResponsiveValue(cardSettings.imageWidthUnitByDevice, activeDevice, '%') === 'px' ? 'px' : '%';
    const imageBoxWidth = resolveResponsiveNumber(
        cardSettings?.imageWidthByDevice,
        activeDevice,
        imageWidthUnit === 'px' ? 160 : 40,
        imageWidthUnit === 'px' ? 8 : 5,
        imageWidthUnit === 'px' ? 1200 : 100
    );
    const sideImageBoxWidth = Math.min(90, imageBoxWidth);
    const contentBoxWidth = 100 - sideImageBoxWidth;
    const itemGap = Math.max(0, Number(getSetting('itemGap', 16)) || 0);
    const imageHeight = resolveResponsiveNumber(
        cardSettings?.imageHeightByDevice,
        activeDevice,
        180,
        8,
        600
    );
    const iconSize = Math.max(16, Math.min(96, Number(getSetting('iconSize', 28)) || 28));
    const mediaPadding = Math.max(0, Math.min(24, Number(getSetting('mediaPadding', 10)) || 0));
    const mediaRadiusUnit = getSetting('mediaRadiusUnit', 'px') === '%' ? '%' : 'px';
    const mediaRadius = `${Math.max(0, Math.min(mediaRadiusUnit === '%' ? 50 : 999, Number(getSetting('mediaRadius', 12)) || 0))}${mediaRadiusUnit}`;
    const headingAlign = String(getSetting('headingAlign', 'center'));
    const cardAlign = String(getSetting('cardAlign', 'left'));
    const typographyDefaults = activeDevice === 'mobile'
        ? { eyebrow: 11, title: 28, subtitle: 14, itemTitle: 15, itemDescription: 13 }
        : activeDevice === 'tablet'
            ? { eyebrow: 12, title: 32, subtitle: 15, itemTitle: 16, itemDescription: 14 }
            : { eyebrow: 12, title: 36, subtitle: 16, itemTitle: 16, itemDescription: 14 };
    const eyebrowSize = resolveResponsiveNumber(
        cardSettings?.eyebrowSizeByDevice,
        activeDevice,
        typographyDefaults.eyebrow,
        8,
        32
    );
    const titleSize = resolveResponsiveNumber(
        cardSettings?.titleSizeByDevice,
        activeDevice,
        typographyDefaults.title,
        typographyDefaults.subtitle,
        80
    );
    const subtitleSize = resolveResponsiveNumber(
        cardSettings?.subtitleSizeByDevice,
        activeDevice,
        typographyDefaults.itemTitle,
        10,
        40
    );
    const itemTitleSize = resolveResponsiveNumber(
        cardSettings?.itemTitleSizeByDevice,
        activeDevice,
        16,
        10,
        48
    );
    const itemDescriptionSize = resolveResponsiveNumber(
        cardSettings?.itemDescriptionSizeByDevice,
        activeDevice,
        typographyDefaults.itemDescription,
        10,
        32
    );
    const customFieldLayout = getSetting('customFieldLayout', 'stacked') === 'inline' ? 'inline' : 'stacked';
    const customFieldGap = Math.max(0, Math.min(40, Number(getSetting('customFieldGap', 12)) || 0));
    // Side-by-side rows with a set gap hug their content (label, gap, value) and follow the card alignment.
    const customFieldInlineGapSetting = getSetting('customFieldInlineGap', null);
    const customFieldInlineGap = customFieldInlineGapSetting === null || customFieldInlineGapSetting === ''
        ? null
        : Math.max(0, Math.min(60, Number(customFieldInlineGapSetting) || 0));
    const customFieldDivider = getSetting('customFieldDivider', true) !== false;
    const customFieldLinkUnderline = getSetting('customFieldLinkUnderline', true) !== false;
    const customFieldLabelCase = getSetting('customFieldLabelCase', 'uppercase') === 'normal'
        ? 'none'
        : 'uppercase';
    const customFieldLabelWeight = Math.max(400, Math.min(700, Number(getSetting('customFieldLabelWeight', 600)) || 600));
    const customFieldLabelSize = Math.max(9, Math.min(24, Number(getSetting('customFieldLabelSize', 12)) || 12));
    const customFieldValueSize = Math.max(10, Math.min(28, Number(getSetting('customFieldValueSize', 14)) || 14));
    const equalHeight = getSetting('equalHeight', true) !== false;
    const imageHeightMode = getSetting('imageHeightMode', 'fixed') === 'auto' ? 'auto' : 'fixed';
    const imageObjectFit = String(getSetting('imageObjectFit', 'cover'));
    const cardShadow = String(getSetting('cardShadow', 'soft'));
    const cardVisualStyle = {
        backgroundColor: getSetting('cardBgColor', '#ffffff'),
        borderColor: getSetting('cardBorderColor', '#e5e7eb'),
        boxShadow: CARD_SHADOWS[cardShadow] || CARD_SHADOWS.soft,
        borderRadius: `${Math.max(0, Number(getSetting('cardRadius', 12)) || 0)}px`,
        padding: `${Math.max(0, Number(getSetting('cardPaddingY', getSetting('cardPadding', 16))) || 0)}px ${Math.max(0, Number(getSetting('cardPaddingX', getSetting('cardPadding', 16))) || 0)}px`,
    };
    const titleColor = getSetting('titleColor', '#111827');
    const subtitleColor = getSetting('subtitleColor', '#6b7280');
    const eyebrowColor = getSetting('eyebrowColor', getSetting('iconColor', '#2563eb'));
    const itemTitleColor = getSetting('itemTitleColor', '#111827');
    const itemTextColor = getSetting('itemTextColor', '#4b5563');
    const iconColor = getSetting('iconColor', '#2563eb');
    const mediaBgColor = getSetting('mediaBgColor', '#eff6ff');
    const badgeColor = getSetting('badgeColor', '#1d4ed8');
    const badgeBgColor = getSetting('badgeBgColor', '#eff6ff');
    const buttonBgColor = getSetting('buttonBgColor', '#2563eb');
    const buttonTextColor = getSetting('buttonTextColor', '#ffffff');
    const buttonFontSize = Math.max(10, Math.min(24, Number(getSetting('buttonFontSize', 14)) || 14));
    const buttonRadius = Math.max(0, Math.min(32, Number(getSetting('buttonRadius', 8)) || 8));
    const buttonPaddingX = Math.max(0, Math.min(48, Number(getSetting('buttonPaddingX', 16)) || 16));
    const buttonPaddingY = Math.max(0, Math.min(32, Number(getSetting('buttonPaddingY', 8)) || 8));
    const customFieldLabelColor = getSetting('customFieldLabelColor', '#2563eb');
    const customFieldValueColor = getSetting('customFieldValueColor', '#4b5563');
    const featuredBgColor = getSetting('featuredBgColor', '#eff6ff');
    const featuredBorderColor = getSetting('featuredBorderColor', '#3b82f6');
    const featuredBadgeText = String(getSetting('featuredBadgeText', 'Featured'));
    const carouselArrows = getSetting('carouselArrows', true) !== false;
    const carouselDots = getSetting('carouselDots', true) !== false;
    const carouselAutoplay = getSetting('carouselAutoplay', false) === true;
    const carouselLoop = getSetting('carouselLoop', true) !== false;
    const carouselPauseOnHover = getSetting('carouselPauseOnHover', true) !== false;
    const carouselInterval = Math.max(1500, Number(getSetting('carouselInterval', 5000)) || 5000);
    const carouselSlideByCard = getSetting('carouselSlideBy', 'page') === 'card';
    const carouselSpeed = Math.min(3000, Math.max(200, Number(getSetting('carouselSpeed', 480)) || 480));
    const isMarquee = displayAs === 'marquee';
    const isWrap = displayAs === 'wrap';
    const marqueeWidth = resolveResponsiveNumber(cardSettings.marqueeWidthByDevice, activeDevice, 320, 180, 640);
    const marqueeDuration = Math.min(120, Math.max(5, Number(getSetting('marqueeDuration', 40)) || 40));
    const shouldTrackReducedMotion = motionEnabled || displayAs === 'carousel' || isMarquee;
    const shouldTrackHover = (motionEnabled && hoverEffect !== 'none') || cardLinkMode === 'whole-card';
    const shouldTrackCarouselPause = displayAs === 'carousel' && carouselAutoplay && carouselPauseOnHover;
    const sourceItems = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data?.items]);
    const [activeCategory, setActiveCategory] = useState('');
    const categories = useMemo(() => (Array.isArray(data.categories) ? data.categories : [])
        .filter((category) => category.id && String(category.label || '').trim()), [data.categories]);
    const selectedCategory = categories.find((category) => category.id === activeCategory);
    const items = useMemo(() => {
        if (!data.showCategoryFilter || !selectedCategory) return sourceItems;
        const selectedIds = new Set((selectedCategory.cardIds || []).map(String));
        return sourceItems.filter((item) => item.id && selectedIds.has(String(item.id)));
    }, [sourceItems, data.showCategoryFilter, selectedCategory]);

    const [reduceMotion, setReduceMotion] = useState(false);
    const [visibleMap, setVisibleMap] = useState({});
    const [hoveredIndex, setHoveredIndex] = useState(-1);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [carouselPaused, setCarouselPaused] = useState(false);
    const itemRefs = useRef([]);
    const touchStartX = useRef(null);
    const marqueeViewport = useRef(null);
    const [viewportWidth, setViewportWidth] = useState(0);
    const cardsPerSlide = displayAs === 'list' ? 1 : columns;
    // Slide by card: one position per card until the last card is in view (as Swiper does without loop).
    const slideCount = displayAs === 'carousel'
        ? Math.max(1, carouselSlideByCard ? items.length - cardsPerSlide + 1 : Math.ceil(items.length / cardsPerSlide))
        : 1;
    const hasListIconMedia = displayAs === 'list'
        && items.some((item) => String(item?.imageSource || 'url') === 'icon');
    const hasListImageMedia = displayAs === 'list'
        && items.some((item) => {
            const source = String(item?.imageSource || 'url');
            return source !== 'none' && source !== 'icon' && Boolean(String(item?.image || '').trim());
        });
    const useSharedListMediaColumn = hasListIconMedia && hasListImageMedia;
    const marqueeRunning = isMarquee && items.length > 1 && !reduceMotion;
    const repeats = marqueeRunning ? Math.max(1, Math.ceil(viewportWidth / (items.length * (marqueeWidth + itemGap)))) : 1;
    const renderItems = Array.from({ length: marqueeRunning ? repeats * 2 : 1 }, (_, group) => (
        items.map((item, index) => ({ item, index, sequenceIndex: group * items.length + index, duplicate: group > 0 }))
    )).flat();

    useEffect(() => {
        if (!isMarquee || !marqueeViewport.current) return undefined;
        const node = marqueeViewport.current;
        const measure = () => setViewportWidth(node.clientWidth);
        measure();
        if (typeof ResizeObserver !== 'function') return undefined;
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
    }, [isMarquee]);

    useEffect(() => {
        if (!shouldTrackReducedMotion) return undefined;

        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return undefined;
        }

        const media = window.matchMedia('(prefers-reduced-motion: reduce)');
        const apply = () => setReduceMotion(media.matches);
        apply();

        media.addEventListener?.('change', apply);
        return () => media.removeEventListener?.('change', apply);
    }, [shouldTrackReducedMotion]);

    useEffect(() => {
        if (!motionEnabled || isMarquee) return undefined;

        if (reduceMotion) {
            setVisibleMap(Object.fromEntries(items.map((_, idx) => [idx, true])));
            return undefined;
        }

        if (triggerMode === 'load') {
            const timer = window.setTimeout(() => {
                setVisibleMap(Object.fromEntries(items.map((_, idx) => [idx, true])));
            }, 60);
            return () => window.clearTimeout(timer);
        }

        if (typeof IntersectionObserver !== 'function') {
            setVisibleMap(Object.fromEntries(items.map((_, idx) => [idx, true])));
            return undefined;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    const index = Number(entry.target.getAttribute('data-index'));
                    if (Number.isNaN(index)) return;
                    if (entry.isIntersecting) {
                        setVisibleMap((prev) => ({ ...prev, [index]: true }));
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.18, rootMargin: '0px 0px -10% 0px' }
        );

        itemRefs.current.forEach((node) => {
            if (node) observer.observe(node);
        });

        return () => observer.disconnect();
    }, [items, triggerMode, reduceMotion, currentSlide, displayAs, motionEnabled, isMarquee]);

    useEffect(() => {
        if (displayAs !== 'carousel') return;
        setCurrentSlide((current) => Math.min(current, Math.max(0, slideCount - 1)));
    }, [displayAs, slideCount]);

    useEffect(() => {
        if (
            displayAs !== 'carousel'
            || !carouselAutoplay
            || slideCount <= 1
            || reduceMotion
            || (carouselPauseOnHover && carouselPaused)
        ) {
            return undefined;
        }

        const timer = window.setInterval(() => {
            setCurrentSlide((current) => {
                if (current < slideCount - 1) return current + 1;
                return carouselLoop ? 0 : current;
            });
        }, carouselInterval);

        return () => window.clearInterval(timer);
    }, [
        displayAs,
        carouselAutoplay,
        carouselLoop,
        carouselPauseOnHover,
        carouselPaused,
        carouselInterval,
        slideCount,
        reduceMotion,
    ]);

    const goToPreviousSlide = () => {
        setCurrentSlide((current) => {
            if (current > 0) return current - 1;
            return carouselLoop ? slideCount - 1 : 0;
        });
    };

    const goToNextSlide = () => {
        setCurrentSlide((current) => {
            if (current < slideCount - 1) return current + 1;
            return carouselLoop ? 0 : current;
        });
    };

    const handleItemMouseEnter = (index) => {
        if (!shouldTrackHover) return;
        setHoveredIndex(index);
    };

    const handleItemMouseLeave = () => {
        if (!shouldTrackHover) return;
        setHoveredIndex(-1);
    };

    const showFilter = Boolean(data.showCategoryFilter && categories.length);
    // "beside-title" puts the filter at the right of the heading row instead of on its own row below it.
    const filterBesideTitle = showFilter && hasHeading && cardSettings.filterPosition === 'beside-title';
    const filterNode = showFilter ? <CardsCategoryFilter
        data={data} settings={cardSettings} categories={categories} selectedId={selectedCategory?.id || ''}
        deviceType={deviceType} activeDevice={activeDevice} inline={filterBesideTitle}
        onChange={(id) => { setActiveCategory(id); setCurrentSlide(0); }}
    /> : null;
    const headingGap = Math.max(0, Number(getSetting('headingGap', 12)));
    const heading = hasHeading ? (
                    <div className={filterBesideTitle ? 'min-w-0 flex-1' : 'mb-3'} style={{ textAlign: headingAlign, marginBottom: filterBesideTitle ? 0 : headingGap }}>
                        {eyebrow ? (
                            <p
                                className="mb-2 font-bold uppercase tracking-[0.18em]"
                                style={{ color: eyebrowColor, fontSize: `${eyebrowSize}px`, lineHeight: 1.4 }}
                            >
                                {eyebrow}
                            </p>
                        ) : null}
                        {title ? (
                            <h2
                                className={filterBesideTitle ? 'm-0 font-bold' : 'font-bold'}
                                style={{ color: titleColor, fontSize: `${titleSize}px`, lineHeight: getSetting('headingLineHeight', 1.15), fontWeight: getSetting('headingWeight', 700) }}
                            >
                                {title}
                            </h2>
                        ) : null}
                        {subtitle ? (
                            <CardTextContent
                                value={subtitle}
                                className="mt-2"
                                style={{ color: subtitleColor, fontSize: `${subtitleSize}px`, lineHeight: 1.6 }}
                            />
                        ) : null}
                    </div>
    ) : null;

    return (
        <section className="mx-auto w-full">
            <div className="mx-auto w-full">
                {filterBesideTitle ? (
                    <div className="flex flex-wrap items-center justify-between gap-3" style={{ marginBottom: headingGap }}>
                        {heading}
                        {filterNode}
                    </div>
                ) : <>
                    {heading}
                    {filterNode}
                </>}
                <div
                className="relative"
                onMouseEnter={shouldTrackCarouselPause ? () => setCarouselPaused(true) : undefined}
                onMouseLeave={shouldTrackCarouselPause ? () => setCarouselPaused(false) : undefined}
                onTouchStart={displayAs === 'carousel' ? (event) => {
                    touchStartX.current = event.touches?.[0]?.clientX ?? null;
                } : undefined}
                onTouchEnd={displayAs === 'carousel' ? (event) => {
                    if (touchStartX.current === null) return;
                    const endX = event.changedTouches?.[0]?.clientX ?? touchStartX.current;
                    const distance = endX - touchStartX.current;
                    touchStartX.current = null;
                    if (Math.abs(distance) < 45) return;
                    if (distance < 0) goToNextSlide();
                    else goToPreviousSlide();
                } : undefined}
            >
                {displayAs === 'carousel' && carouselArrows && slideCount > 1 ? (
                    <>
                        <button
                            type="button"
                            onClick={goToPreviousSlide}
                            disabled={!carouselLoop && currentSlide === 0}
                            aria-label="Previous cards"
                            className={`absolute left-0 top-1/2 z-10 ${cardSettings.carouselArrowsInside ? '' : '-translate-x-1/2'} -translate-y-1/2 rounded-full border border-gray-200 bg-white p-2 text-gray-700 shadow-md disabled:cursor-not-allowed disabled:opacity-40`}
                        >
                            <ChevronLeft className="h-5 w-5" />
                        </button>
                        <button
                            type="button"
                            onClick={goToNextSlide}
                            disabled={!carouselLoop && currentSlide === slideCount - 1}
                            aria-label="Next cards"
                            className={`absolute right-0 top-1/2 z-10 ${cardSettings.carouselArrowsInside ? '' : 'translate-x-1/2'} -translate-y-1/2 rounded-full border border-gray-200 bg-white p-2 text-gray-700 shadow-md disabled:cursor-not-allowed disabled:opacity-40`}
                        >
                            <ChevronRight className="h-5 w-5" />
                        </button>
                    </>
                ) : null}

                <div ref={marqueeViewport} className={isMarquee ? 'builder-cards-marquee' : displayAs === 'carousel' ? 'overflow-hidden' : ''}
                    data-pause-hover={getSetting('marqueePauseOnHover', true) !== false ? 'true' : undefined}>
                <div
                    key={displayAs}
                    className={isMarquee ? "builder-cards-marquee__track" : isWrap ? "flex flex-wrap" : "grid"}
                    style={{
                        '--cards-marquee-gap': `${itemGap}px`,
                        '--cards-marquee-width': `${marqueeWidth}px`,
                        '--cards-marquee-duration': `${marqueeDuration}s`,
                        animationName: marqueeRunning ? 'builder-cards-scroll' : undefined,
                        animationDirection: getSetting('marqueeDirection', 'left') === 'right' ? 'reverse' : 'normal',
                        gridTemplateColumns: displayAs === 'carousel' || isMarquee || isWrap
                            ? undefined
                            : `repeat(${displayAs === 'list' ? 1 : columns}, minmax(0, 1fr))`,
                        gridAutoFlow: displayAs === 'carousel' ? 'column' : undefined,
                        gridAutoColumns: displayAs === 'carousel'
                            ? `calc((100% - ${(columns - 1) * itemGap}px) / ${columns})`
                            : undefined,
                        alignItems: isWrap ? 'center' : equalHeight && displayAs !== 'list' ? 'stretch' : 'start',
                        gap: `${itemGap}px`,
                        transform: displayAs === 'carousel'
                            ? carouselSlideByCard
                                ? `translateX(calc(-${currentSlide} * (100% + ${itemGap}px) / ${columns}))`
                                : `translateX(calc(-${currentSlide * 100}% - ${currentSlide * itemGap}px))`
                            : undefined,
                        // Card steps glide with a plain ease (Swiper's default); page steps keep the quick ease-out.
                        transition: displayAs === 'carousel' && !reduceMotion
                            ? `transform ${carouselSpeed}ms ${carouselSlideByCard ? 'ease' : 'cubic-bezier(0.22, 1, 0.36, 1)'}`
                            : 'none',
                        willChange: displayAs === 'carousel' ? 'transform' : undefined,
                    }}
                >
                {renderItems.map(({ item, index, sequenceIndex, duplicate }) => {
                    const resolvedTitleColor = hoveredIndex === index && cardSettings.itemHoverTitleColor ? cardSettings.itemHoverTitleColor : item.titleColor || itemTitleColor;
                    const resolvedDescriptionColor = item.descriptionColor || itemTextColor;
                    const resolvedIconColor = item.iconColor || iconColor;
                    const isVisible = isMarquee || !motionEnabled || Boolean(visibleMap[index]);
                    const effectiveDelay = index * 90;
                    const hovered = hoveredIndex === index;
                    const imageSource = String(item?.imageSource || 'url');
                    const placementByDevice = cardSettings?.mediaPlacementByDevice || {};
                    const mediaPlacement = String(
                        placementByDevice?.[activeDevice]
                        ?? placementByDevice?.desktop
                        ?? 'top'
                    );
                    const alignmentByDevice = cardSettings?.mediaAlignmentByDevice || {};
                    const configuredMediaAlignment = alignmentByDevice?.[activeDevice]
                        ?? alignmentByDevice?.desktop
                        ?? 'center';
                    const mediaAlignment = ['left', 'center', 'right'].includes(String(configuredMediaAlignment))
                        ? String(configuredMediaAlignment)
                        : 'center';
                    const isSidePlacement = mediaPlacement === 'left' || mediaPlacement === 'right';
                    const isFullWidthMedia = imageWidthUnit === '%' && imageBoxWidth >= 100;
                    const isIconMedia = imageSource === 'icon';
                    const iconBoxSize = iconSize + (mediaPadding * 2);
                    const sideMediaWrapperStyle = isSidePlacement
                        ? isIconMedia && !useSharedListMediaColumn
                            ? {
                                width: `${iconBoxSize}px`,
                                flexBasis: `${iconBoxSize}px`,
                                flexShrink: 0,
                            }
                            : {
                                width: imageWidthUnit === 'px' ? `min(${imageBoxWidth}px, 70%)` : `${sideImageBoxWidth}%`,
                                minWidth: useSharedListMediaColumn ? `${iconBoxSize}px` : undefined,
                                flexBasis: imageWidthUnit === 'px' ? `min(${imageBoxWidth}px, 70%)` : `${sideImageBoxWidth}%`,
                                flexShrink: 0,
                            }
                        : undefined;
                    const mediaAlignmentValue = {
                        left: 'flex-start',
                        center: 'center',
                        right: 'flex-end',
                    }[mediaAlignment];
                    const stackedMediaWrapperStyle = {
                        width: imageWidthUnit === 'px' ? `min(${imageBoxWidth}px, 100%)` : isFullWidthMedia ? '100%' : `${imageBoxWidth}%`,
                        alignSelf: isFullWidthMedia ? 'stretch' : mediaAlignmentValue,
                        justifyContent: mediaAlignmentValue,
                    };
                    const imageSrc = String(item?.image || '').trim();
                    const isFeatured = item?.featured === true;
                    const badgeText = String(item?.badge || (isFeatured ? featuredBadgeText : '')).trim();
                    const timeText = String(item?.time || '').trim();
                    const customFields = (Array.isArray(item?.customFields) ? item.customFields : [])
                        .filter((field) => (
                            String(field?.label || '').trim()
                            || String(field?.value || '').trim()
                        ));
                    const descriptionFormat = String(data?.descriptionFormat || 'text');
                    const descriptionLines = String(item?.description || '')
                        .split(/\r?\n/)
                        .map((line) => line.trim())
                        .filter(Boolean);
                    const descriptionListIcon = String(data?.descriptionListIcon || 'Check');
                    const descriptionListIconColor = String(data?.descriptionListIconColor || '#16a34a');
                    const descriptionListIconSize = Math.min(
                        24,
                        Math.max(12, Number(data?.descriptionListIconSize || 16))
                    );
                    const buttonText = String(item?.buttonText || '').trim();
                    const rawButtonLink = String(item?.buttonLink || '').trim();
                    const buttonLink = normalizeCardLink(rawButtonLink);
                    const isWholeCardLink = cardLinkMode === 'whole-card' && hasSupportedCardLink(rawButtonLink);
                    const mediaNode = imageSource === 'none' ? null : imageSource === 'icon' ? (
                        <div
                            className="flex shrink-0 items-center justify-center"
                            style={{
                                width: `${iconBoxSize}px`,
                                height: `${iconBoxSize}px`,
                                borderRadius: mediaRadius,
                                backgroundColor: mediaBgColor,
                                color: resolvedIconColor,
                            }}
                        >
                            <CardDynamicIcon name={imageSrc || 'Heart'} size={iconSize} />
                        </div>
                    ) : imageSrc ? (
                        <img
                            src={imageSrc}
                            alt={String(item?.title || `Item ${index + 1}`)}
                            className={`${
                                isSidePlacement || isFullWidthMedia || imageWidthUnit === 'px' ? 'w-full' : 'w-auto max-w-full'
                            }`}
                            style={imageHeightMode === 'auto'
                                ? {
                                    height: 'auto',
                                    padding: `${mediaPadding}px`,
                                    borderRadius: mediaRadius,
                                    backgroundColor: mediaBgColor,
                                    boxSizing: 'border-box',
                                }
                                : {
                                    height: `${imageHeight}px`,
                                    padding: `${mediaPadding}px`,
                                    borderRadius: mediaRadius,
                                    backgroundColor: mediaBgColor,
                                    boxSizing: 'border-box',
                                    objectFit: imageObjectFit,
                                }}
                            loading="lazy"
                        />
                    ) : null;
                    const resolvedCardStyle = isFeatured
                        ? {
                            ...cardVisualStyle,
                            backgroundColor: featuredBgColor,
                            borderColor: featuredBorderColor,
                        }
                        : { ...cardVisualStyle, ...(item.backgroundColor ? { backgroundColor: item.backgroundColor } : {}) };

                    // `overlay`: the image is the card, title / details sit on it (destination and offer cards).
                    if (mediaPlacement === 'overlay' && imageSrc && imageSource !== 'icon') {
                        const overlayRadius = cardVisualStyle.borderRadius;

                        return (
                            <article
                                key={`card-${sequenceIndex}`}
                                data-marquee-duplicate={duplicate || undefined}
                                aria-hidden={duplicate || undefined}
                                data-index={index}
                                className="relative isolate overflow-hidden"
                                ref={(node) => { if (motionEnabled && !duplicate) itemRefs.current[index] = node; }}
                                style={{
                                    minHeight: `${imageHeight}px`,
                                    borderRadius: overlayRadius,
                                    boxShadow: cardVisualStyle.boxShadow,
                                    ...getCardBaseStyle({
                                        entrance,
                                        duration,
                                        delay: effectiveDelay,
                                        visible: isVisible,
                                        reducedMotion: reduceMotion || !motionEnabled || isMarquee,
                                    }),
                                }}
                            >
                                <img
                                    loading="lazy"
                                    alt={String(item?.title || `Item ${index + 1}`)}
                                    {...responsiveImageProps(imageSrc)}
                                    className="absolute inset-0 -z-10 h-full w-full"
                                    style={{ objectFit: imageObjectFit }}
                                />
                                <div
                                    className="absolute inset-0 -z-10"
                                    style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,0.75) 100%)' }}
                                />
                                {badgeText ? (
                                    <span
                                        className="absolute right-3 top-3 rounded-full px-3 py-1 text-[11px] font-semibold"
                                        style={{ backgroundColor: badgeColor, color: badgeBgColor }}
                                    >
                                        {badgeText}
                                    </span>
                                ) : null}
                                <div
                                    className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4 text-white"
                                    style={{ textAlign: cardAlign }}
                                >
                                    <h3 className="font-semibold" style={{ fontSize: `${itemTitleSize}px`, color: item.titleColor || undefined }}>
                                        {hasSupportedCardLink(rawButtonLink) ? (
                                            <a tabIndex={duplicate ? -1 : undefined} href={buttonLink} className="text-inherit">{String(item?.title || '')}</a>
                                        ) : String(item?.title || '')}
                                    </h3>
                                    {String(item?.description || '').trim() ? (
                                        <p className="text-sm opacity-90" style={{ color: item.descriptionColor || undefined }}>{String(item.description).trim()}</p>
                                    ) : null}
                                </div>
                            </article>
                        );
                    }

                    return (
                        <article
                            key={`card-${sequenceIndex}`}
                                data-marquee-duplicate={duplicate || undefined}
                                aria-hidden={duplicate || undefined}
                            ref={(node) => {
                                if (motionEnabled && !duplicate) {
                                    itemRefs.current[index] = node;
                                }
                            }}
                            data-index={index}
                            onMouseEnter={shouldTrackHover ? () => handleItemMouseEnter(index) : undefined}
                            onMouseLeave={shouldTrackHover ? handleItemMouseLeave : undefined}
                            onFocus={shouldTrackHover ? () => handleItemMouseEnter(index) : undefined}
                            onBlur={shouldTrackHover ? handleItemMouseLeave : undefined}
                            className={`relative border transition-[border-color,box-shadow,transform] ${
                                equalHeight ? 'h-full' : ''
                            } ${isWholeCardLink ? 'cursor-pointer' : ''}`}
                            style={{
                                ...resolvedCardStyle,
                                ...getCardBaseStyle({
                                    entrance,
                                    duration,
                                    delay: effectiveDelay,
                                    visible: isVisible,
                                    reducedMotion: reduceMotion || !motionEnabled || isMarquee,
                                }),
                                ...getHoverEffectStyle(hoverEffect, hovered, reduceMotion || !motionEnabled),
                                ...(isWholeCardLink && hovered
                                    ? {
                                        backgroundColor: cardSettings.cardHoverBgColor || item.backgroundColor || cardVisualStyle.backgroundColor,
                                        borderColor: cardSettings.cardHoverBorderColor || featuredBorderColor,
                                        boxShadow: cardSettings.cardHoverShadow === false ? 'none' : '0 12px 28px rgba(15, 23, 42, 0.12)',
                                    }
                                    : {}),
                            }}
                        >
                            <div
                                className={`flex gap-4 ${equalHeight && displayAs !== 'list' ? 'h-full' : ''} ${
                                    isSidePlacement ? 'flex-row items-center' : 'flex-col'
                                }`}
                                style={{ textAlign: cardAlign, gap: Math.max(0, Number(getSetting('mediaGap', 16))) }}
                            >
                                {mediaNode && (mediaPlacement === 'top' || mediaPlacement === 'left') ? (
                                    <div
                                        className={isSidePlacement
                                            ? isIconMedia ? 'flex justify-center' : ''
                                            : 'flex'}
                                        style={isSidePlacement ? sideMediaWrapperStyle : stackedMediaWrapperStyle}
                                    >
                                        {mediaNode}
                                    </div>
                                ) : null}

                                <div
                                    className={`${isSidePlacement ? 'min-w-0' : ''} flex flex-1 flex-col`}
                                    style={isSidePlacement
                                        ? isIconMedia && !useSharedListMediaColumn
                                            ? { minWidth: 0 }
                                            : useSharedListMediaColumn || imageWidthUnit === 'px'
                                                ? { minWidth: 0, flex: 1 }
                                                : { width: `${contentBoxWidth}%`, flexBasis: `${contentBoxWidth}%` }
                                        : undefined}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        {badgeText ? (
                                            <span
                                                className="mb-2 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                                                style={{ backgroundColor: badgeBgColor, borderColor: badgeBgColor, color: badgeColor }}
                                            >
                                                {badgeText}
                                            </span>
                                        ) : null}
                                        {timeText ? <span className="mb-2 text-[11px] text-gray-500">{timeText}</span> : null}
                                    </div>
                                    <div
                                        className={`flex items-center gap-3 ${
                                            isWholeCardLink && wholeCardIndicator
                                                ? 'w-full justify-between'
                                                : cardAlign === 'center'
                                                ? 'justify-center'
                                                : cardAlign === 'right'
                                                    ? 'justify-end'
                                                    : 'justify-start'
                                        }`}
                                    >
                                        <h3
                                            className="font-semibold"
                                            style={{
                                                color: resolvedTitleColor,
                                                fontSize: `${itemTitleSize}px`,
                                                lineHeight: getSetting('itemTitleLineHeight', 1.35),
                                                fontWeight: getSetting('itemTitleWeight', 600),
                                            }}
                                        >
                                            {item?.title}
                                        </h3>
                                        {isWholeCardLink && wholeCardIndicator ? (
                                            <ArrowUpRight
                                                aria-hidden="true"
                                                className="shrink-0 transition-transform duration-200"
                                                size={15}
                                                style={{
                                                    color: resolvedIconColor,
                                                    transform: hovered ? 'translate(2px, -2px)' : 'translate(0, 0)',
                                                }}
                                            />
                                        ) : null}
                                    </div>
                                    {item?.description ? (
                                        descriptionFormat === 'icon-list' ? (
                                            <ul
                                                className="mt-2 space-y-2"
                                                style={{
                                                    color: resolvedDescriptionColor,
                                                    fontSize: `${itemDescriptionSize}px`,
                                                    lineHeight: 1.6,
                                                }}
                                            >
                                                {descriptionLines.map((line, lineIndex) => (
                                                    <li key={`${line}-${lineIndex}`} className="flex items-start gap-2">
                                                        <CardDynamicIcon
                                                            name={descriptionListIcon}
                                                            size={descriptionListIconSize}
                                                            color={item.iconColor || descriptionListIconColor}
                                                            className="mt-0.5 shrink-0"
                                                        />
                                                        <span>{line}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        ) : (
                                            <div
                                                style={{
                                                    color: resolvedDescriptionColor,
                                                    fontSize: `${itemDescriptionSize}px`,
                                                    lineHeight: 1.6,
                                                }}
                                            >
                                                <CardTextContent value={item.description} className="mt-1" style={{ marginTop: Math.max(0, Number(getSetting('descriptionGap', 4))) }} />
                                            </div>
                                        )
                                    ) : null}

                                    {customFields.length > 0 ? (
                                        <div
                                            className={`mt-3 ${customFieldDivider ? 'border-t border-gray-100 pt-3' : ''}`.trim()}
                                            style={{ display: 'grid', gap: `${customFieldGap}px` }}
                                        >
                                            {customFields.map((field, fIdx) => {
                                                const label = String(field?.label || '').trim();
                                                const value = String(field?.value || '').trim();
                                                const resolvedValue = resolveAdditionalInfoValue(value);
                                                const hasBoth = Boolean(label && value);
                                                const useInlineLayout = customFieldLayout === 'inline' && hasBoth;

                                                return (
                                                    <div
                                                        key={`${index}-field-${fIdx}`}
                                                        className={useInlineLayout && customFieldInlineGap !== null
                                                            ? 'flex flex-wrap items-baseline'
                                                            : `grid ${useInlineLayout ? 'grid-cols-[minmax(80px,0.7fr)_minmax(0,1.3fr)] gap-2' : 'grid-cols-1 gap-1'}`}
                                                        style={useInlineLayout && customFieldInlineGap !== null
                                                            ? { columnGap: `${customFieldInlineGap}px`, justifyContent: cardAlign === 'center' ? 'center' : cardAlign === 'right' ? 'flex-end' : 'flex-start' }
                                                            : undefined}
                                                    >
                                                        {label ? (
                                                            <span
                                                                className="break-words tracking-wide"
                                                                style={{
                                                                    color: customFieldLabelColor,
                                                                    fontSize: `${customFieldLabelSize}px`,
                                                                    fontWeight: customFieldLabelWeight,
                                                                    lineHeight: 1.35,
                                                                    textTransform: customFieldLabelCase,
                                                                }}
                                                            >
                                                                {label}
                                                            </span>
                                                        ) : null}
                                                        {resolvedValue?.href ? (
                                                            <a tabIndex={duplicate ? -1 : undefined}
                                                                href={resolvedValue.href}
                                                                target={resolvedValue.newTab ? '_blank' : undefined}
                                                                rel={resolvedValue.newTab ? 'noopener noreferrer' : undefined}
                                                                className={`inline-flex min-w-0 items-center gap-1.5 break-all ${customFieldLinkUnderline ? 'underline underline-offset-2' : 'no-underline'}`}
                                                                style={{
                                                                    color: customFieldValueColor,
                                                                    fontSize: `${customFieldValueSize}px`,
                                                                    lineHeight: 1.5,
                                                                }}
                                                            >
                                                                <CardDynamicIcon
                                                                    name={resolvedValue.icon}
                                                                    size={Math.max(12, customFieldValueSize)}
                                                                    className="shrink-0"
                                                                />
                                                                <span>{resolvedValue.text}</span>
                                                            </a>
                                                        ) : resolvedValue ? (
                                                            <span
                                                                className="whitespace-pre-line break-words"
                                                                style={{
                                                                    color: customFieldValueColor,
                                                                    fontSize: `${customFieldValueSize}px`,
                                                                    lineHeight: 1.5,
                                                                }}
                                                            >
                                                                {resolvedValue.text}
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : null}

                                    {buttonText ? (
                                        cardLinkMode === 'button' ? (
                                            <a tabIndex={duplicate ? -1 : undefined}
                                                href={buttonLink}
                                                target={item?.openInNewTab ? '_blank' : undefined}
                                                rel={item?.openInNewTab ? 'noopener noreferrer' : undefined}
                                                className={`relative z-20 mt-auto inline-flex items-center justify-center font-semibold ${
                                                    cardAlign === 'center' ? 'self-center' : cardAlign === 'right' ? 'self-end' : 'self-start'
                                                }`}
                                                style={{
                                                    backgroundColor: buttonBgColor,
                                                    color: buttonTextColor,
                                                    borderRadius: `${buttonRadius}px`,
                                                    fontSize: `${buttonFontSize}px`,
                                                    padding: `${buttonPaddingY}px ${buttonPaddingX}px`,
                                                    marginTop: '16px',
                                                }}
                                            >
                                                {buttonText}
                                            </a>
                                        ) : null
                                    ) : null}
                                </div>

                                {mediaNode && (mediaPlacement === 'bottom' || mediaPlacement === 'right') ? (
                                    <div
                                        className={isSidePlacement
                                            ? isIconMedia ? 'flex justify-center' : ''
                                            : 'flex'}
                                        style={isSidePlacement ? sideMediaWrapperStyle : stackedMediaWrapperStyle}
                                    >
                                        {mediaNode}
                                    </div>
                                ) : null}
                            </div>
                            {isWholeCardLink ? (
                                <a tabIndex={duplicate ? -1 : undefined}
                                    href={buttonLink}
                                    target={item?.openInNewTab ? '_blank' : undefined}
                                    rel={item?.openInNewTab ? 'noopener noreferrer' : undefined}
                                    aria-label={buttonText
                                        ? `${buttonText}: ${item?.title || `Item ${index + 1}`}`
                                        : String(item?.title || `Open item ${index + 1}`)}
                                    className="absolute inset-0 z-10 rounded-[inherit] focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-blue-500"
                                />
                            ) : null}
                        </article>
                    );
                })}
                </div>
                </div>

                {displayAs === 'carousel' && carouselDots && slideCount > 1 ? (
                    <div className="mt-5 flex justify-center gap-2">
                        {Array.from({ length: slideCount }).map((_, index) => (
                            <button
                                key={index}
                                type="button"
                                onClick={() => setCurrentSlide(index)}
                                aria-label={`Go to card slide ${index + 1}`}
                                aria-current={currentSlide === index ? 'true' : undefined}
                                className={`h-2.5 rounded-full transition-all ${
                                    currentSlide === index ? 'w-7 bg-blue-600' : 'w-2.5 bg-gray-300'
                                }`}
                            />
                        ))}
                    </div>
                ) : null}
            </div>
            </div>
        </section>
    );
}
