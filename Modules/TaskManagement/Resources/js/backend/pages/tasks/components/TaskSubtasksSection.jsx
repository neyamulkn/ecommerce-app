import { AlertTriangle, CheckCircle2, Edit, ListTree, MoreVertical, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

import InlineStatusSelect from "@backend/components/input/InlineStatusSelect";
import { Button } from "@backend/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@backend/components/ui/dropdown-menu";
import { getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";

import { toDatetimeLocal } from "../../../utils/taskFormatters";
import { formatTaskInfoDate, optionLabel, uniqueIds } from "../../../utils/taskPageHelpers";

const EMPTY_FORM = {
    title: "",
    assigned_to: "",
    deadline_at: "",
    description: "",
};

export default function TaskSubtasksSection({
    autoOpenCreateKey = 0,
    canEdit,
    lookupMeta = {},
    onCancelEmptySection,
    onCreate,
    onDelete,
    onUpdate,
    options = {},
    resetKey,
    saving,
    setSaving,
    subtasks = [],
    task,
    user,
}) {
    const [editingId, setEditingId] = useState("");
    const [form, setForm] = useState(EMPTY_FORM);
    const [showForm, setShowForm] = useState(false);
    const staffOptions = options.assigned_to || [];
    const statusOptions = lookupMeta.setting_options?.task_statuses || [];
    const currentUserId = user?.id ? String(user.id) : "";
    const completedCount = subtasks.filter((item) => String(item.status || "").toLowerCase() === "completed").length;
    const blockedCount = subtasks.filter((item) => String(item.status || "").toLowerCase() === "blocked").length;
    const overdueCount = subtasks.filter((item) => isSubtaskOverdue(item)).length;
    const editingSubtask = subtasks.find((subtask) => String(subtask.id) === String(editingId));

    useEffect(() => {
        setEditingId("");
        setForm(EMPTY_FORM);
        setShowForm(false);
    }, [resetKey]);

    useEffect(() => {
        if (!autoOpenCreateKey || !canEdit) {
            return;
        }

        setEditingId("");
        setForm(EMPTY_FORM);
        setShowForm(true);
    }, [autoOpenCreateKey, canEdit]);

    useEffect(() => {
        if (!showForm) {
            return undefined;
        }

        const closeForm = (event) => {
            if (event.target.closest("[data-subtask-form]")) {
                return;
            }

            cancelForm();
        };

        document.addEventListener("mousedown", closeForm);

        return () => document.removeEventListener("mousedown", closeForm);
    }, [showForm, subtasks.length]);

    const changeForm = (field, value) => setForm((current) => ({ ...current, [field]: value }));

    const openCreateForm = () => {
        setEditingId("");
        setForm(EMPTY_FORM);
        setShowForm(true);
    };

    const openEditForm = (subtask) => {
        setEditingId(String(subtask.id));
        setForm({
            title: subtask.title || "",
            assigned_to: subtask.assigned_to || "",
            deadline_at: toDatetimeLocal(subtask.deadline_at),
            description: subtask.description || "",
        });
        setShowForm(true);
    };

    const resetForm = () => {
        setEditingId("");
        setForm(EMPTY_FORM);
        setShowForm(false);
    };

    const cancelForm = () => {
        resetForm();

        if (subtasks.length === 0) {
            onCancelEmptySection?.();
        }
    };

    const saveCreate = async () => {
        if (!form.title.trim()) return;

        setSaving(true);
        try {
            await onCreate(task, {
                title: form.title.trim(),
                assigned_to: form.assigned_to || null,
                deadline_at: form.deadline_at || null,
                description: form.description || null,
            });
            resetForm();
        } finally {
            setSaving(false);
        }
    };

    const saveEdit = async (subtask) => {
        const canEditFullDetails = canEdit;
        const payload = canEditFullDetails
            ? {
                title: form.title.trim(),
                assigned_to: form.assigned_to || null,
                deadline_at: form.deadline_at || null,
                description: form.description || null,
            }
            : {
                description: form.description || null,
            };

        if (canEditFullDetails && !payload.title) return;

        setSaving(true);
        try {
            await onUpdate(task, subtask, payload);
            resetForm();
        } finally {
            setSaving(false);
        }
    };

    const changeSubtaskStatus = async (subtask, status) => {
        if (!status || String(status) === String(subtask.status || "todo")) return;

        setSaving(true);
        try {
            await onUpdate(task, subtask, { status });
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className={`relative border-t pt-4 ${showForm && subtasks.length === 0 ? "min-h-[390px]" : ""}`}>
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <ListTree size={16} />
                    Subtasks ({subtasks.length})
                </h3>
                <div className="flex items-center gap-2">
                    {subtasks.length > 0 ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            {completedCount}/{subtasks.length} completed
                        </span>
                    ) : null}
                    {canEdit && !showForm && !editingId ? (
                        <Button type="button" title="Add new subtask" variant="outline" className="h-8 gap-1 px-2.5 text-xs" disabled={saving} onClick={openCreateForm}>
                            <Plus size={14} />
                            Add New Subtask
                        </Button>
                    ) : null}
                </div>
            </div>
            {blockedCount > 0 || overdueCount > 0 ? (
                <div className="mb-3 flex items-start gap-2 rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
                    <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                    <p>
                        {[
                            blockedCount > 0 ? `${blockedCount} blocked` : "",
                            overdueCount > 0 ? `${overdueCount} overdue` : "",
                        ].filter(Boolean).join(", ")} subtask{blockedCount + overdueCount === 1 ? " needs" : "s need"} attention before marking the parent task complete.
                    </p>
                </div>
            ) : null}
            {showForm ? (
                <div className="absolute right-0 top-12 z-50 w-[min(460px,calc(100vw-3rem))]" data-subtask-form>
                    <SubtaskForm
                        canEditDetails={editingId ? canEdit : true}
                        form={form}
                        onCancel={cancelForm}
                        onChange={changeForm}
                        onSave={editingId && editingSubtask ? () => saveEdit(editingSubtask) : saveCreate}
                        saving={saving}
                        staffOptions={staffOptions}
                        submitLabel={editingId ? "Save" : "Create"}
                        title={editingId ? "Edit subtask" : "Add subtask"}
                    />
                </div>
            ) : null}
            {subtasks.length > 0 || !showForm ? (
                <div className="overflow-hidden rounded-md border border-slate-100 bg-white">
                    {subtasks.length > 0 ? subtasks.map((subtask) => {
                    const ownSubtask = currentUserId && subtaskAssigneeIds(subtask).includes(currentUserId);
                    const canManage = canEdit || ownSubtask;
                    const isEditing = editingId === String(subtask.id);
                    const isCompleted = String(subtask.status || "").toLowerCase() === "completed";

                    return (
                        <div key={subtask.id} className={`border-b border-slate-100 px-3 py-3 transition-colors last:border-b-0 ${isCompleted ? "bg-emerald-50/45" : ""}`}>
                            <SubtaskRow
                                canDelete={canEdit}
                                canManage={canManage}
                                isEditing={isEditing}
                                onDelete={() => onDelete(task, subtask)}
                                onEdit={() => openEditForm(subtask)}
                                onStatusChange={(status) => changeSubtaskStatus(subtask, status)}
                                options={options}
                                saving={saving}
                                statusOptions={statusOptions}
                                subtask={subtask}
                            />
                        </div>
                    );
                    }) : (
                        <p className="px-3 py-4 text-sm text-slate-400">No subtasks yet.</p>
                    )}
                </div>
            ) : null}
        </section>
    );
}

function SubtaskForm({ canEditDetails, form, onCancel, onChange, onSave, saving, staffOptions, submitLabel, title = "" }) {
    return (
        <div className="rounded-md border border-slate-200 bg-white p-3 shadow-xl">
            {title ? (
                <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-700">{title || "Subtask"}</p>
                    <button type="button" title="Close subtask form" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} onClick={onCancel}>
                        <X size={14} />
                    </button>
                </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 sm:col-span-2">
                    <span className="text-xs font-medium text-slate-600">Title *</span>
                    <input
                        autoFocus
                        className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                        disabled={!canEditDetails || saving}
                        value={form.title}
                        onChange={(event) => onChange("title", event.target.value)}
                    />
                </label>
                <label className="space-y-1">
                    <span className="text-xs font-medium text-slate-600">Assignee</span>
                    <select
                        className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                        disabled={!canEditDetails || saving}
                        value={form.assigned_to}
                        onChange={(event) => onChange("assigned_to", event.target.value)}
                    >
                        <option value="">Unassigned</option>
                        {staffOptions.map((staff) => <option key={staff.value} value={staff.value}>{staff.label}</option>)}
                    </select>
                </label>
                <label className="space-y-1">
                    <span className="text-xs font-medium text-slate-600">Due Date</span>
                    <input
                        type="datetime-local"
                        className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                        disabled={!canEditDetails || saving}
                        value={form.deadline_at}
                        onChange={(event) => onChange("deadline_at", event.target.value)}
                    />
                </label>
                <label className="space-y-1 sm:col-span-2">
                    <span className="text-xs font-medium text-slate-600">Description</span>
                    <textarea
                        className="min-h-20 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                        disabled={saving}
                        value={form.description}
                        onChange={(event) => onChange("description", event.target.value)}
                    />
                </label>
            </div>
            <div className="mt-3 flex justify-end gap-2">
                <Button type="button" title={`${submitLabel} subtask`} disabled={saving || (canEditDetails && !form.title.trim())} onClick={onSave}>
                    {submitLabel}
                </Button>
                <Button type="button" title="Cancel subtask form" variant="outline" disabled={saving} onClick={onCancel}>
                    Cancel
                </Button>
            </div>
        </div>
    );
}

function SubtaskRow({ canDelete, canManage, isEditing = false, onDelete, onEdit, onStatusChange, options, saving, statusOptions, subtask }) {
    const assigneeLabel = subtask.assigned_staff?.name || (subtask.assigned_to ? optionLabel(options.assigned_to || [], subtask.assigned_to) : "Unassigned");
    const dueDate = formatTaskInfoDate(subtask.deadline_at);
    const dueState = subtaskDueState(subtask);
    const status = subtask.status || "todo";
    const isCompleted = String(status).toLowerCase() === "completed";

    return (
        <div className={`min-w-0 ${isEditing ? "rounded-md bg-sky-50/50 ring-1 ring-sky-100" : ""}`}>
            <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                        {isCompleted ? <CheckCircle2 size={15} className="shrink-0 text-emerald-600" /> : null}
                        <p className={isCompleted ? "truncate text-sm font-medium text-slate-600" : "truncate text-sm font-medium text-slate-800"}>{subtask.title}</p>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-slate-500">
                        Assigned: {assigneeLabel}
                        <span className="text-slate-300">,</span>
                        <span>Due:</span>
                        <span className={dueState.className}>{dueState.label || dueDate}</span>
                    </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                    <InlineStatusSelect
                        value={status}
                        options={statusOptions}
                        loading={saving}
                        disabled={!canManage}
                        radius="md"
                        size="sm"
                        title="Change subtask status"
                        onChange={onStatusChange}
                    />
                    {(canManage || canDelete) ? (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button type="button" title="Subtask actions" className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving}>
                                    <MoreVertical size={16} />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-36">
                                {canManage ? (
                                    <DropdownMenuItem onClick={onEdit}>
                                        <Edit size={14} />
                                        Edit
                                    </DropdownMenuItem>
                                ) : null}
                                {canDelete ? (
                                    <DropdownMenuItem onClick={onDelete} className="text-red-600 focus:text-red-600">
                                        <Trash2 size={14} />
                                        Delete
                                    </DropdownMenuItem>
                                ) : null}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    ) : null}
                </div>
            </div>
            {subtask.description ? <p className="line-clamp-2 text-xs leading-5 text-slate-500">{subtask.description}</p> : null}
        </div>
    );
}

function subtaskAssigneeIds(subtask) {
    return uniqueIds([subtask.assigned_to, ...((subtask.assignees || []).map((assignee) => assignee.user_id))]);
}

function subtaskDueState(subtask = {}) {
    if (!subtask.deadline_at) {
        return {
            className: "text-slate-400",
            label: "No due date",
        };
    }

    if (String(subtask.status || "").toLowerCase() === "completed") {
        return {
            className: "font-medium text-slate-500",
            label: formatTaskInfoDate(subtask.deadline_at),
        };
    }

    const date = new Date(subtask.deadline_at);

    if (Number.isNaN(date.getTime())) {
        return {
            className: "text-slate-500",
            label: formatTaskInfoDate(subtask.deadline_at),
        };
    }

    const now = new Date();
    const sameDay = getAdminDateInputValue(subtask.deadline_at) === getAdminDateInputValue(now);

    if (date < now) {
        return {
            className: "rounded-full bg-red-50 px-1.5 py-0.5 font-semibold text-red-700",
            label: `Overdue: ${formatTaskInfoDate(subtask.deadline_at)}`,
        };
    }

    if (sameDay) {
        return {
            className: "rounded-full bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700",
            label: `Due today: ${formatTaskInfoDate(subtask.deadline_at)}`,
        };
    }

    return {
        className: "font-medium text-slate-600",
        label: formatTaskInfoDate(subtask.deadline_at),
    };
}

function isSubtaskOverdue(subtask = {}) {
    if (!subtask.deadline_at || String(subtask.status || "").toLowerCase() === "completed") {
        return false;
    }

    const date = new Date(subtask.deadline_at);

    return !Number.isNaN(date.getTime()) && date < new Date();
}
