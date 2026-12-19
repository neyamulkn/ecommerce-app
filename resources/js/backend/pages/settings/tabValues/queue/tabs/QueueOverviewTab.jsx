import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

import { Metric, Notice, Panel, SimpleTable } from "../components/QueueManagerUi";

export default function QueueOverviewTab({ dashboard }) {
    const healthTone =
        dashboard?.health_status === "healthy"
            ? "green"
            : dashboard?.health_status === "critical"
              ? "red"
              : "yellow";

    return (
        <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <Metric label="How Tasks Run" value={dashboard?.global?.default_connection} />
                <Metric
                    label="Waiting Tasks"
                    value={dashboard?.pending_jobs}
                    tone={dashboard?.pending_jobs > 100 ? "yellow" : "slate"}
                />
                <Metric label="Overall Status" value={dashboard?.health_status} tone={healthTone} />
                <Metric
                    label="Needs Attention"
                    value={dashboard?.failed_jobs}
                    tone={dashboard?.failed_jobs ? "red" : "green"}
                />
                <Metric
                    label="Online Workers"
                    value={dashboard?.worker_required ? dashboard?.online_workers : "Not required"}
                    tone={
                        dashboard?.worker_required && !dashboard?.online_workers ? "red" : "green"
                    }
                />
                <Metric label="Being Processed" value={dashboard?.reserved_jobs} />
                <Metric
                    label="Emails Waiting"
                    value={dashboard?.messages?.waiting ?? 0}
                    tone={dashboard?.messages?.waiting > 20 ? "yellow" : "green"}
                />
            </div>
            <Notice type={dashboard?.health_status === "critical" ? "danger" : "info"}>
                {dashboard?.health_message || "Queue status is being checked."}
            </Notice>
            {dashboard?.messages && (
                <Notice type={dashboard.messages.sent_by === "worker" ? "info" : "warning"}>
                    {dashboard.messages.sent_by === "worker"
                        ? "Emails are sent in the background by your worker."
                        : "No cron job or worker is running, so the website sends emails itself after a page loads. They still arrive, but pages can be slower on some servers. Set up the cron job for the best speed."}
                </Notice>
            )}
            <Panel title="Recent Activity">
                <SimpleTable
                    columns={[
                        { key: "status", label: "Status" },
                        { key: "job_name", label: "Task" },
                        { key: "queue_name", label: "Work Group" },
                        {
                            key: "created_at",
                            label: "Created",
                            render: (row) => formatDateTime(row.created_at),
                        },
                    ]}
                    rows={dashboard?.recent_logs || []}
                />
            </Panel>
        </div>
    );
}
