// Stock Control Center: Live · Low · Out · Expiring · Expired — one screen.

import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Boxes, ClipboardList, Undo2, ArrowRightLeft, SlidersHorizontal, ClipboardCheck, History, PackagePlus, Snowflake, ShoppingCart, Flame, ShieldOff, Network, LayoutGrid } from 'lucide-react';
import TotalsBar from '../../ui/TotalsBar';
import { useStore, stockStatus } from '../../mock/store';
import { limitOf } from '../../mock/slices/restock';
import { accessOf } from '../../mock/slices/session';
import { Badge, Button, Card, PageHeader, PageActions, ChipTabs, EmptyState, Input, Segmented, StatusBadge, CheckRow, StickyBar } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { taka, fmtQty, fmtNum, fmtDate, daysUntil, cx, unitBase } from '../../lib/format';
import { medFields, searchItems } from '../../lib/search';
import { QuarantineSheet, SellFirstSheet, LiquidateSheet, LiquidationList, QuarantineList } from './P2_StockActions';
import { UnknownRequests } from './P2_shared';
import { sessionOutlet, outletStockOf, isMulti, isWarehouse, stockOutlet } from '../../lib/outlets';
import WarehousePlan from './WarehousePlan';
import { inProgress, progressTextShop } from '../../mock/slices/orderDeal';
import { buyNeed } from './auto/reorder';
import { expirySoonDays } from '../../lib/expiry';
import SpeedTab, { SpeedNudge } from './auto/SpeedTab';

const BUCKETS = [
    { value: 'b30', label: '৩০ দিনের মধ্যে', en: 'Within 30 days', test: (d) => d >= 0 && d <= 30 },
    { value: 'b60', label: '৩১–৬০ দিন', en: '31–60 days', test: (d) => d >= 31 && d <= 60 },
    { value: 'b90', label: '৬১–৯০ দিন', en: '61–90 days', test: (d) => d >= 61 && d <= 90 },
    { value: 'exp', label: 'মেয়াদ শেষ', en: 'Expired', test: (d) => d < 0 },
];

const QUICK = [
    { to: '/pharmacy/adjustments', label: 'স্টক ঠিক করুন', en: 'Adjust stock', icon: SlidersHorizontal },
    { to: '/pharmacy/stock-count', label: 'স্টক গণনা', en: 'Stock count', icon: ClipboardCheck },
    { to: '/pharmacy/transfers', label: 'ট্রান্সফার', en: 'Transfer', icon: ArrowRightLeft, multi: true },
    { to: '/pharmacy/movements', label: 'স্টকের হিসাব', en: 'Stock history', icon: History },
    { to: '/pharmacy/catalog?tab=racks', label: 'তাক', en: 'Racks', icon: LayoutGrid },
];

const STOCK_MAP = { ok: { bn: 'ঠিক আছে', en: 'OK', tone: 'green' }, low: { bn: 'কম', en: 'Low', tone: 'amber' }, out: { bn: 'শেষ', en: 'Out', tone: 'red' } };
const StockBadge = ({ s }) => <StatusBadge status={s} map={STOCK_MAP} />;

/** One outlet: its own batches. Owner's "সব আউটলেট": every outlet side by side (AllOutletStock). */
export default function Stock() {
    const st = useStore();
    return sessionOutlet(st) === 'all' ? <AllOutletStock /> : <OutletStock />;
}

/**
 * Small "fuel gauge" under the quantity: full at 3× the reorder level, a tick at the reorder level.
 * Green = enough, amber = at/below reorder, red = none — readable without reading the numbers.
 */
function StockGauge({ qty, reorder }) {
    const full = Math.max(1, reorder * 3);
    const pct = Math.min(100, (qty / full) * 100);
    const tone = qty <= 0 ? 'bg-rose-500' : qty <= reorder ? 'bg-amber-500' : 'bg-brand-500';
    return (
        <div className="relative mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <div className={cx('h-full rounded-full transition-all duration-700', tone)} style={{ width: `${qty > 0 ? Math.max(6, pct) : 0}%` }} />
            <span className="absolute inset-y-0 w-px bg-slate-400/70" style={{ left: `${(reorder / full) * 100}%` }} />
        </div>
    );
}

/**
 * Owner view: one row per medicine, one column per outlet, plus the total. A shop that is low while another has plenty
 * gets a one-tap "ট্রান্সফার" hint — the cheapest stock is the stock you already own.
 */
function AllOutletStock() {
    const st = useStore();
    const { medicines, stk_outlets = [], sessionSetOutlet, L } = st;
    const [q, setQ] = useState('');
    const [only, setOnly] = useState('all');
    const rows = useMemo(
        () =>
            medicines.map((m) => {
                const per = stk_outlets.map((o) => ({ o, qty: outletStockOf(st, o.id, m.id) }));
                const short = per.filter((p) => p.o.type !== 'warehouse' && p.qty <= m.reorder);
                const spare = per.filter((p) => p.qty > m.reorder * 2);
                return { m, per, total: per.reduce((a, p) => a + p.qty, 0), short, spare };
            }),
        [medicines, stk_outlets, st.__all], // eslint-disable-line react-hooks/exhaustive-deps
    );
    const s = q.trim().toLowerCase();
    const list = rows.filter((r) => (!s || `${r.m.brand} ${r.m.generic}`.toLowerCase().includes(s)) && (only === 'all' || r.short.length));
    const moveable = rows.filter((r) => r.short.length && r.spare.length).length;
    return (
        <div>
            <PageHeader title="স্টক — সব আউটলেট" en="Stock — all outlets" subtitle={L('কোন দোকানে কতটা আছে পাশাপাশি দেখুন। কেনা, গণনা বা স্টক ঠিক করতে উপরে একটা আউটলেট বেছে নিন।', 'Every shop side by side. To buy, count or adjust, pick one outlet above.')} />
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <Input className="h-11 max-w-xs" placeholder={L('ওষুধ খুঁজুন…', 'Find medicine…')} value={q} onChange={(e) => setQ(e.target.value)} />
                <Segmented value={only} onChange={setOnly} options={[{ value: 'all', label: L('সব', 'All') }, { value: 'short', label: L('কোথাও কম', 'Low somewhere') }]} />
                {moveable > 0 && <Badge tone="violet">{L(`${fmtNum(moveable)}টা ওষুধ কেনার আগে অন্য আউটলেট থেকে আনা যায়`, `${moveable} can come from another outlet before buying`)}</Badge>}
            </div>
            <Card className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                    <thead className="text-left text-xs text-muted">
                        <tr className="border-b border-line">
                            <th className="p-3">{L('ওষুধ', 'Medicine')}</th>
                            {stk_outlets.map((o) => (
                                <th key={o.id} className="p-3 text-right">
                                    <button onClick={() => sessionSetOutlet(o.id)} className="hover:text-brand-700 hover:underline">{o.name}</button>
                                </th>
                            ))}
                            <th className="p-3 text-right">{L('মোট', 'Total')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                        {list.map((r) => (
                            <tr key={r.m.id}>
                                <td className="p-3">
                                    <div className="font-medium">{r.m.brand}</div>
                                    {r.short.length > 0 && r.spare.length > 0 && (
                                        <Link to="/pharmacy/transfers" className="text-xs text-violet-700 hover:underline">
                                            {L(`${r.short.map((p) => p.o.name).join(', ')}-এ কম — ${r.spare[0].o.name} থেকে ট্রান্সফার`, `Low at ${r.short.map((p) => p.o.name).join(', ')} — transfer from ${r.spare[0].o.name}`)}
                                        </Link>
                                    )}
                                </td>
                                {r.per.map((p) => (
                                    <td key={p.o.id} className={cx('p-3 text-right tabular-nums', p.o.type !== 'warehouse' && p.qty <= r.m.reorder && (p.qty ? 'text-amber-700' : 'text-red-600'))}>
                                        {p.qty ? fmtQty(p.qty, r.m.pack) : '—'}
                                    </td>
                                ))}
                                <td className="p-3 text-right font-semibold tabular-nums">{r.total ? fmtQty(r.total, r.m.pack) : '—'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!list.length && <EmptyState compact title={L('কিছু পাওয়া যায়নি', 'Nothing found')} />}
            </Card>
            <p className="mt-2 text-xs text-muted">{L('লাল = নেই, হলুদ = অর্ডার লেভেলের নিচে (শুধু দোকানে, গুদামে নয়)। আউটলেটের নামে চাপ দিলে সেই আউটলেটে যাবেন।', 'Red = none, amber = below reorder level (shops only). Tap an outlet name to switch to it.')}</p>
        </div>
    );
}

function OutletStock() {
    const st0 = useStore();
    const multi = isMulti(st0); // transfer shortcuts only with 2+ outlets
    const whId = stockOutlet(st0);
    const isWh = isWarehouse(st0, whId); // a warehouse buys for its shops (WarehousePlan), not from its own sales
    const { medicines, batches, stockOf, addRequest, notify, movements, requests, suppliers, createPO, bl_add, stk_lastSold = {}, stk_sellFirst = [], stk_stopSellFirst, stk_liquidations = [], sales_quarantine = [], L } = useStore();
    const st = st0;
    const nav = useNavigate();
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') || 'all';
    // list filters (core DataTableFilters): search + company + category + rack — the চিপ ওপরে = which list
    const FILTERS0 = { search: '', company: '', category: '', rack: '' };
    const [filters, setFilters] = useState(FILTERS0);
    const q = filters.search;
    const [bucket, setBucket] = useState(tab === 'expired' ? 'exp' : 'b30');
    const [qrBatch, setQrBatch] = useState(null);
    const [sfBatch, setSfBatch] = useState(null);
    const [liq, setLiq] = useState(null);
    const activeSF = stk_sellFirst.filter((x) => x.active && batches.some((b) => b.id === x.batchId && b.qty > 0));
    const listedFor = (id) => stk_liquidations.find((l) => l.medicineId === id && l.status === 'listed');

    const rows = useMemo(
        () =>
            medicines.map((m) => {
                const qty = stockOf(m.id);
                const mine = batches.filter((b) => b.medicineId === m.id && b.qty > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
                return {
                    m,
                    qty,
                    status: stockStatus(m, qty, limitOf(st0, m)), // the one limit (অটো অর্ডার / app)
                    batches: mine,
                    value: mine.filter((b) => daysUntil(b.expiry) >= 0).reduce((a, b) => a + b.qty * b.cost, 0),
                };
            }),
        [medicines, batches, stockOf],
    );

    // one line under the header (owner 2026-11-26): how many medicines are on the shelf and what they cost — money only for view_cost
    const seeCost = accessOf(st0).can('view_cost');
    const inStockCount = rows.filter((r) => r.qty > 0).length;
    const stockValue = Math.round(rows.reduce((a, r) => a + r.value, 0));

    const expiringBatches = batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) >= 0 && daysUntil(b.expiry) <= expirySoonDays(st)); // lib/expiry.js

    // Expiry risk = what will NOT sell before the expiry date at today's pace (last 30 days of sales), after the
    // batches that expire earlier (FEFO) take their share. Plain arithmetic — tells the owner to return it NOW.
    const perDayOf = (id) => {
        const since = Date.now() - 30 * 864e5;
        const sold = (movements || []).filter((x) => x.medicineId === id && x.type === 'Sale' && new Date(x.at).getTime() >= since).reduce((a, x) => a - x.qty, 0);
        return Math.max(0, sold / 30);
    };
    const expiryRisk = (b) => {
        const perDay = perDayOf(b.medicineId);
        const ahead = batches.filter((x) => x.medicineId === b.medicineId && x.qty > 0 && !x.hold && daysUntil(x.expiry) >= 0 && x.expiry < b.expiry).reduce((a, x) => a + x.qty, 0);
        const canSell = Math.max(0, perDay * daysUntil(b.expiry) - ahead);
        const sell = Math.min(b.qty, Math.floor(canSell));
        return { perDay, sell, left: b.qty - sell };
    };
    const expiredBatches = batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) < 0);

    // Dead stock: days since last sale (seed history, reset by any Sale movement this session).
    const [deadDays, setDeadDays] = useState('60');
    const lastSaleDays = (id) => {
        const mv = movements.find((x) => x.medicineId === id && x.type === 'Sale');
        return mv ? -daysUntil(mv.at.slice(0, 10)) : (stk_lastSold[id] ?? 999);
    };
    const dead = rows.filter((r) => r.qty > 0 && lastSaleDays(r.m.id) >= Number(deadDays));
    const deadValue = Math.round(dead.reduce((a, r) => a + r.value, 0)); // same "আটকে থাকা টাকা" as the dead tab
    const lowCount = rows.filter((r) => r.status === 'low').length; // same number as the কম স্টক tab

    // অর্ডার দরকার: the ONE "what to buy" (auto/reorder.js buyNeed) — same medicines and quantities as the buy list.
    // The button adds them to the buy list (one door to ordering: supplier, price and bargaining happen there).
    const need = buyNeed(st);
    const reorder = need
        .map((n) => {
            const r = rows.find((x) => x.m.id === n.medicineId);
            return r ? { ...r, waiting: n.waiting, unit: n.unit, suggest: n.qty, why: n.why, supplier: n.supplier } : null;
        })
        .filter(Boolean);
    const [picked, setPicked] = useState(null);
    const sel = picked ?? reorder.map((r) => r.m.id);
    const toBuyList = () => {
        st.bl_add(reorder.filter((r) => sel.includes(r.m.id)).map((r) => ({ medicineId: r.m.id, qty: r.suggest, unit: r.unit })), 'stock');
        nav('/pharmacy/buy-list');
    };

    const tabs = [
        { value: 'all', label: L('সব স্টক', 'All'), count: fmtNum(rows.length) },
        { value: 'low', label: L('কম স্টক', 'Low'), count: fmtNum(rows.filter((r) => r.status === 'low').length) },
        { value: 'out', label: L('স্টক শেষ', 'Out'), count: fmtNum(rows.filter((r) => r.status === 'out').length) },
        { value: 'expiring', label: L('মেয়াদ শেষের পথে', 'Expiring'), count: fmtNum(expiringBatches.length + expiredBatches.length) },
        isWh ? { value: 'reorder', label: L('দোকানের চাহিদা', 'Shops’ needs') } : { value: 'reorder', label: L('আবার কিনতে হবে', 'Reorder'), count: fmtNum(reorder.length) },
        { value: 'speed', label: L('বিক্রির গতি', 'Sales speed') },
        { value: 'expired', label: L('মেয়াদ শেষ', 'Expired'), count: fmtNum(expiredBatches.length) },
        { value: 'quarantine', label: L('বিক্রি বন্ধ', 'Quarantine'), count: fmtNum(sales_quarantine.filter((x) => x.status === 'held').length) },
        { value: 'dead', label: L('বিক্রি হচ্ছে না', 'Dead stock'), count: fmtNum(dead.length) },
    ];

    const search = (list) => {
        return q.trim() ? searchItems(list, q, (r) => medFields(r.m)) : list;
    };
    // Real shops have hundreds of medicines → show 30, then "আরও দেখুন" (fast on a phone).
    // what needs a hand first (শেষ → কম → ঠিক আছে) — the owner does not have to switch tabs to find it
    const RANK = { out: 0, low: 1 };
    const listRows = search(rows.filter((r) => tab === 'all' || r.status === tab))
        .filter((r) => (!filters.company || r.m.company === filters.company) && (!filters.category || r.m.category === filters.category) && (!filters.rack || String(r.m.rack || '').startsWith(filters.rack)))
        .sort((a, b) => (RANK[a.status] ?? 2) - (RANK[b.status] ?? 2));
    const tbl = useLocalTable(listRows, { perPage: 25, resetOn: [tab, filters] });
    const optsOf = (key) => [...new Set(rows.map((r) => (key === 'rack' ? String(r.m.rack || '').split('-')[0] : r.m[key])).filter(Boolean))].sort().map((v) => ({ value: v, label: key === 'rack' ? L(`তাক ${v}`, `Rack ${v}`) : v }));

    // low / out → straight into the buy list (same list the buying page uses), enough for twice the reorder level;
    // already listed / offered / ordered → the row says so instead (one restock per medicine — backend §13)
    const prog = inProgress(st);
    // same quantity the buy list suggests (one rule for "how much to buy" — buyNeed, auto/reorder.js)
    const request = (m) => {
        const sug = buyNeed(st).find((x) => x.medicineId === m.id);
        bl_add([{ medicineId: m.id, qty: sug?.qty || 1, unit: sug?.unit || m.pack[0].unit, source: 'low' }], 'low');
    };

    const isBatchTab = tab === 'expiring' || tab === 'expired';
    const allExp = [...expiringBatches, ...expiredBatches];
    const curBucket = tab === 'expired' ? BUCKETS[3] : BUCKETS.find((b) => b.value === bucket) || BUCKETS[0];
    const batchList = allExp.filter((b) => curBucket.test(daysUntil(b.expiry))).sort((a, b) => a.expiry.localeCompare(b.expiry));
    const bucketValue = (bk) => Math.round(allExp.filter((b) => bk.test(daysUntil(b.expiry))).reduce((a, b) => a + b.qty * b.cost, 0));

    return (
        <div>
            <PageHeader
                title="স্টক"
                en="Stock"
                subtitle={L('কোন ওষুধ কতটা আছে, কোনটা কম বা মেয়াদ শেষের পথে — এক জায়গায়', 'How much of each medicine you have, what is low or near expiry — in one place')}
                actions={<PageActions inline={2} primary={{ to: '/pharmacy/purchase', label: L('কেনা', 'Buy'), icon: PackagePlus }} items={QUICK.map((x) => ({ ...x, label: L(x.label, x.en), show: !x.multi || multi }))} />}
            />
            <TotalsBar
                data-tour="stock-totals"
                className={seeCost ? 'sm:max-w-3xl' : 'sm:max-w-xs'}
                items={[
                    { key: 'in', label: L('ওষুধ স্টকে আছে', 'Medicines in stock'), value: fmtNum(inStockCount), tone: 'green', sub: lowCount ? L(`এর মধ্যে কম স্টক ${fmtNum(lowCount)}`, `${lowCount} running low`) : L('কম স্টক নেই', 'None running low'), subTo: lowCount ? '/pharmacy/stock?tab=low' : undefined },
                    seeCost && { key: 'value', label: L('মোট স্টকের দাম', 'Stock value'), value: taka(stockValue), tone: 'brand', sub: L('কেনা দামে, মেয়াদ পেরোনো বাদে', 'At cost, expired left out') },
                    seeCost && { key: 'dead', label: L('বিক্রি হচ্ছে না', 'Not selling'), value: taka(deadValue), tone: deadValue ? 'amber' : 'default', sub: dead.length ? L(`${fmtNum(dead.length)}টা ওষুধ ${fmtNum(deadDays)}+ দিন`, `${dead.length} medicines, ${deadDays}+ days`) : L('সব ওষুধ বিক্রি হচ্ছে', 'Everything is selling'), subTo: dead.length ? '/pharmacy/stock?tab=dead' : undefined },
                ]}
            />
            <ChipTabs items={tabs} value={tab} max={4} moreLabel={L('আরও', 'More')} aria-label={L('স্টক ফিল্টার', 'Stock filter')} onChange={(v) => setParams(v === 'all' ? {} : { tab: v })} />
            {tab !== 'speed' && <SpeedNudge onOpen={() => setParams({ tab: 'speed' })} />}
            {activeSF.length > 0 && (
                <Card className="mb-3 border-amber-200 bg-amber-50/60 p-3">
                    <div className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-amber-900">
                        <Flame className="h-4 w-4" /> {L('POS-এ “আগে বিক্রি করুন” চলছে', 'Sell-first running at POS')}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {activeSF.map((x) => {
                            const m = medicines.find((mm) => mm.id === x.medicineId);
                            return (
                                <span key={x.id} className="inline-flex items-center gap-1.5 rounded-full bg-white pl-3 text-xs ring-1 ring-amber-200">
                                    {m?.brand} · {x.batch} · {fmtNum(x.discPct)}% {L('ছাড়', 'off')}
                                    <button className="min-h-11 rounded-full px-3 font-medium text-rose-700 hover:bg-rose-50" onClick={() => stk_stopSellFirst(x.id)}>
                                        {L('বন্ধ', 'Stop')}
                                    </button>
                                </span>
                            );
                        })}
                    </div>
                </Card>
            )}
            {!isBatchTab && !['dead', 'reorder', 'quarantine', 'speed'].includes(tab) && (
                <DataTableFilters
                    variant="dropdown"
                    title={L('স্টক', 'Stock')}
                    className="mb-3"
                    manual={false}
                    debounceMs={200}
                    filters={filters}
                    setFilters={setFilters}
                    onReset={() => setFilters(FILTERS0)}
                    fields={[
                        { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / জেনেরিক খুঁজুন', 'Find medicine / generic') },
                        { name: 'company', type: 'select', showInToolbar: true, label: L('কোম্পানি', 'Company'), placeholder: L('সব কোম্পানি', 'All companies'), options: optsOf('company') },
                        { name: 'category', type: 'select', label: L('ধরন', 'Type'), placeholder: L('সব ধরন', 'All types'), options: optsOf('category') },
                        { name: 'rack', type: 'select', label: L('তাক', 'Rack'), placeholder: L('সব তাক', 'All racks'), options: optsOf('rack') },
                    ]}
                />
            )}

            {tab === 'quarantine' ? (
                <QuarantineList />
            ) : tab === 'dead' ? (
                <>
                    <LiquidationList />
                    <div className="mb-3 flex flex-wrap items-center gap-3">
                        <Segmented className="w-56" value={deadDays} onChange={setDeadDays} options={[{ value: '60', label: L('৬০+ দিন', '60+ days') }, { value: '90', label: L('৯০+ দিন', '90+ days') }]} />
                        <span className="text-sm text-muted">
                            {L('আটকে থাকা টাকা', 'Money stuck')} <b className="text-amber-700">{taka(Math.round(dead.reduce((a, r) => a + r.value, 0)))}</b>
                        </span>
                    </div>
                    {dead.length ? (
                        <div className="grid gap-2 md:grid-cols-2">
                            {dead.map((r) => (
                                <Card key={r.m.id} className="p-3.5">
                                    <div className="flex items-start gap-2">
                                        <Snowflake className="mt-0.5 h-5 w-5 text-sky-500" />
                                        <div className="min-w-0 flex-1">
                                            <div className="font-semibold">{r.m.brand}</div>
                                            <div className="text-xs text-muted">
                                                {fmtQty(r.qty, r.m.pack)} · {L('দাম', 'Value')} {taka(Math.round(r.value))}
                                            </div>
                                        </div>
                                        <Badge tone="amber">{lastSaleDays(r.m.id) >= 999 ? L('কখনো বিক্রি হয়নি', 'Never sold') : L(`${fmtNum(lastSaleDays(r.m.id))} দিন বিক্রি নেই`, `No sale for ${fmtNum(lastSaleDays(r.m.id))} days`)}</Badge>
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {listedFor(r.m.id) ? (
                                            <Badge tone="blue" className="h-11 px-3">
                                                <Network className="h-3.5 w-3.5" /> {L('নেটওয়ার্কে বিক্রির জন্য দেওয়া আছে', 'Listed for sale on the network')}
                                            </Badge>
                                        ) : (
                                            <Button onClick={() => setLiq(r)}>
                                                <Network className="h-4 w-4" /> {L('অন্য ফার্মেসিতে বিক্রি করুন', 'Sell to another pharmacy')}
                                            </Button>
                                        )}
                                        <Button variant="outline" onClick={() => nav('/pharmacy/purchase-returns')}>
                                            <Undo2 className="h-4 w-4" /> {L('সাপ্লায়ারকে ফেরত', 'Return to supplier')}
                                        </Button>
                                        {multi && (
                                            <Button variant="outline" onClick={() => nav('/pharmacy/transfers')}>
                                                <ArrowRightLeft className="h-4 w-4" /> {L('অন্য আউটলেটে', 'To another outlet')}
                                            </Button>
                                        )}
                                        <Button variant="ghost" onClick={() => notify(L(`${r.m.brand}: বিক্রির স্ক্রিনে "অফার" ট্যাগ দেওয়া হলো, আর নতুন করে কেনা বন্ধ (ডেমো)`, `${r.m.brand}: tagged "Offer" on the sale screen, and no more buying (demo)`))}>
                                            {L('আর কিনবেন না', 'Stop buying')}
                                        </Button>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    ) : (
                        <EmptyState icon={Snowflake} title={L('আটকে থাকা ওষুধ নেই', 'No stuck medicines')} text={L('সব ওষুধ নিয়মিত বিক্রি হচ্ছে।', 'All medicines are selling regularly.')} />
                    )}
                </>
            ) : tab === 'speed' ? (
                <SpeedTab />
            ) : tab === 'reorder' && isWh ? (
                <WarehousePlan warehouseId={whId} />
            ) : tab === 'reorder' ? (
                reorder.length ? (
                    <>
                        <UnknownRequests compact />
                        <div className="space-y-2">
                            {reorder.map((r) => {
                                const on = sel.includes(r.m.id);
                                return (
                                    <CheckRow
                                        key={r.m.id}
                                        checked={on}
                                        onChange={() => setPicked(on ? sel.filter((x) => x !== r.m.id) : [...sel, r.m.id])}
                                        className={on ? 'border border-brand-500 bg-white p-3' : 'border border-line bg-white p-3'}
                                        label={
                                            <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                                                {r.m.brand} <StockBadge s={r.status} />
                                                {r.waiting > 0 && <Badge tone="violet">{fmtQty(r.waiting, r.m.pack)} {L('অপেক্ষায়', 'waiting')}</Badge>}
                                            </span>
                                        }
                                        hint={`${L('স্টক', 'Stock')} ${fmtQty(r.qty, r.m.pack)} · ${r.why}${r.supplier ? ` · ${r.supplier.name}` : ''}`}
                                        right={
                                            <span className="text-right text-sm">
                                                <span className="block text-[11px] text-muted">{L('কিনুন', 'Buy')}</span>
                                                <b>{fmtQty(r.suggest, r.unit)}</b>
                                            </span>
                                        }
                                    />
                                );
                            })}
                        </div>
                        <p className="mt-2 text-center text-xs text-muted">{L('সাপ্লায়ার অনুযায়ী আলাদা অর্ডার তৈরি হবে', 'A separate order is made for each supplier')}</p>
                        <StickyBar desktop="sticky">
                            <Button size="lg" className="w-full" disabled={!sel.length} onClick={toBuyList}>
                                <ShoppingCart className="h-4 w-4" /> {L(`${fmtNum(sel.length)}টি ওষুধ অর্ডারের লিস্টে দিন`, `Add ${fmtNum(sel.length)} medicines to the order list`)}
                            </Button>
                        </StickyBar>
                    </>
                ) : (
                    <EmptyState icon={Boxes} title={L('এখন কিছু কিনতে হবে না', 'Nothing to buy now')} text={L('কোনো ওষুধ কমে গেলে বা কাস্টমার চাইলে এখানে দেখাবে।', 'Shows here when a medicine runs low or a customer asks for one.')} />
                )
            ) : isBatchTab ? (
                <>
                {tab === 'expiring' && (
                    <div data-tour="stock-expiry-buckets" className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {BUCKETS.map((bk) => {
                            const n = allExp.filter((b) => bk.test(daysUntil(b.expiry))).length;
                            return (
                                <button
                                    key={bk.value}
                                    onClick={() => setBucket(bk.value)}
                                    aria-pressed={bucket === bk.value}
                                    className={[
                                        'min-h-14 rounded-2xl border bg-white p-2.5 text-left',
                                        bucket === bk.value ? 'border-brand-500 ring-2 ring-brand-100' : 'border-line',
                                        bk.value === 'exp' || bk.value === 'b30' ? 'text-rose-800' : 'text-amber-800',
                                    ].join(' ')}
                                >
                                    <div className="text-xs font-medium">{L(bk.label, bk.en)}</div>
                                    <div className="text-sm font-semibold tabular-nums">
                                        {L(`${fmtNum(n)} ব্যাচ`, `${fmtNum(n)} batches`)} · {taka(bucketValue(bk))}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
                {/* Already expired batches leave the shelf on expiry day (বিক্রি বন্ধ) — their list lives with the returns. */}
                {tab === 'expiring' && (
                    <Link to="/pharmacy/expiry-claims?list=1" className="mb-3 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-dashed border-line px-3 text-sm hover:bg-slate-50">
                        <span>{L('যেগুলোর মেয়াদ শেষ হয়ে গেছে (বিক্রি বন্ধ, ফেরত বা ধ্বংস) — তার লিস্ট ও লোকসান', 'Already expired (off sale, returned, destroyed) — list and loss')}</span>
                        <span className="shrink-0 font-medium text-brand-700">{L('দেখুন →', 'Open →')}</span>
                    </Link>
                )}
                {batchList.length ? (
                    <div className="grid gap-2 md:grid-cols-2">
                        {batchList.map((b) => {
                            const m = medicines.find((x) => x.id === b.medicineId);
                            const d = daysUntil(b.expiry);
                            const risk = d >= 0 ? expiryRisk(b) : null;
                            return (
                                <Card key={b.id} className="p-3.5">
                                    <div className="flex items-start gap-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="font-semibold">{m.brand}</div>
                                            <div className="text-xs text-muted">
                                                {m.rack ? `${L('তাক', 'Rack')} ${m.rack} · ` : ""}{L('ব্যাচ', 'Batch')} {b.batch} · {fmtQty(b.qty, m.pack)} · {L('দাম', 'Value')} {taka(b.qty * b.cost)}
                                            </div>
                                        </div>
                                        <Badge tone={d < 0 ? 'red' : d <= 30 ? 'red' : 'amber'}>{d < 0 ? L(`${fmtNum(-d)} দিন আগে শেষ`, `Expired ${fmtNum(-d)} days ago`) : L(`${fmtNum(d)} দিন বাকি`, `${fmtNum(d)} days left`)}</Badge>
                                    </div>
                                    {risk && (
                                        <div className={cx('mt-2 rounded-lg px-2.5 py-1.5 text-xs', risk.left > 0 ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800')}>
                                            {risk.left > 0 ? (
                                                <>
                                                    {L('এখনকার বিক্রিতে মেয়াদের আগে বিক্রি হবে', 'At the current pace, before expiry you will sell')} ~{fmtQty(risk.sell, m.pack)} — <b>~{fmtQty(risk.left, m.pack)} {L('পড়ে থাকবে', 'will be left')} ({taka(Math.round(risk.left * b.cost))})</b>{L('। এখনই কোম্পানিকে ফেরত দিন বা আগে বিক্রি করুন।', '. Return it to the company now or sell it first.')}
                                                </>
                                            ) : (
                                                <>{L('এখনকার বিক্রিতে মেয়াদের আগেই শেষ হয়ে যাবে', 'At the current pace it will sell out before expiry')} ({L('দিনে', 'per day')} ~{fmtNum(Math.round(risk.perDay * 10) / 10)} {m.pack[m.pack.length - 1].unit}){L('।', '.')}</>
                                            )}
                                        </div>
                                    )}
                                    <div className="mt-2 text-xs text-muted">
                                        {L('মেয়াদ', 'Expiry')} {fmtDate(b.expiry)}
                                        {stk_sellFirst.some((x) => x.batchId === b.id && x.active) && (
                                            <Badge tone="amber" className="ml-2">
                                                <Flame className="h-3 w-3" /> {L('POS-এ আগে বিক্রি', 'Sell first at POS')}
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {d >= 0 && (
                                            <Button variant="amber" onClick={() => setSfBatch(b)}>
                                                <Flame className="h-4 w-4" /> {L('আগে বিক্রি করুন', 'Sell first')}
                                            </Button>
                                        )}
                                        <Button variant="outline" onClick={() => nav('/pharmacy/expiry-claims?tab=challan')}>
                                            <Undo2 className="h-4 w-4" /> {L('ফেরত / ক্লেইম', 'Return / claim')}
                                        </Button>
                                        {d >= 0 && multi && (
                                            <Button variant="outline" onClick={() => nav('/pharmacy/transfers')}>
                                                <ArrowRightLeft className="h-4 w-4" /> {L('ট্রান্সফার', 'Transfer')}
                                            </Button>
                                        )}
                                        <Button variant="ghost" onClick={() => setQrBatch(b)}>
                                            <ShieldOff className="h-4 w-4" /> {L('বিক্রি বন্ধ রাখুন', 'Hold from sale')}
                                        </Button>
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState icon={Boxes} title={L('এই সময়ের মধ্যে কিছু নেই', 'Nothing in this period')} text={L('অন্য সময়সীমা বেছে দেখুন।', 'Try another period.')} compact />
                )}
                </>
            ) : (
                <>
                    <DataTable
                        columns={[
                            { label: L('ওষুধ', 'Medicine'), width: '240px' },
                            { label: L('স্টক', 'Stock'), width: '220px' },
                            { label: L('নিকটতম মেয়াদ', 'Nearest expiry'), width: '120px' },
                            { label: L('স্টকের দাম', 'Stock value'), width: '110px', className: 'text-right' },
                            { label: L('অবস্থা', 'Status'), width: '110px' },
                            { label: '', width: '200px' },
                        ]}
                        data={tbl.data}
                        rowKey={(r) => r.m.id}
                        notFoundMessage={L('কিছু পাওয়া যায়নি — অন্য নাম লিখুন বা "সব বাদ" চাপুন।', 'Nothing found — type another name or press "Clear all".')}
                        renderRow={(r) => {
                            const near = r.batches.find((b) => daysUntil(b.expiry) >= 0);
                            return (
                                <DataTableRow key={r.m.id}>
                                    <DataTableCell>
                                        <div className="font-medium">{r.m.brand}</div>
                                        <div className="truncate text-xs text-muted">
                                            {r.m.company} · {r.m.generic} · {L('তাক', 'Rack')} {r.m.rack}
                                        </div>
                                    </DataTableCell>
                                    <DataTableCell>
                                        {r.qty ? fmtQty(r.qty, r.m.pack) : '—'}
                                        <StockGauge qty={r.qty} reorder={r.m.reorder} />
                                        <div className="text-xs text-muted">{L(`${fmtQty(r.m.reorder, r.m.pack)}-এর নিচে নামলে অর্ডার দিন`, `Order when below ${fmtQty(r.m.reorder, r.m.pack)}`)}</div>
                                    </DataTableCell>
                                    <DataTableCell className={cx(near && daysUntil(near.expiry) <= 90 && 'text-amber-700')}>{near ? fmtDate(near.expiry) : '—'}</DataTableCell>
                                    <DataTableCell className="text-right tabular-nums">{taka(Math.round(r.value))}</DataTableCell>
                                    <DataTableCell>
                                        <StockBadge s={r.status} />
                                    </DataTableCell>
                                    <DataTableCell className="text-right">
                                        {r.status !== 'ok' &&
                                            (prog.has(r.m.id) ? (
                                                <span className="text-xs font-medium text-emerald-700">{L('আগেই চলছে', 'Already in progress')} — {progressTextShop(st, prog.get(r.m.id))}</span>
                                            ) : (
                                                <Button variant="soft" className="rounded-full" onClick={() => request(r.m)}>
                                                    <ClipboardList className="h-4 w-4" /> {L('অর্ডারের লিস্টে তুলুন', 'Add to order list')}
                                                </Button>
                                            ))}
                                    </DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        mobileCard={(r) => (
                    <Card className="p-3.5">
                        <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold">{r.m.brand}</div>
                                <div className="text-xs text-muted">
                                    {r.m.generic} · {L('তাক', 'Rack')} {r.m.rack}
                                </div>
                            </div>
                            <StockBadge s={r.status} />
                        </div>
                        <div className="mt-2 text-sm font-medium">{r.qty ? fmtQty(r.qty, r.m.pack) : '—'}</div>
                        <StockGauge qty={r.qty} reorder={r.m.reorder} />
                        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
                            <span>
                                {L(`${fmtNum(r.batches.length)} ব্যাচ`, `${fmtNum(r.batches.length)} batches`)} · {L('দাম', 'Value')} {taka(Math.round(r.value))}
                            </span>
                            {r.status !== 'ok' &&
                                (prog.has(r.m.id) ? (
                                    <span className="text-right text-xs font-medium text-emerald-700">{L('আগেই চলছে', 'Already in progress')} — {progressTextShop(st, prog.get(r.m.id))}</span>
                                ) : (
                                    <button
                                        className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full bg-brand-50 px-4 text-sm font-medium text-brand-800 hover:bg-brand-100"
                                        onClick={() => request(r.m)}
                                    >
                                        <ClipboardList className="h-4 w-4" /> {L('অর্ডারের লিস্টে তুলুন', 'Add to order list')}
                                    </button>
                                ))}
                        </div>
                    </Card>
                        )}
                        footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                    />

                </>
            )}
            {qrBatch && <QuarantineSheet batch={qrBatch} onClose={() => setQrBatch(null)} />}
            {sfBatch && <SellFirstSheet batch={sfBatch} onClose={() => setSfBatch(null)} />}
            {liq && <LiquidateSheet medicine={liq.m} batches={liq.batches} onClose={() => setLiq(null)} />}
        </div>
    );
}

