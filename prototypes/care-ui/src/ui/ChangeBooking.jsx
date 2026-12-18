// সময় বদল / বাতিল — one small screen for a booking, shared by the pharmacy (by="pharmacy") and the patient app
// (by="patient"). Nobody decides money: the doctor's rule (inside Admin's limits, fees.js changeRules) is shown as one
// plain line and applied by itself — free window → full refund, later → the doctor's % cut, moving costs nothing.
//   pharmacy: refund goes back the way the shop took it (ডাক্তার ফি খাতা minus row) + one SMS to the patient.
//   patient:  refund to the same bKash/Nagad/card (৩–৭ কর্মদিবস) or as credit for the next booking (instant) — patient picks.
// The new time comes from the same picker as booking (ui/WhenPicker.jsx), so everyone sees the same free times.

import { useState } from 'react';
import { CalendarClock, XCircle, Clock, CheckCircle2, ShieldCheck, Info, Wallet, RotateCcw } from 'lucide-react';
import { useStore } from '../mock/store';
import { changeRules, refundRules } from '../mock/slices/fees';
import { pharmacy } from '../mock/data';
import { Button, Modal } from './kit';
import { CareChip as Chip } from './CareQuestion';
import { cx, taka, fmtNum } from '../lib/format';
import WhenPicker, { useWhen } from './WhenPicker';
import { onlineChamber, shopChamber, whenText, whenTextBn } from '../lib/booking';

const MODE_BN = { video: 'ভিডিও', audio: 'শুধু অডিও', review: 'লিখিত উত্তর', chamber: 'চেম্বার' };
const REASONS = {
    pharmacy: ['রোগী আসতে পারবেন না', 'রোগী ভালো আছেন', 'অন্য ডাক্তার দেখাবেন', 'ভুল বুকিং'],
    patient: ['আসতে পারব না', 'ভালো আছি', 'অন্য ডাক্তার দেখাব', 'ভুল করে বুক করেছি'],
};
const METHOD_BN = { cash: 'ক্যাশে', bkash: 'bKash/নগদে' };
// English for the screen only — the SMS and the saved cancel reason stay Bangla.
const MODE_EN = { video: 'Video', audio: 'Audio only', review: 'Written answer', chamber: 'Chamber' };
const REASONS_EN = {
    pharmacy: ["Patient can't come", 'Patient is well', 'Will see another doctor', 'Wrong booking'],
    patient: ["Can't come", "I'm well", 'Will see another doctor', 'Booked by mistake'],
};
const METHOD_EN = { cash: 'in cash', bkash: 'by bKash/Nagad' };

export default function ChangeBooking({ apptId, onClose, start, by = 'pharmacy', Frame = Modal }) {
    const st = useStore();
    const { appointments = [], doctors, patients, careCases = [], pc_doctorFees = [], appt_cancel, appt_move, pcDoctorFee, sales_sendSms, notify, session, L } = st;
    const me = by === 'patient';
    const a = appointments.find((x) => x.id === apptId);
    const r = changeRules(st, a);
    const [tab, setTab] = useState(start || (r.canMove ? 'move' : 'cancel'));
    const [reason, setReason] = useState(REASONS[by][0]);
    const [refundTo, setRefundTo] = useState('source');
    const [chosen, setChosen] = useState(false); // nothing is moved until a new day/time is tapped
    const d = doctors.find((x) => x.id === a?.doctorId);
    // Same chamber, same rules as booking (lib/booking.js) — this booking's own place is left free for the others.
    const ch = d ? d.chambers.find((x) => x.id === a?.chamberId) || (a?.mode === 'chamber' ? shopChamber(d, a.bookedBy) || d.chambers.find((x) => x.pharmacyId) : onlineChamber(d)) || d.chambers[0] : null;
    const [w, setPick, days, nowOk] = useWhen(d, ch, appointments, { skipId: a?.id });
    if (!a) return null;
    const p = patients.find((x) => x.id === a.patientId) || {};
    const slot = chosen && w && Math.abs(new Date(w.iso) - new Date(a.at)) > 60e3 ? w.iso : null;
    const pick = (x) => (setPick(x), setChosen(true));
    // what was paid in the app: the full fee, or only the chamber advance (same rule as appt_cancel)
    const fee = a.paid ? Number(a.fee) || 0 : Number(a.advance) || 0;
    const cutAmt = fee ? Math.round((fee * r.cutPct) / 100) : 0;

    // Pharmacy: what the patient gave this shop (ডাক্তার ফি খাতা) and what goes back.
    const rows = pc_doctorFees.filter((x) => x.apptId === a.id);
    const took = rows.reduce((s, x) => s + (x.fee || 0), 0);
    const tookCare = rows.reduce((s, x) => s + (x.careFee || 0), 0);
    const method = rows.find((x) => x.method === 'cash' || x.method === 'bkash')?.method;
    const backFee = Math.round(took * (1 - r.cutPct / 100));
    const backCare = r.free ? tookCare : 0; // the shop's own সেবা ফি comes back only inside the free window
    // Patient: doctor's fee minus the cut, + the patient's own সুবিধা ফি inside the free window.
    const ptFee = a.bookingFee?.payer === 'patient' ? Number(a.bookingFee.amount) || 0 : 0;
    const backAll = me ? (fee ? fee - cutAmt + (cutAmt ? 0 : ptFee) : 0) : backFee + backCare;
    const days37 = refundRules(st).refundDays;
    // Credit the patient used comes back as credit; only the rest can go back to bKash/Nagad/card.
    const fromCredit = me ? Math.min(backAll, Number(a.creditUsed) || 0) : 0;
    const cashPart = backAll - fromCredit;
    const sms = (text) => !me && p.phone && sales_sendSms({ to: p.name, phone: p.phone, kind: 'care_link', ref: a.id, text: `${pharmacy.name}: ${text}` }, { silent: true });

    const move = () => {
        if (!slot) return;
        if (!appt_move(a.id, slot, { by })) return;
        sms(`${d?.name}-এর সাথে আপনার ${MODE_BN[a.mode] || ''} এখন ${whenTextBn(slot)}। কোনো টাকা লাগবে না।`);
        notify(me ? L(`সময় বদলেছে — ${whenText(slot)} · ডাক্তার জানলেন`, `Time changed — ${whenText(slot)} · the doctor knows`) : L(`সময় বদলেছে — ${whenText(slot)} · রোগী আর ডাক্তার দুজনেই জানলেন`, `Time changed — ${whenText(slot)} · patient and doctor both know`), 'success');
        onClose();
    };
    const cancel = () => {
        const res = appt_cancel(a.id, { by, reason, refundTo: me ? refundTo : undefined });
        if (!res) return;
        if (!me && backAll > 0 && method) pcDoctorFee({ apptId: a.id, caseId: a.caseId, doctorId: a.doctorId, patientId: a.patientId, docFee: -fee, fee: -backFee, careFee: -backCare, method, settle: 'refund', by: session?.userName });
        sms(`${d?.name}-এর বুকিং (${whenTextBn(a.at)}) বাতিল হয়েছে।${backAll ? ` ৳${backAll} ফেরত দেওয়া হয়েছে।` : ''}`);
        notify(
            me
                ? backAll
                    ? refundTo === 'credit' || !cashPart
                        ? L(`বাতিল — ${taka(backAll)} ক্রেডিটে এসেছে, পরের বুকিংয়ে নিজে থেকে কাটবে`, `Cancelled — ${taka(backAll)} added as credit, taken off your next booking by itself`)
                        : L(`বাতিল — ${taka(cashPart)} ${a.payment || 'bKash'}-এ ফেরত আসছে (${days37})${fromCredit ? `, ${taka(fromCredit)} ক্রেডিটে` : ''}`, `Cancelled — ${taka(cashPart)} coming back to ${a.payment || 'bKash'} (${days37})${fromCredit ? `, ${taka(fromCredit)} as credit` : ''}`)
                    : L('বুকিং বাতিল হয়েছে', 'Booking cancelled') : backAll ? L(`বাতিল — রোগীকে ${taka(backAll)} ${METHOD_BN[method] || ''} ফেরত দিন`, `Cancelled — give the patient ${taka(backAll)} back ${METHOD_EN[method] || ''}`) : L('বুকিং বাতিল হয়েছে', 'Booking cancelled'),
            'success',
        );
        onClose();
    };

    const rule = r.leave
        ? { tone: 'bg-amber-50 text-amber-900', icon: Info, text: L(`ডাক্তার এই দিন ছুটিতে${r.leave.reason ? ` (${r.leave.reason})` : ''} — নতুন সময় নিন বা বাতিল করুন, দুটোই পুরো ফ্রি, পুরো টাকা ফেরত।`, `The doctor is on leave this day${r.leave.reason ? ` (${r.leave.reason})` : ''} — pick a new time or cancel, both fully free, full money back.`) }
        : !r.canCancel
        ?{ tone: 'bg-slate-50 text-slate-700', icon: Info, text: L('শুরুর সময় পার হয়ে গেছে — এখন আর বদল বা বাতিল হয় না। ডাক্তার না এলে পুরো টাকা নিজে থেকে ফেরত আসে।', 'The start time has passed — it can no longer be changed or cancelled. If the doctor does not come, the full money comes back by itself.') }
        : r.free
          ? { tone: 'bg-emerald-50 text-emerald-900', icon: ShieldCheck, text: L(`${whenText(r.freeUntil)} পর্যন্ত সময় বদল আর বাতিল ফ্রি — বাতিল করলে পুরো টাকা ফেরত।`, `Changing the time or cancelling is free until ${whenText(r.freeUntil)} — cancel and get the full money back.`) }
          : r.cutPct
            ? { tone: 'bg-amber-50 text-amber-900', icon: Info, text: L(`ফ্রি সময় পার হয়েছে (${whenText(r.freeUntil)})। এখন বাতিল করলে ডাক্তারের নিয়মে ${fmtNum(r.cutPct)}% কাটা যাবে।${r.canMove ? ' সময় বদলালে কিছু কাটা যাবে না।' : ''}`, `The free time has passed (${whenText(r.freeUntil)}). Cancel now and ${r.cutPct}% is cut by the doctor's rule.${r.canMove ? ' Changing the time cuts nothing.' : ''}`) }
            : { tone: 'bg-emerald-50 text-emerald-900', icon: ShieldCheck, text: L('এই ডাক্তার দেরিতে বাতিলেও কিছু কাটেন না — পুরো টাকা ফেরত।', 'This doctor cuts nothing even for a late cancel — full money back.') };

    const footer =
        tab === 'move' ? (
            <Button size="lg" className="w-full" disabled={!r.canMove || !slot} onClick={move}>
                <CalendarClock className="h-5 w-5" /> {slot ? L(`${whenText(slot)}-এ সরান${me ? '' : ' — রোগীকে SMS যাবে'}`, `Move to ${whenText(slot)}${me ? '' : ' — the patient gets an SMS'}`) : L('নতুন দিন-সময় বাছুন', 'Pick a new day and time')}
            </Button>
        ) : (
            <Button size="lg" variant="danger" className="w-full" disabled={!r.canCancel} onClick={cancel}>
                <XCircle className="h-5 w-5" /> {backAll ? L(`বাতিল করুন — ${taka(backAll)} ফেরত`, `Cancel — ${taka(backAll)} back`) : L('বাতিল করুন', 'Cancel')}
            </Button>
        );

    return (
        <Frame open onClose={onClose} title={L('সময় বদল / বাতিল', 'Change time / cancel')} subtitle={me ? d?.name : `${p.name || L('রোগী', 'Patient')} · ${d?.name || ''}`} footer={r.canCancel ? footer : null}>
            <div className="space-y-4">
                <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
                    <Clock className="h-5 w-5 shrink-0 text-brand-700" />
                    <div className="min-w-0 text-sm">
                        <div className="font-semibold">
                            {L('এখন:', 'Now:')} {whenText(a.at)}
                            {a.serial ? L(` · সিরিয়াল ${fmtNum(a.serial)}`, ` · serial ${a.serial}`) : ''}
                        </div>
                        <div className="text-xs text-muted">
                            {L(MODE_BN[a.mode], MODE_EN[a.mode])} · {taka(Number(a.fee) || 0)}{a.advance && !a.paid ? L(` · অগ্রিম ${taka(a.advance)} দেওয়া`, ` · advance ${taka(a.advance)} paid`) : ''}
                            {a.moves ? L(` · আগে ${fmtNum(a.moves)} বার সময় বদলেছে`, ` · time changed ${a.moves} time(s) before`) : ''}
                        </div>
                    </div>
                </div>

                {/* The rule, in one plain line — nobody decides money here. */}
                <div className={cx('flex items-start gap-2 rounded-xl p-3 text-sm', rule.tone)}>
                    <rule.icon className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                        {rule.text}
                        <span className="mt-0.5 block text-[11px] opacity-75">{L('নিয়ম:', 'Rule:')} {r.policy.own ? L(`${d?.name}-এর`, `${d?.name}'s`) : L('প্ল্যাটফর্মের সাধারণ', 'platform default')}</span>
                    </span>
                </div>

                {r.canCancel && (
                    <div className="grid grid-cols-2 gap-2" role="tablist">
                        <Chip on={tab === 'move'} disabled={!r.canMove} onClick={() => setTab('move')} className="flex min-h-12 items-center justify-center gap-2 text-sm disabled:opacity-40">
                            <CalendarClock className="h-5 w-5" /> {L('সময় বদল', 'Change time')}
                        </Chip>
                        <Chip on={tab === 'cancel'} tone="red" onClick={() => setTab('cancel')} className="flex min-h-12 items-center justify-center gap-2 text-sm">
                            <XCircle className="h-5 w-5" /> {L('বাতিল', 'Cancel')}
                        </Chip>
                    </div>
                )}

                {r.canCancel && tab === 'move' && (
                    <div className="space-y-2">
                        {r.canMove ? (
                            <>
                                <div className="text-[13px] font-medium text-slate-700">{L('নতুন দিন ও সময়', 'New day and time')}</div>
                                <WhenPicker days={days} when={chosen ? w : null} onPick={pick} nowOk={nowOk} />
                                <p className="text-xs text-muted">{L(`সময় বদলে কোনো টাকা লাগে না। আর ${fmtNum(r.movesLeft)} বার বদলানো যাবে। ডাক্তারের লিস্টে নতুন সময় নিজে থেকে বসে যাবে।`, `Changing the time costs nothing. It can be changed ${r.movesLeft} more time(s). The new time goes onto the doctor's list by itself.`)}</p>
                            </>
                        ) : (
                            <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{r.policy.allowMove ? L('এই বুকিংয়ের সময় আর বদলানো যাবে না (সর্বোচ্চ বার হয়ে গেছে)।', 'This booking can no longer be moved (the limit is reached).') : L('এই ডাক্তার সময় বদল নেন না — দরকার হলে বাতিল করে নতুন বুক করুন।', 'This doctor does not take time changes — cancel and book again if needed.')}</p>
                        )}
                    </div>
                )}

                {r.canCancel && tab === 'cancel' && (
                    <div className="space-y-3">
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কেন? (এক চাপ)', 'Why? (one tap)')}</div>
                            <div className="grid grid-cols-2 gap-2">
                                {REASONS[by].map((x, i) => (
                                    <Chip key={x} on={reason === x} onClick={() => setReason(x)} className="min-h-11 px-2 text-sm">
                                        {L(x, REASONS_EN[by][i])}
                                    </Chip>
                                ))}
                            </div>
                        </div>
                        {/* Patient: where the money goes — two big plain choices. */}
                        {me && cashPart > 0 && (
                            <div>
                                <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L(`${taka(cashPart)} কোথায় নেবেন?`, `Where do you want ${taka(cashPart)}?`)}</div>
                                <div className="grid gap-2">
                                    {[
                                        { v: 'source', icon: RotateCcw, t: L(`${a.payment || 'যে মাধ্যমে দিয়েছিলেন'}-এ টাকা ফেরত`, `Money back to ${a.payment || 'the way you paid'}`), s: L(`${days37} লাগবে${fromCredit ? ` · আগের ক্রেডিট ${taka(fromCredit)} ক্রেডিটেই ফিরবে` : ''}`, `Takes ${days37}${fromCredit ? ` · the earlier credit ${taka(fromCredit)} comes back as credit` : ''}`) },
                                        { v: 'credit', icon: Wallet, t: L('পরের বুকিংয়ে ব্যবহার করব', 'Use it on my next booking'), s: L(`সাথে সাথে ${taka(backAll)} ক্রেডিট — যেকোনো ডাক্তারে, পরের বুকিংয়ে নিজে থেকে কাটবে`, `${taka(backAll)} credit right away — any doctor, taken off your next booking by itself`) },
                                    ].map((o) => (
                                        <button key={o.v} type="button" aria-pressed={refundTo === o.v} onClick={() => setRefundTo(o.v)} className={cx('flex min-h-14 items-center gap-3 rounded-xl p-3 text-left ring-1', refundTo === o.v ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-white ring-line')}>
                                            <o.icon className="h-5 w-5 shrink-0 text-brand-700" />
                                            <span>
                                                <span className="block text-sm font-semibold">{o.t}</span>
                                                <span className="block text-xs text-muted">{o.s}</span>
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <ul className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-sm">
                            {backAll > 0 ? (
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                    <span>
                                        {me ? L('আপনি ফেরত পাবেন', 'You get back') : L('রোগীকে ফেরত', 'Back to the patient')}: <b>{taka(backAll)}</b> {!me && L(METHOD_BN[method] || '', METHOD_EN[method] || '')}
                                        {me && fromCredit > 0 && cashPart > 0 && refundTo === 'source' &&<span className="block text-xs text-muted">{L(`${taka(cashPart)} ${a.payment || 'bKash'}-এ + ${taka(fromCredit)} ক্রেডিটে`, `${taka(cashPart)} to ${a.payment || 'bKash'} + ${taka(fromCredit)} as credit`)}</span>}
                                        {r.cutPct > 0 && <span className="block text-xs text-muted">{L(`ডাক্তারের নিয়মে ${fmtNum(r.cutPct)}% (${taka(cutAmt)}) কাটা`, `${r.cutPct}% (${taka(cutAmt)}) cut by the doctor's rule`)}{!me && tookCare && !backCare ? L(` · আপনার সেবা ফি ${taka(tookCare)} ফেরত নয়`, ` · your service fee ${taka(tookCare)} is not returned`) : ''}</span>}
                                    </span>
                                </li>
                            ) : (
                                <li className="flex items-start gap-2">
                                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                                    <span>{a.paid ? (me ? L('এই বুকিংয়ে আপনার কাছ থেকে টাকা নেওয়া হয়নি।', 'No money was taken from you for this booking.') : L('রোগীর কাছ থেকে টাকা নেওয়া হয়নি (ফ্রি বা লিংকে) — কাউন্টারে কিছু ফেরত দিতে হবে না।', 'No money was taken from the patient (free or by link) — nothing to give back at the counter.')) : L('টাকা এখনো আসেনি — শুধু বুকিং বাতিল হবে।', 'No money has come yet — only the booking is cancelled.')}</span>
                                </li>
                            )}
                            {!me && a.paid && (
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                    <span>{L('ডাক্তারের হিসাব:', "Doctor's account:")} {cutAmt ? L(`${taka(cutAmt)} ডাক্তার রাখবেন, ${taka(fee - cutAmt)} দোকানের হিসাবে ফেরত`, `the doctor keeps ${taka(cutAmt)}, ${taka(fee - cutAmt)} back to the shop's account`) : L(`পুরো ${taka(fee)} দোকানের হিসাবে ফেরত`, `the full ${taka(fee)} back to the shop's account`)} — {L('নিজে থেকে লেখা হবে', 'written by itself')}</span>
                                </li>
                            )}
                            <li className="flex items-start gap-2">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                <span>
                                    {me ? L('ডাক্তারের লিস্ট থেকে সরে যাবে — সময়টা অন্য রোগী পাবেন', "It leaves the doctor's list — another patient gets the time") : L('রোগীকে SMS যাবে, ডাক্তারের লিস্ট থেকে সরে যাবে', "The patient gets an SMS; it leaves the doctor's list")}
                                    {!me && careCases.some((c) => c.id === a.caseId) ? L(', কেস আবার “ডাক্তার বুক করা বাকি”-তে ফিরবে', ', the case goes back to “Doctor still to book”') : ''}
                                </span>
                            </li>
                        </ul>
                    </div>
                )}
            </div>
        </Frame>
    );
}
