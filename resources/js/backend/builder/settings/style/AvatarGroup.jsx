import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import DeviceLabel from '../controls/DeviceLabel';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

export default function AvatarGroupStyle({ content = {}, settings = {}, onChange }) {
    const { deviceType = 'desktop' } = useBuilderDevice();
    const design = settings.avatarGroup || {};
    const images = (Array.isArray(content.images) ? content.images : []).filter((item) => hasContent(item?.image));
    const hasBadge = hasContent(content.badgeText);
    const hasText = hasContent(content.html);
    const hasVisual = images.length > 0 || hasBadge;
    const update = (key, value) => onChange('avatarGroup', { ...design, [key]: value });
    const updateResponsive = (key, value) => update(key, { ...toResponsiveObject(design[key]), [deviceType]: value });

    return <>
        <GroupHeader title="Layout" visible={hasVisual || hasText}>
            <SelectControl label={<DeviceLabel>Alignment</DeviceLabel>} value={getResponsiveValue(design.align, deviceType, 'left')}
                options={['left', 'center', 'right'].map((value) => ({ value, label: value }))} onChange={(value) => updateResponsive('align', value)} />
            <RangeControl visible={hasVisual && hasText} label={<DeviceLabel>Text gap</DeviceLabel>} value={getResponsiveValue(design.gap, deviceType, 10)} min={0} max={80} suffix="px" onChange={(value) => updateResponsive('gap', value)} />
        </GroupHeader>
        <GroupHeader title="Images & Spacing" visible={hasVisual}>
            <RangeControl label={<DeviceLabel>Size</DeviceLabel>} value={getResponsiveValue(design.size, deviceType, 50)} min={20} max={160} suffix="px" onChange={(value) => updateResponsive('size', value)} />
            <RangeControl visible={images.length + Number(hasBadge) > 1} label={<DeviceLabel>Overlap</DeviceLabel>} value={getResponsiveValue(design.overlap, deviceType, 15)} min={0} max={100} suffix="px" onChange={(value) => updateResponsive('overlap', value)} />
            <RangeControl label="Border width" value={design.borderWidth ?? 2} min={0} max={10} suffix="px" onChange={(value) => update('borderWidth', value)} />
            <ColorControl visible={Number(design.borderWidth ?? 2) > 0} label="Border color" value={design.borderColor || '#ffffff'} onChange={(value) => update('borderColor', value)} />
        </GroupHeader>
        <GroupHeader title="Badge" visible={hasBadge}>
            <RangeControl label="Text size" value={design.badgeSize ?? 30} min={10} max={60} suffix="px" onChange={(value) => update('badgeSize', value)} />
            <ColorControl label="Background" value={design.badgeBackground || '#0067ee'} onChange={(value) => update('badgeBackground', value)} />
            <ColorControl label="Text color" value={design.badgeColor || '#ffffff'} onChange={(value) => update('badgeColor', value)} />
        </GroupHeader>
        <GroupHeader title="Text" visible={hasText}>
            <RangeControl label={<DeviceLabel>Text size</DeviceLabel>} value={getResponsiveValue(design.textSize, deviceType, 16)} min={10} max={48} suffix="px" onChange={(value) => updateResponsive('textSize', value)} />
            <ColorControl label="Text color" value={design.textColor || '#000000'} onChange={(value) => update('textColor', value)} />
        </GroupHeader>
        {!hasVisual && !hasText ? <p className="text-xs text-gray-500">Add an image, badge or text to show its style settings.</p> : null}
    </>;
}
