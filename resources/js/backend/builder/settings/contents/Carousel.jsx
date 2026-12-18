import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, GripVertical, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import DynamicIcon from '@backend/helpers/DynamicIcon';
import { IconManager } from '@backend/modal/IconManager';
import MediaManagerModal from '@backend/modal/media/MediaManagerModal';

const createItem = (index = 0) => ({
    id: `carousel-item-${Date.now()}-${index}`,
    mediaType: 'icon',
    image: '',
    alt: '',
    icon: 'Sparkles',
    eyebrow: '',
    title: `Carousel item ${index + 1}`,
    description: '',
    linkValue: '',
    openInNewTab: false,
});

const itemId = (item, index) => String(item?.id || `carousel-item-${index}`);

export default function Carousel({ section, handleContentChange }) {
    const content = section?.content || {};
    const items = useMemo(() => (Array.isArray(content?.items) ? content.items : []), [content?.items]);
    const [openIndex, setOpenIndex] = useState(0);
    const [mediaIndex, setMediaIndex] = useState(-1);
    const [iconIndex, setIconIndex] = useState(-1);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const replaceItems = (next) => handleContentChange('items', next);
    const updateItem = (index, key, value) => {
        replaceItems(items.map((item, itemIndex) => (
            itemIndex === index ? { ...item, [key]: value } : item
        )));
    };

    const addItem = () => {
        const next = [...items, createItem(items.length)];
        replaceItems(next);
        setOpenIndex(next.length - 1);
    };

    const removeItem = (index) => {
        const next = items.filter((_, itemIndex) => itemIndex !== index);
        replaceItems(next);
        setOpenIndex((current) => Math.min(current, next.length - 1));
    };

    const handleDragEnd = ({ active, over }) => {
        if (!over || active.id === over.id) return;
        const oldIndex = items.findIndex((item, index) => itemId(item, index) === active.id);
        const newIndex = items.findIndex((item, index) => itemId(item, index) === over.id);
        if (oldIndex < 0 || newIndex < 0) return;
        replaceItems(arrayMove(items, oldIndex, newIndex));
        setOpenIndex(newIndex);
    };

    return (
        <div className="space-y-3">
            <label className="block">
                <span className="mb-1 block text-xs font-medium text-gray-600">Carousel Label</span>
                <input
                    type="text"
                    value={content?.ariaLabel || ''}
                    onChange={(event) => handleContentChange('ariaLabel', event.target.value)}
                    placeholder="Featured products"
                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                />
            </label>

            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                <SortableContext items={items.map(itemId)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2">
                        {items.map((item, index) => {
                            const expanded = openIndex === index;

                            return (
                                <SortableItem key={itemId(item, index)} id={itemId(item, index)}>
                                    {(dragHandleProps) => (
                                        <div className="overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                                            <div className="flex items-center gap-2 px-2 py-2">
                                                <button type="button" title="Drag to reorder" className="rounded p-1 text-gray-400 hover:bg-gray-200" {...dragHandleProps}>
                                                    <GripVertical className="h-4 w-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setOpenIndex(expanded ? -1 : index)}
                                                    className="flex min-w-0 flex-1 items-center justify-between text-left"
                                                >
                                                    <span className="truncate text-sm font-medium text-gray-700">{item?.title || `Item ${index + 1}`}</span>
                                                    {expanded ? <ChevronUp className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
                                                </button>
                                                <button type="button" title="Delete item" onClick={() => removeItem(index)} className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600">
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>

                                            {expanded ? (
                                                <div className="space-y-3 border-t border-gray-200 bg-white p-3">
                                                    <label className="block">
                                                        <span className="mb-1 block text-xs text-gray-600">Media Type</span>
                                                        <select value={item?.mediaType || 'icon'} onChange={(event) => updateItem(index, 'mediaType', event.target.value)} className="w-full rounded border border-gray-300 px-2 py-2 text-sm">
                                                            <option value="icon">Icon</option>
                                                            <option value="image">Image</option>
                                                            <option value="image-icon">Image + Icon</option>
                                                        </select>
                                                    </label>

                                                    {['icon', 'image-icon'].includes(item?.mediaType || 'icon') ? (
                                                        <button type="button" onClick={() => setIconIndex(index)} className="flex w-full items-center justify-between rounded border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
                                                            <span className="flex items-center gap-2"><DynamicIcon name={item?.icon || 'Sparkles'} size={18} />{item?.icon || 'Sparkles'}</span>
                                                            <span className="text-xs font-semibold text-blue-600">Choose Icon</span>
                                                        </button>
                                                    ) : null}

                                                    {['image', 'image-icon'].includes(item?.mediaType || 'icon') ? (
                                                        <div className="space-y-2">
                                                            {item?.image ? (
                                                                <div className="overflow-hidden rounded border border-gray-200">
                                                                    <img src={item.image} alt={item?.alt || ''} className="h-28 w-full object-cover" />
                                                                    <div className="flex justify-end gap-2 p-2">
                                                                        <button type="button" onClick={() => setMediaIndex(index)} className="text-xs font-semibold text-blue-600">Change</button>
                                                                        <button type="button" onClick={() => updateItem(index, 'image', '')} className="text-xs font-semibold text-red-600">Remove</button>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <button type="button" onClick={() => setMediaIndex(index)} className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-gray-300 bg-gray-50 px-3 py-4 text-sm text-gray-700">
                                                                    <ImagePlus className="h-4 w-4" /> Select Image
                                                                </button>
                                                            )}
                                                            <input type="text" value={item?.alt || ''} onChange={(event) => updateItem(index, 'alt', event.target.value)} placeholder="Image alt text" className="w-full rounded border border-gray-300 px-3 py-2 text-sm" />
                                                        </div>
                                                    ) : null}

                                                    <input type="text" value={item?.eyebrow || ''} onChange={(event) => updateItem(index, 'eyebrow', event.target.value)} placeholder="Sub title / top label (optional)" className="w-full rounded border border-gray-300 px-3 py-2 text-sm" />
                                                    <input type="text" value={item?.title || ''} onChange={(event) => updateItem(index, 'title', event.target.value)} placeholder="Title" className="w-full rounded border border-gray-300 px-3 py-2 text-sm" />
                                                    <textarea rows={3} value={item?.description || ''} onChange={(event) => updateItem(index, 'description', event.target.value)} placeholder="Description / secondary text (optional)" className="w-full rounded border border-gray-300 px-3 py-2 text-sm" />

                                                    <div className="rounded-lg border border-gray-200 bg-gray-50 p-2.5">
                                                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Item Link</p>
                                                        <input type="text" value={item?.linkValue || ''} onChange={(event) => updateItem(index, 'linkValue', event.target.value)} placeholder="https://example.com or /page" className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-gray-600">
                                                            <label className="flex items-center gap-2"><input type="checkbox" checked={item?.openInNewTab === true} onChange={(event) => updateItem(index, 'openInNewTab', event.target.checked)} />Open in new tab</label>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : null}
                                        </div>
                                    )}
                                </SortableItem>
                            );
                        })}
                    </div>
                </SortableContext>
            </DndContext>

            <button type="button" onClick={addItem} className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                <Plus className="h-4 w-4" /> Add Carousel Item
            </button>

            <MediaManagerModal
                isOpen={mediaIndex >= 0}
                onClose={() => setMediaIndex(-1)}
                onSelect={(imageUrl) => {
                    if (mediaIndex < 0 || !imageUrl) return;
                    updateItem(mediaIndex, 'image', imageUrl);
                    setMediaIndex(-1);
                }}
                multiSelect={false}
                multiUpload={false}
            />
            <IconManager
                isOpen={iconIndex >= 0}
                onClose={() => setIconIndex(-1)}
                onSelect={(iconName) => {
                    if (iconIndex < 0) return;
                    updateItem(iconIndex, 'icon', String(iconName || 'Sparkles'));
                    setIconIndex(-1);
                }}
                selectedIconName={iconIndex >= 0 ? String(items[iconIndex]?.icon || 'Sparkles') : 'Sparkles'}
            />
        </div>
    );
}

function SortableItem({ id, children }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.75 : 1 }}
            className={isDragging ? 'rounded-lg ring-1 ring-blue-400' : ''}
        >
            {children({ ...attributes, ...listeners })}
        </div>
    );
}
