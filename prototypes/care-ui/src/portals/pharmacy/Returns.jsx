// ফেরতের খাতা + বিক্রি বন্ধ — two tabs of বিক্রির খাতা (Sales.jsx passes `tab`).
// Taking a return / exchange is NOT here any more: it is one drawer (returns/ReturnDrawer.jsx) opened from the bill,
// the header button, POS or the home tile (owner 2026-11-27: "page or drawer — whichever is easiest").
// A row opens that return's own drawer (what, why, who, money, stock, the original bill).
// Good condition went back to sellable stock (movement 'Sales Return'); damaged/expired sits in "বিক্রি বন্ধ".

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Undo2, PackageX, ShieldAlert, ReceiptText, Printer } from 'lucide-react';
import { useStore } from '../../mock/store';
import { RETURN_REASONS } from '../../mock/slices/pharmacySales';
import { Badge, Button, Card, EmptyState, StatusBadge, LinkButton, DetailDrawer } from '../../ui/kit';
import { taka, fmtDate, fmtTime, fmtQty, isToday, cx } from '../../lib/format';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';

const Q_MAP = {
    held: { bn: 'বিক্রি বন্ধ', en: 'Quarantined', tone: 'amber' },
    supplier: { bn: 'সাপ্লায়ারকে ফেরত', en: 'To supplier', tone: 'blue' },
    disposed: { bn: 'নষ্ট করা হয়েছে', en: 'Disposed', tone: 'slate' },
    good: { bn: 'স্টকে ফিরেছে', en: 'Back in stock', tone: 'green' },
    bad: { bn: 'বিক্রি বন্ধ', en: 'Quarantined', tone: 'red' },
};
const REFUND_BN = { cash: ['ক্যাশ', 'Cash'], due: ['বাকি থেকে বাদ', 'Due adjusted'], exchange: ['বদল', 'Exchange'] };

/** tab: 'list' | 'quarantine' · onNew = open the return drawer · onBill(id) = open that bill's drawer · onPrint(id) = its slip */
export default function Returns({ tab = 'list', onNew, onBill, onPrint }) {
    const store = useStore();
    const { sales_returns, sales_quarantine, medicineById, customers, setQuarantineStatus, notify, L } = store;
    const navigate = useNavigate();
    const [openId, setOpenId] = useState(null);

    const name = (id) => (id ? customers.find((c) => c.id === id)?.name : null) ?? L('সাধারণ কাস্টমার', 'Walk-in');
    const when = (iso) => (isToday(iso) ? `${L('আজ', 'Today')} ${fmtTime(iso)}` : fmtDate(iso));
    const reasonOf = (r) => {
        const rr = RETURN_REASONS.find((x) => x.value === r.reason);
        return rr ? L(rr.bn, rr.en) : r.reason;
    };
    const medLine = (l) => {
        const m = medicineById(l.medicineId);
        return m ? `${m.brand} ${fmtQty(l.baseQty, m.pack)}` : '';
    };
    const medsOf = (r) => r.lines.map(medLine).join(', ');
    // how the money went, in one short line: "ক্যাশ" · "বাকি থেকে কাটা ৳৪০" · "বদল"
    const moneyOf = (r) => (r.dueCut > 0 ? L(`বাকি থেকে কাটা ${taka(r.dueCut)}`, `off due ${taka(r.dueCut)}`) : L(...(REFUND_BN[r.refund] || [r.refund, r.refund])));

    const LF0 = { search: '', refund: '', reason: '', cond: '' };
    const [lf, setLf] = useState(LF0);
    const lrows = useMemo(() => {
        const q = lf.search.trim().toLowerCase();
        return sales_returns
            .filter((r) => !lf.refund || r.refund === lf.refund)
            .filter((r) => !lf.reason || r.reason === lf.reason)
            .filter((r) => !lf.cond || (lf.cond === 'good' ? r.condition === 'good' : r.condition !== 'good'))
            .filter((r) => !q || `${r.id} ${r.invoiceId || ''} ${name(r.customerId)} ${medsOf(r)}`.toLowerCase().includes(q));
    }, [sales_returns, lf]); // eslint-disable-line react-hooks/exhaustive-deps
    const ltbl = useLocalTable(lrows, { perPage: 25, resetOn: [lf] });
    const ret = sales_returns.find((r) => r.id === openId);

    if (tab === 'quarantine')
        return (
            <div className="space-y-2">
                <Card className="flex items-start gap-2 bg-amber-50 p-3 text-xs text-amber-900">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> {L('বিক্রি বন্ধ রাখা ওষুধ বিক্রির স্টকে গোনা হয় না। সাপ্লায়ারকে ফেরত দিন (মেয়াদ দাবি) বা কারণ লিখে নষ্ট করুন।', 'Quarantined stock is not counted as sellable. Return to supplier (expiry claim) or dispose with a reason.')}
                </Card>
                {!sales_quarantine.length && <EmptyState icon={PackageX} title={L('বিক্রি বন্ধ রাখা কিছু নেই', 'Quarantine is empty')} text={L('নষ্ট বা মেয়াদ শেষ ফেরত এলে এখানে জমা থাকবে।', 'Damaged or expired returns land here.')} />}
                {sales_quarantine.map((x) => {
                    const m = medicineById(x.medicineId);
                    return (
                        <Card key={x.id} className="p-3.5 text-sm">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-medium">{m?.brand || '—'}</div>
                                    <div className="text-xs text-muted">
                                        {x.id} · {L('ব্যাচ', 'Batch')} {x.batch} · {m ? fmtQty(x.baseQty, m.pack) : fmtQty(x.baseQty)} · {x.reason === 'expired' ? L('মেয়াদ শেষ', 'Expired') : L('নষ্ট', 'Damaged')} · {x.ref}
                                    </div>
                                </div>
                                <StatusBadge status={x.status} map={Q_MAP} />
                            </div>
                            {x.status === 'held' && (
                                <div className="mt-2 flex gap-2">
                                    <Button variant="outline" className="flex-1" onClick={() => setQuarantineStatus(x.id, 'supplier')}>
                                        {L('সাপ্লায়ারকে ফেরত', 'Return to supplier')}
                                    </Button>
                                    <Button variant="ghost" className="flex-1" onClick={() => setQuarantineStatus(x.id, 'disposed')}>
                                        {L('নষ্ট করুন', 'Dispose')}
                                    </Button>
                                </div>
                            )}
                            {x.status === 'supplier' && (
                                <LinkButton arrow className="mt-1" onClick={() => (navigate('/pharmacy/expiry-claims'), notify(L('মেয়াদ দাবি পাতায় সাপ্লায়ার ফেরত শেষ করুন', 'Finish the supplier return on the expiry claims screen'), 'info'))}>
                                    {L('মেয়াদ দাবি খুলুন', 'Open expiry claim')}
                                </LinkButton>
                            )}
                        </Card>
                    );
                })}
            </div>
        );

    return (
        <div>
            {!sales_returns.length ? (
                <EmptyState icon={Undo2} title={L('এখনো কোনো ফেরত নেই', 'No returns yet')} text={L('কোনো কাস্টমার ওষুধ ফেরত দিলে এখানে দেখাবে।', 'Customer returns will show here.')} actionLabel={onNew ? L('ফেরত নিন', 'Take a return') : undefined} onAction={onNew} />
            ) : (
                <>
                    <DataTableFilters
                        variant="dropdown"
                        title={L('ফেরতের খাতা', 'Returns')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={lf}
                        setFilters={setLf}
                        onReset={() => setLf(LF0)}
                        // one row of chips per screen (owner rule): the money kind is a dropdown inside "ফিল্টার", not a chip row
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ফেরত / বিল নং, কাস্টমার, ওষুধ', 'Return / bill, customer, medicine') },
                            { name: 'refund', type: 'select', label: L('টাকা', 'Refund'), placeholder: L('সব ধরন', 'All'), options: Object.entries(REFUND_BN).map(([value, [bn, en]]) => ({ value, label: L(bn, en) })) },
                            { name: 'reason', type: 'select', label: L('কারণ', 'Reason'), placeholder: L('সব কারণ', 'All reasons'), options: RETURN_REASONS.map((x) => ({ value: x.value, label: L(x.bn, x.en) })) },
                            { name: 'cond', type: 'select', label: L('অবস্থা', 'Condition'), placeholder: L('সব', 'All'), options: [{ value: 'good', label: L('স্টকে ফিরেছে', 'Back in stock') }, { value: 'bad', label: L('বিক্রি বন্ধ', 'Quarantined') }] },
                        ]}
                    />
                    {/* 5 columns — the whole row fits a laptop (before: 8 columns, the money column was off-screen) */}
                    <DataTable
                        columns={[
                            { label: L('ফেরত', 'Return'), width: '150px' },
                            { label: L('ওষুধ', 'Medicines'), width: '300px' },
                            { label: L('কাস্টমার · বিল', 'Customer · bill'), width: '190px' },
                            { label: L('টাকা', 'Money'), width: '140px', className: 'text-right' },
                            { label: L('অবস্থা', 'Condition'), width: '130px' },
                        ]}
                        data={ltbl.data}
                        rowKey={(r) => r.id}
                        notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।', 'Nothing matches')}
                        renderRow={(r) => (
                            <DataTableRow key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer">
                                <DataTableCell>
                                    <div className="font-medium">{r.id}</div>
                                    <div className="text-xs text-muted">{when(r.at)}</div>
                                </DataTableCell>
                                <DataTableCell truncate>
                                    <div className="truncate text-sm">{medsOf(r)}</div>
                                    <div className="truncate text-xs text-muted">{reasonOf(r)}</div>
                                </DataTableCell>
                                <DataTableCell truncate>
                                    <div className="truncate">{name(r.customerId)}</div>
                                    <div className="text-xs text-muted">{r.noReceipt ? <Badge tone="amber">{L('রসিদ ছাড়া', 'No receipt')}</Badge> : r.invoiceId}</div>
                                </DataTableCell>
                                <DataTableCell className="text-right">
                                    <div className="font-semibold tabular-nums">{taka(r.amount)}</div>
                                    <div className="text-xs text-muted">{moneyOf(r)}</div>
                                </DataTableCell>
                                <DataTableCell>
                                    <StatusBadge status={r.condition === 'good' ? 'good' : 'bad'} map={Q_MAP} />
                                </DataTableCell>
                            </DataTableRow>
                        )}
                        footer={<DataTablePagination type={ltbl.type} meta={ltbl.meta} page={ltbl.page} setPage={ltbl.setPage} perPage={ltbl.perPage} onPerPageChange={ltbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={ltbl.loadMore} />}
                        mobileCard={(r) => (
                            <button key={r.id} type="button" className="block w-full text-left" onClick={() => setOpenId(r.id)}>
                                <Card className="p-3.5 text-sm transition hover:border-brand-500">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-medium">
                                                {r.id} · {name(r.customerId)}
                                            </div>
                                            <div className="text-xs text-muted">
                                                {when(r.at)} · {reasonOf(r)}
                                            </div>
                                            <div className="mt-1 truncate text-xs">{medsOf(r)}</div>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <div className="font-semibold tabular-nums">{taka(r.amount)}</div>
                                            <div className="text-xs text-muted">{moneyOf(r)}</div>
                                        </div>
                                    </div>
                                </Card>
                            </button>
                        )}
                    />
                </>
            )}

            {/* one return's own drawer — a row used to open nothing */}
            <DetailDrawer
                open={!!ret}
                onClose={() => setOpenId(null)}
                title={ret ? `${ret.id} · ${name(ret.customerId)}` : ''}
                subtitle={ret ? `${when(ret.at)} · ${taka(ret.amount)}` : ''}
                badges={ret && [ret.noReceipt && { label: L('রসিদ ছাড়া', 'No receipt'), tone: 'amber' }, { label: L(...(REFUND_BN[ret.refund] || [ret.refund, ret.refund])), tone: ret.refund === 'exchange' ? 'green' : undefined }].filter(Boolean)}
                actions={
                    ret && (onPrint || (ret.invoiceId && onBill)) ? (
                        <div className="grid grid-cols-2 gap-2">
                            {onPrint && (
                                <Button onClick={() => (setOpenId(null), onPrint(ret.id))} className={cx(!(ret.invoiceId && onBill) && 'col-span-2')}>
                                    <Printer className="h-4 w-4" /> {L('স্লিপ প্রিন্ট', 'Print slip')}
                                </Button>
                            )}
                            {ret.invoiceId && onBill && (
                                <Button variant="outline" className={cx(!onPrint && 'col-span-2')} onClick={() => (setOpenId(null), onBill(ret.invoiceId))}>
                                    <ReceiptText className="h-4 w-4" /> {L(`মূল বিল — ${ret.invoiceId}`, `Bill ${ret.invoiceId}`)}
                                </Button>
                            )}
                        </div>
                    ) : null
                }
            >
                {ret && (
                    <div className="space-y-4 text-sm">
                        <ul className="divide-y divide-line rounded-xl border border-line">
                            {ret.lines.map((l, i) => (
                                <li key={i} className="flex items-center justify-between gap-2 p-3">
                                    <span className="min-w-0 truncate font-medium">{medLine(l)}</span>
                                    {l.amount != null && <span className="tabular-nums">{taka(l.amount)}</span>}
                                </li>
                            ))}
                        </ul>
                        <dl className="space-y-1.5">
                            <Row k={L('কারণ', 'Reason')} v={reasonOf(ret)} />
                            <Row k={L('ওষুধের অবস্থা', 'Condition')} v={<StatusBadge status={ret.condition === 'good' ? 'good' : 'bad'} map={Q_MAP} />} />
                            {ret.dueCut > 0 && <Row k={L('বিলের বাকি থেকে কাটা', 'Off the bill’s due')} v={taka(ret.dueCut)} />}
                            {ret.back > 0 && <Row k={ret.refund === 'exchange' ? L('নতুন বিলে জমা', 'Credit on the new bill') : ret.refund === 'due' ? L('কাস্টমারের বাকি থেকে বাদ', 'Off the customer’s due') : L('ক্যাশ ফেরত', 'Cash back')} v={taka(ret.back)} />}
                            <Row k={L('মোট', 'Total')} v={<b>{taka(ret.amount)}</b>} />
                            <Row k={L('কে নিয়েছেন', 'Taken by')} v={ret.by || '—'} />
                            {ret.note && <Row k={L('নোট', 'Note')} v={ret.note} />}
                        </dl>
                    </div>
                )}
            </DetailDrawer>
        </div>
    );
}

const Row = ({ k, v }) => (
    <div className="flex items-center justify-between gap-3">
        <dt className="text-muted">{k}</dt>
        <dd className="text-right tabular-nums">{v}</dd>
    </div>
);
