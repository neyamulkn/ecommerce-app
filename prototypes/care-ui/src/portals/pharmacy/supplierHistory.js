// হিস্ট্রি — everything that happened with one supplier, newest first, one line each (the pharmacy-side twin of
// portals/supplier/pharmacyHistory.js). Read from the records that already exist, nothing is written twice:
//   order cards (dl_deals) · orders (purchaseOrders: placed / on the way / received / cancelled) · bills (purchases +
//   stk_pastPurchases) · money (stk_payments, stk_cheques) · returns (stk_purchaseReturns) · expiry claims (stk_claims,
//   stk_challans) · month statement answers (statements + stk_statementResults)
// Each line: { at, kind (filter group), icon, tone?, text, who?, amount?, tab } — tab = where a tap takes you on the page.
// Real build: GET /api/v1/pharmacy/suppliers/{id}/history?kind=&before= (one union query, paged by date).

import { fmtNum, lx } from '../../lib/format';
import { PAY_LABEL } from './Purchase';

export const SUP_HISTORY_KINDS = [
    // getters: the label follows the language switch each time it is read
    { value: 'order', get label() { return lx('অর্ডার ও কেনা', 'Orders & buying'); } },
    { value: 'money', get label() { return lx('পেমেন্ট', 'Payments'); } },
    { value: 'return', get label() { return lx('রিটার্ন ও ক্লেইম', 'Returns & claims'); } },
];

const CLAIM_BN = () => ({ submitted: lx('উত্তরের অপেক্ষায়', 'Waiting for answer'), accepted: lx('মেনে নিয়েছে', 'Accepted'), rejected: lx('মানেনি', 'Rejected') });
const CHALLAN_BN = () => ({ sent: lx('উত্তরের অপেক্ষায়', 'Waiting for answer'), credited: lx('ক্রেডিট দিয়েছে', 'Credit given'), rejected: lx('মানেনি', 'Rejected') });

export function supplierHistoryOf(st, s) {
    const med = (id) => (st.medicines || []).find((m) => m.id === id)?.brand || '';
    const n = (lines) => lx(`${fmtNum((lines || []).length)}টা ওষুধ`, `${fmtNum((lines || []).length)} medicines`);
    const ev = [];
    const add = (x) => x.at && ev.push(x);
    const total = (lines) => (lines.every((l) => l.rate != null) ? lines.reduce((a, l) => a + l.qty * l.rate, 0) : null);

    for (const d of (st.dl_deals || []).filter((d) => d.supplierId === s.id && d.status !== 'ordered'))
        add({ at: d.at, kind: 'order', icon: 'order', tone: d.status === 'cancelled' ? 'red' : undefined, text: `${lx('অর্ডারের কার্ড', 'Order card')} ${d.id} · ${n(d.lines)}${d.status === 'answered' ? lx(' · উত্তর এসেছে', ' · answered') : d.status === 'cancelled' ? lx(' · বাতিল', ' · cancelled') : ''}`, tab: 'orders' });
    for (const p of (st.purchaseOrders || []).filter((p) => p.supplierId === s.id && p.pharmacyId === 'shifa')) {
        add({ at: p.at, kind: 'order', icon: 'order', text: `${lx('অর্ডার', 'Order')} ${p.id} · ${n(p.lines)}${p.status === 'proposed' ? lx(' · MR লিখেছেন, আপনার "ঠিক আছে" বাকি', ' · written by MR, waiting for your "OK"') : p.offApp ? ` · ${p.sentVia === 'whatsapp' ? lx('WhatsApp-এ', 'on WhatsApp') : p.sentVia === 'phone' ? lx('ফোনে', 'by phone') : lx('SMS-এ', 'by SMS')}` : ''}`, who: p.takenBy || null, amount: total(p.lines), tab: 'orders' });
        if (p.dispatchedAt) add({ at: p.dispatchedAt, kind: 'order', icon: 'truck', text: lx(`মাল পাঠিয়েছে ${p.id}`, `Goods sent ${p.id}`), who: p.deliveryBy || null, tab: 'orders' });
        if (p.receivedAt) add({ at: p.receivedAt, kind: 'order', icon: 'check', tone: 'green', text: lx(`মাল বুঝে নেওয়া ${p.id}`, `Goods received ${p.id}`), tab: 'orders' });
        if (p.status === 'cancelled') add({ at: p.cancelledAt || p.at, kind: 'order', icon: 'cancel', tone: 'red', text: `${lx('বাতিল', 'Cancelled')} ${p.id}${p.cancelReason ? ` — ${p.cancelReason}` : ''}`, tab: 'orders' });
    }
    for (const b of [...(st.purchases || []), ...(st.stk_pastPurchases || [])].filter((b) => b.supplierId === s.id))
        add({ at: b.at, kind: 'order', icon: 'bill', tone: b.voided ? 'red' : undefined, text: `${lx('কেনা', 'Bought')} ${b.invoice || b.id} · ${n(b.lines)}${b.voided ? lx(' · ভুল — বাতিল', ' · mistake — cancelled') : ''}`, who: b.by || null, amount: b.total, tab: 'money' });
    for (const p of (st.stk_payments || []).filter((p) => p.partyType === 'supplier' && p.partyId === s.id)) {
        add({ at: p.at, kind: 'money', icon: 'money', tone: p.voided ? 'red' : 'green', text: `${lx('টাকা দেওয়া', 'Paid')} · ${PAY_LABEL[p.method] || p.method}${p.note ? ` — ${p.note}` : ''}${p.voided ? lx(' · ভুল — বাতিল', ' · wrong — cancelled') : ''}`, who: p.by || null, amount: p.amount, tab: 'money' });
        // a wrong amount fixed (fix_supplierPayment) — its own line at the time of the fix
        for (const f of p.fixes || [])
            add({ at: f.at, kind: 'money', icon: 'cancel', tone: 'amber', text: `${lx('ঠিক করা: টাকা দেওয়া', 'Corrected: payment')} ৳${fmtNum(f.from)} → ${f.to ? `৳${fmtNum(f.to)}` : lx('বাতিল', 'cancelled')}${f.reason ? ` — ${f.reason}` : ''}`, who: f.by || null, tab: 'money' });
    }
    for (const c of (st.stk_cheques || []).filter((c) => c.supplierId === s.id)) {
        add({ at: c.at, kind: 'money', icon: 'money', text: lx(`চেক ${c.no} দেওয়া · ব্যাংকে যাবে ${String(c.date).slice(0, 10)}`, `Cheque ${c.no} given · goes to bank ${String(c.date).slice(0, 10)}`), amount: c.amount, tab: 'money' });
        if (c.status === 'bounced') add({ at: c.doneAt || c.at, kind: 'money', icon: 'cancel', tone: 'red', text: lx(`চেক ${c.no} ফেরত এসেছে — দেনায় যোগ`, `Cheque ${c.no} bounced — added to payable`), amount: c.amount, tab: 'money' });
    }
    for (const r of (st.stk_purchaseReturns || []).filter((r) => r.supplierId === s.id))
        add({ at: r.at, kind: 'return', icon: 'return', text: `${lx('ফেরত', 'Return')}: ${med(r.medicineId)}${r.reason ? ` — ${r.reason}` : ''}`, amount: r.value, tab: 'returns' });
    for (const c of (st.stk_claims || []).filter((c) => c.supplierId === s.id))
        add({ at: c.decidedAt || c.at, kind: 'return', icon: 'return', tone: c.status === 'submitted' ? 'amber' : undefined, text: `${lx('মেয়াদের দাবি', 'Expiry claim')}: ${med(c.medicineId)} — ${CLAIM_BN()[c.status] || c.status}`, amount: c.status === 'accepted' ? c.credit : c.value, tab: 'returns' });
    for (const c of (st.stk_challans || []).filter((c) => c.supplierId === s.id))
        add({ at: c.decidedAt || c.at, kind: 'return', icon: 'return', tone: c.status === 'sent' ? 'amber' : undefined, text: `${lx('ফেরত চালান', 'Return challan')} ${c.id} · ${n(c.lines)} — ${CHALLAN_BN()[c.status] || c.status}`, amount: c.status === 'credited' ? c.credit : c.total, tab: 'returns' });
    for (const x of (st.statements || []).filter((x) => x.supplierId === s.id)) {
        const r = st.stk_statementResults?.[x.id];
        add({ at: r?.at || x.at || x.sentAt, kind: 'money', icon: 'bill', tone: (r?.status || x.pharmacyStatus) === 'disputed' ? 'red' : undefined, text: `${lx(`${x.month}-এর হিসাব`, `${x.month} statement`)} — ${(r?.status || x.pharmacyStatus) === 'confirmed' ? lx('মিলেছে', 'matched') : (r?.status || x.pharmacyStatus) === 'disputed' ? lx('আপত্তি দেওয়া', 'disputed') : lx('মেলানো বাকি', 'not checked yet')}`, amount: x.closing, tab: 'money' });
    }
    return ev.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
