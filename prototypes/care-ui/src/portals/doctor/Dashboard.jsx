import { Link } from 'react-router-dom';
import { BellRing, Wallet, ListOrdered, FileText, Network, UserPlus, Video, ChevronRight, ShieldAlert, Globe, Users, ThumbsUp, MessageCircleQuestion } from 'lucide-react';
import { Badge, Card, SectionTitle, confirmAsk } from '../../ui/kit';
import GlanceCards from '../../ui/GlanceCards';
import { dentalTotal, pendingWork } from './DentalChart';
import { cx, digits, fmtTime, isToday, taka } from '../../lib/format';
import { D, TYPE_LABEL, useDoc } from './lib';
import { Toggle } from './common';
import { DoctorPlanCard } from './Earnings';
import { useStore } from '../../mock/store';
import { orgAccess } from '../../mock/slices/orgStaff';
import { appPaid, chamberDayOf, chamberMoney, isWaiting, queueOf } from '../../mock/slices/chamberDay';
import { chamberPlan, dayPlan, isOnline, whenText } from '../../lib/booking';
import { SmsCallList, SmsLowBanner } from '../../ui/SmsWallet';

/**
 * Home for the doctor's staff (রিসেপশন / নার্স): today's serial in numbers and only the jobs their role does.
 * No clinical notes, no prescription — the doctor's own home stays as it is.
 */
// The assistant's day is phone calls "সিরিয়াল দেবেন?" → ONE big button opens the same serial sheet as the queue
// (?add=1); today's count under it; everything else is a small link.
function StaffHome({ acc, me, today, waiting }) {
    const { L } = useStore();
    const links = [
        acc.can('queue') && { to: `${D}/queue`, t: L('আজকের সিরিয়াল', 'Today’s serial') },
        acc.can('followups') && { to: `${D}/followups`, t: L('ফলো-আপ', 'Follow-ups') },
        acc.can('schedule') && { to: `${D}/schedule`, t: L('সময় ও ছুটি', 'Hours & leave') },
        acc.can('fees') && { to: `${D}/earnings`, t: L('ফি ও আয়', 'Fees & income') },
    ].filter(Boolean);
    return (
        <div className="space-y-4">
            <div>
                <p className="text-sm text-muted">{L('আসসালামু আলাইকুম', 'Assalamu alaikum')}, {acc.member.name}</p>
                <h1 className="text-xl font-semibold">{L(acc.roleBn, acc.roleEn || acc.roleBn)} · {me.name}</h1>
            </div>
            {acc.can('queue') && (
                <div>
                    <Link to={`${D}/queue?add=1`} className="flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 px-4 text-lg font-semibold text-white shadow-sm hover:bg-brand-800">
                        <UserPlus className="h-6 w-6" /> {L('সিরিয়াল দিন', 'Add serial')}
                    </Link>
                    <p className="mt-2 text-center text-sm text-muted">
                        {L(`আজ ${digits(today.length, 'bn')} জন সিরিয়াল · ${digits(waiting.length, 'bn')} জন অপেক্ষায়`, `Today ${digits(today.length)} booked · ${digits(waiting.length)} waiting`)}
                    </p>
                </div>
            )}
            <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
                {links.map((l) => (
                    <Link key={l.to} to={l.to} className="inline-flex min-h-10 items-center gap-1 font-medium text-brand-700 underline-offset-2 hover:underline">
                        {l.t} <ChevronRight className="h-4 w-4" />
                    </Link>
                ))}
            </div>
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-muted">{L('প্রেসক্রিপশন লেখা আর রোগীর পুরো ইতিহাস শুধু ডাক্তার দেখেন।', 'Only the doctor writes prescriptions and sees the full patient history.')} {acc.can('vitals') ? L('রোগীর প্রেশার/সুগার মেপে সিরিয়ালে লিখে দিন — ডাক্তার রোগী দেখার সময় পাবেন।', 'Measure the patient’s BP/sugar and note it on the serial — the doctor gets it during the visit.') : ''}</p>
        </div>
    );
}

/**
 * Home = "আজ এক নজরে" count cards (DoctorGlance) + আজকের চেম্বার (TodayChambers): each chamber today (how many booked /
 * seen, status, one tap "দেরি হবে" / "আজ বসব না" — the same action the pharmacy desk uses, so the shop and the patients
 * know at once) and what each chamber settled today (৳ in hand) — so nothing is kept on paper.
 */
/**
 * Own chamber (no shop desk): the money is in the doctor's / assistant's hand — today's cash, bKash, paid in the app,
 * and who was SEEN but has not paid (the leak a busy evening hides) → one tap to the queue where ক্যাশ / bKash are.
 */
function OwnMoney({ q }) {
    const { L } = useStore();
    const fee = (a) => (a.feeRule === 'free_followup' ? 0 : a.fee || 0);
    const sum = (l) => l.reduce((x, a) => x + fee(a), 0);
    const hand = q.filter((a) => a.paid && !appPaid(a));
    const adv = (l) => l.reduce((x, a) => x + (Number(a.advance) || 0), 0); // chamber advance paid in the app (platform money)
    const cash = sum(hand.filter((a) => a.paidMethod !== 'bkash')) - adv(hand.filter((a) => a.paidMethod !== 'bkash'));
    const bkash = sum(hand.filter((a) => a.paidMethod === 'bkash')) - adv(hand.filter((a) => a.paidMethod === 'bkash'));
    const app = sum(q.filter((a) => appPaid(a))) + adv(q.filter((a) => !appPaid(a)));
    const owe = q.filter((a) => a.status === 'done' && !a.paid && fee(a) > 0);
    if (!cash && !bkash && !app && !owe.length) return null;
    return (
        <div className="mt-2 text-xs">
            <span className="text-muted">
                {L('আজ হাতে: ক্যাশ', 'In hand today: cash')} {taka(cash)} · bKash {taka(bkash)}
                {app > 0 && L(` · অ্যাপে আগে দেওয়া ${taka(app)} (প্ল্যাটফর্ম দেবে)`, ` · paid ahead in app ${taka(app)} (platform pays)`)}
            </span>
            {owe.length > 0 && (
                <Link to={`${D}/queue`} className="mt-1 block font-medium text-amber-800 underline">
                    {L(`দেখা হয়েছে কিন্তু ফি নেওয়া হয়নি: ${digits(owe.length, 'bn')} জন (${taka(sum(owe))}) — ক্যাশ / bKash চাপুন →`, `Seen but fee not taken: ${digits(owe.length)} (${taka(sum(owe))}) — tap cash / bKash →`)}
                </Link>
            )}
        </div>
    );
}

/** আজকের চেম্বার — only the chambers sitting today, each with its live actions (পৌঁছেছি / দেরি / আজ বসব না) and money. */
function TodayChambers({ me }) {
    const st = useStore();
    const { L } = st;
    const sitting = (me.chambers || [])
        .filter((ch) => !isOnline(ch))
        .map((ch) => ({ ch, plan: dayPlan(me, ch, new Date().toISOString(), st.appointments, { now: new Date(new Date().setHours(0, 0, 0, 0)) }) }))
        .filter(({ ch, plan }) => plan.sits || queueOf(st, me.id, ch.id).length);
    const rows = [];
    for (const { ch } of sitting) {
        const q = queueOf(st, me.id, ch.id);
        const day = chamberDayOf(st, ch.id);
        const m = chamberMoney(st, me, ch);
        const ranges = chamberPlan(me, ch).weekly[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()]] || [];
        const seen = q.filter((a) => a.status === 'done').length;
        // doctors forget "পৌঁছেছি": once someone was seen here today the doctor WAS here — show it by itself;
        // nobody left and the sitting time is over → "শেষ" (walkthrough 2026-11-26: a finished chamber said "যাবেন")
        const hm = new Date().toTimeString().slice(0, 5);
        const over = ranges.length > 0 && ranges.every((r) => r.split('-')[1] < hm);
        const shown = day.status === 'expected' && seen > 0 ? (!q.some(isWaiting) && over ? 'done' : 'arrived') : day.status === 'arrived' && !q.some(isWaiting) && over ? 'done' : day.status;
        rows.push(
            <div key={ch.id} className={cx('lift rounded-xl border p-3', shown === 'arrived' ? 'border-brand-200 bg-brand-50/40' : 'border-line')}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                        <div className="font-medium">
                            {ch.name} {ranges[0] && <span className="text-xs font-normal text-muted">· {L(`${fmtTime(ranges[0].split('-')[0], 'bn')} থেকে`, `from ${fmtTime(ranges[0].split('-')[0])}`)}</span>}
                        </div>
                        <div className="text-xs text-muted">
                            {L(`${digits(q.length, 'bn')} জন সিরিয়াল · ${digits(seen, 'bn')} জন দেখা শেষ · ${digits(q.filter(isWaiting).length, 'bn')} জন অপেক্ষায়`, `${digits(q.length)} booked · ${digits(seen)} seen · ${digits(q.filter(isWaiting).length)} waiting`)}
                        </div>
                    </div>
                    <Badge tone={{ expected: 'slate', arrived: 'green', late: 'amber', off: 'red', done: 'slate' }[shown]}>
                        {shown === 'arrived' && <span className="pulse-ring h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}
                        {{ expected: L('যাবেন', 'Expected'), arrived: L('আছেন', 'Present'), late: L(`${digits(day.lateMin, 'bn')} মিনিট দেরি`, `${digits(day.lateMin)} min late`), off: L('আজ বন্ধ', 'Off today'), done: L('আজকের শেষ', 'Done for today') }[shown]}
                    </Badge>
                </div>
                {q.length > 0 && day.status !== 'off' && (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={L(`${digits(q.length, 'bn')} জনের মধ্যে ${digits(seen, 'bn')} জন দেখা শেষ`, `${digits(seen)} of ${digits(q.length)} seen`)}>
                        <div className="h-full rounded-full bg-brand-500 transition-all duration-700" style={{ width: `${(seen / q.length) * 100}%` }} />
                    </div>
                )}
                {!ch.pharmacyId ? (
                    <OwnMoney q={q} />
                ) : m.settled ? (
                    <div className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-900">{L('হিসাব মিটেছে', 'Settled')}: {m.settled.toDoctor >= 0 ? L(`আপনি পেয়েছেন ${taka(m.settled.toDoctor)}`, `you received ${taka(m.settled.toDoctor)}`) : L(`দোকানকে দেবেন ${taka(-m.settled.toDoctor)}`, `you owe the pharmacy ${taka(-m.settled.toDoctor)}`)} ({L(`${digits(m.settled.seen, 'bn')} জন`, `${digits(m.settled.seen)} patients`)})</div>
                ) : (
                    m.collected > 0 && <div className="mt-2 text-xs text-muted">{L(`কাউন্টারে আপনার ফি জমা ${taka(m.collected)} · দিনশেষে দোকান হিসাব দেবে`, `Your fees at the counter ${taka(m.collected)} · the pharmacy settles at day end`)}</div>
                )}
                {day.status !== 'off' && (
                    <div className="mt-2 flex flex-wrap gap-2">
                        <Link to={`${D}/queue`} className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-brand-700 px-3 text-sm font-medium text-white">
                            <ListOrdered className="h-4 w-4" /> {L('সিরিয়াল', 'Serial')}
                        </Link>
                        {/* own chamber: nobody at a shop desk says "ডাক্তার এসেছেন" — one tap tells the live page + patients */}
                        {(day.status === 'expected' || day.status === 'late') && (
                            <button type="button" onClick={() => st.ch_setStatus(me.id, ch.id, 'arrived')} className="min-h-10 rounded-lg px-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
                                {L('পৌঁছেছি', 'Arrived')}
                            </button>
                        )}
                        {/* stuck in traffic: ১৫ / ৩০ / ১ ঘণ্টা; already late and still stuck → "আরও" adds to it (patients get the update) */}
                        {day.status === 'expected' &&
                            [15, 30, 60].map((n) => (
                                <button key={n} type="button" onClick={() => st.ch_setStatus(me.id, ch.id, 'late', { lateMin: n })} className="min-h-10 rounded-lg px-3 text-sm ring-1 ring-line">
                                    {L(`${n === 60 ? '১ ঘণ্টা' : `${digits(n, 'bn')} মিনিট`} দেরি হবে`, `${n === 60 ? '1 hour' : `${n} min`} late`)}
                                </button>
                            ))}
                        {day.status === 'late' &&
                            [15, 30].map((n) => (
                                <button key={n} type="button" onClick={() => st.ch_setStatus(me.id, ch.id, 'late', { lateMin: (Number(day.lateMin) || 0) + n })} className="min-h-10 rounded-lg px-3 text-sm ring-1 ring-amber-200 text-amber-900">
                                    {L(`আরও দেরি +${digits(n, 'bn')} মিনিট`, `More delay +${n} min`)}
                                </button>
                            ))}
                        {day.status !== 'arrived' && (
                            <button
                                type="button"
                                onClick={async () => (await confirmAsk({ title: L('আজ এই চেম্বারে বসবেন না?', 'Not sitting at this chamber today?'), body: L(`সিরিয়াল নেওয়া সবাইকে জানানো হবে (অ্যাপে থাকলে অ্যাপে, না থাকলে SMS) — নতুন সময় বা পুরো টাকা ফেরত, দুটোই ফ্রি।${ch.pharmacyId ? ' ফার্মেসিও জানবে।' : ''}`, `Everyone booked will be told (in the app, or by SMS if not on it) — a new time or a full refund, both free.${ch.pharmacyId ? ' The pharmacy will know too.' : ''}`), confirmText: L('হ্যাঁ, সবাইকে জানান', 'Yes, tell everyone'), tone: 'danger' })) && st.ch_setStatus(me.id, ch.id, 'off')}
                                className="min-h-10 rounded-lg px-3 text-sm text-rose-700 ring-1 ring-rose-200"
                            >
                                {L('আজ বসব না', 'Not sitting today')}
                            </button>
                        )}
                    </div>
                )}
            </div>,
        );
    }
    if (!rows.length) return null;
    return (
        <Card className="p-4">
            <SectionTitle>{L('আজকের চেম্বার', 'Today’s chambers')}</SectionTitle>
            <div className="space-y-2">{rows}</div>
        </Card>
    );
}

/**
 * আজ এক নজরে — every place work waits, as count cards (owner 2026-11-17: the lists live on their own pages; home shows
 * how many and links there). Order = the doctor's day: serial → online → replies → reports → unfinished Rx → specialist
 * → community → money. Zero = grey ✓, the card stays where it is.
 */
function DoctorGlance({ me, today, waiting, fu, drafts, incoming, isSpecialist, canPrescribe, earnedToday }) {
    const st = useStore();
    const { L } = st;
    const online = today.filter((a) => a.mode !== 'chamber' && ['confirmed', 'waiting', 'in'].includes(a.status));
    const replies = fu.filter((f) => f.kind !== 'report');
    const reports = fu.filter((f) => f.kind === 'report');
    const red = replies.filter((f) => f.priority === 'red').length;
    const answered = incoming.filter((r) => r.status === 'responded').length;
    const openQ = (st.com_posts || []).filter((p) => p.type === 'question' && p.status === 'live' && !p.replies.some((r) => r.author.startsWith('doc:'))).length;
    const done = today.filter((a) => a.status === 'done').length;
    const dental = (() => {
        if (!(me?.dtype === 'dental' || /dental/i.test(me?.specialty || ''))) return null;
        const mine = (st.prescriptions || []).filter((r) => r.doctorId === me.id && ['issued', 'dispensed'].includes(r.status) && (r.dental?.length || r.dentalDueAfter != null));
        const byPatient = {};
        mine.sort((a, b) => String(a.issuedAt || '').localeCompare(String(b.issuedAt || ''))).forEach((r) => (byPatient[r.patientId] = [...(byPatient[r.patientId] || []), r]));
        let pending = 0, owed = 0, owedN = 0;
        Object.values(byPatient).forEach((rs) => {
            const hist = rs.flatMap((r) => (r.dental || []).map((d) => ({ ...d, status: d.status || 'done' })));
            if (pendingWork(hist).length) pending++;
            const last = rs[rs.length - 1];
            const due = last.dentalDueAfter ?? Math.max(0, dentalTotal(last.dental || []) - (Number(last.dentalPaid) || 0));
            if (due > 0) (owed += due), owedN++;
        });
        return { pending, owed, owedN };
    })();
    const items = [
        { key: 'serial', to: `${D}/queue`, icon: ListOrdered, tone: 'brand', n: today.length, label: L('আজকের সিরিয়াল', 'Today’s serial'), sub: today.length ? L(`${digits(waiting.length, 'bn')} অপেক্ষায় · ${digits(done, 'bn')} শেষ`, `${digits(waiting.length)} waiting · ${digits(done)} done`) : L('আজ কেউ নেই', 'Nobody today') },
        { key: 'online', to: `${D}/queue?tab=online`, icon: Video, tone: 'sky', n: online.length, label: L('অনলাইন কল', 'Online calls'), sub: online.length ? L(`প্রথমটা ${whenText(online[0].at)}`, `First ${whenText(online[0].at)}`) : L('আজ কল নেই', 'No calls today'), urgent: online.some((a) => a.status === 'waiting') },
        { key: 'fu', to: `${D}/followups`, icon: BellRing, tone: red ? 'red' : 'amber', n: replies.length, label: L('ফলো-আপের উত্তর', 'Follow-up replies'), sub: red ? L(`${digits(red, 'bn')} জন জরুরি`, `${digits(red)} urgent`) : L('রোগী জানিয়েছেন কেমন আছেন', 'Patients said how they are'), urgent: red > 0 },
        { key: 'reports', to: `${D}/followups`, icon: FileText, tone: 'violet', n: reports.length, label: L('রোগীর পাঠানো রিপোর্ট', 'Reports from patients'), sub: reports.length ? L('টেস্টের রিপোর্ট এসেছে', 'Test reports arrived') : L('নতুন রিপোর্ট নেই', 'No new reports') },
        { key: 'drafts', to: `${D}/rx`, icon: FileText, tone: 'amber', n: drafts, label: canPrescribe ? L('অসমাপ্ত প্রেসক্রিপশন', 'Unfinished prescriptions') : L('অসমাপ্ত পরামর্শপত্র', 'Unfinished advice slips'), sub: drafts ? L('শেষ করে পাঠিয়ে দিন', 'Finish and send') : L('সব পাঠানো হয়েছে', 'All sent') },
        { key: 'spec', to: `${D}/specialists`, icon: Network, tone: 'violet', n: incoming.length, label: isSpecialist ? L('আসা কেস', 'Incoming cases') : L('বিশেষজ্ঞের কাছে পাঠানো', 'Sent to specialists'), sub: !incoming.length ? L('কোনো কেস খোলা নেই', 'No open cases') : isSpecialist ? L('উত্তর দেওয়া বাকি', 'Reply pending') : answered ? L(`${digits(answered, 'bn')}টায় উত্তর এসেছে`, `${digits(answered)} answered`) : L('উত্তরের অপেক্ষায়', 'Awaiting reply') },
        { key: 'community', to: '/community?as=doc', icon: MessageCircleQuestion, tone: 'sky', n: openQ, label: L('কমিউনিটির প্রশ্ন', 'Community questions'), sub: L('ডাক্তারের উত্তর নেই', 'No doctor reply yet') },
        // dentist: patients with unfinished treatment, and money still owed (from their own prescriptions)
        ...(dental ? [
            { key: 'pending', to: `${D}/patients`, icon: FileText, tone: 'amber', n: dental.pending, label: L('বাকি চিকিৎসার রোগী', 'Patients with pending work'), sub: dental.pending ? L('RCT / ক্যাপ / ফিলিং চলছে বা পরে', 'RCT / cap / filling ongoing or later') : L('সব শেষ', 'All done') },
            { key: 'owed', to: `${D}/patients`, icon: Wallet, tone: 'red', value: `৳${digits(dental.owed.toLocaleString('en-IN'))}`, label: L('রোগীদের কাছে বাকি', 'Due from patients'), sub: L(`${digits(dental.owedN)} জন`, `${digits(dental.owedN)} patients`) },
        ] : []),
        { key: 'money', to: `${D}/earnings`, icon: Wallet, tone: 'green', value: taka(earnedToday), label: L('আজকের আয়', 'Today’s income'), sub: L('চেম্বার + অনলাইন', 'Chamber + online') },
    ];
    return (
        <section aria-labelledby="doc-glance-h" data-tour="doc-today-work">
            <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 id="doc-glance-h" className="text-[17px] font-semibold">{L('আজ এক নজরে', 'Today at a glance')}</h2>
                <Link to={`${D}/today`} className="inline-flex min-h-9 items-center text-xs font-medium text-brand-700">{L('আজ কী হলো · কাল কী আছে →', 'What happened today · what’s tomorrow →')}</Link>
            </div>
            <GlanceCards items={items} />
        </section>
    );
}

/**
 * "রোগীরা আপনাকে যেভাবে দেখেন": the doctor's public page (/d/:id — what patients book from), the community page
 * made automatically (followers, posts), what patients recommend, and community questions still without a doctor's
 * answer. Answering builds trust; the community identity follows (?as=doc).
 */
function PublicPresence({ me, isProvider }) {
    const st = useStore();
    const { L } = st;
    const key = `doc:${me.id}`;
    const recs = (st.com_recs || []).filter((r) => r.target === key).sort((a, b) => b.at.localeCompare(a.at));
    const followers = Object.values(st.com_follows || {}).filter((f) => f?.people?.includes(key)).length;
    const posts = (st.com_posts || []).filter((p) => p.author === key && p.status === 'live').length;
    // live questions nobody with a doctor's badge has answered yet — newest first
    const open = (st.com_posts || [])
        .filter((p) => p.type === 'question' && p.status === 'live' && !p.replies.some((r) => r.author.startsWith('doc:')))
        .sort((a, b) => b.at.localeCompare(a.at));
    const nameOf = (k) => {
        const [kind, id] = k.split(':');
        return kind === 'pt' ? st.patients.find((p) => p.id === id)?.name : kind === 'u' ? (st.com_users || []).find((u) => u.id === id)?.name : null;
    };
    const showPublic = !isProvider && me.verified;
    const pageUrl = `/community/u/${encodeURIComponent(key)}?as=doc`;
    return (
        <Card className="p-4">
            <SectionTitle>{L('রোগীরা আপনাকে যেভাবে দেখেন', 'How patients see you')}</SectionTitle>
            <div className="grid gap-2 sm:grid-cols-2">
                {showPublic && (
                    <Link to={`/d/${me.id}`} className="flex items-center gap-3 rounded-2xl bg-brand-50 p-3 text-brand-900">
                        <Globe className="h-5 w-5 shrink-0" />
                        <span className="min-w-0 flex-1"><span className="block font-semibold">{L('আপনার পাবলিক পাতা', 'Your public page')}</span><span className="block text-xs">{L('চেম্বার, দিন, ফি — এখান থেকেই রোগী সিরিয়াল নেন', 'Chambers, days, fees — patients book from here')}</span></span>
                        <ChevronRight className="h-5 w-5 shrink-0" />
                    </Link>
                )}
                <Link to={pageUrl} className="flex items-center gap-3 rounded-2xl bg-violet-50 p-3 text-violet-900">
                    <Users className="h-5 w-5 shrink-0" />
                    <span className="min-w-0 flex-1"><span className="block font-semibold">{L('কমিউনিটি পেজ', 'Community page')}</span><span className="block text-xs">{L(`${digits(followers, 'bn')} জন ফলো করছেন · ${digits(posts, 'bn')}টা পোস্ট — টিপস দিন`, `${digits(followers)} followers · ${digits(posts)} posts — share tips`)}</span></span>
                    <ChevronRight className="h-5 w-5 shrink-0" />
                </Link>
            </div>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <div className="rounded-2xl border border-line p-3">
                    <div className="flex items-center gap-1.5 text-sm font-semibold"><ThumbsUp className="h-4 w-4 text-violet-600" /> {L(`${digits(recs.length, 'bn')} জন রোগী সুপারিশ করেছেন`, `${digits(recs.length)} patients recommend you`)}</div>
                    {recs.filter((r) => r.text).slice(0, 2).map((r) => (
                        <p key={r.id} className="mt-1.5 text-sm text-slate-700">"{r.text}" <span className="text-xs text-muted">— {nameOf(r.by) || L('রোগী', 'Patient')}, {r.area}</span></p>
                    ))}
                    {!recs.length && <p className="mt-1 text-xs text-muted">{L('রোগী দেখানোর পরে অ্যাপ সুপারিশ চায় — শুধু যাঁরা সত্যি দেখিয়েছেন তাঁরাই দিতে পারেন।', 'After a visit the app asks for a recommendation — only real patients can give one.')}</p>}
                </div>
                <div className="rounded-2xl border border-line p-3">
                    <div className="flex items-center gap-1.5 text-sm font-semibold"><MessageCircleQuestion className="h-4 w-4 text-sky-600" /> {L(`${digits(open.length, 'bn')}টা প্রশ্নে এখনো ডাক্তারের উত্তর নেই`, `${digits(open.length)} questions still without a doctor’s reply`)}</div>
                    {open.slice(0, 2).map((p) => (
                        <Link key={p.id} to={`/community/post/${p.id}?as=doc`} className="mt-1.5 flex items-center gap-2 text-sm text-slate-700 hover:text-ink">
                            <span className="min-w-0 flex-1 truncate">{p.title}</span><span className="shrink-0 text-xs font-semibold text-brand-700">{L('উত্তর দিন', 'Reply')}</span>
                        </Link>
                    ))}
                    {!open.length && <p className="mt-1 text-xs text-muted">{L('সব প্রশ্নের উত্তর দেওয়া হয়েছে।', 'All questions answered.')}</p>}
                </div>
            </div>
        </Card>
    );
}

export default function Dashboard() {
    const st = useStore();
    const { L } = st;
    const acc = orgAccess(st, 'doctor');
    const { me, appointments, followups, specialistRequests, doc_consults, doc_setAvailableNow, isProvider, isSpecialist, canPrescribe, prescriptions } = useDoc();
    if (!acc.isOwner) {
        const t = appointments.filter((a) => a.doctorId === me.id && isToday(a.at));
        return <StaffHome acc={acc} me={me} today={t} waiting={t.filter((a) => ['waiting', 'confirmed'].includes(a.status))} />;
    }
    const today = appointments.filter((a) => a.doctorId === me.id && isToday(a.at)).sort((a, b) => a.at.localeCompare(b.at));
    const waiting = today.filter((a) => ['waiting', 'confirmed'].includes(a.status));
    const fu = followups.filter((f) => f.doctorId === me.id && f.status === 'answered');
    const incoming = isSpecialist
        ? specialistRequests.filter((r) => ['open', 'responded'].includes(r.status) && (r.targetDoctorId ? r.targetDoctorId === me.id : r.specialty === me.specialty) && !r.responses.some((x) => x.doctorId === me.id))
        : specialistRequests.filter((r) => r.from === me.id && r.status !== 'cancelled');
    const earnedToday = doc_consults.filter((c) => c.doctorId === me.id && isToday(c.at) && ['COMPLETED', 'SETTLEMENT_PENDING', 'SETTLED', 'IN_PROGRESS', 'PAID'].includes(c.state)).reduce((a, c) => a + c.fee, 0);
    const drafts = prescriptions.filter((r) => r.doctorId === me.id && r.status === 'draft').length;

    const tiles = [
        { to: `${D}/queue`, icon: ListOrdered, label: L('আজকের সিরিয়াল', 'Today’s serial') },
        { to: `${D}/rx/new`, icon: FileText, label: canPrescribe ? L('নতুন প্রেসক্রিপশন', 'New prescription') : L('নতুন পরামর্শপত্র', 'New advice slip'), strong: true },
        { to: `${D}/specialists`, icon: Network, label: isSpecialist ? L('আসা কেস', 'Incoming cases') : L('বিশেষজ্ঞকে জিজ্ঞেস করুন', 'Ask a specialist') },
        { to: `${D}/patients`, icon: UserPlus, label: L('রোগীর লিস্ট', 'Patient list') },
    ];

    return (
        <div className="space-y-5">
            {/* The day at a glance, on a prescription-pad card: who, verified, "seeing patients now", how far the day has gone */}
            <section className="overflow-hidden rounded-[1.6rem] border border-brand-200 bg-white shadow-card">
                <div className="rx-paper relative flex flex-wrap items-end justify-between gap-3 px-4 pb-4 pt-4 sm:px-5">
                    <span aria-hidden="true" className="font-display pointer-events-none absolute right-4 top-0 select-none text-[5rem] leading-none text-brand-700/10">℞</span>
                    <div className="relative min-w-0">
                        <p className="text-sm text-slate-600">{L('আসসালামু আলাইকুম,', 'Assalamu alaikum,')}</p>
                        <h1 className="truncate text-[1.7rem] leading-tight sm:text-[2rem]">{me.name}</h1>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <Badge tone={TYPE_LABEL[me.type].tone}>{L(TYPE_LABEL[me.type].bn, TYPE_LABEL[me.type].en)}</Badge>
                            {me.bmdc && <Badge tone="green">BMDC {me.bmdc} ✓</Badge>}
                            {isProvider && <Badge>{L('ডাক্তার লিস্টে দেখায় না', 'Not shown in the doctor list')}</Badge>}
                        </div>
                    </div>
                    <div className="relative w-full rounded-2xl bg-white/90 px-4 py-1 ring-1 ring-brand-200 sm:w-72">
                        <Toggle checked={!!me.availableNow} onChange={(v) => doc_setAvailableNow(me.id, v)} label={<span className="inline-flex items-center gap-2">{me.availableNow && <span className="pulse-ring h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />}{L('এখন রোগী দেখছি', 'Seeing patients now')}</span>} hint={isProvider ? L('চেম্বারে আছি — রোগী/ফার্মেসি জানবে', 'At the chamber — patients/pharmacies will know') : L('এখনই ভিডিও কল/কেস নিতে পারি', 'Can take video calls/cases now')} />
                    </div>
                </div>
                {today.length > 0 && (
                    <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-50">
                            <div className="h-full rounded-full bg-brand-600 transition-all duration-700" style={{ width: `${(today.filter((a) => a.status === 'done').length / today.length) * 100}%` }} />
                        </div>
                        <span className="shrink-0 text-sm text-slate-700">
                            {L('আজ', 'Today')} <b className="tabular-nums">{digits(today.length)}</b> {L('জন', 'patients')} · <b className="tabular-nums">{digits(today.filter((a) => a.status === 'done').length)}</b> {L('দেখা শেষ', 'seen')} · <b className="tabular-nums">{digits(waiting.length)}</b> {L('অপেক্ষায়', 'waiting')}
                        </span>
                    </div>
                )}
            </section>

            {/* the doctor's own SMS (own chamber news, Rx, follow-ups): almost out → buy; out → call these people */}
            <SmsLowBanner payer={`doc:${me.id}`} to={`${D}/profile#sms`} />
            <SmsCallList payer={`doc:${me.id}`} buyTo={`${D}/profile#sms`} />

            {/* the jobs (one tap each) first, then "আজ এক নজরে" — how many waits where; the lists live on their own pages */}
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
                {tiles.map((q) => (
                    <Link
                        key={q.to}
                        to={q.to}
                        className={cx(
                            'press lift flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl p-1.5 text-center text-[12px] font-medium leading-tight shadow-card sm:flex-row sm:gap-2 sm:p-2 sm:text-sm',
                            q.strong ? 'bg-brand-700 text-white' : 'border border-line bg-white',
                        )}
                    >
                        <q.icon className="h-5 w-5 shrink-0" />
                        <span className="line-clamp-2 break-words">{q.label}</span>
                    </Link>
                ))}
            </div>

            <DoctorGlance me={me} today={today} waiting={waiting} fu={fu} drafts={drafts} incoming={incoming} isSpecialist={isSpecialist} canPrescribe={canPrescribe} earnedToday={earnedToday} />
            <TodayChambers me={me} />

            {isProvider && (
                <Card className="flex items-start gap-3 border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                        {L('আপনি পল্লী চিকিৎসক হিসেবে', 'As a village doctor you can write')} <b>{L('পরামর্শপত্র', 'advice slips')}</b> {L('লিখতে পারবেন, প্রেসক্রিপশন নয়। জটিল কেসে', ', not prescriptions. For complex cases,')} <b>{L('বড় ডাক্তার দেখান', 'refer to a senior doctor')}</b> {L('— রোগী আপনার পাশে বসে ভিডিওতে কথা বলবেন।', '— the patient talks on video sitting beside you.')}
                    </div>
                </Card>
            )}
            {isProvider && (
                <Link to={`${D}/rx/new`} data-tour="prov-new" className="flex items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-violet-900">
                    <UserPlus className="h-6 w-6 shrink-0" />
                    <div className="min-w-0 flex-1">
                        <div className="font-semibold">{L('নতুন রোগী — AI সহায়তায় দেখুন', 'New patient — see with AI help')}</div>
                        <div className="text-xs">{L('রোগী বাছুন → সমস্যা ও vitals → AI প্রশ্ন ও বিপদচিহ্ন দেখায় → পরামর্শ লিখুন, অথবা “বড় ডাক্তার দেখান”', 'Pick patient → problem & vitals → AI shows questions & red flags → write advice, or “Refer to a senior doctor”')}</div>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0" />
                </Link>
            )}

            {isProvider && <DoctorPlanCard />}

            <PublicPresence me={me} isProvider={isProvider} />

        </div>
    );
}
