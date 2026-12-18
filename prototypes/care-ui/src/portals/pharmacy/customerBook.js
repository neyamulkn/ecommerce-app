// One customer's buying, worked out once — the quick drawer (CustomerPeek) and the full page (CustomerProfile) both read
// this, so a number is never counted twice in two ways (owner 2026-11-27: "napa koto bar, koto qty, seclo …").
//   customerBills → every bill: today's bills (sales, every outlet, lines via saleLines) + the older visits from before
//                   the app (cw_visits — sample "নমুনা", the same visits "আসা কমেছে" reads; their money is already inside
//                   the finance day totals, so they are NOT in `sales`)
//   customerMeds  → one row per medicine: কতবার · মোট কত (in the unit they buy) · শেষ কবে · কত দিন পরপর · আবার লাগবে?
//   customerSums  → মোট কেনা · কতবার এসেছেন · প্রথম / শেষ · এই মাসে
// Real build: GET /api/v1/pharmacy/customers/{id}/medicines?from=&to= (GROUP BY medicine_id over sale_items).

import { allOf } from '../../lib/outlets';
import { saleLines } from '../../mock/slices/pharmacySales';
import { unitBase } from '../../lib/format';

const DAY = 864e5;
const r2 = (n) => Math.round((n || 0) * 100) / 100;

/** → [{ id, at, total, paid, method, old?, voided?, rxId?, lines: [{ medicineId, m, qty, unit, baseQty, amount }] }] newest first */
export function customerBills(st, c) {
    if (!c) return [];
    const med = st.medicineById;
    const withUnit = (l) => {
        const m = med(l.medicineId);
        const unit = l.unit || m?.pack?.[m.pack.length - 1]?.unit || 'Piece';
        const qty = l.qty ?? (m ? r2((l.baseQty || 0) / unitBase(m, unit)) : l.baseQty);
        // whole taka per line (a bill is paid in taka; pro-rated lines came out as ৳১৯১.৯৪)
        return { medicineId: l.medicineId, m, unit, qty, baseQty: l.baseQty ?? (m ? qty * unitBase(m, unit) : qty), amount: l.amount != null ? Math.round(l.amount) : l.amount };
    };
    const live = allOf(st, 'sales')
        .filter((x) => x.customerId === c.id)
        .map((x) => ({ id: x.id, at: x.at, total: x.total || 0, paid: x.paid || 0, method: x.method, voided: !!x.voided, rxId: x.rxId, outletId: x.outletId, lines: saleLines(x, st.sales_seedLines, med).map(withUnit) }));
    const old = (st.cw_visits || [])
        .filter((v) => v.customerId === c.id)
        .map((v, i) => {
            const lines = (v.lines || []).map((l) => {
                const m = med(l.medicineId);
                return { ...l, baseQty: m ? l.qty * unitBase(m, l.unit) : l.qty };
            });
            return { id: `OLD-${c.id}-${i + 1}`, at: v.at, total: v.amount || 0, paid: v.amount || 0, method: null, old: true, lines: saleLines({ total: v.amount, lines }, null, med).map(withUnit) };
        });
    return [...live, ...old].sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/**
 * One row per medicine. gap = the usual days between two purchases (needs 3+ purchases); dueAgain = it has been that
 * long again (the shop can offer it before the customer goes elsewhere). from (Date) narrows the period.
 */
export function customerMeds(bills, { from = null } = {}) {
    const g = {};
    for (const b of bills) {
        if (b.voided || (from && new Date(b.at) < from)) continue;
        for (const l of b.lines) {
            if (!l.m) continue;
            const r = (g[l.medicineId] ||= { id: l.medicineId, m: l.m, bills: [], base: 0, amount: 0 });
            r.bills.push({ id: b.id, at: b.at, qty: l.qty, unit: l.unit, amount: l.amount || 0, old: b.old });
            r.base += l.baseQty || 0;
            r.amount += l.amount || 0;
        }
    }
    const now = Date.now();
    return Object.values(g)
        .map((r) => {
            r.bills.sort((a, b) => String(b.at).localeCompare(String(a.at)));
            const last = r.bills[0];
            const days = [...new Set(r.bills.map((x) => String(x.at).slice(0, 10)))].sort();
            const gap = days.length >= 3 ? Math.round((new Date(days[days.length - 1]) - new Date(days[0])) / DAY / (days.length - 1)) : null;
            const since = Math.floor((now - new Date(last.at)) / DAY);
            const unit = last.unit;
            const per = unitBase(r.m, unit) || 1;
            return {
                ...r,
                times: r.bills.length,
                unit,
                total: r2(r.base / per), // in the unit they usually buy (৮৬ স্ট্রিপ)
                last: last.at,
                lastQty: last.qty,
                lastRate: last.qty ? r2(last.amount / last.qty) : null,
                gap,
                since,
                regular: r.bills.length >= 3,
                dueAgain: !!gap && since >= Math.max(1, Math.round(gap * 0.9)),
            };
        })
        .sort((a, b) => b.times - a.times || b.amount - a.amount);
}

/** মোট কেনা · কতবার · প্রথম / শেষ এসেছেন · এই মাসে */
export function customerSums(bills) {
    const ok = bills.filter((b) => !b.voided);
    const month = new Date();
    month.setDate(1);
    month.setHours(0, 0, 0, 0);
    const inMonth = ok.filter((b) => new Date(b.at) >= month);
    return {
        spent: ok.reduce((a, b) => a + b.total, 0),
        visits: ok.length,
        first: ok.length ? ok[ok.length - 1].at : null,
        last: ok.length ? ok[0].at : null,
        month: inMonth.reduce((a, b) => a + b.total, 0),
        monthVisits: inMonth.length,
    };
}
