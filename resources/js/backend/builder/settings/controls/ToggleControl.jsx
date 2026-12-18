export default function ToggleControl({ label, checked, onChange, disabled = false, visible = true }) {
    if (!visible) return null;
    return (
        <button
            type="button"
            role="switch"
            aria-checked={Boolean(checked)}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className="mb-2 flex w-full items-center justify-between gap-3 rounded-lg py-1.5 text-left disabled:cursor-not-allowed disabled:opacity-50"
        >
            <span className="text-sm font-medium text-gray-700">{label}</span>
            <span
                aria-hidden="true"
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-blue-600' : 'bg-gray-300'}`}
            >
                <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`}
                />
            </span>
        </button>
    );
}
