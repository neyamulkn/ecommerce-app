// আজ ও সামনের দিন (patient) — one day as a timeline, morning → night, for the person chosen in the family switcher.
// Big "আগের দিন / পরের দিন" buttons (no swipe — elderly users get lost), a 7-day strip with the day name + ✓ / ✗ under
// each day, and plain words for every dose: খেয়েছেন · খাননি · এখনো সময় হয়নি (past days without a tick ask once).
// Medicine ticks happen here too (today), past days can be corrected. Other portals keep the shared ui/DayPage.jsx.
// Real build: GET /patient/day?date=&member= (docs/backend/changes-2026-11-24.md §42).

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Check, ChevronLeft, ChevronRight, FileText, FlaskConical, Stethoscope, Syringe, Undo2, Video } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, PageHeader } from '../../ui/kit';
import { cx, doseText, lx } from '../../lib/format';
import { bnClock, dayKey, keyOfAt } from '../../ui/DayPage';
import { addDays, bnDigits, dosesFor, medLabel, slotOfTime, usePatient } from './common';

const PAST_DAYS = 60; // what the dose log keeps for a family to look back on
const NEXT_DAYS = 30; // further ahead nothing changes day to day
const noon = (d) => new Date(new Date(d).setHours(12, 0, 0, 0));
const WEEKDAY = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hm = (iso) => {
    const t = new Date(iso);
    return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
};

/** One dose in plain words: taken / not taken / not yet (+ an honest "not written" for past days nobody ticked). */
function doseState(d, offset, nowHm) {
    const s = d.log?.status;
    if (s === 'taken') return { key: 'taken', label: lx('খেয়েছেন', 'Taken'), tone: 'text-emerald-700 bg-emerald-50 ring-emerald-200' };
    if (s === 'missed' || s === 'skipped') return { key: 'missed', label: lx('খাননি', 'Not taken'), tone: 'text-rose-700 bg-rose-50 ring-rose-200', why: s === 'skipped' ? d.log.reason : null };
    if (offset > 0 || (offset === 0 && d.time > nowHm)) return { key: 'later', label: lx('এখনো সময় হয়নি', 'Not time yet'), tone: 'text-slate-600 bg-slate-50 ring-line' };
    if (offset === 0) return { key: 'due', label: lx('এখন খাওয়ার সময়', 'Time to take now'), tone: 'text-amber-800 bg-amber-50 ring-amber-200' };
    return { key: 'unknown', label: lx('লেখা হয়নি', 'Not marked'), tone: 'text-slate-600 bg-slate-50 ring-line' };
}

/** A day's mark for the 7-day strip: ✓ all taken · ✗ something not taken · ? not ticked · n/m today so far · – nothing to take. */
function dayMark(doses, offset) {
    if (!doses.length) return { mark: '–', tone: 'text-muted' };
    const taken = doses.filter((d) => d.log?.status === 'taken').length;
    const missed = doses.filter((d) => ['missed', 'skipped'].includes(d.log?.status)).length;
    if (offset > 0) return { mark: '', tone: '' };
    if (taken === doses.length) return { mark: '✓', tone: 'text-emerald-700' };
    if (missed) return { mark: '✗', tone: 'text-rose-600' };
    if (offset < 0) return { mark: '?', tone: 'text-slate-500' }; // nobody ticked — not the same as "not taken"
    return { mark: `${bnDigits(taken)}/${bnDigits(doses.length)}`, tone: 'text-slate-600' };
}

export default function PatientToday() {
    const st = useStore();
    const { pat_logDose, pat_undoDose, medicineById, L } = st;
    const pt = usePatient();
    const { active, doseList, memberName } = pt;
    const [offset, setOffset] = useState(0); // 0 = today, -1 = yesterday, +1 = tomorrow
    const [fixing, setFixing] = useState(null); // past dose being corrected
    if (!active) return null;

    const today = noon(new Date());
    const day = addDays(today, offset);
    const key = dayKey(day);
    const now = new Date();
    const nowHm = hm(now);
    const go = (n) => {
        setFixing(null);
        setOffset(Math.max(-PAST_DAYS, Math.min(NEXT_DAYS, n)));
    };
    const dosesOn = (d) => dosesFor(doseList, active.id, d, st.pat_doseLog, st.pat_timePrefs);
    const doses = dosesOn(day);

    // ---- everything on this day, one list by time ----
    const events = [];
    for (const a of (st.appointments || []).filter((x) => x.patientId === active.id && keyOfAt(x.at) === key && x.status !== 'cancelled')) {
        const doc = (st.doctors || []).find((x) => x.id === a.doctorId);
        events.push({ id: `ap-${a.id}`, time: hm(a.at), icon: a.mode === 'video' || a.mode === 'audio' ? Video : Stethoscope, text: L(`ডাক্তার দেখানো — ${doc?.name || 'ডাক্তার'}`, `Doctor visit — ${doc?.name || 'Doctor'}`), sub: a.status === 'done' ? L('দেখানো হয়েছে', 'Seen') : `${a.mode === 'video' ? L('ভিডিও কল', 'Video call') : a.mode === 'audio' ? L('অডিও কল', 'Audio call') : L('চেম্বারে', 'At chamber')}${a.serial ? L(` · সিরিয়াল ${bnDigits(a.serial)}`, ` · serial ${bnDigits(a.serial)}`) : ''}`, to: a.status === 'done' ? '/patient/rx' : '/patient/doctors?tab=appts', done: a.status === 'done' });
    }
    for (const b of (st.pat_labBookings || []).filter((x) => x.patientId === active.id && x.date === key)) {
        events.push({ id: `lb-${b.id}`, time: String(b.slot || '09:00').slice(0, 5), icon: FlaskConical, text: `${L('ল্যাব টেস্ট', 'Lab test')} — ${(b.tests || []).join(', ')}`, sub: `${b.slot ? bnClock(b.slot.replace('–', '-')) : ''}${b.home ? L(' · বাসা থেকে স্যাম্পল', ' · sample from home') : ''}`, to: '/patient/lab', done: b.status !== 'booked' });
    }
    for (const b of (st.pat_labBookings || []).filter((x) => x.patientId === active.id && x.readyAt && keyOfAt(x.readyAt) === key)) {
        events.push({ id: `rp-${b.id}`, time: hm(b.readyAt), icon: FileText, text: L('ল্যাব রিপোর্ট এসেছে', 'Lab report came'), sub: L('দেখুন বা ডাক্তারকে পাঠান', 'See it or send to doctor'), to: '/patient/lab', done: true });
    }
    for (const v of (st.pat_vaccines || []).filter((x) => x.patientId === active.id && x.due === key)) {
        events.push({ id: `vc-${v.id}`, time: '08:00', icon: Syringe, text: `${L('টিকার দিন', 'Vaccine day')} — ${v.name}`, sub: v.status === 'done' ? L('দেওয়া হয়েছে', 'Given') : L('কাছের ফার্মেসি / হাসপাতালে', 'At a nearby pharmacy / hospital'), to: '/patient/records', done: v.status === 'done' });
    }
    const times = [...new Set([...doses.map((d) => d.time), ...events.map((e) => e.time)])].sort();

    const strip = [-3, -2, -1, 0, 1, 2, 3].map((i) => offset + i).filter((o) => o >= -PAST_DAYS && o <= NEXT_DAYS);
    const title = day.toLocaleDateString(L('bn-BD', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' });
    const name = offset === 0 ? L('আজ', 'Today') : offset === -1 ? L('গতকাল', 'Yesterday') : offset === 1 ? L('আগামীকাল', 'Tomorrow') : null;
    const taken = doses.filter((d) => d.log?.status === 'taken').length;

    return (
        <div className="mx-auto max-w-2xl space-y-3 px-4 pb-24 pt-2">
            <PageHeader title="আজ ও সামনের দিন" en="Day by day" subtitle={`${memberName(active.id)} — ${L('ওষুধ, ডাক্তার, ল্যাব', 'medicine, doctor, lab')}`} />

            {/* day switch: two big buttons + where you are; "আজে ফিরুন" whenever you are elsewhere */}
            <Card className="p-3">
                <div className="flex items-center gap-2">
                    <Button variant="outline" className="min-h-12 shrink-0 px-3" disabled={offset <= -PAST_DAYS} onClick={() => go(offset - 1)} aria-label={L('আগের দিন', 'Previous day')}>
                        <ChevronLeft className="h-5 w-5" /> <span className="hidden sm:inline">{L('আগের দিন', 'Previous day')}</span>
                    </Button>
                    <div className="min-w-0 flex-1 text-center">
                        {name && <div className="text-lg font-semibold leading-tight">{name}</div>}
                        <div className={cx('truncate', name ? 'text-sm text-muted' : 'text-lg font-semibold')}>{title}</div>
                    </div>
                    <Button variant="outline" className="min-h-12 shrink-0 px-3" disabled={offset >= NEXT_DAYS} onClick={() => go(offset + 1)} aria-label={L('পরের দিন', 'Next day')}>
                        <span className="hidden sm:inline">{L('পরের দিন', 'Next day')}</span> <ChevronRight className="h-5 w-5" />
                    </Button>
                </div>
                {/* 7 days: the day name and ✓ / ✗ in words-and-marks, never colour alone */}
                <div className="mt-3 grid grid-cols-7 gap-1">
                    {strip.map((o) => {
                        const d = addDays(today, o);
                        const m = dayMark(dosesOn(d), o);
                        return (
                            <button key={o} type="button" onClick={() => go(o)} aria-pressed={o === offset} aria-label={d.toLocaleDateString(L('bn-BD', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' })} className={cx('flex min-h-14 flex-col items-center justify-center rounded-xl text-xs ring-1', o === offset ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                <span className="font-medium">{o === 0 ? L('আজ', 'Today') : L(WEEKDAY[d.getDay()], WEEKDAY_EN[d.getDay()])}</span>
                                <span className={cx('text-[13px] font-semibold', o === offset ? 'text-white' : m.tone)}>{m.mark || bnDigits(d.getDate())}</span>
                            </button>
                        );
                    })}
                </div>
                <p className="mt-1.5 text-center text-xs text-muted">{L('✓ সব খেয়েছেন · ✗ বাদ গেছে · ? লেখা হয়নি', '✓ all taken · ✗ missed · ? not marked')}</p>
                {offset !== 0 && (
                    <button type="button" onClick={() => go(0)} className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-medium text-brand-700">
                        <CalendarDays className="h-4 w-4" /> {L('আজে ফিরুন', 'Back to today')}
                    </button>
                )}
            </Card>

            {doses.length > 0 && offset <= 0 && (
                <p className="px-1 text-sm text-slate-700">
                    {offset === 0 ? L('আজ', 'Today') : L('এই দিনে', 'This day')} {L(`${bnDigits(doses.length)} বারের মধ্যে`, `out of ${bnDigits(doses.length)} times,`)} <b>{L(`${bnDigits(taken)} বার খেয়েছেন`, `taken ${bnDigits(taken)} times`)}</b>
                </p>
            )}

            {!times.length ? (
                <Card className="p-5 text-center text-sm text-muted">{L('এই দিনে ওষুধ, ডাক্তার বা ল্যাব কিছু নেই।', 'No medicine, doctor or lab on this day.')}</Card>
            ) : (
                <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[1.4rem] before:top-2 before:w-px before:bg-line">
                    {times.map((t) => {
                        const ds = doses.filter((d) => d.time === t);
                        const es = events.filter((e) => e.time === t);
                        return (
                            <li key={t} className="relative flex gap-3">
                                <div className="z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-lg ring-1 ring-line" aria-hidden="true">
                                    {slotOfTime(t).icon}
                                </div>
                                <div className="min-w-0 flex-1 space-y-2">
                                    <div className="pt-2.5 text-sm font-semibold">{bnClock(t)}</div>
                                    {ds.map((d) => {
                                        const s = doseState(d, offset, nowHm);
                                        const canTick = offset === 0 && s.key === 'due'; // later doses: the button comes when it is time
                                        const fix = fixing === d.key;
                                        return (
                                            <Card key={d.key} className="p-3">
                                                <div className="flex items-start gap-2">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="font-semibold">{medLabel(d.item, medicineById)}</div>
                                                        <div className="text-[13px] text-muted">
                                                            {doseText(d.item.dose)} · {d.item.timing}
                                                        </div>
                                                        {s.why && <div className="text-xs text-muted">{L('কারণ', 'Reason')}: {s.why}</div>}
                                                    </div>
                                                    <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ring-1', s.tone)}>{s.label}</span>
                                                </div>
                                                {canTick && (
                                                    <Button className="mt-2 w-full" onClick={() => pat_logDose(d.key, 'taken')}>
                                                        <Check className="h-4 w-4" /> {L('খেয়েছি', 'Taken')}
                                                    </Button>
                                                )}
                                                {/* past day nobody ticked: ask once, two plain answers */}
                                                {offset < 0 && s.key === 'unknown' && (
                                                    <div className="mt-2 flex gap-2">
                                                        <Button variant="outline" className="flex-1" onClick={() => pat_logDose(d.key, 'taken')}>{L('খেয়েছিলাম', 'I took it')}</Button>
                                                        <Button variant="outline" className="flex-1" onClick={() => pat_logDose(d.key, 'missed')}>{L('খাইনি', 'I did not take it')}</Button>
                                                    </div>
                                                )}
                                                {offset <= 0 && (s.key === 'taken' || s.key === 'missed') &&
                                                    (fix ? (
                                                        <div className="mt-2 flex gap-2">
                                                            <Button variant="outline" className="flex-1" onClick={() => (pat_logDose(d.key, s.key === 'taken' ? 'missed' : 'taken'), setFixing(null))}>
                                                                {s.key === 'taken' ? L('আসলে খাইনি', 'Actually not taken') : L('আসলে খেয়েছিলাম', 'Actually I took it')}
                                                            </Button>
                                                            <Button variant="ghost" className="shrink-0" onClick={() => (pat_undoDose(d.key), setFixing(null))}>
                                                                <Undo2 className="h-4 w-4" /> {L('মুছুন', 'Clear')}
                                                            </Button>
                                                        </div>
                                                    ) : (
                                                        <button type="button" onClick={() => setFixing(d.key)} className="mt-1 min-h-11 text-sm text-muted underline">
                                                            {L('ভুল হয়েছে? ঠিক করুন', 'Mistake? Fix it')}
                                                        </button>
                                                    ))}
                                            </Card>
                                        );
                                    })}
                                    {es.map((e) => (
                                        <Link key={e.id} to={e.to} className="flex min-h-14 items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line active:bg-slate-50">
                                            <e.icon className={cx('h-5 w-5 shrink-0', e.done ? 'text-emerald-600' : 'text-brand-700')} />
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm font-medium">{e.text}</span>
                                                {e.sub && <span className="block truncate text-xs text-muted">{e.sub}</span>}
                                            </span>
                                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                        </Link>
                                    ))}
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}
        </div>
    );
}
