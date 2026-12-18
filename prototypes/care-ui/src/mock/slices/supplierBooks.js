// সাপ্লায়ারের লাভ-খরচ — the distributor's monthly "এই মাসে আসলে কত থাকল?", from data the app already has + the
// expenses they write (গাড়ি, বেতন, ভাড়া …). Same rules as the pharmacy's লাভ-লোকসান:
//   বিক্রি        = bills (sup_invoices) in the month, minus credit notes given to shops (returns / expiry)
//   মালের দাম     = cost of the goods on those bills — from the batches the godown sent (dispatch moves carry cost);
//                   a bill without that (old memo, typed bill) uses the owner's usual margin (sup_marginPct) → "আনুমানিক"
//   খরচ           = sup_expenses in the month
//   লাভ           = বিক্রি − মালের দাম − খরচ
// Never counted: money collected (not a sale), goods bought from the company (stock, not a cost until sold).
// Real build: GET /supplier/profit?month= over invoices, invoice_lines.cost, credit_notes, expenses.

import { lx } from '../../lib/format';

const DAY = 864e5;
const ago = (d, h = 11) => {
    const x = new Date(Date.now() - d * DAY);
    x.setHours(h, 0, 0, 0);
    return x.toISOString();
};

export const EXPENSE_KINDS = ['গাড়ি ও ডেলিভারি', 'বেতন', 'অফিস / গুদাম ভাড়া', 'বিদ্যুৎ ও মোবাইল', 'MR-এর যাতায়াত', 'অন্যান্য'];

const seedExpenses = () => [
    { id: 'SEX-1', at: ago(2), kind: 'গাড়ি ও ডেলিভারি', amount: 1800, note: 'ভ্যান তেল' },
    { id: 'SEX-2', at: ago(5), kind: 'MR-এর যাতায়াত', amount: 950, note: 'Sohel — মিরপুর রুট' },
    { id: 'SEX-3', at: ago(9), kind: 'বিদ্যুৎ ও মোবাইল', amount: 2400, note: '' },
    { id: 'SEX-4', at: ago(20), kind: 'অফিস / গুদাম ভাড়া', amount: 15000, note: 'গুদাম' },
    { id: 'SEX-5', at: ago(21), kind: 'বেতন', amount: 28000, note: '২ জন MR + ডেলিভারি' },
    { id: 'SEX-6', at: ago(38), kind: 'বেতন', amount: 28000, note: '' },
    { id: 'SEX-7', at: ago(40), kind: 'অফিস / গুদাম ভাড়া', amount: 15000, note: '' },
    { id: 'SEX-8', at: ago(45), kind: 'গাড়ি ও ডেলিভারি', amount: 3200, note: '' },
];

/** First and last day of a month offset (0 = this month, -1 = last month). */
/** { from, to, label, labelBn } — `label` follows the app language (screens); `labelBn` always Bangla (AI answer text). */
export function monthRange(offset = 0) {
    const t = new Date();
    const from = new Date(t.getFullYear(), t.getMonth() + offset, 1);
    const to = new Date(t.getFullYear(), t.getMonth() + offset + 1, 1);
    const labelBn = from.toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' });
    return { from, to, labelBn, get label() { return lx(labelBn, from.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })); } };
}
const inRange = (at, r) => {
    const d = new Date(at);
    return d >= r.from && d < r.to;
};

/** The month's profit picture. → { sales, returns, cost, costGuess, guessBills, gross, expenses, byKind, profit } */
export function supplierProfit(st, r) {
    const margin = (st.sup_marginPct ?? 12) / 100;
    const bills = (st.sup_invoices || []).filter((i) => inRange(i.at, r));
    const moves = st.sup_stockMoves || [];
    let cost = 0;
    let costGuess = 0;
    let guessBills = 0;
    for (const b of bills) {
        const sent = b.poId ? moves.filter((m) => m.type === 'dispatch' && m.ref === b.poId && m.cost != null) : [];
        if (sent.length) cost += sent.reduce((a, m) => a + -m.qty * m.cost, 0);
        else {
            costGuess += b.amount * (1 - margin);
            guessBills += 1;
        }
    }
    const sales = bills.reduce((a, b) => a + b.amount, 0);
    const returns = (st.sup_creditNotes || []).filter((c) => !c.own && inRange(c.at, r)).reduce((a, c) => a + (c.amount || 0), 0);
    const exp = (st.sup_expenses || []).filter((e) => inRange(e.at, r));
    const expenses = exp.reduce((a, e) => a + e.amount, 0);
    const byKind = Object.entries(exp.reduce((a, e) => ({ ...a, [e.kind]: (a[e.kind] || 0) + e.amount }), {})).sort((a, b) => b[1] - a[1]);
    const net = sales - returns;
    // a returned bill gives its goods back too: take the cost share of the returns off the cost
    const costAll = cost + costGuess;
    const costNet = sales ? costAll * (net / sales) : 0;
    const gross = net - costNet;
    return { sales, returns, net, cost: Math.round(costNet), guessed: guessBills > 0, guessBills, gross: Math.round(gross), expenses, byKind, list: exp.sort((a, b) => b.at.localeCompare(a.at)), profit: Math.round(gross - expenses), bills: bills.length };
}

export default {
    seed: () => ({
        sup_expenses: seedExpenses(), // { id, at, kind, amount, note, by? }
        sup_marginPct: 12, // usual margin on a bill when its goods' cost is not known (old memo / typed bill)
    }),
    actions: ({ setState, notify, nextId }) => ({
        /** খরচ লিখুন — one line; it shows on "আজ" and in this month's লাভ-খরচ. */
        sup_addExpense: ({ kind, amount, note = '', at }) => {
            const v = Math.round(Number(amount) || 0);
            if (v <= 0) return notify('টাকার পরিমাণ দিন', 'error');
            setState((s) => ({ ...s, sup_expenses: [{ id: nextId('SEX'), at: at || new Date().toISOString(), kind, amount: v, note }, ...(s.sup_expenses || [])] }));
            notify('খরচ লেখা হলো', 'success');
        },
        sup_deleteExpense: (id) => setState((s) => ({ ...s, sup_expenses: (s.sup_expenses || []).filter((e) => e.id !== id) })),
        sup_setMargin: (pct) => setState((s) => ({ ...s, sup_marginPct: Math.max(0, Math.min(50, Number(pct) || 0)) })),
    }),
};
