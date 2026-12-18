import { RefreshCw, Settings2 } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";
import { currencyService } from "@backend/services/currencyService";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import CurrencyRateProviderFields from "./CurrencyRateProviderFields";

export default function CurrencyRateApiSettings({ settings, loadError, onSettingsChange, canManage, onSynced, open, onClose, onConfigure, currencyActions }) {
    const [form, setForm] = useState({ provider: "open", auto_sync: true, api_key: "", clear_api_key: false });
    const [saving, setSaving] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [errors, setErrors] = useState({});

    function applySettings(data) {
        onSettingsChange(data);
        setForm({ provider: data.provider, auto_sync: data.auto_sync, api_key: "", clear_api_key: false });
    }

    useEffect(() => {
        if (settings) setForm({ provider: settings.provider, auto_sync: settings.auto_sync, api_key: "", clear_api_key: false });
    }, [settings]);

    const dirty = settings && (form.provider !== settings.provider || form.auto_sync !== settings.auto_sync || form.api_key.trim() !== "" || form.clear_api_key);
    const patch = (data) => setForm((current) => ({ ...current, ...data }));

    async function save() {
        setSaving(true);
        setErrors({});
        try {
            const { data } = await currencyService.saveRateApiSettings(form);
            applySettings(data.data);
            toastNotify.success(data.message);
            onClose?.();
        } catch (error) {
            setErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, messages]) => [key, Array.isArray(messages) ? messages[0] : messages])));
            toastNotify.error(error.response?.data?.message || "Could not save API settings.");
        } finally {
            setSaving(false);
        }
    }

    async function sync() {
        setSyncing(true);
        setErrors({});
        try {
            const { data } = await currencyService.syncRates();
            applySettings(data.data);
            toastNotify.success(data.message);
            await onSynced?.();
        } catch (error) {
            toastNotify.error(error.response?.data?.errors?.sync?.[0] || error.response?.data?.message || "Could not update exchange rates.");
            try {
                const { data } = await currencyService.rateApiSettings();
                applySettings(data.data);
            } catch { /* Keep the last visible status when the server is unreachable. */ }
        } finally {
            setSyncing(false);
        }
    }

    function close() {
        if (saving || syncing) return;
        if (settings) applySettings(settings);
        setErrors((current) => current.load ? { load: current.load } : {});
        onClose?.();
    }

    return (
        <>
            <section className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600"><RefreshCw size={17} /></span>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-semibold text-slate-900">Exchange Rates</h3>
                                {settings ? <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${settings.auto_sync ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{settings.auto_sync ? "Daily updates on" : "Manual updates"}</span> : null}
                            </div>
                            {!settings ? <p className="mt-1 text-xs text-slate-500">{loadError || "Loading..."}</p> : (
                                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                                    <span>Last updated: {settings.last_synced_at ? formatDateTime(settings.last_synced_at) : "Not updated yet"}</span>
                                    {settings.rate_updated_at ? <span>Rate date: {formatDateTime(settings.rate_updated_at)}</span> : null}
                                    {settings.provider === "open" ? <a className="text-blue-600 hover:underline" href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates By Exchange Rate API</a> : null}
                                </div>
                            )}
                        </div>
                    </div>
                    {canManage ? <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                        <Button type="button" variant="outline" className="h-10 rounded-lg px-3.5 has-[>svg]:px-3.5" title="Configure the exchange rate API provider and daily updates" disabled={saving || syncing} onClick={onConfigure}><Settings2 size={16} />Exchange Rate Settings</Button>
                        <Button type="button" variant="outline" className="h-10 rounded-lg px-3.5 has-[>svg]:px-3.5" title="Update exchange rates from the configured API provider" disabled={!settings || saving || syncing || Boolean(dirty)} onClick={sync}><RefreshCw size={16} className={syncing ? "animate-spin" : ""} />{syncing ? "Updating..." : "Update Rates from API"}</Button>
                        {currencyActions}
                    </div> : null}
                </div>
                {settings?.last_error ? <p role="status" className="mt-2 text-xs text-rose-600">{settings.last_error}</p> : null}
                {settings?.unsupported_codes?.length ? <p className="mt-2 text-xs text-slate-500">No provider rate for {settings.unsupported_codes.join(", ")}. Existing manual rates are kept.</p> : null}
            </section>
            <AppModal
                openModal={open}
                onClose={close}
                title="Configure Exchange Rates"
                subTitle="Choose a provider and set up daily rate updates."
                maxWidth="sm:max-w-[640px]"
                footer={<div className="flex w-full justify-end gap-2"><Button type="button" variant="outline" disabled={saving || syncing} onClick={close}>Cancel</Button><Button type="button" disabled={!canManage || saving || syncing || !dirty} onClick={save}>{saving ? "Saving..." : "Save Configuration"}</Button></div>}
            >
                {!settings ? <p className="text-sm text-slate-500">{loadError || "Loading API configuration..."}</p> : (
                    <div>
                        <CurrencyRateProviderFields form={form} settings={settings} errors={errors} disabled={!canManage || saving || syncing} canManage={canManage} onChange={patch} />
                    <label className="mt-4 flex cursor-pointer items-start gap-2.5 border-y border-slate-100 py-4">
                        <input type="checkbox" role="switch" aria-label="Daily Auto Sync" className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" checked={form.auto_sync} disabled={!canManage || saving || syncing} onChange={(event) => patch({ auto_sync: event.target.checked })} />
                        <span><span className="block text-sm font-medium text-slate-700">Daily Auto Sync</span><span className="mt-1 block text-xs text-slate-500">Update configured currency rates once a day. Saved document rates stay unchanged.</span></span>
                    </label>

                        {errors.provider || errors.auto_sync || errors.clear_api_key ? <p className="mt-3 text-xs text-rose-600">{errors.provider || errors.auto_sync || errors.clear_api_key}</p> : null}
                    </div>
                )}
            </AppModal>
        </>
    );
}
