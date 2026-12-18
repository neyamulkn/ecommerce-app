import DeviceLabel from './DeviceLabel';
import { getUnitMax, parseSizeValue } from '../utils/responsiveValues';

export default function SizeUnitControl({
    label,
    value,
    onChange,
    units = ['px', '%', 'auto'],
    showDevice = true,
    className = '',
}) {
    const parsed = parseSizeValue(value);
    const max = getUnitMax(parsed.unit);
    const safeValue = Number.isFinite(parsed.value) ? parsed.value : 100;
    const isAuto = parsed.unit === 'auto';
    const step = parsed.unit === 'px' ? 1 : 0.1;

    const updateValue = (nextValue, unit = parsed.unit) => {
        if (unit === 'auto') {
            onChange('auto');
            return;
        }
        onChange(`${nextValue}${unit}`);
    };

    return (
        <div className={className}>
            {showDevice ? (
                <DeviceLabel className="mb-1">{label}</DeviceLabel>
            ) : (
                <label className="mb-1 block text-xs text-gray-500">{label}</label>
            )}

            {!isAuto && (
                <input
                    type="range"
                    min={0}
                    max={max}
                    step={step}
                    value={Math.max(0, Math.min(safeValue, max))}
                    onChange={(event) => updateValue(event.target.value)}
                    className="w-full"
                />
            )}

            <div className="flex gap-2">
                {!isAuto && (
                    <input
                        type="number"
                        min={0}
                        max={max}
                        step={step}
                        value={safeValue}
                        onChange={(event) => updateValue(event.target.value)}
                        className="w-full rounded border px-2 py-1 text-xs text-gray-600"
                    />
                )}

                <select
                    value={parsed.unit}
                    onChange={(event) => updateValue(safeValue, event.target.value)}
                    className="w-20 rounded border px-2 py-1 text-xs text-gray-600"
                >
                    {units.map((unit) => (
                        <option key={unit} value={unit}>{unit}</option>
                    ))}
                </select>
            </div>
        </div>
    );
}
