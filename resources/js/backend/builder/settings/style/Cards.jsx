import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';
import CardsCategoryFilterStyle from './components/CardsCategoryFilterStyle';

const DISPLAY_MODES = [
    { value: 'grid', label: 'Grid' },
    { value: 'list', label: 'List' },
    { value: 'carousel', label: 'Carousel' },
    { value: 'wrap', label: 'Tags' },
    { value: 'marquee', label: 'Auto-scrolling' },
];

const getActiveDevice = (deviceType) => (
    ['desktop', 'tablet', 'mobile'].includes(deviceType) ? deviceType : 'desktop'
);

const getDeviceIcon = (deviceType) => {
    if (deviceType === 'mobile') return MonitorSmartphone;
    if (deviceType === 'tablet') return TabletSmartphoneIcon;
    return Monitor;
};

const responsiveLabel = (label, DeviceIcon) => (
    <span className="flex items-center gap-1">
        {label}
        <DeviceIcon className="h-3.5 w-3.5 text-blue-500" />
    </span>
);

export default function CardsStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const typographyDefaults = activeDevice === 'mobile'
        ? { eyebrow: 11, title: 28, subtitle: 14, itemTitle: 15, itemDescription: 13 }
        : activeDevice === 'tablet'
            ? { eyebrow: 12, title: 32, subtitle: 15, itemTitle: 16, itemDescription: 14 }
            : { eyebrow: 12, title: 36, subtitle: 16, itemTitle: 16, itemDescription: 14 };
    const cards = settings?.cards || {};
    const displayAs = cards.displayAs || 'grid';
    const columnsByDevice = toResponsiveObject(cards.columnsByDevice);
    const imageWidthByDevice = toResponsiveObject(cards.imageWidthByDevice);
    const imageHeightByDevice = toResponsiveObject(cards.imageHeightByDevice);
    const mediaPlacementByDevice = toResponsiveObject(cards.mediaPlacementByDevice);
    const mediaAlignmentByDevice = toResponsiveObject(cards.mediaAlignmentByDevice);
    const eyebrowSizeByDevice = toResponsiveObject(cards.eyebrowSizeByDevice);
    const titleSizeByDevice = toResponsiveObject(cards.titleSizeByDevice);
    const subtitleSizeByDevice = toResponsiveObject(cards.subtitleSizeByDevice);
    const itemTitleSizeByDevice = toResponsiveObject(cards.itemTitleSizeByDevice);
    const itemDescriptionSizeByDevice = toResponsiveObject(cards.itemDescriptionSizeByDevice);
    const activeColumns = Number(getResponsiveValue(columnsByDevice, activeDevice, 3));
    const imageWidthUnitByDevice = toResponsiveObject(cards.imageWidthUnitByDevice);
    const activeImageWidthUnit = getResponsiveValue(imageWidthUnitByDevice, activeDevice, '%') === 'px' ? 'px' : '%';
    const activeImageWidth = Number(getResponsiveValue(imageWidthByDevice, activeDevice, activeImageWidthUnit === 'px' ? 160 : 40));
    const activeImageHeight = Number(getResponsiveValue(imageHeightByDevice, activeDevice, 180));
    const activeEyebrowSize = Number(getResponsiveValue(
        eyebrowSizeByDevice,
        activeDevice,
        typographyDefaults.eyebrow
    ));
    const activeTitleSize = Number(getResponsiveValue(
        titleSizeByDevice,
        activeDevice,
        typographyDefaults.title
    ));
    const activeSubtitleSize = Number(getResponsiveValue(
        subtitleSizeByDevice,
        activeDevice,
        typographyDefaults.subtitle
    ));
    const activeItemTitleSize = Number(getResponsiveValue(
        itemTitleSizeByDevice,
        activeDevice,
        typographyDefaults.itemTitle
    ));
    const activeItemDescriptionSize = Number(getResponsiveValue(
        itemDescriptionSizeByDevice,
        activeDevice,
        typographyDefaults.itemDescription
    ));
    const activeMediaPlacement = String(getResponsiveValue(
        mediaPlacementByDevice,
        activeDevice,
        'top'
    ));
    const activeMediaAlignment = String(getResponsiveValue(
        mediaAlignmentByDevice,
        activeDevice,
        'center'
    ));
    const cardItems = Array.isArray(content?.items) ? content.items : [];
    const hasCardTitles = (Array.isArray(content.items) ? content.items : []).some((item) => hasContent(item.title));
    const hasDescriptions = (Array.isArray(content.items) ? content.items : []).some((item) => hasContent(item.description));
    const hasCardActions = cardItems.some((item) => (
        String(item?.buttonText || '').trim() || String(item?.buttonLink || '').trim()
    ));
    const hasImageMedia = cardItems.some((item) => {
        const source = String(item?.imageSource || 'url');
        return ['url', 'upload'].includes(source) && Boolean(String(item?.image || '').trim());
    });
    const hasIconMedia = cardItems.some((item) => (
        String(item?.imageSource || 'url') === 'icon' && Boolean(String(item?.image || '').trim())
    ));
    const hasAnyMedia = hasImageMedia || hasIconMedia;
    const hasCustomFields = cardItems.some((item) => (
        Array.isArray(item?.customFields)
        && item.customFields.some((field) => (
            Boolean(String(field?.label || '').trim()) || Boolean(String(field?.value || '').trim())
        ))
    ));
    const hasButtons = (cards.cardLinkMode || 'button') === 'button'
        && cardItems.some((item) => Boolean(String(item?.buttonText || '').trim()));
    const hasBadges = cardItems.some((item) => (
        Boolean(String(item?.badge || '').trim()) || item?.featured === true
    ));
    const hasHighlightedCards = cardItems.some((item) => item?.featured === true);
    const imageAndIconLabel = hasImageMedia && hasIconMedia
        ? 'Image & Icon'
        : hasImageMedia
            ? 'Image'
            : hasIconMedia
                ? 'Icon'
                : 'Image & Icon';

    const replaceCards = (next) => onChange('cards', { ...cards, ...next });
    const updateCards = (key, value) => replaceCards({ [key]: value });

    const applyDisplayMode = (mode) => {
        const sensibleDefaults = mode === 'list' || mode === 'wrap'
            ? { displayAs: mode }
            : {
                displayAs: mode,
                equalHeight: cards.equalHeight !== false,
                columnsByDevice: Object.keys(columnsByDevice).length
                    ? columnsByDevice
                    : { desktop: 3, tablet: 2, mobile: 1 },
            };

        replaceCards(sensibleDefaults);
    };

    return (
        <div className="space-y-2">
            <section className="rounded-xl border border-blue-100 bg-linear-to-br from-blue-50 to-white p-3 shadow-sm">
                <div className="mb-3 flex items-center justify-between">
                    <div>
                        <h3 className="text-xs font-bold text-slate-800">Layout</h3>
                        <p className="mt-0.5 text-[10px] text-slate-500">Choose the layout and card behavior.</p>
                    </div>
                    <span className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px] font-semibold capitalize text-blue-600 shadow-sm">
                        <DeviceIcon className="h-3 w-3" />
                        {activeDevice}
                    </span>
                </div>

                <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                    {DISPLAY_MODES.map((mode) => (
                        <button
                            key={mode.value}
                            type="button"
                            onClick={() => applyDisplayMode(mode.value)}
                            className={`flex-1 whitespace-nowrap rounded-md px-1 py-1.5 text-[10px] font-semibold transition ${
                                displayAs === mode.value
                                    ? 'bg-white text-blue-600 shadow-sm'
                                    : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {mode.label}
                        </button>
                    ))}
                </div>

                {hasCardActions || !['list', 'marquee', 'wrap'].includes(displayAs) ? <div className={`mt-3 grid gap-2 ${!hasCardActions || ['list', 'marquee', 'wrap'].includes(displayAs) ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    {!['list', 'marquee', 'wrap'].includes(displayAs) ? (
                    <label>
                        <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                            {responsiveLabel(displayAs === 'carousel' ? 'Cards per slide' : 'Columns', DeviceIcon)}
                        </span>
                        <input
                            type="number"
                            min={1}
                            max={6}
                            value={Number.isFinite(activeColumns) ? activeColumns : 3}
                            onChange={(event) => updateCards('columnsByDevice', {
                                ...columnsByDevice,
                                [activeDevice]: Math.min(6, Math.max(1, Number(event.target.value) || 1)),
                            })}
                            className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs"
                        />
                    </label>
                    ) : null}
                    {hasCardActions ? <label>
                        <span className="mb-1 block text-[10px] font-semibold text-slate-500">Card action</span>
                        <select
                            value={cards.cardLinkMode || 'button'}
                            onChange={(event) => updateCards('cardLinkMode', event.target.value)}
                            className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs"
                        >
                            <option value="button">Button</option>
                            <option value="whole-card">Whole card</option>
                            <option value="disabled">No link</option>
                        </select>
                    </label> : null}
                </div> : null}
                {hasCardActions && cards.cardLinkMode === 'whole-card' ? (
                    <label className="mt-2 flex items-center gap-2 rounded-md bg-white/80 px-2 py-1.5 text-[10px] font-medium text-slate-600">
                        <input
                            type="checkbox"
                            checked={cards.wholeCardIndicator !== false}
                            onChange={(event) => updateCards('wholeCardIndicator', event.target.checked)}
                        />
                        Show link arrow
                    </label>
                ) : null}
            </section>

            {displayAs === 'marquee' ? (
                <GroupHeader id="cards_marquee" title="Auto-scrolling" defaultOpen>
                    <RangeControl label={responsiveLabel('Card width', DeviceIcon)}
                        value={Number(getResponsiveValue(cards.marqueeWidthByDevice, activeDevice, 320))}
                        min={180} max={640} suffix="px"
                        onChange={(value) => updateCards('marqueeWidthByDevice', { ...toResponsiveObject(cards.marqueeWidthByDevice), [activeDevice]: value })} />
                    <SelectControl label="Direction" value={cards.marqueeDirection || 'left'}
                        options={[{ value: 'left', label: 'Move left' }, { value: 'right', label: 'Move right' }]}
                        onChange={(value) => updateCards('marqueeDirection', value)} />
                    <RangeControl label="Duration (higher = slower)" value={Number(cards.marqueeDuration ?? 40)}
                        min={5} max={120} suffix="s" onChange={(value) => updateCards('marqueeDuration', value)} />
                    <ToggleControl label="Pause on hover" checked={cards.marqueePauseOnHover !== false}
                        onChange={(value) => updateCards('marqueePauseOnHover', value)} />
                </GroupHeader>
            ) : null}

            {displayAs === 'carousel' ? (
                <GroupHeader id="cards_carousel" title="Carousel Controls" defaultOpen>
                    <div className="grid grid-cols-2 gap-x-3">
                        <ToggleControl label="Arrows" checked={cards.carouselArrows !== false} onChange={(checked) => updateCards('carouselArrows', checked)} />
                        <ToggleControl label="Keep arrows inside content" checked={Boolean(cards.carouselArrowsInside)} onChange={(checked) => updateCards('carouselArrowsInside', checked)} />
                        <ToggleControl label="Dots" checked={cards.carouselDots !== false} onChange={(checked) => updateCards('carouselDots', checked)} />
                        <ToggleControl label="Loop" checked={cards.carouselLoop !== false} onChange={(checked) => updateCards('carouselLoop', checked)} />
                        <ToggleControl label="Autoplay" checked={cards.carouselAutoplay === true} onChange={(checked) => updateCards('carouselAutoplay', checked)} />
                    </div>
                    <SelectControl
                        label="Slide By"
                        value={cards.carouselSlideBy === 'card' ? 'card' : 'page'}
                        onChange={(value) => updateCards('carouselSlideBy', value)}
                        options={[
                            { value: 'page', label: 'A full row of cards' },
                            { value: 'card', label: 'One card' },
                        ]}
                    />
                    <RangeControl label="Slide Speed" value={Number(cards.carouselSpeed ?? 480)}
                        min={200} max={3000} step={100} suffix="ms" onChange={(value) => updateCards('carouselSpeed', value)} />
                    {cards.carouselAutoplay === true ? (
                        <>
                            <ToggleControl label="Pause on hover" checked={cards.carouselPauseOnHover !== false} onChange={(checked) => updateCards('carouselPauseOnHover', checked)} />
                            <SelectControl
                                label="Change Slides Every"
                                value={String(cards.carouselInterval ?? 5000)}
                                onChange={(value) => updateCards('carouselInterval', Number(value))}
                                options={[
                                    { value: '3000', label: '3 seconds' },
                                    { value: '5000', label: '5 seconds' },
                                    { value: '8000', label: '8 seconds' },
                                ]}
                            />
                        </>
                    ) : null}
                </GroupHeader>
            ) : null}

            {[content.eyebrow, content.title, content.subtitle].some((value) => String(value || '').trim()) ? <GroupHeader id="cards_section_heading" title="Section Heading" defaultOpen={false}>
                <SelectControl label="Alignment" value={cards.headingAlign || 'center'} onChange={(value) => updateCards('headingAlign', value)} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} />
                <RangeControl
                    label={responsiveLabel('Eyebrow Size', DeviceIcon)}
                    value={Number.isFinite(activeEyebrowSize) ? activeEyebrowSize : typographyDefaults.eyebrow}
                    min={8}
                    max={32}
                    suffix="px"
                    onChange={(value) => updateCards('eyebrowSizeByDevice', {
                        ...eyebrowSizeByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    visible={hasCardTitles} label={responsiveLabel('Title Size', DeviceIcon)}
                    value={Number.isFinite(activeTitleSize) ? activeTitleSize : typographyDefaults.title}
                    min={16}
                    max={80}
                    suffix="px"
                    onChange={(value) => updateCards('titleSizeByDevice', {
                        ...titleSizeByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    visible={hasDescriptions} label={responsiveLabel('Description Size', DeviceIcon)}
                    value={Number.isFinite(activeSubtitleSize) ? activeSubtitleSize : typographyDefaults.subtitle}
                    min={10}
                    max={40}
                    suffix="px"
                    onChange={(value) => updateCards('subtitleSizeByDevice', {
                        ...subtitleSizeByDevice,
                        [activeDevice]: value,
                    })}
                />
                <ColorControl label="Eyebrow" value={cards.eyebrowColor || cards.iconColor || '#2563eb'} onChange={(value) => updateCards('eyebrowColor', value)} defaultColor="#2563eb" />
                <ColorControl label="Title" value={cards.titleColor || '#111827'} onChange={(value) => updateCards('titleColor', value)} defaultColor="#111827" />
                <ColorControl label="Description" value={cards.subtitleColor || '#6b7280'} onChange={(value) => updateCards('subtitleColor', value)} defaultColor="#6b7280" />
            </GroupHeader> : null}

            <GroupHeader id="cards_appearance" title="Card" defaultOpen={false}>
                <SelectControl label="Content Alignment" value={cards.cardAlign || 'left'} onChange={(value) => updateCards('cardAlign', value)} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} />
                <RangeControl label="Card Gap" value={Number(cards.itemGap ?? 16)} min={0} max={64} suffix="px" onChange={(value) => updateCards('itemGap', value)} />
                <RangeControl label="Padding" value={Number(cards.cardPadding ?? 16)} min={0} max={64} suffix="px" onChange={(value) => updateCards('cardPadding', value)} />
                <RangeControl label="Corner Radius" value={Number(cards.cardRadius ?? 12)} min={0} max={48} suffix="px" onChange={(value) => updateCards('cardRadius', value)} />
                <SelectControl
                    label="Shadow"
                    value={cards.cardShadow || 'soft'}
                    onChange={(value) => updateCards('cardShadow', value)}
                    options={[
                        { value: 'none', label: 'None' },
                        { value: 'soft', label: 'Soft' },
                        { value: 'medium', label: 'Medium' },
                        { value: 'strong', label: 'Strong' },
                    ]}
                />
                <RangeControl
                    label={responsiveLabel('Title Size', DeviceIcon)}
                    value={Number.isFinite(activeItemTitleSize) ? activeItemTitleSize : typographyDefaults.itemTitle}
                    min={10}
                    max={48}
                    suffix="px"
                    onChange={(value) => updateCards('itemTitleSizeByDevice', {
                        ...itemTitleSizeByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label={responsiveLabel('Description Size', DeviceIcon)}
                    value={Number.isFinite(activeItemDescriptionSize)
                        ? activeItemDescriptionSize
                        : typographyDefaults.itemDescription}
                    min={10}
                    max={32}
                    suffix="px"
                    onChange={(value) => updateCards('itemDescriptionSizeByDevice', {
                        ...itemDescriptionSizeByDevice,
                        [activeDevice]: value,
                    })}
                />
                <ColorControl label="Background" value={cards.cardBgColor ?? '#ffffff'} onChange={(value) => updateCards('cardBgColor', value)} defaultColor="transparent" />
                <ColorControl label="Border" value={cards.cardBorderColor ?? '#e5e7eb'} onChange={(value) => updateCards('cardBorderColor', value)} defaultColor="transparent" />
                <RangeControl visible={hasContent([content.title, content.subtitle, content.eyebrow])} label="Heading spacing" value={cards.headingGap ?? 12} min={0} max={120} suffix="px" onChange={(value) => updateCards('headingGap', value)} />
                <RangeControl label="Horizontal card padding" value={cards.cardPaddingX ?? cards.cardPadding ?? 16} min={0} max={80} suffix="px" onChange={(value) => updateCards('cardPaddingX', value)} />
                <RangeControl label="Vertical card padding" value={cards.cardPaddingY ?? cards.cardPadding ?? 16} min={0} max={80} suffix="px" onChange={(value) => updateCards('cardPaddingY', value)} />
                <RangeControl visible={hasDescriptions} label="Description spacing" value={cards.descriptionGap ?? 4} min={0} max={80} suffix="px" onChange={(value) => updateCards('descriptionGap', value)} />
                <RangeControl visible={hasAnyMedia && (hasCardTitles || hasDescriptions)} label="Media to text spacing" value={cards.mediaGap ?? 16} min={0} max={80} suffix="px" onChange={(value) => updateCards('mediaGap', value)} />
                <ColorControl label="Hover background" value={cards.cardHoverBgColor || cards.cardBgColor || '#ffffff'} onChange={(value) => updateCards('cardHoverBgColor', value)} />
                <ColorControl visible={hasCardTitles} label="Hover title" value={cards.itemHoverTitleColor || cards.itemTitleColor || '#111827'} onChange={(value) => updateCards('itemHoverTitleColor', value)} />
                <ColorControl label="Hover border" value={cards.cardHoverBorderColor || '#3b82f6'} onChange={(value) => updateCards('cardHoverBorderColor', value)} />
                <ToggleControl label="Hover shadow" checked={cards.cardHoverShadow !== false} onChange={(value) => updateCards('cardHoverShadow', value)} />
                <SelectControl visible={hasContent(content.title)} label="Heading weight" value={String(cards.headingWeight ?? 700)} options={[400, 500, 600, 700].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => updateCards('headingWeight', Number(value))} />
                <SelectControl visible={hasCardTitles} label="Card title weight" value={String(cards.itemTitleWeight ?? 600)} options={[400, 500, 600, 700].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => updateCards('itemTitleWeight', Number(value))} />
                <RangeControl visible={hasCardTitles} label="Card title line height" value={cards.itemTitleLineHeight ?? 1.35} min={1} max={2} step={0.05} onChange={(value) => updateCards('itemTitleLineHeight', value)} />
                <ColorControl visible={hasCardTitles} label="Title" value={cards.itemTitleColor || '#111827'} onChange={(value) => updateCards('itemTitleColor', value)} defaultColor="#111827" />
                <ColorControl visible={hasDescriptions} label="Description" value={cards.itemTextColor || '#4b5563'} onChange={(value) => updateCards('itemTextColor', value)} defaultColor="#4b5563" />
                {hasBadges ? (
                    <>
                        <ColorControl label="Badge Text" value={cards.badgeColor || '#1d4ed8'} onChange={(value) => updateCards('badgeColor', value)} defaultColor="#1d4ed8" />
                        <ColorControl label="Badge Background" value={cards.badgeBgColor || '#eff6ff'} onChange={(value) => updateCards('badgeBgColor', value)} defaultColor="#eff6ff" />
                    </>
                ) : null}
                {hasHighlightedCards ? (
                    <>
                        <ColorControl label="Highlighted Background" value={cards.featuredBgColor || '#eff6ff'} onChange={(value) => updateCards('featuredBgColor', value)} defaultColor="#eff6ff" />
                        <ColorControl label="Highlighted Border" value={cards.featuredBorderColor || '#3b82f6'} onChange={(value) => updateCards('featuredBorderColor', value)} defaultColor="#3b82f6" />
                    </>
                ) : null}
                {displayAs !== 'list' ? <ToggleControl label="Match Card Heights" checked={cards.equalHeight !== false} onChange={(checked) => updateCards('equalHeight', checked)} /> : null}

            </GroupHeader>

            <GroupHeader id="cards_media" title={imageAndIconLabel} defaultOpen={false}>
                {!hasAnyMedia ? (
                    <p className="rounded-md border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-center text-[11px] leading-5 text-slate-500">
                        Add an image or icon from the Content tab to enable these settings.
                    </p>
                ) : (
                <>
                <SelectControl
                    label={responsiveLabel(`${imageAndIconLabel} Position`, DeviceIcon)}
                    value={activeMediaPlacement}
                    onChange={(value) => updateCards('mediaPlacementByDevice', {
                        ...mediaPlacementByDevice,
                        [activeDevice]: value,
                    })}
                    options={[
                        { value: 'top', label: 'Top' },
                        { value: 'bottom', label: 'Bottom' },
                        { value: 'left', label: 'Left' },
                        { value: 'right', label: 'Right' },
                        { value: 'overlay', label: 'Overlay (title on the image)' },
                    ]}
                />
                {['top', 'bottom'].includes(activeMediaPlacement) ? (
                    <SelectControl
                        label={responsiveLabel(`${imageAndIconLabel} Alignment`, DeviceIcon)}
                        value={activeMediaAlignment}
                        onChange={(value) => updateCards('mediaAlignmentByDevice', {
                            ...mediaAlignmentByDevice,
                            [activeDevice]: value,
                        })}
                        options={[
                            { value: 'left', label: 'Left' },
                            { value: 'center', label: 'Center' },
                            { value: 'right', label: 'Right' },
                        ]}
                    />
                ) : null}
                <RangeControl label={`${imageAndIconLabel} Padding`} value={Number(cards.mediaPadding ?? 10)} min={0} max={24} suffix="px" onChange={(value) => updateCards('mediaPadding', value)} />
                <RangeControl
                    label={`${imageAndIconLabel} Corner Radius`}
                    value={Number(cards.mediaRadius ?? 12)}
                    min={0}
                    max={cards.mediaRadiusUnit === '%' ? 50 : 999}
                    suffix={cards.mediaRadiusUnit === '%' ? '%' : 'px'}
                    unitOptions={['px', '%']}
                    onUnitChange={(unit) => replaceCards({
                        mediaRadiusUnit: unit,
                        mediaRadius: Math.min(unit === '%' ? 50 : 999, Math.max(0, Number(cards.mediaRadius ?? 12))),
                    })}
                    onChange={(value) => updateCards('mediaRadius', value)}
                />
                {hasImageMedia ? (
                    <>
                        <RangeControl
                            label={responsiveLabel('Image Width', DeviceIcon)}
                            value={Number.isFinite(activeImageWidth) ? activeImageWidth : activeImageWidthUnit === 'px' ? 160 : 40}
                            min={activeImageWidthUnit === 'px' ? 8 : 5}
                            max={activeImageWidthUnit === 'px' ? 1200 : 100}
                            suffix={activeImageWidthUnit}
                            unitOptions={['%', 'px']}
                            onUnitChange={(unit) => replaceCards({
                                imageWidthUnitByDevice: { ...imageWidthUnitByDevice, [activeDevice]: unit },
                                imageWidthByDevice: { ...imageWidthByDevice, [activeDevice]: Math.min(unit === 'px' ? 1200 : 100, Math.max(unit === 'px' ? 8 : 5, Number.isFinite(activeImageWidth) ? activeImageWidth : 40)) },
                            })}
                            onChange={(value) => updateCards('imageWidthByDevice', { ...imageWidthByDevice, [activeDevice]: value })}
                        />
                        <SelectControl
                            label="Image Height"
                            value={cards.imageHeightMode || 'fixed'}
                            onChange={(value) => updateCards('imageHeightMode', value)}
                            options={[
                                { value: 'fixed', label: 'Fixed' },
                                { value: 'auto', label: 'Auto' },
                            ]}
                        />
                        {(cards.imageHeightMode || 'fixed') === 'fixed' ? (
                            <>
                                <RangeControl label={responsiveLabel('Fixed Height', DeviceIcon)} value={Number.isFinite(activeImageHeight) ? activeImageHeight : 180} min={8} max={600} suffix="px" onChange={(value) => updateCards('imageHeightByDevice', { ...imageHeightByDevice, [activeDevice]: value })} />
                                <SelectControl label="Image Fit" value={cards.imageObjectFit || 'cover'} onChange={(value) => updateCards('imageObjectFit', value)} options={[{ value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' }, { value: 'fill', label: 'Stretch' }]} />
                            </>
                        ) : null}
                    </>
                ) : null}
                {hasIconMedia ? (
                    <>
                        <RangeControl label="Icon Size" value={Number(cards.iconSize ?? 28)} min={16} max={96} suffix="px" onChange={(value) => updateCards('iconSize', value)} />
                        <ColorControl label="Icon Color" value={cards.iconColor || '#2563eb'} onChange={(value) => updateCards('iconColor', value)} defaultColor="#2563eb" />
                    </>
                ) : null}
                <ColorControl label={`${imageAndIconLabel} Background`} value={cards.mediaBgColor ?? '#eff6ff'} onChange={(value) => updateCards('mediaBgColor', value)} defaultColor="transparent" />
                </>
                )}
            </GroupHeader>

            {content.showCategoryFilter === true ? <CardsCategoryFilterStyle settings={cards} onChange={updateCards} /> : null}

            {hasCustomFields ? (
                <GroupHeader id="cards_custom_fields" title="Additional Info" defaultOpen={false}>
                    <SelectControl
                        label="Label & Value Layout"
                        value={cards.customFieldLayout || 'stacked'}
                        onChange={(value) => updateCards('customFieldLayout', value)}
                        options={[
                            { value: 'stacked', label: 'Stacked' },
                            { value: 'inline', label: 'Side by Side' },
                        ]}
                    />
                    <SelectControl
                        label="Label Style"
                        value={cards.customFieldLabelCase || 'uppercase'}
                        onChange={(value) => updateCards('customFieldLabelCase', value)}
                        options={[
                            { value: 'normal', label: 'Normal' },
                            { value: 'uppercase', label: 'Uppercase' },
                        ]}
                    />
                    <SelectControl
                        label="Label Weight"
                        value={String(cards.customFieldLabelWeight || '600')}
                        onChange={(value) => updateCards('customFieldLabelWeight', value)}
                        options={[
                            { value: '400', label: 'Regular' },
                            { value: '500', label: 'Medium' },
                            { value: '600', label: 'Semi Bold' },
                            { value: '700', label: 'Bold' },
                        ]}
                    />
                    <RangeControl label="Label Size" value={Number(cards.customFieldLabelSize ?? 12)} min={9} max={24} suffix="px" onChange={(value) => updateCards('customFieldLabelSize', value)} />
                    <RangeControl label="Value Size" value={Number(cards.customFieldValueSize ?? 14)} min={10} max={28} suffix="px" onChange={(value) => updateCards('customFieldValueSize', value)} />
                    {cards.customFieldLayout === 'inline' ? (
                        <RangeControl label="Space Between Label & Value" value={Number(cards.customFieldInlineGap ?? 8)} min={0} max={60} suffix="px" onChange={(value) => updateCards('customFieldInlineGap', value)} />
                    ) : null}
                    <RangeControl label="Space Between Rows" value={Number(cards.customFieldGap ?? 12)} min={0} max={40} suffix="px" onChange={(value) => updateCards('customFieldGap', value)} />
                    <ToggleControl label="Line above additional info" checked={cards.customFieldDivider !== false} onChange={(value) => updateCards('customFieldDivider', value)} />
                    <ToggleControl label="Underline links (phone, email, web)" checked={cards.customFieldLinkUnderline !== false} onChange={(value) => updateCards('customFieldLinkUnderline', value)} />
                    <ColorControl label="Label Color" value={cards.customFieldLabelColor || '#2563eb'} onChange={(value) => updateCards('customFieldLabelColor', value)} defaultColor="#2563eb" />
                    <ColorControl label="Value Color" value={cards.customFieldValueColor || '#4b5563'} onChange={(value) => updateCards('customFieldValueColor', value)} defaultColor="#4b5563" />
                </GroupHeader>
            ) : null}

            {hasButtons ? (
                <GroupHeader id="cards_button" title="Card Button" defaultOpen={false}>
                    <RangeControl label="Text Size" value={Number(cards.buttonFontSize ?? 14)} min={10} max={24} suffix="px" onChange={(value) => updateCards('buttonFontSize', value)} />
                    <RangeControl label="Horizontal Padding" value={Number(cards.buttonPaddingX ?? 16)} min={0} max={48} suffix="px" onChange={(value) => updateCards('buttonPaddingX', value)} />
                    <RangeControl label="Vertical Padding" value={Number(cards.buttonPaddingY ?? 8)} min={0} max={32} suffix="px" onChange={(value) => updateCards('buttonPaddingY', value)} />
                    <RangeControl label="Corner Radius" value={Number(cards.buttonRadius ?? 8)} min={0} max={32} suffix="px" onChange={(value) => updateCards('buttonRadius', value)} />
                    <ColorControl label="Background" value={cards.buttonBgColor || '#2563eb'} onChange={(value) => updateCards('buttonBgColor', value)} defaultColor="#2563eb" />
                    <ColorControl label="Text Color" value={cards.buttonTextColor || '#ffffff'} onChange={(value) => updateCards('buttonTextColor', value)} defaultColor="#ffffff" />
                </GroupHeader>
            ) : null}

            <GroupHeader id="cards_motion" title={displayAs === 'marquee' ? 'Hover Effects' : 'Animation & Hover'} defaultOpen={false}>
                <ToggleControl label={displayAs === 'marquee' ? 'Enable hover effects' : 'Enable animations'} checked={cards.motionEnabled === true} onChange={(checked) => updateCards('motionEnabled', checked)} />
                {cards.motionEnabled === true ? (
                    <>
                        {displayAs !== 'marquee' ? <SelectControl
                            label="Animation Starts"
                            value={cards.triggerMode === 'load' ? 'load' : 'viewport'}
                            onChange={(value) => updateCards('triggerMode', value)}
                            options={[
                                { value: 'viewport', label: 'When Scrolled Into View' },
                                { value: 'load', label: 'When Page Loads' },
                            ]}
                        /> : null}
                        <SelectControl label="Hover Effect" value={cards.hoverEffect || 'lift'} onChange={(value) => updateCards('hoverEffect', value)} options={[{ value: 'none', label: 'None' }, { value: 'lift', label: 'Lift' }, { value: 'glow', label: 'Glow' }, { value: 'tilt', label: 'Tilt' }]} />
                        {displayAs !== 'marquee' ? <SelectControl
                            label="Animation Speed"
                            value={String(cards.duration ?? 520)}
                            onChange={(value) => updateCards('duration', Number(value))}
                            options={[
                                { value: '300', label: 'Quick' },
                                { value: '520', label: 'Smooth' },
                                { value: '800', label: 'Slow' },
                            ]}
                        /> : null}
                    </>
                ) : null}
            </GroupHeader>
        </div>
    );
}
