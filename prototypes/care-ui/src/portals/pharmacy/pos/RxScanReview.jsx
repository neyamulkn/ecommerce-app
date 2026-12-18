// AI Rx scan inside POS (paid add-on `ai_scan`): photo → AI reads lines → Review → "উপলব্ধগুলো কার্টে দিন".
// Rules (chat): AI never sells, never invents a medicine (only catalog matches), never states stock or price — those come
// from the database. Confidence ≥95 green · 75–94 amber with alternatives · <75 red (pick manually).
// Handwriting: cropped snippet + ranked candidates + [ঠিক আছে] [নিজে খুঁজুন] [পড়া যাচ্ছে না].
// Quantity from dose: 1+1+1 × 5 দিন = 15 Tablet → 1 Strip + 5 Tablet. Rx-only lines need pharmacist confirmation.
// Demo: the photo and the AI read are fixed sample data.

import { useEffect, useMemo, useState } from 'react';
import { Camera, Upload, Sparkles, CheckCircle2, Lock, Search, Replace, PackageSearch, EyeOff, Check, Image as ImageIcon, ShieldCheck } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { accessOf } from '../../../mock/slices/session';
import { ADDONS } from '../../../mock/slices/pharmacyStock';
import { Badge, Button, Field, Input, ReviewModal } from '../../../ui/kit';
import { taka, unitBase, cx, unitName, fmtQty, humanStock } from '../../../lib/format';
import { searchMeds } from '../../../lib/search';
import { findSubstitutes } from '../P1_counter';
import { bnNum, perDayOf, splitToUnits } from './logic';
import { meter } from '../../../lib/usage';

const DOCTOR = { name: 'Dr. Rafiqul Islam', degree: 'MBBS, FCPS (Medicine)', reg: 'A-38211', chamber: 'Popular Diagnostic, Mirpur' };

// What the "AI" read from the sample photo. medicineId = catalog match (never a made-up medicine).
const DEMO_READ = [
    { id: 'l1', raw: 'Tab. Napa 500mg', dose: '1+1+1', days: 5, conf: 97, medicineId: 1, hand: 'Tab. Napa 500  1+1+1 × 5d' },
    {
        id: 'l2', raw: 'Cap. S?rgel 20', dose: '1+0+1', days: 14, conf: 82, medicineId: 4, handwriting: true, hand: 'Cap. Srgl 20  1+0+1 × 14d',
        candidates: [{ medicineId: 4, p: 82 }, { medicineId: 3, p: 13 }, { medicineId: 5, p: 5 }],
    },
    { id: 'l3', raw: 'Tab. Monas 10', dose: '0+0+1', days: 14, conf: 86, medicineId: 7, hand: 'Tab. Monas 10  0+0+1 × 14d', candidates: [{ medicineId: 7, p: 86 }, { medicineId: 5, p: 9 }] },
    { id: 'l4', raw: 'Tab. Azithrocin 500', dose: '1+0+0', days: 3, conf: 96, medicineId: 8, hand: 'Tab. Azithrocin 500  1+0+0 × 3d' },
    { id: 'l5', raw: '(অস্পষ্ট) ……… 1 tsf', dose: '1+1+1', days: 7, conf: 41, medicineId: null, hand: '~~~~ 1 tsf  tds × 7' },
];
const STEPS = ['ছবি নেওয়া হলো', 'লেখা পড়া হচ্ছে (OCR)', 'ক্যাটালগে মেলানো', 'স্টক ও দাম ডাটাবেস থেকে'];
const STEPS_EN = ['Photo taken', 'Reading the text (OCR)', 'Matching the catalog', 'Stock & price from database'];

const toneOf = (c) => (c >= 95 ? 'green' : c >= 75 ? 'amber' : 'red');
const RING = { green: 'border-emerald-300', amber: 'border-amber-300', red: 'border-rose-300' };

/** Locked state when the add-on is off — upgrade prompt. */
function Locked({ onClose }) {
    const st = useStore();
    const { L, sessionToggleAddon } = st;
    const { role } = accessOf(st);
    const addon = ADDONS.find((a) => a.key === 'ai_scan');
    const owner = ['owner', 'co_owner'].includes(role);
    return (
        <div className="space-y-4 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-violet-50 text-violet-700">
                <Lock className="h-8 w-8" />
            </div>
            <div>
                <div className="text-lg font-semibold">{L('AI প্রেসক্রিপশন স্ক্যান — অ্যাড-অন', 'AI prescription scan — add-on')}</div>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{L('কাগজের প্রেসক্রিপশনের ছবি তুললেই ওষুধ, ডোজ ও পরিমাণ কার্টে চলে আসে — ফার্মাসিস্ট শুধু মিলিয়ে দেখেন।', 'Photo of a paper Rx → medicines, dose and quantity into the cart; the pharmacist checks.')}</p>
            </div>
            <ul className="mx-auto max-w-sm space-y-1.5 text-left text-sm">
                {[L('হাতের লেখাও পড়ে — সন্দেহ হলে বিকল্প দেখায়', 'Reads handwriting, shows candidates'), L('ডোজ থেকে পরিমাণ হিসাব (১+১+১ × ৫ = ১৫)', 'Quantity from dose'), L('স্টকে না থাকলে একই জেনেরিকের বিকল্প', 'Same-generic substitutes when out of stock')].map((t) => (
                    <li key={t} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {t}
                    </li>
                ))}
            </ul>
            <div className="text-2xl font-bold tabular-nums">
                {taka(addon?.price || 300)}
                <span className="text-sm font-normal text-muted"> / {L('মাস', 'month')}</span>
            </div>
            {owner ? (
                <Button size="lg" className="w-full" onClick={() => sessionToggleAddon('ai_scan', true)}>
                    <Sparkles className="h-5 w-5" /> {L('অ্যাড-অন চালু করুন', 'Turn on add-on')}
                </Button>
            ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">{L('মালিককে বলুন সেটিং → প্ল্যান থেকে AI স্ক্যান চালু করতে।', 'Ask the owner to turn on AI Scan in Settings → Plan.')}</p>
            )}
            <Button variant="ghost" className="w-full" onClick={onClose}>
                {L('এখন না', 'Not now')}
            </Button>
        </div>
    );
}

/** Sample prescription "photo" (placeholder art) with the read lines numbered. */
function RxPhoto({ focus, compact }) {
    const { L } = useStore();
    const hand = { fontFamily: '"Segoe Script","Bradley Hand","Comic Sans MS",cursive' };
    return (
        <div className={cx('relative overflow-hidden rounded-2xl ring-1 ring-line', compact ? 'h-40' : 'h-full min-h-[420px]')} style={{ background: '#fbf8ef', color: '#1e293b' }}>
            <div className="border-b px-4 py-2.5" style={{ borderColor: '#cbd5e1' }}>
                <div className="text-sm font-bold" style={{ color: '#0f766e' }}>
                    {DOCTOR.name}
                </div>
                <div className="text-[10px]" style={{ color: '#475569' }}>
                    {DOCTOR.degree} · BMDC {DOCTOR.reg} · {DOCTOR.chamber}
                </div>
            </div>
            <div className="px-4 pt-2">
                <div className="text-2xl font-bold italic" style={{ color: '#0f766e' }}>
                    Rx
                </div>
                <div className="mt-1 space-y-3" style={hand}>
                    {DEMO_READ.map((l, i) => (
                        <div key={l.id} className={cx('relative -mx-1 flex items-center gap-2 rounded px-1 text-[15px]', focus === l.id && 'outline outline-2 outline-offset-2')} style={{ outlineColor: '#8b5cf6', transform: `rotate(${[-1, 0.6, -0.4, 0.8, -1.4][i]}deg)` }}>
                            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-sans font-bold text-white" style={{ background: '#8b5cf6' }}>
                                {i + 1}
                            </span>
                            <span className={cx(l.conf < 75 && 'blur-[1.2px]')}>{l.hand}</span>
                        </div>
                    ))}
                </div>
            </div>
            <div className="absolute inset-x-0 bottom-2 text-center text-[10px]" style={{ color: '#64748b' }}>
                {L('ডেমো ছবি — আসল অ্যাপে ক্যামেরার ছবি', 'Demo photo — the real app uses the camera')}
            </div>
        </div>
    );
}

/** Dose text: "১+১+১ × ৫ দিন = 15 Tablet → 1 Strip + 5 Tablet". */
const doseText = (med, l, base, lang) => `${bnNum(l.dose, lang)} × ${bnNum(l.days, lang)} ${lang === 'en' ? 'days' : 'দিন'} = ${bnNum(base, lang)} ${unitName(med.pack[med.pack.length - 1].unit, lang)}`;

function ReviewLine({ l, s, set, focus, onFocus, inCartBase, onOos, lang }) {
    const { medicines, medicineById, stockOf, L } = useStore();
    const [q, setQ] = useState('');
    const med = s.choice ? medicineById(s.choice) : null;
    const tone = s.manual ? 'green' : toneOf(l.conf);
    const base = med ? Math.ceil(perDayOf(l.dose) * l.days) : 0;
    const have = med ? Math.max(0, stockOf(med.id) - inCartBase(med.id)) : 0;
    const subs = med && have <= 0 ? findSubstitutes(med, medicines, stockOf) : [];
    const sub = s.subId ? medicineById(s.subId) : null;
    const sellMed = sub || med;
    const sellHave = sellMed ? Math.max(0, stockOf(sellMed.id) - inCartBase(sellMed.id)) : 0;
    const sellBase = Math.min(base, sellHave);
    const parts = sellMed ? splitToUnits(sellMed, sellBase) : [];
    const amount = sellMed ? sellBase * sellMed.mrp : 0;
    const search = q.trim();
    const found = search ? searchMeds(medicines, search, { limit: 5 }) : [];

    if (s.status === 'unreadable')
        return (
            <div className="flex min-h-11 items-center gap-2 rounded-2xl border border-dashed border-line p-3 text-sm text-muted">
                <EyeOff className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">
                    <span className="font-mono">{l.raw}</span> — {L('পড়া যায়নি, কাস্টমারকে জিজ্ঞেস করুন / বাদ', 'Unreadable — ask the customer / skipped')}
                </span>
                <button className="min-h-11 shrink-0 px-2 font-medium text-brand-700" onClick={() => set({ status: 'pending' })}>
                    {L('ফেরান', 'Undo')}
                </button>
            </div>
        );

    return (
        <div onMouseEnter={onFocus} onFocus={onFocus} className={cx('rounded-2xl border bg-white p-3', focus ? 'ring-2 ring-violet-200' : '', s.status === 'ok' ? 'border-emerald-300' : RING[tone])}>
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{L('AI পড়েছে', 'AI read')}</div>
                    <div className="truncate font-mono text-sm">
                        {l.raw} <span className="text-muted">· {l.dose} × {l.days}d</span>
                    </div>
                </div>
                <Badge tone={tone}>
                    {s.manual ? L('নিজে বাছা', 'Manual') : `${bnNum(l.conf, lang)}%`}
                </Badge>
            </div>

            {l.handwriting && !s.manual && (
                <div className="mt-2 flex items-center gap-3">
                    <div className="h-12 w-36 shrink-0 overflow-hidden rounded-lg px-2 text-lg leading-[48px] ring-1 ring-amber-300" style={{ background: '#fbf8ef', color: '#1e293b', fontFamily: '"Segoe Script","Bradley Hand",cursive', transform: 'rotate(-1deg)' }} aria-label={L('হাতের লেখার অংশ', 'Handwriting snippet')}>
                        Srgl 20
                    </div>
                    <span className="text-xs text-amber-800">{L('হাতের লেখা — কোনটা?', 'Handwriting — which one?')}</span>
                </div>
            )}

            {/* candidates (amber) */}
            {l.candidates && !s.manual && s.status === 'pending' && (
                <div className="mt-2 grid gap-1.5" role="radiogroup">
                    {l.candidates.map((c) => {
                        const m = medicineById(c.medicineId);
                        if (!m) return null;
                        return (
                            <button
                                key={c.medicineId}
                                role="radio"
                                aria-checked={s.choice === c.medicineId}
                                onClick={() => set({ choice: c.medicineId, subId: null })}
                                className={cx('flex min-h-11 items-center gap-2 rounded-xl px-3 text-left text-sm ring-1', s.choice === c.medicineId ? 'bg-amber-50 ring-amber-300' : 'ring-line hover:bg-slate-50')}
                            >
                                <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2', s.choice === c.medicineId ? 'bg-amber-500 ring-amber-500' : 'ring-slate-300')}>{s.choice === c.medicineId && <Check className="h-3 w-3 text-white" />}</span>
                                <span className="min-w-0 flex-1 truncate">
                                    <b>{m.brand}</b> <span className="text-muted">· {m.generic}</span>
                                </span>
                                <span className="tabular-nums text-muted">{bnNum(c.p, lang)}%</span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* manual search (red, or "নিজে খুঁজুন") */}
            {(s.searching || (!med && s.status === 'pending')) && (
                <div className="mt-2 space-y-1.5">
                    <div className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 focus-within:ring-2 focus-within:ring-brand-500">
                        <Search className="h-4 w-4 text-slate-400" />
                        <input autoFocus={s.searching} className="h-full w-full bg-transparent text-[15px] outline-none" placeholder={L('ওষুধের নাম / জেনেরিক লিখুন', 'Type medicine / generic')} value={q} onChange={(e) => setQ(e.target.value)} />
                    </div>
                    {found.map((m) => (
                        <button key={m.id} onClick={() => (set({ choice: m.id, manual: true, searching: false, subId: null, status: 'ok', tapped: true, rxOk: true }), setQ(''))} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm ring-1 ring-line hover:bg-slate-50">
                            <span className="min-w-0 flex-1 truncate">
                                <b>{m.brand}</b> <span className="text-muted">· {m.generic} {m.strength}</span>
                            </span>
                        </button>
                    ))}
                </div>
            )}

            {/* matched medicine — stock, price, rack from the database */}
            {med && (
                <div className="mt-2 rounded-xl bg-slate-50 p-2.5 text-sm">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <b>{med.brand}</b>
                        <span className="text-xs text-muted">
                            {med.generic} {med.strength}
                        </span>
                        {med.rx && <Badge tone="violet">{L('শুধু প্রেসক্রিপশনে', 'Rx-only')}</Badge>}
                    </div>
                    <div className="mt-1 text-xs text-slate-600">{doseText(med, l, base, lang)}</div>
                    {have > 0 ? (
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                            <span className="font-semibold text-ink">→ {parts.map((p) => fmtQty(p.qty, p.unit)).join(' + ')}</span>
                            <span className={have >= base ? 'text-emerald-700' : 'text-amber-700'}>
                                {L('স্টক', 'Stock')}: {humanStock(have, med.pack)}
                                {have < base && L(' (কম — যতটুকু আছে)', ' (short — what we have)')}
                            </span>
                            <span>Rack {med.rack}</span>
                            <b className="ml-auto text-sm tabular-nums">{taka(amount)}</b>
                        </div>
                    ) : (
                        <div className="mt-2 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
                                <PackageSearch className="h-4 w-4" /> {L('স্টকে নেই', 'Out of stock')}
                            </div>
                            {subs.slice(0, 1).map((x) => {
                                const diff = (x.mrp - med.mrp) * unitBase(x, x.pack[x.pack.length - 1].unit);
                                const on = s.subId === x.id;
                                return (
                                    <div key={x.id} className={cx('rounded-xl p-2.5 ring-1', on ? 'bg-emerald-50 ring-emerald-300' : 'bg-white ring-emerald-200')}>
                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                                            <Replace className="h-3.5 w-3.5" /> {L('একই জেনেরিক ও স্ট্রেংথ', 'Same generic & strength')}
                                        </div>
                                        <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs">
                                            <b className="text-sm">{x.brand}</b>
                                            <span>{x.company}</span>
                                            <span className={diff > 0 ? 'text-rose-600' : 'text-emerald-700'}>{Math.abs(diff) < 0.01 ? L('একই দাম', 'same price') : `${diff > 0 ? '+' : '−'}${taka(Math.abs(diff))}/${unitName(x.pack[x.pack.length - 1].unit)}`}</span>
                                            <span>
                                                {L('স্টক', 'stock')} {humanStock(stockOf(x.id), x.pack)}
                                            </span>
                                        </div>
                                        {on && (
                                            <div className="mt-1 text-xs font-semibold">
                                                → {parts.map((p) => fmtQty(p.qty, p.unit)).join(' + ')} · {taka(amount)}
                                            </div>
                                        )}
                                        <div className="mt-2 grid grid-cols-2 gap-1.5">
                                            <Button size="sm" variant={on ? 'primary' : 'soft'} className="h-11" onClick={() => set(on ? { subId: null, status: 'pending' } : { subId: x.id, tapped: false, rxOk: false, status: 'ok' })}>
                                                {on ? <Check className="h-4 w-4" /> : null} {on ? L('বিকল্প নেওয়া হলো', 'Substitute chosen') : L('বিকল্প দিন', 'Use substitute')}
                                            </Button>
                                            <Button size="sm" variant="outline" className="h-11" onClick={() => onOos(med, base)}>
                                                {L('রিকোয়েস্ট / কাছে খুঁজুন', 'Request / nearby')}
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                            {!subs.length && (
                                <Button size="sm" variant="amber" className="h-11 w-full" onClick={() => onOos(med, base)}>
                                    {L('কাছের ফার্মেসিতে খুঁজুন / রিকোয়েস্ট', 'Find nearby / Request')}
                                </Button>
                            )}
                            {sub && med.rx && <p className="text-[11px] text-emerald-900">{L('ফার্মাসিস্ট রোগীকে জানিয়ে বদলাবেন — নিঃশব্দে নয়।', 'Pharmacist tells the patient — never silent.')}</p>}
                        </div>
                    )}
                </div>
            )}

            {/* Rx-only: pharmacist confirmation — only when nobody has looked yet (auto-accepted ≥95% or a substitute);
                the pharmacist's own "ঠিক আছে" on the paper already is that check (no second tick, owner 2026-11-23) */}
            {sellMed?.rx && s.status === 'ok' && sellHave > 0 && !s.tapped && (
                <label className="mt-2 flex min-h-11 items-center gap-3 rounded-xl bg-violet-50 px-3 text-sm text-violet-900 ring-1 ring-violet-200">
                    <input type="checkbox" className="h-5 w-5" checked={!!s.rxOk} onChange={(e) => set({ rxOk: e.target.checked })} />
                    <ShieldCheck className="h-4 w-4 shrink-0" /> {L('ফার্মাসিস্ট প্রেসক্রিপশন মিলিয়ে দেখেছেন', 'Pharmacist checked the prescription')}
                </label>
            )}

            {/* actions */}
            <div className="mt-2 flex flex-wrap gap-1.5">
                {s.status === 'pending' && med && have > 0 && (
                    <Button size="sm" className="h-11 flex-1" onClick={() => set({ status: 'ok', searching: false, tapped: true, rxOk: true })}>
                        <CheckCircle2 className="h-4 w-4" /> {L('ঠিক আছে', 'Correct')}
                    </Button>
                )}
                {s.status === 'ok' && !s.subId && (
                    <button className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200" onClick={() => set({ status: 'pending' })}>
                        <Check className="h-4 w-4" /> {L('কার্টে যাবে — বাদ দিতে চাপুন', 'Goes to cart — tap to hold back')}
                    </button>
                )}
                {!s.searching && (
                    <Button size="sm" variant="outline" className="h-11" onClick={() => set({ searching: true, status: 'pending' })}>
                        <Search className="h-4 w-4" /> {L('নিজে খুঁজুন', 'Search myself')}
                    </Button>
                )}
                <Button size="sm" variant="ghost" className="h-11" onClick={() => set({ status: 'unreadable', searching: false })}>
                    <EyeOff className="h-4 w-4" /> {L('পড়া যাচ্ছে না', "Can't read")}
                </Button>
            </div>
        </div>
    );
}

// startWith = 'camera' | 'upload': already chosen in the প্রেসক্রিপশন door → go straight to reading (no second choice)
export function RxScanSheet({ open, onClose, inCartBase, onAdd, onOos, returnFocus, startWith }) {
    const st = useStore();
    const { stockOf, medicineById, session, L, lang } = st;
    const enabled = accessOf(st).addons.includes('ai_scan');
    const [phase, setPhase] = useState('capture'); // capture | reading | review
    const [step, setStep] = useState(0);
    const [source, setSource] = useState('camera');
    const [lines, setLines] = useState({});
    const [focus, setFocus] = useState(null);
    const [doc, setDoc] = useState({ prescriber: DOCTOR.name, prescriberReg: DOCTOR.reg, patientName: '', patientPhone: '' });
    // "সব ৩ দিনের দেন" — one day count for every line (null = the full course written); a line never goes past its own course
    const [daysAll, setDaysAll] = useState(null);
    const eff = (l) => (daysAll ? { ...l, days: Math.min(daysAll, l.days) } : l);

    useEffect(() => {
        if (!open) {
            setPhase('capture');
            setStep(0);
            setDaysAll(null);
        } else if (startWith && enabled) {
            setSource(startWith);
            setPhase('reading');
        }
    }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (phase !== 'reading') return;
        meter('ph:shifa', 'ai:rx_scan'); // one AI read (lib/usage.js)
        setStep(0);
        const ids = STEPS.map((_, i) => setTimeout(() => setStep(i + 1), 380 * (i + 1)));
        const done = setTimeout(() => {
            setLines(
                Object.fromEntries(
                    DEMO_READ.map((l) => {
                        const inStock = l.medicineId && stockOf(l.medicineId) - inCartBase(l.medicineId) > 0;
                        return [l.id, { choice: l.medicineId, status: l.conf >= 95 && inStock ? 'ok' : 'pending', rxOk: false }];
                    }),
                ),
            );
            setPhase('review');
        }, 380 * (STEPS.length + 1));
        return () => [...ids, done].forEach(clearTimeout);
    }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

    /** Lines that can go to the cart now: accepted, in stock (or substitute chosen), Rx-only confirmed. */
    const ready = useMemo(() => {
        const out = [];
        const taken = {};
        for (const l of DEMO_READ) {
            const s = lines[l.id];
            if (!s || s.status !== 'ok' || !s.choice) continue;
            const med = medicineById(s.subId || s.choice);
            if (!med) continue;
            if (med.rx && !s.rxOk) continue;
            const have = Math.max(0, stockOf(med.id) - inCartBase(med.id) - (taken[med.id] || 0));
            const base = Math.min(Math.ceil(perDayOf(l.dose) * eff(l).days), have);
            if (base <= 0) continue;
            taken[med.id] = (taken[med.id] || 0) + base;
            // one cart line per medicine (pieces) when the shop sells it loose; else whole packs as before
            const loose = med.pack[med.pack.length - 1].unit;
            (med.sell.includes(loose) ? [{ unit: loose, qty: base }] : splitToUnits(med, base)).forEach((p) => out.push({ lineId: l.id, medicineId: med.id, unit: p.unit, qty: p.qty, subFor: s.subId ? s.choice : undefined, rx: med.rx }));
        }
        return out;
    }, [lines, medicineById, stockOf, inCartBase, daysAll]); // eslint-disable-line react-hooks/exhaustive-deps
    const readyIds = new Set(ready.map((r) => r.lineId));
    const waitingRx = DEMO_READ.filter((l) => lines[l.id]?.status === 'ok' && medicineById(lines[l.id].subId || lines[l.id].choice)?.rx && !lines[l.id].rxOk).length;
    const left = DEMO_READ.length - readyIds.size;

    const add = () => {
        const hasRx = ready.some((r) => r.rx);
        onAdd({
            lines: ready.map(({ medicineId, unit, qty, subFor }) => ({ medicineId, unit, qty, subFor })),
            rxRef: hasRx ? { kind: 'paper', rxId: null, rxCode: 'Paper Rx (AI scan)', prescriber: doc.prescriber, prescriberReg: doc.prescriberReg, patientName: doc.patientName || 'Walk-in', patientPhone: doc.patientPhone, pharmacist: session?.userName, controlledOk: false } : null,
            scan: {
                patient: doc.patientName || 'Walk-in',
                source,
                status: 'sent',
                lines: DEMO_READ.map((l) => {
                    const id = lines[l.id]?.subId || lines[l.id]?.choice || null;
                    const m = id ? medicineById(id) : null;
                    return { raw: `${l.raw} ${l.dose} × ${l.days}`, medicineId: id, qty: Math.ceil(perDayOf(l.dose) * eff(l).days), unit: m ? m.pack[m.pack.length - 1].unit : 'Tablet', state: readyIds.has(l.id) ? 'confirmed' : 'rejected' };
                }),
            },
        });
    };

    const title = !enabled ? L('AI প্রেসক্রিপশন স্ক্যান', 'AI Rx scan') : phase === 'review' ? L('AI যা পড়েছে — মিলিয়ে দেখুন', 'Review what AI read') : L('প্রেসক্রিপশনের ছবি', 'Prescription photo');

    return (
        // ReviewModal (UI_PATTERNS): photo left, lines right; closing mid-review asks "বাদ দেবেন?".
        <ReviewModal
            open={open}
            onClose={onClose}
            title={title}
            returnFocus={returnFocus}
            dirty={enabled && phase === 'review'}
            dirtyText={L('AI যা পড়েছে ও আপনার মিলানো লাইন মুছে যাবে।', 'The AI reading and your checks will be lost.')}
            preview={
                enabled && phase === 'review' ? (
                    <>
                        <div className="md:hidden">
                            <RxPhoto focus={focus} compact />
                        </div>
                        <div className="hidden md:block">
                            <RxPhoto focus={focus} />
                        </div>
                    </>
                ) : null
            }
            previewNote={
                <span className="flex items-center gap-1.5">
                    <ImageIcon className="h-3.5 w-3.5" /> {L('মূল ছবি অডিটের জন্য সংরক্ষিত থাকবে', 'Original photo kept for audit')}
                </span>
            }
            footer={
                enabled && phase === 'review' ? (
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-muted">
                            <span>
                                {bnNum(readyIds.size, lang)}/{bnNum(DEMO_READ.length, lang)} {L('লাইন রেডি', 'lines ready')}
                                {waitingRx > 0 && ` · ${bnNum(waitingRx, lang)} ${L('টি প্রেসক্রিপশনের ওষুধ নিশ্চিত বাকি', 'Rx to confirm')}`}
                            </span>
                            {left > 0 && <span>{L('বাকিগুলো কার্টে যাবে না', 'Others stay out')}</span>}
                        </div>
                        <Button size="lg" className="h-13 w-full text-base" disabled={!ready.length} onClick={add}>
                            <CheckCircle2 className="h-5 w-5" /> {L('উপলব্ধগুলো কার্টে দিন', 'Add available to cart')} ({L(`${bnNum(readyIds.size, lang)}টা ওষুধ`, `${readyIds.size} medicines`)})
                        </Button>
                    </div>
                ) : null
            }
        >
            {!enabled ? (
                <Locked onClose={onClose} />
            ) : phase === 'capture' ? (
                <div className="space-y-4">
                    <div className="relative mx-auto grid aspect-[4/5] w-full max-w-xs place-items-center overflow-hidden rounded-2xl bg-slate-900 text-white">
                        <div className="absolute inset-5 rounded-xl border-2 border-dashed border-white/50" />
                        <div className="relative flex flex-col items-center gap-2 px-6 text-center text-sm">
                            <Camera className="h-8 w-8 opacity-80" />
                            {L('পুরো কাগজ ফ্রেমে রাখুন, আলো পরিষ্কার রাখুন', 'Fit the whole page, good light')}
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <Button size="lg" className="h-13" autoFocus onClick={() => (setSource('camera'), setPhase('reading'))}>
                            <Camera className="h-5 w-5" /> {L('ছবি তুলুন', 'Take photo')}
                        </Button>
                        <Button size="lg" variant="outline" className="h-13" onClick={() => (setSource('upload'), setPhase('reading'))}>
                            <Upload className="h-5 w-5" /> {L('গ্যালারি', 'Gallery')}
                        </Button>
                    </div>
                    <p className="text-center text-xs text-muted">{L('AI শুধু পড়ে ও মেলায় — বিক্রি, স্টক ও দাম ঠিক করে ডাটাবেস আর ফার্মাসিস্ট।', 'AI only reads; stock, price and the sale are yours.')}</p>
                </div>
            ) : phase === 'reading' ? (
                <div className="space-y-4 py-4">
                    <div className="flex items-center gap-3">
                        <Sparkles className="h-6 w-6 animate-pulse text-violet-600" />
                        <div className="font-semibold">{L('AI প্রেসক্রিপশন পড়ছে…', 'AI is reading…')}</div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-violet-500 transition-all duration-300" style={{ width: `${(step / STEPS.length) * 100}%` }} />
                    </div>
                    <ul className="space-y-2 text-sm">
                        {STEPS.map((s, i) => (
                            <li key={s} className={cx('flex items-center gap-2', i < step ? 'text-ink' : 'text-slate-400')}>
                                {i < step ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <span className="h-4 w-4 rounded-full border-2 border-slate-200" />}
                                {L(s, STEPS_EN[i])}
                            </li>
                        ))}
                    </ul>
                </div>
            ) : (
                <>
                    <div className="space-y-3">
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                            <Badge tone="green">≥95% {L('নিশ্চিত', 'sure')}</Badge>
                            <Badge tone="amber">75–94% {L('মিলিয়ে দেখুন', 'check')}</Badge>
                            <Badge tone="red">&lt;75% {L('নিজে বাছুন', 'pick')}</Badge>
                        </div>
                        <div className="grid gap-2 rounded-2xl border border-line p-3 sm:grid-cols-2">
                            <Field label={L('ডাক্তার (AI পড়েছে)', 'Prescriber (read by AI)')}>
                                <Input value={doc.prescriber} onChange={(e) => setDoc({ ...doc, prescriber: e.target.value })} />
                            </Field>
                            <Field label="BMDC Reg.">
                                <Input value={doc.prescriberReg} onChange={(e) => setDoc({ ...doc, prescriberReg: e.target.value.toUpperCase() })} />
                            </Field>
                            <Field label={L('রোগীর নাম', 'Patient name')}>
                                <Input value={doc.patientName} onChange={(e) => setDoc({ ...doc, patientName: e.target.value })} placeholder="Walk-in" />
                            </Field>
                            <Field label={L('রোগীর মোবাইল (ঐচ্ছিক)', 'Patient phone (optional)')}>
                                <Input inputMode="tel" value={doc.patientPhone} onChange={(e) => setDoc({ ...doc, patientPhone: e.target.value })} placeholder="01XXXXXXXXX" />
                            </Field>
                        </div>
                        {/* কত দিনের — the same one-tap bar as the app-prescription drawer; each line works it out from its dose */}
                        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1.5 rounded-2xl bg-white/95 py-1 backdrop-blur">
                            <span className="text-xs font-semibold text-slate-700">{L('সব ওষুধ কত দিনের:', 'All medicines for:')}</span>
                            {[3, 5, 7].map((d) => (
                                <button key={d} type="button" aria-pressed={daysAll === d} onClick={() => setDaysAll(d)} className={cx('inline-flex min-h-9 items-center rounded-full px-3 text-xs ring-1', daysAll === d ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                                    {bnNum(d, lang)} {L('দিন', 'days')}
                                </button>
                            ))}
                            <label className={cx('flex h-9 items-center gap-1 rounded-full pl-1 pr-3 text-xs ring-1', daysAll && ![3, 5, 7].includes(daysAll) ? 'bg-ink text-white ring-ink' : 'bg-white ring-line focus-within:ring-brand-500')}>
                                <input inputMode="numeric" value={daysAll && ![3, 5, 7].includes(daysAll) ? daysAll : ''} onChange={(e) => { const v = parseInt(e.target.value.replace(/\D/g, '').slice(0, 3), 10); setDaysAll(v > 0 ? v : null); }} placeholder="—" aria-label={L('কত দিনের, লিখুন', 'Days')} className="h-7 w-9 bg-transparent text-center text-xs outline-none placeholder:text-current" />
                                {L('দিন', 'days')}
                            </label>
                            <button type="button" aria-pressed={!daysAll} onClick={() => setDaysAll(null)} className={cx('inline-flex min-h-9 items-center rounded-full px-3 text-xs ring-1', !daysAll ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                                {L('পুরো কোর্স', 'Full course')}
                            </button>
                        </div>
                        {DEMO_READ.map((l) => (
                            <ReviewLine
                                key={l.id}
                                l={eff(l)}
                                s={lines[l.id] || {}}
                                set={(p) => setLines((x) => ({ ...x, [l.id]: { ...x[l.id], ...p } }))}
                                focus={focus === l.id}
                                onFocus={() => setFocus(l.id)}
                                inCartBase={inCartBase}
                                onOos={onOos}
                                lang={lang}
                            />
                        ))}
                    </div>
                </>
            )}
        </ReviewModal>
    );
}
