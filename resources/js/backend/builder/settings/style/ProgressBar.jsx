import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import ToggleControl from '../controls/ToggleControl';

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

export default function ProgressBarStyle({ settings = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const progress = settings?.progress || {};

    const widthByDevice = {
        desktop: clamp(progress?.widthByDevice?.desktop ?? 100, 5, 100, 100),
        tablet: clamp(progress?.widthByDevice?.tablet ?? 100, 5, 100, 100),
        mobile: clamp(progress?.widthByDevice?.mobile ?? 100, 5, 100, 100),
    };
    const heightByDevice = {
        desktop: clamp(progress?.heightByDevice?.desktop ?? 14, 2, 50, 14),
        tablet: clamp(progress?.heightByDevice?.tablet ?? 12, 2, 50, 12),
        mobile: clamp(progress?.heightByDevice?.mobile ?? 10, 2, 50, 10),
    };

    const updateProgress = (key, value) => {
        onChange('progress', {
            ...progress,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Progress Layout">
                <RangeControl
                    label={responsiveLabel('Width', DeviceIcon)}
                    value={widthByDevice[activeDevice]}
                    min={5}
                    max={100}
                    suffix="%"
                    onChange={(value) => updateProgress('widthByDevice', {
                        ...widthByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label={responsiveLabel('Height', DeviceIcon)}
                    value={heightByDevice[activeDevice]}
                    min={2}
                    max={50}
                    suffix="px"
                    onChange={(value) => updateProgress('heightByDevice', {
                        ...heightByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label="Corner Radius"
                    value={Number(progress?.radius ?? 999)}
                    min={0}
                    max={999}
                    suffix="px"
                    onChange={(value) => updateProgress('radius', value)}
                />
            </GroupHeader>

            <GroupHeader title="Progress Colors">
                <ColorControl
                    label="Fill Color"
                    value={progress?.fillColor || '#2563eb'}
                    onChange={(value) => updateProgress('fillColor', value || '#2563eb')}
                    defaultColor="#2563eb"
                />
                <ColorControl
                    label="Track Color"
                    value={progress?.trackColor || '#e5e7eb'}
                    onChange={(value) => updateProgress('trackColor', value || '#e5e7eb')}
                    defaultColor="#e5e7eb"
                />
                <ToggleControl
                    label="Use Gradient Fill"
                    checked={Boolean(progress?.useGradient)}
                    onChange={(checked) => updateProgress('useGradient', checked)}
                />
                {progress?.useGradient ? (
                    <>
                        <ColorControl
                            label="Gradient From"
                            value={progress?.gradientFrom || '#2563eb'}
                            onChange={(value) => updateProgress('gradientFrom', value || '#2563eb')}
                            defaultColor="#2563eb"
                        />
                        <ColorControl
                            label="Gradient To"
                            value={progress?.gradientTo || '#06b6d4'}
                            onChange={(value) => updateProgress('gradientTo', value || '#06b6d4')}
                            defaultColor="#06b6d4"
                        />
                    </>
                ) : null}
            </GroupHeader>

            <GroupHeader title="Progress Effect">
                <RangeControl
                    label="Animation Duration"
                    value={Number(progress?.animationDuration ?? 600)}
                    min={100}
                    max={3000}
                    step={50}
                    suffix="ms"
                    onChange={(value) => updateProgress('animationDuration', value)}
                />
                <ToggleControl
                    label="Striped"
                    checked={Boolean(progress?.striped)}
                    onChange={(checked) => updateProgress('striped', checked)}
                />
                <ToggleControl
                    label="Animated Stripe"
                    checked={Boolean(progress?.animated)}
                    onChange={(checked) => updateProgress('animated', checked)}
                />
            </GroupHeader>
        </>
    );
}
