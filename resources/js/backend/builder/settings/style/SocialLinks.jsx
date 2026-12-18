import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';

const getValue = (settings, key, fallback) => settings?.[key] ?? fallback;

export default function SocialLinksStyle({ settings = {}, onChange }) {
    const iconShape = getValue(settings, 'iconShape', 'round');

    return (
        <>
            <GroupHeader title="Social Links Layout">
                <SelectControl
                    label="Icon Shape"
                    value={iconShape}
                    onChange={(value) => onChange('iconShape', value)}
                    options={[
                        { value: 'round', label: 'Round' },
                        { value: 'square', label: 'Square' },
                        { value: 'custom', label: 'Custom Radius' },
                    ]}
                />

                {iconShape === 'custom' ? (
                    <RangeControl
                        label="Border Radius"
                        value={Number(getValue(settings, 'iconBorderRadius', 10))}
                        min={0}
                        max={999}
                        suffix="px"
                        onChange={(value) => onChange('iconBorderRadius', value)}
                    />
                ) : null}

                <RangeControl
                    label="Icon Size"
                    value={Number(getValue(settings, 'iconSize', 18))}
                    min={10}
                    max={64}
                    suffix="px"
                    onChange={(value) => onChange('iconSize', value)}
                />

                <RangeControl
                    label="Item Gap"
                    value={Number(getValue(settings, 'gap', 12))}
                    min={0}
                    max={80}
                    suffix="px"
                    onChange={(value) => onChange('gap', value)}
                />
            </GroupHeader>

            <GroupHeader title="Link Display">
                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getValue(settings, 'openInNewTab', true) !== false}
                        onChange={(event) => onChange('openInNewTab', event.target.checked)}
                    />
                    Open in new window
                </label>

                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getValue(settings, 'showLabel', true) !== false}
                        onChange={(event) => onChange('showLabel', event.target.checked)}
                    />
                    Show label
                </label>

                <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getValue(settings, 'showBorder', true) !== false}
                        onChange={(event) => onChange('showBorder', event.target.checked)}
                    />
                    Show border
                </label>
            </GroupHeader>
        </>
    );
}

function SelectControl({ label, value, onChange, options }) {
    return (
        <div className="mb-2 grid grid-cols-2 gap-2">
            <label className="text-xs text-gray-700">{label}</label>
            <select
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
        </div>
    );
}
