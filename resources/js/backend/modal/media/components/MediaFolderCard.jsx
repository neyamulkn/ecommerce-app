import { Check, Edit2, Folder, FolderPlus, MoreVertical, Trash2 } from "lucide-react";
import React from "react";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";

const MediaFolderCard = ({
    folder,
    fileType = "all",
    isSelected,
    isRenaming,
    renameValue,
    renameInputRef,
    onOpen,
    onToggleSelect,
    onCreateSubfolder,
    onStartRename,
    onRenameChange,
    onFinishRename,
    onCancelRename,
    onDelete,
    allowManage = false,
}) => {
    const count = Number(folder.total_files_count || folder.file_count || 0);
    const countLabel = {
        all: "file",
        image: "image",
        svg: "SVG",
        video: "video",
        audio: "audio",
        document: "document",
        archive: "archive",
    }[fileType] || "file";

    return (
        <div
            onClick={() => onOpen(folder.id)}
            className={`group relative w-35 overflow-hidden rounded-lg border-2 bg-white cursor-pointer ${isSelected ? "border-blue-500 ring-2 ring-blue-100" : "border-gray-200"}`}
        >
            <button
                type="button"
                onClick={(event) => {
                    event.stopPropagation();
                    onToggleSelect(folder.id);
                }}
                className={`absolute left-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded border bg-white text-blue-600 shadow-sm transition ${isSelected ? "opacity-100 border-blue-600" : "opacity-0 border-slate-300 group-hover:opacity-100"}`}
                title="Select folder"
            >
                {isSelected && <Check size={14} />}
            </button>
            <div
                className={`absolute right-2 top-2 z-20 transition ${isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                onClick={(event) => event.stopPropagation()}
            >
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm transition hover:bg-slate-100"
                            title="Folder options"
                        >
                            <MoreVertical size={16} />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-44">
                        <DropdownMenuItem onClick={() => onOpen(folder.id)}>
                            <Folder size={16} />
                            Open
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onCreateSubfolder(folder.id)}>
                            <FolderPlus size={16} />
                            New Subfolder
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onStartRename(folder)}>
                            <Edit2 size={16} />
                            Rename
                        </DropdownMenuItem>
                        {allowManage ? (
                            <DropdownMenuItem onClick={() => onDelete(folder)} className="text-red-600 focus:text-red-600">
                                <Trash2 size={16} className="text-red-600" />
                                Delete
                            </DropdownMenuItem>
                        ) : null}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            <div className="flex flex-col h-25 w-full items-center justify-center bg-slate-500 text-white transition group-hover:brightness-75">
                <Folder size={64} strokeWidth={1.5} />
                <span className="block text-xs text-white">
                    {count} {countLabel}{count === 1 || countLabel === "audio" ? "" : "s"}
                </span>
            </div>
            <div className="min-h-9 px-2 py-2 text-center text-sm">
                {isRenaming ? (
                    <input
                        ref={renameInputRef}
                        value={renameValue}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) => onRenameChange(event.target.value)}
                        onBlur={() => onFinishRename(folder)}
                        onKeyDown={(event) => {
                            if (event.key === "Enter") onFinishRename(folder);
                            if (event.key === "Escape") onCancelRename();
                        }}
                        className="w-full rounded border px-1 py-0.5 text-center text-sm"
                    />
                ) : (
                    <span className="block truncate" title={folder.name}>{folder.name}</span>
                )}
            </div>
        </div>
    );
};

export default React.memo(MediaFolderCard);
