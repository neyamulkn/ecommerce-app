import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Button } from "@backend/components/ui/button";
import { Spinner } from "@backend/components/ui/spinner";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

export default function BackupLogsDrawer({ backup, logs, pagination, loading, onPage, onOpenChange }) {
    const showPagination = Number(pagination?.total || 0) > 15 || Number(pagination?.last_page || 1) > 1;

    return (
        <Dialog open={!!backup} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] w-[min(820px,calc(100vw-2rem))] overflow-y-auto rounded-2xl">
                <DialogHeader>
                    <DialogTitle>Backup logs</DialogTitle>
                    <DialogDescription>{backup?.name}</DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="flex items-center justify-center py-12 text-settings-subtle">
                        <Spinner className="mr-2 h-4 w-4" />
                        Loading logs...
                    </div>
                ) : logs.length ? (
                    <div className="space-y-3">
                        {logs.map((log) => (
                            <div key={log.id} className="rounded-2xl border border-border/70 bg-white p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="rounded-full border border-border/70 px-2.5 py-1 text-xs font-semibold capitalize text-settings-ink">
                                        {log.action}
                                    </span>
                                    <span className="text-xs text-settings-subtle">
                                        {formatDateTime(log.created_at)}
                                    </span>
                                </div>
                                <p className="mt-3 text-sm text-settings-subtle">{log.message}</p>
                                <p className="mt-2 text-xs text-settings-subtle">
                                    By {log.performed_by || "System"} {log.ip_address ? `from ${log.ip_address}` : ""}
                                </p>
                            </div>
                        ))}
                        {showPagination ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-sm text-settings-subtle">
                                <span>
                                    Showing {pagination.from || 0} to {pagination.to || logs.length} of{" "}
                                    {pagination.total || 0} logs
                                </span>
                                <div className="flex items-center gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={pagination.current_page <= 1 || loading}
                                        onClick={() => onPage(pagination.current_page - 1)}
                                    >
                                        Previous
                                    </Button>
                                    <span className="px-2 text-xs font-medium text-settings-ink">
                                        Page {pagination.current_page} / {pagination.last_page}
                                    </span>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={pagination.current_page >= pagination.last_page || loading}
                                        onClick={() => onPage(pagination.current_page + 1)}
                                    >
                                        Next
                                    </Button>
                                </div>
                            </div>
                        ) : null}
                    </div>
                ) : (
                    <div className="py-12 text-center text-sm text-settings-subtle">No logs found.</div>
                )}
            </DialogContent>
        </Dialog>
    );
}
