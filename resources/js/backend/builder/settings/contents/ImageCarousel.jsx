import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, GripVertical, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import MediaManagerModal from '@backend/modal/media/MediaManagerModal';

const createItem = (index = 0) => ({
    imageSource: 'url',
    image: '',
    alt: `Carousel image ${index + 1}`,
    caption: '',
});

export default function ImageCarousel({ section, handleContentChange }) {
    const [openIndex, setOpenIndex] = useState(0);
    const [pickerIndex, setPickerIndex] = useState(-1);

    const content = section?.content || {};
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
    const images = useMemo(() => (Array.isArray(content?.images) ? content.images : []), [content?.images]);

    const updateImages = (next) => handleContentChange('images', next);

    const updateImage = (index, key, value) => {
        const next = [...images];
        next[index] = { ...next[index], [key]: value };
        updateImages(next);
    };

    const addImage = () => {
        const next = [...images, createItem(images.length)];
        updateImages(next);
        setOpenIndex(next.length - 1);
    };

    const removeImage = (index) => {
        const next = [...images];
        next.splice(index, 1);
        updateImages(next);
        if (openIndex >= next.length) {
            setOpenIndex(Math.max(0, next.length - 1));
        }
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = Number(String(active.id).replace('carousel-image-', ''));
        const newIndex = Number(String(over.id).replace('carousel-image-', ''));
        if (Number.isNaN(oldIndex) || Number.isNaN(newIndex)) return;

        const next = arrayMove(images, oldIndex, newIndex);
        updateImages(next);
        setOpenIndex((prev) => {
            if (prev === oldIndex) return newIndex;
            if (oldIndex < prev && prev <= newIndex) return prev - 1;
            if (newIndex <= prev && prev < oldIndex) return prev + 1;
            return prev;
        });
    };

    return (
        <div className="space-y-3">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                        <SortableContext items={images.map((_, index) => `carousel-image-${index}`)} strategy={verticalListSortingStrategy}>
                            <div className="space-y-3">
                                {images.map((item, index) => {
                    const expanded = openIndex === index;

                    return (
                        <SortableCarouselItem key={`carousel-image-${index}`} id={`carousel-image-${index}`}>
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
                                    <span className="text-sm font-medium text-gray-700">{item?.alt || `Image ${index + 1}`}</span>
                                    {expanded ? <ChevronUp className="h-4 w-4 text-gray-500" /> : <ChevronDown className="h-4 w-4 text-gray-500" />}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => removeImage(index)}
                                    className="rounded p-1 text-gray-500 hover:bg-red-100 hover:text-red-600"
                                    title="Delete"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </div>

                            {expanded ? (
                                <div className="space-y-3 border-t border-gray-200 bg-white px-3 py-3">
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-600">Image Source</label>
                                        <select
                                            value={item?.imageSource || 'url'}
                                            onChange={(e) => updateImage(index, 'imageSource', e.target.value)}
                                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                        >
                                            <option value="url">URL</option>
                                            <option value="upload">Upload / Media Library</option>
                                        </select>
                                    </div>

                                    {(item?.imageSource || 'url') === 'url' ? (
                                        <div>
                                            <label className="mb-1 block text-xs text-gray-600">Image URL</label>
                                            <input
                                                type="url"
                                                value={item?.image || item?.url || ''}
                                                onChange={(e) => updateImage(index, 'image', e.target.value)}
                                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                placeholder="https://..."
                                            />
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            <label className="mb-1 block text-xs text-gray-600">Image</label>

                                            {(item?.image || item?.url) ? (
                                                <div className="overflow-hidden rounded border border-gray-200">
                                                    <img src={item?.image || item?.url} alt={`carousel-${index + 1}`} className="h-28 w-full object-cover" />
                                                    <div className="flex items-center justify-end gap-2 bg-white p-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setPickerIndex(index)}
                                                            className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700"
                                                        >
                                                            Change
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => updateImage(index, 'image', '')}
                                                            className="rounded border border-red-200 px-2 py-1 text-xs text-red-600"
                                                        >
                                                            <Trash2 className="mr-1 inline h-3.5 w-3.5" />
                                                            Remove
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => setPickerIndex(index)}
                                                    className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-gray-300 bg-gray-50 px-3 py-4 text-sm text-gray-700"
                                                >
                                                    <ImagePlus className="h-4 w-4" />
                                                    Select Image
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    <div>
                                        <label className="mb-1 block text-xs text-gray-600">Alt Text</label>
                                        <input
                                            type="text"
                                            value={item?.alt || ''}
                                            onChange={(e) => updateImage(index, 'alt', e.target.value)}
                                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                        />
                                    </div>

                                    <div>
                                        <label className="mb-1 block text-xs text-gray-600">Caption</label>
                                        <input
                                            type="text"
                                            value={item?.caption || ''}
                                            onChange={(e) => updateImage(index, 'caption', e.target.value)}
                                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                </div>
                            ) : null}
                                </div>
                            )}
                        </SortableCarouselItem>
                    );
                })
                                }
                            </div>
                        </SortableContext>
            </DndContext>

            <button
                type="button"
                onClick={addImage}
                className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
                <Plus className="h-4 w-4" />
                Add Image
            </button>

            <MediaManagerModal
                isOpen={pickerIndex >= 0}
                onClose={() => setPickerIndex(-1)}
                onSelect={(imageUrl) => {
                    if (pickerIndex < 0) return;
                    if (!imageUrl) return;

                    const next = [...images];
                    next[pickerIndex] = {
                        ...next[pickerIndex],
                        image: imageUrl,
                        imageSource: 'upload',
                    };
                    updateImages(next);
                    setPickerIndex(-1);
                }}
                multiSelect={false}
                multiUpload={false}
            />
        </div>
    );
}

function SortableCarouselItem({ id, children }) {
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
