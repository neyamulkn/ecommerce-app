// "AI দিয়ে খুঁজুন" — a chat drawer. The owner talks as long as needed (type, 🎤 speak, 📷 photo of a list / bill /
// prescription); after every message the AI says what it understood and keeps a live summary on top: the medicine
// list (qty editable) + the filters it picked + how many suppliers match right now. Nothing is searched until the
// owner taps "সাপ্লায়ার খুঁজে দাও" (or says "খুঁজে দাও") — then the list and filters go to the page, and the page's
// own filter chips show them (same filters as manual search; change them there too). Medicines → "ওষুধ দিয়ে" view;
// only conditions (no medicine) → "সাপ্লায়ার দিয়ে" view with those filters. The button sits top-right of the page.
// AI add-on (ai_scan) + internet needed; the page gates the button. Prototype brain: aiBrain.js.

import { useEffect, useRef, useState } from 'react';
import { Camera, Mic, MicOff, Search, SendHorizontal, Sparkles, X } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Button, Drawer } from '../../../ui/kit';
import { masterOf } from '../../../lib/master';
import { cx, fmtNum, taka } from '../../../lib/format';
import { useSpeech } from '../auto/voice';
import { BLANK_FILTERS, passSupplier } from './Filters';
import { marketSuppliers } from './marketData';
import { basketOf } from './BasketResults';
import { ListChips } from './SmartSearch';
import { understand, fLabel } from './aiBrain';
import { meter } from '../../../lib/usage';
import { canRun, FreeLine, useAllowance } from '../../../ui/FreeAllowance';

const EXAMPLES = ['নাপা ১০ বক্স আর সেকলো ৫ বক্স', 'বাকিতে দেয়, আজই ডেলিভারি', 'Square-এর ভালো রেটিং সাপ্লায়ার', 'কে সবচেয়ে সস্তা?'];
const HELLO = { from: 'ai', text: 'কী কিনবেন বা কেমন সাপ্লায়ার চান বলুন — ওষুধের নাম আর কত লাগবে, আর শর্ত: বাকিতে, আজই ডেলিভারি, কোন এলাকা, কোন কোম্পানি, ছাড় কত। শুধু শর্ত বললে সেই সাপ্লায়ারদের লিস্ট দেখাব। হাতে লেখা লিস্ট বা বিলের ছবিও দিতে পারেন। শেষে বলুন “খুঁজে দাও”।' };

/** Active filters → short labels (for the summary). */
function filterLabels(f) {
    const out = [];
    for (const k of Object.keys(BLANK_FILTERS)) {
        const v = f[k];
        if (Array.isArray(v)) v.forEach((x) => out.push({ k, v: x, label: x }));
        else if (v !== BLANK_FILTERS[k])
            out.push({ k, label: k === 'creditMin' ? `বাকি ${fmtNum(v)} দিন+` : k === 'discMin' ? `ছাড় ${fmtNum(v)}%+` : k === 'ratingMin' ? `রেটিং ${fmtNum(v, { decimals: 1 })}+` : k === 'minOrderMax' ? `অর্ডার ≤ ${taka(v)}` : k === 'who' ? (v === 'mine' ? 'আমার সাপ্লায়ার' : 'নতুন সাপ্লায়ার') : fLabel(k) });
    }
    return out;
}

export default function AiChat({ open, onClose, items, f, area, areas, companies, onApply, firstText }) {
    const st = useStore();
    const allow = useAllowance('ph:shifa', 'ai:market_chat'); // null = add-on (no limit); else a few free messages a day
    const master = masterOf(st);
    const byId = (id) => master.find((m) => m.id === id);
    const [msgs, setMsgs] = useState([HELLO]);
    const [list, setList] = useState(items);
    const [df, setDf] = useState(f);
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const sp = useSpeech();
    const fileRef = useRef(null);
    const endRef = useRef(null);
    const state = useRef({ list, df });
    state.current = { list, df };

    // opening continues from what the page shows now
    useEffect(() => {
        if (!open) return;
        setList(items);
        setDf(f);
        if (firstText) setTimeout(() => send(firstText), 50);
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        endRef.current?.scrollIntoView?.({ block: 'end' });
    }, [msgs, busy]);
    useEffect(() => {
        if (!sp.listening && sp.text) {
            send(sp.text, '🎤 ');
            sp.setText('');
        }
    }, [sp.listening]); // eslint-disable-line react-hooks/exhaustive-deps

    const status = (l, ff) => {
        if (!l.length) {
            // no medicine yet: only conditions → how many suppliers match (the page opens "সাপ্লায়ার দিয়ে")
            if (!filterLabels(ff).length) return { n: 0, text: '' };
            const n = marketSuppliers(st).filter((s) => passSupplier(s, ff, area)).length;
            return { n, text: n ? `এই শর্তে ${fmtNum(n)} জন সাপ্লায়ার আছে। ওষুধের নাম বললে তাদের দামও পাশাপাশি দেখাব।` : 'এই শর্তে কাউকে পাওয়া যাচ্ছে না — একটা শর্ত বাদ দিয়ে দেখুন।' };
        }
        const b = basketOf(st, l, ff, area);
        const fullN = b.rows.filter((r) => !r.missing.length).length;
        let text = l.length === 1 ? `এই শর্তে ${fmtNum(b.rows.length)} জন সাপ্লায়ার এটা দেয়।` : `এই শর্তে ${fmtNum(b.rows.length)} জন সাপ্লায়ার — ${fmtNum(fullN)} জন সবগুলো দেয়।`;
        if (!b.rows.length) {
            // which one filter, if dropped, brings the most back?
            const tries = filterLabels(ff)
                .map((x) => {
                    const g = Array.isArray(ff[x.k]) ? { ...ff, [x.k]: ff[x.k].filter((v) => v !== x.v) } : { ...ff, [x.k]: BLANK_FILTERS[x.k] };
                    return { x, n: basketOf(st, l, g, area).rows.length };
                })
                .sort((a, b2) => b2.n - a.n);
            text = tries[0]?.n ? `এই শর্তে কাউকে পাওয়া যাচ্ছে না। “${tries[0].x.label}” বাদ দিলে ${fmtNum(tries[0].n)} জন পাওয়া যায় — বলুন “${tries[0].x.label} বাদ”।` : 'এই ওষুধগুলো কেউ দেয় না — নাম ঠিক আছে কিনা দেখুন।';
        }
        return { n: b.rows.length, text, b };
    };

    function reply(r) {
        const parts = [];
        if (r.reset) return 'সব মুছে দিলাম — নতুন করে বলুন।';
        if (r.added.length) parts.push(`যোগ করলাম: ${r.added.join(', ')}`);
        if (r.qtyChanged.length) parts.push(`পরিমাণ বদলালাম: ${r.qtyChanged.join(', ')}`);
        if (r.removed.length) parts.push(`বাদ দিলাম: ${r.removed.join(', ')}`);
        if (r.fOn.length) parts.push(`শর্ত: ${r.fOn.map((k) => filterLabels(r.f).find((x) => x.k === k)?.label || fLabel(k)).join(', ')}`);
        if (r.fOff.length) parts.push(`শর্ত তুলে দিলাম: ${r.fOff.map(fLabel).join(', ')}`);
        const s = status(r.items, r.f);
        if (r.question && s.b) {
            const { single, split, rows } = s.b;
            if (r.question === 'cheap')
                parts.push(
                    single ? `এক জায়গা থেকে সবচেয়ে কম: ${single.s.name} — ${taka(single.total)}।` : 'কেউ একাই সব দেয় না।',
                    split && r.items.length > 1 && (!single || split.total < single.total) ? `ভাগ করে কিনলে ${taka(split.total)} (${split.suppliers.join(', ')})।` : '',
                );
            else parts.push(rows.length ? `পাওয়া যাবে: ${rows.slice(0, 4).map((x) => x.s.name).join(', ')}${rows.length > 4 ? ` আর ${fmtNum(rows.length - 4)} জন` : ''}।` : '');
        } else if (r.question) parts.push('আগে কোন ওষুধ লাগবে বলুন।');
        if (s.text) parts.push(s.text);
        if (!r.items.length && !r.question && !s.text) parts.push('কী কিনবেন বা কেমন সাপ্লায়ার চান বলুন — ওষুধের নাম আর পরিমাণ, অথবা শর্ত।');
        return parts.filter(Boolean).join('\n');
    }

    function send(raw, prefix = '') {
        const t = String(raw || '').trim();
        if (!t) return;
        setText('');
        setMsgs((m) => [...m, { from: 'me', text: prefix + t }]);
        if (!canRun(allow)) {
            setMsgs((m) => [...m, { from: 'ai', text: `${allow.titleBn} ${allow.nBn}টা ফ্রি AI মেসেজ শেষ — ${allow.resetBn} আবার পাবেন। ততক্ষণ নাম লিখে খুঁজুন আর ফিল্টার বাছুন — ফলাফল একই। AI Scan অ্যাড-অন নিলে সীমা নেই।` }]);
            return;
        }
        meter('ph:shifa', 'ai:market_chat'); // one AI turn (lib/usage.js)
        setBusy(true);
        setTimeout(() => {
            const cur = state.current;
            const r = understand(t, { items: cur.list, f: cur.df }, { master, areas, companies });
            setBusy(false);
            if (!r.understood) return setMsgs((m) => [...m, { from: 'ai', text: 'ঠিক বুঝিনি। যেমন বলুন: “নাপা ১০ বক্স”, “বাকিতে দেয় এমন”, “মিরপুর ১০-এ দেয়”, “সেকলো বাদ”।' }]);
            setList(r.items);
            setDf(r.f);
            if (r.find && (r.items.length || filterLabels(r.f).length)) return finish(r.items, r.f);
            setMsgs((m) => [...m, { from: 'ai', text: reply(r) + (r.find ? '\nখোঁজার আগে একটা ওষুধ বা একটা শর্ত বলুন।' : '') }]);
        }, 500);
    }

    function photo(file) {
        meter('ph:shifa', 'ai:market_chat');
        const url = URL.createObjectURL(file);
        setMsgs((m) => [...m, { from: 'me', text: '📷 ছবি', img: url }]);
        setBusy(true);
        setTimeout(() => {
            // stand-in for reading the photo: this shop's low-stock medicines (like a handwritten "কিনতে হবে" list)
            const low = st.medicines.filter((m) => m.globalId != null && st.stockOf(m.id) <= m.reorder).slice(0, 4);
            const found = (low.length ? low.map((m) => byId(m.globalId)).filter(Boolean) : master.slice(0, 3)).map((m) => ({ medicineId: m.id, qty: 5, unit: m.pack?.[0]?.unit || 'Box' }));
            const cur = state.current;
            const merged = [...cur.list, ...found.filter((x) => !cur.list.some((y) => y.medicineId === x.medicineId))];
            setList(merged);
            setBusy(false);
            setMsgs((m) => [...m, { from: 'ai', text: `ছবি থেকে পেলাম: ${found.map((x) => `${byId(x.medicineId)?.brand} ×${x.qty}`).join(', ')}। পরিমাণ ভুল হলে উপরে ঠিক করুন বা বলুন (যেমন “নাপা ২০ বক্স”)।\n${status(merged, cur.df).text}` }]);
        }, 1200);
    }

    function finish(l = list, ff = df) {
        onApply(l, ff);
        setMsgs((m) => [...m, { from: 'ai', text: `খুঁজে দিলাম — ${status(l, ff).text} ফলাফল পাতায় দেখুন; আরও কিছু বদলাতে আবার “AI-কে বলুন” চাপুন।` }]);
        onClose();
    }

    const labels = filterLabels(df);
    const live = status(list, df);
    const removeF = (x) => setDf(Array.isArray(df[x.k]) ? { ...df, [x.k]: df[x.k].filter((v) => v !== x.v) } : { ...df, [x.k]: BLANK_FILTERS[x.k] });

    return (
        <Drawer
            open={open}
            onClose={onClose}
            title="AI দিয়ে খুঁজুন"
            subtitle={allow ? <FreeLine a={allow} /> : "লিখুন, বলুন বা ছবি দিন — শেষে “খুঁজে দাও”"}
            bodyClassName="flex flex-col !p-0"
            footer={
                <div className="space-y-2">
                    {sp.listening && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">শুনছি… “{sp.text || 'নাপা দশ বক্স, বাকিতে দেয় এমন'}”</p>}
                    <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1">
                        <button type="button" onClick={() => fileRef.current?.click()} aria-label="লিস্ট / বিল / প্রেসক্রিপশনের ছবি" data-tip="হাতে লেখা লিস্ট, বিল বা প্রেসক্রিপশনের ছবি" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100">
                            <Camera className="h-5 w-5" />
                        </button>
                        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => (e.target.files?.[0] && photo(e.target.files[0]), (e.target.value = ''))} />
                        <input
                            className="no-ring h-10 min-w-0 flex-1 bg-transparent px-1 text-[15px] outline-none"
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), send(text))}
                            placeholder="যেমন: নাপা ১০ বক্স, বাকিতে দেয় এমন"
                            aria-label="AI-কে লিখুন"
                        />
                        {text.trim() ? (
                            <button type="button" onClick={() => send(text)} aria-label="পাঠান" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-600 text-white">
                                <SendHorizontal className="h-5 w-5" />
                            </button>
                        ) : (
                            <button type="button" onClick={() => (sp.listening ? sp.stop() : sp.supported ? sp.start() : st.notify('এই ব্রাউজারে মাইক চলে না — লিখে দিন', 'info'))} aria-label={sp.listening ? 'থামুন' : 'বলুন'} className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-lg', sp.listening ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-100')}>
                                {sp.listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                            </button>
                        )}
                    </div>
                    <Button className="w-full" disabled={!list.length && !labels.length} onClick={() => finish()}>
                        <Search className="h-4 w-4" /> সাপ্লায়ার খুঁজে দাও{list.length || labels.length ? ` (${fmtNum(live.n)} জন)` : ''}
                    </Button>
                </div>
            }
        >
            {/* live summary: what the search will be */}
            {(list.length > 0 || labels.length > 0) && (
                <div className="sticky top-0 z-10 space-y-1.5 border-b border-line bg-violet-50/95 px-4 py-2.5 backdrop-blur">
                    <div className="flex items-center justify-between text-xs font-medium text-violet-900">
                        <span className="inline-flex items-center gap-1">
                            <Sparkles className="h-3.5 w-3.5" /> যা খুঁজব
                        </span>
                        <button type="button" onClick={() => (setList([]), setDf(BLANK_FILTERS))} className="text-rose-700">
                            সব মুছুন
                        </button>
                    </div>
                    {list.length > 0 && <ListChips list={list} setList={setList} byId={byId} />}
                    {labels.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                            {labels.map((x) => (
                                <button key={x.k + (x.v || '')} type="button" onClick={() => removeF(x)} className="inline-flex min-h-7 items-center gap-1 rounded-full bg-white px-2 text-xs font-medium text-brand-800 ring-1 ring-brand-200">
                                    {x.label} <X className="h-3 w-3" aria-hidden />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
            <div className="flex-1 space-y-2 px-4 py-3">
                {msgs.map((m, i) => (
                    <div key={i} className={cx('flex', m.from === 'me' ? 'justify-end' : 'justify-start')}>
                        <div className={cx('max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-sm', m.from === 'me' ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-slate-100 text-ink')}>
                            {m.img && <img src={m.img} alt="" className="mb-1 max-h-40 rounded-lg" />}
                            {m.text}
                        </div>
                    </div>
                ))}
                {busy && <div className="w-fit rounded-2xl rounded-bl-md bg-slate-100 px-3 py-2 text-sm text-muted">AI ভাবছে…</div>}
                {msgs.length === 1 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                        {EXAMPLES.map((e) => (
                            <button key={e} type="button" onClick={() => send(e)} className="rounded-full bg-white px-3 py-1.5 text-xs ring-1 ring-line hover:bg-slate-50">
                                {e}
                            </button>
                        ))}
                    </div>
                )}
                <div ref={endRef} />
            </div>
        </Drawer>
    );
}

