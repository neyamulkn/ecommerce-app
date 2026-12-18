import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@backend/components/ui/button";
import { toastNotify } from "@backend/utils/toast";

const inputClass = "w-full rounded border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500";

const emptyForm = { question: "", answer: "", status: true, sort_order: 0 };

function SortableFaqItem({ faq, onEdit, onDelete }) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: faq.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.75 : 1,
    };

    return (
        <div ref={setNodeRef} style={style} className="flex items-start gap-3 bg-white p-3">
            <button
                type="button"
                className="mt-1 cursor-grab rounded border bg-slate-50 p-1.5 text-slate-400 hover:text-slate-700 active:cursor-grabbing"
                title="Drag to reorder"
                {...attributes}
                {...listeners}
            >
                <GripVertical size={16} />
            </button>
            <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-800">{faq.question}</div>
                <div className="mt-1 whitespace-pre-wrap text-sm text-slate-500">{faq.answer}</div>
            </div>
            <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" onClick={() => onEdit(faq)}>Edit</Button>
                <Button type="button" variant="outline" onClick={() => onDelete(faq)}><Trash2 size={15} /></Button>
            </div>
        </div>
    );
}

export default function FaqManager({
    title = "FAQs",
    service,
    entityId,
    emptyText = "No FAQs added yet.",
}) {
    const [faqs, setFaqs] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const faqIds = useMemo(() => faqs.map((faq) => faq.id), [faqs]);

    const fetchFaqs = async () => {
        const response = await service.list(entityId);
        setFaqs(response.data?.data || []);
    };

    useEffect(() => {
        if (!entityId) return;

        fetchFaqs().catch(() => toastNotify.error("Failed to load FAQs"));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [entityId]);

    const resetForm = () => {
        setForm(emptyForm);
        setEditingId(null);
        setErrors({});
    };

    const faqPayload = () => ({
        question: String(form.question || "").trim(),
        answer: String(form.answer || "").trim(),
        status: Boolean(form.status),
        sort_order: form.sort_order === "" ? 0 : Number(form.sort_order || 0),
    });

    const fieldError = (name) => {
        const error = errors[name];

        if (Array.isArray(error)) return error[0];
        return error || null;
    };

    const saveFaq = async () => {
        setSaving(true);
        setErrors({});

        try {
            const payload = faqPayload();

            if (editingId) {
                await service.update(entityId, editingId, payload);
            } else {
                await service.create(entityId, payload);
            }

            resetForm();
            await fetchFaqs();
            toastNotify.success("FAQ saved");
        } catch (error) {
            if (error.response?.data?.errors) {
                setErrors(error.response.data.errors);
            }

            toastNotify.error(error.response?.data?.message || "FAQ save failed");
        } finally {
            setSaving(false);
        }
    };

    const deleteFaq = async (faq) => {
        if (!confirm("Delete this FAQ?")) return;

        try {
            await service.destroy(entityId, faq.id);
            await fetchFaqs();
            toastNotify.success("FAQ deleted");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "FAQ delete failed");
        }
    };

    const editFaq = (faq) => {
        setEditingId(faq.id);
        setForm({
            question: faq.question || "",
            answer: faq.answer || "",
            status: faq.status !== false,
            sort_order: faq.sort_order ?? 0,
        });
        setErrors({});
    };

    const reorderFaqs = async (orderedFaqs) => {
        const items = orderedFaqs.map((faq, index) => ({
            id: faq.id,
            sort_order: index + 1,
        }));

        if (typeof service.reorder === "function") {
            await service.reorder(entityId, items);
            return;
        }

        await Promise.all(orderedFaqs.map((faq, index) => service.update(entityId, faq.id, {
            question: faq.question,
            answer: faq.answer,
            status: faq.status !== false,
            sort_order: index + 1,
        })));
    };

    const handleDragEnd = async ({ active, over }) => {
        if (!over || active.id === over.id) return;

        const oldIndex = faqs.findIndex((faq) => faq.id === active.id);
        const newIndex = faqs.findIndex((faq) => faq.id === over.id);

        if (oldIndex < 0 || newIndex < 0) return;

        const previous = faqs;
        const next = arrayMove(faqs, oldIndex, newIndex).map((faq, index) => ({
            ...faq,
            sort_order: index + 1,
        }));

        setFaqs(next);

        try {
            await reorderFaqs(next);
            toastNotify.success("FAQ order updated");
        } catch (error) {
            setFaqs(previous);
            toastNotify.error(error.response?.data?.message || "FAQ reorder failed");
        }
    };

    return (
        <div className="rounded border bg-white p-4 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold">{title}</h2>

            <div className="space-y-3">
                <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Question</label>
                    <input
                        className={inputClass}
                        value={form.question}
                        onChange={(event) => setForm({ ...form, question: event.target.value })}
                        placeholder="Question"
                    />
                    {fieldError("question") ? <p className="mt-1 text-xs text-red-600">{fieldError("question")}</p> : null}
                </div>
                <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Answer</label>
                    <textarea
                        className={inputClass}
                        rows={4}
                        value={form.answer}
                        onChange={(event) => setForm({ ...form, answer: event.target.value })}
                        placeholder="Answer"
                    />
                    {fieldError("answer") ? <p className="mt-1 text-xs text-red-600">{fieldError("answer")}</p> : null}
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button type="button" onClick={saveFaq} disabled={saving} className="gap-2">
                        <Plus size={16} />{saving ? "Saving..." : editingId ? "Update FAQ" : "Add FAQ"}
                    </Button>
                    {editingId ? <Button type="button" variant="outline" onClick={resetForm}>Cancel edit</Button> : null}
                </div>
            </div>

            <div className="mt-4 divide-y rounded border">
                {faqs.length ? (
                    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={handleDragEnd}>
                        <SortableContext items={faqIds} strategy={verticalListSortingStrategy}>
                            {faqs.map((faq) => (
                                <SortableFaqItem key={faq.id} faq={faq} onEdit={editFaq} onDelete={deleteFaq} />
                            ))}
                        </SortableContext>
                    </DndContext>
                ) : (
                    <div className="p-4 text-sm text-slate-500">{emptyText}</div>
                )}
            </div>
        </div>
    );
}
