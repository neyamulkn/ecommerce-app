// কখন? — day strip + time grid (সময় ধরে) or one serial line (সিরিয়াল), straight from the doctor's chamber settings
// (lib/booking.js). Booked times stay visible but crossed out (like bus seats), full days say "ভর্তি", leave days "ছুটি",
// and a sensible time is always pre-selected, so most bookings need no tap here at all.
// Shared by every booker (pharmacy booking screen, patient app, সময় বদল) — so all of them see the same free times.

import { useState } from 'react';
import { Zap, CalendarX2 } from 'lucide-react';
import { bookingDays, dayPlan, serialArrive, partOfDay, isOnline, whenText } from '../lib/booking';
import { cx, fmtTime, digits, lx } from '../lib/format';

const WD = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const nowIso = () => new Date(Date.now() + 10 * 60e3).toISOString();
const dayKey = (iso) => new Date(iso).toDateString();

function firstFor(day, nowOk) {
    if (!day || day.leave || !day.free) return nowOk && day?.offset === 0 ? { kind: 'now', iso: nowIso(), day: day.date } : null;
    if (nowOk && day.offset === 0) return { kind: 'now', iso: nowIso(), day: day.date };
    if (day.mode === 'serial') return { kind: 'serial', iso: serialArrive(day), day: day.date, serial: day.serial };
    const s = day.slots.find((x) => !x.taken);
    return s ? { kind: 'slot', iso: s.iso, day: day.date } : null;
}

/**
 * The booking time for one doctor + chamber: [when, setPick, days, nowOk]. `when` is the pick if it is still valid,
 * otherwise the first sensible time (এখনই when the doctor is online now, else the first free slot / serial).
 * opts: { allowNow, skipId (the booking being moved) }.
 */
export function useWhen(doc, chamber, appointments, { allowNow = true, skipId } = {}) {
    const [pick, setPick] = useState(null);
    const days = bookingDays(doc, chamber, appointments, { skipId });
    const nowOk = !!(allowNow && doc?.availableNow && isOnline(chamber));
    const valid = (() => {
        if (!pick) return null;
        if (pick.kind === 'now') return nowOk ? { ...pick, iso: nowIso() } : null;
        const day = days.find((d) => dayKey(d.date) === dayKey(pick.day));
        if (!day || day.leave) return null;
        if (pick.kind === 'serial') return day.mode === 'serial' && day.left > 0 ? { ...pick, iso: serialArrive(day), serial: day.serial } : null;
        return day.mode === 'slot' && day.slots.some((x) => x.iso === pick.iso && !x.taken) ? pick : null;
    })();
    const when = valid || days.reduce((found, d) => found || firstFor(d, nowOk), null);
    return [when, setPick, days, nowOk];
}

/** Is this exact time still free right now? (two counters booking the same slot — the second one gets told) */
export function stillFree(doc, chamber, appointments, when) {
    if (!when || when.kind === 'now') return true;
    const day = dayPlan(doc, chamber, when.day, appointments);
    if (when.kind === 'serial') return day.mode === 'serial' && day.left > 0;
    return day.mode === 'slot' && day.slots.some((x) => x.iso === when.iso && !x.taken);
}

export default function WhenPicker({ days, when, onPick, nowOk }) {
    if (!days.length && !nowOk)
        return (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <CalendarX2 className="mt-0.5 h-5 w-5 shrink-0" /> {lx('এই ডাক্তার সামনের দিনগুলোতে এখানে বসছেন না — অন্য ডাক্তার বা অন্যভাবে (ভিডিও/লিখিত) দেখুন।', 'This doctor does not sit here in the coming days — try another doctor or another way (video/written).')}
            </div>
        );
    const selDay = when ? days.find((d) => dayKey(d.date) === dayKey(when.day || when.iso)) || days[0] : days[0];
    const groups = selDay?.mode === 'slot' ? selDay.slots.reduce((m, s) => ({ ...m, [partOfDay(s.iso)]: [...(m[partOfDay(s.iso)] || []), s] }), {}) : {};
    return (
        <div className="space-y-3" data-tour="care-book-when">
            {/* Day strip — only days the doctor sits, up to how far ahead the doctor allows. */}
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="listbox" aria-label={lx('দিন', 'Day')}>
                {days.map((d) => {
                    const on = selDay && dayKey(d.date) === dayKey(selDay.date);
                    const off = d.leave || !d.free;
                    const dt = new Date(d.date);
                    return (
                        <button
                            key={d.date}
                            type="button"
                            role="option"
                            aria-selected={on}
                            disabled={off && !(nowOk && d.offset === 0)}
                            onClick={() => onPick(firstFor(d, nowOk) || { kind: 'day', day: d.date })}
                            className={cx(
                                'flex min-h-16 min-w-[4.5rem] shrink-0 flex-col items-center justify-center rounded-2xl px-2 text-xs ring-1 transition',
                                on ? 'bg-brand-700 text-white ring-brand-700' : off ? 'bg-slate-50 text-slate-400 ring-line' : 'bg-white ring-line hover:ring-brand-500',
                            )}
                        >
                            <span className="font-semibold">{d.offset === 0 ? lx('আজ', 'Today') : d.offset === 1 ? lx('কাল', 'Tomorrow') : lx(WD[dt.getDay()], WD_EN[dt.getDay()])}</span>
                            <span className="text-[11px] opacity-80">{digits(dt.getDate())}</span>
                            <span className={cx('mt-0.5 text-[10px] font-medium', on ? 'text-white' : d.leave ? 'text-rose-600' : off ? 'text-slate-400' : 'text-emerald-700')}>
                                {d.leave ? lx('ছুটি', 'Off') : !d.free ? lx('ভর্তি', 'Full') : d.mode === 'serial' ? `${digits(d.left)} ${lx('সিরিয়াল', 'serials')}` : `${digits(d.free)} ${lx('খালি', 'free')}`}
                            </span>
                        </button>
                    );
                })}
            </div>

            {nowOk && selDay?.offset === 0 && (
                <button
                    type="button"
                    aria-pressed={when?.kind === 'now'}
                    onClick={() => onPick({ kind: 'now', iso: nowIso(), day: selDay.date })}
                    className={cx('flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold ring-1', when?.kind === 'now' ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-emerald-50 text-emerald-800 ring-emerald-200')}
                >
                    <Zap className="h-4 w-4" /> {lx('এখনই — ডাক্তার এখন অনলাইনে (১০ মিনিটে)', 'Now — the doctor is online (in 10 minutes)')}
                </button>
            )}

            {selDay?.mode === 'serial' && !selDay.leave && (
                <div className={cx('rounded-2xl p-3 text-sm ring-1', selDay.left ? 'bg-brand-50 ring-brand-200' : 'bg-slate-50 ring-line')}>
                    {selDay.left ? (
                        <>
                            <div className="font-semibold text-ink">
                                {lx(`${fmtTime(selDay.start)} থেকে · সিরিয়াল হবে ${digits(selDay.serial)} নম্বর`, `From ${fmtTime(selDay.start)} · your serial will be no. ${selDay.serial}`)}
                            </div>
                            <div className="mt-0.5 text-xs text-muted">
                                {lx(`এই দিনের সীমা ${digits(selDay.max)} জন · আর ${digits(selDay.left)}টা খালি · সময় ধরে নয় — সিরিয়াল ধরে দেখবেন`, `Limit ${selDay.max} patients this day · ${selDay.left} left · seen by serial, not by time`)}
                            </div>
                        </>
                    ) : (
                        <div className="text-muted">{selDay.closed ? lx('আজকের বসা শেষ হয়ে গেছে', "Today's sitting has ended") : lx('এই দিনের সব সিরিয়াল ভর্তি', 'All serials for this day are full')} — {lx('অন্য দিন বাছুন।', 'pick another day.')}</div>
                    )}
                </div>
            )}

            {selDay?.mode === 'slot' && !selDay.leave && (
                <div className="space-y-2">
                    {Object.entries(groups).map(([part, list]) => (
                        <div key={part}>
                            <div className="mb-1 text-[11px] font-medium text-muted">{part}</div>
                            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                                {list.map((s) => {
                                    const on = when?.kind === 'slot' && when.iso === s.iso;
                                    return (
                                        <button
                                            key={s.iso}
                                            type="button"
                                            disabled={s.taken}
                                            aria-pressed={on}
                                            aria-label={s.taken ? `${fmtTime(s.iso)} — ${lx('বুক হয়ে গেছে', 'booked')}` : fmtTime(s.iso)}
                                            onClick={() => onPick({ kind: 'slot', iso: s.iso, day: selDay.date })}
                                            className={cx(
                                                'min-h-11 rounded-xl text-sm ring-1 tabular-nums',
                                                s.taken ? 'cursor-not-allowed bg-slate-100 text-slate-400 line-through ring-transparent' : on ? 'bg-brand-700 font-semibold text-white ring-brand-700' : 'bg-white ring-line hover:ring-brand-500',
                                            )}
                                        >
                                            {fmtTime(s.iso).replace(/^\S+\s/, '')}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                    {!selDay.slots.length && <p className="text-sm text-muted">{lx('এই দিনে আর সময় খালি নেই — অন্য দিন বাছুন।', 'No free time left this day — pick another day.')}</p>}
                    <p className="text-[11px] text-muted">{lx('কাটা সময় = আগেই বুক হয়ে গেছে।', 'Crossed-out times = already booked.')}{when?.kind === 'slot' ? ` ${lx('বাছা', 'Picked')}: ${whenText(when.iso)}` : ''}</p>
                </div>
            )}
        </div>
    );
}
