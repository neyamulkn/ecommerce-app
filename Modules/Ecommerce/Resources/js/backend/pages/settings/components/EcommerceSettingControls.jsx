import { getDefaultCurrencyCode } from "@backend/utils/currencyFormat";

export function SettingCard({ icon: Icon, title, description, children }) {
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
                    <Icon size={20} />
                </span>
                <div>
                    <h3 className="font-semibold text-slate-950">{title}</h3>
                    <p className="mt-1 text-sm text-slate-500">{description}</p>
                </div>
            </div>
            <div className="mt-5 space-y-3">{children}</div>
        </section>
    );
}

export function Toggle({ checked, onChange, title, note, disabled }) {
    return (
        <label
            className={`flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 ${
                disabled ? "cursor-not-allowed bg-slate-50 opacity-60" : "cursor-pointer"
            }`}
        >
            <span>
                <strong className="block text-sm text-slate-900">{title}</strong>
                <span className="mt-1 block text-xs leading-5 text-slate-500">{note}</span>
            </span>
            <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(event) => onChange(event.target.checked)}
                className="mt-1 size-5 rounded text-blue-600"
            />
        </label>
    );
}

export function NumberField({ label, suffix, value, min, max, step, disabled, onChange }) {
    return (
        <label className={disabled ? "block opacity-60" : "block"}>
            <span className="text-sm font-medium text-slate-700">{label}</span>
            <div className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 focus-within:border-blue-500">
                <input
                    type="number"
                    min={min}
                    max={max}
                    step={step}
                    disabled={disabled}
                    value={value}
                    onChange={(event) => onChange(Number(event.target.value))}
                    className="min-w-0 flex-1 px-4 py-3 outline-none disabled:bg-slate-50"
                />
                <span className="grid place-items-center bg-slate-50 px-4 text-sm text-slate-500">
                    {suffix}
                </span>
            </div>
        </label>
    );
}

export function OptionalAmountField({ label, note, value, disabled, onChange, placeholder = "No amount limit" }) {
    return (
        <label className={disabled ? "block opacity-60" : "block"}>
            <span className="text-sm font-medium text-slate-700">{label}</span>
            <div className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 focus-within:border-blue-500">
                <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={disabled}
                    value={value ?? ""}
                    placeholder={placeholder}
                    onChange={(event) =>
                        onChange(event.target.value === "" ? null : Number(event.target.value))
                    }
                    className="min-w-0 flex-1 px-4 py-3 outline-none disabled:bg-slate-50"
                />
                <span className="grid place-items-center bg-slate-50 px-4 text-sm text-slate-500">
                    {getDefaultCurrencyCode()}
                </span>
            </div>
            <span className="mt-1 block text-xs leading-5 text-slate-500">{note}</span>
        </label>
    );
}
