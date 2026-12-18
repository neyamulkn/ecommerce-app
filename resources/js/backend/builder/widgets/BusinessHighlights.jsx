import { useEffect, useMemo, useState } from 'react';

import { resolveActiveDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || min));

const polarPoint = (radius, angle) => {
    const radians = (angle - 90) * (Math.PI / 180);

    return {
        x: 250 + (radius * Math.cos(radians)),
        y: 250 + (radius * Math.sin(radians)),
    };
};

const createSegmentPath = (startAngle, endAngle, gapWidth) => {
    const outerInset = ((gapWidth / 2) / 232) * (180 / Math.PI);
    const innerInset = ((gapWidth / 2) / 116) * (180 / Math.PI);
    const outerStart = polarPoint(232, startAngle + outerInset);
    const outerEnd = polarPoint(232, endAngle - outerInset);
    const innerEnd = polarPoint(116, endAngle - innerInset);
    const innerStart = polarPoint(116, startAngle + innerInset);
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;

    return [
        `M ${outerStart.x} ${outerStart.y}`,
        `A 232 232 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
        `L ${innerEnd.x} ${innerEnd.y}`,
        `A 116 116 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
        'Z',
    ].join(' ');
};

export default function BusinessHighlights({ data = {}, settings = {}, deviceType }) {
    const items = useMemo(() => (Array.isArray(data?.items) ? data.items.filter(Boolean).slice(0, 12) : []), [data?.items]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [hoveredIndex, setHoveredIndex] = useState(null);
    const [autoPaused, setAutoPaused] = useState(false);
    const showcase = settings?.businessHighlights || settings?.interactiveShowcase || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const sectionHeight = resolveResponsiveNumber(showcase?.heightByDevice, activeDevice, 620, 420, 900);
    const activeIndex = hoveredIndex ?? selectedIndex;
    const activeItem = items[activeIndex] || items[0];
    const circleSize = clamp(showcase.circleSize ?? 460, 300, 640);
    const overlayOpacity = clamp(showcase.overlayOpacity ?? 58, 0, 90) / 100;
    const autoRotate = showcase.autoRotate ?? data?.autoRotate ?? true;
    const autoRotateInterval = showcase.autoRotateInterval ?? data?.autoRotateInterval ?? 5;
    const segmentAngle = items.length ? 360 / items.length : 360;
    const segmentGap = clamp(showcase.segmentGap ?? showcase.dividerWidth ?? 5, 1, 12);
    const segmentBorderWidth = clamp(showcase.segmentBorderWidth ?? 1.5, 0, 4);

    useEffect(() => {
        setSelectedIndex((current) => Math.min(current, Math.max(0, items.length - 1)));
        setHoveredIndex(null);
    }, [items.length]);

    useEffect(() => {
        if (!autoRotate || autoPaused || items.length < 2) return undefined;
        const interval = window.setInterval(() => {
            setSelectedIndex((current) => (current + 1) % items.length);
        }, clamp(autoRotateInterval, 3, 15) * 1000);

        return () => window.clearInterval(interval);
    }, [autoPaused, autoRotate, autoRotateInterval, items.length]);

    if (!items.length) {
        return <div className="flex min-h-56 items-center justify-center rounded border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500">Add showcase items</div>;
    }

    const selectItem = (index, event) => {
        event?.stopPropagation();
        setSelectedIndex(index);
    };
    return (
        <section
            className="relative isolate flex overflow-hidden"
            onPointerEnter={() => setAutoPaused(true)}
            onPointerLeave={() => {
                setAutoPaused(false);
                setHoveredIndex(null);
            }}
            onFocusCapture={() => setAutoPaused(true)}
            onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setAutoPaused(false);
            }}
            style={{
                minHeight: sectionHeight,
                backgroundColor: showcase.backgroundColor || '#0f172a',
                color: showcase.textColor || '#ffffff',
            }}
        >
            <div className="absolute inset-0 -z-20">
                {items.map((item, index) => item?.backgroundImage ? (
                    <img
                        key={`${item.id || index}-${item.backgroundImage}`}
                        src={item.backgroundImage}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover transition-opacity duration-700"
                        style={{ opacity: index === activeIndex ? 1 : 0 }}
                    />
                ) : null)}
            </div>
            <div className="absolute inset-0 -z-10" style={{ backgroundColor: showcase.overlayColor || '#020617', opacity: overlayOpacity }} />

            <div className="mx-auto flex w-full items-center px-5 py-14 sm:px-8" style={{ maxWidth: clamp(showcase.maxWidth ?? 1240, 760, 1600) }}>
                <div className="grid w-full items-center gap-10 md:grid-cols-[minmax(300px,520px)_1fr] lg:gap-16">
                    <div className="hidden justify-center md:flex">
                        <div className="relative aspect-square w-full" style={{ maxWidth: circleSize }} onPointerLeave={() => setHoveredIndex(null)}>
                            <svg viewBox="0 0 500 500" className="absolute inset-0 h-full w-full overflow-visible drop-shadow-2xl" aria-label={data.centerLabel || 'Interactive showcase'}>
                                {items.map((item, index) => {
                                    const startAngle = index * segmentAngle;
                                    const endAngle = (index + 1) * segmentAngle;
                                    const labelPoint = polarPoint(174, (startAngle + endAngle) / 2);
                                    const isActive = index === activeIndex;

                                    return (
                                        <g
                                            key={item.id || index}
                                            role="button"
                                            tabIndex="0"
                                            aria-pressed={isActive}
                                            aria-label={item.label || item.title || `Item ${index + 1}`}
                                            className="cursor-pointer outline-none"
                                            onPointerDown={(event) => event.stopPropagation()}
                                            onPointerEnter={() => setHoveredIndex(index)}
                                            onFocus={() => setHoveredIndex(index)}
                                            onBlur={() => setHoveredIndex(null)}
                                            onClick={(event) => selectItem(index, event)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter' || event.key === ' ') {
                                                    event.preventDefault();
                                                    selectItem(index, event);
                                                }
                                            }}
                                        >
                                            <path
                                                d={createSegmentPath(startAngle, endAngle, segmentGap + segmentBorderWidth)}
                                                fill={isActive ? (showcase.activeSegmentColor || '#2563eb') : (showcase.segmentColor || '#64748b')}
                                                fillOpacity={clamp(isActive ? (showcase.activeSegmentOpacity ?? 88) : (showcase.segmentOpacity ?? 55), 0, 100) / 100}
                                                stroke={showcase.segmentBorderColor || showcase.segmentDividerColor || '#cbd5e1'}
                                                strokeWidth={segmentBorderWidth}
                                                className="transition-all duration-300"
                                                style={{ filter: isActive ? 'brightness(1.08) drop-shadow(0 8px 15px rgba(0,0,0,.3))' : 'none' }}
                                            />
                                            <foreignObject x={labelPoint.x - 47} y={labelPoint.y - 24} width="94" height="48" pointerEvents="none">
                                                <div className="flex h-full w-full items-center justify-center px-1 text-center font-bold uppercase leading-tight tracking-wide" style={{ color: showcase.segmentTextColor || '#ffffff', fontSize: items.length > 10 ? 9 : items.length > 8 ? 10 : 11 }}>
                                                    {item.label || item.title || `Item ${index + 1}`}
                                                </div>
                                            </foreignObject>
                                        </g>
                                    );
                                })}
                            </svg>

                            <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 grid h-[43%] w-[43%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 px-4 text-center shadow-2xl" style={{ backgroundColor: showcase.centerColor || '#ffffff', borderColor: showcase.activeSegmentColor || '#2563eb', color: showcase.centerTextColor || '#0f172a' }}>
                                <span className="text-base font-bold uppercase tracking-wide lg:text-lg">{data.centerLabel || 'Showcase'}</span>
                            </div>
                        </div>
                    </div>

                    <div className="min-w-0">
                        <div className="scrollbar-thin mb-8 flex gap-2 overflow-x-auto pb-2 md:hidden" role="tablist" aria-label={data.centerLabel || 'Showcase items'}>
                            {items.map((item, index) => (
                                <button
                                    key={item.id || index}
                                    type="button"
                                    role="tab"
                                    aria-selected={index === activeIndex}
                                    onClick={(event) => selectItem(index, event)}
                                    className="shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition"
                                    style={index === activeIndex
                                        ? { backgroundColor: showcase.activeSegmentColor || '#2563eb', borderColor: showcase.activeSegmentColor || '#2563eb', color: showcase.segmentTextColor || '#ffffff' }
                                        : { backgroundColor: showcase.mobileTabColor || 'rgba(255,255,255,.12)', borderColor: showcase.segmentDividerColor || 'rgba(255,255,255,.5)', color: showcase.segmentTextColor || '#ffffff' }}
                                >
                                    {item.label || item.title || `Item ${index + 1}`}
                                </button>
                            ))}
                        </div>

                        <div key={activeIndex} className="animate-in fade-in slide-in-from-bottom-2 duration-500" aria-live="polite">
                            {activeItem?.label ? <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em]" style={{ color: showcase.accentColor || '#60a5fa' }}>{activeItem.label}</p> : null}
                            {activeItem?.title ? <h2 className="text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl" style={{ color: showcase.titleColor || '#ffffff' }}>{activeItem.title}</h2> : null}
                            {activeItem?.description ? <p className="mt-5 max-w-2xl whitespace-pre-line text-base leading-7 sm:text-lg" style={{ color: showcase.descriptionColor || '#e2e8f0' }}>{activeItem.description}</p> : null}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}
