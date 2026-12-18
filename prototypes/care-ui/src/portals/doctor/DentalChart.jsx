// দাঁত (Dental) — the dentist's part of the SAME prescription pad (owner 2026-11-18, after the ChatGPT talk: take what a
// Bangladeshi chamber uses daily, leave lab / inventory / sterilisation / insurance for later).
//   chart   — FDI numbers (as dentists write: 36 = lower-left first molar), 4 colours only:
//             white = nothing yet · amber = pending from an earlier visit · green = treated before · grey = removed;
//             this visit's work = brand colour. Children (< 12 y) see milk teeth with a switch.
//   tap     — one tooth → its sheet: name in Bangla, its history, 6 common treatments in one tap (+ any other),
//             "করা হলো / চলছে / পরে করব", surfaces for a filling. "আরও দাঁত বাছুন" = several teeth at once.
//   pending — unfinished work from earlier visits on top ("এবার করলাম" brings it into today).
//   money   — price per treatment (remembered per dentist), earlier balance, paid today → balance; consent tick
//             for extraction / RCT / surgery. No instalment plans, lab bills or sitting counts (kept simple).

import { useState } from 'react';
import { X } from 'lucide-react';
import ComboSelect from '../../ui/ComboSelect';
import { cx, digits, lx } from '../../lib/format';
import { useStore } from '../../mock/store';

// patient's right is on the chart's left (the dentist faces the patient)
const ADULT = { up: [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], down: [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38] };
const MILK = { up: [55, 54, 53, 52, 51, 61, 62, 63, 64, 65], down: [85, 84, 83, 82, 81, 71, 72, 73, 74, 75] };

/** FDI → Bangla: "৩৬ — নিচের বাম, প্রথম মাড়ির দাঁত". */
export function toothName(t) {
    const q = Math.floor(t / 10);
    const n = t % 10;
    const side = { 1: 'ওপরের ডান', 2: 'ওপরের বাম', 3: 'নিচের বাম', 4: 'নিচের ডান', 5: 'ওপরের ডান', 6: 'ওপরের বাম', 7: 'নিচের বাম', 8: 'নিচের ডান' }[q] || '';
    const milk = q >= 5;
    const kind = milk ? { 1: 'সামনের মাঝের দুধ দাঁত', 2: 'সামনের পাশের দুধ দাঁত', 3: 'কুকুর দুধ দাঁত', 4: 'প্রথম মাড়ির দুধ দাঁত', 5: 'দ্বিতীয় মাড়ির দুধ দাঁত' }[n] : { 1: 'সামনের মাঝের দাঁত', 2: 'সামনের পাশের দাঁত', 3: 'কুকুর দাঁত', 4: 'ছোট মাড়ির ১ম দাঁত', 5: 'ছোট মাড়ির ২য় দাঁত', 6: 'প্রথম মাড়ির দাঁত', 7: 'দ্বিতীয় মাড়ির দাঁত', 8: 'আক্কেল দাঁত' }[n];
    const sideEn = { 1: 'upper right', 2: 'upper left', 3: 'lower left', 4: 'lower right', 5: 'upper right', 6: 'upper left', 7: 'lower left', 8: 'lower right' }[q] || '';
    const kindEn = milk ? { 1: 'central incisor (milk)', 2: 'lateral incisor (milk)', 3: 'canine (milk)', 4: 'first molar (milk)', 5: 'second molar (milk)' }[n] : { 1: 'central incisor', 2: 'lateral incisor', 3: 'canine', 4: 'first premolar', 5: 'second premolar', 6: 'first molar', 7: 'second molar', 8: 'wisdom tooth' }[n];
    return lx(`${digits(t)} — ${side}, ${kind || ''}`, `${digits(t)} — ${sideEn}, ${kindEn || ''}`);
}

export const STATUS_BN = { done: 'করা হলো', started: 'চলছে', planned: 'পরে করব' };
const STATUS_EN = { done: 'Done', started: 'In progress', planned: 'Later' };
const SURFACES = [['M', 'সামনে', 'Mesial'], ['D', 'পেছনে', 'Distal'], ['O', 'চিবানোর দিক', 'Occlusal'], ['B', 'গালের দিক', 'Buccal'], ['L', 'জিভের দিক', 'Lingual']];

/** "৩৬, ৩৭ — রুট ক্যানাল (RCT) (O) · চলছে" — the same line on the pad, the print and the patient's app. */
export const dentalLine = (r) => `${r.teeth.length ? digits(r.teeth.join(', ')) : 'সব দাঁত'} — ${r.proc}${r.surfaces?.length ? ` (${r.surfaces.join('')})` : ''}${r.note ? ` (${r.note})` : ''}${r.status && r.status !== 'done' ? ` · ${STATUS_BN[r.status]}` : ''}`;

// Price per treatment: the dentist's own price is remembered (doctor.dentalPrices); a new dentist starts from these
// sample prices (নমুনা). Per-tooth work × number of teeth; whole-mouth work once.
export const DENTAL_PRICE_SAMPLE = { 'স্কেলিং ও পলিশ': 1500, ফিলিং: 2000, 'রুট ক্যানাল (RCT)': 6000, 'দাঁত তোলা': 1000, 'ক্যাপ / ক্রাউন': 5000, 'এক্স-রে (IOPA)': 300, ফ্লুরাইড: 800, ড্রেসিং: 500, 'ব্রেস পরামর্শ': 500, 'নকল দাঁত (ডেঞ্চার)': 8000 };
const WHOLE_MOUTH = /স্কেলিং|ফ্লুরাইড|ব্রেস|ডেঞ্চার/;
const QUICK = ['ফিলিং', 'রুট ক্যানাল (RCT)', 'দাঁত তোলা', 'ক্যাপ / ক্রাউন', 'এক্স-রে (IOPA)', 'ড্রেসিং'];
const NEEDS_CONSENT = /তোলা|সার্জারি|ইমপ্ল্যান্ট|RCT/;
export const unitsOf = (r) => (WHOLE_MOUTH.test(r.proc) ? 1 : Math.max(1, r.teeth.length));
/** today's bill = everything not "পরে করব"; the plan = the "পরে করব" rows */
export const dentalTotal = (rows = []) => rows.filter((r) => r.status !== 'planned').reduce((a, r) => a + (Number(r.price) || 0), 0);
export const dentalPlanned = (rows = []) => rows.filter((r) => r.status === 'planned').reduce((a, r) => a + (Number(r.price) || 0), 0);
export const needsConsent = (rows = []) => rows.some((r) => r.status !== 'planned' && NEEDS_CONSENT.test(r.proc));
const tk = (n) => `৳${digits(Math.round(n).toLocaleString('en-IN'))}`;

/**
 * The patient's teeth from earlier prescriptions (newest last): per tooth the latest row decides the colour.
 * history = [{ teeth, proc, status, at, by }]
 */
export function toothStates(history = []) {
    const s = {};
    for (const r of history) for (const t of r.teeth || []) s[t] = /তোলা/.test(r.proc) && r.status !== 'planned' ? 'gone' : r.status === 'planned' || r.status === 'started' ? 'pending' : 'done';
    return s;
}
/** Unfinished work from earlier visits (latest row per tooth+treatment is still "চলছে" / "পরে করব"). */
export function pendingWork(history = []) {
    const last = new Map();
    for (const r of history) last.set(`${(r.teeth || []).join(',')}|${r.proc}`, r);
    return [...last.values()].filter((r) => r.status === 'planned' || r.status === 'started');
}

export default function DentalChart({ rows, setRows, procs, onNewProc, childAge, prices = {}, onPrice, risks = [], advice = [], adviceText = '', onAdvice, files = [], setFiles, paid = 0, setPaid, history = [], prevDue = 0, consent = false, setConsent }) {
    const { L } = useStore();
    const [milk, setMilk] = useState(!!childAge);
    const [open, setOpen] = useState(null); // one tooth's sheet
    const [multi, setMulti] = useState(null); // several teeth: [t…]
    const [status, setStatus] = useState('done');
    const [surf, setSurf] = useState([]);
    const set = milk ? MILK : ADULT;
    const past = toothStates(history);
    const now = new Set(rows.flatMap((r) => r.teeth));
    const pending = pendingWork(history).filter((p) => !rows.some((r) => r.proc === p.proc && r.teeth.join() === p.teeth.join()));
    const priceOf = (proc, teeth) => {
        const unit = prices[proc] ?? DENTAL_PRICE_SAMPLE[proc];
        return unit ? unit * unitsOf({ proc, teeth }) : undefined;
    };
    // billedBefore: finishing work that was already charged when it started (RCT) — no second charge
    const add = (proc, teeth, st = status, surfaces = [], billedBefore = false) => {
        if (!proc) return;
        const t = [...teeth].sort((a, b) => a - b);
        const price = billedBefore ? 0 : priceOf(proc, t);
        setRows((x) => [...x, { teeth: t, proc, status: st, ...(surfaces.length ? { surfaces } : {}), ...(billedBefore ? { note: 'আগে বিল হয়েছে', price: 0 } : price ? { price } : {}) }]);
        setOpen(null);
        setMulti(null);
        setSurf([]);
        setStatus('done');
    };
    const tap = (t) => {
        if (multi) return setMulti((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]));
        setSurf([]);
        setStatus('done');
        setOpen(open === t ? null : t);
    };
    const tooth = (t) => {
        const st = now.has(t) ? 'now' : past[t];
        const picked = open === t || multi?.includes(t);
        return (
            <button
                key={t}
                type="button"
                aria-pressed={picked}
                aria-label={L(`দাঁত ${t}`, `Tooth ${t}`)}
                onClick={() => tap(t)}
                className={cx(
                    'h-9 min-w-0 flex-1 rounded-md text-[11px] font-semibold ring-1 sm:h-10 sm:text-xs',
                    picked && 'ring-2 ring-ink',
                    st === 'now' ? 'bg-brand-600 text-white ring-brand-600' : st === 'pending' ? 'bg-amber-100 text-amber-900 ring-amber-300' : st === 'done' ? 'bg-emerald-100 text-emerald-900 ring-emerald-300' : st === 'gone' ? 'bg-slate-200 text-slate-400 line-through ring-slate-300' : 'bg-white text-slate-600 ring-line hover:bg-slate-50',
                )}
            >
                {digits(t)}
            </button>
        );
    };
    const arch = (list) => (
        <div className="flex gap-0.5">
            <div className="flex flex-1 gap-0.5">{list.slice(0, list.length / 2).map(tooth)}</div>
            <div className="w-1.5 shrink-0" />
            <div className="flex flex-1 gap-0.5">{list.slice(list.length / 2).map(tooth)}</div>
        </div>
    );
    const statusPick = (
        <div className="flex gap-1" role="radiogroup" aria-label={L('চিকিৎসার অবস্থা', 'Treatment status')}>
            {Object.entries(STATUS_BN).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={status === k} onClick={() => setStatus(k)} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', status === k ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                    {L(l, STATUS_EN[k])}
                </button>
            ))}
        </div>
    );
    const toothHistory = open ? history.filter((r) => (r.teeth || []).includes(open)) : [];
    const today = dentalTotal(rows);
    const later = dentalPlanned(rows);
    return (
        <div className="space-y-2">
            {risks.length > 0 && (
                <div className="rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
                    <div className="font-semibold">{L('দাঁতের কাজের আগে দেখুন', 'Check before dental work')}</div>
                    <ul className="mt-0.5 list-disc space-y-0.5 pl-5">
                        {risks.map((r) => (
                            <li key={r}>{r}</li>
                        ))}
                    </ul>
                </div>
            )}
            {/* unfinished work from earlier visits — one tap brings it into today */}
            {pending.length > 0 && (
                <div className="rounded-xl bg-amber-50/60 p-2.5 text-sm ring-1 ring-amber-200">
                    <div className="font-semibold text-amber-900">{L('আগের বাকি চিকিৎসা', 'Pending work from earlier')}</div>
                    {pending.map((p, i) => (
                        <div key={i} className="mt-1 flex flex-wrap items-center gap-2">
                            <span className="min-w-0 flex-1">{dentalLine(p)} <span className="text-xs text-muted">· {p.at ? new Date(p.at).toLocaleDateString('bn-BD') : ''}</span></span>
                            <button type="button" onClick={() => add(p.proc, p.teeth, 'done', p.surfaces || [], p.status === 'started')} className="min-h-9 rounded-full bg-white px-3 text-xs font-medium text-brand-700 ring-1 ring-brand-300">{L('এবার করলাম', 'Done now')}</button>
                            {p.status === 'planned' && <button type="button" onClick={() => add(p.proc, p.teeth, 'started', p.surfaces || [])} className="min-h-9 rounded-full bg-white px-3 text-xs ring-1 ring-line">{L('শুরু করলাম', 'Started')}</button>}
                        </div>
                    ))}
                </div>
            )}
            <div className="flex items-center gap-2 text-xs text-muted">
                <span className="flex-1">{multi ? L('যে দাঁতগুলো লাগবে সেগুলো চাপুন', 'Tap the teeth you need') : L('দাঁতে চাপুন — তার ইতিহাস আর চিকিৎসা খুলবে', 'Tap a tooth — its history and treatments open')} · {L('ডান দিক = রোগীর ডান', 'right side = patient’s right')}</span>
                <button type="button" onClick={() => (setMilk((m) => !m), setOpen(null), setMulti(null))} className="min-h-9 rounded-full px-3 text-xs text-brand-700 ring-1 ring-brand-300">
                    {milk ? L('বড়দের দাঁত', 'Adult teeth') : L('দুধ দাঁত (শিশু)', 'Milk teeth (child)')}
                </button>
            </div>
            <div className="space-y-1 rounded-xl bg-slate-50 p-1.5">
                {arch(set.up)}
                <div className="border-t border-dashed border-slate-300" />
                {arch(set.down)}
            </div>
            {/* 4 colours only (not 17 conditions) */}
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
                <span className="flex items-center gap-1"><i className="h-3 w-3 rounded bg-brand-600" /> {L('এবার', 'This visit')}</span>
                <span className="flex items-center gap-1"><i className="h-3 w-3 rounded bg-amber-200 ring-1 ring-amber-300" /> {L('বাকি আছে', 'Pending')}</span>
                <span className="flex items-center gap-1"><i className="h-3 w-3 rounded bg-emerald-200 ring-1 ring-emerald-300" /> {L('আগে করা', 'Done before')}</span>
                <span className="flex items-center gap-1"><i className="h-3 w-3 rounded bg-slate-200 ring-1 ring-slate-300" /> {L('তোলা / নেই', 'Extracted / missing')}</span>
            </div>

            {/* one tooth: its sheet */}
            {open && !multi && (
                <div className="space-y-2 rounded-xl bg-white p-3 ring-2 ring-brand-200">
                    <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1 font-semibold">{toothName(open)}</div>
                        <button type="button" aria-label={L('বন্ধ', 'Close')} onClick={() => setOpen(null)} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
                    </div>
                    {toothHistory.length > 0 ? (
                        <ul className="space-y-0.5 text-xs text-slate-600">
                            {toothHistory.map((h, i) => (
                                <li key={i}>• {h.at ? new Date(h.at).toLocaleDateString('bn-BD') : ''} — {h.proc}{h.status !== 'done' ? ` (${L(STATUS_BN[h.status], STATUS_EN[h.status])})` : ''}{h.by ? ` · ${h.by}` : ''}</li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-xs text-muted">{L('এই দাঁতে আগে কিছু লেখা নেই।', 'Nothing recorded on this tooth before.')}</p>
                    )}
                    {statusPick}
                    <div className="grid grid-cols-3 gap-1.5">
                        {QUICK.map((q) => (
                            <button key={q} type="button" onClick={() => (q === 'ফিলিং' && !surf.length ? setSurf(['O']) : add(q, [open], status, q === 'ফিলিং' ? surf : []))} className={cx('min-h-11 rounded-xl px-2 text-xs font-medium ring-1', q === 'ফিলিং' && surf.length ? 'bg-brand-50 ring-brand-300' : 'bg-white ring-line hover:bg-slate-50')}>
                                {q}
                            </button>
                        ))}
                    </div>
                    {/* filling: which side (optional) — tap ফিলিং again to add */}
                    {surf.length > 0 && (
                        <div>
                            <div className="mb-1 text-xs text-muted">{L('ফিলিং — দাঁতের কোন দিকে? (ইচ্ছা হলে) · তারপর আবার "ফিলিং" চাপুন', 'Filling — which surface? (optional) · then tap "ফিলিং" again')}</div>
                            <div className="flex flex-wrap gap-1">
                                {SURFACES.map(([k, l, en]) => (
                                    <button key={k} type="button" aria-pressed={surf.includes(k)} onClick={() => setSurf((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))} className={cx('min-h-9 rounded-full px-2.5 text-xs ring-1', surf.includes(k) ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                        {k} · {L(l, en)}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                        <ComboSelect className="min-w-[12rem] flex-1" value="" options={procs} onPick={(p) => add(p, [open], status)} onCustom={onNewProc} addLabel={L('নতুন চিকিৎসা যোগ করুন', 'Add new treatment')} placeholder={L('অন্য চিকিৎসা — খুঁজুন বা লিখুন', 'Other treatment — search or type')} aria-label={L('দাঁতের চিকিৎসা', 'Dental treatment')} />
                        <button type="button" onClick={() => (setMulti([open]), setOpen(null))} className="min-h-11 rounded-xl px-3 text-xs text-brand-700 ring-1 ring-brand-300">{L('+ আরও দাঁত বাছুন', '+ Pick more teeth')}</button>
                    </div>
                </div>
            )}

            {/* several teeth / whole mouth */}
            {multi && (
                <div className="space-y-2 rounded-xl bg-white p-3 ring-2 ring-brand-200">
                    <div className="flex items-center gap-2 text-sm">
                        <span className="flex-1 font-medium">{multi.length ? L(`${digits(multi.length)}টা দাঁত: ${digits(multi.join(', '))}`, `${digits(multi.length)} teeth: ${digits(multi.join(', '))}`) : L('দাঁত না বাছলে পুরো মুখের জন্য (যেমন স্কেলিং)', 'No teeth picked = whole mouth (e.g. scaling)')}</span>
                        <button type="button" onClick={() => setMulti(null)} className="text-xs text-muted">{L('বাতিল', 'Cancel')}</button>
                    </div>
                    {statusPick}
                    <ComboSelect value="" options={procs} onPick={(p) => add(p, multi, status)} onCustom={onNewProc} addLabel={L('নতুন চিকিৎসা যোগ করুন', 'Add new treatment')} placeholder={L('কী করবেন — খুঁজুন বা লিখুন', 'What to do — search or type')} aria-label={L('দাঁতের চিকিৎসা', 'Dental treatment')} />
                </div>
            )}
            {!open && !multi && (
                <button type="button" onClick={() => setMulti([])} className="text-xs font-medium text-brand-700">{L('+ পুরো মুখ / কয়েকটা দাঁত একসাথে (যেমন স্কেলিং)', '+ Whole mouth / several teeth at once (e.g. scaling)')}</button>
            )}

            {rows.length > 0 && (
                <ul className="space-y-1">
                    {rows.map((r, i) => (
                        <li key={i} className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-2 py-1 text-sm ring-1 ring-line">
                            <span className="min-w-0 flex-1">{dentalLine({ ...r, status: 'done' })}</span>
                            {/* status — tap to change */}
                            <button type="button" onClick={() => setRows((x) => x.map((y, j) => (j === i ? { ...y, status: { done: 'started', started: 'planned', planned: 'done' }[y.status || 'done'] } : y)))} className={cx('min-h-8 rounded-full px-2.5 text-[11px] ring-1', (r.status || 'done') === 'done' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : r.status === 'started' ? 'bg-sky-50 text-sky-800 ring-sky-200' : 'bg-amber-50 text-amber-800 ring-amber-200')} title={L('চাপলে বদলায়', 'Tap to change')}>
                                {L(STATUS_BN[r.status || 'done'], STATUS_EN[r.status || 'done'])}
                            </button>
                            {/* the price — edit once, it is remembered for this treatment */}
                            <label className="flex shrink-0 items-center gap-0.5 text-slate-500">
                                ৳
                                <input
                                    inputMode="numeric"
                                    aria-label={L(`${r.proc} — দাম`, `${r.proc} — price`)}
                                    value={r.price ?? ''}
                                    placeholder={L('দাম', 'Price')}
                                    onChange={(e) => {
                                        const v = Number(e.target.value.replace(/\D/g, '')) || 0;
                                        setRows((x) => x.map((y, j) => (j === i ? { ...y, price: v } : y)));
                                    }}
                                    onBlur={() => r.price > 0 && onPrice?.(r.proc, Math.round(r.price / unitsOf(r)))}
                                    className="h-9 w-20 rounded-lg border border-line px-2 text-right text-ink outline-none focus:border-brand-500"
                                />
                            </label>
                            <button type="button" aria-label={L('সরান', 'Remove')} onClick={() => setRows((x) => x.filter((_, j) => j !== i))} className="grid h-9 w-9 place-items-center text-slate-400 hover:text-rose-600">
                                <X className="h-4 w-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {(today > 0 || later > 0 || prevDue > 0) && (
                <div className="space-y-1 rounded-lg bg-brand-50 px-3 py-2 text-sm">
                    {prevDue > 0 && <p className="flex justify-between"><span>{L('আগের বাকি', 'Earlier due')}</span><b>{tk(prevDue)}</b></p>}
                    {today > 0 && <p className="flex justify-between"><span>{L('এবারের খরচ', 'This visit')}</span><b>{tk(today)}</b></p>}
                    {later > 0 && <p className="flex justify-between text-xs text-muted"><span>{L('পরে লাগবে (আনুমানিক)', 'Later (estimate)')}</span><span>{tk(later)}</span></p>}
                    {setPaid && (
                        <label className="flex items-center justify-between gap-2">
                            <span>{L('আজ পেলাম', 'Received today')}</span>
                            <span className="flex items-center gap-1">
                                ৳
                                <input inputMode="numeric" aria-label={L('আজ কত টাকা পেলাম', 'Amount received today')} value={paid || ''} placeholder={L('০', '0')} onChange={(e) => setPaid(Number(e.target.value.replace(/\D/g, '')) || 0)} className="h-9 w-24 rounded-lg border border-line bg-white px-2 text-right outline-none focus:border-brand-500" />
                            </span>
                        </label>
                    )}
                    <p className="flex justify-between border-t border-brand-200 pt-1"><span>{L('মোট বাকি', 'Total due')}</span><b>{tk(Math.max(0, prevDue + today - paid))}</b></p>
                </div>
            )}
            {/* consent for extraction / RCT / surgery — recorded, never blocking */}
            {setConsent && needsConsent(rows) && (
                <label className="flex min-h-11 items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <input type="checkbox" className="mt-1 h-5 w-5 accent-brand-700" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    <span>{L('রোগীকে চিকিৎসার ঝুঁকি, বিকল্প আর খরচ বুঝিয়ে বলেছি — রোগী রাজি (সম্মতি)', 'I explained the risks, options and cost to the patient — patient agrees (consent)')}</span>
                </label>
            )}
            {/* after-care advice — one tap puts it in the pad's Advice (and on the print / patient app) */}
            {onAdvice && advice.length > 0 && (
                <div>
                    <div className="mb-1 text-xs text-muted">{L('চিকিৎসার পরের উপদেশ — চাপলে উপদেশে বসে', 'After-care advice — tap to add to Advice')}</div>
                    <div className="flex flex-wrap gap-1.5">
                        {advice.map((a) => {
                            const on = adviceText.includes(a);
                            return (
                                <button key={a} type="button" aria-pressed={on} onClick={() => onAdvice(a)} className={cx('min-h-9 rounded-full px-3 text-left text-xs ring-1', on ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                    {a}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
            {/* X-ray (IOPA) / mouth photos — kept on this visit (real build: upload to the patient's record, tagged by tooth) */}
            {setFiles && (
                <div className="flex flex-wrap items-center gap-1.5">
                    <label className="flex min-h-9 cursor-pointer items-center gap-1 rounded-full px-3 text-xs text-brand-700 ring-1 ring-brand-300">
                        📷 {L('এক্স-রে / ছবি যোগ', 'Add X-ray / photo')}
                        <input type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => { const fs2 = [...(e.target.files || [])].map((f) => ({ name: f.name, at: new Date().toISOString(), tooth: open || undefined })); if (fs2.length) setFiles((x) => [...x, ...fs2]); e.target.value = ''; }} />
                    </label>
                    {files.map((f, i) => (
                        <span key={i} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-slate-100 pl-3 text-xs">
                            🖼 {f.tooth ? `${digits(f.tooth)} · ` : ''}{f.name}
                            <button type="button" aria-label={L('ছবি সরান', 'Remove photo')} onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="grid h-9 w-8 place-items-center text-slate-400 hover:text-rose-600"><X className="h-3.5 w-3.5" /></button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
