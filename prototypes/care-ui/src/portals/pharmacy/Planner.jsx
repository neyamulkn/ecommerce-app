// Agent F — Business Planner.
//  • নতুন ফার্মেসি: startup calculator (investment, rent, salary, other, margin → monthly expense, break-even, payback, ROI).
//  • আমার দোকান: live break-even for this month from the real P&L (fixed costs = last full month's expenses).

import { useMemo, useState } from 'react';
import { Store, Calculator, Save, Trash2, TrendingUp, Target, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, ChipTabs, Field, LinkButton, PageHeader, Stat, Input } from '../../ui/kit';
import { cx, fmtNum, digits } from '../../lib/format';
import { computePnl, rangeFor } from './F_engine';
import { Confirm, MoneyInput, tk } from './F_ui';

const f1 = (x) => fmtNum(x, { decimals: 1 });

const DEFAULTS = { investment: '800000', stock: '500000', rent: '15000', salary: '15000', other: '6000', margin: 15, daily: '18000', target: '40000' };
const n = (v) => parseFloat(v) || 0;

export default function Planner() {
    const { L } = useStore();
    const [tab, setTab] = useState('live');
    return (
        <div className="pb-6">
            <PageHeader title="ব্যবসার পরিকল্পনা" en="Business planner" subtitle={L('কত বিক্রি হলে খরচ উঠবে, কত দিনে টাকা ফেরত আসবে — সহজ হিসাব।', 'How much you must sell to cover costs, and when your money comes back.')} />
            <ChipTabs
                className="mb-4"
                value={tab}
                onChange={setTab}
                aria-label={L('পরিকল্পনার ধরন', 'Plan type')}
                items={[
                    { value: 'live', label: L('আমার দোকান (এই মাস)', 'My shop (this month)') },
                    { value: 'startup', label: L('নতুন ফার্মেসি খুলতে চাই', 'Starting a new pharmacy') },
                ]}
            />
            {tab === 'live' ? <LiveBreakEven /> : <Startup />}
        </div>
    );
}

/* ---------------- existing pharmacy ---------------- */

function LiveBreakEven() {
    const st = useStore();
    const { L } = st;
    const d = useMemo(() => {
        const mtd = computePnl(st, rangeFor('this_month'));
        const last = computePnl(st, rangeFor('last_month'));
        const t = new Date();
        const daysInMonth = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
        const dayNo = t.getDate() - 1 + Math.max(0.05, Math.min(1, (t.getHours() - 8) / 15));
        const fixed = Math.max(last.expenses.total, mtd.expenses.total);
        const chargePct = mtd.net ? (mtd.charges.total / mtd.net) * 100 : 0;
        const lossPct = last.net ? (last.losses.total / last.net) * 100 : 0;
        const margin = Math.max(1, (mtd.gpPct || last.gpPct) - chargePct - lossPct);
        const be = fixed / (margin / 100);
        const beSoFar = (be * dayNo) / daysInMonth;
        const projected = (mtd.net / dayNo) * daysInMonth;
        const projProfit = projected * (margin / 100) - fixed;
        const left = Math.max(0, be - mtd.net);
        const daysLeft = Math.max(1, daysInMonth - t.getDate() + 1);
        return { mtd, last, fixed, margin, be, beSoFar, projected, projProfit, left, perDayNeeded: left / daysLeft, daysInMonth, reached: mtd.net >= be };
    }, [st]);
    const pct = Math.min(100, (d.mtd.net / d.be) * 100);
    const onTrack = d.mtd.net >= d.beSoFar;

    return (
        <div className="space-y-4">
            <Card className={cx('p-4', onTrack ? 'border-emerald-200 bg-emerald-50/50' : 'border-amber-200 bg-amber-50/50')}>
                <div className="flex items-start gap-3">
                    {onTrack ? <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" /> : <AlertTriangle className="h-6 w-6 shrink-0 text-amber-600" />}
                    <div>
                        <div className="font-semibold">
                            {d.reached ? L('এ মাসের সব খরচ উঠে গেছে — এখন থেকে যা বিক্রি, তার লাভ আপনার!', 'Costs covered — from here it is profit!') : onTrack ? L('ঠিক পথে আছেন', 'On track') : L('খরচ তুলতে বিক্রি একটু পিছিয়ে', 'Sales are behind break-even')}
                        </div>
                        <p className="mt-0.5 text-sm text-slate-700">
                            {d.reached
                                ? L(`এ মাসে দরকার ছিল ${tk(d.be)}, বিক্রি হয়েছে ${tk(d.mtd.net)}।`, `Needed ${tk(d.be)}, sold ${tk(d.mtd.net)}.`)
                                : L(`খরচ তুলতে এ মাসে আরও ${tk(d.left)} বিক্রি লাগবে — বাকি দিনগুলোতে দৈনিক ${tk(d.perDayNeeded)}।`, `Sell ${tk(d.left)} more — ${tk(d.perDayNeeded)} per remaining day.`)}
                        </p>
                    </div>
                </div>
                <div className="mt-3">
                    <div className="h-4 overflow-hidden rounded-full bg-white ring-1 ring-line">
                        <div className={cx('h-full rounded-full', d.reached ? 'bg-emerald-500' : 'bg-brand-600')} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-muted">
                        <span>
                            {L('বিক্রি', 'Sold')} {tk(d.mtd.net)}
                        </span>
                        <span>
                            {L('খরচ ওঠার সীমা', 'Break-even')} {tk(d.be)}
                        </span>
                    </div>
                </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('মাসের খরচ (ধরে)', 'Monthly costs')} value={tk(d.fixed)} hint={L('গত মাসের খরচ অনুযায়ী', 'from last month')} />
                <Stat label={L('প্রতি ১০০ টাকায় লাভ', 'Profit per ৳100')} value={`৳${f1(d.margin)}`} hint={L('চার্জ ও ক্ষতি বাদে', 'after charges & losses')} />
                <Stat label={L('দৈনিক দরকার', 'Needed per day')} value={tk(d.be / d.daysInMonth)} tone="brand" />
                <Stat label={L('মাস শেষে লাভ (অনুমান)', 'Month-end profit (est.)')} value={tk(d.projProfit)} tone={d.projProfit >= 0 ? 'green' : 'red'} hint={`${L('বিক্রি', 'sales')} ~${tk(d.projected)}`} />
            </div>
            <Card className="p-4 text-sm text-slate-700">
                <div className="mb-1 flex items-center gap-2 font-semibold">
                    <Calculator className="h-4 w-4 text-slate-400" /> {L('হিসাবটা কীভাবে', 'How it is calculated')}
                </div>
                <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted">
                    <li>{L('খরচ ওঠার সীমা = মাসের খরচ ÷ প্রতি ১০০ টাকায় লাভ × ১০০', 'Break-even = monthly costs ÷ margin')}</li>
                    <li>{L(`মাসের খরচ: গত মাসে ভাড়া, বেতন, বিল মিলিয়ে ${tk(d.last.expenses.total)}`, `Monthly costs: last month ${tk(d.last.expenses.total)}`)}</li>
                    <li>{L(`এ মাসের ওষুধ বিক্রির লাভ ${f1(d.mtd.gpPct)}% থেকে bKash/কার্ড চার্জ ও নষ্ট ওষুধ বাদ দিয়ে ${f1(d.margin)}%`, 'Margin after charges and losses')}</li>
                </ul>
                <LinkButton to="/pharmacy/profit-loss?p=this_month" arrow className="mt-2">
                    {L('এ মাসের লাভ-লোকসান দেখুন', 'This month’s P&L')}
                </LinkButton>
            </Card>
        </div>
    );
}

/* ---------------- startup calculator ---------------- */

function Startup() {
    const { L, fin_plans = [], fin_savePlan, fin_deletePlan, notify } = useStore();
    const [v, setV] = useState(DEFAULTS);
    const [name, setName] = useState('');
    const [del, setDel] = useState(null);
    const set = (k) => (x) => setV({ ...v, [k]: x });

    const monthly = n(v.rent) + n(v.salary) + n(v.other);
    const m = Number(v.margin) / 100;
    const be = m > 0 ? monthly / m : 0;
    const sales = n(v.daily) * 30;
    const profit = sales * m - monthly;
    const payback = profit > 0 ? n(v.investment) / profit : null;
    const roi = n(v.investment) ? ((profit * 12) / n(v.investment)) * 100 : 0;
    const forTarget = m > 0 ? (n(v.target) + monthly) / m / 30 : 0;
    const turns = n(v.stock) ? (sales * (1 - m)) / n(v.stock) : 0;

    return (
        <div className="grid gap-4 lg:grid-cols-5">
            <Card className="space-y-3 p-4 lg:col-span-2">
                <div className="flex items-center gap-2 font-semibold">
                    <Store className="h-4 w-4 text-slate-400" /> {L('আপনার পরিকল্পনা', 'Your plan')}
                </div>
                <Field label={L('মোট বিনিয়োগ', 'Total investment')} hint={L('দোকান সাজানো, ফ্রিজ, কম্পিউটার, লাইসেন্স ও প্রথম স্টক মিলিয়ে', 'Decoration, fridge, computer, licence and first stock')}>
                    <MoneyInput value={v.investment} onChange={set('investment')} />
                </Field>
                <Field label={L('এর মধ্যে প্রথম ওষুধ কেনায়', 'Of which opening stock')}>
                    <MoneyInput value={v.stock} onChange={set('stock')} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label={L('মাসিক দোকান ভাড়া', 'Monthly rent')}>
                        <MoneyInput value={v.rent} onChange={set('rent')} />
                    </Field>
                    <Field label={L('মাসিক বেতন (সব স্টাফ)', 'Monthly salaries')}>
                        <MoneyInput value={v.salary} onChange={set('salary')} />
                    </Field>
                </div>
                <Field label={L('বিদ্যুৎ, ইন্টারনেট, অন্যান্য (মাসে)', 'Bills & other (monthly)')}>
                    <MoneyInput value={v.other} onChange={set('other')} />
                </Field>
                <div>
                    <div className="mb-1 flex justify-between text-[13px] font-medium text-slate-700">
                        <span>{L('প্রতি ১০০ টাকা বিক্রিতে লাভ (মার্জিন)', 'Margin per ৳100')}</span>
                        <b>৳{digits(v.margin)}</b>
                    </div>
                    <input type="range" min={5} max={30} step={1} value={v.margin} onChange={(e) => set('margin')(Number(e.target.value))} className="h-11 w-full accent-brand-700" />
                    <p className="text-xs text-muted">{L('বাংলাদেশে সাধারণত ১২–১৮ টাকা (ছাড় বাদে)।', 'Usually 12–18 in Bangladesh (after discount).')}</p>
                </div>
                <Field label={L('আশা করছেন দৈনিক বিক্রি', 'Expected daily sales')}>
                    <MoneyInput value={v.daily} onChange={set('daily')} />
                </Field>
                <Field label={L('মাসে কত লাভ চান?', 'Monthly profit you want')}>
                    <MoneyInput value={v.target} onChange={set('target')} />
                </Field>
            </Card>

            <div className="space-y-4 lg:col-span-3">
                <Card className="p-4">
                    <div className="text-sm text-muted">{L('খরচ উঠাতে দৈনিক বিক্রি লাগবে', 'Daily sales to cover costs')}</div>
                    <div className="text-4xl font-bold tabular-nums text-brand-700">{tk(be / 30)}</div>
                    <div className="text-sm text-muted">
                        {L('মাসে', 'Monthly')} {tk(be)} · {L('মাসের খরচ', 'monthly costs')} {tk(monthly)}
                    </div>
                </Card>
                <div className="grid grid-cols-2 gap-3">
                    <Stat label={L('মাসিক লাভ (আপনার বিক্রি ধরে)', 'Monthly profit at your sales')} value={tk(profit)} tone={profit >= 0 ? 'green' : 'red'} icon={TrendingUp} />
                    <Stat label={L('বিনিয়োগ ফেরত আসবে', 'Payback')} value={payback ? L(`${fmtNum(Math.ceil(payback))} মাসে`, `${Math.ceil(payback)} months`) : L('লাভ নেই', 'No profit')} tone={payback && payback <= 36 ? 'brand' : 'amber'} hint={payback ? `≈ ${f1(payback / 12)} ${L('বছর', 'years')}` : ''} />
                    <Stat label={L('বছরে বিনিয়োগে লাভ (ROI)', 'Yearly return (ROI)')} value={`${fmtNum(roi, { decimals: 0 })}%`} tone={roi > 0 ? 'green' : 'red'} hint={L('ব্যাংকের সুদ সাধারণত ৮–১০%', 'Bank FD is ~8–10%')} />
                    <Stat label={L(`${tk(n(v.target))} লাভে দৈনিক বিক্রি`, `Daily sales for target`)} value={tk(forTarget)} icon={Target} />
                </div>
                <Card className="p-4 text-sm">
                    <div className="mb-1 font-semibold">{L('সহজ কথায়', 'In plain words')}</div>
                    <p className="text-slate-700">
                        {profit >= 0
                            ? L(`দৈনিক ${tk(n(v.daily))} বিক্রি হলে মাসে প্রায় ${tk(profit)} লাভ থাকবে, আর ${fmtNum(Math.ceil(payback || 0))} মাসে বিনিয়োগের ${tk(n(v.investment))} ফেরত আসবে।`, `At ${tk(n(v.daily))}/day you keep about ${tk(profit)} a month.`)
                            : L(`দৈনিক ${tk(n(v.daily))} বিক্রিতে খরচ উঠবে না — কমপক্ষে ${tk(be / 30)} দৈনিক বিক্রি লাগবে, অথবা ভাড়া/বেতন কমাতে হবে।`, `At ${tk(n(v.daily))}/day costs are not covered.`)}
                    </p>
                    {turns > 0 && <p className="mt-1 text-xs text-muted">{L(`প্রথম স্টক মাসে প্রায় ${f1(turns)} বার ঘুরবে (বিক্রি হয়ে আবার কিনতে হবে)।`, `Stock turns ~${turns.toFixed(1)}× a month.`)}</p>}
                    <p className="mt-2 text-xs text-muted">{L('এটি সরল হিসাব। আসল ব্যবসায় ওষুধভেদে মার্জিন, বাকি বিক্রি ও মেয়াদ শেষের ক্ষতি আলাদা হতে পারে।', 'Simplified — real margins, credit sales and expiry losses vary.')}</p>
                </Card>
                <Card className="p-4">
                    <div className="mb-2 font-semibold">{L('পরিকল্পনা সেভ করুন', 'Save this plan')}</div>
                    <div className="flex gap-2">
                        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={L('যেমন: উত্তরা সেক্টর ৭ দোকান', 'e.g. Uttara shop')} />
                        <Button
                            onClick={() => {
                                fin_savePlan(name || L('আমার পরিকল্পনা', 'My plan'), v);
                                setName('');
                            }}
                        >
                            <Save className="h-4 w-4" /> {L('সেভ', 'Save')}
                        </Button>
                    </div>
                    {fin_plans.length > 0 ? (
                        <ul className="mt-3 divide-y divide-line">
                            {fin_plans.map((p) => (
                                <li key={p.id} className="flex items-center gap-2 py-2">
                                    <button
                                        type="button"
                                        className="min-h-11 min-w-0 flex-1 text-left"
                                        onClick={() => {
                                            setV({ ...DEFAULTS, ...p.inputs });
                                            notify(L(`"${p.name}" খোলা হলো`, `Loaded "${p.name}"`));
                                        }}
                                    >
                                        <div className="truncate text-sm font-medium">{p.name}</div>
                                        <div className="text-xs text-muted">
                                            {L('বিনিয়োগ', 'Investment')} {tk(n(p.inputs.investment))} · {L('দৈনিক বিক্রি', 'daily')} {tk(n(p.inputs.daily))}
                                        </div>
                                    </button>
                                    <Button variant="ghost" size="icon" onClick={() => setDel(p)} aria-label={L('মুছুন', 'Delete')}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="mt-2 text-xs text-muted">{L('কয়েকটি এলাকা/দোকানের হিসাব সেভ করে তুলনা করতে পারবেন।', 'Save several shops to compare.')}</p>
                    )}
                </Card>
            </div>
            <Confirm open={!!del} title={L('পরিকল্পনা মুছবেন?', 'Delete plan?')} text={del?.name} onOk={() => fin_deletePlan(del.id)} onClose={() => setDel(null)} />
        </div>
    );
}
