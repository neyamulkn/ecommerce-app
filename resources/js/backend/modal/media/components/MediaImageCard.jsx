import { Archive, Check, Copy, Download, File, FileText, Image as ImageIcon, Info, MoreVertical, Music, Trash2, Video } from "lucide-react";
import React from "react";

import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";

import { mediaDisplayName } from "./mediaPickerUtils";

const fileIcon = (image) => {
    if (image.mime_type?.startsWith("video/")) return <Video size={34} />;
    if (image.mime_type?.startsWith("audio/")) return <Music size={34} />;
    if (image.mime_type?.includes("zip") || image.mime_type?.includes("compressed") || image.mime_type?.includes("archive")) return <Archive size={34} />;
    if (image.mime_type?.includes("pdf") || image.mime_type?.startsWith("text/") || image.mime_type?.includes("document")) return <FileText size={34} />;
    if (image.mime_type?.startsWith("image/")) return <ImageIcon size={34} />;

    return <File size={34} />;
};

const MediaImageCard = ({
    image,
    isSelected,
    multiSelect,
    onToggleSelect,
    onOpenPreview,
    onSelect,
    onCopyLink,
    onDelete,
    allowManage = false,
    canDeleteAllMedia = false,
    canDeleteOwnMedia = false,
    currentUserId = null,
}) => {
    const canDelete = canDeleteMedia({ allowManage, canDeleteAllMedia, canDeleteOwnMedia, currentUserId, image });
    const previewUrl = image?.thumb_url || image?.url || null;

    return (
        <div
            onClick={() => {
                onToggleSelect(image);
            }}
            onDoubleClick={() => {
                onSelect(image);
            }}
            className={`group relative w-35 overflow-hidden rounded-lg border-2 bg-white cursor-pointer ${isSelected ? "border-blue-500 ring-2 ring-blue-100" : "border-gray-200"}`}
        >
            <div className="relative">
                <button
                    type="button"
                    onClick={(event) => {
                        event.stopPropagation();
                        onToggleSelect(image);
                    }}
                    className={`absolute left-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded border bg-white text-blue-600 shadow-sm transition ${isSelected ? "opacity-100 border-blue-600" : `${multiSelect ? "opacity-0 group-hover:opacity-100" : "opacity-100"} border-slate-300`}`}
                    title="Select file"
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
                                title="File options"
                            >
                                <MoreVertical size={16} />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-44">
                            <DropdownMenuItem onClick={() => onOpenPreview(image)}>
                                <Info size={16} />
                                View Info
                            </DropdownMenuItem>
                            {image?.url ? (
                                <>
                                    <DropdownMenuItem onClick={() => onCopyLink(image.url)}>
                                        <Copy size={16} />
                                        Copy Link
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a
                                            href={image.url}
                                            download={image.original_name || "image.jpg"}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex cursor-pointer items-center gap-2"
                                        >
                                            <Download size={16} />
                                            Download
                                        </a>
                                    </DropdownMenuItem>
                                </>
                            ) : null}
                            {canDelete ? (
                                <DropdownMenuItem onClick={() => onDelete(image.id)} className="text-red-600 focus:text-red-600">
                                    <Trash2 size={16} className="text-red-600" />
                                    Delete upload
                                </DropdownMenuItem>
                            ) : null}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                {image.mime_type?.startsWith("image/") && previewUrl ? (
                    <img
                        src={previewUrl}
                        alt={mediaDisplayName(image)}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-25 object-cover transition group-hover:brightness-75"
                    />
                ) : (
                    <div className="flex min-h-25 flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500 transition group-hover:brightness-95">
                        {fileIcon(image)}
                        <span className="max-w-full truncate px-2 text-xs font-medium uppercase">
                            {image.mime_type?.split("/").pop() || "file"}
                        </span>
                    </div>
                )}
                <div className="flex min-h-9 items-center gap-1 px-2 text-sm">
                    <span className="truncate" title={mediaDisplayName(image)}>{mediaDisplayName(image)}</span>
                </div>
            </div>
        </div>
    );
};

export default React.memo(MediaImageCard);

export function canDeleteMedia({
    allowManage,
    canDeleteAllMedia,
    canDeleteOwnMedia,
    currentUserId,
    image,
}) {
    if (canDeleteAllMedia) {
        return true;
    }

    const isOwnUpload = Number(image?.uploaded_by || 0) === Number(currentUserId || 0);

    if (!isOwnUpload) {
        return false;
    }

    if (allowManage && canDeleteOwnMedia) {
        return true;
    }

    return isRecentUpload(image?.created_at);
}

function isRecentUpload(createdAt) {
    const timestamp = Date.parse(createdAt || "");

    if (!timestamp) {
        return false;
    }

    return Date.now() - timestamp <= 5 * 60 * 1000;
}
