// Held sales — carts parked at the counter (customer + discount kept). Resume sends them back to POS.
// Same list layout as every list (docs/cross/tables-filters.md): card header filters, full-width table, paging,
// row actions (RowActions): "আবার খুলুন" first, "মুছুন" beside it (a held cart is not a sale yet — deleting is fine).

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Play, Trash2, ShoppingCart } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, EmptyState, PageHeader, StatusBadge, confirmAsk } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';
import { taka, fmtTime, fmtDate, fmtQty, isToday, pct, digits } from '../../lib/format';

const HOLD_MAP = { hold: { bn: 'হোল্ড', en: 'Held', tone: 'amber' } };

export default function HeldSales() {
    const { sales_held, customers, medicineById, resumeHeldSale, deleteHeldSale, L } = useStore();
    const navigate = useNavigate();
    const name = (id) => (id ? customers.find((c) => c.id === id)?.name : null) ?? L('সাধারণ কাস্টমার', 'Walk-in');
    const when = (iso) => (isToday(iso) ? `${L('আজ', 'Today')} ${fmtTime(iso)}` : fmtDate(iso));
    const medsOf = (h) => h.lines.map((l) => `${medicineById(l.medicineId)?.brand || '?'} ${fmtQty(l.qty, l.unit)}`).join(', ');

    const resume = (id) => {
        resumeHeldSale(id);
        navigate('/pharmacy/pos');
    };
    const remove = async (id) => {
        if (await confirmAsk({ title: L('হোল্ড করা বিল মুছবেন?', 'Delete held bill?'), body: L('এই কার্ট আর ফেরত আনা যাবে না।', 'This cart cannot be restored.'), confirmText: L('হ্যাঁ, মুছুন', 'Yes, delete'), tone: 'danger' }))
            deleteHeldSale(id);
    };

    const F0 = { search: '', cashier: '' };
    const [f, setF] = useState(F0);
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return sales_held.filter((h) => !f.cashier || h.cashier === f.cashier).filter((h) => !q || `${h.id} ${name(h.customerId)} ${medsOf(h)} ${h.note || ''}`.toLowerCase().includes(q));
    }, [sales_held, f]); // eslint-disable-line react-hooks/exhaustive-deps
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f] });
    const actions = (h) => <RowActions onView={() => resume(h.id)} viewLabel={L('আবার খুলুন', 'Resume')} viewIcon={Play} items={[{ key: 'del', icon: Trash2, label: L('মুছুন', 'Delete'), danger: true, onSelect: () => remove(h.id) }]} />;
    const disc = (h) =>
        h.discount?.value > 0 && (
            <Badge tone="amber">
                {L('ছাড়', 'Discount')} {h.discount.mode === 'pct' ? digits(pct(h.discount.value)) : h.discount.mode === 'amt' ? taka(h.discount.value) : `${L('মোট', 'Final')} ${taka(h.discount.value)}`}
            </Badge>
        );

    return (
        <div>
            <PageHeader
                title="হোল্ড করা বিক্রি"
                en="Held sales"
                subtitle={L('কাউন্টারে রেখে দেওয়া বিল — স্টক এখনো কাটেনি। "আবার খুলুন" চাপলে বিক্রির পাতায় খুলবে।', 'Parked carts — stock not deducted until completed')}
                actions={
                    <Button variant="outline" onClick={() => navigate('/pharmacy/pos')}>
                        <ShoppingCart className="h-4 w-4" /> {L('বিক্রির পাতা', 'POS')}
                    </Button>
                }
            />
            {sales_held.length === 0 ? (
                <EmptyState icon={Clock} title={L('কোনো হোল্ড করা বিল নেই', 'No held sales')} text={L('বিক্রির পাতায় "হোল্ড" চাপলে বিলটি এখানে জমা থাকবে।', 'Use Hold in POS to park a cart here.')} actionLabel={L('নতুন বিক্রি', 'New sale')} to="/pharmacy/pos" />
            ) : (
                <>
                    <DataTableFilters
                        variant="dropdown"
                        title={L('হোল্ড করা বিল', 'Held bills')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={f}
                        setFilters={setF}
                        onReset={() => setF(F0)}
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('কাস্টমার / ওষুধ / নোট', 'Customer / medicine / note') },
                            { name: 'cashier', type: 'select', showInToolbar: true, label: L('কে রেখেছেন', 'Held by'), placeholder: L('সবাই', 'Everyone'), options: [...new Set(sales_held.map((h) => h.cashier).filter(Boolean))].map((c) => ({ value: c, label: c })) },
                        ]}
                    />
                    <DataTable
                        columns={[
                            { label: L('বিল', 'Bill'), width: '150px' },
                            { label: L('কাস্টমার', 'Customer'), width: '170px' },
                            { label: L('কবে · কে', 'When · who'), width: '160px' },
                            { label: L('ওষুধ', 'Medicines'), width: '280px' },
                            { label: L('মোট', 'Total'), width: '100px', className: 'text-right' },
                            { label: L('কাজ', 'Actions'), width: '190px', className: 'text-right' },
                        ]}
                        data={tbl.data}
                        rowKey={(h) => h.id}
                        notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing matches')}
                        renderRow={(h) => (
                            <DataTableRow key={h.id}>
                                <DataTableCell>
                                    <div className="font-medium">{h.id}</div>
                                    <span className="mt-0.5 flex flex-wrap gap-1">
                                        <StatusBadge status="hold" map={HOLD_MAP} />
                                        {h.rxId && <Badge tone="violet">{L('প্রেসক্রিপশন', 'Rx')}</Badge>}
                                        {disc(h)}
                                    </span>
                                </DataTableCell>
                                <DataTableCell truncate>{name(h.customerId)}</DataTableCell>
                                <DataTableCell className="text-xs text-muted">
                                    {when(h.at)} · {h.cashier}
                                    {h.note && <div className="truncate">“{h.note}”</div>}
                                </DataTableCell>
                                <DataTableCell truncate className="text-xs">{medsOf(h)}</DataTableCell>
                                <DataTableCell className="text-right font-semibold tabular-nums">{taka(h.total)}</DataTableCell>
                                <DataTableCell>{actions(h)}</DataTableCell>
                            </DataTableRow>
                        )}
                        mobileCard={(h) => (
                            <Card className="p-3.5">
                                <div className="flex items-start gap-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2 font-medium">
                                            <span className="min-w-0 truncate">
                                                {h.id} · {name(h.customerId)}
                                            </span>
                                            {disc(h)}
                                        </div>
                                        <div className="text-xs text-muted">
                                            {when(h.at)} · {h.cashier}
                                            {h.note && ` · ${h.note}`}
                                        </div>
                                        <div className="mt-1.5 text-sm text-slate-700">{medsOf(h)}</div>
                                    </div>
                                    <b className="tabular-nums">{taka(h.total)}</b>
                                </div>
                                <div className="mt-3 flex gap-2">
                                    <Button className="flex-1" onClick={() => resume(h.id)}>
                                        <Play className="h-4 w-4" /> {L('আবার খুলুন', 'Resume')}
                                    </Button>
                                    <Button variant="outline" className="text-rose-600" onClick={() => remove(h.id)}>
                                        <Trash2 className="h-4 w-4" /> {L('মুছুন', 'Delete')}
                                    </Button>
                                </div>
                            </Card>
                        )}
                        footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                    />
                </>
            )}
        </div>
    );
}
