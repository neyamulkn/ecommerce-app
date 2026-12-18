import { Download, FileText, Paperclip, Plus, UserRound, X } from "lucide-react";

import GlobalAttachmentComposer from "@backend/components/media/file/AttachmentComposer";
import FileViewerModal from "@backend/components/media/file/FileViewerModal";
import MediaFileUploader from "@backend/components/media/file/MediaFileUploader";
import { toastNotify } from "@backend/utils/toast";
import { formatDateTime } from "../../../utils/taskFormatters";
import {
    attachmentExtension,
    attachmentPayload,
    attachmentMeta,
    fileNameFromUrl,
    isImageAttachment,
    normalizeAttachments,
    uniqueAttachments,
} from "../../../utils/taskPageHelpers";
import { useState } from "react";

export default function TaskAttachmentsSection({
    attachments = [],
    autoOpenUploadKey = 0,
    canEdit = false,
    confirmModal,
    onPreview,
    onSaveAttachments,
    saving = false,
}) {
    const [uploading, setUploading] = useState(false);
    const [uploadQueue, setUploadQueue] = useState([]);
    const items = normalizeAttachments(attachments);

    const saveAttachments = async (nextAttachments, message) => {
        await onSaveAttachments(
            attachmentPayload(uniqueAttachments(normalizeAttachments(nextAttachments))),
            message
        );
    };

    const addAttachments = async (selection) => {
        const uploaded = normalizeAttachments(selection);

        if (uploaded.length === 0) {
            return;
        }

        try {
            await saveAttachments(
                [...items, ...uploaded],
                uploaded.length === 1 ? "Attachment added." : "Attachments added."
            );
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to add attachment");
        }
    };

    const removeAttachment = async (attachment) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Remove Attachment",
            message:
                "This file will be removed from the task. Comment attachments will not be changed.",
            type: "danger",
            confirmText: "Remove",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        try {
            await saveAttachments(
                items.filter((item) => item.url !== attachment.url),
                "Attachment removed."
            );
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to remove attachment");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return (
        <section className="border-t pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="flex min-w-0 items-center gap-1 text-sm font-semibold text-slate-700">
                    <Paperclip size={16} />
                    Attachments
                    {items.length > 0 ? (
                        <span className="font-normal text-slate-500">({items.length})</span>
                    ) : null}
                </h3>
                {canEdit ? (
                    <MediaFileUploader
                        autoOpenKey={autoOpenUploadKey}
                        buttonText={items.length > 0 ? "Add" : "Add attachment"}
                        disabled={saving}
                        fileType="all"
                        folderName="Task Managements/Tasks"
                        hideQueue
                        icon={<Plus size={15} />}
                        multiple
                        onLoadingChange={setUploading}
                        onQueueChange={setUploadQueue}
                        onUploaded={addAttachments}
                        queueVariant="tiles"
                    />
                ) : null}
            </div>

            {uploadQueue.length > 0 ? (
                <div className="mb-3 rounded-md border border-slate-100 bg-slate-50 p-2">
                    <GlobalAttachmentComposer uploadItems={uploadQueue} variant="tiles" />
                    {uploading ? (
                        <p className="mt-2 text-xs font-medium text-sky-700">
                            Uploading attachment...
                        </p>
                    ) : null}
                </div>
            ) : null}

            {items.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                    {items.map((attachment) => (
                        <TaskAttachmentCard
                            key={attachment.url}
                            attachment={attachment}
                            canEdit={canEdit}
                            onPreview={onPreview}
                            onRemove={removeAttachment}
                            saving={saving}
                        />
                    ))}
                </div>
            ) : (
                <div className="rounded-md border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-sm text-slate-400">
                    {canEdit
                        ? "No task attachments yet. Add files that belong to the whole task."
                        : "No task attachments."}
                </div>
            )}
        </section>
    );
}

export function AttachmentComposer({
    attachments = [],
    onRemove,
    uploadItems = [],
    variant = "tiles",
}) {
    return (
        <GlobalAttachmentComposer
            attachments={attachments}
            onRemove={(attachment) => onRemove?.(attachment.url, attachment)}
            uploadItems={uploadItems}
            variant={variant}
        />
    );
}

export function AttachmentList({ attachments = [], onPreview }) {
    const items = normalizeAttachments(attachments);

    if (items.length === 0) {
        return null;
    }

    return (
        <div className="mt-3 flex flex-wrap gap-2">
            {items.map((attachment) => (
                <CommentAttachmentPreview
                    key={attachment.url}
                    attachment={attachment}
                    onPreview={onPreview}
                />
            ))}
        </div>
    );
}

function TaskAttachmentCard({ attachment, canEdit = false, onPreview, onRemove, saving = false }) {
    const name = attachment.name || fileNameFromUrl(attachment.url);
    const meta = attachmentMeta(attachment);
    const typeLabel = attachmentExtension(attachment).toUpperCase();
    const uploadedBy = attachment.uploaded_staff?.name || attachment.uploaded_staff?.email || "";
    const uploadedAt = attachment.created_at ? formatDateTime(attachment.created_at) : "";

    return (
        <div
            className="group relative flex w-55 shrink-0 items-center gap-3 rounded-md border border-slate-200 bg-white p-2.5 pr-4 shadow-sm transition hover:border-sky-200 hover:shadow"
            title={name}
        >
            <button
                type="button"
                title={name}
                className="flex min-w-0 flex-1 gap-3 text-left"
                onClick={() => onPreview?.(attachment)}
            >
                <AttachmentPreview attachment={attachment} size="md" />
                <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2 pr-7">
                        <span className="block min-w-0 flex-1 truncate text-sm font-semibold text-slate-700">
                            {name}
                        </span>
                    </span>
                    <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
                        <span className="truncate">{meta}</span>
                    </span>
                    {uploadedBy || uploadedAt ? (
                        <span className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-[11px] text-slate-400">
                            {uploadedBy ? (
                                <>
                                    <UserRound size={11} className="shrink-0" />
                                    <span className="truncate min-w-10">{uploadedBy}</span>
                                </>
                            ) : uploadedAt ? (
                                <span className="truncate">{uploadedAt}</span>
                            ) : null}
                        </span>
                    ) : null}
                </span>
            </button>
            {attachment.url ? (
                <a
                    href={attachment.url}
                    target="_blank"
                    rel="noreferrer"
                    title="Download attachment"
                    className="absolute bottom-2 right-2 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-sky-50 hover:text-sky-700"
                >
                    <Download size={15} />
                </a>
            ) : null}
            {canEdit ? (
                <button
                    type="button"
                    title="Remove attachment"
                    className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-slate-400 shadow-sm transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={saving}
                    onClick={() => onRemove?.(attachment)}
                >
                    <X size={14} />
                </button>
            ) : null}
        </div>
    );
}

function CommentAttachmentPreview({ attachment, onPreview }) {
    const name = attachment.name || "Open attachment";
    const meta = attachmentMeta(attachment);

    return (
        <button
            type="button"
            title={name}
            className="group flex w-20 shrink-0 flex-col items-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 p-2 text-center transition hover:border-sky-300 hover:bg-sky-50"
            onClick={() => onPreview?.(attachment)}
        >
            <AttachmentPreview attachment={attachment} size="sm" />
            <span className="mt-2 block w-full truncate text-[11px] font-medium text-slate-500">
                {meta}
            </span>
        </button>
    );
}

export function AttachmentPreviewDialog({ attachment, onClose }) {
    return <FileViewerModal files={attachment ? [attachment] : []} open={Boolean(attachment)} onClose={onClose} />;
}

export function AttachmentPreview({ attachment, size = "sm" }) {
    const imageUrl = attachment.thumb_url || attachment.url;
    const boxClassName = size === "md" ? "h-14 w-14" : "h-10 w-10";

    if (isImageAttachment(attachment)) {
        return (
            <span
                className={`flex ${boxClassName} shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100 group-hover:border-sky-200`}
            >
                <img
                    src={imageUrl}
                    alt={attachment.name || "Attachment"}
                    className="h-full w-full object-cover"
                    loading="lazy"
                />
            </span>
        );
    }

    return (
        <span
            className={`flex ${boxClassName} shrink-0 flex-col items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-500 group-hover:border-sky-200 group-hover:text-sky-700`}
        >
            <FileText className="h-5 w-5" />
            <span className="mt-0.5 max-w-10 truncate text-[10px] font-semibold uppercase leading-none">
                {attachmentExtension(attachment)}
            </span>
        </span>
    );
}
