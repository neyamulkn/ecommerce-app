// সাপ্লায়ারের "আজ" — what happened on a day and what is coming, from data the app already has (ui/DayPage.jsx).
//   done: shops visited, orders taken, goods sent, money collected / handed in, memos and SMS, expenses written.
//   coming: each MR's visit list (route plan), orders to pack, goods on the road, the 7 pm "আসছি" notice.
// MR role → only their own visits / collections. Real build: GET /supplier/day?date= (changes-2026-11-16 §17).

import { MapPinned, ClipboardList, Truck, Wallet, HandCoins, MessageSquare, Package, Send, Receipt } from 'lucide-react';
import { taka, digits, lx } from '../../lib/format';
import { keyOfAt, todayKey, keyPlus } from '../../ui/DayPage';
import { routeDay } from '../../mock/slices/mrRoute';
import { supplierUser as ME } from '../../mock/trade';
import { poTotal } from './util';
import { canFill } from '../../mock/slices/supplierTrade';

const n = (v) => digits(v);
const on = (at, key) => keyOfAt(at) === key;
const mrsOf = (st, meName) => (st.supplierTeam || []).filter((m) => /MR/.test(m.role) && (!meName || m.name === meName));

export function supplierDone(st, key, meName) {
    const rows = [];
    const mine = (by) => !meName || by === meName;
    const visits = (st.sup_visits || []).filter((v) => on(v.at, key) && (!meName || (st.supplierTeam || []).find((m) => m.id === v.mrId)?.name === meName));
    if (visits.length) rows.push({ id: 'visits', icon: MapPinned, text: lx(`${n(visits.length)}টা দোকানে ভিজিট · ${n(visits.filter((v) => v.order).length)}টায় অর্ডার`, `${n(visits.length)} shops visited · ${n(visits.filter((v) => v.order).length)} ordered`), sub: [...new Set(visits.map((v) => v.outlet))].join(', '), to: '/supplier/visits' });

    const pos = (st.purchaseOrders || []).filter((p) => p.supplierId === ME);
    const taken = pos.filter((p) => on(p.at, key) && (!meName || p.takenBy === meName));
    if (taken.length) rows.push({ id: 'orders', icon: ClipboardList, text: lx(`${n(taken.length)}টা অর্ডার এসেছে · ${taka(taken.reduce((a, p) => a + poTotal(p), 0))}`, `${n(taken.length)} orders in · ${taka(taken.reduce((a, p) => a + poTotal(p), 0))}`), sub: [...new Set(taken.map((p) => p.pharmacyName || (p.pharmacyId === 'shifa' ? 'Shifa Pharmacy' : p.pharmacyId)))].join(', '), to: '/supplier/orders' });
    const sent = pos.filter((p) => on(p.dispatchedAt, key));
    if (sent.length && !meName) rows.push({ id: 'sent', icon: Truck, text: lx(`${n(sent.length)}টা অর্ডারের মাল পাঠানো হয়েছে`, `Goods sent for ${n(sent.length)} orders`), sub: sent.map((p) => p.id).join(', '), to: '/supplier/orders?tab=dispatched' });

    const cols = (st.sup_collections || []).filter((c) => on(c.at, key) && mine(c.by) && c.status !== 'disputed');
    if (cols.length) {
        const wait = cols.filter((c) => c.status === 'pending').length;
        rows.push({ id: 'cols', icon: Wallet, text: lx(`${n(cols.length)}টা দোকান থেকে টাকা · ${taka(cols.reduce((a, c) => a + c.amount, 0))}`, `Money from ${n(cols.length)} shops · ${taka(cols.reduce((a, c) => a + c.amount, 0))}`), sub: wait ? lx(`${n(wait)}টা দোকানের "ঠিক আছে"-র অপেক্ষায়`, `Waiting for "OK" from ${n(wait)} shops`) : [...new Set(cols.map((c) => c.pharmacy))].join(', '), to: '/supplier/finance?tab=collections' });
    }
    const hand = (st.sup_handovers || []).filter((h) => on(h.at, key) && mine(h.by));
    if (hand.length) rows.push({ id: 'hand', icon: HandCoins, text: lx(`রাতের জমা · ${taka(hand.reduce((a, h) => a + h.amount, 0))}`, `Night hand-in · ${taka(hand.reduce((a, h) => a + h.amount, 0))}`), sub: hand.map((h) => `${h.by}${h.note ? ` (${h.note})` : lx(' — মিলেছে', ' — matched')}`).join(', '), to: '/supplier' });

    const memos = (st.sup_invoices || []).filter((i) => on(i.at, key) && i.memo);
    if (memos.length && !meName) rows.push({ id: 'memo', icon: Receipt, text: lx(`${n(memos.length)}টা মেমো · ${taka(memos.reduce((a, i) => a + i.amount, 0))}`, `${n(memos.length)} memos · ${taka(memos.reduce((a, i) => a + i.amount, 0))}`), sub: [...new Set(memos.map((i) => i.pharmacy))].join(', '), to: '/supplier/finance?tab=invoices' });
    const sms = (st.sup_smsOut || []).filter((m) => on(m.at, key));
    if (sms.length && !meName) rows.push({ id: 'sms', icon: MessageSquare, text: lx(`${n(sms.length)}টা SMS দোকানে গেছে`, `${n(sms.length)} SMS sent to shops`), sub: lx('মেমো, রসিদ, "আসছি"', 'Memo, receipt, "on the way"'), to: '/supplier/visits' });
    const exp = (st.sup_expenses || []).filter((e) => on(e.at, key));
    if (exp.length && !meName) rows.push({ id: 'exp', icon: Receipt, text: lx(`খরচ · ${taka(exp.reduce((a, e) => a + e.amount, 0))}`, `Expenses · ${taka(exp.reduce((a, e) => a + e.amount, 0))}`), sub: exp.map((e) => e.kind).join(', '), to: '/supplier/finance?tab=profit' });
    return rows;
}

export function supplierComing(st, key, meName) {
    const rows = [];
    const date = new Date(`${key}T12:00:00`);
    const isToday = key === todayKey();
    for (const m of mrsOf(st, meName)) {
        const shops = routeDay(st, m.id, date).filter((x) => !x.visited);
        if (!shops.length) continue;
        const lines = shops.reduce((a, x) => a + x.lines.length, 0);
        const due = shops.reduce((a, x) => a + x.due, 0);
        rows.push({ id: `route-${m.id}`, icon: MapPinned, text: lx(`${m.name}: ${n(shops.length)}টা দোকানে ভিজিট`, `${m.name}: visit ${n(shops.length)} shops`), sub: `${lines ? lx(`${n(lines)}টা ওষুধ আগে থেকে ভরা`, `${n(lines)} medicines pre-filled`) : lx('আগাম কিছু নেই', 'Nothing pre-filled')}${due ? lx(` · তুলবেন ${taka(due)}`, ` · collect ${taka(due)}`) : ''}`, to: '/supplier/visits' });
    }
    if (isToday) {
        if (st.sup_routeAuto) {
            const tm = new Date(`${keyPlus(1)}T12:00:00`);
            const tell = mrsOf(st, meName).flatMap((m) => routeDay(st, m.id, tm)).filter((x) => x.lines.length && !x.notified).length;
            if (tell) rows.push({ id: 'tell', icon: Send, text: lx(`সন্ধ্যা ৭টায় কালকের ${n(tell)}টা দোকান নিজে খবর পাবে`, `At 7 pm, ${n(tell)} of tomorrow's shops get notified automatically`), sub: lx('অ্যাপের দোকানে প্রস্তাব, বাকিদের SMS — কিছু করতে হবে না', 'App shops get a proposal, others an SMS — nothing to do'), to: '/supplier/visits' });
        }
        if (!meName) {
            const pos = (st.purchaseOrders || []).filter((p) => p.supplierId === ME);
            // only what the godown can send — "পরে দেব" orders waiting for the company are not packing work yet
            const pack = pos.filter((p) => p.status === 'ordered' && canFill(st.sup_stock || [], p));
            if (pack.length) rows.push({ id: 'pack', icon: Package, text: lx(`${n(pack.length)}টা অর্ডার প্যাক করে পাঠাতে হবে`, `${n(pack.length)} orders to pack and send`), sub: pack.map((p) => p.id).join(', '), to: '/supplier/orders?tab=new', tone: 'amber' });
            const road = pos.filter((p) => p.status === 'dispatched');
            if (road.length) rows.push({ id: 'road', icon: Truck, text: lx(`${n(road.length)}টা অর্ডার রাস্তায়`, `${n(road.length)} orders on the road`), sub: lx('দোকান বুঝে নিলেই বিল', 'Billed once the shop receives'), to: '/supplier/orders?tab=dispatched' });
        }
    }
    return rows;
}
