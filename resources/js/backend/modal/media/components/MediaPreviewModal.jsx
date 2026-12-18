import { Archive, Check, Copy, Download, File, FileText, Image as ImageIcon, Music, Trash2, Video } from "lucide-react";
import React from "react";

import { AppModal } from "@backend/modal/AppModal";

import { canDeleteMedia } from "./MediaImageCard";
import { mediaDisplayName } from "./mediaPickerUtils";

const previewIcon = (image) => {
    if (image.mime_type?.startsWith("video/")) return <Video size={48} />;
    if (image.mime_type?.startsWith("audio/")) return <Music size={48} />;
    if (image.mime_type?.includes("zip") || image.mime_type?.includes("compressed") || image.mime_type?.includes("archive")) return <Archive size={48} />;
    if (image.mime_type?.includes("pdf") || image.mime_type?.startsWith("text/") || image.mime_type?.includes("document")) return <FileText size={48} />;
    if (image.mime_type?.startsWith("image/")) return <ImageIcon size={48} />;

    return <File size={48} />;
};

const MediaPreviewModal = ({
    image,
    copied,
    multiSelect,
    onClose,
    onCopyLink,
    onDelete,
    onSelect,
    onAddToSelection,
    allowManage = false,
    canDeleteAllMedia = false,
    canDeleteOwnMedia = false,
    currentUserId = null,
}) => {
    const mediaUrl = image?.url || null;
    const canDelete = canDeleteMedia({
        allowManage,
        canDeleteAllMedia,
        canDeleteOwnMedia,
        currentUserId,
        image,
    });

    return (
        <AppModal
            openModal={Boolean(image)}
            onClose={onClose}
            title="Media Preview"
            maxWidth="min-w-full sm:min-w-[520px] sm:max-w-[560px]"
        >
            {image && (
                <div className="space-y-4">
                    <div className="flex max-h-[360px] min-h-56 items-center justify-center overflow-hidden rounded-md bg-slate-100">
                        {image.mime_type?.startsWith("image/") && mediaUrl ? (
                            <img src={mediaUrl} alt={mediaDisplayName(image)} className="max-h-[360px] max-w-full object-contain" />
                        ) : (
                            <div className="flex flex-col items-center gap-3 text-slate-500">
                                {previewIcon(image)}
                                <span className="text-sm font-medium">{image.mime_type || "File"}</span>
                            </div>
                        )}
                    </div>

                    <div className="space-y-2 text-sm text-gray-700">
                        <div><strong>Name:</strong> <span className="text-gray-600 break-all">{mediaDisplayName(image)}</span></div>

                        <div><strong>Size:</strong> <span className="text-gray-600">{image.size || "-"}</span></div>
                        {image.mime_type?.startsWith("image/") && (
                            <div><strong>Dimensions:</strong> <span className="text-gray-600">{image.width || "-"} x {image.height || "-"}</span></div>
                        )}
                    </div>

                    <div>
                        <p className="text-xs text-gray-500 mb-1">URL</p>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                onClick={(event) => event.target.select()}
                                value={mediaUrl ? (mediaUrl.includes("://") ? mediaUrl : window.location.origin + mediaUrl) : ""}
                                readOnly
                                className="flex-1 text-xs border rounded px-2 py-2 bg-white text-gray-700"
                            />
                            <button
                                type="button"
                                onClick={() => {
                                    if (!mediaUrl) return;
                                    onCopyLink(mediaUrl.includes("://") ? mediaUrl : window.location.origin + mediaUrl);
                                }}
                                disabled={!mediaUrl}
                                className="bg-gray-700 text-white px-3 py-2 rounded text-xs flex items-center gap-1 cursor-pointer"
                            >
                                {copied ? <Check size={12} /> : <Copy size={12} />}
                            </button>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
                        {mediaUrl ? (
                            <a
                                href={mediaUrl}
                                download={image.original_name || "file"}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                            >
                                <Download size={15} /> Download
                            </a>
                        ) : null}
                        {canDelete ? (
                            <button
                                type="button"
                                onClick={() => onDelete(image.id)}
                                title="Delete upload"
                                className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-medium text-red-600 transition hover:bg-red-50"
                            >
                                <Trash2 size={15} /> Delete upload
                            </button>
                        ) : null}
                        <button
                            type="button"
                            onClick={() => {
                                if (multiSelect) {
                                    onAddToSelection(image);
                                    return;
                                }

                                onSelect(image);
                            }}
                            title={multiSelect ? "Add to selection" : "Use this file"}
                            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700"
                        >
                            <Check size={16} />
                            {multiSelect ? "Add to selection" : "Use this file"}
                        </button>
                    </div>
                </div>
            )}
        </AppModal>
    );
};

export default React.memo(MediaPreviewModal);
