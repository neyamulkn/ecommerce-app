import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, Copy, GripVertical, Plus, Star, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import { makeBuilderId } from '@backend/builder/canvas/utils/builderFactory';
import DynamicIcon from '@backend/helpers/DynamicIcon';
import { IconManager } from '@backend/modal/IconManager';

import { useCollapse } from '../controls/CollapseContext';
import ColorControl from '../controls/ColorControl';
import ImageIconControl from '../controls/ImageIconControl';
import CardsCategoryFilter from './components/CardsCategoryFilter';

const isSupportedCardLink = (value) => {
    const link = String(value || '').trim();
    return !link || /^(#|\/|https?:\/\/|mailto:|tel:)/i.test(link);
};

function createItem(index = 0) {
    return {
        id: makeBuilderId('card'),
        title: `Feature ${index + 1}`,
        description: 'Describe what this interaction block should communicate.',
        imageSource: 'icon',
        image: 'Sparkles',
        badge: '',
        time: '',
        featured: false,
        buttonText: 'Learn More',
        buttonLink: '#',
        openInNewTab: false,
        customFields: [],
    };
}

export default function Cards({ section, handleContentChange, onTabChange }) {
    const content = section?.content || {};
    const cardLinkMode = section?.settings?.cards?.cardLinkMode || 'button';
    const { setGroupOpen } = useCollapse();
    const [openIndex, setOpenIndex] = useState(0);
    const [isListIconPickerOpen, setIsListIconPickerOpen] = useState(false);

    const title = String(content?.title || '');
    const subtitle = String(content?.subtitle || '');
    const eyebrow = String(content?.eyebrow || '');
    const descriptionFormat = String(content?.descriptionFormat || 'text');
    const descriptionListIcon = String(content?.descriptionListIcon || 'Check');
    const descriptionListIconColor = String(content?.descriptionListIconColor || '#16a34a');
    const descriptionListIconSize = Number(content?.descriptionListIconSize || 16);

    const items = useMemo(() => (Array.isArray(content?.items) ? content.items : []), [content?.items]);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const updateItem = (index, key, value) => {
        const next = items.map((item, idx) => (idx === index ? { ...item, [key]: value } : item));
        handleContentChange('items', next);
    };

    const addCustomField = (index) => {
        const next = items.map((item, idx) => {
            if (idx !== index) return item;
            const current = Array.isArray(item?.customFields) ? item.customFields : [];
            return {
                ...item,
                customFields: [...current, { label: '', value: '' }],
            };
        });
        handleContentChange('items', next);
    };

    const updateCustomField = (itemIndex, fieldIndex, key, value) => {
        const next = items.map((item, idx) => {
            if (idx !== itemIndex) return item;
            const current = Array.isArray(item?.customFields) ? item.customFields : [];
            const updated = current.map((field, fIdx) => (fIdx === fieldIndex ? { ...field, [key]: value } : field));
            return { ...item, customFields: updated };
        });
        handleContentChange('items', next);
    };

    const removeCustomField = (itemIndex, fieldIndex) => {
        const next = items.map((item, idx) => {
            if (idx !== itemIndex) return item;
            const current = Array.isArray(item?.customFields) ? item.customFields : [];
            return {
                ...item,
                customFields: current.filter((_, fIdx) => fIdx !== fieldIndex),
            };
        });
        handleContentChange('items', next);
    };

    const addItem = () => {
        const next = [...items, createItem(items.length)];
        handleContentChange('items', next);
        setOpenIndex(next.length - 1);
    };

    const duplicateItem = (index) => {
        const source = items[index] || createItem(index);
        const duplicate = {
            ...source,
            id: makeBuilderId('card'),
            title: source?.title ? `${source.title} Copy` : `Item ${index + 2}`,
            customFields: Array.isArray(source?.customFields)
                ? source.customFields.map((field) => ({ ...field }))
                : [],
        };
        const next = [...items.slice(0, index + 1), duplicate, ...items.slice(index + 1)];
        handleContentChange('items', next);
        setOpenIndex(index + 1);
    };

    const removeItem = (index) => {
        const removedId = items[index]?.id;
        if (removedId && Array.isArray(content.categories)) {
            handleContentChange('categories', content.categories.map((category) => ({ ...category, cardIds: (category.cardIds || []).filter((id) => String(id) !== String(removedId)) })));
        }
        const next = items.filter((_, idx) => idx !== index);
        handleContentChange('items', next);
        setOpenIndex((prev) => {
            if (next.length === 0) return -1;
            if (prev === index) return Math.min(index, next.length - 1);
            if (prev > index) return prev - 1;
            return prev;
        });
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = Number(String(active.id).replace('ai-item-', ''));
        const newIndex = Number(String(over.id).replace('ai-item-', ''));
        if (Number.isNaN(oldIndex) || Number.isNaN(newIndex)) return;

        handleContentChange('items', arrayMove(items, oldIndex, newIndex));
        setOpenIndex((prev) => {
            if (prev === oldIndex) return newIndex;
            if (oldIndex < prev && prev <= newIndex) return prev - 1;
            if (newIndex <= prev && prev < oldIndex) return prev + 1;
            return prev;
        });
    };

    return (
        <div className="space-y-3">

            <div className="space-y-2 border-gray-200">
                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Eyebrow</label>
                        <input
                            type="text"
                            value={eyebrow}
                            onChange={(e) => handleContentChange('eyebrow', e.target.value)}
                            placeholder="Optional section label"
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-xs text-gray-600"> Title</label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => handleContentChange('title', e.target.value)}
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>

                    <div>
                        <label className="mb-1 block text-xs text-gray-600">Subtitle / Description</label>
                        <textarea
                            rows={3}
                            value={subtitle}
                            onChange={(event) => handleContentChange('subtitle', event.target.value)}
                            placeholder="Add a short section description..."
                            className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>

                    <div className="flex items-center justify-between">
                        <div className="text-xs font-semibold text-gray-600">Items</div>
                        <label className="flex items-center gap-1.5">
                            <span className="whitespace-nowrap text-[10px] font-medium text-slate-500">Description As</span>
                            <select
                                value={descriptionFormat}
                                onChange={(event) => handleContentChange('descriptionFormat', event.target.value)}
                                className="rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                            >
                                <option value="text">Plain Text</option>
                                <option value="icon-list">Icon List</option>
                            </select>
                        </label>
                    </div>

                    {descriptionFormat === 'icon-list' ? (
                        <div className="rounded-md border border-slate-200 bg-slate-50/70 p-2">
                            <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2">
                                <div>
                                    <span className="mb-1 block text-[10px] font-medium text-slate-500">List Icon</span>
                                    <button
                                        type="button"
                                        onClick={() => setIsListIconPickerOpen(true)}
                                        className="flex w-full items-center gap-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-left text-xs text-slate-700"
                                    >
                                        <DynamicIcon
                                            name={descriptionListIcon}
                                            size={16}
                                            color={descriptionListIconColor}
                                        />
                                        <span className="truncate">{descriptionListIcon}</span>
                                    </button>
                                </div>
                                <label>
                                    <span className="mb-1 block text-[10px] font-medium text-slate-500">Color</span>
                                    <input
                                        type="color"
                                        value={descriptionListIconColor}
                                        onChange={(event) => handleContentChange('descriptionListIconColor', event.target.value)}
                                        className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-white p-1"
                                    />
                                </label>
                                <label>
                                    <span className="mb-1 block text-[10px] font-medium text-slate-500">Size</span>
                                    <select
                                        value={descriptionListIconSize}
                                        onChange={(event) => handleContentChange('descriptionListIconSize', Number(event.target.value))}
                                        className="h-8 rounded border border-slate-300 bg-white px-1.5 text-xs"
                                    >
                                        <option value={14}>14</option>
                                        <option value={16}>16</option>
                                        <option value={18}>18</option>
                                        <option value={20}>20</option>
                                    </select>
                                </label>
                            </div>
                            <p className="mt-1.5 text-[10px] leading-4 text-slate-500">
                                Applied to every card. Each non-empty description line becomes a list item.
                            </p>
                        </div>
                    ) : null}

                    {items.length === 0 ? (
                        <p className="text-xs text-gray-400">No items yet. Add one to start.</p>
                    ) : (
                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                            <SortableContext items={items.map((_, index) => `ai-item-${index}`)} strategy={verticalListSortingStrategy}>
                                <div className="space-y-2">
                                    {items.map((item, idx) => {
                                        const expanded = openIndex === idx;
                                        return (
                                            <SortableAnimationItem key={`ai-item-${idx}`} id={`ai-item-${idx}`}>
                                                {(handleProps) => (
                                                    <div className="rounded border border-gray-200 bg-gray-50">
                                                        <div className="flex items-center justify-between gap-2 px-2 py-2">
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
                                                                onClick={() => setOpenIndex(expanded ? -1 : idx)}
                                                                className="min-w-0 flex-1 px-1 text-left"
                                                            >
                                                                <span className="block truncate text-[11px] font-semibold text-gray-600">
                                                                    {item?.title?.trim() ? item.title : `Item ${idx + 1}`}
                                                                </span>
                                                            </button>

                                                            <div className="ml-auto flex shrink-0 items-center gap-0.5">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => updateItem(idx, 'featured', item?.featured !== true)}
                                                                    className={`rounded-md p-1.5 transition ${
                                                                        item?.featured === true
                                                                            ? 'bg-amber-100 text-amber-600'
                                                                            : 'text-gray-400 hover:bg-gray-200 hover:text-gray-600'
                                                                    }`}
                                                                    title={item?.featured === true ? 'Remove highlight' : 'Highlight this card'}
                                                                    aria-label={item?.featured === true ? 'Remove highlight' : 'Highlight this card'}
                                                                    aria-pressed={item?.featured === true}
                                                                >
                                                                    <Star className="h-3.5 w-3.5" fill={item?.featured === true ? 'currentColor' : 'none'} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => duplicateItem(idx)}
                                                                    className="rounded-md p-1.5 text-gray-500 hover:bg-gray-200"
                                                                    title="Duplicate card"
                                                                    aria-label="Duplicate card"
                                                                >
                                                                    <Copy className="h-3.5 w-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setOpenIndex(expanded ? -1 : idx)}
                                                                    className="rounded-md p-1.5 text-gray-500 hover:bg-gray-200"
                                                                    title={expanded ? 'Collapse card' : 'Expand card'}
                                                                    aria-label={expanded ? 'Collapse card' : 'Expand card'}
                                                                >
                                                                    {expanded ? (
                                                                        <ChevronUp className="h-4 w-4" />
                                                                    ) : (
                                                                        <ChevronDown className="h-4 w-4" />
                                                                    )}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => removeItem(idx)}
                                                                    className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                                                                    title="Delete card"
                                                                    aria-label="Delete card"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {expanded ? (
                                                            <div className="space-y-1.5 border-t border-gray-200 bg-white p-2">
                                                                <input
                                                                    type="text"
                                                                    placeholder="Item title"
                                                                    value={String(item?.title || '')}
                                                                    onChange={(e) => updateItem(idx, 'title', e.target.value)}
                                                                    className="w-full rounded border border-gray-300 px-2 py-1.5 text-xs"
                                                                />
                                                                <div>
                                                                    <label className="mb-1 block text-xs text-gray-600">Description</label>
                                                                    <textarea
                                                                        rows={4}
                                                                        value={String(item?.description || '')}
                                                                        onChange={(event) => updateItem(idx, 'description', event.target.value)}
                                                                        placeholder="Write card description..."
                                                                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-xs"
                                                                    />
                                                                </div>

                                                                <ImageIconControl
                                                                    value={item}
                                                                    onChange={(next) => handleContentChange('items', items.map((current, itemIndex) => itemIndex === idx ? { ...current, ...next } : current))}
                                                                    onEditStyle={() => {
                                                                        setGroupOpen?.('cards_media', true);
                                                                        onTabChange?.('style');
                                                                    }}
                                                                />

                                                                <details className="group rounded-lg border border-slate-200 bg-slate-50/70">
                                                                    <summary className="flex cursor-pointer list-none items-center justify-between px-2.5 py-2 text-xs font-semibold text-slate-700">
                                                                        <span className="flex items-center gap-2">
                                                                            <span>More Options</span>
                                                                            {String(item?.buttonText || '').trim() ? (
                                                                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[9px] font-semibold text-blue-600">Button</span>
                                                                            ) : null}
                                                                            {(Array.isArray(item?.customFields) ? item.customFields : []).some((field) => (
                                                                                String(field?.label || '').trim() || String(field?.value || '').trim()
                                                                            )) ? (
                                                                                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                                                                                    {(Array.isArray(item?.customFields) ? item.customFields : []).filter((field) => (
                                                                                        String(field?.label || '').trim() || String(field?.value || '').trim()
                                                                                    )).length} info
                                                                                </span>
                                                                            ) : null}
                                                                        </span>
                                                                        <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                                                                    </summary>
                                                                    <div className="space-y-2 border-t border-slate-200 bg-white p-2.5">
                                                                        <ColorControl
                                                                            label="Card background (optional)"
                                                                            value={item.backgroundColor || ''}
                                                                            defaultColor={section?.settings?.cards?.cardBgColor || '#ffffff'}
                                                                            resetValue=""
                                                                            onChange={(value) => updateItem(idx, 'backgroundColor', value)}
                                                                        />
                                                                        {String(item.title || '').trim() ? <ColorControl
                                                                            label="Title color (optional)"
                                                                            value={item.titleColor || ''}
                                                                            defaultColor={section?.settings?.cards?.itemTitleColor || '#111827'}
                                                                            resetValue=""
                                                                            onChange={(value) => updateItem(idx, 'titleColor', value)}
                                                                        /> : null}
                                                                        {String(item.description || '').trim() ? <ColorControl
                                                                            label="Description color (optional)"
                                                                            value={item.descriptionColor || ''}
                                                                            defaultColor={section?.settings?.cards?.itemTextColor || '#4b5563'}
                                                                            resetValue=""
                                                                            onChange={(value) => updateItem(idx, 'descriptionColor', value)}
                                                                        /> : null}
                                                                        {item.imageSource === 'icon' || descriptionFormat === 'icon-list' ? <ColorControl
                                                                            label="Icon color (optional)"
                                                                            value={item.iconColor || ''}
                                                                            defaultColor={section?.settings?.cards?.iconColor || '#2563eb'}
                                                                            resetValue=""
                                                                            onChange={(value) => updateItem(idx, 'iconColor', value)}
                                                                        /> : null}
                                                                        <section className="rounded-md border border-slate-200 p-2">
                                                                            <div className="mb-2 text-[11px] font-semibold text-slate-700">Card Labels</div>
                                                                        <div className="grid grid-cols-2 gap-2">
                                                                            <label className="block">
                                                                                <span className="mb-1 block text-[10px] font-medium text-slate-500">Badge</span>
                                                                                <input
                                                                                    type="text"
                                                                                    placeholder="New"
                                                                                    value={String(item?.badge || '')}
                                                                                    onChange={(event) => updateItem(idx, 'badge', event.target.value)}
                                                                                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                                                                                />
                                                                            </label>
                                                                            <label className="block">
                                                                                <span className="mb-1 block text-[10px] font-medium text-slate-500">Time / Meta</span>
                                                                                <input
                                                                                    type="text"
                                                                                    placeholder="5 min read"
                                                                                    value={String(item?.time || '')}
                                                                                    onChange={(event) => updateItem(idx, 'time', event.target.value)}
                                                                                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                                                                                />
                                                                            </label>
                                                                        </div>
                                                                        </section>

                                                                        <section className="rounded-md border border-slate-200 p-2">
                                                                            <div className="mb-2 text-[11px] font-semibold text-slate-700">{cardLinkMode === 'whole-card' ? 'Card Link' : 'Card Button'}</div>
                                                                    <div className="space-y-1.5">
                                                                        {cardLinkMode !== 'whole-card' ? <input
                                                                            type="text"
                                                                            placeholder="Button text"
                                                                            value={String(item?.buttonText || '')}
                                                                            onChange={(e) => updateItem(idx, 'buttonText', e.target.value)}
                                                                            className="w-full rounded border border-gray-300 px-2 py-1.5 text-xs"
                                                                        /> : null}
                                                                        <input
                                                                            type="text"
                                                                            placeholder="Link"
                                                                            value={String(item?.buttonLink || '')}
                                                                            onChange={(e) => updateItem(idx, 'buttonLink', e.target.value)}
                                                                            aria-invalid={!isSupportedCardLink(item?.buttonLink)}
                                                                            className={`w-full rounded border px-2 py-1.5 text-xs ${
                                                                                isSupportedCardLink(item?.buttonLink)
                                                                                    ? 'border-gray-300'
                                                                                    : 'border-red-400 bg-red-50'
                                                                            }`}
                                                                        />
                                                                        {!isSupportedCardLink(item?.buttonLink) ? (
                                                                            <p className="text-[10px] text-red-600">
                                                                                Use #, /path, http(s), mailto, or tel links.
                                                                            </p>
                                                                        ) : null}
                                                                        <label className="flex items-center gap-2 text-[11px] text-gray-600">
                                                                            <input
                                                                                type="checkbox"
                                                                                checked={item?.openInNewTab === true}
                                                                                onChange={(e) => updateItem(idx, 'openInNewTab', e.target.checked)}
                                                                            />
                                                                            Open in new tab
                                                                        </label>
                                                                    </div>
                                                                    </section>

                                                                    <section className="rounded-md border border-slate-200 p-2">
                                                                    <div className="mb-2 flex items-center justify-between">
                                                                        <span className="text-[11px] font-semibold text-slate-700">Additional Info</span>
                                                                        <span className="flex items-center gap-2">
                                                                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                                                                {(Array.isArray(item?.customFields) ? item.customFields : []).length}
                                                                            </span>
                                                                        </span>
                                                                    </div>
                                                                    <div>
                                                                    {(Array.isArray(item?.customFields) ? item.customFields : []).length === 0 ? (
                                                                        <p className="text-[11px] text-gray-400">No additional information yet.</p>
                                                                    ) : (
                                                                        <div className="space-y-1.5">
                                                                            {(Array.isArray(item?.customFields) ? item.customFields : []).map((field, fieldIdx) => (
                                                                                <div key={`${idx}-field-${fieldIdx}`} className="grid grid-cols-[1fr_auto] gap-1.5 rounded-md border-b border-slate-200 bg-slate-50 p-2">
                                                                                    <input
                                                                                        type="text"
                                                                                        placeholder="Label"
                                                                                        value={String(field?.label || '')}
                                                                                        onChange={(e) => updateCustomField(idx, fieldIdx, 'label', e.target.value)}
                                                                                        className="rounded border w-full border-gray-300 px-2 py-1.5 text-[11px]"
                                                                                    />
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => removeCustomField(idx, fieldIdx)}
                                                                                        className="row-span-2 py-1 text-[11px] text-red-600"
                                                                                        title="Remove field"
                                                                                        aria-label="Remove field"
                                                                                    >
                                                                                        <Trash2 className="h-3.5 w-3.5" />
                                                                                    </button>
                                                                                    <textarea
                                                                                        rows={2}
                                                                                        placeholder="Value"
                                                                                        value={String(field?.value || '')}
                                                                                        onChange={(e) => updateCustomField(idx, fieldIdx, 'value', e.target.value)}
                                                                                        className="w-full resize-y rounded border border-gray-300 px-2 py-1.5 text-[11px]"
                                                                                    />
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                    </div>
                                                                    <div className="mt-2 flex items-center justify-end">
                                                                        <p className="mr-auto text-[10px] leading-4 text-slate-400">
                                                                            Email, phone and URL values become clickable automatically.
                                                                        </p>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => addCustomField(idx)}
                                                                            className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-[11px]"
                                                                        >
                                                                            <Plus className="h-3 w-3" /> Add Field
                                                                        </button>
                                                                    </div>
                                                                    </section>
                                                                    </div>
                                                                </details>
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                )}
                                            </SortableAnimationItem>
                                        );
                                    })}
                                </div>
                            </SortableContext>
                        </DndContext>
                    )}
                    <button
                        type="button"
                        onClick={addItem}
                        className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                        <Plus className="h-4 w-4" />
                        Add Item
                    </button>
            </div>

            <CardsCategoryFilter content={content} items={items} onChange={handleContentChange} />

            <IconManager
                isOpen={isListIconPickerOpen}
                onClose={() => setIsListIconPickerOpen(false)}
                onSelect={(selectedIconName) => {
                    handleContentChange('descriptionListIcon', String(selectedIconName || 'Check'));
                    setIsListIconPickerOpen(false);
                }}
                selectedIconName={descriptionListIcon}
            />
        </div>
    );
}

function SortableAnimationItem({ id, children }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.85 : 1,
    };

    return (
        <div ref={setNodeRef} style={style} className={isDragging ? 'rounded ring-1 ring-blue-400' : ''}>
            {children({ ...attributes, ...listeners })}
        </div>
    );
}
