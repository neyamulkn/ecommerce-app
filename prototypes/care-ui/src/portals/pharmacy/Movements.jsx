// Stock Movements ledger — every in/out with type, reference, batch and time.
// Stock is never edited directly; this list explains every number in Stock.
// One filter bar / table / pagination (core DataTable* — docs/cross/tables-filters.md).

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History, ArrowDownLeft, ArrowUpRight, Download, Printer } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, PageHeader, Stat, EmptyState } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { fmtQty, fmtNum, fmtDate, fmtTime, cx } from '../../lib/format';
import { stockWord } from './P2_shared';
import { printTable, ymOf, monthName } from '../../ui/ReportPrint';
import { shopOf } from '../../lib/shop';

const TONE = { Sale: 'brand', Purchase: 'green', 'Goods Receive': 'green', Adjustment: 'amber', 'Purchase Return': 'violet', 'Expiry Claim': 'red', 'Transfer Out': 'blue', 'Transfer In': 'blue', 'Sales Return': 'green', 'Sale Return': 'green', Opening: 'green', 'Opening Stock': 'green', Quarantine: 'red', 'Quarantine Release': 'green', 'Return Challan': 'violet', 'Network Sale': 'brand', Void: 'amber' };
const EMPTY = { search: '', med: '', type: '', dir: '', period: '', from: '', from_end: '' };
const today = () => new Date().toISOString().slice(0, 10);

export default function Movements() {
    const store = useStore();
    const { movements, stk_movementHistory = [], medicines, notify, lang } = store;
    const [params] = useSearchParams();
    // ?med= — opened from a medicine's ইতিহাস tab ("টেবিলে পুরো খাতা দেখুন") → only that medicine
    const [filters, setFilters] = useState({ ...EMPTY, med: params.get('med') || '' });

    const all = useMemo(() => [...movements, ...stk_movementHistory].sort((a, b) => b.at.localeCompare(a.at)), [movements, stk_movementHistory]);
    const types = [...new Set(all.map((m) => m.type))];
    const q = filters.search.toLowerCase();
    // তারিখ — so a day / month can be printed and filed (owner 2026-11-24)
    const { period } = filters;
    const inPeriod = (iso) => {
        const d = String(iso).slice(0, 10);
        if (period === 'today') return d === today();
        if (period === '7') return d >= new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
        if (period === 'this_month') return d.slice(0, 7) === ymOf(0);
        if (period === 'last_month') return d.slice(0, 7) === ymOf(-1);
        if (period === 'custom') return (!filters.from || d >= filters.from) && (!filters.from_end || d <= filters.from_end);
        return true;
    };
    const rows = all.filter(
        (m) =>
            inPeriod(m.at) &&
            (!filters.med || m.medicineId === Number(filters.med)) &&
            (!filters.type || m.type === filters.type) &&
            (!filters.dir || (filters.dir === 'in' ? m.qty > 0 : m.qty < 0)) &&
            (!q || `${m.ref} ${m.batch}`.toLowerCase().includes(q)),
    );
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [filters] });
    const med = (id) => medicines.find((m) => m.id === id);
    const qtyText = (m) => {
        const md = med(m.medicineId);
        return `${m.qty > 0 ? '+' : '−'}${md ? fmtQty(Math.abs(m.qty), md.pack) : fmtNum(Math.abs(m.qty))}`;
    };
    const w = (v) => stockWord(v, lang);
    const periodText =
        period === 'today' ? `আজ (${fmtDate(new Date().toISOString())})` : period === '7' ? 'গত ৭ দিন' : period === 'this_month' ? `এই মাস (${monthName(0)})` : period === 'last_month' ? `গত মাস (${monthName(-1)})` : period === 'custom' ? `${filters.from ? fmtDate(filters.from) : 'শুরু'} – ${filters.from_end ? fmtDate(filters.from_end) : 'আজ'}` : 'সব সময়';
    const printIt = () =>
        printTable({
            title: filters.med ? `স্টকের ইতিহাস — ${med(Number(filters.med))?.brand || ''}` : 'স্টকের ইতিহাস',
            period: periodText + (filters.type ? ` · ${w(filters.type)}` : ''),
            shop: shopOf(store)?.name,
            headers: ['তারিখ', 'ওষুধ', 'ধরন', 'রেফারেন্স', 'ব্যাচ', 'পরিমাণ'],
            rows: rows.map((m) => [`${fmtDate(m.at)} ${fmtTime(m.at)}`, med(m.medicineId)?.brand || '', w(m.type), m.ref || '', m.batch || '', qtyText(m)]),
            totals: [['লাইন', fmtNum(rows.length)], ['এসেছে', `${fmtNum(rows.filter((r) => r.qty > 0).length)}টা`], ['গেছে', `${fmtNum(rows.filter((r) => r.qty < 0).length)}টা`]],
            rightFrom: 5,
        });

    return (
        <div>
            <PageHeader
                title="স্টকের ইতিহাস"
                en="Stock Movements"
                subtitle="স্টকের প্রতিটি বদলের খাতা — বিক্রি, কেনা, ফেরত, স্টক ঠিক করা, ট্রান্সফার।"
                actions={
                    <>
                    <Button variant="outline" onClick={printIt}>
                        <Printer className="h-4 w-4" /> প্রিন্ট
                    </Button>
                    <Button variant="outline" onClick={() => notify(`${fmtNum(rows.length)} লাইন এক্সেল ফাইলে নামানো হবে (আসল অ্যাপে)`)}>
                        <Download className="h-4 w-4" /> এক্সপোর্ট
                    </Button>
                    </>
                }
            />
            <div className="mb-3 grid grid-cols-3 gap-3">
                <Stat label="লাইন" value={fmtNum(rows.length)} />
                <Stat label="এসেছে" value={fmtNum(rows.filter((r) => r.qty > 0).length)} tone="green" icon={ArrowDownLeft} />
                <Stat label="গেছে" value={fmtNum(rows.filter((r) => r.qty < 0).length)} tone="red" icon={ArrowUpRight} />
            </div>
            <DataTableFilters
                variant="dropdown"
                title="স্টকের বদল"
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={filters}
                setFilters={setFilters}
                onReset={() => setFilters(EMPTY)}
                fields={[
                    { name: 'search', type: 'search', label: 'খুঁজুন', placeholder: 'রেফারেন্স / ব্যাচ নম্বর' },
                    { name: 'med', type: 'select', label: 'ওষুধ', placeholder: 'সব ওষুধ', options: medicines.map((m) => ({ value: String(m.id), label: m.brand })) },
                    { name: 'period', type: 'select', showInToolbar: true, label: 'তারিখ', placeholder: 'সব সময়', options: [{ value: 'today', label: 'আজ' }, { value: '7', label: 'গত ৭ দিন' }, { value: 'this_month', label: 'এই মাস' }, { value: 'last_month', label: 'গত মাস' }, { value: 'custom', label: 'তারিখ বাছুন' }] },
                    ...(period === 'custom' ? [{ name: 'from', type: 'date-range', label: 'কবে থেকে কবে' }] : []),
                    { name: 'type', type: 'select', showInToolbar: true, label: 'ধরন', placeholder: 'সব ধরন', options: types.map((t) => ({ value: t, label: w(t) })) },
                    { name: 'dir', type: 'select', label: 'এসেছে / গেছে', placeholder: 'দুটোই', options: [{ value: 'in', label: 'এসেছে (+)' }, { value: 'out', label: 'গেছে (−)' }] },
                ]}
            />

            {!all.length ? (
                <EmptyState icon={History} title="স্টকের কোনো হিসাব নেই" text="বিক্রি, কেনা বা স্টক ঠিক করলে এখানে লাইন আসবে।" />
            ) : (
                <DataTable
                    columns={[
                        { label: 'সময়', width: '150px' },
                        { label: 'ওষুধ', width: '170px' },
                        { label: 'ধরন', width: '200px' },
                        { label: 'রেফারেন্স', width: '130px' },
                        { label: 'ব্যাচ', width: '110px' },
                        { label: 'পরিমাণ', width: '140px', className: 'text-right' },
                    ]}
                    data={tbl.data}
                    rowKey={(m, i) => `${m.id}-${i}`}
                    notFoundMessage='কিছু পাওয়া যায়নি — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।'
                    renderRow={(m, i) => (
                        <DataTableRow key={`${m.id}-${i}`}>
                            <DataTableCell className="text-xs text-muted">
                                {fmtDate(m.at)} {fmtTime(m.at)}
                            </DataTableCell>
                            <DataTableCell truncate className="font-medium">{med(m.medicineId)?.brand}</DataTableCell>
                            <DataTableCell>
                                <Badge tone={TONE[m.type] || 'slate'}>{w(m.type)}</Badge>
                                {m.reason && <span className="ml-1 text-xs text-muted">{w(m.reason)}</span>}
                            </DataTableCell>
                            <DataTableCell truncate>{m.ref}</DataTableCell>
                            <DataTableCell truncate>{m.batch}</DataTableCell>
                            <DataTableCell className={cx('text-right font-semibold tabular-nums', m.qty > 0 ? 'text-emerald-700' : 'text-rose-700')}>{qtyText(m)}</DataTableCell>
                        </DataTableRow>
                    )}
                    mobileCard={(m) => (
                        <Card className="flex items-start gap-3 p-3">
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">{med(m.medicineId)?.brand}</div>
                                <div className="text-xs text-muted">
                                    {m.ref} · ব্যাচ {m.batch} · {fmtDate(m.at)} {fmtTime(m.at)}
                                </div>
                                <Badge tone={TONE[m.type] || 'slate'} className="mt-1">
                                    {w(m.type)}
                                    {m.reason ? ` · ${w(m.reason)}` : ''}
                                </Badge>
                            </div>
                            <div className={cx('text-right text-sm font-semibold tabular-nums', m.qty > 0 ? 'text-emerald-700' : 'text-rose-700')}>{qtyText(m)}</div>
                        </Card>
                    )}
                    footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                />
            )}
        </div>
    );
}
