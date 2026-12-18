import {
    AlertTriangle,
    Blocks,
    CheckCircle2,
    DatabaseZap,
    HardDrive,
    Languages,
    Loader2,
    RefreshCcw,
    Settings2,
    ShieldCheck,
    Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import { SettingsCard, SettingsSection } from "@backend/components/settings";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@backend/components/ui/alert-dialog";
import { Button } from "@backend/components/ui/button";
import { useSettingsContext } from "@backend/contexts/SettingsContext";
import { cn } from "@backend/lib/utils";
import { toastNotify } from "@backend/utils/toast";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

const iconMap = {
    blocks: Blocks,
    languages: Languages,
    settings: Settings2,
    shield: ShieldCheck,
    "hard-drive": HardDrive,
    sparkles: Sparkles,
};

const quickActionKeys = ["settings", "translations", "sidebar"];
const advancedActionKeys = ["builder_sections", "builder_blocks", "application"];
const confirmationKeys = ["application", "all"];

const browserActionHandlers = {
    remove_local_storage_key: (action) =>
        action?.value && window.localStorage.removeItem(action.value),
    remove_local_storage_prefix: (action) => {
        if (!action?.value) return;
        Object.keys(window.localStorage)
            .filter((key) => key.startsWith(action.value))
            .forEach((key) => window.localStorage.removeItem(key));
    },
    dispatch_event: (action) => action?.value && window.dispatchEvent(new Event(action.value)),
};

function runBrowserActions(browserActions = []) {
    if (typeof window === "undefined") return;
    browserActions.forEach((action) => browserActionHandlers[action?.type]?.(action));
}

function responseData(response) {
    return response?.data?.data ?? response?.data ?? {};
}

function formatTimestamp(value) {
    if (!value) return "Never";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Never" : formatDateTime(date);
}

export default function CacheManagement() {
    const { refresh } = useSettingsContext();
    const [status, setStatus] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [runningDomain, setRunningDomain] = useState("");
    const [pendingDomain, setPendingDomain] = useState("");
    const [logs, setLogs] = useState([]);

    const actions = useMemo(
        () =>
            (status?.domains || []).map((domain) => ({
                ...domain,
                icon: iconMap[domain.ui?.icon] || DatabaseZap,
            })),
        [status]
    );

    const actionByKey = useMemo(
        () => Object.fromEntries(actions.map((action) => [action.key, action])),
        [actions]
    );

    const fetchStatus = async () => {
        setLoading(true);
        setLoadError("");

        try {
            setStatus(responseData(await api.get("/cache-management/status")));
        } catch (error) {
            const message = error.response?.data?.message || "Cache status could not be loaded.";
            setLoadError(message);
            toastNotify.error(message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStatus();
    }, []);

    const runReset = async (domain) => {
        setRunningDomain(domain);

        try {
            const response = await api.post("/cache-management/reset", { domain });
            const payload = responseData(response);
            const currentDomain = (payload.status?.domains || []).find(
                (item) => item.key === domain
            );

            runBrowserActions(currentDomain?.browser_actions || []);

            if (["settings", "all"].includes(domain)) {
                await refresh();
            }

            setStatus(payload.status || null);
            setLogs((current) => [...(payload.output || []), ...current].slice(0, 12));
            toastNotify.success(
                response.data?.message || payload.message || "Cache reset completed."
            );
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Cache reset failed.");
        } finally {
            setRunningDomain("");
        }
    };

    const requestReset = (domain) => {
        if (confirmationKeys.includes(domain)) {
            setPendingDomain(domain);
            return;
        }

        runReset(domain);
    };

    const renderAction = (action, variant = "outline") => {
        if (!action) return null;
        const Icon = action.icon;
        const isRunning = runningDomain === action.key;

        return (
            <Button
                key={action.key}
                type="button"
                variant={variant}
                onClick={() => requestReset(action.key)}
                disabled={Boolean(runningDomain)}
                title={action.description}
                className="h-auto min-h-12 justify-start rounded-xl px-4 py-3 text-left"
            >
                {isRunning ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                    <Icon className="h-4 w-4 shrink-0" />
                )}
                <span>
                    <span className="block font-semibold">
                        {isRunning ? "Running…" : action.title}
                    </span>
                    <span className="mt-0.5 block text-xs font-normal opacity-75">
                        Last reset: {formatTimestamp(status?.last_reset?.[action.key])}
                    </span>
                </span>
            </Button>
        );
    };

    if (loading && !status) {
        return (
            <div className="space-y-5 p-6">
                <div className="h-24 animate-pulse rounded-2xl bg-settings-surface-muted" />
                <div className="grid gap-5 xl:grid-cols-3">
                    {[1, 2, 3].map((item) => (
                        <div
                            key={item}
                            className="h-44 animate-pulse rounded-2xl bg-settings-surface-muted"
                        />
                    ))}
                </div>
            </div>
        );
    }

    const healthy = status?.health?.status === "healthy";

    return (
        <div className="space-y-6 p-6">
            <SettingsSection
                title="Cache Management"
                description="Monitor the active provider and safely refresh application caches after configuration or content changes."
                badge={
                    <span
                        className={cn(
                            "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold",
                            healthy
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-800"
                        )}
                    >
                        {healthy ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                            <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {healthy ? "Provider healthy" : "Provider needs attention"}
                    </span>
                }
                actions={
                    <Button
                        type="button"
                        variant="outline"
                        onClick={fetchStatus}
                        disabled={loading || Boolean(runningDomain)}
                        title="Refresh cache provider status"
                    >
                        <RefreshCcw className={cn("h-4 w-4", loading && "animate-spin")} />
                        Refresh Status
                    </Button>
                }
            >
                {loadError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {loadError}
                    </div>
                )}

                <div className="grid gap-5 xl:grid-cols-3">
                    <SettingsCard
                        title="Active Cache Provider"
                        description="Read-only provider selected securely by the server administrator."
                        icon={<HardDrive className="h-4 w-4" />}
                    >
                        <div className="rounded-xl border border-border/70 bg-settings-surface-muted/70 px-4 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <p className="text-lg font-semibold capitalize text-settings-ink">
                                    {status?.current_store || "Unknown"}
                                </p>
                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                                    Server managed
                                </span>
                            </div>
                            <p className="mt-1 text-sm text-settings-subtle">
                                {status?.storage_location || "Location unavailable"}
                            </p>
                        </div>
                        <p className="text-xs leading-relaxed text-settings-subtle">
                            Provider credentials and the{" "}
                            <code className="rounded bg-settings-surface-muted px-1 py-0.5">
                                CACHE_STORE
                            </code>{" "}
                            setting stay in the protected server environment.
                        </p>
                    </SettingsCard>

                    <SettingsCard
                        title="Provider Health"
                        description="A harmless write/read/delete probe of the active store."
                        icon={
                            healthy ? (
                                <CheckCircle2 className="h-4 w-4" />
                            ) : (
                                <AlertTriangle className="h-4 w-4" />
                            )
                        }
                    >
                        <div
                            className={cn(
                                "rounded-xl border px-4 py-3 text-sm",
                                healthy
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-amber-200 bg-amber-50 text-amber-800"
                            )}
                        >
                            <p className="font-semibold capitalize">
                                {status?.health?.status || "Unknown"}
                            </p>
                            <p className="mt-1">
                                {status?.health?.message || "No health result is available."}
                            </p>
                        </div>
                    </SettingsCard>

                    <SettingsCard
                        title="Last Full Reset"
                        description="Latest complete cache and runtime refresh."
                        icon={<Sparkles className="h-4 w-4" />}
                    >
                        <div className="rounded-xl border border-border/70 bg-settings-surface-muted/70 px-4 py-3">
                            <p className="font-semibold text-settings-ink">
                                {formatTimestamp(status?.last_reset?.all)}
                            </p>
                            <p className="mt-1 text-xs text-settings-subtle">
                                Domain reset timestamps are also shown beside each action.
                            </p>
                        </div>
                    </SettingsCard>
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
                    <p className="font-semibold">Provider changes are handled on the server</p>
                    <p className="mt-1 leading-relaxed">
                        This page is for health checks and safe cache resets. Ask the server
                        administrator to configure Redis or another provider, then return here to
                        verify it is healthy.
                    </p>
                </div>

                <SettingsCard
                    title="Quick Cache Actions"
                    description="Common safe refreshes for content and administrator changes."
                    icon={<DatabaseZap className="h-4 w-4" />}
                >
                    <div className="grid gap-3 md:grid-cols-3">
                        {quickActionKeys.map((key) => renderAction(actionByKey[key]))}
                    </div>
                </SettingsCard>

                <details className="rounded-2xl border border-border/80 bg-settings-surface p-5 shadow-sm">
                    <summary className="cursor-pointer text-sm font-semibold text-settings-ink">
                        Advanced cache actions
                    </summary>
                    <p className="mt-2 text-sm text-settings-subtle">
                        Use these after builder deployments or server-level configuration changes.
                    </p>
                    <div className="mt-4 grid gap-3 md:grid-cols-3">
                        {advancedActionKeys.map((key) => renderAction(actionByKey[key]))}
                    </div>
                </details>

                <SettingsCard
                    title="Danger Zone"
                    description="A full reset clears every managed cache and restarts queue workers."
                    icon={<AlertTriangle className="h-4 w-4" />}
                    className="border-red-200"
                >
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-4">
                        <div>
                            <p className="font-semibold text-red-800">Full system cache reset</p>
                            <p className="mt-1 text-sm text-red-700">
                                Use only after deployment, provider changes, or when targeted resets
                                did not resolve stale data.
                            </p>
                        </div>
                        {renderAction(actionByKey.all, "destructive")}
                    </div>
                </SettingsCard>

                {logs.length > 0 && (
                    <SettingsCard
                        title="Latest Reset Output"
                        description="Output from actions run during this browser session."
                        icon={<DatabaseZap className="h-4 w-4" />}
                    >
                        <div className="max-h-56 overflow-auto rounded-xl bg-slate-950 px-4 py-3 font-mono text-xs text-slate-200">
                            {logs.map((log, index) => (
                                <div key={`${log}-${index}`} className="py-0.5">
                                    {log}
                                </div>
                            ))}
                        </div>
                    </SettingsCard>
                )}
            </SettingsSection>

            <AlertDialog
                open={Boolean(pendingDomain)}
                onOpenChange={(open) => !open && setPendingDomain("")}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {pendingDomain === "all"
                                ? "Run full system cache reset?"
                                : "Refresh application runtime?"}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {pendingDomain === "all"
                                ? "This clears all managed caches and asks queue workers to restart after their current job."
                                : "This clears Laravel config, route, view and application caches, then asks queue workers to restart."}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className={
                                pendingDomain === "all"
                                    ? "bg-red-600 text-white hover:bg-red-700"
                                    : ""
                            }
                            onClick={() => {
                                const domain = pendingDomain;
                                setPendingDomain("");
                                runReset(domain);
                            }}
                        >
                            Confirm Reset
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
