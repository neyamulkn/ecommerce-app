import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import { getTabSettings } from '../../widgets/Tabs';
import ColorControl from '../controls/ColorControl';
import DeviceLabel from '../controls/DeviceLabel';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { hasContent } from '../utils/contentVisibility';

/**
 * Style tab in reading order. A control shows only when the content it styles exists, and groups are kept
 * for three or more settings; single settings sit loose.
 */
export default function TabsStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const device = ['desktop', 'tablet', 'mobile'].includes(deviceType) ? deviceType : 'desktop';
    const config = getTabSettings(settings, device);
    const { timeline, position } = config;
    const sideBar = position === 'left' || position === 'right';
    const tabs = Array.isArray(content.tabs) ? content.tabs : [];
    const hasTabs = hasContent(tabs);
    const hasImages = tabs.some((tab) => tab?.mediaType === 'image' && hasContent(tab.image));
    const hasIcons = tabs.some((tab) => tab?.mediaType === 'icon' && hasContent(tab.iconName));

    const setPosition = (value) => onChange('tabPositionByDevice', { ...(settings.tabPositionByDevice || {}), [device]: value });
    const positions = [{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }];

    if (!hasTabs) return null;

    return (
        <div className="space-y-2">
            <GroupHeader id="tabs_style_bar" title="1. Tab Bar" defaultOpen>
                <SelectControl
                    label={<DeviceLabel>Tab bar position</DeviceLabel>}
                    value={position}
                    onChange={setPosition}
                    options={timeline ? positions : [...positions, { value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }]}
                />
                <SelectControl
                    label="Tab style"
                    value={config.variant}
                    onChange={(value) => onChange('variant', value)}
                    options={[{ value: 'underline', label: 'Underline' }, { value: 'boxed', label: 'Boxed' }, { value: 'timeline', label: 'Timeline' }]}
                />
                <ToggleControl visible={!timeline && !sideBar} label="Full width tabs" checked={config.fullWidth} onChange={(value) => onChange('fullWidthTabs', value)} />
            </GroupHeader>

            <GroupHeader id="tabs_style_media" title="2. Tab Media" visible={hasImages || hasIcons} defaultOpen>
                <SelectControl
                    label="Position"
                    value={config.mediaPosition}
                    onChange={(value) => onChange('mediaPosition', value)}
                    options={[{ value: 'above', label: 'Above title' }, { value: 'left', label: 'Left of title' }, { value: 'right', label: 'Right of title' }, { value: 'below', label: 'Below title' }]}
                />
                <RangeControl label="Gap to title" value={config.mediaGap} min={0} max={40} suffix="px" onChange={(value) => onChange('mediaGap', value)} />
                <RangeControl visible={hasIcons} label="Icon size" value={config.iconSize} min={12} max={64} suffix="px" onChange={(value) => onChange('iconSize', value)} />
                <ColorControl visible={hasIcons} label="Icon color" value={config.iconColor || '#374151'} onChange={(value) => onChange('iconColor', value)} defaultColor="#374151" />
                <SelectControl
                    visible={hasImages}
                    label="Image shape"
                    value={config.imageShape}
                    onChange={(value) => onChange('imageShape', value)}
                    options={[{ value: 'circle', label: 'Circle' }, { value: 'rounded', label: 'Rounded corners' }, { value: 'square', label: 'Square corners' }]}
                />
                <RangeControl visible={hasImages} label="Image size" value={config.imageSize} min={16} max={300} suffix="px" onChange={(value) => onChange('imageSize', value)} />
                <RangeControl visible={hasImages && config.imageShape === 'rounded'} label="Corner radius" value={config.imageRadius} min={0} max={80} suffix="px" onChange={(value) => onChange('imageRadius', value)} />
            </GroupHeader>

            <GroupHeader id="tabs_style_slider" title="3. Slider" visible={timeline} defaultOpen={false}>
                <RangeControl label={<DeviceLabel>Tabs visible at once</DeviceLabel>} value={config.tabsVisible} min={1} max={8} onChange={(value) => onChange('tabsVisibleByDevice', { ...(settings.tabsVisibleByDevice || {}), [device]: value })} />
                <ToggleControl label="Auto-play through the tabs" checked={config.autoplay} onChange={(value) => onChange('autoplay', value)} />
                <RangeControl visible={config.autoplay} label="Time on each tab" value={config.autoplayDelay} min={1500} max={12000} step={500} suffix="ms" onChange={(value) => onChange('autoplayDelay', value)} />
            </GroupHeader>

            <SelectControl
                label="Text alignment"
                value={config.align}
                onChange={(value) => onChange('contentAlign', value)}
                options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Center' }, { value: 'right', label: 'Right' }]}
            />
            <SelectControl
                label="Animation on tab change"
                value={config.animation}
                onChange={(value) => onChange('contentAnimation', value)}
                options={[{ value: 'none', label: 'None' }, { value: 'fade', label: 'Fade in' }, { value: 'slide', label: 'Slide up' }]}
            />
        </div>
    );
}
