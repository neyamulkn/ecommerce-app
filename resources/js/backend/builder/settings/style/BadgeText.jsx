import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import DeviceLabel from '../controls/DeviceLabel';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

export default function BadgeTextStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const device = deviceType || 'desktop';
    const values = settings.badgeText || {};
    const update = (name, value) => onChange('badgeText', { ...values, [name]: value });
    const updateResponsive = (name, value) => update(name, { ...toResponsiveObject(values[name]), [device]: value });
    return <>
        <GroupHeader title="Layout">
            <SelectControl label={<DeviceLabel>Media position</DeviceLabel>} value={getResponsiveValue(values.position, device, 'left')}
                options={['left', 'right', 'top', 'bottom'].map((value) => ({ value, label: value }))} onChange={(value) => updateResponsive('position', value)} />
            <SelectControl label={<DeviceLabel>Alignment</DeviceLabel>} value={getResponsiveValue(values.align, device, 'center')}
                options={['left', 'center', 'right'].map((value) => ({ value, label: value }))} onChange={(value) => updateResponsive('align', value)} />
            <RangeControl label={<DeviceLabel>Content gap</DeviceLabel>} value={getResponsiveValue(values.gap, device, 10)} min={0} max={100} suffix="px" onChange={(value) => updateResponsive('gap', value)} />
        </GroupHeader>
        <GroupHeader title="Icon / Image" visible={content.media?.imageSource !== 'none' && hasContent(content.media?.image)}>
            <ToggleControl visible={content.media?.imageSource === 'icon'} label="Filled icon" checked={Boolean(values.iconFilled)} onChange={(value) => update('iconFilled', value)} />
            <RangeControl label={<DeviceLabel>Size</DeviceLabel>} value={getResponsiveValue(values.mediaSize, device, 18)} min={8} max={200} suffix="px" onChange={(value) => updateResponsive('mediaSize', value)} />
            <ColorControl visible={content.media?.imageSource === 'icon'} label="Icon color" value={values.mediaColor || 'currentColor'} onChange={(value) => update('mediaColor', value)} />
            <SelectControl visible={content.media?.imageSource !== 'icon'} label="Image fit" value={values.imageFit || 'contain'} options={[{ value: 'contain', label: 'Contain' }, { value: 'cover', label: 'Cover' }]} onChange={(value) => update('imageFit', value)} />
            <RangeControl visible={content.media?.imageSource !== 'icon'} label="Image radius" value={values.imageRadius ?? 0} min={0} max={100} suffix="px" onChange={(value) => update('imageRadius', value)} />
        </GroupHeader>
        <GroupHeader title="Badge" visible={hasContent(content.badgeText)} defaultOpen={false}>
            {[
                ['badgeSize', 'Text size', 14, 10, 60], ['badgeGap', 'Icon gap', 4, 0, 40],
                ['badgePaddingX', 'Horizontal padding', 8, 0, 60], ['badgePaddingY', 'Vertical padding', 2, 0, 40],
                ['badgeRadius', 'Corner radius', 50, 0, 100],
            ].map(([name, label, fallback, min, max]) => <RangeControl key={name} label={label} value={values[name] ?? fallback} min={min} max={max} suffix="px" onChange={(value) => update(name, value)} />)}
            <ColorControl label="Background" value={values.badgeColor || '#0067ee'} onChange={(value) => update('badgeColor', value)} />
            <ColorControl label="Text color" value={values.badgeTextColor || '#ffffff'} onChange={(value) => update('badgeTextColor', value)} />
        </GroupHeader>
        <GroupHeader title="Text" visible={hasContent(content.html)} defaultOpen={false}>
            <RangeControl label={<DeviceLabel>Text size</DeviceLabel>} value={getResponsiveValue(values.textSize, device, settings.fontStyle?.fontSize || 16)} min={10} max={80} suffix="px" onChange={(value) => updateResponsive('textSize', value)} />
            <RangeControl label="Line height" value={values.lineHeight ?? settings.fontStyle?.lineHeight ?? 1.6} min={1} max={3} step={0.1} onChange={(value) => update('lineHeight', value)} />
            <ColorControl label="Text color" value={values.textColor || settings.textControl?.color || '#404040'} onChange={(value) => update('textColor', value)} />
        </GroupHeader>
        <GroupHeader title="Link" visible={hasContent(content.link) && hasContent(content.linkText)} defaultOpen={false}>
            <ColorControl label="Link color" value={values.linkColor || '#0067ee'} onChange={(value) => update('linkColor', value)} />
        </GroupHeader>
    </>;
}
