import {
    DndContext,
    closestCenter,
    MouseSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    SortableContext,
    verticalListSortingStrategy,
    useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import DynamicIcon from '@backend/helpers/DynamicIcon';
import { IconManager } from '@backend/modal/IconManager';

export default function Features({ section, handleContentChange, addNestedItem, updateNestedField, removeNestedItem, handleItemSorting }) {
    const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { delay: 4, tolerance: 5 } }));
    const features = Array.isArray(section?.content?.features) ? section.content.features : [];

    return (
        <>
            <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Section Title</label>
                <input
                    type="text"
                    value={section.content?.title || ''}
                    onChange={(e) => handleContentChange('title', e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-blue-500"
                />
            </div>
            <br />

            <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={(event) => handleItemSorting(event, 'features', features)}
            >
                <SortableContext
                    items={features.map((_, i) => i)}
                    strategy={verticalListSortingStrategy}
                >
                    {features.map((feature, index) => (
                        <NestedSection
                            key={index}
                            id={index}
                            feature={feature}
                            removeNestedItem={removeNestedItem}
                            updateNestedField={updateNestedField}
                        />
                    ))}
                </SortableContext>
            </DndContext>

            <button
                type="button"
                className="mt-1 w-35 cursor-pointer rounded-2xl px-1.5 py-1.5 text-xs text-blue-600 outline-1 outline-blue-600 hover:bg-blue-600 hover:text-white"
                onClick={() => addNestedItem('features', { icon: 'Sparkles', title: 'Title', description: 'Write Details' })}
            >
                + Add Feature
            </button>
        </>
    );
}

function NestedSection({ id, feature, removeNestedItem, updateNestedField }) {
    const [isIconModalOpen, setIsIconModalOpen] = useState(false);
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.7 : 1,
    };

    const iconName = String(feature?.icon || 'Sparkles');
    const hasIcon = Boolean(String(feature?.icon || '').trim());
    const iconPreview = useMemo(() => (hasIcon ? iconName : 'Circle'), [hasIcon, iconName]);

    return (
        <>
            <div ref={setNodeRef} style={style}>
                <div>
                    <button
                        type="button"
                        {...listeners}
                        {...attributes}
                        className="cursor-move p-2 shadow-lg hover:bg-gray-100"
                        title="Drag to reorder"
                    >
                        <GripVertical className="h-4 w-4 text-gray-600" />
                    </button>

                    <button
                        type="button"
                        onClick={() => removeNestedItem('features', id)}
                        className="rounded bg-white p-2 shadow-lg hover:bg-red-50"
                        title="Delete"
                    >
                        <Trash2 className="h-4 w-4 text-red-600" />
                    </button>
                </div>
                <div style={{ border: '1px solid #cccc', padding: '10px', margin: '10px 0' }}>
                    <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Card Title</label>
                        <input
                            type="text"
                            value={feature.title || ''}
                            onChange={(e) => updateNestedField('features', id, 'title', e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Card Details</label>
                        <input
                            type="text"
                            value={feature.description || ''}
                            onChange={(e) => updateNestedField('features', id, 'description', e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    <div className="mt-3 rounded border border-gray-200 p-3">
                        <label className="mb-2 block text-sm font-medium text-gray-700">Icon</label>

                        <div className="mb-2 flex items-center justify-between rounded border border-gray-200 bg-gray-50 px-3 py-2">
                            <div className="flex items-center gap-2">
                                <DynamicIcon name={iconPreview} size={18} />
                                <span className="text-sm text-gray-700">{hasIcon ? iconName : 'No icon selected'}</span>
                            </div>
                            {hasIcon ? (
                                <button
                                    type="button"
                                    onClick={() => updateNestedField('features', id, 'icon', '')}
                                    className="text-xs text-red-600 hover:underline"
                                >
                                    Clear
                                </button>
                            ) : null}
                        </div>

                        <button
                            type="button"
                            onClick={() => setIsIconModalOpen(true)}
                            className="rounded border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                            Choose Icon
                        </button>
                    </div>
                </div>
            </div>

            <IconManager
                isOpen={isIconModalOpen}
                onClose={() => setIsIconModalOpen(false)}
                onSelect={(selectedIconName) => updateNestedField('features', id, 'icon', String(selectedIconName || 'Heart'))}
                selectedIconName={iconName}
            />
        </>
    );
}
