// Owner: Agent R. Building blocks for the role pages (/for/:role), in the homepage's editorial style:
// display headings, ruled lists, marigold numerals — no icon boxes, no tick before every line.

import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Compass, CornerDownRight, MessageCircle, Phone } from 'lucide-react';
import { cx } from '../../lib/format';
import { Annot, Faq, Kicker, PhoneFrame, Scribble, useT } from '../parts';
import PortalPreview from '../Previews';
import { BRAND, ROLES, ROLE_UI } from '../content';
import { supportWhatsApp } from '../../lib/support';

/** Small marigold "শীঘ্রই" label for things not built yet (a label, not a pill). */
export function Soon({ className }) {
    const { t } = useT();
    return <span className={cx('ml-1.5 inline-block whitespace-nowrap rounded border border-marigold-300 px-1.5 align-[2px] text-[11px] font-semibold leading-[1.35rem] text-marigold-700', className)}>{t(ROLE_UI.soon)}</span>;
}

/** List item text: plain [bn,en] pair or { text, soon }. */
export function ItemText({ item }) {
    const { t } = useT();
    if (Array.isArray(item)) return <>{t(item)}</>;
    return (
        <>
            {t(item.text)}
            {item.soon && <Soon />}
        </>
    );
}

/** Section heading: kicker + display title + optional sub. */
export function Head({ id, kicker, title, sub, light, className, children }) {
    return (
        <div className={cx('max-w-2xl', className)}>
            {kicker && <Kicker light={light}>{kicker}</Kicker>}
            <h2 id={id} className={cx('font-display text-[1.9rem] leading-tight sm:text-[2.6rem]', kicker && 'mt-3', light && 'text-white')}>
                {title}
            </h2>
            {sub && <p className={cx('mt-3 text-base leading-relaxed', light ? 'text-white/70' : 'text-slate-600')}>{sub}</p>}
            {children}
        </div>
    );
}

export const tourLink = (tour) => (tour ? { search: `?tour=${tour}` } : '/tour');

/* ---------------------------------------------------------------- hero */

export function RoleHero({ hero, role, tour }) {
    const { t, L } = useT();
    return (
        <section id="role-hero" aria-labelledby="role-h" className="border-b border-line/70 bg-canvas">
            <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-8 sm:pt-14 lg:grid-cols-12 lg:gap-12 lg:pb-16">
                <div className="min-w-0 lg:col-span-7">
                    <Kicker>{t(hero.kicker)}</Kicker>
                    <h1 id="role-h" className="font-display mt-4 text-[2.15rem] leading-[1.25] text-ink sm:text-[3.1rem] lg:text-[3.35rem]">
                        {t(hero.titleA)} <Scribble>{t(hero.titleB)}</Scribble>
                    </h1>
                    <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">{t(hero.sub)}</p>
                    <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-5">
                        <Link to={hero.cta.to} className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-brand-700 px-6 text-base font-semibold text-white shadow-lg shadow-brand-900/10 hover:bg-brand-800">
                            {t(hero.cta.label)} <ArrowRight className="h-5 w-5" />
                        </Link>
                        <Link to={tourLink(tour)} className="inline-flex min-h-11 items-center justify-center gap-1.5 self-center text-[15px] font-semibold text-brand-800 underline decoration-brand-200 decoration-2 underline-offset-[6px] hover:decoration-brand-500 sm:self-auto">
                            <Compass className="h-4 w-4" /> {t(ROLE_UI.tour)}
                        </Link>
                    </div>
                    <p className="mt-4 text-center text-sm text-muted sm:text-left">{t(hero.note)}</p>
                </div>
                <div className="relative flex min-w-0 flex-col items-center lg:col-span-5">
                    <Annot dir="right" className="mb-1 self-start pl-2 sm:pl-16 lg:pl-4">
                        {t(hero.annot)}
                    </Annot>
                    <PhoneFrame screenClass="h-[420px] sm:h-[460px]" className="motion-safe:sm:-rotate-1">
                        <PortalPreview role={role} />
                    </PhoneFrame>
                    <Link to={hero.demo} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-brand-700">
                        {L('নমুনা তথ্য — ডেমো খুলে নিজে চালিয়ে দেখুন', 'Sample data — open the demo and try it')} <ArrowUpRight className="h-4 w-4" />
                    </Link>
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- pains (role-specific heading) */

export function Pains({ pains }) {
    const { t, bnNum } = useT();
    return (
        <section id="pains" aria-labelledby="pains-h" className="py-14 sm:py-20">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-4">
                    <div className="lg:sticky lg:top-24">
                        <Head id="pains-h" title={t(pains.title)} sub={t(pains.sub)} />
                    </div>
                </div>
                <ol className="grid gap-x-10 md:grid-cols-2 lg:col-span-8">
                    {pains.items.map((p, i) => (
                        <li key={i} className="grid grid-cols-[2.25rem_1fr] gap-3 border-t border-line py-6 sm:grid-cols-[2.75rem_1fr]">
                            <span className="font-display text-3xl leading-none text-marigold-500">{bnNum(i + 1)}</span>
                            <div className="min-w-0">
                                <p className="font-display text-[1.2rem] leading-snug text-ink sm:text-[1.3rem]">{t(p.said)}</p>
                                <p className="mt-2 flex gap-2 text-[15px] leading-relaxed text-slate-600 sm:text-base">
                                    <CornerDownRight className="mt-1 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />
                                    <span>
                                        {t(p.fix)}
                                        {p.soon && (
                                            <span className="mt-1 block text-sm text-muted">
                                                {t(p.soon)} <Soon />
                                            </span>
                                        )}
                                    </span>
                                </p>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- what you get: alone vs. with the area */

function RuledList({ items, tone }) {
    return (
        <ul>
            {items.map((x, i) => (
                <li key={i} className={cx('flex gap-3 border-t py-3.5 text-base leading-relaxed', tone === 'warm' ? 'border-marigold-200' : 'border-line')}>
                    <span className={cx('mt-[0.7rem] h-1.5 w-1.5 shrink-0 rounded-full', tone === 'warm' ? 'bg-marigold-500' : 'bg-brand-600')} aria-hidden="true" />
                    <span className="min-w-0">
                        <ItemText item={x} />
                    </span>
                </li>
            ))}
        </ul>
    );
}

export function Value({ solo, network }) {
    const { t } = useT();
    return (
        <section id="value" aria-labelledby="value-h" className="border-y border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto grid max-w-6xl gap-10 px-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-7">
                    <h2 id="value-h" className="font-display text-[1.9rem] leading-tight sm:text-[2.4rem]">{t(ROLE_UI.soloTitle)}</h2>
                    <p className="mb-5 mt-2 text-[15px] text-muted">{t(ROLE_UI.soloSub)}</p>
                    <RuledList items={solo} />
                </div>
                <div className="self-start rounded-[1.75rem] border border-dashed border-marigold-300 bg-marigold-50 p-5 sm:p-7 lg:col-span-5 lg:mt-3">
                    <h3 className="font-display text-[1.45rem] leading-snug sm:text-[1.7rem]">{t(ROLE_UI.networkTitle)}</h3>
                    <p className="mb-4 mt-2 text-[15px] text-slate-600">{t(ROLE_UI.networkSub)}</p>
                    <RuledList items={network} tone="warm" />
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- how to start */

export function Steps({ steps, cta }) {
    const { t, bnNum } = useT();
    return (
        <section id="start" aria-labelledby="start-h" className="py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <Head id="start-h" title={t(ROLE_UI.stepsTitle)} />
                <ol className="mt-8 grid gap-0 md:grid-cols-3 md:gap-8">
                    {steps.map((s, i) => (
                        <li key={i} className="grid grid-cols-[3rem_1fr] gap-3 border-t border-line py-5 md:block md:border-t-2 md:border-brand-600 md:pt-5">
                            <span className="font-display text-4xl leading-none text-marigold-500 md:text-5xl">{bnNum(i + 1)}</span>
                            <div className="min-w-0 md:mt-3">
                                <h3 className="text-lg font-bold leading-snug">{t(s.title)}</h3>
                                <p className="mt-1 text-[15px] leading-relaxed text-slate-600 sm:text-base">{t(s.text)}</p>
                                {s.soon && (
                                    <p className="mt-1.5 text-sm text-muted">
                                        {t(s.soon)} <Soon />
                                    </p>
                                )}
                            </div>
                        </li>
                    ))}
                </ol>
                <Link to={cta.to} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-700 px-6 font-semibold text-white hover:bg-brand-800 sm:inline-flex sm:w-auto">
                    {t(cta.label)} <ArrowRight className="h-4 w-4" />
                </Link>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- before / now (generic, no company names) */

export function BeforeNow({ rows }) {
    const { t } = useT();
    return (
        <section id="compare" aria-labelledby="compare-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <Head id="compare-h" title={t(ROLE_UI.beforeAfterTitle)} />
                <div className="mt-8 max-w-4xl">
                    <div className="hidden grid-cols-2 gap-8 pb-2 text-sm font-semibold md:grid" aria-hidden="true">
                        <span className="text-slate-500">{t(ROLE_UI.before)}</span>
                        <span className="text-brand-700">{t(ROLE_UI.now)}</span>
                    </div>
                    {rows.map((r, i) => (
                        <div key={i} className="border-t border-line py-5">
                            <h3 className="text-sm font-semibold text-muted">{t(r.label)}</h3>
                            <div className="mt-2 grid gap-2 md:grid-cols-2 md:gap-8">
                                <p className="text-[15px] leading-relaxed text-slate-500 sm:text-base">
                                    <span className="mr-1.5 font-semibold md:hidden">{t(ROLE_UI.before)}:</span>
                                    {t(r.before)}
                                </p>
                                <p className="text-[15px] font-medium leading-relaxed text-ink sm:text-base">
                                    <span className="mr-1.5 font-semibold text-brand-700 md:hidden">{t(ROLE_UI.now)}:</span>
                                    {t(r.now)}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- cost, data, help, company */

export function TrustFacts({ trust, cta, plans }) {
    const { t, L } = useT();
    const sample = <span className="ml-1 text-xs font-normal text-muted">({L('নমুনা', 'sample')})</span>;
    const rows = [
        { k: ROLE_UI.data, v: <p>{t(trust.data)}</p> },
        {
            k: ROLE_UI.help,
            v: (
                <>
                    <p>{t(trust.help)}</p>
                    <div className="mt-2 flex flex-wrap gap-x-5">
                        <a href="tel:+8801723826340" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-700">
                            <Phone className="h-4 w-4" /> {BRAND.supportPhone} {sample}
                        </a>
                        <a href={supportWhatsApp(L('আসসালামু আলাইকুম। NKPharmix নিয়ে জানতে চাই।', 'Hello, I would like to know about NKPharmix.'))} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-700">
                            <MessageCircle className="h-4 w-4" /> WhatsApp {BRAND.whatsapp}
                        </a>
                    </div>
                    <p className="text-sm text-muted">{t(BRAND.supportHours)}</p>
                </>
            ),
        },
        { k: ROLE_UI.company, v: <p>{t(ROLE_UI.companyText)}</p> },
    ];
    return (
        <section id="trust" aria-labelledby="trust-h" className="py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <Head id="trust-h" kicker={t(ROLE_UI.trustKicker)} title={t(ROLE_UI.trustTitle)} />
                {plans && <div className="mt-8">{plans}</div>}
                <div className={cx('mt-8 grid gap-8 lg:grid-cols-12 lg:gap-12', plans && 'lg:mt-12')}>
                    {!plans && (
                        <div className="self-start rounded-[1.75rem] border-2 border-brand-500 bg-white p-6 sm:p-7 lg:col-span-5">
                            <div className="text-sm font-semibold text-brand-800">{t(ROLE_UI.cost)}</div>
                            <div className="font-display mt-2 text-[2rem] leading-tight text-ink sm:text-[2.4rem]">{t(trust.costTitle)}</div>
                            <p className="mt-3 text-[15px] leading-relaxed text-slate-600 sm:text-base">{t(trust.cost)}</p>
                            {trust.costSample && <p className="mt-2 text-xs text-muted">{L('দাম চূড়ান্ত নয় — প্রোটোটাইপের নমুনা', 'Not final — sample prototype pricing')}</p>}
                            {trust.contact ? (
                                <a href="tel:+8801723826340" className="mt-5 flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-700 px-5 font-semibold text-white hover:bg-brand-800">
                                    <Phone className="h-4 w-4" /> {L('ফোন করুন', 'Call us')} · {BRAND.supportPhone}
                                </a>
                            ) : (
                                <Link to={cta.to} className="mt-5 flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand-700 px-5 font-semibold text-white hover:bg-brand-800">
                                    {t(cta.label)} <ArrowRight className="h-4 w-4" />
                                </Link>
                            )}
                        </div>
                    )}
                    <dl className={plans ? 'lg:col-span-12' : 'lg:col-span-7'}>
                        {rows.map((r, i) => (
                            <div key={i} className={cx('grid gap-1 border-t border-line py-5 sm:grid-cols-[12rem_1fr] sm:gap-6', plans && 'lg:grid-cols-[16rem_1fr]')}>
                                <dt className="text-[17px] font-bold leading-snug">{t(r.k)}</dt>
                                <dd className="text-[15px] leading-relaxed text-slate-600 sm:text-base">{r.v}</dd>
                            </div>
                        ))}
                    </dl>
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- FAQ */

export function RoleFaq({ items }) {
    const { t, L } = useT();
    return (
        <section id="faq" aria-labelledby="faq-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-4">
                    <h2 id="faq-h" className="font-display text-[1.9rem] leading-tight sm:text-[2.4rem]">{t(ROLE_UI.faqTitle)}</h2>
                    <p className="mt-3 text-[15px] text-muted">
                        {L('আরও কিছু জানার থাকলে ফোন করুন', 'Anything else? Call us')}{' '}
                        <a href="tel:+8801723826340" className="inline-flex min-h-11 items-center font-semibold text-brand-700 underline underline-offset-4">
                            {BRAND.supportPhone}
                        </a>
                    </p>
                </div>
                <div className="lg:col-span-8">
                    <Faq items={items} />
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- other roles */

export function OtherRoles({ exclude }) {
    const { t } = useT();
    return (
        <section id="others" aria-labelledby="others-h" className="py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <h2 id="others-h" className="font-display text-[1.6rem] leading-tight sm:text-[2rem]">{t(ROLE_UI.others)}</h2>
                <ul className="mt-6 grid sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-4">
                    {ROLES.filter((r) => r.key !== exclude).map((r) => (
                        <li key={r.key} className="border-t border-line">
                            <Link to={`/for/${r.key}`} className="group block py-4">
                                <span className="font-display flex items-center gap-1.5 text-[1.3rem] leading-snug text-ink group-hover:text-brand-800">
                                    {t(r.label)} <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-700 transition motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
                                </span>
                                <span className="mt-1 block text-[15px] leading-snug text-muted">{t(r.promise)}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}
