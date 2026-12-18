import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus, Video, Stethoscope, Check, Banknote, PhoneCall, ListOrdered, Undo2 } from 'lucide-react';
import { ActionMenu, Badge, Button, Card, ChipTabs, EmptyState, Modal, PageHeader, StatusBadge } from '../../ui/kit';
import { SwapIn, attnClass } from '../../ui/Motion';
import { CareChip as Chip } from '../../ui/CareQuestion';
import SerialPeople, { emptyPeople, peopleCount, peopleOf } from '../../ui/SerialPeople';
import { fullPhone, reachOf, reachLabel } from '../../lib/contact';
import { dayPlan, dueAtChamber } from '../../lib/booking';
import { digits, fmtDate, fmtTime, isToday, taka, lx } from '../../lib/format';
import { D, useDoc, ageSex, MODE_LABEL } from './lib';
import { PatientPicker } from './common';
import { useStore } from '../../mock/store';
import { orgAccess } from '../../mock/slices/orgStaff';
import { pendingReportsFor } from '../../mock/slices/patient';
import { lineOrder, chamberDayOf, andList } from '../../mock/slices/chamberDay';
import { bookingLimits, chamberPlan } from '../../lib/booking';

const WD_SHORT = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const WD_LONG = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const WD_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WD_LONG_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Days a serial can be given in this chamber: আজ (only when the chamber sits today and today's sitting is not over), then
 * the next sitting days (max 5 chips in all, looking 3 weeks ahead). Leave days are skipped.
 * → [{ key, iso, today, short: "শনি ২২/১১", long: "শনিবার ২২/১১", full }]
 */
function sitDays(me, ch, appointments, max = 5) {
    if (!ch) return [];
    const out = [];
    for (let i = 0; i < 21 && out.length < max; i++) {
        const d = new Date();
        if (i) d.setHours(12, 0, 0, 0);
        d.setDate(d.getDate() + i);
        // today: the real clock decides "over"; other days: from midnight (the doctor's lead time does not apply to the desk)
        const p = dayPlan(me, ch, d.toISOString(), appointments, { now: i ? new Date(new Date(d).setHours(0, 0, 0, 0)) : new Date(Date.now() - bookingLimits(me).leadMin * 60e3) });
        if (!p.sits || p.leave || (i === 0 && p.closed)) continue;
        const dm = lx(`${digits(d.getDate(), 'bn')}/${digits(d.getMonth() + 1, 'bn')}`, `${d.getDate()}/${d.getMonth() + 1}`);
        out.push({ key: d.toDateString(), iso: d.toISOString(), today: i === 0, short: i === 0 ? lx(`আজ ${dm}`, `Today ${dm}`) : `${lx(WD_SHORT[d.getDay()], WD_SHORT_EN[d.getDay()])} ${dm}`, long: `${lx(WD_LONG[d.getDay()], WD_LONG_EN[d.getDay()])} ${dm}`, full: p.mode === 'serial' && p.left <= 0 });
    }
    return out;
}

export default function Queue() {
    const nav = useNavigate();
    const { me, appointments, patientOf, setAppointmentStatus, doc_addWalkIn, doc_finishAppointment, doc_markPaid, notify, isProvider, careCases = [], networkPharmacies = [] } = useDoc();
    const st = useStore();
    const { L } = st;
    const mineOnline = appointments.filter((a) => a.doctorId === me.id && a.mode !== 'chamber' && a.status !== 'done' && new Date(a.at) > new Date(Date.now() - 864e5));
    // Today's online calls live HERE (one place): the home's "অনলাইন কল" item opens ?tab=online; also opens there when a
    // case from a pharmacy/provider is waiting (Care Desk → doctor demo). Each call then opens /doctor/consult/:id.
    const [params] = useSearchParams();
    const [tab, setTab] = useState(() => (params.get('tab') === 'online' || mineOnline.some((a) => a.caseId && (a.bookedBy || a.referredBy)) ? 'online' : 'chamber'));
    // ?add=1 (the assistant's home "সিরিয়াল দিন") → the serial sheet opens at once
    const [pick, setPick] = useState(() => params.get('add') === '1');
    const [doneOpen, setDoneOpen] = useState(false);

    const mine = appointments.filter((a) => a.doctorId === me.id);
    // Same calling order as the pharmacy desk: serial, but a late comer put back sits after the next 2 (lineOrder).
    const chamberAll = mine.filter((a) => a.mode === 'chamber' && isToday(a.at)).sort((a, b) => lineOrder(a) - lineOrder(b));
    // Morning at the own clinic, evening at a pharmacy: each place has its OWN line and numbers. The doctor is in one place
    // at a time → show one line, defaulting to where the doctor is now (someone inside › sitting hours now › arrived).
    const placeIds = [...new Set(chamberAll.map((a) => a.chamberId).filter(Boolean))];
    const hereNow = (id) => {
        const ch = me.chambers.find((c) => c.id === id);
        const ranges = (ch && chamberPlan(me, ch).weekly[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()]]) || [];
        const hm = new Date().toTimeString().slice(0, 5);
        return ranges.some((r) => r.split('-')[0] <= hm && hm <= r.split('-')[1]);
    };
    const defaultPlace =
        placeIds.find((id) => chamberAll.some((a) => a.chamberId === id && a.status === 'in') && hereNow(id)) ||
        placeIds.find(hereNow) ||
        placeIds.find((id) => chamberDayOf(st, id).status === 'arrived') ||
        placeIds[0];
    const [placePick, setPlace] = useState(null);
    const placeId = placeIds.includes(placePick) ? placePick : defaultPlace;
    const chamber = placeIds.length > 1 ? chamberAll.filter((a) => a.chamberId === placeId || !a.chamberId) : chamberAll;
    const online = mine.filter((a) => a.mode !== 'chamber' && a.status !== 'done' && new Date(a.at) > new Date(Date.now() - 864e5)).sort((a, b) => a.at.localeCompare(b.at));
    const col = (st) => chamber.filter((a) => (st === 'waiting' ? ['waiting', 'confirmed'].includes(a.status) : a.status === st));
    const nowIn = col('in')[0];

    // Same action as the pharmacy chamber desk (one side or both): the one inside is done, the next goes in, the patient two
    // places behind gets "এখন রওনা দিন" by SMS, and the shop's screen moves too.
    // The doctor (who writes the Rx) goes straight into the called patient's page — one tap instead of two.
    // An assistant (reception) only calls; they stay on the queue.
    const acc = orgAccess(st, 'doctor');
    const canRx = acc.can('rx') && !isProvider;
    // ক্যাশ / bKash buttons: the assistant (staff) takes fees at the desk; on the doctor's own screen only a patient already
    // seen who has not paid shows them (the doctor's screen stays for calling and seeing patients)
    const isStaff = !acc.isOwner;
    const callNext = () => {
        const next = col('waiting')[0];
        if (!next && !nowIn) return notify(L('অপেক্ষায় কেউ নেই', 'Nobody waiting'), 'error');
        const chId = (next || nowIn).chamberId;
        // the store decides who goes in (same line as the shop desk; the 30 s double-tap guard may say no) → open THAT one
        let called = null;
        if (chId) called = st.ch_callNext(me.id, chId, { by: 'ডাক্তার' });
        else {
            if (nowIn) doc_finishAppointment(nowIn.id);
            if (next) setAppointmentStatus(next.id, 'in');
            if (next) notify(L(`সিরিয়াল ${digits(next.serial)} ডাকা হয়েছে — সহকারী জানবে`, `Serial ${digits(next.serial)} called — the assistant will know`));
            called = next?.id;
        }
        if (called && canRx) nav(`${D}/consult/${called}`);
    };

    const placeOf = (a) => me.chambers.find((c) => c.id === a.chamberId);
    const multiPlace = new Set(chamber.map((a) => a.chamberId)).size > 1;
    const shopOf = (a) => placeOf(a)?.pharmacyId && networkPharmacies.find((x) => x.id === placeOf(a).pharmacyId);
    // Own chamber → the doctor/assistant takes the fee here (ক্যাশ / bKash). Pharmacy chamber → the shop takes it.
    const feeDue = (a) => !shopOf(a) && !a.paid && a.fee > 0 && a.feeRule !== 'free_followup';

    // the patient's reports this doctor asked for — already in the app, so no paper and no time lost at the desk
    const ReportBadge = ({ a }) => {
        const n = pendingReportsFor(st, a.patientId, a.doctorId).length;
        return n ? <Badge tone="amber">{L('রিপোর্ট আছে', 'Reports')} ({digits(n)})</Badge> : null;
    };

    const Row = ({ a }) => {
        const p = patientOf(a.patientId);
        const reach = reachOf(st, a);
        const waitingRow = ['waiting', 'confirmed'].includes(a.status);
        const place = placeOf(a);
        const shop = shopOf(a);
        const ownFee = feeDue(a);
        const feeButtons = ownFee && (isStaff || a.status === 'done');
        const more = [
            ownFee && a.status !== 'done' && { key: 'paid', label: L('ফি নেওয়া হয়েছে', 'Fee taken'), icon: Banknote, onSelect: () => doc_markPaid(a.id) },
            a.status === 'in' && { key: 'done', label: L('শেষ করুন', 'Finish'), icon: Check, onSelect: () => doc_finishAppointment(a.id) },
            // out of turn (emergency / very old) — through the same line: the one inside is finished, the live page moves
            waitingRow && a.chamberId && { key: 'now', label: L('এখনই ডাকুন (জরুরি)', 'Call now (urgent)'), icon: PhoneCall, onSelect: () => { const id = st.ch_callNext(me.id, a.chamberId, { by: 'ডাক্তার', pick: a.id }); if (id && canRx) nav(`${D}/consult/${id}`); } },
            canRx && { key: 'tl', label: L('রোগীর ইতিহাস', 'Patient history'), onSelect: () => nav(`${D}/patients/${a.patientId}`) },
            waitingRow && { key: 'cancel', label: L('সিরিয়াল বাতিল', 'Cancel serial'), danger: true, confirm: { title: L('সিরিয়াল বাতিল করবেন?', 'Cancel this serial?'), body: L(`${p?.name} — সিরিয়াল ${digits(a.serial)}`, `${p?.name} — serial ${digits(a.serial)}`), confirmText: L('হ্যাঁ, বাতিল', 'Yes, cancel') }, onSelect: () => st.doc_cancelSerial(a.id) },
        ].filter(Boolean);
        return (
            <Card className="p-3">
                <div className="flex items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-base font-bold tabular-nums" aria-label={L(`সিরিয়াল ${digits(a.serial)}`, `Serial ${digits(a.serial)}`)}>
                        {digits(a.serial)}
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium">{p?.name}</span>
                            <ReportBadge a={a} />
                            {a.walkIn && <Badge>{L('সরাসরি এসেছেন', 'Walk-in')}</Badge>}
                            {a.groupId && <Badge tone="violet">{L('একসাথে', 'Together')} {chamber.filter((x) => x.groupId === a.groupId).map((x) => digits(x.serial)).join('+')}</Badge>}
                            {a.chamberId && a.status !== 'done' && (
                                <span data-tip={reach.kind === 'app' ? L('ডাক পড়ার আগে অ্যাপে খবর পাবেন', 'Gets an app notice before being called') : reach.kind === 'sms' ? L('ডাক পড়ার আগে SMS যাবে', 'Gets an SMS before being called') : L('ফোন নেই — নাম ধরে ডাকুন', 'No phone — call out the name')}>
                                    <Badge tone={reach.kind === 'app' ? 'green' : 'slate'}>{reachLabel(reach)}</Badge>
                                </span>
                            )}
                            {p?.allergies?.length > 0 && <Badge tone="red">{L('অ্যালার্জি', 'Allergy')}</Badge>}
                        </div>
                        <div className="text-xs text-muted">
                            {ageSex(p)} · {digits(p?.phone || '')} · {fmtTime(a.at)}
                            {/* booked by someone else (son for father) → who to call */}
                            {reach.name && reach.name !== p?.name && L(` · যোগাযোগ: ${reach.name}`, ` · Contact: ${reach.name}`)}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                            {a.feeRule === 'free_followup' ? (
                                <Badge tone="green">{L('ফ্রি ফলো-আপ', 'Free follow-up')} · {taka(0)}</Badge>
                            ) : (
                                <>
                                    {L('ফি', 'Fee')} {taka(a.fee)} {a.feeRule === 'followup' && <Badge tone="blue">{L('ফলো-আপ ফি', 'Follow-up fee')}</Badge>} ·{' '}
                                    {a.paid ? <span className="text-emerald-700">{L('দিয়েছেন', 'Paid')}{a.paidMethod ? ` · ${a.paidMethod === 'bkash' ? 'bKash' : L('ক্যাশ', 'Cash')}` : ''}</span> : shop ? <span className="text-slate-600">{L(`${shop.name}-এ দেবেন`, `Pays at ${shop.name}`)}</span> : <span className="text-amber-700">{a.advance ? L(`অগ্রিম ${taka(a.advance)} অ্যাপে · নিতে হবে ${taka(dueAtChamber(a))}`, `Advance ${taka(a.advance)} in app · collect ${taka(dueAtChamber(a))}`) : L('বাকি', 'Due')}</span>}
                                </>
                            )}
                            {multiPlace && place && <Badge>{place.name}</Badge>}
                        </div>
                        {a.feeNote && <div className="mt-0.5 text-[11px] text-muted">{a.feeNote}</div>}
                    </div>
                    <ActionMenu items={more} label={L('আরও কাজ', 'More actions')} />
                </div>
                {feeButtons && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted">{L('ফি নিলেন?', 'Fee taken?')}</span>
                        <Button variant="outline" onClick={() => doc_markPaid(a.id, 'cash')}>
                            <Banknote className="h-4 w-4" /> {L('ক্যাশ', 'Cash')} {taka(dueAtChamber(a))}
                        </Button>
                        <Button variant="outline" onClick={() => doc_markPaid(a.id, 'bkash')}>
                            bKash
                        </Button>
                    </div>
                )}
                {/* a booking with no chamber line (old walk-in) still needs its own call button */}
                {waitingRow && !a.chamberId && (
                    <Button className="mt-3 w-full sm:w-auto" variant="outline" onClick={() => setAppointmentStatus(a.id, 'in')}>
                        <PhoneCall className="h-4 w-4" /> {L('ভেতরে ডাকুন', 'Call in')}
                    </Button>
                )}
                {a.status === 'in' && canRx && (
                    <Button className="mt-3 w-full sm:w-auto" onClick={() => nav(`${D}/consult/${a.id}`)}>
                        <Stethoscope className="h-4 w-4" /> {L('রোগী দেখুন', 'See patient')}
                    </Button>
                )}
                {a.status === 'missed' && a.chamberId && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                        <Button className="w-full sm:w-auto" variant="outline" onClick={() => st.ch_requeue(a.id)}>
                            <Undo2 className="h-4 w-4" /> {L('এসেছেন — ২ জনের পরে', 'Arrived — after the next 2')}
                        </Button>
                        <button type="button" onClick={() => st.ch_requeue(a.id, { after: 0 })} className="text-xs text-slate-600 underline">
                            {L('জরুরি / বয়স্ক? এখনই পরের জন', 'Urgent / elderly? Next right now')}
                        </button>
                    </div>
                )}
            </Card>
        );
    };

    return (
        <div>
            <PageHeader
                title="আজকের সিরিয়াল"
                en="Today's queue"
                subtitle={`${[...new Set(chamber.map((a) => placeOf(a)?.name).filter(Boolean))].join(' · ') || me.chambers.find((c) => !c.online && c.name !== 'Online')?.name || me.chambers[0]?.name} · ${fmtDate(new Date())}`}
                actions={
                    <Button variant="outline" onClick={() => setPick(true)}>
                        <UserPlus className="h-4 w-4" /> {L('রোগী যোগ করুন', 'Add patient')}
                    </Button>
                }
                primary={
                    // someone is waiting → the one next step glows once on open
                    <Button className={attnClass(col('waiting').length > 0)} onClick={callNext}>
                        <ListOrdered className="h-4 w-4" />
                        {canRx ? L('পরের জনকে ডাকুন ও দেখুন', 'Call and see the next') : L('পরের জনকে ডাকুন', 'Call the next')}
                    </Button>
                }
            />
            {!isProvider && (
                <ChipTabs
                    value={tab}
                    onChange={setTab}
                    items={[
                        { value: 'chamber', label: L('চেম্বার', 'Chamber'), count: digits(chamber.length) },
                        { value: 'online', label: L('অনলাইন কল', 'Online calls'), count: digits(online.length) },
                    ]}
                />
            )}

            <SwapIn k={isProvider ? 'chamber' : tab}>
            {tab === 'chamber' || isProvider ? (
                <>
                    {placeIds.length > 1 && (
                        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={L('কোন চেম্বারের লাইন', 'Which chamber line')}>
                            {placeIds.map((id) => (
                                <Chip key={id} on={placeId === id} onClick={() => setPlace(id)} className="min-h-10 px-3 text-sm">
                                    {me.chambers.find((c) => c.id === id)?.name} · {digits(chamberAll.filter((a) => a.chamberId === id && ['waiting', 'confirmed'].includes(a.status)).length)} {L('জন অপেক্ষায়', 'waiting')}
                                </Chip>
                            ))}
                        </div>
                    )}
                    {/* Who is in the room now — a big token like the number board on the chamber wall */}
                    {nowIn && (
                        <Card className="mb-4 flex flex-wrap items-center gap-4 border-brand-200 p-4">
                            <div className="rx-paper grid h-16 w-16 shrink-0 place-items-center rounded-2xl ring-1 ring-brand-200">
                                <span key={nowIn.serial} className="anim-tick font-display text-[2.2rem] leading-none text-brand-800">{digits(nowIn.serial)}</span>
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                                    <span className="pulse-ring h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" /> {L('এখন ভেতরে', 'Inside now')}
                                </div>
                                <div className="truncate text-lg font-semibold">{patientOf(nowIn.patientId)?.name}</div>
                                <div className="text-sm text-muted">{placeOf(nowIn)?.name}</div>
                            </div>
                            {canRx && (
                                <Button onClick={() => nav(`${D}/consult/${nowIn.id}`)}>
                                    <Stethoscope className="h-4 w-4" /> {L('রোগী দেখুন', 'See patient')}
                                </Button>
                            )}
                            {/* called but not in the room → one tap: আসেননি + the next is called */}
                            {nowIn.chamberId && (
                                <button type="button" onClick={() => st.ch_missed(nowIn.id, { by: 'ডাক্তার' })} className="min-h-11 w-full rounded-xl bg-white px-3 text-sm font-medium text-slate-700 ring-1 ring-line hover:bg-slate-50 sm:w-auto">
                                    {L('আসেননি? পরের জনকে ডাকুন', 'Not here? Call the next')}
                                </button>
                            )}
                        </Card>
                    )}
                    {col('missed').length > 0 && (
                        <div className="mb-4">
                            <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                                {L('আসেননি', 'Missed')} <Badge>{digits(col('missed').length)}</Badge>
                                <span className="text-xs font-normal text-muted">{L('পরে এলে "এসেছেন" — ২ জনের পরে বসবেন', 'If they come later, tap "Arrived" — they sit after the next 2')}</span>
                            </div>
                            <div className="grid gap-2 lg:grid-cols-3">
                                {col('missed').map((a) => (
                                    <Row key={a.id} a={a} />
                                ))}
                            </div>
                        </div>
                    )}
                    <div className="grid gap-4 lg:grid-cols-3">
                        {[
                            ['waiting', L('অপেক্ষায়', 'Waiting')],
                            ['in', L('ভেতরে', 'Inside')],
                            ['done', L('দেখা শেষ', 'Seen')],
                        ].map(([st, label]) => {
                            // seen patients fold into one line (40+ cards by night) — unpaid ones first when opened
                            const done = st === 'done';
                            const list = done ? [...col(st)].sort((x, y) => feeDue(y) - feeDue(x)) : col(st);
                            const owe = done ? list.filter(feeDue).length : 0;
                            return (
                                <div key={st}>
                                    {done && list.length > 0 ? (
                                        <button type="button" onClick={() => setDoneOpen((v) => !v)} aria-expanded={doneOpen} className="mb-2 flex min-h-10 w-full items-center gap-2 rounded-xl bg-slate-50 px-3 text-left text-sm font-semibold ring-1 ring-line">
                                            <span className="flex-1">
                                                {L(`দেখা শেষ ${digits(list.length, 'bn')} জন`, `Seen ${digits(list.length)}`)}
                                                {owe > 0 && <span className="font-medium text-amber-800">{L(` · ${digits(owe, 'bn')} জনের ফি বাকি`, ` · ${digits(owe)} fees due`)}</span>}
                                            </span>
                                            <span className="text-xs font-normal text-brand-700">{doneOpen ? L('বন্ধ করুন', 'Close') : L('দেখুন', 'Show')}</span>
                                        </button>
                                    ) : (
                                        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                                            {label} <Badge>{digits(list.length)}</Badge>
                                        </div>
                                    )}
                                    {(!done || doneOpen || !list.length) && (
                                        <div className="space-y-2">
                                            {list.map((a) => (
                                                <Row key={a.id} a={a} />
                                            ))}
                                            {!list.length && (
                                                <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">
                                                    {st === 'waiting' ? L('এখন কেউ অপেক্ষায় নেই', 'Nobody waiting now') : L('কেউ নেই', 'Nobody')}
                                                    {st === 'waiting' && (
                                                        <button type="button" onClick={() => setPick(true)} className="mt-1 block w-full text-brand-700 underline">
                                                            {L('সিরিয়াল দিন', 'Add serial')}
                                                        </button>
                                                    )}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </>
            ) : (
                <div className="space-y-2">
                    {online.map((a) => {
                        const p = patientOf(a.patientId);
                        const live = Math.abs(new Date(a.at) - Date.now()) < 45 * 60000 || a.status === 'in';
                        return (
                            <Card key={a.id} className="flex flex-wrap items-center gap-3 p-3">
                                <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
                                    <Video className="h-5 w-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1 font-medium">
                                        {p?.name} {a.caseId && <Badge tone="violet">{L('কেস', 'Case')} · {a.caseId}</Badge>} <ReportBadge a={a} />
                                        {a.bookedBy && <Badge tone="brand">{networkPharmacies.find((x) => x.id === a.bookedBy)?.name || a.bookedBy}{a.join === 'sms' ? L(' · রোগীর ফোন', ' · patient’s phone') : a.mode !== 'review' ? L(' · দোকান থেকে', ' · from pharmacy') : ''}</Badge>}
                                    </div>
                                    <div className="text-xs text-muted">
                                        {isToday(a.at) ? L('আজ', 'Today') : fmtDate(a.at)} {fmtTime(a.at)} · {MODE_LABEL[a.mode] || a.mode} · {a.fee ? <>{taka(a.fee)} {a.paid ? L('· টাকা দিয়েছেন', '· paid') : ''}</> : L('ফ্রি ফলো-আপ', 'Free follow-up')}
                                    </div>
                                    {careCases.find((c) => c.id === a.caseId)?.aiSummary && <div className="mt-1 line-clamp-2 text-xs text-violet-800">✨ {careCases.find((c) => c.id === a.caseId).aiSummary}</div>}
                                </div>
                                {a.paid ? <Badge tone={live ? 'green' : 'slate'}>{live ? L('এখন', 'Now') : L('পরে', 'Later')}</Badge> : <StatusBadge status="due" label={L('ফি বাকি', 'Fee due')} />}
                                <Button data-tour={a.caseId ? 'doc-case-join' : undefined} disabled={!a.paid} title={a.paid ? undefined : L('টাকা না দিলে শুরু করা যাবে না', 'Cannot start until paid')} onClick={() => nav(`${D}/consult/${a.id}`)}>
                                    {a.mode === 'review' ? L('কেস দেখুন', 'View case') : L('কলে যোগ দিন', 'Join call')}
                                </Button>
                            </Card>
                        );
                    })}
                    {!online.length && <EmptyState icon={Video} title={L('কোনো অনলাইন কল নেই', 'No online calls')} text={L('রোগী বা পল্লী চিকিৎসক বুক করলে এখানে আসবে।', 'Bookings by patients or village doctors come here.')} />}
                </div>
            )}
            </SwapIn>

            {pick === 'search' && <PatientPicker open onClose={() => setPick(false)} title={L('রোগী যোগ — নাম দিয়ে খুঁজুন', 'Add patient — search by name')} onPick={(pid) => doc_addWalkIn({ doctorId: me.id, patientId: pid })} />}
            {pick === true && <DoctorSerialSheet me={me} initialCh={placeId} onClose={() => setPick(false)} onSearch={() => setPick('search')} />}
        </div>
    );
}

/**
 * The doctor / assistant takes a call ("ডাক্তার সাহেবের সিরিয়াল দেবেন?") or someone walks in — same form as the pharmacy
 * desk (ui/SerialPeople.jsx): phone → known people (family on one phone), one or several, names of people without a phone.
 * Works for the doctor's own chamber and a pharmacy chamber alike (one line per chamber).
 */
function DoctorSerialSheet({ me, initialCh, onClose, onSearch }) {
    const st = useStore();
    const { L } = st;
    const places = (me.chambers || []).filter((c) => !c.online && c.name !== 'Online');
    const today = places.find((c) => dayPlan(me, c, new Date().toISOString(), st.appointments, { now: new Date(new Date().setHours(0, 0, 0, 0)) }).sits);
    // the line on screen first (the assistant at that desk), else the place the doctor sits today
    const [chId, setChId] = useState(places.some((c) => c.id === initialCh) ? initialCh : (today || places[0])?.id);
    const ch = places.find((c) => c.id === chId);
    // "শনিবার আসব" — callers often want another day: আজ (only if the chamber sits today and is not over) + the next 4
    // sitting days of this chamber; the first one is picked by itself. Leave days are left out; a full day says ভর্তি.
    const days = sitDays(me, ch, st.appointments);
    const [dayPick, setDay] = useState(null);
    const day = days.find((x) => x.key === dayPick) || days.find((x) => !x.full) || days[0];
    const [via, setVia] = useState('phone');
    const [who, setWho] = useState(emptyPeople);
    const [done, setDone] = useState(null);
    const count = peopleCount(st, who);
    const ok = ch && day && !day.full && count > 0 && (via === 'walkin' || fullPhone(who.phone));
    const save = () => {
        const r = st.ch_addSerial({ doctorId: me.id, chamberId: ch.id, people: peopleOf(st, who), phone: who.phone, via, by: 'ডাক্তারের চেম্বার', bookedBy: me.id, bookerType: 'doctor', date: day.iso });
        // the assistant reads it out on the call: "শনিবার ২২/১১ — সিরিয়াল ৭"
        if (r) setDone(L(`${day.today ? 'আজ' : day.long} — সিরিয়াল ${andList((r.serials || [r.serial]).map((n) => digits(n, 'bn')))}`, `${day.today ? 'Today' : day.long} — serial ${(r.serials || [r.serial]).map((n) => digits(n)).join(', ')}`));
    };
    const again = () => {
        setDone(null);
        setWho(emptyPeople);
    };
    if (done)
        return (
            <Modal
                open
                onClose={onClose}
                title={L('সিরিয়াল হয়েছে', 'Serial given')}
                subtitle={ch?.name}
                footer={
                    <Button size="lg" className="w-full" onClick={onClose}>
                        {L('ঠিক আছে', 'OK')}
                    </Button>
                }
            >
                <p className="rounded-2xl bg-emerald-50 p-4 text-center text-xl font-semibold text-emerald-900 ring-1 ring-emerald-200">{done}</p>
                <p className="mt-2 text-center text-xs text-muted">{via === 'phone' ? L('ফোনেই দিন আর নম্বর বলে দিন', 'Tell them the number on the phone') : L('রোগীকে নম্বরটা বলে দিন', 'Tell the patient the number')}</p>
                <button type="button" onClick={again} className="mt-3 block w-full text-center text-sm text-brand-700 underline">
                    {L('আরেকজনের সিরিয়াল দিন', 'Add another serial')}
                </button>
            </Modal>
        );
    return (
        <Modal
            open
            onClose={onClose}
            title={L('সিরিয়াল দিন', 'Add serial')}
            subtitle={`${ch?.name || ''} · ${day ? (day.today ? L('আজ', 'Today') : day.long) : L('এই চেম্বারে সামনে বসার দিন নেই', 'No upcoming sitting days at this chamber')}`}
            dirty={!!who.phone || count > 0}
            footer={
                <Button size="lg" className="w-full" disabled={!ok} onClick={save}>
                    <ListOrdered className="h-5 w-5" /> {count > 1 ? L(`সিরিয়াল দিন — ${digits(count, 'bn')} জন`, `Add serial — ${digits(count)} people`) : L('সিরিয়াল দিন', 'Add serial')}
                </Button>
            }
        >
            <div className="space-y-3">
                {places.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                        {places.map((c) => (
                            <Chip key={c.id} on={chId === c.id} onClick={() => { setChId(c.id); setDay(null); }} className="min-h-10 px-3 text-sm">
                                {c.name}
                            </Chip>
                        ))}
                    </div>
                )}
                {days.length > 0 && (
                    <div className="flex flex-wrap gap-2" role="group" aria-label={L('কোন দিন', 'Which day')}>
                        {days.map((x) => (
                            <Chip key={x.key} on={day?.key === x.key} disabled={x.full} onClick={() => setDay(x.key)} className={`min-h-10 px-3 text-sm${x.full ? ' opacity-50' : ''}`}>
                                {x.short}
                                {x.full ? L(' · ভর্তি', ' · full') : ''}
                            </Chip>
                        ))}
                    </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                    <Chip on={via === 'phone'} onClick={() => setVia('phone')} className="min-h-12 text-sm">
                        <PhoneCall className="mr-1 inline h-4 w-4" /> {L('ফোনে বলছেন', 'On the phone')}
                    </Chip>
                    <Chip on={via === 'walkin'} onClick={() => setVia('walkin')} className="min-h-12 text-sm">
                        <UserPlus className="mr-1 inline h-4 w-4" /> {L('সামনে আছেন', 'In person')}
                    </Chip>
                </div>
                <SerialPeople value={who} onChange={setWho} d={me} ch={ch} walkin={via === 'walkin'} />
                <button type="button" onClick={onSearch} className="text-xs text-slate-600 underline">
                    {L('ফোন জানা নেই? নাম দিয়ে খুঁজুন', 'No phone? Search by name')}
                </button>
            </div>
        </Modal>
    );
}
