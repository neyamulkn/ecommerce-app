import ColorPickerBox from '../controls/ColorPickerBox';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import SelectControl from '../controls/SelectControl';

export default function LanguageSwitcherStyle({ settings = {}, onChange }) {
    const style = settings?.languageSwitcher || {};
    const update = (key, value) => onChange('languageSwitcher', { ...style, [key]: value });

    return (
        <>
            <GroupHeader title="Language Button">
                <RangeControl label="Text Size" value={Number(style.fontSize ?? 14)} min={10} max={24} suffix="px" onChange={(value) => update('fontSize', value)} />
                <SelectControl
                    label="Text Weight"
                    value={style.fontWeight || '600'}
                    onChange={(value) => update('fontWeight', value)}
                    options={[
                        { value: '400', label: 'Regular' },
                        { value: '500', label: 'Medium' },
                        { value: '600', label: 'Semi Bold' },
                        { value: '700', label: 'Bold' },
                    ]}
                />
                <RangeControl label="Horizontal Padding" value={Number(style.paddingX ?? 10)} min={0} max={32} suffix="px" onChange={(value) => update('paddingX', value)} />
                <RangeControl label="Vertical Padding" value={Number(style.paddingY ?? 8)} min={0} max={24} suffix="px" onChange={(value) => update('paddingY', value)} />
                <RangeControl label="Corner Radius" value={Number(style.borderRadius ?? 999)} min={0} max={999} suffix="px" onChange={(value) => update('borderRadius', value)} />
            </GroupHeader>

            <GroupHeader title="Language Colors">
                <div className="space-y-3">
                    <ColorRow label="Text" value={style.textColor || '#0a1e45'} fallback="#0a1e45" onChange={(value) => update('textColor', value || '#0a1e45')} />
                    <ColorRow label="Hover Text" value={style.hoverColor || '#007bff'} fallback="#007bff" onChange={(value) => update('hoverColor', value || '#007bff')} />
                    <ColorRow label="Background" value={style.backgroundColor || 'transparent'} fallback="transparent" onChange={(value) => update('backgroundColor', value || 'transparent')} />
                    <ColorRow label="Border" value={style.borderColor || 'transparent'} fallback="transparent" onChange={(value) => update('borderColor', value || 'transparent')} />
                </div>
            </GroupHeader>
        </>
    );
}

function ColorRow({ label, value, fallback, onChange }) {
    return (
        <div className="flex items-center justify-between rounded border border-gray-200 px-2 py-1.5">
            <span className="text-xs text-gray-700">{label}</span>
            <ColorPickerBox
                value={value}
                onChange={onChange}
                defaultColor={fallback}
                resetValue={String(label).toLowerCase().includes('background')
                    ? 'unset'
                    : /(text|title|label|icon|description|number)/.test(String(label).toLowerCase())
                        ? '#000000'
                        : fallback}
            />
        </div>
    );
}
