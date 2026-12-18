// Learning Center (premium add-on) — short courses for owner & staff, lesson video + 5-question quiz.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
    GraduationCap, PlayCircle, CheckCircle2, Award, ChevronLeft, Clock, RotateCcw, Lock, Search, ShoppingCart, HandCoins, FileText, Undo2, Gift,
    PackagePlus, Truck, CalendarClock, Boxes, Wallet, Receipt, UserPlus, LifeBuoy, Phone, MessageCircle, ArrowRight,
} from 'lucide-react';
import { useStore } from '../../mock/store';
import { courses } from '../../mock/slices/pharmacyCare';
import { Badge, Button, Card, ChipTabs, PageHeader, SectionTitle, Segmented, DetailDrawer, EmptyState } from '../../ui/kit';
import { cx, digits, fmtNum } from '../../lib/format';
import { AskBox, CourseMarket, TeachCard } from '../../ui/LearnHub';
import { supportWhatsApp } from '../../lib/support';

const BAR = { brand: 'bg-brand-600', green: 'bg-emerald-500', amber: 'bg-amber-500', violet: 'bg-violet-500' };
const BG = { brand: 'bg-brand-50 text-brand-800', green: 'bg-emerald-50 text-emerald-800', amber: 'bg-amber-50 text-amber-800', violet: 'bg-violet-50 text-violet-800' };

const LEVEL_BN = { Beginner: 'শুরু', Important: 'জরুরি', Staff: 'স্টাফ' };

const progressOf =(c, p) => {
    const steps = c.lessons.length + 1; // + quiz
    return Math.round((((p?.done?.length || 0) + (p?.score >= 4 ? 1 : 0)) / steps) * 100);
};

export default function Learning() {
    const { pc_learning, session, L } = useStore();
    const [courseId, setCourseId] = useState(null);
    const [section, setSection] = useState('ask');
    const course = courses.find((c) => c.id === courseId);

    if (course) return <CourseView course={course} onBack={() => setCourseId(null)} />;

    const certs = courses.filter((c) => pc_learning[c.id]?.score >= 4);
    return (
        <div>
            <PageHeader
                title="শেখা ও সাহায্য"
                en="Learning & Help"
                subtitle={L('ওষুধ নিয়ে AI-কে জিজ্ঞেস করুন, সফটওয়্যারের গাইড, কোর্স (স্টাফকেও দিতে পারবেন)', 'Ask AI about medicines, how-to guide, courses')}
                actions={<Badge tone="violet">{L('প্রিমিয়াম সুবিধা', 'Premium add-on')}</Badge>}
            />
            <Segmented
                className="mb-4 sm:max-w-sm"
                value={section}
                onChange={setSection}
                options={[
                    { value: 'ask', label: L('AI-কে জিজ্ঞেস', 'Ask AI') },
                    { value: 'help', label: L('ব্যবহারের গাইড', 'User guide / Help') },
                    { value: 'courses', label: L('কোর্স', 'Courses') },
                ]}
            />
            {/* Ask: medicine info (staff voice) + the same how-tos as "ব্যবহারের গাইড" as suggestions. */}
            {section === 'ask' && <AskBox audience="staff" portal="pharmacy" guides={HELP.map((h) => ({ title: h.title, text: h.steps[0], to: h.to, tags: [h.cat] }))} />}
            {section === 'help' && <HelpCenter />}
            {section === 'courses' && (
                <div className="space-y-6">
                    <CourseGrid certs={certs} onOpen={setCourseId} />
                    <div>
                        <SectionTitle>আরও কোর্স — শিক্ষক ও প্রতিষ্ঠানের (ফ্রি / পেইড / লাইভ)</SectionTitle>
                        <CourseMarket portal="pharmacy" canAssign={['owner', 'co_owner', 'manager', 'branch_manager', 'general_manager'].includes(session?.role || 'owner')} />
                    </div>
                    <TeachCard defaultRole="ফার্মাসিস্ট" />
                </div>
            )}
        </div>
    );
}

/* ---------- Software user guide / Help (Agent S) ---------- */

const HELP_CATS = [
    { id: 'all', bn: 'সব', en: 'All' },
    { id: 'counter', bn: 'কাউন্টার', en: 'Counter' },
    { id: 'stock', bn: 'স্টক ও কেনা', en: 'Stock & purchase' },
    { id: 'money', bn: 'হিসাব', en: 'Money' },
    { id: 'staff', bn: 'স্টাফ', en: 'Staff' },
];

const HELP = [
    { id: 'h-pos', cat: 'counter', icon: ShoppingCart, title: 'ওষুধ বিক্রি করবেন কীভাবে', to: '/pharmacy/pos', steps: ['নিচের বড় "বিক্রি" বাটন চাপুন', 'ওষুধের নাম লিখুন বা বারকোড স্ক্যান করুন', 'Strip / Tablet বেছে পরিমাণ দিন', '"পেমেন্ট" চাপুন → ক্যাশ / bKash / বাকি বেছে নিন', 'রসিদ প্রিন্ট বা SMS পাঠান'] },
    { id: 'h-due', cat: 'counter', icon: HandCoins, title: 'বাকিতে বিক্রি ও টাকা জমা নেওয়া', to: '/pharmacy/customers', steps: ['বিক্রির সময় কাস্টমারের ফোন নম্বর দিন', 'পেমেন্টে "বাকি" বেছে নিন — সীমার বেশি হলে ম্যানেজারের PIN লাগবে', 'টাকা দিলে: কাস্টমার → নাম চাপুন → "টাকা জমা নিন"', 'সবাইকে একসাথে মনে করাতে "সব বাকিদারকে SMS দিন"'] },
    { id: 'h-rx', cat: 'counter', icon: FileText, title: 'প্রেসক্রিপশন কোড দিয়ে বিক্রি', to: '/pharmacy/prescriptions', steps: ['রোগীর কাছ থেকে Rx কোড বা QR নিন', 'POS-এ "Rx কোড / QR" চাপুন, কোড লিখুন', 'রোগী অনুমতি দিলে ওষুধগুলো নিজে কার্টে আসবে', 'স্টক না থাকলে একই জেনেরিকের বিকল্প দেখাবে'] },
    { id: 'h-return', cat: 'counter', icon: Undo2, title: 'বিক্রি ফেরত নেওয়া', to: '/pharmacy/returns', steps: ['ইনভয়েস নম্বর বা কাস্টমারের ফোন দিয়ে বিল খুঁজুন', 'কোন ওষুধ কত ফেরত তা দিন', 'ভালো থাকলে স্টকে ফেরত, নষ্ট হলে কোয়ারেন্টিনে', 'টাকা ফেরত বা বাকি থেকে বাদ'] },
    { id: 'h-points', cat: 'counter', icon: Gift, title: 'কাস্টমারের পয়েন্ট দিয়ে ছাড়', to: '/pharmacy/customers', steps: ['কাস্টমার খুলুন — "পয়েন্ট আছে" দেখুন', '"ছাড় নিন" চাপুন, কত পয়েন্ট বেছে নিন', 'যে কোড আসবে তা POS-এ ছাড় হিসেবে দিন', 'কোড ব্যবহারের পর "ব্যবহৃত" চাপুন'] },
    { id: 'h-purchase', cat: 'stock', icon: PackagePlus, title: 'মাল কেনা (পারচেজ এন্ট্রি)', to: '/pharmacy/purchase', steps: ['সাপ্লায়ার বেছে নিন, ইনভয়েস নম্বর দিন', 'প্রতিটি ওষুধের Batch, মেয়াদ, পরিমাণ ও দর দিন', 'কত টাকা দিলেন লিখুন — বাকি থাকলে সাপ্লায়ারের দেনায় যাবে', 'সেভ করলেই স্টক বাড়বে'] },
    { id: 'h-grn', cat: 'stock', icon: Truck, title: 'সাপ্লায়ারের পাঠানো মাল বুঝে নেওয়া', to: '/pharmacy/buy-list?tab=po', steps: ['নোটিফিকেশনে "মাল পাঠিয়েছে" চাপুন', 'প্রতিটি লাইনের পরিমাণ ও মেয়াদ মিলিয়ে দেখুন', 'কম/ভাঙা থাকলে লিখে দিন', '"মাল বুঝে নিন" চাপুন — স্টক ও দেনা আপডেট হবে'] },
    { id: 'h-expiry', cat: 'stock', icon: CalendarClock, title: 'মেয়াদ শেষের কাছাকাছি ওষুধ', to: '/pharmacy/stock?tab=expiring', steps: ['স্টক → "মেয়াদ কাছাকাছি" ট্যাব খুলুন', '৩০ দিনের মধ্যে যেগুলো, আগে বিক্রির জন্য ছাড় দিন', 'বিক্রি না হলে সাপ্লায়ারকে ফেরত / ক্লেইম করুন'] },
    { id: 'h-count', cat: 'stock', icon: Boxes, title: 'মাসিক স্টক গণনা', to: '/pharmacy/stock-count', steps: ['র‍্যাক বা ক্যাটাগরি বেছে গণনা শুরু করুন', 'গুনে আসল সংখ্যা লিখুন', 'গরমিল থাকলে কারণসহ অ্যাডজাস্টমেন্ট হবে'] },
    { id: 'h-dayclose', cat: 'money', icon: Wallet, title: 'দিনশেষে ক্যাশ মেলানো', to: '/pharmacy/day-close', steps: ['দিনশেষ খুলুন — সিস্টেম কত হওয়ার কথা দেখাবে', 'ড্রয়ারের টাকা গুনে লিখুন, bKash/Nagad মিলিয়ে নিন', 'কম/বেশি থাকলে কারণ লিখুন', '"দিন বন্ধ" চাপুন — মালিক SMS-এ সারাংশ পাবেন'] },
    { id: 'h-expense', cat: 'money', icon: Receipt, title: 'খরচ লেখা (বিদ্যুৎ, ভাড়া, চা)', to: '/pharmacy/finance?tab=expenses', steps: ['হিসাব → খরচ খুলুন', 'খাত বেছে টাকা দিন, কোন অ্যাকাউন্ট থেকে গেল দিন', 'রসিদের ছবি তুলে রাখুন', 'ওষুধ কেনা খরচ নয় — সেটা পারচেজে দিন'] },
    { id: 'h-clock', cat: 'staff', icon: Clock, title: 'হাজিরা দেওয়া (Clock in / out)', to: '/pharmacy/attendance', steps: ['শাখা ও স্টাফ → হাজিরা খুলুন', 'এসে "হাজিরা দিন" এক চাপ', 'যাওয়ার সময় "ছুটি নিচ্ছি" চাপুন', 'কাউন্টারের একটা ফোনে সবাই PIN দিয়েও দিতে পারেন'] },
    { id: 'h-shift', cat: 'staff', icon: CalendarClock, title: 'শিফট ঠিক করা ও বদল', to: '/pharmacy/attendance', steps: ['হাজিরা → "শিফট" ট্যাব', 'দিনে চাপ দিলে সকাল → বিকাল → ছুটি বদলায়', 'স্টাফ শিফট বদল চাইলে উপরে অনুরোধ আসবে — অনুমোদন দিন'] },
    { id: 'h-salary', cat: 'staff', icon: HandCoins, title: 'মাস শেষে বেতন দেওয়া', to: '/pharmacy/attendance', steps: ['হাজিরা → "বেতন" ট্যাব (গত মাস আগে থেকেই বাছাই)', 'অনুপস্থিতি ও অগ্রিম নিজে কাটা হয়ে দেখাবে', '"বেতন দিন" → মাধ্যম ঠিক আছে কিনা দেখে বড় বাটন চাপুন', 'খরচে "Salary" হিসেবে নিজে যোগ হবে, পে-স্লিপ প্রিন্ট করা যাবে'] },
    { id: 'h-staff', cat: 'staff', icon: UserPlus, title: 'নতুন স্টাফ যোগ ও রোল দেওয়া', to: '/pharmacy/staff', steps: ['স্টাফ → "স্টাফ যোগ"', 'নাম, মোবাইল দিন — সে OTP দিয়ে ঢুকবে', 'রোল বেছে নিন (প্রতিটির নিচে লেখা কী করতে পারবে)', 'কোন আউটলেটে কাজ করবে টিক দিন'] },
];

function HelpCenter() {
    const st = useStore();
    const { L, notify, wf_helpDone = [], wf_helpToggle } = st;
    const [cat, setCat] = useState('all');
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(null);
    const n = q.trim().toLowerCase();
    const list = HELP.filter((h) => (cat === 'all' || h.cat === cat) && (!n || `${h.title} ${h.steps.join(' ')}`.toLowerCase().includes(n)));
    const done = HELP.filter((h) => wf_helpDone.includes(h.id)).length;
    return (
        <div>
            <div className="mb-3 flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3">
                <Search className="h-5 w-5 text-slate-400" />
                <input className="h-full w-full bg-transparent text-[15px] outline-none" placeholder={L('কী করতে চান? যেমন: বাকি, বেতন, ফেরত', 'What do you want to do?')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ChipTabs
                className="mb-3"
                value={cat}
                onChange={setCat}
                max={5}
                aria-label={L('গাইডের বিভাগ', 'Guide category')}
                items={HELP_CATS.map((c) => ({ value: c.id, label: L(c.bn, c.en), count: c.id === 'all' ? HELP.length : HELP.filter((h) => h.cat === c.id).length }))}
            />
            <div className="mb-3 text-xs text-muted">{L(`${fmtNum(HELP.length)}টির মধ্যে ${fmtNum(done)}টি শিখেছেন`, `${done} of ${HELP.length} learned`)}</div>
            {list.length ? (
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {list.map((h) => {
                        const Icon = h.icon;
                        const learned = wf_helpDone.includes(h.id);
                        return (
                            <button key={h.id} className="text-left" onClick={() => setOpen(h)}>
                                <Card className="flex h-full items-center gap-3 p-3.5 transition hover:border-brand-500">
                                    <div className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', learned ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-50 text-brand-700')}>
                                        {learned ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium">{h.title}</div>
                                        <div className="text-xs text-muted">{fmtNum(h.steps.length)} {L('ধাপ', 'steps')} · {L('১ মিনিট', '1 min')}</div>
                                    </div>
                                </Card>
                            </button>
                        );
                    })}
                </div>
            ) : (
                <EmptyState
                    icon={LifeBuoy}
                    tone="slate"
                    title={L('এই নামে কোনো গাইড নেই', 'No guide found')}
                    text={L('অন্যভাবে লিখে দেখুন, অথবা নিচে সাপোর্টে কল করুন।', 'Try other words, or call support below.')}
                    actionLabel={L('খোঁজা মুছুন', 'Clear search')}
                    onAction={() => {
                        setQ('');
                        setCat('all');
                    }}
                />
            )}
            <Card className="mt-4 flex flex-wrap items-center gap-3 p-3.5">
                <LifeBuoy className="h-6 w-6 text-brand-700" />
                <div className="min-w-0 flex-1 text-sm">
                    <div className="font-medium">{L('তবুও বুঝতে সমস্যা?', 'Still stuck?')}</div>
                    <div className="text-xs text-muted">{L('সকাল ৯টা – রাত ১০টা, বাংলায় সাহায্য', '9am–10pm, help in Bangla')}</div>
                </div>
                <Button variant="outline" onClick={() => notify(L('সাপোর্টে কল হচ্ছে — ০১৭২৩-৮২৬৩৪০', 'Calling support (demo)'))}>
                    <Phone className="h-4 w-4" /> {L('কল', 'Call')}
                </Button>
                <Button variant="soft" onClick={() => window.open(supportWhatsApp(L('আসসালামু আলাইকুম। NKPharmix ব্যবহারে একটু সাহায্য দরকার।', 'Hello, I need a little help using NKPharmix.')), '_blank', 'noopener')}>
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                </Button>
            </Card>

            {/* DetailDrawer (UI_PATTERNS: help) — steps beside the page. */}
            <DetailDrawer
                open={!!open}
                onClose={() => setOpen(null)}
                title={open?.title}
                subtitle={open ? `${fmtNum(open.steps.length)} ${L('ধাপ', 'steps')} · ${L('১ মিনিট', '1 min')}` : ''}
                actions={
                    open && (
                        <div className="grid grid-cols-2 gap-2">
                            <Button size="lg" variant={wf_helpDone.includes(open.id) ? 'soft' : 'outline'} onClick={() => wf_helpToggle(open.id)}>
                                <CheckCircle2 className="h-4 w-4" /> {wf_helpDone.includes(open.id) ? L('শিখেছি ✓', 'Learned ✓') : L('শিখেছি', 'Got it')}
                            </Button>
                            <Link to={open.to} className="inline-flex h-13 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 font-medium text-white">
                                {L('এখনই করুন', 'Do it now')} <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>
                    )
                }
            >
                {open && (
                    <ol className="space-y-3">
                        {open.steps.map((s, i) => (
                            <li key={i} className="flex gap-3">
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-700 text-sm font-semibold text-white">{fmtNum(i + 1)}</span>
                                <span className="pt-1 text-[15px]">{s}</span>
                            </li>
                        ))}
                    </ol>
                )}
            </DetailDrawer>
        </div>
    );
}

function CourseGrid({ certs, onOpen: setCourseId }) {
    const { pc_learning, L } = useStore();
    return (
        <div>
            {certs.length > 0 && (
                <Card className="mb-4 flex items-center gap-3 p-3.5">
                    <Award className="h-8 w-8 text-amber-500" />
                    <div className="text-sm">
                        <div className="font-medium">{L(`${fmtNum(certs.length)}টি সার্টিফিকেট পেয়েছেন`, `${certs.length} certificates earned`)}</div>
                        <div className="text-xs text-muted">{certs.map((c) => c.title).join(', ')}</div>
                    </div>
                </Card>
            )}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {courses.map((c) => {
                    const p = pc_learning[c.id];
                    const pr = progressOf(c, p);
                    return (
                        <button key={c.id} className="text-left" onClick={() => setCourseId(c.id)}>
                            <Card className="h-full overflow-hidden transition hover:border-brand-500">
                                <div className={cx('grid h-24 place-items-center', BG[c.color])}>
                                    <GraduationCap className="h-10 w-10" />
                                </div>
                                <div className="p-3.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="font-semibold">{L(c.bn, c.title)}</div>
                                        <Badge>{L(LEVEL_BN[c.level] || c.level, c.level)}</Badge>
                                    </div>
                                    <div className="text-sm text-muted">{L(c.title, c.bn)}</div>
                                    <div className="mt-2 flex items-center gap-3 text-xs text-muted">
                                        <span className="flex items-center gap-1"><PlayCircle className="h-3.5 w-3.5" /> {fmtNum(c.lessons.length)} {L('লেসন', 'lessons')}</span>
                                        <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {fmtNum(c.minutes)} {L('মিনিট', 'min')}</span>
                                    </div>
                                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                                        <div className={cx('h-full rounded-full', BAR[c.color])} style={{ width: `${pr}%` }} />
                                    </div>
                                    <div className="mt-1 flex justify-between text-xs">
                                        <span>{digits(pr)}%</span>
                                        {p?.score != null && <span className={p.score >= 4 ? 'text-emerald-700' : 'text-amber-700'}>{L('কুইজ', 'Quiz')} {digits(`${p.score}/5`)}</span>}
                                    </div>
                                </div>
                            </Card>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

function CourseView({ course, onBack }) {
    const { pc_learning, pcLessonDone } = useStore();
    const p = pc_learning[course.id] || { done: [] };
    const [active, setActive] = useState(() => {
        const next = course.lessons.findIndex((_, i) => !p.done?.includes(i));
        return next === -1 ? 'quiz' : next;
    });
    const allDone = course.lessons.every((_, i) => p.done?.includes(i));

    return (
        <div>
            <button onClick={onBack} className="mb-3 flex h-11 items-center gap-1 text-sm text-muted">
                <ChevronLeft className="h-4 w-4" /> সব কোর্স
            </button>
            <PageHeader title={course.bn} en={course.title} />
            <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
                <div>
                    {active === 'quiz' ? (
                        <Quiz course={course} />
                    ) : (
                        <Card className="overflow-hidden">
                            <button
                                className="relative grid aspect-video w-full place-items-center bg-slate-900 text-white"
                                onClick={() => pcLessonDone(course.id, active)}
                            >
                                <div className="absolute inset-0 bg-gradient-to-br from-slate-700 to-slate-900" />
                                <div className="relative text-center">
                                    <PlayCircle className="mx-auto h-16 w-16 opacity-90" />
                                    <div className="mt-2 text-sm opacity-80">ভিডিও (ডেমো) — চাপলে লেসন শেষ হবে</div>
                                </div>
                                <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                                    <div className="h-full bg-emerald-400" style={{ width: p.done?.includes(active) ? '100%' : '0%' }} />
                                </div>
                            </button>
                            <div className="p-4">
                                <div className="text-xs text-muted">লেসন {digits(`${active + 1}/${course.lessons.length}`)}</div>
                                <div className="text-lg font-semibold">{course.lessons[active]}</div>
                                <p className="mt-2 text-sm text-slate-600">
                                    এই লেসনে বাস্তব কাউন্টারের উদাহরণ দিয়ে “{course.lessons[active]}” বোঝানো হয়েছে। ভিডিও শেষে নিচের বাটন দিয়ে পরের লেসনে যান।
                                </p>
                                <div className="mt-4 flex flex-wrap gap-2">
                                    {!p.done?.includes(active) && (
                                        <Button variant="outline" onClick={() => pcLessonDone(course.id, active)}>
                                            <CheckCircle2 className="h-4 w-4" /> শেষ হিসেবে চিহ্ন দিন
                                        </Button>
                                    )}
                                    <Button
                                        onClick={() => {
                                            pcLessonDone(course.id, active);
                                            setActive(active + 1 < course.lessons.length ? active + 1 : 'quiz');
                                        }}
                                    >
                                        {active + 1 < course.lessons.length ? 'পরের লেসন' : 'কুইজ দিন'}
                                    </Button>
                                </div>
                            </div>
                        </Card>
                    )}
                </div>
                <Card className="h-fit p-3">
                    <SectionTitle>লেসন</SectionTitle>
                    <div className="space-y-1">
                        {course.lessons.map((l, i) => (
                            <button key={l} onClick={() => setActive(i)} className={cx('flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm', active === i ? 'bg-slate-100 font-medium' : 'hover:bg-slate-50')}>
                                {p.done?.includes(i) ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <PlayCircle className="h-4 w-4 shrink-0 text-slate-400" />}
                                {l}
                            </button>
                        ))}
                        <button onClick={() => setActive('quiz')} className={cx('flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm', active === 'quiz' ? 'bg-slate-100 font-medium' : 'hover:bg-slate-50')}>
                            {pc_learning[course.id]?.score >= 4 ? <Award className="h-4 w-4 text-amber-500" /> : allDone ? <GraduationCap className="h-4 w-4 text-brand-700" /> : <Lock className="h-4 w-4 text-slate-400" />}
                            কুইজ (৫ প্রশ্ন) {pc_learning[course.id]?.score != null && `· ${digits(`${pc_learning[course.id].score}/5`)}`}
                        </button>
                    </div>
                </Card>
            </div>
        </div>
    );
}

function Quiz({ course }) {
    const { pcQuizScore, notify } = useStore();
    const [ans, setAns] = useState({});
    const [submitted, setSubmitted] = useState(false);
    const score = course.quiz.reduce((a, q, i) => a + (ans[i] === q.answer ? 1 : 0), 0);

    const submit = () => {
        setSubmitted(true);
        pcQuizScore(course.id, score);
        notify(score >= 4 ? `পাস! ${digits(`${score}/5`)} — সার্টিফিকেট পেয়েছেন` : `${digits(`${score}/5`)} — পাস করতে ৪ লাগবে, আবার চেষ্টা করুন`, score >= 4 ? 'success' : 'error');
    };

    return (
        <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
                <div className="font-semibold">কুইজ — {course.title}</div>
                {submitted && <Badge tone={score >= 4 ? 'green' : 'amber'}>{digits(`${score}/5`)}</Badge>}
            </div>
            <div className="space-y-4">
                {course.quiz.map((q, i) => (
                    <div key={i}>
                        <div className="mb-2 text-sm font-medium">{digits(i + 1)}. {q.text}</div>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {q.options.map((o, j) => {
                                const picked = ans[i] === j;
                                const right = submitted && j === q.answer;
                                const wrong = submitted && picked && j !== q.answer;
                                return (
                                    <button
                                        key={j}
                                        disabled={submitted}
                                        onClick={() => setAns({ ...ans, [i]: j })}
                                        className={cx(
                                            'min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition',
                                            right ? 'border-emerald-400 bg-emerald-50' : wrong ? 'border-rose-400 bg-rose-50' : picked ? 'border-brand-500 bg-brand-50' : 'border-line hover:bg-slate-50',
                                        )}
                                    >
                                        {o}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
            <div className="mt-4">
                {!submitted ? (
                    <Button size="lg" className="w-full" disabled={Object.keys(ans).length < course.quiz.length} onClick={submit}>
                        জমা দিন ({digits(`${Object.keys(ans).length}/${course.quiz.length}`)})
                    </Button>
                ) : (
                    <div className="flex flex-wrap items-center gap-2">
                        {score >= 4 ? (
                            <Button onClick={() => notify('সার্টিফিকেট PDF ডাউনলোড হবে (আসল অ্যাপে)')}>
                                <Award className="h-4 w-4" /> সার্টিফিকেট
                            </Button>
                        ) : null}
                        <Button variant="outline" onClick={() => { setAns({}); setSubmitted(false); }}>
                            <RotateCcw className="h-4 w-4" /> আবার দিন
                        </Button>
                    </div>
                )}
            </div>
        </Card>
    );
}
