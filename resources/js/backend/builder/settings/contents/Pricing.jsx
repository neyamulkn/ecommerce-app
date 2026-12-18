import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

const createPlan = (index = 0) => ({
    name: `Plan ${index + 1}`,
    price: index === 0 ? 19 : (index === 1 ? 49 : 99),
    period: 'month',
    description: 'Perfect for growing teams and businesses.',
    featuresRaw: 'Feature one\nFeature two\nFeature three',
    buttonText: 'Get Started',
    buttonLink: '#',
    isFeatured: index === 1,
});

export default function Pricing({ section, handleContentChange }) {
    const content = section?.content || {};
    const [openIndex, setOpenIndex] = useState(0);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const plans = useMemo(() => {
        const list = content?.plans;
        return Array.isArray(list) ? list : [];
    }, [content?.plans]);

    const updatePlans = (next) => handleContentChange('plans', next);

    const updatePlan = (index, key, value) => {
        const next = [...plans];
        next[index] = { ...next[index], [key]: value };
        updatePlans(next);
    };

    const addPlan = () => {
        const next = [...plans, createPlan(plans.length)];
        updatePlans(next);
        setOpenIndex(next.length - 1);
    };

    const removePlan = (index) => {
        const next = [...plans];
        next.splice(index, 1);
        updatePlans(next);
        if (openIndex >= next.length) setOpenIndex(Math.max(0, next.length - 1));
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = Number(String(active.id).replace('pricing-plan-', ''));
        const newIndex = Number(String(over.id).replace('pricing-plan-', ''));
        if (Number.isNaN(oldIndex) || Number.isNaN(newIndex)) return;

        const next = arrayMove(plans, oldIndex, newIndex);
        updatePlans(next);
        setOpenIndex((prev) => {
            if (prev === oldIndex) return newIndex;
            if (oldIndex < prev && prev <= newIndex) return prev - 1;
            if (newIndex <= prev && prev < oldIndex) return prev + 1;
            return prev;
        });
    };

    return (
        <div className="space-y-3">
            <div className="space-y-3 rounded border border-gray-200 bg-white p-3">
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Title</label>
                    <input
                        type="text"
                        value={content?.title || ''}
                        onChange={(e) => handleContentChange('title', e.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    />
                </div>

                <div>
                    <label className="mb-1 block text-xs text-gray-600">Subtitle</label>
                    <textarea
                        rows={2}
                        value={content?.subtitle || ''}
                        onChange={(e) => handleContentChange('subtitle', e.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                    />
                </div>
            </div>

            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext
                    items={plans.map((_, index) => `pricing-plan-${index}`)}
                    strategy={verticalListSortingStrategy}
                >
                    <div className="space-y-3">
                        {plans.map((plan, index) => {
                            const expanded = openIndex === index;

                            return (
                                <SortablePricingPlanItem key={`pricing-plan-${index}`} id={`pricing-plan-${index}`}>
                                    {(handleProps) => (
                                        <div className="rounded border border-gray-200 bg-gray-50">
                                                <div className="flex items-center justify-between gap-2 px-3 py-2">
                                                    <button
                                                        type="button"
                                                        className="rounded p-1 text-gray-500 hover:bg-gray-200"
                                                        title="Drag to reorder"
                                                        {...handleProps}
                                                    >
                                                        <GripVertical className="h-4 w-4" />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenIndex(expanded ? -1 : index)}
                                                        className="flex flex-1 items-center justify-between text-left"
                                                    >
                                                        <span className="text-sm font-medium text-gray-700">{plan?.name || `Plan ${index + 1}`}</span>
                                                        {expanded ? <ChevronUp className="h-4 w-4 text-gray-500" /> : <ChevronDown className="h-4 w-4 text-gray-500" />}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => removePlan(index)}
                                                        className="rounded p-1 text-gray-500 hover:bg-red-100 hover:text-red-600"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </div>

                                                {expanded ? (
                                                    <div className="space-y-3 border-t border-gray-200 bg-white px-3 py-3">
                                                        <div className="grid grid-cols-2 gap-2">
                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">Plan Name</label>
                                                                <input
                                                                    type="text"
                                                                    value={plan?.name || ''}
                                                                    onChange={(e) => updatePlan(index, 'name', e.target.value)}
                                                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">Price</label>
                                                                <input
                                                                    type="number"
                                                                    min={0}
                                                                    value={Number(plan?.price || 0)}
                                                                    onChange={(e) => updatePlan(index, 'price', Number(e.target.value || 0))}
                                                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div className="grid grid-cols-2 gap-2">
                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">Period</label>
                                                                <input
                                                                    type="text"
                                                                    value={plan?.period || 'month'}
                                                                    onChange={(e) => updatePlan(index, 'period', e.target.value)}
                                                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                    placeholder="month"
                                                                />
                                                            </div>
                                                            <div>
                                                                <label className="mb-1 block text-xs text-gray-600">Button Text</label>
                                                                <input
                                                                    type="text"
                                                                    value={plan?.buttonText || ''}
                                                                    onChange={(e) => updatePlan(index, 'buttonText', e.target.value)}
                                                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                />
                                                            </div>
                                                        </div>

                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">Description</label>
                                                            <textarea
                                                                rows={2}
                                                                value={plan?.description || ''}
                                                                onChange={(e) => updatePlan(index, 'description', e.target.value)}
                                                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">Features (one per line)</label>
                                                            <textarea
                                                                rows={4}
                                                                value={plan?.featuresRaw || ''}
                                                                onChange={(e) => updatePlan(index, 'featuresRaw', e.target.value)}
                                                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">Button Link</label>
                                                            <input
                                                                type="url"
                                                                value={plan?.buttonLink || ''}
                                                                onChange={(e) => updatePlan(index, 'buttonLink', e.target.value)}
                                                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                                placeholder="https://..."
                                                            />
                                                        </div>

                                                        <label className="flex items-center gap-2 text-sm text-gray-700">
                                                            <input
                                                                type="checkbox"
                                                                checked={Boolean(plan?.isFeatured)}
                                                                onChange={(e) => updatePlan(index, 'isFeatured', e.target.checked)}
                                                            />
                                                            Mark as featured
                                                        </label>
                                                    </div>
                                                ) : null}
                                        </div>
                                    )}
                                </SortablePricingPlanItem>
                            );
                        })}
                    </div>
                </SortableContext>
            </DndContext>

            <button
                type="button"
                onClick={addPlan}
                className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
                <Plus className="h-4 w-4" />
                Add Plan
            </button>
        </div>
    );
}

function SortablePricingPlanItem({ id, children }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.85 : 1,
    };

    return (
        <div ref={setNodeRef} style={style} className={isDragging ? 'ring-1 ring-blue-400 rounded' : ''}>
            {children({ ...attributes, ...listeners })}
        </div>
    );
}
