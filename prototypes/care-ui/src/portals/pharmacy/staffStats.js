// Staff performance — ONE calculation for the Staff → পারফরম্যান্স tab and Reports → কর্মী, so both always agree.
// Everything comes from real rows (never the old static counters on stk_staff):
//   bills / sales / profit / discount / credit  ← sales (pharmacyTotalOf: doctor fees are not the staff's sale)
//   voids ← voided bills + sales_voids · returns ← sales_returns · price / discount overrides ← sales_overrides
//   cash short / over at day close ← sales_closings (closedBy) · no-prescription sales ← reg_dispensing (pharmacist)
// A bill belongs to a person by staff id (cashierId) — name only for older rows. Lists are the outlet-scoped ones the
// page gets (the owner's "সব আউটলেট" sees every outlet, with a per-outlet split).
// Real build: a nightly `StaffDailyStats` row per (staff, outlet, day) feeds the same numbers.

import { pharmacyTotalOf } from '../../lib/saleParts';

const of = (u) => (row, idKey, nameKey) => (row[idKey] ? row[idKey] === u.id : row[nameKey] === u.name);

/** rows for each staff member in the window inRange(iso) → bool; sorted by sales. */
export function staffStats(st, staff, inRange) {
    const sales = st.sales || [];
    return staff
        .map((u) => {
            const mineOf = of(u);
            const all = sales.filter((x) => mineOf(x, 'cashierId', 'cashier') && inRange(x.at));
            const live = all.filter((x) => !x.voided);
            const ids = new Set(all.map((x) => x.id));
            const total = live.reduce((a, x) => a + pharmacyTotalOf(x), 0);
            const voids = all.filter((x) => x.voided).length + (st.sales_voids || []).filter((v) => v.by === u.name && inRange(v.at) && !ids.has(v.invoiceId)).length;
            const returns = (st.sales_returns || []).filter((r) => inRange(r.at) && (r.by === u.name || ids.has(r.invoiceId)));
            const closings = (st.sales_closings || []).filter((c) => (c.closedById ? c.closedById === u.id : c.closedBy === u.name) && inRange(c.closedAt));
            // Older staff events kept as history (same source the owner's leak watch reads) — counted too, so the
            // profile and the leak-watch card never disagree.
            const hist = (st.aw_staffHistory || []).filter((e) => e.by === u.name && inRange(e.at));
            // + voids only written in the audit (older rows without their own void record) — same rule as the activity log
            const voidInv = (st.sales_voids || []).map((v) => v.invoiceId);
            const auditVoids = (st.stk_audit || []).filter((a) => a.action === 'Void' && a.who === u.name && inRange(a.at) && !voidInv.some((inv) => String(a.detail || '').includes(inv))).length;
            const histVoids = hist.filter((e) => e.kind === 'void').length + auditVoids;
            const histShort = hist.filter((e) => e.kind === 'cash_short');
            const byOutlet = {};
            for (const x of live) byOutlet[x.outletId || 'main'] = (byOutlet[x.outletId || 'main'] || 0) + pharmacyTotalOf(x);
            return {
                u,
                bills: live.length,
                total,
                avg: live.length ? total / live.length : 0,
                items: live.reduce((a, x) => a + (x.items || x.lines?.length || 0), 0),
                profit: live.reduce((a, x) => a + (x.profit || 0), 0),
                discount: live.reduce((a, x) => a + (x.discount || 0), 0),
                due: live.reduce((a, x) => a + Math.max(0, (x.total || 0) - (x.paid || 0)), 0),
                voids: voids + histVoids,
                returns: returns.length,
                returnAmt: returns.reduce((a, r) => a + (r.amount || 0), 0),
                overrides: (st.sales_overrides || []).filter((o) => o.cashier === u.name && inRange(o.at)).length,
                closings: closings.length + histShort.length,
                cashDiff: closings.reduce((a, c) => a + (c.diff || 0), 0) - histShort.reduce((a, e) => a + (e.amount || 0), 0), // − = short, + = over
                noRx: (st.reg_dispensing || []).filter((d) => d.noRx && !d.voided && d.pharmacist === u.name && inRange(d.at)).length,
                byOutlet,
                list: live,
            };
        })
        .sort((a, b) => b.total - a.total);
}

/* ---------- profile: date ranges, previous period, breakdowns, team average ---------- */

export const RANGE_OPTS = [
    { value: 'today', bn: 'আজ', en: 'Today' },
    { value: '7d', bn: '৭ দিন', en: '7 days' },
    { value: '30d', bn: '৩০ দিন', en: '30 days' },
    { value: 'month', bn: 'এই মাস', en: 'This month' },
    { value: 'last', bn: 'গত মাস', en: 'Last month' },
    { value: 'custom', bn: 'তারিখ বাছুন', en: 'Pick dates' },
];
const day0 = (d) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
};
/** { from, to } (to exclusive) for a range key; custom = { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }. */
export function rangeOf(key, custom = {}) {
    const now = new Date();
    const tomorrow = new Date(day0(now).getTime() + 864e5);
    if (key === 'today') return { from: day0(now), to: tomorrow };
    if (key === '7d') return { from: new Date(day0(now).getTime() - 6 * 864e5), to: tomorrow };
    if (key === '30d') return { from: new Date(day0(now).getTime() - 29 * 864e5), to: tomorrow };
    if (key === 'month') return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: tomorrow };
    if (key === 'last') return { from: new Date(now.getFullYear(), now.getMonth() - 1, 1), to: new Date(now.getFullYear(), now.getMonth(), 1) };
    const from = custom.from ? day0(custom.from) : day0(now);
    const to = custom.to ? new Date(day0(custom.to).getTime() + 864e5) : tomorrow;
    return { from, to: to > from ? to : new Date(from.getTime() + 864e5) };
}
/** The same length of time just before (to compare: ▲ / ▼). */
export const prevRange = ({ from, to }) => ({ from: new Date(from.getTime() - (to - from)), to: from });
export const inRangeOf = ({ from, to }) => (iso) => {
    if (!iso) return false;
    const t = new Date(iso);
    return t >= from && t < to;
};

/**
 * Everything the profile needs for one person in one range: the staffStats row + rates, previous period,
 * team average (visible team, people with sales) and breakdowns (payment, hour of day, top medicines, customer capture).
 */
export function staffDetail(st, u, team, range) {
    const cur = staffStats(st, [u], inRangeOf(range))[0];
    const prev = staffStats(st, [u], inRangeOf(prevRange(range)))[0];
    const rates = (r) => ({
        discountPct: r.total ? (r.discount / (r.total + r.discount)) * 100 : 0,
        voidPct: r.bills + r.voids ? (r.voids / (r.bills + r.voids)) * 100 : 0,
        returnPct: r.total ? (r.returnAmt / r.total) * 100 : 0,
        itemsPer: r.bills ? r.items / r.bills : 0,
    });
    const peers = staffStats(st, team, inRangeOf(range)).filter((r) => r.bills > 0);
    const avgOf = (f) => (peers.length ? peers.reduce((a, r) => a + f(r), 0) / peers.length : 0);
    const teamAvg = {
        total: avgOf((r) => r.total),
        avg: avgOf((r) => r.avg),
        itemsPer: avgOf((r) => rates(r).itemsPer),
        discountPct: avgOf((r) => rates(r).discountPct),
        voidPct: avgOf((r) => rates(r).voidPct),
    };
    const byMethod = {};
    const byHour = Array(24).fill(0);
    const meds = {};
    let named = 0;
    for (const x of cur.list) {
        const v = pharmacyTotalOf(x);
        byMethod[x.method || 'Cash'] = (byMethod[x.method || 'Cash'] || 0) + v;
        byHour[new Date(x.at).getHours()] += v;
        if (x.customerId) named++;
        const lines = x.lines?.length ? x.lines : st.sales_seedLines?.[x.id] || [];
        for (const l of lines) meds[l.medicineId] = (meds[l.medicineId] || 0) + 1;
    }
    const topMeds = Object.entries(meds)
        .map(([id, n]) => ({ med: (st.medicines || []).find((m) => m.id === Number(id)), n }))
        .filter((x) => x.med)
        .sort((a, b) => b.n - a.n)
        .slice(0, 5);
    const rxBills = cur.list.filter((x) => x.rxId).length;
    return { cur, prev, rates: rates(cur), prevRates: rates(prev), teamAvg, peers: peers.length, rank: peers.sort((a, b) => b.total - a.total).findIndex((r) => r.u.id === u.id) + 1, byMethod, byHour, topMeds, customerPct: cur.bills ? (named / cur.bills) * 100 : 0, rxBills };
}

/* ---------- activity log: everything one person did, from every record ---------- */

/** Category tabs of the activity log (order = tab order). */
export const ACT_CATS = [
    { key: 'sale', bn: 'বিক্রি', en: 'Sales', tone: 'brand' },
    { key: 'undo', bn: 'বাতিল ও ফেরত', en: 'Voids & returns', tone: 'red' },
    { key: 'price', bn: 'ছাড় ও দাম বদল', en: 'Discounts & prices', tone: 'amber' },
    { key: 'cash', bn: 'ক্যাশ', en: 'Cash', tone: 'green' },
    { key: 'stock', bn: 'স্টক ও কেনা', en: 'Stock & buying', tone: 'blue' },
    { key: 'rx', bn: 'প্রেসক্রিপশন', en: 'Prescriptions', tone: 'violet' },
    { key: 'system', bn: 'লগইন ও সেটিং', en: 'Login & settings', tone: 'slate' },
];
const AUDIT_CAT = { Login: 'system', 'Register open': 'cash', 'Register close': 'cash', 'Permission changed': 'system', 'Staff invited': 'system', 'Staff updated': 'system', Outlet: 'system', Transfer: 'stock', 'Stock adjustment': 'stock', 'Price override': 'price', 'Discount above cap': 'price' };
const tk = (n) => `৳${Math.round(Math.abs(n || 0)).toLocaleString('en-IN')}`;

/**
 * One list of events for a person: { id, at, cat, title, detail, severity: info|warn|critical, outletId, link }.
 * Sources: bills, voids, returns, overrides, day closes, cash in/out, due collections, stock adjustments, counts,
 * purchases, purchase returns, expiry claims, transfer steps, dispensing register, audit rows, staff history.
 * Rows are matched by staff id where saved, else by name. Newest first.
 */
export function staffActivity(st, u) {
    const me = (row, ...keys) => (row?.byId ? row.byId === u.id : keys.some((k) => row?.[k] === u.name));
    const med = (id) => (st.medicines || []).find((m) => m.id === id)?.brand || '';
    const out = [];
    const add = (e) => e.at && out.push(e);
    for (const x of st.sales || []) {
        if (!(x.cashierId ? x.cashierId === u.id : x.cashier === u.name)) continue;
        add({ id: `s-${x.id}`, at: x.at, cat: 'sale', title: `বিল ${x.id}`, detail: `${tk(pharmacyTotalOf(x))} · ${x.method || ''} · ${x.items || x.lines?.length || 0}টি আইটেম${x.voided ? ' · বাতিল হয়েছে' : ''}`, severity: x.voided ? 'warn' : 'info', outletId: x.outletId, link: `/pharmacy/sales?staff=${u.id}` });
    }
    for (const v of st.sales_voids || []) if (me(v, 'by')) add({ id: `v-${v.id}`, at: v.at, cat: 'undo', title: `বিল বাতিল ${v.invoiceId}`, detail: `${tk(v.amount)}${v.reason ? ` · ${v.reason}` : ''}`, severity: 'warn', outletId: v.outletId, link: `/pharmacy/sales?staff=${u.id}&period=void` });
    for (const r of st.sales_returns || []) if (me(r, 'by')) add({ id: `r-${r.id}`, at: r.at, cat: 'undo', title: `ফেরত নিয়েছেন ${r.invoiceId}`, detail: `${tk(r.amount)} · ${r.refund === 'cash' ? 'ক্যাশ ফেরত' : r.refund || ''}`, severity: r.refund === 'cash' ? 'warn' : 'info', outletId: r.outletId, link: '/pharmacy/returns' });
    for (const o of st.sales_overrides || []) if (o.cashier === u.name || me(o, 'by')) add({ id: `o-${o.id}`, at: o.at, cat: 'price', title: o.kinds?.includes('void') ? 'বাতিলে অনুমতি নিয়েছেন' : `সীমার বেশি ছাড় ${o.discountPct ? `${o.discountPct}%` : ''}`, detail: `${o.invoiceId || ''}${o.approver ? ` · অনুমতি: ${o.approver}` : ''}${o.reason ? ` · ${o.reason}` : ''}`, severity: 'warn', outletId: o.outletId });
    for (const c of st.sales_closings || []) if (c.closedById ? c.closedById === u.id : c.closedBy === u.name) add({ id: `c-${c.id}`, at: c.closedAt, cat: 'cash', title: 'দিনশেষ করেছেন', detail: Math.abs(c.diff || 0) < 1 ? 'ক্যাশ মিলেছে' : `ক্যাশ ${c.diff < 0 ? 'কম' : 'বেশি'} ${tk(c.diff)}`, severity: c.diff < -200 ? 'critical' : c.diff < -1 ? 'warn' : 'info', outletId: c.outletId, link: '/pharmacy/day-close' });
    for (const c of st.sales_cashEntries || []) if (me(c, 'by')) add({ id: `ce-${c.id}`, at: c.at, cat: 'cash', title: c.type === 'in' ? 'ড্রয়ারে টাকা রেখেছেন' : 'ড্রয়ার থেকে টাকা নিয়েছেন', detail: `${tk(c.amount)}${c.reason ? ` · ${c.reason}` : ''}`, severity: c.type === 'out' ? 'warn' : 'info', outletId: c.outletId });
    for (const d of st.dueCollections || []) if (me(d, 'by')) add({ id: `dc-${d.id}`, at: d.at, cat: 'cash', title: d.reverses ? 'বাকি আদায় বাতিল করেছেন' : 'বাকি আদায় করেছেন', detail: `${tk(d.amount)} · ${d.method || ''}`, severity: 'info', outletId: d.outletId, link: '/pharmacy/customers' });
    for (const a of st.stk_adjustments || []) if (me(a, 'by')) add({ id: `a-${a.id}`, at: a.at, cat: 'stock', title: `স্টক ${a.baseQty < 0 ? 'কমিয়েছেন' : 'বাড়িয়েছেন'} — ${med(a.medicineId)}`, detail: `${Math.abs(a.baseQty)} · ${a.reason || ''}${a.note ? ` · ${a.note}` : ''}`, severity: a.baseQty < 0 && ['Lost', 'Physical Count'].includes(a.reason) ? 'warn' : 'info', outletId: a.outletId, link: '/pharmacy/adjustments' });
    for (const c of st.stk_counts || []) if (me(c, 'by', 'countedBy')) add({ id: `cn-${c.id}`, at: c.postedAt || c.at, cat: 'stock', title: `স্টক গণনা ${c.id}`, detail: c.scopeLabel || '', severity: 'info', outletId: c.outletId, link: '/pharmacy/stock-count' });
    for (const p of st.purchases || []) if (me(p, 'by')) add({ id: `p-${p.id}`, at: p.at, cat: 'stock', title: `মাল কিনেছেন ${p.id}`, detail: `${tk(p.total)}${p.invoice ? ` · ইনভয়েস ${p.invoice}` : ''}`, severity: 'info', outletId: p.outletId, link: '/pharmacy/purchase-history' });
    for (const p of st.stk_purchaseReturns || []) if (me(p, 'by')) add({ id: `pr-${p.id}`, at: p.at, cat: 'stock', title: `সাপ্লায়ারকে ফেরত — ${med(p.medicineId)}`, detail: `${p.baseQty} · ${tk(p.value)}${p.reason ? ` · ${p.reason}` : ''}`, severity: 'info', outletId: p.outletId, link: '/pharmacy/purchase-returns' });
    for (const c of st.stk_claims || []) if (me(c, 'by')) add({ id: `cl-${c.id}`, at: c.at, cat: 'stock', title: `মেয়াদ শেষের দাবি — ${med(c.medicineId)}`, detail: `${c.baseQty} · ${tk(c.value)}`, severity: 'info', outletId: c.outletId, link: '/pharmacy/expiry-claims' });
    for (const t of st.stk_transfers || []) for (const [i, l] of (t.log || []).entries()) if (l.by === u.name) add({ id: `t-${t.id}-${i}`, at: l.at, cat: 'stock', title: `ট্রান্সফার ${t.id} — ${l.text}`, detail: `${t.from} → ${t.to}`, severity: 'info', link: '/pharmacy/transfers' });
    for (const d of st.reg_dispensing || []) if (d.pharmacist === u.name && !d.voided && (d.noRx || d.controlled)) add({ id: `rx-${d.id}`, at: d.at, cat: 'rx', title: d.noRx ? `প্রেসক্রিপশন ছাড়া দিয়েছেন — ${med(d.medicineId)}` : `নিয়ন্ত্রিত ওষুধ দিয়েছেন — ${med(d.medicineId)}`, detail: d.noRx ? `কারণ: ${d.noRxReason || '—'}${d.category === 'Antibiotic' ? ' · অ্যান্টিবায়োটিক' : ''}` : d.rxCode || '', severity: d.noRx && d.category === 'Antibiotic' ? 'critical' : d.noRx ? 'warn' : 'info', outletId: d.outletId, link: '/pharmacy/registers' });
    for (const h of st.aw_staffHistory || []) {
        if (h.by !== u.name) continue;
        const map = { void: ['undo', 'বিল বাতিল (আগের রেকর্ড)', 'warn'], cash_short: ['cash', 'দিনশেষে ক্যাশ কম (আগের রেকর্ড)', 'warn'], discount: ['price', 'সীমার কাছে ছাড় (আগের রেকর্ড)', 'warn'], cash_return: ['undo', 'ক্যাশ ফেরত (আগের রেকর্ড)', 'info'], count_short: ['stock', 'গণনায় কম (আগের রেকর্ড)', 'warn'] }[h.kind];
        if (map) add({ id: `h-${h.id}`, at: h.at, cat: map[0], title: map[1], detail: h.amount ? tk(h.amount) : '', severity: map[2] });
    }
    const voidedInv = new Set((st.sales_voids || []).map((v) => v.invoiceId));
    for (const a of st.stk_audit || []) {
        if (a.who !== u.name || a.action === 'Sale') continue;
        if (a.action === 'Void') {
            // A void already listed from its own record is not repeated; an older one only in the audit is kept.
            if ([...voidedInv].some((inv) => String(a.detail || '').includes(inv))) continue;
            add({ id: `au-${a.id}`, at: a.at, cat: 'undo', title: 'বিল বাতিল', detail: a.detail || '', severity: 'warn' });
            continue;
        }
        add({ id: `au-${a.id}`, at: a.at, cat: AUDIT_CAT[a.action] || 'system', title: a.action === 'Login' ? 'লগইন করেছেন' : a.action, detail: a.detail || '', severity: ['Permission changed', 'Price override', 'Discount above cap'].includes(a.action) ? 'warn' : 'info' });
    }
    return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/** Period helpers shared by both screens. */
export const PERIOD_OPTS = [
    { value: 'today', bn: 'আজ', en: 'Today' },
    { value: 'week', bn: '৭ দিন', en: '7 days' },
    { value: 'month', bn: 'এই মাস', en: 'This month' },
    { value: 'last', bn: 'গত মাস', en: 'Last month' },
];
export function inPeriodFn(p) {
    const now = new Date();
    if (p === 'month') return (iso) => { const d = new Date(iso); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); };
    if (p === 'last') {
        const l = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        return (iso) => { const d = new Date(iso); return d.getMonth() === l.getMonth() && d.getFullYear() === l.getFullYear(); };
    }
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (p === 'week' ? 6 : 0));
    return (iso) => iso && new Date(iso) >= start;
}
