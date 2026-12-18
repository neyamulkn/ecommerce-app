export default function FormField({ label, error, required = false, children }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">
                {label}
                {required ? <span className="text-rose-500"> *</span> : null}
            </span>
            {children}
            {error ? (
                <span className="mt-1.5 block text-xs font-medium text-rose-600">
                    {Array.isArray(error) ? error[0] : error}
                </span>
            ) : null}
        </label>
    );
}

export const inputClass =
    "h-11 w-full rounded-md border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";
