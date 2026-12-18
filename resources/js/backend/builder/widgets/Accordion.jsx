import { ChevronDown, Minus, Plus, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';

import RichTextContent from '@backend/components/text-editor/RichTextContent';

import useAccordionItems from './helpers/useAccordionItems';

const value = (settings, key, fallback) => settings?.[key] ?? fallback;

const safeLink = (input, fallback = '#') => {
    const link = String(input || '').trim();
    return /^(#|\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(link) ? link : fallback;
};

export default function Accordion({ data = {}, settings = {} }) {
    const componentId = useId().replace(/:/g, '');
    const { items, loading: savedLoading, error: savedError } = useAccordionItems(data);
    const [searchText, setSearchText] = useState('');
    const sourceMode = data?.sourceMode === 'saved' ? 'saved' : 'manual';
    const allowMultiple = Boolean(value(settings, 'allowMultiple', false));
    const openFirst = value(settings, 'openFirst', true) !== false;
    const showSearch = Boolean(value(settings, 'showSearch', false));
    const iconType = value(settings, 'iconType', 'plus') === 'chevron' ? 'chevron' : 'plus';
    const iconPosition = value(settings, 'iconPosition', 'right') === 'left' ? 'left' : 'right';
    const transitionDuration = Math.max(100, Number(value(settings, 'transitionDuration', 300)) || 300);
    const itemGap = Math.max(0, Number(value(settings, 'itemGap', 12)) || 0);
    const radius = Math.max(0, Number(value(settings, 'radius', 16)) || 0);
    const maxWidth = Math.max(280, Number(value(settings, 'maxWidth', 900)) || 900);
    const paddingY = Math.max(0, Number(value(settings, 'paddingY', 32)) || 0);
    const headingAlign = ['left', 'center', 'right'].includes(value(settings, 'headingAlign', 'center'))
        ? value(settings, 'headingAlign', 'center')
        : 'center';
    const titleSize = Math.max(20, Number(value(settings, 'headingSize', 40)) || 40);
    const questionSize = Math.max(12, Number(value(settings, 'titleSize', 16)) || 16);
    const contentSize = Math.max(11, Number(value(settings, 'contentSize', 15)) || 15);
    const showBorder = value(settings, 'showBorder', true) !== false;
    const showShadow = value(settings, 'showShadow', true) !== false;
    const [openIndexes, setOpenIndexes] = useState(() => (openFirst && items.length ? [0] : []));

    const filteredItems = useMemo(() => {
        const query = searchText.trim().toLowerCase();
        if (!query) return items;

        return items.filter((item) => (
            String(item?.title || '').toLowerCase().includes(query)
            || String(item?.content || '').toLowerCase().includes(query)
        ));
    }, [items, searchText]);

    useEffect(() => {
        setOpenIndexes((current) => {
            const valid = current.filter((index) => index >= 0 && index < filteredItems.length);
            if (valid.length || !openFirst || filteredItems.length === 0) return valid;
            return [0];
        });
    }, [filteredItems.length, openFirst]);

    const toggle = (index) => {
        setOpenIndexes((current) => {
            const isOpen = current.includes(index);
            if (!allowMultiple) return isOpen ? [] : [index];
            return isOpen ? current.filter((item) => item !== index) : [...current, index];
        });
    };

    const renderIcon = (isOpen) => {
        if (iconType === 'chevron') {
            return <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />;
        }

        return isOpen ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />;
    };

    const helpVisible = Boolean(data?.helpTitle || data?.helpDescription || data?.helpButtonText);

    return (
        <section style={{ paddingBlock: `${paddingY}px` }}>
            <div className="mx-auto" style={{ maxWidth }}>
                {(data?.eyebrow || data?.title || data?.subtitle) ? (
                    <header className="mb-10" style={{ textAlign: headingAlign }}>
                        {data?.eyebrow ? (
                            <p
                                className="mb-3 text-xs font-bold uppercase tracking-[0.22em]"
                                style={{ color: value(settings, 'eyebrowColor', '#2563eb') }}
                            >
                                {data.eyebrow}
                            </p>
                        ) : null}
                        {data?.title ? (
                            <h2
                                className="m-0 font-extrabold tracking-tight"
                                style={{ color: value(settings, 'headingColor', '#0f172a'), fontSize: titleSize, lineHeight: 1.15 }}
                            >
                                {data.title}
                            </h2>
                        ) : null}
                        {data?.subtitle ? (
                            <p
                                className={`mt-4 leading-relaxed ${headingAlign === 'center' ? 'mx-auto' : ''}`}
                                style={{ color: value(settings, 'subtitleColor', '#64748b'), maxWidth: 680 }}
                            >
                                {data.subtitle}
                            </p>
                        ) : null}
                    </header>
                ) : null}

                {sourceMode === 'saved' && savedLoading ? (
                    <div
                        className="h-40 animate-pulse rounded-2xl bg-slate-100"
                        aria-label="Loading FAQs"
                    />
                ) : sourceMode === 'saved' && savedError ? (
                    <p className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-700">
                        Questions are temporarily unavailable.
                    </p>
                ) : items.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
                        No FAQs are available yet.
                    </p>
                ) : (
                    <>
                {showSearch ? (
                    <label className="relative mb-5 block">
                        <span className="sr-only">Search questions</span>
                        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={searchText}
                            onChange={(event) => setSearchText(event.target.value)}
                            placeholder={data?.searchPlaceholder || 'Search questions...'}
                            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-800 outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
                        />
                    </label>
                ) : null}

                <div className="flex flex-col" style={{ gap: itemGap }}>
                    {filteredItems.map((item, index) => {
                        const isOpen = openIndexes.includes(index);
                        const panelId = `${componentId}-panel-${index}`;
                        const buttonId = `${componentId}-button-${index}`;

                        return (
                            <article
                                key={`${item.title || 'faq'}-${index}`}
                                className="overflow-hidden transition-[border-color,box-shadow,background-color]"
                                style={{
                                    backgroundColor: isOpen
                                        ? value(settings, 'openBackground', '#ffffff')
                                        : value(settings, 'headerBg', '#ffffff'),
                                    border: showBorder
                                        ? `1px solid ${isOpen ? value(settings, 'activeBorderColor', '#93c5fd') : value(settings, 'borderColor', '#e2e8f0')}`
                                        : 'none',
                                    borderRadius: radius,
                                    boxShadow: showShadow ? '0 10px 30px -22px rgba(15, 23, 42, 0.55)' : 'none',
                                }}
                            >
                                <h3 className="m-0">
                                    <button
                                        id={buttonId}
                                        type="button"
                                        aria-expanded={isOpen}
                                        aria-controls={panelId}
                                        onClick={() => toggle(index)}
                                        className={`flex w-full items-center gap-4 px-5 py-4 text-left sm:px-6 sm:py-5 ${iconPosition === 'right' ? 'justify-between' : ''}`}
                                    >
                                        {iconPosition === 'left' ? (
                                            <span
                                                className="grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors"
                                                style={{
                                                    backgroundColor: isOpen ? value(settings, 'activeIconBackground', '#2563eb') : value(settings, 'iconBackground', '#eff6ff'),
                                                    color: isOpen ? value(settings, 'activeIconColor', '#ffffff') : value(settings, 'iconColor', '#2563eb'),
                                                }}
                                            >
                                                {renderIcon(isOpen)}
                                            </span>
                                        ) : null}
                                        <span
                                            className="flex-1 font-bold transition-colors"
                                            style={{
                                                color: isOpen ? value(settings, 'activeQuestionColor', '#2563eb') : value(settings, 'questionColor', '#0f172a'),
                                                fontSize: questionSize,
                                            }}
                                        >
                                            {item.title || `Question ${index + 1}`}
                                        </span>
                                        {iconPosition === 'right' ? (
                                            <span
                                                className="grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors"
                                                style={{
                                                    backgroundColor: isOpen ? value(settings, 'activeIconBackground', '#2563eb') : value(settings, 'iconBackground', '#eff6ff'),
                                                    color: isOpen ? value(settings, 'activeIconColor', '#ffffff') : value(settings, 'iconColor', '#2563eb'),
                                                }}
                                            >
                                                {renderIcon(isOpen)}
                                            </span>
                                        ) : null}
                                    </button>
                                </h3>

                                <div
                                    id={panelId}
                                    role="region"
                                    aria-labelledby={buttonId}
                                    className="grid"
                                    style={{
                                        gridTemplateRows: isOpen ? '1fr' : '0fr',
                                        opacity: isOpen ? 1 : 0,
                                        transition: `grid-template-rows ${transitionDuration}ms ease, opacity ${transitionDuration}ms ease`,
                                    }}
                                >
                                    <div className="overflow-hidden">
                                        <RichTextContent
                                            value={item.content}
                                            className="px-5 pb-5 leading-relaxed sm:px-6"
                                            style={{ color: value(settings, 'contentColor', '#64748b'), fontSize: contentSize }}
                                        />
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>

                {filteredItems.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">No matching questions found.</p>
                ) : null}
                    </>
                )}

                {helpVisible ? (
                    <div
                        className="mt-8 flex flex-col items-start justify-between gap-5 px-6 py-5 text-white sm:flex-row sm:items-center"
                        style={{ backgroundColor: value(settings, 'helpBackground', '#0f2f57'), borderRadius: radius }}
                    >
                        <div>
                            {data?.helpTitle ? <p className="font-bold">{data.helpTitle}</p> : null}
                            {data?.helpDescription ? <p className="mt-1 text-sm text-white/70">{data.helpDescription}</p> : null}
                        </div>
                        {data?.helpButtonText ? (
                            <a
                                href={safeLink(data?.helpButtonLink)}
                                target={data?.helpButtonNewTab ? '_blank' : undefined}
                                rel={data?.helpButtonNewTab ? 'noopener noreferrer' : undefined}
                                className="inline-flex shrink-0 items-center justify-center rounded-full px-5 py-3 text-sm font-bold no-underline transition-transform hover:-translate-y-0.5"
                                style={{
                                    backgroundColor: value(settings, 'helpButtonBackground', '#2563eb'),
                                    color: value(settings, 'helpButtonColor', '#ffffff'),
                                }}
                            >
                                {data.helpButtonText}
                            </a>
                        ) : null}
                    </div>
                ) : null}
            </div>
        </section>
    );
}
