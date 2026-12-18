import { Check, FileText, LoaderCircle, Lock, UserRound } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import FileViewerModal from "@backend/components/media/file/FileViewerModal";
import { cn } from "@backend/lib/utils";

import { formatDate, formatTime } from "./inboxFormatters";

export default function InboxConversationThread({
    appearance,
    className,
    classNames = {},
    currentUserId,
    display,
    emptyText = "No messages yet.",
    messages = [],
    onMessageAction,
    renderAttachment,
    renderMessage,
    resolveAttachment,
}) {
    const [previewFiles, setPreviewFiles] = useState([]);
    const groups = useMemo(() => groupByDay(messages), [messages]);
    const view = {
        attachmentPreviews: true, attachments: true, author: true, avatar: true,
        dayDividers: true, deliveryStatus: true, edited: true, emptyState: true,
        internalLabel: true, messageActions: true, timestamp: true,
        ...(display || {}),
    };
    const appearanceStyle = appearance ? {
        "--inbox-incoming-bg": appearance.incomingBg,
        "--inbox-incoming-text": appearance.incomingText,
        "--inbox-outgoing-bg": appearance.outgoingBg,
        "--inbox-outgoing-text": appearance.outgoingText,
        "--inbox-internal-bg": appearance.internalBg,
        "--inbox-internal-text": appearance.internalText,
        "--inbox-bubble-radius": appearance.bubbleRadius,
    } : undefined;

    if (!messages.length) {
        if (!view.emptyState) return null;
        return <div className={cn("rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400", classNames.empty, className)}>{emptyText}</div>;
    }

    return (
        <>
            <div className={cn(appearance?.density === "compact" ? "space-y-3" : "space-y-5", className)} style={appearanceStyle}>
                {groups.map((group) => (
                    <section key={group.key} className={cn("space-y-4", classNames.dayGroup)}>
                        {view.dayDividers ? <div className={cn("flex items-center gap-3 py-1", classNames.dayDivider)}><span className="h-px flex-1 bg-slate-200" /><span className="text-[11px] font-semibold text-slate-400">{group.label}</span><span className="h-px flex-1 bg-slate-200" /></div> : null}
                        {group.items.map((message) => renderMessage
                            ? renderMessage({
                                currentUserId,
                                display: view,
                                message,
                                onAction: onMessageAction,
                                onPreview: (file) => setPreviewFiles([file]),
                            })
                            : <Message
                                key={message.id}
                                classNames={classNames}
                                currentUserId={currentUserId}
                                display={view}
                                message={message}
                                onAction={onMessageAction}
                                onPreview={(file) => setPreviewFiles([file])}
                                renderAttachment={renderAttachment}
                                resolveAttachment={resolveAttachment}
                            />)}
                    </section>
                ))}
            </div>
            <FileViewerModal files={previewFiles} open={previewFiles.length > 0} onClose={() => setPreviewFiles([])} />
        </>
    );
}

function Message({ classNames, currentUserId, display, message, onAction, onPreview, renderAttachment, resolveAttachment }) {
    const staff = message.direction === "outbound";
    const internal = message.visibility === "internal";
    const own = Boolean(message.is_own) || (staff && currentUserId != null && String(message.sender_id) === String(currentUserId));
    const [actionsOpen, setActionsOpen] = useState(false);
    const author = own ? "You" : (message.sender_name || (staff ? "Staff" : "Customer"));
    const bubbleClass = internal
        ? cn("border border-amber-200 bg-[var(--inbox-internal-bg,_#fffbeb)] text-[var(--inbox-internal-text,_#78350f)]", classNames.internalBubble)
        : staff
            ? cn("bg-[var(--inbox-outgoing-bg,_#2563eb)] text-[var(--inbox-outgoing-text,_#ffffff)]", classNames.outgoingBubble)
            : cn("border border-slate-200 bg-[var(--inbox-incoming-bg,_#ffffff)] text-[var(--inbox-incoming-text,_#1e293b)]", classNames.incomingBubble);

    return (
        <article className={cn("flex gap-2.5", staff && "flex-row-reverse", classNames.message)}>
            {display.avatar ? <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold", staff ? "bg-cPrimary50 text-cPrimary700" : "bg-slate-200 text-slate-600", classNames.avatar)}>{message.sender_name?.charAt(0).toUpperCase() || <UserRound size={14} />}</span> : null}
            <div className={cn("flex max-w-[86%] flex-col gap-1.5 sm:max-w-[78%]", staff ? "items-end" : "items-start", classNames.messageBody)}>
                {display.author || display.timestamp || (display.edited && message.edited_at) || (display.messageActions && message.actions?.length && onAction) ? <div className={cn("relative flex items-center gap-2 px-1 text-[11px] text-slate-400", classNames.meta)}>{display.author ? <strong className="font-semibold text-slate-600">{author}</strong> : null}{display.timestamp ? <span>{formatTime(message.created_at)}</span> : null}{display.edited && message.edited_at ? <span>Edited</span> : null}{display.messageActions && message.actions?.length && onAction ? <><button type="button" title="Message actions" aria-expanded={actionsOpen} onClick={() => setActionsOpen((value) => !value)} className="rounded px-1 text-base leading-none hover:bg-slate-100">&#8230;</button>{actionsOpen ? <div className="absolute right-0 top-full z-20 mt-1 min-w-28 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-left shadow-lg">{message.actions.map((action) => <button key={action} type="button" onClick={() => { setActionsOpen(false); onAction(message, action); }} className={cn("block w-full px-3 py-2 text-xs font-medium capitalize text-slate-600 hover:bg-slate-50", action === "delete" && "text-rose-600")}>{action}</button>)}</div> : null}</> : null}</div> : null}
                {message.body?.trim() ? <div className={cn("rounded-[var(--inbox-bubble-radius,_1rem)] px-4 py-3 text-sm leading-6 shadow-sm", bubbleClass)}>{internal && display.internalLabel ? <p className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase opacity-70"><Lock size={10} />Internal note</p> : null}<p className="whitespace-pre-wrap">{message.body}</p></div> : null}
                {display.attachments ? <div className={cn("flex max-w-full flex-wrap gap-2", classNames.attachments)}>{(message.attachments || []).map((attachment) => renderAttachment
                    ? renderAttachment({ attachment, message, onPreview })
                    : <Attachment key={attachment.id} attachment={attachment} className={classNames.attachment} onPreview={onPreview} resolveAttachment={display.attachmentPreviews ? resolveAttachment : undefined} />)}</div> : null}
                {display.deliveryStatus && staff ? <p className={cn("flex items-center gap-1 px-1 text-[10px] text-slate-400", classNames.status)}><Check size={11} />{statusLabel(message.status)} by {author}</p> : null}
                {display.deliveryStatus && !staff && message.staff_seen_by?.length ? <p className={cn("flex items-center gap-1 px-1 text-[10px] text-slate-400", classNames.status)}><Check size={11} />Seen by {message.staff_seen_by.map((reader) => reader.name).join(", ")}</p> : null}
            </div>
        </article>
    );
}

export function Attachment({ attachment, className, onPreview, resolveAttachment }) {
    const rootRef = useRef(null);
    const [visible, setVisible] = useState(false);
    const { loading, objectUrl } = useResolvedAttachment(attachment, resolveAttachment, visible);
    const extension = String(attachment.name || "").split(".").pop()?.slice(0, 8).toUpperCase() || "FILE";
    const image = attachment.kind === "image" || String(attachment.mime_type || "").startsWith("image/");

    useEffect(() => {
        const element = rootRef.current;
        if (!element || typeof IntersectionObserver === "undefined") { setVisible(true); return undefined; }
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
        }, { rootMargin: "160px" });
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    const open = () => objectUrl && onPreview({ ...attachment, url: objectUrl, name: attachment.name });
    return <button ref={rootRef} type="button" onClick={open} title={attachment.name} className={cn("group flex w-20 shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-white p-2 shadow-sm hover:border-cPrimary300", className)}><span className="flex h-14 w-full items-center justify-center overflow-hidden rounded-md bg-slate-100">{loading ? <LoaderCircle size={18} className="animate-spin text-slate-400" /> : image && objectUrl ? <img src={objectUrl} alt="" className="h-full w-full object-cover transition group-hover:scale-105" /> : <span className="flex flex-col items-center text-slate-500"><FileText size={18} /><span className="mt-1 text-[9px] font-bold">{extension}</span></span>}</span><span className="mt-1.5 text-[10px] text-slate-400">{formatBytes(attachment.size)}</span></button>;
}

function useResolvedAttachment(attachment, resolver, enabled) {
    const [state, setState] = useState({ loading: false, objectUrl: "" });
    useEffect(() => {
        if (!enabled || !attachment?.url) return undefined;
        let active = true;
        let created = "";
        setState({ loading: true, objectUrl: "" });
        const resolve = resolver ? resolver(attachment) : Promise.resolve(attachment.url);
        Promise.resolve(resolve).then((value) => {
            if (!active) return;
            if (value instanceof Blob) created = URL.createObjectURL(value);
            else created = String(value || "");
            setState({ loading: false, objectUrl: created });
        }).catch(() => active && setState({ loading: false, objectUrl: "" }));
        return () => {
            active = false;
            if (created.startsWith("blob:")) URL.revokeObjectURL(created);
        };
    }, [attachment, enabled, resolver]);
    return state;
}

function groupByDay(messages) {
    const groups = [];
    const indexes = new Map();
    const today = formatDate(new Date());

    messages.forEach((message) => {
        const formattedDate = formatDate(message.created_at);
        const valid = formattedDate && formattedDate !== "-";
        const key = valid ? formattedDate : "unknown";
        const label = !valid ? "Earlier" : formattedDate === today ? "Today" : formattedDate;

        if (!indexes.has(key)) {
            indexes.set(key, groups.length);
            groups.push({ key, label, items: [] });
        }
        groups[indexes.get(key)].items.push(message);
    });

    return groups;
}
function formatBytes(value) { const bytes = Number(value || 0); if (!bytes) return "File"; if (bytes < 1024) return `${bytes} B`; if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`; return `${(bytes / 1048576).toFixed(1)} MB`; }
function statusLabel(value) { return value === "seen" ? "Seen" : value === "delivered" ? "Delivered" : "Replied"; }