// অর্ডার — pharmacy ↔ supplier the easy way (replaces the খাতা page + the MR's visit + bargaining by phone).
// Rules: docs/cross/order-deal.md.
//   ১ কেনার লিস্ট (bl_items)  — what to buy: the app suggests (low stock, customers asked); add by name / voice / photo.
//   ২ পাঠান (dl_send)          — one supplier = one order card (dl_deals). A list for several suppliers splits by supplier.
//   ৩ উত্তর ও দর               — supplier answers each line: রাজি / অন্য দাম / কম আছে / নেই (+ বিকল্প, বোনাস);
//                                pharmacy accepts or bargains (per line −২% / −৫% / own price, or "মোট থেকে ৳ কম");
//                                max 3 rounds. The supplier's own rule ("সর্বনিম্ন দাম" = catalog − floorPct%) may agree by
//                                itself — the pharmacy never sees that floor.
//   ৪ রাজি → অর্ডার (dl_agree) — the agreed card becomes a normal PO (createPO shape); short lines go back to the list.
//                                Dispatch → মাল বুঝে নেওয়া → bill / বাকি stay exactly as before.
// Nothing is ever sent or agreed without a person tapping — except the supplier's own floor rule it switched on.

import { supplierUser as ME } from '../trade';
import { digits, unitBase, localDay, lx } from '../../lib/format';
import { OUR_OUTLET } from '../supplierSync';

const now = () => new Date().toISOString();
const ago = (mins) => new Date(Date.now() - mins * 60000).toISOString();
const r2 = (n) => (n >= 50 ? Math.round(n) : Math.round(n * 2) / 2); // ৳ — whole taka for boxes, half taka for loose
export const MAX_ROUNDS = 3;

export const ANSWER = {
    ok: { label: 'রাজি', tone: 'green' },
    price: { label: 'অন্য দাম', tone: 'amber' },
    short: { label: 'কম আছে', tone: 'amber' },
    none: { label: 'নেই', tone: 'red' },
};
export const DEAL_STATUS = {
    sent: { label: 'সাপ্লায়ারের উত্তরের অপেক্ষায়', tone: 'blue' },
    countered: { label: 'আপনার দর গেছে — উত্তরের অপেক্ষায়', tone: 'blue' },
    answered: { label: 'উত্তর এসেছে — আপনার পালা', tone: 'violet' },
    ordered: { label: 'অর্ডার হয়েছে', tone: 'green' },
    cancelled: { label: 'বাতিল', tone: 'slate' },
};
// the supplier sees the same card from its side
export const DEAL_STATUS_SUP = {
    sent: { label: 'নতুন — আপনার উত্তর দরকার', tone: 'violet' },
    countered: { label: 'দোকান দর কষেছে — আপনার উত্তর দরকার', tone: 'violet' },
    answered: { label: 'উত্তর গেছে — দোকানের অপেক্ষায়', tone: 'blue' },
    ordered: { label: 'অর্ডার হয়েছে', tone: 'green' },
    cancelled: { label: 'বাতিল', tone: 'slate' },
};

const medOf = (st, id) => (st.medicines || []).find((m) => m.id === id);

/** Units a supplier sells this medicine in. Supplier 1 follows its rule (sup_dealRules.loose); others: every pack unit. */
export function unitsFor(st, supplierId, med) {
    if (!med?.pack?.length) return ['Box'];
    const all = med.pack.map((p) => p.unit);
    if (Number(supplierId) !== ME) return all;
    const loose = st.sup_dealRules?.loose || 'strip';
    if (loose === 'none') return [all[0]];
    // "পাতা পর্যন্ত" = no single tablets / capsules cut from a strip. A bottle, sachet, vial or tube IS the loose unit
    // (syrup by the bottle, ORS by the sachet), so those stay.
    if (loose === 'strip') return all.filter((u, i) => i === 0 || !PIECES.has(u) || all.length === 1);
    return all;
}
const PIECES = new Set(['Tablet', 'Capsule']);

/** The supplier's normal price for one unit. Supplier 1: its catalog rate (box) → loose units ÷ + loosePct%. Others: cost. */
export function stdRate(st, supplierId, med, unit) {
    if (!med) return 0;
    if (Number(supplierId) === ME) {
        const c = (st.sup_catalog || []).find((x) => x.medicineId === med.id);
        if (c) {
            const per = c.rate / unitBase(med, c.unit);
            const loose = unit !== c.unit ? 1 + (st.sup_dealRules?.loosePct ?? 2) / 100 : 1;
            return r2(per * unitBase(med, unit) * loose);
        }
    }
    return r2((med.cost || 0) * unitBase(med, unit));
}

/**
 * The supplier's standing discount for this shop on ONE medicine (set by the supplier in "অর্ডার নিন"):
 *   the medicine's own % (medPct) → its company's % (discountByCompany) → the shop's general % (discountPct).
 * → { pct, from: 'med' | 'company' | 'shop' | null }
 */
export function shopPctFor(outlet, med) {
    const own = outlet?.medPct?.[med?.id];
    if (own != null) return { pct: Number(own) || 0, from: 'med' };
    const co = outlet?.discountByCompany?.[med?.company];
    if (co != null) return { pct: Number(co) || 0, from: 'company' };
    const all = Number(outlet?.discountPct) || 0;
    return { pct: all, from: all ? 'shop' : null };
}

/** Live offer of supplier 1 on this medicine for this shop (scheme or % off), or null. */
export function liveOfferFor(st, outletId, medicineId) {
    const today = localDay();
    return (
        (st.sup_deals || []).find((d) => d.status === 'live' && d.medicineId === medicineId && (!d.validTill || d.validTill >= today) && (!d.outletIds?.length || d.outletIds.includes(outletId))) ||
        null
    );
}

/** std price − shop % − a live % offer, rounded the way people say prices (whole taka for a box). */
export function priceAfter(st, supplierId, med, unit, pct = 0, offer = null) {
    const offPct = offer?.kind === 'discount' ? Number(offer.discountPct) || 0 : 0;
    return r2(stdRate(st, supplierId, med, unit) * (1 - pct / 100) * (1 - offPct / 100));
}

/**
 * THE price this pharmacy pays this supplier — the same number the MR's order book shows for the shop
 * (shop discount + live % offer included). Both sides read it, so the shop never sees ৳৯৯ while the MR bills ৳৯৭.
 * Demo: our shop = the supplier's outlet row OUR_OUTLET; other suppliers have no portal here → their normal price.
 */
export function shopRate(st, supplierId, med, unit) {
    if (!med) return 0;
    if (Number(supplierId) !== ME) return stdRate(st, supplierId, med, unit);
    const outlet = (st.supplierOutletBook || []).find((o) => o.id === OUR_OUTLET);
    return priceAfter(st, ME, med, unit, shopPctFor(outlet, med).pct, liveOfferFor(st, OUR_OUTLET, med.id));
}

/** The shop's discount % at supplier 1 for this medicine (0 for others) — for "আপনার দাম · ২% ছাড়". */
export const shopPctAt = (st, supplierId, med) =>
    Number(supplierId) === ME
        ? shopPctFor(
              (st.supplierOutletBook || []).find((o) => o.id === OUR_OUTLET),
              med,
          ).pct
        : 0;

/** Lowest price the supplier's own rule agrees to by itself (never shown to the pharmacy). */
export const floorRate = (st, supplierId, med, unit) => r2(stdRate(st, supplierId, med, unit) * (1 - (st.sup_dealRules?.floorPct ?? 3) / 100));

/** What this pharmacy paid this supplier last time for this medicine + unit (POs, then purchases). */
export function lastRate(st, supplierId, medicineId, unit) {
    for (const p of st.purchaseOrders || []) {
        if (p.supplierId !== Number(supplierId)) continue;
        const l = p.lines.find((x) => x.medicineId === medicineId && x.unit === unit && x.rate);
        if (l) return l.rate;
    }
    return null;
}

/**
 * Does this supplier bring this medicine? Yes when it carries the medicine's company, or the shop has ordered / bought
 * it from them before. Used to filter the buy list by supplier ("Rahman-এর SR এসেছে") and to put the memo supplier's
 * medicines first in the purchase search — never to hide a medicine from a memo (an off-app supplier's list is only
 * what the shop has seen). Real build: supplier_products (connected supplier's catalog) ∪ past purchase lines ∪ companies.
 */
/**
 * WHY a supplier gives this medicine — the shop's "কে দেয়" (owner 2026-11-26: easy to find who supplies which medicine).
 * One rule, strongest first; nothing is typed by the shop:
 *   list    — a supplier on the app keeps its own product list (supplier portal → পণ্যের লিস্ট): there with a rate
 *   out     — on that list but switched "এখন নেই" → not offered as a supplier until it is back
 *   company — the supplier carries the medicine's company (a company SR: every medicine of that company)
 *   bought  — we bought it from them before (memo / order) — how off-app suppliers are learned
 * → { kind, rate?, unit?, company?, at? } or null (not known).
 */
export function supplyReason(st, supplierId, med) {
    if (supplierId == null || !med) return null;
    const sid = Number(supplierId);
    if (sid === ME) {
        const c = (st.sup_catalog || []).find((x) => String(x.medicineId) === String(med.id));
        if (c) return c.available === false ? { kind: 'out' } : { kind: 'list', rate: c.rate, unit: c.unit };
    }
    const sp = (st.suppliers || []).find((s) => s.id === sid);
    if (sp && med.company && (sp.companies || []).includes(med.company)) return { kind: 'company', company: med.company };
    const last = [...(st.purchases || []), ...(st.stk_pastPurchases || []), ...(st.purchaseOrders || [])]
        .filter((p) => p.supplierId === sid && (p.lines || []).some((l) => l.medicineId === med.id))
        .map((p) => p.at)
        .sort()
        .pop();
    return last ? { kind: 'bought', at: last } : null;
}

export function suppliesMed(st, supplierId, med) {
    const r = supplyReason(st, supplierId, med);
    return !!r && r.kind !== 'out';
}

/** Every supplier of ours that gives this medicine (and the one that has it on its list but "এখন নেই"), best first. */
export function suppliersOf(st, med) {
    const rank = { list: 0, company: 1, bought: 2, out: 3 };
    return (st.suppliers || [])
        .filter((s) => !s.archived)
        .map((s) => ({ s, why: supplyReason(st, s.id, med) }))
        .filter((x) => x.why)
        .sort((a, b) => rank[a.why.kind] - rank[b.why.kind] || !!b.s.preferred - !!a.s.preferred);
}

/** Default supplier for a medicine: the one it was last ordered from, else a preferred one carrying the company. */
/**
 * The owner's own "who brings it" choice, ONE place for every page (অর্ডার দিন, স্টক কমলে নিজে, শর্ট লিস্ট, অটো অর্ডারের
 * সময়ের হিসাব): the medicine's own rule (অটো অর্ডার → ওষুধ ধরে) wins, then its company's (নেটওয়ার্ক সেটিং).
 * → number (that supplier) · 'self' (owner buys it himself — no supplier) · undefined (no rule — pages pick the best).
 * Owner 2026-11-28: "Incepta → নিজে কিনব" was set, yet অর্ডার দিন put Rahman on 7 Incepta lines.
 */
export function supplierRuleOf(st, med) {
    if (!med) return undefined;
    const own = st.rs_rules?.[med.id]?.supplierId;
    if (own === 'off') return 'self';
    if (typeof own === 'number' && (st.suppliers || []).some((s) => s.id === own && !s.archived)) return own;
    const co = st.net_settings?.rules?.[med.company]?.supplierId;
    if (co === 'self') return 'self';
    if (typeof co === 'number' && (st.suppliers || []).some((s) => s.id === co && !s.archived)) return co;
    return undefined;
}

export function defaultSupplier(st, med) {
    const rule = supplierRuleOf(st, med);
    if (rule === 'self') return null; // "নিজে কিনব" — the line waits without a supplier ("সাপ্লায়ার পরের ধাপে")
    if (rule != null) return rule;
    const sup = (st.suppliers || []).filter((s) => s.status === 'connected');
    for (const p of st.purchaseOrders || []) if (p.lines.some((l) => l.medicineId === med?.id) && sup.some((s) => s.id === p.supplierId)) return p.supplierId;
    const byCo = sup.filter((s) => (s.companies || []).includes(med?.company));
    return (byCo.find((s) => s.preferred) || byCo[0] || sup.find((s) => s.preferred) || sup[0])?.id ?? null;
}

/**
 * ONE restock at a time per medicine of our shop, whoever starts it (owner 2026-11-16: both sides can start, never
 * twice). The furthest step wins: order (open PO) → card (live order card, from the shop's list or a supplier's
 * offer) → list (in the shop's buy list, not sent). → Map medicineId → { stage, supplierId, by: 'shop'|'supplier', ref }
 * Real build: a unique "open need" per (pharmacy, medicine) — see docs/backend/changes-2026-11-16.md §13.
 */
export function inProgress(st) {
    const m = new Map();
    const put = (id, v) => !m.has(id) && m.set(id, v);
    for (const p of st.purchaseOrders || [])
        if (p.pharmacyId === 'shifa' && ['proposed', 'ordered', 'dispatched'].includes(p.status))
            for (const l of p.lines || []) put(l.medicineId, { stage: 'order', supplierId: p.supplierId, by: p.fromMr ? 'supplier' : 'shop', ref: p.id });
    for (const d of st.dl_deals || [])
        if (['sent', 'countered', 'answered'].includes(d.status))
            for (const l of d.lines) put(l.medicineId, { stage: 'card', supplierId: d.supplierId, by: d.fromRestock ? 'supplier' : 'shop', ref: d.id });
    // asked of every supplier at once ("সবার কাছে দাম চান") and waiting for / holding offers — also "going"
    for (const r of st.supplierRequests || [])
        if (r.pharmacyId === 'shifa' && ['open', 'offered'].includes(r.status))
            for (const l of r.lines || []) put(l.medicineId, { stage: 'card', supplierId: null, by: 'shop', ref: r.id, market: true, offers: r.offers?.length || 0 });
    for (const i of st.bl_items || []) put(i.medicineId, { stage: 'list', supplierId: i.supplierId, by: 'shop' });
    // ordered outside the app (phone / WhatsApp / SR) and marked "ফোনে অর্ডার দিয়েছি" on the request — still "going",
    // so the app's own suggestion never orders it a second time (ChatGPT devil's advocate §4, 2026-11-20)
    for (const r of st.requests || []) if (r.medicineId && r.status === 'ordered' && r.orderedVia === 'phone') put(r.medicineId, { stage: 'order', supplierId: r.supplierId ?? null, by: 'shop', ref: r.id, phone: true });
    return m;
}

/** The shop's words for "already going on" (names the supplier — it is the shop's own data). */
export function progressTextShop(st, p) {
    const name = (st.suppliers || []).find((s) => s.id === p.supplierId)?.name || 'সাপ্লায়ার';
    if (p.stage === 'order') return 'অর্ডারে আছে';
    if (p.market) return p.offers ? `সবার কাছে চাওয়া — ${digits(p.offers)}টা অফার এসেছে, “দরদাম”-এ নিন` : 'সবার কাছে দাম চাওয়া — অফারের অপেক্ষায়';
    if (p.stage === 'card') return p.by === 'supplier' ? `${name}-এর প্রস্তাব এসেছে — “দরদাম”-এ রাজি দিন` : `${name}-কে পাঠানো — উত্তরের অপেক্ষায়`;
    return 'আপনার অর্ডারের লিস্টে আছে — পাঠানো হয়নি';
}

/** The supplier's words — never says which other supplier the shop buys from. */
/** Display only — follows the app language. */
export function progressTextSupplier(p, me) {
    if (p.market) return lx('দোকান সবার কাছে দাম চেয়েছে — “দাম চেয়েছে — অফার দিন”-য় অফার দিন', 'The shop asked everyone for a price — make an offer in “Price asked — make an offer”');
    if (p.supplierId !== me) return lx('দোকান নিজে কিনছে', 'The shop is buying it itself');
    if (p.stage === 'order') return lx('অর্ডারে', 'In an order');
    if (p.stage === 'card') return p.by === 'supplier' ? lx('আপনার প্রস্তাব, রাজির অপেক্ষায়', 'Your offer, waiting for a yes') : lx('দোকান পাঠিয়েছে, উত্তর দিন', 'The shop sent it — reply');
    return lx('দোকানের লিস্টে, আপনাকেই পাঠাবে', "On the shop's list — it will send it to you");
}

/** Money of a card: each line × the price it stands at now (agreed / offered / asked / wanted / normal), minus the order discount. */
export function dealTotal(st, d) {
    const sum = d.lines.reduce((a, l) => {
        if (l.answer === 'none') return a;
        const q = l.answer === 'short' ? l.availQty || 0 : l.qty;
        const rate = l.rate ?? l.ask ?? l.want ?? shopRate(st, d.supplierId, medOf(st, l.medicineId), l.unit);
        return a + q * rate;
    }, 0);
    return Math.max(0, Math.round(sum - (d.discount || 0)));
}

const seedDeals = () => [
    {
        id: 'DL-1',
        at: ago(35),
        updatedAt: ago(35),
        supplierId: ME,
        pharmacyId: 'shifa',
        outletId: 'o1',
        status: 'sent',
        round: 1,
        lines: [
            { medicineId: 3, qty: 3, unit: 'Box', want: null },
            { medicineId: 1, qty: 5, unit: 'Box', want: 98 },
            { medicineId: 6, qty: 10, unit: 'Strip', want: null },
        ],
        history: [{ at: ago(35), by: 'pharmacy', text: 'লিস্ট পাঠানো হয়েছে (৩টা ওষুধ)' }],
    },
    // নমুনা — a finished restock card (docs/cross/order-deal.md §৪খ): Seclo fell to the shop's limit → Rahman offered → the shop agreed.
    {
        id: 'DL-R0',
        at: ago(60 * 26),
        updatedAt: ago(60 * 25),
        supplierId: ME,
        pharmacyId: 'shifa',
        outletId: 'o1',
        status: 'ordered',
        round: 1,
        fromRestock: true,
        demo: true,
        poId: 'PO-77',
        lines: [{ medicineId: 3, qty: 8, unit: 'Box', want: null, answer: 'ok', rate: 466 }],
        history: [
            { at: ago(60 * 26), by: 'supplier', text: 'নমুনা — স্টক কমেছে দেখে নিজে থেকে প্রস্তাব (Seclo 20), "নিয়ে আসব?"' },
            { at: ago(60 * 25), by: 'pharmacy', text: 'রাজি — অর্ডার PO-77' },
        ],
    },
];

export default {
    seed: () => ({
        bl_items: [], // { id, medicineId, qty, unit, want?, supplierId?, source: 'manual'|'low'|'request'|'voice'|'photo'|'short' }
        dl_deals: seedDeals(),
        // supplier 1's own bargaining rule (Settings → "দরদাম ও একক")
        sup_dealRules: { autoAgree: true, floorPct: 3, loosePct: 2, loose: 'strip' },
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        const patchDeal = (id, fn) => setState((s) => ({ ...s, dl_deals: s.dl_deals.map((d) => (d.id === id ? { ...fn(d), updatedAt: now() } : d)) }));
        const hist = (d, by, text) => [...(d.history || []), { at: now(), by, text }];

        /**
         * Supplier 1's own rule, on the card as it will be saved: every line at/above its floor (and no whole-order
         * discount asked) → the card comes back agreed in the SAME save. → the agreed card, or null.
         */
        const byRule = (st, d) => {
            const rule = st.sup_dealRules || {};
            if (d.supplierId !== ME || !rule.autoAgree || d.discountAsk) return null;
            const lines = d.lines.map((l) => {
                const med = medOf(st, l.medicineId);
                if (l.answer === 'none' || !unitsFor(st, ME, med).includes(l.unit)) return null;
                const ask = l.ask ?? l.want;
                if (ask == null) return { ...l, answer: l.answer === 'short' ? 'short' : 'ok', rate: l.rate ?? shopRate(st, ME, med, l.unit), ask: undefined };
                // floor never above what the supplier already gives this shop (its standing discount / offer)
                return ask >= Math.min(floorRate(st, ME, med, l.unit), shopRate(st, ME, med, l.unit)) ? { ...l, answer: l.answer === 'short' ? 'short' : 'ok', rate: ask, ask: undefined } : null;
            });
            if (lines.some((l) => !l)) return null;
            return { ...d, lines, status: 'answered', auto: true, history: hist(d, 'supplier', 'সাপ্লায়ারের নিয়মে নিজে রাজি — দাম ঠিক আছে') };
        };

        /** Demo for suppliers without a portal here: they answer a moment later (normal price; meet halfway below 97%). */
        const demoAnswer = (id) =>
            setTimeout(() => {
                const st = getState();
                const d = st.dl_deals.find((x) => x.id === id);
                if (!d || !['sent', 'countered'].includes(d.status)) return;
                const lines = d.lines.map((l) => {
                    const std = stdRate(st, d.supplierId, medOf(st, l.medicineId), l.unit);
                    const ask = l.ask ?? l.want;
                    if (ask == null || ask >= std * 0.97) return { ...l, answer: 'ok', rate: ask ?? std };
                    return { ...l, answer: 'price', rate: r2((ask + std) / 2) };
                });
                patchDeal(id, (x) => ({ ...x, lines, status: 'answered', discount: x.discountAsk ? Math.round(x.discountAsk / 2) : x.discount, history: hist(x, 'supplier', 'উত্তর দিয়েছে') }));
            }, 1500);

        return {
            /* ---------- ১ কেনার লিস্ট ---------- */
            /** opts.silent: no toast (a row tap on the list page shows the change right there). opts.force: add even when
             *  the medicine is already ordered (the shop said "তবুও আরও লাগবে" — a big customer, a fast week). */
            bl_add: (items, source = 'manual', opts = {}) => {
                const st = getState();
                const list = [...(st.bl_items || [])];
                const prog = inProgress(st);
                const skipped = [];
                let added = 0;
                for (const it of items) {
                    // it.med = a medicine added to the shop this same moment (from the master list) — not in the store yet
                    const med = medOf(st, it.medicineId) || it.med;
                    if (!med) continue;
                    // already ordered / offered / sent → not twice (in the list → just more qty, below)
                    const p = prog.get(med.id);
                    if (p && p.stage !== 'list' && !opts.force) {
                        skipped.push({ med, p });
                        continue;
                    }
                    const unit = it.unit || med.pack[0].unit;
                    const i = list.findIndex((x) => x.medicineId === med.id && x.unit === unit);
                    if (i >= 0) list[i] = { ...list[i], qty: list[i].qty + (it.qty || 1) };
                    else
                        list.push({
                            id: nextId('BL'),
                            medicineId: med.id,
                            qty: it.qty || 1,
                            unit,
                            want: it.want ?? null,
                            supplierId: it.supplierId ?? defaultSupplier(st, med),
                            source: it.source || source,
                        });
                    added += 1;
                }
                setState((s) => ({ ...s, bl_items: list }));
                if (skipped.length) notify(`${skipped.map((x) => x.med.brand).join(', ')} আগেই চলছে — ${progressTextShop(st, skipped[0].p)}। আরও লাগলে লিস্টে ওষুধটায় চাপুন`, 'info');
                else if (added && !opts.silent) notify(`${digits(added)}টা ওষুধ অর্ডারের লিস্টে`);
            },
            bl_update: (id, patch) => setState((s) => ({ ...s, bl_items: s.bl_items.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
            bl_remove: (id) => setState((s) => ({ ...s, bl_items: s.bl_items.filter((x) => x.id !== id) })),
            /**
             * "বাকি মাল" (a short delivery's follow-up order) the supplier is not sending → take it from someone else
             * (owner 2026-11-28, real life: "পরে দেব" often never comes). The open order is cancelled (the supplier sees
             * it in that shop's history) and its lines go back on the buy list, set to another supplier that carries the
             * company — the normal order flow takes it from there (no second ordering path).
             * Real build: POST /pharmacy/purchase-orders/{id}/move-to-list → PO cancelled (by pharmacy) + buy_list rows.
             */
            po_moveToOther: (poId) => {
                const st = getState();
                const po = (st.purchaseOrders || []).find((p) => p.id === poId);
                // an open "পরে দেব" rest, or an order the supplier itself cancelled ("দিতে পারব না") — once only
                const bySupplier = po?.status === 'cancelled' && po.cancelledBy === 'supplier' && !po.movedToList;
                if (!po || (po.status !== 'ordered' && !bySupplier)) return;
                const sup = (st.suppliers || []).filter((x) => x.status === 'connected' && x.id !== po.supplierId);
                const other = (med) => (sup.find((x) => (x.companies || []).includes(med?.company)) || sup.find((x) => x.preferred) || sup[0])?.id ?? null;
                const list = [...(st.bl_items || [])];
                for (const l of po.lines) {
                    const med = medOf(st, l.medicineId);
                    if (!med) continue;
                    const i = list.findIndex((x) => x.medicineId === med.id && x.unit === l.unit);
                    if (i >= 0) list[i] = { ...list[i], qty: list[i].qty + l.qty };
                    else list.push({ id: nextId('BL'), medicineId: med.id, qty: l.qty, unit: l.unit, want: null, supplierId: other(med), source: 'backorder' });
                }
                setState((s) => ({
                    ...s,
                    bl_items: list,
                    purchaseOrders: s.purchaseOrders.map((p) => (p.id !== poId ? p : bySupplier ? { ...p, movedToList: true } : { ...p, status: 'cancelled', cancelledBy: 'pharmacy', cancelledAt: now(), cancelReason: `${po.backorderOf ? 'বাকি মাল' : 'মাল'} আসেনি — অন্য সাপ্লায়ার থেকে নেওয়া হবে` })),
                }));
                notify(`${poId} বাতিল — ${digits(po.lines.length)}টা ওষুধ অর্ডারের লিস্টে, অন্য সাপ্লায়ার বাছা আছে। দেখে পাঠান।`);
            },

            /* ---------- ২ পাঠান ---------- */
            /** One supplier's lines from the list → one order card. Returns the card id. */
            dl_send: (supplierId, note = '') => {
                const st = getState();
                const items = (st.bl_items || []).filter((x) => x.supplierId === supplierId);
                if (!items.length) return null;
                const id = nextId('DL');
                const sent = {
                    id,
                    at: now(),
                    updatedAt: now(),
                    supplierId,
                    pharmacyId: 'shifa',
                    outletId: supplierId === ME ? 'o1' : 'shifa',
                    status: 'sent',
                    round: 1,
                    lines: items.map((i) => ({ medicineId: i.medicineId, qty: i.qty, unit: i.unit, want: i.want ?? null })),
                    note: note.trim(),
                    history: [{ at: now(), by: 'pharmacy', text: `লিস্ট পাঠানো হয়েছে (${digits(items.length)}টা ওষুধ)` }],
                };
                const ruled = byRule(st, sent);
                setState((s) => ({ ...s, dl_deals: [ruled || sent, ...s.dl_deals], bl_items: s.bl_items.filter((x) => x.supplierId !== supplierId) }));
                const sup = st.suppliers.find((x) => x.id === supplierId);
                if (ruled) notify(`${sup?.name} রাজি — দেখে "রাজি — অর্ডার দিন" চাপুন`);
                else {
                    if (supplierId !== ME) demoAnswer(id);
                    notify(`${sup?.name || 'সাপ্লায়ার'}-কে পাঠানো হয়েছে — উত্তর এলে জানাব`);
                }
                return id;
            },

            /**
             * A supplier NOT on the app: the list goes by SMS / WhatsApp / phone with NO prices (the supplier says the
             * price; it comes on the memo). Kept as an open PO (offApp, no rate) so "লাগবে" stops asking and, when the
             * goods come, মাল কেনা fills these lines in one tap (?po=) — only price, batch and expiry are typed then.
             * via: 'whatsapp' | 'sms' | 'phone'. → PO id.
             */
            bl_sendOffApp: (supplierId, via = 'sms') => {
                const st = getState();
                const items = (st.bl_items || []).filter((x) => x.supplierId === supplierId);
                if (!items.length) return null;
                const id = nextId('PO');
                const po = {
                    id,
                    pharmacyId: 'shifa',
                    supplierId,
                    at: now(),
                    status: 'ordered',
                    offApp: true,
                    sentVia: via,
                    lines: items.map((i) => ({ medicineId: i.medicineId, qty: i.qty, unit: i.unit, rate: null })),
                };
                setState((s) => ({
                    ...s,
                    purchaseOrders: [po, ...s.purchaseOrders],
                    bl_items: s.bl_items.filter((x) => x.supplierId !== supplierId),
                    requests: s.requests.map((q) => (items.some((i) => i.medicineId === q.medicineId) && ['requested', 'planned'].includes(q.status) ? { ...q, status: 'ordered' } : q)),
                }));
                const sup = st.suppliers.find((x) => x.id === supplierId);
                notify(
                    `${sup?.name || 'সাপ্লায়ার'}-কে লিস্ট ${via === 'phone' ? 'ফোনে দেওয়া' : via === 'whatsapp' ? 'WhatsApp-এ পাঠানো' : 'SMS-এ পাঠানো'} হলো — মাল এলে “মাল কেনা”-য় এক চাপে ভরবে`,
                );
                return id;
            },

            /**
             * On-app supplier, no bargaining (owner 2026-11-24: "সরাসরি অর্ডার" moved into নতুন অর্ডার): the list goes
             * straight out as an order at this shop's usual price — no card, the supplier just dispatches.
             */
            bl_orderDirect: (supplierId) => {
                const st = getState();
                const items = (st.bl_items || []).filter((x) => x.supplierId === supplierId);
                if (!items.length) return null;
                const id = nextId('PO');
                const med = (mid) => st.medicines.find((m) => m.id === mid);
                const po = {
                    id,
                    pharmacyId: 'shifa',
                    supplierId,
                    at: now(),
                    status: 'ordered',
                    direct: true,
                    lines: items.map((i) => ({ medicineId: i.medicineId, qty: i.qty, unit: i.unit, rate: shopRate(st, supplierId, med(i.medicineId), i.unit) ?? null })),
                };
                setState((s) => ({
                    ...s,
                    purchaseOrders: [po, ...s.purchaseOrders],
                    bl_items: s.bl_items.filter((x) => x.supplierId !== supplierId),
                    requests: s.requests.map((q) => (items.some((i) => i.medicineId === q.medicineId) && ['requested', 'planned'].includes(q.status) ? { ...q, status: 'ordered' } : q)),
                }));
                notify(`${st.suppliers.find((x) => x.id === supplierId)?.name || 'সাপ্লায়ার'}-কে অর্ডার ${id} পাঠানো হলো`);
                return id;
            },

            /** The goods of an off-app order were entered in মাল কেনা → the order is done. */
            bl_markReceived: (poId, purchaseId) =>
                setState((s) => ({ ...s, purchaseOrders: s.purchaseOrders.map((p) => (p.id === poId ? { ...p, status: 'received', receivedAt: now(), purchaseId } : p)) })),

            /* ---------- ৩ উত্তর ও দর ---------- */
            /** Supplier answers every line: { answer, rate, availQty?, altId?, bonus? }; discount = whole-order ৳ it gives. */
            dl_reply: (id, lines, { discount, note } = {}) => {
                patchDeal(id, (d) => ({
                    ...d,
                    status: 'answered',
                    auto: false,
                    discount: discount ?? d.discount ?? 0,
                    lines: d.lines.map((l, i) => ({ ...l, ...lines[i], ask: undefined })),
                    history: hist(d, 'supplier', note || 'লাইন ধরে উত্তর দিয়েছে'),
                }));
                notify('উত্তর দোকানে গেছে');
            },

            /** Pharmacy bargains: asks[i] = price it wants for line i (null = fine as is); discountAsk = ৳ off the whole order. */
            dl_counter: (id, asks, discountAsk = 0) => {
                const st = getState();
                const d0 = st.dl_deals.find((x) => x.id === id);
                if (!d0 || d0.round >= MAX_ROUNDS) return notify('তিনবার দর হয়ে গেছে — এখন রাজি হন বা বাতিল করুন', 'info');
                const countered = {
                    ...d0,
                    status: 'countered',
                    auto: false,
                    round: d0.round + 1,
                    discountAsk: discountAsk || 0,
                    lines: d0.lines.map((l, i) => (asks[i] != null ? { ...l, ask: asks[i] } : l)),
                    history: hist(d0, 'pharmacy', `দর কষেছে${discountAsk ? ` — মোট থেকে ৳${digits(discountAsk)} কম` : ''}`),
                };
                const ruled = byRule(st, countered);
                patchDeal(id, () => ruled || countered);
                if (ruled) notify('সাপ্লায়ারের নিয়মে রাজি — এখন "রাজি — অর্ডার দিন"');
                else {
                    if (d0.supplierId !== ME) demoAnswer(id);
                    notify('আপনার দর সাপ্লায়ারের কাছে গেছে');
                }
            },

            /** Several cards at once (supplier): every line at its current ask / want / normal price. */
            dl_replyAll: (ids) => {
                const st = getState();
                for (const id of ids) {
                    const d = st.dl_deals.find((x) => x.id === id);
                    if (!d || !['sent', 'countered'].includes(d.status)) continue;
                    const lines = d.lines.map((l) => ({ answer: 'ok', rate: l.ask ?? l.want ?? shopRate(st, d.supplierId, medOf(st, l.medicineId), l.unit) }));
                    patchDeal(id, (x) => ({
                        ...x,
                        status: 'answered',
                        discount: x.discountAsk || x.discount || 0,
                        lines: x.lines.map((l, i) => ({ ...l, ...lines[i], ask: undefined })),
                        history: hist(x, 'supplier', 'সব লাইনে রাজি'),
                    }));
                }
                notify(`${digits(ids.length)}টা অর্ডারে রাজি — দোকান খবর পেয়েছে`);
            },

            /* ---------- ৪ রাজি → অর্ডার ---------- */
            /** Pharmacy agrees: the card becomes a PO (bonus → free qty at the effective rate; discount spread on lines). */
            dl_agree: (id) => {
                const st = getState();
                const d = st.dl_deals.find((x) => x.id === id);
                if (!d || d.status !== 'answered') return null;
                const rows = d.lines
                    .filter((l) => l.answer !== 'none')
                    .map((l) => {
                        const qty = l.answer === 'short' ? l.availQty || 0 : l.qty;
                        const free = l.bonus?.buy ? Math.floor(qty / l.bonus.buy) * l.bonus.free : 0;
                        return { medicineId: l.altId || l.medicineId, unit: l.unit, qty: qty + free, paid: qty * l.rate };
                    })
                    .filter((l) => l.qty > 0);
                const gross = rows.reduce((a, l) => a + l.paid, 0);
                const k = gross ? Math.max(0, gross - (d.discount || 0)) / gross : 1;
                const poLines = rows.map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: l.qty, rate: Math.round(((l.paid * k) / l.qty) * 100) / 100 }));
                const shortBack = d.lines
                    .filter((l) => l.answer === 'short' && l.qty > (l.availQty || 0))
                    .map((l) => ({ id: nextId('BL'), medicineId: l.medicineId, qty: l.qty - (l.availQty || 0), unit: l.unit, want: null, supplierId: null, source: 'short' }));
                const poId = nextId('PO');
                const medIds = poLines.map((l) => l.medicineId);
                setState((s) => ({
                    ...s,
                    purchaseOrders: [{ id: poId, pharmacyId: 'shifa', supplierId: d.supplierId, at: now(), status: 'ordered', fromDeal: id, lines: poLines }, ...s.purchaseOrders],
                    dl_deals: s.dl_deals.map((x) => (x.id === id ? { ...x, status: 'ordered', poId, updatedAt: now(), history: hist(x, 'pharmacy', `রাজি — অর্ডার ${poId}`) } : x)),
                    bl_items: [...shortBack, ...(s.bl_items || [])],
                    requests: s.requests.map((q) => (medIds.includes(q.medicineId) && ['requested', 'planned'].includes(q.status) ? { ...q, status: 'ordered' } : q)),
                }));
                notify(shortBack.length ? `অর্ডার ${poId} হয়েছে — যা কম ছিল (${digits(shortBack.length)}টা) আবার অর্ডারের লিস্টে` : `অর্ডার ${poId} হয়েছে — মাল এলে "মাল বুঝে নিন"`);
                return poId;
            },

            /** Cancel a card — with the reason the other side reads on the card (e.g. "মাল নেই", "বাকির সীমা পেরিয়েছে"). */
            dl_cancel: (id, by = 'pharmacy', reason = '') => {
                patchDeal(id, (d) => ({ ...d, status: 'cancelled', cancelledBy: by, cancelReason: reason || null, history: hist(d, by, reason ? `বাতিল করেছে — ${reason}` : 'বাতিল করেছে') }));
                notify(reason ? `অর্ডার কার্ড বাতিল — কারণ জানানো হয়েছে` : 'অর্ডার কার্ড বাতিল', 'info');
            },

            sup_setDealRules: (patch) => {
                setState((s) => ({ ...s, sup_dealRules: { ...s.sup_dealRules, ...patch } }));
                notify('দরদামের নিয়ম সেভ হয়েছে');
            },
        };
    },
};
