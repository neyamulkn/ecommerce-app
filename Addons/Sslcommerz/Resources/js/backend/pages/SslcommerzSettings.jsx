import { AlertTriangle, CheckCircle2, Copy, CreditCard, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import PageTitle from "@backend/components/PageTitle";
import useCan from "@backend/hooks/useCan";
import { toastNotify } from "@backend/utils/toast";

import { sslcommerzService } from "../services/sslcommerzService";

const errorMessage = (error) =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    "Something went wrong. Please try again.";

const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const input =
    "mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal outline-none focus:border-blue-500";

const MODES = [
    ["sandbox", "Test (sandbox)", "Pretend payments with test cards. No real money."],
    ["live", "Live", "Customers pay real money into your SSLCommerz account."],
];

/** Also shown as a drawer from Modules & Add-ons (`embedded`), where the drawer carries the heading. */
export default function SslcommerzSettings({ embedded = false }) {
    const canEdit = useCan()("sslcommerz-edit");
    const [settings, setSettings] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        sslcommerzService
            .show()
            .then(({ data }) => setSettings(data.data))
            .catch(() => setFailed(true));
    }, []);

    if (failed) return <p role="alert" className="p-6 text-sm text-red-600">Could not load the SSLCommerz settings.</p>;
    if (!settings) return <div className="m-6 h-64 animate-pulse rounded-2xl bg-slate-100" />;

    return (
        <div className={embedded ? "space-y-5" : "mx-auto max-w-3xl space-y-5 p-4 md:p-6"}>
            {embedded ? null : (
                <>
                    <PageTitle title="SSLCommerz" />
                    <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-950">
                        <CreditCard className="text-blue-600" /> SSLCommerz
                    </h1>
                </>
            )}
            {settings.missing_rate ? (
                <p role="alert" className="flex gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                    <AlertTriangle className="mt-1 size-4 shrink-0" />
                    SSLCommerz charges in BDT. Your shop sells in {settings.missing_rate}, so add both currencies with an
                    exchange rate in Currencies before customers can pay.
                </p>
            ) : null}
            <Store settings={settings} canEdit={canEdit} onChanged={setSettings} />
            {settings.connected ? <Checklist url={settings.notify_url} /> : null}
        </div>
    );
}

function Store({ settings, canEdit, onChanged }) {
    const empty = { store_id: "", store_password: "", mode: settings.connected ? settings.mode : "sandbox" };
    const [store, setStore] = useState(empty);
    const [saving, setSaving] = useState(false);
    const set = (name, value) => setStore((current) => ({ ...current, [name]: value }));

    const run = async (request) => {
        setSaving(true);
        try {
            const { data } = await request();
            onChanged(data.data);
            setStore({ store_id: "", store_password: "", mode: data.data.mode });
            toastNotify.success(data.message);
        } catch (error) {
            toastNotify.error(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className={card}>
            <h2 className="font-semibold text-slate-950">Your store</h2>
            {settings.connected ? (
                <p className={`mt-2 flex items-center gap-2 text-sm ${settings.mode === "live" ? "text-emerald-700" : "text-amber-700"}`}>
                    <CheckCircle2 className="size-4" />
                    Store {settings.store_hint} is connected in {settings.mode === "live" ? "live" : "test"} mode
                </p>
            ) : (
                <p className="mt-2 text-sm leading-6 text-slate-500">
                    SSLCommerz sends the store ID and store password by email when your store is made. The store password
                    is not the password of their dashboard. Test and live stores have different ones.
                </p>
            )}
            {canEdit ? (
                <form
                    autoComplete="off"
                    className="mt-4 space-y-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        run(() => sslcommerzService.connect(store));
                    }}
                >
                    <fieldset className="grid gap-3 sm:grid-cols-2">
                        <legend className="sr-only">Mode</legend>
                        {MODES.map(([mode, label, note]) => (
                            <label
                                key={mode}
                                className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${store.mode === mode ? "border-blue-600 bg-blue-50" : "border-slate-200"}`}
                            >
                                <input type="radio" name="sslcommerz-mode" className="mt-1" checked={store.mode === mode} onChange={() => set("mode", mode)} />
                                <span>
                                    <strong className="block text-sm text-slate-900">{label}</strong>
                                    <span className="text-xs leading-5 text-slate-500">{note}</span>
                                </span>
                            </label>
                        ))}
                    </fieldset>
                    {[
                        ["store_id", "Store ID", "text"],
                        ["store_password", "Store password", "password"],
                    ].map(([name, label, type]) => (
                        <label key={name} className="block text-sm font-semibold text-slate-700">
                            {label}
                            <input
                                type={type}
                                autoComplete={type === "password" ? "new-password" : "off"}
                                required
                                value={store[name]}
                                onChange={(event) => set(name, event.target.value)}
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
                            {settings.connected ? "Replace store" : "Connect"}
                        </button>
                        {settings.connected ? (
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => run(sslcommerzService.disconnect)}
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

function Checklist({ url }) {
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            toastNotify.success("Copied.");
        } catch {
            toastNotify.error("Copy is blocked by the browser. Select the text instead.");
        }
    };

    return (
        <section className={card}>
            <h2 className="font-semibold text-slate-950">Before you go live</h2>
            <ul className="mt-3 list-disc space-y-3 pl-5 text-sm leading-6 text-slate-600">
                <li>
                    Paste this address as the IPN (listener) URL in the SSLCommerz dashboard. A payment is then noticed
                    even when the customer closes the browser. It needs a live https address.
                    <span className="mt-1.5 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                        <code className="min-w-0 flex-1 break-all text-xs text-slate-700">{url}</code>
                        <button type="button" aria-label="Copy IPN URL" onClick={copy} className="rounded-lg p-2 text-slate-500 hover:bg-slate-200">
                            <Copy className="size-4" />
                        </button>
                    </span>
                </li>
                <li>Ask SSLCommerz to allow the public IP address of your server. Without that they refuse refunds.</li>
                <li>Name, logo and order in the checkout: Settings, Payment Methods.</li>
            </ul>
        </section>
    );
}
