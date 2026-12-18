import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';

const clamp = (value, min, max, fallback) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
};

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

export default function DividerStyle({ settings = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const divider = settings?.divider || {};
    const widthByDevice = {
        desktop: clamp(divider?.widthByDevice?.desktop ?? divider?.lineWidth ?? 100, 5, 100, 100),
        tablet: clamp(divider?.widthByDevice?.tablet ?? divider?.lineWidth ?? 90, 5, 100, 90),
        mobile: clamp(divider?.widthByDevice?.mobile ?? divider?.lineWidth ?? 80, 5, 100, 80),
    };

    const updateDivider = (key, value) => {
        onChange('divider', {
            ...divider,
            [key]: value,
        });
    };

    const updateWidth = (value) => {
        updateDivider('widthByDevice', {
            ...widthByDevice,
            [activeDevice]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Divider Layout">
                <RangeControl
                    label={responsiveLabel('Line Width', DeviceIcon)}
                    value={widthByDevice[activeDevice]}
                    min={5}
                    max={100}
                    suffix="%"
                    onChange={updateWidth}
                />
                <SelectControl
                    label="Alignment"
                    value={divider?.align || 'center'}
                    onChange={(value) => updateDivider('align', value)}
                    options={[
                        { value: 'left', label: 'Left' },
                        { value: 'center', label: 'Center' },
                        { value: 'right', label: 'Right' },
                    ]}
                />
                <RangeControl
                    label="Top Space"
                    value={Number(divider?.spaceTop ?? 10)}
                    min={0}
                    max={200}
                    suffix="px"
                    onChange={(value) => updateDivider('spaceTop', value)}
                />
                <RangeControl
                    label="Bottom Space"
                    value={Number(divider?.spaceBottom ?? 10)}
                    min={0}
                    max={200}
                    suffix="px"
                    onChange={(value) => updateDivider('spaceBottom', value)}
                />
            </GroupHeader>

            <GroupHeader title="Divider Style">
                <RangeControl
                    label="Thickness"
                    value={Number(divider?.thickness ?? 1)}
                    min={1}
                    max={20}
                    suffix="px"
                    onChange={(value) => updateDivider('thickness', value)}
                />
                <SelectControl
                    label="Line Style"
                    value={divider?.lineStyle || 'solid'}
                    onChange={(value) => updateDivider('lineStyle', value)}
                    options={[
                        { value: 'solid', label: 'Solid' },
                        { value: 'dashed', label: 'Dashed' },
                        { value: 'dotted', label: 'Dotted' },
                        { value: 'double', label: 'Double' },
                    ]}
                />
                <ColorControl
                    label="Line Color"
                    value={divider?.color || '#d1d5db'}
                    onChange={(value) => updateDivider('color', value || '#d1d5db')}
                    defaultColor="#d1d5db"
                />
            </GroupHeader>
        </>
    );
}
