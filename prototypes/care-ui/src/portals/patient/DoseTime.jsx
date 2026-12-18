// Reminder time, the patient's way (owner 2026-11-26):
//   DoseTimeSheet — change one dose's time with chips (no typing), optionally the whole part of the day at once
//   RoutineAsk    — asked once: when do you eat / sleep → every "খাবারের আগে / পরে" dose follows it
//   RxStartAsk    — "কবে থেকে খাওয়া শুরু করলেন?" when the app has not seen the purchase
//   AutoTakenCard — setting: no tick 2 h after the time → "✓ ধরে নেওয়া" (people who take daily but forget to tick)
//   CatchUpCard   — next time the app opens: "গতকাল ৩টা ডোজে টিক দেননি — খেয়েছিলেন?" (one tap for all)
//   PastDoseSheet — any dose of the last 7 days can be changed later ("পরে দেওয়া")
//   DoseAlert     — the reminder itself, on any page: খেয়েছি · ৩০ মি. পরে · বন্ধ
// The doctor's instruction (dose, days, before / after food) never changes — only when the phone reminds.
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlarmClock, Bell, Check, ShoppingBag, X } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, CheckRow, Input } from '../../ui/kit';
import { cx, fmtDate, lx } from '../../lib/format';
import { BuySheet } from './CarePlan';
import { shouldBeOut } from '../../lib/carePlan';
import { DEFAULT_ROUTINE, ME, PtModal, Toggle, addDays, bnDigits, dateKey, dayNameBn, dosesFor, medLabel, rxStart, slotOfTime, time12, usePatient } from './common';

const toMin = (hhmm) => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return h * 60 + m;
};
const addMin = (hhmm, d) => {
    const t = (((toMin(hhmm) + d) % 1440) + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
const minsBn = (d) => {
    const a = Math.abs(d);
    const txt = a % 60 === 0 ? lx(`${bnDigits(a / 60)} ঘণ্টা`, `${bnDigits(a / 60)} h`) : a > 60 ? lx(`${bnDigits(Math.floor(a / 60))} ঘণ্টা ${bnDigits(a % 60)} মি.`, `${bnDigits(Math.floor(a / 60))} h ${bnDigits(a % 60)} min`) : lx(`${bnDigits(a)} মি.`, `${bnDigits(a)} min`);
    return `${txt} ${d < 0 ? lx('আগে', 'earlier') : lx('পরে', 'later')}`;
};
// English for the slot words of mock/slices/patient.js slotOf (Bangla only there)
const SLOT_EN = { morning: 'Morning', noon: 'Midday', evening: 'Afternoon', night: 'Night' };
const slotName = (slot) => lx(slot.bn, SLOT_EN[slot.key] || slot.bn);
// common times for each part of the day — one tap, no clock typing
const SLOT_TIMES = {
    morning: ['06:00', '07:00', '08:00', '09:00', '10:00'],
    noon: ['12:00', '13:00', '14:00', '15:00'],
    evening: ['16:00', '17:00', '18:00'],
    night: ['20:00', '21:00', '22:00', '23:00'],
};

function Chip({ on, onClick, children }) {
    return (
        <button type="button" aria-pressed={on} onClick={onClick} className={cx('h-11 rounded-full px-3.5 text-[15px] ring-1', on ? 'bg-brand-700 font-semibold text-white ring-brand-700' : 'bg-white ring-line')}>
            {children}
        </button>
    );
}

/** One dose's reminder time. dose = a row from dosesFor (key, timeKey, slotKey, time, orig, auto, own, item, rx). */
export function DoseTimeSheet({ dose, onClose }) {
    const st = useStore();
    const { medicineById, pat_setTimePrefs, L } = st;
    const { doseList } = usePatient();
    const [t, setT] = useState(dose?.time || '08:00');
    const [other, setOther] = useState(false);
    const slot = slotOfTime(dose?.orig || '08:00');
    // the same person's other medicines in this part of the day (today) — "সকালের সব একসাথে"
    const mates = dose ? dosesFor(doseList, dose.rx.patientId, new Date(), st.pat_doseLog, st.pat_timePrefs).filter((x) => x.key !== dose.key && slotOfTime(x.orig).key === slot.key) : [];
    const [all, setAll] = useState(mates.length > 0);
    if (!dose) return null;
    const name = medLabel(dose.item, medicineById);
    const delta = toMin(t) - toMin(dose.time);
    const save = () => {
        const map = { [dose.timeKey]: t === dose.auto ? null : t };
        const drop = [dose.slotKey];
        if (all)
            mates.forEach((m) => {
                const nt = addMin(m.time, delta);
                map[m.timeKey] = nt === m.auto ? null : nt;
                drop.push(m.slotKey);
            });
        pat_setTimePrefs(map, drop);
        onClose();
    };
    const reset = () => {
        const map = { [dose.timeKey]: null };
        const drop = [dose.slotKey];
        if (all) mates.forEach((m) => ((map[m.timeKey] = null), drop.push(m.slotKey)));
        pat_setTimePrefs(map, drop);
        onClose();
    };
    return (
        <PtModal
            open
            onClose={onClose}
            title={L('কখন মনে করাবো', 'When to remind')}
            footer={
                <div className="grid w-full grid-cols-2 gap-2">
                    <Button variant="outline" onClick={onClose}>
                        {L('বাতিল', 'Cancel')}
                    </Button>
                    <Button onClick={save} disabled={t === dose.time && !(all && delta)}>
                        {L('সেভ করুন', 'Save')}
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <div>
                    <div className="text-lg font-semibold">{name}</div>
                    <div className="text-sm text-slate-600">
                        {L('ডাক্তার', 'Doctor')}: {slot.icon} {time12(dose.orig)} · {dose.item.timing}
                    </div>
                </div>
                <div className="rounded-2xl bg-brand-50 p-3 text-center ring-1 ring-brand-200">
                    <div className="text-xs text-brand-900">{L('প্রতিদিন মনে করাবো', 'Remind every day')}</div>
                    <div className="text-3xl font-bold tabular-nums text-brand-900">{time12(t)}</div>
                    {t !== dose.time && <div className="text-sm text-brand-900">{L('আগে ছিল', 'Was')} {time12(dose.time)} — {minsBn(delta)}</div>}
                </div>
                <div className="flex flex-wrap gap-2">
                    {[-30, 30, 60].map((d) => (
                        <Chip key={d} on={false} onClick={() => setT(addMin(t, d))}>
                            {d < 0 ? '−' : '+'} {minsBn(d).replace(/ (আগে|পরে|earlier|later)$/, '')}
                        </Chip>
                    ))}
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L(`${slot.bn}ের সময়`, `${slotName(slot)} times`)}</div>
                    <div className="flex flex-wrap gap-2">
                        {SLOT_TIMES[slot.key].map((x) => (
                            <Chip key={x} on={t === x} onClick={() => setT(x)}>
                                {time12(x)}
                            </Chip>
                        ))}
                        <Chip on={other} onClick={() => setOther((v) => !v)}>
                            {L('অন্য সময়', 'Other time')}
                        </Chip>
                    </div>
                    {other && <Input type="time" className="mt-2" value={t} onChange={(e) => e.target.value && setT(e.target.value)} />}
                </div>
                {mates.length > 0 && (
                    <CheckRow
                        checked={all}
                        onChange={setAll}
                        label={L(`${slot.bn}ের বাকি ${bnDigits(mates.length)}টা ওষুধও একসাথে সরান`, `Also move the other ${bnDigits(mates.length)} ${slotName(slot).toLowerCase()} medicines`)}
                        hint={mates.map((m) => `${medLabel(m.item, medicineById)} ${time12(all && delta ? addMin(m.time, delta) : m.time)}`).join(' · ')}
                        className="ring-1 ring-line"
                    />
                )}
                {dose.own && (
                    <Button variant="link" onClick={reset}>
                        {L('আগের সময়ে ফিরুন', 'Back to the earlier time')} ({time12(dose.auto)})
                    </Button>
                )}
                <p className="text-xs text-muted">{L('শুধু ফোনে মনে করানোর সময় বদলায় — ডোজ, কত দিন, খাবারের আগে / পরে ডাক্তারের মতোই থাকে।', 'Only the phone reminder time changes — dose, days and before/after food stay as the doctor said.')}</p>
            </div>
        </PtModal>
    );
}

const ROUTINE_ROWS = [
    ['breakfast', 'সকালের নাস্তা', ['07:00', '08:00', '09:00', '10:00'], 'Breakfast'],
    ['lunch', 'দুপুরের খাবার', ['13:00', '13:30', '14:00', '15:00'], 'Lunch'],
    ['dinner', 'রাতের খাবার', ['20:00', '21:00', '22:00', '23:00'], 'Dinner'],
    ['sleep', 'ঘুমাতে যাই', ['22:00', '23:00', '00:00', '01:00'], 'Bedtime'],
];

/** Asked once (until answered): meal + sleep times as chips → routine on. Shows only to someone with prescription doses. */
export function RoutineAsk({ className = '', force = false }) {
    const st = useStore();
    const { pat_setRoutine, notify, L } = st;
    const { doseList, ids } = usePatient();
    const [r, setR] = useState(DEFAULT_ROUTINE);
    if (!force && !routineAskNeeded(st, doseList, ids)) return null;
    if (force && st.pat_timePrefs?.__routine) return null;
    return (
        <Card className={cx('space-y-3 p-4', className)}>
            <div className="flex items-start gap-3">
                <AlarmClock className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                <div>
                    <div className="text-[15px] font-semibold">{L('আপনি কখন খান, কখন ঘুমান?', 'When do you eat and sleep?')}</div>
                    <p className="text-sm text-slate-600">{L('একবার বলুন — “খাবারের আগে / পরে” সব ওষুধ সেই হিসাবে মনে করাবো।', 'Tell us once — all “before / after food” medicines will be reminded by that.')}</p>
                </div>
            </div>
            {ROUTINE_ROWS.map(([k, lBn, opts, lEn]) => { const l = L(lBn, lEn); return (
                <div key={k}>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{l}</div>
                    <div className="flex flex-wrap gap-1.5">
                        {opts.map((x) => (
                            <Chip key={x} on={r[k] === x} onClick={() => setR((v) => ({ ...v, [k]: x }))}>
                                {time12(x)}
                            </Chip>
                        ))}
                    </div>
                </div>
            ); })}
            <div className="grid gap-2">
                <Button size="lg" onClick={() => (pat_setRoutine({ ...r, on: true }), notify(L('ঠিক আছে — এখন থেকে আপনার খাওয়া-ঘুমের সময় ধরে মনে করাবো', 'OK — from now on reminders follow your meal and sleep times')))}>
                    {L('ঠিক আছে — এভাবে মনে করাও', 'OK — remind me this way')}
                </Button>
                <Button variant="ghost" onClick={() => pat_setRoutine({ on: false })}>
                    {L('ডাক্তারের দেওয়া সময়ই রাখুন', 'Keep the doctor’s times')}
                </Button>
            </div>
            <p className="text-xs text-muted">{L('পরে বদলাতে: রিমাইন্ডার → সেটিং', 'To change later: Reminders → Settings')}</p>
        </Card>
    );
}

/** "কবে থেকে খাওয়া শুরু করলেন?" — the course counts from that day. Hidden once the app saw the purchase. */
export function RxStartAsk({ rxId }) {
    const st = useStore();
    const { pat_setRxStart, L } = st;
    const { rxList } = usePatient();
    const rx = rxList.find((r) => r.id === rxId);
    if (!rx || !rx.issuedAt || !rx.items?.some((i) => i.schedule?.length)) return null;
    const today = dateKey();
    const issued = dateKey(new Date(rx.issuedAt));
    if (rx.startBy === 'buy' || (rx.boughtAt && rx.startBy !== 'patient'))
        return (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                <ShoppingBag className="h-4 w-4 shrink-0" /> {L(`${fmtDate(rx.boughtAt)}-এ কেনা — কোর্স ${fmtDate(rxStart(rx))} থেকে গোনা হচ্ছে`, `Bought on ${fmtDate(rx.boughtAt)} — the course counts from ${fmtDate(rxStart(rx))}`)}
            </p>
        );
    const picks = [
        [issued, L(`প্রেসক্রিপশনের দিন (${fmtDate(rx.issuedAt)})`, `Prescription day (${fmtDate(rx.issuedAt)})`)],
        ...(dateKey(addDays(new Date(), -1)) > issued ? [[dateKey(addDays(new Date(), -1)), L('গতকাল', 'Yesterday')]] : []),
        ...(today > issued ? [[today, L('আজ', 'Today')]] : []),
        ['notyet', L('এখনো কিনিনি', 'Not bought yet')],
    ];
    const cur = rx.startedAt || null;
    return (
        <div className={cx('space-y-2 rounded-xl p-3 ring-1', cur === 'notyet' ? 'bg-amber-50 ring-amber-200' : 'bg-slate-50 ring-line')}>
            <div className="text-sm font-semibold">{cur === 'notyet' ? L('এখনো কেনা হয়নি — রিমাইন্ডার বন্ধ আছে', 'Not bought yet — reminders are off') : L('কবে থেকে খাওয়া শুরু করলেন?', 'When did you start taking it?')}</div>
            <div className="flex flex-wrap gap-1.5">
                {picks.map(([v, l]) => (
                    <Chip key={v} on={(cur || issued) === v} onClick={() => pat_setRxStart(rx.id, v === issued ? null : v)}>
                        {l}
                    </Chip>
                ))}
            </div>
            <p className="text-xs text-muted">{L('অ্যাপের দোকান থেকে কিনলে নিজে থেকেই বসে যায়। কোর্স সেই দিন থেকে গোনা হবে।', 'If you buy from a shop on the app, it is set by itself. The course counts from that day.')}</p>
        </div>
    );
}

/** Setting, per person: "টিক না দিলে খেয়েছি ধরে নাও". Off by default; from the day it is turned on. */
export function AutoTakenCard({ memberId }) {
    const st = useStore();
    const { memberName } = usePatient();
    const on = !!st.pat_timePrefs?.__autoTaken?.[memberId];
    const who = memberId === ME ? '' : `${memberName(memberId)} — `;
    return (
        <Card className="p-4">
            <div className="flex min-h-11 items-center gap-3">
                <Check className="h-5 w-5 shrink-0 text-brand-700" />
                <div className="min-w-0 flex-1 text-[15px] font-medium">{who}{st.L('টিক না দিলে “খেয়েছি” ধরে নাও', 'If not ticked, count it as “taken”')}</div>
                <Toggle checked={on} onChange={(v) => st.pat_setAutoTaken(memberId, v)} label={st.L('টিক না দিলে খেয়েছি ধরে নাও', 'If not ticked, count it as taken')} />
            </div>
            <p className="mt-1 text-xs text-muted">{st.L('রোজ খান কিন্তু টিক দিতে ভুলে যান? চালু রাখলে ওষুধের সময়ের ২ ঘণ্টা পরেও কিছু না চাপলে হালকা “✓ ধরে নেওয়া” হবে — ডাক্তার দেখবেন আপনি নিজে নিশ্চিত করেননি। ভুল হলে “আগের দিনগুলো” থেকে বদলান।', 'Take it daily but forget to tick? If on, 2 hours after the medicine time with no tap, a light “✓ counted” is shown — the doctor sees you did not confirm it yourself. If wrong, change it from “Earlier days”.')}</p>
        </Card>
    );
}

/** Unticked doses of the last 3 days (not today) for one person → one tap for all, or pick the missed ones. */
/** Unticked doses of the last 3 days (not today) for one person — the catch-up card shows these. */
export function catchUpOpen(st, doseList, memberId) {
    const seen = st.pat_reminderPrefs?.catchupSeen?.[memberId] || '';
    return [1, 2, 3]
        .map((i) => addDays(new Date(), -i))
        .flatMap((d) => dosesFor(doseList, memberId, d, st.pat_doseLog, st.pat_timePrefs).filter((x) => !x.log).map((x) => ({ ...x, day: d })))
        .filter((x) => dateKey(x.day) > seen);
}
/** The routine question is due: never answered, and someone has prescription doses. */
export const routineAskNeeded = (st, doseList, ids) => !st.pat_timePrefs?.__routine && doseList.some((x) => !x.manual && ids.includes(x.patientId) && x.items.some((i) => i.schedule?.length));

export function CatchUpCard({ memberId, className = '' }) {
    const st = useStore();
    const navigate = useNavigate();
    const { doseList, memberName } = usePatient();
    const { medicineById } = st;
    const days = [1, 2, 3].map((i) => addDays(new Date(), -i));
    const open = catchUpOpen(st, doseList, memberId);
    if (!open.length) return null;
    const auto = !!st.pat_timePrefs?.__autoTaken?.[memberId];
    const dayBn = (d) => (dateKey(d) === dateKey(addDays(new Date(), -1)) ? st.L('গতকাল', 'Yesterday') : dateKey(d) === dateKey(addDays(new Date(), -2)) ? st.L('পরশু', '2 days ago') : st.L(dayNameBn(d) + 'বার', dayNameBn(d)));
    const dayList = [...new Set(open.map((x) => dayBn(x.day)))];
    const who = memberId === ME ? '' : st.L(`${memberName(memberId)}-এর `, `${memberName(memberId)}: `);
    return (
        <Card className={cx('space-y-3 border-amber-200 bg-amber-50/60 p-4', className)}>
            <div>
                <div className="text-[15px] font-semibold">
                    {dayList.length > 2 ? st.L(`গত ${bnDigits(dayList.length)} দিনে`, `In the last ${bnDigits(dayList.length)} days`) : dayList.join(st.L(' ও ', ' and '))} {who}{st.L(`${bnDigits(open.length)}টা ওষুধে টিক দেওয়া হয়নি — খেয়েছিলেন?`, `${bnDigits(open.length)} medicines not ticked — did you take them?`)}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                    {open.slice(0, 4).map((x) => `${dayBn(x.day)} ${slotName(slotOfTime(x.time))} · ${medLabel(x.item, medicineById)}`).join(' — ')}
                    {open.length > 4 ? st.L(` — আরও ${bnDigits(open.length - 4)}টা`, ` — ${bnDigits(open.length - 4)} more`) : ''}
                </p>
            </div>
            <div className="grid gap-2">
                <Button size="lg" onClick={() => st.pat_logDoses(open.map((x) => x.key), 'taken')}>
                    <Check className="h-5 w-5" /> {st.L('হ্যাঁ, সব খেয়েছি', 'Yes, took them all')}
                </Button>
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => navigate('/patient/reminders?tab=history')}>
                        {st.L('কয়েকটা বাদ গেছে', 'Missed some')}
                    </Button>
                    <Button variant="outline" onClick={() => st.pat_catchupSeen(memberId, dateKey(days[0]))}>
                        {st.L('মনে নেই', 'Don’t remember')}
                    </Button>
                </div>
            </div>
            {!auto && open.length >= 3 && (
                <div className="flex items-center gap-2 border-t border-amber-200 pt-3 text-sm">
                    <span className="min-w-0 flex-1">{st.L('রোজ খান কিন্তু টিক দিতে ভুলে যান?', 'Take it daily but forget to tick?')}</span>
                    <Button size="sm" variant="soft" onClick={() => st.pat_setAutoTaken(memberId, true)}>
                        {st.L('টিক না দিলে খেয়েছি ধরো', 'Count untick as taken')}
                    </Button>
                </div>
            )}
        </Card>
    );
}

const PAST = [
    ['taken', 'খেয়েছিলাম', 'bg-emerald-600 text-white', 'I took it'],
    ['missed', 'খাইনি', 'bg-white text-rose-700 ring-1 ring-rose-200', 'I did not take it'],
    ['skipped', 'বাদ দিয়েছিলাম', 'bg-white ring-1 ring-line', 'I skipped it'],
];
/** One dose of an earlier day — change it any time in the last 7 days ("মনে নেই" = back to unconfirmed). */
export function PastDoseSheet({ dose, day, onClose }) {
    const st = useStore();
    if (!dose) return null;
    const name = medLabel(dose.item, st.medicineById);
    const sv = dose.log?.status;
    const set = (status) => (status ? st.pat_logDose(dose.key, status) : st.pat_undoDose(dose.key), onClose());
    return (
        <PtModal open onClose={onClose} title={name}>
            <div className="space-y-3">
                <p className="text-[15px]">
                    {dateKey(day) === dateKey(new Date()) ? st.L('আজ', 'Today') : `${dayNameBn(day)}, ${fmtDate(day)}`} · {slotOfTime(dose.time).icon} {time12(dose.time)}
                </p>
                <p className="text-sm text-slate-600">
                    {st.L('এখন লেখা', 'Marked now')}: <b>{sv === 'taken' ? st.L('খেয়েছেন', 'Taken') : sv === 'missed' ? st.L('খাননি', 'Not taken') : sv === 'skipped' ? st.L('বাদ', 'Skipped') : sv === 'assumed' ? st.L('খেয়েছেন ধরে নেওয়া (টিক দেননি)', 'Counted as taken (not ticked)') : st.L('নিশ্চিত না', 'Not sure')}</b>
                    {dose.log?.late ? st.L(' · পরে দেওয়া', ' · marked later') : ''}
                </p>
                <div className="grid gap-2">
                    {PAST.map(([k, lBn, c, lEn]) => (
                        <button key={k} type="button" onClick={() => set(k)} aria-pressed={sv === k} className={cx('flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold', c, sv === k && 'ring-2 ring-brand-500')}>
                            {sv === k && <Check className="h-4 w-4" />} {st.L(lBn, lEn)}
                        </button>
                    ))}
                    {sv && !dose.log?.virtual && (
                        <Button variant="ghost" onClick={() => set(null)}>
                            {st.L('মনে নেই', 'Don’t remember')}
                        </Button>
                    )}
                </div>
            </div>
        </PtModal>
    );
}

const hm = (d = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const closedOnce = new Set(); // "বন্ধ" on an alert — not again this session (the dose itself stays unanswered)
/**
 * The reminder, the way the phone shows it (real build: a push notification with the same three buttons; SMS reply 1).
 * Due now (time … +60 min) and not answered, or a "পরে" that is due again. Not on Home — its top card is the same thing.
 */
export function DoseAlert() {
    const st = useStore();
    const { pathname } = useLocation();
    const { doseList, members, memberName } = usePatient();
    const [, tick] = useState(0);
    const [, redraw] = useState(0);
    const [buyFor, setBuyFor] = useState(null); // "শেষ" → buy now
    useEffect(() => {
        const t = setInterval(() => tick((x) => x + 1), 30000);
        return () => clearInterval(t);
    }, []);
    if (buyFor) return <BuySheet memberId={buyFor} onClose={() => setBuyFor(null)} />;
    if (pathname === '/patient' || pathname === '/patient/') return null;
    const now = new Date();
    const nowHm = hm(now);
    const from = hm(new Date(now.getTime() - 60 * 60000));
    const due = members
        .flatMap((m) => dosesFor(doseList, m.id, now, st.pat_doseLog, st.pat_timePrefs).map((d) => ({ ...d, m })))
        .filter((d) => {
            const sv = d.log?.status;
            if (sv === 'snoozed') return new Date(d.log.until) <= now;
            return !sv && d.time <= nowHm && d.time >= from && !closedOnce.has(d.key);
        });
    if (!due.length) return null;
    const first = due[0];
    const group = due.filter((d) => d.m.id === first.m.id && d.time === first.time);
    const name = (d) => medLabel(d.item, st.medicineById);
    const close = () => (group.forEach((d) => closedOnce.add(d.key)), redraw((x) => x + 1));
    const { ask, take, outRow } = splitByRunOut(st, group);
    return (
        <div role="alertdialog" aria-label={st.L('ওষুধের সময়', 'Medicine time')} className="fixed inset-x-3 top-3 z-[60] mx-auto max-w-md rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-brand-200 anim-rise">
            <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                    <Bell className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold">
                        {st.L('ওষুধের সময়', 'Medicine time')} — {time12(first.time)}
                        {first.m.id !== ME ? ` · ${memberName(first.m.id)}` : ''}
                    </div>
                    <div className="text-[15px] text-slate-700">{group.map((d) => `${name(d)} (${d.item.dose})`).join(', ')}</div>
                </div>
                <button type="button" onClick={close} aria-label={st.L('বন্ধ', 'Close')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100">
                    <X className="h-4 w-4" />
                </button>
            </div>
            {ask.map((d) => (
                <RunOutAsk key={d.key} dose={d} row={outRow(d)} onOut={() => setBuyFor(d.rx.patientId)} className="mt-3" />
            ))}
            <div className={cx('mt-3 grid gap-2', take.length ? 'grid-cols-[1fr_auto_auto]' : 'grid-cols-2')}>
                {take.length > 0 && (
                    <Button onClick={() => (take.length > 1 ? st.pat_logDoses(take.map((d) => d.key), 'taken') : st.pat_logDose(take[0].key, 'taken'))}>
                        <Check className="h-4 w-4" /> {ask.length ? st.L(`বাকি ${bnDigits(take.length)}টা খেয়েছি`, `Took the other ${take.length}`) : st.L('খেয়েছি', 'Taken')}
                    </Button>
                )}
                <Button variant="outline" onClick={() => group.forEach((d) => st.pat_logDose(d.key, 'snoozed'))}>
                    <AlarmClock className="h-4 w-4" /> {st.L('৩০ মি. পরে', 'In 30 min')}
                </Button>
                <Button variant="outline" onClick={close}>
                    {st.L('বন্ধ', 'Close')}
                </Button>
            </div>
        </div>
    );
}

/**
 * Which of these doses wait for "আছে / শেষ" (the medicine should be finished by the purchase count) and which go with
 * the one big "খেয়েছি" button. Same rule on the home card and the reminder alert.
 */
export function splitByRunOut(st, doses) {
    const maps = {};
    const outRow = (d) => (maps[d.rx.patientId] ||= shouldBeOut(st, d.rx.patientId)).get(d.item.medicineId);
    const ask = doses.filter((d) => !d.log && outRow(d));
    return { ask, take: doses.filter((d) => !ask.includes(d)), outRow };
}

/** "Monas শেষ হওয়ার কথা — আছে?" · আছে (bought elsewhere — no asking for 7 days) · শেষ (skipped: ওষুধ শেষ → buy now). */
export function RunOutAsk({ dose, row, onOut, className = '' }) {
    const st = useStore();
    const name = medLabel(dose.item, st.medicineById);
    return (
        <div className={cx('rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900 ring-1 ring-amber-200', className)}>
            <div>{st.L(`${name} শেষ হওয়ার কথা — আছে?`, `${name} should be finished — still have some?`)}</div>
            <div className="mt-2 grid grid-cols-2 gap-2">
                <Button size="sm" variant="outline" onClick={() => st.pat_snoozeRefill(row.key, 7)}>
                    {st.L('আছে', 'Still have')}
                </Button>
                <Button size="sm" variant="outline" className="text-rose-700" onClick={() => (st.pat_skipDose(dose.key, 'ওষুধ শেষ — কেনা হয়নি'), onOut?.(dose))}>
                    {st.L('শেষ', 'Finished')}
                </Button>
            </div>
        </div>
    );
}
