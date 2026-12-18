// One pharmacy's খাতা from the first day — every bill (+), every payment and credit note (−), a running বাকি after each
// line, ending exactly at today's বাকি (supplierOutletBook[].outstanding). Owner 2026-11-27: "first theke last sob kisu
// record … hisab nikas details". Used by: the pharmacy page (পেমেন্ট tab) and হিসাব → খাতা (one shop = its own balance).
//   · শুরুর বাকি  — what the shop owed before this book (from the old khata, set when the shop was added). It is not
//                  typed anywhere, so it is worked out: today's বাকি − (bills − payments − credit notes).
//   · payments that do not count yet (pharmacy has not said "ঠিক আছে", cheque not cleared, bounced, cancelled as wrong)
//     are shown with their state but move nothing — the same rule the বাকি itself follows.
//   · a corrected entry keeps its fixes [{ at, by, from, to, reason }] — the line shows the right amount + "ঠিক করা".
// Real build: GET /api/v1/supplier/pharmacies/{id}/ledger?from=&to=&kind=&page= (opening balance + running sum in SQL).

import { lx } from '../../lib/format';
import { payHow } from './CollectForm';

/** Does this payment take money off the বাকি now? (plain cash / bKash = yes; waiting / bounced / cancelled = no) */
export const counts = (c) => !c.status || c.status === 'confirmed';

const PAY_STATE = () => ({ pending: lx('নিশ্চিতের অপেক্ষায়', 'waiting to confirm'), bounced: lx('চেক ফেরত', 'cheque bounced'), disputed: lx('ফার্মেসি মানেনি', 'pharmacy disputed'), void: lx('ভুল — বাতিল', 'wrong — cancelled') });

export const notesOf = (s, o) => (s.sup_creditNotes || []).filter((c) => !c.own && (c.outletId ? c.outletId === o.id : c.pharmacy === o.name));

/** → rows oldest first: { id, at, kind: opening|bill|pay|credit, rec, text, who, dr, cr, amt, state?, fixed?, bal } */
export function shopLedger(s, o) {
    const rows = [
        ...(s.sup_invoices || [])
            .filter((b) => b.outletId === o.id)
            .map((b) => ({ id: b.id, at: b.at, kind: 'bill', rec: { type: 'bill', id: b.id }, text: `${lx('বিল', 'Bill')} ${b.id}${b.memo ? lx(' · মেমো', ' · memo') : ''}`, who: b.takenBy || null, dr: b.amount || 0, cr: 0, amt: b.amount || 0, state: b.void ? lx('ভুল — বাতিল', 'wrong — cancelled') : null, fixed: !!b.fixes?.length })),
        ...(s.sup_collections || [])
            .filter((c) => c.outletId === o.id)
            .map((c) => ({ id: c.id, at: c.at, kind: 'pay', rec: { type: 'pay', id: c.id }, text: `${lx('টাকা পাওয়া', 'Money received')} · ${payHow(c)}`, who: c.by || null, dr: 0, cr: counts(c) ? c.amount || 0 : 0, amt: c.amount || 0, state: counts(c) ? null : PAY_STATE()[c.status] || c.status, fixed: !!c.fixes?.length })),
        ...notesOf(s, o).map((c) => ({ id: c.id, at: c.at, kind: 'credit', rec: { type: 'credit', id: c.id }, text: `${lx('ক্রেডিট নোট', 'Credit note')} ${c.id}${c.ref ? ` · ${c.ref}` : ''}`, who: null, dr: 0, cr: c.amount || 0, amt: c.amount || 0 })),
    ].sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const net = rows.reduce((a, r) => a + r.dr - r.cr, 0);
    const opening = Math.round((o.outstanding || 0) - net);
    if (opening) {
        const at = rows[0] ? new Date(new Date(rows[0].at).getTime() - 864e5).toISOString() : o.since || new Date().toISOString();
        rows.unshift({ id: `opening-${o.id}`, at, kind: 'opening', text: lx('শুরুর বাকি — এই খাতা খোলার আগের হিসাব', 'Opening due — before this book'), who: null, dr: Math.max(0, opening), cr: Math.max(0, -opening), amt: Math.abs(opening) });
    }
    let bal = 0;
    for (const r of rows) r.bal = Math.round((bal += r.dr - r.cr) * 100) / 100;
    return rows;
}
