// Homepage (owner's reference design 2026-11-16/17): "one clinic with every service" — header → hero with ONE search →
// service tiles (overlapping the hero) → trust strip → popular services → every portal + the AI helper side by side →
// what people say (নমুনা) → community, app, FAQ → footer. Everything opens something that works today; services not
// built yet (নার্সিং / হোম কেয়ার, ফিজিওথেরাপি) say "শীঘ্রই" instead of a dead link.
// Motion: sections rise in once as they scroll into view (<Reveal>), hero cards drift slowly, the search types its own
// examples — all off with "reduce motion" (index.css). The hero picture is the product itself, one portal at a time
// (রোগী → ফার্মেসি → ডাক্তার → সাপ্লায়ার; auto-change with a filling tab bar, swipe, pause on hover/focus), never stock
// photos of people who don't exist.

import { Children, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Stethoscope, Pill, HeartHandshake, FlaskConical, Hospital, ShieldCheck, Headphones, CreditCard, Search, ArrowRight, Store,
    MessagesSquare, BellRing, Package, CalendarClock, MapPin, Star, Check, BadgeCheck, Clock, PlayCircle, Phone, MessageCircle,
} from 'lucide-react';
import { requestTour } from '../tour/Tour';
import { supportWhatsApp } from '../lib/support';
import { useT, PhoneFrame, Scribble } from './parts';
import MedicineSearch from './MedicineSearch';
import { CardArt, MINI, PEOPLE, AVATARS } from './HomeArt';
import { BRAND } from './content';
import { chamberDayOf, queueOf } from '../mock/slices/chamberDay';
import { cx, digits } from '../lib/format';
import { motionOff } from '../lib/motion';
import { SwapIn } from '../ui/Motion';

const n = (v) => digits(v, 'bn');

// Motion budget (docs/cross/motion-and-guidance.md §2.4): one-by-one only for short rows; a long row, or a weak phone
// (html.lite-motion), rises in as one block — the CSS stagger animates every child and lite-motion would leave them hidden.
const STAGGER_MAX = 8;
const lite = () => typeof document !== 'undefined' && document.documentElement.classList.contains('lite-motion');

/** True while `ref` is on screen and the browser tab is visible — looping hero motion runs only then (§2.8). */
function useLive(ref) {
    const [onScreen, setOnScreen] = useState(true);
    const [shown, setShown] = useState(() => typeof document === 'undefined' || !document.hidden);
    useEffect(() => {
        const f = () => setShown(!document.hidden);
        document.addEventListener('visibilitychange', f);
        const el = ref.current;
        if (!el || typeof IntersectionObserver === 'undefined') return () => document.removeEventListener('visibilitychange', f);
        const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0 });
        io.observe(el);
        return () => {
            io.disconnect();
            document.removeEventListener('visibilitychange', f);
        };
    }, [ref]);
    return onScreen && shown;
}

/** Rises in once when it scrolls into view (stagger = its children one after another). Visible at once without IO. */
export function Reveal({ as: Tag = 'div', className, stagger = false, rootRef, children, ...rest }) {
    const oneByOne = stagger && Children.count(children) <= STAGGER_MAX && !lite();
    const ref = useRef(null);
    const setRef = (el) => {
        ref.current = el;
        if (rootRef) rootRef.current = el;
    };
    const [on, setOn] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof IntersectionObserver === 'undefined') return setOn(true);
        const io = new IntersectionObserver(
            ([e]) => {
                if (e.isIntersecting) {
                    setOn(true);
                    io.disconnect();
                }
            },
            { rootMargin: '0px 0px -8% 0px' },
        );
        io.observe(el);
        return () => io.disconnect();
    }, []);
    return (
        <Tag ref={setRef} className={cx(oneByOne ? 'reveal-stagger' : 'reveal', on && 'is-in', className)} {...rest}>
            {children}
        </Tag>
    );
}

// Tailwind needs whole class names, so each breakpoint is spelled out.
const SWIPE_OFF = {
    sm: 'sm:mx-0 sm:my-0 sm:grid sm:overflow-visible sm:px-0 sm:py-0',
    md: 'md:mx-0 md:my-0 md:grid md:overflow-visible md:px-0 md:py-0',
};
const SWIPE_ITEM = { sm: 'sm:w-auto', md: 'md:w-auto' };
const SWIPE_PAGE_OFF = { sm: 'sm:contents', md: 'md:contents' };
const DOTS_OFF = { sm: 'sm:hidden', md: 'md:hidden' };

/**
 * Cards to read (opinions, doctors, services): a swipe row with dots on phones, a normal grid from `at` up.
 * The next card peeks in so people know there is more. rows=2 keeps two cards stacked per swipe.
 * Menus (service tiles, portals) stay grids — every choice should be visible without swiping.
 */
export function SwipeRow({ children, at = 'md', rows = 1, className }) {
    const ref = useRef(null);
    const [page, setPage] = useState(0);
    const items = Children.toArray(children);
    const pages = Math.ceil(items.length / rows);
    const onScroll = () => {
        const el = ref.current;
        const max = el.scrollWidth - el.clientWidth;
        if (max > 0) setPage(Math.round((el.scrollLeft / max) * (pages - 1)));
    };
    const go = (i) => {
        const el = ref.current;
        const still = motionOff(); // OS setting or the person's "নড়াচড়া কম"
        el.scrollTo({ left: ((el.scrollWidth - el.clientWidth) * i) / Math.max(1, pages - 1), behavior: still ? 'auto' : 'smooth' });
    };
    return (
        <>
            <Reveal
                stagger
                rootRef={ref}
                onScroll={onScroll}
                className={cx('no-scrollbar snap-row -mx-4 -my-2 flex gap-3 overflow-x-auto px-4 py-2', SWIPE_OFF[at], className)}
            >
                {rows === 1
                    ? items.map((c, i) => (
                          <div key={c.key ?? i} className={cx('flex w-[86%] shrink-0 *:w-full', SWIPE_ITEM[at])}>
                              {c}
                          </div>
                      ))
                    : // a phone page holds `rows` cards; on wider screens the page box melts away (display: contents) into the grid
                      Array.from({ length: pages }, (_, p) => (
                          <div key={p} className={cx('flex w-[86%] shrink-0 flex-col gap-3', SWIPE_PAGE_OFF[at])}>
                              {items.slice(p * rows, p * rows + rows).map((c, i) => (
                                  <div key={c.key ?? i} className="flex flex-1 *:w-full">
                                      {c}
                                  </div>
                              ))}
                          </div>
                      ))}
            </Reveal>
            {pages > 1 && (
                <div className={cx('mt-2 flex justify-center', DOTS_OFF[at])}>
                    {Array.from({ length: pages }, (_, i) => (
                        <button key={i} type="button" onClick={() => go(i)} aria-label={`${n(i + 1)} নম্বরে যান`} aria-current={i === page} className="grid h-7 w-7 place-items-center">
                            <span className={cx('h-2 rounded-full transition-all', i === page ? 'w-5 bg-brand-600' : 'w-2 bg-slate-300')} />
                        </button>
                    ))}
                </div>
            )}
        </>
    );
}

/** Types example searches one after another (static first example with reduced motion). */
function useTyped(list, active = true) {
    const [text, setText] = useState(list[0]);
    useEffect(() => {
        if (!active || motionOff()) return setText(list[0]);
        let i = 0;
        let ch = 0;
        let dir = 1;
        let t;
        const step = () => {
            const w = list[i];
            ch += dir;
            setText(w.slice(0, ch));
            if (dir > 0 && ch >= w.length) {
                dir = -1;
                t = setTimeout(step, 1600);
                return;
            }
            if (dir < 0 && ch <= 0) {
                dir = 1;
                i = (i + 1) % list.length;
            }
            t = setTimeout(step, dir > 0 ? 70 : 30);
        };
        t = setTimeout(step, 600);
        return () => clearTimeout(t);
    }, [list, active]);
    return text;
}

/* ---------------------------------------------------------------- hero */

const MODES = [
    { k: 'doctor', bn: 'ডাক্তার', icon: Stethoscope, examples: ['শিশুর জ্বরের ডাক্তার মিরপুর', 'গাইনি বিশেষজ্ঞ — মহিলা ডাক্তার', 'ডায়াবেটিসের ডাক্তার আজ বসেন'] },
    { k: 'medicine', bn: 'ওষুধ', icon: Pill },
    { k: 'lab', bn: 'ল্যাব টেস্ট', icon: FlaskConical, examples: ['CBC টেস্টের দাম', 'সুগার টেস্ট কাছে', 'থাইরয়েড টেস্ট'] },
    { k: 'hospital', bn: 'হাসপাতাল', icon: Hospital, examples: ['কাছের হাসপাতাল', 'অ্যাম্বুলেন্স'] },
];

export function HomeHero() {
    const navigate = useNavigate();
    const [mode, setMode] = useState('doctor');
    const [q, setQ] = useState('');
    const cur = MODES.find((m) => m.k === mode);
    const heroRef = useRef(null);
    const live = useLive(heroRef); // scrolled past or tab hidden → the typing, the caret and the slides wait
    const typed = useTyped(cur.examples || [''], !q && mode !== 'medicine' && live);
    const go = (e) => {
        e?.preventDefault();
        const s = q.trim();
        // each search goes to its own public page (one page per job)
        const page = { doctor: '/doctors', medicine: '/medicines', lab: '/lab-tests', hospital: '/hospitals' }[mode] || '/doctors';
        navigate(`${page}${s ? `?q=${encodeURIComponent(s)}` : ''}`);
    };
    return (
        <section ref={heroRef} id="hero" aria-labelledby="hero-h" className="relative overflow-hidden bg-canvas pb-20 sm:pb-24">
            <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-brand-300/25 blur-3xl" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-24 top-10 h-[28rem] w-[28rem] rounded-full bg-sky-300/25 blur-3xl" aria-hidden="true" />
            <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 sm:pt-12 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7">
                    <span className="anim-rise inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-brand-800 shadow-sm ring-1 ring-brand-100">
                        <BadgeCheck className="h-3.5 w-3.5" /> BM&DC যাচাই করা ডাক্তার · কাছের ফার্মেসি · এক জায়গায়
                    </span>
                    <h1 id="hero-h" className="anim-rise font-display mt-4 text-[2.15rem] leading-[1.18] text-ink sm:text-[3rem] lg:text-[3.25rem]">
                        আপনার পরিবারের জন্য <Scribble>একটি সম্পূর্ণ</Scribble> স্বাস্থ্যসেবা প্ল্যাটফর্ম
                    </h1>
                    <p className="anim-rise mt-4 max-w-xl text-[16px] leading-relaxed text-slate-600 sm:text-lg">ডাক্তার, ওষুধ, ল্যাব টেস্ট, ফার্মেসি — সব এক জায়গায়, আরও সহজে। খুঁজতে লগইন লাগে না।</p>

                    {/* ONE search; the chips under it choose what to search */}
                    <div className="anim-rise mt-6">
                        {/* chip changes what the box searches: the box fades in (SwapIn) only when it really changes */}
                        <SwapIn k={mode === 'medicine' ? 'medicine' : 'text'}>
                        {mode === 'medicine' ? (
                            <div className="rounded-3xl bg-white p-2 shadow-xl ring-1 ring-line">
                                <MedicineSearch />
                            </div>
                        ) : (
                            <form onSubmit={go} className="flex items-center gap-2 rounded-full bg-white p-1.5 pl-5 shadow-xl ring-1 ring-line focus-within:ring-2 focus-within:ring-brand-500">
                                <Search className="h-5 w-5 shrink-0 text-brand-700" />
                                <span className="relative min-w-0 flex-1">
                                    <input value={q} onChange={(e) => setQ(e.target.value)} aria-label={`${cur.bn} খুঁজুন`} className="h-12 w-full bg-transparent text-[16px] outline-none" />
                                    {!q && (
                                        <span className={cx(live && 'type-caret', 'pointer-events-none absolute inset-y-0 left-0 flex items-center truncate text-[16px] text-slate-400')} aria-hidden="true">
                                            যেমন: {typed}
                                        </span>
                                    )}
                                </span>
                                <button type="submit" className="press h-12 shrink-0 rounded-full bg-brand-700 px-6 text-[15px] font-semibold text-white shadow-sm hover:bg-brand-800">
                                    খুঁজুন
                                </button>
                            </form>
                        )}
                        </SwapIn>
                        <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="কী খুঁজবেন">
                            {MODES.map((m) => (
                                <button key={m.k} type="button" role="tab" aria-selected={mode === m.k} onClick={() => (setMode(m.k), setQ(''))} className={cx('press inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ring-1', mode === m.k ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-line hover:ring-brand-300')}>
                                    <m.icon className="h-4 w-4" /> {m.bn}
                                </button>
                            ))}
                            <span className="inline-flex h-10 items-center gap-1.5 rounded-full border border-dashed border-line px-3 text-sm text-slate-400" title="শীঘ্রই">
                                <HeartHandshake className="h-4 w-4" /> নার্সিং · শীঘ্রই
                            </span>
                        </div>
                    </div>
                </div>
                <div className="relative min-w-0 lg:col-span-5">
                    <HeroStage live={live} />
                </div>
            </div>
        </section>
    );
}

/** Phone-screen rows (one look for every slide). tone: ok / warn / bad / plain. */
const ROW_TONE = { ok: 'bg-emerald-50 text-emerald-800', warn: 'bg-amber-50 text-amber-800', bad: 'bg-rose-50 text-rose-800', plain: 'bg-slate-50 text-slate-700' };
function ScreenRows({ rows }) {
    return rows.map(([m, t, tone]) => (
        <div key={m} className={cx('flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[11px]', ROW_TONE[tone])}>
            <span className="min-w-0 truncate font-medium">{m}</span>
            <span className="shrink-0">{t}</span>
        </div>
    ));
}

/** Patient: today's live serial from the real chamber data + the day's medicine times. */
function PatientScreen() {
    const st = useT();
    const d = (st.doctors || []).find((x) => x.id === 'd1');
    const ch = d?.chambers?.find((c) => c.id === 'c1');
    const q = ch ? queueOf(st, d.id, ch.id) : [];
    const inside = q.find((a) => a.status === 'in');
    const waiting = q.filter((a) => ['waiting', 'confirmed'].includes(a.status)).length;
    const live = ch && chamberDayOf(st, ch.id).status === 'arrived';
    return (
        <>
            <div className="text-[11px] text-muted">শুভ সন্ধ্যা, নাসরিন</div>
            <div className="rounded-2xl bg-brand-700 p-3 text-white">
                <div className="flex items-center gap-1.5 text-[10px] text-white/85">
                    <span className="pulse-ring h-1.5 w-1.5 rounded-full bg-emerald-300" /> {live ? 'ডাক্তার এখন বসছেন' : 'আজকের চেম্বার'}
                </div>
                <div className="mt-0.5 text-[13px] font-semibold">{d?.name}</div>
                <div className="text-[10px] text-white/80">{ch?.name}</div>
                <div className="mt-2 flex items-end justify-between">
                    <div>
                        <div className="text-[10px] text-white/80">এখন চলছে</div>
                        <div className="text-3xl font-bold tabular-nums leading-none">{inside ? n(inside.serial) : '—'}</div>
                    </div>
                    <div className="text-right text-[10px] text-white/85">
                        লাইনে {n(waiting)} জন
                        <div className="font-semibold text-white">বাড়ি থেকে দেখুন</div>
                    </div>
                </div>
            </div>
            <ScreenRows rows={[['Seclo 20 — খেয়েছেন', 'সকাল ৮টা', 'ok'], ['Napa 500 — বাকি', 'দুপুর ২টা', 'warn'], ['বাবার প্রেশারের ওষুধ', 'রাত ৯টা', 'plain']]} />
            <div className="rounded-xl bg-white p-2.5 text-[11px] ring-1 ring-line">
                <div className="font-semibold">ফলো-আপ: শুক্রবার</div>
                <div className="text-muted">ডাক্তার জানতে চাইবেন কেমন আছেন</div>
            </div>
        </>
    );
}

/** Pharmacy: today's sale with hourly bars, what needs doing, the 4 quick buttons. */
function PharmacyScreen() {
    const bars = [3, 5, 4, 8, 6, 9, 7, 10];
    return (
        <>
            <div className="text-[11px] text-muted">সেবা ফার্মেসি · আজ</div>
            <div className="rounded-2xl bg-brand-700 p-3 text-white">
                <div className="text-[10px] text-white/85">আজকের বিক্রি</div>
                <div className="flex items-end justify-between">
                    <div className="text-2xl font-bold tabular-nums leading-tight">৳{n('12,450')}</div>
                    <div className="flex h-8 items-end gap-0.5" aria-hidden="true">
                        {bars.map((h, i) => (
                            <span key={i} className="w-1.5 rounded-sm bg-white/70" style={{ height: `${h * 10}%` }} />
                        ))}
                    </div>
                </div>
                <div className="mt-1 text-[10px] text-white/85">{n(64)}টা মেমো · নগদ মিলেছে ✓</div>
            </div>
            <ScreenRows rows={[['Napa 500 — স্টক কম', `${n(12)} পাতা`, 'warn'], ['করিম — বাকি ৳' + n(850), 'আজ দেবেন', 'plain'], ['মেয়াদ শেষ হবে', `${n(3)}টা ওষুধ`, 'bad']]} />
            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-semibold">
                {['বিক্রি', 'বাকি আদায়', 'খরচ', 'নেই — লিখি'].map((x, i) => (
                    <div key={x} className={cx('rounded-xl py-2 text-center', i === 0 ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-200' : 'bg-white ring-1 ring-line')}>
                        {x}
                    </div>
                ))}
            </div>
        </>
    );
}

/** Doctor: today's chamber queue, who is inside, the next online call. */
function DoctorScreen() {
    const line = [
        [3, 'রহিমা বেগম', 'ভেতরে', 'bg-emerald-100 text-emerald-800'],
        [4, 'জামাল উদ্দিন', 'অপেক্ষায়', 'bg-amber-100 text-amber-800'],
        [5, 'সুমি আক্তার', 'আসছেন', 'bg-slate-100 text-slate-700'],
    ];
    return (
        <>
            <div className="text-[11px] text-muted">শুভ সন্ধ্যা, ডা. মাহমুদুল</div>
            <div className="rounded-2xl bg-brand-700 p-3 text-white">
                <div className="flex items-center gap-1.5 text-[10px] text-white/85">
                    <span className="pulse-ring h-1.5 w-1.5 rounded-full bg-emerald-300" /> চেম্বার চলছে
                </div>
                <div className="mt-1 flex items-end justify-between">
                    <div>
                        <div className="text-[10px] text-white/80">আজ দেখেছেন</div>
                        <div className="text-2xl font-bold tabular-nums leading-tight">{n(14)} জন</div>
                    </div>
                    <div className="text-right text-[10px] text-white/85">
                        বাকি {n(9)} জন
                        <div className="font-semibold text-white">অনলাইন কল {n('৪:৩০')}</div>
                    </div>
                </div>
            </div>
            {line.map(([s, name, st, tone]) => (
                <div key={s} className="flex items-center gap-2 rounded-xl bg-white px-2.5 py-2 text-[11px] ring-1 ring-line">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-50 font-bold text-brand-800">{n(s)}</span>
                    <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                    <span className={cx('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold', tone)}>{st}</span>
                </div>
            ))}
            <div className="rounded-xl bg-brand-50 py-2 text-center text-[11px] font-semibold text-brand-800 ring-1 ring-brand-200">পরের জনকে ডাকুন ও দেখুন</div>
        </>
    );
}

/** Supplier / MR: today's route, orders and collection. */
function SupplierScreen() {
    return (
        <>
            <div className="text-[11px] text-muted">MR রুট · মিরপুর</div>
            <div className="rounded-2xl bg-brand-700 p-3 text-white">
                <div className="flex items-end justify-between">
                    <div>
                        <div className="text-[10px] text-white/80">আজকের দোকান</div>
                        <div className="text-2xl font-bold tabular-nums leading-tight">
                            {n(5)}<span className="text-sm font-semibold text-white/80">/{n(8)}</span>
                        </div>
                    </div>
                    <div className="text-right text-[10px] text-white/85">
                        অর্ডার ৳{n('18,600')}
                        <div className="font-semibold text-white">আদায় ৳{n('12,000')}</div>
                    </div>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
                    <div className="h-full w-[62%] rounded-full bg-emerald-300" />
                </div>
            </div>
            <ScreenRows rows={[['রহমান ফার্মেসি — অর্ডার', '৳' + n('4,200'), 'ok'], ['নিউ লাইফ — বাকি', '৳' + n('3,000'), 'bad'], ['শাপলা মেডিকো — পরের', `${n(5)} মিনিট`, 'plain']]} />
            <div className="rounded-xl bg-white p-2.5 text-[11px] ring-1 ring-line">
                <div className="font-semibold">“আগের মতো” অর্ডার</div>
                <div className="text-muted">দোকানের শেষ অর্ডার — এক চাপে</div>
            </div>
        </>
    );
}

const HERO_MS = 6500; // how long one portal slide stays

/** One slide per portal: its phone screen, two cards + one badge around the phone, a hand-written line. */
const HERO_SLIDES = [
    {
        k: 'patient', bn: 'রোগী', icon: HeartHandshake, to: '/patient', go: 'রোগীর অ্যাপ দেখুন', Screen: PatientScreen,
        line: ['সুস্থ থাকুন,', 'সুখে থাকুন'], stage: 'from-brand-100/80 to-sky-100/80',
        cards: [{ icon: Store, tone: 'bg-brand-50 text-brand-700', b: 'Napa 500 আছে', s: 'কাছের ৩টা দোকানে' }, { icon: BellRing, tone: 'bg-amber-50 text-amber-700', b: 'আর ২ জন — রওনা দিন', s: 'অ্যাপে জানাবে, SMS লাগবে না' }],
        badge: { icon: ShieldCheck, t: 'BM&DC যাচাই করা' },
        act: { who: 'রোগী বা পরিবারের কেউ?', main: 'ডাক্তার খুঁজুন', mainTo: '/doctors', tour: 'patient', help: 'বুকিং বা ওষুধ খুঁজতে সাহায্য লাগলে লিখুন', wa: 'আসসালামু আলাইকুম। ডাক্তার বা ওষুধ খুঁজতে একটু সাহায্য দরকার।' },
    },
    {
        k: 'pharmacy', bn: 'ফার্মেসি', icon: Pill, to: '/for/pharmacy', go: 'ফার্মেসির জন্য দেখুন', Screen: PharmacyScreen,
        line: ['খাতার চেয়ে', 'অনেক দ্রুত'], stage: 'from-emerald-100/80 to-lime-50',
        cards: [{ icon: Package, tone: 'bg-brand-50 text-brand-700', b: 'মেমোর মাল স্টকে উঠল', s: 'সাপ্লায়ারের অর্ডার থেকে' }, { icon: BellRing, tone: 'bg-amber-50 text-amber-700', b: 'করিমকে মনে করানো হলো', s: 'বাকি ৳৮৫০ · অ্যাপে / SMS' }],
        badge: { icon: Check, t: 'দিনশেষ মিলেছে' },
        act: { who: 'ফার্মেসির মালিক?', main: '১৪ দিন ফ্রি চালু করুন', mainTo: '/join?as=pharmacy', tour: 'owner', help: 'সেটআপ আমরা করে দেব — ফোনে, বা দোকানে এসে', wa: 'আসসালামু আলাইকুম। আমার ফার্মেসিতে NKPharmix চালু করতে চাই। দোকানের নাম: … এলাকা: …' },
    },
    {
        k: 'doctor', bn: 'ডাক্তার', icon: Stethoscope, to: '/for/doctor', go: 'ডাক্তারের জন্য দেখুন', Screen: DoctorScreen,
        line: ['রোগীতে মন দিন,', 'বাকিটা আমরা'], stage: 'from-sky-100/80 to-brand-50',
        cards: [{ icon: MessagesSquare, tone: 'bg-sky-50 text-sky-700', b: 'উপসর্গ আগেই লেখা', s: 'রোগী আসার আগে পড়ে নিন' }, { icon: Pill, tone: 'bg-brand-50 text-brand-700', b: 'Rx সোজা ফার্মেসিতে', s: 'কোড দিলেই ওষুধ তৈরি' }],
        badge: { icon: CalendarClock, t: 'চেম্বার + অনলাইন' },
        act: { who: 'আপনি ডাক্তার?', main: 'ফ্রি প্রোফাইল খুলুন', mainTo: '/join?as=doctor', tour: 'doctor', help: 'চেম্বার, ফি আর সিরিয়াল আমরা সাজিয়ে দেব', wa: 'আসসালামু আলাইকুম। আমি ডাক্তার, আমার চেম্বার NKPharmix-এ যুক্ত করতে চাই। বিভাগ: … চেম্বার: …' },
    },
    {
        k: 'supplier', bn: 'সাপ্লায়ার', icon: Package, to: '/for/supplier', go: 'সাপ্লায়ারের জন্য দেখুন', Screen: SupplierScreen,
        line: ['রুট, অর্ডার, আদায়', 'এক জায়গায়'], stage: 'from-amber-50 to-brand-100/70',
        cards: [{ icon: Store, tone: 'bg-brand-50 text-brand-700', b: 'নতুন অর্ডার এল', s: 'সেবা ফার্মেসি · ৳৬,৩০০' }, { icon: CreditCard, tone: 'bg-emerald-50 text-emerald-700', b: 'আদায় হলো ৳১২,০০০', s: 'হিসাব নিজে থেকে মিলল' }],
        badge: { icon: MapPin, t: 'MR রুট ম্যাপে' },
        act: { who: 'সাপ্লায়ার বা MR?', main: 'ফ্রি শুরু করুন', mainTo: '/join?as=supplier', tour: 'supplier', help: 'আপনার দোকান আর ওষুধের লিস্ট আমরা তুলে দেব', wa: 'আসসালামু আলাইকুম। আমি সাপ্লায়ার / MR, NKPharmix-এ যুক্ত হতে চাই। প্রতিষ্ঠান: … এলাকা: …' },
    },
];

const HERO_KEY = 'care-ui-hero-portal'; // the portal this visitor picked last time (per browser; a convenience only)
const heroStart = () => {
    try {
        const j = HERO_SLIDES.findIndex((x) => x.k === localStorage.getItem(HERO_KEY));
        return j < 0 ? 0 : j;
    } catch {
        return 0;
    }
};

/** Under the phone: "who are you?" with that portal's drawn person, ONE main button, the 2-minute tour, and a human to
 *  call — most shop owners and doctors would rather talk than fill a form. WhatsApp is real (lib/support.js), the
 *  phone number is still a sample (BRAND.supportPhone). */
function HeroAction({ s }) {
    const Face = PEOPLE[s.k];
    const a = s.act;
    return (
        <div key={s.k} className="hero-screen-in mt-3 rounded-3xl bg-white p-3.5 shadow-card ring-1 ring-line">
            <div className="flex items-center gap-3">
                <span className="h-12 w-12 shrink-0 overflow-hidden rounded-2xl" aria-hidden="true">
                    {Face && <Face />}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="text-[15px] font-semibold leading-snug text-ink">{a.who}</div>
                    <Link to={s.to} className="text-[13px] font-medium text-brand-700 underline-offset-2 hover:underline">
                        {s.go} →
                    </Link>
                </div>
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                <Link to={a.mainTo} className="press flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-brand-700 px-3 text-[15px] font-semibold text-white shadow-sm hover:bg-brand-800">
                    {a.main} <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
                <button type="button" onClick={() => requestTour(a.tour)} className="press flex h-12 items-center gap-1.5 rounded-2xl bg-brand-50 px-3.5 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-100">
                    <PlayCircle className="h-4.5 w-4.5" /> ২ মিনিটের ডেমো
                </button>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-canvas px-2.5 py-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700" aria-hidden="true">
                    <Headphones className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0 flex-1 text-[12px] leading-tight">
                    <b className="block text-ink">{a.help}</b>
                    <span className="text-muted">WhatsApp {BRAND.whatsapp} · {BRAND.supportHours[0]}</span>
                </span>
                <a href="tel:+8801723826340" aria-label={`ফোন করুন ${BRAND.supportPhone}`} title="ফোন নম্বর এখনো নমুনা" className="press grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-line hover:ring-brand-300">
                    <Phone className="h-4.5 w-4.5" />
                </a>
                {/* real number; the first message is already written for this portal (the person can edit it before sending) */}
                <a href={supportWhatsApp(a.wa)} target="_blank" rel="noreferrer" aria-label={`WhatsApp-এ লিখুন ${BRAND.whatsapp}`} className="press grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
                    <MessageCircle className="h-4.5 w-4.5" />
                </a>
            </div>
        </div>
    );
}

/** Floating card around the phone (outer div drifts, inner div pops in — two transforms, two elements). The left card
 *  sits over the screen's rows, never over the big number card at the top of the screen. */
function StageCard({ c, className, drift, delay, still }) {
    return (
        <div className={cx('absolute', drift, className)} style={still}>
            <div className={cx('hero-pop-in flex items-center gap-2 rounded-2xl bg-white p-2.5 shadow-xl ring-1 ring-line', delay)}>
                <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', c.tone)}>
                    <c.icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0 text-[12px] leading-tight">
                    <b className="block">{c.b}</b>
                    <span className="text-muted">{c.s}</span>
                </span>
            </div>
        </div>
    );
}

/** The hero picture: the product itself, one portal at a time. Changes every 6.5 s (the tab bar fills), stops while
 *  the pointer / focus is on it or the tab is hidden, swipe on a phone, tabs to jump. Reduced motion: no auto-change. */
function HeroStage({ live = true }) {
    const [i, setI] = useState(heroStart);
    const [hold, setHold] = useState(false);
    const [hidden, setHidden] = useState(false);
    const touch = useRef(null);
    useEffect(() => {
        const f = () => setHidden(document.hidden);
        document.addEventListener('visibilitychange', f);
        return () => document.removeEventListener('visibilitychange', f);
    }, []);
    const go = (to) => setI((to + HERO_SLIDES.length) % HERO_SLIDES.length);
    // Timer (not the bar's animationend — background tabs don't fire it); a pause keeps the time already shown.
    const reduce = useRef(motionOff()).current; // OS setting or "নড়াচড়া কম": no auto-change
    const left = useRef(HERO_MS);
    useEffect(() => {
        left.current = HERO_MS;
    }, [i]);
    useEffect(() => {
        if (reduce || hold || hidden || !live) return undefined;
        const at = Date.now();
        const t = setTimeout(() => go(i + 1), left.current);
        return () => {
            clearTimeout(t);
            left.current = Math.max(0, left.current - (Date.now() - at));
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [i, hold, hidden, reduce, live]);
    const s = HERO_SLIDES[i];
    const [c1, c2] = s.cards;
    // off screen / hidden tab: the drifting phone and cards stop where they are (no jump when they come back)
    const still = live ? undefined : { animationPlayState: 'paused' };
    return (
        <div
            className={cx('mx-auto max-w-[420px]', (hold || hidden || !live) && 'hero-paused')}
            onMouseEnter={() => setHold(true)}
            onMouseLeave={() => setHold(false)}
            onFocus={() => setHold(true)}
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHold(false)}
        >
            <div
                className="relative h-[464px] sm:h-[480px]"
                role="tabpanel"
                id="hero-slide"
                aria-label={`${s.bn} — অ্যাপে যা দেখবেন (নমুনা)`}
                onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
                onTouchEnd={(e) => {
                    const dx = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX);
                    if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
                    touch.current = null;
                }}
            >
                {/* soft stage behind the phone (its colour changes with the portal) */}
                <div className={cx('absolute inset-x-6 bottom-6 top-10 rounded-[3rem] bg-gradient-to-br ring-1 ring-white/60 transition-colors duration-700', s.stage)} aria-hidden="true" />
                <span key={`l-${s.k}`} className="hero-pop-in font-display absolute -right-1 top-0 rotate-[-6deg] text-right text-lg text-brand-800 sm:text-xl" aria-hidden="true">
                    {s.line[0]} <br className="sm:hidden" />
                    {s.line[1]}
                </span>
                {/* on a phone the hand-written line takes 2 rows, so the phone sits lower there */}
                <div className="anim-float absolute left-1/2 top-14 -translate-x-1/2 sm:top-8" style={still}>
                    <PhoneFrame className="!w-[220px] sm:!w-[236px]" screenClass="h-[380px] sm:h-[400px]">
                        <div key={s.k} className="hero-screen-in space-y-2 px-3 pb-3">
                            <s.Screen />
                        </div>
                    </PhoneFrame>
                </div>
                <div key={`c-${s.k}`}>
                    <StageCard c={c1} drift="anim-float-slow" delay="d1" still={still} className="left-0 top-[176px] w-48 sm:-left-4" />
                    <StageCard c={c2} drift="anim-float-late" delay="d2" still={still} className="bottom-10 right-0 w-52 sm:-right-4" />
                    <div className="anim-float absolute bottom-24 left-2 hidden sm:block" style={still}>
                        <div className="hero-pop-in d3 flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-medium text-brand-800 shadow-lg ring-1 ring-line">
                            <s.badge.icon className="h-4 w-4" /> {s.badge.t}
                        </div>
                    </div>
                </div>
                <p className="absolute inset-x-0 bottom-0 text-center text-[11px] text-muted">নমুনা — অ্যাপে আপনি যেমন দেখবেন</p>
            </div>
            <div id="hero-who" className="mt-3 grid scroll-mt-24 grid-cols-4 gap-1.5" role="tablist" aria-label="কোন পোর্টাল দেখবেন">
                {HERO_SLIDES.map((x, j) => (
                    <button
                        key={x.k}
                        type="button"
                        role="tab"
                        aria-selected={j === i}
                        aria-controls="hero-slide"
                        onClick={() => {
                            go(j);
                            try {
                                localStorage.setItem(HERO_KEY, x.k); // only a real pick is remembered, not the auto-change
                            } catch {
                                /* private window — fine */
                            }
                        }}
                        className={cx('press relative flex h-11 items-center justify-center gap-1 overflow-hidden rounded-xl text-[13px] font-medium ring-1', j === i ? 'bg-white text-brand-800 shadow-sm ring-brand-200' : 'text-slate-600 ring-line hover:bg-white/70')}
                    >
                        <x.icon className="h-4 w-4 shrink-0" aria-hidden="true" /> {x.bn}
                        {j === i && <span key={`b-${i}`} className="hero-bar absolute inset-x-0 bottom-0 h-0.5 bg-brand-600" style={{ animationDuration: `${HERO_MS}ms` }} aria-hidden="true" />}
                    </button>
                ))}
            </div>
            <HeroAction s={s} />
        </div>
    );
}

/* ---------------------------------------------------------------- service tiles (overlap the hero) */

const TILES = [
    { art: 'doctor', bn: 'ডাক্তার খুঁজুন', s: 'চেম্বার ও অনলাইন', to: '/doctors' },
    { art: 'medicine', bn: 'ওষুধ খুঁজুন', s: 'কাছের দোকানে আছে?', to: '/#hero', med: true },
    { art: 'lab', bn: 'ল্যাব টেস্ট', s: 'দাম ও বুকিং', to: '/lab-tests' },
    { art: 'hospital', bn: 'হাসপাতাল', s: 'ও অ্যাম্বুলেন্স', to: '/hospitals' },
    { art: 'nursing', bn: 'নার্সিং ও হোম কেয়ার', s: 'শীঘ্রই', soon: true },
    { art: 'physio', bn: 'ফিজিওথেরাপি', s: 'শীঘ্রই', soon: true },
];

export function ServiceTiles() {
    const { notify } = useT();
    return (
        <section aria-label="সেবা" className="relative z-10 mx-auto -mt-14 max-w-6xl px-4 sm:-mt-16">
            <Reveal stagger className="grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
                {TILES.map((t) => {
                    const Art = MINI[t.art];
                    const inner = (
                        <>
                            <span className="tile-icon block h-16 w-16">
                                <Art />
                            </span>
                            <span className="mt-2.5 text-center text-[13px] font-semibold leading-tight sm:text-[15px]">{t.bn}</span>
                            <span className={cx('mt-0.5 text-center text-[11px]', t.soon ? 'rounded-full bg-slate-100 px-2 font-medium text-slate-500' : 'text-muted')}>{t.s}</span>
                        </>
                    );
                    const cls = 'tile lift flex min-h-32 flex-col items-center justify-center rounded-3xl bg-white p-3 shadow-card ring-1 ring-line';
                    return t.soon ? (
                        <button key={t.bn} type="button" onClick={() => notify(`${t.bn} — শীঘ্রই আসছে। এখন ডাক্তার, ওষুধ আর ল্যাব টেস্ট চালু আছে।`, 'info')} className={cls}>
                            {inner}
                        </button>
                    ) : t.med ? (
                        <button key={t.bn} type="button" onClick={() => document.getElementById('hero')?.scrollIntoView({ behavior: 'smooth' })} className={cls}>
                            {inner}
                        </button>
                    ) : (
                        <Link key={t.bn} to={t.to} className={cls}>
                            {inner}
                        </Link>
                    );
                })}
            </Reveal>
        </section>
    );
}

/* ---------------------------------------------------------------- trust strip (only what is true) */

export function TrustStrip() {
    const items = [
        { icon: ShieldCheck, t: 'যাচাই করা ডাক্তার', s: 'BM&DC নম্বর খোলা', tone: 'text-emerald-600' },
        { icon: Headphones, t: 'সাপোর্ট', s: BRAND.supportPhone, tone: 'text-sky-600' },
        { icon: CreditCard, t: 'bKash · Nagad · কার্ড', s: 'চেম্বারের ফি চেম্বারেও', tone: 'text-violet-600' },
        { icon: Clock, t: 'বাড়ি থেকে লাইভ সিরিয়াল', s: 'বসে থাকতে হয় না', tone: 'text-amber-600' },
    ];
    return (
        <Reveal as="section" aria-label="কেন ভরসা করবেন" className="mx-auto mt-6 max-w-6xl px-4">
            {/* phone: a compact 2×2 — trust facts should all be seen at once, not swiped */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line sm:gap-4 sm:p-5 lg:grid-cols-4 lg:divide-x lg:divide-line lg:gap-0">
                {items.map((x) => (
                    <div key={x.t} className="flex items-start gap-2 sm:items-center sm:gap-3 lg:px-5">
                        <x.icon className={cx('h-7 w-7 shrink-0 sm:h-9 sm:w-9', x.tone)} strokeWidth={1.8} />
                        <span className="min-w-0">
                            <span className="block text-[13px] font-semibold leading-snug sm:text-[15px]">{x.t}</span>
                            <span className="block text-[11px] leading-snug text-muted sm:truncate sm:text-xs">{x.s}</span>
                        </span>
                    </div>
                ))}
            </div>
        </Reveal>
    );
}

/* ---------------------------------------------------------------- popular services */

// art: a drawn scene (landing/HomeArt.jsx) — a real photo replaces it when dropped at public/img/home/<art>.webp
const POPULAR = [
    { art: 'doctor', bn: 'ডাক্তার দেখান', s: 'চেম্বারে বা অনলাইনে', to: '/doctors' },
    { art: 'queue', bn: 'লাইভ সিরিয়াল', s: 'কত নম্বর চলছে, কখন যাবেন', to: '/doctors?today=1' },
    { art: 'medicine', bn: 'ওষুধ কোথায় আছে', s: 'দাম আর কাছের দোকান', to: '/medicines' },
    { art: 'family', bn: 'বয়স্ক ও শিশুর যত্ন', s: 'পরিবারের সবার ওষুধের সময়', to: '/for/patient' },
    { art: 'packet', bn: 'মাসিক ওষুধের প্যাকেট', s: 'প্রতি মাসে নিজে থেকে রেডি', to: '/for/patient' },
    { art: 'community', bn: 'স্বাস্থ্য কমিউনিটি', s: 'প্রশ্ন, রক্ত, ল্যাবের দাম', to: '/community' },
];

export function PopularServices() {
    return (
        <section aria-labelledby="pop-h" className="mx-auto max-w-6xl px-4 py-12">
            <SectionHead id="pop-h">জনপ্রিয় সেবা</SectionHead>
            <div className="mt-7">
                <SwipeRow at="sm" rows={2} className="sm:grid-cols-2 lg:grid-cols-3">
                {POPULAR.map((p) => (
                    <Link key={p.bn} to={p.to} className="lift group flex min-h-28 items-stretch overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line sm:min-h-32">
                        {/* drawn scene (or the owner's photo) — grows a little on hover */}
                        <span className="relative w-28 shrink-0 overflow-hidden sm:w-36" aria-hidden="true">
                            <CardArt k={p.art} className="absolute inset-0 grid place-items-center p-1 transition duration-300 group-hover:scale-105" />
                        </span>
                        <span className="flex min-w-0 flex-1 items-center gap-2 p-4">
                            <span className="min-w-0 flex-1">
                                <span className="block text-[17px] font-semibold">{p.bn}</span>
                                <span className="block text-sm text-muted">{p.s}</span>
                            </span>
                            <ArrowRight className="h-5 w-5 shrink-0 text-brand-600 transition group-hover:translate-x-1" />
                        </span>
                    </Link>
                ))}
                </SwipeRow>
            </div>
        </section>
    );
}

function SectionHead({ id, children, sub }) {
    return (
        <Reveal className="text-center">
            <div className="flex items-center justify-center gap-4">
                <span className="hidden h-px w-16 bg-gradient-to-r from-transparent to-brand-300 sm:block" aria-hidden="true" />
                <h2 id={id} className="font-display text-[1.75rem] leading-tight text-ink sm:text-[2.2rem]">
                    {children}
                </h2>
                <span className="hidden h-px w-16 bg-gradient-to-l from-transparent to-brand-300 sm:block" aria-hidden="true" />
            </div>
            {sub && <p className="mx-auto mt-2 max-w-2xl text-[15px] text-muted">{sub}</p>}
        </Reveal>
    );
}

/* ---------------------------------------------------------------- every portal + the AI helper, side by side */

const PORTALS = [
    { art: 'patient', bn: 'রোগী ও পরিবার', take: 'বুকিং, ওষুধ, রেকর্ড', to: '/for/patient' },
    { art: 'doctor', bn: 'ডাক্তার', take: 'রোগী দেখুন, সিরিয়াল', to: '/for/doctor' },
    { art: 'pharmacy', bn: 'ফার্মেসি', take: 'বিক্রি, স্টক, বাকি', to: '/for/pharmacy' },
    { art: 'rural', bn: 'পল্লী চিকিৎসক', take: 'রোগী পাঠান, পরামর্শ', to: '/for/rural' },
    { art: 'supplier', bn: 'সাপ্লায়ার', take: 'অর্ডার, MR রুট', to: '/for/supplier' },
    { art: 'lab', bn: 'ল্যাব ও হাসপাতাল', take: 'টেস্ট, রিপোর্ট', to: '/for/lab' },
    { art: 'nurse', bn: 'নার্স ও কেয়ারগিভার', take: 'সেবা দিন — শীঘ্রই', soon: true },
    { art: 'partner', bn: 'এলাকার পার্টনার', take: 'দোকান যুক্ত করে আয়', to: '/for/partner' },
];

export function Ecosystem() {
    const { notify } = useT();
    return (
        <section aria-labelledby="eco-h" className="mx-auto max-w-6xl px-4 pb-12">
            <div className="grid gap-4 lg:grid-cols-12">
                <Reveal className="rounded-[2rem] bg-white p-5 shadow-card ring-1 ring-line sm:p-6 lg:col-span-7">
                    <h2 id="eco-h" className="font-display text-center text-[1.6rem] leading-tight sm:text-[1.9rem]">
                        সেবা নিন · সেবা দিন
                    </h2>
                    <p className="mt-1 text-center text-sm text-muted">একই প্ল্যাটফর্মে সবাই যুক্ত — আপনি যে-ই হন, আপনার জায়গা আছে</p>
                    <Reveal stagger className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {PORTALS.map((p) => {
                            const Art = PEOPLE[p.art];
                            const body = (
                                <>
                                    <span className="tile-icon block h-14 w-14">
                                        <Art />
                                    </span>
                                    <span className="mt-2 text-center text-[14px] font-semibold leading-tight">{p.bn}</span>
                                    <span className="mt-0.5 text-center text-[11px] text-muted">{p.take}</span>
                                </>
                            );
                            const cls = 'tile lift flex flex-col items-center rounded-2xl bg-canvas p-3 ring-1 ring-line';
                            return p.soon ? (
                                <button key={p.bn} type="button" onClick={() => notify('নার্সিং ও হোম কেয়ার শীঘ্রই আসছে — আগ্রহ জানালে আমরা যোগাযোগ করব', 'info')} className={cls}>
                                    {body}
                                </button>
                            ) : (
                                <Link key={p.bn} to={p.to} className={cls}>
                                    {body}
                                </Link>
                            );
                        })}
                    </Reveal>
                    {/* first understand (what you can do, how you earn), then join */}
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <Link to="/for" className="press inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white">
                            কার জন্য কী আছে — আয় ও খরচ দেখুন <ArrowRight className="h-4 w-4" />
                        </Link>
                        <Link to="/join" className="press inline-flex h-11 items-center rounded-xl px-4 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50">
                            যোগ দিন
                        </Link>
                    </div>
                </Reveal>
                <AiCard />
            </div>
        </section>
    );
}

/** The helper — a drawn mascot (ours, not a stock robot); it finds the right department, never diagnoses. */
function AiCard() {
    return (
        <Reveal className="relative overflow-hidden rounded-[2rem] bg-white p-6 shadow-card ring-1 ring-line lg:col-span-5">
            {/* glows in theme colours (a white gradient would stay white in dark mode) */}
            <div className="pointer-events-none absolute -left-10 -top-10 h-48 w-48 rounded-full bg-sky-300/25 blur-3xl" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-10 right-0 h-48 w-48 rounded-full bg-brand-300/25 blur-3xl" aria-hidden="true" />
            <div className="relative z-10 max-w-[15rem]">
                <div className="text-sm font-semibold text-sky-700">স্বাস্থ্য সহকারী</div>
                <h3 className="font-display mt-1 text-[1.6rem] leading-tight">কোন ডাক্তার দেখাবেন বুঝতে পারছেন না?</h3>
                <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
                    {['সমস্যা বলুন — ঠিক বিভাগ খুঁজে দেবে', 'আগে খালি ডাক্তার দেখাবে', 'ফলো-আপ মনে করিয়ে দেবে'].map((x) => (
                        <li key={x} className="flex items-start gap-2">
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {x}
                        </li>
                    ))}
                </ul>
                <Link to="/patient/doctors?tab=ai" className="press mt-4 inline-flex h-11 items-center gap-1.5 rounded-xl bg-sky-700 px-4 text-sm font-semibold text-white">
                    জিজ্ঞেস করুন <ArrowRight className="h-4 w-4" />
                </Link>
                <p className="mt-2 text-[11px] text-muted">রোগ নির্ণয় বা ওষুধ দেয় না — সেটা ডাক্তারের কাজ</p>
            </div>
            {/* mascot: a heart with a stethoscope, waving — still on purpose: only the hero loops on this page (motion §2.3) */}
            <div className="pointer-events-none absolute -bottom-2 -right-2 w-44 sm:w-52" aria-hidden="true">
                <div className="absolute -top-9 right-16 rounded-2xl rounded-br-sm bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-md ring-1 ring-line">কীভাবে সাহায্য করতে পারি?</div>
                <svg viewBox="0 0 200 200" className="h-auto w-full">
                    <defs>
                        <linearGradient id="hb" x1="0" x2="1" y1="0" y2="1">
                            <stop offset="0" stopColor="#38bdf8" />
                            <stop offset="1" stopColor="#0e644f" />
                        </linearGradient>
                    </defs>
                    <ellipse cx="100" cy="186" rx="52" ry="8" fill="#0e644f" opacity=".12" />
                    <path d="M100 172 C 40 130, 22 96, 40 66 C 56 40, 88 42, 100 64 C 112 42, 144 40, 160 66 C 178 96, 160 130, 100 172 Z" fill="url(#hb)" />
                    <ellipse cx="80" cy="96" rx="9" ry="11" fill="#fff" />
                    <ellipse cx="120" cy="96" rx="9" ry="11" fill="#fff" />
                    <circle cx="82" cy="98" r="4.5" fill="#0f172a" />
                    <circle cx="122" cy="98" r="4.5" fill="#0f172a" />
                    <path d="M86 120 Q 100 132 114 120" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
                    <circle cx="66" cy="114" r="5" fill="#fda4af" opacity=".7" />
                    <circle cx="134" cy="114" r="5" fill="#fda4af" opacity=".7" />
                    <path d="M44 72 C 30 100, 40 130, 66 140" fill="none" stroke="#0f172a" strokeWidth="3.5" strokeLinecap="round" />
                    <circle cx="68" cy="141" r="6" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2.5" />
                    <path d="M160 70 C 176 58, 182 44, 176 34" fill="none" stroke="url(#hb)" strokeWidth="12" strokeLinecap="round" />
                </svg>
            </div>
        </Reveal>
    );
}

/* ---------------------------------------------------------------- what people say (sample) */

const SAYS = [
    { t: 'বাবার জন্য ফোনে সিরিয়াল নিলাম, কত নম্বর চলছে বাসা থেকেই দেখে গেলাম — বসে থাকতে হয়নি।', who: 'রোগীর পরিবার', where: 'মিরপুর', art: 'family' },
    { t: 'খাতার বাকি আর মেয়াদের ঝামেলা কমেছে, বিক্রির হিসাব রাতে নিজে থেকে চলে আসে।', who: 'ফার্মেসি মালিক', where: 'রংপুর', art: 'shop' },
    { t: 'দুই চেম্বার আর অনলাইন — এক অ্যাপে সব সিরিয়াল, সহকারী আর আমি একই লাইন দেখি।', who: 'ডাক্তার', where: 'ঢাকা', art: 'doctor' },
];

export function Testimonials() {
    return (
        <section aria-labelledby="say-h" className="mx-auto max-w-6xl px-4 pb-12">
            <SectionHead id="say-h" sub="নমুনা মতামত — মাঠের পরীক্ষার পর আসল মতামত বসবে">
                যাঁরা ব্যবহার করবেন, তাঁদের কথা
            </SectionHead>
            <div className="mt-7">
                <SwipeRow at="md" className="md:grid-cols-3">
                    {SAYS.map((s) => {
                        const Face = AVATARS[s.art];
                        return (
                            <figure key={s.who} className="lift flex flex-col rounded-3xl bg-white p-5 shadow-card ring-1 ring-line">
                                <div className="flex gap-0.5 text-amber-400" aria-label="৫-এ ৫ (নমুনা)">
                                    {[0, 1, 2, 3, 4].map((i) => (
                                        <Star key={i} className="h-4 w-4 fill-current" />
                                    ))}
                                </div>
                                <blockquote className="mt-3 flex-1 text-[15px] leading-relaxed text-slate-700">“{s.t}”</blockquote>
                                <figcaption className="mt-4 flex items-center gap-3 border-t border-line pt-4">
                                    <span className="block h-11 w-11 shrink-0" aria-hidden="true">
                                        <Face />
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block text-sm font-semibold">{s.who}</span>
                                        <span className="block text-xs text-muted">{s.where}</span>
                                    </span>
                                </figcaption>
                            </figure>
                        );
                    })}
                </SwipeRow>
            </div>
        </section>
    );
}

/** Kept for older imports — the AI helper now sits beside the portals (Ecosystem). */
export function AiBand() {
    return null;
}

export { MapPin };
