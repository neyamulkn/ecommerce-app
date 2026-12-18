// Sales history — filters (incl. বাকি বিক্রি), detail, reprint, return, Void (permission + reason + audit).
// Sales are never edited directly.

import { lazy, Suspense, useMemo, useState } from 'react';
import { CustomerLink, SupplierLink } from './PartyLink';
import { counterMethods, methodLabel } from '../../mock/slices/pharmacyStock';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Printer, Undo2, ShieldCheck, Lock, Receipt as ReceiptIcon, Ban, CloudOff, RefreshCw, FileText, Plus, HandCoins } from 'lucide-react';
import { pickListOf } from '../../lib/pickLists';
import { shopIdOf, shopOf } from '../../lib/shop';
import { printTable, ymOf, monthName } from '../../ui/ReportPrint';
import { useStore } from '../../mock/store';
import { saleLines, VOID_REASONS, MANAGER_PIN, billDueOf } from '../../mock/slices/pharmacySales';
import { Badge, Button, Card, ChipTabs, Field, Input, PageHeader, Select, StatusBadge, Modal, DetailDrawer, FormPopover } from '../../ui/kit';
import TotalsBar from '../../ui/TotalsBar';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { taka, fmtTime, fmtDate, fmtNum, fmtQty, digits, isToday, cx } from '../../lib/format';
import { Receipt, receiptFromSale } from './Pos';
import { useCounter } from './P1_counter';
import { pharmacyTotalOf, doctorFeeOf } from '../../lib/saleParts';
import { outletName, sessionOutlet } from '../../lib/outlets';
import RowActions from '../../ui/RowActions';
import useCan from '../../lib/useCan';
import { openQuick } from './QuickSheet';
import OutletGate from './OutletGate';

const Returns = lazy(() => import('./Returns'));
const ReturnDrawer = lazy(() => import('./returns/ReturnDrawer'));
const ReturnSlipModal = lazy(() => import('./returns/ReturnSlip'));

const METHOD_BN = { Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Rocket: 'রকেট', Card: 'কার্ড', Split: 'ভাগে', Due: 'বাকি' };
const REFUND_BN = { cash: 'ক্যাশ', due: 'বাকি থেকে বাদ', exchange: 'বদল' };
const STATE_MAP = {
    paid: { bn: 'পরিশোধ', en: 'Paid', tone: 'green' },
    part: { bn: 'আংশিক', en: 'Part paid', tone: 'amber' },
    due: { bn: 'বাকি', en: 'Due', tone: 'red' },
    void: { bn: 'বাতিল', en: 'Void', tone: 'slate' },
};
const SALE_MAP = {
    void: { bn: 'বাতিল', en: 'Void', tone: 'red' },
    returned: { bn: 'ফেরত', en: 'Returned', tone: 'red' },
    override: { bn: 'ম্যানেজার অনুমোদন', en: 'Override', tone: 'amber' },
};

export default function Sales() {
    const store = useStore();
    const { sales, customers, sales_seedLines, sales_overrides, sales_returns, medicineById, sales_voidSale, sales_syncPending, recordDiscountOverride, L } = store;
    const allView = sessionOutlet(store) === 'all'; // owner sees every outlet's bills — each tagged with its shop
    const { can, role, user, cap } = useCounter();
    const navigate = useNavigate();
    // Drill-down from a staff profile: ?staff=<id>[&period=void|due|today|7d] → only that person's bills.
    const [params, setParams] = useSearchParams();
    const canKey = useCan();
    // বিক্রির খাতা — ONE row of tabs: সব বিল · বাকি · ফেরত · বিক্রি বন্ধ (?view=). Taking a return is a drawer, not a tab
    // (owner 2026-11-27: before there were 3 stacked rows — tabs, নতুন ফেরত / লিস্ট / বিক্রি বন্ধ, then chips).
    const canReturn = canKey('pharmacy-returns');
    const v0 = params.get('view');
    const view = v0 === 'due' || ((v0 === 'returns' || v0 === 'quarantine') && canReturn) ? v0 : 'all';
    const setView = (v) => setParams(v === 'all' ? {} : { view: v });
    // the return drawer: ?inv=… (POS / old links / notifications) or ?ret=new (home tile "ফেরত") open it straight away
    const [slipId, setSlipId] = useState(null); // ফেরতের স্লিপ (toast button after a return, or the return drawer)
    const [ret, setRet] = useState(() => (canReturn && (params.get('inv') || params.get('ret')) ? { inv: params.get('inv') || null } : null));
    const closeRet = () => {
        setRet(null);
        if (params.get('inv') || params.get('ret')) (params.delete('inv'), params.delete('ret'), setParams(params, { replace: true }));
    };
    const staffId = params.get('staff');
    const staffRow = staffId ? (store.stk_staff || []).find((u) => u.id === staffId) : null;
    const byStaff = (x) => !staffRow || (x.cashierId ? x.cashierId === staffRow.id : x.cashier === staffRow.name);
    // ONE filter bar (core DataTableFilters): ?period=today|7d (staff profile) · ?period=due|void → ধরন · ?q=INV-… (proof row)
    const p0 = params.get('period') || '';
    const EMPTY = { search: '', period: '', from: '', from_end: '', kind: '', method: '', cashier: '' };
    // opens on আজ (the day's book) unless a link asks for something else (a bill number, a staff member, a ধরন)
    const linked = !!(params.get('q') || staffId || ['due', 'void', 'sync'].includes(p0));
    const [filters, setFilters] = useState({ ...EMPTY, search: params.get('q') || '', period: ['today', '7d'].includes(p0) ? p0 : linked ? '' : 'today', kind: ['due', 'void', 'sync'].includes(p0) ? p0 : '' });
    const { period, kind, method, cashier, search: q } = filters;
    const [open, setOpen] = useState(() => params.get('bill') || null); // ?bill=INV-… → that bill's drawer
    const [reprint, setReprint] = useState(null);
    const [voiding, setVoiding] = useState(null); // { reason, pin, err }
    const [moveTo, setMoveTo] = useState({ id: '', reason: '' }); // "কাস্টমার বদলান" (wrong person picked for a বাকি bill)
    const name = (id) => (id ? customers.find((c) => c.id === id)?.name : null) ?? L('সাধারণ কাস্টমার', 'Walk-in');
    const mName = (m) => (m === 'Split' || m === 'Due' ? L(METHOD_BN[m] || m, m) : methodLabel(m, store.stk_accounts || []));
    // a split sale says what came in each way ("ক্যাশ ৳১৭ + বিকাশ ৳২০"), not just "ভাগে"
    const payLabel = (s) => (s.split?.length ? s.split.map((p) => `${mName(p.method)} ${taka(p.amount)}`).join(' + ') : mName(s.method));
    // "দিয়েছে" = what came in and how: "৳৫০ · ক্যাশ", split "ক্যাশ ৳৩০ + বিকাশ ৳২০", বাকিতে "৳০"
    const paidText = (s) => (s.split?.length ? payLabel(s) : s.method === 'Due' ? taka(s.paid || 0) : `${taka(Math.max(0, (s.paid || 0) - (s.credit || 0)))} · ${mName(s.method)}`);
    const stateOf = (s) => (s.voided ? 'void' : dueOf(s) < 0.01 ? 'paid' : (s.paid || 0) > 0 ? 'part' : 'due');
    // row ⋮ (দেখুন is its own button): the same jobs as the bill drawer, without opening it first
    const rowItems = (s) => {
        const ln = saleLines(s, sales_seedLines, medicineById);
        return [
            ln.length > 0 && { key: 'print', icon: Printer, label: L('আবার প্রিন্ট', 'Reprint'), onSelect: () => setReprint(receiptFromSale(s, ln, customers)) },
            !s.voided && ln.length > 0 && canReturn && { key: 'ret', icon: Undo2, label: L('ফেরত / বদল', 'Return'), onSelect: () => setRet({ inv: s.id }) },
            !s.voided && dueOf(s) > 0.009 && s.customerId > 0 && canKey('pharmacy-dues-collect') && { key: 'due', icon: HandCoins, label: L(`বাকি আদায় — ${taka(dueOf(s))}`, 'Collect due'), onSelect: () => openQuick('collect', { customerId: s.customerId }) },
            !s.voided && !s.returned && { key: 'void', icon: Ban, label: L('বাতিল', 'Void'), danger: true, onSelect: () => (setOpen(s.id), setVoiding({ reason: '', pin: '', err: '' })) },
        ];
    };
    const when = (iso) => (isToday(iso) ? `${L('আজ', 'Today')} ${fmtTime(iso)}` : fmtDate(iso));
    const dueOf = (x) => billDueOf(x, sales_returns); // a return on a বাকি bill cuts its unpaid part
    // small tags under a bill — the same on laptop rows and phone cards. "বদল" explains a "দিয়েছে ৳০" exchange bill.
    const SaleBadges = ({ s, inline }) => {
        const tags = [
            s.rxId && <Badge key="rx" tone="violet">{L('প্রেসক্রিপশন', 'Rx')}</Badge>,
            (s.exchangeOf || s.credit > 0) && <Badge key="ex" tone="green">{L('বদল', 'Exchange')}</Badge>,
            s.voided && <StatusBadge key="void" status="void" map={SALE_MAP} />,
            s.returned && <StatusBadge key="ret" status="returned" map={SALE_MAP} />,
            s.overrideId && <StatusBadge key="ov" status="override" map={SALE_MAP} />,
            s.pendingSync && (
                <Badge key="sync" tone="amber">
                    <CloudOff className="h-3 w-3" /> {L('পাঠানো বাকি', 'Sync pending')}
                </Badge>
            ),
        ].filter(Boolean);
        if (!tags.length) return null;
        return inline ? <>{tags}</> : <span className="mt-0.5 flex flex-wrap gap-1">{tags}</span>;
    };

    const list = useMemo(() => {
        const week = Date.now() - 7 * 86400000;
        const s = q.trim().toLowerCase();
        const day = (x) => String(x.at).slice(0, 10);
        return sales
            // typing a bill no. / name searches EVERY date — a customer brings last week's receipt while the book shows আজ
            .filter((x) => s || (period === 'today' ? isToday(x.at) : period === '7d' ? new Date(x.at) >= week : period === 'this_month' ? day(x).slice(0, 7) === ymOf(0) : period === 'last_month' ? day(x).slice(0, 7) === ymOf(-1) : period === 'custom' ? (!filters.from || day(x) >= filters.from) && (!filters.from_end || day(x) <= filters.from_end) : true))
            .filter((x) => (view !== 'due' || dueOf(x) > 0.009))
            .filter((x) => (kind === 'due' ? dueOf(x) > 0.009 : kind === 'void' ? x.voided : kind === 'sync' ? x.pendingSync : true))
            .filter(byStaff)
            .filter((x) => !method || x.method === method)
            .filter((x) => !cashier || x.cashier === cashier)
            .filter((x) => !s || `${x.id} ${name(x.customerId)} ${x.rxId || ''}`.toLowerCase().includes(s));
    }, [sales, filters, staffId, view, sales_returns]); // eslint-disable-line react-hooks/exhaustive-deps
    const tbl = useLocalTable(list, { perPage: 25, resetOn: [filters, staffId, view] });

    const live = list.filter((x) => !x.voided);
    // ফার্মেসির নিজের বিক্রি — ডাক্তারের ফি আলাদা (lib/saleParts), তাই এখানে যোগ হয় না
    const liveIds = new Set(live.map((x) => x.id));
    const returned = sales_returns.filter((r) => liveIds.has(r.invoiceId)).reduce((a, r) => a + (r.amount || 0), 0); // money that came back on these bills
    const total = live.reduce((a, x) => a + pharmacyTotalOf(x), 0) - returned;
    const docFees = live.reduce((a, x) => a + doctorFeeOf(x), 0);
    const due = live.reduce((a, x) => a + dueOf(x), 0);
    const dueBills = sales.filter((x) => !x.voided && dueOf(x) > 0.009); // the বাকি tab: unpaid bills
    // the মোট বাকি card = the customers' whole khata (old / opening dues too) — the SAME number as Customers and home
    // (before: only unpaid bills, ৳৫৫৩ here vs ৳৬,৭৫৩ there — 2026-11-27)
    const owing = customers.filter((c) => (c.due || 0) > 0.009);
    const allDue = owing.reduce((a, c) => a + c.due, 0);
    // today's returns + cancelled bills — the owner / manager checks these (leak watch); hidden when there are none
    const todayRet = sales_returns.filter((r) => isToday(r.at));
    const todayVoid = sales.filter((x) => x.voided && isToday(x.voided.at));
    const pendingCount = sales.filter((x) => x.pendingSync).length;
    const sale = sales.find((x) => x.id === open);
    const lines = sale ? saleLines(sale, sales_seedLines, medicineById) : [];
    const override = sale?.overrideId ? sales_overrides.find((o) => o.id === sale.overrideId) : null;
    const returns = sale ? sales_returns.filter((r) => r.invoiceId === sale.id) : [];
    const canVoid = can('void');

    // প্রিন্ট — every bill that matches the filters (not just this page), as a record sheet (owner 2026-11-24)
    const periodText =
        period === 'today' ? `আজ (${fmtDate(new Date().toISOString())})` : period === '7d' ? 'গত ৭ দিন' : period === 'this_month' ? `এই মাস (${monthName(0)})` : period === 'last_month' ? `গত মাস (${monthName(-1)})` : period === 'custom' ? `${filters.from ? fmtDate(filters.from) : 'শুরু'} – ${filters.from_end ? fmtDate(filters.from_end) : 'আজ'}` : 'সব সময়';
    const printIt = () =>
        printTable({
            title: view === 'due' ? 'বিক্রির খাতা — বাকির বিল' : 'বিক্রির খাতা',
            period: periodText + (staffRow ? ` · ${staffRow.name}` : ''),
            shop: shopOf(store)?.name,
            headers: ['বিল', 'তারিখ', 'কাস্টমার', 'কিভাবে', 'অবস্থা', 'মোট', 'বাকি'],
            rows: list.map((x) => [x.id, `${fmtDate(x.at)} ${fmtTime(x.at)}`, name(x.customerId), payLabel(x), STATE_MAP[stateOf(x)].bn, taka(x.voided ? 0 : pharmacyTotalOf(x)), taka(x.voided ? 0 : dueOf(x))]),
            totals: [['বিল', fmtNum(live.length)], ['মোট বিক্রি', taka(total)], ...(returned > 0 ? [['ফেরত বাদ', taka(returned)]] : []), ['বাকি', taka(due)]],
            rightFrom: 5,
        });

    const doVoid = () => {
        if (!canVoid) {
            if (voiding.pin !== MANAGER_PIN) return setVoiding({ ...voiding, err: L('PIN ভুল (ডেমো ১২৩৪)', 'Wrong PIN (demo 1234)') });
            recordDiscountOverride({ role, cashier: user, approver: 'Manager (PIN)', reason: voiding.reason, kinds: ['void'], discountPct: 0, cap, amount: sale.total, invoiceId: sale.id });
        }
        sales_voidSale(sale.id, voiding.reason.trim(), { refund: voiding.refund || 'cash' });
        store.pick_addCustom(shopIdOf(store), 'pos.void', voiding.reason); // a new reason → this shop's own list (Admin sees it)
        setVoiding(null);
    };

    return (
        <div>
            <PageHeader
                title="বিক্রির খাতা"
                en="Sales"
                subtitle={L('বিল সরাসরি বদলানো যায় না — ভুল হলে ফেরত / বদল, বা পুরো বিল বাতিল', 'No direct edit — use Return / Exchange or Void')}
                actions={
                    <>
                        {pendingCount > 0 && (
                            <Button variant="outline" onClick={sales_syncPending}>
                                <RefreshCw className="h-4 w-4" /> {L('সার্ভারে পাঠান', 'Sync')} ({digits(pendingCount)})
                            </Button>
                        )}
                        {(view === 'all' || view === 'due') && (
                            <Button variant="outline" onClick={printIt}>
                                <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                            </Button>
                        )}
                        {/* the one door to take a return when the bill is not open (the bill drawer has its own button) */}
                        {canReturn && (
                            <Button variant="outline" onClick={() => setRet({ inv: null })}>
                                <Undo2 className="h-4 w-4" /> {L('ফেরত নিন', 'Take a return')}
                            </Button>
                        )}
                    </>
                }
                primary={{ label: L('নতুন বিক্রি', 'New sale'), icon: Plus, to: '/pharmacy/pos' }}
            />

            {staffRow && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
                    {L(`শুধু ${staffRow.name}-এর বিল`, `Only ${staffRow.name}'s bills`)}
                    <button onClick={() => navigate(`/pharmacy/staff/${staffRow.id}`)} className="min-h-9 font-medium underline">{L('প্রোফাইলে ফিরুন', 'Back to profile')}</button>
                    <button onClick={() => { params.delete('staff'); params.delete('period'); setParams(params); }} className="ml-auto min-h-9 rounded-lg px-2 hover:bg-brand-100">✕ {L('সবার বিল', 'Everyone')}</button>
                </div>
            )}
            {/* the answer for the bills in view (follows the filters + print): sales and what is still owed — bill count
                folded into the small line, no card of its own (owner 2026-11-26: only what helps) */}
            {/* only numbers that lead to a job (TotalsBar rule): the period's sales (follows the date filter, opens on আজ),
                the whole বাকি khata → collect, and today's returns / cancels → check (owner/manager, only when there are any) */}
            <TotalsBar
                data-tour="sales-totals"
                className={todayRet.length + todayVoid.length > 0 && canReturn ? 'sm:max-w-4xl' : 'sm:max-w-2xl'}
                items={[
                    { key: 'total', label: period === 'today' && !q ? L('আজকের বিক্রি', 'Sales today') : L('বিক্রি', 'Sales'), value: taka(total), tone: 'brand', sub: [L(`${fmtNum(live.length)}টা বিল`, `${live.length} bills`), returned > 0 && L(`ফেরত ${taka(returned)} বাদে`, `after ${taka(returned)} returns`), docFees > 0 && L(`ডাক্তারের ফি ${taka(docFees)} আলাদা`, `doctor fees ${taka(docFees)} apart`)].filter(Boolean).join(' · ') },
                    { key: 'due', label: L('মোট বাকি', 'Total due'), value: taka(allDue), tone: allDue > 0.009 ? 'amber' : 'default', sub: allDue > 0.009 ? L(`${fmtNum(owing.length)} জনের কাছে — আদায় করুন`, `${owing.length} people — collect`) : L('কারো কাছে বাকি নেই', 'Nobody owes'), subTo: allDue > 0.009 ? '/pharmacy/customers' : undefined, active: view === 'due', onClick: () => setView(view === 'due' ? 'all' : 'due') },
                    canReturn && todayRet.length + todayVoid.length > 0 && { key: 'ret', label: L('আজ ফেরত / বাতিল', 'Returns / voids today'), value: taka(todayRet.reduce((a, r) => a + (r.amount || 0), 0) + todayVoid.reduce((a, x) => a + (x.total || 0), 0)), tone: 'red', sub: [todayRet.length && L(`${fmtNum(todayRet.length)} ফেরত`, `${todayRet.length} returns`), todayVoid.length && L(`${fmtNum(todayVoid.length)} বাতিল`, `${todayVoid.length} voids`)].filter(Boolean).join(' · ') + L(' — দেখে নিন', ' — check'), active: view === 'returns', onClick: () => setView(view === 'returns' ? 'all' : 'returns') },
                ]}
            />

            <ChipTabs
                className="mb-3"
                value={view}
                onChange={setView}
                aria-label={L('বিক্রির খাতার ভাগ', 'Sales views')}
                items={[
                    { value: 'all', label: L('সব বিল', 'All bills') },
                    { value: 'due', label: L('বাকি', 'Due'), count: dueBills.length || undefined },
                    ...(canReturn
                        ? [
                              { value: 'returns', label: L('ফেরত', 'Returns'), count: sales_returns.length || undefined },
                              { value: 'quarantine', label: L('বিক্রি বন্ধ', 'Quarantine'), count: (store.sales_quarantine || []).filter((x) => x.status === 'held').length || undefined },
                          ]
                        : []),
                ]}
            />

            {(view === 'returns' || view === 'quarantine') && (
                <Suspense fallback={null}>
                    <OutletGate sell>
                        <Returns tab={view === 'returns' ? 'list' : 'quarantine'} onPrint={setSlipId} onNew={() => setRet({ inv: null })} onBill={(id) => (setView('all'), setOpen(id))} />
                    </OutletGate>
                </Suspense>
            )}

            {view !== 'returns' && view !== 'quarantine' && (
            <>
            <DataTableFilters
                variant="dropdown"
                title="বিলের লিস্ট"
                className="mb-3"
                manual={false}
                debounceMs={250}
                filters={filters}
                setFilters={setFilters}
                onReset={() => setFilters(EMPTY)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('বিল নম্বর / কাস্টমার', 'Invoice / customer') },
                    { name: 'period', type: 'select', showInToolbar: true, label: L('তারিখ', 'Date'), placeholder: L('সব সময়', 'All time'), options: [{ value: 'today', label: L('আজ', 'Today') }, { value: '7d', label: L('গত ৭ দিন', 'Last 7 days') }, { value: 'this_month', label: L('এই মাস', 'This month') }, { value: 'last_month', label: L('গত মাস', 'Last month') }, { value: 'custom', label: L('তারিখ বাছুন', 'Custom range') }] },
                    ...(period === 'custom' ? [{ name: 'from', type: 'date-range', label: L('কবে থেকে কবে', 'Range') }] : []),
                    { name: 'kind', type: 'select', label: L('ধরন', 'Type'), placeholder: L('সব বিল', 'All bills'), options: [{ value: 'due', label: L('বাকি বিক্রি', 'Due sales') }, { value: 'void', label: L('বাতিল', 'Void') }, ...(pendingCount ? [{ value: 'sync', label: L('পাঠানো বাকি', 'Pending sync') }] : [])] },
                    { name: 'method', type: 'select', label: L('মাধ্যম', 'Method'), placeholder: L('সব মাধ্যম', 'All methods'), options: [...counterMethods(store.stk_accounts || []), 'Split', 'Due'].map((m) => ({ value: m, label: mName(m) })) },
                    { name: 'cashier', type: 'select', label: L('কর্মী', 'Staff'), placeholder: L('সবাই', 'Everyone'), options: [...new Set(sales.map((x) => x.cashier).filter(Boolean))].map((c) => ({ value: c, label: c })) },
                ]}
            />

            {/* 5 columns — the whole row fits a laptop with the side menu (before 9: কাজ was cut off). কর্মী and the
                way it was paid sit under the number; everything else is in the bill drawer. */}
            {q.trim() && period && <p className="mb-2 text-xs text-muted">{L('খোঁজা হলো সব তারিখের বিলে — তারিখের বাছাই এখন ধরা হয়নি।', 'Searched bills of every date — the date filter is ignored while searching.')}</p>}
            <DataTable
                columns={[
                    { label: L('বিল', 'Invoice'), width: '210px' },
                    { label: L('কাস্টমার', 'Customer'), width: '260px' },
                    { label: L('মোট', 'Total'), width: '200px', className: 'text-right' },
                    { label: L('অবস্থা', 'Status'), width: '120px' },
                    { label: L('কাজ', 'Actions'), width: '130px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(x) => x.id}
                notFoundMessage={L('কোনো বিক্রি পাওয়া যায়নি — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।', 'No sales found')}
                renderRow={(s) => (
                    <DataTableRow key={s.id} onClick={() => setOpen(s.id)} className={cx('cursor-pointer', s.voided && 'opacity-60')}>
                        <DataTableCell>
                            <span className={cx('font-medium', s.voided && 'line-through')}>{s.id}</span>
                            <span className="block text-xs text-muted">{when(s.at)}</span>
                            <SaleBadges s={s} />
                        </DataTableCell>
                        <DataTableCell truncate>
                            <CustomerLink id={s.customerId} className="block truncate">{name(s.customerId)}</CustomerLink>
                            <div className="truncate text-xs text-muted">
                                {s.cashier}
                                {allView && <span className="text-brand-700"> · {outletName(store, s.outletId || 'main').split(' — ')[0]}</span>}
                            </div>
                        </DataTableCell>
                        <DataTableCell className="text-right">
                            <div className="font-semibold tabular-nums">{taka(s.total)}</div>
                            <div className="truncate text-xs tabular-nums text-muted">{paidText(s)}</div>
                        </DataTableCell>
                        <DataTableCell>
                            {dueOf(s) > 0.009 && !s.voided ? (
                                <span className="text-sm font-medium tabular-nums text-amber-700">
                                    {L('বাকি', 'Due')} {taka(dueOf(s))}
                                </span>
                            ) : (
                                <StatusBadge status={stateOf(s)} map={STATE_MAP} />
                            )}
                        </DataTableCell>
                        <DataTableCell>
                            <RowActions onView={() => setOpen(s.id)} items={rowItems(s)} />
                        </DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(s) => (
                    <button className="block w-full text-left" onClick={() => setOpen(s.id)}>
                        <Card className={cx('flex items-center gap-3 p-3.5 transition hover:border-brand-500', s.voided && 'opacity-60')}>
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                    <span className={s.voided ? 'line-through' : ''}>
                                        {s.id} · <CustomerLink id={s.customerId}>{name(s.customerId)}</CustomerLink>
                                    </span>
                                    <SaleBadges s={s} inline />
                                </div>
                                <div className="text-xs text-muted">
                                    {when(s.at)} · {digits(s.items)} {L('আইটেম', 'items')} · {s.cashier}
                                    {allView && <> · <span className="font-medium text-brand-700">{outletName(store, s.outletId || 'main').split(' — ')[0]}</span></>}
                                </div>
                                <div className="truncate text-xs tabular-nums text-slate-600">{L('দিয়েছে', 'Paid')} {paidText(s)}</div>
                            </div>
                            <div className="w-24 shrink-0 text-right">
                                <div className="font-semibold tabular-nums">{taka(s.total)}</div>
                                {dueOf(s) > 0.009 ? (
                                    <div className="text-[11px] text-amber-700">
                                        {L('বাকি', 'Due')} {taka(dueOf(s))}
                                    </div>
                                ) : (
                                    <StatusBadge status={stateOf(s)} map={STATE_MAP} className="mt-0.5" />
                                )}
                            </div>
                        </Card>
                    </button>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
            </>
            )}


            {/* DetailDrawer: sale detail beside the list. Void / Reprint replace it (never stacked). */}
            <DetailDrawer
                open={!!sale && !reprint && !voiding}
                onClose={() => setOpen(null)}
                title={sale ? `${sale.id} · ${name(sale.customerId)}` : ''}
                subtitle={sale ? `${when(sale.at)} · ${taka(sale.total)}` : ''}
                actions={
                    sale && (
                        <div className="space-y-2">
                        {/* a বাকি bill: take the money right here (the same বাকি আদায় sheet as the dashboard, customer already picked) */}
                        {dueOf(sale) > 0.009 && sale.customerId > 0 && canKey('pharmacy-dues-collect') && (
                            <Button className="w-full" onClick={() => (setOpen(null), openQuick('collect', { customerId: sale.customerId }))}>
                                <HandCoins className="h-4 w-4" /> {L(`বাকি আদায় — ${taka(dueOf(sale))}`, `Collect due — ${taka(dueOf(sale))}`)}
                            </Button>
                        )}
                        <div className="grid grid-cols-3 gap-2">
                            <Button variant="outline" onClick={() => setReprint(receiptFromSale(sale, lines, customers))} disabled={!lines.length}>
                                <Printer className="h-4 w-4" /> {L('আবার প্রিন্ট', 'Reprint')}
                            </Button>
                            {/* the return form takes this drawer's place ("← বিল" brings the bill back) — never stacked */}
                            <Button variant="outline" onClick={() => (setOpen(null), setRet({ inv: sale.id, back: true }))} disabled={!lines.length || !!sale.voided || !canReturn}>
                                <Undo2 className="h-4 w-4" /> {L('ফেরত / বদল', 'Return')}
                            </Button>
                            <Button variant="danger" onClick={() => setVoiding({ reason: '', pin: '', err: '' })} disabled={!!sale.voided || !!sale.returned}>
                                <Ban className="h-4 w-4" /> {L('বাতিল', 'Void')}
                            </Button>
                        </div>
                        </div>
                    )
                }
            >
                {sale && (
                    <div className="space-y-4 text-sm">
                        {sale.voided ? (
                            <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800 ring-1 ring-rose-200">
                                <b>{L('বাতিল', 'Void')}</b> · {fmtDate(sale.voided.at)} {fmtTime(sale.voided.at)} · {sale.voided.by} · {sale.voided.reason} — {L('স্টক ব্যাচে ফিরেছে', 'stock returned to batch')}
                            </div>
                        ) : (
                            <div className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {L('বিল সরাসরি বদলানো যায় না — ভুল হলে ফেরত/বদল করুন, পুরো বিল ভুল হলে বাতিল, যাতে স্টক ও হিসাব ঠিক থাকে।', 'No direct edit — use Return/Exchange, or Void the whole invoice, so stock and accounts stay audited.')}
                            </div>
                        )}
                        <div className="flex flex-wrap gap-2 text-xs">
                            <Badge>
                                {fmtDate(sale.at)} {fmtTime(sale.at)}
                            </Badge>
                            <Badge>
                                {L('ক্যাশিয়ার', 'Cashier')}: {sale.cashier}
                            </Badge>
                            {sale.rxId && (
                                <Badge tone="violet">
                                    {L('প্রেসক্রিপশন', 'Rx')} {sale.rxId}
                                </Badge>
                            )}
                            {sale.rxRef && !sale.rxId && (
                                <Badge tone="violet">
                                    <FileText className="h-3 w-3" /> {sale.rxRef.rxCode} · {sale.rxRef.prescriber}
                                </Badge>
                            )}
                            {sale.exchangeOf && (
                                <Badge tone="green">
                                    {L('বদল —', 'Exchange of')} {sale.exchangeOf}
                                </Badge>
                            )}
                            {sale.quoteId && (
                                <Badge tone="blue">
                                    {L('কোটেশন', 'Quote')} {sale.quoteId}
                                </Badge>
                            )}
                            {sale.pendingSync && <Badge tone="amber">{L('অফলাইন — সার্ভারে পাঠানো বাকি', 'Offline — sync pending')}</Badge>}
                            {/* wrong customer picked (a বাকি bill on the wrong khata): move the bill — and its due — to the right person */}
                            {!sale.voided && canVoid && (
                                <FormPopover
                                    title={L('বিলের কাস্টমার বদলান', 'Change the bill’s customer')}
                                    placement="bottom-start"
                                    saveText={L('বদলান', 'Change')}
                                    saveDisabled={!moveTo.id || !moveTo.reason.trim()}
                                    onOpenChange={(o) => o && setMoveTo({ id: '', reason: '' })}
                                    onSave={() => store.fix_moveSaleCustomer(sale.id, Number(moveTo.id), moveTo.reason.trim())}
                                    trigger={({ ref, props }) => (
                                        <button ref={ref} {...props} type="button" className="min-h-7 rounded-full px-2 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
                                            {L('কাস্টমার বদলান', 'Change customer')}
                                        </button>
                                    )}
                                >
                                    {dueOf(sale) > 0.009 && <p className="mb-2 text-xs text-muted">{L(`বিলের বাকি ${taka(dueOf(sale))} ${name(sale.customerId)}-এর খাতা থেকে নতুন কাস্টমারের খাতায় যাবে।`, `The bill's due moves to the new customer.`)}</p>}
                                    <Field label={L('ঠিক কাস্টমার', 'Right customer')}>
                                        <Select value={moveTo.id} onChange={(e) => setMoveTo({ ...moveTo, id: e.target.value })}>
                                            <option value="">{L('বাছুন', 'Pick')}</option>
                                            {customers
                                                .filter((x) => x.id !== sale.customerId && !x.archived && !(x.id === 0 && dueOf(sale) > 0.009)) // a walk-in has no khata for a due
                                                .map((x) => (
                                                    <option key={x.id} value={x.id}>
                                                        {x.id === 0 ? L('সাধারণ কাস্টমার', 'Walk-in') : `${x.name}${x.phone ? ` · ${x.phone}` : ''}`}
                                                    </option>
                                                ))}
                                        </Select>
                                    </Field>
                                    <Field label={L('কারণ (লিখতেই হবে)', 'Reason (required)')}>
                                        <Input value={moveTo.reason} onChange={(e) => setMoveTo({ ...moveTo, reason: e.target.value })} placeholder={L('যেমন: একই নামের ভুল জন', 'e.g. same name, wrong person')} />
                                    </Field>
                                </FormPopover>
                            )}
                        </div>
                        {sale.customerMoved && (
                            <p className="text-xs text-muted">
                                {L('কাস্টমার বদলানো', 'Customer changed')}: {name(sale.customerMoved.from)} → {name(sale.customerId)} · {sale.customerMoved.by} · {sale.customerMoved.reason}
                            </p>
                        )}
                        {lines.length ? (
                            <ul className="divide-y divide-line rounded-xl border border-line">
                                {lines.map((l, i) => (
                                    <li key={i} className="flex items-center justify-between gap-2 p-3">
                                        <div className="min-w-0">
                                            <div className="truncate font-medium">{l.med.brand}</div>
                                            <div className="text-xs text-muted">
                                                {l.unit && l.qty ? fmtQty(l.qty, l.unit) : fmtQty(l.baseQty, l.med.pack)}
                                                {l.price != null && ` · ${L('দাম বদল', 'Price changed')} ${taka(l.price)}`}
                                                {sale.returned?.[l.medicineId] ? ` · ${L('ফেরত', 'Returned')} ${fmtQty(sale.returned[l.medicineId], l.med.pack)}` : ''}
                                            </div>
                                        </div>
                                        <span className="tabular-nums">{taka(l.amount)}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="rounded-xl bg-amber-50 p-3 text-amber-800">{L('এই পুরোনো বিলে আইটেমের বিস্তারিত রাখা নেই।', 'Item details are not stored for this old invoice.')}</p>
                        )}
                        <dl className="space-y-1">
                            {sale.discount > 0 && <Row k={L('ছাড়', 'Discount')} v={`− ${taka(sale.discount)}`} />}
                            {sale.roundOff ? <Row k={L('রাউন্ডিং', 'Rounding')} v={taka(sale.roundOff)} /> : null}
                            {sale.credit > 0 && <Row k={L('বদলের জমা', 'Exchange credit')} v={`− ${taka(sale.credit)}`} />}
                            <Row k={L('মোট', 'Total')} v={<b>{taka(sale.total)}</b>} />
                            {sale.split?.length ? sale.split.map((p) => <Row key={p.method} k={`${L('পেয়েছি', 'Paid')} · ${mName(p.method)}`} v={taka(p.amount)} />) : <Row k={sale.method === 'Due' ? L('পেয়েছি', 'Paid') : `${L('পেয়েছি', 'Paid')} · ${mName(sale.method)}`} v={taka(sale.paid)} />}
                            {dueOf(sale) > 0.009 && <Row k={L('বাকি', 'Due')} v={<span className="text-amber-700">{taka(dueOf(sale))}</span>} />}
                            {sale.profit != null && can('view_cost') && <Row k={L('লাভ', 'Profit')} v={taka(sale.profit)} />}
                        </dl>
                        {sale.creditApproval && (
                            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
                                {L('বাকির সীমা পার অনুমোদন', 'Credit limit approval')}: {sale.creditApproval}
                            </p>
                        )}
                        {override && (
                            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
                                <div className="flex items-center gap-1.5 font-semibold">
                                    <ShieldCheck className="h-3.5 w-3.5" /> {L('ম্যানেজার অনুমোদন', 'Manager override')} {override.id}
                                </div>
                                {digits(override.discountPct)}% {L('ছাড়', 'discount')} ({override.role} {L('সীমা', 'limit')} {override.cap === Infinity || override.cap == null ? '∞' : `${digits(override.cap)}%`}) · {L('অনুমোদন', 'Approved by')}: {override.approver} · {L('কারণ', 'Reason')}: {override.reason}
                            </div>
                        )}
                        {returns.length > 0 && (
                            <div>
                                <div className="mb-1 font-medium">{L('ফেরত', 'Returns')}</div>
                                {returns.map((r) => (
                                    <div key={r.id} className="flex justify-between text-xs text-muted">
                                        <span>
                                            {r.id} · {fmtDate(r.at)} · {r.dueCut > 0 ? `${L('বাকি থেকে কাটা', 'off due')} ${taka(r.dueCut)}${r.back > 0 ? ` + ${L(REFUND_BN[r.refund] || r.refund, r.refund)} ${taka(r.back)}` : ''}` : L(REFUND_BN[r.refund] || r.refund, r.refund)}
                                        </span>
                                        <span className="tabular-nums">{taka(r.amount)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </DetailDrawer>

            {/* Modal: void is irreversible (reason + PIN when needed). */}
            <Modal
                open={!!voiding && !!sale}
                onClose={() => setVoiding(null)}
                mobile="sheet"
                dirty={!!voiding?.reason.trim() || !!voiding?.pin}
                title={`${L('বিল বাতিল', 'Void')} — ${sale?.id || ''}`}
                footer={
                    <Button variant="danger" size="lg" className="w-full" disabled={!voiding?.reason.trim() || (!canVoid && !voiding?.pin)} onClick={doVoid}>
                        <Ban className="h-4 w-4" /> {L('হ্যাঁ, বাতিল করুন', 'Confirm void')}
                    </Button>
                }
            >
                {voiding && sale && (
                    <div className="space-y-3 text-sm">
                        <p className="rounded-xl bg-rose-50 p-3 text-rose-800 ring-1 ring-rose-200">
                            {L('পুরো বিল বাতিল হবে:', 'The whole invoice is cancelled:')} {taka(sale.total)} · {L('স্টক যে ব্যাচ থেকে গিয়েছিল সেখানে ফিরবে', 'stock returns to its batches (movement "Void")')}
                            {dueOf(sale) > 0 && ` · ${L('কাস্টমারের বাকি', 'customer due')} −${taka(dueOf(sale))}`}। {L('অডিট লগে লেখা থাকবে।', 'Audited.')}
                        </p>
                        {/* Earlier day's bill with money taken: that money is in a closed day — say how it goes back. */}
                        {new Date(sale.at).toDateString() !== new Date().toDateString() && sale.paid > 0 && (
                            <div>
                                <div className="mb-1.5 text-[13px] font-medium text-slate-700">
                                    {L(`এটা ${fmtDate(sale.at)}-এর বিল — কাস্টমারের ${taka(sale.paid)} কীভাবে ফেরত দেবেন?`, `Earlier day's bill — how is ${taka(sale.paid)} returned?`)}
                                </div>
                                <div className="grid gap-1.5">
                                    {[
                                        ['cash', L('ড্রয়ার থেকে ক্যাশ ফেরত', 'Cash from today’s drawer'), L('আজকের দিনশেষে “তোলা টাকা / ফেরত”-এ যোগ হবে', 'Shown as cash out today')],
                                        ...(sale.customerId ? [['advance', L('কাস্টমারের অগ্রিমে রাখুন', 'Keep as customer advance'), L('পরের বিলে নিজে থেকে কাটবে', 'Comes off the next bill')]] : []),
                                        ['none', L('অ্যাপের বাইরে মিটিয়েছি', 'Settled outside'), L('যেমন bKash-এ ফেরত পাঠিয়েছেন — শুধু লেখা থাকবে', 'e.g. sent by bKash — recorded only')],
                                    ].map(([v, l, h]) => (
                                        <button key={v} type="button" aria-pressed={(voiding.refund || 'cash') === v} onClick={() => setVoiding({ ...voiding, refund: v })} className={cx('min-h-12 rounded-xl px-3 py-1.5 text-left ring-1', (voiding.refund || 'cash') === v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                            <span className="block font-medium">{l}</span>
                                            <span className="block text-xs opacity-80">{h}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                            {pickListOf(store, 'pos.void', shopIdOf(store)).map((r) => (
                                <button key={r} type="button" onClick={() => setVoiding({ ...voiding, reason: r })} className={cx('min-h-11 rounded-full px-3 ring-1', voiding.reason === r ? 'bg-ink text-white ring-ink' : 'ring-line')}>
                                    {r}
                                </button>
                            ))}
                        </div>
                        <Field label={L('কারণ (লিখতেই হবে)', 'Reason (required)')}>
                            <Input value={voiding.reason} onChange={(e) => setVoiding({ ...voiding, reason: e.target.value })} />
                        </Field>
                        {canVoid ? (
                            <p className="flex items-center gap-1.5 text-xs text-emerald-700">
                                <ShieldCheck className="h-3.5 w-3.5" /> {role} — {L('বাতিল করার অনুমতি আছে', 'has void permission')}
                            </p>
                        ) : (
                            <Field label={L('ম্যানেজারের PIN', 'Manager PIN')} hint={L(`${role}-এর বাতিল করার অনুমতি নেই · ডেমো PIN ১২৩৪`, `${role} cannot void · demo PIN 1234`)}>
                                <Input inputMode="numeric" type="password" maxLength={6} value={voiding.pin} onChange={(e) => setVoiding({ ...voiding, pin: e.target.value, err: '' })} className="text-center tracking-[0.4em]" />
                            </Field>
                        )}
                        {voiding.err && <p className="text-rose-600">{voiding.err}</p>}
                    </div>
                )}
            </Modal>

            {/* ফেরত / বদল — one drawer (returns/ReturnDrawer.jsx); a key per bill so each opening starts clean */}
            {ret && (
                <Suspense fallback={null}>
                    <ReturnDrawer key={ret.inv || 'find'} open invoiceId={ret.inv} onClose={closeRet} onPrint={setSlipId} onBack={ret.back ? () => (setRet(null), setOpen(ret.inv)) : undefined} />
                </Suspense>
            )}

            {slipId && (
                <Suspense fallback={null}>
                    <ReturnSlipModal returnId={slipId} onClose={() => setSlipId(null)} />
                </Suspense>
            )}

            {/* Modal: receipt preview + print. */}
            <Modal open={!!reprint} onClose={() => setReprint(null)} mobile="sheet" closeOnOutside title={`${L('আবার প্রিন্ট', 'Reprint')} — ${reprint?.id || ''}`}>
                {reprint && <Receipt data={reprint} onNew={() => setReprint(null)} />}
            </Modal>
        </div>
    );
}

const Row = ({ k, v }) => (
    <div className="flex justify-between">
        <dt className="text-muted">{k}</dt>
        <dd className="tabular-nums">{v}</dd>
    </div>
);
