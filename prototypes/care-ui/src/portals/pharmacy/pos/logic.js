// POS v2 — pure helpers (no React): pricing, payment maths, units, dose → quantity, fast movers, scan feedback.
// Screens: Pos.jsx and the pos/* parts. Store actions stay in the slices; nothing here writes state.

import { unitBase, daysUntil, isToday, bnNum } from '../../../lib/format';
import { paidBy } from '../../../mock/slices/pharmacySales';
import { pharmacyTotalOf } from '../../../lib/saleParts';

// bnNum / unitName / humanStock now live in lib/format.js (shared page kit); re-exported here for old imports.
export { bnNum, unitName, humanStock } from '../../../lib/format';

export const round2 = (n) => Math.round(n * 100) / 100;

/** MRP of the stock that goes out next (the picked batch, else FEFO-first sellable) — after a company price change old
 *  stock shows and sells at its old printed price; same rule as the cart (Pos.jsx mrpOf). */
export function shelfMrp(batches, med, batch = null) {
    if (!med) return 0;
    const today = new Date(new Date().toDateString());
    const pool = (batches || []).filter((b) => b.medicineId === med.id && b.qty > 0 && !b.hold && new Date(b.expiry) >= today);
    const b = (batch && pool.find((x) => x.batch === batch)) || pool.sort((a, c) => a.expiry.localeCompare(c.expiry))[0];
    return b?.mrp ?? med.mrp;
}
const BN = '০১২৩৪৫৬৭৮৯';

/* ---------------- units ---------------- */

/** Preferred POS unit of a medicine (pharmacy sets `posUnit`; default Strip when sellable, e.g. Napa → Strip). */
export const prefUnit = (med) => {
    if (med.posUnit && med.sell.includes(med.posUnit)) return med.posUnit;
    if (med.sell.includes('Strip')) return 'Strip';
    const units = med.pack.map((p) => p.unit).filter((u) => med.sell.includes(u));
    return units[units.length - 1] || med.sell[0]; // smallest sellable (Sachet, Bottle)
};

/** Sellable units, biggest first (Box, Strip, Tablet) — Alt+1/2/3 map to this order. */
export const sellUnits = (med) => med.pack.filter((p) => med.sell.includes(p.unit)).map((p) => p.unit);

/** Base quantity → sellable lines, biggest unit first: 15 Tablet → [1 Strip, 5 Tablet]. */
export function splitToUnits(med, baseQty) {
    const units = med.pack.filter((p) => med.sell.includes(p.unit)).sort((a, b) => b.base - a.base);
    if (!units.length || baseQty <= 0) return [];
    let rest = Math.round(baseQty);
    const out = [];
    for (const p of units) {
        const n = Math.floor(rest / p.base);
        if (n > 0) {
            out.push({ unit: p.unit, qty: n });
            rest -= n * p.base;
        }
    }
    if (rest > 0) {
        const last = units[units.length - 1];
        const ex = out.find((o) => o.unit === last.unit);
        const add = Math.ceil(rest / last.base);
        if (ex) ex.qty += add;
        else out.push({ unit: last.unit, qty: add });
    }
    return out;
}

/** "1+0+1" → 2 per day. Accepts 1-1-1, 1x3, "3 বার". */
export function perDayOf(dose) {
    const s = String(dose || '').replace(/[০-৯]/g, (d) => BN.indexOf(d));
    if (/\+|-/.test(s)) return s.split(/[+-]/).reduce((a, x) => a + (parseFloat(x) || 0), 0);
    const m = s.match(/(\d+)\s*[x×*]\s*(\d+)/);
    if (m) return Number(m[1]) * Number(m[2]);
    return parseFloat(s) || 1;
}

/** `3*napa`, `3 x napa`, `3×napa` → { qty: 3, term: 'napa' }. */
export function parseQuery(q) {
    const m = String(q || '').match(/^\s*(\d{1,4})\s*[*x×]\s*(.+)$/i);
    return m ? { qty: Math.max(1, parseInt(m[1], 10)), term: m[2].trim() } : { qty: null, term: String(q || '').trim() };
}

/* ---------------- cart from other screens ---------------- */

/** Draft lines (Rx, held, quotation, AI Care) → cart lines; unknown units are converted, same key merged. */
export function toCart(lines, medicineById, { smartSplit = false } = {}) {
    const out = [];
    const push = (med, unit, qty, extra) => {
        const key = `${med.id}-${unit}`;
        const ex = out.find((x) => x.key === key);
        if (ex) ex.qty += qty;
        else out.push({ key, medicineId: med.id, unit, qty, ...extra });
    };
    for (const l of lines || []) {
        const med = medicineById(l.medicineId);
        if (!med) continue;
        let unit = l.unit;
        let qty = Math.max(1, l.qty || 1);
        const base = qty * unitBase(med, unit);
        const extra = l.subFor ? { subFor: l.subFor } : {};
        if (smartSplit && unit === med.pack[med.pack.length - 1].unit) {
            splitToUnits(med, base).forEach((p) => push(med, p.unit, p.qty, extra));
            continue;
        }
        if (!med.sell.includes(unit)) {
            const baseU = med.pack[med.pack.length - 1].unit;
            const target = med.sell.includes(baseU) ? baseU : med.sell[0];
            qty = Math.max(1, Math.ceil(base / unitBase(med, target)));
            unit = target;
        }
        push(med, unit, qty, extra);
    }
    return out;
}

/* ---------------- pricing ---------------- */

/**
 * Line `discPct` = per-line discount; line `price` = overridden unit price (≤ MRP, needs permission).
 * unlocked = discount above each item's safe max was approved (applied pro-rata instead).
 */
// mrpOf(line, med) → MRP per base unit for this line (the batch that will be sold — its printed price); default catalog MRP.
export function priceCart(cart, medicineById, discount, unlocked = false, tax = null, mrpOf = null) {
    const lines = cart
        .map((l) => {
            const med = medicineById(l.medicineId);
            if (!med) return null;
            const baseQty = l.qty * unitBase(med, l.unit);
            const mrp = (mrpOf && mrpOf(l, med)) || med.mrp;
            const gross = baseQty * mrp;
            const itemDisc = l.price != null ? Math.max(0, gross - l.qty * l.price) : (gross * (l.discPct || 0)) / 100;
            const itemPct = gross ? (itemDisc / gross) * 100 : 0;
            const headroomPct = Math.max(0, med.maxDisc - itemPct);
            return { ...l, med, baseQty, gross, itemDisc, headroomPct, cost: baseQty * med.cost, mrp, mrpDiffers: Math.abs(mrp - med.mrp) > 0.0001 };
        })
        .filter(Boolean);
    const gross = lines.reduce((a, l) => a + l.gross, 0);
    const afterItem = gross - lines.reduce((a, l) => a + l.itemDisc, 0);
    const maxCartDisc = lines.reduce((a, l) => a + (l.gross * l.headroomPct) / 100, 0);

    let requested = 0;
    if (discount.mode === 'pct') requested = (afterItem * (discount.value || 0)) / 100;
    else if (discount.mode === 'amt') requested = discount.value || 0;
    else requested = Math.max(0, afterItem - (discount.value || afterItem));
    requested = Math.min(requested, afterItem);

    if (unlocked) {
        lines.forEach((l) => (l.cartDisc = afterItem ? (requested * (l.gross - l.itemDisc)) / afterItem : 0));
    } else if (discount.mode === 'pct') {
        lines.forEach((l) => (l.cartDisc = (l.gross * Math.min(discount.value || 0, l.headroomPct)) / 100));
    } else {
        const f = maxCartDisc ? Math.min(1, requested / maxCartDisc) : 0;
        lines.forEach((l) => (l.cartDisc = ((l.gross * l.headroomPct) / 100) * f));
    }
    lines.forEach((l) => (l.net = l.gross - l.itemDisc - l.cartDisc));
    const cartDisc = lines.reduce((a, l) => a + l.cartDisc, 0);
    const totalDisc = gross - afterItem + cartDisc;
    // সেটিং → ভ্যাট: inclusive (MRP already has it) → only shown/split out; exclusive → added on top of the bill.
    // VAT is never the shop's income, so it is taken out of profit either way.
    const net0 = round2(gross - totalDisc);
    const pct = tax?.vatEnabled ? Number(tax.vatPct) || 0 : 0;
    const vat = pct ? round2(tax.inclusive ? (net0 * pct) / (100 + pct) : (net0 * pct) / 100) : 0;
    const payable = pct && !tax.inclusive ? round2(net0 + vat) : net0;
    const cost = lines.reduce((a, l) => a + l.cost, 0);
    return {
        lines,
        gross,
        totalDisc,
        payable,
        vat,
        vatPct: pct,
        vatInclusive: !!tax?.inclusive,
        effectivePct: gross ? (totalDisc / gross) * 100 : 0,
        requestedPct: gross ? ((gross - afterItem + requested) / gross) * 100 : 0,
        profit: payable - vat - cost,
        capped: requested - cartDisc > 0.5,
        belowCost: lines.some((l) => l.net < l.cost - 0.01),
    };
}

/* ---------------- payment ---------------- */

/** received: null = pre-filled with the exact payable (Enter completes); a string = what the cashier typed. */
export const newPay = (method = 'Cash') => ({ method, received: null, split: [{ method: 'Cash', amount: '' }, { method: 'bKash', amount: '' }], creditOk: false });

/**
 * Everything the Pay button needs to know. `payable` is after exchange credit.
 * blockers = reasons the sale cannot finish yet (shown under the button).
 */
export function calcPayment({ total, credit, pay, customer, allowDue }) {
    const payable = Math.max(0, round2(total - credit));
    const extraCredit = Math.max(0, credit - total);
    const isDue = pay.method === 'Due';
    const isSplit = pay.method === 'Split';
    const splitSum = pay.split.reduce((a, p) => a + (parseFloat(p.amount) || 0), 0);
    const tendered = isDue ? 0 : isSplit ? splitSum : pay.received == null || pay.received === '' ? payable : parseFloat(pay.received) || 0;
    const got = Math.min(tendered, payable);
    const change = round2(Math.max(0, tendered - payable) + extraCredit);
    const dueLeft = round2(Math.max(0, payable - tendered));
    const walkIn = !customer || customer.id === 0;
    const projected = (customer?.due || 0) + dueLeft;
    const overLimit = !walkIn && dueLeft > 0.009 && projected > (customer.limit || 0) + 0.009;
    const splitCashLess = isSplit && splitSum > payable && !pay.split.some((p) => p.method === 'Cash' && parseFloat(p.amount) >= splitSum - payable);
    const blockers = [
        walkIn && dueLeft > 0.009 && 'walkin_due',
        !allowDue && dueLeft > 0.009 && 'due_off',
        overLimit && !pay.creditOk && 'credit_limit',
        splitCashLess && 'split_cash',
        isSplit && splitSum <= 0 && payable > 0 && 'split_empty',
    ].filter(Boolean);
    let rows;
    if (isSplit) {
        let over = Math.max(0, splitSum - payable);
        rows = pay.split
            .filter((p) => parseFloat(p.amount) > 0)
            .map((p) => {
                const amount = parseFloat(p.amount);
                if (p.method === 'Cash' && over > 0) {
                    const cut = Math.min(over, amount);
                    over -= cut;
                    return { method: p.method, amount: amount - cut };
                }
                return { method: p.method, amount };
            });
    }
    return { payable, tendered, got, change, dueLeft, walkIn, projected, overLimit, splitSum, splitCashLess, blockers, ok: !blockers.length, rows, method: isSplit ? 'Split' : pay.method };
}

export const BLOCKER_TEXT = {
    walkin_due: ['বাকি কার নামে? চেপে কাস্টমার বাছুন — সাধারণ কাস্টমারের বাকি হয় না', 'Whose due? Tap to pick a customer — no due on walk-in'],
    due_off: ['সেটিং-এ বাকি বিক্রি বন্ধ — পুরো টাকা নিন', 'Due sales are off in Settings'],
    credit_limit: ['বাকির সীমা পার — অনুমোদন দিন', 'Credit limit exceeded — approve first'],
    split_cash: ['বেশি টাকা শুধু নগদ অংশ থেকে ফেরত দেওয়া যায়', 'Change only from the Cash part'],
    split_empty: ['ভাগে টাকার পরিমাণ লিখুন', 'Enter split amounts'],
};

/** Quick cash buttons: exact, then 100 / 500 / 1000 (only those ≥ payable, plus the next round note). */
export function quickCash(payable) {
    const notes = [100, 500, 1000].filter((v) => v > payable + 0.009);
    const next = Math.ceil(payable / 50) * 50;
    const extra = next > payable + 0.009 && !notes.includes(next) && next < (notes[0] || Infinity) ? [next] : [];
    return [...extra, ...notes].slice(0, 3);
}

/* ---------------- stock / batches ---------------- */

/** FEFO plan for `baseQty` after skipping `skip` units already taken by earlier lines (display only — completeSale deducts). */
export function fefoPlan(batches, medicineId, baseQty, skip = 0) {
    const pool = batches.filter((b) => b.medicineId === medicineId && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold).sort((a, b) => a.expiry.localeCompare(b.expiry));
    let s = skip;
    let need = baseQty;
    const out = [];
    for (const b of pool) {
        let left = b.qty;
        if (s > 0) {
            const t = Math.min(s, left);
            s -= t;
            left -= t;
        }
        if (left <= 0 || need <= 0) continue;
        const take = Math.min(left, need);
        need -= take;
        out.push({ batch: b.batch, expiry: b.expiry, take, days: daysUntil(b.expiry) });
    }
    return out;
}

/** medicineId → days until its nearest sellable batch expires (for "মেয়াদ কাছে" badges). */
export function nearestExpiry(batches) {
    const out = {};
    for (const b of batches || []) {
        if (b.qty <= 0) continue;
        const d = daysUntil(b.expiry);
        if (d < 0) continue;
        if (out[b.medicineId] == null || d < out[b.medicineId]) out[b.medicineId] = d;
    }
    return out;
}

// Brands counter staff mix up although the first word differs (sound / look alike). Same first word ("Napa 500" /
// "Napa Extra", "Seclo 20" / "Seclo 40") is caught without a list. Real build: a server-side LASA list per country.
const CONFUSABLE = [['seclo', 'sergel']];
const firstWord = (brand) => String(brand || '').trim().split(/\s+/)[0].toLowerCase();

/**
 * Look-alike guard: the picked medicine came from a fuzzy search (the typed text is not exactly its brand) and the
 * catalog has another one with the same first word, or a known confusable pair. Returns the others (max 2).
 */
// A look-alike the counter already confirmed today is not asked again (Napa is the most common sale — one check a
// day, not one per bill). Memory only: a reload / new day asks once more.
const alikeOkToday = { day: '', ids: new Set() };
const todayKey0 = () => new Date().toDateString();
export function confirmLookAlike(medId) {
    if (alikeOkToday.day !== todayKey0()) Object.assign(alikeOkToday, { day: todayKey0(), ids: new Set() });
    alikeOkToday.ids.add(medId);
}
export function lookAlikes(med, query, medicines = []) {
    const q = String(query || '').trim().toLowerCase();
    if (!q || !med || q === String(med.brand).toLowerCase()) return [];
    if (alikeOkToday.day === todayKey0() && alikeOkToday.ids.has(med.id)) return [];
    const fw = firstWord(med.brand);
    const pair = new Set(CONFUSABLE.filter((p) => p.includes(fw)).flat().filter((w) => w !== fw));
    return medicines.filter((m) => m.id !== med.id && m.brand !== med.brand && (firstWord(m.brand) === fw || pair.has(firstWord(m.brand)))).slice(0, 2);
}

/**
 * Why the "কার্টে যোগ করুন" box must open even in fast mode. avail = sellable base units not yet in the cart.
 * Returns [{ key, tone, bn, en }] — empty = safe to add straight away.
 * opts.fast: fast mode — Rx is asked once at payment, so it does not open the box. Low stock never does (cart line tag).
 * opts.query + opts.medicines: look-alike guard (applies in fast mode too — safety).
 */
export function addReasons(med, unit, qty, avail, expiryDays, opts = {}) {
    const want = qty * unitBase(med, unit);
    const out = [];
    if (med.controlled) out.push({ key: 'controlled', tone: 'red', bn: 'নিয়ন্ত্রিত ওষুধ — প্রেসক্রিপশন ও ফার্মাসিস্টের নিশ্চিতকরণ লাগবে', en: 'Controlled — prescription + pharmacist confirm' });
    else if (med.rx && !opts.fast) out.push({ key: 'rx', tone: 'violet', bn: 'Rx ওষুধ — প্রেসক্রিপশন রেফারেন্স লাগবে', en: 'Rx only — prescription reference needed' });
    if (want > avail) out.push({ key: 'over', tone: 'red', bn: 'চাওয়া পরিমাণ স্টকের চেয়ে বেশি', en: 'More than in stock' });
    // low stock is the owner's job (cart line tag + 'কিনতে হবে'), not a stop at the counter; 8–30 days to expiry is the
    // cart line's 'আগে বিক্রি করুন' tag — only a batch about to expire (≤ 7 days) must be told to the customer now. (2026-11-26)
    if (expiryDays != null && expiryDays <= 7) out.push({ key: 'expiry', tone: 'amber', bn: `সবচেয়ে কাছের ব্যাচের মেয়াদ ${bnNum(expiryDays)} দিনে শেষ — কাস্টমারকে জানান`, en: `Nearest batch expires in ${expiryDays} days` });
    const alike = lookAlikes(med, opts.query, opts.medicines);
    if (alike.length) {
        const names = alike.map((m) => m.brand).join(' / ');
        out.unshift({ key: 'lookalike', tone: 'red', bn: `নামের মতো আরেকটা আছে: ${names} — ঠিকটা বেছে নিন`, en: `Look-alike name: ${names} — pick the right one`, others: alike.map((m) => m.id) });
    }
    return out;
}

/** Shop's top sellers in the last 30 days (by invoices), filled up with the catalog. Controlled drugs never one-tap. */
export function fastMovers(sales, seedLines, medicines, limit = 20) {
    // Last 30 days up to yesterday: today's sales never reshuffle the cards, so staff can tap by habit all day.
    const since = Date.now() - 30 * 864e5;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const score = {};
    for (const s of sales || []) {
        const t = new Date(s.at).getTime();
        if (s.voided || t < since || t >= today.getTime()) continue;
        const lines = s.lines?.length ? s.lines : seedLines?.[s.id] || [];
        new Set(lines.map((l) => l.medicineId)).forEach((id) => (score[id] = (score[id] || 0) + 1));
    }
    return medicines
        .filter((m) => !m.controlled)
        .sort((a, b) => (score[b.id] || 0) - (score[a.id] || 0) || a.id - b.id)
        .slice(0, limit);
}

/** Last invoice of a customer that has line items (for "আগের মতো দিন"). */
export function lastPurchase(sales, seedLines, customerId) {
    if (!customerId) return null;
    const list = (sales || []).filter((s) => s.customerId === customerId && !s.voided).sort((a, b) => b.at.localeCompare(a.at));
    for (const s of list) {
        const lines = s.lines?.length ? s.lines : seedLines?.[s.id] || [];
        if (lines.length) return { sale: s, lines: lines.map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: l.qty ?? l.baseQty })) };
    }
    return null;
}

/** Top strip numbers: today's total, expected cash in drawer since the register opened. */
export function counterSummary(sales, register, expenses) {
    const live = (sales || []).filter((s) => !s.voided);
    const today = live.filter((s) => isToday(s.at)).reduce((a, s) => a + pharmacyTotalOf(s), 0); // doctor fees are not our sale
    let drawer = null;
    if (register && register.status !== 'closed') {
        const since = new Date(register.openedAt || 0);
        const cash = live.filter((s) => new Date(s.at) >= since).reduce((a, s) => a + paidBy(s, 'Cash'), 0);
        const spent = (expenses || []).filter((e) => isToday(e.at)).reduce((a, e) => a + (e.amount || 0), 0);
        drawer = (register.openingCash || 0) + cash + (register.cashIn || 0) - (register.cashOut || 0) - spent;
    }
    return { today, drawer };
}

/* ---------------- tiles ---------------- */

const TONES = {
    Beximco: 'bg-rose-600', Square: 'bg-sky-600', Healthcare: 'bg-violet-600', Renata: 'bg-amber-600', ACME: 'bg-emerald-600',
    Incepta: 'bg-indigo-600', SMC: 'bg-teal-600', ACI: 'bg-orange-600', Radiant: 'bg-slate-600', Eskayef: 'bg-cyan-600', Jayson: 'bg-lime-700',
};
const FALLBACK = ['bg-fuchsia-600', 'bg-blue-600', 'bg-pink-600', 'bg-green-700'];
/** Company → tile colour class (white text on top in light and dark). */
export const brandTone = (company = '') => TONES[company] || FALLBACK[[...company].reduce((a, c) => a + c.charCodeAt(0), 0) % FALLBACK.length];

/** "Napa Extra" → "NE", "Napa 500" → "Na", "Seclo 20" → "Se". */
export function initials(brand = '') {
    const w = brand.split(/\s+/).filter(Boolean);
    if (w[1] && /^[A-Za-z]/.test(w[1])) return (w[0][0] + w[1][0]).toUpperCase();
    return (w[0] || '?').slice(0, 2);
}

/* ---------------- scan feedback ---------------- */

let audio;
/** Short beep + vibrate after a scan (POS settings can switch either off). ok=false → low double buzz. */
export function scanFeedback(prefs = {}, ok = true) {
    try {
        if (prefs.beep !== false) {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            const o = audio.createOscillator();
            const g = audio.createGain();
            o.frequency.value = ok ? 1320 : 220;
            g.gain.value = 0.05;
            o.connect(g);
            g.connect(audio.destination);
            o.start();
            o.stop(audio.currentTime + (ok ? 0.07 : 0.2));
        }
    } catch {
        /* no audio (e.g. blocked autoplay) */
    }
    try {
        if (prefs.vibrate !== false) navigator.vibrate?.(ok ? 35 : [60, 40, 60]);
    } catch {
        /* no vibration API */
    }
}
