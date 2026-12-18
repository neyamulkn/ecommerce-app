import GroupHeader from '../controls/GroupHeader';
import { hasContent } from '../utils/contentVisibility';

const getValue = (settings, key, fallback) => settings?.[key] ?? fallback;

export default function ImageCarouselStyle({ settings = {}, content = {}, onChange }) {
    return (
        <>
            <GroupHeader visible={hasContent(content.images)} title="Carousel Behavior">
                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getValue(settings, 'autoplay', true) !== false}
                        onChange={(event) => onChange('autoplay', event.target.checked)}
                    />
                    Autoplay
                </label>

                <NumberControl
                    label="Interval (ms)"
                    value={Number(getValue(settings, 'interval', 3000))}
                    min={1000}
                    max={20000}
                    onChange={(value) => onChange('interval', value)}
                />

                <NumberControl
                    label="Transition (ms)"
                    value={Number(getValue(settings, 'transitionDuration', 450))}
                    min={100}
                    max={3000}
                    onChange={(value) => onChange('transitionDuration', value)}
                />

                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getValue(settings, 'loop', true) !== false}
                        onChange={(event) => onChange('loop', event.target.checked)}
                    />
                    Infinite Loop
                </label>

                <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={Boolean(getValue(settings, 'pauseOnHover', false))}
                        onChange={(event) => onChange('pauseOnHover', event.target.checked)}
                    />
                    Pause On Hover
                </label>
            </GroupHeader>

            <GroupHeader visible={hasContent(content.images)} title="Carousel Layout">
                <NumberControl
                    label="Height (px)"
                    value={Number(getValue(settings, 'height', 420))}
                    min={120}
                    max={1000}
                    onChange={(value) => onChange('height', value)}
                />

                <SelectControl
                    label="Image Fit"
                    value={getValue(settings, 'objectFit', 'cover')}
                    onChange={(value) => onChange('objectFit', value)}
                    options={[
                        { value: 'cover', label: 'Cover' },
                        { value: 'contain', label: 'Contain' },
                        { value: 'fill', label: 'Fill' },
                    ]}
                />

                <NumberControl
                    label="Corner Radius (px)"
                    value={Number(getValue(settings, 'radius', 10))}
                    min={0}
                    max={60}
                    onChange={(value) => onChange('radius', value)}
                />
            </GroupHeader>

            <GroupHeader visible={hasContent(content.images)} title="Carousel Controls">
                <label className="mb-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getValue(settings, 'showArrows', true) !== false}
                        onChange={(event) => onChange('showArrows', event.target.checked)}
                    />
                    Show Arrows
                </label>

                <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="checkbox"
                        checked={getValue(settings, 'showDots', true) !== false}
                        onChange={(event) => onChange('showDots', event.target.checked)}
                    />
                    Show Dots
                </label>
            </GroupHeader>
        </>
    );
}

function NumberControl({ label, value, min, max, onChange }) {
    return (
        <div className="mb-2 grid grid-cols-2 gap-2">
            <label className="text-xs text-gray-700">{label}</label>
            <input
                type="number"
                min={min}
                max={max}
                value={Number.isFinite(value) ? value : min}
                onChange={(event) => onChange(Number(event.target.value || min))}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
            />
        </div>
    );
}

function SelectControl({ label, value, onChange, options }) {
    return (
        <div className="mb-2 grid grid-cols-2 gap-2">
            <label className="text-xs text-gray-700">{label}</label>
            <select
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
        </div>
    );
}
