// বিক্রির হিসাব — one page for "কোন ওষুধ / কোম্পানি / সাপ্লায়ার / কর্মী / কাস্টমারের কত বিক্রি, কবে".
// One filter row on top (কবেকার ▾ · দেখুন ▾ · খুঁজুন), cards, things worth a look, then the list. Tap a
// company / supplier → its medicines; tap a medicine → its own sheet. Numbers: salesBookCalc.js (same as লাভ-লোকসান).
// URL: ?by=med|company|supplier|generic|staff|customer &pin=company:Square &p=this_month — other pages link here.
// Doc: docs/pharmacy/sales-book.md

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, Search, X, Share2, Sparkles, Target, Pill, Building2, Truck, FlaskConical, Layers, Users, User, ChevronRight, Copy, MessageCircle, Info, Plus, ShieldAlert, TrendingUp, ShoppingBag, Wallet, Boxes } from 'lucide-react';
import { useStore } from '../../mock/store';
import { accessOf } from '../../mock/slices/session';
import { Button, Card, PageHeader, ChipTabs, ChoiceMenu, Badge, EmptyState, Input, Modal } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { taka, fmtQty, fmtNum, digits, cx } from '../../lib/format';
import { searchItems } from '../../lib/search';
import { shopOf } from '../../lib/shop';
import { PrintButton } from '../../ui/ReportPrint';
import { rangeFor, prevRange, rangeLabel, dkey, today0, addDays, downloadCsv, OTHER_ID } from './F_engine';
import { Delta, tk } from './F_ui';
import { BY, PIN_BN, salesBook, salesInsights, targetProgress, shareText } from './salesBookCalc';
import BuySellChart from './BuySellChart';
import { MedSheet, GroupSheet, TargetModal } from './BookSheets';
import StatCard from '../../ui/StatCard';
import DateRangePicker from '../../ui/DateRangePicker';
import FirstSteps from '../../ui/FirstSteps';
import { menuFeatures } from '../../lib/shopSize';
import { leakAlerts } from './auto/leakWatch';
import { comingLess } from './auto/comingLess';
import LeakProof from './auto/LeakProof';

const P = '/pharmacy';
const ICON = { med: Pill, company: Building2, supplier: Truck, generic: FlaskConical, category: Layers, staff: Users, customer: User };
const PERIODS = [
    { value: 'today', bn: 'আজ', en: 'Today' },
    { value: 'yesterday', bn: 'গতকাল', en: 'Yesterday' },
    { value: 'd7', bn: '৭ দিন', en: '7 days' },
    { value: 'this_month', bn: 'এই মাস', en: 'This month' },
    { value: 'last_month', bn: 'গত মাস', en: 'Last month' },
    { value: 'm6', bn: '৬ মাস', en: '6 months' },
    { value: 'this_year', bn: 'এই বছর', en: 'This year' },
    { value: 'all', bn: 'সব সময়', en: 'All time' },
    { value: 'custom', bn: 'তারিখ বাছুন', en: 'Pick dates' },
];
const OWN = { d7: 7, m6: 182 };
/** the first day the shop has any sale or purchase — "সব সময়" starts there */
const firstDay = (st) => [...(st.sales || []).map((x) => x.at), ...(st.purchases || []).map((x) => x.invoiceDate || x.at), ...(st.stk_pastPurchases || []).map((x) => x.invoiceDate || x.at)].map((d) => String(d || '').slice(0, 10)).filter(Boolean).sort()[0];
function periodOf(preset, custom, st) {
    const t = today0();
    if (preset === 'all') return { range: { from: firstDay(st) || dkey(addDays(t, -364)), to: dkey(t) }, prev: { from: '1900-01-01', to: '1900-01-01' }, all: true }; // nothing before "all"
    const range = OWN[preset] ? { from: dkey(addDays(t, -(OWN[preset] - 1))), to: dkey(t) } : rangeFor(preset, custom);
    return { range, prev: prevRange(OWN[preset] ? 'custom' : preset, range) };
}
const thisMonth = () => rangeFor('this_month');
const parsePin = (v) => {
    if (!v) return null;
    const i = v.indexOf(':');
    if (i < 0) return null;
    const type = v.slice(0, i);
    const id = v.slice(i + 1);
    return PIN_BN[type] ? { type, id: type === 'med' || (type === 'supplier' && /^\d+$/.test(id)) ? Number(id) : id } : null;
};

export default function SalesBook() {
    const st = useStore();
    const { L, medicines, suppliers = [], session, sb_targets = [], notify, stockOf } = st;
    const acc = accessOf(st);
    const seeCost = acc.can('view_cost');
    const [params, setParams] = useSearchParams();
    const by = BY.some((b) => b.value === params.get('by')) ? params.get('by') : 'med';
    const pin = parsePin(params.get('pin'));
    const preset = PERIODS.some((p) => p.value === params.get('p')) ? params.get('p') : 'this_month'; // opens on the month (owner 2026-11-24)
    const [custom, setCustom] = useState({ from: dkey(addDays(today0(), -6)), to: dkey(today0()) });
    const outlet = session?.outletId && session.outletId !== 'all' ? session.outletId : 'all';
    const set = (patch) => {
        const next = { by, p: preset, pin: pin ? `${pin.type}:${pin.id}` : '', ...patch };
        // defaults (by=med, p=today, no pin) stay out of the URL
        setParams(Object.fromEntries(Object.entries(next).filter(([k, v]) => v && !(k === 'by' && v === 'med') && !(k === 'p' && v === 'this_month'))), { replace: true });
    };
    const setPin = (p, nextBy) => set({ pin: p ? `${p.type}:${p.id}` : '', ...(nextBy ? { by: nextBy } : {}) });

    const { range, prev } = periodOf(preset, custom, st);
    const cur = useMemo(() => salesBook(st, range, { by, pin, outlet }), [st, range.from, range.to, by, pin?.type, pin?.id, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    const before = useMemo(() => salesBook(st, prev, { by, pin, outlet }), [st, prev.from, prev.to, by, pin?.type, pin?.id, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    const looks = useMemo(() => salesInsights(cur, before, { by }), [cur, before, by]);
    // sort by any money column (owner 2026-11-24: "কোনটায় লাভ বেশি / কোথায় স্টক আটকে") — headers on the laptop, a menu on phones
    const [sort, setSort] = useState({ k: 'net', d: -1 });
    useEffect(() => setSort({ k: 'net', d: -1 }), [by]); // a new view starts sorted by বিক্রি
    const valOf = (r, k) => (k === 'profit' ? r.net - r.cogs : k === 'bought' ? r.bought || 0 : k === 'stock' ? r.stockVal || 0 : k === 'bills' ? r.bills || 0 : r.net);
    const sorted = useMemo(() => {
        const other = (r) => r.key === '__other' || r.key === String(OTHER_ID);
        return [...cur.rows].sort((a, b) => other(a) - other(b) || (valOf(a, sort.k) - valOf(b, sort.k)) * sort.d);
    }, [cur, sort.k, sort.d]); // eslint-disable-line react-hooks/exhaustive-deps
    const pager = useLocalTable(sorted, { perPage: 20, resetOn: [by, pin?.id, range.from, range.to, sort.k, sort.d] });
    const max = Math.max(1, ...cur.rows.map((r) => r.net));
    const beforeOf = Object.fromEntries(before.rows.map((r) => [r.key, r.net]));
    // one line above the list when every row is a guess; a badge per row only when some are exact
    const allApprox = cur.approx && cur.rows.every((r) => r.approx || r.key === '__other');

    const pinMed = pin?.type === 'med' ? medicines.find((m) => m.id === pin.id) : null;
    const pinLabel = !pin ? '' : pin.type === 'med' ? pinMed?.brand || '—' : pin.type === 'supplier' ? suppliers.find((s) => String(s.id) === String(pin.id))?.name || '—' : pin.id;
    const target = pin?.type === 'company' ? sb_targets.find((t) => t.company === pin.id) : null;
    const targetP = useMemo(() => (target ? targetProgress(st, target, thisMonth()) : null), [st, target]);
    const periodText = digits(rangeLabel(range));
    // the date button speaks English dates, like the calendar (owner: "BD-তে তারিখ ইংরেজিতে")
    const enDay = (k) => new Date(`${k}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const enRange = range.from === range.to ? enDay(range.from) : `${enDay(range.from)} – ${enDay(range.to)}`;
    const tag = preset === 'custom' ? enRange : L(PERIODS.find((x) => x.value === preset)?.bn || '', PERIODS.find((x) => x.value === preset)?.en || '');
    const printRef = useRef(null);
    const [medSheet, setMedSheet] = useState(null);
    const [groupSheet, setGroupSheet] = useState(null); // { type: 'company' | 'supplier', id, label }
    const [share, setShare] = useState(false);
    const [targetOpen, setTargetOpen] = useState(false);
    // কর্মী view: the same নজরে রাখুন alerts as the home card (leakWatch.js, last 30 days) — owner / manager only
    const [proof, setProof] = useState(null);
    const watch = useMemo(() => (by === 'staff' && seeCost ? leakAlerts(st).filter((a) => a.who) : []), [st, by, seeCost]);
    const watchOf = (name) => watch.filter((a) => a.who === name).length;
    const lessCount = useMemo(() => (by === 'customer' ? comingLess(st).length : 0), [st, by]);

    const tapRow = (r) => {
        if (by === 'med') return r.medId ? setMedSheet(r.medId) : null;
        if (r.key === '__other' || r.key === 'unknown') return null;
        // owner 2026-11-24: "company hole oy company details, osud hole osud details" — one rule: tap = its own drawer
        if (by === 'company' || by === 'supplier') return setGroupSheet({ type: by, id: by === 'supplier' && /^\d+$/.test(r.key) ? Number(r.key) : r.key, label: r.label });
        if (by === 'generic' || by === 'category') return setPin({ type: by, id: by === 'supplier' && /^\d+$/.test(r.key) ? Number(r.key) : r.key }, 'med');
        return null;
    };
    const rowLink = (r) => (by === 'staff' ? `${P}/staff` : by === 'customer' && r.customerId ? `${P}/customers` : null);

    const exportIt = () => {
        downloadCsv(`bikri-${by}-${range.from}-${range.to}`, [
            [BY.find((b) => b.value === by).bn, by === 'med' ? 'পরিমাণ' : 'কত রকম ওষুধ', 'মোট', 'ছাড়', 'ফেরত', 'নিট বিক্রি', ...(seeCost ? ['লাভ', 'কেনা (এই সময়ে)', 'স্টকে আছে (কেনা দামে)'] : [])],
            ...cur.rows.map((r) => [r.label, r.pack ? fmtQty(r.qty, r.pack) : r.kinds || '', Math.round(r.gross), Math.round(r.disc), Math.round(r.ret), Math.round(r.net), ...(seeCost ? [Math.round(r.net - r.cogs), Math.round(r.bought || 0), Math.round(r.stockVal || 0)] : [])]),
        ]);
        notify(L('ফাইল ডাউনলোড হয়েছে — এক্সেলে খুলুন', 'CSV downloaded'));
    };

    const thirdStat = pinMed
        ? { label: L('কত পিস', 'Quantity'), value: fmtQty(Math.max(0, cur.total.qty), pinMed.pack), hint: L(`আগে ${fmtQty(Math.max(0, before.total.qty), pinMed.pack)}`, 'before') }
        : by === 'staff' || by === 'customer'
          ? { label: L('কতটা বিল', 'Bills'), value: fmtNum(Math.round(cur.total.bills)), hint: L(`গড় বিল ${taka(Math.round(cur.total.bills ? cur.total.net / cur.total.bills : 0))}`, 'avg bill') }
          : { label: L('কত রকম ওষুধ', 'Medicines'), value: fmtNum(cur.total.kinds), hint: pin ? L(`${pinLabel}-এর`, '') : L('বিক্রি হয়েছে', 'sold') };

    // a brand-new shop: nothing to count yet — what fills this page, and the two first steps
    if (!firstDay(st))
        return (
            <div className="space-y-4">
                <PageHeader title="কেনা-বেচার হিসাব" en="Sales book" subtitle={L('কোন ওষুধ, কোম্পানি বা সাপ্লায়ারের কত বিক্রি — দিন বেছে দেখুন', 'Sales by medicine, company, supplier')} />
                <FirstSteps
                    icon={TrendingUp}
                    title={L('এখনো কোনো বিক্রি বা কেনা নেই', 'No sales or purchases yet')}
                    text={L('প্রথম বিক্রি বা মাল কেনার মেমো তুললেই এখানে দেখাবে — কোন ওষুধ কত বিক্রি, কত কেনা, কত লাভ, দিনে দিনে।', 'Your first sale or purchase memo starts this book.')}
                    steps={[
                        { to: '/pharmacy/pos', label: L('প্রথম বিক্রি করুন', 'First sale') },
                        { to: '/pharmacy/purchase', label: L('মাল কেনার মেমো তুলুন', 'Add a purchase memo') },
                    ]}
                />
            </div>
        );

    return (
        <div className="space-y-4" ref={printRef}>
            <div data-print-hide>
            <PageHeader
                title="কেনা-বেচার হিসাব"
                en="Sales book"
                subtitle={L('কোন ওষুধ, কোম্পানি বা সাপ্লায়ারের কত বিক্রি — দিন বেছে দেখুন', 'Sales by medicine, company, supplier, staff or customer')}
                actions={
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setShare(true)} disabled={!cur.rows.length}>
                            <Share2 className="h-4 w-4" /> {L('পাঠান', 'Share')}
                        </Button>
                        <Button variant="outline" onClick={exportIt} aria-label={L('এক্সেল ডাউনলোড', 'Excel')}>
                            <Download className="h-4 w-4" />
                        </Button>
                        {/* prints what is on screen — the chosen period, view and filter — with a record header */}
                        <PrintButton title={pinLabel ? `${pinLabel} — কেনা-বেচার হিসাব` : `কেনা-বেচার হিসাব — ${BY.find((b) => b.value === by).bn} অনুযায়ী`} period={periodText} target={printRef} shop={shopOf(st)?.name} />
                    </div>
                }
            />
            </div>

            {/* ONE filter row like the other lists (owner 2026-11-24: the 3-step box took half the screen and pushed the
                numbers down): কবেকার ▾ · দেখুন ▾ · one box to find a medicine / company / supplier. Saved looks are small
                chips under it, next to the dates. On the phone the two menus share a line, the box goes under them. */}
            <div className="space-y-2" data-print-hide>
                <div className="flex flex-wrap items-center gap-2">
                    {/* কবেকার = the calendar itself (owner 2026-11-24): every quick pick on the left, days on the right — one control */}
                    <DateRangePicker
                        label={L('কবেকার', 'When')}
                        value={preset === 'custom' ? custom : range}
                        quick={PERIODS.filter((x) => x.value !== 'custom').map((x) => ({ key: x.value, label: L(x.bn, x.en) }))}
                        quickValue={preset}
                        onQuick={(k) => set({ p: k })}
                        onChange={(r) => r.from && (setCustom(r), set({ p: 'custom' }))}
                        text={`${L('কবেকার', 'When')}: ${preset === 'custom' ? enRange : L(PERIODS.find((x) => x.value === preset)?.bn || '', PERIODS.find((x) => x.value === preset)?.en || '')}`}
                        active={preset !== 'this_month'}
                    />
                    <ChoiceMenu label={L('দেখুন', 'By')} value={by} onChange={(v) => set({ by: v, ...(v === 'staff' ? { pin: '' } : {}) })} options={BY.filter((x) => x.value !== 'staff' || menuFeatures(st).team || by === 'staff').map((x) => ({ value: x.value, label: L(x.bn, x.en) }))} />
                    <div className="w-full min-w-0 sm:w-auto sm:min-w-[16rem] sm:flex-1">
                        {pin ? (
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex min-h-10 items-center gap-2 rounded-full bg-amber-50 px-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
                                    {L(`শুধু ${PIN_BN[pin.type]}: ${pinLabel}`, `Only: ${pinLabel}`)}
                                    <button type="button" onClick={() => setPin(null)} className="-mr-1 grid h-8 w-8 place-items-center rounded-full hover:bg-amber-100" aria-label={L('বাদ দিন', 'Clear')}>
                                        <X className="h-4 w-4" />
                                    </button>
                                </span>
                                {pin.type === 'company' && !target && (
                                    <Button variant="ghost" size="sm" onClick={() => setTargetOpen(true)}>
                                        <Target className="h-4 w-4" /> {L('স্ল্যাব / টার্গেট রাখুন', 'Set purchase slab')}
                                    </Button>
                                )}
                            </div>
                        ) : (
                            <PinSearch onPick={(x) => setPin(x, x.type === 'med' || by === x.type || by === 'staff' ? 'med' : by)} />
                        )}
                    </div>
                </div>
            </div>

            {/* cards — core's metric-card look (icon, period tag), comparison in words, each opens the page behind it */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard icon={TrendingUp} label={L('বিক্রি (নিট)', 'Net sales')} tag={tag} value={tk(cur.total.net)} tone="brand" cur={cur.total.net} prev={preset === 'all' ? null : before.total.net} goodUp sub={preset === 'all' ? L('শুরু থেকে', 'since start') : L(`আগে ${tk(before.total.net)}`, '')} to="/pharmacy/sales" />
                {seeCost ? (
                    <StatCard icon={ShoppingBag} label={L('কেনা', 'Bought')} tag={tag} value={tk(cur.total.bought)} tone="blue" cur={cur.total.bought} prev={preset === 'all' ? null : before.total.bought} sub={L('মাল কেনার মেমো থেকে', 'from purchase memos')} to="/pharmacy/purchase-history" />
                ) : (
                    <StatCard icon={Pill} label={thirdStat.label} tag={tag} value={thirdStat.value} sub={thirdStat.hint} />
                )}
                {seeCost ? (
                    <StatCard icon={Wallet} label={L('ওষুধের লাভ', 'Gross profit')} tag={tag} value={tk(cur.total.net - cur.total.cogs)} tone="green" cur={cur.total.net - cur.total.cogs} prev={preset === 'all' ? null : before.total.net - before.total.cogs} goodUp sub={cur.total.net ? L(`১০০ টাকায় ${fmtNum(((cur.total.net - cur.total.cogs) / cur.total.net) * 100, { decimals: 1 })} টাকা`, '') : ''} to="/pharmacy/profit-loss" />
                ) : (
                    <StatCard icon={Wallet} label={L('লাভ', 'Profit')} value="—" sub={L('দেখার অনুমতি নেই', 'No permission')} />
                )}
                {seeCost ? (
                    <StatCard icon={Boxes} label={L('স্টকে আছে', 'In stock')} tag={L('এখন · কেনা দামে', 'now · at cost')} value={tk(cur.total.stockAll || 0)} tone="slate" sub={pin ? L(`${pinLabel}-এর`, '') : L('পুরো দোকান', 'whole shop')} to="/pharmacy/reports" />
                ) : (
                    <StatCard icon={Boxes} label={L('ছাড় + ফেরত', 'Discount + returns')} tag={tag} value={tk(cur.total.disc + cur.total.ret)} tone="amber" />
                )}
            </div>
            {/* the smaller numbers, one line */}
            <p className="-mt-1 text-xs text-muted">
                {[periodText, thirdStat.label + ' ' + thirdStat.value, `${L('ছাড়', 'Discount')} ${tk(cur.total.disc)}`, `${L('ফেরত', 'Returns')} ${tk(cur.total.ret)}`].join(' · ')}
            </p>
            {/* দিন / মাস ধরে কেনা আর বিক্রি — shop totals (a "শুধু …" pin has the list + the medicine sheet for that) */}
            {!pin && <BuySellChart range={range} seeCost={seeCost} outlet={outlet} onPick={(r) => (setCustom(r), set({ p: "custom" }))} />}
            <p className="-mt-2 text-xs text-muted">
                {preset === 'all'
                    ? L('শুরু থেকে আজ পর্যন্ত — তুলনা নেই', 'From the start — nothing to compare with')
                    : preset === 'today' ? L('তুলনা: গতকাল ঠিক এই সময় পর্যন্ত', 'Compared with yesterday until now') : L(`তুলনা: আগের একই সময় (${digits(rangeLabel(prev))})`, `Compared with ${rangeLabel(prev)}`)}
            </p>

            {targetP && (
                <TargetCard t={target} p={targetP} onEdit={() => setTargetOpen(true)} />
            )}

            {looks.length > 0 && (
                <Card className="p-3 sm:p-4">
                    <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                        <Sparkles className="h-4 w-4 text-brand-600" /> {L('নিজে থেকে চোখে পড়েছে', 'Worth a look')}
                    </div>
                    <ul className="space-y-1.5">
                        {looks.map((x) => (
                            <li key={x.text}>
                                <button type="button" onClick={() => (x.pin.type === 'med' ? setMedSheet(Number(x.pin.id)) : setPin(x.pin, 'med'))} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm hover:bg-slate-50">
                                    <span className={cx('h-2 w-2 shrink-0 rounded-full', x.tone === 'green' ? 'bg-emerald-500' : x.tone === 'red' ? 'bg-rose-500' : 'bg-amber-500')} />
                                    <span className="min-w-0 flex-1">{x.text}</span>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            {watch.length > 0 && (
                <Card className="border-amber-200 p-3 sm:p-4">
                    <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
                        <ShieldAlert className="h-4 w-4 text-rose-600" /> {L('নজরে রাখুন', 'Keep an eye on')}
                    </div>
                    <p className="mb-2 text-xs text-muted">{L('গত ৩০ দিন · শুধু তথ্য, অভিযোগ নয় — চাপলে কোন বিল, কবে, কত', 'Last 30 days · facts, not accusations')}</p>
                    <ul className="space-y-1.5">
                        {watch.map((a) => (
                            <li key={a.key}>
                                <button type="button" onClick={() => setProof(a)} className={cx('flex min-h-12 w-full items-center gap-2 rounded-xl px-3 text-left text-sm ring-1', a.tone === 'red' ? 'bg-rose-50/60 ring-rose-200' : 'bg-amber-50/60 ring-amber-200')}>
                                    <span className="min-w-0 flex-1">{a.title}</span>
                                    {a.amount > 0 && <span className="shrink-0 tabular-nums text-xs">{taka(Math.round(a.amount))}</span>}
                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            {lessCount > 0 && (
                <Link to={`${P}/customers?view=less`} className="flex min-h-12 items-center gap-2 rounded-2xl bg-amber-50 px-4 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
                    <User className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1">{L(`${digits(lessCount)} জন নিয়মিত কাস্টমার আসা কমিয়েছেন — দেখুন ও ফোন দিন`, `${lessCount} regulars coming less`)}</span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                </Link>
            )}

            {/* the list */}
            <Card className="p-3 sm:p-4">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-semibold">
                        {pin && by === 'med' ? L(`${pinLabel}-এর ওষুধ`, `${pinLabel} medicines`) : L(`${BY.find((b) => b.value === by).bn} অনুযায়ী`, `By ${BY.find((b) => b.value === by).en}`)}
                        <span className="ml-1 text-sm font-normal text-muted">({digits(cur.rows.length)})</span>
                    </div>
                    {(by === 'company' || by === 'supplier' || by === 'generic' || by === 'category') && <span className="text-xs text-muted">{L('চাপলে তার ওষুধগুলো দেখাবে', 'Tap to see its medicines')}</span>}
                </div>
                {allApprox && cur.rows.length > 0 && <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{L('সাপ্লায়ারের ভাগ আনুমানিক — নিচে কেন, লেখা আছে।', 'Supplier split is approximate — see the note below.')}</p>}
                {!cur.rows.length ? (
                    <>
                        <EmptyState compact icon={ICON[by]} tone="slate" title={L('এই সময়ে কোনো বিক্রি নেই', 'No sales in this period')} text={pin ? L(`ওপরে অন্য দিন বাছুন বা "${pinLabel}" বাদ দিন।`, 'Pick other days or clear the filter.') : L('ওপরে অন্য দিন বাছুন — যেমন "সব সময়"।', 'Pick other days.')} />
                        <DataTablePagination type={pager.type} meta={pager.meta} page={pager.page} setPage={pager.setPage} loadMore={pager.loadMore} />
                    </>
                ) : (
                    <BookTable
                        rows={pager.data}
                        startIndex={(pager.meta?.from || 1) - 1}
                        total={cur.total}
                        by={by}
                        seeCost={seeCost}
                        sort={sort}
                        onSort={(k) => setSort((x) => (x.k === k ? { k, d: -x.d } : { k, d: -1 }))}
                        setSortK={(k) => setSort({ k, d: -1 })}
                        beforeOf={beforeOf}
                        max={max}
                        allApprox={allApprox}
                        watchOf={watchOf}
                        rowLink={rowLink}
                        tapRow={tapRow}
                        periodText={periodText}
                        footer={<DataTablePagination type={pager.type} meta={pager.meta} page={pager.page} setPage={pager.setPage} loadMore={pager.loadMore} />}
                    />
                )}
            </Card>

            <div className="flex gap-2 rounded-xl bg-slate-50 p-3 text-xs text-muted">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-1">
                    <p>{L('নিট বিক্রি = ছাড় দেওয়ার পরে, ফেরত বাদ দিয়ে। পিস দেখায় বক্স / পাতা / পিস মিলিয়ে।', 'Net = after discount, minus returns.')}</p>
                    {cur.approx && <p>{L('"আনুমানিক" — পুরনো বিক্রিতে কোন ব্যাচ গেছে লেখা নেই, তাই ওই ওষুধ কোন সাপ্লায়ার থেকে কতটা কেনা হয়েছিল সেই ভাগে ধরা হয়েছে। কেনার সময় ব্যাচ লিখলে হিসাব ঠিক ঠিক হয়।', 'Approx.: batch unknown, split by purchase share.')}</p>}
                    {cur.appOnly && <p>{L('কাস্টমারের হিসাব শুধু অ্যাপে কাটা বিল থেকে (পুরনো খাতার বিক্রিতে কাস্টমারের নাম নেই)।', 'Customers: only bills made in the app.')}</p>}
                    {by === 'supplier' && <p>{L('এটা সাপ্লায়ারের কাছ থেকে আনা মালের বিক্রি। কত টাকার কিনেছেন / কত বাকি — সাপ্লায়ার পাতায়।', 'This is sales of goods from the supplier. Purchases & dues are on the supplier page.')} <Link to={`${P}/suppliers`} className="text-brand-700 underline">{L('সাপ্লায়ার', 'Suppliers')}</Link></p>}
                </div>
            </div>

            {groupSheet && (
                <GroupSheet
                    g={groupSheet}
                    range={range}
                    prev={prev}
                    outlet={outlet}
                    periodText={periodText}
                    seeCost={seeCost}
                    onClose={() => setGroupSheet(null)}
                    onMed={(id) => (setGroupSheet(null), setMedSheet(id))}
                    onAll={() => (setGroupSheet(null), setPin({ type: groupSheet.type, id: groupSheet.id }, 'med'))}
                    onTarget={() => setTargetOpen(groupSheet.id)}
                />
            )}
            {medSheet && <MedSheet id={medSheet} range={range} prev={prev} outlet={outlet} periodText={periodText} seeCost={seeCost} onClose={() => setMedSheet(null)} stockOf={stockOf} />}
            {share && <ShareModal onClose={() => setShare(false)} cur={cur} by={by} pinLabel={pinLabel} periodText={periodText} />}
            {targetOpen && <TargetModal company={typeof targetOpen === 'string' ? targetOpen : pin?.id} onClose={() => setTargetOpen(false)} />}
            {proof && <LeakProof alert={proof} onClose={() => setProof(null)} />}
        </div>
    );
}

/** One box: medicine, company, generic or supplier — picks a "শুধু …". */
function PinSearch({ onPick }) {
    const { L, medicines, suppliers = [] } = useStore();
    const [q, setQ] = useState('');
    const options = useMemo(() => {
        const cos = [...new Set(medicines.map((m) => m.company).filter(Boolean))];
        const gens = [...new Set(medicines.map((m) => m.generic).filter(Boolean))];
        return [
            ...medicines.map((m) => ({ type: 'med', id: m.id, label: m.brand, sub: `${m.company || ''} · ${m.generic || ''}`, words: [m.brand, m.nameBn, ...(m.aliases || [])] })),
            ...cos.map((c) => ({ type: 'company', id: c, label: c, sub: L('কোম্পানি', 'Company'), words: [c] })),
            ...suppliers.map((s) => ({ type: 'supplier', id: s.id, label: s.name, sub: L('সাপ্লায়ার', 'Supplier'), words: [s.name] })),
            ...gens.map((g) => ({ type: 'generic', id: g, label: g, sub: L('জেনেরিক', 'Generic'), words: [g] })),
        ];
    }, [medicines, suppliers, L]);
    const hits = q.trim() ? searchItems(options, q, (o) => o.words, { limit: 8 }) : [];
    return (
        <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('নাপা, Square, রহমান… লিখুন', 'Napa, Square, Rahman…')} aria-label={L('ওষুধ, কোম্পানি বা সাপ্লায়ার খুঁজুন', 'Search')} />
            {hits.length > 0 && (
                <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-xl bg-white p-1 shadow-lg ring-1 ring-line">
                    {hits.map((o) => {
                        const Icon = ICON[o.type];
                        return (
                            <li key={`${o.type}:${o.id}`}>
                                <button type="button" onClick={() => (onPick({ type: o.type, id: o.id }), setQ(''))} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-slate-50">
                                    <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                                    <span className="min-w-0 flex-1 truncate font-medium">{o.label}</span>
                                    <span className="shrink-0 text-xs text-muted">{o.sub}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

function TargetCard({ t, p, onEdit }) {
    const { L, stk_outlets = [] } = useStore();
    const many = stk_outlets.filter((o) => o.type !== 'warehouse').length > 1; // company targets count the whole shop
    const done = p.pct >= 100;
    return (
        <Card className={cx('p-3 sm:p-4', done ? 'ring-emerald-200' : '')}>
            <div className="flex flex-wrap items-center gap-2">
                <Target className={cx('h-5 w-5', done ? 'text-emerald-600' : 'text-brand-600')} />
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">{L(`${t.company} — এই মাসে ${taka(t.amount)}-এর মাল কেনার স্ল্যাব`, `${t.company} purchase slab ${taka(t.amount)}`)}{t.demo && <span className="ml-1 text-xs font-normal text-muted">({L('নমুনা', 'sample')})</span>}</div>
                    {t.reward && <div className="text-xs text-muted">{L(`পেলে: ${t.reward}`, `Reward: ${t.reward}`)}</div>}
                </div>
                <Button variant="ghost" size="sm" onClick={onEdit}>{L('বদলান', 'Edit')}</Button>
            </div>
            <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100">
                <div className={cx('h-full rounded-full', done ? 'bg-emerald-500' : p.pct >= 80 ? 'bg-amber-500' : 'bg-brand-500')} style={{ width: `${Math.min(100, p.pct)}%` }} />
            </div>
            <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-sm">
                <span className="tabular-nums">{L(`কেনা ${tk(p.bought)} (${fmtNum(Math.round(p.pct))}%) · বিক্রি ${tk(p.sold)}${many ? ' · সব শাখা মিলিয়ে' : ''}`, `Bought ${tk(p.bought)} (${Math.round(p.pct)}%) · sold ${tk(p.sold)}`)}</span>
                <span className={cx('tabular-nums', done ? 'text-emerald-700' : 'text-muted')}>
                    {done ? L('স্ল্যাব পূরণ হয়েছে 🎉 — SR-কে মনে করিয়ে দিন', 'Slab reached') : L(`আর ${tk(p.left)}-এর মাল কিনলে · ${digits(p.daysLeft)} দিন বাকি`, `${tk(p.left)} more to buy · ${p.daysLeft} days`)}
                </span>
            </div>
            {/* real life: buying only to reach the slab ends in expired stock — say how long it would last (sales speed) */}
            {!done && p.lastsIfFilled != null && (
                <p className={cx('mt-2 rounded-lg px-2.5 py-1.5 text-xs', p.lastsIfFilled > 60 ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-emerald-50 text-emerald-800')}>
                    {p.lastsIfFilled > 60
                        ? L(`সাবধান: বাকি ${tk(p.left)} এখন কিনলে ${t.company}-এর স্টক চলবে ~${digits(p.lastsIfFilled)} দিন — মেয়াদ দেখে, যা চলে শুধু তাই নিন। ছাড়ের চেয়ে মেয়াদের ক্ষতি বেশি হতে পারে।`, `Buying the rest now = ~${p.lastsIfFilled} days of stock — mind expiry.`)
                        : L(`বাকিটা কিনলেও স্টক চলবে ~${digits(p.lastsIfFilled)} দিন — বিক্রির গতিতে সমস্যা নেই।`, `Buying the rest = ~${p.lastsIfFilled} days of stock — fine.`)}
                </p>
            )}
        </Card>
    );
}

function ShareModal({ onClose, cur, by, pinLabel, periodText }) {
    const st = useStore();
    const { L, notify } = st;
    const shop = shopOf(st)?.name || 'আমাদের ফার্মেসি';
    const title = pinLabel ? L(`${pinLabel}-এর বিক্রি`, `${pinLabel} sales`) : L(`${BY.find((b) => b.value === by).bn} অনুযায়ী বিক্রি`, 'Sales');
    const text = shareText({ shop, title, period: periodText, rows: cur.rows, total: cur.total, fmtQty, taka });
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            notify(L('কপি হয়েছে — যেখানে খুশি পেস্ট করুন', 'Copied'));
        } catch {
            notify(L('কপি করা গেল না — লেখাটা নিজে সিলেক্ট করুন', 'Could not copy'), 'error');
        }
    };
    return (
        <Modal open onClose={onClose} title={L('কোম্পানি / সাপ্লায়ারকে পাঠান', 'Share')} subtitle={L('শুধু কত পিস আর কত টাকা যায় — কেনা দাম বা লাভ কখনো যায় না', 'Only quantities and amounts — never cost or profit')}>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-sm">{text}</pre>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <Button onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')}>
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                </Button>
                <Button variant="outline" onClick={copy}>
                    <Copy className="h-4 w-4" /> {L('কপি', 'Copy')}
                </Button>
            </div>
        </Modal>
    );
}

/* ===================== the list: table on laptop / tablet, 2×2 boxes on phones ===================== */
// Owner 2026-11-24 ("full width na raki box or table wise … clear sob kisu buja jai"): one column per number with its
// name on top (core DataTable), a total row that matches the cards, sort by tapping a header; phones get a box per row
// with the numbers in a labelled 2×2 grid. কর্মী / কাস্টমার: বিল আর গড় বিল instead of কেনা / স্টক (they mean nothing there).

function BookTable({ rows, startIndex, total, by, seeCost, sort, onSort, setSortK, beforeOf, max, allApprox, watchOf, rowLink, tapRow, footer, periodText }) {
    const { L } = useStore();
    const people = by === 'staff' || by === 'customer';
    const money = seeCost && !people; // লাভ · কেনা · স্টকে
    const showProfit = seeCost && by !== 'staff';
    const other = (r) => r.key === '__other' || r.key === String(OTHER_ID);
    const opens = (r) => !!rowLink(r) || (!people && !other(r));
    const qtyText = (r) => (r.pack ? fmtQty(Math.max(0, r.qty), r.pack) : people ? L(`${digits(Math.round(r.bills))}টা বিল`, `${Math.round(r.bills)} bills`) : L(`${digits(r.kinds)} রকম ওষুধ`, `${r.kinds} medicines`));
    const profit = (r) => r.net - r.cogs;
    const SortHead = ({ k, children }) => (
        <button type="button" onClick={() => onSort(k)} className={cx('inline-flex items-center gap-0.5 whitespace-nowrap', sort.k === k ? 'text-ink' : 'hover:text-ink')} aria-label={L(`${children} ধরে সাজান`, `Sort by ${children}`)}>
            {children}
            <span className="text-[10px]">{sort.k === k ? (sort.d < 0 ? '▼' : '▲') : '↕'}</span>
        </button>
    );
    const cols = [
        { key: 'n', label: '#', width: '44px', className: 'text-center' },
        { key: 'name', label: BY.find((b) => b.value === by)?.bn || L('নাম', 'Name'), minWidth: '220px' },
        ...(people ? [] : [{ key: 'qty', label: L('কত বিক্রি', 'Sold'), width: '150px' }]), // কর্মী / কাস্টমার: the বিল column says it
        { key: 'net', label: <SortHead k="net">{L('বিক্রি', 'Sales')}</SortHead>, width: '130px', className: 'text-right' },
        ...(showProfit ? [{ key: 'profit', label: <SortHead k="profit">{L('লাভ', 'Profit')}</SortHead>, width: '110px', className: 'text-right' }] : []),
        ...(money ? [{ key: 'bought', label: <SortHead k="bought">{L('কেনা', 'Bought')}</SortHead>, width: '110px', className: 'text-right' }, { key: 'stock', label: <SortHead k="stock">{L('এখন স্টকে', 'In stock now')}</SortHead>, width: '110px', className: 'text-right' }] : []),
        ...(people ? [{ key: 'bills', label: <SortHead k="bills">{L('বিল', 'Bills')}</SortHead>, width: '90px', className: 'text-right' }, { key: 'avg', label: L('গড় বিল', 'Avg bill'), width: '100px', className: 'text-right' }] : []),
        { key: 'go', label: '', width: '36px' },
    ];
    const dash = <span className="text-slate-300">—</span>;
    const money$ = (v) => (Math.abs(v) < 0.5 ? dash : tk(v));
    const change = (r) => ((beforeOf[r.key] || 0) > 0 ? <Delta cur={r.net} prev={beforeOf[r.key]} /> : <span className="text-[11px] text-brand-700">{L('নতুন', 'new')}</span>);
    const nameCell = (r) => (
        <>
            <span className="flex items-center gap-1.5">
                <span className="truncate font-medium">{r.label}</span>
                {r.approx && !allApprox && <Badge tone="amber">{L('আনুমানিক', 'approx.')}</Badge>}
                {by === 'staff' && watchOf(r.label) > 0 && <Badge tone="amber">{L(`নজরে ${digits(watchOf(r.label))}`, `${watchOf(r.label)} to check`)}</Badge>}
            </span>
            {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
        </>
    );
    const go = (r, e) => {
        e?.preventDefault?.();
        if (rowLink(r)) return;
        tapRow(r);
    };
    const RowWrap = ({ r, children, className }) =>
        rowLink(r) ? (
            <Link to={rowLink(r)} className={className}>
                {children}
            </Link>
        ) : (
            <button type="button" onClick={(e) => go(r, e)} disabled={!opens(r)} className={cx('w-full text-left disabled:cursor-default', className)}>
                {children}
            </button>
        );

    return (
        <>
            {/* which numbers are the period's and which are today's (owner 2026-11-24: "koto bikri koi thake … 1 din or 1 month filter wise") */}
            <div className="mb-2 flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 text-xs text-muted">
                    {people
                        ? L(`বিক্রি আর বিল — ${periodText}-এর হিসাব।`, `Sales and bills for ${periodText}.`)
                        : L(`কত বিক্রি (ফেরত বাদে), বিক্রি, লাভ, কেনা — ${periodText}-এর হিসাব। এখন স্টকে = আজকের স্টক, কেনা দামে।`, `Sold, sales, profit, bought: ${periodText}. Stock: today, at cost.`)}
                </p>
            <div className="flex items-center justify-end md:hidden">
                <ChoiceMenu
                    label={L('সাজান', 'Sort')}
                    value={sort.k}
                    onChange={setSortK}
                    options={[
                        { value: 'net', label: L('বিক্রি', 'Sales') },
                        ...(showProfit ? [{ value: 'profit', label: L('লাভ', 'Profit') }] : []),
                        ...(money ? [{ value: 'bought', label: L('কেনা', 'Bought') }, { value: 'stock', label: L('এখন স্টকে', 'Stock now') }] : []),
                        ...(people ? [{ value: 'bills', label: L('বিল', 'Bills') }] : []),
                    ]}
                />
            </div>
            </div>
            <DataTable
                columns={cols}
                data={rows}
                rowKey={(r) => r.key}
                className="ring-0"
                tableClassName="w-full"
                renderBody={({ data }) => [
                    ...data.map((r, i) => (
                        <DataTableRow key={r.key} className={cx(opens(r) && 'cursor-pointer')} onClick={() => opens(r) && (rowLink(r) ? null : tapRow(r))}>
                            <DataTableCell className="text-center text-xs text-muted tabular-nums">{digits(startIndex + i + 1)}</DataTableCell>
                            <DataTableCell className="max-w-0">
                                {rowLink(r) ? <Link to={rowLink(r)} className="block hover:underline">{nameCell(r)}</Link> : nameCell(r)}
                            </DataTableCell>
                            {!people && <DataTableCell className="text-xs text-muted">{qtyText(r)}</DataTableCell>}
                            <DataTableCell className="text-right">
                                <div className="font-semibold tabular-nums">{tk(r.net)}</div>
                                <div className="flex items-center justify-end gap-1">
                                    <span className="h-1 w-12 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                                        <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.max(4, (r.net / max) * 100)}%` }} />
                                    </span>
                                    {change(r)}
                                </div>
                            </DataTableCell>
                            {showProfit && <DataTableCell className={cx('text-right tabular-nums', profit(r) < -0.5 ? 'font-medium text-rose-700' : 'text-emerald-700')}>{profit(r) < -0.5 ? L(`লোকসান ${tk(-profit(r))}`, `Loss ${tk(-profit(r))}`) : money$(profit(r))}</DataTableCell>}
                            {money && <DataTableCell className="text-right tabular-nums text-sky-800">{money$(r.bought || 0)}</DataTableCell>}
                            {money && <DataTableCell className="text-right tabular-nums">{money$(r.stockVal || 0)}</DataTableCell>}
                            {people && <DataTableCell className="text-right tabular-nums">{digits(Math.round(r.bills || 0))}</DataTableCell>}
                            {people && <DataTableCell className="text-right tabular-nums">{r.bills ? tk(r.net / r.bills) : dash}</DataTableCell>}
                            <DataTableCell className="text-right">{opens(r) && <ChevronRight className="inline h-4 w-4 text-slate-400" />}</DataTableCell>
                        </DataTableRow>
                    )),
                    // the total row — the same numbers as the cards above (only rows of this view)
                    <tr key="__total" className="bg-slate-50 font-semibold">
                        <td />
                        <td className="px-3 py-2.5 text-sm">{L('মোট — এই লিস্টের', 'Total — this list')}</td>
                        {!people && <td />}
                        <td className="px-3 py-2.5 text-right text-sm tabular-nums">{tk(total.net)}</td>
                        {showProfit && <td className="px-3 py-2.5 text-right text-sm tabular-nums text-emerald-700">{tk(total.net - total.cogs)}</td>}
                        {money && <td className="px-3 py-2.5 text-right text-sm tabular-nums text-sky-800">{tk(total.bought || 0)}</td>}
                        {money && <td className="px-3 py-2.5 text-right text-sm tabular-nums">{tk(total.stockVal || 0)}</td>}
                        {people && <td className="px-3 py-2.5 text-right text-sm tabular-nums">{digits(Math.round(total.bills || 0))}</td>}
                        {people && <td />}
                        <td />
                    </tr>,
                ]}
                mobileCard={(r) => (
                    <RowWrap r={r} className="block rounded-2xl border border-line bg-white p-3">
                        <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">{nameCell(r)}</div>
                            <div className="shrink-0">{change(r)}</div>
                            {opens(r) && <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                        </div>
                        <div className="mt-0.5 text-xs text-muted">{qtyText(r)}</div>
                        {/* the numbers, each with its name — a 2×2 grid */}
                        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                            <Cell k={L('বিক্রি', 'Sales')} v={tk(r.net)} strong />
                            {showProfit ? <Cell k={profit(r) < -0.5 ? L('লোকসান', 'Loss') : L('লাভ', 'Profit')} v={profit(r) < -0.5 ? tk(-profit(r)) : money$(profit(r))} tone={profit(r) < -0.5 ? 'text-rose-700' : 'text-emerald-700'} /> : <span />}
                            {money && <Cell k={L('কেনা', 'Bought')} v={money$(r.bought || 0)} tone="text-sky-800" />}
                            {money && <Cell k={L('এখন স্টকে', 'Stock now')} v={money$(r.stockVal || 0)} />}
                            {people && <Cell k={L('বিল', 'Bills')} v={digits(Math.round(r.bills || 0))} />}
                            {people && <Cell k={L('গড় বিল', 'Avg bill')} v={r.bills ? tk(r.net / r.bills) : dash} />}
                        </div>
                    </RowWrap>
                )}
                footer={footer}
            />
        </>
    );
}

function Cell({ k, v, tone, strong }) {
    return (
        <div className="flex items-baseline justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1">
            <span className="text-xs text-muted">{k}</span>
            <span className={cx('tabular-nums', strong && 'font-semibold', tone)}>{v}</span>
        </div>
    );
}
