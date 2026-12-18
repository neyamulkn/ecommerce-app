import { ChevronLeft, ChevronRight, Play, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { extractVimeoId, extractYouTubeId } from '@backend/components/media/video/videoUtils';

import { resolveActiveDevice, resolveCountByDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';
import Video from './Video';

const positiveInt = (value, fallback) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

// Alternate full-height tiles and pairs of small tiles, preserving item order.
const featuredPlacement = (index, columns) => {
    const groupSize = columns + Math.floor(columns / 2);
    const row = Math.floor(index / groupSize) * 2 + 1;
    let remaining = index % groupSize;
    for (let column = 0; column < columns; column += 1) {
        const stacked = column % 2 === 1;
        const count = stacked ? 2 : 1;
        if (remaining < count) {
            return { gridColumn: column + 1, gridRow: `${row + (stacked ? remaining : 0)} / span ${stacked ? 1 : 2}` };
        }
        remaining -= count;
    }
    return {};
};

const normalizeItems = (items) => (Array.isArray(items) ? items : [])
    .filter((item) => String(item?.url || '').trim())
    .map((item, index) => ({
        id: `${index}-${String(item.url).slice(-24)}`,
        url: String(item.url).trim(),
        alt: String(item?.alt || item?.description || item?.title || `Gallery image ${index + 1}`),
        title: String(item?.title || ''),
        description: String(item?.description || item?.alt || ''),
        mediaType: item.mediaType === 'video' ? 'video' : 'image',
        sourceType: extractYouTubeId(item.url) ? 'youtube' : /vimeo\.com\//i.test(item.url) && extractVimeoId(item.url) ? 'vimeo' : item.sourceType || 'local',
        poster: String(item.poster || ''),
        badgeImage: String(item.badgeImage || ''),
        category: String(item?.category || '').trim(),
    }));

export default function Gallery({ data = {}, settings = {}, deviceType }) {
    const gallery = settings?.gallery || {};
    const [viewportDevice, setViewportDevice] = useState(() => resolveActiveDevice(deviceType));
    const activeDevice = deviceType || viewportDevice;
    useEffect(() => {
        if (deviceType) return undefined;
        const resize = () => setViewportDevice(resolveActiveDevice());
        resize();
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
    }, [deviceType]);
    const layout = ['grid', 'masonry', 'carousel'].includes(gallery?.layout)
        ? gallery.layout
        : 'grid';
    const columns = resolveCountByDevice(gallery?.columnsByDevice, activeDevice, 3, 1, 6);
    const featured = layout === 'masonry' && gallery.masonryStyle === 'featured';
    const tileHeight = resolveResponsiveNumber(gallery.tileHeight, activeDevice, 230, 100, 500);
    const itemGap = Math.max(0, Number(gallery?.itemGap ?? 16));
    const pageSize = positiveInt(gallery?.pageSize, 8);
    const paginationMode = gallery?.paginationMode === 'loadMore' ? 'loadMore' : 'none';
    const showFilters = gallery?.showFilters === true;
    const enableSearch = gallery?.enableSearch === true;
    const lightboxEnabled = gallery?.lightboxEnabled !== false;
    const carouselAutoplay = gallery?.carouselAutoplay === true;
    const carouselLoop = gallery?.carouselLoop !== false;
    const carouselPauseOnHover = gallery?.carouselPauseOnHover !== false;
    const carouselInterval = Math.max(3000, Number(gallery?.carouselInterval || 5000));
    const headingAlign = ['left', 'center', 'right'].includes(gallery?.headingAlign)
        ? gallery.headingAlign
        : 'center';
    const ratio = ['square', 'landscape', 'portrait'].includes(gallery?.imageRatio)
        ? gallery.imageRatio
        : 'square';
    const ratioValue = { square: '1 / 1', landscape: '4 / 3', portrait: '3 / 4' }[ratio];

    const items = useMemo(() => normalizeItems(data?.items), [data?.items]);
    const categories = useMemo(
        () => [...new Set(items.map((item) => item.category).filter(Boolean))],
        [items]
    );
    const [activeCategory, setActiveCategory] = useState('all');
    const [search, setSearch] = useState('');
    const [visibleCount, setVisibleCount] = useState(pageSize);
    const [lightboxIndex, setLightboxIndex] = useState(-1);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [carouselPaused, setCarouselPaused] = useState(false);
    const touchStartX = useRef(null);

    const filteredItems = useMemo(() => {
        const query = search.trim().toLowerCase();
        return items.filter((item) => {
            if (activeCategory !== 'all' && item.category !== activeCategory) return false;
            if (!query) return true;
            return `${item.title} ${item.description} ${item.alt} ${item.category}`.toLowerCase().includes(query);
        });
    }, [items, activeCategory, search]);

    const slideCount = Math.max(1, Math.ceil(filteredItems.length / columns));
    const renderedItems = layout === 'carousel' || paginationMode === 'none'
        ? filteredItems
        : filteredItems.slice(0, visibleCount);
    const hasMore = visibleCount < filteredItems.length;

    useEffect(() => {
        setVisibleCount(pageSize);
        setCurrentSlide(0);
    }, [pageSize, activeCategory, search, items.length, columns]);

    useEffect(() => {
        if (
            layout !== 'carousel'
            || !carouselAutoplay
            || slideCount <= 1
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
        layout,
        carouselAutoplay,
        carouselLoop,
        carouselPauseOnHover,
        carouselPaused,
        carouselInterval,
        slideCount,
    ]);

    useEffect(() => {
        if (!lightboxEnabled || lightboxIndex < 0) return undefined;

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') setLightboxIndex(-1);
            if (event.key === 'ArrowRight') {
                setLightboxIndex((current) => (current + 1) % filteredItems.length);
            }
            if (event.key === 'ArrowLeft') {
                setLightboxIndex((current) => (current - 1 + filteredItems.length) % filteredItems.length);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxEnabled, lightboxIndex, filteredItems.length]);

    const previousSlide = () => {
        setCurrentSlide((current) => (
            current > 0 ? current - 1 : carouselLoop ? slideCount - 1 : 0
        ));
    };

    const nextSlide = () => {
        setCurrentSlide((current) => (
            current < slideCount - 1 ? current + 1 : carouselLoop ? 0 : current
        ));
    };

    const currentLightboxItem = lightboxIndex >= 0 ? filteredItems[lightboxIndex] : null;

    const renderItem = (item, index) => (
    <button
        key={item.id}
        aria-label={item.title || (item.mediaType === 'video' ? 'Play video' : item.alt)}
        type="button"
        onClick={() => lightboxEnabled && setLightboxIndex(index)}
        className="group relative w-full overflow-hidden border bg-gray-100 text-left"
        style={{
            ...(featured && columns > 1 ? featuredPlacement(index, columns) : {}),
            height: featured ? '100%' : undefined,
            borderRadius: `${Math.max(0, Number(gallery?.itemRadius ?? 12))}px`,
            cursor: lightboxEnabled ? 'zoom-in' : 'default',
        }}
    >
        <GalleryPreview item={item} ratioValue={ratioValue} masonry={layout === 'masonry'} featured={featured} videoIndicator={gallery?.videoIndicator} videoPreview={gallery?.videoPreview} />
        {item.badgeImage ? <span className="pointer-events-none absolute left-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white p-1.5"><img src={item.badgeImage} alt="" className="h-full w-full object-contain" /></span> : null}
        {(item.title || item.description || item.category) ? (
            <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent text-white ${gallery?.captionStyle === 'overlay' ? 'p-5' : 'p-3'}`}>
                {item.title ? <div className={gallery?.captionStyle === 'overlay' ? 'text-lg font-semibold leading-tight' : 'text-sm font-semibold'}>{item.title}</div> : null}
                {item.description ? <div className="mt-1 text-xs leading-relaxed text-white/90">{item.description}</div> : null}
                {item.category ? <div className="text-xs text-white/85">{item.category}</div> : null}
            </div>
        ) : null}
    </button>
    );

    return (
        <section className="space-y-5">
            {(data?.title || data?.subtitle) ? (
                <div style={{ textAlign: headingAlign }}>
                    {data?.title ? (
                        <h2 className="text-3xl font-bold md:text-4xl" style={{ color: gallery?.titleColor || '#111827' }}>
                            {data.title}
                        </h2>
                    ) : null}
                    {data?.subtitle ? (
                        <p className="mt-2 text-sm md:text-base" style={{ color: gallery?.subtitleColor || '#6b7280' }}>
                            {data.subtitle}
                        </p>
                    ) : null}
                </div>
            ) : null}

            {(showFilters && categories.length > 0) || enableSearch ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {showFilters && categories.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                            {['all', ...categories].map((category) => (
                                <button
                                    key={category}
                                    type="button"
                                    onClick={() => setActiveCategory(category)}
                                    className="rounded-full border px-3 py-1 text-xs font-medium"
                                    style={activeCategory === category
                                        ? {
                                            backgroundColor: gallery?.accentColor || '#2563eb',
                                            borderColor: gallery?.accentColor || '#2563eb',
                                            color: '#ffffff',
                                        }
                                        : { backgroundColor: '#ffffff', borderColor: '#d1d5db', color: '#374151' }}
                                >
                                    {category === 'all' ? 'All' : category}
                                </button>
                            ))}
                        </div>
                    ) : <span />}
                    {enableSearch ? (
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search gallery..."
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm md:w-72"
                        />
                    ) : null}
                </div>
            ) : null}

            {renderedItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
                    No gallery images found.
                </div>
            ) : (
                <div
                    className="relative"
                    onMouseEnter={() => setCarouselPaused(true)}
                    onMouseLeave={() => setCarouselPaused(false)}
                    onTouchStart={(event) => {
                        touchStartX.current = event.touches?.[0]?.clientX ?? null;
                    }}
                    onTouchEnd={(event) => {
                        if (layout !== 'carousel' || touchStartX.current === null) return;
                        const endX = event.changedTouches?.[0]?.clientX ?? touchStartX.current;
                        const distance = endX - touchStartX.current;
                        touchStartX.current = null;
                        if (Math.abs(distance) < 45) return;
                        if (distance < 0) nextSlide();
                        else previousSlide();
                    }}
                >
                    {layout === 'carousel' && gallery?.carouselArrows !== false && slideCount > 1 ? (
                        <>
                            <button
                                type="button"
                                onClick={previousSlide}
                                disabled={!carouselLoop && currentSlide === 0}
                                aria-label="Previous gallery images"
                                className="absolute left-0 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border bg-white p-2 shadow-md disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <ChevronLeft className="h-5 w-5" />
                            </button>
                            <button
                                type="button"
                                onClick={nextSlide}
                                disabled={!carouselLoop && currentSlide === slideCount - 1}
                                aria-label="Next gallery images"
                                className="absolute right-0 top-1/2 z-10 translate-x-1/2 -translate-y-1/2 rounded-full border bg-white p-2 shadow-md disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <ChevronRight className="h-5 w-5" />
                            </button>
                        </>
                    ) : null}

                    <div className={layout === 'carousel' ? 'overflow-hidden' : ''}>
                        <div
                            className="grid items-start"
                            style={featured
                                ? {
                                    gridTemplateColumns: Array.from({ length: columns }, (_, column) => gallery.wideCenter !== false && columns >= 3 && columns % 2 === 1 && column === Math.floor(columns / 2) ? 'minmax(0, 1.5fr)' : 'minmax(0, 1fr)').join(' '),
                                    gridAutoRows: `${tileHeight}px`,
                                    gap: `${itemGap}px`,
                                }
                                : layout === 'masonry'
                                ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: `${itemGap}px` }
                                : layout === 'carousel'
                                    ? {
                                        gridAutoFlow: 'column',
                                        gridAutoColumns: `calc((100% - ${(columns - 1) * itemGap}px) / ${columns})`,
                                        gap: `${itemGap}px`,
                                        transform: `translateX(calc(-${currentSlide * 100}% - ${currentSlide * itemGap}px))`,
                                        transition: 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1)',
                                        willChange: 'transform',
                                    }
                                    : {
                                        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                                        gap: `${itemGap}px`,
                                    }}
                        >
                            {layout === 'masonry' && !featured
                                ? Array.from({ length: columns }, (_, column) => <div key={column} className="flex min-w-0 flex-col" style={{ gap: itemGap }}>{renderedItems.map((item, index) => index % columns === column ? renderItem(item, index) : null)}</div>)
                                : renderedItems.map(renderItem)}
                        </div>
                    </div>

                    {layout === 'carousel' && gallery?.carouselDots !== false && slideCount > 1 ? (
                        <div className="mt-5 flex justify-center gap-2">
                            {Array.from({ length: slideCount }).map((_, index) => (
                                <button
                                    key={index}
                                    type="button"
                                    onClick={() => setCurrentSlide(index)}
                                    aria-label={`Go to gallery slide ${index + 1}`}
                                    className={`h-2.5 rounded-full transition-all ${currentSlide === index ? 'w-7' : 'w-2.5 opacity-35'}`}
                                    style={{ backgroundColor: gallery?.accentColor || '#2563eb' }}
                                />
                            ))}
                        </div>
                    ) : null}
                </div>
            )}

            {layout !== 'carousel' && paginationMode === 'loadMore' && hasMore ? (
                <div className="flex justify-center">
                    <button
                        type="button"
                        onClick={() => setVisibleCount((current) => Math.min(filteredItems.length, current + pageSize))}
                        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                        Load More
                    </button>
                </div>
            ) : null}

            {currentLightboxItem ? (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label="Gallery preview" onClick={() => setLightboxIndex(-1)}>
                    <div className="relative max-h-[92vh] w-full max-w-5xl" onClick={(event) => event.stopPropagation()}>
                        <button type="button" onClick={() => setLightboxIndex(-1)} aria-label="Close gallery preview" className="absolute right-3 top-3 z-10 rounded-full bg-black/60 p-2 text-white">
                            <X className="h-5 w-5" />
                        </button>
                        {currentLightboxItem.mediaType === 'video' ? <Video data={{ sourceType: currentLightboxItem.sourceType, url: currentLightboxItem.url, autoplay: true, controls: true }} settings={{ video: { aspectRatio: '16 / 9', borderRadius: 12 } }} /> : <img src={currentLightboxItem.url} alt={currentLightboxItem.alt} className="max-h-[92vh] w-full rounded-lg object-contain" />}
                        {currentLightboxItem.title ? <div className="mt-2 text-center text-sm text-gray-200">{currentLightboxItem.title}</div> : null}
                        {currentLightboxItem.description ? <p className="mt-1 text-center text-sm text-gray-300">{currentLightboxItem.description}</p> : null}
                    </div>
                </div>
            ) : null}
        </section>
    );
}

function GalleryPreview({ item, ratioValue, masonry, featured, videoIndicator = 'play', videoPreview = 'poster' }) {
    const style = featured ? { height: '100%' } : masonry ? { height: 'auto', minHeight: item.mediaType === 'video' ? 220 : undefined } : { aspectRatio: ratioValue };
    const imageClass = 'w-full object-cover transition duration-300 group-hover:scale-[1.02]';
    if (item.mediaType !== 'video') return <img src={item.url} alt={item.alt} loading="lazy" className={imageClass} style={style} />;
    const youtubeId = item.sourceType === 'youtube' ? extractYouTubeId(item.url) : '';
    const poster = item.poster || (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : '');
    const isLocal = !['youtube', 'vimeo'].includes(item.sourceType);
    const autoplay = videoPreview === 'autoplay' && isLocal;
    return <div className="relative w-full bg-slate-800" style={style}>
        {autoplay ? <video src={item.url} autoPlay loop muted playsInline className="absolute inset-0 h-full w-full object-cover" /> : poster ? <img src={poster} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : isLocal ? <video src={item.url} muted playsInline preload="metadata" className="absolute inset-0 h-full w-full object-cover" /> : null}
        {videoIndicator === 'none' ? null : <span className="absolute inset-0 grid place-items-center text-white"><span className="grid h-12 w-12 place-items-center rounded-full bg-black/60"><Play aria-hidden="true" size={22} /></span></span>}
    </div>;
}
