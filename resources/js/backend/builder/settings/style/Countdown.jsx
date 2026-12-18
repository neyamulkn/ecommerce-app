import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import AlignmentControl from '../controls/AlignmentControl';
import ColorPickerBox from '../controls/ColorPickerBox';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

const getValue = (settings, key, fallback) => settings?.countdown?.[key] ?? fallback;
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
        <DeviceIcon className="h-3.5 w-3.5 text-blue-400" />
    </span>
);

export default function CountdownStyle({ settings = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const countdown = settings?.countdown || {};
    const gapByDevice = toResponsiveObject(countdown.gapByDevice);
    const minWidthByDevice = toResponsiveObject(countdown.minWidthByDevice);
    const numberSizeByDevice = toResponsiveObject(countdown.numberSizeByDevice);
    const labelSizeByDevice = toResponsiveObject(countdown.labelSizeByDevice);
    const activeGap = Number(getResponsiveValue(gapByDevice, activeDevice, countdown.gap ?? 8));
    const activeMinWidth = Number(getResponsiveValue(minWidthByDevice, activeDevice, countdown.minWidth ?? 72));
    const activeNumberSize = Number(getResponsiveValue(numberSizeByDevice, activeDevice, countdown.numberSize ?? 28));
    const activeLabelSize = Number(getResponsiveValue(labelSizeByDevice, activeDevice, countdown.labelSize ?? 11));

    const updateCountdown = (key, value) => {
        onChange('countdown', {
            ...countdown,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Countdown Layout">
                <AlignmentControl
                    label="Alignment"
                    values={settings?.countdownAlignment || {}}
                    defaultValue="left"
                    onChange={(value) => onChange('countdownAlignment', value)}
                />
                <RangeControl
                    label={responsiveLabel('Block Gap', DeviceIcon)}
                    value={activeGap}
                    min={0}
                    max={48}
                    suffix="px"
                    onChange={(value) => updateCountdown('gapByDevice', {
                        ...gapByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label={responsiveLabel('Block Min Width', DeviceIcon)}
                    value={activeMinWidth}
                    min={48}
                    max={180}
                    suffix="px"
                    onChange={(value) => updateCountdown('minWidthByDevice', {
                        ...minWidthByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label="Block Radius"
                    value={Number(getValue(settings, 'radius', 8))}
                    min={0}
                    max={32}
                    suffix="px"
                    onChange={(value) => updateCountdown('radius', value)}
                />
            </GroupHeader>

            <GroupHeader title="Countdown Text">
                <RangeControl
                    label={responsiveLabel('Number Size', DeviceIcon)}
                    value={activeNumberSize}
                    min={14}
                    max={72}
                    suffix="px"
                    onChange={(value) => updateCountdown('numberSizeByDevice', {
                        ...numberSizeByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label={responsiveLabel('Label Size', DeviceIcon)}
                    value={activeLabelSize}
                    min={8}
                    max={24}
                    suffix="px"
                    onChange={(value) => updateCountdown('labelSizeByDevice', {
                        ...labelSizeByDevice,
                        [activeDevice]: value,
                    })}
                />
            </GroupHeader>

            <GroupHeader title="Countdown Colors">
                <div className="space-y-3">
                    <ColorRow
                        label="Title"
                        value={getValue(settings, 'titleColor', '#111827')}
                        defaultColor="#111827"
                        onChange={(value) => updateCountdown('titleColor', value || '#111827')}
                    />
                    <ColorRow
                        label="Number"
                        value={getValue(settings, 'numberColor', '#111827')}
                        defaultColor="#111827"
                        onChange={(value) => updateCountdown('numberColor', value || '#111827')}
                    />
                    <ColorRow
                        label="Label"
                        value={getValue(settings, 'labelColor', '#6b7280')}
                        defaultColor="#6b7280"
                        onChange={(value) => updateCountdown('labelColor', value || '#6b7280')}
                    />
                    <ColorRow
                        label="Block BG"
                        value={getValue(settings, 'blockBgColor', '#ffffff')}
                        defaultColor="#ffffff"
                        onChange={(value) => updateCountdown('blockBgColor', value || '#ffffff')}
                    />
                    <ColorRow
                        label="Block Border"
                        value={getValue(settings, 'blockBorderColor', '#e5e7eb')}
                        defaultColor="#e5e7eb"
                        onChange={(value) => updateCountdown('blockBorderColor', value || '#e5e7eb')}
                    />
                </div>
            </GroupHeader>

            <GroupHeader title="Finished State">
                <div className="space-y-3">
                    <ColorRow
                        label="Text"
                        value={getValue(settings, 'finishedTextColor', '#991b1b')}
                        defaultColor="#991b1b"
                        onChange={(value) => updateCountdown('finishedTextColor', value || '#991b1b')}
                    />
                    <ColorRow
                        label="Background"
                        value={getValue(settings, 'finishedBgColor', '#fef2f2')}
                        defaultColor="#fef2f2"
                        onChange={(value) => updateCountdown('finishedBgColor', value || '#fef2f2')}
                    />
                    <ColorRow
                        label="Border"
                        value={getValue(settings, 'finishedBorderColor', '#fecaca')}
                        defaultColor="#fecaca"
                        onChange={(value) => updateCountdown('finishedBorderColor', value || '#fecaca')}
                    />
                </div>
            </GroupHeader>
        </>
    );
}

function ColorRow({ label, value, defaultColor, onChange }) {
    return (
        <div className="flex items-center justify-between rounded border border-gray-200 px-2 py-1.5">
            <span className="text-xs text-gray-700">{label}</span>
            <ColorPickerBox
                value={value}
                onChange={onChange}
                defaultColor={defaultColor}
                resetValue={String(label).toLowerCase().includes('background')
                    ? 'unset'
                    : /(text|title|label|icon|description|number)/.test(String(label).toLowerCase())
                        ? '#000000'
                        : defaultColor}
            />
        </div>
    );
}
