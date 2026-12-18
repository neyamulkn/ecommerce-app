import { Archive, Settings } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import api from "@backend/api/axios";
import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";

import BackupCancelConfirmModal from "./backup-manager/BackupCancelConfirmModal";
import BackupCreateModal from "./backup-manager/BackupCreateModal";
import BackupDashboard from "./backup-manager/BackupDashboard";
import BackupDeleteConfirmModal from "./backup-manager/BackupDeleteConfirmModal";
import BackupList from "./backup-manager/BackupList";
import BackupLogsDrawer from "./backup-manager/BackupLogsDrawer";
import BackupRestoreConfirmModal from "./backup-manager/BackupRestoreConfirmModal";
import BackupSettings from "./backup-manager/BackupSettings";

const defaultSettings = {
    auto_backup_enabled: false,
    auto_backup_type: "database",
    auto_backup_frequency: "daily",
    auto_backup_time: "02:00",
    backup_disk: "local",
    retention_limit: 10,
    auto_delete_old_backups: true,
    backup_before_update: true,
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
        return { data: paginator.data.data, meta: paginator.data.meta || paginator.meta || paginator.data };
    }

    return { data: [], meta: paginator.meta || null };
}

export default function BackupManager() {
    const [dashboard, setDashboard] = useState(null);
    const [backups, setBackups] = useState([]);
    const [pagination, setPagination] = useState(null);
    const [settings, setSettings] = useState(defaultSettings);
    const [filters, setFilters] = useState({ search: "", type: "", status: "" });
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [savingSettings, setSavingSettings] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [createOpen, setCreateOpen] = useState(false);
    const [restoreBackup, setRestoreBackup] = useState(null);
    const [restoring, setRestoring] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [cancelTarget, setCancelTarget] = useState(null);
    const [canceling, setCanceling] = useState(false);
    const [logsBackup, setLogsBackup] = useState(null);
    const [logs, setLogs] = useState([]);
    const [logsPagination, setLogsPagination] = useState(null);
    const [logsLoading, setLogsLoading] = useState(false);

    const loadBackups = useCallback(async () => {
        try {
            setLoading(true);
            const response = await api.get("/backups", {
                params: {
                    page,
                    search: filters.search || undefined,
                    type: filters.type || undefined,
                    status: filters.status || undefined,
                },
            });
            const payload = response.data.data;
            const backupPaginator = normalizePaginator(payload.backups);
            setDashboard(payload.dashboard);
            setBackups(backupPaginator.data);
            setPagination(backupPaginator.meta);
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to load backups."));
        } finally {
            setLoading(false);
        }
    }, [filters.search, filters.status, filters.type, page]);

    const loadSettings = useCallback(async () => {
        try {
            const response = await api.get("/backup-settings");
            setSettings({ ...defaultSettings, ...response.data.data });
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to load backup settings."));
        }
    }, []);

    const refreshActiveBackups = useCallback(async (activeBackupIds) => {
        if (!activeBackupIds.length) {
            return;
        }

        try {
            const responses = await Promise.all(
                activeBackupIds.map((backupId) => api.get(`/backups/${backupId}`)),
            );
            const updates = responses
                .map((response) => response.data.data)
                .filter(Boolean);

            setBackups((currentBackups) =>
                currentBackups.map((backup) => updates.find((update) => update.id === backup.id) || backup),
            );
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to refresh backup progress."));
        }
    }, []);

    useEffect(() => {
        loadBackups();
    }, [loadBackups]);

    useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    useEffect(() => {
        setPage(1);
    }, [filters.search, filters.status, filters.type]);

    useEffect(() => {
        const activeBackupIds = backups
            .filter((backup) => ["pending", "running"].includes(backup.status))
            .map((backup) => backup.id);

        if (!activeBackupIds.length) {
            return undefined;
        }

        const intervalId = window.setInterval(() => {
            refreshActiveBackups(activeBackupIds);
        }, 5000);

        return () => window.clearInterval(intervalId);
    }, [backups, refreshActiveBackups]);

    const createBackup = async (payload) => {
        try {
            setCreating(true);
            const response = await api.post("/backups", payload);
            const backup = response.data.data?.backup || response.data.data;
            toastNotify.success(response.data.message);
            setCreateOpen(false);

            if (response.data.data?.download_ready && backup?.id) {
                await downloadBackup(backup);
                return;
            }

            await loadBackups();
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Backup failed."));
        } finally {
            setCreating(false);
        }
    };

    const saveSettings = async () => {
        try {
            setSavingSettings(true);
            const payload = {
                ...settings,
                auto_backup_type: "database",
                auto_backup_time: String(settings.auto_backup_time || "02:00").slice(0, 5),
            };
            const response = await api.put("/backup-settings", payload);
            setSettings({ ...defaultSettings, ...response.data.data });
            toastNotify.success(response.data.message);
            setSettingsOpen(false);
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to save backup settings."));
        } finally {
            setSavingSettings(false);
        }
    };

    const downloadBackup = async (backup) => {
        try {
            const response = await api.get(`/backups/${backup.id}/download`, { responseType: "blob" });
            const url = URL.createObjectURL(response.data);
            const link = document.createElement("a");
            link.href = url;
            link.download = backup.path || backup.name;
            link.click();
            URL.revokeObjectURL(url);
            await loadBackups();
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to download backup."));
        }
    };

    const deleteSelectedBackup = async () => {
        if (!deleteTarget) {
            return;
        }

        try {
            setDeleting(true);
            const response = await api.delete(`/backups/${deleteTarget.id}`);
            toastNotify.success(response.data.message);
            setDeleteTarget(null);
            await loadBackups();
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to delete backup."));
        } finally {
            setDeleting(false);
        }
    };

    const cancelSelectedBackup = async () => {
        if (!cancelTarget) {
            return;
        }

        try {
            setCanceling(true);
            const response = await api.post(`/backups/${cancelTarget.id}/cancel`);
            const updatedBackup = response.data.data;
            toastNotify.success(response.data.message);
            setBackups((currentBackups) =>
                currentBackups.map((backup) => (backup.id === updatedBackup.id ? updatedBackup : backup)),
            );
            setCancelTarget(null);
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to cancel backup."));
        } finally {
            setCanceling(false);
        }
    };

    const restoreSelectedBackup = async () => {
        if (!restoreBackup) {
            return;
        }

        try {
            setRestoring(true);
            const response = await api.post(`/backups/${restoreBackup.id}/restore`, { confirm: true });
            toastNotify.success(response.data.message);
            setRestoreBackup(null);
            await loadBackups();
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to restore backup."));
        } finally {
            setRestoring(false);
        }
    };

    const loadLogs = async (backup, nextPage = 1) => {
        try {
            setLogsBackup(backup);
            setLogsLoading(true);
            const response = await api.get(`/backups/${backup.id}/logs`, {
                params: {
                    page: nextPage,
                    per_page: 15,
                },
            });
            const logPaginator = normalizePaginator(response.data.data);
            setLogs(logPaginator.data);
            setLogsPagination(logPaginator.meta);
        } catch (error) {
            toastNotify.error(getErrorMessage(error, "Unable to load backup logs."));
        } finally {
            setLogsLoading(false);
        }
    };

    const openLogs = async (backup) => {
        await loadLogs(backup, 1);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-2xl font-semibold tracking-tight text-settings-ink">Database Backups</h2>
                    <p className="mt-1 text-sm text-settings-subtle">
                        Protect your database with private backups. Use hosting or cPanel backups for website files and uploads.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" title="Configure database backups" onClick={() => setSettingsOpen(true)}>
                        <Settings className="h-4 w-4" />
                        Backup Settings
                    </Button>
                    <Button onClick={() => setCreateOpen(true)}>
                        <Archive className="h-4 w-4" />
                        Create Backup
                    </Button>
                </div>
            </div>

            <BackupDashboard dashboard={dashboard} settings={settings} />

            <BackupList
                backups={backups}
                loading={loading}
                filters={filters}
                setFilters={setFilters}
                pagination={pagination}
                onPage={setPage}
                onDownload={downloadBackup}
                onDelete={setDeleteTarget}
                onCancel={setCancelTarget}
                onRestore={setRestoreBackup}
                onLogs={openLogs}
            />

            <BackupSettings
                open={settingsOpen}
                onOpenChange={(open) => !savingSettings && setSettingsOpen(open)}
                settings={settings}
                setSettings={setSettings}
                loading={savingSettings}
                onSave={saveSettings}
            />

            <BackupCreateModal
                open={createOpen}
                loading={creating}
                onOpenChange={setCreateOpen}
                onSubmit={createBackup}
            />

            <BackupRestoreConfirmModal
                backup={restoreBackup}
                loading={restoring}
                onOpenChange={(open) => !open && !restoring && setRestoreBackup(null)}
                onConfirm={restoreSelectedBackup}
            />

            <BackupDeleteConfirmModal
                backup={deleteTarget}
                loading={deleting}
                onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}
                onConfirm={deleteSelectedBackup}
            />

            <BackupCancelConfirmModal
                backup={cancelTarget}
                loading={canceling}
                onOpenChange={(open) => !open && !canceling && setCancelTarget(null)}
                onConfirm={cancelSelectedBackup}
            />

            <BackupLogsDrawer
                backup={logsBackup}
                logs={logs}
                pagination={logsPagination}
                loading={logsLoading}
                onPage={(nextPage) => loadLogs(logsBackup, nextPage)}
                onOpenChange={(open) => {
                    if (!open) {
                        setLogsBackup(null);
                        setLogs([]);
                        setLogsPagination(null);
                    }
                }}
            />
        </div>
    );
}
