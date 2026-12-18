import { useEffect, useState } from "react";
import { Bell, Edit, Plus, X } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { cn } from "@backend/lib/utils";
import { toastNotify } from "@backend/utils/toast";
import { taskManagementService } from "../../../services/taskManagementService";
import { formatDateTime, toDatetimeLocal } from "../../../utils/taskFormatters";
import { reminderNotifyLabel, reminderStatus, sortReminders } from "../../../utils/taskPageHelpers";

export default function TaskRemindersSection({
    autoOpenFormKey = 0,
    canEdit,
    compact = false,
    resetKey,
    reminders,
    saving,
    setSaving,
    staffOptions,
    task,
}) {
    const [items, setItems] = useState(reminders);
    const [reminderAt, setReminderAt] = useState("");
    const [reminderNotifyTo, setReminderNotifyTo] = useState("");
    const [reminderDescription, setReminderDescription] = useState("");
    const [editingReminderId, setEditingReminderId] = useState("");
    const [showReminderForm, setShowReminderForm] = useState(false);
    const visibleReminders = sortReminders(items);

    useEffect(() => {
        if (!compact || !showReminderForm) {
            return undefined;
        }

        const closeForm = (event) => {
            if (event.target.closest("[data-reminder-form]")) {
                return;
            }

            resetReminderForm();
        };

        document.addEventListener("mousedown", closeForm);

        return () => document.removeEventListener("mousedown", closeForm);
    }, [compact, showReminderForm]);

    useEffect(() => {
        setItems(reminders);
        setReminderAt("");
        setReminderNotifyTo("");
        setReminderDescription("");
        setEditingReminderId("");
        setShowReminderForm(false);
    }, [resetKey]);

    useEffect(() => {
        if (!autoOpenFormKey || !canEdit) {
            return;
        }

        setShowReminderForm(true);
    }, [autoOpenFormKey, canEdit]);

    const resetReminderForm = () => {
        setReminderAt("");
        setReminderNotifyTo("");
        setReminderDescription("");
        setEditingReminderId("");
        setShowReminderForm(false);
    };

    useEffect(() => {
        if (!task?.id) return undefined;

        let active = true;

        taskManagementService.taskReminders(task.id)
            .then((response) => {
                if (active) {
                    setItems(response.data?.data || []);
                }
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load reminders"));

        return () => {
            active = false;
        };
    }, [task?.id]);

    const saveReminder = async () => {
        if (!reminderAt) return;

        const payload = {
            remind_at: reminderAt,
            user_id: reminderNotifyTo || null,
            channel: "database",
            description: reminderDescription.trim(),
        };

        setSaving(true);

        try {
            const response = editingReminderId
                ? await taskManagementService.updateTaskReminder(task.id, editingReminderId, payload)
                : await taskManagementService.createTaskReminder(task.id, payload);
            const saved = response.data?.data;

            setItems((current) => editingReminderId
                ? current.map((reminder) => String(reminder.id) === String(editingReminderId) ? (saved || reminder) : reminder)
                : [...current, saved].filter(Boolean));
            toastNotify.success(response.data?.message || (editingReminderId ? "Reminder updated." : "Reminder added."));
            resetReminderForm();
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save reminder");
        } finally {
            setSaving(false);
        }
    };

    const reminderForm = (
        <div className={compact ? "space-y-3 rounded-md border border-slate-200 bg-white p-3 shadow-xl" : "space-y-3 rounded border border-slate-100 bg-white p-3"}>
            <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-700">{editingReminderId ? "Edit reminder" : "Add reminder"}</p>
                {compact ? (
                    <button type="button" title="Close reminder form" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60" onClick={resetReminderForm}>
                        <X size={14} />
                    </button>
                ) : null}
            </div>
            <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600"><span className="text-red-500">*</span> Notify date</label>
                <input type="datetime-local" className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700" value={reminderAt} min={editingReminderId ? undefined : toDatetimeLocal(new Date())} onChange={(event) => setReminderAt(event.target.value)} />
            </div>
            <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Notify staff</label>
                <select className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700" value={reminderNotifyTo} onChange={(event) => setReminderNotifyTo(event.target.value)}>
                    <option value="">Primary assigned staff</option>
                    {staffOptions.map((staff) => <option key={staff.value} value={staff.value}>{staff.label}</option>)}
                </select>
            </div>
            <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Reminder note</label>
                <textarea
                    className="min-h-20 w-full resize-y rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                    value={reminderDescription}
                    placeholder="Example: Call customer before deadline."
                    onChange={(event) => setReminderDescription(event.target.value)}
                />
            </div>
            <div className="flex items-center justify-end gap-2">
                <Button type="button" title="Cancel reminder" variant="outline" className="h-9 px-3" disabled={saving} onClick={resetReminderForm}>Cancel</Button>
                <Button type="button" title="Save reminder" className="h-9 px-3" disabled={saving || !reminderAt} onClick={saveReminder}>Save reminder</Button>
            </div>
        </div>
    );

    const editReminder = (reminder) => {
        setReminderAt(toDatetimeLocal(reminder.remind_at));
        setReminderNotifyTo(reminder.user_id || reminder.notify_to || "");
        setReminderDescription(reminder.description || "");
        setEditingReminderId(reminder.id);
        setShowReminderForm(true);
    };

    const removeReminder = async (reminder) => {
        if (String(editingReminderId) === String(reminder.id)) {
            resetReminderForm();
        }

        setSaving(true);

        try {
            const response = await taskManagementService.removeTaskReminder(task.id, reminder.id);
            setItems((current) => current.filter((item) => String(item.id) !== String(reminder.id)));
            toastNotify.success(response.data?.message || "Reminder removed.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to remove reminder");
        } finally {
            setSaving(false);
        }
    };

    if (compact) {
        return (
            <div className="relative min-w-0" data-reminder-form>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {visibleReminders.map((reminder) => {
                        const status = reminderStatus(reminder);

                        return (
                            <span key={reminder.id} title={reminder.description || formatDateTime(reminder.remind_at)} className={cn("inline-flex max-w-full items-center gap-2 rounded-md border px-2 py-1 text-xs", status.cardClassName)}>
                                <div className="relative flex items-center gap-2">
                                <span className="min-w-0 truncate font-medium">{formatDateTime(reminder.remind_at)}</span>
                                <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] top-[-15px] right-0 font-medium absolute", status.className)}>{status.label}</span>
                                </div>
                                {canEdit ? (
                                    <>
                                        <button type="button" title="Edit reminder" className="text-slate-400 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} onClick={() => editReminder(reminder)}><Edit size={12} /></button>
                                        <button type="button" title="Remove reminder" className="text-slate-400 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} onClick={() => removeReminder(reminder)}><X size={12} /></button>
                                    </>
                                ) : null}
                            </span>
                        );
                    })}

                    {canEdit ? (
                        <button
                            type="button"
                            title="Add reminder"
                            className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 text-xs font-medium text-slate-500 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={saving}
                            onClick={() => setShowReminderForm(true)}
                        >
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-slate-300">+</span>
                            Add reminders
                        </button>
                    ) : null}
                </div>
                {showReminderForm ? (
                    <div className="absolute left-0 top-9 z-50 w-[min(380px,calc(100vw-3rem))]">
                        {reminderForm}
                    </div>
                ) : null}
            </div>
        );
    }

    return (
        <section className="border-t pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Bell size={16} />Reminders</h3>
                {canEdit && !showReminderForm ? (
                    <Button type="button" title="Add reminder" variant="outline" className="h-8 gap-1 px-2.5 text-xs" disabled={saving} onClick={() => setShowReminderForm(true)}>
                        <Plus size={14} /> Add
                    </Button>
                ) : null}
            </div>
            <div className="space-y-2">
                {visibleReminders.map((reminder) => {
                    const status = reminderStatus(reminder);

                    return (
                        <div key={reminder.id} className={cn("rounded border px-3 py-2 text-sm", status.cardClassName)}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="font-medium text-slate-700">{formatDateTime(reminder.remind_at)}</p>
                                        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", status.className)}>{status.label}</span>
                                    </div>
                                    <p className="mt-0.5 truncate text-xs text-slate-500">Notify: {reminderNotifyLabel(reminder, task, staffOptions)}</p>
                                </div>
                                {canEdit ? (
                                    <div className="flex shrink-0 items-center gap-1">
                                        <button type="button" title="Edit reminder" className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} onClick={() => editReminder(reminder)}><Edit size={14} /></button>
                                        <button type="button" title="Remove reminder" className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} onClick={() => removeReminder(reminder)}><X size={14} /></button>
                                    </div>
                                ) : null}
                            </div>
                            {reminder.description ? <p className="mt-2 whitespace-pre-line rounded bg-slate-50 px-2 py-1.5 text-xs leading-5 text-slate-600">{reminder.description}</p> : null}
                        </div>
                    );
                })}
                {items.length === 0 ? <p className="text-sm text-slate-400">No reminders.</p> : null}
                {canEdit && showReminderForm ? reminderForm : null}
            </div>
        </section>
    );
}
