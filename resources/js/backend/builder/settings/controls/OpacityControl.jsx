import RangeControl from './RangeControl';

export const defaultOpacity = 100;

export const normalizeOpacity = (value = defaultOpacity) => {
    const opacity = Number(value);

    if (!Number.isFinite(opacity)) return defaultOpacity;

    return Math.min(100, Math.max(0, opacity));
};

export default function OpacityControl({
    value = defaultOpacity,
    onChange,
    label = 'Opacity',
}) {
    return (
        <RangeControl
            label={label}
            value={normalizeOpacity(value)}
            min={0}
            max={100}
            suffix="%"
            onChange={(nextValue) => onChange?.(nextValue)}
        />
    );
}
