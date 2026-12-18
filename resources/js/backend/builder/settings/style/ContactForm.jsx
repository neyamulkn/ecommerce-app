import { Monitor, MonitorSmartphone, TabletSmartphoneIcon } from 'lucide-react';

import { useBuilderDevice } from '@backend/contexts/BuilderContext';

import ColorControl from '../controls/ColorControl';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import { getResponsiveValue, toResponsiveObject } from '../utils/responsiveValues';

const getValue = (settings, key, fallback) => settings?.[key] ?? fallback;
const clamp = (value, min, max, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

const activeDeviceName = (deviceType) => (
    ['desktop', 'tablet', 'mobile'].includes(deviceType) ? deviceType : 'desktop'
);

const deviceIcon = (device) => {
    if (device === 'mobile') return MonitorSmartphone;
    if (device === 'tablet') return TabletSmartphoneIcon;
    return Monitor;
};

const responsiveLabel = (label, DeviceIcon) => (
    <span className="flex items-center gap-1">
        {label}
        <DeviceIcon className="h-3.5 w-3.5 text-blue-500" />
    </span>
);

export default function ContactFormStyle({ settings = {}, content = {}, onChange }) {
    const { deviceType } = useBuilderDevice();
    const activeDevice = activeDeviceName(deviceType);
    const DeviceIcon = deviceIcon(activeDevice);
    const panelPaddingByDevice = toResponsiveObject(getValue(settings, 'panelPaddingByDevice', {}));
    const titleSizeByDevice = toResponsiveObject(getValue(settings, 'titleSizeByDevice', {}));
    const subtitleSizeByDevice = toResponsiveObject(getValue(settings, 'subtitleSizeByDevice', {}));
    const buttonWidthMode = getValue(settings, 'buttonWidthMode', 'full') === 'fixed' ? 'fixed' : 'full';
    const hasHeading = Boolean(String(content?.title || '').trim() || String(content?.subtitle || '').trim());
    const hasPrivacyNote = Boolean(String(content?.privacyNote ?? 'Your details are kept private and secure.').trim());

    const updateResponsive = (key, current, value) => {
        onChange(key, { ...current, [activeDevice]: value });
    };

    return (
        <div className="space-y-2">
            <GroupHeader id="contact_form_container" title="Form" defaultOpen>
                <RangeControl
                    label="Form Width"
                    value={clamp(getValue(settings, 'formMaxWidth', 760), 360, 1400, 760)}
                    min={360}
                    max={1400}
                    step={20}
                    suffix="px"
                    onChange={(value) => onChange('formMaxWidth', value)}
                />
                <SelectControl
                    label="Alignment"
                    value={getValue(settings, 'formAlign', 'center')}
                    onChange={(value) => onChange('formAlign', value)}
                    options={[
                        { value: 'left', label: 'Left' },
                        { value: 'center', label: 'Center' },
                        { value: 'right', label: 'Right' },
                    ]}
                />
                <RangeControl
                    label={responsiveLabel('Inner Padding', DeviceIcon)}
                    value={clamp(getResponsiveValue(panelPaddingByDevice, activeDevice, activeDevice === 'mobile' ? 18 : 24), 0, 64, 24)}
                    min={0}
                    max={64}
                    suffix="px"
                    onChange={(value) => updateResponsive('panelPaddingByDevice', panelPaddingByDevice, value)}
                />
                <RangeControl label="Corner Radius" value={clamp(getValue(settings, 'panelRadius', 20), 0, 48, 20)} min={0} max={48} suffix="px" onChange={(value) => onChange('panelRadius', value)} />
                <SelectControl
                    label="Shadow"
                    value={getValue(settings, 'panelShadow', 'soft')}
                    onChange={(value) => onChange('panelShadow', value)}
                    options={[
                        { value: 'none', label: 'None' },
                        { value: 'soft', label: 'Soft' },
                        { value: 'medium', label: 'Medium' },
                        { value: 'strong', label: 'Strong' },
                    ]}
                />
                <ColorControl label="Background" value={getValue(settings, 'panelBg', '#ffffff')} onChange={(value) => onChange('panelBg', value)} defaultColor="transparent" />
                <ColorControl label="Border" value={getValue(settings, 'panelBorderColor', '#e5e7eb')} onChange={(value) => onChange('panelBorderColor', value)} defaultColor="transparent" />
            </GroupHeader>

            {hasHeading ? (
                <GroupHeader id="contact_form_heading" title="Heading" defaultOpen={false}>
                    <SelectControl
                        label="Alignment"
                        value={getValue(settings, 'headingAlign', 'left')}
                        onChange={(value) => onChange('headingAlign', value)}
                        options={[
                            { value: 'left', label: 'Left' },
                            { value: 'center', label: 'Center' },
                            { value: 'right', label: 'Right' },
                        ]}
                    />
                    {String(content?.title || '').trim() ? (
                        <>
                            <RangeControl
                                label={responsiveLabel('Title Size', DeviceIcon)}
                                value={clamp(getResponsiveValue(titleSizeByDevice, activeDevice, activeDevice === 'mobile' ? 22 : 24), 16, 56, 24)}
                                min={16}
                                max={56}
                                suffix="px"
                                onChange={(value) => updateResponsive('titleSizeByDevice', titleSizeByDevice, value)}
                            />
                            <ColorControl label="Title" value={getValue(settings, 'titleColor', '#111827')} onChange={(value) => onChange('titleColor', value)} defaultColor="#111827" />
                        </>
                    ) : null}
                    {String(content?.subtitle || '').trim() ? (
                        <>
                            <RangeControl
                                label={responsiveLabel('Description Size', DeviceIcon)}
                                value={clamp(getResponsiveValue(subtitleSizeByDevice, activeDevice, activeDevice === 'mobile' ? 13 : 14), 11, 28, 14)}
                                min={11}
                                max={28}
                                suffix="px"
                                onChange={(value) => updateResponsive('subtitleSizeByDevice', subtitleSizeByDevice, value)}
                            />
                            <ColorControl label="Description" value={getValue(settings, 'subtitleColor', '#6b7280')} onChange={(value) => onChange('subtitleColor', value)} defaultColor="#6b7280" />
                        </>
                    ) : null}
                </GroupHeader>
            ) : null}

            <GroupHeader id="contact_form_fields" title="Fields" defaultOpen={false}>
                <SelectControl
                    label="Multiple-choice options"
                    value={getValue(settings, 'choiceStyle', 'checkbox')}
                    onChange={(value) => onChange('choiceStyle', value)}
                    options={[
                        { value: 'checkbox', label: 'Checkbox with label' },
                        { value: 'pill', label: 'Pill buttons (fill when selected)' },
                    ]}
                />
                <RangeControl label="Space Between Fields" value={clamp(getValue(settings, 'fieldGap', 16), 6, 32, 16)} min={6} max={32} suffix="px" onChange={(value) => onChange('fieldGap', value)} />
                <RangeControl label="Input Height" value={clamp(getValue(settings, 'inputHeight', 48), 36, 72, 48)} min={36} max={72} suffix="px" onChange={(value) => onChange('inputHeight', value)} />
                <RangeControl label="Message Height" value={clamp(getValue(settings, 'textareaHeight', 120), 80, 320, 120)} min={80} max={320} suffix="px" onChange={(value) => onChange('textareaHeight', value)} />
                <RangeControl label="Corner Radius" value={clamp(getValue(settings, 'radius', 10), 0, 24, 10)} min={0} max={24} suffix="px" onChange={(value) => onChange('radius', value)} />
                <RangeControl label="Label Size" value={clamp(getValue(settings, 'labelSize', 13), 10, 20, 13)} min={10} max={20} suffix="px" onChange={(value) => onChange('labelSize', value)} />
                <RangeControl label="Input Text Size" value={clamp(getValue(settings, 'inputTextSize', 14), 11, 22, 14)} min={11} max={22} suffix="px" onChange={(value) => onChange('inputTextSize', value)} />
                <ColorControl label="Label" value={getValue(settings, 'labelColor', '#374151')} onChange={(value) => onChange('labelColor', value)} defaultColor="#374151" />
                <ColorControl label="Text" value={getValue(settings, 'textColor', '#111827')} onChange={(value) => onChange('textColor', value)} defaultColor="#111827" />
                <ColorControl label="Placeholder" value={getValue(settings, 'placeholderColor', '#9ca3af')} onChange={(value) => onChange('placeholderColor', value)} defaultColor="#9ca3af" />
                <ColorControl label="Background" value={getValue(settings, 'inputBg', '#ffffff')} onChange={(value) => onChange('inputBg', value)} defaultColor="#ffffff" />
                <ColorControl label="Border" value={getValue(settings, 'inputBorderColor', '#d1d5db')} onChange={(value) => onChange('inputBorderColor', value)} defaultColor="#d1d5db" />
                <ColorControl label="Focus" value={getValue(settings, 'focusColor', '#2563eb')} onChange={(value) => onChange('focusColor', value)} defaultColor="#2563eb" />
                <ColorControl label="Required Mark" value={getValue(settings, 'requiredColor', '#ef4444')} onChange={(value) => onChange('requiredColor', value)} defaultColor="#ef4444" />
            </GroupHeader>

            <GroupHeader id="contact_form_button" title="Submit Button" defaultOpen={false}>
                <SelectControl
                    label="Width"
                    value={buttonWidthMode}
                    onChange={(value) => onChange('buttonWidthMode', value)}
                    options={[
                        { value: 'full', label: 'Full Width' },
                        { value: 'fixed', label: 'Fixed Width' },
                    ]}
                />
                {buttonWidthMode === 'fixed' ? (
                    <>
                        <SelectControl
                            label="Alignment"
                            value={getValue(settings, 'buttonAlign', 'center')}
                            onChange={(value) => onChange('buttonAlign', value)}
                            options={[
                                { value: 'left', label: 'Left' },
                                { value: 'center', label: 'Center' },
                                { value: 'right', label: 'Right' },
                            ]}
                        />
                        <RangeControl label="Fixed Width" value={clamp(getValue(settings, 'buttonWidth', 220), 120, 500, 220)} min={120} max={500} step={10} suffix="px" onChange={(value) => onChange('buttonWidth', value)} />
                    </>
                ) : null}
                <RangeControl label="Height" value={clamp(getValue(settings, 'buttonHeight', 48), 36, 72, 48)} min={36} max={72} suffix="px" onChange={(value) => onChange('buttonHeight', value)} />
                <RangeControl label="Text Size" value={clamp(getValue(settings, 'buttonFontSize', 14), 11, 22, 14)} min={11} max={22} suffix="px" onChange={(value) => onChange('buttonFontSize', value)} />
                <RangeControl label="Corner Radius" value={clamp(getValue(settings, 'buttonRadius', 10), 0, 32, 10)} min={0} max={32} suffix="px" onChange={(value) => onChange('buttonRadius', value)} />
                <ColorControl label="Background" value={getValue(settings, 'buttonBg', '#2563eb')} onChange={(value) => onChange('buttonBg', value)} defaultColor="#2563eb" />
                <ColorControl label="Hover Background" value={getValue(settings, 'buttonHoverBg', '#1d4ed8')} onChange={(value) => onChange('buttonHoverBg', value)} defaultColor="#1d4ed8" />
                <ColorControl label="Text" value={getValue(settings, 'buttonTextColor', '#ffffff')} onChange={(value) => onChange('buttonTextColor', value)} defaultColor="#ffffff" />
                {hasPrivacyNote ? (
                    <>
                        <RangeControl label="Privacy Note Spacing" value={clamp(getValue(settings, 'privacyNoteGap', 10), 4, 24, 10)} min={4} max={24} suffix="px" onChange={(value) => onChange('privacyNoteGap', value)} />
                        <RangeControl label="Privacy Note Size" value={clamp(getValue(settings, 'privacyNoteSize', 12), 10, 18, 12)} min={10} max={18} suffix="px" onChange={(value) => onChange('privacyNoteSize', value)} />
                        <ColorControl label="Privacy Note" value={getValue(settings, 'privacyNoteColor', '#64748b')} onChange={(value) => onChange('privacyNoteColor', value)} defaultColor="#64748b" />
                    </>
                ) : null}
            </GroupHeader>
        </div>
    );
}
