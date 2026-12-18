import { useEffect, useState } from "react";
import { Check, ClipboardList, Edit, Plus, X } from "lucide-react";

import { Button } from "@backend/components/ui/button";
import { uniqueId } from "../../../utils/taskPageHelpers";

export default function TaskChecklistSection({
    autoOpenCreateKey = 0,
    canEdit,
    checklist,
    confirmModal,
    metadata,
    onCancelEmptySection,
    onSaveMetadata,
    resetKey,
    saving,
}) {
    const [checklistText, setChecklistText] = useState("");
    const [editingChecklistId, setEditingChecklistId] = useState("");
    const [editingChecklistText, setEditingChecklistText] = useState("");
    const [showChecklistForm, setShowChecklistForm] = useState(false);
    const completedChecklist = checklist.filter((item) => item.completed).length;
    const checklistTotal = checklist.length;

    useEffect(() => {
        setChecklistText("");
        setEditingChecklistId("");
        setEditingChecklistText("");
        setShowChecklistForm(false);
    }, [resetKey]);

    useEffect(() => {
        if (!autoOpenCreateKey || !canEdit) {
            return;
        }

        setChecklistText("");
        setEditingChecklistId("");
        setEditingChecklistText("");
        setShowChecklistForm(true);
    }, [autoOpenCreateKey, canEdit]);

    useEffect(() => {
        if (!showChecklistForm || checklistText.trim()) {
            return undefined;
        }

        const closeForm = (event) => {
            if (event.target.closest("[data-checklist-form]")) {
                return;
            }

            cancelChecklistForm();
        };

        document.addEventListener("mousedown", closeForm);

        return () => document.removeEventListener("mousedown", closeForm);
    }, [showChecklistForm, checklistText, checklist.length]);

    const cancelChecklistForm = () => {
        setChecklistText("");
        setShowChecklistForm(false);

        if (checklist.length === 0) {
            onCancelEmptySection?.();
        }
    };

    const addChecklistItem = () => {
        const title = checklistText.trim();
        if (!title) return;

        setChecklistText("");
        setShowChecklistForm(false);
        onSaveMetadata({
            ...metadata,
            checklist: [...checklist, { id: uniqueId("check"), title, completed: false, created_at: new Date().toISOString() }],
        }, "Checklist item added.");
    };

    const toggleChecklistItem = (item) => {
        onSaveMetadata({
            ...metadata,
            checklist: checklist.map((current) => current.id === item.id ? { ...current, completed: !current.completed } : current),
        }, "Checklist updated.");
    };

    const startEditChecklistItem = (item) => {
        setEditingChecklistId(item.id);
        setEditingChecklistText(item.title || "");
    };

    const cancelEditChecklistItem = () => {
        setEditingChecklistId("");
        setEditingChecklistText("");
    };

    const saveChecklistItem = async (item) => {
        const title = editingChecklistText.trim();
        if (!title) return;

        cancelEditChecklistItem();
        await onSaveMetadata({
            ...metadata,
            checklist: checklist.map((current) => current.id === item.id ? { ...current, title, updated_at: new Date().toISOString() } : current),
        }, "Checklist item updated.");
    };

    const removeChecklistItem = async (item) => {
        const confirmed = await confirmModal.configAlertModal({
            title: "Delete Checklist Item",
            message: "This checklist item will be removed from the task.",
            type: "danger",
            confirmText: "Delete",
            cancelText: "Cancel",
        });

        if (!confirmed) {
            return;
        }

        if (editingChecklistId === item.id) {
            cancelEditChecklistItem();
        }

        try {
            await onSaveMetadata({
                ...metadata,
                checklist: checklist.filter((current) => current.id !== item.id),
            }, "Checklist item removed.");
        } finally {
            confirmModal.handleAlertClose();
        }
    };

    return (
        <section className="border-t pt-4">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <ClipboardList size={16} />
                    Checklist ({checklistTotal})
                </h3>
                <div className="flex items-center gap-2">
                    {checklistTotal > 0 ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            {completedChecklist}/{checklistTotal} completed
                        </span>
                    ) : null}
                    {canEdit && !showChecklistForm ? (
                        <Button type="button" title="Add checklist item" variant="outline" className="h-8 gap-1 px-2.5 text-xs" disabled={saving} onClick={() => setShowChecklistForm(true)}>
                            <Plus size={14} />
                            Add
                        </Button>
                    ) : null}
                </div>
            </div>
            <div className="space-y-2">
                {checklist.map((item) => {
                    const isCompleted = Boolean(item.completed);

                    return (
                        <div key={item.id} className={`flex items-center gap-2 rounded border border-slate-100 px-3 py-2 transition-colors ${isCompleted ? "bg-emerald-50/45" : "bg-slate-50"}`}>
                            <input type="checkbox" className="rounded border-slate-300 accent-emerald-600 disabled:cursor-not-allowed disabled:opacity-60" checked={isCompleted} disabled={!canEdit || saving} onChange={() => toggleChecklistItem(item)} />
                            {editingChecklistId === item.id ? (
                                <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                                    <input
                                        className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700"
                                        value={editingChecklistText}
                                        autoFocus
                                        onChange={(event) => setEditingChecklistText(event.target.value)}
                                        onKeyDown={(event) => {
                                            if (event.key === "Enter") {
                                                event.preventDefault();
                                                saveChecklistItem(item);
                                            }

                                            if (event.key === "Escape") {
                                                cancelEditChecklistItem();
                                            }
                                        }}
                                    />
                                    <div className="flex shrink-0 gap-1">
                                        <Button type="button" title="Save checklist item" size="icon-sm" disabled={saving || !editingChecklistText.trim()} onClick={() => saveChecklistItem(item)}>
                                            <Check size={15} />
                                        </Button>
                                        <Button type="button" title="Cancel checklist edit" size="icon-sm" variant="outline" disabled={saving} onClick={cancelEditChecklistItem}>
                                            <X size={15} />
                                        </Button>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    <span className={isCompleted ? "min-w-0 flex-1 text-sm text-slate-400 line-through" : "min-w-0 flex-1 text-sm text-slate-700"}>{item.title}</span>
                                    {canEdit ? <button type="button" title="Edit checklist item" className="text-slate-400 hover:text-sky-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} onClick={() => startEditChecklistItem(item)}><Edit size={14} /></button> : null}
                                </>
                            )}
                            {canEdit && editingChecklistId !== item.id ? <button type="button" title="Remove checklist item" className="text-slate-400 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60" disabled={saving} onClick={() => removeChecklistItem(item)}><X size={14} /></button> : null}
                        </div>
                    );
                })}
                {checklist.length === 0 ? <p className="rounded border border-dashed border-slate-200 px-3 py-4 text-sm text-slate-400">No checklist items yet.</p> : null}
                {canEdit && showChecklistForm ? (
                    <div className="flex gap-2 rounded-md border border-slate-100 bg-slate-50 p-2" data-checklist-form>
                        <input
                            autoFocus
                            className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
                            value={checklistText}
                            placeholder="Type to add a checklist item..."
                            onChange={(event) => setChecklistText(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                    addChecklistItem();
                                }

                                if (event.key === "Escape") {
                                    cancelChecklistForm();
                                }
                            }}
                        />
                        <Button type="button" title="Save checklist item" disabled={saving || !checklistText.trim()} onClick={addChecklistItem}>Save</Button>
                        <Button type="button" title="Cancel checklist item" variant="outline" disabled={saving} onClick={cancelChecklistForm}>Cancel</Button>
                    </div>
                ) : null}
            </div>
        </section>
    );
}
