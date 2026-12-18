// Type-to-find medicine picker (purchase lines, stock-in, any "which medicine?" field).
// Same ranking as the POS search (lib/search → searchMeds): brand, Bangla, generic, company, barcode.
// Keyboard: ↑/↓ move, Enter picks, Esc clears. Touch: tap a row. Shows stock so staff spot the right strength.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { searchMeds } from '../lib/search';
import { cx, humanStock, lx, getFormatLang } from '../lib/format';

// global + onGlobal: also show matches from the platform's Global Medicine Master that this shop doesn't stock yet —
// one tap adds it to "আমার ওষুধ" (stock 0) and picks it. No re-typing a medicine the platform already knows.
export default function MedPicker({ medicines, stockOf, onPick, autoFocus = true, placeholder = lx('ওষুধের নাম, জেনেরিক বা বারকোড লিখুন', 'Type medicine name, generic or barcode'), limit = 8, footer, global, onGlobal }) {
    const [q, setQ] = useState('');
    const [hi, setHi] = useState(0);
    const inputRef = useRef(null);

    useEffect(() => {
        if (autoFocus) setTimeout(() => inputRef.current?.focus(), 60);
    }, [autoFocus]);

    const hits = useMemo(() => (q.trim() ? searchMeds(medicines, q, { limit }) : []), [medicines, q, limit]);
    const gHits = useMemo(() => {
        if (!global || !onGlobal || q.trim().length < 2) return [];
        const have = new Set(medicines.map((m) => m.brand.toLowerCase()));
        return searchMeds(global.filter((g) => !have.has(g.brand.toLowerCase())), q, { limit: 4 });
    }, [global, onGlobal, medicines, q]);
    useEffect(() => setHi(0), [q]);

    const pick = (m) => {
        if (!m) return;
        onPick(m);
        setQ('');
    };

    const onKey = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHi((h) => Math.min(h + 1, hits.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHi((h) => Math.max(h - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            // not in the shop yet → Enter takes the first master row (same as the page's own search)
            if (!hits.length && gHits.length && onGlobal) return (onGlobal(gHits[0]), setQ(''));
            pick(hits[hi]);
        } else if (e.key === 'Escape' && q) {
            e.stopPropagation();
            setQ('');
        }
    };

    return (
        <div>
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                    ref={inputRef}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={onKey}
                    placeholder={placeholder}
                    aria-label={lx('ওষুধ খুঁজুন', 'Search medicines')}
                    role="combobox"
                    aria-expanded={hits.length > 0}
                    aria-controls="med-picker-list"
                    className="h-12 w-full rounded-xl border border-line bg-white pl-10 pr-10 text-[15px] outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
                {q && (
                    <button type="button" aria-label={lx('মুছুন', 'Clear')} onClick={() => setQ('')} className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:text-slate-700">
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>
            {q.trim() && (
                <ul id="med-picker-list" role="listbox" className="mt-2 max-h-[50vh] space-y-1 overflow-y-auto">
                    {hits.map((m, i) => {
                        const stock = stockOf ? stockOf(m.id) : null;
                        return (
                            <li key={m.id} role="option" aria-selected={i === hi}>
                                <button
                                    type="button"
                                    onMouseEnter={() => setHi(i)}
                                    onClick={() => pick(m)}
                                    className={cx('flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition', i === hi ? 'border-brand-400 bg-brand-50' : 'border-line hover:bg-slate-50')}
                                >
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium">
                                            {m.brand} {m.strength && <span className="text-xs font-normal text-muted">{m.strength}</span>}
                                        </div>
                                        <div className="truncate text-xs text-muted">
                                            {[m.company, m.generic].filter((x) => x && x !== '—').join(' · ')}
                                        </div>
                                    </div>
                                    {stock != null && <span className={cx('shrink-0 text-xs', stock > 0 ? 'text-muted' : 'text-rose-600')}>{stock > 0 ? lx(`আছে ${humanStock(stock, m.pack)}`, `In stock ${humanStock(stock, m.pack, getFormatLang())}`) : lx('স্টকে নেই', 'Out of stock')}</span>}
                                </button>
                            </li>
                        );
                    })}
                    {!hits.length && !gHits.length && <li className="rounded-xl bg-slate-50 p-3 text-sm text-muted">{lx(`"${q}" নামে কিছু পাওয়া যায়নি।`, `Nothing found for "${q}".`)}</li>}
                    {gHits.length > 0 && <li className="px-1 pt-2 text-xs font-medium text-muted">{lx('দোকানের লিস্টে নেই — সব ওষুধের লিস্টে আছে', 'Not in the pharmacy list — in the full medicine list')}</li>}
                    {gHits.map((g) => (
                        <li key={g.id ?? g.gid}>
                            <button type="button" onClick={() => (onGlobal(g), setQ(''))} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-dashed border-brand-300 bg-brand-50/40 px-3 py-2 text-left hover:bg-brand-50">
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">
                                        {g.brand} <span className="text-xs font-normal text-muted">{g.strength}</span>
                                    </div>
                                    <div className="truncate text-xs text-muted">
                                        {[g.company, g.generic].filter((x) => x && x !== '—').join(' · ')}
                                    </div>
                                </div>
                                <span className="shrink-0 text-xs font-semibold text-brand-700">{lx('+ দোকানে যোগ করে নিন', '+ Add to pharmacy')}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {footer}
        </div>
    );
}
