// Prices for the MR's "অর্ডার নিন" — the way a distributor really sells:
//   catalog rate (box) → loose unit (÷ pack, + the loose % from "নিয়ম") → the shop's standing discount (set once:
//   the shop's general %, a company's own % — Square 1%, Beximco 3% — or one medicine's own %) → a live offer on that medicine (৫% ছাড়) → an optional per-line cut (−১ / −২ / −৫ % or own
//   price). The supplier's floor ("সর্বনিম্ন দাম" = std − floorPct%) stops an MR from selling below it; the owner may.
//   Scheme offers (১০ বক্সে ১ ফ্রি) add free quantity in the offer's unit — on save the free goods ride in the
//   quantity and the unit rate drops to match (same as the order card, docs/cross/order-deal.md).
// Real build: docs/backend/changes-2026-11-16.md §9.

import { unitBase } from '../../lib/format';
import { floorRate, liveOfferFor, priceAfter, shopPctFor as sharedShopPct, unitsFor } from '../../mock/slices/orderDeal';
import { ME } from './util';

const r2 = (n) => Math.round(n * 100) / 100;
/** Prices people say aloud: whole taka for a box (৳৫০+), paisa only for a strip / piece. */
const price = (n) => (n >= 50 ? Math.round(n) : r2(n));

/** The shop's general standing discount % (0 when none). */
export const shopPctOf = (outlet) => Number(outlet?.discountPct) || 0;

/**
 * The shop's standing discount for ONE medicine (medicine → company → shop). Lives in mock/slices/orderDeal.js so
 * the pharmacy's buy list and order cards show exactly the same price (`shopRate`).
 */
export const shopPctFor = sharedShopPct;

/** Units this supplier sells the medicine in (its own "নিয়ম": only box / box + strip / all). */
export const unitsOf = (s, med) => unitsFor(s, ME, med);

/** Live offer on this medicine for this shop (scheme or % off), or null. */
export const offerFor = liveOfferFor;

/** What this shop took this medicine in last time (unit), so the MR rarely touches the unit. */
export function lastUnitOf(s, outlet, onApp, medicineId) {
    const po = [...(s.purchaseOrders || [])]
        .filter((p) => p.supplierId === ME && (onApp ? p.pharmacyId === 'shifa' : p.outletId === outlet?.id) && p.lines?.some((l) => l.medicineId === medicineId))
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    return po?.lines.find((l) => l.medicineId === medicineId)?.unit || null;
}

/** Price of one unit before the line's own cut: std (unit) − shop % − offer %. */
export function baseRate(s, med, unit, shopPct, offer) {
    return priceAfter(s, ME, med, unit, shopPct, offer);
}

/** Final unit price of a line { unit, cutPct?, ownRate? }. */
export function lineRate(s, med, l, shopPct, offer) {
    if (l.ownRate != null && l.ownRate !== '') return r2(Number(l.ownRate) || 0);
    return price(baseRate(s, med, l.unit, shopPct, offer) * (1 - (Number(l.cutPct) || 0) / 100));
}

/** Lowest unit price the supplier's rule allows (never shown to the shop). */
export const floorOf = (s, med, unit) => floorRate(s, ME, med, unit);

/** Free quantity from a scheme offer, only in the offer's own unit. */
export function freeQty(offer, l) {
    if (offer?.kind !== 'scheme' || offer.unit !== l.unit || !(offer.buyQty > 0)) return 0;
    return Math.floor((Number(l.qty) || 0) / offer.buyQty) * (Number(offer.freeQty) || 0);
}

/** "২ বক্স = ২০ স্ট্রিপ = ২০০ ট্যাবলেট" parts: [{ unit, qty }] from the chosen unit down to the smallest. */
export function packLadder(med, unit, qty) {
    const base = unitBase(med, unit) * (Number(qty) || 0);
    const from = med.pack.findIndex((p) => p.unit === unit);
    return med.pack.slice(Math.max(0, from)).map((p) => ({ unit: p.unit, qty: r2(base / p.base) }));
}

/** % below MRP for a unit price (MRP is per base unit in the master). */
export const mrpOff = (med, unit, rate) => {
    const mrp = (Number(med.mrp) || 0) * unitBase(med, unit);
    return mrp ? Math.round((1 - rate / mrp) * 1000) / 10 : 0;
};
