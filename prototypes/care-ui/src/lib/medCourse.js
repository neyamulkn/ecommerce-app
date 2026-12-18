// "ওষুধের হিসাব" — one row per prescription line (owner 2026-11-18: doctor → pharmacy → patient → supplier in one loop).
// Three separate facts, never mixed (bought ≠ taken ≠ better):
//   prescribed — the doctor's line (days, total qty)                       ← prescriptions.items
//   bought     — what was actually sold / bought, where, when              ← rx.dispenseLog (any pharmacy on the app)
//                                                                            + pat_purchases (patient: "অন্য দোকান থেকে কিনেছি")
//   taken      — what the patient / family marked (taken · skipped+reason · missed); not marked = "জানা নেই", never "missed"
// From these: how many days the bought medicine covers, run-out date, and the state of the line.
// The newest prescription wins for the same patient + medicine (an older line of the same medicine is "superseded").
// Used by: patient (days left, one-tap refill), doctor (FollowUpBrief), pharmacy (refill list — only its own customers),
// pharmacy demand (next 14 days), supplier (totals only — no patient, no shop name unless the shop shares).
// Real build: GET /patients/{id}/medicine-courses · GET /pharmacy/refills · GET /pharmacy/demand/courses?days=14 —
// one SQL view over prescription_items + prescription_dispenses + patient_purchases + dose_logs.

import { shopOf } from './shop';

const DAY = 864e5;
const ENDING = 3; // days before run-out: "শেষ হতে চলেছে"
const baseOf = (med, unit) => med?.pack?.find((p) => p.unit === unit)?.base ?? 1;
const day0 = (d) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
};

/** Is this line a long / repeat treatment (refill makes sense after it runs out)? */
export const isLongLine = (rx, it) => !!rx.refill || (it.days || 0) >= 28;

export const STATE_BN = {
    not_bought: 'কেনা হয়নি',
    running: 'চলছে',
    ending: 'শেষ হতে চলেছে',
    out: 'শেষ — আবার লাগবে',
    done: 'কোর্স শেষ',
    stopped: 'বন্ধ',
};

/**
 * @param st store state
 * @param opts.patientId only this patient · opts.patientIds only these · opts.pharmacyId only lines this shop may see
 *             (it sold them, or the patient shared the Rx with it) · opts.refillFor only lines whose patient chose this shop
 *             for the rest / next refill (the shop may remind — owner 2026-11-18: buying once ≠ buying here again)
 *             · opts.all include superseded / finished lines
 */
/** What was bought on one prescription line: sales on the Rx (any pharmacy on the app) + the patient's own "কিনেছি". */
function lineBuys(st, rx, idx, it, per) {
    const buys = [];
    (rx.dispenseLog || []).forEach((d) =>
        (d.lines || [])
            .filter((l) => l.medicineId === it.medicineId)
            .forEach((l) => buys.push({ at: d.at, base: l.base, where: d.by || 'ফার্মেসি', pharmacyId: d.pharmacyId || (d.by === 'Shifa Pharmacy' ? 'shifa' : null), saleId: d.saleId })),
    );
    (st.pat_purchases || [])
        .filter((p) => p.rxId === rx.id && p.idx === idx)
        .forEach((p) => buys.push({ at: p.at, base: (Number(p.qty) || 0) * per, where: p.where || 'অন্য দোকান', self: true }));
    return buys.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

/**
 * Same medicine on an earlier prescription → what should still be at home on the new one's first day (bought − used at
 * the old dose) counts on the new line (owner 2026-11-26: "৫টা ছিল, ১০টা কিনল = ১৫" — or run-out / refill dates are
 * wrong). The patient can correct it (pat_carry[rxId|idx] = base units, "হাতে আছে · বদলান"). Stopped = nothing carried.
 */
export function carryIn(st, rx, it, depth = 0) {
    if (depth > 3 || !rx.issuedAt) return 0;
    const meds = st.medicines || [];
    const older = (st.prescriptions || [])
        .filter((r) => r.patientId === rx.patientId && r.id !== rx.id && r.issuedAt && String(r.issuedAt) < String(rx.issuedAt) && ['issued', 'dispensed'].includes(r.status))
        .sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)));
    for (const o of older) {
        const idx = (o.items || []).findIndex((x) => x.medicineId === it.medicineId && x.days && x.qty && x.perDay !== 'SOS');
        if (idx < 0) continue;
        const oi = o.items[idx];
        if (oi.stoppedAt) return 0;
        const per = baseOf(meds.find((m) => m.id === oi.medicineId), oi.unit);
        const buys = lineBuys(st, o, idx, oi, per);
        const before = st.pat_carry?.[`${o.id}|${idx}`] ?? carryIn(st, o, oi, depth + 1);
        const got = buys.reduce((a, b) => a + b.base, 0) + before;
        if (!got) return 0;
        const from = day0(before ? o.issuedAt : buys[0].at);
        const used = Math.max(0, Math.round((day0(rx.issuedAt) - from) / DAY)) * ((oi.qty * per) / oi.days);
        return Math.max(0, Math.round(got - used));
    }
    return 0;
}

export function courseRows(st, { patientId, patientIds, pharmacyId, refillFor, all = false } = {}) {
    const meds = st.medicines || [];
    const today = day0(Date.now());
    const rxs = (st.prescriptions || [])
        .filter((r) => r.issuedAt && ['issued', 'dispensed'].includes(r.status))
        .filter((r) => (!patientId || r.patientId === patientId) && (!patientIds || patientIds.includes(r.patientId)))
        .sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)));
    const seen = new Set();
    const rows = [];
    for (const rx of rxs) {
        (rx.items || []).forEach((it, idx) => {
            const k = `${rx.patientId}|${it.medicineId}`;
            const superseded = seen.has(k);
            seen.add(k);
            if (it.perDay === 'SOS' || !it.days || !it.qty) return;
            if (it.stoppedAt && !all) return; // stopped ("বন্ধ") — no refill, no "শেষ হতে চলেছে", not on the doctor's list
            const med = meds.find((m) => m.id === it.medicineId);
            const per = baseOf(med, it.unit);
            const presBase = it.qty * per;
            const buys = lineBuys(st, rx, idx, it, per);
            // what was left from the earlier prescription of this medicine is at home on day one of this one
            const carry = superseded ? 0 : st.pat_carry?.[`${rx.id}|${idx}`] ?? carryIn(st, rx, it);
            if (carry > 0) buys.unshift({ at: rx.issuedAt, base: carry, where: 'আগের থেকে', carry: true });
            // the patient chose a pharmacy in the app ("ওষুধ কেনা", lib/carePlan.js) — that IS "take the next from here"
            // (owner 2026-11-26: the shop sees whom to get ready for). A medicine in a running monthly packet stays with
            // the packet (counted there, not twice).
            const plan = st.pat_carePlans?.[rx.patientId];
            const planShop = plan?.pharmacyId && !(st.pk_packets || []).some((p) => p.patientId === rx.patientId && ['active', 'requested'].includes(p.status) && (p.lines || []).some((l) => l.medicineId === it.medicineId)) ? plan.pharmacyId : null;
            if (pharmacyId && !buys.some((b) => b.pharmacyId === pharmacyId) && !(rx.access || []).some((a) => a.grantee === pharmacyId) && planShop !== pharmacyId) return;

            const boughtBase = buys.reduce((a, b) => a + b.base, 0);
            const perDayBase = presBase / it.days;
            const boughtDays = Math.floor(boughtBase / perDayBase);
            const start = buys[0] ? day0(buys[0].at) : null;
            const runOut = start ? new Date(start.getTime() + boughtDays * DAY) : null;
            const daysLeft = runOut ? Math.round((runOut - today) / DAY) : null;
            const courseEnd = new Date(day0(rx.issuedAt).getTime() + it.days * DAY);
            const long = isLongLine(rx, it);
            const leftToBuyDays = Math.max(0, it.days - boughtDays);
            const snoozeKey = `${rx.id}|${idx}`;
            // "হ্যাঁ, জানাবেন" for this line = ONE refill record (sales_refills with rxId + idx; owner: one record per concept).
            // It ends by itself when they buy this line somewhere else later.
            let refillWith = (st.sales_refills || []).find((x) => x.rxId === rx.id && x.idx === idx && x.status !== 'off') || null;
            if (refillWith && buys.some((b) => b.at > refillWith.at && (b.self || b.pharmacyId !== (refillWith.to || 'shifa')))) refillWith = null;
            if (!refillWith && planShop) refillWith = { to: planShop, at: plan.updatedAt, by: 'patient', via: 'plan', auto: plan.buy === 'auto' };
            if (refillFor && (refillWith?.to || 'shifa') !== refillFor) return;
            if (refillFor && !refillWith) return;
            const snoozedUntil = st.pat_refillSnooze?.[snoozeKey];
            const snoozed = !!snoozedUntil && new Date(snoozedUntil) > new Date();

            let state;
            if (!buys.length) state = courseEnd < today && !long ? 'done' : 'not_bought';
            else if (daysLeft > ENDING) state = 'running';
            else if (daysLeft >= 0) state = leftToBuyDays > 0 || long ? 'ending' : 'running';
            else state = leftToBuyDays > 0 || long ? 'out' : 'done';
            if (it.stoppedAt) state = 'stopped'; // only reached with opts.all (the Rx's own history list)
            if (!all && (superseded || state === 'done')) return;

            // taken — only what someone marked; the rest is "জানা নেই" (never counted as missed)
            const taken = { taken: 0, skipped: 0, missed: 0, reasons: {}, unknown: 0, expected: 0 };
            const until = runOut && runOut < today ? runOut : today;
            const from = start || day0(rx.issuedAt);
            const elapsed = Math.max(0, Math.round((until - from) / DAY));
            taken.expected = Math.min(elapsed, boughtDays || elapsed) * (it.schedule?.length || 0);
            Object.entries(st.pat_doseLog || {}).forEach(([key, v]) => {
                const [rid, i] = key.split('|');
                if (rid !== rx.id || Number(i) !== idx) return;
                if (v.status === 'taken') taken.taken += 1;
                else if (v.status === 'missed') taken.missed += 1;
                else if (v.status === 'skipped') {
                    taken.skipped += 1;
                    if (v.reason) taken.reasons[v.reason] = (taken.reasons[v.reason] || 0) + 1;
                }
            });
            taken.unknown = Math.max(0, taken.expected - taken.taken - taken.skipped - taken.missed);

            rows.push({
                key: snoozeKey, rx, idx, item: it, med, name: it.name || med?.brand || 'ওষুধ', patientId: rx.patientId, doctorId: rx.doctorId,
                per, presBase, perDayBase, prescribedDays: it.days, buys, boughtBase, boughtDays, leftToBuyDays, carry,
                start, runOut, daysLeft, courseEnd, long, state, superseded, snoozed, snoozedUntil, taken,
                stillHas: snoozed, // the patient said "এখনো আছে"
                refillWith, // the refill record (sales_refills row) or null — no "হ্যাঁ"
                // the app asks / orders by itself for a "ওষুধ কেনা" patient — the shop sends nothing (no SMS cost)
                told: refillWith?.via === 'plan' || (!!refillWith?.sentAt && (!buys.length || refillWith.sentAt > buys[buys.length - 1].at)), // told for this run-out
                needsMore: !it.stoppedAt && (leftToBuyDays > 0 || long), // there is a "rest" or a next refill at all
            });
        });
    }
    return rows;
}

/**
 * The ONE refill record — sales_refills: { id, at, to: shopId, by: counter|patient, status: scheduled|sent|off, sentAt?,
 * name, phone, medicineId, invoiceId?, customerId?,  — with an app prescription: rxId, idx, patientId (run-out comes from
 * the prescription's "ওষুধের হিসাব"); without one (paper / spoken / no app): daysSupply, remindOn = run-out − 2, qty, perDay }.
 * counterRows = the records WITHOUT an app prescription, shaped like courseRows (one list, one demand, one patient card).
 */
export function counterRows(st, { phones } = {}) {
    const today = day0(Date.now());
    const dg = (s) => String(s || '').replace(/\D/g, '');
    return (st.sales_refills || [])
        .filter((r) => r.status !== 'off' && !r.rxId && (!phones || phones.includes(dg(r.phone))))
        .map((r) => {
            const med = (st.medicines || []).find((m) => m.id === r.medicineId);
            const runOut = new Date(day0(r.remindOn).getTime() + 2 * DAY);
            const daysLeft = Math.round((runOut - today) / DAY);
            const sale = (st.sales || []).find((s) => s.id === r.invoiceId);
            const base = r.qty || (sale?.lines || []).filter((l) => l.medicineId === r.medicineId).reduce((a, l) => a + (l.baseQty || 0), 0) || r.daysSupply || 30;
            const snoozedUntil = st.pat_refillSnooze?.[`RF:${r.id}`];
            return {
                key: `RF:${r.id}`, src: 'counter', ref: r, item: { medicineId: r.medicineId }, med, name: med?.brand || 'ওষুধ',
                who: r.name && r.name !== 'Walk-in' ? r.name : r.phone, phone: r.phone, patientId: `ph:${dg(r.phone)}`, boughtDays: r.daysSupply, buys: [{ at: r.at, where: shopOf(st)?.name || 'ফার্মেসি' }], perDayBase: base / (r.daysSupply || 30),
                runOut, daysLeft, courseEnd: runOut, long: true, needsMore: true,
                state: daysLeft > ENDING ? 'running' : daysLeft >= 0 ? 'ending' : 'out',
                snoozed: !!snoozedUntil && new Date(snoozedUntil) > new Date(),
                refillWith: r, told: r.status === 'sent',
            };
        });
}

/** "নিয়মিত খাওয়ার ওষুধ" — the medicine's own tick (set when added / edited) wins; else its category's (Admin). */
export function isRegularMed(st, med) {
    if (!med || med.nonMedicine) return false;
    if (typeof med.regular === 'boolean') return med.regular;
    return !!(st.adm_categories || []).find((c) => c.name === med.category && c.active !== false)?.regular;
}

/**
 * Refill notices due now for a shop (both kinds), not yet told for this run-out. text + whether the patient is on the app.
 * Used by the daily job (ui/AutoRunner.jsx): app → free notice by itself; no app → SMS only if the shop allows it.
 */
export function refillNoticesDue(st, { appOf, shopName }) {
    const shop = st.ses_emptyShop ? 'new-shop' : 'shifa';
    const dg = (s) => String(s || '').replace(/\D/g, '');
    return refillDue([...courseRows(st, { pharmacyId: shop, refillFor: shop }), ...counterRows(st)]).filter((r) => !r.told).map((r) => {
        const p = r.src === 'counter' ? null : (st.patients || []).find((x) => x.id === r.patientId);
        const who = r.src === 'counter' ? r.who : p?.name;
        const app = appOf(r, p);
        const phone = dg(app?.phone || p?.phone || r.phone);
        const text = `${who}-এর ${r.med?.brand || r.name} ${r.daysLeft < 0 ? 'শেষ হয়ে গেছে' : r.daysLeft === 0 ? 'আজ শেষ হবে' : `${String(r.daysLeft).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])} দিনে শেষ হবে`} — ${shopName} থেকে আবার নিতে পারেন, বাসায়ও পৌঁছে দেওয়া যায়।${app ? '' : ' বন্ধ করতে STOP লিখুন।'}`;
        return { r, who, app, phone, text };
    });
}

/** Rows that need a refill now (ending / out, not snoozed by the patient). */
export const refillDue = (rows) => rows.filter((r) => (r.state === 'ending' || r.state === 'out') && !r.snoozed);
/** Patients who chose this pharmacy in the app, running out within 7 days — the shop gets the medicine ready early. */
export const planSoon = (rows, days = 7) => rows.filter((r) => r.refillWith?.via === 'plan' && r.state === 'running' && !r.snoozed && r.daysLeft != null && r.daysLeft <= days);

/** One short Bangla line about a row — the same words everywhere. */
export function courseLine(r, bn = (n) => String(n)) {
    if (r.state === 'stopped') return `ডাক্তার বন্ধ করেছেন — আর খেতে হবে না`;
    if (r.state === 'not_bought') return `${bn(r.prescribedDays)} দিনের দেওয়া — এখনো কেনা হয়নি`;
    const bought = `${bn(r.boughtDays)} দিনের কেনা${r.leftToBuyDays ? ` (ডাক্তার দিয়েছেন ${bn(r.prescribedDays)} দিনের)` : ''}`;
    if (r.state === 'out') return `${bought} — ${bn(-r.daysLeft)} দিন আগে শেষ`;
    if (r.daysLeft === 0) return `${bought} — আজ শেষ`;
    return `${bought} — আর ${bn(r.daysLeft)} দিন চলবে`;
}

/**
 * Expected need from ongoing treatments, next `days` days, per medicine (for the pharmacy's stock and — as totals only —
 * the supplier). A line adds its daily amount from its run-out day (refill) or from today if not bought yet, for as long
 * as the treatment lasts (long treatments: the whole window).
 */
export function courseDemand(rows, days = 14) {
    const today = day0(Date.now());
    const byMed = {};
    rows.forEach((r) => {
        if (r.state === 'done' || r.snoozed) return;
        const from = r.state === 'not_bought' ? 0 : Math.max(0, r.daysLeft ?? 0);
        const lastNeeded = r.long ? days : Math.min(days, Math.round((r.courseEnd - today) / DAY));
        if (lastNeeded <= from) return;
        const m = (byMed[r.item.medicineId] ||= { medicineId: r.item.medicineId, name: r.med?.brand || r.name, med: r.med, perDay: Array(days).fill(0), patients: new Set(), total: 0 });
        for (let d = from; d < lastNeeded; d++) m.perDay[d] += r.perDayBase;
        m.patients.add(r.patientId);
    });
    return Object.values(byMed)
        .map((m) => ({ ...m, perDay: m.perDay.map((x) => Math.ceil(x)), total: Math.ceil(m.perDay.reduce((a, b) => a + b, 0)), patients: m.patients.size }))
        .filter((m) => m.total > 0)
        .sort((a, b) => b.total - a.total);
}
