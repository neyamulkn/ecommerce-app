// Patient booking sheet (Doctors tab + AI result): who → how (চেম্বার / ভিডিও / অডিও / লিখিত) → কবে, কখন → pay
// (bKash / Nagad / card, refund credit first) → booked. Patients always pay at booking — the platform holds it until the
// visit is done; no wallet. An open Care Case (e.g. the AI check just done) travels with the booking.
//
// Same booking engine as the pharmacy and the doctor's own preview (lib/booking.js + ui/WhenPicker.jsx): only the days the
// doctor sits in that place, up to how far ahead the doctor allows; booked times crossed out; chamber = সিরিয়াল number,
// online = exact time; the first sensible time is already picked. Small automation for non-tech patients:
//   • "আপনার সময়" shown big at the top — nothing to work out;
//   • if this doctor is far off, other doctors of the same department who are free sooner are offered in one tap;
//   • on pay the time is checked again — if someone just took it, the next free time is picked and the patient is told.

import { useState } from 'react';
import { MapPin, Sparkles, Zap, CalendarClock, ArrowRight } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button } from '../../ui/kit';
import { cx, taka } from '../../lib/format';
import { bookingFeeFor, feeFor } from '../../mock/slices/doctor';
import FeeBreakdown, { bookingFeeLine } from '../../ui/FeeBreakdown';
import { recentOpenCase } from '../../mock/slices/shared';
import { slotIso, inSpecialty, SPECIALTY_BN } from '../../lib/careEngine';
import { chamberAdvance, firstChamber, firstOnline, isOnline, onlineChamber as onlineCh, takesOnline, whenText, whenTextBn } from '../../lib/booking';
import { daysLine } from '../../ui/ChamberSerialSheet';
import WhenPicker, { useWhen, stillFree } from '../../ui/WhenPicker';
import { ME, MemberPicker, PaySheet, PtModal, bnDigits, creditAvailable, usePatient } from './common';

export const physical = (doc) => doc.chambers.filter((c) => !isOnline(c));
export const onlineChamber = (doc) => onlineCh(doc);
export const MODE_BN = { chamber: 'চেম্বার', video: 'ভিডিও', audio: 'শুধু অডিও', review: 'লিখিত (কেস রিভিউ)' };
const SHORT = { chamber: 'চেম্বারে', video: 'ভিডিও', audio: 'অডিও', review: 'লিখিত' };
const SHORT_EN = { chamber: 'Chamber', video: 'Video', audio: 'Audio', review: 'Written' };

const earliestOnline = firstOnline;

export function BookSheet({ doc: doc0, now: nowMode, onClose, onBooked, caseId, online, forId: forId0 }) {
    const st = useStore();
    const { appointments, doctors, bookAppointment, doc_bookSpecialist, pat_addPayment, pat_useCredit, careCases, notify, L } = st;
    const { active, memberName } = usePatient();
    const [docId, setDocId] = useState(doc0.id); // can switch to a doctor who is free sooner (same department)
    const doc = doctors.find((x) => x.id === docId) || doc0;
    const phys = physical(doc);
    // Not every doctor sees patients online. Such a doctor → chamber only (even from the AI's "online" list), with one plain
    // line saying so, and online doctors of the same department offered in one tap for those who can't travel.
    const net = takesOnline(doc);
    const [mode, setMode] = useState((online || nowMode || !phys.length) && net ? 'video' : 'chamber');
    const [chId, setChId] = useState(() => firstChamber(doc, appointments)?.ch.id || phys[0]?.id); // the place with the soonest free day
    const [forId, setForId] = useState(forId0 || active.id);
    const [pay, setPay] = useState(false);
    const modes = [...(phys.length && (!online || !net) ? ['chamber'] : []), ...(net ? ['video', 'audio', 'review'] : [])];
    const m = modes.includes(mode) ? mode : modes[0];
    const chamber = m === 'chamber' ? phys.find((c) => c.id === chId) || phys[0] : onlineCh(doc) || doc.chambers[0];
    const [w, setPick, days, nowOk] = useWhen(doc, chamber, appointments);
    // Follow-up fee rule (free window / follow-up fee) is applied automatically.
    const rule = feeFor(st, doc, forId, m, m === 'chamber' ? chamber?.id : undefined); // each chamber its own fee
    const fee = rule.fee;
    // ONE platform fee (Admin → ফি ও প্ল্যান): Free doctor → the doctor pays, the patient pays exactly the listed fee;
    // Pro doctor → a small সুবিধা ফি for Free patients (Plus/Care ৳0); launch offer → ৳0.
    const bf = bookingFeeFor(st, { doctorId: doc.id, bookerType: 'patient', bookerId: ME, fee });
    const total = fee + bf.amount;
    const linkedCase = caseId || recentOpenCase(st, forId);
    const cc = linkedCase && careCases.find((c) => c.id === linkedCase);
    const credit = creditAvailable(st);
    const asyncMode = m === 'review';
    const when = asyncMode ? slotIso(doc) : w?.iso || null;
    const ready = !!when;

    // "আগে খালি" — this doctor's first time is not today → offer up to 2 same-department doctors who are free sooner.
    const mine = !asyncMode && m !== 'chamber' ? (w ? { iso: w.iso } : null) : null;
    const isLate = !net || (m !== 'chamber' && !asyncMode && (!mine || new Date(mine.iso).toDateString() !== new Date().toDateString()));
    const sooner = isLate
        ? doctors
              .filter((x) => x.id !== doc.id && x.type !== 'provider' && x.verified && (inSpecialty(x, doc.specialty) || (doc.specialty === 'General Physician' && x.specialty === 'Medicine')))
              .map((x) => ({ x, e: earliestOnline(x, appointments) }))
              .filter((r) => r.e && (!mine || new Date(r.e.iso) < new Date(mine.iso)))
              .sort((a, b) => new Date(a.e.iso) - new Date(b.e.iso))
              .slice(0, 2)
        : [];

    // Someone took this time a moment ago → the next free time is picked and the patient is told (nothing to redo).
    const checkFree = () => {
        if (asyncMode || stillFree(doc, chamber, st.appointments, w)) return true;
        notify(L('এই সময়টা এইমাত্র অন্য কেউ নিয়েছেন — পরের খালি সময় বাছা হলো, দেখে নিন', 'Someone just took this time — the next free time is picked, please check'), 'error');
        setPick(null);
        setPay(false);
        return false;
    };

    const confirm = (method, creditUsed = 0, payAccount) => {
        if (!checkFree()) return;
        const at = when;
        const feeTxt = bf.amount ? ` + সুবিধা ফি ৳${bf.amount}` : '';
        let id;
        if (m === 'chamber') {
            id = bookAppointment({ doctorId: doc.id, patientId: forId, bookedBy: ME, mode: m, chamberId: chamber?.id, at, fee, feeRule: rule.rule, feeNote: rule.label, paid: true, payment: method, payAccount, bookerType: 'patient', bookerId: ME, creditUsed: creditUsed || undefined, bookingFee: bf });
        } else {
            id = doc_bookSpecialist({
                doctorId: doc.id, patientId: forId, caseId: linkedCase, mode: m, when: at, fee, paidBy: 'patient', method, from: 'patient', paid: true,
                bookerType: 'patient', bookerId: ME, creditUsed: creditUsed || undefined, caseStatus: 'doctor', bookingFee: bf, payAccount,
                log: `${doc.name} বুক — ${MODE_BN[m]} · ${whenTextBn(at)} · ৳${fee}${feeTxt} ${method}${creditUsed ? ` (ক্রেডিট ৳${creditUsed})` : ''} · রোগীর অ্যাপ থেকে · AI সারাংশ ডাক্তারের কাছে`,
            });
        }
        if (creditUsed) pat_useCredit(creditUsed, id);
        if (total > 0) pat_addPayment({ for: `${MODE_BN[m]} — ${doc.name} (${memberName(forId)}, ${id})${feeTxt}${creditUsed ? ` · ক্রেডিট ৳${creditUsed}` : ''}`, amount: total - creditUsed, method });
        setPay(false);
        onBooked(id);
    };

    // Chamber = pay at the chamber (the way people in BD are used to) — the same serial engine as the shop desk / public
    // page (ch_addSerial: duplicate + per-number guards, live serial, notifications). Paying now stays one tap away.
    const bookAtChamber = () => {
        if (!checkFree()) return;
        const me = (st.patients || []).find((p) => p.id === ME) || {};
        const r = st.ch_addSerial({ doctorId: doc.id, chamberId: chamber.id, people: [{ patientId: forId }], phone: me.phone, via: 'app', date: w.iso, bookedBy: ME, bookerType: 'patient', fee });
        if (r) {
            notify(L(`সিরিয়াল ${bnDigits(r.serial)} — ${whenText(r.at)} থেকে · ফি ${taka(fee)} চেম্বারে দেবেন`, `Serial ${bnDigits(r.serial)} — from ${whenText(r.at)} · pay fee ${taka(fee)} at the chamber`), 'success');
            onBooked(r.id);
        }
    };
    // The doctor may ask a small advance for app serials in this chamber (Doctor → সময় ও ফি): pay that now, the rest there.
    // advance = the whole fee → it is simply "pay now" (the normal paid booking below).
    const adv = m === 'chamber' ? chamberAdvance(doc, chamber, fee) : 0;
    const [payAdv, setPayAdv] = useState(false);
    const bookWithAdvance = (method, creditUsed = 0, payAccount) => {
        if (!checkFree()) return;
        const me = (st.patients || []).find((p) => p.id === ME) || {};
        const r = st.ch_addSerial({ doctorId: doc.id, chamberId: chamber.id, people: [{ patientId: forId }], phone: me.phone, via: 'app', date: w.iso, bookedBy: ME, bookerType: 'patient', fee, advance: { amount: adv, method, account: payAccount, creditUsed } });
        setPay(false);
        setPayAdv(false);
        if (!r) return;
        if (creditUsed) pat_useCredit(creditUsed, r.id);
        pat_addPayment({ for: `চেম্বারের অগ্রিম — ${doc.name} (${memberName(forId)}, ${r.id}) · বাকি ${taka(fee - adv)} চেম্বারে`, amount: adv - creditUsed, method });
        notify(L(`সিরিয়াল ${bnDigits(r.serial)} নিশ্চিত — ${whenText(r.at)} থেকে · অগ্রিম ${taka(adv)} দেওয়া, বাকি ${taka(fee - adv)} চেম্বারে দেবেন`, `Serial ${bnDigits(r.serial)} confirmed — from ${whenText(r.at)} · advance ${taka(adv)} paid, pay the rest ${taka(fee - adv)} at the chamber`), 'success');
        onBooked(r.id);
    };
    const payLater = m === 'chamber' && total > 0 && adv < fee;

    const yourTime = asyncMode ? L('ডাক্তার লিখে উত্তর দেবেন — সাধারণত আজকের মধ্যে', 'The doctor will reply in writing — usually today') : !w ? null : w.kind === 'now' ? L('এখনই — ১০ মিনিটের মধ্যে', 'Now — within 10 minutes') : w.kind === 'serial' ? L(`${whenText(w.iso)} থেকে · আপনার সিরিয়াল ${bnDigits(w.serial)}`, `From ${whenText(w.iso)} · your serial ${bnDigits(w.serial)}`) : whenText(w.iso);

    return (
        <>
            {/* one step at a time: the booking modal steps aside while the payment modal is open (no stacking) */}
            <PtModal
                open={!pay}
                onClose={onClose}
                title={nowMode && net ? L('এখনই ডাক্তার দেখান', 'See a doctor now') : online && net ? L('অনলাইনে ডাক্তার দেখান', 'See a doctor online') : net ? L('সিরিয়াল নিন', 'Book serial') : L('চেম্বারে সিরিয়াল নিন', 'Book serial at chamber')}
                subtitle={`${doc.name} · ${L(SPECIALTY_BN[doc.specialty] || doc.specialty, doc.specialty)}`}
                footer={
                    payLater ? (
                        <div className="space-y-1">
                            {adv > 0 ? (
                                <>
                                    <Button data-tour="pt-book-pay" className="w-full" size="lg" disabled={!ready} onClick={() => checkFree() && (setPayAdv(true), setPay(true))}>
                                        {!ready ? L('দিন বাছুন', 'Choose a day') : L(`${taka(adv)} দিয়ে সিরিয়াল নিশ্চিত করুন`, `Pay ${taka(adv)} to confirm serial`)}
                                    </Button>
                                    <p className="text-center text-xs text-muted">{L(`ডাক্তারের নিয়ম: অ্যাপে সিরিয়াল নিতে ${taka(adv)} আগে — বাকি ${taka(fee - adv)} চেম্বারে। ডাক্তার বাতিল করলে পুরো ফেরত।`, `Doctor's rule: ${taka(adv)} first to book on the app — the rest ${taka(fee - adv)} at the chamber. Full refund if the doctor cancels.`)}</p>
                                </>
                            ) : (
                                <Button data-tour="pt-book-pay" className="w-full" size="lg" disabled={!ready} onClick={bookAtChamber}>
                                    {!ready ? L('দিন বাছুন', 'Choose a day') : L(`সিরিয়াল নিন · ফি ${taka(fee)} চেম্বারে`, `Book serial · fee ${taka(fee)} at chamber`)}
                                </Button>
                            )}
                            <button type="button" disabled={!ready} onClick={() => checkFree() && setPay(true)} className="w-full text-center text-xs font-medium text-brand-700 underline disabled:opacity-40">
                                {L('এখনই টাকা দিয়ে রাখুন (bKash / Nagad / কার্ড)', 'Pay now (bKash / Nagad / Card)')}
                            </button>
                        </div>
                    ) : (
                        <Button data-tour="pt-book-pay" className="w-full" size="lg" disabled={!ready} onClick={() => checkFree() && (total === 0 ? confirm('Free follow-up') : setPay(true))}>
                            {!ready ? L('দিন ও সময় বাছুন', 'Choose day and time') : total === 0 ? L(`ফ্রি ফলো-আপ বুক করুন · ${taka(0)}`, `Book free follow-up · ${taka(0)}`) : L(`টাকা দিতে যান · ${taka(total)}`, `Go to pay · ${taka(total)}`)}
                        </Button>
                    )
                }
            >
                <div className="space-y-4">
                    {!online && (
                        <div>
                            <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কার জন্য?', 'For whom?')}</div>
                            <MemberPicker value={forId} onChange={setForId} />
                        </div>
                    )}
                    {online && (
                        <div className="text-sm">
                            {L('রোগী', 'Patient')}: <b>{memberName(forId)}</b>
                        </div>
                    )}
                    {cc && (
                        <div className="flex items-start gap-2 rounded-xl bg-violet-50 p-3 text-xs text-violet-900">
                            <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{L(`আপনার AI চেকের উত্তর ও সারাংশ (${cc.id}) ডাক্তারের কাছে যাবে — আবার সব বলতে হবে না।`, `Your AI check answers and summary (${cc.id}) go to the doctor — no need to tell it all again.`)}</span>
                        </div>
                    )}

                    {/* আপনার সময় — the answer first, in big plain words. */}
                    {yourTime && (
                        <div data-tour="pt-book-your-time" className="flex items-center gap-3 rounded-2xl bg-brand-50 p-3 ring-1 ring-brand-200">
                            {w?.kind === 'now' ? <Zap className="h-6 w-6 shrink-0 text-emerald-600" /> : <CalendarClock className="h-6 w-6 shrink-0 text-brand-700" />}
                            <div className="min-w-0">
                                <div className="text-[11px] font-medium text-muted">{L('আপনার সময়', 'Your time')}</div>
                                <div className="text-base font-semibold text-ink">{yourTime}</div>
                            </div>
                        </div>
                    )}

                    {!net && (
                        <div data-tour="pt-book-chamber-only" className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                <b>{L('এই ডাক্তার অনলাইনে রোগী দেখেন না।', 'This doctor does not see patients online.')}</b> {L('চেম্বারে গিয়ে দেখাতে হবে', 'You need to go to the chamber')}{phys.length > 1 ? L(' — কোথায় যাবেন বাছুন', ' — choose where to go') : ''}{L('।', '.')}
                            </span>
                        </div>
                    )}
                    {(!nowMode || !net) && (
                        <>
                            <div data-tour="pt-book-mode" className={modes.length < 2 ? 'hidden' : undefined}>
                                <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কীভাবে দেখাবেন?', 'How do you want to see the doctor?')}</div>
                                <div className={cx('grid gap-1.5', modes.length > 3 ? 'grid-cols-4' : 'grid-cols-3')}>
                                    {modes.map((k) => (
                                        <button key={k} type="button" onClick={() => (setMode(k), setPick(null))} aria-pressed={m === k} className={cx('min-h-14 rounded-xl px-1 text-[13px] font-semibold leading-tight ring-1', m === k ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                                            {L(SHORT[k], SHORT_EN[k])}
                                            <span className="block text-xs font-normal opacity-80">{taka(feeFor(st, doc, forId, k, k === 'chamber' ? chamber?.id || phys[0]?.id : undefined).fee)}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {m === 'chamber' && phys.length > 1 && (
                                <div>
                                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কোন চেম্বারে?', 'Which chamber?')}</div>
                                    <div className="grid gap-1.5">
                                        {phys.map((c) => (
                                            <button key={c.id} type="button" aria-pressed={chamber?.id === c.id} onClick={() => (setChId(c.id), setPick(null))} className={cx('min-h-12 rounded-xl px-3 py-1.5 text-left text-sm ring-1', chamber?.id === c.id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                                                <span className="flex items-center justify-between gap-2 font-medium">
                                                    {c.name} <span className="tabular-nums">{taka(feeFor(st, doc, forId, 'chamber', c.id).fee)}</span>
                                                </span>
                                                <span className="block text-xs opacity-80">{daysLine(doc, c)}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {m === 'chamber' && chamber && (
                                <div className="flex items-center gap-2 text-xs text-muted">
                                    <MapPin className="h-3.5 w-3.5" /> {chamber.name} — {chamber.address}
                                </div>
                            )}
                            {asyncMode ? (
                                <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{L('লিখিত উত্তর: ডাক্তার আপনার কেস পড়ে লিখে জানাবেন (সাধারণত আজকের মধ্যে)। দরকার হলে প্রেসক্রিপশনও আসবে। দিন-সময় বাছতে হয় না।', 'Written answer: the doctor reads your case and writes back (usually today). A prescription comes too if needed. No need to pick a day or time.')}</p>
                            ) : (
                                <div>
                                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কবে, কখন?', 'Which day, what time?')} <span className="font-normal text-muted">{L('(বদলাতে চাইলে চাপুন)', '(tap to change)')}</span></div>
                                    <WhenPicker days={days} when={w} onPick={setPick} nowOk={nowOk} />
                                </div>
                            )}
                            {/* Free sooner — one tap switches the doctor; the patient never has to search again. */}
                            {sooner.length > 0 && (
                                <div data-tour="pt-book-sooner" className="rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
                                    <div className="text-sm font-semibold text-amber-900">{net ? L('তাড়াতাড়ি দেখাতে চান? এই ডাক্তাররা আগে খালি', 'Want it sooner? These doctors are free earlier') : L('চেম্বারে যেতে না পারলে — এই ডাক্তাররা অনলাইনে দেখেন', 'Cannot go to the chamber? These doctors see patients online')}</div>
                                    <div className="mt-2 space-y-1.5">
                                        {sooner.map(({ x, e }) => (
                                            <button key={x.id} type="button" onClick={() => (setDocId(x.id), setMode('video'), setPick(null))} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-white p-2.5 text-left text-sm ring-1 ring-amber-200">
                                                <span className="min-w-0 flex-1">
                                                    <span className="block font-medium">{x.name}</span>
                                                    <span className="block text-xs text-muted">
                                                        {e.now ? L('এখনই অনলাইনে', 'Online now') : whenText(e.iso)} · {L('ভিডিও', 'Video')} {taka(feeFor(st, x, forId, 'video').fee)}
                                                    </span>
                                                </span>
                                                <ArrowRight className="h-4 w-4 shrink-0 text-amber-700" />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                    {nowMode && net && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{L('টাকা দেওয়ার পর ~১০ মিনিটের মধ্যে ডাক্তার ভিডিও কলে যুক্ত হবেন।', 'After payment the doctor joins the video call in about 10 minutes.')}</div>}
                    {rule.rule !== 'new' && rule.rule !== 'regular' && (
                        <div className={cx('rounded-xl p-3 text-sm', fee === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-sky-50 text-sky-800')}>
                            <b>{fee === 0 ? L('ফ্রি ফলো-আপ', 'Free follow-up') : L(`ফলো-আপ ফি ${taka(fee)}`, `Follow-up fee ${taka(fee)}`)}</b> — {rule.label}
                        </div>
                    )}
                    <FeeBreakdown
                        data-tour="pt-fee-breakdown"
                        lines={[{ key: 'doctor', label: L('ডাক্তারের ফি', 'Doctor fee'), amount: fee, hint: rule.rule === 'new' || rule.rule === 'regular' ? L('ডাক্তারের নির্ধারিত ফি', 'Fee set by the doctor') : rule.label }, bookingFeeLine(bf)]}
                        note={L('ডাক্তার যোগ না দিলে পুরো টাকা ফেরত।', 'Full refund if the doctor does not join.')}
                    />
                    {credit > 0 && total > 0 && <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">{L(`আপনার ${taka(credit)} ক্রেডিট আছে (আগের ফেরত টাকা) — টাকা দেওয়ার সময় আগে কাটা যাবে।`, `You have ${taka(credit)} credit (earlier refunds) — it is used first when you pay.`)}</div>}
                    <div className="rounded-xl bg-slate-50 p-3 text-xs text-muted">
                        {L('ফি নির্দিষ্ট — দরকষাকষি নেই। টাকা প্ল্যাটফর্মে জমা থাকে, ভিজিট শেষে ডাক্তার পান। ডাক্তার যোগ না দিলে পুরো টাকা ফেরত বা ক্রেডিট। বুকিংয়ের পর “আমার সিরিয়াল” থেকে সময় বদল বা বাতিল করতে পারবেন — ডাক্তারের নিয়মে।', 'Fixed fee — no bargaining. The money stays with the platform; the doctor gets it after the visit. Full refund or credit if the doctor does not join. After booking you can change the time or cancel from “My serials” — by the doctor’s rules.')}
                        {doc.fees.freeWindowDays && fee > 0 ? L(` ${bnDigits(doc.fees.freeWindowDays)} দিনের মধ্যে রিপোর্ট দেখানো ${taka(doc.fees.review || 0)}, ফলো-আপ ${taka(doc.fees.followup || 0)}।`, ` Within ${bnDigits(doc.fees.freeWindowDays)} days: report check ${taka(doc.fees.review || 0)}, follow-up ${taka(doc.fees.followup || 0)}.`) : ''}
                    </div>
                </div>
            </PtModal>
            <PaySheet open={pay} onClose={() => (setPay(false), setPayAdv(false))} amount={payAdv ? adv : total} credit={credit} title={payAdv ? L('সিরিয়ালের অগ্রিম', 'Serial advance') : L('ডাক্তারের ফি', 'Doctor fee')} note={payAdv ? L(`ফি ${taka(fee)} — এখন ${taka(adv)}, বাকি ${taka(fee - adv)} চেম্বারে`, `Fee ${taka(fee)} — ${taka(adv)} now, the rest ${taka(fee - adv)} at chamber`) : bf.amount ? L(`ডাক্তারের ফি ${taka(fee)} + সুবিধা ফি ${taka(bf.amount)}`, `Doctor fee ${taka(fee)} + service fee ${taka(bf.amount)}`) : ['plan', 'launch'].includes(bf.reason) ? L(`সুবিধা ফি ৳০ — ${bf.note}`, `Service fee ৳0 — ${bf.note}`) : null} onPaid={payAdv ? bookWithAdvance : confirm} />
        </>
    );
}
