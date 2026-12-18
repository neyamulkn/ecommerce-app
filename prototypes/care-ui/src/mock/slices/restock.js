// স্টক কমলে নিজে থেকে — the pharmacy sets once WHO brings each medicine and AT WHAT STOCK the supplier should know;
// after that nobody has to search the shelf or phone: the supplier sees it and offers "নিয়ে আসব?", the shop taps রাজি.
// (Owner + ChatGPT discussion 2026-11-16: preferred supplier per medicine + open network when none is chosen.)
//
//   rule per medicine (rs_rules[medicineId], everything optional — defaults below):
//     supplierId  number → that supplier brings it · null → nobody chosen = OPEN (every area supplier may offer)
//                 'off' → no automation for this medicine (the shop buys it itself)
//     min         base units — at or below this stock the supplier knows (default: the auto reorder level m.reorder)
//   default supplier: the owner's company rule (নেটওয়ার্ক সেটিং: Square → Rahman) → the preferred / connected supplier
//                     carrying the company → nobody (open). Company rule "নিজে কিনব" → off.
//   rs_settings: see 'below' (the supplier sees a medicine only when it is at / under the limit) · 'always' (a supplier
//                sees the current stock of every medicine it brings, any time) · open (medicines with no supplier
//                go to the area's suppliers) · hideName (open suppliers see "Mirpur 10-এর একটা ফার্মেসি" until the shop
//                accepts an offer).
//   Nothing is ever ordered by itself: the supplier's offer is an order card (dl_deals, status answered) — the shop
//   taps "রাজি — অর্ডার দিন" (or bargains) like any other card. Medicines already on order / in the buy list are skipped.
// Real build: docs/backend/changes-2026-11-16.md §11.

import { supplierUser as ME } from '../trade';
import { digits, unitBase, lx } from '../../lib/format';
import { inProgress, shopRate } from './orderDeal';
import { supStockOf } from './supplierTrade';

/** What I can really bring of a medicine, in that unit (whole packs from my godown). */
export const godownQty = (st, med, unit) => Math.floor(supStockOf(st.sup_stock || [], med.id) / (unitBase(med, unit) || 1));

const now = () => new Date().toISOString();
const medOf = (st, id) => (st.medicines || []).find((m) => m.id === id);
const stockOfSt = (st, id) => (st.batches || []).filter((b) => b.medicineId === id && b.qty > 0).reduce((a, b) => a + b.qty, 0);

// open: false by default (2026-11-20, owner + ChatGPT verdict "Supplier Demand Network — after the network grows"):
// suppliers the shop never chose should not get its demand until the owner turns it on. Connected suppliers still
// know when stock is low (see 'below') — the shop chose them, and nothing is ordered without "রাজি".
export const RS_DEFAULTS = { see: 'below', open: false, hideName: true };
export const rsSettingsOf = (st) => ({ ...RS_DEFAULTS, ...(st.rs_settings || {}) });

/**
 * THE stock limit of a medicine (owner 2026-11-24: one number everywhere — অর্ডার দিন → লাগবে, স্টক → কম আছে, the
 * supplier's low-stock signal): set by hand (medicine.reorderManual) → else an old / seeded rs_rules.min → else the
 * app's own level (sales speed + delivery days, pharmacyAuto).
 */
export const limitOf = (st, med) => (med.reorderManual ? med.reorder : (st.rs_rules || {})[med.id]?.min ?? med.reorder ?? 0);
/** true when the owner set this medicine's limit himself */
/** owner's number on the medicine; the app's own level is kept aside (reorderAuto) so the editor can still show it */
const manual = (m, min) => ({ ...m, reorderAuto: m.reorderManual ? m.reorderAuto : m.reorder, reorder: min, reorderManual: true });
export const ownLimit = (st, med) => !!med.reorderManual || (st.rs_rules || {})[med.id]?.min != null;

/** Who brings this medicine and at what stock the supplier should know → { supplierId: number|null|'off', min, from } */
export function ruleOf(st, med) {
    const r = (st.rs_rules || {})[med.id] || {};
    const min = limitOf(st, med);
    // qty: how much to bring, in the top pack (Box / Bottle) — null = the app works it out (default)
    const qty = r.qty > 0 ? r.qty : null;
    const own = ownLimit(st, med) || r.supplierId !== undefined || qty != null; // the owner changed something for this medicine
    if (r.supplierId !== undefined) return { supplierId: r.supplierId, min, qty, from: 'own', own };
    const co = st.net_settings?.rules?.[med.company];
    if (co?.supplierId === 'self') return { supplierId: 'off', min, qty, from: 'company', own };
    if (co?.supplierId != null) return { supplierId: co.supplierId, min, qty, from: 'company', own };
    const sp = (st.suppliers || []).filter((s) => s.kind !== 'shop' && (s.companies || []).includes(med.company));
    const pick = sp.find((s) => s.preferred && s.status === 'connected') || sp.find((s) => s.status === 'connected') || sp.find((s) => s.preferred) || sp[0];
    return { supplierId: pick?.id ?? null, min, qty, from: 'auto', own };
}

/** Medicines already going on (buy list / live card / open PO, whoever started it) — not signalled again. */
const busyIds = (st) => new Set(inProgress(st).keys());

/**
 * Every medicine of our shop with its rule and state: { med, stock, rule, low, level, need, unit, busy }.
 * level: 'out' (শেষ) · 'critical' (সীমার অর্ধেকের নিচে) · 'low' (সীমায়) · 'ok'. need: suggested qty in the top unit
 * (enough to reach twice the limit, at least 1).
 */
export function restockRows(st) {
    const busy = busyIds(st);
    return (st.medicines || [])
        .filter((m) => !m.archived)
        .map((med) => {
            const stock = stockOfSt(st, med.id);
            const rule = ruleOf(st, med);
            const low = rule.min > 0 && stock <= rule.min;
            const level = stock <= 0 ? 'out' : low && stock <= rule.min / 2 ? 'critical' : low ? 'low' : 'ok';
            const unit = med.pack[0].unit;
            const need = rule.qty || Math.max(1, Math.ceil((rule.min * 2 - stock) / (unitBase(med, unit) || 1)));
            return { med, stock, rule, low, level, need, unit, busy: busy.has(med.id) };
        });
}

/** Signals = low, automated (not off), not already coming. */
export const restockSignals = (st) => restockRows(st).filter((r) => r.low && r.rule.supplierId !== 'off' && !r.busy);

// Display only — values follow the app language (keys never change).
const lxMap = (m) => Object.defineProperties({}, Object.fromEntries(Object.entries(m).map(([k, [bn, en]]) => [k, { get: () => lx(bn, en), enumerable: true }])));
export const LEVEL_BN = lxMap({ out: ['শেষ', 'Out'], critical: ['খুব কম', 'Very low'], low: ['কম', 'Low'], ok: ['ঠিক আছে', 'OK'] });
export const LEVEL_TONE = { out: 'red', critical: 'red', low: 'amber', ok: 'slate' };

/*
 * DEMO DATA (নমুনা) — each row shows one case, so the flow is visible on a fresh demo and the real build knows what to
 * expect (docs/cross/order-deal.md §৪খ "নমুনা ডেটা"). `demo: true` → the UI shows a "নমুনা" badge.
 *   Our shop (Shifa), with the medicines' own defaults:
 *     Azithrocin 500  — stock 0, company rule → Rahman (on the app)      → Rahman's রিস্টক "আমার দোকান" (শেষ)
 *     Zimax 500       — stock 4 box, limit 2 box + 2 strip (auto)          → sell 7 strips at POS → it appears for Rahman
 *     Maxpro / Sergel — ABC Pharma (on the app)                            → "ABC জানেন" (ABC has no portal in the demo)
 *     Monas 10 / Savlon — Karim / SMC (NOT on the app)                    → "লিস্ট পাঠাতে হবে" → buy list → SMS
 *     Bislol 2.5      — company rule Incepta = "নিজে কিনব"                → off
 *   Seeded rules (rs_rules):
 *     Napa Syrup  own limit 36 bottles (stock 31)  → low by the shop's own number → Rahman sees it
 *     Sergel 20   nobody chosen (open)             → "খোলা সুযোগ" as "Mirpur 10-এর একটা ফার্মেসি"
 *     Comet 500   off                              → "বন্ধ — নিজে কিনব"
 *   Other shops' open opportunities (rs_market) → Rahman's "খোলা সুযোগ".
 *   A finished example card (orderDeal seed DL-R0): Rahman offered Seclo 20 after its stock fell → the shop agreed.
 */
const seedRules = () => ({
    12: { min: 36, demo: true }, // Napa Syrup — the shop's own limit (36 bottles = 1 carton + 12)
    4: { supplierId: null, demo: true }, // Sergel 20 — nobody chosen → open network
    9: { supplierId: 'off', demo: true }, // Comet 500 — the shop buys it itself
});

// Open opportunities of OTHER shops in the area (demo): no supplier chosen there, the shop opened them to the network.
const seedMarket = () => [
    { id: 'RO-1', pharmacyId: 'popular', area: 'Mirpur 11', medicineId: 1, level: 'critical', need: 10, unit: 'Box', at: new Date(Date.now() - 50 * 60000).toISOString(), demo: true },
    { id: 'RO-2', pharmacyId: 'maa', area: 'Kazipara', medicineId: 3, level: 'low', need: 4, unit: 'Box', at: new Date(Date.now() - 3 * 3600000).toISOString(), demo: true },
    { id: 'RO-3', pharmacyId: 'lazz', area: 'Mirpur 2', medicineId: 6, level: 'out', need: 5, unit: 'Box', at: new Date(Date.now() - 20 * 60000).toISOString(), demo: true },
];

export default {
    seed: () => ({
        rs_settings: { ...RS_DEFAULTS },
        rs_rules: seedRules(), // { [medicineId]: { supplierId?: number|null|'off', min?: base units, demo? } } — only what the owner changed
        rs_market: seedMarket(),
        rs_marketOffers: [], // open opportunities of other shops this supplier already offered on (ids)
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        rs_setSettings: (patch) => {
            setState((s) => ({ ...s, rs_settings: { ...rsSettingsOf(s), ...patch } }));
            notify('সেভ হয়েছে');
        },

        /** One medicine's rule (patch null = back to the default). */
        rs_setRule: (medicineId, patch) => {
            setState((s) => {
                const rules = { ...(s.rs_rules || {}) };
                // the limit lives on the medicine (one number everywhere); null patch = all back to the app's own
                const hasMin = patch == null || 'min' in patch;
                const min = patch?.min;
                if (patch == null) delete rules[medicineId];
                else {
                    const { min: _m, autoLevel: _a, ...rest } = patch;
                    const next = { ...(rules[medicineId] || {}), ...rest };
                    delete next.min;
                    if (Object.keys(next).length) rules[medicineId] = next;
                    else delete rules[medicineId];
                }
                // back to the app: its own level right away when the editor knows it (else the daily job fills it)
                const back = (m) => ({ ...m, reorderManual: false, reorder: patch?.autoLevel ?? m.reorderAuto ?? m.reorder });
                const medicines = hasMin ? s.medicines.map((m) => (m.id !== medicineId ? m : min == null ? back(m) : manual(m, min))) : s.medicines;
                return { ...s, rs_rules: rules, medicines };
            });
        },
        /** The same change for many medicines at once (লিস্টে টিক → একসাথে বসান). A key set to undefined = back to the app's own. */
        rs_setRules: (ids, patch) => {
            setState((s) => {
                const rules = { ...(s.rs_rules || {}) };
                for (const id of ids) {
                    const { min: _m, ...rest } = patch;
                    const next = { ...(rules[id] || {}), ...rest };
                    delete next.min;
                    Object.keys(next).forEach((k) => next[k] === undefined && delete next[k]);
                    if (Object.keys(next).length) rules[id] = next;
                    else delete rules[id];
                }
                // a limit given for many → on each medicine (manual), like the single editor
                const medicines = 'min' in patch ? s.medicines.map((m) => (!ids.includes(m.id) ? m : patch.min == null ? { ...m, reorderManual: false, reorder: m.reorderAuto ?? m.reorder } : manual(m, patch.min))) : s.medicines;
                return { ...s, rs_rules: rules, medicines };
            });
        },

        /**
         * Supplier: "নিয়ে আসব?" for our shop — lines [{ medicineId, qty, unit }] → an order card the shop only has to
         * accept (status answered, every line at the shop's own price). Shown in the shop's কেনার লিস্ট → দরদাম.
         */
        // basis: 'stock' (built from the shop's stock) · 'history' (from its past orders — the shop shares no stock)
        rs_offer: (lines, note = '', { basis = 'stock', silent = false } = {}) => {
            const st = getState();
            // never twice: a medicine the shop already listed / sent / ordered (or I already offered) is left out
            const prog = inProgress(st);
            // never promise more than the godown has (the shop would get less and have to claim)
            const rows = lines
                .filter((l) => l.qty > 0 && !prog.has(l.medicineId))
                .map((l) => {
                    const med = medOf(st, l.medicineId);
                    return { medicineId: l.medicineId, qty: Math.min(l.qty, godownQty(st, med, l.unit)), unit: l.unit, want: null, answer: 'ok', rate: shopRate(st, ME, med, l.unit) };
                })
                .filter((l) => l.qty > 0);
            if (!rows.length) {
                if (!silent) notify('পাঠানোর মতো কিছু নেই — দোকান আগেই নিজে করেছে, বা গুদামে নেই', 'info');
                return null;
            }
            const id = nextId('DL');
            const card = {
                id, at: now(), updatedAt: now(), supplierId: ME, pharmacyId: 'shifa', outletId: 'o1', status: 'answered', round: 1, fromRestock: true, basis,
                lines: rows, note: note.trim(),
                history: [{ at: now(), by: 'supplier', text: `${basis === 'history' ? 'গতবারের কেনা দেখে' : 'স্টক দেখে'} নিজে থেকে প্রস্তাব — ${digits(rows.length)}টা ওষুধ, "নিয়ে আসব?"` }],
            };
            setState((s) => ({ ...s, dl_deals: [card, ...s.dl_deals] }));
            if (!silent) notify(`দোকানে প্রস্তাব গেছে (${digits(rows.length)}টা ওষুধ) — "রাজি" দিলেই অর্ডার`);
            return id;
        },

        /** Supplier offers on another shop's open opportunity (demo: recorded; the real build sends an offer card there). */
        rs_offerMarket: (ids) => {
            setState((s) => ({ ...s, rs_marketOffers: [...new Set([...(s.rs_marketOffers || []), ...ids])] }));
            // honest in the demo: these shops are samples — the real build sends an offer card to each shop
            notify(`${digits(ids.length)}টা নমুনা দোকানে প্রস্তাব রাখা হলো — আসল অ্যাপে দোকানে কার্ড যাবে, রাজি হলে নাম আর অর্ডার দেখবেন`);
        },
    }),
};
