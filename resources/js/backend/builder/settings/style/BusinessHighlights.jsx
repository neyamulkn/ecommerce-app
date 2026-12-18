import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import ToggleControl from '../controls/ToggleControl';

const getActiveDevice = (deviceType) => (
    ['desktop', 'tablet', 'mobile'].includes(deviceType) ? deviceType : 'desktop'
);

const getDeviceIcon = (deviceType) => {
    if (deviceType === 'mobile') return MonitorSmartphone;
    if (deviceType === 'tablet') return TabletSmartphoneIcon;
    return Monitor;
};

export default function BusinessHighlightsStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const showcase = settings?.businessHighlights || settings?.interactiveShowcase || {};
    const autoRotate = showcase.autoRotate ?? content?.autoRotate ?? true;
    const autoRotateInterval = Number(showcase.autoRotateInterval ?? content?.autoRotateInterval ?? 5);
    const heightByDevice = {
        desktop: Number(showcase?.heightByDevice?.desktop ?? 620),
        tablet: Number(showcase?.heightByDevice?.tablet ?? 560),
        mobile: Number(showcase?.heightByDevice?.mobile ?? 520),
    };
    const updateShowcase = (key, value) => onChange('businessHighlights', { ...showcase, [key]: value });

    return (
        <>
            <GroupHeader title="Behavior">
                <ToggleControl label="Auto change items" checked={autoRotate} onChange={(value) => updateShowcase('autoRotate', value)} />
                {autoRotate ? <RangeControl label="Change every" value={autoRotateInterval} min={3} max={15} suffix=" sec" onChange={(value) => updateShowcase('autoRotateInterval', value)} /> : null}
            </GroupHeader>

            <GroupHeader title="Layout">
                <RangeControl
                    label={<span className="flex items-center gap-1">Section height <DeviceIcon className="h-3.5 w-3.5 text-blue-400" /></span>}
                    value={heightByDevice[activeDevice]}
                    min={420}
                    max={900}
                    suffix="px"
                    onChange={(value) => updateShowcase('heightByDevice', { ...heightByDevice, [activeDevice]: value })}
                />
                <RangeControl label="Content width" value={Number(showcase.maxWidth ?? 1240)} min={760} max={1600} suffix="px" onChange={(value) => updateShowcase('maxWidth', value)} />
                <RangeControl label="Circle size" value={Number(showcase.circleSize ?? 460)} min={300} max={640} suffix="px" onChange={(value) => updateShowcase('circleSize', value)} />
                <RangeControl label="Background darkness" value={Number(showcase.overlayOpacity ?? 58)} min={0} max={90} suffix="%" onChange={(value) => updateShowcase('overlayOpacity', value)} />
            </GroupHeader>

            <GroupHeader title="Circle Colors">
                <RangeControl label="Segment opacity" value={Number(showcase.segmentOpacity ?? 55)} min={10} max={100} suffix="%" onChange={(value) => updateShowcase('segmentOpacity', value)} />
                <RangeControl label="Active segment opacity" value={Number(showcase.activeSegmentOpacity ?? 88)} min={10} max={100} suffix="%" onChange={(value) => updateShowcase('activeSegmentOpacity', value)} />
                <RangeControl label="Segment gap" value={Number(showcase.segmentGap ?? showcase.dividerWidth ?? 5)} min={1} max={12} suffix="px" onChange={(value) => updateShowcase('segmentGap', value)} />
                <RangeControl label="Border width" value={Number(showcase.segmentBorderWidth ?? 1.5)} min={0} max={4} step={0.5} suffix="px" onChange={(value) => updateShowcase('segmentBorderWidth', value)} />
                <div className="space-y-2 rounded border border-gray-200 p-3">
                    <ColorControl label="Segment" value={showcase.segmentColor || '#64748b'} defaultColor="#64748b" onChange={(value) => updateShowcase('segmentColor', value)} />
                    <ColorControl label="Active segment" value={showcase.activeSegmentColor || '#2563eb'} defaultColor="#2563eb" onChange={(value) => updateShowcase('activeSegmentColor', value)} />
                    <ColorControl label="Segment border" value={showcase.segmentBorderColor || showcase.segmentDividerColor || '#cbd5e1'} defaultColor="#cbd5e1" onChange={(value) => updateShowcase('segmentBorderColor', value)} />
                    <ColorControl label="Segment text" value={showcase.segmentTextColor || '#ffffff'} defaultColor="#ffffff" onChange={(value) => updateShowcase('segmentTextColor', value)} />
                    <ColorControl label="Center" value={showcase.centerColor || '#ffffff'} defaultColor="#ffffff" onChange={(value) => updateShowcase('centerColor', value)} />
                    <ColorControl label="Center text" value={showcase.centerTextColor || '#0f172a'} defaultColor="#0f172a" onChange={(value) => updateShowcase('centerTextColor', value)} />
                </div>
            </GroupHeader>

            <GroupHeader title="Content Colors">
                <div className="space-y-2 rounded border border-gray-200 p-3">
                    <ColorControl label="Background fallback" value={showcase.backgroundColor || '#0f172a'} defaultColor="#0f172a" onChange={(value) => updateShowcase('backgroundColor', value)} />
                    <ColorControl label="Image overlay" value={showcase.overlayColor || '#020617'} defaultColor="#020617" onChange={(value) => updateShowcase('overlayColor', value)} />
                    <ColorControl label="Label" value={showcase.accentColor || '#60a5fa'} defaultColor="#60a5fa" onChange={(value) => updateShowcase('accentColor', value)} />
                    <ColorControl label="Title" value={showcase.titleColor || '#ffffff'} defaultColor="#ffffff" onChange={(value) => updateShowcase('titleColor', value)} />
                    <ColorControl label="Description" value={showcase.descriptionColor || '#e2e8f0'} defaultColor="#e2e8f0" onChange={(value) => updateShowcase('descriptionColor', value)} />
                </div>
            </GroupHeader>
        </>
    );
}
