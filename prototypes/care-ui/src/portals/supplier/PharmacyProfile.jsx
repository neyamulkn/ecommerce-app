// One pharmacy, everything with it, on one page — /supplier/pharmacies/:id (owner 2026-11-26: "pharmacy details page …
// oy supplier ar shate ki hoise sob … order transactions payment, return etc a-z", like core's Customer Details).
// Built from what a distributor really asks about one shop, in that order:
//   header     — one tap: অর্ডার নিন · টাকা নিন · কল · WhatsApp (top right; a row of 4 on a phone)
//   strip      — "আজ বাকিতে মাল দেব?": বাকি + oldest bill vs terms · limit / room / বাকি বন্ধ · how it pays ·
//                last order / visit — one strip above the tabs, the same on every tab (owner 2026-11-26: no left card)
//   সারাংশ     — "আজ কী করতে হবে?": everything waiting with this shop (orders to send, পরে দেব, short list, its order
//                cards / price asks, returns, money not confirmed, going quiet) + this month + what it may need again
//   অর্ডার · ওষুধ · পেমেন্ট · রিটার্ন ও ক্লেইম · হিস্ট্রি · ক্রেডিট ও ডিসকাউন্ট (tab names: the English words the trade
//   already says, in Bangla letters — owner 2026-11-26: "order → অর্ডার avabe hobe"; সারাংশ/দাম ও শর্ত read like a book)
// Nothing is calculated here a second time: the trade book (tradeBookCalc), dueBuckets / creditOf (util), the statement
// (Finance ShopStatement), returns (Orders useReturns), habits / going quiet (mrRoute), short list (supplierTrade).
// Real build: GET /api/v1/supplier/pharmacies/{id} (card + counts) and one endpoint per tab (all exist as lists today,
// filtered by outlet_id).

import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ClipboardPen, Wallet, Phone, MessageCircle, Printer, AlertTriangle, CheckCircle2, ChevronRight, Send, Store, MapPin, MessagesSquare, Truck, XCircle, Receipt, Undo2, Footprints, ListPlus, Settings2, LayoutDashboard, ClipboardList, Pill, History, BadgePercent, Pencil } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Drawer, EmptyState, Input, Segmented, ChipTabs } from '../../ui/kit';
import PartyProfile from '../../ui/PartyProfile';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { useTakeOrder } from './NewOrder';
import CollectForm, { payHow } from './CollectForm';
import TradeChat from '../../ui/TradeChat';
import { ShopStatement } from './Finance';
import { useReturns } from './Orders';
import { printChallan, outletOfPo } from './papers';
import { historyOf, HISTORY_KINDS } from './pharmacyHistory';
import { pharmacyData, pharmacyTodo, LESS_EN } from './pharmacyBook';
import { shopLedger } from './shopLedger';
import RecordDrawer from './RecordDrawer';
import { printTable } from '../../ui/ReportPrint';
import { tradeEvents, periodRange } from './tradeBookCalc';
import { creditOf, dueBuckets, ageTone, ME, myPOs, poTotal, linesText, visibleRequests, isOpenReq, waTo } from './util';
import { openAsks, canFill } from '../../mock/slices/supplierTrade';
import { orderingLess, habitsOf, LESS_BN } from '../../mock/slices/mrRoute';
import { orgAccess } from '../../mock/slices/orgStaff';
import { useTab } from '../admin/common';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { taka, fmtNum, fmtDate, fmtTime, fmtQty, cx, digits, lx } from '../../lib/format';

const tk = (n) => taka(Math.round(n || 0));
// [Bangla, tone, English]
const PO_ST = {
    proposed: ['ফার্মেসির "ঠিক আছে"-র অপেক্ষায়', 'amber', 'Waiting for pharmacy\'s "OK"'],
    ordered: ['নতুন — পাঠানো বাকি', 'blue', 'New — to send'],
    dispatched: ['পথে', 'violet', 'On the way'],
    received: ['পৌঁছেছে', 'green', 'Arrived'],
    cancelled: ['বাতিল', 'red', 'Cancelled'],
};
const STATUS = { connected: ['অ্যাপে যুক্ত', 'green', 'Connected on app'], on_platform: ['অ্যাপে আছে, যুক্ত নয়', 'blue', 'On app, not connected'], requested: ['যুক্ত হওয়ার অনুরোধ গেছে', 'violet', 'Connect request sent'], invited: ['দাওয়াত পাঠানো', 'amber', 'Invite sent'], unclaimed: ['অ্যাপে নেই', 'slate', 'Not on app'] };

export default function PharmacyProfile() {
    const { id } = useParams();
    const s = useStore();
    const o = (s.supplierOutletBook || []).find((x) => x.id === id);
    const takeOrder = useTakeOrder(); // অর্ডার নিন is a page (NewOrder.jsx); done / বাতিল comes back here
    const [collecting, setCollecting] = useState(false);
    const [talking, setTalking] = useState(false);
    const [rec, setRec] = useState(null); // the record a list row opened (RecordDrawer)
    const [editing, setEditing] = useState(false);
    const returnsAll = useReturns();
    const acc = orgAccess(s, 'supplier');
    const [, setTab] = useTab('overview');
    const { L } = s;

    const data = useMemo(() => (o ? pharmacyData(s, o) : null), [s, o]);

    if (!o)
        return (
            <EmptyState icon={Store} title={L('এই ফার্মেসি খাতায় নেই', 'This pharmacy is not in your book')} text={L('হয়তো মুছে ফেলা হয়েছে, বা লিংক ভুল।', 'Maybe deleted, or the link is wrong.')} actionLabel={L('আমার ফার্মেসিগুলো', 'My pharmacies')} to="/supplier/pharmacies" />
        );

    const onApp = o.id === OUR_OUTLET;
    const cr = creditOf(s, o);
    const due = dueBuckets(s, o);
    const returns = returnsAll.filter((r) => r.outletId === o.id || r.pharmacy === o.name);
    const openReturns = returns.filter((r) => !r.decision);
    const st = STATUS[o.status] || STATUS.unclaimed;

    // "আজ কী করতে হবে" — pharmacyBook.js (the quick drawer shows the same list)
    const todo = pharmacyTodo(s, o, data, { cr, due, openReturns, L, collect: () => setCollecting(true), take: () => takeOrder({ shop: o.id }) });
    const dueAgain = data.habits.filter((h) => h.due);

    // one-tap jobs at the top right — on a phone a row of 4 tiles, icon over the word, so no label gets cut
    const tile = '!h-14 flex-col !gap-0.5 !px-1 !text-xs sm:!h-11 sm:flex-row sm:!gap-1.5 sm:!px-4 sm:!text-sm';
    const btn = cx('inline-flex items-center justify-center rounded-xl border border-line font-medium hover:bg-slate-50', tile);
    const actions = (
        <>
            {acc.can('take_order') && (
                <Button onClick={() => takeOrder({ shop: o.id })} className={tile}>
                    <ClipboardPen className="h-4 w-4 shrink-0" /> {L('অর্ডার নিন', 'Take order')}
                </Button>
            )}
            <Button variant="outline" onClick={() => setCollecting(true)} className={tile}>
                <Wallet className="h-4 w-4 shrink-0" /> {L('টাকা নিন', 'Take money')}
            </Button>
            {o.phone && (
                <a href={`tel:${o.phone}`} className={btn}>
                    <Phone className="h-4 w-4 shrink-0" /> {L('কল', 'Call')}
                </a>
            )}
            {/* on the app → মেসেজ (the in-app chat); off the app → WhatsApp. Both open a drawer here (short), the
                drawer links to the full মেসেজ page */}
            {(onApp || o.phone) && (
                <button type="button" onClick={() => setTalking(true)} className={cx(btn, 'text-emerald-700 hover:bg-emerald-50')}>
                    {onApp ? <MessagesSquare className="h-4 w-4 shrink-0" /> : <MessageCircle className="h-4 w-4 shrink-0" />} {onApp ? L('মেসেজ', 'Message') : 'WhatsApp'}
                </button>
            )}
        </>
    );

    // "এর সাথে কী কী হয়েছে" at one glance (owner 2026-11-26) — since the first bill, from the same trade book the
    // reports use: বাকি (+ limit) · মোট বিক্রি · টাকা পেয়েছি · ফেরত · শেষ অর্ডার / ভিজিট. Each cell opens its tab.
    const life = data.life;
    const cell = 'rounded-xl bg-slate-50 p-3 text-left hover:bg-slate-100';
    const Cell = ({ to, label, value, tone, children, className }) => (
        <button type="button" onClick={() => setTab(to)} className={cx(cell, className)}>
            <div className="text-xs text-muted">{label}</div>
            <div className={cx('text-lg font-semibold tabular-nums', tone)}>{value}</div>
            {children}
        </button>
    );
    const summary = (
        <Card className="grid grid-cols-2 gap-2 p-2 lg:grid-cols-5">
            <Cell to="money" label={L('মোট বাকি', 'Total due')} value={tk(o.outstanding)} tone={o.outstanding > 0 && 'text-rose-700'} className="col-span-2 lg:col-span-1">
                {due.bills.length > 0 && (
                    <div className={cx('mt-0.5 inline-block rounded-md px-1.5 text-[11px] ring-1', ageTone(due))}>
                        {L(`পুরোনো বিল ${digits(due.oldestDays)} দিনের · শর্ত ${digits(due.terms)}`, `Old bill ${digits(due.oldestDays)} days · terms ${digits(due.terms)}`)}
                    </div>
                )}
                {cr?.hold ? (
                    <div className="mt-1"><Badge tone="red">{L('বাকি বন্ধ', 'Credit stopped')}</Badge></div>
                ) : cr?.limit > 0 ? (
                    <>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200">
                            <div className={cx('h-full rounded-full', cr.pct >= 90 ? 'bg-rose-500' : cr.pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${cr.pct}%` }} />
                        </div>
                        <div className={cx('mt-0.5 text-[11px]', cr.pct >= 90 ? 'text-rose-700' : 'text-muted')}>
                            {L('সীমা', 'Limit')} {tk(cr.limit)} · {L('খালি', 'free')} {tk(cr.available)}
                        </div>
                    </>
                ) : null}
            </Cell>
            <Cell to="orders" label={L('মোট বিক্রি', 'Total sales')} value={tk(life.sales)}>
                <div className="text-[11px] text-muted">
                    {L(`${fmtNum(life.bills)}টা বিল`, `${fmtNum(life.bills)} bills`)}{life.since ? L(` · ${fmtDate(life.since)} থেকে`, ` · since ${fmtDate(life.since)}`) : ''}
                </div>
            </Cell>
            <Cell to="money" label={L('টাকা পেয়েছি', 'Money received')} value={tk(life.collected)}>
                <div className="text-[11px] text-muted">{L(`${fmtNum(life.collects)} বার`, `${fmtNum(life.collects)} times`)}</div>
            </Cell>
            {/* a claim waiting for a decision is not money yet — count it, show the ৳ only once it came off the বাকি */}
            <Cell to="returns" label={L('রিটার্ন ও ক্লেইম', 'Returns & claims')} value={L(`${fmtNum(returns.length)}টা`, fmtNum(returns.length))}>
                <div className={cx('text-[11px]', openReturns.length ? 'text-amber-700' : 'text-muted')}>
                    {openReturns.length ? L(`${fmtNum(openReturns.length)}টার সিদ্ধান্ত বাকি`, `${fmtNum(openReturns.length)} to decide`) : life.returns ? L(`বাকি থেকে কমেছে ${tk(life.returns)}`, `${tk(life.returns)} off the due`) : L('কিছু নেই', 'None')}
                </div>
            </Cell>
            <Cell to="history" label={L('শেষ অর্ডার', 'Last order')} value={o.lastOrder ? fmtDate(o.lastOrder) : '—'}>
                <div className="text-[11px] text-muted">{L('শেষ ভিজিট', 'Last visit')} {o.lastVisit ? fmtDate(o.lastVisit) : '—'}</div>
            </Cell>
        </Card>
    );

    const tabs = [
        { value: 'overview', icon: LayoutDashboard, label: L('ওভারভিউ', 'Overview'), count: todo.length ? fmtNum(todo.length) : undefined },
        { value: 'orders', icon: ClipboardList, label: L('অর্ডার', 'Orders'), count: fmtNum(data.pos.length) },
        { value: 'meds', icon: Pill, label: L('ওষুধ', 'Medicines') },
        { value: 'money', icon: Wallet, label: L('পেমেন্ট', 'Payments') },
        { value: 'returns', icon: Undo2, label: L('রিটার্ন ও ক্লেইম', 'Returns & claims'), count: openReturns.length ? fmtNum(openReturns.length) : undefined },
        { value: 'history', icon: History, label: L('হিস্ট্রি', 'History') },
        { value: 'terms', icon: BadgePercent, label: L('ক্রেডিট ও ডিসকাউন্ট', 'Credit & discount') },
    ];

    return (
        <>
            <PartyProfile
                back={{ to: '/supplier/pharmacies', label: L('আমার ফার্মেসিগুলো', 'My pharmacies') }}
                title={o.name}
                initial={o.name[0]}
                badge={<Badge tone={st[1]}>{L(st[0], st[2])}</Badge>}
                subtitle={
                    <span className="inline-flex flex-wrap items-center gap-x-2">
                        <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {o.area || '—'}</span>
                        {o.phone && <span className="tabular-nums">{o.phone}</span>}
                        <button type="button" onClick={() => setEditing(true)} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50">
                            <Pencil className="h-3.5 w-3.5" /> {L('এডিট', 'Edit')}
                        </button>
                    </span>
                }
                actions={actions}
                tabs={tabs}
            >
                {(tab) => (
                    <>
                        {tab === 'overview' && <Overview top={summary} s={s} o={o} todo={todo} month={data.month} dueAgain={dueAgain} onTake={(lines) => takeOrder({ shop: o.id, lines })} />}
                        {tab === 'orders' && <OrdersTab s={s} pos={data.pos} onOpen={setRec} />}
                        {tab === 'meds' && <MedsTab s={s} o={o} habits={data.habits} onOpen={setRec} />}
                        {tab === 'money' && <MoneyTab s={s} o={o} due={due} onCollect={() => setCollecting(true)} onOpen={setRec} />}
                        {tab === 'returns' && <ReturnsTab s={s} rows={returns} onOpen={setRec} />}
                        {tab === 'history' && <HistoryTab s={s} o={o} returns={returns} onOpen={setRec} />}
                        {tab === 'terms' && <TermsTab s={s} o={o} cr={cr} onApp={onApp} by={acc.member?.name || 'Office'} />}
                    </>
                )}
            </PartyProfile>

            {rec && <RecordDrawer rec={rec} onClose={() => setRec(null)} onOpen={setRec} o={o} returns={returns} />}
            {editing && <EditPharmacy s={s} o={o} by={acc.member?.name || 'Office'} onClose={() => setEditing(false)} />}
            <Drawer open={collecting} onClose={() => setCollecting(false)} title={L(`টাকা নিন — ${o.name}`, `Take money — ${o.name}`)} subtitle={L(`বাকি ${tk(o.outstanding)}`, `Due ${tk(o.outstanding)}`)}>
                {collecting && <CollectForm head={false} outletId={o.id} by={acc.member?.name || 'Office'} onDone={() => setCollecting(false)} onCancel={() => setCollecting(false)} />}
            </Drawer>
            <Drawer
                open={talking}
                onClose={() => setTalking(false)}
                title={onApp ? L(`মেসেজ — ${o.name}`, `Message — ${o.name}`) : `WhatsApp — ${o.name}`}
                subtitle={onApp ? L('অ্যাপে আছে — এখানে লিখলেই পাবে', 'On the app — they get what you write here') : L('অ্যাপে নেই — WhatsApp-এ যাবে', 'Not on the app — goes by WhatsApp')}
                // the full page sits at the top (owner: "top a thakbe"); the writing box stays pinned at the bottom
                headerExtra={
                    <Link to={`/supplier/messages?o=${o.id}`} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
                        {L('পুরো পাতা', 'Full page')} <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                }
                bodyClassName={onApp ? '!overflow-hidden !p-0 flex flex-col' : undefined}
            >
                {talking &&
                    (onApp ? (
                        // fills the drawer: messages scroll, the box to write stays fixed at the bottom
                        <TradeChat supplierId={ME} outletId={o.id} side="supplier" height="" className="min-h-0 flex-1 !rounded-none !ring-0" />
                    ) : (
                        <WaQuick s={s} o={o} due={due} />
                    ))}
            </Drawer>
        </>
    );
}

/** Off-app shop: the few lines a distributor actually sends on WhatsApp, one tap each, or own words — opens WhatsApp. */
function WaQuick({ s, o, due }) {
    const [text, setText] = useState('');
    const lines = [
        o.outstanding > 0 && `আপনার বাকি ${tk(o.outstanding)}${due.late ? ` — সবচেয়ে পুরোনো বিল ${digits(due.oldestDays)} দিনের` : ''}। সুবিধামতো দিয়ে দিয়েন।`,
        'আপনার মাল আজ বিকেলে পৌঁছাবে।',
        'অর্ডার নিয়েছি, ধন্যবাদ।',
        'কিছু লাগবে? লিস্টটা পাঠিয়ে দিন।',
        'নতুন অফার আছে — জানতে চাইলে কল দিন।',
    ].filter(Boolean);
    const from = s.sup_profile?.name ? `${s.sup_profile.name}: ` : '';
    const { L } = s;
    if (!o.phone) return <p className="text-sm text-muted">{L('ফোন নম্বর নেই — "ক্রেডিট ও ডিসকাউন্ট" বা আমার ফার্মেসিগুলো থেকে যোগ করুন।', 'No phone number — add it from "Credit & discount" or My pharmacies.')}</p>;
    return (
        <div className="space-y-3">
            <div className="text-xs text-muted">{L('এক চাপে পাঠান', 'Send in one tap')}</div>
            <ul className="space-y-2">
                {lines.map((l) => (
                    <li key={l}>
                        <a href={waTo(o.phone, from + l)} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm ring-1 ring-line hover:bg-emerald-50 hover:ring-emerald-200">
                            <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                            <span className="min-w-0 flex-1">{l}</span>
                        </a>
                    </li>
                ))}
            </ul>
            <div className="text-xs text-muted">{L('নিজে লিখুন', 'Write your own')}</div>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="w-full rounded-xl border border-line bg-white p-3 text-sm" placeholder={L('যা বলতে চান…', 'What you want to say…')} />
            <a
                href={text.trim() ? waTo(o.phone, from + text.trim()) : undefined}
                target="_blank"
                rel="noreferrer"
                aria-disabled={!text.trim()}
                className={cx('flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-semibold text-white', !text.trim() && 'pointer-events-none opacity-40')}
            >
                <MessageCircle className="h-4 w-4" /> {L('WhatsApp-এ পাঠান', 'Send on WhatsApp')}
            </a>
            <p className="text-xs text-muted">{L('অর্ডারের মেসেজ এলে "অর্ডার নিন"-এ পেস্ট করুন — ওষুধ নিজে বসে যায়।', 'When an order message comes, paste it in "Take order" — the medicines fill in by themselves.')}</p>
        </div>
    );
}

/** "আজ কী করতে হবে" + this month + what it may need again. */
function Overview({ top, s, o, todo, month, dueAgain, onTake }) {
    const toneCls = { red: 'bg-rose-50 ring-rose-200', amber: 'bg-amber-50 ring-amber-200', green: 'bg-emerald-50 ring-emerald-200', slate: 'bg-slate-50 ring-line' };
    const { L } = s;
    return (
        <div className="space-y-3">
            {top}
            <Card className="p-4">
                <div className="mb-2 font-semibold">{L('এখন যা করার', 'To do now')}</div>
                {!todo.length ? (
                    <p className="flex items-center gap-2 text-sm text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" /> {L('এই ফার্মেসির সাথে কিছু আটকে নেই।', 'Nothing is stuck with this pharmacy.')}
                    </p>
                ) : (
                    <ul className="space-y-2">
                        {todo.map((x, i) => (
                            <li key={i} className={cx('flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1', toneCls[x.tone])}>
                                <AlertTriangle className={cx('h-4 w-4 shrink-0', x.tone === 'red' ? 'text-rose-600' : x.tone === 'green' ? 'text-emerald-600' : 'text-amber-600')} />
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

            <Card className="p-4">
                <div className="mb-2 flex items-baseline justify-between">
                    <span className="font-semibold">{L('এই মাসে', 'This month')}</span>
                    <Link to={`/supplier/trade-book?p=month&by=shop`} className="text-xs font-medium text-brand-700">
                        {L('সব ফার্মেসির সাথে তুলনা →', 'Compare with all pharmacies →')}
                    </Link>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                        [L('বিক্রি', 'Sales'), tk(month.sales)],
                        [month.guess ? L('লাভ (আনুমানিক)', 'Profit (estimate)') : L('লাভ', 'Profit'), tk(month.profit)],
                        [L('আদায়', 'Collected'), tk(month.collected)],
                        [L('বিল', 'Bills'), L(`${fmtNum(month.bills)}টা`, fmtNum(month.bills))],
                    ].map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-slate-50 p-2.5">
                            <div className="text-xs text-muted">{k}</div>
                            <div className="font-semibold tabular-nums">{v}</div>
                        </div>
                    ))}
                </div>
            </Card>

            {/* medicines it buys again and again and that are due again — one tap fills an order */}
            {dueAgain.length > 0 && (
                <Card className="p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="font-semibold">{L('আবার লাগার সময় হয়েছে', 'Time to order again')}</span>
                        <Button size="sm" onClick={() => onTake(dueAgain.map((h) => ({ medicineId: h.medicineId, unit: h.unit, qty: h.qty })))}>
                            <ClipboardPen className="h-4 w-4" /> {L('অর্ডারে বসান', 'Put in order')}
                        </Button>
                    </div>
                    <ul className="space-y-1 text-sm">
                        {dueAgain.map((h) => (
                            <li key={h.medicineId} className="flex justify-between gap-2">
                                <span>{s.medicineById(h.medicineId)?.brand}</span>
                                <span className="text-xs text-muted">
                                    {L(`গতবার ${fmtQty(h.qty, h.unit)} · সাধারণত ${digits(h.gap)} দিনে · ${digits(h.since)} দিন হলো`, `Last ${fmtQty(h.qty, h.unit)} · usually every ${digits(h.gap)} days · ${digits(h.since)} days now`)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
            {!o.phone && <p className="text-xs text-muted">{L('ফোন নম্বর নেই — "ক্রেডিট ও ডিসকাউন্ট"-এ বা আমার ফার্মেসিগুলো থেকে যোগ করুন।', 'No phone number — add it in "Credit & discount" or My pharmacies.')}</p>}
        </div>
    );
}

function TodoAct({ act }) {
    const [, setTab] = useTabSetter();
    const cls = 'shrink-0 inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-brand-800 ring-1 ring-brand-200 hover:bg-brand-50';
    if (act.to) return <Link to={act.to} className={cls}>{act.label} <ChevronRight className="h-3.5 w-3.5" /></Link>;
    if (act.href) return <a href={act.href} className={cls}>{act.label}</a>;
    if (act.tab) return <button type="button" onClick={() => setTab(act.tab)} className={cls}>{act.label}</button>;
    return <button type="button" onClick={act.run} className={cls}>{act.label}</button>;
}

// the profile keeps its open tab in ?tab= (PartyProfile) — a to-do can jump to another tab
const useTabSetter = () => useTab('overview');

/** Every order with this pharmacy — the same list as every list (docs/cross/tables-filters.md): filter bar on the card's
 *  head (খুঁজুন · অবস্থা · কবে), table, ২৫/৫০/১০০ paging; phone = search + ফিল্টার sheet, cards, "আরও দেখুন". A shop
 *  that orders every other day has 100+ orders in a year (owner 2026-11-26). */
const PO_GROUPS = { live: (p) => ['proposed', 'ordered', 'dispatched'].includes(p.status), done: (p) => p.status === 'received', cancelled: (p) => p.status === 'cancelled' };
// a function, so the labels follow the language switch
const WHEN_OPTS = () => [
    { value: 'week', label: lx('৭ দিন', '7 days') },
    { value: 'month', label: lx('এই মাস', 'This month') },
    { value: 'last', label: lx('গত মাস', 'Last month') },
    { value: '3m', label: lx('৩ মাস', '3 months') },
];
const inWhen = (at, key) => {
    if (!key) return true;
    const r = periodRange(key);
    const d = new Date(at);
    return d >= r.from && d < r.to;
};

function OrdersTab({ s, pos, onOpen }) {
    const F0 = { search: '', status: '', when: '' };
    const [f, setF] = useState(F0);
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return pos
            .filter((p) => !f.status || PO_GROUPS[f.status](p))
            .filter((p) => inWhen(p.at, f.when))
            .filter((p) => !q || `${p.id} ${linesText(s, p.lines)} ${p.takenBy || ''} ${p.deliveryBy || ''}`.toLowerCase().includes(q));
    }, [pos, f, s]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f] });
    const { L } = s;
    if (!pos.length) return <EmptyState icon={ClipboardPen} title={L('এখনো কোনো অর্ডার নেই', 'No orders yet')} text={L('উপরে "অর্ডার নিন" চাপুন।', 'Tap "Take order" above.')} />;
    const n = (k) => fmtNum(pos.filter(PO_GROUPS[k]).length);
    const badges = (p) => {
        const [label, tone, en] = PO_ST[p.status] || [p.status, 'slate', p.status];
        return (
            <span className="flex flex-wrap gap-1">
                <Badge tone={tone}>{L(label, en)}</Badge>
                {p.waitStock && <Badge tone="amber">{L('পরে দেব', 'Give later')}</Badge>}
                {p.memo && <Badge tone="slate">{L('মেমো', 'Memo')}</Badge>}
            </span>
        );
    };
    const who = (p) => [p.takenBy, p.deliveryBy && L(`নিয়ে গেছেন ${p.deliveryBy}`, `carried by ${p.deliveryBy}`)].filter(Boolean).join(' · ');
    const challan = (p) =>
        p.status !== 'proposed' && (
            <Button size="sm" variant="outline" onClick={(e) => (e.stopPropagation(), printChallan(s, p))}>
                <Printer className="h-4 w-4" /> {L('চালান', 'Challan')}
            </Button>
        );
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
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('অর্ডার নং / ওষুধ / কে', 'Order no. / medicine / who') },
                    { name: 'status', type: 'select', showInToolbar: true, label: L('অবস্থা', 'Status'), placeholder: L('সব', 'All'), options: [{ value: 'live', label: `${L('চলছে', 'Running')} (${n('live')})` }, { value: 'done', label: `${L('পৌঁছেছে', 'Arrived')} (${n('done')})` }, { value: 'cancelled', label: `${L('বাতিল', 'Cancelled')} (${n('cancelled')})` }] },
                    { name: 'when', type: 'select', label: L('কবে', 'When'), placeholder: L('সব সময়', 'All time'), options: WHEN_OPTS() },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('অর্ডার', 'Order'), width: '190px' },
                    { label: L('কবে · কে', 'When · who'), width: '190px' },
                    { label: L('ওষুধ', 'Medicines') },
                    { label: L('মোট', 'Total'), width: '110px', className: 'text-right' },
                    { label: L('কাজ', 'Action'), width: '110px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(p) => p.id}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                renderRow={(p) => (
                    <DataTableRow key={p.id} onClick={() => onOpen({ type: 'order', id: p.id })} className="cursor-pointer">
                        <DataTableCell>
                            <div className="font-medium">{p.id}</div>
                            <div className="mt-0.5">{badges(p)}</div>
                        </DataTableCell>
                        <DataTableCell className="text-xs text-muted">
                            {fmtDate(p.at)}
                            {who(p) && <div>{who(p)}</div>}
                        </DataTableCell>
                        <DataTableCell className="text-sm">{linesText(s, p.lines)}</DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{tk(poTotal(p))}</DataTableCell>
                        <DataTableCell className="text-right">{challan(p)}</DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(p) => (
                    <Card className="p-3.5" onClick={() => onOpen({ type: 'order', id: p.id })}>
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="font-medium">{p.id}</div>
                                <div className="mt-0.5">{badges(p)}</div>
                                <div className="mt-0.5 text-xs text-muted">
                                    {fmtDate(p.at)}
                                    {who(p) ? ` · ${who(p)}` : ''}
                                </div>
                            </div>
                            <b className="shrink-0 tabular-nums">{tk(poTotal(p))}</b>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-700">{linesText(s, p.lines)}</p>
                        {p.status !== 'proposed' && <div className="mt-2">{challan(p)}</div>}
                    </Card>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
            <Link to="/supplier/orders" className="mt-2 block text-center text-xs font-medium text-brand-700">
                {L('সব ফার্মেসির অর্ডার →', 'Orders of all pharmacies →')}
            </Link>
        </div>
    );
}

/** What it buys, one row per medicine — same list rules as every list (filter · table · paging; a big shop takes 300+
 *  medicines). কবে picks the period (all time by default), কোম্পানি narrows; a row opens every bill of that medicine. */
function MedsTab({ s, o, habits, onOpen }) {
    const { L } = s;
    const F0 = { search: '', company: '', when: '' };
    const [f, setF] = useState(F0);
    const ever = useMemo(() => tradeEvents(s, { from: new Date(0), to: new Date(Date.now() + 864e5) }).filter((e) => e.outletId === o.id && (e.kind === 'sale' || e.kind === 'return')), [s, o]);
    const all = useMemo(
        () =>
            Object.values(
                ever
                    .filter((e) => inWhen(e.at, f.when))
                    .reduce((g, e) => {
                        const k = e.medicineId || 'none';
                        const r = (g[k] ||= { k, id: e.medicineId, m: e.medicineId ? s.medicineById(e.medicineId) : null, base: 0, amount: 0, ret: 0, bills: new Set(), last: null });
                        if (e.kind === 'sale') (r.base += e.base), (r.amount += e.amount), r.bills.add(e.ref);
                        else r.ret += e.amount;
                        if (!r.last || e.at > r.last) r.last = e.at;
                        return g;
                    }, {}),
            ).sort((a, b) => b.amount - a.amount),
        [ever, f.when, s],
    );
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return all.filter((r) => !f.company || r.m?.company === f.company).filter((r) => !q || `${r.m?.brand || ''} ${r.m?.generic || ''} ${r.m?.company || ''}`.toLowerCase().includes(q));
    }, [all, f]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f] });
    const habitOf = (id) => habits.find((h) => h.medicineId === id);
    if (!ever.length) return <EmptyState icon={Store} title={L('এখনো কিছু নেয়নি', 'Has taken nothing yet')} text={L('অর্ডার হলে এখানে ওষুধ ধরে দেখাবে।', 'Once it orders, medicines show here.')} />;
    const companies = [...new Set(all.map((r) => r.m?.company).filter(Boolean))].sort();
    const sub = (r) => {
        const h = r.m && habitOf(r.m.id);
        return [L(`${fmtNum(r.bills.size)}টা বিল`, `${fmtNum(r.bills.size)} bills`), r.last ? `${L('শেষ', 'last')} ${fmtDate(r.last)}` : '', h ? L(`সাধারণত ${digits(h.gap)} দিনে`, `usually every ${digits(h.gap)} days`) : ''].filter(Boolean).join(' · ');
    };
    const flags = (r) => {
        const h = r.m && habitOf(r.m.id);
        return (
            <>
                {h?.due && <span className="block text-xs font-medium text-amber-700">{L(`আবার লাগার সময় হয়েছে (${digits(h.since)} দিন হলো)`, `Time to order again (${digits(h.since)} days now)`)}</span>}
                {r.ret > 0 && <span className="block text-xs text-amber-700">{L('ফেরত', 'Returns')} {tk(r.ret)}</span>}
            </>
        );
    };
    const open = (r) => r.id && onOpen({ type: 'med', id: r.id });
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={L(`ওষুধ · ${fmtNum(all.length)}টা`, `Medicines · ${fmtNum(all.length)}`)}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / জেনেরিক / কোম্পানি', 'Medicine / generic / company') },
                    { name: 'when', type: 'select', showInToolbar: true, label: L('কবে', 'When'), placeholder: L('সব সময়', 'All time'), options: WHEN_OPTS() },
                    { name: 'company', type: 'select', label: L('কোম্পানি', 'Company'), placeholder: L('সব কোম্পানি', 'All companies'), options: companies.map((c) => ({ value: c, label: c })) },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('ওষুধ', 'Medicine') },
                    { label: L('পরিমাণ', 'Qty'), width: '130px', className: 'text-right' },
                    { label: L('বিল · শেষ কবে', 'Bills · last'), width: '230px' },
                    { label: L('বিক্রি', 'Sold'), width: '120px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(r) => r.k}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                renderRow={(r) => (
                    <DataTableRow key={r.k} onClick={() => open(r)} className="cursor-pointer">
                        <DataTableCell>
                            <div className="font-medium">{r.m?.brand || L('বিলে ওষুধ লেখা নেই', 'No medicine on bill')}</div>
                            {r.m?.company && <div className="text-xs text-muted">{r.m.company}</div>}
                            {flags(r)}
                        </DataTableCell>
                        <DataTableCell className="text-right tabular-nums">{r.m && r.base ? fmtQty(r.base, r.m.pack) : '—'}</DataTableCell>
                        <DataTableCell className="text-xs text-muted">{sub(r)}</DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{tk(r.amount)}</DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(r) => (
                    <Card className="p-3.5" onClick={() => open(r)}>
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="font-medium">{r.m?.brand || L('বিলে ওষুধ লেখা নেই', 'No medicine on bill')}</div>
                                <div className="text-xs text-muted">{[r.m && r.base ? fmtQty(r.base, r.m.pack) : '', sub(r)].filter(Boolean).join(' · ')}</div>
                                {flags(r)}
                            </div>
                            <b className="shrink-0 tabular-nums">{tk(r.amount)}</b>
                        </div>
                    </Card>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
        </div>
    );
}

/** পেমেন্ট: this month's statement (send it) · the bills still open · the full খাতা from the first day (shopLedger):
 *  every bill / payment / credit note with the বাকি after it, filter + paging, a row opens the record (and its fix). */
function MoneyTab({ s, o, due, onCollect, onOpen }) {
    const { L } = s;
    const F0 = { search: '', kind: '', when: '' };
    const [f, setF] = useState(F0);
    const book = useMemo(() => shopLedger(s, o), [s, o]);
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return book
            .filter((r) => !f.kind || (f.kind === 'fixed' ? r.fixed || r.state : r.kind === f.kind))
            .filter((r) => inWhen(r.at, f.when))
            .filter((r) => !q || `${r.id} ${r.text} ${r.who || ''}`.toLowerCase().includes(q))
            .slice()
            .reverse(); // newest first on screen
    }, [book, f]);
    const tbl = useLocalTable(rows, { perPage: 50, resetOn: [f] });
    const n = (k) => fmtNum(book.filter((r) => r.kind === k).length);
    const sumDr = rows.reduce((a, r) => a + r.dr, 0);
    const sumCr = rows.reduce((a, r) => a + r.cr, 0);
    const KIND_ICON = { opening: History, bill: Receipt, pay: Wallet, credit: Undo2 };
    const print = () =>
        printTable({
            title: `${o.name} — ${L('খাতা', 'Ledger')}`,
            period: f.when ? WHEN_OPTS().find((w) => w.value === f.when)?.label : L('শুরু থেকে আজ', 'From the start to today'),
            headers: [L('তারিখ', 'Date'), L('বিবরণ', 'Details'), L('বিল (+)', 'Bill (+)'), L('পেলাম (−)', 'Paid (−)'), L('বাকি', 'Due')],
            rows: rows.slice().reverse().map((r) => [fmtDate(r.at), `${r.text}${r.state ? ` (${r.state})` : ''}`, r.dr ? tk(r.dr) : '', r.cr ? tk(r.cr) : '', tk(r.bal)]),
            totals: [[L('এখন বাকি', 'Due now'), tk(o.outstanding)]],
            shop: s.sup_profile?.name || '',
            rightFrom: 2,
        });
    const amt = (r) =>
        r.dr ? (
            <span className="text-rose-700">+{tk(r.dr)}</span>
        ) : r.cr ? (
            <span className="text-emerald-700">−{tk(r.cr)}</span>
        ) : (
            <s className="text-muted">{tk(r.amt)}</s>
        );
    const line = (r) => (
        <>
            <span className="block">{r.text}</span>
            <span className="block text-xs text-muted">
                {[r.who, r.state].filter(Boolean).join(' · ')}
                {r.fixed && <Badge tone="amber" className="ml-1">{L('ঠিক করা', 'corrected')}</Badge>}
            </span>
        </>
    );
    const Icon = (r) => {
        const I = KIND_ICON[r.kind] || Receipt;
        return <I className="h-4 w-4 shrink-0 text-muted" />;
    };
    return (
        <div className="space-y-3">
            <ShopStatement outletId={o.id} fixed />
            <Card className="p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="font-semibold">{L(`খোলা বিল · ${fmtNum(due.bills.length)}টা`, `Open bills · ${fmtNum(due.bills.length)}`)}</span>
                    <Button size="sm" variant="outline" onClick={onCollect}>
                        <Wallet className="h-4 w-4" /> {L('টাকা নিন', 'Take money')}
                    </Button>
                </div>
                {!due.bills.length ? (
                    <p className="text-sm text-emerald-700">{L('কোনো বিল খোলা নেই।', 'No open bills.')}</p>
                ) : (
                    <ul className="space-y-1 text-sm">
                        {due.bills.map((b) => (
                            <li key={b.id}>
                                <button type="button" disabled={b.opening} onClick={() => onOpen({ type: 'bill', id: b.id })} className="flex w-full items-center justify-between gap-2 rounded-lg px-1 py-0.5 text-left hover:bg-slate-50 disabled:hover:bg-transparent">
                                    <span>
                                        {b.opening ? L('আগের বাকি', 'Old due') : b.id} <span className="text-xs text-muted">· {fmtDate(b.at)}</span>
                                    </span>
                                    <span className="flex items-center gap-2">
                                        <span className={cx('rounded-md px-1.5 text-xs ring-1', b.late ? 'bg-rose-50 text-rose-700 ring-rose-200' : 'bg-slate-50 text-slate-600 ring-line')}>{L(`${digits(b.days)} দিন`, `${digits(b.days)} days`)}</span>
                                        <b className="tabular-nums">{tk(b.due)}</b>
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                <p className="mt-2 text-xs text-muted">{L('টাকা এলে আগে পুরোনো বিলে বসে — খাতার নিয়মেই।', 'Money clears the oldest bill first — the book rule.')}</p>
            </Card>

            <div>
                <DataTableFilters
                    variant="dropdown"
                    title={L('পুরো খাতা — শুরু থেকে', 'Full ledger — from the start')}
                    className="mb-3"
                    manual={false}
                    debounceMs={200}
                    filters={f}
                    setFilters={setF}
                    onReset={() => setF(F0)}
                    toolbarActions={
                        <Button variant="outline" onClick={print}>
                            <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                        </Button>
                    }
                    fields={[
                        { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('বিল নং / কে / বিকাশ', 'Bill no. / who / bKash') },
                        { name: 'kind', type: 'select', showInToolbar: true, label: L('কী', 'What'), placeholder: L('সব', 'All'), options: [{ value: 'bill', label: `${L('বিল', 'Bills')} (${n('bill')})` }, { value: 'pay', label: `${L('টাকা পাওয়া', 'Money received')} (${n('pay')})` }, { value: 'credit', label: `${L('ক্রেডিট নোট', 'Credit notes')} (${n('credit')})` }, { value: 'fixed', label: L('ঠিক করা / অপেক্ষায় / বাতিল', 'Corrected / waiting / cancelled') }] },
                        { name: 'when', type: 'select', label: L('কবে', 'When'), placeholder: L('শুরু থেকে', 'From the start'), options: WHEN_OPTS() },
                    ]}
                />
                <DataTable
                    columns={[
                        { label: L('তারিখ', 'Date'), width: '120px' },
                        { label: L('বিবরণ', 'Details') },
                        { label: L('বিল (+) / পেলাম (−)', 'Bill (+) / paid (−)'), width: '170px', className: 'text-right' },
                        { label: L('বাকি', 'Due'), width: '130px', className: 'text-right' },
                    ]}
                    data={tbl.data}
                    rowKey={(r) => r.id}
                    notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                    renderRow={(r) => (
                        <DataTableRow key={r.id} onClick={r.rec ? () => onOpen(r.rec) : undefined} className={r.rec ? 'cursor-pointer' : 'bg-slate-50/60'}>
                            <DataTableCell className="text-xs text-muted">{fmtDate(r.at)}</DataTableCell>
                            <DataTableCell>
                                <span className="flex items-start gap-2">
                                    {Icon(r)}
                                    <span className="min-w-0">{line(r)}</span>
                                </span>
                            </DataTableCell>
                            <DataTableCell className="text-right font-medium tabular-nums">{amt(r)}</DataTableCell>
                            <DataTableCell className="text-right font-semibold tabular-nums">{tk(r.bal)}</DataTableCell>
                        </DataTableRow>
                    )}
                    mobileCard={(r) => (
                        <Card className="p-3" onClick={r.rec ? () => onOpen(r.rec) : undefined}>
                            <div className="flex items-start gap-2">
                                {Icon(r)}
                                <div className="min-w-0 flex-1 text-sm">
                                    {line(r)}
                                    <span className="block text-xs text-muted">{fmtDate(r.at)}</span>
                                </div>
                                <div className="shrink-0 text-right text-sm">
                                    <div className="font-medium tabular-nums">{amt(r)}</div>
                                    <div className="text-xs text-muted">{L('বাকি', 'due')} {tk(r.bal)}</div>
                                </div>
                            </div>
                        </Card>
                    )}
                    footer={
                        <>
                            <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 pt-3 text-xs text-muted">
                                <span>{L('এই বাছাইয়ে বিল', 'Bills here')} <b className="text-rose-700">+{tk(sumDr)}</b></span>
                                <span>{L('পেলাম', 'Paid')} <b className="text-emerald-700">−{tk(sumCr)}</b></span>
                                <span>{L('এখন বাকি', 'Due now')} <b className="text-ink">{tk(o.outstanding)}</b></span>
                            </div>
                            <DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[50, 100, 200]} loadMore={tbl.loadMore} />
                        </>
                    }
                />
            </div>
        </div>
    );
}

/** Returns, expiry claims, damage — filter (অবস্থা · ধরন · কবে), paging; a row opens it (decide from there).
 *  Credit notes live in the পেমেন্ট খাতা (they are money off the বাকি). */
function ReturnsTab({ s, rows: all, onOpen }) {
    const { L } = s;
    const KIND = { return: L('ফেরত', 'Return'), expiry: L('মেয়াদের দাবি', 'Expiry claim'), damage: L('ভাঙা / নষ্ট', 'Broken / damaged') };
    const F0 = { search: '', state: '', kind: '', when: '' };
    const [f, setF] = useState(F0);
    const stateOf = (r) => (!r.decision ? 'open' : r.decision.status === 'accepted' ? 'accepted' : 'refused');
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return all
            .filter((r) => !f.state || stateOf(r) === f.state)
            .filter((r) => !f.kind || r.kind === f.kind)
            .filter((r) => inWhen(r.at, f.when))
            .filter((r) => !q || `${r.id} ${s.medicineById(r.medicineId)?.brand || ''} ${r.batch || ''} ${r.note || ''}`.toLowerCase().includes(q))
            .slice()
            .sort((a, b) => String(b.at).localeCompare(String(a.at)));
    }, [all, f, s]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f] });
    if (!all.length) return <EmptyState icon={CheckCircle2} title={L('কোনো ফেরত বা দাবি নেই', 'No returns or claims')} text={L('ফার্মেসি মাল ফেরত দিলে বা মেয়াদের দাবি করলে এখানে আসবে।', 'Returns and expiry claims from the pharmacy come here.')} />;
    const cnt = (k) => fmtNum(all.filter((r) => stateOf(r) === k).length);
    const decision = (r) =>
        r.decision ? (r.decision.status === 'accepted' ? <Badge tone="green">{L(`মেনে নেওয়া · ${tk(r.decision.credit)}`, `Accepted · ${tk(r.decision.credit)}`)}</Badge> : <Badge tone="slate">{L('বাতিল', 'Refused')}</Badge>) : <Badge tone="amber">{L('সিদ্ধান্ত বাকি', 'To decide')}</Badge>;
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
                toolbarActions={
                    <Link to="/supplier/orders?tab=returns" className="inline-flex h-11 items-center rounded-xl px-3 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        {L('সিদ্ধান্ত দিন →', 'Decide →')}
                    </Link>
                }
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / ব্যাচ / নং', 'Medicine / batch / no.') },
                    { name: 'state', type: 'select', showInToolbar: true, label: L('অবস্থা', 'State'), placeholder: L('সব', 'All'), options: [{ value: 'open', label: `${L('সিদ্ধান্ত বাকি', 'To decide')} (${cnt('open')})` }, { value: 'accepted', label: `${L('মেনে নেওয়া', 'Accepted')} (${cnt('accepted')})` }, { value: 'refused', label: `${L('বাতিল', 'Refused')} (${cnt('refused')})` }] },
                    { name: 'kind', type: 'select', label: L('ধরন', 'Kind'), placeholder: L('সব', 'All'), options: Object.entries(KIND).map(([value, label]) => ({ value, label })) },
                    { name: 'when', type: 'select', label: L('কবে', 'When'), placeholder: L('সব সময়', 'All time'), options: WHEN_OPTS() },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('ওষুধ', 'Medicine') },
                    { label: L('ধরন · কবে', 'Kind · when'), width: '200px' },
                    { label: L('সিদ্ধান্ত', 'Decision'), width: '200px' },
                    { label: L('দাম', 'Value'), width: '110px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(r) => r.id}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                renderRow={(r) => (
                    <DataTableRow key={r.id} onClick={() => onOpen({ type: 'return', id: r.id })} className="cursor-pointer">
                        <DataTableCell>
                            <div className="font-medium">{s.medicineById(r.medicineId)?.brand || '—'}</div>
                            <div className="text-xs text-muted">{[r.id, r.batch, r.qty].filter(Boolean).join(' · ')}</div>
                        </DataTableCell>
                        <DataTableCell className="text-xs text-muted">
                            {KIND[r.kind] || r.kind} · {fmtDate(r.at)}
                        </DataTableCell>
                        <DataTableCell>{decision(r)}</DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{tk(r.value)}</DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(r) => (
                    <Card className="p-3.5" onClick={() => onOpen({ type: 'return', id: r.id })}>
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="font-medium">{s.medicineById(r.medicineId)?.brand || '—'}</div>
                                <div className="text-xs text-muted">
                                    {KIND[r.kind] || r.kind} · {fmtDate(r.at)}
                                </div>
                                <div className="mt-1">{decision(r)}</div>
                            </div>
                            <b className="shrink-0 tabular-nums">{tk(r.value)}</b>
                        </div>
                    </Card>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
        </div>
    );
}

/** হিস্ট্রি — every order, bill, payment, return, visit and credit change with this pharmacy, newest first, one line each,
 *  grouped by day. Same filter bar + paging as every list (খুঁজুন · কী · কবে, ৫০/১০০/২০০) — a busy shop has 50+ lines a
 *  month; the day-grouped timeline stays (it reads like the khata). A tap opens the tab that holds it. pharmacyHistory.js. */
const H_ICON = { order: ClipboardPen, truck: Truck, check: CheckCircle2, cancel: XCircle, bill: Receipt, money: Wallet, return: Undo2, visit: Footprints, ask: ListPlus, terms: Settings2 };
const H_TONE = { red: 'bg-rose-50 text-rose-600', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700' };
function HistoryTab({ s, o, returns, onOpen }) {
    const [, setTab] = useTab('overview');
    const F0 = { search: '', kind: '', when: '' };
    const [f, setF] = useState(F0);
    const all = useMemo(() => historyOf(s, o, returns), [s, o, returns]);
    const list = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return all
            .filter((e) => !f.kind || e.kind === f.kind)
            .filter((e) => inWhen(e.at, f.when))
            .filter((e) => !q || `${e.text} ${e.who || ''}`.toLowerCase().includes(q));
    }, [all, f]);
    const tbl = useLocalTable(list, { perPage: 50, resetOn: [f] });
    const days = [];
    tbl.data.forEach((e) => {
        const d = fmtDate(e.at);
        if (days[days.length - 1]?.d !== d) days.push({ d, rows: [] });
        days[days.length - 1].rows.push(e);
    });
    const count = (k) => fmtNum(all.filter((e) => e.kind === k).length);
    const { L } = s;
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
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('অর্ডার / বিল নং / ওষুধ / কে', 'Order / bill no. / medicine / who') },
                    { name: 'kind', type: 'select', showInToolbar: true, label: L('কী', 'What'), placeholder: `${L('সব', 'All')} (${fmtNum(all.length)})`, options: HISTORY_KINDS.filter((k) => k.value !== 'all').map((k) => ({ value: k.value, label: `${k.label} (${count(k.value)})` })) },
                    { name: 'when', type: 'select', label: L('কবে', 'When'), placeholder: L('সব সময়', 'All time'), options: WHEN_OPTS() },
                ]}
            />
            {/* data-table-shell: joins the filter bar like a table does (one card) */}
            <div className="data-table-shell overflow-hidden rounded-2xl bg-white ring-1 ring-line">
                {!list.length && <p className="px-4 py-10 text-center text-sm text-muted">{all.length ? L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.') : L('অর্ডার, টাকা, ফেরত, ভিজিট বা ক্রেডিট বদল হলে নিজে থেকে এখানে লেখা হয়।', 'Orders, money, returns, visits and credit changes are written here by themselves.')}</p>}
                {days.map((g) => (
                    <div key={g.d}>
                        <div className="border-b border-line bg-slate-50 px-4 py-1.5 text-xs font-medium text-muted">{g.d}</div>
                        <ul className="divide-y divide-line">
                            {g.rows.map((e, i) => {
                                const Icon = H_ICON[e.icon] || ClipboardPen;
                                const go = e.rec ? () => onOpen(e.rec) : e.tab ? () => setTab(e.tab) : null;
                                const Row = go ? 'button' : 'div';
                                return (
                                    <li key={i}>
                                        <Row type={go ? 'button' : undefined} onClick={go || undefined} className={cx('flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm', go && 'hover:bg-slate-50')}>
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
                                        </Row>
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

/** এডিট — the pharmacy's own details (name, phone, area, address). Each change is written in হিস্ট্রি with who and what
 *  it was before (termsLog — the one change log of this shop), so a wrong number put in by someone can be traced. */
function EditPharmacy({ s, o, by, onClose }) {
    const { L } = s;
    const [v, setV] = useState({ name: o.name || '', phone: o.phone || '', area: o.area || '', address: o.address || '' });
    const LABEL = { name: L('নাম', 'Name'), phone: L('ফোন', 'Phone'), area: L('এলাকা', 'Area'), address: L('ঠিকানা (ঐচ্ছিক)', 'Address (optional)') };
    const changed = Object.keys(v).filter((k) => (v[k] || '').trim() !== (o[k] || ''));
    const save = () => {
        if (!v.name.trim()) return;
        const text = changed.map((k) => `${LABEL[k].replace(' (ঐচ্ছিক)', '')}: ${o[k] || '—'} → ${v[k].trim() || '—'}`).join(' · ');
        const patch = Object.fromEntries(changed.map((k) => [k, v[k].trim()]));
        s.bizUpdate('supplierOutletBook', o.id, (x) => ({ ...patch, termsLog: [{ at: new Date().toISOString(), by, text: `এডিট — ${text}` }, ...(x.termsLog || [])].slice(0, 50) }), L('ফার্মেসির তথ্য বদলানো হলো', 'Pharmacy details saved'));
        onClose();
    };
    return (
        <Drawer
            open
            onClose={onClose}
            title={L('ফার্মেসি এডিট', 'Edit pharmacy')}
            subtitle={o.name}
            dirty={changed.length > 0}
            footer={
                <div className="flex gap-2">
                    <Button className="flex-1" disabled={!changed.length || !v.name.trim()} onClick={save}>
                        {L('সেভ', 'Save')}
                    </Button>
                    <Button variant="outline" onClick={onClose}>
                        {L('বাদ', 'Cancel')}
                    </Button>
                </div>
            }
        >
            <div className="space-y-3">
                {Object.keys(LABEL).map((k) => (
                    <label key={k} className="block text-sm">
                        <span className="mb-1 block text-xs text-muted">{LABEL[k]}</span>
                        <Input value={v[k]} inputMode={k === 'phone' ? 'tel' : undefined} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
                    </label>
                ))}
                <p className="text-xs text-muted">{L('যা বদলাবেন, আগের লেখাসহ হিস্ট্রিতে থাকবে।', 'Every change stays in History with what it was before.')}</p>
            </div>
        </Drawer>
    );
}

/** Credit terms, standing discount, how the memo goes, app invite — set once, used everywhere. */
function TermsTab({ s, o, cr, onApp, by }) {
    const { bizUpdate, sup_invitePharmacy, L } = s;
    // every change is also written in the pharmacy's ইতিহাস (who, when, what) — so a later "ছাড় তো ৩% ছিল" has an answer
    // msg (Bangla) is what the log keeps; msgEn only changes the toast in English mode
    const save = (patch, msg, msgEn) => bizUpdate('supplierOutletBook', o.id, (x) => ({ ...patch, termsLog: [{ at: new Date().toISOString(), by, text: msg.replace(`${o.name}: `, '') }, ...(x.termsLog || [])].slice(0, 50) }), L(msg, msgEn));
    const [limit, setLimit] = useState(String(cr?.limit || ''));
    const [days, setDays] = useState(String(cr?.days || ''));
    const pct = o.discountPct || 0;
    return (
        <div className="space-y-3">
            <Card className="p-4">
                <div className="mb-2 font-semibold">{L('বাকির শর্ত', 'Credit terms')}</div>
                <div className="grid grid-cols-2 gap-2">
                    <label className="text-sm">
                        <span className="mb-1 block text-xs text-muted">{L('সর্বোচ্চ বাকি (৳)', 'Max due (৳)')}</span>
                        <Input inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))} />
                    </label>
                    <label className="text-sm">
                        <span className="mb-1 block text-xs text-muted">{L('কত দিনে টাকা দেবে', 'Pays within days')}</span>
                        <Input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} />
                    </label>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => save({ creditLimit: Number(limit) || 0, creditDays: Number(days) || 0 }, `${o.name}: বাকির সীমা ${tk(Number(limit) || 0)} · ${digits(Number(days) || 0)} দিন`, `${o.name}: credit limit ${tk(Number(limit) || 0)} · ${digits(Number(days) || 0)} days`)}>
                        {L('সেভ', 'Save')}
                    </Button>
                    <Button size="sm" variant={cr?.hold ? 'outline' : 'danger'} onClick={() => save({ creditHold: !cr?.hold }, cr?.hold ? `${o.name}: বাকি আবার চালু` : `${o.name}: বাকি বন্ধ — নতুন অর্ডারে সতর্কতা`, cr?.hold ? `${o.name}: credit on again` : `${o.name}: credit stopped — new orders warn`)}>
                        {cr?.hold ? L('বাকি আবার চালু করুন', 'Turn credit on again') : L('বাকি বন্ধ করুন', 'Stop credit')}
                    </Button>
                </div>
            </Card>
            <Card className="p-4">
                <div className="mb-1 font-semibold">{L('সব সময়ের ছাড়', 'Standing discount')}</div>
                <p className="mb-2 text-xs text-muted">{L('প্রতিটা অর্ডারে নিজে বসে। কোম্পানি বা ওষুধ ধরে আলাদা ছাড় "অর্ডার নিন → দেখে নিন"-এ।', 'Applied on every order by itself. Company- or medicine-wise discount is in "Take order → Check".')}</p>
                <div className="flex flex-wrap gap-1.5">
                    {[0, 1, 2, 3, 5].map((p) => (
                        <button key={p} type="button" aria-pressed={pct === p} onClick={() => save({ discountPct: p }, p ? `${o.name}: সবসময় ${digits(p)}% ছাড়` : `${o.name}: ছাড় বন্ধ`, p ? `${o.name}: always ${digits(p)}% off` : `${o.name}: discount off`)} className={cx('min-h-10 min-w-12 rounded-full px-3 text-sm ring-1', pct === p ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                            {p ? `${digits(p)}%` : L('নেই', 'None')}
                        </button>
                    ))}
                </div>
                {Object.keys(o.discountByCompany || {}).length > 0 && (
                    <p className="mt-2 text-xs text-muted">
                        {L('কোম্পানি ধরে: ', 'By company: ')}{Object.entries(o.discountByCompany).map(([c, v]) => `${c} ${digits(v)}%`).join(' · ')}
                    </p>
                )}
            </Card>
            {!onApp && (
                <Card className="p-4">
                    <div className="mb-2 font-semibold">{L('মেমো কীভাবে যাবে', 'How the memo goes')}</div>
                    {o.phone ? (
                        <Segmented
                            value={o.memoVia || 'sms'}
                            onChange={(v) => save({ memoVia: v }, `${o.name}: মেমো এখন থেকে ${v === 'whatsapp' ? 'WhatsApp-এ' : 'SMS-এ'}`, `${o.name}: memo by ${v === 'whatsapp' ? 'WhatsApp' : 'SMS'} from now`)}
                            options={[
                                { value: 'whatsapp', label: L('WhatsApp (ফ্রি)', 'WhatsApp (free)') },
                                { value: 'sms', label: 'SMS' },
                            ]}
                        />
                    ) : (
                        <p className="text-sm text-muted">{L('ফোন নম্বর নেই।', 'No phone number.')}</p>
                    )}
                    {['unclaimed', 'invited'].includes(o.status) && (
                        <Button variant="outline" className="mt-3 w-full" onClick={() => sup_invitePharmacy(o.id, 'SMS')}>
                            <Send className="h-4 w-4" /> {L('অ্যাপে আসতে বলুন — তখন অর্ডার, বিল, বাকি নিজে মিলবে', 'Ask to join the app — then orders, bills and due match by themselves')}
                        </Button>
                    )}
                </Card>
            )}
        </div>
    );
}
