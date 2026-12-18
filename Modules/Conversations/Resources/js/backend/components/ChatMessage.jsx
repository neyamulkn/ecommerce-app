import { AlertCircle, Check, CheckCheck, Clock, CornerUpLeft } from "lucide-react";

import { Attachment } from "@backend/components/inbox/InboxConversationThread";
import { formatTime } from "@backend/components/inbox/inboxFormatters";
import { cn } from "@backend/lib/utils";

function DeliveryTick({ status }) {
    if (status === "pending") return <Clock size={11} aria-label="Sending" />;
    if (status === "failed") return <AlertCircle size={12} aria-label="Not sent" />;
    if (status === "seen") return <CheckCheck size={13} aria-label="Seen" style={{ color: "#7dd3fc" }} />;
    if (status === "delivered") return <CheckCheck size={13} aria-label="Delivered" />;

    return <Check size={13} aria-label="Sent" />;
}

/**
 * A compact chat bubble: the time and delivery ticks sit inside the bubble,
 * and a sender is only named when another staff member wrote the reply.
 * Messages in a run (same side, a few minutes apart) sit close together.
 */
export default function ChatMessage({ message, onAction, onPreview, startsRun }) {
    const outgoing = message.direction === "outbound";
    const failed = outgoing && message.status === "failed";
    const body = message.body?.trim();
    const attachments = message.attachments || [];
    const canReply = onAction && message.actions?.includes("reply");

    return (
        <article className={cn("group flex items-center gap-1.5", outgoing && "flex-row-reverse", startsRun ? "pt-3" : "pt-0.5")}>
            <div className={cn("flex min-w-0 max-w-[78%] flex-col", outgoing ? "items-end" : "items-start")}>
                {attachments.length > 0 && <div className={cn("mb-1 flex flex-wrap gap-1.5", outgoing && "justify-end")}>
                    {attachments.map((attachment) => <Attachment key={attachment.id} attachment={attachment} onPreview={onPreview} />)}
                </div>}
                {(body || attachments.length === 0) && <div className={cn(
                    "rounded-2xl px-3 py-1.5 text-sm leading-5 shadow-sm",
                    outgoing
                        ? "bg-[var(--inbox-outgoing-bg,_#2563eb)] text-[var(--inbox-outgoing-text,_#ffffff)]"
                        : "border border-slate-200 bg-[var(--inbox-incoming-bg,_#ffffff)] text-[var(--inbox-incoming-text,_#1e293b)]",
                    startsRun && (outgoing ? "rounded-tr" : "rounded-tl"),
                )}>
                    {outgoing && !message.is_own && startsRun && <p className="text-[11px] font-semibold opacity-80">{message.sender_name}</p>}
                    <p className="whitespace-pre-wrap break-words">
                        {body || <span className="italic opacity-70">{message.type || "Message"}</span>}
                        <span className="ml-2 mt-1.5 inline-flex items-center gap-1 text-[10px] leading-none opacity-70" style={{ float: "right" }}>
                            {formatTime(message.created_at)}
                            {outgoing && <DeliveryTick status={message.status} />}
                        </span>
                    </p>
                </div>}
                {failed && <button
                    type="button"
                    title={message.error_message || "The message could not be sent."}
                    onClick={() => onAction?.(message, "retry")}
                    className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline"
                >
                    <AlertCircle size={12} />Not sent · Retry
                </button>}
            </div>
            {canReply && <button
                type="button"
                title="Reply"
                aria-label="Reply to this message"
                onClick={() => onAction(message, "reply")}
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-slate-400 opacity-0 transition hover:bg-slate-200 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-slate-700"
            >
                <CornerUpLeft size={14} />
            </button>}
        </article>
    );
}
