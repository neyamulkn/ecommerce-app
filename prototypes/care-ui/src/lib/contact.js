// Who is this patient, who hears the news, and is that person on the app? — one answer for every booking path
// (pharmacy desk, patient app, doctor, Care Desk). Nobody has to choose: the phone number decides.
//
// Real life it handles:
//   • one phone, many people (a mother books for herself, her son and her father on the same number) → the phone lists
//     everyone known on it, the desk taps who is coming;
//   • booking for someone else (son books for father) → the PATIENT is the father (Rx, history), the CONTACT is the son
//     (the one who hears "রওনা দিন", "ডাক্তার দেরিতে");
//   • on the app or not → a patient (or the family account that holds them) with `app: true` gets free app
//     notifications; everyone else gets SMS only for important news (doctor late / not coming).
//
// Patient fields: phone, app (has an app account on this phone), family [ids] (people this account manages), guardian.
// Appointment fields: contactId (patient id of the app account to tell) · contactPhone (phone to SMS when not on the app)
//   · groupId (booked together — same contact, back-to-back serials).

import { lx } from './format';

/** "০১৬৪৪-১১২২৯৯" / "+8801644112299" → "1644112299" (last 10 digits, same key for every way people type it). */
export const phoneKey = (v) =>
    String(v || '')
        .replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d))
        .replace(/\D/g, '')
        .slice(-10);
export const fullPhone = (v) => phoneKey(v).length === 10;

const pts = (s) => s.patients || [];
const byId = (s, id) => pts(s).find((p) => p.id === id);

/** The app account that holds this patient: the patient themself, or the family account that manages them. */
export function appHolderOf(s, patientId) {
    const p = byId(s, patientId);
    if (!p) return null;
    if (p.app) return p;
    return pts(s).find((x) => x.app && ((x.family || []).includes(p.id) || p.guardian === x.id)) || null;
}

/** The app account registered on this phone (null when nobody on this number uses the app). */
export const appAccountByPhone = (s, phone) => (fullPhone(phone) ? pts(s).find((p) => p.app && phoneKey(p.phone) === phoneKey(phone)) || null : null);

/**
 * A shop customer's own app account (same phone), unless the shop said it is a different person (appUnlinked).
 * On the app, the customer's name / phone / photo / address are THEIRS — the shop sees them, does not change them
 * (owner 2026-11-27). The shop's own fields (credit limit, discount, old due, nickname, notes) stay the shop's.
 */
export const customerApp = (s, c) => (c && !c.appUnlinked ? appAccountByPhone(s, c.phone) : null);

/**
 * appAccountByPhone for the SHOP's messages (receipts, due reminders, refills, packets): when a shop customer on this
 * phone was unlinked from the app (a different person), they get SMS — never a notice in someone else's app.
 */
export const shopAppByPhone = (s, phone) => {
    if (!fullPhone(phone)) return null;
    const k = phoneKey(phone);
    return (s.customers || []).some((c) => c.appUnlinked && phoneKey(c.phone) === k) ? null : appAccountByPhone(s, phone);
};
export const CUSTOMER_OWN_FIELDS = ['name', 'phone', 'address', 'photo'];

/**
 * Everyone known on this phone, the account holder first, then the family. A shared family phone is normal in BD —
 * so the desk shows them as chips instead of guessing one.
 */
export function peopleOnPhone(s, phone) {
    if (!fullPhone(phone)) return [];
    const k = phoneKey(phone);
    const acc = appAccountByPhone(s, phone);
    const list = pts(s).filter((p) => phoneKey(p.phone) === k || (acc && (acc.family || []).includes(p.id)));
    return [...new Set(list)].sort((a, b) => (b.id === acc?.id) - (a.id === acc?.id) || (b.app ? 1 : 0) - (a.app ? 1 : 0));
}

/**
 * Contact for a new booking. App booking → the account that booked. Desk booking → the phone given (an app account on
 * that phone wins; else that phone gets the important SMS). Nothing given → whoever holds the patient.
 */
export function contactFor(s, { patientId, phone, bookerId, bookerType }) {
    if (bookerType === 'patient' && bookerId && byId(s, bookerId)?.app) return { contactId: bookerId, contactPhone: byId(s, bookerId)?.phone };
    if (fullPhone(phone)) {
        const acc = appAccountByPhone(s, phone);
        return { contactId: acc?.id, contactPhone: phone };
    }
    const holder = appHolderOf(s, patientId);
    return { contactId: holder?.id, contactPhone: byId(s, patientId)?.phone || holder?.phone };
}

/**
 * How we reach the people of this appointment right now: { kind: 'app'|'sms'|'none', account, phone, name, key }.
 * `key` groups bookings of the same contact (one message for "আপনাদের সিরিয়াল ৭ ও ৮").
 */
export function reachOf(s, a) {
    const acc = (a.contactId && byId(s, a.contactId)?.app ? byId(s, a.contactId) : null) || (fullPhone(a.contactPhone) ? appAccountByPhone(s, a.contactPhone) : null) || appHolderOf(s, a.patientId);
    if (acc) return { kind: 'app', account: acc, phone: acc.phone, name: acc.name, key: `app:${acc.id}` };
    const phone = a.contactPhone || byId(s, a.patientId)?.phone;
    if (fullPhone(phone)) return { kind: 'sms', account: null, phone, name: byId(s, a.patientId)?.name, key: `ph:${phoneKey(phone)}` };
    return { kind: 'none', account: null, phone: null, name: null, key: `ap:${a.id}` };
}

/** Badge text for desk / doctor lists. */
export const reachLabel = (r) => (r.kind === 'app' ? lx('অ্যাপে', 'On app') : r.kind === 'sms' ? lx('অ্যাপে নেই', 'Not on app') : lx('ফোন নেই', 'No phone'));
