import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ScanLine, Search, Stethoscope, Sparkles, Check, X, AlarmClock, Video, MapPin, Package, Hourglass, HeartPulse, Users, Repeat, ChevronRight, SkipForward, FlaskConical, Camera, MessagesSquare, CalendarPlus, PartyPopper, Headphones } from 'lucide-react';
import { PrnSection, SkipSheet } from './Care';
import MedCourses, { usePatientCourses } from './MedCourses';
import { useStore } from '../../mock/store';
import { ActionMenu, Badge, Button, Card, EmptyState, LinkButton, SectionTitle, StatusBadge } from '../../ui/kit';
import { cx, fmtDate, fmtTime, isToday, doseText, lx } from '../../lib/format';
import { ME, Avatar, PtModal, bnDigits, dosesFor, time12, slotOfTime, usePatient, rxDaysLeft, medLabel } from './common';
import { ListenButton, ScanRxSheet } from './Prescriptions';
import { doseLineBn } from '../../mock/slices/patient';
import MyPackets from './MyPackets';
import { MedImage, MedPhotoEdit } from '../../ui/MedPack';
import { CatchUpCard, DoseTimeSheet, RoutineAsk, RunOutAsk, catchUpOpen, routineAskNeeded, splitByRunOut } from './DoseTime';
import { oldLinesToAsk } from '../../lib/carePlan';
import { firstDayOf } from '../../lib/firstDay';
import FirstDay from './FirstDay';
import { BuySheet, FamilyToday, OldMedsCheck } from './CarePlan';
import { masterById } from '../../lib/master';
import { MyCareCards } from './MyCare';
import HealthFeed from './HealthFeed';
import { queueOf, isWaiting, etaWindow } from '../../mock/slices/chamberDay';
import { openAi } from '../../ui/ai/openAi';
import { bnWindow } from '../../ui/DayPage';
import { attnClass } from '../../ui/Motion';

/** "আর ৩৫ মিনিট" / "এখনই" / "২০ মিনিট দেরি" for a HH:mm dose time today. */
function dueIn(hm, now) {
    const [h, m] = hm.split(':').map(Number);
    const diff = h * 60 + m - (now.getHours() * 60 + now.getMinutes());
    if (Math.abs(diff) <= 5) return lx('এখনই খাওয়ার সময়', 'Time to take it now');
    const span = (n) => (n >= 60 ? `${bnDigits(Math.floor(n / 60))} ${lx('ঘণ্টা', 'hr')}${n % 60 ? ` ${bnDigits(n % 60)} ${lx('মিনিট', 'min')}` : ''}` : `${bnDigits(n)} ${lx('মিনিট', 'min')}`);
    // a little late → take it now; hours late → only ask (taking it now may crowd the next dose — the app gives no dose advice)
    return diff > 0 ? lx(`আর ${span(diff)} পর`, `in ${span(diff)}`) : -diff <= 120 ? lx(`${span(-diff)} দেরি — এখনই খেয়ে নিন`, `${span(-diff)} late — take it now`) : lx(`${span(-diff)} দেরি — খেয়েছেন কি?`, `${span(-diff)} late — did you take it?`);
}

/** Ring: today's doses taken / total — fills smoothly when a dose is marked. */
function DoseRing({ taken, total }) {
    const { L } = useStore();
    const r = 30;
    const c = 2 * Math.PI * r;
    const pct = total ? taken / total : 0;
    return (
        <div className="relative h-[76px] w-[76px] shrink-0" role="img" aria-label={L(`আজ ${bnDigits(total)}টার মধ্যে ${bnDigits(taken)}টা খেয়েছেন`, `Taken ${bnDigits(taken)} of ${bnDigits(total)} today`)} data-tip={L(`আজ ${bnDigits(total)} বারের মধ্যে ${bnDigits(taken)} বার খেয়েছেন`, `Taken ${bnDigits(taken)} of ${bnDigits(total)} times today`)}>
            <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
                <circle cx="38" cy="38" r={r} fill="none" strokeWidth="7" className="stroke-brand-100" />
                <circle cx="38" cy="38" r={r} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-brand-600" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset .6s cubic-bezier(.22,1,.36,1)' }} />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center leading-none">
                <div>
                    <div className="text-lg font-semibold tabular-nums text-ink">
                        {bnDigits(taken)}/{bnDigits(total)}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted">{L('খেয়েছেন', 'Taken')}</div>
                </div>
            </div>
        </div>
    );
}

const DOSE_MAP ={ taken: { bn: 'খেয়েছেন', en: 'Taken', tone: 'green' }, assumed: { bn: 'খেয়েছেন ধরে নেওয়া', en: 'Assumed taken', tone: 'green' }, missed: { bn: 'খাননি', en: 'Missed', tone: 'red' }, skipped: { bn: 'বাদ', en: 'Skipped', tone: 'slate' } };

/** "ডাক্তারের কল ৮ মিনিটে" — live countdown, two plain tips, one button into the call room. */
/** The online call is close (reminder SMS 1 hour before → 40 min after the start): one big join card. */
const callIsSoon = (appt) => {
    if (!appt || !['video', 'audio'].includes(appt.mode) || !appt.paid) return false;
    const mins = Math.round((new Date(appt.at) - Date.now()) / 60000);
    return mins <= 60 && mins >= -40;
};

function CallSoon({ appt, doc, who, onJoin }) {
    const { L } = useStore();
    const [, tick] = useState(0);
    useEffect(() => {
        const t = setInterval(() => tick((n) => n + 1), 30000);
        return () => clearInterval(t);
    }, []);
    if (!callIsSoon(appt)) return null;
    const mins = Math.round((new Date(appt.at) - Date.now()) / 60000);
    return (
        <Card className="anim-rise border-violet-300 bg-violet-50 p-4">
            <div className="flex items-center gap-3">
                <span className="pulse-ring grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-violet-600 text-white">
                    {appt.mode === 'audio' ? <Headphones className="h-6 w-6" /> : <Video className="h-6 w-6" />}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="text-xs text-violet-800">{who && who !== 'আমি' ? L(`${who}-এর `, `${who}'s `) : ''}{L(`ডাক্তারের ${appt.mode === 'audio' ? 'অডিও' : 'ভিডিও'} কল`, `doctor ${appt.mode === 'audio' ? 'audio' : 'video'} call`)}</div>
                    <div className="text-lg font-semibold">{mins > 0 ? L(`${bnDigits(mins)} মিনিট পরে`, `in ${bnDigits(mins)} minutes`) : L('এখন — ডাক্তার অপেক্ষায়', 'Now — the doctor is waiting')}</div>
                    <div className="truncate text-sm">{doc?.name} · {fmtTime(appt.at)}</div>
                </div>
            </div>
            <ul className="mt-2 space-y-0.5 text-xs text-violet-900">
                <li>• {L('শান্ত জায়গায় বসুন, ফোনে চার্জ রাখুন', 'Sit in a quiet place, keep your phone charged')}</li>
                <li>• {L('নেট দুর্বল হলে ভেতরে "শুধু অডিও" চাপুন', 'If the internet is weak, tap "Audio only" inside')}</li>
            </ul>
            <Button size="lg" className="mt-3 w-full" onClick={onJoin}>
                {appt.mode === 'audio' ? <Headphones className="h-5 w-5" /> : <Video className="h-5 w-5" />} {L('এখন যোগ দিন', 'Join now')}
            </Button>
        </Card>
    );
}

/**
 * Today's chamber visit, live on the card: "এখন ৩ চলছে · আপনার আগে ২ জন · আনুমানিক রাত ৮:২০–৮:৪০" and, when two or
 * fewer are before, "এখন রওনা দিন". Same numbers as the SMS link page (chamberDay.etaWindow).
 */
function LiveSerial({ appt, doc }) {
    const st = useStore();
    if (!appt || appt.mode === 'video' || !appt.chamberId || !isToday(appt.at) || !doc) return null;
    const ch = (doc.chambers || []).find((c) => c.id === appt.chamberId);
    if (!ch) return null;
    const q = queueOf(st, doc.id, ch.id);
    const me = q.find((a) => a.id === appt.id);
    if (!me) return null;
    const inside = q.find((a) => a.status === 'in');
    // booked together (মা + ছেলে): "সাথে: ৮ — Ayaan"
    const mates = me.groupId ? q.filter((x) => x.groupId === me.groupId && x.id !== me.id && x.status !== 'done') : [];
    const matesLine = mates.length > 0 && <span className="block text-xs text-muted">{st.L('সাথে', 'With')}: {mates.map((x) => `${bnDigits(x.serial)} — ${(st.patients || []).find((p) => p.id === x.patientId)?.name || ''}`).join(', ')}</span>;
    // the latest app notification about this visit (doctor late, booked by the desk …) — the same words, here too
    const news = (st.ch_pushes || []).find((n) => n.apptId === me.id && ['chamber_late', 'chamber_booked', 'chamber_requeue'].includes(n.kind) && Date.now() - new Date(n.at) < 6 * 3600e3);
    const newsLine = news && <span className="block text-xs text-amber-800">{news.text}</span>;
    if (me.status === 'in') return <div className="mt-0.5 text-[13px] font-semibold text-emerald-700">{st.L('এখন আপনার পালা — ভেতরে যান', "It's your turn — go in")}{matesLine}</div>;
    if (me.status === 'missed') return <div className="mt-0.5 text-[13px] font-semibold text-amber-700">{st.L('ডাকার সময় ছিলেন না — এলে কাউন্টারে বলুন, ২ জনের পরে দেখাবেন', "You weren't there when called — tell the counter when you come; you'll be seen after 2 people")}</div>;
    if (!isWaiting(me)) return null;
    const w = etaWindow(st, doc, ch, q, me);
    const before = q.filter(isWaiting).indexOf(me); // waiting before me — same count as the live page
    return (
        <div className="mt-0.5 text-[13px]">
            <span className="text-sky-800">
                {st.L('এখন', 'Now')} {inside ? st.L(`${bnDigits(inside.serial)} চলছে`, `serial ${bnDigits(inside.serial)} inside`) : st.L('শুরু হয়নি', 'not started')} · {before ? st.L(`আপনার আগে ${bnDigits(before)} জন`, `${bnDigits(before)} before you`) : st.L('আপনি পরের জন', "You're next")} · {st.L('আনুমানিক', 'about')} {bnWindow(w.from, w.to)}
            </span>
            {matesLine}
            {newsLine}
            {before <= 2 && !me.requeueAt && <span className="block font-semibold text-amber-700">{before ? st.L('এখন রওনা দিন', 'Start out now') : st.L('চলে আসুন', 'Come now')}</span>}
        </div>
    );
}

export default function Home() {
    const st = useStore();
    const { medicineById, pat_logDose, pat_undoDose, pat_setMedPhoto, pat_checkin, pat_setMember, doctors, appointments, pat_checkins, L } = st;
    const { active, members, rxList, doseList, ids, memberName } = usePatient();
    const navigate = useNavigate();
    const [scan, setScan] = useState(false);
    const [allDoses, setAllDoses] = useState(false); // today's dose list: next 3 open ones first
    const [skip, setSkip] = useState(null);
    const [doseSheet, setDoseSheet] = useState(null); // a dose row tapped → its popup (details + every answer)
    const [timeDose, setTimeDose] = useState(null);
    const [buyFor, setBuyFor] = useState(null); // "শেষ" on a dose → buy now (the person's plan, one tap)
    const [justTook, setJustTook] = useState(null); // after the big button: "৩টা খেয়েছেন লেখা হলো · একটা খাননি? বদলান"
    useEffect(() => {
        if (!justTook) return undefined;
        const t = setTimeout(() => setJustTook(null), 60000);
        return () => clearTimeout(t);
    }, [justTook]); // "কখন মনে করাবো" from the dose popup
    const [bigPic, setBigPic] = useState(null); // a medicine picture tapped → shown big ("এই ওষুধটা")
    // The picture (owner 2026-11-26): the patient's own photo (their pack looks different) → Admin's master photo — one
    // for everybody — → the category's picture → a drawn pack. People who can't read well know their medicine by its look.
    // a medicine typed by name (not in the list) has no id → its own photo is kept under its name
    const picKey = (item) => item.medicineId || `name:${item.name}`;
    const picOf = (item) => {
        const id = item.medicineId;
        const shop = id && medicineById(id);
        const g = id && masterById(st, id);
        const med = { ...(shop || {}), ...(g || {}), brand: g?.brand || shop?.brand || item.name || L('ওষুধ', 'Medicine'), photo: st.pat_medPhotos?.[picKey(item)] || (g?.imageUrl ? undefined : shop?.photo) };
        return { med, ph: (st.adm_categories || []).find((c) => c.name === med.category)?.image };
    };
    const pic = (d, size = 44, rounded = 'rounded-xl') => {
        const { med, ph } = picOf(d.item);
        return (
            <span
                role="button"
                tabIndex={0}
                aria-label={L(`${medLabel(d.item, medicineById)} — ছবি বড় করে দেখুন`, `${medLabel(d.item, medicineById)} — see the picture bigger`)}
                onClick={(e) => (e.stopPropagation(), setBigPic(d.key))}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.stopPropagation(), setBigPic(d.key))}
                className="inline-flex shrink-0 cursor-zoom-in" // flex box: an inline span ignored the picture's size (it filled the card)
            >
                <MedImage med={med} size={size} placeholder={ph} rounded={rounded} className="ring-1 ring-line" />
            </span>
        );
    };

    const today = new Date();
    const doses = dosesFor(doseList, active.id, today, st.pat_doseLog, st.pat_timePrefs);
    const taken = doses.filter((d) => d.log?.status === 'taken').length;
    const others = members
        .filter((m) => m.id !== active.id)
        .map((m) => ({ m, left: dosesFor(doseList, m.id, today, st.pat_doseLog, st.pat_timePrefs).filter((d) => !['taken', 'skipped'].includes(d.log?.status)).length }))
        .filter((x) => x.left > 0);

    const nextAppt = appointments
        .filter((a) => ids.includes(a.patientId) && !['cancelled', 'done'].includes(a.status) && new Date(a.at).getTime() > Date.now() - 45 * 60000)
        .sort((a, b) => a.at.localeCompare(b.at))[0];
    const apptDoc = nextAppt && doctors.find((d) => d.id === nextAppt.doctorId);

    // Follow-up: latest active Rx of the selected member.
    const fuRx = rxList.find((r) => r.patientId === active.id && r.status !== 'draft');
    const todaysCheckin = fuRx && pat_checkins.find((c) => c.rxId === fuRx.id && isToday(c.at));
    // ওষুধ শেষ হতে চলেছে / শেষ / কেনা হয়নি — from what was actually bought (lib/medCourse.js), every family member
    const dueCourses = usePatientCourses({ patientIds: ids, phones: members.map((m) => String(m.phone || '').replace(/\D/g, '')).filter(Boolean) });

    // ---- medicine journey helpers (all computed — no extra screens for the patient) ----
    const nowHm = `${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`;
    const hmMinus = (hm, m) => {
        const [h, mi] = hm.split(':').map(Number);
        const t = Math.max(0, h * 60 + mi - m);
        return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    };
    const openDose = (d) => !['taken', 'skipped', 'missed', 'assumed'].includes(d.log?.status) && !(d.log?.status === 'snoozed' && new Date(d.log.until) > today);
    // Next dose = the earliest open dose from 30 min ago onwards; every medicine due at that same time is grouped.
    const nextTime = doses.filter((d) => openDose(d) && d.time >= hmMinus(nowHm, 30)).map((d) => d.time)[0];
    const nextGroup = nextTime ? doses.filter((d) => d.time === nextTime && openDose(d)) : [];
    // due now (late, or within the next 15 min) → "খেয়েছি" is the one next step and glows once
    // Late doses first (owner 2026-11-26, walkthrough: at 1 pm the card said "পরের ওষুধ রাত ৯টা" while the 8 am and 9 am
    // doses were not taken). Real reminder apps (Medisafe, MyTherapy) put the missed ones on top with "take / not taken".
    const late = doses.filter((d) => openDose(d) && d.time < hmMinus(nowHm, 30));
    const focus = late.length ? late : nextGroup;
    const focusTime = late.length ? late[0].time : nextTime;
    const minsTo = (hm) => {
        const [h, m] = hm.split(':').map(Number);
        return h * 60 + m - (today.getHours() * 60 + today.getMinutes());
    };
    // the same medicine is due again within 4 hours → don't take two close together without asking (no dose advice here)
    const tooClose = late.map((d) => ({ d, next: doses.find((x) => x.key !== d.key && x.item.medicineId === d.item.medicineId && openDose(x) && minsTo(x.time) > 0 && minsTo(x.time) <= 240) })).filter((x) => x.next);
    const doseDue = late.length > 0 || (!!nextTime && nextTime <= hmMinus(nowHm, -15));
    const question = members.some((m) => oldLinesToAsk(st, m.id).length) ? 'old' : catchUpOpen(st, doseList, active.id).length ? 'catchup' : routineAskNeeded(st, doseList, ids) ? 'routine' : null;
    // one big "খেয়েছি" for the group; a medicine the purchase count says is finished asks "আছে / শেষ" first
    const runOut = splitByRunOut(st, focus);
    // nothing left today: how it went + the next medicine (tomorrow's first time, every medicine at that time)
    const assumed = doses.filter((d) => d.log?.status === 'assumed').length; // "টিক না দিলে খেয়েছি ধরে নাও"
    const missedN = doses.filter((d) => d.log?.status === 'missed').length;
    const skippedN = doses.filter((d) => d.log?.status === 'skipped').length;
    const allGood = taken + assumed === doses.length;
    const snoozed = doses.find((d) => d.log?.status === 'snoozed' && new Date(d.log.until) > today);
    const tmr = focus.length ? [] : dosesFor(doseList, active.id, new Date(today.getTime() + 864e5), st.pat_doseLog, st.pat_timePrefs);
    const nextDay = tmr.length ? tmr.filter((d) => d.time === tmr[0].time) : null;
    const DoneTop = focus.length ? 'div' : 'button';
    // A family member's dose an hour late and not marked → tell the person who looks after them (caregiver setting).
    const familyLate =
        st.pat_reminderPrefs?.caregiver !== false
            ? members
                  .filter((m) => m.id !== active.id && m.id !== ME)
                  .flatMap((m) => dosesFor(doseList, m.id, today, st.pat_doseLog, st.pat_timePrefs).filter((d) => openDose(d) && d.time < hmMinus(nowHm, 60)).map((d) => ({ m, d })))
            : [];
    // Course just finished (last day was yesterday or the day before) — a clear end, and what to do if not better.
    const dayMs = 864e5;
    const finished = doseList
        .filter((r) => r.patientId === active.id && !r.manual)
        .flatMap((r) => r.items.filter((it) => it.days && it.days < 365).map((it) => ({ r, it, end: new Date(new Date(r.issuedAt || Date.now()).setHours(0, 0, 0, 0) + (it.days - 1) * dayMs) })))
        .filter(({ end }) => {
            const ago = Math.round((new Date(today).setHours(0, 0, 0, 0) - end) / dayMs);
            return ago >= 1 && ago <= 2;
        });
    // Follow-up day from the prescription (issued + followUpDays): from 1 day before to 2 days after.
    const fuDue = rxList
        .filter((r) => r.patientId === active.id && r.followUpDays && r.issuedAt)
        .map((r) => ({ r, due: new Date(new Date(r.issuedAt).setHours(0, 0, 0, 0) + r.followUpDays * dayMs) }))
        .filter(({ due }) => {
            const d = Math.round((due - new Date(today).setHours(0, 0, 0, 0)) / dayMs);
            return d >= -2 && d <= 1;
        })[0];
    const healthLog = (medId) => {
        const c = medicineById(medId)?.category;
        return c === 'Cardiac' ? L('BP লিখুন', 'Write BP') : c === 'Diabetes' ? L('সুগার লিখুন', 'Write sugar') : null;
    };

    const quick = [
        { label: L('প্রেসক্রিপশন স্ক্যান', 'Scan Rx'), icon: ScanLine, onClick: () => setScan(true), tone: 'bg-brand-50 text-brand-700' },
        { label: L('ওষুধ খুঁজুন', 'Find medicine'), icon: Search, onClick: () => navigate('/patient/medicines'), tone: 'bg-sky-50 text-sky-700' },
        { label: L('ডাক্তার দেখান', 'See a doctor'), icon: Stethoscope, onClick: () => navigate('/patient/doctors?tab=find'), tone: 'bg-violet-50 text-violet-700' },
        { label: L('AI-কে জিজ্ঞেস', 'Ask AI'), icon: Sparkles, onClick: () => openAi({}) /* same drawer as the top ✨ — one AI, no separate page (walk-through) */ /* ChatGPT-style sessions (ui/ai); the old step form stays under ডাক্তার → AI */, tone: 'bg-amber-50 text-amber-700' },
    ];

    // a new patient with no prescription yet → the first-day home (lib/firstDay.js) instead of empty cards
    const fd = firstDayOf(st);
    if (fd.show)
        return (
            <>
                <FirstDay fd={fd} quick={quick} onScan={() => setScan(true)} />
                <ScanRxSheet open={scan} onClose={() => setScan(false)} />
            </>
        );

    return (
        // Phone = ONE column in the order a patient's day needs it (owner 2026-11-26, walkthrough: on a phone the right
        // column fell 2–3 screens down — today's doctor call was the very last thing). Each block has a phone order; the
        // column wrappers are `contents` on a phone so the blocks become siblings. PC keeps the two columns as before.
        //   1 next dose · 2 call soon · 3 today/tomorrow's visit · 4 family dose late · 5 doctor's question · 6 medicine
        //   running out · 7 follow-up day · 8 monthly packet · 9 course finished · 10 today's doses · 11 SOS
        //   12 quick buttons (also in the bottom menu) · 13 care programmes · 14 blood nearby
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
            {/* ---------- left column: today ---------- */}
            <div className="stagger contents lg:block lg:space-y-5">
                {/* Today — the one thing to do now (next dose) + how the day is going, on a prescription-paper card */}
                {doses.length > 0 && (
                    <section data-tour="pt-next-dose" className="order-[1] lg:order-none overflow-hidden rounded-[1.6rem] border border-brand-200 bg-white shadow-card">
                        {/* nothing left today → the whole card opens today's list below (undo a wrong tick, change a time) and
                            says when the next medicine is (owner 2026-11-26: "what next?" is the one question once all is done) */}
                        <DoneTop
                            {...(focus.length
                                ? { className: 'rx-paper flex items-center gap-4 p-4' }
                                : {
                                      type: 'button',
                                      onClick: () => document.getElementById('pt-today-doses')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
                                      'aria-label': L('আজকের ওষুধের লিস্ট দেখুন', "See today's medicine list"),
                                      className: 'rx-paper flex w-full items-center gap-4 p-4 text-left active:bg-brand-50/40',
                                  })}
                        >
                            <DoseRing taken={taken + assumed} total={doses.length} />
                            <div className="min-w-0 flex-1">
                                {focus.length > 0 ? (
                                    <>
                                        <div className="flex items-center justify-between gap-2">
                                            <div className={cx('text-xs font-medium', late.length ? 'text-amber-800' : 'text-brand-800')}>
                                                {late.length ? L(`⚠ ${bnDigits(late.length)}টা ওষুধ বাকি — দেরি হয়েছে`, `⚠ ${bnDigits(late.length)} doses pending — running late`) : L('পরের ওষুধ', 'Next dose')} {active.id !== ME ? `— ${active.name}` : ''}
                                            </div>
                                            {/* read aloud for elderly parents — the same plain line as the Rx paper */}
                                            <ListenButton text={`${late.length ? 'এই ওষুধগুলো এখনো খাওয়া হয়নি' : `${time12(focusTime)}-এর ওষুধ`}। ${focus.map((d) => `${medLabel(d.item, medicineById)}। ${doseLineBn(d.item)}`).join('। ')}`} />
                                        </div>
                                        <div className="font-display text-[1.9rem] leading-tight text-ink">{time12(focusTime)}</div>
                                        <div className={cx('text-sm', late.length ? 'font-medium text-amber-800' : 'text-slate-700')}>{dueIn(focusTime, today)}</div>
                                    </>
                                ) : (
                                    <>
                                        <div className="text-xs font-medium text-brand-800">{L('আজকের ওষুধ', "Today's medicines")} {active.id !== ME ? `— ${active.name}` : ''}</div>
                                        <div className="font-display text-[1.6rem] leading-tight text-ink">{allGood ? L('সব খাওয়া হয়েছে', 'All taken') : L('আজ আর কিছু বাকি নেই', 'Nothing left for today')}</div>
                                        <div className="text-sm text-slate-700">
                                            {snoozed
                                                ? L(`⏰ ${fmtTime(snoozed.log.until)}-এ ${medLabel(snoozed.item, medicineById)} আবার মনে করাবো`, `⏰ We'll remind you about ${medLabel(snoozed.item, medicineById)} again at ${fmtTime(snoozed.log.until)}`)
                                                : allGood
                                                  ? L('খুব ভালো — নিয়ম মেনে চলছেন।', "Very good — you're on track.")
                                                  : [missedN && L(`${bnDigits(missedN)}টা খাননি`, `${bnDigits(missedN)} missed`), skippedN && L(`${bnDigits(skippedN)}টা বাদ`, `${bnDigits(skippedN)} skipped`)].filter(Boolean).join(' · ')}
                                        </div>
                                        {nextDay && (
                                            <div className="mt-1 text-sm font-medium text-ink">
                                                {L('পরের ওষুধ: কাল', 'Next dose: tomorrow')} {time12(nextDay[0].time)} · {medLabel(nextDay[0].item, medicineById)}
                                                {nextDay.length > 1 ? L(` +${bnDigits(nextDay.length - 1)}টা`, ` +${bnDigits(nextDay.length - 1)}`) : ''}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                            {!focus.length && (
                                <span className="flex shrink-0 flex-col items-center text-[11px] text-brand-700">
                                    <ChevronRight className="h-5 w-5" />
                                    {L('লিস্ট', 'List')}
                                </span>
                            )}
                        </DoneTop>
                        {/* right after the big button: a wrong tap is one tap away from fixed */}
                        {justTook && (
                            <div className="flex items-center gap-2 border-t border-line px-4 py-2.5 text-sm">
                                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                                <span className="min-w-0 flex-1">{L(`${bnDigits(justTook.n)}টা খেয়েছেন লেখা হলো`, `${justTook.n} marked as taken`)}</span>
                                <button type="button" className="min-h-9 font-medium text-brand-700" onClick={() => (setJustTook(null), document.getElementById('pt-today-doses')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))}>
                                    {L('একটা খাননি? বদলান', "Didn't take one? Change")}
                                </button>
                            </div>
                        )}
                        {focus.length > 0 && (
                            <div className="p-4 pt-3">
                                <ul className="space-y-1.5">
                                    {focus.map((d) => (
                                        <li key={d.key}>
                                            <div className="flex items-center gap-2.5 text-[15px]">
                                                {pic(d, 40, 'rounded-lg')}
                                                <span className="min-w-0 flex-1 truncate font-medium">{medLabel(d.item, medicineById)}</span>
                                                <span className="shrink-0 text-xs text-muted">{late.length ? time12(d.time) : d.item.timing}</span>
                                            </div>
                                            {/* only on the day the purchase count says it is finished — the one common wrong "taken" */}
                                            {runOut.ask.includes(d) && <RunOutAsk dose={d} row={runOut.outRow(d)} onOut={() => setBuyFor(active.id)} className="mt-1.5" />}
                                        </li>
                                    ))}
                                </ul>
                                {tooClose.map(({ d, next }) => (
                                    <p key={d.key} className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                        {L(`${medLabel(d.item, medicineById)} আবার ${time12(next.time)}-এ — দুটো খুব কাছাকাছি হবে। এখন খাবেন কিনা ফার্মেসি বা ডাক্তারকে জিজ্ঞেস করুন, একসাথে দুটো খাবেন না।`, `${medLabel(d.item, medicineById)} is due again at ${time12(next.time)} — the two would be very close. Ask the pharmacy or doctor whether to take it now; don't take two together.`)}
                                    </p>
                                ))}
                                {runOut.take.length > 0 && (
                                    <Button
                                        className={cx('mt-3 w-full', attnClass(doseDue))}
                                        size="lg"
                                        onClick={() => {
                                            runOut.take.forEach((d) => pat_logDose(d.key, 'taken'));
                                            setJustTook({ n: runOut.take.length, at: Date.now() });
                                        }}
                                    >
                                        <Check className="h-5 w-5" />{' '}
                                        {runOut.ask.length
                                            ? L(`বাকি ${bnDigits(runOut.take.length)}টা খেয়েছি`, `Took the other ${runOut.take.length}`)
                                            : runOut.take.length > 1
                                              ? L(`${bnDigits(runOut.take.length)}টাই খেয়েছি`, `Took all ${runOut.take.length}`)
                                              : L('খেয়েছি', 'Taken')}
                                    </Button>
                                )}
                                {late.length > 0 && (
                                    <Button variant="outline" className="mt-2 w-full" onClick={() => late.forEach((d) => pat_logDose(d.key, 'missed'))}>
                                        <X className="h-4 w-4" /> {L('খাইনি / ভুলে গেছি', "Didn't take / forgot")}
                                    </Button>
                                )}
                            </div>
                        )}
                    </section>
                )}

                {/* Quick actions */}
                <div className="order-[12] lg:order-none grid grid-cols-4 gap-2">
                    {quick.map((q) => (
                        <button key={q.label} onClick={q.onClick} className="press lift flex min-h-20 flex-col items-center gap-1.5 rounded-2xl border border-line bg-white p-2 py-3 shadow-card">
                            <span className={cx('grid h-11 w-11 place-items-center rounded-2xl', q.tone)}>
                                <q.icon className="h-5 w-5" />
                            </span>
                            <span className="line-clamp-2 text-center text-[12px] font-medium leading-tight">{q.label}</span>
                        </button>
                    ))}
                </div>

                {/* ---- urgent only, above today's medicine: call now, a family dose late, the doctor asked ---- */}
                {/* The call is close (1 hour before → 40 min after): one big button straight into the room. */}
                <div className="order-[2] lg:order-none empty:hidden">
                    <CallSoon appt={nextAppt} doc={apptDoc} who={nextAppt && memberName(nextAppt.patientId)} onJoin={() => navigate(`/patient/doctors?tab=appts&join=${nextAppt.id}`)} />
                </div>

                {/* A family member is late — a call usually fixes it */}
                {familyLate.length > 0 && (
                    <Card className="order-[4] lg:order-none border-amber-300 bg-amber-50 p-3.5">
                        <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                            <span className="grid h-8 w-8 place-items-center rounded-full bg-amber-100">
                                <Users className="h-4 w-4" />
                            </span>
                            {L('পরিবারের ওষুধ বাকি', 'Family medicine pending')}
                        </div>
                        <ul className="mt-1 space-y-1 text-sm text-amber-900">
                            {familyLate.slice(0, 3).map(({ m, d }) => (
                                <li key={d.key}>
                                    {memberName(m.id)} ({m.relation || L('পরিবার', 'Family')}): {L(`${time12(d.time)}-এর ${medLabel(d.item, medicineById)} এখনো খাননি`, `${medLabel(d.item, medicineById)} of ${time12(d.time)} not taken yet`)}
                                </li>
                            ))}
                        </ul>
                        <div className="mt-2 flex gap-2">
                            {familyLate[0].m.phone && (
                                <a href={`tel:${familyLate[0].m.phone}`} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-white text-sm font-medium ring-1 ring-amber-300">
                                    {L('ফোন করুন', 'Call')}
                                </a>
                            )}
                            <Button variant="outline" className="flex-1 bg-white" onClick={() => pat_setMember(familyLate[0].m.id)}>
                                {L('ওঁর সময়সূচি দেখুন', 'See their schedule')}
                            </Button>
                        </div>
                    </Card>
                )}

                {/* care programme — one thin line each; turns blue when the doctor asked something */}
                <div className="order-[13] lg:order-none empty:hidden">
                    <MyCareCards compact />
                </div>

                {/* asked once: meal / sleep times → reminders at the patient's own times (2026-11-26); after the call and the visit (those are today's, this is one-time) */}
                <div className="order-[4] lg:order-none empty:hidden">
                    {/* the family's day (daily), then ONE question at a time — most important first: a medicine that may
                        have been stopped (blocks ordering) → unticked days → the one-time routine. The next one comes after
                        an answer (owner 2026-11-26: the home got long when they all came together) */}
                    <FamilyToday className="mb-3" />
                    {question === 'old' && <OldMedsCheck />}
                    {question === 'catchup' && <CatchUpCard memberId={active.id} />}
                    {question === 'routine' && <RoutineAsk />}
                </div>
                {/* Today's doses (the top card's "লিস্ট" scrolls here) */}
                <section id="pt-today-doses" className="order-[10] lg:order-none scroll-mt-20">
                    {/* "কাল কী আছে" → the day page (medicine, doctor, lab, refill — today / tomorrow / 7 days) */}
                    <SectionTitle action={<LinkButton to="/patient/today" arrow>{L('আজ ও কাল', 'Today & tomorrow')}</LinkButton>}>
                        {L('আজকের ওষুধ', "Today's medicines")} {active.id !== ME && <span className="font-normal text-muted">— {active.name}</span>}
                    </SectionTitle>
                    {doses.length === 0 ? (
                        <Card>
                            <EmptyState compact icon={PartyPopper} title={L('আজ কোনো ওষুধ নেই', 'No medicines today')} text={L('প্রেসক্রিপশন যোগ করলে ওষুধের সময় এখানে দেখাবে।', 'Add a prescription and medicine times will show here.')} actionLabel={L('প্রেসক্রিপশন স্ক্যান', 'Scan prescription')} onAction={() => setScan(true)} />
                        </Card>
                    ) : (
                        // one line per dose, grouped সকাল / দুপুর / বিকেল / রাত (Medisafe / MyTherapy / Apple Medications all group
                        // by time) — the answers live in the row's popup, not a big button on every card (walkthrough 2026-11-26)
                        <div className="space-y-3">
                            {Object.values(
                                doses.reduce((g, d) => {
                                    const sl = slotOfTime(d.time);
                                    (g[sl.key] ||= { slot: sl, items: [] }).items.push(d);
                                    return g;
                                }, {}),
                            ).map(({ slot, items }) => {
                                // "সব খেয়েছি" only once that time has come (from 30 min before) — at 1 pm a stray tap on the night group
                                // would mark tonight's doses taken and stop their reminder
                                const open = items.filter((d) => openDose(d) && d.time <= hmMinus(nowHm, -30));
                                return (
                                    <Card key={slot.key} className="overflow-hidden p-0">
                                        <div className="flex min-h-11 items-center justify-between gap-2 border-b border-line px-3 py-1.5">
                                            <span className="text-[15px] font-semibold">
                                                {slot.icon} {slot.bn}
                                            </span>
                                            {open.length > 1 && (
                                                <Button size="sm" variant="outline" onClick={() => open.forEach((d) => pat_logDose(d.key, 'taken'))}>
                                                    <Check className="h-4 w-4" /> {L('সব খেয়েছি', 'Took all')}
                                                </Button>
                                            )}
                                        </div>
                                        <ul className="divide-y divide-line">
                                            {items.map((d) => {
                                                const sv = d.log?.status;
                                                const isLate = openDose(d) && d.time < hmMinus(nowHm, 30);
                                                const tag =
                                                    sv === 'taken' ? [L('✓ খেয়েছেন', '✓ Taken'), 'text-emerald-700'] : sv === 'assumed' ? [L('✓ ধরে নেওয়া', '✓ Assumed'), 'text-emerald-600'] : sv === 'missed' ? [L('খাননি', 'Missed'), 'text-rose-700'] : sv === 'skipped' ? [L('বাদ', 'Skipped'), 'text-muted'] : sv === 'snoozed' ? [L('⏰ পরে', '⏰ Later'), 'text-amber-700'] : isLate ? [L('⚠ বাকি', '⚠ Pending'), 'text-amber-700'] : null;
                                                return (
                                                    <li key={d.key}>
                                                        <button type="button" onClick={() => setDoseSheet(d.key)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left active:bg-slate-50">
                                                            {pic(d)}
                                                            <span className="min-w-0 flex-1">
                                                                <span className={cx('block truncate text-[15px] font-semibold', sv === 'taken' && 'text-muted')}>{medLabel(d.item, medicineById)}</span>
                                                                <span className="block truncate text-[13px] text-slate-600">
                                                                    {time12(d.time)} · {doseText(d.item.dose)} · {d.item.timing}
                                                                </span>
                                                            </span>
                                                            {tag && <span className={cx('shrink-0 text-sm font-semibold', tag[1])}>{tag[0]}</span>}
                                                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                    {others.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                            {others.map(({ m, left }) => (
                                <button key={m.id} onClick={() => pat_setMember(m.id)} className="flex h-11 items-center gap-2 rounded-full bg-white px-2 pr-3 text-sm ring-1 ring-line">
                                    <Avatar person={m} size="sm" /> {memberName(m.id)}: {L(`${bnDigits(left)}টি ওষুধ বাকি`, `${bnDigits(left)} doses left`)}
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                {/* As-needed (SOS / PRN) — right under today's medicine */}
                <div className="order-[11] lg:order-none empty:hidden">
                    <PrnSection memberId={active.id} compact />
                </div>

            </div>

            {/* ---------- right column (phone: below today's medicine): to-dos that can wait, the next visit ---------- */}
            <div className="contents lg:block lg:space-y-5">
                {/* ---- not urgent: buying, a quick answer, blood nearby — after today's medicine ---- */}
                {/* মাসিক প্যাকেট from the pharmacy (self or family) — date, list, price, one-tap answer */}
                <div className="order-[8] lg:order-none empty:hidden">
                    <MyPackets />
                </div>

                {/* Course finished — clear end + what to do if not better */}
                {finished.length > 0 && (
                    <Card className="order-[9] lg:order-none border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                        <b>{L('কোর্স শেষ:', 'Course done:')}</b> {finished.map(({ it }) => `${medLabel(it, medicineById)} (${L(`${bnDigits(it.days)} দিন`, `${bnDigits(it.days)} days`)})`).join(', ')}{L('। পুরো কোর্স শেষ করার জন্য ধন্যবাদ। ভালো না লাগলে বা আবার সমস্যা হলে ডাক্তার দেখান।', '. Thank you for finishing the whole course. If you still feel unwell or the problem comes back, see a doctor.')}
                        <Button variant="outline" className="mt-2 w-full bg-white" onClick={() => navigate('/patient/doctors?tab=find')}>
                            <Stethoscope className="h-4 w-4" /> {L('ডাক্তার দেখান', 'See a doctor')}
                        </Button>
                    </Card>
                )}

                {/* Follow-up day from the prescription */}
                {fuDue && (
                    <Card className="order-[7] lg:order-none border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">
                        <b>{L('আবার দেখানোর সময়:', 'Time for a follow-up:')}</b> {doctors.find((x) => x.id === fuDue.r.doctorId)?.name || L('ডাক্তার', 'The doctor')} {L(`বলেছিলেন ${bnDigits(fuDue.r.followUpDays)} দিন পর (${fmtDate(fuDue.due)})।`, `said after ${bnDigits(fuDue.r.followUpDays)} days (${fmtDate(fuDue.due)}).`)}
                        <Button className="mt-2 w-full" onClick={() => navigate(fuDue.r.doctorId ? `/patient/doctors?tab=find&doctor=${fuDue.r.doctorId}` : '/patient/doctors?tab=find')}>
                            <CalendarPlus className="h-4 w-4" /> {L('সিরিয়াল নিন', 'Book a serial')}
                        </Button>
                    </Card>
                )}

                {/* Follow-up check-in — gone once answered "ভালো" today; a worse answer stays with its next step */}
                {fuRx && (!todaysCheckin || todaysCheckin.priority !== 'green') && (
                    <Card className="order-[5] lg:order-none overflow-hidden">
                        <div className="bg-gradient-to-r from-brand-700 to-brand-500 px-4 py-3 text-white">
                            <div className="text-xs opacity-80">{L('ফলো-আপ', 'Follow-up')} · {doctors.find((d) => d.id === fuRx.doctorId)?.name}</div>
                            <div className="text-[17px] font-semibold">{L('আগের তুলনায় কেমন আছেন?', 'How are you compared to before?')}</div>
                            <div className="text-xs opacity-80">{fuRx.diagnosis || fuRx.complaint}</div>
                        </div>
                        <div className="p-3">
                            {todaysCheckin ? (
                                <div className={cx('rounded-xl p-3 text-sm', todaysCheckin.priority === 'green' ? 'bg-emerald-50 text-emerald-800' : todaysCheckin.priority === 'yellow' ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-800')}>
                                    <div className="font-semibold">{L('আপনার উত্তর', 'Your answer')}: {todaysCheckin.answer}</div>
                                    {todaysCheckin.priority === 'green' ? (
                                        <div>{L('ধন্যবাদ! ওষুধ নিয়মমতো চালিয়ে যান।', 'Thank you! Keep taking your medicines as told.')}</div>
                                    ) : (
                                        <>
                                            <div>{L('✓ ডাক্তারকে জানানো হয়েছে', '✓ The doctor has been told')} — {todaysCheckin.priority === 'red' ? L('জরুরি লিস্টে আছেন', "you're on the urgent list") : L('দেখে জানাবেন', 'they will check and reply')}{L('।', '.')}</div>
                                            <Button variant={todaysCheckin.priority === 'red' ? 'danger' : 'amber'} className="mt-2" onClick={() => navigate('/patient/doctors?tab=now')}>
                                                {L('এখনই ডাক্তার দেখান', 'See a doctor now')}
                                            </Button>
                                        </>
                                    )}
                                </div>
                            ) : (
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        ['ভালো', '😊', 'bg-emerald-50 text-emerald-800 ring-emerald-200', 'Better'],
                                        ['একই', '😐', 'bg-amber-50 text-amber-800 ring-amber-200', 'Same'],
                                        ['খারাপ', '😟', 'bg-rose-50 text-rose-800 ring-rose-200', 'Worse'],
                                    ].map(([a, e, c, en]) => (
                                        <button key={a} onClick={() => pat_checkin({ patientId: active.id, rxId: fuRx.id, doctorId: fuRx.doctorId, answer: a })} className={cx('flex h-16 flex-col items-center justify-center rounded-xl ring-1 active:scale-95', c)}>
                                            <span className="text-xl" aria-hidden="true">
                                                {e}
                                            </span>
                                            <span className="text-sm font-semibold">{L(a, en)}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </Card>
                )}

                {/* Refill — one card, one line per medicine that is ending / ran out (one tap: buy · "এখনো আছে") */}
                {dueCourses.length > 0 && (
                    <Card className="order-[6] lg:order-none border-amber-200 bg-amber-50/60 px-3 pt-2">
                        <div className="flex items-center gap-2 pt-1 text-sm font-semibold text-amber-900">
                            <Repeat className="h-4 w-4" /> {L('ওষুধ শেষ হতে চলেছে', 'Medicines running out')}
                        </div>
                        <MedCourses rows={dueCourses.slice(0, 2)} compact who={(r) => `· ${r.src === 'counter' ? r.who : memberName(r.patientId)}`} />
                        {dueCourses.length > 2 ? (
                            <Link to="/patient/reminders?tab=refill" className="flex min-h-11 items-center text-sm font-medium text-amber-900 underline">
                                {L(`আরও ${bnDigits(dueCourses.length - 2)}টা ওষুধ`, `${bnDigits(dueCourses.length - 2)} more medicines`)}
                            </Link>
                        ) : (
                            <div className="pb-2" />
                        )}
                    </Card>
                )}

                {/* blood needed nearby (only when open in the area); the area feed is the কমিউনিটি tab */}
                <div className="order-[14] lg:order-none empty:hidden">
                    <HealthFeed bloodOnly />
                </div>

                {/* Next visit — only today / tomorrow; booking is the "ডাক্তার দেখান" button, list under ডাক্তার → আমার সিরিয়াল */}
                {nextAppt && !callIsSoon(nextAppt) && new Date(nextAppt.at).getTime() - Date.now() < 2 * dayMs && (
                    <section className="order-[3] lg:order-none">
                        <SectionTitle action={<LinkButton to="/patient/doctors?tab=appts" arrow>{L('সব', 'All')}</LinkButton>}>{L('পরের ডাক্তার দেখানো', 'Next doctor visit')}</SectionTitle>
                        <Link to="/patient/doctors?tab=appts" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 active:bg-slate-50">
                            <div className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-2xl', nextAppt.mode === 'video' ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700')}>
                                {nextAppt.mode === 'video' ? <Video className="h-5 w-5" /> : <MapPin className="h-5 w-5" />}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-semibold">{apptDoc?.name}</div>
                                <div className="text-[13px] text-muted">
                                    {isToday(nextAppt.at) ? L('আজ', 'Today') : fmtDate(nextAppt.at)} {fmtTime(nextAppt.at)} · {memberName(nextAppt.patientId)} · {L('সিরিয়াল', 'Serial')} {bnDigits(nextAppt.serial)}
                                </div>
                                <LiveSerial appt={nextAppt} doc={apptDoc} />
                            </div>
                            <span className="shrink-0 text-sm font-medium text-brand-700">{nextAppt.mode === 'video' ? L('কলে যোগ দিন', 'Join call') : L('দেখুন', 'View')}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                        </Link>
                    </section>
                )}
            </div>

            <ScanRxSheet open={scan} onClose={() => setScan(false)} />
            <SkipSheet dose={skip} onClose={() => setSkip(null)} />
            {buyFor && <BuySheet memberId={buyFor} onClose={() => setBuyFor(null)} />}
            {timeDose && <DoseTimeSheet key={timeDose.key} dose={timeDose} onClose={() => setTimeDose(null)} />}
            {/* the picture, big: "এই ওষুধটা" — name and when, read aloud too */}
            {(() => {
                const d = doses.find((x) => x.key === bigPic);
                if (!d) return null;
                const { med, ph } = picOf(d.item);
                const own = !!st.pat_medPhotos?.[picKey(d.item)];
                const name = medLabel(d.item, medicineById);
                return (
                    <PtModal open onClose={() => setBigPic(null)} title={L('এই ওষুধটা', 'This medicine')}>
                        <div className="space-y-3 text-center">
                            {/* tap the picture (camera badge, like a profile photo) → their own pack's photo, only they see it */}
                            <div className="flex justify-center">
                                <MedPhotoEdit
                                    med={med}
                                    placeholder={ph}
                                    size={240}
                                    onChange={(img) => pat_setMedPhoto(picKey(d.item), img)}
                                    onReset={() => pat_setMedPhoto(picKey(d.item), '')}
                                    resetText={med.imageUrl ? L('Admin-এর ছবি দেখান', "Show Admin's photo") : L('ছবি মুছুন', 'Delete photo')}
                                />
                            </div>
                            <p className="text-sm text-slate-600">{own ? L('আপনার তোলা ছবি — শুধু আপনি দেখবেন', 'Your own photo — only you see it') : med.imageUrl ? L('প্যাকেট অন্যরকম? ছবিতে চেপে নিজেরটা তুলুন', 'Pack looks different? Tap the picture and take your own') : L('ছবিতে চেপে প্যাকেটের ছবি তুলুন — দেখে চিনতে সুবিধা', 'Tap the picture to photograph the pack — easier to recognise')}</p>
                            <div className="text-2xl font-semibold">{name}</div>
                            <div className="text-[17px] text-slate-700">
                                {slotOfTime(d.time).icon} {time12(d.time)} · {doseText(d.item.dose)} · {d.item.timing}
                            </div>
                            <div className="flex justify-center">
                                <ListenButton text={`${name}। ${time12(d.time)}। ${doseLineBn(d.item)}`} />
                            </div>
                        </div>
                    </PtModal>
                );
            })()}
            {/* one dose: how to take it + every answer (খেয়েছি · পরে · বাদ · খাইনি · ভুল হলে ফেরত) + BP / sugar where it helps */}
            {(() => {
                const d = doses.find((x) => x.key === doseSheet);
                if (!d) return null;
                const name = medLabel(d.item, medicineById);
                const sv = d.log?.status;
                const done = ['taken', 'missed', 'skipped'].includes(sv);
                const answer = (status) => (pat_logDose(d.key, status), setDoseSheet(null));
                return (
                    <PtModal open onClose={() => setDoseSheet(null)} title={name}>
                        <div className="space-y-3">
                            <div className="flex justify-center">
                                {pic(d, 140, 'rounded-2xl')}
                            </div>
                            <p className="text-[15px] font-medium">
                                {slotOfTime(d.time).icon} {time12(d.time)} · {doseText(d.item.dose)} · {d.item.timing}
                            </p>
                            <p className="text-sm text-slate-700">{doseLineBn(d.item)}</p>
                            <button type="button" onClick={() => (setTimeDose(d), setDoseSheet(null))} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-slate-50 px-3 text-left text-sm ring-1 ring-line">
                                <AlarmClock className="h-4 w-4 shrink-0 text-brand-700" />
                                <span className="min-w-0 flex-1">
                                    {L(`প্রতিদিন ${time12(d.time)}-এ মনে করাই`, `We remind you every day at ${time12(d.time)}`)}{d.own ? L(' (আপনার সময়)', ' (your time)') : ''}
                                </span>
                                <span className="font-semibold text-brand-700">{L('সময় বদলান', 'Change time')}</span>
                            </button>
                            {d.rx.manual && <Badge>{L('নিজে যোগ করা', 'Added by you')}</Badge>}
                            {d.rx.paper && <Badge>{L('কাগজের প্রেসক্রিপশন', 'Paper prescription')}</Badge>}
                            {healthLog(d.item.medicineId) && (
                                <Link to="/patient/records?tab=vitals" className="block text-sm font-medium text-brand-700 underline">
                                    {healthLog(d.item.medicineId)} — {L('ডাক্তার দেখলে কাজে লাগবে', 'helps when the doctor checks')}
                                </Link>
                            )}
                            {sv === 'assumed' && <p className="text-sm text-emerald-800">{L('টিক দেননি — “খেয়েছেন” ধরে নেওয়া হয়েছে। ঠিক থাকলে “খেয়েছি” চাপুন, না খেয়ে থাকলে “খাইনি”।', 'Not ticked — taken as “taken”. If right, tap “Taken”; if not, tap “Didn’t take”.')}</p>}
                            {sv === 'snoozed' && <p className="text-sm text-amber-700">⏰ {L(`${fmtTime(d.log.until)}-এ আবার মনে করাবো`, `We'll remind you again at ${fmtTime(d.log.until)}`)}</p>}
                            {sv === 'skipped' && d.log.reason && <p className="text-sm text-muted">{L('কারণ', 'Reason')}: {d.log.reason}</p>}
                            {done ? (
                                <>
                                    <StatusBadge status={sv} map={DOSE_MAP} />
                                    <Button variant="outline" className="w-full" onClick={() => (pat_undoDose(d.key), setDoseSheet(null))}>
                                        {L('ভুল হয়েছে? বাতিল করুন', 'A mistake? Undo')}
                                    </Button>
                                </>
                            ) : (
                                <div className="space-y-2">
                                    <Button size="lg" className="w-full" onClick={() => answer('taken')}>
                                        <Check className="h-5 w-5" /> {L('খেয়েছি', 'Taken')}
                                    </Button>
                                    <div className="grid grid-cols-3 gap-2">
                                        <Button variant="outline" onClick={() => answer('snoozed')}>
                                            <AlarmClock className="h-4 w-4" /> {L('পরে', 'Later')}
                                        </Button>
                                        <Button variant="outline" onClick={() => (setSkip({ key: d.key, name }), setDoseSheet(null))}>
                                            <SkipForward className="h-4 w-4" /> {L('বাদ', 'Skip')}
                                        </Button>
                                        <Button variant="outline" onClick={() => answer('missed')}>
                                            <X className="h-4 w-4" /> {L('খাইনি', "Didn't take")}
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </PtModal>
                );
            })()}
        </div>
    );
}
