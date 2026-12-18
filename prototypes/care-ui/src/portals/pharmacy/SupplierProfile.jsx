// One supplier, everything with it, on one page — /pharmacy/suppliers/:id (owner 2026-11-26: the same kind of page the
// supplier side has for a pharmacy, portals/supplier/PharmacyProfile.jsx; frame ui/PartyProfile.jsx). It replaces the
// old side drawer of the supplier list. Built from what a shop owner really asks about one supplier, in that order:
//   header     — one tap: অর্ডার দিন · টাকা দিন · কল · মেসেজ (on the app) / WhatsApp (off the app)
//   ওভারভিউ    — the numbers at one glance (দেনা + limit, মোট কেনা, টাকা দিয়েছি, রিটার্ন ও ক্লেইম, শেষ কেনা) and
//                "এখন যা করার": MR orders / their "আপনি দিয়েছেন" to confirm, goods on the way, old bills past the credit
//                days, cheques going to the bank, the month statement, claims waiting, SR coming today; then this month
//   অর্ডার · ওষুধ · পেমেন্ট · রিটার্ন ও ক্লেইম · হিস্ট্রি · ক্রেডিট ও অফার (tab names = the trade's own English words in
//   Bangla letters, same as the supplier side)
// Nothing is calculated twice: orders = orderRows (the order page's list), money = useLedger / LedgerSummary / Statement
// (Suppliers.jsx), credit = P2DealsCredit, SR day = srToday, bills = the কেনার খাতা rule (total − paid).
// Real build: GET /api/v1/pharmacy/suppliers/{id} (card + counts) + one endpoint per tab (all exist as lists today,
// filtered by supplier_id).

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ClipboardPen, Wallet, Phone, MessageCircle, MessagesSquare, AlertTriangle, CheckCircle2, ChevronRight, Truck, XCircle, Receipt, Undo2, Pill, History, BadgePercent, LayoutDashboard, ClipboardList, MapPin, Star, Pencil, Trash2, PackagePlus, FileText } from 'lucide-react';
import { useStore } from '../../mock/store';
import useCan from '../../lib/useCan';
import { Badge, Button, Card, Drawer, EmptyState, Input, Select, confirmAsk } from '../../ui/kit';
import PartyProfile from '../../ui/PartyProfile';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import TradeChat from '../../ui/TradeChat';
import { useTab } from '../admin/common';
import { moneyAccounts } from '../../mock/slices/finance';
import { pairKey, unreadOf } from '../../mock/slices/tradeChat';
import { OUR_OUTLET, sharesBook } from '../../mock/supplierSync';
import { P2DealsCredit } from './P2_SupplierNetwork';
import { SupplierHotDeals } from './flows/Connections';
import { MrOrders } from './PurchaseOrders';
import { srToday } from './auto/srDay';
import { orderRows, ORDER_STATUS } from './orderRows';
import { supplierHistoryOf, SUP_HISTORY_KINDS } from './supplierHistory';
import { supplierData, supplierTodo, dueOf, ageOf } from './supplierBook';
import PayForm from './SupplierPayForm';
import { STATUS, SupplierForm, BookSync, FieldCashConfirm, fieldCashPending, InviteBox, LedgerSummary, Ledger, useLedger, Schemes, Statement, Benefits, chequesToWatch } from './Suppliers';
import { taka, fmtDate, fmtTime, fmtNum, fmtQty, daysFromNow, daysUntil, cx, digits } from '../../lib/format';

const tk = (n) => taka(Math.round(n || 0));
const waTo = (phone, text = '') => `https://wa.me/${String(phone || '').replace(/\D/g, '').replace(/^0/, '880')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
const WHEN_OPTS = [
    { value: '7', label: '৭ দিন' },
    { value: '30', label: '৩০ দিন' },
    { value: '90', label: '৩ মাস' },
];
const inWhen = (at, days) => !days || daysUntil(String(at).slice(0, 10)) > -Number(days);

export default function SupplierProfile() {
    const { id } = useParams();
    const st = useStore();
    const { L } = st;
    const can = useCan();
    const nav = useNavigate();
    const s = (st.suppliers || []).find((x) => String(x.id) === String(id));
    const [paying, setPaying] = useState(false);
    const [talking, setTalking] = useState(false);
    const [editing, setEditing] = useState(false);
    const [, setTab] = useTab('overview');
    const ledger = useLedger(s || { id: null });

    const data = useMemo(() => (s ? supplierData(st, s) : null), [st, s]);

    if (!s)
        return <EmptyState icon={Truck} title={L('এই সাপ্লায়ার খাতায় নেই', 'Supplier not found')} text={L('হয়তো মুছে ফেলা হয়েছে, বা লিংক ভুল।', 'Maybe removed, or the link is wrong.')} actionLabel={L('সব সাপ্লায়ার', 'All suppliers')} to="/pharmacy/suppliers" />;

    const onApp = s.status === 'connected';
    const unread = unreadOf(st, pairKey(s.id), 'pharmacy');
    const claimsOpen = data.claims.filter((c) => c.status === 'submitted').length + data.challans.filter((c) => c.status === 'sent').length;
    const nReturns = data.returns.length + data.claims.length + data.challans.length;
    const credited = data.returns.reduce((a, r) => a + (r.value || 0), 0) + data.claims.filter((c) => c.status === 'accepted').reduce((a, c) => a + (c.credit || 0), 0) + data.challans.filter((c) => c.status === 'credited').reduce((a, c) => a + (c.credit || 0), 0);
    const stStatus = data.statement && (st.stk_statementResults?.[data.statement.id]?.status || data.statement.pharmacyStatus);

    // "এখন যা করার" — supplierBook.js (the quick drawer shows the same list)
    const todo = supplierTodo(st, s, data, { L, stStatus, claimsOpen, pay: () => setPaying(true) });
    const confirmWaiting = (st.purchaseOrders || []).filter((p) => p.supplierId === s.id && p.pharmacyId === 'shifa' && p.status === 'proposed').length + fieldCashPending(st, s.id).length + (sharesBook(s.id) ? (st.sup_collections || []).filter((c) => c.outletId === OUR_OUTLET && c.status === 'pending').length : 0);

    // one-tap jobs at the top right — on a phone a row of 4 tiles, icon over the word (same as the supplier side)
    const tile = '!h-14 flex-col !gap-0.5 !px-1 !text-xs sm:!h-11 sm:flex-row sm:!gap-1.5 sm:!px-4 sm:!text-sm';
    const btn = cx('inline-flex items-center justify-center rounded-xl border border-line font-medium hover:bg-slate-50', tile);
    const actions = (
        <>
            {can('pharmacy-buy-list') && (
                <Button onClick={() => nav(`/pharmacy/buy-list/new?sup=${s.id}`)} className={tile}>
                    <ClipboardPen className="h-4 w-4 shrink-0" /> {L('অর্ডার দিন', 'Order')}
                </Button>
            )}
            <Button variant="outline" onClick={() => setPaying(true)} className={tile}>
                <Wallet className="h-4 w-4 shrink-0" /> {L('টাকা দিন', 'Pay')}
            </Button>
            {s.phone && (
                <a href={`tel:${s.phone}`} className={btn}>
                    <Phone className="h-4 w-4 shrink-0" /> {L('কল', 'Call')}
                </a>
            )}
            {/* on the app → মেসেজ (the in-app chat, drawer + full page link); off the app → WhatsApp opens directly */}
            {onApp ? (
                <button type="button" onClick={() => setTalking(true)} className={cx(btn, 'relative text-emerald-700 hover:bg-emerald-50')}>
                    <MessagesSquare className="h-4 w-4 shrink-0" /> {L('মেসেজ', 'Message')}
                    {unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[11px] text-white">{digits(unread)}</span>}
                </button>
            ) : (
                s.phone && (
                    <a href={waTo(s.phone)} target="_blank" rel="noreferrer" className={cx(btn, 'text-emerald-700 hover:bg-emerald-50')}>
                        <MessageCircle className="h-4 w-4 shrink-0" /> WhatsApp
                    </a>
                )
            )}
        </>
    );

    // the numbers at one glance — since the first bill; each cell opens its tab
    const firstBill = data.bills[data.bills.length - 1];
    const cell = 'rounded-xl bg-slate-50 p-3 text-left hover:bg-slate-100';
    const Cell = ({ to, label, value, tone, children, className }) => (
        <button type="button" onClick={() => setTab(to)} className={cx(cell, className)}>
            <div className="text-xs text-muted">{label}</div>
            <div className={cx('text-lg font-semibold tabular-nums', tone)}>{value}</div>
            {children}
        </button>
    );
    const oldest = data.openBills.reduce((m, b) => Math.max(m, b.days), 0);
    const summary = (
        <Card className="grid grid-cols-2 gap-2 p-2 lg:grid-cols-5">
            <Cell to="money" label={s.due < 0 ? L('অগ্রিম দেওয়া', 'Advance paid') : L('মোট দেনা', 'Payable')} value={tk(Math.abs(s.due))} tone={s.due > 0 ? 'text-amber-700' : s.due < 0 ? 'text-emerald-700' : ''} className="col-span-2 lg:col-span-1">
                {data.openBills.length > 0 && (
                    <div className={cx('mt-0.5 inline-block rounded-md px-1.5 text-[11px] ring-1', data.late.length ? 'bg-rose-50 text-rose-700 ring-rose-200' : 'bg-white text-slate-600 ring-line')}>
                        {L(`পুরোনো বিল ${digits(oldest)} দিনের`, `Oldest bill ${oldest} days`)}
                        {data.terms.termsDays ? L(` · শর্ত ${digits(data.terms.termsDays)}`, ` · terms ${data.terms.termsDays}`) : ''}
                    </div>
                )}
                {data.credit && (
                    <>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                            <div className={cx('h-full rounded-full', data.credit.pct >= 90 ? 'bg-rose-500' : data.credit.pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${data.credit.pct}%` }} />
                        </div>
                        <div className={cx('mt-0.5 text-[11px]', data.credit.pct >= 90 ? 'text-rose-700' : 'text-muted')}>
                            {L(`সীমা ${tk(data.credit.limit)} · আর নেওয়া যাবে ${tk(data.credit.available)}`, `Limit ${tk(data.credit.limit)} · room ${tk(data.credit.available)}`)}
                        </div>
                    </>
                )}
            </Cell>
            <Cell to="meds" label={L('মোট কেনা', 'Total bought')} value={tk(data.bills.reduce((a, p) => a + (p.total || 0), 0))}>
                <div className="text-[11px] text-muted">
                    {L(`${fmtNum(data.bills.length)}টা বিল`, `${data.bills.length} bills`)}
                    {firstBill ? L(` · ${fmtDate(firstBill.at)} থেকে`, ` · since ${fmtDate(firstBill.at)}`) : ''}
                </div>
            </Cell>
            <Cell to="money" label={L('টাকা দিয়েছি', 'Paid')} value={tk(data.payments.reduce((a, p) => a + p.amount, 0))}>
                <div className="text-[11px] text-muted">{L(`${fmtNum(data.payments.length)} বার`, `${data.payments.length} times`)}</div>
            </Cell>
            {/* a claim waiting for an answer is not money yet — count it, show the ৳ only once it came off the দেনা */}
            <Cell to="returns" label={L('রিটার্ন ও ক্লেইম', 'Returns & claims')} value={L(`${fmtNum(nReturns)}টা`, `${nReturns}`)}>
                <div className={cx('text-[11px]', claimsOpen ? 'text-amber-700' : 'text-muted')}>
                    {claimsOpen ? L(`${fmtNum(claimsOpen)}টার উত্তর বাকি`, `${claimsOpen} waiting`) : credited ? L(`দেনা থেকে কমেছে ${tk(credited)}`, `Cut from payable ${tk(credited)}`) : L('কিছু নেই', 'None')}
                </div>
            </Cell>
            <Cell to="history" label={L('শেষ কেনা', 'Last bought')} value={data.bills[0] ? fmtDate(data.bills[0].at) : s.lastPurchase ? fmtDate(s.lastPurchase) : '—'}>
                <div className={cx('text-[11px]', data.sr ? 'font-medium text-brand-700' : 'text-muted')}>{data.sr ? L(`আজ ${data.sr.mr || 'SR'} আসবেন`, 'Comes today') : L(`${fmtNum(data.orders.filter((r) => ['ordered', 'coming'].includes(r.status)).length)}টা অর্ডার চলছে`, 'orders open')}</div>
            </Cell>
        </Card>
    );

    const tabs = [
        { value: 'overview', icon: LayoutDashboard, label: L('ওভারভিউ', 'Overview'), count: todo.length + confirmWaiting ? fmtNum(todo.length + confirmWaiting) : undefined },
        { value: 'orders', icon: ClipboardList, label: L('অর্ডার', 'Orders'), count: fmtNum(data.orders.length) },
        { value: 'meds', icon: Pill, label: L('ওষুধ', 'Medicines') },
        { value: 'money', icon: Wallet, label: L('পেমেন্ট', 'Payments') },
        { value: 'returns', icon: Undo2, label: L('রিটার্ন ও ক্লেইম', 'Returns & claims'), count: claimsOpen ? fmtNum(claimsOpen) : undefined },
        { value: 'history', icon: History, label: L('হিস্ট্রি', 'History') },
        { value: 'terms', icon: BadgePercent, label: L('ক্রেডিট ও অফার', 'Credit & offers') },
    ];

    const remove = async () => {
        if (Math.abs(s.due || 0) > 0.009) return st.notify(s.due > 0 ? L(`দেনা ৳${fmtNum(s.due)} আছে — শোধ হলে ডিলিট করা যাবে`, `Payable ৳${fmtNum(s.due)} left — can delete once paid`) : L(`অগ্রিম ৳${fmtNum(-s.due)} আছে — মিটলে ডিলিট করা যাবে`, `Advance ৳${fmtNum(-s.due)} left — can delete once settled`), 'error');
        if (!(await confirmAsk({ title: L(`${s.name}-কে ডিলিট করবেন?`, `Delete ${s.name}?`), body: L('সাপ্লায়ার লিস্ট আর কেনার সময় বাছাইয়ে আসবে না। আগের কেনা ও টাকার হিসাব থাকবে — "লিস্ট থেকে সরানো" থেকে ফিরিয়ে আনা যাবে।', 'Will not show in the supplier list or when buying. Old purchases and payments stay — you can bring it back from "Removed".'), confirmText: L('ডিলিট', 'Delete'), tone: 'danger' }))) return;
        st.fix_archive('supplier', [s.id], true);
        nav('/pharmacy/suppliers');
    };
    const canEdit = ['pharmacy-suppliers-edit', 'pharmacy-suppliers-opening'].some(can);

    return (
        <>
            <PartyProfile
                back={{ to: '/pharmacy/suppliers', label: L('সব সাপ্লায়ার', 'All suppliers') }}
                title={
                    <>
                        {s.name}
                        {s.preferred && <Star className="ml-1.5 inline h-4 w-4 -translate-y-px fill-amber-400 text-amber-400" />}
                    </>
                }
                initial={s.name[0]}
                badge={
                    <>
                        <Badge tone={(STATUS[s.status] || STATUS.local).tone}>{L((STATUS[s.status] || STATUS.local).bn, (STATUS[s.status] || STATUS.local).en)}</Badge>
                        {s.archived && <Badge tone="slate">{L('লিস্ট থেকে সরানো', 'Removed')}</Badge>}
                    </>
                }
                subtitle={
                    <span className="inline-flex flex-wrap items-center gap-x-2">
                        {s.companies?.length > 0 && <span>{s.companies.join(', ')}</span>}
                        {s.address && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {s.address}</span>}
                        {s.phone && <span className="tabular-nums">{s.phone}</span>}
                    </span>
                }
                actions={actions}
                tabs={tabs}
            >
                {(tab) => (
                    <>
                        {tab === 'overview' && (
                            <div className="space-y-3">
                                {summary}
                                <SupplierHotDeals supplier={s} />
                                {/* one "নিশ্চিত করুন" place per supplier, whoever writes on their side (company app or MR's field book) */}
                                <MrOrders supplierId={s.id} />
                                <BookSync s={s} />
                                <FieldCashConfirm s={s} />
                                <TodoCard todo={todo} empty={!confirmWaiting} />
                                <MonthCard s={s} ledger={ledger} />
                                {s.status !== 'connected' && <InviteBox s={s} onInvite={() => st.inviteSupplier(s.id)} />}
                                {/* এডিট + ডিলিট at the bottom (owner 2026-11-25, same as customers). ডিলিট never erases. */}
                                {(canEdit || can('pharmacy-suppliers-delete')) && (
                                    <div className="grid grid-cols-2 gap-2 sm:max-w-md">
                                        {canEdit && (
                                            <Button type="button" variant="outline" onClick={() => setEditing(true)}>
                                                <Pencil className="h-4 w-4" /> {L('এডিট', 'Edit')}
                                            </Button>
                                        )}
                                        {can('pharmacy-suppliers-delete') &&
                                            (s.archived ? (
                                                <Button type="button" variant="outline" onClick={() => st.fix_archive('supplier', [s.id], false)}>
                                                    <Undo2 className="h-4 w-4" /> {L('আবার লিস্টে আনুন', 'Bring back to list')}
                                                </Button>
                                            ) : (
                                                <Button type="button" variant="outline" className="text-rose-700 ring-rose-200 hover:bg-rose-50" onClick={remove}>
                                                    <Trash2 className="h-4 w-4" /> {L('ডিলিট', 'Delete')}
                                                </Button>
                                            ))}
                                    </div>
                                )}
                            </div>
                        )}
                        {tab === 'orders' && <OrdersTab rows={data.orders} s={s} />}
                        {tab === 'meds' && <MedsTab bills={data.bills} s={s} />}
                        {tab === 'money' && <MoneyTab s={s} openBills={data.openBills} terms={data.terms} onPay={() => setPaying(true)} />}
                        {tab === 'returns' && <ReturnsTab returns={data.returns} claims={data.claims} challans={data.challans} />}
                        {tab === 'history' && <HistoryTab s={s} />}
                        {tab === 'terms' && (
                            <div className="space-y-3">
                                <Card className="p-4">
                                    <P2DealsCredit s={s} />
                                </Card>
                                <Card className="p-4">
                                    <div className="mb-2 font-semibold">{L('অফার ও স্কিম', 'Offers & schemes')}</div>
                                    <Schemes s={s} />
                                </Card>
                                <Card className="p-4">
                                    <div className="mb-2 font-semibold">{onApp ? L('অ্যাপে যুক্ত — যা পাচ্ছেন', 'On the app — what you get') : L('অ্যাপে যুক্ত হলে সুবিধা', 'Benefits on the app')}</div>
                                    <Benefits s={s} onInvite={() => st.inviteSupplier(s.id)} />
                                </Card>
                            </div>
                        )}
                    </>
                )}
            </PartyProfile>

            <Drawer open={paying} onClose={() => setPaying(false)} title={L(`টাকা দিন — ${s.name}`, `Pay — ${s.name}`)} subtitle={s.due < 0 ? L(`অগ্রিম ${tk(-s.due)}`, `Advance ${tk(-s.due)}`) : L(`দেনা ${tk(s.due)}`, `Payable ${tk(s.due)}`)}>
                {paying && <PayForm head={false} s={s} onDone={() => setPaying(false)} />}
            </Drawer>
            <Drawer
                open={talking}
                onClose={() => setTalking(false)}
                title={L(`মেসেজ — ${s.name}`, `Message — ${s.name}`)}
                subtitle={L('অ্যাপে আছে — এখানে লিখলেই পাবে', 'On the app — they get it here')}
                headerExtra={
                    <Link to={`/pharmacy/messages?t=tc:${s.id}`} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
                        {L('পুরো পাতা', 'Full page')} <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                }
            >
                {talking && <TradeChat supplierId={s.id} side="pharmacy" height="max-h-[60vh]" />}
            </Drawer>
            <Drawer open={editing} onClose={() => setEditing(false)} title={L('সাপ্লায়ার এডিট', 'Edit supplier')}>
                {editing && <SupplierForm supplier={s} onCancel={() => setEditing(false)} onDone={() => setEditing(false)} />}
            </Drawer>
        </>
    );
}


const TONE_CLS = { red: 'bg-rose-50 ring-rose-200', amber: 'bg-amber-50 ring-amber-200', green: 'bg-emerald-50 ring-emerald-200', slate: 'bg-slate-50 ring-line' };
function TodoCard({ todo, empty }) {
    const { L } = useStore();
    if (!todo.length && !empty) return null; // only the confirm cards above are waiting
    return (
        <Card className="p-4">
            <div className="mb-2 font-semibold">{L('এখন যা করার', 'To do now')}</div>
            {!todo.length ? (
                <p className="flex items-center gap-2 text-sm text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" /> {L('এই সাপ্লায়ারের সাথে কিছু আটকে নেই।', 'Nothing waiting with this supplier.')}
                </p>
            ) : (
                <ul className="space-y-2">
                    {todo.map((x, i) => (
                        <li key={i} className={cx('flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1', TONE_CLS[x.tone])}>
                            <AlertTriangle className={cx('h-4 w-4 shrink-0', x.tone === 'red' ? 'text-rose-600' : x.tone === 'green' ? 'text-emerald-600' : x.tone === 'slate' ? 'text-slate-500' : 'text-amber-600')} />
                            <span className="min-w-0 flex-1 text-sm">
                                <span className="block font-medium">{x.t}</span>
                                {x.sub && <span className="block text-xs text-muted">{x.sub}</span>}
                            </span>
                            {x.act && <TodoAct act={x.act} />}
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

function TodoAct({ act }) {
    const [, setTab] = useTab('overview');
    const cls = 'shrink-0 inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50';
    if (act.to) return <Link to={act.to} className={cls}>{act.label} <ChevronRight className="h-3.5 w-3.5" /></Link>;
    if (act.tab) return <button type="button" onClick={() => setTab(act.tab)} className={cls}>{act.label}</button>;
    return <button type="button" onClick={act.run} className={cls}>{act.label}</button>;
}

/** এই মাসে — from the same khata rows as the পেমেন্ট tab (useLedger), so the two never disagree. */
function MonthCard({ s, ledger }) {
    const { L } = useStore();
    const ym = new Date().toISOString().slice(0, 7);
    const rows = ledger.filter((r) => String(r.at).slice(0, 7) === ym);
    const sum = (f) => Math.abs(rows.filter(f).reduce((a, r) => a + r.amount, 0));
    return (
        <Card className="p-4">
            <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="font-semibold">{L('এই মাসে', 'This month')}</span>
                <Link to={`/pharmacy/sales-book?pin=supplier:${s.id}&p=this_month`} className="text-xs font-medium text-brand-700">
                    {L('এর আনা মাল কত বিক্রি হলো →', 'How much of their goods sold →')}
                </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                    [L('কেনা', 'Bought'), tk(sum((r) => r.kind === 'Purchase'))],
                    [L('টাকা দিয়েছি', 'Paid'), tk(sum((r) => r.kind.startsWith('Payment')))],
                    [L('ফেরত / ক্রেডিট', 'Returns / credit'), tk(sum((r) => r.kind === 'Return' || r.kind.startsWith('Expiry')))],
                    [L('বিল', 'Bills'), L(`${fmtNum(rows.filter((r) => r.kind === 'Purchase').length)}টা`, `${rows.filter((r) => r.kind === 'Purchase').length}`)],
                ].map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-xs text-muted">{k}</div>
                        <div className="font-semibold tabular-nums">{v}</div>
                    </div>
                ))}
            </div>
        </Card>
    );
}

/** Every order with this supplier — the order page's own rows (orderRows), same list rules (tables-filters.md). */
function OrdersTab({ rows, s }) {
    const { L } = useStore();
    const nav = useNavigate();
    const F0 = { search: '', status: '', when: '' };
    const [f, setF] = useState(F0);
    const list = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return rows.filter((r) => !f.status || r.status === f.status).filter((r) => inWhen(r.at, f.when)).filter((r) => !q || `${r.ref} ${r.names}`.toLowerCase().includes(q));
    }, [rows, f]);
    const tbl = useLocalTable(list, { perPage: 25, resetOn: [f] });
    if (!rows.length)
        return <EmptyState icon={ClipboardPen} title={L('এখনো কোনো অর্ডার নেই', 'No orders yet')} text={L('উপরে "অর্ডার দিন" চাপুন — এই সাপ্লায়ার যা দেন শুধু সেটা আসবে।', 'Tap "Order" above.')} actionLabel={L('অর্ডার দিন', 'Order')} to={`/pharmacy/buy-list/new?sup=${s.id}`} />;
    const n = (k) => fmtNum(rows.filter((r) => r.status === k).length);
    const open = (r) => nav(`/pharmacy/buy-list?open=${encodeURIComponent(r.key)}`);
    const badge = (r) => <Badge tone={ORDER_STATUS[r.status]?.tone}>{L(ORDER_STATUS[r.status]?.bn, r.status)}</Badge>;
    const total = (r) => (r.total == null ? <span className="text-xs text-muted">{L('দাম মেমোতে', 'Price on memo')}</span> : tk(r.total));
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={L('অর্ডার', 'Orders')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('অর্ডার নং / ওষুধ', 'Order no. / medicine') },
                    { name: 'status', type: 'select', showInToolbar: true, label: L('অবস্থা', 'Status'), placeholder: L('সব', 'All'), options: Object.keys(ORDER_STATUS).filter((k) => rows.some((r) => r.status === k)).map((k) => ({ value: k, label: `${ORDER_STATUS[k].bn} (${n(k)})` })) },
                    { name: 'when', type: 'select', label: L('কবে', 'When'), placeholder: L('সব সময়', 'All time'), options: WHEN_OPTS },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('অর্ডার', 'Order'), width: '180px' },
                    { label: L('কবে · কীভাবে', 'When · how'), width: '170px' },
                    { label: L('ওষুধ', 'Medicines') },
                    { label: L('মোট', 'Total'), width: '120px', className: 'text-right' },
                    { label: '', width: '150px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(r) => r.key}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing here — change the filters.')}
                renderRow={(r) => (
                    <DataTableRow key={r.key} onClick={() => open(r)} className="cursor-pointer">
                        <DataTableCell>
                            <div className="font-medium">{r.kind === 'phone' ? L('ফোনে অর্ডার', 'Phone order') : r.ref}</div>
                            <div className="mt-0.5">{badge(r)}</div>
                        </DataTableCell>
                        <DataTableCell className="text-xs text-muted">
                            {fmtDate(r.at)}
                            <div>{r.channelBn}</div>
                        </DataTableCell>
                        <DataTableCell className="text-sm">{L(`${fmtNum(r.count)}টা ওষুধ`, `${r.count} medicines`)} <span className="text-xs text-muted">· {r.names}</span></DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{total(r)}</DataTableCell>
                        <DataTableCell className="text-right">
                            <span className={cx('inline-flex items-center gap-1 text-xs font-semibold', r.attn ? 'text-brand-700' : 'text-muted')}>
                                {r.next} <ChevronRight className="h-3.5 w-3.5" />
                            </span>
                        </DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(r) => (
                    <button type="button" onClick={() => open(r)} className="block w-full text-left">
                        <Card className="p-3.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-medium">{r.kind === 'phone' ? L('ফোনে অর্ডার', 'Phone order') : r.ref}</div>
                                    <div className="mt-0.5">{badge(r)}</div>
                                    <div className="mt-0.5 text-xs text-muted">{fmtDate(r.at)} · {r.channelBn}</div>
                                </div>
                                <b className="shrink-0 tabular-nums">{total(r)}</b>
                            </div>
                            <p className="mt-1.5 truncate text-sm text-slate-700">{r.names}</p>
                            <div className={cx('mt-1 text-xs font-semibold', r.attn ? 'text-brand-700' : 'text-muted')}>{r.next} →</div>
                        </Card>
                    </button>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
            <Link to="/pharmacy/buy-list" className="mt-2 block text-center text-xs font-medium text-brand-700">
                {L('সব সাপ্লায়ারের অর্ডার →', 'All orders →')}
            </Link>
        </div>
    );
}

/** What we buy from this supplier — one line per medicine from the bills: how much, how often, last rate. */
/** A small details drawer: key / value rows + an optional list under them. Used by the ওষুধ and রিটার্ন rows. */
function InfoDrawer({ title, subtitle, rows, children, onClose }) {
    return (
        <Drawer open onClose={onClose} title={title} subtitle={subtitle}>
            <div className="space-y-3">
                <dl className="divide-y divide-line rounded-xl ring-1 ring-line">
                    {rows.filter(Boolean).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3 px-3 py-2 text-sm">
                            <dt className="text-muted">{k}</dt>
                            <dd className="text-right font-medium">{v}</dd>
                        </div>
                    ))}
                </dl>
                {children}
            </div>
        </Drawer>
    );
}

/** What we buy from this supplier, one row per medicine — filter (খুঁজুন · কোম্পানি), table, paging (300+ medicines);
 *  a row opens every purchase of it with the rate each time (did the price go up?). */
function MedsTab({ bills, s }) {
    const st = useStore();
    const { L } = st;
    const F0 = { search: '', company: '', rate: '' };
    const [f, setF] = useState(F0);
    const [open, setOpen] = useState(null);
    const all = useMemo(() => {
        const g = {};
        for (const b of bills)
            for (const l of b.lines || []) {
                const r = (g[l.medicineId] ||= { id: l.medicineId, m: (st.medicines || []).find((m) => m.id === l.medicineId), qty: 0, unit: l.unit, amount: 0, bills: new Set(), last: null, rate: null, rates: [] });
                if (l.unit === r.unit) r.qty += l.qty;
                r.amount += l.qty * (l.rate || 0);
                r.bills.add(b.id);
                r.rates.push({ at: b.at, rate: l.rate, unit: l.unit, qty: l.qty, bill: b.invoice || b.id });
                if (!r.last || b.at > r.last) (r.last = b.at), (r.rate = l.rate), (r.unit = l.unit);
            }
        return Object.values(g)
            .map((r) => {
                const sorted = r.rates.filter((x) => x.unit === r.unit && x.rate).sort((a, b) => String(a.at).localeCompare(String(b.at)));
                const prev = sorted.length > 1 ? sorted[sorted.length - 2].rate : null;
                return { ...r, prev, up: prev != null && r.rate > prev };
            })
            .sort((a, b) => b.amount - a.amount);
    }, [bills, st.medicines]);
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return all
            .filter((r) => !f.company || r.m?.company === f.company)
            .filter((r) => !f.rate || (f.rate === 'up' ? r.up : r.prev != null && r.rate < r.prev))
            .filter((r) => !q || `${r.m?.brand || ''} ${r.m?.generic || ''} ${r.m?.company || ''}`.toLowerCase().includes(q));
    }, [all, f]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f] });
    if (!all.length) return <EmptyState icon={Pill} title={L('এখনো কিছু কেনা হয়নি', 'Nothing bought yet')} text={L('এর কাছ থেকে মাল কিনলে এখানে ওষুধ ধরে দেখাবে।', 'Medicines show here once you buy from them.')} />;
    const companies = [...new Set(all.map((r) => r.m?.company).filter(Boolean))].sort();
    const rate = (r) =>
        r.rate != null && (
            <span className="text-xs">
                {taka(r.rate)}
                {r.prev != null && r.prev !== r.rate && <span className={r.rate > r.prev ? 'text-rose-700' : 'text-emerald-700'}> {r.rate > r.prev ? '↑' : '↓'} {L(`আগে ${taka(r.prev)}`, `was ${taka(r.prev)}`)}</span>}
            </span>
        );
    const sub = (r) => [fmtQty(r.qty, r.unit), L(`${fmtNum(r.bills.size)}টা বিল`, `${r.bills.size} bills`), r.last && L(`শেষ ${fmtDate(r.last)}`, `last ${fmtDate(r.last)}`)].filter(Boolean).join(' · ');
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={L(`ওষুধ · ${fmtNum(all.length)}টা`, `Medicines · ${all.length}`)}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                toolbarActions={
                    <Link to={`/pharmacy/buy-list/new?sup=${s.id}`} className="inline-flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        <PackagePlus className="h-4 w-4" /> {L('আবার অর্ডার', 'Order again')}
                    </Link>
                }
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / জেনেরিক / কোম্পানি', 'Medicine / generic / company') },
                    { name: 'rate', type: 'select', showInToolbar: true, label: L('দাম', 'Rate'), placeholder: L('সব', 'All'), options: [{ value: 'up', label: L('দাম বেড়েছে ↑', 'Rate went up ↑') }, { value: 'down', label: L('দাম কমেছে ↓', 'Rate went down ↓') }] },
                    { name: 'company', type: 'select', label: L('কোম্পানি', 'Company'), placeholder: L('সব কোম্পানি', 'All companies'), options: companies.map((c) => ({ value: c, label: c })) },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('ওষুধ', 'Medicine') },
                    { label: L('কেনা · শেষ কবে', 'Bought · last'), width: '230px' },
                    { label: L('শেষ দাম', 'Last rate'), width: '170px' },
                    { label: L('মোট', 'Total'), width: '120px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(r) => r.id}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                renderRow={(r) => (
                    <DataTableRow key={r.id} onClick={() => setOpen(r)} className="cursor-pointer">
                        <DataTableCell>
                            <div className="font-medium">{r.m?.brand || L('ওষুধ', 'Medicine')}</div>
                            {r.m?.company && <div className="text-xs text-muted">{r.m.company}</div>}
                        </DataTableCell>
                        <DataTableCell className="text-xs text-muted">{sub(r)}</DataTableCell>
                        <DataTableCell>{rate(r)}</DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{tk(r.amount)}</DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(r) => (
                    <Card className="p-3.5" onClick={() => setOpen(r)}>
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="font-medium">{r.m?.brand || L('ওষুধ', 'Medicine')}</div>
                                <div className="text-xs text-muted">{sub(r)}</div>
                                {rate(r)}
                            </div>
                            <b className="shrink-0 tabular-nums">{tk(r.amount)}</b>
                        </div>
                    </Card>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
            {open && (
                <InfoDrawer title={open.m?.brand || L('ওষুধ', 'Medicine')} subtitle={s.name} onClose={() => setOpen(null)} rows={[[L('মোট কেনা', 'Bought in all'), tk(open.amount)], [L('পরিমাণ', 'Qty'), fmtQty(open.qty, open.unit)], [L('বিল', 'Bills'), fmtNum(open.bills.size)], open.m?.company && [L('কোম্পানি', 'Company'), open.m.company]]}>
                    <div className="text-xs font-medium text-muted">{L('প্রতিবার কত দামে কিনেছি', 'Every purchase and its rate')}</div>
                    <ul className="divide-y divide-line rounded-xl text-sm ring-1 ring-line">
                        {open.rates
                            .slice()
                            .sort((a, b) => String(b.at).localeCompare(String(a.at)))
                            .map((x, i) => (
                                <li key={i} className="flex justify-between gap-2 px-3 py-2">
                                    <span>
                                        {fmtDate(x.at)} · {x.bill} <span className="text-xs text-muted">· {fmtQty(x.qty, x.unit)}</span>
                                    </span>
                                    <b className="tabular-nums">{x.rate ? taka(x.rate) : '—'}</b>
                                </li>
                            ))}
                    </ul>
                </InfoDrawer>
            )}
        </div>
    );
}

/** পেমেন্ট — the khata (30 days + every line), open bills by age, cheques, the month statement, and টাকা দিন. */
function MoneyTab({ s, openBills, terms, onPay }) {
    const st = useStore();
    const { L } = st;
    const cheques = (st.stk_cheques || []).filter((c) => c.supplierId === s.id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const CHQ = { issued: [L('ব্যাংকে যাবে', 'Issued'), 'amber'], cleared: [L('ক্লিয়ার', 'Cleared'), 'green'], bounced: [L('ফেরত এসেছে', 'Bounced'), 'red'] };
    return (
        <div className="space-y-3">
            <LedgerSummary s={s} />
            <Card className="p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-semibold">{L(`দেনার বিল · ${fmtNum(openBills.length)}টা`, `Bills owed · ${openBills.length}`)}</span>
                    <Button size="sm" onClick={onPay}>
                        <Wallet className="h-4 w-4" /> {L('টাকা দিন', 'Pay')}
                    </Button>
                </div>
                {!openBills.length ? (
                    <p className="text-sm text-emerald-700">{L('কোনো বিলে দেনা নেই।', 'Nothing owed on bills.')}</p>
                ) : (
                    <ul className="space-y-1 text-sm">
                        {openBills.map((b) => (
                            <li key={b.id} className="flex items-center justify-between gap-2">
                                <span>
                                    {b.invoice || b.id} <span className="text-xs text-muted">· {fmtDate(b.at)} · {L(`মোট ${tk(b.total)}`, `total ${tk(b.total)}`)}</span>
                                </span>
                                <span className="flex items-center gap-2">
                                    <span className={cx('rounded-md px-1.5 text-xs ring-1', terms.termsDays && b.days > terms.termsDays ? 'bg-rose-50 text-rose-700 ring-rose-200' : 'bg-slate-50 text-slate-600 ring-line')}>{L(`${digits(b.days)} দিন`, `${b.days} d`)}</span>
                                    <b className="tabular-nums">{tk(b.due)}</b>
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                {terms.termsDays > 0 && <p className="mt-2 text-xs text-muted">{L(`শর্ত ${digits(terms.termsDays)} দিন — এর বেশি পুরোনো বিল লাল।`, `Terms ${terms.termsDays} days — older bills in red.`)}</p>}
            </Card>
            {cheques.length > 0 && (
                <Card className="p-4">
                    <div className="mb-2 font-semibold">{L('চেক', 'Cheques')}</div>
                    <ul className="space-y-1 text-sm">
                        {cheques.map((c) => (
                            <li key={c.id} className="flex items-center justify-between gap-2">
                                <span>
                                    {L('চেক', 'Cheque')} {c.no} <span className="text-xs text-muted">· {L(`ব্যাংকে ${fmtDate(c.date)}`, `bank ${fmtDate(c.date)}`)}</span> <Badge tone={CHQ[c.status]?.[1]}>{CHQ[c.status]?.[0] || c.status}</Badge>
                                </span>
                                <b className="tabular-nums">{tk(c.amount)}</b>
                            </li>
                        ))}
                    </ul>
                    {cheques.some((c) => c.status === 'issued' && daysUntil(c.date) <= 0) && (
                        <Link to="/pharmacy/suppliers" className="mt-2 inline-block text-xs font-medium text-brand-700">
                            {L('ক্লিয়ার / ফেরত লিখুন — সাপ্লায়ার পাতার উপরে →', 'Mark cleared / bounced →')}
                        </Link>
                    )}
                </Card>
            )}
            <Card className="p-4">
                <div className="mb-2 font-semibold">{L('মাসের হিসাব মেলানো', 'Month statement')}</div>
                <Statement s={s} />
            </Card>
            {/* full khata — its own filter bar + table (Suppliers.jsx Ledger), not boxed in a card */}
            <Ledger s={s} />
        </div>
    );
}

/** Returns, expiry claims and challans sent to this supplier — and what they answered. Filter (খুঁজুন · অবস্থা · ধরন),
 *  table, paging; a row opens it. */
function ReturnsTab({ returns, claims, challans }) {
    const st = useStore();
    const { L } = st;
    const med = (id) => (st.medicines || []).find((m) => m.id === id)?.brand || '';
    const ST = { submitted: [L('উত্তরের অপেক্ষায়', 'Waiting'), 'amber', 'wait'], sent: [L('উত্তরের অপেক্ষায়', 'Waiting'), 'amber', 'wait'], accepted: [L('মেনে নিয়েছে', 'Accepted'), 'green', 'ok'], credited: [L('ক্রেডিট দিয়েছে', 'Credited'), 'green', 'ok'], rejected: [L('মানেনি', 'Rejected'), 'red', 'no'] };
    const all = useMemo(
        () =>
            [
                ...returns.map((r) => ({ id: r.id, at: r.at, k: 'return', kind: L('ফেরত', 'Return'), tone: 'blue', what: `${med(r.medicineId)}${r.reason ? ` — ${r.reason}` : ''}`, st: [L('দেনা থেকে কমেছে', 'Cut from payable'), 'green', 'ok'], amount: r.value, extra: [r.batch && [L('ব্যাচ', 'Batch'), r.batch], r.baseQty && [L('পরিমাণ', 'Qty'), `${fmtNum(r.baseQty)} pcs`]] })),
                ...claims.map((c) => ({ id: c.id, at: c.at, k: 'claim', kind: L('মেয়াদের দাবি', 'Expiry claim'), tone: 'amber', what: `${med(c.medicineId)} · ${c.batch || ''}`, st: ST[c.status] || [c.status, 'slate', 'wait'], amount: c.status === 'accepted' ? c.credit : c.value, extra: [c.note && [L('নোট', 'Note'), c.note]] })),
                ...challans.map((c) => ({ id: c.id, at: c.at, k: 'challan', kind: L('ফেরত চালান', 'Return challan'), tone: 'violet', what: L(`${fmtNum(c.lines.length)}টা ওষুধ`, `${c.lines.length} medicines`), st: ST[c.status] || [c.status, 'slate', 'wait'], amount: c.status === 'credited' ? c.credit : c.total, lines: c.lines })),
            ].sort((a, b) => String(b.at).localeCompare(String(a.at))),
        [returns, claims, challans, L], // eslint-disable-line react-hooks/exhaustive-deps
    );
    const F0 = { search: '', state: '', kind: '' };
    const [f, setF] = useState(F0);
    const [open, setOpen] = useState(null);
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return all.filter((r) => !f.state || r.st[2] === f.state).filter((r) => !f.kind || r.k === f.kind).filter((r) => !q || `${r.id} ${r.what}`.toLowerCase().includes(q));
    }, [all, f]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f] });
    const links = (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:max-w-md">
            <Link to="/pharmacy/purchase-history?view=returns" className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium hover:bg-slate-50">
                <Undo2 className="h-4 w-4" /> {L('নতুন ফেরত', 'New return')}
            </Link>
            <Link to="/pharmacy/purchase-history?view=claims" className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium hover:bg-slate-50">
                <Receipt className="h-4 w-4" /> {L('মেয়াদের দাবি', 'Expiry claim')}
            </Link>
        </div>
    );
    if (!all.length)
        return (
            <div>
                <EmptyState icon={CheckCircle2} title={L('কোনো ফেরত বা দাবি নেই', 'No returns or claims')} text={L('ভাঙা / ভুল মাল ফেরত বা মেয়াদের দাবি করলে এখানে আসবে।', 'Returns and expiry claims show here.')} />
                {links}
            </div>
        );
    const cnt = (k) => fmtNum(all.filter((r) => r.st[2] === k).length);
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={L('রিটার্ন ও ক্লেইম', 'Returns & claims')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / ব্যাচ / নং', 'Medicine / batch / no.') },
                    { name: 'state', type: 'select', showInToolbar: true, label: L('অবস্থা', 'State'), placeholder: L('সব', 'All'), options: [{ value: 'wait', label: `${L('উত্তরের অপেক্ষায়', 'Waiting')} (${cnt('wait')})` }, { value: 'ok', label: `${L('মেনেছে / কমেছে', 'Accepted / credited')} (${cnt('ok')})` }, { value: 'no', label: `${L('মানেনি', 'Rejected')} (${cnt('no')})` }] },
                    { name: 'kind', type: 'select', label: L('ধরন', 'Kind'), placeholder: L('সব', 'All'), options: [{ value: 'return', label: L('ফেরত', 'Return') }, { value: 'claim', label: L('মেয়াদের দাবি', 'Expiry claim') }, { value: 'challan', label: L('ফেরত চালান', 'Return challan') }] },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('কী', 'What') },
                    { label: L('কবে', 'When'), width: '130px' },
                    { label: L('অবস্থা', 'State'), width: '180px' },
                    { label: L('টাকা', 'Amount'), width: '120px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(r) => r.id}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                renderRow={(r) => (
                    <DataTableRow key={r.id} onClick={() => setOpen(r)} className="cursor-pointer">
                        <DataTableCell>
                            <Badge tone={r.tone}>{r.kind}</Badge> <span className="text-sm">{r.what}</span>
                        </DataTableCell>
                        <DataTableCell className="text-xs text-muted">{fmtDate(r.at)}</DataTableCell>
                        <DataTableCell>
                            <Badge tone={r.st[1]}>{r.st[0]}</Badge>
                        </DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{tk(r.amount)}</DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(r) => (
                    <Card className="p-3.5" onClick={() => setOpen(r)}>
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 text-sm">
                                <Badge tone={r.tone}>{r.kind}</Badge> {r.what}
                                <div className="mt-1 text-xs text-muted">{fmtDate(r.at)}</div>
                                <div className="mt-1">
                                    <Badge tone={r.st[1]}>{r.st[0]}</Badge>
                                </div>
                            </div>
                            <b className="shrink-0 tabular-nums">{tk(r.amount)}</b>
                        </div>
                    </Card>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
            {links}
            {open && (
                <InfoDrawer title={`${open.kind} ${open.id}`} onClose={() => setOpen(null)} rows={[[L('কী', 'What'), open.what], [L('কবে', 'When'), fmtDate(open.at)], [L('অবস্থা', 'State'), open.st[0]], [L('টাকা', 'Amount'), tk(open.amount)], ...(open.extra || [])]}>
                    {open.lines?.length > 0 && (
                        <ul className="divide-y divide-line rounded-xl text-sm ring-1 ring-line">
                            {open.lines.map((l, i) => (
                                <li key={i} className="flex justify-between gap-2 px-3 py-2">
                                    <span>{med(l.medicineId)}</span>
                                    <span className="text-xs text-muted">{l.batch || ''}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </InfoDrawer>
            )}
        </div>
    );
}

/** হিস্ট্রি — every order, bill, payment, cheque, return and claim with this supplier, newest first, grouped by day. */
const H_ICON = { order: ClipboardPen, truck: Truck, check: CheckCircle2, cancel: XCircle, bill: Receipt, money: Wallet, return: Undo2 };
const H_TONE = { red: 'bg-rose-50 text-rose-600', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700' };
function HistoryTab({ s }) {
    const st = useStore();
    const { L } = st;
    const [, setTab] = useTab('overview');
    const F0 = { search: '', kind: '', when: '' };
    const [f, setF] = useState(F0);
    const all = useMemo(() => supplierHistoryOf(st, s), [st, s]);
    const list = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return all.filter((e) => !f.kind || e.kind === f.kind).filter((e) => inWhen(e.at, f.when)).filter((e) => !q || `${e.text} ${e.who || ''}`.toLowerCase().includes(q));
    }, [all, f]);
    const tbl = useLocalTable(list, { perPage: 50, resetOn: [f] });
    const days = [];
    tbl.data.forEach((e) => {
        const d = fmtDate(e.at);
        if (days[days.length - 1]?.d !== d) days.push({ d, rows: [] });
        days[days.length - 1].rows.push(e);
    });
    const count = (k) => fmtNum(all.filter((e) => e.kind === k).length);
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={L('হিস্ট্রি', 'History')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('অর্ডার / বিল নং / ওষুধ', 'Order / bill no. / medicine') },
                    { name: 'kind', type: 'select', showInToolbar: true, label: L('কী', 'What'), placeholder: L(`সব (${fmtNum(all.length)})`, `All (${all.length})`), options: SUP_HISTORY_KINDS.map((k) => ({ value: k.value, label: `${k.label} (${count(k.value)})` })) },
                    { name: 'when', type: 'select', label: L('কবে', 'When'), placeholder: L('সব সময়', 'All time'), options: WHEN_OPTS },
                ]}
            />
            <div className="data-table-shell overflow-hidden rounded-2xl bg-white ring-1 ring-line">
                {!list.length && <p className="px-4 py-10 text-center text-sm text-muted">{all.length ? L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing here — change the filters.') : L('অর্ডার, কেনা, টাকা, ফেরত হলে নিজে থেকে এখানে লেখা হয়।', 'Orders, bills, payments and returns are written here by themselves.')}</p>}
                {days.map((g) => (
                    <div key={g.d}>
                        <div className="border-b border-line bg-slate-50 px-4 py-1.5 text-xs font-medium text-muted">{g.d}</div>
                        <ul className="divide-y divide-line">
                            {g.rows.map((e, i) => {
                                const Icon = H_ICON[e.icon] || ClipboardPen;
                                return (
                                    <li key={i}>
                                        <button type="button" onClick={() => setTab(e.tab)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50">
                                            <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-lg', H_TONE[e.tone] || 'bg-slate-100 text-slate-600')}>
                                                <Icon className="h-4 w-4" />
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block">{e.text}</span>
                                                <span className="block text-xs text-muted">
                                                    {fmtTime(e.at)}
                                                    {e.who ? ` · ${e.who}` : ''}
                                                </span>
                                            </span>
                                            {e.amount != null && <b className="shrink-0 tabular-nums">{tk(e.amount)}</b>}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
                {list.length > 0 && (
                    <div className="border-t border-line px-3 pb-3">
                        <DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[50, 100, 200]} loadMore={tbl.loadMore} />
                    </div>
                )}
            </div>
        </div>
    );
}
