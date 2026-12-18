// needBoard — ONE answer to "কী কিনতে হবে, আর কোনটা আগেই চলছে?" (owner 2026-11-23). Used by কেনার লিস্ট (লাগবে /
// চলছে) and মাল কেনা ("লাগবে থেকে যোগ" drawer), so both pages always say the same thing.
//
// Built only from what already exists — no new record:
//   need  = buyNeed() (stock running out by sales speed / reorder level + customers waiting) — not asked anywhere yet
//   list  = in কেনার লিস্ট (bl_items), not sent yet
//   going = sent to a supplier: a bargaining card (on the app, or by SMS / WhatsApp for one off the app), an order
//           (app or off-app), the supplier's own restock offer, or "ফোনে অর্ডার দিয়েছি" on a customer's request
// Every row says WHY (customers who asked · stock) and, when going, WHERE (status + on the app or by phone / SMS).

import { buyNeed, askSrc, asksOf } from './reorder';
import { inProgress, progressTextShop } from '../../../mock/slices/orderDeal';

const ASKING = ['requested', 'planned', 'ordered'];


/** How much one request asks for, in `unit` (asks in another unit are left out — the shop fixes the qty on the memo). */
function askQty(r, unit) {
    return asksOf(r).reduce((a, e) => a + ((!e.unit || e.unit === unit) && e.qty ? Number(e.qty) : 0), 0);
}

/** customers waiting per medicine id → [names] (one name once), from every ask. */
function waitingNames(st) {
    const out = new Map();
    for (const r of st.requests || []) {
        if (!r.medicineId || !ASKING.includes(r.status)) continue;
        const list = out.get(r.medicineId) || [];
        for (const e of asksOf(r)) {
            // only a named person is a customer's ask; Walk-in / "—" = written for the shop (শর্ট লিস্ট)
            if (askSrc(e) === 'customer' && !list.includes(e.customer)) list.push(e.customer);
        }
        out.set(r.medicineId, list);
    }
    return out;
}

/** medicine ids a staff member wrote on the শর্ট লিস্ট (no customer named) — "শর্ট লিস্ট" badge / filter. */
function notedIds(st) {
    const out = new Set();
    for (const r of st.requests || []) {
        if (!r.medicineId || !ASKING.includes(r.status)) continue;
        if (asksOf(r).some((e) => askSrc(e) === 'shop')) out.add(r.medicineId);
    }
    return out;
}

/** The line (qty + unit) that is going: the order's / card's / list item's own line. */
function goingLine(st, mid, p) {
    if (p.stage === 'list') return (st.bl_items || []).find((i) => i.medicineId === mid);
    if (p.market) return (st.supplierRequests || []).find((r) => r.id === p.ref)?.lines.find((l) => l.medicineId === mid);
    if (p.stage === 'card') return (st.dl_deals || []).find((d) => d.id === p.ref)?.lines.find((l) => l.medicineId === mid);
    if (p.phone) {
        // every customer's ask for this medicine that was ordered by phone, added up (in the first ask's unit)
        const reqs = (st.requests || []).filter((r) => r.medicineId === mid && r.status === 'ordered' && r.orderedVia === 'phone');
        const unit = reqs[0]?.unit;
        const qty = reqs.reduce((a, r) => a + askQty(r, unit), 0);
        return reqs.length ? { qty: qty || reqs[0].qty, unit, supplierId: reqs[0].supplierId } : null;
    }
    return (st.purchaseOrders || []).find((o) => o.id === p.ref)?.lines.find((l) => l.medicineId === mid);
}

/** How it went out — so an off-app supplier reads "SMS-এ পাঠানো" / "ফোনে অর্ডার", never as if it were on the app. */
function channelOf(st, p) {
    if (p.phone) return 'phone';
    if (p.stage === 'order') {
        const po = (st.purchaseOrders || []).find((o) => o.id === p.ref);
        return po?.offApp ? po.sentVia || 'sms' : 'app';
    }
    if (p.stage === 'card') {
        const d = (st.dl_deals || []).find((x) => x.id === p.ref);
        return d?.offApp || d?.via === 'sms' ? d.via || 'sms' : 'app';
    }
    return null;
}

const CHANNEL_BN = { app: 'অ্যাপে', sms: 'SMS-এ', whatsapp: 'WhatsApp-এ', phone: 'ফোনে' };

/**
 * Rows: { medicineId, state: 'need'|'list'|'going', qty, unit, supplierId, customers: [names], stockWhy, status,
 *         channel, ref, poId, by } — need first (soonest out), then list, then going.
 */
export function needBoard(st) {
    const meds = new Map((st.medicines || []).map((m) => [m.id, m]));
    const waiting = waitingNames(st);
    const noted = notedIds(st);
    const rows = [];
    for (const n of buyNeed(st)) {
        rows.push({
            medicineId: n.medicineId,
            state: 'need',
            qty: n.qty,
            unit: n.unit,
            supplierId: n.supplierId,
            customers: waiting.get(n.medicineId) || [],
            // buyNeed's why = "<stock words> · <name> চেয়েছেন" — keep only the stock words here (names come from requests)
            stockWhy: n.stockWhy ?? '',
            noted: noted.has(n.medicineId),
            daysLeft: n.daysLeft,
        });
    }
    for (const [mid, p] of inProgress(st)) {
        const m = meds.get(mid);
        if (!m || m.archived) continue;
        const line = goingLine(st, mid, p);
        const channel = channelOf(st, p);
        const going = p.stage !== 'list';
        rows.push({
            medicineId: mid,
            state: going ? 'going' : 'list',
            qty: line?.qty || 1,
            unit: line?.unit || m.pack[0].unit,
            supplierId: p.supplierId ?? line?.supplierId ?? null,
            customers: waiting.get(mid) || [],
            stockWhy: '',
            noted: noted.has(mid),
            status: p.phone ? 'ফোনে অর্ডার দেওয়া — মাল আসার অপেক্ষা' : progressTextShop(st, p),
            channel,
            channelBn: channel ? CHANNEL_BN[channel] || channel : '',
            by: p.by, // 'supplier' = the supplier's own restock offer (they saw the stock run low)
            market: !!p.market, // asked of every supplier — answers in দরদাম
            ref: p.ref,
            poId: p.stage === 'order' && !p.phone ? p.ref : undefined,
        });
    }
    const rank = { need: 0, list: 1, going: 2 };
    return rows.sort((a, b) => rank[a.state] - rank[b.state] || (a.daysLeft ?? 99) - (b.daysLeft ?? 99));
}

/** Reason filter used by both pages: 'all' | 'customer' (someone asked) | 'stock' (only the stock says so). */
/** কেন লাগবে: customer = a customer asked · short = written on the শর্ট লিস্ট · stock = only the stock ran low. */
export const byReason = (r, why) =>
    why === 'all' || (why === 'customer' ? r.customers.length > 0 : why === 'short' ? !!r.noted : !r.customers.length && !r.noted);
