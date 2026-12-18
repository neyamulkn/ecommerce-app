import { useEffect, useRef, useState } from 'react';

import { resolveResponsiveNumber, resolveResponsiveValue } from './useInlineStyle';

/** Dropdown of the category filter: a button with a caret and a list below it (the browser's own select list cannot be styled). */
function FilterDropdown({ label, options, selectedId, onChange, controlStyle, alignMenuRight = false }) {
    const [open, setOpen] = useState(false);
    const root = useRef(null);
    const current = options.find((option) => option.id === selectedId) || options[0];

    useEffect(() => {
        if (!open) return undefined;

        const close = (event) => {
            if (!root.current?.contains(event.target)) setOpen(false);
        };
        const onKey = (event) => {
            if (event.key === 'Escape') setOpen(false);
        };

        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', onKey);

        return () => {
            document.removeEventListener('pointerdown', close);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return <div ref={root} className="relative inline-block min-w-0 max-w-full">
        <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen((value) => !value)}
            className="inline-flex min-w-0 max-w-full cursor-pointer items-center justify-between gap-3 border border-[var(--cards-filter-border)] bg-[var(--cards-filter-bg)] text-[var(--cards-filter-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
            style={controlStyle}>
            <span className="truncate">{current?.label}</span>
            <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true" className={'shrink-0 transition-transform ' + (open ? 'rotate-180' : '')}><path d="M0 0h10L5 6z" fill="currentColor" /></svg>
        </button>
        {open ? <ul role="listbox" aria-label={label} className={(alignMenuRight ? 'right-0' : 'left-0') + ' absolute top-full z-30 mt-1 min-w-full overflow-hidden rounded-xl border border-[var(--cards-filter-border)] bg-white py-1 shadow-lg'}>
            {options.map((option) => {
                const active = option.id === selectedId;

                return <li key={option.id} role="option" aria-selected={active}>
                    <button type="button" onClick={() => { onChange(option.id); setOpen(false); }}
                        className={'block w-full cursor-pointer whitespace-nowrap px-4 py-2 text-left text-[var(--cards-filter-text)] transition-colors hover:bg-[var(--cards-filter-hover-bg)] hover:text-[var(--cards-filter-hover-text)] ' + (active ? 'bg-[var(--cards-filter-hover-bg)] font-semibold' : '')}>
                        {option.label}
                    </button>
                </li>;
            })}
        </ul> : null}
    </div>;
}

/** `inline`: the filter sits beside the widget title, so it has no space below and its menu opens from the right edge. */
export default function CardsCategoryFilter({ data, settings, categories, selectedId, onChange, deviceType, activeDevice, inline = false }) {
    const tabs = settings.filterDisplay === 'tabs';
    const alignment = (device) => ({ left: 'flex-start', center: 'center', right: 'flex-end' }[resolveResponsiveValue(settings.filterAlignment, device, 'left')] || 'flex-start');
    const fontSize = (device) => resolveResponsiveNumber(settings.filterFontSizeByDevice, device, 14, 10, 28) + 'px';
    const controlStyle = {
        padding: `${Math.max(0, Number(settings.filterPaddingY ?? 8))}px ${Math.max(0, Number(settings.filterPaddingX ?? 16))}px`,
        borderRadius: Math.max(0, Number(settings.filterRadius ?? 8)),
    };
    const options = [{ id: '', label: data.filterAllLabel || 'All cards' }, ...categories];

    return <div
        className="flex min-w-0 flex-wrap items-center justify-[var(--cards-filter-align-mobile)] text-[length:var(--cards-filter-font-mobile)] md:justify-[var(--cards-filter-align-tablet)] md:text-[length:var(--cards-filter-font-tablet)] lg:justify-[var(--cards-filter-align-desktop)] lg:text-[length:var(--cards-filter-font-desktop)]"
        style={{
            ...Object.fromEntries(['desktop', 'tablet', 'mobile'].flatMap((device) => [
                ['--cards-filter-align-' + device, alignment(device)],
                ['--cards-filter-font-' + device, fontSize(device)],
            ])),
            '--cards-filter-text': settings.filterTextColor || '#475569',
            '--cards-filter-bg': settings.filterBgColor || '#ffffff',
            '--cards-filter-border': settings.filterBorderColor || '#e2e8f0',
            '--cards-filter-hover-text': settings.filterHoverTextColor || '#1d4ed8',
            '--cards-filter-hover-bg': settings.filterHoverBgColor || '#eff6ff',
            justifyContent: deviceType ? alignment(activeDevice) : undefined,
            fontSize: deviceType ? fontSize(activeDevice) : undefined,
            gap: Math.max(0, Number(settings.filterGap ?? (tabs ? 8 : 12))),
            marginBottom: inline ? 0 : Math.max(0, Number(settings.filterBottomGap ?? 20)),
            color: settings.filterTextColor || '#475569',
        }}
        role={tabs ? 'group' : undefined}
        aria-label={tabs ? data.filterLabel || 'Category' : undefined}
    >
        {tabs ? options.map((category) => {
            const active = category.id === selectedId;
            return <button key={category.id} type="button" aria-pressed={active} onClick={() => onChange(category.id)}
                className="max-w-full cursor-pointer break-words border border-[var(--cards-filter-border)] bg-[var(--cards-filter-bg)] px-4 py-2 text-[var(--cards-filter-text)] transition-colors hover:bg-[var(--cards-filter-hover-bg)] hover:text-[var(--cards-filter-hover-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                style={{ ...controlStyle, ...(active ? { color: settings.filterActiveTextColor || '#ffffff', backgroundColor: settings.filterActiveBgColor || '#2563eb', borderColor: settings.filterActiveBgColor || '#2563eb' } : {}) }}
            >{category.label}</button>;
        }) : <div className="flex min-w-0 max-w-full flex-wrap items-center" style={{ gap: 'inherit' }}>
            {data.filterLabel !== '' ? <span>{data.filterLabel || 'Category'}</span> : null}
            <FilterDropdown label={data.filterLabel || 'Category'} options={options} selectedId={selectedId} onChange={onChange} controlStyle={controlStyle} alignMenuRight={inline} />
        </div>}
    </div>;
}
