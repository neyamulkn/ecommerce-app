import AlignmentControl from '../controls/AlignmentControl';
import ColorPickerBox from '../controls/ColorPickerBox';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';
import ToggleControl from '../controls/ToggleControl';

const getValue = (settings, key, fallback) => settings?.menu?.[key] ?? settings?.[key] ?? fallback;

export default function MenuStyle({ settings = {}, onChange }) {
    const menu = settings?.menu || {};
    const updateMenu = (key, value) => {
        onChange('menu', {
            ...menu,
            [key]: value,
        });
    };

    return (
        <>
            <GroupHeader title="Menu Layout">
                <SelectControl
                    label="Orientation"
                    value={getValue(settings, 'orientation', 'horizontal')}
                    onChange={(value) => updateMenu('orientation', value)}
                    options={[
                        { value: 'horizontal', label: 'Horizontal' },
                        { value: 'vertical', label: 'Vertical' },
                    ]}
                />

                <ToggleControl
                    label="Collapse on mobile"
                    checked={getValue(settings, 'collapseOnMobile', true) !== false}
                    onChange={(value) => updateMenu('collapseOnMobile', value)}
                    title="Shows a compact menu button on mobile devices."
                />

                <AlignmentControl
                    label="Menu Alignment"
                    values={settings?.menuAlignment || settings?.alignment || {}}
                    defaultValue="left"
                    onChange={(value) => onChange('menuAlignment', value)}
                />

                <RangeControl
                    label="Item Gap"
                    value={Number(getValue(settings, 'itemGap', 12))}
                    min={0}
                    max={64}
                    suffix="px"
                    onChange={(value) => updateMenu('itemGap', value)}
                />

                <RangeControl
                    label="Item Padding X"
                    value={Number(getValue(settings, 'paddingX', 10))}
                    min={0}
                    max={40}
                    suffix="px"
                    onChange={(value) => updateMenu('paddingX', value)}
                />

                <RangeControl
                    label="Item Padding Y"
                    value={Number(getValue(settings, 'paddingY', 6))}
                    min={0}
                    max={24}
                    suffix="px"
                    onChange={(value) => updateMenu('paddingY', value)}
                />

                <RangeControl
                    label="Item Radius"
                    value={Number(getValue(settings, 'borderRadius', 6))}
                    min={0}
                    max={32}
                    suffix="px"
                    onChange={(value) => updateMenu('borderRadius', value)}
                />
            </GroupHeader>

            <GroupHeader title="Menu Text">
                <RangeControl
                    label="Font Size"
                    value={Number(getValue(settings, 'fontSize', 15))}
                    min={10}
                    max={32}
                    suffix="px"
                    onChange={(value) => updateMenu('fontSize', value)}
                />

                <SelectControl
                    label="Font Weight"
                    value={getValue(settings, 'fontWeight', '500')}
                    onChange={(value) => updateMenu('fontWeight', value)}
                    options={[
                        { value: '400', label: 'Regular' },
                        { value: '500', label: 'Medium' },
                        { value: '600', label: 'Semi Bold' },
                        { value: '700', label: 'Bold' },
                    ]}
                />
            </GroupHeader>

            <GroupHeader title="Menu Colors">
                <div className="space-y-3">
                    <ColorRow
                        label="Text Color"
                        value={getValue(settings, 'color', '#1f2937')}
                        defaultColor="#1f2937"
                        onChange={(value) => updateMenu('color', value || '#1f2937')}
                    />
                    <ColorRow
                        label="Hover Text"
                        value={getValue(settings, 'hoverColor', '#2563eb')}
                        defaultColor="#2563eb"
                        onChange={(value) => updateMenu('hoverColor', value || '#2563eb')}
                    />
                    <ColorRow
                        label="Item BG"
                        value={getValue(settings, 'itemBgColor', 'transparent')}
                        defaultColor="transparent"
                        onChange={(value) => updateMenu('itemBgColor', value || 'transparent')}
                    />
                    <ColorRow
                        label="Hover BG"
                        value={getValue(settings, 'hoverBgColor', '#f3f4f6')}
                        defaultColor="#f3f4f6"
                        onChange={(value) => updateMenu('hoverBgColor', value || '#f3f4f6')}
                    />
                    <ColorRow
                        label="Active Text"
                        value={getValue(settings, 'activeColor', '#1d4ed8')}
                        defaultColor="#1d4ed8"
                        onChange={(value) => updateMenu('activeColor', value || '#1d4ed8')}
                    />
                    <ColorRow
                        label="Dropdown BG"
                        value={getValue(settings, 'dropdownBgColor', '#ffffff')}
                        defaultColor="#ffffff"
                        onChange={(value) => updateMenu('dropdownBgColor', value || '#ffffff')}
                    />
                    <ColorRow
                        label="Dropdown Border"
                        value={getValue(settings, 'dropdownBorderColor', '#e5e7eb')}
                        defaultColor="#e5e7eb"
                        onChange={(value) => updateMenu('dropdownBorderColor', value || '#e5e7eb')}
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
