import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, PlugZap, RefreshCcw, Save } from "lucide-react";

import api from "@backend/api/axios";
import { toastNotify } from "@backend/utils/toast";

const DEFAULT_SETTINGS = {
    enabled: false,
    provider: "reverb",
    use_env_config: true,
    reverb: {
        app_id: "",
        app_key: "",
        app_secret: "",
        host: "localhost",
        port: 8080,
        scheme: "http",
    },
    pusher: {
        app_id: "",
        app_key: "",
        app_secret: "",
        cluster: "mt1",
        host: "",
        port: 443,
        scheme: "https",
    },
};

const inputClass = "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-100";
const labelClass = "text-xs font-semibold uppercase tracking-wide text-slate-500";

export default function RealtimeSettings() {
    const [settings, setSettings] = useState(DEFAULT_SETTINGS);
    const [original, setOriginal] = useState(DEFAULT_SETTINGS);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [visibleSecrets, setVisibleSecrets] = useState({});

    const isDirty = useMemo(() => JSON.stringify(settings) !== JSON.stringify(original), [settings, original]);
    const provider = settings.provider || "reverb";
    const useEnvConfig = Boolean(settings.use_env_config);

    const load = useCallback(async () => {
        setLoading(true);

        try {
            const response = await api.get("/settings/realtime");
            const next = mergeSettings(response.data?.data || {});
            setSettings(next);
            setOriginal(next);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to load realtime settings.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const update = (path, value) => {
        setSettings((current) => setByPath(current, path, value));
    };

    const save = async () => {
        if (!isDirty) {
            toastNotify.info("No realtime setting changes to save.");
            return;
        }

        setSaving(true);

        try {
            const response = await api.put("/settings/realtime", settings);
            const next = mergeSettings(response.data?.data || settings);
            setSettings(next);
            setOriginal(next);
            setVisibleSecrets({});
            toastNotify.success(response.data?.message || "Realtime settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save realtime settings.");
        } finally {
            setSaving(false);
        }
    };

    const reset = () => {
        setSettings(original);
        setVisibleSecrets({});
    };

    if (loading) {
        return <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading realtime settings...</div>;
    }

    return (
        <div className="space-y-4">
            <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="inline-flex size-8 items-center justify-center rounded-md bg-slate-950 text-white">
                                <PlugZap className="size-4" />
                            </span>
                            <div>
                                <h3 className="text-base font-semibold text-slate-950">Live Updates</h3>
                                <p className="mt-0.5 text-sm text-slate-500">Let users see new notifications, messages, and replies without refreshing.</p>
                            </div>
                        </div>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${settings.enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                        {settings.enabled ? "Enabled" : "Disabled"}
                    </span>
                </div>

                <div className="mt-4 grid gap-3">
                    <Toggle
                        label="Enable Live Updates"
                        description="Turn this on when you want instant updates in the admin panel."
                        checked={settings.enabled}
                        onChange={(value) => update("enabled", value)}
                    />

                    <div className="grid gap-3 md:grid-cols-2">
                        {[
                            { value: "reverb", label: "Laravel Reverb", description: "Use your own server for live updates." },
                            { value: "pusher", label: "Pusher Channels", description: "Use a hosted live update service." },
                        ].map((option) => {
                            const active = provider === option.value;

                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => update("provider", option.value)}
                                    className={`rounded-md border px-3 py-2.5 text-left transition ${active ? "border-slate-900 bg-slate-50 shadow-sm" : "border-slate-200 bg-white hover:border-slate-300"}`}
                                >
                                    <span className="flex items-center justify-between gap-3">
                                        <span className="text-sm font-semibold text-slate-900">{option.label}</span>
                                        <span className={`size-3 rounded-full border ${active ? "border-slate-900 bg-slate-900" : "border-slate-300 bg-white"}`} />
                                    </span>
                                    <span className="mt-1 block text-xs leading-5 text-slate-500">{option.description}</span>
                                </button>
                            );
                        })}
                    </div>

                    <Toggle
                        label="Use Server .env Credentials"
                        description="Turn this off if you want to add the credentials here instead."
                        checked={settings.use_env_config}
                        onChange={(value) => update("use_env_config", value)}
                    />
                </div>
            </section>

            {!useEnvConfig && provider === "reverb" ? (
                <ProviderCredentials title="Laravel Reverb">
                    <TextField label="App ID" value={settings.reverb.app_id} onChange={(value) => update("reverb.app_id", value)} />
                    <TextField label="App Key" value={settings.reverb.app_key} onChange={(value) => update("reverb.app_key", value)} />
                    <SecretField label="App Secret" path="reverb.app_secret" settings={settings} visibleSecrets={visibleSecrets} setVisibleSecrets={setVisibleSecrets} onChange={update} />
                    <TextField label="Port" type="number" value={settings.reverb.port} onChange={(value) => update("reverb.port", value)} />
                </ProviderCredentials>
            ) : null}

            {!useEnvConfig && provider === "pusher" ? (
                <ProviderCredentials title="Pusher Channels">
                    <TextField label="App ID" value={settings.pusher.app_id} onChange={(value) => update("pusher.app_id", value)} />
                    <TextField label="App Key" value={settings.pusher.app_key} onChange={(value) => update("pusher.app_key", value)} />
                    <SecretField label="App Secret" path="pusher.app_secret" settings={settings} visibleSecrets={visibleSecrets} setVisibleSecrets={setVisibleSecrets} onChange={update} />
                    <TextField label="Cluster" value={settings.pusher.cluster} onChange={(value) => update("pusher.cluster", value)} />
                </ProviderCredentials>
            ) : null}

            {useEnvConfig ? (
                <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                    <h3 className="text-base font-semibold text-slate-950">Credentials Managed On Server</h3>
                    <p className="mt-1 text-sm text-slate-500">
                        {provider === "reverb"
                            ? "Your Reverb credentials are read from the server .env file. To add credentials here instead, turn off Use Server .env Credentials."
                            : "Your Pusher credentials are read from the server .env file. To add credentials here instead, turn off Use Server .env Credentials."}
                    </p>
                    <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
                        <div className="rounded-md border border-slate-200 bg-white">
                            <div className="border-b border-slate-100 px-3 py-2.5">
                                <p className="text-sm font-semibold text-slate-950">Required Server Keys</p>
                                <p className="mt-0.5 text-xs text-slate-500">Ask your developer or hosting provider to add these keys.</p>
                            </div>
                            <div className="divide-y divide-slate-100">
                                {(provider === "reverb"
                                    ? ["REVERB_APP_ID", "REVERB_APP_KEY", "REVERB_APP_SECRET"]
                                    : ["PUSHER_APP_ID", "PUSHER_APP_KEY", "PUSHER_APP_SECRET", "PUSHER_APP_CLUSTER"]
                                ).map((key, index) => (
                                    <div key={key} className="flex items-center justify-between gap-3 px-3 py-2">
                                        <span className="text-sm text-slate-600">{index + 1}</span>
                                        <code className="flex-1 rounded bg-slate-50 px-2 py-1 font-mono text-xs font-semibold text-slate-800">{key}</code>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="grid gap-2 text-sm text-slate-700">
                        {provider === "reverb" ? (
                            <>
                                <StatusNote label="Server Process" value="Reverb must be running" active />
                                <StatusNote label="After Changes" value="Restart Reverb" active />
                            </>
                        ) : (
                            <>
                                <StatusNote label="Hosted Service" value="Pusher Channels" active />
                                <StatusNote label="Server Process" value="Not required" active />
                            </>
                        )}
                        <StatusNote label="Current Status" value={settings.enabled ? "Live updates enabled" : "Live updates disabled"} active={settings.enabled} />
                        </div>
                    </div>
                </section>
            ) : null}

            <div className="sticky bottom-0 z-20 flex items-center gap-2 border-t bg-white/95 px-4 py-3 shadow-[0_-10px_30px_-24px_rgba(15,23,42,0.45)] backdrop-blur">
                <button type="button" onClick={reset} disabled={!isDirty || saving} className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 disabled:opacity-50">
                    <RefreshCcw className="size-4" />
                    Reset
                </button>
                <button type="button" onClick={save} disabled={!isDirty || saving} className="inline-flex h-10 items-center gap-2 rounded-md bg-slate-950 px-4 text-sm font-medium text-white disabled:opacity-50">
                    <Save className="size-4" />
                    {saving ? "Saving..." : "Save Changes"}
                </button>
            </div>
        </div>
    );
}

function ProviderCredentials({ title, children }) {
    return (
        <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-base font-semibold text-slate-950">Add {title} Credentials Here</h3>
            <p className="mt-1 text-sm text-slate-500">Enter the credentials from your {title} account. These values are saved securely in the database.</p>
            <div className="mt-3 grid gap-3 md:grid-cols-2">{children}</div>
        </section>
    );
}

function StatusNote({ label, value, active }) {
    return (
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
            <p className={labelClass}>{label}</p>
            <p className={`mt-1 text-sm font-semibold ${active ? "text-emerald-700" : "text-slate-600"}`}>{value}</p>
        </div>
    );
}

function TextField({ label, value, onChange, type = "text" }) {
    return (
        <label className="space-y-1.5">
            <span className={labelClass}>{label}</span>
            <input type={type} value={value || ""} onChange={(event) => onChange(event.target.value)} className={inputClass} />
        </label>
    );
}

function SecretField({ label, path, settings, visibleSecrets, setVisibleSecrets, onChange }) {
    const visible = Boolean(visibleSecrets[path]);
    const value = getByPath(settings, path) || "";

    return (
        <label className="space-y-1.5">
            <span className={labelClass}>{label}</span>
            <span className="flex gap-2">
                <input
                    type={visible ? "text" : "password"}
                    value={value}
                    onChange={(event) => onChange(path, event.target.value)}
                    className={inputClass}
                />
                <button
                    type="button"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600"
                    title={visible ? "Hide secret" : "Show secret"}
                    onClick={() => setVisibleSecrets((current) => ({ ...current, [path]: !visible }))}
                >
                    {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
            </span>
        </label>
    );
}

function Toggle({ label, checked, onChange, description = null }) {
    const active = Boolean(checked);

    return (
        <label className={`flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-md border px-3 py-2.5 transition ${active ? "border-slate-300 bg-white shadow-sm" : "border-slate-200 bg-slate-50 hover:bg-white"}`}>
            <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-800">{label}</span>
                {description ? <span className="mt-0.5 block text-xs leading-5 text-slate-500">{description}</span> : null}
            </span>
            <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${active ? "bg-slate-950" : "bg-slate-300"}`}>
                <span className={`inline-block size-5 rounded-full bg-white shadow-sm transition ${active ? "translate-x-5" : "translate-x-0.5"}`} />
            </span>
            <input type="checkbox" checked={active} onChange={(event) => onChange(event.target.checked)} className="sr-only" />
        </label>
    );
}

function mergeSettings(settings) {
    return {
        ...DEFAULT_SETTINGS,
        ...settings,
        reverb: { ...DEFAULT_SETTINGS.reverb, ...(settings.reverb || {}) },
        pusher: { ...DEFAULT_SETTINGS.pusher, ...(settings.pusher || {}) },
    };
}

function setByPath(source, path, value) {
    const next = JSON.parse(JSON.stringify(source || {}));
    const parts = path.split(".");
    let cursor = next;

    parts.forEach((part, index) => {
        if (index === parts.length - 1) {
            cursor[part] = value;
            return;
        }

        cursor[part] = cursor[part] || {};
        cursor = cursor[part];
    });

    return next;
}

function getByPath(source, path) {
    return path.split(".").reduce((current, part) => current?.[part], source);
}
