// Owner: Agent R. Pharmacy-only pieces of the role page: savings calculator and the plan table.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PLANS } from '../../mock/slices/pharmacyStock';
import { planPrice } from '../../mock/slices/fees';
import { useStore } from '../../mock/store';
import { taka, cx } from '../../lib/format';
import { useT } from '../parts';
import { PRICE_NOTE, SAVINGS_MODEL } from '../content';
import { Head } from './Blocks';

/* ---------------------------------------------------------------- plans */

export function Plans({ cta }) {
    const { t, L } = useT();
    const st = useStore();
    return (
        <div id="pricing">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h3 className="text-[17px] font-bold">{L('খরচ — প্রথম ১৪ দিন সব ফ্রি, কার্ড লাগবে না', 'Cost — first 14 days free, no card needed')}</h3>
                <span className="text-sm font-semibold text-marigold-700">{t(PRICE_NOTE)}</span>
            </div>
            <ul className="mt-4 grid gap-4 md:grid-cols-3">
                {PLANS.map((p) => {
                    const pop = p.id === 'pro';
                    return (
                        <li key={p.id} className={cx('flex flex-col rounded-[1.5rem] bg-white p-5 sm:p-6', pop ? 'border-2 border-brand-500 shadow-[0_24px_60px_-34px_rgba(15,118,110,0.5)]' : 'border border-line')}>
                            <div className="flex items-baseline justify-between gap-2">
                                <h4 className="text-lg font-bold">{p.name}</h4>
                                {pop && <span className="font-display text-[15px] italic text-marigold-700">{L('বেশিরভাগ দোকান নেয়', 'Most shops pick this')}</span>}
                            </div>
                            <div className="mt-1 flex items-baseline gap-1">
                                <span className="font-display text-4xl leading-none tabular-nums text-ink">{taka(planPrice(st, `pharmacy_${p.id}`))}</span>
                                <span className="text-sm text-muted">/ {L('মাস', 'month')}</span>
                            </div>
                            <ul className="mt-4 flex-1 text-[15px]">
                                {p.features.map((f) => (
                                    <li key={f} className="border-t border-line py-2">
                                        {f}
                                    </li>
                                ))}
                            </ul>
                            <Link to={cta.to} className={cx('mt-4 flex h-12 items-center justify-center rounded-xl text-[15px] font-semibold', pop ? 'bg-brand-700 text-white hover:bg-brand-800' : 'bg-brand-50 text-brand-800 hover:bg-brand-100')}>
                                {L('১৪ দিন ফ্রি চালান', 'Try 14 days free')}
                            </Link>
                        </li>
                    );
                })}
            </ul>
            <p className="mt-3 text-sm text-muted">{L('bKash, নগদ বা কার্ডে মাসে মাসে। যেকোনো দিন বন্ধ। AI Scan, SMS ইত্যাদি ঐচ্ছিক — আলাদা দাম।', 'Monthly by bKash, Nagad or card. Stop any day. AI Scan, SMS etc. are optional add-ons.')}</p>
        </div>
    );
}

/* ---------------------------------------------------------------- savings calculator */

const toNum = (v) => Math.max(0, Number(String(v).replace(/[^\d.]/g, '')) || 0);

export function Savings() {
    const { L, bnNum } = useT();
    const [daily, setDaily] = useState('15000');
    const [expiry, setExpiry] = useState('2');
    const [dues, setDues] = useState('30000');

    const monthly = toNum(daily) * 30;
    const m = SAVINGS_MODEL;
    const parts = [
        { label: L('মেয়াদ-লস কমবে', 'Less expiry loss'), v: monthly * (Math.min(toNum(expiry), 30) / 100) * m.expiryCut },
        { label: L('বাকি আদায় বাড়বে', 'More dues collected'), v: toNum(dues) * m.duesCollect },
        { label: L('ক্যাশের গরমিল কমবে', 'Less cash mismatch'), v: monthly * m.leakage },
        { label: L('ফেরত যাওয়া কাস্টমার থাকবে', 'Customers kept when out of stock'), v: monthly * m.lostSales },
    ];
    const total = Math.round(parts.reduce((a, p) => a + p.v, 0));
    const pro = planPrice(useStore(), 'pharmacy_pro');

    const field = (id, label, value, set, suffix, hint) => (
        <div>
            <label htmlFor={id} className="mb-1 block text-[15px] font-semibold text-slate-700">
                {label}
            </label>
            <div className="flex h-12 items-center rounded-xl border border-line bg-white px-3 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
                <input id={id} inputMode="decimal" value={value} onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ''))} className="h-full min-w-0 flex-1 bg-transparent text-lg font-semibold tabular-nums outline-none" />
                <span className="text-sm text-muted">{suffix}</span>
            </div>
            {hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
        </div>
    );

    return (
        <section id="savings" aria-labelledby="savings-h" className="py-14 sm:py-20">
            <div className="mx-auto max-w-6xl px-4">
                <Head id="savings-h" title={L('এই মাসে আপনার কত বাঁচবে?', 'How much could you save this month?')} sub={L('৩টা সংখ্যা দিন — আনুমানিক হিসাব দেখুন', 'Enter 3 numbers — see an estimate')} />
                <div className="mt-8 grid gap-6 md:grid-cols-2 md:gap-10">
                    <div className="space-y-5">
                        {field('sv-daily', L('দিনে গড় বিক্রি', 'Average daily sales'), daily, setDaily, '৳')}
                        {field('sv-expiry', L('মেয়াদ পেরিয়ে নষ্ট (বিক্রির কত %)', 'Expiry loss (% of sales)'), expiry, setExpiry, '%', L('না জানলে ২% ধরুন', 'If unsure, use 2%'))}
                        {field('sv-dues', L('এখন মোট বাকি', 'Total dues owed to you now'), dues, setDues, '৳')}
                    </div>
                    <div className="flex flex-col rounded-[1.75rem] border-2 border-brand-500 bg-white p-5 sm:p-7" aria-live="polite">
                        <div className="text-sm font-semibold text-brand-800">{L('আনুমানিক মাসিক সাশ্রয়', 'Estimated monthly saving')}</div>
                        <div className="font-display mt-1 text-5xl leading-none tabular-nums text-brand-800">{taka(total)}</div>
                        <ul className="mt-5 text-[15px]">
                            {parts.map((p) => (
                                <li key={p.label} className="flex justify-between gap-3 border-t border-line py-2.5">
                                    <span className="text-slate-600">{p.label}</span>
                                    <span className="font-semibold tabular-nums">{taka(Math.round(p.v))}</span>
                                </li>
                            ))}
                        </ul>
                        {pro > 0 && total > 0 && (
                            <p className="font-display mt-4 text-[1.1rem] italic leading-snug text-marigold-800">
                                {L(`Pro প্যাকেজের দাম ${taka(pro)}/মাস — আনুমানিক সাশ্রয় তার ${bnNum(Math.max(1, Math.round(total / pro)))} গুণ`, `The Pro plan is ${taka(pro)}/month — about ${Math.max(1, Math.round(total / pro))}× that in savings`)}
                            </p>
                        )}
                        <p className="mt-auto pt-4 text-xs text-muted">
                            {L(
                                'এটা শুধু আনুমানিক হিসাব — আপনার দোকানের আসল ফল আলাদা হতে পারে। ধরা হয়েছে: মেয়াদ-লস ৬০% কম, মাসে বাকির ২০% বেশি আদায়, বিক্রির ০.৫% গরমিল ও ১% হারানো বিক্রি রক্ষা।',
                                'Only an estimate — your shop’s real result may differ. Assumes 60% less expiry loss, 20% more dues collected per month, 0.5% cash mismatch and 1% lost sales recovered.',
                            )}
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}
