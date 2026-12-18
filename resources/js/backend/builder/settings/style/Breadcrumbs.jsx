import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import AlignmentControl from '../controls/AlignmentControl';
import ColorControl from '../controls/ColorControl';
import DeviceLabel from '../controls/DeviceLabel';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';

export default function BreadcrumbsStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const isHeader = content.displayStyle === 'header';
    const breadcrumbs = settings?.breadcrumbs || {};
    const update = (key, value) => onChange('breadcrumbs', {
        ...breadcrumbs,
        [key]: value,
    });

    const range = (key, label, fallback, min, max, step = 1, suffix = 'px') => <RangeControl step={step} label={<DeviceLabel>{label}</DeviceLabel>} value={breadcrumbs[key + 'ByDevice']?.[deviceType] ?? breadcrumbs[key + 'ByDevice']?.desktop ?? breadcrumbs[key] ?? fallback} min={min} max={max} suffix={suffix} onChange={(value) => update(key + 'ByDevice', { ...breadcrumbs[key + 'ByDevice'], [deviceType]: value })} />;

    return (
        <>
            <GroupHeader title="Layout">
                {isHeader ? range('minHeight', 'Minimum height', 360, 160, 900) : null}
                <AlignmentControl
                    label="Alignment"
                    values={breadcrumbs?.alignment || { desktop: 'left', tablet: 'left', mobile: 'left' }}
                    defaultValue="left"
                    onChange={(value) => update('alignment', value)}
                />
                <RangeControl
                    label="Content Width"
                    value={Number(breadcrumbs?.maxWidth ?? 1180)}
                    min={280}
                    max={1600}
                    suffix="px"
                    onChange={(value) => update('maxWidth', value)}
                />
                <RangeControl
                    label="Item Gap"
                    value={Number(breadcrumbs?.gap ?? 8)}
                    min={2}
                    max={32}
                    suffix="px"
                    onChange={(value) => update('gap', value)}
                />
            </GroupHeader>

            {isHeader ? <GroupHeader title="Title & Description">
                {range('titleSize', 'Title size', 56, 24, 100)}
                <ColorControl label="Title color" value={breadcrumbs.titleColor || '#ffffff'} defaultColor="#ffffff" onChange={(value) => update('titleColor', value)} />
                {content.description ? <>
                    {range('descriptionSize', 'Description size', 18, 12, 32)}
                    <ColorControl label="Description color" value={breadcrumbs.descriptionColor || '#ffffff'} defaultColor="#ffffff" onChange={(value) => update('descriptionColor', value)} />
                </> : null}
                {range('titleLineHeight', 'Title line height', 1.25, 1, 1.8, 0.05, '')}
                {range('titleGap', 'Title & breadcrumbs spacing', 24, 0, 80)}
            </GroupHeader> : null}

            <GroupHeader title="Breadcrumbs">
                {range('fontSize', 'Text Size', 14, 10, 28)}
                <RangeControl
                    label="Separator Size"
                    value={Number(breadcrumbs?.separatorSize ?? 16)}
                    min={10}
                    max={32}
                    suffix="px"
                    onChange={(value) => update('separatorSize', value)}
                />
                {range('lineHeight', 'Line height', 1.5, 1, 2, 0.05, '')}
                <SelectControl
                    label="Current page weight"
                    value={String(breadcrumbs.currentWeight || 600)}
                    onChange={(value) => update('currentWeight', Number(value))}
                    options={[{ value: '400', label: 'Regular' }, { value: '500', label: 'Medium' }, { value: '600', label: 'Semi-bold' }, { value: '700', label: 'Bold' }]}
                />
                <ColorControl
                    label="Link Color"
                    value={breadcrumbs[(isHeader ? 'headerLinkColor' : 'linkColor')] || (isHeader ? '#ffffff' : '#475569')}
                    defaultColor={isHeader ? '#ffffff' : '#475569'}
                    onChange={(value) => update((isHeader ? 'headerLinkColor' : 'linkColor'), value)}
                />
                <ColorControl
                    label="Current Color"
                    value={breadcrumbs[(isHeader ? 'headerCurrentColor' : 'currentColor')] || (isHeader ? '#ffffff' : '#0f172a')}
                    defaultColor={isHeader ? '#ffffff' : '#0f172a'}
                    onChange={(value) => update((isHeader ? 'headerCurrentColor' : 'currentColor'), value)}
                />
                <ColorControl
                    label="Separator Color"
                    value={breadcrumbs[(isHeader ? 'headerSeparatorColor' : 'separatorColor')] || (isHeader ? '#ffffff' : '#94a3b8')}
                    defaultColor={isHeader ? '#ffffff' : '#94a3b8'}
                    onChange={(value) => update((isHeader ? 'headerSeparatorColor' : 'separatorColor'), value)}
                />
            </GroupHeader>

            <GroupHeader title="Spacing & Corners">
                {isHeader ? <>
                    {range('verticalPadding', 'Top & bottom padding', 80, 0, 200)}
                    {range('horizontalPadding', 'Side padding', 24, 0, 100)}
                    {range('radius', 'Corner radius', 0, 0, 100)}
                </> : <>
                <ColorControl
                    label="Border Color"
                    value={breadcrumbs?.borderColor || 'transparent'}
                    defaultColor="transparent"
                    onChange={(value) => update('borderColor', value || 'transparent')}
                />
                <RangeControl
                    label="Border Width"
                    value={Number(breadcrumbs?.borderWidth ?? 0)}
                    min={0}
                    max={8}
                    suffix="px"
                    onChange={(value) => update('borderWidth', value)}
                />
                <RangeControl
                    label="Corner Radius"
                    value={Number(breadcrumbs?.radius ?? 0)}
                    min={0}
                    max={48}
                    suffix="px"
                    onChange={(value) => update('radius', value)}
                />
                <RangeControl
                    label="Horizontal Padding"
                    value={Number(breadcrumbs?.horizontalPadding ?? 16)}
                    min={0}
                    max={80}
                    suffix="px"
                    onChange={(value) => update('horizontalPadding', value)}
                />
                <RangeControl
                    label="Vertical Padding"
                    value={Number(breadcrumbs?.verticalPadding ?? 12)}
                    min={0}
                    max={64}
                    suffix="px"
                    onChange={(value) => update('verticalPadding', value)}
                />
                </>}
            </GroupHeader>
        </>
    );
}
