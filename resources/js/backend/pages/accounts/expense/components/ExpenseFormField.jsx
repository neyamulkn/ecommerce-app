export default function ExpenseFormField({ label, required = false, error, children, className = "" }) {
    return (
        <label className={`block text-sm font-medium text-slate-700 dark:text-cGray200 ${className}`}>
            <span>{label}{required ? <span className="text-rose-500" aria-hidden="true"> *</span> : null}</span>
            <div className="mt-1">{children}</div>
            {error ? <p className="mt-1 text-xs text-rose-600">{error}</p> : null}
        </label>
    );
}
