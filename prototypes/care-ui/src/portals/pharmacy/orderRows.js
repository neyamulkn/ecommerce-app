// অর্ডারের লিস্ট — ONE row per order, whatever way it went out (owner 2026-11-24: "ecommerce order list moto, status
// wise"). Built only from existing records, nothing new is stored:
//   দরদামের কার্ড   dl_deals          (sent / countered / answered → দরদাম চলছে; cancelled → বাতিল; ordered → its PO)
//   সবার কাছে দাম   supplierRequests  (open / offered → দরদাম চলছে; closed → বাতিল; ordered / completed → its PO)
//   অর্ডার          purchaseOrders    (ordered → অর্ডার দেওয়া; dispatched → মাল পথে; received → শেষ; proposed = MR's, shown apart)
//   ফোনে অর্ডার     requests ordered by phone, one row per supplier + time
// Real build: GET /pharmacy/orders?status=&supplier=&search= over the same tables (a UNION view).

import { dealTotal } from '../../mock/slices/orderDeal';
import { fmtNum, lx, localDay } from '../../lib/format';

/**
 * When an open order should be here (owner 2026-11-28, Gemini: "কখন, কবে আসবে" + "অর্ডার দিলাম, আসছে না"):
 * the day the supplier told (deliverOn, its route day) → else its usual speed (same-day supplier = that day, others the
 * next day). A "পরে দেব" rest has no day (it waits for the company). → 'YYYY-MM-DD' | null
 */
export function expectedOn(st, p) {
    if (p.status !== 'ordered' || p.waitStock || p.backorderOf) return null;
    if (p.deliverOn) return p.deliverOn;
    const sp = (st.suppliers || []).find((s) => s.id === p.supplierId);
    const d = new Date(p.at);
    if (!sp?.sameDay) d.setDate(d.getDate() + 1);
    return localDay(d);
}

/** Days an open order is past its day (0 = not late). */
export function lateDays(st, p) {
    const on = expectedOn(st, p);
    if (!on) return 0;
    const diff = Math.round((new Date(localDay()) - new Date(on)) / 864e5);
    return diff > 0 ? diff : 0;
}

/** What the home "আজকের কাজ" must say about orders: late ones + ones a supplier refused (not yet taken elsewhere). */
export function orderWatch(st) {
    const mine = (st.purchaseOrders || []).filter((p) => p.pharmacyId === 'shifa');
    return {
        late: mine.filter((p) => lateDays(st, p) > 0),
        refused: mine.filter((p) => p.status === 'cancelled' && p.cancelledBy === 'supplier' && !p.movedToList),
    };
}

export const ORDER_STATUS = {
    talk: { bn: 'দরদাম চলছে', tone: 'violet' },
    ordered: { bn: 'অর্ডার দেওয়া', tone: 'blue' },
    coming: { bn: 'মাল পথে', tone: 'amber' }, // same word as the order card (PO_STATUS.dispatched = পথে আছে)
    done: { bn: 'শেষ', tone: 'green' },
    cancelled: { bn: 'বাতিল', tone: 'slate' },
};

const CHANNEL_BN = { app: 'অ্যাপে', sms: 'SMS-এ', whatsapp: 'WhatsApp-এ', phone: 'ফোনে', market: 'সবার কাছে' };
const CHANNEL_EN = { app: 'In app', sms: 'By SMS', whatsapp: 'On WhatsApp', phone: 'By phone', market: 'To everyone' };

/**
 * Rows: { key, kind: 'deal'|'market'|'po'|'phone', ref, supplier, count, total (null = দাম মেমোতে), channel, channelBn,
 *         at, status, attn (the shop must act), next (button word), names (medicine names, for search) }
 * Newest first, the ones waiting for the shop on top.
 */
export function orderRows(st) {
    const meds = new Map((st.medicines || []).map((m) => [m.id, m]));
    const supName = (id) => (st.suppliers || []).find((s) => s.id === id)?.name || 'সাপ্লায়ার';
    const names = (lines) => lines.map((l) => meds.get(l.medicineId)?.brand || '').join(' ');
    const rows = [];

    for (const d of st.dl_deals || []) {
        if (d.status === 'ordered') continue; // became a PO → that row
        const talk = ['sent', 'countered', 'answered'].includes(d.status);
        rows.push({
            key: `deal:${d.id}`, kind: 'deal', ref: d.id, supplier: supName(d.supplierId), supplierId: d.supplierId,
            count: d.lines.length, total: dealTotal(st, d), channel: 'app', at: d.updatedAt || d.at,
            status: talk ? 'talk' : 'cancelled', attn: d.status === 'answered',
            next: d.status === 'answered' ? lx('উত্তর এসেছে — দেখুন', 'Reply in — open') : lx('দেখুন', 'Open'), names: names(d.lines),
        });
    }
    for (const r of st.supplierRequests || []) {
        if (r.pharmacyId !== 'shifa' || ['ordered', 'completed'].includes(r.status)) continue;
        const talk = ['open', 'offered'].includes(r.status);
        rows.push({
            key: `market:${r.id}`, kind: 'market', ref: r.id, supplier: lx('এলাকার সব সাপ্লায়ার', 'All suppliers nearby'), supplierId: null,
            count: r.lines.length, total: null, channel: 'market', at: r.at,
            status: talk ? 'talk' : 'cancelled', attn: r.status === 'offered',
            next: r.status === 'offered' ? lx(`${fmtNum(r.offers.filter((o) => o.status === 'open').length || 1)}টা অফার — দেখুন`, `${r.offers.filter((o) => o.status === 'open').length || 1} offer(s) — open`) : lx('দেখুন', 'Open'), names: names(r.lines),
        });
    }
    for (const p of st.purchaseOrders || []) {
        if (p.pharmacyId !== 'shifa' || p.status === 'proposed') continue;
        const status = { ordered: 'ordered', dispatched: 'coming', received: 'done', cancelled: 'cancelled' }[p.status] || 'ordered';
        const priced = p.lines.every((l) => l.rate != null);
        const late = lateDays(st, p);
        const refused = p.status === 'cancelled' && p.cancelledBy === 'supplier' && !p.movedToList;
        rows.push({
            key: `po:${p.id}`, kind: 'po', ref: p.id, supplier: supName(p.supplierId), supplierId: p.supplierId,
            count: p.lines.length, total: priced ? p.lines.reduce((a, l) => a + l.qty * l.rate, 0) : null,
            channel: p.offApp ? p.sentVia || 'sms' : 'app', at: p.dispatchedAt || p.at,
            status, attn: status === 'coming' || late > 0 || refused, expectedOn: expectedOn(st, p), late,
            next: refused
                ? lx('দিতে পারবেন না — অন্য সাপ্লায়ার', 'Refused — another supplier')
                : late
                  ? lx(`${fmtNum(late)} দিন দেরি — দেখুন`, `${late} day(s) late — open`)
                  : status === 'coming' ? lx('মাল বুঝে নিন', 'Receive goods') : status === 'ordered' && p.offApp ? lx('মাল এলে কেনা তুলুন', 'Enter purchase on arrival') : lx('দেখুন', 'Open'),
            names: names(p.lines),
        });
    }
    // phone orders on the শর্ট লিস্ট ("ফোনে অর্ডার দিয়েছি") — one row per supplier + the moment it was said
    const phone = new Map();
    for (const q of st.requests || []) {
        if (q.status !== 'ordered' || q.orderedVia !== 'phone' || !q.medicineId) continue;
        const k = `${q.supplierId ?? 'x'}|${q.orderedAt || q.at}`;
        phone.set(k, [...(phone.get(k) || []), q]);
    }
    for (const [k, qs] of phone) {
        rows.push({
            key: `phone:${k}`, kind: 'phone', ref: k, supplier: typeof qs[0].supplierId === 'number' ? supName(qs[0].supplierId) : 'সাপ্লায়ার',
            supplierId: qs[0].supplierId ?? null, count: qs.length, total: null, channel: 'phone', at: qs[0].orderedAt || qs[0].at,
            status: 'ordered', attn: false, next: lx('মাল এলে কেনা তুলুন', 'Enter purchase on arrival'), names: qs.map((q) => meds.get(q.medicineId)?.brand || q.name).join(' '),
            requests: qs,
        });
    }
    for (const r of rows) r.channelBn = lx(CHANNEL_BN[r.channel] || '', CHANNEL_EN[r.channel] || '');
    return rows.sort((a, b) => b.attn - a.attn || String(b.at).localeCompare(String(a.at)));
}
