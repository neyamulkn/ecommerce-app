import { AlignLeft, Bell, CalendarDays, CircleDot, Clock3, Eye, Flag, Folder, Tag, UserRound } from "lucide-react";

import AssigneeManager from "@backend/components/assignee/AssigneeManager";
import RelatedRecord from "@backend/components/input/RelatedRecord";
import TagsInput from "@backend/components/input/TagsInput";
import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";

import TaskWatchersSection from "./TaskWatchersSection";
import { TaskOptionBadge, TaskPriorityBadge } from "../../../../components/common/TaskBadges";
import { display } from "../../../../utils/taskFormatters";
import {
    DEFAULT_STATUS,
    formatTaskInfoDate,
    isCompleted,
    staffOption,
} from "../../../../utils/taskPageHelpers";
import TaskRemindersSection from "../TaskRemindersSection";

export default function TaskInfoPanel({
    assignedIds = [],
    availableStaff = [],
    canAssign = false,
    canEdit = false,
    canReminders = false,
    canTags = false,
    canWatchers = false,
    dueDateValue = "",
    lookupMeta,
    onAddAssignee,
    onDueDateChange,
    onDueDatePickerToggle,
    onDueDateSave,
    onTagsSave,
    onRemoveAssignee,
    onSelectedStaffChange,
    onSyncWatchers,
    options = {},
    primaryId = "",
    reminders = [],
    reminderCreateKey = 0,
    resetKey,
    saving = false,
    selectedStaffId = "",
    setSaving,
    showDueDatePicker = false,
    showAssigneePicker = false,
    setShowAssigneePicker,
    reminderStaffOptions = [],
    tags = [],
    tagOptions = [],
    task = {},
    showReminders = false,
    showTags = false,
    showWatchers = false,
    watchersRef,
    watchers = [],
}) {
    const staffOptions = options.assigned_to || [];
    const assignedStaff = assignedIds.map((id) => {
        const option = staffOption(staffOptions, id);

        return {
            id,
            email: option?.email || option?.description || (String(id) === String(primaryId) ? task.assigned_staff?.email : ""),
            name: option?.name || option?.label || (String(id) === String(primaryId) ? task.assigned_staff?.name : "") || display(id),
        };
    });
    const dueDate = formatTaskInfoDate(task.deadline_at);
    const dueDateTone = taskDueDateTone(task);
    const startDate = formatTaskInfoDate(task.start_at);
    const reminderDate = formatTaskInfoDate(task.remind_at);
    const hasStartOrReminder = startDate !== "-" || reminderDate !== "-";
    const canOpenAssigneePicker = canAssign;
    const canChangeDueDate = canEdit && !saving;

    return (
        <div className="mt-5 max-w-3xl space-y-3 text-sm">
            <DetailRow icon={CircleDot} label="Status">
                <TaskOptionBadge value={task.status || DEFAULT_STATUS} group="task_statuses" meta={lookupMeta} fallbackClassName="h-6 rounded-full border-sky-200 bg-sky-50 px-2.5 text-xs font-medium text-sky-700" />
            </DetailRow>

            {hasStartOrReminder ? (
                <DetailRow icon={Clock3} label="Start">
                    <div className="flex flex-wrap items-center gap-3 text-slate-500">
                        {startDate !== "-" ? <span> {startDate}</span> : null}
                    </div>
                </DetailRow>
            ) : null}

            <DetailRow icon={CalendarDays} label="Due date">
                <div className="relative inline-flex min-w-0 max-w-full" data-due-date-picker>
                    <button
                        type="button"
                        title={canEdit ? (dueDate === "-" ? "Add due date" : "Edit due date") : "Due date"}
                        className={cn(
                            "inline-flex min-h-8 max-w-full items-center gap-3 rounded-full border px-3 text-left transition disabled:cursor-not-allowed disabled:opacity-75",
                            dueDate === "-"
                                ? "border-dashed border-slate-300 bg-white py-1"
                                : `py-0 ${dueDateTone.className}`,
                            canChangeDueDate
                                ? "cursor-pointer hover:border-sky-300 hover:bg-sky-50"
                                : "cursor-default"
                        )}
                        disabled={!canChangeDueDate}
                        onClick={onDueDatePickerToggle}
                    >
                        {dueDate === "-" ? (
                            <>
                                <span className="inline-flex shrink-0 items-center justify-center text-xs border-slate-200 bg-slate-50 text-slate-500">
                                    <span className="inline-flex h-5 w-5 items-center text-xs justify-center rounded-full border border-slate-300 leading-none text-slate-700"> + </span>
                                </span>
                                <span className="min-w-0">
                                    <span className="block text-xs text-slate-400">Add a deadline</span>
                                </span>
                            </>
                        ) : (
                            <>
                                <span className="min-w-0">
                                    <span className="block truncate text-xs">{dueDate}</span>
                                </span>
                                <span className={`inline-flex shrink-0 items-center justify-center  ${dueDateTone.iconClassName}`}>
                                    <CalendarDays size={16} />
                                </span>
                            </>
                        )}
                    </button>
                    {showDueDatePicker ? (
                        <div className="absolute left-0 top-12 z-50 w-[min(340px,calc(100vw-3rem))] rounded-md border border-slate-200 bg-white p-4 shadow-xl">
                            <div className="mb-3">
                                <p className="text-sm font-semibold text-slate-800">Set due date</p>
                                <p className="mt-0.5 text-xs text-slate-400">Choose when this task should be finished.</p>
                            </div>
                            <input
                                autoFocus
                                type="datetime-local"
                                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                                value={dueDateValue}
                                onChange={(event) => onDueDateChange?.(event.target.value)}
                            />
                            <div className="mt-3 flex items-center justify-end gap-2">
                                <Button type="button" title="Clear due date" variant="outline" className="h-8 px-3 text-xs" disabled={saving} onClick={() => {
                                    onDueDateChange?.("");
                                    onDueDateSave?.("");
                                }}>
                                    Clear
                                </Button>
                                <Button type="button" title="Save due date" className="h-8 bg-slate-900 px-3 text-xs text-white hover:bg-slate-800" disabled={saving} onClick={() => onDueDateSave?.(dueDateValue)}>
                                    Save
                                </Button>
                            </div>
                        </div>
                    ) : null}
                </div>
            </DetailRow>

            <DetailRow icon={Flag} label="Priority">
                <div className="flex flex-wrap items-center gap-2">
                    {task.priority ? (
                        <TaskPriorityBadge meta={lookupMeta} value={task.priority} />
                    ) : (
                        <span className="text-sm text-slate-400">No priority</span>
                    )}
                </div>
            </DetailRow>

            <DetailRow icon={UserRound} label="Assignee">
                <AssigneeManager
                    assignedStaff={assignedStaff}
                    availableStaff={availableStaff}
                    canEdit={canOpenAssigneePicker}
                    onAdd={(staffId) => {
                        onSelectedStaffChange?.(staffId);
                        onAddAssignee?.(staffId);
                    }}
                    onOpenChange={setShowAssigneePicker}
                    onRemove={onRemoveAssignee}
                    open={showAssigneePicker}
                    primaryId={primaryId}
                    saving={saving}
                    selectedStaffId={selectedStaffId}
                />
            </DetailRow>

            {showWatchers ? (
                <DetailRow icon={Eye} label="Watchers">
                    <TaskWatchersSection
                        ref={watchersRef}
                        assignedStaffIds={assignedIds}
                        canAssign={canWatchers}
                        onSyncWatchers={onSyncWatchers}
                        saving={saving}
                        setSaving={setSaving}
                        staffOptions={staffOptions}
                        task={task}
                        watchers={watchers}
                    />
                </DetailRow>
            ) : null}

            {showReminders ? (
                <DetailRow icon={Bell} label="Reminder">
                    <TaskRemindersSection
                        autoOpenFormKey={reminderCreateKey}
                        canEdit={canReminders}
                        compact
                        resetKey={resetKey}
                        reminders={reminders}
                        saving={saving}
                        setSaving={setSaving}
                        staffOptions={reminderStaffOptions}
                        task={task}
                    />
                </DetailRow>
            ) : null}

            {showTags ? (
                <DetailRow icon={Tag} label="Tags">
                    <TagsInput
                        canEdit={canTags}
                        onChange={onTagsSave}
                        options={tagOptions}
                        saving={saving}
                        value={tags}
                    />
                </DetailRow>
            ) : null}

            <DetailRow icon={Folder} label="Project">
                <RelatedRecord
                    className="text-slate-600"
                    emptyText="General Task"
                    record={task.related_record}
                />
            </DetailRow>

            {task.description ? (
                <>
                    <span className="inline-flex items-center gap-2 text-md text-slate-600">
                        <AlignLeft size={15} className="shrink-0 text-slate-500" />
                        Description:
                    </span>
                    <div className="min-h-14 w-full rounded-md border border-slate-200 bg-white px-3 py-1 text-sm leading-6 text-slate-700">
                        <p className="whitespace-pre-line">{display(task.description)}</p>
                    </div>
                </>
            ) : null}
        </div>
    );
}

function taskDueDateTone(task = {}) {
    if (isCompleted(task)) {
        return {
            className: "border-emerald-200 bg-emerald-50 text-emerald-800",
            iconClassName: "border-emerald-200 bg-emerald-100 text-emerald-700",
            status: "Completed",
        };
    }

    const date = new Date(task.deadline_at);

    if (Number.isNaN(date.getTime())) {
        return {
            className: "border-slate-200 bg-white text-slate-800",
            iconClassName: "border-slate-200 bg-slate-100 text-slate-500",
            status: "Due date",
        };
    }

    const now = new Date();
    const today = getAdminDateInputValue(task.deadline_at) === getAdminDateInputValue(now);

    if (date < now) {
        return {
            className: "border-red-200 bg-red-50 text-red-800",
            iconClassName: "border-red-200  text-red-700",
            status: "Overdue",
        };
    }

    if (today) {
        return {
            className: "border-amber-200 bg-amber-50 text-amber-800",
            iconClassName: "border-amber-200 bg-amber-100 text-amber-700",
            status: "Due today",
        };
    }

    return {
        className: "border-slate-200 bg-white text-slate-800",
        iconClassName: "border-slate-200 bg-slate-50 text-slate-500",
        status: "Due date",
    };
}

function DetailRow({ alignTop = false, children, icon: Icon, label }) {
    return (
        <div className={`grid min-w-0 grid-cols-[112px_minmax(0,1fr)] gap-4 ${alignTop ? "items-start" : "items-center"}`}>
            <span className="inline-flex items-center gap-2 text-sm text-slate-500">
                <Icon size={15} className="shrink-0 text-slate-500" />
                <span>{label}</span>
            </span>
            <div className="min-w-0">{children}</div>
        </div>
    );
}
