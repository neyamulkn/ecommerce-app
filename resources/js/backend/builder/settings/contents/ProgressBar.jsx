const clamp = (value, min, max, fallback) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
};

export default function ProgressBar({ section, handleContentChange }) {
    const content = section?.content || {};

    return (
        <div className="space-y-3">
            <div>
                <label className="mb-1 block text-xs text-gray-600">Label</label>
                <input
                    type="text"
                    value={content?.label || 'Progress'}
                    onChange={(e) => handleContentChange('label', e.target.value)}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                />
            </div>

            <div className="grid grid-cols-2 gap-2">
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Min</label>
                    <input
                        type="number"
                        value={Number(content?.min ?? 0)}
                        onChange={(e) => handleContentChange('min', Number(e.target.value || 0))}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    />
                </div>
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Max</label>
                    <input
                        type="number"
                        value={Number(content?.max ?? 100)}
                        onChange={(e) => handleContentChange('max', Number(e.target.value || 100))}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-gray-700">Value</label>
                <span className="text-xs text-gray-500 text-right">{Number(content?.value ?? 65)}</span>
                <input
                    type="range"
                    min={Number(content?.min ?? 0)}
                    max={Number(content?.max ?? 100)}
                    step={1}
                    value={clamp(content?.value, Number(content?.min ?? 0), Number(content?.max ?? 100), 65)}
                    onChange={(e) => handleContentChange('value', Number(e.target.value || 0))}
                    className="col-span-2 w-full"
                />
            </div>

            <div>
                <label className="mb-1 block text-xs text-gray-600">Value Suffix</label>
                <input
                    type="text"
                    value={content?.suffix || '%'}
                    onChange={(e) => handleContentChange('suffix', e.target.value)}
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                />
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                    type="checkbox"
                    checked={content?.showLabel !== false}
                    onChange={(e) => handleContentChange('showLabel', e.target.checked)}
                />
                Show Label
            </label>

            <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                    type="checkbox"
                    checked={content?.showValue !== false}
                    onChange={(e) => handleContentChange('showValue', e.target.checked)}
                />
                Show Value
            </label>

        </div>
    );
}
