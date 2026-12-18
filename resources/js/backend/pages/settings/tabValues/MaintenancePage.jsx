/* eslint-disable react-hooks/exhaustive-deps */
import { DatabaseZap, Eraser, Loader2, PlayCircle, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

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
import { formatTime } from "@backend/utils/adminDateTimeFormat";

const actions = [
    {
        key: "clear-cache",
        label: "Clear Cache",
        description:
            "Clear view, route, config, and application cache to remove stale runtime artifacts.",
        icon: Eraser,
        accentClass: "bg-settings-brand hover:bg-settings-brand-deep",
        iconClass: "bg-settings-brand-soft/55 text-settings-brand-deep",
    },
    {
        key: "optimize",
        label: "Optimize",
        description: "Rebuild optimized route and config caches for faster production responses.",
        icon: DatabaseZap,
        accentClass: "bg-settings-teal hover:bg-settings-brand",
        iconClass: "bg-settings-brand-soft/50 text-settings-teal",
    },
    {
        key: "all",
        label: "Clear & Optimize",
        description: "Run a complete cycle for cleanup and optimization in one guided operation.",
        icon: Sparkles,
        accentClass: "bg-settings-brand-deep hover:bg-settings-brand",
        iconClass: "bg-settings-brand-soft/55 text-settings-brand-deep",
    },
];

function formatLogType(type) {
    if (type === "success") return "OK";
    if (type === "error") return "ER";
    return "IN";
}

export default function MaintenancePage() {
    const [logs, setLogs] = useState([]);
    const [runningAction, setRunningAction] = useState("");
    const [lastRun, setLastRun] = useState({});
    const [pendingAction, setPendingAction] = useState("");
    const consoleRef = useRef(null);

    const pendingActionData = useMemo(() => {
        return actions.find((action) => action.key === pendingAction) || null;
    }, [pendingAction]);

    const appendLog = (message, type = "info") => {
        const timestamp = formatTime(new Date());
        setLogs((prev) => [...prev, { message, type, timestamp }]);

        setTimeout(() => {
            consoleRef.current?.scrollTo({
                top: consoleRef.current.scrollHeight,
                behavior: "smooth",
            });
        }, 30);
    };

    const clearLogs = () => {
        setLogs([]);
    };

    const fetchLastRun = async () => {
        try {
            const response = await api.get("/maintenance/last-run");
            setLastRun(response.data || {});
        } catch (error) {
            appendLog(
                error.response?.data?.message || "Failed to fetch maintenance metadata.",
                "error"
            );
        }
    };

    useEffect(() => {
        fetchLastRun();
    }, []);

    const runMaintenanceAction = async (actionKey) => {
        setPendingAction("");
        setRunningAction(actionKey);
        setLogs([]);

        appendLog(`Starting ${actionKey}...`, "info");

        try {
            const response = await api.post(`/maintenance/${actionKey}`);
            const output = Array.isArray(response.data?.output)
                ? response.data.output.filter((line) => String(line).trim() !== "")
                : [];

            output.forEach((line) => appendLog(line, "success"));
            appendLog(`${actionKey} completed successfully.`, "success");
            await fetchLastRun();
        } catch (error) {
            appendLog(
                error.response?.data?.message || error.message || "Maintenance action failed.",
                "error"
            );
        } finally {
            setRunningAction("");
        }
    };

    return (
        <div className="space-y-6 p-6">
            <SettingsSection
                title="Maintenance Center"
                description="Run operational cleanup tasks with a guided console and clear status trail for your production workspace."
                badge={
                    <span className="inline-flex items-center gap-1 rounded-full bg-settings-brand-soft/45 px-3 py-1 text-xs font-semibold text-settings-brand-deep">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Ops Safe Mode
                    </span>
                }
                actions={
                    <Button
                        variant="outline"
                        onClick={clearLogs}
                        disabled={logs.length === 0 || Boolean(runningAction)}
                        className="h-10 rounded-xl border-border/80 bg-white px-4 text-settings-ink hover:bg-settings-surface-muted"
                    >
                        Clear Console
                    </Button>
                }
            >
                <div className="grid gap-5 xl:grid-cols-3">
                    {actions.map((action) => {
                        const Icon = action.icon;
                        const isRunning = runningAction === action.key;

                        return (
                            <SettingsCard
                                key={action.key}
                                title={action.label}
                                description={action.description}
                                icon={<Icon className="h-4 w-4" />}
                                className="h-full"
                                contentClassName="flex h-full flex-col gap-4"
                                action={
                                    lastRun[action.key] ? (
                                        <span className="rounded-full bg-settings-surface-muted px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-settings-subtle">
                                            {formatTime(lastRun[action.key])}
                                        </span>
                                    ) : null
                                }
                            >
                                <div
                                    className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${action.iconClass}`}
                                >
                                    <Icon className="h-5 w-5" />
                                </div>

                                <Button
                                    type="button"
                                    onClick={() => setPendingAction(action.key)}
                                    disabled={Boolean(runningAction)}
                                    className={`mt-auto h-10 w-full rounded-xl text-white ${action.accentClass}`}
                                >
                                    {isRunning ? (
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    ) : (
                                        <PlayCircle className="mr-2 h-4 w-4" />
                                    )}
                                    {isRunning ? "Running..." : `Run ${action.label}`}
                                </Button>
                            </SettingsCard>
                        );
                    })}
                </div>

                <SettingsCard
                    title="Console Output"
                    description="Live command output for the selected maintenance operation."
                    icon={<DatabaseZap className="h-4 w-4" />}
                    action={
                        runningAction ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-settings-brand-soft/45 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-settings-brand-deep">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                Processing
                            </span>
                        ) : (
                            <span className="rounded-full bg-settings-surface-muted px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-settings-subtle">
                                Idle
                            </span>
                        )
                    }
                >
                    <div
                        ref={consoleRef}
                        className="h-80 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 px-4 py-3 font-mono text-xs text-slate-200"
                    >
                        {logs.length === 0 ? (
                            <p className="text-slate-400">
                                No output yet. Run a maintenance task to stream logs here.
                            </p>
                        ) : (
                            <div className="space-y-1.5">
                                {logs.map((log, index) => (
                                    <div
                                        key={`${log.timestamp}-${index}`}
                                        className="grid grid-cols-[70px_24px_1fr] gap-2"
                                    >
                                        <span className="text-slate-500">{log.timestamp}</span>
                                        <span
                                            className={
                                                log.type === "error"
                                                    ? "text-red-400"
                                                    : log.type === "success"
                                                      ? "text-emerald-400"
                                                      : "text-sky-400"
                                            }
                                        >
                                            {formatLogType(log.type)}
                                        </span>
                                        <span
                                            className={
                                                log.type === "error"
                                                    ? "text-red-300"
                                                    : "text-slate-100"
                                            }
                                        >
                                            {log.message}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </SettingsCard>
            </SettingsSection>

            <AlertDialog
                open={Boolean(pendingAction)}
                onOpenChange={(open) => {
                    if (!open) setPendingAction("");
                }}
            >
                <AlertDialogContent className="border-border/80">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Confirm Maintenance Action</AlertDialogTitle>
                        <AlertDialogDescription>
                            {pendingActionData
                                ? `Run ${pendingActionData.label}? This operation may temporarily affect cache behavior until completion.`
                                : "Run this operation?"}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            className="bg-settings-brand text-white hover:bg-settings-brand-deep"
                            onClick={() => {
                                if (!pendingAction) return;
                                runMaintenanceAction(pendingAction);
                            }}
                        >
                            Confirm
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
