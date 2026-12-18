import { Monitor, MonitorSmartphone, TabletSmartphone } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

const activeDeviceName = (deviceType) => (
    ['desktop', 'tablet', 'mobile'].includes(deviceType) ? deviceType : 'desktop'
);

const DeviceIcon = ({ device }) => {
    const Icon = device === 'mobile' ? MonitorSmartphone : device === 'tablet' ? TabletSmartphone : Monitor;
    return <Icon className="h-3.5 w-3.5 text-blue-500" />;
};

export default function CarouselStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const device = activeDeviceName(deviceType);
    const carousel = settings?.carousel || {};
    const items = Array.isArray(content?.items) ? content.items : [];
    const hasItems = items.length > 0;
    const hasLinks = items.some((item) => Boolean(String(item?.linkValue || '').trim()));
    const hasImages = items.some((item) => (
        ['image', 'image-icon'].includes(item?.mediaType)
        && Boolean(String(item?.image || '').trim())
    ));
    const hasIcons = items.some((item) => ['icon', 'image-icon'].includes(item?.mediaType));
    const hasPlainItems = items.some((item) => item?.mediaType === 'icon' || !String(item?.image || '').trim());
    const hasTitles = items.some((item) => Boolean(String(item?.title || '').trim()));
    const hasDescriptions = items.some((item) => Boolean(String(item?.description || '').trim()));
    const movement = carousel.movement === 'marquee' ? 'marquee' : 'slide';
    const itemsVisible = toResponsiveObject(carousel.itemsVisibleByDevice);
    const activeItemsVisible = Number(getResponsiveValue(itemsVisible, device, device === 'mobile' ? 1 : device === 'tablet' ? 2 : 4));
    const update = (key, value) => onChange('carousel', { ...carousel, [key]: value });

    return (
        <div className="space-y-2">
            <section className="rounded-xl border border-blue-100 bg-linear-to-br from-blue-50 to-white p-3 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                    <div>
                        <h3 className="text-xs font-bold text-slate-800">Carousel Movement</h3>
                        <p className="mt-0.5 text-[10px] text-slate-500">Carousel-only behavior; no grid or list mode.</p>
                    </div>
                    <span className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px] font-semibold capitalize text-blue-600 shadow-sm">
                        <DeviceIcon device={device} /> {device}
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                    {[
                        { value: 'slide', label: 'Slide' },
                        { value: 'marquee', label: 'Continuous' },
                    ].map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => update('movement', option.value)}
                            className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${movement === option.value ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </section>

            <GroupHeader id="carousel_behavior" title="Behavior" defaultOpen>
                {movement === 'slide' ? (
                    <>
                        <RangeControl
                            label={<span className="flex items-center gap-1">Items Visible <DeviceIcon device={device} /></span>}
                            value={Number.isFinite(activeItemsVisible) ? activeItemsVisible : 4}
                            min={1}
                            max={8}
                            onChange={(value) => update('itemsVisibleByDevice', { ...itemsVisible, [device]: value })}
                        />
                        <ToggleControl label="Autoplay" checked={carousel.autoplay !== false} onChange={(checked) => update('autoplay', checked)} />
                        {carousel.autoplay !== false ? (
                            <RangeControl label="Autoplay Interval" value={Number(carousel.interval ?? 3500)} min={1000} max={15000} step={250} suffix="ms" onChange={(value) => update('interval', value)} />
                        ) : null}
                        <RangeControl label="Transition Speed" value={Number(carousel.transitionDuration ?? 500)} min={100} max={2000} step={50} suffix="ms" onChange={(value) => update('transitionDuration', value)} />
                        <ToggleControl label="Infinite Loop" checked={carousel.loop !== false} onChange={(checked) => update('loop', checked)} />
                        <ToggleControl label="Show Arrows" checked={carousel.showArrows !== false} onChange={(checked) => update('showArrows', checked)} />
                        <ToggleControl label="Show Dots" checked={carousel.showDots === true} onChange={(checked) => update('showDots', checked)} />
                    </>
                ) : (
                    <>
                        <SelectControl label="Direction" value={carousel.direction || 'left'} onChange={(value) => update('direction', value)} options={[{ value: 'left', label: 'Move Left' }, { value: 'right', label: 'Move Right' }]} />
                        <RangeControl label="Loop Duration" value={Number(carousel.marqueeDuration ?? 28)} min={5} max={180} suffix="s" onChange={(value) => update('marqueeDuration', value)} />
                        <RangeControl label="Item Width" value={Number(carousel.marqueeItemWidth ?? 240)} min={80} max={800} suffix="px" onChange={(value) => update('marqueeItemWidth', value)} />
                    </>
                )}
                <ToggleControl label="Pause On Hover" checked={carousel.pauseOnHover !== false} onChange={(checked) => update('pauseOnHover', checked)} />
                <RangeControl label="Item Gap" value={Number(carousel.gap ?? 20)} min={0} max={100} suffix="px" onChange={(value) => update('gap', value)} />
            </GroupHeader>

            {hasItems ? (
            <GroupHeader id="carousel_item" title="Item Style" defaultOpen={false}>
                <RangeControl label="Minimum Height" value={Number(carousel.itemHeight ?? 180)} min={44} max={800} suffix="px" onChange={(value) => update('itemHeight', value)} />
                <RangeControl label="Corner Radius" value={Number(carousel.itemRadius ?? 18)} min={0} max={80} suffix="px" onChange={(value) => update('itemRadius', value)} />
                <RangeControl label="Border Width" value={Number(carousel.borderWidth ?? 1)} min={0} max={10} suffix="px" onChange={(value) => update('borderWidth', value)} />
                <ColorControl label="Background" value={carousel.itemBackground || '#ffffff'} onChange={(value) => update('itemBackground', value)} defaultColor="#ffffff" />
                <ColorControl label="Border Color" value={carousel.borderColor || '#e2e8f0'} onChange={(value) => update('borderColor', value)} defaultColor="#e2e8f0" />
                <SelectControl label="Content Alignment" value={carousel.contentAlign || 'left'} onChange={(value) => update('contentAlign', value)} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} />
                {hasLinks ? (
                    <>
                        {hasTitles ? (
                        <SelectControl
                            label="Clickable Area"
                            value={carousel.clickableArea || 'box'}
                            onChange={(value) => update('clickableArea', value)}
                            options={[
                                { value: 'box', label: 'Whole Box' },
                                { value: 'title', label: 'Title Only' },
                            ]}
                        />
                        ) : null}
                        <ToggleControl label="Show Link Arrow" checked={carousel.showLinkArrow !== false} onChange={(checked) => update('showLinkArrow', checked)} />
                    </>
                ) : null}
                {hasPlainItems ? <ColorControl label="Text Color" value={carousel.textColor || '#0f172a'} onChange={(value) => update('textColor', value)} defaultColor="#0f172a" /> : null}
                {hasTitles ? <RangeControl label="Title Size" value={Number(carousel.titleSize ?? 17)} min={10} max={64} suffix="px" onChange={(value) => update('titleSize', value)} /> : null}
                {hasDescriptions ? <RangeControl label="Description Size" value={Number(carousel.descriptionSize ?? 14)} min={9} max={40} suffix="px" onChange={(value) => update('descriptionSize', value)} /> : null}
            </GroupHeader>
            ) : null}

            {hasImages || hasIcons ? (
            <GroupHeader id="carousel_media" title={hasImages && hasIcons ? 'Image & Icon' : hasImages ? 'Image' : 'Icon'} defaultOpen={false}>
                {hasIcons ? (
                <>
                <SelectControl
                    label="Icon Position"
                    value={carousel.iconPosition || 'top'}
                    onChange={(value) => update('iconPosition', value)}
                    options={[
                        { value: 'top', label: 'Above Text' },
                        { value: 'left', label: 'Left of Text' },
                        { value: 'right', label: 'Right of Text' },
                    ]}
                />
                {['left', 'right'].includes(carousel.iconPosition) ? (
                    <RangeControl label="Icon & Text Gap" value={Number(carousel.iconContentGap ?? 14)} min={0} max={80} suffix="px" onChange={(value) => update('iconContentGap', value)} />
                ) : null}
                <RangeControl label="Icon Size" value={Number(carousel.iconSize ?? 21)} min={10} max={80} suffix="px" onChange={(value) => update('iconSize', value)} />
                <RangeControl label="Icon Box Size" value={Number(carousel.iconBoxSize ?? 44)} min={20} max={160} suffix="px" onChange={(value) => update('iconBoxSize', value)} />
                <RangeControl label="Icon Box Radius" value={Number(carousel.iconBoxRadius ?? 14)} min={0} max={80} suffix="px" onChange={(value) => update('iconBoxRadius', value)} />
                <ColorControl label="Icon Color" value={carousel.iconColor || '#2563eb'} onChange={(value) => update('iconColor', value)} defaultColor="#2563eb" />
                <ColorControl label="Icon Background" value={carousel.iconBackground || '#eff6ff'} onChange={(value) => update('iconBackground', value)} defaultColor="#eff6ff" />
                </>
                ) : null}
                {hasImages ? (
                    <>
                        <SelectControl label="Image Fit" value={carousel.imageFit || 'cover'} onChange={(value) => update('imageFit', value)} options={[{ value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' }, { value: 'fill', label: 'Stretch' }]} />
                        <RangeControl label="Image Overlay" value={Number(carousel.overlayOpacity ?? 65)} min={0} max={100} suffix="%" onChange={(value) => update('overlayOpacity', value)} />
                        <ColorControl label="Overlay Text" value={carousel.overlayTextColor || '#ffffff'} onChange={(value) => update('overlayTextColor', value)} defaultColor="#ffffff" />
                    </>
                ) : null}
            </GroupHeader>
            ) : null}

            {movement === 'slide' && carousel.showDots === true ? (
                <GroupHeader id="carousel_controls" title="Controls" defaultOpen={false}>
                    <ColorControl label="Active Dot Color" value={carousel.accentColor || '#2563eb'} onChange={(value) => update('accentColor', value)} defaultColor="#2563eb" />
                </GroupHeader>
            ) : null}
        </div>
    );
}
