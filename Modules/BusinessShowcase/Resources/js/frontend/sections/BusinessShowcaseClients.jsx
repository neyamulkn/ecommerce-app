import { ArrowRight, ChevronLeft, ChevronRight, Handshake } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import ClientLogoCard from '../components/ClientLogoCard';
import { getClients } from '../services/businessShowcaseClientService';

const setting = (settings, key, fallback) => settings?.[key] ?? fallback;
const logoSizes = { small: 48, medium: 64, large: 80 };

export default function BusinessShowcaseClients({ data = {}, settings = {}, deviceType }) {
    const trackRef = useRef(null);
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const limit = Math.max(1, Math.min(Number(data.limit) || 12, 24));
    const columnsByDevice = settings?.columnsByDevice || {};
    const columnsDesktop = Math.max(2, Math.min(Number(columnsByDevice.desktop ?? setting(settings, 'columnsDesktop', setting(settings, 'columns', 5))) || 5, 6));
    const columnsTablet = Math.max(2, Math.min(Number(columnsByDevice.tablet ?? setting(settings, 'columnsTablet', 3)) || 3, 4));
    const columnsMobile = Math.max(1, Math.min(Number(columnsByDevice.mobile ?? setting(settings, 'columnsMobile', 2)) || 2, 2));
    const activeColumns = deviceType === 'mobile'
        ? columnsMobile
        : (deviceType === 'tablet' ? columnsTablet : columnsDesktop);
    const activeDevice = deviceType === 'mobile' ? 'mobile' : (deviceType === 'tablet' ? 'tablet' : 'desktop');
    const defaultCardGaps = { desktop: 20, tablet: 16, mobile: 10 };
    const cardGap = Math.max(0, Math.min(Number(settings?.cardGapByDevice?.[activeDevice] ?? defaultCardGaps[activeDevice]) || 0, 48));
    const defaultSectionSpace = activeDevice === 'mobile' ? 40 : (activeDevice === 'tablet' ? 48 : 56);
    const sectionSpace = settings?.sectionPaddingByDevice?.[activeDevice] || {};
    const sectionPaddingTop = Math.max(0, Math.min(Number(sectionSpace.top ?? defaultSectionSpace) || 0, 140));
    const sectionPaddingBottom = Math.max(0, Math.min(Number(sectionSpace.bottom ?? defaultSectionSpace) || 0, 140));
    const logoHeight = logoSizes[setting(settings, 'logoSize', '')]
        || Math.max(32, Math.min(Number(setting(settings, 'logoHeight', 64)) || 64, 120));
    const displayStyle = setting(settings, 'displayStyle', 'logo-wall') === 'cards' ? 'cards' : 'logo-wall';
    const showName = setting(settings, 'showName', true) !== false;
    const showDescription = setting(settings, 'showDescription', false) === true;
    const eyebrow = String(data.eyebrow || '').trim();
    const title = String(data.title || '').trim();
    const subtitle = String(data.subtitle || '').trim();
    const buttonText = String(data.buttonText || '').trim();
    const headingAlignment = settings.headingAlignment === 'left' ? 'left' : 'center';
    const carousel = settings.displayMode !== 'grid';
    const showSliderArrows = settings.showSliderArrows !== false;
    const sideSliderArrows = settings.sliderArrowPosition !== 'below';
    const viewAllLink = !loading && buttonText ? <Link to={data.buttonLink || '/clients'}>{buttonText} <ArrowRight size={17} /></Link> : null;
    const moveCarousel = (direction) => {
        const track = trackRef.current;
        if (!track) return;
        track.scrollBy({ left: direction * Math.max(220, track.clientWidth * .82), behavior: 'smooth' });
    };

    const requestParams = useMemo(() => ({
        limit,
        featured_only: data.featuredOnly === true ? 1 : undefined,
        relationship: ['client', 'partner'].includes(data.relationship) ? data.relationship : undefined,
    }), [data.featuredOnly, data.relationship, limit]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);

        getClients(requestParams, { signal: controller.signal })
            .then((response) => setClients(response?.data?.items || []))
            .catch((error) => {
                if (error?.code !== 'ERR_CANCELED') setClients([]);
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [requestParams]);

    if (!loading && clients.length === 0) return null;

    return (
        <section
            className={`bs-clients-section bs-clients-section--${displayStyle}`}
            style={{ paddingTop: `${sectionPaddingTop}px`, paddingBottom: `${sectionPaddingBottom}px` }}
        >
            <div className="bs-shell">
                <div className="bs-collection-header">
                    {eyebrow || title || subtitle ? <header className="bs-clients-heading" style={{ marginInline: headingAlignment === 'left' ? 0 : 'auto', textAlign: headingAlignment }}>
                        {eyebrow ? <p className="bs-kicker" style={{ justifyContent: headingAlignment === 'left' ? 'flex-start' : 'center' }}><Handshake size={16} /> {eyebrow}</p> : null}
                        {title ? <h2>{title}</h2> : null}
                        {subtitle ? <p>{subtitle}</p> : null}
                    </header> : null}
                    {viewAllLink ? <div className="bs-clients-view-all bs-collection-view-all bs-collection-view-all--desktop">{viewAllLink}</div> : null}
                </div>

                <div className={carousel ? `bs-collection-slider-wrap${sideSliderArrows && showSliderArrows ? ' has-side-controls' : ''}` : undefined}>
                    <div ref={trackRef} className={`bs-clients-grid${carousel ? ' bs-collection-slider' : ''}`} style={{ '--bs-client-columns-desktop': columnsDesktop, '--bs-client-columns-tablet': columnsTablet, '--bs-client-columns-mobile': columnsMobile, '--bs-collection-columns': activeColumns, '--bs-collection-gap': `${cardGap}px`, gap: `${cardGap}px`, gridTemplateColumns: carousel ? 'none' : `repeat(${activeColumns}, minmax(0, 1fr))` }} aria-live="polite">
                        {loading ? Array.from({ length: Math.min(activeColumns * 2, limit) }, (_, index) => <div className="bs-client-card is-loading" key={index} />) : clients.map((client) => <ClientLogoCard client={client} logoHeight={logoHeight} showDescription={showDescription} showName={showName} key={client.id} />)}
                    </div>
                    {carousel && showSliderArrows && !loading && clients.length > activeColumns ? <div className={`bs-collection-slider-controls${sideSliderArrows ? ' is-sides' : ' is-below'}`} aria-label="Client carousel controls">
                        <button type="button" onClick={() => moveCarousel(-1)} aria-label="Show previous clients"><ChevronLeft size={20} /></button>
                        <button type="button" onClick={() => moveCarousel(1)} aria-label="Show next clients"><ChevronRight size={20} /></button>
                    </div> : null}
                </div>

                {viewAllLink ? <div className="bs-clients-view-all bs-collection-view-all bs-collection-view-all--mobile">{viewAllLink}</div> : null}
            </div>
        </section>
    );
}
