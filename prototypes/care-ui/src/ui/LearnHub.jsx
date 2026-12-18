// শেখা ও সাহায্য — the same three doors in every portal, each with its own audience:
//   AI-কে জিজ্ঞেস — one box: a medicine question gets the reviewed drug info (lib/medInfo.js); anything else gets the
//                   matching guides, courses and community articles ("সম্পর্কিত"), so a search never ends empty;
//   কোর্স          — the central catalog filtered for this portal (free / paid / demo / live), enroll, progress,
//                   pharmacy owner can give a course to staff;
//   কোর্স করাতে চান? — small version: a request to the NK team (no self-serve upload); Admin verifies, then a written deal.
// Course page (CourseSheet): class list → class (video/notes) → "শেষ ✓" → end quiz (training courses) → certificate.
// Community uses AcademyHome (the main Academy door); the other portals show their own courses + a link to it.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Search, GraduationCap, PlayCircle, Users, Star, Radio, Award, Presentation, AlertTriangle, BookOpen, ChevronRight, Lock, CheckCircle2 } from 'lucide-react';
import { useStore } from '../mock/store';
import { Badge, Button, Card, Drawer, EmptyState, Field, Input, PageHeader, Segmented, Select } from './kit';
import { cx, digits, taka, fmtDate, fmtTime, lx } from '../lib/format';
import { answerMedQuestion } from '../lib/medInfo';
import { masterOf } from '../lib/master';
import { coursesFor, KIND_BN, FOR_BN, CATEGORIES, LX_COURSES } from '../mock/slices/learning';

// English labels for the shared course maps (the slice keeps the Bangla ones).
const KIND_EN = { free: 'Free', paid: 'Paid', demo: 'Some classes free', live: 'Live' };
const FOR_EN = { pharmacy: 'Pharmacy', doctor: 'Doctor', patient: 'Patient & family', supplier: 'Supplier / MR', community: 'Everyone' };
const CAT_EN = { all: 'All', health: 'Health & family', pharmacy: 'Pharmacy & staff', doctor: 'Doctor', supplier: 'Supplier / MR', live: 'Live classes', free: 'Free' };
const kindLabel = (k) => lx(KIND_BN[k], KIND_EN[k] || KIND_BN[k]);

// Sample questions are fed to the Bangla medicine matcher, so they stay Bangla.
const SAMPLES = {
    staff: ['Napa আর Napa Extra একসাথে খাওয়া যায়?', 'Seclo কখন খাবে?', 'Azithrocin-এর পার্শ্বপ্রতিক্রিয়া', 'Monas কীভাবে কাজ করে?'],
    doctor: ['Bislol হাঁপানিতে সমস্যা?', 'Comet কিডনির রোগে', 'Azithrocin আর Ciprofloxacin একসাথে?', 'Fexo কখন খাবে?'],
    supplier: ['Comet কী কাজ করে?', 'Fexo-এর পার্শ্বপ্রতিক্রিয়া', 'Seclo কীভাবে কাজ করে?', 'ইনসুলিন কীভাবে রাখব?'],
    patient: ['Napa কী কাজে লাগে?', 'Comet খেলে পেট খারাপ কেন?', 'গর্ভাবস্থায় Fexo খাওয়া যাবে?', 'Napa আর Napa Extra একসাথে?'],
};

/** Short how-tos per portal (the pharmacy page passes its own long list). */
export const PORTAL_GUIDES = {
    doctor: [
        { get title() { return lx('সহজ প্রেসক্রিপশন: এক লাইনে লিখুন', 'Quick prescription: write it in one line'); }, get text() { return lx('"জ্বর ৩ দিন, Napa 1+1+1 ৫ দিন" লিখলে ঘরগুলো নিজে ভরে যায়।', 'Type "fever 3 days, Napa 1+1+1 5 days" and the fields fill themselves.'); }, to: '/doctor/rx/new', tags: ['প্রেসক্রিপশন', 'Rx'] },
        { get title() { return lx('বড় ডাক্তারের মত নেওয়া', 'Getting a specialist opinion'); }, get text() { return lx('রোগীর কেস থেকে "বড় ডাক্তার দেখান" — সময় বুক, অনুরোধ, বা "খুঁজে দিন"।', 'From the patient case, "See a specialist" — book a slot, send a request, or "Find one for me".'); }, to: '/doctor/specialists', tags: ['রেফার', 'বিশেষজ্ঞ'] },
        { get title() { return lx('AI সহায়তা কীভাবে ব্যবহার করবেন', 'How to use AI help'); }, get text() { return lx('সমস্যা আর vitals লিখে "AI দিয়ে দেখুন" — বাকি প্রশ্ন, বিপদচিহ্ন, বিবেচনা। সিদ্ধান্ত আপনার।', 'Write the problem and vitals, then "Check with AI" — follow-up questions, red flags, things to consider. The decision is yours.'); }, to: '/doctor/ai', tags: ['AI'] },
        { get title() { return lx('চেম্বার আর অনলাইন সময় ঠিক করা', 'Setting chamber and online hours'); }, get text() { return lx('সময়সূচিতে চেম্বার যোগ করুন, অনলাইন চাইলে চালু করুন।', 'Add a chamber in Schedule; turn on online if you want it.'); }, to: '/doctor/schedule', tags: ['সময়', 'চেম্বার'] },
    ],
    patient: [
        { get title() { return lx('AI-কে সমস্যা বলে ডাক্তার বুক', 'Tell AI the problem, book a doctor'); }, get text() { return lx('"ডাক্তার ও AI" → সমস্যা লিখুন → শেষে "বুক করে দাও" লিখলেই ঠিক বিভাগের ডাক্তার।', '"Doctors & AI" → write the problem → finish with "book it" to get a doctor from the right department.'); }, to: '/patient/doctors?tab=ai', tags: ['ডাক্তার', 'বুক', 'AI'] },
        { get title() { return lx('ওষুধের রিমাইন্ডার', 'Medicine reminders'); }, get text() { return lx('প্রেসক্রিপশনের ছবি দিলে প্রতিদিন সময়মতো মনে করাবে।', 'Add a photo of the prescription and it reminds you on time every day.'); }, to: '/patient/reminders', tags: ['রিমাইন্ডার', 'ওষুধ'] },
        { get title() { return lx('কাছের ফার্মেসিতে ওষুধ খোঁজা', 'Finding medicine at a nearby pharmacy'); }, get text() { return lx('"ওষুধ" পাতায় নাম লিখুন — কোথায় আছে, দাম কত।', 'Type the name on the "Medicines" page — where it is and what it costs.'); }, to: '/patient/medicines', tags: ['ওষুধ', 'ফার্মেসি'] },
    ],
    supplier: [
        { get title() { return lx('অর্ডার নেওয়া', 'Taking an order'); }, get text() { return lx('হোম → "অর্ডার নিন" — দোকান বাছুন, ওষুধ, পরিমাণ।', 'Home → "Take order" — pick the pharmacy, medicines, quantity.'); }, to: '/supplier', tags: ['অর্ডার'] },
        { get title() { return lx('বাকি আদায়', 'Collecting dues'); }, get text() { return lx('হিসাব → কার কাছে কত বাকি — কার কত দিনের বাকি, এক চাপে "টাকা নিন"।', 'Finance → who owes how much and for how long; "Collect" in one tap.'); }, to: '/supplier/finance', tags: ['বাকি', 'আদায়'] },
    ],
    community: [
        { get title() { return lx('ডাক্তার / ফার্মেসি খোঁজা', 'Finding a doctor / pharmacy'); }, get text() { return lx('"খুঁজুন" — সমস্যা লিখলে কোন ডাক্তার দেখাবেন বলে দেয়।', '"Find" — write the problem and it tells you which doctor to see.'); }, to: '/community/find', tags: ['ডাক্তার', 'খোঁজা'] },
        { get title() { return lx('প্রশ্ন করা', 'Asking a question'); }, get text() { return lx('প্রশ্ন লিখুন — যাচাই করা ডাক্তার উত্তর দেন।', 'Write your question — verified doctors answer.'); }, to: '/community', tags: ['প্রশ্ন'] },
    ],
};

const norm = (s) => String(s || '').toLowerCase();
const wordsOf = (q) => norm(q).replace(/[?।,]/g, ' ').split(/\s+/).filter((w) => w.length > 1);
const hits = (q, ...fields) => {
    const w = wordsOf(q);
    const hay = norm(fields.flat().join(' '));
    return w.length ? w.filter((x) => hay.includes(x)).length : 0;
};

/** One ask box: medicine answer + related guides / courses / articles. */
export function AskBox({ audience = 'staff', portal = 'pharmacy', guides = [] }) {
    const st = useStore();
    const { com_articles = [], L } = st;
    const medicines = masterOf(st); // questions are about any medicine on the platform, not one shop's list
    const [q, setQ] = useState('');
    const [asked, setAsked] = useState('');
    const ans = useMemo(() => (asked ? answerMedQuestion(asked, medicines, audience) : null), [asked, medicines, audience]);
    const related = useMemo(() => {
        if (!asked) return [];
        const g = guides.map((x) => ({ kind: 'guide', score: hits(asked, x.title, x.text, x.tags || []), x }));
        const c = coursesFor(portal).map((x) => ({ kind: 'course', score: hits(asked, x.title, x.sub, x.tags), x }));
        const a = com_articles.map((x) => ({ kind: 'article', score: hits(asked, x.title, x.summary, x.tags || []), x }));
        return [...g, ...c, ...a].filter((r) => r.score > 0).sort((a1, b1) => b1.score - a1.score).slice(0, 5);
    }, [asked, guides, portal, com_articles]);
    const go = (t) => {
        const v = (t ?? q).trim();
        if (!v) return;
        setQ(v);
        setAsked(v);
    };
    return (
        <div className="space-y-3">
            <Card className="p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-violet-800">
                    <Sparkles className="h-4 w-4" /> {L('ওষুধ বা কাজ নিয়ে জিজ্ঞেস করুন', 'Ask about a medicine or a task')}
                </div>
                <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        go();
                    }}
                >
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('যেমন: Seclo কখন খাবে? / পার্শ্বপ্রতিক্রিয়া', 'e.g. When to take Seclo? / side effects')} aria-label={L('প্রশ্ন', 'Question')} />
                    <Button type="submit" aria-label={L('জিজ্ঞেস করুন', 'Ask')}>
                        <Search className="h-4 w-4" />
                    </Button>
                </form>
                {!asked && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {(SAMPLES[audience] || SAMPLES.staff).map((s) => (
                            <button key={s} type="button" onClick={() => go(s)} className="min-h-10 rounded-full px-3 text-xs ring-1 ring-line hover:bg-slate-50">
                                {s}
                            </button>
                        ))}
                    </div>
                )}
            </Card>

            {ans && !ans.notFound && (
                <Card className="space-y-3 p-3.5 text-sm">
                    {ans.warn.length > 0 && (
                        <div className="rounded-xl bg-amber-50 p-2.5 text-amber-950 ring-1 ring-amber-200">
                            {ans.warn.map((w) => (
                                <div key={w} className="flex gap-1.5">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {w}
                                </div>
                            ))}
                        </div>
                    )}
                    {ans.rows.map((r) => (
                        <div key={r.title + (r.g || '')}>
                            <div className="font-semibold">{r.title}</div>
                            {r.lines?.map((l) => <p key={l} className="text-muted">{l}</p>)}
                            {r.sections?.map((s) => (
                                <div key={s.t} className="mt-1.5">
                                    <div className="text-xs font-medium text-slate-600">{s.t}</div>
                                    <ul className="list-disc pl-5">
                                        {s.l.map((l) => <li key={l}>{l}</li>)}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    ))}
                    <p className="border-t border-line pt-2 text-xs text-muted">{ans.footer}</p>
                </Card>
            )}
            {ans?.notFound && !related.length && (
                <Card className="p-3.5 text-sm text-muted">
                    {L('এ নিয়ে এখনো কিছু পাইনি।', 'Nothing found on this yet.')} <Link to="/community" className="font-medium text-brand-700">{L('কমিউনিটিতে প্রশ্ন করুন', 'Ask the community')}</Link> {L('— যাচাই করা ডাক্তার / ফার্মাসিস্ট উত্তর দেন।', '— verified doctors / pharmacists answer.')}
                </Card>
            )}
            {related.length > 0 && (
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('সম্পর্কিত — পড়ুন বা শিখুন', 'Related — read or learn')}</div>
                    <div className="space-y-1.5">
                        {related.map(({ kind, x }) => {
                            const to = kind === 'guide' ? x.to : kind === 'article' ? `/community/articles/${x.id}` : null;
                            const body = (
                                <>
                                    {kind === 'course' ? <GraduationCap className="h-4 w-4 shrink-0 text-violet-700" /> : <BookOpen className="h-4 w-4 shrink-0 text-brand-700" />}
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium">{x.title}</span>
                                        <span className="block truncate text-xs text-muted">{kind === 'course' ? `${L('কোর্স', 'Course')} · ${kindLabel(x.kind)}${x.price ? ` · ${taka(x.price)}` : ''}` : kind === 'article' ? L(`লেখা · ${digits(x.readMin || 3)} মিনিট`, `Article · ${x.readMin || 3} min`) : x.text}</span>
                                    </span>
                                    <ChevronRight className="h-4 w-4 text-slate-400" />
                                </>
                            );
                            return to ? (
                                <Link key={kind + x.id + x.title} to={to} className="flex min-h-12 items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-line hover:bg-slate-50">
                                    {body}
                                </Link>
                            ) : (
                                <div key={kind + x.id} className="flex min-h-12 items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-line">
                                    {body}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

/** The central catalog for one portal. */
export function CourseMarket({ portal = 'pharmacy', canAssign = false }) {
    const { lx_enroll = {}, L } = useStore();
    const [f, setF] = useState('all');
    const [open, setOpen] = useState(null);
    const list = coursesFor(portal).filter((c) => (f === 'all' ? true : f === 'mine' ? !!lx_enroll[c.id] : f === 'free' ? c.kind === 'free' : f === 'live' ? c.kind === 'live' : ['paid', 'demo'].includes(c.kind)));
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
                {[
                    ['all', L('সব', 'All')],
                    ['free', L('ফ্রি', 'Free')],
                    ['paid', L('পেইড', 'Paid')],
                    ['live', L('লাইভ / সেমিনার', 'Live / seminar')],
                    ['mine', L('আমার কোর্স', 'My courses')],
                ].map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setF(k)} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', f === k ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                        {l}
                    </button>
                ))}
            </div>
            {!list.length && <EmptyState icon={GraduationCap} title={L('এখানে কোর্স নেই', 'No courses here')} text={L('অন্য ফিল্টার দেখুন।', 'Try another filter.')} compact />}
            <div className="grid gap-2 sm:grid-cols-2">
                {list.map((c) => (
                    <CourseCard key={c.id} c={c} me={lx_enroll[c.id]} onOpen={() => setOpen(c)} />
                ))}
            </div>
            <p className="text-[11px] text-muted">{L('কোর্স শেষে প্ল্যাটফর্মের সার্টিফিকেট — এটা সরকারি বা PCB-র স্বীকৃত সার্টিফিকেট নয়। কোর্স ও শিক্ষক নমুনা।', 'A platform certificate at the end — not a government or PCB-recognised certificate. Courses and teachers are samples.')}</p>
            {open && <CourseSheet c={open} canAssign={canAssign} onClose={() => setOpen(null)} />}
        </div>
    );
}

/** One course tile — the same in every portal and in the community Academy. */
function CourseCard({ c, me, onOpen }) {
    const { L } = useStore();
    const pct = me ? Math.min(100, Math.round(((me.done || 0) / c.lessons) * 100)) : 0;
    return (
        <button type="button" onClick={onOpen} className="text-left">
            <Card className="lift h-full p-3.5 hover:border-brand-500">
                <div className="flex items-start gap-2">
                    <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', c.kind === 'live' ? 'bg-rose-50 text-rose-700' : 'bg-violet-50 text-violet-700')}>{c.kind === 'live' ? <Radio className="h-5 w-5" /> : <GraduationCap className="h-5 w-5" />}</span>
                    <div className="min-w-0 flex-1">
                        <div className="font-semibold leading-snug">{c.title}</div>
                        <div className="text-xs text-muted">{c.by} · {c.byRole}</div>
                    </div>
                </div>
                <p className="mt-1.5 line-clamp-2 text-xs text-slate-700">{c.sub}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                    <Badge tone={c.kind === 'free' ? 'green' : c.kind === 'live' ? 'red' : 'violet'}>{kindLabel(c.kind)}</Badge>
                    {c.price > 0 && <b className="tabular-nums">{taka(c.price)}</b>}
                    <span className="text-muted">{L(`${digits(c.lessons)}টা ক্লাস`, `${c.lessons} classes`)}</span>
                    <span className="flex items-center gap-0.5 text-muted"><Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {digits(c.rating)}</span>
                    <span className="flex items-center gap-0.5 text-muted"><Users className="h-3 w-3" /> {digits(c.learners)}</span>
                    {c.live && <span className="text-rose-700">{fmtDate(c.live)} {fmtTime(c.live)}</span>}
                    {me && <Badge tone="brand">{c.kind === 'live' ? L('✓ নাম লেখা', '✓ Registered') : me.certAt ? L('✓ শেষ · সার্টিফিকেট', '✓ Done · certificate') : L(`${digits(pct)}% শেষ`, `${pct}% done`)}</Badge>}
                </div>
                {me && c.kind !== 'live' && !me.certAt && (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="progress-fill h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} /></div>
                )}
            </Card>
        </button>
    );
}

/**
 * Course page = details + the class list + the class itself (video/notes placeholder) + end quiz + certificate.
 * Free classes (free course / demo's first classes) open without joining; a paid course opens after the (demo) payment.
 */
function CourseSheet({ c, canAssign, onClose, learnerName }) {
    const { lx_enroll = {}, lx_assign = [], lx_lesson, lx_join, lx_giveStaff, stk_staff = [], session = {}, L } = useStore();
    const me = lx_enroll[c.id];
    const [pick, setPick] = useState([]);
    const [view, setView] = useState(null); // null | lesson index | 'quiz' | 'cert'
    const given = lx_assign.filter((a) => a.courseId === c.id);
    const staff = stk_staff.filter((u) => u.status !== 'inactive' && !given.some((g) => g.staffId === u.id) && !/owner/i.test(u.role || '') && u.name !== session.userName);
    const openLessons = me ? c.lessons : c.kind === 'demo' ? c.demoLessons || 1 : c.kind === 'free' ? c.lessons : 0;
    const done = Math.min(c.lessons, me?.done || 0);
    const pct = Math.round((done / c.lessons) * 100);
    const allDone = !!me && done >= c.lessons;
    const nextIdx = Math.min(done, c.lessons - 1);
    const joinLabel = c.kind === 'live' ? (c.price ? L(`${taka(c.price)} দিয়ে নাম লেখান`, `Register for ${taka(c.price)}`) : L('ফ্রি — নাম লেখান', 'Free — register')) : c.kind === 'free' ? L('ফ্রি — শুরু করুন', 'Free — start') : L(`bKash-এ ${taka(c.price)} দিয়ে শুরু (ডেমো)`, `Start with ${taka(c.price)} via bKash (demo)`);
    const footer = typeof view === 'number' ? (
        <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button variant="outline" size="lg" onClick={() => setView(null)}>{L('লিস্ট', 'List')}</Button>
            {me ? (
                <Button
                    size="lg"
                    onClick={() => {
                        lx_lesson(c.id, view);
                        if (view + 1 < c.lessons) setView(view + 1);
                        else setView(c.quiz ? 'quiz' : 'cert');
                    }}
                >
                    <CheckCircle2 className="h-5 w-5" /> {view + 1 < c.lessons ? L('শেষ ✓ — পরের ক্লাস', 'Done ✓ — next class') : c.quiz ? L('শেষ ✓ — কুইজ দিন', 'Done ✓ — take the quiz') : L('শেষ ✓ — সার্টিফিকেট', 'Done ✓ — certificate')}
                </Button>
            ) : (
                <Button size="lg" onClick={() => lx_join(c.id, { method: c.price ? 'bKash' : null })}>{joinLabel}</Button>
            )}
        </div>
    ) : view === 'quiz' || view === 'cert' ? (
        <Button variant="outline" size="lg" className="w-full" onClick={() => setView(null)}>{L('কোর্সের পাতায় ফিরুন', 'Back to the course')}</Button>
    ) : me ? (
        c.kind === 'live' ? (
            <Button size="lg" className="w-full" disabled>{L('✓ নাম লেখা হয়েছে — লাইভের আগে SMS', '✓ Registered — SMS before the live class')}</Button>
        ) : me.certAt ? (
            <Button size="lg" className="w-full" onClick={() => setView('cert')}><Award className="h-5 w-5" /> {L('সার্টিফিকেট দেখুন', 'View certificate')}</Button>
        ) : allDone && c.quiz ? (
            <Button size="lg" className="w-full" onClick={() => setView('quiz')}>{L('শেষ কুইজ দিন (৩টা প্রশ্ন)', 'Take the final quiz (3 questions)')}</Button>
        ) : (
            <Button size="lg" className="w-full" onClick={() => setView(nextIdx)}>
                <PlayCircle className="h-5 w-5" /> {done ? L(`চালিয়ে যান — ক্লাস ${digits(nextIdx + 1)}/${digits(c.lessons)}`, `Continue — class ${nextIdx + 1}/${c.lessons}`) : L('প্রথম ক্লাস শুরু করুন', 'Start the first class')}
            </Button>
        )
    ) : (
        <Button size="lg" className="w-full" onClick={() => lx_join(c.id, { method: c.price ? 'bKash' : null })}>{joinLabel}</Button>
    );
    return (
        <Drawer open onClose={onClose} title={c.title} subtitle={`${c.by} · ${c.byRole}`} footer={footer}>
            {typeof view === 'number' ? (
                <LessonView c={c} idx={view} locked={view >= openLessons} />
            ) : view === 'quiz' ? (
                <QuizView c={c} onPassed={() => setView('cert')} />
            ) : view === 'cert' ? (
                <Certificate c={c} at={me?.certAt} name={learnerName || session.userName} />
            ) : (
            <div className="space-y-4 text-sm">
                <p>{c.sub}</p>
                <div className="flex flex-wrap gap-1.5 text-xs">
                    <Badge tone={c.kind === 'free' ? 'green' : c.kind === 'live' ? 'red' : 'violet'}>{kindLabel(c.kind)}</Badge>
                    <Badge>{L(`${digits(c.lessons)}টা ক্লাস`, `${c.lessons} classes`)}{c.quiz ? L(' + কুইজ', ' + quiz') : ''}</Badge>
                    <Badge>{L('কার জন্য', 'For')}: {c.for.map((x) => L(FOR_BN[x], FOR_EN[x])).join(', ')}</Badge>
                    {c.live && <Badge tone="red">{L('লাইভ', 'Live')} {fmtDate(c.live)} {fmtTime(c.live)}</Badge>}
                </div>
                {me && c.kind !== 'live' && (
                    <div>
                        <div className="flex justify-between text-xs"><span>{L('অগ্রগতি', 'Progress')}</span><b className="tabular-nums">{digits(done)}/{digits(c.lessons)} {L('ক্লাস', 'classes')} · {digits(pct)}%</b></div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="progress-fill h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} /></div>
                    </div>
                )}
                <div>
                    <div className="mb-1 font-medium">{L('ক্লাসগুলো', 'Classes')} {c.kind !== 'live' && <span className="text-xs font-normal text-muted">{L('— চাপলে খুলবে', '— tap to open')}</span>}</div>
                    <ol className="space-y-1">
                        {c.outline.map((o, i) => (
                            <li key={o}>
                                <button type="button" disabled={c.kind === 'live'} onClick={() => setView(i)} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left hover:bg-slate-50 disabled:hover:bg-transparent">
                                    {me && i < done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : i < openLessons ? <PlayCircle className="h-4 w-4 shrink-0 text-brand-700" /> : <Lock className="h-4 w-4 shrink-0 text-slate-400" />}
                                    <span className={cx('min-w-0 flex-1', i < openLessons ? '' : 'text-muted')}>{digits(i + 1)}. {o}</span>
                                    {c.kind === 'demo' && !me && i < (c.demoLessons || 1) && <Badge tone="green">{L('ফ্রি', 'Free')}</Badge>}
                                </button>
                            </li>
                        ))}
                    </ol>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                    <Award className="h-4 w-4 text-amber-600" /> {L(`সব ক্লাস${c.quiz ? ' আর কুইজ' : ''} শেষ করলে প্ল্যাটফর্মের সার্টিফিকেট (সরকারি বা PCB স্বীকৃতি নয়)`, `Finish all classes${c.quiz ? ' and the quiz' : ''} for a platform certificate (not government or PCB recognised)`)}
                </div>
                {canAssign && (
                    <div className="rounded-xl border border-line p-3">
                        <div className="font-medium">{L('স্টাফকে দিন', 'Give to staff')}</div>
                        {given.length > 0 && <div className="mt-1 text-xs text-muted">{L('দেওয়া হয়েছে', 'Given to')}: {given.map((g) => `${g.name} (${digits(Math.round(((g.done || 0) / c.lessons) * 100))}%)`).join(', ')}</div>}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {staff.slice(0, 8).map((u) => (
                                <button key={u.id} type="button" onClick={() => setPick((p) => (p.includes(u.id) ? p.filter((x) => x !== u.id) : [...p, u.id]))} className={cx('min-h-10 rounded-full px-3 text-xs ring-1', pick.includes(u.id) ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line')}>
                                    {u.name}
                                </button>
                            ))}
                        </div>
                        <Button variant="outline" className="mt-2 w-full" disabled={!pick.length} onClick={() => (lx_giveStaff(c.id, staff.filter((u) => pick.includes(u.id))), setPick([]))}>
                            {pick.length ? `${L(`${digits(pick.length)} জনকে দিন`, `Give to ${pick.length}`)}${c.price ? ` · ${taka(c.price * pick.length)}` : ''}` : L('স্টাফ বাছুন', 'Pick staff')}
                        </Button>
                    </div>
                )}
            </div>
            )}
        </Drawer>
    );
}

/** One class: video area (placeholder in the demo) + what it covers. Real build: uploaded video / PDF / text per class. */
function LessonView({ c, idx, locked }) {
    const { L } = useStore();
    return (
        <div className="anim-rise space-y-3 text-sm">
            <div className="text-xs text-muted">{L('ক্লাস', 'Class')} {digits(idx + 1)} / {digits(c.lessons)}</div>
            <div className="font-semibold">{c.outline[idx]}</div>
            <div className="relative grid aspect-video place-items-center overflow-hidden rounded-2xl bg-slate-900 text-slate-200">
                {locked ? (
                    <div className="text-center">
                        <Lock className="mx-auto h-8 w-8" />
                        <div className="mt-1 text-xs">{L('কোর্স নিলে খুলবে', 'Opens after you join the course')}</div>
                    </div>
                ) : (
                    <div className="text-center">
                        <PlayCircle className="mx-auto h-12 w-12" />
                        <div className="mt-1 text-xs">{L('ভিডিও (নমুনা)', 'Video (sample)')} · {digits(Math.max(5, Math.round(c.mins / c.lessons)))} {L('মিনিট', 'min')}</div>
                    </div>
                )}
            </div>
            {!locked && (
                <div className="rounded-xl bg-slate-50 p-3 text-[13px] text-slate-700">
                    <div className="font-medium">{L('এই ক্লাসে', 'In this class')}</div>
                    <p className="mt-0.5">“{c.outline[idx]}” — {L(`${c.by} সহজ ভাষায় দেখিয়েছেন। ক্লাসের নোট PDF হিসেবে ডাউনলোড করা যায় (আসল অ্যাপে)।`, `${c.by} shows it in simple words. Class notes download as PDF (in the real app).`)}</p>
                </div>
            )}
        </div>
    );
}

/** End quiz (3 questions, 2 right = pass). Wrong answers show the right one so it is still learning. */
function QuizView({ c, onPassed }) {
    const { lx_quiz, L } = useStore();
    const [ans, setAns] = useState({});
    const [checked, setChecked] = useState(false);
    const score = c.quiz.filter((q, i) => ans[i] === q.ok).length;
    return (
        <div className="anim-rise space-y-3 text-sm">
            <div className="font-semibold">{L(`শেষ কুইজ — ${digits(c.quiz.length)}টার মধ্যে ${digits(Math.ceil(c.quiz.length * 0.66))}টা ঠিক হলে পাস`, `Final quiz — pass with ${Math.ceil(c.quiz.length * 0.66)} of ${c.quiz.length} right`)}</div>
            {c.quiz.map((q, i) => (
                <div key={q.q} className="rounded-xl border border-line p-3">
                    <div className="font-medium">{digits(i + 1)}. {q.q}</div>
                    <div className="mt-2 space-y-1.5">
                        {q.a.map((a, j) => {
                            const right = checked && j === q.ok;
                            const wrong = checked && ans[i] === j && j !== q.ok;
                            return (
                                <button key={a} type="button" disabled={checked} onClick={() => setAns((p) => ({ ...p, [i]: j }))} className={cx('flex min-h-11 w-full items-center rounded-xl px-3 text-left ring-1', right ? 'bg-emerald-50 ring-emerald-300' : wrong ? 'bg-rose-50 ring-rose-300' : ans[i] === j ? 'bg-brand-50 ring-brand-300' : 'ring-line hover:bg-slate-50')}>
                                    {a}
                                </button>
                            );
                        })}
                    </div>
                </div>
            ))}
            {!checked ? (
                <Button size="lg" className="w-full" disabled={Object.keys(ans).length < c.quiz.length} onClick={() => (setChecked(true), lx_quiz(c.id, score) && setTimeout(onPassed, 900))}>
                    {L('উত্তর মিলিয়ে দেখুন', 'Check answers')}
                </Button>
            ) : (
                <div className={cx('rounded-xl p-3 text-center font-semibold', score >= Math.ceil(c.quiz.length * 0.66) ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>
                    {digits(score)}/{digits(c.quiz.length)} {L('ঠিক', 'right')}
                    {score < Math.ceil(c.quiz.length * 0.66) && (
                        <Button variant="outline" className="mt-2 w-full" onClick={() => (setAns({}), setChecked(false))}>{L('আবার চেষ্টা করুন', 'Try again')}</Button>
                    )}
                </div>
            )}
        </div>
    );
}

/** Platform completion certificate — printable, with a code to verify. Never a government / PCB certificate. */
function Certificate({ c, at, name }) {
    const { L } = useStore();
    const code = `NKA-${c.id.replace('LX-', '')}-${String(at || '').slice(2, 10).replace(/-/g, '')}`;
    return (
        <div className="anim-rise space-y-3 text-sm">
            <div className="rx-paper rounded-2xl p-5 text-center ring-1 ring-brand-200">
                <span className="anim-success mx-auto grid h-12 w-12 place-items-center rounded-full bg-amber-100 text-amber-700"><Award className="h-7 w-7" /></span>
                <div className="mt-2 text-xs text-muted">NK Health Academy · {L('কোর্স শেষের সার্টিফিকেট', 'Course completion certificate')}</div>
                <div className="mt-2 text-lg font-semibold">{name || L('শিক্ষার্থী', 'Learner')}</div>
                <div className="text-xs text-muted">{L('সফলভাবে শেষ করেছেন', 'has successfully completed')}</div>
                <div className="mt-1 font-semibold text-brand-800">“{c.title}”</div>
                <div className="mt-2 text-xs text-muted">{c.by} · {at ? fmtDate(at) : ''}</div>
                <div className="mt-2 font-mono text-[11px] text-slate-600">{L('যাচাই কোড', 'Verify code')}: {code}</div>
            </div>
            <Button variant="outline" className="w-full" onClick={() => window.print()}>{L('প্রিন্ট / PDF সেভ', 'Print / save PDF')}</Button>
            <p className="text-[11px] text-muted">{L('এটা প্ল্যাটফর্মের নিজের সার্টিফিকেট — সরকারি, DGDA বা PCB স্বীকৃত সার্টিফিকেট নয়।', 'This is the platform’s own certificate — not recognised by the government, DGDA or PCB.')}</p>
        </div>
    );
}

/**
 * Small version (owner, 15/11): no self-serve course upload. Courses are made by NK with 2–3 trusted pharmacists /
 * doctors under a written agreement; a pharmacist / doctor who wants to teach leaves a request here → Admin → যাচাই
 * (identity + BMDC / PCB), then the team talks to them. Sales share is in that agreement, paid once a month.
 */
export function TeachCard({ defaultRole = 'ফার্মাসিস্ট' }) {
    const { lx_apply, session = {}, lx_apps = [], L } = useStore();
    const [open, setOpen] = useState(false);
    const [f, setF] = useState({ name: session.userName || '', phone: session.phone || '', role: defaultRole, reg: '', topic: '' });
    const set = (p) => setF((x) => ({ ...x, ...p }));
    const mine = lx_apps.filter((a) => a.phone === f.phone);
    return (
        <Card className="p-4">
            <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-700"><Presentation className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">{L('আমাদের সাথে কোর্স করাতে চান?', 'Want to teach a course with us?')}</div>
                    <p className="mt-0.5 text-sm text-slate-700">{L('এখন কোর্স বানাই আমরা আর কয়েকজন যাচাই করা ফার্মাসিস্ট ও ডাক্তার মিলে। আগ্রহী হলে জানান — পরিচয় যাচাইয়ের পর আমাদের টিম ফোন করবে। বিক্রির ভাগ লিখিত চুক্তিতে ঠিক হয়, মাসে একবার দেওয়া হয়।', 'For now we make courses with a few verified pharmacists and doctors. Tell us if you are interested — after an identity check our team will call. The sales share is set in a written agreement and paid once a month.')}</p>
                    {mine.length > 0 && <p className="mt-2 text-xs text-emerald-700">{L('✓ আপনার আগ্রহ জমা আছে — টিম যোগাযোগ করবে', '✓ Your interest is in — the team will contact you')}</p>}
                </div>
            </div>
            <Button className="mt-3 w-full" variant="outline" onClick={() => setOpen(true)}>{L('আগ্রহ জানান', 'Show interest')}</Button>
            {open && (
                <Drawer
                    open
                    onClose={() => setOpen(false)}
                    title={L('কোর্স করানোর আগ্রহ', 'Interest in teaching')}
                    footer={
                        <Button size="lg" className="w-full" disabled={!f.name.trim() || f.phone.replace(/\D/g, '').length !== 11 || !f.topic.trim()} onClick={() => (lx_apply({ ...f, kind: 'partner', price: 0 }), setOpen(false))}>
                            {L('জমা দিন', 'Submit')}
                        </Button>
                    }
                >
                    <div className="space-y-3">
                        <Field label={L('নাম', 'Name')}><Input value={f.name} onChange={(e) => set({ name: e.target.value })} /></Field>
                        <Field label={L('মোবাইল', 'Mobile')}><Input inputMode="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
                        <Field label={L('আপনি', 'You are')}>
                            <Select value={f.role} onChange={(e) => set({ role: e.target.value })} className="h-12">
                                {[['ফার্মাসিস্ট', 'Pharmacist'], ['ডাক্তার', 'Doctor'], ['প্রশিক্ষক', 'Trainer'], ['প্রতিষ্ঠান', 'Institution']].map(([r, en]) => <option key={r} value={r}>{L(r, en)}</option>)}
                            </Select>
                        </Field>
                        <Field label={L('BMDC / PCB নম্বর', 'BMDC / PCB number')} hint={L('পরিচয় যাচাইয়ের জন্য', 'For identity check')}><Input value={f.reg} onChange={(e) => set({ reg: e.target.value })} placeholder={L('যেমন PCB A-10442', 'e.g. PCB A-10442')} /></Field>
                        <Field label={L('কোন বিষয়ে শেখাতে চান', 'Topic you want to teach')}><Input value={f.topic} onChange={(e) => set({ topic: e.target.value })} placeholder={L('যেমন: ফার্মেসির হিসাব রাখা', 'e.g. Keeping pharmacy accounts')} /></Field>
                    </div>
                </Drawer>
            )}
        </Card>
    );
}

/**
 * Community → NK Health Academy (the main door; other portals show their own courses and link the same course page).
 * কোর্স: continue-where-you-stopped, search, categories, tiles · আমার কোর্স: progress + certificates · ওষুধ জানুন: AI ask box.
 */
export function AcademyHome({ learnerName }) {
    const { lx_enroll = {}, L } = useStore();
    const [tab, setTab] = useState('courses');
    const [cat, setCat] = useState('all');
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(null);
    const mine = LX_COURSES.filter((c) => lx_enroll[c.id]);
    const going = mine.filter((c) => c.kind !== 'live' && !lx_enroll[c.id].certAt);
    const qq = norm(q);
    const list = LX_COURSES.filter((c) => (cat === 'all' ? true : CATEGORIES.find((x) => x.key === cat)?.match(c))).filter((c) => !qq || norm(`${c.title} ${c.sub} ${c.tags.join(' ')} ${c.by}`).includes(qq));
    return (
        <div>
            <PageHeader title="NK Health Academy" en="Learn" subtitle={L('স্বাস্থ্য শিখুন — ছোট কোর্স, লাইভ ক্লাস, ওষুধের তথ্য। বেশিরভাগ কোর্স ফ্রি।', 'Learn health — short courses, live classes, medicine info. Most courses are free.')} />
            <Segmented
                className="mb-4"
                value={tab}
                onChange={setTab}
                options={[
                    { value: 'courses', label: L('কোর্স', 'Courses') },
                    { value: 'mine', label: `${L('আমার কোর্স', 'My courses')}${mine.length ? ` (${digits(mine.length)})` : ''}` },
                    { value: 'ask', label: L('ওষুধ জানুন', 'Medicine info') },
                ]}
            />
            {tab === 'courses' && (
                <div className="space-y-4">
                    {going.length > 0 && (
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('চালিয়ে যান', 'Continue')}</div>
                            <div className="grid gap-2 sm:grid-cols-2">
                                {going.slice(0, 2).map((c) => (
                                    <CourseCard key={c.id} c={c} me={lx_enroll[c.id]} onOpen={() => setOpen(c)} />
                                ))}
                            </div>
                        </div>
                    )}
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('কী শিখতে চান? যেমন ডায়াবেটিস, শিশু, স্টাফ', 'What do you want to learn? e.g. diabetes, children, staff')} className="pl-9" aria-label={L('কোর্স খুঁজুন', 'Search courses')} />
                    </div>
                    <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
                        {[{ key: 'all', bn: 'সব' }, ...CATEGORIES].map((x) => (
                            <button key={x.key} type="button" onClick={() => setCat(x.key)} className={cx('min-h-10 shrink-0 rounded-full px-3 text-sm ring-1', cat === x.key ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50')}>
                                {L(x.bn, CAT_EN[x.key] || x.bn)}
                            </button>
                        ))}
                    </div>
                    {!list.length && <EmptyState icon={GraduationCap} title={L('এমন কোর্স পাওয়া যায়নি', 'No such course found')} text={L('অন্য শব্দে খুঁজুন বা “সব” দেখুন।', 'Try other words or see “All”.')} compact />}
                    <div className="grid gap-2 sm:grid-cols-2">
                        {list.map((c) => (
                            <CourseCard key={c.id} c={c} me={lx_enroll[c.id]} onOpen={() => setOpen(c)} />
                        ))}
                    </div>
                    <p className="text-[11px] text-muted">{L('কোর্স আর শিক্ষক নমুনা। সার্টিফিকেট প্ল্যাটফর্মের নিজের — সরকারি বা PCB স্বীকৃত নয়।', 'Courses and teachers are samples. The certificate is the platform’s own — not government or PCB recognised.')}</p>
                    <TeachCard />
                </div>
            )}
            {tab === 'mine' && (
                <div className="space-y-2">
                    {!mine.length && <EmptyState icon={GraduationCap} title={L('এখনো কোনো কোর্স নেননি', 'No courses yet')} text={L('“কোর্স” থেকে একটা ফ্রি কোর্স শুরু করুন।', 'Start a free course from “Courses”.')} actionLabel={L('কোর্স দেখুন', 'See courses')} onAction={() => setTab('courses')} />}
                    <div className="grid gap-2 sm:grid-cols-2">
                        {mine.map((c) => (
                            <CourseCard key={c.id} c={c} me={lx_enroll[c.id]} onOpen={() => setOpen(c)} />
                        ))}
                    </div>
                </div>
            )}
            {tab === 'ask' && <AskBox audience="patient" portal="community" guides={PORTAL_GUIDES.community} />}
            {open && <CourseSheet c={open} learnerName={learnerName} onClose={() => setOpen(null)} />}
        </div>
    );
}

/** Full page used by doctor / patient / supplier / community. */
export default function LearnHub({ portal, audience, title, subtitle, teach = true, canAssign = false }) {
    const { L } = useStore();
    const [tab, setTab] = useState('ask');
    const total = coursesFor(portal).length;
    return (
        <div>
            <PageHeader title={title || L('শেখা ও সাহায্য', 'Learn & help')} en="Learn" subtitle={subtitle || L('ওষুধ নিয়ে AI-কে জিজ্ঞেস করুন, গাইড পড়ুন, কোর্স করুন', 'Ask AI about medicines, read guides, take courses')} />
            <Segmented
                className="mb-4 sm:max-w-md"
                value={tab}
                onChange={setTab}
                options={[
                    { value: 'ask', label: L('AI-কে জিজ্ঞেস', 'Ask AI') },
                    { value: 'courses', label: `${L('কোর্স', 'Courses')} (${digits(total)})` },
                ]}
            />
            {tab === 'ask' && <AskBox audience={audience} portal={portal} guides={PORTAL_GUIDES[portal] || []} />}
            {tab === 'courses' && (
                <div className="space-y-4">
                    <CourseMarket portal={portal} canAssign={canAssign} />
                    <Link to="/community/learn" className="flex min-h-12 items-center gap-2 rounded-xl bg-white px-3 text-sm ring-1 ring-line hover:bg-slate-50">
                        <GraduationCap className="h-4 w-4 text-violet-700" /> <span className="flex-1">{L('সব কোর্স — NK Health Academy (কমিউনিটি)', 'All courses — NK Health Academy (community)')}</span> <ChevronRight className="h-4 w-4 text-slate-400" />
                    </Link>
                    {teach && <TeachCard defaultRole={portal === 'doctor' ? 'ডাক্তার' : portal === 'supplier' ? 'প্রশিক্ষক' : 'ফার্মাসিস্ট'} />}
                </div>
            )}
        </div>
    );
}

export { LX_COURSES };
