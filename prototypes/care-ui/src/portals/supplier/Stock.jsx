// গুদামের স্টক — the distributor's stock register without paper: what is in the godown (batch + expiry),
// what is running low, what expires soon, stock-in from the company depot, and a quick fix for damage / count.
// Dispatch and memos take stock out by themselves (FEFO), so nobody writes "বের হলো" by hand.

import { useMemo, useState } from 'react';
import { PackagePlus, AlertTriangle, CalendarClock, Boxes } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, Drawer, EmptyState, Input, PageHeader, Stat } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';
import { taka, fmtQty, fmtNum, fmtDate, daysUntil, cx } from '../../lib/format';
import { supStockOf, isLowStock } from '../../mock/slices/supplierTrade';
import { useTab } from '../admin/common';
import { Link, useSearchParams } from 'react-router-dom';
import { RecallDrawer, RecallList } from './Recall';
import StockIn from './StockIn';

// the Bangla reason is saved on the stock move; en = button label only
const REASONS = ['ভাঙা / নষ্ট', 'মেয়াদ শেষ', 'গুনে কম', 'গুনে বেশি'];
const REASON_EN = { 'ভাঙা / নষ্ট': 'Broken / damaged', 'মেয়াদ শেষ': 'Expired', 'গুনে কম': 'Counted less', 'গুনে বেশি': 'Counted more' };

export default function SupplierStock() {
    const s = useStore();
    const { sup_catalog, sup_stock = [], medicineById, sup_profile, L } = s;
    const [tab, setTab] = useTab('all');
    // ?in=1 (home task "দোকান চেয়েছে, গুদামে নেই") opens "মাল তুলুন" straight away
    const [params, setParams] = useSearchParams();
    const [adding, setAdding] = useState(params.get('in') === '1');
    const [fixing, setFixing] = useState(null); // batch id
    const [recall, setRecall] = useState(null); // { medicineId, batch }

    const rows = useMemo(
        () =>
            sup_catalog
                .map((c) => {
                    const m = medicineById(c.medicineId);
                    const batches = sup_stock.filter((b) => b.medicineId === c.medicineId && b.qty > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
                    const soon = batches.filter((b) => daysUntil(b.expiry) <= 90);
                    return { c, m, batches, qty: supStockOf(sup_stock, c.medicineId), low: m && isLowStock(sup_stock, m), soon, value: batches.reduce((a, b) => a + b.qty * b.cost, 0) };
                })
                .filter((r) => r.m),
        [sup_catalog, sup_stock, medicineById],
    );
    const SF0 = { search: '', company: '' };
    const [sf, setSf] = useState(SF0);
    const [openMed, setOpenMed] = useState(null);
    const filtered = rows
        .filter((r) => (tab === 'low' ? r.low : tab === 'soon' ? r.soon.length : true))
        .filter((r) => !sf.company || r.m.company === sf.company)
        .filter((r) => !sf.search.trim() || `${r.m.brand} ${r.m.generic} ${r.batches.map((b) => b.batch).join(' ')}`.toLowerCase().includes(sf.search.trim().toLowerCase()));
    const stbl = useLocalTable(filtered, { perPage: 25, resetOn: [sf, tab] });
    const openRow = rows.find((r) => r.c.id === openMed);
    const value = rows.reduce((a, r) => a + r.value, 0);
    // one medicine with its batches (ঠিক করুন / রিকল per batch) — the phone card and the table's drawer
    const card = ({ c, m, batches, qty, low }) => (
        <Card key={c.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="font-semibold">{m.brand}</div>
                    <div className="text-xs text-muted">{m.generic} · {m.company}</div>
                </div>
                <div className="text-right">
                    <div className={cx('font-semibold tabular-nums', !qty ? 'text-rose-600' : low ? 'text-amber-700' : '')}>{qty ? fmtQty(qty, m.pack) : L('নেই', 'None')}</div>
                    {/* was only a label ("কোম্পানিতে অর্ডার দিন") with nothing to press → the stock-in with this line ready */}
                    {low && (
                        <button type="button" onClick={() => setAdding({ medicineId: m.id })} className="mt-1 inline-flex min-h-9 items-center gap-1 rounded-full bg-amber-50 px-3 text-xs font-medium text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100">
                            {L('কম — মাল এলে তুলুন', 'Low — stock in when it comes')}
                        </button>
                    )}
                </div>
            </div>
            {batches.length > 0 && (
                <ul className="mt-3 divide-y divide-line rounded-xl bg-slate-50 px-3 text-sm">
                    {batches.map((b) => {
                        const d = daysUntil(b.expiry);
                        return (
                            <li key={b.id} className="py-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span>{L('ব্যাচ', 'Batch')} {b.batch} · <span className={cx(d <= 90 && 'font-medium text-rose-600')}>{L('মেয়াদ', 'Exp')} {fmtDate(b.expiry)}{d <= 90 ? L(` (${fmtNum(d)} দিন)`, ` (${fmtNum(d)} days)`) : ''}</span></span>
                                    <span className="flex items-center gap-1">
                                        <b className="tabular-nums">{fmtQty(b.qty, m.pack)}</b>
                                        {b.recalled ? <Badge tone="red">{L('রিকল', 'Recalled')}</Badge> : (
                                            <>
                                                <button type="button" onClick={() => setFixing(fixing === b.id ? null : b.id)} className="min-h-11 rounded-lg px-2 text-xs text-brand-700 hover:bg-white">{L('ঠিক করুন', 'Fix')}</button>
                                                <button type="button" onClick={() => setRecall({ medicineId: b.medicineId, batch: b.batch })} className="min-h-11 rounded-lg px-2 text-xs text-rose-700 hover:bg-white">{L('রিকল', 'Recall')}</button>
                                            </>
                                        )}
                                    </span>
                                </div>
                                {d <= 90 && !b.recalled && (
                                    <Link to="/supplier/deals?tab=deals" className="mt-1 inline-flex min-h-9 items-center text-xs font-medium text-amber-800 underline">{L('মেয়াদ কাছে — দোকানে অফার দিয়ে আগে বিক্রি করুন', 'Near expiry — sell first with a shop offer')}</Link>
                                )}
                                {fixing === b.id && <FixRow b={b} m={m} onDone={() => setFixing(null)} />}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Card>
    );

    return (
        <div>
            <PageHeader
                title="গুদামের স্টক"
                en="Warehouse stock"
                subtitle={L('মাল পাঠালে বা মেমো দিলে স্টক নিজে থেকে কমে — আগে যেটার মেয়াদ শেষ, সেটা আগে যায়', 'Stock drops by itself when goods are sent or a memo is given — earliest expiry goes first')}
                primary={{ label: L('মাল তুলুন', 'Stock in'), icon: PackagePlus, onClick: () => setAdding(true) }}
                actions={<Button variant="outline" onClick={() => setRecall({})}>{L('ব্যাচ রিকল', 'Batch recall')}</Button>}
            />
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('মোট ওষুধ', 'Total medicines')} value={fmtNum(rows.filter((r) => r.qty).length)} icon={Boxes} />
                <Stat label={L('স্টকের দাম (কেনা দামে)', 'Stock value (at cost)')} value={taka(Math.round(value))} tone="brand" />
                <Stat label={L('কম আছে', 'Low')} value={fmtNum(rows.filter((r) => r.low).length)} tone="amber" icon={AlertTriangle} />
                <Stat label={L('৯০ দিনে মেয়াদ শেষ', 'Expiring in 90 days')} value={fmtNum(rows.reduce((a, r) => a + r.soon.length, 0))} tone="red" icon={CalendarClock} />
            </div>
            <RecallList />
            <RecallDrawer key={recall ? `${recall.medicineId}-${recall.batch}` : 'x'} open={!!recall} onClose={() => setRecall(null)} medicineId={recall?.medicineId} batch={recall?.batch} />
            <ChipTabs value={tab} onChange={setTab} items={[{ value: 'all', label: L('সব', 'All') }, { value: 'low', label: L('কম আছে', 'Low'), count: fmtNum(rows.filter((r) => r.low).length) }, { value: 'soon', label: L('মেয়াদ কাছে', 'Near expiry'), count: fmtNum(rows.filter((r) => r.soon.length).length) }]} />

            {/* the same card header + full-width table + paging + row actions as every list; "দেখুন" = the batches
                (with ঠিক করুন / রিকল) in a drawer, phones keep the card */}
            <DataTableFilters
                variant="dropdown"
                title={L('ওষুধের স্টক', 'Medicine stock')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={sf}
                setFilters={setSf}
                onReset={() => setSf(SF0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / জেনেরিক / ব্যাচ', 'Medicine / generic / batch') },
                    { name: 'company', type: 'select', showInToolbar: true, label: L('কোম্পানি', 'Company'), placeholder: L('সব কোম্পানি', 'All companies'), options: [...new Set(rows.map((r) => r.m.company))].map((x) => ({ value: x, label: x })) },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('ওষুধ', 'Medicine'), width: '240px' },
                    { label: L('স্টক', 'Stock'), width: '170px' },
                    { label: L('ব্যাচ', 'Batches'), width: '90px' },
                    { label: L('আগে মেয়াদ শেষ', 'Earliest expiry'), width: '150px' },
                    { label: L('স্টকের দাম', 'Stock value'), width: '120px', className: 'text-right' },
                    { label: L('কাজ', 'Actions'), width: '110px', className: 'text-right' },
                ]}
                data={stbl.data}
                rowKey={(r) => r.c.id}
                notFoundMessage={L('এই লিস্টে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing in this list — change the filters above.')}
                renderRow={(r) => {
                    const first = r.batches[0];
                    const d = first ? daysUntil(first.expiry) : null;
                    return (
                        <DataTableRow key={r.c.id} className="cursor-pointer" onClick={() => setOpenMed(r.c.id)}>
                            <DataTableCell>
                                <div className="truncate font-medium">{r.m.brand}</div>
                                <div className="truncate text-xs text-muted">{r.m.generic} · {r.m.company}</div>
                            </DataTableCell>
                            <DataTableCell>
                                <span className={cx('font-semibold tabular-nums', !r.qty ? 'text-rose-600' : r.low ? 'text-amber-700' : '')}>{r.qty ? fmtQty(r.qty, r.m.pack) : L('নেই', 'None')}</span>
                                {r.low && <div><Badge tone="amber">{L('কম', 'Low')}</Badge></div>}
                            </DataTableCell>
                            <DataTableCell>{L(`${fmtNum(r.batches.length)}টা`, fmtNum(r.batches.length))}</DataTableCell>
                            <DataTableCell className={cx('text-xs', d != null && d <= 90 && 'font-medium text-rose-600')}>{first ? `${fmtDate(first.expiry)}${d <= 90 ? L(` (${fmtNum(Math.max(0, d))} দিন)`, ` (${fmtNum(Math.max(0, d))} days)`) : ''}` : '—'}</DataTableCell>
                            <DataTableCell className="text-right tabular-nums">{taka(Math.round(r.value))}</DataTableCell>
                            <DataTableCell>
                                <RowActions onView={() => setOpenMed(r.c.id)} />
                            </DataTableCell>
                        </DataTableRow>
                    );
                }}
                footer={<DataTablePagination type={stbl.type} meta={stbl.meta} page={stbl.page} setPage={stbl.setPage} perPage={stbl.perPage} onPerPageChange={stbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={stbl.loadMore} />}
                mobileCard={(r) => card(r)}
            />
            <Drawer open={!!openRow} onClose={() => setOpenMed(null)} title={openRow?.m.brand} subtitle={openRow ? `${openRow.m.generic} · ${openRow.m.company}` : ''} wide>
                {openRow && card(openRow)}
            </Drawer>
            <StockIn
                open={!!adding}
                onClose={() => {
                    setAdding(false);
                    if (params.get('in')) setParams((p) => (p.delete('in'), p), { replace: true }); // do not reopen on "back"
                }}
                // a single product added from the catalog (e.g. a short-list Monas from ACME) brings its company too
                companies={[...new Set([...(sup_profile.companies || []), ...sup_catalog.map((c) => medicineById(c.medicineId)?.company).filter(Boolean)])]}
                preset={typeof adding === 'object' ? adding : null} />
        </div>
    );
}

/** − / + a few units with a reason (damage, expired, count). */
function FixRow({ b, m, onDone }) {
    const { sup_adjustStock, L } = useStore();
    const unit = m.pack[0];
    const [qty, setQty] = useState('');
    const [reason, setReason] = useState(REASONS[0]);
    const sign = reason === 'গুনে বেশি' ? 1 : -1;
    return (
        <div className="mt-2 space-y-2 rounded-xl bg-white p-2 ring-1 ring-line">
            <div className="flex flex-wrap gap-1.5">
                {REASONS.map((r) => (
                    <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={cx('min-h-11 rounded-full px-3 text-xs ring-1', reason === r ? 'bg-ink text-white ring-ink' : 'ring-line')}>{L(r, REASON_EN[r])}</button>
                ))}
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2">
                <Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} placeholder={L(`কত ${unit.unit === 'Box' ? 'বক্স' : unit.unit}`, `How many ${unit.unit}`)} />
                <Button disabled={!(parseFloat(qty) > 0)} onClick={() => { sup_adjustStock(b.id, sign * Math.round(parseFloat(qty) * unit.base), reason); onDone(); }}>{L('সেভ', 'Save')}</Button>
            </div>
        </div>
    );
}
