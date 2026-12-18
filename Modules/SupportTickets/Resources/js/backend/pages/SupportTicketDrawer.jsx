import {
    AlertTriangle, CheckCircle2, Clock, Download, ExternalLink,
    Lock, Maximize2, MessageSquare, Minimize2,
    MoreHorizontal, Paperclip, Pencil, RefreshCw,
    Send, ShoppingBag, Tag, Trash2, Truck, User, XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from "@backend/components/ui/sheet";
import { toastNotify } from "@backend/utils/toast";

import useSupportTicketConversation from "../hooks/useSupportTicketConversation";
import { labelize, STATUSES, supportTicketService } from "../services/supportTicketService";
import SupportTicketAssignees from "./components/SupportTicketAssignees";
import SupportTicketConversationThread from "./components/SupportTicketConversationThread";
import SupportTicketEarlierMessages from "./components/SupportTicketEarlierMessages";
import SupportTicketReplyComposer from "./components/SupportTicketReplyComposer";
import { formatDate } from "@backend/utils/adminDateTimeFormat";

/* ── helpers ── */
const MODULE_ICON = { ecommerce: ShoppingBag, order: ShoppingBag, transport: Truck };
const STATUS_STYLE = {
    open:                "bg-blue-50 text-blue-700 border-blue-200",
    in_progress:         "bg-violet-50 text-violet-700 border-violet-200",
    awaiting_response:   "bg-amber-50 text-amber-700 border-amber-200",
    pending:             "bg-amber-50 text-amber-700 border-amber-200",
    resolved:            "bg-emerald-50 text-emerald-700 border-emerald-200",
    closed:              "bg-slate-100 text-slate-500 border-slate-200",
};
const PRIO_STYLE = { low: "bg-slate-100 text-slate-500", medium: "bg-blue-50 text-blue-700", high: "bg-amber-50 text-amber-700", urgent: "bg-red-50 text-red-700" };

function timeAgo(iso) {
    if (!iso) return "—";
    const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
    if (diff < 1)    return "just now";
    if (diff < 60)   return `${diff}m ago`;
    if (diff < 1440) return `${Math.floor(diff / 60)}h ago`;
    return formatDate(iso);
}

/* ── reply bubble ── */
function Bubble({ reply, onDownload }) {
    const isStaff    = reply.author_type === "staff";
    const isInternal = reply.is_internal;
    const isSystem   = reply.author_type === "system";

    if (isSystem) {
        return (
            <div className="flex items-center justify-center gap-2">
                <div className="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
                <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs text-slate-400 dark:bg-slate-800 dark:text-slate-500">{reply.message}</span>
                <div className="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
            </div>
        );
    }

    return (
        <div className={`flex gap-2.5 ${isStaff ? "flex-row-reverse" : ""}`}>
            <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${isStaff ? "bg-cPrimary50 text-cPrimary700 dark:bg-cPrimary900/30" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                {(reply.author_name || "?").charAt(0).toUpperCase()}
            </div>
            <div className={`max-w-[78%] flex flex-col gap-1 ${isStaff ? "items-end" : "items-start"}`}>
                <div className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${isInternal ? "border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/30 dark:bg-amber-950/20 dark:text-amber-200" : isStaff ? "bg-cPrimary600 text-white" : "border border-slate-200 bg-white text-slate-800 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"}`}>
                    {isInternal && <div className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide opacity-60"><Lock size={9} />Internal note</div>}
                    {reply.message}
                </div>
                {(reply.attachments || []).length > 0 ? (
                    <div className="flex max-w-full flex-wrap justify-end gap-1.5">
                        {reply.attachments.map((attachment) => (
                            <button key={attachment.id} type="button" onClick={() => onDownload?.(attachment)} className="inline-flex max-w-48 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:border-sky-300 hover:text-sky-700">
                                <Download size={11} /><span className="truncate">{attachment.file_name || attachment.name}</span>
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

/* ── metadata pill row ── */
function MetaRow({ icon: Icon, label, value, className = "" }) {
    if (!value) return null;
    return (
        <div className="flex items-center gap-2">
            <Icon size={13} className="shrink-0 text-slate-400" />
            <span className="text-xs text-slate-400">{label}:</span>
            <span className={`text-xs font-medium text-slate-700 dark:text-slate-200 ${className}`}>{value}</span>
        </div>
    );
}

/* ══════════════════════════════════════════════════════════
   MAIN DRAWER COMPONENT
══════════════════════════════════════════════════════════ */
export default function SupportTicketDrawer({ open, ticketId, onClose, onDeleted }) {
    const {
        appendReply, conversationRef, handleConversationScroll, hasPrevious,
        loadPrevious, loadReplies, loadingPrevious, removeReply, replaceReply, replies, resetReplies,
    } = useSupportTicketConversation();
    const [ticket,      setTicket]     = useState(null);
    const [loading,     setLoading]    = useState(false);
    const [message,     setMessage]    = useState("");
    const [internal,    setInternal]   = useState(false);
    const [sending,     setSending]    = useState(false);
    const [replyFiles,  setReplyFiles] = useState([]);
    const [replyLimits, setReplyLimits] = useState(null);
    const [isFullscreen,setIsFullscreen] = useState(false);


    /* ── load ticket + replies when id changes ── */
    useEffect(() => {
        if (!open || !ticketId) return;
        setLoading(true);
        Promise.all([
            supportTicketService.show(ticketId),
            loadReplies(ticketId),
            supportTicketService.formOptions(),
        ])
            .then(([tRes, , optionsRes]) => {
                setTicket(tRes.data?.data || null);
                setReplyLimits(optionsRes.data?.data?.reply_attachment_limits || null);
            })
            .catch(() => {
                setTicket(null);
                resetReplies();
                toastNotify.error("Could not load this support ticket.");
            })
            .finally(() => setLoading(false));
    }, [open, ticketId]);

    /* ── reset on close ── */
    useEffect(() => {
        if (!open) {
            setTicket(null);
            resetReplies();
            setMessage("");
            setInternal(false);
            setReplyFiles([]);
            setIsFullscreen(false);
        }
    }, [open]);

    /* ── scroll to bottom on new reply ── */

    const downloadAttachment = async (attachment) => {
        try {
            const response = await supportTicketService.downloadAttachment(ticket.id, attachment.id);
            const objectUrl = URL.createObjectURL(response.data);
            const link = document.createElement("a");
            link.href = objectUrl;
            link.download = attachment.file_name || attachment.name || "attachment";
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(objectUrl);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not download attachment.");
        }
    };
    const changeStatus = async (status) => {
        if (!ticket) return;
        try { await supportTicketService.updateStatus(ticket.id, status); } catch (error) { toastNotify.error(error.response?.data?.message || "Status update failed."); return; }
        setTicket(prev => ({ ...prev, status }));
        toastNotify.success(`Status changed to ${labelize(status)}.`);
    };

    const sendReply = async (e) => {
        e.preventDefault();
        const cleanMessage = message.trim();
        if (!ticket || (!cleanMessage && replyFiles.length === 0) || cleanMessage.length === 1) return;
        setSending(true);
        try {
            const response = await supportTicketService.addReply(ticket.id, { message: cleanMessage, is_internal: internal }, replyFiles);
            appendReply(response.data?.data);
            setMessage("");
            setInternal(false);
            setReplyFiles([]);
            toastNotify.success(internal ? "Internal note added." : "Reply sent.");
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to send reply.");
        } finally {
            setSending(false);
        }
    };

    const sheetWidth = isFullscreen
        ? "h-screen w-screen max-w-none gap-0 overflow-hidden p-0 sm:max-w-none"
        : "h-screen w-[min(720px,100vw)] max-w-full gap-0 overflow-hidden p-0 sm:max-w-none";

    const t = ticket;
    const ModIcon = t ? (MODULE_ICON[t.module] || Tag) : Tag;
    const isOpen  = t && !["resolved","closed"].includes(t.status);

    return (
        <Sheet open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
            <SheetContent side="right" className={sheetWidth} onOpenAutoFocus={(e) => e.preventDefault()}>

                {/* ── HEADER ── */}
                <SheetHeader className="shrink-0 border-b border-slate-200 bg-white px-5 py-3 pr-12 dark:border-slate-800 dark:bg-cDarkView">
                    <SheetTitle className="sr-only">Ticket details</SheetTitle>
                    <div className="flex items-center justify-between gap-3">
                        {/* left: status actions */}
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                            {t && (
                                <span className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-semibold ${STATUS_STYLE[t.status] || STATUS_STYLE.open}`}>
                                    {labelize(t.status)}
                                </span>
                            )}
                            {t && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PRIO_STYLE[t.priority] || "bg-slate-100 text-slate-500"}`}>{labelize(t.priority)}</span>}
                            {t?.ticket_number && <span className="font-mono text-xs text-slate-400">{t.ticket_number}</span>}
                        </div>

                        {/* right: action buttons */}
                        <div className="flex shrink-0 items-center gap-1">
                            {/* fullscreen toggle */}
                            <button type="button" title={isFullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={() => setIsFullscreen(v => !v)}
                                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800">
                                {isFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                            </button>

                            {/* edit — close drawer so list edit modal can open */}
                            {t && (
                                <button type="button" title="Edit ticket" onClick={onClose}
                                    className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800">
                                    <Pencil size={17} />
                                </button>
                            )}

                            {/* more menu */}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button type="button" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800">
                                        <MoreHorizontal size={17} />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="min-w-44">
                                    {t && STATUSES.filter(s => s.value !== t.status).map(s => (
                                        <DropdownMenuItem key={s.value} onClick={() => changeStatus(s.value)}>
                                            <RefreshCw size={14} />Mark as {s.label}
                                        </DropdownMenuItem>
                                    ))}
                                    <DropdownMenuSeparator />
                                    {t && (
                                        <DropdownMenuItem asChild>
                                            <Link to={`/admin/support-tickets/tickets/${t.id}`} className="flex items-center gap-2">
                                                <ExternalLink size={14} />Open full page
                                            </Link>
                                        </DropdownMenuItem>
                                    )}
                                    {t && (
                                        <DropdownMenuItem asChild>
                                            <Link to={`/admin/support-tickets/tickets/${t.id}/activity`} className="flex items-center gap-2">
                                                <Clock size={14} />Activity & automation
                                            </Link>
                                        </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem className="text-red-600 focus:text-red-600" onClick={() => { toastNotify.info("Delete ticket"); }}>
                                        <Trash2 size={14} />Delete ticket
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                </SheetHeader>

                {/* ── BODY: scrollable content + pinned composer ── */}
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">

                    {/* scrollable area */}
                    <div ref={conversationRef} onScroll={handleConversationScroll} className="flex-1 overflow-y-auto">
                        {loading ? (
                            <div className="flex h-64 items-center justify-center">
                                <div className="h-7 w-7 animate-spin rounded-full border-4 border-cPrimary600 border-t-transparent" />
                            </div>
                        ) : t ? (
                            <div className="px-6 py-5 space-y-5">

                                {/* subject */}
                                <h2 className="text-xl font-bold leading-snug text-slate-900 dark:text-white">{t.subject}</h2>

                                {/* meta pills */}
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/50">
                                    <MetaRow icon={User}    label="Customer" value={t.customer_name} />
                                    <MetaRow icon={ModIcon} label="Module"   value={labelize(t.module)} />
                                    <MetaRow icon={Tag}     label="Category" value={t.category?.name} />
                                    {t.order_ref && <MetaRow icon={ExternalLink} label="Ref" value={t.order_ref} />}
                                    <MetaRow icon={Clock}   label="Opened"   value={timeAgo(t.created_at)} />
                                    <div className="basis-full"><SupportTicketAssignees ticket={t} onChanged={setTicket} /></div>
                                </div>

                                {/* divider */}
                                <div className="flex items-center gap-3">
                                    <div className="flex-1 border-t border-slate-100 dark:border-slate-800" />
                                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                                        <MessageSquare size={12} />Conversation
                                    </span>
                                    <div className="flex-1 border-t border-slate-100 dark:border-slate-800" />
                                </div>

                                {/* reply thread */}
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
                        ) : null}
                    </div>

                    {/* ── PINNED REPLY COMPOSER ── */}
                    {t && t.can_reply && !["closed"].includes(t.status) && (
                        <div className="shrink-0 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-cDarkView">
                            <SupportTicketReplyComposer
                                compact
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
            </SheetContent>
        </Sheet>
    );
}
