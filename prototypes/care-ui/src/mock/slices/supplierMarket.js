// Supplier ↔ pharmacy market, supplier side ("ফার্মেসি খুঁজুন") + the two-sided "যুক্ত হওয়া" flow.
//   - Pharmacies on the app that chose to be listed (pharmacy setting; demo: MARKET[id].listed) are searchable by
//     name / area / medicine. A supplier sees: area, shop size, companies it buys most, open requests it posted to
//     suppliers, and a sales LEVEL per medicine (বেশি / মাঝারি / কম) — never real sales numbers, and nothing at all
//     when the pharmacy shares nothing (sharing 'none').
//   - Join requests: a pharmacy asks to connect → the supplier accepts with ITS OWN credit limit / days (or declines
//     with a reason). Accepting merges with an existing book row by phone/name, so old dues and history stay.
//   - Outreach from search: message, offer, "যুক্ত হতে বলুন", add to the visit plan — each first makes sure the shop
//     has a row in the supplier's own book (supplierOutletBook), so Messages / Deals / Team keep working unchanged.
// Real build: docs/backend/changes-2026-11-16.md.

import { digits, localDay, lx } from '../../lib/format';
import { MARKET_PREFS, marketPrefsOf, ownShop } from './network';
import { planOf } from '../../lib/planList';

const now = () => new Date().toISOString();
const ago = (days, h = 10) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(h, 0, 0, 0);
    return d.toISOString();
};
const digitsOf = (p) => String(p || '').replace(/\D/g, '');

// Demo market profile per network pharmacy (real build: the pharmacy's own profile + its "সাপ্লায়ারের লিস্টে দেখাব" setting).
const MARKET = {
    shifa: { size: 'medium', companies: ['Beximco', 'Square', 'Incepta'], listed: true },
    lazz: { size: 'large', companies: ['Square', 'Beximco', 'Renata', 'Incepta'], listed: true },
    popular: { size: 'small', companies: ['Beximco', 'ACME'], listed: true },
    madina: { size: 'small', companies: ['Square', 'Opsonin'], listed: true },
    bismillah: { size: 'small', companies: ['Square'], listed: true },
    maa: { size: 'medium', companies: ['Beximco', 'Healthcare'], listed: true, firstMsg: 'connected' }, // only connected suppliers may message first
    carepoint: { size: 'medium', companies: ['Square', 'Beximco', 'Eskayef'], listed: true },
    rahman: { size: 'small', companies: ['Beximco'], listed: false }, // chose not to be listed → never shown
};
// Display only — values follow the app language (keys never change).
const lxMap = (m) => Object.defineProperties({}, Object.fromEntries(Object.entries(m).map(([k, [bn, en]]) => [k, { get: () => lx(bn, en), enumerable: true }])));
export const SIZE_BN = lxMap({ small: ['ছোট দোকান', 'Small shop'], medium: ['মাঝারি দোকান', 'Medium shop'], large: ['বড় দোকান', 'Large shop'] });
export const LEVEL_BN = lxMap({ high: ['বেশি', 'High'], mid: ['মাঝারি', 'Medium'], low: ['কম', 'Low'] });

/** The supplier's own areas (Service Areas: "Dhaka → Mirpur → Mirpur 10" → "Mirpur 10"). */
export const myAreasOf = (s) => (s.supplierZones || []).map((z) => z.split('→').pop().trim());

/** Book row for a network pharmacy (same phone or same name), if the supplier already has one. */
export function bookRowOf(s, p) {
    const ph = digitsOf(p.phone);
    return (s.supplierOutletBook || []).find((o) => (ph && digitsOf(o.phone) === ph) || o.name === p.name || o.pharmacyId === p.id) || null;
}

/**
 * A pharmacy's market choice (listed / level / firstMsg). Our own demo shop reads the pharmacy portal's setting
 * (net_settings.market, "বাজারে আমার দোকান"); the other demo shops use MARKET. Real build: pharmacy_market_prefs.
 */
export function prefsOf(s, p) {
    if (p.id === ownShop(s.networkPharmacies)?.id) return marketPrefsOf(s);
    const m = MARKET[p.id] || {};
    return { ...MARKET_PREFS, listed: !!m.listed, ...(m.firstMsg ? { firstMsg: m.firstMsg } : {}), ...(m.level === false ? { level: false } : {}) };
}

/** Sales level of one medicine at a pharmacy — prototype: from its shared stock; real build: 30-day sales rate tiers. */
const genKey = (m) => `${String(m?.generic || '').toLowerCase().replace(/\s+/g, ' ').trim()}|${String(m?.strength || '').toLowerCase().replace(/\s+/g, '')}`;
/** Other brands of the same medicine (same generic + strength), from the one master list — another company's version. */
export function sameTypeMeds(master, med) {
    if (!med?.generic || med.generic === '—') return [];
    const k = genKey(med);
    return master.filter((m) => m.id !== med.id && genKey(m) === k);
}
const LEVEL_ORDER = { high: 3, mid: 2, low: 1 };
/**
 * The best-selling other brand of the same medicine in this shop: { med, level } | null — "Napa 500 (Beximco) বেশি চলে"
 * lets a supplier with Ace 500 (Square) find shops where that kind of medicine sells. Same privacy as levelOf: only shops
 * that share their sales level, only বেশি / মাঝারি / কম.
 */
export function sameTypeLevel(p, kin = []) {
    let best = null;
    for (const m of kin) {
        const l = levelOf(p, m.id);
        if (l && (!best || LEVEL_ORDER[l] > LEVEL_ORDER[best.level])) best = { med: m, level: l };
    }
    return best;
}

export function levelOf(p, medicineId) {
    if (p.sharing === 'none' || p.levelOff) return null;
    const q = p.stock?.[medicineId] || 0;
    if (!q) return null;
    return q >= 500 ? 'high' : q >= 60 ? 'mid' : 'low';
}

/**
 * Pharmacies a supplier may see + my relation to each, following each shop's own choice:
 * not listed → only its connected suppliers (and a shop that asked to join) still see it; level off → no sales level;
 * firstMsg 'connected' → others can't message first (msgLocked — they can still ask to connect).
 */
export function marketPharmacies(s, openRequests = []) {
    const mine = myAreasOf(s);
    const joins = s.sup_joinRequests || [];
    return (s.networkPharmacies || [])
        .filter((p) => MARKET[p.id])
        .map((p) => {
            const m = MARKET[p.id];
            const prefs = prefsOf(s, p);
            const row = bookRowOf(s, p);
            const join = joins.find((j) => j.pharmacyId === p.id && j.status === 'pending');
            const rel = join ? 'wants' : row?.status === 'connected' ? 'customer' : row?.status === 'requested' ? 'asked' : row ? 'book' : 'new';
            return {
                ...p,
                size: m.size,
                companies: m.companies,
                inMyArea: mine.some((a) => p.area.toLowerCase().includes(a.toLowerCase())),
                row,
                rel,
                join,
                hidden: !prefs.listed && !['customer', 'wants'].includes(rel),
                levelOff: !prefs.level,
                msgLocked: prefs.firstMsg === 'connected' && !['customer', 'wants'].includes(rel),
                demand: openRequests.filter((r) => r.pharmacyId === p.id),
            };
        })
        .filter((p) => !p.hidden);
}

/**
 * The supplier's choice for the market ("সাপ্লায়ার খুঁজুন" on the pharmacy side):
 *   listed   — pharmacies can find me (my connected shops always can)
 *   prices   — 'all' · 'connected' (only my connected shops) · 'request' (shown when a shop asks)
 *   firstMsg — 'all' pharmacies may message first, or only 'connected' ones
 */
export const SUP_MARKET_PREFS = { listed: true, prices: 'all', firstMsg: 'all' };
export const supMarketPrefsOf = (s) => ({ ...SUP_MARKET_PREFS, ...(s.sup_marketPrefs || {}) });

// Pharmacies that asked to connect with supplier 1 (seed; the pharmacy portal's "যুক্ত হোন" adds more).
const seedJoins = () => [
    { id: 'JR-2', pharmacyId: 'carepoint', at: ago(0, 9), note: '', status: 'pending' },
    { id: 'JR-1', pharmacyId: 'madina', at: ago(1, 17), note: 'Square-এর মাল নিয়মিত লাগবে — বাকিতে দিতে পারবেন?', status: 'pending' },
];

export default {
    seed: () => ({
        sup_joinRequests: seedJoins(), // { id, pharmacyId, at, note, status:'pending'|'accepted'|'declined', reason?, decidedAt? }
        sup_joinDefaults: { creditLimit: 10000, creditDays: 7 }, // the supplier's usual terms for a new shop
        sup_marketPrefs: { ...SUP_MARKET_PREFS }, // what pharmacies see of this supplier in "সাপ্লায়ার খুঁজুন" (MarketPrefs.jsx)
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        /** Make sure each pharmacy has a row in the supplier's book → ids (same order). One setState. */
        const ensureRows = (pharmacyIds, patchOf = () => ({})) => {
            const s0 = getState();
            const ids = [];
            const add = [];
            const upd = {};
            for (const pid of pharmacyIds) {
                const p = (s0.networkPharmacies || []).find((x) => x.id === pid);
                if (!p) continue;
                const row = bookRowOf(s0, p);
                if (row) {
                    ids.push(row.id);
                    // found on the app → link the hand-kept row (its dues stay); "প্ল্যাটফর্মে নেই / দাওয়াত" is no longer true
                    const onApp = ['unclaimed', 'invited'].includes(row.status) ? { status: 'on_platform' } : {};
                    upd[row.id] = { pharmacyId: p.id, ...onApp, ...patchOf(row) };
                } else {
                    const id = nextId('o');
                    ids.push(id);
                    add.push({ id, pharmacyId: p.id, name: p.name, area: p.area, phone: p.phone || '', status: 'on_platform', outstanding: 0, lastOrder: null, lastVisit: null, fromMarket: true, ...patchOf(null) });
                }
            }
            setState((s) => ({
                ...s,
                supplierOutletBook: [...add, ...(s.supplierOutletBook || []).map((o) => (upd[o.id] ? { ...o, ...upd[o.id] } : o))],
            }));
            return ids;
        };

        return {
            /** Book row id for a pharmacy (created as "প্ল্যাটফর্মে আছে" when missing) — before message / offer. */
            sup_outletsFor: (pharmacyIds) => ensureRows(pharmacyIds),

            sup_setMarketPrefs: (patch) => {
                setState((s) => ({ ...s, sup_marketPrefs: { ...supMarketPrefsOf(s), ...patch } }));
                notify('সেভ হয়েছে — ফার্মেসি এখন এভাবেই দেখবে');
            },

            /** Supplier asks pharmacies to connect (they confirm on their side). Customers are left alone. */
            sup_askConnect: (pharmacyIds0) => {
                // plan limit: NEW pharmacies asked this month (the plan's connectPerMonth in plan_list, 0 = no limit)
                const s1 = getState();
                const lim = planOf(s1, 'supplier', s1.sup_package || 'business')?.connectPerMonth || 0;
                const mon = localDay().slice(0, 7);
                const used = (s1.supplierOutletBook || []).filter((r) => r.requestedAt && String(r.requestedAt).slice(0, 7) === mon).length;
                const left = lim ? Math.max(0, lim - used) : Infinity;
                const pharmacyIds = pharmacyIds0.slice(0, left);
                if (pharmacyIds.length < pharmacyIds0.length) notify(left ? `এই মাসে আর ${digits(left)}টা নতুন দোকানে অনুরোধ পাঠানো যায় — বেশি লাগলে বড় প্ল্যান (সেটিংস → প্ল্যান)` : `এই মাসের নতুন দোকানে অনুরোধ (${digits(lim)}টা) শেষ — বড় প্ল্যানে বেশি পাবেন; আগের কাস্টমারদের সব কাজ চলবে`, 'info');
                if (!pharmacyIds.length) return;
                let n = 0;
                ensureRows(pharmacyIds, (row) => {
                    // the shop is on the app (found in the market) — a book row kept by hand ("প্ল্যাটফর্মে নেই" / invited) can be asked too
                    if (row && !['on_platform', 'unclaimed', 'invited'].includes(row.status)) return {};
                    // (ensureRows already turned unclaimed / invited into on_platform; this asks them to confirm)
                    n += 1;
                    return { status: 'requested', requestedAt: now() };
                });
                notify(n ? `${digits(n)}টা দোকানে যুক্ত হওয়ার অনুরোধ গেছে — দোকান নিশ্চিত করলে "সংযুক্ত" হবে` : 'এরা আগেই আপনার কাস্টমার বা অনুরোধ পাঠানো আছে', n ? 'success' : 'info');
            },

            /** Add pharmacies to the visit plan (MR sees it on the shop card + Team). */
            sup_planVisit: (pharmacyIds, date) => {
                ensureRows(pharmacyIds, () => ({ nextVisit: date }));
                notify(`${digits(pharmacyIds.length)}টা দোকান ভিজিটের লিস্টে`);
            },

            /** Accept a join request with the supplier's own terms; merges with an existing book row (dues kept). */
            sup_acceptJoin: (joinIds, terms) => {
                const s0 = getState();
                const joins = (s0.sup_joinRequests || []).filter((j) => joinIds.includes(j.id) && j.status === 'pending');
                if (!joins.length) return;
                const t = terms || s0.sup_joinDefaults;
                ensureRows(
                    joins.map((j) => j.pharmacyId),
                    (row) => ({ status: 'connected', connectedAt: now(), creditLimit: Number(t.creditLimit) || 0, creditDays: Number(t.creditDays) || 0, ...(row ? {} : { outstanding: 0 }) }),
                );
                setState((s) => ({ ...s, sup_joinRequests: s.sup_joinRequests.map((j) => (joinIds.includes(j.id) && j.status === 'pending' ? { ...j, status: 'accepted', decidedAt: now(), terms: t } : j)) }));
                notify(joins.length > 1 ? `${digits(joins.length)}টা দোকান যুক্ত হলো — তারা খবর পেয়েছে` : 'যুক্ত হলো — দোকান খবর পেয়েছে, এখন সরাসরি অর্ডার দিতে পারবে');
            },

            sup_declineJoin: (joinId, reason) => {
                setState((s) => ({ ...s, sup_joinRequests: s.sup_joinRequests.map((j) => (j.id === joinId ? { ...j, status: 'declined', reason, decidedAt: now() } : j)) }));
                notify('দোকানকে কারণসহ জানানো হয়েছে', 'info');
            },
        };
    },
};
