// Agent F — Profit & Loss. Simple story first (আয় − খরচ = লাভ), full statement on tap.
// Profit ≠ Cash ≠ Stock value: buying stock is not an expense, supplier payment settles a due,
// owner drawings / capital are shown separately and never deducted.

import { useMemo, useRef, useState } from 'react';
import { printReport } from '../../ui/ReportPrint';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Printer, Sparkles, AlertTriangle, Settings2, Wallet, ChevronRight, Lightbulb } from 'lucide-react';
import { useStore } from '../../mock/store';
import { shopOf } from '../../lib/shop';
import { accessOf } from '../../mock/slices/session';
import { catBn } from '../../mock/slices/finance';
import { Button, Card, PageHeader, PageActions, SubTabs, ChoiceMenu, Field, Badge, Input, FormPopover, LinkButton, EmptyState } from '../../ui/kit';
import { computePnl, explain, rangeLabel as rawRangeLabel, LOSS_BN, recurringDue, downloadCsv, OTHER_BN, keyOf, rangeFor } from './F_engine';
import { PeriodBar, usePeriod, StatRow, Bars, Delta, tk } from './F_ui';
import { cx, digits, fmtNum } from '../../lib/format';
import ExtraIncomeCard from './ExtraIncomeCard';
import FirstSteps from '../../ui/FirstSteps';
import PnlTrend from './PnlTrend';

const rangeLabel = (r) => digits(rawRangeLabel(r));
const pc = (n) => fmtNum(n, { decimals: 1 });

const PAY_BN = { Cash: 'নগদ', bKash: 'বিকাশ', Nagad: 'নগদ (Nagad)', Card: 'কার্ড', Rocket: 'রকেট', Bank: 'ব্যাংক', Due: 'বাকিতে' };

export default function ProfitLoss() {
    const myShop = shopOf(useStore()); // this shop's own name / phone (Settings → profile)
    const st = useStore();
    const { L, session, stk_outlets = [], medicines, expenses = [], notify } = st;
    const [params] = useSearchParams();
    const per = usePeriod(params.get('p') || 'today');
    const printRef = useRef(null);
    // ?o=all from হিসাব → মাস শেষ (that card counts every outlet) — same number on both pages; the owner on "all" sees all
    const [outlet, setOutlet] = useState(params.get('o') || (session?.outletId && session.outletId !== 'all' ? session.outletId : (stk_outlets.length > 1 ? 'all' : 'main')));
    const [tab, setTab] = useState('outlet');
    const [view, setView] = useState('story'); // short tabs: summary / statement / where from
    const acc = accessOf(st);

    const cur = useMemo(() => computePnl(st, per.range, { outlet }), [st, per.range.from, per.range.to, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    const prev = useMemo(() => computePnl(st, per.prev, { outlet }), [st, per.prev.from, per.prev.to, per.prev.fraction, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    const why = useMemo(() => explain(cur, prev), [cur, prev]);
    const costTotal = cur.cogs + cur.expenses.total + cur.losses.total + cur.charges.total;
    const prevLabel = per.preset === 'today' ? L('গতকাল এই সময় পর্যন্ত (আনুমানিক)', 'Yesterday until this time (est.)') : rangeLabel(per.prev);

    if (!acc.can('view_cost'))
        return (
            <div>
                <PageHeader title="লাভ-লোকসান" en="Profit & Loss" />
                <div data-tour="pnl-blocked">
                    <EmptyState
                        icon={AlertTriangle}
                        tone="amber"
                        title={L('লাভ দেখার অনুমতি নেই', 'No permission to see profit')}
                        text={L('মালিক কর্মী → অনুমতি থেকে "কেনা দাম/লাভ দেখা" চালু করলে দেখতে পাবেন।', 'You need the "View cost/profit" permission.')}
                    />
                </div>
            </div>
        );

    // Warnings that change how much to trust the number.
    const warnings = [];
    const isThisMonth = per.range.to >= keyOf(new Date().toISOString()) && per.range.from <= keyOf(new Date().toISOString());
    const rd = recurringDue(st);
    if (isThisMonth && rd.length) warnings.push({ text: L(`${digits(rd.length)}টি নিয়মিত খরচ (${rd.map((r) => r.head).join(', ')}) এখনো কনফার্ম হয়নি — কনফার্ম করলে লাভ কমবে।`, `${rd.length} recurring expenses not confirmed yet.`), to: '/pharmacy/finance?tab=expenses' });
    const monthR = rangeFor('this_month');
    const salaryThisMonth = expenses.some((e) => (e.category === 'Salary' || /salary|বেতন/i.test(e.head || '')) && keyOf(e.at) >= monthR.from);
    if (per.range.from <= monthR.to && per.range.to >= monthR.from && cur.days >= 5 && new Date().getDate() >= 5 && !salaryThisMonth)
        warnings.push({ text: L('এ মাসের বেতন এখনো খরচে আসেনি — কর্মী → বেতন থেকে বেতন দিলে যোগ হবে।', 'This month’s salary is not posted yet.'), to: '/pharmacy/attendance' });
    if (cur.expenses.pending) warnings.push({ text: L(`${tk(cur.expenses.pending)} খরচ অনুমোদনের অপেক্ষায় (লাভে ধরা হয়নি)।`, `${tk(cur.expenses.pending)} expenses waiting for approval.`), to: '/pharmacy/finance?tab=expenses' });

    const outletName = (id) => stk_outlets.find((o) => o.id === id)?.name || id;
    const medName = (id) => (Number(id) === 0 ? OTHER_BN : medicines.find((m) => m.id === Number(id))?.brand || id);

    const breakdown = (() => {
        if (tab === 'outlet') return Object.entries(cur.byOutlet).map(([id, o]) => ({ label: outletName(id), value: o.net - o.cogs - (o.exp || 0), sub: `${L('বিক্রি', 'Sales')} ${tk(o.net)} · ${L('ওষুধের লাভ', 'GP')} ${tk(o.net - o.cogs)} · ${L('খরচ', 'Exp')} ${tk(o.exp || 0)}` }));
        if (tab === 'category') {
            const byCat = {};
            for (const [id, v] of Object.entries(cur.byMed)) {
                const c = Number(id) === 0 ? 'অন্যান্য' : medicines.find((m) => m.id === Number(id))?.category || 'অন্যান্য';
                const x = (byCat[c] ||= { net: 0, gp: 0 });
                x.net += v.net;
                x.gp += v.net - v.cogs;
            }
            return Object.entries(byCat)
                .map(([c, v]) => ({ label: c, value: v.gp, sub: `${L('বিক্রি', 'Sales')} ${tk(v.net)} · ${L('প্রতি ১০০ টাকায় লাভ', 'Margin')} ${pc(v.net ? (v.gp / v.net) * 100 : 0)}` }))
                .sort((a, b) => b.value - a.value);
        }
        if (tab === 'method') return Object.entries(cur.byMethod).map(([m, v]) => ({ label: PAY_BN[m] || m, value: v, sub: cur.charges.byMethod[m] ? `${L('চার্জ', 'Charge')} ${tk(cur.charges.byMethod[m])}` : m === 'Due' ? L('এখনো টাকা আসেনি — বাকি খাতায়', 'Not collected yet') : '' })).sort((a, b) => b.value - a.value);
        return Object.entries(cur.byCashier).map(([c, v]) => ({ label: c, value: v.net, sub: `${fmtNum(Math.round(v.invoices))} ${L('বিল', 'bills')} · ${L('ওষুধের লাভ (আনুমানিক)', 'GP (approx.)')} ${tk((v.net * cur.gpPct) / 100)}` })).sort((a, b) => b.value - a.value);
    })();

    const exportCsv = () => {
        const R = [
            [`${myShop.name} — লাভ-লোকসান`, rawRangeLabel(per.range), outlet === 'all' ? 'সব আউটলেট' : outletName(outlet)],
            [],
            ['খাত', 'এই সময়', 'আগের সময়'],
            ['মোট বিক্রি', Math.round(cur.gross), Math.round(prev.gross)],
            ['− ফেরত (Sales returns)', Math.round(cur.returns), Math.round(prev.returns)],
            ['− ছাড় (Discounts)', Math.round(cur.discount), Math.round(prev.discount)],
            ['= নিট বিক্রি', Math.round(cur.net), Math.round(prev.net)],
            ['− ওষুধের কেনা দাম', Math.round(cur.cogs), Math.round(prev.cogs)],
            ['= ওষুধ বিক্রির লাভ', Math.round(cur.gp), Math.round(prev.gp)],
            ['Gross margin %', cur.gpPct.toFixed(1), prev.gpPct.toFixed(1)],
            ...Object.keys(LOSS_BN).map((k) => [`− ${LOSS_BN[k]}`, Math.round(cur.losses[k] || 0), Math.round(prev.losses[k] || 0)]),
            ...Object.entries(cur.expenses.byCat).map(([c, v]) => [`− ${catBn(c)}`, Math.round(v), Math.round(prev.expenses.byCat[c] || 0)]),
            ['− Payment charges', Math.round(cur.charges.total), Math.round(prev.charges.total)],
            ['= আসল লাভ', Math.round(cur.netOp), Math.round(prev.netOp)],
            [],
            ['মালিকের উত্তোলন — লাভ থেকে বাদ নয়', Math.round(cur.drawings), Math.round(prev.drawings)],
            ['মালিকের মূলধন (Capital) — আয় নয়', Math.round(cur.capital), Math.round(prev.capital)],
            [],
            ['Breakdown', '', ''],
            ...breakdown.map((b) => [b.label, Math.round(b.value), b.sub]),
            [],
            ['ওষুধ', 'বিক্রি', 'লাভ'],
            ...Object.entries(cur.byMed).map(([id, v]) => [medName(id), Math.round(v.net), Math.round(v.net - v.cogs)]),
        ];
        downloadCsv(`profit-loss-${per.range.from}-${per.range.to}`, R);
        notify(L('ফাইল ডাউনলোড হয়েছে — এক্সেলে খুলুন', 'CSV downloaded'));
    };

    // a brand-new shop with no sale and no expense yet: nothing to add up — say what fills this page
    if (st.ses_emptyShop && !(st.sales || []).length && !expenses.length)
        return (
            <div className="space-y-4">
                <PageHeader title="লাভ-লোকসান" en="Profit & Loss" subtitle={L('কত বিক্রি হলো, কত খরচ হলো, আসলে কত লাভ থাকলো।', 'What came in, what went out, what is left.')} />
                <FirstSteps
                    title={L('এখনো হিসাব করার মতো কিছু নেই', 'Nothing to add up yet')}
                    text={L('বিক্রি করলে আর দোকানের খরচ (ভাড়া, বেতন, বিদ্যুৎ) লিখলে এখানে নিজে নিজে দেখাবে — আজ, এই মাসে আসলে কত লাভ থাকলো।', 'Sell and write down shop costs — the profit shows here by itself.')}
                    steps={[
                        { to: '/pharmacy/pos', label: L('প্রথম বিক্রি করুন', 'First sale') },
                        { to: '/pharmacy/finance', label: L('দোকানের খরচ লিখুন', 'Write a shop cost') },
                    ]}
                />
            </div>
        );

    return (
        <div className="pb-6" ref={printRef}>
            <PageHeader
                title="লাভ-লোকসান"
                en="Profit & Loss"
                subtitle={L('কত বিক্রি হলো, কত খরচ হলো, আসলে কত লাভ থাকলো।', 'What came in, what went out, what is left.')}
                actions={
                    <PageActions
                        label={L('ডাউনলোড', 'Download')}
                        items={[
                            { label: L('এক্সেল', 'Excel'), icon: Download, onClick: exportCsv },
                            { label: L('প্রিন্ট / PDF', 'Print / PDF'), icon: Printer, onClick: () => printReport({ title: 'লাভ-লোকসান', period: rangeLabel(per.range), node: printRef.current, shop: shopOf(st)?.name }) },
                        ]}
                    />
                }
            />
            <PeriodBar preset={per.preset} onPreset={per.setPreset} custom={per.custom} onCustom={per.setCustom} outlet={outlet} onOutlet={setOutlet} />
            {/* one calculation: the statement is read from the double-entry book (হিসাব → টাকা কোথায়) */}
            <p className="-mt-2 mb-3 text-xs text-muted">
                {cur.source === 'book'
                    ? L('হিসাব খাতা থেকে — বিক্রি, কেনা দাম, খরচ সব খাতায় অটো লেখা।', 'Read from the books.')
                    : L(`খাতা শুরু ${digits(rawRangeLabel({ from: cur.bookStart, to: cur.bookStart }))} — এর আগের দিনগুলো পুরনো বিক্রির রেকর্ড থেকে।`, 'Days before the books started come from old sales records.')}
            </p>

            <SubTabs
                aria-label={L('লাভ-লোকসানের ভাগ', 'P&L sections')}
                value={view}
                onChange={setView}
                items={[
                    { value: 'story', label: L('সারাংশ', 'Summary') },
                    { value: 'statement', label: L('বিস্তারিত হিসাব', 'Statement') },
                    { value: 'where', label: L('কোথা থেকে লাভ', 'Where profit comes from') },
                ]}
            />
            {view === 'story' && (
            <>
            {/* this month's income besides medicine (moved from the home page) */}
            <div className="mb-4">
                <ExtraIncomeCard />
            </div>
            {/* ---------- the story ---------- */}
            <Card data-tour="pnl-story" className={cx('mb-4 overflow-hidden', cur.netOp >= 0 ? 'border-emerald-200' : 'border-rose-200')}>
                <div className={cx('p-4', cur.netOp >= 0 ? 'bg-emerald-50/70' : 'bg-rose-50/70')}>
                    <div className="text-sm text-slate-600">{cur.netOp >= 0 ? L('আসল লাভ', 'Real profit') : L('লোকসান', 'Loss')} · {rangeLabel(per.range)}</div>
                    <div className={cx('mt-1 text-4xl font-bold tabular-nums', cur.netOp >= 0 ? 'text-emerald-700' : 'text-rose-700')}>{tk(cur.netOp)}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                        <Delta cur={cur.netOp} prev={prev.netOp} /> {L('তুলনা', 'vs')} {prevLabel}: {tk(prev.netOp)}
                    </div>
                </div>
                <div className="grid grid-cols-3 divide-x divide-line border-t border-line text-center">
                    <div className="p-3">
                        <div className="text-xs text-muted">{L('আয় (বিক্রি)', 'Income (sales)')}</div>
                        <div className="text-lg font-semibold tabular-nums">{tk(cur.net)}</div>
                        <Delta cur={cur.net} prev={prev.net} />
                    </div>
                    <div className="p-3">
                        <div className="text-xs text-muted">{L('সব খরচ', 'All costs')}</div>
                        <div className="text-lg font-semibold tabular-nums text-rose-700">− {tk(costTotal)}</div>
                        <div className="text-[11px] text-muted">{L('ওষুধের দাম + দোকান খরচ', 'Medicine cost + shop costs')}</div>
                    </div>
                    <div className="p-3">
                        <div className="text-xs text-muted">{L('লাভ', 'Profit')}</div>
                        <div className={cx('text-lg font-semibold tabular-nums', cur.netOp >= 0 ? 'text-emerald-700' : 'text-rose-700')}>= {tk(cur.netOp)}</div>
                        <div className="text-[11px] text-muted">{cur.net ? `${L('১০০ টাকায়', 'per ৳100')} ${pc((cur.netOp / cur.net) * 100)}` : '—'}</div>
                    </div>
                </div>
            </Card>

            {/* মাস ধরে আয়, খরচ, লাভ — core's monthly trend, plus a plain line and tap-a-month */}
            <PnlTrend outlet={outlet} onPick={(r) => r && (per.setCustom({ from: r.from, to: r.to }), per.setPreset('custom'))} />

            {warnings.map((w, i) => (
                <Link key={i} to={w.to} className="mb-2 flex min-h-11 items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="flex-1">{w.text}</span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                </Link>
            ))}

            {why.length > 0 && (
                <Card className="mb-4 p-4">
                    <div className="mb-2 flex items-center gap-2 font-semibold">
                        <Lightbulb className="h-4 w-4 text-amber-500" /> {cur.netOp < prev.netOp ? L('কেন লাভ কম?', 'Why is profit lower?') : L('কেন লাভ বদলালো?', 'What changed?')}
                    </div>
                    <ul className="space-y-1.5 text-sm">
                        {why.map((w, i) => (
                            <li key={i} className="flex gap-2">
                                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', w.tone === 'red' ? 'bg-rose-500' : w.tone === 'green' ? 'bg-emerald-500' : 'bg-amber-500')} />
                                <span>{w.text}</span>
                            </li>
                        ))}
                    </ul>
                    <LinkButton to="/pharmacy/assistant" className="mt-2">
                        <Sparkles className="h-4 w-4" /> {L('AI সহকারীকে জিজ্ঞেস করুন', 'Ask the AI assistant')}
                    </LinkButton>
                </Card>
            )}
            </>
            )}

            {view === 'statement' && (
            <>
            {/* ---------- statement ---------- */}
            <Card className="mb-4 overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-3 py-2.5">
                    <span className="font-semibold">{L('বিস্তারিত হিসাব', 'Statement')}</span>
                    <span className="text-xs text-muted">{L('যেকোনো লাইনে চাপ দিলে ভেতরের হিসাব', 'Tap a line for details')}</span>
                </div>
                <StatRow label={L('মোট বিক্রি', 'Gross sales')} value={cur.gross} prev={prev.gross} hint={L('MRP-তে মোট যত টাকার ওষুধ বিক্রি হয়েছে, ছাড় ও ফেরতের আগে।', 'All sales at MRP before discount and returns.')} />
                <StatRow sign="−" label={L('কাস্টমার ফেরত', 'Sales returns')} value={cur.returns} prev={prev.returns} goodUp={false} hint={L('কাস্টমার ওষুধ ফেরত দিলে যত টাকা ফেরত/বাদ গেছে।', 'Money given back for returned medicines.')} />
                <StatRow sign="−" label={L('ছাড়', 'Discounts')} value={cur.discount} prev={prev.discount} goodUp={false} sub={cur.gross ? `${pc((cur.discount / cur.gross) * 100)}%` : ''} hint={L('কাউন্টারে দেওয়া সব ডিসকাউন্ট।', 'All counter discounts.')} />
                <StatRow strong sign="=" label={L('নিট বিক্রি', 'Net sales')} value={cur.net} prev={prev.net} hint={L('আসলে যত টাকার বিক্রি হলো (বাকিসহ)।', 'What you actually sold for (incl. credit).')} />
                <StatRow sign="−" label={L('ওষুধের কেনা দাম', 'Cost of medicines sold')} value={cur.cogs} prev={prev.cogs} goodUp={false} hint={L('যে ওষুধ বিক্রি হলো সেগুলো কিনতে গড়ে কত লেগেছিল। স্টক কেনা খরচ নয় — বিক্রি হলে তবেই এখানে আসে।', 'What the sold medicines cost you (weighted average). Buying stock is not an expense.')} />
                <StatRow strong sign="=" tone="green" label={L('ওষুধ বিক্রির লাভ', 'Gross profit')} sub={`(${pc(cur.gpPct)}%)`} value={cur.gp} prev={prev.gp} hint={L('ওষুধ বিক্রির লাভ = বিক্রি − ওষুধের কেনা দাম। প্রতি ১০০ টাকা বিক্রিতে কত টাকা থাকে তা ব্র্যাকেটে।', 'Gross profit = sales − cost of medicines.')} />
                <StatRow sign="−" label={L('নষ্ট / মেয়াদ শেষ', 'Inventory losses')} value={cur.losses.total} prev={prev.losses.total} goodUp={false} hint={L('মেয়াদ শেষ, ভাঙা, স্টক গণনায় কম পাওয়া বা বিক্রি বন্ধ রাখা স্টক থেকে ফেলে দেওয়া ওষুধের কেনা দাম।', 'Expired, damaged, missing or destroyed stock at cost.')}>
                    <ul className="space-y-1 text-sm">
                        {Object.entries(LOSS_BN).map(([k, bn]) => (
                            <li key={k} className="flex justify-between">
                                <span className="text-muted">{bn}</span>
                                <span className="tabular-nums">{tk(cur.losses[k] || 0)}</span>
                            </li>
                        ))}
                        {cur.losses.rows.slice(0, 5).map((l) => (
                            <li key={l.id} className="text-xs text-muted">
                                • {medName(l.medicineId)} — {l.note} ({tk(l.value)})
                            </li>
                        ))}
                    </ul>
                    <LinkButton to="/pharmacy/expiry-claims" arrow className="text-sm">
                        {L('মেয়াদের আগে কোম্পানিতে ফেরত দিন', 'Return to company before expiry')}
                    </LinkButton>
                </StatRow>
                <StatRow sign="−" label={L('দোকানের খরচ', 'Operating expenses')} value={cur.expenses.total} prev={prev.expenses.total} goodUp={false} hint={L('ভাড়া, বেতন, বিদ্যুৎ, ইন্টারনেট, পরিবহন ইত্যাদি। ওষুধ কেনা ও সাপ্লায়ার পেমেন্ট এখানে নেই।', 'Rent, salary, bills, transport… not stock purchases or supplier payments.')}>
                    <Bars rows={Object.entries(cur.expenses.byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ label: catBn(c), value: v, sub: prev.expenses.byCat[c] ? `${L('আগে', 'Before')} ${tk(prev.expenses.byCat[c])}` : '' }))} tone="bg-rose-400" empty={L('এই সময়ে খরচ নেই', 'No expenses')} />
                    <LinkButton to="/pharmacy/finance?tab=expenses" arrow className="mt-1 text-sm">
                        {L('খরচ যোগ / দেখুন', 'Add / view expenses')}
                    </LinkButton>
                </StatRow>
                <StatRow sign="−" label={L('bKash / Nagad / কার্ড চার্জ', 'Payment charges')} value={cur.charges.total} prev={prev.charges.total} goodUp={false} hint={L('মোবাইল ব্যাংকিং ও কার্ডে টাকা নিলে কোম্পানি যে % কেটে রাখে।', 'Fees kept by bKash/Nagad/card.')}>
                    <ul className="space-y-1 text-sm">
                        {Object.entries(cur.charges.byMethod).map(([m, v]) => (
                            <li key={m} className="flex justify-between">
                                <span className="text-muted">
                                    {PAY_BN[m] || m} ({digits(st.fin_settings?.charges?.[m] ?? 0)}%)
                                </span>
                                <span className="tabular-nums">{tk(v)}</span>
                            </li>
                        ))}
                    </ul>
                    <ChargePopover />

                </StatRow>
                {/* hand-written income (দিনের হিসাব → আয় লিখুন) — adds to profit */}
                {(cur.otherIncome > 0 || prev.otherIncome > 0) && (
                    <StatRow sign="+" label={L('অন্য আয়', 'Other income')} value={cur.otherIncome} prev={prev.otherIncome} hint={cur.serviceFees > 0 ? L(`সেবা ফি ${tk(cur.serviceFees)} (পরামর্শ, স্বাস্থ্য মাপা) + ইনসেনটিভ, কার্টন বিক্রি — দিনের হিসাবে লেখা।`, 'Service fees + hand-written income.') : L('ইনসেনটিভ, ভাড়া, কার্টন বিক্রি — দিনের হিসাবে হাতে লেখা।', 'Written by hand in the day book.')} />
                )}
                <StatRow strong sign="=" tone={cur.netOp >= 0 ? 'green' : 'red'} label={L('আসল লাভ', 'Net operating profit')} value={cur.netOp} prev={prev.netOp} hint={L('সব খরচ ও ক্ষতি বাদ দিয়ে ব্যবসায় যা থাকলো।', 'What the business earned after everything.')} />
            </Card>

            <Card className="mb-4 p-4">
                <div className="mb-2 flex items-center gap-2 font-semibold">
                    <Wallet className="h-4 w-4 text-slate-400" /> {L('মালিকের টাকা (লাভে ধরা হয়নি)', 'Owner money (not in profit)')}
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-xl bg-slate-50 p-3">
                        <div className="text-xs text-muted">{L('মালিক তুলেছেন', 'Drawings')}</div>
                        <div className="text-lg font-semibold tabular-nums">{tk(cur.drawings)}</div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                        <div className="text-xs text-muted">{L('মালিক দিয়েছেন (মূলধন)', 'Capital in')}</div>
                        <div className="text-lg font-semibold tabular-nums">{tk(cur.capital)}</div>
                    </div>
                </div>
                <p className="mt-2 text-xs text-muted">{L('নিজের জন্য টাকা তোলা দোকানের খরচ নয়, আর নিজের টাকা দেওয়া আয় নয় — তাই লাভ থেকে বাদ/যোগ করা হয়নি।', 'Owner withdrawals are not expenses; owner capital is not income.')}</p>
                {cur.drawings > Math.max(0, cur.netOp) && cur.drawings > 0 && <Badge tone="amber" className="mt-2">{L('লাভের চেয়ে বেশি তোলা হয়েছে', 'Drew more than the profit')}</Badge>}
                <LinkButton to="/pharmacy/finance" arrow className="mt-1">
                    {L('মালিকের টাকা দেওয়া/তোলা লিখুন', 'Record owner money')}
                </LinkButton>
            </Card>
            </>
            )}

            {/* ---------- breakdowns ---------- */}
            {view === 'where' && (
            <Card className="p-4">
                <div className="mb-2 font-semibold">{L('কোথা থেকে লাভ?', 'Where profit comes from')}</div>
                <ChoiceMenu
                    label={L('ভাগ', 'By')} className="mb-3"
                    options={[
                        { value: 'outlet', label: L('আউটলেট', 'Outlet') },
                        { value: 'category', label: L('ক্যাটাগরি', 'Category') },
                        { value: 'method', label: L('পেমেন্ট', 'Payment') },
                        { value: 'cashier', label: L('ক্যাশিয়ার', 'Cashier') },
                    ]}
                    value={tab}
                    onChange={setTab}
                />
                <p className="mb-3 text-xs text-muted">
                    {tab === 'outlet' && L('প্রতিটি আউটলেটের লাভ = বিক্রি − ওষুধের দাম − সেই আউটলেটের খরচ।', 'Outlet profit = sales − medicine cost − that outlet’s expenses.')}
                    {tab === 'category' && L('ক্যাটাগরি অনুযায়ী ওষুধ বিক্রির লাভ।', 'Gross profit by category.')}
                    {tab === 'method' && L('কোন মাধ্যমে কত টাকার বিক্রি।', 'Sales by payment method.')}
                    {tab === 'cashier' && L('কে কত টাকার বিক্রি করেছে।', 'Sales by cashier.')}
                </p>
                <Bars rows={breakdown} tone={tab === 'method' || tab === 'cashier' ? 'bg-brand-600' : 'bg-emerald-500'} />
                <LinkButton to="/pharmacy/sales-book?by=med" arrow className="mt-2">
                    {L('কোন ওষুধে কত লাভ — কেনা-বেচার হিসাবে দেখুন', 'Profit by medicine — buy & sell book')}
                </LinkButton>
            </Card>
            )}
        </div>
    );
}

/** Payment charge % per method → FormPopover anchored to "চার্জ % বদলান" (small numeric edits). */
function ChargePopover() {
    const { fin_settings, fin_setCharge, notify, L } = useStore();
    const [vals, setVals] = useState({});
    return (
        <FormPopover
            title={L('পেমেন্ট চার্জ (%)', 'Payment charges (%)')}
            onOpenChange={(o) => o && setVals({ ...(fin_settings?.charges || {}) })}
            saveText={L('সেভ করুন', 'Save')}
            onSave={() => {
                for (const [m, v] of Object.entries(vals)) fin_setCharge(m, parseFloat(v) || 0);
                notify(L('চার্জ সেভ হয়েছে — লাভের হিসাব আপডেট হলো', 'Charges saved'));
            }}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} type="button" variant="soft" className="mt-2">
                    <Settings2 className="h-4 w-4" /> {L('চার্জ % বদলান', 'Change charge %')}
                </Button>
            )}
        >
            <p className="mb-3 text-sm text-muted">{L('প্রতি ১০০ টাকা লেনদেনে কত টাকা কেটে রাখে।', 'How much is kept per ৳100.')}</p>
            <div className="grid grid-cols-2 gap-3">
                {Object.keys(vals).map((m, i) => (
                    <Field key={m} label={PAY_BN[m] || m}>
                        <Input autoFocus={i === 0} inputMode="decimal" value={vals[m]} onChange={(e) => setVals({ ...vals, [m]: e.target.value.replace(/[^\d.]/g, '') })} />
                    </Field>
                ))}
            </div>
        </FormPopover>
    );
}
