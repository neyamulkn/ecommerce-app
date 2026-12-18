import RangeControl from './RangeControl';

export const defaultTransition = {
    property: 'all',
    duration: 0,
    easing: 'ease',
    delay: 0,
};

export const normalizeTransition = (value = {}) => ({
    ...defaultTransition,
    ...(value && typeof value === 'object' ? value : {}),
});

const propertyOptions = [
    { value: 'all', label: 'All' },
    { value: 'opacity', label: 'Opacity' },
    { value: 'transform', label: 'Transform' },
    { value: 'box-shadow', label: 'Box Shadow' },
    { value: 'background', label: 'Background' },
    { value: 'border-color', label: 'Border Color' },
];

const easingOptions = [
    { value: 'ease', label: 'Ease' },
    { value: 'linear', label: 'Linear' },
    { value: 'ease-in', label: 'Ease In' },
    { value: 'ease-out', label: 'Ease Out' },
    { value: 'ease-in-out', label: 'Ease In Out' },
];

export default function TransitionControl({
    value = {},
    onChange,
    label = 'Transition',
}) {
    const transition = normalizeTransition(value);

    const reset = () => {
        onChange?.({ ...defaultTransition });
    };

    const update = (key, nextValue) => {
        onChange?.({
            ...transition,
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
                <label className="text-xs text-gray-600">Property</label>
                <select
                    value={transition.property}
                    onChange={(event) => update('property', event.target.value)}
                    className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                >
                    {propertyOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
            </div>

            <RangeControl
                label="Duration"
                value={Number(transition.duration)}
                min={0}
                max={3000}
                step={50}
                suffix="ms"
                onChange={(nextValue) => update('duration', nextValue)}
            />

            <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-gray-600">Easing</label>
                <select
                    value={transition.easing}
                    onChange={(event) => update('easing', event.target.value)}
                    className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                >
                    {easingOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
            </div>

            <RangeControl
                label="Delay"
                value={Number(transition.delay)}
                min={0}
                max={3000}
                step={50}
                suffix="ms"
                onChange={(nextValue) => update('delay', nextValue)}
            />
        </div>
    );
}
