import { useEffect, useRef, useState } from "react";
import {
    Bell,
    CheckCircle2,
    ClipboardList,
    Eye,
    EyeOff,
    Link2,
    Maximize2,
    Minimize2,
    MoreHorizontal,
    Paperclip,
    Pencil,
    Plus,
    Tag,
    Trash2,
    UserRound,
} from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@backend/components/ui/sheet";
import { copyTextToClipboard } from "@backend/utils/clipboard";
import { toastNotify } from "@backend/utils/toast";
import { display, toDatetimeLocal } from "../../../utils/taskFormatters";
import {
    activityItems,
    isCompleted,
    normalizeTaskTags,
    taskMetadata,
    uniqueIds,
} from "../../../utils/taskPageHelpers";
import TaskAttachmentsSection, { AttachmentPreviewDialog } from "./TaskAttachments";
import TaskActivitySection from "./TaskActivitySection";
import TaskChecklistSection from "./TaskChecklistSection";
import TaskCommentsSection from "./TaskCommentsSection";
import TaskSubtasksSection from "./TaskSubtasksSection";
import TaskInfoPanel from "./task-details/TaskInfoPanel";
import TaskProgressSummary, { taskCompletionProgress } from "./task-details/TaskProgressSummary";

export default function TaskDetailsModal({
    canAssign = false,
    canAttachments = false,
    canChecklists = false,
    canComments = false,
    canDelete,
    canEdit,
    canReminders = false,
    canSubtasks = false,
    canTags = false,
    canWatchers = false,
    confirmModal,
    highlightCommentId,
    lookupMeta,
    onClose,
    onCreateSubtask,
    onDeleteSubtask,
    onDelete,
    onEdit,
    onMarkComplete,
    onToggleWatch,
    onSyncWatchers,
    onUpdateSubtask,
    onUpdate,
    open,
    options,
    task,
    user,
}) {
    const [activityComments, setActivityComments] = useState([]);
    const [collaboratorId, setCollaboratorId] = useState("");
    const [previewAttachment, setPreviewAttachment] = useState(null);
    const [saving, setSaving] = useState(false);
    const [attachmentUploadKey, setAttachmentUploadKey] = useState(0);
    const [checklistCreateKey, setChecklistCreateKey] = useState(0);
    const [reminderCreateKey, setReminderCreateKey] = useState(0);
    const [showAssigneePicker, setShowAssigneePicker] = useState(false);
    const [showAttachmentSection, setShowAttachmentSection] = useState(false);
    const [showChecklistSection, setShowChecklistSection] = useState(false);
    const [showDueDatePicker, setShowDueDatePicker] = useState(false);
    const [showReminderSection, setShowReminderSection] = useState(false);
    const [showSubtaskSection, setShowSubtaskSection] = useState(false);
    const [showTagsSection, setShowTagsSection] = useState(false);
    const [showWatcherSection, setShowWatcherSection] = useState(false);
    const [subtaskCreateKey, setSubtaskCreateKey] = useState(0);
    const [dueDateValue, setDueDateValue] = useState("");
    const [isFullscreen, setIsFullscreen] = useState(false);
    const attachmentSectionRef = useRef(null);
    const checklistSectionRef = useRef(null);
    const subtaskSectionRef = useRef(null);
    const watchersSectionRef = useRef(null);

    useEffect(() => {
        if (!showAssigneePicker) {
            return undefined;
        }

        const closePicker = (event) => {
            if (event.target.closest("[data-assignee-picker]")) {
                return;
            }

            setShowAssigneePicker(false);
        };

        document.addEventListener("mousedown", closePicker);

        return () => document.removeEventListener("mousedown", closePicker);
    }, [showAssigneePicker]);

    useEffect(() => {
        if (!showDueDatePicker) {
            return undefined;
        }

        const closePicker = (event) => {
            if (event.target.closest("[data-due-date-picker]")) {
                return;
            }

            setShowDueDatePicker(false);
        };

        document.addEventListener("mousedown", closePicker);

        return () => document.removeEventListener("mousedown", closePicker);
    }, [showDueDatePicker]);

    useEffect(() => {
        if (!open) {
            setActivityComments([]);
            setCollaboratorId("");
            setPreviewAttachment(null);
            setSaving(false);
            setAttachmentUploadKey(0);
            setChecklistCreateKey(0);
            setReminderCreateKey(0);
            setShowAssigneePicker(false);
            setShowAttachmentSection(false);
            setShowChecklistSection(false);
            setShowDueDatePicker(false);
            setShowReminderSection(false);
            setShowSubtaskSection(false);
            setShowTagsSection(false);
            setShowWatcherSection(false);
            setSubtaskCreateKey(0);
            setDueDateValue("");
            setIsFullscreen(false);
        }
    }, [open]);

    if (!task) {
        return null;
    }

    const data = taskMetadata(task);
    const checklist = data.checklist;
    const subtasks = task.subtasks || [];
    const attachments = data.attachments;
    const tags = normalizeTaskTags(task.tags);
    const reminders = data.reminders;
    const collaborators = data.collaborators;
    const watchers = data.watchers;
    const watcherRows = data.watcherRows || [];
    const staffOptions = options.assigned_to || [];
    const ownerId = task.assigned_to ? String(task.assigned_to) : "";
    const currentUserId = user?.id ? String(user.id) : "";
    const assignedStaffIds = uniqueIds([ownerId, ...collaborators]);
    const currentUserIsAssigned = currentUserId ? assignedStaffIds.includes(currentUserId) : false;
    const isWatching = currentUserId ? watchers.includes(currentUserId) : false;
    const availableCollaborators = staffOptions.filter((staff) => !assignedStaffIds.includes(String(staff.value)));
    const taskProgress = taskCompletionProgress(checklist, subtasks);
    const activityCount = activityItems(task, { ...data, comments: activityComments }).length;
    const shouldShowAttachments = attachments.length > 0 || (canAttachments && showAttachmentSection);
    const shouldShowChecklist = checklist.length > 0 || (canChecklists && showChecklistSection);
    const shouldShowReminders = reminders.length > 0 || (canReminders && showReminderSection);
    const shouldShowSubtasks = subtasks.length > 0 || (canSubtasks && showSubtaskSection);
    const shouldShowTags = tags.length > 0 || (canTags && showTagsSection);
    const shouldShowWatchers = watcherRows.length > 0 || (canWatchers && showWatcherSection);
    const sheetContentClassName = isFullscreen
        ? "h-screen w-screen max-w-none gap-0 overflow-hidden p-0 sm:max-w-none"
        : "h-screen w-[min(698px,100vw)] max-w-full gap-0 overflow-hidden p-0 sm:max-w-none";

    const saveMetadata = async (nextMetadata, message) => {
        const { checklist: nextChecklist, ...nextRawMetadata } = nextMetadata || {};
        const payload = Object.prototype.hasOwnProperty.call(nextMetadata || {}, "checklist")
            ? { checklist: nextChecklist, metadata: nextRawMetadata }
            : { metadata: nextRawMetadata };

        setSaving(true);
        try {
            await onUpdate(task, payload, message);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update task details");
        } finally {
            setSaving(false);
            setShowAssigneePicker(false);
        }
    };

    const saveAttachments = async (nextAttachments, message) => {
        setSaving(true);
        try {
            await onUpdate(task, { attachments: nextAttachments }, message);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update task attachments");
        } finally {
            setSaving(false);
        }
    };

    const saveAssignees = async (nextAssigneeIds, message) => {
        setSaving(true);
        try {
            await onUpdate(task, { assignee_ids: uniqueIds(nextAssigneeIds) }, message);
            setShowAssigneePicker(false);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to assign task");
        } finally {
            setSaving(false);
        }
    };

    const addCollaborator = async (selectedId = collaboratorId) => {
        if (!selectedId) return;

        const nextAssigneeIds = ownerId
            ? uniqueIds([ownerId, ...collaborators, String(selectedId)])
            : uniqueIds([String(selectedId)]);

        setCollaboratorId("");
        saveAssignees(nextAssigneeIds, "Assignee added.");
    };

    const removeCollaborator = (id) => {
        saveAssignees([ownerId, ...collaborators.filter((current) => String(current) !== String(id))], "Assignee removed.");
    };

    const openDueDatePicker = () => {
        setDueDateValue(toDatetimeLocal(task.deadline_at));
        setShowDueDatePicker((current) => !current);
    };

    const saveDueDate = async (value = dueDateValue) => {
        setSaving(true);
        try {
            await onUpdate(task, { deadline_at: value || null }, value ? "Due date updated." : "Due date cleared.");
            setShowDueDatePicker(false);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update due date");
        } finally {
            setSaving(false);
        }
    };

    const saveTags = async (nextTags) => {
        setSaving(true);
        try {
            await onUpdate(task, { tags: nextTags }, "Tags updated.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to update task tags");
        } finally {
            setSaving(false);
        }
    };

    const deleteTask = async () => {
        const deleted = await onDelete(task);
        if (deleted) {
            onClose();
        }
    };

    const addSubtaskFromMenu = () => {
        if (!canSubtasks) return;

        setShowSubtaskSection(true);
        setSubtaskCreateKey((current) => current + 1);

        window.setTimeout(() => {
            subtaskSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
    };

    const addChecklistFromMenu = () => {
        if (!canChecklists) return;

        setShowChecklistSection(true);
        setChecklistCreateKey((current) => current + 1);

        window.setTimeout(() => {
            checklistSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
    };

    const addAttachmentFromMenu = () => {
        if (!canAttachments) return;

        setShowAttachmentSection(true);
        setAttachmentUploadKey((current) => current + 1);

        window.setTimeout(() => {
            attachmentSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
    };

    const addTagFromMenu = () => {
        if (!canTags) return;

        setShowTagsSection(true);
    };

    const addWatcherFromMenu = () => {
        if (!canWatchers) return;

        setShowWatcherSection(true);

        window.setTimeout(() => {
            watchersSectionRef.current?.openPicker();
        }, 80);
    };

    const addReminderFromMenu = () => {
        if (!canReminders) return;

        setShowReminderSection(true);
        setReminderCreateKey((current) => current + 1);
    };

    const copyTaskLink = () => {
        const url = new URL(window.location.href);
        url.searchParams.set("task", task.id);
        copyTextToClipboard({
            text: url.toString(),
            successMessage: "Task link copied.",
            errorMessage: "Could not copy task link.",
        });
    };

    return (
        <>
            <Sheet open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
                <SheetContent
                    side="right"
                    className={sheetContentClassName}
                    onOpenAutoFocus={(event) => event.preventDefault()}
                >
                    <SheetHeader className="border-b bg-white px-5 py-3 pr-12">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-2">
                                {canEdit && !isCompleted(task) ? (
                                    <Button type="button" title="Mark task completed" variant="outline" className="h-8 gap-1.5 border-slate-300 px-3 text-xs font-semibold text-slate-700" onClick={() => onMarkComplete(task)}>
                                        <CheckCircle2 size={14} />
                                        Mark complete
                                    </Button>
                                ) : (
                                    <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700">
                                        <CheckCircle2 size={14} />
                                        Completed
                                    </span>
                                )}
                                <SheetTitle className="sr-only">Task details</SheetTitle>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                    type="button"
                                    title={isFullscreen ? "Exit full screen" : "Full screen"}
                                    className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-sky-700"
                                    onClick={() => setIsFullscreen((current) => !current)}
                                >
                                    {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                                </button>
                                {!currentUserIsAssigned ? (
                                    <button type="button" title={isWatching ? "Stop watching task" : "Watch task"} className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-sky-700" onClick={() => onToggleWatch(task, isWatching)}>
                                        {isWatching ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                ) : null}
                                <button type="button" title="Copy task link" className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-sky-700" onClick={copyTaskLink}>
                                    <Link2 size={18} />
                                </button>
                                {canEdit || canDelete || canAssign || canWatchers || canChecklists || canSubtasks || canAttachments || canTags || canReminders ? (
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <button type="button" title="Task actions" className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700">
                                                <MoreHorizontal size={18} />
                                            </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="min-w-44">
                                            {canEdit ? (
                                                <DropdownMenuItem onClick={() => onEdit?.(task)}>
                                                    <Pencil size={14} />
                                                    Edit task
                                                </DropdownMenuItem>
                                            ) : null}
                                            {canChecklists ? (
                                                <DropdownMenuItem onClick={addChecklistFromMenu}>
                                                    <ClipboardList size={14} />
                                                    Add checklist
                                                </DropdownMenuItem>
                                            ) : null}
                                            {canSubtasks ? (
                                                <DropdownMenuItem onClick={addSubtaskFromMenu}>
                                                    <Plus size={14} />
                                                    Add subtask
                                                </DropdownMenuItem>
                                            ) : null}
                                            {canAttachments ? (
                                                <DropdownMenuItem onClick={addAttachmentFromMenu}>
                                                    <Paperclip size={14} />
                                                    Add attachment
                                                </DropdownMenuItem>
                                            ) : null}
                                            {canTags ? (
                                                <DropdownMenuItem onClick={addTagFromMenu}>
                                                    <Tag size={14} />
                                                    Add tag
                                                </DropdownMenuItem>
                                            ) : null}
                                            {canReminders ? (
                                                <DropdownMenuItem onClick={addReminderFromMenu}>
                                                    <Bell size={14} />
                                                    Add reminder
                                                </DropdownMenuItem>
                                            ) : null}
                                            {canAssign ? (
                                                <DropdownMenuItem onClick={() => setShowAssigneePicker(true)}>
                                                    <UserRound size={14} />
                                                    Assign task
                                                </DropdownMenuItem>
                                            ) : null}
                                            {canWatchers ? (
                                                <DropdownMenuItem onClick={addWatcherFromMenu}>
                                                    <Eye size={14} />
                                                    Add watcher
                                                </DropdownMenuItem>
                                            ) : null}
                                            {canDelete ? (
                                                <DropdownMenuItem onClick={deleteTask} className="text-red-600 focus:text-red-600">
                                                    <Trash2 size={14} />
                                                    Delete task
                                                </DropdownMenuItem>
                                            ) : null}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                ) : null}
                            </div>
                        </div>
                    </SheetHeader>

                    <TaskCommentsSection
                        activityCount={activityCount}
                        activityContent={<TaskActivitySection comments={activityComments} data={data} task={task} />}
                        canEdit={canEdit}
                        canComments={canComments}
                        confirmModal={confirmModal}
                        highlightCommentId={highlightCommentId}
                        onCommentsChange={setActivityComments}
                        onPreviewAttachment={setPreviewAttachment}
                        open={open}
                        pinnedComposer
                        saving={saving}
                        setSaving={setSaving}
                        task={task}
                        user={user}
                    >
                        <main className="min-h-0 px-6 py-6">
                            <div className="max-w-4xl space-y-6">
                                <section className="space-y-4">
                                    <div className="min-w-0">
                                        <h2 className="text-2xl font-semibold leading-8 text-slate-950">{display(task.title)}</h2>
                                    </div>
                                    <TaskInfoPanel
                                        assignedIds={assignedStaffIds}
                                        availableStaff={availableCollaborators}
                                        canAssign={canAssign}
                                        canEdit={canEdit}
                                        canReminders={canReminders}
                                        canTags={canTags}
                                        canWatchers={canWatchers}
                                        onAddAssignee={addCollaborator}
                                        onRemoveAssignee={removeCollaborator}
                                        onDueDateChange={setDueDateValue}
                                        onDueDatePickerToggle={openDueDatePicker}
                                        onDueDateSave={saveDueDate}
                                        onTagsSave={saveTags}
                                        onSelectedStaffChange={setCollaboratorId}
                                        lookupMeta={lookupMeta}
                                        options={options}
                                        primaryId={ownerId}
                                        reminders={reminders}
                                        reminderCreateKey={reminderCreateKey}
                                        resetKey={task.id}
                                        saving={saving}
                                        selectedStaffId={collaboratorId}
                                        setSaving={setSaving}
                                        tags={tags}
                                        tagOptions={options.task_tags || []}
                                        showTags={shouldShowTags}
                                        showWatchers={shouldShowWatchers}
                                        showReminders={shouldShowReminders}
                                        dueDateValue={dueDateValue}
                                        showDueDatePicker={showDueDatePicker}
                                        showAssigneePicker={showAssigneePicker}
                                        setShowAssigneePicker={setShowAssigneePicker}
                                        reminderStaffOptions={staffOptions}
                                        task={task}
                                        watchersRef={watchersSectionRef}
                                        watchers={watcherRows}
                                        onSyncWatchers={onSyncWatchers}
                                    />
                                </section>

                                <TaskProgressSummary
                                    canEdit={canEdit}
                                    onMarkComplete={onMarkComplete}
                                    progress={taskProgress}
                                    task={task}
                                />

                                {shouldShowChecklist ? (
                                    <div ref={checklistSectionRef} className="scroll-mt-6">
                                        <TaskChecklistSection
                                            autoOpenCreateKey={checklistCreateKey}
                                            canEdit={canChecklists}
                                            checklist={checklist}
                                            confirmModal={confirmModal}
                                            metadata={data.raw}
                                            onCancelEmptySection={() => setShowChecklistSection(false)}
                                            onSaveMetadata={saveMetadata}
                                            resetKey={task.id}
                                            saving={saving}
                                        />
                                    </div>
                                ) : null}

                                {shouldShowSubtasks ? (
                                    <div ref={subtaskSectionRef} className="scroll-mt-6">
                                        <TaskSubtasksSection
                                            autoOpenCreateKey={subtaskCreateKey}
                                            canEdit={canSubtasks}
                                            onCancelEmptySection={() => setShowSubtaskSection(false)}
                                            onCreate={onCreateSubtask}
                                            onDelete={onDeleteSubtask}
                                            onUpdate={onUpdateSubtask}
                                            lookupMeta={lookupMeta}
                                            options={options}
                                            resetKey={task.id}
                                            saving={saving}
                                            setSaving={setSaving}
                                            subtasks={subtasks}
                                            task={task}
                                            user={user}
                                        />
                                    </div>
                                ) : null}

                                {shouldShowAttachments ? (
                                    <div ref={attachmentSectionRef} className="scroll-mt-6">
                                        <TaskAttachmentsSection
                                            attachments={attachments}
                                            autoOpenUploadKey={attachmentUploadKey}
                                            canEdit={canAttachments}
                                            confirmModal={confirmModal}
                                            onPreview={setPreviewAttachment}
                                            onSaveAttachments={saveAttachments}
                                            saving={saving}
                                        />
                                    </div>
                                ) : null}
                            </div>
                        </main>
                    </TaskCommentsSection>
                </SheetContent>
            </Sheet>
            <AttachmentPreviewDialog attachment={previewAttachment} onClose={() => setPreviewAttachment(null)} />
        </>
    );
}
