// Admin → ফি ও প্ল্যান → "ব্যবহার ও খরচ": what every portal really uses (SMS, AI, automation) and what it costs us —
// so plans can be priced from numbers. Three simple blocks:
//   1. প্ল্যান ধরে — per portal + plan: accounts, average cost per account, plan price → লাভ / লোকসান
//   2. কে কত — every account: cost and its biggest uses
//   3. ইউনিটের খরচ — ৳ per SMS / AI call / automation run (নমুনা, editable)
// Counting runs by itself (lib/usage.js); nothing here blocks anyone. Real build: usage_events rollup.

import { useState } from 'react';
import { useStore } from '../../mock/store';
import { Badge, Card, ChipTabs, Input, SectionTitle } from '../../ui/kit';
import { cx, fmtNum, taka } from '../../lib/format';
import { METERS, PORTAL_BN, costOf, countsOf, monthBack } from '../../lib/usage';
import { USE_ACCOUNTS } from '../../mock/slices/usage';
import { planPrice } from '../../mock/slices/fees';
import { Note } from './common';
import { planOf } from '../../lib/planList';

const tk = (n) => taka(Math.round(n)); // whole taka on this page

const PLAN_BN = { starter: 'স্টার্টার', pro: 'প্রো', enterprise: 'এন্টারপ্রাইজ', free: 'ফ্রি', plus: 'প্লাস', business: 'বিজনেস' };

/** The account's plan now (live demo accounts follow what was chosen in the demo). */
function accountPlan(st, a) {
    if (a.id === 'ph:shifa') return st.stk_plan?.current || a.plan;
    if (a.id === 'sup:rahman') return st.sup_package || a.plan;
    return a.plan;
}
/** Monthly price of a portal's plan (০ = free). */
function priceOf(st, portal, plan) {
    if (portal === 'supplier') return planPrice(st, `supplier_${plan}`);
    const key = { pharmacy: `pharmacy_${plan}`, doctor: `doctor_${plan}`, provider: `provider_${plan}` }[portal];
    return key ? planPrice(st, key) : 0;
}

export default function UsageCost() {
    const st = useStore();
    const [back, setBack] = useState(1); // last full month by default
    const [open, setOpen] = useState(null);
    const month = monthBack(back);
    const rows = USE_ACCOUNTS.map((a) => {
        const counts = countsOf(st, a.id, month);
        const plan = accountPlan(st, a);
        return { ...a, plan, counts, cost: costOf(st, counts), price: priceOf(st, a.portal, plan) };
    });
    // per portal + plan
    const groups = {};
    for (const r of rows) {
        const g = (groups[`${r.portal}|${r.plan}`] ||= { portal: r.portal, plan: r.plan, price: r.price, n: 0, cost: 0 });
        g.n += 1;
        g.cost += r.cost;
    }
    const total = rows.reduce((a, r) => a + r.cost, 0);
    const platform = costOf(st, countsOf(st, 'platform', month));

    return (
        <div className="space-y-4">
            <Note>কে কত SMS, AI আর অটোমেশন ব্যবহার করে আর তাতে আমাদের কত খরচ — নিজে থেকে গোনা হয়। প্ল্যানের দাম ঠিক করার সময় “প্ল্যান ধরে” অংশটা দেখুন। এখানে কিছু আটকায় না। বেশিরভাগ অ্যাকাউন্ট নমুনা।</Note>
            <ChipTabs
                value={String(back)}
                onChange={(v) => setBack(Number(v))}
                items={[
                    { value: '0', label: 'এই মাস (চলছে)' },
                    { value: '1', label: 'গত মাস' },
                    { value: '2', label: 'তার আগের মাস' },
                ]}
            />

            <Card className="p-4">
                <SectionTitle>প্ল্যান ধরে — গড় খরচ বনাম দাম</SectionTitle>
                <ul className="divide-y divide-line">
                    {Object.values(groups).map((g) => {
                        const avg = g.cost / g.n;
                        const left = g.price - avg;
                        return (
                            <li key={`${g.portal}${g.plan}`} className="flex items-center justify-between gap-3 py-2.5">
                                <span className="min-w-0">
                                    <span className="block text-sm font-medium">
                                        {PORTAL_BN[g.portal]} · {planOf(st, g.portal, g.plan)?.name || PLAN_BN[g.plan] || g.plan} <span className="text-xs font-normal text-muted">({fmtNum(g.n)}টা অ্যাকাউন্ট)</span>
                                    </span>
                                    <span className="block text-xs text-muted tabular-nums">
                                        গড় খরচ {tk(avg)} · দাম {g.price ? tk(g.price) : 'ফ্রি'}
                                    </span>
                                </span>
                                <span className={cx('shrink-0 text-right text-sm font-semibold tabular-nums', left >= 0 ? 'text-emerald-700' : 'text-rose-700')}>
                                    {left >= 0 ? `+${tk(left)}` : `−${tk(-left)}`}
                                    <span className="block text-[11px] font-normal">{left >= 0 ? 'থাকে' : 'লোকসান'}</span>
                                </span>
                            </li>
                        );
                    })}
                </ul>
                <p className="mt-2 text-xs text-muted">
                    মোট খরচ {tk(total)} · প্ল্যাটফর্মের নিজের অটোমেশন {tk(platform)}। লাল = দামের চেয়ে খরচ বেশি — সীমা বা দাম ঠিক করতে হবে (ফ্রি প্ল্যান লাল হবেই; সেটা কতটা, তা দেখুন)।
                </p>
            </Card>

            <Card className="p-4">
                <SectionTitle>কে কত</SectionTitle>
                <ul className="divide-y divide-line">
                    {[...rows]
                        .sort((a, b) => b.cost - a.cost)
                        .map((r) => {
                            const top = Object.entries(r.counts).sort((a, b) => b[1] * (st.use_costs?.[b[0]] ?? 0) - a[1] * (st.use_costs?.[a[0]] ?? 0));
                            const isOpen = open === r.id;
                            return (
                                <li key={r.id}>
                                    <button type="button" onClick={() => setOpen(isOpen ? null : r.id)} className="flex w-full items-center justify-between gap-2 py-2.5 text-left" aria-expanded={isOpen}>
                                        <span className="min-w-0">
                                            <span className="block truncate text-sm font-medium">
                                                {r.name} {r.demo && <Badge tone="slate">নমুনা</Badge>}
                                            </span>
                                            <span className="block truncate text-xs text-muted">
                                                {PORTAL_BN[r.portal]} · {planOf(st, r.portal, r.plan)?.name || PLAN_BN[r.plan] || r.plan} · {top.slice(0, 2).map(([k, n]) => `${METERS[k]?.bn || k} ${fmtNum(n)}`).join(' · ') || 'ব্যবহার নেই'}
                                            </span>
                                        </span>
                                        <span className="shrink-0 text-sm font-semibold tabular-nums">{tk(r.cost)}</span>
                                    </button>
                                    {isOpen && (
                                        <ul className="mb-2 space-y-0.5 rounded-xl bg-slate-50 p-2.5 text-xs">
                                            {top.map(([k, n]) => (
                                                <li key={k} className="flex justify-between gap-2">
                                                    <span>{METERS[k]?.bn || k}</span>
                                                    <span className="tabular-nums">
                                                        {fmtNum(n)} {METERS[k]?.unit} · {tk(n * (st.use_costs?.[k] ?? 0))}
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </li>
                            );
                        })}
                </ul>
            </Card>

            <FreeAllowanceCard />

            <Card className="p-4">
                <SectionTitle>প্রতি ইউনিটের খরচ (নমুনা)</SectionTitle>
                <div className="grid gap-2 sm:grid-cols-2">
                    {Object.entries(METERS).map(([k, m]) => (
                        <label key={k} className="flex items-center justify-between gap-2 rounded-xl p-2.5 ring-1 ring-line">
                            <span className="text-sm">
                                {m.bn} <span className="text-xs text-muted">/ {m.unit}</span>
                            </span>
                            <span className="flex items-center gap-1">
                                ৳
                                <Input className="h-9 w-20 text-right" inputMode="decimal" value={String(st.use_costs?.[k] ?? m.cost)} onChange={(e) => st.use_setCost(k, Math.max(0, Number(e.target.value.replace(/[^\d.]/g, '')) || 0))} aria-label={`${m.bn} — প্রতি ${m.unit} খরচ`} />
                            </span>
                        </label>
                    ))}
                </div>
                <button type="button" onClick={st.use_resetCosts} className="mt-2 text-xs font-medium text-brand-700">
                    নমুনার মানে ফেরান
                </button>
            </Card>
        </div>
    );
}

const FREE_PLAN_BN = { patient_free: 'রোগী · ফ্রি', pharmacy_any: 'ফার্মেসি · অ্যাড-অন ছাড়া', doctor_free: 'ডাক্তার · ফ্রি', provider_free: 'পল্লী চিকিৎসক · ফ্রি', supplier_starter: 'সাপ্লায়ার · স্টার্টার', field_free: 'মাঠের খাতা' };

/** Free taste of the paid AI per plan: how many, per day / week / month (lib/allowance.js). */
function FreeAllowanceCard() {
    const st = useStore();
    const free = st.use_free || {};
    return (
        <Card className="p-4">
            <SectionTitle>ফ্রি প্ল্যানে কতটুকু AI</SectionTitle>
            <p className="mb-2 text-xs text-muted">ফ্রি / ছোট প্ল্যানে অল্প করে AI দিন — মানুষ চেখে দেখবে। শেষ হলে সেই দিন / সপ্তাহে আর পাবে না, পরের দিন আবার। প্রো প্ল্যান বা অ্যাড-অন নিলে সীমা নেই। জরুরি লক্ষণ যাচাই সবসময় ফ্রি।</p>
            <div className="space-y-3">
                {Object.keys(free).map((plan) => (
                    <div key={plan}>
                        <div className="text-sm font-medium">{FREE_PLAN_BN[plan] || plan}</div>
                        <ul className="mt-1 divide-y divide-line rounded-xl ring-1 ring-line">
                            {Object.entries(free[plan]).map(([k, r]) => (
                                <li key={k} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                                    <span className="min-w-0">{METERS[k]?.bn || k}</span>
                                    <span className="flex items-center gap-1.5">
                                        <Input className="h-9 w-16 text-right" inputMode="numeric" value={String(r.n)} onChange={(e) => st.use_setFree(plan, k, { n: Math.max(0, Number(e.target.value.replace(/\D/g, '')) || 0) })} aria-label={`${METERS[k]?.bn} — কতটা ফ্রি`} />
                                        <select value={r.per} onChange={(e) => st.use_setFree(plan, k, { per: e.target.value })} className="h-9 rounded-lg border border-line bg-white px-2 text-sm" aria-label="কত সময়ে">
                                            <option value="day">প্রতিদিন</option>
                                            <option value="week">প্রতি সপ্তাহে</option>
                                            <option value="month">প্রতি মাসে</option>
                                        </select>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </Card>
    );
}
