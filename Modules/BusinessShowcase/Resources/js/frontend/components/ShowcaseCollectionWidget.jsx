import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';

const clamp = (value, min, max, fallback) => Math.max(min, Math.min(Number(value) || fallback, max));

export default function ShowcaseCollectionWidget({
    data,
    settings,
    deviceType,
    items,
    loading,
    icon: Icon,
    gridClassName,
    variantClassName = '',
    defaultColumns,
    maxColumnsByDevice = {},
    renderItem,
    carousel = true,
    defaultSliderArrowPosition = 'below',
}) {
    const trackRef = useRef(null);
    const columns = settings?.columnsByDevice || {};
    const desktopColumns = clamp(columns.desktop, 2, maxColumnsByDevice.desktop || 6, defaultColumns.desktop);
    const tabletColumns = clamp(columns.tablet, 1, maxColumnsByDevice.tablet || 4, defaultColumns.tablet);
    const mobileColumns = clamp(columns.mobile, 1, maxColumnsByDevice.mobile || 2, defaultColumns.mobile);
    const activeDevice = deviceType === 'mobile' ? 'mobile' : (deviceType === 'tablet' ? 'tablet' : 'desktop');
    const activeColumns = deviceType === 'mobile'
        ? mobileColumns
        : (deviceType === 'tablet' ? tabletColumns : desktopColumns);
    const defaultSectionSpace = activeDevice === 'mobile' ? 44 : (activeDevice === 'tablet' ? 52 : 56);
    const sectionSpace = settings?.sectionPaddingByDevice?.[activeDevice] || {};
    const sectionPaddingTop = clamp(sectionSpace.top, 0, 160, defaultSectionSpace);
    const sectionPaddingBottom = clamp(sectionSpace.bottom, 0, 160, defaultSectionSpace);
    const defaultCardGaps = { desktop: 20, tablet: 16, mobile: 10 };
    const cardGap = clamp(settings?.cardGapByDevice?.[activeDevice], 0, 48, defaultCardGaps[activeDevice]);
    const defaultCardTitleSizes = { desktop: 16, tablet: 15, mobile: 14 };
    const cardTitleSize = clamp(settings?.cardTitleSizeByDevice?.[activeDevice], 12, 28, defaultCardTitleSizes[activeDevice]);
    const cardTitleWeight = clamp(settings?.cardTitleWeight, 400, 700, 400);
    const eyebrow = String(data.eyebrow || '').trim();
    const title = String(data.title || '').trim();
    const subtitle = String(data.subtitle || '').trim();
    const buttonText = String(data.buttonText || '').trim();
    const headingAlignment = settings?.headingAlignment === 'left' ? 'left' : 'center';
    const showSliderArrows = settings?.showSliderArrows !== false;
    const sideSliderArrows = (settings?.sliderArrowPosition || defaultSliderArrowPosition) === 'sides';
    const viewAllLink = !loading && buttonText ? <Link to={data.buttonLink}>{buttonText} <ArrowRight size={17} /></Link> : null;
    const moveCarousel = (direction) => {
        const track = trackRef.current;
        if (!track) return;
        track.scrollBy({ left: direction * Math.max(260, track.clientWidth * .82), behavior: 'smooth' });
    };

    if (!loading && items.length === 0) return null;

    return (
        <section
            className={`bs-showcase-widget ${variantClassName}`.trim()}
            style={{
                paddingTop: `${sectionPaddingTop}px`,
                paddingBottom: `${sectionPaddingBottom}px`,
                '--bs-card-title-size': `${cardTitleSize}px`,
                '--bs-card-title-weight': cardTitleWeight,
                '--bs-collection-gap': `${cardGap}px`,
            }}
        >
            <div className="bs-shell">
                <div className="bs-collection-header">
                    {eyebrow || title || subtitle ? <header className="bs-showcase-widget__heading" style={{ marginInline: headingAlignment === 'left' ? 0 : 'auto', textAlign: headingAlignment }}>
                        {eyebrow ? <p className="bs-kicker" style={{ justifyContent: headingAlignment === 'left' ? 'flex-start' : 'center' }}>{Icon ? <Icon size={16} /> : null} {eyebrow}</p> : null}
                        {title ? <h2>{title}</h2> : null}
                        {subtitle ? <p>{subtitle}</p> : null}
                    </header> : null}
                    {viewAllLink ? <div className="bs-clients-view-all bs-collection-view-all bs-collection-view-all--desktop">{viewAllLink}</div> : null}
                </div>

                <div className={carousel ? `bs-collection-slider-wrap${sideSliderArrows && showSliderArrows ? ' has-side-controls' : ''}` : undefined}>
                    <div
                        ref={trackRef}
                        className={`${gridClassName}${carousel ? ' bs-collection-slider' : ''}`}
                        style={carousel ? { '--bs-collection-columns': activeColumns } : { gridTemplateColumns: `repeat(${activeColumns}, minmax(0, 1fr))` }}
                        aria-live="polite"
                    >
                        {loading
                            ? Array.from({ length: activeColumns * 2 }, (_, index) => <div className="bs-showcase-widget__skeleton" key={index}><span /><i /><i /></div>)
                            : items.map(renderItem)}
                    </div>
                    {carousel && showSliderArrows && !loading && items.length > activeColumns ? <div className={`bs-collection-slider-controls${sideSliderArrows ? ' is-sides' : ' is-below'}`} aria-label="Carousel controls">
                        <button type="button" onClick={() => moveCarousel(-1)} aria-label="Show previous items"><ChevronLeft size={20} /></button>
                        <button type="button" onClick={() => moveCarousel(1)} aria-label="Show next items"><ChevronRight size={20} /></button>
                    </div> : null}
                </div>

                {viewAllLink ? <div className="bs-clients-view-all bs-collection-view-all bs-collection-view-all--mobile">{viewAllLink}</div> : null}
            </div>
        </section>
    );
}
