import { ChevronDown, ChevronUp, MessageCircle, Send, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "react-toastify";

import { publicBlogService, unwrapBlogResponse } from "@frontend/services/blogService";
import { formatDate, formatDateTime } from "@frontend/utils/frontendDateTimeFormat";

const emptyIdentity = { name: "", email: "", website: "" };
const initials = (name) => String(name || "Reader").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
const totalComments = (items) => items.reduce((total, item) => total + 1 + totalComments(item.replies || []), 0);

function storedUser() {
    try {
        return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
        return null;
    }
}

function relativeDate(value) {
    const date = new Date(value);
    const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
    return formatDate(date);
}

function CommentAvatar({ name, small = false }) {
    return <span className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#D9EEFF] to-[#EDF7FF] font-extrabold text-[#075AB5] ring-1 ring-[#CFE6FA] ${small ? "h-8 w-8 text-[10px]" : "h-10 w-10 text-xs"}`}>{initials(name)}</span>;
}

function Composer({ autoFocus = false, disabled, onCancel, onChange, onSubmit, placeholder, submitLabel, userName, value }) {
    return (
        <form onSubmit={onSubmit} className="flex min-w-0 items-start gap-3">
            <CommentAvatar name={userName} small={Boolean(onCancel)} />
            <div className="min-w-0 flex-1">
                <div className="flex min-h-12 items-end gap-2 rounded-2xl bg-[#F0F5FA] px-4 py-2 ring-1 ring-transparent transition focus-within:bg-white focus-within:ring-[#9BCFFF]">
                    <textarea autoFocus={autoFocus} required minLength={2} maxLength={5000} rows={1} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="max-h-40 min-h-8 flex-1 resize-y bg-transparent py-1 text-sm leading-6 text-[#263D62] outline-none placeholder:text-[#8A98AC]" />
                    <button type="submit" title={submitLabel} disabled={disabled || !value.trim()} className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#007BFF] text-white transition hover:bg-[#0067D6] disabled:cursor-not-allowed disabled:bg-[#B7C8D9]"><Send size={14} /></button>
                </div>
                {onCancel ? <button type="button" onClick={onCancel} className="ml-2 mt-1 text-xs font-semibold text-[#6B7890] hover:text-[#D34848]">Cancel reply</button> : null}
            </div>
        </form>
    );
}

export default function BlogComments({ allowComments, comments, onCommentsChange, settings, slug }) {
    const user = useMemo(storedUser, []);
    const [identity, setIdentity] = useState(emptyIdentity);
    const [commentText, setCommentText] = useState("");
    const [replyingTo, setReplyingTo] = useState(null);
    const [replyText, setReplyText] = useState("");
    const [expanded, setExpanded] = useState([]);
    const [saving, setSaving] = useState(false);
    const commentsEnabled = Boolean(settings?.comments_enabled) && allowComments;
    const guestAllowed = Boolean(settings?.allow_guest_comments);
    const canComment = commentsEnabled && (user || guestAllowed);
    const commentCount = totalComments(comments);
    const displayName = user?.name || user?.email || identity.name || "Guest";

    const reload = async () => {
        const result = unwrapBlogResponse(await publicBlogService.comments(slug));
        onCommentsChange(result.items || []);
    };

    const publish = async ({ content, parentId = null }) => {
        if (!content.trim() || (!user && (!identity.name.trim() || !identity.email.trim()))) {
            toast.error(!user ? "Enter your name and email before commenting." : "Write a comment first.");
            return;
        }

        setSaving(true);
        try {
            const response = await publicBlogService.comment(slug, {
                ...identity,
                content,
                parent_id: parentId,
            });
            if (parentId) {
                setExpanded((current) => [...new Set([...current, String(parentId)])]);
                setReplyText("");
                setReplyingTo(null);
            } else {
                setCommentText("");
            }
            await reload();
            toast.success(response.data?.message || "Comment submitted.");
        } catch (error) {
            const errors = error.response?.data?.errors;
            const firstError = errors ? Object.values(errors).flat()[0] : null;
            toast.error(firstError || error.response?.data?.message || "Unable to submit your comment.");
        } finally {
            setSaving(false);
        }
    };

    const startReply = (comment) => {
        setReplyingTo(comment);
        setReplyText("");
        setExpanded((current) => [...new Set([...current, String(comment.id)])]);
    };

    const toggleReplies = (id) => setExpanded((current) => current.includes(String(id)) ? current.filter((item) => item !== String(id)) : [...current, String(id)]);

    const renderComment = (comment, isReply = false) => {
        const replies = comment.replies || [];
        const isExpanded = expanded.includes(String(comment.id));
        const replyActive = !isReply && String(replyingTo?.id) === String(comment.id);

        return (
            <div key={comment.id} className={isReply ? "relative" : ""}>
                <div className="flex items-start gap-2.5">
                    <CommentAvatar name={comment.name} small={isReply} />
                    <div className="min-w-0 flex-1">
                        <div className="w-fit max-w-full rounded-2xl bg-[#F0F5FA] px-4 py-2.5">
                            <p className="text-[13px] font-extrabold text-[#17345E]">{comment.name}</p>
                            <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-6 text-[#354966]">{comment.content}</p>
                        </div>
                        <div className="ml-3 mt-1 flex flex-wrap items-center gap-3 text-xs text-[#71809A]">
                            <time title={formatDateTime(comment.created_at)}>{relativeDate(comment.created_at)}</time>
                            {!isReply && canComment ? <button type="button" disabled={saving} onClick={() => startReply(comment)} className="font-bold text-[#4E6685] hover:text-[#007BFF]">Reply</button> : null}
                            {!isReply && replies.length ? <button type="button" onClick={() => toggleReplies(comment.id)} className="inline-flex items-center gap-1 font-bold text-[#4E6685] hover:text-[#007BFF]">{isExpanded ? "Hide replies" : `${replies.length} ${replies.length === 1 ? "reply" : "replies"}`}{isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</button> : null}
                        </div>

                        {replyActive ? <div className="mt-3"><Composer autoFocus disabled={saving} onCancel={() => { setReplyingTo(null); setReplyText(""); }} onChange={setReplyText} onSubmit={(event) => { event.preventDefault(); publish({ content: replyText, parentId: comment.id }); }} placeholder={`Reply to ${comment.name}…`} submitLabel="Post reply" userName={displayName} value={replyText} /></div> : null}

                        {!isReply && isExpanded && replies.length ? <div className="relative mt-3 space-y-3 pl-4 before:absolute before:bottom-4 before:left-0 before:top-0 before:w-px before:bg-[#D6E3EF]">{replies.map((reply) => renderComment(reply, true))}</div> : null}
                    </div>
                </div>
            </div>
        );
    };

    return (
        <section id="comments" className="scroll-mt-28 border-t border-[#0A1E45]/8 pt-10">
            <div className="mb-6 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF4FF] text-[#007BFF]"><MessageCircle size={20} /></span><div><h2 className="text-2xl font-extrabold text-[#0A1E45]">Comments</h2><p className="text-sm text-[#6B7890]">{commentCount} {commentCount === 1 ? "comment" : "comments"}</p></div></div>
                {replyingTo ? <button type="button" title="Cancel reply" onClick={() => { setReplyingTo(null); setReplyText(""); }} className="flex h-9 w-9 items-center justify-center rounded-full text-[#71809A] hover:bg-[#F0F5FA]"><X size={16} /></button> : null}
            </div>

            {canComment ? <div className="mb-8 rounded-3xl border border-[#0A1E45]/8 bg-white p-4 shadow-[0_12px_35px_-30px_rgba(6,27,79,.35)] sm:p-5">
                {!user ? <div className="mb-4 grid gap-3 border-b border-[#0A1E45]/7 pb-4 sm:grid-cols-2"><label className="text-xs font-bold text-[#526985]">Your name<input required maxLength={100} value={identity.name} onChange={(event) => setIdentity({ ...identity, name: event.target.value })} className="mt-1.5 h-10 w-full rounded-xl border border-[#0A1E45]/10 bg-[#F8FBFE] px-3 text-sm outline-none focus:border-[#79BFFF]" /></label><label className="text-xs font-bold text-[#526985]">Email <span className="font-normal text-[#8A98AC]">(private)</span><input required type="email" maxLength={255} value={identity.email} onChange={(event) => setIdentity({ ...identity, email: event.target.value })} className="mt-1.5 h-10 w-full rounded-xl border border-[#0A1E45]/10 bg-[#F8FBFE] px-3 text-sm outline-none focus:border-[#79BFFF]" /></label><input tabIndex={-1} autoComplete="off" aria-hidden="true" value={identity.website} onChange={(event) => setIdentity({ ...identity, website: event.target.value })} className="hidden" /></div> : null}
                <Composer disabled={saving} onChange={setCommentText} onSubmit={(event) => { event.preventDefault(); publish({ content: commentText }); }} placeholder="Write a comment…" submitLabel="Post comment" userName={displayName} value={commentText} />
                <p className="ml-[52px] mt-2 text-[11px] text-[#8A98AC]">Comments may be reviewed before appearing publicly.</p>
            </div> : <div className="mb-8 rounded-2xl bg-[#F0F5FA] p-5 text-sm text-[#5C6B86]">{commentsEnabled ? "Please sign in to join the discussion." : "Comments are closed for this article."}</div>}

            <div className="space-y-5">{comments.map((comment) => renderComment(comment))}{commentCount === 0 ? <div className="rounded-2xl border border-dashed border-[#0A1E45]/15 bg-[#FAFCFE] p-8 text-center"><MessageCircle size={24} className="mx-auto text-[#A1B1C4]" /><p className="mt-3 text-sm font-semibold text-[#71809A]">No comments yet. Be the first to join the conversation.</p></div> : null}</div>
        </section>
    );
}
