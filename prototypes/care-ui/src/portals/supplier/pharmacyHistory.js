// ইতিহাস — everything that happened with one pharmacy, newest first, one line each (owner 2026-11-26: like core's
// Customer Activity, but a line per event, not a card — a shop has 50+ events a month). Read from the records that
// already exist, nothing is written twice:
//   orders (purchaseOrders: placed / sent / reached / cancelled) · bills (sup_invoices) · money (sup_collections) ·
//   returns & claims (Orders useReturns) + credit notes · MR visits (sup_visits) · short list (sup_asks) ·
//   term changes + details edits (supplierOutletBook[].termsLog) · corrections of bills / payments (fixes[], sup_fixEntry)
// A line with rec opens that record (RecordDrawer); otherwise tab opens the tab.
// Each line: { at, kind (filter group), icon, text, who, amount, tab } — tab = where a tap takes you on the page.
// Real build: GET /api/v1/supplier/pharmacies/{id}/history?kind=&before= (one union query, paged by date).

import { myPOs, poTotal } from './util';
import { outletOfPo } from './papers';
import { payHow } from './CollectForm';
import { fmtNum, lx } from '../../lib/format';

// label is a getter so it follows the language switch at render time (same shape for callers)
export const HISTORY_KINDS = [
    { value: 'all', get label() { return lx('সব', 'All'); } },
    { value: 'order', get label() { return lx('অর্ডার ও বিল', 'Orders & bills'); } },
    { value: 'money', get label() { return lx('পেমেন্ট', 'Payments'); } },
    { value: 'return', get label() { return lx('রিটার্ন', 'Returns'); } },
    { value: 'visit', get label() { return lx('ভিজিট', 'Visits'); } },
    { value: 'terms', get label() { return lx('এডিট ও বদল', 'Edits & changes'); } },
];

const KIND_RET = () => ({ return: lx('ফেরত', 'Return'), expiry: lx('মেয়াদের দাবি', 'Expiry claim'), damage: lx('ভাঙা / নষ্ট', 'Broken / damaged') });

export function historyOf(s, o, returns = []) {
    const med = (id) => s.medicineById?.(id)?.brand || '';
    const n = (lines) => lx(`${fmtNum((lines || []).length)}টা ওষুধ`, `${fmtNum((lines || []).length)} medicines`);
    const ev = [];
    const add = (x) => x.at && ev.push(x);

    for (const p of myPOs(s).filter((p) => outletOfPo(s, p)?.id === o.id)) {
        add({ at: p.at, kind: 'order', icon: 'order', text: `${lx('অর্ডার', 'Order')} ${p.id} · ${n(p.lines)}${p.waitStock ? lx(' · পরে দেব', ' · send later') : ''}`, who: p.takenBy || (p.status === 'proposed' ? null : lx('ফার্মেসি (অ্যাপে)', 'Pharmacy (app)')), amount: poTotal(p), tab: 'orders', rec: { type: 'order', id: p.id } });
        if (p.dispatchedAt) add({ at: p.dispatchedAt, kind: 'order', icon: 'truck', text: `${lx('মাল পাঠানো', 'Goods sent')} ${p.id}`, who: p.deliveryBy || null, tab: 'orders' });
        if (p.deliveredAt) add({ at: p.deliveredAt, kind: 'order', icon: 'check', text: `${lx('মাল পৌঁছেছে', 'Goods reached')} ${p.id}`, who: p.deliveryBy || null, tab: 'orders' });
        if (p.status === 'cancelled') add({ at: p.cancelledAt || p.answeredAt || p.at, kind: 'order', icon: 'cancel', tone: 'red', text: `${lx('বাতিল', 'Cancelled')} ${p.id}${p.cancelReason ? ` — ${p.cancelReason}` : ''}`, who: null, tab: 'orders' });
    }
    for (const b of (s.sup_invoices || []).filter((b) => b.outletId === o.id))
        add({ at: b.at, kind: 'order', icon: 'bill', text: `${lx('বিল', 'Bill')} ${b.id}${b.memo ? lx(' · মেমো', ' · memo') : ''}`, who: b.takenBy || null, amount: b.amount, tab: 'money', rec: { type: 'bill', id: b.id } });
    // corrections (sup_fixEntry) — each fix its own line, at the time it was made
    for (const [kind, list] of [['bill', s.sup_invoices], ['pay', s.sup_collections]])
        for (const r of (list || []).filter((r) => r.outletId === o.id))
            for (const f of r.fixes || [])
                add({ at: f.at, kind: 'terms', icon: 'terms', tone: 'amber', text: `${lx('ঠিক করা', 'Corrected')}: ${kind === 'bill' ? `${lx('বিল', 'Bill')} ${r.id}` : lx('টাকা পাওয়া', 'Money received')} ৳${fmtNum(f.from)} → ${f.to ? `৳${fmtNum(f.to)}` : lx('বাতিল', 'cancelled')}${f.reason ? ` — ${f.reason}` : ''}`, who: f.by || null, tab: 'money', rec: { type: kind, id: r.id } });
    for (const c of (s.sup_collections || []).filter((c) => c.outletId === o.id))
        add({
            at: c.at,
            kind: 'money',
            icon: 'money',
            tone: c.status === 'bounced' ? 'red' : 'green',
            text: `${lx('টাকা পাওয়া', 'Money received')} · ${payHow(c)}${c.status === 'pending' ? lx(' · ফার্মেসির "ঠিক আছে"-র অপেক্ষায়', ' · waiting for pharmacy "OK"') : c.status === 'bounced' ? lx(' · চেক ফেরত', ' · cheque bounced') : ''}`,
            who: c.by || null,
            amount: c.amount,
            tab: 'money',
            rec: { type: 'pay', id: c.id },
        });
    for (const r of returns)
        add({
            at: r.at,
            kind: 'return',
            icon: 'return',
            tone: r.decision ? undefined : 'amber',
            text: `${KIND_RET()[r.kind] || lx('ফেরত', 'Return')}: ${med(r.medicineId)} — ${r.decision ? (r.decision.status === 'accepted' ? lx('মেনে নেওয়া', 'accepted') : lx('বাতিল', 'rejected')) : lx('সিদ্ধান্ত বাকি', 'decision pending')}`,
            who: null,
            amount: r.value,
            tab: 'returns',
            rec: { type: 'return', id: r.id },
        });
    for (const c of (s.sup_creditNotes || []).filter((c) => !c.own && (c.outletId ? c.outletId === o.id : c.pharmacy === o.name)))
        add({ at: c.at, kind: 'return', icon: 'return', text: lx(`ক্রেডিট নোট ${c.id} — বাকি থেকে কমল`, `Credit note ${c.id} — taken off the due`), who: null, amount: c.amount, tab: 'returns', rec: { type: 'credit', id: c.id } });
    for (const v of (s.sup_visits || []).filter((v) => v.outlet === o.name))
        add({ at: v.at, kind: 'visit', icon: 'visit', text: `${lx('ভিজিট', 'Visit')}${v.note ? ` — ${v.note}` : ''}${v.order ? ` · ${lx('অর্ডার', 'Order')}: ${v.order}` : ''}`, who: (s.supplierTeam || []).find((m) => m.id === v.mrId)?.name || v.by || 'MR', tab: null });
    for (const a of (s.sup_asks || []).filter((a) => a.outletId === o.id))
        add({ at: a.at, kind: 'order', icon: 'ask', text: `${lx('শর্ট লিস্টে', 'Short list')}: ${a.name}${a.status === 'closed' ? lx(' · অর্ডারে গেছে', ' · ordered') : a.status === 'arrived' ? lx(' · মাল এসেছে', ' · arrived') : ''}`, who: a.by || null, tab: 'overview' });
    for (const t of o.termsLog || []) add({ at: t.at, kind: 'terms', icon: 'terms', text: t.text, who: t.by || null, tab: 'terms' });

    return ev.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
