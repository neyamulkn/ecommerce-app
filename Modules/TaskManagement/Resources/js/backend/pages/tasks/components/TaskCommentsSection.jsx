import { useEffect, useState } from "react";
import {
    ChevronDown,
    ChevronUp,
    Copy,
    Edit,
    MessageSquare,
    MoreVertical,
    Pin,
    PinOff,
    Trash2,
} from "lucide-react";

import CollapsibleContent from "@backend/components/content/CollapsibleContent";
import MessageComposer from "@backend/components/message/MessageComposer";
import { sanitizeHtml } from "@backend/components/text-editor/utils/html";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import { copyTextToClipboard } from "@backend/utils/clipboard";
import { toastNotify } from "@backend/utils/toast";
import { taskManagementService } from "../../../services/taskManagementService";
import {
    attachmentPayload,
    commentAuthorName,
    commentElementId,
    flattenTaskComments,
    formatCommentDate,
    normalizeAttachments,
    normalizeTaskComments,
    parentCommentForReply,
    taskCommentUrl,
    uniqueAttachments,
    uniqueIds,
} from "../../../utils/taskPageHelpers";
import CommentAvatar from "./CommentAvatar";
import { AttachmentList } from "./TaskAttachments";

export default function TaskCommentsSection({
    activityCount = 0,
    activityContent = null,
    canEdit,
    canComments = false,
    children,
    confirmModal,
    highlightCommentId,
    onCommentsChange,
    onPreviewAttachment,
    open,
    pinnedComposer = false,
    saving,
    setSaving,
    task,
    user,
}) {
    const [activeTab, setActiveTab] = useState("comments");
    const [commentText, setCommentText] = useState("");
    const [commentAttachments, setCommentAttachments] = useState([]);
    const [comments, setComments] = useState([]);
    const [commentsLoading, setCommentsLoading] = useState(false);
    const [editingCommentId, setEditingCommentId] = useState("");
    const [editingCommentText, setEditingCommentText] = useState("");
    const [editingCommentAttachments, setEditingCommentAttachments] = useState([]);
    const [replyingCommentId, setReplyingCommentId] = useState("");
    const [replyText, setReplyText] = useState("");
    const [replyAttachments, setReplyAttachments] = useState([]);
    const [expandedReplyCommentIds, setExpandedReplyCommentIds] = useState([]);
    const [commentUploadQueue, setCommentUploadQueue] = useState([]);
    const [editingUploadQueue, setEditingUploadQueue] = useState([]);
    const [replyUploadQueue, setReplyUploadQueue] = useState([]);
    const [uploadingCommentAttachments, setUploadingCommentAttachments] = useState(false);
    const [uploadingEditingAttachments, setUploadingEditingAttachments] = useState(false);
    const [uploadingReplyAttachments, setUploadingReplyAttachments] = useState(false);
    const [focusedCommentId, setFocusedCommentId] = useState("");
    const commentCount = flattenTaskComments(comments).length;

    useEffect(() => {
        if (!open) {
            setCommentText("");
            setCommentAttachments([]);
            setComments([]);
            setCommentsLoading(false);
            setEditingCommentId("");
            setEditingCommentText("");
            setEditingCommentAttachments([]);
            setReplyingCommentId("");
            setReplyText("");
            setReplyAttachments([]);
            setExpandedReplyCommentIds([]);
            setCommentUploadQueue([]);
            setEditingUploadQueue([]);
            setReplyUploadQueue([]);
            setUploadingCommentAttachments(false);
            setUploadingEditingAttachments(false);
            setUploadingReplyAttachments(false);
            setFocusedCommentId("");
            onCommentsChange([]);
        }
    }, [open, onCommentsChange]);

    useEffect(() => {
        if (!open || !task?.id) {
            setComments([]);
            onCommentsChange([]);
            return;
        }

        setCommentsLoading(true);
        taskManagementService
            .taskComments(task.id)
            .then((response) => {
                const nextComments = normalizeTaskComments(response.data?.data || []);
                setComments(nextComments);
                onCommentsChange(nextComments);
            })
            .catch((error) =>
                toastNotify.error(error.response?.data?.message || "Failed to load task comments")
            )
            .finally(() => setCommentsLoading(false));
    }, [open, task?.id, onCommentsChange]);

    useEffect(() => {
        if (!open || !highlightCommentId || commentsLoading || comments.length === 0) {
            return undefined;
        }

        const parentComment = parentCommentForReply(comments, highlightCommentId);

        if (parentComment && !expandedReplyCommentIds.includes(String(parentComment.id))) {
            setExpandedReplyCommentIds((current) =>
                uniqueIds([...current, String(parentComment.id)])
            );
            return undefined;
        }

        const target = document.getElementById(commentElementId(highlightCommentId));

        if (!target) {
            return undefined;
        }

        const timeoutId = window.setTimeout(() => {
            target.scrollIntoView({ behavior: "smooth", block: "center" });
            setFocusedCommentId(String(highlightCommentId));
        }, 120);

        const clearId = window.setTimeout(() => setFocusedCommentId(""), 3200);

        return () => {
            window.clearTimeout(timeoutId);
            window.clearTimeout(clearId);
        };
    }, [open, highlightCommentId, commentsLoading, comments, expandedReplyCommentIds]);

    const reloadComments = async () => {
        const response = await taskManagementService.taskComments(task.id);
        const nextComments = normalizeTaskComments(response.data?.data || []);
        setComments(nextComments);
        onCommentsChange(nextComments);
    };

    const addComment = async () => {
        const body = sanitizeHtml(commentText).trim();
        if ((!body && commentAttachments.length === 0) || uploadingCommentAttachments) return;

        setSaving(true);
        try {
            await taskManagementService.createTaskComment(task.id, {
                body,
                attachments: attachmentPayload(commentAttachments),
            });
            setCommentText("");
            setCommentAttachments([]);
            setCommentUploadQueue([]);
            await reloadComments();
            toastNotify.success("Comment posted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to post comment");
        } finally {
            setSaving(false);
        }
    };

    const addCommentAttachments = (selection) => {
        setCommentAttachments((current) =>
            uniqueAttachments([...current, ...normalizeAttachments(selection)])
        );
    };

    const addEditingAttachments = (selection) => {
        setEditingCommentAttachments((current) =>
            uniqueAttachments([...current, ...normalizeAttachments(selection)])
        );
    };

    const addReplyAttachments = (selection) => {
        setReplyAttachments((current) =>
            uniqueAttachments([...current, ...normalizeAttachments(selection)])
        );
    };

    const removeAttachment = (url) => {
        setCommentAttachments((current) => current.filter((item) => item.url !== url));
    };

    const removeEditingAttachment = (url) => {
        setEditingCommentAttachments((current) => current.filter((item) => item.url !== url));
    };

    const removeReplyAttachment = (url) => {
        setReplyAttachments((current) => current.filter((item) => item.url !== url));
    };

    const startEditComment = (comment) => {
        setReplyingCommentId("");
        setReplyText("");
        setReplyAttachments([]);
        setReplyUploadQueue([]);
        setEditingCommentId(comment.id);
        setEditingCommentText(comment.body || "");
        setEditingCommentAttachments(normalizeAttachments(comment.attachments));
    };

    const cancelEditComment = () => {
        setEditingCommentId("");
        setEditingCommentText("");
        setEditingCommentAttachments([]);
        setEditingUploadQueue([]);
    };

    const startReplyComment = (comment) => {
        setEditingCommentId("");
        setEditingCommentText("");
        setEditingCommentAttachments([]);
        setEditingUploadQueue([]);
        setReplyingCommentId(comment.id);
        setReplyText("");
        setReplyAttachments([]);
        setExpandedReplyCommentIds((current) => uniqueIds([...current, String(comment.id)]));
    };

    const cancelReplyComment = () => {
        setReplyingCommentId("");
        setReplyText("");
        setReplyAttachments([]);
        setReplyUploadQueue([]);
    };

    const updateComment = async (comment) => {
        const body = sanitizeHtml(editingCommentText).trim();
        if ((!body && editingCommentAttachments.length === 0) || uploadingEditingAttachments)
            return;

        setSaving(true);
        try {
            await taskManagementService.updateTaskComment(task.id, comment.id, {
                body,
                attachments: attachmentPayload(editingCommentAttachments),
            });
            cancelEditComment();
            await reloadComments();
            toastNotify.success("Comment updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update comment");
        } finally {
            setSaving(false);
        }
    };

    const addReply = async (comment) => {
        const body = sanitizeHtml(replyText).trim();
        if ((!body && replyAttachments.length === 0) || uploadingReplyAttachments) return;

        setSaving(true);
        try {
            await taskManagementService.createTaskComment(task.id, {
                parent_id: comment.id,
                body,
                attachments: attachmentPayload(replyAttachments),
            });
            cancelReplyComment();
            await reloadComments();
            setExpandedReplyCommentIds((current) => uniqueIds([...current, String(comment.id)]));
            toastNotify.success("Reply posted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to post reply");
        } finally {
            setSaving(false);
        }
    };

    const deleteComment = async (comment) => {
        const confirmed = await confirmModal.configAlertModal({
            title: comment.parent_id ? "Delete Reply" : "Delete Comment",
            message: comment.parent_id
                ? "This reply will be removed from the task."
                : "This comment and its replies will be removed from the task.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        if (editingCommentId === comment.id) {
            cancelEditComment();
        }

        if (replyingCommentId === comment.id) {
            cancelReplyComment();
        }

        setSaving(true);
        try {
            await taskManagementService.removeTaskComment(task.id, comment.id);
            await reloadComments();
            toastNotify.success("Comment deleted.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to delete comment");
        } finally {
            setSaving(false);
            confirmModal.handleAlertClose();
        }
    };

    const copyCommentLink = (comment) => {
        copyTextToClipboard({
            text: taskCommentUrl(task.id, comment.id),
            successMessage: "Comment link copied.",
            errorMessage: "Could not copy comment link.",
        });
    };

    const pinComment = async (comment, isPinned) => {
        setSaving(true);
        try {
            await taskManagementService.pinTaskComment(task.id, comment.id, isPinned);
            await reloadComments();
            toastNotify.success(isPinned ? "Comment pinned." : "Comment unpinned.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update pinned comment");
        } finally {
            setSaving(false);
        }
    };

    const toggleReplyCollapse = (commentId) => {
        setExpandedReplyCommentIds((current) => {
            const value = String(commentId);

            return current.includes(value)
                ? current.filter((id) => id !== value)
                : [...current, value];
        });
    };

    const renderComposer = (compact = false) => {
        if (!canComments) {
            return null;
        }

        const attachments = taskCommentAttachmentsConfig({
            files: commentAttachments,
            uploadQueue: commentUploadQueue,
            onAdd: addCommentAttachments,
            onRemove: removeAttachment,
            onUploadingChange: setUploadingCommentAttachments,
            onQueueChange: setCommentUploadQueue,
            sources: ["upload", "library"],
            folderName: "Task Managements/Comments",
        });

        return (
            <MessageComposer
                value={commentText}
                onChange={setCommentText}
                onSubmit={addComment}
                onClear={() => {
                    setCommentText("");
                    setCommentAttachments([]);
                }}
                attachments={attachments}
                options={{
                    hint: "Share updates, notes, or files",
                    minHeight: compact ? 44 : 58,
                    placeholder: "Add a thoughtful update...",
                    saving: saving || uploadingCommentAttachments,
                    submitLabel: "Comment",
                }}
            />
        );
    };

    const renderCommentsList = () => (
        <div className="space-y-3">
            {commentsLoading ? (
                <p className="rounded border border-dashed border-slate-200 px-3 py-4 text-sm text-slate-400">
                    Loading comments...
                </p>
            ) : null}
            {!commentsLoading ? comments.map((comment) => renderComment(comment)) : null}
            {comments.length === 0 && !commentsLoading ? (
                <p className="rounded border border-dashed border-slate-200 px-3 py-4 text-sm text-slate-400">
                    No comments yet.
                </p>
            ) : null}
        </div>
    );

    const renderComment = (comment, isReply = false) => {
        const isFocused = String(focusedCommentId) === String(comment.id);
        const baseClass = isReply
            ? "bg-slate-50"
            : comment.is_pinned
              ? "bg-amber-50/60"
              : "bg-white";
        const borderClass = isFocused
            ? "border-sky-300 ring-2 ring-sky-100"
            : comment.is_pinned
              ? "border-amber-200"
              : "border-slate-100";
        const replies = comment.replies || [];
        const replyCount = replies.length;
        const repliesExpanded = expandedReplyCommentIds.includes(String(comment.id));
        const visibleReplies = !isReply && repliesExpanded ? replies : [];

        return (
            <div
                key={comment.id}
                id={commentElementId(comment.id)}
                className={`flex gap-3 rounded border p-3 transition ${baseClass} ${borderClass}`}
            >
                <CommentAvatar author={comment.author} />
                <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="text-sm font-semibold text-slate-700">
                                {commentAuthorName(comment.author, user)}
                            </span>
                            <span className="text-xs text-slate-400">
                                {formatCommentDate(comment.created_at)}
                                {comment.updated_at && comment.updated_at !== comment.created_at
                                    ? " - edited"
                                    : ""}
                            </span>
                            {comment.is_pinned ? (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
                                    <Pin size={11} /> Pinned
                                </span>
                            ) : null}
                        </div>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    type="button"
                                    title="Comment actions"
                                    className="-mr-1 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                                    disabled={saving}
                                >
                                    <MoreVertical size={16} />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-36">
                                <DropdownMenuItem onSelect={() => copyCommentLink(comment)}>
                                    <Copy size={14} /> Copy Link
                                </DropdownMenuItem>
                                {canComments ? (
                                    <>
                                        {!isReply ? (
                                            <DropdownMenuItem
                                                onSelect={() =>
                                                    pinComment(comment, !comment.is_pinned)
                                                }
                                            >
                                                {comment.is_pinned ? (
                                                    <PinOff size={14} />
                                                ) : (
                                                    <Pin size={14} />
                                                )}
                                                {comment.is_pinned
                                                    ? "Unpin comment"
                                                    : "Pin comment"}
                                            </DropdownMenuItem>
                                        ) : null}
                                        <DropdownMenuItem
                                            onSelect={() => startEditComment(comment)}
                                        >
                                            <Edit size={14} /> Edit
                                        </DropdownMenuItem>
                                        {!isReply ? (
                                            <DropdownMenuItem
                                                onSelect={() => startReplyComment(comment)}
                                            >
                                                <MessageSquare size={14} /> Reply
                                            </DropdownMenuItem>
                                        ) : null}
                                        <DropdownMenuItem
                                            onSelect={() => deleteComment(comment)}
                                            className="text-red-600 focus:text-red-600"
                                        >
                                            <Trash2 size={14} /> Delete
                                        </DropdownMenuItem>
                                    </>
                                ) : null}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                    {editingCommentId === comment.id ? (
                        <MessageComposer
                            value={editingCommentText}
                            onChange={setEditingCommentText}
                            onSubmit={() => updateComment(comment)}
                            onClear={cancelEditComment}
                            attachments={taskCommentAttachmentsConfig({
                                files: editingCommentAttachments,
                                uploadQueue: editingUploadQueue,
                                onAdd: addEditingAttachments,
                                onRemove: removeEditingAttachment,
                                onUploadingChange: setUploadingEditingAttachments,
                                onQueueChange: setEditingUploadQueue,
                            })}
                            options={{
                                clearAlwaysVisible: true,
                                clearLabel: "Cancel",
                                hint: "Update notes or files",
                                minHeight: 48,
                                placeholder: "Update your comment...",
                                saving: saving || uploadingEditingAttachments,
                                submitLabel: "Update",
                            }}
                        />
                    ) : (
                        <>
                            {comment.body ? (
                                <CollapsibleContent
                                    html={comment.body}
                                    className="max-w-none text-sm text-gray-700"
                                    maxHeight={60}
                                />
                            ) : null}
                            <AttachmentList
                                attachments={comment.attachments || []}
                                onPreview={onPreviewAttachment}
                            />
                            {!isReply && (canComments || replyCount > 0) ? (
                                <div className="mt-2 flex flex-wrap items-center gap-3">
                                    {canComments ? (
                                        <button
                                            type="button"
                                            title="Reply to comment"
                                            className="text-xs font-medium text-sky-700 hover:text-sky-900 disabled:cursor-not-allowed disabled:opacity-60"
                                            disabled={saving}
                                            onClick={() => startReplyComment(comment)}
                                        >
                                            Reply
                                        </button>
                                    ) : null}
                                    {replyCount > 0 ? (
                                        <button
                                            type="button"
                                            title={
                                                repliesExpanded ? "Hide replies" : "Show replies"
                                            }
                                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 transition hover:text-sky-700"
                                            onClick={() => toggleReplyCollapse(comment.id)}
                                        >
                                            {repliesExpanded
                                                ? "Hide replies"
                                                : `Show ${replyCount === 1 ? "reply" : "replies"}`}{" "}
                                            ({replyCount})
                                            {repliesExpanded ? (
                                                <ChevronUp size={14} />
                                            ) : (
                                                <ChevronDown size={14} />
                                            )}
                                        </button>
                                    ) : null}
                                </div>
                            ) : null}
                        </>
                    )}
                    {replyingCommentId === comment.id ? (
                        <MessageComposer
                            value={replyText}
                            onChange={setReplyText}
                            onSubmit={() => addReply(comment)}
                            onClear={cancelReplyComment}
                            attachments={taskCommentAttachmentsConfig({
                                files: replyAttachments,
                                uploadQueue: replyUploadQueue,
                                onAdd: addReplyAttachments,
                                onRemove: removeReplyAttachment,
                                onUploadingChange: setUploadingReplyAttachments,
                                onQueueChange: setReplyUploadQueue,
                            })}
                            options={{
                                className: "mt-3",
                                clearAlwaysVisible: true,
                                clearLabel: "Cancel",
                                hint: "Reply with context or files",
                                minHeight: 48,
                                placeholder: "Write a reply...",
                                saving: saving || uploadingReplyAttachments,
                                submitLabel: "Reply",
                            }}
                        />
                    ) : null}
                    {!isReply && replyCount > 0 ? (
                        <div className="mt-3 space-y-2 border-l border-slate-200 pl-4">
                            {visibleReplies.map((reply) => renderComment(reply, true))}
                        </div>
                    ) : null}
                </div>
            </div>
        );
    };

    if (pinnedComposer) {
        return (
            <div className="flex min-h-0 flex-1 flex-col bg-white">
                <div className="min-h-0 flex-1 overflow-y-auto">
                    {children}
                    <section className="border-t bg-white px-5 py-4">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
                            <div className="flex items-center gap-5">
                                <button
                                    type="button"
                                    className={`border-b-2 px-0 pb-2 text-sm font-semibold transition ${activeTab === "comments" ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                                    onClick={() => setActiveTab("comments")}
                                >
                                    Comments ({commentCount})
                                </button>
                                <button
                                    type="button"
                                    className={`border-b-2 px-0 pb-2 text-sm font-semibold transition ${activeTab === "activity" ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"}`}
                                    onClick={() => setActiveTab("activity")}
                                >
                                    All activity ({activityCount})
                                </button>
                            </div>
                        </div>
                        {activeTab === "comments" ? renderCommentsList() : activityContent}
                    </section>
                </div>
                {canComments ? (
                    <div className="shrink-0 border-t bg-white px-5 py-3 shadow-[0_-12px_28px_rgba(15,23,42,0.08)]">
                        <div className="flex gap-3">
                            <CommentAvatar author={user} />
                            <div className="min-w-0 flex-1">{renderComposer(true)}</div>
                        </div>
                    </div>
                ) : null}
            </div>
        );
    }

    return (
        <section className="border-t pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <MessageSquare size={16} />
                    Comments
                    <span className="font-normal text-slate-500">({commentCount})</span>
                </h3>
            </div>
            <div className="space-y-3">
                {renderComposer()}
                {renderCommentsList()}
            </div>
        </section>
    );
}

function taskCommentAttachmentsConfig(config) {
    return {
        folderName: "Task Management/Tasks",
        sources: ["upload", "library"],
        ...config,
    };
}
