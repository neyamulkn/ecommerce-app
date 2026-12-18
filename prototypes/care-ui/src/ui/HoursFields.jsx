// Opening hours form — simple first, details only when needed (owner 2026-11-25; rules lib/hours.js,
// docs/cross/opening-hours.md). Used by pharmacy Settings → খোলার সময়, Lab / hospital / ambulance → প্রোফাইল.
//   1. "আজ বন্ধ" — one tap for a sudden closure; opens again by itself tomorrow (also on the pharmacy dashboard)
//   2. ২৪ ঘণ্টা খোলা — or ONE time for every day
//   3. weekly closed days — tap the day chips, any number
//   4. "কোনো দিনে আলাদা সময়?" — only those days get their own row (core shows 7 rows × 2 times = 14 boxes)
//   5. ছুটি — from / to date (+ "ঈদ"); closed all day by default, or open at a different time those days (core's special
//      hours, kept but one switch away). Past ones drop off by themselves
//   + a live line: what patients see right now
// <HoursFields value={schedule} onChange={(next) => …} what="দোকান" />

import { useState } from 'react';
import { CalendarOff, Check, Plus, X } from 'lucide-react';
import { Button, Field, Input } from './kit';
import { cx, digits } from '../lib/format';
import { useStore } from '../mock/store';
import { DAYS, timeBn, closedReason, dateKey, dayBn, nextHoliday, openNow, todayText, weekText } from '../lib/hours';

const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_EN = { sat: 'Sat', sun: 'Sun', mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri' };
const DAY_FULL_EN = { sat: 'Saturday', sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday' };
const dateBn = (k, lang) => {
    const [, m, d] = k.split('-').map(Number);
    return lang === 'en' ? `${d} ${MONTH_EN[m - 1]}` : `${digits(d, 'bn')} ${['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'][m - 1]}`;
};

function TimePair({ value, onChange, label }) {
    const { L } = useStore();
    const over = value.open && value.close && value.close !== '00:00' && value.close <= value.open;
    return (
        <div className="flex flex-wrap items-center gap-2">
            <input type="time" aria-label={`${label} — ${L('খোলে', 'opens')}`} value={value.open || ''} onChange={(e) => onChange({ ...value, open: e.target.value })} className="h-11 rounded-xl border border-line bg-white px-3 text-[15px]" />
            <span className="text-muted">{L('থেকে', 'to')}</span>
            <input type="time" aria-label={`${label} — ${L('বন্ধ হয়', 'closes')}`} value={value.close || ''} onChange={(e) => onChange({ ...value, close: e.target.value })} className="h-11 rounded-xl border border-line bg-white px-3 text-[15px]" />
            {over && <span className="text-xs text-muted">{L('রাত পেরিয়ে পরের দিন বন্ধ', 'Closes after midnight, next day')}</span>}
        </div>
    );
}

export default function HoursFields({ value, onChange, what = 'দোকান' }) {
    const { L, lang } = useStore();
    // `what` comes in Bangla from callers — English mode uses a plain word instead
    const w = L(what, /[ঀ-৿]/.test(what) ? (what === 'দোকান' ? 'the pharmacy' : 'the place') : what);
    const dayName = (k) => L(dayBn(k), DAY_FULL_EN[k] || k);
    const s = { open: '09:00', close: '22:00', off: [], days: {}, holidays: [], ...value };
    const set = (patch) => onChange({ ...s, ...patch });
    const today = dateKey();
    const closedToday = s.closedOn === today;
    const own = Object.keys(s.days || {}).filter((k) => !s.off.includes(k));
    const [pickDay, setPickDay] = useState(false);
    const [hol, setHol] = useState(null); // { from, to, note } being added
    const why = closedReason(s);
    const upcoming = (s.holidays || []).filter((h) => (h.to || h.from) >= today);

    return (
        <div className="space-y-4">
            {/* 1 — sudden closure, one tap */}
            <div className={cx('flex flex-wrap items-center gap-3 rounded-xl p-3 ring-1', closedToday ? 'bg-rose-50 ring-rose-200' : 'bg-slate-50 ring-line')}>
                <span className="flex-1 text-sm">
                    <b>{closedToday ? L(`আজ ${what} বন্ধ রাখা হয়েছে`, 'Closed today') : L(`হঠাৎ আজ ${what} বন্ধ?`, `Closing ${w} today?`)}</b>
                    <span className="block text-xs text-muted">{closedToday ? L('কাল সকালে নিজে থেকে আবার খোলা দেখাবে', 'Shows open again by itself tomorrow morning') : L('এক চাপে "আজ বন্ধ" — কাল নিজে থেকে খোলা হবে', 'One tap "Closed today" — opens again by itself tomorrow')}</span>
                </span>
                <Button variant={closedToday ? 'primary' : 'outline'} onClick={() => set({ closedOn: closedToday ? null : today })}>
                    {closedToday ? <><Check className="h-4 w-4" /> {L('আবার খোলা', 'Open again')}</> : <><CalendarOff className="h-4 w-4" /> {L('আজ বন্ধ', 'Closed today')}</>}
                </Button>
            </div>

            {/* 2 — 24 hours, or one time for every day */}
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <span className="flex-1 text-sm font-medium">{L('২৪ ঘণ্টা খোলা', 'Open 24 hours')}</span>
                <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', s.open24 ? 'bg-brand-600' : 'bg-slate-300')}>
                    <input type="checkbox" className="sr-only" checked={!!s.open24} onChange={(e) => set({ open24: e.target.checked })} />
                    <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition', s.open24 ? 'left-[22px]' : 'left-0.5')} />
                </span>
            </label>
            {!s.open24 && (
                <Field label={L('প্রতিদিন খোলার সময়', 'Daily hours')}>
                    <TimePair label={L('প্রতিদিন', 'Every day')} value={{ open: s.open, close: s.close }} onChange={(v) => set(v)} />
                </Field>
            )}

            {/* 3 — weekly closed days: tap to close, any number */}
            <div>
                <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('সপ্তাহে কোন দিন বন্ধ', 'Weekly closed days')}</span>
                <div className="flex flex-wrap gap-1.5">
                    {DAYS.map((d) => {
                        const off = s.off.includes(d.key);
                        return (
                            <button key={d.key} type="button" aria-pressed={off} onClick={() => set({ off: off ? s.off.filter((x) => x !== d.key) : [...s.off, d.key] })} className={cx('inline-flex min-h-11 items-center gap-1 rounded-full px-3.5 text-sm ring-1', off ? 'bg-rose-600 text-white ring-rose-600' : 'bg-white ring-line')}>
                                {off && <X className="h-3.5 w-3.5" />} {L(d.bn, DAY_EN[d.key])}
                            </button>
                        );
                    })}
                </div>
                <span className="mt-1 block text-xs text-muted">{s.off.length ? L(`${s.off.map((k) => DAYS.find((x) => x.key === k).bn).join(', ')} বন্ধ — আবার চাপলে খোলা`, `${s.off.map((k) => DAY_EN[k]).join(', ')} closed — tap again to open`) : L('কোনো দিন বন্ধ না থাকলে কিছু চাপবেন না', 'No closed day? Tap nothing')}</span>
            </div>

            {/* 4 — a day with its own time (rare) */}
            {!s.open24 && (
                <div className="space-y-2">
                    {own.map((k) => (
                        <div key={k} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2 ring-1 ring-line">
                            <span className="w-20 text-sm font-medium">{dayName(k)}</span>
                            <TimePair label={dayName(k)} value={s.days[k]} onChange={(v) => set({ days: { ...s.days, [k]: v } })} />
                            <button type="button" aria-label={L(`${dayBn(k)} আলাদা সময় বাদ`, `Remove ${dayName(k)} own hours`)} onClick={() => { const days = { ...s.days }; delete days[k]; set({ days }); }} className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-200"><X className="h-4 w-4" /></button>
                        </div>
                    ))}
                    {pickDay ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-muted">{L('কোন দিন?', 'Which day?')}</span>
                            {DAYS.filter((d) => !s.off.includes(d.key) && !own.includes(d.key)).map((d) => (
                                <button key={d.key} type="button" onClick={() => (set({ days: { ...s.days, [d.key]: { open: s.open, close: s.close } } }), setPickDay(false))} className="min-h-9 rounded-full bg-white px-3 text-sm ring-1 ring-line hover:bg-slate-50">+ {L(d.bn, DAY_EN[d.key])}</button>
                            ))}
                            <button type="button" onClick={() => setPickDay(false)} className="text-xs underline">{L('বাতিল', 'Cancel')}</button>
                        </div>
                    ) : (
                        <Button variant="link" size="sm" onClick={() => setPickDay(true)}><Plus className="h-4 w-4" /> {L('কোনো দিনে আলাদা সময়?', 'Different hours on a day?')}</Button>
                    )}
                </div>
            )}

            {/* 5 — holidays (Eid …): from / to */}
            <div className="space-y-2">
                <span className="block text-[13px] font-medium text-slate-700">{L('ছুটি বা বিশেষ দিন (ঈদ, পূজা, রোজার মাস …)', 'Holidays or special days (Eid, Puja, Ramadan …)')}</span>
                {upcoming.map((h) => (
                    <div key={`${h.from}-${h.to}`} className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm ring-1 ring-amber-200">
                        <span className="flex-1">{h.note ? `${h.note} · ` : ''}{dateBn(h.from, lang)}{h.to && h.to !== h.from ? ` – ${dateBn(h.to, lang)}` : ''} {h.open ? `${L('খোলা', 'Open')} ${timeBn(h.open)} – ${timeBn(h.close)}` : L('বন্ধ', 'Closed')}</span>
                        <button type="button" aria-label={L('ছুটি বাদ', 'Remove holiday')} onClick={() => set({ holidays: s.holidays.filter((x) => x !== h) })} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-amber-100"><X className="h-4 w-4" /></button>
                    </div>
                ))}
                {hol ? (
                    <div className="space-y-2 rounded-xl p-3 ring-1 ring-line">
                        <div className="grid grid-cols-2 gap-2">
                            <Field label={L('কবে থেকে', 'From')}><Input type="date" min={today} value={hol.from} onChange={(e) => setHol({ ...hol, from: e.target.value, to: hol.to && hol.to < e.target.value ? e.target.value : hol.to })} /></Field>
                            <Field label={L('কবে পর্যন্ত', 'To')}><Input type="date" min={hol.from || today} value={hol.to} onChange={(e) => setHol({ ...hol, to: e.target.value })} /></Field>
                        </div>
                        <Field label={L('কারণ (ঐচ্ছিক)', 'Reason (optional)')}><Input value={hol.note} onChange={(e) => setHol({ ...hol, note: e.target.value })} placeholder={L('যেমন: ঈদ', 'e.g. Eid')} /></Field>
                        {/* closed all day (usual) — or open a shorter time those days */}
                        <div className="flex flex-wrap gap-1.5">
                            {[[false, L('পুরো দিন বন্ধ', 'Closed all day')], [true, L('খোলা, তবে আলাদা সময়ে', 'Open, different hours')]].map(([v, t]) => (
                                <button key={t} type="button" aria-pressed={!!hol.special === v} onClick={() => setHol({ ...hol, special: v, open: hol.open || '10:00', close: hol.close || '14:00' })} className={cx('min-h-10 rounded-full px-3.5 text-sm ring-1', !!hol.special === v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{t}</button>
                            ))}
                        </div>
                        {hol.special && <TimePair label={L('ছুটির দিনে', 'On holiday')} value={{ open: hol.open, close: hol.close }} onChange={(v) => setHol({ ...hol, ...v })} />}
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={() => setHol(null)}>{L('বাতিল', 'Cancel')}</Button>
                            <Button disabled={!hol.from} onClick={() => (set({ holidays: [...(s.holidays || []), { from: hol.from, to: hol.to || hol.from, note: hol.note.trim(), ...(hol.special ? { open: hol.open, close: hol.close } : {}) }] }), setHol(null))}><Check className="h-4 w-4" /> {L('রাখুন', 'Save')}</Button>
                        </div>
                    </div>
                ) : (
                    <Button variant="outline" size="sm" onClick={() => setHol({ from: today, to: '', note: '' })}><Plus className="h-4 w-4" /> {L('ছুটি / বিশেষ দিন যোগ করুন', 'Add holiday / special day')}</Button>
                )}
            </div>

            {/* what patients see — right now */}
            <div className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-200">
                <b>{L('রোগী এখন দেখছেন:', 'Patients see now:')}</b> {openNow(s) ? L('এখন খোলা', 'Open now') : L('এখন বন্ধ', 'Closed now')}{todayText(s) && !why ? ` · ${L('আজ', 'Today')} ${todayText(s)}` : why ? ` · ${why.text}` : ''}
                <span className="block text-xs">{weekText(s)}{nextHoliday(s) && nextHoliday(s).from > today ? ` · ${L('সামনে', 'Next')} ${nextHoliday(s).open ? L('বিশেষ সময়', 'special hours') : L('ছুটি', 'holiday')}: ${dateBn(nextHoliday(s).from, lang)}` : ''}</span>
            </div>
        </div>
    );
}
