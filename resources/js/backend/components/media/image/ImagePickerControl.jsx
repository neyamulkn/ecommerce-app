import { ImagePlus, UploadCloud, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import api from "@backend/api/axios";
import { Button } from "@backend/components/ui/button";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import {
    getUploadAcceptForFileType,
    validateUploadFile,
} from "@backend/modal/media/components/mediaUploadRules";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";
import { toastNotify } from "@backend/utils/toast";

const mediaUrlValue = (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string") return value;
    if (Array.isArray(value)) return value.map((item) => mediaUrlValue(item)).filter(Boolean);
    if (typeof value === "object") {
        return mediaUrlValue(value.url || value.path || value.src || value.image || "");
    }

    return String(value);
};

const normalizeUploadedMediaResponse = (responseData, returnObject = false) => {
    const items = Array.isArray(responseData) ? responseData : responseData ? [responseData] : [];

    return items
        .map((item) => item?.image || item)
        .map((media) => (returnObject ? media : media?.url || media?.path || ""))
        .filter(Boolean);
};

const ImagePickerControl = ({
    label = "Image",
    value = "",
    values = [],
    onChange,
    uploadText,
    mode = "default", // "default" or "media-manager"
    multiple = false,
    fileType = "image",
    folderId = null,
    folderName = "",
    buttonClassName = "",
    previewClassName = "h-24",
    returnObject = false,
    ownerUserId = null,
    visibility = "public",
    libraryVisible = false,
    maxFiles = null,
    MediaPicker = MediaManagerModal,
    uploadMedia,
}) => {
    const mediaSettings = useSiteSetting("media_settings.upload") || {};
    const fileInputRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [uploading, setUploading] = useState(false);
    const resolvedValue = useMemo(() => {
        if (multiple) {
            return Array.isArray(values)
                ? values
                : Array.isArray(value)
                  ? value
                  : mediaUrlValue(value)
                    ? [mediaUrlValue(value)]
                    : [];
        }

        return mediaUrlValue(value);
    }, [multiple, value, values]);

    const handleSelect = (selection) => {
        const resolvedSelection = returnObject ? selection : mediaUrlValue(selection);
        const nextImageUrl = multiple
            ? (Array.isArray(resolvedSelection) ? resolvedSelection : [resolvedSelection]).filter(
                  Boolean
              )
            : Array.isArray(resolvedSelection)
              ? resolvedSelection[0] || ""
              : resolvedSelection;

        if (multiple ? nextImageUrl.length : nextImageUrl) {
            onChange?.(nextImageUrl);
        }
    };

    const uploadFiles = async (files) => {
        const selectedFiles = Array.from(files || []);
        const availableSlots = multiple && maxFiles
            ? Math.max(0, Number(maxFiles) - (Array.isArray(resolvedValue) ? resolvedValue.length : 0))
            : selectedFiles.length;
        const acceptedFiles = multiple
            ? selectedFiles.slice(0, availableSlots)
            : selectedFiles.slice(0, 1);

        if (multiple && maxFiles && selectedFiles.length > availableSlots) {
            toastNotify.error(`You can upload a maximum of ${maxFiles} files.`);
        }

        if (!acceptedFiles.length) return;

        const nextFiles = acceptedFiles.filter((file) => {
            const validationMessage = validateUploadFile(file, fileType, mediaSettings);
            if (validationMessage) {
                toastNotify.error(validationMessage);
                return false;
            }

            return true;
        });

        if (!nextFiles.length) {
            return;
        }

        setUploading(true);

        try {
            let uploadedItems;
            if (uploadMedia) {
                const uploaded = [];
                for (const file of nextFiles) uploaded.push(await uploadMedia(file, fileType));
                uploadedItems = normalizeUploadedMediaResponse(uploaded, returnObject);
            } else {
                const formData = new FormData();
                nextFiles.forEach((file) => formData.append("files[]", file));
                formData.append("file_type", fileType);
                formData.append("visibility", visibility);
                formData.append("library_visible", libraryVisible ? "1" : "0");
                if (ownerUserId) formData.append("owner_user_id", ownerUserId);
                if (folderId) formData.append("folder_id", folderId);
                else if (String(folderName).trim()) formData.append("folder_name", String(folderName).trim());
                const response = await api.post("/media", formData, {
                    headers: { "Content-Type": "multipart/form-data" },
                });
                uploadedItems = normalizeUploadedMediaResponse(response.data, returnObject);
            }

            if (!uploadedItems.length) {
                toastNotify.error("Upload failed");
                return;
            }

            if (multiple) {
                const nextValues = Array.from(
                    new Set([
                        ...(Array.isArray(resolvedValue) ? resolvedValue : []),
                        ...uploadedItems,
                    ])
                );
                onChange?.(nextValues);
            } else {
                onChange?.(uploadedItems[0]);
            }
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Upload failed");
        } finally {
            setUploading(false);
        }
    };

    const openFilePicker = () => {
        if (uploading) return;
        fileInputRef.current?.click();
    };

    const handleDrop = async (event) => {
        event.preventDefault();
        setIsDragging(false);
        await uploadFiles(event.dataTransfer.files);
    };

    const removeSingle = () => onChange?.("");
    const removeFromMultiple = (index) => {
        const nextValues = (Array.isArray(resolvedValue) ? resolvedValue : []).filter(
            (_, itemIndex) => itemIndex !== index
        );
        onChange?.(nextValues);
    };

    if (mode === "icon") {
        return (
            <>
                <button
                    type="button"
                    title={
                        uploading
                            ? "Uploading"
                            : resolvedValue
                              ? `Replace ${label}`
                              : uploadText || `Upload ${label}`
                    }
                    onClick={openFilePicker}
                    disabled={uploading}
                    className={
                        buttonClassName ||
                        "inline-flex size-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-cPrimary600 hover:text-cPrimary600 disabled:cursor-not-allowed disabled:opacity-60"
                    }
                >
                    <UploadCloud size={16} />
                </button>
                <input
                    ref={fileInputRef}
                    type="file"
                    hidden
                    accept={getUploadAcceptForFileType(mediaSettings, fileType)}
                    onChange={(event) => uploadFiles(event.target.files)}
                />
            </>
        );
    }

    if (mode === "default") {
        return (
            <div className="space-y-2">
                <p className="text-fs14 font-medium text-cMainBlack dark:text-white">{label}</p>
                {multiple ? (
                    <div className="space-y-3">
                        <button
                            type="button"
                            title={uploading ? "Uploading" : uploadText || `Upload ${label}`}
                            onClick={openFilePicker}
                            onDragOver={(event) => {
                                event.preventDefault();
                                setIsDragging(true);
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={handleDrop}
                            className={`flex min-h-24 w-full flex-col items-center justify-center gap-2 rounded-[5px] border border-dashed bg-white px-4 py-4 text-sm font-medium transition dark:bg-cDarkView ${
                                isDragging
                                    ? "border-cPrimary600 text-cPrimary600"
                                    : "border-cGray200 text-cTextLightGray hover:border-cPrimary600 hover:text-cPrimary600 dark:border-cDarkCharcoal"
                            }`}
                        >
                            <UploadCloud size={18} />
                            <span>
                                {uploading ? "Uploading..." : uploadText || `Upload ${label}`}
                            </span>
                            <span className="text-xs font-normal">
                                Drag and drop files here or click to choose
                            </span>
                        </button>

                        <input
                            ref={fileInputRef}
                            type="file"
                            hidden
                            multiple
                            accept={getUploadAcceptForFileType(mediaSettings, fileType)}
                            onChange={(event) => uploadFiles(event.target.files)}
                        />

                        {(Array.isArray(resolvedValue) ? resolvedValue : []).length > 0 ? (
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {(Array.isArray(resolvedValue) ? resolvedValue : []).map(
                                    (item, index) => (
                                        <div
                                            key={`${item?.id || mediaUrlValue(item) || index}-${index}`}
                                            className="relative overflow-hidden rounded-[5px] border border-cGray200 bg-white p-1.5 dark:border-cDarkCharcoal dark:bg-cDarkView"
                                        >
                                            <img
                                                src={mediaUrlValue(item)}
                                                alt={`${label} ${index + 1}`}
                                                className="h-28 w-full rounded-[5px] object-cover"
                                            />
                                            <button
                                                type="button"
                                                title="Remove image"
                                                onClick={() => removeFromMultiple(index)}
                                                className="absolute right-2 top-2 rounded-[5px] bg-white p-1 text-red-600 shadow transition hover:bg-red-50"
                                            >
                                                <X size={15} />
                                            </button>
                                        </div>
                                    )
                                )}
                            </div>
                        ) : null}
                    </div>
                ) : (
                    <div
                        role="button"
                        tabIndex={0}
                        onClick={openFilePicker}
                        onDragOver={(event) => {
                            event.preventDefault();
                            setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={handleDrop}
                        onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                openFilePicker();
                            }
                        }}
                        className={`group relative flex min-h-40 w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[10px] border border-dashed bg-white p-3 text-center transition dark:bg-cDarkView ${
                            isDragging
                                ? "border-cPrimary600"
                                : "border-cGray200 hover:border-cPrimary600 dark:border-cDarkCharcoal"
                        }`}
                    >
                        {resolvedValue ? (
                            <img
                                src={resolvedValue}
                                alt={label}
                                className="absolute inset-0 h-full w-full object-cover"
                            />
                        ) : null}
                        <div
                            className={`absolute inset-0 ${resolvedValue ? "bg-black/25" : "bg-transparent"}`}
                        />
                        <div className="relative z-10 flex flex-col items-center gap-2 text-gray-500 transition group-hover:text-cPrimary600 dark:text-cDarkTextLightGray">
                            <UploadCloud size={22} />
                            <span className="text-sm font-medium">
                                {uploading
                                    ? "Uploading..."
                                    : resolvedValue
                                      ? "Drop to replace image"
                                      : uploadText || `Upload ${label}`}
                            </span>
                            <span className="text-xs">Drag and drop or click to choose</span>
                        </div>
                        {resolvedValue ? (
                            <button
                                type="button"
                                title={`Remove ${label}`}
                                onClick={(event) => {
                                    event.stopPropagation();
                                    removeSingle();
                                }}
                                className="absolute right-2 top-2 z-20 rounded-[5px] bg-white p-1 text-red-600 shadow transition hover:bg-red-50"
                            >
                                <X size={15} />
                            </button>
                        ) : null}
                        <input
                            ref={fileInputRef}
                            type="file"
                            hidden
                            accept={getUploadAcceptForFileType(mediaSettings, fileType)}
                            onChange={(event) => uploadFiles(event.target.files)}
                        />
                    </div>
                )}
            </div>
        );
    }

    return (
        <>
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <p className="text-fs14 font-medium text-cMainBlack dark:text-white">{label}</p>
                    {resolvedValue ? (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setOpen(true)}
                            className="h-8 gap-1.5 px-2 text-xs"
                        >
                            <ImagePlus size={14} />
                            Change
                        </Button>
                    ) : null}
                </div>

                {resolvedValue ? (
                    <div className="relative overflow-hidden rounded-[5px] border border-cGray200 bg-white p-1.5 dark:border-cDarkCharcoal dark:bg-cDarkView">
                        <img
                            src={resolvedValue}
                            alt={label}
                            className={`${previewClassName} w-full rounded-[5px] object-cover`}
                        />
                        <button
                            type="button"
                            title={`Remove ${label}`}
                            onClick={() => onChange?.("")}
                            className="absolute right-2.5 top-2.5 rounded-[5px] bg-white p-1 text-red-600 shadow transition hover:bg-red-50"
                        >
                            <X size={15} />
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        className="flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-[5px] border border-dashed border-cGray200 bg-white px-3 text-sm font-medium text-cTextLightGray transition hover:border-cPrimary600 hover:text-cPrimary600 dark:border-cDarkCharcoal dark:bg-cDarkView"
                    >
                        <ImagePlus size={16} />
                        <span>{uploadText || `Upload ${label}`}</span>
                    </button>
                )}
            </div>

            <MediaPicker
                isOpen={open}
                onClose={() => setOpen(false)}
                onSelect={handleSelect}
                initialFolderId={folderId}
                initialFolderName={folderName}
                fileType="image"
                multiUpload
                multiSelect={multiple}
                paginate="button"
                returnObject={returnObject}
            />
        </>
    );
};

export default ImagePickerControl;
