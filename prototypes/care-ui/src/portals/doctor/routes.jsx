// Owner: Agent D. Export an ARRAY of <Route> elements (rendered inside <Routes> in main.jsx).
// One Doctor portal; permissions follow the account type (physician / specialist / provider).

import { useEffect } from 'react';
import { Route } from 'react-router-dom';
import {
    Stethoscope, LayoutDashboard, ListOrdered, Users, Video, FileText, Network, BellRing, Pill, CalendarClock, Wallet, BadgeCheck, ClipboardPlus, MessagesSquare, Handshake, House, Repeat, ChevronDown, ShieldCheck, GraduationCap,
    CalendarPlus, CalendarX2, AlertTriangle, MessageCircleQuestion, MessageCircle, HeartPulse,
} from 'lucide-react';
import { unreadFor, visibleToMember } from '../../mock/slices/journey';
import LearnHub from '../../ui/LearnHub';
import { orgAccess } from '../../mock/slices/orgStaff';
import OrgStaffPage from '../../ui/OrgStaffPage';
import Partners from './Partners';
import AppShell from '../../ui/AppShell';
import { Menu } from '../../ui/kit';
import { useStore } from '../../mock/store';
import { D } from './lib';
import { lx } from '../../lib/format';
import Dashboard from './Dashboard';
import Queue from './Queue';
import Patients, { PatientTimeline } from './Patients';
import Consultations, { Workspace } from './Consultations';
import RxBuilderPage from './RxBuilder';
import Prescriptions, { RxView } from './Prescriptions';
import Specialists from './Specialists';
import HomeVisit from './HomeVisit';
import Followups from './Followups';
import { JourneyRoom } from './Journeys';
import PharmacyPage from './Pharmacy';
import Schedule from './Schedule';
import Earnings from './Earnings';
import Profile from './Profile';
import DoctorToday from './DoctorToday.jsx';
import { TodayTopLink } from '../../ui/DayPage';
import { applyPlanMenu } from '../../lib/planMenus';
import OpenAiRoute from '../../ui/ai/OpenAiRoute';
import { planRankOf } from '../../lib/planList';

const ACCOUNTS = [
    { id: 'd1', name: 'Dr. Mahmudul Hasan', role: 'মেডিসিন ডাক্তার (Physician)', en: 'Medicine doctor (Physician)' },
    { id: 'd2', name: 'Dr. Nusrat Jahan', role: 'বিশেষজ্ঞ (Specialist)', en: 'Specialist' },
    { id: 'p1', name: 'Md. Abdur Rahim', role: 'পল্লী চিকিৎসক', en: 'Rural health provider' },
    { id: 'd9', name: 'Dr. Sabrina Akter', role: 'দন্ত চিকিৎসক (BDS) · নমুনা', en: 'Dentist (BDS) · sample' },
];

// Staff gates (orgStaff ORG_ROLES.doctor): the doctor passes everything; রিসেপশন = সিরিয়াল, সময়, ফলো-আপ, ফি;
// নার্স = সিরিয়াল + মাপ. Writing a prescription ('rx') is locked to the doctor — no toggle can give it away.
const DOC = ['owner'];

// Owner 2026-11-23: a FLAT list (groups cost an extra tap on a 16-line menu — tried and dropped), ordered by the
// doctor's day, with three thin labels ({ section }) that never fold. Every earlier line is here with the same `to`,
// perm / roles (plan keys and staff gates unchanged). চলমান চিকিৎসা and ফি stay tabs inside ফলো-আপ / সময় ও ফি.
export function menuFor(type) {
    const provider = type === 'provider';
    return [
        { label: 'Dashboard', bn: 'হোম', icon: LayoutDashboard, to: D },
        { section: 'রোজের কাজ', en: 'Daily work' },
        // Rural provider: see a patient at home → AI decides the path (self-care slip / online MBBS / hospital).
        ...(provider ? [{ label: 'Home visit', bn: 'বাড়িতে রোগী দেখা', icon: House, to: `${D}/visit`, roles: DOC }] : []),
        { label: "Today's Queue", bn: 'আজকের সিরিয়াল', icon: ListOrdered, to: `${D}/queue`, perm: 'queue' },
        // the job done most → one tap, not inside a fold
        { label: provider ? 'New Recommendation' : 'New Prescription', bn: provider ? 'নতুন পরামর্শপত্র' : 'নতুন প্রেসক্রিপশন', icon: ClipboardPlus, to: `${D}/rx/new`, perm: 'rx' },
        { label: provider ? 'My Recommendations' : 'Prescriptions', bn: provider ? 'আমার পরামর্শপত্র' : 'প্রেসক্রিপশন', icon: FileText, to: `${D}/rx`, perm: 'rx' },
        { label: 'Patients', bn: 'রোগী', icon: Users, to: `${D}/patients`, perm: 'history' },
        { label: 'Consultations', bn: 'পরামর্শ (কল)', icon: Video, to: `${D}/consult`, roles: DOC },
        { label: 'Follow-ups', bn: 'ফলো-আপ', icon: BellRing, to: `${D}/followups`, perm: 'followups' },
        { label: 'Specialist Network', bn: type === 'specialist' ? 'আসা রেফারেল' : 'বিশেষজ্ঞ', icon: Network, to: `${D}/specialists`, roles: DOC },
        { label: 'Medicine & Pharmacy', bn: 'ওষুধ ও ফার্মেসি', icon: Pill, to: `${D}/pharmacy`, roles: DOC },
        { section: 'সময় ও আয়', en: 'Time & money' },
        { label: 'Schedule & Fees', bn: 'সময় ও ফি', icon: CalendarClock, to: `${D}/schedule`, perm: 'schedule' },
        { label: 'Earnings', bn: 'আয়', icon: Wallet, to: `${D}/earnings`, perm: 'fees' },
        { label: provider ? 'Doctor accounts' : 'Partners & credit', bn: provider ? 'ডাক্তার হিসাব' : 'পার্টনার ও বাকি', icon: Handshake, to: `${D}/partners`, roles: DOC },
        { section: 'সেটআপ ও অন্যান্য', en: 'Setup & more' },
        { label: 'Profile & Verification', bn: 'প্রোফাইল', icon: BadgeCheck, to: `${D}/profile`, roles: DOC },
        { label: 'Staff & permissions', bn: 'সহকারী ও অনুমতি', icon: ShieldCheck, to: `${D}/staff`, roles: DOC },
        // Medicine info (AI, reviewed drug facts) + CME / webinars + "কোর্স করান" (teach and earn).
        { label: 'Learn & drug info', bn: 'শেখা ও ওষুধ তথ্য', icon: GraduationCap, to: `${D}/learn` },
        { label: 'Health Community', bn: 'হেলথ কমিউনিটি', icon: MessagesSquare, to: '/community?as=doc' },
    ];
}

/** Demo account switcher — shared Menu (no native select); phone = icon only, wider screens show the short name. */
function AccountSwitch() {
    const { doc_current, doc_switch, L } = useStore();
    const cur = ACCOUNTS.find((a) => a.id === doc_current) || ACCOUNTS[0];
    return (
        <Menu
            title={L('ডেমো: অ্যাকাউন্ট বদলান', 'Demo: switch account')}
            width={300}
            items={ACCOUNTS.map((a) => ({ key: a.id, label: a.name, hint: L(a.role, a.en), checked: a.id === doc_current, onSelect: () => doc_switch(a.id) }))}
            trigger={({ ref, props, open }) => (
                <button
                    ref={ref}
                    type="button"
                    {...props}
                    aria-expanded={open}
                    aria-label={L(`ডেমো অ্যাকাউন্ট: ${cur.name}`, `Demo account: ${cur.name}`)}
                    title={`${cur.name} — ${L(cur.role, cur.en)}`}
                    className="flex h-10 min-w-10 items-center justify-center gap-1 rounded-xl border border-line bg-white px-2 text-sm font-medium hover:bg-slate-50"
                >
                    <Repeat className="h-4 w-4 shrink-0 text-brand-700" />
                    <span className="hidden max-w-[9rem] truncate lg:inline xl:max-w-[12rem]">{cur.name}</span>
                    <ChevronDown className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
                </button>
            )}
        />
    );
}

/**
 * The doctor's bell (was always empty): new serials (last 24 h, any door — app, web, phone, pharmacy), a patient
 * who cancelled, a follow-up reply "খারাপ" (red) or "একই" (yellow) in the last 3 days, and new community questions
 * still without a doctor's answer. Free in-app — never SMS.
 */
function doctorBell(st, me) {
    const day = 864e5;
    const recent = (iso, ms) => iso && Date.now() - new Date(iso) < ms;
    const pt = (id) => st.patients.find((p) => p.id === id)?.name || lx('রোগী', 'Patient');
    const bn = (v) => String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
    const place = (a) => (a.mode === 'chamber' ? me.chambers.find((c) => c.id === a.chamberId)?.name : lx('অনলাইন', 'Online'));
    const VIA = { web: lx('ওয়েবসাইট', 'Website'), app: lx('অ্যাপ', 'App'), phone: lx('ফোনে', 'By phone'), pharmacy: lx('ফার্মেসি', 'Pharmacy'), walkin: lx('চেম্বারে', 'At chamber') };
    const items = [];
    for (const a of st.appointments.filter((x) => x.doctorId === me.id)) {
        if (recent(a.bookedAt, day) && a.status !== 'cancelled' && a.via !== 'walkin')
            items.push({ id: `bk-${a.id}`, icon: CalendarPlus, tone: 'brand', at: a.bookedAt, title: lx(`নতুন সিরিয়াল — ${pt(a.patientId)}`, `New serial — ${pt(a.patientId)}`), sub: [new Date(a.at).toLocaleDateString('bn-BD', { weekday: 'short', day: 'numeric', month: 'short' }), place(a), a.serial && lx(`সিরিয়াল ${bn(a.serial)}`, `Serial ${a.serial}`), VIA[a.via]].filter(Boolean).join(' · '), to: `${D}/queue` });
        if (a.status === 'cancelled' && a.cancelledBy !== 'doctor' && recent(a.cancelledAt, day))
            items.push({ id: `cx-${a.id}`, icon: CalendarX2, tone: 'slate', at: a.cancelledAt, title: lx(`সিরিয়াল বাতিল — ${pt(a.patientId)}`, `Serial cancelled — ${pt(a.patientId)}`), sub: [place(a), a.cancelReason].filter(Boolean).join(' · '), to: `${D}/queue` });
    }
    for (const f of (st.followups || []).filter((x) => x.doctorId === me.id && x.status === 'answered' && ['red', 'yellow'].includes(x.priority) && recent(x.answeredAt, 3 * day)))
        // a lab report the patient sent (patient Records → "রিপোর্ট পাঠান") is not a "how are you" answer
        if (f.kind === 'report') items.push({ id: `fu-${f.id}`, icon: FileText, tone: f.priority === 'red' ? 'red' : 'amber', at: f.answeredAt, title: lx(`${pt(f.patientId)} রিপোর্ট পাঠিয়েছেন`, `${pt(f.patientId)} sent a report`), sub: f.answer || lx('দেখে জানিয়ে দিন', 'Check and reply'), to: `${D}/followups` });
        else items.push({ id: `fu-${f.id}`, icon: AlertTriangle, tone: f.priority === 'red' ? 'red' : 'amber', at: f.answeredAt, title: f.priority === 'red' ? lx(`${pt(f.patientId)} খারাপ বোধ করছেন`, `${pt(f.patientId)} feels worse`) : lx(`${pt(f.patientId)} — আগের মতোই আছেন`, `${pt(f.patientId)} — no change`), sub: f.answer ? lx(`উত্তর: ${f.answer}`, `Reply: ${f.answer}`) : lx('ফলো-আপের উত্তর', 'Follow-up reply'), to: `${D}/followups` });
    const qs = (st.com_posts || []).filter((p) => p.type === 'question' && p.status === 'live' && recent(p.at, day) && !p.replies.some((r) => r.author.startsWith('doc:')));
    if (qs.length) items.push({ id: `cq-${qs[0].id}`, icon: MessageCircleQuestion, tone: 'blue', at: qs[0].at, title: lx(`কমিউনিটিতে ${bn(qs.length)}টা নতুন প্রশ্ন`, `${qs.length} new question(s) in community`), sub: qs[0].title, to: `/community/qa?as=doc` });
    // চলমান চিকিৎসা — what this team member must answer (the doctor all; a nurse hers)
    const acc = orgAccess(st, 'doctor');
    for (const j of (st.cj_journeys || []).filter((x) => x.doctorId === me.id && x.status === 'active' && visibleToMember(x, acc))) {
        const to = `${D}/followups/j/${j.id}`;
        if (acc.isOwner && j.ask) items.push({ id: `ja-${j.id}`, icon: HeartPulse, tone: 'violet', at: j.ask.at, title: lx(`${j.ask.by} পাঠালেন — ${pt(j.patientId)}`, `${j.ask.by} sent — ${pt(j.patientId)}`), sub: j.ask.note || lx('ডাক্তারকে দেখান', 'Show the doctor'), to });
        if (j.flag?.level === 2 && recent(j.flag.at, 3 * day)) items.push({ id: `jr-${j.id}-${j.flag.at}`, icon: AlertTriangle, tone: 'red', at: j.flag.at, title: lx(`জরুরি — ${pt(j.patientId)}`, `Urgent — ${pt(j.patientId)}`), sub: (j.flag.why || []).join(', ') || lx('হাসপাতালে যেতে বলা হয়েছে', 'Told to go to hospital'), to });
        const n = unreadFor(st, j.id, 'team');
        if (n) {
            const last = [...(st.cs_threads?.[j.id] || [])].reverse().find((m) => m.from === 'patient');
            items.push({ id: `jm-${j.id}-${last?.id}`, icon: MessageCircle, tone: 'brand', at: last?.at || j.startAt, title: lx(`${pt(j.patientId)} — ${bn(n)}টা নতুন`, `${pt(j.patientId)} — ${n} new`), sub: last?.text || (last?.kind === 'checkin_reply' ? lx('প্রশ্নের উত্তর দিয়েছেন', 'Answered the questions') : lx('ছবি পাঠিয়েছেন', 'Sent a photo')), to });
        }
    }
    return items.sort((a, b) => b.at.localeCompare(a.at));
}

function DoctorShell() {
    const { doctors, doc_current, doc_ensureDemo } = useStore();
    const me = doctors.find((d) => d.id === doc_current) || doctors[0];
    useEffect(() => {
        doc_ensureDemo(me.id);
    }, [me.id, doc_ensureDemo]);
    const provider = me.type === 'provider';
    const st = useStore();
    const canRx = orgAccess(st, 'doctor').can('rx');
    const portal = {
        org: 'doctor',
        home: D,
        title: 'Doctor Portal',
        brand: me.name,
        subtitle: provider ? 'Healthcare Provider · Rahman Pharmacy' : `${me.specialty} · ${me.chambers[0]?.name}`,
        icon: Stethoscope,
        menu: applyPlanMenu(menuFor(me.type), provider ? 'provider' : 'doctor', st.plan_menus?.[provider ? 'provider' : 'doctor'], st),
        // the doctor's own plan (doc_plans) locks the extras Admin put on a bigger plan; plans are on আয় (Earnings)
        planAcc: { planRank: planRankOf(st, provider ? 'provider' : 'doctor', st.doc_plans?.[me.id] || 'free'), hideLocked: true },
        planTo: `${D}/earnings`,
        bottomNav: [
            { label: 'Home', bn: 'হোম', icon: House, to: D, end: true },
            { label: 'Queue', bn: 'সিরিয়াল', icon: ListOrdered, to: `${D}/queue`, perm: 'queue' },
            { label: provider ? 'Recommend' : 'Rx', bn: provider ? 'পরামর্শ' : 'নতুন Rx', icon: ClipboardPlus, to: `${D}/rx/new`, primary: true, perm: 'rx' },
            { label: 'Patients', bn: 'রোগী', icon: Users, to: `${D}/patients`, perm: 'history' },
            { label: 'Follow-ups', bn: 'ফলো-আপ', icon: BellRing, to: `${D}/followups`, perm: 'followups' },
            { label: 'Schedule', bn: 'সময়', icon: CalendarClock, to: `${D}/schedule`, perm: 'schedule' },
        ],
        primary: canRx ? { to: `${D}/rx/new`, label: provider ? 'Recommendation' : 'New Rx', bn: provider ? 'নতুন পরামর্শপত্র' : 'নতুন প্রেসক্রিপশন' } : undefined,
        user: { name: me.name.replace(/^(Dr\.|Md\.)\s*/, '') },
        searchPlaceholder: st.L('রোগী (ফোন), Rx কোড, ওষুধ খুঁজুন…', 'Search patient (phone), Rx code, medicine…'),
        shell: { notifications: (s) => doctorBell(s, me) },
        topExtra: (
            <>
                <TodayTopLink to={`${D}/today`} />
                <AccountSwitch />
            </>
        ),
    };
    return <AppShell portal={portal} />;
}

/** Staff + Learn pages: titles read at render so they follow the language switch. */
function StaffPage() {
    const { L } = useStore();
    return <OrgStaffPage org="doctor" title={L('সহকারী ও অনুমতি', 'Staff & permissions')} />;
}
function LearnPage() {
    const { L } = useStore();
    return <LearnHub portal="doctor" audience="doctor" title={L('শেখা ও ওষুধ তথ্য', 'Learn & drug info')} subtitle={L('ওষুধ কী কাজ করে, পার্শ্বপ্রতিক্রিয়া, একসাথে চলে কি না — AI-কে জিজ্ঞেস করুন; CME কোর্স, সেমিনার; নিজেও কোর্স করান', 'Ask AI what a drug does, side effects, interactions; CME courses, seminars; teach your own course')} />;
}

/** Remount pages when the demo account changes so local form state never leaks between accounts. */
function K({ c: C }) {
    const { doc_current } = useStore();
    return <C key={doc_current} />;
}

export const doctorRoutes = [
    <Route key="doctor" path={D} element={<DoctorShell />}>
        <Route index element={<K c={Dashboard} />} />
        <Route path="queue" element={<K c={Queue} />} />
        <Route path="today" element={<K c={DoctorToday} />} />
        <Route path="patients" element={<K c={Patients} />} />
        <Route path="patients/:id" element={<K c={PatientTimeline} />} />
        <Route path="consult" element={<K c={Consultations} />} />
        <Route path="consult/:apptId" element={<K c={Workspace} />} />
        <Route path="rx" element={<K c={Prescriptions} />} />
        <Route path="rx/new" element={<K c={RxBuilderPage} />} />
        <Route path="rx/:id" element={<K c={RxView} />} />
        {/* the doctor's AI page is now the one AI drawer (patient, medicine, specialist) */}
        <Route path="ai" element={<OpenAiRoute to="/doctor" />} />
        <Route path="specialists" element={<K c={Specialists} />} />
        <Route path="visit" element={<K c={HomeVisit} />} />
        <Route path="followups" element={<K c={Followups} />} />
        <Route path="followups/j/:id" element={<K c={JourneyRoom} />} />
        <Route path="pharmacy" element={<K c={PharmacyPage} />} />
        <Route path="schedule" element={<K c={Schedule} />} />
        <Route path="earnings" element={<K c={Earnings} />} />
        <Route path="partners" element={<K c={Partners} />} />
        <Route path="profile" element={<K c={Profile} />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="learn" element={<LearnPage />} />
    </Route>,
];
