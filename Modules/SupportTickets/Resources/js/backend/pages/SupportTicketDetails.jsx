import {
    AlertTriangle, ArrowLeft, CalendarDays,
    CheckCircle2, CircleDot, Download, FileText, Flag, FolderOpen,
    Hash, Lock, MoreHorizontal, Paperclip, Plus,
    History, RefreshCw, Send, ShoppingBag, Tag, Timer, Trash2,
    Truck, User, UserRound, X, XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";


import GlobalAttachmentComposer from "@backend/components/media/file/AttachmentComposer";
import FileViewerModal from "@backend/components/media/file/FileViewerModal";
import MediaFileUploader from "@backend/components/media/file/MediaFileUploader";

import { Button } from "@backend/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import { toastNotify } from "@backend/utils/toast";

import useSupportTicketConversation from "../hooks/useSupportTicketConversation";
import useSupportTicketAttachmentUrl from "../hooks/useSupportTicketAttachmentUrl";
import { labelize, STATUSES, supportTicketService } from "../services/supportTicketService";
import SupportTicketAssignees from "./components/SupportTicketAssignees";
import SupportTicketConversationThread from "./components/SupportTicketConversationThread";
import SupportTicketEarlierMessages from "./components/SupportTicketEarlierMessages";
import SupportTicketReplyComposer from "./components/SupportTicketReplyComposer";
import { formatDate, formatTime } from "@backend/utils/adminDateTimeFormat";

/* ── design tokens (matching TaskManagement) ── */
const STATUS_BADGE = {
    open:               "border-blue-200 bg-blue-50 text-blue-700",
    in_progress:        "border-violet-200 bg-violet-50 text-violet-700",
    awaiting_response:  "border-amber-200 bg-amber-50 text-amber-700",
    pending:            "border-amber-200 bg-amber-50 text-amber-700",
    resolved:           "border-emerald-200 bg-emerald-50 text-emerald-700",
    closed:             "border-slate-200 bg-slate-100 text-slate-500",
};
const PRIO_BADGE = {
    low:    "border-slate-200 bg-slate-50 text-slate-500",
    medium: "border-blue-200 bg-blue-50 text-blue-700",
    high:   "border-amber-200 bg-amber-50 text-amber-700",
    urgent: "border-red-200 bg-red-50 text-red-700 font-bold",
};
const PRIO_DOT = { low: "bg-slate-400", medium: "bg-blue-500", high: "bg-amber-500", urgent: "bg-red-600" };
const MODULE_ICON = { ecommerce: ShoppingBag, order: ShoppingBag, transport: Truck };

/* ── helpers ── */
function fmtDate(iso) {
    if (!iso) return "—";
    return formatDate(iso) +
        " " + formatTime(iso);
}
function timeAgo(iso) {
    if (!iso) return "—";
    const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
    if (diff < 1)    return "just now";
    if (diff < 60)   return `${diff}m ago`;
    if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
    return fmtDate(iso);
}

/* ── DetailRow — exact TaskManagement pattern ── */
function DetailRow({ icon: Icon, label, children, alignTop = false }) {
    return (
        <div className={`grid min-w-0 grid-cols-[112px_minmax(0,1fr)] gap-4 ${alignTop ? "items-start" : "items-center"}`}>
            <span className="inline-flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Icon size={15} className="shrink-0 text-slate-400" />
                <span>{label}</span>
            </span>
            <div className="min-w-0">{children}</div>
        </div>
    );
}

/* ── Attachment card (matches TaskManagement style) ── */
function AttachmentCard({ attachment, onPreview, onDownload, onRemove, ticketId }) {
    const name = attachment.name || attachment.file_name || attachment.url?.split("/").pop() || "File";
    const ext = (name.split(".").pop() || "FILE").toUpperCase();
    const isImage = /^(JPG|JPEG|PNG|GIF|WEBP|SVG)$/.test(ext);
    const previewable = isImage || ext === "PDF";
    const preview = useSupportTicketAttachmentUrl(ticketId, attachment, previewable);
    const thumbUrl = preview.url || attachment.thumb_url || (!attachment.is_private ? attachment.url : "");
    const previewFile = preview.url ? { ...attachment, url: preview.url } : (!attachment.is_private ? attachment : null);
    const size = formatFileSize(attachment.file_size || attachment.size_bytes);

    const openFile = () => {
        if (previewFile) onPreview?.(previewFile);
        else if (!preview.loading) onDownload?.(attachment);
    };

    return (
        <div className="group relative w-20 shrink-0 rounded-lg border border-slate-200 bg-white p-2 shadow-sm transition hover:border-sky-200 hover:shadow dark:border-slate-700 dark:bg-slate-900">
            <button type="button" onClick={openFile} title={name} className="flex w-full flex-col items-center">
                <span className="flex h-14 w-full items-center justify-center overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
                    {preview.loading ? (
                        <RefreshCw size={17} className="animate-spin text-slate-400" />
                    ) : isImage && thumbUrl ? (
                        <img src={thumbUrl} alt="" className="h-full w-full object-cover transition group-hover:scale-105" />
                    ) : (
                        <span className="flex flex-col items-center text-slate-400"><FileText size={17} /><span className="mt-1 max-w-12 truncate text-[9px] font-bold">{ext}</span></span>
                    )}
                </span>
                <span className="mt-1.5 text-[10px] font-medium text-slate-400">{size || "File"}</span>
            </button>
            <button type="button" onClick={() => onDownload?.(attachment)} title={`Download ${name}`} className="absolute bottom-1.5 right-1.5 hidden size-5 items-center justify-center rounded bg-white/90 text-slate-400 shadow-sm hover:text-sky-700 group-hover:flex dark:bg-slate-800">
                <Download size={11} />
            </button>
            {onRemove ? (
                <button type="button" onClick={() => onRemove(attachment)} title={`Remove ${name}`} className="absolute right-1.5 top-1.5 hidden size-5 items-center justify-center rounded-full bg-white/90 text-slate-400 shadow-sm hover:text-red-600 group-hover:flex dark:bg-slate-800">
                    <X size={11} />
                </button>
            ) : null}
        </div>
    );
}

function formatFileSize(bytes) {
    const value = Number(bytes || 0);
    if (!value) return "";
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
    return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function Bubble({ reply, onDownload }) {
    const isStaff    = reply.author_type === "staff";
    const isInternal = reply.is_internal;
    const isSystem   = reply.author_type === "system";

    if (isSystem) {
        return (
            <div className="flex items-center justify-center gap-2 py-1">
                <div className="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
                <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs text-slate-400 dark:bg-slate-800">{reply.message}</span>
                <div className="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
            </div>
        );
    }

    return (
        <div className={`flex gap-3 ${isStaff ? "flex-row-reverse" : ""}`}>
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isStaff ? "bg-cPrimary50 text-cPrimary700 dark:bg-cPrimary900/30" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                {(reply.author_name || "?").charAt(0).toUpperCase()}
            </div>
            <div className={`max-w-[75%] flex flex-col gap-1 ${isStaff ? "items-end" : "items-start"}`}>
                <div className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    isInternal
                        ? "border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/30 dark:bg-amber-950/20 dark:text-amber-200"
                        : isStaff
                            ? "bg-cPrimary600 text-white"
                            : "border border-slate-200 bg-white text-slate-800 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                }`}>
                    {isInternal && (
                        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide opacity-60">
                            <Lock size={9} />Internal note
                        </div>
                    )}
                    {reply.message}
                </div>
                {(reply.attachments || []).length > 0 ? (
                    <div className="flex max-w-full flex-wrap justify-end gap-1.5">
                        {reply.attachments.map((attachment) => (
                            <button key={attachment.id} type="button" onClick={() => onDownload?.(attachment)} className="inline-flex max-w-52 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:border-sky-300 hover:text-sky-700">
                                <Paperclip size={11} /><span className="truncate">{attachment.file_name || attachment.name}</span>
                            </button>
                        ))}
                    </div>
                ) : null}
                <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span className="font-medium">{reply.author_name}</span>
                    <span>·</span>
                    <span>{timeAgo(reply.created_at)}</span>
                </div>
            </div>
        </div>
    );
}
function SlaIndicator({ deadline, completedAt, breachedAt }) {
    if (!deadline) return <span className="text-sm text-cGray400">Not configured</span>;

    if (completedAt) {
        return <span className="text-xs font-medium text-emerald-600">Met · {fmtDate(completedAt)}</span>;
    }

    const remainingMinutes = Math.ceil((new Date(deadline).getTime() - Date.now()) / 60000);
    const breached = Boolean(breachedAt) || remainingMinutes <= 0;
    const remaining = Math.abs(remainingMinutes);
    const duration = remaining < 60
        ? `${remaining}m`
        : remaining < 1440
            ? `${Math.ceil(remaining / 60)}h`
            : `${Math.ceil(remaining / 1440)}d`;

    return (
        <span className={`text-xs font-semibold ${breached ? "text-red-600" : remainingMinutes <= 120 ? "text-amber-600" : "text-slate-600"}`}>
            {breached ? `Breached ${duration} ago` : `Due in ${duration}`}
        </span>
    );
}

/* ════════════════════════════════════════════════════════════
   MAIN PAGE
════════════════════════════════════════════════════════════ */
export default function SupportTicketDetails() {
    const { id }   = useParams();
    const navigate = useNavigate();
    const {
        appendReply, conversationRef, handleConversationScroll, hasPrevious,
        loadPrevious, loadReplies, loadingPrevious, removeReply, replaceReply, replies, resetReplies, total: replyTotal,
    } = useSupportTicketConversation();

    const [ticket,       setTicket]       = useState(null);
    const [loading,      setLoading]      = useState(true);
    const [message,      setMessage]      = useState("");
    const [internal,     setInternal]     = useState(false);
    const [sending,      setSending]      = useState(false);
    const [replyFiles,   setReplyFiles]   = useState([]);
    const [replyLimits,  setReplyLimits]  = useState(null);
    const [attachments,  setAttachments]  = useState([]);
    const [uploadQueue,  setUploadQueue]  = useState([]);
    const [uploading,    setUploading]    = useState(false);
    const [previewFile,  setPreviewFile]  = useState(null);


    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const [tRes, , optionsRes] = await Promise.all([
                    supportTicketService.show(id),
                    loadReplies(id),
                    supportTicketService.formOptions(),
                ]);
                setTicket(tRes.data?.data);
                setAttachments(tRes.data?.data?.attachments || []);
                setReplyLimits(optionsRes.data?.data?.reply_attachment_limits || null);
            } catch {
                setTicket(null);
                resetReplies();
                toastNotify.error("Could not load this support ticket.");
            } finally { setLoading(false); }
        };
        load();
    }, [id]);


    const refreshTicket = async () => {
        const response = await supportTicketService.show(id);
        const refreshed = response.data?.data || null;
        setTicket(refreshed);
        setAttachments(refreshed?.attachments || []);
    };

    const onUploaded = async (selection) => {
        const uploaded = Array.isArray(selection) ? selection : [selection];
        const mediaIds = uploaded.map((item) => item.media_id || item.id).filter(Boolean);

        if (!mediaIds.length) return;

        try {
            const response = await supportTicketService.attachMedia(id, mediaIds);
            setAttachments(response.data?.data || []);
            toastNotify.success("Ticket file added.");
        } catch (error) {
            await refreshTicket();
            toastNotify.error(error.response?.data?.message || "Could not add the ticket file.");
        } finally {
            setUploadQueue([]);
        }
    };

    const removeAttachment = async (item) => {
        if (!item.id) return;

        try {
            await supportTicketService.removeAttachment(id, item.id);
            setAttachments(prev => prev.filter((attachment) => attachment.id !== item.id));
            toastNotify.success("Ticket file removed.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not remove attachment.");
            await refreshTicket();
        }
    };

    const downloadAttachment = async (item) => {
        try {
            const response = await supportTicketService.downloadAttachment(id, item.id);
            const objectUrl = URL.createObjectURL(response.data);
            const link = document.createElement("a");
            link.href = objectUrl;
            link.download = item.file_name || item.name || "attachment";
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(objectUrl);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not download attachment.");
        }
    };
    const changeStatus = async (status) => {
        try { await supportTicketService.updateStatus(id, status); } catch (error) { toastNotify.error(error.response?.data?.message || "Status update failed."); return; }
        await refreshTicket();
        toastNotify.success(`Status changed to ${labelize(status)}.`);
    };

    const sendReply = async (e) => {
        e.preventDefault();
        const cleanMessage = message.trim();
        if ((!cleanMessage && replyFiles.length === 0) || cleanMessage.length === 1) return;
        setSending(true);
        try {
            const response = await supportTicketService.addReply(id, { message: cleanMessage, is_internal: internal }, replyFiles);
            appendReply(response.data?.data);
            setMessage("");
            setInternal(false);
            setReplyFiles([]);
        } catch (err) { toastNotify.error(err.response?.data?.message || "Failed to send reply."); }
        finally { setSending(false); }
            await refreshTicket();
    };

    if (loading) return (
        <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-cPrimary600 border-t-transparent" />
        </div>
    );

    if (!ticket) return (
        <div className="flex h-64 flex-col items-center justify-center gap-3 text-slate-400">
            <AlertTriangle size={32} />
            <p className="font-medium">Ticket not found.</p>
            <button onClick={() => navigate(-1)} className="text-sm font-semibold text-cPrimary600 hover:underline">← Go back</button>
        </div>
    );

    const t = ticket;
    const ModIcon = MODULE_ICON[t.module] || Tag;

    return (
        <div className="mx-auto max-w-screen-lg space-y-0">

            {/* ── back + breadcrumb ── */}
            <div className="mb-5 flex items-center gap-2">
                <button type="button" onClick={() => navigate("/admin/support-tickets/tickets")}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-cGray200 text-cGray500 hover:bg-cGray100 dark:border-cDarkCharcoal dark:hover:bg-cDarkBody">
                    <ArrowLeft size={16} />
                </button>
                <span className="text-sm text-cGray400">Support Tickets</span>
                <span className="text-cGray300">/</span>
                <span className="font-mono text-sm text-cGray600 dark:text-cGray300">{t.ticket_number}</span>
            </div>

            {/* ── main card ── */}
            <div className="flex min-h-[680px] flex-col overflow-hidden rounded-2xl border border-cGray100 bg-white shadow-sm dark:border-cDarkCharcoal dark:bg-cDarkView lg:h-[calc(100vh-170px)] lg:min-h-0">

                {/* ── card header: title + actions ── */}
                <div className="flex flex-col gap-4 border-b border-cGray100 px-6 py-5 dark:border-cDarkCharcoal sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                        <h1 className="text-2xl font-semibold leading-snug text-cGray900 dark:text-white">
                            {t.subject}
                        </h1>
                        <p className="mt-1 text-xs text-cGray400">
                            Opened {timeAgo(t.created_at)} · {t.customer_name}
                        </p>
                    </div>

                    {/* action buttons */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button asChild variant="outline" size="sm" className="h-8 gap-1.5">
                            <Link to={`/admin/support-tickets/tickets/${t.id}/activity`}><History size={14} />Activity</Link>
                        </Button>
                        {!["resolved","closed"].includes(t.status) && (
                            <Button variant="outline" size="sm" className="gap-1.5 h-8 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100" onClick={() => changeStatus("resolved")}>
                                <CheckCircle2 size={14} />Resolve
                            </Button>
                        )}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm" className="h-8 gap-1.5">
                                    <MoreHorizontal size={15} />Actions
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-44">
                                {STATUSES.filter(s => s.value !== t.status).map(s => (
                                    <DropdownMenuItem key={s.value} onClick={() => changeStatus(s.value)}>
                                        <RefreshCw size={14} />Mark as {s.label}
                                    </DropdownMenuItem>
                                ))}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => toastNotify.info("Delete ticket")}>
                                    <Trash2 size={14} />Delete ticket
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>

                {/* ── body: info + conversation ── */}
                <div className="grid min-h-0 flex-1 gap-0 lg:grid-cols-[minmax(0,1fr)_300px]">

                    {/* ── LEFT: description + conversation + reply ── */}
                    <div className="flex min-h-0 flex-col border-r border-cGray100 dark:border-cDarkCharcoal">
                        <div ref={conversationRef} onScroll={handleConversationScroll} className="min-h-0 flex-1 overflow-y-auto">

                        {/* description */}
                        {t.description && (
                            <div className="border-b border-cGray100 px-6 py-5 dark:border-cDarkCharcoal">
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-cGray400">Description</p>
                                <p className="text-sm leading-relaxed text-cGray700 dark:text-cGray200">{t.description}</p>
                            </div>
                        )}

                        {/* ── attachments ── */}
                        <div className="border-b border-cGray100 px-6 py-5 dark:border-cDarkCharcoal">
                            <div className="mb-3 flex items-center justify-between gap-3">
                                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200">
                                    <Paperclip size={15} />
                                    Ticket Files
                                    {attachments.length > 0 && (
                                        <span className="font-normal text-slate-400">({attachments.length})</span>
                                    )}
                                </h3>
                                <MediaFileUploader
                                    buttonText={attachments.length > 0 ? "Add" : "Add attachment"}
                                    fileType="all"
                                    folderName="Support Tickets"
                                    hideQueue
                                    icon={<Plus size={14} />}
                                    multiple
                                    onLoadingChange={setUploading}
                                    onQueueChange={setUploadQueue}
                                    onUploaded={onUploaded}
                                    queueVariant="tiles"
                                />
                            </div>

                            {/* upload progress queue */}
                            {uploadQueue.length > 0 && (
                                <div className="mb-3 rounded-lg border border-slate-100 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-900/50">
                                    <GlobalAttachmentComposer uploadItems={uploadQueue} variant="tiles" />
                                    {uploading && (
                                        <p className="mt-2 text-xs font-medium text-sky-700">Uploading…</p>
                                    )}
                                </div>
                            )}

                            {/* attached files */}
                            {attachments.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                    {attachments.map((a, i) => (
                                        <AttachmentCard
                                            key={a.url || a.id || i}
                                            attachment={a}
                                            onPreview={setPreviewFile}
                                            onDownload={downloadAttachment}
                                            onRemove={removeAttachment}
                                            ticketId={t.id}
                                        />
                                    ))}
                                </div>
                            ) : (
                                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-sm text-slate-400 dark:border-slate-700 dark:bg-slate-900/30">
                                    No ticket files yet. Add a general file that is not tied to a specific reply.
                                </div>
                            )}
                        </div>

                        {/* conversation */}
                        <div className="flex-1 px-6 py-5">
                            <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-cGray400">
                                Conversation · {replyTotal} message{replyTotal !== 1 ? "s" : ""}
                            </p>
                            <SupportTicketEarlierMessages hasPrevious={hasPrevious} loading={loadingPrevious} onLoad={loadPrevious} />
                            <SupportTicketConversationThread
                                attachmentLimits={replyLimits}
                                replies={replies}
                                ticketId={t.id}
                                onDownload={downloadAttachment}
                                onReplyDeleted={removeReply}
                                onReplyUpdated={replaceReply}
                            />
                        </div>

                        </div>

                        {/* reply composer */}
                        {t.can_reply && !["closed"].includes(t.status) && (
                            <div className="border-t border-cGray100 bg-white dark:border-cDarkCharcoal dark:bg-cDarkView">
                                <SupportTicketReplyComposer
                                    files={replyFiles}
                                    internal={internal}
                                    limits={replyLimits}
                                    message={message}
                                    onFilesChange={setReplyFiles}
                                    onInternalChange={setInternal}
                                    onMessageChange={setMessage}
                                    onSubmit={sendReply}
                                    sending={sending}
                                />
                            </div>
                        )}
                    </div>

                    {/* ── RIGHT: info panel (TaskManagement DetailRow style) ── */}
                    <aside className="min-h-0 overflow-y-auto px-6 py-5">
                        <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-cGray400">Details</p>

                        <div className="space-y-3 text-sm">

                            {/* Ticket ID */}
                            <DetailRow icon={Hash} label="Ticket ID">
                                <span className="font-mono text-sm font-semibold text-cGray800 dark:text-cGray100">
                                    {t.ticket_number}
                                </span>
                            </DetailRow>

                            {/* Status */}
                            <DetailRow icon={CircleDot} label="Status">
                                <span className={`inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium ${STATUS_BADGE[t.status] || STATUS_BADGE.open}`}>
                                    {labelize(t.status)}
                                </span>
                            </DetailRow>

                            {/* Priority */}
                            <DetailRow icon={Flag} label="Priority">
                                <span className={`inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium ${PRIO_BADGE[t.priority] || PRIO_BADGE.medium}`}>
                                    <span className={`h-1.5 w-1.5 rounded-full ${PRIO_DOT[t.priority] || "bg-slate-400"}`} />
                                    {labelize(t.priority)}
                                </span>
                            </DetailRow>
                            <div className="border-t border-cGray100 pt-3 dark:border-cDarkCharcoal" />
                            <p className="text-xs font-semibold uppercase tracking-wide text-cGray400">SLA</p>
                            <DetailRow icon={Timer} label="First reply">
                                <SlaIndicator deadline={t.first_response_due_at} completedAt={t.first_response_at} breachedAt={t.first_response_breached_at} />
                            </DetailRow>
                            <DetailRow icon={Timer} label="Resolution">
                                <SlaIndicator deadline={t.due_at} completedAt={t.resolved_at} breachedAt={t.resolution_breached_at} />
                            </DetailRow>

                            {/* Category */}
                            <DetailRow icon={FolderOpen} label="Category">
                                {t.category?.name ? (
                                    <span className="inline-flex h-6 items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                        {t.category.name}
                                    </span>
                                ) : <span className="text-sm text-cGray400">—</span>}
                            </DetailRow>

                            {/* Assigned Staff */}
                            <DetailRow icon={UserRound} label="Assigned to">
                                <SupportTicketAssignees ticket={t} onChanged={setTicket} />
                            </DetailRow>

                            {/* Created By */}
                            <DetailRow icon={User} label="Created by">
                                <span className="text-sm text-cGray700 dark:text-cGray200">
                                    {t.created_by_name || "System"}
                                </span>
                            </DetailRow>

                            {/* Created Date */}
                            <DetailRow icon={CalendarDays} label="Created">
                                <span className="text-sm text-cGray700 dark:text-cGray200">
                                    {fmtDate(t.created_at)}
                                </span>
                            </DetailRow>

                            {/* Module (if set) */}
                            {t.module && (
                                <DetailRow icon={ModIcon} label="Module">
                                    <span className="text-sm text-cGray700 dark:text-cGray200">{labelize(t.module)}</span>
                                </DetailRow>
                            )}

                            {/* Order ref (if set) */}
                            {t.order_ref && (
                                <DetailRow icon={Tag} label="Order ref">
                                    <span className="font-mono text-xs text-cGray600 dark:text-cGray300">{t.order_ref}</span>
                                </DetailRow>
                            )}

                            {/* Customer */}
                            {t.customer_name && (
                                <>
                                    <div className="border-t border-cGray100 pt-3 dark:border-cDarkCharcoal" />
                                    <p className="text-xs font-semibold uppercase tracking-wide text-cGray400">Customer</p>

                                    <DetailRow icon={User} label="Name">
                                        <span className="text-sm font-medium text-cGray800 dark:text-cGray100">{t.customer_name}</span>
                                    </DetailRow>
                                    {t.customer_email && (
                                        <DetailRow icon={Tag} label="Email">
                                            <span className="text-xs text-cGray600 dark:text-cGray300">{t.customer_email}</span>
                                        </DetailRow>
                                    )}
                                    {t.customer_phone && (
                                <DetailRow icon={Tag} label="Phone">
                                    <span className="text-xs text-cGray600 dark:text-cGray300">{t.customer_phone}</span>
                                </DetailRow>
                            )}
                        </>
                    )}
                </div>
            </aside>
        </div>
    </div>

    {/* file preview modal */}
    <FileViewerModal
                files={previewFile ? [previewFile] : []}
                open={Boolean(previewFile)}
                onClose={() => setPreviewFile(null)}
            />
        </div>
    );
}
