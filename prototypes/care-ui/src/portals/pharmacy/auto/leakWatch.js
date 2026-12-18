import { lx } from '../../../lib/format';
// Leak watch — the owner's biggest worry: is money or medicine slipping away? The app reads what already happens
// (cash short at day close, voided bills, returns, big discounts, stock counts) and points at patterns.
// It never accuses: every line says what happened, how often, how much — the owner decides.
// Window: last 30 days. Thresholds below are the defaults; real build keeps them in pharmacy settings.
// Real build: nightly job `LeakWatch` → leak_alerts table → owner card + one weekly SMS line.

const DAYS = 30;
export const LEAK_RULES = {
    cashShortTimes: 3, // 3+ short closings by the same person
    cashShortTotal: 250, // or ৳250+ short in total
    voidTimes: 3, // 3+ voided bills by the same person
    voidLateHour: 20, // void after 8 pm counts as "late"
    discountTimes: 4, // 4+ discounts at / near the person's cap
    countShortTimes: 2, // same medicine short in 2+ stock counts
    noRxTimes: 5, // 5+ prescription-only sales without a prescription by the same person (antibiotic: any)
    cashReturnTimes: 3, // 3+ returns paid back in cash by the same person (2026-11-23)
    dueNoPhoneTimes: 3, // 3+ বাকি bills in the name of customers with no phone number (2026-11-23)
};

/** One proof line for the drawer: when, what, how much, which bill. */
const KIND_BN = { cash_short: 'দিনশেষে ক্যাশ কম', void: 'বিল বাতিল', cash_return: 'ফেরত — ক্যাশে টাকা ফেরত', discount: 'সর্বোচ্চের কাছে ছাড়', no_rx: 'প্রেসক্রিপশন ছাড়া', count_short: 'গোনায় কম', due_no_phone: 'ফোন নম্বর ছাড়া বাকি' };
const proof = (xs) => [...xs].sort((a, b) => String(b.at).localeCompare(String(a.at))).map((x) => ({ id: x.id, at: x.at, what: KIND_BN[x.kind] || x.kind, amount: x.amount || 0, invoiceId: x.invoiceId, medicineId: x.medicineId, who: x.by, note: x.note || x.reason || (x.pct ? `${x.pct}% ছাড়` : x.baseQty ? `${x.baseQty}টা` : '') }));

const since = () => Date.now() - DAYS * 864e5;
const inWindow = (iso) => iso && new Date(iso).getTime() >= since();
const sum = (xs, f) => xs.reduce((a, x) => a + (f(x) || 0), 0);
const by = (xs, f) => xs.reduce((acc, x) => ((acc[f(x)] ||= []).push(x), acc), {});
const tk = (n) => `৳${Math.round(n).toLocaleString('en-IN')}`;

/** All staff events in the window: demo history + live closings, voids, returns, overrides, adjustments. */
export function staffEvents(st) {
    const ev = [...(st.aw_staffHistory || [])];
    for (const c of st.sales_closings || []) if (c.diff < -1) ev.push({ id: c.id, at: c.closedAt, kind: 'cash_short', by: c.closedBy, amount: -c.diff });
    for (const v of st.sales_voids || []) ev.push({ id: v.id, at: v.at, kind: 'void', by: v.by, amount: v.amount, invoiceId: v.invoiceId });
    for (const r of st.sales_returns || []) if (r.refund === 'cash') ev.push({ id: r.id, at: r.at, kind: 'cash_return', by: r.by, amount: r.amount, invoiceId: r.invoiceId });
    for (const o of st.sales_overrides || []) ev.push({ id: o.id, at: o.at, kind: 'discount', by: o.cashier, pct: o.discountPct, amount: o.amount || 0 });
    for (const a of st.stk_adjustments || []) if (a.baseQty < 0 && ['Lost', 'Physical Count'].includes(a.reason)) ev.push({ id: a.id, at: a.at, kind: 'count_short', by: a.by, medicineId: a.medicineId, baseQty: -a.baseQty });
    for (const d of st.reg_dispensing || []) if (d.noRx && !d.voided) ev.push({ id: d.id, at: d.at, kind: 'no_rx', by: d.pharmacist, medicineId: d.medicineId, antibiotic: d.category === 'Antibiotic', reason: d.noRxReason });
    // বাকি written to a customer with no phone — the classic made-up name; real regulars always have a number
    for (const x of st.sales || []) {
        const due = (x.total || 0) - (x.paid || 0);
        const c = (st.customers || []).find((y) => y.id === x.customerId);
        if (x.voided || due <= 1 || x.cod || !c || c.id === 0 || String(c.phone || '').replace(/D/g, '').length >= 11) continue;
        ev.push({ id: x.id, at: x.at, kind: 'due_no_phone', by: x.cashier, amount: due, invoiceId: x.id, note: c.name });
    }
    return ev.filter((e) => inWindow(e.at));
}

/** Plain-Bangla alerts, most money first. Each: { key, tone, who, title, text, link, amount }. */
export function leakAlerts(st) {
    const ev = staffEvents(st);
    const out = [];
    const med = (id) => (st.medicines || []).find((m) => m.id === id);

    for (const [who, xs] of Object.entries(by(ev.filter((e) => e.kind === 'cash_short'), (e) => e.by))) {
        const total = sum(xs, (x) => x.amount);
        if (xs.length >= LEAK_RULES.cashShortTimes || total >= LEAK_RULES.cashShortTotal)
            out.push({ key: `cash_${who}`, rows: proof(xs), tone: 'red', who, amount: total, title: lx(`${who}-এর দিনশেষে ক্যাশ কম`, `${who}: cash short at day close`), text: lx(`৩০ দিনে ${xs.length} বার কম, মোট ${tk(total)}। নোট ধরে গোনা চালু রাখুন, শিফট বদলের সময় দুজনে গুনুন।`, `${xs.length} times in 30 days, total ${tk(total)}. Keep note-by-note counting; count together at shift change.`), link: '/pharmacy/day-close' });
    }
    for (const [who, xs] of Object.entries(by(ev.filter((e) => e.kind === 'void'), (e) => e.by))) {
        const late = xs.filter((x) => new Date(x.at).getHours() >= LEAK_RULES.voidLateHour).length;
        if (xs.length >= LEAK_RULES.voidTimes)
            out.push({ key: `void_${who}`, rows: proof(xs), tone: late >= 2 ? 'red' : 'amber', who, amount: sum(xs, (x) => x.amount), title: lx(`${who} বেশি বিল বাতিল করছেন`, `${who} is cancelling many bills`), text: lx(`৩০ দিনে ${xs.length}টা বিল বাতিল, মোট ${tk(sum(xs, (x) => x.amount))}${late ? ` — ${late}টা রাত ৮টার পরে` : ''}। বাতিলে মালিকের PIN চালু করতে পারেন।`, `${xs.length} bills cancelled in 30 days, total ${tk(sum(xs, (x) => x.amount))}${late ? ` — ${late} after 8 pm` : ''}. You can require the owner's PIN to cancel.`), link: '/pharmacy/sales' });
    }
    for (const [who, xs] of Object.entries(by(ev.filter((e) => e.kind === 'discount'), (e) => e.by))) {
        if (xs.length >= LEAK_RULES.discountTimes)
            out.push({ key: `disc_${who}`, rows: proof(xs), tone: 'amber', who, amount: sum(xs, (x) => x.amount), title: lx(`${who} বারবার সর্বোচ্চ ছাড় দিচ্ছেন`, `${who} often gives the maximum discount`), text: lx(`৩০ দিনে ${xs.length} বার সীমার কাছাকাছি ছাড়, মোট ${tk(sum(xs, (x) => x.amount))}। কাস্টমার নিয়মিত হলে কাস্টমারের নিজের ছাড় সেট করুন।`, `${xs.length} near-limit discounts in 30 days, total ${tk(sum(xs, (x) => x.amount))}. For regulars, set the customer's own discount.`), link: '/pharmacy/staff' });
    }
    for (const [who, xs] of Object.entries(by(ev.filter((e) => e.kind === 'no_rx'), (e) => e.by))) {
        const abx = xs.filter((x) => x.antibiotic);
        if (abx.length || xs.length >= LEAK_RULES.noRxTimes)
            out.push({ key: `norx_${who}`, rows: proof(xs).map((r) => ({ ...r, note: [med(r.medicineId)?.brand, r.note].filter(Boolean).join(' · ') })), tone: abx.length ? 'red' : 'amber', pri: abx.length ? 1 : 0, who, amount: 0, title: `${who} প্রেসক্রিপশন ছাড়া প্রেসক্রিপশনের ওষুধ দিচ্ছেন`, text: `৩০ দিনে ${xs.length} বার${abx.length ? ` — এর মধ্যে ${abx.length}টা অ্যান্টিবায়োটিক (আইনে প্রেসক্রিপশন লাগে)` : ''}। দরকার হলে সেটিং → POS থেকে "প্রেসক্রিপশন ছাড়া বিক্রি" বন্ধ করুন।`, link: '/pharmacy/registers' });
    }
    for (const [id, xs] of Object.entries(by(ev.filter((e) => e.kind === 'count_short'), (e) => e.medicineId))) {
        const m = med(Number(id));
        if (!m || xs.length < LEAK_RULES.countShortTimes) continue;
        const qty = sum(xs, (x) => x.baseQty);
        out.push({ key: `count_${id}`, rows: proof(xs).map((r) => ({ ...r, note: `${m.brand} · ${r.note}` })), tone: m.controlled ? 'red' : 'amber', who: null, amount: qty * (m.cost || 0), title: `${m.brand} গোনায় বারবার কম`, text: `${xs.length} বার গোনায় মোট ${qty}টা কম${m.controlled ? ' — নিয়ন্ত্রিত ওষুধ, তালাবদ্ধ তাকে রাখুন আর রেজিস্টার মিলিয়ে দেখুন' : ''}।`, link: '/pharmacy/stock-count' });
    }
    for (const [who, xs] of Object.entries(by(ev.filter((e) => e.kind === 'cash_return'), (e) => e.by))) {
        if (xs.length >= LEAK_RULES.cashReturnTimes)
            out.push({ key: `cret_${who}`, rows: proof(xs), tone: 'amber', who, amount: sum(xs, (x) => x.amount), title: `${who} বারবার ফেরত নিয়ে ক্যাশে টাকা দিচ্ছেন`, text: `৩০ দিনে ${xs.length} বার, মোট ${tk(sum(xs, (x) => x.amount))}। ফেরতের মাল তাকে ফিরেছে কিনা আর কাস্টমার সত্যি এসেছিলেন কিনা মিলিয়ে দেখুন।`, link: '/pharmacy/returns' });
    }
    for (const [who, xs] of Object.entries(by(ev.filter((e) => e.kind === 'due_no_phone'), (e) => e.by))) {
        if (xs.length >= LEAK_RULES.dueNoPhoneTimes)
            out.push({ key: `dnp_${who}`, rows: proof(xs), tone: 'amber', who, amount: sum(xs, (x) => x.amount), title: `${who} ফোন নম্বর ছাড়া কাস্টমারের নামে বাকি লিখছেন`, text: `৩০ দিনে ${xs.length}টা বিল, মোট ${tk(sum(xs, (x) => x.amount))}। নাম মিলিয়ে দেখুন — বাকিতে ফোন নম্বর বাধ্যতামূলক করতে পারেন।`, link: '/pharmacy/customers' });
    }
    // Legal issues first (antibiotic without prescription), then red, then most money.
    return out.sort((a, b) => (b.pri || 0) - (a.pri || 0) || (a.tone === 'red' ? 0 : 1) - (b.tone === 'red' ? 0 : 1) || b.amount - a.amount);
}
