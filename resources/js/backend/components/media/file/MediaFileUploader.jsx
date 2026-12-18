import { UploadCloud } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import api from "@backend/api/axios";
import AttachmentComposer from "@backend/components/media/file/AttachmentComposer";
import { Button } from "@backend/components/ui/button";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import {
    getUploadAcceptForFileType,
    validateUploadFile,
} from "@backend/modal/media/components/mediaUploadRules";
import { toastNotify } from "@backend/utils/toast";

export default function MediaFileUploader({
    accept,
    autoOpenKey = 0,
    buttonText = "Upload Files",
    disabled = false,
    fileType = "all",
    folderId = null,
    folderName = "",
    icon = <UploadCloud size={16} />,
    multiple = false,
    hideQueue = false,
    libraryVisible = false,
    onLoadingChange,
    onQueueChange,
    onUploaded,
    queueClassName = "",
    queueVariant = "list",
    renderTrigger,
    triggerHelpText = "",
    triggerTitle = "",
    triggerVariant = "button",
    uploadMode = "media",
    validateFile,
}) { 
    const mediaSettings = useSiteSetting("media_settings.upload") || {};
    const fileInputRef = useRef(null);
    const cancelControllers = useRef({});
    const uploadQueueRef = useRef([]);
    const [uploadQueue, setUploadQueue] = useState([]);
    const [dragging, setDragging] = useState(false);

    useEffect(() => {
        onLoadingChange?.(
            uploadQueue.some((item) => ["pending", "uploading"].includes(item.status))
        );
        onQueueChange?.(uploadQueue);
    }, [onLoadingChange, onQueueChange, uploadQueue]);

    useEffect(() => {
        uploadQueueRef.current = uploadQueue;
    }, [uploadQueue]);

    useEffect(
        () => () => {
            Object.values(cancelControllers.current).forEach((controller) => controller?.abort?.());
            uploadQueueRef.current.forEach((item) => revokePreviewUrl(item.preview_url));
            onLoadingChange?.(false);
        },
        [onLoadingChange]
    );

    useEffect(() => {
        if (!autoOpenKey || disabled) {
            return;
        }

        fileInputRef.current?.click();
    }, [autoOpenKey, disabled]);

    const uploadFiles = async (queueItems) => {
        const batchId = queueItems[0]?.batchId;
        const controller = new AbortController();
        cancelControllers.current[batchId] = controller;

        setUploadQueue((current) =>
            current.map((item) =>
                item.batchId === batchId ? { ...item, status: "uploading" } : item
            )
        );

        try {
            const formData = new FormData();
            queueItems.forEach((item) => {
                formData.append("files[]", item.file);
            });
            formData.append("file_type", fileType);
            formData.append("library_visible", libraryVisible ? "1" : "0");

            if (folderId) {
                formData.append("folder_id", folderId);
            } else if (String(folderName).trim()) {
                formData.append("folder_name", String(folderName).trim());
            }

            const response = await api.post("/media", formData, {
                headers: { "Content-Type": "multipart/form-data" },
                signal: controller.signal,
                onUploadProgress: (event) => {
                    const progress = event.total
                        ? Math.round((event.loaded / event.total) * 100)
                        : 0;
                    setUploadQueue((current) =>
                        current.map((item) =>
                            item.batchId === batchId ? { ...item, progress } : item
                        )
                    );
                },
            });

            const uploadedItems = normalizeUploadedMediaResponse(response.data);

            setUploadQueue((current) =>
                current.map((item) =>
                    item.batchId === batchId ? { ...item, progress: 100 } : item
                )
            );

            if (uploadedItems.length > 0) {
                await onUploaded?.(uploadedItems);
            }

            setUploadQueue((current) => {
                current
                    .filter((item) => item.batchId === batchId)
                    .forEach((item) => revokePreviewUrl(item.preview_url));

                return current.filter((item) => item.batchId !== batchId);
            });
        } catch (error) {
            if (error.name === "CanceledError") {
                setUploadQueue((current) => {
                    current
                        .filter((item) => item.batchId === batchId)
                        .forEach((item) => revokePreviewUrl(item.preview_url));

                    return current.filter((item) => item.batchId !== batchId);
                });
                return;
            }

            setUploadQueue((current) =>
                current.map((item) =>
                    item.batchId === batchId
                        ? {
                              ...item,
                              status: "error",
                              message: error.response?.data?.message || "Upload failed",
                          }
                        : item
                )
            );
            toastNotify.error(error.response?.data?.message || "Upload failed");
        } finally {
            delete cancelControllers.current[batchId];
        }
    };

    const handleFiles = (files) => {
        const selectedFiles = Array.from(files || []);
        const selectedUploadFiles = multiple ? selectedFiles : selectedFiles.slice(0, 1);
        const batchId = `upload-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const nextItems = selectedUploadFiles
            .filter((file) => {
                const validationMessage = validateUploadFile(file, fileType, mediaSettings) || validateFile?.(file);
                if (validationMessage) {
                    toastNotify.error(validationMessage);
                    return false;
                }

                return true;
            })
            .map((file, index) => ({
                batchId,
                id: `${file.name}-${file.size}-${Date.now()}-${index}`,
                file,
                extension: fileExtension(file.name),
                name: file.name,
                preview_url: isImageFile(file) ? URL.createObjectURL(file) : "",
                progress: 0,
                status: "pending",
                type: file.type,
                size: formatBytes(file.size),
                size_bytes: file.size,
            }));

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }

        if (!nextItems.length) {
            return;
        }

        if (uploadMode === "direct") {
            const directItems = nextItems.map((item) => ({
                ...item,
                progress: 100,
                status: "complete",
            }));

            onUploaded?.(directItems);
            return;
        }

        setUploadQueue((current) => [...current, ...nextItems]);
        uploadFiles(nextItems);
    };

    const cancelUpload = (id) => {
        const queueItem = uploadQueueRef.current.find((item) => item.id === id);
        const batchId = queueItem?.batchId || id;
        cancelControllers.current[batchId]?.abort?.();
        setUploadQueue((current) => {
            current
                .filter((item) => item.batchId === batchId || item.id === id)
                .forEach((item) => revokePreviewUrl(item.preview_url));

            return current.filter((item) => item.batchId !== batchId && item.id !== id);
        });
    };

    const openFilePicker = () => {
        if (disabled) {
            return;
        }

        fileInputRef.current?.click();
    };

    const handleDrop = (event) => {
        event.preventDefault();
        setDragging(false);

        if (disabled || triggerVariant !== "dropzone") {
            return;
        }

        handleFiles(event.dataTransfer.files);
    };

    const handleDragOver = (event) => {
        if (triggerVariant !== "dropzone") {
            return;
        }

        event.preventDefault();

        if (!disabled) {
            setDragging(true);
        }
    };

    const handleDragLeave = (event) => {
        if (event.currentTarget.contains(event.relatedTarget)) {
            return;
        }

        setDragging(false);
    };

    return (
        <div className="space-y-2">
            {renderTrigger ? (
                renderTrigger({ disabled, open: openFilePicker })
            ) : triggerVariant === "dropzone" ? (
                <button
                    type="button"
                    title={buttonText}
                    disabled={disabled}
                    className={`flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
                        dragging
                            ? "border-sky-400 bg-sky-50"
                            : "border-slate-300 bg-white hover:border-sky-300 hover:bg-sky-50/50"
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                    onClick={openFilePicker}
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                >
                    <UploadCloud className="mb-3 size-8 text-slate-400" strokeWidth={1.8} />
                    <span className="text-sm font-semibold text-slate-800">
                        {triggerTitle || "Drag & drop or click to upload"}
                    </span>
                    <span className="mt-1 text-xs text-slate-500">
                        {triggerHelpText || "Upload images, videos, audio, documents, and archives."}
                    </span>
                </button>
            ) : (
                <Button
                    type="button"
                    title={buttonText}
                    variant="outline"
                    disabled={disabled}
                    onClick={openFilePicker}
                >
                    {icon}
                    {buttonText}
                </Button>
            )}
            <input
                ref={fileInputRef}
                type="file"
                multiple={multiple}
                hidden
                accept={accept ?? getUploadAcceptForFileType(mediaSettings, fileType)}
                onChange={(event) => handleFiles(event.target.files)}
            />
            {!hideQueue && uploadQueue.length > 0 && queueVariant === "tiles" ? (
                <AttachmentComposer
                    className={queueClassName}
                    uploadItems={uploadQueue.map((item) => ({
                        ...item,
                        onRemove: () => cancelUpload(item.id),
                    }))}
                    variant="tiles"
                />
            ) : null}
            {!hideQueue && uploadQueue.length > 0 && queueVariant !== "tiles" ? (
                <AttachmentComposer
                    className={`min-w-72 bg-white ${queueClassName}`}
                    uploadItems={uploadQueue.map((item) => ({
                        ...item,
                        onRemove: () => cancelUpload(item.id),
                    }))}
                    variant="list"
                />
            ) : null}
        </div>
    );
}

function normalizeUploadedMediaResponse(responseData) {
    const items = Array.isArray(responseData) ? responseData : responseData ? [responseData] : [];

    return items.map((item) => normalizeUploadedMedia(item?.image || item)).filter(Boolean);
}

function normalizeUploadedMedia(media = {}) {
    const url = media?.url || media?.path || "";
    if (!url) {
        return null;
    }

    return {
        id: media.id || "",
        media_id: media.id || "",
        url,
        thumb_url: media.thumb_url || "",
        name: media.original_name || media.name || fileNameFromUrl(url),
        type: media.mime_type || media.type || "",
        size: media.size || formatBytes(media.size_bytes),
        size_bytes: media.size_bytes || "",
    };
}

function fileNameFromUrl(url = "") {
    const cleanUrl = String(url).split("?")[0];
    const fileName = cleanUrl.split("/").filter(Boolean).pop();

    if (!fileName) {
        return "Attachment";
    }

    try {
        return decodeURIComponent(fileName);
    } catch {
        return fileName;
    }
}

function fileExtension(name = "") {
    const extension = String(name || "")
        .split(".")
        .pop();

    return extension && extension !== name ? extension.toLowerCase().slice(0, 8) : "";
}

function isImageFile(file) {
    return (
        String(file?.type || "").startsWith("image/") ||
        /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i.test(file?.name || "")
    );
}

function revokePreviewUrl(url) {
    if (url) {
        URL.revokeObjectURL(url);
    }
}

function formatBytes(bytes) {
    const value = Number(bytes || 0);
    if (!value) {
        return "";
    }

    const units = ["B", "KB", "MB", "GB"];
    const unitIndex = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
    const size = value / 1024 ** unitIndex;

    return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}
