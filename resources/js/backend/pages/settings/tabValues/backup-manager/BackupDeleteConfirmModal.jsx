import { AlertTriangle, Trash2 } from "lucide-react";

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

export default function BackupDeleteConfirmModal({ backup, loading, onOpenChange, onConfirm }) {
    return (
        <Dialog open={!!backup} onOpenChange={onOpenChange}>
            <DialogContent className="w-[min(560px,calc(100vw-2rem))] rounded-2xl">
                <DialogHeader>
                    <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                        <AlertTriangle className="h-5 w-5" />
                    </div>
                    <DialogTitle>Delete backup</DialogTitle>
                    <DialogDescription className="leading-6">
                        Delete {backup?.name}? This removes the backup file and keeps only the audit log history.
                    </DialogDescription>
                </DialogHeader>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                        Cancel
                    </Button>
                    <Button variant="destructive" onClick={onConfirm} disabled={loading || !backup}>
                        {loading ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                        {loading ? "Deleting..." : "Delete Backup"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
