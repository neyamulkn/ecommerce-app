// Pharmacy dashboard (owner: Agent X). Role-aware:
//   owner / manager → business view (owner also: All-outlets comparison + daily summary SMS/WhatsApp)
//   pharmacist → Rx / expiry / controlled focus · cashier → counter focus · store → stock & purchase focus.
// Cost/profit figures follow the Staff permission `view_cost`.

import { dateKey, openNow, scheduleFrom, todayText } from '../../lib/hours';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    TrendingUp, Wallet, HandCoins, Receipt, Boxes, AlertTriangle, CalendarClock, ShoppingCart, PackagePlus, Search,
    ScanLine, ClipboardList, ChevronRight, Check, Clock, Globe, FileText, Truck, Send, MessageSquare, Store, Building2,
    Wand2, PauseCircle, Users, Undo2, ShieldAlert, Stethoscope, ClipboardCheck, Crown, Lock, ChevronDown, HeartPulse, Package, ArrowRightLeft,
} from 'lucide-react';
import { useStore, stockStatus } from '../../mock/store';
import { limitOf } from '../../mock/slices/restock';
import { pharmacy, salesTrend } from '../../mock/data';
import { accessOf, ROLE_BN, ROLE_LABEL } from '../../mock/slices/session';
import { caseVisibleTo, pharmacyCases, followupDue, OUR } from '../../mock/slices/pharmacyCare';
import { drawerExpected, shiftRange, extraIncome } from './money';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { chequesToWatch } from './Suppliers';
import { LeakCard, useDailyJobs, SeasonHint } from './auto/AutoCards';
import { todayOrder } from './auto/reorder';
import { pairKey, unreadOf } from '../../mock/slices/tradeChat';
import RecallAlert from './RecallAlert';
import { menuFeatures } from '../../lib/shopSize';
import { FirstDayCard, firstDayDone } from './FirstDay';
import { cycleOf } from '../../mock/slices/pharmacyPacket';
import { waitingHandover } from '../../mock/slices/shiftHandover';
import { Card, Stat, Badge, SectionTitle, FormDrawer, Button, Segmented, Field, Input, PageHeader, StatusBadge, LinkButton, CheckRow, EmptyState } from '../../ui/kit';
import GlanceCards from '../../ui/GlanceCards';
import { CoachMark, CountUp, attnClass } from '../../ui/Motion';
import { taka, isToday, fmtTime, fmtDate, fmtNum, fmtQty, digits, daysUntil, cx, localDay } from '../../lib/format';
import { pharmacyTotalOf, pharmacyPaidOf } from '../../lib/saleParts';
import { paidBy } from '../../mock/slices/pharmacySales';
import { openQuick } from './QuickSheet';
import useCan from '../../lib/useCan';
import { useTranslate } from '@backend/contexts/BackendTranslationContext';
import { HandCoins as QHand, Receipt as QReceipt, PackageX as QMiss, ShoppingCart as QCart, PiggyBank as QIncome } from 'lucide-react';
import { SmsLowBanner } from '../../ui/SmsWallet';
import TrialEndCard from './TrialEndCard';
import { OUR_PH } from '../../lib/smsWallet';
import { expirySoonDays } from '../../lib/expiry';
import { srToday } from './auto/srDay';
import { batchesOf } from '../../lib/outlets';
import { inShopDay } from './dayCloseCalc';
import { orderWatch } from './orderRows';

const METHOD_BN = { Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Rocket: 'রকেট', Card: 'কার্ড', Split: 'ভাগে', Due: 'বাকি' };
const mName = (m, L) => L(METHOD_BN[m] || m, m);

/* ---------- data helpers ---------- */

export function useKpis() {
    const st = useStore();
    const { medicines, customers, stk_outlets = [] } = st;
    // Every outlet from its own live bills, expenses and batches (lib/outlets.js) — the compare and the
    // "সব আউটলেট" total add up exactly what each outlet's own pages show.
    const raw = st.__all || st;
    return useMemo(() => {
        const sales = raw.sales || [];
        const expenses = raw.expenses || [];
        const kpiOf = (o) => {
            const mine = (x) => (x.outletId || 'main') === o.id;
            const today = sales.filter((s) => mine(s) && !s.voided && isToday(s.at));
            const byMethod = {};
            for (const s of today) if (pharmacyPaidOf(s) > 0) byMethod[s.method] = (byMethod[s.method] || 0) + pharmacyPaidOf(s);
            const batches = batchesOf(raw, o.id);
            const qtyOf = (id) => batches.filter((b) => b.medicineId === id && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold).reduce((a, b) => a + b.qty, 0);
            const levels = medicines.map((m) => stockStatus(m, qtyOf(m.id), limitOf(st, m)));
            const x = {
                id: o.id,
                // Doctor visit fees taken at the counter are the doctor's money — never in sales / collected.
                sales: today.reduce((a, s) => a + pharmacyTotalOf(s), 0),
                invoices: today.length,
                collected: today.reduce((a, s) => a + pharmacyPaidOf(s), 0),
                profit: today.reduce((a, s) => a + (s.profit || 0), 0),
                expense: expenses.filter((e) => mine(e) && isToday(e.at)).reduce((a, e) => a + (e.amount || 0), 0),
                byMethod,
                stockValue: batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) >= 0).reduce((a, b) => a + b.qty * (medicines.find((m) => m.id === b.medicineId)?.cost ?? b.cost), 0),
                low: levels.filter((l) => l === 'low').length,
                out: levels.filter((l) => l === 'out').length,
                expiring: batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) >= 0 && daysUntil(b.expiry) <= expirySoonDays(raw)).length, // lib/expiry.js
                live: true,
            };
            x.due = x.sales - x.collected;
            return x;
        };
        const all = (stk_outlets.length ? stk_outlets : [{ id: 'main' }]).map(kpiOf);
        const main = all.find((x) => x.id === 'main') || all[0];
        const sum = (k) => all.reduce((a, x) => a + (x[k] || 0), 0);
        const allMethods = {};
        for (const x of all) for (const [k, v] of Object.entries(x.byMethod || {})) allMethods[k] = (allMethods[k] || 0) + v;
        const total = { id: 'all', sales: sum('sales'), invoices: sum('invoices'), collected: sum('collected'), profit: sum('profit'), expense: sum('expense'), due: sum('due'), stockValue: sum('stockValue'), low: sum('low'), out: sum('out'), expiring: sum('expiring'), byMethod: allMethods };
        return { main, all, total, byId: (id) => (id === 'all' ? total : all.find((x) => x.id === id) || main), totalDue: customers.reduce((a, c) => a + c.due, 0) };
    }, [raw, medicines, customers, stk_outlets]);
}

const greet = (L) => {
    const h = new Date().getHours();
    if (h < 12) return L('শুভ সকাল', 'Good morning');
    if (h < 16) return L('শুভ দুপুর', 'Good afternoon');
    if (h < 19) return L('শুভ বিকেল', 'Good evening');
    return L('শুভ সন্ধ্যা', 'Good evening');
};

/* ---------- page ---------- */

/**
 * What patients see right now (open / closed, today's time) + one tap "আজ বন্ধ" for a sudden closure — opens again by
 * itself tomorrow. Owner / manager only. Hours themselves: Settings → খোলার সময় (lib/hours.js).
 */
function ShopOpenPill() {
    const st = useStore();
    const s = st.stk_settings?.profile?.schedule || scheduleFrom((st.networkPharmacies || []).find((x) => x.live));
    const open = openNow(s);
    const closedToday = s.closedOn === dateKey();
    return (
        <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={cx('inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1', open ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-rose-50 text-rose-800 ring-rose-200')}>
                <span className={cx('h-2 w-2 rounded-full', open ? 'bg-emerald-500' : 'bg-rose-500')} />
                {st.L('রোগীরা দেখছেন', 'Patients see')}: {open ? st.L('দোকান খোলা', 'Open') : st.L('দোকান বন্ধ', 'Closed')}{todayText(s) ? ` · ${todayText(s)}` : ''}
            </span>
            <button type="button" onClick={() => st.stk_setShopHours({ ...s, closedOn: closedToday ? null : dateKey() })} className={cx('min-h-8 rounded-full px-3 text-xs font-medium ring-1', closedToday ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50')}>
                {closedToday ? st.L('আবার খুলুন', 'Open again') : st.L('আজ বন্ধ', 'Closed today')}
            </button>
            <Link to="/pharmacy/settings?sec=hours" className="text-xs font-medium text-brand-700 underline decoration-brand-200 underline-offset-2">{st.L('খোলার সময়', 'Opening hours')}</Link>
        </div>
    );
}

export default function Dashboard() {
    const st = useStore();
    const { L, lang, session, stk_outlets = [], stk_plan } = st;
    const acc = accessOf(st);
    const k = useKpis();
    useDailyJobs();
    const role = acc.role;
    const outletId = session?.outletId || 'main';
    const outletName = outletId === 'all' ? L('সব আউটলেট', 'All outlets') : stk_outlets.find((o) => o.id === outletId)?.name || pharmacy.outlet;

    const [bnTitle, enTitle] =
        role === 'cashier' ? ['আজকের কাউন্টার', "Today's counter"] : role === 'store' ? ['স্টক ও কেনা', 'Stock & purchase'] : role === 'pharmacist' ? ['আজকের কাজ', "Today's work"] : ['আজকের ব্যবসা', "Today's business"];
    // first day (no medicine yet): the setup card above is the real work — a "১৫টার মধ্যে ১৩টা শেষ" list would be wrong
    // the SR's day (auto/srDay.js): one card above the tasks, only for those who buy, only when someone comes today
    const tasks = firstDayDone(st) ? (
        <div className="space-y-3">
            {['owner', 'manager', 'store'].includes(role) && <SrTodayCard />}
            <TodayTasks k={k} role={role} />
        </div>
    ) : null; // same moment the প্রথম দিনের কাজ card leaves

    return (
        <div className="space-y-5">
            <PageHeader className="mb-0" title={bnTitle} en={enTitle} subtitle={`${greet(L)}, ${session?.userName || pharmacy.user.name} · ${outletName}`}>
                {['owner', 'manager'].includes(role) && <ShopOpenPill />}
                {/* role / plan live in the profile; here only when it matters: the trial ends in ≤ 3 days */}
                {stk_plan?.trial && stk_plan.trialDaysLeft <= 3 && (
                    <Link to="/pharmacy/settings?sec=subscription" className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-full bg-amber-50 px-3 text-xs font-medium text-amber-900 ring-1 ring-amber-200">
                        <Crown className="h-3 w-3" /> {digits(L(`ট্রায়াল আর ${stk_plan.trialDaysLeft} দিন — প্ল্যান বাছুন`, `Trial ends in ${stk_plan.trialDaysLeft}d — pick a plan`))}
                    </Link>
                )}
            </PageHeader>

            {/* trial over → owner decides within the grace days (nobody is cut off by surprise) */}
            <TrialEndCard />

            {/* 80% of the plan's SMS used / all gone → one line to buy (owner / manager only) */}
            {['owner', 'manager'].includes(role) && <SmsLowBanner payer={OUR_PH} to="/pharmacy/settings?sec=notify" />}

            {role === 'owner' && !session.setupDone && (
                <Link to="/onboarding" className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <Wand2 className="h-6 w-6 shrink-0 text-amber-700" />
                    <div className="min-w-0 flex-1">
                        <div className="font-medium text-amber-900">{L('সেটআপ শেষ হয়নি', 'Setup not finished')}</div>
                        <div className="text-sm text-amber-800">{L('লাইসেন্স, লোকেশন, ওষুধ ও ওপেনিং স্টক দিয়ে দোকান চালু করুন।', 'Add licence, location, medicines and opening stock to go live.')}</div>
                    </div>
                    <ChevronRight className="h-5 w-5 text-amber-700" />
                </Link>
            )}

            {['owner', 'manager'].includes(role) && session.setupDone && <FirstDayCard />}

            <RecallAlert />
            {/* cashier, pharmacist and store get their own one row inside their view — never two rows */}
            {!['cashier', 'pharmacist', 'store'].includes(role) && <QuickRow L={L} />}
            {/* KPIs first; "আজকের কাজ" (top 3 + আরও) follows the numbers inside each view. */}
            {role === 'cashier' && <CashierView k={k} tasks={tasks} />}
            {role === 'pharmacist' && <PharmacistView k={k} tasks={tasks} />}
            {role === 'store' && <StoreView k={k} tasks={tasks} />}
            {(role === 'owner' || role === 'manager') && <BusinessView k={k} outletId={outletId} isOwner={role === 'owner'} tasks={tasks} />}
            {/* Newer roles (co-owner, accountant, branch manager …) get the business view; numbers still follow view_cost. */}
            {!['owner', 'manager', 'cashier', 'pharmacist', 'store'].includes(role) && <BusinessView k={k} outletId={outletId} isOwner={false} tasks={tasks} />}
        </div>
    );
}

/* ---------- আজকের কাজ: one simple daily checklist for non-technical staff ---------- */

// each "আজকের কাজ" line → its permission key (lib/permissions.js); shown only if can(key) — never by role name
const TASK_KEY = {
    open: 'pharmacy-register-open', orders: 'pharmacy-orders', rx: 'pharmacy-prescriptions', expiry: 'pharmacy-stock-view',
    dues: 'pharmacy-dues-collect', requests: 'pharmacy-requests', low: 'pharmacy-buy-list', receive: 'pharmacy-purchase-receive',
    supplier: 'pharmacy-supplier-payments', deals: 'pharmacy-buy-list', msgs: 'pharmacy-messages', cheque: 'pharmacy-supplier-payments',
    packets: 'pharmacy-packets', handover: 'pharmacy-cash-handover', close: 'pharmacy-register-close',
};
const todayKey = () => `care-ui-tasks-${localDay()}`;
const readTicks = () => {
    try { return JSON.parse(localStorage.getItem(todayKey()) || '{}'); } catch { return {}; }
};

/** full: the "আজ" page — every task, no "আরও", no link back to itself. */
export function TodayTasks({ k, role, full = false }) {
    const can = useCan();
    const st = useStore();
    const { L, register = {}, orders = [], prescriptions = [], requests = [], customers = [], purchaseOrders = [], suppliers = [], sup_collections = [] } = st;
    const [ticks, setTicks] = useState(readTicks);
    const [showAll, setShowAll] = useState(full);
    const phone = !useMedia('(min-width: 768px)');
    const toggle = (id) => {
        const next = { ...ticks, [id]: !ticks[id] };
        setTicks(next);
        try { localStorage.setItem(todayKey(), JSON.stringify(next)); } catch { /* private mode */ }
    };

    // A register without status is open (seed rows only carry openedAt) — same rule as POS and Day close.
    const isOpen = register.status !== 'closed' && !!register.openedAt;
    const openedToday = isOpen && inShopDay(st, register.openedAt); // shop day (closing after midnight)
    const closedToday = register.status === 'closed' && inShopDay(st, register.closedAt);
    const staleOpen = isOpen && !inShopDay(st, register.openedAt);
    const newOrders = orders.filter((o) => o.pharmacyId === 'shifa' && o.status === 'new').length;
    const rxNew = prescriptions.filter((p) => p.pharmacyId === 'shifa' && ['sent', 'new', 'pending'].includes(p.status)).length;
    const openReq = requests.filter((r) => !['fulfilled', 'closed', 'cancelled'].includes(r.status)).length;
    const dueCount = customers.filter((c) => c.due > 0).length;
    // Supplier side of the day: goods on the way to receive, collections the supplier wrote that wait for us.
    const coming = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && p.status === 'dispatched').length;
    // orders past their day / refused by the supplier (orderRows.orderWatch) — same card, so nothing new to look for
    const watch = orderWatch(st);
    const stuck = watch.late.length + watch.refused.length;
    const mrOrders = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && p.status === 'proposed').length;
    const fieldCash = (useStore().field_collections || []).filter((c) => c.status === 'pending').length; // MR of a supplier not on the app
    const toConfirm = sup_collections.filter((c) => c.outletId === OUR_OUTLET && c.status === 'pending').length + mrOrders + fieldCash;
    const supplierDue = suppliers.reduce((a, s) => a + Math.max(0, s.due || 0), 0);
    // "what to buy" — the ONE calculation (auto/reorder.js buyNeed): medicines and suppliers from the same list the buy list shows
    const orderGroups = useMemo(() => todayOrder(st), [st.medicines, st.batches, st.requests, st.purchaseOrders, st.sales, st.bl_items, st.dl_deals]); // eslint-disable-line react-hooks/exhaustive-deps
    const orderSups = orderGroups.length;
    const lowCount = orderGroups.reduce((a, g) => a + g.lines.length, 0);
    const supMsgs = suppliers.reduce((a, s) => a + unreadOf(st, pairKey(s.id), 'pharmacy'), 0);
    // order cards the supplier answered — the shop must agree or bargain (docs/cross/order-deal.md)
    const dealsMine = (st.dl_deals || []).filter((d) => d.status === 'answered').length;
    const cheques = chequesToWatch(st);
    const packetsDue = (st.pk_packets || []).filter((p) => p.status === 'active' && (() => { const c = cycleOf(p); return c.left <= 0 && !c.rec.status; })()).length;
    const handoverWaiting = waitingHandover(st);
    const bankShort = cheques.reduce((a, c) => a + c.amount, 0) - ((st.stk_accounts || []).find((a) => a.id === 'bank')?.balance || 0);

    // auto: true → done comes from data; otherwise the user ticks it.
    const all = [
        staleOpen
            ? { id: 'open', icon: Wallet, to: '/pharmacy/day-close', auto: true, done: false, t: L(`${fmtDate(register.openedAt)}-এর দিনশেষ করুন`, 'Close the earlier day'), sub: L('ড্রয়ার আগের দিন থেকে খোলা — গুনে বন্ধ করুন, তারপর আজকের ড্রয়ার খুলুন', 'Drawer still open from an earlier day — count and close it, then open today') }
            : { id: 'open', icon: Wallet, to: '/pharmacy/day-close', auto: true, done: openedToday || closedToday, t: L('ক্যাশ ড্রয়ার খুলুন', 'Open the cash drawer'), sub: L('সকালে ড্রয়ারে কত টাকা আছে লিখুন', 'Enter the opening cash') },
        { id: 'orders', icon: Globe, to: '/pharmacy/online-orders', auto: true, done: newOrders === 0, t: L('অনলাইন অর্ডার নিন', 'Accept online orders'), sub: newOrders ? L(`${newOrders}টা নতুন অর্ডার অপেক্ষায়`, `${newOrders} new orders waiting`) : L('নতুন অর্ডার নেই', 'No new orders') },
        { id: 'rx', icon: FileText, to: '/pharmacy/prescriptions', auto: true, done: rxNew === 0, t: L('প্রেসক্রিপশন দেখুন', 'Check prescriptions'), sub: rxNew ? L(`${rxNew}টা নতুন`, `${rxNew} new`) : L('সব দেখা হয়েছে', 'All seen') },
        { id: 'expiry', icon: CalendarClock, to: '/pharmacy/stock', done: !!ticks.expiry || k.main.expiring === 0, t: L('মেয়াদ শেষ হওয়া ওষুধ দেখুন', 'Check near-expiry medicines'), sub: L(`${k.main.expiring}টা ব্যাচ ৯০ দিনের মধ্যে`, `${k.main.expiring} batches within 90 days`) },
        { id: 'dues', icon: HandCoins, to: '/pharmacy/customers', done: !!ticks.dues || dueCount === 0, t: L('বাকি টাকা আদায় করুন', 'Collect dues'), sub: L(`${dueCount} জনের কাছে মোট ${taka(k.totalDue)}`, `${dueCount} customers owe ${taka(k.totalDue)}`) },
        { id: 'requests', icon: ClipboardList, to: '/pharmacy/requests', done: !!ticks.requests || openReq === 0, t: L('কাস্টমারের চাওয়া ওষুধ আনান', 'Source requested medicines'), sub: L(`${openReq}টা রিকোয়েস্ট খোলা`, `${openReq} open requests`) },
        { id: 'low', icon: PackagePlus, to: '/pharmacy/buy-list/new', done: !!ticks.low || lowCount === 0, t: L('কম স্টকের ওষুধ অর্ডার দিন', 'Order low-stock medicines'), sub: orderSups ? L(`${digits(lowCount)}টা ওষুধ · ${digits(orderSups)} জন সাপ্লায়ারকে — অর্ডার দিন`, `${lowCount} medicines · ${orderSups} suppliers`) : L(`${lowCount}টা ওষুধ কম বা শেষ`, `${lowCount} low or out`) },
        { id: 'receive', icon: Truck, to: stuck && !coming ? '/pharmacy/buy-list' : '/pharmacy/buy-list?tab=receive', auto: true, done: coming === 0 && stuck === 0, t: L('আসা মাল বুঝে নিন', 'Receive incoming goods'), sub: [coming && L(`${coming}টা অর্ডার রাস্তায় — গুনে বুঝে নিলে স্টক বাড়বে`, `${coming} orders on the way`), watch.late.length && L(`${watch.late.length}টা অর্ডার দেরি — কল দিন বা অন্য সাপ্লায়ার`, `${watch.late.length} orders late`), watch.refused.length && L(`${watch.refused.length}টা সাপ্লায়ার দিতে পারবেন না — অন্য সাপ্লায়ার`, `${watch.refused.length} refused by supplier`)].filter(Boolean).join(' · ') || L('রাস্তায় কোনো মাল নেই', 'Nothing on the way') },
        { id: 'supplier', icon: Wallet, to: mrOrders ? '/pharmacy/buy-list?tab=po' : '/pharmacy/suppliers', auto: toConfirm > 0, done: toConfirm === 0 && (!!ticks.supplier || supplierDue === 0), t: toConfirm ? L('সাপ্লায়ারের অর্ডার / আদায় নিশ্চিত করুন', 'Confirm supplier orders / collections') : L('সাপ্লায়ারের বাকি দেখুন', 'Check supplier dues'), sub: toConfirm ? L(`${toConfirm}টা আপনার "ঠিক আছে"-র অপেক্ষায়${mrOrders ? ` (MR-এর অর্ডার ${mrOrders})` : ''}`, `${toConfirm} waiting for you`) : L(`মোট দেনা ${taka(supplierDue)}`, `Total payable ${taka(supplierDue)}`) },
        { id: 'deals', icon: ClipboardList, to: '/pharmacy/buy-list?tab=deals', auto: true, done: dealsMine === 0, t: L('সাপ্লায়ার উত্তর দিয়েছে — রাজি হন বা দর দিন', 'Supplier answered — agree or bargain'), sub: dealsMine ? L(`${digits(dealsMine)}টা অর্ডার কার্ড আপনার অপেক্ষায়`, `${dealsMine} order cards wait for you`) : L('কোনো অর্ডার কার্ড অপেক্ষায় নেই', 'Nothing waiting') },
        { id: 'msgs', icon: MessageSquare, to: '/pharmacy/messages', auto: true, done: supMsgs === 0, t: L('সাপ্লায়ারের মেসেজ — উত্তর দিন', 'Supplier messages'), sub: supMsgs ? L(`${supMsgs}টা নতুন মেসেজ (সাপ্লায়ার → "কথা")`, `${supMsgs} new`) : L('নতুন মেসেজ নেই', 'No new messages') },
        { id: 'cheque', icon: Receipt, to: '/pharmacy/suppliers', auto: true, done: cheques.length === 0, t: L('চেক — ব্যাংকে টাকা রাখুন / ফলাফল দিন', 'Cheques due'), sub: cheques.length ? L(`${cheques.length}টা চেক · ${taka(cheques.reduce((a, c) => a + c.amount, 0))}${bankShort > 0 ? ` — ব্যাংকে ${taka(bankShort)} কম` : ''}`, `${cheques.length} cheques due`) : L('২ দিনে কোনো চেক নেই', 'No cheques in the next 2 days') },
        // মাসিক প্যাকেট due today (or late) and not handed over yet — ticks itself when billed / skipped.
        { id: 'packets', icon: Package, to: '/pharmacy/packets', auto: true, done: packetsDue === 0, t: L('আজকের মাসিক প্যাকেট দিন', "Today's monthly packets"), sub: packetsDue ? L(`${packetsDue}টা প্যাকেট আজ বা দেরিতে — রেডি করে বিল করুন`, `${packetsDue} due`) : L('আজ কোনো প্যাকেট বাকি নেই', 'None due today') },
        // শিফট বদল waiting for the next person's count.
        { id: 'handover', icon: ArrowRightLeft, to: '/pharmacy/handover', auto: true, done: !handoverWaiting, t: L('শিফট বুঝে নিন', 'Accept the shift handover'), sub: handoverWaiting ? L(`${handoverWaiting.from} বুঝিয়ে দিয়েছেন — গুনে "বুঝে নিলাম"`, `${handoverWaiting.from} handed over`) : L('বুঝে নেওয়ার কিছু নেই', 'Nothing waiting') },
        { id: 'close', icon: ClipboardCheck, to: '/pharmacy/day-close', auto: true, done: closedToday, t: L('দিনশেষ করুন', 'Close the day'), sub: L('দোকান বন্ধের আগে টাকা গুনে মেলান', 'Count cash before closing') },
    ];
    // owner alone → no "শিফট বুঝে নিন" (nobody hands over)
    const team = menuFeatures(st).team;
    const tasks = all.filter((x) => can(TASK_KEY[x.id]) && (menuFeatures(st).shifts || x.id !== 'handover'));
    // home = count cards (owner 2026-11-17): how many wait in each place, one tap to that page; the ✓ checklist stays on "আজ"
    const N = { orders: newOrders, rx: rxNew, expiry: k.main.expiring, dues: dueCount, requests: openReq, low: lowCount, receive: coming + stuck, supplier: toConfirm, deals: dealsMine, msgs: supMsgs, cheque: cheques.length, packets: packetsDue };
    const VALUE = { open: L('বাকি', 'To do'), close: L('বাকি', 'To do'), handover: L('বাকি', 'Waiting'), supplier: !toConfirm && supplierDue ? taka(supplierDue) : undefined };
    const TONE = { open: 'amber', orders: 'red', rx: 'violet', expiry: 'amber', dues: 'green', requests: 'sky', low: 'amber', receive: 'brand', supplier: 'green', deals: 'amber', msgs: 'sky', cheque: 'red', packets: 'brand', handover: 'amber', close: 'brand' };
    const card = (x) => ({ key: x.id, to: x.to, icon: x.icon, label: x.t, sub: digits(x.sub), n: N[x.id], value: VALUE[x.id], tone: TONE[x.id], urgent: ['orders', 'rx'].includes(x.id) });
    const doneN = tasks.filter((x) => x.done).length;
    const pct = Math.round((doneN / tasks.length) * 100);
    // Undone tasks first; show the top 3, the rest behind "আরও".
    const ordered = [...tasks.filter((x) => !x.done), ...tasks.filter((x) => x.done)];
    // full ("আজ" page): every open task; the finished ones behind one tap
    const [doneOpen, setDoneOpen] = useState(false);
    const doneTasks = tasks.filter((x) => x.done);
    const shown = full ? [...tasks.filter((x) => !x.done), ...(doneOpen ? doneTasks : [])] : showAll ? ordered : ordered.slice(0, 3);
    const hidden = ordered.length - shown.length;

    return (
        <Card data-tour="today-tasks" className="p-4">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h2 className="font-semibold">{full ? L('করতে হবে', 'To do') : L('আজকের কাজ', "Today's tasks")}</h2>
                    <p className="text-xs text-muted">{doneN === tasks.length ? L('সব কাজ শেষ — দারুণ!', 'All done — great!') : digits(L(`${tasks.length}টার মধ্যে ${doneN}টা শেষ`, `${doneN} of ${tasks.length} done`))}</p>
                    {/* home → the day page: what happened today, what comes tomorrow / this week */}
                    {!full && (
                        <Link to="/pharmacy/today" className="inline-flex min-h-9 items-center text-xs font-medium text-brand-700">
                            {L('আজ কী হলো · কাল কী আছে →', 'Today & tomorrow →')}
                        </Link>
                    )}
                </div>
                <div className="text-lg font-semibold tabular-nums text-brand-700">{digits(pct)}%</div>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
            </div>
            {!full && phone && (
                <ul className="mt-2 divide-y divide-line">
                    {tasks.filter((x) => !x.done).slice(0, 4).map((x) => (
                        <li key={x.id}>
                            <Link to={x.to} className="flex min-h-12 items-center gap-3 py-1.5">
                                <x.icon className="h-5 w-5 shrink-0 text-brand-700" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium">{x.t}</span>
                                    <span className="block truncate text-xs text-muted">{digits(x.sub)}</span>
                                </span>
                                {N[x.id] > 0 && <span className={cx('grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1.5 text-xs font-semibold', ['orders', 'rx', 'cheque'].includes(x.id) ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700')}>{digits(N[x.id])}</span>}
                                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                            </Link>
                        </li>
                    ))}
                    {tasks.filter((x) => !x.done).length > 4 && (
                        <li>
                            <Link to="/pharmacy/today" className="flex min-h-11 items-center gap-1 text-sm font-medium text-brand-700">
                                {L(`আরও ${digits(tasks.filter((x) => !x.done).length - 4)}টা কাজ`, `${tasks.filter((x) => !x.done).length - 4} more`)} <ChevronRight className="h-4 w-4" />
                            </Link>
                        </li>
                    )}
                </ul>
            )}
            {!full && !phone && (
                <CoachMark id="pharmacy-home-tasks" block above className="mt-3" text={L('আজ যা বাকি, তা এখানে কার্ডে। যেকোনো কার্ডে চাপলে সেই কাজের পাতা খুলবে।', 'What is left today shows here. Tap a card to open that job.')}>
                    <GlanceCards cols="grid-cols-2 md:grid-cols-3" items={tasks.filter((x) => !x.done).map(card)} max={6} done={tasks.filter((x) => x.done).map(card)} />
                </CoachMark>
            )}
            {full && <ul className="mt-3 divide-y divide-line">
                {shown.map((x) => (
                    <li key={x.id} className="flex min-h-14 items-center gap-2 py-1">
                        <button
                            type="button"
                            disabled={x.auto}
                            onClick={() => toggle(x.id)}
                            aria-pressed={!!x.done}
                            aria-label={x.done ? L('শেষ', 'Done') : L('শেষ হিসেবে চিহ্ন দিন', 'Mark done')}
                            className={cx('-ml-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full', x.auto && 'cursor-default')}
                        >
                            <span className={cx('grid h-8 w-8 place-items-center rounded-full border-2', x.done ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 text-transparent')}>
                                <ClipboardCheck className="h-4 w-4" />
                            </span>
                        </button>
                        <Link to={x.to} className="flex min-w-0 flex-1 items-center gap-3">
                            <x.icon className={cx('h-5 w-5 shrink-0', x.done ? 'text-slate-300' : 'text-brand-700')} />
                            <div className="min-w-0 flex-1">
                                <div className={cx('text-sm font-medium', x.done && 'text-muted line-through')}>{x.t}</div>
                                <div className="truncate text-xs text-muted">{digits(x.sub)}</div>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </Link>
                    </li>
                ))}
            </ul>}
            {full && doneTasks.length > 0 && (
                <LinkButton className="mt-1" onClick={() => setDoneOpen(!doneOpen)}>
                    {doneOpen ? L('শেষগুলো লুকান', 'Hide finished') : digits(L(`শেষ হয়েছে ${doneTasks.length}টা`, `${doneTasks.length} finished`))}
                </LinkButton>
            )}
        </Card>
    );
}

/** true while the screen matches the media query (phone vs tablet/desktop layouts). */
function useMedia(query) {
    const get = () => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches;
    const [m, setM] = useState(get);
    useEffect(() => {
        const mq = window.matchMedia(query);
        const on = () => setM(mq.matches);
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, [query]);
    return m;
}

/**
 * আজকের বিক্রি — the headline number, big, with sales per hour (8 AM–11 PM) as small bars so the owner sees the
 * rush hours at a glance (staffing, when to restock the counter). Current hour is highlighted.
 */
function SalesHero({ st, L, outletId, total, invoices }) {
    const today = new Date().toDateString();
    const hours = Array.from({ length: 16 }, (_, i) => i + 8);
    const byHour = Object.fromEntries(hours.map((h) => [h, 0]));
    for (const s of st.sales || []) {
        if (s.voided || new Date(s.at).toDateString() !== today) continue;
        if (outletId && outletId !== 'all' && (s.outletId || 'main') !== outletId) continue;
        const h = new Date(s.at).getHours();
        if (h in byHour) byHour[h] += pharmacyTotalOf(s); // same rule as the headline (doctor fees are not our sale)
    }
    const max = Math.max(...Object.values(byHour), 1);
    const nowH = new Date().getHours();
    const peak = hours.reduce((a, h) => (byHour[h] > byHour[a] ? h : a), hours[0]);
    // first show counts up (CountUp); a later change ticks in place — restarted without re-mounting the counter
    const tickRef = useRef(null);
    const firstTotal = useRef(true);
    useEffect(() => {
        const el = tickRef.current;
        if (firstTotal.current || !el) return void (firstTotal.current = false);
        el.classList.remove('anim-tick');
        void el.offsetWidth;
        el.classList.add('anim-tick');
    }, [total]);
    return (
        <section className="col-span-2 overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-card">
            <div className="rx-paper flex items-end justify-between gap-3 px-4 pb-3 pt-3.5">
                <div className="min-w-0">
                    <div className="text-[13px] font-medium text-brand-800">{L('আজকের বিক্রি', "Today's sales")}</div>
                    <div className="font-display text-[2rem] leading-tight text-ink">
                        <span ref={tickRef} className="inline-block">
                            <CountUp value={total} format={taka} />
                        </span>
                    </div>
                    <div className="text-xs text-slate-600">{L(`${fmtNum(invoices)}টি বিল`, `${invoices} invoices`)}{byHour[peak] > 0 && ` · ${L('বেশি ভিড়', 'Busiest')} ${fmtTime(`${String(peak).padStart(2, '0')}:00`)}`}</div>
                </div>
                <TrendingUp className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
            </div>
            <div className="hidden h-14 items-end gap-[3px] px-4 pb-2 pt-2 md:flex" role="img" aria-label={L('ঘণ্টা অনুযায়ী আজকের বিক্রি', 'Sales by hour today')}>
                {hours.map((h) => (
                    <div key={h} className="flex h-full flex-1 flex-col justify-end" title={`${fmtTime(`${String(h).padStart(2, '0')}:00`)} · ${taka(byHour[h])}`}>
                        <div
                            className={cx('w-full rounded-t-[3px] transition-all duration-700', h === nowH ? 'bg-brand-600' : h > nowH ? 'bg-slate-100' : 'bg-brand-200')}
                            style={{ height: `${Math.max(byHour[h] ? 10 : 4, (byHour[h] / max) * 100)}%` }}
                        />
                    </div>
                ))}
            </div>
            <div className="hidden justify-between px-4 pb-2 text-[11px] text-muted md:flex">
                <span>{fmtTime('08:00')}</span>
                <span>{fmtTime('16:00')}</span>
                <span>{fmtTime('23:00')}</span>
            </div>
        </section>
    );
}

/* ---------- owner / manager ---------- */

function BusinessView({ k, outletId, isOwner, tasks }) {
    const st = useStore();
    const { L, sales, requests, customers, register, orders = [], prescriptions = [], purchaseOrders = [], stk_outlets = [] } = st;
    const acc = accessOf(st);
    const seeCost = acc.can('view_cost');
    const cur = k.byId(isOwner ? outletId : outletId === 'all' ? 'main' : outletId);
    const newOrders = orders.filter((o) => o.pharmacyId === 'shifa' && o.status === 'new').length;
    const rxReady = prescriptions.filter((r) => r.status === 'issued' && (r.access || []).some((a) => a.grantee === 'shifa')).length;
    const inTransit = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && p.status === 'dispatched').length;
    const customerName = (id) => (id ? customers.find((c) => c.id === id)?.name : null) ?? L('সাধারণ কাস্টমার', 'Walk-in'); // id 0 = walk-in (stored as "Walk-in Customer")
    // Owner 2026-11-23: আজ রোগী সেবা, ব্যবসার পরামর্শ and অপেক্ষায় থাকা চাওয়া ওষুধ left the home — each has its own page
    // (Care Desk, AI সহকারী, রিকোয়েস্ট) and the counts already show in আজকের কাজ / the bell.
    // Phone: first screen = today's money, today's tasks, what needs attention. Everything else waits behind one tap.
    // Desktop shows everything — owner 2026-11-23 tried a desktop fold and preferred the full home ("ager info gula valo chilo").
    const phone = !useMedia('(min-width: 768px)');
    const [more, setMore] = useState(false);
    const fold = phone && !more;


    // the demo shop's past 7 days are fixed sample numbers; a real (new) shop counts its own bills
    const ownDay = (off) => {
        const d = new Date();
        d.setDate(d.getDate() + off);
        const key = d.toISOString().slice(0, 10);
        return (st.sales || []).filter((x) => !x.voided && String(x.at).slice(0, 10) === key).reduce((a, x) => a + (x.total || 0), 0);
    };
    const trend = st.ses_emptyShop ? [-7, -6, -5, -4, -3, -2, -1].map((d) => ({ day: d, total: ownDay(d) })).concat({ day: 0, total: cur.sales }) : [...salesTrend, { day: 0, total: cur.sales }];
    const noTrend = trend.every((t) => !t.total);
    const max = Math.max(...trend.map((t) => t.total), 1);
    const dayName = (offset) => {
        const d = new Date();
        d.setDate(d.getDate() + offset);
        return offset === 0 ? L('আজ', 'Today') : d.toLocaleDateString(st.lang === 'en' ? 'en-US' : 'bn-BD', { weekday: 'short' });
    };

    return (
        <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                <SalesHero st={st} L={L} outletId={isOwner ? outletId : outletId === 'all' ? 'main' : outletId} total={cur.sales} invoices={cur.invoices} />
                {/* money tiles open the day book (every row of the day, আয় / খরচ লিখুন) */}
                <Link to="/pharmacy/finance?tab=ledger" className="rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                    <Stat className="lift h-full" label={L('টাকা পেয়েছি', 'Collected')} value={taka(cur.collected)} hint={L('দিনের হিসাব →', 'Day book →')} tone="green" icon={Wallet} />
                </Link>
                <Stat label={L('আজকের বাকি', 'Due today')} value={taka(cur.due)} tone={cur.due ? 'amber' : 'default'} hint={L(`মোট বাকি ${taka(k.totalDue)}`, `Total due ${taka(k.totalDue)}`)} icon={HandCoins} />
                {/* what the owner keeps today: sale profit (cost price off) minus today's expenses — the gross stays in the hint */}
                {seeCost ? (
                    <Stat
                        className="max-md:col-span-2"
                        label={L('আজ হাতে লাভ', 'Profit in hand today')}
                        value={<CountUp value={Math.round(cur.profit - cur.expense)} format={taka} />}
                        tone={cur.profit - cur.expense < 0 ? 'red' : 'brand'}
                        hint={L(`বিক্রির লাভ ${taka(Math.round(cur.profit))} − খরচ ${taka(cur.expense)}`, `Gross ${taka(Math.round(cur.profit))} − expense ${taka(cur.expense)}`)}
                        icon={TrendingUp}
                    />
                ) : (
                    <div className="max-md:col-span-2"><LockedStat label={L('আজ হাতে লাভ', 'Profit in hand today')} L={L} /></div>
                )}
                <Stat label={L('আজকের খরচ', "Today's expense")} value={taka(cur.expense)} icon={Receipt} className="max-md:hidden" />
            </div>

            {/* no second button row: কেনার লিস্ট / মাল কেনা / ওষুধ খোঁজা / চাওয়া ওষুধ already have a door each
                (sidebar, top bar, the ⚡ row, and "আজকের কাজ" when something is due) */}
            {tasks}

            {isOwner && <LeakCard max={phone ? 1 : 2} />}
            {!phone && <SeasonHint />}

            {/* the old count row (online orders, prescriptions, goods on the way, low stock, expiry) repeated the
                "আজকের কাজ" cards above, whose full list has its own page (/pharmacy/today) — removed (owner walk-through) */}

            {fold ? (
                <button type="button" onClick={() => setMore(true)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-dashed border-line bg-white px-4 text-left">
                    <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold">{L('আরও দেখুন', 'Show more')}</div>
                        <div className="truncate text-xs text-muted">{L('খরচ, মালিকের সারাংশ, মৌসুমের চাহিদা, বিক্রির ধারা, স্টক', 'Expense, owner summary, season, trend, stock')}</div>
                    </div>
                    <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
                </button>
            ) : (
            <>
            {phone && <Stat label={L('আজকের খরচ', "Today's expense")} value={taka(cur.expense)} icon={Receipt} />}
            {phone && <SeasonHint />}

            {isOwner && outletId === 'all' && <OutletCompare k={k} outlets={stk_outlets} seeCost={seeCost} />}

            {isOwner && <OwnerSummary k={k} />}

            <div className="grid gap-4 lg:grid-cols-3">
                <Card className="p-4 lg:col-span-2">
                    <SectionTitle action={<span className="text-xs text-muted">{L('শেষ ৮ দিন', 'Last 8 days')}</span>}>{L('বিক্রির ধারা', 'Sales trend')}</SectionTitle>
                    {noTrend ? (
                        <p className="grid h-44 place-items-center rounded-xl bg-slate-50 px-4 text-center text-sm text-muted">{L('প্রথম বিক্রির পর থেকে এখানে দিনে দিনে বিক্রি দেখাবে।', 'Daily sales show here after your first sale.')}</p>
                    ) : (
                    <div className="flex h-44 items-end gap-2 pt-4 sm:gap-3">
                        {trend.map((t) => (
                            <div key={t.day} className="flex flex-1 flex-col items-center gap-1.5">
                                <span className="text-[11px] tabular-nums text-muted">{digits((t.total / 1000).toFixed(1))}{L('হা', 'k')}</span>
                                <div className={cx('w-full rounded-t-lg', t.day === 0 ? 'bg-brand-600' : 'bg-brand-200')} style={{ height: `${Math.max(6, (t.total / max) * 130)}px` }} />
                                <span className={cx('text-[11px]', t.day === 0 ? 'font-semibold text-brand-700' : 'text-muted')}>{dayName(t.day)}</span>
                            </div>
                        ))}
                    </div>
                    )}
                </Card>
                <RegisterCard />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <SectionTitle action={<LinkButton to="/pharmacy/stock" arrow>{L('সব দেখুন', 'View all')}</LinkButton>}>{L('স্টকের অবস্থা', 'Stock health')}</SectionTitle>
                    {seeCost && (
                        <div className="mb-3 rounded-xl bg-brand-50 p-3">
                            <div className="text-xs text-brand-800">{L('মোট স্টকের দাম (গড় কেনা দামে)', 'Stock value (avg cost)')}</div>
                            <div className="text-xl font-semibold tabular-nums text-brand-900">{taka(Math.round(cur.stockValue))}</div>
                        </div>
                    )}
                    <HealthGrid k={k.main} L={L} />
                </Card>
                <Card className="p-4">
                    <SectionTitle action={<LinkButton to="/pharmacy/sales" arrow>{L('সব দেখুন', 'View all')}</LinkButton>}>{L('সাম্প্রতিক বিক্রি', 'Recent sales')}</SectionTitle>
                    <SalesList list={sales.slice(0, 5)} customerName={customerName} L={L} />
                </Card>
            </div>

            <AddonCard />
            {phone && (
                <LinkButton className="w-full justify-center" onClick={() => (setMore(false), window.scrollTo({ top: 0, behavior: 'smooth' }))}>
                    {L('কম দেখান', 'Show less')}
                </LinkButton>
            )}
            </>
            )}
        </>
    );
}

function OutletCompare({ k, outlets, seeCost }) {
    const { L, sessionSetOutlet } = useStore();
    const name = (id) => outlets.find((o) => o.id === id)?.name || id;
    const best = Math.max(...k.all.map((x) => x.sales), 1);
    return (
        <Card className="p-4">
            <SectionTitle action={<Badge tone="violet">{L('এন্টারপ্রাইজ', 'Enterprise')}</Badge>}>{L('সব আউটলেট — আজকের তুলনা', 'All outlets — today compared')}</SectionTitle>
            <div className="space-y-2 md:hidden">
                {k.all.map((x) => (
                    <button key={x.id} onClick={() => sessionSetOutlet(x.id)} className="w-full rounded-2xl border border-line p-3 text-left hover:bg-slate-50">
                        <div className="flex items-center gap-2">
                            {x.id === 'warehouse' ? <Building2 className="h-4 w-4 text-slate-500" /> : <Store className="h-4 w-4 text-brand-700" />}
                            <span className="flex-1 truncate text-sm font-medium">{name(x.id)}</span>
                            <b className="tabular-nums">{taka(x.sales)}</b>
                        </div>
                        <div className="mt-2 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(x.sales / best) * 100}%` }} /></div>
                        <div className="mt-2 grid grid-cols-3 gap-1 text-[11.5px] text-muted">
                            <span>{L('জমা', 'Coll.')} {taka(x.collected)}</span>
                            <span>{L('বাকি', 'Due')} {taka(x.due)}</span>
                            <span>{seeCost ? `${L('লাভ', 'Profit')} ${taka(Math.round(x.profit))}` : `${fmtNum(x.low)} ${L('কম স্টক', 'low')}`}</span>
                        </div>
                    </button>
                ))}
            </div>
            <table className="hidden w-full text-sm md:table">
                <thead className="text-left text-xs text-muted">
                    <tr>
                        <th className="py-2">{L('আউটলেট', 'Outlet')}</th>
                        <th className="text-right">{L('বিক্রি', 'Sales')}</th>
                        <th className="text-right">{L('ইনভয়েস', 'Invoices')}</th>
                        <th className="text-right">{L('জমা', 'Collected')}</th>
                        <th className="text-right">{L('বাকি', 'Due')}</th>
                        {seeCost && <th className="text-right">{L('লাভ', 'Profit')}</th>}
                        {seeCost && <th className="text-right">{L('স্টকের দাম', 'Stock value')}</th>}
                        <th className="text-right">{L('কম স্টক', 'Low')}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-line">
                    {k.all.map((x) => (
                        <tr key={x.id} className="cursor-pointer hover:bg-slate-50" onClick={() => sessionSetOutlet(x.id)}>
                            <td className="py-2.5 font-medium">{name(x.id)}</td>
                            <td className="text-right tabular-nums">{taka(x.sales)}</td>
                            <td className="text-right tabular-nums">{fmtNum(x.invoices)}</td>
                            <td className="text-right tabular-nums">{taka(x.collected)}</td>
                            <td className="text-right tabular-nums">{taka(x.due)}</td>
                            {seeCost && <td className="text-right tabular-nums">{taka(Math.round(x.profit))}</td>}
                            {seeCost && <td className="text-right tabular-nums">{taka(Math.round(x.stockValue))}</td>}
                            <td className="text-right tabular-nums">{fmtNum(x.low)}</td>
                        </tr>
                    ))}
                    <tr className="font-semibold">
                        <td className="py-2.5">{L('মোট', 'Total')}</td>
                        <td className="text-right tabular-nums">{taka(k.total.sales)}</td>
                        <td className="text-right tabular-nums">{fmtNum(k.total.invoices)}</td>
                        <td className="text-right tabular-nums">{taka(k.total.collected)}</td>
                        <td className="text-right tabular-nums">{taka(k.total.due)}</td>
                        {seeCost && <td className="text-right tabular-nums">{taka(Math.round(k.total.profit))}</td>}
                        {seeCost && <td className="text-right tabular-nums">{taka(Math.round(k.total.stockValue))}</td>}
                        <td />
                    </tr>
                </tbody>
            </table>
            <p className="mt-2 text-xs text-muted">{L('আউটলেটে ট্যাপ করলে সেই আউটলেটে চলে যাবেন।', 'Tap an outlet to switch to it.')}</p>
        </Card>
    );
}

function OwnerSummary({ k }) {
    const st = useStore();
    const { L, session, stk_settings, stk_setSetting, ses_summaryLog = [], sessionSendSummary, notify } = st;
    const [open, setOpen] = useState(false);
    const [channel, setChannel] = useState('sms');
    const [to, setTo] = useState(session.phone);
    const [edited, setEdited] = useState(null);
    const n = stk_settings?.notify || {};
    const t = k.total;
    const methods = Object.entries(t.byMethod).map(([m, v]) => `${mName(m, L)} ${taka(v)}`).join(', ') || '—';
    const brand = stk_settings?.profile?.name || pharmacy.name;
    const date = fmtDate(new Date());
    const text = edited ?? [
        `${brand} — ${date}`,
        `${L('বিক্রি', 'Sales')} ${taka(t.sales)} (${fmtNum(t.invoices)} ${L('বিল', 'inv')})`,
        `${L('জমা', 'Collected')}: ${methods}`,
        `${L('বাকি', 'Due')} ${taka(t.due)} · ${L('লাভ', 'Profit')} ${taka(Math.round(t.profit))} · ${L('খরচ', 'Exp')} ${taka(t.expense)}`,
        `${k.all.length > 1 ? L('সব শাখায় কম স্টক', 'Low stock (all branches)') : L('কম স্টক', 'Low stock')} ${fmtNum(t.low)}, ${L('শেষ', 'Out')} ${fmtNum(t.out)}, ${L('মেয়াদ ≤৯০দিন', 'Expiry ≤90d')} ${fmtNum(t.expiring)}`,
    ].join('\n');
    const unicode = /[^\u0000-\u007f]/.test(text);
    const parts = Math.max(1, Math.ceil(text.length / (unicode ? 67 : 153)));
    const last = ses_summaryLog[0];

    const rows = [
        [L('বিক্রি', 'Sales'), taka(t.sales)],
        [L('বাকি', 'Due'), taka(t.due)],
        [L('লাভ', 'Profit'), taka(Math.round(t.profit))],
        [L('খরচ', 'Expense'), taka(t.expense)],
    ];

    return (
        <Card className="p-4">
            <SectionTitle action={<Badge tone={n.ownerDaily ? 'green' : 'slate'}>{n.ownerDaily ? L(`প্রতিদিন ${fmtTime(n.ownerTime || '22:00')}`, `Daily ${fmtTime(n.ownerTime || '22:00')}`) : L('বন্ধ', 'Off')}</Badge>}>
                {L('মালিকের দৈনিক সারাংশ', "Owner's daily summary")}
            </SectionTitle>
            {(k.all?.length || 0) > 1 && <p className="-mt-1 mb-2 text-xs text-muted">{L(`আজ — সব আউটলেট মিলিয়ে (${fmtNum(k.all.length)}টি)। উপরের কার্ডগুলো শুধু এই আউটলেটের।`, `Today — all ${k.all.length} outlets. Cards above are this outlet only.`)}</p>}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {rows.map(([a, b]) => (
                    <div key={a} className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-xs text-muted">{a}</div>
                        <div className="font-semibold tabular-nums">{b}</div>
                    </div>
                ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                {Object.entries(t.byMethod).map(([m, v]) => (
                    <span key={m} className="inline-flex min-h-8 items-center rounded-full bg-emerald-50 px-2.5 text-emerald-800">{mName(m, L)} {taka(v)}</span>
                ))}
                <Link to="/pharmacy/stock?tab=low" className="inline-flex min-h-11 items-center rounded-full bg-amber-50 px-3 text-amber-800">{k.all.length > 1 ? L('সব শাখায় কম স্টক', 'Low, all branches') : L('কম স্টক', 'Low')} {fmtNum(t.low)}</Link>
                <Link to="/pharmacy/stock?tab=expiring" className="inline-flex min-h-11 items-center rounded-full bg-amber-50 px-3 text-amber-800">{L('মেয়াদ শেষের পথে', 'Expiring')} {fmtNum(t.expiring)}</Link>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={() => setOpen(true)}>
                    <Send className="h-4 w-4" /> {L('SMS / WhatsApp-এ পাঠান', 'Send via SMS/WhatsApp')}
                </Button>
                {last && <span className="text-xs text-muted">{L('শেষ পাঠানো', 'Last sent')}: {fmtDate(last.at)} {fmtTime(last.at)} · {last.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}</span>}
            </div>

            {/* FormDrawer: channel + number + editable preview, the dashboard stays visible. */}
            <FormDrawer
                open={open}
                onClose={() => {
                    setOpen(false);
                    setEdited(null);
                }}
                title={L('সারাংশ পাঠান', 'Send summary')}
                dirty={edited != null}
                saveDisabled={!/^01\d{9}$/.test(String(to).replace(/\D/g, ''))}
                saveText={L('এখন পাঠান', 'Send now')}
                cancelText={L('বাতিল', 'Cancel')}
                onSave={() => sessionSendSummary({ channel, to, text })}
            >
                <div className="space-y-3">
                    <Segmented className="[&>button]:h-11" value={channel} onChange={setChannel} options={[{ value: 'sms', label: 'SMS' }, { value: 'whatsapp', label: 'WhatsApp' }]} />
                    <Field label={L('কাকে', 'To')}>
                        <Input inputMode="tel" value={to} onChange={(e) => setTo(e.target.value)} />
                    </Field>
                    <Field label={L('কী যাবে (বদলানো যাবে)', 'Preview (editable)')} hint={channel === 'sms' ? L(`${fmtNum(text.length)} অক্ষর · ${fmtNum(parts)}টি SMS (${unicode ? 'বাংলা' : 'ইংরেজি'})`, `${text.length} chars · ${parts} SMS (${unicode ? 'Unicode' : 'GSM'})`) : L('WhatsApp বিজনেস টেমপ্লেট', 'WhatsApp Business template')}>
                        <textarea value={text} onChange={(e) => setEdited(e.target.value)} rows={6} className="w-full rounded-xl border border-line p-3 font-mono text-[13px] outline-none focus:border-brand-500" />
                    </Field>
                    <div className={cx('rounded-2xl p-3 text-[13px] whitespace-pre-line', channel === 'whatsapp' ? 'bg-green-50' : 'bg-slate-100')}>{text}</div>
                    <div className="rounded-2xl border border-line p-3">
                        <div className="text-sm font-medium">{L('নির্ধারিত সময়ে নিজে থেকে পাঠান', 'Auto-send at a set time')}</div>
                        <div className="mt-2 flex items-center gap-3">
                            <CheckRow className="flex-1" checked={!!n.ownerDaily} onChange={(on) => (stk_setSetting ? stk_setSetting('notify', 'ownerDaily', on) : notify(L('সেটিং খোলা যায়নি — পেজটা আবার খুলুন', 'Settings not available — reload the page'), 'error'))} label={L('প্রতিদিন', 'Daily')} />
                            <Input type="time" className="w-36" aria-label={L('পাঠানোর সময়', 'Send time')} value={n.ownerTime || '22:00'} onChange={(e) => stk_setSetting?.('notify', 'ownerTime', e.target.value)} />
                        </div>
                        <p className="mt-1 text-xs text-muted">{L('দিনশেষে রেজিস্টার বন্ধ করলেও সারাংশ যায়।', 'A summary also goes out when the register is closed.')}</p>
                    </div>
                </div>
            </FormDrawer>
        </Card>
    );
}

/* ---------- cashier ---------- */

function CashierView({ k, tasks }) {
    const canKey = useCan();
    const st = useStore();
    const { L, sales, customers, register, session, sales_held = [] } = st;
    const acc = accessOf(st);
    const mine = sales.filter((s) => isToday(s.at) && s.cashier === session.userName && !s.voided);
    const total = mine.reduce((a, s) => a + s.total, 0);
    // the cash I really took today: the cash part of every bill (split bills too — same paidBy as day close), + due money
    // collected in cash, − cash handed back on returns. Before: only all-cash bills (Rahim saw ৳৮০, real ~৳৭৮০ — 2026-11-27)
    const me = session.userName;
    const cash =
        mine.reduce((a, s) => a + paidBy(s, 'Cash'), 0) +
        (st.dueCollections || []).filter((d) => isToday(d.at) && d.by === me && d.method === 'Cash' && !d.voided && !d.reverses).reduce((a, d) => a + (d.amount || 0), 0) -
        (st.sales_returns || []).filter((r) => isToday(r.at) && r.by === me && r.refund === 'cash').reduce((a, r) => a + (r.back || 0), 0);
    const customerName = (id) => (id ? customers.find((c) => c.id === id)?.name : null) ?? L('সাধারণ কাস্টমার', 'Walk-in'); // id 0 = walk-in (stored as "Walk-in Customer")
    const held = Array.isArray(sales_held) ? sales_held.length : 0;

    // one row under the big sale button: the counter's other jobs (⚡ sheet) + return; held bills only when there are any
    const row = [
        { icon: QHand, label: L('বাকি আদায়', 'Collect due'), mode: 'collect', permission: 'pharmacy-dues-collect' },
        { icon: QReceipt, label: L('খরচ', 'Expense'), mode: 'expense', permission: 'pharmacy-expenses-create' },
        { icon: QMiss, label: L('শর্ট লিস্ট', 'Short list'), mode: 'missing', permission: 'pharmacy-requests-create' },
        canKey('pharmacy-returns') ? { icon: Undo2, label: L('ফেরত', 'Return'), to: '/pharmacy/returns', plain: true, permission: 'pharmacy-returns' } : { icon: Receipt, label: L('বিল', 'Invoices'), to: '/pharmacy/sales', plain: true, permission: 'pharmacy-invoices' },
    ];
    return (
        <>
            <Link to="/pharmacy/pos" className={cx('flex h-16 items-center justify-center gap-2 rounded-2xl bg-brand-700 text-lg font-semibold text-white shadow-lg shadow-brand-700/20', attnClass())}>
                <ShoppingCart className="h-6 w-6" /> {L('নতুন বিক্রি শুরু করুন', 'Start a new sale')}
            </Link>
            {held > 0 && (
                <Link to="/pharmacy/held" className="-mt-2 flex min-h-11 items-center gap-2 rounded-xl bg-amber-50 px-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
                    <PauseCircle className="h-4 w-4" /> {L(`হোল্ডে ${fmtNum(held)}টা বিল — খুলুন`, `${held} held bills — open`)}
                </Link>
            )}
            <QuickRow L={L} items={row} />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Stat label={L('আমার আজকের বিক্রি', 'My sales today')} value={<CountUp value={total} format={taka} />} hint={L(`${fmtNum(mine.length)}টি বিল`, `${mine.length} invoices`)} icon={TrendingUp} />
                <Stat label={L('আমার ক্যাশ জমা', 'My cash')} value={taka(cash)} tone="green" icon={Wallet} />
                <Stat label={L('কাস্টমারের মোট বাকি', 'Customer due')} value={taka(k.totalDue)} tone="amber" icon={HandCoins} className="col-span-2 md:col-span-1" />
            </div>
            {tasks}
            <div className="grid gap-4 lg:grid-cols-2">
                <RegisterCard />
                <Card className="p-4">
                    <SectionTitle>{L('আমার শেষ বিক্রি', 'My recent sales')}</SectionTitle>
                    {mine.length ? <SalesList list={mine.slice(0, 5)} customerName={customerName} L={L} /> : <EmptyState compact icon={ShoppingCart} title={L('আজ এখনো বিক্রি নেই', 'No sales yet today')} text={L('প্রথম বিল করলে এখানে দেখাবে।', 'Your first bill will show here.')} />}
                </Card>
            </div>
        </>
    );
}

/* ---------- pharmacist ---------- */

function PharmacistView({ k, tasks }) {
    const st = useStore();
    const { L, medicines, batches, stockOf, prescriptions = [], orders = [], requests, careCases = [], medicineById } = st;
    const acc = accessOf(st);
    const rxReady = prescriptions.filter((r) => r.status === 'issued' && (r.access || []).some((a) => a.grantee === 'shifa')).length;
    const newOrders = orders.filter((o) => o.pharmacyId === 'shifa' && o.status === 'new').length;
    // Only this pharmacy's own / shared cases (Care Desk privacy rule).
    const openCases = careCases.filter((c) => caseVisibleTo(c) && !['closed', 'resolved', 'referred'].includes(c.status)).length;
    const sellFirst = batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) >= 0 && daysUntil(b.expiry) <= 60).sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 5);
    const controlled = medicines.filter((m) => m.controlled);
    const proOk = acc.plan !== 'starter';

    return (
        <>
            {/* one row: the pharmacist's own jobs. Prescriptions / online orders waiting are in "আজকের কাজ",
                today's patients in "আজ রোগী সেবা" — no separate count boxes, no second row. */}
            <QuickRow
                L={L}
                items={[
                    { icon: QCart, label: L('বিক্রি', 'Sell'), to: '/pharmacy/pos', permission: 'pharmacy-sales-create' },
                    proOk
                        ? { icon: FileText, label: L('প্রেসক্রিপশন', 'Prescriptions'), to: '/pharmacy/prescriptions', plain: true, permission: 'pharmacy-prescriptions' }
                        : acc.addons.includes('ai_scan')
                          ? { icon: ScanLine, label: L('প্রেসক্রিপশন স্ক্যান', 'Scan Rx'), to: '/pharmacy/rx-scan', plain: true, permission: 'pharmacy-prescriptions' }
                          : { icon: Users, label: L('কাস্টমার', 'Customers'), to: '/pharmacy/customers', plain: true },
                    acc.addons.includes('ai_care')
                        ? { icon: Stethoscope, label: L('কেয়ার ডেস্ক', 'Care Desk'), to: '/pharmacy/care-desk', plain: true, permission: 'pharmacy-care-desk' }
                        : { icon: ShieldAlert, label: L('রেজিস্টার', 'Registers'), to: '/pharmacy/registers', plain: true, permission: 'pharmacy-registers' },
                    { icon: QMiss, label: L('শর্ট লিস্ট', 'Short list'), mode: 'missing', permission: 'pharmacy-requests-create' },
                ]}
            />
            {tasks}
            <CareToday />
            <div className={cx('grid gap-4', controlled.length ? 'lg:grid-cols-2' : '')}>
                <Card className="p-4">
                    <SectionTitle action={<LinkButton to="/pharmacy/stock?tab=expiring" arrow>{L('সব দেখুন', 'View all')}</LinkButton>}>{L('আগে বিক্রি করুন (মেয়াদ ≤৬০ দিন)', 'Sell first (expiry ≤60 days)')}</SectionTitle>
                    <ul className="divide-y divide-line">
                        {sellFirst.map((b) => {
                            const m = medicineById(b.medicineId);
                            return (
                                <li key={b.id} className="flex items-center gap-3 py-2.5">
                                    <CalendarClock className="h-4 w-4 shrink-0 text-amber-600" />
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate text-sm font-medium">{m?.brand}</div>
                                        <div className="text-xs text-muted">{L('ব্যাচ', 'Batch')} {b.batch} · {L('তাক', 'Rack')} {m?.rack}</div>
                                    </div>
                                    <Badge tone={daysUntil(b.expiry) <= 30 ? 'red' : 'amber'}>{L(`${fmtNum(daysUntil(b.expiry))} দিন`, `${daysUntil(b.expiry)}d`)}</Badge>
                                </li>
                            );
                        })}
                    </ul>
                    {!sellFirst.length && <EmptyState compact icon={CalendarClock} title={L('তাড়া নেই', 'Nothing urgent')} text={L('৬০ দিনের মধ্যে মেয়াদ শেষ হবে এমন ওষুধ নেই।', 'No batch expires within 60 days.')} />}
                </Card>
                {controlled.length > 0 && (
                <Card className="p-4">
                    <SectionTitle action={<LinkButton to="/pharmacy/registers" arrow>{L('রেজিস্টার', 'Register')}</LinkButton>}>{L('নিয়ন্ত্রিত ওষুধ', 'Controlled drugs')}</SectionTitle>
                    <ul className="divide-y divide-line">
                        {controlled.map((m) => (
                            <li key={m.id} className="flex items-center gap-3 py-2.5">
                                <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium">{m.brand}</div>
                                    <div className="text-xs text-muted">{L('তাক', 'Rack')} {m.rack}</div>
                                </div>
                                <b className="tabular-nums">{fmtQty(stockOf(m.id), m.pack)}</b>
                            </li>
                        ))}
                        {!controlled.length && <li className="py-6 text-center text-sm text-muted">—</li>}
                    </ul>
                    <p className="mt-2 text-xs text-muted">{L('বিক্রিতে প্রেসক্রিপশন রেফারেন্স ও ফার্মাসিস্ট কনফার্ম লাগবে।', 'Sales need a prescription reference and pharmacist confirmation.')}</p>
                </Card>
                )}
            </div>
        </>
    );
}

/* ---------- store / purchase ---------- */

function StoreView({ k, tasks }) {
    const st = useStore();
    const { L, medicines, stockOf, purchaseOrders = [], suppliers = [], requests } = st;
    const acc = accessOf(st);
    const inTransit = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && p.status === 'dispatched');
    const openReq = requests.filter((r) => ['requested', 'planned'].includes(r.status)).length;
    const supplierDue = suppliers.reduce((a, s) => a + Math.max(0, s.due || 0), 0);
    return (
        <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('কম স্টক', 'Low stock')} value={fmtNum(k.main.low)} tone="amber" icon={Boxes} />
                <Stat label={L('শেষ', 'Out of stock')} value={fmtNum(k.main.out)} tone="red" icon={AlertTriangle} />
                <Stat label={L('মাল রাস্তায়', 'In transit')} value={fmtNum(inTransit.length)} icon={Truck} />
                {acc.can('view_cost') ? <Stat label={L('সাপ্লায়ারকে দিতে হবে', 'Supplier payable')} value={taka(supplierDue)} icon={Wallet} /> : <Stat label={L('চাওয়া ওষুধ', 'Requests')} value={fmtNum(openReq)} icon={ClipboardList} />}
            </div>
            {/* one row: the store's own daily jobs (no sale / due / expense — not this role's work) */}
            <QuickRow
                L={L}
                items={[
                    { icon: Truck, label: L('মাল বুঝে নিন', 'Receive goods'), to: '/pharmacy/buy-list?tab=receive', permission: 'pharmacy-purchase-receive' },
                    { icon: PackagePlus, label: L('মাল কেনা', 'Purchase'), to: '/pharmacy/purchase', plain: true, permission: 'pharmacy-purchase-create' },
                    { icon: ClipboardList, label: L('নতুন অর্ডার', 'New order'), to: '/pharmacy/buy-list/new', plain: true, permission: 'pharmacy-buy-list' },
                    { icon: ClipboardCheck, label: L('স্টক গণনা', 'Stock count'), to: '/pharmacy/stock-count', plain: true, permission: 'pharmacy-stock-count' },
                ]}
            />
            {tasks}
            <SeasonHint />
            <Card className="p-4">
                <SectionTitle>{L('স্টকের অবস্থা', 'Stock health')}</SectionTitle>
                <HealthGrid k={k.main} L={L} />
            </Card>
        </>
    );
}

/* ---------- shared bits ---------- */

function QuickActions({ items }) {
    return (
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {items.map((q) => (
                <Link
                    key={q.to}
                    to={q.to}
                    className={cx(
                        'flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl p-2 text-center text-[12.5px] font-medium sm:flex-row sm:gap-2 sm:text-sm',
                        q.strong ? 'bg-brand-700 text-white' : 'border border-line bg-white',
                    )}
                >
                    <q.icon className="h-5 w-5 shrink-0" />
                    {q.label}
                </Link>
            ))}
        </div>
    );
}

/** Same maths as দিনশেষের হিসাব (money.js drawerExpected) — the two screens always agree. */
function RegisterCard() {
    const st = useStore();
    const { L, register } = st;
    const regOpen = register.status !== 'closed';
    const { cashSales, dueIn, spent, expected: expectedCash } = drawerExpected(st, shiftRange(register));
    // blind count: whoever counts the drawer must not see what "should" be there (same key as POS / day close)
    const seeExpected = useCan()('pharmacy-register-expected');
    return (
        <Card className="p-4">
            <SectionTitle action={regOpen ? <StatusBadge status="open" label={`${L('খোলা', 'Open')} ${register.openedAt ? fmtTime(register.openedAt) : ''}`} /> : <StatusBadge status="closed" />}>{L('ক্যাশ ড্রয়ার', 'Cash register')}</SectionTitle>
            {!seeExpected ? (
                <p className="text-sm text-muted">{L('দিনশেষে ড্রয়ারের টাকা গুনে লিখবেন — কত থাকার কথা, মালিক দেখবেন।', 'At day close you count the drawer — the owner sees what it should be.')}</p>
            ) : (
            <dl className="space-y-2 text-sm">
                <Row k={L('শুরুর ক্যাশ', 'Opening cash')} v={taka(register.openingCash || 0)} />
                <Row k={L('ক্যাশে বিক্রি', 'Cash sales')} v={`+ ${taka(cashSales)}`} />
                {dueIn > 0 && <Row k={L('বাকি আদায় (ক্যাশে)', 'Due collected (cash)')} v={`+ ${taka(dueIn)}`} />}
                {(register.cashIn || register.cashOut) ? <Row k={L('ক্যাশ ঢুকেছে / বের', 'Cash in / out')} v={`+${taka(register.cashIn || 0)} / −${taka(register.cashOut || 0)}`} /> : null}
                <Row k={L('ক্যাশ থেকে খরচ', 'Cash expenses')} v={`− ${taka(spent)}`} />
                <div className="border-t border-dashed border-line pt-2">
                    <Row k={<b>{L('ড্রয়ারে থাকার কথা', 'Expected in drawer')}</b>} v={<b className="text-base">{taka(expectedCash)}</b>} />
                </div>
            </dl>
            )}
            <Link to="/pharmacy/day-close" className="mt-3 flex h-11 items-center justify-center rounded-xl border border-line bg-white text-sm font-medium hover:bg-slate-50">
                {regOpen ? L('দিনশেষের হিসাব', 'Day close') : L('ক্যাশ ড্রয়ার খুলুন', 'Open register')}
            </Link>
        </Card>
    );
}

function HealthGrid({ k, L }) {
    const { batches } = useStore();
    const expired = batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) < 0).length;
    return (
        <div className="grid grid-cols-2 gap-2 text-sm">
            <Health to="/pharmacy/stock?tab=low" icon={Boxes} label={L('কম স্টক', 'Low')} n={k.low} tone="amber" />
            <Health to="/pharmacy/stock?tab=out" icon={AlertTriangle} label={L('শেষ', 'Out')} n={k.out} tone="red" />
            <Health to="/pharmacy/stock?tab=expiring" icon={CalendarClock} label={L('মেয়াদ ≤৯০ দিন', 'Expiry ≤90d')} n={k.expiring} tone="amber" />
            <Health to="/pharmacy/stock?tab=expired" icon={AlertTriangle} label={L('মেয়াদ শেষ', 'Expired')} n={expired} tone="red" />
        </div>
    );
}

function SalesList({ list, customerName, L }) {
    return (
        <ul className="divide-y divide-line">
            {list.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-2.5">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100">
                        <Clock className="h-4 w-4 text-slate-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{customerName(s.customerId)}</div>
                        <div className="text-xs text-muted">
                            {s.id} · {fmtTime(s.at)} · {mName(s.method, L)}
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-sm font-semibold tabular-nums">{taka(s.total)}</div>
                        {s.paid < s.total && <div className="text-[11px] text-amber-700">{L('বাকি', 'Due')} {taka(s.total - s.paid)}</div>}
                    </div>
                </li>
            ))}
        </ul>
    );
}

function AddonCard() {
    const st = useStore();
    const { L } = st;
    const on = accessOf(st).addons.includes('ai_scan');
    return (
        <Link to="/pharmacy/rx-scan" className="block">
            <Card className="flex items-center gap-3 p-4 hover:bg-slate-50">
                <ScanLine className="h-8 w-8 shrink-0 text-violet-600" />
                <div className="min-w-0 flex-1">
                    <div className="font-medium">{L('প্রেসক্রিপশন স্ক্যান (AI সুবিধা)', 'Prescription scan (AI add-on)')}</div>
                    <div className="text-sm text-muted">{L('ছবি তুললে ওষুধ চিনে নেয়, স্টক আর তাক দেখিয়ে বিক্রির কার্টে বসিয়ে দেয়।', 'Snap a photo: it matches medicines, shows stock & rack, and drafts the POS cart.')}</div>
                </div>
                {on ? <Badge tone="green">{L('চালু', 'On')}</Badge> : <Badge tone="amber"><Lock className="h-3 w-3" /> {L('আপগ্রেড', 'Upgrade')}</Badge>}
                <ChevronRight className="h-5 w-5 text-slate-400" />
            </Card>
        </Link>
    );
}

/** "আজ X আসবেন" — order · return · pay, each opening its own page narrowed to that supplier (auto/srDay.js). */
function SrTodayCard() {
    const st = useStore();
    const { L } = st;
    const rows = srToday(st);
    if (!rows.length) return null;
    return (
        <Card className="border-brand-200 p-4">
            {rows.map(({ supplier: s, mr, order, ret, due }) => (
                <div key={s.id} className="[&+&]:mt-3 [&+&]:border-t [&+&]:border-line [&+&]:pt-3">
                    <div className="flex items-center gap-2">
                        <Truck className="h-5 w-5 shrink-0 text-brand-700" />
                        <div className="min-w-0">
                            <div className="truncate font-semibold">{L(`আজ ${s.name} আসবেন`, `${s.name} comes today`)}</div>
                            <div className="text-xs text-muted">{mr ? L(`SR: ${mr} · `, `SR: ${mr} · `) : ''}{L('আসার আগে তিনটা দেখে রাখুন', 'Three things before the visit')}</div>
                        </div>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                        {[
                            { k: 'order', n: order, t: L('অর্ডার', 'Order'), v: order ? L(`${digits(order)}টা ওষুধ`, `${order} items`) : L('লাগবে না', 'Nothing'), to: `/pharmacy/buy-list/new?sup=${s.id}` },
                            { k: 'ret', n: ret, t: L('ফেরত', 'Return'), v: ret ? L(`${digits(ret)}টা মেয়াদের মাল`, `${ret} near expiry`) : L('কিছু নেই', 'Nothing'), to: `/pharmacy/expiry-claims?sup=${s.id}` },
                            { k: 'due', n: due, t: L('দেনা', 'Due'), v: due ? taka(due) : L('নেই', 'None'), to: `/pharmacy/suppliers/${s.id}` },
                        ].map((x) =>
                            x.n ? (
                                <Link key={x.k} to={x.to} className="flex min-h-16 flex-col justify-center rounded-xl bg-brand-50 px-2.5 py-2 ring-1 ring-brand-200 hover:bg-brand-100">
                                    <span className="text-[11px] text-brand-800">{x.t} →</span>
                                    <span className="text-sm font-semibold tabular-nums text-ink">{x.v}</span>
                                </Link>
                            ) : (
                                <div key={x.k} className="flex min-h-16 flex-col justify-center rounded-xl px-2.5 py-2 ring-1 ring-line">
                                    <span className="text-[11px] text-muted">{x.t}</span>
                                    <span className="text-sm text-muted">{x.v}</span>
                                </div>
                            ),
                        )}
                    </div>
                </div>
            ))}
        </Card>
    );
}

function LockedStat({ label, L }) {
    return (
        <Card className="p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 text-[13px] text-muted">
                <span className="truncate">{label}</span>
                <Lock className="h-4 w-4 text-slate-300" />
            </div>
            <div className="mt-1 text-xl font-semibold text-slate-300 sm:text-2xl">••••</div>
            <div className="mt-0.5 truncate text-xs text-muted">{L('দেখার অনুমতি নেই', 'No permission (View cost)')}</div>
        </Card>
    );
}

const Row = ({ k, v }) => (
    <div className="flex items-center justify-between gap-3">
        <dt className="text-muted">{k}</dt>
        <dd className="tabular-nums">{v}</dd>
    </div>
);

/**
 * "আজ রোগী সেবা" (GPT §6) — 4 numbers, each one tap to the list behind it. Counted live from cases + bookings.
 * Without the AI add-on the counter still books doctors, so the card then shows bookings and Rx only.
 */
function CareToday() {
    const st = useStore();
    const { L, appointments = [] } = st;
    const ai = accessOf(st).addons.includes('ai_care');
    const cases = pharmacyCases(st);
    const todayCases = cases.filter((c) => isToday(c.openedAt)).length;
    const booked = appointments.filter((a) => (a.bookedBy === OUR || a.bookerId === OUR) && isToday(a.at)).length;
    const sentOn = cases.filter((c) => isToday(c.openedAt) && (c.doctorId || c.urgency === 'red')).length;
    const fu = cases.filter(followupDue).length;
    const rx = cases.filter((c) => c.status === 'rx_ready').length;
    const pending = cases.filter((c) => ['draft', 'pharmacist', 'otc_pending', 'awaiting_doctor', 'payment_pending', 'referral'].includes(c.status)).length;
    // a small shop without patient care / bookings never sees an empty card; any shop sees it only on a day with something in it
    if (!(todayCases || booked || sentOn || fu || rx || pending)) return null;
    const tiles = ai
        ? [
              { to: '/pharmacy/care-desk', icon: Stethoscope, label: L('আজকের রোগী', "Today's patients"), n: todayCases, tone: 'brand' },
              { to: '/pharmacy/care-desk?tab=ref', icon: Send, label: L('ডাক্তার/হাসপাতালে পাঠানো', 'Sent to doctor/hospital'), n: sentOn, tone: 'violet' },
              { to: '/pharmacy/care-desk?tab=fu', icon: HeartPulse, label: L('আজ ফলো-আপ', 'Follow-ups due'), n: fu, tone: 'amber' },
              { to: rx ? '/pharmacy/care-desk?tab=rx' : '/pharmacy/care-desk', icon: ClipboardCheck, label: rx ? L(`কাজ বাকি · Rx এসেছে ${fmtNum(rx)}`, `Pending · Rx ${rx}`) : L('কাজ বাকি', 'Pending'), n: pending + rx, tone: 'amber' },
          ]
        : [
              { to: '/pharmacy/doctor-booking', icon: Stethoscope, label: L('আজ ডাক্তার বুকিং', "Today's doctor bookings"), n: booked, tone: 'brand' },
              { to: '/pharmacy/doctor-booking', icon: ClipboardCheck, label: L('Rx এসেছে — বিক্রি বাকি', 'Rx arrived'), n: rx, tone: 'violet' },
          ];
    return (
        <Card className="p-4">
            <SectionTitle action={<LinkButton to="/pharmacy/care-desk?new=1" arrow>{L('নতুন রোগী', 'New patient')}</LinkButton>}>{L('আজ রোগী সেবা', 'Patient care today')}</SectionTitle>
            <div className={cx('grid gap-2', ai ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2')}>
                {tiles.map((t) => (
                    <Link key={t.label} to={t.to} className="flex min-h-16 items-center gap-2.5 rounded-xl border border-line p-2.5 hover:bg-slate-50">
                        <t.icon className={cx('h-5 w-5 shrink-0', t.n ? 'text-brand-700' : 'text-slate-300')} />
                        <span className="min-w-0 flex-1 text-xs leading-snug">{t.label}</span>
                        <b className={cx('text-lg tabular-nums', t.n ? '' : 'text-slate-300')}>{fmtNum(t.n)}</b>
                    </Link>
                ))}
            </div>
        </Card>
    );
}

function Inbox({ to, icon: Icon, label, n, tone }) {
    const tones = { brand: 'bg-brand-50 text-brand-800', violet: 'bg-violet-50 text-violet-800', amber: 'bg-amber-50 text-amber-900' };
    return (
        <Link to={to} className="flex min-w-56 items-center gap-3 rounded-2xl border border-line bg-white p-3 sm:min-w-0">
            <div className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tones[tone])}>
                <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 text-sm">{label}</div>
            <b className={cx('text-xl tabular-nums', n ? '' : 'text-slate-300')}>{fmtNum(n)}</b>
            <ChevronRight className="h-4 w-4 text-slate-400" />
        </Link>
    );
}

function Health({ to, icon: Icon, label, n, tone }) {
    const c = n === 0 ? 'text-slate-400' : tone === 'red' ? 'text-rose-600' : 'text-amber-600';
    return (
        <Link to={to} className="flex min-h-11 items-center gap-2 rounded-xl border border-line p-2.5 hover:bg-slate-50">
            <Icon className={cx('h-4 w-4', c)} />
            <span className="flex-1 truncate">{label}</span>
            <b className={cx('tabular-nums', c)}>{fmtNum(n)}</b>
        </Link>
    );
}

/** ⚡ the counter's 4 daily jobs, one tap from home (QuickSheet.jsx) — বিক্রি · বাকি আদায় · খরচ · নেই লিখে রাখি. */
function QuickRow({ L, items: own }) {
    const can = useCan();
    const t = useTranslate(); // core's t() — words in src/lang/pharmacy/<locale>.json (shared + pharmacy group)
    // owner / manager / others: the 5 daily jobs; cashier and store pass their own (one row per home, never two)
    const items = (own ? own.filter((it) => can(it.permission)) : null) || [
        { icon: QCart, label: t('Sell'), to: '/pharmacy/pos', permission: 'pharmacy-sales-create' },
        { icon: QHand, label: t('Collect due'), mode: 'collect', permission: 'pharmacy-dues-collect' },
        { icon: QReceipt, label: t('Expense'), mode: 'expense', permission: 'pharmacy-expenses-create' },
        // income the app cannot see (ইনসেনটিভ, ভাড়া, কার্টন) — same 2 taps as খরচ
        { icon: QIncome, label: t('Income'), mode: 'income', permission: 'pharmacy-income-create' },
        { icon: QMiss, label: t('Short list'), mode: 'missing', permission: 'pharmacy-requests-create' },
    ].filter((it) => can(it.permission));
    if (!items.length) return null;
    return (
        <div className={items.length >= 5 ? 'grid grid-cols-5 gap-1.5' : items.length === 4 ? 'grid grid-cols-4 gap-2' : items.length === 3 ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-2 gap-2'}>
            {items.map((it) =>
                it.to ? (
                    <Link key={it.label} to={it.to} className={it.plain ? 'flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white px-1 text-center text-xs font-semibold ring-1 ring-line hover:bg-slate-50 [&>svg]:text-brand-700' : "flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-brand-700 px-1 text-center text-xs font-semibold text-white"}>
                        <it.icon className="h-5 w-5" /> {it.label}
                    </Link>
                ) : (
                    <button key={it.label} type="button" onClick={() => openQuick(it.mode)} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl bg-white px-1 text-center text-xs font-semibold ring-1 ring-line hover:bg-slate-50">
                        <it.icon className="h-5 w-5 text-brand-700" /> {it.label}
                    </button>
                ),
            )}
        </div>
    );
}
