// সাপ্লায়ারের "ব্যবসার হিসাব" — the distributor asks in plain words, the answer comes from their own books (never
// guessed): today's bills / orders / collections, who owes most, which regular shop went quiet, this month's profit,
// what is low in the godown. Same numbers as the pages (supplierBooks, mrRoute.orderingLess, invoices, collections).
// Each answer: { text, card, source, actions } like lib/ai/dataAnswers.js. Real build: read-only tools, supplier-scoped.

import { orderingLess, LESS_BN } from '../../mock/slices/mrRoute';
import { monthRange, supplierProfit } from '../../mock/slices/supplierBooks';
import { isLowStock } from '../../mock/slices/supplierTrade';
import { orgAccess } from '../../mock/slices/orgStaff';
import { supplierUser as ME } from '../../mock/trade';

const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);
const tk = (n) => `৳${bn(Math.round(n).toLocaleString('en-IN'))}`;
const time = () => bn(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
const sameDay = (at) => new Date(at).toDateString() === new Date().toDateString();

export const BIZ = /বিক্রি|লাভ|খরচ|বাকি|পাওনা|আদায়|টাকা তোল|অর্ডার দেয়নি|অর্ডার দিচ্ছে না|অর্ডার কম|অনেকদিন|স্টক কম|গুদামে|হিসাব|ব্যবসা|আজ কত/;
export const BIZ_ASKS = ['আজ কত বিক্রি হলো?', 'কার কাছে বাকি সবচেয়ে বেশি?', 'কোন দোকান অনেকদিন অর্ডার দেয়নি?', 'এই মাসে লাভ কত?', 'গুদামে কী কম আছে?'];

export function supplierAnswer(st, t) {
    const acc = orgAccess(st, 'supplier');
    const finance = acc.can?.('finance') ?? true;

    if (/অর্ডার দেয়নি|অর্ডার দিচ্ছে না|অর্ডার কম|অনেকদিন|চুপ/.test(t)) {
        const rows = orderingLess(st);
        if (!rows.length) return { role: 'ai', text: 'নিয়মিত দোকানগুলো সবাই সময়মতো অর্ডার দিচ্ছে।', source: `অর্ডার ও মেমোর খাতা · ${time()}` };
        return {
            role: 'ai',
            text: `${bn(rows.length)}টা নিয়মিত দোকান অনেকদিন অর্ডার দেয়নি। কল করে জিজ্ঞেস করুন — অন্য কারো কাছে চলে গেছে কিনা, বা কোনো সমস্যা হয়েছে কিনা।`,
            card: { type: 'rows', rows: rows.slice(0, 6).map((x) => [x.outlet.name, `${LESS_BN[x.state]} · সাধারণত ${bn(x.gap)} দিনে, এখন ${bn(x.since)} দিন`]) },
            source: `অর্ডার ও মেমোর খাতা · ${time()}`,
            actions: [{ kind: 'link', label: 'দোকানগুলো দেখুন', to: '/supplier/pharmacies?tab=less' }],
        };
    }
    if (/লাভ|খরচ/.test(t)) {
        if (!finance) return { role: 'ai', text: 'লাভ-খরচের হিসাব দেখার অনুমতি আপনার নেই — মালিককে জিজ্ঞেস করুন।', source: 'আপনার ভূমিকার অনুমতি' };
        const last = /গত মাস/.test(t);
        const r = monthRange(last ? -1 : 0);
        const p = supplierProfit(st, r);
        return {
            role: 'ai',
            text: `${r.labelBn || r.label}: বিক্রি ${tk(p.sales)}, মালের দাম ${tk(p.cost)}${p.guessed ? ' (কিছু বিলে আনুমানিক)' : ''}, খরচ ${tk(p.expenses)} — থাকল ${tk(p.profit)}।`,
            card: { type: 'rows', rows: [['বিক্রি', tk(p.sales)], ...(p.returns ? [['ফেরত / ক্রেডিট নোট', `− ${tk(p.returns)}`]] : []), ['মালের দাম', `− ${tk(p.cost)}`], ['খরচ', `− ${tk(p.expenses)}`], ['লাভ', tk(p.profit)]] },
            source: `বিল, গুদামের ব্যাচ আর লেখা খরচ · ${time()}`,
            actions: [{ kind: 'link', label: 'লাভ-খরচ দেখুন', to: '/supplier/finance?tab=profit' }],
        };
    }
    if (/বাকি|পাওনা/.test(t)) {
        const shops = (st.supplierOutletBook || []).filter((o) => o.outstanding > 0).sort((a, b) => b.outstanding - a.outstanding);
        const total = shops.reduce((a, o) => a + o.outstanding, 0);
        if (!shops.length) return { role: 'ai', text: 'কোনো দোকানের কাছে বাকি নেই।', source: 'দোকানের খাতা' };
        return {
            role: 'ai',
            text: `${bn(shops.length)}টা দোকানের কাছে মোট ${tk(total)} বাকি। সবচেয়ে বেশি ${shops[0].name} — ${tk(shops[0].outstanding)}।`,
            card: { type: 'rows', rows: shops.slice(0, 6).map((o) => [o.name, tk(o.outstanding)]) },
            source: `দোকানের খাতা · ${time()}`,
            actions: [{ kind: 'link', label: 'বাকির লিস্ট', to: '/supplier/finance?tab=receivables' }],
        };
    }
    if (/স্টক কম|গুদামে|স্টক/.test(t)) {
        const low = (st.sup_catalog || []).filter((c) => c.available).map((c) => st.medicineById?.(c.medicineId)).filter((m) => m && isLowStock(st.sup_stock || [], m));
        if (!low.length) return { role: 'ai', text: 'গুদামে সব ওষুধ যথেষ্ট আছে।', source: `গুদামের স্টক · ${time()}` };
        return {
            role: 'ai',
            text: `${bn(low.length)}টা ওষুধ গুদামে কম — কোম্পানিতে অর্ডার দেওয়ার সময়।`,
            card: { type: 'rows', rows: low.slice(0, 8).map((m) => [m.brand, 'কম']) },
            source: `গুদামের স্টক · ${time()}`,
            actions: [{ kind: 'link', label: 'কম স্টক দেখুন', to: '/supplier/stock?tab=low' }],
        };
    }
    // default: today in one look — bills, orders, collections
    const bills = (st.sup_invoices || []).filter((i) => sameDay(i.at));
    const cols = (st.sup_collections || []).filter((c) => sameDay(c.at) && (!c.status || c.status === 'confirmed'));
    const orders = (st.purchaseOrders || []).filter((p) => p.supplierId === ME && sameDay(p.at));
    return {
        role: 'ai',
        text: `আজ: ${bn(bills.length)}টা বিল ${tk(bills.reduce((a, i) => a + i.amount, 0))}, ${bn(orders.length)}টা নতুন অর্ডার, আদায় ${tk(cols.reduce((a, c) => a + c.amount, 0))}।`,
        card: cols.length ? { type: 'rows', rows: cols.slice(0, 6).map((c) => [c.pharmacy, `${tk(c.amount)} · ${c.by}`]) } : null,
        source: `আজকের বিল, অর্ডার আর আদায় · ${time()}`,
        chips: BIZ_ASKS.slice(1, 4),
        actions: [{ kind: 'link', label: 'আজকের সব দেখুন', to: '/supplier/today', quiet: true }],
    };
}
