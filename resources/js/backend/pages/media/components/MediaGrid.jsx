import {
  Check,
  Copy,
  Download,
  Edit2,
  Folder,
  FolderInput,
  FolderPlus,
  Info,
  MoreVertical,
  RotateCcw,
  Star,
  Trash2,
} from "lucide-react";
import React from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";

import { DraggableMediaItem, FolderGridItem } from "./MediaDragItems";

export default function MediaGrid({
  folders,
  images,
  selectedFolderSet,
  selectedImageSet,
  dragFolderSet,
  dragImageSet,
  dragOverFolderId,
  dragInvalidFolderId,
  renamingFolderId,
  renamingSource,
  renameValue,
  renameInputRef,
  renamingImageId,
  imageRenameValue,
  imageRenameInputRef,
  onRenameValueChange,
  onFinishRename,
  onCancelRename,
  onImageRenameValueChange,
  onStartImageRename,
  onFinishImageRename,
  onCancelImageRename,
  onOpenFolder,
  onCreateFolder,
  onStartRename,
  onDeleteFolder,
  onMoveFolder,
  onToggleFolderSelection,
  onToggleImageSelection,
  onViewInfo,
  onToggleFavorite,
  onCopyLink,
  onRestoreImage,
  onForceDeleteImage,
  onMoveImage,
  onDeleteImage,
  renderFileIcon,
  renderFilePreview,
  mediaDisplayName,
  folderCountLabel,
}) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6 2xl:grid-cols-8">
      {folders.map((folder) => (
        <FolderGridItem
          key={folder.id}
          folder={folder}
          dragOverFolderId={dragOverFolderId}
          dragInvalidFolderId={dragInvalidFolderId}
          selected={selectedFolderSet.has(folder.id)}
          dragging={dragFolderSet.has(folder.id)}
        >
          <div className={`absolute right-2 top-2 z-10 transition ${selectedFolderSet.has(folder.id) ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  onClick={(event) => event.stopPropagation()}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm transition hover:bg-slate-100"
                  title="Folder options"
                >
                  <MoreVertical size={16} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                <DropdownMenuItem onClick={() => onOpenFolder(folder.id)}>
                  <Folder size={16} />
                  Open
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onCreateFolder(folder.id, "content")}>
                  <FolderPlus size={16} />
                  New Subfolder
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onMoveFolder(folder)}>
                  <FolderInput size={16} />
                  Move
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onStartRename(folder, "content")}>
                  <Edit2 size={16} />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onDeleteFolder(folder)} className="text-red-600 focus:text-red-600">
                  <Trash2 size={16} className="text-red-600" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <button
            type="button"
            onDoubleClick={() => onOpenFolder(folder.id)}
            className="relative flex h-28 w-full flex-col items-center justify-center bg-slate-500 text-white"
          >
            <span
              role="checkbox"
              aria-checked={selectedFolderSet.has(folder.id)}
              tabIndex={0}
              onClick={(event) => {
                event.stopPropagation();
                onToggleFolderSelection(folder.id);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  event.stopPropagation();
                  onToggleFolderSelection(folder.id);
                }
              }}
              className={`absolute left-2 top-2 flex h-5 w-5 items-center justify-center rounded border bg-white text-blue-600 shadow-sm transition ${selectedFolderSet.has(folder.id) ? "border-blue-600 opacity-100" : "border-slate-300 opacity-0 group-hover:opacity-100"}`}
            >
              {selectedFolderSet.has(folder.id) && <Check size={14} />}
            </span>
            <Folder size={64} strokeWidth={1.5} />
            <span className="text-xs">{folderCountLabel(folder)}</span>
          </button>
          <div className="flex min-h-10 items-center justify-between gap-2 px-2 py-2">
            {renamingFolderId === folder.id && renamingSource === "content" ? (
              <input
                ref={renameInputRef}
                value={renameValue}
                onChange={(event) => onRenameValueChange(event.target.value)}
                onBlur={() => onFinishRename(folder)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onFinishRename(folder);
                  if (event.key === "Escape") onCancelRename();
                }}
                className="min-w-0 flex-1 rounded border px-1 text-center text-sm"
              />
            ) : (
              <button
                type="button"
                onClick={() => onOpenFolder(folder.id)}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  onStartRename(folder, "content");
                }}
                className="min-w-0 flex-1 truncate text-sm"
                title={folder.name}
              >
                {folder.name}
              </button>
            )}
          </div>
        </FolderGridItem>
      ))}

      {images.map((image) => (
        <DraggableMediaItem
          key={image.id}
          id={image.id}
          type="image"
          disabled={Boolean(image.deleted_at)}
          onClick={() => onToggleImageSelection(image.id)}
          className={`group overflow-hidden rounded-sm border bg-white ${selectedImageSet.has(image.id) ? "border-blue-500 ring-2 ring-blue-200" : ""} ${dragImageSet.has(image.id) ? "opacity-60" : ""}`}
        >
          <div className="relative h-28 bg-slate-100">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggleImageSelection(image.id);
              }}
              className={`absolute left-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded border bg-white text-blue-600 shadow-sm transition ${selectedImageSet.has(image.id) ? "border-blue-600 opacity-100" : "border-slate-300 opacity-0 group-hover:opacity-100"}`}
              title="Select file"
            >
              {selectedImageSet.has(image.id) && <Check size={14} />}
            </button>
            <div className={`absolute right-2 top-2 z-10 transition ${selectedImageSet.has(image.id) ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    onClick={(event) => event.stopPropagation()}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm transition hover:bg-slate-100"
                    title="File options"
                  >
                    <MoreVertical size={16} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                  <DropdownMenuItem onClick={(event) => { event.stopPropagation(); onViewInfo(image); }}>
                    <Info size={16} />
                    View Info
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(event) => { event.stopPropagation(); onStartImageRename(image); }}>
                    <Edit2 size={16} />
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(event) => { event.stopPropagation(); onToggleFavorite(image); }}>
                    <Star size={16} className={image.is_favorite ? "fill-amber-400 text-amber-500" : ""} />
                    {image.is_favorite ? "Remove Favorite" : "Favorite"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(event) => { event.stopPropagation(); onCopyLink(image.url); }}>
                    <Copy size={16} />
                    Copy Link
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a
                      href={image.url}
                      target="_blank"
                      download={image.original_name}
                      onClick={(event) => event.stopPropagation()}
                      className="flex cursor-pointer items-center gap-2"
                    >
                      <Download size={16} />
                      Download
                    </a>
                  </DropdownMenuItem>
                  {image.deleted_at ? (
                    <>
                      <DropdownMenuItem onClick={(event) => { event.stopPropagation(); onRestoreImage(image); }}>
                        <RotateCcw size={16} />
                        Restore
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(event) => { event.stopPropagation(); onForceDeleteImage(image); }} className="text-red-600 focus:text-red-600">
                        <Trash2 size={16} className="text-red-600" />
                        Delete Forever
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <>
                      <DropdownMenuItem onClick={(event) => { event.stopPropagation(); onMoveImage(image); }}>
                        <FolderInput size={16} />
                        Move
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(event) => { event.stopPropagation(); onDeleteImage(image); }} className="text-red-600 focus:text-red-600">
                        <Trash2 size={16} className="text-red-600" />
                        Move to Trash
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {renderFilePreview(image)}
            {image.is_favorite && (
              <span className="absolute bottom-2 left-2 rounded-full bg-white p-1 text-amber-500 shadow-sm">
                <Star size={14} className="fill-amber-400" />
              </span>
            )}
            {image.deleted_at && (
              <span className="absolute bottom-2 right-2 rounded bg-slate-800 px-2 py-0.5 text-xs font-medium text-white">
                Trash
              </span>
            )}
          </div>
          <div className="flex min-h-9 items-center gap-1 px-2 text-sm">
            {renderFileIcon(image)}
            {renamingImageId === image.id ? (
              <input
                ref={imageRenameInputRef}
                value={imageRenameValue}
                onClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
                onChange={(event) => onImageRenameValueChange(event.target.value)}
                onBlur={() => onFinishImageRename(image)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") onFinishImageRename(image);
                  if (event.key === "Escape") onCancelImageRename();
                }}
                className="min-w-0 flex-1 rounded border px-1 text-sm"
                maxLength={255}
              />
            ) : (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onViewInfo(image);
                }}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  onStartImageRename(image);
                }}
                className="min-w-0 flex-1 truncate text-left"
                title={mediaDisplayName(image)}
              >
                {mediaDisplayName(image)}
              </button>
            )}
          </div>
        </DraggableMediaItem>
      ))}

      {!folders.length && !images.length && (
        <div className="col-span-full flex min-h-80 items-center justify-center text-slate-500">
          No media found
        </div>
      )}
    </div>
  );
}
