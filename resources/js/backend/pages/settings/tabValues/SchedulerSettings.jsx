import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import queueManagerService from "@backend/services/queueManagerService";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import { CopyBlock, Notice } from "./queue/components/QueueManagerUi";

export default function SchedulerSettings() {
    const [loading, setLoading] = useState(true);
    const [dashboard, setDashboard] = useState(null);
    const [commands, setCommands] = useState({});
    const [environment, setEnvironment] = useState({});
    const [tasks, setTasks] = useState([]);
    const [taskPagination, setTaskPagination] = useState({ currentPage: 1, lastPage: 1, total: 0 });

    const loadScheduler = useCallback(async (page = 1) => {
        setLoading(true);

        try {
            const [dashboardResponse, guideResponse] = await Promise.all([
                queueManagerService.dashboard(),
                queueManagerService.serverGuide({ schedule_page: page, schedule_per_page: 10 }),
            ]);

            setDashboard(dashboardResponse.data?.data || null);
            const guide = guideResponse.data?.data || {};
            setEnvironment(guide.environment || {});
            setTasks(guide.scheduled_tasks?.data || []);
            setTaskPagination({
                currentPage: guide.scheduled_tasks?.meta?.current_page || 1,
                lastPage: guide.scheduled_tasks?.meta?.last_page || 1,
                total: guide.scheduled_tasks?.meta?.total || 0,
            });
            setCommands(guide.commands || {});
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load scheduler status.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadScheduler();
    }, [loadScheduler]);

    const online = dashboard?.scheduler_status === "online";

    return (
        <div className="space-y-5">
            <section className="rounded-lg border bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
                    <div>
                        <h2 className="text-base font-semibold text-slate-900">Scheduler status</h2>
                        <p className="mt-0.5 text-sm text-slate-500">Runs scheduled campaigns, reminders, backups, publishing, and other timed system tasks.</p>
                    </div>
                    <Button type="button" variant="outline" onClick={() => loadScheduler(taskPagination.currentPage)} disabled={loading} title="Refresh scheduler status">
                        <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
                    </Button>
                </div>

                <div className="p-5">
                    {loading ? (
                        <div className="h-24 animate-pulse rounded-lg bg-slate-100" />
                    ) : (
                        <div className="space-y-4">
                            <Notice type={online ? "success" : "warning"}>
                                {online
                                    ? "Recent scheduler activity detected. Check individual task logs if a task does not run."
                                    : "Scheduler activity was not detected. Add or verify the server command below, wait one minute, then refresh."}
                            </Notice>

                            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                <StatusItem
                                    label="Status"
                                    value={online ? "Running" : "Not detected"}
                                    detail={schedulerModeLabels[dashboard?.scheduler_mode]}
                                    healthy={online}
                                />
                                <StatusItem
                                    label="Last activity"
                                    value={dashboard?.last_scheduler_heartbeat ? formatDateTime(dashboard.last_scheduler_heartbeat) : "No activity yet"}
                                />
                                <StatusItem
                                    label="Scheduled tasks"
                                    value={`${environment.scheduled_tasks ?? 0} registered`}
                                    detail={environment.scheduler_frequency || "Every minute"}
                                />
                                <StatusItem label="Timezone" value={environment.timezone || "UTC"} />
                            </div>
                        </div>
                    )}
                </div>
            </section>

            <ServerCronSetup commands={commands} environment={environment} />

            <section className="rounded-lg border bg-white shadow-sm">
                <div className="border-b px-5 py-4">
                    <h2 className="text-base font-semibold text-slate-900">Scheduled tasks</h2>
                    <p className="mt-0.5 text-sm text-slate-500">Registered tasks are managed by the system and shown here for reference.</p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                            <tr>
                                <th className="px-5 py-3 font-semibold">Task</th>
                                <th className="px-5 py-3 font-semibold">Schedule</th>
                                <th className="px-5 py-3 font-semibold">Next run</th>
                                <th className="px-5 py-3 font-semibold">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {tasks.map((task, index) => (
                                <tr key={`${task.command}-${task.expression}-${index}`}>
                                    <td className="px-5 py-3">
                                        <p className="font-medium text-slate-900">{task.name}</p>
                                        <p className="mt-0.5 font-mono text-xs text-slate-500">{task.command}</p>
                                    </td>
                                    <td className="px-5 py-3 text-slate-700">{task.schedule}</td>
                                    <td className="px-5 py-3 text-slate-700">{formatDateTime(task.next_run_at)}</td>
                                    <td className="px-5 py-3">
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${task.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                                            {task.status === "active" ? "Active" : "Inactive"}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                            {!loading && tasks.length === 0 && (
                                <tr>
                                    <td colSpan="4" className="px-5 py-10 text-center text-slate-500">No scheduled tasks are registered.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {taskPagination.total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3">
                        <p className="text-xs text-slate-500">
                            {taskPagination.total} tasks · Page {taskPagination.currentPage} of {taskPagination.lastPage}
                        </p>
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={loading || taskPagination.currentPage <= 1}
                                onClick={() => loadScheduler(taskPagination.currentPage - 1)}
                            >
                                Previous
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={loading || taskPagination.currentPage >= taskPagination.lastPage}
                                onClick={() => loadScheduler(taskPagination.currentPage + 1)}
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                )}
            </section>

        </div>
    );
}

const schedulerModeLabels = {
    process: "Tasks run as separate processes",
    in_process: "Tasks run in one process (proc_open is disabled)",
};

const hostingProfiles = {
    local: {
        label: "Local Development",
        commandKey: "scheduler_work",
        instruction: "Run this in a terminal and keep the terminal open while developing locally.",
    },
    vps: {
        label: "VPS / Linux",
        commandKey: "scheduler",
        instruction: "Open the server terminal, run crontab -e, and add the full line.",
    },
    cpanel: {
        label: "cPanel",
        commandKey: "scheduler_command",
        instruction: "Open Cron Jobs, select Once Per Minute, and paste the command below into Command.",
    },
    hostinger: {
        label: "Hostinger hPanel",
        commandKey: "scheduler_command",
        instruction: "Open Advanced → Cron Jobs, set it to run every minute, and paste this command.",
    },
    cloudways: {
        label: "Cloudways",
        commandKey: "scheduler_command",
        instruction: "Open Application Management → Cron Job Management, add a Basic cron job, and paste this command.",
    },
};

function ServerCronSetup({ commands, environment }) {
    const [hosting, setHosting] = useState("vps");
    const isLocal = environment?.app_environment === "local";

    useEffect(() => {
        setHosting(isLocal ? "local" : "vps");
    }, [isLocal]);

    const profile = hostingProfiles[hosting];
    const command = commands[profile.commandKey];
    const requiresProductionServer = isLocal && hosting !== "local";
    const availableProfiles = Object.entries(hostingProfiles).filter(([value]) => isLocal || value !== "local");

    return (
        <section className="rounded-lg border bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Scheduler setup</h2>
            <p className="mt-1 text-sm text-slate-500">Select your environment to get the correct scheduler command.</p>
            <p className="mt-2 text-sm text-slate-600">
                Scheduler starts tasks when they are due. Queue workers process waiting background jobs.{" "}
                <Link to="/admin/settings?tab=queue&queueTab=setup" className="font-medium text-sky-700 hover:underline">
                    Open Worker Setup
                </Link>
            </p>

            <div className="mt-4 max-w-md">
                <label className="text-sm font-medium text-slate-700" htmlFor="scheduler-hosting">Hosting environment</label>
                <select
                    id="scheduler-hosting"
                    value={hosting}
                    onChange={(event) => setHosting(event.target.value)}
                    className="mt-1.5 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-sky-500"
                >
                    {availableProfiles.map(([value, item]) => (
                        <option key={value} value={value}>{item.label}</option>
                    ))}
                </select>
            </div>

            <p className="mt-3 text-sm text-slate-600">{profile.instruction}</p>
            <p className="mt-2 text-xs text-slate-500">
                {hosting === "local"
                    ? "Run one scheduler terminal per project. Do not add schedule:work to cron."
                    : "Add one scheduler cron entry only. The lock prevents overlapping runs on this server; flock and writable storage are required."}
            </p>

            {environment?.worker_required && (
                <div className="mt-4">
                    {environment.scheduler_worker ? (
                        <Notice type="info">
                            This one cron also sends emails, notifications, and other background jobs: after its tasks it works the queue for up to 40 seconds every minute.
                            No separate worker cron is needed. On a VPS with Supervisor, choose Supervisor in{" "}
                            <Link to="/admin/settings?tab=queue&queueTab=setup" className="font-medium underline">Worker Setup</Link>.
                        </Notice>
                    ) : (
                        <Notice type="info">
                            Background jobs are processed by {environment.worker_method === "cron" ? "a separate worker cron" : "Supervisor"}, as chosen in{" "}
                            <Link to="/admin/settings?tab=queue&queueTab=setup" className="font-medium underline">Worker Setup</Link>.
                            This cron runs timed tasks only.
                        </Notice>
                    )}
                </div>
            )}

            <div className="mt-4">
                {requiresProductionServer
                    ? <Notice type="warning">Open this page on the live server to generate a command with its actual PHP and project paths.</Notice>
                    : command
                        ? <CopyBlock label={`${profile.label} scheduler`} value={command} />
                        : <Notice type="warning">The scheduler command could not be generated for this server.</Notice>}
            </div>
        </section>
    );
}

function StatusItem({ label, value, detail, healthy = false }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className={`mt-1 text-sm font-semibold ${healthy ? "text-emerald-700" : "text-slate-900"}`}>{value}</p>
            {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
        </div>
    );
}
