import AlignmentControl from '../controls/AlignmentControl';
import ColorPickerBox from '../controls/ColorPickerBox';
import GroupHeader from '../controls/GroupHeader';
import RangeControl from '../controls/RangeControl';
import ToggleControl from '../controls/ToggleControl';
import { hasContent, hasMedia } from '../utils/contentVisibility';

export default function ButtonStyle({
    settings,
    content = {},
    onChange,
}) {
    const button = settings?.button || {};
    const hasText = hasContent(content.text);
    const hasVisual = content.media ? hasMedia(content.media) : hasContent(content.iconName);
    const buttonStyle = button.buttonStyle ?? 'filled';
    const buttonColor = button.buttonColor ?? '#2563eb';
    const textColor = button.textColor ?? '#ffffff';
    const hoverBgColor = button.hoverBgColor ?? '';
    const hoverTextColor = button.hoverTextColor ?? '';

    const update = (key, value) => {
        onChange('button', {
            ...button,
            [key]: value,
        });
    };
    const updateLayout = (key, value) => {
        update(key, value);
        onChange('sectionSize', null);
    };
    if (!hasText && !hasVisual) return <p className="text-xs text-gray-500">Add button text, an icon or an image to configure its appearance.</p>;

    return (
        <>
            <GroupHeader title="Button Layout">
                <ToggleControl label="Automatic width" checked={Boolean(button.autoWidth)} onChange={(value) => update('autoWidth', value)} />
                {[
                    ['fontSize', 'Text size', 15, 10, 40],
                    ['iconSize', 'Icon / image size', 16, 8, 80], ['radius', 'Corner radius', 6, 0, 100],
                    ['paddingX', 'Horizontal padding', 18, 0, 60], ['paddingY', 'Vertical padding', 6, 0, 40],
                ].filter(([key]) => (key !== 'iconSize' || hasVisual) && (key !== 'fontSize' || hasText)).map(([key, label, fallback, min, max]) => <RangeControl key={key} label={label} value={button[key] ?? fallback} min={min} max={max} suffix="px" onChange={(value) => update(key, value)} />)}
                <div className="space-y-3">
                    <AlignmentControl
                        label="Button Alignment"
                        values={settings?.alignment || {}}
                        onChange={(value) => onChange('alignment', value)}
                    />

                    <div className="flex items-center justify-between gap-3">
                        <label className="text-xs text-gray-600">Full Width</label>
                        <input
                            type="checkbox"
                            checked={Boolean(button.fullWidth ?? false)}
                            onChange={(event) => updateLayout('fullWidth', event.target.checked)}
                            className="h-4 w-4"
                        />
                    </div>

                    {!button.fullWidth && !button.autoWidth && (
                        <div>
                            <div className="mb-1 flex items-center justify-between">
                                <label className="text-xs text-gray-600">Button Width</label>
                                <span className="text-[11px] text-gray-400">{Number(button.buttonWidth ?? 220)}px</span>
                            </div>
                            <input
                                type="range"
                                min={80}
                                max={600}
                                step={1}
                                value={Number(button.buttonWidth ?? 220)}
                                onChange={(event) => updateLayout('buttonWidth', Number(event.target.value))}
                                className="w-full"
                            />
                        </div>
                    )}
                </div>
            </GroupHeader>

            <GroupHeader title="Button Style">
                <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                        <label className="text-xs text-gray-600">Button Type</label>
                        <select
                            value={buttonStyle}
                            onChange={(event) => update('buttonStyle', event.target.value)}
                            className="w-32 rounded border border-gray-300 px-3 py-2 text-sm text-gray-600"
                        >
                            <option value="filled">Filled</option>
                            <option value="outline">Outline</option>
                            <option value="text">Text</option>
                        </select>
                    </div>

                    <div className="flex items-center justify-between">
                        <label className="text-xs text-gray-600">Button Color</label>
                        <ColorPickerBox
                            value={buttonColor}
                            onChange={(value) => update('buttonColor', value)}
                            defaultColor="#2563eb"
                            resetValue="unset"
                        />
                    </div>

                    <div className="flex items-center justify-between">
                        <label className="text-xs text-gray-600">Text Color</label>
                        <ColorPickerBox
                            value={textColor}
                            onChange={(value) => update('textColor', value)}
                            defaultColor="#ffffff"
                            resetValue="#000000"
                        />
                    </div>

                    <div className="flex items-center justify-between">
                        <label className="text-xs text-gray-600">Hover Button Color</label>
                        <ColorPickerBox
                            value={hoverBgColor}
                            onChange={(value) => update('hoverBgColor', value)}
                            defaultColor={buttonColor}
                            resetValue="unset"
                        />
                    </div>

                    <div className="flex items-center justify-between">
                        <label className="text-xs text-gray-600">Hover Text Color</label>
                        <ColorPickerBox
                            value={hoverTextColor}
                            onChange={(value) => update('hoverTextColor', value)}
                            defaultColor={textColor}
                            resetValue="#000000"
                        />
                    </div>
                </div>
            </GroupHeader>
        </>
    );
}
