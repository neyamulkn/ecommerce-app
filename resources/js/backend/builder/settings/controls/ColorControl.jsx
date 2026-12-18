import ColorPickerBox from './ColorPickerBox';

export default function ColorControl({
    label,
    value,
    onChange,
    defaultColor = null,
    resetValue,
    showReset,
    visible = true,
}) {
    if (!visible) return null;
    const hasDefaultColor = defaultColor !== null
        && defaultColor !== undefined
        && String(defaultColor).trim() !== '';
    const resolvedResetValue = resetValue !== undefined
        ? resetValue
        : hasDefaultColor
            ? defaultColor
            : 'unset';

    return (
        <div className="flex items-center justify-between gap-2">
            <label className="text-xs text-gray-700">{label}</label>
            <ColorPickerBox
                value={value}
                onChange={onChange}
                defaultColor={defaultColor}
                resetValue={resolvedResetValue}
                showReset={showReset ?? true}
            />
        </div>
    );
}
