import { lx } from '../../lib/format';
// Pharmacy book — chart of accounts (Bangla, owner words) + posting rules + the owner's views
// ("টাকা কোথায়", টাইমলাইন, টাকার পথ) on top of the shared double-entry core (src/lib/ledger/core.js).
//
// Prototype: entries are PROJECTED from the business records the store already keeps (sales, purchases, payments,
// expenses, returns, losses, owner / loan / asset rows) — one rule per event kind, in `postAll`. The real build runs the
// same rules when the event is saved and stores the entry (journal_entries / journal_lines), in the same DB transaction.
// Opening balances: the prototype works them out backwards from today's numbers (cash, stock, dues) so the demo's
// made-up history and today's balances agree; the real build takes them from the Opening wizard on the first day.

import { entry, dr, cr, roundOff, balancesOf, partyBalances, natural, trialBalance, accountRows, GROUPS, imbalance } from '../../lib/ledger/core';
import { history, liveSales, returnLineCost, allLosses, balances, keyOf, dkey, fromKey, addDays, today0, computePnl, recurringDue } from './F_engine';
import { accountFor, chargePctOf } from '../../mock/slices/pharmacyStock';
import { EXPENSE_CATEGORIES, DRAW_CATEGORIES, booksStartOf, drawBn, categoryOf } from '../../mock/slices/finance';
import { medicineOf, ownServiceOf, doctorFeeOf } from '../../lib/saleParts';

const full = (st) => (st?.__all ? { ...st, ...st.__all } : st);
const r2 = (n) => Math.round((n || 0) * 100) / 100;

/* =================================================================== chart */

export const C = {
    OPEN: '3000', CAP: '3100',
    REC: '1200', INV: '1300', CLAIM: '1400', STAFF: '1500', ASSET: '1600', SUSP: '1950', REG: '1990',
    PAY: '2100', DOC: '2200', LOAN: '2300', CADV: '2400',
    SALES: '4100', DISC: '4110', RET: '4120', ROUND: '4150', SERVICE: '4200', OTHER: '4300',
    COGS: '5100', LOSS: '5200', SHORT: '5300', CHARGE: '6900',
};
export const M = (id) => `M:${id}`; // money account (cash / bank / bKash …) — one per stk_accounts row
export const E = (cat) => `E:${cat}`; // expense category
export const D = (cat) => `D:${cat}`; // owner drawing kind

const MONEY_BN = { cash: 'ক্যাশ', bank: 'ব্যাংক', bkash: 'বিকাশ', nagad: 'নগদ', rocket: 'রকেট' };

/** The pharmacy template. Real build: seeded per shop from `ledger_account_templates` (book_type = pharmacy). */
export function chartOf(st) {
    // the shop's own names (Settings → টাকার অ্যাকাউন্ট); an account turned off stays in the chart (old entries) but is hidden when empty
    const money = (st.stk_accounts || []).map((a) => ({ code: M(a.id), name: a.name || MONEY_BN[a.id] || a.id, group: 'asset', money: true, off: a.active === false }));
    return [
        ...money,
        { code: C.REC, name: 'কাস্টমারের কাছে পাবো', group: 'asset', party: 'customer' },
        { code: C.INV, name: 'ওষুধের স্টক (কেনা দামে)', group: 'asset' },
        { code: C.CLAIM, name: 'কোম্পানি / সাপ্লায়ারের কাছে পাওনা', group: 'asset' },
        { code: C.STAFF, name: 'কর্মচারীর অগ্রিম', group: 'asset', party: 'staff' },
        { code: C.ASSET, name: 'দোকানের জিনিসপত্র', group: 'asset', hint: 'ফ্রিজ, তাক, কম্পিউটার — খরচ নয়, দোকানের সম্পদ' },
        { code: C.SUSP, name: 'অনুমোদনের অপেক্ষায় খরচ', group: 'asset', check: true },
        { code: C.REG, name: 'ক্যাশ রেজিস্টারের হিসাব (যাচাই বাকি)', group: 'asset', check: true },
        { code: C.PAY, name: 'সাপ্লায়ারকে দেবো', group: 'liability', party: 'supplier' },
        { code: C.DOC, name: 'ডাক্তারকে দেবো (তাঁর ফি)', group: 'liability' },
        { code: C.LOAN, name: 'লোন', group: 'liability', party: 'lender' },
        { code: C.CADV, name: 'কাস্টমারের অগ্রিম / ফেরত পাওনা', group: 'liability', party: 'customer' },
        { code: C.OPEN, name: 'শুরুর মূলধন (খাতা শুরুর দিন)', group: 'equity' },
        { code: C.CAP, name: 'মালিক ব্যবসায় দিলেন', group: 'equity' },
        ...DRAW_CATEGORIES.map((c) => ({ code: D(c.value), name: `মালিক তুললেন — ${c.bn}`, group: 'equity', contra: true, drawing: true })),
        { code: C.SALES, name: 'ওষুধ বিক্রি', group: 'income' },
        { code: C.DISC, name: 'ডিসকাউন্ট দেওয়া', group: 'income', contra: true },
        { code: C.RET, name: 'বিক্রি ফেরত', group: 'income', contra: true },
        { code: C.ROUND, name: 'রাউন্ড-অফ', group: 'income' },
        { code: C.SERVICE, name: 'সেবা ফি (পরামর্শ, স্বাস্থ্য মাপা)', group: 'income' },
        { code: C.OTHER, name: 'অন্য আয় (ইনসেনটিভ, কার্টন …)', group: 'income' },
        { code: C.COGS, name: 'বিক্রি হওয়া ওষুধের কেনা দাম', group: 'expense', cogs: true },
        { code: C.LOSS, name: 'মেয়াদ শেষ / নষ্ট / স্টক গরমিল', group: 'expense', loss: true },
        { code: C.SHORT, name: 'ক্যাশ / ব্যালান্স গরমিল', group: 'expense', loss: true, hint: 'দিনশেষে ক্যাশ কম / বেশি, ব্যাংক / বিকাশ না মেলা' },
        { code: C.CHARGE, name: 'বিকাশ / নগদ / কার্ডের চার্জ', group: 'expense' },
        ...EXPENSE_CATEGORIES.map((c) => ({ code: E(c.value), name: c.bn, group: 'expense' })),
    ];
}

/* =================================================================== posting rules */

// Entry kinds (journal_entries.type) — the owner sees these words in the timeline.
export const KIND = {
    opening: { bn: 'খাতা শুরুর হিসাব', tone: 'violet' },
    sale: { bn: 'বিক্রি', tone: 'green' },
    sale_day: { bn: 'দিনের বিক্রি', tone: 'green' },
    purchase: { bn: 'মাল কেনা', tone: 'blue' },
    return: { bn: 'বিক্রি ফেরত', tone: 'red' },
    collection: { bn: 'বাকি আদায়', tone: 'green' },
    supplier_pay: { bn: 'সাপ্লায়ারকে টাকা', tone: 'amber' },
    expense: { bn: 'খরচ', tone: 'red' },
    income: { bn: 'অন্য আয়', tone: 'green' },
    transfer: { bn: 'টাকা সরানো', tone: 'slate' },
    capital: { bn: 'মালিক টাকা দিলেন', tone: 'violet' },
    drawing: { bn: 'মালিক টাকা তুললেন', tone: 'violet' },
    loan_in: { bn: 'লোন নেওয়া', tone: 'violet' },
    loan_pay: { bn: 'লোনের কিস্তি', tone: 'amber' },
    asset: { bn: 'দোকানের জিনিস কেনা', tone: 'blue' },
    loss: { bn: 'স্টকে ক্ষতি', tone: 'red' },
    charge: { bn: 'বিকাশ / কার্ড চার্জ', tone: 'slate' },
    staff: { bn: 'কর্মচারীর অগ্রিম', tone: 'amber' },
    register: { bn: 'ক্যাশ রেজিস্টার', tone: 'slate' },
    gormil: { bn: 'ক্যাশ গরমিল', tone: 'red' },
    adjust: { bn: 'ব্যালান্স মেলানো', tone: 'amber' },
    other: { bn: 'অন্যান্য', tone: 'slate' },
};

const nameOf = (list, id) => (list || []).find((x) => x.id === id)?.name;
const atOf = (key, h = 22) => {
    const d = fromKey(key);
    d.setHours(h, 0, 0, 0);
    return d.toISOString();
};

/** Every entry from `start` (date key) to now, newest last. Pure — the server version runs per event. */
function postAll(st, start) {
    const out = [];
    const ok = (key) => key >= start;
    const push = (e) => e && e.lines.length && out.push(e);
    const cost = (id) => (st.medicines || []).find((m) => m.id === id)?.cost || 0;
    const charges = st.fin_settings?.charges || {};
    const H = history(st);
    const cust = (id) => ({ type: 'customer', id, name: nameOf(st.customers, id) || (id ? `কাস্টমার #${id}` : 'নাম ছাড়া কাস্টমার') });
    const sup = (id) => ({ type: 'supplier', id, name: nameOf(st.suppliers, id) || `সাপ্লায়ার #${id}` });

    /* ---- sales: pre-demo days (one entry per outlet-day) ---- */
    for (const d of H.days) {
        if (!ok(d.date)) continue;
        const lines = [];
        let debits = 0;
        for (const [m, v] of Object.entries(d.byMethod)) {
            if (!v) continue;
            // demo history only: old day totals have dues with no customer name (and their made-up collections) that the
            // customer list never had — booked as counter cash so "পাবো" always equals the customers' real dues.
            lines.push(dr(M(m === 'Due' ? 'cash' : accountFor(m, st.stk_accounts)), v));
            debits += v;
        }
        const disc = d.lines.reduce((a, l) => a + l.disc, 0);
        const ret = d.lines.reduce((a, l) => a + l.retAmt, 0);
        const cogs = d.lines.reduce((a, l) => a + (l.cogs ?? (l.qty - l.retQty) * cost(l.medicineId)), 0);
        lines.push(dr(C.DISC, disc), dr(C.RET, ret), cr(C.SALES, debits + disc + ret), dr(C.COGS, cogs), cr(C.INV, cogs));
        push(entry({ id: `SD-${d.date}-${d.outletId}`, at: atOf(d.date), key: d.date, type: 'sale_day', title: `${d.outletId === 'main' ? 'Mirpur 10' : 'Mirpur 1'} — ${d.invoices}টা বিল`, outletId: d.outletId, source: { kind: 'sales', to: '/pharmacy/sales' }, lines }));
    }

    /* ---- sales: live invoices ---- */
    for (const s of liveSales(st)) {
        if (!ok(s.key)) continue;
        const raw = (st.sales || []).find((x) => x.id === s.id) || {};
        const lines = [];
        for (const [m, v] of Object.entries(s.byMethod)) {
            if (m === 'Due') lines.push(dr(C.REC, v, raw.customerId ? cust(raw.customerId) : undefined));
            else {
                lines.push(dr(M(accountFor(m, st.stk_accounts)), v));
                const pct = chargePctOf(m, st.stk_accounts, charges);
                if (pct) lines.push(dr(C.CHARGE, (v * pct) / 100), cr(M(accountFor(m, st.stk_accounts)), (v * pct) / 100));
            }
        }
        const disc = s.lines.reduce((a, l) => a + l.disc, 0);
        const cogs = s.lines.reduce((a, l) => a + (l.cogs ?? l.qty * cost(l.medicineId)), 0);
        lines.push(dr(C.DISC, disc), cr(C.SALES, medicineOf(raw) + disc), cr(C.SERVICE, ownServiceOf(raw)), cr(C.DOC, doctorFeeOf(raw)), dr(C.COGS, cogs), cr(C.INV, cogs));
        const who = raw.customerId ? nameOf(st.customers, raw.customerId) : '';
        push(roundOff(entry({ id: s.id, at: s.at, key: s.key, type: 'sale', title: `বিল ${s.id}${who ? ` — ${who}` : ''}`, outletId: s.outletId, source: { kind: 'sale', id: s.id, to: '/pharmacy/sales' }, lines }), C.ROUND));
    }

    /* ---- sale returns: money back (or the due goes down), stock comes back at cost ---- */
    for (const r of st.sales_returns || []) {
        const key = keyOf(r.at);
        if (!ok(key) || !r.amount) continue;
        const back = (r.lines || []).reduce((a, l) => a + returnLineCost(st, r, l), 0);
        const to = r.refund === 'cash' ? cr(M('cash'), r.amount) : r.refund === 'due' ? cr(C.REC, r.amount, cust(r.customerId)) : cr(C.CADV, r.amount, cust(r.customerId));
        push(entry({ id: r.id, at: r.at, key, type: 'return', title: `${r.invoiceId || 'রসিদ ছাড়া'} ফেরত`, outletId: r.outletId, source: { kind: 'return', id: r.id, to: '/pharmacy/returns' }, lines: [dr(C.RET, r.amount), to, dr(C.INV, back), cr(C.COGS, back)] }));
    }

    /* ---- purchases: stock up, the supplier is owed (what was paid comes as a payment row) ---- */
    for (const p of [...(st.purchases || []), ...(st.stk_pastPurchases || []), ...H.purchases]) {
        const key = keyOf(p.at);
        if (!ok(key) || !(p.total > 0)) continue;
        push(entry({ id: p.id, at: p.at, key, type: 'purchase', title: `${nameOf(st.suppliers, p.supplierId) || 'সাপ্লায়ার'}${p.invoice ? ` · মেমো ${p.invoice}` : ''}`, source: { kind: 'purchase', id: p.id, to: '/pharmacy/purchase-history' }, lines: [dr(C.INV, p.total), cr(C.PAY, p.total, sup(p.supplierId))] }));
    }

    /* ---- stock losses (expiry, damage, count difference, claims short) ---- */
    for (const l of allLosses(st)) {
        if (!ok(l.key) || !l.value) continue;
        push(entry({ id: `LS-${l.id}`, at: l.at, key: l.key, type: 'loss', tag: l.kind, title: `${(st.medicines || []).find((m) => m.id === l.medicineId)?.brand || 'ওষুধ'} — ${l.note || ''}`, source: { kind: 'loss', to: '/pharmacy/stock?tab=expired' }, lines: [dr(C.LOSS, l.value), cr(C.INV, l.value)] }));
    }

    /* ---- owner took shop medicine home: stock down at cost, written as the owner's drawing (not a shop loss) ---- */
    for (const a of st.stk_adjustments || []) {
        if (a.reason !== 'Owner use' || !(a.baseQty < 0)) continue;
        const key = keyOf(a.at);
        const med = (st.medicines || []).find((m) => m.id === a.medicineId);
        const value = Math.round(-a.baseQty * (a.cost ?? med?.cost ?? 0) * 100) / 100;
        if (!ok(key) || !value) continue;
        push(entry({ id: `OU-${a.id}`, at: a.at, key, type: 'drawing', tag: 'home', title: `মালিক নিজে নিলেন — ${med?.brand || 'ওষুধ'}${a.note ? ` (${a.note})` : ''}`, source: { kind: 'adjustment', id: a.id, to: '/pharmacy/adjustments' }, lines: [dr(D('home'), value), cr(C.INV, value)] }));
    }

    /* ---- pre-demo money flows (sales money and expenses are posted with their own events) ---- */
    for (const [i, f] of H.flows.entries()) {
        if (!ok(f.key) || f.type === 'sale' || f.type === 'expense' || (f.type === 'transfer' && f.dir === 'in')) continue;
        const acc = M(f.account);
        const id = `HF-${i}-${f.at.slice(0, 10)}-${f.account}-${f.type}`;
        const base = { id, at: f.at, key: f.key, title: f.note, outletId: f.outletId };
        if (f.type === 'charge') push(entry({ ...base, type: 'charge', lines: [dr(C.CHARGE, f.amount), cr(acc, f.amount)] }));
        else if (f.type === 'collection') push(entry({ ...base, type: 'transfer', title: `${f.note} (পুরনো খাতা)`, lines: [dr(acc, f.amount), cr(M('cash'), f.amount)] })); // see the note on old day dues above
        else if (f.type === 'supplier') push(entry({ ...base, type: 'supplier_pay', title: `${nameOf(st.suppliers, f.supplierId) || 'সাপ্লায়ার'} — ${f.note}`, lines: [dr(C.PAY, f.amount, sup(f.supplierId)), cr(acc, f.amount)] }));
        else if (f.type === 'transfer') push(entry({ ...base, type: 'transfer', lines: [dr(M(f.to), f.amount), cr(acc, f.amount)] }));
        else if (f.type === 'capital') push(entry({ ...base, type: 'capital', lines: [dr(acc, f.amount), cr(C.CAP, f.amount)] }));
        else if (f.type === 'drawing') push(entry({ ...base, type: 'drawing', lines: [dr(D('home'), f.amount), cr(acc, f.amount)] }));
    }
    for (const e of H.expenses) {
        const key = keyOf(e.at);
        if (!ok(key)) continue;
        push(entry({ id: e.id, at: e.at, key, type: 'expense', title: e.head, outletId: e.outletId, source: { kind: 'expense', to: '/pharmacy/finance?tab=expenses' }, lines: [dr(E(e.category), e.amount), cr(M(e.account), e.amount)] }));
    }

    /* ---- live expenses: approved = expense; pending / rejected wait on one side account ---- */
    for (const e of st.expenses || []) {
        const key = keyOf(e.at);
        if (!ok(key) || !(e.amount > 0)) continue;
        const status = e.status || 'approved';
        const code = status === 'approved' ? E(e.category || categoryOf(e.head)) : C.SUSP;
        push(entry({ id: e.id, at: e.at, key, type: 'expense', title: `${e.head}${status === 'pending' ? ' (অনুমোদনের অপেক্ষায়)' : status === 'rejected' ? ' (বাতিল)' : ''}`, outletId: e.outletId, source: { kind: 'expense', id: e.id, to: '/pharmacy/finance?tab=expenses' }, lines: [dr(code, e.amount), cr(M(e.account || 'cash'), e.amount)] }));
    }

    /* ---- payments in / out (customers, suppliers, staff, refunds of rejected expenses) ---- */
    for (const p of st.stk_payments || []) {
        const key = keyOf(p.at);
        if (!ok(key) || p.partyType === 'expense' || !(p.amount > 0)) continue;
        const acc = M(accountFor(p.method, st.stk_accounts));
        const sign = p.dir === 'in' ? 1 : -1;
        const [kind, code, party] =
            p.partyType === 'customer' ? ['collection', C.REC, cust(p.partyId)]
            : p.partyType === 'supplier' ? ['supplier_pay', C.PAY, sup(p.partyId)]
            : p.partyType === 'staff' ? ['staff', C.STAFF, { type: 'staff', id: p.partyId, name: p.note }]
            : ['other', C.SUSP];
        const who = party?.name ? `${party.name}${p.note ? ` · ${p.note}` : ''}` : p.note;
        push(entry({ id: p.id, at: p.at, key, type: kind === 'collection' && sign < 0 ? 'other' : kind === 'supplier_pay' && sign > 0 ? 'other' : kind, title: who || KIND[kind].bn, source: { kind, id: p.ref, to: kind === 'collection' ? '/pharmacy/customers' : kind === 'supplier_pay' ? '/pharmacy/suppliers' : undefined }, lines: [dr(acc, sign * p.amount), cr(code, sign * p.amount, party)] }));
    }

    /* ---- hand-written income ---- */
    for (const i of st.fin_incomes || []) {
        const key = keyOf(i.at);
        if (!ok(key) || i.status === 'cancelled' || !(i.amount > 0)) continue;
        push(entry({ id: i.id, at: i.at, key, type: 'income', title: i.head, source: { kind: 'income', to: '/pharmacy/finance?tab=cashflow' }, lines: [dr(M(i.account || 'cash'), i.amount), cr(C.OTHER, i.amount)] }));
    }

    /* ---- owner, transfers, loans, assets ---- */
    for (const t of st.fin_transactions || []) {
        const key = keyOf(t.at);
        if (!ok(key) || !(t.amount > 0)) continue;
        const base = { id: t.id, at: t.at, key, type: t.type, title: t.note || KIND[t.type]?.bn };
        const lender = { type: 'lender', id: t.lender, name: t.lender };
        if (t.type === 'transfer') push(entry({ ...base, lines: [dr(M(t.to), t.amount), cr(M(t.from), t.amount)] }));
        else if (t.type === 'capital') push(entry({ ...base, lines: [dr(M(t.to), t.amount), cr(C.CAP, t.amount)] }));
        else if (t.type === 'drawing') push(entry({ ...base, title: `${drawBn(t.category)}${t.note ? ` — ${t.note}` : ''}`, lines: [dr(D(t.category || 'home'), t.amount), cr(M(t.from), t.amount)] }));
        else if (t.type === 'loan_in') push(entry({ ...base, title: `${t.lender}${t.note ? ` — ${t.note}` : ''}`, lines: [dr(M(t.to), t.amount), cr(C.LOAN, t.amount, lender)] }));
        else if (t.type === 'loan_pay') push(entry({ ...base, title: `${t.lender}${t.note ? ` — ${t.note}` : ''}`, lines: [dr(C.LOAN, t.amount, lender), cr(M(t.from), t.amount)] }));
        else if (t.type === 'asset') push(entry({ ...base, title: t.name || t.note, lines: [dr(C.ASSET, t.amount), cr(M(t.from), t.amount)] }));
        else if (t.type === 'adjust') push(entry({ ...base, tag: 'cash', lines: t.from ? [dr(C.SHORT, t.amount), cr(M(t.from), t.amount)] : [dr(M(t.to), t.amount), cr(C.SHORT, t.amount)] }));
    }

    /* ---- day close: counted cash is the truth; short / over is a loss / gain the owner sees at month end ---- */
    for (const c of st.sales_closings || []) {
        if (!ok(c.date) || !c.diff || c.uncounted) continue;
        // once the owner knows why (মাসের হিসাব → গরমিল), the same difference goes to the right place — cash is not moved twice
        const why = c.explainedAs?.kind;
        const to = why === 'drawing' ? D(c.explainedAs.category || 'home') : why === 'expense' ? E(c.explainedAs.category || 'Other') : why === 'staff' ? C.STAFF : C.SHORT;
        const type = why === 'drawing' ? 'drawing' : why === 'expense' ? 'expense' : why === 'staff' ? 'staff' : 'gormil';
        push(entry({ id: `GM-${c.id}`, at: c.closedAt || atOf(c.date), key: c.date, type, tag: 'cash', title: `দিনশেষে ক্যাশ ${c.diff < 0 ? 'কম' : 'বেশি'}${c.diffReason ? ` — ${c.diffReason}` : ' — কারণ লেখা নেই'}`, source: { kind: 'day_close', id: c.id, to: '/pharmacy/day-close' }, lines: [dr(M('cash'), c.diff), cr(to, c.diff)] }));
    }

    /* ---- cash register in / out (not explained yet → "যাচাই বাকি") ---- */
    for (const c of st.sales_cashEntries || []) {
        const key = keyOf(c.at);
        if (!ok(key) || /^Return refund/.test(c.reason || '') || !(c.amount > 0) || c.fromCheck) continue; // fromCheck: booked by the balance check
        const sign = c.type === 'in' ? 1 : -1;
        push(entry({ id: c.id, at: c.at, key, type: 'register', title: c.reason || 'রেজিস্টার', source: { kind: 'register', to: '/pharmacy/day-close' }, lines: [dr(M('cash'), sign * c.amount), cr(C.REG, sign * c.amount)] }));
    }
    return out;
}

/** Opening entry at the books start: what the shop had and owed that day (prototype: worked back from today). */
function openingEntry(st, start, entries) {
    const moved = balancesOf(entries);
    const lines = [];
    const startKey = dkey(addDays(fromKey(start), -1));
    // money: today's balance − what moved since the start
    const now = balances(st);
    for (const a of st.stk_accounts || []) lines.push(dr(M(a.id), (now[a.id] || 0) - (moved[M(a.id)] || 0)));
    // stock at cost: what is on the shelf today − what moved
    const shelf = (st.batches || []).reduce((a, b) => a + Math.max(0, b.qty) * (b.cost ?? (st.medicines || []).find((m) => m.id === b.medicineId)?.cost ?? 0), 0);
    lines.push(dr(C.INV, shelf + (st.fin_books?.otherStock || 0) - (moved[C.INV] || 0))); // otherStock: demo rest-of-catalogue (see finance seed)
    // dues per person (sub-ledger): today's due − what moved for that person
    const recMoved = new Map(partyBalances(entries, C.REC).map((x) => [x.party.id, x.bal]));
    let named = 0;
    for (const c of st.customers || []) {
        const v = (c.due || 0) - (recMoved.get(c.id) || 0);
        named += recMoved.get(c.id) || 0;
        lines.push(dr(C.REC, v, { type: 'customer', id: c.id, name: c.name }));
    }
    lines.push(dr(C.REC, -((moved[C.REC] || 0) - named))); // dues written without a name (old day totals) close at 0
    const payMoved = new Map(partyBalances(entries, C.PAY).map((x) => [x.party.id, x.bal]));
    for (const s of st.suppliers || []) lines.push(cr(C.PAY, (s.due || 0) + (payMoved.get(s.id) || 0), { type: 'supplier', id: s.id, name: s.name }));
    // things the app cannot see — from the Opening wizard
    for (const a of st.fin_books?.openingAssets || []) lines.push(dr(C.ASSET, a.amount));
    for (const l of st.fin_books?.openingLoans || []) lines.push(cr(C.LOAN, l.amount, { type: 'lender', id: l.lender, name: l.lender }));
    const e = entry({ id: 'OPENING', at: atOf(startKey, 23), key: startKey, type: 'opening', title: 'খাতা শুরুর দিনে দোকানে যা ছিল আর যা দেনা ছিল', source: { kind: 'opening' }, lines });
    // what is left is the owner's own share of the business on that day
    return entry({ ...e, lines: [...e.lines, cr(C.OPEN, imbalance(e))] });
}

/* =================================================================== the book (cached per state) */

const CACHE = new WeakMap();

/** { chart, entries (oldest first), start, bal } — every view below reads this. */
export function bookOf(rawSt) {
    if (rawSt && CACHE.has(rawSt)) return CACHE.get(rawSt);
    const st = full(rawSt);
    const start = booksStartOf(st);
    const chart = chartOf(st);
    const posted = postAll(st, start);
    const entries = [openingEntry(st, start, posted), ...posted].sort((a, b) => a.at.localeCompare(b.at));
    const book = { chart, entries, start, bal: balancesOf(entries), byCode: Object.fromEntries(chart.map((a) => [a.code, a])) };
    if (rawSt) CACHE.set(rawSt, book);
    return book;
}

const nat = (book, code) => {
    const a = book.byCode[code];
    return a ? natural(a, book.bal[code] || 0) : book.bal[code] || 0;
};
const sumGroup = (book, pred) => book.chart.filter(pred).reduce((a, x) => a + nat(book, x.code), 0);

/** Profit for a date range straight from the book: income − expenses (COGS, losses, charges, expense heads). */
export function profitOf(book, { from, to } = {}) {
    const b = balancesOf(book.entries, { from, upTo: to });
    // group sign only (no contra flip): a discount or a sale return LOWERS income here
    const n = (pred) => book.chart.filter(pred).reduce((a, x) => a + (GROUPS[x.group].side === 'cr' ? -1 : 1) * (b[x.code] || 0), 0);
    const income = n((x) => x.group === 'income');
    const cogs = n((x) => x.cogs);
    const losses = n((x) => x.loss);
    const expenses = n((x) => x.group === 'expense' && !x.cogs && !x.loss);
    return { income, cogs, gross: income - cogs, losses, expenses, net: income - cogs - losses - expenses };
}

/**
 * "আমার টাকা কোথায়" — what the business owns, what it owes, and the owner's share, with the proof line:
 * শুরুর মূলধন + দিলেন − তুললেন + লাভ = মোট মূল্য. `ok` false only when the books themselves are broken.
 */
export function positionOf(rawSt) {
    const st = full(rawSt);
    const book = bookOf(rawSt);
    const money = book.chart.filter((a) => a.money).map((a) => ({ ...a, amount: nat(book, a.code) })).filter((a) => !a.off || Math.abs(a.amount) >= 1);
    const shelfMrp = (st.batches || []).reduce((a, b) => a + Math.max(0, b.qty) * (b.mrp ?? (st.medicines || []).find((m) => m.id === b.medicineId)?.mrp ?? 0), 0) + (st.fin_books?.otherStock || 0) * 1.18; // rest of catalogue ≈ 18% over cost
    const owns = [
        { key: 'money', label: 'হাতে ও অ্যাকাউন্টে টাকা', amount: money.reduce((a, x) => a + x.amount, 0), parts: money.map((m) => ({ label: m.name, amount: m.amount, code: m.code })), to: '/pharmacy/finance?tab=accounts' },
        { key: 'stock', label: 'ওষুধের স্টক (কেনা দামে)', amount: nat(book, C.INV), hint: `বেচলে প্রায় ${Math.round(shelfMrp).toLocaleString('en-IN')} টাকা (MRP-তে)`, code: C.INV, to: '/pharmacy/stock' },
        { key: 'receive', label: 'কাস্টমারের কাছে পাবো', amount: nat(book, C.REC), code: C.REC, to: '/pharmacy/finance?tab=dues' },
        { key: 'claims', label: 'কোম্পানির কাছে পাওনা', amount: nat(book, C.CLAIM), code: C.CLAIM },
        { key: 'staff', label: 'কর্মচারীর কাছে অগ্রিম', amount: nat(book, C.STAFF), code: C.STAFF, to: '/pharmacy/attendance' },
        { key: 'assets', label: 'দোকানের জিনিসপত্র', amount: nat(book, C.ASSET), hint: 'ফ্রিজ, তাক, কম্পিউটার', code: C.ASSET },
        { key: 'check', label: 'যাচাই বাকি', amount: nat(book, C.SUSP) + nat(book, C.REG), hint: 'অনুমোদনের অপেক্ষার খরচ, রেজিস্টারে লেখা টাকা', code: C.SUSP, to: '/pharmacy/finance?tab=expenses', warn: true },
    ].filter((x) => Math.abs(x.amount) >= 1 || ['money', 'stock', 'receive'].includes(x.key));
    const owes = [
        { key: 'suppliers', label: 'সাপ্লায়ারকে দেবো', amount: nat(book, C.PAY), code: C.PAY, to: '/pharmacy/finance?tab=dues' },
        { key: 'loan', label: 'লোন', amount: nat(book, C.LOAN), code: C.LOAN, parts: partyBalances(book.entries, C.LOAN).map((x) => ({ label: x.party.name, amount: -x.bal })).filter((x) => x.amount >= 1) },
        { key: 'doctor', label: 'ডাক্তারকে দেবো (তাঁর ফি)', amount: nat(book, C.DOC), code: C.DOC, to: '/pharmacy/doctors' },
        { key: 'advance', label: 'কাস্টমারের অগ্রিম', amount: nat(book, C.CADV), code: C.CADV },
    ].filter((x) => Math.abs(x.amount) >= 1 || x.key === 'suppliers');
    const ownsTotal = owns.reduce((a, x) => a + x.amount, 0);
    const owesTotal = owes.reduce((a, x) => a + x.amount, 0);
    const today = dkey(today0());
    const sinceStart = profitOf(book, { from: book.start, to: today });
    const drawings = sumGroup(book, (x) => x.drawing);
    const story = { opening: nat(book, C.OPEN), capital: nat(book, C.CAP), drawings, profit: sinceStart.net };
    const net = ownsTotal - owesTotal;
    const proof = story.opening + story.capital - story.drawings + story.profit;
    const drawByKind = book.chart.filter((x) => x.drawing).map((x) => ({ label: x.name.replace('মালিক তুললেন — ', ''), amount: nat(book, x.code) })).filter((x) => x.amount >= 1).sort((a, b) => b.amount - a.amount);
    return { start: book.start, owns, owes, ownsTotal, owesTotal, net, story, proof, ok: Math.abs(net - proof) < 1 && trialBalance(book.chart, book.entries).ok, sinceStart, drawByKind, shelfMrp };
}

/**
 * The profit & loss statement of a period, read from the book — the ONE calculation every page uses
 * (computePnl in F_engine calls this for the part of the range inside the book).
 * r = { from, to, fraction? } — fraction: "yesterday until this time" (day totals scaled, other entries cut at the clock).
 * outlet: 'all' | outlet id; owner money (capital / drawings) only for 'all'.
 */
export function bookPnl(book, r, { outlet = 'all' } = {}) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const T = { sales: 0, disc: 0, ret: 0, round: 0, service: 0, other: 0, cogs: 0, charges: 0, losses: { expiry: 0, damage: 0, adjustment: 0, quarantine: 0 }, expByCat: {}, drawings: 0, capital: 0 };
    for (const e of book.entries) {
        if (e.key < r.from || e.key > r.to || e.type === 'opening') continue;
        let w = 1;
        if (r.fraction != null) {
            if (e.type === 'sale_day') w = r.fraction;
            else {
                const d = new Date(e.at);
                w = d.getHours() * 60 + d.getMinutes() <= nowMin ? 1 : 0;
            }
        }
        if (!w) continue;
        const here = outlet === 'all' || (e.outletId && e.outletId !== 'all' ? e.outletId : 'main') === outlet;
        for (const l of e.lines) {
            const v = (l.cr - l.dr) * w; // income-side positive
            const a = book.byCode[l.code];
            if (!a) continue;
            if (a.group === 'equity') {
                if (outlet !== 'all') continue;
                if (l.code === C.CAP) T.capital += v;
                else if (a.drawing) T.drawings -= v;
                continue;
            }
            if (!here) continue;
            if (l.code === C.SALES) T.sales += v;
            else if (l.code === C.DISC) T.disc -= v;
            else if (l.code === C.RET) T.ret -= v;
            else if (l.code === C.ROUND) T.round += v;
            else if (l.code === C.SERVICE) T.service += v;
            else if (l.code === C.OTHER) T.other += v;
            else if (l.code === C.COGS) T.cogs -= v;
            else if (l.code === C.CHARGE) T.charges -= v;
            else if (l.code === C.LOSS) T.losses[e.tag || 'adjustment'] = (T.losses[e.tag || 'adjustment'] || 0) - v;
            else if (l.code === C.SHORT) T.losses.cash = (T.losses.cash || 0) - v;
            else if (l.code.startsWith('E:')) T.expByCat[l.code.slice(2)] = (T.expByCat[l.code.slice(2)] || 0) - v;
        }
    }
    return T;
}

/* =================================================================== month end (মাসের হিসাব) */

export const monthKey = (back = 0) => {
    const t = today0();
    const d = new Date(t.getFullYear(), t.getMonth() - back, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** '2026-11' → 'নভেম্বর ২০২৬' (English mode: 'November 2026'). */
export const monthBn = (m) => lx(`${BN_MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d])}`, `${EN_MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`);

/** Why a cash shortage happened — each choice books the same difference to the right place (no double cash move). */
export const SHORT_REASONS = [
    { value: 'drawing', bn: 'মালিক নিয়েছিলেন — লেখা হয়নি' },
    { value: 'expense', bn: 'খরচ হয়েছিল — লেখা হয়নি' },
    { value: 'staff', bn: 'কর্মচারী নিয়েছেন (অগ্রিম)' },
    { value: 'loss', bn: 'জানা নেই — ক্ষতি হিসেবে থাকুক' },
];

/**
 * The month-end page of the khata, made by itself: what was sold / bought / spent / earned, where the money stands at
 * the start and end of the month, WHY profit and cash differ, every গরমিল, and the checklist before closing the month.
 * Real build: GET /pharmacy/books/month/{YYYY-MM}.
 */
export function monthReport(rawSt, month) {
    const st = full(rawSt);
    const book = bookOf(rawSt);
    const today = dkey(today0());
    const first = `${month}-01`;
    const lastDay = dkey(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0));
    const r = { from: first < book.start ? book.start : first, to: lastDay < today ? lastDay : today };
    const done = lastDay < today; // the month is over
    const pnl = computePnl(rawSt, r, { outlet: 'all' });
    const ins = book.entries.filter((e) => e.key >= r.from && e.key <= r.to);
    const sumLines = (pred, code) => ins.filter(pred).reduce((a, e) => a + e.lines.reduce((x, l) => x + (code(l) ? l.dr - l.cr : 0), 0), 0);
    const isMoney = (l) => book.byCode[l.code]?.money;
    const isSale = (e) => e.type === 'sale' || e.type === 'sale_day';
    const sales = {
        total: pnl.net,
        money: sumLines(isSale, (l) => isMoney(l) && l.dr > 0),
        due: sumLines(isSale, (l) => l.code === C.REC),
        collected: sumLines((e) => e.type === 'collection', isMoney),
    };
    const bought = {
        total: -sumLines((e) => e.type === 'purchase', (l) => l.code === C.PAY),
        paid: -sumLines((e) => e.type === 'supplier_pay', isMoney),
    };
    const topExp = Object.entries(pnl.expenses.byCat)
        .map(([c, v]) => ({ label: EXPENSE_CATEGORIES.find((x) => x.value === c)?.bn || c, amount: v }))
        .filter((x) => x.amount >= 1)
        .sort((a, b) => b.amount - a.amount);

    // start → end of the month for the owner's buckets
    const before = balancesOf(book.entries, { upTo: dkey(addDays(fromKey(r.from), -1)) });
    const after = balancesOf(book.entries, { upTo: r.to });
    const nat = (b, code) => natural(book.byCode[code], b[code] || 0);
    const moneyCodes = book.chart.filter((a) => a.money).map((a) => a.code);
    const bucket = (label, codes, owe = false) => {
        const a = codes.reduce((x, c) => x + nat(before, c), 0);
        const b = codes.reduce((x, c) => x + nat(after, c), 0);
        return { label, start: a, end: b, change: b - a, owe };
    };
    const buckets = [
        bucket('হাতে ও অ্যাকাউন্টে টাকা', moneyCodes),
        bucket('ওষুধের স্টক (কেনা দামে)', [C.INV]),
        bucket('কাস্টমারের কাছে পাবো', [C.REC]),
        bucket('সাপ্লায়ারকে দেবো', [C.PAY], true),
        bucket('লোন', [C.LOAN], true),
        bucket('দোকানের জিনিসপত্র', [C.ASSET]),
    ].filter((b) => Math.abs(b.start) >= 1 || Math.abs(b.end) >= 1);
    const accounts = book.chart.filter((a) => a.money).map((a) => ({ code: a.code, id: a.code.slice(2), label: a.name, start: nat(before, a.code), end: nat(after, a.code) }));

    // why profit ≠ cash: every non-cash change of the month, in plain words (exact — the books balance)
    const d = (code) => nat(after, code) - nat(before, code);
    const sumD = (pred) => book.chart.filter(pred).reduce((a, x) => a + d(x.code), 0);
    const bridge = [
        { up: 'স্টক কমে টাকা হাতে এলো', down: 'বিক্রির চেয়ে বেশি মাল কিনলাম — টাকা স্টকে আটকালো', amount: -d(C.INV) },
        { up: 'পুরনো বাকি আদায় হলো', down: 'কাস্টমারের বাকি বাড়লো — টাকা তাঁদের কাছে', amount: -d(C.REC) },
        { up: 'মাল এলো কিন্তু সাপ্লায়ারকে পুরো টাকা দিইনি', down: 'সাপ্লায়ারের পুরনো দেনা শোধ করলাম', amount: d(C.PAY) },
        { up: 'লোন নিলাম', down: 'লোনের আসল শোধ করলাম', amount: d(C.LOAN) },
        { up: 'দোকানের জিনিস বিক্রি করলাম', down: 'দোকানের জিনিস কিনলাম (ফ্রিজ, তাক)', amount: -d(C.ASSET) },
        { up: 'মালিক ব্যবসায় টাকা দিলেন', down: 'মালিক ব্যবসা থেকে মূলধন তুললেন', amount: d(C.CAP) },
        { up: 'মালিকের উত্তোলন ফেরত', down: 'মালিক নিজের জন্য তুললেন', amount: -sumD((x) => x.drawing) },
        { up: 'ডাক্তারের ফি / কাস্টমারের অগ্রিম হাতে আছে (দিতে হবে)', down: 'ডাক্তার / কাস্টমারের পাওনা মেটালাম', amount: d(C.DOC) + d(C.CADV) },
        { up: 'অগ্রিম ফেরত / অপেক্ষার খরচ মিটলো', down: 'কর্মচারী অগ্রিম / অনুমোদনের অপেক্ষার খরচ', amount: -(d(C.CLAIM) + d(C.STAFF) + d(C.SUSP) + d(C.REG)) },
    ]
        .filter((x) => Math.abs(x.amount) >= 1)
        .map((x) => ({ label: x.amount >= 0 ? x.up : x.down, amount: x.amount }));
    const cashChange = accounts.reduce((a, x) => a + x.end - x.start, 0);

    // গরমিল: day-close differences, bank / bKash checks that did not match
    const closings = (st.sales_closings || []).filter((c) => c.date >= r.from && c.date <= r.to);
    const shorts = closings.filter((c) => c.diff && !c.uncounted).map((c) => ({ id: c.id, date: c.date, diff: c.diff, reason: c.diffReason, explained: c.explainedAs, by: c.closedBy })).sort((a, b) => b.date.localeCompare(a.date));
    const checks = (st.fin_checks || []).filter((c) => keyOf(c.at) >= r.from && keyOf(c.at) <= r.to);
    const gormilTotal = pnl.losses.cash || 0;

    // checklist before closing the month — each line = one manual khata step
    const closedDays = new Set(closings.map((c) => c.date));
    const firstClose = closings.map((c) => c.date).sort()[0];
    const missing = [];
    if (firstClose) for (let k = firstClose; k < r.to; k = dkey(addDays(fromKey(k), 1))) if (!closedDays.has(k)) missing.push(k);
    const pending = (st.expenses || []).filter((e) => e.status === 'pending' && keyOf(e.at) >= r.from && keyOf(e.at) <= r.to);
    const rd = month === monthKey(0) ? recurringDue(st) : [];
    const salaryPaid = (pnl.expenses.byCat.Salary || 0) > 0;
    const unchecked = accounts.filter((a) => a.id !== 'cash' && Math.abs(a.end) >= 1 && !checks.some((c) => c.account === a.id));
    const counted = (st.stk_counts || []).some((c) => keyOf(c.at) >= r.from && keyOf(c.at) <= r.to);
    const unexplained = shorts.filter((x) => x.diff < 0 && !x.explained);
    const cashOk = checks.some((c) => c.account === 'cash') || (closings.length > 0 && !missing.length && closings.every((c) => !c.uncounted));
    const checklist = [
        // day close is optional (owner 2026-11-27) — never blocks the month; cash is set right by one count below
        { key: 'dayclose', ok: !missing.length, optional: true, text: missing.length ? lx(`${missing.length} দিন দিনশেষ হয়নি (ঐচ্ছিক — বিক্রি, লাভ ঠিক আছে)`, `${missing.length} day(s) not closed (optional — sales and profit are right)`) : lx('প্রতিদিন দিনশেষ হয়েছে', 'Every day closed'), to: '/pharmacy/day-close' },
        // cash: counted on every day close this month, or matched once with "টাকা মেলান" → fine; otherwise one gentle line
        { key: 'cash', ok: cashOk, soft: true, text: cashOk ? lx('ক্যাশ মেলানো হয়েছে', 'Cash checked') : lx('ক্যাশ এ মাসে মেলানো হয়নি — একবার গুনে লিখুন', 'Cash not checked this month — count it once'), action: 'check', account: 'cash' },
        { key: 'gormil', ok: !unexplained.length, text: unexplained.length ? lx(`${unexplained.length} দিন ক্যাশ কম — কারণ বাছুন`, `${unexplained.length} day(s) cash short — pick a reason`) : lx('ক্যাশ কম পড়ার কারণ লেখা আছে', 'Cash-short reasons written'), anchor: 'gormil' },
        { key: 'pending', ok: !pending.length, text: pending.length ? lx(`${pending.length}টা খরচ অনুমোদনের অপেক্ষায়`, `${pending.length} expense(s) awaiting approval`) : lx('সব খরচ অনুমোদিত', 'All expenses approved'), to: '/pharmacy/finance?tab=expenses' },
        rd.length > 0 && { key: 'recurring', ok: false, text: lx(`${rd.length}টা নিয়মিত খরচ (ভাড়া / বিল) কনফার্ম বাকি`, `${rd.length} regular cost(s) (rent / bills) to confirm`), to: '/pharmacy/finance?tab=expenses' },
        (done || Number(today.slice(8)) >= 7) && { key: 'salary', ok: salaryPaid, text: salaryPaid ? lx('বেতন খরচে এসেছে', 'Salaries are in costs') : lx('এ মাসের বেতন এখনো খরচে আসেনি', 'Salaries for this month are not in costs yet'), to: '/pharmacy/attendance' },
        { key: 'balance', ok: !unchecked.length, text: unchecked.length ? lx(`${unchecked.map((a) => a.label).join(', ')} — আসল ব্যালান্স মেলানো হয়নি`, `${unchecked.map((a) => a.label).join(', ')} — real balance not checked`) : lx('ব্যাংক / বিকাশ মেলানো হয়েছে', 'Bank / bKash checked'), action: 'check', soft: true }, // recommended, not blocking: checking corrects today's balance anyway
        { key: 'stock', ok: counted, optional: true, text: counted ? lx('এ মাসে স্টক গোনা হয়েছে', 'Stock counted this month') : lx('এ মাসে স্টক গোনা হয়নি (ঐচ্ছিক)', 'Stock not counted this month (optional)'), to: '/pharmacy/stock-count' },
    ].filter(Boolean);
    const closed = (st.fin_books?.closed || []).find((c) => c.month === month) || null;
    return { month, r, done, beforeBooks: first < book.start, pnl, sales, bought, topExp, buckets, accounts, bridge, cashChange, shorts, checks, gormilTotal, checklist, ready: checklist.every((c) => c.ok || c.optional || c.soft), closed }; // only steps that change the month's numbers block the close
}

/** Plain text of the month for WhatsApp / print. */
export function monthText(rep, shopName = '') {
    const t = (n) => `৳${Math.round(n).toLocaleString('en-IN')}`;
    const lines = [
        `${shopName ? `${shopName} — ` : ''}${monthBn(rep.month)}-এর হিসাব`,
        `বিক্রি ${t(rep.sales.total)} (বাকিতে ${t(rep.sales.due)})`,
        `মাল কেনা ${t(rep.bought.total)} · সাপ্লায়ারকে দিলাম ${t(rep.bought.paid)}`,
        `দোকানের খরচ ${t(rep.pnl.expenses.total)}`,
        `আসল লাভ ${t(rep.pnl.netOp)}`,
        `হাতের টাকা: শুরুতে ${t(rep.accounts.reduce((a, x) => a + x.start, 0))} → শেষে ${t(rep.accounts.reduce((a, x) => a + x.end, 0))}`,
        ...rep.buckets.filter((b) => b.label !== 'হাতে ও অ্যাকাউন্টে টাকা').map((b) => `${b.label}: ${t(b.end)}`),
        rep.gormilTotal ? `ক্যাশ গরমিল ${t(rep.gormilTotal)}` : '',
    ];
    return lines.filter(Boolean).join('\n');
}

/* =================================================================== timeline */

/** Plain-Bangla lines of one entry: money first ("ক্যাশে এলো"), then what else changed ("স্টক কমলো"). */
export function explainEntry(book, e) {
    const money = [];
    const other = [];
    for (const l of e.lines) {
        const a = book.byCode[l.code];
        if (!a) continue;
        const amt = natural(a, l.dr - l.cr);
        if (a.money) money.push({ label: a.name, amount: l.dr - l.cr, dir: l.dr > 0 ? 'in' : 'out' });
        else other.push({ label: `${a.name}${l.party?.name ? ` (${l.party.name})` : ''}`, amount: amt, group: a.group, up: amt > 0 });
    }
    return { money, other };
}

/** Moving money of an entry (sum of money lines) — + came in, − went out, 0 = no cash moved (credit / stock / transfer). */
export const moneyMove = (book, e) => r2(e.lines.reduce((a, l) => a + (book.byCode[l.code]?.money ? l.dr - l.cr : 0), 0));
/** Size of an entry for display: money moved, else the biggest line. */
export const sizeOf = (book, e) => Math.abs(moneyMove(book, e)) || Math.max(0, ...e.lines.map((l) => l.dr));

export const TIMELINE_TYPES = [
    { value: 'all', label: 'সব' },
    { value: 'sale', label: 'বিক্রি ও ফেরত', kinds: ['sale', 'sale_day', 'return'] },
    { value: 'purchase', label: 'মাল কেনা ও স্টক', kinds: ['purchase', 'loss'] },
    { value: 'dues', label: 'বাকি আদায় / সাপ্লায়ারকে দেওয়া', kinds: ['collection', 'supplier_pay'] },
    { value: 'expense', label: 'খরচ', kinds: ['expense', 'charge', 'staff'] },
    { value: 'owner', label: 'মালিক, লোন, জিনিসপত্র', kinds: ['capital', 'drawing', 'loan_in', 'loan_pay', 'asset', 'opening'] },
    { value: 'gormil', label: 'গরমিল ও মেলানো', kinds: ['gormil', 'adjust', 'register'] },
    { value: 'transfer', label: 'অ্যাকাউন্ট বদল ও অন্য', kinds: ['transfer', 'income', 'other'] },
];

/** Entries for the timeline, newest first. account = money code to follow one account. */
export function timeline(book, { from, to, type = 'all', account = 'all' } = {}) {
    const kinds = TIMELINE_TYPES.find((t) => t.value === type)?.kinds;
    return book.entries
        .filter((e) => (!from || e.key >= from) && (!to || e.key <= to) && (!kinds || kinds.includes(e.type)) && (account === 'all' || e.lines.some((l) => l.code === account)))
        .slice()
        .reverse();
}

/* =================================================================== money path (where money came from / went) */

const IN_BN = { gormil: 'ক্যাশ বেশি পাওয়া', adjust: 'ব্যালান্স মেলানো', sale: 'বিক্রি', sale_day: 'বিক্রি', collection: 'বাকি আদায়', income: 'অন্য আয়', capital: 'মালিক দিলেন', loan_in: 'লোন নিলাম', other: 'অন্যান্য', register: 'রেজিস্টারে এলো' };
const OUT_BN = { gormil: 'ক্যাশ কম পড়েছে (গরমিল)', adjust: 'ব্যালান্স মেলানো', supplier_pay: 'সাপ্লায়ারকে দিলাম', expense: 'দোকানের খরচ', charge: 'বিকাশ / কার্ড চার্জ', drawing: 'মালিক তুললেন', loan_pay: 'লোনের কিস্তি', asset: 'দোকানের জিনিস কেনা', return: 'ফেরতের টাকা', staff: 'কর্মচারীর অগ্রিম', other: 'অন্যান্য', register: 'রেজিস্টার থেকে গেল', sale: 'বিকাশ / কার্ড চার্জ', sale_day: 'বিকাশ / কার্ড চার্জ' };

/** For a range: money in by source, money out by use (transfers between own accounts are left out), opening → closing. */
export function moneyPath(book, { from, to }) {
    const ins = {};
    const outs = {};
    for (const e of book.entries) {
        if (e.key < from || e.key > to || e.type === 'transfer' || e.type === 'opening') continue;
        for (const l of e.lines) {
            if (!book.byCode[l.code]?.money) continue;
            const v = l.dr - l.cr;
            if (v > 0) ins[IN_BN[e.type] || 'অন্যান্য'] = (ins[IN_BN[e.type] || 'অন্যান্য'] || 0) + v;
            else if (v < 0) outs[OUT_BN[e.type] || 'অন্যান্য'] = (outs[OUT_BN[e.type] || 'অন্যান্য'] || 0) - v;
        }
    }
    const moneyCodes = book.chart.filter((a) => a.money).map((a) => a.code);
    const before = balancesOf(book.entries, { upTo: dkey(addDays(fromKey(from), -1)) });
    const opening = moneyCodes.reduce((a, c) => a + (before[c] || 0), 0);
    const list = (o) => Object.entries(o).map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount);
    const tIn = Object.values(ins).reduce((a, b) => a + b, 0);
    const tOut = Object.values(outs).reduce((a, b) => a + b, 0);
    return { ins: list(ins), outs: list(outs), tIn, tOut, opening, closing: opening + tIn - tOut };
}

export { trialBalance, accountRows, GROUPS };
