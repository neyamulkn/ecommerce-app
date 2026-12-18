// Day close numbers in one place — used by the Day close page AND the automation (ui/AutoRunner.jsx).
//
// Rules (owner, 2026-11-15):
//   • Days never mix: if the drawer is still open from an earlier day, the first check of a new day closes that day by
//     itself ("গোনা হয়নি" — counted = expected) and opens today with that cash. Selling is never blocked.
//   • Counting is required only when the shop has staff (or the owner turned it on): at closing time the counter gets a
//     "দিনশেষ বাকি" reminder; an uncounted day is reported to the owner.
//   • The owner's night summary SMS goes at closing time every day — closed or not — and says which.
//   • An uncounted day can be counted later (registerRecount) — the difference is then known.
// Real build: same numbers server-side per outlet register; job `DayCloseJob` at each outlet's closing time.

import { paidBy } from '../../mock/slices/pharmacySales';
import { nonCashKeys, isMobileMethod } from '../../mock/slices/pharmacyStock';
import { accMethod } from '../../mock/slices/finance';
import { pharmacyTotalOf } from '../../lib/saleParts';
import { doctorDesk, drawerPaidOut } from './money';
import { menuFeatures } from '../../lib/shopSize';
import { tk, bnD } from '../../mock/slices/fees';

export const closeTimeOf = (st) => st.stk_settings?.pos?.closeTime || '22:00';
/** Must the counter count the drawer? Setting wins; otherwise yes once the shop has staff. */
export const countRequiredOf = (st) => st.stk_settings?.pos?.countRequired ?? menuFeatures(st).team;

/**
 * Start of the shop's working day (owner 2026-11-27: nothing forced, the app closes by itself). A closing time after
 * midnight (00:00–05:59, e.g. "01:00") keeps the evening's day running till an hour after it — a 12:30 AM sale stays in
 * the evening's day and the drawer is not cut at 12. Otherwise the day starts at 00:00 (as before).
 */
export function dayStartOf(st, at = new Date()) {
    const [h, m] = closeTimeOf(st).split(':').map(Number);
    const late = (h || 0) < 6;
    const cut = new Date(at);
    cut.setHours(late ? (h || 0) + 1 : 0, late ? m || 0 : 0, 0, 0);
    if (new Date(at) < cut) cut.setDate(cut.getDate() - 1);
    return cut;
}
/** Is this time inside the shop's current working day? (replaces calendar "today" for the drawer) */
export const inShopDay = (st, iso, at = new Date()) => !!iso && new Date(iso) >= dayStartOf(st, at);

/** Today (or the given day) at the shop's closing time, as a Date. */
export function closeAt(st, day = new Date()) {
    const [h, m] = closeTimeOf(st).split(':').map(Number);
    if ((h || 0) < 6) {
        // after midnight: the close of THIS shop day is on the next calendar date (01:00 → tomorrow 01:00)
        const d = dayStartOf(st, day);
        d.setDate(d.getDate() + 1);
        d.setHours(h || 0, m || 0, 0, 0);
        return d;
    }
    const d = new Date(day);
    d.setHours(h || 22, m || 0, 0, 0);
    return d;
}

/** Everything the drawer should hold for one register shift. */
export function shiftNumbers(st, register = st.register || {}) {
    const sales = (st.sales || []).filter((s) => !s.voided);
    const since = new Date(register.openedAt || 0);
    const until = register.closedAt ? new Date(register.closedAt) : null;
    const inShift = (iso) => new Date(iso) >= since && (!until || new Date(iso) <= until);
    const shift = sales.filter((s) => inShift(s.at));
    const by = (m) => shift.reduce((a, s) => a + paidBy(s, m), 0);
    const total = shift.reduce((a, s) => a + pharmacyTotalOf(s), 0); // our sale only; doctor fees shown separately
    const due = shift.reduce((a, s) => a + Math.max(0, s.total - s.paid), 0);
    const profit0 = shift.reduce((a, s) => a + (s.profit || 0), 0);
    // Only money that left the DRAWER: cash expenses this shift (bank / bKash expenses don't touch the drawer).
    const shiftExpenses = (st.expenses || []).filter((e) => inShift(e.at) && e.amount);
    const spent = shiftExpenses.filter((e) => !e.account || accMethod(e.account) === 'Cash').reduce((a, e) => a + e.amount, 0);
    // Due money collected in cash at the counter goes INTO the drawer.
    const dueIn = (st.dueCollections || []).filter((d) => inShift(d.at) && d.method === 'Cash').reduce((a, d) => a + d.amount, 0);
    const entries = (st.sales_cashEntries || []).filter((e) => new Date(e.at) >= since);
    const cashIn = register.cashIn || 0;
    const cashOut = register.cashOut || 0;
    // Doctor-booking desk: cash taken at the booking screen sits in this drawer too, bKash in the merchant account.
    const desk = doctorDesk({ pc_doctorFees: st.pc_doctorFees || [], ch_settlements: st.ch_settlements || [] }, inShift);
    const toSuppliers = drawerPaidOut(st, inShift); // cash paid to suppliers / staff from the drawer
    // returns taken back this shift — "বিক্রি" in the summary is after them (full-day walk: ৳৮৪ shown though ৳১২ went back)
    const returned = Math.round((st.sales_returns || []).filter((r) => inShift(r.at)).reduce((a, r) => a + (r.amount || 0), 0) * 100) / 100;
    // the profit of what came back leaves too (amount − its cost); the medicine is back on the shelf at cost
    const costOf = (id) => (st.medicines || []).find((m) => m.id === id)?.cost || 0;
    const profitBack = Math.round((st.sales_returns || []).filter((r) => inShift(r.at)).flatMap((r) => r.lines || []).reduce((a, l) => a + ((l.amount || 0) - (l.baseQty || 0) * costOf(l.medicineId)), 0) * 100) / 100;
    const expected = (register.openingCash || 0) + by('Cash') + dueIn + desk.cash + cashIn - cashOut - spent - toSuppliers;
    const doctorFees = shift.flatMap((s) => s.services || []).filter((v) => v.kind === 'visit_fee').reduce((a, v) => a + (v.amount || 0), 0) + desk.doctorCash;
    const accs = st.stk_accounts || [];
    const nonCash = nonCashKeys(accs); // every account the shop has (any provider) + card
    const cashiers = Object.values(
        shift.reduce((acc, s) => {
            const k = s.cashier || '—';
            acc[k] = acc[k] || { name: k, count: 0, total: 0, cash: 0, digital: 0, due: 0 };
            acc[k].count += 1;
            acc[k].total += s.total;
            acc[k].cash += paidBy(s, 'Cash');
            acc[k].digital += nonCash.reduce((a, m) => a + paidBy(s, m), 0);
            acc[k].due += Math.max(0, s.total - s.paid);
            return acc;
        }, {}),
    );
    // Mobile money without proof (no TrxID / sender's last 4 typed at Pay → sale.ref) — a gentle check, never a blocker.
    const noRef = Object.fromEntries(nonCash.filter((m) => isMobileMethod(m, accs)).map((m) => [m, shift.filter((s) => paidBy(s, m) > 0 && !s.ref).length]));
    const mobile = nonCash.filter((m) => isMobileMethod(m, accs)).reduce((a, m) => a + by(m), 0);
    return { since, inShift, shift, shiftExpenses, by, total, due, spent, dueIn, entries, cashIn, cashOut, desk, expected, doctorFees, cashiers, noRef, mobile, toSuppliers, returned, profit: Math.round((profit0 - profitBack) * 100) / 100 };
}

/** Closing row for a day nobody counted: counted = expected, marked uncounted (can be counted later). */
export function autoCloseSummary(st, n = shiftNumbers(st)) {
    return {
        openingCash: st.register?.openingCash || 0,
        cashSales: n.by('Cash'),
        bkash: n.mobile, // all mobile banking (any provider)
        nagad: n.by('Nagad'),
        rocket: n.by('Rocket'),
        card: n.by('Card'),
        due: n.due,
        expenses: n.spent,
        dueIn: n.dueIn,
        deskCash: n.desk.cash, // doctor-desk cash that stayed in the drawer
        toSuppliers: n.toSuppliers,
        doctorFees: n.doctorFees,
        returned: n.returned,
        cashIn: n.cashIn,
        cashOut: n.cashOut,
        expected: n.expected,
        counted: n.expected,
        kept: Math.round(n.expected), // nobody took anything out → all of it stays for tomorrow
        diff: 0,
        invoices: n.shift.length,
        total: n.total,
        uncounted: true,
        auto: true,
        closedBy: 'অটো',
        cashiers: n.cashiers.map((c) => c.name),
    };
}

/** Owner's night SMS — goes at closing time every day, closed or not. */
export function ownerSummaryText(st, n = shiftNumbers(st), { closed = false, uncounted = false } = {}) {
    const shop = st.stk_settings?.profile?.name || 'ফার্মেসি';
    const day = new Date().toLocaleDateString('bn-BD', { day: 'numeric', month: 'long' });
    const mfs = n.mobile;
    const state = closed ? (uncounted ? 'দিনশেষ: গোনা হয়নি' : 'দিনশেষ হয়েছে') : `দিনশেষ এখনো হয়নি — ড্রয়ারে থাকার কথা ${tk(n.expected)}`;
    return `${shop} ${day}: বিক্রি ${tk(n.total)} (${bnD(n.shift.length)}টি বিল), ক্যাশ ${tk(n.by('Cash'))}, বিকাশ/নগদ ${tk(mfs)}, বাকি ${tk(n.due)}। ${state}।`;
}
