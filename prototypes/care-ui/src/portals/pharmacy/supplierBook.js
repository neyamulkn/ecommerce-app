// One supplier's numbers and "এখন যা করার" — worked out once; the full page (SupplierProfile) and the quick drawer
// (SupplierPeek) both read this (owner 2026-11-27: row job · quick drawer · full page, the same three layers everywhere).
import { orderRows } from './orderRows';
import { billDueMap } from './billDues';
import { srToday } from './auto/srDay';
import { taka, fmtDate, daysUntil, digits } from '../../lib/format';

const tk = (n) => taka(Math.round(n || 0));
// a bill alone (no payments known) — pages use billDueMap (payments / returns land on bills), same as কেনার খাতা
export const dueOf = (p) => (p.voided ? 0 : Math.max(0, (p.total || 0) - (p.paid || 0)));
export const ageOf = (at) => Math.max(0, -daysUntil(String(at).slice(0, 10)));
// cheques given that go to the bank within 2 days (same rule as Suppliers.jsx chequesToWatch)
const chequesSoon = (st) => (st.stk_cheques || []).filter((c) => c.status === 'issued' && daysUntil(String(c.date).slice(0, 10)) <= 2).sort((a, b) => String(a.date).localeCompare(String(b.date)));

/** bills, payments, returns / claims / challans, orders, terms, open + late bills, credit room, SR today, cheques, statement, deals */
export function supplierData(st, s) {
        const bills = [...(st.purchases || []), ...(st.stk_pastPurchases || [])].filter((p) => p.supplierId === s.id && !p.voided).sort((a, b) => String(b.at).localeCompare(String(a.at)));
        const payments = (st.stk_payments || []).filter((p) => p.partyType === 'supplier' && p.partyId === s.id);
        const returns = (st.stk_purchaseReturns || []).filter((r) => r.supplierId === s.id);
        const claims = (st.stk_claims || []).filter((c) => c.supplierId === s.id);
        const challans = (st.stk_challans || []).filter((c) => c.supplierId === s.id);
        const orders = orderRows(st).filter((r) => r.supplierId === s.id);
        const terms = st.stk_supplierTerms?.[s.id] || { creditLimit: 0, termsDays: 0 };
        const dues = billDueMap(st);
        const dueNow = (p) => dues.get(p.id)?.due ?? dueOf(p);
        const openBills = bills.filter((p) => dueNow(p) > 0.009).map((p) => ({ ...p, due: dueNow(p), days: ageOf(p.at) }));
        const late = terms.termsDays ? openBills.filter((b) => b.days > terms.termsDays) : [];
        const openPO = (st.purchaseOrders || []).filter((p) => p.supplierId === s.id && ['ordered', 'dispatched'].includes(p.status)).reduce((a, p) => a + p.lines.reduce((x, l) => x + l.qty * (l.rate || 0), 0), 0);
        const used = Math.max(0, s.due) + openPO;
        return {
            bills,
            payments,
            returns,
            claims,
            challans,
            orders,
            terms,
            openBills,
            late,
            credit: terms.creditLimit ? { limit: terms.creditLimit, used, available: Math.max(0, terms.creditLimit - used), pct: Math.min(100, (used / terms.creditLimit) * 100) } : null,
            sr: srToday(st).find((x) => x.supplier.id === s.id),
            cheques: chequesSoon(st).filter((c) => c.supplierId === s.id),
            statement: (st.statements || []).find((x) => x.supplierId === s.id),
            deals: (st.dl_deals || []).filter((d) => d.supplierId === s.id && d.status === 'answered'),
        };
}

/** Everything open with this supplier. act: { label, run } | { to } | { tab } (a tab of the full page). ctx: { L, pay(), stStatus, claimsOpen } */
export function supplierTodo(st, s, data, ctx) {
    const { L, stStatus, claimsOpen } = ctx;
    const todo = [];
    data.deals.forEach((d) => todo.push({ tone: 'amber', t: L('অর্ডারের কার্ডে উত্তর এসেছে', 'Reply on the order card'), sub: `${d.id} · ${digits(d.lines?.length || 0)}টা ওষুধ`, act: { label: L('দেখুন', 'Open'), to: `/pharmacy/buy-list?open=deal:${d.id}&status=talk` } }));
    (st.purchaseOrders || [])
        .filter((p) => p.supplierId === s.id && p.pharmacyId === 'shifa' && p.status === 'dispatched')
        .forEach((p) => todo.push({ tone: 'green', t: L(`মাল পথে আছে — ${p.id}`, `Goods on the way — ${p.id}`), sub: L(`${digits(p.lines.length)}টা ওষুধ · এলে মিলিয়ে নিন`, `${p.lines.length} medicines`), act: { label: L('মাল বুঝে নিন', 'Receive'), to: `/pharmacy/buy-list?tab=receive&grn=${p.id}` } }));
    (st.purchaseOrders || [])
        .filter((p) => p.supplierId === s.id && p.pharmacyId === 'shifa' && p.status === 'ordered' && p.offApp)
        .forEach((p) => todo.push({ tone: 'slate', t: L(`অর্ডার ${p.id} — মাল এলে কেনা তুলুন`, `Order ${p.id} — enter purchase on arrival`), sub: L(`${digits(p.lines.length)}টা ওষুধ · ${fmtDate(p.at)}`, `${p.lines.length} medicines`), act: { label: L('কেনা তুলুন', 'Enter purchase'), to: `/pharmacy/purchase?po=${p.id}` } }));
    if (data.late.length)
        todo.push({ tone: 'red', t: L(`পুরোনো দেনা ${tk(data.late.reduce((a, b) => a + b.due, 0))} — সবচেয়ে পুরোনো ${digits(Math.max(...data.late.map((b) => b.days)))} দিনের`, `Old payable ${tk(data.late.reduce((a, b) => a + b.due, 0))}`), sub: L(`শর্ত ${digits(data.terms.termsDays)} দিন · ${digits(data.late.length)}টা বিল`, `Terms ${data.terms.termsDays} days`), act: { label: L('টাকা দিন', 'Pay'), run: () => ctx.pay() } });
    data.cheques.forEach((c) => {
        const d = daysUntil(String(c.date).slice(0, 10)); // < 0 = date passed
        todo.push({ tone: d < 0 ? 'red' : 'amber', t: L(`চেক ${c.no} · ${tk(c.amount)} — ${d < 0 ? 'তারিখ পার, ফল দিন' : d === 0 ? 'আজ ব্যাংকে যাবে' : `${digits(d)} দিন পর ব্যাংকে`}`, `Cheque ${c.no}`), sub: L('ব্যাংকে টাকা রাখুন — ফেরত গেলে জরিমানা', 'Keep money in the bank'), act: { label: L('দেখুন', 'Open'), tab: 'money' } });
    });
    if (data.statement && !['confirmed', 'disputed'].includes(stStatus)) todo.push({ tone: 'amber', t: L(`মাসের হিসাব এসেছে — শেষ বাকি ${tk(data.statement.closing)}`, `Month statement came — ${tk(data.statement.closing)}`), sub: L('মিলিয়ে "মিলেছে" বা "আপত্তি" দিন', 'Match or object'), act: { label: L('মিলিয়ে দেখুন', 'Check'), tab: 'money' } });
    if (claimsOpen) todo.push({ tone: 'slate', t: L(`${digits(claimsOpen)}টা ফেরত / দাবির উত্তর বাকি`, `${claimsOpen} claims waiting`), sub: L('সাপ্লায়ার মানলে দেনা নিজে কমবে', 'Payable drops when they accept'), act: { label: L('দেখুন', 'Open'), tab: 'returns' } });
    if (data.sr) todo.push({ tone: 'green', t: L(`আজ ${data.sr.mr || 'SR'} আসবেন`, `${data.sr.mr || 'SR'} comes today`), sub: [data.sr.order && L(`${digits(data.sr.order)}টা ওষুধ অর্ডার`, `${data.sr.order} to order`), data.sr.ret && L(`${digits(data.sr.ret)}টা ফেরত`, `${data.sr.ret} to return`), data.sr.due && L(`দেনা ${tk(data.sr.due)}`, `due ${tk(data.sr.due)}`)].filter(Boolean).join(' · '), act: { label: L('অর্ডার ঠিক করুন', 'Prepare order'), to: `/pharmacy/buy-list/new?sup=${s.id}` } });
    return todo;
}

/** status of the month statement and the claims still waiting — both the page and the drawer need them */
export const supplierFlags = (st, data) => ({
    stStatus: data.statement && (st.stk_statementResults?.[data.statement.id]?.status || data.statement.pharmacyStatus),
    claimsOpen: data.claims.filter((c) => c.status === 'submitted').length + data.challans.filter((c) => c.status === 'sent').length,
});
