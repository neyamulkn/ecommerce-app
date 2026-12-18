import MessageEditDialog from "@backend/components/message/MessageEditDialog";
import { Button } from "@backend/components/ui/button";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@backend/components/ui/dialog";

export default function InboxMessageActionDialog({
    action,
    busy,
    limits,
    message,
    onClose,
    onDelete,
    onUpdate,
    supportsAttachments = false,
}) {
    if (action === "edit") {
        return (
            <MessageEditDialog
                busy={busy}
                description="The connected source will be updated first, then the Core Inbox copy will be synchronized."
                limits={limits}
                message={message}
                onClose={onClose}
                onSave={onUpdate}
                open={Boolean(message)}
                supportsAttachments={supportsAttachments}
            />
        );
    }

    return (
        <Dialog open={Boolean(message && action === "delete")} onOpenChange={(open) => !open && !busy && onClose?.()}>
            <DialogContent className="w-[min(520px,calc(100vw-2rem))]">
                <DialogHeader>
                    <DialogTitle>Delete message</DialogTitle>
                    <DialogDescription>
                        This removes the message from the connected source when that channel supports deletion.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
                    <Button type="button" variant="destructive" disabled={busy} onClick={onDelete}>{busy ? "Deleting..." : "Delete message"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}