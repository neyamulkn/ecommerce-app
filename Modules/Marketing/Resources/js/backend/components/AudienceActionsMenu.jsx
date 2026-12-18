import { Archive, ArchiveRestore, Copy, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@backend/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";

export default function AudienceActionsMenu({
    audience,
    busy = false,
    canEdit = false,
    canCreate = false,
    canDelete = false,
    onEdit,
    onDuplicate,
    onToggleActive,
    onDelete,
}) {
    const used = Number(audience.campaigns_count || 0) > 0;

    if (!canEdit && !canCreate && !(canDelete && !used)) return null;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0"
                    disabled={busy}
                    title="Audience actions"
                    aria-label="Audience actions"
                >
                    <MoreHorizontal className="size-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
                {canEdit ? (
                    <DropdownMenuItem onSelect={() => onEdit?.(audience)}>
                        <Pencil />
                        Edit audience
                    </DropdownMenuItem>
                ) : null}
                {canCreate ? (
                    <DropdownMenuItem onSelect={() => onDuplicate?.(audience)}>
                        <Copy />
                        Duplicate as new
                    </DropdownMenuItem>
                ) : null}
                {canEdit ? (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => onToggleActive?.(audience)}>
                            {audience.is_active ? <Archive /> : <ArchiveRestore />}
                            {audience.is_active ? "Archive audience" : "Activate audience"}
                        </DropdownMenuItem>
                    </>
                ) : null}
                {canDelete && !used ? (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => onDelete?.(audience)}
                        >
                            <Trash2 />
                            Delete permanently
                        </DropdownMenuItem>
                    </>
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
