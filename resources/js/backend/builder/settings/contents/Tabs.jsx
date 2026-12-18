import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import MiniTextEditor from '@backend/components/text-editor/MiniTextEditor';
import DynamicIcon from '@backend/helpers/DynamicIcon';
import { IconManager } from '@backend/modal/IconManager';

import BuilderImageUploadControl from '../controls/BuilderImageUploadControl';
import GroupHeader from '../controls/GroupHeader';


function TabImage({ value, onChange }) {
    const [imageSource, setImageSource] = useState('url');

    return (
        <BuilderImageUploadControl
            value={{ image: value || '', imageSource, overlayColor: 'transparent', overlayOpacity: 0 }}
            update={(key, next) => {
                if (key === 'imageSource') setImageSource(next);
                if (key === 'image') onChange(next || '');
            }}
            showOverlay={false}
        />
    );
}

const createTab = (index = 0) => ({
    title: `Tab ${index + 1}`,
    mediaType: 'none',
    iconName: '',
    image: '',
    content: 'Write tab content here.',
});

export default function Tabs({ section, handleContentChange }) {
    const content = section?.content || {};
    const [openIndex, setOpenIndex] = useState(0);
    const [iconPickerIndex, setIconPickerIndex] = useState(-1);
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

    const tabs = useMemo(() => {
        const list = content?.tabs;
        return Array.isArray(list) ? list : [];
    }, [content?.tabs]);

    const updateTabs = (next) => handleContentChange('tabs', next);

    const updateTab = (index, key, value) => {
        const next = [...tabs];
        next[index] = { ...next[index], [key]: value };
        updateTabs(next);
    };

    const addTab = () => {
        const next = [...tabs, createTab(tabs.length)];
        updateTabs(next);
        setOpenIndex(next.length - 1);
    };

    const removeTab = (index) => {
        const next = [...tabs];
        next.splice(index, 1);
        updateTabs(next);
        if (openIndex >= next.length) setOpenIndex(Math.max(0, next.length - 1));
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;

        const oldIndex = Number(String(active.id).replace('tabs-item-', ''));
        const newIndex = Number(String(over.id).replace('tabs-item-', ''));
        if (Number.isNaN(oldIndex) || Number.isNaN(newIndex)) return;

        const next = arrayMove(tabs, oldIndex, newIndex);
        updateTabs(next);
        setOpenIndex((prev) => {
            if (prev === oldIndex) return newIndex;
            if (oldIndex < prev && prev <= newIndex) return prev - 1;
            if (newIndex <= prev && prev < oldIndex) return prev + 1;
            return prev;
        });
    };

    const selectedIconName = iconPickerIndex >= 0 ? String(tabs?.[iconPickerIndex]?.iconName || 'Heart') : 'Heart';

    return (
        <>
            <div className="space-y-3">
                <GroupHeader id="tabs_content_heading" title="1. Heading" defaultOpen>
                    <div className="space-y-3">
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
                            <label className="mb-1 block text-xs text-gray-600">Description</label>
                            <textarea
                                rows={2}
                                value={content?.description || ''}
                                onChange={(e) => handleContentChange('description', e.target.value)}
                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                placeholder="Short line under the title (optional)"
                            />
                        </div>
                    </div>
                </GroupHeader>

                <GroupHeader id="tabs_content_items" title="2. Tabs" defaultOpen>
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext items={tabs.map((_, index) => `tabs-item-${index}`)} strategy={verticalListSortingStrategy}>
                        <div className="space-y-3">
                            {tabs.map((item, index) => {
                                const expanded = openIndex === index;

                                return (
                                    <SortableTabsItem key={`tabs-item-${index}`} id={`tabs-item-${index}`}>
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
                                                        <span className="text-sm font-medium text-gray-700">{item?.title || `Tab ${index + 1}`}</span>
                                                        {expanded ? <ChevronUp className="h-4 w-4 text-gray-500" /> : <ChevronDown className="h-4 w-4 text-gray-500" />}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => removeTab(index)}
                                                        className="rounded p-1 text-gray-500 hover:bg-red-100 hover:text-red-600"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </div>

                                                {expanded ? (
                                                    <div className="space-y-3 border-t border-gray-200 bg-white px-3 py-3">
                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">Tab Title</label>
                                                            <input
                                                                type="text"
                                                                value={item?.title || ''}
                                                                onChange={(e) => updateTab(index, 'title', e.target.value)}
                                                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                            />
                                                        </div>

                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">Tab media</label>
                                                            <select
                                                                value={(item?.mediaType || 'none')}
                                                                onChange={(e) => updateTab(index, 'mediaType', e.target.value)}
                                                                className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                                            >
                                                                <option value="none">None</option>
                                                                <option value="icon">Icon</option>
                                                                <option value="image">Image</option>
                                                            </select>
                                                            {(item?.mediaType || 'none') === 'image' ? (
                                                                <div className="mt-2">
                                                                    <TabImage value={item?.image} onChange={(value) => updateTab(index, 'image', value)} />
                                                                </div>
                                                            ) : null}
                                                            {(item?.mediaType || 'none') === 'icon' ? (
                                                                <div className="mt-2 flex items-center justify-between gap-2 rounded border border-gray-300 bg-white px-3 py-2">
                                                                    <div className="flex min-w-0 items-center gap-2">
                                                                        <DynamicIcon name={item?.iconName || 'Circle'} size={18} />
                                                                        <span className="truncate text-sm text-gray-700">{item?.iconName || 'No icon selected'}</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        {item?.iconName ? (
                                                                            <button type="button" title="Clear tab icon" onClick={() => updateTab(index, 'iconName', '')} className="text-xs font-medium text-red-600 hover:underline">Clear</button>
                                                                        ) : null}
                                                                        <button type="button" title="Choose tab icon" onClick={() => setIconPickerIndex(index)} className="rounded border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">Choose</button>
                                                                    </div>
                                                                </div>
                                                            ) : null}
                                                        </div>

                                                        <div>
                                                            <label className="mb-1 block text-xs text-gray-600">Content</label>
                                                            <MiniTextEditor
                                                                value={item?.content || ''}
                                                                onChange={(value) => updateTab(index, 'content', value)}
                                                                placeholder="Write tab content..."
                                                                minHeight={120}
                                                            />
                                                        </div>

                                                    </div>
                                                ) : null}
                                            </div>
                                        )}
                                    </SortableTabsItem>
                                );
                            })}
                        </div>
                    </SortableContext>
                </DndContext>

                <button
                    type="button"
                    onClick={addTab}
                    className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                    <Plus className="h-4 w-4" />
                    Add Tab
                </button>
                </GroupHeader>
            </div>

            <IconManager
                isOpen={iconPickerIndex >= 0}
                onClose={() => setIconPickerIndex(-1)}
                onSelect={(nextIconName) => {
                    if (iconPickerIndex < 0) return;

                    updateTab(iconPickerIndex, 'iconName', String(nextIconName || 'Heart'));
                    setIconPickerIndex(-1);
                }}
                selectedIconName={selectedIconName}
            />
        </>
    );
}

function SortableTabsItem({ id, children }) {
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
