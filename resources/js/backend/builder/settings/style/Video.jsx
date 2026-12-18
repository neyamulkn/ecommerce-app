import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';

const aspectRatioOptions = [
    { label: '16:9 Wide', value: '16 / 9' },
    { label: '4:3 Standard', value: '4 / 3' },
    { label: '1:1 Square', value: '1 / 1' },
    { label: '9:16 Portrait', value: '9 / 16' },
    { label: 'Auto', value: 'auto' },
    { label: 'Custom', value: 'custom' },
];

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

export default function VideoStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const video = settings?.video || {};
    const usesThumbnail = content?.displayMode === 'thumbnail';
    const hasCustomThumbnail = Boolean(String(content?.thumbnail || '').trim());
    const hasAutomaticThumbnail = (content?.sourceType || 'youtube') === 'youtube'
        && content?.autoThumbnail !== false
        && Boolean(String(content?.url || '').trim());
    const hasThumbnailImage = hasCustomThumbnail || hasAutomaticThumbnail;
    const widthByDevice = {
        desktop: Number(video?.widthByDevice?.desktop ?? video?.width ?? 100),
        tablet: Number(video?.widthByDevice?.tablet ?? video?.width ?? 100),
        mobile: Number(video?.widthByDevice?.mobile ?? video?.width ?? 100),
    };
    const playButtonSizeByDevice = {
        desktop: Number(video?.playButtonSizeByDevice?.desktop ?? 72),
        tablet: Number(video?.playButtonSizeByDevice?.tablet ?? 64),
        mobile: Number(video?.playButtonSizeByDevice?.mobile ?? 56),
    };
    const ratio = video?.aspectRatio || '16 / 9';
    const heightMode = video?.heightMode === 'fixed' ? 'fixed' : 'auto';

    const updateVideo = (key, value) => {
        onChange('video', {
            ...video,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Video Layout">
                <RangeControl
                    label={responsiveLabel('Video Width', DeviceIcon)}
                    value={Math.min(100, Math.max(20, Number(widthByDevice[activeDevice]) || 100))}
                    min={20}
                    max={100}
                    suffix="%"
                    onChange={(value) => updateVideo('widthByDevice', {
                        ...widthByDevice,
                        [activeDevice]: value,
                    })}
                />
            </GroupHeader>

            <GroupHeader title="Video Shape">
                <SelectControl
                    label="Height"
                    value={heightMode}
                    onChange={(value) => updateVideo('heightMode', value)}
                    options={[{ value: 'auto', label: 'From the ratio' }, { value: 'fixed', label: 'Fixed height' }]}
                />
                {heightMode === 'fixed' ? (
                    <RangeControl
                        label={responsiveLabel('Height', DeviceIcon)}
                        value={Number(video?.heightByDevice?.[activeDevice] ?? 400)}
                        min={120}
                        max={1200}
                        suffix="px"
                        onChange={(value) => updateVideo('heightByDevice', { ...(video?.heightByDevice || {}), [activeDevice]: value })}
                    />
                ) : (
                    <>
                        <SelectControl label="Ratio" value={ratio} onChange={(value) => updateVideo('aspectRatio', value)} options={aspectRatioOptions} />
                        {ratio === 'custom' ? (
                            <div className="mb-3">
                                <div className="flex items-center gap-2">
                                    <input type="number" min={1} max={100} value={video?.ratioWidth ?? 16} onChange={(event) => updateVideo('ratioWidth', Math.max(1, Number(event.target.value) || 1))} className="w-full rounded border border-gray-300 px-3 py-2 text-sm" aria-label="Ratio width" />
                                    <span className="text-gray-500">:</span>
                                    <input type="number" min={1} max={100} value={video?.ratioHeight ?? 9} onChange={(event) => updateVideo('ratioHeight', Math.max(1, Number(event.target.value) || 1))} className="w-full rounded border border-gray-300 px-3 py-2 text-sm" aria-label="Ratio height" />
                                </div>
                                <p className="mt-1 text-[11px] text-gray-400">Width : height. 21 : 9 is wide, 9 : 16 is a phone screen.</p>
                            </div>
                        ) : null}
                    </>
                )}
            </GroupHeader>

            {usesThumbnail ? <GroupHeader title="Thumbnail & Play Button">
                {hasThumbnailImage ? <>
                    <RangeControl label="Corner roundness" value={Number(video.borderRadius ?? 12)} min={0} max={40} suffix="px" onChange={(value) => updateVideo('borderRadius', value)} />
                    <RangeControl label="Dark overlay" value={Number(video.overlayOpacity ?? 35)} min={0} max={80} suffix="%" onChange={(value) => updateVideo('overlayOpacity', value)} />
                    <RangeControl label="Border width" value={Number(video.thumbnailBorderWidth ?? 0)} min={0} max={8} suffix="px" onChange={(value) => updateVideo('thumbnailBorderWidth', value)} />
                </> : null}
                <RangeControl
                    label={responsiveLabel('Play button size', DeviceIcon)}
                    value={Math.min(120, Math.max(36, Number(playButtonSizeByDevice[activeDevice]) || 64))}
                    min={36}
                    max={120}
                    suffix="px"
                    onChange={(value) => updateVideo('playButtonSizeByDevice', { ...playButtonSizeByDevice, [activeDevice]: value })}
                />

                <label className="mb-3 block">
                    <span className="mb-1 block text-xs text-gray-700">Play animation</span>
                    <select className="w-full rounded border border-gray-300 px-3 py-2 text-sm" value={video.playAnimation || 'ripple'} onChange={(event) => updateVideo('playAnimation', event.target.value)}>
                        <option value="none">None</option>
                        <option value="pulse">Soft pulse</option>
                        <option value="ripple">Ripple rings</option>
                        <option value="blink">Blink ring</option>
                    </select>
                </label>

                <div className="space-y-2 rounded border border-gray-200 p-3">
                    {hasThumbnailImage ? <ColorControl label="Overlay color" value={video.overlayColor || '#000000'} defaultColor="#000000" onChange={(value) => updateVideo('overlayColor', value)} /> : null}
                    <ColorControl label="Button color" value={video.playButtonColor || '#2563eb'} defaultColor="#2563eb" onChange={(value) => updateVideo('playButtonColor', value)} />
                    <ColorControl label="Play icon color" value={video.playIconColor || '#ffffff'} defaultColor="#ffffff" onChange={(value) => updateVideo('playIconColor', value)} />
                    <ColorControl label="Animation ring color" value={video.playRingColor || '#60a5fa'} defaultColor="#60a5fa" onChange={(value) => updateVideo('playRingColor', value)} />
                    {hasThumbnailImage ? <ColorControl label="Border color" value={video.thumbnailBorderColor || '#ffffff'} defaultColor="#ffffff" onChange={(value) => updateVideo('thumbnailBorderColor', value)} /> : null}
                </div>
            </GroupHeader> : null}
        </>
    );
}
