import { ArrowDown, ArrowUp, Copy, FileUp, LoaderCircle, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { BUILDER_LINK_TYPES, getBuilderLinkVisual } from '@/shared/builderLink';

import api from '@backend/api/axios';
import MediaManagerModal from '@backend/modal/media/MediaManagerModal';

import ImageIconControl from '../controls/ImageIconControl';

const INPUT_CLASS = 'w-full rounded border border-gray-300 px-3 py-2 text-sm';

const createItem = (overrides = {}) => ({
    id: `link_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    typeLabel: '',
    label: '',
    linkType: 'external',
    value: 'https://example.com',
    visualType: 'none',
    image: '',
    iconName: 'ExternalLink',
    iconPosition: 'left',
    openInNewTab: false,
    nofollow: false,
    download: false,
    ariaLabel: '',
    title: '',
    ...overrides,
});

const valueFields = {
    email: ['Email Address', 'info@example.com', 'email'],
    phone: ['Phone Number', '+880 1700 000000', 'tel'],
    whatsapp: ['WhatsApp Number', '+880 1700 000000', 'tel'],
    external: ['External URL', 'https://example.com', 'url'],
};

const pageUrl = (page) => {
    if (page?.is_home) return '/';
    const slug = String(page?.slug || '').replace(/^\/+/, '');
    return slug ? `/${slug}` : '';
};

const moveItem = (items, from, to) => {
    if (to < 0 || to >= items.length) return items;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
};

export default function LinkSettings({ section, handleContentChange }) {
    const content = section?.content || {};
    const legacyItem = createItem({ ...content, id: content?.id || 'legacy_link' });
    const items = Array.isArray(content?.items) && content.items.length ? content.items : [legacyItem];
    const [fileIndex, setFileIndex] = useState(null);
    const [pages, setPages] = useState([]);
    const [pagesLoading, setPagesLoading] = useState(false);
    const [expandedId, setExpandedId] = useState(() => items[0]?.id || 'legacy_link');
    const needsPages = items.some((item) => item?.linkType === 'internal');

    useEffect(() => {
        if (!needsPages || pages.length) return undefined;
        const controller = new AbortController();
        setPagesLoading(true);
        api.get('/page/list', { signal: controller.signal })
            .then((response) => setPages(Array.isArray(response.data?.pages) ? response.data.pages : []))
            .catch((error) => {
                if (error.name !== 'CanceledError' && error.code !== 'ERR_CANCELED') setPages([]);
            })
            .finally(() => {
                if (!controller.signal.aborted) setPagesLoading(false);
            });
        return () => controller.abort();
    }, [needsPages, pages.length]);

    const saveItems = (nextItems) => handleContentChange('items', nextItems);
    const updateItem = (index, key, value) => saveItems(items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [key]: value } : item
    )));
    const changeLinkType = (index, linkType) => {
        const selectedType = BUILDER_LINK_TYPES.find((option) => option.value === linkType);
        saveItems(items.map((item, itemIndex) => (
            itemIndex === index ? {
                ...item,
                linkType,
                typeLabel: selectedType?.label || '',
                visualType: 'icon',
                image: '',
                iconName: selectedType?.icon || 'ExternalLink',
            } : item
        )));
    };
    const addItem = () => {
        const newItem = createItem();
        saveItems([...items, newItem]);
        setExpandedId(newItem.id);
    };
    const duplicateItem = (index) => {
        const duplicatedItem = createItem({
            ...items[index],
            id: `link_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        });
        const next = [...items];
        next.splice(index + 1, 0, duplicatedItem);
        saveItems(next);
        setExpandedId(duplicatedItem.id);
    };
    const removeItem = (index) => {
        const removedId = items[index]?.id || `link_${index}`;
        const next = items.length === 1
            ? [createItem({ value: '' })]
            : items.filter((_, itemIndex) => itemIndex !== index);
        saveItems(next);
        if (expandedId === removedId) setExpandedId(next[Math.min(index, next.length - 1)]?.id || null);
    };

    return (
        <div className="space-y-3">
            {items.map((item, index) => {
                const itemId = item?.id || `link_${index}`;
                const linkType = BUILDER_LINK_TYPES.some((option) => option.value === item?.linkType)
                    ? item.linkType
                    : 'external';
                const visualType = ['none', 'icon', 'image'].includes(item?.visualType) ? item.visualType : 'icon';
                const valueField = valueFields[linkType];
                const visual = getBuilderLinkVisual(item);

                return (
                    <div key={itemId} className="rounded border border-gray-200 bg-white">
                        <div className="flex items-center gap-2 px-3 py-2">
                            <button type="button" title={expandedId === itemId ? 'Collapse link settings' : 'Expand link settings'} onClick={() => setExpandedId(expandedId === itemId ? null : itemId)} className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-gray-700">
                                {item?.label || item?.typeLabel || `Link ${index + 1}`}
                            </button>
                            <button type="button" title="Move up" disabled={index === 0} onClick={() => saveItems(moveItem(items, index, index - 1))} className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                            <button type="button" title="Move down" disabled={index === items.length - 1} onClick={() => saveItems(moveItem(items, index, index + 1))} className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                            <button type="button" title="Duplicate" onClick={() => duplicateItem(index)} className="rounded p-1 text-gray-500 hover:bg-gray-100"><Copy className="h-4 w-4" /></button>
                            <button type="button" title="Remove" onClick={() => removeItem(index)} className="rounded p-1 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                        </div>

                        {expandedId === itemId ? <div className="space-y-3 border-t border-gray-100 p-3">
                            <label className="block"><span className="mb-1 block text-xs text-gray-600">Link Type</span><select value={linkType} onChange={(event) => changeLinkType(index, event.target.value)} className={INPUT_CLASS}>{BUILDER_LINK_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>

                            {linkType === 'internal' ? (
                                <label className="block"><span className="mb-1 flex items-center gap-1 text-xs text-gray-600">Internal Page {pagesLoading ? <LoaderCircle className="h-3 w-3 animate-spin" /> : null}</span><select value={String(item?.value || '')} onChange={(event) => updateItem(index, 'value', event.target.value)} disabled={pagesLoading} className={INPUT_CLASS}><option value="">Select a page</option>{pages.map((page) => { const url = pageUrl(page); return url ? <option key={page.id} value={url}>{page.name}</option> : null; })}</select></label>
                            ) : null}

                            <label className="block"><span className="mb-1 block text-xs text-gray-600">Link text</span><input type="text" value={String(item?.label || '')} onChange={(event) => updateItem(index, 'label', event.target.value)} placeholder="e.g. App Store, Read more, or a phone number" className={INPUT_CLASS} /></label>
                            <label className="block"><span className="mb-1 block text-xs text-gray-600">Sub link text (optional)</span><input type="text" value={String(item?.typeLabel || '')} onChange={(event) => updateItem(index, 'typeLabel', event.target.value)} placeholder="e.g. Download on" className={INPUT_CLASS} /></label>

                            {valueField ? <label className="block"><span className="mb-1 block text-xs text-gray-600">{valueField[0]}</span><input type={valueField[2]} value={String(item?.value || '')} onChange={(event) => updateItem(index, 'value', event.target.value)} placeholder={valueField[1]} className={INPUT_CLASS} /></label> : null}

                            {linkType === 'file' ? (
                                <div className="rounded border border-gray-200 p-3">
                                    <label className="block"><span className="mb-1 block text-xs text-gray-600">File URL / Path</span><input type="text" value={String(item?.value || '')} onChange={(event) => updateItem(index, 'value', event.target.value)} placeholder="/storage/files/document.pdf" className={INPUT_CLASS} /></label>
                                    {item?.value ? <div className="mt-2 flex items-center gap-2 rounded bg-gray-50 px-2 py-2"><FileUp className="h-4 w-4 text-blue-600" /><span className="min-w-0 flex-1 truncate text-xs">{String(item.value)}</span><button type="button" onClick={() => updateItem(index, 'value', '')} className="text-red-600"><X className="h-4 w-4" /></button></div> : null}
                                    <button type="button" onClick={() => setFileIndex(index)} className="mt-2 w-full rounded border border-dashed border-blue-300 px-3 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50">Choose from Media</button>
                                </div>
                            ) : null}

                            <ImageIconControl value={{ imageSource: visual.type === 'image' ? item.imageSource || 'url' : visual.type, image: visual.value }} onChange={(media) => saveItems(items.map((current, itemIndex) => itemIndex === index ? { ...current, visualType: media.imageSource === 'none' ? 'none' : media.imageSource === 'icon' ? 'icon' : 'image', imageSource: media.imageSource, iconMode: 'custom', ...(media.imageSource === 'icon' ? { iconName: media.image } : media.imageSource !== 'none' ? { image: media.image } : {}) } : current))} />
                            {visualType !== 'none' ? <label className="block"><span className="mb-1 block text-xs text-gray-600">Image / Icon Position</span><select value={item.iconPosition || 'left'} onChange={(event) => updateItem(index, 'iconPosition', event.target.value)} className={INPUT_CLASS}>{['left', 'right', 'top', 'bottom'].map((position) => <option key={position} value={position}>{position}</option>)}</select></label> : null}

                            <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={Boolean(item.nofollow)} onChange={(event) => updateItem(index, 'nofollow', event.target.checked)} />Nofollow</label>
                            {linkType === 'file' ? <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={Boolean(item.download)} onChange={(event) => updateItem(index, 'download', event.target.checked)} />Download file</label> : null}
                            <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={item?.openInNewTab === true} onChange={(event) => updateItem(index, 'openInNewTab', event.target.checked)} />Open in new tab</label>
                        </div> : null}
                    </div>
                );
            })}

            <button type="button" onClick={addItem} className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-blue-300 px-3 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-50"><Plus className="h-4 w-4" />Add Link</button>

            <MediaManagerModal isOpen={fileIndex !== null} onClose={() => setFileIndex(null)} onSelect={(fileUrl) => { if (fileUrl && fileIndex !== null) updateItem(fileIndex, 'value', String(fileUrl)); setFileIndex(null); }} fileType="all" showFileTypeFilter multiSelect={false} multiUpload={false} />
        </div>
    );
}
