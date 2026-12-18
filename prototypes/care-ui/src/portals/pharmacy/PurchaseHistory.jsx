// কেনার খাতা — one door for "what we bought": the purchase bills (filter + pages), what is still owed, returns to the
// supplier and expiry claims (tabs, ?view=all|due|returns|claims). "+ মাল কেনা" opens the purchase entry as its own
// page (a 20–50 line bill with a memo photo is too big and too easy to lose in a popup). Bills are never edited or
// deleted — the row opens a drawer: প্রিন্ট · ফেরত · আবার অর্ডার · টাকা দিন.
// The old menu items (পারচেজের ইতিহাস / পারচেজ ফেরত / মেয়াদ ক্লেইম) are these tabs now; their links redirect here.

import { lazy, Suspense, useMemo, useState } from 'react';
import { SupplierLink } from './PartyLink';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { History, Printer, Undo2, Repeat, Gift, Plus, Wallet, ArrowUpRight, Ban } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, DetailDrawer, Drawer, EmptyState, Field, Input, Modal, PageHeader } from '../../ui/kit';
import { billDueMap } from './billDues';
import PayForm from './SupplierPayForm';
import { useCounter } from './P1_counter';
import { MANAGER_PIN } from '../../mock/slices/pharmacySales';
import { purchaseVoidCheck } from '../../mock/slices/corrections';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { taka, shortDate, fmtDate, fmtTime, fmtNum, fmtQty, daysUntil, daysFromNow, cx } from '../../lib/format';
import { PrintSheet, PrintHeader, downloadCsv } from './P2_shared';
import { printTable, ymOf, monthName } from '../../ui/ReportPrint';
import { shopOf } from '../../lib/shop';
import OutletGate from './OutletGate';
import RowActions from '../../ui/RowActions';

const PurchaseReturns = lazy(() => import('./PurchaseReturns'));
const ExpiryClaims = lazy(() => import('./ExpiryClaims'));

const lineTotal = (l) => l.total ?? (l.accepted ?? l.qty) * (l.rate || 0);
const dueIn = (dues, p) => (p.voided ? 0 : dues.get(p.id)?.due ?? Math.max(0, (p.total || 0) - (p.paid || 0)));
const paidIn = (dues, p) => dues.get(p.id)?.paid ?? p.paid ?? 0;
const STATE = {
    paid: { bn: 'পরিশোধ', tone: 'green' },
    part: { bn: 'আংশিক', tone: 'amber' },
    due: { bn: 'দেনা', tone: 'red' },
    void: { bn: 'বাতিল', tone: 'slate' },
};
const stateIn = (dues, p) => (p.voided ? 'void' : dueIn(dues, p) < 0.01 ? 'paid' : paidIn(dues, p) > 0 ? 'part' : 'due');
const monthKey = (d) => d.toISOString().slice(0, 7);

export default function PurchaseHistory() {
    const store = useStore();
    const { purchases, stk_pastPurchases = [], suppliers, medicines, purchaseOrders = [], stk_claims = [], notify } = store;
    const nav = useNavigate();
    const [params, setParams] = useSearchParams();
    const view = ['due', 'returns', 'claims'].includes(params.get('view')) ? params.get('view') : 'all';
    const setView = (v) => setParams(v === 'all' ? {} : { view: v });
    // ONE filter bar (core DataTableFilters) — same fields a Laravel list endpoint would take
    const EMPTY = { search: '', range: '30', from: daysFromNow(-30), from_end: daysFromNow(0), supplier: '', state: '' };
    const [filters, setFilters] = useState(EMPTY);
    const { search: q, range, from, from_end: to, supplier: supplierId, state } = filters;
    const [open, setOpen] = useState(null);
    const [voidNow, setVoidNow] = useState(false); // ⋮ "ভুল — বাতিল" opens the bill with the cancel popup already up
    const sup = (id) => suppliers.find((s) => s.id === id);
    // each bill's দেনা after payments / returns (billDues.js) — Σ always equals the suppliers' দেনা on the card
    const dues = useMemo(() => billDueMap(store), [purchases, stk_pastPurchases, suppliers, store.stk_payments, store.stk_purchaseReturns]); // eslint-disable-line react-hooks/exhaustive-deps
    const dueOf = (p) => dueIn(dues, p);
    const paidOf = (p) => paidIn(dues, p);
    const stateOf = (p) => stateIn(dues, p);
    const [payBill, setPayBill] = useState(null); // টাকা দিন from a bill — the pay form opens right here, this bill first
    const before = [...(dues.before?.values() || [])].reduce((a, x) => a + x, 0);
    // row ⋮ (দেখুন is its own button) — the same jobs as the bill drawer
    const rowItems = (p) => [
        !p.voided && { key: 'ret', icon: Undo2, label: 'সাপ্লায়ারকে ফেরত', onSelect: () => nav(`/pharmacy/purchase-history?view=returns&purchase=${p.id}`) },
        { key: 'again', icon: Repeat, label: 'আবার অর্ডার', onSelect: () => (store.createPO({ supplierId: p.supplierId, lines: p.lines.map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: l.qty, rate: l.rate })), fromRequest: null, reorderOf: p.id }), nav('/pharmacy/buy-list?tab=po')) },
        dueOf(p) > 0 && { key: 'pay', icon: Wallet, label: `টাকা দিন — ${taka(dueOf(p))}`, onSelect: () => setPayBill(p) },
        p.voided ? { key: 'redo', icon: Repeat, label: 'ঠিক করে আবার তুলুন', onSelect: () => nav(`/pharmacy/purchase?redo=${p.id}`) } : purchases.some((x) => x.id === p.id) && { key: 'void', icon: Ban, label: 'ভুল হয়েছে — বাতিল', danger: true, onSelect: () => (setVoidNow(true), setOpen(p.id)) },
    ];
    const med = (id) => medicines.find((m) => m.id === id);

    const all = useMemo(() => [...purchases, ...stk_pastPurchases].sort((a, b) => b.at.localeCompare(a.at)), [purchases, stk_pastPurchases]);
    const inRange = (p) => {
        if (view === 'due') return true; // owed money is owed whatever the date
        const day = p.at.slice(0, 10);
        if (range === 'custom') return day >= from && day <= to;
        if (range === 'this_month') return day.slice(0, 7) === ymOf(0);
        if (range === 'last_month') return day.slice(0, 7) === ymOf(-1);
        if (!range || range === 'all') return true; // empty = সব সময় (filter reset)
        return daysUntil(day) > -Number(range);
    };
    const rows = all.filter(
        (p) =>
            (view !== 'due' || dueOf(p) > 0.009) &&
            (!supplierId || p.supplierId === Number(supplierId)) &&
            (!state || stateOf(p) === state) &&
            inRange(p) &&
            (!q || `${p.id} ${p.invoice || ''} ${sup(p.supplierId)?.name || ''} ${p.lines.map((l) => med(l.medicineId)?.brand).join(' ')}`.toLowerCase().includes(q.toLowerCase())),
    );
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [filters, view] });
    const cur = all.find((p) => p.id === open);

    // ---- the 4 cards: only numbers someone acts on ----
    const now = new Date();
    const thisM = monthKey(now);
    const lastM = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 15));
    const boughtIn = (m) => all.filter((p) => !p.voided && p.at.slice(0, 7) === m).reduce((a, p) => a + (p.total || 0), 0);
    const monthBuy = boughtIn(thisM);
    const prevBuy = boughtIn(lastM);
    const vsPrev = prevBuy ? Math.round(((monthBuy - prevBuy) / prevBuy) * 100) : null;
    const owed = suppliers.reduce((a, s) => a + Math.max(0, s.due || 0), 0);
    const arriving = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && p.status === 'dispatched').length;
    const claimWait = stk_claims.filter((c) => c.status === 'submitted').reduce((a, c) => a + (c.value || 0), 0);

    const periodText =
        view === 'due' ? 'যত দেনা আছে (সব তারিখ)' : range === 'custom' ? `${shortDate(from)} – ${shortDate(to)}` : range === 'this_month' ? `এই মাস (${monthName(0)})` : range === 'last_month' ? `গত মাস (${monthName(-1)})` : range ? `গত ${fmtNum(Number(range))} দিন` : 'সব সময়';
    const printIt = () =>
        printTable({
            title: view === 'due' ? 'কেনার খাতা — দেনার বিল' : 'কেনার খাতা',
            period: periodText,
            shop: shopOf(store)?.name,
            headers: ['বিল', 'তারিখ', 'সাপ্লায়ার', 'মেমো নং', 'ওষুধ', 'মোট', 'দিয়েছি', 'দেনা'],
            rows: rows.map((p) => [p.id, shortDate(p.at), sup(p.supplierId)?.name || '—', p.invoice || '', fmtNum(p.lines.length), taka(p.total), taka(paidOf(p)), taka(dueOf(p))]),
            totals: [
                ['মোট কেনা', taka(rows.reduce((a, p) => a + (p.voided ? 0 : p.total || 0), 0))],
                ['মোট দিয়েছি', taka(rows.reduce((a, p) => a + (p.voided ? 0 : paidOf(p)), 0))],
                ['মোট দেনা', taka(rows.reduce((a, p) => a + dueOf(p), 0))],
            ],
            rightFrom: 5,
        });
    const exportCsv = () => {
        const ok = downloadCsv(
            `purchase-history-${daysFromNow(0)}.csv`,
            ['Purchase', 'Date', 'Supplier', 'Invoice', 'Lines', 'Total', 'Paid', 'Due'],
            rows.map((p) => [p.id, shortDate(p.at), sup(p.supplierId)?.name, p.invoice || '', p.lines.length, p.total, paidOf(p), dueOf(p)]),
        );
        notify(ok ? `${fmtNum(rows.length)}টি কেনার হিসাব ডাউনলোড হয়েছে` : 'ডাউনলোড করা যায়নি', ok ? 'success' : 'error');
    };

    const cards = [
        { k: 'month', label: 'এই মাসে কেনা', value: taka(monthBuy), hint: vsPrev == null ? 'গত মাসের হিসাব নেই' : `গত মাসের চেয়ে ${vsPrev >= 0 ? '↑' : '↓'}${fmtNum(Math.abs(vsPrev))}%`, onClick: () => (setView('all'), setFilters({ ...EMPTY, range: '30' })) },
        { k: 'owed', label: 'সাপ্লায়ারকে দেনা', value: taka(owed), tone: owed > 0 ? 'text-amber-700' : '', hint: 'দেনার বিল দেখুন', onClick: () => setView('due') },
        { k: 'arriving', label: 'মাল আসছে', value: `${fmtNum(arriving)}টা অর্ডার`, tone: arriving ? 'text-brand-700' : '', hint: 'এলে বুঝে নিন', onClick: () => nav('/pharmacy/buy-list?tab=receive') },
        { k: 'claim', label: 'ক্লেইমে পাওনা', value: taka(claimWait), hint: 'কোম্পানির উত্তর বাকি', onClick: () => setView('claims') },
    ];

    return (
        <div>
            <PageHeader
                title="কেনার খাতা"
                en="Purchases"
                subtitle="সব কেনার বিল, সাপ্লায়ারকে দেনা, ফেরত ও মেয়াদ ক্লেইম — এক জায়গায়।"
                actions={
                    view === 'all' || view === 'due' ? (
                        <>
                            {/* print / CSV: a laptop job — on a phone they pushed the bills off the first screen */}
                            <span className="hidden md:contents">
                                <Button variant="outline" onClick={printIt}>
                                    <Printer className="h-4 w-4" /> প্রিন্ট
                                </Button>
                                <Button variant="outline" onClick={exportCsv}>
                                    ডাউনলোড (CSV)
                                </Button>
                            </span>
                        </>
                    ) : null
                }
                primary={{ label: 'মাল কেনা', icon: Plus, onClick: () => nav('/pharmacy/purchase') }}
            />
            <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
                {cards.map((c) => (
                    <button key={c.k} type="button" onClick={c.onClick} className="group rounded-2xl border border-line bg-white p-3 text-left transition hover:border-brand-300 hover:shadow-sm md:p-4">
                        <div className="flex items-center justify-between gap-1 text-xs text-muted">
                            {c.label}
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-brand-600" />
                        </div>
                        <div className={cx('mt-1 truncate text-lg font-bold tabular-nums md:text-xl', c.tone)}>{c.value}</div>
                        <div className="mt-0.5 truncate text-[11px] text-muted">{c.hint}</div>
                    </button>
                ))}
            </div>
            <ChipTabs
                className="mb-3"
                value={view}
                onChange={setView}
                aria-label="কেনার খাতার ভাগ"
                items={[
                    { value: 'all', label: 'সব কেনা' },
                    { value: 'due', label: 'দেনা আছে', count: all.filter((p) => dueOf(p) > 0.009).length || undefined },
                    { value: 'returns', label: 'ফেরত' },
                    { value: 'claims', label: 'মেয়াদ ক্লেইম', count: stk_claims.filter((c) => c.status === 'submitted').length || undefined },
                ]}
            />

            {view === 'returns' && (
                <Suspense fallback={null}>
                    <OutletGate><PurchaseReturns embedded /></OutletGate>
                </Suspense>
            )}
            {view === 'claims' && (
                <Suspense fallback={null}>
                    <OutletGate><ExpiryClaims embedded /></OutletGate>
                </Suspense>
            )}

            {(view === 'all' || view === 'due') && (
                <>
                    <DataTableFilters
                        variant="dropdown"
                        title={`কেনার বিল · ${periodText}`}
                        className="mb-3"
                        manual={false}
                        debounceMs={250}
                        filters={filters}
                        setFilters={setFilters}
                        onReset={() => setFilters({ ...EMPTY, range: '' })}
                        fields={[
                            { name: 'search', type: 'search', label: 'খুঁজুন', placeholder: 'বিল নং, সাপ্লায়ার বা ওষুধ' },
                            ...(view === 'due' ? [] : [{ name: 'range', type: 'select', label: 'তারিখ', placeholder: 'সব সময়', options: [{ value: '7', label: 'গত ৭ দিন' }, { value: '30', label: 'গত ৩০ দিন' }, { value: 'this_month', label: 'এই মাস' }, { value: 'last_month', label: 'গত মাস' }, { value: 'custom', label: 'তারিখ বাছুন' }] }]),
                            ...(view !== 'due' && range === 'custom' ? [{ name: 'from', type: 'date-range', label: 'কবে থেকে কবে' }] : []),
                            { name: 'supplier', type: 'select', showInToolbar: true, label: 'সাপ্লায়ার', placeholder: 'সব সাপ্লায়ার', options: suppliers.map((x) => ({ value: String(x.id), label: x.name })) },
                            ...(view === 'due' ? [] : [{ name: 'state', type: 'select', label: 'অবস্থা', placeholder: 'সব অবস্থা', options: Object.entries(STATE).map(([value, s]) => ({ value, label: s.bn })) }]),
                        ]}
                    />

                    {!all.length ? (
                        <EmptyState icon={History} title="এখনো কোনো কেনা নেই" text="সাপ্লায়ার থেকে মাল কিনে তুললে এখানে সব হিসাব থাকবে।" actionLabel="মাল কেনা" to="/pharmacy/purchase" />
                    ) : (
                        <DataTable
                            columns={[
                                { label: 'বিল', width: '176px' },
                                { label: 'সাপ্লায়ার' },
                                { label: 'মোট', width: '96px', className: 'text-right' },
                                { label: 'দিয়েছি', width: '96px', className: 'text-right' },
                                { label: 'দেনা', width: '96px', className: 'text-right' },
                                { label: 'অবস্থা', width: '84px' },
                                { label: 'কাজ', width: '112px', className: 'text-right' },
                            ]}
                            data={tbl.data}
                            rowKey={(p) => p.id}
                            notFoundMessage={view === 'due' ? 'কোনো দেনার বিল নেই — সব সাপ্লায়ারের টাকা দেওয়া।' : 'এই বাছাইয়ে কোনো কেনা নেই — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।'}
                            renderRow={(p) => (
                                <DataTableRow key={p.id} className="cursor-pointer" onClick={() => setOpen(p.id)}>
                                    <DataTableCell>
                                        <div className={cx('font-medium', p.voided && 'line-through opacity-60')}>{p.id}</div>
                                        <div className="whitespace-nowrap text-xs text-muted">
                                            {fmtDate(p.at)} · {fmtNum(p.lines.length)}টি ওষুধ {p.poId && <Badge tone="blue">অর্ডার থেকে</Badge>}
                                        </div>
                                    </DataTableCell>
                                    <DataTableCell>
                                        <SupplierLink id={p.supplierId} className="line-clamp-2">{sup(p.supplierId)?.name}</SupplierLink>
                                        {p.invoice && <div className="truncate text-xs text-muted">মেমো {p.invoice}</div>}
                                    </DataTableCell>
                                    <DataTableCell className="text-right font-semibold tabular-nums">{taka(p.total)}</DataTableCell>
                                    <DataTableCell className="text-right tabular-nums text-muted">{taka(paidOf(p))}</DataTableCell>
                                    <DataTableCell className={cx('text-right tabular-nums', dueOf(p) > 0 && 'text-amber-700')}>{dueOf(p) > 0 ? taka(dueOf(p)) : '—'}</DataTableCell>
                                    <DataTableCell>
                                        <Badge tone={STATE[stateOf(p)].tone}>{STATE[stateOf(p)].bn}</Badge>
                                    </DataTableCell>
                                    <DataTableCell>
                                        <RowActions onView={() => setOpen(p.id)} items={rowItems(p)} />
                                    </DataTableCell>
                                </DataTableRow>
                            )}
                            mobileCard={(p) => (
                                <button className="block w-full text-left" onClick={() => setOpen(p.id)}>
                                    <Card className="p-3.5">
                                        <div className="flex items-start gap-2">
                                            <div className="min-w-0 flex-1">
                                                <SupplierLink id={p.supplierId} className="block truncate font-semibold">{sup(p.supplierId)?.name}</SupplierLink>
                                                <div className="truncate text-xs text-muted">
                                                    {p.id} · {fmtDate(p.at)} · {fmtNum(p.lines.length)}টি ওষুধ
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="font-semibold tabular-nums">{taka(p.total)}</div>
                                                {dueOf(p) > 0 ? <div className="text-xs text-amber-700">দেনা {taka(dueOf(p))}</div> : <div className="text-xs text-emerald-700">পরিশোধ</div>}
                                            </div>
                                        </div>
                                    </Card>
                                </button>
                            )}
                            footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                        />
                    )}
                </>
            )}
            {view === 'due' && before > 0.5 && <p className="mt-2 text-xs text-muted">এর বাইরে বিল-ছাড়া আগের দেনা (খাতা থেকে) {taka(before)} — উপরের কার্ডে ধরা আছে।</p>}
            {cur && <Detail key={`${cur.id}-${voidNow}`} p={cur} info={dues.get(cur.id)} startVoid={voidNow} onPay={() => setPayBill(cur)} onClose={() => (setOpen(null), setVoidNow(false))} />}
            {/* টাকা দিন from a bill — here, not on another page; the bill's own amount is the first choice */}
            <Drawer open={!!payBill} onClose={() => setPayBill(null)} title={payBill ? `টাকা দিন — ${sup(payBill.supplierId)?.name || ''}` : ''} subtitle={payBill ? `দেনা ${taka(Math.max(0, sup(payBill.supplierId)?.due || 0))}` : ''}>
                {payBill && <PayForm head={false} s={sup(payBill.supplierId)} bill={{ id: payBill.id, invoice: payBill.invoice, due: dueOf(payBill) }} onDone={() => setPayBill(null)} />}
            </Drawer>
        </div>
    );
}


function Detail({ p, info, onClose, onPay, startVoid = false }) {
    const store = useStore();
    const { suppliers, medicines, createPO, purchases = [], fix_voidPurchase, recordDiscountOverride } = store;
    const nav = useNavigate();
    const [print, setPrint] = useState(false);
    const [voiding, setVoiding] = useState(startVoid ? { reason: '', pin: '', err: '' } : null); // { reason, pin, err } — ⋮ "বাতিল" opens straight here
    const inApp = purchases.some((x) => x.id === p.id); // old seed bills carry no stock rows to reverse
    const { can, role, user, cap } = useCounter();
    const chk = voiding ? purchaseVoidCheck(store, p.id) : null;
    const doVoid = () => {
        // same rule as a sale's Void: without the void right a manager's PIN is needed (and logged)
        if (!can('void')) {
            if (voiding.pin !== MANAGER_PIN) return setVoiding({ ...voiding, err: 'PIN ভুল (ডেমো ১২৩৪)' });
            recordDiscountOverride({ role, cashier: user, approver: 'Manager (PIN)', reason: voiding.reason, kinds: ['void'], discountPct: 0, cap, amount: p.total, invoiceId: p.id });
        }
        const res = fix_voidPurchase(p.id, voiding.reason.trim());
        if (res?.ok) setVoiding(null);
    };
    const s = suppliers.find((x) => x.id === p.supplierId);
    const med = (id) => medicines.find((m) => m.id === id);
    const due = p.voided ? 0 : info?.due ?? Math.max(0, p.total - (p.paid || 0));
    const paid = info?.paid ?? p.paid ?? 0;
    // শোধের দিন: the memo's own date, else the bill day + this supplier's credit days (সাপ্লায়ারের পাতা → ক্রেডিট)
    const termDays = store.stk_supplierTerms?.[p.supplierId]?.termsDays || 0;
    const dueOn = p.dueDate || (termDays ? new Date(new Date(p.at).getTime() + termDays * 864e5).toISOString() : null);
    const late = due > 0 && dueOn ? daysUntil(String(dueOn).slice(0, 10)) : null;
    const again = () => {
        createPO({ supplierId: p.supplierId, lines: p.lines.map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: l.qty, rate: l.rate })), fromRequest: null, reorderOf: p.id });
        nav('/pharmacy/buy-list?tab=po');
    };
    return (
        <>
            {/* purchase detail → DetailDrawer (print view swaps in as its own Modal — never stacked) */}
            <DetailDrawer
                open={!print && !voiding}
                onClose={onClose}
                title={`${p.id} ${p.invoice ? `· ${p.invoice}` : ''}`}
                wide
                actions={
                    p.voided ? (
                        // a cancelled bill: nothing to do but put the right one in (same lines, change what was wrong)
                        <Button className="w-full" onClick={() => nav(`/pharmacy/purchase?redo=${p.id}`)}>
                            <Repeat className="h-4 w-4" /> ঠিক করে আবার তুলুন
                        </Button>
                    ) : (
                    <div className="space-y-2">
                    <div className={cx('grid gap-2', due > 0 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3')}>
                        <Button variant="outline" onClick={() => setPrint(true)}>
                            <Printer className="h-4 w-4" /> প্রিন্ট
                        </Button>
                        <Button variant="outline" onClick={() => (onClose(), nav(`/pharmacy/purchase-history?view=returns&purchase=${p.id}`))}>
                            <Undo2 className="h-4 w-4" /> ফেরত
                        </Button>
                        <Button variant="outline" onClick={again}>
                            <Repeat className="h-4 w-4" /> আবার অর্ডার
                        </Button>
                        {due > 0 && (
                            <Button onClick={onPay}>
                                <Wallet className="h-4 w-4" /> টাকা দিন
                            </Button>
                        )}
                    </div>
                    {/* the only way to undo a wrong bill: cancel (reverses stock + supplier due), then put the right one in */}
                    {inApp && (
                        <button type="button" onClick={() => setVoiding({ reason: '', pin: '', err: '' })} className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-medium text-rose-700 hover:bg-rose-50">
                            <Ban className="h-4 w-4" /> ভুল হয়েছে — বাতিল করে আবার তুলুন
                        </button>
                    )}
                    {/* bills brought in from the old khata have no stock rows to undo — the fix is a return to the supplier */}
                    {!inApp && <p className="text-center text-[11px] text-muted">পুরোনো খাতা থেকে আনা বিল — ভুল থাকলে "ফেরত" দিয়ে ঠিক করুন</p>}
                    </div>
                    )
                }
            >
                {p.voided && (
                    <p className="mb-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-800 ring-1 ring-rose-200">
                        <b>বাতিল</b> · {fmtDate(p.voided.at)} {fmtTime(p.voided.at)} · {p.voided.by} · {p.voided.reason} — এই বিলের মাল স্টক থেকে বাদ, সাপ্লায়ারের বাকি থেকে ৳{fmtNum(p.total)} বাদ
                    </p>
                )}
                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                    <b>{s?.name}</b>
                    <span className="text-muted">
                        {fmtDate(p.at)} {fmtTime(p.at)}
                    </span>
                    {p.poId && <Badge tone="blue">মাল বুঝে নেওয়া · {p.poId}</Badge>}
                </div>
                <ul className="space-y-2">
                    {p.lines.map((l, i) => {
                        const m = med(l.medicineId);
                        return (
                            <li key={i} className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">{m?.brand}</div>
                                    <div className="text-xs text-muted">
                                        {fmtQty(l.accepted ?? l.qty, l.unit)} × {taka(l.rate)} · ব্যাচ {l.batch || '—'} {l.expiry && `· মেয়াদ ${fmtDate(l.expiry)}`}
                                        {l.free > 0 && (
                                            <span className="ml-1 text-emerald-700">
                                                <Gift className="inline h-3 w-3" /> +{fmtNum(l.free)} ফ্রি
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <b className="tabular-nums">{taka(lineTotal(l))}</b>
                            </li>
                        );
                    })}
                </ul>
                <dl className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                    <div className="flex justify-between">
                        <dt>মোট</dt>
                        <dd className="font-semibold tabular-nums">{taka(p.total)}</dd>
                    </div>
                    <div className="flex justify-between text-muted">
                        <dt>টাকা দেওয়া</dt>
                        <dd className="tabular-nums">{taka(paid)}</dd>
                    </div>
                    {info?.returned > 0 && (
                        <div className="flex justify-between text-muted">
                            <dt>ফেরত দিয়ে কাটা</dt>
                            <dd className="tabular-nums">{taka(info.returned)}</dd>
                        </div>
                    )}
                    <div className={cx('flex justify-between', due > 0 ? 'text-amber-700' : 'text-emerald-700')}>
                        <dt>দেনা</dt>
                        <dd className="tabular-nums">{due > 0 ? taka(due) : 'নেই — পরিশোধ'}</dd>
                    </div>
                    {late != null && (
                        <div className={cx('flex justify-between text-xs', late < 0 ? 'text-rose-700' : 'text-muted')}>
                            <dt>শোধের কথা</dt>
                            <dd>{fmtDate(dueOn)}{!p.dueDate && termDays ? ` (${fmtNum(termDays)} দিনের শর্ত)` : ''}{late < 0 ? ` — ${fmtNum(-late)} দিন পার` : late === 0 ? ' — আজ' : ` — আর ${fmtNum(late)} দিন`}</dd>
                        </div>
                    )}
                </dl>
                {/* how this bill was settled after the purchase (payment from this bill · return · older payments, oldest bill first) */}
                {info?.settled?.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-muted">
                        {info.settled.map((x, i) => (
                            <li key={i} className="flex justify-between gap-2">
                                <span>{x.kind === 'return' ? `ফেরত ${x.id} · ${fmtDate(x.at)}` : x.kind === 'pay' ? `এই বিলের টাকা · ${fmtDate(x.at)}` : 'আগে দেওয়া টাকা থেকে (পুরোনো বিল আগে)'}</span>
                                <span className="tabular-nums">−{taka(x.amount)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </DetailDrawer>
            {/* বাতিল: what goes back is said first; blocked lines (already sold) say what to do instead */}
            <Modal
                open={!!voiding}
                onClose={() => setVoiding(null)}
                mobile="sheet"
                dirty={!!voiding?.reason.trim()}
                title={`কেনার বিল বাতিল — ${p.id}`}
                footer={
                    chk?.ok ? (
                        <Button variant="danger" size="lg" className="w-full" disabled={!voiding?.reason.trim() || (!can('void') && !voiding?.pin)} onClick={doVoid}>
                            <Ban className="h-4 w-4" /> হ্যাঁ, বাতিল করুন
                        </Button>
                    ) : (
                        <Button variant="outline" size="lg" className="w-full" onClick={() => (setVoiding(null), onClose(), nav(`/pharmacy/purchase-history?view=returns&purchase=${p.id}`))}>
                            <Undo2 className="h-4 w-4" /> সাপ্লায়ারকে ফেরত দিন
                        </Button>
                    )
                }
            >
                {voiding && chk && (
                    <div className="space-y-3 text-sm">
                        {chk.ok ? (
                            <p className="rounded-xl bg-rose-50 p-3 text-rose-800 ring-1 ring-rose-200">
                                এই বিলের মাল স্টক থেকে বাদ যাবে, {s?.name}-এর বাকি থেকে ৳{fmtNum(p.total)} কমবে
                                {p.paid > 0 ? ` (আগে দেওয়া ৳${fmtNum(p.paid)} তাদের কাছে জমা থাকবে — পরের বিলে কাটবে)` : ''}। বিলটা মুছবে না — "বাতিল" লেখা থাকবে। তারপর "ঠিক করে আবার তুলুন"-এ একই লাইন ভরা থাকবে।
                            </p>
                        ) : (
                            <div className="rounded-xl bg-amber-50 p-3 text-amber-900 ring-1 ring-amber-200">
                                <b>{chk.why}</b> — পুরো বিল বাতিল করা যাবে না।
                                {chk.blocked.length > 0 && (
                                    <ul className="mt-1.5 space-y-0.5 text-xs">
                                        {chk.blocked.map((b) => {
                                            const m = med(b.medicineId);
                                            return (
                                                <li key={`${b.medicineId}-${b.batch}`}>
                                                    {m?.brand} ({b.batch}): এসেছিল {fmtQty(b.need, m?.pack)}, তাকে আছে {fmtQty(b.left, m?.pack)}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                                <p className="mt-1.5 text-xs">যা তাকে আছে তা সাপ্লায়ারকে ফেরত দিন, বা স্টক মেলানো → ঠিক করা।</p>
                            </div>
                        )}
                        {chk.ok && (
                            <>
                                <div className="flex flex-wrap gap-1.5">
                                    {['পরিমাণ ভুল লিখেছি', 'দাম ভুল', 'ভুল সাপ্লায়ার', 'একই বিল দুবার তোলা'].map((r) => (
                                        <button key={r} type="button" onClick={() => setVoiding({ ...voiding, reason: r })} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', voiding.reason === r ? 'bg-ink text-white ring-ink' : 'ring-line')}>
                                            {r}
                                        </button>
                                    ))}
                                </div>
                                <Field label="কারণ (লিখতেই হবে)">
                                    <Input value={voiding.reason} onChange={(e) => setVoiding({ ...voiding, reason: e.target.value })} />
                                </Field>
                                {!can('void') && (
                                    <Field label="ম্যানেজারের PIN" hint={`${role}-এর বাতিলের অনুমতি নেই · ডেমো PIN ১২৩৪`}>
                                        <Input inputMode="numeric" type="password" maxLength={6} value={voiding.pin} onChange={(e) => setVoiding({ ...voiding, pin: e.target.value, err: '' })} className="text-center tracking-[0.4em]" />
                                    </Field>
                                )}
                                {voiding.err && <p className="text-rose-600">{voiding.err}</p>}
                            </>
                        )}
                    </div>
                )}
            </Modal>
            <PrintSheet open={print} onClose={() => setPrint(false)} title={`${p.id} — প্রিন্ট`}>
                <PrintHeader title="কেনার রেকর্ড" sub={`${p.id} · সাপ্লায়ার ইনভয়েস ${p.invoice || '—'} · ${fmtDate(p.at)}`} />
                <div className="mb-2 text-xs">
                    <b>সাপ্লায়ার:</b> {s?.name} · {s?.phone}
                </div>
                <table className="w-full text-xs">
                    <thead>
                        <tr className="border-b border-slate-300 text-left">
                            <th className="py-1">ওষুধ</th>
                            <th>ব্যাচ</th>
                            <th>মেয়াদ</th>
                            <th className="text-right">পরিমাণ</th>
                            <th className="text-right">দর</th>
                            <th className="text-right">দাম</th>
                        </tr>
                    </thead>
                    <tbody>
                        {p.lines.map((l, i) => (
                            <tr key={i} className="border-b border-slate-100">
                                <td className="py-1">{med(l.medicineId)?.brand}</td>
                                <td>{l.batch || '—'}</td>
                                <td>{l.expiry ? fmtDate(l.expiry) : '—'}</td>
                                <td className="text-right">{fmtQty(l.accepted ?? l.qty, l.unit)}</td>
                                <td className="text-right">{taka(l.rate)}</td>
                                <td className="text-right">{taka(lineTotal(l))}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <div className="mt-2 text-right text-sm font-semibold">
                    মোট {taka(p.total)} · দেওয়া {taka(p.paid || 0)} · বাকি {taka(Math.max(0, p.total - (p.paid || 0)))}
                </div>
            </PrintSheet>
        </>
    );
}
