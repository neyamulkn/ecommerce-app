// রোগী সেবা → ডাক্তার বুকিং — THE booking list (AI cases and direct ones) + টাকার হিসাব (ডাক্তার ফি খাতা).
// "নতুন বুকিং" opens the same নতুন রোগী flow as Care Desk (CareFlow) on its "সরাসরি ডাক্তার" card: কে → কেন (one tap)
// + 4 danger chips → doctor → কখন ও কীভাবে → টাকা (one tap) → বুক হয়েছে. Works on every plan (no ai_care add-on).
// Danger "yes" → no online booking: 999 / 16263. The Rx comes back here ("Rx এসেছে → বিক্রির পাতায়").

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Stethoscope, ShoppingCart, Sparkles, CalendarClock, XCircle } from 'lucide-react';
import { useStore } from '../../mock/store';
import { accessOf } from '../../mock/slices/session';
import { OUR } from '../../mock/slices/pharmacyCare';
import { changeRules } from '../../mock/slices/fees';
import { Badge, Button, Card, ChipTabs, EmptyState, PageHeader } from '../../ui/kit';
import { fmtNum, isToday, taka } from '../../lib/format';
import { CareFlow } from './CareDesk';
import { MODE, whenText } from './care/booking';
import ChangeBooking from '../../ui/ChangeBooking';
import { doctorDesk } from './money';
import { partnerAccount } from '../../mock/slices/doctor';


export default function DoctorBooking() {
    const st = useStore();
    const { L, appointments = [], careCases = [], patients, doctors, rxToPos } = st;
    const navigate = useNavigate();
    const acc = accessOf(st);
    const [tab, setTab] = useState('now');
    const [creating, setCreating] = useState(false);
    const [change, setChange] = useState(null); // { id, start: 'move' | 'cancel' }

    // Every booking this pharmacy made — AI cases and direct ones alike, so this is THE booking list.
    const mine = appointments.filter((a) => a.bookedBy === OUR || a.bookerId === OUR);
    const caseOf = (a) => careCases.find((c) => c.id === a.caseId);
    const rxReady = (a) => caseOf(a)?.status === 'rx_ready' && caseOf(a)?.rxId;
    const upcoming = (a) => new Date(a.at) >= new Date(new Date().setHours(0, 0, 0, 0)) && !['done', 'cancelled'].includes(a.status);
    const lists = {
        now: mine.filter((a) => upcoming(a) || rxReady(a)).sort((a, b) => Number(!!rxReady(b)) - Number(!!rxReady(a)) || a.at.localeCompare(b.at)),
        past: mine.filter((a) => !upcoming(a) && !rxReady(a)).sort((a, b) => b.at.localeCompare(a.at)),
    };
    const list = lists[tab];
    const todayN = mine.filter((a) => isToday(a.at)).length;


    return (
        <div>
            <PageHeader
                title="ডাক্তার বুকিং"
                en="Doctor Booking"
                subtitle={L('রোগী সরাসরি ডাক্তার দেখাতে চাইলে — AI প্রশ্ন লাগে না। অনলাইন (ভিডিও/অডিও/লিখিত) বা আমাদের চেম্বারে।', 'Patient wants a doctor — no AI questions needed')}
                actions={
                    <Button onClick={() => setCreating(true)}>
                        <Plus className="h-4 w-4" /> {L('নতুন বুকিং', 'New booking')}
                    </Button>
                }
            />
            <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Card className="p-3">
                    <div className="text-xs text-muted">আজ বুকিং</div>
                    <div className="text-xl font-semibold tabular-nums">{fmtNum(todayN)}</div>
                </Card>
                <Card className="p-3">
                    <div className="text-xs text-muted">Rx এসেছে — বিক্রি বাকি</div>
                    <div className="text-xl font-semibold tabular-nums text-violet-700">{fmtNum(mine.filter(rxReady).length)}</div>
                </Card>
                {acc.addons.includes('ai_care') && (
                    <button onClick={() => navigate('/pharmacy/care-desk?new=1')} className="col-span-2 flex items-center gap-2 rounded-2xl border border-violet-200 bg-violet-50 p-3 text-left text-sm text-violet-900 sm:col-span-1">
                        <Sparkles className="h-5 w-5 shrink-0" /> সমস্যা বুঝতে চান? AI প্রশ্ন করে বলবে ডাক্তার লাগবে কিনা
                    </button>
                )}
            </div>
            <ChipTabs
                className="mb-4"
                aria-label="বুকিং লিস্ট"
                items={[
                    { value: 'now', label: 'আজ ও সামনে', count: lists.now.length },
                    { value: 'past', label: 'আগের', count: lists.past.length },
                    { value: 'money', label: 'টাকার হিসাব' },
                ]}
                value={tab}
                onChange={setTab}
            />
            {tab === 'money' && <MoneyBook />}
            {tab !== 'money' && !list.length && (
                <EmptyState
                    icon={CalendarClock}
                    tone={tab === 'now' ? 'brand' : 'slate'}
                    title={tab === 'now' ? 'সামনে কোনো বুকিং নেই' : 'আগের বুকিং নেই'}
                    text={tab === 'now' ? 'রোগী ডাক্তার দেখাতে চাইলে “নতুন বুকিং” — ২ মিনিটে হয়ে যায়।' : undefined}
                    actionLabel={tab === 'now' ? 'নতুন বুকিং' : undefined}
                    onAction={() => setCreating(true)}
                />
            )}
            <div className="grid gap-2 md:grid-cols-2">
                {(tab === 'money' ? [] : list).map((a) => {
                    const p = patients.find((x) => x.id === a.patientId);
                    const d = doctors.find((x) => x.id === a.doctorId);
                    const c = caseOf(a);
                    const ready = rxReady(a);
                    return (
                        <Card key={a.id} className="p-3.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-medium">
                                        {p?.name ?? 'রোগী'} <span className="text-xs text-muted">· {p?.age} বছর</span>
                                    </div>
                                    <div className="truncate text-sm text-slate-600">
                                        <Stethoscope className="mr-1 inline h-3.5 w-3.5" />
                                        {d?.name} · {MODE[a.mode]?.label || a.mode}
                                    </div>
                                </div>
                                <Badge tone={a.status === 'cancelled' ? 'slate' : ready ? 'violet' : a.paid ? 'green' : 'amber'}>
                                    {a.status === 'cancelled' ? 'বাতিল' : ready ? 'Rx এসেছে' : a.paid ? 'কনফার্ম' : 'ফি বাকি'}
                                </Badge>
                            </div>
                            {c?.complaint && <div className="mt-1 line-clamp-1 text-xs text-muted">কারণ: {c.complaint}</div>}
                            {a.status === 'cancelled' && <div className="mt-1 text-xs text-muted">{a.cancelReason}{a.refund ? ` · ৳${fmtNum(a.refund)} ফেরত` : ''}</div>}
                            {a.moves > 0 && a.status !== 'cancelled' && <div className="mt-1 text-xs text-amber-700">সময় বদলেছে ({fmtNum(a.moves)} বার)</div>}
                            {a.leaveHit && a.status !== 'cancelled' && <div className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">ডাক্তার এই দিন ছুটিতে — রোগীকে নতুন সময় দিন বা বাতিল করুন (পুরো ফ্রি)</div>}
                            {/* One tap from the card: the rule decides the money, the counter only picks the new time / a reason. */}
                            {!ready && changeRules(st, a).canCancel && (
                                <div className="mt-2 grid grid-cols-2 gap-2">
                                    <Button size="sm" variant="outline" className="min-h-10" disabled={!changeRules(st, a).canMove} onClick={() => setChange({ id: a.id, start: 'move' })}>
                                        <CalendarClock className="h-4 w-4" /> সময় বদল
                                    </Button>
                                    <Button size="sm" variant="ghost" className="min-h-10 text-rose-700" onClick={() => setChange({ id: a.id, start: 'cancel' })}>
                                        <XCircle className="h-4 w-4" /> বাতিল
                                    </Button>
                                </div>
                            )}
                            {ready && (
                                <Button
                                    size="sm"
                                    className="mt-2 min-h-11 w-full"
                                    onClick={() => {
                                        rxToPos(c.rxId);
                                        navigate('/pharmacy/pos');
                                    }}
                                >
                                    <ShoppingCart className="h-4 w-4" /> প্রেসক্রিপশন বিক্রির পাতায় নিন
                                </Button>
                            )}
                            <div className="mt-2 flex items-center justify-between text-xs text-muted">
                                <span>
                                    {a.id} · {whenText(a.at)}
                                    {a.serial ? ` · সিরিয়াল ${fmtNum(a.serial)}` : ''}
                                </span>
                                <span className="tabular-nums">{taka(a.fee)}</span>
                            </div>
                        </Card>
                    );
                })}
            </div>
            <p className="mt-4 text-center text-xs text-muted">AI কেস থেকে করা বুকিংও এখানে দেখায় — সব বুকিং এক জায়গায়।</p>

            {/* Same নতুন রোগী flow as Care Desk, opened on the "সরাসরি ডাক্তার" card (the counter can still switch to AI). */}
            {creating && <CareFlow initial={{ direct: true }} noDrawer onClose={() => setCreating(false)} onBooked={() => setTab('now')} />}
            {change && <ChangeBooking apptId={change.id} start={change.start} onClose={() => setChange(null)} />}
        </div>
    );
}

const METHOD = { cash: { bn: 'ক্যাশ', tone: 'green' }, bkash: { bn: 'bKash/নগদ', tone: 'brand' }, free: { bn: 'ফ্রি', tone: 'slate' } };
const SETTLE = { account: 'চুক্তিতে বাকি', prepay: 'ডাক্তার পেয়েছেন (bKash)', chamber: 'দিনশেষে হাতে দিন', patient: 'প্ল্যাটফর্মে', refund: 'বাতিল — রোগীকে ফেরত' };

/**
 * টাকার হিসাব — the ডাক্তার ফি খাতা. Answers the three counter questions without opening Finance:
 * আজ কত নিলাম (and how much of the drawer is the doctor's) · কোন ডাক্তারকে কত দিতে হবে · কে কবে কত দিল.
 */
function MoneyBook() {
    const st = useStore();
    const { patients, doctors } = st;
    const today = doctorDesk(st, isToday);
    const all = doctorDesk(st);
    const chamberToday = today.rows.filter((r) => r.settle === 'chamber' && r.method === 'cash').reduce((a, r) => a + (r.fee || 0), 0);
    // Doctors this shop works with on account → what is owed now (same maths as ডাক্তার নেটওয়ার্ক → হিসাব).
    const owed = doctors
        .map((d) => ({ d, acc: partnerAccount(st, d.id, OUR) }))
        .filter((x) => x.acc.partner && x.acc.due > 0);
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Card className="p-3">
                    <div className="text-xs text-muted">আজ ক্যাশে নিলাম</div>
                    <div className="text-xl font-semibold tabular-nums">{taka(today.cash + today.handed)}</div>
                    <div className="text-[11px] text-muted">এর মধ্যে ডাক্তারের {taka(today.doctorCash)}{today.handed ? ` · চেম্বারের ডাক্তারকে দেওয়া ${taka(today.handed)}` : ''}</div>
                </Card>
                <Card className="p-3">
                    <div className="text-xs text-muted">আজ bKash/নগদে</div>
                    <div className="text-xl font-semibold tabular-nums">{taka(today.bkash)}</div>
                </Card>
                <Card className="p-3">
                    <div className="text-xs text-muted">আপনার সেবা ফি (আয়)</div>
                    <div className="text-xl font-semibold tabular-nums text-emerald-700">{taka(today.careFee)}</div>
                    <div className="text-[11px] text-muted">এ পর্যন্ত {taka(all.careFee)}</div>
                </Card>
                <Card className="p-3">
                    <div className="text-xs text-muted">ফ্রি দিয়েছেন</div>
                    <div className="text-xl font-semibold tabular-nums text-slate-600">{taka(all.free)}</div>
                    <div className="text-[11px] text-muted">দোকানের খরচ</div>
                </Card>
            </div>
            {(chamberToday > 0 || owed.length > 0) && (
                <Card className="space-y-2 p-4">
                    <div className="font-semibold">ডাক্তারকে দিতে হবে</div>
                    {chamberToday > 0 && (
                        <div className="flex items-center justify-between rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                            <span>আজ চেম্বারের ভিজিট — দিনশেষে ডাক্তারকে হাতে দিন</span>
                            <b className="tabular-nums">{taka(chamberToday)}</b>
                        </div>
                    )}
                    {owed.map(({ d, acc }) => (
                        <Link key={d.id} to="/pharmacy/doctors" className="flex items-center justify-between rounded-xl border border-line p-3 text-sm hover:bg-slate-50">
                            <span>
                                {d.name}
                                <span className="block text-[11px] text-muted">চুক্তিতে বাকি · {acc.cycle === 'monthly' ? 'মাস' : 'সপ্তাহ'} শেষে শোধ{acc.overdue?.amount ? ` · ⚠ দেরি ${taka(acc.overdue.amount)}` : ''}</span>
                            </span>
                            <b className="tabular-nums">{taka(acc.due)}</b>
                        </Link>
                    ))}
                </Card>
            )}
            <Card className="p-4">
                <div className="mb-2 font-semibold">ডাক্তার ফি খাতা</div>
                {!all.rows.length ? (
                    <p className="text-sm text-muted">এখনো কোনো বুকিংয়ের টাকা নেওয়া হয়নি।</p>
                ) : (
                    <ul className="divide-y divide-line">
                        {all.rows.slice(0, 30).map((r) => (
                            <li key={r.id} className="flex items-center gap-3 py-2.5 text-sm">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">
                                        {patients.find((x) => x.id === r.patientId)?.name || 'রোগী'} → {doctors.find((x) => x.id === r.doctorId)?.name}
                                    </div>
                                    <div className="text-[11px] text-muted">
                                        {whenText(r.at)} · {SETTLE[r.settle] || r.settle}
                                        {r.careFee ? ` · সেবা ফি ${taka(r.careFee)}` : ''}
                                    </div>
                                </div>
                                <Badge tone={METHOD[r.method]?.tone}>{METHOD[r.method]?.bn || r.method}</Badge>
                                <b className="w-16 text-right tabular-nums">{taka((r.fee || 0) + (r.careFee || 0))}</b>
                            </li>
                        ))}
                    </ul>
                )}
                <p className="mt-2 text-[11px] text-muted">এই টাকা ওষুধ বিক্রি বা লাভে যোগ হয় না। ক্যাশটা দিনশেষের হিসাবে “ডাক্তার বুকিং (ক্যাশে)” লাইনে মেলে।</p>
            </Card>
        </div>
    );
}
