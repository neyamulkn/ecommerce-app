import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

export default function SectionNavigationStyle({ settings = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const device = deviceType || 'desktop';
    const design = settings.sectionNavigation || {};
    const update = (key, value) => onChange('sectionNavigation', { ...design, [key]: value });
    const responsive = (key, value) => update(key, { ...toResponsiveObject(design[key]), [device]: value });
    return <>
        <GroupHeader title="Navigation behavior">
            <ToggleControl label="Smooth scrolling" checked={design.smoothScroll !== false} onChange={(value) => update('smoothScroll', value)} />
            <ToggleControl label="Sticky navigation" checked={design.sticky !== false} onChange={(value) => update('sticky', value)} />
            {design.sticky !== false ? <>
                <ToggleControl label="Also stick on tablet / mobile" checked={design.stickyOnMobile === true} onChange={(value) => update('stickyOnMobile', value)} />
            </> : null}
            <RangeControl label="Fixed header height / scroll offset" value={Number(design.headerOffset ?? 72)} min={0} max={240} suffix="px" onChange={(value) => update('headerOffset', value)} />
            <p className="text-xs leading-5 text-gray-500">Match your fixed header height so the menu and section heading remain visible after a click.</p>
        </GroupHeader>
        <GroupHeader title="Layout" defaultOpen={false}>
            <SelectControl label="Link alignment" value={design.align || 'center'} options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]} onChange={(value) => update('align', value)} />
            <RangeControl label="Maximum width" value={Number(design.maxWidth ?? 900)} min={280} max={1920} suffix="px" onChange={(value) => update('maxWidth', value)} />
            <RangeControl label={`Banner overlap (${device})`} value={Number(getResponsiveValue(design.overlapByDevice, device, 0))} min={0} max={200} suffix="px" onChange={(value) => responsive('overlapByDevice', value)} />
            <RangeControl label="Link gap" value={Number(design.itemGap ?? 18)} min={0} max={80} suffix="px" onChange={(value) => update('itemGap', value)} />
            <RangeControl label="Link padding" value={Number(design.itemPadding ?? 16)} min={4} max={40} suffix="px" onChange={(value) => update('itemPadding', value)} />
            <RangeControl label="Corner radius" value={Number(design.radius ?? 40)} min={0} max={80} suffix="px" onChange={(value) => update('radius', value)} />
            <RangeControl label={`Font size (${device})`} value={Number(getResponsiveValue(design.fontSizeByDevice, device, 16))} min={10} max={30} suffix="px" onChange={(value) => responsive('fontSizeByDevice', value)} />
        </GroupHeader>
        <GroupHeader title="Colors" defaultOpen={false}>
            {[['backgroundColor', 'Background', '#ffffff'], ['textColor', 'Link text', '#111827'], ['activeColor', 'Active link', '#0067ee'], ['borderColor', 'Border', '#e5e7eb']].map(([key, label, fallback]) => <ColorControl key={key} label={label} value={design[key] || fallback} onChange={(value) => update(key, value)} />)}
        </GroupHeader>
    </>;
}
