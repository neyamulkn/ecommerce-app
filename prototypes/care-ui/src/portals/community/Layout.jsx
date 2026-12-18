// Native-app shell for the Health Community: top bar, 5 bottom tabs, floating "+" for one-thumb posting.
// Desktop: centred column with a left navigation panel and a right "around you" panel.

import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
    Home, HelpCircle, Search, Users, UserRound, Plus, Bell, ArrowLeft, Droplet, Siren, CalendarDays, BookOpenCheck, LayoutGrid, Check, ChevronRight, HeartHandshake, BarChart3, ShieldCheck, Trophy, GraduationCap,
} from 'lucide-react';
import { Drawer } from '../../ui/kit';
import { cx } from '../../lib/format';
import { C, IDENTITIES, identityFromParam, who, ago, bn, dateBn, until } from './lib';
import { ComposerCtx, useCom, Avatar, TopContributors } from './ui';
import Composer from './Composer';

export const TABS = [
    { to: C, label: 'ফিড', icon: Home, end: true },
    { to: `${C}/qa`, label: 'প্রশ্নোত্তর', icon: HelpCircle },
    { to: `${C}/find`, label: 'খুঁজুন', icon: Search },
    { to: `${C}/groups`, label: 'গ্রুপ', icon: Users },
    { to: `${C}/me`, label: 'আমি', icon: UserRound },
];

export const HELP_LINKS = [
    { to: `${C}/blood`, label: 'রক্ত ও জরুরি সাহায্য', icon: Droplet, tone: 'bg-rose-50 text-rose-600' },
    { to: `${C}/alerts`, label: 'এলাকার স্বাস্থ্য সতর্কতা', icon: Siren, tone: 'bg-amber-50 text-amber-700' },
    { to: `${C}/events`, label: 'ক্যাম্প ও ইভেন্ট', icon: CalendarDays, tone: 'bg-sky-50 text-sky-700' },
    { to: `${C}/articles`, label: 'ডাক্তার-যাচাইকৃত লেখা', icon: BookOpenCheck, tone: 'bg-emerald-50 text-emerald-700' },
    // Course marketplace for everyone (free / paid / live seminars) + "কোর্স করান" for doctors / pharmacists / trainers.
    { to: `${C}/learn`, label: 'কোর্স ও শেখা', icon: GraduationCap, tone: 'bg-violet-50 text-violet-700' },
    { to: `${C}/circles`, label: 'Care Circle', icon: HeartHandshake, tone: 'bg-pink-50 text-pink-600' },
    { to: `${C}/demand`, label: 'এলাকার চাহিদা', icon: BarChart3, tone: 'bg-indigo-50 text-indigo-700' },
    { to: `${C}/safety`, label: 'নিরাপত্তা', icon: ShieldCheck, tone: 'bg-teal-50 text-teal-700' },
    { to: `${C}/top`, label: 'সেরা অবদানকারী', icon: Trophy, tone: 'bg-amber-50 text-amber-700' },
];

const cityOf = (a = '') => (a.includes('Rangpur') ? 'Rangpur' : a.includes('Chattogram') ? 'Chattogram' : 'Dhaka');
const sameCity = (a, b) => cityOf(a) === cityOf(b) && (cityOf(a) !== 'Dhaka' || /Mirpur|Pallabi|Kazipara/.test(a) === /Mirpur|Pallabi|Kazipara/.test(b));

/** Notifications derived from live state for the current identity. */
function useNotes() {
    const { st, key, me } = useCom();
    return useMemo(() => {
        const out = [];
        for (const p of st.com_posts) {
            if (p.author !== key) {
                const mineAccepted = p.replies.find((r) => r.author === key && r.accepted);
                if (mineAccepted) out.push({ id: `acc-${p.id}`, at: mineAccepted.at, text: `আপনার উত্তরে কাজ হয়েছে: "${p.title}"`, to: `${C}/post/${p.id}`, tone: 'bg-emerald-500' });
                continue;
            }
            if (p.status === 'removed') continue;
            for (const r of p.replies.filter((x) => x.author !== key)) out.push({ id: r.id, at: r.at, text: `${who(r.author, st).name} উত্তর দিয়েছেন: "${p.title}"`, to: `${C}/post/${p.id}`, tone: 'bg-sky-500' });
            if (p.helpful.length) out.push({ id: `h-${p.id}`, at: p.at, text: `${bn(p.helpful.length)} জন আপনার পোস্টকে Helpful বলেছেন`, to: `${C}/post/${p.id}`, tone: 'bg-rose-500' });
        }
        for (const a of st.com_alerts.filter((x) => x.status === 'approved' && sameCity(x.area, me.area))) out.push({ id: a.id, at: a.at, text: `সতর্কতা: ${a.title}`, to: `${C}/alerts`, tone: 'bg-amber-500' });
        const donor = st.com_donors.find((d) => d.key === key);
        if (donor) for (const b of st.com_blood.filter((x) => x.status === 'open' && x.group === donor.group)) out.push({ id: b.id, at: b.at, text: `${b.group} রক্ত দরকার — ${b.hospital}`, to: `${C}/blood`, tone: 'bg-rose-600' });
        for (const e of st.com_events.filter((x) => x.going.includes(key))) out.push({ id: e.id, at: new Date().toISOString(), text: `আপনি যাচ্ছেন: ${e.title} · ${dateBn(e.date)}`, to: `${C}/events`, tone: 'bg-brand-600' });
        return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15);
    }, [st, key, me.area]);
}

function IdentitySheet({ open, onClose }) {
    const { st, key } = useCom();
    const groups = [...new Set(IDENTITIES.map((i) => i.group))];
    return (
        <Drawer open={open} onClose={onClose} title="আপনি কে হিসেবে আছেন?">
            <p className="mb-3 text-sm text-muted">ডেমো: আসল অ্যাপে লগইন করা অ্যাকাউন্টই পরিচয়। পোর্টাল থেকে এলে নিজে থেকেই বসে যায়।</p>
            <div className="space-y-4">
                {groups.map((g) => (
                    <div key={g}>
                        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{g}</div>
                        <div className="space-y-1.5">
                            {IDENTITIES.filter((i) => i.group === g).map((i) => {
                                const p = who(i.key, st);
                                return (
                                    <button
                                        key={i.key}
                                        onClick={() => { st.com_setMe(i.key, true); st.notify(`এখন ${p.name} হিসেবে আছেন`); onClose(); }}
                                        className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left ring-1', key === i.key ? 'bg-brand-50 ring-brand-400' : 'bg-white ring-line')}
                                    >
                                        <Avatar p={p} />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-medium">{p.name}</span>
                                            <span className="block truncate text-xs text-muted">{p.badge} · {p.area}</span>
                                        </span>
                                        {key === i.key && <Check className="h-5 w-5 text-brand-700" />}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
        </Drawer>
    );
}

function SidePanel() {
    const { st, me } = useCom();
    const alert = st.com_alerts.find((a) => a.status === 'approved' && sameCity(a.area, me.area)) || st.com_alerts.find((a) => a.status === 'approved');
    const blood = st.com_blood.filter((b) => b.status === 'open').slice(0, 2);
    const events = [...st.com_events].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
    return (
        <div className="space-y-4">
            {alert && (
                <Link to={`${C}/alerts`} className="block rounded-3xl bg-amber-50 p-4 ring-1 ring-amber-200">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800"><Siren className="h-4 w-4" /> এলাকার সতর্কতা · {alert.area}</div>
                    <div className="mt-1 font-semibold text-amber-950">{alert.title}</div>
                    <p className="mt-1 line-clamp-3 text-sm text-amber-900">{alert.body}</p>
                </Link>
            )}
            {blood.length > 0 && (
                <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
                    <div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold">রক্ত দরকার</span><Link to={`${C}/blood`} className="text-xs font-medium text-brand-700">সব</Link></div>
                    {blood.map((b) => (
                        <Link key={b.id} to={`${C}/blood`} className="flex items-center gap-3 py-2">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-rose-600 text-sm font-bold text-white">{b.group}</span>
                            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{b.hospital}</span><span className="block text-xs text-rose-700">{until(b.needBy)} · {bn(b.bags)} ব্যাগ</span></span>
                        </Link>
                    ))}
                </div>
            )}
            <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
                <div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold">সামনের ক্যাম্প ও ইভেন্ট</span><Link to={`${C}/events`} className="text-xs font-medium text-brand-700">সব</Link></div>
                {events.map((e) => (
                    <Link key={e.id} to={`${C}/events`} className="block py-1.5">
                        <div className="truncate text-sm font-medium">{e.title}</div>
                        <div className="text-xs text-muted">{dateBn(e.date)} · {e.area}</div>
                    </Link>
                ))}
            </div>
            <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
                <div className="mb-3 flex items-center justify-between"><span className="text-sm font-semibold">এই মাসের সেরা অবদানকারী</span><Link to={`${C}/top`} className="text-xs font-medium text-brand-700">সব</Link></div>
                <TopContributors />
            </div>
            <p className="px-2 text-[11px] leading-relaxed text-muted">কমিউনিটির পরামর্শ সাধারণ তথ্য — চিকিৎসার সিদ্ধান্ত ডাক্তারের সাথে নিন। জরুরি হলে ৯৯৯।</p>
        </div>
    );
}

export default function CommunityLayout() {
    const { st, me, key } = useCom();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const [composer, setComposer] = useState(null); // preset object when open
    const [idOpen, setIdOpen] = useState(false);
    const [bell, setBell] = useState(false);
    const [seen, setSeen] = useState(0);
    const notes = useNotes();
    const unseen = Math.max(0, notes.length - seen);

    // Arriving from a portal menu: /community?as=doc → act as that account.
    const as = params.get('as');
    useEffect(() => {
        if (!as) return;
        const k = identityFromParam(as, st);
        if (k && k !== st.com_me) {
            st.com_setMe(k, true);
            st.notify(`কমিউনিটিতে স্বাগতম — ${who(k, st).name}`);
        }
        setParams((p) => { const n = new URLSearchParams(p); n.delete('as'); return n; }, { replace: true });
    }, [as]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);

    const { com_migrate } = st;
    useEffect(() => {
        com_migrate();
    }, [com_migrate]);

    const ctx = useMemo(() => ({ compose: (preset = {}) => setComposer(preset) }), []);
    const isRoot = TABS.some((t) => t.to === pathname);
    const back = IDENTITIES.find((i) => i.key === key)?.back || '/';
    const showFab = !pathname.startsWith(`${C}/post/`);
    const title =
        pathname === C
            ? 'স্বাস্থ্য কমিউনিটি'
            : pathname.startsWith(`${C}/u/`)
            ? 'প্রোফাইল'
            : TABS.find((t) => t.to !== C && pathname.startsWith(t.to))?.label || HELP_LINKS.find((h) => pathname.startsWith(h.to))?.label || 'আলোচনা';

    return (
        <ComposerCtx.Provider value={ctx}>
            <div className="min-h-screen bg-canvas" lang="bn">
                <h1 className="sr-only">{title} — NK Health</h1>
                <div className="mx-auto flex max-w-[1200px] justify-center gap-6 lg:px-6">
                    {/* Left nav (desktop) */}
                    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col py-6 lg:flex">
                        <Link to={C} className="mb-6 flex items-center gap-2.5 px-2">
                            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-800 text-lg text-white">✚</span>
                            <span><span className="block text-[15px] font-bold leading-tight">NK Health</span><span className="block text-xs text-muted">স্বাস্থ্য কমিউনিটি</span></span>
                        </Link>
                        <nav className="space-y-1">
                            {TABS.map((t) => (
                                <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => cx('flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-medium', isActive ? 'bg-white text-brand-800 shadow-sm ring-1 ring-line' : 'text-slate-600 hover:bg-white/70')}>
                                    <t.icon className="h-5 w-5" /> {t.label}
                                </NavLink>
                            ))}
                        </nav>
                        <button onClick={() => setComposer({})} className="mt-4 flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-700 font-semibold text-white shadow-sm hover:bg-brand-800">
                            <Plus className="h-5 w-5" /> নতুন পোস্ট
                        </button>
                        <div className="mt-6 space-y-1">
                            {HELP_LINKS.map((h) => (
                                <NavLink key={h.to} to={h.to} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm', isActive ? 'bg-white font-medium' : 'text-slate-600 hover:bg-white/70')}>
                                    <span className={cx('grid h-7 w-7 place-items-center rounded-lg', h.tone)}><h.icon className="h-4 w-4" /></span> {h.label}
                                </NavLink>
                            ))}
                        </div>
                        <div className="mt-auto space-y-2">
                            <button onClick={() => setIdOpen(true)} className="flex w-full items-center gap-2.5 rounded-2xl bg-white p-2.5 text-left ring-1 ring-line">
                                <Avatar p={me} size="sm" />
                                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{me.name}</span><span className="block truncate text-[11px] text-muted">{me.badge}</span></span>
                                <ChevronRight className="h-4 w-4 text-slate-400" />
                            </button>
                            <Link to={back} className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-xs text-muted hover:bg-white/70 hover:text-ink"><LayoutGrid className="h-4 w-4" /> পোর্টালে ফিরুন</Link>
                        </div>
                    </aside>

                    {/* Main column */}
                    <div className="relative min-h-screen w-full max-w-[640px] min-w-0">
                        <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/90 px-4 pb-2.5 pt-[max(env(safe-area-inset-top),10px)] backdrop-blur">
                            <div className="flex items-center gap-2">
                                {isRoot ? (
                                    <Link to={back} className="grid h-11 w-11 place-items-center rounded-full text-slate-600 hover:bg-white lg:hidden" aria-label="পোর্টালে ফিরুন">
                                        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white">✚</span>
                                    </Link>
                                ) : (
                                    <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(C))} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white" aria-label="ফিরে যান">
                                        <ArrowLeft className="h-5 w-5" />
                                    </button>
                                )}
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-[17px] font-bold leading-tight">{title}</div>
                                    {/* who I am posting as — the avatar button on the right (44px) opens the switcher */}
                                    <div className="mt-0.5 flex min-w-0 max-w-full items-center gap-1.5 text-xs text-muted">
                                        <span className="min-w-0 truncate">{me.name}</span>
                                        {me.badge && (
                                            <span className={cx('shrink-0 rounded-full px-1.5 py-px text-[10px] font-medium leading-4', me.verified && me.kind !== 'patient' ? 'bg-brand-50 text-brand-800' : 'bg-slate-100 text-slate-600')}>
                                                {me.badge}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <button type="button" onClick={() => { setBell(true); setSeen(notes.length); }} className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white" aria-label={unseen > 0 ? `নোটিফিকেশন — ${bn(unseen)}টি নতুন` : 'নোটিফিকেশন'}>
                                    <Bell className="h-5 w-5" />
                                    {unseen > 0 && <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{bn(unseen)}</span>}
                                </button>
                                <button type="button" onClick={() => setIdOpen(true)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white" aria-label={`পরিচয় বদলান — এখন ${me.name}`}>
                                    <span className="rounded-full ring-2 ring-white"><Avatar p={me} size="sm" /></span>
                                </button>
                            </div>
                        </header>

                        <main className="px-4 pb-32 pt-3 lg:pb-12">
                            <Outlet />
                        </main>

                        {showFab && (
                            <button
                                data-fab
                                onClick={() => setComposer({})}
                                className="fixed bottom-[84px] right-4 z-40 grid h-14 w-14 place-items-center rounded-2xl bg-brand-700 text-white shadow-lg shadow-brand-900/30 active:scale-95 lg:hidden"
                                aria-label="নতুন পোস্ট"
                            >
                                <Plus className="h-7 w-7" />
                            </button>
                        )}

                        <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur lg:hidden">
                            <div className="mx-auto grid max-w-[640px] grid-cols-5">
                                {TABS.map((t) => (
                                    <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => cx('flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium', isActive ? 'text-brand-700' : 'text-slate-500')}>
                                        {({ isActive }) => (
                                            <>
                                                <span className={cx('grid h-7 w-14 place-items-center rounded-full transition', isActive && 'bg-brand-50')}>
                                                    <t.icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.4 : 2} />
                                                </span>
                                                {t.label}
                                            </>
                                        )}
                                    </NavLink>
                                ))}
                            </div>
                        </nav>
                    </div>

                    {/* Right panel (desktop) */}
                    <aside className="sticky top-0 hidden h-screen w-[300px] shrink-0 overflow-y-auto py-6 xl:block">
                        <SidePanel />
                    </aside>
                </div>

                <Composer open={!!composer} preset={composer} onClose={() => setComposer(null)} />
                <IdentitySheet open={idOpen} onClose={() => setIdOpen(false)} />
                <Drawer open={bell} onClose={() => setBell(false)} title="নোটিফিকেশন" subtitle={notes.length ? `${bn(notes.length)}টি খবর` : undefined}>
                    {notes.length === 0 ? (
                        <div className="py-10 text-center">
                            <Bell className="mx-auto h-10 w-10 text-slate-300" />
                            <div className="mt-2 font-medium">এখনো কিছু নেই</div>
                            <p className="mt-1 text-sm text-muted">প্রশ্ন করলে বা উত্তর দিলে এখানে জানাবো</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {notes.map((n) => (
                                <button key={n.id} onClick={() => { setBell(false); navigate(n.to); }} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line p-3 text-left text-sm active:bg-slate-50">
                                    <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', n.tone)} />
                                    <span className="flex-1">{n.text}<span className="block text-xs text-muted">{ago(n.at)}</span></span>
                                </button>
                            ))}
                        </div>
                    )}
                </Drawer>
            </div>
        </ComposerCtx.Provider>
    );
}

export { SidePanel };
