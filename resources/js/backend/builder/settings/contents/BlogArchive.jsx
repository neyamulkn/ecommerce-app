import { useEffect, useState } from 'react';

import { blogService, unwrap } from '@backend/services/blogService';

import GroupHeader from '../controls/GroupHeader';

const inputClass = 'w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500';

function Field({ children, label }) {
    return (
        <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
            {children}
        </label>
    );
}

const SIDEBAR_BLOCKS = [
    { show: 'showCategories', title: 'categoriesTitle', label: 'Categories', fallback: 'Categories' },
    { show: 'showFeatured', title: 'featuredTitle', label: 'Featured articles', fallback: 'Featured Article' },
    { show: 'showTags', title: 'tagsTitle', label: 'Tags', fallback: 'Tags' },
];

/** Content tab, in the order the page reads: heading, posts, button, then the archive page's search and sidebar. Card columns and spacing live in the Style tab. */
export default function BlogArchive({ section, handleContentChange }) {
    const content = section?.content || {};
    const [categories, setCategories] = useState([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);

    useEffect(() => {
        let active = true;

        blogService.publicMeta()
            .then((response) => {
                if (active) setCategories(unwrap(response).categories || []);
            })
            .catch(() => {
                if (active) setCategories([]);
            })
            .finally(() => {
                if (active) setCategoriesLoading(false);
            });

        return () => { active = false; };
    }, []);

    const defaultSearchHint = categories.length ? `Search by ${categories.slice(0, 3).map((category) => category.name).join(', ')} etc.` : 'Search by';
    const text = (key, fallback = '') => content[key] ?? fallback;
    const set = (key) => (event) => handleContentChange(key, event.target.value);
    const archive = content.showFilters !== false;

    return (
        <div className="space-y-2">
            <GroupHeader id="blog_archive_content_heading" title="1. Heading" defaultOpen>
                <div className="space-y-3">
                    <Field label="Title">
                        <input type="text" maxLength={120} value={content.title || ''} onChange={set('title')} className={inputClass} placeholder="Latest stories" />
                    </Field>
                    <Field label="Subtitle">
                        <textarea rows={3} maxLength={300} value={content.subtitle || ''} onChange={set('subtitle')} className={inputClass} placeholder="Introduce this collection of articles" />
                    </Field>
                </div>
            </GroupHeader>

            <GroupHeader id="blog_archive_content_posts" title="2. Articles" defaultOpen>
                <div className="space-y-3">
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                        <input type="checkbox" checked={content.featuredOnly === true} onChange={(event) => handleContentChange('featuredOnly', event.target.checked)} />
                        Featured posts only
                    </label>
                    <Field label="Category">
                        <select value={content.category || ''} onChange={set('category')} className={inputClass} disabled={categoriesLoading}>
                            <option value="">{categoriesLoading ? 'Loading categories…' : 'All categories'}</option>
                            {categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
                        </select>
                    </Field>
                    <Field label="Blog cards to show">
                        <input
                            type="number"
                            min={3}
                            max={24}
                            value={content.postsPerPage || 9}
                            onChange={(event) => handleContentChange('postsPerPage', Math.min(24, Math.max(3, Number(event.target.value) || 3)))}
                            className={inputClass}
                        />
                    </Field>
                </div>
            </GroupHeader>

            <GroupHeader id="blog_archive_content_button" title="3. Button" defaultOpen={false}>
                <div className="grid grid-cols-2 gap-2">
                    <Field label="Button label">
                        <input type="text" maxLength={60} value={content.buttonLabel || ''} onChange={set('buttonLabel')} className={inputClass} placeholder="Leave empty to hide" />
                    </Field>
                    <Field label="Button link">
                        <input type="text" maxLength={255} value={content.buttonLink || ''} onChange={set('buttonLink')} className={inputClass} placeholder="/blog" />
                    </Field>
                </div>
            </GroupHeader>

            <GroupHeader id="blog_archive_content_filters" title="4. Search & Filters" defaultOpen>
                <div className="space-y-3">
                    <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
                        <input type="checkbox" checked={archive} onChange={(event) => handleContentChange('showFilters', event.target.checked)} className="mt-0.5" />
                        <span><span className="block font-medium">Show search and filters</span><span className="block text-xs text-slate-500">Recommended for the main archive; optional for small category sections.</span></span>
                    </label>
                    {archive ? (
                        <>
                            <Field label="Search placeholder">
                                <input type="text" maxLength={120} value={text('searchPlaceholder', 'Search for service, industry & more')} onChange={set('searchPlaceholder')} className={inputClass} placeholder="Search for service, industry & more" />
                            </Field>
                            <Field label="Text under the search box">
                                <input type="text" maxLength={200} value={text('searchHint', defaultSearchHint)} onChange={set('searchHint')} className={inputClass} placeholder="Leave empty to hide" />
                            </Field>
                            <p className="-mt-2 text-[11px] text-slate-400">Until you edit it, the category names stay clickable links. Clear the text to hide the line.</p>
                            <Field label="Load more button text">
                                <input type="text" maxLength={40} value={text('loadMoreText', 'Load More')} onChange={set('loadMoreText')} className={inputClass} placeholder="Load More" />
                            </Field>
                        </>
                    ) : null}
                </div>
            </GroupHeader>

            {archive ? (
                <GroupHeader id="blog_archive_content_sidebar" title="5. Sidebar" defaultOpen>
                    <div className="space-y-3">
                        {SIDEBAR_BLOCKS.map(({ show, title, label, fallback }) => (
                            <div key={show} className="space-y-2">
                                <label className="flex items-center gap-2 text-xs text-slate-600">
                                    <input type="checkbox" checked={content[show] !== false} onChange={(event) => handleContentChange(show, event.target.checked)} />
                                    Show {label.toLowerCase()}
                                </label>
                                {content[show] !== false ? (
                                    <input type="text" maxLength={60} aria-label={`${label} heading`} value={text(title, fallback)} onChange={set(title)} className={inputClass} placeholder={fallback} />
                                ) : null}
                            </div>
                        ))}
                        {content.showFeatured !== false ? (
                            <Field label="Featured articles to show">
                                <input type="number" min={1} max={6} value={content.featuredCount || 3} onChange={(event) => handleContentChange('featuredCount', Math.min(6, Math.max(1, Number(event.target.value) || 3)))} className={inputClass} />
                            </Field>
                        ) : null}
                    </div>
                </GroupHeader>
            ) : null}
        </div>
    );
}
