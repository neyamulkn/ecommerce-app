// "আজ" পাতা — what happened on a day and what is coming, built only from data the app already has (nobody types it).
//   doneOn(st, key)    → rows that happened that day (past or today): sales, dues collected, goods received, supplier
//                        paid, expenses / other income, SMS sent, day close.
//   comingOn(st, key)  → rows due that day (today or later): the supplier's route visit, goods on the way, refill
//                        reminders, monthly packets, cheques, the weekly due SMS, rent / bills, batches expiring.
// Each row: { id, icon, text, sub, to, tone? }. key = 'YYYY-MM-DD' (local, like F_engine.dkey).
// Real build: GET /pharmacy/day?date= (docs/backend/changes-2026-11-16.md §17).

import { CheckCircle2, ShoppingCart, HandCoins, Truck, Wallet, Receipt, PiggyBank, MessageSquare, ClipboardCheck, MapPinned, Repeat, Package, Landmark, CalendarClock, Send } from 'lucide-react';
import { computePnl, dkey, keyOf } from './F_engine';
import { taka, digits } from '../../lib/format';
import { cycleOf } from '../../mock/slices/pharmacyPacket';
import { nextVisitToShop, visitDaysOf } from '../../mock/slices/mrRoute';
import { supplierUser } from '../../mock/trade';
import { OUR_OUTLET } from '../../mock/supplierSync';

const n = (v) => digits(v);
const on = (iso, key) => !!iso && keyOf(iso) === key;
const medName = (st, id) => (st.medicines || []).find((m) => m.id === id)?.brand || 'ওষুধ';
const supName = (st, id) => (st.suppliers || []).find((s) => s.id === id)?.name || 'সাপ্লায়ার';

export const todayKey = () => dkey(new Date());
export const keyPlus = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return dkey(d);
};

/** What happened on `key` — every row is something the app recorded by itself. */
export function doneOn(st, key) {
    const rows = [];
    const P = computePnl(st, { from: key, to: key }, { outlet: 'all' });
    // all outlets here (home shows one outlet) — the text says so, or the two numbers look wrong
    if (P.invoices > 0) rows.push({ id: 'sales', icon: ShoppingCart, text: `${n(Math.round(P.invoices))}টা বিল · বিক্রি ${taka(Math.round(P.net))}${(st.stk_outlets || []).length > 1 ? ' (সব আউটলেট মিলিয়ে)' : ''}`, sub: P.byMethod?.Due ? `এর মধ্যে বাকিতে ${taka(Math.round(P.byMethod.Due))}` : 'সব টাকা পাওয়া গেছে', to: '/pharmacy/sales' });

    const dues = (st.dueCollections || []).filter((d) => on(d.at, key));
    if (dues.length) rows.push({ id: 'dues', icon: HandCoins, text: `${n(dues.length)} জনের বাকি আদায় · ${taka(dues.reduce((a, d) => a + d.amount, 0))}`, sub: [...new Set(dues.map((d) => (st.customers || []).find((c) => c.id === d.customerId)?.name).filter(Boolean))].join(', '), to: '/pharmacy/customers' });

    const purchases = (st.purchases || []).filter((p) => on(p.at, key));
    if (purchases.length) rows.push({ id: 'recv', icon: Truck, text: `${n(purchases.length)}টা কেনা — মাল স্টকে উঠেছে · ${taka(purchases.reduce((a, p) => a + (p.total || 0), 0))}`, sub: [...new Set(purchases.map((p) => supName(st, p.supplierId)))].join(', '), to: '/pharmacy/purchase-history' });

    const supPaid = (st.stk_payments || []).filter((p) => p.partyType === 'supplier' && p.dir === 'out' && on(p.at, key));
    if (supPaid.length) rows.push({ id: 'suppay', icon: Wallet, text: `সাপ্লায়ারকে দেওয়া · ${taka(supPaid.reduce((a, p) => a + p.amount, 0))}`, sub: [...new Set(supPaid.map((p) => supName(st, p.partyId)))].join(', '), to: '/pharmacy/suppliers' });

    if (P.expenses.total > 0) rows.push({ id: 'exp', icon: Receipt, text: `খরচ · ${taka(Math.round(P.expenses.total))}`, sub: `${n(P.expenses.rows.length)}টা লেখা`, to: '/pharmacy/finance?tab=cashflow' });
    if (P.otherIncome > 0) rows.push({ id: 'inc', icon: PiggyBank, text: `অন্য আয় · ${taka(Math.round(P.otherIncome))}`, sub: 'ইনসেনটিভ, ভাড়া, কার্টন…', to: '/pharmacy/finance?tab=cashflow' });

    const appRf = (st.sales_appNotices || []).filter((m) => m.kind === 'refill' && on(m.at, key));
    if (appRf.length) rows.push({ id: 'refill-app', icon: Repeat, text: `${n(appRf.length)} জনকে রিফিলের খবর অ্যাপে গেছে (ফ্রি)`, sub: appRf.map((m) => m.to).join(', '), to: '/pharmacy/customers' });
    const sms = (st.sales_smsLog || []).filter((m) => on(m.at, key));
    if (sms.length) rows.push({ id: 'sms', icon: MessageSquare, text: `${n(sms.length)}টা SMS নিজে গেছে`, sub: [...new Set(sms.map((m) => ({ due: 'বাকি', receipt: 'রসিদ', packet: 'প্যাকেট', followup: 'ফলো-আপ', refill: 'রিফিল' })[m.kind] || 'অন্যান্য'))].join(', '), to: '/pharmacy/customers' });

    const closed = (st.sales_closings || []).find((c) => c.date === key || on(c.closedAt, key));
    if (closed) rows.push({ id: 'close', icon: ClipboardCheck, text: 'দিনশেষ হয়েছে', sub: `${closed.closedBy || ''}${closed.diff ? ` · গরমিল ${taka(closed.diff)}` : ' · ক্যাশ মিলেছে'}`, to: '/pharmacy/day-close', tone: 'green' });
    return rows;
}

/** What is due on `key` (today or later). */
export function comingOn(st, key) {
    const rows = [];
    const date = new Date(`${key}T12:00:00`);
    const wd = date.getDay();
    const isToday = key === todayKey();

    // the supplier's MR route reaches our area that day (mrRoute.js)
    const visit = nextVisitToShop(st, supplierUser);
    if (visit && visitDaysOf(st, (st.supplierOutletBook || []).find((o) => o.id === OUR_OUTLET)).days.includes(wd))
        rows.push({ id: 'visit', icon: MapPinned, text: `${supName(st, supplierUser)} আসবেন${visit.mrName ? ` (${visit.mrName})` : ''}`, sub: 'যা লাগবে অর্ডারের লিস্টে রাখুন — ওনাকে দিলেই হবে', to: `/pharmacy/buy-list/new?sup=${supplierUser}` });

    if (isToday) {
        const way = (st.purchaseOrders || []).filter((p) => p.pharmacyId === 'shifa' && p.status === 'dispatched');
        if (way.length) rows.push({ id: 'way', icon: Truck, text: `${n(way.length)}টা অর্ডারের মাল রাস্তায়`, sub: way.map((p) => `${p.id} · ${supName(st, p.supplierId)}`).join(', '), to: '/pharmacy/buy-list?tab=receive' });
    }

    const refills = (st.sales_refills || []).filter((r) => r.status === 'scheduled' && r.remindOn === key);
    if (refills.length) rows.push({ id: 'refill', icon: Repeat, text: `${n(refills.length)} জনের রিফিলের দিন`, sub: refills.map((r) => `${r.name} — ${medName(st, r.medicineId)}`).join(', '), to: '/pharmacy/customers' });

    const packets = (st.pk_packets || []).filter((p) => p.status === 'active' && dkey(cycleOf(p).due) === key && !cycleOf(p).rec.status);
    if (packets.length) rows.push({ id: 'packet', icon: Package, text: `${n(packets.length)}টা মাসিক প্যাকেট দেওয়ার দিন`, sub: packets.map((p) => p.forName || p.name || '').filter(Boolean).join(', '), to: '/pharmacy/packets' });

    const cheques = (st.stk_cheques || []).filter((c) => c.status === 'issued' && c.date === key);
    if (cheques.length) rows.push({ id: 'cheque', icon: Landmark, text: `চেক ব্যাংকে যাবে · ${taka(cheques.reduce((a, c) => a + c.amount, 0))}`, sub: cheques.map((c) => `${supName(st, c.supplierId)} (${c.no})`).join(', '), to: '/pharmacy/suppliers', tone: 'amber' });

    const a = st.aw_dueAuto || {};
    if (a.on !== false && a.rule !== 'over_limit' && Number(a.weekday ?? 6) === wd)
        rows.push({ id: 'duesms', icon: Send, text: 'বাকির SMS নিজে যাবে', sub: `${taka(a.minDue || 200)}-এর বেশি বাকি যাদের — কিছু করতে হবে না`, to: '/pharmacy/customers' });

    const ym = key.slice(0, 7);
    const bills = (st.fin_recurring || []).filter((r) => r.active && Number(r.day) === date.getDate() && r.lastPosted !== ym);
    if (bills.length) rows.push({ id: 'bills', icon: Receipt, text: `${bills.map((r) => r.head.split(' — ')[0]).join(', ')} দেওয়ার দিন`, sub: `${taka(bills.reduce((x, r) => x + r.amount, 0))}${bills.some((r) => r.mode === 'auto') ? ' · কিছু নিজে খরচে উঠবে' : ''}`, to: '/pharmacy/finance?tab=expenses' });

    const exp = (st.batches || []).filter((b) => b.qty > 0 && b.expiry === key);
    if (exp.length) rows.push({ id: 'expiry', icon: CalendarClock, text: `${n(exp.length)}টা ব্যাচের মেয়াদ শেষ`, sub: exp.map((b) => `${medName(st, b.medicineId)} ${b.batch}`).join(', '), to: '/pharmacy/stock?tab=expiring', tone: 'red' });
    return rows;
}

export const DONE_ICON = CheckCircle2;
