import { Ban } from "lucide-react";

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

export default function BackupCancelConfirmModal({ backup, loading, onOpenChange, onConfirm }) {
    return (
        <Dialog open={!!backup} onOpenChange={onOpenChange}>
            <DialogContent className="w-[min(560px,calc(100vw-2rem))] rounded-2xl">
                <DialogHeader>
                    <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                        <Ban className="h-5 w-5" />
                    </div>
                    <DialogTitle>Cancel backup</DialogTitle>
                    <DialogDescription className="leading-6">
                        Cancel {backup?.name}? The backup will be marked canceled immediately. If a worker is already
                        writing files, it will stop at the next safe checkpoint.
                    </DialogDescription>
                </DialogHeader>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                        Keep Running
                    </Button>
                    <Button variant="destructive" onClick={onConfirm} disabled={loading || !backup}>
                        {loading ? <Spinner className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                        {loading ? "Canceling..." : "Cancel Backup"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
