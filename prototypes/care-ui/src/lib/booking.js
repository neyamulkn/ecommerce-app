// Booking engine — ONE place that turns a doctor's chamber settings into bookable days, time slots and serials.
// Used by the pharmacy booking screen, সময় বদল, and the doctor's own preview (Doctor → সময় ও ফি).
//
// Per chamber (doctors[].chambers[]):  { weekly: { Sat: ['18:00-21:00'] … }, mode: 'slot' | 'serial', slotMin, maxPerDay }
//   slot   = "সময় ধরে" — fixed times (10:00, 10:15 …); best online (the patient waits at the shop for an exact time)
//   serial = "সিরিয়াল" — N patients a day, come from the start time and see the doctor in turn; how chambers in BD work
//   "Online" is a chamber too (name 'Online' or online: true) — default slot; any other chamber defaults to serial.
// Per doctor (same for all chambers): bookAheadDays (how many days ahead, default 7) · minLeadMin (book at least N minutes
// before, default 30) · leaves [{ date, reason, chamberId? }] (no chamberId = every chamber).
// Old data without per-chamber settings falls back to the doctor's weekly / slotMin / maxPerDay, so nothing is lost.

import { fmtTime, fmtDate, isToday, taka, getFormatLang } from './format';

export const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const isTomorrow = (iso) => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    return new Date(iso).toDateString() === t.toDateString();
};
/**
 * "আজ দুপুর ২:০০" · "কাল সকাল ১০:০০" · "১৭/১১/২০২৬ সন্ধ্যা ৬:০০" (bn) / "Today 2:00 PM" · "Tomorrow 10:00 AM" · "17/11/2026 6:00 PM" (en).
 * Follows the app language; pass 'bn' (or use whenTextBn) for text that is SAVED or SENT (SMS, logs) — those stay Bangla.
 */
export const whenText = (iso, lang = getFormatLang()) => {
    const en = lang === 'en';
    const t = fmtTime(iso, en ? 'en' : 'bn');
    if (isToday(iso)) return en ? `Today ${t}` : `আজ ${t}`;
    if (isTomorrow(iso)) return en ? `Tomorrow ${t}` : `কাল ${t}`;
    return `${fmtDate(iso, en ? 'en' : 'bn')} ${t}`;
};
/** Always Bangla — for SMS bodies, logs and anything written into the store. */
export const whenTextBn = (iso) => whenText(iso, 'bn');
export const isOnline = (ch) => !!ch && (!!ch.online || /^online$/i.test(ch.name || ''));
// The doctor's online "chamber" — null when the doctor does not see patients online (no online chamber, or switched off
// in সময় ও ফি → "অনলাইনেও রোগী দেখি"). Then patients see "শুধু চেম্বারে" and book only a chamber.
export const onlineChamber = (doc) => (doc?.onlineOff ? null : (doc?.chambers || []).find(isOnline) || null);
export const takesOnline = (doc) => !!onlineChamber(doc);
/**
 * Fee at ONE place — a doctor's fee differs by chamber in real life (hospital ৳১,২০০, own clinic ৳৮০০, a pharmacy ৳৫০০).
 * `ch.fee` set in সময় ও ফি → that; else the doctor's default chamber fee. Online → the video fee.
 */
export const chamberFee = (doc, ch) => (isOnline(ch) ? doc?.fees?.video ?? doc?.fees?.chamber ?? 0 : ch?.fee ?? doc?.fees?.chamber ?? 0);
/**
 * App-booked chamber serial: what the patient pays NOW to confirm it (Doctor → সময় ও ফি → this chamber's "অগ্রিম").
 * 0 = everything at the chamber (the default, how BD chambers work); a fixed ৳ (e.g. ১০০) = that much now, the rest at the
 * chamber; = the fee → all now. Only the patient app — desk / phone serials and partner bookings never need it.
 */
export const chamberAdvance = (doc, ch, fee = chamberFee(doc, ch)) => (isOnline(ch) ? 0 : Math.min(Number(ch?.advance) || 0, Number(fee) || 0));
/** What the chamber desk still takes for a serial: the fee minus the advance paid in the app (never twice). */
export const dueAtChamber = (a) => (a.paid ? 0 : Math.max(0, (Number(a.fee) || 0) - (Number(a.advance) || 0)));
/** Lowest–highest chamber fee across the doctor's places → "৳৫০০" or "৳৫০০–৳৮০০" (list views); null when no chamber. */
export function chamberFeeRange(doc) {
    const list = (doc?.chambers || []).filter((c) => !isOnline(c)).map((c) => Number(chamberFee(doc, c)) || 0);
    if (!list.length) return null;
    return { min: Math.min(...list), max: Math.max(...list) };
}
/** "৳৫০০" or "৳৫০০–৳৮০০" ('' when the doctor has no chamber). */
export function chamberFeeText(doc) {
    const r = chamberFeeRange(doc);
    return !r ? '' : r.min === r.max ? taka(r.min) : `${taka(r.min)}–${taka(r.max)}`;
}
export const shopChamber = (doc, pharmacyId) => (doc?.chambers || []).find((c) => c.pharmacyId === pharmacyId) || null;
export const bookingLimits = (doc) => ({ aheadDays: Number(doc?.bookAheadDays ?? 7), leadMin: Number(doc?.minLeadMin ?? 30) });

/** Effective settings of one chamber (with the old doctor-level fallback). */
export function chamberPlan(doc, ch) {
    const online = isOnline(ch);
    return {
        id: ch?.id,
        online,
        mode: ch?.mode || (online ? 'slot' : 'serial'),
        slotMin: Number(ch?.slotMin || doc?.slotMin || 15),
        maxPerDay: Number(ch?.maxPerDay || doc?.maxPerDay || 20),
        weekly: ch?.weekly || doc?.weekly || {},
    };
}

const toMin = (hhmm) => {
    const [h, m] = String(hhmm).split(':').map(Number);
    return h * 60 + (m || 0);
};
const atMin = (date, min) => {
    const d = new Date(date);
    d.setHours(Math.floor(min / 60), min % 60, 0, 0);
    return d;
};
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

/** Bookings of this doctor in this chamber on that day (not cancelled). Old rows without chamberId are matched by mode. */
function bookedOn(appointments, doc, ch, date, skipId) {
    const online = isOnline(ch);
    return (appointments || []).filter(
        (a) => a.id !== skipId && a.doctorId === doc.id && a.status !== 'cancelled' && sameDay(a.at, date) && (a.chamberId ? a.chamberId === ch.id : (a.mode === 'chamber') !== online),
    );
}

/**
 * One day of one chamber:
 *   { sits: false }                                    — the doctor does not sit there that weekday (not shown)
 *   { sits, leave: true }                              — ছুটি
 *   slot:   { mode, slots: [{ iso, taken }], free, full }
 *   serial: { mode, start, end, serial (next number), left, max, free, closed (today's sitting is over / too late) }
 * Times earlier than now + minLeadMin are dropped (never offered).
 */
export function dayPlan(doc, ch, date, appointments, { now = new Date(), skipId } = {}) {
    const p = chamberPlan(doc, ch);
    const ranges = (p.weekly[WEEK[new Date(date).getDay()]] || []).filter(Boolean);
    if (!ranges.length) return { date, sits: false };
    const leave = (doc.leaves || []).find((l) => sameDay(l.date, date) && (!l.chamberId || l.chamberId === ch.id));
    if (leave) return { date, sits: true, leave: true, reason: leave.reason, free: 0 };
    const earliest = now.getTime() + bookingLimits(doc).leadMin * 60e3;
    const booked = bookedOn(appointments, doc, ch, date, skipId);
    if (p.mode === 'serial') {
        const start = atMin(date, toMin(ranges[0].split('-')[0]));
        const end = atMin(date, toMin(ranges[ranges.length - 1].split('-')[1]));
        const closed = end.getTime() <= earliest;
        const left = closed ? 0 : Math.max(0, p.maxPerDay - booked.length);
        return { date, sits: true, mode: 'serial', start: start.toISOString(), end: end.toISOString(), serial: booked.length + 1, left, max: p.maxPerDay, free: left, closed };
    }
    const full = booked.length >= p.maxPerDay;
    const slots = [];
    for (const r of ranges) {
        const [s, e] = r.split('-').map(toMin);
        for (let t = s; t + p.slotMin <= e; t += p.slotMin) {
            const d = atMin(date, t);
            if (d.getTime() < earliest) continue;
            const taken = booked.some((a) => {
                const x = new Date(a.at).getTime();
                return x >= d.getTime() && x < d.getTime() + p.slotMin * 60e3;
            });
            slots.push({ iso: d.toISOString(), taken: taken || full });
        }
    }
    return { date, sits: true, mode: 'slot', slots, free: slots.filter((x) => !x.taken).length, full };
}

/** The days a patient can book in this chamber: from today, up to the doctor's bookAheadDays; only days the doctor sits. */
export function bookingDays(doc, ch, appointments, opts = {}) {
    if (!doc || !ch) return [];
    const now = opts.now || new Date();
    const out = [];
    for (let i = 0; i <= bookingLimits(doc).aheadDays; i++) {
        const d = new Date(now);
        d.setDate(d.getDate() + i);
        d.setHours(12, 0, 0, 0);
        const plan = dayPlan(doc, ch, d.toISOString(), appointments, opts);
        if (plan.sits) out.push({ ...plan, offset: i });
    }
    return out;
}

/**
 * Serial number for a new / moved booking = bookings already on that day IN THAT CHAMBER (not cancelled) + 1 — the same
 * count dayPlan shows, so "সিরিয়াল হবে ৪" on the screen is the 4 the patient gets.
 */
export function serialFor(appointments, { doctorId, chamberId, at, mode }, skipId) {
    const chamberVisit = mode === 'chamber';
    return (
        (appointments || []).filter(
            (a) => a.id !== skipId && a.doctorId === doctorId && a.status !== 'cancelled' && sameDay(a.at, at) && (a.chamberId && chamberId ? a.chamberId === chamberId : (a.mode === 'chamber') === chamberVisit),
        ).length + 1
    );
}

/**
 * A doctor's earliest bookable online time: { iso, now } — "এখন অনলাইন" when available now, else the first free slot /
 * serial of the Online chamber. Used for "পরবর্তী: …" on doctor cards and "আগে খালি" suggestions. null = nothing soon.
 */
export function firstOnline(doc, appointments) {
    const ch = onlineChamber(doc);
    if (!ch) return null;
    if (doc?.availableNow) return { iso: new Date(Date.now() + 10 * 60e3).toISOString(), now: true };
    return firstFree(doc, ch, appointments);
}

function firstFree(doc, ch, appointments) {
    for (const day of bookingDays(doc, ch, appointments)) {
        if (day.leave || !day.free) continue;
        if (day.mode === 'serial') return { iso: serialArrive(day), ch };
        const s = day.slots.find((x) => !x.taken);
        if (s) return { iso: s.iso, ch };
    }
    return null;
}

/** Earliest free chamber visit across ALL the doctor's physical places (own chamber, pharmacies…): { iso, ch } | null. */
export function firstChamber(doc, appointments) {
    return (doc?.chambers || [])
        .filter((c) => !isOnline(c))
        .map((c) => firstFree(doc, c, appointments))
        .filter(Boolean)
        .sort((a, b) => new Date(a.iso) - new Date(b.iso))[0] || null;
}

/** For cards: the next way to see this doctor — online first if the doctor takes online, else the next chamber day. */
export function nextVisit(doc, appointments) {
    const o = firstOnline(doc, appointments);
    if (o) return { ...o, online: true };
    const c = firstChamber(doc, appointments);
    return c ? { ...c, online: false } : null;
}

/** When a serial patient should come: the start of the sitting, or (if it already started) in 15 minutes. */
export const serialArrive = (day, now = new Date()) => new Date(Math.max(new Date(day.start).getTime(), now.getTime() + 15 * 60e3)).toISOString();

/** Part of day for grouping time chips (same words as fmtTime). */
export const partOfDay = (iso) => {
    const h = new Date(iso).getHours();
    return h >= 4 && h < 12 ? 'সকাল' : h >= 12 && h < 15 ? 'দুপুর' : h >= 15 && h < 18 ? 'বিকাল' : h >= 18 && h < 20 ? 'সন্ধ্যা' : 'রাত';
};
