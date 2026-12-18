export function Table({ headers, children }) {
    return (
        <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
                <tr>
                    {headers.map((header, index) => (
                        <th key={header} className={`px-4 py-3 ${index === headers.length - 1 ? "text-right" : ""}`}>
                            {header}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>{children}</tbody>
        </table>
    );
}

export function Cell({ className = "", children }) {
    return <td className={`px-4 py-3 align-top ${className}`}>{children}</td>;
}

export function Field({
    label,
    value,
    onChange,
    type = "text",
    required = false,
    placeholder,
    list,
}) {
    return (
        <label className="text-sm font-medium text-slate-700">
            {label}
            {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
            <input
                type={type}
                value={value ?? ""}
                placeholder={placeholder}
                list={list}
                onChange={(event) => onChange(event.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-200 px-3"
            />
        </label>
    );
}

export function ModalActions({ saving, onClose, onSave, label }) {
    return (
        <div className="flex gap-2">
            <button
                type="button"
                title="Cancel"
                className="rounded-lg border px-4 py-2"
                onClick={onClose}
            >
                Cancel
            </button>
            <button
                type="button"
                title={label}
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-60"
                onClick={onSave}
            >
                {saving ? "Saving..." : label}
            </button>
        </div>
    );
}

const statusStyles = {
    processed: "bg-emerald-50 text-emerald-700",
    duplicate: "bg-amber-50 text-amber-700",
    failed: "bg-rose-50 text-rose-700",
    pending: "bg-slate-100 text-slate-600",
    active: "bg-emerald-50 text-emerald-700",
    paused: "bg-slate-100 text-slate-600",
};

export function StatusPill({ status }) {
    return (
        <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyles[status] || statusStyles.pending}`}
        >
            {titleCase(status)}
        </span>
    );
}

export function titleCase(value = "") {
    return String(value)
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function firstError(error, fallback) {
    return (
        Object.values(error.response?.data?.errors || {}).flat()[0] ||
        error.response?.data?.message ||
        fallback
    );
}
