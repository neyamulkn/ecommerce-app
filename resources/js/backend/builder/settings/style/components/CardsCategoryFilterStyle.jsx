import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import AlignmentControl from '../../controls/AlignmentControl';
import ColorControl from '../../controls/ColorControl';
import DeviceLabel from '../../controls/DeviceLabel';
import GroupHeader from '../../controls/GroupHeader';
import RangeControl from '../../controls/RangeControl';
import SelectControl from '../../controls/SelectControl';

export default function CardsCategoryFilterStyle({ settings, onChange }) {
    const { deviceType } = useBuilderDevice();
    const tabs = settings.filterDisplay === 'tabs';
    const color = (key, label, fallback) => <ColorControl label={label} value={settings[key] ?? fallback} defaultColor={fallback} onChange={(value) => onChange(key, value)} />;
    const range = (key, label, fallback, min, max) => <RangeControl label={label} value={settings[key] ?? fallback} min={min} max={max} suffix="px" onChange={(value) => onChange(key, value)} />;

    return <GroupHeader id="cards_category_filter" title="Category Filter" defaultOpen={false}>
        <SelectControl label="Display as" value={settings.filterDisplay || 'dropdown'} onChange={(value) => onChange('filterDisplay', value)} options={[{ value: 'dropdown', label: 'Dropdown' }, { value: 'tabs', label: 'Tabs' }]} />
        <SelectControl label="Position" value={settings.filterPosition || 'below-heading'} onChange={(value) => onChange('filterPosition', value)} options={[{ value: 'below-heading', label: 'Below the title' }, { value: 'beside-title', label: 'Beside the title' }]} />
        {settings.filterPosition === 'beside-title' ? null : <AlignmentControl label="Alignment" values={settings.filterAlignment || { desktop: 'left' }} defaultValue="left" onChange={(value) => onChange('filterAlignment', value)} />}
        <RangeControl label={<DeviceLabel>Text size</DeviceLabel>} value={settings.filterFontSizeByDevice?.[deviceType] ?? settings.filterFontSizeByDevice?.desktop ?? 14} min={10} max={28} suffix="px" onChange={(value) => onChange('filterFontSizeByDevice', { ...settings.filterFontSizeByDevice, [deviceType]: value })} />
        {range('filterGap', tabs ? 'Space between tabs' : 'Label & dropdown spacing', tabs ? 8 : 12, 0, 40)}
        {settings.filterPosition === 'beside-title' ? null : range('filterBottomGap', 'Space below filter', 20, 0, 100)}
        {range('filterRadius', 'Corner radius', 8, 0, 100)}
        {range('filterPaddingX', 'Side padding', 16, 0, 48)}
        {range('filterPaddingY', 'Top & bottom padding', 8, 0, 32)}
        {color('filterTextColor', 'Text color', '#475569')}
        {color('filterBgColor', 'Background color', '#ffffff')}
        {color('filterBorderColor', 'Border color', '#e2e8f0')}
        {tabs ? <>
            {color('filterActiveTextColor', 'Active text color', '#ffffff')}
            {color('filterActiveBgColor', 'Active background color', '#2563eb')}
            {color('filterHoverTextColor', 'Hover text color', '#1d4ed8')}
            {color('filterHoverBgColor', 'Hover background color', '#eff6ff')}
        </> : null}
    </GroupHeader>;
}
