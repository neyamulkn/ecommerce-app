// One search-and-pick box for every list in the app (owner 2026-11-18, with the reference image): type → matching items;
// nothing found → "+ 'xyz' নতুন হিসেবে যোগ করুন". Lists come from Admin; what people add is kept (the caller decides
// where — e.g. the doctor's own list + a suggestion to Admin). When a new item needs more than one field (a medicine,
// a customer), the caller passes `onCustom` that opens its own small form instead.
//
//   value + onPick(text)          — one value (the box shows it; picking replaces it)
//   multi + onPick(text)          — an adder: the box clears after each pick (complaints, tests…)
//   onCustom(text)                — called for a new item (after onPick for simple text lists)
//   customLabel(text)             — the add row's words; customForm=true → the add row only calls onCustom (multi-field)

import { useId, useMemo, useRef, useState } from 'react';
import { Search, Plus, Check, X } from 'lucide-react';
import { cx, lx } from '../lib/format';

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

//   addLabel                      — the always-visible last row ("নতুন টেস্ট যোগ করুন"), named after the list (owner)
export default function ComboSelect({ value = '', options = [], onPick, onCustom, multi = false, placeholder: placeholderIn, customLabel, customForm = false, addLabel: addLabelIn, selected = [], className, inputClassName, 'aria-label': ariaLabel, max = 8 }) {
    const placeholder = placeholderIn ?? lx('খুঁজুন বা লিখুন…', 'Search or type…');
    const addLabel = addLabelIn ?? lx('নতুন যোগ করুন', 'Add new');
    const [q, setQ] = useState(multi ? '' : null); // null = not typing (show the current value)
    const [open, setOpen] = useState(false);
    const [hi, setHi] = useState(0);
    const [typing, setTyping] = useState(false); // "নতুন … যোগ করুন" tapped with an empty box → type the new one
    const [alignRight, setAlignRight] = useState(false); // a box near the right edge opens its list leftwards
    const listId = useId();
    const blurT = useRef(null);
    const inputRef = useRef(null);
    const text = q ?? '';
    const shown = useMemo(() => {
        const t = norm(text);
        const rows = options.filter((o) => !t || norm(o).includes(t));
        // starts-with first, then the rest
        return rows.sort((a, b) => Number(norm(b).startsWith(t)) - Number(norm(a).startsWith(t))).slice(0, max);
    }, [options, text, max]);
    const exact = options.some((o) => norm(o) === norm(text));
    const canAdd = !!text.trim() && !exact;
    const close = () => {
        setOpen(false);
        setQ(multi ? '' : null);
        setHi(0);
        setTyping(false);
    };
    const pick = (t) => {
        onPick?.(t);
        close();
    };
    const add = () => {
        const t = text.trim();
        if (!t) {
            // nothing typed: a multi-field item opens its own form; a simple one asks for the words right here
            if (customForm) {
                onCustom?.('');
                close();
                return;
            }
            setTyping(true);
            setQ('');
            inputRef.current?.focus();
            return;
        }
        if (!customForm) onPick?.(t);
        onCustom?.(t);
        close();
    };
    const onKey = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setHi((h) => Math.min(h + 1, shown.length - (canAdd ? 0 : 1)));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHi((h) => Math.max(h - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (hi < shown.length && shown[hi] && (open || !canAdd)) pick(shown[hi]);
            else if (canAdd) add();
        } else if (e.key === 'Escape') close();
    };
    return (
        <div className={cx('relative', className)}>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
                ref={inputRef}
                role="combobox"
                aria-expanded={open}
                aria-controls={listId}
                aria-label={ariaLabel || placeholder}
                value={q ?? value}
                placeholder={typing ? lx(`${addLabel.replace(/ যোগ করুন$/, '')} লিখুন, তারপর Enter`, 'Type it, then press Enter') : placeholder}
                onFocus={(e) => {
                    clearTimeout(blurT.current);
                    const r = e.target.getBoundingClientRect();
                    setAlignRight(r.left + 288 > window.innerWidth - 8); // 288px = the list's usual width (w-72)
                    setOpen(true);
                    if (!multi) e.target.select();
                }}
                // tapped again while it still shows the saved value (focus never left) → select it too, so typing replaces
                // instead of adding to it ("ফ্রিজ ১কাউন্টারের…", field check 2026-11-21)
                onClick={(e) => {
                    if (!multi && q == null) e.target.select();
                }}
                onBlur={() => (blurT.current = setTimeout(close, 150))}
                onChange={(e) => {
                    setQ(e.target.value);
                    setOpen(true);
                    setHi(0);
                }}
                onKeyDown={onKey}
                className={cx('h-11 w-full rounded-xl border border-line bg-white pl-9 text-[15px] outline-none focus:border-brand-500', !multi && value ? 'pr-10' : 'pr-3', inputClassName)}
            />
            {/* one value chosen → × clears it (not every medicine needs "কখন" / "কীভাবে") */}
            {!multi && value && q == null && (
                <button type="button" aria-label={lx('বাদ দিন', 'Clear')} title={lx('বাদ দিন', 'Clear')} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick?.('')} className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600">
                    <X className="h-4 w-4" />
                </button>
            )}
            {open && (
                // as wide as the words need (never narrower than the box, never off the screen); long items wrap
                <div id={listId} role="listbox" className={cx('absolute top-full z-30 mt-1 w-max min-w-full max-w-[min(18rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line bg-white shadow-xl', alignRight ? 'right-0' : 'left-0')}>
                    <div className="max-h-60 overflow-y-auto">
                        {shown.map((o, i) => {
                            const on = selected.includes(o) || (!multi && o === value);
                            return (
                                <button
                                    key={o}
                                    type="button"
                                    role="option"
                                    aria-selected={on}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => pick(o)}
                                    className={cx('flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm', i === hi ? 'bg-slate-100' : 'hover:bg-slate-50')}
                                >
                                    <span className="min-w-0 flex-1 whitespace-normal break-words">{o}</span>
                                    {on && <Check className="h-4 w-4 shrink-0 text-brand-700" />}
                                </button>
                            );
                        })}
                        {!shown.length && <p className="px-3 py-3 text-center text-sm text-muted">{lx('কিছু পাওয়া যায়নি — নিচে যোগ করুন।', 'Nothing found — add it below.')}</p>}
                    </div>
                    {/* always the last row, named after this list; with words typed it adds exactly those */}
                    {!exact && (
                        <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={add}
                            className={cx('flex min-h-11 w-full items-center gap-2 border-t border-line px-3 py-2 text-left text-sm font-medium text-brand-700', canAdd && hi >= shown.length ? 'bg-brand-50' : 'hover:bg-brand-50')}
                        >
                            <Plus className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 whitespace-normal break-words">{canAdd ? (customLabel ? customLabel(text.trim()) : `"${text.trim()}" — ${addLabel}`) : addLabel}</span>
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
