// কেনা-বেচার হিসাব — the owner's one page for "কী বিক্রি হলো, কার কাছে, কবে, কত লাভ" instead of 20 reports.
// Three choices, top to bottom, the way the question is asked:
//   1. কবে      — আজ · ৭ দিন · এই মাস · গত মাস · ৩ মাস
//   2. কী ধরে   — ওষুধ · কোম্পানি · দোকান · স্টাফ
//   3. কোনটা    — tap a row → every bill / return / purchase / cancel behind it, by date (the proof, no second report)
// Numbers: ./tradeBookCalc.js (one calculation; same bills and margin rule as লাভ-খরচ). Owner / office only (menu: রিপোর্ট;
// permission supplier-finance-view). Print + Excel like every list.

import { useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Download, Pill, Building2, Store, Users, Info, ChevronRight, ArrowLeft, Search } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Drawer, Input, PageHeader, Button, ChipTabs } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import TotalsBar from '../../ui/TotalsBar';
import { printTable } from '../../ui/ReportPrint';
import { taka, fmtQty, fmtNum, fmtDate, cx, lx, digits } from '../../lib/format';
import { searchItems } from '../../lib/search';
import { downloadCsv } from '../pharmacy/F_engine';
import { BY, PERIODS, periodRange, tradeBook, KIND_BN, KIND_EN } from './tradeBookCalc';

const ICON = { med: Pill, company: Building2, shop: Store, staff: Users };
const tk = (n) => taka(Math.round(n || 0));
// phone strip has four narrow boxes: "৳৬.০৬ লাখ" / "৳৭২.৬ হাজার" there, the full number on a laptop
const bnD = (v) => digits(v);
const shortTk = (n) => {
    const a = Math.abs(n || 0);
    const sign = n < 0 ? '−' : '';
    if (a >= 1e5) return [`${sign}৳${bnD((a / 1e5).toFixed(1))}`, lx('লাখ', 'lakh')];
    if (a >= 1e3) return [`${sign}৳${bnD(Math.round(a / 1e3))}`, lx('হাজার', 'thousand')];
    return [tk(n), ''];
};
// the word goes under the number on a phone (four boxes in one row are ~55 px wide)
const tkStrip = (n) => {
    const [v, unit] = shortTk(n);
    return (
        <>
            <span className="block sm:hidden">
                {v}
                {unit && <span className="block text-[11px] font-medium leading-tight">{unit}</span>}
            </span>
            <span className="hidden sm:inline">{tk(n)}</span>
        </>
    );
};
const KIND_TONE = { sale: 'green', return: 'amber', buy: 'blue', cancel: 'red', short: 'amber', collect: 'brand' };
const kindTx = (k) => lx(KIND_BN[k], KIND_EN[k]);

export default function TradeBook() {
    const s = useStore();
    const { L } = s;
    const [params, setParams] = useSearchParams();
    const period = params.get('p') || 'month';
    const by = params.get('by') || 'med';
    const set = (k, v) => setParams((p) => (p.set(k, v), p), { replace: true });
    const r = periodRange(period);
    const { rows, total } = useMemo(() => tradeBook(s, r, by), [s, period, by]); // eslint-disable-line react-hooks/exhaustive-deps
    const [f, setF] = useState({ search: '' });
    const shown = f.search.trim() ? searchItems(rows, f.search, (x) => [x.name, x.sub]) : rows;
    const tbl = useLocalTable(shown, { perPage: 25, resetOn: [f, by, period] });
    const [open, setOpen] = useState(null);
    const openRow = rows.find((x) => x.key === open);
    const staff = by === 'staff';
    const byRow = BY.find((x) => x.value === by);
    const byBn = L(byRow?.bn, byRow?.en);
    const qtyOf = (x) => (x.m && x.base ? fmtQty(x.base, x.m.pack) : x.bills ? L(`${fmtNum(x.bills)}টা বিল`, `${fmtNum(x.bills)} bills`) : '—');

    const cols = staff
        ? [L('স্টাফ', 'Staff'), L('অর্ডার নিয়েছেন (বিক্রি)', 'Orders taken (sales)'), L('বিল', 'Bills'), L('আদায় করেছেন', 'Collected'), L('বাতিল / কম', 'Cancelled / short'), L('শেষ বিক্রি', 'Last sale')]
        : [L('নাম', 'Name'), L('বিক্রি', 'Sales'), L('কত', 'Qty'), L('কেনা', 'Bought'), L('ফেরত', 'Returns'), L('বাতিল / কম', 'Cancelled / short'), L('লাভ', 'Profit'), L('গুদামে আছে', 'In warehouse')];
    const line = (x) =>
        staff
            ? [x.name, tk(x.sales), fmtNum(x.bills), tk(x.collected), tk(x.cancelled + x.short), x.lastAt ? fmtDate(x.lastAt) : '—']
            : [x.name, tk(x.sales), qtyOf(x), x.buy ? tk(x.buy) : '—', x.returns ? tk(x.returns) : '—', x.cancelled + x.short ? tk(x.cancelled + x.short) : '—', tk(x.profit), x.stockValue != null ? tk(x.stockValue) : '—'];
    const title = L(`কেনা-বেচার হিসাব — ${byBn} ধরে`, `Buy & sell book — by ${byBn}`);
    const printIt = () => printTable({ title, period: r.label, headers: cols, rows: shown.map(line), totals: staff ? [[L('মোট বিক্রি', 'Total sales'), tk(total.sales)], [L('মোট আদায়', 'Total collected'), tk(rows.reduce((a, x) => a + x.collected, 0))]] : [[L('বিক্রি', 'Sales'), tk(total.sales)], [L('ফেরত', 'Returns'), tk(total.returns)], [L('লাভ', 'Profit'), tk(total.profit)], [L('কেনা', 'Bought'), tk(total.buy)]], shop: s.sup_profile?.name || '', rightFrom: 1 });
    const excel = () => downloadCsv(`kena-becha-${by}-${period}`, [cols, ...shown.map(line)]);

    return (
        <div>
            <PageHeader
                title="কেনা-বেচার হিসাব"
                en="Buy & sell book"
                subtitle={L('কোন ওষুধ, কোম্পানি, দোকান, স্টাফ — কত বিক্রি, কেনা, ফেরত, লাভ। সারিতে চাপলে কবে কী হয়েছে।', 'Which medicine, company, shop, staff — how much sold, bought, returned, profit. Tap a row to see what happened when.')}
                actions={
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={printIt}>{L('প্রিন্ট', 'Print')}</Button>
                        <Button variant="outline" onClick={excel} aria-label={L('এক্সেল ডাউনলোড', 'Download Excel')}>
                            <Download className="h-4 w-4" /> Excel
                        </Button>
                    </div>
                }
            />

            {/* the two choices in one small card, each with its name in front — "কবে" and "কী ধরে" (owner 2026-11-26:
                the wide grey switch bar + a separate chip row with "আরও" did not read as a filter) */}
            <div className="mb-3 space-y-2 rounded-2xl border border-line bg-white p-3">
                <PillRow label={L('কবে', 'When')} value={period} onChange={(v) => set('p', v)} items={PERIODS.map((p) => ({ value: p.value, label: L(p.bn, p.en) }))} />
                <PillRow
                    label={L('কী ধরে', 'By')}
                    value={by}
                    onChange={(v) => (set('by', v), setOpen(null))}
                    items={BY.map((b) => {
                        const I = ICON[b.value];
                        return { value: b.value, label: L(b.bn, b.en), icon: <I className="h-4 w-4" /> };
                    })}
                />
            </div>

            <TotalsBar
                className="mb-3"
                items={[
                    { key: 's', label: L('বিক্রি', 'Sales'), value: tkStrip(total.sales), tone: 'brand', sub: r.label },
                    { key: 'p', label: total.guess ? L('লাভ (আনুমানিক)', 'Profit (estimate)') : L('লাভ', 'Profit'), value: tkStrip(total.profit), tone: total.profit < 0 ? 'red' : 'green', sub: L('খরচসহ দেখুন →', 'See with costs →'), subTo: '/supplier/finance?tab=profit' },
                    staff
                        ? { key: 'c', label: L('আদায়', 'Collected'), value: tkStrip(rows.reduce((a, x) => a + x.collected, 0)), tone: 'green' }
                        : { key: 'b', label: L('কোম্পানি থেকে কেনা', 'Bought from companies'), value: tkStrip(total.buy) },
                    { key: 'r', label: L('ফেরত · বাতিল / কম', 'Returns · cancelled / short'), value: tkStrip(total.returns + total.cancelled + total.short), tone: total.returns + total.cancelled + total.short ? 'amber' : 'default' },
                ]}
            />
            {total.guess && (
                <p className="mb-3 flex items-start gap-1.5 text-xs text-muted">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {L(`পুরোনো বিলে মালের কেনা দাম লেখা নেই — সেখানে আপনার সাধারণ লাভের হার (${fmtNum(s.sup_marginPct ?? 12)}%) ধরে “আনুমানিক”। নতুন বিলে গুদামের আসল দাম।`, `Old bills have no buying price — there it is an “estimate” at your usual margin (${fmtNum(s.sup_marginPct ?? 12)}%). New bills use the real warehouse cost.`)}
                </p>
            )}

            <DataTableFilters variant="dropdown" title={L(`${byBn} ধরে — ${r.label}`, `By ${byBn} — ${r.label}`)} className="mb-3" manual={false} debounceMs={200} filters={f} setFilters={setF} onReset={() => setF({ search: '' })} fields={[{ name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L(`${byBn}-এর নাম`, `${byBn} name`) }]} />
            <DataTable
                // the name takes what is left; numbers sit right, never wrap — the table fills the card (the last column
                // was cut and the right side empty with fixed 120 px columns)
                columns={cols.map((c, i) => ({ label: c, className: i ? 'whitespace-nowrap text-right' : '', width: i ? undefined : '28%' }))}
                data={tbl.data}
                rowKey={(x) => x.key}
                notFoundMessage={L(`${r.label} — এই সময়ে কিছু নেই। ওপরে সময় বদলান।`, `${r.label} — nothing in this period. Change the time above.`)}
                renderRow={(x) => (
                    <DataTableRow key={x.key} className="cursor-pointer" onClick={() => setOpen(x.key)}>
                        <DataTableCell>
                            <div className="truncate font-medium">{x.name}</div>
                            {x.sub && <div className="truncate text-xs text-muted">{x.sub}</div>}
                        </DataTableCell>
                        {line(x)
                            .slice(1)
                            .map((v, i) => (
                                <DataTableCell key={i} className={cx('whitespace-nowrap text-right tabular-nums', !staff && i === 5 && (x.profit < 0 ? 'font-semibold text-rose-700' : 'font-semibold text-emerald-700'))}>
                                    {v}
                                    {!staff && i === 5 && x.guess && <div className="text-[11px] font-normal text-muted">{L('আনুমানিক', 'estimate')}</div>}
                                </DataTableCell>
                            ))}
                    </DataTableRow>
                )}
                // phone: one card per row — the three numbers people ask first, the rest on tap
                mobileCard={(x) => (
                    <button type="button" onClick={() => setOpen(x.key)} className="flex w-full items-center gap-3 rounded-xl border border-line bg-white p-3 text-left">
                        <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{x.name}</span>
                            <span className="block truncate text-xs text-muted">
                                {staff ? L(`আদায় ${tk(x.collected)} · ${fmtNum(x.bills)}টা বিল`, `Collected ${tk(x.collected)} · ${fmtNum(x.bills)} bills`) : `${qtyOf(x)}${x.returns ? L(` · ফেরত ${tk(x.returns)}`, ` · returns ${tk(x.returns)}`) : ''}${x.cancelled + x.short ? L(` · বাতিল / কম ${tk(x.cancelled + x.short)}`, ` · cancelled / short ${tk(x.cancelled + x.short)}`) : ''}`}
                            </span>
                        </span>
                        <span className="shrink-0 text-right">
                            <b className="block tabular-nums">{tk(x.sales)}</b>
                            {!staff && <span className={cx('text-xs tabular-nums', x.profit < 0 ? 'text-rose-700' : 'text-emerald-700')}>{L('লাভ', 'Profit')} {tk(x.profit)}</span>}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                    </button>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />

            <Detail key={`${by}-${open}`} s={s} row={openRow} by={by} period={r.label} onClose={() => setOpen(null)} />
        </div>
    );
}

/** One labelled row of pills — all choices visible (no "আরও", no sideways scroll: they wrap on a phone). */
function PillRow({ label, value, onChange, items }) {
    return (
        <div className="flex items-start gap-2">
            <span className="w-14 shrink-0 pt-2.5 text-sm font-medium text-muted">{label}</span>
            <div className="flex min-w-0 flex-1 flex-wrap gap-1.5" role="group" aria-label={label}>
                {items.map((it) => (
                    <button
                        key={it.value}
                        type="button"
                        aria-pressed={value === it.value}
                        onClick={() => onChange(it.value)}
                        className={cx('inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition', value === it.value ? 'bg-brand-700 text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-line hover:bg-slate-50')}
                    >
                        {it.icon}
                        {it.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

/**
 * One row opened — two steps, so a company with 100+ medicines is not 500 lines of the same name (owner 2026-11-26):
 *   1. one line per medicine (company / shop / staff opened) or per shop (a medicine opened), summed: বিক্রি · কত ·
 *      বিল · কেনা · ফেরত · বাতিল / কম · শেষ কবে — biggest first, a search box, "আরও"
 *   2. tap a line → its dates (বিক্রি / ফেরত / কেনা / বাতিল / কম / আদায়), "← সব" back. "তারিখ ধরে সব" = every date at once.
 */
const SUB = { med: 'shop', company: 'med', shop: 'med', staff: 'shop' };
const FIRST = 20;

function Detail({ s, row, by, period, onClose }) {
    const [pick, setPick] = useState(null); // a sub-line key, '*' = every date
    const [kind, setKind] = useState('all');
    const [q, setQ] = useState('');
    const [limit, setLimit] = useState(FIRST);
    if (!row) return null;
    const { L } = s;
    const sub = SUB[by];
    const subBn = sub === 'med' ? L('ওষুধ', 'Medicine') : L('দোকান', 'Shop');
    const med = (id) => s.medicineById(id);
    const shop = (id) => (s.supplierOutletBook || []).find((o) => o.id === id)?.name;
    const keyOf = (e) => (sub === 'med' ? (e.medicineId ? `m${e.medicineId}` : e.kind === 'buy' ? 'buy' : e.kind === 'collect' ? 'collect' : 'none') : e.outletId || (e.kind === 'buy' ? 'buy' : 'none'));
    const nameOf = (k, e) =>
        k === 'buy' ? (sub === 'med' ? L('কোম্পানির চালান (ওষুধ লেখা নেই)', 'Company challan (no medicine written)') : L('কোম্পানি থেকে কেনা', 'Bought from company')) : k === 'collect' ? L('টাকা আদায়', 'Money collected') : k === 'none' ? (sub === 'med' ? L('বিলে ওষুধ লেখা নেই', 'No medicine on bill') : L('দোকান জানা নেই', 'Shop unknown')) : sub === 'med' ? med(e.medicineId)?.brand || L('ওষুধ', 'Medicine') : shop(e.outletId) || L('দোকান', 'Shop');

    // step 1: sum per medicine / shop
    const groups = Object.values(
        row.events.reduce((g, e) => {
            const k = keyOf(e);
            const x = (g[k] ||= { key: k, name: nameOf(k, e), m: sub === 'med' && e.medicineId ? med(e.medicineId) : row.m, sales: 0, base: 0, bills: new Set(), buy: 0, buyBase: 0, returns: 0, lost: 0, collected: 0, last: null });
            if (e.kind === 'sale') (x.sales += e.amount), (x.base += e.base), x.bills.add(e.ref);
            if (e.kind === 'buy') (x.buy += e.amount), (x.buyBase += e.base);
            if (e.kind === 'return') x.returns += e.amount;
            if (e.kind === 'cancel' || e.kind === 'short') x.lost += e.amount;
            if (e.kind === 'collect') x.collected += e.amount;
            if (!x.last || e.at > x.last) x.last = e.at;
            return g;
        }, {}),
    ).sort((a, b) => b.sales + b.buy + b.collected - (a.sales + a.buy + a.collected));
    const found = q.trim() ? searchItems(groups, q, (x) => [x.name]) : groups;
    const qty = (x, base) => (x.m && base ? fmtQty(base, x.m.pack) : '');

    // step 2: the dates of one line (or all)
    const evs = pick && pick !== '*' ? row.events.filter((e) => keyOf(e) === pick) : row.events;
    const kinds = [...new Set(evs.map((e) => e.kind))];
    const list = evs.filter((e) => kind === 'all' || e.kind === kind);
    const picked = groups.find((x) => x.key === pick);
    const one = pick && pick !== '*';
    // the other side of a date line: one medicine opened → the shop; one shop opened → the medicine; all → both
    const other = (e) => {
        const parts = sub === 'med' ? (one ? [shop(e.outletId)] : [med(e.medicineId)?.brand, shop(e.outletId)]) : one ? [med(e.medicineId)?.brand] : [shop(e.outletId), med(e.medicineId)?.brand];
        return parts.filter(Boolean).join(' · ') || (e.kind === 'buy' ? L(`${e.company || 'কোম্পানি'} থেকে`, `from ${e.company || 'company'}`) : '');
    };
    const open = (k) => (setPick(k), setKind('all'));

    const print = () =>
        pick
            ? printTable({ title: `${row.name}${picked ? ` — ${picked.name}` : ''} — ${L('কবে কী', 'what when')}`, period, headers: [L('তারিখ', 'Date'), L('কী', 'What'), L('কোথায় / কী', 'Where / what'), L('কত', 'Qty'), L('টাকা', 'Amount'), L('রেফ', 'Ref')], rows: list.map((e) => [fmtDate(e.at), kindTx(e.kind), other(e), med(e.medicineId) && e.base ? fmtQty(e.base, med(e.medicineId).pack) : '', tk(e.amount), e.ref]), shop: s.sup_profile?.name || '', rightFrom: 4 })
            : printTable({ title: L(`${row.name} — ${subBn} ধরে`, `${row.name} — by ${subBn}`), period, headers: [subBn, L('বিক্রি', 'Sales'), L('কত', 'Qty'), L('বিল', 'Bills'), L('কেনা', 'Bought'), L('ফেরত', 'Returns'), L('বাতিল / কম', 'Cancelled / short'), L('শেষ', 'Last')], rows: found.map((x) => [x.name, tk(x.sales), qty(x, x.base), fmtNum(x.bills.size), x.buy ? tk(x.buy) : '', x.returns ? tk(x.returns) : '', x.lost ? tk(x.lost) : '', x.last ? fmtDate(x.last) : '']), shop: s.sup_profile?.name || '', rightFrom: 1 });

    return (
        <Drawer
            open
            onClose={onClose}
            title={picked ? `${row.name} — ${picked.name}` : row.name}
            subtitle={`${period} · ${L('বিক্রি', 'sales')} ${tk(picked ? picked.sales : row.sales)}${picked ? (picked.base && picked.m ? ` · ${fmtQty(picked.base, picked.m.pack)}` : '') : by !== 'staff' ? ` · ${L('লাভ', 'profit')} ${tk(row.profit)}` : ` · ${L('আদায়', 'collected')} ${tk(row.collected)}`}`}
            footer={
                <Button variant="outline" size="lg" className="w-full" onClick={print}>
                    {L('প্রিন্ট', 'Print')}
                </Button>
            }
        >
            {!pick ? (
                <div className="space-y-3">
                    {/* a pharmacy opened here → its page has everything else (orders, money, returns, terms) */}
                    {by === 'shop' && row.key !== '—' && (
                        <Link to={`/supplier/pharmacies/${row.key}`} className="flex min-h-10 items-center justify-between rounded-xl bg-brand-50 px-3 text-sm font-medium text-brand-800 hover:bg-brand-100">
                            {L(`${row.name}-এর পুরো পাতা — অর্ডার, টাকা, ফেরত, শর্ত`, `${row.name} full page — orders, money, returns, terms`)} <ChevronRight className="h-4 w-4" />
                        </Link>
                    )}
                    {by === 'med' && row.m && (
                        <p className="text-xs text-muted">
                            {L('গুদামে এখন', 'In warehouse now')} {row.stockValue != null ? tk(row.stockValue) : '—'} {L('(কেনা দামে)', '(at cost)')} · <Link to="/supplier/stock" className="font-medium text-brand-700">{L('গুদামের স্টক →', 'Warehouse stock →')}</Link>
                        </p>
                    )}
                    <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 text-sm font-medium">
                            {L(`${fmtNum(groups.length)}টা ${subBn} — বড়টা আগে`, `${fmtNum(groups.length)} × ${subBn} — biggest first`)}
                        </span>
                        <button type="button" onClick={() => open('*')} className="min-h-9 shrink-0 text-xs font-medium text-brand-700">
                            {L('তারিখ ধরে সব →', 'All by date →')}
                        </button>
                    </div>
                    {groups.length > 8 && (
                        <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <Input value={q} onChange={(e) => (setQ(e.target.value), setLimit(FIRST))} placeholder={L(`${subBn}-এর নাম`, `${subBn} name`)} className="pl-9" aria-label={L(`${subBn} খুঁজুন`, `Search ${subBn}`)} />
                        </div>
                    )}
                    <ul className="divide-y divide-line rounded-xl border border-line">
                        {found.slice(0, limit).map((x) => (
                            <li key={x.key}>
                                <button type="button" onClick={() => open(x.key)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm hover:bg-slate-50">
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium">{x.name}</span>
                                        <span className="block text-xs text-muted">
                                            {[x.sales ? [qty(x, x.base), L(`${fmtNum(x.bills.size)}টা বিল`, `${fmtNum(x.bills.size)} bills`)].filter(Boolean).join(' · ') : '', x.buy ? `${L('কেনা', 'Bought')} ${tk(x.buy)}${x.buyBase && x.m ? ` (${fmtQty(x.buyBase, x.m.pack)})` : ''}` : '', x.collected ? `${L('আদায়', 'Collected')} ${tk(x.collected)}` : '', x.last ? `${L('শেষ', 'Last')} ${fmtDate(x.last)}` : ''].filter(Boolean).join(' · ')}
                                        </span>
                                        {(x.returns > 0 || x.lost > 0) && <span className="block text-xs text-amber-700">{[x.returns ? `${L('ফেরত', 'Returns')} ${tk(x.returns)}` : '', x.lost ? `${L('বাতিল / কম', 'Cancelled / short')} ${tk(x.lost)}` : ''].filter(Boolean).join(' · ')}</span>}
                                    </span>
                                    <b className="shrink-0 tabular-nums">{tk(x.sales || x.buy || x.collected)}</b>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                </button>
                            </li>
                        ))}
                    </ul>
                    {!found.length && <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">“{q}” — {L('এই নামে কিছু নেই।', 'nothing by this name.')}</p>}
                    {found.length > limit && (
                        <Button variant="outline" className="w-full" onClick={() => setLimit((v) => v + FIRST)}>
                            {L(`আরও ${fmtNum(Math.min(FIRST, found.length - limit))}টা দেখুন · বাকি ${fmtNum(found.length - limit)}`, `Show ${fmtNum(Math.min(FIRST, found.length - limit))} more · ${fmtNum(found.length - limit)} left`)}
                        </Button>
                    )}
                </div>
            ) : (
                <div className="space-y-3">
                    <button type="button" onClick={() => setPick(null)} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        <ArrowLeft className="h-4 w-4" /> {L(`সব ${subBn}`, `All ${subBn}`)}
                    </button>
                    {kinds.length > 1 && <ChipTabs value={kind} onChange={setKind} items={[{ value: 'all', label: L('সব', 'All'), count: fmtNum(evs.length) }, ...kinds.map((k) => ({ value: k, label: kindTx(k), count: fmtNum(evs.filter((e) => e.kind === k).length) }))]} />}
                    <ul className="divide-y divide-line rounded-xl border border-line">
                        {list.map((e, i) => (
                            <li key={`${e.ref}-${i}`} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                                <span className="w-16 shrink-0 text-xs text-muted">{fmtDate(e.at)}</span>
                                <span className="min-w-0 flex-1">
                                    <Badge tone={KIND_TONE[e.kind]}>{kindTx(e.kind)}</Badge>
                                    {other(e) && <span className="ml-1.5">{other(e)}</span>}
                                    <span className="block text-xs text-muted">{[med(e.medicineId) && e.base ? fmtQty(e.base, med(e.medicineId).pack) : '', by !== 'staff' ? e.staff : '', e.ref].filter(Boolean).join(' · ')}</span>
                                </span>
                                <b className={cx('shrink-0 tabular-nums', ['return', 'cancel', 'short'].includes(e.kind) && 'text-amber-700')}>{tk(e.amount)}</b>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Drawer>
    );
}
