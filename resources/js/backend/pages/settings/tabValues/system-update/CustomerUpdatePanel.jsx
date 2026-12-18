import { ChevronDown, Download, RefreshCcw, ShieldCheck, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import api from "@backend/api/axios";
import { Button } from "@backend/components/ui/button";
import { Card, CardContent } from "@backend/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Spinner } from "@backend/components/ui/spinner";
import UpdateAvailableNotice from "@backend/components/updates/UpdateAvailableNotice";
import { useUpdateSummary } from "@backend/contexts/UpdateSummaryContext";
import { requestUpdateSummaryCheck } from "@backend/services/updateSummaryService";
import { toastNotify } from "@backend/utils/toast";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

function errorMessage(error, fallback) {
    return error.response?.data?.message || fallback;
}

export default function CustomerUpdatePanel({
    overview,
    loadOverview,
    setFlash,
    actions,
    children,
}) {
    const updateSummary = useUpdateSummary();
    const [checkResult, setCheckResult] = useState(null);
    const [checking, setChecking] = useState(false);
    const [updating, setUpdating] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [updateError, setUpdateError] = useState(null);

    const componentUpdates = checkResult?.component_updates;
    const coreChangelog = checkResult?.next_version
        ? (Array.isArray(checkResult.changelog) ? checkResult.changelog : []).filter(Boolean)
        : [];

    useEffect(() => {
        if (!updating) {
            return undefined;
        }

        const startedAt = Date.now();
        const timer = window.setInterval(() => {
            setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
        }, 1000);

        return () => window.clearInterval(timer);
    }, [updating]);

    const checkUpdates = async () => {
        try {
            setChecking(true);
            setCheckResult(null);
            setFlash(null);
            const { data } = await api.post("/system-update/check");
            setCheckResult(data);
            requestUpdateSummaryCheck({ force: true });
            await loadOverview();
            if (!hasAvailableUpdates(data)) {
                setFlash({
                    type: "info",
                    message: "Your site is up to date. No new updates are available.",
                });
            }
            return data;
        } catch (error) {
            const message = errorMessage(error, "Unable to check for updates.");
            setFlash({ type: "error", message });
            toastNotify.error(message);
            return null;
        } finally {
            setChecking(false);
        }
    };

    const reviewUpdates = async () => {
        if (checking || updating) {
            return;
        }

        const result = checkResult ?? (await checkUpdates());
        if (hasAvailableUpdates(result)) {
            setUpdateError(null);
            setConfirmOpen(true);
        }
    };

    const updateAll = async () => {
        try {
            setElapsedSeconds(0);
            setUpdateError(null);
            setUpdating(true);
            setFlash(null);
            const { data } = await api.post("/system-update/auto");
            requestUpdateSummaryCheck({ force: true });
            const partial = Boolean(data.partial_success);
            setFlash({ type: partial ? "error" : "success", message: data.message });
            if (partial) {
                toastNotify.error(data.message);
            } else {
                toastNotify.success(data.message);
            }
            setConfirmOpen(false);
            setCheckResult(null);
            await loadOverview();
        } catch (error) {
            const message = errorMessage(error, "Update could not be completed.");
            setUpdateError(message);
            setFlash({ type: "error", message });
            toastNotify.error(message);
        } finally {
            setUpdating(false);
        }
    };

    return (
        <>
            <UpdateAvailableNotice
                summary={updateSummary}
                latestCoreVersion={checkResult?.latest_version || overview.latest_version}
                onReview={reviewUpdates}
                checking={checking}
                updating={updating}
            />
            <Card className="overflow-hidden border-border/70 bg-settings-surface/95 py-6">
                <CardContent className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-settings-ink">
                            <Download className="h-5 w-5 text-settings-brand" />
                            License & Updates
                        </h3>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={checkUpdates}
                                disabled={checking || updating}
                                title="Refresh license access and check core and installed component updates"
                            >
                                {checking ? (
                                    <Spinner className="h-4 w-4" />
                                ) : (
                                    <RefreshCcw className="h-4 w-4" />
                                )}
                                {checking ? "Checking..." : "Check updates"}
                            </Button>
                            {typeof actions === "function"
                                ? actions({ busy: checking || updating })
                                : actions}
                        </div>
                    </div>
                    {typeof children === "function"
                        ? children({
                              latestCoreVersion:
                                  checkResult?.latest_version || overview.latest_version,
                          })
                        : children}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4 text-xs text-settings-subtle">
                        <p>
                            Last sync:{" "}
                            {overview.license?.last_sync_at
                                ? formatDateTime(overview.license.last_sync_at * 1000)
                                : "Not yet synced"}
                        </p>
                        {!updateSummary.checked ? (
                            <p role="status" className="flex items-center gap-2">
                                {!updateSummary.unavailable ? <Spinner className="size-4" /> : null}
                                {updateSummary.unavailable
                                    ? "Update availability is temporarily unavailable. Check updates to try again."
                                    : "Checking update availability..."}
                            </p>
                        ) : updateSummary.total === 0 ? (
                            <p>No compatible updates available.</p>
                        ) : null}
                    </div>
                </CardContent>
            </Card>

            <Dialog open={confirmOpen} onOpenChange={(open) => open && setConfirmOpen(true)}>
                <DialogContent
                    className="max-h-[90vh] w-[min(540px,calc(100vw-2rem))] overflow-y-auto rounded-2xl"
                    showCloseButton={false}
                    onInteractOutside={(event) => event.preventDefault()}
                    onEscapeKeyDown={(event) => event.preventDefault()}
                >
                    {!updating && (
                        <button
                            type="button"
                            className="absolute right-4 top-4 rounded-md p-1 text-settings-subtle hover:bg-muted hover:text-settings-ink"
                            onClick={() => setConfirmOpen(false)}
                            aria-label="Close update dialog"
                            title="Close"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}
                    {updating ? (
                        <UpdateWaitingState elapsedSeconds={elapsedSeconds} />
                    ) : (
                        <>
                            <DialogHeader className="pr-6 text-left">
                                <div className="flex items-start gap-3">
                                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-settings-brand">
                                        <ShieldCheck className="size-5" />
                                    </div>
                                    <div className="space-y-1">
                                        <DialogTitle>Review site updates</DialogTitle>
                                        <DialogDescription className="text-sm leading-5">
                                            Review the version changes and release notes before
                                            updating your site.
                                        </DialogDescription>
                                    </div>
                                </div>
                            </DialogHeader>
                            <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-3 text-sm">
                                <p className="text-xs font-semibold text-settings-ink">
                                    Version changes
                                </p>
                                <ul className="space-y-2 text-settings-subtle">
                                    {checkResult?.next_version && (
                                        <li>
                                            App Version: v{overview.current_version} → v
                                            {checkResult.next_version}
                                        </li>
                                    )}
                                    {componentUpdates?.items?.map((item) => (
                                        <li key={`${item.type}:${item.slug}`}>
                                            {item.type === "addon" ? "Add-on" : "Module"}{" "}
                                            {item.name}: v{item.current_version} → v
                                            {item.latest_version}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                            {coreChangelog.length > 0 && (
                                <UpdateReleaseNotes
                                    notes={coreChangelog}
                                    version={checkResult.next_version}
                                />
                            )}
                            {updateError && (
                                <p
                                    role="alert"
                                    className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
                                >
                                    {updateError}
                                </p>
                            )}
                            <DialogFooter>
                                <Button
                                    variant="outline"
                                    onClick={() => setConfirmOpen(false)}
                                    disabled={updating}
                                    title="Close without updating your site"
                                >
                                    Close
                                </Button>
                                <Button
                                    onClick={updateAll}
                                    disabled={updating}
                                    title="Install the updates listed above"
                                >
                                    {updating ? (
                                        <Spinner className="h-4 w-4" />
                                    ) : (
                                        <Download className="h-4 w-4" />
                                    )}
                                    {updating ? "Updating..." : "Update now"}
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}

function hasAvailableUpdates(result) {
    return Boolean(result?.next_version || result?.component_updates?.total);
}

function UpdateReleaseNotes({ notes, version }) {
    const listRef = useRef(null);
    const listId = useId();
    const [hasOverflow, setHasOverflow] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const collapsedHeight = 192;

    useEffect(() => {
        const list = listRef.current;
        if (!list) return undefined;

        const measure = () => setHasOverflow(list.scrollHeight > collapsedHeight);
        const frame = window.requestAnimationFrame(measure);
        const observer = new ResizeObserver(measure);
        observer.observe(list);

        return () => {
            window.cancelAnimationFrame(frame);
            observer.disconnect();
        };
    }, [notes]);

    return (
        <section className="space-y-2 text-sm" aria-label={`Release notes for version ${version}`}>
            <h4 className="font-semibold text-settings-ink">What’s new in v{version}</h4>
            <div className="relative overflow-hidden rounded-xl border border-border/70 bg-white">
                <div
                    id={listId}
                    style={{
                        maxHeight: expanded ? undefined : collapsedHeight,
                        overflow: "hidden",
                    }}
                >
                    <ul
                        ref={listRef}
                        aria-label="Release notes"
                        className="list-disc space-y-2 py-3 pl-7 pr-4 text-settings-subtle"
                    >
                        {notes.map((note, index) => (
                            <li key={`${index}:${note}`} className="break-words leading-5">
                                {note}
                            </li>
                        ))}
                    </ul>
                </div>
                {hasOverflow && !expanded ? (
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-7 rounded-b-xl bg-gradient-to-t from-white to-transparent"
                    />
                ) : null}
            </div>
            {hasOverflow ? (
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-settings-brand hover:text-settings-brand"
                    aria-expanded={expanded}
                    aria-controls={listId}
                    title={expanded ? "Collapse release notes" : "Show all release notes"}
                    onClick={() => setExpanded((current) => !current)}
                >
                    {expanded ? "Show less" : "View full changelog"}
                    <ChevronDown
                        className={`size-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
                    />
                </Button>
            ) : null}
        </section>
    );
}

function UpdateWaitingState({ elapsedSeconds }) {
    const minutes = Math.floor(elapsedSeconds / 60);
    const seconds = String(elapsedSeconds % 60).padStart(2, "0");

    return (
        <div className="space-y-5 py-4 text-center">
            <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
                <div className="absolute inset-0 rounded-full bg-sky-100 motion-safe:animate-pulse" />
                <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white text-settings-brand shadow-sm">
                    <Spinner className="h-7 w-7" />
                </div>
            </div>
            <div className="space-y-2">
                <DialogTitle className="text-xl text-settings-ink">Updating your site</DialogTitle>
                <DialogDescription className="leading-6">
                    Please keep this page open. This may take a few minutes.
                </DialogDescription>
            </div>
            <div className="mx-auto max-w-xs space-y-2">
                <div aria-hidden="true" className="flex justify-center gap-1.5">
                    {[0, 1, 2].map((index) => (
                        <span
                            key={index}
                            className="h-2 w-2 rounded-full bg-settings-brand motion-safe:animate-bounce"
                            style={{ animationDelay: `${index * 150}ms` }}
                        />
                    ))}
                </div>
                <p className="text-xs text-settings-subtle">
                    Time elapsed: {minutes}:{seconds} · Working on your update
                </p>
            </div>
        </div>
    );
}
