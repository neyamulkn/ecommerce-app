// Multi-outlet — how one pharmacy business runs several shops (and a warehouse) the real-life way.
//
// Each outlet is its own shop:      own stock (batches), own stock ledger, own cash drawer, own held carts.
// Shared by all outlets:            medicine list & prices, customers (due / points), suppliers, patients, bank/bKash.
// Every record (bill, purchase, return, expense, count …) carries `outletId`, so each outlet sees only its own,
// and the owner can look at one outlet or at "সব আউটলেট" (all together, with an outlet compare).
//
// Prototype mechanics (real build: `outlet_id` column on every row + a scope in each query):
//   - WORK keys hold the physical state of ONE outlet. The active outlet's copy lives at the top level
//     (state.batches …) so every existing screen keeps working; the other outlets' copies are parked in
//     state.stk_outletWork[outletId]. Switching outlet swaps them (switchWork). state.stk_activeStock = whose
//     stock is on top.
//   - TAG keys are shared lists; new rows get stamped with the active outlet (stampOutlet) and pharmacy screens
//     get a filtered view (scopeRecords). Code that needs every outlet reads allOf(store, key).

import { daysFromNow } from './format';

export const WORK_KEYS = ['batches', 'movements', 'stk_movementHistory', 'register', 'sales_held', 'sales_quarantine', 'posDraft'];
export const TAG_KEYS = [
    'sales', 'purchases', 'expenses', 'dueCollections', 'sales_returns', 'sales_voids', 'sales_closings', 'sales_cashEntries',
    'sales_overrides', 'stk_adjustments', 'stk_counts', 'stk_purchaseReturns', 'stk_claims', 'stk_destruction', 'reg_dispensing',
];

/**
 * One shop or many? A single-outlet pharmacy never sees outlet pickers, the outlet switcher, transfers or
 * "সব আউটলেট" — the app looks like a simple one-shop app. Adding a 2nd outlet (Settings → আউটলেট ও গুদাম)
 * switches those on everywhere by itself.
 */
export const isMulti = (st) => (st?.stk_outlets || []).length > 1;
/** How many outlets (shops + warehouses) each plan allows — matches the plan cards (Starter / Pro: 1). */
export const OUTLET_LIMIT = { starter: 1, pro: 1, enterprise: 50 };
export const outletLimit = (plan, st) => {
    if (st) {
        const row = (st.plan_list?.pharmacy || []).find((p) => p.id === plan);
        if (row) return row.outlets || Infinity; // Admin → plan → "কয়টা আউটলেট" (empty = no limit)
    }
    return OUTLET_LIMIT[plan] ?? 1;
};
/** Outlets switched off by a smaller plan stay readable; no new sale / purchase / count there. */
export const isPausedOutlet = (st, id) => !!(st?.stk_outlets || []).find((o) => o.id === id)?.paused;

/** Outlet the staff member is working in ('all' = owner's together view). */
export const sessionOutlet = (st) => st?.session?.outletId || 'main';
/** Outlet whose stock / drawer is loaded at the top level. */
export const stockOutlet = (st) => st?.stk_activeStock || 'main';
export const outletName = (st, id) => (id === 'all' ? 'সব আউটলেট' : (st?.stk_outlets || []).find((o) => o.id === id)?.name || id);
export const isWarehouse = (st, id) => (st?.stk_outlets || []).find((o) => o.id === id)?.type === 'warehouse';

/** The un-filtered list (every outlet) — for P&L, owner compare, patient history, other portals. */
export const allOf = (st, key) => st?.__all?.[key] ?? st?.[key] ?? [];

/** Physical state of any outlet (top level if it is the loaded one, else the parked copy). */
export function workOf(st, id) {
    if (id === stockOutlet(st)) return Object.fromEntries(WORK_KEYS.map((k) => [k, st[k]]));
    return st?.stk_outletWork?.[id] || emptyWork();
}
export const batchesOf = (st, id) => workOf(st.__all || st, id).batches || [];

/** Sellable base units of one medicine at one outlet. */
export const outletStockOf = (st, id, medicineId) =>
    batchesOf(st, id)
        .filter((b) => b.medicineId === medicineId && b.qty > 0 && !b.hold && new Date(b.expiry) >= new Date(new Date().toDateString()))
        .reduce((a, b) => a + b.qty, 0);

/** Demo shift start: 9 am today, or earlier when it is not 9 am yet — never in the future, never yesterday. */
const shiftStart = () => {
    const nine = new Date();
    nine.setHours(9, 0, 0, 0);
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    return new Date(Math.min(nine.getTime(), Math.max(midnight.getTime(), Date.now() - 3 * 36e5)));
};

const emptyWork = () => ({ batches: [], movements: [], stk_movementHistory: [], register: { openedAt: null, openingCash: 0, cashIn: 0, cashOut: 0, status: 'closed' }, sales_held: [], sales_quarantine: [], posDraft: null });

/** Swap the loaded outlet: park the current WORK keys, bring the target's up. Pure. */
export function switchWork(st, to) {
    const from = stockOutlet(st);
    if (!to || to === 'all' || to === from) return st;
    const park = Object.fromEntries(WORK_KEYS.map((k) => [k, st[k]]));
    const next = { ...(st.stk_outletWork?.[to] || emptyWork()) };
    const work = { ...(st.stk_outletWork || {}), [from]: park };
    delete work[to];
    return { ...st, ...Object.fromEntries(WORK_KEYS.map((k) => [k, next[k] ?? emptyWork()[k]])), stk_outletWork: work, stk_activeStock: to };
}

/** Write a WORK key of any outlet (used by transfers: source and destination are often not the loaded one). */
export function setWork(st, id, patch) {
    if (id === stockOutlet(st)) return { ...st, ...patch };
    return { ...st, stk_outletWork: { ...(st.stk_outletWork || {}), [id]: { ...(st.stk_outletWork?.[id] || emptyWork()), ...patch } } };
}

/** New rows in TAG lists get the outlet they happened in. Old rows are never touched. */
export function stampOutlet(prev, next) {
    if (!prev || next === prev) return next;
    let out = next;
    const here = stockOutlet(next);
    for (const k of TAG_KEYS) {
        const list = next[k];
        if (!Array.isArray(list) || list === prev[k]) continue;
        if (!list.some((x) => x && typeof x === 'object' && !x.outletId)) continue;
        const old = new Set(prev[k] || []);
        out = out === next ? { ...next } : out;
        // New rows also remember WHO (name + staff id) — the staff profile's activity log reads it.
        const who = next.session?.userName;
        const whoId = next.session?.staffId;
        out[k] = list.map((x) => (x && typeof x === 'object' && !x.outletId && !old.has(x) ? { ...x, outletId: here, ...(x.by || !who ? {} : { by: who }), ...(x.byId || !whoId ? {} : { byId: whoId }) } : x));
    }
    // Logging in / switching outlet brings that outlet's stock and drawer up.
    const want = sessionOutlet(out);
    if (want !== 'all' && want !== stockOutlet(out) && (out.stk_outlets || []).some((o) => o.id === want)) out = switchWork(out, want);
    return out;
}

/** Pharmacy screens see only their outlet's rows ('all' = everything). */
export function scopeRecords(st) {
    const id = sessionOutlet(st);
    if (id === 'all') return {};
    const mine = (x) => (x?.outletId || 'main') === id;
    return Object.fromEntries(TAG_KEYS.filter((k) => Array.isArray(st[k])).map((k) => [k, st[k].filter(mine)]));
}

/**
 * One-time upgrade of a saved / fresh state: old rows belong to the main outlet; other outlets get real batches
 * (built from the old plain `stk_outletStock` counts, same batch numbers as main where possible), a drawer, and a few
 * of today's bills so their pages are not empty.
 */
export function migrateOutlets(st) {
    if (st.stk_outletsReady) return st;
    const out = { ...st, stk_activeStock: st.stk_activeStock || 'main' };
    for (const k of TAG_KEYS) if (Array.isArray(out[k])) out[k] = out[k].map((x) => (x && typeof x === 'object' && !x.outletId ? { ...x, outletId: 'main' } : x));
    const work = { ...(out.stk_outletWork || {}) };
    let bid = 9000;
    for (const [oid, map] of Object.entries(out.stk_outletStock || {})) {
        if (work[oid] || oid === out.stk_activeStock) continue;
        const batches = Object.entries(map).map(([mid, qty]) => {
            const like = (out.batches || []).filter((b) => b.medicineId === Number(mid)).sort((a, b) => b.expiry.localeCompare(a.expiry))[0];
            const med = (out.medicines || []).find((m) => m.id === Number(mid));
            return { id: bid++, medicineId: Number(mid), batch: like?.batch || `${oid.slice(0, 2).toUpperCase()}${mid}01`, expiry: like?.expiry || daysFromNow(365), qty, cost: like?.cost ?? med?.cost ?? 0 };
        });
        const opened = shiftStart();
        work[oid] = { ...emptyWork(), batches, register: oid === 'warehouse' ? emptyWork().register : { openedAt: opened.toISOString(), openingCash: 1500, cashIn: 0, cashOut: 0, status: 'open', openedBy: 'Rafiq' } };
    }
    out.stk_outletWork = work;
    // A few of today's bills at the branch (demo), so its sales / day close / dashboard are live, not blank.
    if ((out.stk_outlets || []).some((o) => o.id === 'mirpur1') && !(out.sales || []).some((s) => s.outletId === 'mirpur1')) {
        const t = (h, m) => new Date(shiftStart().getTime() + ((h - 9) * 60 + m) * 6e4).toISOString(); // minutes after the drawer opened
        out.sales = [
            { id: 'INV-M1-201', at: t(9, 40), customerId: 0, cashier: 'Rafiq', items: 2, total: 240, paid: 240, method: 'Cash', profit: 38, outletId: 'mirpur1', lines: [{ medicineId: 1, baseQty: 100 }, { medicineId: 3, baseQty: 20 }] },
            { id: 'INV-M1-202', at: t(10, 15), customerId: 0, cashier: 'Rafiq', items: 1, total: 180, paid: 180, method: 'Cash', profit: 30, outletId: 'mirpur1', lines: [{ medicineId: 11, baseQty: 30 }] },
            { id: 'INV-M1-203', at: t(11, 5), customerId: 0, cashier: 'Rafiq', items: 1, total: 120, paid: 120, method: 'bKash', profit: 18, outletId: 'mirpur1', lines: [{ medicineId: 9, baseQty: 20 }] },
            ...(out.sales || []),
        ];
    }
    out.stk_outletsReady = true;
    return out;
}
