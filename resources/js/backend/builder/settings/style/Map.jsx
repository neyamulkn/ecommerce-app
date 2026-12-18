import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import AlignmentControl from '../controls/AlignmentControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';

const COLOR_PRESETS = [
    { value: 'none', label: 'Default' },
    { value: 'grayscale', label: 'Grayscale' },
    { value: 'dark', label: 'Dark' },
    { value: 'high-contrast', label: 'High Contrast' },
    { value: 'warm', label: 'Warm' },
];

export default function MapStyle({ settings = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = ['desktop', 'tablet', 'mobile'].includes(deviceType)
        ? deviceType
        : 'desktop';
    const DeviceIcon = activeDevice === 'mobile'
        ? MonitorSmartphone
        : (activeDevice === 'tablet' ? TabletSmartphoneIcon : Monitor);
    const map = settings?.map || {};
    const widthByDevice = {
        desktop: Number(map?.widthByDevice?.desktop ?? map?.width ?? 100),
        tablet: Number(map?.widthByDevice?.tablet ?? map?.width ?? 100),
        mobile: Number(map?.widthByDevice?.mobile ?? map?.width ?? 100),
    };
    const heightByDevice = {
        desktop: Number(map?.heightByDevice?.desktop ?? map?.height ?? 320),
        tablet: Number(map?.heightByDevice?.tablet ?? map?.height ?? 320),
        mobile: Number(map?.heightByDevice?.mobile ?? map?.height ?? 320),
    };
    const alignment = {
        desktop: map?.alignment?.desktop || 'center',
        tablet: map?.alignment?.tablet || map?.alignment?.desktop || 'center',
        mobile: map?.alignment?.mobile || map?.alignment?.desktop || 'center',
    };

    const updateMap = (key, value) => {
        onChange('map', {
            ...map,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Map Layout">
                <RangeControl
                    label={(
                        <span className="flex items-center gap-1">
                            Map Width
                            <DeviceIcon className="h-3.5 w-3.5 text-blue-400" />
                        </span>
                    )}
                    value={widthByDevice[activeDevice]}
                    min={20}
                    max={100}
                    suffix="%"
                    onChange={(value) => updateMap('widthByDevice', {
                        ...widthByDevice,
                        [activeDevice]: value,
                    })}
                />
                <RangeControl
                    label={(
                        <span className="flex items-center gap-1">
                            Map Height
                            <DeviceIcon className="h-3.5 w-3.5 text-blue-400" />
                        </span>
                    )}
                    value={heightByDevice[activeDevice]}
                    min={120}
                    max={900}
                    step={10}
                    suffix="px"
                    onChange={(value) => updateMap('heightByDevice', {
                        ...heightByDevice,
                        [activeDevice]: value,
                    })}
                />
                <AlignmentControl
                    label="Map Alignment"
                    values={alignment}
                    defaultValue="center"
                    onChange={(value) => updateMap('alignment', value)}
                />
            </GroupHeader>

            <GroupHeader title="Map Appearance">
                <RangeControl
                    label="Corner Radius"
                    value={Number(map?.radius ?? 8)}
                    min={0}
                    max={80}
                    suffix="px"
                    onChange={(value) => updateMap('radius', value)}
                />
                <SelectControl
                    label="Color Theme"
                    value={map?.colorPreset || 'none'}
                    onChange={(value) => updateMap('colorPreset', value)}
                    options={COLOR_PRESETS}
                />
            </GroupHeader>
        </>
    );
}
