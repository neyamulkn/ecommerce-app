import { Activity, ListRestart, RefreshCw, Server } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { cn } from "@backend/lib/utils";
import queueApi from "@backend/services/queueManagerService";

import { Notice, Panel } from "./components/QueueManagerUi";
import QueueJobsTab from "./tabs/QueueJobsTab";
import QueueOverviewTab from "./tabs/QueueOverviewTab";
import QueueSetupTab from "./tabs/QueueSetupTab";

const tabs = [
    ["dashboard", "Status", Activity],
    ["setup", "Worker Setup", Server],
    ["jobs", "Job Activity", ListRestart],
];

function dataOf(response, fallback = null) {
    return response?.data?.data ?? fallback;
}

function paginatedRows(response) {
    const data = dataOf(response, []);

    if (Array.isArray(data)) {
        return data;
    }

    return data?.data || [];
}

export default function QueueSettings() {
    const [searchParams, setSearchParams] = useSearchParams();
    const tabKey = "queueTab";
    const requestedTab = searchParams.get(tabKey);
    const defaultTab = "dashboard";
    const validTab = tabs.some(([key]) => key === requestedTab) ? requestedTab : defaultTab;
    const activeTab = validTab;
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [dashboard, setDashboard] = useState(null);
    const [global, setGlobal] = useState(null);
    const [failedJobs, setFailedJobs] = useState([]);
    const [logs, setLogs] = useState([]);
    const [workers, setWorkers] = useState([]);
    const [workerPagination, setWorkerPagination] = useState({ currentPage: 1, lastPage: 1 });
    const [loadingMoreWorkers, setLoadingMoreWorkers] = useState(false);
    const [guide, setGuide] = useState(null);
    const [queueTest, setQueueTest] = useState(null);
    const [queueTestModalOpen, setQueueTestModalOpen] = useState(false);

    const setApiMessage = (response, fallback) => setMessage(response?.data?.message || fallback);

    const selectTab = (tab) => {
        setSearchParams((current) => {
            const next = new URLSearchParams(current);
            next.set(tabKey, tab);
            return next;
        }, { replace: true });
    };

    const loadTab = useCallback(async (tab) => {
        setLoading(true);
        setMessage("");
        try {
            if (tab === "dashboard") setDashboard(dataOf(await queueApi.dashboard(), {}));
            if (tab === "setup") {
                const [globalResponse, guideResponse, workerResponse] = await Promise.all([
                    queueApi.globalSettings(),
                    queueApi.serverGuide(),
                    queueApi.workers(),
                ]);
                setGlobal(dataOf(globalResponse, {}));
                setGuide(dataOf(guideResponse, {}));
                const workerPage = dataOf(workerResponse, {});
                setWorkers(workerPage?.data || []);
                setWorkerPagination({
                    currentPage: workerPage?.current_page || 1,
                    lastPage: workerPage?.last_page || 1,
                });
            }

            if (tab === "jobs") {
                const [failedResponse, logsResponse, globalResponse] = await Promise.all([
                    queueApi.failedJobs({ per_page: 50 }),
                    queueApi.jobLogs({ per_page: 50 }),
                    queueApi.globalSettings(),
                ]);
                setFailedJobs(paginatedRows(failedResponse));
                setLogs(paginatedRows(logsResponse));
                setGlobal(dataOf(globalResponse, {}));
            }
        } catch (error) {
            setMessage(
                error.response?.data?.message || "Unable to load background job information."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    const loadMoreWorkers = async () => {
        if (loadingMoreWorkers || workerPagination.currentPage >= workerPagination.lastPage) return;

        setLoadingMoreWorkers(true);
        try {
            const response = await queueApi.workers({ page: workerPagination.currentPage + 1 });
            const workerPage = dataOf(response, {});
            setWorkers((current) => [...current, ...(workerPage?.data || [])]);
            setWorkerPagination({
                currentPage: workerPage?.current_page || workerPagination.currentPage + 1,
                lastPage: workerPage?.last_page || workerPagination.lastPage,
            });
        } catch (error) {
            setMessage(error.response?.data?.message || "Unable to load more workers.");
        } finally {
            setLoadingMoreWorkers(false);
        }
    };

    useEffect(() => {
        loadTab(activeTab);
    }, [activeTab, loadTab]);

    useEffect(() => {
        if (requestedTab && !tabs.some(([key]) => key === requestedTab)) {
            setSearchParams((current) => {
                const next = new URLSearchParams(current);
                next.set(tabKey, defaultTab);
                return next;
            }, { replace: true });
        }
    }, [defaultTab, requestedTab, setSearchParams, tabKey]);

    const globalPayload = () => ({
        ...global,
        is_enabled: true,
        priority_order: Array.isArray(global.priority_order)
            ? global.priority_order
            : String(global.priority_order || "high,default,bulk,low")
                  .split(",")
                  .map((item) => item.trim()),
    });

    const persistGlobal = async () => {
        const response = await queueApi.updateGlobalSettings({
            ...globalPayload(),
        });
        setGlobal(dataOf(response, global));

        try {
            setGuide(dataOf(await queueApi.serverGuide(), {}));
        } catch {
            setGuide(null);
        }

        return response;
    };

    const saveGlobal = async () => {
        try {
            const response = await persistGlobal();
            setApiMessage(response, "Processing method saved.");
        } catch (error) {
            const errors = error.response?.data?.errors;
            const firstError = errors ? Object.values(errors).flat()[0] : null;
            setMessage(
                firstError ||
                    error.response?.data?.message ||
                    "The processing method could not be saved."
            );
        }
    };

    const runQueueTest = async () => {
        setQueueTest({
            status: "checking",
            message: "Dispatching a safe test job…",
        });

        try {
            let result = dataOf(await queueApi.testJob(), {});
            setQueueTest(result);

            for (let attempt = 0; attempt < 10 && !result.is_terminal; attempt += 1) {
                await new Promise((resolve) => setTimeout(resolve, 1000));
                result = dataOf(await queueApi.testJobStatus(result.test_run_id), result);
                setQueueTest(result);
            }

            if (!result.is_terminal) {
                setQueueTest({
                    ...result,
                    status: "waiting",
                    message:
                        "The job is queued, but no worker response has been received yet. Check the worker setup below.",
                });
            }
        } catch (error) {
            const result = dataOf(error.response, null);
            const errors = error.response?.data?.errors;
            const firstError = errors ? Object.values(errors).flat()[0] : null;
            setQueueTest(
                result || {
                    status: "failed",
                    message:
                        firstError || error.response?.data?.message || "Queue setup test failed.",
                }
            );
        }
    };

    const startQueueTest = () => {
        setQueueTestModalOpen(true);
        runQueueTest();
    };

    const retryAllFailedJobs = async () => {
        const response = await queueApi.retryAllFailedJobs();
        await loadTab("jobs");
        setApiMessage(response, "Retry requested.");
    };

    const clearFailedJobs = async () => {
        if (!confirm("Clear all failed jobs?")) return;

        const response = await queueApi.flushFailedJobs();
        await loadTab("jobs");
        setApiMessage(response, "Failed jobs cleared.");
    };

    const retryFailedJob = async (row, options = {}) => {
        const response = await queueApi.retryFailedJob(row.uuid || row.id, options);
        await loadTab("jobs");
        setApiMessage(response, "Retry requested.");
    };

    const deleteFailedJob = async (row) => {
        const response = await queueApi.deleteFailedJob(row.uuid || row.id);
        await loadTab("jobs");
        setApiMessage(response, "Failed job deleted.");
    };

    const content = {
        dashboard: () => <QueueOverviewTab dashboard={dashboard} />,
        setup: () => (
            <QueueSetupTab
                global={global}
                setGlobal={setGlobal}
                guide={guide}
                workers={workers}
                hasMoreWorkers={workerPagination.currentPage < workerPagination.lastPage}
                loadingMoreWorkers={loadingMoreWorkers}
                isTesting={queueTest?.status === "checking"}
                onLoadMoreWorkers={loadMoreWorkers}
                onSave={saveGlobal}
                onTest={startQueueTest}
            />
        ),
        jobs: () => (
            <QueueJobsTab
                global={global}
                logs={logs}
                failedJobs={failedJobs}
                onClearAll={clearFailedJobs}
                onDelete={deleteFailedJob}
                onRetry={retryFailedJob}
                onRetryAll={retryAllFailedJobs}
            />
        ),
    };

    return (
        <div className="min-w-0">
            <div className="mx-auto max-w-370 space-y-5">
                <div className="flex justify-end">
                    <Button variant="outline" title="Refresh background jobs" onClick={() => loadTab(activeTab)} disabled={loading}>
                        <RefreshCw />
                        Refresh
                    </Button>
                </div>
                <div className="flex gap-2 overflow-x-auto rounded-lg border bg-white p-2">
                    {tabs.map(([key, label, Icon]) => (
                        <button
                            key={key}
                            type="button"
                            title={label}
                            onClick={() => selectTab(key)}
                            className={cn(
                                "flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium",
                                activeTab === key
                                    ? "bg-slate-900 text-white"
                                    : "text-slate-600 hover:bg-slate-100"
                            )}
                        >
                            <Icon className="h-4 w-4" />
                            {label}
                        </button>
                    ))}
                </div>
                {message && <Notice>{message}</Notice>}
                {loading ? (
                    <Panel title="Loading">
                        <div className="h-24 animate-pulse rounded-lg bg-slate-100" />
                    </Panel>
                ) : (
                    content[activeTab]?.()
                )}
            </div>
            <Dialog open={queueTestModalOpen} onOpenChange={setQueueTestModalOpen}>
                <DialogContent className="w-[min(520px,calc(100vw-2rem))]">
                    <DialogHeader>
                        <DialogTitle>Setup Test Result</DialogTitle>
                        <DialogDescription>
                            The current settings are saved before this harmless test task is
                            dispatched.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3 text-sm">
                            <div className="rounded-lg bg-slate-50 p-3">
                                <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                                    Processing Method
                                </div>
                                <div className="mt-1 font-semibold text-slate-900">
                                    {queueTest?.connection || global?.default_connection || "—"}
                                </div>
                            </div>
                            <div className="rounded-lg bg-slate-50 p-3">
                                <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                                    Work Group
                                </div>
                                <div className="mt-1 font-semibold text-slate-900">
                                    {queueTest?.queue || global?.default_queue || "—"}
                                </div>
                            </div>
                        </div>
                        <Notice
                            type={
                                queueTest?.status === "working"
                                    ? "success"
                                    : queueTest?.status === "failed"
                                      ? "danger"
                                      : queueTest?.status === "waiting" ||
                                          queueTest?.status === "sync_only"
                                        ? "warning"
                                        : "info"
                            }
                        >
                            <div className="flex items-start gap-2">
                                {queueTest?.status === "checking" && (
                                    <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
                                )}
                                <div>
                                    <div className="font-semibold">
                                        {queueTest?.status === "working"
                                            ? "Queue working"
                                            : queueTest?.status === "sync_only"
                                              ? "Sync-only result"
                                              : queueTest?.status === "failed"
                                                ? "Test failed"
                                                : queueTest?.status === "waiting"
                                                  ? "Waiting for worker"
                                                  : "Checking queue"}
                                    </div>
                                    <div className="mt-1">
                                        {queueTest?.message || "Preparing queue test…"}
                                    </div>
                                </div>
                            </div>
                        </Notice>
                    </div>
                    <DialogFooter>
                        {queueTest && queueTest.status !== "checking" && (
                            <Button variant="outline" onClick={runQueueTest}>
                                <RefreshCw />
                                Run Again
                            </Button>
                        )}
                        <Button onClick={() => setQueueTestModalOpen(false)}>Close</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
