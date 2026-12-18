import RangeControl from './RangeControl';

export const defaultTransform = {
    translateX: 0,
    translateY: 0,
    scale: 100,
    rotate: 0,
};

export const normalizeTransform = (value = {}) => ({
    ...defaultTransform,
    ...(value && typeof value === 'object' ? value : {}),
});

export default function TransformControl({
    value = {},
    onChange,
    label = 'Transform',
}) {
    const transform = normalizeTransform(value);

    const reset = () => {
        onChange?.({ ...defaultTransform });
    };

    const update = (key, nextValue) => {
        onChange?.({
            ...transform,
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

            <RangeControl
                label="Move X"
                value={Number(transform.translateX)}
                min={-300}
                max={300}
                suffix="px"
                onChange={(nextValue) => update('translateX', nextValue)}
            />
            <RangeControl
                label="Move Y"
                value={Number(transform.translateY)}
                min={-300}
                max={300}
                suffix="px"
                onChange={(nextValue) => update('translateY', nextValue)}
            />
            <RangeControl
                label="Scale"
                value={Number(transform.scale)}
                min={10}
                max={200}
                suffix="%"
                onChange={(nextValue) => update('scale', nextValue)}
            />
            <RangeControl
                label="Rotate"
                value={Number(transform.rotate)}
                min={-180}
                max={180}
                suffix="deg"
                onChange={(nextValue) => update('rotate', nextValue)}
            />
        </div>
    );
}
