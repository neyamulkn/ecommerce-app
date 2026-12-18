// What is still owed on each purchase bill — ONE rule for কেনার খাতা, the supplier page and the bill drawer
// (owner check 2026-11-28: ৳3,020 was paid yet the bill still said "দেনা ৳3,020" and offered "টাকা দিন" again).
//
// The supplier's দেনা (suppliers[].due) is the truth — every writer already keeps it right (payments, cheques, bounced
// cheques, returns, claims, the supplier's own book). The bills only show how that দেনা is spread:
//   1. what was unpaid on each bill when it was bought (total − paid at purchase),
//   2. a return made against a bill (stk_purchaseReturns.purchaseId) comes off THAT bill first,
//   3. a payment made from a bill (stk_payments.billId — "এই বিলের টাকা") comes off THAT bill first,
//   4. anything else that lowered the দেনা clears the OLDEST bills first (how a shop and its SR settle a khata).
// So Σ bill dues always equals the supplier's দেনা (any দেনা older than the bills = `before`, shown on its own line).
// Real build: payment_allocations (payment_id, purchase_id, amount) written by the server with this same order.

const r2 = (n) => Math.round(n * 100) / 100;

/** Map billId → { due, paid, returned, settled: [{ kind: 'return'|'pay'|'old', id?, at?, amount }] } + per-supplier `before`. */
export function billDueMap(st) {
    const out = new Map();
    const before = new Map();
    const bills = [...(st.purchases || []), ...(st.stk_pastPurchases || [])].filter((p) => !p.voided);
    const bySup = new Map();
    for (const p of bills) bySup.set(p.supplierId, [...(bySup.get(p.supplierId) || []), p]);
    for (const [sid, list] of bySup) {
        const sup = (st.suppliers || []).find((s) => s.id === sid);
        const rows = list
            .map((p) => ({ p, open: Math.max(0, r2((p.total || 0) - (p.paid || 0))), cut: 0, settled: [] }))
            .sort((a, b) => String(a.p.at).localeCompare(String(b.p.at))); // oldest first
        const sum0 = rows.reduce((a, x) => a + x.open, 0);
        const target = Math.max(0, sup?.due ?? sum0);
        let R = Math.max(0, r2(sum0 - target)); // what was cleared after the bills were bought
        before.set(sid, Math.max(0, r2(target - sum0)));
        const take = (row, amount, entry) => {
            const x = Math.min(amount, row.open - row.cut, R);
            if (x <= 0.009) return;
            row.cut = r2(row.cut + x);
            R = r2(R - x);
            row.settled.push({ ...entry, amount: x });
        };
        const byId = new Map(rows.map((x) => [x.p.id, x]));
        // 2 · returns against a bill
        for (const rt of (st.stk_purchaseReturns || []).filter((x) => x.supplierId === sid && byId.has(x.purchaseId)).sort((a, b) => String(a.at).localeCompare(String(b.at))))
            take(byId.get(rt.purchaseId), rt.value || 0, { kind: 'return', id: rt.id, at: rt.at });
        // 3 · payments made from a bill
        for (const pay of (st.stk_payments || []).filter((x) => x.partyType === 'supplier' && x.partyId === sid && x.dir === 'out' && byId.has(x.billId)).sort((a, b) => String(a.at).localeCompare(String(b.at))))
            take(byId.get(pay.billId), pay.amount || 0, { kind: 'pay', id: pay.id, at: pay.at, method: pay.method });
        // 4 · the rest — oldest bill first
        for (const row of rows) take(row, Infinity, { kind: 'old' });
        for (const row of rows) {
            const returned = row.settled.filter((x) => x.kind === 'return').reduce((a, x) => a + x.amount, 0);
            out.set(row.p.id, { due: r2(row.open - row.cut), paid: r2((row.p.paid || 0) + row.cut - returned), returned: r2(returned), settled: row.settled });
        }
    }
    out.before = before;
    return out;
}

/** One bill's due (voided = 0). Pass the map when there are many bills. */
export const billDueOf = (st, p, map = billDueMap(st)) => (p?.voided ? 0 : map.get(p?.id)?.due ?? Math.max(0, (p?.total || 0) - (p?.paid || 0)));
