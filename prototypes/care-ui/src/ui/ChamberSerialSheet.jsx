// One serial sheet for a doctor's chamber at a pharmacy — used by the patient app ("ফার্মেসিতে ডাক্তার বসেন") and by any
// pharmacy counter (also for another shop's chamber). Same 3 steps everywhere, so nobody has to learn two screens:
//   ১ কোন ডাক্তার (only when more than one sits there) → ২ কোন দিন (only that doctor's days there; ভর্তি / ছুটি shown)
//   → ৩ কার জন্য (`who` — the patient app passes the family picker, a pharmacy passes phone + name) → সিরিয়াল নিন.
// No payment now — the fee is paid at the chamber. The serial joins the same line as phone/walk-in serials.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useStore } from '../mock/store';
import { chamberPlan, whenText, chamberFee } from '../lib/booking';
import { Button, Modal } from './kit';
import { CareChip as Chip } from './CareQuestion';
import WhenPicker, { useWhen } from './WhenPicker';
import { digits, fmtTime, lx, taka } from '../lib/format';

const DAY_BN = { Sat: 'শনি', Sun: 'রবি', Mon: 'সোম', Tue: 'মঙ্গল', Wed: 'বুধ', Thu: 'বৃহঃ', Fri: 'শুক্র' };
/** "শনি, সোম, বুধ · সন্ধ্যা ৬:০০ থেকে" */
export const daysLine = (d, ch) => {
    const w = chamberPlan(d, ch).weekly || {};
    const keys = Object.keys(DAY_BN).filter((k) => (w[k] || []).length);
    const first = keys.length ? w[keys[0]][0] : null;
    const time = first ? fmtTime(first.split('-')[0]) : '';
    return lx(
        `${keys.length === 7 ? 'প্রতিদিন' : keys.map((k) => DAY_BN[k]).join(', ')}${first ? ` · ${time} থেকে` : ''}`,
        `${keys.length === 7 ? 'Every day' : keys.join(', ')}${first ? ` · from ${time}` : ''}`,
    );
};

/**
 * p: the pharmacy · docs: [{ d, ch }] sitting there · who: ReactNode for "কার জন্য" · whoReady: bool
 * onBook({ d, ch, w, advance? }) → { serial, at } | null (the caller creates the serial) · Frame: Modal (default) or PtModal.
 * Patient app only: advanceOf(d, ch) → ৳ the doctor asks per person (Doctor → সময় ও ফি), count = people, PayUi = the
 * app's PaySheet (credit). With an advance the button pays first, then books (lib/booking.js chamberAdvance).
 */
export default function ChamberSerialSheet({ p, docs, onClose, who, whoReady = true, onBook, Frame = Modal, doneNote, advanceOf, count = 1, PayUi, credit = 0 }) {
    const st = useStore();
    const { L } = st;
    const [pick, setPickDoc] = useState(0);
    const [done, setDone] = useState(null);
    const { d, ch } = docs[Math.min(pick, docs.length - 1)];
    const [w, setPick, days] = useWhen(d, ch, st.appointments, { allowNow: false });
    const fee = taka(chamberFee(d, ch)); // this chamber's own fee
    const adv = advanceOf ? advanceOf(d, ch) : 0;
    const [paying, setPaying] = useState(false);
    const n = (k) => digits(docs.length > 1 ? k + 1 : k);
    if (done)
        return (
            <Frame open onClose={onClose} title={L('সিরিয়াল হয়েছে', 'Serial booked')} subtitle={`${d.name} · ${p.name}`} footer={<Button size="lg" className="w-full" onClick={onClose}>{L('ঠিক আছে', 'OK')}</Button>}>
                <div className="space-y-3 text-center">
                    <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                    <div className="text-sm text-muted">{L('সিরিয়াল', 'Serial')}</div>
                    <div className="text-5xl font-bold text-brand-800">{(done.serials || [done.serial]).map((x) => digits(x)).join(L(' ও ', ' & '))}</div>
                    <div className="text-base font-semibold">
                        {L(`${whenText(done.at)} থেকে`, `From ${whenText(done.at)}`)} · {p.name}
                    </div>
                    <p className="rounded-xl bg-slate-50 p-3 text-sm">{done.advance ? L(`অগ্রিম ${taka(done.advance)} দেওয়া — বাকি ${taka(Math.max(0, chamberFee(d, ch) - done.advance))} চেম্বারে দেবেন। `, `Advance ${taka(done.advance)} paid — pay the rest ${taka(Math.max(0, chamberFee(d, ch) - done.advance))} at the chamber. `) : ''}{doneNote || L(`${done.advance ? '' : `ফি ${fee} চেম্বারে গিয়ে দেবেন। `}কখন পালা — অ্যাপের হোমে লাইভ দেখবেন; পালার ২ জন আগে অ্যাপে জানাবে। ডাক্তার দেরি করলে বা না এলেও জানাবে।`, `${done.advance ? '' : `Pay the fee ${fee} at the chamber. `}See your turn live on the app home; the app tells you 2 people before your turn, and if the doctor is late or not coming.`)}</p>
                    <Link to={`/q/${ch.id}?s=${done.serial}`} target="_blank" className="inline-block text-sm font-semibold text-brand-700 underline">
                        {L('এখন কত নম্বর চলছে দেখুন', 'See which number is on now')}
                    </Link>
                </div>
            </Frame>
        );
    return (
        <>
        <Frame
            open={!paying}
            onClose={onClose}
            title={L('চেম্বারে সিরিয়াল', 'Chamber serial')}
            subtitle={p.name}
            footer={
                <Button size="lg" className="w-full" disabled={!w || !whoReady} onClick={() => {
                    if (adv > 0 && PayUi) return setPaying(true); // the doctor asks an advance → pay first
                    const r = onBook({ d, ch, w });
                    if (r) setDone(r);
                }}>
                    {!w ? L('দিন বাছুন', 'Choose a day') : !whoReady ? L('কার জন্য — লিখুন', 'Who for — fill in') : adv > 0 && PayUi ? L(`${taka(adv * count)} দিয়ে সিরিয়াল নিশ্চিত করুন`, `Pay ${taka(adv * count)} to confirm the serial`) : L(`${count > 1 ? `${digits(count)} জনের ` : ''}সিরিয়াল নিন — ${whenText(w.iso)} · ফি চেম্বারে ${fee}`, `Book ${count > 1 ? `${count} serials` : 'serial'} — ${whenText(w.iso)} · fee ${fee} at the chamber`)}
                    {/* several people at once is allowed (mother + child) — the button says how many, so "আমি" picked by default isn't booked by mistake (walkthrough 2026-11-26) */}
                </Button>
            }
        >
            <div className="space-y-4">
                {adv > 0 && PayUi && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{L(`ডাক্তারের নিয়ম: অ্যাপে সিরিয়াল নিতে জনপ্রতি ${taka(adv)} আগে — বাকিটা চেম্বারে। ডাক্তার বাতিল করলে পুরো ফেরত।`, `Doctor's rule: ${taka(adv)} per person in advance to book on the app — the rest at the chamber. Full refund if the doctor cancels.`)}</p>}
                {docs.length > 1 ? (
                    <div>
                        <div className="mb-1.5 text-[13px] font-medium text-slate-700">{digits(1)} · {L('কোন ডাক্তার?', 'Which doctor?')}</div>
                        <div className="grid gap-2">
                            {docs.map((x, i) => (
                                <Chip key={x.ch.id} on={i === pick} onClick={() => (setPickDoc(i), setPick(null))} className="flex min-h-14 flex-col items-start justify-center px-3 text-left text-sm">
                                    <span>
                                        {x.d.name} {x.d.specialty && <span className="text-xs font-normal opacity-80">· {x.d.specialty}</span>}
                                    </span>
                                    <span className="text-xs font-normal opacity-80">
                                        {daysLine(x.d, x.ch)} · {taka(chamberFee(x.d, x.ch))}
                                    </span>
                                </Chip>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="rounded-xl bg-sky-50 p-3 text-sm">
                        <b>{d.name}</b> · {daysLine(d, ch)} · {L('ফি', 'Fee')} {fee}
                    </div>
                )}
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{n(1)} · {L('কোন দিন?', 'Which day?')}</div>
                    <WhenPicker days={days} when={w} onPick={setPick} nowOk={false} />
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{n(2)} · {L('কার জন্য?', 'Who for?')}</div>
                    {who}
                </div>
                <p className="text-xs text-muted">{L('এখন টাকা লাগবে না — চেম্বারে গিয়ে দেবেন। কখন পালা — লাইভ দেখা যাবে, ডাক্তার দেরি করলে জানানো হবে।', 'No payment now — pay at the chamber. Your turn shows live; you are told if the doctor is late.')}</p>
            </div>
        </Frame>
                {paying && PayUi && (
                    <PayUi
                        open
                        onClose={() => setPaying(false)}
                        amount={adv * count}
                        credit={credit}
                        title={L('সিরিয়ালের অগ্রিম', 'Serial advance')}
                        note={L(`ফি ${fee} — এখন জনপ্রতি ${taka(adv)}, বাকি চেম্বারে`, `Fee ${fee} — ${taka(adv)} per person now, the rest at the chamber`)}
                        onPaid={(method, creditUsed = 0, account) => {
                            setPaying(false);
                            const r = onBook({ d, ch, w, advance: { amount: adv, method, account, creditUsed, total: adv * count } });
                            if (r) setDone({ ...r, advance: adv });
                        }}
                    />
                )}
        </>
    );
}
