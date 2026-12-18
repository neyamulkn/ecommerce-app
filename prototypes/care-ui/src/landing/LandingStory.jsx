// Owner: Agent H. Homepage sections after the fold: moments, a day with the network, business band,
// trust & safety, community teaser and FAQ. Copy lives in homeContent.js / content.js.

import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, BadgeCheck, MessageCircle, Phone, ThumbsUp, Bell } from 'lucide-react';
import { cx } from '../lib/format';
import { who, typeOf, ago } from '../portals/community/lib';
import { Faq, Kicker, SampleTag, useT } from './parts';
import { BRAND, TRUST, COMMUNITY } from './content';
import { MOMENTS, DAY, BUSINESS, HOME_FAQ } from './homeContent';

/* ---------------------------------------------------------------- 4. Moments */

// 12-column editorial grid on desktop; a swipeable row on phones.
const MOMENT_SPAN = ['lg:col-span-7 lg:row-span-2', 'lg:col-span-5', 'lg:col-span-5', 'lg:col-span-4', 'lg:col-span-4', 'lg:col-span-4', 'lg:col-span-6', 'lg:col-span-6'];

const TONE = {
    feature: { box: 'bg-brand-700 text-white', when: 'text-white/70', does: 'text-white/85', go: 'text-white' },
    night: { box: 'bg-slate-900 text-white', when: 'text-marigold-300', does: 'text-white/75', go: 'text-marigold-300' },
    warm: { box: 'bg-marigold-50 border border-marigold-200 text-ink', when: 'text-marigold-800', does: 'text-slate-600', go: 'text-marigold-800' },
    tint: { box: 'bg-brand-50 border border-brand-100 text-ink', when: 'text-brand-800', does: 'text-slate-600', go: 'text-brand-800' },
    plain: { box: 'bg-white border border-line text-ink', when: 'text-slate-500', does: 'text-slate-600', go: 'text-brand-700' },
};

export function Moments() {
    const { t, L } = useT();
    return (
        <section id="moments" aria-labelledby="moments-h" className="py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <div className="grid gap-3 lg:grid-cols-12 lg:items-end">
                    <h2 id="moments-h" className="font-display text-[2rem] leading-tight sm:text-[2.8rem] lg:col-span-7">{t(MOMENTS.title)}</h2>
                    <p className="max-w-md text-[15px] text-muted lg:col-span-5 lg:justify-self-end lg:text-right">{t(MOMENTS.sub)}</p>
                </div>
                <p className="mt-4 text-xs text-muted md:hidden" aria-hidden="true">{L('← সরিয়ে আরও দেখুন', '← Swipe for more')}</p>
                <ul className="no-scrollbar snap-row -mx-4 mt-3 flex gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:mt-8 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-12">
                    {MOMENTS.items.map((m, i) => {
                        const tone = TONE[m.tone] || TONE.plain;
                        const big = m.tone === 'feature';
                        return (
                            <li key={m.to} className={cx('w-[82%] shrink-0 md:w-auto', MOMENT_SPAN[i], big && 'md:col-span-2')}>
                                <Link to={m.to} className={cx('group flex h-full min-h-56 flex-col rounded-[1.75rem] p-5 transition hover:-translate-y-0.5 sm:p-6', tone.box, big && 'lg:p-8')}>
                                    <span className={cx('text-sm font-semibold', tone.when)}>{t(m.when)}</span>
                                    <h3 className={cx('font-display mt-2 leading-snug', big ? 'text-[1.8rem] sm:text-[2.6rem]' : 'text-[1.45rem] sm:text-[1.6rem]')}>{t(m.title)}</h3>
                                    <p className={cx('mt-2 text-[15px] leading-relaxed', tone.does, big && 'max-w-md sm:text-base')}>{t(m.does)}</p>
                                    {big && <RefillMock />}
                                    <span className={cx('mt-auto inline-flex items-center gap-1 pt-5 text-[15px] font-semibold', tone.go)}>
                                        {t(m.go)} <ArrowUpRight className="h-4 w-4 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                                    </span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </section>
    );
}

/** A slice of the real reminder UI inside the big moment card (decorative). */
function RefillMock() {
    const { L } = useT();
    return (
        <div className="mt-6 max-w-sm rotate-[-1.5deg] rounded-2xl bg-white p-3.5 text-ink shadow-xl shadow-brand-900/20" aria-hidden="true">
            <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
                    <Bell className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-sm font-semibold">{L('মায়ের Bislol 2.5 শেষ হবে ৩ দিনে', 'Mum’s Bislol 2.5 runs out in 3 days')}</div>
                    <div className="truncate text-xs text-muted">{L('Shifa Pharmacy-তে আছে · ৪০০ মিটার', 'In stock at Shifa Pharmacy · 400 m')}</div>
                </div>
                <span className="shrink-0 rounded-lg bg-brand-700 px-2.5 py-1.5 text-xs font-semibold text-white">{L('রিফিল', 'Refill')}</span>
            </div>
        </div>
    );
}

/* ---------------------------------------------------------------- 5. A day with NKPharmix */

const DOT = { patient: 'bg-rose-500', doctor: 'bg-sky-500', pharmacy: 'bg-brand-500', supplier: 'bg-marigold-500', rural: 'bg-emerald-500' };
const WHO_LABEL = { patient: ['রোগী ও পরিবার', 'Family'], doctor: ['ডাক্তার', 'Doctor'], pharmacy: ['ফার্মেসি', 'Pharmacy'], supplier: ['সাপ্লায়ার', 'Supplier'], rural: ['পল্লী চিকিৎসক', 'Rural provider'] };

export function DayStory() {
    const { t } = useT();
    return (
        <section id="day" aria-labelledby="day-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <div className="grid gap-10 lg:grid-cols-12">
                    <div className="lg:col-span-4">
                        <div className="lg:sticky lg:top-24">
                            <Kicker>{t(DAY.kicker)}</Kicker>
                            <h2 id="day-h" className="font-display mt-3 text-[2rem] leading-tight sm:text-[2.8rem]">{t(DAY.title)}</h2>
                            <p className="font-display mt-4 max-w-xs text-xl italic leading-snug text-slate-600">{t(DAY.sub)}</p>
                        </div>
                    </div>
                    <ol className="relative lg:col-span-8">
                        <span className="absolute bottom-3 left-[5.25rem] top-3 w-px bg-line sm:left-[7.25rem]" aria-hidden="true" />
                        {DAY.steps.map((s, i) => (
                            <li key={i} className="relative grid grid-cols-[4.5rem_1fr] gap-x-6 pb-9 last:pb-0 sm:grid-cols-[6.5rem_1fr_13rem] sm:gap-x-6">
                                <div className="font-display pt-0.5 text-right text-lg leading-tight text-marigold-700 sm:text-2xl">{t(s.time)}</div>
                                <span className={cx('absolute left-[4.81rem] top-2 h-3.5 w-3.5 rounded-full sm:left-[6.81rem]', DOT[s.who])} aria-hidden="true" />
                                <div className="min-w-0 pl-1">
                                    <div className="text-xs font-semibold text-muted">{t(WHO_LABEL[s.who])}</div>
                                    <h3 className="text-[17px] font-bold leading-snug">{t(s.name)}</h3>
                                    <p className="mt-1 text-[15px] leading-relaxed text-slate-600">{t(s.text)}</p>
                                    <DayChip s={s} i={i} className="mt-3 sm:hidden" />
                                </div>
                                <DayChip s={s} i={i} className="hidden self-start sm:block" />
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );
}

function DayChip({ s, i, className }) {
    const { t } = useT();
    return (
        <div className={cx('w-fit max-w-full rounded-xl border border-line bg-canvas px-3 py-2 text-[13px] font-semibold text-ink shadow-sm', i % 2 ? 'sm:rotate-[1.2deg]' : 'sm:-rotate-[1.2deg]', className)} aria-hidden="true">
            <span className={cx('mr-1.5 inline-block h-2 w-2 rounded-full align-middle', DOT[s.who])} />
            {t(s.ui)} {s.sample && <SampleTag />}
        </div>
    );
}

/* ---------------------------------------------------------------- 6. Business band (dark) */

// Dark-mode note: inside this band only text-white/xx, marigold-300+ and slate-9xx are used —
// the theme re-maps 50/100/200 shades and dark text shades, which would break on a dark band.
function DarkSample() {
    const { L } = useT();
    return <span className="ml-2 inline-block rounded border border-marigold-400/70 px-1.5 py-0.5 align-middle font-sans text-[11px] font-semibold text-marigold-300">{L('নমুনা', 'Sample')}</span>;
}

export function BusinessBand() {
    const { t, L } = useT();
    return (
        <section id="business" aria-labelledby="business-h" className="bg-slate-950 py-16 text-white sm:py-24">
            <div className="mx-auto max-w-6xl px-4">
                <div className="grid gap-4 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-8">
                        <Kicker light>{t(BUSINESS.kicker)}</Kicker>
                        <h2 id="business-h" className="font-display mt-3 text-[2rem] leading-tight text-white sm:text-[2.8rem]">{t(BUSINESS.title)}</h2>
                    </div>
                    <p className="max-w-sm text-[15px] text-white/70 lg:col-span-4 lg:justify-self-end">{t(BUSINESS.sub)}</p>
                </div>

                <div className="mt-10 grid border-y border-white/10 md:grid-cols-3 md:divide-x md:divide-white/10">
                    {BUSINESS.cols.map((c, i) => (
                        <div key={c.key} className={cx('py-8 md:px-7', i === 0 && 'md:pl-0', i === 2 && 'md:pr-0', i > 0 && 'border-t border-white/10 md:border-t-0')}>
                            <div className="text-sm font-semibold text-marigold-300">{t(c.label)}</div>
                            <div className="font-display mt-3 text-5xl leading-none text-white">
                                {t(c.num)}
                                <DarkSample />
                            </div>
                            <p className="mt-2 text-sm text-white/55">{t(c.numNote)}</p>
                            <ul className="mt-6">
                                {c.outcomes.map((o, j) => (
                                    <li key={j} className="border-t border-white/10 py-3 text-[15px] text-white/85">
                                        {t(o)}
                                    </li>
                                ))}
                            </ul>
                            <Link to={`/for/${c.key}`} className="mt-3 inline-flex min-h-11 items-center gap-1.5 font-semibold text-marigold-300 hover:text-marigold-400">
                                {t(c.cta)} <ArrowRight className="h-4 w-4" />
                            </Link>
                        </div>
                    ))}
                </div>

                <div className="mt-12">
                    <div className="text-sm text-white/55">
                        {L('ওরা যা বলতে পারেন', 'What they might say')} <DarkSample /> <span className="ml-1">{L('— নমুনা মন্তব্য, আসল কাস্টমারের নয়', '— sample quotes, not real customers')}</span>
                    </div>
                    <div className="mt-6 grid gap-10 md:grid-cols-3 md:gap-8">
                        {BUSINESS.quotes.map((q, i) => (
                            <figure key={i} className={cx(i === 1 && 'md:mt-10')}>
                                <span className="font-display block text-5xl leading-none text-marigold-400" aria-hidden="true">“</span>
                                <blockquote className="font-display -mt-2 text-[1.2rem] italic leading-relaxed text-white/90">{t(q.text)}</blockquote>
                                <figcaption className="mt-3 text-sm text-white/55">— {t(q.by)}</figcaption>
                            </figure>
                        ))}
                    </div>
                </div>

                <div className="mt-12 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Link to="/login" className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-marigold-400 px-6 font-semibold text-slate-950 hover:bg-marigold-300">
                        {L('ফার্মেসি — ১৪ দিন ফ্রি, ১০ মিনিটে চালু', 'Pharmacy — 14 days free, live in 10 min')} <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link to="/tour" className="flex h-12 items-center justify-center rounded-2xl px-4 font-semibold text-white/85 hover:text-white">
                        {L('আগে ডেমো ট্যুর দেখুন', 'Take the demo tour first')}
                    </Link>
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- 7a. Trust & safety */

export function TrustSafety() {
    const { t, L, bnNum, networkPharmacies, doctors, medicines, com_posts } = useT();
    const stats = [
        { v: networkPharmacies.length, l: L('ফার্মেসি', 'pharmacies') },
        { v: (doctors || []).filter((d) => d.verified).length, l: L('যাচাই করা ডাক্তার', 'verified doctors') },
        { v: medicines.length, l: L('ওষুধ (ক্যাটালগ)', 'medicines') },
        { v: (com_posts || []).filter((p) => p.status === 'live').length, l: L('কমিউনিটি পোস্ট', 'community posts') },
    ];
    return (
        <section id="trust" aria-labelledby="trust-h" className="py-14 sm:py-20">
            <div className="mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-7">
                    <Kicker>{L('ভরসা ও নিরাপত্তা', 'Trust & safety')}</Kicker>
                    <h2 id="trust-h" className="font-display mt-3 text-[2rem] leading-tight sm:text-[2.8rem]">{t(TRUST.title)}</h2>
                    <dl className="mt-8">
                        {TRUST.items.map((x, i) => (
                            <div key={i} className="grid gap-1 border-t border-line py-5 sm:grid-cols-[13rem_1fr] sm:gap-6">
                                <dt className="flex items-start gap-1.5 text-[17px] font-bold leading-snug">
                                    {i === 0 && <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />}
                                    {t(x.title)}
                                </dt>
                                <dd className="text-[15px] leading-relaxed text-slate-600">{t(x.text)}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
                <div className="space-y-5 lg:col-span-5 lg:pt-16">
                    <div className="rounded-[1.75rem] border border-rose-200 bg-rose-50 p-6">
                        <div className="text-sm font-semibold text-rose-700">{L('জরুরি অবস্থা', 'Emergency')}</div>
                        <h3 className="font-display mt-1 text-[1.6rem] leading-snug text-rose-900">{L('জরুরি অবস্থায় অ্যাপ নয় — এখনই ফোন করুন', 'In an emergency, skip the app — call now')}</h3>
                        <p className="mt-2 text-[15px] text-slate-700">{L('শ্বাসকষ্ট, বুকে ব্যথা, অজ্ঞান হওয়া, বড় দুর্ঘটনা বা প্রচুর রক্তপাত — দেরি করবেন না।', 'Breathing trouble, chest pain, fainting, a serious accident or heavy bleeding — don’t wait.')}</p>
                        <a href="tel:999" className="mt-4 flex h-14 items-center justify-center gap-2 rounded-2xl bg-rose-600 text-lg font-bold text-white hover:bg-rose-700">
                            <Phone className="h-5 w-5" /> {L('৯৯৯-এ ফোন করুন', 'Call 999')}
                        </a>
                    </div>
                    <div className="rounded-[1.75rem] border border-dashed border-line p-5">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                            {L('এই ডেমোর নেটওয়ার্ক', 'This demo’s network')} <SampleTag />
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                            {stats.map((s) => (
                                <div key={s.l}>
                                    <dt className="sr-only">{s.l}</dt>
                                    <dd className="font-display text-3xl leading-none text-brand-700">{bnNum(s.v)}</dd>
                                    <dd className="mt-1 text-xs text-muted">{s.l}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- 7b. Community teaser */

const TEASER_TYPES = ['question', 'doctor_rec', 'pharmacy_rec', 'med_avail', 'awareness', 'doctor_answer', 'experience'];

export function CommunityTeaser() {
    const st = useT();
    const { t, L, bnNum } = st;
    const posts = useMemo(
        () =>
            (st.com_posts || [])
                .filter((p) => p.status === 'live' && TEASER_TYPES.includes(p.type))
                .sort((a, b) => (b.helpful?.length || 0) + (b.replies?.length || 0) - ((a.helpful?.length || 0) + (a.replies?.length || 0)))
                .slice(0, 3),
        [st.com_posts],
    );
    return (
        <section id="community" aria-labelledby="community-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-4">
                    <Kicker>{t(COMMUNITY.title)}</Kicker>
                    <h2 id="community-h" className="font-display mt-3 text-[2rem] leading-tight sm:text-[2.6rem]">{L('পাশের বাড়ির মানুষ, যাচাই করা ডাক্তার', 'Neighbours and verified doctors')}</h2>
                    <p className="mt-3 text-[15px] text-muted">{t(COMMUNITY.sub)}</p>
                    <Link to="/community" className="mt-6 inline-flex h-12 items-center gap-2 rounded-2xl bg-brand-700 px-5 font-semibold text-white hover:bg-brand-800">
                        {L('কমিউনিটিতে যান', 'Open the community')} <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>
                <ul className="lg:col-span-8">
                    {posts.map((p) => {
                        const a = who(p.author, st);
                        const type = typeOf(p.type);
                        const anon = p.anon;
                        return (
                            <li key={p.id} className="border-t border-line first:border-t-0 lg:first:border-t">
                                <Link to={`/community/post/${p.id}`} className="group grid grid-cols-[2.5rem_1fr] gap-3 py-5 sm:gap-4">
                                    <span className={cx('grid h-10 w-10 place-items-center rounded-full text-sm font-bold', anon ? 'bg-slate-100 text-slate-500' : a.tone)}>{anon ? '?' : a.initial}</span>
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                            <span className="font-semibold text-brand-700">{type.bn}</span>
                                            <span>·</span>
                                            <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                                                {anon ? L('নাম গোপন', 'Anonymous') : a.name}
                                                {!anon && a.verified && <BadgeCheck className="h-3.5 w-3.5 text-brand-600" />}
                                            </span>
                                            <span>·</span>
                                            <span>
                                                {p.area} · {ago(p.at)}
                                            </span>
                                        </div>
                                        <h3 className="mt-1 text-[17px] font-bold leading-snug group-hover:text-brand-800">{p.title}</h3>
                                        <p className="mt-1 line-clamp-2 text-[15px] text-slate-600">{p.body}</p>
                                        <div className="mt-2 flex items-center gap-4 text-xs text-muted">
                                            <span className="inline-flex items-center gap-1">
                                                <MessageCircle className="h-3.5 w-3.5" /> {bnNum(p.replies?.length || 0)} {L('উত্তর', 'replies')}
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <ThumbsUp className="h-3.5 w-3.5" /> {bnNum(p.helpful?.length || 0)} {L('কাজে লেগেছে', 'helpful')}
                                            </span>
                                        </div>
                                    </div>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- 7c. FAQ */

export function HomeFaq() {
    const { L } = useT();
    return (
        <section id="faq" aria-labelledby="faq-h" className="pb-16 pt-4 sm:pb-24">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-4">
                    <h2 id="faq-h" className="font-display text-[2rem] leading-tight sm:text-[2.6rem]">{L('সাধারণ প্রশ্ন', 'Common questions')}</h2>
                    <p className="mt-3 text-[15px] text-muted">
                        {L('আরও কিছু জানার থাকলে ফোন করুন', 'Anything else? Call us')}{' '}
                        <a href="tel:+8801723826340" className="font-semibold text-brand-700 underline underline-offset-4">
                            {BRAND.supportPhone}
                        </a>
                    </p>
                </div>
                <div className="lg:col-span-8">
                    <Faq items={HOME_FAQ} />
                </div>
            </div>
        </section>
    );
}
