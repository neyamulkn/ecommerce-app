import { formatDate, formatTime, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { display, formatDateTime, toDatetimeLocal, toOptions } from "./taskFormatters";
import { buildTaskOptions, initialTaskFormData, normalizeTaskPayload } from "./taskFormHelpers";

export const ENTITY = "tasks";
export const COMPLETED_STATUS = "completed";
export const DEFAULT_STATUS = "todo";
export const TASKS_URL = "/admin/task-management/tasks";

export function pageOptions(meta) {
    return {
        ...buildTaskOptions(meta),
        task_tags: normalizeTaskTags(meta.task_tags).map((tag) => ({
            ...tag,
            value: tag.id,
            label: tag.name,
        })),
    };
}

export function defaultFilters() {
    return { search: "", status: "", priority: "", assigned_to: "", tag_id: "", date: "", work_queue: "", per_page: 15 };
}

export function initialRelatedData(fields, row = {}) {
    const values = initialTaskFormData(fields, row);
    const fieldNames = new Set(fields.map((field) => field.name));

    if (fieldNames.has("collaborators")) {
        values.collaborators = uniqueIds([row.assigned_to, ...taskCollaboratorIds(row)]);
    }

    if (fieldNames.has("tag_ids")) {
        values.tag_ids = uniqueIds(row.tag_ids || normalizeTaskTags(row.tags).map((tag) => tag.id));
    }

    if (fieldNames.has("related_entity")) {
        values.related_entity = row.related_entity || row.related_record?.meta?.type || "";
        values.related_id = row.related_id || "";
    }

    return values;
}

export function normalizeRelatedPayload(entity, inputValues, row = {}) {
    const values = { ...inputValues };
    if (Object.prototype.hasOwnProperty.call(values, "collaborators")) {
        const assignees = uniqueIds(values.collaborators || []);
        const ownerId = assignees[0] || "";

        values.assigned_to = ownerId;
        values.assignee_ids = assignees;
        delete values.collaborators;
    }

    values.metadata = {
        ...(isPlainObject(row?.metadata) ? row.metadata : {}),
        ...(isPlainObject(values.metadata) ? values.metadata : {}),
    };
    delete values.metadata.collaborators;
    delete values.metadata.watchers;
    delete values.metadata.checklist;

    if (entity === ENTITY && Object.prototype.hasOwnProperty.call(values, "status")) {
        const nextStatus = String(values.status || "").toLowerCase();

        if (nextStatus === COMPLETED_STATUS && !row?.completed_at) {
            values.completed_at = new Date().toISOString();
        } else if (nextStatus !== COMPLETED_STATUS && row?.completed_at) {
            values.completed_at = null;
        }
    }

    return normalizeTaskPayload(entity, values);
}

export function taskMetadata(task = {}) {
    const raw = isPlainObject(task.metadata) ? task.metadata : {};
    const assigneeRows = normalizeList(task.assignees);
    const collaboratorSource = assigneeRows.filter((item) => item.role === "collaborator").map((item) => item.user_id);
    const watcherSource = normalizeList(task.watchers).map((item) => item.user_id || item.user?.id);

    return {
        raw,
        checklist: normalizeList(task.checklists).map((item) => ({
            id: item.id || uniqueId("check"),
            title: item.title || item.label || "",
            completed: Boolean(item.completed ?? item.is_completed),
            created_at: item.created_at,
        })).filter((item) => item.title),
        comments: [],
        reminders: normalizeList(task.reminders).map((item) => ({
            id: item.id || uniqueId("reminder"),
            remind_at: item.remind_at || item.at || "",
            notify_to: item.notify_to || item.user_id || item.staff_id || item.assigned_to || "",
            user_id: item.user_id || item.notify_to || "",
            status: item.status || "pending",
            sent_at: item.sent_at || "",
            channel: item.channel || "database",
            description: item.description || item.note || item.body || "",
            created_at: item.created_at,
        })).filter((item) => item.remind_at),
        attachments: normalizeAttachments(task.attachments || raw.attachments),
        collaborators: uniqueIds(normalizeList(collaboratorSource).map((value) => isPlainObject(value) ? value.id : value)),
        watchers: uniqueIds(normalizeList(watcherSource).map((value) => isPlainObject(value) ? value.id : value)),
        watcherRows: normalizeList(task.watchers),
        activity: normalizeList(task.activity_logs).map((item) => ({
            id: item.id || uniqueId("activity"),
            event: item.event || "",
            label: item.label || item.event || "Task updated",
            at: item.created_at || item.at,
            user_id: item.user_id || "",
            user: item.user ? normalizeCommentAuthor(item.user) : null,
            properties: item.properties || item.context || {},
        })).filter((item) => item.at),
    };
}

export function normalizeTaskTags(value) {
    return normalizeList(value)
        .map((tag) => {
            if (typeof tag === "string") {
                return {
                    id: "",
                    name: tag,
                    slug: tag.toLowerCase().replace(/\s+/g, "-"),
                    color: "#64748b",
                };
            }

            return {
                id: tag?.id || tag?.value || "",
                name: tag?.name || tag?.label || "",
                slug: tag?.slug || "",
                color: tag?.color || "#64748b",
            };
        })
        .filter((tag) => tag.name);
}

export function activityItems(task, data) {
    return [
        ...data.activity,
        ...flattenTaskComments(data.comments).map((comment) => ({ id: `comment-${comment.id}`, event: "comment_added", label: "Comment posted", at: comment.created_at, user: comment.author })),
    ]
        .filter((item) => item?.at)
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

export function normalizeList(value) {
    return Array.isArray(value) ? value : [];
}

export function timestampValue(value) {
    const timestamp = new Date(value).getTime();

    return Number.isNaN(timestamp) ? 0 : timestamp;
}

export function checklistStatus(progress = 0) {
    if (progress >= 100) {
        return {
            label: "Completed",
            badgeClassName: "bg-emerald-50 text-emerald-700",
            barClassName: "bg-emerald-500",
        };
    }

    if (progress > 0) {
        return {
            label: "In progress",
            badgeClassName: "bg-sky-50 text-sky-700",
            barClassName: "bg-sky-500",
        };
    }

    return {
        label: "Not started",
        badgeClassName: "bg-slate-100 text-slate-600",
        barClassName: "bg-slate-400",
    };
}

export function sortReminders(reminders = []) {
    const now = Date.now();

    return [...reminders].sort((a, b) => {
        const aTime = timestampValue(a.remind_at);
        const bTime = timestampValue(b.remind_at);
        const aUpcoming = aTime >= now;
        const bUpcoming = bTime >= now;

        if (aUpcoming !== bUpcoming) {
            return aUpcoming ? -1 : 1;
        }

        return aUpcoming ? aTime - bTime : bTime - aTime;
    });
}

export function reminderStatus(reminder = {}) {
    const remindAt = timestampValue(reminder.remind_at);
    const now = Date.now();

    if (!remindAt) {
        return {
            label: "Scheduled",
            className: "bg-slate-100 text-slate-600",
            cardClassName: "border-slate-100 bg-white",
        };
    }

    if (remindAt < now) {
        return {
            label: "Overdue",
            className: "bg-red-50 text-red-600",
            cardClassName: "border-red-100 bg-red-50/40",
        };
    }

    if (remindAt - now <= 24 * 60 * 60 * 1000) {
        return {
            label: "Due soon",
            className: "bg-amber-50 text-amber-700",
            cardClassName: "border-amber-100 bg-amber-50/40",
        };
    }

    return {
        label: "Upcoming",
        className: "bg-emerald-50 text-emerald-700",
        cardClassName: "border-emerald-100 bg-white",
    };
}

export function normalizeAttachments(value) {
    const items = Array.isArray(value) ? value : (value ? [value] : []);

    return items
        .map((item) => {
            if (typeof item === "string") {
                return { url: item, name: fileNameFromUrl(item) };
            }

            const url = item?.url || item?.path || item?.src || "";

            return {
                id: item?.id || item?.media_id || "",
                media_id: item?.media_id || item?.id || "",
                url,
                thumb_url: item?.thumb_url || item?.thumbnail_url || item?.thumbnail || "",
                name: item?.name || item?.original_name || fileNameFromUrl(url),
                type: item?.type || item?.mime_type || item?.file_type || "",
                size: item?.size || "",
                size_bytes: item?.size_bytes || "",
                uploaded_by: item?.uploaded_by || "",
                uploaded_staff: item?.uploaded_staff || item?.uploaded_user || item?.user || null,
                created_at: item?.created_at || "",
            };
        })
        .filter((item) => item.url);
}

export function normalizeTaskComments(value, newestFirst = true) {
    return normalizeList(value)
        .map((comment) => ({
            id: comment.id || uniqueId("comment"),
            parent_id: comment.parent_id || "",
            body: comment.body || "",
            is_pinned: Boolean(comment.is_pinned),
            attachments: normalizeAttachments(comment.attachments),
            author: normalizeCommentAuthor(comment.author || comment.user || comment.staff),
            replies: normalizeTaskComments(comment.replies, false),
            created_at: comment.created_at,
            updated_at: comment.updated_at,
        }))
        .filter((comment) => comment.body || comment.attachments.length > 0 || comment.replies.length > 0)
        .sort((a, b) => {
            if (newestFirst && a.is_pinned !== b.is_pinned) {
                return a.is_pinned ? -1 : 1;
            }

            return newestFirst ? timestampValue(b.created_at) - timestampValue(a.created_at) : timestampValue(a.created_at) - timestampValue(b.created_at);
        });
}

export function flattenTaskComments(comments = []) {
    return normalizeList(comments).flatMap((comment) => [
        comment,
        ...flattenTaskComments(comment.replies || []),
    ]);
}

export function parentCommentForReply(comments = [], replyId) {
    const targetId = String(replyId);

    for (const comment of comments) {
        if ((comment.replies || []).some((reply) => String(reply.id) === targetId)) {
            return comment;
        }
    }

    return null;
}

export function commentElementId(commentId) {
    return `task-management-task-comment-${commentId}`;
}

export function taskCommentUrl(taskId, commentId) {
    const url = new URL(TASKS_URL, window.location.origin);
    url.searchParams.set("task", taskId);
    url.searchParams.set("comment", commentId);

    return url.toString();
}

export function attachmentPayload(attachments = []) {
    return normalizeAttachments(attachments)
        .map((attachment) => ({ media_id: attachment.media_id || attachment.id }))
        .filter((attachment) => attachment.media_id);
}

export function uniqueAttachments(attachments = []) {
    const seen = new Set();

    return attachments.filter((attachment) => {
        if (!attachment.url || seen.has(attachment.url)) {
            return false;
        }

        seen.add(attachment.url);
        return true;
    });
}

export function commentAuthorName(author = {}, user = {}) {
    const currentUser = normalizeCommentAuthor(resolveUserPayload(user));

    return normalizeCommentAuthor(author, currentUser).name || "Staff";
}

export function normalizeCommentAuthor(value = {}, fallback = { name: "Staff" }) {
    const data = resolveUserPayload(value);
    const fallbackData = resolveUserPayload(fallback);
    const firstLastName = [data.first_name, data.last_name].filter(Boolean).join(" ");
    const fallbackFirstLastName = [fallbackData.first_name, fallbackData.last_name].filter(Boolean).join(" ");
    const name = data.name
        || data.full_name
        || firstLastName
        || data.username
        || data.email
        || fallbackData.name
        || fallbackData.full_name
        || fallbackFirstLastName
        || fallbackData.username
        || fallbackData.email
        || "Staff";

    return {
        id: data.id || fallbackData.id || "",
        name,
        email: data.email || fallbackData.email || "",
        avatar: data.avatar
            || data.photo_url
            || data.profile_photo_url
            || data.image
            || data.photo
            || fallbackData.avatar
            || fallbackData.photo_url
            || fallbackData.profile_photo_url
            || fallbackData.image
            || fallbackData.photo
            || "",
    };
}

export function resolveUserPayload(value = {}) {
    if (!isPlainObject(value)) {
        return {};
    }

    if (isPlainObject(value.data)) {
        return value.data;
    }

    if (isPlainObject(value.user)) {
        return value.user;
    }

    if (isPlainObject(value.staff)) {
        return value.staff;
    }

    return value;
}

export function avatarInitials(name = "") {
    const words = String(name).trim().split(/\s+/).filter(Boolean);
    const initials = words.slice(0, 2).map((word) => word.charAt(0)).join("");

    return initials || "S";
}

export function formatCommentDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    const now = new Date();
    const dateKey = getAdminDateInputValue(date);
    const todayKey = getAdminDateInputValue(now);
    const time = formatTime(date);

    if (dateKey === todayKey) {
        return `Today at ${time}`;
    }

    const yesterday = new Date(`${todayKey}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);

    if (dateKey === yesterday.toISOString().slice(0, 10)) {
        return `Yesterday at ${time}`;
    }

    return `${formatDate(date)} at ${time}`;
}

export function isImageAttachment(attachment = {}) {
    const type = String(attachment.type || "").toLowerCase();
    const name = String(attachment.name || attachment.url || "").toLowerCase();

    return type.startsWith("image/") || /\.(avif|gif|jpe?g|png|webp|svg)$/i.test(name);
}

export function attachmentExtension(attachment = {}) {
    const name = String(attachment.name || attachment.url || "").split("?")[0];
    const extension = name.includes(".") ? name.split(".").pop() : "";
    const type = String(attachment.type || "").split("/").pop();

    return (extension || type || "file").slice(0, 6);
}

export function attachmentMeta(attachment = {}) {
    const parts = [
        attachment.size || formatAttachmentSize(attachment.size_bytes),
        attachmentExtension(attachment).toUpperCase(),
    ].filter(Boolean);

    return parts.join(" · ") || "Attachment";
}

export function formatAttachmentSize(value) {
    const bytes = Number(value);

    if (!bytes) {
        return "";
    }

    const units = ["B", "KB", "MB", "GB"];
    let size = bytes;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
        size /= 1024;
        unitIndex += 1;
    }

    return `${size.toFixed(size >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function fileNameFromUrl(url = "") {
    const cleanUrl = String(url).split("?")[0];
    const fileName = cleanUrl.split("/").filter(Boolean).pop();

    if (!fileName) {
        return "Attachment";
    }

    try {
        return decodeURIComponent(fileName);
    } catch {
        return fileName;
    }
}

export function optionLabel(options = [], value) {
    const option = staffOption(options, value);

    return option?.label || display(value);
}

export function staffOption(options = [], value) {
    return options.find((item) => String(item.value) === String(value));
}

export function formatTaskInfoDate(value) {
    if (!value) {
        return "-";
    }

    return formatDateTime(value);
}

export function uniqueIds(values = []) {
    return [...new Set(normalizeList(values).map((value) => String(value || "").trim()).filter(Boolean))];
}

export function uniqueId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function relatedLabel(row) {
    const summary = relatedSummary(row);

    return [summary.title, summary.description].filter(Boolean).join(" - ");
}

export function relatedSummary(row = {}) {
    const option = row.related_record || {};

    if (!option.label && !row.related_id) {
        return {
            description: "",
            title: "General Task",
            url: "",
        };
    }

    const typeLabel = option.meta?.type ? display(option.meta.type) : display(row.related_type);
    const fallbackTitle = [typeLabel, row.related_id ? `#${row.related_id}` : ""].filter(Boolean).join(" ");

    return {
        description: option.description || "",
        title: option.label || fallbackTitle || "Related Record",
        url: option.url || "",
    };
}

export function idValue(value) {
    return value === undefined || value === null ? "" : String(value);
}

export function selectOptions(values = []) {
    return [{ value: "", label: "Select" }, ...toOptions(values)];
}

export function taskCollaboratorIds(row = {}) {
    return uniqueIds(normalizeList(row.assignees)
        .filter((item) => item.role === "collaborator")
        .map((item) => item.user_id))
        .filter((id) => id !== String(row.assigned_to || ""));
}

export function taskAssigneeSummary(row = {}, staffOptions = []) {
    const ownerLabel = row.assigned_staff?.name || optionLabel(staffOptions, row.assigned_to);
    const collaboratorCount = taskCollaboratorIds(row).length;

    if (!row.assigned_to && collaboratorCount === 0) {
        return "Unassigned";
    }

    return collaboratorCount > 0 ? `${ownerLabel} +${collaboratorCount}` : ownerLabel;
}

export function reminderNotifyLabel(reminder = {}, task = {}, staffOptions = []) {
    if (reminder.notify_to === "all_assignees") {
        return "All assigned staff";
    }

    const notifyTo = reminder.notify_to || reminder.user_id || "";

    if (!notifyTo || notifyTo === "owner") {
        return task.assigned_staff?.name || optionLabel(staffOptions, task.assigned_to);
    }

    return optionLabel(staffOptions, notifyTo);
}

export function dueSummary(row) {
    const dueAt = formatDateTime(row.deadline_at);

    if (isCompleted(row)) {
        return row.completed_at ? `Completed ${formatDateTime(row.completed_at)}` : "Completed";
    }

    if (!row.deadline_at) {
        return "No due date";
    }

    return isOverdue(row.deadline_at) ? `Overdue: ${dueAt}` : dueAt;
}

export function startSummary(row = {}) {
    if (!row.start_at) {
        return "No start date";
    }

    return formatDateTime(row.start_at);
}

export function subtaskStats(task = {}) {
    const subtasks = normalizeList(task.subtasks);
    const openSubtasks = subtasks.filter((subtask) => !isCompleted(subtask));
    const blocked = openSubtasks.filter((subtask) => String(subtask.status || "").toLowerCase() === "blocked");
    const overdue = openSubtasks.filter((subtask) => isOverdue(subtask.deadline_at));
    const completed = subtasks.filter((subtask) => isCompleted(subtask));

    return {
        blocked: blocked.length,
        completed: completed.length,
        overdue: overdue.length,
        total: subtasks.length,
    };
}

export function checklistStats(task = {}) {
    const checklist = normalizeList(task.checklists);
    const completed = checklist.filter((item) => Boolean(item.completed ?? item.is_completed));

    return {
        completed: completed.length,
        total: checklist.length,
    };
}

export function isCompleted(row) {
    return String(row.status || "").toLowerCase() === COMPLETED_STATUS || Boolean(row.completed_at);
}

export function isOverdue(value) {
    const date = new Date(value);

    return !Number.isNaN(date.getTime()) && date < new Date();
}

export function minEditableDatetime(value) {
    const savedDate = new Date(value);

    if (Number.isNaN(savedDate.getTime())) {
        return "now";
    }

    return savedDate < new Date() ? toDatetimeLocal(value) || "now" : "now";
}
