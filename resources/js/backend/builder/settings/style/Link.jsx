import { getBuilderLinkItems, getBuilderLinkVisual } from '@/shared/builderLink';

import AlignmentControl from '../controls/AlignmentControl';
import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { hasContent } from '../utils/contentVisibility';

export default function LinkStyle({ settings = {}, content = {}, onChange }) {
    const link = settings.link || {};
    const items = getBuilderLinkItems(content);
    const hasIcon = items.some((item) => { const visual = getBuilderLinkVisual(item); return visual.type === 'icon' && hasContent(visual.value); });
    const hasImage = items.some((item) => { const visual = getBuilderLinkVisual(item); return visual.type === 'image' && hasContent(visual.value); });
    const hasMain = items.some((item) => hasContent(item.label));
    const hasSmall = items.some((item) => hasContent(item.typeLabel));
    const hasText = hasMain || hasSmall;
    const hasVisual = hasIcon || hasImage;
    const update = (key, value) => onChange('link', { ...link, [key]: value });
    const legacy = !link.appearance;
    const variant = link.appearance || 'text';
    const range = (key, label, fallback, min, max, step = 1, suffix = 'px') => <RangeControl label={label} value={link[key] ?? fallback} min={min} max={max} step={step} suffix={suffix} onChange={(value) => update(key, value)} />;
    const color = (key, label, fallback) => <ColorControl label={label} value={link[key] || fallback} defaultColor={fallback} onChange={(value) => update(key, value)} />;
    const select = (key, label, fallback, options) => <SelectControl label={label} value={link[key] || fallback} options={options.map(([value, label]) => ({ value, label }))} onChange={(value) => update(key, value)} />;
    if (!hasText && !hasVisual) return <p className="text-xs text-gray-500">Add link text, an icon or an image to configure its appearance.</p>;

    return <>
        <GroupHeader title="Layout">
            <AlignmentControl label="Alignment" values={settings.alignment || {}} onChange={(value) => onChange('alignment', value)} />
            {items.length > 1 ? <>
                {select('orientation', 'Direction', 'vertical', [['vertical', 'Vertical'], ['horizontal', 'Horizontal']])}
                {range('itemGap', 'Space between links', 20, 0, 100)}
            </> : null}
            <ToggleControl label="Full width" checked={Boolean(link.fullWidth)} onChange={(value) => update('fullWidth', value)} />
            {!link.fullWidth ? range('itemMinWidth', 'Minimum width (0 = auto)', 0, 0, 600) : null}
            {hasVisual && hasText ? range('contentGap', 'Image / icon & text gap', 14, 0, 80) : null}
            <ToggleControl label="Show link arrow" checked={Boolean(link.showLinkArrow)} onChange={(value) => update('showLinkArrow', value)} />
        </GroupHeader>
        <GroupHeader title="Appearance">
            {select('appearance', 'Style', 'text', [['text', 'Text link'], ['filled', 'Filled'], ['outline', 'Outline']])}
            {variant !== 'text' ? <>
                {color('backgroundColor', variant === 'outline' ? 'Border color' : 'Background', '#2563eb')}
                {range('borderWidth', 'Border width', 1.5, 0, 10, 0.5)}
            </> : null}
            {range('paddingX', 'Horizontal padding', legacy ? 12 : variant === 'text' ? 0 : 20, 0, 100)}
            {range('paddingY', 'Vertical padding', legacy ? 8 : variant === 'text' ? 0 : 10, 0, 80)}
            {range('radius', 'Corner radius', legacy ? 18 : 6, 0, 100)}
            {color('hoverBgColor', 'Hover background', variant === 'filled' ? link.backgroundColor || '#2563eb' : legacy ? 'rgba(15, 23, 42, 0.05)' : 'transparent')}
            {variant !== 'text' ? color('hoverBorderColor', 'Hover border', link.backgroundColor || '#2563eb') : null}
        </GroupHeader>
        {hasMain ? <GroupHeader title="Link text">
            {range('fontSize', 'Size', 16, 8, 80)}
            {range('fontWeight', 'Weight', 600, 100, 900, 100, '')}
            {range('lineHeight', 'Line height', 1.35, 1, 3, 0.05, '')}
            {color('textColor', 'Text color', '#111827')}
            {color('hoverTextColor', 'Hover text', link.textColor || '#111827')}
            <ToggleControl label="Underline" checked={Boolean(link.underline)} onChange={(value) => update('underline', value)} />
        </GroupHeader> : null}
        {hasSmall ? <GroupHeader title="Sub link text">
            {hasMain ? select('smallTextPosition', 'Position', 'above', [['above', 'Above main text'], ['below', 'Below main text']]) : null}
            {range('typeLabelSize', 'Size', 13, 8, 40)}
            {range('typeLabelWeight', 'Weight', 500, 100, 900, 100, '')}
            {range('typeLabelSpacing', 'Letter spacing', 0.6, 0, 10, 0.1)}
            {color('typeLabelColor', 'Text color', link.textColor || '#64748b')}
            {color('hoverSmallTextColor', 'Hover text', link.typeLabelColor || '#64748b')}
        </GroupHeader> : null}
        {hasIcon ? <GroupHeader title="Icon">
            {range('iconSize', 'Icon size', 20, 8, 80)}
            {color('iconColor', 'Color', link.textColor || '#111827')}
            {range('iconBoxSize', 'Box size', 54, 8, 160)}
            {range('iconBoxRadius', 'Box radius', 16, 0, 100)}
            {range('iconBoxBorderWidth', 'Box border width', 0, 0, 10)}
            {color('iconBackground', 'Box background', 'transparent')}
            {Number(link.iconBoxBorderWidth || 0) > 0 ? color('iconBorderColor', 'Box border color', '#cbd5e1') : null}
        </GroupHeader> : null}
        {hasImage ? <GroupHeader title="Image">
            {range('imageWidth', 'Width', 160, 8, 600)}
            {range('imageHeight', 'Height (0 = original ratio)', 0, 0, 600)}
            {range('imageRadius', 'Corner radius', 0, 0, 100)}
        </GroupHeader> : null}
    </>;
}
