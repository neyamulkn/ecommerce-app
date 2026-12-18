import { Check, Download, Eye, FileText, LoaderCircle, Lock, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import FileViewerModal from "@backend/components/media/file/FileViewerModal";
import MessageEditDialog from "@backend/components/message/MessageEditDialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import { useAuth } from "@backend/contexts/AuthContext";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { formatDate, formatDateTime as formatAdminDateTime, formatTime as formatAdminTime, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import useSupportTicketAttachmentUrl from "../../hooks/useSupportTicketAttachmentUrl";
import { supportTicketService } from "../../services/supportTicketService";

export default function SupportTicketConversationThread({
    attachmentLimits = {
        allowed_extensions: ["pdf", "jpg", "jpeg", "png", "webp", "txt", "csv", "docx", "xlsx"],
        max_files: 5,
        max_file_mb: 5,
    },
    emptyText = "No replies yet.",
    onDownload,
    onReplyDeleted,
    onReplyUpdated,
    replies,
    ticketId,
}) {
    const { user: authUser } = useAuth();
    const confirmModal = useConfirmAlertModalHook();
    const [previewFiles, setPreviewFiles] = useState([]);
    const [editReply, setEditReply] = useState(null);
    const [saving, setSaving] = useState(false);
    const groups = useMemo(() => groupByDay(replies), [replies]);

    const openEdit = (reply) => {
        setEditReply(reply);
    };

    const saveEdit = async ({ body, files, removeAttachmentIds }) => {
        if (!editReply) return;

        setSaving(true);
        try {
            const response = await supportTicketService.updateReply(ticketId, editReply.id, {
                message: body,
                is_internal: Boolean(editReply.is_internal),
            }, files, removeAttachmentIds);
            onReplyUpdated?.(response.data?.data);
            setEditReply(null);
            toastNotify.success("Message updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not update this message.");
        } finally {
            setSaving(false);
        }
    };

    const removeReply = async (reply) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete this message?",
            message: "The message will be removed from this ticket conversation. The action remains in Activity & automation.",
            confirmText: "Delete message",
            type: "danger",
        });
        confirmModal.handleAlertClose();
        if (!confirmed) return;

        try {
            await supportTicketService.deleteReply(ticketId, reply.id);
            onReplyDeleted?.(reply.id);
            toastNotify.success("Message deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not delete this message.");
        }
    };

    if (!replies.length) {
        return <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900">{emptyText}</div>;
    }

    return (
        <>
            <div className="space-y-5">
                {groups.map((group) => (
                    <section key={group.key} className="space-y-4">
                        <div className="flex items-center gap-3 py-1">
                            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                            <span className="text-[11px] font-semibold text-slate-400">{group.label}</span>
                            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                        </div>
                        {group.items.map((reply) => (
                            <Message
                                key={reply.id}
                                reply={reply}
                                onDelete={removeReply}
                                onDownload={onDownload}
                                onEdit={openEdit}
                                onPreview={(attachment) => setPreviewFiles([attachment])}
                                ticketId={ticketId}
                                currentUserId={authUser?.id}
                            />
                        ))}
                    </section>
                ))}
            </div>

            <FileViewerModal files={previewFiles} open={previewFiles.length > 0} onClose={() => setPreviewFiles([])} />

            <MessageEditDialog
                busy={saving}
                limits={attachmentLimits}
                message={editReply}
                onClose={() => setEditReply(null)}
                onSave={saveEdit}
                open={Boolean(editReply)}
                supportsAttachments
            />
            <ConfirmAlertModal
                alertModalContent={confirmModal.alertModalContent}
                handleAlertConfirm={confirmModal.handleAlertConfirm}
                handleAlertClose={confirmModal.handleAlertClose}
            />
        </>
    );
}

function Message({ currentUserId, reply, onDelete, onDownload, onEdit, onPreview, ticketId }) {
    const isStaff = reply.author_type === "staff";
    const isInternal = Boolean(reply.is_internal);

    if (reply.author_type === "system") {
        return <div className="flex items-center justify-center"><span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500 dark:bg-slate-800">{reply.message}</span></div>;
    }

    const seenBy = reply.staff_seen_by || [];
    const isOwn = isStaff
        && currentUserId !== null
        && currentUserId !== undefined
        && String(reply.author_id) === String(currentUserId);
    const authorLabel = isOwn ? "You" : (reply.author_name || (isStaff ? "Staff" : "Customer"));
    const edited = reply.updated_at && reply.created_at && Math.abs(new Date(reply.updated_at) - new Date(reply.created_at)) > 1000;

    return (
        <article className={`flex gap-2.5 ${isStaff ? "flex-row-reverse" : ""}`}>
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isStaff ? "bg-cPrimary50 text-cPrimary700" : "bg-slate-200 text-slate-600"}`}>
                {(reply.author_name || "?").charAt(0).toUpperCase()}
            </span>
            <div className={`flex max-w-[86%] flex-col gap-1.5 sm:max-w-[78%] ${isStaff ? "items-end" : "items-start"}`}>
                <div className="flex items-center gap-2 px-1 text-[11px] text-slate-400">
                    <strong className="font-semibold text-slate-600 dark:text-slate-300">{authorLabel}</strong>
                    <span>{formatTime(reply.created_at)}</span>
                    {edited ? <span>Edited</span> : null}
                    {(reply.can_edit || reply.can_delete) ? (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button type="button" title="Message actions" className="rounded-md p-1 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"><MoreHorizontal size={15} /></button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align={isStaff ? "end" : "start"}>
                                {reply.can_edit ? <DropdownMenuItem onClick={() => onEdit(reply)}><Pencil size={14} />Edit message</DropdownMenuItem> : null}
                                {reply.can_delete ? <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => onDelete(reply)}><Trash2 size={14} />Delete message</DropdownMenuItem> : null}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    ) : null}
                </div>

                {reply.message?.trim() ? (
                    <div className={`rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${isInternal ? "border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/30 dark:bg-amber-950/20 dark:text-amber-200" : isStaff ? "bg-cPrimary600 text-white" : "border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"}`}>
                        {isInternal ? <p className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide opacity-70"><Lock size={10} />Internal note</p> : null}
                        <p className="whitespace-pre-wrap">{reply.message}</p>
                    </div>
                ) : null}

                <Attachments attachments={reply.attachments || []} onDownload={onDownload} onPreview={onPreview} ticketId={ticketId} />

                {!isStaff && seenBy.length ? (
                    <p className="flex max-w-full items-center gap-1 px-1 text-[10px] text-slate-400" title={seenBy.map((staff) => `${staff.name} viewed ${formatDateTime(staff.read_at)}`).join("\n")}>
                        <Eye size={11} />Seen by <span className="truncate font-semibold">{seenBy.map((staff) => staff.name).join(", ")}</span>
                    </p>
                ) : null}
                {isStaff ? <p className="flex items-center gap-1 px-1 text-[10px] text-slate-400"><Check size={11} />Replied by {authorLabel}</p> : null}
            </div>
        </article>
    );
}

function Attachments({ attachments, onDownload, onPreview, ticketId }) {
    if (!attachments.length) return null;

    return (
        <div className="flex max-w-full flex-wrap gap-2">
            {attachments.map((attachment) => {
                const name = attachment.file_name || attachment.name || "File";
                const extension = fileExtension(name);
                const image = String(attachment.file_type || attachment.type || "").startsWith("image/") || /^(avif|bmp|gif|jpe?g|png|svg|webp)$/.test(extension.toLowerCase());
                const size = formatBytes(attachment.file_size || attachment.size_bytes);

                return image || extension.toLowerCase() === "pdf" ? (
                    <PreviewableAttachment key={attachment.id} attachment={attachment} extension={extension} image={image} name={name} onDownload={onDownload} onPreview={onPreview} size={size} ticketId={ticketId} />
                ) : (
                    <button
                        key={attachment.id}
                        type="button"
                        onClick={() => onDownload?.(attachment)}
                        title={name}
                        className="flex w-20 shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-white p-2 shadow-sm hover:border-cPrimary300 dark:border-slate-700 dark:bg-slate-900"
                    >
                        <span className="flex h-14 w-full items-center justify-center rounded-md bg-slate-100 text-slate-500 dark:bg-slate-800">
                            <span className="flex flex-col items-center"><FileText size={18} /><span className="mt-1 max-w-12 truncate text-[9px] font-bold uppercase">{extension || "FILE"}</span></span>
                        </span>
                        <span className="mt-1.5 text-[10px] font-medium text-slate-400">{size || "File"}</span>
                    </button>
                );
            })}
        </div>
    );
}

function PreviewableAttachment({ attachment, extension, image, name, onDownload, onPreview, size, ticketId }) {
    const { error, loading, url } = useSupportTicketAttachmentUrl(ticketId, attachment);
    const previewFile = url ? { ...attachment, url } : null;

    const openFile = () => {
        if (previewFile) onPreview(previewFile);
        else if (error) onDownload?.(attachment);
    };

    return (
        <button
            type="button"
            onClick={openFile}
            title={name}
            className="group flex w-20 shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-white p-2 shadow-sm hover:border-cPrimary300 dark:border-slate-700 dark:bg-slate-900"
        >
            <span className="flex h-14 w-full items-center justify-center overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
                {loading ? <LoaderCircle size={18} className="animate-spin text-slate-400" /> : image && url ? <img src={url} alt="" className="h-full w-full object-cover transition group-hover:scale-105" /> : <span className="flex flex-col items-center text-slate-500"><FileText size={18} /><span className="mt-1 text-[9px] font-bold uppercase">{extension}</span></span>}
            </span>
            <span className="mt-1.5 text-[10px] font-medium text-slate-400">{size || (image ? "Image" : "PDF")}</span>
        </button>
    );
}

function groupByDay(replies) {
    return replies.reduce((groups, reply) => {
        const date = new Date(reply.created_at);
        const key = Number.isNaN(date.getTime()) ? "unknown" : getAdminDateInputValue(date);
        const last = groups.at(-1);
        if (last?.key === key) last.items.push(reply);
        else groups.push({ key, label: dayLabel(date), items: [reply] });
        return groups;
    }, []);
}

function dayLabel(date) {
    if (Number.isNaN(date.getTime())) return "Earlier";
    const today = getAdminDateInputValue(new Date());
    const yesterday = new Date(`${today}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const key = getAdminDateInputValue(date);
    if (key === today) return "Today";
    if (key === yesterday.toISOString().slice(0, 10)) return "Yesterday";
    return formatDate(date);
}

function formatTime(value) {
    return value ? formatAdminTime(value) : "";
}

function formatDateTime(value) {
    return value ? formatAdminDateTime(value) : "";
}

function fileExtension(name) {
    const parts = String(name).split(".");
    return parts.length > 1 ? parts.pop().toUpperCase() : "FILE";
}

function formatBytes(bytes) {
    const value = Number(bytes || 0);
    if (!value) return "";
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
    return `${(value / 1024 / 1024).toFixed(1)} MB`;
}
