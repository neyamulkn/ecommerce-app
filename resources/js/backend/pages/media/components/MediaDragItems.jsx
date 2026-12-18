import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Home } from "lucide-react";
import React from "react";

export function DraggableMediaItem({ id, type, disabled = false, className = "", children, ...props }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    isDragging,
  } = useDraggable({
    id: `media-${type}-${id}`,
    disabled,
    data: {
      dragType: type,
      itemId: id,
    },
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      {...props}
      className={`${className} ${isDragging ? "opacity-60" : ""}`}
    >
      {children}
    </div>
  );
}

export function FolderGridItem({
  folder,
  dragOverFolderId,
  dragInvalidFolderId,
  selected,
  dragging,
  children,
}) {
  const {
    attributes,
    listeners,
    setNodeRef: setDraggableRef,
    isDragging,
  } = useDraggable({
    id: `media-folder-${folder.id}`,
    data: {
      dragType: "folder",
      itemId: folder.id,
    },
  });
  const { setNodeRef: setDroppableRef } = useDroppable({
    id: `folder-grid-${folder.id}`,
    data: {
      dropType: "folder",
      folderId: folder.id,
    },
  });

  const setNodeRef = (node) => {
    setDraggableRef(node);
    setDroppableRef(node);
  };

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`group relative overflow-hidden rounded-sm border bg-white ${dragInvalidFolderId === folder.id ? "border-red-500 ring-2 ring-red-200" : dragOverFolderId === folder.id ? "border-emerald-500 ring-2 ring-emerald-200" : selected ? "border-blue-500 ring-2 ring-blue-200" : ""} ${dragging || isDragging ? "opacity-60" : ""}`}
    >
      {children}
    </div>
  );
}

export function RootDropTarget({
  currentFolderId,
  dragOverFolderId,
  dragInvalidFolderId,
  onOpen,
}) {
  const { setNodeRef } = useDroppable({
    id: "folder-root",
    data: {
      dropType: "folder",
      folderId: null,
    },
  });

  return (
    <div
      ref={setNodeRef}
      className={`mb-1 flex h-8 items-center gap-2 rounded px-2 text-sm ${dragInvalidFolderId === "root" ? "bg-red-100 text-red-700 ring-2 ring-red-200" : dragOverFolderId === "root" ? "bg-emerald-100 text-emerald-700 ring-2 ring-emerald-200" : currentFolderId === null ? "bg-blue-100 text-blue-700" : "text-slate-700 hover:bg-slate-100"}`}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <Home size={16} />
        <span className="truncate">Media Library</span>
      </button>
    </div>
  );
}
