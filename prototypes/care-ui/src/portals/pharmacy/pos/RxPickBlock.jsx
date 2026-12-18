// Prescription pick list — nothing goes to the cart until the counter has looked at it.
// Full Rx on top (doctor, date, problem, advice), then every medicine: tick (take now or not), how many days
// (৩ / ৭ / পুরো বাকি / নিজে লিখুন — quantity from the dose), what was already taken (grey), stock, and the
// short-stock choice. Live total "৳X (পুরো ৳Y)". Unticked or partly taken medicine stays open on the Rx.
// The patient can pre-pick in the app (rx.patientPick) — it arrives already ticked / set.

import { useMemo, useState } from 'react';
import { FileText, AlertTriangle, Replace, MapPin, PackagePlus, ChevronDown, ChevronUp, Smartphone } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Input } from '../../../ui/kit';
import { fmtQty, fmtDate, taka, digits, cx, unitName } from '../../../lib/format';
import { rxRemaining } from '../../../lib/rxDispense';
import { findSubstitutes } from '../P1_counter';
import { isLongLine } from '../../../lib/medCourse';

/**
 * The counter's own way of reading a dose (owner 2026-11-23: pharmacies read "১+১+১"): pattern · when · days · total.
 * From rx item { pattern, perDay, doseQty, timing, days, everyDays }. Patient-facing screens keep the words
 * ("সকালে ১, দুপুরে ১…", doseLineBn); the counter tells the patient the same thing out loud.
 */
export function phDoseLine(it = {}, total, L = (bn) => bn) {
    const bn = (v) => digits(String(v));
    let pat = /^[\d½.]+(\+[\d½.]+)+$/.test(it.pattern || '') ? it.pattern : null;
    if (!pat && it.perDay !== 'SOS') {
        const n = Number(it.perDay) || 1;
        pat = n === 1 ? (/রাত/.test(it.timing || '') ? '0+0+1' : '1+0+0') : n === 2 ? '1+0+1' : n === 3 ? '1+1+1' : '1+1+1+1';
    }
    const each = Number(it.doseQty) > 1 ? L(` (${bn(it.doseQty)}টা করে)`, ` (${it.doseQty} each)`) : '';
    const every = Number(it.everyDays) > 1 ? L(`${bn(it.everyDays)} দিনে ১ দিন · `, `1 day in ${it.everyDays} · `) : '';
    const head = it.perDay === 'SOS' ? L('দরকার হলে', 'When needed') : L(`${bn(pat)}${each}`, `${pat}${each}`);
    const when = it.timing && it.timing.trim() ? ` · ${it.timing}` : '';
    return `${every}${head}${when}${it.days ? L(` · ${bn(it.days)} দিন`, ` · ${it.days} days`) : ''}${total ? L(` · মোট ${total}`, ` · total ${total}`) : ''}`;
}

export const Chip = ({ on, onClick, children, disabled }) => (
    <button type="button" disabled={disabled} onClick={onClick} className={cx('inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs ring-1 disabled:opacity-40', on ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
        {children}
    </button>
);

/**
 * Has what was bought run out by now? From the first sale on this Rx (any shop on the app) + how many days it covers.
 * → { runOut, daysLeft, long } or null (nothing sold on the app). Long / repeat lines (BP, sugar…) need a refill once
 * they run out; a short course (fever, antibiotic) is simply finished. Same rule as lib/medCourse.js isLongLine.
 */
const DAY = 864e5;
export function courseOf(rx, it) {
    const perDay = (it.totalBase || 0) / Math.max(1, it.days || 1);
    const firstBuy = (rx.dispenseLog || []).filter((d) => (d.lines || []).some((l) => l.medicineId === it.medicineId)).map((d) => new Date(d.at).getTime()).sort((a, b) => a - b)[0];
    if (!firstBuy || perDay <= 0 || !it.doneBase) return null;
    const runOut = new Date(firstBuy + (it.doneBase / perDay) * DAY);
    return { runOut, daysLeft: Math.ceil((runOut - Date.now()) / DAY), long: isLongLine(rx, it) };
}

const initPick = (rx, it) => {
    const p = rx.patientPick?.[it.medicineId];
    if (it.leftBase <= 0) {
        // a long treatment that has run out (or runs out in ≤ 2 days) → ticked for the next course; else left off
        const c = courseOf(rx, it);
        return c && c.long && c.daysLeft <= 2 ? { on: true, mode: 'all', refill: true } : { on: false, mode: 'all' };
    }
    if (p?.skip) return { on: false, mode: 'all', fromApp: true };
    if (p?.days) return { on: true, mode: `d${p.days}`, fromApp: true };
    return { on: true, mode: 'all', fromApp: !!p };
};

export default function RxPickBlock({ rx, onSend, onOos }) {
    const { medicines, stockOf, doctors, adm_globalMedicines = [], adm_customMeds = [], L } = useStore();
    // Rx items carry master ids (or a doctor's own medicine): names come from there; selling uses this shop's linked row.
    const rows = useMemo(() => {
        const known = [...medicines, ...adm_globalMedicines, ...adm_customMeds];
        const masterIdOf = (id) => adm_customMeds.find((c) => c.id === id)?.globalId ?? id;
        return rxRemaining(rx, known).map((it) => {
            const own = medicines.find((m) => m.id === it.medicineId) || medicines.find((m) => m.globalId != null && String(m.globalId) === String(masterIdOf(it.medicineId)));
            return { ...it, own, notInShop: !own };
        });
    }, [rx, medicines, adm_globalMedicines, adm_customMeds]);
    const [pick, setPick] = useState(() => Object.fromEntries(rows.map((it) => [it.medicineId, initPick(rx, it)])));
    const [more, setMore] = useState(false);
    const [subOk, setSubOk] = useState({});
    const [againOk, setAgainOk] = useState({}); // pharmacist confirmed a repeat of an Rx-only medicine
    const doc = doctors.find((d) => d.id === rx.doctorId);
    const set = (id, patch) => setPick((p) => ({ ...p, [id]: { ...p[id], ...patch } }));
    const appPicked = Object.values(pick).some((p) => p.fromApp);

    // Everything the screen and the cart need, per medicine.
    const calc = rows.map((it) => {
        const p = pick[it.medicineId] || {};
        const days = Math.max(1, it.days || 1);
        const perDay = it.totalBase / days;
        // Already fully taken → the patient may buy it again (a repeat course); cap = one full course, not "left".
        const again = it.leftBase <= 0;
        const cap = again ? it.totalBase : it.leftBase;
        // how many days → how many (from the dose); the box is DAYS, not pieces (owner 2026-11-23)
        const dayCount = p.mode === 'custom' ? parseInt(p.custom, 10) || 0 : p.mode?.startsWith('d') ? Number(p.mode.slice(1)) : 0;
        const asked = Math.ceil(perDay * dayCount);
        const exact = !p.on ? 0 : p.mode === 'all' ? cap : Math.min(cap, asked);
        // more days asked than this medicine has left (e.g. "সব ১৫ দিন", but this one is a 7-day course) → all of it,
        // and the line says so — never more than the prescription
        const capped = p.on && dayCount > 0 && asked > cap;
        const daysLeft = perDay > 0 ? Math.floor(cap / perDay) : 0;
        // loose pieces by default (most counters cut strips); one chip "পুরো পাতায়" rounds UP to whole strips when the
        // amount is not already whole — no unit dropdown (owner 2026-11-23: it confused more than it helped)
        const packs = it.med?.pack || [];
        const loose = packs[packs.length - 1]?.unit;
        const strip = [...packs].reverse().find((x) => x.base > 1 && x.base <= Math.max(cap, 1)); // smallest pack above a piece
        const wholeOk = !!strip && exact > 0 && exact % strip.base !== 0;
        const unit = p.whole && wholeOk ? strip.unit : loose;
        const ub = p.whole && wholeOk ? strip.base : 1;
        const nUnits = exact > 0 ? Math.ceil(exact / ub) : 0;
        const want = nUnits * ub;
        const avail = it.own ? stockOf(it.own.id) : 0;
        const subs = findSubstitutes(it.med, medicines, stockOf).filter((m) => m.id !== it.own?.id); // same generic in THIS shop's stock
        const choice = p.choice || (avail > 0 ? 'give' : 'request');
        const short = want > avail;
        let give = 0;
        let giveMed = it.own || it.med;
        if (want > 0) {
            if (!short || choice === 'give') give = Math.min(want, avail);
            else if (choice.startsWith('sub:')) {
                giveMed = medicines.find((m) => m.id === Number(choice.slice(4)));
                give = Math.min(want, stockOf(giveMed.id));
            }
        }
        return { it, p, again, cap, days, perDay, want, exact, unit, ub, nUnits, dayCount, capped, daysLeft, strip, wholeOk, avail, subs, choice, short, give, giveMed, amount: give * (giveMed?.mrp || 0), full: it.leftBase * (it.med?.mrp || 0) };
    });
    const total = calc.reduce((a, c) => a + c.amount, 0);
    const fullTotal = calc.reduce((a, c) => a + c.full, 0);
    const chosen = calc.filter((c) => c.want > 0);
    const needAgainOk = (c) => c.again && c.want > 0 && c.it.med?.rx && !againOk[c.it.medicineId];
    const blocked = calc.some((c) => (c.want > 0 && c.short && c.choice.startsWith('sub:') && !subOk[c.it.medicineId]) || needAgainOk(c));

    const all = (patch) => setPick((p) => Object.fromEntries(rows.map((it) => [it.medicineId, it.leftBase > 0 ? { ...p[it.medicineId], ...patch } : p[it.medicineId]])));

    const send = () => {
        const lines = [];
        const requests = [];
        for (const c of calc) {
            if (c.want <= 0) continue;
            const base = c.giveMed.pack[c.giveMed.pack.length - 1].unit;
            // whole packs when the counter chose a pack unit and all of it is given; else loose pieces
            const packed = c.giveMed.id === c.it.medicineId && c.ub > 1 && c.give === c.want;
            if (c.give > 0) lines.push({ medicineId: c.giveMed.id, unit: packed ? c.unit : base, qty: packed ? c.nUnits : c.give, ...(c.giveMed.id !== c.it.medicineId ? { subFor: c.it.medicineId } : {}) });
            if (c.short && (c.choice === 'give' || c.choice === 'request') && c.want - c.give > 0) requests.push({ it: c.it, base: c.want - c.give });
        }
        onSend(rx, lines, requests);
    };

    return (
        <div className="rounded-2xl border border-violet-200">
            {/* the prescription itself */}
            <div className="space-y-1 border-b border-violet-100 bg-violet-50/40 p-3">
                <div className="flex items-start gap-2">
                    <FileText className="mt-0.5 h-5 w-5 shrink-0 text-violet-700" />
                    <div className="min-w-0 flex-1">
                        <div className="font-semibold">{L('প্রেসক্রিপশন', 'Prescription')} {rx.code}</div>
                        <div className="text-xs text-muted">
                            {doc?.name || L('ডাক্তার', 'Doctor')}
                            {doc?.bmdc ? ` (BMDC ${doc.bmdc})` : ''} · {fmtDate(rx.issuedAt)}
                        </div>
                    </div>
                    <button type="button" onClick={() => setMore(!more)} className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-violet-800 hover:bg-violet-100" aria-expanded={more}>
                        {L('বিস্তারিত', 'Details')} {more ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                </div>
                {(rx.complaint || rx.diagnosis) && <div className="text-xs text-slate-700">{L('সমস্যা', 'Problem')}: {[rx.complaint, rx.diagnosis].filter(Boolean).join(' · ')}</div>}
                {more && (
                    <div className="space-y-1 pt-1 text-xs text-slate-700">
                        {rx.advice && <div>{L('পরামর্শ', 'Advice')}: {rx.advice}</div>}
                        {rx.tests?.length > 0 && <div>{L('পরীক্ষা', 'Tests')}: {rx.tests.join(', ')}</div>}
                        {rx.followUpDays && <div>{L(digits(`আবার দেখাবেন ${rx.followUpDays} দিন পরে`), `Follow-up after ${rx.followUpDays} days`)}</div>}
                        {(rx.dispenseLog || []).map((d, i) => (
                            <div key={i} className="text-muted">
                                {fmtDate(d.at)} — {d.by}: {d.lines.map((l) => `${medicines.find((m) => m.id === (l.subId || l.medicineId))?.brand} ${L(`${digits(l.base)}টা`, `${l.base}`)}${l.subId ? L(' (বিকল্প)', ' (alternative)') : ''}`).join(', ')}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* সব ওষুধ একবারে — "সব ওষুধ ৩ দিনের দেন": one tap sets every open medicine; each line below can still be
                changed alone (owner 2026-11-23). Sticky, so it stays in reach on a long prescription. */}
            {(() => {
                const open = rows.filter((it) => it.leftBase > 0);
                const modes = new Set(open.map((it) => (pick[it.medicineId]?.on ? `${pick[it.medicineId].mode}:${pick[it.medicineId].mode === 'custom' ? pick[it.medicineId].custom : ''}` : 'off')));
                const same = modes.size === 1 ? [...modes][0] : null; // highlight only when every line agrees
                const allCustom = same?.startsWith('custom:') ? same.slice(7) : '';
                return (
                    <div className="sticky top-0 z-10 border-b border-violet-100 bg-white/95 px-3 py-2.5 backdrop-blur">
                        <div className="mb-1.5 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">{L('সব ওষুধ একবারে', 'All medicines at once')}</span>
                            {appPicked && (
                                <Badge tone="violet">
                                    <Smartphone className="h-3 w-3" /> {L('রোগী অ্যাপে বেছে রেখেছেন', 'Patient picked in the app')}
                                </Badge>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[3, 5, 7].map((d) => (
                                <Chip key={d} on={same === `d${d}:`} onClick={() => all({ on: true, mode: `d${d}` })}>
                                    {L(`${digits(d)} দিন`, `${d} days`)}
                                </Chip>
                            ))}
                            <label className={cx('flex h-9 items-center gap-1 rounded-full pl-1 pr-3 text-xs ring-1', allCustom ? 'bg-ink text-white ring-ink' : 'bg-white ring-line focus-within:ring-brand-500')}>
                                <input inputMode="numeric" value={allCustom} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 3); all(v ? { on: true, mode: 'custom', custom: v } : { on: true, mode: 'all' }); }} placeholder="—" aria-label={L('সব ওষুধ কত দিনের', 'Days for all medicines')} className="h-7 w-9 bg-transparent text-center text-xs outline-none placeholder:text-current" />
                                {L('দিন', 'days')}
                            </label>
                            <Chip on={same === 'all:'} onClick={() => all({ on: true, mode: 'all' })}>{L('পুরো বাকি', 'All remaining')}</Chip>
                            <Chip on={same === 'off'} onClick={() => all({ on: false })}>{L('কিছুই না', 'None')}</Chip>
                        </div>
                    </div>
                );
            })()}

            <ul className="space-y-2 p-3">
                {calc.map((c) => {
                    const { it, p } = c;
                    const done = it.leftBase <= 0;
                    const unitB = it.med?.pack?.[it.med.pack.length - 1]?.unit;
                    return (
                        <li key={it.medicineId} className={cx('rounded-xl p-3 text-sm ring-1', done && !p.on ? 'bg-slate-50 ring-line [&_.dim]:opacity-60' : !p.on ? 'ring-line' : c.short ? 'bg-amber-50/40 ring-amber-200' : done ? 'bg-violet-50/40 ring-violet-200' : 'ring-emerald-200')}>
                            <div className="flex items-start gap-2.5">
                                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={!!p.on} onChange={(e) => set(it.medicineId, { on: e.target.checked })} aria-label={done ? L(`${it.med?.brand} আবার নেবেন`, `Take ${it.med?.brand} again`) : L(`${it.med?.brand} নেবেন`, `Take ${it.med?.brand}`)} />
                                <div className="dim min-w-0 flex-1">
                                    <div className="flex items-baseline justify-between gap-2">
                                        <span className="font-semibold">{it.med?.brand || L('নাম পাওয়া যায়নি', 'Name not found')}</span>
                                        {it.notInShop && <span className="ml-1 rounded-full bg-amber-50 px-1.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">{it.med?.custom ? L('লিস্টের বাইরের ওষুধ', 'Not in the master list') : L('আপনার লিস্টে নেই', 'Not in your list')}</span>}
                                        {p.on && <span className="tabular-nums font-medium">{taka(c.amount)}</span>}
                                    </div>
                                    {/* the counter's way: ১+১+১ · খাবারের পরে · ৫ দিন · মোট ১৫টা ট্যাবলেট */}
                                    <div className="text-sm font-medium text-slate-700">{phDoseLine(it, fmtQty(it.totalBase, unitB), L)}</div>
                                    {/* short facts only (owner 2026-11-23): the total is already on the dose line; a taken medicine
                                        is just a small "নেওয়া হয়েছে" — tick it to sell again, no sentence */}
                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs">
                                        {done ? (
                                            (() => {
                                                // bought before — but is it still lasting? (time passes: a 30-day BP medicine bought 40 days ago is over)
                                                const cs = courseOf(rx, it);
                                                if (!cs) return <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">{L('নেওয়া হয়েছে', 'Taken')}</span>;
                                                if (cs.daysLeft > 0) return <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">{L(`নেওয়া হয়েছে · আরও ${digits(cs.daysLeft)} দিন চলবে`, `Taken · lasts ${cs.daysLeft} more days`)}</span>;
                                                if (cs.long) return <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800">{L('শেষ হয়েছে', 'Ran out')} {fmtDate(cs.runOut)} — {L('আবার লাগবে', 'needed again')}</span>;
                                                return <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">{L('কোর্স শেষ', 'Course done')}</span>;
                                            })()
                                        ) : (
                                            it.doneBase > 0 && <span>{L('বাকি', 'Left')} {fmtQty(it.leftBase, unitB)}</span>
                                        )}
                                        {(!done || p.on) && <span className={c.avail >= c.want ? 'text-emerald-700' : 'text-amber-700'}>{L('স্টকে', 'Stock')} {c.avail > 0 ? fmtQty(c.avail, it.med.pack) : L('নেই', 'none')}</span>}
                                    </div>

                                    {p.on && (
                                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                            <span className="text-xs text-muted">{L('কত দিনের:', 'For how many days:')}</span>
                                            {[3, 5, 7].filter((d) => d < c.days && Math.ceil(c.perDay * d) < c.cap).map((d) => (
                                                <Chip key={d} on={p.mode === `d${d}`} onClick={() => set(it.medicineId, { mode: `d${d}` })}>
                                                    {L(`${digits(d)} দিন`, `${d} days`)}
                                                </Chip>
                                            ))}
                                            <Chip on={p.mode === 'all'} onClick={() => set(it.medicineId, { mode: 'all' })}>
                                                {done ? L('আবার পুরো কোর্স', 'Full course again') : L('পুরো বাকি', 'All remaining')}
                                            </Chip>
                                            {/* any number of days — the amount is worked out from the dose */}
                                            <label className="flex h-9 items-center gap-1 rounded-full bg-white pl-1 pr-3 text-xs ring-1 ring-line focus-within:ring-brand-500">
                                                <input inputMode="numeric" value={p.mode === 'custom' ? p.custom || '' : ''} onChange={(e) => set(it.medicineId, { mode: 'custom', custom: e.target.value.replace(/\D/g, '').slice(0, 3) })} placeholder="—" aria-label={L('কত দিনের, লিখুন', 'Type number of days')} className="h-7 w-10 bg-transparent text-center text-xs outline-none" />
                                                {L('দিন', 'days')}
                                            </label>
                                        </div>
                                    )}
                                    {/* the answer in one line: how many, how it cuts, and why if it is less than the days asked */}
                                    {p.on && c.want > 0 && (
                                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                                            <b className="tabular-nums text-brand-800">= {fmtQty(c.nUnits, c.unit)}</b>
                                            {c.ub === 1 && c.strip && c.want >= c.strip.base && <span className="text-muted">({fmtQty(c.want, it.med.pack)})</span>}
                                            {c.ub > 1 && <span className="text-muted">({L(`${digits(c.want)}টা — দরকার ${digits(c.exact)}টা`, `${c.want} — needed ${c.exact}`)})</span>}
                                            {c.wholeOk && (
                                                <Chip on={!!p.whole} onClick={() => set(it.medicineId, { whole: !p.whole })}>
                                                    {L('পুরো পাতায়', 'Whole strips')}
                                                </Chip>
                                            )}
                                            {c.capped && <span className="w-full text-amber-800">{L(`এই ওষুধ বাকি মাত্র ${digits(c.daysLeft)} দিনের — পুরোটা দেওয়া হলো (প্রেসক্রিপশনের বেশি নয়)`, `Only ${c.daysLeft} days left of this medicine — all of it given (not more than the prescription)`)}</span>}
                                        </div>
                                    )}

                                    {p.on && done && it.med?.rx && (
                                        <label className="mt-2 flex min-h-11 items-center gap-2 rounded-lg bg-white px-2 text-xs ring-1 ring-violet-200">
                                            <input type="checkbox" className="h-5 w-5" checked={!!againOk[it.medicineId]} onChange={(e) => setAgainOk({ ...againOk, [it.medicineId]: e.target.checked })} />
                                            {L('আবার দিচ্ছেন — ফার্মাসিস্ট দেখেছেন, ডাক্তারের পরামর্শ অনুযায়ী চলছে', 'Giving again — pharmacist checked, it follows the doctor advice')}
                                            {it.med?.category === 'Antibiotic' && <span className="text-rose-700"> · {L('অ্যান্টিবায়োটিক: নতুন প্রেসক্রিপশন ছাড়া আবার দেওয়া ঠিক নয়', 'Antibiotic: do not give again without a new prescription')}</span>}
                                        </label>
                                    )}

                                    {p.on && c.short && (
                                        <div className="mt-2 space-y-1.5 rounded-lg bg-white p-2 ring-1 ring-amber-200">
                                            <div className="flex items-center gap-1 text-xs text-amber-800">
                                                <AlertTriangle className="h-3.5 w-3.5" /> {c.avail > 0 ? L(`স্টকে ${fmtQty(c.avail, it.med.pack)} — বাকিটা কী করবেন?`, `In stock ${fmtQty(c.avail, it.med.pack)} — what about the rest?`) : L('স্টকে নেই — কী করবেন?', 'Out of stock — what to do?')}
                                            </div>
                                            <div className="flex flex-wrap gap-1.5">
                                                {c.avail > 0 && <Chip on={c.choice === 'give'} onClick={() => set(it.medicineId, { choice: 'give' })}>{L('যা আছে দিন, বাকিটা আনিয়ে দেব', 'Give what we have, bring the rest')}</Chip>}
                                                {c.subs.slice(0, 2).map((s) => (
                                                    <Chip key={s.id} on={c.choice === `sub:${s.id}`} onClick={() => set(it.medicineId, { choice: `sub:${s.id}` })}>
                                                        <Replace className="h-3.5 w-3.5" /> {L('বিকল্প', 'Alternative')}: {s.brand}
                                                    </Chip>
                                                ))}
                                                {c.avail <= 0 && (
                                                    <Chip on={c.choice === 'request'} onClick={() => set(it.medicineId, { choice: 'request' })}>
                                                        <PackagePlus className="h-3.5 w-3.5" /> {L('আনিয়ে দেব', 'Will bring it')}
                                                    </Chip>
                                                )}
                                                <Chip on={false} onClick={() => onOos(it.med, unitB, c.want)}>
                                                    <MapPin className="h-3.5 w-3.5" /> {L('কাছে খুঁজুন', 'Find nearby')}
                                                </Chip>
                                            </div>
                                            {c.choice.startsWith('sub:') && (
                                                <label className="flex min-h-11 items-center gap-2 text-xs">
                                                    <input type="checkbox" className="h-5 w-5" checked={!!subOk[it.medicineId]} onChange={(e) => setSubOk({ ...subOk, [it.medicineId]: e.target.checked })} />
                                                    {L('ফার্মাসিস্ট দেখেছেন — একই জেনেরিক ও শক্তি, রোগী রাজি (প্রেসক্রিপশনে লেখা থাকবে)', 'Pharmacist checked — same generic & strength, patient agrees (noted on the prescription)')}
                                                    {(it.med?.rx || it.med?.category === 'Antibiotic') && <span className="text-amber-800"> · {L('ডাক্তারকে জানানো ভালো', 'better to tell the doctor')}</span>}
                                                </label>
                                            )}
                                            {(c.choice === 'request' || (c.choice === 'give' && c.avail > 0)) && <div className="text-xs text-violet-700">{L('বাকিটা চাওয়া ওষুধে উঠবে — মাল এলে রোগী SMS পাবেন।', 'The rest goes to requests — patient gets an SMS when it arrives.')}</div>}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ul>

            <div className="sticky bottom-0 space-y-2 border-t border-violet-100 bg-white p-3">
                <div className="flex items-baseline justify-between text-sm">
                    <span className="text-muted">{L(digits(`${chosen.length}টা ওষুধ বাছা`), `${chosen.length} medicines chosen`)}</span>
                    <span>
                        <b className="text-lg tabular-nums">{taka(total)}</b>
                        {Math.round(total) !== Math.round(fullTotal) && <span className="text-xs text-muted"> ({L('পুরো বাকি', 'all remaining')} {taka(fullTotal)})</span>}
                    </span>
                </div>
                <Button className="w-full" size="lg" disabled={!chosen.length || blocked} onClick={send}>
                    {blocked ? (calc.some(needAgainOk) ? L('আবার দেওয়া ওষুধে ফার্মাসিস্টের টিক দিন', 'Pharmacist tick needed for repeat medicines') : L('বিকল্পের পাশে টিক দিন', 'Tick beside the alternative')) : !chosen.length ? L('কোনো ওষুধ বাছা নেই', 'No medicine chosen') : L('বাছা ওষুধ কার্টে দিন', 'Add chosen to cart')}
                </Button>
                {chosen.length < calc.filter((c) => c.it.leftBase > 0).length && <p className="text-center text-[11px] text-muted">{L('যা নিচ্ছেন না, প্রেসক্রিপশনে খোলা থাকবে — পরে যেকোনো ফার্মেসি থেকে নেওয়া যাবে।', 'What is not taken stays open on the prescription — can be bought later at any pharmacy.')}</p>}
            </div>
        </div>
    );
}

/** Pickup order / patient list → tick + quantity before the cart. */
export function PickLines({ lines, onSend, buttonText }) {
    const { medicines, stockOf, L } = useStore();
    const [rows, setRows] = useState(() => lines.map((l) => ({ ...l, on: true })));
    const chosen = rows.filter((r) => r.on && r.qty > 0);
    const price = (r) => {
        const m = medicines.find((x) => x.id === r.medicineId);
        return (m?.pack.find((p) => p.unit === r.unit)?.base || 1) * (m?.mrp || 0) * r.qty;
    };
    return (
        <div className="space-y-2">
            <ul className="space-y-1.5">
                {rows.map((r, i) => {
                    const m = medicines.find((x) => x.id === r.medicineId);
                    const base = (m?.pack.find((p) => p.unit === r.unit)?.base || 1) * r.qty;
                    const ok = stockOf(r.medicineId) >= base;
                    return (
                        <li key={i} className={cx('flex items-center gap-2 rounded-xl p-2 text-sm ring-1', !r.on ? 'opacity-60 ring-line' : ok ? 'ring-emerald-200' : 'bg-amber-50/40 ring-amber-200')}>
                            <input type="checkbox" className="h-5 w-5" checked={r.on} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} aria-label={L(`${m?.brand} নেবেন`, `Take ${m?.brand}`)} />
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">
                                    {m?.brand} {m?.rx && <Badge tone="amber">{L('প্রেসক্রিপশন লাগবে', 'Prescription needed')}</Badge>}
                                </div>
                                <div className={cx('text-xs', ok ? 'text-muted' : 'text-amber-700')}>{ok ? taka(price(r)) : L('স্টকে কম — কার্টে গেলে বাকিটা দেখাবে', 'Low stock — the cart will show the rest')}</div>
                            </div>
                            <div className="flex items-center gap-1">
                                <button type="button" aria-label={L('কমান', 'Less')} onClick={() => setRows(rows.map((x, j) => (j === i ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))} className="grid h-9 w-9 place-items-center rounded-lg ring-1 ring-line">
                                    −
                                </button>
                                <span className="w-16 text-center text-xs tabular-nums">{fmtQty(r.qty, r.unit)}</span>
                                <button type="button" aria-label={L('বাড়ান', 'More')} onClick={() => setRows(rows.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x)))} className="grid h-9 w-9 place-items-center rounded-lg ring-1 ring-line">
                                    +
                                </button>
                            </div>
                        </li>
                    );
                })}
            </ul>
            <Button className="w-full" variant="soft" disabled={!chosen.length} onClick={() => onSend(chosen.map(({ on, ...l }) => l))}>
                {buttonText || L('বাছা ওষুধ কার্টে দিন', 'Add chosen to cart')} · {taka(chosen.reduce((a, r) => a + price(r), 0))}
            </Button>
        </div>
    );
}

