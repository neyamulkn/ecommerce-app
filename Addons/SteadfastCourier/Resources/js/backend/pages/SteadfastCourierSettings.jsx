import { CheckCircle2, Copy, Loader2, Truck } from "lucide-react";
import { useEffect, useState } from "react";

import PageTitle from "@backend/components/PageTitle";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { steadfastCourierService } from "../services/steadfastCourierService";

const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Something went wrong. Please try again.";

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const input =
    "mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-blue-500";

/** Also shown as a drawer from Modules & Add-ons (`embedded`), where the drawer carries the heading. */
export default function SteadfastCourierSettings({ embedded = false }) {
    const canEdit = useCan()("steadfast-courier-edit");
    const [settings, setSettings] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        steadfastCourierService
            .show()
            .then(({ data }) => setSettings(data.data))
            .catch(() => setFailed(true));
    }, []);

    if (failed) return <p role="alert" className="p-6 text-sm text-red-600">Could not load the Steadfast settings.</p>;
    if (!settings) return <div className="m-6 h-64 animate-pulse rounded-2xl bg-slate-100" />;

    return (
        <div className={embedded ? "space-y-5" : "mx-auto max-w-3xl space-y-5 p-4 md:p-6"}>
            {embedded ? null : (
                <>
                    <PageTitle title="Steadfast Courier" />
                    <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-950">
                        <Truck className="text-blue-600" /> Steadfast Courier
                    </h1>
                </>
            )}
            <Keys settings={settings} canEdit={canEdit} onChanged={setSettings} />
            {settings.connected && canEdit ? <Webhook url={settings.webhook_url} /> : null}
        </div>
    );
}

function Keys({ settings, canEdit, onChanged }) {
    const [keys, setKeys] = useState({ api_key: "", secret_key: "" });
    const [saving, setSaving] = useState(false);

    const run = async (request) => {
        setSaving(true);
        try {
            const { data } = await request();
            onChanged(data.data);
            setKeys({ api_key: "", secret_key: "" });
            toastNotify.success(data.message);
        } catch (error) {
            toastNotify.error(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className={card}>
            <h2 className="font-semibold text-slate-950">Your account</h2>
            {settings.connected ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-emerald-700">
                    <CheckCircle2 className="size-4" /> Connected with key {settings.api_key_hint}
                </p>
            ) : (
                <p className="mt-2 text-sm leading-6 text-slate-500">
                    In the Steadfast dashboard open API, create a key, and paste both values here. The account has to be
                    verified (NID) before parcels can be booked.
                </p>
            )}
            {canEdit ? (
                <form
                    autoComplete="off"
                    className="mt-4 space-y-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        run(() => steadfastCourierService.connect(keys));
                    }}
                >
                    {[
                        ["api_key", "API key"],
                        ["secret_key", "Secret key"],
                    ].map(([name, label]) => (
                        <label key={name} className="block text-sm font-semibold text-slate-700">
                            {label}
                            <input
                                type="password"
                                autoComplete="new-password"
                                required
                                value={keys[name]}
                                onChange={(event) => setKeys((current) => ({ ...current, [name]: event.target.value }))}
                                className={input}
                            />
                        </label>
                    ))}
                    <div className="flex flex-wrap gap-3">
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                        >
                            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                            {settings.connected ? "Replace keys" : "Connect"}
                        </button>
                        {settings.connected ? (
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => run(steadfastCourierService.disconnect)}
                                className="h-11 rounded-xl border border-rose-200 px-5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                            >
                                Disconnect
                            </button>
                        ) : null}
                    </div>
                </form>
            ) : null}
        </section>
    );
}

function Webhook({ url }) {
    const [token, setToken] = useState("");

    const copy = async (value) => {
        try {
            await navigator.clipboard.writeText(value);
            toastNotify.success("Copied.");
        } catch {
            toastNotify.error("Copy is blocked by the browser. Select the text instead.");
        }
    };
    const reveal = () =>
        steadfastCourierService
            .webhook()
            .then(({ data }) => setToken(data.data.token))
            .catch((error) => toastNotify.error(errorMessage(error)));

    return (
        <section className={card}>
            <h2 className="font-semibold text-slate-950">Instant updates (optional)</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
                Parcels are checked every 30 minutes. For updates right away, paste these two values on the Webhook page
                of the Steadfast dashboard. It needs a live https address.
            </p>
            <dl className="mt-4 space-y-4 text-sm">
                <Value label="Callback URL" value={url} onCopy={copy} />
                {token ? (
                    <Value label="Auth token" value={token} onCopy={copy} />
                ) : (
                    <button type="button" onClick={reveal} className="font-semibold text-blue-600 hover:underline">
                        Show auth token
                    </button>
                )}
            </dl>
        </section>
    );
}

function Value({ label, value, onCopy }) {
    return (
        <div>
            <dt className="font-semibold text-slate-700">{label}</dt>
            <dd className="mt-1.5 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <code className="min-w-0 flex-1 break-all text-xs text-slate-700">{value}</code>
                <button type="button" aria-label={`Copy ${label}`} onClick={() => onCopy(value)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-200">
                    <Copy className="size-4" />
                </button>
            </dd>
        </div>
    );
}
