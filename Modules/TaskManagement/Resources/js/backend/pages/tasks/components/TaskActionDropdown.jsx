import { Pencil, Trash2 } from "lucide-react";

import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import { TableMoreButton } from "@backend/components/ui/buttons";

export default function TaskActionDropdown({ row, onEdit, onDelete, canEdit, canDelete }) {
    const items = [
        canEdit ? {
            iconComponent: <Pencil size={16} className="text-blue-500" />,
            label: "Edit",
            onClick: () => onEdit(row),
        } : null,
        canDelete ? {
            iconComponent: <Trash2 size={16} />,
            label: "Delete",
            onClick: () => onDelete(row),
            isRed: true,
        } : null,
    ].filter(Boolean);

    if (items.length === 0) {
        return null;
    }

    return (
        <CommonListDropdown
            button={<TableMoreButton title="More task actions" />}
            position="bottom"
            width="w-[170px]"
            items={items}
        />
    );
}
