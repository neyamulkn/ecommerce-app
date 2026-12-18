import { Copy, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@backend/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";

export default function CampaignActionsMenu({
    busy = false,
    canEdit = false,
    canDuplicate = false,
    canDelete = false,
    onEdit,
    onDuplicate,
    onDelete,
}) {
    if (!canEdit && !canDuplicate && !canDelete) return null;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-9 shrink-0"
                    disabled={busy}
                    title="Campaign actions"
                    aria-label="Campaign actions"
                >
                    <MoreHorizontal className="size-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
                {canEdit ? (
                    <DropdownMenuItem onSelect={onEdit}>
                        <Pencil />
                        Edit campaign
                    </DropdownMenuItem>
                ) : null}
                {canDuplicate ? (
                    <DropdownMenuItem onSelect={onDuplicate}>
                        <Copy />
                        Duplicate as draft
                    </DropdownMenuItem>
                ) : null}
                {canDelete ? (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                            <Trash2 />
                            Delete campaign
                        </DropdownMenuItem>
                    </>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
