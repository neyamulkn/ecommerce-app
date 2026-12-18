import { FolderInput } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { AppModal } from "@backend/modal/AppModal";

const flattenFolderTree = (nodes = [], path = []) => {
  return nodes.flatMap((folder) => {
    const labelParts = [...path, folder.name];

    return [
      {
        id: folder.id,
        label: labelParts.join(" / "),
        total_files_count: folder.total_files_count || folder.file_count || 0,
      },
      ...flattenFolderTree(folder.children || [], labelParts),
    ];
  });
};

export default function MoveMediaModal({
  open,
  onClose,
  folderTree,
  selectedFolderIds,
  selectedImageIds,
  currentFolderId,
  onMove,
}) {
  const [targetFolderId, setTargetFolderId] = useState("");
  const folderOptions = useMemo(() => {
    return flattenFolderTree(folderTree).filter((folder) => !selectedFolderIds.includes(folder.id));
  }, [folderTree, selectedFolderIds]);
  const selectedCount = selectedFolderIds.length + selectedImageIds.length;

  useEffect(() => {
    if (open) {
      setTargetFolderId("");
    }
  }, [open]);

  if (!open) return null;

  const submitMove = () => {
    onMove(targetFolderId ? Number(targetFolderId) : null);
  };

  return (
    <AppModal openModal={open} onClose={onClose} title="Move Items" maxWidth="min-w-full sm:min-w-[520px]">
      <div className="space-y-4 border-t pt-4">
        <div className="flex items-start gap-3 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
          <FolderInput size={20} className="mt-0.5 text-blue-600" />
          <div>
            <p className="font-medium">Move {selectedCount} selected item{selectedCount === 1 ? "" : "s"}</p>
            <p className="text-xs text-slate-500">Choose a destination folder. Select All Media to move items outside folders.</p>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">Destination</label>
          <select
            value={targetFolderId}
            onChange={(event) => setTargetFolderId(event.target.value)}
            className="h-10 w-full rounded-md border px-3 text-sm"
          >
            <option value="">All Media</option>
            {folderOptions.map((folder) => (
              <option key={folder.id} value={folder.id}>
                {folder.label} ({folder.total_files_count})
              </option>
            ))}
          </select>
          {currentFolderId === (targetFolderId ? Number(targetFolderId) : null) && (
            <p className="mt-1 text-xs text-amber-600">Selected destination is the current folder.</p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={submitMove} className="bg-blue-600 text-white hover:bg-blue-700">
            Move Items
          </Button>
        </div>
      </div>
    </AppModal>
  );
}
