import { History, Link2Off } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import api from "@backend/api/axios";
import { Button } from "@backend/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@backend/components/ui/card";
import ClipboardCopyButton from "@backend/components/ui/clipboard-copy-button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Spinner } from "@backend/components/ui/spinner";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@backend/components/ui/table";
import { toastNotify } from "@backend/utils/toast";

import CustomerUpdatePanel from "./system-update/CustomerUpdatePanel";
import { formatDate, formatDateTime } from "@backend/utils/adminDateTimeFormat";

const statusTone = {
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    failed: "bg-rose-50 text-rose-700 border-rose-200",
    partial: "bg-amber-50 text-amber-700 border-amber-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    reverted: "bg-slate-50 text-slate-700 border-slate-200",
};

function getErrorMessage(error, fallback) {
    const responseData = error.response?.data;
    const firstError = responseData?.errors ? Object.values(responseData.errors)?.[0]?.[0] : null;

    return firstError || responseData?.message || fallback;
}

function normalizePaginator(paginator) {
    if (!paginator) {
        return { data: [], meta: null };
    }

    if (Array.isArray(paginator)) {
        return { data: paginator, meta: null };
    }

    if (Array.isArray(paginator.data)) {
        return { data: paginator.data, meta: paginator.meta || paginator };
    }

    if (Array.isArray(paginator.data?.data)) {
        return {
            data: paginator.data.data,
            meta: paginator.data.meta || paginator.meta || paginator.data,
        };
    }

    return { data: [], meta: paginator.meta || null };
}

export default function SystemUpdate() {
    const [overview, setOverview] = useState({
        current_version: "1.0.0",
        latest_version: "1.0.0",
        installations: [],
        license: null,
        logs: [],
    });
    const [flash, setFlash] = useState(null);
    const [loadingOverview, setLoadingOverview] = useState(true);
    const [logsPage, setLogsPage] = useState(1);
    const [logsPagination, setLogsPagination] = useState(null);
    const [disconnectOpen, setDisconnectOpen] = useState(false);
    const [disconnectConfirmation, setDisconnectConfirmation] = useState("");
    const [disconnecting, setDisconnecting] = useState(false);
    const licenseKey = overview.license?.key;

    const licenseCopyAction = licenseKey ? (
        <ClipboardCopyButton
            text={licenseKey}
            className="h-6 px-1.5 text-xs font-medium text-settings-subtle hover:text-settings-strong"
            title="Copy your full license key"
            errorMessage="Unable to copy automatically. Select the license key and copy it manually."
        />
    ) : null;

    const loadOverview = useCallback(async () => {
        try {
            setLoadingOverview(true);
            const response = await api.get("/system-update/overview", {
                params: {
                    logs_page: logsPage,
                    per_page: 15,
                },
            });
            const payload = response.data;
            const logPaginator = normalizePaginator(payload.logs);

            setOverview({
                ...payload,
                logs: logPaginator.data,
            });
            setLogsPagination(logPaginator.meta);
        } catch (error) {
            const message = error.response?.data?.message || "Failed to load updater details.";
            setFlash({ type: "error", message });
        } finally {
            setLoadingOverview(false);
        }
    }, [logsPage]);

    useEffect(() => {
        loadOverview();
    }, [loadOverview]);

    const handleDisconnectLicense = async () => {
        if (disconnectConfirmation !== "REMOVE" || disconnecting) return;

        try {
            setDisconnecting(true);
            await api.post("/system-update/license/disconnect", {
                confirmation: "RELEASE",
            });
            window.location.assign("/install/authority?reauthorize=1");
        } catch (error) {
            const message = getErrorMessage(
                error,
                "The license could not be removed from this site. Please try again."
            );
            setFlash({ type: "error", message });
            toastNotify.error(message);
            setDisconnecting(false);
        }
    };

    return (
        <div className="space-y-6">
            {flash && (
                <div
                    className={`rounded-2xl border px-4 py-3 text-sm ${
                        flash.type === "success"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : flash.type === "info"
                              ? "border-sky-200 bg-sky-50 text-sky-700"
                              : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                >
                    {flash.message}
                </div>
            )}

            <CustomerUpdatePanel
                overview={overview}
                loadOverview={loadOverview}
                setFlash={setFlash}
                actions={({ busy }) => (
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            setDisconnectConfirmation("");
                            setDisconnectOpen(true);
                        }}
                        disabled={
                            loadingOverview ||
                            disconnecting ||
                            busy ||
                            overview.license?.status !== "active"
                        }
                        title="Disconnect this site's license so it can be used on another domain"
                        className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                    >
                        <Link2Off className="h-4 w-4" /> Remove license
                    </Button>
                )}
            >
                {({ latestCoreVersion }) =>
                    loadingOverview ? (
                        <div className="flex items-center gap-2 py-5 text-sm text-settings-subtle">
                            <Spinner className="h-4 w-4" /> Loading license...
                        </div>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            <LicenseFact
                                label="Product"
                                value={overview.license?.product || "Licensed product"}
                            />
                            <LicenseFact
                                label="License"
                                value={licenseKey || null}
                                action={licenseCopyAction}
                            />
                            <LicenseFact
                                label="App version"
                                value={`v${overview.current_version}`}
                                detail={
                                    latestCoreVersion
                                        ? `Latest release: v${latestCoreVersion}`
                                        : "Check updates for the latest release"
                                }
                            />
                            <LicenseFact label="Domain" value={overview.license?.domain || "—"} />
                            <LicenseFact
                                label="Expires"
                                value={
                                    overview.license?.expires_at
                                        ? formatDate(overview.license.expires_at)
                                        : "Lifetime"
                                }
                            />

                            <LicenseFact
                                label="Status"
                                value={licenseStatusLabel(overview.license?.status)}
                            />
                        </div>
                    )
                }
            </CustomerUpdatePanel>

            <Card className="border-border/70 bg-settings-surface/95">
                <CardHeader>
                    <div>
                        <CardTitle className="flex items-center gap-2 text-settings-ink">
                            <History className="h-4.5 w-4.5 text-settings-brand" />
                            Update Logs
                        </CardTitle>
                        <CardDescription>
                            See what changed, the result, and when each update finished.
                        </CardDescription>
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Update</TableHead>
                                <TableHead>Version</TableHead>
                                <TableHead>Result</TableHead>
                                <TableHead>Details</TableHead>
                                <TableHead>Time</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loadingOverview ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={5}
                                        className="py-8 text-center text-settings-subtle"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Spinner className="h-4 w-4" />
                                            Loading update logs...
                                        </span>
                                    </TableCell>
                                </TableRow>
                            ) : overview.logs?.length ? (
                                overview.logs.map((log) => (
                                    <TableRow key={log.id}>
                                        <TableCell className="font-medium">
                                            {updateTypeLabel(log)}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap">
                                            {log.metadata?.scope === "components"
                                                ? `Core v${log.current_version} unchanged`
                                                : `v${log.current_version} → v${log.target_version}`}
                                        </TableCell>
                                        <TableCell>
                                            <span
                                                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${
                                                    statusTone[displayUpdateStatus(log)] ||
                                                    "bg-slate-50 text-slate-700 border-slate-200"
                                                }`}
                                            >
                                                {displayUpdateStatus(log)}
                                            </span>
                                        </TableCell>
                                        <TableCell className="max-w-96 whitespace-normal text-sm text-settings-subtle">
                                            <UpdateLogDetails log={log} />
                                        </TableCell>
                                        <TableCell>
                                            {formatDateTime(log.updated_at || log.created_at)}
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell
                                        colSpan={5}
                                        className="py-8 text-center text-settings-subtle"
                                    >
                                        No updates have been logged yet.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                    {logsPagination?.last_page > 1 ? (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-settings-subtle">
                            <span>
                                Showing {logsPagination.from || 0} to{" "}
                                {logsPagination.to || overview.logs.length} of{" "}
                                {logsPagination.total || 0} update logs
                            </span>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={logsPagination.current_page <= 1 || loadingOverview}
                                    onClick={() => setLogsPage(logsPagination.current_page - 1)}
                                >
                                    Previous
                                </Button>
                                <span className="px-2 text-xs font-medium text-settings-ink">
                                    Page {logsPagination.current_page} / {logsPagination.last_page}
                                </span>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={
                                        logsPagination.current_page >= logsPagination.last_page ||
                                        loadingOverview
                                    }
                                    onClick={() => setLogsPage(logsPagination.current_page + 1)}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    ) : null}
                </CardContent>
            </Card>

            <Dialog
                open={disconnectOpen}
                onOpenChange={(open) => !disconnecting && setDisconnectOpen(open)}
            >
                <DialogContent className="w-[min(540px,calc(100vw-2rem))] rounded-2xl">
                    <DialogHeader>
                        <DialogTitle>Remove license from this site?</DialogTitle>
                        <DialogDescription className="leading-6">
                            This disconnects the license from this domain. It does not delete your
                            license or your site’s data.
                        </DialogDescription>
                    </DialogHeader>
                    <LicenseFact
                        label="Your license key"
                        value={licenseKey || null}
                        action={licenseCopyAction}
                        detail={
                            licenseKey
                                ? "Copy and save this key before removing the license."
                                : null
                        }
                    />
                    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                        <p className="font-semibold">What happens next?</p>
                        <ul className="list-disc space-y-2 pl-4 leading-5">
                            <li>This site will pause until you verify a valid license again.</li>
                            <li>
                                Your data and installed modules/add-ons will remain on this server.
                            </li>
                            <li>
                                This domain’s license slot will be freed for use on another domain.
                            </li>
                        </ul>
                    </div>
                    <label className="space-y-2 text-sm font-medium text-settings-ink">
                        Type REMOVE to confirm
                        <input
                            className="mt-2 w-full rounded-lg border border-border bg-white px-3 py-2"
                            value={disconnectConfirmation}
                            onChange={(event) => setDisconnectConfirmation(event.target.value)}
                            autoComplete="off"
                        />
                    </label>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDisconnectOpen(false)}
                            disabled={disconnecting}
                            title="Keep the license connected to this site"
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDisconnectLicense}
                            disabled={disconnectConfirmation !== "REMOVE" || disconnecting}
                            title="Confirm license removal from this site"
                        >
                            {disconnecting ? (
                                <Spinner className="h-4 w-4" />
                            ) : (
                                <Link2Off className="h-4 w-4" />
                            )}
                            {disconnecting ? "Removing..." : "Remove license"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function LicenseFact({ label, value, detail, action }) {
    return (
        <div className="rounded-xl border border-border/70 bg-white/80 p-4">
            <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-settings-subtle">
                    {label}
                </p>
                {action}
            </div>
            <p className="mt-2 break-words select-all text-sm font-semibold text-settings-ink">
                {value}
            </p>
            {detail ? <p className="mt-1 text-xs text-settings-subtle">{detail}</p> : null}
        </div>
    );
}

function licenseStatusLabel(status) {
    return status === "active"
        ? "● Active"
        : status === "disconnected"
          ? "Verification required"
          : "Needs attention";
}

function displayUpdateStatus(log) {
    if (log.rollback_status === "completed") {
        return "reverted";
    }

    const packages = log.metadata?.package_sync;
    const failed = packages?.failed?.length || 0;
    const updated = (packages?.updated?.length || 0) + (packages?.installed?.length || 0);

    return failed > 0 && (log.status === "success" || updated > 0) ? "partial" : log.status;
}

function updateTypeLabel(log) {
    if (log.metadata?.scope === "components") {
        return "Modules, add-ons & themes";
    }

    if (log.type === "manual") {
        return "Manual update";
    }

    const packages = log.metadata?.package_sync;
    const packageChanges =
        (packages?.updated?.length || 0) +
        (packages?.installed?.length || 0) +
        (packages?.failed?.length || 0);

    return packageChanges > 0 ? "Core + components" : "Core update";
}

function UpdateLogDetails({ log }) {
    const packages = log.metadata?.package_sync;
    const updated = [...(packages?.updated || []), ...(packages?.installed || [])];
    const failed = packages?.failed || [];

    return (
        <div className="space-y-1">
            <p>{log.message || "No details available"}</p>
            {updated.length > 0 && (
                <p className="text-xs">
                    Updated: {updated.map((item) => `${item.slug} v${item.version}`).join(", ")}
                </p>
            )}
            {failed.length > 0 && (
                <p className="text-xs text-rose-700">
                    Not updated: {failed.map((item) => item.slug).join(", ")}
                </p>
            )}
        </div>
    );
}
