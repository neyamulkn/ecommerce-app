import { FileText, Images, Paperclip, Plus, Send, UploadCloud } from "lucide-react";
import { useMemo, useState } from "react";

import AttachmentComposer from "@backend/components/media/file/AttachmentComposer";
import MediaFileUploader from "@backend/components/media/file/MediaFileUploader";
import BaseRichTextEditor from "@backend/components/text-editor/BaseRichTextEditor";
import { sanitizeHtml } from "@backend/components/text-editor/utils/html";
import { Button } from "@backend/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import MediaManagerModal from "@backend/modal/media/MediaManagerModal";

const MESSAGE_TOOLBAR_OPTIONS = [
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["blockquote", "link"],
    ["clean"],
];

const MESSAGE_FORMATS = ["bold", "italic", "underline", "list", "blockquote", "link"];

export default function MessageComposer({
    attachments = {},
    onChange,
    onClear,
    onSubmit,
    options = {},
    value = "",
}) {
    const [mediaOpen, setMediaOpen] = useState(false);
    const attachmentConfig = resolveAttachmentConfig(attachments);
    const composerOptions = resolveComposerOptions(options);
    const {
        folderId,
        folderName,
        files,
        fileType,
        multiple,
        onAdd,
        onQueueChange,
        onRemove,
        onUploadingChange,
        sourceActions,
        uploadButtonText,
        uploadQueue,
        variant: attachmentLayout,
    } = attachmentConfig;
    const {
        canClear,
        className,
        clearAlwaysVisible,
        clearLabel,
        disabled,
        editor,
        hint,
        maxHeight,
        minHeight,
        placeholder,
        saving,
        submitLabel,
    } = composerOptions;
    const [activeLibraryFileType, setActiveLibraryFileType] = useState(fileType);
    const canUpload = sourceActions.some((source) => source.key === "upload");
    const canUseLibrary = sourceActions.some((source) => source.kind === "library");
    const hasAttachments = files.length > 0;
    const hasUploadItems = uploadQueue.length > 0;
    const body = editor === "plain" ? String(value || "").trim() : sanitizeHtml(value).trim();
    const hasDraft = Boolean(body || hasAttachments);
    const isBusy = Boolean(disabled || saving);
    const submitDisabled = isBusy || hasUploadItems || !hasDraft;
    const showClear = canClear && (clearAlwaysVisible || hasDraft);
    const attachmentHint = useMemo(() => {
        if (hasAttachments) {
            return `${files.length} file${files.length === 1 ? "" : "s"} attached`;
        }

        return hint;
    }, [files.length, hasAttachments, hint]);

    const clearComposer = () => {
        if (onClear) {
            onClear();
            return;
        }

        onChange?.("");
    };

    const selectMedia = (selection) => {
        const selectedItems = Array.isArray(selection) ? selection : selection ? [selection] : [];
        const normalizedItems = selectedItems
            .map(normalizeSelectedMedia)
            .filter((item) => item.url);

        if (normalizedItems.length > 0) {
            onAdd?.(normalizedItems);
        }

        setMediaOpen(false);
    };

    const openLibrary = (nextFileType = fileType) => {
        setActiveLibraryFileType(nextFileType);
        setMediaOpen(true);
    };

    const renderAttachmentMenu = (openUpload) => (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    title="Add attachment"
                    variant="outline"
                    className="h-9 w-9 rounded-full p-0"
                    disabled={isBusy}
                >
                    <Plus size={17} />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
                {canUpload ? (
                    <DropdownMenuItem onSelect={() => window.setTimeout(openUpload, 0)}>
                        <UploadCloud size={15} />
                        Upload file
                    </DropdownMenuItem>
                ) : null}
                {canUseLibrary ? (
                    sourceActions
                        .filter((source) => source.kind === "library")
                        .map((source) => (
                            <DropdownMenuItem
                                key={source.key}
                                onSelect={() => openLibrary(source.fileType)}
                            >
                                {source.icon}
                                {source.label}
                            </DropdownMenuItem>
                        ))
                ) : null}
            </DropdownMenuContent>
        </DropdownMenu>
    );

    return (
        <>
            <div
                className={`message-composer overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition focus-within:border-sky-300 focus-within:ring-4 focus-within:ring-sky-50 ${isBusy ? "opacity-80" : ""} ${className}`}
            >
                <style>
                    {`
                        .message-composer .ql-toolbar {
                            border: 0;
                            border-bottom: 1px solid #eef2f7;
                            background: #ffffff;
                            display: flex;
                            flex-wrap: wrap;
                            gap: 4px;
                            padding: 8px 10px 6px;
                        }
                        .message-composer .ql-toolbar .ql-formats {
                            display: inline-flex;
                            align-items: center;
                            gap: 2px;
                            margin-right: 4px;
                        }
                        .message-composer .ql-toolbar button {
                            width: 28px;
                            height: 28px;
                            border-radius: 8px;
                            color: #64748b;
                            transition: background-color 150ms ease, color 150ms ease;
                        }
                        .message-composer .ql-toolbar button:hover,
                        .message-composer .ql-toolbar button:focus,
                        .message-composer .ql-toolbar button.ql-active {
                            background: #e0f2fe;
                            color: #0369a1;
                        }
                        .message-composer .ql-toolbar button svg {
                            width: 16px;
                            height: 16px;
                        }
                        .message-composer .ql-container {
                            border: 0;
                            font-family: inherit;
                            font-size: 0.875rem;
                        }
                        .message-composer .ql-editor {
                            color: #334155;
                            line-height: 1.6;
                            max-height: ${maxHeight}px;
                            min-height: ${minHeight}px;
                            overflow-y: auto;
                            padding: 12px 14px;
                        }
                        .message-composer .ql-editor p {
                            margin-bottom: 0.35rem;
                        }
                        .message-composer .ql-editor p:last-child {
                            margin-bottom: 0;
                        }
                        .message-composer .ql-editor.ql-blank::before {
                            color: #94a3b8;
                            font-style: normal;
                            left: 14px;
                            right: 14px;
                        }
                    `}
                </style>

                {editor === "plain" ? (
                    <textarea
                        className="block w-full resize-none border-0 px-3.5 py-3 text-sm leading-6 text-slate-700 outline-none placeholder:text-slate-400 disabled:bg-white"
                        disabled={isBusy}
                        maxLength={10000}
                        onChange={(event) => onChange?.(event.target.value)}
                        placeholder={placeholder}
                        rows={Math.max(2, Math.ceil(minHeight / 28))}
                        style={{ maxHeight }}
                        value={value}
                    />
                ) : (
                    <BaseRichTextEditor
                        disabled={isBusy}
                        formats={MESSAGE_FORMATS}
                        maxHeight={maxHeight}
                        minHeight={minHeight}
                        onChange={onChange}
                        placeholder={placeholder}
                        toolbarOptions={MESSAGE_TOOLBAR_OPTIONS}
                        value={value}
                    />
                )}

                {hasAttachments || hasUploadItems ? (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-2">
                        <AttachmentComposer
                            attachments={files}
                            onRemove={(attachment) => onRemove?.(attachment.url, attachment)}
                            uploadItems={uploadQueue}
                            variant={attachmentLayout}
                        />
                    </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-3 py-2.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {canUpload ? (
                            <MediaFileUploader
                                buttonText={uploadButtonText}
                                disabled={isBusy}
                                fileType={fileType}
                                folderId={folderId}
                                folderName={folderName}
                                hideQueue
                                icon={<Paperclip size={16} />}
                                multiple={multiple}
                                onLoadingChange={onUploadingChange}
                                onQueueChange={onQueueChange}
                                onUploaded={onAdd}
                                queueVariant={attachmentLayout}
                                renderTrigger={({ open }) => renderAttachmentMenu(open)}
                            />
                        ) : canUseLibrary ? (
                            renderAttachmentMenu(() => {})
                        ) : null}
                        <span className="hidden text-xs text-slate-400 sm:inline">
                            {attachmentHint}
                        </span>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                        {showClear ? (
                            <Button
                                type="button"
                                title="Clear message"
                                variant="outline"
                                className="h-9 px-3 text-xs"
                                disabled={isBusy}
                                onClick={clearComposer}
                            >
                                {clearLabel}
                            </Button>
                        ) : null}
                        <Button
                            type="button"
                            title={submitLabel}
                            className="h-9 gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white shadow-sm hover:bg-slate-700"
                            disabled={submitDisabled}
                            onClick={onSubmit}
                        >
                            <Send size={14} />
                            {hasUploadItems ? "Uploading..." : submitLabel}
                        </Button>
                    </div>
                </div>
            </div>

            {canUseLibrary ? (
                <MediaManagerModal
                    isOpen={mediaOpen}
                    onClose={() => setMediaOpen(false)}
                    onSelect={selectMedia}
                    fileType={activeLibraryFileType}
                    initialFolderId={folderId}
                    initialFolderName={folderName}
                    multiUpload
                    multiSelect={multiple}
                    paginate="button"
                    returnObject
                    showFileTypeFilter={fileType === "all" || activeLibraryFileType === "all"}
                />
            ) : null}
        </>
    );
}

function resolveAttachmentConfig(config = {}) {
    const sourceFileTypes = attachmentSourceFileTypes(config.sources);
    const fileType = normalizeAttachmentFileType(
        config.fileType || (sourceFileTypes.length === 1 ? sourceFileTypes[0] : "all")
    );
    const sourceActions = normalizeAttachmentSources(config.sources, config.onAdd, fileType);

    return {
        fileType,
        files: Array.isArray(config.files) ? config.files : [],
        folderId: config.folderId ?? null,
        folderName: config.folderName ?? "",
        multiple: config.multiple ?? true,
        onAdd: config.onAdd,
        onQueueChange: config.onQueueChange,
        onRemove: config.onRemove,
        onUploadingChange: config.onUploadingChange,
        sourceActions,
        uploadButtonText: config.uploadButtonText || "Attach",
        uploadQueue: Array.isArray(config.uploadQueue) ? config.uploadQueue : [],
        variant: config.variant || "tiles",
    };
}

function normalizeAttachmentFileType(fileType = "all") {
    const selectedType = Array.isArray(fileType) ? fileType[0] : fileType;
    const normalizedType = String(selectedType || "all").trim().toLowerCase();
    const aliases = {
        documents: "document",
        docs: "document",
        files: "all",
    };
    const supportedTypes = ["all", "image", "svg", "video", "audio", "document", "archive"];

    return supportedTypes.includes(aliases[normalizedType] || normalizedType)
        ? aliases[normalizedType] || normalizedType
        : "all";
}

function attachmentSourceFileTypes(sources) {
    const selectedSources = Array.isArray(sources)
        ? sources
        : typeof sources === "string"
          ? [sources]
          : [];

    return uniqueValues(
        selectedSources
            .map((source) => normalizeAttachmentFileType(source))
            .filter((source) => ["image", "video", "document"].includes(source))
    );
}

function normalizeAttachmentSources(sources, hasUploadHandler = false, defaultFileType = "all") {
    const selectedSources = Array.isArray(sources)
        ? sources
        : typeof sources === "string"
          ? [sources]
          : hasUploadHandler
            ? ["upload"]
            : [];
    const normalizedSources = selectedSources
        .map((source) => String(source || "").trim().toLowerCase())
        .map((source) => (source === "documents" || source === "docs" ? "document" : source));

    return uniqueValues(normalizedSources)
        .map((source) => attachmentSourceAction(source, defaultFileType))
        .filter(Boolean);
}

function attachmentSourceAction(source, defaultFileType) {
    const libraryTypes = {
        document: { label: "Choose document", icon: <FileText size={15} />, fileType: "document" },
        image: { label: "Choose image", icon: <Images size={15} />, fileType: "image" },
        video: { label: "Choose video", icon: <Images size={15} />, fileType: "video" },
    };

    if (source === "upload") {
        return { key: "upload", kind: "upload" };
    }

    if (source === "library") {
        return {
            key: "library",
            kind: "library",
            label: "Choose from library",
            icon: <Images size={15} />,
            fileType: defaultFileType,
        };
    }

    if (libraryTypes[source]) {
        return {
            key: source,
            kind: "library",
            ...libraryTypes[source],
        };
    }

    return null;
}

function uniqueValues(values = []) {
    return [...new Set(values.filter(Boolean))];
}

function resolveComposerOptions(options = {}) {
    return {
        canClear: options.canClear ?? true,
        className: options.className || "",
        clearAlwaysVisible: options.clearAlwaysVisible ?? false,
        clearLabel: options.clearLabel || "Clear",
        disabled: options.disabled ?? false,
        editor: options.editor || "rich",
        hint: options.hint || "Share updates, notes, or files",
        maxHeight: options.maxHeight || 220,
        minHeight: options.minHeight || 64,
        placeholder: options.placeholder || "Write a message...",
        saving: options.saving ?? false,
        submitLabel: options.submitLabel || "Send",
    };
}

function normalizeSelectedMedia(media = {}) {
    const item = media?.image || media;
    const url = item?.url || item?.path || "";

    return {
        id: item?.id || "",
        media_id: item?.media_id || item?.id || "",
        name: item?.original_name || item?.name || fileNameFromUrl(url),
        size: item?.size || "",
        size_bytes: item?.size_bytes || "",
        thumb_url: item?.thumb_url || item?.thumbnail_url || item?.thumbnail || "",
        type: item?.mime_type || item?.type || "",
        url,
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
