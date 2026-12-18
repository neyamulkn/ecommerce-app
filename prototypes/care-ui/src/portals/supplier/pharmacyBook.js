// One pharmacy's numbers and "এখন যা করার" — worked out once; the full page (PharmacyProfile) and the quick drawer
// (PharmacyPeek) both read this (owner 2026-11-27: three layers — row job · quick drawer · full page — for pharmacies too).
import { myPOs, poTotal, linesText, visibleRequests, isOpenReq, ME } from './util';
import { outletOfPo } from './papers';
import { tradeEvents, periodRange } from './tradeBookCalc';
import { openAsks, canFill } from '../../mock/slices/supplierTrade';
import { orderingLess, habitsOf, LESS_BN } from '../../mock/slices/mrRoute';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { taka, fmtQty, digits } from '../../lib/format';

const tk = (n) => taka(Math.round(n || 0));
export const LESS_EN = { late: 'Running late', stopped: 'Seems to have stopped ordering' };

/** orders, this month / life sums, asks, order cards, price asks, waiting money, habits, going quiet, visits */
export function pharmacyData(s, o) {
        const pos = myPOs(s)
            .filter((p) => outletOfPo(s, p)?.id === o.id)
            .sort((a, b) => String(b.at).localeCompare(String(a.at)));
        const month = tradeEvents(s, periodRange('month')).filter((e) => e.outletId === o.id);
        const three = tradeEvents(s, periodRange('3m')).filter((e) => e.outletId === o.id);
        const sum = (list, k) => list.filter((e) => e.kind === k).reduce((a, e) => a + e.amount, 0);
        const sales = sum(month, 'sale');
        const cost = month.filter((e) => e.kind === 'sale').reduce((a, e) => a + e.cost, 0);
        const ret = sum(month, 'return');
        const reqs = visibleRequests(s)
            .filter(isOpenReq)
            .filter((r) => (r.ph.name === o.name || String(r.ph.name).startsWith(o.name)) && !r.mine); // "Lakeside Pharma, Mirpur 2"
        const ever = tradeEvents(s, { from: new Date(0), to: new Date(Date.now() + 864e5) }).filter((e) => e.outletId === o.id);
        const saleEv = ever.filter((e) => e.kind === 'sale');
        const life = { sales: sum(ever, 'sale'), returns: sum(ever, 'return'), collected: sum(ever, 'collect'), collects: ever.filter((e) => e.kind === 'collect').length, bills: new Set(saleEv.map((e) => e.ref)).size, since: saleEv.reduce((m, e) => (!m || e.at < m ? e.at : m), null) };
        return {
            life,
            pos,
            month: { sales, returns: ret, profit: sales - ret - (sales ? cost * ((sales - ret) / sales) : 0), collected: sum(month, 'collect'), bills: new Set(month.filter((e) => e.kind === 'sale').map((e) => e.ref)).size, guess: month.some((e) => e.guess) },
            three,
            asks: openAsks(s).filter((a) => a.outletId === o.id),
            deals: o.id === OUR_OUTLET ? (s.dl_deals || []).filter((d) => d.supplierId === ME && ['sent', 'countered'].includes(d.status)) : [],
            reqs,
            waitingCols: (s.sup_collections || []).filter((c) => c.outletId === o.id && c.status === 'pending'),
            habits: habitsOf(s, o),
            less: orderingLess(s).find((x) => x.outlet.id === o.id),
            visits: (s.sup_visits || []).filter((v) => v.outlet === o.name).sort((a, b) => String(b.at).localeCompare(String(a.at))),
        };
}

/**
 * Everything open with this shop, the one waiting on someone first. act: { label, run } | { to } | { href } | { tab }
 * (tab = a tab of the full page). ctx: { cr, due, openReturns, L, collect(), take() }.
 */
export function pharmacyTodo(s, o, data, ctx) {
    const { cr, due, openReturns, L } = ctx;
    const todo = [];
    if (cr?.hold) todo.push({ tone: 'red', t: L('বাকি বন্ধ রাখা আছে', 'Credit is stopped'), sub: L('নতুন মাল নগদে, বা "ক্রেডিট ও ডিসকাউন্ট"-এ খুলুন', 'New goods for cash, or open it in "Credit & discount"'), act: { label: L('শর্ত দেখুন', 'See terms'), tab: 'terms' } });
    if (due.late) todo.push({ tone: 'red', t: L(`পুরোনো বাকি ${tk(due.overdue)} — সবচেয়ে পুরোনো ${digits(due.oldestDays)} দিনের`, `Old due ${tk(due.overdue)} — oldest ${digits(due.oldestDays)} days`), sub: L(`শর্ত ${digits(due.terms)} দিন। আজ টাকা চান।`, `Terms ${digits(due.terms)} days. Ask for money today.`), act: { label: L('টাকা নিন', 'Take money'), run: () => ctx.collect() } });
    data.deals.forEach((d) => todo.push({ tone: 'amber', t: L('অর্ডারের কার্ডে উত্তর দিন', 'Reply to the order card'), sub: L(`${d.id} · ${digits(d.lines?.length || 0)}টা লাইন`, `${d.id} · ${digits(d.lines?.length || 0)} lines`), act: { label: L('দেখুন', 'See'), to: '/supplier/order-talk' } }));
    const toSend = data.pos.filter((p) => p.status === 'ordered' && canFill(s.sup_stock || [], p) && !p.waitStock);
    if (toSend.length) todo.push({ tone: 'amber', t: L(`${digits(toSend.length)}টা অর্ডার পাঠানো বাকি`, `${digits(toSend.length)} orders to send`), sub: toSend.map((p) => `${p.id} · ${tk(poTotal(p))}`).join(', '), act: { label: L('পাঠান', 'Send'), to: '/supplier/orders?tab=new' } });
    data.pos
        .filter((p) => p.waitStock && p.status === 'ordered')
        .forEach((p) => {
            const ready = canFill(s.sup_stock || [], p);
            todo.push({ tone: ready ? 'green' : 'amber', t: `${L('পরে দেব', 'Give later')} — ${linesText(s, p.lines)}`, sub: ready ? L('মাল এসেছে — এখন পাঠান', 'Goods arrived — send now') : L('গুদামে নেই — কোম্পানি থেকে আনুন', 'Not in warehouse — bring from company'), act: { label: ready ? L('পাঠান', 'Send') : L('মাল তুলুন', 'Bring stock'), to: ready ? '/supplier/orders?tab=new' : '/supplier/stock?in=1' } });
        });
    data.asks.forEach((a) => todo.push({ tone: a.status === 'arrived' ? 'green' : 'slate', t: `${L('চেয়েছিল: ', 'Asked for: ')}${a.name}${a.qty ? ` ${fmtQty(a.qty, a.unit)}` : ''}`, sub: a.status === 'arrived' ? L('এখন গুদামে আছে — অর্ডারে দিন', 'In warehouse now — add to order') : L('শর্ট লিস্টে — মাল এলে জানাবে', 'In short list — will tell when goods come'), act: a.status === 'arrived' ? { label: L('অর্ডার নিন', 'Take order'), run: () => ctx.take() } : null }));
    data.reqs.forEach((r) => todo.push({ tone: 'amber', t: L('দাম জানতে চেয়েছে', 'Asked for prices'), sub: L(`${digits(r.lines?.length || 0)}টা ওষুধ`, `${digits(r.lines?.length || 0)} medicines`), act: { label: L('দাম দিন', 'Give prices'), to: '/supplier/demand' } }));
    if (openReturns.length) todo.push({ tone: 'amber', t: L(`${digits(openReturns.length)}টা ফেরত / দাবির সিদ্ধান্ত বাকি`, `${digits(openReturns.length)} returns / claims to decide`), sub: tk(openReturns.reduce((a, r) => a + (r.value || 0), 0)), act: { label: L('দেখুন', 'See'), tab: 'returns' } });
    if (data.waitingCols.length) todo.push({ tone: 'slate', t: L(`${tk(data.waitingCols.reduce((a, c) => a + c.amount, 0))} আদায় — ফার্মেসির "ঠিক আছে"-র অপেক্ষায়`, `${tk(data.waitingCols.reduce((a, c) => a + c.amount, 0))} collected — waiting for pharmacy's "OK"`), sub: L('অ্যাপে নিশ্চিত করলে বাকি কমবে', 'Due drops when confirmed on the app'), act: null });
    if (data.less) todo.push({ tone: data.less.state === 'stopped' ? 'red' : 'amber', t: L(LESS_BN[data.less.state], LESS_EN[data.less.state]), sub: L(`সাধারণত ${digits(data.less.gap)} দিনে অর্ডার দেয়, ${digits(data.less.since)} দিন কিছু নেয়নি`, `Usually orders every ${digits(data.less.gap)} days, nothing for ${digits(data.less.since)} days`), act: o.phone ? { label: L('কল করুন', 'Call'), href: `tel:${o.phone}` } : null });
    return todo;
}
