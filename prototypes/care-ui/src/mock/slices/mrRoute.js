// MR-এর ভিজিটের লিস্ট — the day before / the morning of a route day the MR's phone already shows, shop by shop,
// what each shop will need, so the visit is a 1-minute order instead of "আপনার কী লাগবে?" at the counter.
//   Route plan  sup_routePlan[mrId][weekday 0-6] = areas — set once by the owner (Friday usually off).
//   Shops of a day = shops in those areas, plus any shop marked "কাল ভিজিট" (supplierOutletBook.nextVisit = that date).
//   What a shop needs (one line per medicine, first reason wins, only medicines in my catalog):
//     1 স্টক কমেছে   — the shop's own restock signal for me (shop on the app: mock/slices/restock.js)
//     2 দোকান চেয়েছে — an open request the shop sent to suppliers (Demand Feed)
//     3 সাধারণত এখন নেয় — buying habit: it bought this medicine ≥2 times; days since the last order ≥ its usual gap
//                         (from my orders + past memos). Works for shops NOT on the app too — the main case in the field.
//   Plus money: the shop's due (বাকি), shown so the MR collects on the same visit.
//   Actions: "দোকানকে আগে জানান" (app shop → an offer card it only accepts; other shop → SMS "কাল আসছি, এগুলো লাগবে?"),
//            "অর্ডার নিন" (the MR's order book, lines filled), "ভিজিট হলো" (visit log).
// Real build: docs/backend/changes-2026-11-16.md §12.

import { supplierUser as ME } from '../trade';
import { digits, fmtQty, unitBase, lx } from '../../lib/format';
import { OUR_OUTLET } from '../supplierSync';
import { restockRows, rsSettingsOf } from './restock';
import { inProgress, progressTextSupplier } from './orderDeal';
import { demand } from '../../portals/pharmacy/F_engine';

const SAFETY_DAYS = 3; // what should still be on the shelf when the next visit comes

const DAY = 864e5;
const now = () => new Date().toISOString();
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();
// WEEKDAY_BN stays Bangla — callers glue "বার" onto it ("সোমবার"). Screens: weekdayName(i) / WEEKDAY_EN.
export const WEEKDAY_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'];
export const WEEKDAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Full weekday name in the app language: "সোমবার" / "Monday". */
export const weekdayName = (i) => lx(`${WEEKDAY_BN[i]}বার`, WEEKDAY_EN[i]);
export const dateKey = (d) => {
    const x = new Date(d);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const days = (iso) => Math.floor((Date.now() - new Date(iso)) / DAY);

/** Every past order of a shop from me: my POs to it (app shop = pharmacy 'shifa') + memos to shops not on the app. */
export function historyOf(st, outlet) {
    const pos = (st.purchaseOrders || []).filter((p) => p.supplierId === ME && p.status !== 'cancelled' && (outlet.id === OUR_OUTLET ? p.pharmacyId === 'shifa' : p.outletId === outlet.id));
    const memos = (st.sup_pastMemos || []).filter((m) => m.outletId === outlet.id);
    return [...pos, ...memos].map((x) => ({ at: x.at, lines: x.lines || [] }));
}

/**
 * অর্ডার কমেছে — shops that used to order regularly from me and now don't (the supplier's version of the pharmacy's
 * "আসা কমেছে", same thresholds). Order days = my POs + memos + invoices not from a PO, one per day.
 * Regular = 3+ order days. Usual gap = median days between them.
 *   late    ("দেরি হচ্ছে")      — days since last order ≥ 1.6 × usual gap and ≥ usual gap + 5
 *   stopped ("অর্ডার বন্ধ মনে হচ্ছে") — ≥ 3 × usual gap
 * Facts only — the owner / MR decides (call, visit, ask why). Real build: nightly per supplier over sales_invoices.
 * → [{ outlet, gap, since, last, orders, state }] worst first.
 */
export function orderingLess(st, shops) {
    const out = [];
    for (const o of shops || st.supplierOutletBook || []) {
        const r = rhythmOf(st, o);
        if (r?.state) out.push({ outlet: o, ...r });
    }
    return out.sort((a, b) => b.since / b.gap - a.since / a.gap);
}

/**
 * One shop's ordering rhythm — the ONE calculation behind both "অর্ডার কমেছে" (above) and "আজ অর্ডারের দিন" (below).
 * null when the shop is not regular yet (< 3 order days). weekday = the day it orders on (≥ 60% of its order days
 * fall on it, else null).
 */
function rhythmOf(st, o) {
    const inv = (st.sup_invoices || []).filter((i) => i.outletId === o.id && !i.poId).map((i) => ({ at: i.at }));
    const dayKeys = [...new Set([...historyOf(st, o), ...inv].map((x) => dateKey(x.at)))].sort();
    if (dayKeys.length < 3) return null;
    const gaps = dayKeys.slice(1).map((k, i) => Math.round((new Date(`${k}T12:00:00`) - new Date(`${dayKeys[i]}T12:00:00`)) / DAY)).sort((a, b) => a - b);
    const gap = Math.max(1, gaps[Math.floor(gaps.length / 2)]);
    const last = dayKeys[dayKeys.length - 1];
    const since = days(`${last}T12:00:00`);
    const state = since >= 3 * gap ? 'stopped' : since >= 1.6 * gap && since >= gap + 5 ? 'late' : null;
    const wd = {};
    for (const k of dayKeys) wd[new Date(`${k}T12:00:00`).getDay()] = (wd[new Date(`${k}T12:00:00`).getDay()] || 0) + 1;
    const [topDay, topN] = Object.entries(wd).sort((a, b) => b[1] - a[1])[0];
    return { gap, since, last, orders: dayKeys.length, state, weekday: topN / dayKeys.length >= 0.6 ? Number(topDay) : null };
}

/**
 * আজ অর্ডারের দিন — a regular shop whose order should come today and has not (yet). Not the same job as
 * "অর্ডার কমেছে": that one is weeks late (go and ask why); this one is today (call / WhatsApp before it orders from
 * someone else, "আগের মতো" ready). Due today when it orders on a fixed weekday and today is that day, or its usual
 * gap has just passed (since ≥ gap) — and it is not already "late" / "stopped", and nothing came today (since > 0).
 * Real build: same nightly rhythm job as orderingLess; GET /supplier/outlets/order-due-today.
 * → [{ outlet, gap, since, last, weekday, why: 'weekday' | 'gap' }] longest wait first.
 */
export function orderDueToday(st, shops) {
    const today = new Date().getDay();
    const out = [];
    for (const o of shops || st.supplierOutletBook || []) {
        const r = rhythmOf(st, o);
        if (!r || r.state || r.since < 1) continue;
        const why = r.weekday != null ? (r.weekday === today && r.since >= 2 ? 'weekday' : null) : r.since >= r.gap ? 'gap' : null;
        if (why) out.push({ outlet: o, ...r, why });
    }
    return out.sort((a, b) => b.since / b.gap - a.since / a.gap);
}
// LESS_BN stays Bangla (lib/ai/supplierAnswers.js builds a Bangla AI answer with it); English twin for screens.
export const LESS_BN = { late: 'দেরি হচ্ছে', stopped: 'অর্ডার বন্ধ মনে হচ্ছে' };
export const LESS_EN = { late: 'Running late', stopped: 'Seems to have stopped ordering' };

/** Medicines this shop buys again and again, and whether one is due now. → [{ medicineId, unit, qty, gap, since, due }] */
export function habitsOf(st, outlet) {
    const byMed = {};
    for (const o of historyOf(st, outlet)) for (const l of o.lines) (byMed[l.medicineId] ||= []).push({ at: o.at, qty: l.qty, unit: l.unit });
    return Object.entries(byMed)
        .map(([id, rows]) => {
            const r = rows.sort((a, b) => String(a.at).localeCompare(String(b.at)));
            if (r.length < 2) return null;
            const gaps = r.slice(1).map((x, i) => (new Date(x.at) - new Date(r[i].at)) / DAY);
            const gap = Math.max(1, Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length));
            const last = r[r.length - 1];
            const since = days(last.at);
            return { medicineId: Number(id), unit: last.unit, qty: last.qty, gap, since, due: since >= gap - 1 };
        })
        .filter(Boolean);
}

/** Areas of one MR on one weekday, and which MRs have a plan at all. */
export const areasOn = (st, mrId, weekday) => st.sup_routePlan?.[mrId]?.[weekday] || [];

/** Weekdays an outlet is on some MR's route → { days: [0-6], mrName } (first MR that covers it). */
export function visitDaysOf(st, outlet) {
    const area = String(outlet?.area || '').toLowerCase();
    for (const [mrId, plan] of Object.entries(st.sup_routePlan || {})) {
        const days = Object.entries(plan).filter(([, areas]) => areas.some((a) => area.includes(String(a).toLowerCase()))).map(([wd]) => Number(wd));
        if (days.length) return { days: days.sort(), mrName: (st.supplierTeam || []).find((m) => m.id === mrId)?.name };
    }
    return { days: [] };
}

/**
 * When an order taken now reaches this shop: the next day its area is on a route (from tomorrow — today's van has
 * left) → { inDays, weekday, mrName, date } or null (area on no route: "say a day to the shop yourself").
 * Real build: the same from sup_route_plan; later a delivery-route plan of its own can replace it.
 */
export function nextRouteDay(st, outlet) {
    const v = visitDaysOf(st, outlet);
    if (!v.days.length) return null;
    const inDays = daysToNextVisit(v.days, new Date());
    const d = new Date(Date.now() + inDays * DAY);
    return { inDays, weekday: d.getDay(), mrName: v.mrName, date: dateKey(d) };
}

/** Days from `date` to the next route day after it (≥1), default a week. */
const daysToNextVisit = (days, date) => {
    const wd = new Date(date).getDay();
    for (let i = 1; i <= 7; i++) if (days.includes((wd + i) % 7)) return i;
    return 7;
};

/**
 * Pharmacy side: when MY people come to our shop next → { mrName, days, inDays } (0 = today, 1 = tomorrow) or null.
 * Shown on the shop's buy list so it never has to think "when do I order".
 */
export function nextVisitToShop(st, supplierId) {
    if (supplierId !== ME) return null; // the demo has one supplier with a portal (Rahman)
    const o = (st.supplierOutletBook || []).find((x) => x.id === OUR_OUTLET);
    const v = visitDaysOf(st, o);
    if (!v.days.length) return null;
    const wd = new Date().getDay();
    const inDays = v.days.includes(wd) ? 0 : daysToNextVisit(v.days, new Date());
    return { ...v, inDays };
}

/**
 * Shop on the app that lets me see its stock ("সব স্টক"): medicines it gave to ME that will run short before my
 * NEXT visit after this one → line why 'runout' with days left. qty = enough for the days until the next visit +
 * safety, minus what will be left on the visit day, in the buying unit.
 */
function runoutLines(st, date, routeDays) {
    const dem = demand(st);
    const until = Math.max(0, Math.round((new Date(date) - Date.now()) / DAY));
    const gap = daysToNextVisit(routeDays, date);
    return restockRows(st)
        .filter((r) => r.rule.supplierId === ME)
        .map((r) => {
            const daily = dem[r.med.id]?.daily || 0;
            if (daily <= 0) return null;
            const left = r.stock - daily * until; // on the visit day
            const needBase = daily * (gap + SAFETY_DAYS) - left;
            if (needBase <= 0) return null;
            const per = unitBase(r.med, r.unit) || 1;
            return { medicineId: r.med.id, qty: Math.max(1, Math.ceil(needBase / per)), unit: r.unit, why: 'runout', daysLeft: Math.max(0, Math.floor(r.stock / daily)) };
        })
        .filter(Boolean)
        .sort((a, b) => a.daysLeft - b.daysLeft);
}

/**
 * What is already going on at a shop. Shop on the app: its whole picture (inProgress). Shop not on the app: my own
 * orders to it that are not delivered yet (an MR's order from yesterday is not taken again).
 */
function progressAt(st, outlet) {
    if (outlet.id === OUR_OUTLET) return inProgress(st);
    const m = new Map();
    for (const p of st.purchaseOrders || []) if (p.outletId === outlet.id && p.supplierId === ME && ['proposed', 'ordered'].includes(p.status)) for (const l of p.lines || []) !m.has(l.medicineId) && m.set(l.medicineId, { stage: 'order', supplierId: ME, by: 'supplier', ref: p.id });
    return m;
}

/** How much of its stock the shop on the app shows me: 'none' · 'below' (only at its limit) · 'always'. */
export const shopShares = (st) => rsSettingsOf(st).see;

/**
 * The visit list of one MR for one date: [{ outlet, lines: [{ medicineId, qty, unit, why }], due, notified, visited, planned }]
 * shops with something to bring / collect first.
 */
export function routeDay(st, mrId, date) {
    const key = dateKey(date);
    const wd = new Date(date).getDay();
    const areas = areasOn(st, mrId, wd).map((a) => a.toLowerCase());
    const inCatalog = (id) => (st.sup_catalog || []).some((c) => c.medicineId === id && c.available);
    const reqs = (st.supplierRequests || []).filter((r) => ['open', 'offered'].includes(r.status) && r.visibility !== 'private');
    const visits = st.sup_visits || [];
    const mrName = (st.supplierTeam || []).find((m) => m.id === mrId)?.name;
    return (st.supplierOutletBook || [])
        .filter((o) => areas.some((a) => String(o.area).toLowerCase().includes(a)) || o.nextVisit === key)
        .map((o) => {
            const lines = [];
            const add = (l) => !lines.some((x) => x.medicineId === l.medicineId) && inCatalog(l.medicineId) && lines.push(l);
            // shop on the app: what it lets me see decides how exact the list is (none → only history below)
            if (o.id === OUR_OUTLET && shopShares(st) !== 'none') {
                const all = shopShares(st) === 'always';
                const dem = all ? demand(st) : {};
                restockRows(st)
                    .filter((r) => r.rule.supplierId === ME && r.low)
                    .forEach((r) => {
                        const daily = dem[r.med.id]?.daily || 0;
                        // stock shared → also how many days it lasts (the MR sees how urgent it is)
                        add({ medicineId: r.med.id, qty: r.need, unit: r.unit, why: 'stock', ...(all && daily > 0 ? { daysLeft: Math.floor(r.stock / daily) } : {}) });
                    });
                if (all) runoutLines(st, date, visitDaysOf(st, o).days).forEach(add);
            }
            reqs.filter((r) => (o.id === OUR_OUTLET ? r.pharmacyId === 'shifa' : r.pharmacyId === o.pharmacyId)).forEach((r) => r.lines.forEach((l) => add({ medicineId: l.medicineId, qty: l.qty, unit: l.unit, why: 'asked' })));
            habitsOf(st, o).filter((h) => h.due).forEach((h) => add({ medicineId: h.medicineId, qty: h.qty, unit: h.unit, why: 'habit', gap: h.gap, since: h.since }));
            const visited = visits.some((v) => v.outlet === o.name && dateKey(v.at) === key);
            // once the shop was told, the list keeps exactly what it was told
            const told = (st.mr_notices || []).find((n) => n.outletId === o.id && n.date === key);
            // never twice: what is already going on (the shop's list / a card / an order — whoever started it) leaves
            // the list and shows as one line "আগেই চলছে"
            const prog = progressAt(st, o);
            const all = told?.lines || lines;
            const already = all.filter((l) => prog.has(l.medicineId)).map((l) => ({ medicineId: l.medicineId, text: progressTextSupplier(prog.get(l.medicineId), ME) }));
            return { outlet: o, lines: all.filter((l) => !prog.has(l.medicineId)), already, due: o.outstanding || 0, planned: o.nextVisit === key, notified: !!told, visited, mrName };
        })
        .sort((a, b) => Number(a.visited) - Number(b.visited) || b.lines.length - a.lines.length || b.due - a.due);
}

export const WHY_BN = { stock: 'স্টক কম', runout: 'ফুরোবে', asked: 'চেয়েছে', habit: 'নিয়মিত নেয়' };
/** Short reason shown next to a line ("৫ দিনে ফুরোবে" when the days are known). */
const WHY_EN = { stock: 'Stock low', runout: 'Will run out', asked: 'Asked for', habit: 'Buys regularly' };
/** Display only — follows the app language. */
export const whyText = (l) => {
    if (l.why === 'runout') return l.daysLeft ? lx(`${digits(l.daysLeft)} দিনে ফুরোবে`, `Runs out in ${digits(l.daysLeft)} days`) : lx('ফুরিয়েছে', 'Ran out');
    if (l.why === 'stock' && l.daysLeft != null) return l.daysLeft ? lx(`স্টক কম · ${digits(l.daysLeft)} দিন চলবে`, `Stock low · lasts ${digits(l.daysLeft)} days`) : lx('শেষ হয়ে গেছে', 'Out of stock');
    return lx(WHY_BN[l.why], WHY_EN[l.why] || WHY_BN[l.why]);
};
/** What a list was built from — shown to the shop on the card so it knows how far to trust the quantities. */
export const basisOf = (lines) => (lines.some((l) => l.why === 'stock' || l.why === 'runout') ? 'stock' : 'history');

/*
 * DEMO DATA (নমুনা) — route plan around TODAY so a fresh demo always has a list today and tomorrow, and past memos that
 * make buying habits (every case visible): Popular (Mirpur 11) Napa every ~7 days, Seclo ~10 · Maa (Kazipara) Napa
 * Extra ~6 · Bismillah (Pallabi) Fexo ~8 · Lakeside (Mirpur 2) Ceevit ~14 (not due yet). Shifa (Mirpur 10, on the app)
 * brings its restock signals.
 */
const seedRoute = () => {
    const t = new Date().getDay();
    const at = (d) => (t + d + 7) % 7;
    const plan = { mr1: {}, mr2: {} };
    plan.mr1[at(0)] = ['Mirpur 10', 'Mirpur 11'];
    plan.mr1[at(1)] = ['Pallabi', 'Mirpur 12'];
    plan.mr1[at(3)] = ['Mirpur 10'];
    plan.mr1[at(4)] = ['Mirpur 11', 'Pallabi'];
    plan.mr2[at(0)] = ['Kazipara'];
    plan.mr2[at(1)] = ['Mirpur 2', 'Kazipara'];
    plan.mr2[at(3)] = ['Mirpur 2'];
    plan.mr1[5] = [];
    plan.mr2[5] = []; // Friday off
    return plan;
};
const memo = (id, outletId, d, lines) => ({ id, outletId, at: ago(d), lines, demo: true });
const seedMemos = () => [
    memo('SM-1', 'o2', 21, [{ medicineId: 1, qty: 10, unit: 'Box' }, { medicineId: 3, qty: 4, unit: 'Box' }]),
    memo('SM-2', 'o2', 14, [{ medicineId: 1, qty: 10, unit: 'Box' }]),
    memo('SM-3', 'o2', 11, [{ medicineId: 3, qty: 4, unit: 'Box' }]),
    memo('SM-4', 'o2', 7, [{ medicineId: 1, qty: 12, unit: 'Box' }]),
    memo('SM-5', 'o4', 18, [{ medicineId: 2, qty: 5, unit: 'Box' }]),
    memo('SM-6', 'o4', 12, [{ medicineId: 2, qty: 5, unit: 'Box' }]),
    memo('SM-7', 'o4', 6, [{ medicineId: 2, qty: 6, unit: 'Box' }]),
    memo('SM-8', 'o5', 16, [{ medicineId: 6, qty: 3, unit: 'Box' }]),
    memo('SM-9', 'o5', 8, [{ medicineId: 6, qty: 3, unit: 'Box' }]),
    memo('SM-10', 'o3', 30, [{ medicineId: 11, qty: 2, unit: 'Box' }]),
    memo('SM-11', 'o3', 16, [{ medicineId: 11, qty: 2, unit: 'Box' }]),
    // New Life used to take Napa every ~8 days, then went quiet — "অর্ডার কমেছে" sample
    memo('SM-12', 'o6', 60, [{ medicineId: 1, qty: 6, unit: 'Box' }]),
    memo('SM-13', 'o6', 52, [{ medicineId: 1, qty: 6, unit: 'Box' }]),
    memo('SM-14', 'o6', 44, [{ medicineId: 1, qty: 5, unit: 'Box' }]),
    memo('SM-15', 'o6', 36, [{ medicineId: 1, qty: 6, unit: 'Box' }]),
    memo('SM-16', 'o6', 30, [{ medicineId: 1, qty: 4, unit: 'Box' }]),
];

export default {
    seed: () => ({
        sup_routePlan: seedRoute(), // { [mrId]: { [weekday]: [areas] } }
        sup_pastMemos: seedMemos(), // past deliveries to shops NOT on the app { id, outletId, at, lines }
        mr_notices: [], // { outletId, date, via: 'app'|'sms', lines, at, auto? }
        sup_routeAuto: true, // tell tomorrow's shops by itself at 19:00 (real build: job MrEveningNotice)
    }),

    actions: ({ setState, getState, notify }) => ({
        /** Owner: which areas an MR visits on a weekday. */
        sup_setRoute: (mrId, weekday, areas) => {
            setState((s) => ({ ...s, sup_routePlan: { ...(s.sup_routePlan || {}), [mrId]: { ...(s.sup_routePlan?.[mrId] || {}), [weekday]: areas } } }));
        },

        /**
         * "দোকানকে আগে জানান": a shop not on the app gets an SMS "কাল আসছি — … লাগবে?"; for the shop on the app the page
         * also sends an offer card (rs_offer) it only has to accept. Logged so the list shows "জানানো হয়েছে".
         */
        sup_setRouteAuto: (on) => {
            setState((s) => ({ ...s, sup_routeAuto: on }));
            notify(on ? 'আগের দিন সন্ধ্যা ৭টায় দোকানগুলো নিজে খবর পাবে' : 'নিজে জানানো বন্ধ — “আগে জানান” চাপলে যাবে');
        },

        mr_notify: (outlet, lines, date, { silent = false, auto = false } = {}) => {
            const st = getState();
            const key = dateKey(date);
            const app = outlet.id === OUR_OUTLET;
            const items = lines.map((l) => `${(st.medicines || []).find((m) => m.id === l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join(', ');
            const when = key === dateKey(new Date()) ? 'আজ' : 'কাল';
            setState((s) => ({
                ...s,
                mr_notices: [{ outletId: outlet.id, date: key, via: app ? 'app' : 'sms', lines, at: now(), ...(auto ? { auto: true } : {}) }, ...(s.mr_notices || [])],
                ...(app ? {} : { sup_smsOut: [{ id: `SMS-${Date.now()}`, at: now(), to: outlet.name, phone: outlet.phone, text: `${s.sup_profile?.name || 'Rahman Medicine'}: ${when} আসছি — ${items}। লাগবে? না লাগলে জানান, বদলাতে চাইলে বলুন।` }, ...(s.sup_smsOut || [])] }),
            }));
            if (!app && !silent) notify(`${outlet.name}-কে SMS গেছে — ${digits(lines.length)}টা ওষুধ, "${when} আসছি"`);
        },
    }),
};
