import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import DeviceLabel from '../controls/DeviceLabel';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';

export default function BannerStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const banner = settings.banner || {};
    const isVideo = content.mediaSource === 'video';
    const hasImage = ['url', 'upload'].includes(content.mediaSource) && Boolean(content.image);
    const hasMedia = isVideo || hasImage;
    const isBackground = hasMedia && (isVideo || content.mediaPosition === 'background');
    const isSeparateImage = hasImage && !isBackground;
    const isSplit = isSeparateImage && ['left', 'right'].includes(content.mediaPosition || 'right');
    const update = (key, value) => onChange('banner', { ...banner, [key]: value });
    const responsiveRange = (key, label, fallback, min, max) => (
        <RangeControl
            label={<DeviceLabel>{label}</DeviceLabel>}
            value={banner[key + 'ByDevice']?.[deviceType] ?? banner[key + 'ByDevice']?.desktop ?? banner[key] ?? fallback}
            min={min} max={max} suffix="px"
            onChange={(value) => update(key + 'ByDevice', { ...banner[key + 'ByDevice'], [deviceType]: value })}
        />
    );
    const color = (key, label, fallback) => (
        <ColorControl label={label} value={banner[key] || fallback} defaultColor={fallback} onChange={(value) => update(key, value)} />
    );

    return (
        <>
            <GroupHeader title="Layout">
                {responsiveRange('minHeight', 'Minimum height', 520, 220, 900)}
                <SelectControl label="Text alignment" value={banner.contentAlign || 'center'} onChange={(value) => update('contentAlign', value)} options={[
                    { value: 'left', label: 'Left' },
                    { value: 'center', label: 'Center' },
                    { value: 'right', label: 'Right' },
                ]} />
                {isSplit ? (
                    <RangeControl label="Content area width" value={banner.maxWidth ?? 1180} min={640} max={1600} suffix="px" onChange={(value) => update('maxWidth', value)} />
                ) : (
                    <RangeControl label="Text width" value={banner.contentWidth ?? 760} min={320} max={1600} suffix="px" onChange={(value) => update('contentWidth', value)} />
                )}
                {responsiveRange('verticalPadding', 'Top & bottom spacing', 72, 16, 180)}
                <RangeControl label={<DeviceLabel>Text vertical offset</DeviceLabel>} value={banner.contentOffsetByDevice?.[deviceType] ?? banner.contentOffsetByDevice?.desktop ?? 0} min={-200} max={200} suffix="px" onChange={(value) => update('contentOffsetByDevice', { ...banner.contentOffsetByDevice, [deviceType]: value })} />
                <RangeControl visible={Boolean(content.title?.trim())} label="Title line height" value={banner.titleLineHeight ?? 1.08} min={1} max={2} step={0.05} onChange={(value) => update('titleLineHeight', value)} />
                <RangeControl visible={Boolean(content.title?.trim())} label="Title letter spacing" value={banner.titleLetterSpacing ?? -1} min={-3} max={5} step={0.1} suffix="px" onChange={(value) => update('titleLetterSpacing', value)} />
                <RangeControl visible={Boolean(content.subtitle?.trim())} label="Subtitle spacing" value={banner.subtitleGap ?? 20} min={0} max={80} suffix="px" onChange={(value) => update('subtitleGap', value)} />
            </GroupHeader>

            {hasMedia ? (
                <GroupHeader title={isBackground ? 'Background' : 'Image'}>
                    {responsiveRange('imageRadius', isBackground ? 'Banner corners' : 'Image corners', content.imageRadius ?? 24, 0, 100)}
                    {isBackground ? (
                        <RangeControl label="Dark overlay" value={Math.round((banner.overlayOpacity ?? content.overlayOpacity ?? 0.25) * 100)} min={0} max={90} suffix="%" onChange={(value) => update('overlayOpacity', value / 100)} />
                    ) : null}
                    {isSeparateImage ? (
                        <RangeControl label="Image & text spacing" value={banner.gap ?? 48} min={0} max={120} suffix="px" onChange={(value) => update('gap', value)} />
                    ) : null}
                </GroupHeader>
            ) : null}

            {content.eyebrow || content.title || content.subtitle ? (
                <GroupHeader title="Typography">
                    {content.eyebrow ? color('eyebrowColor', 'Short label color', '#7dd3fc') : null}
                    {content.title ? <>
                        {responsiveRange('titleSize', 'Title size', 56, 28, 96)}
                        {color('titleColor', 'Title color', '#ffffff')}
                    </> : null}
                    {content.subtitle ? <>
                        {responsiveRange('subtitleSize', 'Description size', 18, 14, 30)}
                        {color('subtitleColor', 'Description color', '#dbeafe')}
                    </> : null}
                </GroupHeader>
            ) : null}

            {String(content.buttonText || '').trim() ? (
                <GroupHeader title="Primary Button">
                    {color('primaryButtonBg', 'Background color', '#ffffff')}
                    {color('primaryButtonText', 'Text color', '#0f2f57')}
                </GroupHeader>
            ) : null}
            {String(content.secondaryButtonText || '').trim() ? (
                <GroupHeader title="Secondary Button">
                    {color('secondaryButtonBg', 'Background color', 'transparent')}
                    {color('secondaryButtonText', 'Text color', '#ffffff')}
                    {color('secondaryButtonBorder', 'Border color', '#93c5fd')}
                </GroupHeader>
            ) : null}
        </>
    );
}
