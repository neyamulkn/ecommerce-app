export default function SelectControl({ label, value, options, onChange, visible = true }) {
    if (!visible) return null;
    return (
        <div className="mb-3 grid grid-cols-2 gap-2">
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
