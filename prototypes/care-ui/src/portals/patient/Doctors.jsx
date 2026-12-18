// Doctors: AI Health Assistant · Consult Now · Find Doctor · Appointments (+ chamber serial).

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BadgeCheck, Star, Video, MapPin, Clock, Languages, Mic, MicOff, CameraOff, PhoneOff, Stethoscope, CalendarDays, Headphones, FileText, CalendarClock, Sparkles } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, EmptyState, FilterPopover, SectionTitle, Select, confirmAsk } from '../../ui/kit';
import ConsultChat from '../../ui/ConsultChat';
import { cx, fmtDate, taka, fmtTime, isToday } from '../../lib/format';
import { ME, PtDetailDrawer, PtModal, SubNav, bnDigits, usePatient } from './common';
import { maskAccount } from '../../mock/slices/doctor';
import { changeRules, refundRules } from '../../mock/slices/fees';
import ChangeBooking from '../../ui/ChangeBooking';
import { nextVisit, takesOnline, whenText, chamberFeeText } from '../../lib/booking';
import PharmacyChambers from './PharmacyChambers';
import { creditLive } from '../../mock/slices/patient';
import { BookSheet, MODE_BN, physical } from './ConsultBook';
import { SPECIALTY_FULL } from '../../landing/DoctorProfile';
import { openAi } from '../../ui/ai/openAi';
import { doctorKind } from '../../lib/doctorKind';
import { DENTAL_PRICE_SAMPLE } from '../doctor/DentalChart';
import { currentJobs, jobLine } from '../../lib/doctorProfile';
import { inSpecialty, specsOf, alsoLine } from '../../lib/careEngine';

const initials = (name = '') => name.replace(/^Dr\.?\s*/i, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const specBn = (s) => SPECIALTY_FULL[s] || s;
const LiveDot = () => <span className="pulse-ring inline-block h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />;

const minFee = (doc) =>Math.min(...['chamber', 'video'].map((k) => doc.fees[k]).filter(Boolean));

function DoctorCard({ doc, onOpen, onNow }) {
    // "পরবর্তী" from the doctor's real schedule (same engine as booking), never a typed text.
    const { appointments, L } = useStore();
    const net = takesOnline(doc);
    const next = nextVisit(doc, appointments);
    return (
        <Card className="lift p-3">
            <button className="flex w-full items-start gap-3 text-left" onClick={onOpen}>
                <div className="relative shrink-0">
                    <div className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-base font-semibold text-brand-800">{initials(doc.name)}</div>
                    {doc.verified && (
                        <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-brand-700 text-white ring-2 ring-white" title={L('BMDC যাচাই করা', 'BMDC verified')}>
                            <BadgeCheck className="h-3 w-3" />
                        </span>
                    )}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{doc.name}</div>
                    <div className="truncate text-xs text-muted">{doc.degrees}</div>
                    {alsoLine(doc) && <div className="truncate text-xs text-slate-600">{alsoLine(doc)}</div>}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                        <Badge tone="brand">{specBn(doc.specialty)}</Badge>
                        {['dental', 'specialist'].includes(doctorKind(doc).key) && <Badge tone="violet">{doctorKind(doc).bn}</Badge>}
                        <span className="flex items-center gap-0.5"><Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {bnDigits(doc.rating)} ({bnDigits(doc.reviews)})</span>
                        <span className="text-muted">{L(`${bnDigits(doc.experience)} বছর`, `${bnDigits(doc.experience)} yrs`)}</span>
                    </div>
                </div>
            </button>
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
                <div className="text-sm">
                    {net && doc.fees.video && <span className="mr-2">{L('ভিডিও', 'Video')} <b>{taka(doc.fees.video)}</b></span>}
                    {/* each chamber may have its own fee → "৳৫০০–৳৮০০" */}
                    {chamberFeeText(doc) && <span className={net ? 'text-muted' : undefined}>{L('চেম্বার', 'Chamber')} {net ? chamberFeeText(doc) : <b>{chamberFeeText(doc)}</b>}</span>}
                    {!net && <Badge tone="amber" className="ml-2">{L('শুধু চেম্বারে', 'Chamber only')}</Badge>}
                    <div className={cx('flex items-center gap-1.5 text-xs', net && doc.availableNow ? 'font-medium text-emerald-700' : 'text-muted')}>
                        {net && doc.availableNow ? <><LiveDot /> {L('এখন অনলাইন', 'Online now')}</> : next ? `${L('পরবর্তী খালি', 'Next free')}: ${whenText(next.iso)}${next.online ? '' : ` · ${next.ch.name}`}` : L('সামনে খালি সময় নেই', 'No free time coming up')}
                    </div>
                </div>
                {onNow && net && doc.availableNow ? <Button className="shrink-0" onClick={onNow}>{L('এখনই দেখান', 'See now')}</Button> : <Button variant="outline" className="shrink-0" onClick={onOpen}>{L('প্রোফাইল', 'Profile')}</Button>}
            </div>
        </Card>
    );
}

function DoctorProfile({ doc, onClose, onBook }) {
    const { L } = useStore();
    return (
        <PtDetailDrawer open onClose={onClose} title={L('ডাক্তারের প্রোফাইল', "Doctor's profile")} subtitle={`${doc.name} · ${specBn(doc.specialty)}`} actions={<Button className="w-full" size="lg" onClick={onBook}>{L('সিরিয়াল নিন', 'Book a serial')}</Button>}>
            <div className="space-y-4 text-sm">
                <div className="rx-paper -mx-1 flex items-center gap-3 rounded-2xl p-3">
                    <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-white text-xl font-semibold text-brand-800 ring-1 ring-brand-200">{initials(doc.name)}</div>
                    <div className="min-w-0">
                        <div className="font-display flex items-center gap-1 text-xl leading-tight">{doc.name} {doc.verified && <BadgeCheck className="h-4 w-4 text-brand-700" />}</div>
                        <div className="text-slate-600">{doc.degrees}</div>
                        <div className="text-slate-600">{doctorKind(doc).bn} · {doctorKind(doc).reg} · {L(`${bnDigits(doc.experience)} বছর অভিজ্ঞতা`, `${bnDigits(doc.experience)} years experience`)}</div>
                    </div>
                </div>
                <a href={`#/d/${doc.id}`} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-1 text-sm font-medium text-brand-700 underline decoration-brand-200 underline-offset-4">
                    {L('পুরো প্রোফাইল ও শেয়ারের লিংক →', 'Full profile and share link →')}
                </a>
                {alsoLine(doc) && <p className="text-sm text-slate-700">{alsoLine(doc)}</p>}
                {currentJobs(doc).map((j, i) => <p key={i} className="text-sm text-slate-700">{L('বর্তমানে', 'Now at')}: {jobLine(j)}</p>)}
                <div className="flex flex-wrap gap-2">
                    <Badge tone="brand">{specBn(doc.specialty)}</Badge>
                    <Badge><Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {bnDigits(doc.rating)} · {bnDigits(doc.reviews)} {L('রিভিউ', 'reviews')}</Badge>
                    <Badge><Languages className="h-3 w-3" /> {doc.languages.join(', ')}</Badge>
                </div>
                <div>
                    <SectionTitle>{L('চেম্বার ও সময়', 'Chambers & times')}</SectionTitle>
                    <div className="space-y-2">
                        {doc.chambers.map((c) => (
                            <div key={c.id} className="flex items-start gap-2 rounded-xl bg-slate-50 p-3">
                                {c.name === 'Online' ? <Video className="mt-0.5 h-4 w-4 text-violet-600" /> : <MapPin className="mt-0.5 h-4 w-4 text-sky-600" />}
                                <div>
                                    <div className="font-medium">{c.name === 'Online' ? L('অনলাইন', 'Online') : c.name}</div>
                                    <div className="text-muted">{c.address}</div>
                                    <div className="flex items-center gap-1 text-muted"><Clock className="h-3 w-3" /> {c.days} · {c.time}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                <div>
                    <SectionTitle>{L('ফি', 'Fees')}</SectionTitle>
                    <div className="grid grid-cols-2 gap-2">
                        {[['chamber', L('চেম্বার', 'Chamber')], ['video', L('ভিডিও কল', 'Video call')], ['review', L('রিপোর্ট দেখানো', 'Report review')], ['followup', L('ফলো-আপ', 'Follow-up')]]
                            .filter(([k]) => doc.fees[k] && (k !== 'chamber' || physical(doc).length))
                            .map(([k, l]) => (
                                <div key={k} className="rounded-xl border border-line p-2.5">
                                    <div className="text-xs text-muted">{l}</div>
                                    {/* chamber: each place its own fee → "৳৫০০–৳৮০০" */}
                                    <div className="font-semibold">{k === 'chamber' ? chamberFeeText(doc) : taka(doc.fees[k])}</div>
                                </div>
                            ))}
                    </div>
                    {doc.fees.freeWindowDays && <p className="mt-2 text-xs text-muted">{L(`${bnDigits(doc.fees.freeWindowDays)} দিনের মধ্যে ফলো-আপে কম ফি।`, `Lower fee for follow-up within ${bnDigits(doc.fees.freeWindowDays)} days.`)}</p>}
                </div>
                {/* dentist: what each treatment roughly costs (the dentist's own prices, or নমুনা) — patients ask this first */}
                {doctorKind(doc).priced && (
                    <div>
                        <SectionTitle>{L('চিকিৎসা ও আনুমানিক দাম', 'Treatments & rough prices')}</SectionTitle>
                        <div className="divide-y divide-line rounded-xl border border-line">
                            {Object.entries({ ...DENTAL_PRICE_SAMPLE, ...(doc.dentalPrices || {}) }).map(([k, v]) => (
                                <div key={k} className="flex justify-between gap-2 px-3 py-1.5">
                                    <span>{k}</span>
                                    <span className="font-medium">{taka(v)}{/স্কেলিং|ফ্লুরাইড|ব্রেস|ডেঞ্চার/.test(k) ? '' : L(' / দাঁত', ' / tooth')}</span>
                                </div>
                            ))}
                        </div>
                        <p className="mt-1 text-xs text-muted">{L('দাঁত দেখে ডাক্তার ঠিক খরচ বলবেন।', 'The doctor will tell the exact cost after seeing the teeth.')}{doc.dentalPrices ? '' : L(' (নমুনা দাম)', ' (sample prices)')}</p>
                    </div>
                )}
            </div>
        </PtDetailDrawer>
    );
}

function VideoRoom({ appt, doc, onClose }) {
    const st = useStore();
    const { notify, setAppointmentStatus, doc_noShow, doc_consults = [] } = st;
    const rr = refundRules(st);
    const { me } = usePatient();
    const [mic, setMic] = useState(true);
    const [miss, setMiss] = useState(false);
    if (miss) {
        // Full refund = visit fee + the সুবিধা ফি the patient paid; credit used on this booking always returns as credit.
        const total = (Number(appt.fee) || 0) + (appt.bookingFee?.payer === 'patient' ? Number(appt.bookingFee.amount) || 0 : 0);
        const fromCredit = Math.min(total, Number(appt.creditUsed) || 0);
        const method = appt.payment && appt.payment !== 'ক্রেডিট' ? appt.payment : doc_consults.find((c) => c.apptId === appt.id)?.method || 'bKash';
        const to = maskAccount(method, appt.payAccount || me?.phone);
        return (
            <PtModal open onClose={onClose} title={st.L('ডাক্তার যোগ দেননি', 'The doctor did not join')} subtitle={st.L(`${doc?.name} · পুরো ${taka(total)} ফেরত`, `${doc?.name} · full ${taka(total)} back`)}>
                <div className="space-y-3 text-sm">
                    <p>{st.L('দুঃখিত — ডাক্তার সময়মতো যোগ দেননি। পুরো টাকা ফেরত পাবেন। কীভাবে নেবেন?', "Sorry — the doctor did not join on time. You'll get all your money back. How do you want it?")}</p>
                    <Button data-tour="pt-refund-credit" size="lg" className="h-auto w-full flex-col py-2.5" onClick={() => (doc_noShow(appt.id, 'doctor', { refundTo: 'credit' }), onClose())}>
                        {st.L('পরের বুকিংয়ে ব্যবহার করুন', 'Use on your next booking')} — {taka(total)}
                        <span className="block text-xs font-normal opacity-90">{st.L(`এখনই ক্রেডিট · যেকোনো ডাক্তারে · ${bnDigits(rr.creditMonths)} মাস মেয়াদ · পরে তুলেও নিতে পারবেন`, `Credit now · any doctor · valid ${bnDigits(rr.creditMonths)} months · you can take it out later too`)}</span>
                    </Button>
                    <Button data-tour="pt-refund-source" size="lg" variant="outline" className="h-auto w-full flex-col py-2.5" onClick={() => (doc_noShow(appt.id, 'doctor', { refundTo: 'source' }), onClose())}>
                        {st.L('টাকা ফেরত নিন', 'Get money back')} — {taka(total - fromCredit)}
                        <span className="block text-xs font-normal text-muted">{st.L('শুধু আগের মাধ্যমে', 'Only to the same method')}: {to} · {rr.refundDays}{fromCredit ? st.L(` · ক্রেডিটের ${taka(fromCredit)} ক্রেডিটেই ফিরবে`, ` · the ${taka(fromCredit)} credit returns as credit`) : ''}</span>
                    </Button>
                    <p className="text-xs text-muted">{st.L('ক্রেডিট শুধু ফেরত টাকা থেকে আসে — টাকা জমা (টপ-আপ) করা যায় না। অন্য নম্বরে ফেরত দেওয়া যায় না।', 'Credit only comes from refunds — you cannot top up. Refunds cannot go to another number.')}</p>
                </div>
            </PtModal>
        );
    }
    return (
        <PtModal open onClose={onClose} title={appt.mode === 'audio' ? st.L('অডিও কল', 'Audio call') : st.L('ভিডিও কল', 'Video call')} subtitle={doc?.name} mobile="full">
            <div className="space-y-3">
                <div className="relative grid aspect-[3/4] place-items-center overflow-hidden rounded-2xl bg-slate-900 text-white">
                    <div className="text-center">
                        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-white/10 text-3xl">{doc?.name.replace('Dr. ', '')[0]}</div>
                        <div className="mt-3 font-medium">{doc?.name}</div>
                        <div className="text-sm opacity-70">{isToday(appt.at) ? `${st.L('আজ', 'Today')} ${fmtTime(appt.at)}` : fmtDate(appt.at)} — {st.L('ডাক্তার শীঘ্রই যুক্ত হবেন…', 'The doctor will join soon…')}</div>
                    </div>
                    <div className="absolute bottom-3 right-3 grid h-28 w-20 place-items-center rounded-xl bg-slate-700 text-xs opacity-90">{st.L('আপনি', 'You')}</div>
                </div>
                <div className="flex justify-center gap-4">
                    <button onClick={() => setMic(!mic)} aria-label={mic ? st.L('মাইক বন্ধ করুন', 'Turn mic off') : st.L('মাইক চালু করুন', 'Turn mic on')} aria-pressed={!mic} className="grid h-14 w-14 place-items-center rounded-full bg-slate-100">{mic ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6 text-rose-600" />}</button>
                    <button onClick={() => notify(st.L('ক্যামেরা বন্ধ/চালু (ডেমো)', 'Camera off/on (demo)'))} aria-label={st.L('ক্যামেরা বন্ধ/চালু', 'Camera off/on')} className="grid h-14 w-14 place-items-center rounded-full bg-slate-100"><CameraOff className="h-6 w-6" /></button>
                    <button
                        onClick={() => {
                            setAppointmentStatus(appt.id, 'done');
                            notify(st.L('কল শেষ — ডাক্তার প্রেসক্রিপশন দিলে অ্যাপে চলে আসবে', 'Call ended — the prescription will come to the app when the doctor sends it'));
                            onClose();
                        }}
                        aria-label={st.L('কল শেষ করুন', 'End call')}
                        className="grid h-14 w-14 place-items-center rounded-full bg-rose-600 text-white"
                    >
                        <PhoneOff className="h-6 w-6" />
                    </button>
                </div>
                <p className="text-center text-xs text-muted">{st.L('ভিডিও চলে আলাদা নিরাপদ সার্ভিসে (ডেমো) — মেসেজ, ছবি, রিপোর্ট থাকে আপনার রেকর্ডে।', 'Video runs on a separate safe service (demo) — messages, photos and reports stay in your records.')}</p>
                {/* Same booking thread the doctor sees — text, photos, "তথ্য চাই" answers */}
                <ConsultChat apptId={appt.id} role="patient" height="max-h-64" />
                <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
                    <Button variant="ghost" className="h-auto min-h-11 text-xs" onClick={() => setMiss(true)}>
                        {st.L('ডেমো: ডাক্তার যোগ দেননি', 'Demo: doctor did not join')}
                    </Button>
                    <Button variant="ghost" className="h-auto min-h-11 text-xs" onClick={() => (doc_noShow(appt.id, 'auto'), onClose())}>
                        {st.L(`ডেমো: ${bnDigits(rr.autoCancelMin)} মিনিটে কেউ আসেনি → অটো-বাতিল`, `Demo: nobody came in ${bnDigits(rr.autoCancelMin)} minutes → auto-cancel`)}
                    </Button>
                </div>
            </div>
        </PtModal>
    );
}

function Appointments() {
    const st = useStore();
    const { appointments, doctors, notify } = st;
    const { ids, memberName } = usePatient();
    // ?join=<apptId> (Home "এখন যোগ দিন", the reminder SMS link) opens the call room straight away.
    const [sp] = useSearchParams();
    const [room, setRoom] = useState(() => appointments.find((a) => a.id === sp.get('join') && ['video', 'audio', 'review'].includes(a.mode)) || null);
    const [change, setChange] = useState(null);
    const navigate = useNavigate();
    const mine = appointments.filter((a) => ids.includes(a.patientId)).sort((a, b) => b.at.localeCompare(a.at));
    const upcoming = mine.filter((a) => !['done', 'cancelled'].includes(a.status)).reverse();
    const past = mine.filter((a) => ['done', 'cancelled'].includes(a.status));
    // Booked (and paid) at a pharmacy counter → the pharmacy changes/cancels it, so its money book stays right.
    const byShop = (a) => !!a.bookedBy && a.bookedBy !== ME;

    // People before me = same doctor, same chamber, same day, lower serial, still waiting.
    const ahead = (a) =>
        appointments.filter(
            (x) => x.doctorId === a.doctorId && new Date(x.at).toDateString() === new Date(a.at).toDateString() && (x.chamberId && a.chamberId ? x.chamberId === a.chamberId : x.mode === a.mode) && x.serial < a.serial && ['waiting', 'confirmed', 'in'].includes(x.status),
        ).length;

    const row = (a) => {
        const doc = doctors.find((d) => d.id === a.doctorId);
        const chamber = doc?.chambers.find((c) => c.id === a.chamberId);
        // a "আসেননি" serial stays live only on its own day (late arrival can still be seen); after that it is history
        const live = !['done', 'cancelled'].includes(a.status) && !(a.status === 'missed' && new Date(a.at).toDateString() !== new Date().toDateString() && new Date(a.at) < new Date());
        return (
            <Card key={a.id} className="p-3">
                <div className="flex items-start gap-3">
                    {a.mode === 'chamber' && live ? (
                        <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-sky-50 text-sky-800">
                            <div className="text-center leading-tight"><div className="text-[10px]">{st.L('সিরিয়াল', 'Serial')}</div><div className="text-xl font-bold">{bnDigits(a.serial)}</div></div>
                        </div>
                    ) : (
                        <div className={cx('grid h-14 w-14 shrink-0 place-items-center rounded-2xl', a.mode !== 'chamber' ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700')}>
                            {a.mode === 'audio' ? <Headphones className="h-6 w-6" /> : a.mode === 'review' ? <FileText className="h-6 w-6" /> : a.mode === 'video' ? <Video className="h-6 w-6" /> : <MapPin className="h-6 w-6" />}
                        </div>
                    )}
                    <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold">{doc?.name}</div>
                        <div className="text-[13px] text-muted">{isToday(a.at) ? st.L('আজ', 'Today') : fmtDate(a.at)} {fmtTime(a.at)} · {memberName(a.patientId)}</div>
                        <div className="truncate text-xs text-muted">{chamber?.name} {a.mode === 'chamber' && `· ${chamber?.address}`}</div>
                        {a.mode === 'chamber' && live && <div className="mt-0.5 text-xs text-sky-700">{st.L(`আপনার আগে ${bnDigits(ahead(a))} জন`, `${bnDigits(ahead(a))} people before you`)}</div>}
                        {a.mode === 'chamber' && a.advance > 0 && !a.paid && a.status !== 'cancelled' &&
                            (a.advanceKept ? (
                                <div className="mt-0.5 text-xs text-amber-700">{st.L(`আসতে পারেননি — অগ্রিম ${taka(a.advance)} ডাক্তার পেয়েছেন। আবার দেখাতে নতুন সিরিয়াল নিন।`, `You couldn't come — the doctor kept the ${taka(a.advance)} advance. Book a new serial to see them again.`)}</div>
                            ) : a.status === 'missed' ? (
                                <div className="mt-0.5 text-xs text-amber-700">{st.L(`ডাকার সময় পাওয়া যায়নি — আজ এলে কাউন্টারে বলুন, অগ্রিম ${taka(a.advance)} ফিতেই ধরা হবে।`, `You weren't there when called — if you come today, tell the counter; the ${taka(a.advance)} advance counts toward the fee.`)}</div>
                            ) : (
                                <div className="mt-0.5 text-xs text-emerald-700">{st.L(`অগ্রিম ${taka(a.advance)} দেওয়া · বাকি ${taka((a.fee || 0) - a.advance)} চেম্বারে দেবেন`, `${taka(a.advance)} advance paid · pay the rest ${taka((a.fee || 0) - a.advance)} at the chamber`)}</div>
                            ))}
                        {a.mode !== 'chamber' && <div className="text-xs text-muted">{MODE_BN[a.mode]}{a.caseId ? st.L(` · AI কেস ${a.caseId}`, ` · AI case ${a.caseId}`) : ''}{a.creditUsed ? st.L(` · ক্রেডিট ${taka(a.creditUsed)}`, ` · credit ${taka(a.creditUsed)}`) : ''}</div>}
                        {a.cancelReason && <div className="mt-0.5 text-xs text-rose-700">{a.cancelReason}</div>}
                    </div>
                    <Badge tone={a.status === 'cancelled' ? 'red' : a.status === 'done' ? 'slate' : a.status === 'missed' ? 'amber' : 'green'}>{a.status === 'cancelled' ? st.L('বাতিল', 'Cancelled') : a.status === 'done' ? st.L('শেষ', 'Done') : a.status === 'missed' ? st.L('আসেননি', 'Missed') : a.paid && !Number(a.fee) ? st.L('ফ্রি ফলো-আপ', 'Free follow-up') : a.paid ? st.L('টাকা দিয়েছেন', 'Paid') : st.L('নিশ্চিত', 'Confirmed')}</Badge>
                </div>
                {live && a.leaveHit && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
                        {st.L('ডাক্তার এই দিন ছুটিতে', 'The doctor is on leave this day')}{a.leaveHit.reason ? ` (${a.leaveHit.reason})` : ''} — {byShop(a) ? st.L('ফার্মেসিতে বলুন, নতুন সময় দেবে বা পুরো টাকা ফেরত দেবে', 'Tell the pharmacy — they will give a new time or a full refund') : st.L('“বদল / বাতিল” চাপুন: নতুন সময় বা পুরো টাকা ফেরত, দুটোই ফ্রি', 'Tap “Change / cancel”: a new time or a full refund, both free')}
                    </p>
                )}
                {live && byShop(a) && (
                    <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">{st.L('ফার্মেসি থেকে বুক করা — সময় বদল বা বাতিল করতে ফার্মেসিতে বলুন (টাকা সেখানেই দিয়েছেন)।', 'Booked at a pharmacy — to change or cancel, tell the pharmacy (you paid there).')}</p>
                )}
                {live && (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                        {/* Own bookings: সময় বদল / বাতিল under the doctor's rule (same screen as the pharmacy, patient wording). */}
                        <Button variant="outline" disabled={byShop(a) || !changeRules(st, a).canCancel} onClick={() => setChange(a.id)}>
                            <CalendarClock className="h-4 w-4" /> {st.L('বদল / বাতিল', 'Change / cancel')}
                        </Button>
                        {['video', 'audio'].includes(a.mode) ? (
                            <Button onClick={() => setRoom(a)}>{a.mode === 'audio' ? <Headphones className="h-4 w-4" /> : <Video className="h-4 w-4" />} {st.L('কলে যোগ দিন', 'Join call')}</Button>
                        ) : a.mode === 'review' ? (
                            <Button variant="soft" onClick={() => setRoom(a)}><FileText className="h-4 w-4" /> {st.L('লিখিত উত্তর', 'Written answer')}</Button>
                        ) : (
                            <Button variant="soft" onClick={() => notify(st.L(`চেম্বারে গিয়ে সিরিয়াল ${bnDigits(a.serial)} বলুন — ডাক্তারের কাছে সময়মতো ডাকা হবে`, `At the chamber, say serial ${bnDigits(a.serial)} — you'll be called to the doctor on time`))}>{st.L('চেম্বার তথ্য', 'Chamber info')}</Button>
                        )}
                    </div>
                )}
            </Card>
        );
    };

    return (
        <div className="space-y-2">
            {upcoming.length === 0 && <EmptyState icon={CalendarDays} title={st.L('সামনে কোনো সিরিয়াল নেই', 'No upcoming serials')} text={st.L('ভিডিওতে বা চেম্বারে ডাক্তার দেখাতে সিরিয়াল নিন।', 'Book a serial to see a doctor by video or at a chamber.')} actionLabel={st.L('ডাক্তার খুঁজুন', 'Find a doctor')} onAction={() => navigate('/patient/doctors?tab=find')} />}
            {upcoming.map(row)}
            {past.length > 0 && <SectionTitle>{st.L('আগের', 'Past')}</SectionTitle>}
            {past.map(row)}
            {room && <VideoRoom appt={room} doc={doctors.find((d) => d.id === room.doctorId)} onClose={() => setRoom(null)} />}
            {change && <ChangeBooking apptId={change} by="patient" Frame={PtModal} onClose={() => setChange(null)} />}
        </div>
    );
}

/**
 * Refund credit (instant, any doctor, 6-month expiry, withdrawable to its original method) + refunds on their way back
 * to the original method ("প্রক্রিয়াধীন — ৩–৭ কর্মদিবস" → "ফেরত দেওয়া হয়েছে"). No wallet, no top-up.
 */
function CreditRefunds() {
    const st = useStore();
    const { pat_credits = [], pat_refunds = [], pat_withdrawCredit, pat_completeRefund } = st;
    const days = refundRules(st).refundDays;
    const { me } = usePatient();
    const live = pat_credits.filter(creditLive);
    const total = live.reduce((a, c) => a + c.amount, 0);
    const refunds = pat_refunds.slice(0, 4);
    if (!live.length && !refunds.length) return null;
    return (
        <Card data-tour="pt-credit-refunds" className="mb-2 space-y-2 p-3 text-sm">
            {live.length > 0 && (
                <>
                    <div className="text-emerald-900">
                        {st.L('আপনার', 'You have')} <b>{taka(total)}</b> {st.L('ক্রেডিট আছে — আগের বুকিংয়ের ফেরত টাকা। যেকোনো ডাক্তারের পরের বুকিংয়ে নিজে থেকে কাটা যাবে। (টাকা জমা বা ওয়ালেট নেই)', "credit — refund from an earlier booking. It's used by itself on your next booking with any doctor. (No top-up or wallet)")}
                    </div>
                    {live.map((c) => (
                        <div key={c.id} className="flex items-center gap-2 rounded-xl bg-emerald-50 p-2.5">
                            <div className="min-w-0 flex-1">
                                <div className="font-medium tabular-nums text-emerald-900">{taka(c.amount)}</div>
                                <div className="text-xs text-emerald-800">{c.note}{c.expiresAt ? st.L(` · মেয়াদ ${fmtDate(c.expiresAt)} পর্যন্ত`, ` · valid till ${fmtDate(c.expiresAt)}`) : ''}{c.remindedAt ? st.L(' · মেয়াদ শেষের আগে SMS-এ মনে করানো হয়েছে', ' · reminded by SMS before expiry') : ''}</div>
                            </div>
                            <Button
                                variant="outline"
                                className="shrink-0 bg-white"
                                onClick={async () => {
                                    const to = maskAccount(c.origin?.method || 'bKash', c.origin?.account || me?.phone);
                                    const ok = await confirmAsk({ title: st.L(`${taka(c.amount)} ফেরত নেবেন?`, `Take ${taka(c.amount)} back?`), body: st.L(`শুধু আগের মাধ্যমে যাবে: ${to} · ${days}। ক্রেডিটটি আর ব্যবহার করা যাবে না।`, `Goes only to the same method: ${to} · ${days}. The credit can't be used after that.`), confirmText: st.L('হ্যাঁ, ফেরত নিন', 'Yes, take it back'), cancelText: st.L('না, ক্রেডিট রাখুন', 'No, keep credit') });
                                    if (ok) pat_withdrawCredit(c.id, { method: 'bKash', account: me?.phone });
                                }}
                            >
                                {st.L('টাকা ফেরত নিন', 'Get money back')}
                            </Button>
                        </div>
                    ))}
                </>
            )}
            {refunds.length > 0 && (
                <div className="space-y-1.5">
                    <div className="text-xs font-medium text-muted">{st.L('ফেরত (আগের মাধ্যমে)', 'Refunds (to the same method)')}</div>
                    {refunds.map((r) => (
                        <div key={r.id} className="flex items-center gap-2 rounded-xl border border-line p-2.5">
                            <div className="min-w-0 flex-1">
                                <div className="truncate">{taka(r.amount)} → {maskAccount(r.method, r.account)}</div>
                                <div className="truncate text-xs text-muted">{r.for} · {fmtDate(r.at)}</div>
                            </div>
                            {r.status === 'done' ? (
                                <Badge tone="green">{st.L('ফেরত দেওয়া হয়েছে', 'Refunded')}</Badge>
                            ) : r.status === 'converted' ? (
                                <Badge tone="green">{st.L('ক্রেডিটে নিয়েছেন', 'Taken as credit')}</Badge>
                            ) : (
                                <div className="flex shrink-0 flex-col items-end gap-1">
                                    <Badge tone="amber">{st.L('ফেরত আসছে', 'Refund coming')} — {days}</Badge>
                                    {String(r.ref || '').startsWith('AP') && (
                                        <Button variant="soft" className="h-9 px-3 text-xs" onClick={() => st.pat_refundToCredit(r.id)}>
                                            {st.L('অপেক্ষা না করে এখনই ক্রেডিট নিন', "Don't wait — take credit now")}
                                        </Button>
                                    )}
                                    <button type="button" className="min-h-11 px-1 text-xs text-brand-700 underline" onClick={() => pat_completeRefund(r.id)}>
                                        {st.L('ডেমো: টাকা ফেরত হয়েছে', 'Demo: money refunded')}
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </Card>
    );
}

/**
 * আমার ডাক্তার — the doctors this family already saw (done visit or an Rx from them), newest first. Patients mostly go
 * back to the same doctor: one tap books again or sends a report, no searching. Off-app / village providers can't be
 * booked here, so they show only "রিপোর্ট পাঠান" (that path already works by SMS). Real build: GET /me/doctors.
 */
function MyDoctors({ onBook }) {
    const { doctors, appointments, L } = useStore();
    const { ids, rxList, memberName } = usePatient();
    const [all, setAll] = useState(false);
    const last = new Map();
    const seen = (doctorId, at, patientId) => {
        if (!doctorId || !at) return;
        const cur = last.get(doctorId);
        if (!cur || at > cur.at) last.set(doctorId, { at, patientId });
    };
    (appointments || []).filter((a) => ids.includes(a.patientId) && a.status === 'done').forEach((a) => seen(a.doctorId, a.at, a.patientId));
    rxList.forEach((r) => seen(r.doctorId, r.issuedAt, r.patientId));
    const rows = [...last.entries()]
        .map(([id, v]) => ({ doc: doctors.find((d) => d.id === id), ...v }))
        .filter((r) => r.doc)
        .sort((a, b) => b.at.localeCompare(a.at));
    if (!rows.length) return null;
    const shown = all ? rows : rows.slice(0, 3);
    return (
        <div className="mb-4">
            <SectionTitle>{L('আমার ডাক্তার', 'My doctors')}</SectionTitle>
            <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0">
                {shown.map(({ doc, at, patientId }) => {
                    const canBook = doc.type !== 'provider' && !doc.offApp;
                    return (
                        <Card key={doc.id} className="p-3">
                            <div className="truncate font-medium">{doc.name}</div>
                            <div className="truncate text-[13px] text-muted">
                                {specBn(doc.specialty)} · {L('শেষ দেখানো', 'Last seen')} {fmtDate(at)}{ids.length > 1 ? ` · ${memberName(patientId)}` : ''}
                            </div>
                            <div className="mt-2 flex gap-2">
                                {canBook && (
                                    <Button className="flex-1" onClick={() => onBook(doc)}>
                                        <CalendarClock className="h-4 w-4" /> {L('আবার দেখান', 'See again')}
                                    </Button>
                                )}
                                <Link to="/patient/records?tab=reports" className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-white px-3 text-[15px] font-medium">
                                    <FileText className="h-4 w-4" /> {L('রিপোর্ট পাঠান', 'Send report')}
                                </Link>
                            </div>
                        </Card>
                    );
                })}
            </div>
            {rows.length > 3 && (
                <button type="button" onClick={() => setAll(!all)} className="mt-1 min-h-10 text-sm font-medium text-brand-700">
                    {all ? L('কম দেখান', 'Show less') : L(`সব দেখুন (${bnDigits(rows.length)})`, `See all (${bnDigits(rows.length)})`)}
                </button>
            )}
        </div>
    );
}

export default function Doctors() {
    const { doctors, L } = useStore();
    const [params, setParams] = useSearchParams();
    // ?doctor=<id> (e.g. from a Community doctor answer) opens that doctor's profile on the Find tab.
    const deepDoc = params.get('doctor');
    // opens on the doctor list (walk-through: someone who taps "ডাক্তার" wants a doctor); AI is the one drawer.
    // old ?tab=ai links → the drawer opens, the list stays behind it
    const askedAi = params.get('tab') === 'ai';
    const tab = askedAi || !params.get('tab') ? 'find' : params.get('tab');
    useEffect(() => {
        if (askedAi) openAi({ topic: 'health' });
    }, [askedAi]);
    const [profile, setProfile] = useState(() => (deepDoc ? doctors.find((d) => d.id === deepDoc && d.type !== 'provider') || null : null));
    const [book, setBook] = useState(null);
    // ?specialty=<key> (from the AI result "সব দেখুন") opens Find already filtered to that department.
    const [f, setF] = useState({ specialty: params.get('specialty') || 'all', fee: 'all', now: false, lang: 'all' });

    const market = doctors.filter((d) => d.type !== 'provider' && !d.offApp); // পল্লী চিকিৎসক আর অ্যাপে না-থাকা (দোকানের রাখা) ডাক্তার marketplace-এ নেই
    const specialties = [...new Set(market.flatMap(specsOf))]; // every department a doctor listed (up to 3)
    const filtered = market.filter((d) => {
        const fee = minFee(d);
        if (f.specialty !== 'all' && !inSpecialty(d, f.specialty)) return false;
        if (f.fee === 'low' && fee > 500) return false;
        if (f.fee === 'mid' && (fee <= 500 || fee > 800)) return false;
        if (f.fee === 'high' && fee <= 800) return false;
        if (f.now && !(takesOnline(d) && d.availableNow)) return false;
        if (f.how === 'online' && !takesOnline(d)) return false;
        if (f.how === 'chamber' && !physical(d).length) return false;
        if (f.lang !== 'all' && !d.languages.includes(f.lang)) return false;
        return true;
    });

    const booked = () => {
        setBook(null);
        setProfile(null);
        setParams({ tab: 'appts' });
    };

    return (
        <div>
            <SubNav
                items={[
                    { to: '/patient/doctors?tab=now', label: L('এখনই ডাক্তার', 'Doctor now'), active: tab === 'now' },
                    { to: '/patient/doctors?tab=find', label: L('ডাক্তার খুঁজুন', 'Find a doctor'), active: tab === 'find' },
                    { to: '/patient/doctors?tab=appts', label: L('আমার সিরিয়াল', 'My serials'), active: tab === 'appts' },
                ]}
            />

            {(tab === 'find' || tab === 'now') && (
                <button type="button" onClick={() => openAi({ topic: 'health' })} className="mb-3 flex min-h-12 w-full items-center gap-2 rounded-2xl bg-violet-50 px-3 text-left text-sm font-medium text-violet-900 ring-1 ring-violet-200">
                    <Sparkles className="h-5 w-5 shrink-0" /> {L('কোন ডাক্তার দেখাবেন বুঝতে পারছেন না? সমস্যা লিখে AI-কে বলুন — ঠিক বিভাগ বলে দেবে', "Not sure which doctor to see? Tell AI your problem — it will name the right department")}
                </button>
            )}

            {tab === 'now' && (
                <div className="space-y-2">
                    <Card className="flex items-center gap-3 bg-emerald-50 p-3 text-sm text-emerald-900">
                        <Stethoscope className="h-5 w-5 shrink-0" /> {L('এখন অনলাইনে থাকা ডাক্তার — টাকা দেওয়ার পর ভিডিও কল।', 'Doctors online now — video call after payment.')}
                    </Card>
                    <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0">
                        {market.filter((d) => takesOnline(d) && d.availableNow).map((d) => (
                            <DoctorCard key={d.id} doc={d} onOpen={() => setProfile(d)} onNow={() => setBook({ doc: d, now: true })} />
                        ))}
                    </div>
                    {!market.some((d) => takesOnline(d) && d.availableNow) &&<EmptyState icon={Stethoscope} tone="slate" title={L('এই মুহূর্তে কেউ অনলাইনে নেই', 'Nobody is online right now')} text={L('পরের সময়ে সিরিয়াল নিন।', 'Book a serial for a later time.')} actionLabel={L('ডাক্তার খুঁজুন', 'Find a doctor')} to="/patient/doctors?tab=find" />}
                </div>
            )}

            {tab === 'find' && <MyDoctors onBook={(d) => setBook({ doc: d })} />}
            {tab === 'find' && <PharmacyChambers />}
            {tab === 'find' && (
                <div data-tour="pt-doctor-list" className="mt-4 space-y-2">
                    <div className="flex gap-2">
                        <Select value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} className="flex-1" aria-label={L('কোন বিষয়ের ডাক্তার', 'Doctor type')}>
                            <option value="all">{L('সব বিষয়ের ডাক্তার', 'All kinds of doctors')}</option>
                            {specialties.map((s) => <option key={s} value={s}>{specBn(s)}</option>)}
                        </Select>
                        <FilterPopover
                            groups={[
                                { key: 'fee', label: L('ফি', 'Fee'), type: 'radio', options: [{ value: 'low', label: L('≤৫০০', '≤500') }, { value: 'mid', label: L('৫০১–৮০০', '501–800') }, { value: 'high', label: L('৮০০+', '800+') }] },
                                { key: 'how', label: L('কোথায় দেখাবেন', 'Where to see'), type: 'radio', options: [{ value: 'online', label: L('অনলাইনে (ভিডিও)', 'Online (video)') }, { value: 'chamber', label: L('চেম্বারে গিয়ে', 'At the chamber') }] },
                                { key: 'now', label: L('সময়', 'Time'), type: 'chips', options: [{ value: 'now', label: L('● এখন অনলাইনে', '● Online now') }] },
                                { key: 'lang', label: L('ভাষা', 'Language'), type: 'radio', options: [{ value: 'বাংলা', label: 'বাংলা' }, { value: 'English', label: 'English' }] },
                            ]}
                            value={{ fee: f.fee !== 'all' ? f.fee : undefined, how: f.how, now: f.now ? ['now'] : [], lang: f.lang !== 'all' ? f.lang : undefined }}
                            onChange={(v) => setF({ ...f, fee: v.fee || 'all', how: v.how, now: (v.now || []).includes('now'), lang: v.lang || 'all' })}
                        />
                    </div>
                    <div className="text-xs text-muted">{L(`${bnDigits(filtered.length)} জন ডাক্তার`, `${bnDigits(filtered.length)} doctors`)}</div>
                    <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0">
                        {filtered.map((d) => <DoctorCard key={d.id} doc={d} onOpen={() => setProfile(d)} />)}
                    </div>
                    {filtered.length === 0 && <EmptyState icon={Stethoscope} tone="slate" title={L('এই ফিল্টারে কেউ নেই', 'Nobody matches this filter')} text={L('একটা ফিল্টার বন্ধ করে দেখুন।', 'Try turning one filter off.')} actionLabel={L('ফিল্টার মুছুন', 'Clear filters')} onAction={() => setF({ specialty: 'all', fee: 'all', now: false, lang: 'all' })} />}
                </div>
            )}

            {tab === 'appts' && <CreditRefunds />}
            {tab === 'appts' && <Appointments />}

            {profile && !book && <DoctorProfile doc={profile} onClose={() => setProfile(null)} onBook={() => setBook({ doc: profile })} />}
            {book && <BookSheet doc={book.doc} now={book.now} onClose={() => setBook(null)} onBooked={booked} />}
        </div>
    );
}
