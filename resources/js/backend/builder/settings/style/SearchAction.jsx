import ColorPickerBox from '../controls/ColorPickerBox';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';

export default function SearchAction({ settings = {}, onChange }) {
    const style = settings.searchAction || {};
    const update = (key, value) => onChange('searchAction', { ...style, [key]: value });
    const color = (label, key, fallback) => (
        <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-600">{label}</span>
            <ColorPickerBox
                value={style[key] ?? fallback}
                defaultColor={fallback}
                resetValue={String(label).toLowerCase().includes('background')
                    ? 'unset'
                    : /(text|title|label|icon|description|number)/.test(String(label).toLowerCase())
                        ? '#000000'
                        : fallback}
                onChange={(value) => update(key, value)}
            />
        </div>
    );

    return (
        <>
            <GroupHeader title="Search Layout">
                <div className="space-y-3">
                    <RangeControl label="Maximum Width" value={Number(style.maxWidth ?? 620)} min={280} max={1200} step={10} suffix="px" onChange={(value) => update('maxWidth', value)} />
                    <RangeControl label="Height" value={Number(style.height ?? 60)} min={44} max={80} step={1} suffix="px" onChange={(value) => update('height', value)} />
                    <RangeControl label="Corner Radius" value={Number(style.radius ?? 16)} min={0} max={40} step={1} suffix="px" onChange={(value) => update('radius', value)} />
                </div>
            </GroupHeader>
            <GroupHeader title="Search Colors">
                <div className="space-y-3">
                    {color('Input Background', 'inputBackground', '#ffffff')}
                    {color('Input Text', 'textColor', '#0f172a')}
                    {color('Input Border', 'borderColor', '#dbe3ee')}
                    {color('Input Icon', 'iconColor', '#64748b')}
                    {color('Focus', 'focusColor', '#2563eb')}
                    {color('Button Background', 'buttonBackground', '#2563eb')}
                    {color('Button Text', 'buttonTextColor', '#ffffff')}
                </div>
            </GroupHeader>
        </>
    );
}
