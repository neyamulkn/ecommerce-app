import { CloudUpload, FolderInput, RotateCcw, Trash2 } from "lucide-react";

import { Button } from "@backend/components/ui/button";

export default function BulkActionBar({
  selectedCount,
  selectedImageCount,
  canMoveStorage,
  trashStatus,
  onMove,
  onMoveStorage,
  onRestore,
  onDelete,
}) {
  return (
    <div className="fixed bottom-5 flex gap-3 rounded-md border bg-white p-2 shadow">
      {selectedCount > 0 && (
        <>
          {trashStatus === "trash" ? (
            <Button type="button" onClick={onRestore} className="h-9 bg-blue-600 text-white hover:bg-blue-700">
              <RotateCcw size={16} />
              Restore Selected ({selectedImageCount})
            </Button>
          ) : (
            <>
              <Button type="button" onClick={onMove} className="h-9 bg-blue-600 text-white hover:bg-blue-700">
                <FolderInput size={16} />
                Move to Folder ({selectedCount})
              </Button>
              {canMoveStorage ? (
                <Button type="button" variant="outline" onClick={onMoveStorage} className="h-9">
                  <CloudUpload size={16} />
                  Move to Storage
                </Button>
              ) : null}
            </>
          )}
          <Button type="button" onClick={onDelete} className="h-9 bg-red-600 text-white hover:bg-red-700">
            <Trash2 size={16} />
            {trashStatus === "trash" ? "Delete Forever" : "Delete Selected"} ({trashStatus === "trash" ? selectedImageCount : selectedCount})
          </Button>
        </>
      )}
    </div>
  );
}
