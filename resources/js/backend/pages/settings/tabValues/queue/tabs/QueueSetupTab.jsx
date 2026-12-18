import { Play, Save } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import { CopyBlock, Field, Notice, Panel, Select } from "../components/QueueManagerUi";

function SummaryCard({ label, value, detail, tone = "default" }) {
    const toneClasses =
        tone === "success"
            ? "border-emerald-200 bg-emerald-50"
            : tone === "danger"
              ? "border-red-200 bg-red-50"
              : "border-slate-200 bg-slate-50";

    return (
        <div className={`rounded-lg border p-4 ${toneClasses}`}>
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
            </div>
            <div className="mt-1 text-base font-semibold text-slate-900">{value}</div>
            {detail && <div className="mt-1 text-xs text-slate-600">{detail}</div>}
        </div>
    );
}

function WorkerCard({ worker }) {
    const online = worker.status === "online";

    return (
        <div className="rounded-lg border border-slate-200 px-3 py-3">
            <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                        {worker.worker_name?.startsWith("scheduler@")
                            ? "Built-in scheduler worker"
                            : worker.worker_name || "Queue worker"}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-slate-500">
                        {worker.queue_connection || "Default connection"} ·{" "}
                        {(worker.queues || []).join(", ") || "No queues"}
                    </div>
                </div>
                <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${online ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}
                >
                    {online ? "Online" : "Offline"}
                </span>
            </div>
            <div className="mt-2 text-xs text-slate-500">
                Last seen:{" "}
                <span className="font-medium text-slate-700">
                    {formatDateTime(worker.last_seen_at)}
                </span>
            </div>
            {!online && worker.suggested_action && (
                <div className="mt-1 text-xs text-amber-700">{worker.suggested_action}</div>
            )}
        </div>
    );
}

const workerMethods = {
    scheduler: {
        label: "Built-in — Scheduler cron (Recommended)",
        description: "Shared hosting (Hostinger, cPanel, Cloudways): one cron job runs scheduled tasks and sends emails and notifications.",
    },
    supervisor: {
        label: "Supervisor — VPS / cloud server",
        description: "Always-running workers send jobs instantly. The Scheduler cron then runs timed tasks only.",
    },
    cron: {
        label: "Separate worker cron — heavy volume",
        description: "Shared hosting with large campaigns or imports: a second cron job works only the queue.",
    },
};

const fallbackConnectionOptions = [
    { key: "database", label: "Database", available: true, recommended: true },
    { key: "redis", label: "Redis", available: true },
    { key: "sqs", label: "Amazon SQS", available: true },
    { key: "sync", label: "Immediate — No worker required", available: true },
];

export default function QueueSetupTab({
    global,
    setGlobal,
    guide,
    workers,
    hasMoreWorkers,
    loadingMoreWorkers,
    isTesting,
    onLoadMoreWorkers,
    onSave,
    onTest,
}) {
    if (!global) return null;

    const connection = guide?.environment?.connection;
    const requiresWorker = guide?.environment?.worker_required === true;
    const savedWorkerMethod = guide?.environment?.worker_method;
    const workerMethod = global.worker_method;
    const workerMethodChanged = workerMethod !== savedWorkerMethod;
    const isWindows = guide?.environment?.os_family === "Windows";
    const horizon = guide?.horizon || {};
    const onlineWorkers = workers.filter((worker) => worker.status === "online");
    const workerOnline = onlineWorkers.length > 0;
    const commands = guide?.commands || {};
    const connectionOptions = guide?.connection_options?.length
        ? guide.connection_options
        : fallbackConnectionOptions;
    const selectedOption = connectionOptions.find(
        (option) => option.key === global.default_connection
    );
    const selectionAvailable = selectedOption?.available === true;
    const connectionChanged = Boolean(
        connection && global.default_connection && connection !== global.default_connection
    );

    const confirmConnectionChange = () =>
        !connectionChanged ||
        window.confirm(
            "Changing the processing method does not move tasks already waiting in the previous provider. Continue only after those tasks have finished."
        );

    const saveSettings = () => {
        if (selectionAvailable && confirmConnectionChange()) {
            onSave();
        }
    };

    const testSettings = () => {
        if (selectionAvailable && !connectionChanged) {
            onTest();
        }
    };

    return (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.75fr)]">
            <div className="space-y-5">
                <Panel
                    title="Background Processing"
                    action={
                        <Button
                            variant="outline"
                            onClick={testSettings}
                            disabled={isTesting || !selectionAvailable || connectionChanged}
                            title={
                                connectionChanged
                                    ? "Save the processing method before testing it."
                                    : "Test the currently saved processing method without restarting workers."
                            }
                        >
                            <Play />
                            {isTesting ? "Testing..." : "Test Current Setup"}
                        </Button>
                    }
                >
                    <p className="mb-4 text-sm text-slate-600">
                        Workers process waiting background jobs. Scheduler starts timed tasks, including reminders, even in Immediate mode.{" "}
                        <Link to="/admin/settings?tab=scheduler" className="font-medium text-sky-700 hover:underline">
                            Open Scheduler Setup
                        </Link>
                    </p>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div className="w-full max-w-xl flex-1">
                            <Field label="Run Background Tasks Using">
                                <Select
                                    value={global.default_connection}
                                    onChange={(value) =>
                                        setGlobal({ ...global, default_connection: value })
                                    }
                                >
                                    {connectionOptions.map((option) => (
                                        <option key={option.key} value={option.key}>
                                            {option.label}
                                            {option.recommended ? " - Recommended" : ""}
                                            {!option.available ? " - Unavailable" : ""}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            {global.default_connection !== "sync" && (
                                <div className="mt-3">
                                    <Field label="Who Processes the Queue">
                                        <Select
                                            value={workerMethod}
                                            onChange={(value) =>
                                                setGlobal({ ...global, worker_method: value })
                                            }
                                        >
                                            {Object.entries(workerMethods).map(([value, method]) => (
                                                <option key={value} value={value}>
                                                    {method.label}
                                                </option>
                                            ))}
                                        </Select>
                                    </Field>
                                    <p className="mt-1.5 text-xs text-slate-500">
                                        {workerMethods[workerMethod]?.description}
                                    </p>
                                </div>
                            )}
                        </div>
                        <Button
                            className="w-full sm:w-auto"
                            onClick={saveSettings}
                            disabled={!selectionAvailable}
                        >
                            <Save />
                            Save Changes
                        </Button>
                    </div>
                    {selectedOption?.message && (
                        <div className="mt-3 max-w-xl">
                            <Notice
                                type={
                                    !selectedOption.available
                                        ? "danger"
                                        : selectedOption.key === "sync"
                                          ? "warning"
                                          : "info"
                                }
                            >
                                {selectedOption.message}{" "}
                                {selectedOption.available
                                    ? "Provider credentials are managed securely in the server environment."
                                    : "Configure it on the server, then reload this page to check availability again."}
                            </Notice>
                        </div>
                    )}
                    {connectionChanged && (
                        <div className="mt-3 max-w-xl">
                            <Notice type="warning">
                                Save this processing method and restart the worker before testing
                                it.
                            </Notice>
                        </div>
                    )}
                </Panel>

                {guide && (
                    <Panel title="Worker Instructions">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <SummaryCard
                                label="Processing Method"
                                value={connection || "Not detected"}
                                detail="Currently selected method"
                            />
                            <SummaryCard
                                label="Queues"
                                value={(guide?.environment?.queues || []).length || 0}
                                detail={
                                    (guide?.environment?.queues || []).join(", ") ||
                                    "No background queues"
                                }
                            />
                        </div>

                        {!requiresWorker && (
                            <div className="mt-4">
                                <Notice type="info">
                                    No worker is required with the current saved processing settings. Scheduled tasks still need the scheduler.
                                </Notice>
                            </div>
                        )}

                        {requiresWorker && (
                            <div className="mt-5 space-y-5">
                                {workerMethodChanged && (
                                    <Notice type="warning">
                                        Save Changes to switch to "{workerMethods[workerMethod]?.label}". The commands below are for the saved method.
                                    </Notice>
                                )}

                                {savedWorkerMethod === "scheduler" && (
                                    <section>
                                        <Notice type="success">
                                            Built-in: the Scheduler cron works the queue for up to 40 seconds every minute.
                                            Add only this one cron job, every minute. No worker cron or Supervisor is needed.
                                        </Notice>
                                        {!isWindows && commands.scheduler_command && (
                                            <div className="mt-3">
                                                <CopyBlock label="scheduler cron (every minute)" value={commands.scheduler_command} />
                                                <p className="mt-2 text-xs text-slate-500">
                                                    Hosting panels with separate schedule fields: set each field to * and paste this command.
                                                    More hosting options in{" "}
                                                    <Link to="/admin/settings?tab=scheduler" className="font-medium text-sky-700 hover:underline">
                                                        Scheduler Setup
                                                    </Link>
                                                    .
                                                </p>
                                            </div>
                                        )}
                                    </section>
                                )}

                                <details open={isWindows} className="rounded-lg border p-4">
                                    <summary className="cursor-pointer text-sm font-semibold text-slate-900">
                                        Manual Worker — Testing Only
                                    </summary>
                                    <div className="mt-3">
                                        <p className="mb-2 text-xs text-slate-500">
                                            Run once in a terminal, not in Cron Jobs. Exits when the queue is empty
                                            or after its time limit once the current job finishes. Use Ctrl + C to stop manually.
                                        </p>
                                        <CopyBlock label="manual test worker" value={commands.current || ""} />
                                    </div>
                                </details>

                                {!isWindows && savedWorkerMethod === "supervisor" && (
                                    <section className="border-t pt-5">
                                        <div className="mb-2">
                                            <h3 className="text-sm font-semibold text-slate-900">
                                                Supervisor Config
                                            </h3>
                                            <p className="mt-0.5 text-xs text-slate-500">
                                                Keeps a fixed number of workers running after crashes or server restarts.
                                                Start with the generated 2 workers and adjust for server capacity.
                                                Keep the Scheduler cron for timed tasks; it no longer works the queue.
                                            </p>
                                        </div>
                                        <CopyBlock
                                            label="supervisor"
                                            value={guide?.supervisor || ""}
                                        />
                                        {commands.supervisor_start && (
                                            <div className="mt-3">
                                                <p className="mb-2 text-xs text-slate-500">
                                                    After saving the config on a VPS, run these
                                                    commands in SSH:
                                                </p>
                                                <CopyBlock
                                                    label="start supervisor worker"
                                                    value={commands.supervisor_start}
                                                />
                                            </div>
                                        )}
                                    </section>
                                )}

                                {!isWindows && savedWorkerMethod === "cron" && (commands.cloudways || commands.cpanel) && (
                                    <section className="border-t pt-5">
                                        <div className="mb-2">
                                            <h3 className="text-sm font-semibold text-slate-900">
                                                Worker Cron — Every Minute
                                            </h3>
                                            <p className="mt-0.5 text-xs text-slate-500">
                                                Add ONE worker cron, every minute (* * * * *), next to the Scheduler cron.
                                                The lock prevents overlapping runs. Do not copy the manual testing command here.
                                            </p>
                                        </div>
                                        <div className="grid gap-3 md:grid-cols-2">
                                            {commands.cloudways && (
                                                <CopyBlock
                                                    label="Cloudways cron worker"
                                                    value={commands.cloudways}
                                                />
                                            )}
                                            {commands.cpanel && (
                                                <CopyBlock
                                                    label="cPanel cron worker"
                                                    value={commands.cpanel}
                                                />
                                            )}
                                        </div>
                                        <p className="mt-3 text-xs text-slate-500">
                                            If your hosting panel has separate schedule fields, set each field to *
                                            and paste only the command after the five stars. This requires flock and writable storage.
                                            Keep the Scheduler cron enabled too.
                                        </p>
                                    </section>
                                )}

                                {isWindows && (
                                    <Notice type="info">
                                        Windows development environment detected. Use the manual
                                        worker command above locally. Open this page on the Linux
                                        production server to generate its Supervisor and hosting
                                        commands.
                                    </Notice>
                                )}

                                {commands.restart && savedWorkerMethod === "supervisor" && (
                                    <section className="border-t pt-5">
                                        <div className="mb-2">
                                            <h3 className="text-sm font-semibold text-slate-900">
                                                Restart Workers After a System Update
                                            </h3>
                                            <p className="mt-0.5 text-xs text-slate-500">
                                                Run this after updating the application so
                                                background workers use the latest code.
                                            </p>
                                        </div>
                                        <CopyBlock
                                            label="restart queue workers"
                                            value={commands.restart}
                                        />
                                    </section>
                                )}

                                {connection === "redis" && (
                                    <section className="border-t pt-5">
                                        <h3 className="mb-2 text-sm font-semibold text-slate-900">
                                            Horizon
                                        </h3>
                                        <Notice type={horizon.installed ? "success" : "info"}>
                                            {horizon.installed
                                                ? "Laravel Horizon is installed and ready."
                                                : "Laravel Horizon is not installed."}
                                        </Notice>
                                        {horizon.installed && horizon.dashboard_url && (
                                            <a
                                                href={horizon.dashboard_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="mt-3 inline-flex text-sm font-semibold text-sky-700 hover:text-sky-900"
                                            >
                                                Open Horizon dashboard
                                            </a>
                                        )}
                                    </section>
                                )}

                                <section className="border-t pt-5">
                                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                                        Server environment
                                    </h3>
                                    <dl className="grid gap-4 text-sm md:grid-cols-2">
                                        <div>
                                            <dt className="text-xs font-semibold uppercase text-slate-500">
                                                Project path
                                            </dt>
                                            <dd className="mt-1 break-all font-mono text-xs text-slate-800">
                                                {guide?.environment?.project_path || "-"}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-xs font-semibold uppercase text-slate-500">
                                                PHP CLI
                                            </dt>
                                            <dd className="mt-1 break-all font-mono text-xs text-slate-800">
                                                {guide?.environment?.php_cli || "-"}
                                            </dd>
                                        </div>
                                    </dl>
                                </section>
                            </div>
                        )}
                    </Panel>
                )}
            </div>

            {guide && (
                <div className="space-y-5 xl:sticky xl:top-5">
                    <Panel title="Worker Status">
                        <SummaryCard
                            label="Worker Status"
                            value={
                                requiresWorker
                                    ? workerOnline
                                        ? "Online"
                                        : "Offline"
                                    : "Not required"
                            }
                            detail={
                                requiresWorker
                                    ? workerOnline
                                        ? `${onlineWorkers.length} recent worker heartbeat${onlineWorkers.length === 1 ? "" : "s"} shown; this is not a live server process count.`
                                        : "No active worker heartbeat detected."
                                    : "No worker required by the saved settings."
                            }
                            tone={
                                requiresWorker ? (workerOnline ? "success" : "danger") : "default"
                            }
                        />

                        {requiresWorker && (
                            <div className="mt-4 max-h-[90vh] space-y-2 overflow-y-auto pr-1">
                                {workers.length > 0 ? (
                                    workers.map((worker, index) => (
                                        <WorkerCard
                                            key={worker.id || worker.worker_name || index}
                                            worker={worker}
                                        />
                                    ))
                                ) : (
                                    <Notice type="warning">
                                        {savedWorkerMethod === "scheduler"
                                            ? "The built-in worker shows here after the Scheduler cron runs. Check Scheduler Setup."
                                            : "Start the worker using the command shown in Worker Instructions."}
                                    </Notice>
                                )}
                                {hasMoreWorkers && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="w-full"
                                        disabled={loadingMoreWorkers}
                                        onClick={onLoadMoreWorkers}
                                    >
                                        {loadingMoreWorkers ? "Loading..." : "Load more workers"}
                                    </Button>
                                )}
                            </div>
                        )}
                    </Panel>
                </div>
            )}
        </div>
    );
}
