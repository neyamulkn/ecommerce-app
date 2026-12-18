import { Ban, Download, Eye, RotateCcw, Trash2 } from "lucide-react";

import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { Spinner } from "@backend/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@backend/components/ui/table";

import { formatBytes } from "./BackupDashboard";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

const statusTone = {
    success: "bg-emerald-50 text-emerald-700 border-emerald-200",
    failed: "bg-rose-50 text-rose-700 border-rose-200",
    running: "bg-sky-50 text-sky-700 border-sky-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    canceled: "bg-slate-50 text-slate-700 border-slate-200",
};

const progressTone = {
    success: "bg-emerald-500",
    failed: "bg-rose-500",
    running: "bg-sky-500",
    pending: "bg-amber-500",
    canceled: "bg-slate-400",
};

function ActiveStatusCell({ backup, onCancel }) {
    const percent = Math.max(0, Math.min(100, Number(backup.progress_percent || 0)));
    const hasFileCounts = Number(backup.total_files || 0) > 0;
    const isActive = ["pending", "running"].includes(backup.status);

    return (
        <div className="min-w-56 space-y-2">
            <div className="flex items-center gap-2">
                <span
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${
                        statusTone[backup.status] || "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                >
                    {backup.status}
                </span>
                {isActive ? (
                    <Button size="icon-sm" variant="outline" onClick={() => onCancel(backup)}>
                        <Ban className="h-4 w-4" />
                    </Button>
                ) : null}
            </div>

            {isActive ? (
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="max-w-36 truncate text-settings-subtle">{backup.current_step || "-"}</span>
                        <span className="font-semibold text-settings-ink">{percent}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                            className={`h-full rounded-full transition-all duration-500 ${
                                progressTone[backup.status] || "bg-slate-400"
                            }`}
                            style={{ width: `${percent}%` }}
                        />
                    </div>
                    {hasFileCounts ? (
                        <p className="text-[11px] text-settings-subtle">
                            {backup.processed_files || 0} / {backup.total_files} files
                        </p>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

export default function BackupList({
    backups,
    loading,
    filters,
    setFilters,
    pagination,
    onPage,
    onDownload,
    onDelete,
    onCancel,
    onRestore,
    onLogs,
}) {
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title="Backup History"
                fields={[
                    { name: "search", type: "search", placeholder: "Search backups...", showInToolbar: true },
                    { name: "type", type: "select", label: "Type", placeholder: "All types", options: [{ value: "database", label: "Database" }, { value: "files", label: "Files" }, { value: "full", label: "Full" }] },
                    { name: "status", type: "select", label: "Status", placeholder: "All statuses", options: [{ value: "success", label: "Success" }, { value: "failed", label: "Failed" }, { value: "running", label: "Running" }, { value: "pending", label: "Pending" }, { value: "canceled", label: "Canceled" }] },
                ]}
                filters={filters}
                setFilters={setFilters}
                manual={false}
            />
            <div className="data-table-shell overflow-hidden rounded-b-xl border border-border/60 bg-white">
                <div className="overflow-x-auto">
                    <Table className="min-w-[800px]">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Disk</TableHead>
                                <TableHead>Size</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Started</TableHead>
                                <TableHead>By</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-10 text-center text-settings-subtle">
                                        <Spinner className="mr-2 inline h-4 w-4" />
                                        Loading backups...
                                    </TableCell>
                                </TableRow>
                            ) : backups.length ? (
                                backups.map((backup) => (
                                    <TableRow key={backup.id}>
                                        <TableCell className="max-w-64">
                                            <p className="font-medium text-settings-ink">{backup.name}</p>
                                            {backup.app_version ? <p className="text-xs text-settings-subtle">App v{backup.app_version}</p> : null}
                                            {backup.note ? (
                                                <p className="truncate text-xs text-settings-subtle">{backup.note}</p>
                                            ) : null}
                                            {backup.error_message ? (
                                                <p className="truncate text-xs text-rose-600">{backup.error_message}</p>
                                            ) : null}
                                        </TableCell>
                                        <TableCell>{backup.disk}</TableCell>
                                        <TableCell>{formatBytes(backup.size)}</TableCell>
                                        <TableCell>
                                            <ActiveStatusCell backup={backup} onCancel={onCancel} />
                                        </TableCell>
                                        <TableCell>{backup.started_at ? formatDateTime(backup.started_at) : "-"}</TableCell>
                                        <TableCell>{backup.created_by || "System"}</TableCell>
                                        <TableCell>
                                            <div className="flex justify-end gap-2">
                                                <Button size="icon-sm" variant="outline" onClick={() => onLogs(backup)}>
                                                    <Eye className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    size="icon-sm"
                                                    variant="outline"
                                                    onClick={() => onDownload(backup)}
                                                    disabled={backup.status !== "success"}
                                                >
                                                    <Download className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    size="icon-sm"
                                                    variant="outline"
                                                    onClick={() => onRestore(backup)}
                                                    disabled={!backup.can_restore}
                                                    title={backup.restore_issue || "Restore database"}
                                                >
                                                    <RotateCcw className="h-4 w-4" />
                                                </Button>
                                                <Button
                                                    size="icon-sm"
                                                    variant="destructive"
                                                    onClick={() => onDelete(backup)}
                                                    disabled={["pending", "running"].includes(backup.status)}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={7} className="py-10 text-center text-settings-subtle">
                                        No backups found.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>

                <DataTablePagination
                    type="paginate"
                    meta={pagination}
                    page={pagination?.current_page || 1}
                    setPage={onPage}
                    loading={loading}
                    perPage={pagination?.per_page || 15}
                />
            </div>
        </div>
    );
}
