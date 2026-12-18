import { ArrowLeft, CheckCircle2, Clock3, Download, Flag, Lock, Mail, Paperclip, Search, SlidersHorizontal, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import useCan from "@backend/hooks/useCan";
import { formatDate as formatAdminDate, formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import useSupportTicketConversation from "../hooks/useSupportTicketConversation";
import { labelize, STATUSES, supportTicketService } from "../services/supportTicketService";
import SupportTicketAssignees from "./components/SupportTicketAssignees";
import SupportTicketConversationThread from "./components/SupportTicketConversationThread";
import SupportTicketEarlierMessages from "./components/SupportTicketEarlierMessages";
import SupportTicketReplyComposer from "./components/SupportTicketReplyComposer";

const STATUS_COLOR = {
    open: "bg-blue-50 text-blue-700",
    in_progress: "bg-violet-50 text-violet-700",
    awaiting_response: "bg-orange-50 text-orange-700",
    pending: "bg-amber-50 text-amber-700",
    resolved: "bg-emerald-50 text-emerald-700",
    closed: "bg-slate-100 text-slate-600",
};
const PRIORITY_DOT = { low: "bg-slate-400", medium: "bg-blue-500", high: "bg-amber-500", urgent: "bg-rose-600" };

export default function SupportTicketInbox() {
    const can = useCan();
    const {
        appendReply, conversationRef, handleConversationScroll, hasPrevious,
        loadPrevious, loadReplies, loadingPrevious, removeReply, replaceReply, replies, resetReplies, total: replyTotal,
    } = useSupportTicketConversation();
    const [searchParams, setSearchParams] = useSearchParams();
    const [items, setItems] = useState([]);
    const [selectedId, setSelectedId] = useState(() => Number(searchParams.get("ticket")) || null);
    const [ticket, setTicket] = useState(null);

    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("active");
    const [statusCounts, setStatusCounts] = useState({});
    const [showFilters, setShowFilters] = useState(false);
    const [queueLoading, setQueueLoading] = useState(true);
    const [ticketLoading, setTicketLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [internal, setInternal] = useState(false);
    const [replyFiles, setReplyFiles] = useState([]);
    const [replyLimits, setReplyLimits] = useState(null);
    const [sending, setSending] = useState(false);


    const selectTicket = (id) => {
        setSelectedId(id);
        setSearchParams({ ticket: String(id) }, { replace: true });
    };

    useEffect(() => {
        const timer = setTimeout(async () => {
            setQueueLoading(true);
            try {
                const response = await supportTicketService.list({ search, status, per_page: 50, page: 1 });
                const payload = response.data?.data || {};
                const loadedItems = payload.items || [];
                setItems(loadedItems);
                setStatusCounts(payload.scope_counts || {});
                if (!loadedItems.length) {
                    setSelectedId(null);
                    setTicket(null);
                    resetReplies();
                } else if (!selectedId || !loadedItems.some((item) => Number(item.id) === Number(selectedId))) {
                    selectTicket(loadedItems[0].id);
                }
            } catch (error) {
                setItems([]);
                toastNotify.error(error.response?.data?.message || "Could not load the support inbox.");
            } finally {
                setQueueLoading(false);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [search, status]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!selectedId) return;
        setTicketLoading(true);
        setMessage("");
        setInternal(false);
        setReplyFiles([]);
        Promise.all([
            supportTicketService.show(selectedId),
            loadReplies(selectedId),
            supportTicketService.formOptions(),
        ])
            .then(([ticketResponse, , optionsResponse]) => {
                setTicket(ticketResponse.data?.data || null);
                setReplyLimits(optionsResponse.data?.data?.reply_attachment_limits || null);
            })
            .catch((error) => {
                setTicket(null);
                resetReplies();
                toastNotify.error(error.response?.data?.message || "Could not load this ticket.");
            })
            .finally(() => setTicketLoading(false));
    }, [selectedId]);


    const sendReply = async (event) => {
        event.preventDefault();
        const cleanMessage = message.trim();
        if (!ticket || (!cleanMessage && replyFiles.length === 0) || cleanMessage.length === 1) return;

        setSending(true);
        try {
            const response = await supportTicketService.addReply(ticket.id, {
                message: cleanMessage,
                is_internal: internal,
            }, replyFiles);
            appendReply(response.data?.data);
            setMessage("");
            setInternal(false);
            setReplyFiles([]);
            setItems((current) => current.map((item) => item.id === ticket.id ? { ...item, updated_at: new Date().toISOString(), status: !internal && item.status === "open" ? "in_progress" : item.status } : item));
            setTicket((current) => current && !internal && current.status === "open" ? { ...current, status: "in_progress" } : current);
            toastNotify.success(internal ? "Internal note added." : "Reply sent to the customer.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not send the reply.");
        } finally {
            setSending(false);
        }
    };

    const changeStatus = async (nextStatus) => {
        if (!ticket || nextStatus === ticket.status) return;
        try {
            await supportTicketService.updateStatus(ticket.id, nextStatus);
            setTicket((current) => ({ ...current, status: nextStatus }));
            setItems((current) => current.map((item) => item.id === ticket.id ? { ...item, status: nextStatus } : item));
            toastNotify.success(`Ticket marked as ${labelize(nextStatus)}.`);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not update ticket status.");
        }
    };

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

    const inboxCount = Object.values(statusCounts).reduce((total, count) => total + Number(count || 0), 0);
    const queueTabs = [
        {
            value: "active",
            label: "Open",
            count: Number(statusCounts.open || 0) + Number(statusCounts.in_progress || 0) + Number(statusCounts.awaiting_response || 0),
        },
        { value: "pending", label: "Pending", count: Number(statusCounts.pending || 0) },
        {
            value: "completed",
            label: "Closed",
            count: Number(statusCounts.resolved || 0) + Number(statusCounts.closed || 0),
        },
    ];

    return (
        <div>
            <div className="grid min-h-[680px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-cDarkView lg:h-[calc(100vh-110px)] lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(420px,1fr)_290px]">
                <aside className="flex min-h-0 flex-col border-r border-slate-200 dark:border-slate-800">
                    <div className="border-b border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
                            <div className="flex items-center gap-2">
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">Inbox</h2>
                                <span className="rounded-full bg-cPrimary600 px-2 py-0.5 text-[10px] font-bold text-white">{inboxCount}</span>
                            </div>
                            <div className="flex items-center gap-1">
                                <button type="button" onClick={() => setShowFilters((current) => !current)} title="Filter tickets" className={`inline-flex size-8 items-center justify-center rounded-lg transition ${showFilters ? "bg-cPrimary50 text-cPrimary700" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"}`}>
                                    <SlidersHorizontal size={15} />
                                </button>
                                <Button asChild variant="ghost" size="icon" title="Open table view" className="size-8 text-slate-400">
                                    <Link to="/admin/support-tickets/tickets"><ArrowLeft size={15} /></Link>
                                </Button>
                            </div>
                        </div>
                        <div className="flex border-b border-slate-100 px-2 dark:border-slate-800">
                            {queueTabs.map((tab) => (
                                <button
                                    key={tab.value}
                                    type="button"
                                    onClick={() => setStatus(tab.value)}
                                    className={`relative flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-semibold transition ${status === tab.value ? "text-cPrimary700" : "text-slate-500 hover:text-slate-800"}`}
                                >
                                    {tab.label}
                                    <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${status === tab.value ? "bg-cPrimary50 text-cPrimary700" : "bg-slate-100 text-slate-500"}`}>{tab.count}</span>
                                    {status === tab.value ? <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-cPrimary600" /> : null}
                                </button>
                            ))}
                        </div>
                        <div className="space-y-2 p-3">
                            <div className="relative">
                                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tickets or customers" className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-cPrimary500 dark:border-slate-700 dark:bg-cDarkBody" />
                            </div>
                            {showFilters ? (
                                <select value={status} onChange={(event) => setStatus(event.target.value)} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 outline-none dark:border-slate-700 dark:bg-cDarkBody">
                                    <option value="">All tickets</option>
                                    <option value="active">All active conversations</option>
                                    <option value="completed">All completed tickets</option>
                                    {STATUSES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                </select>
                            ) : null}
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                        {queueLoading ? <QueueSkeleton /> : items.length ? items.map((item) => (
                            <button key={item.id} type="button" onClick={() => selectTicket(item.id)} className={`w-full border-b border-slate-100 px-4 py-3.5 text-left transition dark:border-slate-800 ${Number(selectedId) === Number(item.id) ? "border-l-4 border-l-cPrimary600 bg-cPrimary50/70 dark:bg-cPrimary950/20" : "border-l-4 border-l-transparent hover:bg-slate-50 dark:hover:bg-slate-900/50"}`}>
                                <div className="flex items-start justify-between gap-2">
                                    <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200">{item.ticket_number}</span>
                                    <span className="shrink-0 text-[10px] text-slate-400">{timeAgo(item.updated_at)}</span>
                                </div>
                                <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-white">{item.customer_name || "Walk-in customer"}</p>
                                <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-slate-500">{item.subject}</p>
                                <div className="mt-2 flex items-center gap-2">
                                    <span className={`size-2 rounded-full ${PRIORITY_DOT[item.priority] || PRIORITY_DOT.low}`} />
                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_COLOR[item.status] || STATUS_COLOR.closed}`}>{labelize(item.status)}</span>
                                </div>
                            </button>
                        )) : <div className="p-8 text-center text-sm text-slate-400">No tickets match this queue.</div>}
                    </div>
                </aside>

                <main className="flex min-h-0 flex-col border-r border-slate-200 dark:border-slate-800">
                    {ticketLoading ? <ConversationSkeleton /> : ticket ? (
                        <>
                            <header className="shrink-0 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="font-mono text-xs font-bold text-cPrimary600">{ticket.ticket_number}</p>
                                        <h2 className="mt-1 truncate text-lg font-semibold text-slate-950 dark:text-white">{ticket.subject}</h2>
                                        <p className="mt-1 text-xs text-slate-500">{ticket.customer_name} · opened {timeAgo(ticket.created_at)}</p>
                                    </div>
                                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_COLOR[ticket.status] || STATUS_COLOR.closed}`}>{labelize(ticket.status)}</span>
                                </div>
                            </header>
                            <div ref={conversationRef} onScroll={handleConversationScroll} className="flex-1 overflow-y-auto bg-slate-50/50 px-5 py-5 dark:bg-slate-950/20">
                                <div className="mb-5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm leading-6 text-slate-700 dark:border-slate-800 dark:bg-cDarkView dark:text-slate-200">{ticket.description}</div>
                                <SupportTicketEarlierMessages hasPrevious={hasPrevious} loading={loadingPrevious} onLoad={loadPrevious} />
                                <SupportTicketConversationThread
                                    emptyText="No replies yet. Send the first response below."
                                    attachmentLimits={replyLimits}
                                    replies={replies}
                                    ticketId={ticket.id}
                                    onDownload={downloadAttachment}
                                    onReplyDeleted={removeReply}
                                    onReplyUpdated={replaceReply}
                                />
                            </div>
                            {ticket.status !== "closed" && ticket.can_reply ? (
                                <div className="shrink-0 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-cDarkView">
                                    <SupportTicketReplyComposer compact files={replyFiles} internal={internal} limits={replyLimits} message={message} onFilesChange={setReplyFiles} onInternalChange={setInternal} onMessageChange={setMessage} onSubmit={sendReply} sending={sending} />
                                </div>
                            ) : <div className="border-t border-slate-200 p-4 text-center text-sm text-slate-500">{ticket.status === "closed" ? "This ticket is closed." : "Only assigned staff with reply permission can message."}</div>}
                        </>
                    ) : <div className="flex flex-1 items-center justify-center p-10 text-center text-slate-400"><div><Mail size={34} className="mx-auto mb-3" /><p className="font-semibold">Select a ticket to open the conversation.</p></div></div>}
                </main>

                <aside className="hidden min-h-0 overflow-y-auto p-5 xl:block">
                    {ticket ? (
                        <div className="space-y-6">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Ticket details</p>
                                <div className="mt-4 space-y-4">
                                    <Detail icon={UserRound} label="Customer" value={ticket.customer_name} />
                                    <div><span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">Assignees</span><SupportTicketAssignees ticket={ticket} onChanged={setTicket} /></div>
                                    <Detail icon={Flag} label="Priority" value={labelize(ticket.priority)} />
                                    <Detail icon={Clock3} label="Created" value={formatDate(ticket.created_at)} />
                                    <Detail icon={Clock3} label="Due" value={formatDate(ticket.due_at)} />
                                </div>
                            </div>
                            <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                                <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Status</p>
                                <div className="grid gap-2">
                                    {STATUSES.map((option) => (
                                        <button key={option.value} type="button" disabled={!can("support-tickets-status") || option.value === ticket.status} onClick={() => changeStatus(option.value)} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-semibold transition disabled:cursor-default ${option.value === ticket.status ? "border-cPrimary200 bg-cPrimary50 text-cPrimary700" : "border-slate-200 text-slate-600 hover:border-cPrimary200 hover:bg-cPrimary50/50 dark:border-slate-700 dark:text-slate-300"}`}>
                                            {option.label}{option.value === ticket.status ? <CheckCircle2 size={14} /> : null}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="grid gap-2">
                                <Button asChild variant="outline" className="w-full"><Link to={`/admin/support-tickets/tickets/${ticket.id}`}>Open full details</Link></Button>
                                <Button asChild variant="outline" className="w-full"><Link to={`/admin/support-tickets/tickets/${ticket.id}/activity`}>Activity & automation</Link></Button>
                            </div>
                        </div>
                    ) : null}
                </aside>
            </div>
        </div>
    );
}

function ReplyBubble({ reply, onDownload }) {
    const staff = reply.author_type === "staff";
    const internal = Boolean(reply.is_internal);
    if (reply.author_type === "system") return <div className="flex items-center gap-3 py-1 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" /><span>{reply.message}</span><span className="h-px flex-1 bg-slate-200" /></div>;

    return (
        <article className={`flex ${staff ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[82%] ${staff ? "items-end" : "items-start"} flex flex-col gap-1.5`}>
                <div className={`rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${internal ? "border border-amber-200 bg-amber-50 text-amber-900" : staff ? "bg-cPrimary600 text-white" : "border border-slate-200 bg-white text-slate-800"}`}>
                    {internal ? <p className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide opacity-70"><Lock size={10} />Internal note</p> : null}
                    <p className="whitespace-pre-wrap">{reply.message}</p>
                </div>
                {(reply.attachments || []).length ? <div className="flex flex-wrap justify-end gap-1.5">{reply.attachments.map((attachment) => <button key={attachment.id} type="button" onClick={() => onDownload(attachment)} className="inline-flex max-w-56 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:border-sky-300 hover:text-sky-700"><Download size={11} /><span className="truncate">{attachment.file_name || attachment.name}</span></button>)}</div> : null}
                <p className="text-[10px] text-slate-400"><strong>{reply.author_name}</strong> · {timeAgo(reply.created_at)}</p>
            </div>
        </article>
    );
}

function Detail({ icon: Icon, label, value }) {
    return <div className="flex items-start gap-3"><span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800"><Icon size={15} /></span><span className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</span><span className="mt-0.5 block break-words text-sm font-medium text-slate-700 dark:text-slate-200">{value || "—"}</span></span></div>;
}

function timeAgo(value) {
    if (!value) return "—";
    const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
    return formatAdminDate(value);
}

function formatDate(value) {
    return value ? formatDateTime(value) : "Not set";
}

function QueueSkeleton() {
    return <div className="space-y-1 p-3">{Array.from({ length: 7 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />)}</div>;
}

function ConversationSkeleton() {
    return <div className="flex flex-1 flex-col gap-4 p-5"><div className="h-16 animate-pulse rounded-xl bg-slate-100" /><div className="h-24 w-3/4 animate-pulse rounded-2xl bg-slate-100" /><div className="ml-auto h-24 w-2/3 animate-pulse rounded-2xl bg-slate-100" /></div>;
}
