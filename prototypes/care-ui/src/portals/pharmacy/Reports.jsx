// স্টকের হিসাব (/pharmacy/reports) — what the stock is worth and where money is stuck or lost. Same rules as
// কেনা-বেচার হিসাব (owner 2026-11-24, "২ নম্বর"):
//   - 4 cards on top ARE the views (no separate tabs): স্টকে আছে · অচল মাল · মেয়াদ (শেষ + কাছে) · সাপ্লায়ার তুলনা
//   - one filter row: দেখুন (ওষুধ / কোম্পানি / ক্যাটাগরি) + খুঁজুন
//   - core DataTable + paging, a total row; phone = boxes + "আরও দেখুন"
//   - tap a medicine → the medicine drawer, a company → the company drawer (BookSheets.jsx, same as the sales book);
//     a category → its medicines
//   - প্রিন্ট = the view on screen; CSV = all rows of the view
// Old ?r= links of the retired "সব রিপোর্ট" still land on the page that has that report now (MOVED).

import { useMemo, useRef, useState } from 'react';
import { PrintButton } from '../../ui/ReportPrint';
import { shopOf } from '../../lib/shop';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Download, BarChart3, Boxes, CalendarX2, Snowflake, Scale, Search, X, ChevronRight } from 'lucide-react';
import { SupplierCompare } from './F_Reports';
import { useStore } from '../../mock/store';
import { accessOf } from '../../mock/slices/session';
import { Button, ChoiceMenu, EmptyState, Input, PageHeader } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import ExpiryLossCard from './ExpiryLossCard';
import { expirySoonDays } from '../../lib/expiry';
import FirstSteps from '../../ui/FirstSteps';
import StatCard from '../../ui/StatCard';
import { MedSheet, GroupSheet, TargetModal } from './BookSheets';
import { CAT_BN } from './auto/festivals';
import { daysUntil, fmtQty, fmtDate, digits, cx } from '../../lib/format';
import { rangeFor, prevRange, rangeLabel, rateBook, supplierRates, downloadCsv } from './F_engine';
import { tk } from './F_ui';

const VIEWS = ['stock', 'dead', 'expiry', 'supcompare'];
/** old ?r= keys of সব রিপোর্ট → where that report lives now */
const MOVED = {
    sales: '/pharmacy/sales-book',
    staff: '/pharmacy/sales-book?by=staff',
    profit: '/pharmacy/profit-loss',
    medprofit: '/pharmacy/sales-book?by=med',
    catprofit: '/pharmacy/sales-book?by=category',
    purchase: '/pharmacy/sales-book?by=supplier',
    pvs: '/pharmacy/sales-book',
    forecast: '/pharmacy/buy-list/new',
    lost: '/pharmacy/requests',
    vat: '/pharmacy/registers?tab=vat',
    controlled: '/pharmacy/registers?tab=controlled',
};
const BY = [
    { value: 'med', bn: 'ওষুধ' },
    { value: 'company', bn: 'কোম্পানি' },
    { value: 'category', bn: 'ক্যাটাগরি' },
];
const DEAD_DAYS = 60;
const DAY = 864e5;
const daysAgo = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
const catBn = (c) => CAT_BN[c] || c || '—';
const has = (q, ...xs) => !q || xs.some((x) => String(x || '').toLowerCase().includes(q));

export default function Reports() {
    const s = useStore();
    const { medicines = [], batches = [], stk_lastSold = {}, movements = [], session, stockOf, L } = s;
    const seeCost = accessOf(s).can('view_cost');
    const [params, setParams] = useSearchParams();
    const old = params.get('r');
    const view = VIEWS.includes(old) ? old : 'stock';
    const by = BY.some((b) => b.value === params.get('by')) ? params.get('by') : 'med';
    const cat = params.get('cat') || '';
    const set = (patch) => {
        const next = Object.fromEntries([...params.entries()]);
        for (const [k, v] of Object.entries(patch)) v ? (next[k] = v) : delete next[k];
        setParams(next, { replace: true });
    };
    const [q, setQ] = useState('');
    const qq = q.trim().toLowerCase();
    const printRef = useRef(null);
    const [medSheet, setMedSheet] = useState(null);
    const [groupSheet, setGroupSheet] = useState(null);
    const [targetOpen, setTargetOpen] = useState(null);

    // the drawers show this month (same as the sales book's default)
    const range = rangeFor('this_month');
    const prev = prevRange('this_month', range);
    const periodText = digits(rangeLabel(range));
    const outlet = session?.outletId && session.outletId !== 'all' ? session.outletId : 'all';

    const data = useMemo(() => {
        const med = new Map(medicines.map((m) => [m.id, m]));
        const live = batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) >= 0);
        const soon = expirySoonDays(s);
        const lastSale = (id) => {
            const mv = movements.find((x) => x.medicineId === id && x.type === 'Sale');
            return mv ? daysAgo(mv.at) : (stk_lastSold[id] ?? 999);
        };
        // one row per medicine on the shelf
        const meds = [];
        for (const m of medicines) {
            const bs = live.filter((b) => b.medicineId === m.id);
            const qty = bs.reduce((a, b) => a + b.qty, 0);
            if (!qty) continue;
            const cost = qty * (m.cost ?? bs[0]?.cost ?? 0); // valued at WAC
            const near = bs.map((b) => b.expiry).sort()[0];
            meds.push({ key: `m${m.id}`, medId: m.id, label: m.brand, sub: [m.company, m.generic].filter((x) => x && x !== '—').join(' · '), company: m.company, category: m.category, generic: m.generic, pack: m.pack, qty, cost, mrp: qty * (m.mrp || 0), near, last: lastSale(m.id) });
        }
        const total = { cost: meds.reduce((a, r) => a + r.cost, 0), mrp: meds.reduce((a, r) => a + r.mrp, 0) };
        const dead = meds.filter((r) => r.last >= DEAD_DAYS).sort((a, b) => b.cost - a.cost);
        const exp = batches
            .filter((b) => b.qty > 0 && daysUntil(b.expiry) <= soon && med.get(b.medicineId))
            .map((b) => {
                const m = med.get(b.medicineId);
                const d = daysUntil(b.expiry);
                return { key: `b${b.id}`, medId: m.id, label: m.brand, sub: [m.company, m.generic].filter((x) => x && x !== '—').join(' · '), company: m.company, generic: m.generic, pack: m.pack, batch: b.batch, expiry: b.expiry, days: d, qty: b.qty, cost: b.qty * (b.cost ?? m.cost ?? 0) };
            })
            .sort((a, b) => String(a.expiry).localeCompare(String(b.expiry)));
        const expired = exp.filter((r) => r.days < 0);
        // supplier compare: what you could save buying each medicine from its cheapest supplier (per box)
        const rates = rateBook(s);
        const saving = medicines.reduce((a, m) => {
            const list = supplierRates(rates, m.id);
            return list.length ? a + Math.max(0, (m.cost - list[0].rate) * (m.pack?.[0]?.base || 1)) : a;
        }, 0);
        const compared = medicines.filter((m) => supplierRates(rates, m.id).length > 1).length;
        return { meds, total, dead, exp, expired, soon, saving, compared };
    }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

    // the list of the chosen view
    const rows = useMemo(() => {
        if (view === 'dead') return data.dead.filter((r) => has(qq, r.label, r.company, r.generic));
        if (view === 'expiry') return data.exp.filter((r) => has(qq, r.label, r.company, r.generic, r.batch));
        if (view !== 'stock') return [];
        const meds = data.meds.filter((r) => (!cat || r.category === cat) && has(qq, r.label, r.company, r.generic, by === 'category' && catBn(r.category)));
        if (by === 'med') return [...meds].sort((a, b) => b.cost - a.cost);
        const g = {};
        for (const r of meds) {
            const k = by === 'company' ? r.company || '—' : r.category || '—';
            const x = (g[k] ||= { key: k, group: by, label: by === 'company' ? k : catBn(k), kinds: 0, cost: 0, mrp: 0 });
            x.kinds += 1;
            x.cost += r.cost;
            x.mrp += r.mrp;
        }
        return Object.values(g).sort((a, b) => b.cost - a.cost);
    }, [data, view, by, cat, qq]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [view, by, cat, qq] });

    if (old && MOVED[old]) return <Navigate to={MOVED[old]} replace />;

    const deadVal = data.dead.reduce((a, r) => a + r.cost, 0);
    const expVal = data.expired.reduce((a, r) => a + r.cost, 0);
    const nearVal = data.exp.reduce((a, r) => a + r.cost, 0) - expVal;
    const sum = rows.reduce((a, r) => ({ cost: a.cost + (r.cost || 0), mrp: a.mrp + (r.mrp || 0) }), { cost: 0, mrp: 0 });
    const open = (r) => (r.medId ? setMedSheet(r.medId) : r.group === 'company' ? setGroupSheet({ type: 'company', id: r.key, label: r.key }) : r.group === 'category' ? (set({ by: '', cat: r.key }), setQ('')) : null);
    const viewName = { stock: L('স্টকে আছে', 'In stock'), dead: L('অচল মাল', 'Dead stock'), expiry: L('মেয়াদ', 'Expiry'), supcompare: L('সাপ্লায়ার তুলনা', 'Supplier compare') }[view];

    const csv = () => {
        const head = view === 'expiry' ? ['ওষুধ', 'কোম্পানি', 'ব্যাচ', 'মেয়াদ', 'পরিমাণ', 'দাম (কেনা দামে)'] : view === 'dead' ? ['ওষুধ', 'কোম্পানি', 'স্টকে', 'শেষ বিক্রি (দিন আগে)', 'আটকে আছে'] : by === 'med' ? ['ওষুধ', 'কোম্পানি', 'স্টকে', 'কেনা দামে', 'বেচলে লাভ', 'কাছের মেয়াদ'] : [by === 'company' ? 'কোম্পানি' : 'ক্যাটাগরি', 'কত রকম ওষুধ', 'কেনা দামে', 'বেচলে লাভ'];
        const body = rows.map((r) =>
            view === 'expiry' ? [r.label, r.company, r.batch, r.expiry, fmtQty(r.qty, r.pack), Math.round(r.cost)] : view === 'dead' ? [r.label, r.company, fmtQty(r.qty, r.pack), r.last >= 999 ? 'কখনো না' : r.last, Math.round(r.cost)] : r.medId ? [r.label, r.company, fmtQty(r.qty, r.pack), Math.round(r.cost), Math.round(r.mrp - r.cost), r.near] : [r.label, r.kinds, Math.round(r.cost), Math.round(r.mrp - r.cost)],
        );
        downloadCsv(`stock-${view}`, [head, ...body]);
    };

    const empty = !data.meds.length && !data.exp.length;
    const card = (v, el) => (
        <div className={cx('rounded-2xl', view === v && 'ring-2 ring-brand-500 ring-offset-2 ring-offset-[var(--color-canvas,transparent)]')} aria-current={view === v ? 'true' : undefined}>
            {el}
        </div>
    );

    return (
        <div className="space-y-4">
            <PageHeader
                title="স্টকের হিসাব"
                en="Stock reports"
                subtitle={L('স্টকে কত টাকা আছে, কোথায় টাকা আটকে আছে বা নষ্ট হচ্ছে।', 'What the stock is worth and where money is stuck or lost.')}
                actions={
                    !empty && (
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={csv} disabled={!rows.length} aria-label={L('এক্সেল ডাউনলোড', 'Excel')}>
                                <Download className="h-4 w-4" />
                            </Button>
                            <PrintButton title={`স্টকের হিসাব — ${viewName}`} period={L('আজ পর্যন্ত', 'as of today')} target={printRef} shop={shopOf(s)?.name} />
                        </div>
                    )
                }
            />

            {empty ? (
                <FirstSteps
                    icon={BarChart3}
                    title={L('স্টকে এখনো কিছু নেই', 'No stock yet')}
                    text={L('দোকানে যে মাল আছে তা তুললেই এখানে দেখাবে — কত টাকার মাল, কোন ক্যাটাগরিতে, বেচলে কত লাভ।', 'Add your stock to see its worth here.')}
                    steps={[
                        { to: '/pharmacy/import', label: L('দোকানের পুরনো স্টক তুলুন', 'Add opening stock') },
                        { to: '/pharmacy/purchase', label: L('মাল কেনার মেমো তুলুন', 'Add a purchase memo') },
                    ]}
                />
            ) : (
                <>
                    {/* the cards are the views — tap one to see its list */}
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {card('stock', <StatCard icon={Boxes} label={L('স্টকে আছে', 'In stock')} tag={L('আজ · কেনা দামে', 'today · at cost')} value={seeCost ? tk(data.total.cost) : `${digits(data.meds.length)}টা`} tone="brand" sub={seeCost ? L(`বেচলে লাভ ${tk(data.total.mrp - data.total.cost)}`, '') : L('রকম ওষুধ', 'medicines')} onClick={() => set({ r: '' })} />)}
                        {card('dead', <StatCard icon={Snowflake} label={L('অচল মাল', 'Dead stock')} tag={L(`${digits(DEAD_DAYS)}+ দিন বিক্রি নেই`, `${DEAD_DAYS}+ days unsold`)} value={seeCost ? tk(deadVal) : `${digits(data.dead.length)}টা`} tone={data.dead.length ? 'amber' : 'slate'} sub={L(`${digits(data.dead.length)}টা ওষুধ`, `${data.dead.length} medicines`)} onClick={() => set({ r: 'dead' })} />)}
                        {card('expiry', <StatCard icon={CalendarX2} label={L('মেয়াদ', 'Expiry')} tag={L(`শেষ + ${digits(data.soon)} দিনে`, `expired + ${data.soon} days`)} value={seeCost ? tk(expVal + nearVal) : `${digits(data.exp.length)}টা`} tone={data.expired.length ? 'amber' : 'slate'} sub={L(`শেষ ${digits(data.expired.length)} · কাছে ${digits(data.exp.length - data.expired.length)}টা ব্যাচ`, '')} onClick={() => set({ r: 'expiry' })} />)}
                        {card('supcompare', <StatCard icon={Scale} label={L('সাপ্লায়ার তুলনা', 'Supplier compare')} tag={L('সাশ্রয় সম্ভব', 'possible saving')} value={seeCost ? tk(data.saving) : `${digits(data.compared)}টা`} tone="green" sub={L(`${digits(data.compared)}টা ওষুধে তুলনা`, '')} onClick={() => set({ r: 'supcompare' })} />)}
                    </div>

                    {view === 'supcompare' ? (
                        <SupplierCompare />
                    ) : (
                        <div className="space-y-3">
                            {/* one filter row */}
                            <div className="flex flex-wrap items-center gap-2">
                                {view === 'stock' && <ChoiceMenu label={L('দেখুন', 'By')} value={by} onChange={(v) => set({ by: v === 'med' ? '' : v, cat: '' })} options={BY.map((b) => ({ value: b.value, label: b.bn }))} />}
                                <div className="relative min-w-0 flex-1 basis-56">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                    <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('নাপা, Square, প্যারাসিটামল… লিখুন', 'Search medicine, company, generic')} />
                                </div>
                            </div>
                            {view === 'stock' && cat && (
                                <div className="flex min-h-10 items-center gap-2 rounded-xl bg-amber-50 px-3 text-sm text-amber-900 ring-1 ring-amber-200">
                                    <span className="min-w-0 flex-1">{L(`শুধু ${catBn(cat)}-এর ওষুধ`, `Only ${cat}`)}</span>
                                    <button type="button" onClick={() => set({ cat: '' })} className="-mr-1 grid h-8 w-8 place-items-center rounded-full hover:bg-amber-100" aria-label={L('বাদ দিন', 'Clear')}>
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            )}
                            {view === 'dead' && data.dead.length > 0 && <p className="text-xs text-muted">{L('কী করা যায়: সাপ্লায়ারকে ফেরত দিন, পাশের দোকানকে দিন, বা একটু ছাড়ে বেচে টাকা তুলে আনুন। ওষুধে চাপলে তার খাতা আর কবে শেষ বিক্রি দেখাবে।', 'Return, pass on, or sell with a small discount.')}</p>}
                            {view === 'expiry' && <ExpiryLossCard nearValue={Math.round(nearVal)} />}

                            <div ref={printRef}>
                                {!rows.length ? (
                                    <EmptyState compact icon={view === 'dead' ? Snowflake : view === 'expiry' ? CalendarX2 : Boxes} tone="slate" title={qq ? L('কিছু মেলেনি', 'Nothing found') : view === 'dead' ? L('সব ওষুধই চলছে — অচল মাল নেই', 'No dead stock') : view === 'expiry' ? L(`${digits(data.soon)} দিনে মেয়াদ শেষের কিছু নেই`, 'Nothing expiring soon') : L('কিছু নেই', 'Nothing')} />
                                ) : (
                                    <StockTable view={view} by={by} rows={tbl.data} all={rows} sum={sum} seeCost={seeCost} onOpen={open} footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} loadMore={tbl.loadMore} />} />
                                )}
                            </div>
                        </div>
                    )}

                    {/* the money by medicine / company / supplier is one door — কেনা-বেচার হিসাব */}
                    <Link to="/pharmacy/sales-book" className="flex min-h-11 items-center gap-2 text-sm text-brand-700 hover:underline">
                        <BarChart3 className="h-4 w-4" /> {L('কত কেনা, কত বিক্রি, কত লাভ — কেনা-বেচার হিসাব', 'Bought, sold, profit — sales book')} <ChevronRight className="h-4 w-4" />
                    </Link>
                </>
            )}

            {medSheet && <MedSheet id={medSheet} range={range} prev={prev} outlet={outlet} periodText={periodText} seeCost={seeCost} onClose={() => setMedSheet(null)} stockOf={stockOf} />}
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
                    onAll={() => (setGroupSheet(null), set({ by: '', cat: '' }), setQ(groupSheet.label))}
                    onTarget={() => setTargetOpen(groupSheet.id)}
                />
            )}
            {targetOpen && <TargetModal company={targetOpen} onClose={() => setTargetOpen(null)} />}
        </div>
    );
}

/* ===================== the list: core table on laptop / tablet, a box per row on phones ===================== */
function StockTable({ view, by, rows, all, sum, seeCost, onOpen, footer }) {
    const { L } = useStore();
    const money = (v) => (seeCost ? tk(v) : '—');
    const expiryText = (r) => (r.days < 0 ? L(`শেষ · ${fmtDate(r.expiry)}`, `expired ${fmtDate(r.expiry)}`) : L(`${digits(r.days)} দিন বাকি · ${fmtDate(r.expiry)}`, `${r.days} days · ${fmtDate(r.expiry)}`));
    const nearText = (iso) => {
        const d = daysUntil(iso);
        return d <= 90 ? <span className="font-medium text-amber-800">{fmtDate(iso)}</span> : fmtDate(iso);
    };
    const cols =
        view === 'expiry'
            ? [
                  { key: 'n', label: L('ওষুধ', 'Medicine'), minWidth: '220px' },
                  { key: 'b', label: L('ব্যাচ', 'Batch'), width: '120px' },
                  { key: 'e', label: L('মেয়াদ', 'Expiry'), width: '180px' },
                  { key: 'q', label: L('পরিমাণ', 'Qty'), width: '150px', className: 'text-right' },
                  { key: 'v', label: L('দাম', 'Value'), width: '120px', className: 'text-right' },
              ]
            : view === 'dead'
              ? [
                    { key: 'n', label: L('ওষুধ', 'Medicine'), minWidth: '220px' },
                    { key: 'q', label: L('স্টকে', 'Stock'), width: '160px', className: 'text-right' },
                    { key: 'l', label: L('শেষ বিক্রি', 'Last sale'), width: '140px', className: 'text-right' },
                    { key: 'v', label: L('আটকে আছে', 'Stuck'), width: '130px', className: 'text-right' },
                ]
              : by === 'med'
                ? [
                      { key: 'n', label: L('ওষুধ', 'Medicine'), minWidth: '220px' },
                      { key: 'q', label: L('স্টকে', 'Stock'), width: '160px', className: 'text-right' },
                      { key: 'v', label: L('কেনা দামে', 'At cost'), width: '120px', className: 'text-right' },
                      { key: 'p', label: L('বেচলে লাভ', 'Profit if sold'), width: '120px', className: 'text-right' },
                      { key: 'e', label: L('কাছের মেয়াদ', 'Next expiry'), width: '130px', className: 'text-right' },
                  ]
                : [
                      { key: 'n', label: by === 'company' ? L('কোম্পানি', 'Company') : L('ক্যাটাগরি', 'Category'), minWidth: '220px' },
                      { key: 'k', label: L('কত রকম ওষুধ', 'Medicines'), width: '130px', className: 'text-right' },
                      { key: 'v', label: L('কেনা দামে', 'At cost'), width: '130px', className: 'text-right' },
                      { key: 'p', label: L('বেচলে লাভ', 'Profit if sold'), width: '130px', className: 'text-right' },
                  ];
    const cells = (r) =>
        view === 'expiry'
            ? [r.batch || '—', <span className={r.days < 0 ? 'font-medium text-rose-700' : 'text-amber-800'}>{expiryText(r)}</span>, fmtQty(r.qty, r.pack), money(r.cost)]
            : view === 'dead'
              ? [fmtQty(r.qty, r.pack), r.last >= 999 ? L('কখনো না', 'Never') : L(`${digits(r.last)} দিন আগে`, `${r.last} days ago`), money(r.cost)]
              : r.medId
                ? [fmtQty(r.qty, r.pack), money(r.cost), money(r.mrp - r.cost), r.near ? nearText(r.near) : '—']
                : [`${digits(r.kinds)}টা`, money(r.cost), money(r.mrp - r.cost)];
    const totalCells = view === 'expiry' ? ['', '', '', money(sum.cost)] : view === 'dead' ? ['', '', money(sum.cost)] : by === 'med' ? ['', money(sum.cost), money(sum.mrp - sum.cost), ''] : ['', money(sum.cost), money(sum.mrp - sum.cost)];
    const name = (r) => (
        <span className="flex min-w-0 items-center gap-1">
            <span className="min-w-0">
                <span className="block truncate font-medium">{r.label}</span>
                {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
            </span>
        </span>
    );
    return (
        <DataTable
            columns={cols}
            data={rows}
            tableClassName="w-full"
            rowKey={(r) => r.key}
            renderBody={({ data }) => [
                ...data.map((r) => (
                    <DataTableRow key={r.key} className="cursor-pointer" onClick={() => onOpen(r)}>
                        <DataTableCell>{name(r)}</DataTableCell>
                        {cells(r).map((c, i) => (
                            <DataTableCell key={i} className={cx('tabular-nums', cols[i + 1]?.className)}>
                                {c}
                            </DataTableCell>
                        ))}
                    </DataTableRow>
                )),
                <tr key="__total" className="bg-slate-50 font-semibold">
                    <td className="px-3 py-2.5 text-sm">{L(`মোট — ${digits(all.length)}টা সারি`, `Total — ${all.length} rows`)}</td>
                    {totalCells.map((c, i) => (
                        <td key={i} className="px-3 py-2.5 text-right text-sm tabular-nums">
                            {c}
                        </td>
                    ))}
                </tr>,
            ]}
            mobileCard={(r) => (
                <button type="button" onClick={() => onOpen(r)} className="block w-full rounded-2xl border border-line bg-white p-3 text-left">
                    <div className="flex items-start gap-2">
                        <span className="min-w-0 flex-1">{name(r)}</span>
                        <span className="shrink-0 font-semibold tabular-nums">{money(r.cost)}</span>
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                        {/* every column with its name, except the money already on the right */}
                        {cols.slice(1).map((c, i) =>
                            c.key === 'v' ? null : (
                                <span key={c.key}>
                                    {c.label}: <span className="text-ink">{cells(r)[i]}</span>
                                </span>
                            ),
                        )}
                    </div>
                </button>
            )}
            footer={footer}
        />
    );
}
