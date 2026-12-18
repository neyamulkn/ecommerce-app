// One event → both books. When the pharmacy buys from / pays / returns to a connected supplier, the same row is
// written to that supplier's portal (invoice / collection / credit note) and its outstanding for our shop moves
// by the same amount — so "বাকি" is always the same number on both sides.
// Demo: the supplier portal is supplier 1 (Rahman Medicine Distribution); it sees our shop as outlet o1.
// Backend: one `supplier_ledger_entries` table read by both tenants (suppliers.md §7) — no copying.

import { supplierUser } from './trade';

export const OUR_OUTLET = 'o1';
const now = () => new Date().toISOString();
const round = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Does this pharmacy-side supplier have a live book in the supplier portal? */
export const sharesBook = (supplierId) => Number(supplierId) === supplierUser;

const bump = (s, delta) =>
    // Not clamped: below zero = the pharmacy paid in advance (same number as the pharmacy's negative due).
    (s.supplierOutletBook || []).map((o) => (o.id === OUR_OUTLET ? { ...o, outstanding: round((o.outstanding || 0) + delta), lastOrder: delta > 0 ? now().slice(0, 10) : o.lastOrder } : o));

const ourName = (s) => (s.supplierOutletBook || []).find((o) => o.id === OUR_OUTLET)?.name || 'Shifa Pharmacy';

/** Purchase / goods received: supplier gets an invoice (+ a collection for the part paid at once). */
export function supBill(s, { supplierId, total, paid = 0, ref, poId = null, method = 'Cash', ids }) {
    if (!sharesBook(supplierId) || !(total > 0)) return {};
    const pay = Math.min(round(paid), round(total));
    return {
        sup_invoices: [{ id: ids.inv, outletId: OUR_OUTLET, pharmacy: ourName(s), amount: round(total), paid: pay, at: now(), poId, ref, fromPharmacy: true }, ...(s.sup_invoices || [])],
        sup_collections: pay > 0 ? [{ id: ids.col, outletId: OUR_OUTLET, pharmacy: ourName(s), amount: pay, method, by: 'ফার্মেসি (কেনার সময়)', at: now(), ref, fromPharmacy: true }, ...(s.sup_collections || [])] : s.sup_collections,
        supplierOutletBook: bump(s, round(total) - pay),
    };
}

/** Pharmacy paid the supplier: shows as a collection on the supplier side. */
export function supPaid(s, { supplierId, amount, method = 'Cash', ref = '', id }) {
    if (!sharesBook(supplierId) || !(amount > 0)) return {};
    return {
        sup_collections: [{ id, outletId: OUR_OUTLET, pharmacy: ourName(s), amount: round(amount), method, by: 'ফার্মেসি দিয়েছে', at: now(), ref, fromPharmacy: true }, ...(s.sup_collections || [])],
        supplierOutletBook: bump(s, -round(amount)),
    };
}

/** Return / expiry claim / challan credit: a credit note on the supplier side. */
export function supCredit(s, { supplierId, amount, ref, kind = 'return', id, medicineId }) {
    if (!sharesBook(supplierId) || !(amount > 0)) return {};
    // company = whose medicine it is → the supplier can claim it back from that company (companies page).
    const company = s.medicines?.find((m) => m.id === medicineId)?.company || null;
    return {
        sup_creditNotes: [{ id, ref, pharmacy: ourName(s), amount: round(amount), kind, at: now(), fromPharmacy: true, medicineId, company }, ...(s.sup_creditNotes || [])],
        supplierOutletBook: bump(s, -round(amount)),
    };
}

/** Both numbers for the "দুই খাতা মিলেছে" check. null when the supplier has no portal book. */
export function bookMatch(s, supplierId) {
    if (!sharesBook(supplierId)) return null;
    const ours = round(s.suppliers.find((x) => x.id === Number(supplierId))?.due || 0);
    const theirs = round((s.supplierOutletBook || []).find((o) => o.id === OUR_OUTLET)?.outstanding || 0);
    return { ours, theirs, same: Math.abs(ours - theirs) < 1 };
}
