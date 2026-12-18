// Small shared money helpers so every screen shows the same number.
//   drawerExpected — cash that should be in the drawer (Dashboard + Day close)
//   extraIncome    — the pharmacy's own income besides medicine sales (Dashboard "ওষুধের বাইরে আয়")
//   doctorDesk     — doctor-booking money taken at the booking screen (ডাক্তার ফি খাতা), kept out of sales

import { paidBy } from '../../mock/slices/pharmacySales';
import { accMethod } from '../../mock/slices/finance';
import { LABS } from '../../mock/slices/patient';

/** Cash in the drawer right now: the open register's expected count; drawer closed → the cash account's balance. */
export const drawerNow = (st) => (st.register?.status === 'open' ? drawerExpected(st, shiftRange(st.register)).expected : (st.stk_accounts || []).find((a) => a.id === 'cash')?.balance ?? 0);

/**
 * Cash handed out of the drawer to a supplier (memo paid, SR paid on delivery, old due) or staff (advance / salary),
 * less cash a supplier / shop gave back. The owner's own pocket never touched the drawer. Without this the night count
 * showed a false shortage (full-day walk 2026-11-25). Used by drawerExpected AND the day close (dayCloseCalc).
 */
export function drawerPaidOut({ stk_payments = [], fin_transactions = [] }, inRange) {
    const isCash = (m) => accMethod(m) === 'Cash';
    const paidOut = stk_payments.filter((p) => inRange(p.at) && p.dir === 'out' && ['supplier', 'staff'].includes(p.partyType) && !p.pocket && isCash(p.method)).reduce((a, p) => a + p.amount, 0);
    const paidIn = stk_payments.filter((p) => inRange(p.at) && p.dir === 'in' && p.partyType === 'supplier' && isCash(p.method)).reduce((a, p) => a + p.amount, 0);
    // the owner took cash home during the day ("মালিক নিলেন" — not an expense, but it left the drawer); the night's
    // "rest goes to the owner" drawing is written after the close, so it is not in the shift
    const ownerTook = fin_transactions.filter((t) => t.type === 'drawing' && t.from === 'cash' && inRange(t.at) && !/^দিনশেষে/.test(t.note || '')).reduce((a, t) => a + t.amount, 0);
    return Math.round((paidOut - paidIn + ownerTook) * 100) / 100; // a memo paid at purchase is a payment row too (Purchase.jsx)
}

/**
 * Opening + cash sales + due collected in cash + cash in − cash out − expenses paid from the drawer.
 * Bank / bKash expenses don't touch the drawer. `inRange(iso)` limits to the shift.
 */
export function drawerExpected(st, inRange) {
    const { register = {}, sales = [], expenses = [], dueCollections = [], stk_payments = [] } = st;
    const cashSales = sales.filter((s) => !s.voided && inRange(s.at)).reduce((a, s) => a + paidBy(s, 'Cash'), 0);
    const dueIn = dueCollections.filter((d) => inRange(d.at) && d.method === 'Cash').reduce((a, d) => a + d.amount, 0);
    const shiftExpenses = expenses.filter((e) => inRange(e.at) && e.amount);
    const spent = shiftExpenses.filter((e) => !e.account || accMethod(e.account) === 'Cash').reduce((a, e) => a + e.amount, 0);
    const desk = doctorDesk(st, inRange);
    const toSuppliers = drawerPaidOut({ stk_payments, fin_transactions: st.fin_transactions }, inRange);
    const expected = (register.openingCash || 0) + cashSales + dueIn + desk.cash + (register.cashIn || 0) - (register.cashOut || 0) - spent - toSuppliers;
    return { cashSales, dueIn, spent, shiftExpenses, expected, doctorIn: desk.cash, toSuppliers };
}

/**
 * Doctor-booking desk money (ডাক্তার ফি খাতা, pc_doctorFees) — taken at the booking screen, never through the POS,
 * so it is never mixed with medicine sales or profit. Row: { fee (doctor's part taken from the patient), careFee
 * (the pharmacy's own সেবা ফি), method: cash | bkash | direct (patient paid the platform QR) | free, settle }.
 * cash / bkash = what came into the drawer / the shop's merchant account; doctorCash = the doctor's part of that cash.
 */
export function doctorDesk(st, inRange = () => true) {
    const rows = (st.pc_doctorFees || []).filter((r) => inRange(r.at));
    const by = (m) => rows.filter((r) => r.method === m).reduce((a, r) => a + (r.fee || 0) + (r.careFee || 0), 0);
    // Chamber day-end: cash handed to the doctor from the drawer (আজকের চেম্বার → হিসাব মিটিয়েছি) leaves the drawer.
    const handed = (st.ch_settlements || []).filter((x) => inRange(x.at) && x.method === 'cash' && x.toDoctor > 0).reduce((a, x) => a + x.toDoctor, 0);
    const settledDays = new Set((st.ch_settlements || []).map((x) => `${x.doctorId}:${new Date(x.at).toDateString()}`));
    return {
        rows,
        handed,
        cash: by('cash') - handed,
        bkash: by('bkash'),
        // Doctor's money still in the drawer: chamber fees of a day already settled are no longer the doctor's (handed over;
        // the rest is the shop's share).
        doctorCash: rows.filter((r) => r.method === 'cash' && !(r.settle === 'chamber' && settledDays.has(`${r.doctorId}:${new Date(r.at).toDateString()}`))).reduce((a, r) => a + (r.fee || 0), 0),
        doctorAll: rows.reduce((a, r) => a + (r.fee || 0), 0),
        careFee: rows.reduce((a, r) => a + (r.careFee || 0), 0),
        free: rows.filter((r) => r.method === 'free').reduce((a, r) => a + (r.docFee || 0), 0),
    };
}

/** Shift window of the current register (opened → closed/now). */
export const shiftRange = (register = {}) => {
    const since = new Date(register.openedAt || Date.now());
    const until = register.closedAt ? new Date(register.closedAt) : null;
    return (iso) => new Date(iso) >= since && (!until || new Date(iso) <= until);
};

/** Fixed fee a partner lab pays the pharmacy per completed counter booking (transparent, not a % of the tests). Set in the lab portal. */
export const labFeeOf = (labId, st) => ((st?.fc_facilities || []).find((f) => f.id === labId) || LABS.find((l) => l.id === labId))?.pharmacyFee || 0;

/**
 * The pharmacy's own income besides medicine margin, from `fromIso` (default: 1st of this month).
 * Doctor visit fees are the DOCTOR's money and are never counted here.
 * Returns { total, rows: [{ key, label, amount, count, to, hint, off }] } — `off` = a source the owner hasn't switched on yet.
 */
export function extraIncome(st, fromIso) {
    const from = fromIso || (() => {
        const d = new Date();
        d.setDate(1);
        d.setHours(0, 0, 0, 0);
        return d.toISOString();
    })();
    const after = (iso) => (iso || '') >= from;
    const svc = (kind) => (st.sales || []).filter((s) => !s.voided && after(s.at)).flatMap((s) => (s.services || []).filter((v) => v.kind === kind));
    const sum = (list, f = (x) => Number(x.amount) || 0) => list.reduce((a, x) => a + f(x), 0);
    const cs = st.pc_careSettings || {};

    // সেবা ফি comes from the POS (old path) or from the doctor-booking desk (pc_doctorFees.careFee).
    const careFee = [...svc('care_fee'), ...(st.pc_doctorFees || []).filter((r) => after(r.at) && r.careFee).map((r) => ({ amount: r.careFee }))];
    const vitalsFee = svc('vitals_fee');
    const delivered = (st.orders || []).filter((o) => o.pharmacyId === 'shifa' && o.status === 'delivered' && after(o.deliveredAt || o.at) && o.deliveryCharge > 0);
    const labs = (st.pat_labBookings || []).filter((b) => b.bookedBy === 'shifa' && b.status !== 'cancelled' && after(b.at));
    // Chamber share kept at day-end settlement (রোগী প্রতি / দিনের ভাড়া / % ভাগ) is the shop's own income, like rent.
    const rent = [
        ...(st.pc_doctorCredit || []).filter((c) => after(c.at) && c.amount > 0 && /ভাড়া/.test(c.text || '')),
        ...(st.ch_settlements || []).filter((x) => after(x.at) && x.keep > 0).map((x) => ({ amount: x.keep })),
    ];

    const rows = [
        { key: 'lab', label: 'ল্যাব টেস্ট বুকিং', amount: sum(labs, (b) => labFeeOf(b.labId, st)), count: labs.length, to: '/pharmacy/lab', hint: 'ল্যাব মাসে একবার দেয়' },
        { key: 'care', label: 'পরামর্শ সেবা ফি', amount: sum(careFee), count: careFee.length, to: '/pharmacy/care-desk', off: !cs.serviceFeeOn, hint: 'কেয়ার ডেস্কে চালু করা যায়' },
        { key: 'vitals', label: 'স্বাস্থ্য মাপা', amount: sum(vitalsFee), count: vitalsFee.length, to: '/pharmacy/vitals', off: !cs.vitalsFeeOn, hint: 'মাপার পাতায় ফি চালু করা যায়' },
        { key: 'delivery', label: 'হোম ডেলিভারি চার্জ', amount: sum(delivered, (o) => o.deliveryCharge), count: delivered.length, to: '/pharmacy/online-orders' },
        { key: 'rent', label: 'ডাক্তারের চেম্বার ভাড়া', amount: sum(rent), count: rent.length, to: '/pharmacy/doctors' },
    ];
    return { total: sum(rows), rows, from };
}
