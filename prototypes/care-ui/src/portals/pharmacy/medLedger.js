// ওষুধের খাতা — one medicine's whole story in a period (owner 2026-11-24: "kobe kar kache koto dame kinlam, koto
// bechlam, kothay loss"). Built only from existing records, nothing new is stored:
//   কেনা   ← purchase bills (supplier, qty, rate, batch, expiry, amount)
//   বিক্রি  ← live sales (qty, amount, cost → profit) + the older daily totals (no single bills there: one line a day,
//            hist: true) — the same two sources কেনা-বেচার হিসাব / লাভ-লোকসান add up, so the numbers match
//   বাকি সব ← stock movements (ফেরত, ধার, মেয়াদ / বিক্রি বন্ধ, গণনায় ঠিক করা, ট্রান্সফার …) with the cost they carry
// Real build: one query over purchase_items + sale_items + stock_movements for (medicine_id, outlet, date range).

import { history, liveSales } from './F_engine';
import { unitBase } from '../../lib/format';

const KIND = {
    'Sales Return': { bn: 'বিক্রি ফেরত', sign: 1 },
    'Purchase Return': { bn: 'কেনা ফেরত', sign: -1 },
    'Return Challan': { bn: 'কোম্পানিকে ফেরত', sign: -1 },
    'Expiry Claim': { bn: 'মেয়াদ ক্লেইম', sign: -1, loss: true },
    Quarantine: { bn: 'বিক্রি বন্ধ (মেয়াদ / নষ্ট)', sign: -1, loss: true },
    'Quarantine Release': { bn: 'আবার বিক্রি চালু', sign: 1 },
    Adjustment: { bn: 'গণনায় ঠিক করা', sign: 0, lossIfNeg: true },
    'Transfer In': { bn: 'ট্রান্সফার এল', sign: 1 },
    'Transfer Out': { bn: 'ট্রান্সফার গেল', sign: -1 },
    'Lent (borrow)': { bn: 'পাশের দোকানকে ধার', sign: -1 },
    'Borrow returned': { bn: 'ধার ফেরত পেলাম', sign: 1 },
    'Borrowed from shop': { bn: 'পাশের দোকান থেকে ধার', sign: 1 },
    'Borrow given back': { bn: 'ধার ফেরত দিলাম', sign: -1 },
    'Bought from shop': { bn: 'পাশের দোকান থেকে কেনা', sign: 1 },
    'Given to shop': { bn: 'পাশের দোকানকে দিলাম', sign: -1 },
    Opening: { bn: 'শুরুর স্টক', sign: 1 },
    'Purchase Void': { bn: 'কেনা বাতিল', sign: -1 },
};
const SKIP = new Set(['Purchase', 'Goods Receive', 'Sale', 'Void', 'Network Sale', 'Doctor order', 'Nightly (full)']);

const dayOf = (iso) => String(iso || '').slice(0, 10);

/**
 * Rows newest first: { at, kind, bn, qty (base, + in / − out), amount, who, rate, unit, batch, expiry, profit?, loss? }
 * and totals { bought, boughtQty, sold, soldQty, profit, loss }.
 */
export function medLedger(st, medicineId, range, { outlet = 'all' } = {}) {
    const outletOk = (o) => outlet === 'all' || (!o || o === 'all' ? 'main' : o) === outlet; // same rule as the sales book
    const med = (st.medicines || []).find((m) => m.id === medicineId);
    const inRange = (iso) => {
        const d = dayOf(iso);
        return d && d >= range.from && d <= range.to;
    };
    const supName = (id) => (st.suppliers || []).find((s) => s.id === id)?.name || 'বাজার / দোকান';
    const rows = [];
    const t = { bought: 0, boughtQty: 0, sold: 0, soldQty: 0, profit: 0, loss: 0 };

    for (const p of [...(st.purchases || []), ...(st.stk_pastPurchases || [])]) {
        if (p.voided || !inRange(p.invoiceDate || p.at)) continue;
        for (const l of p.lines || []) {
            if (l.medicineId !== medicineId) continue;
            const amount = l.total ?? (l.rate || 0) * (l.qty || 0);
            const qty = l.baseQty || (l.qty || 0) * (med && l.unit ? unitBase(med, l.unit) || 1 : 1); // older bills carry only qty + unit
            rows.push({ at: p.invoiceDate || p.at, kind: 'buy', bn: 'কেনা', qty, amount, who: supName(p.supplierId), rate: l.rate, unit: l.unit, batch: l.batch, expiry: l.expiry, ref: p.invoice || p.id });
            t.bought += amount;
            t.boughtQty += qty;
        }
    }
    const histDay = {};
    for (const d of history(st).days) {
        if (!inRange(d.date) || !outletOk(d.outletId)) continue;
        for (const l of d.lines) {
            if (l.medicineId !== medicineId) continue;
            const h = (histDay[d.date] ||= { at: `${d.date}T21:00:00`, kind: 'sell', bn: 'বিক্রি', qty: 0, amount: 0, profit: 0, hist: true });
            const net = l.gross - l.disc - (l.retAmt || 0);
            const cogs = l.cogs ?? (l.qty - (l.retQty || 0)) * (med?.cost || 0);
            h.qty -= l.qty - (l.retQty || 0);
            h.amount += net;
            h.profit += net - cogs;
            t.sold += net;
            t.soldQty += l.qty - (l.retQty || 0);
            t.profit += net - cogs;
        }
    }
    for (const h of Object.values(histDay)) rows.push({ ...h, qty: Math.round(h.qty), amount: Math.round(h.amount * 100) / 100 });
    for (const s of liveSales(st)) {
        if (!inRange(s.at) || !outletOk(s.outletId)) continue;
        for (const l of s.lines) {
            if (l.medicineId !== medicineId) continue;
            const cogs = l.cogs ?? l.qty * (med?.cost || 0);
            rows.push({ at: s.at, kind: 'sell', bn: 'বিক্রি', qty: -l.qty, amount: l.net, profit: l.net - cogs, ref: s.id });
            t.sold += l.net;
            t.soldQty += l.qty;
            t.profit += l.net - cogs;
        }
    }
    for (const mv of st.movements || []) {
        if (mv.medicineId !== medicineId || SKIP.has(mv.type) || !inRange(mv.at)) continue;
        const k = KIND[mv.type] || { bn: mv.type, sign: 0 };
        const cost = Math.abs(mv.qty) * (med?.cost || 0);
        const loss = k.loss || (k.lossIfNeg && mv.qty < 0) ? cost : 0;
        rows.push({ at: mv.at, kind: 'move', bn: k.bn, qty: mv.qty, amount: cost, batch: mv.batch, loss, ref: mv.ref });
        t.loss += loss;
    }
    rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    return { rows, total: t };
}
