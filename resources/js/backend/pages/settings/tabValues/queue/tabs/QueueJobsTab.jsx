import { MoreVertical, Play, Settings2, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import { cn } from "@backend/lib/utils";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import { Field, Notice, Panel, Select, SimpleTable } from "../components/QueueManagerUi";

const filters = [
    ["all", "All"],
    ["processing", "Processing"],
    ["completed", "Completed"],
    ["retrying", "Retrying"],
    ["failed", "Failed"],
];

function jobLabel(value) {
    return String(value || "Queue job")
        .split("\\")
        .pop();
}

export default function QueueJobsTab({
    global,
    logs,
    failedJobs,
    onClearAll,
    onDelete,
    onRetry,
    onRetryAll,
}) {
    const [status, setStatus] = useState("all");
    const [retryTarget, setRetryTarget] = useState(null);
    const [retryConnection, setRetryConnection] = useState("");
    const [retryQueue, setRetryQueue] = useState("");
    const [retrying, setRetrying] = useState(false);
    const [retryingJobId, setRetryingJobId] = useState(null);

    const rows = useMemo(() => {
        const failedByUuid = new Map(failedJobs.map((row) => [String(row.uuid || row.id), row]));
        const matchedFailedIds = new Set();

        const logRows = logs.map((row) => {
            const failedJob = failedByUuid.get(String(row.job_uuid || ""));
            if (failedJob) matchedFailedIds.add(String(failedJob.uuid || failedJob.id));

            return {
                ...row,
                row_key: `log-${row.id || row.job_uuid}`,
                failed_job: failedJob,
            };
        });

        const unmatchedFailures = failedJobs
            .filter((row) => !matchedFailedIds.has(String(row.uuid || row.id)))
            .map((row) => ({
                row_key: `failed-${row.uuid || row.id}`,
                status: "failed",
                job_name: "Queued job",
                queue_connection: row.connection,
                queue_name: row.queue,
                attempts: "-",
                error_message: row.exception,
                created_at: row.failed_at,
                failed_job: row,
            }));

        return [...logRows, ...unmatchedFailures];
    }, [failedJobs, logs]);

    const counts = useMemo(
        () =>
            rows.reduce(
                (result, row) => {
                    result.all += 1;
                    result[row.status] = (result[row.status] || 0) + 1;
                    return result;
                },
                { all: 0 }
            ),
        [rows]
    );

    const filteredRows = status === "all" ? rows : rows.filter((row) => row.status === status);
    const workloadLanes = Array.from(
        new Set(["high", "default", "bulk", "low", ...(global?.priority_order || [])])
    );
    const currentConnection = global?.default_connection;

    const openRetryOptions = (failedJob) => {
        setRetryTarget(failedJob);
        setRetryConnection("");
        setRetryQueue("");
    };

    const retryOriginal = async (failedJob) => {
        const id = failedJob.uuid || failedJob.id;
        if (retryingJobId === id) return;

        setRetryingJobId(id);
        try {
            await onRetry(failedJob);
        } finally {
            setRetryingJobId(null);
        }
    };

    const submitRetryOptions = async () => {
        if (!retryTarget || retrying) return;

        setRetrying(true);
        try {
            await onRetry(retryTarget, {
                connection: retryConnection || null,
                queue: retryQueue || null,
            });
            setRetryTarget(null);
        } finally {
            setRetrying(false);
        }
    };

    return (
        <Panel
            title="Job Activity"
            action={
                failedJobs.length > 0 && (
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={onRetryAll}>
                            <Play />
                            Retry Failed Tasks
                        </Button>
                        <Button variant="destructive" onClick={onClearAll}>
                            <Trash2 />
                            Clear Failed Records
                        </Button>
                    </div>
                )
            }
        >
            <div className="mb-4 flex flex-wrap gap-2">
                {filters.map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        onClick={() => setStatus(value)}
                        className={cn(
                            "inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors",
                            status === value
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        )}
                    >
                        {label}
                        <span
                            className={cn(
                                "rounded-full px-1.5 py-0.5 text-xs",
                                status === value ? "bg-white/15" : "bg-slate-100"
                            )}
                        >
                            {counts[value] || 0}
                        </span>
                    </button>
                ))}
            </div>
            <SimpleTable
                columns={[
                    {
                        key: "status",
                        label: "Status",
                        render: (row) => (
                            <span className="capitalize">{row.status || "unknown"}</span>
                        ),
                    },
                    {
                        key: "job_name",
                        label: "Task",
                        render: (row) => (
                            <div>
                                <div className="font-medium text-slate-900">
                                    {jobLabel(row.job_name)}
                                </div>
                                <div className="text-xs text-slate-500">
                                    {row.feature_key || "Background task"}
                                </div>
                            </div>
                        ),
                    },
                    { key: "queue_name", label: "Work Group" },
                    { key: "attempts", label: "Attempts" },
                    {
                        key: "error_message",
                        label: "Result",
                        render: (row) =>
                            String(
                                row.error_message ||
                                    (row.status === "completed" ? "Completed successfully" : "-")
                            ).slice(0, 160),
                    },
                    {
                        key: "created_at",
                        label: "Time",
                        render: (row) => formatDateTime(row.created_at),
                    },
                ]}
                rows={filteredRows}
                renderActions={(row) =>
                    row.failed_job ? (
                        <div className="flex items-center gap-2">
                            <Button
                                size="sm"
                                disabled={
                                    retryingJobId === (row.failed_job.uuid || row.failed_job.id)
                                }
                                onClick={() => retryOriginal(row.failed_job)}
                            >
                                <Play />
                                {retryingJobId === (row.failed_job.uuid || row.failed_job.id)
                                    ? "Retrying..."
                                    : "Retry"}
                            </Button>
                            <DropdownMenu modal={false}>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="outline"
                                        title="More failed job actions"
                                    >
                                        <MoreVertical />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="min-w-48">
                                    <DropdownMenuItem
                                        onClick={() => openRetryOptions(row.failed_job)}
                                    >
                                        <Settings2 />
                                        Retry with options
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                        variant="destructive"
                                        onClick={() => onDelete(row.failed_job)}
                                    >
                                        <Trash2 />
                                        Delete failed job
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    ) : (
                        <span className="text-slate-400">-</span>
                    )
                }
            />

            <Dialog
                open={Boolean(retryTarget)}
                onOpenChange={(open) => !open && setRetryTarget(null)}
            >
                <DialogContent className="w-[min(520px,calc(100vw-2rem))]">
                    <DialogHeader>
                        <DialogTitle>Retry with options</DialogTitle>
                        <DialogDescription>
                            Keep the original route unless its connection or worker is unavailable.
                        </DialogDescription>
                    </DialogHeader>

                    <Notice type="info">
                        Original route: <strong>{retryTarget?.connection || "default"}</strong> /{" "}
                        <strong>{retryTarget?.queue || "default"}</strong>
                    </Notice>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Processing method">
                            <Select value={retryConnection} onChange={setRetryConnection}>
                                <option value="">Keep original</option>
                                {currentConnection &&
                                    currentConnection !== "sync" &&
                                    currentConnection !== retryTarget?.connection && (
                                        <option value={currentConnection}>
                                            Use current: {currentConnection}
                                        </option>
                                    )}
                            </Select>
                        </Field>
                        <Field label="Queue lane">
                            <Select value={retryQueue} onChange={setRetryQueue}>
                                <option value="">Keep original</option>
                                {workloadLanes
                                    .filter((lane) => lane !== retryTarget?.queue)
                                    .map((lane) => (
                                        <option key={lane} value={lane}>
                                            {lane}
                                        </option>
                                    ))}
                            </Select>
                        </Field>
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setRetryTarget(null)}
                            disabled={retrying}
                        >
                            Cancel
                        </Button>
                        <Button type="button" onClick={submitRetryOptions} disabled={retrying}>
                            <Play />
                            {retrying ? "Retrying..." : "Retry job"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Panel>
    );
}
