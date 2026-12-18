import { ArrowLeft, CheckCircle2, LifeBuoy, LockKeyhole, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { formatDateTime } from "@/frontend/utils/frontendDateTimeFormat";

import AttachmentPicker, { AttachmentLinks, validateAttachments } from "../components/AttachmentPicker";

import {
    supportTicketError,
    supportTicketPortalService,
} from "../services/supportTicketPortalService";

export default function SupportTicketDetails() {
    const { ticketId } = useParams();
    const [ticket, setTicket] = useState(null);
    const [options, setOptions] = useState({ allow_customer_close: false });
    const [message, setMessage] = useState("");
    const [files, setFiles] = useState([]);
    const [attachmentError, setAttachmentError] = useState("");
    const [downloadingId, setDownloadingId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [closing, setClosing] = useState(false);
    const [confirmClose, setConfirmClose] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const loadTicket = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await supportTicketPortalService.get(ticketId);
            setTicket(data);
            // Opening the ticket marked its notifications read; the bell recounts.
            window.dispatchEvent(new Event("customer-notifications:changed"));
        } catch (requestError) {
            setError(supportTicketError(requestError, "Unable to load this support ticket."));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        Promise.all([loadTicket(), supportTicketPortalService.formOptions().then(setOptions).catch(() => null)]);
    }, [ticketId]);

    const sendReply = async (event) => {
        event.preventDefault();
        const cleanMessage = message.trim();
        const fileError = validateAttachments(files, options.attachment_limits);
        if (!cleanMessage && files.length === 0) {
            setError("Write a reply or attach at least one file.");
            return;
        }
        if (cleanMessage.length === 1) {
            setError("Reply text must contain at least 2 characters.");
            return;
        }
        if (cleanMessage.length > 10000) {
            setError("Reply must not exceed 10,000 characters.");
            return;
        }
        if (fileError) {
            setAttachmentError(fileError);
            return;
        }

        setSending(true);
        setError("");
        setAttachmentError("");
        setNotice("");
        try {
            await supportTicketPortalService.reply(ticketId, cleanMessage, files);
            setMessage("");
            setFiles([]);
            setNotice("Your reply was sent to the support team.");
            await loadTicket();
        } catch (requestError) {
            setError(supportTicketError(requestError, "Unable to send your reply."));
        } finally {
            setSending(false);
        }
    };

    const downloadAttachment = async (attachment) => {
        setDownloadingId(attachment.id);
        setError("");
        try {
            await supportTicketPortalService.downloadAttachment(ticketId, attachment);
        } catch (requestError) {
            setError(supportTicketError(requestError, "Unable to download the attachment."));
        } finally {
            setDownloadingId(null);
        }
    };

    const closeTicket = async () => {
        setClosing(true);
        setError("");
        try {
            await supportTicketPortalService.close(ticketId);
            setConfirmClose(false);
            setNotice("This ticket is now closed.");
            await loadTicket();
        } catch (requestError) {
            setError(supportTicketError(requestError, "Unable to close this ticket."));
        } finally {
            setClosing(false);
        }
    };

    if (loading && !ticket) return <DetailsSkeleton />;

    if (!ticket) {
        return (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700">
                <p className="font-bold">Ticket unavailable</p>
                <p className="mt-1 text-sm">{error}</p>
                <Link to="/account/support-tickets" className="mt-4 inline-flex items-center gap-2 text-sm font-bold"><ArrowLeft size={16} /> Back to tickets</Link>
            </div>
        );
    }

    const closed = ticket.status === "closed";
    const canClose = options.allow_customer_close && !closed;

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link to="/account/support-tickets" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-blue-700"><ArrowLeft size={17} /> All tickets</Link>
                {canClose ? (
                    confirmClose ? (
                        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2 text-sm">
                            <span className="px-2 font-semibold text-rose-700">Close this ticket?</span>
                            <button type="button" onClick={() => setConfirmClose(false)} className="rounded-lg bg-white px-3 py-1.5 font-bold text-slate-600">Cancel</button>
                            <button type="button" disabled={closing} onClick={closeTicket} className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white disabled:opacity-60">{closing ? "Closing..." : "Yes, close"}</button>
                        </div>
                    ) : (
                        <button type="button" title="Close this support ticket" onClick={() => setConfirmClose(true)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-600 hover:border-rose-200 hover:text-rose-700"><CheckCircle2 size={17} /> Close ticket</button>
                    )
                ) : null}
            </div>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 p-5 sm:p-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-blue-700">{ticket.ticket_number}</span><StatusBadge value={ticket.status} /><PriorityBadge value={ticket.priority} /></div>
                            <h2 className="mt-3 text-2xl font-bold text-slate-950">{ticket.subject}</h2>
                            <p className="mt-2 text-sm text-slate-500">Opened {formatDateTime(ticket.created_at)} · {ticket.category?.name || "General support"}</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
                            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">Assigned to</span>
                            <span className="mt-2 flex items-center gap-2.5 font-bold">
                                <SupportAvatar name={ticket.assignee_name} src={ticket.assignee_avatar_url} />
                                {ticket.assignee_name || "Support Team"}
                            </span>
                        </div>
                    </div>
                    <div className="mt-5 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">{ticket.description}</div>
                    <AttachmentLinks attachments={ticket.attachments} onDownload={downloadAttachment} downloadingId={downloadingId} />
                </div>

                <div className="p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-3">
                        <div><h3 className="font-bold text-slate-900">Conversation</h3><p className="mt-1 text-sm text-slate-500">Replies are shared securely with you and the support team.</p></div>
                        <LifeBuoy size={21} className="text-blue-600" />
                    </div>

                    <div className="mt-5 space-y-4">
                        {(ticket.replies || []).length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">No replies yet. The support team will respond here.</div>
                        ) : ticket.replies.map((reply) => <Reply key={reply.id} reply={reply} onDownload={downloadAttachment} downloadingId={downloadingId} />)}
                    </div>

                    {error ? <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}
                    {notice ? <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{notice}</p> : null}

                    {closed ? (
                        <div className="mt-5 flex items-center gap-3 rounded-xl bg-slate-100 p-4 text-sm text-slate-600"><LockKeyhole size={19} /><span><strong>This ticket is closed.</strong> Create a new ticket if you need more help.</span></div>
                    ) : (
                        <form onSubmit={sendReply} className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                            <label className="text-sm font-bold text-slate-700" htmlFor="ticket-reply">Add a reply</label>
                            <textarea id="ticket-reply" required minLength={2} rows={4} maxLength={10000} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Write a message to the support team..." className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                            <div className="mt-3">
                                <AttachmentPicker files={files} limits={options.attachment_limits} onChange={setFiles} onError={setAttachmentError} />
                                {attachmentError ? <p className="mt-2 text-sm font-medium text-rose-600">{attachmentError}</p> : null}
                            </div>
                            <div className="mt-3 flex justify-end"><button disabled={sending || (!message.trim() && files.length === 0) || message.trim().length === 1} type="submit" className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"><Send size={17} /> {sending ? "Sending..." : "Send reply"}</button></div>
                        </form>
                    )}
                </div>
            </section>
        </div>
    );
}

const labelize = (value) => String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function StatusBadge({ value }) { const colors = { open: "bg-blue-50 text-blue-700", in_progress: "bg-violet-50 text-violet-700", awaiting_response: "bg-amber-50 text-amber-700", pending: "bg-orange-50 text-orange-700", resolved: "bg-emerald-50 text-emerald-700", closed: "bg-slate-100 text-slate-600" }; return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${colors[value] || colors.closed}`}>{labelize(value)}</span>; }
function PriorityBadge({ value }) { return <span className="rounded-full border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600">{labelize(value)} priority</span>; }
function SupportAvatar({ name, src }) {
    const initials = String(name || "Support Team").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    return <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-xs font-bold text-blue-700 ring-1 ring-blue-200">{src ? <img src={src} alt="" className="size-full object-cover" /> : initials}</span>;
}
function Reply({ reply, onDownload, downloadingId }) {
    const customer = reply.author_type === "customer";
    return <article className={`flex items-end gap-2 ${customer ? "justify-end" : "justify-start"}`}>{!customer ? <SupportAvatar name={reply.author_name} src={reply.author_avatar_url} /> : null}<div className={`max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[75%] ${customer ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-700"}`}><div className="flex flex-wrap items-center gap-2 text-xs"><strong>{customer ? "You" : reply.author_name || "Support Team"}</strong><span className={customer ? "text-blue-200" : "text-slate-400"}>{formatDateTime(reply.created_at)}</span></div>{reply.message?.trim() ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{reply.message}</p> : null}<AttachmentLinks attachments={reply.attachments} onDownload={onDownload} downloadingId={downloadingId} /></div></article>;
}
function DetailsSkeleton() { return <div className="space-y-4"><div className="h-10 w-32 animate-pulse rounded-xl bg-slate-100" /><div className="h-96 animate-pulse rounded-2xl bg-slate-100" /></div>; }
