// STAND-IN for core `resources/js/backend/components/input/MultiSelectDropdown.jsx` — SAME props and look (chips in the
// box, a dropdown with a search box, ✓ on picked rows, stays open while picking), in this app's colours (dark mode too).
// Core props: name, required, value, options [{ value, label, image?, country_code?, searchText? }], placeholder,
// searchPlaceholder, emptyText, error, onChange(values[]), onSearchChange, loading, compactSummary, compactSummaryLabel.
// + prototype additions (proposed for core; core ignores them, so pages stay core-compatible):
//   allowCreate + onCreate(text) — "+ নতুন যোগ করুন" when the search finds nothing exact (like core TagsInput allowCreate)
//   findSimilar(text) → option | null — before creating, "আগে থেকে আছে: X — এটা নিন" (no "Squre" / "Square" twins)
//   createLabel(text) — the create row's words · chipNote(option) — small text on a chip, e.g. "নতুন"
// Keyboard: ↑ ↓ move, Enter picks (or creates), Esc closes. The Laravel build deletes this file.

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { cx } from '../../../../lib/format';
import { normalize } from '../../../../lib/search';

export default function MultiSelectDropdown({
    name,
    required,
    value,
    options = [],
    placeholder = 'বাছুন',
    searchPlaceholder = 'খুঁজুন…',
    emptyText = 'কিছু পাওয়া যায়নি।',
    error,
    onChange,
    onSearchChange,
    loading = false,
    compactSummary = false,
    compactSummaryLabel,
    disabled = false,
    allowCreate = false,
    onCreate,
    findSimilar,
    createLabel = (t) => `“${t}” — নতুন যোগ করুন`,
    chipNote,
    'aria-label': ariaLabel,
}) {
    const wrapperRef = useRef(null);
    const dropdownRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [hi, setHi] = useState(0);
    const [pos, setPos] = useState(null);
    const selectedValues = (Array.isArray(value) ? value : []).map(String);
    const selectedOptions = selectedValues.map((v) => options.find((o) => String(o.value) === v) || { value: v, label: v });
    const selectedLabels = selectedOptions.map((o) => o.label);
    const compactSelectionLabel = compactSummaryLabel
        ? compactSummaryLabel({ selectedOptions, options })
        : selectedOptions.length > 1
          ? `${selectedOptions[0].label} +${selectedOptions.length - 1}`
          : selectedOptions[0]?.label;
    const q = normalize(search);
    const filtered = options.filter((o) => !q || normalize([o.label, o.value, o.sub, o.searchText].filter(Boolean).join(' ')).includes(q));
    const typed = search.trim();
    const exact = typed && options.find((o) => normalize(o.label) === q || normalize(String(o.value)) === q);
    const similar = typed && !exact && findSimilar ? findSimilar(typed) : null;
    const canCreate = allowCreate && typed && !exact;
    // rows: the similar suggestion first (when not already in the list), then matches, then "create"
    const showSimilar = similar && !filtered.some((o) => o.value === similar.value);
    const rows = [...(showSimilar ? [{ kind: 'similar', o: similar }] : []), ...filtered.map((o) => ({ kind: 'opt', o })), ...(canCreate ? [{ kind: 'create' }] : [])];

    useEffect(() => {
        if (!open) return undefined;
        const off = (e) => !wrapperRef.current?.contains(e.target) && !dropdownRef.current?.contains(e.target) && setOpen(false);
        document.addEventListener('mousedown', off);
        document.addEventListener('touchstart', off);
        return () => {
            document.removeEventListener('mousedown', off);
            document.removeEventListener('touchstart', off);
        };
    }, [open]);

    const place = useCallback(() => {
        const r = wrapperRef.current?.getBoundingClientRect();
        if (!r) return;
        const gap = 4;
        const pad = 8;
        const below = window.innerHeight - r.bottom - pad;
        const above = r.top - pad;
        const up = below < 300 && above > below;
        const width = Math.min(r.width, window.innerWidth - pad * 2);
        setPos({
            position: 'fixed',
            left: Math.min(Math.max(pad, r.left), window.innerWidth - width - pad),
            top: up ? r.top - gap : r.bottom + gap,
            width,
            maxHeight: Math.max(180, Math.min(340, (up ? above : below) - gap)),
            transform: up ? 'translateY(-100%)' : undefined,
            zIndex: 99999,
        });
    }, []);

    useEffect(() => {
        if (!open) return undefined;
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [open, place]);
    useEffect(() => setHi(0), [search]);

    const toggle = (v) => {
        const s = String(v);
        onChange(selectedValues.includes(s) ? selectedValues.filter((x) => x !== s) : [...selectedValues, s]);
    };
    const remove = (e, v) => {
        e.preventDefault();
        e.stopPropagation();
        onChange(selectedValues.filter((x) => x !== String(v)));
    };
    const choose = (row) => {
        if (!row) return;
        if (row.kind === 'create') {
            onCreate?.(typed);
            setSearch('');
            return;
        }
        if (row.kind === 'similar') {
            if (!selectedValues.includes(String(row.o.value))) toggle(row.o.value);
            setSearch('');
            return;
        }
        toggle(row.o.value);
        if (typed) setSearch(''); // picked from a search → ready for the next one
    };
    const onKey = (e) => {
        if (e.key === 'ArrowDown') (e.preventDefault(), setHi((h) => Math.min(rows.length - 1, h + 1)));
        else if (e.key === 'ArrowUp') (e.preventDefault(), setHi((h) => Math.max(0, h - 1)));
        else if (e.key === 'Enter') (e.preventDefault(), e.stopPropagation(), choose(rows[hi]));
        else if (e.key === 'Escape') (e.stopPropagation(), setOpen(false));
    };

    return (
        <div ref={wrapperRef} className="relative">
            <input type="hidden" name={name} required={required} value={selectedValues.join(',')} readOnly />
            {/* first labelable thing: a tap on the field's <label> text lands here and opens the list (not on a chip's ✕) */}
            <input type="text" readOnly tabIndex={-1} aria-hidden="true" className="sr-only" onClick={() => !disabled && (place(), setOpen(true))} />
            <div
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
                aria-disabled={disabled || undefined}
                title={selectedLabels.length ? selectedLabels.join(', ') : placeholder}
                className={cx(
                    'flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-left text-[15px]',
                    disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                    error ? 'border-rose-500 bg-rose-50' : open ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-line hover:border-slate-300',
                )}
                // preventDefault: inside a <label> (our Field) a click would also "click" the first chip's ✕
                onClick={(e) => (e.preventDefault(), !disabled && (place(), setOpen(true)))}
                onKeyDown={(e) => !disabled && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') && (e.preventDefault(), e.stopPropagation(), place(), setOpen(true))}
            >
                <span className={selectedOptions.length ? 'flex max-h-28 min-w-0 flex-1 flex-wrap gap-1.5 overflow-y-auto' : 'min-w-0 flex-1 truncate text-slate-400'}>
                    {selectedOptions.length && compactSummary ? (
                        <span className="truncate font-medium">{compactSelectionLabel}</span>
                    ) : selectedOptions.length ? (
                        selectedOptions.map((o) => (
                            <span key={o.value} className="inline-flex max-w-full items-center gap-1 rounded-lg bg-slate-100 py-0.5 pl-2 pr-0.5 text-sm font-medium text-slate-700">
                                <span className="truncate">{o.label}</span>
                                {chipNote?.(o) && <span className="text-[11px] font-normal text-muted">{chipNote(o)}</span>}
                                {!disabled && (
                                    <button type="button" className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700" onClick={(e) => remove(e, o.value)} title={`${o.label} বাদ`} aria-label={`${o.label} বাদ`}>
                                        <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                                    </button>
                                )}
                            </span>
                        ))
                    ) : (
                        placeholder
                    )}
                </span>
                <ChevronDown className={cx('h-4 w-4 shrink-0 text-slate-400 transition', open && 'rotate-180')} />
            </div>
            {open && pos
                ? createPortal(
                      <div ref={dropdownRef} style={pos} className="flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-xl">
                          <div className="p-2">
                              <input
                                  autoFocus
                                  type="text"
                                  role="combobox"
                                  aria-expanded="true"
                                  value={search}
                                  placeholder={searchPlaceholder}
                                  className="h-11 w-full rounded-lg border border-brand-500 bg-white px-3 text-[15px] outline-none"
                                  onKeyDown={onKey}
                                  onChange={(e) => {
                                      setSearch(e.target.value);
                                      onSearchChange?.(e.target.value);
                                  }}
                              />
                          </div>
                          <div role="listbox" aria-multiselectable="true" className="min-h-0 flex-1 overflow-y-auto pb-1">
                              {loading && <p role="status" className="px-3 py-2 text-sm text-muted">লোড হচ্ছে…</p>}
                              {rows.map((row, i) => {
                                  if (row.kind === 'similar')
                                      return (
                                          <button key="similar" type="button" onMouseEnter={() => setHi(i)} onClick={() => choose(row)} className={cx('flex w-full items-center gap-2 border-b border-line px-3 py-2.5 text-left text-sm', i === hi ? 'bg-emerald-50' : 'bg-emerald-50/60')}>
                                              <Check className="h-4 w-4 shrink-0 text-emerald-700" />
                                              <span className="min-w-0 flex-1 text-emerald-900">
                                                  আগে থেকে আছে: <b>{row.o.label}</b> — এটা নিন
                                              </span>
                                          </button>
                                      );
                                  if (row.kind === 'create')
                                      return (
                                          <button key="create" type="button" onMouseEnter={() => setHi(i)} onClick={() => choose(row)} className={cx('flex w-full items-center gap-2 border-t border-line px-3 py-2.5 text-left text-sm font-medium text-brand-700', i === hi && 'bg-brand-50')}>
                                              <Plus className="h-4 w-4 shrink-0" />
                                              <span className="min-w-0 flex-1 truncate">{showSimilar ? `তবুও ${createLabel(typed)}` : createLabel(typed)}</span>
                                          </button>
                                      );
                                  const checked = selectedValues.includes(String(row.o.value));
                                  return (
                                      <button
                                          key={row.o.value}
                                          type="button"
                                          role="option"
                                          aria-selected={checked}
                                          title={row.o.label}
                                          onMouseEnter={() => setHi(i)}
                                          onClick={() => choose(row)}
                                          className={cx('flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-[15px]', i === hi ? 'bg-slate-100' : checked ? 'bg-slate-50' : '')}
                                      >
                                          <span className="min-w-0">
                                              <span className="block truncate">{row.o.label}</span>
                                              {row.o.sub && <span className="block truncate text-xs text-muted">{row.o.sub}</span>}
                                          </span>
                                          {checked && <Check className="h-4 w-4 shrink-0 text-brand-700" />}
                                      </button>
                                  );
                              })}
                              {!rows.length && !loading && <p className="px-3 py-3 text-sm text-muted">{emptyText}</p>}
                          </div>
                      </div>,
                      document.body,
                  )
                : null}
        </div>
    );
}
