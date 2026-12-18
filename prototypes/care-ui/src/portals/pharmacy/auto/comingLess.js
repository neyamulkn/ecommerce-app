// আসা কমেছে — who used to come regularly and now comes less, or not at all. ONE calculation for the Customers tab,
// বিক্রির হিসাব → কাস্টমার and the weekly bell line. Facts from visits only; the shop decides what to do.
//
// Visits = sample older visits (cw_visits) + every bill with that customer (sales.customerId, all outlets).
// Regular = 4+ visits in the last 180 days. Usual gap = median days between visits.
//   late    ("দেরি হচ্ছে")       — days since last visit ≥ 1.6 × usual gap and ≥ usual gap + 7
//   stopped ("আর আসছেন না")   — ≥ 3 × usual gap and ≥ usual gap + 21
// Anyone on the refill list (their medicine is due → that list already reminds) is left out, so nobody is in two lists.
// cw_marks: called / later hide for 14 / 30 days; other_shop / moved / no_need hide until a newer visit.
// Real build: nightly job → customer_visit_stats (last_visit_at, usual_gap_days, visits_180d, avg_month_spend).

import { allOf } from '../../../lib/outlets';
import { refillDue, courseRows, counterRows } from '../../../lib/medCourse';
import { shopIdOf } from '../../../lib/shop';

/** Phones on the refill list right now (same list as Customers → রিফিল আসছে). */
export function refillPhonesOf(st) {
    const shop = shopIdOf(st);
    return new Set(refillDue([...courseRows(st, { pharmacyId: shop, refillFor: shop }), ...counterRows(st)]).map((r) => String(r.phone || '').replace(/\D/g, '')).filter(Boolean));
}

const DAY = 864e5;
export const RULES = { minVisits: 4, windowDays: 180, lateX: 1.6, lateMin: 7, stoppedX: 3, stoppedMin: 21, calledDays: 14, laterDays: 30 };
const digits = (s) => String(s || '').replace(/\D/g, '');
const median = (xs) => {
    const a = [...xs].sort((x, y) => x - y);
    return a.length ? a[Math.floor(a.length / 2)] : 0;
};

/** All visits per customer: [{ at, amount, meds }] newest first. */
export function visitsOf(st) {
    const by = {};
    for (const v of st.cw_visits || []) (by[v.customerId] ||= []).push({ at: v.at, amount: v.amount || 0, meds: v.meds || [] });
    for (const x of allOf(st, 'sales')) {
        if (x.voided || !x.customerId) continue;
        (by[x.customerId] ||= []).push({ at: x.at, amount: x.total || 0, meds: (x.lines || []).map((l) => l.medicineId) });
    }
    for (const k of Object.keys(by)) by[k].sort((a, b) => b.at.localeCompare(a.at));
    return by;
}

/**
 * The list, most money first. Each: { c, status: 'late'|'stopped', daysSince, gap, visits, monthSpend, before, now, meds:[names], last, mark? }
 * opts.skipPhones: phones already on the refill list (worked out here when not given).
 */
export function comingLess(st, { skipPhones = refillPhonesOf(st), includeMarked = false } = {}) {
    const now = Date.now();
    const all = visitsOf(st);
    const meds = st.medicines || [];
    const out = [];
    for (const c of st.customers || []) {
        if (!c || c.id === 0) continue;
        const vs = (all[c.id] || []).filter((v) => now - new Date(v.at).getTime() <= RULES.windowDays * DAY);
        if (vs.length < RULES.minVisits) continue;
        if (digits(c.phone) && skipPhones.has(digits(c.phone))) continue;
        const times = vs.map((v) => new Date(v.at).getTime());
        const gaps = times.slice(0, -1).map((t, i) => (t - times[i + 1]) / DAY);
        const gap = Math.max(1, Math.round(median(gaps)));
        const daysSince = Math.floor((now - times[0]) / DAY);
        const stopped = daysSince >= Math.max(RULES.stoppedX * gap, gap + RULES.stoppedMin);
        const late = daysSince >= Math.max(RULES.lateX * gap, gap + RULES.lateMin);
        // "coming less" also when they still come but much less often: last 60 days vs the 120 before
        const recent = vs.filter((v) => now - new Date(v.at).getTime() <= 60 * DAY).length;
        const earlier = vs.length - recent;
        const before = earlier / 4; // visits per 30 days in the 120 days before
        const nowRate = recent / 2;
        const slower = earlier >= 4 && nowRate <= before * 0.5;
        if (!stopped && !late && !slower) continue;
        const mark = (st.cw_marks || {})[c.id];
        if (mark && !includeMarked) {
            const since = (now - new Date(mark.at).getTime()) / DAY;
            const newer = new Date(vs[0].at) > new Date(mark.at);
            if (mark.status === 'called' && since < RULES.calledDays) continue;
            if (mark.status === 'later' && since < RULES.laterDays) continue;
            if (['other_shop', 'moved', 'no_need'].includes(mark.status) && !newer) continue;
        }
        const spentEarlier = vs.filter((v) => now - new Date(v.at).getTime() > 60 * DAY).reduce((a, v) => a + v.amount, 0);
        const count = {};
        for (const v of vs) for (const id of v.meds) count[id] = (count[id] || 0) + 1;
        const top = Object.entries(count)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([id]) => meds.find((m) => m.id === Number(id))?.brand)
            .filter(Boolean);
        out.push({
            c, mark,
            status: stopped ? 'stopped' : late ? 'late' : 'slower',
            daysSince, gap, visits: vs.length,
            before: Math.round(before * 10) / 10, now: Math.round(nowRate * 10) / 10,
            monthSpend: Math.round(earlier ? spentEarlier / 4 : vs.reduce((a, v) => a + v.amount, 0) / 6),
            meds: top, last: vs[0],
        });
    }
    const rank = { stopped: 0, late: 1, slower: 2 };
    return out.sort((a, b) => rank[a.status] - rank[b.status] || b.monthSpend - a.monthSpend);
}

export const STATUS_BN = { stopped: 'আর আসছেন না', late: 'দেরি হচ্ছে', slower: 'আসা কমেছে' };
export const MARK_BN = { called: 'ফোন করেছি', later: 'পরে দেখব', other_shop: 'অন্য দোকানে যান', moved: 'এলাকা ছেড়েছেন', no_need: 'আর ওষুধ লাগে না' };

/** Plain line: "আগে প্রতি ~৭ দিনে আসতেন · শেষ এসেছেন ২৪ দিন আগে" (numbers returned raw; page formats digits). */
export const smsText = (c, shopName) => `আসসালামু আলাইকুম ${c.name}, অনেকদিন দেখা হয়নি। নিয়মিত ওষুধ লাগলে ফোন দিন — রেডি রাখব, দরকারে বাসায় পৌঁছে দেব। — ${shopName}`;
