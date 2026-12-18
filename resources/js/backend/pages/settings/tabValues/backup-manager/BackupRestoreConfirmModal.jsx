import { AlertTriangle, RotateCcw } from "lucide-react";

import { Badge } from "@backend/components/ui/badge";
import { Button } from "@backend/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Spinner } from "@backend/components/ui/spinner";

export default function BackupRestoreConfirmModal({ backup, loading, onOpenChange, onConfirm }) {
    return (
        <Dialog open={!!backup} onOpenChange={onOpenChange}>
            <DialogContent className="w-[min(680px,calc(100vw-2rem))] rounded-2xl">
                <DialogHeader>
                    <Badge className="w-fit border-amber-200 bg-amber-50 text-amber-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Restore confirmation
                    </Badge>
                    <DialogTitle>Restore {backup?.name}</DialogTitle>
                    <DialogDescription className="leading-6">
                        Your current database will be replaced with this backup. Changes made after the backup will be lost.
                        We will create a safety backup before restoring.
                    </DialogDescription>
                </DialogHeader>

                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
                    {backup?.restore_issue || "Only backups matching your current app version and installed components can be restored. Keep this page open until the restore completes."}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                        Cancel
                    </Button>
                    <Button variant="destructive" onClick={onConfirm} disabled={loading || !backup?.can_restore}>
                        {loading ? <Spinner className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                        {loading ? "Restoring..." : "Restore database"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
