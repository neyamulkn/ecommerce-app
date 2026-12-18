import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';
import { hasContent } from '../utils/contentVisibility';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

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

export default function PricingStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = getActiveDevice(deviceType);
    const DeviceIcon = getDeviceIcon(activeDevice);
    const columnsByDevice = toResponsiveObject(settings?.columnsByDevice);
    const activeColumns = Number(getResponsiveValue(columnsByDevice, activeDevice, settings?.columns ?? 3));
    const cardStyle = settings?.cardStyle || 'solid';

    return (
        <>
            <GroupHeader visible={hasContent(content.plans)} title="Pricing Display">
                <InputControl
                    label="Currency Symbol"
                    value={settings?.currency || '$'}
                    onChange={(value) => onChange('currency', value || '$')}
                />

                <InputControl
                    label="Featured Badge"
                    value={settings?.featuredBadge || 'Most Popular'}
                    onChange={(value) => onChange('featuredBadge', value || 'Most Popular')}
                />

                <ToggleControl
                    label="Show billing period"
                    checked={settings?.showPeriod !== false}
                    onChange={(checked) => onChange('showPeriod', checked)}
                />
            </GroupHeader>

            <GroupHeader visible={hasContent(content.plans)} title="Layout">
                <RangeControl
                    label={responsiveLabel('Columns', DeviceIcon)}
                    value={Number.isFinite(activeColumns) ? activeColumns : 3}
                    min={1}
                    max={4}
                    step={1}
                    onChange={(value) => onChange('columnsByDevice', {
                        ...columnsByDevice,
                        [activeDevice]: value,
                    })}
                />

                <RangeControl
                    label="Card Gap"
                    value={Number(settings?.cardGap ?? 16)}
                    min={0}
                    max={64}
                    suffix="px"
                    onChange={(value) => onChange('cardGap', value)}
                />
            </GroupHeader>

            <GroupHeader visible={hasContent(content.plans)} title="Card Design">
                <SelectControl
                    label="Style"
                    value={cardStyle}
                    onChange={(value) => onChange('cardStyle', value)}
                    options={[
                        { value: 'solid', label: 'Solid' },
                        { value: 'outline', label: 'Outline' },
                        { value: 'soft', label: 'Soft' },
                        { value: 'minimal', label: 'Minimal' },
                    ]}
                />

                <RangeControl
                    label="Padding"
                    value={Number(settings?.cardPadding ?? 20)}
                    min={8}
                    max={48}
                    suffix="px"
                    onChange={(value) => onChange('cardPadding', value)}
                />

                <RangeControl
                    label="Border Radius"
                    value={Number(settings?.cardRadius ?? 12)}
                    min={0}
                    max={40}
                    suffix="px"
                    onChange={(value) => onChange('cardRadius', value)}
                />
            </GroupHeader>

            <GroupHeader visible={hasContent(content.plans)} title="Typography">
                <RangeControl
                    label="Title Size"
                    value={Number(settings?.planNameSize ?? 18)}
                    min={14}
                    max={32}
                    suffix="px"
                    onChange={(value) => onChange('planNameSize', value)}
                />
                <RangeControl
                    label="Price Size"
                    value={Number(settings?.priceSize ?? 32)}
                    min={20}
                    max={56}
                    suffix="px"
                    onChange={(value) => onChange('priceSize', value)}
                />
                <RangeControl
                    label="Feature Size"
                    value={Number(settings?.featureSize ?? 14)}
                    min={11}
                    max={20}
                    suffix="px"
                    onChange={(value) => onChange('featureSize', value)}
                />
            </GroupHeader>

            <GroupHeader visible={hasContent(content.plans)} title="Colors">
                <ColorControl label="Card Background" value={settings?.cardBgColor || '#ffffff'} onChange={(value) => onChange('cardBgColor', value)} defaultColor="#ffffff" />
                <ColorControl label="Card Border" value={settings?.cardBorderColor || '#e5e7eb'} onChange={(value) => onChange('cardBorderColor', value)} defaultColor="#e5e7eb" />
                <ColorControl label="Featured Background" value={settings?.featuredBgColor || '#eff6ff'} onChange={(value) => onChange('featuredBgColor', value)} defaultColor="#eff6ff" />
                <ColorControl label="Featured Border" value={settings?.featuredBorderColor || '#3b82f6'} onChange={(value) => onChange('featuredBorderColor', value)} defaultColor="#3b82f6" />
                <ColorControl label="Badge Background" value={settings?.badgeBgColor || '#2563eb'} onChange={(value) => onChange('badgeBgColor', value)} defaultColor="#2563eb" />
                <ColorControl label="Badge Text" value={settings?.badgeTextColor || '#ffffff'} onChange={(value) => onChange('badgeTextColor', value)} defaultColor="#ffffff" />
                <ColorControl label="Price" value={settings?.priceColor || '#111827'} onChange={(value) => onChange('priceColor', value)} defaultColor="#111827" />
                <ColorControl label="Feature Check" value={settings?.checkColor || '#16a34a'} onChange={(value) => onChange('checkColor', value)} defaultColor="#16a34a" />
                <ColorControl label="Button Background" value={settings?.buttonBgColor || '#111827'} onChange={(value) => onChange('buttonBgColor', value)} defaultColor="#111827" />
                <ColorControl label="Button Text" value={settings?.buttonTextColor || '#ffffff'} onChange={(value) => onChange('buttonTextColor', value)} defaultColor="#ffffff" />
                <ColorControl label="Featured Button" value={settings?.featuredButtonBgColor || '#2563eb'} onChange={(value) => onChange('featuredButtonBgColor', value)} defaultColor="#2563eb" />
            </GroupHeader>
        </>
    );
}

function InputControl({ label, value, onChange }) {
    return (
        <div className="mb-3 grid grid-cols-2 gap-2">
            <label className="text-xs text-gray-700">{label}</label>
            <input
                type="text"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
            />
        </div>
    );
}
