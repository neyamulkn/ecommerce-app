// Schedule & Fees — chambers (each with its own days and "বুকিং কীভাবে": সময় ধরে / সিরিয়াল), how far ahead patients
// can book, leave, Available Now, fees, cancel/change rule, assistant. Bookable days/slots come from lib/booking.js.
// Three tabs (ux-audit 2026-11-19 — was one 7-screen page): সময় (online, week, chambers, leave) · ফি · নিয়ম (how far
// ahead, cancel/change, assistant). `?tab=time|fee|rules`.

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Building2, CalendarOff, UserCog, Clock, CalendarClock, ListOrdered, Stethoscope } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, ChipTabs, CheckRow, Field, FormDrawer, FormPopover, Input, PageHeader, Segmented, SectionTitle, confirmAsk } from '../../ui/kit';
import { cx, daysFromNow, digits, fmtDate, fmtTime, lx } from '../../lib/format';
import { useDoc, dayKeys, dayBn, weekdayKey } from './lib';
import { chamberPlan, dayPlan, isOnline, bookingLimits, takesOnline, chamberFee } from '../../lib/booking';
import { Toggle } from './common';
import AddressFields from '../../ui/AddressFields';
import { useStore } from '../../mock/store';
import { planListOf } from '../../lib/planList';
import { bnD, changePolicyOf, feesOf } from '../../mock/slices/fees';

/**
 * বাতিল ও সময় বদলের নিয়ম — the doctor's own rule for bookings made by patients / pharmacies, inside Admin's limits
 * (Admin → ফি ও প্ল্যান). Choices are chips, not numbers to type; what the patient will read is shown live.
 */
function ChangePolicyCard({ me, save }) {
    const st = useStore();
    const L = st.L;
    const lim = feesOf(st).change;
    const cur = changePolicyOf(st, me.id);
    const [p, setP] = useState({
        freeHours: cur.freeHours,
        lateCutPct: cur.lateCutPct,
        allowMove: cur.allowMove,
        noShowPct: cur.noShowPct,
    });
    const hourOpts = [0, 1, 2, 4, 6, 12, 24].filter((h) => h <= Number(lim.maxFreeHours));
    const cutOpts = [0, 25, 50, 75, 100].filter((x) => x <= Number(lim.maxLateCutPct));
    const noShowOpts = [0, 25, 50, 100].filter((x) => x <= Number(lim.maxNoShowPct ?? 100));
    const dirty = p.freeHours !== cur.freeHours || p.lateCutPct !== cur.lateCutPct || p.allowMove !== cur.allowMove || p.noShowPct !== cur.noShowPct;
    const hrs = (h) => (h ? `${bnD(h)} ঘণ্টা` : 'শুরুর আগ');
    return (
        <Card className="p-4" data-tour="doc-change-policy">
            <SectionTitle>{L('বাতিল ও সময় বদলের নিয়ম', 'Cancel & reschedule rule')}</SectionTitle>
            <div className="space-y-4">
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('ফ্রি বাতিল / সময় বদল — শুরুর কত আগে পর্যন্ত?', 'Free cancel / reschedule — until how long before the start?')}</div>
                    <div className="flex flex-wrap gap-2">
                        {hourOpts.map((h) => (
                            <button
                                key={h}
                                type="button"
                                aria-pressed={p.freeHours === h}
                                onClick={() => setP({ ...p, freeHours: h })}
                                className={cx('min-h-11 rounded-xl px-3.5 text-sm font-medium ring-1', p.freeHours === h ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}
                            >
                                {h ? L(`${bnD(h)} ঘণ্টা আগে`, `${digits(h)} h before`) : L('শুরুর আগ পর্যন্ত', 'Until the start')}
                            </button>
                        ))}
                    </div>
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('এর পরে বাতিল করলে কত কাটবেন? (আপনি রাখবেন)', 'How much to keep if cancelled after that? (you keep it)')}</div>
                    <div className="flex flex-wrap gap-2">
                        {cutOpts.map((x) => (
                            <button
                                key={x}
                                type="button"
                                aria-pressed={p.lateCutPct === x}
                                onClick={() => setP({ ...p, lateCutPct: x })}
                                className={cx('min-h-11 rounded-xl px-3.5 text-sm font-medium ring-1', p.lateCutPct === x ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}
                            >
                                {x ? `${bnD(x)}%` : L('কিছু না', 'Nothing')}
                            </button>
                        ))}
                    </div>
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('অনলাইনে টাকা দিয়ে রোগী না এলে কত রাখবেন?', 'How much to keep if a patient paid online but did not come?')}</div>
                    <div className="flex flex-wrap gap-2">
                        {noShowOpts.map((x) => (
                            <button
                                key={x}
                                type="button"
                                aria-pressed={p.noShowPct === x}
                                onClick={() => setP({ ...p, noShowPct: x })}
                                className={cx('min-h-11 rounded-xl px-3.5 text-sm font-medium ring-1', p.noShowPct === x ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}
                            >
                                {x === 0 ? L('কিছু না — পুরো ফেরত', 'Nothing — full refund') : x === 100 ? L('পুরোটা', 'All of it') : `${bnD(x)}%`}
                            </button>
                        ))}
                    </div>
                </div>
                <Toggle
                    checked={!!p.allowMove}
                    onChange={(v) => setP({ ...p, allowMove: v })}
                    label={L('সময় বদল নেব', 'Allow reschedule')}
                    hint={L(`শুরুর আগে, একটা বুকিং সর্বোচ্চ ${bnD(lim.maxMoves)} বার — কোনো টাকা কাটা হয় না`, `Before the start, up to ${digits(lim.maxMoves)} times per booking — nothing is deducted`)}
                />
                <div className="rounded-xl bg-slate-50 p-3 text-sm">
                    <div className="text-xs font-semibold text-muted">{L('রোগী আর ফার্মেসি যা দেখবেন', 'What patients and pharmacies will see')}</div>
                    <p className="mt-1">
                        “{p.freeHours ? `শুরুর ${hrs(p.freeHours)} আগে পর্যন্ত` : 'শুরুর আগ পর্যন্ত'} বাতিল ফ্রি — পুরো টাকা ফেরত।
                        {p.freeHours ? (p.lateCutPct ? ` এর পরে বাতিল করলে ${bnD(p.lateCutPct)}% কাটা।` : ' এর পরেও কিছু কাটা হয় না।') : ''}
                        {p.allowMove ? ' সময় বদল ফ্রি।' : ' সময় বদল হয় না।'}
                        {p.noShowPct ? ` না এলে ${bnD(p.noShowPct)}% কাটা${p.noShowPct < 100 ? `, বাকি ফেরত` : ''}।` : ' না এলেও পুরো টাকা ফেরত।'}”
                    </p>
                </div>
                <p className="text-xs text-muted">
                    {L(`প্ল্যাটফর্মের সীমা: সর্বোচ্চ ${bnD(lim.maxFreeHours)} ঘণ্টা আগে, সর্বোচ্চ ${bnD(lim.maxLateCutPct)}% কাটা। আপনি না এলে বা কেউ যোগ না দিলে পুরো টাকা নিজে থেকে ফেরত — এই নিয়ম বদলায় না। নতুন নিয়ম নতুন বুকিং থেকে।`, `Platform limits: up to ${digits(lim.maxFreeHours)} h before, up to ${digits(lim.maxLateCutPct)}% deducted. If you do not come or no one joins, the full amount is refunded automatically — this never changes. A new rule applies from new bookings.`)}
                </p>
                <div className="flex justify-end gap-2">
                    {cur.own && (
                        <Button variant="ghost" onClick={() => save(undefined, L('প্ল্যাটফর্মের সাধারণ নিয়মে ফিরে গেছে', 'Back to the platform\'s default rule'))}>
                            {L('সাধারণ নিয়মে ফিরুন', 'Use default rule')}
                        </Button>
                    )}
                    <Button disabled={!dirty} onClick={() => save(p, L('বাতিল ও সময় বদলের নিয়ম সেভ হয়েছে — নতুন বুকিং থেকে কার্যকর', 'Cancel & reschedule rule saved — applies from new bookings'))}>
                        {L('সেভ করুন', 'Save')}
                    </Button>
                </div>
            </div>
        </Card>
    );
}

const EMPTY_CH = { name: '', address: '', locationId: '', line: '', pharmacyId: '', days: '', time: '' };

const mins = (hm) => {
    const [h, m] = String(hm).split(':').map(Number);
    return h * 60 + (m || 0);
};
/** Times in `weekly` (for chamber `chId`) that overlap any OTHER place of this doctor (online included). */
export function clashesOf(me, chId, weekly) {
    const out = [];
    for (const k of dayKeys)
        for (const r of weekly[k] || [])
            for (const x of me.chambers || []) {
                if (x.id === chId) continue;
                for (const r2 of chamberPlan(me, x).weekly?.[k] || []) {
                    const [a1, a2] = r.split('-').map(mins);
                    const [b1, b2] = r2.split('-').map(mins);
                    if (a1 < b2 && b1 < a2)
                        out.push(
                            `${dayBn[k]}: ${fmtTime(r.split('-')[0])}–${fmtTime(r.split('-')[1])} — ${isOnline(x) ? lx('অনলাইনে', 'Online') : x.name} ${fmtTime(r2.split('-')[0])}–${fmtTime(r2.split('-')[1])}`,
                        );
                }
            }
    return out;
}

/**
 * আমার সপ্তাহ — one look: each day, where and when (own clinic, a pharmacy, online). Today first. Tap a place → its card.
 */
export function WeekOverview({ me, onPick }) {
    const { L } = useStore();
    const places = me.chambers || [];
    const order = [...dayKeys];
    const todayK = weekdayKey(new Date());
    const start = order.indexOf(todayK);
    const days = start >= 0 ? [...order.slice(start), ...order.slice(0, start)] : order;
    return (
        <Card className="p-4" data-tour="doc-week">
            <SectionTitle>{L('আমার সপ্তাহ — কবে কোথায়', 'My week — when and where')}</SectionTitle>
            <div className="divide-y divide-line">
                {days.map((k) => {
                    const rows = places.flatMap((x) => (chamberPlan(me, x).weekly?.[k] || []).map((r) => ({ x, r }))).sort((a, b) => a.r.localeCompare(b.r));
                    // two places at the same time on this day → both pills red (fix in that place's card)
                    const overlap = (a) => rows.some((b) => b !== a && b.x.id !== a.x.id && mins(a.r.split('-')[0]) < mins(b.r.split('-')[1]) && mins(b.r.split('-')[0]) < mins(a.r.split('-')[1]));
                    return (
                        <div key={k} className="flex flex-wrap items-center gap-2 py-2">
                            <span className={cx('w-16 shrink-0 text-sm font-medium', k === todayK && 'text-brand-700')}>{k === todayK ? L('আজ', 'Today') : dayBn[k]}</span>
                            {rows.length ? (
                                rows.map((row) => {
                                    const { x, r } = row;
                                    const bad = overlap(row);
                                    return (
                                        <button
                                            key={x.id + r}
                                            type="button"
                                            onClick={() => onPick?.(x.id)}
                                            className={cx(
                                                'min-h-8 rounded-lg px-2.5 py-1 text-xs ring-1',
                                                bad
                                                    ? 'bg-rose-50 text-rose-900 ring-2 ring-rose-400'
                                                    : isOnline(x)
                                                      ? 'bg-sky-50 text-sky-900 ring-sky-200'
                                                      : x.pharmacyId
                                                        ? 'bg-amber-50 text-amber-900 ring-amber-200'
                                                        : 'bg-brand-50 text-brand-900 ring-brand-200',
                                            )}
                                        >
                                            {bad && '⚠ '}
                                            {fmtTime(r.split('-')[0])}–{fmtTime(r.split('-')[1])} · {isOnline(x) ? L('অনলাইন', 'Online') : x.name}
                                        </button>
                                    );
                                })
                            ) : (
                                <span className="text-xs text-muted">{L('কোথাও বসেন না', 'Not sitting anywhere')}</span>
                            )}
                        </div>
                    );
                })}
            </div>
            <p className="mt-2 text-xs text-muted">{L('নীল = নিজের চেম্বার · হলুদ = ফার্মেসির চেম্বার · আকাশি = অনলাইন। একই সময়ে দুই জায়গা দিলে সেভ হয় না।', 'Blue = own chamber · yellow = pharmacy chamber · sky = online. Two places at the same time will not save.')}</p>
        </Card>
    );
}
const EMPTY_ASST = { name: '', phone: '', role: 'Receptionist' };

/**
 * One chamber's days and how it is booked (GPT-free, real-life rule): every chamber has its own week and its own
 * "বুকিং কীভাবে" — সময় ধরে (exact times, best online) or সিরিয়াল (N a day, how BD chambers run). "Online" is a
 * chamber too. Saved on chambers[i]; the Online chamber also mirrors to the doctor's old weekly/slotMin/maxPerDay.
 */
function ChamberSchedule({ me, ch, appointments, onSave }) {
    const { L } = useStore();
    const plan0 = chamberPlan(me, ch);
    const [mode, setMode] = useState(plan0.mode);
    const [weekly, setWeekly] = useState(() => Object.fromEntries(dayKeys.map((k) => [k, [...(plan0.weekly?.[k] || [])]])));
    const [slotMin, setSlotMin] = useState(plan0.slotMin);
    const [maxPerDay, setMax] = useState(plan0.maxPerDay);
    const [previewDay, setPreviewDay] = useState(0);
    // each chamber its own fee (hospital ≠ own clinic ≠ pharmacy) and its own serial phone (assistant / the shop's desk)
    const [fee, setFee] = useState(ch.fee ?? '');
    const [serialPhone, setSerialPhone] = useState(ch.serialPhone || '');
    const [advance, setAdvance] = useState(ch.advance ? String(ch.advance) : ''); // অ্যাপের সিরিয়ালে আগে কত (lib/booking.js chamberAdvance)
    const draftCh = { ...ch, mode, weekly, slotMin, maxPerDay };
    // one doctor, one place at a time: a time here that overlaps another place (or online) is not saved
    const clashes = clashesOf(me, ch.id, weekly);
    const pd = new Date();
    pd.setDate(pd.getDate() + previewDay);
    const preview = dayPlan(me, draftCh, pd.toISOString(), appointments, {
        now: new Date(new Date().setHours(0, 0, 0, 0)),
    });
    const setRange = (day, i, part, v) =>
        setWeekly((w) => ({
            ...w,
            [day]: w[day].map((r, n) => (n === i ? (part === 0 ? `${v}-${r.split('-')[1]}` : `${r.split('-')[0]}-${v}`) : r)),
        }));
    const save = () => {
        if (clashes.length) return;
        const clean = Object.fromEntries(Object.entries(weekly).filter(([, v]) => v.length));
        const extra = isOnline(ch)
            ? {}
            : {
                  fee: fee === '' ? undefined : Number(fee),
                  serialPhone: serialPhone.trim() || undefined,
                  advance: Number(advance) || undefined,
              };
        onSave(
            {
                chambers: me.chambers.map((x) => (x.id === ch.id ? { ...x, mode, weekly: clean, slotMin, maxPerDay, ...extra } : x)),
                ...(isOnline(ch) ? { weekly: clean, slotMin, maxPerDay } : {}),
            },
            L(`${ch.name} — সময়, ফি ও বুকিংয়ের নিয়ম সেভ হয়েছে`, `${ch.name} — hours, fee and booking rule saved`),
        );
    };
    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Card className="min-w-0 p-4">
                <SectionTitle
                    action={
                        <Button variant="soft" className="shrink-0" onClick={save} disabled={clashes.length > 0}>
                            {L('সেভ', 'Save')}
                        </Button>
                    }
                >
                    <span className="min-w-0">{L(`${isOnline(ch) ? 'অনলাইনে' : ch.name}-এ কখন বসেন`, `When you sit ${isOnline(ch) ? 'online' : `at ${ch.name}`}`)}</span>
                </SectionTitle>
                <div className="mb-3">
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('বুকিং কীভাবে?', 'How is it booked?')}</div>
                    <div className="grid grid-cols-2 gap-2">
                        {[
                            { v: 'slot', t: L('সময় ধরে', 'By time slot'), s: L('রোগী ঠিক সময় পান — অনলাইনে ভালো', 'Patient gets an exact time — good for online') },
                            { v: 'serial', t: L('সিরিয়াল', 'Serial'), s: L('দিনে কতজন — চেম্বারে যেমন চলে', 'How many a day — as chambers run') },
                        ].map((o) => (
                            <button
                                key={o.v}
                                type="button"
                                aria-pressed={mode === o.v}
                                onClick={() => setMode(o.v)}
                                className={cx('min-h-14 rounded-xl p-2.5 text-left ring-1', mode === o.v ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}
                            >
                                <div className="text-sm font-semibold">{o.t}</div>
                                <div className={cx('text-[11px]', mode === o.v ? 'text-white/80' : 'text-muted')}>{o.s}</div>
                            </button>
                        ))}
                    </div>
                </div>
                <div className="divide-y divide-line">
                    {dayKeys.map((k) => (
                        <div key={k} className="py-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-medium">{dayBn[k]}</span>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label={L(`${dayBn[k]}বারে সময় যোগ`, `Add time on ${dayBn[k]}`)}
                                    onClick={() =>
                                        setWeekly((w) => ({
                                            ...w,
                                            [k]: [...w[k], isOnline(ch) ? '21:00-23:00' : '18:00-21:00'],
                                        }))
                                    }
                                >
                                    <Plus className="h-4 w-4" />
                                </Button>
                            </div>
                            <div className="flex min-w-0 flex-wrap gap-2">
                                {weekly[k].map((r, i) => (
                                    <div key={i} className="flex min-w-0 items-center gap-1 rounded-xl bg-slate-50 p-1">
                                        <input
                                            type="time"
                                            aria-label={L('শুরু', 'Start')}
                                            className="h-11 w-[6.75rem] min-w-0 rounded-lg border border-line bg-white px-2 text-sm"
                                            value={r.split('-')[0]}
                                            onChange={(e) => setRange(k, i, 0, e.target.value)}
                                        />
                                        <span aria-hidden="true">–</span>
                                        <input
                                            type="time"
                                            aria-label={L('শেষ', 'End')}
                                            className="h-11 w-[6.75rem] min-w-0 rounded-lg border border-line bg-white px-2 text-sm"
                                            value={r.split('-')[1]}
                                            onChange={(e) => setRange(k, i, 1, e.target.value)}
                                        />
                                        <button
                                            type="button"
                                            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                                            onClick={() =>
                                                setWeekly((w) => ({
                                                    ...w,
                                                    [k]: w[k].filter((_, n) => n !== i),
                                                }))
                                            }
                                            aria-label={L('এই সময় সরান', 'Remove this time')}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                ))}
                                {!weekly[k].length && <span className="text-sm text-muted">{L('বসেন না', 'Off')}</span>}
                            </div>
                        </div>
                    ))}
                </div>
                {clashes.length > 0 && (
                    <div className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200" role="alert">
                        <b>{L('একই সময়ে দুই জায়গায় বসা যায় না — সেভ হবে না:', 'You cannot sit in two places at once — will not save:')}</b>
                        <ul className="mt-1 list-inside list-disc text-xs">
                            {clashes.map((c) => (
                                <li key={c}>{c}</li>
                            ))}
                        </ul>
                    </div>
                )}
                {!isOnline(ch) && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <Field label={L('এই চেম্বারের ফি (৳)', 'Fee at this chamber (৳)')} hint={L(`খালি রাখলে সাধারণ চেম্বার ফি ${me.fees?.chamber ? `৳${digits(me.fees.chamber)}` : ''}`, `Blank = usual chamber fee ${me.fees?.chamber ? `৳${digits(me.fees.chamber)}` : ''}`)}>
                            <Input inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value.replace(/\D/g, ''))} placeholder={String(me.fees?.chamber ?? '')} />
                        </Field>
                        <Field label={L('সিরিয়ালের ফোন (সহকারী / ফার্মেসি)', 'Serial phone (assistant / pharmacy)')} hint={L('আপনার পাতায় দেখাবে — রোগী ফোন করে সিরিয়াল নেবেন', 'Shown on your page — patients call to take a serial')}>
                            <Input inputMode="tel" value={serialPhone} onChange={(e) => setSerialPhone(e.target.value)} placeholder="01XXXXXXXXX" />
                        </Field>
                        {/* one number, three cases: ০ = all at the chamber · ৳১০০ = that much now · the fee = all now */}
                        <Field label={L('অ্যাপে সিরিয়াল নিলে আগে কত টাকা (৳)', 'Advance for app serials (৳)')} hint={L('০ = পুরো ফি চেম্বারে। ভুয়া সিরিয়াল কমাতে ৳১০০–২০০ দিন — শুধু অ্যাপের সিরিয়ালে।', '0 = full fee at the chamber. Set ৳100–200 to cut fake serials — app serials only.')}>
                            <Input inputMode="numeric" value={advance} onChange={(e) => setAdvance(e.target.value.replace(/\D/g, ''))} placeholder={L('০', '0')} />
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {[
                                    ['', L('নেই', 'None'), 'none'],
                                    ['100', L('৳১০০', '৳100'), '100'],
                                    ['200', L('৳২০০', '৳200'), '200'],
                                    [String(fee || me.fees?.chamber || ''), L('পুরো ফি', 'Full fee'), 'full'],
                                ].map(([v, l, id]) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setAdvance(v)}
                                        className={`rounded-full px-3 py-1 text-xs ring-1 ${advance === v ? 'bg-brand-50 text-brand-700 ring-brand-500' : 'bg-white text-slate-600 ring-line'}`}
                                    >
                                        {l}
                                    </button>
                                ))}
                            </div>
                        </Field>
                    </div>
                )}
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {mode === 'slot' && (
                        <Field label={L('একজন রোগীর সময় (মিনিট)', 'Time per patient (min)')}>
                            <Segmented
                                options={[10, 15, 20, 30].map((v) => ({
                                    value: v,
                                    label: digits(v),
                                }))}
                                value={slotMin}
                                onChange={setSlotMin}
                            />
                        </Field>
                    )}
                    <Field label={mode === 'serial' ? L('দিনে কতজন রোগী (সিরিয়াল)', 'Patients per day (serial)') : L('দিনে সর্বোচ্চ রোগী', 'Max patients per day')}>
                        <div className="flex gap-1.5">
                            {[10, 20, 30, 40].map((v) => (
                                <button
                                    key={v}
                                    type="button"
                                    aria-pressed={maxPerDay === v}
                                    onClick={() => setMax(v)}
                                    className={cx('h-11 min-w-11 rounded-lg px-2 text-sm ring-1', maxPerDay === v ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}
                                >
                                    {digits(v)}
                                </button>
                            ))}
                            <Input inputMode="numeric" className="w-20" aria-label={L('অন্য সংখ্যা', 'Other number')} value={maxPerDay} onChange={(e) => setMax(Number(e.target.value.replace(/\D/g, '')) || 0)} />
                        </div>
                    </Field>
                </div>
            </Card>

            <Card className="min-w-0 p-4">
                <SectionTitle>{L('রোগী/ফার্মেসি যা দেখবে', 'What patients / pharmacies see')}</SectionTitle>
                <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto">
                    {[0, 1, 2, 3, 4, 5, 6].map((n) => {
                        const dt = new Date();
                        dt.setDate(dt.getDate() + n); // local date — same days the pharmacy screen shows
                        return (
                            <button
                                key={n}
                                type="button"
                                aria-pressed={previewDay === n}
                                onClick={() => setPreviewDay(n)}
                                className={cx('h-12 min-w-12 shrink-0 rounded-xl px-2 text-xs', previewDay === n ? 'bg-ink text-white' : 'bg-slate-100')}
                            >
                                {n === 0 ? L('আজ', 'Today') : dayBn[weekdayKey(dt)]}
                                <div className="font-semibold">{digits(dt.getDate())}</div>
                            </button>
                        );
                    })}
                </div>
                {!preview.sits ? (
                    <p className="text-sm text-muted">{L('এই দিন এখানে বসেন না', 'Not sitting here this day')}</p>
                ) : preview.leave ? (
                    <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{L('ছুটি', 'Leave')}: {preview.reason || L('বন্ধ', 'Closed')}</p>
                ) : preview.mode === 'serial' ? (
                    <div className="rounded-xl bg-brand-50 p-3 text-sm">
                        <div className="font-semibold">{L(`${fmtTime(preview.start)} থেকে · সিরিয়াল`, `From ${fmtTime(preview.start)} · serial`)}</div>
                        <div className="mt-0.5 text-xs text-muted">
                            {L(`${digits(preview.serial - 1)}/${digits(preview.max)} বুক · আর ${digits(preview.left)}টা খালি — রোগীরা সময় নয়, সিরিয়াল নম্বর পান`, `${digits(preview.serial - 1)}/${digits(preview.max)} booked · ${digits(preview.left)} free — patients get a serial number, not a time`)}
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-3 gap-1.5">
                            {preview.slots.map((s) => (
                                <span
                                    key={s.iso}
                                    className={cx(
                                        'rounded-lg py-2 text-center text-xs',
                                        s.taken ? 'bg-slate-100 text-slate-400 line-through' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
                                    )}
                                >
                                    {fmtTime(s.iso)}
                                </span>
                            ))}
                        </div>
                        <p className="mt-2 text-xs text-muted">
                            {L(`${digits(preview.slots.length)}টি সময় · ${digits(preview.slots.filter((s) => s.taken).length)}টি বুক · কাটা = বুক হয়ে গেছে`, `${digits(preview.slots.length)} slots · ${digits(preview.slots.filter((s) => s.taken).length)} booked · struck = already booked`)}
                        </p>
                    </>
                )}
            </Card>
        </div>
    );
}

/** কত দিন আগে থেকে / শুরুর কত আগে পর্যন্ত বুক করা যাবে — one rule for all of the doctor's chambers. */
function BookingWindowCard({ me, save }) {
    const { L } = useStore();
    const lim = bookingLimits(me);
    const [ahead, setAhead] = useState(lim.aheadDays);
    const [lead, setLead] = useState(lim.leadMin);
    const chip = (on) => cx('min-h-11 rounded-xl px-3.5 text-sm font-medium ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line');
    return (
        <Card className="p-4" data-tour="doc-booking-window">
            <SectionTitle
                action={
                    <Button variant="soft" disabled={ahead === lim.aheadDays && lead === lim.leadMin} onClick={() => save({ bookAheadDays: ahead, minLeadMin: lead }, L('বুকিংয়ের সময়সীমা সেভ হয়েছে', 'Booking window saved'))}>
                        {L('সেভ', 'Save')}
                    </Button>
                }
            >
                {L('কবে থেকে বুক করা যাবে', 'Booking window')}
            </SectionTitle>
            <div className="space-y-3">
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কত দিন আগে থেকে বুক করা যাবে?', 'How many days ahead can patients book?')}</div>
                    <div className="flex flex-wrap gap-2">
                        {[0, 1, 3, 7, 14, 30].map((n) => (
                            <button key={n} type="button" aria-pressed={ahead === n} onClick={() => setAhead(n)} className={chip(ahead === n)}>
                                {n === 0 ? L('শুধু আজকের', 'Today only') : L(`${digits(n)} দিন`, `${digits(n)} days`)}
                            </button>
                        ))}
                    </div>
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('শুরুর কত আগে পর্যন্ত বুক করা যাবে?', 'Booking closes how long before the start?')}</div>
                    <div className="flex flex-wrap gap-2">
                        {[0, 15, 30, 60, 120].map((n) => (
                            <button key={n} type="button" aria-pressed={lead === n} onClick={() => setLead(n)} className={chip(lead === n)}>
                                {n === 0 ? L('শেষ মুহূর্ত পর্যন্ত', 'Until the last minute') : n < 60 ? L(`${digits(n)} মিনিট আগে`, `${digits(n)} min before`) : L(`${digits(n / 60)} ঘণ্টা আগে`, `${digits(n / 60)} h before`)}
                            </button>
                        ))}
                    </div>
                </div>
                <p className="text-xs text-muted">
                    {L(`যেমন “${ahead === 0 ? 'শুধু আজকের' : `${digits(ahead)} দিন`}” রাখলে রোগী/ফার্মেসি ${ahead === 0 ? 'শুধু আজকের' : `আজ থেকে ${digits(ahead)} দিন পর্যন্ত`} দিন দেখবে। সব চেম্বারে একই নিয়ম। “এখন রোগী দেখছি” চালু থাকলে অনলাইনে “এখনই” বুকিংও যায়।`, `With “${ahead === 0 ? 'Today only' : `${digits(ahead)} days`}”, patients / pharmacies see ${ahead === 0 ? 'only today' : `days from today up to ${digits(ahead)} days`}. Same rule for all chambers. With “Seeing patients now” on, online “now” bookings also come.`)}
                </p>
            </div>
        </Card>
    );
}

export default function Schedule() {
    const { me, isProvider, networkPharmacies, appointments, doc_updateDoctor, doc_setAvailableNow, notify } = useDoc();
    const st = useStore();
    const L = st.L;
    const { appt_doctorLeave, doc_leaveLifted } = useStore();
    const [fees, setFees] = useState({
        chamber: 0,
        video: 0,
        audio: 0,
        review: 0,
        followup: 0,
        freeWindowDays: 0,
        freeConsult: false,
        ...me.fees,
    });
    const [chamberOpen, setChamberOpen] = useState(false);
    const [ch, setCh] = useState(EMPTY_CH);
    const [leave, setLeave] = useState({ date: daysFromNow(3), reason: '' });
    const [asst, setAsst] = useState(EMPTY_ASST);
    const [editId, setEditId] = useState(me.chambers[0]?.id);
    const editCh = me.chambers.find((x) => x.id === editId) || me.chambers[0];
    const [params, setParams] = useSearchParams();
    const tab = ['time', 'fee', 'rules'].includes(params.get('tab')) ? params.get('tab') : 'time';
    const chamberLine = (c) => {
        const p = chamberPlan(me, c);
        const days = dayKeys.filter((k) => (p.weekly?.[k] || []).length).map((k) => dayBn[k]);
        return `${days.length === 7 ? L('প্রতিদিন', 'Every day') : days.join(', ') || L('দিন দেওয়া নেই', 'No days set')} · ${p.mode === 'serial' ? L(`সিরিয়াল, দিনে ${digits(p.maxPerDay)} জন`, `Serial, ${digits(p.maxPerDay)} a day`) : L(`সময় ধরে, ${digits(p.slotMin)} মিনিট করে`, `By slot, ${digits(p.slotMin)} min each`)}${isOnline(c) ? '' : L(` · ফি ৳${digits(chamberFee(me, c))}`, ` · fee ৳${digits(chamberFee(me, c))}`)}`;
    };

    const saveFees = () =>
        doc_updateDoctor(
            me.id,
            {
                fees: Object.fromEntries(Object.entries(fees).map(([k, v]) => [k, typeof v === 'boolean' ? v : Number(v) || 0])),
            },
            L('ফি সেভ হয়েছে — প্রোফাইলে নতুন ফি দেখাবে', 'Fees saved — the profile shows the new fees'),
        );

    return (
        <div className="space-y-4">
            <PageHeader title="সময় ও ফি" en="Schedule & Fees" subtitle={L('প্রতিটা চেম্বারে কোন দিন কখন বসেন আর কীভাবে বুক হবে (সময় ধরে / সিরিয়াল) — রোগী আর ফার্মেসি শুধু খালি দিন-সময় দেখবে', 'Which days and hours at each chamber and how it is booked (slot / serial) — patients and pharmacies see only free days and times')} />
            <HowItWorks
                id="doctor-schedule"
                steps={[
                    { icon: CalendarClock, t: L('দিন, সময়, ফি দিন', 'Set days, hours, fees') },
                    { icon: ListOrdered, t: L('রোগী সিরিয়াল নেন', 'Patients take serials') },
                    {
                        icon: Stethoscope,
                        t: isProvider ? L('চেম্বারে রোগী দেখুন', 'See patients at the chamber') : L('চেম্বারে / অনলাইনে দেখুন', 'See them at the chamber / online'),
                    },
                ]}
                note={L('ছুটি দিলে ওই দিনের বুক করা রোগী সাথে সাথে খবর পান — নতুন সময় নেবেন বা পুরো টাকা ফেরত', 'When you add leave, that day\'s booked patients are told at once — they pick a new time or get a full refund')}
            />

            <ChipTabs
                value={tab}
                onChange={(t) => setParams({ tab: t }, { replace: true })}
                items={[
                    { value: 'time', label: L('সময় ও ছুটি', 'Hours & leave') },
                    { value: 'fee', label: L('ফি', 'Fees') },
                    { value: 'rules', label: L('বুকিংয়ের নিয়ম ও সহকারী', 'Booking rules & assistants') },
                ]}
            />

            {tab === 'time' && (
                <>
                    <Card className="divide-y divide-line px-4 py-1">
                        {/* Not every doctor sees patients online. Off → patients, AI and pharmacies show "শুধু চেম্বারে"; only chamber
                    serials can be booked. On (first time) → an "Online" place is added with a simple evening time to edit below. */}
                        <Toggle
                            checked={takesOnline(me)}
                            onChange={(v) => {
                                const has = me.chambers.some(isOnline);
                                const add = {
                                    id: `on-${me.id}`,
                                    name: 'Online',
                                    address: 'Video consultation',
                                    mode: 'slot',
                                    slotMin: 15,
                                    maxPerDay: 20,
                                    weekly: Object.fromEntries(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'].map((k) => [k, ['21:00-23:00']])),
                                };
                                doc_updateDoctor(
                                    me.id,
                                    v
                                        ? {
                                              onlineOff: false,
                                              ...(has ? {} : { chambers: [...me.chambers, add] }),
                                          }
                                        : { onlineOff: true, availableNow: false },
                                    v ? L('অনলাইন চালু — রোগী ভিডিও/অডিও/লিখিত বুক করতে পারবেন', 'Online on — patients can book video / audio / written') : L('অনলাইন বন্ধ — রোগী শুধু চেম্বারে সিরিয়াল নিতে পারবেন', 'Online off — patients can only take chamber serials'),
                                );
                                if (v && !has) setEditId(add.id);
                            }}
                            label={L('অনলাইনেও রোগী দেখি (ভিডিও / অডিও / লিখিত)', 'I also see patients online (video / audio / written)')}
                            hint={takesOnline(me) ? L('বন্ধ করলে রোগী শুধু চেম্বারে সিরিয়াল নেবেন — আগের অনলাইন বুকিং থাকবে', 'If off, patients only take chamber serials — earlier online bookings stay') : L('এখন বন্ধ — রোগী ও AI আপনাকে “শুধু চেম্বারে” দেখায়', 'Off now — patients and AI show you as “chamber only”')}
                        />
                        {takesOnline(me) && <Toggle checked={!!me.availableNow} onChange={(v) => doc_setAvailableNow(me.id, v)} label={L('এখন রোগী দেখছি', 'Seeing patients now')} hint={L('চালু থাকলে এখনই কল / কেস নিতে পারবেন', 'When on, you can take calls / cases right now')} />}
                    </Card>

                    {/* the whole week in one look — where and when (tap a place → its card below) */}
                    <WeekOverview me={me} onPick={setEditId} />

                    {/* chambers */}
                    <Card className="min-w-0 p-4">
                        <SectionTitle
                            action={
                                <Button
                                    variant="ghost"
                                    onClick={() => {
                                        const plan = planListOf(st, isProvider ? 'provider' : 'doctor').find((p) => p.id === (st.doc_plans?.[me.id] || 'free'));
                                        const physical = (me.chambers || []).filter((c) => c.name !== 'Online').length;
                                        if (plan?.chambers && physical >= plan.chambers)
                                            return notify(
                                                L(`${plan.name} প্ল্যানে ${digits(plan.chambers)}টা চেম্বার — আরও চেম্বার যোগ করতে "সময় ও ফি" থেকে প্রো নিন। অনলাইনে রোগী দেখা আর "অন্য জায়গা" সবসময় চলে।`, `${plan.name} plan has ${digits(plan.chambers)} chamber(s) — get Pro from "Schedule & Fees" to add more. Online consults and "other places" always work.`),
                                                'info',
                                            );
                                        setChamberOpen(true);
                                    }}
                                >
                                    <Plus className="h-4 w-4" /> {L('চেম্বার', 'Chamber')}
                                </Button>
                            }
                        >
                            {L('চেম্বার', 'Chambers')}
                        </SectionTitle>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {me.chambers.map((c) => (
                                <div key={c.id} className={cx('flex items-start gap-3 rounded-xl border p-3', editCh?.id === c.id ? 'border-brand-500 ring-1 ring-brand-500' : 'border-line')}>
                                    <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEditId(c.id)} aria-label={L(`${c.name} — সময় ও বুকিংয়ের নিয়ম`, `${c.name} — hours and booking rule`)}>
                                        <div className="font-medium">{c.name}</div>
                                        <div className="text-xs text-muted">{c.address}</div>
                                        <div className="mt-0.5 text-xs font-medium text-brand-800">{chamberLine(c)}</div>
                                        {c.pharmacyId ? (
                                            <div className="mt-0.5 text-xs text-brand-800">{L('সাথে', 'With')}: {networkPharmacies.find((p) => p.id === c.pharmacyId)?.name} — {L('লাইন ও ফি দোকান চালায়', 'the pharmacy runs the line and fees')}</div>
                                        ) : isOnline(c) ? (
                                            me.onlineOff && <Badge tone="amber">{L('বন্ধ', 'Off')}</Badge>
                                        ) : (
                                            <div className="mt-0.5 text-xs text-muted">{L('নিজের চেম্বার — লাইন আপনি / সহকারী চালান (সারি পাতা)', 'Own chamber — you / your assistant run the line (queue page)')}</div>
                                        )}
                                        <div className="mt-1 text-[11px] font-semibold text-brand-700">{editCh?.id === c.id ? L('নিচে সময় ও নিয়ম দেখুন ↓', 'See hours and rules below ↓') : L('সময় ও নিয়ম বদলান →', 'Change hours and rules →')}</div>
                                    </button>
                                    {me.chambers.length > 1 && (
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            aria-label={L(`${c.name} চেম্বার সরান`, `Remove chamber ${c.name}`)}
                                            onClick={async () => {
                                                if (
                                                    await confirmAsk({
                                                        title: L(`“${c.name}” চেম্বার সরাবেন?`, `Remove chamber “${c.name}”?`),
                                                        body: L('এই চেম্বারের slot আর রোগীর বুকিং-এ দেখাবে না।', 'This chamber\'s slots will no longer show for patient booking.'),
                                                        confirmText: L('হ্যাঁ, সরান', 'Yes, remove'),
                                                        tone: 'danger',
                                                    })
                                                )
                                                    doc_updateDoctor(
                                                        me.id,
                                                        {
                                                            chambers: me.chambers.filter((x) => x.id !== c.id),
                                                        },
                                                        L('চেম্বার সরানো হয়েছে', 'Chamber removed'),
                                                    );
                                            }}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </Card>

                    {/* per-chamber days + how it is booked (key = chamber, so switching chambers starts from that chamber's own settings) */}
                    {me.chambers.length > 1 && (
                        <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label={L('কোন চেম্বারের সময়', 'Which chamber\'s hours')}>
                            {me.chambers.map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={editCh?.id === c.id}
                                    onClick={() => setEditId(c.id)}
                                    className={cx(
                                        'min-h-11 shrink-0 rounded-full px-4 text-sm font-medium ring-1',
                                        editCh?.id === c.id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line',
                                    )}
                                >
                                    {isOnline(c) ? (me.onlineOff ? L('অনলাইন (বন্ধ)', 'Online (off)') : L('অনলাইন', 'Online')) : c.name}
                                </button>
                            ))}
                        </div>
                    )}
                    {editCh && <ChamberSchedule key={editCh.id} me={me} ch={editCh} appointments={appointments} onSave={(patch, msg) => doc_updateDoctor(me.id, patch, msg)} />}

                    {/* leave */}
                    <Card className="p-4">
                        <SectionTitle
                            action={
                                <FormPopover
                                    title={L('ছুটির দিন যোগ', 'Add leave day')}
                                    placement="bottom-end"
                                    saveDisabled={!leave.date}
                                    onSave={() => {
                                        // Leave for one chamber or all. Patients already booked that day are told at once and may move
                                        // or cancel free (appt_doctorLeave) — nobody turns up to a closed chamber.
                                        const sameDay = (iso) => new Date(iso).toDateString() === new Date(`${leave.date}T12:00:00`).toDateString();
                                        const hit = appointments.filter(
                                            (a) => a.doctorId === me.id && sameDay(a.at) && !['cancelled', 'done'].includes(a.status) && (!leave.chamberId || a.chamberId === leave.chamberId),
                                        );
                                        const row = {
                                            date: leave.date,
                                            reason: leave.reason,
                                            ...(leave.chamberId ? { chamberId: leave.chamberId } : {}),
                                        };
                                        doc_updateDoctor(
                                            me.id,
                                            {
                                                leaves: [...(me.leaves || []).filter((l) => !(l.date === leave.date && (l.chamberId || '') === (leave.chamberId || ''))), row],
                                            },
                                            false,
                                        );
                                        if (hit.length)
                                            appt_doctorLeave(
                                                hit.map((a) => a.id),
                                                leave.reason,
                                            );
                                        notify(
                                            hit.length
                                                ? L(`ছুটি যোগ — ${digits(hit.length)} জন বুক করা রোগীকে SMS গেছে; তাঁরা এক চাপে নতুন সময় নেবেন বা পুরো টাকা ফেরত পাবেন`, `Leave added — SMS sent to ${digits(hit.length)} booked patient(s); they pick a new time in one tap or get a full refund`)
                                                : L('ছুটি যোগ হয়েছে — ওই দিন বুকিং বন্ধ', 'Leave added — booking closed that day'),
                                        );
                                    }}
                                    trigger={({ ref, props }) => (
                                        <Button ref={ref} {...props} variant="ghost">
                                            <CalendarOff className="h-4 w-4" /> {L('ছুটি যোগ', 'Add leave')}
                                        </Button>
                                    )}
                                >
                                    <div className="space-y-3">
                                        <Field label={L('তারিখ', 'Date')}>
                                            <Input type="date" value={leave.date} onChange={(e) => setLeave({ ...leave, date: e.target.value })} />
                                        </Field>
                                        {me.chambers.length > 1 && (
                                            <Field label={L('কোথায়?', 'Where?')}>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {[{ id: '', name: L('সব জায়গায়', 'Everywhere') }, ...me.chambers].map((c) => (
                                                        <button
                                                            key={c.id || 'all'}
                                                            type="button"
                                                            aria-pressed={(leave.chamberId || '') === c.id}
                                                            onClick={() =>
                                                                setLeave({
                                                                    ...leave,
                                                                    chamberId: c.id,
                                                                })
                                                            }
                                                            className={cx(
                                                                'min-h-10 rounded-lg px-2.5 text-sm ring-1',
                                                                (leave.chamberId || '') === c.id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line',
                                                            )}
                                                        >
                                                            {c.id && isOnline(c) ? L('অনলাইন', 'Online') : c.name}
                                                        </button>
                                                    ))}
                                                </div>
                                            </Field>
                                        )}
                                        <Field label={L('কারণ', 'Reason')}>
                                            <Input value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} placeholder={L('কনফারেন্স, ব্যক্তিগত…', 'Conference, personal…')} />
                                        </Field>
                                    </div>
                                </FormPopover>
                            }
                        >
                            {L('ছুটির দিন', 'Leave days')}
                        </SectionTitle>
                        <div className="flex flex-wrap gap-2">
                            {(me.leaves || []).map((l) => {
                                const where = l.chamberId ? me.chambers.find((c) => c.id === l.chamberId) : null;
                                return (
                                    <button
                                        key={`${l.date}-${l.chamberId || 'all'}`}
                                        type="button"
                                        className="inline-flex min-h-11 items-center"
                                        onClick={() => doc_leaveLifted(me.id, l.date, l.chamberId)}
                                        aria-label={L(`${fmtDate(l.date)} ছুটি বাতিল`, `Cancel leave ${fmtDate(l.date)}`)}
                                    >
                                        <Badge tone="red">
                                            {fmtDate(l.date)} · {where ? (isOnline(where) ? L('অনলাইন', 'Online') : where.name) : L('সব জায়গায়', 'Everywhere')} · {l.reason || L('বন্ধ', 'Closed')} ×
                                        </Badge>
                                    </button>
                                );
                            })}
                            {!(me.leaves || []).length && <span className="text-sm text-muted">{L('কোনো ছুটি নেই', 'No leave')}</span>}
                        </div>
                        <p className="mt-2 text-xs text-muted">{L('লাল চিপে চাপ দিলে ছুটি উঠে যায়, ওই দিন আবার বুকিং খোলে।', 'Tap a red chip to lift the leave; booking opens again that day.')}</p>
                    </Card>
                </>
            )}

            {tab === 'fee' && (
                <Card className="p-4">
                    <SectionTitle
                        action={
                            <Button variant="soft" onClick={saveFees}>
                                {L('সেভ', 'Save')}
                            </Button>
                        }
                    >
                        {L('ফি (রোগীরা দেখবেন)', 'Fees (patients see these)')}
                    </SectionTitle>
                    {isProvider ? (
                        <>
                            <Field label={L('চেম্বার ফি ৳', 'Chamber fee ৳')} className="max-w-xs">
                                <Input
                                    inputMode="numeric"
                                    value={fees.chamber}
                                    onChange={(e) =>
                                        setFees({
                                            ...fees,
                                            chamber: e.target.value.replace(/\D/g, ''),
                                        })
                                    }
                                />
                            </Field>
                            <p className="mt-2 text-xs text-muted">{L('পল্লী চিকিৎসক শুধু চেম্বার ফি রাখতে পারেন — অনলাইন ডাক্তার লিস্টে নাম নেই।', 'A rural provider can only set a chamber fee — not listed among online doctors.')}</p>
                        </>
                    ) : (
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {[
                                ['chamber', L('চেম্বার ৳', 'Chamber ৳')],
                                ['video', L('ভিডিও কল ৳', 'Video call ৳')],
                                ['audio', L('শুধু অডিও কল ৳ (খালি = ভিডিওর ফি)', 'Audio-only call ৳ (blank = video fee)')],
                                ['review', L('কেস দেখা ৳', 'Case review ৳')],
                                ['followup', L('ফলো-আপ ৳', 'Follow-up ৳')],
                                ['freeWindowDays', L('কত দিনের মধ্যে ফলো-আপ ফ্রি', 'Free follow-up within (days)')],
                            ].map(([k, l]) => (
                                <Field key={k} label={l}>
                                    <Input
                                        inputMode="numeric"
                                        value={fees[k]}
                                        onChange={(e) =>
                                            setFees({
                                                ...fees,
                                                [k]: e.target.value.replace(/\D/g, ''),
                                            })
                                        }
                                    />
                                </Field>
                            ))}
                            <div className="col-span-2 sm:col-span-3">
                                <Toggle checked={!!fees.freeConsult} onChange={(v) => setFees({ ...fees, freeConsult: v })} label={L('ফ্রি পরামর্শ', 'Free consultation')} hint={L('ভিডিও কল ফ্রি দেখাবে', 'Video call shows as free')} />
                            </div>
                        </div>
                    )}
                    <p className="mt-2 text-xs text-muted">{L('দর কষাকষি নেই — বিশেষজ্ঞের কাছে কেস পাঠালে এই ফি-ই দেখায়।', 'No bargaining — this fee shows when a case is sent to you.')}</p>
                </Card>
            )}

            {tab === 'rules' && (
                <>
                    <BookingWindowCard me={me} save={(patch, msg) => doc_updateDoctor(me.id, patch, msg)} />
                    <ChangePolicyCard me={me} save={(changePolicy, msg) => doc_updateDoctor(me.id, { changePolicy }, msg)} />

                    {/* assistant */}
                    <Card className="p-4">
                        <SectionTitle
                            action={
                                <FormPopover
                                    title={L('সহকারী যোগ', 'Add assistant')}
                                    placement="bottom-end"
                                    saveText={L('আমন্ত্রণ পাঠান', 'Send invite')}
                                    saveDisabled={!asst.name.trim() || asst.phone.replace(/\D/g, '').length < 11}
                                    onOpenChange={(o) => !o && setAsst(EMPTY_ASST)}
                                    onSave={() => {
                                        doc_updateDoctor(me.id, { assistants: [...(me.assistants || []), asst] }, L(`${asst.name}-কে আমন্ত্রণ SMS পাঠানো হয়েছে`, `Invite SMS sent to ${asst.name}`));
                                        setAsst(EMPTY_ASST);
                                    }}
                                    trigger={({ ref, props }) => (
                                        <Button ref={ref} {...props} variant="ghost">
                                            <UserCog className="h-4 w-4" /> {L('যোগ', 'Add')}
                                        </Button>
                                    )}
                                >
                                    <div className="space-y-3">
                                        <Field label={L('নাম', 'Name')}>
                                            <Input autoFocus value={asst.name} onChange={(e) => setAsst({ ...asst, name: e.target.value })} />
                                        </Field>
                                        <Field label={L('ফোন', 'Phone')}>
                                            <Input inputMode="tel" value={asst.phone} onChange={(e) => setAsst({ ...asst, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                                        </Field>
                                        <Field label={L('ভূমিকা', 'Role')}>
                                            <Segmented
                                                options={[
                                                    { value: 'Receptionist', label: L('রিসেপশন', 'Receptionist') },
                                                    { value: 'Assistant', label: L('সহকারী', 'Assistant') },
                                                ]}
                                                value={asst.role}
                                                onChange={(v) => setAsst({ ...asst, role: v })}
                                            />
                                        </Field>
                                    </div>
                                </FormPopover>
                            }
                        >
                            {L('সহকারী', 'Assistants')}
                        </SectionTitle>
                        <div className="space-y-2">
                            {(me.assistants || []).map((a) => (
                                <div key={a.phone} className="flex items-center justify-between gap-2 rounded-xl border border-line p-3 text-sm">
                                    <div className="min-w-0">
                                        <div className="font-medium">{a.name}</div>
                                        <div className="text-xs text-muted">
                                            {a.role === 'Receptionist' ? L('রিসেপশন', 'Receptionist') : L('সহকারী', 'Assistant')} · {digits(a.phone)} · {L('সিরিয়াল, রোগী যোগ, ফি নেওয়া — প্রেসক্রিপশন নয়', 'Serials, adding patients, taking fees — not prescriptions')}
                                        </div>
                                    </div>
                                    <Button
                                        size="icon"
                                        variant="ghost"
                                        aria-label={L(`${a.name}-কে সরান`, `Remove ${a.name}`)}
                                        onClick={async () => {
                                            if (
                                                await confirmAsk({
                                                    title: L(`${a.name}-কে সরাবেন?`, `Remove ${a.name}?`),
                                                    body: L('তিনি আর সিরিয়াল সামলাতে পারবেন না।', 'They will no longer manage serials.'),
                                                    confirmText: L('হ্যাঁ, সরান', 'Yes, remove'),
                                                    tone: 'danger',
                                                })
                                            )
                                                doc_updateDoctor(
                                                    me.id,
                                                    {
                                                        assistants: me.assistants.filter((x) => x.phone !== a.phone),
                                                    },
                                                    L('সহকারী সরানো হয়েছে', 'Assistant removed'),
                                                );
                                        }}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            ))}
                            {!(me.assistants || []).length && <p className="text-sm text-muted">{L('কোনো সহকারী নেই — সিরিয়াল সামলাতে একজন যোগ করুন', 'No assistants — add one to manage serials')}</p>}
                        </div>
                    </Card>
                </>
            )}

            <FormDrawer
                open={chamberOpen}
                onClose={() => {
                    setCh(EMPTY_CH);
                    setChamberOpen(false);
                }}
                title={L('নতুন চেম্বার', 'New chamber')}
                saveDisabled={!ch.name.trim()}
                dirty={Object.values(ch).some(Boolean)}
                onSave={() => {
                    doc_updateDoctor(
                        me.id,
                        {
                            chambers: [
                                ...me.chambers,
                                {
                                    ...ch,
                                    id: `c${Date.now()}`,
                                    pharmacyId: ch.pharmacyId || undefined,
                                },
                            ],
                        },
                        L('চেম্বার যোগ হয়েছে', 'Chamber added'),
                    );
                }}
            >
                <div className="space-y-3">
                    <Field label={L('নাম', 'Name')}>
                        <Input value={ch.name} onChange={(e) => setCh({ ...ch, name: e.target.value })} placeholder={L('যেমন: লেকসাইড ফার্মা চেম্বার', 'e.g. Lakeside Pharma Chamber')} />
                    </Field>
                    {/* area from the one list (patients find doctors by area) + where exactly — floor / room is what patients need */}
                    <AddressFields
                        value={ch}
                        onChange={(a, text) => setCh({ ...ch, ...a, address: text })}
                        areaLabel={L('চেম্বারের এলাকা', 'Chamber area')}
                        placeWord="চেম্বারে"
                        lineLabel={L('ভবন / তলা / রুম', 'Building / floor / room')}
                        linePlaceholder={L('যেমন: পপুলার ডায়াগনস্টিক, ৩ তলা, রুম ৩০৪', 'e.g. Popular Diagnostic, 3rd floor, room 304')}
                        by={me?.name || ''}
                    />
                    <div>
                        <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('কোন ফার্মেসিতে বসেন', 'Pharmacy you sit at')}</span>
                        <div className="-mx-1">
                            <CheckRow radio name="ch-pharm" value="" checked={!ch.pharmacyId} onChange={() => setCh({ ...ch, pharmacyId: '' })} label={L('কোনো ফার্মেসি নয়', 'No pharmacy')} />
                            {networkPharmacies.map((p) => (
                                <CheckRow
                                    key={p.id}
                                    radio
                                    name="ch-pharm"
                                    value={p.id}
                                    checked={ch.pharmacyId === p.id}
                                    onChange={() => setCh({ ...ch, pharmacyId: p.id })}
                                    label={p.name}
                                    hint={p.area}
                                />
                            ))}
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label={L('দিন', 'Days')}>
                            <Input value={ch.days} onChange={(e) => setCh({ ...ch, days: e.target.value })} placeholder={L('রবি, মঙ্গল', 'Sun, Tue')} />
                        </Field>
                        <Field label={L('সময়', 'Time')}>
                            <Input value={ch.time} onChange={(e) => setCh({ ...ch, time: e.target.value })} placeholder="5:00–8:00 PM" />
                        </Field>
                    </div>
                </div>
            </FormDrawer>
        </div>
    );
}
