const inputClass = "mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50";

// Provider labels and credential fields live here; supported endpoints stay in the API service.
const providers = [
    { value: "open", label: "ExchangeRate-API — No API key", help: "Ready to use. No account or API key required.", credential: null },
    { value: "keyed", label: "ExchangeRate-API — Use API key", help: "Use your own free or paid ExchangeRate-API account.", credential: "API Key" },
    { value: "open_exchange_rates", label: "Open Exchange Rates", help: "Enter the App ID from your Open Exchange Rates account.", credential: "App ID" },
    { value: "currencyapi", label: "CurrencyAPI", help: "Enter the API key from your CurrencyAPI account.", credential: "API Key" },
];

export default function CurrencyRateProviderFields({ form, settings, errors = {}, disabled = false, canManage, onChange }) {
    const provider = providers.find((option) => option.value === form.provider);
    const hasSavedKey = settings.api_key_configured && form.provider === settings.provider;

    return (
        <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium text-slate-700">Provider
                <select className={inputClass} value={form.provider} disabled={disabled} onChange={(event) => onChange({ provider: event.target.value, api_key: "", clear_api_key: false })}>
                    {providers.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
                <span className="mt-1.5 block text-xs font-normal text-slate-500">{provider?.help}</span>
            </label>
            {provider?.credential ? (
                <label className="text-sm font-medium text-slate-700">{provider.credential}
                    <input type="password" autoComplete="new-password" className={inputClass} value={form.api_key} disabled={disabled} placeholder={hasSavedKey ? "Saved key — leave blank to keep" : `Enter your ${provider.credential}`} onChange={(event) => onChange({ api_key: event.target.value, clear_api_key: false })} />
                    {errors.api_key ? <span className="mt-1 block text-xs text-rose-600">{errors.api_key}</span> : <span className="mt-1.5 block text-xs font-normal text-slate-500">Encrypted when saved. Enter a new key to replace it.</span>}
                </label>
            ) : settings.api_key_configured && canManage ? (
                <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={form.clear_api_key} disabled={disabled} onChange={(event) => onChange({ clear_api_key: event.target.checked })} />Remove saved API key</label>
            ) : null}
        </div>
    );
}
