import { Plus, Trash2 } from 'lucide-react';

import { makeBuilderId } from '@backend/builder/canvas/utils/builderFactory';
import MultiSelectDropdown from '@backend/components/input/MultiSelectDropdown';

export default function CardsCategoryFilter({ content, items, onChange }) {
    const categories = Array.isArray(content.categories) ? content.categories : [];
    const options = items.map((item, index) => ({
        value: item.id,
        label: String(item.title || '').trim() || `Card ${index + 1}`,
    }));
    const update = (id, key, value) => onChange('categories', categories.map((category) => (
        category.id === id ? { ...category, [key]: value } : category
    )));

    return (
        <details className="rounded-lg border border-gray-200 p-3">
            <summary className="cursor-pointer text-xs font-semibold text-gray-700">Category filter</summary>
            <label className="mt-3 flex items-center gap-2 text-xs">
                <input type="checkbox" checked={content.showCategoryFilter === true} onChange={(event) => {
                    if (event.target.checked && items.some((item) => !item.id)) {
                        onChange('items', items.map((item) => ({ ...item, id: item.id || makeBuilderId('card') })));
                    }
                    onChange('showCategoryFilter', event.target.checked);
                }} />
                Filter cards by category
            </label>
            {content.showCategoryFilter ? <div className="mt-3 space-y-3">
                <label className="block text-xs text-gray-600">Filter label
                    <input className="mt-1 w-full rounded border px-2 py-2" value={content.filterLabel || ''} placeholder="Category" onChange={(event) => onChange('filterLabel', event.target.value)} />
                </label>
                <label className="block text-xs text-gray-600">All cards label
                    <input className="mt-1 w-full rounded border px-2 py-2" value={content.filterAllLabel || ''} placeholder="All cards" onChange={(event) => onChange('filterAllLabel', event.target.value)} />
                </label>
                {categories.map((category, index) => <div key={category.id} className="space-y-3 rounded border border-gray-200 bg-white p-2.5">
                    <div className="flex items-end gap-2">
                        <label className="min-w-0 flex-1 text-xs text-gray-600">Category name
                            <input className="mt-1 w-full rounded border px-2 py-2" value={category.label || ''} placeholder={`Category ${index + 1}`} onChange={(event) => update(category.id, 'label', event.target.value)} />
                        </label>
                        <button type="button" aria-label={`Remove category ${index + 1}`} title="Remove category" className="rounded p-2 text-red-600 hover:bg-red-50" onClick={() => onChange('categories', categories.filter((entry) => entry.id !== category.id))}><Trash2 size={16} /></button>
                    </div>
                    <div className="space-y-1">
                        <span className="text-xs text-gray-600">Cards in this category</span>
                        <MultiSelectDropdown name={`cards-category-${category.id}`} options={options} value={category.cardIds || []} onChange={(value) => update(category.id, 'cardIds', value)} placeholder="Choose cards" searchPlaceholder="Search cards..." emptyText="Add cards to this widget first." />
                    </div>
                </div>)}
                <button type="button" className="flex w-full items-center justify-center gap-2 rounded border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50" onClick={() => onChange('categories', [...categories, { id: makeBuilderId('category'), label: `Category ${categories.length + 1}`, cardIds: [] }])}><Plus size={14} />Add category</button>
            </div> : null}
        </details>
    );
}
