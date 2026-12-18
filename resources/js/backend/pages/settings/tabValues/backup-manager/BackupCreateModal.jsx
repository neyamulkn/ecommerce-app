import { Database } from "lucide-react";
import { useState } from "react";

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

export default function BackupCreateModal({ open, loading, onOpenChange, onSubmit }) {
    const [note, setNote] = useState("");

    const handleSubmit = () => {
        onSubmit({ type: "database", note });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="w-[min(680px,calc(100vw-2rem))] rounded-2xl">
                <DialogHeader>
                    <DialogTitle>Create database backup</DialogTitle>
                    <DialogDescription>
                        Save a private copy of your database. For website files and uploads, use your hosting or cPanel backup tools.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sky-800">
                        <Database className="h-5 w-5" />
                        <span className="text-sm font-medium">Database only · Website files are not included</span>
                    </div>

                    <label className="block space-y-2">
                        <span className="text-sm font-medium text-settings-ink">Note or reason</span>
                        <textarea
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            rows={4}
                            className="w-full rounded-xl border border-border/80 bg-white px-3 py-2 text-sm outline-none focus:border-settings-brand"
                            placeholder="Example: Before installing update v2.0.0"
                        />
                    </label>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
                        Cancel
                    </Button>
                    <Button onClick={handleSubmit} disabled={loading}>
                        {loading ? <Spinner className="h-4 w-4" /> : <Database className="h-4 w-4" />}
                        {loading ? "Creating..." : "Create Backup"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
