import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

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

const responsiveLabel = (label, DeviceIcon) => (
    <span className="flex items-center gap-1">
        {label}
        <DeviceIcon className="h-3.5 w-3.5 text-blue-400" />
    </span>
);

export default function IconStyle({ settings = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const icon = settings?.icon || {};
    const iconWidth = {
        desktop: Number(icon?.iconWidth?.desktop ?? icon?.size ?? 40),
        tablet: Number(icon?.iconWidth?.tablet ?? icon?.size ?? 36),
        mobile: Number(icon?.iconWidth?.mobile ?? icon?.size ?? 30),
    };

    const updateIcon = (key, value) => {
        onChange('icon', {
            ...icon,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Icon Layout">
                <RangeControl
                    label={responsiveLabel('Icon Width', DeviceIcon)}
                    value={iconWidth[activeDevice]}
                    min={10}
                    max={200}
                    suffix="px"
                    onChange={(value) => updateIcon('iconWidth', {
                        ...iconWidth,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label="Icon and Label Gap"
                    value={Number(icon?.iconGap ?? 8)}
                    min={0}
                    max={64}
                    suffix="px"
                    onChange={(value) => updateIcon('iconGap', value)}
                />
            </GroupHeader>

            <GroupHeader title="Icon Transform">
                <RangeControl
                    label="Rotate"
                    value={Number(icon?.iconRotate ?? 0)}
                    min={-180}
                    max={180}
                    suffix="deg"
                    onChange={(value) => updateIcon('iconRotate', value)}
                />
                <ToggleControl
                    label="Flip Horizontal"
                    checked={Boolean(icon?.iconFlipX)}
                    onChange={(checked) => updateIcon('iconFlipX', checked)}
                />
                <ToggleControl
                    label="Flip Vertical"
                    checked={Boolean(icon?.iconFlipY)}
                    onChange={(checked) => updateIcon('iconFlipY', checked)}
                />
            </GroupHeader>
        </>
    );
}
