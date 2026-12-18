import { useDroppable } from "@dnd-kit/core";
import {
    ChevronDown,
    ChevronRight,
    Edit2,
    Folder,
    FolderPlus,
    MoreVertical,
    Trash2,
} from "lucide-react";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";

export default function FolderTreeNode({
    folder,
    currentFolderId,
    expandedFolderIds,
    renamingFolderId,
    renamingSource,
    renameValue,
    onRenameValueChange,
    onFinishRename,
    onStartRename,
    onCancelRename,
    onCreateSubfolder,
    onDelete,
    onToggle,
    onOpen,
    dragOverFolderId,
    dragInvalidFolderId,
    canDropOnFolder,
    level = 0,
}) {
    const hasChildren = folder.children?.length > 0;
    const expanded = expandedFolderIds.includes(folder.id);
    const active = currentFolderId === folder.id;
    const renaming = renamingFolderId === folder.id && renamingSource === "tree";
    const totalFiles = Number(folder.total_files_count || folder.file_count || 0);
    const directFiles = Number(folder.file_count || 0);
    const childFolders = Number(folder.child_folder_count || 0);
    const dropActive = dragOverFolderId === folder.id;
    const dropInvalid = dragInvalidFolderId === folder.id;
    const dropAllowed = canDropOnFolder?.(folder.id);
    const { setNodeRef } = useDroppable({
        id: `folder-tree-${folder.id}`,
        data: {
            dropType: "folder",
            folderId: folder.id,
            hasChildren,
            expanded,
        },
    });

    return (
        <div>
            <div
                ref={setNodeRef}
                className={`group flex h-8 items-center gap-1 rounded px-2 text-sm ${dropInvalid ? "bg-red-100 text-red-700 ring-2 ring-red-200" : dropActive ? "bg-emerald-100 text-emerald-700 ring-2 ring-emerald-200" : active ? "bg-blue-100 text-blue-700" : dropAllowed ? "text-slate-700 hover:bg-emerald-50" : "text-slate-700 hover:bg-slate-100"}`}
                style={{ paddingLeft: `${8 + level * 18}px` }}
            >
                <button
                    type="button"
                    onClick={() => hasChildren && onToggle(folder.id)}
                    className="flex h-5 w-5 items-center justify-center text-slate-500"
                    title={expanded ? "Collapse folder" : "Expand folder"}
                >
                    {hasChildren ? (
                        expanded ? (
                            <ChevronDown size={15} />
                        ) : (
                            <ChevronRight size={15} />
                        )
                    ) : (
                        <span className="w-3.75" />
                    )}
                </button>
                {renaming ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                        <Folder size={16} className="text-blue-600" />
                        <input
                            autoFocus
                            value={renameValue}
                            onClick={(event) => event.stopPropagation()}
                            onChange={(event) => onRenameValueChange(event.target.value)}
                            onBlur={() => onFinishRename(folder)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") onFinishRename(folder);
                                if (event.key === "Escape") onCancelRename();
                            }}
                            className="min-w-0 flex-1 rounded border bg-white px-1 py-0.5 text-sm text-slate-800"
                        />
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => onOpen(folder.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        title={folder.name}
                    >
                        <Folder size={16} className={active ? "text-blue-600" : "text-slate-500"} />
                        <span className="truncate">{folder.name}</span>
                        <span
                            className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500 group-hover:bg-white"
                            title={`${directFiles} direct file${directFiles === 1 ? "" : "s"}, ${childFolders} child folder${childFolders === 1 ? "" : "s"}`}
                        >
                            {totalFiles}
                        </span>
                    </button>
                )}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            onClick={(event) => event.stopPropagation()}
                            className="flex h-6 w-6 items-center justify-center rounded text-slate-600 opacity-0 transition hover:bg-white group-hover:opacity-100"
                            title="Folder settings"
                        >
                            <MoreVertical size={15} />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-40">
                        <DropdownMenuItem onClick={() => onOpen(folder.id)}>
                            <Folder size={16} />
                            Open
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onCreateSubfolder(folder.id)}>
                            <FolderPlus size={16} />
                            New Subfolder
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onStartRename(folder, "tree")}>
                            <Edit2 size={16} />
                            Rename
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            onClick={() => onDelete(folder)}
                            className="text-red-600 focus:text-red-600"
                        >
                            <Trash2 size={16} className="text-red-600" />
                            Delete
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            {hasChildren && expanded && (
                <div>
                    {folder.children.map((child) => (
                        <FolderTreeNode
                            key={child.id}
                            folder={child}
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
                            level={level + 1}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
