import { localDay } from '../../lib/format';
﻿// Slice owned by: Agent F — finance, P&L, cash flow, expenses, BI, AI business assistant, planner.
// Contract: seed() returns NEW state keys (prefix them); actions(api) returns functions.
// api = { setState, getState, notify, nextId, deductFefo }.
//
// Reuses (does not duplicate) core/other-slice state:
//   expenses (core)          — every expense row lives here. Rows written by Finance carry the extended shape
//                              { id, at, head, amount, category, account, note, receipt, addedBy, role, status:'approved'|'pending'|'rejected',
//                                outletId, recurringId }. Older/simple rows ({ id, at, head, amount }) are read with defaults.
//   stk_accounts / stk_payments (pharmacyStock) — balances + money in/out log. Expenses also write a stk_payments row (partyType 'expense').
//
// State keys (prefix fin_):
//   fin_transactions  owner/internal money moves { id, at, type:'transfer'|'drawing'|'capital', from, to, amount, note, by }
//   fin_recurring     recurring expense templates { id, head, category, amount, account, outletId, day, mode:'auto'|'confirm', active, lastPosted:'YYYY-MM' }
//   fin_settings      { charges: { bKash, Nagad, Card, Rocket } (% per receipt), approvalLimit (৳ — staff expense above this needs owner approval) }
//   fin_chat          AI business assistant conversation { id, at, role:'user'|'ai', text, answer? }
//   fin_dismissed     { [alertKey]: 'YYYY-MM-DD' } proactive alerts hidden for the day
//   fin_plans         saved startup-planner scenarios { id, at, name, inputs }
//   fin_rateBook      older purchase rates by supplier (history before this demo) { medicineId, supplierId, unit, rate, at }
//
// Pre-demo history (daily sales by outlet, expenses, cash flows, losses) is generated deterministically in
// src/portals/pharmacy/F_engine.js — it is not stored, so localStorage stays small.

const now = () => new Date().toISOString();
const ym = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const prevYm = () => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    return ym(d);
};
const daysAgoIso = (n) => {
    const d = new Date();
    d.setDate(d.getDate() - n);
    d.setHours(11, 0, 0, 0);
    return d.toISOString();
};

/** Expense categories from chat 16 (value = stored key). */
export const EXPENSE_CATEGORIES = [
    { value: 'Rent', bn: 'দোকান ভাড়া' },
    { value: 'Salary', bn: 'কর্মচারীর বেতন' },
    { value: 'Electricity', bn: 'বিদ্যুৎ বিল' },
    { value: 'Internet', bn: 'ইন্টারনেট বিল' },
    { value: 'Transport', bn: 'মালামাল পরিবহন' },
    { value: 'Maintenance', bn: 'দোকান মেরামত' },
    { value: 'Software', bn: 'সফটওয়্যার খরচ' },
    { value: 'Bank Charges', bn: 'ব্যাংক চার্জ' },
    { value: 'Marketing', bn: 'প্রচার খরচ' },
    { value: 'Interest', bn: 'লোনের সুদ' },
    { value: 'Other', bn: 'অন্যান্য' },
];
export const catBn = (v) => EXPENSE_CATEGORIES.find((c) => c.value === v)?.bn || v;

/**
 * What the owner took money out for (মালিকের উত্তোলন) — never a shop expense, never in profit; shown per kind so the
 * owner sees "বাসার জন্য এ বছর কত নিলাম". Real build: Admin-managed list `drawing_categories` (like expense categories).
 */
export const DRAW_CATEGORIES = [
    { value: 'home', bn: 'বাসা বাজার ও সংসার' },
    { value: 'house_rent', bn: 'বাসা ভাড়া' },
    { value: 'education', bn: 'ছেলেমেয়ের পড়ালেখা' },
    { value: 'medical', bn: 'চিকিৎসা' },
    { value: 'personal', bn: 'নিজের কেনাকাটা' },
    { value: 'family', bn: 'আত্মীয়কে দেওয়া / ধার' },
    { value: 'other', bn: 'অন্যান্য' },
];
export const drawBn = (v) => DRAW_CATEGORIES.find((c) => c.value === v)?.bn || DRAW_CATEGORIES[0].bn;

/** Where the books start (the day the shop began using the app) — opening balances are as of this day. Default: 1st of last month. */
export const booksStartOf = (s) => {
    if (s?.fin_books?.start) return s.fin_books.start;
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

/**
 * Income the app cannot see by itself (sales, dues, lab / chamber fees are automatic) — written by hand in 2 taps.
 * Real build: table `shop_incomes` (docs/backend/changes-2026-11-16.md §16).
 */
export const INCOME_CATEGORIES = [
    { value: 'Incentive', bn: 'কোম্পানির ইনসেনটিভ' },
    { value: 'Rent', bn: 'ভাড়া পেলাম' },
    { value: 'Scrap', bn: 'কার্টন / ভাঙারি বিক্রি' },
    { value: 'Commission', bn: 'কমিশন' },
    { value: 'Other', bn: 'অন্যান্য আয়' },
];
export const incBn = (v) => INCOME_CATEGORIES.find((c) => c.value === v)?.bn || v;

/** Map a free-text head (old rows / other screens) to a category. */
export function categoryOf(head = '') {
    const h = head.toLowerCase();
    if (/rent|ভাড়া/.test(h)) return 'Rent';
    if (/salary|বেতন|payroll/.test(h)) return 'Salary';
    if (/electric|বিদ্যুৎ/.test(h)) return 'Electricity';
    if (/internet|wifi|ইন্টারনেট/.test(h)) return 'Internet';
    if (/transport|delivery|পরিবহন|ভ্যান/.test(h)) return 'Transport';
    if (/repair|maint|মেরামত/.test(h)) return 'Maintenance';
    if (/software|subscription|সফটওয়্যার/.test(h)) return 'Software';
    if (/bank|charge|চার্জ/.test(h)) return 'Bank Charges';
    if (/market|leaflet|boost|প্রচার/.test(h)) return 'Marketing';
    if (/interest|সুদ/.test(h)) return 'Interest';
    return 'Other';
}

/** Money accounts (ids match stk_accounts) and the payment-method name used in stk_payments. */
export const ACCOUNTS = [
    { id: 'cash', bn: 'ক্যাশ', en: 'Cash', method: 'Cash' },
    { id: 'bank', bn: 'ব্যাংক', en: 'Bank', method: 'Bank' },
    { id: 'bkash', bn: 'বিকাশ', en: 'bKash', method: 'bKash' },
    { id: 'nagad', bn: 'নগদ', en: 'Nagad', method: 'Nagad' },
    { id: 'rocket', bn: 'রকেট', en: 'Rocket', method: 'Rocket' },
];
/** Month closed (মাস বন্ধ)? → rows dated in it can't be changed any more (a correction is written today). */
export const monthClosed = (s, iso) => !!iso && (s?.fin_books?.closed || []).some((c) => c.month === String(iso).slice(0, 7));

/** Reasons for a bank / bKash difference — each one becomes the right kind of entry. */
export const CHECK_REASONS = [
    // owner 2026-11-27: day close is optional → cash the owner took home without writing shows up here, once in a while
    { value: 'drawing', bn: 'মালিক নিজের জন্য নিয়েছেন', side: 'out', cash: true },
    { value: 'expense', bn: 'খরচ হয়েছিল, লেখা হয়নি', side: 'out', cash: true },
    { value: 'charge', bn: 'ব্যাংক / বিকাশ চার্জ কেটেছে', side: 'out', cash: false },
    { value: 'interest', bn: 'ব্যাংক সুদ / ক্যাশব্যাক দিয়েছে', side: 'in', cash: false },
    { value: 'unknown', bn: 'জানি না — গরমিল হিসেবে রাখুন' },
];

/** The shop's own name for an account ("DBBL কারেন্ট") — falls back to the generic word. */
export const accName = (s, id) => s?.stk_accounts?.find((a) => a.id === id)?.name || accBn(id);
/** Accounts turned on (cash first) — every "কোথা থেকে / কোথায়" picker shows exactly these. */
export const moneyAccounts = (s, { all = false } = {}) =>
    [...(s?.stk_accounts || [])].filter((a) => all || a.active !== false).sort((a, b) => (a.id === 'cash' ? -1 : b.id === 'cash' ? 1 : 0));
/** Has this account ever been used? (then it can only be turned off, never deleted — the books keep its history) */
export function accountUsed(s, id) {
    const acc = (s.stk_accounts || []).find((a) => a.id === id);
    if (!acc) return false;
    if (Math.abs(acc.balance || 0) >= 0.01) return true;
    const kind = acc.method;
    const pays = (s.stk_payments || []).some((p) => p.method === id || (acc.counter && p.method === kind));
    const own = (s.fin_transactions || []).some((t) => t.from === id || t.to === id);
    const rows = [...(s.expenses || []), ...(s.fin_incomes || []), ...(s.fin_recurring || [])].some((x) => x.account === id);
    const checks = (s.fin_checks || []).some((c) => c.account === id);
    const slips = [...(s.wf_payslips || []), ...(s.wf_advances || [])].some((x) => x.method === id || x.account === id);
    const sales = acc.counter && (s.sales || []).some((x) => x.method === kind || (x.split || []).some((p) => p.method === kind));
    return pays || own || rows || checks || slips || sales;
}

export const accMethod = (id, accounts) => accounts?.find((a) => a.id === id)?.method || ACCOUNTS.find((a) => a.id === id)?.method || id || 'Cash';
export const accBn = (id) => ACCOUNTS.find((a) => a.id === id)?.bn || id;

const moveAcc = (accounts, id, delta) => (accounts || []).map((a) => (a.id === id ? { ...a, balance: Math.round((a.balance + delta) * 100) / 100 } : a));
const who = (s) => s.session?.userName || 'Hasan Ali';
const isOwnerish = (s) => ['owner', 'co_owner', 'manager', 'general_manager', 'accountant'].includes(s.session?.role || 'owner');

export default {
    seed: () => ({
        fin_transactions: [
            { id: 'FT-11', at: daysAgoIso(4), type: 'transfer', from: 'bkash', to: 'bank', amount: 15000, note: 'bKash থেকে ব্যাংকে জমা', by: 'Hasan Ali' },
            { id: 'FT-12', at: daysAgoIso(9), type: 'drawing', category: 'home', from: 'bank', to: null, amount: 20000, note: 'বাসার খরচ (মালিকের উত্তোলন)', by: 'Hasan Ali' },
            { id: 'FT-13', at: daysAgoIso(6), type: 'capital', from: null, to: 'bank', amount: 50000, note: 'নতুন ফ্রিজ ও স্টকের জন্য মালিকের টাকা', by: 'Hasan Ali' },
            // নমুনা — every money kind the "টাকা কোথায়" page explains: a loan, its repayment, a fridge bought (asset), school fees
            { id: 'FT-14', at: daysAgoIso(20), type: 'loan_in', from: null, to: 'bank', amount: 100000, lender: 'BRAC ব্যাংক (SME লোন)', note: 'স্টক বাড়ানোর লোন — ১২ কিস্তি', by: 'Hasan Ali', demo: true },
            { id: 'FT-15', at: daysAgoIso(5), type: 'asset', from: 'bank', to: null, amount: 48000, name: 'ওষুধের ফ্রিজ (Walton, ২ দরজা)', note: 'ইনসুলিন রাখার জন্য', by: 'Hasan Ali', demo: true },
            { id: 'FT-16', at: daysAgoIso(2), type: 'loan_pay', from: 'bank', to: null, amount: 8500, lender: 'BRAC ব্যাংক (SME লোন)', note: '১ম কিস্তি (আসল)', by: 'Hasan Ali', demo: true },
            { id: 'FT-17', at: daysAgoIso(3), type: 'drawing', category: 'education', from: 'cash', to: null, amount: 6000, note: 'মেয়ের স্কুলের বেতন', by: 'Hasan Ali', demo: true },
        ],
        // the day the shop started its books in the app + what it owned / owed that day (Opening wizard).
        // Cash, bank, stock and dues are worked out from today's numbers; these are the things the app cannot see.
        // otherStock: demo only — the ~2,400 items of the rest of the catalogue have no batches in the demo, but they sell (বাকি ক্যাটালগ); their shelf value at cost
        fin_books: { openingAssets: [{ name: 'তাক, কাউন্টার, কম্পিউটার, প্রিন্টার, পুরনো ফ্রিজ', amount: 185000 }], openingLoans: [], closed: [], otherStock: 520000, demo: true },
        // "ব্যাংক / বিকাশে আসলে কত আছে" checks — { id, at, account, app, actual, diff, reason, by }; নমুনা: bKash matched
        fin_checks: [{ id: 'BC-1', at: daysAgoIso(10), account: 'bkash', app: 21480, actual: 21480, diff: 0, reason: null, by: 'Hasan Ali', demo: true }],
        fin_recurring: [
            { id: 'RC-1', head: 'দোকান ভাড়া — Mirpur 10', category: 'Rent', amount: 18000, account: 'bank', outletId: 'main', day: 1, mode: 'confirm', active: true, lastPosted: prevYm() },
            { id: 'RC-2', head: 'দোকান ভাড়া — Mirpur 1', category: 'Rent', amount: 10000, account: 'bank', outletId: 'mirpur1', day: 1, mode: 'confirm', active: true, lastPosted: prevYm() },
            { id: 'RC-3', head: 'ইন্টারনেট বিল (Link3)', category: 'Internet', amount: 1200, account: 'bkash', outletId: 'main', day: 10, mode: 'auto', active: true, lastPosted: prevYm() },
            { id: 'RC-4', head: 'NKPharmix সফটওয়্যার (Pro)', category: 'Software', amount: 1500, account: 'bank', outletId: 'main', day: 15, mode: 'auto', active: true, lastPosted: prevYm() },
        ],
        fin_settings: { charges: { bKash: 1.5, Nagad: 1.25, Card: 1.8, Rocket: 1.5 }, approvalLimit: 500 },
        // hand-written income (নমুনা: one of each kind the shop usually has) — { id, at, category, head, amount, account, by, status? }
        fin_incomes: [
            { id: 'INC-1', at: daysAgoIso(3), category: 'Incentive', head: 'Square — মাসের টার্গেট পূরণের ইনসেনটিভ', amount: 1500, account: 'bkash', by: 'Hasan Ali', demo: true },
            { id: 'INC-2', at: daysAgoIso(1), category: 'Scrap', head: 'খালি কার্টন বিক্রি', amount: 120, account: 'cash', by: 'Hasan Ali', demo: true },
        ],
        fin_edits: [], // { at, by, kind: income|expense, id, from, to, reason } — every change to a written row (audit)
        fin_chat: [],
        fin_dismissed: {},
        fin_plans: [],
        fin_rateBook: [
            { medicineId: 1, supplierId: 3, unit: 'Box', rate: 100, at: daysAgoIso(15) },
            { medicineId: 1, supplierId: 2, unit: 'Box', rate: 104, at: daysAgoIso(40) },
            { medicineId: 3, supplierId: 3, unit: 'Box', rate: 485, at: daysAgoIso(15) },
            { medicineId: 3, supplierId: 2, unit: 'Box', rate: 498, at: daysAgoIso(55) },
            { medicineId: 4, supplierId: 1, unit: 'Box', rate: 342, at: daysAgoIso(21) },
            { medicineId: 5, supplierId: 1, unit: 'Box', rate: 292, at: daysAgoIso(33) },
            { medicineId: 6, supplierId: 3, unit: 'Box', rate: 362, at: daysAgoIso(15) },
            { medicineId: 6, supplierId: 2, unit: 'Box', rate: 371, at: daysAgoIso(62) },
            { medicineId: 7, supplierId: 2, unit: 'Box', rate: 392, at: daysAgoIso(50) },
            { medicineId: 9, supplierId: 3, unit: 'Box', rate: 318, at: daysAgoIso(15) },
            { medicineId: 9, supplierId: 1, unit: 'Box', rate: 326, at: daysAgoIso(27) },
            { medicineId: 10, supplierId: 2, unit: 'Box', rate: 198, at: daysAgoIso(44) },
            { medicineId: 11, supplierId: 3, unit: 'Box', rate: 165, at: daysAgoIso(70) },
            { medicineId: 12, supplierId: 2, unit: 'Carton', rate: 820, at: daysAgoIso(30) },
            { medicineId: 13, supplierId: 1, unit: 'Box', rate: 104, at: daysAgoIso(48) },
            { medicineId: 15, supplierId: 1, unit: 'Box', rate: 402, at: daysAgoIso(12) },
            { medicineId: 16, supplierId: 4, unit: 'Box', rate: 715, at: daysAgoIso(35) },
        ],
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        /** Add an expense (core `expenses`) and take the money out of an account. Staff entries above the limit wait for approval. */
        fin_addExpense: ({ category, amount, account = 'cash', note = '', head, receipt = null, outletId, at, recurringId, silent = false }) => {
            const s0 = getState();
            const id = nextId('EXP');
            const limit = s0.fin_settings?.approvalLimit ?? 500;
            const status = isOwnerish(s0) || amount <= limit ? 'approved' : 'pending';
            const row = {
                id, at: at || now(), head: head || note || catBn(category), amount, category, account, note, receipt,
                addedBy: who(s0), role: s0.session?.role || 'owner', status, outletId: outletId || (s0.session?.outletId && s0.session.outletId !== 'all' ? s0.session.outletId : 'main'), recurringId,
            };
            setState((s) => ({
                ...s,
                expenses: [row, ...(s.expenses || [])],
                stk_payments: [{ id: nextId('PAY'), at: row.at, dir: 'out', partyType: 'expense', partyId: null, amount, method: accMethod(account), ref: id, note: row.head }, ...(s.stk_payments || [])],
                stk_accounts: moveAcc(s.stk_accounts, account, -amount),
            }));
            if (!silent) notify(status === 'pending' ? `খরচ ৳${amount} সেভ — মালিকের অনুমোদনের অপেক্ষায়` : `খরচ ৳${amount} যোগ হয়েছে (${accName(getState(), account)} থেকে)`);
            return id;
        },

        /** Hand-written income → its account goes up; shows in দিনের হিসাব and in profit (other income). */
        fin_addIncome: ({ category = 'Other', amount, account = 'cash', head = '', silent = false }) => {
            const s0 = getState();
            const id = nextId('INC');
            const row = { id, at: now(), category, head: head.trim() || incBn(category), amount, account, by: who(s0) };
            setState((s) => ({
                ...s,
                fin_incomes: [row, ...(s.fin_incomes || [])],
                stk_accounts: moveAcc(s.stk_accounts, account, amount),
            }));
            if (!silent) notify(`${row.head} ৳${amount} — আয়ে লেখা হলো (${accName(getState(), account)})`);
            return id;
        },

        /**
         * Change or remove a hand-written row (income or expense) — amount / what for, with a reason kept in fin_edits.
         * Who: today's row → whoever wrote it or the owner; an older row → the owner only (rule shown in the UI).
         * patch = { amount?, head? } · remove = true → the row is cancelled and its money goes back.
         */
        fin_editEntry: (kind, id, { patch = {}, remove = false, reason = '' }) => {
            const s0 = getState();
            const list = kind === 'income' ? s0.fin_incomes || [] : s0.expenses || [];
            const row = list.find((x) => x.id === id);
            if (!row) return;
            if (monthClosed(s0, row.at)) return notify('এই মাসের হিসাব বন্ধ — পুরনো লেখা বদলানো যাবে না। ভুল হলে আজকের তারিখে নতুন লেখা দিন।', 'error');
            const sign = kind === 'income' ? 1 : -1; // income added money to the account, expense took it out
            const newAmt = remove ? 0 : patch.amount ?? row.amount;
            // an expense written at day close has no payment row: its money is counted from the row itself (not booked)
            // → only the row changes; booked rows (income, expenses with a payment) also move the account
            const booked = kind === 'income' || (s0.stk_payments || []).some((p) => p.partyType === 'expense' && p.ref === id);
            const delta = booked ? sign * (newAmt - row.amount) : 0;
            const upd = (x) => (x.id === id ? { ...x, ...(remove ? { status: kind === 'income' ? 'cancelled' : 'rejected', cancelReason: reason } : patch), editedAt: now() } : x);
            setState((s) => ({
                ...s,
                ...(kind === 'income' ? { fin_incomes: s.fin_incomes.map(upd) } : { expenses: s.expenses.map(upd), stk_payments: (s.stk_payments || []).map((p) => (p.partyType === 'expense' && p.ref === id ? { ...p, amount: newAmt } : p)) }),
                stk_accounts: moveAcc(s.stk_accounts, row.account || 'cash', delta),
                fin_edits: [{ at: now(), by: who(s), kind, id, from: { amount: row.amount, head: row.head }, to: remove ? 'মুছে ফেলা' : { amount: newAmt, head: patch.head ?? row.head }, reason }, ...(s.fin_edits || [])],
            }));
            notify(remove ? `${row.head} মুছে ফেলা হলো — টাকার হিসাব ঠিক করা হয়েছে` : `${row.head} বদলানো হলো — ৳${newAmt}`);
        },

        /** Approve / reject a staff-entered expense. Reject puts the money back in the account (cash returned or recovered). */
        fin_decideExpense: (id, decision) => {
            const e = (getState().expenses || []).find((x) => x.id === id);
            if (!e) return;
            setState((s) => ({
                ...s,
                expenses: s.expenses.map((x) => (x.id === id ? { ...x, status: decision, decidedBy: who(s), decidedAt: now() } : x)),
                stk_accounts: decision === 'rejected' ? moveAcc(s.stk_accounts, e.account || 'cash', e.amount) : s.stk_accounts,
                stk_payments: decision === 'rejected' ? [{ id: nextId('PAY'), at: now(), dir: 'in', partyType: 'other', partyId: null, amount: e.amount, method: accMethod(e.account || 'cash'), ref: id, note: `খরচ বাতিল — টাকা ফেরত (${e.head})` }, ...(s.stk_payments || [])] : s.stk_payments,
            }));
            notify(decision === 'approved' ? 'খরচ অনুমোদিত — লাভ-লোকসানে যোগ হলো' : 'খরচ বাতিল — টাকা অ্যাকাউন্টে ফেরত ধরা হলো');
        },

        /** Move money between own accounts (not income, not expense). */
        fin_transfer: ({ from, to, amount, note = '' }) => {
            if (from === to) return notify('একই অ্যাকাউন্টে ট্রান্সফার হয় না', 'error');
            const id = nextId('FT');
            setState((s) => ({
                ...s,
                fin_transactions: [{ id, at: now(), type: 'transfer', from, to, amount, note, by: who(s) }, ...(s.fin_transactions || [])],
                stk_accounts: moveAcc(moveAcc(s.stk_accounts, from, -amount), to, amount),
            }));
            notify(`৳${amount} ${accName(getState(), from)} → ${accName(getState(), to)} ট্রান্সফার হয়েছে`);
            return id;
        },

        /** Owner puts money in (capital) or takes money out (drawings). Neither is income or expense. */
        fin_ownerEntry: ({ type, account, amount, note = '', category, silent = false }) => {
            const id = nextId('FT');
            const sign = type === 'capital' ? 1 : -1;
            setState((s) => ({
                ...s,
                fin_transactions: [{ id, at: now(), type, ...(type === 'drawing' ? { category: category || 'home' } : {}), from: type === 'drawing' ? account : null, to: type === 'capital' ? account : null, amount, note, by: who(s) }, ...(s.fin_transactions || [])],
                stk_accounts: moveAcc(s.stk_accounts, account, sign * amount),
            }));
            if (!silent) notify(type === 'capital' ? `মালিকের টাকা ৳${amount} যোগ হলো (আয় নয়)` : `মালিকের উত্তোলন ৳${amount} (${drawBn(category)}) — দোকানের খরচ নয়`);
            return id;
        },

        /**
         * Loan: take (money comes in, the loan is owed) or repay one instalment (principal lowers the loan; interest is a
         * real expense — written as an expense row "লোনের সুদ" so profit, cash flow and the expense list all see it).
         * Real build: POST /pharmacy/finance/loans · POST /pharmacy/finance/loans/{lender}/repay.
         */
        fin_loan: ({ kind, lender, account, amount = 0, interest = 0, note = '' }) => {
            const lenderName = (lender || '').trim();
            if (!lenderName) return notify('কার কাছ থেকে লোন — নাম লিখুন', 'error');
            if (!(amount > 0) && !(interest > 0)) return notify('টাকার পরিমাণ লিখুন', 'error');
            const id = nextId('FT');
            const take = kind === 'take';
            setState((s) => {
                let next = {
                    ...s,
                    fin_transactions: amount > 0 ? [{ id, at: now(), type: take ? 'loan_in' : 'loan_pay', from: take ? null : account, to: take ? account : null, amount, lender: lenderName, note, by: who(s) }, ...(s.fin_transactions || [])] : s.fin_transactions,
                    stk_accounts: moveAcc(s.stk_accounts, account, take ? amount : -amount),
                };
                if (!take && interest > 0) {
                    const eid = nextId('EXP');
                    const head = `লোনের সুদ — ${lenderName}`;
                    next = {
                        ...next,
                        expenses: [{ id: eid, at: now(), head, amount: interest, category: 'Interest', account, note, addedBy: who(s), role: s.session?.role || 'owner', status: 'approved', outletId: 'main' }, ...(next.expenses || [])],
                        stk_payments: [{ id: nextId('PAY'), at: now(), dir: 'out', partyType: 'expense', partyId: null, amount: interest, method: accMethod(account), ref: eid, note: head }, ...(next.stk_payments || [])],
                        stk_accounts: moveAcc(next.stk_accounts, account, -interest),
                    };
                }
                return next;
            });
            notify(take ? `লোন ৳${amount} ${accName(getState(), account)}-এ এলো — আয় নয়, দেনা` : `কিস্তি দেওয়া হলো: আসল ৳${amount}${interest > 0 ? ` + সুদ ৳${interest} (খরচ)` : ''}`);
            return id;
        },

        /** Something the shop keeps (fridge, rack, computer) — money becomes a shop asset, not an expense. */
        fin_buyAsset: ({ name, account, amount, note = '' }) => {
            if (!(name || '').trim() || !(amount > 0)) return notify('কী কিনলেন আর কত টাকা — দুটোই লিখুন', 'error');
            const id = nextId('FT');
            setState((s) => ({
                ...s,
                fin_transactions: [{ id, at: now(), type: 'asset', from: account, to: null, amount, name: name.trim(), note, by: who(s) }, ...(s.fin_transactions || [])],
                stk_accounts: moveAcc(s.stk_accounts, account, -amount),
            }));
            notify(`${name.trim()} ৳${amount} — দোকানের জিনিসপত্রে যোগ হলো (খরচ নয়)`);
            return id;
        },

        /**
         * "ব্যাংক / বিকাশে আসলে কত আছে?" — the owner types the real balance (statement / app), the difference is booked by its
         * reason: charge → expense (Bank Charges), interest → other income, unknown → গরমিল (cash short / over, shown at month end).
         * app = the app's balance at that moment (server computes it itself). Real build: POST /pharmacy/finance/balance-checks.
         */
        fin_balanceCheck: ({ account, app, actual, reason = 'unknown' }) => {
            const diff = Math.round((actual - app) * 100) / 100;
            const id = nextId('BC');
            setState((s) => {
                let next = { ...s, fin_checks: [{ id, at: now(), account, app, actual, diff, reason: diff ? reason : null, by: who(s) }, ...(s.fin_checks || [])] };
                if (!diff) return next;
                const amt = Math.abs(diff);
                if (reason === 'drawing' && diff < 0) {
                    // the owner's drawing (not an expense, not a loss) — same row as fin_ownerEntry
                    next = { ...next, fin_transactions: [{ id: nextId('FT'), at: now(), type: 'drawing', category: 'home', from: account, to: null, amount: amt, note: 'মালিক নিয়েছেন — মিলিয়ে পাওয়া', by: who(s) }, ...(next.fin_transactions || [])] };
                } else if ((reason === 'charge' || reason === 'expense') && diff < 0) {
                    const eid = nextId('EXP');
                    // expense: a small cost paid from the drawer that nobody wrote (চা, ভ্যান ভাড়া …) — a real cost, not a loss
                    const head = reason === 'expense' ? 'খরচ — লেখা হয়নি (ক্যাশ মিলিয়ে)' : `${accName(getState(), account)} চার্জ (মিলিয়ে পাওয়া)`;
                    next = {
                        ...next,
                        expenses: [{ id: eid, at: now(), head, amount: amt, category: reason === 'expense' ? 'Other' : 'Bank Charges', account, note: 'ব্যালান্স মিলিয়ে', addedBy: who(s), role: s.session?.role || 'owner', status: 'approved', outletId: 'main' }, ...(next.expenses || [])],
                        stk_payments: [{ id: nextId('PAY'), at: now(), dir: 'out', partyType: 'expense', partyId: null, amount: amt, method: accMethod(account), ref: eid, note: head }, ...(next.stk_payments || [])],
                    };
                } else if (reason === 'interest' && diff > 0) {
                    next = { ...next, fin_incomes: [{ id: nextId('INC'), at: now(), category: 'Other', head: `${accName(getState(), account)} সুদ / ক্যাশব্যাক`, amount: amt, account, by: who(s) }, ...(next.fin_incomes || [])] };
                } else {
                    next = { ...next, fin_transactions: [{ id: nextId('FT'), at: now(), type: 'adjust', from: diff < 0 ? account : null, to: diff > 0 ? account : null, amount: amt, note: `${accName(getState(), account)} মেলেনি — ${diff < 0 ? 'কম' : 'বেশি'} পাওয়া গেছে`, by: who(s) }, ...(next.fin_transactions || [])] };
                }
                // cash with the drawer open: the drawer's own number moves too, so a later day close is not short again.
                // fromCheck = already booked here (F_engine / F_ledger skip it as a register move).
                if (account === 'cash' && s.register?.openedAt && s.register.status !== 'closed') {
                    const reg = s.register;
                    const type = diff < 0 ? 'out' : 'in';
                    next = {
                        ...next,
                        sales_cashEntries: [{ id: nextId('CSH'), at: now(), type, amount: amt, reason: reason === 'drawing' ? 'মালিক নিয়েছেন (ক্যাশ মিলিয়ে)' : 'ক্যাশ মিলিয়ে', by: who(s), fromCheck: id }, ...(next.sales_cashEntries || [])],
                        register: { ...reg, cashIn: (reg.cashIn || 0) + (type === 'in' ? amt : 0), cashOut: (reg.cashOut || 0) + (type === 'out' ? amt : 0) },
                    };
                }
                return { ...next, stk_accounts: moveAcc(next.stk_accounts, account, diff) };
            });
            notify(diff ? (reason === 'drawing' && diff < 0 ? `মালিক নিয়েছেন ৳${Math.abs(diff)} — লেখা হলো (খরচ নয়, লোকসানও নয়)। এখন অ্যাপ আর আসল ক্যাশ সমান` : `${accName(getState(), account)}: ${diff < 0 ? 'কম' : 'বেশি'} ৳${Math.abs(diff)} — হিসাবে লেখা হলো, এখন অ্যাপ আর আসল ব্যালান্স সমান`) : `${accName(getState(), account)} মিলেছে ✓`);
            return id;
        },

        /**
         * The reason for a day-close cash shortage, found later (মাসের হিসাব → গরমিল): the same difference is booked as the
         * owner's drawing / an expense / a staff advance instead of a loss — the cash is NOT moved again.
         * kind: drawing | expense | staff | loss. Real build: POST /pharmacy/register-closings/{id}/explain.
         */
        fin_explainShort: ({ closingId, kind, category, label }) => {
            const c = (getState().sales_closings || []).find((x) => x.id === closingId);
            if (!c) return;
            if (monthClosed(getState(), c.date)) return notify('এই মাসের হিসাব বন্ধ — বদলানো যাবে না', 'error');
            setState((s) => ({
                ...s,
                sales_closings: s.sales_closings.map((x) => (x.id === closingId ? { ...x, explainedAs: { kind, category, by: who(s), at: now() }, diffReason: label || x.diffReason } : x)),
            }));
            notify(`কারণ লেখা হলো — ${label || kind}`);
        },

        /** মাস বন্ধ — the month's numbers are frozen (snapshot kept), rows dated in it can't be changed any more. */
        fin_closeMonth: ({ month, summary, label }) => {
            if (monthClosed(getState(), `${month}-01`)) return;
            setState((s) => ({ ...s, fin_books: { ...(s.fin_books || {}), closed: [{ month, at: now(), by: who(s), summary }, ...((s.fin_books || {}).closed || [])] } }));
            notify(`${label || month}-এর হিসাব বন্ধ হলো — এখন থেকে এই মাসের লেখা বদলাবে না`);
        },

        /**
         * Add or change one of the shop's money accounts (Settings → টাকার অ্যাকাউন্ট). method = kind (Cash / bKash / Nagad /
         * Rocket / Upay / Bank); counter = "কাউন্টারে এখানে টাকা আসে" — only one per kind; card = the bank with the card machine
         * (only one). opening = money already in it today (first time only). Real build: POST/PUT /pharmacy/money-accounts.
         */
        fin_saveAccount: ({ id, name, type = 'mfs', number = '', counter = true, card, chargePct, opening = 0 }) => {
            const s0 = getState();
            const isNew = !id;
            const nid = id || nextId('ACC').toLowerCase();
            const label = (name || '').trim() || (type === 'bank' ? 'ব্যাংক' : 'মোবাইল ব্যাংকিং');
            const old = (s0.stk_accounts || []).find((a) => a.id === nid);
            const pct = chargePct === '' || chargePct == null ? undefined : Math.max(0, Number(chargePct) || 0);
            setState((s) => {
                const list = s.stk_accounts || [];
                const row = {
                    ...(old || { id: nid, method: nid, balance: Math.round((Number(opening) || 0) * 100) / 100, active: true }),
                    name: label, type: old?.id === 'cash' ? 'cash' : type, number: number.trim(), counter: !!counter,
                    card: type === 'bank' && !!card, ...(pct != null ? { chargePct: pct } : {}),
                };
                // only one bank has the card machine
                const others = row.card ? list.map((a) => (a.id !== nid ? { ...a, card: false } : a)) : list;
                return { ...s, stk_accounts: isNew ? [...others, row] : others.map((a) => (a.id === nid ? row : a)) };
            });
            notify(isNew ? `${label} যোগ হলো${counter ? ' — কাউন্টারে দেখাবে' : ''}` : `${label} বদলানো হলো`);
            return nid;
        },

        /** Turn an account on / off. Cash is always on; an account with money in it can't be turned off (move the money first). */
        /**
         * প্রথম দিনের হিসাব (Opening) — what the shop has and owes on the day it starts using the app: money in each
         * account, customers' dues, suppliers' dues, shop equipment, loans. Stock comes from the opening-stock step.
         * The books start today; the owner's share that day = all of it − what is owed (worked out by the books).
         * Real build: POST /pharmacy/books/opening (one-time; later changes only by the owner with a reason, audited).
         * data = { accounts: [{ id?, name, type, amount }], customers: [{ name, phone, amount }], suppliers: [{ name, phone, amount }],
         *          assets: [{ name, amount }], loans: [{ lender, amount }] }
         */
        fin_setOpening: (data = {}) => {
            const today = localDay();
            const num = (v) => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);
            setState((s) => {
                let accounts = [...(s.stk_accounts || [])];
                for (const a of data.accounts || []) {
                    const amount = num(a.amount);
                    if (a.id && accounts.some((x) => x.id === a.id)) accounts = accounts.map((x) => (x.id === a.id ? { ...x, balance: amount } : x));
                    else if ((a.name || '').trim()) {
                        const id = nextId('ACC').toLowerCase();
                        accounts.push({ id, method: id, name: a.name.trim(), type: a.type === 'bank' ? 'bank' : 'mfs', number: '', active: true, counter: a.type !== 'bank', card: false, balance: amount });
                    }
                }
                let cid = Math.max(0, ...(s.customers || []).map((c) => Number(c.id) || 0)) + 1;
                const custs = (data.customers || []).filter((c) => (c.name || '').trim() && num(c.amount)).map((c) => ({ id: cid++, name: c.name.trim(), phone: (c.phone || '').trim(), due: num(c.amount), limit: Math.max(1000, num(c.amount) * 2), since: today }));
                let sid = Math.max(0, ...(s.suppliers || []).map((x) => Number(x.id) || 0)) + 1;
                const sups = (data.suppliers || []).filter((x) => (x.name || '').trim() && num(x.amount)).map((x) => ({ id: sid++, name: x.name.trim(), phone: (x.phone || '').trim(), companies: [], status: 'local', preferred: false, due: num(x.amount), lastPurchase: today, eta: '', sameDay: false }));
                return {
                    ...s,
                    stk_accounts: accounts,
                    customers: [...(s.customers || []), ...custs],
                    suppliers: [...(s.suppliers || []), ...sups],
                    fin_books: {
                        ...(s.fin_books || {}),
                        start: today,
                        openingAssets: (data.assets || []).filter((a) => (a.name || '').trim() && num(a.amount)).map((a) => ({ name: a.name.trim(), amount: num(a.amount) })),
                        openingLoans: (data.loans || []).filter((l) => (l.lender || '').trim() && num(l.amount)).map((l) => ({ lender: l.lender.trim(), amount: num(l.amount) })),
                        openingDone: true,
                        openingAt: now(),
                        demo: false,
                        otherStock: 0,
                    },
                };
            });
            notify('প্রথম দিনের হিসাব সেভ হলো — আজ থেকে খাতা শুরু');
        },

        /** Delete an account added by mistake — only if it was never used (else: turn it off). Cash can't be deleted. */
        fin_deleteAccount: (id) => {
            const s0 = getState();
            const a = (s0.stk_accounts || []).find((x) => x.id === id);
            if (!a) return false;
            if (a.system || a.id === 'cash') return notify('ক্যাশ মুছা যায় না', 'error'), false;
            if (accountUsed(s0, id)) return notify(`${a.name}-এ লেনদেন হয়েছে — মুছা যাবে না, বন্ধ করতে পারেন`, 'error'), false;
            setState((s) => ({ ...s, stk_accounts: s.stk_accounts.filter((x) => x.id !== id) }));
            notify(`${a.name} মুছে ফেলা হলো`);
            return true;
        },

        fin_toggleAccount: (id) => {
            const a = (getState().stk_accounts || []).find((x) => x.id === id);
            if (!a) return;
            if (a.system || a.id === 'cash') return notify('ক্যাশ সবসময় চালু থাকে', 'error');
            if (a.active !== false && Math.abs(a.balance || 0) >= 1) return notify(`${a.name}-এ ৳${Math.round(a.balance)} আছে — আগে "অ্যাকাউন্টে টাকা সরান" দিয়ে অন্য অ্যাকাউন্টে নিন, তারপর বন্ধ করুন`, 'error');
            setState((s) => ({ ...s, stk_accounts: s.stk_accounts.map((x) => (x.id === id ? { ...x, active: x.active === false } : x)) }));
            notify(a.active === false ? `${a.name} চালু হলো` : `${a.name} বন্ধ — কাউন্টার ও সব লিস্ট থেকে সরলো (পুরনো হিসাব থাকবে)`);
        },

        fin_saveRecurring: (tpl) => {
            setState((s) => {
                const list = s.fin_recurring || [];
                const exists = tpl.id && list.some((r) => r.id === tpl.id);
                const row = exists ? tpl : { ...tpl, id: nextId('RC'), active: true, lastPosted: ym() };
                return { ...s, fin_recurring: exists ? list.map((r) => (r.id === tpl.id ? { ...r, ...tpl } : r)) : [row, ...list] };
            });
            notify('নিয়মিত খরচ সেভ হয়েছে — প্রতি মাসে নিজে থেকে আসবে');
        },
        fin_toggleRecurring: (id) => setState((s) => ({ ...s, fin_recurring: (s.fin_recurring || []).map((r) => (r.id === id ? { ...r, active: !r.active } : r)) })),

        /** Post one due recurring expense for the current month (from the confirm queue). */
        fin_postRecurring: (id, { amount, silent } = {}) => {
            const s0 = getState();
            const r = (s0.fin_recurring || []).find((x) => x.id === id);
            if (!r || r.lastPosted === ym()) return;
            const at = new Date();
            at.setDate(Math.min(r.day, at.getDate()));
            at.setHours(10, 0, 0, 0);
            const amt = amount ?? r.amount;
            const eid = nextId('EXP');
            setState((s) => ({
                ...s,
                fin_recurring: s.fin_recurring.map((x) => (x.id === id ? { ...x, lastPosted: ym() } : x)),
                expenses: [{ id: eid, at: at.toISOString(), head: r.head, amount: amt, category: r.category, account: r.account, note: 'নিয়মিত খরচ', addedBy: r.mode === 'auto' ? 'Auto (নিয়মিত)' : who(s), role: 'owner', status: 'approved', outletId: r.outletId, recurringId: r.id }, ...(s.expenses || [])],
                stk_payments: [{ id: nextId('PAY'), at: at.toISOString(), dir: 'out', partyType: 'expense', partyId: null, amount: amt, method: accMethod(r.account), ref: eid, note: r.head }, ...(s.stk_payments || [])],
                stk_accounts: moveAcc(s.stk_accounts, r.account, -amt),
            }));
            if (!silent) notify(`${r.head} ৳${amt} খরচে যোগ হলো`);
        },
        /** Skip this month for a template (e.g. rent waived). */
        fin_skipRecurring: (id) => {
            setState((s) => ({ ...s, fin_recurring: (s.fin_recurring || []).map((x) => (x.id === id ? { ...x, lastPosted: ym() } : x)) }));
            notify('এ মাসের জন্য বাদ দেওয়া হলো');
        },
        /** Auto-mode templates whose day has come are posted without asking (called when Finance opens). */
        fin_runAutoRecurring: () => {
            const s0 = getState();
            const today = new Date().getDate();
            const due = (s0.fin_recurring || []).filter((r) => r.active && r.mode === 'auto' && r.lastPosted !== ym() && r.day <= today);
            if (!due.length) return 0;
            for (const r of due) {
                const at = new Date();
                at.setDate(r.day);
                at.setHours(10, 0, 0, 0);
                const eid = nextId('EXP');
                setState((s) => ({
                    ...s,
                    fin_recurring: s.fin_recurring.map((x) => (x.id === r.id ? { ...x, lastPosted: ym() } : x)),
                    expenses: [{ id: eid, at: at.toISOString(), head: r.head, amount: r.amount, category: r.category, account: r.account, note: 'নিয়মিত খরচ (স্বয়ংক্রিয়)', addedBy: 'Auto (নিয়মিত)', role: 'owner', status: 'approved', outletId: r.outletId, recurringId: r.id }, ...(s.expenses || [])],
                    stk_payments: [{ id: nextId('PAY'), at: at.toISOString(), dir: 'out', partyType: 'expense', partyId: null, amount: r.amount, method: accMethod(r.account), ref: eid, note: r.head }, ...(s.stk_payments || [])],
                    stk_accounts: moveAcc(s.stk_accounts, r.account, -r.amount),
                }));
            }
            notify(`${due.length}টি নিয়মিত খরচ নিজে থেকে যোগ হয়েছে (${due.map((d) => d.head).join(', ')})`);
            return due.length;
        },

        fin_setCharge: (method, value) => setState((s) => ({ ...s, fin_settings: { ...s.fin_settings, charges: { ...(s.fin_settings?.charges || {}), [method]: value } } })),
        fin_setApprovalLimit: (value) => setState((s) => ({ ...s, fin_settings: { ...s.fin_settings, approvalLimit: value } })),

        fin_chatPush: (msgs) => setState((s) => ({ ...s, fin_chat: [...(s.fin_chat || []), ...msgs.map((m) => ({ id: nextId('CH'), at: now(), ...m }))].slice(-60) })),
        fin_chatClear: () => {
            setState((s) => ({ ...s, fin_chat: [] }));
            notify('চ্যাট মুছে ফেলা হয়েছে');
        },
        fin_dismissAlert: (key) => {
            setState((s) => ({ ...s, fin_dismissed: { ...(s.fin_dismissed || {}), [key]: localDay() } }));
            notify('আজকের জন্য সতর্কতাটি লুকানো হলো');
        },

        fin_savePlan: (name, inputs) => {
            setState((s) => ({ ...s, fin_plans: [{ id: nextId('PLN'), at: now(), name, inputs }, ...(s.fin_plans || [])].slice(0, 10) }));
            notify('পরিকল্পনা সেভ হয়েছে');
        },
        fin_deletePlan: (id) => {
            setState((s) => ({ ...s, fin_plans: (s.fin_plans || []).filter((p) => p.id !== id) }));
            notify('পরিকল্পনা মুছে ফেলা হয়েছে');
        },
    }),
};
