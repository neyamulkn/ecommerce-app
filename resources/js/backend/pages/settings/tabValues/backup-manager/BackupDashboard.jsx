import { AlertTriangle, Archive, Clock3, HardDrive, ToggleLeft, ToggleRight } from "lucide-react";

import { Card, CardContent } from "@backend/components/ui/card";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

export function formatBytes(bytes) {
    const value = Number(bytes || 0);

    if (value < 1024) {
        return `${value} B`;
    }

    const units = ["KB", "MB", "GB", "TB"];
    let size = value / 1024;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
        size /= 1024;
        unitIndex += 1;
    }

    return `${size.toFixed(size >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}

export function formatDuration(seconds) {
    if (seconds === null || seconds === undefined) {
        return "Pending";
    }

    if (seconds < 60) {
        return `${seconds}s`;
    }

    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;

    return `${minutes}m ${rest}s`;
}

export default function BackupDashboard({ dashboard, settings }) {
    const cards = [
        {
            label: "Total Backups",
            value: dashboard?.total_backups ?? 0,
            icon: Archive,
        },
        {
            label: "Storage Used",
            value: formatBytes(dashboard?.total_storage_size),
            detail: dashboard?.storage_provider || "local",
            icon: HardDrive,
        },
        {
            label: "Last Backup",
            value: dashboard?.last_backup_at ? formatDateTime(dashboard.last_backup_at) : "Never",
            detail: dashboard?.last_backup_status || "No backups yet",
            icon: Clock3,
        },
        {
            label: "Auto Backup",
            value: settings?.auto_backup_enabled ? "Enabled" : "Disabled",
            detail: settings?.auto_backup_enabled
                ? `${settings.auto_backup_frequency || "daily"} at ${String(settings.auto_backup_time || "02:00").slice(0, 5)}`
                : "Enable in Backup Settings",
            icon: settings?.auto_backup_enabled ? ToggleRight : ToggleLeft,
        },
    ];

    return (
        <div className="space-y-4">
            {dashboard?.failed_backup_alert ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    <span className="inline-flex items-center gap-2 font-semibold">
                        <AlertTriangle className="h-4 w-4" />
                        Failed backup alert
                    </span>
                    <p className="mt-1">{dashboard.failed_backup_alert.message || dashboard.failed_backup_alert.name}</p>
                </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map((card) => {
                    const Icon = card.icon;

                    return (
                        <Card key={card.label} className="border-border/70 bg-white">
                            <CardContent className="flex items-center gap-4 p-4">
                                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-settings-brand-soft/60 text-settings-brand">
                                    <Icon className="h-5 w-5" />
                                </span>
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-settings-subtle">
                                        {card.label}
                                    </p>
                                    <p title={String(card.value)} className="mt-1 truncate text-lg font-semibold text-settings-ink">{card.value}</p>
                                    {card.detail ? <p className="mt-1 text-xs capitalize text-settings-subtle">{card.detail}</p> : null}
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}
