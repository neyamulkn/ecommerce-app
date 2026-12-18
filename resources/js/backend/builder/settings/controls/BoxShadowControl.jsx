import ColorPickerBox from './ColorPickerBox';
import RangeControl from './RangeControl';

export const defaultBoxShadow = {
    position: 'outside',
    x: 0,
    y: 0,
    blur: 0,
    spread: 0,
    color: '#00000026',
};

export const normalizeBoxShadow = (value = {}) => ({
    ...defaultBoxShadow,
    ...(value && typeof value === 'object' ? value : {}),
});

export default function BoxShadowControl({
    value = {},
    onChange,
    label = 'Box Shadow',
}) {
    const boxShadow = normalizeBoxShadow(value);

    const reset = () => {
        onChange?.({ ...defaultBoxShadow });
    };

    const update = (key, nextValue) => {
        onChange?.({
            ...boxShadow,
            [key]: nextValue,
        });
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <label className="text-xs text-gray-600">{label}</label>
                <button
                    type="button"
                    onClick={reset}
                    className="rounded bg-gray-200 px-2 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-300"
                >
                    Reset
                </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-gray-600">Position</label>
                <select
                    value={boxShadow.position}
                    onChange={(event) => update('position', event.target.value)}
                    className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                >
                    <option value="outside">Outside</option>
                    <option value="inside">Inside</option>
                </select>
            </div>

            <RangeControl
                label="Horizontal"
                value={Number(boxShadow.x)}
                min={-80}
                max={80}
                suffix="px"
                onChange={(nextValue) => update('x', nextValue)}
            />
            <RangeControl
                label="Vertical"
                value={Number(boxShadow.y)}
                min={-80}
                max={80}
                suffix="px"
                onChange={(nextValue) => update('y', nextValue)}
            />
            <RangeControl
                label="Blur"
                value={Number(boxShadow.blur)}
                min={0}
                max={120}
                suffix="px"
                onChange={(nextValue) => update('blur', nextValue)}
            />
            <RangeControl
                label="Spread"
                value={Number(boxShadow.spread)}
                min={-40}
                max={80}
                suffix="px"
                onChange={(nextValue) => update('spread', nextValue)}
            />

            <div className="flex items-center justify-between">
                <label className="text-xs text-gray-600">Shadow Color</label>
                <ColorPickerBox
                    value={boxShadow.color}
                    onChange={(nextValue) => update('color', nextValue || defaultBoxShadow.color)}
                    defaultColor={defaultBoxShadow.color}
                />
            </div>
        </div>
    );
}
