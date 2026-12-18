// Owner: Agent H. Public homepage (/): hero + live medicine search, "আপনি কে?" switcher, one question / two answers.
// The rest of the page (moments, a day, business band, trust, community, FAQ) lives in LandingStory.jsx.

import { isOpenNow } from '../lib/geo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BadgeCheck, MapPin, Compass, CornerDownRight, Search, Star, Users } from 'lucide-react';
import { taka, cx, fmtKm, fmtQty } from '../lib/format';
import { LandingShell, InstallSection, PhoneFrame, Scribble, Annot, Kicker, SampleTag, StickyCta, useT } from './parts';
import MedicineSearch, { useNearbyStock } from './MedicineSearch';
import PortalPreview from './Previews';
import { POPULAR_MEDICINES } from './content';
import { HOME_HERO, HERO_LINKS, WHO, ANSWERS } from './homeContent';
import { Moments, DayStory, BusinessBand, TrustSafety, CommunityTeaser, HomeFaq } from './LandingStory';
import CareHelperTeaser from './CareHelper';
import { EmergencyRow, MedicineHelp } from './HomeHelp';
import { HomeHero, ServiceTiles, TrustStrip, PopularServices, Ecosystem, Testimonials, AiBand, SwipeRow } from './HomeSections';
import { SPECIALTY_FULL, fromFee } from './DoctorProfile';
import { inSpecialty } from '../lib/careEngine';
import { nextVisit, whenText } from '../lib/booking';
import { SwapIn } from '../ui/Motion';

// Owner's reference design (2026-11-16): one clinic with every service — search first, then every service and every
// portal ("সেবা নিন · সেবা দিন"), short. The older story sections (WhoAreYou, TwoAnswers, Moments, DayStory,
// BusinessBand, TrustSafety) stay in the code and on the /for/:role pages, but are no longer on the homepage.
export default function Landing() {
    return (
        <LandingShell bottomPad>
            <HomeHero />
            <ServiceTiles />
            <EmergencyRow />
            <TrustStrip />
            <MedicineHelp />
            <PopularServices />
            <SymptomDoctors />
            <Ecosystem />
            <Testimonials />
            <CommunityTeaser />
            <InstallSection />
            <HomeFaq />
            <HomeStickyCta />
        </LandingShell>
    );
}

/** Small hook: true while the user asked the OS for less motion. */
export function useReducedMotion() {
    const q = '(prefers-reduced-motion: reduce)';
    const [reduce, setReduce] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
    useEffect(() => {
        const m = window.matchMedia?.(q);
        if (!m) return undefined;
        const on = () => setReduce(m.matches);
        m.addEventListener?.('change', on);
        return () => m.removeEventListener?.('change', on);
    }, []);
    return reduce;
}

const scrollToId = (id, focusSel) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focusSel) setTimeout(() => document.querySelector(focusSel)?.focus({ preventScroll: true }), 450);
};

/* ---------------------------------------------------------------- 1. Hero */

function HeroLinks({ className }) {
    const { t } = useT();
    return (
        <div className={cx('flex flex-wrap items-center gap-x-5 gap-y-1', className)}>
            <span className="text-sm text-muted">{t(HOME_HERO.also)}</span>
            {HERO_LINKS.map((l) => (
                <Link
                    key={l.to}
                    to={l.to}
                    className="group inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-brand-800 underline decoration-brand-200 decoration-2 underline-offset-[6px] hover:decoration-brand-500"
                >
                    {t(l.label)} <ArrowUpRight className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
            ))}
        </div>
    );
}

function Hero() {
    const { t } = useT();
    return (
        <section id="hero" aria-labelledby="hero-h" className="relative border-b border-line/70 bg-canvas">
            <div className="mx-auto grid max-w-6xl gap-7 px-4 pb-12 pt-8 sm:pt-14 lg:grid-cols-12 lg:gap-12 lg:pb-20">
                <div className="min-w-0 lg:col-span-5 lg:pt-4">
                    <Kicker>
                        <MapPin className="h-4 w-4" /> {t(HOME_HERO.place)}
                    </Kicker>
                    <h1 id="hero-h" className="font-display mt-4 text-[2.3rem] leading-[1.22] text-ink sm:text-[3.3rem] lg:text-[3.5rem]">
                        {t(HOME_HERO.titleA)} <Scribble>{t(HOME_HERO.titleB)}</Scribble>
                    </h1>
                    <p className="mt-5 max-w-md text-[16px] leading-relaxed text-slate-600 sm:text-lg">{t(HOME_HERO.sub)}</p>
                    <HeroLinks className="mt-6 hidden lg:flex" />
                </div>
                <div className="relative min-w-0 lg:col-span-7">
                    <Annot className="absolute -left-2 -top-9 hidden xl:flex" dir="right">
                        {t(HOME_HERO.tryIt)}
                    </Annot>
                    <MedicineSearch />
                    <SearchTicker />
                    <HeroLinks className="mt-4 lg:hidden" />
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- 1b. Symptom → doctor (no AI, one tap) */

// Plain words people use → the department. Not a diagnosis: it only filters the doctor list.
const SYMPTOMS = [
    { bn: 'জ্বর', en: 'Fever', sp: 'Medicine' },
    { bn: 'শিশুর জ্বর', en: "Child's fever", sp: 'Pediatrics' },
    { bn: 'প্রেশার', en: 'Blood pressure', sp: 'Medicine' },
    { bn: 'ডায়াবেটিস', en: 'Diabetes', sp: 'Medicine' },
    { bn: 'সর্দি-কাশি', en: 'Cold & cough', sp: 'General Physician' },
    { bn: 'গ্যাস্ট্রিক', en: 'Gastric', sp: 'Medicine' },
    { bn: 'শিশুর ডায়রিয়া', en: "Child's diarrhoea", sp: 'Pediatrics' },
    { bn: 'টিকা', en: 'Vaccines', sp: 'Pediatrics' },
    { bn: 'অনিয়মিত মাসিক', en: 'Irregular periods', sp: 'Gynecology' },
    { bn: 'গর্ভকালীন চেকআপ', en: 'Pregnancy check-up', sp: 'Gynecology' },
    { bn: 'PCOS', en: 'PCOS', sp: 'Gynecology' },
];

function SymptomDoctors() {
    const { L, lang, doctors = [], appointments = [] } = useT();
    const [pick, setPick] = useState(SYMPTOMS[0]);
    const list = doctors
        .filter((d) => d.type !== 'provider' && !d.offApp && d.verified && inSpecialty(d, pick.sp))
        .map((d) => ({ d, next: nextVisit(d, appointments) }))
        .sort((a, b) => (a.next ? new Date(a.next.iso) : Infinity) - (b.next ? new Date(b.next.iso) : Infinity))
        .slice(0, 3);
    return (
        <section aria-labelledby="sym-h" className="border-b border-line/70 py-12 sm:py-16">
            <div className="mx-auto max-w-6xl px-4">
                <Kicker>{L('ডাক্তার খোঁজা', 'Find a doctor')}</Kicker>
                <h2 id="sym-h" className="font-display mt-3 text-[1.9rem] leading-tight sm:text-[2.5rem]">{L('কী সমস্যা? ঠিক ডাক্তারকে দেখান', 'What’s wrong? See the right doctor')}</h2>
                <p className="mt-2 max-w-xl text-[15px] text-slate-600">{L('বিভাগ জানতে হবে না — সমস্যাটা বাছুন, কাছের যাচাই করা ডাক্তার আর তাঁদের পরের খালি সময় দেখুন।', 'No need to know the department — pick the problem and see verified doctors and their next free time.')}</p>
                <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:flex-wrap" role="listbox" aria-label={L('সমস্যা', 'Problem')}>
                    {SYMPTOMS.map((s) => {
                        const on = s.bn === pick.bn;
                        return (
                            <button
                                key={s.bn}
                                type="button"
                                role="option"
                                aria-selected={on}
                                onClick={() => setPick(s)}
                                className={cx('press min-h-11 shrink-0 rounded-full px-4 text-[15px] ring-1', on ? 'bg-brand-700 font-medium text-white ring-brand-700' : 'bg-white text-ink ring-line hover:ring-brand-400')}
                            >
                                {lang === 'en' ? s.en : s.bn}
                            </button>
                        );
                    })}
                </div>
                <SwapIn k={pick.bn} className="mt-6">
                    {!list.length && <p className="text-muted">{L('এই সমস্যার ডাক্তার এখনো যোগ হননি।', 'No doctor for this yet.')}</p>}
                    <SwipeRow at="sm" className="sm:grid-cols-2 lg:grid-cols-3">
                    {list.map(({ d, next }) => (
                        <Link key={d.id} to={`/d/${d.id}`} className="lift group flex flex-col rounded-[1.4rem] border border-line bg-white p-4 shadow-card">
                            <div className="flex items-center gap-3">
                                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800">{d.name.replace(/^Dr\.?\s*/i, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1 truncate font-semibold">
                                        {d.name} <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label={L('যাচাই করা', 'Verified')} />
                                    </div>
                                    <div className="truncate text-sm text-muted">{SPECIALTY_FULL[d.specialty] || d.specialty} · {L(`${bnN(d.experience)} বছর`, `${d.experience} yrs`)}</div>
                                </div>
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-sm">
                                <span className={cx('truncate', next ? 'text-brand-800' : 'text-muted')}>{next ? (next.now ? L('এখনই অনলাইনে', 'Online now') : whenText(next.iso)) : L('খালি নেই', 'No slots')}</span>
                                <span className="shrink-0 font-semibold tabular-nums">{taka(fromFee(d))} {L('থেকে', 'from')}</span>
                            </div>
                            <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-700">
                                {L('প্রোফাইল ও সিরিয়াল', 'Profile & booking')} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                            </span>
                        </Link>
                    ))}
                    </SwipeRow>
                </SwapIn>
                <p className="mt-4 text-xs text-muted">
                    {L('এটা রোগ নির্ণয় নয় — শুধু কোন বিভাগের ডাক্তার দেখাবেন তা বাছতে সাহায্য করে। বুকে ব্যথা, শ্বাসকষ্ট বা অজ্ঞান হলে এখনই ৯৯৯।', 'Not a diagnosis — it only helps pick the department. Chest pain, breathlessness or fainting: call 999 now.')} <SampleTag />
                </p>
            </div>
        </section>
    );
}
const bnN = (n) => String(n).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);

/** "এখন মিরপুরে খোঁজা হচ্ছে: …" — names from live med_avail posts + popular demo medicines. */
function SearchTicker() {
    const { t, L, com_posts, medicineById } = useT();
    const reduce = useReducedMotion();
    const names = useMemo(() => {
        const fromPosts = (com_posts || [])
            .filter((p) => p.type === 'med_avail' && p.status === 'live' && p.medicineId && !/Rangpur/i.test(p.area || ''))
            .map((p) => medicineById(p.medicineId)?.brand);
        const fromPopular = [...POPULAR_MEDICINES, 10, 9, 13].map((id) => medicineById(id)?.brand);
        return [...new Set([...fromPosts, ...fromPopular].filter(Boolean))];
    }, [com_posts, medicineById]);
    const [i, setI] = useState(0);
    useEffect(() => {
        if (reduce || names.length < 2) return undefined;
        const id = setInterval(() => setI((x) => (x + 1) % names.length), 2800);
        return () => clearInterval(id);
    }, [reduce, names.length]);
    if (!names.length) return null;
    return (
        <div className="mt-3 flex min-h-11 items-center gap-2 px-1 text-sm text-slate-600">
            <span className="live-dot h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
            <span className="shrink-0">{t(HOME_HERO.ticker)}:</span>
            {reduce ? (
                <span className="truncate font-semibold text-ink">{names.slice(0, 3).join(', ')}</span>
            ) : (
                <span key={i} className="anim-ticker truncate font-semibold text-ink">
                    {names[i % names.length]}
                </span>
            )}
            <span className="ml-auto shrink-0 text-xs text-muted">{L('ডেমো', 'demo')}</span>
        </div>
    );
}

/* ---------------------------------------------------------------- 2. Who are you? */

const ROLE_KEY = 'nkp-home-role';
const readLs = (k) => {
    try {
        return localStorage.getItem(k);
    } catch {
        return null;
    }
};
const writeLs = (k, v) => {
    try {
        localStorage.setItem(k, v);
    } catch {
        /* storage blocked — the choice just isn't remembered */
    }
};

function WhoAreYou() {
    const { t, L, bnNum } = useT();
    const roles = WHO.roles;
    const [key, setKey] = useState(() => (roles.some((r) => r.key === readLs(ROLE_KEY)) ? readLs(ROLE_KEY) : 'patient'));
    const [rural, setRural] = useState(() => readLs(`${ROLE_KEY}-rural`) === '1');
    const tabRefs = useRef([]);
    const role = roles.find((r) => r.key === key) || roles[0];
    const isRural = !!role.alt && rural;
    const view = isRural ? 'rural' : role.key;

    const choose = (k) => {
        setKey(k);
        writeLs(ROLE_KEY, k);
    };
    const setAlt = (on) => {
        setRural(on);
        writeLs(`${ROLE_KEY}-rural`, on ? '1' : '0');
    };
    const onKey = (e, idx) => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        const n = (idx + d + roles.length) % roles.length;
        choose(roles[n].key);
        tabRefs.current[n]?.focus();
    };

    return (
        <section id="roles" aria-labelledby="roles-h" className="py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-4">
                        <h2 id="roles-h" className="font-display text-[2.2rem] leading-tight sm:text-5xl">{t(WHO.title)}</h2>
                        <p className="mt-2 max-w-sm text-[15px] text-muted">{t(WHO.sub)}</p>
                    </div>
                    <div role="tablist" aria-label={t(WHO.title)} className="grid grid-cols-2 gap-x-4 gap-y-1 sm:flex sm:flex-wrap sm:gap-x-8 lg:col-span-8 lg:justify-end">
                        {roles.map((r, idx) => {
                            const on = r.key === key;
                            return (
                                <button
                                    key={r.key}
                                    ref={(el) => (tabRefs.current[idx] = el)}
                                    role="tab"
                                    id={`who-tab-${r.key}`}
                                    aria-selected={on}
                                    aria-controls="who-panel"
                                    tabIndex={on ? 0 : -1}
                                    onClick={() => choose(r.key)}
                                    onKeyDown={(e) => onKey(e, idx)}
                                    className={cx(
                                        'group relative flex min-h-12 items-baseline gap-2 py-2 text-left font-display text-[1.35rem] transition sm:text-[1.7rem]',
                                        on ? 'text-ink' : 'text-slate-400 hover:text-slate-600',
                                    )}
                                >
                                    <span className={cx('text-xs font-sans font-semibold tabular-nums', on ? 'text-marigold-600' : 'text-slate-400')}>{bnNum(`0${idx + 1}`)}</span>
                                    {t(r.tab)}
                                    <span className={cx('absolute inset-x-0 bottom-0 h-[3px] rounded-full transition', on ? 'bg-marigold-400' : 'bg-transparent group-hover:bg-slate-200')} aria-hidden="true" />
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div id="who-panel" role="tabpanel" aria-labelledby={`who-tab-${role.key}`} key={view} className="anim-panel mt-8 grid gap-10 border-t border-line pt-8 lg:mt-10 lg:grid-cols-12 lg:gap-12">
                    <div className="min-w-0 lg:col-span-7">
                        <p className="max-w-xl text-xl font-semibold leading-snug text-ink sm:text-2xl">{t(isRural ? role.altLine : role.line)}</p>
                        {role.alt && (
                            <div className="mt-4 inline-flex rounded-full bg-slate-100 p-1" role="group" aria-label={L('কোন ধরনের চিকিৎসক?', 'Which kind of provider?')}>
                                {[
                                    [false, role.tab],
                                    [true, role.altTab],
                                ].map(([alt, label]) => (
                                    <button
                                        key={String(alt)}
                                        onClick={() => setAlt(alt)}
                                        aria-pressed={rural === alt}
                                        className={cx('h-10 rounded-full px-4 text-sm font-semibold transition', rural === alt ? 'bg-white text-ink shadow-sm' : 'text-slate-500 hover:text-slate-700')}
                                    >
                                        {t(label)}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="mt-7 text-sm font-semibold text-muted">{t(WHO.yourWords)}</div>
                        <ol className="mt-2">
                            {role.problems.map((p, i) => (
                                <li key={i} className="grid grid-cols-[2.25rem_1fr] gap-3 border-t border-line py-5 first:border-t-0 sm:grid-cols-[3rem_1fr] sm:gap-4">
                                    <span className="font-display text-3xl leading-none text-marigold-500 sm:text-4xl">{bnNum(i + 1)}</span>
                                    <div className="min-w-0">
                                        <p className="font-display text-[1.2rem] leading-snug text-ink sm:text-[1.4rem]">{t(p.said)}</p>
                                        <p className="mt-2 flex gap-2 text-[15px] leading-relaxed text-slate-600">
                                            <CornerDownRight className="mt-1 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                                            <span>
                                                <span className="sr-only">{t(WHO.fixLabel)}: </span>
                                                {t(p.fix)}
                                            </span>
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ol>

                        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                            <Link to={`/for/${view}`} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-700 px-6 font-semibold text-white hover:bg-brand-800">
                                {t(isRural ? role.altCta : role.cta)} <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link to={{ search: `?tour=${role.tour}` }} className="flex h-12 items-center justify-center gap-2 rounded-2xl px-4 font-semibold text-brand-800 hover:bg-brand-50">
                                <Compass className="h-5 w-5" /> {t(WHO.tour)}
                            </Link>
                        </div>
                    </div>

                    <div className="relative flex flex-col items-center lg:col-span-5">
                        <Annot dir="right" className="mb-1 self-start pl-2 sm:pl-10">
                            {t(isRural ? role.altNote : role.note)}
                        </Annot>
                        <PhoneFrame screenClass="h-[440px]" className="sm:-rotate-1">
                            <PortalPreview role={view} />
                        </PhoneFrame>
                        <p className="mt-3 text-xs text-muted">{L('অ্যাপের আসল স্ক্রিন — নমুনা তথ্য', 'The real app screen — sample data')}</p>
                    </div>
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- 3. One question, two answers */

function TwoAnswers() {
    const { t } = useT();
    const [tab, setTab] = useState(ANSWERS.tabs[0].key);
    const cur = ANSWERS.tabs.find((x) => x.key === tab) || ANSWERS.tabs[0];
    return (
        <section id="answers" aria-labelledby="answers-h" className="border-y border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-7">
                        <Kicker>{t(ANSWERS.kicker)}</Kicker>
                        <h2 id="answers-h" className="font-display mt-3 text-[2rem] leading-tight sm:text-[2.8rem]">{t(ANSWERS.title)}</h2>
                    </div>
                    <div className="lg:col-span-5 lg:flex lg:justify-end">
                        <div role="tablist" aria-label={t(ANSWERS.kicker)} className="inline-flex max-w-full rounded-2xl bg-slate-100 p-1">
                            {ANSWERS.tabs.map((x) => (
                                <button
                                    key={x.key}
                                    role="tab"
                                    aria-selected={x.key === tab}
                                    aria-controls="answers-panel"
                                    onClick={() => setTab(x.key)}
                                    className={cx('h-11 shrink-0 rounded-xl px-3.5 text-sm font-semibold transition sm:px-4', x.key === tab ? 'bg-white text-ink shadow-sm' : 'text-slate-500 hover:text-slate-700')}
                                >
                                    {t(x.tab)}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div id="answers-panel" role="tabpanel" key={tab} className="anim-panel">
                    <blockquote className="font-display mt-10 max-w-3xl text-[1.5rem] leading-snug text-ink sm:text-[2rem]">{t(cur.q)}</blockquote>

                    <div className="mt-8 grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] md:gap-8">
                        <GenericAnswer cur={cur} />
                        <div className="relative min-w-0">
                            <div className="rounded-[1.75rem] border-2 border-brand-500 bg-white p-4 shadow-[0_24px_60px_-30px_rgba(15,118,110,0.45)] sm:p-6">
                                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-brand-800">
                                    <BadgeCheck className="h-4 w-4" /> {t(ANSWERS.oursLabel)}
                                </div>
                                {tab === 'medicine' && <MedicineAnswer />}
                                {tab === 'doctor' && <DoctorAnswer />}
                                {tab === 'blood' && <BloodAnswer />}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

/** A deliberately bland, unbranded "search result page" — muted, no company named. */
function GenericAnswer({ cur }) {
    const { t } = useT();
    return (
        <div className="min-w-0 rounded-[1.75rem] border border-dashed border-slate-300 bg-slate-50 p-4 text-slate-500 sm:p-6 md:mt-6 md:-rotate-[0.6deg]">
            <div className="mb-3 text-sm font-semibold text-slate-500">{t(ANSWERS.genericLabel)}</div>
            <div className="flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-sm text-slate-400">
                <Search className="h-4 w-4 shrink-0" />
                <span className="truncate">{t(cur.q).replace(/[“”"]/g, '')}</span>
            </div>
            <div className="mt-2 text-xs text-slate-400">{t(['প্রায় ১২,৪০,০০০টি ফলাফল', 'About 1,240,000 results'])}</div>
            <ul className="mt-3 space-y-4">
                {cur.generic.map((g, i) => (
                    <li key={i}>
                        <div className="mb-1 h-2 w-28 rounded-full bg-slate-200" aria-hidden="true" />
                        <div className="text-[15px] font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4">{t(g.h)}</div>
                        <p className="mt-0.5 text-sm text-slate-400">{t(g.p)}</p>
                    </li>
                ))}
            </ul>
            <p className="mt-5 border-t border-slate-200 pt-4 text-[15px] italic text-slate-500">{t(cur.missing)}</p>
        </div>
    );
}

function MedicineAnswer() {
    const { L, bnNum } = useT();
    const { med, unit, results } = useNearbyStock(10);
    if (!med) return null;
    return (
        <>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="text-sm">
                    <span className="font-semibold text-ink">{med.brand}</span> <span className="text-muted">· {med.generic}</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted">
                    <MapPin className="h-3.5 w-3.5" /> {L('মিরপুর ১০-এর কাছে', 'Near Mirpur 10')} <SampleTag />
                </div>
            </div>
            {results.length ? (
                <ul className="mt-3 divide-y divide-line">
                    {results.map(({ ph, view, rows }) => (
                        <li key={ph.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1 font-semibold">
                                    <span className="truncate">{ph.name}</span>
                                    {(ph.live || ph.connected) && <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label={L('যাচাই করা', 'Verified')} />}
                                </div>
                                <div className="mt-0.5 text-xs text-muted">
                                    {ph.area} · {fmtKm(ph.distanceKm)} · {isOpenNow(ph) ? L('খোলা', 'Open') : L('বন্ধ', 'Closed')}
                                </div>
                                <div className={cx('mt-0.5 text-sm font-semibold', view.fresh ? 'text-emerald-700' : 'text-amber-700')}>{view.fresh ? view.label : L('নিশ্চিত নয় — ফোন করে জানুন', 'Not sure — call to check')}</div>
                            </div>
                            <div className="text-right">
                                <div className="text-lg font-bold tabular-nums">{taka(rows[0].price)}</div>
                                <div className="text-[11px] text-muted">MRP / {fmtQty(1, unit)}</div>
                            </div>
                            <Link to={`/patient/medicines?add=${med.id}`} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800 sm:w-auto">
                                {L('রিজার্ভ করুন', 'Reserve')}
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-3 text-sm text-muted">{L('এই মুহূর্তে কাছে কোথাও নেই — এলে জানানোর অনুরোধ রাখুন।', 'Not nearby right now — ask to be told when it arrives.')}</p>
            )}
            {med.rx && <p className="mt-2 text-xs text-amber-800">{L('প্রেসক্রিপশনের ওষুধ — দোকানে Rx দেখাতে হবে।', 'Prescription medicine — show your Rx at the shop.')}</p>}
        </>
    );
}

const SPECIALTY_BN = { Pediatrics: 'শিশু বিশেষজ্ঞ', Medicine: 'মেডিসিন', 'General Physician': 'জেনারেল ফিজিশিয়ান', Gynecology: 'গাইনি' };

function DoctorAnswer() {
    const { L, lang, bnNum, doctors } = useT();
    const list = useMemo(
        () =>
            (doctors || [])
                .filter((d) => d.type !== 'provider' && d.verified)
                .map((d) => ({ d, night: (d.chambers || []).find((c) => /PM/.test(c.time || '')) }))
                .filter((x) => x.night)
                .sort((a, b) => (b.d.specialty === 'Pediatrics') - (a.d.specialty === 'Pediatrics') || (b.d.availableNow ? 1 : 0) - (a.d.availableNow ? 1 : 0))
                .slice(0, 3),
        [doctors],
    );
    return (
        <>
            <ul className="divide-y divide-line">
                {list.map(({ d, night }) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 font-semibold">
                                <span className="truncate">{d.name}</span> <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label="BMDC" />
                            </div>
                            <div className="mt-0.5 text-xs text-muted">
                                {lang === 'en' ? d.specialty : SPECIALTY_BN[d.specialty] || d.specialty} · BMDC {d.bmdc}
                                {d.rating && (
                                    <span className="ml-1 inline-flex items-center gap-0.5">
                                        · <Star className="h-3 w-3 fill-current text-marigold-500" /> {bnNum(d.rating)}
                                    </span>
                                )}
                            </div>
                            <div className={cx('mt-0.5 text-sm font-semibold', d.availableNow ? 'text-emerald-700' : 'text-slate-700')}>
                                {d.availableNow ? L('এখন অনলাইনে', 'Online now') : `${night.address === 'Video consultation' ? L('ভিডিও', 'Video') : L('চেম্বার', 'Chamber')} · ${night.time}`}
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-lg font-bold tabular-nums">{taka(d.fees?.video || d.fees?.chamber || 0)}</div>
                            <div className="text-[11px] text-muted">{L('ফি', 'fee')}</div>
                        </div>
                        <Link to={`/d/${d.id}`} className="flex h-11 w-full items-center justify-center rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800 sm:w-auto">
                            {L('সিরিয়াল নিন', 'Book a serial')}
                        </Link>
                    </li>
                ))}
            </ul>
            <p className="mt-2 text-xs text-muted">{L('শ্বাসকষ্ট, খিঁচুনি বা অজ্ঞান হলে দেরি নয় — ৯৯৯ বা কাছের হাসপাতাল।', 'Breathing trouble, fits or fainting — call 999 or go to a hospital now.')}</p>
        </>
    );
}

const DAY_MS = 86400000;

function BloodAnswer() {
    const { L, bnNum, com_donors } = useT();
    const list = useMemo(() => {
        const now = Date.now();
        return (com_donors || [])
            .filter((d) => d.group === 'B+' && d.available && !/Rangpur/i.test(d.area || ''))
            .map((d) => {
                const days = d.lastDonated ? Math.round((now - new Date(d.lastDonated).getTime()) / DAY_MS) : 999;
                return { d, days, ok: days >= 90 };
            })
            .sort((a, b) => b.ok - a.ok)
            .slice(0, 3);
    }, [com_donors]);
    return (
        <>
            <div className="flex items-center gap-2 text-sm">
                <span className="rounded-lg bg-rose-50 px-2 py-0.5 font-bold text-rose-700">B+</span>
                <span className="text-muted">{L(`মিরপুর ও পল্লবীর রক্তদাতা`, 'Donors around Mirpur & Pallabi')}</span>
                <SampleTag />
            </div>
            <ul className="mt-2 divide-y divide-line">
                {list.map(({ d, days, ok }) => (
                    <li key={d.id} className="flex items-center gap-3 py-3.5">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-50 text-sm font-bold text-rose-700">{(d.name || '?').slice(0, 1)}</span>
                        <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{d.name}</div>
                            <div className="text-xs text-muted">
                                {d.area} · {L(`শেষ দান ${bnNum(Math.max(1, Math.round(days / 30)))} মাস আগে`, `last gave ${Math.max(1, Math.round(days / 30))} months ago`)}
                            </div>
                        </div>
                        <span className={cx('shrink-0 text-sm font-semibold', ok ? 'text-emerald-700' : 'text-slate-500')}>{ok ? L('দিতে পারবেন', 'Can give') : L('এখন নয়', 'Not yet')}</span>
                    </li>
                ))}
            </ul>
            <Link to="/community/blood" className="mt-2 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800">
                <Users className="h-4 w-4" /> {L('কাছের দাতাদের অনুরোধ পাঠান', 'Ask nearby donors')}
            </Link>
            <p className="mt-2 text-xs text-muted">{L('শেষ দানের ৯০ দিন পার হলে তবেই "দিতে পারবেন" দেখায়।', '“Can give” shows only 90+ days after the last donation.')}</p>
        </>
    );
}

/* ---------------------------------------------------------------- mobile sticky CTA */

function HomeStickyCta() {
    const { L } = useT();
    const [show, setShow] = useState(false);
    useEffect(() => {
        const hero = document.getElementById('hero');
        if (!hero || typeof IntersectionObserver === 'undefined') return undefined;
        const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting), { threshold: 0 });
        io.observe(hero);
        return () => io.disconnect();
    }, []);
    if (!show) return null;
    return (
        <StickyCta>
            <button onClick={() => scrollToId('hero', '#hero-med')} className="flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3 text-[15px] font-semibold text-white">
                <Search className="h-4 w-4 shrink-0" /> {L('ওষুধ খুঁজুন', 'Find medicine')}
            </button>
            {/* the old #roles section is no longer on the homepage — "আপনি কে?" now means the hero's portal tabs */}
            <button onClick={() => scrollToId('hero-who', '#hero-who [aria-selected=true]')} className="flex h-12 shrink-0 items-center justify-center rounded-xl px-4 text-sm font-semibold text-brand-800 ring-1 ring-brand-200">
                {L('আপনি কে?', 'Who are you?')}
            </button>
        </StickyCta>
    );
}
