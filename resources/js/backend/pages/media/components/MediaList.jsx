import {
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

export default function MediaList({
  folders,
  images,
  visibleItemCount,
  allVisibleSelected,
  selectedFolderSet,
  selectedImageSet,
  selectAllListRef,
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
  onSelectAllVisible,
  onOpenFolder,
  onCreateFolder,
  onMoveFolder,
  onStartRename,
  onDeleteFolder,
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
  mediaDisplayName,
  folderCountLabel,
}) {
  return (
    <div className="rounded-md border">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-100 text-slate-700">
          <tr>
            <th className="w-10 px-3 py-2 font-medium">
              <input
                ref={selectAllListRef}
                type="checkbox"
                checked={allVisibleSelected}
                disabled={!visibleItemCount}
                onChange={onSelectAllVisible}
                title="Select all"
              />
            </th>
            <th className="px-3 py-2 font-medium">Name</th>
            <th className="px-3 py-2 font-medium">Type</th>
            <th className="px-3 py-2 font-medium">Size</th>
            <th className="px-3 py-2 font-medium">Actions</th>
          </tr>
        </thead>
        <tbody>
          {folders.map((folder) => (
            <tr key={folder.id} className={`border-t ${selectedFolderSet.has(folder.id) ? "bg-blue-50" : ""}`}>
              <td className="px-3 py-2">
                <input
                  type="checkbox"
                  checked={selectedFolderSet.has(folder.id)}
                  onChange={() => onToggleFolderSelection(folder.id)}
                />
              </td>
              <td className="px-3 py-2">
                {renamingFolderId === folder.id && renamingSource === "content" ? (
                  <div className="flex items-center gap-2">
                    <Folder size={18} className="text-blue-600" />
                    <input
                      ref={renameInputRef}
                      value={renameValue}
                      onChange={(event) => onRenameValueChange(event.target.value)}
                      onBlur={() => onFinishRename(folder)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") onFinishRename(folder);
                        if (event.key === "Escape") onCancelRename();
                      }}
                      className="min-w-48 rounded border px-2 py-1 text-sm"
                    />
                  </div>
                ) : (
                  <button type="button" onClick={() => onOpenFolder(folder.id)} className="flex items-center gap-2 text-blue-600">
                    <Folder size={18} />
                    {folder.name}
                  </button>
                )}
              </td>
              <td className="px-3 py-2">Folder</td>
              <td className="px-3 py-2">{folderCountLabel(folder)}</td>
              <td className="px-3 py-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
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
              </td>
            </tr>
          ))}

          {images.map((image) => (
            <tr key={image.id} className={`border-t ${selectedImageSet.has(image.id) ? "bg-blue-50" : ""}`}>
              <td className="px-3 py-2">
                <input
                  type="checkbox"
                  checked={selectedImageSet.has(image.id)}
                  onChange={() => onToggleImageSelection(image.id)}
                />
              </td>
              <td className="px-3 py-2">
                {renamingImageId === image.id ? (
                  <div className="flex items-center gap-2">
                    {renderFileIcon(image)}
                    <input
                      ref={imageRenameInputRef}
                      value={imageRenameValue}
                      onChange={(event) => onImageRenameValueChange(event.target.value)}
                      onBlur={() => onFinishImageRename(image)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") onFinishImageRename(image);
                        if (event.key === "Escape") onCancelImageRename();
                      }}
                      className="min-w-48 rounded border px-2 py-1 text-sm"
                      maxLength={255}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleImageSelection(image.id)}
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      onStartImageRename(image);
                    }}
                    className="flex items-center gap-2 text-slate-800"
                    title={mediaDisplayName(image)}
                  >
                    {renderFileIcon(image)}
                    {mediaDisplayName(image)}
                  </button>
                )}
              </td>
              <td className="px-3 py-2">{image.mime_type}</td>
              <td className="px-3 py-2">{image.size || "-"}</td>
              <td className="px-3 py-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
                      title="File options"
                    >
                      <MoreVertical size={16} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-44">
                    <DropdownMenuItem onClick={() => onViewInfo(image)}>
                      <Info size={16} />
                      View Info
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onStartImageRename(image)}>
                      <Edit2 size={16} />
                      Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onToggleFavorite(image)}>
                      <Star size={16} className={image.is_favorite ? "fill-amber-400 text-amber-500" : ""} />
                      {image.is_favorite ? "Remove Favorite" : "Favorite"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onCopyLink(image.url)}>
                      <Copy size={16} />
                      Copy Link
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a
                        href={image.url}
                        target="_blank"
                        download={image.original_name}
                        className="flex cursor-pointer items-center gap-2"
                      >
                        <Download size={16} />
                        Download
                      </a>
                    </DropdownMenuItem>
                    {image.deleted_at ? (
                      <>
                        <DropdownMenuItem onClick={() => onRestoreImage(image)}>
                          <RotateCcw size={16} />
                          Restore
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => onForceDeleteImage(image)} className="text-red-600 focus:text-red-600">
                          <Trash2 size={16} className="text-red-600" />
                          Delete Forever
                        </DropdownMenuItem>
                      </>
                    ) : (
                      <>
                        <DropdownMenuItem onClick={() => onMoveImage(image)}>
                          <FolderInput size={16} />
                          Move
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => onDeleteImage(image)}
                          className="text-red-600 focus:text-red-600"
                        >
                          <Trash2 size={16} className="text-red-600" />
                          Move to Trash
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          ))}

          {!folders.length && !images.length && (
            <tr>
              <td colSpan={6} className="px-3 py-10 text-center text-slate-500">No media found</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
