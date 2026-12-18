// STAND-IN for core `resources/js/backend/components/table/DataTableFilters.jsx` — SAME props, prototype look.
// Pages import it exactly like core (`@backend/components/table/DataTableFilters`); the Laravel build deletes this file.
// Core can't be copied as-is (framer-motion, AsyncSearchableSelect, StaffSelect, DateRangeInput, core Button / colours).
//
// Props (core): fields, filters, setFilters, manual = true, minCharSearch, debounceMs = 400, onChange, onSearch, onReset,
//   title, variant = 'inline' | 'toolbar' | 'compact' | 'dropdown', className, actionsClassName, actionButtonName,
//   resetVisible, compactReset, toolbarActions, dropdownClassName, dropdownGridClassName.
// Field types here: search, text, number, date, select, date-range (startName / endName), toggle, radio, multi-select.
//   (async-searchable-select / staff-select → rendered as select with field.options.)
// Layout: wide screens = the labelled row (owner's pick, like "LEAD CREATED DATE / SOURCE / STATUS"); phones (<640px) =
//   search box + "ফিল্টার (N)" → bottom sheet with the same fields (proposed for core — needs owner OK).
// Text defaults are Bangla here; core's are English (core gap: should go through t()).

import { useEffect, useRef, useState } from 'react';
import { Filter, RotateCcw, Search } from 'lucide-react';
import { Button, Input, Select, Sheet } from '../../../../ui/kit';
import { cx, digits, getFormatLang } from '../../../../lib/format';
// English mode: the toolbar words follow the app language (shared stand-in; core uses t())
const W = (bn, en) => (getFormatLang() === 'en' ? en : bn);
import DateRangePicker from '../../../../ui/DateRangePicker';

const isSearch = (f) => f.name === 'search' || f.type === 'search';
const startOf = (f) => f.startName || f.name;
const endOf = (f) => f.endName || `${f.name}_end`;

function valueOf(filters, f) {
    if (f.type === 'date-range') return [filters[startOf(f)], filters[endOf(f)]].filter(Boolean);
    return filters[f.name];
}
function hasValue(v) {
    if (Array.isArray(v)) return v.length > 0;
    if (v && typeof v === 'object') return Object.values(v).some((x) => x !== '' && x != null);
    return v !== '' && v != null && v !== false;
}
const emptyOf = (f) => (f.type === 'multi-select' || f.type === 'checkbox' ? [] : f.type === 'range' ? {} : '');

export default function DataTableFilters({
    fields = [],
    filters = {},
    setFilters,
    manual = true,
    minCharSearch = {},
    debounceMs = 400,
    onChange,
    onSearch,
    onReset,
    title,
    variant = 'inline',
    className,
    actionsClassName,
    actionButtonName,
    resetVisible = true,
    toolbarActions = null,
    dropdownGridClassName,
}) {
    const [sheet, setSheet] = useState(false);
    const [panel, setPanel] = useState(false); // dropdown variant: the panel under "ফিল্টার" (wide screens)
    const panelRef = useRef(null);
    useEffect(() => {
        if (!panel) return;
        // close on a click outside (a native <select>'s own list is inside the panel, so it stays open)
        // a calendar opened from inside the panel (ui/DateRangePicker) lives in its own layer — a click there is not "outside"
        const off = (e) => !panelRef.current?.contains(e.target) && !e.target?.closest?.('[data-nested-layer]') && setPanel(false);
        const esc = (e) => e.key === 'Escape' && !document.querySelector('[data-nested-layer]') && setPanel(false); // Esc closes the calendar first
        document.addEventListener('mousedown', off);
        document.addEventListener('keydown', esc);
        return () => (document.removeEventListener('mousedown', off), document.removeEventListener('keydown', esc));
    }, [panel]);
    const first = useRef(true);
    const searchRef = useRef(onSearch);
    useEffect(() => {
        searchRef.current = onSearch;
    }, [onSearch]);

    // manual={false}: search by itself after typing stops (same rule as core, incl. minCharSearch)
    const key = JSON.stringify(fields.map((f) => valueOf(filters, f)));
    useEffect(() => {
        if (manual) return;
        if (first.current) {
            first.current = false;
            return;
        }
        const ok = Object.entries(minCharSearch).every(([k, min]) => typeof filters[k] !== 'string' || !filters[k].length || filters[k].length >= min);
        if (!ok) return;
        const t = setTimeout(() => searchRef.current?.(filters), debounceMs);
        return () => clearTimeout(t);
    }, [key, manual]); // eslint-disable-line react-hooks/exhaustive-deps

    // "তারিখ বাছুন" (custom) just picked → the date field that appears opens its calendar at once (only then, not every time
    // the panel is reopened)
    const [pickDates, setPickDates] = useState(false);
    const update = (name, value) => {
        if (value === 'custom') setPickDates(true);
        setFilters((cur) => ({ ...cur, [name]: value }));
        onChange?.(name, value);
    };
    const clearAll = () => {
        if (onReset) return onReset();
        setFilters((cur) => {
            const next = { ...cur };
            for (const f of fields) {
                if (f.type === 'date-range') {
                    next[startOf(f)] = '';
                    next[endOf(f)] = '';
                } else next[f.name] = emptyOf(f);
            }
            return next;
        });
    };

    const searchFields = fields.filter((f) => isSearch(f) || f.showInToolbar);
    const otherFields = fields.filter((f) => !searchFields.includes(f));
    // phones: only the search box stays in the row; every other field (key selects too) is in the ফিল্টার sheet
    const phoneSearch = fields.filter(isSearch);
    const sheetFields = fields.filter((f) => !isSearch(f));
    const activeSheet = sheetFields.filter((f) => (typeof f.isActiveFilter === 'function' ? f.isActiveFilter(valueOf(filters, f), filters) : hasValue(valueOf(filters, f)))).length;
    const active = otherFields.filter((f) => (typeof f.isActiveFilter === 'function' ? f.isActiveFilter(valueOf(filters, f), filters) : hasValue(valueOf(filters, f)))).length;
    const anyActive = fields.some((f) => hasValue(valueOf(filters, f)));

    const control = (f) => {
        const v = filters[f.name];
        if (f.type === 'toggle') {
            const on = v === (f.toggleValue ?? true);
            return (
                <button type="button" aria-pressed={on} onClick={() => update(f.name, on ? '' : f.toggleValue ?? true)} className={cx('inline-flex h-11 w-full items-center justify-center rounded-xl px-3 text-sm font-medium ring-1 transition', on ? 'bg-brand-50 text-brand-800 ring-brand-300' : 'bg-white text-ink ring-line hover:bg-slate-50')}>
                    {f.label || 'চালু'}
                </button>
            );
        }
        if (f.type === 'radio')
            return (
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={f.label}>
                    {(f.options || []).map((o) => (
                        <button key={o.value} type="button" role="radio" aria-checked={String(v ?? '') === String(o.value)} onClick={() => update(f.name, o.value)} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', String(v ?? '') === String(o.value) ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                            {o.label}
                        </button>
                    ))}
                </div>
            );
        if (['select', 'async-searchable-select', 'staff-select'].includes(f.type))
            return (
                <Select value={v ?? ''} onChange={(e) => update(f.name, e.target.value)} className={f.inputClassName} aria-label={f.label || f.placeholder}>
                    <option value="">{f.placeholder || 'সব'}</option>
                    {(f.options || []).map((o) => (
                        <option key={o.value} value={o.value}>
                            {o.label}
                        </option>
                    ))}
                </Select>
            );
        if (f.type === 'multi-select')
            return (
                <div className="flex flex-wrap gap-1.5">
                    {(f.options || []).map((o) => {
                        const on = Array.isArray(v) && v.includes(o.value);
                        return (
                            <button key={o.value} type="button" aria-pressed={on} onClick={() => update(f.name, on ? v.filter((x) => x !== o.value) : [...(Array.isArray(v) ? v : []), o.value])} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', on ? 'bg-brand-50 text-brand-800 ring-brand-300' : 'bg-white ring-line')}>
                                {o.label}
                            </button>
                        );
                    })}
                </div>
            );
        // one range calendar (ui/DateRangePicker — core's DateRangeInput, made better: quick picks, two months on laptops,
        // bottom sheet on phones) instead of two separate date boxes (owner 2026-11-24)
        if (f.type === 'date-range')
            return (
                <DateRangePicker
                    label={f.label || 'তারিখ'}
                    value={{ from: filters[startOf(f)] || '', to: filters[endOf(f)] || '' }}
                    min={f.min}
                    max={f.max ?? null}
                    className="w-full"
                    autoOpen={f.autoOpen ?? pickDates} /* opens right after "তারিখ বাছুন" is picked — no second tap */
                    onOpened={() => setPickDates(false)}
                    onChange={({ from, to }) => (setFilters((c) => ({ ...c, [startOf(f)]: from, [endOf(f)]: to })), onChange?.(f.name, { start: from, end: to }))}
                />
            );
        return (
            <div className="relative">
                {isSearch(f) && <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />}
                <Input type={isSearch(f) ? 'search' : f.type || 'text'} value={v ?? ''} placeholder={f.placeholder || f.label || ''} aria-label={f.label || f.placeholder} onChange={(e) => update(f.name, e.target.value)} className={cx(isSearch(f) && 'pl-9', f.inputClassName)} />
            </div>
        );
    };

    const labelled = (f, extra) => (
        <label key={f.name} className={cx('block min-w-0', extra, f.className)}>
            {f.label && f.type !== 'toggle' && <span className="mb-1 block text-xs font-semibold tracking-wide text-muted">{f.label}</span>}
            {control(f)}
        </label>
    );
    const width = (f) => (isSearch(f) ? 'sm:w-72' : ['date-range', 'multi-select', 'radio'].includes(f.type) ? 'sm:w-72' : 'sm:w-48');

    const buttons = (manual || onReset || anyActive) && (
        <div className={cx('flex shrink-0 items-end gap-2', actionsClassName)}>
            {manual && (
                <Button type="submit">
                    <Search className="h-4 w-4" /> {actionButtonName ?? W('খুঁজুন', 'Search')}
                </Button>
            )}
            {resetVisible && anyActive && (
                <Button type="button" variant="outline" onClick={clearAll}>
                    <RotateCcw className="h-4 w-4" /> {'সব বাদ'}
                </Button>
            )}
        </div>
    );

    if (!fields.length) return null;
    const submit = (e) => {
        e.preventDefault();
        onSearch?.(filters);
    };
    const showLabels = variant === 'inline';
    const dd = variant === 'dropdown';

    return (
        // dropdown variant = core's "card header" (CRM leads): the bar is the TOP of the table's card — rounded top, the
        // table right under it (sibling rule on .data-table-shell, the class DataTable carries). Phones keep the
        // separate box (the list there is cards, not the table).
        <form
            onSubmit={submit}
            className={cx(
                'rounded-2xl bg-white p-3 ring-1 ring-line sm:p-4',
                className,
                dd && 'relative z-20 md:!mb-0 md:rounded-b-none md:border-b md:border-line md:py-3 [&+.data-table-shell]:md:!mt-0 [&+.data-table-shell]:md:rounded-t-none [&+div>.data-table-shell]:md:rounded-t-none',
            )}
        >
            {title && <div className={cx('font-semibold', dd ? 'hidden' : 'mb-2')}>{title}</div>}

            {/* wide screens: dropdown variant = title left · search, key selects (showInToolbar), ফিল্টার ▾ panel right */}
            {dd ? (
                <div className="hidden items-center justify-between gap-3 sm:flex">
                    <div className="min-w-0 truncate text-base font-semibold">{title}</div>
                    <div className="flex min-w-0 items-center gap-2">
                        {searchFields.map((f) => (
                            <div key={f.name} className={cx(isSearch(f) ? 'w-64' : 'w-44', f.toolbarClassName)}>
                                {control(f)}
                            </div>
                        ))}
                        {otherFields.length > 0 && (
                            <div ref={panelRef} className="relative">
                                <Button type="button" variant="outline" aria-expanded={panel} onClick={() => setPanel((o) => !o)} className={cx(active > 0 && 'border-brand-500 text-brand-800')}>
                                    <Filter className="h-4 w-4" /> {W('ফিল্টার', 'Filter')}
                                    {active > 0 && <span className="rounded-full bg-brand-700 px-1.5 text-xs text-white">{digits(active)}</span>}
                                </Button>
                                {panel && (
                                    <div className="absolute right-0 top-[calc(100%+8px)] z-30 w-[min(340px,calc(100vw-2rem))] rounded-2xl bg-white p-4 shadow-xl ring-1 ring-line">
                                        <div className={cx('grid gap-4', dropdownGridClassName)}>{otherFields.map((f) => labelled(f))}</div>
                                        <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                                            <button type="button" onClick={clearAll} className="min-h-9 text-sm font-medium text-muted hover:text-brand-700">
                                                {'সব বাদ'}
                                            </button>
                                            <button type="button" onClick={() => (manual && onSearch?.(filters), setPanel(false))} className="min-h-9 text-sm font-semibold text-brand-700">
                                                {W('ঠিক আছে', 'Done')}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                        {toolbarActions}
                    </div>
                </div>
            ) : (
                <div className="hidden flex-wrap items-end gap-3 sm:flex">
                    {fields.map((f) => labelled(showLabels ? f : { ...f, label: f.type === 'toggle' ? f.label : null }, cx('w-full flex-none', width(f), f.inlineClassName)))}
                    {buttons}
                    {toolbarActions}
                </div>
            )}

            {/* phones: search + ফিল্টার (N) → sheet */}
            <div className="flex items-center gap-2 sm:hidden">
                {phoneSearch.length ? phoneSearch.map((f) => <div key={f.name} className="min-w-0 flex-1">{control(f)}</div>) : <div className="flex-1 text-sm text-muted">{active ? W(`${digits(active)}টা ফিল্টার চালু`, `${active} filters on`) : W('সব দেখাচ্ছে', 'Showing all')}</div>}
                {sheetFields.length > 0 && (
                    <Button type="button" variant="outline" onClick={() => setSheet(true)} className="shrink-0">
                        <Filter className="h-4 w-4" /> {W('ফিল্টার', 'Filter')}
                        {activeSheet > 0 && <span className="rounded-full bg-brand-700 px-1.5 text-xs text-white">{digits(activeSheet)}</span>}
                    </Button>
                )}
            </div>

            <Sheet
                open={sheet}
                onClose={() => setSheet(false)}
                title={W('ফিল্টার', 'Filter')}
                footer={
                    <>
                        <Button type="button" variant="ghost" className="mr-auto" onClick={clearAll}>
                            {'সব বাদ'}
                        </Button>
                        <Button
                            type="button"
                            onClick={() => {
                                if (manual) onSearch?.(filters);
                                setSheet(false);
                            }}
                        >
                            {'দেখান'}
                        </Button>
                    </>
                }
            >
                <div className={cx('grid gap-4', dropdownGridClassName)}>{sheetFields.map((f) => labelled(f))}</div>
            </Sheet>
        </form>
    );
}
