import {
    AlertTriangle, ArrowLeft, Check, CheckCheck, ChevronDown, Clock, FileText, Image as ImageIcon, Info, Inbox as InboxIcon,
    ListChecks, MoreHorizontal, Paperclip, RefreshCw, Search, Send, SlidersHorizontal, Smile, Tag, User, UserPlus, Users, Workflow, X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "@backend/contexts/AuthContext";
import useCan from "@backend/hooks/useCan";
import InboxConversationThread from "@backend/components/inbox/InboxConversationThread";
import InboxReplyComposer from "@backend/components/inbox/InboxReplyComposer";

import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
    DropdownMenuSeparator, DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@backend/components/ui/dialog";
import { Button } from "@backend/components/ui/button";
import TagsInput from "@backend/components/input/TagsInput";
import { getEcho } from "@backend/services/realtimeNotificationService";
import { toastNotify } from "@backend/utils/toast";

import { CHANNELS, channelMeta, conversationsService, labelize } from "../services/conversationsService";
import ChannelIcon from "../components/ChannelIcon";
import ChatMessage from "../components/ChatMessage";
import { LabelsManager } from "../components/TaxonomyManagers";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

const PRIMARY_FILTERS = [
    { value: "open", label: "Open" },
    { value: "pending", label: "Waiting" },
    { value: "unread", label: "Unread" },
];

const CHANNEL_TABS = [
    { value: "", label: "All" },
    ...CHANNELS.map((item) => ({ value: item.value, label: item.value === "messenger" ? "Messenger" : item.label })),
];

const INBOX_STORAGE_KEY = "conversations.inbox.preferences.v1";
// The status tabs and advanced filters are switched off for now: every
// conversation shows in one list, newest activity first.
const SHOW_LIST_FILTERS = false;
const DEFAULT_FILTER = SHOW_LIST_FILTERS ? "open" : "all";
// Polling only runs when realtime broadcasting is not configured.
const CONVERSATION_POLL_MS = 2000;
const LIST_POLL_MS = 4000;
const SENT_STATUS_REFRESH_MS = 1500;
const EMPTY_ADVANCED_FILTERS = { conversation_status: "", channel: "", account_id: "", assigned: "", team_id: "", priority: "", label: "", date_from: "", date_to: "" };
const CONVERSATION_ATTACHMENT_LIMITS = {
    max_files: 1,
    max_file_mb: 16,
    allowed_extensions: ["jpg", "jpeg", "png", "webp", "pdf", "doc", "docx", "xls", "xlsx", "mp3", "ogg", "mp4", "3gp"],
};

const AVATAR_COLORS = [
    "bg-sky-500", "bg-violet-500", "bg-emerald-500", "bg-amber-500",
    "bg-rose-500", "bg-indigo-500", "bg-teal-500", "bg-orange-500",
];

// The same contact always gets the same colour, so people are easy to tell apart.
function avatarColor(name) {
    let hash = 0;
    for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;

    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function avatarInitials(name) {
    const words = name.trim().split(/\s+/).filter((word) => /\p{L}/u.test(word.charAt(0)));

    return words.slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join("");
}

function ContactAvatar({ name, avatarUrl, channel, size = "size-11", badgeSize = 20 }) {
    const [imageFailed, setImageFailed] = useState(false);
    const initials = avatarInitials(name);
    const showImage = avatarUrl && !imageFailed;

    useEffect(() => setImageFailed(false), [avatarUrl]);

    return (
        <div className="relative shrink-0">
            {showImage ? (
                <img src={avatarUrl} alt={name} loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className={`${size} rounded-full object-cover ring-1 ring-black/5`} />
            ) : (
                <div className={`flex ${size} items-center justify-center rounded-full text-sm font-semibold tracking-wide text-white ${avatarColor(name)}`}>
                    {initials || <User size={18} strokeWidth={2.25} />}
                </div>
            )}
            <ChannelIcon channel={channel} size={badgeSize} className="absolute bottom-0 -right-0.5 ring-2 ring-white dark:ring-cDarkView" />
        </div>
    );
}

function lastMessageIsOurs(conversation) {
    const inboundAt = conversation.latest_inbound_message?.created_at;
    const staffAt = conversation.latest_staff_message?.created_at;

    return Boolean(staffAt) && (!inboundAt || new Date(staffAt) >= new Date(inboundAt));
}

const filterSelectClass = "h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs outline-none focus:border-cPrimary400 dark:border-slate-700 dark:bg-slate-900";

function FilterField({ label, children }) {
    return <label className="grid min-w-0 gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400"><span>{label}</span>{children}</label>;
}

function ConversationListSkeleton() {
    return <div className="divide-y divide-slate-100 dark:divide-slate-800">{[1, 2, 3, 4].map((item) => <div key={item} className="flex animate-pulse gap-3 p-3"><div className="size-9 shrink-0 rounded-full bg-slate-100 dark:bg-slate-800" /><div className="flex-1 space-y-2"><div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-slate-800" /><div className="h-2.5 w-full rounded bg-slate-100 dark:bg-slate-800" /><div className="h-2 w-1/2 rounded bg-slate-100 dark:bg-slate-800" /></div></div>)}</div>;
}

/**
 * One chat row. Selection is a mode, not something that appears on the open
 * row: while selecting, the avatar turns into a round check and a click
 * selects instead of opening.
 */
function ConversationListItem({ conversation, active, selected, selecting, showAccount, canBulk, canAssign, canChangeStatus, onOpen, onSelect, onAction }) {
    const customer = conversation.contact?.display_name || conversation.contact?.name || conversation.contact?.username || conversation.contact?.phone || "Unknown contact";
    const unread = conversation.unread_count > 0;
    const preview = conversation.last_message_preview || "No messages yet";
    const priority = ["high", "urgent"].includes(conversation.priority) ? conversation.priority : null;
    // Kept to two lines: the account and labels go in the tooltip, priority is a dot.
    const details = [showAccount && conversation.account?.label, ...(conversation.labels || [])].filter(Boolean).join(" · ");
    const canClaim = canAssign && !conversation.assigned_to;
    const hasActions = canClaim || unread || canBulk || canChangeStatus;
    const activate = () => (selecting ? onSelect(conversation.id) : onOpen(conversation.id));

    return <div
        role="button"
        tabIndex={0}
        aria-pressed={selecting ? selected : undefined}
        title={selecting ? `Select ${customer}` : `Open conversation with ${customer}${details ? ` (${details})` : ""}`}
        onClick={activate}
        onKeyDown={(event) => {
            if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                activate();
            }
        }}
        className={`group relative flex cursor-pointer items-center gap-2.5 border-b border-slate-100 px-3 py-2 outline-none transition last:border-b-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cPrimary300 dark:border-slate-800 ${active || selected ? "bg-cPrimary50/70 dark:bg-cPrimary900/20" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"}`}
    >
        {active && !selecting && <span aria-hidden className="absolute inset-y-0 left-0 w-1 rounded-r bg-cPrimary600" />}
        {selecting ? (
            <span className="flex size-10 shrink-0 items-center justify-center">
                <span className={`flex size-6 items-center justify-center rounded-full border-2 transition ${selected ? "border-cPrimary600 bg-cPrimary600 text-white" : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"}`}>
                    {selected && <Check size={14} strokeWidth={3} />}
                </span>
            </span>
        ) : <ContactAvatar name={customer} avatarUrl={conversation.contact?.avatar_url} channel={conversation.channel} size="size-10" badgeSize={16} />}

        <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
                <p className={`flex min-w-0 items-center gap-1.5 text-sm text-slate-900 dark:text-white ${unread ? "font-bold" : "font-medium"}`}>
                    <span className="truncate">{customer}</span>
                    {priority && <span title={`${priority} priority`} className={`size-2 shrink-0 rounded-full ${priority === "urgent" ? "bg-red-500" : "bg-amber-500"}`} />}
                </p>
                <span className={`shrink-0 text-[11px] ${unread ? "font-semibold text-cPrimary600" : "text-slate-400"}`}>{timeAgo(conversation.last_message_at)}</span>
            </div>
            <div className="flex h-5 items-center gap-1.5">
                <p className={`min-w-0 flex-1 truncate text-[13px] ${unread ? "font-semibold text-slate-800 dark:text-slate-100" : "text-slate-500 dark:text-slate-400"}`}>
                    {lastMessageIsOurs(conversation) ? <span className="font-normal text-slate-400">You: </span> : null}{preview}
                </p>
                {unread && <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-cPrimary600 px-1 text-[10px] font-bold text-white">{conversation.unread_count}</span>}
                {!selecting && hasActions && <div className="shrink-0" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button type="button" title="Conversation actions" aria-label={`Actions for ${customer}`} className="flex size-5 items-center justify-center rounded-full text-slate-400 opacity-0 transition hover:bg-slate-200 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-200"><ChevronDown size={14} /></button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                            {canClaim && <DropdownMenuItem onClick={() => onAction(conversation, "claim")}><UserPlus size={14} className="mr-2" />Assign to me</DropdownMenuItem>}
                            {unread && <DropdownMenuItem onClick={() => onAction(conversation, "read")}><CheckCheck size={14} className="mr-2" />Mark as read</DropdownMenuItem>}
                            {canBulk && <DropdownMenuItem onClick={() => onSelect(conversation.id)}><ListChecks size={14} className="mr-2" />Select</DropdownMenuItem>}
                            {canChangeStatus && <>
                                {(canClaim || unread || canBulk) && <DropdownMenuSeparator />}
                                <DropdownMenuLabel className="text-xs text-slate-400">Priority</DropdownMenuLabel>
                                {["normal", "high", "urgent"].map((item) => <DropdownMenuItem key={item} onClick={() => onAction(conversation, "priority", item)}>
                                    {item.charAt(0).toUpperCase() + item.slice(1)}{(conversation.priority || "normal") === item && <Check size={13} className="ml-auto text-cPrimary600" />}
                                </DropdownMenuItem>)}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => onAction(conversation, "close")} className="text-red-600">Close conversation</DropdownMenuItem>
                            </>}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>}
            </div>
        </div>
    </div>;
}

function readInboxPreferences() {
    try {
        return JSON.parse(localStorage.getItem(INBOX_STORAGE_KEY) || "{}");
    } catch {
        return {};
    }
}

function mergeConversationPages(current, incoming, prepend = false) {
    const combined = prepend ? [...incoming, ...current] : [...current, ...incoming];

    return [...new Map(combined.map((item) => [String(item.id), item])).values()];
}

/** Oldest first, newest at the bottom — the API paginates newest first. */
function sortChronologically(messages) {
    return messages.slice().sort((a, b) => {
        const diff = new Date(a.created_at) - new Date(b.created_at);
        return diff || (a.id - b.id);
    });
}

function toInboxMessage(message, contactName, currentUserId) {
    return {
        ...message,
        attachments: (message.media || []).map((media) => ({
            id: media.id,
            kind: String(media.mime_type || "").startsWith("image/") ? "image" : "file",
            mime_type: media.mime_type,
            name: media.file_name || "Attachment",
            preview_url: media.url,
            size: media.size,
            url: media.url,
        })),
        actions: ["reply", ...(message.direction === "outbound" && message.status === "failed" ? ["retry"] : [])],
        is_own: message.direction === "outbound" && String(message.sent_by || "") === String(currentUserId || ""),
        sender_id: message.sent_by,
        sender_name: message.direction === "outbound" ? (message.sender?.name || "Staff") : (contactName || "Customer"),
        status: message.status === "read" ? "seen" : message.status,
        visibility: "public",
    };
}
const RUN_GAP_MS = 5 * 60 * 1000;

// Ids of messages that start a new run: the other side spoke last, a new
// day began, or a few minutes passed. The rest sit tight under them.
function messageRunStarts(messages) {
    const starts = new Set();
    messages.forEach((message, index) => {
        const previous = messages[index - 1];
        const at = new Date(message.created_at);
        const previousAt = previous ? new Date(previous.created_at) : null;
        if (!previous
            || previous.direction !== message.direction
            || String(previous.sent_by || "") !== String(message.sent_by || "")
            || at.toDateString() !== previousAt.toDateString()
            || at - previousAt > RUN_GAP_MS) {
            starts.add(message.id);
        }
    });

    return starts;
}

function timeAgo(iso) {
    if (!iso) return "";
    const diff = Math.floor((Date.now() - new Date(iso)) / 60000);
    if (diff < 1) return "now";
    if (diff < 60) return `${diff}m`;
    if (diff < 1440) return `${Math.floor(diff / 60)}h`;
    return `${Math.floor(diff / 1440)}d`;
}

function DetailRow({ icon: Icon, label, children }) {
    return (
        <div className="grid grid-cols-[80px_minmax(0,1fr)] items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Icon size={13} className="shrink-0 text-slate-400" />{label}
            </span>
            <div className="min-w-0 text-sm">{children}</div>
        </div>
    );
}

export default function ConversationsInbox() {
    const { user } = useAuth();
    const can = useCan();
    const canViewAll = can("conversations-inbox-view-all") || can("conversations-inbox-assign");
    const canAssign = can("conversations-inbox-assign");
    const canChangeStatus = can("conversations-inbox-status");
    const { conversationId } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const bottomRef = useRef(null);
    const listRequestRef = useRef(0);
    const savedPreferences = useMemo(readInboxPreferences, []);

    const [conversations, setConversations] = useState([]);
    const [listLoading, setListLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [listError, setListError] = useState("");
    const [listMeta, setListMeta] = useState({ current_page: 1, last_page: 1, total: 0, has_more: false });
    const [listCounts, setListCounts] = useState({ open: 0, pending: 0, unread: 0, unassigned: 0 });
    const initialFilter = !SHOW_LIST_FILTERS
        ? DEFAULT_FILTER
        : searchParams.get("unread")
            ? "unread"
            : ["open", "pending"].includes(searchParams.get("status"))
                ? searchParams.get("status")
                : savedPreferences.filter || DEFAULT_FILTER;
    const [filter, setFilter] = useState(initialFilter);
    const [search, setSearch] = useState(searchParams.get("search") || savedPreferences.search || "");
    const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get("search") || savedPreferences.search || "");
    const [advanced, setAdvanced] = useState(SHOW_LIST_FILTERS ? {
        ...EMPTY_ADVANCED_FILTERS,
        ...(savedPreferences.advanced || {}),
        conversation_status: ["closed", "resolved"].includes(searchParams.get("status"))
            ? searchParams.get("status")
            : savedPreferences.advanced?.conversation_status || "",
    } : { ...EMPTY_ADVANCED_FILTERS });
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [noteBody, setNoteBody] = useState("");
    const [crmLead, setCrmLead] = useState(null);
    const [leadSearch, setLeadSearch] = useState("");
    const [leadResults, setLeadResults] = useState([]);

    const [active, setActive] = useState(null);
    const [messages, setMessages] = useState([]);
    const [detailLoading, setDetailLoading] = useState(false);
    const [canSendFreeform, setCanSendFreeform] = useState(true);
    const [supportsTemplates, setSupportsTemplates] = useState(true);

    const [body, setBody] = useState("");
    const [files, setFiles] = useState([]);
    const [sending, setSending] = useState(false);
    const [replyToMessage, setReplyToMessage] = useState(null);

    const [meta, setMeta] = useState({ staff: [], teams: [], labels: [] });
    const [quickReplies, setQuickReplies] = useState([]);
    const [approvedTemplates, setApprovedTemplates] = useState([]);
    const [templateComposer, setTemplateComposer] = useState(null);
    const [labelsOpen, setLabelsOpen] = useState(false);
    const [selectedIds, setSelectedIds] = useState([]);
    const [selectMode, setSelectMode] = useState(false);
    const [bulkOpen, setBulkOpen] = useState(false);
    const [bulkForm, setBulkForm] = useState({ action: "", value: "" });
    const [bulkSaving, setBulkSaving] = useState(false);
    const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
    const [, setClockTick] = useState(0);

    const refreshMeta = useCallback(() => {
        return conversationsService.meta().then((res) => setMeta(res.data?.data || {})).catch(() => {});
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350);

        return () => window.clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        localStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify({ filter, search, advanced }));
    }, [filter, search, advanced]);

    useEffect(() => {
        const timer = window.setInterval(() => setClockTick((current) => current + 1), 60000);

        return () => window.clearInterval(timer);
    }, []);

    const loadList = useCallback(async ({ page = 1, append = false, preserve = false, silent = false } = {}) => {
        const requestId = ++listRequestRef.current;
        if (append) setLoadingMore(true);
        else if (!silent) setListLoading(true);

        try {
            const params = {
                page,
                per_page: 20,
                status: advanced.conversation_status || (["open", "pending"].includes(filter) ? filter : filter === "unassigned" ? "open" : undefined),
                assigned: filter === "unassigned" ? "unassigned" : advanced.assigned || undefined,
                unread: filter === "unread" || searchParams.get("unread") || undefined,
                message_status: searchParams.get("message_status") || undefined,
                search: debouncedSearch || undefined,
                channel: advanced.channel || undefined,
                account_id: advanced.account_id || undefined,
                team_id: advanced.team_id || undefined,
                priority: advanced.priority || undefined,
                label: advanced.label || undefined,
                date_from: advanced.date_from || undefined,
                date_to: advanced.date_to || undefined,
            };
            const res = await conversationsService.conversations.list(params);
            if (requestId !== listRequestRef.current) return;

            const data = res.data?.data || {};
            const incoming = data.items || [];
            setConversations((current) => append
                ? mergeConversationPages(current, incoming)
                : preserve
                    ? mergeConversationPages(current, incoming, true)
                    : incoming);
            setListMeta(data.meta || { current_page: page, last_page: page, total: incoming.length, has_more: false });
            setListCounts(data.counts || { open: 0, pending: 0, unread: 0, unassigned: 0 });
            setListError("");
        } catch (error) {
            if (requestId === listRequestRef.current) {
                const message = error.response?.data?.message || "Could not load conversations.";

                if (append || silent || preserve) {
                    toastNotify.error(message);
                } else {
                    setListError(message);
                }
            }
        } finally {
            if (requestId === listRequestRef.current) {
                setListLoading(false);
                setLoadingMore(false);
            }
        }
    }, [filter, debouncedSearch, advanced, searchParams]);

    const loadConversation = useCallback(async (id, { silent = false } = {}) => {
        if (!silent) setDetailLoading(true);
        try {
            const res = await conversationsService.conversations.show(id);
            const data = res.data?.data || {};
            setActive(data.conversation);
            setMessages(sortChronologically(data.messages || []));
            setCanSendFreeform(!!data.can_send_freeform);
            setSupportsTemplates(data.supports_templates !== false);
            setCrmLead(data.crm_lead || null);
            if (data.auto_mark_read) conversationsService.conversations.markRead(id).catch(() => {});
        } catch (err) {
            if (!silent) toastNotify.error(err.response?.data?.message || "Failed to load conversation.");
        } finally {
            if (!silent) setDetailLoading(false);
        }
    }, []);

    useEffect(() => { loadList(); }, [loadList]);

    useEffect(() => { setSelectedIds([]); }, [filter, debouncedSearch, advanced]);

    useEffect(() => {
        refreshMeta();
        conversationsService.templates.list({ is_quick_reply: 1 }).then((res) => setQuickReplies(res.data?.data || [])).catch(() => {});
        conversationsService.templates.list({ is_quick_reply: 0 }).then((res) => setApprovedTemplates(res.data?.data || [])).catch(() => {});
    }, [refreshMeta]);

    useEffect(() => {
        if (conversationId) loadConversation(conversationId);
    }, [conversationId, loadConversation]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    /* ── real-time + polling fallback ── */
    useEffect(() => {
        let cleanup = () => {};
        let pollTimer = null;

        (async () => {
            const echo = await getEcho().catch(() => null);

            if (echo) {
                const channel = echo.private("conversations.inbox");
                channel.listen(".conversations.message.received", () => loadList({ silent: true, preserve: true }));
                channel.listen(".conversations.conversation.updated", () => loadList({ silent: true, preserve: true }));
                cleanup = () => {
                    channel.stopListening(".conversations.message.received");
                    channel.stopListening(".conversations.conversation.updated");
                    echo.leave("conversations.inbox");
                };
            } else {
                pollTimer = setInterval(() => {
                    if (document.visibilityState === "visible") loadList({ silent: true, preserve: true });
                }, LIST_POLL_MS);
            }
        })();

        return () => {
            cleanup();
            if (pollTimer) clearInterval(pollTimer);
        };
    }, [loadList]);

    useEffect(() => {
        if (!conversationId) return undefined;
        let cleanup = () => {};
        let pollTimer = null;

        (async () => {
            const echo = await getEcho().catch(() => null);

            if (echo) {
                const channel = echo.private(`conversations.conversation.${conversationId}`);
                channel.listen(".conversations.message.received", () => loadConversation(conversationId));
                channel.listen(".conversations.conversation.updated", () => loadConversation(conversationId));
                cleanup = () => {
                    channel.stopListening(".conversations.message.received");
                    channel.stopListening(".conversations.conversation.updated");
                    echo.leave(`conversations.conversation.${conversationId}`);
                };
            } else {
                pollTimer = setInterval(() => {
                    if (document.visibilityState === "visible") loadConversation(conversationId, { silent: true });
                }, CONVERSATION_POLL_MS);
            }
        })();

        return () => {
            cleanup();
            if (pollTimer) clearInterval(pollTimer);
        };
    }, [conversationId, loadConversation]);

    const sendText = async (event) => {
        event.preventDefault();
        const cleanBody = body.trim();
        const file = files[0];
        if ((!cleanBody && !file) || !conversationId || !canSendFreeform) return;

        setSending(true);
        try {
            let payload;
            if (file) {
                payload = new FormData();
                payload.append("media_file", file);
                if (cleanBody) payload.append("caption", cleanBody);
                if (replyToMessage?.id) payload.append("reply_to_message_id", replyToMessage.id);
            } else {
                payload = { body: cleanBody, reply_to_message_id: replyToMessage?.id || null };
            }

            await conversationsService.conversations.sendMessage(conversationId, payload);
            setBody("");
            setFiles([]);
            setReplyToMessage(null);
            loadConversation(conversationId, { silent: true });
            loadList({ silent: true, preserve: true });
            // The message is handed to Meta right after the response; pick up
            // its "sent" status without waiting for the next poll.
            window.setTimeout(() => loadConversation(conversationId, { silent: true }), SENT_STATUS_REFRESH_MS);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to send message.");
        } finally {
            setSending(false);
        }
    };
    const sendTemplateMessage = async (template, parameters = {}) => {
        setSending(true);
        try {
            await conversationsService.conversations.sendTemplate(conversationId, template.id, parameters);
            toastNotify.success("Template message queued.");
            setTemplateComposer(null);
            loadConversation(conversationId);
            loadList({ silent: true, preserve: true });
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to send template.");
        } finally {
            setSending(false);
        }
    };

    const chooseTemplate = (template) => {
        const format = template.parameter_format || "positional";
        const variables = templateVariables(template.body, format);

        if (variables.length === 0) {
            sendTemplateMessage(template);
            return;
        }

        setTemplateComposer({
            template,
            format,
            variables,
            values: Object.fromEntries(variables.map((variable) => [variable, ""])),
        });
    };

    const submitTemplate = (event) => {
        event.preventDefault();
        if (!templateComposer || Object.values(templateComposer.values).some((value) => !value.trim())) return;

        const parameters = templateComposer.format === "named"
            ? Object.fromEntries(Object.entries(templateComposer.values).map(([key, value]) => [key, value.trim()]))
            : templateComposer.variables.map((variable) => templateComposer.values[variable].trim());
        sendTemplateMessage(templateComposer.template, parameters);
    };

    const retryMessage = async (message) => {
        try {
            await conversationsService.conversations.retryMessage(message.id);
            toastNotify.success("Message queued for retry.");
            loadConversation(conversationId);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Retry failed.");
        }
    };

    const insertQuickReply = (reply) => {
        setBody(reply.body);
    };

    const handleThreadAction = (message, action) => {
        const original = messages.find((item) => String(item.id) === String(message.id));
        if (!original) return;
        if (action === "reply") setReplyToMessage(original);
        if (action === "retry") retryMessage(original);
    };
    const updateConversationLabels = async (nextLabels) => {
        setActive((a) => (a ? { ...a, labels: nextLabels } : a));
        try {
            await conversationsService.conversations.updateLabels(conversationId, nextLabels);
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to update labels.");
        }
    };

    const matchingQuickReplies = useMemo(() => {
        if (!body.startsWith("/") || body.length < 1) return [];
        return quickReplies.filter((r) => r.shortcut?.startsWith(body.toLowerCase())).slice(0, 5);
    }, [body, quickReplies]);

    const assignTo = async (userId, teamId) => {
        try {
            await conversationsService.conversations.assign(conversationId, { assigned_to: userId, assigned_team_id: teamId });
            toastNotify.success("Conversation assigned.");
            loadConversation(conversationId);
            loadList({ silent: true, preserve: true });
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to assign.");
        }
    };

    const claimConversation = async () => {
        try {
            await conversationsService.conversations.claim(conversationId);
            toastNotify.success("Conversation assigned to you.");
            loadConversation(conversationId);
            loadList({ silent: true, preserve: true });
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to claim conversation.");
        }
    };

    const changeStatus = async (status) => {
        try {
            await conversationsService.conversations.updateStatus(conversationId, status);
            toastNotify.success("Status updated.");
            loadConversation(conversationId);
            loadList({ silent: true, preserve: true });
        } catch (err) {
            toastNotify.error(err.response?.data?.message || "Failed to update status.");
        }
    };

    const changePriority = async (priority) => {
        try {
            await conversationsService.conversations.updatePriority(conversationId, priority);
            setActive((current) => ({ ...current, priority }));
            toastNotify.success("Priority updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update priority.");
        }
    };

    const runRowAction = async (conversation, action, value = null) => {
        try {
            if (action === "claim") await conversationsService.conversations.claim(conversation.id);
            if (action === "read") await conversationsService.conversations.markRead(conversation.id);
            if (action === "priority") await conversationsService.conversations.updatePriority(conversation.id, value);
            if (action === "close") await conversationsService.conversations.updateStatus(conversation.id, "closed");

            setConversations((current) => current
                .map((item) => item.id === conversation.id
                    ? {
                        ...item,
                        unread_count: action === "read" ? 0 : item.unread_count,
                        priority: action === "priority" ? value : item.priority,
                        assigned_to: action === "claim" ? user?.id : item.assigned_to,
                        assignee: action === "claim" ? user : item.assignee,
                    }
                    : item)
                .filter((item) => action !== "close" || item.id !== conversation.id));
            loadList({ silent: true, preserve: true });
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Conversation update failed.");
        }
    };

    const toggleSelected = (id) => {
        setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
    };

    const stopSelecting = () => {
        setSelectMode(false);
        setSelectedIds([]);
    };

    const toggleAllLoaded = () => {
        const loadedIds = filteredConversations.map((conversation) => conversation.id);
        const allLoadedSelected = loadedIds.length > 0 && loadedIds.every((id) => selectedIds.includes(id));

        setSelectedIds((current) => allLoadedSelected
            ? current.filter((id) => !loadedIds.includes(id))
            : [...new Set([...current, ...loadedIds])]);
    };

    const submitBulkAction = async (event) => {
        event.preventDefault();
        if (!selectedIds.length || !bulkForm.action || (bulkForm.action !== "close" && !bulkForm.value)) return;
        setBulkSaving(true);
        try {
            const response = await conversationsService.conversations.bulkAction({
                conversation_ids: selectedIds,
                action: bulkForm.action,
                value: bulkForm.action === "close" ? null : bulkForm.value,
            });
            toastNotify.success(response.data?.message || `${selectedIds.length} conversations updated.`);
            stopSelecting();
            setBulkForm({ action: "", value: "" });
            setBulkOpen(false);
            await loadList();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Bulk update failed.");
        } finally {
            setBulkSaving(false);
        }
    };

    const addNote = async (event) => {
        event.preventDefault();
        if (!noteBody.trim()) return;
        try {
            await conversationsService.conversations.addNote(conversationId, noteBody.trim());
            setNoteBody("");
            loadConversation(conversationId);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to add note.");
        }
    };

    const convertToLead = async () => {
        try {
            const response = await conversationsService.contacts.convertToLead(active.contact.id);
            setCrmLead(response.data?.data || null);
            toastNotify.success("Contact converted to CRM lead.");
        } catch (error) { toastNotify.error(error.response?.data?.message || "Lead conversion failed."); }
    };

    const searchCrmLeads = async () => {
        if (leadSearch.trim().length < 2) return;
        try { const response = await conversationsService.contacts.searchLeads(leadSearch.trim()); setLeadResults(response.data?.data || []); }
        catch (error) { toastNotify.error(error.response?.data?.message || "Lead search failed."); }
    };

    const linkLead = async (lead) => {
        try { await conversationsService.contacts.linkLead(active.contact.id, lead.id); setCrmLead(lead); setLeadResults([]); setLeadSearch(""); toastNotify.success("Existing lead linked."); }
        catch (error) { toastNotify.error(error.response?.data?.message || "Lead link failed."); }
    };

    const filteredConversations = useMemo(() => conversations, [conversations]);
    const activeContactName = active?.contact?.display_name || active?.contact?.name || active?.contact?.username || active?.contact?.phone || "Unknown contact";
    const sharedMessages = useMemo(() => {
        const contactName = active?.contact?.display_name || active?.contact?.name || active?.contact?.username || active?.contact?.phone;
        return messages.map((message) => toInboxMessage(message, contactName, user?.id));
    }, [active, messages, user?.id]);
    const runStarts = useMemo(() => messageRunStarts(sharedMessages), [sharedMessages]);
    const activeAdvancedFilters = useMemo(() => {
        const findName = (items, value, fallbackKey = "name") => items?.find((item) => String(item.id) === String(value))?.[fallbackKey];

        return [
            { key: "conversation_status", label: "Status", value: advanced.conversation_status, display: { closed: "Closed", resolved: "Resolved" }[advanced.conversation_status] },
            { key: "channel", label: "Channel", value: advanced.channel, display: advanced.channel ? channelMeta(advanced.channel).label : "" },
            { key: "account_id", label: "Account", value: advanced.account_id, display: findName(meta.accounts, advanced.account_id, "label") },
            { key: "team_id", label: "Team", value: advanced.team_id, display: findName(meta.teams, advanced.team_id) },
            { key: "assigned", label: "Staff", value: advanced.assigned, display: findName(meta.staff, advanced.assigned) },
            { key: "priority", label: "Priority", value: advanced.priority, display: advanced.priority ? advanced.priority.charAt(0).toUpperCase() + advanced.priority.slice(1) : "" },
            { key: "label", label: "Label", value: advanced.label, display: advanced.label },
            { key: "date_from", label: "From", value: advanced.date_from, display: advanced.date_from },
            { key: "date_to", label: "To", value: advanced.date_to, display: advanced.date_to },
        ].filter((item) => item.value).map((item) => ({ ...item, display: item.display || item.value }));
    }, [advanced, meta]);
    const advancedFilterCount = activeAdvancedFilters.length;
    // The channel has its own tabs, so it is not repeated as a removable chip.
    const filterChips = activeAdvancedFilters.filter((item) => item.key !== "channel");
    const selecting = canViewAll && (selectMode || selectedIds.length > 0);
    const showAccount = useMemo(() => new Set(conversations.map((conversation) => conversation.account?.id ?? conversation.account?.label)).size > 1, [conversations]);
    const hasListFilters = Boolean(search.trim()) || filter !== DEFAULT_FILTER || advancedFilterCount > 0;

    const clearListFilters = () => {
        setSearch("");
        setFilter(DEFAULT_FILTER);
        setAdvanced({ ...EMPTY_ADVANCED_FILTERS });
        setFiltersOpen(false);
    };

    const selectPrimaryFilter = (value) => {
        setFilter(value);
        setAdvanced((current) => ({
            ...current,
            conversation_status: "",
        }));
    };

    return (
        <div className="space-y-3">
            <header className={`${conversationId ? "hidden lg:flex" : "flex"} flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
                <div><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Inbox</h1><p className="mt-1 text-sm text-slate-500">Manage customer conversations, assignments, and replies.</p></div>
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" className="gap-2"><Link to="/admin/conversations/automations"><Workflow size={15} />Automations</Link></Button>
                    <Button type="button" variant="outline" className="gap-2" onClick={() => setLabelsOpen(true)}><Tag size={15} />Manage Labels</Button>
                </div>
            </header>

            <div className={`grid min-h-[560px] grid-cols-1 gap-3 ${conversationId ? "h-[calc(100vh-120px)]" : "h-[calc(100vh-218px)]"} lg:h-[calc(100vh-218px)] lg:grid-cols-[320px_minmax(0,1fr)_280px] xl:grid-cols-[350px_minmax(0,1fr)_300px]`}>
            {/* ── Left: conversation list ── */}
            <div className={`${conversationId ? "hidden lg:flex" : "flex"} min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-cDarkView`}>
                <div className="space-y-2 border-b border-slate-100 px-3 pb-2 pt-3 dark:border-slate-800">
                    {selecting ? <div className="flex h-8 items-center gap-2">
                        <button type="button" title="Stop selecting" aria-label="Stop selecting" onClick={stopSelecting} className="flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"><X size={16} /></button>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">{selectedIds.length} selected</span>
                        <button type="button" onClick={toggleAllLoaded} className="text-xs font-semibold text-cPrimary600 hover:underline">
                            {filteredConversations.length > 0 && filteredConversations.every((conversation) => selectedIds.includes(conversation.id)) ? "Clear all" : "Select all"}
                        </button>
                        <Button type="button" size="sm" title="Open bulk actions" disabled={!selectedIds.length} onClick={() => setBulkOpen(true)} className="ml-auto h-8 gap-1.5 px-3 text-xs"><MoreHorizontal size={14} />Actions</Button>
                    </div> : <div className="flex h-8 items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <h2 className="text-base font-bold text-slate-900 dark:text-white">Chats</h2>
                            {!listLoading && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-300">{listMeta.total || filteredConversations.length}</span>}
                        </div>
                        <div className="flex items-center gap-1">
                        {canViewAll && <button type="button" title="Select chats" aria-label="Select chats" onClick={() => setSelectMode(true)} className="flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-white"><ListChecks size={17} /></button>}
                        {SHOW_LIST_FILTERS && <DropdownMenu open={filtersOpen} onOpenChange={setFiltersOpen}>
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    title={filtersOpen ? "Hide advanced filters" : "Show advanced filters"}
                                    aria-expanded={filtersOpen}
                                    className={`relative flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition ${filtersOpen || advancedFilterCount ? "border-cPrimary300 bg-cPrimary50 text-cPrimary700 dark:bg-cPrimary900/20" : "border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}`}
                                >
                                    <SlidersHorizontal size={13} />Filters
                                    {advancedFilterCount > 0 && <span className="flex size-4 items-center justify-center rounded-full bg-cPrimary600 text-[9px] font-bold text-white">{advancedFilterCount}</span>}
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" sideOffset={6} className="w-[min(20rem,calc(100vw-1.5rem))] space-y-3 p-3" onCloseAutoFocus={(event) => event.preventDefault()}>
                                <div className="flex items-center justify-between gap-3">
                                    <div><p className="text-sm font-semibold">Advanced filters</p><p className="text-xs text-slate-400">Selections apply instantly.</p></div>
                                    {advancedFilterCount > 0 && <button type="button" title="Reset advanced filters" onClick={() => setAdvanced({ ...EMPTY_ADVANCED_FILTERS })} className="text-xs font-semibold text-cPrimary600 hover:underline">Reset</button>}
                                </div>
                                <DropdownMenuSeparator />
                                <div className="grid grid-cols-2 gap-2">
                                    <FilterField label="Status"><select value={advanced.conversation_status} onChange={(event) => setAdvanced((current) => ({ ...current, conversation_status: event.target.value }))} className={filterSelectClass}><option value="">Use quick filter</option><option value="closed">Closed</option><option value="resolved">Resolved</option></select></FilterField>
                                    <FilterField label="Priority"><select value={advanced.priority} onChange={(event) => setAdvanced((current) => ({ ...current, priority: event.target.value }))} className={filterSelectClass}><option value="">All priorities</option>{["low", "normal", "high", "urgent"].map((item) => <option key={item} value={item}>{item.charAt(0).toUpperCase() + item.slice(1)}</option>)}</select></FilterField>
                                    <FilterField label="Label"><select value={advanced.label} onChange={(event) => setAdvanced((current) => ({ ...current, label: event.target.value }))} className={filterSelectClass}><option value="">All labels</option>{(meta.labels || []).map((item) => <option key={item.key} value={item.name}>{item.name}</option>)}</select></FilterField>
                                    <FilterField label="Channel"><select value={advanced.channel} onChange={(event) => setAdvanced((current) => ({ ...current, channel: event.target.value }))} className={filterSelectClass}><option value="">All channels</option>{CHANNELS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></FilterField>
                                    {(meta.accounts || []).length > 1 && <FilterField label="Account"><select value={advanced.account_id} onChange={(event) => setAdvanced((current) => ({ ...current, account_id: event.target.value }))} className={filterSelectClass}><option value="">All accounts</option>{(meta.accounts || []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></FilterField>}
                                    {canViewAll && <FilterField label="Team"><select value={advanced.team_id} onChange={(event) => setAdvanced((current) => ({ ...current, team_id: event.target.value }))} className={filterSelectClass}><option value="">All teams</option>{(meta.teams || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FilterField>}
                                    {canViewAll && <FilterField label="Staff"><select value={advanced.assigned} onChange={(event) => setAdvanced((current) => ({ ...current, assigned: event.target.value }))} className={filterSelectClass}><option value="">All staff</option>{(meta.staff || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FilterField>}
                                </div>
                                {canViewAll && <div className="grid grid-cols-2 gap-2">
                                    <FilterField label="From"><input type="date" value={advanced.date_from} onChange={(event) => setAdvanced((current) => ({ ...current, date_from: event.target.value }))} className={filterSelectClass} /></FilterField>
                                    <FilterField label="To"><input type="date" value={advanced.date_to} onChange={(event) => setAdvanced((current) => ({ ...current, date_to: event.target.value }))} className={filterSelectClass} /></FilterField>
                                </div>}
                            </DropdownMenuContent>
                        </DropdownMenu>}
                        </div>
                    </div>}
                    <div className="relative">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search chats…"
                            className="h-9 w-full rounded-lg border border-transparent bg-slate-100 pl-9 pr-8 text-sm outline-none transition focus:border-cPrimary400 focus:bg-white focus:ring-2 focus:ring-cPrimary100 dark:bg-slate-800 dark:focus:bg-slate-900"
                        />
                        {search && <button type="button" title="Clear search" aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"><X size={14} /></button>}
                    </div>
                    {SHOW_LIST_FILTERS && <div className="mt-3 grid rounded-lg bg-slate-100 p-1 dark:bg-slate-900" style={{ gridTemplateColumns: `repeat(${canViewAll ? 4 : 3}, minmax(0, 1fr))` }}>
                        {[...PRIMARY_FILTERS, ...(canViewAll ? [{ value: "unassigned", label: "Unassigned" }] : [])].map((item) => (
                            <button
                                key={item.value}
                                type="button"
                                title={`Show ${item.label.toLowerCase()} conversations`}
                                onClick={() => selectPrimaryFilter(item.value)}
                                className={`rounded-md px-1 py-1.5 text-[11px] font-semibold transition ${!advanced.conversation_status && filter === item.value ? "bg-white text-cPrimary700 shadow-sm dark:bg-slate-800 dark:text-cPrimary300" : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"}`}
                            >
                                <span>{item.label}</span>
                                <span className={`ml-1 text-[9px] ${!advanced.conversation_status && filter === item.value ? "text-cPrimary500" : "text-slate-400"}`}>{listCounts[item.value] ?? 0}</span>
                            </button>
                        ))}
                    </div>}

                    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {CHANNEL_TABS.map((item) => {
                            const current = advanced.channel === item.value;
                            return <button
                                key={item.value || "all"}
                                type="button"
                                aria-pressed={current}
                                title={item.value ? `Show ${item.label} chats` : "Show all chats"}
                                onClick={() => setAdvanced((state) => ({ ...state, channel: item.value }))}
                                className={`flex h-7 shrink-0 items-center gap-1.5 rounded-full pl-1 pr-3 text-xs font-semibold transition ${item.value ? "" : "pl-3"} ${current ? "bg-cPrimary600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"}`}
                            >
                                {item.value && <ChannelIcon channel={item.value} size={20} />}{item.label}
                            </button>;
                        })}
                    </div>
                    {filterChips.length > 0 && <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {filterChips.map((item) => <button
                            key={item.key}
                            type="button"
                            title={`Remove ${item.label} filter`}
                            onClick={() => setAdvanced((current) => ({ ...current, [item.key]: "" }))}
                            className="flex shrink-0 items-center gap-1 rounded-full bg-cPrimary50 px-2 py-1 text-[10px] font-medium text-cPrimary700 hover:bg-cPrimary100 dark:bg-cPrimary900/20 dark:text-cPrimary300"
                        >
                            <span className="max-w-28 truncate">{item.label}: {item.display}</span><X size={10} />
                        </button>)}
                    </div>}
                </div>
                <div className="flex-1 overflow-y-auto">
                    {listLoading && <ConversationListSkeleton />}
                    {!listLoading && listError && <div className="flex flex-col items-center px-6 py-10 text-center"><AlertTriangle size={24} className="text-amber-500" /><p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">Couldn’t load conversations</p><p className="mt-1 text-xs text-slate-400">{listError}</p><Button type="button" variant="outline" size="sm" title="Retry loading conversations" onClick={() => loadList()} className="mt-3 gap-1.5"><RefreshCw size={13} />Retry</Button></div>}
                    {!listLoading && !listError && filteredConversations.length === 0 && (
                        <div className="flex flex-col items-center px-6 py-12 text-center">
                            <div className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800"><InboxIcon size={22} /></div>
                            <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">{hasListFilters ? "No matching conversations" : "Your inbox is clear"}</p>
                            <p className="mt-1 max-w-52 text-xs leading-relaxed text-slate-400">{hasListFilters ? "Try a different view or clear the current filters." : "New conversations will appear here automatically."}</p>
                            {hasListFilters && <Button type="button" variant="outline" size="sm" title="Clear all conversation filters" onClick={clearListFilters} className="mt-4">Clear filters</Button>}
                        </div>
                    )}
                    {!listLoading && !listError && filteredConversations.map((conversation) => <ConversationListItem
                        key={conversation.id}
                        conversation={conversation}
                        active={String(conversation.id) === String(conversationId)}
                        selected={selectedIds.includes(conversation.id)}
                        selecting={selecting}
                        showAccount={showAccount}
                        canBulk={canViewAll}
                        canAssign={canAssign}
                        canChangeStatus={canChangeStatus}
                        onOpen={(id) => navigate(`/admin/conversations/inbox/${id}`)}
                        onSelect={toggleSelected}
                        onAction={runRowAction}
                    />)}
                    {!listLoading && !listError && listMeta.has_more && <div className="p-3 text-center"><Button type="button" variant="outline" size="sm" title="Load more conversations" disabled={loadingMore} onClick={() => loadList({ page: (listMeta.current_page || 1) + 1, append: true })} className="gap-1.5">{loadingMore && <RefreshCw size={13} className="animate-spin" />}Load more</Button></div>}
                </div>
            </div>

            {/* Center: shared Core Inbox thread and composer */}
            <div className={`${conversationId ? "flex" : "hidden lg:flex"} min-h-0 flex-col rounded-lg border border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-900/30`}>
                {!conversationId && (
                    <div className="flex flex-1 flex-col items-center justify-center gap-2 text-slate-400">
                        <InboxIcon size={40} className="text-slate-300" />
                        <p className="text-sm">Select a conversation to start replying.</p>
                    </div>
                )}
                {conversationId && (
                    <>
                        <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-cDarkView">
                            <button type="button" title="Back to conversations" onClick={() => navigate("/admin/conversations/inbox")} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"><ArrowLeft size={17} /></button>
                            {active ? <ContactAvatar name={activeContactName} avatarUrl={active.contact?.avatar_url} channel={active.channel} size="size-10" /> : null}
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-[15px] font-semibold text-slate-900 dark:text-white">{active ? activeContactName : "…"}</p>
                                <p className="truncate text-xs text-slate-400">{active ? `${channelMeta(active.channel).label} · ${active.account?.label || ""}` : ""}</p>
                            </div>
                            <button type="button" title="View conversation details" onClick={() => setMobileDetailsOpen(true)} className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"><Info size={17} /></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            {detailLoading ? <p className="text-center text-sm text-slate-400">Loading...</p> : <InboxConversationThread
                                currentUserId={user?.id}
                                messages={sharedMessages}
                                onMessageAction={handleThreadAction}
                                classNames={{ dayGroup: "space-y-0" }}
                                renderMessage={({ message, onAction, onPreview }) => <ChatMessage key={message.id} message={message} onAction={onAction} onPreview={onPreview} startsRun={runStarts.has(message.id)} />}
                            />}
                            <div ref={bottomRef} />
                        </div>
                        <div className="border-t border-slate-200 bg-white dark:border-slate-700 dark:bg-cDarkView">
                            {active?.thread_owner_app_id && <div className="mx-3 mt-3 flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"><AlertTriangle size={13} />Another connected app currently controls this thread, so replies may not be delivered until it hands control back.</div>}
                            {!canSendFreeform && messages.length > 0 && <div className="mx-3 mt-3 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/40 dark:bg-amber-950/20"><AlertTriangle size={13} />{supportsTemplates ? "24-hour customer window is closed. Send an approved template to re-open it." : `The reply window on ${channelMeta(active?.channel).label} has closed. Wait for the customer to message again.`}</div>}
                            {matchingQuickReplies.length > 0 && <div className="mx-3 mt-3 space-y-1 rounded-md border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-900">{matchingQuickReplies.map((reply) => <button key={reply.id} type="button" onClick={() => insertQuickReply(reply)} className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-white dark:hover:bg-slate-800"><span className="shrink-0 font-mono font-semibold text-cPrimary600">{reply.shortcut}</span><span className="truncate text-slate-500">{reply.body}</span></button>)}</div>}
                            {replyToMessage && <div className="mx-3 mt-3 flex items-center justify-between rounded-md border-l-4 border-cPrimary500 bg-slate-50 px-3 py-2 text-xs"><span className="truncate">Replying to: {replyToMessage.body || replyToMessage.type}</span><button type="button" title="Cancel reply" onClick={() => setReplyToMessage(null)} className="font-bold">&times;</button></div>}
                            <InboxReplyComposer
                                capabilities={{ attachments: true, internalNotes: false, maxLength: 4096 }}
                                compact
                                disabled={!canSendFreeform}
                                display={{ tabs: false, characterCount: false, attachmentCounter: false }}
                                submitOnEnter={matchingQuickReplies.length === 0}
                                files={files}
                                limits={CONVERSATION_ATTACHMENT_LIMITS}
                                message={body}
                                onFilesChange={setFiles}
                                onMessageChange={setBody}
                                onSubmit={sendText}
                                placeholder={canSendFreeform ? "Type a message… (/ for quick replies)" :(supportsTemplates ? "Freeform text disabled - use an approved template" : "Reply window closed - wait for the customer")}
                                sending={sending}
                                toolbar={supportsTemplates ? <DropdownMenu><DropdownMenuTrigger asChild><button type="button" title="Send approved template" className="rounded-md border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-50">Templates</button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-64"><DropdownMenuLabel>Approved templates</DropdownMenuLabel><DropdownMenuSeparator />{approvedTemplates.length === 0 ? <p className="px-2 py-1.5 text-xs text-slate-400">No approved templates yet.</p> : null}{approvedTemplates.map((template) => <DropdownMenuItem key={template.id} onClick={() => chooseTemplate(template)}>{template.name}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu> : null}
                            />
                        </div>
                    </>
                )}
            </div>
            {/* ── Right: contact detail ── */}
            <div className="hidden min-h-0 flex-col gap-4 overflow-y-auto rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-cDarkView lg:flex">
                {!active && <p className="text-sm text-slate-400">No conversation selected.</p>}
                {active && (
                    <>
                        <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">Contact</p>
                            <div className="mt-2 space-y-2">
                                <DetailRow icon={User} label="Name">{active.contact?.display_name || active.contact?.name || "—"}</DetailRow>
                                <DetailRow icon={Users} label="Phone">{active.contact?.phone}</DetailRow>
                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-900 dark:text-white">Assignment</p>{canAssign && !active.assigned_to && <button type="button" title="Assign this conversation to me" onClick={claimConversation} disabled={!user?.id} className="rounded-md bg-cPrimary50 px-2 py-1 text-xs font-semibold text-cPrimary700 hover:bg-cPrimary100 disabled:opacity-50 dark:bg-cPrimary900/20">Assign to me</button>}</div>
                            <div className="mt-2 space-y-2">
                                {canAssign ? <><DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="outline" size="sm" className="w-full justify-start gap-2">
                                            <UserPlus size={14} />
                                            {active.assignee?.name || "Unassigned"}
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="start" className="w-56">
                                        <DropdownMenuLabel>Assign to staff</DropdownMenuLabel>
                                        <DropdownMenuSeparator />
                                        {(meta.staff || []).map((s) => (
                                            <DropdownMenuItem key={s.id} onClick={() => assignTo(s.id, null)}>{s.name}</DropdownMenuItem>
                                        ))}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="outline" size="sm" className="w-full justify-start gap-2">
                                            <Users size={14} />
                                            {active.assigned_team?.name || active.assignedTeam?.name || "No team"}
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="start" className="w-56">
                                        <DropdownMenuLabel>Assign to team</DropdownMenuLabel>
                                        <DropdownMenuSeparator />
                                        {(meta.teams || []).map((t) => (
                                            <DropdownMenuItem key={t.id} onClick={() => assignTo(null, t.id)}>{t.name}</DropdownMenuItem>
                                        ))}
                                    </DropdownMenuContent>
                                </DropdownMenu></> : <div className="space-y-1.5 rounded-md bg-slate-50 p-2.5 text-xs text-slate-500 dark:bg-slate-800/60"><p><span className="font-medium text-slate-700 dark:text-slate-200">Staff:</span> {active.assignee?.name || "Unassigned"}</p><p><span className="font-medium text-slate-700 dark:text-slate-200">Team:</span> {active.assigned_team?.name || active.assignedTeam?.name || "No team"}</p></div>}
                            </div>
                            {(active.assignment_history || []).length > 0 && <details className="mt-3 rounded-md bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                                <summary className="cursor-pointer font-semibold text-slate-600 dark:text-slate-300">Assignment history</summary>
                                <div className="mt-2 space-y-2">{active.assignment_history.slice(0, 5).map((entry) => <div key={entry.id} className="border-l-2 border-slate-200 pl-2 dark:border-slate-700">
                                    <p className="font-medium text-slate-700 dark:text-slate-200">{entry.assigned_staff?.name || entry.assigned_team?.name || "Unassigned"}</p>
                                    <p className="text-slate-400">{entry.source === "claim" ? "Claimed" : labelize(entry.source)}{entry.assigned_by_user?.name ? ` by ${entry.assigned_by_user.name}` : " automatically"} · {formatDateTime(entry.created_at)}</p>
                                </div>)}</div>
                            </details>}
                        </div>

                        {meta.crm_enabled && <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">CRM</p>
                            {crmLead ? <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 p-2 text-xs"><p className="font-semibold">{crmLead.name}</p><p className="text-slate-500">{crmLead.lead_code} · {crmLead.status}</p><Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => window.open(`/admin/crm/leads/${crmLead.id}`, "_blank")}>View Lead</Button></div> : <div className="mt-2 space-y-2"><Button type="button" size="sm" className="w-full" onClick={convertToLead}>Convert to Lead</Button><div className="flex gap-1"><input value={leadSearch} onChange={(event) => setLeadSearch(event.target.value)} placeholder="Search existing lead" className="h-8 min-w-0 flex-1 rounded border border-slate-200 px-2 text-xs" /><Button type="button" size="sm" variant="outline" onClick={searchCrmLeads}>Find</Button></div>{leadResults.map((lead) => <button key={lead.id} type="button" onClick={() => linkLead(lead)} className="block w-full rounded bg-slate-50 p-2 text-left text-xs"><strong>{lead.name}</strong><br />{lead.lead_code} · {lead.phone}</button>)}</div>}
                        </div>}

                        <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">Status</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {["open", "pending", "resolved", "closed"].map((s) => (
                                    <button
                                        key={s}
                                        type="button"
                                        onClick={() => changeStatus(s)}
                                        className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${active.status === s ? "bg-cPrimary600 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800"}`}
                                    >
                                        {s === "pending" ? "Pending customer" : s}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">Priority</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">{["low", "normal", "high", "urgent"].map((item) => <button key={item} type="button" onClick={() => changePriority(item)} className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${active.priority === item ? "bg-red-600 text-white" : "bg-slate-100 text-slate-500"}`}>{item}</button>)}</div>
                        </div>

                        <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">Labels</p>
                            <div className="mt-2">
                                <TagsInput
                                    canEdit
                                    allowCreate={false}
                                    options={meta.labels || []}
                                    value={active.labels || []}
                                    onChange={updateConversationLabels}
                                    valueKey="key"
                                    colorKey="color"
                                    labelKey="name"
                                    outputFormat="value"
                                    emptyText="No labels"
                                    mode="inline"
                                />
                            </div>
                        </div>

                        <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">Internal Notes</p>
                            <form onSubmit={addNote} className="mt-2 space-y-2"><textarea value={noteBody} onChange={(event) => setNoteBody(event.target.value)} rows={2} placeholder="Visible to staff only" className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs" /><Button type="submit" size="sm" variant="outline" disabled={!noteBody.trim()}>Add note</Button></form>
                            <div className="mt-2 space-y-2">{(active.notes || []).map((note) => <div key={note.id} className="rounded-md bg-amber-50 p-2 text-xs"><p>{note.body}</p><p className="mt-1 text-[10px] text-slate-400">{note.user?.name || "System"} · {timeAgo(note.created_at)}</p></div>)}</div>
                        </div>
                    </>
                )}
            </div>
            </div>

            <Dialog open={mobileDetailsOpen} onOpenChange={setMobileDetailsOpen}>
                <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md lg:hidden">
                    <DialogHeader><DialogTitle>Conversation details</DialogTitle><DialogDescription>Customer, assignment, and workflow information.</DialogDescription></DialogHeader>
                    {active && <div className="space-y-4">
                        <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60"><p className="font-semibold text-slate-900 dark:text-white">{active.contact?.display_name || active.contact?.name || active.contact?.phone}</p><p className="mt-1 text-xs text-slate-500">{active.contact?.phone} · {active.account?.label}</p></div>
                        <div><p className="mb-2 text-sm font-semibold">Assignment</p>{canAssign ? <div className="grid grid-cols-2 gap-2"><select aria-label="Assign staff" value={active.assigned_to || ""} onChange={(event) => assignTo(event.target.value ? Number(event.target.value) : null, null)} className={filterSelectClass}><option value="">Unassigned</option>{(meta.staff || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select aria-label="Assign team" value={active.assigned_team_id || ""} onChange={(event) => assignTo(null, event.target.value ? Number(event.target.value) : null)} className={filterSelectClass}><option value="">No team</option>{(meta.teams || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div> : <p className="text-xs text-slate-500">{active.assignee?.name || "Unassigned"} · {active.assigned_team?.name || active.assignedTeam?.name || "No team"}</p>}</div>
                        <div><p className="mb-2 text-sm font-semibold">Workflow</p><div className="grid grid-cols-2 gap-2"><select aria-label="Conversation status" disabled={!canChangeStatus} value={active.status || "open"} onChange={(event) => changeStatus(event.target.value)} className={filterSelectClass}>{["open", "pending", "resolved", "closed"].map((item) => <option key={item} value={item}>{item === "pending" ? "Waiting" : item.charAt(0).toUpperCase() + item.slice(1)}</option>)}</select><select aria-label="Conversation priority" disabled={!canChangeStatus} value={active.priority || "normal"} onChange={(event) => changePriority(event.target.value)} className={filterSelectClass}>{["low", "normal", "high", "urgent"].map((item) => <option key={item} value={item}>{item.charAt(0).toUpperCase() + item.slice(1)}</option>)}</select></div></div>
                        {(active.labels || []).length > 0 && <div><p className="mb-2 text-sm font-semibold">Labels</p><div className="flex flex-wrap gap-1.5">{active.labels.map((label) => <span key={label} className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{label}</span>)}</div></div>}
                    </div>}
                </DialogContent>
            </Dialog>

            <Dialog open={bulkOpen} onOpenChange={(open) => { if (!bulkSaving) setBulkOpen(open); }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader><DialogTitle>Update {selectedIds.length} conversations</DialogTitle><DialogDescription>Apply one action to all selected conversations.</DialogDescription></DialogHeader>
                    <form onSubmit={submitBulkAction} className="space-y-4">
                        <label className="grid gap-1.5 text-sm font-medium"><span>Action</span><select value={bulkForm.action} onChange={(event) => setBulkForm({ action: event.target.value, value: "" })} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">Choose action</option><option value="assign_staff">Assign staff</option><option value="assign_team">Assign team</option><option value="add_label">Add label</option><option value="priority">Change priority</option><option value="close">Close conversations</option></select></label>
                        {bulkForm.action === "assign_staff" && <label className="grid gap-1.5 text-sm font-medium"><span>Staff</span><select required value={bulkForm.value} onChange={(event) => setBulkForm((current) => ({ ...current, value: event.target.value }))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">Select staff</option>{(meta.staff || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
                        {bulkForm.action === "assign_team" && <label className="grid gap-1.5 text-sm font-medium"><span>Team</span><select required value={bulkForm.value} onChange={(event) => setBulkForm((current) => ({ ...current, value: event.target.value }))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">Select team</option>{(meta.teams || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
                        {bulkForm.action === "add_label" && <label className="grid gap-1.5 text-sm font-medium"><span>Label</span><select required value={bulkForm.value} onChange={(event) => setBulkForm((current) => ({ ...current, value: event.target.value }))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">Select label</option>{(meta.labels || []).map((item) => <option key={item.key} value={item.name}>{item.name}</option>)}</select></label>}
                        {bulkForm.action === "priority" && <label className="grid gap-1.5 text-sm font-medium"><span>Priority</span><select required value={bulkForm.value} onChange={(event) => setBulkForm((current) => ({ ...current, value: event.target.value }))} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="">Select priority</option>{["low", "normal", "high", "urgent"].map((item) => <option key={item} value={item}>{item.charAt(0).toUpperCase() + item.slice(1)}</option>)}</select></label>}
                        {bulkForm.action === "close" && <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">Selected conversations will move out of the active inbox. A new customer message can reopen them according to inbox settings.</div>}
                        <DialogFooter><Button type="button" variant="outline" disabled={bulkSaving} onClick={() => setBulkOpen(false)}>Cancel</Button><Button type="submit" disabled={bulkSaving || !bulkForm.action || (bulkForm.action !== "close" && !bulkForm.value)}>{bulkSaving ? "Updating…" : "Apply action"}</Button></DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={labelsOpen} onOpenChange={setLabelsOpen}>
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader><DialogTitle>Manage Labels</DialogTitle><DialogDescription>Create labels used for inbox organization, filtering, and automation rules.</DialogDescription></DialogHeader>
                    <LabelsManager embedded onChanged={refreshMeta} />
                </DialogContent>
            </Dialog>

            <Dialog open={Boolean(templateComposer)} onOpenChange={(open) => !open && !sending && setTemplateComposer(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Send {templateComposer?.template?.name}</DialogTitle>
                        <DialogDescription>Enter the customer-specific values required by this approved Meta template.</DialogDescription>
                    </DialogHeader>
                    {templateComposer && <form onSubmit={submitTemplate} className="space-y-4">
                        <div className="rounded-lg bg-slate-50 p-3 text-sm leading-6 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{renderTemplate(templateComposer.template.body, templateComposer.values)}</div>
                        <div className="space-y-3">{templateComposer.variables.map((variable, index) => <label key={variable} className="grid gap-1.5 text-sm font-medium"><span>Value for {`{{${variable}}}`}</span><input autoFocus={index === 0} required value={templateComposer.values[variable] || ""} onChange={(event) => setTemplateComposer((current) => ({ ...current, values: { ...current.values, [variable]: event.target.value } }))} placeholder={`Enter ${String(variable).replaceAll("_", " ")}`} className="h-9 rounded-md border border-input bg-background px-3 text-sm" /></label>)}</div>
                        <DialogFooter><Button type="button" variant="outline" disabled={sending} onClick={() => setTemplateComposer(null)}>Cancel</Button><Button type="submit" disabled={sending || Object.values(templateComposer.values).some((value) => !value.trim())}>{sending ? "Sending..." : "Send template"}</Button></DialogFooter>
                    </form>}
                </DialogContent>
            </Dialog>
        </div>
    );
}

function templateVariables(body = "", format = "positional") {
    const pattern = format === "named" ? /\{\{([a-z][a-z0-9_]*)\}\}/g : /\{\{(\d+)\}\}/g;
    const variables = [...new Set([...String(body).matchAll(pattern)].map((match) => match[1]))];

    return format === "named" ? variables : variables.sort((a, b) => Number(a) - Number(b));
}

function renderTemplate(body, values) {
    return Object.entries(values).reduce(
        (text, [variable, value]) => text.replaceAll(`{{${variable}}}`, value || `{{${variable}}}`),
        body || ""
    );
}
