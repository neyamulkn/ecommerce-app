// Searchable pick-from-list with "+ কাস্টম হিসেবে যোগ" at the bottom (the Admin list first; the shop's own word only
// when the list has nothing). Used by Add medicine for brand, generic, form, category and company.
// Keyboard: ↑ ↓ to move, Enter to pick, Esc to close. Shows at most `limit` rows (the master is ~35k — search first).

import { useEffect, useRef, useState } from 'react';
import { Plus, Search, Check } from 'lucide-react';
import { cx, lx } from '../lib/format';
import { normalize } from '../lib/search';

/**
 * value: shown text · options: [{ value, label?, sub? }] or a search function (q) → options
 * onPick(value, option|null) — option null = custom text · custom: allow "+ add" (default true)
 */
export default function ComboPick({ value, options, onPick, placeholder, custom = true, customHint: customHintIn, limit = 30, autoFocus, 'aria-label': ariaLabel, isCustom }) {
    const customHint = customHintIn ?? lx('কাস্টম হিসেবে যোগ করুন', 'add as custom');
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState(null); // null = not typing (show the value)
    const [hi, setHi] = useState(0);
    const box = useRef(null);
    const text = q ?? value ?? '';
    const all = typeof options === 'function' ? options(text) : options;
    const nq = normalize(text);
    const list = (typeof options === 'function' || !nq ? all : all.filter((o) => normalize(`${o.label || o.value} ${o.sub || ''}`).includes(nq))).slice(0, limit);
    const exact = list.some((o) => normalize(o.label || o.value) === nq || normalize(o.value) === nq);
    const showAdd = custom && text.trim() && !exact;
    const rows = list.length + (showAdd ? 1 : 0);

    useEffect(() => {
        if (!open) return undefined;
        const off = (e) => !box.current?.contains(e.target) && (setOpen(false), setQ(null));
        document.addEventListener('pointerdown', off);
        return () => document.removeEventListener('pointerdown', off);
    }, [open]);

    const pick = (o) => {
        if (o) onPick(o.value, o);
        else onPick(text.trim(), null);
        setQ(null);
        setOpen(false);
    };
    const key = (e) => {
        if (e.key === 'ArrowDown') (e.preventDefault(), setOpen(true), setHi((h) => Math.min(rows - 1, h + 1)));
        else if (e.key === 'ArrowUp') (e.preventDefault(), setHi((h) => Math.max(0, h - 1)));
        else if (e.key === 'Enter' && open && rows) (e.preventDefault(), pick(hi < list.length ? list[hi] : null));
        else if (e.key === 'Escape') (setOpen(false), setQ(null));
    };

    return (
        <div ref={box} className="relative">
            <div className={cx('flex h-11 items-center gap-2 rounded-xl border bg-white px-3', open ? 'border-brand-500' : 'border-line')}>
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                    className="no-ring h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                    value={text}
                    placeholder={placeholder}
                    aria-label={ariaLabel || placeholder}
                    autoFocus={autoFocus}
                    role="combobox"
                    aria-expanded={open}
                    onFocus={() => (setOpen(true), setHi(0))}
                    onChange={(e) => (setQ(e.target.value), setOpen(true), setHi(0))}
                    onKeyDown={key}
                />
                {isCustom && !open && <span className="shrink-0 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">{lx('কাস্টম', 'Custom')}</span>}
            </div>
            {open && rows > 0 && (
                <ul role="listbox" className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-lg">
                    {list.map((o, i) => (
                        <li key={`${o.value}-${i}`} role="option" aria-selected={i === hi}>
                            <button type="button" onMouseEnter={() => setHi(i)} onClick={() => pick(o)} className={cx('flex w-full items-center gap-2 px-3 py-2 text-left text-sm', i === hi && 'bg-slate-50')}>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-medium">{o.label || o.value}</span>
                                    {o.sub && <span className="block truncate text-xs text-muted">{o.sub}</span>}
                                </span>
                                {String(o.value) === String(value) && <Check className="h-4 w-4 shrink-0 text-brand-700" />}
                            </button>
                        </li>
                    ))}
                    {showAdd && (
                        <li role="option" aria-selected={hi === list.length} className={list.length ? 'border-t border-line' : ''}>
                            <button type="button" onMouseEnter={() => setHi(list.length)} onClick={() => pick(null)} className={cx('flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-brand-700', hi === list.length && 'bg-slate-50')}>
                                <Plus className="h-4 w-4 shrink-0" /> “{text.trim()}” {customHint}
                            </button>
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}
