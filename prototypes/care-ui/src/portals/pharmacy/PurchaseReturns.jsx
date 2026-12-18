// Purchase Returns — send goods back to the supplier from a specific batch.
// Batch qty falls (movement "Purchase Return") and the supplier due drops by cost value.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Undo2, Plus, PackageMinus, Search, Package, Truck, Receipt } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { useStore } from '../../mock/store';
import { RETURN_REASONS } from '../../mock/slices/pharmacyStock';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, Modal, PageHeader, Segmented, Select, Stat } from '../../ui/kit';
import { taka, fmtDate, fmtNum, fmtQty, unitName, unitBase, daysUntil } from '../../lib/format';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';

export default function PurchaseReturns({ embedded = false }) {
    const { stk_purchaseReturns = [], suppliers, medicines } = useStore();
    const [params] = useSearchParams();
    const fromPurchase = params.get('purchase');
    const [open, setOpen] = useState(!!fromPurchase);
    const sup = (id) => suppliers.find((s) => s.id === id);
    const med = (id) => medicines.find((m) => m.id === id);
    const month = stk_purchaseReturns.filter((r) => daysUntil(r.at.slice(0, 10)) > -30);
    // card header filters + paging (core DataTableFilters / useLocalTable — same as every list)
    const RF0 = { search: '', period: '', supplier: '' };
    const [rf, setRf] = useState(RF0);
    const shown = stk_purchaseReturns.filter((r) => {
        if (rf.period && daysUntil(r.at.slice(0, 10)) <= -Number(rf.period)) return false;
        if (rf.supplier && r.supplierId !== Number(rf.supplier)) return false;
        const q = rf.search.trim().toLowerCase();
        if (!q) return true;
        return `${med(r.medicineId)?.brand || ''} ${sup(r.supplierId)?.name || ''} ${r.batch} ${r.id} ${r.reason}`.toLowerCase().includes(q);
    });
    const tbl = useLocalTable(shown, { perPage: 25, resetOn: [rf] });

    return (
        <div>
            {embedded ? (
                // a tab of "কেনার খাতা": one short line + its own button, no second page title
                <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="min-w-0 text-sm text-muted">ভুল / ভাঙা / বেশি আসা মাল সাপ্লায়ারকে ফেরত — স্টক আর সাপ্লায়ারকে দেনা কমবে।</p>
                    <Button className="shrink-0" onClick={() => setOpen(true)}>
                        <Plus className="h-4 w-4" /> নতুন ফেরত
                    </Button>
                </div>
            ) : (
                <PageHeader
                    title="সাপ্লায়ারকে ফেরত"
                    en="Purchase Returns"
                    subtitle="ভুল / ভাঙা / বেশি আসা মাল সাপ্লায়ারকে ফেরত দিন — ওই ব্যাচ থেকে স্টক কমবে, সাপ্লায়ারকে দেনাও কমবে।"
                    primary={{ label: 'নতুন ফেরত', icon: Plus, onClick: () => setOpen(true) }}
                />
            )}
            {/* inside কেনার খাতা the tab line says it already — no explainer box / second set of cards (owner check 2026-11-28) */}
            {!embedded && <HowItWorks
                id="ph-purchase-returns"
                steps={[
                    { icon: Package, t: 'ফেরতের ব্যাচ বাছুন' },
                    { icon: Truck, t: 'সাপ্লায়ারকে দিন' },
                    { icon: Receipt, t: 'দেনা কমবে' },
                ]}
                note="শুধু বাছা ব্যাচের স্টক কমে; সাপ্লায়ারকে দেনা কমে কেনা দামে, MRP-তে নয়।"
            />}
            {!embedded && <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                <Stat label="এই মাসে ফেরত" value={fmtNum(month.length)} />
                <Stat label="মোট দাম (৩০ দিন)" value={taka(month.reduce((a, r) => a + r.value, 0))} tone="amber" />
                <Stat label="সব ফেরত" value={fmtNum(stk_purchaseReturns.length)} className="hidden md:block" />
            </div>}

            {!stk_purchaseReturns.length ? (
                <EmptyState
                    icon={Undo2}
                    title="এখনো কোনো ফেরত নেই"
                    text="ভুল বা ভাঙা মাল এলে এখান থেকে সাপ্লায়ারকে ফেরত দিন। স্টক আর দেনা নিজে থেকেই ঠিক হবে।"
                    actionLabel="নতুন ফেরত"
                    onAction={() => setOpen(true)}
                />
            ) : (
                <>
                    {/* the same card header + full-width table + paging as every list */}
                    <DataTableFilters
                        variant="dropdown"
                        title="সাপ্লায়ারকে ফেরতের খাতা"
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={rf}
                        setFilters={setRf}
                        onReset={() => setRf(RF0)}
                        fields={[
                            { name: 'search', type: 'search', label: 'খুঁজুন', placeholder: 'ওষুধ, সাপ্লায়ার বা ব্যাচ' },
                            { name: 'period', type: 'select', showInToolbar: true, label: 'সময়', placeholder: 'সব সময়', options: [{ value: '7', label: 'গত ৭ দিন' }, { value: '30', label: 'গত ৩০ দিন' }] },
                            { name: 'supplier', type: 'select', label: 'সাপ্লায়ার', placeholder: 'সব সাপ্লায়ার', options: suppliers.map((x) => ({ value: String(x.id), label: x.name })) },
                        ]}
                    />
                    <DataTable
                        columns={[
                            { label: 'ওষুধ', width: '190px' },
                            { label: 'ব্যাচ', width: '110px' },
                            { label: 'সাপ্লায়ার', width: '200px' },
                            { label: 'কবে', width: '110px' },
                            { label: 'কেনার বিল', width: '120px' },
                            { label: 'পরিমাণ', width: '130px' },
                            { label: 'কারণ', width: '150px' },
                            { label: 'দাম', width: '110px', className: 'text-right' },
                        ]}
                        data={tbl.data}
                        rowKey={(r) => r.id}
                        notFoundMessage='এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।'
                        renderRow={(r) => {
                            const m = med(r.medicineId);
                            return (
                                <DataTableRow key={r.id}>
                                    <DataTableCell truncate className="font-medium">{m?.brand}</DataTableCell>
                                    <DataTableCell className="text-muted">{r.batch}</DataTableCell>
                                    <DataTableCell truncate>{sup(r.supplierId)?.name}</DataTableCell>
                                    <DataTableCell className="text-xs text-muted">{fmtDate(r.at)}</DataTableCell>
                                    <DataTableCell className="text-xs text-muted">{r.purchaseId || '—'}</DataTableCell>
                                    <DataTableCell>{m ? fmtQty(r.baseQty, m.pack) : fmtQty(r.baseQty)}</DataTableCell>
                                    <DataTableCell>
                                        <Badge tone="amber">{r.reason}</Badge>
                                    </DataTableCell>
                                    <DataTableCell className="text-right font-semibold tabular-nums text-rose-700">−{taka(r.value)}</DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                        mobileCard={(r) => {
                        const m = med(r.medicineId);
                        return (
                            <Card key={r.id} className="p-3.5">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">
                                            {m?.brand} <span className="text-xs font-normal text-muted">ব্যাচ {r.batch}</span>
                                        </div>
                                        <div className="text-xs text-muted">
                                            {r.id} · {sup(r.supplierId)?.name} · {fmtDate(r.at)}
                                            {r.purchaseId && ` · ${r.purchaseId}`}
                                        </div>
                                    </div>
                                    <div className="text-right font-semibold tabular-nums text-rose-700">−{taka(r.value)}</div>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                                    <Badge>{m ? fmtQty(r.baseQty, m.pack) : fmtQty(r.baseQty)}</Badge>
                                    <Badge tone="amber">{r.reason}</Badge>
                                </div>
                            </Card>
                        );
                        }}
                    />
                </>
            )}
            {open && <ReturnSheet initialPurchase={fromPurchase} onClose={() => setOpen(false)} />}
        </div>
    );
}

function ReturnSheet({ onClose, initialPurchase }) {
    const { purchases, stk_pastPurchases = [], batches, medicines, suppliers, stk_purchaseReturn } = useStore();
    const allPurchases = useMemo(() => [...purchases, ...stk_pastPurchases], [purchases, stk_pastPurchases]);
    const [mode, setMode] = useState('purchase');
    const [purchaseId, setPurchaseId] = useState((initialPurchase && allPurchases.some((p) => p.id === initialPurchase) ? initialPurchase : allPurchases[0]?.id) || '');
    const [supplierId, setSupplierId] = useState(suppliers[0]?.id);
    const pur = allPurchases.find((p) => p.id === purchaseId);
    const effSupplier = mode === 'purchase' ? pur?.supplierId : Number(supplierId);

    // Batches available: from that purchase's medicines (matching batch no first), or all.
    const options = batches.filter((b) => b.qty > 0 && (mode === 'batch' || pur?.lines.some((l) => l.medicineId === b.medicineId)));
    const [batchId, setBatchId] = useState(null);
    const batch = options.find((b) => b.id === Number(batchId)) || options[0];
    const m = batch && medicines.find((x) => x.id === batch.medicineId);
    const [unit, setUnit] = useState(null);
    const u = m && (m.pack.find((p) => p.unit === unit) ? unit : m.pack[m.pack.length - 1].unit);
    const [qty, setQty] = useState(1);
    const [reason, setReason] = useState(RETURN_REASONS[0]);
    const baseQty = m ? qty * unitBase(m, u) : 0;
    const over = batch && baseQty > batch.qty;

    // stock leaves + supplier ledger changes → Modal (must finish first)
    return (
        <Modal
            open
            onClose={onClose}
            title="সাপ্লায়ারকে ফেরত"
            footer={
                <Button
                    size="lg"
                    className="w-full"
                    disabled={!batch || !baseQty || over || !effSupplier}
                    onClick={() => {
                        stk_purchaseReturn({ batchId: batch.id, baseQty, reason, supplierId: effSupplier, purchaseId: mode === 'purchase' ? purchaseId : null });
                        onClose();
                    }}
                >
                    {/* says what happens: the supplier's due falls by this much (and the supplier's book too, if on the app) */}
                    <PackageMinus className="h-4 w-4" /> ফেরত দিন{batch && baseQty ? ` — বাকি ${taka(baseQty * batch.cost)} কমবে` : ''}
                </Button>
            }
        >
            <div className="space-y-3">
                <Segmented
                    value={mode}
                    onChange={(v) => {
                        setMode(v);
                        setBatchId(null);
                    }}
                    options={[
                        { value: 'purchase', label: 'কেনার বিল থেকে' },
                        { value: 'batch', label: 'ব্যাচ থেকে' },
                    ]}
                />
                {mode === 'purchase' ? (
                    <Field label="কেনার বিল" hint={pur ? `${suppliers.find((s) => s.id === pur.supplierId)?.name} · ${taka(pur.total)}` : ''}>
                        <Select
                            value={purchaseId}
                            onChange={(e) => {
                                setPurchaseId(e.target.value);
                                setBatchId(null);
                            }}
                        >
                            {allPurchases.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.id} · {p.invoice || '—'} · {fmtDate(p.at)}
                                </option>
                            ))}
                        </Select>
                    </Field>
                ) : (
                    <Field label="সাপ্লায়ার">
                        <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                            {suppliers.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                )}
                <Field label="ব্যাচ">
                    <Select value={batch?.id || ''} onChange={(e) => setBatchId(e.target.value)}>
                        {options.map((b) => {
                            const mm = medicines.find((x) => x.id === b.medicineId);
                            return (
                                <option key={b.id} value={b.id}>
                                    {mm.brand} · {b.batch} · {fmtQty(b.qty, mm.pack)} · মেয়াদ {fmtDate(b.expiry)}
                                </option>
                            );
                        })}
                    </Select>
                </Field>
                {m && (
                    <div className="grid grid-cols-2 gap-2">
                        <Field label="ইউনিট">
                            <Select value={u} onChange={(e) => setUnit(e.target.value)}>
                                {m.pack.map((p) => (
                                    <option key={p.unit} value={p.unit}>
                                        {unitName(p.unit)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="পরিমাণ" hint={over ? 'এই ব্যাচে এত নেই' : `= ${fmtQty(baseQty, m.pack[m.pack.length - 1].unit)}`}>
                            <Input inputMode="numeric" value={qty} onChange={(e) => setQty(parseInt(e.target.value || '0', 10))} />
                        </Field>
                    </div>
                )}
                <Field label="কারণ" hint="মেয়াদ কাছে বা শেষ হলে এখানে নয় — স্টক → মেয়াদ ক্লেইম থেকে ফেরত দিন (কোম্পানির টাকা ফেরতের হিসাব সেখানে)">
                    <Select value={reason} onChange={(e) => setReason(e.target.value)}>
                        {RETURN_REASONS.map((r) => (
                            <option key={r}>{r}</option>
                        ))}
                    </Select>
                </Field>
            </div>
        </Modal>
    );
}
