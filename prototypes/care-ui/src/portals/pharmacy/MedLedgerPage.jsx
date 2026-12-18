// ওষুধের খাতা — one medicine's full money story (/pharmacy/sales-book/med/:id?p=&from=&to=). Owner 2026-11-24: the
// drawer's খাতা gets long ("onek history hobe takon?") → the drawer keeps the summary + last 5 lines, this page has all:
//   - কবেকার (the one range calendar, with quick picks) · কী: সব / কেনা / বিক্রি / ফেরত / লোকসান / অন্যান্য
//   - বিক্রি দিনে মিলিয়ে (default: one line per day — "৫টা বিল · −৮ স্ট্রিপ · ৳৪০০") or প্রতিটা বিল (with bill no.)
//   - cards (কেনা · বিক্রি · লাভ · লোকসান · এখন স্টকে), core DataTable + paging, a total row, phone = cards
//   - প্রিন্ট = every filtered line (not just this page) with the record header; CSV the same
// Same numbers as the drawer and কেনা-বেচার হিসাব (medLedger.js). Not the same as স্টকের ইতিহাস (quantities only).
// Real build: GET /pharmacy/medicines/{id}/ledger?from&to&kind&group=day|bill&page

import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, ShoppingBag, TrendingUp, Wallet, AlertTriangle, Boxes } from 'lucide-react';
import { useStore } from '../../mock/store';
import { accessOf } from '../../mock/slices/session';
import { Button, ChoiceMenu, EmptyState, PageHeader, Segmented } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { fmtQty, fmtDate, digits, unitName, cx } from '../../lib/format';
import { medLedger } from './medLedger';
import { shopOf } from '../../lib/shop';
import { printTable } from '../../ui/ReportPrint';
import { rangeFor, dkey, today0, addDays, downloadCsv } from './F_engine';
import { tk } from './F_ui';
import StatCard from '../../ui/StatCard';
import DateRangePicker from '../../ui/DateRangePicker';

const P = '/pharmacy';
const QUICK = [
    { key: 'today', label: 'আজ' },
    { key: 'd7', label: '৭ দিন' },
    { key: 'this_month', label: 'এই মাস' },
    { key: 'last_month', label: 'গত মাস' },
    { key: 'm6', label: '৬ মাস' },
    { key: 'this_year', label: 'এই বছর' },
    { key: 'all', label: 'সব সময়' },
];
const KINDS = [
    { value: 'all', label: 'সব' },
    { value: 'buy', label: 'কেনা' },
    { value: 'sell', label: 'বিক্রি' },
    { value: 'return', label: 'ফেরত' },
    { value: 'loss', label: 'লোকসান' },
    { value: 'other', label: 'অন্যান্য' },
];
const isReturn = (r) => r.kind === 'move' && /ফেরত/.test(r.bn);
const kindOf = (r) => (r.kind === 'buy' ? 'buy' : r.kind === 'sell' ? 'sell' : r.loss > 0.5 ? 'loss' : isReturn(r) ? 'return' : 'other');
const enDay = (k) => new Date(`${String(k).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function rangeOf(p, from, to) {
    const t = today0();
    if (from && to) return { from, to };
    if (p === 'd7') return { from: dkey(addDays(t, -6)), to: dkey(t) };
    if (p === 'm6') return { from: dkey(addDays(t, -181)), to: dkey(t) };
    if (p === 'all') return { from: '2000-01-01', to: dkey(t) };
    return rangeFor(p || 'this_month');
}

export default function MedLedgerPage() {
    const st = useStore();
    const { L, medicines = [] } = st;
    const { id } = useParams();
    const [params, setParams] = useSearchParams();
    const m = medicines.find((x) => String(x.id) === String(id));
    const seeCost = accessOf(st).can('view_cost');
    const outlet = st.session?.outletId && st.session.outletId !== 'all' ? st.session.outletId : 'all'; // same as কেনা-বেচার হিসাব
    const p = params.get('p') || (params.get('from') ? 'custom' : 'this_month');
    const range = rangeOf(p, params.get('from'), params.get('to'));
    const [kind, setKind] = useState('all');
    const [group, setGroup] = useState('day');

    const led = useMemo(() => (m ? medLedger(st, m.id, range, { outlet }) : { rows: [], total: {} }), [st, m, range.from, range.to, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    // বিক্রি দিনে মিলিয়ে: one line per day for sales; every other line stays as it is (few, and each matters)
    const rows = useMemo(() => {
        const list = led.rows.filter((r) => kind === 'all' || kindOf(r) === kind);
        if (group !== 'day') return list;
        const out = [];
        const byDay = new Map();
        for (const r of list) {
            if (r.kind !== 'sell') {
                out.push(r);
                continue;
            }
            const d = String(r.at).slice(0, 10);
            let g = byDay.get(d);
            if (!g) {
                g = { at: `${d}T23:59:59`, kind: 'sell', bn: 'বিক্রি', qty: 0, amount: 0, profit: 0, bills: 0, day: true };
                byDay.set(d, g);
                out.push(g);
            }
            g.qty += r.qty;
            g.amount += r.amount || 0;
            g.profit += r.profit || 0;
            if (r.hist) g.hist = true;
            else g.bills += 1;
        }
        return out;
    }, [led, kind, group]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [kind, group, range.from, range.to] });

    if (!m) return <EmptyState title={L('ওষুধ পাওয়া যায়নি', 'Medicine not found')} text={L('লিংকটা পুরনো হতে পারে।', 'The link may be old.')} />;

    const t = led.total || {};
    const periodWords = p === 'custom' ? (range.from === range.to ? enDay(range.from) : `${enDay(range.from)} – ${enDay(range.to)}`) : QUICK.find((q) => q.key === p)?.label || '';
    const setPeriod = (patch) => setParams(Object.fromEntries(Object.entries(patch).filter(([, v]) => v)), { replace: true });
    const qtyText = (r) => `${r.qty > 0 ? '+' : r.qty < 0 ? '−' : ''}${fmtQty(Math.abs(r.qty), m.pack)}`;
    const whoText = (r) =>
        r.kind === 'sell'
            ? r.day
                ? [r.bills && L(`${digits(r.bills)}টা বিল`, `${r.bills} bills`), r.hist && L('দিনের মোট', 'day total')].filter(Boolean).join(' + ')
                : r.hist
                  ? L('দিনের মোট (আলাদা বিল নেই)', 'Day total (no single bills)')
                  : L(`বিল ${r.ref || ''}`, `Bill ${r.ref || ''}`)
            : [r.who && `${r.who}${r.rate ? ` · ${tk(r.rate)}/${unitName(r.unit)}` : ''}`, r.batch && `ব্যাচ ${r.batch}`, r.expiry && `মেয়াদ ${fmtDate(r.expiry)}`, !r.who && r.ref && `রেফ ${r.ref}`].filter(Boolean).join(' · ');
    const profitCell = (r) => (r.profit != null && Math.abs(r.profit) > 0.5 ? (r.profit < 0 ? <span className="text-rose-700">{L('লোকসান', 'loss')} {tk(-r.profit)}</span> : <span className="text-emerald-700">{tk(r.profit)}</span>) : r.loss > 0.5 ? <span className="text-rose-700">{L('লোকসান', 'loss')} {tk(r.loss)}</span> : <span className="text-slate-300">—</span>);
    const sum = rows.reduce((a, r) => ({ amount: a.amount + (r.kind === 'sell' ? r.amount || 0 : 0), bought: a.bought + (r.kind === 'buy' ? r.amount || 0 : 0), profit: a.profit + (r.profit || 0), loss: a.loss + (r.loss || 0) }), { amount: 0, bought: 0, profit: 0, loss: 0 });

    // print / CSV = every filtered line, not only this page
    const lines = () => rows.map((r) => [fmtDate(r.at), r.bn, whoText(r), qtyText(r), tk(r.amount || 0), r.profit != null && Math.abs(r.profit) > 0.5 ? tk(r.profit) : r.loss > 0.5 ? `লোকসান ${tk(r.loss)}` : '—']);
    const printIt = () =>
        printTable({
            title: `${m.brand} — ওষুধের খাতা`,
            period: `${periodWords}${kind !== 'all' ? ` · ${KINDS.find((k) => k.value === kind)?.label}` : ''}`,
            shop: shopOf(st)?.name,
            headers: ['তারিখ', 'কী', 'কার কাছ থেকে / বিল', 'পরিমাণ', 'টাকা', 'লাভ'],
            rows: lines(),
            totals: [['কেনা', tk(t.bought || 0)], ['বিক্রি', tk(t.sold || 0)], ['লাভ', tk(t.profit || 0)], ['লোকসান', tk(t.loss || 0)]],
            rightFrom: 3,
        });
    const csv = () => downloadCsv(`khata-${m.brand}-${range.from}-${range.to}`, [['Date', 'What', 'From / bill', 'Qty', 'Amount', 'Profit'], ...lines()]);

    return (
        <div className="space-y-4">
            <Link to={`${P}/sales-book`} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                <ArrowLeft className="h-4 w-4" /> {L('কেনা-বেচার হিসাব', 'Buy & sell book')}
            </Link>
            <PageHeader
                title={m.brand}
                en={L('ওষুধের খাতা', 'Medicine ledger')}
                subtitle={[m.strength && m.strength !== '—' && m.strength, m.company, m.generic].filter((x) => x && x !== '—').join(' · ')}
                actions={
                    seeCost && (
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={printIt} disabled={!rows.length}>
                                {L('প্রিন্ট', 'Print')}
                            </Button>
                            <Button variant="outline" onClick={csv} disabled={!rows.length} aria-label="CSV">
                                <Download className="h-4 w-4" /> CSV
                            </Button>
                        </div>
                    )
                }
            />
            {!seeCost ? (
                <EmptyState title={L('কেনা দাম আর লাভ দেখার অনুমতি নেই', 'No permission to see cost and profit')} text={L('মালিক বা ম্যানেজারকে বলুন।', 'Ask the owner or manager.')} />
            ) : (
                <>
                    {/* filters: one row */}
                    <div className="flex flex-wrap items-center gap-2">
                        <DateRangePicker
                            label={L('কবেকার', 'When')}
                            value={range}
                            quick={QUICK}
                            quickValue={p}
                            onQuick={(k) => setPeriod({ p: k })}
                            onChange={(r) => r.from && setPeriod({ p: 'custom', from: r.from, to: r.to })}
                            text={`${L('কবেকার', 'When')}: ${periodWords}`}
                            active={p !== 'this_month'}
                        />
                        <ChoiceMenu label={L('কী', 'What')} value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.value, label: k.label, count: k.value === 'all' ? led.rows.length : led.rows.filter((r) => kindOf(r) === k.value).length }))} />
                        <Segmented
                            value={group}
                            onChange={setGroup}
                            options={[
                                { value: 'day', label: L('বিক্রি দিনে মিলিয়ে', 'Sales by day') },
                                { value: 'bill', label: L('প্রতিটা বিল', 'Every bill') },
                            ]}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                        <StatCard icon={ShoppingBag} label={L('কেনা', 'Bought')} tag={L('এই সময়ে', 'this period')} value={tk(t.bought || 0)} tone="blue" sub={t.boughtQty ? fmtQty(t.boughtQty, m.pack) : ''} />
                        <StatCard icon={TrendingUp} label={L('বিক্রি', 'Sold')} tag={L('এই সময়ে', 'this period')} value={tk(t.sold || 0)} tone="brand" sub={t.soldQty ? fmtQty(t.soldQty, m.pack) : ''} />
                        <StatCard icon={Wallet} label={L('লাভ', 'Profit')} tag={L('এই সময়ে', 'this period')} value={tk(t.profit || 0)} tone="green" sub={t.sold ? L(`১০০ টাকায় ${digits(Math.round(((t.profit || 0) / t.sold) * 1000) / 10)} টাকা`, '') : ''} />
                        <StatCard icon={AlertTriangle} label={L('লোকসান', 'Loss')} tag={L('এই সময়ে', 'this period')} value={tk(t.loss || 0)} tone={t.loss > 0.5 ? 'amber' : 'slate'} sub={L('মেয়াদ / নষ্ট / গণনায় কম', 'expiry / damage / count')} />
                        <div className="col-span-2 md:col-span-1">
                            <StatCard icon={Boxes} label={L('এখন স্টকে', 'In stock now')} tag={L('আজ', 'today')} value={fmtQty(st.stockOf ? st.stockOf(m.id) : 0, m.pack)} sub={tk((st.stockOf ? st.stockOf(m.id) : 0) * (m.cost || 0))} />
                        </div>
                    </div>

                    {!rows.length ? (
                        <EmptyState compact title={L('এই সময়ে কিছু নেই', 'Nothing in this period')} text={L('অন্য সময় বা "কী: সব" বাছুন।', 'Pick another period or "All".')} />
                    ) : (
                        <DataTable
                            columns={[
                                { key: 'd', label: L('তারিখ', 'Date'), width: '120px' },
                                { key: 'k', label: L('কী', 'What'), width: '150px' },
                                { key: 'w', label: L('কার কাছ থেকে / বিল', 'From / bill'), minWidth: '240px' },
                                { key: 'q', label: L('পরিমাণ', 'Qty'), width: '150px', className: 'text-right' },
                                { key: 'a', label: L('টাকা', 'Amount'), width: '110px', className: 'text-right' },
                                { key: 'p', label: L('লাভ', 'Profit'), width: '120px', className: 'text-right' },
                            ]}
                            data={tbl.data}
                            tableClassName="w-full"
                            rowKey={(r, i) => `${r.at}-${r.kind}-${r.ref || ''}-${i}`}
                            renderBody={({ data }) => [
                                ...data.map((r, i) => (
                                    <DataTableRow key={`${r.at}-${r.kind}-${r.ref || ''}-${i}`}>
                                        <DataTableCell className="tabular-nums text-muted">{fmtDate(r.at)}</DataTableCell>
                                        <DataTableCell>
                                            <span className={cx('font-medium', r.kind === 'buy' ? 'text-sky-800' : r.loss > 0.5 ? 'text-rose-700' : '')}>{r.bn}</span>
                                        </DataTableCell>
                                        <DataTableCell className="text-xs text-muted">{whoText(r)}</DataTableCell>
                                        <DataTableCell className="text-right tabular-nums">{qtyText(r)}</DataTableCell>
                                        <DataTableCell className="text-right tabular-nums">{tk(r.amount || 0)}</DataTableCell>
                                        <DataTableCell className="text-right tabular-nums">{profitCell(r)}</DataTableCell>
                                    </DataTableRow>
                                )),
                                <tr key="__total" className="bg-slate-50 font-semibold">
                                    <td className="px-3 py-2.5 text-sm" colSpan={3}>
                                        {L(`মোট — ${digits(rows.length)}টা লাইন (সব পেজ)`, `Total — ${rows.length} lines`)}
                                    </td>
                                    <td />
                                    <td className="px-3 py-2.5 text-right text-xs font-normal text-muted">
                                        {sum.bought > 0.5 && <span className="block text-sky-800">{L('কেনা', 'bought')} {tk(sum.bought)}</span>}
                                        {sum.amount > 0.5 && <span className="block">{L('বিক্রি', 'sold')} {tk(sum.amount)}</span>}
                                    </td>
                                    <td className="px-3 py-2.5 text-right text-sm tabular-nums">
                                        <span className="text-emerald-700">{tk(sum.profit)}</span>
                                        {sum.loss > 0.5 && <span className="block text-xs text-rose-700">{L('লোকসান', 'loss')} {tk(sum.loss)}</span>}
                                    </td>
                                </tr>,
                            ]}
                            mobileCard={(r) => (
                                <div className="rounded-2xl border border-line bg-white p-3">
                                    <div className="flex items-baseline gap-2">
                                        <span className={cx('font-semibold', r.kind === 'buy' ? 'text-sky-800' : r.loss > 0.5 ? 'text-rose-700' : '')}>{r.bn}</span>
                                        <span className="text-xs text-muted">{fmtDate(r.at)}</span>
                                        <span className="ml-auto font-semibold tabular-nums">{tk(r.amount || 0)}</span>
                                    </div>
                                    <div className="mt-0.5 flex items-baseline gap-2 text-xs">
                                        <span className="min-w-0 flex-1 truncate text-muted">{whoText(r)}</span>
                                        <span className="shrink-0 tabular-nums">{qtyText(r)}</span>
                                    </div>
                                    {(r.profit != null || r.loss > 0.5) && <div className="mt-1 text-right text-xs">{profitCell(r)}</div>}
                                </div>
                            )}
                            footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} loadMore={tbl.loadMore} />}
                        />
                    )}
                    <p className="text-xs text-muted">{L('টাকার হিসাবসহ খাতা। শুধু পরিমাণ (কত এল, কত গেল) দেখতে —', 'Money ledger. For quantities only —')} <Link to={`${P}/movements?med=${m.id}`} className="text-brand-700 underline">{L('স্টকের ইতিহাস', 'Stock movements')}</Link></p>
                </>
            )}
        </div>
    );
}
