// কেনা-বেচার হিসাব (সাপ্লায়ার) — "কোন ওষুধ কত বিক্রি হলো, কার কাছে, কবে; কত কিনলাম, কত ফেরত এল, কত বাতিল / কম
// গেল, লাভ কত; কোন কোম্পানির; কোন স্টাফ কী করল" — ONE calculation over records the app already keeps:
//   বিক্রি   = bills (sup_invoices) — their lines (sample bills carry lines; new ones come from the order) · scaled so
//              the lines add up to the bill (same total as লাভ-খরচ)
//   মালের দাম = what the godown sent (dispatch moves carry cost); a bill without it uses the usual margin → "আনুমানিক"
//   ফেরত    = credit notes given to shops (returns / expiry / damage)
//   কেনা    = goods from the company depot (sup_buys) — per medicine when the challan had lines, else per company
//   বাতিল   = orders the shop said "না" to · কম গেছে = "পরে দেব" (godown did not have it) + lines sent short
//   আদায়   = money collected (staff view only — collecting is not a sale)
// লাভ = বিক্রি − ফেরত − মালের দাম (ফেরতের ভাগ বাদে). Expenses stay on লাভ-খরচ (they belong to the month, not to a medicine).
// Real build: GET /api/v1/supplier/trade-book?from&to&by=med|company|shop|staff → the same rows; tap = …/events.

import { unitBase, lx } from '../../lib/format';
import { supStockOf } from '../../mock/slices/supplierTrade';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { ME } from './util';

export const BY = [
    { value: 'med', bn: 'ওষুধ', en: 'Medicine' },
    { value: 'company', bn: 'কোম্পানি', en: 'Company' },
    { value: 'shop', bn: 'দোকান', en: 'Shop' },
    { value: 'staff', bn: 'স্টাফ', en: 'Staff' },
];

export const PERIODS = [
    { value: 'today', bn: 'আজ', en: 'Today' },
    { value: 'week', bn: '৭ দিন', en: '7 days' },
    { value: 'month', bn: 'এই মাস', en: 'This month' },
    { value: 'last', bn: 'গত মাস', en: 'Last month' },
    { value: '3m', bn: '৩ মাস', en: '3 months' },
];

/** { from, to, label } for a period chip. */
export function periodRange(key) {
    const t = new Date();
    const d0 = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const loc = lx('bn-BD', 'en-GB');
    const bn = (d) => d.toLocaleDateString(loc, { day: 'numeric', month: 'short' });
    if (key === 'today') return { from: d0, to: plus(d0, 1), label: `${lx('আজ', 'Today')}, ${bn(d0)}` };
    if (key === 'week') return { from: plus(d0, -6), to: plus(d0, 1), label: `${bn(plus(d0, -6))} – ${bn(d0)}` };
    if (key === 'last') {
        const from = new Date(t.getFullYear(), t.getMonth() - 1, 1);
        return { from, to: new Date(t.getFullYear(), t.getMonth(), 1), label: from.toLocaleDateString(loc, { month: 'long', year: 'numeric' }) };
    }
    if (key === '3m') {
        const from = new Date(t.getFullYear(), t.getMonth() - 2, 1);
        return { from, to: plus(d0, 1), label: `${from.toLocaleDateString(loc, { month: 'short' })} – ${bn(d0)}` };
    }
    const from = new Date(t.getFullYear(), t.getMonth(), 1);
    return { from, to: plus(d0, 1), label: from.toLocaleDateString(loc, { month: 'long', year: 'numeric' }) };
}

const inR = (at, r) => {
    const d = new Date(at);
    return d >= r.from && d < r.to;
};

/**
 * Every record of the period as one flat list — the rows are sums of these, the drill-down shows these.
 * → [{ at, kind: sale|return|buy|cancel|short|collect, medicineId, company, outletId, staff, base, amount, cost, guess, ref }]
 */
export function tradeEvents(st, r) {
    const med = (id) => st.medicineById?.(id);
    const margin = (st.sup_marginPct ?? 12) / 100;
    const moves = st.sup_stockMoves || [];
    const pos = (st.purchaseOrders || []).filter((p) => p.supplierId === ME);
    const poById = new Map(pos.map((p) => [p.id, p]));
    const outletByName = (name) => (st.supplierOutletBook || []).find((o) => name && (o.name === name || name.startsWith(o.name)))?.id || null;
    const outletOfPo = (p) => p.outletId || (p.pharmacyId === 'shifa' ? OUR_OUTLET : null);
    const ev = [];

    for (const b of st.sup_invoices || []) {
        if (!inR(b.at, r)) continue;
        const po = b.poId ? poById.get(b.poId) : null;
        const src = b.lines?.length ? b.lines : po ? po.lines.map((l) => ({ ...l, qty: l.accepted ?? l.qty })).filter((l) => l.qty > 0) : [];
        const staff = b.takenBy || po?.takenBy || (b.fromPharmacy ? 'দোকান নিজে (অ্যাপে)' : 'অফিস'); // group keys — shown translated via staffName
        if (!src.length) {
            ev.push({ at: b.at, kind: 'sale', medicineId: null, company: null, outletId: b.outletId, staff, base: 0, amount: b.amount, cost: b.amount * (1 - margin), guess: true, ref: b.id });
            continue;
        }
        const raw = src.reduce((a, l) => a + l.qty * (l.rate || 0), 0);
        const k = raw ? b.amount / raw : 1; // lines × k = the bill (whole-taka rounding, ৳ off the whole order)
        for (const l of src) {
            const m = med(l.medicineId);
            const amount = l.qty * (l.rate || 0) * k;
            const sent = b.poId ? moves.filter((x) => x.type === 'dispatch' && x.ref === b.poId && x.medicineId === l.medicineId && x.cost != null) : [];
            const cost = sent.length ? sent.reduce((a, x) => a + -x.qty * x.cost, 0) : amount * (1 - margin);
            ev.push({ at: b.at, kind: 'sale', medicineId: l.medicineId, company: m?.company || null, outletId: b.outletId, staff, base: m ? l.qty * unitBase(m, l.unit) : 0, amount, cost, guess: !sent.length, ref: b.id });
        }
    }
    for (const c of st.sup_creditNotes || []) {
        if (c.own || !inR(c.at, r)) continue;
        ev.push({ at: c.at, kind: 'return', medicineId: c.medicineId || null, company: c.company || med(c.medicineId)?.company || null, outletId: outletByName(c.pharmacy), staff: null, base: 0, amount: c.amount || 0, cost: 0, ref: `${c.id}${c.kind ? ` · ${{ expiry: lx('মেয়াদ', 'expiry'), return: lx('ফেরত', 'return'), damage: lx('ভাঙা', 'broken'), breakage: lx('ভাঙা', 'broken'), challan: lx('চালান', 'challan') }[c.kind] || c.kind}` : ''}` });
    }
    for (const b of st.sup_buys || []) {
        if (!inR(b.at, r)) continue;
        if (b.lines?.length)
            for (const l of b.lines) {
                const m = med(l.medicineId);
                ev.push({ at: b.at, kind: 'buy', medicineId: l.medicineId, company: m?.company || b.company, outletId: null, staff: null, base: m ? ((Number(l.qty) || 0) + (Number(l.free) || 0)) * unitBase(m, l.unit) : 0, amount: (Number(l.qty) || 0) * (Number(l.rate) || 0), cost: 0, ref: b.ref || b.id });
            }
        else ev.push({ at: b.at, kind: 'buy', medicineId: null, company: b.company, outletId: null, staff: null, base: 0, amount: b.total || 0, cost: 0, ref: b.ref || b.id });
    }
    for (const p of pos) {
        const at = p.answeredAt || p.at;
        const lineEv = (kind, l, base, amount) => {
            const m = med(l.medicineId);
            ev.push({ at, kind, medicineId: l.medicineId, company: m?.company || null, outletId: outletOfPo(p), staff: p.takenBy || null, base, amount, cost: 0, ref: p.id });
        };
        if (p.status === 'cancelled' && inR(at, r)) for (const l of p.lines || []) lineEv('cancel', l, med(l.medicineId) ? l.qty * unitBase(med(l.medicineId), l.unit) : 0, l.qty * (l.rate || 0));
        // "পরে দেব" still open — the shop is waiting for it
        if (p.waitStock && p.status === 'ordered' && inR(p.at, r)) for (const l of p.lines || []) lineEv('short', l, med(l.medicineId) ? l.qty * unitBase(med(l.medicineId), l.unit) : 0, l.qty * (l.rate || 0));
        // lines that went short before "পরে দেব" existed (billSent keeps what was asked)
        if (inR(p.dispatchedAt || p.at, r))
            for (const l of p.lines || []) {
                const m = med(l.medicineId);
                if (!l.ordered || !m) continue;
                const per = unitBase(m, l.unit) || 1;
                const miss = l.ordered.qty * unitBase(m, l.ordered.unit) - l.qty * per;
                if (miss > 0) ev.push({ at: p.dispatchedAt || p.at, kind: 'short', medicineId: l.medicineId, company: m.company, outletId: outletOfPo(p), staff: p.takenBy || null, base: miss, amount: miss * ((l.rate || 0) / per), cost: 0, ref: p.id });
            }
    }
    for (const c of st.sup_collections || []) {
        if (!inR(c.at, r) || c.status === 'bounced' || c.fromPharmacy) continue;
        ev.push({ at: c.at, kind: 'collect', medicineId: null, company: null, outletId: c.outletId, staff: c.by || 'অফিস', base: 0, amount: c.amount, cost: 0, ref: c.id });
    }
    return ev.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

const UNKNOWN = '—';
/** Staff row name: the two fixed group keys in the current language, people's names as they are. */
const staffName = (k) => ({ 'দোকান নিজে (অ্যাপে)': lx('দোকান নিজে (অ্যাপে)', 'Shop itself (app)'), অফিস: lx('অফিস', 'Office') })[k] || k;

/** Which row an event belongs to in a view (null = not in this view). */
function keyOf(e, by) {
    if (by === 'med') return e.kind === 'collect' ? null : e.medicineId ? `m${e.medicineId}` : e.kind === 'buy' && e.company ? `c${e.company}` : UNKNOWN;
    if (by === 'company') return e.kind === 'collect' ? null : e.company || UNKNOWN;
    if (by === 'shop') return e.kind === 'buy' ? null : e.outletId || UNKNOWN;
    if (by === 'staff') return ['buy', 'return'].includes(e.kind) ? null : e.staff || UNKNOWN;
    return null;
}

/**
 * The page's rows for a view + the totals strip.
 * → { rows: [{ key, name, sub, sales, base, bills, returns, buy, cancelled, short, collected, cost, profit, guess, lastAt, stockValue, events }], total }
 */
export function tradeBook(st, r, by = 'med') {
    const events = tradeEvents(st, r);
    const map = new Map();
    for (const e of events) {
        const key = keyOf(e, by);
        if (key == null) continue;
        const row = map.get(key) || { key, sales: 0, base: 0, bills: new Set(), returns: 0, buy: 0, cancelled: 0, short: 0, collected: 0, costAll: 0, guess: false, lastAt: null, events: [] };
        row.events.push(e);
        if (e.kind === 'sale') {
            row.sales += e.amount;
            row.base += e.base;
            row.bills.add(e.ref);
            row.costAll += e.cost;
            row.guess ||= e.guess;
            if (!row.lastAt || e.at > row.lastAt) row.lastAt = e.at;
        }
        if (e.kind === 'return') row.returns += e.amount;
        if (e.kind === 'buy') row.buy += e.amount;
        if (e.kind === 'cancel') row.cancelled += e.amount;
        if (e.kind === 'short') row.short += e.amount;
        if (e.kind === 'collect') row.collected += e.amount;
        map.set(key, row);
    }
    const stock = st.sup_stock || [];
    const stockValueOf = (ids) => stock.filter((b) => ids.includes(b.medicineId) && b.qty > 0 && !b.recalled).reduce((a, b) => a + b.qty * (b.cost || 0), 0);
    const catalogIdsOf = (co) => (st.sup_catalog || []).map((c) => c.medicineId).filter((id) => st.medicineById?.(id)?.company === co);
    const rows = [...map.values()].map((row) => {
        const net = row.sales - row.returns;
        const cost = row.sales ? row.costAll * Math.max(0, net / row.sales) : 0; // returned goods' cost comes back
        let name = row.key;
        let sub = '';
        let stockValue = null;
        let m = null;
        if (by === 'med') {
            m = row.key.startsWith('m') ? st.medicineById?.(Number(row.key.slice(1))) : null;
            name = m ? m.brand : row.key.startsWith('c') ? lx(`${row.key.slice(1)} — কোন ওষুধ লেখা নেই`, `${row.key.slice(1)} — no medicine written`) : lx('বিলে ওষুধ লেখা নেই', 'No medicine on the bill');
            sub = m ? [m.generic, m.company].filter(Boolean).join(' · ') : lx('পুরোনো বিল / চালান', 'Old bill / challan');
            if (m) stockValue = stockValueOf([m.id]);
        }
        if (by === 'company') {
            name = row.key === UNKNOWN ? lx('কোম্পানি জানা নেই', 'Company not known') : row.key;
            if (row.key !== UNKNOWN) stockValue = stockValueOf(catalogIdsOf(row.key));
        }
        if (by === 'shop') {
            const o = (st.supplierOutletBook || []).find((x) => x.id === row.key);
            name = o?.name || lx('দোকান জানা নেই', 'Shop not known');
            sub = o ? [o.area, `${lx('বাকি', 'due')} ৳${Math.round(o.outstanding || 0).toLocaleString('en-IN')}`].filter(Boolean).join(' · ') : '';
        }
        if (by === 'staff') {
            const t = (st.supplierTeam || []).find((x) => x.name === row.key);
            name = row.key === UNKNOWN ? lx('জানা নেই', 'Not known') : staffName(row.key);
            sub = t?.role || '';
        }
        return { key: row.key, name, sub, m, sales: row.sales, base: row.base, bills: row.bills.size, returns: row.returns, buy: row.buy, cancelled: row.cancelled, short: row.short, collected: row.collected, cost, profit: net - cost, guess: row.guess, lastAt: row.lastAt, stockValue, events: row.events };
    });
    rows.sort((a, b) => b.sales - a.sales || b.collected - a.collected || b.buy - a.buy);
    const sum = (k) => rows.reduce((a, x) => a + (x[k] || 0), 0);
    const total = { sales: sum('sales'), returns: sum('returns'), buy: sum('buy'), cancelled: sum('cancelled'), short: sum('short'), collected: sum('collected'), cost: sum('cost'), profit: sum('profit'), guess: rows.some((x) => x.guess) };
    // company / shop / staff views do not see every event (buys have no shop…) → the strip always uses the full list
    if (by !== 'med') {
        const all = tradeBook(st, r, 'med');
        Object.assign(total, { sales: all.total.sales, returns: all.total.returns, buy: all.total.buy, cancelled: all.total.cancelled, short: all.total.short, cost: all.total.cost, profit: all.total.profit, guess: all.total.guess });
    }
    return { rows, total };
}

export const KIND_BN = { sale: 'বিক্রি', return: 'ফেরত', buy: 'কেনা', cancel: 'বাতিল', short: 'কম গেছে / পরে দেব', collect: 'আদায়' };
export const KIND_EN = { sale: 'Sale', return: 'Return', buy: 'Buy', cancel: 'Cancelled', short: 'Short / send later', collect: 'Collection' };
