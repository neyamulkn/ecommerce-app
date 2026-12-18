// ভুল ঠিক করা — one place for "something was entered wrong" (owner 2026-11-23). Reference: core /admin/crm/leads
// (bulk bar, skip-with-reason, server re-checks each record) — but NOT its hard delete. Rules:
//   • money / stock records are never deleted: "বাতিল" reverses their effect, the row stays (struck through) with
//     who / when / why, and a line goes to the audit log (stk_audit → Staff page).
//   • a closed month (Finance → মাস শেষ) can't be changed — fix it with a new entry today.
//   • lists (medicine / customer / supplier) are "লিস্ট থেকে সরান" (archived: true), only when nothing is open
//     (stock 0 / due 0); history stays and "ফিরিয়ে আনুন" brings it back.
//   • bulk = all-or-nothing per record set in ONE state update; each skipped record says why.
// Expenses / incomes already have this (finance.js fin_editEntry → fin_edits).
// Real build: POST /pharmacy/{purchases|due-collections}/{id}/void, PATCH /pharmacy/sales/{id}/customer,
//             POST /pharmacy/{medicines|customers|suppliers}/archive {ids, archived} — each in a DB transaction.

import { accountFor } from './pharmacyStock';
import { monthClosed } from './finance';
import { supCredit, sharesBook, OUR_OUTLET } from '../supplierSync';
import { billDueOf } from './pharmacySales';

const now = () => new Date().toISOString();
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const who = (s) => s.session?.userName || 'Hasan Ali';
const audit = (s, action, detail) => [{ id: `AU-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, at: now(), who: who(s), action, detail }, ...(s.stk_audit || [])];
const stockLeft = (s, medicineId) => (s.batches || []).filter((b) => b.medicineId === medicineId).reduce((a, b) => a + Math.max(0, b.qty || 0), 0);

/** Can this purchase bill still be cancelled? → { ok, blocked: [{ medicineId, batch, need, left }] } */
export function purchaseVoidCheck(s, purchaseId) {
    const p = (s.purchases || []).find((x) => x.id === purchaseId);
    if (!p) return { ok: false, why: 'পুরনো বিল — এখানে বাতিল হয় না', blocked: [] };
    if (p.voided) return { ok: false, why: 'আগেই বাতিল', blocked: [] };
    if (monthClosed(s, p.at)) return { ok: false, why: 'এই মাসের হিসাব বন্ধ — সাপ্লায়ারকে ফেরত দিন', blocked: [] };
    const moves = (s.movements || []).filter((m) => m.ref === purchaseId && m.type === 'Purchase');
    const blocked = moves
        .map((m) => {
            const left = (s.batches || []).filter((b) => b.medicineId === m.medicineId && b.batch === m.batch).reduce((a, b) => a + Math.max(0, b.qty || 0), 0);
            return { medicineId: m.medicineId, batch: m.batch, need: m.qty, left };
        })
        .filter((x) => x.left < x.need);
    return { ok: !blocked.length && moves.length > 0, why: blocked.length ? 'এই বিলের কিছু মাল বিক্রি হয়ে গেছে' : moves.length ? '' : 'এই বিলে স্টকের হিসাব নেই', blocked, moves };
}

export default {
    seed: () => ({}),
    actions: ({ setState, getState, notify, nextId }) => ({
        /** কেনার বিল বাতিল: stock of THIS bill's batches goes out, the supplier's due drops by the bill total (what was
         *  already paid stays with the supplier as advance), a connected supplier gets a credit note (both books equal). */
        fix_voidPurchase: (purchaseId, reason) => {
            const s0 = getState();
            const chk = purchaseVoidCheck(s0, purchaseId);
            if (!chk.ok) {
                notify(chk.why || 'বাতিল করা যাবে না', 'error');
                return chk;
            }
            const p = s0.purchases.find((x) => x.id === purchaseId);
            const vid = nextId('PV');
            setState((s) => {
                let batches = s.batches.map((b) => ({ ...b }));
                const outMoves = [];
                for (const m of chk.moves) {
                    let need = m.qty;
                    for (const b of batches) {
                        if (need <= 0) break;
                        if (b.medicineId !== m.medicineId || b.batch !== m.batch || b.qty <= 0) continue;
                        const take = Math.min(b.qty, need);
                        b.qty -= take;
                        need -= take;
                    }
                    outMoves.push({ id: nextId('MV'), at: now(), medicineId: m.medicineId, batch: m.batch, qty: -m.qty, type: 'Purchase Void', ref: vid });
                }
                return {
                    ...s,
                    batches,
                    movements: [...outMoves, ...s.movements],
                    purchases: s.purchases.map((x) => (x.id === purchaseId ? { ...x, voided: { id: vid, at: now(), by: who(s), reason } } : x)),
                    suppliers: s.suppliers.map((sp) => (sp.id === p.supplierId ? { ...sp, due: r2(sp.due - p.total) } : sp)),
                    ...supCredit(s, { supplierId: p.supplierId, amount: p.total, ref: purchaseId, kind: 'void', id: nextId('CN') }),
                    stk_audit: audit(s, 'Purchase void', `${purchaseId} ৳${p.total} — ${reason}`),
                };
            });
            notify(p.paid > 0 ? `${purchaseId} বাতিল — স্টক কমেছে; আগে দেওয়া ৳${p.paid} সাপ্লায়ারের কাছে জমা থাকল` : `${purchaseId} বাতিল — স্টক ও সাপ্লায়ারের বাকি আগের মতো`);
            return { ok: true, id: vid };
        },

        /** বাকি আদায় বাতিল (typed 5000 for 500): a reversing row keeps every sum right; the customer's due / advance return. */
        fix_voidCollection: (dcId, reason) => {
            const s0 = getState();
            const dc = (s0.dueCollections || []).find((x) => x.id === dcId);
            if (!dc || dc.voided || dc.reverses) return notify('এটা বাতিল করা যাবে না', 'error');
            if (monthClosed(s0, dc.at)) return notify('এই মাসের হিসাব বন্ধ — আজকের তারিখে ঠিক করার লেখা দিন', 'error');
            const adv = dc.advance || 0;
            const toDue = r2(dc.amount - adv);
            const acc = accountFor(dc.method || 'Cash', s0.stk_accounts || []);
            setState((s) => ({
                ...s,
                customers: s.customers.map((c) => (c.id === dc.customerId ? { ...c, due: r2((c.due || 0) + toDue), advance: Math.max(0, r2((c.advance || 0) - adv)) } : c)),
                dueCollections: [
                    { id: nextId('DC'), at: now(), customerId: dc.customerId, amount: -dc.amount, method: dc.method, by: who(s), reverses: dcId, note: `বাতিল — ${reason}` },
                    ...s.dueCollections.map((x) => (x.id === dcId ? { ...x, voided: { at: now(), by: who(s), reason } } : x)),
                ],
                stk_payments: [{ id: nextId('PAY'), at: now(), dir: 'out', partyType: 'customer', partyId: dc.customerId, amount: dc.amount, method: dc.method, ref: dcId, note: `বাকি আদায় বাতিল — ${reason}` }, ...(s.stk_payments || [])],
                stk_accounts: (s.stk_accounts || []).map((a) => (a.id === acc ? { ...a, balance: r2(a.balance - dc.amount) } : a)),
                stk_audit: audit(s, 'Collection void', `${dcId} ৳${dc.amount} — ${reason}`),
            }));
            notify(`৳${dc.amount} জমা বাতিল — কাস্টমারের বাকি আগের মতো`);
        },

        /**
         * টাকা দেওয়ায় ভুল (owner 2026-11-27): a payment to a supplier written with the wrong amount (৳5,000 for ৳500) or
         * twice. The row stays with fixes [{ at, by, from, to, reason }] (to 0 = voided); what was over-written comes back
         * to the account it went out of and onto the দেনা. A supplier on the app shares the book → its collection row
         * gets the same fix and the same বাকি move, so "দুই খাতা মিলেছে" still holds and the supplier sees who fixed it.
         * Closed month → no (fix with a new entry today). POST /pharmacy/payments/{id}/fix { amount, reason }.
         */
        fix_supplierPayment: (payId, toAmount, reason) => {
            const s0 = getState();
            const p = (s0.stk_payments || []).find((x) => x.id === payId);
            if (!p || p.partyType !== 'supplier' || p.dir !== 'out' || p.voided) return notify('এটা ঠিক করা যাবে না', 'error'), false;
            if (monthClosed(s0, p.at)) return notify('এই মাসের হিসাব বন্ধ — আজকের তারিখে ঠিক করার লেখা দিন', 'error'), false;
            const from = r2(p.amount);
            const to = r2(Math.max(0, Number(toAmount) || 0));
            if (to === from) return false;
            const back = r2(from - to); // + = we wrote more than we paid → back to the account and onto the দেনা
            const acc = accountFor(p.method || 'Cash', s0.stk_accounts || []);
            const fix = { at: now(), by: who(s0), from, to, reason: reason || '' };
            const key = p.ref || p.id; // supPaid wrote the supplier-side row with this ref
            // the supplier's own row for this payment; without it their বাকি is not touched (it would move with nothing in
            // their khata to explain it) — the "দুই খাতা মিলেছে" check then shows the gap to talk about
            const mirror = sharesBook(p.partyId) ? (s0.sup_collections || []).find((c) => c.fromPharmacy && c.ref === key && c.status !== 'void') : null;
            setState((s) => ({
                ...s,
                stk_payments: s.stk_payments.map((x) => (x.id === payId ? { ...x, amount: to, fixes: [fix, ...(x.fixes || [])], ...(to ? {} : { voided: { at: now(), by: who(s), reason } }) } : x)),
                stk_accounts: (s.stk_accounts || []).map((a) => (a.id === acc ? { ...a, balance: r2(a.balance + back) } : a)),
                suppliers: s.suppliers.map((sp) => (sp.id === p.partyId ? { ...sp, due: r2((sp.due || 0) + back) } : sp)),
                ...(mirror
                    ? {
                          sup_collections: (s.sup_collections || []).map((c) => (c.id === mirror.id ? { ...c, amount: to, fixes: [{ ...fix, by: `${fix.by} (ফার্মেসি)` }, ...(c.fixes || [])], ...(to ? {} : { status: 'void' }) } : c)),
                          supplierOutletBook: (s.supplierOutletBook || []).map((o) => (o.id === OUR_OUTLET ? { ...o, outstanding: r2((o.outstanding || 0) + back) } : o)),
                      }
                    : {}),
                stk_audit: audit(s, 'Supplier payment fix', `${payId} ৳${from} → ৳${to} — ${reason}`),
            }));
            notify(to ? `৳${from} → ৳${to} ঠিক করা হলো — দেনা ${back > 0 ? 'বাড়ল' : 'কমল'} ৳${Math.abs(back)}${mirror ? ', সাপ্লায়ারের খাতাতেও' : sharesBook(p.partyId) ? ' — সাপ্লায়ারের খাতায় এই টাকা পাওয়া যায়নি, তাদের জানান' : ''}` : `টাকা দেওয়া বাতিল — দেনা আগের মতো${mirror ? ', সাপ্লায়ারের খাতাতেও' : ''}`);
            return true;
        },

        /** বাকির বিলে ভুল কাস্টমার: the bill's unpaid part moves to the right person's khata. */
        fix_moveSaleCustomer: (saleId, toId, reason) => {
            const s0 = getState();
            const sale = (s0.sales || []).find((x) => x.id === saleId);
            if (!sale || sale.voided || sale.customerId === toId) return;
            const due = billDueOf(sale, s0.sales_returns || []);
            setState((s) => ({
                ...s,
                sales: s.sales.map((x) => (x.id === saleId ? { ...x, customerId: toId, customerMoved: { from: sale.customerId, at: now(), by: who(s), reason } } : x)),
                customers: s.customers.map((c) => (c.id === sale.customerId && c.id !== 0 ? { ...c, due: Math.max(0, r2((c.due || 0) - due)) } : c.id === toId && toId !== 0 ? { ...c, due: r2((c.due || 0) + due) } : c)),
                stk_audit: audit(s, 'Sale customer', `${saleId}: ${s.customers.find((c) => c.id === sale.customerId)?.name} → ${s.customers.find((c) => c.id === toId)?.name}${due ? ` (বাকি ৳${due})` : ''} — ${reason}`),
            }));
            notify(due ? `বিলের বাকি ৳${due} ঠিক কাস্টমারের খাতায় গেল` : 'বিলের কাস্টমার বদলানো হলো');
        },

        /**
         * লিস্ট থেকে সরান / ফিরিয়ে আনুন — kind 'medicine' | 'customer' | 'supplier', many ids at once.
         * Returns { done, skipped: [{ id, name, why }] } (the core bulk-action contract).
         */
        fix_archive: (kind, ids, archived = true) => {
            const s0 = getState();
            const key = { medicine: 'medicines', customer: 'customers', supplier: 'suppliers' }[kind];
            const rows = (s0[key] || []).filter((x) => ids.includes(x.id));
            const nameOf = (x) => x.brand || x.name;
            const why = (x) => {
                if (!archived) return '';
                if (kind === 'medicine' && stockLeft(s0, x.id) > 0) return 'স্টক আছে';
                if (kind === 'customer' && x.id === 0) return 'সাধারণ কাস্টমার';
                if (kind === 'customer' && (x.due || 0) > 0.009) return `বাকি ৳${r2(x.due)}`;
                if (kind === 'supplier' && Math.abs(x.due || 0) > 0.009) return x.due > 0 ? `দেনা ৳${r2(x.due)}` : `অগ্রিম ৳${r2(-x.due)}`;
                return '';
            };
            const skipped = rows.filter((x) => why(x)).map((x) => ({ id: x.id, name: nameOf(x), why: why(x) }));
            const okIds = rows.filter((x) => !why(x)).map((x) => x.id);
            if (okIds.length)
                setState((s) => ({
                    ...s,
                    [key]: s[key].map((x) => (okIds.includes(x.id) ? { ...x, archived: archived ? { at: now(), by: who(s) } : undefined } : x)),
                    stk_audit: audit(s, archived ? 'List remove' : 'List restore', `${kind}: ${rows.filter((x) => okIds.includes(x.id)).map(nameOf).join(', ')}`),
                }));
            const label = archived ? 'লিস্ট থেকে সরানো হলো' : 'আবার লিস্টে আনা হলো';
            notify(okIds.length ? `${okIds.length}টা ${label}${skipped.length ? ` · ${skipped.length}টা বাদ` : ''}` : `কিছুই সরানো যায়নি — ${skipped.map((x) => `${x.name}: ${x.why}`).join(', ')}`, okIds.length ? 'success' : 'error');
            return { done: okIds.length, skipped };
        },
    }),
};
