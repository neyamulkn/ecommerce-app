export default function RangeControl({
    label,
    value,
    min,
    max,
    step = 1,
    suffix = '',
    unitOptions = [],
    onUnitChange,
    onChange,
    visible = true,
}) {
    if (!visible) return null;
    const numericValue = Number.isFinite(Number(value)) ? Number(value) : min;
    const showZeroMarker = min < 0 && max > 0;
    const zeroPosition = showZeroMarker ? ((0 - min) / (max - min)) * 100 : 0;

    const handleChange = (nextValue) => {
        const numberValue = Number(nextValue);

        if (!Number.isFinite(numberValue)) return;

        onChange(Math.min(max, Math.max(min, numberValue)));
    };

    return (
        <div className="mb-4">
            <div className="mb-2 flex items-center justify-between gap-3">
                <div className="text-xs font-medium text-gray-700">{label}</div>

                <div className="flex h-8 min-w-20 items-center overflow-hidden rounded-md border border-gray-200 bg-white focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
                    <input
                        type="number"
                        min={min}
                        max={max}
                        step={step}
                        value={numericValue}
                        onChange={(event) => handleChange(event.target.value)}
                        className="h-full w-14 border-0 bg-transparent px-2 text-right text-xs text-gray-700 outline-none"
                    />

                    {unitOptions.length ? (
                        <select
                            aria-label={`${typeof label === 'string' ? label : 'Value'} unit`}
                            value={suffix}
                            onChange={(event) => onUnitChange?.(event.target.value)}
                            className="h-full cursor-pointer border-l border-gray-200 bg-transparent px-1 text-xs text-gray-500 outline-none"
                        >
                            {unitOptions.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                        </select>
                    ) : suffix ? (
                        <span className="border-l border-gray-200 px-2 text-xs text-gray-500">
                            {suffix}
                        </span>
                    ) : null}
                </div>
            </div>

            <div className="relative flex h-8 items-center">
                {showZeroMarker ? (
                    <span
                        className="pointer-events-none absolute top-1/2 z-10 h-7 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gray-300"
                        style={{ left: `${zeroPosition}%` }}
                    />
                ) : null}
                <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={numericValue}
                    onChange={(event) => handleChange(event.target.value)}
                    className="relative z-20 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-gray-200 accent-blue-600"
                />
            </div>
        </div>
    );
}
