import { Folder } from "lucide-react";
import React from "react";

import FolderTreeNode from "./FolderTreeNode";
import { RootDropTarget } from "./MediaDragItems";

export default function MediaSidebar({
  folderTree,
  currentFolderId,
  expandedFolderIds,
  renamingFolderId,
  renamingSource,
  renameValue,
  dragOverFolderId,
  dragInvalidFolderId,
  canDropOnFolder,
  onReset,
  onRenameValueChange,
  onFinishRename,
  onStartRename,
  onCancelRename,
  onCreateSubfolder,
  onDelete,
  onToggle,
  onOpen,
}) {
  return (
    <aside className="rounded-md border bg-white">
      <div className="flex h-12 items-center justify-between border-b bg-slate-100 px-3">
        <div className="flex items-center gap-2 font-medium text-slate-700">
          <Folder size={18} />
          Media categories
        </div>
      </div>
      <div className="max-h-[calc(100vh-260px)] min-h-80 overflow-y-auto p-2">
        <RootDropTarget
          currentFolderId={currentFolderId}
          dragOverFolderId={dragOverFolderId}
          dragInvalidFolderId={dragInvalidFolderId}
          onOpen={onReset}
        />

        {folderTree.length ? (
          folderTree.map((folder) => (
            <FolderTreeNode
              key={folder.id}
              folder={folder}
              currentFolderId={currentFolderId}
              expandedFolderIds={expandedFolderIds}
              renamingFolderId={renamingFolderId}
              renamingSource={renamingSource}
              renameValue={renameValue}
              onRenameValueChange={onRenameValueChange}
              onFinishRename={onFinishRename}
              onStartRename={onStartRename}
              onCancelRename={onCancelRename}
              onCreateSubfolder={onCreateSubfolder}
              onDelete={onDelete}
              onToggle={onToggle}
              onOpen={onOpen}
              dragOverFolderId={dragOverFolderId}
              dragInvalidFolderId={dragInvalidFolderId}
              canDropOnFolder={canDropOnFolder}
            />
          ))
        ) : (
          <div className="px-2 py-8 text-center text-sm text-slate-500">
            No folders yet
          </div>
        )}
      </div>
    </aside>
  );
}
