import { lx } from '../../../lib/format';
// Demand plan — which medicine sells fast, which is slow, and what the coming month will ask for.
//
// 1. Speed (বিক্রির গতি): daily sale = the same weighted average the auto reorder uses (F_engine.demand:
//    0.6 × last 7 days + 0.4 × last 28 days, in base units). Classes by money sold per day (ABC):
//    top medicines making ~70% of sale value = "বেশি বিক্রি", next ~20% = "মাঝারি", rest = "কম বিক্রি",
//    no sale in 28 days = "বিক্রি নেই". Days left = stock ÷ daily sale.
// 2. Fast seller running out: a "বেশি বিক্রি" medicine whose stock lasts ≤ delivery days + safety days + 2 → bell alert.
//    (The auto reorder already orders it; this makes sure the owner SEES it, because these are the ones that lose customers.)
// 3. Season (মৌসুম): from the sales history, the average daily sale of each medicine in each calendar month (all past
//    years). If next month's average is ≥ 25% above this month's (same history), today's pace is lifted by that %, it is flagged in the last 20 days of this
//    month with the extra quantity to keep: (next month daily − now daily) × days in next month, in the buying unit.
//    Reason text comes from the medicine's category (জ্বর / ডেঙ্গু, এলার্জি / শীত …). Recent sales lag at a season start —
//    this is what fills the gap. One tap: tick → "আগাম অর্ডার দিন" → one order per supplier.
//
// Demo: F_engine.history() has 760 days with real-looking seasons (monsoon fever Jul–Sep, winter allergy Dec–Apr).
// Real build: nightly job `DemandPlan` per tenant + outlet over sale_lines (see docs/pharmacy/automation.md §demand plan).

import { demand, history, stockInfo } from '../F_engine';
import { supplierFor, leadDaysOf, SAFETY_DAYS } from './reorder';
import { stockOutlet } from '../../../lib/outlets';

export const SPEED_BN = {
    fast: { bn: 'বেশি বিক্রি', tone: 'green' },
    mid: { bn: 'মাঝারি', tone: 'slate' },
    slow: { bn: 'কম বিক্রি', tone: 'amber' },
    none: { bn: 'বিক্রি নেই', tone: 'red' },
};
const MONTH_BN = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthBn = (m) => lx(MONTH_BN[((m % 12) + 12) % 12], MONTH_EN[((m % 12) + 12) % 12]);
// Reason by category, only in the months it is true (0 = Jan). Otherwise the plain fact from history.
const WHY = [
    { cats: ['Pain & Fever'], months: [5, 6, 7, 8, 9], bn: 'জ্বর / ডেঙ্গুর মৌসুম' },
    { cats: ['Allergy'], months: [10, 11, 0, 1, 2, 3], bn: 'এলার্জি / শীতের মৌসুম' },
    { cats: ['Respiratory'], months: [10, 11, 0, 1, 2], bn: 'শ্বাসকষ্ট / ঠান্ডার মৌসুম' },
    { cats: ['Vitamin'], months: [10, 11, 0, 1], bn: 'শীতে ঠান্ডা-কাশি, ভিটামিন বেশি চলে' },
    { cats: ['Gastro'], months: [3, 4, 5, 6, 7], bn: 'গরমে পেটের অসুখ' },
];
const whyOf = (cat, month) => WHY.find((w) => w.cats.includes(cat) && w.months.includes(month))?.bn || 'গত বছরগুলোতে এই মাসে বেশি বিক্রি হয়েছে';

/** [{ m, daily, valuePerDay, qty, daysLeft, cls, lead }] sorted by money sold per day. */
export function salesSpeed(st) {
    const dem = demand(st);
    const info = new Map(stockInfo(st).map((x) => [x.m.id, x]));
    const rows = (st.medicines || [])
        .filter((m) => !m.nonMedicine || (dem[m.id]?.daily || 0) > 0)
        .map((m) => {
            const daily = dem[m.id]?.daily || 0;
            const qty = info.get(m.id)?.qty || 0;
            return { m, daily, valuePerDay: daily * (m.mrp || m.cost || 0), qty, daysLeft: daily > 0 ? qty / daily : Infinity, lead: leadDaysOf(supplierFor(st, m)) };
        })
        .sort((a, b) => b.valuePerDay - a.valuePerDay);
    const total = rows.reduce((a, r) => a + r.valuePerDay, 0) || 1;
    let run = 0;
    for (const r of rows) {
        if (r.daily <= 0) {
            r.cls = 'none';
            continue;
        }
        run += r.valuePerDay;
        r.cls = run - r.valuePerDay < total * 0.7 ? 'fast' : run - r.valuePerDay < total * 0.9 ? 'mid' : 'slow';
    }
    return rows;
}

/** Fast sellers that will run out before the next delivery (+ safety + 2 days). */
export const fastRunningOut = (st) => salesSpeed(st).filter((r) => r.cls === 'fast' && r.daysLeft <= r.lead + SAFETY_DAYS + 2);

/**
 * Next month's season lift. { month, daysToStart, show, items: [{ m, nowDaily, nextDaily, upPct, extraBase, unit, boxes, why, supplier }] }
 * `show` = within the last 20 days of this month (time to stock up before the rush).
 */
export function seasonOutlook(st, { minLift = 0.25 } = {}) {
    const now = new Date();
    const next = (now.getMonth() + 1) % 12;
    const firstOfNext = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const daysToStart = Math.ceil((firstOfNext - now) / 864e5);
    const daysInNext = new Date(firstOfNext.getFullYear(), firstOfNext.getMonth() + 1, 0).getDate();
    const H = history(st);
    // per medicine: base units sold in each calendar month (all years), and how many days of that month we saw
    const sold = {};
    const seen = Array(12).fill(0);
    const seenKey = new Set();
    const here = stockOutlet(st);
    for (const row of H.days) {
        if (row.outletId !== here) continue;
        const mon = Number(row.date.slice(5, 7)) - 1;
        if (!seenKey.has(row.date)) {
            seenKey.add(row.date);
            seen[mon]++;
        }
        for (const l of row.lines) ((sold[l.medicineId] ||= Array(12).fill(0))[mon] += l.qty);
    }
    const dem = demand(st);
    const cur = now.getMonth();
    const items = [];
    for (const m of st.medicines || []) {
        const nowDaily = dem[m.id]?.daily || 0;
        const hist = sold[m.id];
        if (!hist || !seen[next] || !seen[cur] || nowDaily <= 0) continue;
        // The season shape comes from history alone (next month vs this month in past years); it is then applied to
        // today's pace — so a shop that sells more or less than last year still gets the right extra quantity.
        const curHist = hist[cur] / seen[cur];
        if (curHist <= 0) continue;
        const lift = hist[next] / seen[next] / curHist - 1;
        if (lift < minLift) continue;
        const nextDaily = nowDaily * (1 + lift);
        const extraBase = Math.max(0, (nextDaily - nowDaily) * daysInNext);
        const unit = m.pack[0];
        items.push({ m, nowDaily, nextDaily, upPct: Math.round(lift * 100), extraBase, unit: unit.unit, boxes: Math.max(1, Math.ceil(extraBase / unit.base)), why: whyOf(m.category, next), supplier: supplierFor(st, m) });
    }
    // Already ordered for this season (an open PO marked as the season order, or any open PO line for it) → no more nagging.
    const seasonNote = `${monthBn(next)}-এর মৌসুমের আগাম অর্ডার`;
    const open = (st.purchaseOrders || []).filter((p) => p.pharmacyId === 'shifa' && ['ordered', 'proposed', 'accepted', 'dispatched'].includes(p.status));
    for (const it of items) it.ordered = open.some((p) => p.note === seasonNote && (p.lines || []).some((l) => l.medicineId === it.m.id));
    items.sort((a, b) => Number(a.ordered) - Number(b.ordered) || b.upPct - a.upPct);
    const todo = items.filter((x) => !x.ordered);
    return { month: next, daysToStart, show: daysToStart <= 20 && todo.length > 0, items, todo, seasonNote };
}
