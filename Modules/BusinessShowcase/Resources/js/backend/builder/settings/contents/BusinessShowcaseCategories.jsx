import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import GroupHeader from '@backend/builder/settings/controls/GroupHeader';
import RangeControl from '@backend/builder/settings/controls/RangeControl';

import { Field, inputClass } from '../../../components/BusinessShowcaseCollectionContentSettings';
import { businessShowcaseProductService } from '../../../services/businessShowcaseService';

export default function BusinessShowcaseCategories({ section, handleContentChange }) {
    const content = section?.content || {};
    const sourceMode = content.sourceMode === 'selected' ? 'selected' : 'dynamic';
    const selectedCategories = Array.isArray(content.selectedCategories)
        ? content.selectedCategories.map(String)
        : [];
    const [categories, setCategories] = useState([]);

    useEffect(() => {
        let active = true;
        businessShowcaseProductService.options()
            .then((response) => {
                if (active) setCategories(response.data?.data?.categories || []);
            })
            .catch(() => {
                if (active) setCategories([]);
            });
        return () => { active = false; };
    }, []);

    const selectedOptions = useMemo(() => {
        const bySlug = new Map(categories.map((category) => [String(category.slug), category]));
        return selectedCategories.map((slug) => bySlug.get(slug)).filter(Boolean);
    }, [categories, selectedCategories]);

    const toggleCategory = (slug) => {
        const next = selectedCategories.includes(slug)
            ? selectedCategories.filter((value) => value !== slug)
            : [...selectedCategories, slug];
        handleContentChange('selectedCategories', next);
    };

    const moveCategory = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= selectedCategories.length) return;
        const next = [...selectedCategories];
        [next[index], next[target]] = [next[target], next[index]];
        handleContentChange('selectedCategories', next);
    };

    return (
        <>
            <GroupHeader title="Heading & Text">
                <Field label="Section label" help="Optional small text above the title.">
                    <input className={inputClass} value={content.eyebrow || ''} onChange={(event) => handleContentChange('eyebrow', event.target.value)} />
                </Field>
                <Field label="Title" help="Leave blank to hide the title.">
                    <input className={inputClass} value={content.title || ''} onChange={(event) => handleContentChange('title', event.target.value)} />
                </Field>
                <Field label="Subtitle" help="Optional supporting text below the title.">
                    <textarea className={inputClass} rows={3} value={content.subtitle || ''} onChange={(event) => handleContentChange('subtitle', event.target.value)} />
                </Field>
            </GroupHeader>

            <GroupHeader title="Category Source">
                <Field label="Categories to show">
                    <select className={inputClass} value={sourceMode} onChange={(event) => handleContentChange('sourceMode', event.target.value)}>
                        <option value="dynamic">All active product categories</option>
                        <option value="selected">Choose specific categories</option>
                    </select>
                </Field>

                {sourceMode === 'dynamic' ? (
                    <Field label="Order categories by">
                        <select className={inputClass} value={content.orderBy || 'admin_order'} onChange={(event) => handleContentChange('orderBy', event.target.value)}>
                            <option value="admin_order">Admin category order</option>
                            <option value="name">Category name</option>
                            <option value="product_count">Most products</option>
                        </select>
                    </Field>
                ) : (
                    <>
                        <Field label="Choose categories" help="Options come from Business Showcase → Categories.">
                            <div className="max-h-56 space-y-1 overflow-y-auto rounded border border-gray-200 p-2">
                                {categories.map((category) => (
                                    <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-gray-50" key={category.id}>
                                        <input type="checkbox" checked={selectedCategories.includes(String(category.slug))} onChange={() => toggleCategory(String(category.slug))} />
                                        <span>{category.name}</span>
                                    </label>
                                ))}
                            </div>
                        </Field>

                        {selectedOptions.length > 1 ? (
                            <Field label="Display order" help="Use the arrows to arrange selected categories.">
                                <div className="space-y-1 rounded border border-gray-200 p-2">
                                    {selectedOptions.map((category, index) => (
                                        <div className="flex items-center justify-between gap-2 rounded bg-gray-50 px-2 py-1.5 text-xs" key={category.id}>
                                            <span className="min-w-0 truncate">{index + 1}. {category.name}</span>
                                            <span className="flex shrink-0 gap-1">
                                                <button type="button" aria-label={`Move ${category.name} up`} disabled={index === 0} onClick={() => moveCategory(index, -1)} className="rounded border border-gray-200 bg-white p-1 disabled:opacity-30"><ChevronUp size={13} /></button>
                                                <button type="button" aria-label={`Move ${category.name} down`} disabled={index === selectedOptions.length - 1} onClick={() => moveCategory(index, 1)} className="rounded border border-gray-200 bg-white p-1 disabled:opacity-30"><ChevronDown size={13} /></button>
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </Field>
                        ) : null}
                    </>
                )}

                <RangeControl label="Maximum Categories" value={Number(content.limit) || 6} min={1} max={12} onChange={(value) => handleContentChange('limit', value)} />
            </GroupHeader>

            <GroupHeader title="View All Button">
                <Field label="Button text" help="Leave blank to hide the button.">
                    <input className={inputClass} value={content.buttonText || ''} onChange={(event) => handleContentChange('buttonText', event.target.value)} />
                </Field>
                <Field label="Button link">
                    <input className={inputClass} value={content.buttonLink || ''} onChange={(event) => handleContentChange('buttonLink', event.target.value)} />
                </Field>
            </GroupHeader>
        </>
    );
}
