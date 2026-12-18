// Phone-app layout: greeting bar + family switcher, content, fixed bottom tabs.
// Desktop: the app sits in a phone-width column with a side menu.

import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
    Sparkles, Bell, CalendarDays, ChevronDown, Home, FileText, Pill, AlarmClock, User, Stethoscope, HeartPulse, Users, Package, Hourglass, Check, ArrowLeft, Plus, LayoutGrid, FlaskConical, MessagesSquare, GraduationCap, Type,
} from 'lucide-react';
import { useStore } from '../../mock/store';
import { Popover, Button, EmptyState } from '../../ui/kit';
import { cx, lx } from '../../lib/format';
import { Avatar, ME, PtDrawer, bnDigits, greeting, usePatient } from './common';
import { patientFeed } from './notes';
import { firstDayOf } from '../../lib/firstDay';
import AiHost from '../../ui/ai/AiHost';
import { DoseAlert } from './DoseTime';
import { openAi } from '../../ui/ai/openAi';

// "বড় লেখা" — the SAME switch as the other portals (ui/AppShell.jsx): html.big-text (index.css, +12%) and the
// per-device pref 'care-ui-bigtext' ('1' / '0'), so turning it on here also holds in every portal on this phone.
const BIG_KEY = 'care-ui-bigtext';
const bigGet = () => {
    try {
        return localStorage.getItem(BIG_KEY) === '1';
    } catch {
        return false;
    }
};
const bigApply = (on) => {
    document.documentElement.style.fontSize = '';
    document.documentElement.classList.toggle('big-text', !!on);
    try {
        localStorage.setItem(BIG_KEY, on ? '1' : '0');
    } catch {
        /* private window — still works for this visit */
    }
};

/** "এইমাত্র" / "১২ মিনিট আগে" / "৩ ঘণ্টা আগে" / "গতকাল" / "৪ দিন আগে" */
function whenAgo(iso) {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (m < 1) return lx('এইমাত্র', 'Just now');
    if (m < 60) return lx(`${bnDigits(m)} মিনিট আগে`, `${bnDigits(m)} min ago`);
    const h = Math.round(m / 60);
    if (h < 24) return lx(`${bnDigits(h)} ঘণ্টা আগে`, `${bnDigits(h)} hours ago`);
    const d = Math.round(h / 24);
    return d === 1 ? lx('গতকাল', 'Yesterday') : lx(`${bnDigits(d)} দিন আগে`, `${bnDigits(d)} days ago`);
}

export const tabs = [
    { to: '/patient', label: 'Home', bn: 'হোম', icon: Home, match: (p) => p === '/patient' },
    { to: '/patient/rx', label: 'Prescriptions', bn: 'প্রেসক্রিপশন', icon: FileText, match: (p) => p.startsWith('/patient/rx') },
    // the health community sits in the middle, like a social app's main tab — nobody has to look for it
    { to: '/community?as=pt', label: 'Community', bn: 'কমিউনিটি', icon: MessagesSquare, match: () => false, center: true },
    { to: '/patient/medicines', label: 'Medicines', bn: 'ওষুধ', icon: Pill, match: (p) => ['/patient/medicines', '/patient/orders', '/patient/waiting'].some((x) => p.startsWith(x)) },
    { to: '/patient/me', label: 'Me', bn: 'আমি', icon: User, match: (p) => p.startsWith('/patient/me') || p.startsWith('/patient/family') },
];

export const moreLinks = [
    // reminders also show on the home card (next dose) — the full list lives here now
    { to: '/patient/reminders', bn: 'রিমাইন্ডার', label: 'Reminders', icon: AlarmClock },
    // the day page: medicine times, doctor, lab, refills — today / tomorrow / next 7 days (ui/DayPage.jsx)
    { to: '/patient/today', bn: 'আজ ও সামনের দিন', label: 'Day by day', icon: CalendarDays },
    { to: '/patient/doctors', bn: 'ডাক্তার ও AI', label: 'Doctors & AI', icon: Stethoscope },
    { to: '/patient/orders', bn: 'অর্ডার', label: 'Orders', icon: Package },
    { to: '/patient/waiting', bn: 'স্টকের অপেক্ষায়', label: 'Waiting for stock', icon: Hourglass },
    { to: '/patient/lab', bn: 'ল্যাব টেস্ট', label: 'Lab tests', icon: FlaskConical },
    { to: '/patient/records', bn: 'হেলথ রেকর্ড', label: 'Health records', icon: HeartPulse },
    { to: '/patient/family', bn: 'পরিবার', label: 'Family', icon: Users },
    { to: '/patient/learn', bn: 'স্বাস্থ্য শিখুন', label: 'Learn about health', icon: GraduationCap },
];

export default function PatientLayout() {
    const st = useStore();
    const { pat_ensureOwnRx, pat_ensureDemoOrder, pat_setMember, L } = st;
    const { me, members, active, doseList, relation, ids } = usePatient();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const [switcher, setSwitcher] = useState(false);
    const switchRef = useRef(null);
    const [bell, setBell] = useState(false);
    const [big, setBig] = useState(bigGet);
    useEffect(() => {
        document.documentElement.classList.toggle('big-text', big);
    }, [big]);
    const toggleBig = () => {
        bigApply(!big);
        setBig(!big);
    };

    useEffect(() => {
        pat_ensureOwnRx();
        pat_ensureDemoOrder();
    }, [pat_ensureOwnRx, pat_ensureDemoOrder]);

    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);

    const isHome = pathname === '/patient';
    const firstDay = firstDayOf(st); // a new patient's first day — their own name on top (lib/firstDay.js)

    // The bell: things to do now · questions · news (read/unread) — portals/patient/notes.js
    const feed = patientFeed(st, { me, members, ids, doseList });
    const closeBell = () => {
        setBell(false);
        st.pat_seenNotes(); // everything shown is read now
    };

    // Exactly ONE active item per menu: a "more" page (orders, family…) wins over the bottom tab that also covers it.
    const moreHit = moreLinks.find((l) => pathname.startsWith(l.to.split('?')[0]));
    const activeTab = tabs.find((t) => t.match(pathname))?.to;
    const sideActive = moreHit?.to || activeTab;
    const titleTab = moreHit || tabs.find((t) => t.to === activeTab);
    const title = titleTab && L(titleTab.bn, titleTab.label || titleTab.bn);

    return (
        <div className="min-h-screen bg-slate-200/70 lg:py-6" lang={L('bn', 'en')}>
            <h1 className="sr-only">{title || L('হোম', 'Home')} — NKPharmix {L('রোগী', 'Patient')}</h1>
            {/* lg+: two columns — side menu + a wider app column (pages switch to 2-column via container queries). */}
            <div className="lg:mx-auto lg:flex lg:max-w-[72rem] lg:items-start lg:gap-6 lg:px-6">
                {/* Desktop side menu */}
                <aside className="hidden w-60 shrink-0 lg:sticky lg:top-6 lg:block">
                    <Link to="/portals" className="mb-4 flex min-h-11 items-center gap-2 text-sm text-slate-500 hover:text-ink">
                        <LayoutGrid className="h-4 w-4" /> {L('সব পোর্টাল', 'All portals')}
                    </Link>
                    <nav aria-label={L('রোগী মেনু', 'Patient menu')} className="rounded-2xl bg-white p-2 shadow-sm">
                        <div className="px-3 py-2 text-xs font-semibold tracking-wide text-muted">{L('রোগীর অ্যাপ', 'Patient app')}</div>
                        {[...tabs, ...moreLinks].map((t) => {
                            const on = t.to === sideActive;
                            return (
                                <Link key={t.to} to={t.to} aria-current={on ? 'page' : undefined} className={cx('flex h-11 items-center gap-3 rounded-xl px-3 text-sm', on ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100')}>
                                    <t.icon className="h-[18px] w-[18px]" /> {L(t.bn, t.label || t.bn)}
                                </Link>
                            );
                        })}
                    </nav>
                    <p className="mt-4 px-2 text-xs leading-relaxed text-muted">{L('মোবাইল অ্যাপের মতো ডিজাইন — বেশিরভাগ রোগী Android ফোনে ব্যবহার করবেন।', 'Designed like a mobile app — most patients will use an Android phone.')}</p>
                </aside>

            <div className="relative mx-auto min-h-screen max-w-md bg-canvas lg:mx-0 lg:min-h-[calc(100vh-3rem)] lg:min-w-0 lg:max-w-none lg:flex-1 lg:overflow-hidden lg:rounded-[2rem] lg:shadow-2xl lg:ring-1 lg:ring-slate-300">
                {/* Top bar */}
                {/* Light "paper" top bar: calm, readable, the page title in book Bangla (Tiro) */}
                <header className="sticky top-0 z-30 border-b border-line/80 bg-canvas/90 px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)] text-ink backdrop-blur">
                    <div className="flex items-center gap-3">
                        {isHome && firstDay.show ? (
                            // first day (lib/firstDay.js): the new person's own name, no family switcher yet (nobody to switch to)
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                                <Avatar person={{ name: firstDay.name }} className="ring-2 ring-brand-100" />
                                <div className="min-w-0">
                                    <div className="text-xs text-muted">{greeting()}</div>
                                    <div className="truncate text-[17px] font-semibold">{firstDay.name}</div>
                                </div>
                            </div>
                        ) : isHome ? (
                            <button ref={switchRef} onClick={() => setSwitcher(true)} aria-expanded={switcher} className="press flex min-w-0 flex-1 items-center gap-3 text-left">
                                <Avatar person={active} className="ring-2 ring-brand-100" />
                                <div className="min-w-0">
                                    <div className="text-xs text-muted">{greeting()}{active.id !== ME && `, ${me.name.split(' ')[0]}`}</div>
                                    <div className="flex items-center gap-1 truncate text-[17px] font-semibold">
                                        {active.id === ME ? me.name : `${active.name} (${relation(active)})`}
                                        <ChevronDown className="h-4 w-4 shrink-0 opacity-80" />
                                    </div>
                                </div>
                            </button>
                        ) : (
                            <>
                                <button onClick={() => navigate(-1)} className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white ring-1 ring-line hover:bg-slate-50" aria-label={L('পেছনে', 'Back')}>
                                    <ArrowLeft className="h-5 w-5" />
                                </button>
                                <div className="font-display min-w-0 flex-1 truncate text-[1.35rem] leading-tight">{title}</div>
                                <button ref={switchRef} onClick={() => setSwitcher(true)} aria-expanded={switcher} aria-label={L('কার জন্য দেখছেন — বদলান', 'Switch family member')} className="press flex h-11 min-w-0 items-center gap-1.5 rounded-full bg-white pl-1 pr-2.5 text-sm ring-1 ring-line">
                                    <Avatar person={active} size="sm" />
                                    <span className="max-w-20 truncate">{active.id === ME ? L('আমি', 'Me') : active.name}</span>
                                    <ChevronDown className="h-4 w-4" />
                                </button>
                            </>
                        )}
                        {/* ✨ AI — knows this page (lib/ai/pages.js): "আমার ওষুধ" opens on my medicines / orders / which shop has it */}
                        <button onClick={() => openAi({ page: pathname })} className="press flex h-11 shrink-0 items-center gap-1 rounded-full bg-violet-50 px-3 text-sm font-medium text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100" aria-label={L('AI-কে জিজ্ঞেস করুন', 'Ask AI')} title={L('AI-কে জিজ্ঞেস করুন', 'Ask AI')}>
                            <Sparkles className="h-5 w-5" /> <span className="hidden sm:inline">AI</span>
                        </button>
                        {/* elderly parents: one tap → all text 12% bigger (same switch as the other portals) */}
                        <button onClick={toggleBig} aria-pressed={big} title={big ? L('সাধারণ লেখা', 'Normal text') : L('বড় লেখা', 'Big text')} aria-label={big ? L('সাধারণ লেখা', 'Normal text') : L('বড় লেখা', 'Big text')} className={cx('press grid h-11 w-11 shrink-0 place-items-center rounded-full ring-1 hover:bg-slate-50', big ? 'bg-brand-50 text-brand-800 ring-brand-300' : 'bg-white ring-line')}>
                            <Type className="h-5 w-5" />
                        </button>
                        <button onClick={() => setBell(true)} className="press relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white ring-1 ring-line hover:bg-slate-50" aria-label={L(`নোটিফিকেশন${feed.count ? ` (${bnDigits(feed.count)}টি নতুন)` : ''}`, 'Notifications')}>
                            <Bell className="h-5 w-5" />
                            {feed.count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-canvas">{L(bnDigits(feed.count), feed.count)}</span>}
                        </button>
                    </div>
                </header>

                <DoseAlert />
                <main className="px-4 pb-28 pt-4 lg:px-6 lg:pb-8">
                    <div key={pathname} className="anim-rise">
                        <Outlet />
                    </div>
                </main>

                {/* Bottom tab bar (phones/tablets — desktop uses the side menu) */}
                <nav aria-label={L('প্রধান মেনু', 'Main menu')} className="pb-safe fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md border-t border-line bg-white/95 backdrop-blur lg:hidden">
                    <div className="grid grid-cols-5">
                        {tabs.map((t) => {
                            const on = t.to === activeTab;
                            if (t.center)
                                return (
                                    <Link key={t.to} to={t.to} className="flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-brand-700">
                                        <span className="-mt-5 grid h-12 w-12 place-items-center rounded-full bg-brand-700 text-white shadow-lg ring-4 ring-white">
                                            <t.icon className="h-6 w-6" />
                                        </span>
                                        {L(t.bn, t.label)}
                                    </Link>
                                );
                            return (
                                <Link key={t.to} to={t.to} aria-current={on ? 'page' : undefined} className={cx('flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium', on ? 'text-brand-700' : 'text-slate-500')}>
                                    <span className={cx('grid h-7 w-12 place-items-center rounded-full transition', on && 'bg-brand-50')}>
                                        <t.icon className="h-5 w-5" strokeWidth={on ? 2.4 : 2} />
                                    </span>
                                    {L(t.bn, t.label)}
                                </Link>
                            );
                        })}
                    </div>
                </nav>
            </div>
            </div>

            {/* Family switcher — a pick-one list, anchored to whichever header button opened it */}
            <Popover open={switcher} onOpenChange={setSwitcher} anchor={switchRef} title={L('কার জন্য দেখছেন?', 'Who are you viewing for?')} width={320} sheetMaxH="70vh">
                <div className="space-y-2">
                    {members.map((m) => (
                        <button
                            key={m.id}
                            onClick={() => {
                                pat_setMember(m.id);
                                setSwitcher(false);
                            }}
                            aria-pressed={active.id === m.id}
                            className={cx('flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1', active.id === m.id ? 'bg-brand-50 ring-brand-500' : 'ring-line')}
                        >
                            <Avatar person={m} />
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{m.name}</div>
                                <div className="text-sm text-muted">
                                    {relation(m)} · {L(`${bnDigits(m.age)} বছর`, `${bnDigits(m.age)} years`)}{m.chronic?.length ? ` · ${m.chronic.join(', ')}` : ''}
                                </div>
                            </div>
                            {active.id === m.id && <Check className="h-5 w-5 text-brand-700" />}
                        </button>
                    ))}
                    <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                            setSwitcher(false);
                            navigate('/patient/family?add=1');
                        }}
                    >
                        <Plus className="h-4 w-4" /> {L('সদস্য যোগ করুন', 'Add a member')}
                    </Button>
                    <p className="pt-1 text-center text-xs text-muted">{L(`${bnDigits(ids.length)} জন সদস্য — প্রত্যেকের প্রেসক্রিপশন, রিমাইন্ডার ও টিকা আলাদা`, `${bnDigits(ids.length)} members — each has their own prescriptions, reminders and vaccines`)}</p>
                </div>
            </Popover>

            {/* Notifications */}
            <AiHost home="/patient" />
            <PtDrawer open={bell} onClose={closeBell} title={L('নোটিফিকেশন', 'Notifications')} subtitle={feed.count ? L(`${bnDigits(feed.count)}টি নতুন`, `${bnDigits(feed.count)} new`) : undefined}>
                {!feed.now.length && !feed.offers.length && !feed.news.length ? (
                    <EmptyState icon={Bell} tone="slate" title={L('নতুন কিছু নেই', 'Nothing new')} text={L('ওষুধের সময়, সিরিয়াল, অর্ডার বা রিপোর্ট এলে এখানে জানাবো।', 'We will tell you here about medicine times, serials, orders or reports.')} />
                ) : (
                    <div className="space-y-4">
                        {(feed.now.length > 0 || feed.offers.length > 0) && (
                            <section className="space-y-2">
                                <div className="text-xs font-semibold text-muted">{L('এখন করুন', 'Do now')}</div>
                                {feed.offers.map((o) => (
                                    <div key={o.id} className="rounded-xl border border-brand-200 bg-brand-50/60 p-3 text-sm">
                                        {o.text}
                                        <div className="mt-2 flex gap-2">
                                            <Button size="sm" onClick={() => st.pat_keepInFamily(o.pid, ME)}>
                                                <Users className="h-4 w-4" /> {L('পরিবারে রাখুন', 'Keep in family')}
                                            </Button>
                                            <Button size="sm" variant="ghost" onClick={() => st.pat_skipFamilyOffer(o.pid)}>
                                                {L('না', 'No')}
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                                {feed.now.map((n) => (
                                    <button key={n.id} onClick={() => (closeBell(), navigate(n.to))} className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line p-3 text-left text-sm active:bg-slate-50">
                                        <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', { amber: 'bg-amber-500', green: 'bg-emerald-500', brand: 'bg-brand-600', blue: 'bg-sky-500' }[n.tone])} />
                                        {n.text}
                                    </button>
                                ))}
                            </section>
                        )}
                        {feed.news.length > 0 && (
                            <section className="space-y-2">
                                <div className="text-xs font-semibold text-muted">{L('খবর · গত ৭ দিন', 'News · last 7 days')}</div>
                                {feed.news.map((n) => (
                                    <button key={n.id} onClick={() => (closeBell(), navigate(n.to))} className={cx('flex min-h-12 w-full items-start gap-3 rounded-xl border p-3 text-left text-sm active:bg-slate-50', n.unread ? 'border-brand-200 bg-white' : 'border-line bg-slate-50/60 text-slate-600')}>
                                        <span className={cx('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', n.unread ? 'bg-rose-500' : 'bg-slate-300')} aria-label={n.unread ? L('নতুন', 'New') : L('পড়া হয়েছে', 'Read')} />
                                        <span className="min-w-0 flex-1">
                                            <span className="mb-0.5 block text-[11px] text-muted">
                                                {n.tag} · {whenAgo(n.at)}
                                            </span>
                                            {n.text}
                                        </span>
                                    </button>
                                ))}
                            </section>
                        )}
                    </div>
                )}
            </PtDrawer>
        </div>
    );
}
