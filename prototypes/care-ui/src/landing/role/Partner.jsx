// /for/partner — "আপনার আয় কত হতে পারে": pick how many shops a month and the plan → income in month 1, 6 and 12,
// and a 12-month bar row that shows the monthly share piling up. Same rule as the partner portal
// (lib/partnerEarnings.js — projectIncome). Clearly a sample: nobody leaves, plan prices not final.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SampleTag, useT } from '../parts';
import { Head } from './Blocks';
import { PARTNER_RULES as R, projectIncome } from '../../lib/partnerEarnings';
import { cx, taka } from '../../lib/format';

const PLANS = [
    { k: 'starter', bn: 'Starter', price: 500 },
    { k: 'pro', bn: 'Pro', price: 1000 },
];
const SHOW = [1, 6, 12];

export function PartnerIncome({ cta }) {
    const { t, L, bnNum } = useT();
    const [shops, setShops] = useState(5);
    const [plan, setPlan] = useState(PLANS[0]);
    const months = Array.from({ length: 12 }, (_, i) => projectIncome(shops, plan.price, i + 1, R));
    const max = Math.max(...months.map((m) => m.total), 1);
    return (
        <section id="income" aria-labelledby="income-h" className="border-t border-line/70 bg-white py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <Head
                        id="income-h"
                        kicker={L('নিজে হিসাব করে দেখুন', 'Work it out yourself')}
                        title={L('আপনার আয় কত হতে পারে', 'What you could earn')}
                        sub={L(`নতুন দোকানে ${bnNum(R.firstPct)}% · তারপর ${bnNum(R.monthlyMonths)} মাস প্রতি মাসে ${bnNum(R.monthlyPct)}% · মাসের লক্ষ্যে বোনাস`, `${R.firstPct}% on a new shop · then ${R.monthlyPct}% every month for ${R.monthlyMonths} months · a bonus for the month’s target`)}
                    />
                    <SampleTag />
                </div>

                <div className="mt-8 grid gap-6 lg:grid-cols-12">
                    <div className="rounded-3xl bg-canvas p-5 ring-1 ring-line lg:col-span-5">
                        <label htmlFor="shops" className="block text-[15px] font-semibold">{L('মাসে কয়টা দোকান আনবেন?', 'Shops a month?')}</label>
                        <div className="mt-2 flex items-center gap-4">
                            <input id="shops" type="range" min={1} max={20} value={shops} onChange={(e) => setShops(Number(e.target.value))} className="h-11 flex-1 accent-brand-700" />
                            <span className="font-display w-14 text-right text-4xl leading-none text-brand-800 tabular-nums">{bnNum(shops)}</span>
                        </div>
                        <div className="mt-4 text-[15px] font-semibold">{L('দোকানগুলো কোন প্ল্যান নেবে?', 'Which plan do the shops take?')}</div>
                        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label={L('প্ল্যান', 'Plan')}>
                            {PLANS.map((p) => (
                                <button key={p.k} type="button" aria-pressed={plan.k === p.k} onClick={() => setPlan(p)} className={cx('press h-12 rounded-2xl text-[15px] font-semibold ring-1', plan.k === p.k ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-ink ring-line hover:ring-brand-300')}>
                                    {p.bn} · {taka(p.price)}/{L('মাস', 'mo')}
                                </button>
                            ))}
                        </div>
                        <ul className="mt-4 space-y-1 text-sm text-slate-600">
                            {R.slabs.map((x) => (
                                <li key={x.shops}>• {L(`এক মাসে ${bnNum(x.shops)}টা দোকান → ${taka(x.bonus)} বোনাস`, `${x.shops} shops in a month → ${taka(x.bonus)} bonus`)}</li>
                            ))}
                        </ul>
                    </div>

                    <div className="min-w-0 lg:col-span-7">
                        <div className="grid grid-cols-3 gap-2 sm:gap-3">
                            {SHOW.map((m) => {
                                const x = months[m - 1];
                                return (
                                    <div key={m} className={cx('rounded-3xl p-3 ring-1 sm:p-4', m === 12 ? 'bg-emerald-50 ring-emerald-200' : 'bg-white ring-line')}>
                                        <div className="text-xs font-semibold text-muted">{L(`${bnNum(m)}${m === 1 ? 'ম' : m === 6 ? 'ষ্ঠ' : 'তম'} মাস`, `Month ${m}`)}</div>
                                        <div className={cx('mt-1 text-xl font-bold tabular-nums sm:text-2xl', m === 12 ? 'text-emerald-800' : 'text-ink')}>{taka(x.total)}</div>
                                        <div className="mt-1.5 space-y-0.5 text-[11px] leading-snug text-slate-600 sm:text-xs">
                                            <div>{L('নতুন', 'New')} {taka(x.first)}</div>
                                            <div>{L('মাসিক', 'Monthly')} {taka(x.monthly)}</div>
                                            <div>{L('বোনাস', 'Bonus')} {taka(x.bonus)}</div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        {/* 12 months: the green part (monthly share) grows every month — the reason to keep shops happy */}
                        <div className="mt-5 rounded-3xl bg-white p-4 ring-1 ring-line" aria-hidden="true">
                            <div className="flex h-32 items-end gap-1 sm:gap-1.5">
                                {months.map((x, i) => (
                                    <div key={i} className="flex h-full flex-1 flex-col justify-end">
                                        <div className="rounded-t-md bg-emerald-500" style={{ height: `${(x.monthly / max) * 100}%` }} />
                                        <div className="bg-brand-700" style={{ height: `${((x.first + x.bonus) / max) * 100}%` }} />
                                    </div>
                                ))}
                            </div>
                            <div className="mt-1.5 flex justify-between text-[10px] text-muted">
                                <span>{L('১ম মাস', 'Month 1')}</span>
                                <span>{L('১২তম মাস', 'Month 12')}</span>
                            </div>
                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-700" /> {L('নতুন দোকান + বোনাস', 'New shops + bonus')}</span>
                                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> {L('মাসিক ভাগ — প্রতি মাসে বাড়ে', 'Monthly share — grows every month')}</span>
                            </div>
                        </div>
                        <p className="mt-3 text-xs text-muted">{L('ধরে নেওয়া হয়েছে কোনো দোকান বন্ধ করেনি। প্ল্যানের দাম এখনো নমুনা। দোকান চালু থাকলে তবেই মাসিক ভাগ আসে — তাই আপনার আনা দোকানের খোঁজ রাখাই আয় বাড়ায়।', 'Assumes no shop leaves. Plan prices are still samples. The monthly share comes only while a shop stays — so looking after your shops is what grows your income.')}</p>
                        <Link to={cta.to} className="press mt-4 inline-flex h-12 items-center gap-2 rounded-2xl bg-brand-700 px-5 font-semibold text-white hover:bg-brand-800">
                            {t(cta.label)} <ArrowRight className="h-4 w-4" />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    );
}
