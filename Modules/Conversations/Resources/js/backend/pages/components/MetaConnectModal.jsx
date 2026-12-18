import { AlertCircle, ArrowLeft, CheckCircle2, ChevronRight, LoaderCircle, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Input } from "@backend/components/ui/input";
import { toastNotify } from "@backend/utils/toast";

import ChannelIcon from "../../components/ChannelIcon";
import { channelMeta, conversationsService } from "../../services/conversationsService";

const SDK_URL = "https://connect.facebook.net/en_US/sdk.js";

/**
 * FB.login must run straight from the click, or browsers block the popup, so
 * the SDK is loaded as soon as the modal opens rather than on click.
 */
function loadFacebookSdk(appId, version) {
    const init = () => window.FB.init({ appId, version, xfbml: false, cookie: false });

    if (window.FB) {
        init();
        return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
        window.fbAsyncInit = () => {
            init();
            resolve();
        };

        const script = document.createElement("script");
        script.src = SDK_URL;
        script.async = true;
        script.crossOrigin = "anonymous";
        script.onerror = () => reject(new Error("Could not load the Facebook SDK."));
        document.body.appendChild(script);
    });
}

/**
 * Embedded Signup posts the chosen WhatsApp Business Account back to the page
 * as a message from facebook.com.
 */
function readEmbeddedSignupMessage(event) {
    let host = "";
    try {
        host = new URL(event.origin).hostname;
    } catch {
        return null;
    }
    if (!/(^|\.)facebook\.com$/.test(host)) return null;

    try {
        const payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        return payload?.type === "WA_EMBEDDED_SIGNUP" ? payload : null;
    } catch {
        return null;
    }
}

const EMPTY_SELECTION = { whatsapp: [], messenger: [], instagram: [] };
const EMPTY_ASSETS = { whatsapp: [], messenger: [], instagram: [] };

// WhatsApp Embedded Signup is left out: Meta only lets approved Tech Providers
// onboard other businesses' numbers, so WhatsApp accounts are added manually.
const FLOWS = {
    pages: {
        title: "Messenger & Instagram",
        description: "Choose your Facebook Pages and the Instagram accounts linked to them.",
        channels: ["messenger", "instagram"],
    },
};

export default function MetaConnectModal({ open, onClose }) {
    const [config, setConfig] = useState(null);
    const [sdkReady, setSdkReady] = useState(false);
    const [step, setStep] = useState("start");
    const [busy, setBusy] = useState(false);
    const [session, setSession] = useState(null);
    const [assets, setAssets] = useState(EMPTY_ASSETS);
    const [selection, setSelection] = useState(EMPTY_SELECTION);
    const [pin, setPin] = useState("");
    const [results, setResults] = useState([]);
    const wabaIds = useRef([]);

    useEffect(() => {
        if (!open) return;

        setStep("start");
        setBusy(false);
        setAssets(EMPTY_ASSETS);
        setSelection(EMPTY_SELECTION);
        setPin("");
        setResults([]);
        setSdkReady(false);

        conversationsService.metaConnect
            .config()
            .then((response) => {
                const data = response.data?.data || {};
                setConfig(data);
                if (data.ready) {
                    return loadFacebookSdk(data.app_id, data.api_version).then(() => setSdkReady(true));
                }
                return null;
            })
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || error.message || "Could not start Facebook connect.")
            );
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;

        const onMessage = (event) => {
            const message = readEmbeddedSignupMessage(event);
            const wabaId = message?.data?.waba_id;
            if (message?.event?.startsWith("FINISH") && wabaId && !wabaIds.current.includes(String(wabaId))) {
                wabaIds.current = [...wabaIds.current, String(wabaId)];
            }
        };

        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
    }, [open]);

    const flowReady = (flow) =>
        Boolean(sdkReady && (flow === "whatsapp" ? config?.whatsapp_config_id : config?.config_id));

    const login = (flow) => {
        const isWhatsApp = flow === "whatsapp";
        wabaIds.current = [];

        // No busy state while the window is open: a blocked or abandoned
        // popup never calls back, and the cards must stay clickable.
        window.FB.login(
            (response) => {
                const code = response?.authResponse?.code;
                if (!code) {
                    toastNotify.error("Facebook login was cancelled or not finished.");
                    return;
                }
                discover(code);
            },
            {
                config_id: isWhatsApp ? config.whatsapp_config_id : config.config_id,
                response_type: "code",
                override_default_response_type: true,
                ...(isWhatsApp ? { extras: { setup: {}, featureType: "", sessionInfoVersion: "3" } } : {}),
            }
        );
    };

    const discover = async (code) => {
        setBusy(true);
        try {
            const response = await conversationsService.metaConnect.discover(code, wabaIds.current);
            const data = response.data?.data || {};
            const found = { ...EMPTY_ASSETS, ...(data.assets || {}) };
            setSession(data.session);
            setAssets(found);
            setSelection({
                whatsapp: found.whatsapp.filter((item) => !item.connected).map((item) => item.id),
                messenger: found.messenger.filter((item) => !item.connected).map((item) => item.id),
                instagram: found.instagram.filter((item) => !item.connected).map((item) => item.id),
            });
            setStep("select");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not read your Meta accounts.");
        } finally {
            setBusy(false);
        }
    };

    const toggle = (channel, id) =>
        setSelection((current) => ({
            ...current,
            [channel]: current[channel].includes(id)
                ? current[channel].filter((value) => value !== id)
                : [...current[channel], id],
        }));

    const needsPin = assets.whatsapp.some(
        (item) => selection.whatsapp.includes(item.id) && item.status !== "CONNECTED"
    );
    const selectedCount = selection.whatsapp.length + selection.messenger.length + selection.instagram.length;

    const connect = async () => {
        setBusy(true);
        try {
            const response = await conversationsService.metaConnect.connect({
                session,
                ...selection,
                pin: needsPin && pin ? pin : null,
            });
            setResults(response.data?.data?.results || []);
            setStep("done");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Connecting the accounts failed.");
        } finally {
            setBusy(false);
        }
    };

    const close = () => onClose(step === "done");
    const nothingFound = !assets.whatsapp.length && !assets.messenger.length && !assets.instagram.length;

    return (
        <Dialog open={open} onOpenChange={(value) => !value && close()}>
            <DialogContent className="w-[calc(100%-2rem)] max-w-xl gap-5 dark:bg-slate-900">
                <DialogHeader className="pr-8">
                    <DialogTitle>Connect with Facebook</DialogTitle>
                    <DialogDescription className="text-sm leading-6 text-slate-500 dark:text-slate-400">
                        {step === "start" && "Choose what to connect. Each one opens a Facebook window; finish every step there and it closes by itself."}
                        {step === "select" && "Pick the accounts to add. Webhooks are subscribed for you."}
                        {step === "done" && "Here is what was connected."}
                    </DialogDescription>
                </DialogHeader>

                {step === "start" && (
                    <div className="space-y-3 text-sm">
                        {config && !config.ready ? (
                            <Notice>
                                Add your Meta App ID, App Secret and Configuration ID first in{" "}
                                <Link to="/admin/conversations/settings?tab=security" className="font-semibold underline" onClick={close}>
                                    Webhook Setup
                                </Link>
                                .
                            </Notice>
                        ) : null}

                        {Object.entries(FLOWS).map(([flow, item]) => (
                            <FlowCard
                                key={flow}
                                flow={item}
                                disabled={busy || !flowReady(flow)}
                                loading={config?.ready && !sdkReady}
                                onClick={() => login(flow)}
                            />
                        ))}

                        {busy ? (
                            <p className="flex items-center gap-2 text-xs text-slate-500">
                                <LoaderCircle size={14} className="animate-spin" />
                                Reading your Meta accounts…
                            </p>
                        ) : null}
                    </div>
                )}

                {step === "select" && (
                    <div className="max-h-[60vh] space-y-5 overflow-y-auto pr-1 text-sm">
                        {nothingFound ? (
                            <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-slate-500 dark:border-slate-700">
                                Nothing was shared. Go back and select your accounts in the Facebook window.
                            </p>
                        ) : null}
                        <AssetGroup
                            channel="whatsapp"
                            items={assets.whatsapp.map((item) => ({
                                id: item.id,
                                name: item.verified_name || item.display_phone_number,
                                detail: `${item.display_phone_number}${item.status !== "CONNECTED" ? " · not registered yet" : ""}`,
                                connected: item.connected,
                            }))}
                            selected={selection.whatsapp}
                            onToggle={(id) => toggle("whatsapp", id)}
                        />
                        {needsPin ? (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-900/15">
                                <p className="mb-2 text-xs font-medium text-amber-900 dark:text-amber-200">
                                    6-digit PIN to register the number
                                </p>
                                <Input
                                    value={pin}
                                    inputMode="numeric"
                                    maxLength={6}
                                    placeholder="123456"
                                    className="max-w-40 bg-white font-mono tracking-widest dark:bg-slate-900"
                                    onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
                                />
                                <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">
                                    This becomes the number's two-step verification PIN. Keep it safe.
                                </p>
                            </div>
                        ) : null}
                        <AssetGroup
                            channel="messenger"
                            items={assets.messenger.map((item) => ({ ...item, detail: `Page ${item.id}` }))}
                            selected={selection.messenger}
                            onToggle={(id) => toggle("messenger", id)}
                        />
                        <AssetGroup
                            channel="instagram"
                            items={assets.instagram.map((item) => ({
                                id: item.id,
                                name: item.username ? `@${item.username}` : item.id,
                                detail: `Linked to ${item.page_name}`,
                                connected: item.connected,
                            }))}
                            selected={selection.instagram}
                            onToggle={(id) => toggle("instagram", id)}
                        />
                    </div>
                )}

                {step === "done" && (
                    <div className="space-y-2 text-sm">
                        {results.map((result) => (
                            <div
                                key={`${result.channel}-${result.label}`}
                                className="flex gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
                            >
                                {result.success ? (
                                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                                ) : (
                                    <XCircle size={18} className="mt-0.5 shrink-0 text-red-600" />
                                )}
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <ChannelBadge channel={result.channel} />
                                        <p className="truncate font-semibold">{result.label}</p>
                                    </div>
                                    <p className="mt-1 text-xs leading-5 text-slate-500">{result.message}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {step !== "start" && (
                    <DialogFooter className="gap-2 sm:justify-between">
                        {step === "select" ? (
                            <Button type="button" variant="outline" disabled={busy} onClick={() => setStep("start")} className="gap-2">
                                <ArrowLeft size={15} />
                                Back
                            </Button>
                        ) : (
                            <span />
                        )}
                        {step === "select" && (
                            <Button
                                type="button"
                                disabled={busy || selectedCount === 0 || (needsPin && pin.length !== 6)}
                                onClick={connect}
                                className="gap-2"
                            >
                                {busy ? <LoaderCircle size={15} className="animate-spin" /> : null}
                                Connect {selectedCount || ""} account{selectedCount === 1 ? "" : "s"}
                            </Button>
                        )}
                        {step === "done" && (
                            <Button type="button" onClick={close}>
                                Done
                            </Button>
                        )}
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    );
}

function Notice({ children }) {
    return (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:border-amber-800 dark:bg-amber-900/15 dark:text-amber-200">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <p>{children}</p>
        </div>
    );
}

function ChannelBadge({ channel }) {
    return <ChannelIcon channel={channel} size={22} />;
}

function FlowCard({ flow, disabled, loading, onClick, hint }) {
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={onClick}
            className="group flex w-full items-center gap-4 rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50/40 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-slate-200 disabled:hover:bg-transparent dark:border-slate-700 dark:hover:bg-slate-800"
        >
            <div className="flex shrink-0 gap-1">
                {flow.channels.map((channel) => (
                    <ChannelBadge key={channel} channel={channel} />
                ))}
            </div>
            <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900 dark:text-white">{flow.title}</p>
                <p className="mt-0.5 text-xs leading-5 text-slate-500">{hint || flow.description}</p>
            </div>
            {loading ? (
                <LoaderCircle size={16} className="shrink-0 animate-spin text-slate-400" />
            ) : (
                <ChevronRight size={18} className="shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-blue-600" />
            )}
        </button>
    );
}

function AssetGroup({ channel, items, selected, onToggle }) {
    if (!items.length) return null;

    return (
        <div>
            <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{channelMeta(channel).label}</p>
                <span className="text-xs text-slate-400">
                    {selected.length}/{items.length} selected
                </span>
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {items.map((item) => (
                    <label
                        key={item.id}
                        className="flex cursor-pointer items-center gap-3 p-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                        <input
                            type="checkbox"
                            className="h-4 w-4 accent-blue-600"
                            checked={selected.includes(item.id)}
                            onChange={() => onToggle(item.id)}
                        />
                        <ChannelBadge channel={channel} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900 dark:text-white">{item.name}</p>
                            <p className="truncate text-xs text-slate-500">{item.detail}</p>
                        </div>
                        {item.connected ? (
                            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Connected · reconnect
                            </span>
                        ) : null}
                    </label>
                ))}
            </div>
        </div>
    );
}
