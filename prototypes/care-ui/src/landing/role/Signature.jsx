// Owner: Agent R. Each role page's own signature section — a different shape per role, not one skeleton:
// pharmacy = a day timeline · doctor = three acts of an evening · patient = a family week board
// supplier = a route on a dark band · rural = a case thread. All values are sample data.

import { ArrowRight, BadgeCheck, CircleCheck, MessageSquare, Paperclip, Store } from 'lucide-react';
import { cx } from '../../lib/format';
import { SampleTag, useT } from '../parts';
import { Head } from './Blocks';

const DOT = { rose: 'bg-rose-500', brand: 'bg-brand-500', sky: 'bg-sky-500', amber: 'bg-amber-500', emerald: 'bg-emerald-500' };
const CHIP = {
    rose: 'bg-rose-50 text-rose-800 border-rose-200',
    brand: 'bg-brand-50 text-brand-900 border-brand-200',
    sky: 'bg-sky-50 text-sky-900 border-sky-200',
    amber: 'bg-amber-50 text-amber-900 border-amber-200',
    emerald: 'bg-emerald-50 text-emerald-900 border-emerald-200',
};

export default function Signature({ sig }) {
    const { t } = useT();
    const head = <Head id="sig-h" kicker={t(sig.kicker)} title={t(sig.title)} sub={t(sig.sub)} />;
    if (sig.kind === 'day') return <ShopDay sig={sig} head={head} />;
    if (sig.kind === 'evening') return <ChamberEvening sig={sig} head={head} />;
    if (sig.kind === 'week') return <FamilyWeek sig={sig} head={head} />;
    if (sig.kind === 'route') return <SupplierRoute sig={sig} />;
    if (sig.kind === 'case') return <HardCase sig={sig} head={head} />;
    return null;
}

/* ---------------------------------------------------------------- pharmacy: "দোকানের একটা দিন" */

function ShopDay({ sig, head }) {
    const { t } = useT();
    return (
        <section id="signature" aria-labelledby="sig-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    {head}
                    <SampleTag />
                </div>
                {/* vertical on phones/tablets, a horizontal day on desktop */}
                <ol className="relative mt-10 lg:grid lg:grid-cols-5 lg:gap-6">
                    <span className="absolute bottom-2 left-[0.42rem] top-2 w-px bg-slate-300 lg:inset-x-0 lg:bottom-auto lg:left-0 lg:top-[2.95rem] lg:h-px lg:w-auto" aria-hidden="true" />
                    {sig.steps.map((s, i) => (
                        <li key={i} className="relative grid grid-cols-[1.75rem_1fr] gap-x-3 pb-8 last:pb-0 lg:block lg:pb-0">
                            <span className={cx('relative z-10 mt-1.5 h-3.5 w-3.5 rounded-full lg:absolute lg:left-0 lg:top-[2.5rem] lg:mt-0', DOT[s.tone])} aria-hidden="true" />
                            <div className="min-w-0">
                                <div className="font-display text-xl leading-tight text-marigold-700 lg:text-2xl">{t(s.time)}</div>
                                <h3 className="mt-1 text-[17px] font-bold leading-snug lg:mt-8">{t(s.title)}</h3>
                                <p className="mt-1 text-[15px] leading-relaxed text-slate-600">{t(s.text)}</p>
                                <div className={cx('mt-3 w-fit max-w-full rounded-xl border px-3 py-2 text-[13px] font-semibold shadow-sm', CHIP[s.tone], i % 2 ? 'motion-safe:sm:rotate-[1deg]' : 'motion-safe:sm:-rotate-[1deg]')}>{t(s.chip)}</div>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- doctor: "চেম্বারের এক সন্ধ্যা" */

function ChamberEvening({ sig, head }) {
    const { t, bnNum } = useT();
    return (
        <section id="signature" aria-labelledby="sig-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    {head}
                    <SampleTag />
                </div>
                <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-6">
                    {sig.acts.map((a, i) => (
                        <li key={i} className="flex min-w-0 flex-col">
                            <div className="flex items-baseline gap-3">
                                <span className="font-display text-5xl leading-none text-marigold-500">{bnNum(i + 1)}</span>
                                <h3 className="font-display text-[1.5rem] leading-tight">{t(a.title)}</h3>
                                {i < sig.acts.length - 1 && <ArrowRight className="ml-auto hidden h-5 w-5 text-slate-300 md:block" aria-hidden="true" />}
                            </div>
                            <p className="mt-3 text-[15px] leading-relaxed text-slate-600 sm:text-base">{t(a.text)}</p>
                            <div className={cx('mt-5 rounded-2xl border border-line bg-canvas p-4 shadow-sm', i === 1 && 'border-l-4 border-l-brand-600')} aria-hidden="true">
                                <div className="text-xs font-semibold text-muted">{t(a.head)}</div>
                                {a.bubble && (
                                    <div className="mt-2 flex gap-2 rounded-2xl rounded-tl-sm bg-white p-3 text-sm leading-snug text-ink ring-1 ring-line">
                                        <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {t(a.bubble)}
                                    </div>
                                )}
                                <ul className="mt-2 divide-y divide-line">
                                    {a.rows.map(([k, v], j) => (
                                        <li key={j} className="flex items-center justify-between gap-3 py-2 text-sm">
                                            <span className={cx('min-w-0 truncate', i === 1 ? 'font-mono text-[13px]' : 'font-semibold')}>{t(k)}</span>
                                            <span className={cx('shrink-0 text-[13px]', /এখন|Now|কেনা হয়নি|not bought/.test(t(v)) ? 'font-semibold text-marigold-700' : 'text-muted')}>{t(v)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- patient: "পরিবারের ওষুধের এক সপ্তাহ" */

function FamilyWeek({ sig, head }) {
    const { t } = useT();
    return (
        <section id="signature" aria-labelledby="sig-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    {head}
                    <SampleTag />
                </div>
                <ol className="mt-10 grid gap-3 md:grid-cols-2 lg:grid-cols-5 lg:gap-4">
                    {sig.days.map((d, i) => (
                        <li key={i} className="grid grid-cols-[3.5rem_1fr] gap-3 rounded-[1.5rem] border border-line bg-canvas p-4 lg:flex lg:flex-col lg:p-5">
                            <div className="lg:flex lg:items-baseline lg:justify-between">
                                <div className="font-display text-2xl leading-none text-marigold-700 lg:text-3xl">{t(d.day)}</div>
                            </div>
                            <div className="min-w-0 lg:flex lg:flex-1 lg:flex-col">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                                    <span className={cx('h-2 w-2 rounded-full', DOT[d.tone])} aria-hidden="true" /> {t(d.who)}
                                </div>
                                <h3 className="mt-1 text-base font-bold leading-snug">{t(d.title)}</h3>
                                <p className="mt-1 text-[15px] leading-relaxed text-slate-600">{t(d.text)}</p>
                                <div className={cx('mt-3 w-fit max-w-full rounded-lg border px-2.5 py-1.5 text-[13px] font-semibold lg:mt-auto', CHIP[d.tone])} aria-hidden="true">
                                    {t(d.chip)}
                                </div>
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- supplier: "একটা রুট, কম ঘোরাঘুরি" (dark band) */

// Dark-mode note: inside this band only text-white/xx, marigold-300+ and slate-9xx are used —
// the theme re-maps 50/100/200 shades and dark text shades, which would break on a dark band.
function SupplierRoute({ sig }) {
    const { t, L, bnNum } = useT();
    return (
        <section id="signature" aria-labelledby="sig-h" className="bg-slate-950 py-16 text-white sm:py-24">
            <div className="mx-auto max-w-6xl px-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <Head id="sig-h" light kicker={t(sig.kicker)} title={t(sig.title)} sub={t(sig.sub)} />
                    <span className="rounded border border-marigold-400/70 px-1.5 py-0.5 text-[11px] font-semibold text-marigold-300">{L('নমুনা', 'Sample')}</span>
                </div>
                <div className="relative mt-12">
                    {/* the route: a dashed road across on desktop, down the side on phones */}
                    <svg className="pointer-events-none absolute inset-x-0 top-0 hidden h-16 w-full text-marigold-400 md:block" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M20 30 C 160 -5, 260 65, 380 30 S 620 -5, 740 30 S 900 60, 985 28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="8 10" strokeLinecap="round" />
                    </svg>
                    <span className="absolute bottom-4 left-[1.05rem] top-4 w-0 border-l-2 border-dashed border-marigold-400/70 md:hidden" aria-hidden="true" />
                    <ol className="relative grid gap-8 md:grid-cols-4 md:gap-6">
                        {sig.stops.map((s, i) => (
                            <li key={i} className="grid grid-cols-[2.25rem_1fr] gap-4 md:block">
                                <span className="relative z-10 grid h-9 w-9 place-items-center rounded-full bg-marigold-400 font-display text-lg text-slate-950 ring-4 ring-slate-950 md:mx-auto md:mt-3">{bnNum(i + 1)}</span>
                                <div className="min-w-0 md:mt-6">
                                    <h3 className="font-display text-[1.4rem] leading-snug text-white">{t(s.title)}</h3>
                                    <p className="mt-1.5 text-[15px] leading-relaxed text-white/75">{t(s.text)}</p>
                                    <div className="mt-3 border-t border-white/10 pt-3 text-sm font-semibold text-marigold-300">{t(s.stat)}</div>
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );
}

/* ---------------------------------------------------------------- rural: "একটা কঠিন কেস" */

function HardCase({ sig, head }) {
    const { t, L, bnNum } = useT();
    return (
        <section id="signature" aria-labelledby="sig-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-5">
                    {head}
                    <ol className="mt-8">
                        {sig.steps.map((s, i) => (
                            <li key={i} className="grid grid-cols-[2.25rem_1fr] gap-3 border-t border-line py-4">
                                <span className="font-display text-2xl leading-none text-marigold-500">{bnNum(i + 1)}</span>
                                <div className="min-w-0">
                                    <h3 className="text-[17px] font-bold leading-snug">{t(s.title)}</h3>
                                    <p className="mt-0.5 text-[15px] leading-relaxed text-slate-600">{t(s.text)}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </div>
                <div className="min-w-0 lg:col-span-7 lg:pt-4">
                    {/* the case file, as the app shows it */}
                    <div className="rounded-[1.75rem] border border-line bg-canvas p-4 shadow-[0_24px_60px_-34px_rgba(15,118,110,0.45)] sm:p-6 motion-safe:lg:rotate-[0.4deg]" aria-hidden="true">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                            <div className="min-w-0">
                                <div className="text-xs font-semibold text-muted">{L('কেস #১৮৪', 'Case #184')}</div>
                                <div className="font-semibold">{L('রহমত আলী, ৬৫ · জ্বর ও শ্বাসকষ্ট', 'Rahmat Ali, 65 · fever and breathlessness')}</div>
                            </div>
                            <SampleTag />
                        </div>
                        <ul className="mt-4 space-y-3">
                            {sig.thread.map((m, i) => {
                                if (m.from === 'sys')
                                    return (
                                        <li key={i} className={cx('flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm', m.good ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-dashed border-line bg-white text-slate-700')}>
                                            {m.good ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <Store className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />}
                                            <span className="min-w-0 flex-1">{t(m.text)}</span>
                                            <span className="shrink-0 text-xs text-muted">{t(m.time)}</span>
                                        </li>
                                    );
                                const mine = m.from === 'you';
                                return (
                                    <li key={i} className={cx('flex', mine ? 'justify-end' : 'justify-start')}>
                                        <div className={cx('max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[80%]', mine ? 'rounded-br-sm bg-brand-700 text-white' : 'rounded-bl-sm bg-white text-ink ring-1 ring-line')}>
                                            {!mine && (
                                                <div className="mb-0.5 flex items-center gap-1 text-xs font-semibold text-brand-800">
                                                    {t(m.who)} <BadgeCheck className="h-3.5 w-3.5 text-brand-600" />
                                                </div>
                                            )}
                                            {t(m.text)}
                                            {mine && (
                                                <div className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-white/15 px-1.5 py-0.5 text-xs">
                                                    <Paperclip className="h-3 w-3" /> {L('ছবি ১টা', '1 photo')}
                                                </div>
                                            )}
                                            <div className={cx('mt-1 text-right text-[11px]', mine ? 'text-white/70' : 'text-muted')}>{t(m.time)}</div>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                    <p className="mt-3 text-xs text-muted">{L('পল্লী চিকিৎসক Recommendation লেখেন; প্রেসক্রিপশন দেন রেজিস্টার্ড ডাক্তার।', 'Rural providers write recommendations; registered doctors prescribe.')}</p>
                </div>
            </div>
        </section>
    );
}
