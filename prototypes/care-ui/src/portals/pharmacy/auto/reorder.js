// Auto reorder — the owner never types a reorder level.
// level  = how much stock must be on the shelf when we order = daily sale × (supplier delivery days + safety days)
// order  = enough for `cover` days after delivery − stock now + what waiting customers asked for, in the buying unit
// daily  = weighted moving average (0.6 × last 7 days + 0.4 × last 28 days) from F_engine.demand(), which already
//          carries seasons (monsoon fever, winter allergy …). Upcoming Eid / Ramadan uplift is a backend rule (see docs).
// ONE "what to buy" for the whole pharmacy (owner 2026-11-19: one calculation per job) — buyNeed(): the buy list's
// suggestions, the home tile, Stock → অর্ডার দরকার, Reports → পূর্বাভাস and the AI all read it. "Already going"
// (in the buy list / a sent card / an open order) is ONE check: inProgress() in mock/slices/orderDeal.js.
// Real build: nightly job `RecalcReorderLevels` per tenant + outlet; GET /api/v1/pharmacy/buy-need.

import { demand, forecast } from '../F_engine';
import { unitBase } from '../../../lib/format';
import { inProgress, supplierRuleOf } from '../../../mock/slices/orderDeal';
import { limitOf, ownLimit } from '../../../mock/slices/restock';
import { fmtQty } from '../../../lib/format';
import { neverEntered } from './neverEntered';

/**
 * Who asked — ONE rule for শর্ট লিস্ট, অর্ডার দিন and মাল কেনা (same as net_recordDemand): a named person = a customer;
 * Walk-in / "—" / empty = written for the shop (শর্ট লিস্ট); 'auto' = the app itself. A request may hold several asks.
 */
export const namedAsk = (a) => !!a.customer && !['Walk-in', '—', ''].includes(a.customer);
export const askSrc = (a) => a.src || (namedAsk(a) ? 'customer' : 'shop');
export const asksOf = (r) => (r.events?.length ? r.events : [r]);

export const SAFETY_DAYS = 4;
export const COVER_DAYS = 12;

/** Delivery days for the supplier who normally brings this company's medicine. */
export const leadDaysOf = (supplier) => (supplier?.sameDay ? 1 : 2);

/** Usual supplier for a medicine: preferred one for its company, else any for the company, else the first. */
export function supplierFor(st, m) {
    const sp = (st.suppliers || []).filter((s) => s.kind !== 'shop');
    // the owner's rule first (same one অর্ডার দিন uses) — "নিজে কিনব" = no supplier (callers skip a null supplier)
    const rule = supplierRuleOf(st, m);
    if (rule === 'self') return null;
    if (rule != null) return sp.find((s) => s.id === rule) || sp[0];
    return sp.find((s) => s.preferred && s.companies?.includes(m.company)) || sp.find((s) => s.companies?.includes(m.company)) || sp[0];
}

/** { [medicineId]: { daily, lead, safety, level, at } } for every medicine with sales. */
export function autoReorderLevels(st) {
    const dem = demand(st);
    const out = {};
    for (const m of st.medicines || []) {
        const daily = dem[m.id]?.daily || 0;
        if (daily <= 0) continue;
        const lead = leadDaysOf(supplierFor(st, m));
        out[m.id] = { daily: Math.round(daily * 10) / 10, lead, safety: SAFETY_DAYS, level: Math.max(1, Math.ceil(daily * (lead + SAFETY_DAYS))), at: new Date().toLocaleDateString('en-CA') };
    }
    return out;
}

const bnD = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

/**
 * What to buy now — one list, sorted by what runs out first. A medicine is on it when
 *   • it sells: stock will not last the supplier's delivery days + SAFETY_DAYS safety days → buy enough for delivery + COVER_DAYS days;
 *   • it has no sales yet but a reorder level: stock is at / below it → buy up to twice the level;
 *   • a customer is waiting for it (always added on top).
 * Never twice: a medicine already in the buy list, in a sent card or on an open order is left out (inProgress).
 * → [{ medicineId, name, unit, qty, why, supplierId, supplier, lead, daysLeft, rate, waiting }]
 */
export function buyNeed(st) {
    const going = inProgress(st);
    const fc = new Map(forecast(st, { cover: COVER_DAYS, lead: 0 }).map((f) => [f.m.id, f]));
    const out = [];
    for (const m of st.medicines || []) {
        if (m.archived || going.has(m.id)) continue;
        const f = fc.get(m.id);
        const have = f ? f.qty : st.stockOf ? st.stockOf(m.id) : 0;
        const daily = f?.daily || 0;
        if (m.nonMedicine && !daily) continue;
        const reqs = (st.requests || []).filter((r) => r.medicineId === m.id && ['requested', 'planned'].includes(r.status));
        const waiting = reqs.reduce((a, r) => a + r.qty * unitBase(m, r.unit), 0);
        // never counted yet (new shop on "গুনে বিক্রি", no batch ever): stock is UNKNOWN, not empty — no "শেষ হয়ে গেছে, কিনুন"
        // for 55 medicines that may be on the shelf. Only a customer's ask puts it on the list.
        if (!waiting && neverEntered(st, m.id)) continue;
        const sp = supplierFor(st, m);
        const lead = leadDaysOf(sp);
        let needBase = 0;
        let why = '';
        let daysLeft = 99;
        if (daily > 0) {
            daysLeft = f.daysLeft;
            if (daysLeft <= lead + SAFETY_DAYS) {
                needBase = daily * (lead + COVER_DAYS) - have;
                why = have <= 0 ? 'শেষ হয়ে গেছে' : `${bnD(Math.max(0, Math.floor(daysLeft)))} দিনে শেষ হবে`;
            }
        } else if (limitOf(st, m) && have <= limitOf(st, m)) {
            daysLeft = have <= 0 ? 0 : 50;
            needBase = limitOf(st, m) * 2 - have;
            why = have <= 0 ? 'শেষ হয়ে গেছে' : 'প্রায় শেষ';
        }
        // the owner's own limit (অটো অর্ডার → ওষুধ ধরে) always counts, even when the sales speed says "still enough"
        if (ownLimit(st, m) && have <= limitOf(st, m)) {
            const lim = limitOf(st, m);
            if (needBase <= 0) needBase = lim * 2 - have;
            daysLeft = Math.min(daysLeft, have <= 0 ? 0 : 50);
            why = have <= 0 ? 'শেষ হয়ে গেছে' : `সীমা ${fmtQty(lim, m.pack)}, আছে ${fmtQty(have, m.pack)}`;
        }
        if (waiting) {
            needBase = Math.max(0, needBase) + waiting;
            // a customer's ask names them; a staff note on the শর্ট লিস্ট (no customer) just says it is written there
            const asker = reqs.flatMap(asksOf).find((a) => askSrc(a) === 'customer');
            const who = asker ? asker.customer : null;
            const said = who ? `${who} চেয়েছেন` : 'শর্ট লিস্টে আছে';
            why = why ? `${why} · ${said}` : said;
        }
        if (needBase <= 0) continue;
        const stockWhy = why.split(' · ').find((w) => w && !w.includes('চেয়েছেন') && w !== 'শর্ট লিস্টে আছে') || '';
        const noted = reqs.flatMap(asksOf).some((a) => askSrc(a) === 'shop');
        const buy = m.pack[0];
        const qty = Math.max(1, Math.ceil(needBase / buy.base));
        const rate = Math.round((f?.best?.rate || m.cost) * buy.base);
        out.push({ medicineId: m.id, name: m.brand, unit: buy.unit, qty, why, supplierId: sp?.id, supplier: sp, lead, daysLeft, rate, amount: qty * rate, waiting, stockWhy, noted });
    }
    return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** buyNeed grouped by the usual supplier (home tile: "N জন সাপ্লায়ার"). */
export function todayOrder(st) {
    const groups = {};
    for (const l of buyNeed(st)) {
        if (!l.supplier) continue;
        (groups[l.supplierId] ||= { supplier: l.supplier, lead: l.lead, lines: [] }).lines.push(l);
    }
    return Object.values(groups)
        .map((g) => ({ ...g, total: g.lines.reduce((a, l) => a + l.amount, 0) }))
        .sort((a, b) => b.lines.length - a.lines.length);
}
