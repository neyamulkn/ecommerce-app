// বিক্রির হিসাব — "নাপা আজ কত বিক্রি?", "Square-এর এই মাসে কত টাকার?", "রহমান ফার্মা থেকে আনা মাল কত বিক্রি হলো?"
// ONE calculation for the page, the links (medicine drawer, supplier, company) and the night summary. It reads the
// same sales records as লাভ-লোকসান (computePnl → byMed / byCashier), so the two pages never disagree.
//
// by: 'med' | 'company' | 'generic' | 'category' | 'supplier' | 'staff' | 'customer'
// pin: { type: 'med' | 'company' | 'generic' | 'supplier', id } — only that one (e.g. company Square → its medicines)
//
// Supplier rule (decided 2026-11-23): a sale belongs to the supplier the sold BATCH came from (sale → stock movement
// batch → purchase line batch → supplier). Where the batch is not known (old records, shops without batch) the
// medicine's sale is split by how much of it was bought from each supplier; failing that, by the suppliers that carry
// the company. Those parts are marked `approx` and the page says "আনুমানিক" — a guess is never shown as fact.
// Real build: sale_items.batch_id → batches.purchase_item_id → purchases.supplier_id (exact); summary table
// report_sales_daily(date, outlet_id, medicine_id, supplier_id, staff_id, qty, gross, disc, ret, net, cogs).

import { computePnl, liveSales, OTHER_ID, OTHER_BN } from './F_engine';
import { taka, fmtNum } from '../../lib/format';

export const BY = [
    { value: 'med', bn: 'ওষুধ', en: 'Medicine' },
    { value: 'company', bn: 'কোম্পানি', en: 'Company' },
    { value: 'supplier', bn: 'সাপ্লায়ার', en: 'Supplier' },
    { value: 'generic', bn: 'জেনেরিক', en: 'Generic' },
    { value: 'category', bn: 'ক্যাটাগরি', en: 'Category' },
    { value: 'staff', bn: 'কর্মী', en: 'Staff' },
    { value: 'customer', bn: 'কাস্টমার', en: 'Customer' },
];
export const PIN_BN = { med: 'ওষুধ', company: 'কোম্পানি', generic: 'জেনেরিক', category: 'ক্যাটাগরি', supplier: 'সাপ্লায়ার' };
const UNKNOWN_SUP = 'unknown';

const medOf = (st, id) => (st.medicines || []).find((m) => m.id === id);
const blank = () => ({ qty: 0, gross: 0, disc: 0, ret: 0, net: 0, cogs: 0, bills: 0, bought: 0, stockVal: 0, meds: new Set(), approx: false });
const addTo = (a, v, f = 1) => {
    a.qty += (v.qty - (v.retQty || 0)) * f;
    a.gross += v.gross * f;
    a.disc += v.disc * f;
    a.ret += (v.ret || 0) * f;
    a.net += v.net * f;
    a.cogs += v.cogs * f;
};

/** All purchase lines the shop has (this session + older), as { supplierId, medicineId, batch, qty }. */
function purchaseLines(st) {
    const out = [];
    for (const p of [...(st.purchases || []), ...(st.stk_pastPurchases || [])])
        for (const l of p.lines || []) out.push({ supplierId: p.supplierId, medicineId: l.medicineId, batch: l.batch, qty: l.baseQty || l.qty || 1 });
    return out;
}

/** medicineId → [{ supplierId, share, approx }] — who this medicine's sales are credited to when the batch is unknown. */
export function supplierShares(st) {
    const lines = purchaseLines(st);
    const sups = st.suppliers || [];
    const cache = {};
    return (medicineId) => {
        if (cache[medicineId]) return cache[medicineId];
        const bought = {};
        for (const l of lines) if (l.medicineId === medicineId) bought[l.supplierId] = (bought[l.supplierId] || 0) + l.qty;
        let rows = Object.entries(bought).map(([id, q]) => ({ supplierId: Number(id) || id, w: q }));
        if (!rows.length) {
            const co = medOf(st, medicineId)?.company;
            rows = sups.filter((s) => co && (s.companies || []).includes(co)).map((s) => ({ supplierId: s.id, w: s.preferred ? 2 : 1 }));
        }
        if (!rows.length) rows = [{ supplierId: UNKNOWN_SUP, w: 1 }];
        const sum = rows.reduce((a, r) => a + r.w, 0);
        return (cache[medicineId] = rows.map((r) => ({ supplierId: r.supplierId, share: r.w / sum })));
    };
}

/** Exact part: live sale lines whose batch is known → supplier. Returns { [medicineId]: { [supplierId]: baseQty } }. */
function exactSupplierQty(st, range) {
    const batchSup = {};
    for (const l of purchaseLines(st)) if (l.batch) batchSup[`${l.medicineId}|${l.batch}`] = l.supplierId;
    const saleIds = new Set(liveSales(st).filter((s) => s.key >= range.from && s.key <= range.to).map((s) => s.id));
    const out = {};
    for (const mv of st.movements || []) {
        if (mv.type !== 'Sale' || !saleIds.has(mv.ref)) continue;
        const sup = batchSup[`${mv.medicineId}|${mv.batch}`];
        if (!sup) continue;
        const m = (out[mv.medicineId] ||= {});
        m[sup] = (m[sup] || 0) + -mv.qty;
    }
    return out;
}

const keyFor = (st, by, medicineId) => {
    if (medicineId === OTHER_ID || medicineId == null) return by === 'med' ? String(OTHER_ID) : '__other';
    const m = medOf(st, medicineId);
    if (!m) return '__other';
    if (by === 'company') return m.company || '__other';
    if (by === 'generic') return m.generic || '__other';
    if (by === 'category') return m.category || '__other';
    return String(m.id);
};

const pinOk = (st, pin, medicineId) => {
    if (!pin) return true;
    if (pin.type === 'supplier') return true; // supplier pin is applied by share below
    const m = medOf(st, medicineId);
    if (!m) return false;
    if (pin.type === 'med') return m.id === Number(pin.id);
    if (pin.type === 'company') return m.company === pin.id;
    if (pin.type === 'generic') return m.generic === pin.id;
    if (pin.type === 'category') return m.category === pin.id;
    return true;
};

/**
 * The report for one period. Returns { total, rows, approx, pnl }.
 * rows: [{ key, label, sub?, medId?, pack?, qty, gross, disc, ret, net, cogs, bills, kinds, approx }] — biggest net first.
 * total: same fields for everything in view (after the pin).
 */
export function salesBook(st, range, { by = 'med', pin = null, outlet = 'all' } = {}) {
    const P = computePnl(st, range, { outlet });
    const total = blank();
    const groups = {};
    const g = (key) => (groups[key] ||= blank());

    if (by === 'staff' && !pin) {
        for (const [name, v] of Object.entries(P.byCashier)) {
            const a = g(name);
            a.net += v.net;
            a.gross += v.net;
            a.bills += v.invoices;
        }
        for (const v of Object.values(groups)) {
            total.net += v.net;
            total.gross += v.gross;
            total.bills += v.bills;
        }
        for (const v of Object.values(P.byMed)) {
            total.disc += v.disc;
            total.ret += v.ret;
            total.cogs += v.cogs;
        }
        const rows = Object.entries(groups).map(([key, v]) => ({ key, label: key, ...v, kinds: 0 })).sort((a, b) => b.net - a.net);
        return { total: { ...total, kinds: 0 }, rows, approx: false, pnl: P, staffOnly: true };
    }

    if (by === 'customer') {
        const custs = st.customers || [];
        for (const s of liveSales(st)) {
            if (s.key < range.from || s.key > range.to || (outlet !== 'all' && s.outletId !== outlet)) continue;
            const lines = s.lines.filter((l) => pinOk(st, pin, l.medicineId));
            if (!lines.length) continue;
            const raw = (st.sales || []).find((x) => x.id === s.id);
            const cid = raw?.customerId ?? 0;
            const a = g(String(cid));
            a.bills += 1;
            for (const l of lines) {
                const v = { qty: l.qty, gross: l.gross, disc: l.disc, net: l.net, cogs: l.cogs ?? l.qty * (medOf(st, l.medicineId)?.cost || 0) };
                addTo(a, v);
                addTo(total, v);
                if (l.medicineId != null) a.meds.add(l.medicineId);
            }
            total.bills += 1;
        }
        const rows = Object.entries(groups)
            .map(([key, v]) => {
                const c = custs.find((x) => String(x.id) === key);
                return { key, label: !c || c.id === 0 ? 'নাম ছাড়া কাস্টমার' : c.name, sub: c?.phone || '', customerId: c?.id, ...v, kinds: v.meds.size };
            })
            .sort((a, b) => b.net - a.net);
        return { total: { ...total, kinds: 0 }, rows, approx: false, pnl: P, appOnly: true };
    }

    // medicine-based views (med / company / generic / supplier)
    const shareOf = supplierShares(st);
    const exact = by === 'supplier' || pin?.type === 'supplier' ? exactSupplierQty(st, range) : {};
    let approx = false;
    for (const [idStr, v] of Object.entries(P.byMed)) {
        const id = Number(idStr);
        if (!pinOk(st, pin, id)) continue;
        if ((by === 'supplier' || pin?.type === 'supplier') && id === OTHER_ID) {
            // the rest of the catalogue (not on the demo shelf) has no supplier — its own row, never "জানা নেই"
            if (pin?.type === 'supplier') continue;
            addTo(g('__other'), v);
            addTo(total, v);
            continue;
        }
        if (by === 'supplier' || pin?.type === 'supplier') {
            // exact batches first, the rest split by purchase share
            const soldQty = Math.max(0, v.qty - (v.retQty || 0));
            const ex = exact[id] || {};
            const exQty = Math.min(soldQty, Object.values(ex).reduce((a, q) => a + q, 0));
            const parts = [];
            for (const [sup, q] of Object.entries(ex)) parts.push({ supplierId: Number(sup) || sup, f: soldQty ? (q / Math.max(soldQty, exQty)) : 0, approx: false });
            const rest = soldQty ? 1 - exQty / soldQty : 1;
            if (rest > 0.0001) for (const s of shareOf(id)) parts.push({ supplierId: s.supplierId, f: rest * s.share, approx: true });
            for (const p of parts) {
                if (pin?.type === 'supplier' && String(p.supplierId) !== String(pin.id)) continue;
                const key = by === 'supplier' ? String(p.supplierId) : keyFor(st, by, id);
                const a = g(key);
                addTo(a, v, p.f);
                addTo(total, v, p.f);
                a.meds.add(id);
                if (id !== OTHER_ID) total.meds.add(id);
                if (p.approx) {
                    a.approx = true;
                    approx = true;
                }
            }
            continue;
        }
        const a = g(keyFor(st, by, id));
        addTo(a, v);
        addTo(total, v);
        a.meds.add(id);
        if (id !== OTHER_ID) total.meds.add(id);
    }
    // কেনা-বেচা (owner 2026-11-24): what was BOUGHT in the same period, on the same rows (company / medicine / generic /
    // supplier), from the purchase bills — and what is on the shelf now (at cost), so one row reads কেনা · বিক্রি · লাভ · স্টকে.
    for (const p of [...(st.purchases || []), ...(st.stk_pastPurchases || [])]) {
        const day = String(p.invoiceDate || p.at || '').slice(0, 10);
        if (!day || day < range.from || day > range.to || p.voided) continue;
        if (outlet !== 'all' && p.outletId && p.outletId !== outlet) continue;
        if (pin?.type === 'supplier' && String(p.supplierId) !== String(pin.id)) continue;
        for (const l of p.lines || []) {
            if (!pinOk(st, pin, l.medicineId)) continue;
            const amt = l.total ?? (l.rate || 0) * (l.qty || 0);
            const a = g(by === 'supplier' ? String(p.supplierId) : keyFor(st, by, l.medicineId));
            a.bought += amt;
            total.bought += amt;
            if (l.medicineId != null) a.meds.add(l.medicineId);
        }
    }
    if (by !== 'supplier')
        for (const m of st.medicines || []) {
            if (m.archived || !pinOk(st, pin, m.id)) continue;
            const key = keyFor(st, by, m.id);
            const v = (st.stockOf ? st.stockOf(m.id) : 0) * (m.cost || 0);
            total.stockAll = (total.stockAll || 0) + v; // the "স্টকে আছে" card: the whole shelf (in the pin), not only rows that moved
            if (!groups[key]) continue; // only rows that bought or sold — the stock list is its own report
            groups[key].stockVal += v;
            total.stockVal += v;
        }
    total.bills = pin ? 0 : P.invoices;
    const sups = st.suppliers || [];
    const rows = Object.entries(groups)
        .map(([key, v]) => {
            let label = key;
            let sub = '';
            let medId;
            let pack;
            if (by === 'med') {
                const m = medOf(st, Number(key));
                medId = m?.id;
                label = m ? m.brand : OTHER_BN;
                sub = m ? [m.company, m.generic].filter(Boolean).join(' · ') : 'যেসব ওষুধ ডেমো লিস্টে নেই';
                pack = m?.pack;
            } else if (by === 'supplier') {
                const s = sups.find((x) => String(x.id) === key);
                label = s ? s.name : key === UNKNOWN_SUP ? 'সাপ্লায়ার জানা নেই' : 'বাজার / অন্য দোকান';
                sub = s ? (s.companies || []).join(', ') : '';
            }
            if (key === '__other') {
                label = by === 'company' ? 'অন্য কোম্পানি' : by === 'supplier' ? 'লিস্টের বাইরের ওষুধ' : 'অন্যান্য';
                sub = 'যেসব ওষুধ দোকানের লিস্টে আলাদা করে নেই';
            }
            return { key, label, sub, medId, pack, ...v, kinds: v.meds.size };
        })
        .filter((r) => Math.abs(r.net) > 0.5 || Math.abs(r.qty) > 0.01 || r.bought > 0.5)
        .sort((a, b) => (a.key === '__other' || a.key === String(OTHER_ID) ? 1 : 0) - (b.key === '__other' || b.key === String(OTHER_ID) ? 1 : 0) || b.net - a.net);
    return { total: { ...total, kinds: total.meds.size }, rows, approx, pnl: P };
}

/**
 * Things worth a look, found by comparing with the period before (plain Bangla, max 3). Only from computed numbers.
 * Each: { tone, text, pin? } — pin opens that one.
 */
export function salesInsights(cur, prev, { by, minTaka = 200 } = {}) {
    if (!['med', 'company', 'supplier', 'generic', 'category'].includes(by)) return [];
    const before = Object.fromEntries(prev.rows.map((r) => [r.key, r]));
    const floor = Math.max(minTaka, cur.total.net * 0.02);
    const moves = cur.rows
        .filter((r) => r.key !== '__other' && r.key !== String(OTHER_ID))
        .map((r) => {
            const p = before[r.key]?.net || 0;
            return { r, p, d: r.net - p, pct: p ? ((r.net - p) / p) * 100 : null };
        })
        .filter((x) => Math.abs(x.d) >= floor && (x.pct == null || Math.abs(x.pct) >= 25));
    const up = [...moves].filter((x) => x.d > 0).sort((a, b) => b.d - a.d)[0];
    const down = [...moves].filter((x) => x.d < 0).sort((a, b) => a.d - b.d)[0];
    // a regular seller that sold nothing this time
    const gone = prev.rows.filter((r) => r.key !== '__other' && r.key !== String(OTHER_ID) && r.net >= floor && !cur.rows.some((c) => c.key === r.key))[0];
    const out = [];
    const pinType = by === 'med' ? 'med' : by;
    if (up) out.push({ tone: 'green', text: up.pct == null ? `${up.r.label} — আগে বিক্রি ছিল না, এবার ${taka(Math.round(up.d))}` : `${up.r.label}-এর বিক্রি ${fmtNum(Math.round(up.pct))}% বেড়েছে`, pin: { type: pinType, id: up.r.medId ?? up.r.key } });
    if (down) out.push({ tone: 'red', text: `${down.r.label}-এর বিক্রি ${fmtNum(Math.round(Math.abs(down.pct ?? 100)))}% কমেছে`, pin: { type: pinType, id: down.r.medId ?? down.r.key } });
    if (gone) out.push({ tone: 'amber', text: `${gone.label} — আগের বার বিক্রি হয়েছিল, এবার একটাও না (স্টক আছে তো?)`, pin: { type: pinType, id: gone.medId ?? gone.key } });
    return out.slice(0, 3);
}

/** Money bought of one company in a date range — from the purchase memos (not voided), by memo date. */
export function companyBought(st, company, range) {
    const meds = new Map((st.medicines || []).map((m) => [m.id, m]));
    let sum = 0;
    for (const p of [...(st.purchases || []), ...(st.stk_pastPurchases || [])]) {
        const d = String(p.invoiceDate || p.at || '').slice(0, 10);
        if (p.voided || !d || d < range.from || d > range.to) continue;
        for (const l of p.lines || []) if (meds.get(l.medicineId)?.company === company) sum += l.total ?? (l.rate || 0) * (l.qty || 0);
    }
    return sum;
}

/**
 * Company slab this month (owner 2026-11-24, real life: "এই মাসে Square-এর ২৪ হাজারের মাল নিলে ২% ছাড়" — measured on
 * PURCHASES): { target, bought, sold, pct, left, daysLeft, stockVal, dailyCost, lastsDays, lastsIfFilled }.
 * lastsIfFilled = how many days the company's stock would last if the rest is bought now (sales speed of the last 30
 * days, at cost) — buying only to reach the slab often ends in expired stock.
 */
export function targetProgress(st, t, monthRange) {
    const pin = { type: 'company', id: t.company };
    const bought = companyBought(st, t.company, monthRange);
    const sold = salesBook(st, monthRange, { by: 'company', pin }).total.net;
    const now = new Date();
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = last - now.getDate();
    const left = Math.max(0, t.amount - bought);
    const to = now.toISOString().slice(0, 10);
    const from = new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
    const dailyCost = salesBook(st, { from, to }, { by: 'company', pin }).total.cogs / 30;
    const meds = new Map((st.medicines || []).filter((m) => m.company === t.company).map((m) => [m.id, m]));
    const stockVal = (st.batches || []).filter((b) => b.qty > 0 && meds.has(b.medicineId) && String(b.expiry) >= to).reduce((a, b) => a + b.qty * (meds.get(b.medicineId).cost ?? b.cost ?? 0), 0);
    const lasts = (v) => (dailyCost > 0 ? Math.round(v / dailyCost) : null);
    return { target: t.amount, bought, sold, pct: t.amount ? (bought / t.amount) * 100 : 0, left, daysLeft, stockVal, dailyCost, lastsDays: lasts(stockVal), lastsIfFilled: lasts(stockVal + left) };
}

/** Plain text for "কোম্পানিকে পাঠান" — quantities and money only, never cost or profit. */
export function shareText({ shop, title, period, rows, total, fmtQty, taka }) {
    const lines = rows.slice(0, 40).map((r, i) => `${i + 1}. ${r.label}${r.pack ? ` — ${fmtQty(r.qty, r.pack)}` : ''} — ${taka(Math.round(r.net))}`);
    return [`${shop}`, `${title} · ${period}`, '', ...lines, '', `মোট বিক্রি: ${taka(Math.round(total.net))}`, '(ফেরত বাদ দিয়ে, ছাড়ের পরে)'].join('\n');
}
