// "আজ SR আসবেন" (owner 2026-11-25: the SR's day is when the shop does three jobs by hand — order list, return the
// near-expiry goods, pay the old memo). Nothing new to type: the app works out WHO comes today and HOW MUCH waits for
// each of the three jobs; every job stays on its own page (owner: "similar jinish page wise seperate") — the home card
// only opens that page already narrowed to this supplier.
//
// Who comes today:
//   • a supplier on the app with an MR route to our area (mrRoute.js nextVisitToShop), or
//   • learned from our own memos: a weekday this supplier's memos fell on at least twice in the last 8 weeks and at
//     least a third of the time (the SR comes Wed + Sat → memos are dated Wed / Sat). Nobody sets visit days.
// Real build: GET /pharmacy/sr-today → [{ supplier_id, mr, order_lines, return_lines, due }].

import { nextVisitToShop } from '../../../mock/slices/mrRoute';
import { buyNeed } from './reorder';
import { expirySoonDays } from '../../../lib/expiry';
import { daysUntil } from '../../../lib/format';
import { suppliesMed } from '../../../mock/slices/orderDeal';

const WEEKS = 8;

/** Weekdays (0–6) this supplier's memos usually fall on. */
export function learnedVisitDays(st, supplierId) {
    const since = Date.now() - WEEKS * 7 * 864e5;
    const at = [...(st.purchases || []), ...(st.stk_pastPurchases || [])].filter((p) => p.supplierId === supplierId && new Date(p.at).getTime() >= since).map((p) => new Date(p.at).getDay());
    if (at.length < 2) return [];
    const n = {};
    for (const d of at) n[d] = (n[d] || 0) + 1;
    return Object.entries(n)
        .filter(([, c]) => c >= 2 && c / at.length >= 1 / 3)
        .map(([d]) => Number(d));
}

/** The same "usual supplier" rule as the expiry-return page (ExpiryClaims returnCands). */
const usualOf = (sps, m) => sps.find((x) => x.preferred && x.companies?.includes(m?.company)) || sps.find((x) => x.companies?.includes(m?.company)) || sps[0];

/** Suppliers coming today with what waits for them: [{ supplier, mr, order, ret, due }] — only when something waits. */
export function srToday(st) {
    const sps = (st.suppliers || []).filter((s) => s.kind !== 'shop' && s.status !== 'archived' && !s.archived);
    if (!sps.length) return [];
    const wd = new Date().getDay();
    const need = buyNeed(st);
    const soon = expirySoonDays(st);
    const med = (id) => (st.medicines || []).find((m) => m.id === id);
    const backBatches = (st.batches || []).filter((b) => b.qty > 0 && !b.hold && daysUntil(b.expiry) <= soon);
    const backHeld = (st.sales_quarantine || []).filter((q) => q.status === 'held');
    const out = [];
    for (const s of sps) {
        const route = nextVisitToShop(st, s.id);
        const comes = route ? route.inDays === 0 : learnedVisitDays(st, s.id).includes(wd);
        if (!comes) continue;
        // same rule as the order page opened with ?sup= (BuyList Pick) — the card and the page show one number
        const order = need.filter((x) => suppliesMed(st, s.id, med(x.medicineId))).length;
        const ret = new Set([...backBatches.map((b) => b.medicineId), ...backHeld.map((q) => q.medicineId)].filter((id) => usualOf(sps, med(id))?.id === s.id)).size;
        const due = Math.max(0, Math.round(s.due || 0));
        if (order || ret || due) out.push({ supplier: s, mr: route?.mrName || null, order, ret, due });
    }
    return out;
}
