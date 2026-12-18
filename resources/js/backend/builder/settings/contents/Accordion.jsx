import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';

import RepeaterControl from '@backend/builder/settings/controls/RepeaterControl';
import MiniTextEditor from '@backend/components/text-editor/MiniTextEditor';
import { faqService } from '@backend/services/faqService';

const createItem = (index = 0) => ({
    title: `Accordion Item ${index + 1}`,
    content: '',
});

export default function Accordion({ section, handleContentChange }) {
    const content = section?.content || {};
    const items = Array.isArray(content?.items) ? content.items : [];
    const sourceMode = content?.sourceMode === 'saved' ? 'saved' : 'manual';
    const savedFilter = ['all', 'featured', 'selected'].includes(content?.savedFaqFilter)
        ? content.savedFaqFilter
        : 'all';
    const selectedIds = Array.isArray(content?.savedFaqIds)
        ? content.savedFaqIds.map(Number).filter(Number.isInteger)
        : [];
    const [savedFaqs, setSavedFaqs] = useState([]);
    const [savedLoading, setSavedLoading] = useState(false);
    const [savedError, setSavedError] = useState('');

    useEffect(() => {
        if (sourceMode !== 'saved' || savedFilter !== 'selected') return undefined;

        let active = true;
        setSavedLoading(true);
        setSavedError('');

        faqService
            .list({
                status: 'active',
                per_page: 100,
            })
            .then((response) => {
                if (active) setSavedFaqs(response.data?.data?.items || []);
            })
            .catch(() => {
                if (!active) return;
                setSavedFaqs([]);
                setSavedError('Saved FAQs could not be loaded.');
            })
            .finally(() => {
                if (active) setSavedLoading(false);
            });

        return () => {
            active = false;
        };
    }, [savedFilter, sourceMode]);

    const updateItem = (index, key, value) => {
        const nextItems = [...items];
        nextItems[index] = { ...nextItems[index], [key]: value };
        handleContentChange('items', nextItems);
    };

    const toggleSavedFaq = (id) => {
        const normalizedId = Number(id);
        const next = selectedIds.includes(normalizedId)
            ? selectedIds.filter((itemId) => itemId !== normalizedId)
            : [...selectedIds, normalizedId];

        handleContentChange('savedFaqIds', next);
    };

    return (
        <div className="space-y-3">
            <section className="rounded-xl border border-blue-100 bg-linear-to-br from-blue-50 to-white p-3 shadow-sm">
                <div className="mb-3">
                    <h3 className="text-xs font-bold text-slate-800">FAQ Source</h3>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                        Write questions here or reuse FAQs saved in the admin.
                    </p>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                    {[
                        { value: 'manual', label: 'Manual' },
                        { value: 'saved', label: 'Saved FAQs' },
                    ].map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => handleContentChange('sourceMode', option.value)}
                            className={`rounded-md px-2 py-1.5 text-[11px] font-semibold transition ${
                                sourceMode === option.value
                                    ? 'bg-white text-blue-600 shadow-sm'
                                    : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>

                {sourceMode === 'saved' ? (
                    <div className="mt-3 space-y-3 border-t border-blue-100 pt-3">
                        <label className="block">
                            <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                                Show
                            </span>
                            <select
                                value={savedFilter}
                                onChange={(event) =>
                                    handleContentChange('savedFaqFilter', event.target.value)
                                }
                                className="w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs"
                            >
                                <option value="all">All Active</option>
                                <option value="featured">Featured Only</option>
                                <option value="selected">Choose FAQs</option>
                            </select>
                        </label>

                        <label className="block">
                            <span className="mb-1 block text-[10px] font-semibold text-slate-500">
                                Maximum Questions
                            </span>
                            <input
                                type="number"
                                min={1}
                                max={50}
                                value={Number(content?.savedFaqLimit ?? 12)}
                                onChange={(event) =>
                                    handleContentChange(
                                        'savedFaqLimit',
                                        Math.min(50, Math.max(1, Number(event.target.value) || 1))
                                    )
                                }
                                className="w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs"
                            />
                        </label>

                        {savedFilter === 'selected' ? (
                            <div className="rounded-lg border border-slate-200 bg-white">
                                <div className="border-b border-slate-100 px-3 py-2 text-[10px] font-semibold text-slate-500">
                                    Select FAQs
                                </div>
                                {savedLoading ? (
                                    <div className="flex items-center justify-center gap-2 px-3 py-5 text-xs text-slate-500">
                                        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                                    </div>
                                ) : savedError ? (
                                    <p className="px-3 py-4 text-xs text-red-600">{savedError}</p>
                                ) : savedFaqs.length ? (
                                    <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                                        {savedFaqs.map((faq) => (
                                            <label
                                                key={faq.id}
                                                className="flex cursor-pointer items-start gap-2 px-3 py-2.5 hover:bg-slate-50"
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.includes(Number(faq.id))}
                                                    onChange={() => toggleSavedFaq(faq.id)}
                                                    className="mt-0.5"
                                                />
                                                <span className="min-w-0">
                                                    <span className="block truncate text-xs font-semibold text-slate-700">
                                                        {faq.question}
                                                    </span>
                                                    <span className="block truncate text-[10px] text-slate-500">
                                                        {faq.answer}
                                                    </span>
                                                </span>
                                            </label>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="px-3 py-4 text-xs text-slate-500">
                                        No active FAQs found. Add one from FAQ first.
                                    </p>
                                )}
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </section>

            <div className="space-y-3 rounded border border-gray-200 bg-white p-3">
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Section Label</label>
                    <input
                        type="text"
                        value={String(content?.eyebrow || '')}
                        onChange={(event) => handleContentChange('eyebrow', event.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="FAQ"
                    />
                </div>
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Title</label>
                    <input
                        type="text"
                        value={String(content?.title || '')}
                        onChange={(event) => handleContentChange('title', event.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="Frequently asked questions"
                    />
                </div>
                <div>
                    <label className="mb-1 block text-xs text-gray-600">Subtitle</label>
                    <textarea
                        value={String(content?.subtitle || '')}
                        onChange={(event) => handleContentChange('subtitle', event.target.value)}
                        className="min-h-20 w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="Add a short description above the accordion."
                    />
                </div>
            </div>

            {sourceMode === 'manual' ? (
                <RepeaterControl
                    itemLabel="Item"
                    items={items}
                    onChange={(nextItems) => handleContentChange('items', nextItems)}
                    createItem={createItem}
                    addLabel="Add Item"
                >
                    {(item, index) => (
                        <>
                            <div>
                                <label className="mb-1 block text-xs text-gray-600">Title</label>
                                <input
                                    type="text"
                                    value={item?.title || ''}
                                    onChange={(event) =>
                                        updateItem(index, 'title', event.target.value)
                                    }
                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs text-gray-600">Content</label>
                                <MiniTextEditor
                                    value={item?.content || ''}
                                    onChange={(value) => updateItem(index, 'content', value)}
                                    placeholder="Write accordion content..."
                                    minHeight={110}
                                />
                            </div>
                        </>
                    )}
                </RepeaterControl>
            ) : null}

            <details className="rounded-lg border border-slate-200 bg-slate-50/70">
                <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700">
                    Help Call to Action
                </summary>
                <div className="space-y-3 border-t border-slate-200 bg-white p-3">
                    <input
                        type="text"
                        value={String(content?.helpTitle || '')}
                        onChange={(event) => handleContentChange('helpTitle', event.target.value)}
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="Still have questions?"
                    />
                    <textarea
                        value={String(content?.helpDescription || '')}
                        onChange={(event) =>
                            handleContentChange('helpDescription', event.target.value)
                        }
                        className="min-h-20 w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="Add a short help message."
                    />
                    <input
                        type="text"
                        value={String(content?.helpButtonText || '')}
                        onChange={(event) =>
                            handleContentChange('helpButtonText', event.target.value)
                        }
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="Button text"
                    />
                    <input
                        type="text"
                        value={String(content?.helpButtonLink || '')}
                        onChange={(event) =>
                            handleContentChange('helpButtonLink', event.target.value)
                        }
                        className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                        placeholder="/contact or https://..."
                    />
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                        <input
                            type="checkbox"
                            checked={content?.helpButtonNewTab === true}
                            onChange={(event) =>
                                handleContentChange('helpButtonNewTab', event.target.checked)
                            }
                        />
                        Open button in new tab
                    </label>
                </div>
            </details>
        </div>
    );
}
