// রোগী সেবা → আজকের চেম্বার — the desk for doctors who sit in THIS shop (on the app or not). One screen for the evening:
//   ১ ডাক্তার এসেছেন? (এসেছেন / দেরি হবে / আজ বসবেন না — one tap, the waiting patients are told by SMS)
//   ২ এখন ভেতরে কে, পরের জন কে → "পরের জনকে ডাকুন" (the patient 2 places behind gets "এখন রওনা দিন")
//   ৩ the line: serial, who, how they booked, fee taken or not, ~কখন — ডাকুন / আসেননি / এসেছেন (আবার লাইনে) / ফি নিন
//   ৪ + ফোনে / সামনে আসা রোগী — phone → who on it (family on one phone, one or several, names without a phone) → serial,
//     told on the call; an app account on that phone gets it in the app (ui/SerialPeople.jsx, lib/contact.js)
//   ৫ দিনশেষের হিসাব — deal applied by itself → "হিসাব মিটিয়েছি" → SMS summary to the doctor
// Doctor not on the app → "+ চেম্বারে ডাক্তার যোগ": the shop runs everything, the doctor gets SMS (one side or both).

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Stethoscope, Check, Clock, XCircle, ListOrdered, UserPlus, Phone, Banknote, Smartphone, Undo2, UserX, Link2, Plus, HandCoins, Settings2, BadgeCheck, Send, Store } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks, MoneySplit } from '../../ui/Motion';
import { OUR } from '../../mock/slices/pharmacyCare';
import { pharmacy } from '../../mock/data';
import { chambersToday, chamberDayOf, queueOf, isWaiting, etaMin, chamberMoney, DEAL_BN, chamberPharmacies } from '../../mock/slices/chamberDay';
import { fullPhone, reachOf, reachLabel } from '../../lib/contact';
import SerialPeople, { emptyPeople, peopleCount, peopleOf } from '../../ui/SerialPeople';
import { SmsCallList } from '../../ui/SmsWallet';
import { OUR_PH } from '../../lib/smsWallet';
import ChamberSerialSheet, { daysLine } from '../../ui/ChamberSerialSheet';
import { Badge, Button, Card, EmptyState, Field, FormPopover, Input, Modal, PageHeader, Popover, confirmAsk } from '../../ui/kit';
import { CareChip as Chip } from '../../ui/CareQuestion';
import { cx, digits, fmtTime, taka } from '../../lib/format';
import { chamberPlan, chamberFee, dueAtChamber } from '../../lib/booking';

const VIA = { web: { bn: 'ডাক্তারের পাতা', tone: 'violet' }, app: { bn: 'অ্যাপে', tone: 'violet' }, phone: { bn: 'ফোনে', tone: 'brand' }, walkin: { bn: 'সামনে', tone: 'slate' }, pharmacy: { bn: 'কাউন্টারে বুক', tone: 'brand' } };
const DAYS = [
    ['Sat', 'শনি'], ['Sun', 'রবি'], ['Mon', 'সোম'], ['Tue', 'মঙ্গল'], ['Wed', 'বুধ'], ['Thu', 'বৃহঃ'], ['Fri', 'শুক্র'],
];

export function ChamberDesk() {
    const st = useStore();
    const today = chambersToday(st, OUR);
    const [pick, setPick] = useState(0);
    const [adding, setAdding] = useState(false);
    const [localDoc, setLocalDoc] = useState(false);
    const cur = today[Math.min(pick, today.length - 1)];
    // Shop has not switched the chamber on → one plain card, one button (same switch as সেটিং → ডাক্তারের চেম্বার).
    if (!st.pc_careSettings?.chamberOn)
        return (
            <Card className="mx-auto max-w-md p-5 text-center">
                <Stethoscope className="mx-auto h-8 w-8 text-brand-700" />
                <div className="mt-2 font-semibold">আপনার দোকানে কি ডাক্তার বসেন?</div>
                <p className="mt-1 text-sm text-muted">চালু করলে সিরিয়াল, রোগীর SMS আর ডাক্তারের দিনশেষের হিসাব এখান থেকে চলবে। রোগী নিজের অ্যাপে আপনার দোকান খুঁজে সিরিয়াল নিতে পারবেন।</p>
                <Button className="mt-3" onClick={() => st.pcSetCareSettings({ chamberOn: true })}>
                    হ্যাঁ, চালু করুন
                </Button>
                <OtherChamberSerial className="mt-4" />
            </Card>
        );
    if (!cur)
        return (
            <>
                <EmptyState icon={Stethoscope} title="আজ এই দোকানে কোনো ডাক্তার বসছেন না" text="ডাক্তার অ্যাপে না থাকলেও যোগ করতে পারেন — সিরিয়াল আর হিসাব আপনি চালাবেন, ডাক্তার SMS পাবেন।" actionLabel="চেম্বারে ডাক্তার যোগ" onAction={() => setLocalDoc(true)} />
                <OtherChamberSerial className="mt-4" />
                {localDoc && <LocalDoctorSheet onClose={() => setLocalDoc(false)} />}
            </>
        );
    const { d, ch } = cur;
    return (
        <div className="space-y-4">
            {today.length > 1 && (
                <div className="no-scrollbar flex gap-2 overflow-x-auto">
                    {today.map((x, i) => (
                        <Chip key={x.ch.id} on={i === pick} onClick={() => setPick(i)} className="min-h-11 shrink-0 px-3 text-sm">
                            {x.d.name}
                        </Chip>
                    ))}
                </div>
            )}
            {/* SMS ran out → the urgent news the patients did not get, as a call list (lib/smsWallet.js) */}
            <SmsCallList payer={OUR_PH} buyTo="/pharmacy/settings?sec=notify" />
            <StatusCard d={d} ch={ch} />
            <NowCard d={d} ch={ch} onAdd={() => setAdding(true)} />
            <Line d={d} ch={ch} />
            <MoneyCard d={d} ch={ch} />
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                <span>
                    <Link2 className="mr-1 inline h-3.5 w-3.5" /> রোগীরা ডাক্তারের পাতায় বা <b>care.app/q/{ch.id}</b>-এ দেখবেন কোন সিরিয়াল কখন — বাড়ি থেকে দেখে আসবেন, ভিড় কমবে (SMS লাগে না)
                </span>
                <a href={`#/q/${ch.id}`} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline">
                    খুলে দেখুন
                </a>
            </div>
            <button type="button" onClick={() => setLocalDoc(true)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-slate-600 hover:bg-slate-50">
                <Plus className="h-4 w-4" /> অন্য ডাক্তার এই দোকানে বসেন (অ্যাপে নেই)? যোগ করুন
            </button>
            <OtherChamberSerial />
            {adding && <AddSerialSheet d={d} ch={ch} onClose={() => setAdding(false)} />}
            {localDoc && <LocalDoctorSheet onClose={() => setLocalDoc(false)} />}
        </div>
    );
}

export default function Chamber() {
    return (
        <div>
            <PageHeader title="আজকের চেম্বার" en="Chamber today" subtitle="ডাক্তার এসেছেন কিনা, কে ভেতরে, কে পরে, ফি আর দিনশেষের হিসাব — এক পাতায়" />
            <HowItWorks
                id="ph-chamber"
                steps={[
                    { icon: Stethoscope, t: 'ডাক্তার এসেছেন?' },
                    { icon: ListOrdered, t: 'সিরিয়ালে ডাকুন' },
                    { icon: Banknote, t: 'দিনশেষে হিসাব মেটান' },
                ]}
                note="কাউন্টারে নেওয়া ফি ডাক্তারের টাকা — চুক্তির অংশ দোকান রাখে, বাকিটা দিনশেষে ডাক্তারকে দিন।"
            />
            <ChamberDesk />
        </div>
    );
}

/* ---------- ১ ডাক্তার এসেছেন? ---------- */
function StatusCard({ d, ch }) {
    const st = useStore();
    const day = chamberDayOf(st, ch.id);
    const plan = chamberPlan(d, ch);
    const ranges = plan.weekly[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()]] || [];
    const time = ranges.map((r) => r.split('-').map((t) => fmtTime(t, 'bn')).join('–')).join(', ');
    const set = (status, opts) => st.ch_setStatus(d.id, ch.id, status, opts);
    const tone = { expected: 'bg-slate-50 ring-line', arrived: 'bg-emerald-50 ring-emerald-200', late: 'bg-amber-50 ring-amber-200', off: 'bg-rose-50 ring-rose-200' }[day.status];
    const label = { expected: 'এখনো আসেননি', arrived: `এসেছেন${day.arrivedAt ? ` · ${fmtTime(day.arrivedAt, 'bn')}` : ''}`, late: `~${digits(day.lateMin, 'bn')} মিনিট দেরি — রোগীরা SMS পেয়েছেন`, off: `আজ বসবেন না — রোগীরা SMS পেয়েছেন` }[day.status];
    return (
        <Card data-tour="chamber-status" className={cx('p-4 ring-1', tone)}>
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-lg font-semibold">
                        {d.name} {d.verified ? <BadgeCheck className="h-4 w-4 text-sky-600" /> : d.offApp && <Badge>অ্যাপে নেই — SMS পান</Badge>}
                    </div>
                    <div className="text-xs text-muted">
                        {ch.name} · {time || 'আজ সময় দেওয়া নেই'} · {plan.mode === 'serial' ? `সিরিয়াল, দিনে ${digits(plan.maxPerDay, 'bn')} জন` : `সময় ধরে, ${digits(plan.slotMin, 'bn')} মিনিট`} · ফি {taka(chamberFee(d, ch))}
                    </div>
                </div>
                <Badge tone={{ expected: 'slate', arrived: 'green', late: 'amber', off: 'red' }[day.status]}>{label}</Badge>
            </div>
            {day.status !== 'off' && (
                <div className="mt-3 grid grid-cols-3 gap-2">
                    <Button variant={day.status === 'arrived' ? 'primary' : 'outline'} className="min-h-12" disabled={day.status === 'arrived'} onClick={() => set('arrived')}>
                        <Check className="h-4 w-4" /> এসেছেন
                    </Button>
                    <Popover
                        title="কত দেরি হবে? (অপেক্ষায় সবাই SMS পাবেন)"
                        width={300}
                        trigger={({ ref, props }) => (
                            <Button ref={ref} {...props} variant="outline" className="min-h-12">
                                <Clock className="h-4 w-4" /> দেরি হবে
                            </Button>
                        )}
                    >
                        {({ close }) => (
                            <div className="grid grid-cols-3 gap-2">
                                {[15, 30, 60].map((m) => (
                                    <Chip key={m} onClick={() => (set('late', { lateMin: m }), close?.())} className="min-h-12 px-1 text-sm">
                                        {digits(m, 'bn')} মিনিট
                                    </Chip>
                                ))}
                            </div>
                        )}
                    </Popover>
                    <Button
                        variant="ghost"
                        className="min-h-12 text-rose-700"
                        onClick={async () => {
                            if (await confirmAsk({ title: 'আজ ডাক্তার বসবেন না?', body: 'অপেক্ষায় থাকা সবাই SMS পাবেন — এক চাপে নতুন সময় নেবেন বা পুরো টাকা ফেরত পাবেন। আজকের বুকিং বন্ধ হবে।', confirmText: 'হ্যাঁ, সবাইকে জানান', tone: 'danger' })) set('off');
                        }}
                    >
                        <XCircle className="h-4 w-4" /> আজ আসবেন না
                    </Button>
                </div>
            )}
        </Card>
    );
}

/* ---------- ২ এখন ভেতরে / পরের জন ---------- */
function NowCard({ d, ch, onAdd }) {
    const st = useStore();
    const q = queueOf(st, d.id, ch.id);
    const inside = q.find((a) => a.status === 'in');
    const next = q.find(isWaiting);
    const name = (a) => st.patients.find((p) => p.id === a?.patientId)?.name || 'রোগী';
    const day = chamberDayOf(st, ch.id);
    return (
        <Card className="p-4" data-tour="chamber-now">
            <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-blue-50 p-2">
                    <div className="text-[11px] text-muted">এখন ভেতরে</div>
                    <div className="text-2xl font-bold tabular-nums text-blue-800">{inside ? digits(inside.serial, 'bn') : '—'}</div>
                    <div className="truncate text-[11px]">{inside ? name(inside) : ''}</div>
                </div>
                <div className="rounded-xl bg-amber-50 p-2">
                    <div className="text-[11px] text-muted">অপেক্ষায়</div>
                    <div className="text-2xl font-bold tabular-nums text-amber-800">{digits(q.filter(isWaiting).length, 'bn')}</div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2">
                    <div className="text-[11px] text-muted">দেখা শেষ</div>
                    <div className="text-2xl font-bold tabular-nums text-emerald-800">{digits(q.filter((a) => a.status === 'done').length, 'bn')}</div>
                </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <Button size="lg" disabled={day.status === 'off' || (!next && !inside)} onClick={() => st.ch_callNext(d.id, ch.id, { by: 'ফার্মেসির কাউন্টার' })} data-tour="chamber-next">
                    <ListOrdered className="h-5 w-5" /> {next ? `পরের জনকে ডাকুন — ${digits(next.serial, 'bn')} · ${name(next)}` : inside ? 'শেষ করুন — আর কেউ নেই' : 'অপেক্ষায় কেউ নেই'}
                </Button>
                <Button size="lg" variant="outline" disabled={day.status === 'off'} onClick={onAdd}>
                    <UserPlus className="h-5 w-5" /> ফোনে / সামনে আসা রোগী
                </Button>
            </div>
            {inside && (
                <button type="button" onClick={() => st.ch_missed(inside.id, { by: 'ফার্মেসির কাউন্টার' })} className="mt-2 text-xs text-slate-600 underline">
                    {digits(inside.serial, 'bn')} নম্বর ডাকার পর আসেননি? এক চাপে পরের জনকে ডাকুন — পরে এলে ২ জনের পরে বসবেন
                </button>
            )}
        </Card>
    );
}

/* ---------- ৩ the line ---------- */
function Line({ d, ch }) {
    const st = useStore();
    const { session } = st;
    const q = queueOf(st, d.id, ch.id);
    const [tab, setTab] = useState('wait');
    const list = q.filter((a) => (tab === 'wait' ? isWaiting(a) || a.status === 'in' : tab === 'missed' ? a.status === 'missed' : a.status === 'done'));
    const missedN = q.filter((a) => a.status === 'missed').length;
    if (!q.length) return <EmptyState icon={ListOrdered} title="আজ এখনো কোনো সিরিয়াল নেই" text="রোগী অ্যাপে, ফোনে বা দোকানে এসে নাম দিলে এখানে আসবে।" />;
    return (
        <div className="space-y-2" data-tour="chamber-line">
            <div className="flex gap-2">
                {[
                    ['wait', `লাইনে (${digits(q.filter((a) => isWaiting(a) || a.status === 'in').length, 'bn')})`],
                    ['missed', `আসেননি (${digits(missedN, 'bn')})`],
                    ['done', `দেখা শেষ (${digits(q.filter((a) => a.status === 'done').length, 'bn')})`],
                ].map(([v, l]) => (
                    <Chip key={v} on={tab === v} onClick={() => setTab(v)} className="min-h-10 px-3 text-xs">
                        {l}
                    </Chip>
                ))}
            </div>
            {list.map((a) => {
                const p = st.patients.find((x) => x.id === a.patientId);
                const via = VIA[a.via] || (a.bookerType === 'patient' ? VIA.app : VIA.pharmacy);
                const eta = isWaiting(a) ? etaMin(st, d, ch, q, a) : null;
                const reach = reachOf(st, a);
                return (
                    <Card key={a.id} className={cx('flex flex-wrap items-center gap-3 p-3', a.status === 'in' && 'border-blue-300 bg-blue-50/40')}>
                        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-lg font-bold tabular-nums">{digits(a.serial, 'bn')}</div>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium">{p?.name || 'রোগী'}</span>
                                <Badge tone={via.tone}>{via.bn}</Badge>
                                {a.requeueAt && <Badge tone="amber">আবার লাইনে</Badge>}
                                {a.status === 'in' && <Badge tone="blue">ভেতরে</Badge>}
                                {a.groupId && <Badge tone="violet">একসাথে {q.filter((x) => x.groupId === a.groupId).map((x) => digits(x.serial, 'bn')).join('+')}</Badge>}
                                {a.status !== 'done' && <Badge tone={reach.kind === 'app' ? 'green' : 'slate'}>{reachLabel(reach)}</Badge>}
                            </div>
                            <div className="text-xs text-muted">
                                {(reach.phone || p?.phone) ? digits(reach.phone || p.phone, 'bn') : 'ফোন নেই'}
                                {reach.name && reach.name !== p?.name && ` (${reach.name})`}
                                {eta != null && (eta === 0 ? ' · পরের জন' : ` · ~${digits(eta, 'bn')} মিনিট পরে`)}
                                {' · '}
                                {a.paid ? <span className="text-emerald-700">ফি দেওয়া{a.bookerType === 'patient' ? ' (অ্যাপে)' : ''}</span> : <span className="font-medium text-amber-700">{a.advance ? `অগ্রিম ${taka(a.advance)} অ্যাপে · নিতে হবে ${taka(dueAtChamber(a))}` : `ফি বাকি ${taka(a.fee)}`}</span>}
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {!a.paid && a.status !== 'missed' && (
                                <>
                                    <Button size="sm" variant="soft" onClick={() => st.ch_takeFee(a.id, 'cash', session?.userName)}>
                                        <Banknote className="h-4 w-4" /> ক্যাশ
                                    </Button>
                                    <Button size="sm" variant="ghost" onClick={() => st.ch_takeFee(a.id, 'bkash', session?.userName)} aria-label="bKash-এ ফি">
                                        <Smartphone className="h-4 w-4" />
                                    </Button>
                                </>
                            )}
                            {a.status === 'missed' && (
                                <>
                                    <Button size="sm" variant="outline" onClick={() => st.ch_requeue(a.id)}>
                                        <Undo2 className="h-4 w-4" /> এসেছেন — ২ জনের পরে
                                    </Button>
                                    <button type="button" onClick={() => st.ch_requeue(a.id, { after: 0 })} className="text-xs text-slate-600 underline">
                                        জরুরি / বয়স্ক? এখনই পরের জন
                                    </button>
                                </>
                            )}
                            {isWaiting(a) && (
                                <Button size="sm" variant="ghost" aria-label="আসেননি" onClick={() => st.ch_missed(a.id)}>
                                    <UserX className="h-4 w-4" />
                                </Button>
                            )}
                            {(reach.phone || p?.phone) && (
                                <a href={`tel:${reach.phone || p.phone}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-600 ring-1 ring-line" aria-label="ফোন করুন">
                                    <Phone className="h-4 w-4" />
                                </a>
                            )}
                        </div>
                    </Card>
                );
            })}
            {!list.length && <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-muted">কেউ নেই</p>}
        </div>
    );
}

/* ---------- ৪ phone / walk-in serial ---------- */
// Who: ui/SerialPeople.jsx (phone → known people as chips, one or several, + names of people without a phone).
function AddSerialSheet({ d, ch, onClose }) {
    const st = useStore();
    const { session } = st;
    const [who, setWho] = useState(emptyPeople);
    const [via, setVia] = useState('phone');
    const [pay, setPay] = useState(null); // null = at the chamber later
    const count = peopleCount(st, who);
    const ok = count > 0 && (via === 'walkin' || fullPhone(who.phone));
    const save = () => {
        const r = st.ch_addSerial({ doctorId: d.id, chamberId: ch.id, people: peopleOf(st, who), phone: who.phone, via, payNow: pay, by: session?.userName, pharmacyId: OUR });
        if (r) onClose();
    };
    return (
        <Modal
            open
            onClose={onClose}
            title="সিরিয়াল দিন"
            subtitle={`${d.name} · আজ`}
            dirty={!!who.phone || count > 0}
            footer={
                <Button size="lg" className="w-full" disabled={!ok} onClick={save}>
                    <ListOrdered className="h-5 w-5" /> {count > 1 ? `সিরিয়াল দিন — ${digits(count, 'bn')} জন` : 'সিরিয়াল দিন'}
                </Button>
            }
        >
            <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                    <Chip on={via === 'phone'} onClick={() => setVia('phone')} className="min-h-12 text-sm">
                        <Phone className="mr-1 inline h-4 w-4" /> ফোনে বলছেন
                    </Chip>
                    <Chip on={via === 'walkin'} onClick={() => setVia('walkin')} className="min-h-12 text-sm">
                        <UserPlus className="mr-1 inline h-4 w-4" /> সামনে আছেন
                    </Chip>
                </div>
                <SerialPeople value={who} onChange={setWho} d={d} ch={ch} walkin={via === 'walkin'} />
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">ফি {taka(chamberFee(d, ch))}</div>
                    <div className="grid grid-cols-3 gap-2">
                        {[
                            [null, 'চেম্বারে এসে'],
                            ['cash', 'এখন ক্যাশ'],
                            ['bkash', 'এখন bKash'],
                        ].map(([v, l]) => (
                            <Chip key={l} on={pay === v} onClick={() => setPay(v)} className="min-h-11 px-1 text-xs">
                                {l}
                            </Chip>
                        ))}
                    </div>
                </div>
                <p className="text-xs text-muted">ফোনেই সিরিয়াল নম্বরটা বলে দিন — রোগী ডাক্তারের পাতায় দেখবেন কখন পালা। ডাক্তার দেরি করলে বা না এলে শুধু তখন SMS যাবে।</p>
            </div>
        </Modal>
    );
}

/* ---------- অন্য দোকানে বসা ডাক্তারের সিরিয়াল (রোগী এখানে এসেছেন / ফোন করেছেন) ---------- */
// The patient is at OUR counter but the doctor sits at another shop. We give the serial from here; it joins that shop's
// line (same engine), the number is told here (no SMS), and the fee is paid at that chamber — no money at our counter.
// Who: ui/SerialPeople (phone → family on one phone, one or several, names of people without a phone).
export function OtherChamberSerial({ className }) {
    const st = useStore();
    const list = chamberPharmacies(st).filter(({ p }) => p.id !== OUR);
    const [open, setOpen] = useState(false);
    const [shop, setShop] = useState(null);
    const [who, setWho] = useState(emptyPeople);
    if (!list.length) return null;
    const close = () => (setShop(null), setOpen(false), setWho(emptyPeople));
    return (
        <div className={className}>
            <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
                <Store className="h-4 w-4" /> অন্য দোকানে বসা ডাক্তারের সিরিয়াল দিন
            </Button>
            {open && !shop && (
                <Modal open onClose={close} title="কোন দোকানের ডাক্তার?" subtitle="রোগী যেখানে ডাক্তার দেখাবেন">
                    <div className="space-y-2">
                        {list.map(({ p, list: docs }) => (
                            <button key={p.id} type="button" onClick={() => setShop({ p, docs })} className="flex min-h-14 w-full items-start gap-3 rounded-xl border border-line p-3 text-left hover:bg-slate-50">
                                <Store className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                                <span className="min-w-0 flex-1 text-sm">
                                    <b>{p.name}</b> <span className="text-xs text-muted">· {p.area}</span>
                                    {docs.map(({ d, ch }) => (
                                        <span key={ch.id} className="block text-xs text-muted">
                                            {d.name} · {daysLine(d, ch)}
                                        </span>
                                    ))}
                                </span>
                            </button>
                        ))}
                    </div>
                </Modal>
            )}
            {shop && (
                <ChamberSerialSheet
                    p={shop.p}
                    docs={shop.docs}
                    onClose={close}
                    whoReady={peopleCount(st, who) > 0 && fullPhone(who.phone)}
                    doneNote={`রোগীকে বলুন: ফি ${shop.p.name}-এ গিয়ে দেবেন। সিরিয়াল নম্বরটা বলে দিন — কখন পালা ডাক্তারের পাতায় দেখবেন।`}
                    who={<SerialPeople value={who} onChange={setWho} phoneLabel="মোবাইল (যিনি খবর পাবেন)" />}
                    onBook={({ d, ch, w }) => st.ch_addSerial({ doctorId: d.id, chamberId: ch.id, people: peopleOf(st, who), phone: who.phone, via: 'phone', date: w.iso, by: st.session?.userName, pharmacyId: OUR, bookedBy: OUR, bookerType: 'pharmacy' })}
                />
            )}
        </div>
    );
}

/* ---------- ৫ দিনশেষের হিসাব ---------- */
function MoneyCard({ d, ch }) {
    const st = useStore();
    const m = chamberMoney(st, d, ch);
    const [deal, setDeal] = useState(m.deal);
    const dealText = m.deal.kind === 'perPatient' ? `রোগী প্রতি ${taka(m.deal.amount || 0)}` : m.deal.kind === 'rent' ? `দিনের ভাড়া ${taka(m.deal.amount || 0)}` : m.deal.kind === 'share' ? `ফি-র ${digits(m.deal.pct || 0, 'bn')}%` : 'কোনো ভাগ নেই';
    return (
        <Card className="p-4" data-tour="chamber-money">
            <div className="flex items-start justify-between gap-2">
                <div className="font-semibold">আজকের চেম্বারের হিসাব</div>
                <FormPopover
                    title="ডাক্তারের সাথে চুক্তি"
                    width={320}
                    onOpenChange={(o) => o && setDeal(m.deal)}
                    onSave={() => st.ch_setDeal(ch.id, { kind: deal.kind, amount: Number(deal.amount) || 0, pct: Number(deal.pct) || 0, note: deal.note || '' })}
                    trigger={({ ref, props }) => (
                        <Button ref={ref} {...props} size="sm" variant="ghost">
                            <Settings2 className="h-4 w-4" /> চুক্তি: {dealText}
                        </Button>
                    )}
                >
                    <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-1.5">
                            {Object.entries(DEAL_BN).map(([k, l]) => (
                                <Chip key={k} on={deal.kind === k} onClick={() => setDeal({ ...deal, kind: k })} className="min-h-11 px-1 text-xs">
                                    {l}
                                </Chip>
                            ))}
                        </div>
                        {(deal.kind === 'perPatient' || deal.kind === 'rent') && (
                            <Field label={deal.kind === 'rent' ? 'প্রতি দিনের ভাড়া ৳ (যেদিন রোগী দেখেন)' : 'প্রতি রোগী ৳'}>
                                <Input inputMode="numeric" value={deal.amount || ''} onChange={(e) => setDeal({ ...deal, amount: e.target.value.replace(/\D/g, '') })} />
                            </Field>
                        )}
                        {deal.kind === 'share' && (
                            <Field label="কাউন্টারে নেওয়া ফি-র কত %">
                                <Input inputMode="numeric" value={deal.pct || ''} onChange={(e) => setDeal({ ...deal, pct: e.target.value.replace(/\D/g, '') })} />
                            </Field>
                        )}
                        <p className="text-[11px] text-muted">ডাক্তার অ্যাপে থাকলে তিনিও এই চুক্তি দেখবেন। ওষুধ বিক্রি থেকে ডাক্তার কিছু পান না।</p>
                    </div>
                </FormPopover>
            </div>
            {/* the same numbers as below, as one bar: who keeps which part of today's counter fees */}
            {m.collected > 0 && m.toDoctor >= 0 && (
                <MoneySplit
                    className="mt-2"
                    format={taka}
                    caption={`কাউন্টারে নেওয়া ${taka(m.collected)} ফি — কার কত`}
                    parts={[
                        { label: 'ডাক্তার', amount: m.toDoctor, tone: 'brand' },
                        { label: 'দোকান', amount: m.keep, tone: 'emerald' },
                    ]}
                />
            )}
            <dl className="mt-2 space-y-1.5 text-sm">
                <Row k="দেখা শেষ" v={`${digits(m.seen, 'bn')} জন`} />
                <Row k="কাউন্টারে নেওয়া ফি (ডাক্তারের টাকা)" v={taka(m.collected)} sub={m.cash !== m.collected ? `ক্যাশ ${taka(m.cash)} · bKash ${taka(m.collected - m.cash)}` : null} />
                {m.appPaid > 0 && <Row k="অ্যাপে আগে দিয়েছেন" v={`${digits(m.appPaid, 'bn')} জন`} sub="এই টাকা প্ল্যাটফর্ম ডাক্তারকে দেবে — ড্রয়ারে নেই" />}
                <Row k={`দোকানের অংশ (${dealText})`} v={`− ${taka(m.keep)}`} />
                <div className="border-t border-dashed border-line pt-2">
                    <Row k={<b>{m.toDoctor >= 0 ? 'ডাক্তারকে দিন' : 'ডাক্তার দোকানকে দেবেন'}</b>} v={<b className="text-lg">{taka(Math.abs(m.toDoctor))}</b>} />
                </div>
            </dl>
            {m.settled ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
                    <Check className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                        হিসাব মিটেছে {fmtTime(m.settled.at, 'bn')} · ডাক্তারকে SMS গেছে
                        <span className="mt-0.5 block text-xs text-emerald-800">“{m.settled.sms}”</span>
                    </span>
                </div>
            ) : (
                <Button
                    className="mt-3 w-full"
                    size="lg"
                    variant={m.waiting ? 'outline' : 'primary'}
                    onClick={async () => {
                        if (m.waiting && !(await confirmAsk({ title: `এখনো ${digits(m.waiting, 'bn')} জন লাইনে — তবুও হিসাব মেটাবেন?`, body: 'পরে আসা রোগীর ফি এই হিসাবে ধরা হবে না।', confirmText: 'হ্যাঁ, মেটান' }))) return;
                        st.ch_settle(d.id, ch.id, { method: 'cash', by: st.session?.userName });
                    }}
                >
                    <HandCoins className="h-5 w-5" /> {m.toDoctor >= 0 ? `হিসাব মিটিয়েছি — ডাক্তারকে ${taka(m.toDoctor)} দিলাম` : `হিসাব মিটিয়েছি — ডাক্তার ${taka(-m.toDoctor)} দেবেন`}
                </Button>
            )}
            <p className="mt-2 text-[11px] text-muted">এই টাকা দোকানের বিক্রি নয় — দিনশেষের ড্রয়ারে “ডাক্তার বুকিং (ক্যাশে)” লাইনে আলাদা দেখায়। হিসাব মেটালে ডাক্তার SMS-এ পুরো হিসাব পান{d.offApp ? ' (তিনি অ্যাপে নেই, তবুও)' : ''}।</p>
        </Card>
    );
}
const Row = ({ k, v, sub }) => (
    <div className="flex items-start justify-between gap-3">
        <dt className="text-muted">
            {k}
            {sub && <span className="block text-[11px]">{sub}</span>}
        </dt>
        <dd className="tabular-nums">{v}</dd>
    </div>
);

/* ---------- doctor not on the app ---------- */
function LocalDoctorSheet({ onClose }) {
    const st = useStore();
    const [f, setF] = useState({ name: '', phone: '', specialty: 'Medicine', days: ['Sat', 'Mon', 'Wed'], start: '18:00', end: '21:00', fee: '500', maxPerDay: '20' });
    const ok = f.name.trim() && f.phone.replace(/\D/g, '').length >= 11 && f.days.length;
    return (
        <Modal
            open
            onClose={onClose}
            title="চেম্বারে ডাক্তার যোগ"
            subtitle="ডাক্তার অ্যাপে নেই — সিরিয়াল আর হিসাব আপনি চালাবেন"
            dirty={!!f.name}
            footer={
                <Button size="lg" className="w-full" disabled={!ok} onClick={() => (st.ch_addLocalDoctor({ ...f, fee: Number(f.fee) || 0, maxPerDay: Number(f.maxPerDay) || 20, pharmacyId: OUR, pharmacyName: pharmacy.name }), onClose())}>
                    <Send className="h-5 w-5" /> যোগ করুন — ডাক্তারকে SMS যাবে
                </Button>
            }
        >
            <div className="space-y-3">
                <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="ডাক্তারের নাম">
                        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="যেমন: Abdul Karim" />
                    </Field>
                    <Field label="মোবাইল (SMS যাবে)">
                        <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                    </Field>
                </div>
                <Field label="কোন দিন বসেন">
                    <div className="flex flex-wrap gap-1.5">
                        {DAYS.map(([k, l]) => (
                            <Chip key={k} on={f.days.includes(k)} onClick={() => setF({ ...f, days: f.days.includes(k) ? f.days.filter((x) => x !== k) : [...f.days, k] })} className="min-h-10 px-3 text-sm">
                                {l}
                            </Chip>
                        ))}
                    </div>
                </Field>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Field label="শুরু">
                        <Input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} />
                    </Field>
                    <Field label="শেষ">
                        <Input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} />
                    </Field>
                    <Field label="ফি ৳">
                        <Input inputMode="numeric" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value.replace(/\D/g, '') })} />
                    </Field>
                    <Field label="দিনে কতজন">
                        <Input inputMode="numeric" value={f.maxPerDay} onChange={(e) => setF({ ...f, maxPerDay: e.target.value.replace(/\D/g, '') })} />
                    </Field>
                </div>
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">ডাক্তার অ্যাপে না থাকলেও সব চলবে: সিরিয়াল, রোগীর SMS, ফি আর দিনশেষের হিসাব। ডাক্তার SMS-এ হিসাব পাবেন আর অ্যাপে আসার লিংক — এলে নিজে থেকে সব মিলে যাবে। রোগীর অ্যাপে এই ডাক্তার দেখাবে না, যতক্ষণ না তিনি নিজে যোগ দিয়ে যাচাই হন।</p>
            </div>
        </Modal>
    );
}
