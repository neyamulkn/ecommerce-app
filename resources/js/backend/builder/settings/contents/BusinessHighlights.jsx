import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import ImagePickerControl from '@backend/components/media/image/ImagePickerControl';

import GroupHeader from '../controls/GroupHeader';

const inputClassName = 'w-full rounded border border-gray-300 px-3 py-2 text-sm';

export default function BusinessHighlights({ section, handleContentChange }) {
    const content = section?.content || {};
    const items = Array.isArray(content.items) ? content.items : [];
    const [expandedIndex, setExpandedIndex] = useState(0);

    const saveItems = (nextItems) => handleContentChange('items', nextItems);
    const updateItem = (index, field, value) => saveItems(items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
    )));
    const moveItem = (index, direction) => {
        const nextIndex = index + direction;
        if (nextIndex < 0 || nextIndex >= items.length) return;
        const nextItems = [...items];
        [nextItems[index], nextItems[nextIndex]] = [nextItems[nextIndex], nextItems[index]];
        saveItems(nextItems);
        setExpandedIndex(nextIndex);
    };
    const removeItem = (index) => {
        saveItems(items.filter((_, itemIndex) => itemIndex !== index));
        setExpandedIndex((current) => Math.max(0, Math.min(current, items.length - 2)));
    };
    const addItem = () => {
        if (items.length >= 12) return;
        const nextItems = [...items, {
            id: `showcase-${Date.now()}`,
            label: `Item ${items.length + 1}`,
            title: 'Showcase title',
            description: 'Describe this item and why it matters.',
            backgroundImage: '',
        }];
        saveItems(nextItems);
        setExpandedIndex(nextItems.length - 1);
    };

    return (
        <>
            <GroupHeader title="Section Content">
                <Field label="Center label">
                    <input className={inputClassName} value={content.centerLabel || ''} onChange={(event) => handleContentChange('centerLabel', event.target.value)} placeholder="Our strengths" />
                </Field>
            </GroupHeader>

            <GroupHeader title="Showcase Items">
                <div className="space-y-3">
                    {items.map((item, index) => {
                        const expanded = expandedIndex === index;

                        return (
                            <div key={item.id || index} className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                                <div className="flex items-center gap-1 border-b border-gray-100 px-2 py-2">
                                    <button type="button" onClick={() => setExpandedIndex(expanded ? -1 : index)} className="min-w-0 flex-1 truncate px-1 text-left text-sm font-semibold text-gray-700">
                                        {item.label || item.title || `Item ${index + 1}`}
                                    </button>
                                    <button type="button" onClick={() => moveItem(index, -1)} disabled={index === 0} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30" title="Move up"><ChevronUp size={15} /></button>
                                    <button type="button" onClick={() => moveItem(index, 1)} disabled={index === items.length - 1} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30" title="Move down"><ChevronDown size={15} /></button>
                                    <button type="button" onClick={() => removeItem(index)} disabled={items.length <= 2} className="rounded p-1.5 text-red-500 hover:bg-red-50 disabled:opacity-30" title="Remove item"><Trash2 size={15} /></button>
                                </div>

                                {expanded ? <div className="space-y-3 p-3">
                                    <Field label="Circle label"><input className={inputClassName} value={item.label || ''} onChange={(event) => updateItem(index, 'label', event.target.value)} /></Field>
                                    <Field label="Title"><input className={inputClassName} value={item.title || ''} onChange={(event) => updateItem(index, 'title', event.target.value)} /></Field>
                                    <Field label="Description"><textarea className={`${inputClassName} min-h-24 resize-y`} value={item.description || ''} onChange={(event) => updateItem(index, 'description', event.target.value)} /></Field>
                                    <ImagePickerControl label="Background image" value={item.backgroundImage || ''} onChange={(value) => updateItem(index, 'backgroundImage', value)} uploadText="Choose Background" mode="media-manager" previewClassName="h-28" />
                                </div> : null}
                            </div>
                        );
                    })}
                </div>

                <button type="button" onClick={addItem} disabled={items.length >= 12} className="mt-3 flex w-full items-center justify-center gap-2 rounded border border-dashed border-blue-300 px-3 py-2 text-sm font-semibold text-blue-600 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40">
                    <Plus size={16} /> Add Item
                </button>
            </GroupHeader>
        </>
    );
}

function Field({ label, children }) {
    return <label className="block"><span className="mb-1 block text-xs font-semibold text-gray-600">{label}</span>{children}</label>;
}
