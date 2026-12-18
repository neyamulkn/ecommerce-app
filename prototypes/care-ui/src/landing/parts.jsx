// Owner: Agent L. Shared building blocks for the public landing (/) and role pages (/for/:role).

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartPulse, Languages, LogIn, ChevronDown, ArrowRight, Download, Smartphone, Check, Store, Stethoscope, Truck, LayoutGrid, Phone, Mail, CircleCheck, Compass, Facebook, Youtube, Linkedin } from 'lucide-react';
import { qrMatrix } from '../lib/qr';
import { useStore } from '../mock/store';
import { Menu } from '../ui/kit';
import { ThemeCycle } from '../ui/ThemePicker';
import { cx } from '../lib/format';
import { BRAND, ROLES, INSTALL } from './content';

/** t([bn, en]) → text in the current language. */
export function useT() {
    const st = useStore();
    const t = (p) => (Array.isArray(p) ? st.L(p[0], p[1]) : p);
    const bnNum = (v) => (st.lang === 'en' ? String(v) : String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]));
    return { ...st, t, bnNum, en: st.lang === 'en' };
}

/* ---------- install prompt (same approach as AppShell; its handler is not exported) ---------- */

let deferredInstall = null;
if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstall = e;
        window.dispatchEvent(new Event('landing-install-ready'));
    });
}

function useInstall() {
    const [ready, setReady] = useState(!!deferredInstall);
    const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches;
    useEffect(() => {
        const on = () => setReady(true);
        window.addEventListener('landing-install-ready', on);
        window.addEventListener('care-install-ready', on);
        return () => {
            window.removeEventListener('landing-install-ready', on);
            window.removeEventListener('care-install-ready', on);
        };
    }, []);
    const install = async () => {
        if (!deferredInstall) return false;
        deferredInstall.prompt();
        await deferredInstall.userChoice.catch(() => null);
        deferredInstall = null;
        setReady(false);
        return true;
    };
    return { ready, standalone, install };
}

/* ---------- layout ---------- */

export function Logo({ small }) {
    return (
        <Link to="/" className="flex min-h-11 items-center gap-2" aria-label={BRAND.name}>
            <span className={cx('grid place-items-center rounded-xl bg-brand-700 text-white shadow-sm', small ? 'h-9 w-9' : 'h-10 w-10')}>
                <HeartPulse className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-ink">{BRAND.name}</span>
        </Link>
    );
}

const LOGIN_TARGETS = [
    { icon: Store, label: ['ফার্মেসি', 'Pharmacy'], hint: ['মালিক · স্টাফ — ফোন + OTP', 'Owner · staff — phone + OTP'], to: '/login' },
    { icon: HeartPulse, label: ['রোগী / পরিবার', 'Patient / family'], hint: ['প্রেসক্রিপশন, রিমাইন্ডার', 'Prescriptions, reminders'], to: '/patient' },
    { icon: Stethoscope, label: ['ডাক্তার / পল্লী চিকিৎসক', 'Doctor / rural provider'], hint: ['Rx, সিরিয়াল, ফলো-আপ', 'Rx, serials, follow-up'], to: '/doctor' },
    { icon: Truck, label: ['সাপ্লায়ার / কোম্পানি', 'Supplier / company'], hint: ['অর্ডার, চাহিদা, বাকি', 'Orders, demand, dues'], to: '/supplier' },
];

/** "Which account?" = pick one from a short list → Menu under the লগইন button (phone: small bottom sheet). */
function LoginMenu() {
    const { t, L } = useT();
    return (
        <Menu
            title={L('কোন অ্যাকাউন্টে ঢুকবেন?', 'Which account?')}
            width={300}
            items={LOGIN_TARGETS.map((x) => ({ key: x.to, icon: x.icon, label: t(x.label), hint: t(x.hint), to: x.to }))}
            footer={<p className="text-xs text-muted">{L('ডেমো: ফার্মেসির OTP 123456। অন্য পোর্টাল সরাসরি খোলে।', 'Demo: pharmacy OTP is 123456. Other portals open directly.')}</p>}
            trigger={({ ref, props }) => (
                <button ref={ref} {...props} type="button" className="flex h-11 items-center gap-1.5 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-800">
                    <LogIn className="h-4 w-4" /> {L('লগইন', 'Log in')}
                </button>
            )}
        />
    );
}

// Main site menu (owner's reference design): the services people come for, in one row on desktop, one sheet on phones.
const SITE_NAV = [
    { to: '/', bn: 'হোম', en: 'Home' },
    { to: '/doctors', bn: 'ডাক্তার', en: 'Doctors' },
    { to: '/medicines', bn: 'ওষুধ', en: 'Medicines' },
    { to: '/pharmacies', bn: 'ফার্মেসি', en: 'Pharmacies' },
    { to: '/lab-tests', bn: 'ল্যাব টেস্ট', en: 'Lab tests' },
    { to: '/hospitals', bn: 'হাসপাতাল', en: 'Hospitals' },
    { to: '/community', bn: 'কমিউনিটি', en: 'Community' },
    // every role (pharmacy, doctor, supplier, partner, lab …): what you can do, how you earn — /for hub
    { to: '/for', bn: 'কার জন্য কী', en: 'Who it’s for' },
];

export function TopBar() {
    const { L, lang, setLang } = useT();
    const [open, setOpen] = useState(false);
    const here = typeof window !== 'undefined' ? window.location.hash.replace(/^#/, '').split('?')[0] || '/' : '/';
    return (
        <>
            {/* utility strip: support line + email (desktop) */}
            <div className="hidden bg-brand-900 text-white/90 md:block">
                <div className="mx-auto flex h-9 max-w-6xl items-center justify-between px-4 text-xs">
                    <span className="flex items-center gap-4">
                        <a href="tel:+8801723826340" className="flex items-center gap-1.5 hover:text-white">
                            <Phone className="h-3.5 w-3.5" /> {BRAND.supportPhone}
                        </a>
                        <a href={`mailto:${BRAND.email}`} className="flex items-center gap-1.5 hover:text-white">
                            <Mail className="h-3.5 w-3.5" /> {BRAND.email}
                        </a>
                    </span>
                    <Link to="/portals" className="hover:text-white">
                        {L('সব পোর্টাল', 'All portals')}
                    </Link>
                </div>
            </div>
            <header className="sticky top-0 z-40 border-b border-line/70 bg-white/90 backdrop-blur-md">
                <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
                    <Logo small />
                    <nav aria-label={L('মূল মেনু', 'Main menu')} className="hidden items-center gap-0.5 lg:flex xl:gap-1">
                        {/* 8 items: one line from 1024px (tighter padding; "কার জন্য কী" from xl — it stays in the ☰ menu) */}
                        {SITE_NAV.map((x) => (
                            <Link key={x.to} to={x.to} aria-current={here === x.to ? 'page' : undefined} className={cx('whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-medium xl:px-3', x.to === '/for' && 'hidden xl:inline-block', here === x.to ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100')}>
                                {L(x.bn, x.en)}
                            </Link>
                        ))}
                    </nav>
                    <div className="flex items-center gap-1">
                        {/* phones: language + theme live in the ☰ menu (the row would overflow) */}
                        <button
                            onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
                            className="hidden h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 sm:flex"
                            aria-label={L('ভাষা বদলান', 'Change language')}
                        >
                            <Languages className="h-4 w-4" /> {lang === 'en' ? 'বাংলা' : 'EN'}
                        </button>
                        <span className="hidden sm:block">
                            <ThemeCycle lang={lang} />
                        </span>
                        <LoginMenu />
                        <Link to="/join" className="hidden h-11 items-center rounded-xl px-3 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50 sm:flex">
                            {L('যোগ দিন', 'Sign up')}
                        </Link>
                        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={L('মেনু', 'Menu')} className="grid h-11 w-11 place-items-center rounded-xl text-slate-700 hover:bg-slate-100 lg:hidden">
                            <LayoutGrid className="h-5 w-5" />
                        </button>
                    </div>
                </div>
                {open && (
                    <nav aria-label={L('মূল মেনু', 'Main menu')} className="border-t border-line bg-white lg:hidden">
                        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-1 px-4 py-3">
                            {SITE_NAV.map((x) => (
                                <Link key={x.to} to={x.to} onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-xl px-3 text-[15px] font-medium text-slate-700 hover:bg-slate-50">
                                    {L(x.bn, x.en)}
                                </Link>
                            ))}
                            <Link to="/join" onClick={() => setOpen(false)} className="col-span-2 flex min-h-11 items-center justify-center rounded-xl bg-brand-50 text-[15px] font-semibold text-brand-800">
                                {L('যোগ দিন — রোগী, ডাক্তার, ফার্মেসি, সবাই', 'Sign up — patients, doctors, pharmacies, everyone')}
                            </Link>
                            <div className="col-span-2 flex items-center justify-between border-t border-line pt-2 sm:hidden">
                                <button type="button" onClick={() => setLang(lang === 'en' ? 'bn' : 'en')} className="flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-slate-600">
                                    <Languages className="h-4 w-4" /> {lang === 'en' ? 'বাংলা' : 'English'}
                                </button>
                                <ThemeCycle lang={lang} />
                            </div>
                        </div>
                    </nav>
                )}
            </header>
        </>
    );
}

export function Section({ id, title, sub, children, className, tint }) {
    return (
        <section id={id} className={cx('py-12 sm:py-16', tint && 'bg-white', className)} aria-labelledby={id ? `${id}-h` : undefined}>
            <div className="mx-auto max-w-6xl px-4">
                {title && (
                    <div className="mb-6 max-w-2xl sm:mb-8">
                        <h2 id={id ? `${id}-h` : undefined} className="text-2xl font-bold tracking-tight sm:text-3xl">
                            {title}
                        </h2>
                        {sub && <p className="mt-2 text-[15px] text-muted sm:text-base">{sub}</p>}
                    </div>
                )}
                {children}
            </div>
        </section>
    );
}

/** App QR — drawn here (lib/qr.js), points at the patient app; no outside service. */
function AppQr() {
    const link = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}#/patient` : '';
    const m = link ? qrMatrix(link) : null;
    if (!m) return null;
    const n = m.length;
    return (
        <svg viewBox={`-3 -3 ${n + 6} ${n + 6}`} className="h-24 w-24 rounded-xl bg-white" role="img" aria-label="অ্যাপ খুলতে QR স্ক্যান করুন" shapeRendering="crispEdges">
            <rect x="-3" y="-3" width={n + 6} height={n + 6} fill="#fff" />
            {m.flatMap((row, y) => row.map((dark, x) => (dark ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#0b2e26" /> : null)))}
        </svg>
    );
}

export function Footer() {
    const { t, L, notify } = useT();
    const soon = (what) => notify(L(`${what} — চূড়ান্ত অ্যাপে এই পেজ থাকবে`, `${what} — this page comes with the final app`));
    const head = 'text-sm font-semibold text-white';
    const linkCls = 'flex min-h-10 items-center text-white/75 hover:text-white';
    return (
        // dark band with a soft wave on top (owner's reference) — the last thing people see: links, help, app, social
        <footer className="relative mt-6 bg-[#0b3a31] text-white">
            <svg className="absolute -top-px left-0 h-10 w-full -translate-y-full text-[#0b3a31]" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 40 C 240 0, 480 0, 720 26 C 960 52, 1200 52, 1440 18 L1440 60 L0 60 Z" fill="currentColor" />
            </svg>
            <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-8 pt-10 sm:grid-cols-2 lg:grid-cols-12">
                <div className="lg:col-span-4">
                    <Link to="/" className="flex min-h-11 items-center gap-2" aria-label={BRAND.name}>
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-white">
                            <HeartPulse className="h-5 w-5" />
                        </span>
                        <span className="text-xl font-bold tracking-tight">{BRAND.name}</span>
                    </Link>
                    <p className="mt-3 max-w-sm text-sm text-white/75">{t(BRAND.tagline)}</p>
                    <div className="mt-4 space-y-1 text-sm">
                        <a href="tel:+8801723826340" className="flex min-h-10 items-center gap-2 text-white/85 hover:text-white">
                            <Phone className="h-4 w-4" /> {BRAND.supportPhone}
                        </a>
                        <a href={`mailto:${BRAND.email}`} className="flex min-h-10 items-center gap-2 text-white/85 hover:text-white">
                            <Mail className="h-4 w-4" /> {BRAND.email}
                        </a>
                    </div>
                </div>
                <nav aria-label={L('দ্রুত লিংক', 'Quick links')} className="lg:col-span-2">
                    <h3 className={head}>{L('দ্রুত লিংক', 'Quick links')}</h3>
                    <ul className="mt-2 text-sm">
                        {SITE_NAV.slice(1, 5).map((x) => (
                            <li key={x.to}>
                                <Link to={x.to} className={linkCls}>
                                    {L(x.bn, x.en)}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
                <nav aria-label={L('কার জন্য', 'Who it’s for')} className="lg:col-span-2">
                    <h3 className={head}>{L('কার জন্য', 'Who it’s for')}</h3>
                    <ul className="mt-2 text-sm">
                        <li>
                            <Link to="/for" className={cx(linkCls, 'font-semibold')}>
                                {L('সবার জন্য কী আছে', 'Everything, by role')}
                            </Link>
                        </li>
                        {ROLES.map((r) => (
                            <li key={r.key}>
                                <Link to={`/for/${r.key}`} className={linkCls}>
                                    {t(r.label)}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>
                <nav aria-label={L('সাপোর্ট', 'Support')} className="lg:col-span-2">
                    <h3 className={head}>{L('সাপোর্ট', 'Support')}</h3>
                    <ul className="mt-2 text-sm">
                        {[['about', L('আমাদের কথা', 'About us')], ['privacy', L('প্রাইভেসি নীতি', 'Privacy policy')], ['terms', L('ব্যবহারের শর্ত', 'Terms of use')], ['contact', L('যোগাযোগ', 'Contact')]].map(([page, label]) => (
                            <li key={page}>
                                <Link to={`/legal/${page}`} className={linkCls}>
                                    {label}
                                </Link>
                            </li>
                        ))}
                        <li>
                            <Link to="/portals" className="flex min-h-10 items-center gap-1.5 font-medium text-emerald-300 hover:text-white">
                                <LayoutGrid className="h-4 w-4" /> {L('ডেমো: সব পোর্টাল', 'Demo: all portals')}
                            </Link>
                        </li>
                        <li>
                            <Link to="/tour" className="flex min-h-10 items-center gap-1.5 font-medium text-emerald-300 hover:text-white">
                                <Compass className="h-4 w-4" /> {L('ডেমো ট্যুর', 'Guided demo tour')}
                            </Link>
                        </li>
                    </ul>
                </nav>
                <div className="lg:col-span-2">
                    <h3 className={head}>{L('অ্যাপ', 'App')}</h3>
                    <div className="mt-3 flex items-center gap-3 lg:flex-col lg:items-start">
                        <AppQr />
                        <span className="text-xs text-white/70">{L('ফোনের ক্যামেরায় স্ক্যান করে অ্যাপ খুলুন', 'Scan with your phone camera')}</span>
                    </div>
                    <div className="mt-4 flex gap-2" aria-label={L('সোশ্যাল মিডিয়া', 'Social media')}>
                        {[
                            [Facebook, 'Facebook'],
                            [Youtube, 'YouTube'],
                            [Linkedin, 'LinkedIn'],
                        ].map(([Icon, label]) => (
                            <button key={label} type="button" onClick={() => soon(label)} aria-label={label} className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-white hover:bg-white/20">
                                <Icon className="h-5 w-5" />
                            </button>
                        ))}
                    </div>
                </div>
            </div>
            <div className="border-t border-white/10">
                <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-white/60">
                    <span>
                        © {new Date().getFullYear()} {BRAND.name} · {L('UI প্রোটোটাইপ — সব তথ্য নমুনা', 'UI prototype — all data is sample data')}
                    </span>
                    <a href="tel:+8801723826340" className="flex items-center gap-1.5 font-semibold text-white/85 hover:text-white">
                        <Phone className="h-3.5 w-3.5" /> {BRAND.supportPhone}
                    </a>
                </div>
            </div>
        </footer>
    );
}

/** Page wrapper: lang attribute, top bar, footer. `title` ([bn, en] or text) adds a visually-hidden <h1> for pages without a visible one. */
export function LandingShell({ children, bottomPad, title }) {
    const { lang, t } = useT();
    return (
        // overflow-x-clip (not hidden): clips the same, but doesn't become a scroll box — so `sticky` children keep working.
        <div lang={lang} className={cx('min-h-full overflow-x-clip bg-canvas', bottomPad && 'pb-24 md:pb-0')}>
            {title && <h1 className="sr-only">{t(title)}</h1>}
            <TopBar />
            <main>{children}</main>
            <Footer />
        </div>
    );
}

/* ---------- pieces ---------- */

export function RoleCards({ exclude }) {
    const { t } = useT();
    const list = ROLES.filter((r) => r.key !== exclude);
    return (
        <div className={cx('grid gap-3 sm:grid-cols-2', list.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4')}>
            {list.map((r) => (
                <Link
                    key={r.key}
                    to={`/for/${r.key}`}
                    className="group flex min-h-24 items-start gap-3 rounded-3xl border border-line bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md lg:flex-col lg:p-5"
                >
                    <span className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-4', r.tone)}>
                        <r.icon className="h-6 w-6" />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-[17px] font-bold">{t(r.label)}</span>
                        <span className="mt-1 block text-sm leading-snug text-muted">{t(r.promise)}</span>
                        <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                            {t(['আপনার জন্য কী আছে', 'What’s in it for you'])} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                        </span>
                    </span>
                </Link>
            ))}
        </div>
    );
}

export function Faq({ items }) {
    const { t } = useT();
    const [open, setOpen] = useState(0);
    return (
        <div className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
            {items.map((f, i) => {
                const on = open === i;
                const id = `faq-${i}`;
                return (
                    <div key={i}>
                        <h3>
                            <button
                                onClick={() => setOpen(on ? -1 : i)}
                                aria-expanded={on}
                                aria-controls={id}
                                className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left text-[15px] font-semibold sm:px-5"
                            >
                                {t(f.q)}
                                <ChevronDown className={cx('h-5 w-5 shrink-0 text-slate-400 transition', on && 'rotate-180')} />
                            </button>
                        </h3>
                        {on && (
                            <p id={id} className="px-4 pb-4 text-[15px] text-slate-600 sm:px-5">
                                {t(f.a)}
                            </p>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

/** A phone outline around a static mini screen. */
export function PhoneFrame({ children, className, screenClass = 'h-[500px]' }) {
    return (
        <div className={cx('mx-auto w-[260px] shrink-0 rounded-[2.4rem] border-[10px] border-slate-900 bg-slate-900 shadow-2xl sm:w-[280px]', className)} aria-hidden="true">
            <div className="relative overflow-hidden rounded-[1.8rem] bg-canvas">
                <div className="absolute left-1/2 top-1.5 z-10 h-4 w-20 -translate-x-1/2 rounded-full bg-slate-900" />
                <div className={cx('overflow-hidden pt-7', screenClass)}>{children}</div>
            </div>
        </div>
    );
}

/** Hand-drawn underline under a key word (draws itself once; static with reduced motion). */
export function Scribble({ children, className }) {
    return (
        <span className="relative inline-block whitespace-nowrap">
            <span className="relative z-10">{children}</span>
            <svg className={cx('scribble pointer-events-none absolute -bottom-[0.18em] left-[-2%] h-[0.42em] w-[104%] text-marigold-400', className)} viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength="1" d="M4 15 C 60 6, 120 5, 178 9 S 270 16, 296 7" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
                <path pathLength="1" d="M30 20 C 110 13, 190 13, 262 17" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" opacity=".7" />
            </svg>
        </span>
    );
}

/** A small handwritten note with a curved arrow — used beside product previews (decorative). */
export function Annot({ children, dir = 'left', className }) {
    const flip = dir === 'right';
    return (
        <div className={cx('pointer-events-none flex items-start gap-1 text-marigold-700', flip && 'flex-row-reverse text-right', className)} aria-hidden="true">
            <svg viewBox="0 0 60 40" className={cx('mt-2 h-8 w-12 shrink-0', flip && '-scale-x-100')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M56 6 C 40 4, 18 10, 8 30" />
                <path d="M4 22 L 8 31 L 17 27" />
            </svg>
            <span className="font-display max-w-[11rem] text-[15px] italic leading-snug">{children}</span>
        </div>
    );
}

/** Small uppercase-ish label above a heading — a rule, not a pill. */
export function Kicker({ children, className, light }) {
    return (
        <div className={cx('flex items-center gap-3 text-sm font-semibold', light ? 'text-marigold-300' : 'text-marigold-700', className)}>
            <span className={cx('h-px w-8', light ? 'bg-marigold-400' : 'bg-marigold-500')} aria-hidden="true" />
            {children}
        </div>
    );
}

export function CheckList({ items, tone = 'brand' }) {
    const { t } = useT();
    return (
        <ul className="space-y-2.5">
            {items.map((x, i) => (
                <li key={i} className="flex gap-2.5 text-[15px]">
                    <CircleCheck className={cx('mt-0.5 h-5 w-5 shrink-0', tone === 'brand' ? 'text-brand-600' : 'text-amber-600')} />
                    <span>{t(x)}</span>
                </li>
            ))}
        </ul>
    );
}

export function InstallSection() {
    const { t, L, notify } = useT();
    const { ready, standalone, install } = useInstall();
    const onInstall = async () => {
        const ok = await install();
        if (!ok) notify(L('এই ব্রাউজারে নিচের ধাপ মেনে ইনস্টল করুন', 'On this browser, follow the steps below to install'));
    };
    return (
        <Section id="install">
            <div className="relative overflow-hidden rounded-[2rem] bg-brand-800 p-6 text-white sm:p-10">
                <svg className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 text-brand-700" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="18" aria-hidden="true">
                    <rect x="50" y="20" width="100" height="160" rx="22" />
                </svg>
                <div className="relative grid items-center gap-6 md:grid-cols-[1fr_auto]">
                    <div>
                        <h2 id="install-h" className="font-display text-[1.75rem] leading-tight sm:text-4xl">{t(INSTALL.title)}</h2>
                        <p className="mt-2 text-white/85">{t(INSTALL.sub)}</p>
                        <ul className="mt-5 space-y-2 text-sm">
                            <li className="flex gap-2"><Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> {t(INSTALL.android)}</li>
                            <li className="flex gap-2"><Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> {t(INSTALL.iphone)}</li>
                        </ul>
                    </div>
                    {standalone ? (
                        <div className="flex h-13 items-center gap-2 rounded-2xl bg-white/15 px-5 font-semibold">
                            <Check className="h-5 w-5" /> {L('অ্যাপ ইনস্টল করা আছে', 'App is installed')}
                        </div>
                    ) : (
                        <button onClick={onInstall} className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-white px-6 text-base font-semibold text-brand-800 shadow-lg hover:bg-brand-50">
                            <Download className="h-5 w-5" /> {ready ? L('এখনই ইনস্টল করুন', 'Install now') : L('ইনস্টল করুন', 'Install')}
                        </button>
                    )}
                </div>
            </div>
        </Section>
    );
}

/** Mobile-only sticky CTA at the bottom of the screen. */
export function StickyCta({ children }) {
    return (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 pt-3 backdrop-blur md:hidden">
            <div className="flex gap-2 pb-3">{children}</div>
        </div>
    );
}

/** Small "sample data" label for any demo number. */
export function SampleTag() {
    const { L } = useT();
    return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">{L('নমুনা', 'Sample')}</span>;
}
