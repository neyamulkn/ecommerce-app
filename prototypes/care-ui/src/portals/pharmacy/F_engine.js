// Agent F — Business-intelligence engine. Pure functions over store state; every number on P&L, Finance,
// Reports, AI Assistant and Planner comes from here (the AI only explains these numbers, it never invents).
//
// Data used:  live `sales` (+ sales_seedLines), `sales_returns`, core `expenses`, stk_payments, stk_accounts,
// fin_transactions, stk_adjustments, stk_destruction, sales_quarantine, stk_claims, stk_challans, purchases,
// stk_pastPurchases, suppliers, customers, batches, medicines (WAC `cost`).
// Pre-demo history (2 years of daily sales by outlet, expenses, cash flows, losses, purchases) is generated
// deterministically below — same numbers on every reload, never stored.

import { saleLines, paidBy } from '../../mock/slices/pharmacySales';
import { accountFor, nonCashKeys, chargePctOf } from '../../mock/slices/pharmacyStock';
// adjustment reasons stay English in the store; the loss list reads Bangla (same words as P2_shared ADJ_REASON_BN)
const ADJ_BN = { 'Physical Count': 'হাতে গণনা', Damage: 'নষ্ট / ভাঙা', Lost: 'হারিয়ে গেছে', Correction: 'ভুল সংশোধন', Expired: 'মেয়াদ শেষ', Opening: 'শুরুর স্টক' };
import { categoryOf, catBn, ACCOUNTS } from '../../mock/slices/finance';
import { salesTrend } from '../../mock/data';
import { daysUntil, digits, fmtDate, lx } from '../../lib/format';
import { medicineOf, pharmacyTotalOf, doctorFeeOf } from '../../lib/saleParts';
import { buyNeed } from './auto/reorder'; // function-level use only (reorder.js imports this file too)
import { expirySoonDays } from '../../lib/expiry';
import { sessionOutlet, stockOutlet } from '../../lib/outlets';
import { bookOf, bookPnl } from './F_ledger'; // function-level use only (F_ledger imports this file too)

// Money books are business-wide: read every outlet's rows (pharmacy pages otherwise get only their outlet's).
const full = (st) => (st?.__all ? { ...st, ...st.__all } : st);

/* =================================================================== dates */

const pad = (n) => String(n).padStart(2, '0');
export const dkey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const keyOf = (iso) => dkey(new Date(iso));
export const today0 = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
};
export const addDays = (d, n) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
};
export const fromKey = (k) => {
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d);
};
const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 864e5) + 1;
const BN_MONTH_S = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const EN_MONTH_S = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthShort = (i) => lx(BN_MONTH_S[i], EN_MONTH_S[i]);
export const bnDate = (k) => {
    const d = fromKey(k);
    return `${digits(d.getDate())} ${monthShort(d.getMonth())}`;
};
export const monthName = (k) => {
    const d = fromKey(k);
    return `${monthShort(d.getMonth())} ${digits(String(d.getFullYear()).slice(2))}`;
};

export const PRESETS = [
    { value: 'today', bn: 'আজ', en: 'Today' },
    { value: 'yesterday', bn: 'গতকাল', en: 'Yesterday' },
    { value: 'this_week', bn: 'এই সপ্তাহ', en: 'This week' },
    { value: 'last_week', bn: 'গত সপ্তাহ', en: 'Last week' },
    { value: 'this_month', bn: 'এই মাস', en: 'This month' },
    { value: 'last_month', bn: 'গত মাস', en: 'Last month' },
    { value: 'this_year', bn: 'এই বছর', en: 'This year' },
    { value: 'custom', bn: 'নিজে বাছুন', en: 'Custom' },
];

/** { from, to } inclusive date keys. Week starts Saturday (Bangladesh). */
export function rangeFor(preset, custom = {}) {
    const t = today0();
    const weekStart = addDays(t, -((t.getDay() + 1) % 7));
    switch (preset) {
        case 'yesterday':
            return { from: dkey(addDays(t, -1)), to: dkey(addDays(t, -1)) };
        case 'this_week':
            return { from: dkey(weekStart), to: dkey(t) };
        case 'last_week':
            return { from: dkey(addDays(weekStart, -7)), to: dkey(addDays(weekStart, -1)) };
        case 'this_month':
            return { from: dkey(new Date(t.getFullYear(), t.getMonth(), 1)), to: dkey(t) };
        case 'last_month':
            return { from: dkey(new Date(t.getFullYear(), t.getMonth() - 1, 1)), to: dkey(new Date(t.getFullYear(), t.getMonth(), 0)) };
        case 'this_year':
            return { from: dkey(new Date(t.getFullYear(), 0, 1)), to: dkey(t) };
        case 'custom':
            if (custom.from && custom.to) return custom.from <= custom.to ? { from: custom.from, to: custom.to } : { from: custom.to, to: custom.from };
            return { from: dkey(addDays(t, -6)), to: dkey(t) };
        default:
            return { from: dkey(t), to: dkey(t), partial: true };
    }
}

/** The period to compare with (same length, just before; "to-date" presets compare the same days). */
export function prevRange(preset, r) {
    const f = fromKey(r.from);
    const n = daysBetween(r.from, r.to);
    if (preset === 'today') return { from: dkey(addDays(f, -1)), to: dkey(addDays(f, -1)), fraction: dayFraction() };
    if (preset === 'this_month' || preset === 'last_month') {
        const s = new Date(f.getFullYear(), f.getMonth() - 1, 1);
        const last = new Date(f.getFullYear(), f.getMonth(), 0);
        const e = preset === 'last_month' ? last : new Date(s.getFullYear(), s.getMonth(), Math.min(n, last.getDate()));
        return { from: dkey(s), to: dkey(e) };
    }
    if (preset === 'this_year') return { from: dkey(new Date(f.getFullYear() - 1, 0, 1)), to: dkey(addDays(fromKey(r.to), -365)) };
    return { from: dkey(addDays(f, -n)), to: dkey(addDays(f, -1)) };
}

export const rangeLabel = (r) => (r.from === r.to ? bnDate(r.from) : `${bnDate(r.from)} – ${bnDate(r.to)}`);
const inR = (k, r) => k >= r.from && k <= r.to;

// Share of a day's sales done by each hour (shop 8:00–23:00, evening heavier).
const HOUR_W = { 8: 2, 9: 4, 10: 6, 11: 7, 12: 6, 13: 5, 14: 4, 15: 4, 16: 5, 17: 7, 18: 9, 19: 11, 20: 11, 21: 9, 22: 6 };
const HOUR_SUM = Object.values(HOUR_W).reduce((a, b) => a + b, 0);
export function dayFraction(d = new Date()) {
    let done = 0;
    for (const [h, w] of Object.entries(HOUR_W)) {
        const hh = Number(h);
        if (hh < d.getHours()) done += w;
        else if (hh === d.getHours()) done += (w * d.getMinutes()) / 60;
    }
    return Math.min(1, done / HOUR_SUM);
}

/* =================================================================== history generator */

function rng(seed) {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

// Typical base units sold per day at the main outlet for the demo catalogue (in line with its stock).
// The rest of a real shop's ~2,400 items is one line: medicineId 0 "বাকি ক্যাটালগ".
const MIX = { 1: 70, 2: 25, 3: 45, 4: 9, 5: 8, 6: 10, 7: 4, 8: 3, 9: 40, 10: 5, 11: 12, 12: 2, 13: 10, 14: 0.4, 15: 2, 16: 8 };
export const OTHER_ID = 0;
export const OTHER_BN = 'বাকি ক্যাটালগ (অন্যান্য ওষুধ)';
const SEASON = (id, month) => {
    if ([1, 2, 12, 13].includes(id) && month >= 6 && month <= 8) return 1.5; // dengue / monsoon fever
    if ([6, 7].includes(id) && (month <= 1 || month === 11 || month === 2 || month === 3)) return 1.3; // allergy / asthma
    if (id === 11 && (month <= 1 || month === 11)) return 1.2;
    return 1;
};
const OUTLETS = [
    { id: 'main', factor: 1, opened: 99999, cashiers: [['Rahim', 0.45], ['Sumi', 0.38], ['Hasan Ali', 0.17]], methods: [['Cash', 0.52], ['bKash', 0.25], ['Nagad', 0.08], ['Card', 0.05]] },
    { id: 'mirpur1', factor: 0.5, opened: 600, cashiers: [['Rafiq', 1]], methods: [['Cash', 0.6], ['bKash', 0.26], ['Nagad', 0.06]] },
];
const HIST_DAYS = 760;
const r2 = (n) => Math.round(n * 100) / 100;

let HCACHE = { key: '', data: null };

/** Two years of pre-demo business, deterministic. */
export function history(st) {
    const meds = st.medicines || [];
    const lastSold = st.stk_lastSold || {};
    const key = `${dkey(today0())}|${st.ses_emptyShop ? 'new' : 'demo'}|${meds.map((m) => `${m.id}:${m.mrp}`).join(',')}|${JSON.stringify(lastSold)}`;
    if (HCACHE.key === key) return HCACHE.data;
    // a brand-new shop (Login → খালি দোকান) has no past at all: no sales, expenses, losses, purchases or money flows
    if (st.ses_emptyShop) {
        HCACHE = { key, data: { days: [], flows: [], expenses: [], losses: [], purchases: [] } };
        return HCACHE.data;
    }

    const t0 = today0();
    const days = [];
    const flows = [];
    const expenses = [];
    const losses = [];
    const purchases = [];
    const byKey = {};
    const supPick = [1, 1, 1, 2, 2, 3, 4, 5];

    // a brand-new shop (Login → খালি দোকান) has no past — no made-up demo history, only its real sales count
    for (let d = st.ses_emptyShop ? 0 : HIST_DAYS; d >= 1; d--) {
        const date = addDays(t0, -d);
        const k = dkey(date);
        const R = rng(Number(k.replace(/-/g, '')));
        const month = date.getMonth();
        const dow = date.getDay();
        const growth = Math.pow(1.12, -d / 365);
        const dowF = dow === 5 ? 0.8 : dow === 6 ? 1.06 : dow === 0 ? 1.03 : 1;
        const seasonF = month >= 6 && month <= 8 ? 1.1 : month === 11 || month === 0 ? 1.06 : month === 5 ? 0.97 : 1;
        const base = 17200 * growth * dowF * seasonF * (0.88 + 0.24 * R());
        for (const o of OUTLETS) {
            if (d >= o.opened) continue;
            const target = base * o.factor;
            const avail = meds.filter((m) => MIX[m.id] && d >= (lastSold[m.id] ?? 0));
            let lines = [];
            for (const m of avail) {
                const qty = Math.round(MIX[m.id] * o.factor * SEASON(m.id, month) * dowF * (0.6 + 0.8 * R()));
                if (qty <= 0) continue;
                const gross = qty * m.mrp;
                const dr = (o.id === 'main' ? 0.008 : 0.015) + 0.022 * R();
                const disc = gross * dr;
                let retQty = 0;
                let retAmt = 0;
                if (R() < 0.05) {
                    retQty = Math.max(1, Math.round(qty * 0.06));
                    retAmt = retQty * m.mrp * (1 - dr);
                }
                lines.push({ medicineId: m.id, qty, gross, disc, retQty, retAmt });
            }
            const known = lines.reduce((a, l) => a + l.gross - l.disc - l.retAmt, 0);
            const restNet = Math.max(0, target - known);
            if (restNet > 0) {
                const dr = (o.id === 'main' ? 0.01 : 0.017) + 0.015 * R();
                const gross = restNet / (1 - dr);
                const retAmt = R() < 0.3 ? gross * 0.004 : 0;
                lines.push({ medicineId: OTHER_ID, qty: 0, gross: gross + retAmt, disc: gross * dr, retQty: 0, retAmt, cogs: (gross - gross * dr) * (0.795 + 0.02 * R()) /* ~19.5% margin: the rest of a real catalogue mixes branded drugs (12–15%) with local brands, surgical and cosmetics (25–40%) */ });
            }
            let net = lines.reduce((a, l) => a + l.gross - l.disc - l.retAmt, 0);
            // Last 7 days of the main outlet follow the dashboard trend exactly.
            const fixed = o.id === 'main' ? salesTrend.find((x) => x.day === -d)?.total : null;
            if (fixed && net > 0) {
                const f = fixed / net;
                lines = lines.map((l) => ({ ...l, qty: l.qty * f, gross: l.gross * f, disc: l.disc * f, retQty: l.retQty * f, retAmt: l.retAmt * f, cogs: l.cogs != null ? l.cogs * f : undefined }));
                net = fixed;
            }
            lines = lines.map((l) => ({ ...l, qty: r2(l.qty), gross: r2(l.gross), disc: r2(l.disc), retQty: r2(l.retQty), retAmt: r2(l.retAmt), cogs: l.cogs != null ? r2(l.cogs) : undefined }));
            const byMethod = {};
            let paid = 0;
            for (const [mth, share] of o.methods) {
                const v = Math.round(net * share * (0.9 + 0.2 * R()));
                byMethod[mth] = v;
                paid += v;
            }
            byMethod.Due = Math.max(0, Math.round(net - paid));
            const byCashier = {};
            for (const [c, share] of o.cashiers) byCashier[c] = Math.round(net * share);
            const row = { date: k, outletId: o.id, lines, net: Math.round(net), byMethod, byCashier, invoices: Math.max(1, Math.round(net / (270 + 60 * R()))) };
            days.push(row);
            (byKey[k] ||= []).push(row);
        }
    }

    /* ---- expenses (full past months + this month's weekly items before today) ---- */
    let eid = 1;
    const addE = (date, head, category, amount, account, outletId, note = '') => {
        if (date >= t0) return;
        const at = new Date(date);
        at.setHours(11, 30, 0, 0);
        expenses.push({ id: `EXH-${eid++}`, at: at.toISOString(), head, category, amount: Math.round(amount), account, outletId, addedBy: 'Hasan Ali', status: 'approved', note, hist: true });
    };
    for (let mBack = 24; mBack >= 0; mBack--) {
        const first = new Date(t0.getFullYear(), t0.getMonth() - mBack, 1);
        const R = rng(first.getFullYear() * 100 + first.getMonth() + 7);
        const mo = first.getMonth();
        const branchOpen = addDays(t0, -600) <= first;
        const at = (day) => new Date(first.getFullYear(), mo, day);
        if (mBack > 0) {
            addE(at(1), 'দোকান ভাড়া — Mirpur 10', 'Rent', 18000, 'bank', 'main');
            if (branchOpen) addE(at(1), 'দোকান ভাড়া — Mirpur 1', 'Rent', 10000, 'bank', 'mirpur1');
            addE(at(5), 'বেতন — Rahim (ক্যাশিয়ার)', 'Salary', 12000, 'cash', 'main');
            addE(at(5), 'বেতন — Sumi (ফার্মাসিস্ট)', 'Salary', 15000, 'bank', 'main');
            addE(at(5), 'বেতন — Jahid (স্টোর)', 'Salary', 9000, 'cash', 'main');
            if (branchOpen) addE(at(5), 'বেতন — Rafiq (শাখা)', 'Salary', 13000, 'bank', 'mirpur1');
            const hot = mo >= 3 && mo <= 8 ? 1.45 : 1;
            addE(at(12), 'বিদ্যুৎ বিল (DESCO) — Mirpur 10', 'Electricity', (3400 + 900 * R()) * hot, 'bkash', 'main');
            if (branchOpen) addE(at(12), 'বিদ্যুৎ বিল (DESCO) — Mirpur 1', 'Electricity', (1900 + 600 * R()) * hot, 'bkash', 'mirpur1');
            addE(at(10), 'ইন্টারনেট বিল (Link3)', 'Internet', 1200, 'bkash', 'main');
            addE(at(15), 'NKPharmix সফটওয়্যার (Pro)', 'Software', 1500, 'bank', 'main');
            addE(at(26), 'DBBL account maintenance + SMS charge', 'Bank Charges', 115 + Math.round(60 * R()), 'bank', 'main');
            if (R() < 0.3 || mBack === 1) addE(at(18), mBack === 1 ? 'ফ্রিজ কম্প্রেসর মেরামত' : 'দোকান মেরামত / লাইট বদল', 'Maintenance', mBack === 1 ? 4200 : 800 + 2500 * R(), 'cash', 'main');
            if (R() < 0.18) addE(at(20), 'লিফলেট ছাপা / ফেসবুক বুস্ট', 'Marketing', 1500 + 1500 * R(), 'bkash', 'main');
            if (mo === 6) addE(at(8), 'ট্রেড লাইসেন্স নবায়ন (DNCC)', 'Other', 3500, 'cash', 'main');
        }
        for (let wk = 0; wk < 5; wk++) {
            const day = 3 + wk * 7;
            if (day > new Date(first.getFullYear(), mo + 1, 0).getDate()) continue;
            const tr = (300 + 500 * R()) * (mBack === 1 ? 1.8 : 1);
            addE(at(day), 'মালামাল পরিবহন (ভ্যান / CNG)', 'Transport', tr, 'cash', 'main');
            addE(at(day + 1), 'চা-নাস্তা (সপ্তাহ)', 'Other', 500 + 350 * R(), 'cash', 'main');
        }
        if (mBack > 0) {
            const lm = meds.filter((m) => MIX[m.id]);
            if (lm.length) {
                const m1 = lm[Math.floor(R() * lm.length)];
                const v1 = 400 + 1200 * R();
                losses.push({ id: `LSH-${mBack}-e`, at: at(25).toISOString(), kind: 'expiry', medicineId: m1.id, qty: Math.round(v1 / m1.cost), value: Math.round(v1), note: 'মেয়াদ শেষ — কোম্পানি ফেরত নেয়নি' });
                if (R() < 0.5) {
                    const m2 = lm[Math.floor(R() * lm.length)];
                    const v2 = 100 + 500 * R();
                    losses.push({ id: `LSH-${mBack}-d`, at: at(14).toISOString(), kind: 'damage', medicineId: m2.id, qty: Math.round(v2 / m2.cost), value: Math.round(v2), note: 'ভাঙা / ভিজে নষ্ট' });
                }
            }
        }
    }

    /* ---- cash flows ---- */
    const F = (at, account, dir, amount, type, note, extra = {}) => {
        if (amount > 0.5) flows.push({ at, key: keyOf(at), account, dir, amount: Math.round(amount), type, note, hist: true, ...extra });
    };
    const expByKey = {};
    for (const e of expenses) (expByKey[keyOf(e.at)] ||= []).push(e);
    let bkAcc = 0;
    let ngAcc = 0;
    let monthNet = 0;
    let purchAcc = 0;
    for (let d = HIST_DAYS; d >= 1; d--) {
        const date = addDays(t0, -d);
        const k = dkey(date);
        const R = rng(Number(k.replace(/-/g, '')) + 99);
        const at = (h) => {
            const x = new Date(date);
            x.setHours(h, 0, 0, 0);
            return x.toISOString();
        };
        const rows = byKey[k] || [];
        let cashIn = 0;
        let cashOut = 0;
        let cogs = 0;
        for (const r of rows) {
            for (const [mth, v] of Object.entries(r.byMethod)) {
                if (mth === 'Due' || !v) continue;
                const acc = accountFor(mth, st.stk_accounts);
                F(at(22), acc, 'in', v, 'sale', `কাউন্টার বিক্রি (${mth})`, { outletId: r.outletId });
                if (acc === 'cash') cashIn += v;
                const fee = { bKash: 1.5, Nagad: 1.25, Card: 1.8 }[mth];
                if (fee) F(at(23), acc, 'out', (v * fee) / 100, 'charge', `${mth} চার্জ ${fee}%`);
                if (acc === 'bkash') bkAcc += v - (fee ? (v * fee) / 100 : 0);
                if (acc === 'nagad') ngAcc += v - (fee ? (v * fee) / 100 : 0);
                monthNet += v - (fee ? (v * fee) / 100 : 0);
            }
            for (const l of r.lines) cogs += l.cogs ?? (l.qty - l.retQty) * (meds.find((m) => m.id === l.medicineId)?.cost || 0);
        }
        const old = byKey[dkey(addDays(date, -8))] || [];
        const dueBack = old.reduce((a, r) => a + (r.byMethod.Due || 0), 0) * 0.9;
        if (dueBack) {
            F(at(17), 'cash', 'in', dueBack * 0.6, 'collection', 'কাস্টমারের বাকি আদায়');
            F(at(17), 'bkash', 'in', dueBack * 0.4, 'collection', 'কাস্টমারের বাকি আদায় (bKash)');
            cashIn += dueBack * 0.6;
            bkAcc += dueBack * 0.4;
            monthNet += dueBack;
        }
        for (const e of expByKey[k] || []) {
            F(e.at, e.account, 'out', e.amount, 'expense', e.head);
            if (e.account === 'cash') cashOut += e.amount;
            if (e.account === 'bkash') bkAcc -= e.amount;
            monthNet -= e.amount;
        }
        purchAcc += cogs * (0.9 + 0.22 * R());
        if (d % 3 === 0 && purchAcc > 0) {
            const supplierId = supPick[Math.floor(R() * supPick.length)];
            purchases.push({ id: `PUH-${k}`, at: at(13), supplierId, total: Math.round(purchAcc), hist: true });
            F(at(14), 'bank', 'out', purchAcc * 0.75, 'supplier', 'সাপ্লায়ার পেমেন্ট', { supplierId });
            F(at(14), 'bkash', 'out', purchAcc * 0.25, 'supplier', 'সাপ্লায়ার পেমেন্ট (bKash)', { supplierId });
            bkAcc -= purchAcc * 0.25;
            monthNet -= purchAcc;
            purchAcc = 0;
        }
        const deposit = cashIn - cashOut;
        if (deposit > 0) {
            F(at(22), 'cash', 'out', deposit, 'transfer', 'ব্যাংকে জমা', { to: 'bank' });
            F(at(22), 'bank', 'in', deposit, 'transfer', 'ক্যাশ থেকে জমা', { from: 'cash' });
        } else if (deposit < 0) {
            F(at(9), 'bank', 'out', -deposit, 'transfer', 'ক্যাশে টাকা তোলা', { to: 'cash' });
            F(at(9), 'cash', 'in', -deposit, 'transfer', 'ব্যাংক থেকে তোলা', { from: 'bank' });
        }
        if (date.getDay() === 6) {
            for (const [acc, v] of [['bkash', bkAcc], ['nagad', ngAcc]]) {
                if (v > 0) {
                    F(at(21), acc, 'out', v, 'transfer', 'ব্যাংকে ট্রান্সফার', { to: 'bank' });
                    F(at(21), 'bank', 'in', v, 'transfer', `${acc === 'bkash' ? 'bKash' : 'Nagad'} থেকে`, { from: acc });
                } else if (v < 0) {
                    F(at(21), 'bank', 'out', -v, 'transfer', `${acc === 'bkash' ? 'bKash' : 'Nagad'}-এ টপ-আপ`, { to: acc });
                    F(at(21), acc, 'in', -v, 'transfer', 'ব্যাংক থেকে টপ-আপ', { from: 'bank' });
                }
            }
            bkAcc = 0;
            ngAcc = 0;
        }
        if (d === 610) F(at(12), 'bank', 'in', 100000, 'capital', 'Mirpur 1 শাখা চালুর জন্য মালিকের মূলধন');
        const isMonthEnd = addDays(date, 1).getDate() === 1;
        if (isMonthEnd) {
            const draw = Math.floor((monthNet - 4000) / 1000) * 1000;
            if (draw > 0) F(at(20), 'bank', 'out', draw, 'drawing', 'মালিকের উত্তোলন (সংসার খরচ)');
            monthNet = 0;
        }
    }

    const data = { days, flows, expenses, losses, purchases };
    HCACHE = { key, data };
    return data;
}

/* =================================================================== normalised live data */

const medOf = (st, id) => (st.medicines || []).find((m) => m.id === id);

/**
 * কেনা দাম of a returned line: the unit cost saved on the original sale line (costAmount / baseQty) when the bill is
 * known, else today's medicine cost. Stock comes back at what it really cost, so a return never makes profit.
 */
export function returnLineCost(st, ret, l) {
    const sale = ret.invoiceId ? (st.sales || []).find((x) => x.id === ret.invoiceId) : null;
    const sl = sale?.lines?.find((x) => x.medicineId === l.medicineId && x.costAmount != null && x.baseQty > 0);
    const unit = sl ? sl.costAmount / sl.baseQty : (st.medicines || []).find((m) => m.id === l.medicineId)?.cost || 0;
    return (l.baseQty || 0) * unit;
}

/** Live invoices as { key, outletId, cashier, lines:[{medicineId, qty, gross, disc, net}], byMethod, total }. */
export function liveSales(st) {
    st = full(st);
    const byId = (id) => medOf(st, id);
    return (st.sales || [])
        .filter((s) => !s.voided)
        .map((s) => {
            const ls = saleLines(s, st.sales_seedLines, byId);
            let lines = ls.map((l) => {
                const gross = Math.max(l.baseQty * l.med.mrp, l.amount);
                return { medicineId: l.medicineId, qty: l.baseQty, gross, disc: gross - l.amount, net: l.amount, cogs: l.costAmount ?? undefined }; // costAmount = কেনা দাম saved at the sale
            });
            // No medicine lines: only what is left after service fees is medicine money (a doctor-fee-only bill adds nothing).
            const medNet = medicineOf(s);
            if (!lines.length && medNet > 0) lines = [{ medicineId: null, qty: 0, gross: medNet, disc: 0, net: medNet, cogs: Math.max(0, medNet - (s.profit || 0)) }];
            const byMethod = {};
            for (const m of ['Cash', ...nonCashKeys(st.stk_accounts || [])]) {
                const v = paidBy(s, m);
                if (v) byMethod[m] = v;
            }
            const paid = Object.values(byMethod).reduce((a, b) => a + b, 0);
            if (s.total - paid > 0.5) byMethod.Due = s.total - paid;
            return { id: s.id, at: s.at, key: keyOf(s.at), outletId: !s.outletId || s.outletId === 'all' ? 'main' : s.outletId, cashier: s.cashier || '—', lines, byMethod, total: pharmacyTotalOf(s), doctorFee: doctorFeeOf(s) };
        });
}

/** Every expense (pre-demo history + core `expenses`), normalised. */
export function allExpenses(st) {
    st = full(st);
    const live = (st.expenses || [])
        .filter((e) => e.amount > 0)
        .map((e) => ({ ...e, category: e.category || categoryOf(e.head), account: e.account || 'cash', status: e.status || 'approved', outletId: e.outletId || 'main', addedBy: e.addedBy || 'Counter (Day Close)' }));
    return [...live, ...history(st).expenses];
}

/** Inventory losses (realised): expiry / damage / adjustment / quarantine destroy / claim shortfall. */
export function allLosses(st) {
    st = full(st);
    const out = [...history(st).losses];
    for (const a of st.stk_adjustments || []) {
        const m = medOf(st, a.medicineId);
        if (!m || !a.baseQty || a.reason === 'Owner use') continue; // owner took it home = a drawing (F_ledger), not a loss
        const kind = a.reason === 'Damage' ? 'damage' : a.reason === 'Expired' ? 'expiry' : 'adjustment';
        out.push({ id: a.id, at: a.at, kind, medicineId: a.medicineId, qty: -a.baseQty, value: Math.round(-a.baseQty * m.cost * 100) / 100, note: `${ADJ_BN[a.reason] || a.reason}${a.note ? ` — ${a.note}` : ''}` });
    }
    for (const d of st.stk_destruction || []) out.push({ id: d.id, at: d.at, kind: 'expiry', medicineId: d.medicineId, qty: d.baseQty, value: d.value || 0, note: `ধ্বংস — ${d.method || ''}` });
    const destroyedRefs = new Set((st.stk_destruction || []).map((d) => d.ref).filter(Boolean)); // same rule as lossSummary — never twice
    for (const q of st.sales_quarantine || []) {
        if (q.status !== 'disposed' || destroyedRefs.has(q.id)) continue;
        const m = medOf(st, q.medicineId);
        out.push({ id: q.id, at: q.decidedAt || q.at, kind: 'quarantine', medicineId: q.medicineId, qty: q.baseQty, value: q.baseQty * (q.cost ?? m?.cost ?? 0), note: 'বিক্রি বন্ধ রাখা মাল থেকে নষ্ট' });
    }
    for (const c of st.stk_claims || []) {
        if (c.status === 'accepted' && c.value > (c.credit || 0)) out.push({ id: c.id, at: c.decidedAt || c.at, kind: 'expiry', medicineId: c.medicineId, qty: c.baseQty, value: c.value - (c.credit || 0), note: 'ক্লেইমে কম টাকা ফেরত' });
        if (c.status === 'rejected') out.push({ id: c.id, at: c.decidedAt || c.at, kind: 'expiry', medicineId: c.medicineId, qty: c.baseQty, value: c.value, note: 'ক্লেইম বাতিল' });
    }
    for (const c of st.stk_challans || []) {
        if (c.status === 'credited' && c.total > (c.credit || 0)) out.push({ id: c.id, at: c.decidedAt || c.at, kind: 'expiry', medicineId: c.lines?.[0]?.medicineId, qty: 0, value: c.total - (c.credit || 0), note: 'ফেরত চালানে কম টাকা ফেরত' });
        if (c.status === 'rejected') out.push({ id: c.id, at: c.decidedAt || c.at, kind: 'expiry', medicineId: c.lines?.[0]?.medicineId, qty: 0, value: c.total, note: 'ফেরত চালান বাতিল' });
    }
    return out.map((l) => ({ ...l, key: keyOf(l.at) }));
}
export const LOSS_BN = { expiry: 'মেয়াদ শেষ', damage: 'ভাঙা / নষ্ট', adjustment: 'স্টক গরমিল', quarantine: 'বিক্রি বন্ধ থেকে নষ্ট', cash: 'ক্যাশ / ব্যালান্স গরমিল' };

/* =================================================================== P&L */

const outletOk = (o, want) => want === 'all' || (o || 'main') === want;

/**
 * Profit & Loss for a date range. opts.outlet: 'all' | outlet id.
 * Profit ≠ cash: buying stock is not an expense, supplier payments settle dues, drawings/capital are shown separately.
 */
/**
 * Sales-record analysis for a range — the BREAKDOWNS (by medicine, outlet, payment method, cashier, day) and the
 * profit of days before the books started. The statement numbers come from the book (computePnl below).
 */
function salesPnl(st, r, { outlet = sessionOutlet(st) } = {}) {
    st = full(st);
    const H = history(st);
    const frac = r.fraction ?? 1;
    const cost = (id) => medOf(st, id)?.cost || 0;
    const charges = st.fin_settings?.charges || { bKash: 1.5, Nagad: 1.25, Card: 1.8, Rocket: 1.5 };
    const P = {
        range: r, gross: 0, discount: 0, returns: 0, cogs: 0, invoices: 0,
        byMed: {}, byOutlet: {}, byMethod: {}, byCashier: {}, byDay: {},
    };
    const addLine = (outletId, key, l) => {
        const c = l.cogs ?? (l.qty - (l.retQty || 0)) * cost(l.medicineId);
        const net = l.gross - l.disc - (l.retAmt || 0);
        P.gross += l.gross;
        P.discount += l.disc;
        P.returns += l.retAmt || 0;
        P.cogs += c;
        const m = (P.byMed[l.medicineId ?? 0] ||= { qty: 0, gross: 0, disc: 0, ret: 0, retQty: 0, net: 0, cogs: 0 });
        m.qty += l.qty;
        m.gross += l.gross;
        m.disc += l.disc;
        m.ret += l.retAmt || 0;
        m.retQty += l.retQty || 0;
        m.net += net;
        m.cogs += c;
        const o = (P.byOutlet[outletId] ||= { net: 0, cogs: 0 });
        o.net += net;
        o.cogs += c;
        const d = (P.byDay[key] ||= { net: 0, cogs: 0 });
        d.net += net;
        d.cogs += c;
    };
    for (const row of H.days) {
        if (!inR(row.date, r) || !outletOk(row.outletId, outlet)) continue;
        for (const l of row.lines) addLine(row.outletId, row.date, frac === 1 ? l : { ...l, qty: l.qty * frac, gross: l.gross * frac, disc: l.disc * frac, retQty: l.retQty * frac, retAmt: l.retAmt * frac, cogs: l.cogs != null ? l.cogs * frac : undefined });
        for (const [m, v] of Object.entries(row.byMethod)) P.byMethod[m] = (P.byMethod[m] || 0) + v * frac;
        for (const [c, v] of Object.entries(row.byCashier)) {
            const x = (P.byCashier[c] ||= { net: 0, invoices: 0 });
            x.net += v * frac;
            x.invoices += (row.invoices * frac * v) / Math.max(1, row.net);
        }
        P.invoices += row.invoices * frac;
    }
    for (const s of liveSales(st)) {
        if (!inR(s.key, r) || !outletOk(s.outletId, outlet)) continue;
        for (const l of s.lines) addLine(s.outletId, s.key, l);
        for (const [m, v] of Object.entries(s.byMethod)) P.byMethod[m] = (P.byMethod[m] || 0) + v;
        const x = (P.byCashier[s.cashier] ||= { net: 0, invoices: 0 });
        x.net += s.total;
        x.invoices += 1;
        P.invoices += 1;
    }
    for (const ret of st.sales_returns || []) {
        const k = keyOf(ret.at);
        if (!inR(k, r) || !outletOk(ret.outletId, outlet)) continue;
        P.returns += ret.amount || 0;
        for (const l of ret.lines || []) {
            const c = returnLineCost(st, ret, l);
            P.cogs -= c;
            const m = (P.byMed[l.medicineId] ||= { qty: 0, gross: 0, disc: 0, ret: 0, retQty: 0, net: 0, cogs: 0 });
            m.ret += l.amount || 0;
            m.retQty += l.baseQty || 0;
            m.net -= l.amount || 0;
            m.cogs -= c;
        }
        const o = (P.byOutlet[ret.outletId || 'main'] ||= { net: 0, cogs: 0 });
        o.net -= ret.amount || 0;
    }
    P.net = P.gross - P.discount - P.returns;
    P.gp = P.net - P.cogs;
    P.gpPct = P.net ? (P.gp / P.net) * 100 : 0;

    // Losses
    const L = { expiry: 0, damage: 0, adjustment: 0, quarantine: 0, rows: [] };
    if (outlet === 'all' || outlet === 'main')
        for (const l of allLosses(st)) {
            if (!inR(l.key, r)) continue;
            L[l.kind] = (L[l.kind] || 0) + l.value * frac;
            L.rows.push(l);
        }
    L.total = L.expiry + L.damage + L.adjustment + L.quarantine;
    P.losses = L;

    // Expenses (approved). Pending shown separately.
    const nowHM = new Date().getHours() * 60 + new Date().getMinutes();
    const E = { byCat: {}, total: 0, pending: 0, pendingRows: [], rows: [] };
    for (const e of allExpenses(st)) {
        const k = keyOf(e.at);
        if (!inR(k, r) || !outletOk(e.outletId, outlet) || e.status === 'rejected') continue;
        if (r.fraction != null) {
            const d = new Date(e.at);
            if (d.getHours() * 60 + d.getMinutes() > nowHM) continue;
        }
        if (e.status === 'pending') {
            E.pending += e.amount;
            E.pendingRows.push(e);
            continue;
        }
        E.byCat[e.category] = (E.byCat[e.category] || 0) + e.amount;
        E.total += e.amount;
        E.rows.push(e);
        const o = (P.byOutlet[e.outletId || 'main'] ||= { net: 0, cogs: 0 });
        o.exp = (o.exp || 0) + e.amount;
    }
    P.expenses = E;

    // Payment charges (MFS / card)
    const C = { byMethod: {}, total: 0 };
    for (const [m, v] of Object.entries(P.byMethod)) {
        const pctv = chargePctOf(m, st.stk_accounts, charges);
        if (!pctv) continue;
        C.byMethod[m] = (v * pctv) / 100;
        C.total += C.byMethod[m];
    }
    P.charges = C;
    // hand-written income (ইনসেনটিভ, ভাড়া, কার্টন বিক্রি…) is the shop's own money → it adds to profit
    P.otherIncome = outlet === 'all' || outlet === 'main' ? (st.fin_incomes || []).filter((i) => i.status !== 'cancelled' && inR(keyOf(i.at), r)).reduce((a, i) => a + i.amount, 0) : 0;
    P.netOp = P.gp - L.total - E.total - C.total + P.otherIncome;

    // Owner money (not in profit)
    const own = { drawings: 0, capital: 0 };
    if (outlet === 'all') {
        for (const f of H.flows) if (inR(f.key, r) && (f.type === 'drawing' || f.type === 'capital')) own[f.type === 'drawing' ? 'drawings' : 'capital'] += f.amount;
        for (const t of st.fin_transactions || []) if (inR(keyOf(t.at), r) && (t.type === 'drawing' || t.type === 'capital')) own[t.type === 'drawing' ? 'drawings' : 'capital'] += t.amount;
    }
    P.drawings = own.drawings;
    P.capital = own.capital;
    P.days = daysBetween(r.from, r.to);
    return P;
}

/**
 * Profit & loss for a date range. opts.outlet: 'all' | outlet id — defaults to the outlet the user is working in.
 * ONE calculation for every page (P&L, Reports, Today, Dashboard, Assistant, Planner): the statement — sales, discount,
 * returns, medicine cost, losses, expenses, charges, other income, owner money — is read from the double-entry book
 * (F_ledger.bookPnl). Days before the books started (fin_books.start) come from the sales records and are marked
 * source: 'mixed' | 'records'. Breakdown tables (by medicine / cashier …) are sales-record analysis (salesPnl).
 */
export function computePnl(st, r, { outlet = sessionOutlet(st) } = {}) {
    const P = salesPnl(st, r, { outlet });
    const book = bookOf(st);
    if (r.to < book.start) return { ...P, source: 'records', bookStart: book.start };
    const pre = r.from < book.start ? salesPnl(st, { from: r.from, to: dkey(addDays(fromKey(book.start), -1)) }, { outlet }) : null;
    const T = bookPnl(book, { from: r.from < book.start ? book.start : r.from, to: r.to, fraction: r.fraction }, { outlet });
    const plus = (v, k) => v + (pre ? pre[k] || 0 : 0);
    const gross = plus(T.sales + T.round, 'gross');
    const discount = plus(T.disc, 'discount');
    const returns = plus(T.ret, 'returns');
    const net = gross - discount - returns;
    const cogs = plus(T.cogs, 'cogs');
    const L = { ...P.losses };
    for (const k of Object.keys(LOSS_BN)) L[k] = (T.losses[k] || 0) + (pre ? pre.losses[k] || 0 : 0);
    L.total = Object.keys(LOSS_BN).reduce((a, k) => a + L[k], 0);
    const byCat = { ...T.expByCat };
    if (pre) for (const [c, v] of Object.entries(pre.expenses.byCat)) byCat[c] = (byCat[c] || 0) + v;
    const expTotal = Object.values(byCat).reduce((a, v) => a + v, 0);
    const charges = { byMethod: P.charges.byMethod, total: T.charges + (pre ? pre.charges.total : 0) };
    const otherIncome = T.other + T.service + (pre ? pre.otherIncome : 0);
    const gp = net - cogs;
    return {
        ...P,
        gross, discount, returns, net, cogs, gp, gpPct: net ? (gp / net) * 100 : 0,
        losses: L,
        expenses: { ...P.expenses, byCat, total: expTotal },
        charges, otherIncome, serviceFees: T.service,
        netOp: gp - L.total - expTotal - charges.total + otherIncome,
        drawings: T.drawings + (pre ? pre.drawings : 0),
        capital: T.capital + (pre ? pre.capital : 0),
        source: pre ? 'mixed' : 'book', bookStart: book.start,
    };
}

export const delta = (cur, prev) => ({ diff: cur - prev, pct: prev ? ((cur - prev) / Math.abs(prev)) * 100 : null });

/** Plain-Bangla reasons why profit moved (only from computed numbers). */
export function explain(cur, prev) {
    const out = [];
    const pctTxt = (p) => `${Math.abs(p).toFixed(0)}%`;
    const dn = delta(cur.net, prev.net);
    if (dn.pct != null && Math.abs(dn.pct) >= 3) out.push({ tone: dn.diff < 0 ? 'red' : 'green', text: `বিক্রি ${pctTxt(dn.pct)} ${dn.diff < 0 ? 'কমেছে' : 'বেড়েছে'} (${tk(Math.abs(dn.diff))})।`, w: Math.abs(dn.diff) * 0.16 });
    if (cur.net && prev.net) {
        const dm = cur.gpPct - prev.gpPct;
        if (Math.abs(dm) >= 0.5) out.push({ tone: dm < 0 ? 'red' : 'green', text: `প্রতি ১০০ টাকা বিক্রিতে লাভ ${prev.gpPct.toFixed(1)} → ${cur.gpPct.toFixed(1)} টাকা — ${dm < 0 ? 'কম লাভের ওষুধ বেশি বিক্রি বা ডিসকাউন্ট বেশি' : 'বেশি লাভের ওষুধ বেশি বিক্রি হয়েছে'}।`, w: Math.abs(dm / 100) * cur.net });
        const dr = (cur.discount / cur.gross) * 100 - (prev.discount / Math.max(1, prev.gross)) * 100;
        if (dr >= 0.4) out.push({ tone: 'red', text: `ডিসকাউন্ট বেড়েছে: বিক্রির ${((cur.discount / cur.gross) * 100).toFixed(1)}% (আগে ${((prev.discount / Math.max(1, prev.gross)) * 100).toFixed(1)}%)।`, w: (dr / 100) * cur.gross });
    }
    const cats = new Set([...Object.keys(cur.expenses.byCat), ...Object.keys(prev.expenses.byCat)]);
    for (const c of cats) {
        const d = (cur.expenses.byCat[c] || 0) - (prev.expenses.byCat[c] || 0);
        if (Math.abs(d) >= 300) out.push({ tone: d > 0 ? 'red' : 'green', text: `${catBn(c)} খরচ ${tk(Math.abs(d))} ${d > 0 ? 'বেশি' : 'কম'}।`, w: Math.abs(d) });
    }
    const dl = cur.losses.total - prev.losses.total;
    if (Math.abs(dl) >= 200) out.push({ tone: dl > 0 ? 'red' : 'green', text: `মেয়াদ শেষ/নষ্ট ওষুধে ক্ষতি ${tk(Math.abs(dl))} ${dl > 0 ? 'বেশি' : 'কম'}।`, w: Math.abs(dl) });
    if (cur.expenses.pending) out.push({ tone: 'amber', text: `${tk(cur.expenses.pending)} খরচ অনুমোদনের অপেক্ষায় — অনুমোদন দিলে লাভ কমবে।`, w: cur.expenses.pending });
    if (cur.drawings > Math.max(0, cur.netOp) && cur.drawings > 0) out.push({ tone: 'amber', text: `মালিক তুলেছেন ${tk(cur.drawings)}, যা এই সময়ের লাভের (${tk(Math.max(0, cur.netOp))}) চেয়ে বেশি — ব্যবসার টাকা কমছে।`, w: cur.drawings });
    return out.sort((a, b) => b.w - a.w).slice(0, 5);
}

const tk = (n) => digits(`৳${Math.round(n).toLocaleString('en-IN')}`);

/* =================================================================== money flows & balances */

const FLOW_BN = { income: 'অন্য আয়', sale: 'কাউন্টার বিক্রি', collection: 'বাকি আদায়', supplier: 'সাপ্লায়ার পেমেন্ট', expense: 'খরচ', drawing: 'মালিকের উত্তোলন', capital: 'মালিকের মূলধন', transfer: 'অ্যাকাউন্ট ট্রান্সফার', charge: 'bKash/Nagad/কার্ড চার্জ', refund: 'ফেরতে টাকা দেওয়া', loan_in: 'লোন নেওয়া', loan_pay: 'লোনের কিস্তি', asset: 'দোকানের জিনিস কেনা', gormil: 'ক্যাশ গরমিল (দিনশেষ)', adjust: 'ব্যালান্স মেলানো', other: 'অন্যান্য' };
export const flowBn = (t) => FLOW_BN[t] || t;

/**
 * Every money movement as { at, key, account, dir, amount, type, note, booked }.
 * booked=true rows are already inside stk_accounts.balance (payments, transfers, owner entries);
 * booked=false are counter money not yet posted (live sales, charges, refunds, register cash, Day-Close expenses).
 */
export function allFlows(st) {
    st = full(st);
    const out = [];
    const charges = st.fin_settings?.charges || {};
    for (const s of liveSales(st)) {
        for (const [m, v] of Object.entries(s.byMethod)) {
            if (m === 'Due') continue;
            const acc = accountFor(m, st.stk_accounts);
            out.push({ at: s.at, key: s.key, account: acc, dir: 'in', amount: v, type: 'sale', note: `${s.id} (${m})`, booked: false });
            const pct = chargePctOf(m, st.stk_accounts, charges);
            if (pct) out.push({ at: s.at, key: s.key, account: acc, dir: 'out', amount: (v * pct) / 100, type: 'charge', note: `${m} ${pct}% — ${s.id}`, booked: false });
        }
    }
    const pays = st.stk_payments || [];
    for (const p of pays) {
        const type = p.partyType === 'customer' ? 'collection' : p.partyType === 'supplier' ? 'supplier' : p.partyType === 'expense' ? 'expense' : 'other';
        const party = p.partyType === 'customer' ? (st.customers || []).find((c) => c.id === p.partyId)?.name : p.partyType === 'supplier' ? (st.suppliers || []).find((c) => c.id === p.partyId)?.name : '';
        // an expense's payment row carries the expense id (ref) → the row can be changed from দিনের হিসাব
        out.push({ at: p.at, key: keyOf(p.at), account: accountFor(p.method, st.stk_accounts), dir: p.dir, amount: p.amount, type, note: [party, p.note, type === 'expense' ? '' : p.ref].filter(Boolean).join(' · '), booked: true, id: p.id, ...(type === 'expense' && p.ref ? { entry: 'expense', entryId: p.ref } : {}) });
    }
    // Day-Close / other expenses that never got a payment row: paid from the counter cash.
    for (const e of st.expenses || []) {
        if (!(e.amount > 0) || e.status === 'rejected') continue;
        const linked = pays.some((p) => p.partyType === 'expense' && (p.ref === e.id || (p.note === e.head && p.amount === e.amount && Math.abs(new Date(p.at) - new Date(e.at)) < 120000)));
        if (!linked) out.push({ at: e.at, key: keyOf(e.at), account: e.account || 'cash', dir: 'out', amount: e.amount, type: 'expense', note: e.head, booked: false, entry: 'expense', entryId: e.id });
    }
    for (const t of st.fin_transactions || []) {
        if (t.type === 'transfer') {
            out.push({ at: t.at, key: keyOf(t.at), account: t.from, dir: 'out', amount: t.amount, type: 'transfer', note: `→ ${ACCOUNTS.find((a) => a.id === t.to)?.bn || t.to}${t.note ? ` · ${t.note}` : ''}`, booked: true, id: t.id });
            out.push({ at: t.at, key: keyOf(t.at), account: t.to, dir: 'in', amount: t.amount, type: 'transfer', note: `← ${ACCOUNTS.find((a) => a.id === t.from)?.bn || t.from}${t.note ? ` · ${t.note}` : ''}`, booked: true, id: `${t.id}-in` });
        } else {
            const out_ = ['drawing', 'loan_pay', 'asset'].includes(t.type) || (t.type === 'adjust' && !!t.from); // money leaves: drawing, loan instalment, shop asset bought
            out.push({ at: t.at, key: keyOf(t.at), account: out_ ? t.from : t.to, dir: out_ ? 'out' : 'in', amount: t.amount, type: t.type, note: [t.lender || t.name, t.note].filter(Boolean).join(' · '), booked: true, id: t.id });
        }
    }
    // hand-written income (fin_addIncome already moved stk_accounts → booked)
    for (const i of st.fin_incomes || []) if (i.amount > 0 && i.status !== 'cancelled') out.push({ at: i.at, key: keyOf(i.at), account: i.account || 'cash', dir: 'in', amount: i.amount, type: 'income', note: i.head, booked: true, id: i.id, entry: 'income' });
    for (const r of st.sales_returns || []) if (r.refund === 'cash' && r.amount) out.push({ at: r.at, key: keyOf(r.at), account: 'cash', dir: 'out', amount: r.amount, type: 'refund', note: `${r.invoiceId} ফেরত`, booked: false });
    // day close: counted cash is the truth — the difference (short / over) moves the drawer balance
    for (const c of st.sales_closings || []) if (c.diff && !c.uncounted) out.push({ at: c.closedAt || `${c.date}T22:00:00`, key: c.date, account: 'cash', dir: c.diff > 0 ? 'in' : 'out', amount: Math.abs(c.diff), type: 'gormil', note: `দিনশেষ ${c.date}${c.diffReason ? ` — ${c.diffReason}` : ''}`, booked: false, id: `GM-${c.id}` });
    // a cash refund also writes a register row ('Return refund …') — counted once, from the return above
    for (const c of (st.sales_cashEntries || []).filter((x) => !/^Return refund/.test(x.reason || '') && !x.fromCheck)) out.push({ at: c.at, key: keyOf(c.at), account: 'cash', dir: c.type === 'in' ? 'in' : 'out', amount: c.amount, type: 'other', note: `Register: ${c.reason || ''}`, booked: false });
    return [...out, ...history(st).flows.map((f) => ({ ...f, booked: true }))];
}

/** Current balance per account = stored book balance + counter money not yet posted. */
export function balances(st, flows = allFlows(st)) {
    const b = {};
    for (const a of st.stk_accounts || []) b[a.id] = a.balance;
    for (const f of flows) if (!f.booked) b[f.account] = (b[f.account] || 0) + (f.dir === 'in' ? f.amount : -f.amount);
    return b;
}

/** Cash-flow statement per account for a range: opening + in − out = closing. */
export function cashFlow(st, r) {
    const flows = allFlows(st);
    const now = balances(st, flows);
    const accs = (st.stk_accounts || []).map((a) => a.id);
    const res = {};
    for (const acc of accs) {
        const mine = flows.filter((f) => f.account === acc);
        const after = mine.filter((f) => f.key > r.to).reduce((a, f) => a + (f.dir === 'in' ? f.amount : -f.amount), 0);
        const inside = mine.filter((f) => inR(f.key, r));
        const byType = {};
        for (const f of inside) {
            const k = `${f.type}:${f.dir}`;
            byType[k] = (byType[k] || 0) + f.amount;
        }
        const closing = (now[acc] || 0) - after;
        const netIn = inside.reduce((a, f) => a + (f.dir === 'in' ? f.amount : -f.amount), 0);
        res[acc] = { opening: closing - netIn, closing, byType, rows: inside.sort((a, b) => b.at.localeCompare(a.at)) };
    }
    return { accounts: res, now };
}

/* =================================================================== dues */

export function receivables(st) {
    return (st.customers || [])
        .filter((c) => c.due > 0)
        .map((c) => {
            const days = c.since ? Math.max(0, -daysUntil(c.since)) : 0;
            return { ...c, days, bucket: days <= 30 ? '0-30' : days <= 60 ? '31-60' : '60+' };
        })
        .sort((a, b) => b.days - a.days);
}

/** Supplier payable by invoice: the supplier's current due is spread over its newest unpaid invoices (oldest are settled first). */
export function payables(st) {
    const inv = [...(st.purchases || []), ...(st.stk_pastPurchases || [])];
    const terms = st.stk_supplierTerms || {};
    const rows = [];
    for (const sp of st.suppliers || []) {
        let left = sp.due || 0;
        if (left <= 0) continue;
        const termsDays = terms[sp.id]?.termsDays ?? 15;
        const mine = inv.filter((p) => p.supplierId === sp.id && p.total - (p.paid || 0) > 0).sort((a, b) => b.at.localeCompare(a.at));
        for (const p of mine) {
            if (left <= 0) break;
            const owe = Math.min(left, p.total - (p.paid || 0));
            left -= owe;
            const dueDate = p.dueDate || dkey(addDays(new Date(p.at), termsDays)); // the date set at purchase time wins
            rows.push({ id: p.id, supplierId: sp.id, supplier: sp.name, phone: sp.phone, invoice: p.invoice || p.id, at: p.at, total: p.total, owe, dueDate, termsDays });
        }
        if (left > 0) rows.push({ id: `OPEN-${sp.id}`, supplierId: sp.id, supplier: sp.name, phone: sp.phone, invoice: 'আগের বাকি', at: null, total: left, owe: left, dueDate: dkey(today0()), termsDays });
    }
    return rows.map((r) => ({ ...r, inDays: daysUntil(r.dueDate) })).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/* =================================================================== medicines, stock, forecast */

export function stockInfo(st) {
    const meds = st.medicines || [];
    return meds.map((m) => {
        const live = (st.batches || []).filter((b) => b.medicineId === m.id && b.qty > 0 && daysUntil(b.expiry) >= 0);
        const qty = live.reduce((a, b) => a + b.qty, 0);
        const nearQty = live.filter((b) => daysUntil(b.expiry) <= expirySoonDays(st)).reduce((a, b) => a + b.qty, 0); // lib/expiry.js
        return { m, qty, value: qty * m.cost, nearQty, nearValue: nearQty * m.cost };
    });
}

/** Avg base units sold per day (last 7 and 28 days, history + live today). outletId: which shop (default = the open one). */
export function demand(st, outletId) {
    const H = history(st);
    const t = today0();
    const k7 = dkey(addDays(t, -7));
    const k28 = dkey(addDays(t, -28));
    const q7 = {};
    const q28 = {};
    const here = outletId || stockOutlet(st); // the outlet whose stock is open — its own sales speed (multi-outlet)
    for (const row of H.days) {
        if (row.date < k28) continue;
        for (const l of row.lines) {
            if (row.outletId !== here) continue;
            q28[l.medicineId] = (q28[l.medicineId] || 0) + l.qty;
            if (row.date >= k7) q7[l.medicineId] = (q7[l.medicineId] || 0) + l.qty;
        }
    }
    const out = {};
    for (const m of st.medicines || []) {
        const ma7 = (q7[m.id] || 0) / 7;
        const ma28 = (q28[m.id] || 0) / 28;
        out[m.id] = { ma7, ma28, daily: 0.6 * ma7 + 0.4 * ma28 };
    }
    return out;
}

/** Days of stock left + reorder suggestion (lead 3 days + 15 days cover), cheapest supplier from the rate book. */
export function forecast(st, { cover = 15, lead = 3 } = {}) {
    const dem = demand(st);
    const rates = rateBook(st);
    return stockInfo(st)
        .map((x) => {
            const d = dem[x.m.id]?.daily || 0;
            const daysLeft = d > 0 ? x.qty / d : Infinity;
            const need = Math.max(0, d * (cover + lead) - x.qty);
            const box = x.m.pack[0];
            const boxes = need > 0 ? Math.ceil(need / box.base) : 0;
            const best = cheapest(rates, x.m.id);
            return { ...x, daily: d, next30: d * 30, daysLeft, boxes, unit: box.unit, orderBase: boxes * box.base, best, ma7: dem[x.m.id]?.ma7 || 0, ma28: dem[x.m.id]?.ma28 || 0 };
        })
        .sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Purchase rates per base unit from every source: purchases, past purchases, POs, offers, hot deals, rate book. */
export function rateBook(st) {
    const out = [];
    const med = (id) => medOf(st, id);
    const perBase = (mid, unit, rate) => {
        const m = med(mid);
        const b = m?.pack.find((p) => p.unit === unit)?.base || 1;
        return rate / b;
    };
    for (const p of st.purchases || []) for (const l of p.lines || []) if (l.costPerBase) out.push({ medicineId: l.medicineId, supplierId: p.supplierId, rate: l.costPerBase, at: p.at, source: 'Purchase' });
    for (const p of st.stk_pastPurchases || []) for (const l of p.lines || []) out.push({ medicineId: l.medicineId, supplierId: p.supplierId, rate: perBase(l.medicineId, l.unit, l.rate), at: p.at, source: 'Purchase' });
    for (const po of st.purchaseOrders || []) for (const l of po.lines || []) if (l.rate) out.push({ medicineId: l.medicineId, supplierId: po.supplierId, rate: perBase(l.medicineId, l.unit, l.rate), at: po.at || po.createdAt || new Date().toISOString(), source: 'PO' });
    for (const rq of st.supplierRequests || []) for (const of of rq.offers || []) if (rq.lines?.[0]) out.push({ medicineId: rq.lines[0].medicineId, supplierId: of.supplierId, rate: perBase(rq.lines[0].medicineId, of.unit, of.rate), at: of.at, source: 'Offer' });
    for (const [sid, t] of Object.entries(st.stk_supplierTerms || {})) for (const d of t.deals || []) out.push({ medicineId: d.medicineId, supplierId: Number(sid), rate: perBase(d.medicineId, d.unit, d.rate), at: new Date().toISOString(), source: 'Hot deal' });
    for (const r of st.fin_rateBook || []) out.push({ medicineId: r.medicineId, supplierId: r.supplierId, rate: perBase(r.medicineId, r.unit, r.rate), at: r.at, source: 'আগের কেনা' });
    return out.filter((r) => med(r.medicineId) && r.rate > 0);
}

/** Last rate of each supplier for a medicine, cheapest first. */
export function supplierRates(rates, medicineId) {
    const last = {};
    for (const r of rates.filter((x) => x.medicineId === medicineId)) if (!last[r.supplierId] || r.at > last[r.supplierId].at) last[r.supplierId] = r;
    return Object.values(last).sort((a, b) => a.rate - b.rate);
}
export const cheapest = (rates, medicineId) => supplierRates(rates, medicineId)[0] || null;
export const lastPurchaseRate = (rates, medicineId) => rates.filter((x) => x.medicineId === medicineId && x.source !== 'Hot deal' && x.source !== 'Offer').sort((a, b) => b.at.localeCompare(a.at))[0] || null;

/** Split a range into n buckets of day keys (for sparklines). Short ranges use the last 7 days. */
export function buckets(r, n = 7) {
    let from = fromKey(r.from);
    const to = fromKey(r.to);
    let total = daysBetween(r.from, r.to);
    if (total < n) {
        from = addDays(to, -(n - 1));
        total = n;
    }
    const size = total / n;
    return Array.from({ length: n }, (_, i) => ({ from: dkey(addDays(from, Math.floor(i * size))), to: dkey(addDays(from, Math.floor((i + 1) * size) - 1)) }));
}

/** Medicine-wise sales/GP per bucket (one pass). */
export function medSeries(st, bks) {
    const H = history(st);
    const lo = bks[0].from;
    const hi = bks[bks.length - 1].to;
    const idx = (k) => bks.findIndex((b) => k >= b.from && k <= b.to);
    const out = {};
    const add = (k, mid, net, cogs) => {
        const i = idx(k);
        if (i < 0) return;
        const a = (out[mid] ||= bks.map(() => ({ net: 0, gp: 0 })));
        a[i].net += net;
        a[i].gp += net - cogs;
    };
    const cost = (id) => medOf(st, id)?.cost || 0;
    for (const row of H.days) if (row.date >= lo && row.date <= hi) for (const l of row.lines) add(row.date, l.medicineId, l.gross - l.disc - l.retAmt, l.cogs ?? (l.qty - l.retQty) * cost(l.medicineId));
    for (const s of liveSales(st)) if (s.key >= lo && s.key <= hi) for (const l of s.lines) add(s.key, l.medicineId ?? 0, l.net, l.cogs ?? l.qty * cost(l.medicineId));
    return out;
}

/** Monthly purchase vs sales (last n months, incl. this month). */
export function purchaseVsSales(st, n = 6) {
    const H = history(st);
    const t = today0();
    const rows = [];
    for (let i = n - 1; i >= 0; i--) {
        const s = new Date(t.getFullYear(), t.getMonth() - i, 1);
        const e = i === 0 ? t : new Date(t.getFullYear(), t.getMonth() - i + 1, 0);
        const r = { from: dkey(s), to: dkey(e) };
        const p = computePnl(st, r);
        const bought =
            H.purchases.filter((x) => inR(keyOf(x.at), r)).reduce((a, x) => a + x.total, 0) +
            [...(st.purchases || []), ...(st.stk_pastPurchases || [])].filter((x) => inR(keyOf(x.at), r)).reduce((a, x) => a + (x.total || 0), 0);
        rows.push({ label: monthName(r.from), from: r.from, sales: p.net, cogs: p.cogs, bought, gp: p.gp });
    }
    return rows;
}

/* =================================================================== alerts */

export function salesDaily(st, n = 14) {
    const t = today0();
    const out = [];
    for (let d = n; d >= 1; d--) {
        const k = dkey(addDays(t, -d));
        out.push({ key: k, net: computeDayNet(st, k) });
    }
    return out;
}
function computeDayNet(st, k) {
    const H = history(st);
    return H.days.filter((x) => x.date === k).reduce((a, x) => a + x.net, 0) + liveSales(st).filter((s) => s.key === k).reduce((a, s) => a + s.total, 0);
}

export function recurringDue(st) {
    const t = new Date();
    const ymNow = `${t.getFullYear()}-${pad(t.getMonth() + 1)}`;
    return (st.fin_recurring || []).filter((r) => r.active && r.lastPosted !== ymNow && r.day <= t.getDate());
}

/** Proactive alerts — every one is computed from data; nothing is guessed. */
export function alerts(st) {
    const out = [];
    const dismissed = st.fin_dismissed || {};
    const todayK = dkey(today0());
    // Bangla digits in every alert line (৳৫,৫৮১ not ৳5,581) — numbers are built with toFixed / toLocaleString above.
    const push = (a) => dismissed[a.key] !== todayK && out.push({ ...a, title: digits(a.title), text: digits(a.text) });

    const daily = salesDaily(st, 14);
    const last7 = daily.slice(7).reduce((a, d) => a + d.net, 0);
    const prev7 = daily.slice(0, 7).reduce((a, d) => a + d.net, 0);
    let streak = 0;
    for (let i = daily.length - 1; i > 0 && daily[i].net < daily[i - 1].net; i--) streak++;
    if (prev7 && last7 < prev7 * 0.92) push({ key: 'sales_down', tone: 'red', title: 'বিক্রি কমছে', text: `গত ৭ দিনে বিক্রি ${tk(last7)}, আগের ৭ দিনে ছিল ${tk(prev7)} (${(((last7 - prev7) / prev7) * 100).toFixed(0)}%)।`, link: '/pharmacy/profit-loss' });
    else if (streak >= 3) push({ key: 'sales_streak', tone: 'amber', title: `টানা ${streak} দিন বিক্রি কমেছে`, text: `গতকাল বিক্রি ${tk(daily[daily.length - 1].net)}।`, link: '/pharmacy/sales-book?by=med' });

    const t = today0();
    const lm = { from: dkey(new Date(t.getFullYear(), t.getMonth() - 1, 1)), to: dkey(new Date(t.getFullYear(), t.getMonth(), 0)) };
    const pm = { from: dkey(new Date(t.getFullYear(), t.getMonth() - 2, 1)), to: dkey(new Date(t.getFullYear(), t.getMonth() - 1, 0)) };
    const a = computePnl(st, lm).expenses.byCat;
    const b = computePnl(st, pm).expenses.byCat;
    for (const c of Object.keys(a)) {
        const x = a[c];
        const y = b[c] || 0;
        if (y && x > y * 1.2 && x - y >= 500) push({ key: `exp_${c}`, tone: 'amber', title: `${catBn(c)} খরচ বেড়েছে`, text: `গত মাসে ${tk(x)}, তার আগের মাসে ${tk(y)} (+${(((x - y) / y) * 100).toFixed(0)}%)।`, link: '/pharmacy/finance?tab=expenses' });
    }

    const closing = (st.sales_closings || []).find((c) => c.diff < 0);
    if (closing) push({ key: `cash_short_${closing.id}`, tone: 'red', title: 'ক্যাশ কম পাওয়া গেছে', text: `${fmtDate(closing.date)}-এর দিনশেষে ক্যাশ ${tk(Math.abs(closing.diff))} কম ছিল — কারণ লিখে রাখুন।`, link: '/pharmacy/day-close' });
    const pay = payables(st);
    const due7 = pay.filter((p) => p.inDays <= 7).reduce((s, p) => s + p.owe, 0);
    const bal = balances(st);
    const liquid = (bal.cash || 0) + (bal.bkash || 0) + (bal.nagad || 0) + (bal.bank || 0);
    if (due7 > liquid) push({ key: 'cash_need', tone: 'red', title: 'টাকার টান আসছে', text: `৭ দিনের মধ্যে সাপ্লায়ারকে দিতে হবে ${tk(due7)}, হাতে আছে ${tk(liquid)}।`, link: '/pharmacy/finance?tab=dues' });

    const fc = forecast(st);
    const over = fc.filter((x) => x.value >= 1000 && x.daysLeft > 120);
    if (over.length) push({ key: 'overstock', tone: 'amber', title: `${over.length}টি ওষুধে বেশি টাকা আটকে`, text: `${over.slice(0, 3).map((x) => x.m.brand).join(', ')} — ৪ মাসের বেশি চলবে, মোট ${tk(over.reduce((s, x) => s + x.value, 0))}।`, link: '/pharmacy/buy-list/new' });
    const near = stockInfo(st).filter((x) => x.nearValue > 0);
    if (near.length) push({ key: 'near_expiry', tone: 'amber', title: 'মেয়াদ শেষ হতে চলেছে', text: `${near.length}টি ওষুধ ৬০ দিনের মধ্যে মেয়াদ শেষ হবে — কেনা দামে ${tk(near.reduce((s, x) => s + x.nearValue, 0))}।`, link: '/pharmacy/stock?tab=expiring' });
    const soon = fc.filter((x) => x.daily > 0 && x.daysLeft <= 5);
    if (soon.length) push({ key: 'stockout', tone: 'red', title: `${soon.length}টি ওষুধ ৫ দিনের মধ্যে শেষ হবে`, text: soon.slice(0, 4).map((x) => `${x.m.brand} (${x.daysLeft < 1 ? 'আজই' : `${Math.floor(x.daysLeft)} দিন`})`).join(', '), link: '/pharmacy/buy-list/new' });

    const rec = receivables(st).filter((c) => c.days > 30);
    if (rec.length) push({ key: 'due_cust', tone: 'amber', title: `${rec.length} জন কাস্টমারের বাকি ৩০ দিনের বেশি`, text: rec.map((c) => `${c.name} ${tk(c.due)}`).join(', '), link: '/pharmacy/finance?tab=dues' });
    const late = pay.filter((p) => p.inDays < 0);
    if (late.length) push({ key: 'due_sup', tone: 'red', title: 'সাপ্লায়ারের পেমেন্ট তারিখ পার', text: late.map((p) => `${p.supplier} ${tk(p.owe)}`).join(', '), link: '/pharmacy/finance?tab=dues' });

    const rd = recurringDue(st);
    if (rd.length) push({ key: 'recurring', tone: 'blue', title: `${rd.length}টি নিয়মিত খরচ কনফার্ম করুন`, text: rd.map((r) => `${r.head} ${tk(r.amount)}`).join(', '), link: '/pharmacy/finance?tab=expenses' });
    return out;
}

/* =================================================================== AI business assistant */

export const SUGGESTED = ['আজ আমার ব্যবসার অবস্থা কেমন?', 'এই মাসে আসল লাভ কত?', 'কোন ওষুধে বেশি লাভ?', 'কোন খাতে বেশি খরচ?', 'কত টাকার স্টক আটকে আছে?', 'কী অর্ডার করা উচিত?', 'গত মাসের তুলনায় কেমন?', 'কার কাছে কত বাকি?', 'হাতে কত টাকা আছে?'];

function periodFromText(q, fallback = 'this_month') {
    if (/আজ|today/i.test(q)) return 'today';
    if (/গতকাল|yesterday/i.test(q)) return 'yesterday';
    if (/গত সপ্তাহ|last week/i.test(q)) return 'last_week';
    if (/সপ্তাহ|week/i.test(q)) return 'this_week';
    if (/গত মাস|last month/i.test(q)) return 'last_month';
    if (/বছর|year/i.test(q)) return 'this_year';
    if (/মাস|month/i.test(q)) return 'this_month';
    return fallback;
}
const PRESET_BN = Object.fromEntries(PRESETS.map((p) => [p.value, p.bn]));

/** Deterministic answer: { text, rows:[[k,v,tone?]], tips:[], source, link } — never a made-up number. */
export function answer(st, q) {
    const s = q.trim();
    const src = (what, r) => `হিসাব থেকে: ${what}${r ? ` · ${rangeLabel(r)}` : ''} · ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;

    if (/তুলনা|compare|কেমন চল|গত মাসের/i.test(s) && !/আজ/.test(s)) {
        const r = rangeFor('this_month');
        const pr = prevRange('this_month', r);
        const c = computePnl(st, r);
        const p = computePnl(st, pr);
        const ds = delta(c.net, p.net);
        const dp = delta(c.netOp, p.netOp);
        return {
            text: `এই মাসের ${c.days} দিনে বিক্রি ${tk(c.net)} — গত মাসের একই ${c.days} দিনে ছিল ${tk(p.net)} (${ds.pct == null ? '—' : `${ds.pct >= 0 ? '+' : ''}${ds.pct.toFixed(0)}%`})।`,
            rows: [['বিক্রি', `${tk(c.net)} / ${tk(p.net)}`], ['ওষুধ বিক্রির লাভ', `${tk(c.gp)} / ${tk(p.gp)}`], ['খরচ', `${tk(c.expenses.total)} / ${tk(p.expenses.total)}`], ['আসল লাভ', `${tk(c.netOp)} / ${tk(p.netOp)}`, dp.diff >= 0 ? 'green' : 'red']],
            tips: explain(c, p).map((x) => x.text),
            source: src('লাভ-লোকসান (এই মাস / গত মাস একই দিন)', r),
            link: '/pharmacy/profit-loss?p=this_month',
        };
    }
    if (/ওষুধ.*(লাভ|মার্জিন)|(লাভ|profit).*(ওষুধ|medicine)|top|সবচেয়ে বেশি বিক্রি/i.test(s)) {
        const r = rangeFor(periodFromText(s));
        const P = computePnl(st, r);
        const list = Object.entries(P.byMed)
            .map(([id, v]) => ({ m: medOf(st, Number(id)), ...v, gp: v.net - v.cogs }))
            .filter((x) => x.m && x.net > 0);
        const top = [...list].sort((a, b) => b.gp - a.gp).slice(0, 5);
        const low = [...list].sort((a, b) => a.gp / a.net - b.gp / b.net)[0];
        return {
            text: `${PRESET_BN[periodFromText(s)]} সবচেয়ে বেশি লাভ এসেছে ${top[0]?.m.brand || '—'} থেকে (${tk(top[0]?.gp || 0)})।`,
            rows: top.map((x) => [x.m.brand, `${tk(x.gp)} · ${((x.gp / x.net) * 100).toFixed(1)}%`]),
            tips: low ? [`সবচেয়ে কম মার্জিন: ${low.m.brand} — প্রতি ১০০ টাকায় ${((low.gp / low.net) * 100).toFixed(1)} টাকা। সাপ্লায়ার রেট তুলনা করুন।`] : [],
            source: src('ওষুধভিত্তিক লাভ (বিক্রি − গড় কেনা দাম)', r),
            link: '/pharmacy/sales-book?by=med',
        };
    }
    if (/খাত|খরচ|expense/i.test(s) && !/লাভ/.test(s)) {
        const r = rangeFor(periodFromText(s));
        const P = computePnl(st, r);
        const pr = computePnl(st, prevRange(periodFromText(s), r));
        const cats = Object.entries(P.expenses.byCat).sort((a, b) => b[1] - a[1]);
        return {
            text: cats.length ? `${PRESET_BN[periodFromText(s)]} মোট খরচ ${tk(P.expenses.total)}। সবচেয়ে বেশি: ${catBn(cats[0][0])} (${tk(cats[0][1])})।` : 'এই সময়ে কোনো খরচ লেখা হয়নি।',
            rows: cats.slice(0, 6).map(([c, v]) => [catBn(c), `${tk(v)}${pr.expenses.byCat[c] ? ` (আগে ${tk(pr.expenses.byCat[c])})` : ''}`]),
            tips: [...(P.expenses.pending ? [`${tk(P.expenses.pending)} খরচ অনুমোদনের অপেক্ষায়।`] : []), ...(recurringDue(st).length ? [`${recurringDue(st).length}টি নিয়মিত খরচ (ভাড়া ইত্যাদি) এখনো কনফার্ম হয়নি — হলে খরচ বাড়বে।`] : [])],
            source: src('খরচের খাতা', r),
            link: '/pharmacy/finance?tab=expenses',
        };
    }
    if (/স্টক|আটকে|inventory|stock value/i.test(s) && !/অর্ডার/.test(s)) {
        const si = stockInfo(st);
        const fc = forecast(st);
        const total = si.reduce((a, x) => a + x.value, 0);
        const near = si.reduce((a, x) => a + x.nearValue, 0);
        const over = fc.filter((x) => x.daysLeft > 120 && x.value > 0);
        const mrp = si.reduce((a, x) => a + x.qty * x.m.mrp, 0);
        return {
            text: `দোকানে কেনা দামে ${tk(total)}-এর ওষুধ আছে (বিক্রি দামে প্রায় ${tk(mrp)})।`,
            rows: [['মোট স্টক (কেনা দামে)', tk(total)], ['৬০ দিনে মেয়াদ শেষ', tk(near), near ? 'amber' : undefined], ['৪ মাসের বেশি চলবে (বেশি কেনা)', tk(over.reduce((a, x) => a + x.value, 0)), over.length ? 'amber' : undefined]],
            tips: over.slice(0, 3).map((x) => `${x.m.brand}: ${tk(x.value)} আটকে — ${x.daily ? `প্রায় ${Math.round(x.daysLeft)} দিন চলবে` : 'সম্প্রতি বিক্রি নেই'}।`),
            source: src('স্টক ব্যাচ × গড় কেনা দাম (WAC)'),
            link: '/pharmacy/reports?r=stock',
        };
    }
    if (/অর্ডার|কিনতে|কিনব|reorder|order/i.test(s)) {
        // the ONE "what to buy" (auto/reorder.js) — the AI never has its own rule
        const fc = buyNeed(st).map((x) => ({ ...x, m: (st.medicines || []).find((m) => m.id === x.medicineId), boxes: x.qty, best: null }));
        return {
            text: fc.length ? `গত ৭/২৮ দিনের বিক্রি দেখে ${fc.length}টি ওষুধ এখন অর্ডার করা উচিত।` : 'এখন জরুরি অর্ডারের দরকার নেই — সব ওষুধ ১৮ দিনের বেশি চলবে।',
            rows: fc.slice(0, 6).map((x) => [x.m.brand, `${x.boxes} ${x.unit} · ${x.daysLeft < 1 ? 'শেষ' : `${Math.floor(x.daysLeft)} দিন বাকি`}`, x.daysLeft <= 3 ? 'red' : undefined]),
            tips: fc.slice(0, 3).filter((x) => x.best).map((x) => `${x.m.brand}: সবচেয়ে কম রেট ${(st.suppliers || []).find((p) => p.id === x.best.supplierId)?.name || ''} (${tk(x.best.rate * x.m.pack[0].base)}/${x.unit})।`),
            source: src('নতুন অর্ডারের হিসাব: দৈনিক গড় বিক্রি × (সাপ্লায়ারের দিন + ১২ দিন) − বর্তমান স্টক, অপেক্ষার কাস্টমার সহ'),
            link: '/pharmacy/buy-list/new',
        };
    }
    if (/বাকি|পাওনা|দেনা|due|receivable|payable/i.test(s)) {
        const rc = receivables(st);
        const pay = payables(st);
        return {
            text: `কাস্টমারের কাছে পাবেন ${tk(rc.reduce((a, c) => a + c.due, 0))}, সাপ্লায়ারকে দিতে হবে ${tk(pay.reduce((a, p) => a + p.owe, 0))}।`,
            rows: [...rc.slice(0, 4).map((c) => [`${c.name} (পাবো)`, `${tk(c.due)} · ${c.days} দিন`, c.days > 30 ? 'amber' : undefined]), ...pay.slice(0, 3).map((p) => [`${p.supplier} (দেবো)`, `${tk(p.owe)} · ${p.inDays < 0 ? `${-p.inDays} দিন পার` : `${p.inDays} দিনে`}`, p.inDays < 0 ? 'red' : undefined])],
            tips: [],
            source: src('কাস্টমার ও সাপ্লায়ার খাতা'),
            link: '/pharmacy/finance?tab=dues',
        };
    }
    if (/হাতে|ক্যাশ|cash|ব্যাংক|bank|টাকা কত|balance/i.test(s)) {
        const b = balances(st);
        const total = Object.values(b).reduce((a, v) => a + v, 0);
        return {
            text: `সব অ্যাকাউন্ট মিলিয়ে এখন ${tk(total)} আছে।`,
            rows: ACCOUNTS.map((a) => [a.bn, tk(b[a.id] || 0)]),
            tips: ['মনে রাখবেন: লাভ আর হাতের টাকা এক নয় — বাকিতে বিক্রি বা স্টক কেনায় টাকা আটকে থাকে।'],
            source: src('অ্যাকাউন্ট ব্যালান্স + আজকের কাউন্টার'),
            link: '/pharmacy/finance',
        };
    }
    if (/লাভ|profit|আয়|লস|loss/i.test(s)) {
        const pr = periodFromText(s);
        const r = rangeFor(pr);
        const P = computePnl(st, r, {});
        return {
            text: `${PRESET_BN[pr]} আসল লাভ ${tk(P.netOp)} (বিক্রি ${tk(P.net)} থেকে ওষুধের কেনা দাম, খরচ ও ক্ষতি বাদ দিয়ে)।`,
            rows: [['বিক্রি (ফেরত ও ছাড় বাদে)', tk(P.net)], ['ওষুধের কেনা দাম', `− ${tk(P.cogs)}`], ['ওষুধ বিক্রির লাভ', tk(P.gp), 'green'], ['দোকানের খরচ', `− ${tk(P.expenses.total)}`], ['নষ্ট/মেয়াদ শেষ', `− ${tk(P.losses.total)}`], ['bKash/কার্ড চার্জ', `− ${tk(P.charges.total)}`], ...(P.otherIncome ? [['অন্য আয়', `+ ${tk(P.otherIncome)}`]] : []), ['আসল লাভ', tk(P.netOp), P.netOp >= 0 ? 'green' : 'red']],
            tips: [...(P.drawings ? [`এই সময়ে মালিক তুলেছেন ${tk(P.drawings)} — এটা খরচ নয়, তাই লাভ থেকে বাদ দেওয়া হয়নি।`] : []), ...(recurringDue(st).length && pr === 'this_month' ? [`${recurringDue(st).length}টি নিয়মিত খরচ এখনো কনফার্ম হয়নি — হলে লাভ কমবে।`] : [])],
            source: src('লাভ-লোকসান হিসাব', r),
            link: `/pharmacy/profit-loss?p=${pr}`,
        };
    }
    if (/আজ|অবস্থা|কেমন|today|summary/i.test(s)) {
        const r = rangeFor('today');
        const P = computePnl(st, r);
        const pv = computePnl(st, prevRange('today', r));
        const d = delta(P.net, pv.net);
        const fc = forecast(st).filter((x) => x.daily > 0 && x.daysLeft <= 5);
        const near = stockInfo(st).filter((x) => x.nearQty > 0);
        const rc = receivables(st).filter((c) => c.days > 30);
        return {
            text: `আজ এখন পর্যন্ত বিক্রি ${tk(P.net)}, আনুমানিক আসল লাভ ${tk(P.netOp)}। গতকাল এই সময় পর্যন্ত (আনুমানিক) ছিল ${tk(pv.net)}${d.pct != null ? ` (${d.pct >= 0 ? '+' : ''}${d.pct.toFixed(0)}%)` : ''}।`,
            rows: [['বিক্রি', tk(P.net)], ['ওষুধ বিক্রির লাভ', tk(P.gp)], ['আজকের খরচ', tk(P.expenses.total)], ['আসল লাভ (আনুমানিক)', tk(P.netOp), P.netOp >= 0 ? 'green' : 'red']],
            tips: [fc.length && `${fc.length}টি ওষুধের স্টক ৫ দিনের মধ্যে শেষ হবে।`, near.length && `${near.length}টি ওষুধের মেয়াদ ৬০ দিনের মধ্যে শেষ।`, rc.length && `${rc.length} জন কাস্টমারের বাকি ৩০ দিনের বেশি।`].filter(Boolean),
            source: src('আজকের বিক্রি, খরচ ও স্টক', r),
            link: '/pharmacy/profit-loss?p=today',
        };
    }
    return {
        text: 'এই প্রশ্নের উত্তর হিসাবের ডেটা থেকে নিশ্চিত করে দিতে পারছি না, তাই অনুমান করে কিছু বলছি না। নিচের প্রশ্নগুলোর যেকোনো একটি চেষ্টা করুন।',
        rows: [],
        tips: [],
        source: 'কোনো হিসাব ব্যবহার হয়নি',
        unknown: true,
    };
}

/* =================================================================== CSV */

export function downloadCsv(name, rows) {
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
