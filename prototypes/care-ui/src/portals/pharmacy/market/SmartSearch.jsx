// Search box for "সাপ্লায়ার খুঁজুন" (one box, no tabs): type a supplier / company / area → the list below filters;
// type a medicine → pick → it joins the list (chips, qty −/+, ✕) and prices show side by side. Several, one by one —
// free on every plan. The ✨ "AI-কে বলুন" button (AiHelpButton, top-right of the page — not inside the box) opens the AI
// chat drawer (AiChat.jsx: type / speak / photo, talk as long as needed, then "খুঁজে দাও" fills the same list +
// filters). A whole list typed in the box + Enter opens the chat too. Without the AI add-on the owner sees the button with a lock
// (tap → what it does + "চালু করুন / পরে"); staff without it don't see it. AI needs internet.

import { useMemo, useState } from 'react';
import { Lock, Search, Sparkles, X } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Button, Modal } from '../../../ui/kit';
import { masterOf, shopMedOf } from '../../../lib/master';
import { searchMeds } from '../../../lib/search';
import { accessOf } from '../../../mock/slices/session';
import { cx } from '../../../lib/format';
import { unitBn } from './marketData';
import { FreeLine, FreeUsedUp, canRun, useAllowance } from '../../../ui/FreeAllowance';

const packUnit = (m) => m?.pack?.[0]?.unit || 'Box';
export const itemOf = (m, qty = 1) => ({ medicineId: m.id, qty, unit: packUnit(m) });
const looksLikeList = (t) => /[,\n،]|\s(আর|এবং|and)\s/i.test(t) || (t.match(/\d+|[০-৯]+/g) || []).length >= 2;

/**
 * Who may open the AI chat: add-on on (no limit), or a few free AI messages a day without it (lib/allowance.js), +
 * internet. When today's free is used up the owner sees when it comes back + the add-on; staff without it never see AI. → { aiOn, online, showAi, ai(text?), upsell } — `upsell` is the modal to render.
 */
function useAiGate(onAi) {
    const st = useStore();
    const acc = accessOf(st);
    const aiOn = acc.addons.includes('ai_scan');
    const allow = useAllowance('ph:shifa', 'ai:market_chat'); // null = add-on → no limit
    const online = !(st.sales_offline || st.sales_netDown);
    const [open, setOpen] = useState(false);
    const ai = (text) => {
        if (!canRun(allow)) return setOpen(true);
        if (!online) return st.notify('AI চালাতে ইন্টারনেট লাগবে — নাম লিখে এক এক করে যোগ করুন', 'info');
        onAi(text);
    };
    const upsell = (
        <Modal open={open} onClose={() => setOpen(false)} title="AI দিয়ে খুঁজুন">
            <div className="space-y-3 text-sm">
                <FreeUsedUp a={allow} what="AI মেসেজ" paid="AI Scan অ্যাড-অন" />
                <p>AI-র সাথে কথা বলে খুঁজুন — লিখে, বলে, বা হাতে লেখা লিস্ট / বিল / প্রেসক্রিপশনের ছবি দিয়ে। “বাকিতে দেয়, আজই ডেলিভারি, Square-এর” — এমন শর্তও বুঝে নেয়, শেষে “খুঁজে দাও” বললে পাতার লিস্ট আর ফিল্টার সাজিয়ে দেয়।</p>
                <p className="text-xs text-muted">AI ছাড়াও সব চলবে: নাম লিখে এক এক করে যোগ করুন আর ফিল্টার বাছুন — ফলাফল একই।</p>
                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>
                        পরে
                    </Button>
                    <Button className="flex-[2]" onClick={() => (setOpen(false), st.notify('সেটিংস → প্ল্যান ও অ্যাড-অন থেকে “AI সহায়তা” চালু করুন', 'info'))}>
                        <Sparkles className="h-4 w-4" /> চালু করুন
                    </Button>
                </div>
            </div>
        </Modal>
    );
    return { aiOn, allow, online, showAi: aiOn || acc.role === 'owner', ai, upsell };
}

/**
 * AI helper button — top-right of the page, for both views (AI is a helper that fills the same list + filters by
 * talking; the search box stays for typing names).
 */
export function AiHelpButton({ onAi }) {
    const { aiOn, allow, online, showAi, ai, upsell } = useAiGate(onAi);
    if (!showAi) return null;
    return (
        <>
            <button
                type="button"
                onClick={() => ai()}
                data-tip="যা কিনবেন আর যেমন সাপ্লায়ার চান, লিখে / বলে / ছবি দিয়ে বলুন — AI লিস্ট আর ফিল্টার সাজিয়ে দেবে"
                className={cx('inline-flex min-h-10 items-center gap-1.5 rounded-full bg-violet-50 px-3 text-sm font-medium text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100', aiOn && !online && 'opacity-50')}
            >
                {canRun(allow) ? <Sparkles className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                AI-কে বলুন
            </button>
            <FreeLine a={allow} />
            {upsell}
        </>
    );
}

/** Supplier matches for typed text: name / company / area / delivery areas (every word must match somewhere). */
export const supplierMatches = (list, q) => {
    const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return list;
    return list.filter((s) => {
        const hay = `${s.name} ${s.companies.join(' ')} ${s.area} ${s.deliversTo.join(' ')}`.toLowerCase();
        return words.every((w) => hay.includes(w));
    });
};

/**
 * ONE box for everything: a medicine (→ joins the list, prices side by side) or a supplier / company / area (→ the
 * supplier list below filters as you type; tapping a supplier in the dropdown opens its price list).
 * items: [{ medicineId, qty, unit }] · onItems(next) · q/onQ: the typed text (the page filters suppliers by it while
 * no medicine is picked) · suppliers: market suppliers · onSupplier(s) · onAi(text?) (a typed list + Enter)
 */
export default function SmartSearch({ items, onItems, q, onQ, suppliers = [], onSupplier, onAi }) {
    const st = useStore();
    const master = masterOf(st);
    const [open, setOpen] = useState(false);
    const byId = (id) => master.find((m) => m.id === id);
    const { aiOn, showAi, ai: openAi, upsell } = useAiGate(onAi);
    const ai = (text) => (onQ(''), openAi(text));
    const suggestions = useMemo(() => (q.trim() && !looksLikeList(q) ? searchMeds(master, q).slice(0, 6) : []), [q, master]); // eslint-disable-line react-hooks/exhaustive-deps
    const supHits = q.trim() && !looksLikeList(q) ? supplierMatches(suppliers, q).slice(0, 4) : [];
    const add = (m) => {
        onItems(items.some((x) => x.medicineId === m.id) ? items : [...items, itemOf(m)]);
        onQ('');
        setOpen(false);
    };
    const enter = () => {
        if (looksLikeList(q) && showAi) return ai(q);
        if (supHits.length && !items.length) return setOpen(false); // the list below already shows them
        if (suggestions[0]) add(suggestions[0]);
    };
    const group = (label) => <li className="px-3 pb-1 pt-2 text-[11px] font-semibold text-muted">{label}</li>;

    return (
        <div className="space-y-2">
            <div className="relative">
                <div className={cx('flex h-12 items-center gap-2 rounded-xl border bg-white px-3', open ? 'border-brand-500' : 'border-line')}>
                    <Search className="h-4 w-4 shrink-0 text-slate-400" />
                    <input
                        className="no-ring h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                        value={q}
                        onChange={(e) => (onQ(e.target.value), setOpen(true))}
                        onFocus={() => setOpen(true)}
                        onBlur={() => setTimeout(() => setOpen(false), 150)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), enter())}
                        placeholder={items.length ? 'আরেকটা ওষুধ যোগ করুন…' : 'ওষুধ, সাপ্লায়ার, কোম্পানি বা এলাকা — Napa 500, Square, Mirpur…'}
                        aria-label="ওষুধ বা সাপ্লায়ার খুঁজুন"
                    />
                    {q && (
                        <button type="button" onClick={() => onQ('')} aria-label="মুছুন" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100">
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>
                {open && (suggestions.length > 0 || supHits.length > 0) && (
                    <ul className="absolute left-0 right-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-lg">
                        {supHits.length > 0 && group('সাপ্লায়ার')}
                        {supHits.map((s) => (
                            <li key={s.id}>
                                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => (setOpen(false), onSupplier?.(s))} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50">
                                    <span className="min-w-0">
                                        <span className="block truncate font-medium">{s.name}</span>
                                        <span className="block truncate text-xs text-muted">{[s.area, s.companies.join(', ')].join(' · ')}</span>
                                    </span>
                                    <span className="shrink-0 text-[11px] text-brand-700">দামের লিস্ট →</span>
                                </button>
                            </li>
                        ))}
                        {suggestions.length > 0 && group('ওষুধ — বাছলে যারা দেয় তাদের দাম দেখাবে')}
                        {suggestions.map((m) => (
                            <li key={m.id}>
                                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(m)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50">
                                    <span className="min-w-0">
                                        <span className="block truncate font-medium">{m.brand}</span>
                                        <span className="block truncate text-xs text-muted">{[m.company, m.generic, m.strength].filter(Boolean).join(' · ')}</span>
                                    </span>
                                    {shopMedOf(st, m.id) && <span className="shrink-0 text-[11px] text-muted">আপনার লিস্টে আছে</span>}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {open && q.trim() && looksLikeList(q) && (
                    <p className="mt-1 text-xs text-muted">{aiOn ? 'Enter চাপুন — AI পুরো লিস্টটা পড়বে' : 'একবারে পুরো লিস্ট দিতে AI লাগে — এক এক করে যোগ করুন (ফলাফল একই)'}</p>
                )}
            </div>

            {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                    <ListChips list={items} setList={onItems} byId={byId} />
                    <button type="button" onClick={() => onItems([])} className="min-h-8 px-2 text-xs font-medium text-rose-700">
                        সব মুছুন
                    </button>
                </div>
            )}

            {upsell}
        </div>
    );
}

/** Chips with qty: [Napa 500 · −  ১০ বক্স  + · ✕] */
export function ListChips({ list, setList, byId }) {
    const set = (i, patch) => setList(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    return (
        <div className="flex flex-wrap gap-1.5">
            {list.map((it, i) => {
                const m = byId(it.medicineId);
                return (
                    <span key={it.medicineId} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white pl-3 pr-1 text-sm ring-1 ring-line">
                        <span className="max-w-40 truncate font-medium">{m?.brand || '—'}</span>
                        <button type="button" aria-label="কমান" onClick={() => set(i, { qty: Math.max(1, it.qty - 1) })} className="grid h-7 w-7 place-items-center rounded-full hover:bg-slate-100">
                            −
                        </button>
                        <input inputMode="numeric" aria-label={`${m?.brand} পরিমাণ`} value={it.qty} onChange={(e) => set(i, { qty: Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1) })} className="no-ring w-9 bg-transparent text-center tabular-nums outline-none" />
                        <button type="button" aria-label="বাড়ান" onClick={() => set(i, { qty: it.qty + 1 })} className="grid h-7 w-7 place-items-center rounded-full hover:bg-slate-100">
                            +
                        </button>
                        <span className="text-xs text-muted">{unitBn(it.unit)}</span>
                        <button type="button" aria-label={`${m?.brand} বাদ দিন`} onClick={() => setList(list.filter((_, j) => j !== i))} className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </span>
                );
            })}
        </div>
    );
}
