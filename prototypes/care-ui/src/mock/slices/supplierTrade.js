// Supplier's own paper books → app (demo supplier = 1, Rahman Medicine Distribution):
//   স্টক রেজিস্টার  → sup_stock (batches, base units) + sup_stockMoves; stock in from the company depot, FEFO out on dispatch
//   অর্ডার বই / মেমো বই → sup_takeOrder: MR takes the order at the shop
//        shop on the app  → PO "proposed" → the pharmacy taps ঠিক আছে → normal order → dispatch → pharmacy receives (invoice then)
//        shop not on app  → PO for that outlet; dispatch = memo/invoice + due + SMS memo (with a join-the-app line)
//   MR-এর টাকা জমার খাতা → sup_handovers: what each person collected today vs what they handed in
// One side alone can do everything by hand; when both sides are on the app the other side's book fills itself.

import { supplierUser as ME } from '../trade';
import { medicines } from '../data';
import { daysFromNow, digits, fmtDate, fmtQty, taka, unitBase } from '../../lib/format';
import { OUR_OUTLET } from '../supplierSync';

const now = () => new Date().toISOString();
const med = (id) => medicines.find((m) => m.id === id);
const top = (m) => m.pack[0];

/** FEFO pick from the supplier's stock (pure). Prefers `batch` first when given. → { picks:[{ id, batch, expiry, base, cost }], short } */
export function pickFromStock(stock, medicineId, base, batch) {
    let need = base;
    const pool = stock
        .filter((b) => b.medicineId === medicineId && b.qty > 0 && b.expiry >= daysFromNow(0) && !b.recalled)
        .sort((a, b) => Number(b.batch === batch) - Number(a.batch === batch) || a.expiry.localeCompare(b.expiry));
    const picks = [];
    for (const b of pool) {
        if (need <= 0) break;
        const take = Math.min(b.qty, need);
        picks.push({ id: b.id, batch: b.batch, expiry: b.expiry, base: take, cost: b.cost });
        need -= take;
    }
    return { picks, short: Math.max(0, need) };
}

/** Sellable base qty of one medicine in the supplier's stock (not expired). */
export const supStockOf = (stock, medicineId) => stock.filter((b) => b.medicineId === medicineId && b.qty > 0 && b.expiry >= daysFromNow(0) && !b.recalled).reduce((a, b) => a + b.qty, 0);

/** Low = less than `min` top packs (default 5 boxes). */
export const isLowStock = (stock, m, min = 5) => supStockOf(stock, m.id) < min * top(m).base;

/** Apply FEFO picks to a stock array (returns a new array + movement rows). */
export function takeStock(stock, lines, ref) {
    const next = stock.map((b) => ({ ...b }));
    const moves = [];
    const out = lines.map((l) => {
        const m = med(l.medicineId);
        // a medicine the supplier's godown does not keep (e.g. a shop's own new medicine, id 10000+): it is sent as
        // ordered and the godown is not touched — it used to crash the dispatch (owner test 2026-11-24)
        if (!m) return l;
        const base = l.qty * unitBase(m, l.unit);
        const { picks, short } = pickFromStock(next, l.medicineId, base, l.batch);
        for (const p of picks) {
            next.find((b) => b.id === p.id).qty -= p.base;
            moves.push({ id: `${ref}-${p.id}`, at: now(), medicineId: l.medicineId, batch: p.batch, qty: -p.base, type: 'dispatch', ref, cost: p.cost }); // cost → মালের দাম in লাভ-খরচ
        }
        const line = { ...l, batch: l.batch || picks[0]?.batch, expiry: l.expiry || picks[0]?.expiry, short };
        return short > 0 ? billSent(line, m, base - short) : line;
    });
    // a line with nothing in the godown is not sent (and not billed)
    return { stock: next, moves, lines: out.filter((l) => l.qty > 0) };
}

/**
 * Short in the godown: the invoice carries only what really left — the shop never has to raise a "কম এসেছে" claim
 * for it. Same unit when it divides evenly (2 of 5 boxes), else the smallest unit (e.g. 30 tablets) at the same
 * price per piece. The ordered qty stays on the line (`ordered`) so both sides see "৫ চেয়েছিলেন, ২ গেল".
 */
function billSent(l, m, sentBase) {
    const per = unitBase(m, l.unit) || 1;
    const ordered = { qty: l.qty, unit: l.unit };
    if (sentBase % per === 0) return { ...l, qty: sentBase / per, ordered };
    const small = m.pack[m.pack.length - 1].unit;
    return { ...l, qty: sentBase, unit: small, rate: l.rate != null ? Math.round((l.rate / per) * 100) / 100 : l.rate, ordered };
}

/**
 * "পরে দেব": what the godown could not give at dispatch (ordered − really sent), as open order lines. Used to drop
 * silently — the shop's Amdocal was simply gone from the order and nobody remembered it (walkthrough 2026-11-26).
 * A deliberate "কিছুটা পাঠান" is not counted: the lines given in are already the reduced ones.
 */
export function restOf(ordered, sent) {
    const left = {};
    for (const l of sent || []) {
        const m = med(l.medicineId);
        if (m) left[l.medicineId] = (left[l.medicineId] || 0) + l.qty * unitBase(m, l.unit);
    }
    const out = [];
    for (const l of ordered || []) {
        const m = med(l.medicineId);
        if (!m || !(l.qty > 0)) continue;
        const per = unitBase(m, l.unit) || 1;
        const need = l.qty * per;
        const got = Math.min(need, left[l.medicineId] || 0);
        left[l.medicineId] = (left[l.medicineId] || 0) - got;
        const rest = need - got;
        if (rest <= 0) continue;
        if (rest % per === 0) out.push({ medicineId: l.medicineId, unit: l.unit, qty: rest / per, rate: l.rate });
        else out.push({ medicineId: l.medicineId, unit: m.pack[m.pack.length - 1].unit, qty: rest, rate: l.rate != null ? Math.round((l.rate / per) * 100) / 100 : l.rate });
    }
    return out;
}

/** The open "পরে দেব" order for the same shop — same shape as a normal order, waits in "নতুন" until the godown has it. */
export const waitPo = (po, rest, id) => ({
    id,
    supplierId: po.supplierId,
    at: now(),
    status: 'ordered',
    lines: rest,
    backorderOf: po.id,
    waitStock: true,
    note: `গুদামে ছিল না — ${po.id}-এর বাকি, মাল এলে পাঠান`,
    ...(po.takenBy ? { takenBy: po.takenBy } : {}),
    ...(po.offApp ? { pharmacyId: po.pharmacyId, pharmacyName: po.pharmacyName, outletId: po.outletId, offApp: true } : { pharmacyId: po.pharmacyId }),
});

/** "পরে দেব" in words for the memo / SMS: "Amdocal 5 ২ বক্স, …". */
export const restText = (rest) => rest.map((l) => `${med(l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join(', ');

/**
 * Open shop orders the godown cannot cover now, per medicine → what to bring from the company ("মাল তুলুন").
 * → [{ medicineId, need (base, beyond stock), shops: ['Popular 2 বক্স', …] }]
 */
export function shortForOrders(s) {
    const want = {};
    for (const p of s.purchaseOrders || []) {
        if (p.supplierId !== ME || p.status !== 'ordered') continue;
        for (const l of p.lines || []) {
            const m = med(l.medicineId);
            if (!m) continue;
            const w = (want[l.medicineId] ||= { base: 0, shops: [] });
            w.base += l.qty * unitBase(m, l.unit);
            w.shops.push(`${p.pharmacyName || (p.pharmacyId === 'shifa' ? 'Shifa Pharmacy' : p.pharmacyId)} ${fmtQty(l.qty, l.unit)}`);
        }
    }
    return Object.entries(want)
        .map(([id, w]) => ({ medicineId: Number(id), need: w.base - supStockOf(s.sup_stock || [], Number(id)), shops: w.shops }))
        .filter((x) => x.need > 0);
}

/* ---------- শর্ট লিস্ট: a shop asked, I could not give (no order) — sup_asks ----------
 * { id, at, medicineId | null (typed name not in the medicine list), name, outletId | null, qty | null, unit | null,
 *   by, status: 'open' | 'arrived' (now in the godown — tell the shop) | 'done' (ordered / told / dropped), demo? }
 * Ordered-but-not-in-godown is NOT here — that is the "পরে দেব" order. Both meet in needFromCompany(). */
export const openAsks = (s) => (s.sup_asks || []).filter((a) => a.status !== 'done');
const shopName = (s, id) => (s.supplierOutletBook || []).find((o) => o.id === id)?.name || '';

/**
 * What to bring from the company: "পরে দেব" / open orders the godown cannot cover + short-list asks for catalog
 * medicines still not in the godown. → [{ medicineId, need (base, ≥ 1 pack), shops: ['Popular 2 বক্স (অর্ডার)', …] }]
 */
export function needFromCompany(s) {
    const map = new Map(shortForOrders(s).map((w) => [w.medicineId, { ...w, shops: w.shops.map((x) => `${x} (অর্ডার)`) }]));
    for (const a of openAsks(s)) {
        if (a.status !== 'open' || !a.medicineId) continue;
        if (!(s.sup_catalog || []).some((c) => c.medicineId === a.medicineId)) continue; // not mine yet → catalog page
        const m = med(a.medicineId);
        if (!m) continue;
        const want = a.qty ? a.qty * unitBase(m, a.unit || m.pack[0].unit) : m.pack[0].base; // no qty said → one pack
        const label = `${shopName(s, a.outletId) || 'দোকান'} চেয়েছে${a.qty ? ` ${fmtQty(a.qty, a.unit || m.pack[0].unit)}` : ''}`;
        const r = map.get(a.medicineId);
        if (r) {
            r.need += want; // the godown stock was already taken off once for this medicine
            r.shops.push(label);
        } else {
            const need = want - supStockOf(s.sup_stock || [], a.medicineId);
            if (need > 0) map.set(a.medicineId, { medicineId: a.medicineId, need, shops: [label] });
        }
    }
    return [...map.values()].filter((x) => x.need > 0);
}

/** Can the godown send this whole order now? (extra = base qty about to come in, by medicine) */
export const canFill = (stock, p, extra = {}) =>
    (p.lines || []).every((l) => {
        const m = med(l.medicineId);
        return !m || supStockOf(stock, l.medicineId) + (extra[l.medicineId] || 0) >= l.qty * unitBase(m, l.unit);
    });

/** Plain SMS memo for a shop not on the app (Bangla, short) + the invite line. */
// later: " পরে দেব: …।" — said before the app link, so the shop reads it with the bill
export function memoSms(s, outlet, lines, total, paid, later = '') {
    const items = lines.map((l) => `${med(l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join(', ');
    const due = Math.max(0, total - paid);
    const t = (n) => taka(Math.round(n)); // ৳১২,২৮৮ — with commas, like every other amount
    return `${s.sup_profile?.name || 'Rahman Medicine'}: মেমো — ${items}। মোট ${t(total)}${paid ? `, দিলেন ${t(paid)}` : ''}${due ? `, বাকি ${t(due)}` : ''}। মোট বাকি ${t((outlet.outstanding || 0) + due)}।${later} অ্যাপে হিসাব দেখতে: nkpharmix.app/j/${outlet.id}`;
}

/**
 * memoVia 'whatsapp': the supplier's own WhatsApp opens with the text (free — no platform SMS, no sup_smsOut row).
 * Must run inside the tap (popup rules), so the action opens it right away. Same link shape as supplier/util waTo.
 * Real build: the API returns the text, the app opens wa.me.
 */
function openWhatsApp(phone, text) {
    if (typeof window === 'undefined') return;
    window.open(`https://wa.me/${String(phone || '').replace(/\D/g, '').replace(/^0/, '880')}?text=${encodeURIComponent(text)}`, '_blank', 'noreferrer');
}

const seedStock = () => {
    // A few batches per catalog item; Azithrocin kept low on purpose (short dispatch demo).
    const rows = [
        [1, 'NP2509', 420, 60], [1, 'NP2512', 600, 40], [2, 'NX2508', 380, 30], [3, 'SC2502', 520, 25], [3, 'SC2506', 700, 20],
        [6, 'FX2503', 540, 12], [8, 'AZ2504', 300, 2], [9, 'CM2505', 450, 18], [12, 'NS2507', 360, 6], [15, 'ZX2506', 500, 4],
        [6, 'FX2411', 40, 3], // short expiry on purpose
    ];
    return rows.map(([medicineId, batch, days, boxes], i) => {
        const m = med(medicineId);
        return { id: i + 1, medicineId, batch, expiry: daysFromNow(days), qty: boxes * top(m).base, cost: Math.round(m.cost * 0.92 * 100) / 100 };
    });
};

/* ---------- কোম্পানির খাতা: depot purchases, payments to the company, claims sent back to the company ---------- */

/**
 * One company's account from the supplier's side: কেনা (+) − টাকা দেওয়া − দাবির ক্রেডিট = কোম্পানির পাওনা.
 * `unclaimed` = credit notes we already gave pharmacies for this company's medicines and have not claimed yet.
 */
export function companyBook(s, company) {
    const buys = (s.sup_buys || []).filter((b) => b.company === company);
    const pays = (s.sup_companyPays || []).filter((p) => p.company === company);
    const claims = (s.sup_companyClaims || []).filter((c) => c.company === company);
    const claimed = new Set(claims.flatMap((c) => c.notes));
    const unclaimed = (s.sup_creditNotes || []).filter((n) => n.company === company && !claimed.has(n.id));
    const rows = [
        ...buys.map((b) => ({ id: b.id, at: b.at, text: `কেনা ${b.ref || ''}`.trim(), amount: b.total })),
        ...buys.filter((b) => b.paid > 0).map((b) => ({ id: `${b.id}-p`, at: b.at, text: `কেনার সময় দেওয়া (${PAY_BN[b.method] || b.method || 'ব্যাংক'})`, amount: -b.paid })),
        ...pays.map((p) => ({ id: p.id, at: p.at, text: `টাকা দেওয়া (${PAY_BN[p.method] || p.method})${p.ref ? ` · ${p.ref}` : ''}`, amount: -p.amount })),
        ...claims.filter((c) => c.status === 'credited').map((c) => ({ id: c.id, at: c.answeredAt || c.at, text: `দাবির ক্রেডিট ${c.id}`, amount: -c.credit })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    const due = rows.reduce((a, r) => a + r.amount, 0);
    return { company, rows, due, claims, unclaimed, unclaimedAmount: unclaimed.reduce((a, n) => a + n.amount, 0), lastBuy: buys[0]?.at };
}

const PAY_BN = { Bank: 'ব্যাংক / DD', Cash: 'নগদ', bKash: 'bKash' };
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();

export default {
    seed: () => ({
        sup_stock: seedStock(),
        sup_stockMoves: [],
        // stock-in from the company depot { id, at, company, ref, lines, total, paid, method }
        sup_buys: [
            { id: 'SBUY-12', at: ago(6), company: 'Beximco', ref: 'DEP-B-881', lines: [], total: 48000, paid: 30000, method: 'Bank' },
            { id: 'SBUY-13', at: ago(3), company: 'Square', ref: 'DEP-S-412', lines: [], total: 36500, paid: 20000, method: 'Bank' },
        ],
        sup_companyPays: [{ id: 'CPAY-4', at: ago(1), company: 'Beximco', amount: 10000, method: 'Bank', ref: 'DD-55821' }],
        sup_companyClaims: [], // { id, at, company, notes:[creditNote ids], amount, status:'sent'|'credited'|'rejected', credit, answeredAt }
        sup_handovers: [], // { id, at, by, expected, amount, note }
        sup_smsOut: [], // memo / reminder SMS log { id, at, to, phone, text }
        // শর্ট লিস্ট — "নমুনা": Monas (ACME, not in my catalog) asked by two shops → catalog page; Ceevit (my catalog, none in
        // the godown) asked by Shifa → "মাল তুলুন"; a typed name that is not in the medicine list.
        sup_asks: [
            { id: 'ASK-1', at: ago(2), medicineId: 7, name: 'Monas 10', outletId: 'o2', qty: 2, unit: 'Box', by: 'Sohel Rana', status: 'open', demo: true },
            { id: 'ASK-2', at: ago(5), medicineId: 7, name: 'Monas 10', outletId: 'o4', qty: null, unit: null, by: 'Kamrul Islam', status: 'open', demo: true },
            { id: 'ASK-3', at: ago(1), medicineId: 11, name: 'Ceevit 250', outletId: 'o1', qty: 3, unit: 'Box', by: 'Office', status: 'open', demo: true },
            { id: 'ASK-4', at: ago(3), medicineId: null, name: 'Tufnil', outletId: 'o5', qty: null, unit: null, by: 'Sohel Rana', status: 'open', demo: true },
        ],
        // দোকানের নিজের শব্দ — a shop's own short name for a medicine, learned the first time the supplier picks it while
        // pasting that shop's order (PasteOrder). { id, at, outletId, said (as the shop writes it), medicineId, by }.
        // Same shop first, then any shop's (a word one shop uses, others often use too). "নমুনা": Popular writes "NE" for Napa Extra.
        sup_shopWords: [{ id: 'SW-1', at: ago(6), outletId: 'o2', said: 'NE', medicineId: 2, by: 'Office', demo: true }],
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        /**
         * Goods from the company depot: lines [{ medicineId, unit, qty, free?, batch, expiry, rate }] (rate per unit).
         * Scheme free goods: the godown gets qty + free, the company bill only qty × rate → true cost per piece.
         */
        sup_stockIn: ({ company, ref, lines, paid = 0, method = 'Bank' }) => {
            const id = nextId('SBUY');
            // orders that were waiting for exactly this ("পরে দেব" / short in the godown) and can go now → said at once
            const s0 = getState();
            const plus = {};
            for (const l of lines) plus[l.medicineId] = (plus[l.medicineId] || 0) + ((Number(l.qty) || 0) + (Number(l.free) || 0)) * unitBase(med(l.medicineId), l.unit);
            const ready = (s0.purchaseOrders || []).filter((p) => p.supplierId === ME && p.status === 'ordered' && p.lines?.some((l) => plus[l.medicineId]) && !canFill(s0.sup_stock, p) && canFill(s0.sup_stock, p, plus));
            // short list: what a shop asked for is now in the godown → "arrived" (tell that shop; the order screen shows it)
            const arrived = (s0.sup_asks || []).filter((a) => a.status === 'open' && a.medicineId && plus[a.medicineId]);
            setState((s) => {
                let bid = Math.max(0, ...s.sup_stock.map((b) => b.id)) + 1;
                const add = lines.map((l) => {
                    const m = med(l.medicineId);
                    const per = unitBase(m, l.unit);
                    const all = (Number(l.qty) || 0) + (Number(l.free) || 0);
                    return { id: bid++, medicineId: l.medicineId, batch: l.batch, expiry: l.expiry, qty: all * per, cost: all ? ((Number(l.rate) || 0) * l.qty) / (all * per) : 0 };
                });
                return {
                    ...s,
                    sup_stock: [...s.sup_stock, ...add],
                    sup_stockMoves: [...add.map((b) => ({ id: `${id}-${b.id}`, at: now(), medicineId: b.medicineId, batch: b.batch, qty: b.qty, type: 'stock_in', ref: ref || id })), ...s.sup_stockMoves],
                    sup_buys: [{ id, at: now(), company, ref, lines, total: lines.reduce((a, l) => a + l.qty * (Number(l.rate) || 0), 0), paid: Number(paid) || 0, method }, ...s.sup_buys],
                    // in the godown now → the catalog line is "পাওয়া যাচ্ছে" again (it was switched off when it ran out)
                    sup_catalog: (s.sup_catalog || []).map((c) => (plus[c.medicineId] && !c.available ? { ...c, available: true } : c)),
                    sup_asks: arrived.length ? (s.sup_asks || []).map((a) => (arrived.some((x) => x.id === a.id) ? { ...a, status: 'arrived', arrivedAt: now() } : a)) : s.sup_asks,
                };
            });
            notify(`${id}: গুদামে মাল উঠেছে — ${digits(lines.length)}টা ওষুধ${paid ? '' : ' · পুরোটা কোম্পানির পাওনায়'}`);
            if (arrived.length) notify(`শর্ট লিস্টের মাল এসেছে — ${arrived.map((a) => `${shopName(s0, a.outletId) || 'দোকান'} ${a.name} চেয়েছিল`).join(', ')}। অর্ডার নিন-এ সেই দোকান বাছলে আগে দেখাবে`, 'success');
            if (ready.length)
                notify(`এখন পাঠানো যায়: ${ready.map((p) => `${p.pharmacyName || (p.pharmacyId === 'shifa' ? 'Shifa Pharmacy' : p.pharmacyId)} (${restText(p.lines)})`).join(', ')} — অর্ডার → নতুন`, 'success');
            return { id, ready: ready.map((p) => p.id) };
            return id;
        },

        /** Money sent to the company (DD / bank / cash to the depot). */
        sup_payCompany: ({ company, amount, method = 'Bank', ref = '' }) => {
            setState((s) => ({ ...s, sup_companyPays: [{ id: nextId('CPAY'), at: now(), company, amount, method, ref }, ...(s.sup_companyPays || [])] }));
            notify(`${company}-কে ৳${amount} দেওয়া লেখা হলো`);
        },

        /** Bundle every unclaimed credit note of this company into one claim (one tap, no list on paper). */
        sup_claimCompany: (company) => {
            const s0 = getState();
            const { unclaimed, unclaimedAmount } = companyBook(s0, company);
            if (!unclaimed.length) return;
            const id = nextId('CCL');
            setState((s) => ({ ...s, sup_companyClaims: [{ id, at: now(), company, notes: unclaimed.map((n) => n.id), amount: unclaimedAmount, status: 'sent' }, ...(s.sup_companyClaims || [])] }));
            notify(`${id}: ${company}-এ ${unclaimed.length}টা ফেরত/মেয়াদের দাবি পাঠানো হলো`);
        },

        /** Company's answer: credit (full or part) lowers what we owe them · rejected = our loss. */
        sup_companyAnswer: (claimId, credit) => {
            setState((s) => ({
                ...s,
                sup_companyClaims: s.sup_companyClaims.map((c) => (c.id === claimId ? { ...c, status: credit > 0 ? 'credited' : 'rejected', credit: Number(credit) || 0, answeredAt: now() } : c)),
            }));
            notify(credit > 0 ? `কোম্পানি ৳${credit} ক্রেডিট দিয়েছে — পাওনা কমেছে` : 'দাবি বাতিল — ক্ষতি হিসেবে থাকল', credit > 0 ? 'success' : 'error');
        },

        /**
         * শর্ট লিস্টে রাখুন — one tap where a "নেই" happens (order search, pasted message, home). Same medicine + shop
         * still open → the qty is updated, not a second row. POST /api/v1/supplier/asks.
         */
        /**
         * Change an order NOT sent yet (status ordered / proposed): the shop called back "আরও ২ বক্স দিয়েন", or the same
         * shop's second order of the day joined into the first (no double goods). Lines replace the old ones; the old ones
         * are kept in edits[] (who, when). App shop → back to its "ঠিক আছে" (it sees the new lines). No SMS: the shop
         * asked for it itself (SMS only for news it does not know). Sent / delivered orders change only by return / claim.
         * Real build: PATCH /api/v1/supplier/orders/{id}/lines { lines } — 409 once dispatched; permission take_order.
         */
        sup_editOrder: ({ poId, lines, by = 'Office' }) => {
            const po = (getState().purchaseOrders || []).find((p) => p.id === poId);
            if (!po || !['ordered', 'proposed'].includes(po.status) || !lines.length) return null;
            setState((s) => ({
                ...s,
                purchaseOrders: s.purchaseOrders.map((p) => (p.id === poId ? { ...p, lines, editedAt: now(), edits: [...(p.edits || []), { at: now(), by, before: p.lines }] } : p)),
            }));
            notify(`${poId} বদলানো হলো${po.status === 'proposed' ? ' — দোকানের অ্যাপে আবার "ঠিক আছে"-র অপেক্ষায়' : ''}`);
            return poId;
        },

        /**
         * Remember how a shop writes a medicine ("NE" = Napa Extra) — called when an order from a message is added and the
         * supplier picked / fixed a line by hand. Same (shop, word) again = the newer pick wins (a wrong one is fixed by
         * picking again). No toast: the paste box already says what it will remember.
         * Real build: table supplier_shop_words (supplier_id, outlet_id, said_key, medicine_id, by, updated_at) — unique
         * (supplier_id, outlet_id, said_key); POST /api/v1/supplier/shop-words { outlet_id, pairs: [{ said, medicine_id }] }.
         */
        sup_learnWords: (outletId, pairs = [], by = 'Office') => {
            const key = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
            const add = pairs.filter((p) => key(p.said) && p.medicineId);
            if (!add.length) return;
            setState((s) => {
                const keep = (s.sup_shopWords || []).filter((w) => !(w.outletId === outletId && add.some((p) => key(p.said) === key(w.said))));
                return { ...s, sup_shopWords: [...add.map((p) => ({ id: nextId('SW'), at: now(), outletId, said: p.said.trim(), medicineId: p.medicineId, by })), ...keep] };
            });
        },

        sup_addAsk: ({ medicineId = null, name = '', outletId = null, qty = null, unit = null, by = 'Office' }) => {
            const s0 = getState();
            const m = medicineId ? med(medicineId) : null;
            const nm = m?.brand || String(name).trim();
            if (!nm) return null;
            const same = (s0.sup_asks || []).find((a) => a.status === 'open' && (a.outletId || null) === (outletId || null) && (medicineId ? a.medicineId === medicineId : !a.medicineId && a.name.toLowerCase() === nm.toLowerCase()));
            const id = same?.id || nextId('ASK');
            const row = { id, at: now(), medicineId: m ? medicineId : null, name: nm, outletId, qty: qty || null, unit: qty ? unit || m?.pack[0].unit || null : null, by, status: 'open' };
            setState((s) => ({ ...s, sup_asks: same ? (s.sup_asks || []).map((a) => (a.id === id ? { ...a, ...row, qty: row.qty ?? a.qty, unit: row.unit ?? a.unit } : a)) : [row, ...(s.sup_asks || [])] }));
            const shop = outletId ? shopName(s0, outletId) : '';
            notify(`${nm} শর্ট লিস্টে${shop ? ` — ${shop} চেয়েছে` : ''}। কোম্পানি থেকে আনার লিস্টে উঠবে`);
            return id;
        },

        /** Ordered / told the shop / dropped → out of the short list. */
        sup_closeAsks: (ids, msg) => {
            const set = new Set(ids);
            setState((s) => ({ ...s, sup_asks: (s.sup_asks || []).map((a) => (set.has(a.id) ? { ...a, status: 'done', doneAt: now() } : a)) }));
            if (msg) notify(msg);
        },

        /** Route sheet: the delivery person handed the goods over. */
        sup_markDelivered: (poId) => {
            setState((s) => ({ ...s, purchaseOrders: s.purchaseOrders.map((p) => (p.id === poId ? { ...p, deliveredAt: now() } : p)) }));
            notify('ডেলিভারি দেওয়া হয়েছে');
        },

        /**
         * MR's order at the shop. lines [{ medicineId, unit, qty, rate }].
         * App shop → "proposed" (the pharmacy confirms). Other shop → "ordered"; deliverNow → memo now (dispatch + invoice + SMS).
         */
        // payExtra: { trx } | { cheque: { no, bank, date } } from the shared collection form (CollectForm.jsx)
        // memoVia (off-app shop): 'sms' (platform SMS, logged) | 'whatsapp' (supplier's own WhatsApp, free)
        // source: where the order came from — 'msg' (WhatsApp / SMS / photo / voice note) | 'phone' | 'self' (util.orderSource)
        // deliverOn: 'YYYY-MM-DD' — the next route day (mrRoute.nextRouteDay), told to the shop in the order note
        sup_takeOrder: ({ outletId, lines, by = 'MR', deliverNow = false, paid = 0, method = 'Cash', payExtra = {}, memoVia = 'sms', source = 'self', deliverOn = null }) => {
            const s0 = getState();
            const outlet = s0.supplierOutletBook.find((o) => o.id === outletId);
            if (!outlet || !lines.length) return null;
            const onApp = outletId === OUR_OUTLET;
            const id = nextId('PO');
            // what this shop had asked for (short list) is now on its order → off the short list by itself
            const got = new Set(lines.map((l) => l.medicineId));
            const closed = (s0.sup_asks || []).filter((a) => a.status !== 'done' && a.outletId === outletId && got.has(a.medicineId)).map((a) => a.id);
            if (closed.length) setState((s) => ({ ...s, sup_asks: s.sup_asks.map((a) => (closed.includes(a.id) ? { ...a, status: 'done', doneAt: now(), poId: id } : a)) }));
            const po = {
                id, supplierId: ME, at: now(), takenBy: by, fromMr: true, source, lines, ...(deliverOn && !deliverNow ? { deliverOn } : {}),
                ...(onApp ? { pharmacyId: 'shifa', status: 'proposed' } : { pharmacyId: outletId, pharmacyName: outlet.name, outletId, offApp: true, status: 'ordered' }),
            };
            // App shop + "এখনই দিলাম" (van sale at the counter): goods leave the godown now and land in the shop's
            // "মাল বুঝে নিন" — the same thing the field book does; cash taken now waits for the shop's "ঠিক আছে".
            // nothing of it in the godown → it cannot be handed over now; it goes to the shop's app as a normal order
            const sentNow = onApp && deliverNow ? takeStock(s0.sup_stock, lines, id).lines : null;
            if (onApp && deliverNow && !sentNow.length) notify('গুদামে এর কিছুই নেই — এখন দেওয়া গেল না; অর্ডারটা দোকানের অ্যাপে গেল, মাল এলে পাঠাবেন', 'error');
            if (onApp && deliverNow && sentNow.length) {
                const colId = nextId('COL');
                // the part the godown did not have → "পরে দেব" on the shop's app too (same as dispatch / memo)
                const rest = restOf(lines, sentNow);
                const boId = rest.length ? nextId('PO') : null;
                const pay = Math.min(Number(paid) || 0, sentNow.reduce((a, l) => a + l.qty * (l.rate || 0), 0));
                setState((s) => {
                    const taken = takeStock(s.sup_stock, lines, id);
                    const main = { ...po, lines: taken.lines, status: 'dispatched', dispatchedAt: now(), deliveryBy: by, deliveredAt: now(), handedNow: true, ...(boId ? { backorderId: boId } : {}) };
                    return {
                        ...s,
                        sup_stock: taken.stock,
                        sup_stockMoves: [...taken.moves, ...s.sup_stockMoves],
                        purchaseOrders: [...(boId ? [waitPo(main, rest, boId)] : []), main, ...s.purchaseOrders],
                        sup_collections: pay > 0 ? [{ id: colId, outletId, pharmacy: outlet.name, amount: pay, method, by, at: now(), status: 'pending', ref: id, ...payRowExtra(method, payExtra) }, ...s.sup_collections] : s.sup_collections,
                    };
                });
                notify(`${id} — মাল দেওয়া হলো, ${outlet.name}-এর অ্যাপে "মাল বুঝে নিন"-এ গেছে${boId ? ` · গুদামে ছিল না (${restText(rest)}) — "পরে দেব" ${boId}-এ খোলা, দোকানও দেখবে` : ''}`);
                return id;
            }
            setState((s) => ({ ...s, purchaseOrders: [po, ...s.purchaseOrders] }));
            if (onApp) {
                notify(`${id} — ${outlet.name}-এর অ্যাপে গেছে, তারা "ঠিক আছে" বললে পাঠাতে পারবেন`);
                return id;
            }
            if (deliverNow) supDeliverOffApp({ setState, getState, notify, nextId }, po, lines, paid, method, by, null, payExtra, memoVia);
            else {
                // off-app shop, "পরে পাঠাব": the shop gets one SMS so it knows the order was taken (and what it will cost) —
                // otherwise it may order the same from someone else. Same SMS log as memos (sup_smsOut).
                const bnN = (v) => String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
                const total = Math.round(lines.reduce((a, l) => a + l.qty * (l.rate || 0), 0));
                const text = `${s0.sup_profile?.name || 'Rahman Medicine'}: অর্ডার ${id} নেওয়া হলো — ${bnN(lines.length)}টা আইটেম${total ? `, মোট ৳${bnN(total)}` : ''}। ${deliverOn ? `মাল যাবে ${bnN(deliverOn.slice(8, 10))}/${bnN(deliverOn.slice(5, 7))} তারিখে।` : 'পাঠানোর আগে জানাব।'} ${by}`;
                if (memoVia === 'whatsapp') {
                    openWhatsApp(outlet.phone, `${text}\n${lines.map((l) => `• ${med(l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join('\n')}`);
                    notify(`${id} — অর্ডার বইয়ে উঠেছে; WhatsApp খুলেছে, পাঠান চাপুন (ফ্রি)`);
                    return id;
                }
                setState((s) => ({ ...s, sup_smsOut: [{ id: nextId('SMS'), at: now(), to: outlet.name, phone: outlet.phone, text, ref: id }, ...(s.sup_smsOut || [])] }));
                notify(`${id} — অর্ডার বইয়ে উঠেছে; ${outlet.name}-কে নিশ্চিত SMS গেছে`);
            }
            return id;
        },

        /**
         * "মনে করিয়ে দিন" for a shop's due (was a toast). Shop on the app → a free in-app note in its bell
         * (sup_dueReminders); off the app → one SMS, logged (sup_smsOut). Not more than once a day per shop.
         * POST /supplier/outlets/{id}/due-reminder → { via: app|sms }.
         */
        sup_remindDue: (outletId) => {
            const s0 = getState();
            const o = s0.supplierOutletBook.find((x) => x.id === outletId);
            if (!o) return null;
            const due = Number(o.outstanding) || 0;
            if (due <= 0) return notify(`${o.name}-এর কোনো বাকি নেই`, 'info');
            const last = (s0.sup_dueReminders || []).find((r) => r.outletId === outletId);
            if (last && Date.now() - new Date(last.at) < 864e5) return notify(`${o.name}-কে আজ একবার মনে করানো হয়েছে — কাল আবার পারবেন`, 'info');
            const onApp = outletId === OUR_OUTLET;
            const bnN = (v) => String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
            const from = s0.sup_profile?.name || 'Rahman Medicine';
            const text = `${from}: আপনার বাকি ৳${bnN(due.toLocaleString('en-IN'))}। সুবিধামতো দিয়ে দিন — MR এলে বা bKash-এ। ধন্যবাদ।`;
            const row = { id: nextId('DR'), outletId, at: now(), amount: due, via: onApp ? 'app' : 'sms', text };
            setState((s) => ({
                ...s,
                sup_dueReminders: [row, ...(s.sup_dueReminders || [])],
                sup_smsOut: onApp ? s.sup_smsOut : [{ id: nextId('SMS'), at: row.at, to: o.name, phone: o.phone, text }, ...(s.sup_smsOut || [])],
            }));
            notify(onApp ? `${o.name}-কে অ্যাপে মনে করানো হয়েছে (SMS খরচ নেই)` : `${o.name}-কে বাকির SMS গেছে`);
            return row.via;
        },

        /** Off-app shop: dispatch = delivered with a memo (invoice + due + SMS). Used by Orders "পাঠান" too. */
        sup_deliverOffApp: (poId, lines, paid = 0, method = 'Cash', by = 'Delivery', deliveryBy = null, payExtra = {}) =>
            supDeliverOffApp({ setState, getState, notify, nextId }, getState().purchaseOrders.find((p) => p.id === poId), lines, paid, method, by, deliveryBy, payExtra),

        /**
         * "ভুল — ঠিক করুন" on a payment or a bill (owner 2026-11-27: a wrong ৳5,000 for ৳500 must be fixable and traceable).
         * Never a silent delete: the record keeps its new amount + fixes [{ at, by, from, to, reason }] (to 0 = cancelled as
         * wrong: payment status 'void', bill void: true); the বাকি moves by the difference (only if the payment counted);
         * the off-app shop gets one SMS — its paper/SMS receipt was its only proof, so it must hear the fix too.
         * A shop on the app shares the book → not here (credit note / ask the pharmacy), returns false.
         * POST /supplier/{collections|invoices}/{id}/fix { amount, reason } → writes supplier_entry_fixes, same transaction.
         */
        sup_fixEntry: (type, id, toAmount, reason, by = 'Office') => {
            const s0 = getState();
            const key = type === 'pay' ? 'sup_collections' : 'sup_invoices';
            const r = (s0[key] || []).find((x) => x.id === id);
            if (!r) return false;
            if (r.outletId === OUR_OUTLET) {
                notify('এই ফার্মেসি অ্যাপে যুক্ত — দুই খাতা এক। বিলে ভুল হলে ক্রেডিট নোট দিন, টাকায় ভুল হলে ফার্মেসিকে "মেলেনি" দিতে বলুন।', 'error');
                return false;
            }
            const from = r.amount || 0;
            const to = Math.max(0, Math.round(Number(toAmount) || 0));
            if (to === from) return false;
            const counted = type === 'bill' || !r.status || r.status === 'confirmed';
            const delta = !counted ? 0 : type === 'bill' ? to - from : from - to;
            const o = s0.supplierOutletBook.find((x) => x.id === r.outletId);
            const left = Math.max(0, (o?.outstanding || 0) + delta);
            const name = s0.sup_profile?.name || 'Rahman Medicine';
            const what = type === 'pay' ? `${fmtDate(r.at)}-এর টাকার রসিদ` : `বিল ${id}`;
            const text = to ? `${name}: আগের ${what} ভুল ছিল — ${taka(from)} নয়, ${taka(to)}। এখন বাকি ${taka(left)}। দুঃখিত।` : `${name}: ${what} (${taka(from)}) ভুল লেখা হয়েছিল — বাতিল করা হলো। এখন বাকি ${taka(left)}। দুঃখিত।`;
            const fix = { at: now(), by, from, to, reason: reason || '' };
            setState((s) => ({
                ...s,
                [key]: s[key].map((x) => (x.id === id ? { ...x, amount: to, fixes: [fix, ...(x.fixes || [])], ...(to ? {} : type === 'pay' ? { status: 'void' } : { void: true }) } : x)),
                supplierOutletBook: delta ? s.supplierOutletBook.map((x) => (x.id === r.outletId ? { ...x, outstanding: left } : x)) : s.supplierOutletBook,
                ...(o?.phone ? { sup_smsOut: [{ id: nextId('SMS'), at: now(), to: o.name, phone: o.phone, text, ref: id }, ...(s.sup_smsOut || [])] } : {}),
            }));
            notify(to ? `${taka(from)} → ${taka(to)} ঠিক করা হলো — বাকি এখন ${taka(left)}${o?.phone ? ', ফার্মেসিকে SMS গেছে' : ''}` : `বাতিল করা হলো — বাকি এখন ${taka(left)}${o?.phone ? ', ফার্মেসিকে SMS গেছে' : ''}`);
            return true;
        },

        /**
         * A cheque written with the collection form: ok → "জমা হয়েছে" (cleared — now it is money: off-app shop's due falls,
         * status confirmed; app shop still answers "ঠিক আছে" as usual) · !ok → "ফেরত এসেছে" (bounced: status 'bounced',
         * the due stays / comes back, PayHabit counts it). Off-app shop gets one SMS either way.
         * POST /supplier/collections/{id}/cheque { result: cleared|bounced }.
         */
        sup_chequeResult: (colId, ok) => {
            const s0 = getState();
            const c = (s0.sup_collections || []).find((x) => x.id === colId);
            if (!c?.cheque || c.cheque.state !== 'pending') return;
            const shared = c.outletId === OUR_OUTLET;
            const o = s0.supplierOutletBook.find((x) => x.id === c.outletId);
            // already counted (app shop said "ঠিক আছে" before the bank answered) → a bounce puts the due back on both books
            const counted = c.status === 'confirmed';
            const delta = ok ? (shared ? 0 : -c.amount) : counted ? c.amount : 0;
            const left = Math.max(0, (o?.outstanding || 0) + delta);
            const from = s0.sup_profile?.name || 'Rahman Medicine';
            const text = ok ? `${from}: চেক ${c.cheque.no} (${taka(c.amount)}) জমা হয়েছে, ধন্যবাদ। এখন বাকি ${taka(left)}।` : `${from}: চেক ${c.cheque.no} (${taka(c.amount)}) ব্যাংক থেকে ফেরত এসেছে — বাকি ${taka(left)} রয়ে গেছে। নগদ / bKash-এ দিন।`;
            setState((s) => ({
                ...s,
                sup_collections: s.sup_collections.map((x) => (x.id === colId ? { ...x, cheque: { ...x.cheque, state: ok ? 'cleared' : 'bounced', doneAt: now() }, status: ok ? (shared ? x.status : 'confirmed') : 'bounced' } : x)),
                supplierOutletBook: delta ? s.supplierOutletBook.map((x) => (x.id === c.outletId ? { ...x, outstanding: left } : x)) : s.supplierOutletBook,
                ...(shared && counted && !ok ? { suppliers: (s.suppliers || []).map((sp) => (sp.id === ME ? { ...sp, due: Math.round(((sp.due || 0) + c.amount) * 100) / 100 } : sp)) } : {}),
                ...(shared ? {} : { sup_smsOut: [{ id: nextId('SMS'), at: now(), to: o?.name, phone: o?.phone, text, ref: colId }, ...(s.sup_smsOut || [])] }),
            }));
            notify(ok ? `চেক ${c.cheque.no} জমা হয়েছে — ${taka(c.amount)} আদায়ে উঠল` : `চেক ${c.cheque.no} ফেরত — ${o?.name || 'দোকান'}-এর বাকি ${taka(left)}`, ok ? 'success' : 'error');
        },

        /** Pharmacy answers an MR order (app shop): ঠিক আছে → normal order · না → cancelled. */
        pc_answerMrOrder: (poId, ok) => {
            setState((s) => ({ ...s, purchaseOrders: s.purchaseOrders.map((p) => (p.id === poId ? { ...p, status: ok ? 'ordered' : 'cancelled', answeredAt: now() } : p)) }));
            notify(ok ? 'অর্ডার নিশ্চিত — সাপ্লায়ার মাল পাঠাবে' : 'অর্ডার বাতিল — সাপ্লায়ার জানতে পেরেছে', ok ? 'success' : 'error');
        },

        /** MR hands today's cash to the office. expected = what the books say they collected. */
        sup_handover: ({ by, expected, amount, note = '' }) => {
            const id = nextId('HND');
            setState((s) => ({ ...s, sup_handovers: [{ id, at: now(), by, expected, amount, note }, ...s.sup_handovers] }));
            const diff = Math.round(amount - expected);
            notify(diff === 0 ? `${by}-এর ৳${amount} জমা নেওয়া হলো — হিসাব মিলেছে` : `${by}-এর ৳${amount} জমা — ${diff < 0 ? `৳${-diff} কম` : `৳${diff} বেশি`} (${note || 'কারণ লেখা নেই'})`, diff === 0 ? 'success' : 'error');
        },

        /** Small stock fix (count / damage / expired) with a reason. */
        sup_adjustStock: (batchId, delta, reason) => {
            const adjId = nextId('SADJ');
            const cnId = nextId('CN-G');
            // Expired / damaged in the godown → the company owes us for it: goes straight onto that company's claim list.
            const claimable = delta < 0 && /মেয়াদ|ভাঙা|নষ্ট/.test(reason);
            setState((s) => {
                const b = s.sup_stock.find((x) => x.id === batchId);
                if (!b) return s;
                const m = med(b.medicineId);
                const amount = Math.round(-delta * b.cost * 100) / 100;
                return {
                    ...s,
                    sup_stock: s.sup_stock.map((x) => (x.id === batchId ? { ...x, qty: Math.max(0, x.qty + delta) } : x)),
                    sup_stockMoves: [{ id: adjId, at: now(), medicineId: b.medicineId, batch: b.batch, qty: delta, type: 'adjust', ref: reason }, ...s.sup_stockMoves],
                    ...(claimable && amount > 0
                        ? { sup_creditNotes: [{ id: cnId, ref: `${b.batch} · ${reason}`, pharmacy: 'নিজের গুদাম', amount, kind: /মেয়াদ/.test(reason) ? 'expiry' : 'damage', at: now(), medicineId: b.medicineId, company: m?.company || null, own: true }, ...(s.sup_creditNotes || [])] }
                        : {}),
                };
            });
            notify(claimable ? `স্টক ঠিক করা হয়েছে — "কোম্পানির হিসাব"-এ দাবির লিস্টে উঠেছে` : 'স্টক ঠিক করা হয়েছে');
        },
    }),
};

/** Collection-row fields from the shared form: mobile-money TrxID, or a cheque (pending until the bank answers). */
function payRowExtra(method, extra = {}) {
    if (method === 'Cheque' && extra.cheque) return { cheque: { ...extra.cheque, state: 'pending' } };
    return extra.trx ? { trx: String(extra.trx).trim() } : {};
}

/** Shared by take-order (deliver now) and Orders dispatch for shops not on the app. */
function supDeliverOffApp({ setState, getState, notify, nextId }, po, lines, paid, method, by, deliveryBy = null, payExtra = {}, memoVia = null) {
    if (!po) return;
    const poId = po.id;
    const outlet = getState().supplierOutletBook.find((o) => o.id === po.outletId);
    // what really leaves the godown now, and what waits ("পরে দেব") — worked out once from the stock as it is
    const s0 = getState();
    const sent0 = takeStock(s0.sup_stock, lines || po.lines, poId).lines;
    if (!sent0.length) {
        notify('গুদামে এই অর্ডারের কিছুই নেই — অর্ডার "নতুন"-এ থাকল; কোম্পানি থেকে মাল তুললে পাঠান', 'error');
        return;
    }
    const rest = restOf(lines || po.lines, sent0);
    const boId = rest.length ? nextId('PO') : null;
    const later = rest.length ? ` পরে দেব: ${restText(rest)}।` : '';
    const ids = { inv: nextId('SI'), col: nextId('COL'), sms: nextId('SMS') };
    const extra = payRowExtra(method, payExtra);
    // not said (Orders "পাঠান") → the shop's saved choice from "অর্ডার নিন"
    const wa = (memoVia ?? outlet?.memoVia) === 'whatsapp' && outlet?.phone;
    if (wa) {
        // the same memo text the SMS would carry
        const total = Math.round(sent0.reduce((a, l) => a + l.qty * (l.rate || 0), 0));
        const pay = extra.cheque ? 0 : Math.min(Number(paid) || 0, total);
        openWhatsApp(outlet.phone, memoSms(s0, outlet, sent0, total, pay, later) + (extra.cheque ? ` চেক ${extra.cheque.no} (${taka(Math.min(Number(paid) || 0, total))}) পেয়েছি — জমা হলে বাকি কমবে।` : ''));
    }
    setState((s) => {
        const taken = takeStock(s.sup_stock, lines || po.lines, poId);
        // a memo is in whole taka (free goods spread over the rate leave paisa on the lines — not on the bill / due)
        const total = Math.round(taken.lines.reduce((a, l) => a + l.qty * (l.rate || 0), 0));
        const given = Math.min(Number(paid) || 0, total);
        // a cheque is not money yet: the bill stays fully due, the cheque row waits for "জমা হয়েছে"
        const pay = extra.cheque ? 0 : given;
        const o = s.supplierOutletBook.find((x) => x.id === po.outletId);
        return {
            ...s,
            sup_stock: taken.stock,
            sup_stockMoves: [...taken.moves, ...s.sup_stockMoves],
            // With a delivery person the memo goes with the van (route sheet ticks it delivered); otherwise handed over now.
            purchaseOrders: [
                ...(boId ? [waitPo(po, rest, boId)] : []),
                ...s.purchaseOrders.map((p) => (p.id === poId ? { ...p, status: 'received', dispatchedAt: now(), receivedAt: now(), memo: true, deliveryBy: deliveryBy || by, deliveredAt: deliveryBy ? null : now(), lines: taken.lines.map((l) => ({ ...l, accepted: l.qty })), ...(boId ? { backorderId: boId } : {}) } : p)),
            ],
            sup_invoices: [{ id: ids.inv, outletId: po.outletId, pharmacy: o?.name, amount: total, paid: pay, at: now(), poId, memo: true }, ...s.sup_invoices],
            sup_collections: given > 0 ? [{ id: ids.col, outletId: po.outletId, pharmacy: o?.name, amount: given, method, by, at: now(), ref: ids.inv, ...extra, ...(extra.cheque ? { status: 'pending' } : {}) }, ...s.sup_collections] : s.sup_collections,
            supplierOutletBook: s.supplierOutletBook.map((x) => (x.id === po.outletId ? { ...x, outstanding: (x.outstanding || 0) + total - pay, lastOrder: now().slice(0, 10) } : x)),
            sup_smsOut: wa ? s.sup_smsOut : [{ id: ids.sms, at: now(), to: o?.name, phone: o?.phone, text: memoSms(s, o || {}, taken.lines, total, pay, later) + (extra.cheque ? ` চেক ${extra.cheque.no} (${taka(given)}) পেয়েছি — জমা হলে বাকি কমবে।` : '') }, ...(s.sup_smsOut || [])],
        };
    });
    notify(`${wa ? `মেমো ${ids.inv} — বাকি খাতায় উঠেছে; WhatsApp খুলেছে, পাঠান চাপুন (ফ্রি)` : `মেমো ${ids.inv} — ${outlet?.name}-কে SMS গেছে, বাকি খাতায় উঠেছে`}${boId ? ` · গুদামে ছিল না (${restText(rest)}) — "পরে দেব" ${boId}-এ খোলা` : ''}`);
    return true;
}
