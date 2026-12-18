// "ওষুধ কেনার ব্যবস্থা" — one plan per person (self or a family member), owner 2026-11-26:
// a son / daughter far away buys the parents' medicines from a shop near the parents. Set it any time (Family, Reminders →
// সেটিং) or — if not set — it is asked once, at the moment it is needed ("কোথা থেকে কিনবেন?"), with the answers filled in
// from what is known (the shop they last bought from, their address). Everything can be changed later.
//
// pat_carePlans { [patientId]: { pharmacyId, area, address, buy: 'ask'|'auto', pay: 'me'|'member'|'khata',
//                                autoAsked?, lastOrderAt?, updatedAt } }
// buy 'ask'  = run-out near → the app asks the guardian, one tap orders (the default)
// buy 'auto' = run-out near → the order goes by itself (offered after 2 delivered orders); a NEW prescription since the
//              last order stops it once ("একবার দেখে অর্ডার দিন") so old medicines are never sent.
// pay 'me' = the guardian pays in the app (bKash) · 'member' = the person pays cash on delivery / at the shop ·
//     'khata' = on the shop's khata, the guardian settles monthly.
// Real build: patient_care_plans table + a daily job (same rules) + orders.payer_* columns.

import { courseRows } from './medCourse';
import { unitBase, lx } from './format';

export const PAY_LABEL = {
    // display only — follows the app language
    me: (self) => (self ? lx('অ্যাপে bKash-এ দেব', 'I pay by bKash in the app') : lx('আমি bKash-এ দেব', 'I pay by bKash')),
    member: (self, rel) => (self ? lx('হাতে নগদ দেব', 'I pay cash in hand') : lx(`${rel || 'উনি'} নগদ দেবেন`, `${rel || 'They'} pay cash`)),
    khata: (self) => (self ? lx('ফার্মেসির খাতায় থাকবে', "On the pharmacy's khata") : lx('ফার্মেসির খাতায় — মাসে আমি শোধ করব', "On the pharmacy's khata — I settle monthly")),
};
export const PAY_METHOD = { me: 'bKash', member: 'COD', khata: 'due' };
const OPEN = ['quote', 'new', 'accepted', 'preparing', 'ready', 'out', 'out_for_delivery'];

/** Lines of this person that need buying now: running out / out (+ not bought yet when asked by hand). */
/**
 * An order delivered after a line's last purchase covers it — an off-app shop (phone-confirmed) has no sale on the
 * prescription, so without this the line stayed "শেষ" (and "-২১ দিন") and asked to order again the day it arrived.
 */
function coveredBy(st, patientId) {
    const got = (st.orders || []).filter((o) => (o.forPatientId || o.patientId) === patientId && o.status === 'delivered');
    return (r) => got.some((o) => (o.lines || []).some((l) => l.medicineId === r.item.medicineId) && String((o.log || []).slice(-1)[0]?.at || o.at) > String(r.buys.slice(-1)[0]?.at || ''));
}

/**
 * The person's monthly packets that are on (a shop's fixed-day packet — pharmacyPacket.js). One way per medicine
 * (owner 2026-11-26): a medicine in a packet comes with the packet, never ALSO by an order (no double medicine / bill).
 */
export const packetsOf = (st, patientId) => (st.pk_packets || []).filter((p) => p.patientId === patientId && ['active', 'requested'].includes(p.status));
const inPacket = (st, patientId) => {
    const ids = new Set(packetsOf(st, patientId).flatMap((p) => (p.lines || []).map((l) => l.medicineId)));
    return (r) => ids.has(r.item.medicineId);
};

/**
 * A newer prescription that does not repeat an earlier, still-running medicine: did the doctor stop it? The doctor's pad
 * offers "বন্ধ", but a doctor may forget, or it is a paper prescription — so the patient is asked once ("চলবে / বন্ধ").
 * Until answered the medicine is not ordered (no stopped medicine sent home). pat_rxKeep[rxId|idx] = the newer Rx id.
 */
export function oldLinesToAsk(st, patientId) {
    const DAYMS = 864e5;
    const today = new Date().setHours(0, 0, 0, 0);
    const rxs = (st.prescriptions || []).filter((r) => r.patientId === patientId && r.issuedAt && ['issued', 'dispensed'].includes(r.status)).sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)));
    const latest = rxs[0];
    if (!latest || today - new Date(latest.issuedAt).setHours(0, 0, 0, 0) > 30 * DAYMS) return [];
    const inNew = new Set((latest.items || []).map((i) => i.medicineId || i.name));
    const out = [];
    const seen = new Set(inNew);
    rxs.slice(1).forEach((r) =>
        (r.items || []).forEach((it, idx) => {
            const k = it.medicineId || it.name;
            if (seen.has(k) || it.stoppedAt || it.perDay === 'SOS' || !it.days) return;
            // another doctor's medicine (another illness) is not "stopped" by being left out — that doctor's pad shows it
            // as running instead; only the same doctor (or an unknown one) leaving it out is asked about
            if (r.doctorId && latest.doctorId && r.doctorId !== latest.doctorId) return;
            seen.add(k);
            const end = new Date(r.issuedAt).setHours(0, 0, 0, 0) + it.days * DAYMS;
            if (end <= today && !r.refill) return; // course already over
            if (st.pat_rxKeep?.[`${r.id}|${idx}`] === latest.id) return; // answered "চলবে" for this new Rx
            out.push({ rx: r, idx, item: it, latest });
        }),
    );
    return out;
}

/**
 * Medicines that should be finished by now by the purchase count (bought ran out, nothing delivered since, the patient
 * did not say "আছে" lately). On those days only, the dose card asks "শেষ হওয়ার কথা — আছে?" — the one common reason a
 * one-tap "খেয়েছি" would write a wrong "taken" (owner 2026-11-26). Map medicineId → course row.
 */
export function shouldBeOut(st, patientId) {
    const covered = coveredBy(st, patientId);
    return new Map(
        courseRows(st, { patientId })
            .filter((r) => r.state === 'out' && !r.snoozed && !covered(r))
            .map((r) => [r.item.medicineId, r]),
    );
}

export function careDue(st, patientId, { notBought = false } = {}) {
    const covered = coveredBy(st, patientId);
    const packed = inPacket(st, patientId);
    const asking = new Set(oldLinesToAsk(st, patientId).map((x) => `${x.rx.id}|${x.idx}`));
    return courseRows(st, { patientId }).filter((r) => !r.snoozed && (['ending', 'out'].includes(r.state) || (notBought && r.state === 'not_bought')) && !covered(r) && !packed(r) && !asking.has(r.key));
}

/** When the order was taken by the shop (accepted / phone-confirmed) — for "ওষুধ পৌঁছেছে?". */
export const acceptedAt = (o) => (o.log || []).find((x) => x.s === 'accepted')?.at || null;
const DAY = 864e5;
/**
 * A shop NOT on the app cannot tap "দিয়েছি" — so the guardian is asked one day after the shop agreed ("ওষুধ পৌঁছেছে?
 * হ্যাঁ / এখনো না"); no answer in 3 days → taken as received (marked, can be changed). Without this the order stayed
 * "আসছে" for ever and no next order (even an automatic one) would ever go.
 */
export function receiptAsk(o, now = Date.now()) {
    if (!o?.offApp || !['accepted', 'preparing', 'ready', 'out'].includes(o.status)) return null;
    const at = new Date(acceptedAt(o) || o.at).getTime();
    if (o.askAfter && new Date(o.askAfter).getTime() > now) return null;
    if (now - at >= 3 * DAY && !o.askAfter) return 'assume';
    return now - at >= DAY ? 'ask' : null;
}

/** Fewest days of medicine left for this person (long lines, not covered by a delivered order); null = nothing to show. */
export function careDaysLeft(st, patientId) {
    const covered = coveredBy(st, patientId);
    const left = courseRows(st, { patientId })
        .filter((r) => r.long && r.daysLeft != null && r.daysLeft >= 0 && !covered(r))
        .map((r) => r.daysLeft);
    return left.length ? Math.min(...left) : null;
}

/** A month (30 days) of each line, in the prescribed unit. */
export const careLines = (rows) =>
    rows.map((r) => ({ medicineId: r.item.medicineId, unit: r.item.unit, qty: Math.max(1, Math.ceil(((r.perDayBase || 1) * 30) / (r.per || 1))) }));

/** An order for this person that is still on its way (no second order then). */
export const openCareOrder = (st, patientId) => (st.orders || []).find((o) => (o.forPatientId || o.patientId) === patientId && OPEN.includes(o.status));
export const careOrders = (st, patientId) => (st.orders || []).filter((o) => o.careFor === patientId);

/** Plan with defaults filled from what is known — shop they last bought from, their own address. */
export function planFor(st, patientId, { self = false, defaultAddress = '' } = {}) {
    const saved = st.pat_carePlans?.[patientId];
    const p = (st.patients || []).find((x) => x.id === patientId);
    const lastShop = courseRows(st, { patientId, all: true })
        .flatMap((r) => r.buys)
        .filter((b) => b.pharmacyId)
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))[0]?.pharmacyId;
    return {
        set: !!saved,
        pharmacyId: lastShop || null,
        area: p?.area || '',
        address: p?.address || (self ? defaultAddress : ''),
        buy: 'ask',
        pay: self ? 'member' : 'me',
        ...(saved || {}),
    };
}

/** Shops for this area: the area's own shops first, then the ones that have the most of these medicines. */
export function shopsFor(st, area, lines, matchPharmacies) {
    const words = String(area || '')
        .toLowerCase()
        .split(/[\s,]+/)
        .filter((w) => w.length >= 3);
    const inArea = (ph) => words.length > 0 && words.some((w) => `${ph.area} ${ph.address}`.toLowerCase().includes(w));
    const matched = lines.length ? matchPharmacies(lines, st.networkPharmacies || [], st.medicineById, st.stockOf) : [];
    return (st.networkPharmacies || [])
        .map((ph) => ({ ph, m: matched.find((x) => x.ph.id === ph.id), near: inArea(ph) }))
        .sort((a, b) => Number(b.near) - Number(a.near) || (b.m?.okCount || 0) - (a.m?.okCount || 0) || (a.ph.distanceKm || 0) - (b.ph.distanceKm || 0));
}

/** The order to send for this plan (same for a tap and for the automatic one). */
export function careOrder(st, patientId, plan, rows, { by = 'tap', me } = {}) {
    const ph = (st.networkPharmacies || []).find((x) => x.id === plan.pharmacyId);
    const home = !!ph?.delivery && !!plan.address;
    const lines = careLines(rows);
    const total = Math.round(
        lines.reduce((a, l) => {
            const med = st.medicineById?.(l.medicineId);
            return a + (med ? unitBase(med, l.unit) * l.qty * med.mrp : 0);
        }, 0) + (home ? ph.deliveryCharge || 0 : 0),
    );
    return {
        total, // estimate at the MRP — the shop's bill is the real amount
        patientId: me || patientId, // the account that orders (the guardian) — the medicine is for forPatientId
        forPatientId: patientId,
        careFor: patientId,
        pharmacyId: plan.pharmacyId,
        rxId: rows[0]?.rx?.id || null,
        lines,
        delivery: home ? 'home' : 'pickup',
        address: home ? plan.address : null,
        payment: PAY_METHOD[plan.pay] || 'COD',
        payBy: plan.pay,
        deliveryCharge: home ? ph.deliveryCharge || 0 : 0,
        auto: by === 'auto' || undefined,
    };
}

/** A prescription for this person issued after this time (doctor's app or a checked paper one). */
export const hasNewRx = (st, patientId, since) =>
    !!since &&
    ((st.prescriptions || []).some((r) => r.patientId === patientId && ['issued', 'dispensed'].includes(r.status) && String(r.issuedAt) > String(since)) ||
        (st.pat_uploads || []).some((u) => u.patientId === patientId && u.review === 'verified' && String(u.reviewedAt || u.at) > String(since)));

/** Automatic orders due now: plan 'auto', something running out, nothing on its way, no new prescription since. */
export function careAutoDue(st) {
    return Object.entries(st.pat_carePlans || {})
        .filter(([, plan]) => plan.buy === 'auto' && plan.pharmacyId)
        .map(([patientId, plan]) => ({ patientId, plan, rows: careDue(st, patientId) }))
        // ANY new prescription for this person since the last order stops it once (medicines may have changed —
        // stopped, new, other dose); the guardian orders once by hand, then it runs by itself again
        .filter(({ patientId, plan, rows }) => rows.length && !openCareOrder(st, patientId) && !hasNewRx(st, patientId, plan.lastOrderAt || plan.updatedAt));
}

/**
 * The khata bill for the guardian: delivered orders put on a shop's khata ("মাসে আমি শোধ করব"), not paid yet, one
 * group per shop. late = from the 25th of the month, or anything from an earlier month (the shop's month-end hisab).
 */
export function khataBills(st, guardianId) {
    const rows = (st.orders || []).filter((o) => o.patientId === guardianId && o.payBy === 'khata' && o.status === 'delivered' && !o.khataPaidAt);
    const by = {};
    rows.forEach((o) => {
        const g = (by[o.pharmacyId] ||= { ph: (st.networkPharmacies || []).find((p) => p.id === o.pharmacyId), orders: [], total: 0 });
        g.orders.push(o);
        g.total += Number(o.total) || 0;
    });
    const now = new Date();
    const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return Object.values(by).map((g) => ({ ...g, late: now.getDate() >= 25 || g.orders.some((o) => String(o.at).slice(0, 7) < thisMonth) }));
}
