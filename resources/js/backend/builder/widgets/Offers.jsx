import { ArrowLeftRight } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { A11y, Autoplay } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';

import { CARD_IMAGE_SIZES, CARD_IMAGE_WIDTHS, responsiveImageProps } from '@/shared/responsiveImage';

import FrontendLink from '@frontend/components/navigation/FrontendLink';

import { getOfferCardContent } from './helpers/offerCardContent';
import { resolveActiveDevice } from './helpers/useInlineStyle';
import { getResponsiveValue } from '../settings/utils/responsiveValues';

import 'swiper/css';

const DynamicIcon = lazy(() => import('@backend/helpers/DynamicIcon'));
const CARD_RATIOS = { portrait: '648/913', square: '1/1', landscape: '16/10' };
const number = (value, fallback, min, max) => value !== '' && value != null && Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;

function OfferArrow({ previous = false }) {
    return <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d={previous ? 'M4.11087 7.45372L10.341 1.22366C10.4851 1.07945 10.6775 1 10.8826 1C11.0877 1 11.2801 1.07945 11.4242 1.22366L11.883 1.68235C12.1815 1.98124 12.1815 2.46703 11.883 2.76547L6.65133 7.9971L11.8888 13.2345C12.0329 13.3787 12.1124 13.571 12.1124 13.776C12.1124 13.9812 12.0329 14.1734 11.8888 14.3178L11.43 14.7763C11.2858 14.9206 11.0935 15 10.8884 15C10.6833 15 10.4909 14.9206 10.3468 14.7763L4.11087 8.54059C3.96643 8.39592 3.88709 8.20277 3.88755 7.99744C3.88709 7.79131 3.96643 7.59827 4.11087 7.45372Z' : 'M11.7828 7.45372L5.72295 1.22366C5.5828 1.07945 5.3957 1 5.1962 1C4.99671 1 4.80961 1.07945 4.66945 1.22366L4.22319 1.68235C3.9328 1.98124 3.9328 2.46703 4.22319 2.76547L9.31178 7.9971L4.21754 13.2345C4.07739 13.3787 4 13.571 4 13.776C4 13.9812 4.07739 14.1734 4.21754 14.3178L4.66381 14.7763C4.80407 14.9206 4.99106 15 5.19056 15C5.39005 15 5.57715 14.9206 5.71731 14.7763L11.7828 8.54059C11.9233 8.39592 12.0004 8.20277 12 7.99744C12.0004 7.79131 11.9233 7.59827 11.7828 7.45372Z'} />
    </svg>;
}

function OfferButton({ item, linked = true }) {
    const Component = linked ? FrontendLink : 'span';
    return <Component {...(linked ? { href: item.buttonLink, title: item.buttonText } : { 'aria-hidden': true })} className="group/offer-button relative isolate inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--offers-button-background)] px-[19px] py-2.5 text-[15px] leading-none font-medium whitespace-nowrap text-[var(--offers-button-text)] no-underline transition-all duration-200 ease-[cubic-bezier(0.455,0.03,0.515,0.955)] after:absolute after:inset-0 after:-z-1 after:bg-[var(--offers-button-background)] after:transition-[opacity,transform] after:duration-500 after:ease-[ease] after:content-[''] after:[transform:translateY(110%)] hover:after:rounded-none hover:after:[transform:translate(0)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current motion-reduce:transition-none motion-reduce:after:transition-none">
                <span className="inline-flex w-full items-center justify-center gap-2 bg-transparent transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.455,0.03,0.515,0.955)] group-hover/offer-button:opacity-0 group-hover/offer-button:[transform:translateY(-150%)] motion-reduce:transition-none">{item.buttonText}</span>
                <span aria-hidden="true" className="absolute top-1/2 left-0 inline-flex w-full items-center justify-center gap-2 bg-transparent whitespace-nowrap opacity-0 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.455,0.03,0.515,0.955)] [transform:translate(0,100%)] group-hover/offer-button:opacity-100 group-hover/offer-button:[transform:translate(0%,-50%)] motion-reduce:transition-none">{item.buttonText}</span>
            </Component>;
}

function OfferCard({ item, index }) {
    const [imageFailed, setImageFailed] = useState(false);
    const [alternate, setAlternate] = useState(false);
    const touchStart = useRef(null);
    const { hasImage, hasMedia, hasDetails, hasButton, canReveal, fullCard } = getOfferCardContent(item, imageFailed);
    const media = item.media || {};
    const imageProps = responsiveImageProps(item.image, { sizes: CARD_IMAGE_SIZES, widths: CARD_IMAGE_WIDTHS });
    const detailsFirst = item.display === 'text';
    const showDetails = hasDetails && (!hasImage || (detailsFirst ? !alternate : alternate));
    const showImage = hasImage && !showDetails;
    const transition = 'origin-bottom transition-[opacity,transform] duration-500 ease-[ease] motion-reduce:transition-none';
    const shown = '[transform:scaleY(1)] opacity-100';
    const hidden = '[transform:scaleY(0)] opacity-0';
    const Card = fullCard ? FrontendLink : 'div';
    if (!hasImage && !hasDetails && !hasButton) return null;

    return <Card className="group/offer relative block aspect-[var(--offers-ratio)] h-[var(--offers-height)] min-h-[var(--offers-min-height)] rounded-[var(--offers-radius)] bg-[var(--offers-background)] text-inherit no-underline max-[576px]:min-h-[var(--offers-mobile-min-height)] max-[576px]:rounded-[min(10px,var(--offers-radius))] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--offers-background)]"
        {...(fullCard ? { href: item.buttonLink, title: item.title || item.buttonText || 'View offer' } : { role: 'group' })}
        aria-label={item.title || item.buttonText || `Offer ${index + 1}`}
        onPointerEnter={(event) => { if (canReveal && event.pointerType === 'mouse') setAlternate(true); }}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse' && !event.currentTarget.querySelector(':focus-visible')) setAlternate(false); }}
        onPointerDown={(event) => { touchStart.current = { x: event.clientX, y: event.clientY }; }}
        onPointerCancel={() => { touchStart.current = null; }}
        onPointerUp={(event) => {
            const start = touchStart.current;
            touchStart.current = null;
            if (!canReveal || event.pointerType === 'mouse' || !start || event.target.closest('a, button')) return;
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) setAlternate((value) => !value);
        }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setAlternate(false); }}>
        {hasImage ? <div inert={!showImage} aria-hidden={!showImage} className={`absolute inset-0 overflow-hidden rounded-[inherit] ${transition} ${canReveal && detailsFirst ? 'z-10 ' + (showImage ? shown : hidden) : shown}`}>
            <img className="block size-full object-cover" loading="lazy" decoding="async" alt={item.title || ''} {...imageProps} onError={(event) => {
                if (event.currentTarget.hasAttribute('srcset')) imageProps.onError(event);
                else setImageFailed(true);
            }} />
            {hasButton && (!canReveal || detailsFirst) ? <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/50 to-transparent p-[var(--offers-padding)]">
                <OfferButton item={item} linked={!fullCard} />
            </div> : null}
        </div> : null}
        {hasDetails || (!hasImage && hasButton) ? <div inert={!showDetails && hasImage} aria-hidden={!showDetails && hasImage}
            className={`absolute inset-0 flex flex-col items-start justify-between gap-5 overflow-y-auto rounded-[inherit] bg-[var(--offers-background)] px-[var(--offers-padding)] py-[calc(var(--offers-padding)+5px)] text-[var(--offers-text)] max-[1399px]:px-[max(15px,calc(var(--offers-padding)-10px))] max-[1399px]:py-[max(20px,calc(var(--offers-padding)-5px))] ${transition} ${canReveal && !detailsFirst ? 'z-10 ' + (showDetails ? shown : hidden) : shown}`}>
            <div>
                {hasMedia ? <div className="mb-[25px] max-[1399px]:mb-[15px] max-[576px]:mb-5">
                    {media.imageSource === 'icon' ? <Suspense fallback={null}><DynamicIcon name={media.image} size={40} /></Suspense> : <img className="h-[45px] w-auto object-contain" src={media.image} alt="" loading="lazy" />}
                </div> : null}
                {hasDetails && item.title ? <h3 className="m-0 font-[family-name:var(--offers-heading-font)] text-[length:var(--offers-card-title-size)] leading-[1.3] font-semibold text-inherit max-[1399px]:text-[length:calc(var(--offers-card-title-size)*.928571)] min-[576px]:max-[767px]:text-[length:calc(var(--offers-card-title-size)*.785714)]">{item.title}</h3> : null}
                {hasDetails && item.subtitle ? <span className="mt-3 block text-[length:var(--offers-text-size)] leading-6 font-medium text-inherit">{item.subtitle}</span> : null}
                {hasDetails && item.description ? <p className="mt-[25px] mb-0 whitespace-pre-line text-[length:var(--offers-text-size)] leading-6 font-normal text-inherit max-[1399px]:mt-5 max-[1399px]:text-[length:calc(var(--offers-text-size)*.9375)] min-[576px]:max-[767px]:mt-[15px]">{item.description}</p> : null}
            </div>
            {hasButton && (!canReveal || !detailsFirst) ? <OfferButton item={item} linked={!fullCard} /> : null}
        </div> : null}
        {canReveal ? <button type="button" title={showDetails ? 'Show image' : 'Show details'} aria-label={showDetails ? 'Show image' : 'Show details'}
            className="pointer-events-none absolute top-3 right-3 z-20 inline-flex size-10 items-center justify-center rounded-full border border-black/10 bg-white/95 text-black opacity-0 shadow-sm focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100"
            onClick={(event) => { event.stopPropagation(); setAlternate((value) => !value); }}><ArrowLeftRight size={18} /></button> : null}
    </Card>;
}

/** Image promotions with hover details, or text offers, in an independent slider. */
export default function Offers({ data = {}, settings = {}, deviceType, isPreview }) {
    const design = settings.offers || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const cardHeight = number(getResponsiveValue(design.cardHeight, activeDevice, 0), 0, 0, 800);
    const cardRatio = CARD_RATIOS[design.cardShape] || CARD_RATIOS.portrait;
    // Only tall cards need a minimum height; it would stretch wide cards back into portrait.
    const autoMinHeight = (height) => cardHeight > 0 || cardRatio !== CARD_RATIOS.portrait ? '0px' : height;
    const items = (Array.isArray(data.items) ? data.items : []).filter((item) => {
        if (!item || typeof item !== 'object') return false;
        const { hasImage, hasDetails, hasButton } = getOfferCardContent(item);
        return hasImage || hasDetails || hasButton;
    });
    const sliderRef = useRef(null);
    const [edges, setEdges] = useState({ start: true, end: false, locked: false });
    const [reducedMotion, setReducedMotion] = useState(true);
    useEffect(() => {
        const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
        const update = () => setReducedMotion(preference.matches);
        update();
        preference.addEventListener('change', update);
        return () => preference.removeEventListener('change', update);
    }, []);
    const showNavigation = design.showNavigation ?? data.showNavigation ?? true;
    const rewind = design.rewind ?? data.rewind ?? true;
    const autoplay = (design.autoplay ?? data.autoplay ?? false) === true && isPreview !== false && !reducedMotion;
    const simulatedDevice = typeof isPreview === 'boolean' ? deviceType : undefined;
    const columns = (device, fallback) => Math.round(number(design.columns?.[device], fallback, 1, 6));
    const breakpoints = simulatedDevice ? undefined : {
        0: { slidesPerView: columns('mobile', 1) },
        576: { slidesPerView: columns('tablet', 2) },
        992: { slidesPerView: Math.min(columns('desktop', 4), 3) },
        1200: { slidesPerView: columns('desktop', 4) },
    };
    const syncEdges = (swiper) => setEdges((previous) => (
        previous.start === swiper.isBeginning && previous.end === swiper.isEnd && previous.locked === swiper.isLocked
            ? previous : { start: swiper.isBeginning, end: swiper.isEnd, locked: swiper.isLocked }
    ));
    if (!items.length && isPreview !== false) return null;

    return <section className="builder-offers group/offers mx-auto w-full font-[family-name:var(--offers-text-font)]" aria-label={data.title || 'Offers'} data-device={simulatedDevice} style={{
        '--offers-height': cardHeight > 0 ? `${cardHeight}px` : 'auto',
        '--offers-ratio': cardRatio,
        '--offers-min-height': autoMinHeight(activeDevice === 'mobile' ? '300px' : '400px'),
        '--offers-mobile-min-height': autoMinHeight('300px'),
        '--offers-radius': `${number(design.cardRadius, 15, 0, 60)}px`,
        '--offers-padding': `${number(design.cardPadding, 30, 12, 60)}px`,
        '--offers-background': design.cardColor || 'var(--brand-primary, #0067ee)',
        '--offers-text': design.textColor || '#ffffff',
        '--offers-button-background': design.buttonColor || '#ffffff',
        '--offers-button-text': design.buttonTextColor || '#111111',
        '--offers-title-color': design.titleColor || '#111111',
        '--offers-title-size': `${number(design.titleSize, 50, 20, 80)}px`,
        '--offers-title-gap': `${number(design.titleGap, 50, 0, 120)}px`,
        '--offers-card-title-size': `${number(design.cardTitleSize, 28, 16, 48)}px`,
        '--offers-text-size': `${number(design.textSize, 16, 12, 28)}px`,
        '--offers-heading-font': design.headingFont || 'inherit',
        '--offers-text-font': design.textFont || 'inherit',
        textAlign: design.titleAlign || 'center',
    }}>
        {data.title ? <h2 className="mt-0 mb-[var(--offers-title-gap)] font-[family-name:var(--offers-heading-font)] text-[length:var(--offers-title-size)] leading-[1.2] font-semibold text-[var(--offers-title-color)] max-[1399px]:text-[length:calc(var(--offers-title-size)*.9)] max-[1199px]:text-[length:calc(var(--offers-title-size)*.84)] max-[991px]:text-[length:calc(var(--offers-title-size)*.8)] max-[767px]:text-[length:calc(var(--offers-title-size)*.7)] max-[576px]:text-[length:calc(var(--offers-title-size)*.64)] max-[576px]:leading-[1.4] group-data-[device=tablet]/offers:text-[length:calc(var(--offers-title-size)*.8)] group-data-[device=mobile]/offers:text-[length:calc(var(--offers-title-size)*.64)]">{data.title}</h2> : null}
        {items.length ? <div className="group/offer-slider relative isolate text-left" onFocusCapture={() => sliderRef.current?.autoplay?.pause()} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && autoplay) sliderRef.current?.autoplay?.resume(); }}>
            <Swiper modules={[A11y, Autoplay]} slidesPerView={simulatedDevice ? columns(simulatedDevice, simulatedDevice === 'desktop' ? 4 : simulatedDevice === 'tablet' ? 2 : 1) : 1}
                speed={reducedMotion ? 0 : 1500} spaceBetween={number(design.gap, 15, 0, 80)}
                autoplay={autoplay ? { delay: number(design.autoplayDelay ?? data.autoplayDelay, 2500, 1000, 20000), disableOnInteraction: false, pauseOnMouseEnter: true } : false}
                breakpoints={breakpoints} watchOverflow rewind={rewind}
                onSwiper={(swiper) => { sliderRef.current = swiper; syncEdges(swiper); }}
                onSlideChange={syncEdges} onResize={syncEdges} onLock={syncEdges} onUnlock={syncEdges}
                key={`${autoplay}-${simulatedDevice}-${items.length}-${JSON.stringify(design.columns)}`}>
                {items.map((item, index) => <SwiperSlide className="h-auto!" key={`${index}-${item.image || ''}`}><OfferCard item={item} index={index} /></SwiperSlide>)}
            </Swiper>
            {showNavigation && !edges.locked ? <div className="pointer-events-none invisible absolute inset-0 -inset-x-6 z-5 flex [transform:translateY(8px)] items-center justify-between opacity-0 transition-[opacity,visibility,transform] duration-200 ease-[ease] group-hover/offer-slider:visible group-hover/offer-slider:[transform:translateY(0)] group-hover/offer-slider:opacity-100 group-focus-within/offer-slider:visible group-focus-within/offer-slider:[transform:translateY(0)] group-focus-within/offer-slider:opacity-100 max-[1399px]:inset-x-0 max-[576px]:hidden group-data-[device=mobile]/offers:hidden">
                <button className="pointer-events-auto inline-flex size-12 cursor-pointer items-center justify-center rounded-full border border-[#eee] bg-white p-0 text-black transition-colors duration-500 hover:border-[var(--offers-background)] hover:bg-[var(--offers-background)] hover:text-[var(--brand-on-primary,#fff)] disabled:opacity-20 max-[1199px]:size-[42px]" type="button" title="Previous offer" aria-label="Previous offer" disabled={edges.start && !rewind} onClick={(event) => { event.stopPropagation(); sliderRef.current?.slidePrev(); }}><OfferArrow previous /></button>
                <button className="pointer-events-auto inline-flex size-12 cursor-pointer items-center justify-center rounded-full border border-[#eee] bg-white p-0 text-black transition-colors duration-500 hover:border-[var(--offers-background)] hover:bg-[var(--offers-background)] hover:text-[var(--brand-on-primary,#fff)] disabled:opacity-20 max-[1199px]:size-[42px]" type="button" title="Next offer" aria-label="Next offer" disabled={edges.end && !rewind} onClick={(event) => { event.stopPropagation(); sliderRef.current?.slideNext(); }}><OfferArrow /></button>
            </div> : null}
        </div> : <p>Add an offer from the Content tab.</p>}


    </section>;
}
