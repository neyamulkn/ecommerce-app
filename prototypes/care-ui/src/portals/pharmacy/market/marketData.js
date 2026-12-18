import { seen, servicesOf, supplierAutoServices, supplierKey } from '../../../lib/profile';
import { flatLocations, locationByName } from '../../../lib/locations';

/** Delivery areas as names, with every area inside a chosen upazila / district added ("Mirpur" → Mirpur 10, Pallabi …). */
const coveredNames = (tree, names = []) => {
    const out = new Set(names);
    names.forEach((n) => {
        const at = locationByName(tree || [], n);
        if (at && at.type !== 'area') flatLocations(at.node.children || []).forEach((r) => out.add(r.node.name));
    });
    return [...out];
};
// Supplier marketplace (pharmacy side): who supplies what, at what trade rate, on what terms.
// Prototype: platform suppliers (stk_platformSuppliers) get demo terms here, and each one's price list is worked out
// from the medicine master by the companies it carries (MRP − its usual discount, a little different per medicine).
// Real build: each supplier keeps its own catalog + rates + terms in the supplier portal (sup_catalog, settings) and
// chooses who sees prices (all / connected only / on request). docs/backend/changes-2026-11-15.md §20.

import { masterOf } from '../../../lib/master';

// demo terms per platform supplier (real build: supplier settings)
const TERMS = {
    'PS-1': { disc: 12, minOrder: 2000, credit: 7, deliversTo: ['Mirpur 10', 'Mirpur 2', 'Mirpur 1', 'Kazipara'], verified: true, prices: 'all', offerEvery: 4 },
    'PS-2': { extra: ['Beximco', 'Square'], disc: 10.5, minOrder: 1500, credit: 15, deliversTo: ['Pallabi', 'Mirpur 10', 'Mirpur 11', 'Mirpur 12'], verified: true, prices: 'all', offerEvery: 5 },
    'PS-3': { disc: 9, minOrder: 5000, credit: 0, deliversTo: ['Mirpur 1', 'Mirpur 2', 'Mirpur 10'], verified: true, prices: 'connected', offerEvery: 0 },
    'PS-4': { extra: ['Beximco', 'Healthcare'], disc: 11, minOrder: 1000, credit: 7, deliversTo: ['Kazipara', 'Mirpur 10', 'Shewrapara'], verified: false, prices: 'all', offerEvery: 3 },
    'PS-5': { disc: 13, minOrder: 3000, credit: 30, deliversTo: ['Uttara', 'Airport'], verified: true, prices: 'request', offerEvery: 6 },
    'PS-6': { extra: ['Square', 'Beximco', 'Renata'], disc: 10, minOrder: 1200, credit: 0, deliversTo: ['Mirpur 11', 'Mirpur 10', 'Pallabi'], verified: true, prices: 'all', offerEvery: 4 },
};
const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** The shop's own area (for "আমার এলাকায় ডেলিভারি" / nearest). */
export function shopArea(st) {
    const a = `${st.stk_settings?.profile?.address || ''} ${(st.stk_outlets || []).find((o) => o.id === 'main')?.address || ''}`;
    const known = Object.values(TERMS).flatMap((t) => t.deliversTo);
    return known.find((x) => a.toLowerCase().includes(x.toLowerCase())) || 'Mirpur 10';
}

/** Platform suppliers with terms + whether this shop is already connected / has them in its list. */
export function marketSuppliers(st) {
    const req = st.stk_connectRequests || [];
    return (st.stk_platformSuppliers || []).map((p) => {
        const t = TERMS[p.id] || { disc: 10, minOrder: 1500, credit: 0, deliversTo: [p.area], verified: false, prices: 'all', offerEvery: 0 };
        const cr = req.find((r) => r.platformId === p.id);
        const mine = (st.suppliers || []).find((s) => s.phone && norm(s.phone) === norm(p.phone));
        // demo: a few more companies each so one medicine has several suppliers (real build: the supplier's own catalog)
        const companies = [...new Set([...(p.companies || []), ...(t.extra || [])])];
        const connected = cr?.status === 'connected' || mine?.status === 'connected';
        const row = { ...p, ...t, ...(p.deliversTo ? { deliversTo: coveredNames(st.adm_locations, p.deliversTo) } : {}), companies, connected };
        const key = supplierKey(p.phone);
        return { ...row, services: servicesOf(st, key, supplierAutoServices(row)), phoneShown: seen(st, 'supplier', key, 'phone', connected ? 'myPharmacy' : 'pharmacy'), pending: cr?.status === 'pending', declined: !connected && cr?.status === 'declined' ? { reason: cr.reason, at: cr.decidedAt } : null, mine: mine || null, requestId: cr?.id };
    });
}

/**
 * Said no to us → up to 2 others that carry the same companies and deliver here (most shared companies, then rating).
 * Used on the card and in the bell notice, so the shop never stops at a "no".
 */
export function similarSuppliers(st, platformId, n = 2) {
    const all = marketSuppliers(st);
    const me = all.find((s) => s.id === platformId);
    if (!me) return [];
    const area = shopArea(st);
    return all
        .filter((s) => s.id !== platformId && !s.declined && s.deliversTo.includes(area))
        .map((s) => ({ s, shared: s.companies.filter((c) => me.companies.includes(c)).length }))
        .filter((x) => x.shared > 0)
        .sort((a, b) => b.shared - a.shared || b.s.rating - a.s.rating)
        .slice(0, n)
        .map((x) => x.s);
}

/** Can this shop see the supplier's rates? (supplier's own choice) */
export const pricesVisible = (s) => s.prices === 'all' || (s.prices === 'connected' && s.connected);

/**
 * One medicine → every supplier that carries it (by company): trade rate per its first pack unit, % off MRP, offer.
 * med: a master row (or a shop medicine with globalId).
 */
export function quotesFor(st, med) {
    if (!med) return [];
    const pack = med.pack?.length ? med.pack : [{ unit: 'Box', base: 100 }];
    const unit = pack[0];
    const mrpUnit = (med.mrp || 0) * unit.base;
    return marketSuppliers(st)
        .filter((s) => s.companies.some((c) => norm(c) === norm(med.company)))
        .map((s) => {
            const h = hash(`${s.id}-${med.id}`);
            const disc = Math.round((s.disc + ((h % 5) - 2) * 0.5) * 10) / 10; // ±1% per medicine
            const rate = Math.round(mrpUnit * (1 - disc / 100));
            const offer = s.offerEvery && h % s.offerEvery === 0 ? { buy: 10, free: 1, text: `১০ ${unitBn(unit.unit)} কিনলে ১ ফ্রি` } : null;
            return { supplier: s, unit: unit.unit, rate, disc, mrpUnit, offer, effective: offer ? Math.round((rate * offer.buy) / (offer.buy + offer.free)) : rate };
        });
}

const UNIT_BN = { Box: 'বক্স', Strip: 'স্ট্রিপ', Bottle: 'বোতল', Carton: 'কার্টন', Vial: 'ভায়াল', Tablet: 'ট্যাবলেট', Capsule: 'ক্যাপসুল' };
export const unitBn = (u) => UNIT_BN[u] || u;

/** Medicines a supplier carries (for "সাপ্লায়ার দিয়ে" view). */
export const catalogOf = (st, s) => masterOf(st).filter((m) => s.companies.some((c) => norm(c) === norm(m.company)));
