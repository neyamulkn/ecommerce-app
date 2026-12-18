// Slice owned by: Agent D — Doctor portal.
// Contract: seed() returns NEW state keys (prefix them to avoid clashes);
// actions(api) returns functions. api = { setState, getState, notify, nextId, deductFefo }.
// Actions may update shared keys (e.g. batches, movements, prescriptions) with setState(s => ...).
//
// State keys (all prefixed doc_):
//   doc_current      — demo account id (d1 physician, d2 specialist, p1 provider)
//   doc_catalog      — extra Global Medicine Catalog rows the doctor can prescribe (not stocked by Shifa)
//   doc_visits       — consultation records { id, apptId, doctorId, patientId, complaint, history, vitals, attachments, notes, chat, status, at, rxId }
//   doc_reports      — patient reports/attachments for the timeline
//   doc_templates    — Clinical prescription templates (per doctor)
//   doc_layouts      — Layout template per doctor (paper, header, footer, accent, QR)
//   doc_consults     — consultation billing state (PAID → COMPLETED → SETTLED, exceptions)
//   doc_payouts      — payout requests
//   doc_connections  — doctor ↔ pharmacy connections with credit limit (Doctor–Pharmacy Credit Ledger)
//   doc_credit       — credit ledger rows (orders placed by doctor on credit, settlements)
//   doc_referrals    — hospital / emergency referrals and second opinions
//   doc_seeded       — demo appointments already created for an account (lazy, see doc_ensureDemo)
//   doc_favs         — Rx builder favourites per doctor { [doctorId]: { complaint, oe, advice, diet, tests: string[] } }
//   doc_partners     — who may book this doctor on account ("পার্টনার ও বাকি"):
//                      { id, doctorId, partnerType: pharmacy|provider|doctor, partnerId, verified, connected, credit, limit, cycle: weekly|monthly, since, note }
//   doc_accountRows  — ONE running statement per doctor ↔ partner (both sides read the same rows; never mixed with medicine sales):
//                      { id, doctorId, partnerId, at, kind: consult|payment|refund, apptId, patientId, mode, amount (+ owed / − paid or credited),
//                        method, status: sent (payer paid, doctor to confirm) | received, note }
//   doc_plans        — subscription { [doctorId]: 'free' | 'pro' (doctor) | 'plus' (provider) } — prices/rates in adm_fees (fees.js).
//   (appointments.bookingFee) the ONE platform fee snapshot { amount, note, reason, plan, label, payer, bookerId, commissionRate, refunded? } — see bookingFeeFor().
//   (doc_consults.platformRate) commission snapshot at booking — see feeSplit().

import { serialFor, onlineChamber, isOnline, dayPlan, chamberFee } from '../../lib/booking';
import { reachOf, appHolderOf } from '../../lib/contact';
import { bookingFeeFor, chargeQuota, changePolicyOf, changeRules, creditExpiry, currentPlan, docAudience, feesOf, plansFor, platformRateOf } from './fees';
import { localDay, lx } from '../../lib/format';
import { walletOf } from '../../lib/smsWallet';

const now = () => new Date().toISOString();
const at = (dayOffset, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

const cap = (box, strip) => [
    { unit: 'Box', base: box },
    { unit: 'Strip', base: strip },
    { unit: 'Capsule', base: 1 },
];
const tab = (box, strip) => [
    { unit: 'Box', base: box },
    { unit: 'Strip', base: strip },
    { unit: 'Tablet', base: 1 },
];

/* ---------- platform fees: every number comes from Admin → "ফি ও প্ল্যান" (slices/fees.js) ----------
 * ONE platform fee per booking, snapshotted on it as appt.bookingFee (and consult.platformRate): either the booked Free
 * doctor's commission (from the payout) OR the booker's small fee when the doctor is on a paid plan — never both.
 * A doctor no-show refunds the booker's fee with the visit fee. */
export { bookingFeeFor, platformRateOf, creditExpiry };

/** The doctor / provider's current plan: { id, name, price, line, paid, rate }. */
export const doctorPlanOf = (s, doctorId) => {
    const p = currentPlan(s, docAudience(s, doctorId), doctorId);
    return { ...p, rate: platformRateOf(s, doctorId) };
};
/** Gross / platform fee / net of one consult. Uses the rate snapshotted at booking, else the doctor's current plan. */
export const feeSplit = (c, s) => {
    const rate = c.platformRate ?? (s ? platformRateOf(s, c.doctorId) : 0);
    const platform = c.channel === 'platform' ? Math.round(c.fee * rate) : 0;
    return { platform, net: c.fee - platform, rate };
};
/** "১+০+১" → "সকাল-রাত" (what a patient understands on an SMS). */
const SLOT_BN = { 3: ['সকাল', 'দুপুর', 'রাত'], 4: ['সকাল', 'দুপুর', 'বিকাল', 'রাত'] };
export function whenWords(it) {
    if (it.perDay === 'SOS' || it.pattern === 'SOS') return 'দরকার হলে';
    const pat = it.pattern || { 1: /রাত/.test(it.timing || '') ? '0+0+1' : '1+0+0', 2: '1+0+1', 3: '1+1+1', 4: '1+1+1+1' }[it.perDay] || '';
    const parts = pat.split('+');
    const names = SLOT_BN[parts.length] || SLOT_BN[3];
    // "একবারে কত" counts too: 0+0+1 with ২টা করে → "রাত ২টা" (syrup ml is not a count)
    const each = /ml/i.test(String(it.dose || '')) ? 1 : Number(it.doseQty) || 1;
    return parts.map((x, i) => { const n = Number(x) * each; return n > 0 ? (n === 0.5 ? `${names[i]} ½টা` : n > 1 ? `${names[i]} ${bnNum(n)}টা` : names[i]) : null; }).filter(Boolean).join('-');
}
/**
 * The automatic SMS when the Rx is issued to a patient without the app — ONE part only (Bangla SMS = 70 characters a
 * part, so the old full text went as ~4 parts ≈ ৳১.৫–২). Code + link: the pharmacy reads the code, the link opens the
 * whole Rx and the free reminders (that is also the app invite). The dose plan is on the paper / behind the link;
 * the full text goes free by WhatsApp from the doctor's phone (rxFullText). Owner 2026-11-23.
 */
export const SMS_PART = 70;
export function rxSmsText(rx, doc) {
    const code = rx.code || '';
    // the link is private (rx.linkToken), not the code — see shared.js newLinkToken
    const link = rx.linkToken ? `care.app/r/${rx.linkToken}` : '';
    const tries = [`${doc?.name || 'ডাক্তার'}: Rx কোড ${code}${link ? ` · ${link}` : ''}`, `ডাক্তারের Rx কোড ${code}${link ? ` · ${link}` : ''}`, `Rx কোড ${code}${link ? ` · ${link}` : ''}`];
    return tries.find((t) => t.length <= SMS_PART) || tries[tries.length - 1];
}

/** The full plain-words text (code + each medicine + follow-up) — for WhatsApp, which costs nothing. */
export function rxFullText(rx, doc) {
    const items = rx.items || [];
    const meds = items
        .slice(0, 4)
        .map((it, i) => `${bnNum(i + 1)}) ${it.name} — ${whenWords(it)}${it.timing && !/রাত/.test(it.timing) ? `, ${it.timing}` : ''}${it.days ? `, ${bnNum(it.days)} দিন` : ''}`)
        .join('; ');
    const more = items.length > 4 ? ` +${bnNum(items.length - 4)}টা আরও` : '';
    return `${doc?.name || 'ডাক্তার'}-এর প্রেসক্রিপশন (কোড ${rx.code || ''}): ${meds}${more}।${rx.followUpDays ? ` আবার দেখাবেন ${bnNum(rx.followUpDays)} দিন পর।` : ''} ওষুধ কিনতে যেকোনো ফার্মেসিতে কোডটা বলুন। ওষুধের সময় মনে করাতে (ফ্রি): care.app/r/${rx.linkToken || ''}`;
    // ↑ the daily invite (one-side-or-both rule): the link opens this Rx; signing up with the same phone keeps it, with
    // free dose reminders and refill — no separate "invite" step for the doctor
}

/** Bangla digits for short labels ("১০%"). */
export const bnNum = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
/** "১০%" / "০%" for a rate. */
export const ratePct = (rate) => `${bnNum(Math.round((rate || 0) * 100))}%`;
/** "−৳70 (১০%)" or "ফি নেই". */
export const platformFeeText = (split) => (split.rate > 0 ? `−৳${split.platform} (${ratePct(split.rate)})` : 'প্ল্যাটফর্ম ফি নেই');

/** Doctor didn't join (last `days` days) — repeated no-shows (Admin threshold) raise a warning and an admin report row. */
export const noShowWarnOf = (s) => Number(feesOf(s).refund.noShowWarn) || 2;
export function doctorNoShows(s, doctorId, days = 30) {
    const since = Date.now() - days * 864e5;
    return (s.doc_consults || []).filter((c) => c.state === 'DOCTOR_NO_SHOW' && (!doctorId || c.doctorId === doctorId) && new Date(c.at).getTime() >= since);
}

/** Masked payout / refund account: "bKash 01644XXXX99". */
export const maskAccount = (method, account) => {
    const d = String(account || '').replace(/\D/g, '');
    return `${method || 'bKash'}${d.length >= 7 ? ` ${d.slice(0, 5)}XXXX${d.slice(-2)}` : account ? ` ${account}` : ''}`;
};

/* ---------- booking accounts: who pays, prepay vs. on account (CARE_BRIEF_2 §A) ---------- */

export const CYCLE = { weekly: { days: 7, bn: 'সাপ্তাহিক' }, monthly: { days: 30, bn: 'মাসিক' } };
// Display only — values follow the app language (keys never change).
const BOOKER_TX = { patient: ['রোগী', 'Patient'], pharmacy: ['ফার্মেসি', 'Pharmacy'], provider: ['পল্লী চিকিৎসক', 'Rural provider'], doctor: ['ডাক্তার', 'Doctor'] };
export const BOOKER_BN = Object.defineProperties({}, Object.fromEntries(Object.entries(BOOKER_TX).map(([k, [bn, en]]) => [k, { get: () => lx(bn, en), enumerable: true }])));

/** Display name of a partner (pharmacy id → shop name, doctor/provider id → person). */
export const partnerName = (s, id) => (s.networkPharmacies || []).find((p) => p.id === id)?.name || (s.doctors || []).find((d) => d.id === id)?.name || id;
export const partnerTypeOf = (s, id) => ((s.networkPharmacies || []).some((p) => p.id === id) ? 'pharmacy' : (s.doctors || []).find((d) => d.id === id)?.type === 'provider' ? 'provider' : 'doctor');

/**
 * The running statement between a doctor and a partner + credit status.
 * Payments are matched to the oldest consults first; a consult still unpaid after its cycle (weekly 7 / monthly 30 days) is overdue.
 */
export function partnerAccount(s, doctorId, partnerId) {
    const partner = (s.doc_partners || []).find((p) => p.doctorId === doctorId && p.partnerId === partnerId) || null;
    const raw = (s.doc_accountRows || []).filter((r) => r.doctorId === doctorId && r.partnerId === partnerId).sort((a, b) => a.at.localeCompare(b.at));
    let bal = 0;
    const rows = raw.map((r) => ({ ...r, balance: (bal += r.amount) }));
    const cycle = partner?.cycle || 'weekly';
    // A payment / refund for one booking settles that booking first (prepaid at booking, refund on no-show);
    // general payments ("শোধ") go to the oldest consults.
    const consults = raw.filter((x) => x.kind === 'consult').map((r) => ({ ...r, left: r.amount }));
    const byAppt = new Map(consults.filter((r) => r.apptId).map((r) => [r.apptId, r]));
    let pool = 0;
    for (const r of raw.filter((x) => x.amount < 0)) {
        const own = r.apptId && byAppt.get(r.apptId);
        const take = own ? Math.min(own.left, -r.amount) : 0;
        if (own) own.left -= take;
        pool += -r.amount - take;
    }
    const now = Date.now();
    const overdueRows = [];
    const oldRows = []; // unpaid for more than 30 days — the "সীমা ছাড়া" alert (growth-marketplace §1)
    for (const r of consults) {
        const covered = Math.min(r.left, pool);
        pool -= covered;
        const unpaid = r.left - covered;
        const dueAt = new Date(r.at).getTime() + CYCLE[cycle].days * 864e5;
        if (unpaid > 0 && dueAt < now) overdueRows.push({ ...r, unpaid, lateDays: Math.floor((now - dueAt) / 864e5) || 1 });
        const age = Math.floor((now - new Date(r.at).getTime()) / 864e5);
        if (unpaid > 0 && age > 30) oldRows.push({ ...r, unpaid, age });
    }
    const due = Math.max(0, Math.round(bal));
    const eligible = !!partner && partner.verified && partner.connected;
    const creditOn = eligible && !!partner.credit;
    // "সীমা ছাড়া" (trusted): no limit check and no automatic block — both sides get the 30-day alert, the doctor pauses in one tap.
    const unlimited = creditOn && !!partner.unlimited;
    const limit = creditOn && !unlimited ? Number(partner.limit) || 0 : 0;
    return {
        partner, rows, due, cycle, eligible, creditOn, limit, unlimited,
        available: unlimited ? Infinity : Math.max(0, limit - due),
        overdue: { amount: overdueRows.reduce((a, r) => a + r.unpaid, 0), days: Math.max(0, ...overdueRows.map((r) => r.lateDays)), rows: overdueRows },
        old30: { amount: oldRows.reduce((a, r) => a + r.unpaid, 0), days: Math.max(0, ...oldRows.map((r) => r.age)), rows: oldRows },
        pendingConfirm: raw.filter((r) => r.kind === 'payment' && r.status === 'sent').reduce((a, r) => a - r.amount, 0),
        name: partnerName(s, partnerId),
        type: partner?.partnerType || partnerTypeOf(s, partnerId),
    };
}

/**
 * Booking rule by booker type (owner decision):
 *   patient → always pay at booking (platform holds it until the visit is done) — patients are never on credit;
 *   pharmacy / provider / doctor → pay at booking, or postpaid on account when the doctor allows it for that verified,
 *   connected partner AND the new fee stays within the limit AND nothing is overdue. Otherwise falls back to "আগে টাকা দিন".
 * Returns { mode: 'account' | 'prepay', reason, blocked (fallback from account), acc }.
 */
export function bookingTerms(s, { doctorId, bookerType, bookerId, fee = 0 }) {
    // `reason` is display text only (never saved) → follows the app language.
    if (bookerType === 'patient' || !bookerId) return { mode: 'prepay', reason: lx('রোগী বুকিংয়ের সময়ই টাকা দেন — টাকা প্ল্যাটফর্মে জমা থাকে, ভিজিট শেষে ডাক্তার পান। রোগীর বাকি নেই।', 'Patients pay when booking — the platform holds it and the doctor gets it after the visit. Patients never owe.') };
    const acc = partnerAccount(s, doctorId, bookerId);
    const doc = (s.doctors || []).find((d) => d.id === doctorId);
    const who = doc?.name || lx('ডাক্তার', 'The doctor');
    const cycle = () => lx(CYCLE[acc.cycle].bn, acc.cycle === 'weekly' ? 'weekly' : 'monthly');
    if (!acc.partner || !acc.partner.connected) return { mode: 'prepay', acc, reason: lx(`${who}-এর সাথে বাকির হিসাব নেই — আগে টাকা দিন।`, `No credit account with ${who} — pay first.`) };
    if (!acc.partner.verified) return { mode: 'prepay', acc, reason: lx('ভেরিফায়েড না হওয়া পর্যন্ত বাকি চালু করা যায় না — আগে টাকা দিন।', 'Credit cannot start until you are verified — pay first.') };
    if (acc.partner.paused) return { mode: 'prepay', acc, blocked: 'paused', reason: lx(`${who} বাকি থামিয়ে রেখেছেন (৩০ দিনের বেশি পুরনো বাকি) — শোধ হলে আবার চালু হবে। এখন আগে টাকা দিন।`, `${who} paused credit (dues older than 30 days) — it restarts once paid. Pay first for now.`) };
    if (!acc.partner.credit) return { mode: 'prepay', acc, reason: lx(`${who} আপনার জন্য বাকিতে বুকিং চালু করেননি — আগে টাকা দিন।`, `${who} has not turned on credit booking for you — pay first.`) };
    if (acc.unlimited)
        return { mode: 'account', acc, reason: lx(`বাকিতে (হিসাবে) — সীমা ছাড়া (চুক্তি) · এখন বাকি ৳${acc.due} · বুকিংয়ের পর ৳${acc.due + fee} · শোধ ${CYCLE[acc.cycle].bn}${acc.old30.amount ? ` · ⚠ ৩০ দিনের বেশি পুরনো বাকি ৳${acc.old30.amount}` : ''}`, `On credit (account) — no limit (agreement) · due now ৳${acc.due} · after booking ৳${acc.due + fee} · settle ${cycle()}${acc.old30.amount ? ` · ⚠ dues older than 30 days ৳${acc.old30.amount}` : ''}`) };
    if (acc.overdue.amount > 0)
        return { mode: 'prepay', acc, blocked: 'overdue', reason: lx(`পুরনো বাকি ৳${acc.overdue.amount} সময়মতো শোধ হয়নি (${acc.overdue.days} দিন দেরি) — শোধ না করা পর্যন্ত এই বুকিং আগে টাকা দিয়ে।`, `Old due ৳${acc.overdue.amount} was not paid on time (${acc.overdue.days} days late) — until it is paid, this booking is pay-first.`) };
    if (acc.due + fee > acc.limit)
        return { mode: 'prepay', acc, blocked: 'limit', reason: lx(`বাকির সীমা ৳${acc.limit} — এখন বাকি ৳${acc.due}, এই ৳${fee} যোগ হলে সীমা পার হবে। এবার আগে টাকা দিন বা আগে কিছু শোধ করুন।`, `Credit limit ৳${acc.limit} — due now ৳${acc.due}; adding this ৳${fee} goes over. Pay first this time, or settle some first.`) };
    return { mode: 'account', acc, reason: lx(`বাকিতে (হিসাবে) — সীমা ৳${acc.limit} · এখন বাকি ৳${acc.due} · বুকিংয়ের পর ৳${acc.due + fee} · শোধ ${CYCLE[acc.cycle].bn}`, `On credit (account) — limit ৳${acc.limit} · due now ৳${acc.due} · after booking ৳${acc.due + fee} · settle ${cycle()}`) };
}

/* ---------- partner agreements (growth-marketplace §1): proposed by either side, accepted by the other, versioned ----------
 * Rows live in gr_agreements (slices/growth.js): { id, doctorId, partnerId, partnerType, version, status: proposed|active|closed,
 * creditMode: prepay|limit|open, limit, cycle, rates: { video, review, chamber } (partner price per consult type), startsAt, endsAt,
 * proposedBy: doctor|partner, proposedAt, acceptedAt, paused, log: [{ at, by, text }] }. History is never edited, only appended. */
export const CREDIT_MODE = { prepay: 'আগে টাকা', limit: 'সীমা পর্যন্ত', open: 'সীমা ছাড়া' };
export const RATE_TYPES = [
    { key: 'video', bn: 'ভিডিও / অডিও' },
    { key: 'review', bn: 'কেস রিভিউ' },
    { key: 'chamber', bn: 'চেম্বার' },
];
const rateKey = (mode) => (mode === 'audio' ? 'video' : mode === 'second_opinion' ? 'review' : mode);

/** All versions for one doctor ↔ partner, newest first. */
export const agreementsOf = (s, doctorId, partnerId) => (s.gr_agreements || []).filter((a) => a.doctorId === doctorId && a.partnerId === partnerId).sort((a, b) => b.version - a.version);
/** Derived status: proposed | active | expired | closed. */
export const agreementStatus = (a) => (a.status === 'active' && a.endsAt && new Date(a.endsAt).getTime() < Date.now() ? 'expired' : a.status);
export const AG_STATUS = { proposed: { bn: 'প্রস্তাব', tone: 'blue' }, active: { bn: 'চালু', tone: 'green' }, expired: { bn: 'মেয়াদ শেষ', tone: 'slate' }, closed: { bn: 'বন্ধ', tone: 'slate' } };
/** The agreement in force today (active, started, not expired), or null. */
export function activeAgreement(s, doctorId, partnerId) {
    const t = Date.now();
    return agreementsOf(s, doctorId, partnerId).find((a) => agreementStatus(a) === 'active' && (!a.startsAt || new Date(a.startsAt).getTime() <= t)) || null;
}
export const pendingAgreement = (s, doctorId, partnerId) => agreementsOf(s, doctorId, partnerId).find((a) => a.status === 'proposed') || null;

/**
 * The doctor fee a booker sees: the published fee, or the partner rate from an agreement in force (the discount goes to
 * the patient's price — never a kickback). Used by every partner booking UI before bookingTerms() / bookingFeeFor().
 * Returns { fee, base, partnerRate: bool, agreement, label }.
 */
export function partnerFee(s, { doctorId, bookerId, mode = 'video', fee }) {
    const doc = (s.doctors || []).find((d) => d.id === doctorId);
    const k = rateKey(mode);
    const base = fee ?? doc?.fees?.[k] ?? 0;
    const ag = bookerId && doctorId ? activeAgreement(s, doctorId, bookerId) : null;
    const rate = Number(ag?.rates?.[k]);
    if (!ag || !rate || rate >= base) return { fee: base, base, partnerRate: false, agreement: ag, label: '' };
    return { fee: rate, base, partnerRate: true, agreement: ag, label: `পার্টনার রেট (চুক্তি v${ag.version}) — ৳${base} → ৳${rate}, ছাড় রোগীর দামে` };
}

/**
 * Doctor leave hits bookings (pure: state in → state out). Each booking is marked leaveHit (move/cancel become free with a
 * full refund — changeRules) and each patient gets one SMS in sales_smsLog. Used by the doctor's leave form
 * (appt_doctorLeave) and the chamber desk's "আজ আসবেন না" (chamberDay.ch_setStatus).
 */
export function applyDoctorLeave(s, ids, reason, nextId) {
    const at = new Date().toISOString();
    const list = s.appointments.filter((a) => ids.includes(a.id));
    // One message per contact (a family with 3 serials hears it once) — app account → free notification, off the app →
    // SMS (important news: saves a wasted trip). lib/contact.js; owner's SMS cost rule.
    const groups = new Map();
    for (const a of list) {
        const r = reachOf(s, a);
        if (r.kind === 'none') continue;
        groups.set(r.key, { r, appts: [...(groups.get(r.key)?.appts || []), a] });
    }
    const sms = [];
    const pushes = [];
    for (const { r, appts } of groups.values()) {
        const a = appts[0];
        const d = (s.doctors || []).find((x) => x.id === a.doctorId);
        const ch = d?.chambers?.find((c) => c.id === a.chamberId);
        const where = (s.networkPharmacies || []).find((x) => x.id === a.bookedBy)?.name || (a.bookedBy === 'shifa' ? 'ফার্মেসিতে' : null);
        const bnN = (v) => String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
        const many = appts.length > 1 ? ` (আপনাদের ${bnN(appts.length)}টা সিরিয়াল)` : '';
        const when = new Date(a.at).toDateString() === new Date().toDateString() ? 'আজ' : new Date(a.at).toLocaleDateString('bn-BD');
        const why = reason && !/বসবেন না/.test(reason) ? ` (${reason})` : '';
        // off the app → no "অ্যাপে" — tell them whom to call (the shop, or the chamber's serial phone)
        const how = r.kind === 'app' ? 'অ্যাপে এক চাপে নতুন সময় নিন' : where ? `${where}-এ ফোন করে নতুন সময় নিন` : ch?.serialPhone ? `${bnN(ch.serialPhone)}-এ ফোন করে নতুন সময় নিন` : 'চেম্বারে ফোন করে নতুন সময় নিন';
        const text = `দুঃখিত, ${d?.name || 'ডাক্তার'} ${when} বসবেন না${why}${many}। ${how} — টাকা দিয়ে থাকলে পুরোটা ফেরত।`;
        if (r.kind === 'app') pushes.push({ id: nextId('PU'), at, patientId: r.account.id, forPatientId: a.patientId, apptId: a.id, kind: 'chamber_off', text });
        else sms.push({ id: nextId('SMS'), at, to: r.name, phone: r.phone, kind: 'care_leave', ref: a.id, text });
    }
    return {
        ...s,
        appointments: s.appointments.map((a) => (ids.includes(a.id) ? { ...a, leaveHit: { at, reason } } : a)),
        careCases: s.careCases.map((c) => (list.some((a) => a.caseId === c.id) ? { ...c, timeline: [...(c.timeline || []), { at, text: `ডাক্তার ছুটিতে${reason ? ` (${reason})` : ''} — নতুন সময় বা পুরো টাকা ফেরত` }] } : c)),
        sales_smsLog: [...sms, ...(s.sales_smsLog || [])],
        ch_pushes: [...pushes, ...(s.ch_pushes || [])],
    };
}

/**
 * Statement rows for one booking by a partner: on account → the consult is owed; prepaid → owed and paid at once.
 * Used by doc_bookSpecialist and by the pharmacy when a counter-collected fee is finally paid (pcMarkApptPaid).
 */
export function consultRows(nextId, appt, { settle, method }) {
    if (!appt?.bookerId || appt.bookerType === 'patient' || !['account', 'prepay'].includes(settle)) return [];
    const base = { doctorId: appt.doctorId, partnerId: appt.bookerId, at: new Date().toISOString(), apptId: appt.id, patientId: appt.patientId, mode: appt.mode };
    const rows = [{ ...base, id: nextId('AR'), kind: 'consult', amount: appt.fee, note: settle === 'account' ? 'বাকিতে বুকিং' : 'বুকিং' }];
    if (settle === 'prepay') rows.push({ ...base, id: nextId('AR'), kind: 'payment', amount: -appt.fee, method: method || 'bKash', status: 'received', note: 'বুকিংয়ের সময় টাকা দেওয়া' });
    return rows;
}

const day0 = (o, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + o);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};
const AR = (id, partnerId, o, h, kind, amount, extra = {}) => ({ id, doctorId: 'd1', partnerId, at: day0(o, h), kind, amount, ...extra });
// Demo statements (CARE_BRIEF_2 §E): Shifa ৳1,600 due weekly; Lakeside prepaid (not verified); provider Abdur Rahim one overdue → blocked.
const accountSeed = [
    AR('AR-101', 'shifa', -12, 13, 'consult', 700, { patientId: 'pt2', mode: 'video', note: 'Care Desk কেস' }),
    AR('AR-102', 'shifa', -10, 19, 'consult', 400, { patientId: 'pt10', mode: 'review', note: 'কেস রিভিউ' }),
    AR('AR-103', 'shifa', -8, 11, 'payment', -1100, { method: 'bKash', status: 'received', note: 'সাপ্তাহিক শোধ' }),
    AR('AR-104', 'shifa', -5, 12, 'consult', 700, { patientId: 'pt11', mode: 'video', note: 'Care Desk কেস' }),
    AR('AR-105', 'shifa', -4, 18, 'payment', -500, { method: 'Bank', status: 'received', note: 'কিছু টাকা দিলেন' }),
    AR('AR-106', 'shifa', -3, 20, 'consult', 400, { patientId: 'pt7', mode: 'review', note: 'কেস রিভিউ' }),
    AR('AR-107', 'shifa', -2, 12, 'consult', 700, { patientId: 'pt6', mode: 'audio', note: 'শুধু অডিও' }),
    AR('AR-108', 'shifa', -1, 21, 'consult', 300, { patientId: 'pt2', mode: 'video', note: 'ফলো-আপ' }),
    AR('AR-111', 'lazz', -6, 17, 'consult', 700, { patientId: 'pt6', mode: 'video', note: 'বুকিং' }),
    AR('AR-112', 'lazz', -6, 17, 'payment', -700, { method: 'bKash', status: 'received', note: 'বুকিংয়ের সময় টাকা দেওয়া' }),
    AR('AR-113', 'lazz', -2, 16, 'consult', 400, { patientId: 'pt1', mode: 'review', note: 'বুকিং' }),
    AR('AR-114', 'lazz', -2, 16, 'payment', -400, { method: 'bKash', status: 'received', note: 'বুকিংয়ের সময় টাকা দেওয়া' }),
    AR('AR-121', 'p1', -16, 11, 'consult', 700, { patientId: 'pt4', mode: 'video', note: 'Assisted video' }),
    AR('AR-122', 'p1', -15, 18, 'payment', -700, { method: 'bKash', status: 'received', note: 'শোধ' }),
    AR('AR-123', 'p1', -10, 12, 'consult', 700, { patientId: 'pt5', mode: 'video', note: 'Assisted video — সাপ্তাহিক শোধ বাকি' }),
    AR('AR-124', 'p1', -3, 10, 'consult', 400, { patientId: 'pt2', mode: 'review', note: 'কেস রিভিউ' }),
    // Dr. Nusrat ↔ Shifa (সীমা ছাড়া, মাসিক — agreement AG-4): ৳800 unpaid for more than 30 days → the 30-day alert + pause.
    AR('AR-131', 'shifa', -41, 19, 'consult', 800, { doctorId: 'd2', patientId: 'pt4', mode: 'video', note: 'শিশু রোগী — Care Desk' }),
    AR('AR-132', 'shifa', -36, 18, 'consult', 500, { doctorId: 'd2', patientId: 'pt5', mode: 'review', note: 'কেস রিভিউ' }),
    AR('AR-133', 'shifa', -20, 12, 'payment', -500, { doctorId: 'd2', method: 'bKash', status: 'received', note: 'কিছু টাকা দিলেন' }),
];

/**
 * Visit fee rule (auto-applied): inside the doctor's free follow-up window → ৳0;
 * within 30 days → published follow-up fee; otherwise the regular fee for that mode.
 * Returns { fee, rule: new|free_followup|followup|regular, days, label }.
 */
// chamberId: the place (each chamber may have its own fee — lib/booking.js chamberFee); none → the default chamber fee.
export function feeFor(s, doctor, patientId, mode = 'chamber', chamberId) {
    const f = doctor?.fees || {};
    const ch = chamberId && (doctor?.chambers || []).find((c) => c.id === chamberId);
    // Audio-only has its own fee when the doctor sets one (usually less than video); otherwise the video fee.
    const base = (mode === 'chamber' ? (ch ? chamberFee(doctor, ch) : f.chamber) : mode === 'review' ? f.review : mode === 'audio' ? f.audio || f.video : f.video) ?? f.chamber ?? 0;
    const last = [
        ...(s.appointments || []).filter((a) => a.doctorId === doctor?.id && a.patientId === patientId && a.status === 'done').map((a) => a.at),
        ...(s.doc_visits || []).filter((v) => v.doctorId === doctor?.id && v.patientId === patientId && v.status === 'done').map((v) => v.at),
    ]
        .sort()
        .pop();
    if (!last) return { fee: base, rule: 'new', days: null, label: 'নতুন রোগী — রেগুলার ফি' };
    const days = Math.max(0, Math.floor((Date.now() - new Date(last)) / 864e5));
    const win = Number(f.freeWindowDays) || 0;
    // the reason only (the screen already says ফ্রি / ফলো-আপ ফি), Bangla digits — field review 2026-11-23
    const bnN = bnNum;
    const seen = days === 0 ? 'আজই দেখিয়েছেন' : `${bnN(days)} দিন আগে দেখিয়েছেন`;
    if (win && days <= win) return { fee: 0, rule: 'free_followup', days, label: `${seen} — ${bnN(win)} দিনের মধ্যে আবার দেখানো ফ্রি` };
    if (f.followup && days <= 30) return { fee: Math.min(f.followup, base || f.followup), rule: 'followup', days, label: `${seen} — ৩০ দিনের মধ্যে ফলো-আপ ফি` };
    return { fee: base, rule: 'regular', days, label: `রেগুলার ফি — শেষ ভিজিট ${bnN(days)} দিন আগে` };
}

const consultSeed = [
    // Dr. Mahmudul Hasan
    { id: 'CN-1001', doctorId: 'd1', patientId: 'pt1', kind: 'chamber', fee: 500, channel: 'cash', state: 'COMPLETED', at: at(0, 18, 0), apptId: 'AP-901' },
    { id: 'CN-0994', doctorId: 'd1', patientId: 'pt5', kind: 'video', fee: 700, channel: 'platform', paidBy: 'patient', method: 'bKash', state: 'SETTLED', at: at(-6, 21, 50) },
    { id: 'CN-0990', doctorId: 'd1', patientId: 'pt2', kind: 'video', fee: 700, channel: 'platform', paidBy: 'patient', method: 'Card', state: 'SETTLED', at: at(-8, 22, 0) },
    { id: 'CN-0987', doctorId: 'd1', patientId: 'pt6', kind: 'second_opinion', fee: 400, channel: 'platform', paidBy: 'pharmacy', method: 'Credit', state: 'SETTLEMENT_PENDING', at: at(-2, 20, 30) },
    { id: 'CN-0985', doctorId: 'd1', patientId: 'pt3', kind: 'video', fee: 700, channel: 'platform', paidBy: 'patient', method: 'bKash', state: 'PATIENT_NO_SHOW', at: at(-3, 22, 15), note: 'Cancellation policy: 50% charged' },
    { id: 'CN-0981', doctorId: 'd1', patientId: 'pt2', kind: 'video', fee: 700, channel: 'platform', paidBy: 'patient', method: 'Nagad', state: 'REFUNDED', at: at(-5, 21, 40), note: 'Video failed (technical) — full refund' },
    { id: 'CN-1002', doctorId: 'd1', patientId: 'pt5', kind: 'video', fee: 700, channel: 'platform', paidBy: 'patient', method: 'bKash', state: 'PAID', at: at(0, 21, 45), apptId: 'AP-904' },
    { id: 'CN-1004', doctorId: 'd1', patientId: 'pt2', kind: 'video', fee: 700, channel: 'platform', paidBy: 'patient', method: 'Cash@Shifa', state: 'COMPLETED', at: at(0, 11, 15), apptId: 'AP-907', caseId: 'CC-10294' },
    // Dr. Nusrat Jahan
    { id: 'CN-1003', doctorId: 'd2', patientId: 'pt4', kind: 'video', fee: 800, channel: 'platform', paidBy: 'provider', method: 'bKash', state: 'PAID', at: at(0, 20, 20), apptId: 'AP-905', caseId: 'CC-10291' },
    { id: 'CN-0979', doctorId: 'd2', patientId: 'pt4', kind: 'review', fee: 500, channel: 'platform', paidBy: 'patient', method: 'bKash', state: 'SETTLED', at: at(-9, 20, 0) },
    { id: 'CN-0975', doctorId: 'd2', patientId: 'pt3', kind: 'video', fee: 800, channel: 'platform', paidBy: 'patient', method: 'Card', state: 'SETTLED', at: at(-12, 21, 0) },
    // Dr. Farhana Akter — doctor did not join (twice in 30 days → warning + admin report row) → full ৳500 back to Nasrin as credit (no wallet top-up).
    { id: 'CN-0961', doctorId: 'd3', patientId: 'pt3', kind: 'review', fee: 500, channel: 'platform', paidBy: 'patient', method: 'bKash', state: 'DOCTOR_NO_SHOW', refundState: 'REFUNDED', at: at(-3, 21, 0), apptId: 'AP-899', refundTo: 'credit', note: 'ডাক্তার যোগ দেননি — পুরো ৳500 রোগীর ক্রেডিটে' },
    { id: 'CN-0952', doctorId: 'd3', patientId: 'pt6', kind: 'video', fee: 800, channel: 'platform', paidBy: 'patient', method: 'Nagad', state: 'DOCTOR_NO_SHOW', refundState: 'REFUNDED', at: at(-14, 20, 0), refundTo: 'source', note: 'ডাক্তার যোগ দেননি — Nagad-এ ফেরত' },
    // Nasrin's AI case → Dr. Nusrat (Ayaan), paid by bKash at booking.
    { id: 'CN-1010', doctorId: 'd2', patientId: 'pt4', kind: 'video', fee: 800, channel: 'platform', paidBy: 'patient', method: 'bKash', state: 'PAID', at: at(1, 20, 20), apptId: 'AP-910', caseId: 'CC-10321' },
    // Md. Abdur Rahim (provider — chamber cash only)
    { id: 'CN-0970', doctorId: 'p1', patientId: 'pt4', kind: 'chamber', fee: 100, channel: 'cash', state: 'COMPLETED', at: at(0, 10, 5) },
    { id: 'CN-0966', doctorId: 'p1', patientId: 'pt5', kind: 'chamber', fee: 100, channel: 'cash', state: 'COMPLETED', at: at(-1, 11, 20) },
];

export default {
    seed: () => ({
        doc_current: 'd1',
        doc_catalog: [
            { id: 201, brand: 'Moxacil 500', nameBn: 'মক্সাসিল ৫০০', aliases: ['moxacil', 'amoxil'], generic: 'Amoxicillin', genericBn: 'অ্যামোক্সিসিলিন', drugClass: 'Penicillin', strength: '500 mg', form: 'Capsule', company: 'Square', category: 'Antibiotic', pack: cap(100, 10), mrp: 9, rx: true, catalogOnly: true },
            { id: 202, brand: 'Ciprocin 500', nameBn: 'সিপ্রোসিন ৫০০', aliases: ['cipro', 'সিপ্রো'], generic: 'Ciprofloxacin', genericBn: 'সিপ্রোফ্লক্সাসিন', drugClass: 'Fluoroquinolone', strength: '500 mg', form: 'Tablet', company: 'Square', category: 'Antibiotic', pack: tab(100, 10), mrp: 15, rx: true, catalogOnly: true },
            { id: 203, brand: 'Sabitar 4', nameBn: 'সাবিটার ৪', aliases: ['sabitar', 'salbutamol tab'], generic: 'Salbutamol', genericBn: 'সালবিউটামল', drugClass: 'Bronchodilator', strength: '4 mg', form: 'Tablet', company: 'Square', category: 'Respiratory', pack: tab(100, 10), mrp: 0.8, rx: true, catalogOnly: true },
        ],
        doc_visits: [
            {
                id: 'VS-301', apptId: 'AP-901', doctorId: 'd1', patientId: 'pt1', at: at(-1, 19, 0), status: 'done', rxId: 'RX-26-8K4P72',
                complaint: 'জ্বর, গা ব্যথা ৩ দিন; গ্যাস্ট্রিক', history: 'Type 2 DM — Metformin চলছে। Penicillin-এ অ্যালার্জি।',
                vitals: { bp: '130/85', pulse: '92', temp: '101', spo2: '98', weight: '72', glucose: '8.4' }, attachments: [], notes: '', chat: [],
            },
            {
                id: 'VS-288', apptId: null, doctorId: 'd1', patientId: 'pt5', at: at(-6, 21, 50), status: 'done', rxId: 'RX-26-3QW9D1', mode: 'video',
                complaint: 'নিয়মিত চেকআপ — উচ্চ রক্তচাপ, ডায়াবেটিস', history: 'HTN 8 বছর, DM 5 বছর',
                vitals: { bp: '140/90', pulse: '78', temp: '', spo2: '97', weight: '66', glucose: '9.1' }, attachments: ['HbA1c report.pdf'], notes: '', chat: [],
            },
            {
                id: 'VS-305', apptId: null, doctorId: 'p1', patientId: 'pt4', at: at(0, 10, 5), status: 'done', caseId: 'CC-10291',
                complaint: 'জ্বর ৪ দিন, আজ থেকে বমি, খাবার কম খাচ্ছে', history: 'আগে বড় অসুখ নেই। টিকা আপডেট।',
                vitals: { bp: '', pulse: '112', temp: '102.2', spo2: '97', weight: '24', glucose: '' }, attachments: ['CBC.pdf', 'Photo.jpg'], notes: 'শিশু দুর্বল, পানি কম খাচ্ছে।', chat: [],
            },
            {
                id: 'VS-310', apptId: 'AP-907', doctorId: 'd1', patientId: 'pt2', at: at(0, 11, 15), status: 'done', mode: 'video', caseId: 'CC-10294', rxId: 'RX-26-5TR4K9', assist: 'pharmacy',
                complaint: 'জ্বর ৪ দিন, গলা ব্যথা', history: '', vitals: { bp: '', pulse: '', temp: '101.2', spo2: '', weight: '61', glucose: '' }, attachments: [], notes: '',
                chat: [{ from: 'pharmacy', text: 'আসসালামু আলাইকুম ডাক্তার, Shifa Pharmacy থেকে বলছি — রোগী পাশে বসে আছেন।', at: at(0, 11, 16) }],
            },
        ],
        doc_reports: [
            { id: 'RP-11', patientId: 'pt1', name: 'CBC', result: 'WBC 4.1, Platelet 1.9 lakh — normal', at: at(-1, 12, 0), file: 'CBC_AbdulKarim.pdf' },
            { id: 'RP-12', patientId: 'pt5', name: 'HbA1c', result: '7.8 %', at: at(-7, 10, 0), file: 'HbA1c.pdf' },
            { id: 'RP-13', patientId: 'pt4', name: 'CBC', result: 'WBC 11.8, Platelet 1.6 lakh', at: at(0, 9, 40), file: 'CBC.pdf' },
            { id: 'RP-14', patientId: 'pt6', name: 'Chest X-ray', result: 'No active lesion', at: at(-30, 11, 0), file: 'CXR.jpg' },
        ],
        doc_templates: [
            {
                id: 'TP-1', doctorId: 'd1', name: 'Viral fever (adult)', diagnosis: 'Viral fever',
                items: [
                    { medicineId: 1, doseQty: 1, perDay: 3, timing: 'খাবারের পরে', days: 5, route: 'Oral', instruction: 'জ্বর ১০০°F-এর বেশি হলে' },
                    { medicineId: 6, doseQty: 1, perDay: 1, timing: 'রাতে শোয়ার আগে', days: 7, route: 'Oral', instruction: '' },
                ],
                tests: ['CBC', 'Dengue NS1'], advice: 'প্রচুর পানি পান করুন। বিশ্রাম নিন।', followUpDays: 5,
            },
            {
                id: 'TP-2', doctorId: 'd1', name: 'Dyspepsia', diagnosis: 'Dyspepsia',
                items: [{ medicineId: 3, doseQty: 1, perDay: 2, timing: 'খাবারের আগে', days: 14, route: 'Oral', instruction: 'খাবারের ৩০ মিনিট আগে' }],
                tests: [], advice: 'তেল-মশলা কম খাবেন, রাতে দেরিতে খাবেন না।', followUpDays: 14,
            },
            {
                id: 'TP-3', doctorId: 'd2', name: 'Paediatric fever + vomiting', diagnosis: 'Acute febrile illness',
                items: [
                    { medicineId: 12, doseQty: 5, perDay: 3, timing: 'খাবারের পরে', days: 5, route: 'Oral', instruction: '৫ ml (১ চামচ) — ৬ ঘণ্টা পরপর' },
                    { medicineId: 13, doseQty: 1, perDay: 3, timing: 'বমির পরে', days: 3, route: 'Oral', instruction: '১ প্যাকেট আধা লিটার পানিতে' },
                ],
                tests: ['CBC', 'Urine R/E'], advice: 'অল্প অল্প করে বারবার তরল খাওয়ান।', followUpDays: 3,
            },
        ],
        doc_layouts: {
            d1: { paper: 'A5', header: 'Dr. Mahmudul Hasan', sub: 'MBBS, FCPS (Medicine) · BMDC A-45210', chamber: 'Shifa Pharmacy Chamber, Mirpur 10 · শনি, সোম, বুধ 6–9 PM', footer: 'পরবর্তী সাক্ষাতে প্রেসক্রিপশন সাথে আনবেন।', accent: 'teal', showQr: true, showLogo: true },
            d2: { paper: 'A4', header: 'Dr. Nusrat Jahan', sub: 'MBBS, DCH, FCPS (Paediatrics) · BMDC A-38817', chamber: 'Online consultation · রবি–বৃহস্পতি 8–10 PM', footer: 'জরুরি হলে নিকটস্থ হাসপাতালে যান।', accent: 'violet', showQr: true, showLogo: false },
            p1: { paper: 'A5', header: 'Md. Abdur Rahim', sub: 'Healthcare Provider (পল্লী চিকিৎসক) · LMAF', chamber: 'Rahman Pharmacy, Station Market, Mithapukur', footer: 'এটি প্রেসক্রিপশন নয় — Clinical Recommendation', accent: 'amber', showQr: false, showLogo: false },
        },
        // Commission snapshot per consult (Dr. Mahmudul = ডাক্তার প্রো → 0%; everyone else Free → the default commission).
        doc_consults: consultSeed.map((c) => (c.channel === 'platform' ? { ...c, platformRate: c.doctorId === 'd1' ? 0 : feesOf(null).commissionPct / 100 } : c)),
        doc_plans: { d1: 'pro', d2: 'free', d3: 'free', d4: 'free', p1: 'free' },
        doc_payouts: [{ id: 'PO-71', doctorId: 'd1', amount: 1200, method: 'bKash', account: '01711-xxx-290', status: 'paid', at: at(-4, 11, 0) }],
        doc_connections: [
            { doctorId: 'd1', pharmacyId: 'shifa', preferred: true, creditLimit: 5000 },
            { doctorId: 'd1', pharmacyId: 'lazz', preferred: false, creditLimit: 3000 },
            { doctorId: 'd2', pharmacyId: 'lazz', preferred: true, creditLimit: 2000 },
            { doctorId: 'p1', pharmacyId: 'rahman', preferred: true, creditLimit: 4000 },
        ],
        doc_credit: [
            { id: 'CR-21', doctorId: 'd1', pharmacyId: 'shifa', amount: 620, type: 'order', ref: 'ORD-480', at: at(-3, 13, 0), note: 'Abdul Karim — রোগীর কাছ থেকে নগদ নেওয়া' },
            { id: 'CR-18', doctorId: 'p1', pharmacyId: 'rahman', amount: 1450, type: 'order', ref: 'ORD-466', at: at(-6, 12, 0), note: '৩ রোগী — সপ্তাহ শেষে সেটেল' },
            { id: 'CR-19', doctorId: 'p1', pharmacyId: 'rahman', amount: -1000, type: 'settlement', ref: 'Cash', at: at(-2, 18, 0), note: 'কিছু টাকা দেওয়া' },
        ],
        doc_referrals: [
            {
                id: 'RF-09', doctorId: 'd1', patientId: 'pt6', type: 'hospital', to: 'National Institute of Diseases of the Chest & Hospital (NIDCH), Mohakhali', reason: 'Asthma — repeated exacerbation, needs pulmonology work-up',
                summary: 'Jamal Uddin, 52 M · Asthma · SpO2 95% · Inhaler adherence poor', status: 'sent', at: at(-10, 20, 0),
            },
        ],
        doc_seeded: {},
        doc_partners: [
            // PR-1 / PR-4 terms come from the accepted agreements in gr_agreements (AG-2, AG-4): সীমা ছাড়া, মাসিক.
            { id: 'PR-1', doctorId: 'd1', partnerType: 'pharmacy', partnerId: 'shifa', verified: true, connected: true, credit: true, unlimited: true, limit: 0, cycle: 'monthly', since: at(-210, 10), note: 'চেম্বার এই ফার্মেসিতে' },
            { id: 'PR-2', doctorId: 'd1', partnerType: 'pharmacy', partnerId: 'lazz', verified: false, connected: true, credit: false, limit: 0, cycle: 'weekly', since: at(-20, 10), note: 'ড্রাগ লাইসেন্স যাচাই বাকি' },
            { id: 'PR-3', doctorId: 'd1', partnerType: 'provider', partnerId: 'p1', verified: true, connected: true, credit: true, limit: 3000, cycle: 'weekly', since: at(-60, 10), note: 'Mithapukur — Assisted video' },
            { id: 'PR-4', doctorId: 'd2', partnerType: 'pharmacy', partnerId: 'shifa', verified: true, connected: true, credit: true, unlimited: true, limit: 0, cycle: 'monthly', since: at(-60, 10), note: 'শিশু রোগীর রেফারেল' },
            { id: 'PR-5', doctorId: 'd2', partnerType: 'provider', partnerId: 'p1', verified: true, connected: true, credit: false, limit: 0, cycle: 'monthly', since: at(-40, 10) },
            { id: 'PR-6', doctorId: 'd2', partnerType: 'doctor', partnerId: 'd1', verified: true, connected: true, credit: true, limit: 4000, cycle: 'monthly', since: at(-90, 10), note: 'Doctor ↔ Doctor রেফারেল' },
        ],
        doc_accountRows: accountSeed,
        doc_favs: {
            d1: {
                complaint: ['জ্বর ৩ দিন', 'শুকনো কাশি', 'বুক জ্বালাপোড়া', 'মাথা ব্যথা'],
                oe: ['Anaemia (-), Jaundice (-), Oedema (-)', 'Chest: B/L vesicular breath sound, no added sound', 'Abdomen: soft, epigastric tenderness (+)', 'Throat: congested'],
                advice: ['প্রচুর পানি পান করুন', 'পূর্ণ বিশ্রাম নিন', 'ওষুধের কোর্স শেষ করবেন'],
                diet: ['তেল-মশলা ও ভাজাপোড়া কম খাবেন', 'চিনি ও মিষ্টি জাতীয় খাবার এড়িয়ে চলুন', 'লবণ কম খাবেন (দিনে ১ চা-চামচের কম)'],
                tests: ['CBC', 'RBS', 'Dengue NS1'],
            },
            d2: {
                complaint: ['জ্বর', 'বমি', 'পাতলা পায়খানা'],
                oe: ['Dehydration: some', 'Chest: clear', 'Throat: congested'],
                advice: ['অল্প অল্প করে বারবার তরল খাওয়ান', 'বুকের দুধ চালিয়ে যান'],
                diet: ['খিচুড়ি, কলা, ডাবের পানি দিন'],
                tests: ['CBC', 'Urine R/E'],
            },
        },
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        const patch = (key, fn) => setState((s) => ({ ...s, [key]: fn(s[key]) }));
        const doctorOf = (s, id) => s.doctors.find((d) => d.id === id);

        const addConsult = (s, row) => {
            if (row.apptId && s.doc_consults.some((c) => c.apptId === row.apptId)) return s.doc_consults;
            return [{ id: nextId('CN'), at: now(), ...row }, ...s.doc_consults];
        };

        return {
            /* ---------- account ---------- */
            doc_switch: (doctorId) => {
                setState((s) => ({ ...s, doc_current: doctorId }));
                const d = getState().doctors.find((x) => x.id === doctorId);
                if (d) notify(`${d.name} হিসেবে দেখছেন`);
            },

            /** Lazily create demo serials for accounts that have none today (provider chamber). */
            doc_ensureDemo: (doctorId) => {
                const s0 = getState();
                if (s0.doc_seeded?.[doctorId]) return;
                if (doctorId !== 'p1') {
                    setState((s) => ({ ...s, doc_seeded: { ...s.doc_seeded, [doctorId]: true } }));
                    return;
                }
                setState((s) => ({
                    ...s,
                    doc_seeded: { ...s.doc_seeded, p1: true },
                    appointments: [
                        ...s.appointments,
                        { id: nextId('AP'), doctorId: 'p1', patientId: 'pt4', mode: 'chamber', chamberId: 'c6', at: at(0, 10, 0), serial: 1, status: 'done', fee: 100, paid: true, caseId: 'CC-10291' },
                        { id: nextId('AP'), doctorId: 'p1', patientId: 'pt5', mode: 'chamber', chamberId: 'c6', at: at(0, 10, 20), serial: 2, status: 'waiting', fee: 100, paid: false },
                        { id: nextId('AP'), doctorId: 'p1', patientId: 'pt2', mode: 'chamber', chamberId: 'c6', at: at(0, 10, 40), serial: 3, status: 'waiting', fee: 100, paid: false },
                    ],
                }));
            },

            /* ---------- doctor profile / schedule / fees ---------- */
            doc_updateDoctor: (doctorId, changes0, msg) => {
                // _credential: degree / BMDC / main department changed. Admin's rule decides: check first, or save now
                const { _credential, ...rest } = changes0;
                const strict = !!getState().adm_verifyRules?.doctorDegreeCheck;
                const changes = _credential && strict ? { ...rest, verified: false } : rest;
                setState((s) => {
                    const d0 = s.doctors.find((d) => d.id === doctorId);
                    const next = { ...s, doctors: s.doctors.map((d) => (d.id === doctorId ? { ...d, ...changes } : d)) };
                    // a credential change (degree / BMDC / main department) un-verifies → the check goes to Admin's queue
                    // (one open row per doctor — a second change updates it), so the doctor is never stuck at "যাচাই চলছে"
                    if ((!_credential && changes.verified !== false) || !d0) return next;
                    const d = next.doctors.find((x) => x.id === doctorId);
                    const row = { kind: 'doctor', name: d.name, orgId: doctorId, ref: `BMDC ${d.bmdc || '—'} · ${d.degrees}`, note: strict ? 'প্রোফাইলে ডিগ্রি / প্রধান বিভাগ বদলেছে — কাগজ মিলিয়ে দেখুন' : 'শুধু দেখার জন্য — ডিগ্রি / প্রধান বিভাগ বদলেছে, প্রোফাইলে সাথে সাথে দেখাচ্ছে। ভুল হলে বাতিল করুন (যাচাই চিহ্ন উঠে যাবে)।', info: !strict, // the papers Admin must open before approving: uploaded ones, else BMDC + one certificate per degree
                    docs: d.documents?.length ? d.documents.map((x) => x.name) : ['bmdc-certificate.pdf', ...(d.education || []).map((e) => `${String(e.degree).toLowerCase().replace(/\W+/g, '-')}-certificate.pdf`)], at: new Date().toISOString(), status: 'pending' };
                    const open = (s.adm_verifications || []).find((v) => v.kind === 'doctor' && v.orgId === doctorId && v.status === 'pending');
                    return { ...next, adm_verifications: open ? s.adm_verifications.map((v) => (v.id === open.id ? { ...v, ...row } : v)) : [{ id: nextId('VR'), ...row }, ...(s.adm_verifications || [])] };
                });
                if (msg !== false) notify(msg || 'সেভ হয়েছে');
            },

            doc_setAvailableNow: (doctorId, on) => {
                setState((s) => ({ ...s, doctors: s.doctors.map((d) => (d.id === doctorId ? { ...d, availableNow: on } : d)) }));
                notify(on ? 'Available Now চালু — রোগী/প্রোভাইডার এখনই কনসাল্ট চাইতে পারবে' : 'Available Now বন্ধ');
            },

            /* ---------- patients ---------- */
            doc_addPatient: (p) => {
                const id = nextId('pt');
                setState((s) => ({ ...s, patients: [...s.patients, { allergies: [], chronic: [], memberCode: `NK${Math.floor(10000000 + Math.random() * 89999999)}`, ...p, id }] }));
                notify('রোগী যোগ হয়েছে');
                return id;
            },

            doc_updatePatient: (patientId, changes) => setState((s) => ({ ...s, patients: s.patients.map((p) => (p.id === patientId ? { ...p, ...changes } : p)) })),

            doc_addReport: (report) => {
                patch('doc_reports', (r) => [{ id: nextId('RP'), at: now(), ...report }, ...r]);
                notify('রিপোর্ট যোগ হয়েছে');
            },

            /* ---------- queue ---------- */
            /** Walk-in serial (or ad-hoc consultation). Returns appointment id. */
            doc_addWalkIn: ({ doctorId, patientId, mode = 'chamber', status = 'waiting', chamberId }) => {
                const id = nextId('AP');
                setState((s) => {
                    const d = doctorOf(s, doctorId);
                    // The chamber the doctor actually sits in today (not just the first one), unless one is given.
                    const physical = d.chambers.filter((c) => !isOnline(c));
                    const todayCh = physical.find((c) => dayPlan(d, c, new Date().toISOString(), s.appointments, { now: new Date(new Date().setHours(0, 0, 0, 0)) }).sits);
                    const chamber = d.chambers.find((c) => c.id === chamberId) || (mode === 'chamber' ? todayCh || physical[0] : onlineChamber(d)) || d.chambers[0];
                    const at = now();
                    // Same serial count as the pharmacy desk and the booking screens (per chamber, per day) — no duplicate numbers.
                    const serial = serialFor(s.appointments, { doctorId, chamberId: chamber?.id, at, mode });
                    const rule = feeFor(s, d, patientId, mode);
                    return {
                        ...s,
                        appointments: [
                            ...s.appointments,
                            { id, doctorId, patientId, mode, chamberId: chamber?.id, at, serial, status, fee: rule.fee, feeRule: rule.rule, feeNote: rule.label, paid: rule.fee === 0, walkIn: true, via: 'walkin', addedBy: 'doctor' },
                        ],
                    };
                });
                const r = feeFor(getState(), doctorOf(getState(), doctorId), patientId, mode);
                notify(r.rule === 'free_followup' ? `সিরিয়াল যোগ — ${r.label}` : 'সিরিয়াল যোগ হয়েছে');
                return id;
            },

            /** Own chamber: the doctor (or assistant) took the fee — cash or bKash, straight to the doctor (no platform cut). */
            doc_markPaid: (apptId, method = 'cash') => {
                setState((s) => ({ ...s, appointments: s.appointments.map((a) => (a.id === apptId ? { ...a, paid: true, paidVia: method === 'bkash' ? 'bKash (নিজের চেম্বার)' : 'ক্যাশ (নিজের চেম্বার)', paidMethod: method, paidAt: new Date().toISOString() } : a)) }));
                notify(method === 'bkash' ? 'ফি নেওয়া হয়েছে — bKash' : 'ফি নেওয়া হয়েছে — ক্যাশ');
            },

            /** Consultation finished: appointment done, visit closed, consultation state COMPLETED. */
            doc_finishAppointment: (apptId) => {
                setState((s) => {
                    const a = s.appointments.find((x) => x.id === apptId);
                    if (!a) return s;
                    const online = a.mode !== 'chamber';
                    // At a pharmacy chamber the SHOP takes the fee (its desk/খাতা + day-end settlement) — not the doctor's cash.
                    const atShop = !online && !!s.doctors.find((d) => d.id === a.doctorId)?.chambers?.find((c) => c.id === a.chamberId)?.pharmacyId;
                    // Chamber visit paid in the app → the platform pays the doctor (same payout as online).
                    const viaApp = !online && !!a.paid && a.bookerType === 'patient' && a.payAt !== 'chamber' && !a.paidMethod;
                    return {
                        ...s,
                        appointments: s.appointments.map((x) => (x.id === apptId ? { ...x, status: 'done', paid: online || atShop ? x.paid : true } : x)),
                        doc_visits: s.doc_visits.map((v) => (v.apptId === apptId ? { ...v, status: 'done' } : v)),
                        doc_consults: s.doc_consults.some((c) => c.apptId === apptId)
                            ? s.doc_consults.map((c) => (c.apptId === apptId && ['PAID', 'IN_PROGRESS'].includes(c.state) ? { ...c, state: 'COMPLETED' } : c))
                            : addConsult(s, { doctorId: a.doctorId, patientId: a.patientId, kind: ['free_followup', 'followup'].includes(a.feeRule) ? 'followup' : online ? (a.mode === 'review' ? 'review' : 'video') : 'chamber', fee: a.fee || 0, channel: online || viaApp ? 'platform' : atShop ? 'shop' : 'cash', state: 'COMPLETED', apptId, ...(online ? {} : { chamberId: a.chamberId }), caseId: a.caseId, note: a.feeNote, ...(online ? { platformRate: a.bookingFee?.commissionRate ?? platformRateOf(s, a.doctorId) } : {}), ...(a.bookingFee ? { bookingFee: a.bookingFee } : {}) }),
                    };
                });
                notify('কনসাল্টেশন শেষ');
            },

            /* ---------- consultation workspace ---------- */
            doc_startVisit: (apptId) => {
                const s0 = getState();
                if (s0.doc_visits.some((v) => v.apptId === apptId)) return;
                const a = s0.appointments.find((x) => x.id === apptId);
                if (!a) return;
                const cc = a.caseId ? s0.careCases.find((c) => c.id === a.caseId) : null;
                // "101–102°F" → "101" (take the lower end of a range); "130/85" stays "130/85".
                const num = (v) => (v == null ? '' : String(v).split(/[–—-]/)[0].replace(/[^\d./]/g, ''));
                // Who sits with the patient depends on who opened the case: a provider (p1…), a pharmacy (assisted at the
                // counter, unless the patient joins on their own phone), or nobody (patient's own AI check).
                const opener = cc?.openedBy || '';
                const pharmacy = !/^p\d/.test(opener) && s0.networkPharmacies.find((p) => p.id === (a.bookedBy || opener));
                const assist = /^p\d/.test(opener) ? 'provider' : pharmacy && a.join !== 'sms' && a.mode !== 'review' ? 'pharmacy' : null;
                const hello =
                    assist === 'provider'
                        ? `আসসালামু আলাইকুম, রোগীকে নিয়ে আছি।${(cc.attachments || []).length ? ` ${cc.attachments.join(', ')} কেসে দিয়েছি।` : ''}`
                        : assist === 'pharmacy'
                          ? `আসসালামু আলাইকুম ডাক্তার, ${pharmacy.name} থেকে বলছি — রোগী পাশে বসে আছেন। AI সারাংশ আর vitals কেসে আছে।`
                          : null;
                setState((s) => {
                    if (s.doc_visits.some((v) => v.apptId === apptId)) return s;
                    return {
                        ...s,
                        appointments: s.appointments.map((x) => (x.id === apptId && ['waiting', 'confirmed'].includes(x.status) ? { ...x, status: 'in' } : x)),
                        doc_consults: s.doc_consults.map((c) => (c.apptId === apptId && c.state === 'PAID' ? { ...c, state: 'IN_PROGRESS' } : c)),
                        doc_visits: [
                            {
                                id: nextId('VS'), apptId, doctorId: a.doctorId, patientId: a.patientId, at: now(), status: 'active', mode: a.mode, caseId: a.caseId || null, assist,
                                ...(a.mode === 'audio' ? { callMode: 'audio' } : {}),
                                complaint: cc?.complaint || '', history: cc?.answers?.meds ? `চলমান ওষুধ: ${cc.answers.meds}` : '', notes: cc?.notes || '',
                                vitals: { bp: num(cc?.vitals?.bp), pulse: num(cc?.vitals?.pulse), temp: num(cc?.vitals?.temp), spo2: num(cc?.vitals?.spo2), weight: num(cc?.vitals?.weight), glucose: '' },
                                attachments: cc?.attachments || [],
                                chat: hello ? [{ from: assist, text: hello, at: now() }] : [],
                            },
                            ...s.doc_visits,
                        ],
                    };
                });
            },

            doc_saveVisit: (apptId, changes, msg) => {
                patch('doc_visits', (v) => v.map((x) => (x.apptId === apptId ? { ...x, ...changes } : x)));
                if (msg) notify(msg);
            },

            /** Video ↔ audio-only fallback (weak network). Logged in the chat so the record shows it. */
            doc_setCallMode: (apptId, callMode) => {
                patch('doc_visits', (v) =>
                    v.map((x) =>
                        x.apptId === apptId
                            ? { ...x, callMode, chat: [...(x.chat || []), { from: 'system', text: callMode === 'audio' ? 'নেটওয়ার্ক দুর্বল — অডিও-অনলি কলে বদলানো হয়েছে' : 'ভিডিও আবার চালু হয়েছে', at: now() }] }
                            : x,
                    ),
                );
                notify(callMode === 'audio' ? 'Audio-only মোড — কম ডেটায় কথা চলবে, ভিডিও বন্ধ' : 'Video আবার চালু');
            },

            /** Favourites quick-pick in the Rx builder (complaint / oe / advice / diet / tests). */
            doc_toggleFav: (doctorId, kind, text) => {
                const t = String(text || '').trim();
                if (!t) return;
                const cur = getState().doc_favs?.[doctorId]?.[kind] || [];
                const has = cur.includes(t);
                setState((s) => {
                    const mine = s.doc_favs?.[doctorId] || {};
                    const list = mine[kind] || [];
                    return { ...s, doc_favs: { ...s.doc_favs, [doctorId]: { ...mine, [kind]: has ? list.filter((x) => x !== t) : [t, ...list].slice(0, 12) } } };
                });
                notify(has ? 'Favourite থেকে সরানো হয়েছে' : '★ Favourite-এ যোগ হয়েছে');
            },

            doc_sendChat: (apptId, text, from = 'doctor') => {
                patch('doc_visits', (v) => v.map((x) => (x.apptId === apptId ? { ...x, chat: [...(x.chat || []), { from, text, at: now() }] } : x)));
                if (from === 'doctor') {
                    const replies = ['জি, এখনই দেখাচ্ছি।', 'ঠিক আছে, মেপে জানাচ্ছি।', 'বুঝেছি, ধন্যবাদ।'];
                    setTimeout(() => {
                        patch('doc_visits', (v) =>
                            v.map((x) => (x.apptId === apptId ? { ...x, chat: [...(x.chat || []), { from: x.assist || 'patient', text: replies[Math.floor(Math.random() * replies.length)], at: now() }] } : x)),
                        );
                    }, 1200);
                }
            },

            /* ---------- prescriptions ---------- */
            /** After issueRx: create the follow-up check-in defined in the Rx follow-up block. */
            /**
             * আবার পাঠান — the patient lost it, or it should go to a family member's number. 'sms' = one short SMS from the
             * doctor's SMS (metered: when it is empty the row is 'blocked'); 'app' = free notice to the app holder.
             * WhatsApp is not here: it opens on the doctor's own phone (free, nothing to log). POST /prescriptions/{id}/resend
             */
            doc_resendRx: (rxId, channel, phone) => {
                const s0 = getState();
                const rx = s0.prescriptions.find((r) => r.id === rxId);
                if (!rx) return;
                const p = s0.patients.find((x) => x.id === rx.patientId);
                const doc = s0.doctors.find((d) => d.id === rx.doctorId);
                if (channel === 'app') {
                    const acc = appHolderOf(s0, rx.patientId);
                    if (!acc) return notify('রোগী অ্যাপে নেই — SMS বা WhatsApp-এ পাঠান', 'error');
                    setState((s) => ({ ...s, ch_pushes: [{ id: nextId('PU'), at: now(), patientId: acc.id, forPatientId: rx.patientId, ref: rxId, kind: 'rx', text: `${doc?.name || 'ডাক্তার'}: আপনার প্রেসক্রিপশন (${rx.code})` }, ...(s.ch_pushes || [])] }));
                    return notify('অ্যাপে আবার পাঠানো হলো (ফ্রি)', 'success');
                }
                // the wallet decides (store meterSms marks it 'blocked' when empty) — say it before, not after
                if (walletOf(s0, `doc:${rx.doctorId}`).empty) return notify('SMS শেষ — যায়নি। WhatsApp-এ পাঠান বা কাগজ দিন', 'error');
                setState((s) => ({ ...s, sales_smsLog: [{ id: nextId('SMS'), at: now(), to: p?.name, phone: phone || p?.phone, kind: 'rx', ref: rxId, resend: true, text: rxSmsText(rx, doc) }, ...(s.sales_smsLog || [])] }));
                notify('SMS আবার পাঠানো হলো — ১টা SMS', 'success');
            },

            doc_afterIssue: (rxId) => {
                // On the app (own or a family account) → a free app notice; the Rx is already in their app.
                // No app (many chamber patients) → ONE plain SMS with the code and when to take what (owner's SMS rule).
                setState((s) => {
                    const rx = s.prescriptions.find((r) => r.id === rxId);
                    const p = rx && s.patients.find((x) => x.id === rx.patientId);
                    if (!rx || (s.sales_smsLog || []).some((m) => m.ref === rxId && m.kind === 'rx') || (s.ch_pushes || []).some((m) => m.ref === rxId && m.kind === 'rx')) return s;
                    const doc = s.doctors.find((d) => d.id === rx.doctorId);
                    const acc = appHolderOf(s, rx.patientId);
                    if (acc) return { ...s, ch_pushes: [{ id: nextId('PU'), at: now(), patientId: acc.id, forPatientId: rx.patientId, ref: rxId, kind: 'rx', text: `${doc?.name || 'ডাক্তার'}: নতুন প্রেসক্রিপশন (${rx.code}) — ওষুধের সময় অ্যাপে মনে করানো হবে` }, ...(s.ch_pushes || [])] };
                    if (!p?.phone) return s;
                    return { ...s, sales_smsLog: [{ id: nextId('SMS'), at: now(), to: p.name, phone: p.phone, kind: 'rx', ref: rxId, text: rxSmsText(rx, doc) }, ...(s.sales_smsLog || [])] };
                });
                setState((s) => {
                    const rx = s.prescriptions.find((r) => r.id === rxId);
                    if (!rx || !rx.followUpDays) return s;
                    const due = new Date();
                    due.setHours(0, 0, 0, 0);
                    due.setDate(due.getDate() + Number(rx.followUpDays));
                    const fu = rx.followUp || {};
                    // Assisted consult (rural provider sat with the patient): the follow-up goes back to that provider,
                    // who escalates to the prescriber if needed.
                    const back = rx.assistedBy && s.doctors.some((d) => d.id === rx.assistedBy && d.type === 'provider') ? rx.assistedBy : null;
                    return {
                        ...s,
                        followups: [
                            { id: nextId('FU'), rxId, patientId: rx.patientId, doctorId: back || rx.doctorId, prescribedBy: back ? rx.doctorId : undefined, caseId: rx.caseId || undefined, due: localDay(due), method: fu.method || 'message', status: 'scheduled', ask: fu.ask || ['Symptoms'], escalate: fu.escalate || [] },
                            ...s.followups,
                        ],
                        careCases:
                            back && rx.caseId
                                ? s.careCases.map((c) => (c.id === rx.caseId ? { ...c, timeline: [...(c.timeline || []), { at: now(), text: `ফলো-আপ ${rx.followUpDays} দিন পর — ফিরে যাবে ${s.doctors.find((d) => d.id === back)?.name}-এর কাছে` }] } : c))
                                : s.careCases,
                        doc_visits: rx.apptId ? s.doc_visits.map((v) => (v.apptId === rx.apptId ? { ...v, rxId } : v)) : s.doc_visits,
                    };
                });
            },

            /**
             * "ফিরিয়ে নিন" — the few seconds after a one-tap issue (owner 2026-11-18: no "are you sure?" every patient).
             * The Rx goes back to draft, its follow-up check-in and its code SMS are taken back. Real build: the SMS / app
             * notice waits in the queue for ~10 s (delayed job) so nothing has left yet; after that, undo is not offered.
             */
            doc_undoIssue: (rxId) => {
                setState((s) => ({
                    ...s,
                    prescriptions: s.prescriptions.map((r) => (r.id === rxId && r.status === 'issued' ? { ...r, status: 'draft', issuedAt: null } : r)),
                    followups: s.followups.filter((f) => !(f.rxId === rxId && f.status === 'scheduled')),
                    sales_smsLog: (s.sales_smsLog || []).filter((m) => !(m.ref === rxId && m.kind === 'rx')),
                    doc_visits: s.doc_visits.map((v) => (v.rxId === rxId ? { ...v, rxId: undefined } : v)),
                }));
                notify('ফিরিয়ে নেওয়া হলো — প্রেসক্রিপশন আবার খসড়ায়, রোগীর কাছে কিছু যায়নি');
            },

            /** Follow-up day (AutoRunner): one SMS "কেমন আছেন? ১/২/৩" — the reply lands in the doctor's ফলো-আপ list. */
            doc_followupSms: (fuId) => {
                setState((s) => {
                    const f = s.followups.find((x) => x.id === fuId);
                    const p = f && s.patients.find((x) => x.id === f.patientId);
                    if (!f || f.smsAt) return s;
                    const doc = s.doctors.find((d) => d.id === f.doctorId);
                    // on the app (themself or the family account) → the app asks (Home check-in) + a free notification;
                    // off the app → the SMS (safety: "খারাপ" must reach the doctor even without the app)
                    const holder = appHolderOf(s, f.patientId);
                    if (holder) {
                        const who = holder.id !== f.patientId ? `${p?.name || 'রোগী'}: ` : '';
                        return {
                            ...s,
                            followups: s.followups.map((x) => (x.id === fuId ? { ...x, smsAt: now(), via: 'app' } : x)),
                            ch_pushes: [{ id: nextId('PU'), at: now(), patientId: holder.id, forPatientId: f.patientId, kind: 'followup', text: `${who}${doc?.name || 'ডাক্তার'} জানতে চান — আজ কেমন আছেন? হোমে এক চাপে উত্তর দিন।` }, ...(s.ch_pushes || [])],
                        };
                    }
                    const text = `${doc?.name || 'ডাক্তার'}: আজ আপনার ফলো-আপের দিন। এখন কেমন আছেন? উত্তরে লিখুন ১ = ভালো, ২ = আগের মতো, ৩ = খারাপ। খারাপ হলে ডাক্তার সাথে সাথে জানবেন। আবার দেখাতে: care.app/d/${f.doctorId}`;
                    return {
                        ...s,
                        followups: s.followups.map((x) => (x.id === fuId ? { ...x, smsAt: now() } : x)),
                        sales_smsLog: p?.phone ? [{ id: nextId('SMS'), at: now(), to: p.name, phone: p.phone, kind: 'followup', ref: fuId, text }, ...(s.sales_smsLog || [])] : s.sales_smsLog,
                    };
                });
            },

            doc_saveTemplate: (tpl) => {
                patch('doc_templates', (t) => [{ ...tpl, id: nextId('TP') }, ...t]);
                notify('Clinical template সেভ হয়েছে');
            },
            doc_deleteTemplate: (id) => {
                patch('doc_templates', (t) => t.filter((x) => x.id !== id));
                notify('Template মুছে ফেলা হয়েছে');
            },
            doc_saveLayout: (doctorId, layout) => {
                patch('doc_layouts', (l) => ({ ...l, [doctorId]: layout }));
                notify('Layout template সেভ হয়েছে');
            },
            doc_deleteRx: (rxId) => {
                setState((s) => ({ ...s, prescriptions: s.prescriptions.filter((r) => !(r.id === rxId && r.status !== 'issued')) }));
                notify('Draft মুছে ফেলা হয়েছে');
            },

            /* ---------- specialist network ---------- */
            /**
             * Specialist Request: sent only to eligible+verified doctors whose published fee is in budget.
             * Doctors respond with their PUBLISHED fee (no bidding). Demo: other doctors respond automatically.
             */
            doc_createSpecialistRequest: (req) => {
                const id = nextId('SR');
                const s0 = getState();
                const [lo, hi] = req.budget || [0, 99999];
                const mode = req.modes?.[0] || 'video';
                const feeOf = (d) => (mode === 'review' ? d.fees.review : d.fees.video);
                const pool = s0.doctors.filter((d) => d.type !== 'provider' && d.id !== req.from && d.verified && (d.specialty === req.specialty || (req.specialty === 'Medicine' && d.specialty === 'General Physician')));
                const inBudget = pool.filter((d) => feeOf(d) >= lo && feeOf(d) <= hi);
                const autoResponders = inBudget.filter((d) => d.id !== 'd2');
                const alt = autoResponders.length ? [] : s0.doctors.filter((d) => d.id === 'd4' && d.id !== req.from);
                setState((s) => ({
                    ...s,
                    specialistRequests: [{ id, at: now(), status: 'open', responses: [], notified: inBudget.map((d) => d.id), ...req }, ...s.specialistRequests],
                    careCases: req.caseId
                        ? s.careCases.map((c) => (c.id === req.caseId ? { ...c, status: 'specialist', timeline: [...(c.timeline || []), { at: now(), text: `Specialist Request পাঠানো — ${req.specialty}` }] } : c))
                        : s.careCases,
                }));
                notify(`Request গেছে ${inBudget.length || 'যোগ্য'} জন ভেরিফায়েড ডাক্তারের কাছে`);
                const responders = [...autoResponders, ...alt];
                responders.forEach((d, i) => {
                    setTimeout(() => {
                        setState((s) => ({
                            ...s,
                            specialistRequests: s.specialistRequests.map((r) =>
                                r.id === id && r.status !== 'booked'
                                    ? { ...r, status: 'responded', responses: [...r.responses, { doctorId: d.id, when: d.availableNow ? 'এখনই' : d.nextAvailable || 'আজ রাতে', fee: feeOf(d), mode, note: d.id === 'd4' ? 'Alternative: General physician' : 'Available to consult' }] }
                                    : r,
                            ),
                        }));
                    }, 1500 + i * 1200);
                });
                return id;
            },

            /** Specialist side: "Available to consult" response with published fee. */
            doc_respondRequest: (reqId, doctorId, { when, mode, note }) => {
                setState((s) => {
                    const d = doctorOf(s, doctorId);
                    const fee = mode === 'review' ? d.fees.review : d.fees.video;
                    return {
                        ...s,
                        specialistRequests: s.specialistRequests.map((r) =>
                            r.id === reqId ? { ...r, status: r.status === 'booked' ? r.status : 'responded', responses: [...r.responses.filter((x) => x.doctorId !== doctorId), { doctorId, when, fee, mode, note }] } : r,
                        ),
                    };
                });
                notify('সাড়া পাঠানো হয়েছে — প্রোভাইডার/রোগী বেছে নিলে বুকিং হবে');
            },

            /**
             * Book a doctor (from Book Slot, a request response, or Find for me).
             * Payment is secured first (PAID), then appointment confirmed — chat rule.
             */
            /**
             * Also used by the pharmacy Care Desk: `bookedBy` (pharmacy id), `join` ('shop' assisted | 'sms' patient's phone),
             * `paid` false = fee still to be collected (POS line / bKash link) → consult AWAITING_PAYMENT, no start until paid.
             * `caseStatus`, `caseExtra` and `log` let the caller write ONE timeline row for the booking.
             */
            /**
             * Booking accounts (CARE_BRIEF_2 §A): `bookerType` (patient | pharmacy | provider | doctor) + `bookerId` + `settle`
             * ('account' = postpaid within the doctor's credit limit — consult starts now; 'prepay' = paid at booking). The caller
             * decides with bookingTerms(); a statement row is written for partner bookings. Patients are always prepay.
             */
            doc_bookSpecialist: ({ doctorId, patientId, caseId, mode = 'video', when, fee, paidBy, method, requestId, responseDoctorId, from, bookedBy, join, paid = true, caseStatus = 'specialist', caseExtra, log, bookerType, bookerId, settle, creditUsed, bookingFee, payAccount }) => {
                const apptId = nextId('AP');
                const payer = { patient: 'রোগী', pharmacy: 'ফার্মেসি', provider: 'প্রোভাইডার' }[paidBy] || paidBy;
                const modeBn = { review: 'Case review', audio: 'শুধু অডিও', video: 'Video' }[mode] || mode;
                const bType = bookerType || (paidBy === 'patient' && !bookedBy ? 'patient' : bookedBy ? 'pharmacy' : from && from !== 'patient' ? partnerTypeOf(getState(), from) : 'patient');
                const bId = bookerId || (bType === 'patient' ? patientId : bookedBy || from);
                const onAccount = settle === 'account' && bType !== 'patient';
                const isPaid = onAccount ? true : paid;
                setState((s) => {
                    const d = doctorOf(s, doctorId);
                    const chamber = onlineChamber(d) || d.chambers[0];
                    const serial = serialFor(s.appointments, { doctorId, chamberId: chamber?.id, at: when, mode });
                    const appt = {
                        id: apptId, doctorId, patientId, mode, chamberId: chamber?.id, at: when, serial, status: 'confirmed', fee, paid: isPaid, caseId, referredBy: from, paidBy,
                        bookerType: bType, bookerId: bId, ...(settle ? { settle } : {}), ...(creditUsed ? { creditUsed } : {}),
                        ...(bookedBy ? { bookedBy } : {}), ...(join ? { join } : {}),
                        ...(method ? { payment: method } : {}), ...(payAccount ? { payAccount } : {}),
                        bookingFee: bookingFee || bookingFeeFor(s, { doctorId, bookerType: bType === 'patient' && bookedBy ? 'pharmacy' : bType, bookerId: bType === 'patient' && bookedBy ? bookedBy : bId, fee }),
                        // Real bookings cancel + refund themselves when nobody joins in time (AutoRunner); demo seed rows don't.
                        autoCancel: mode !== 'review',
                    };
                    return {
                        ...s,
                        fee_usage: chargeQuota(s, appt.bookingFee),
                        appointments: [...s.appointments, appt],
                        doc_accountRows: isPaid ? [...consultRows(nextId, appt, { settle, method }), ...(s.doc_accountRows || [])] : s.doc_accountRows,
                        doc_consults: [{ id: nextId('CN'), doctorId, patientId, kind: mode === 'review' ? 'review' : mode === 'audio' ? 'audio' : 'video', fee, channel: 'platform', paidBy, method: onAccount ? 'বাকি (হিসাবে)' : method, state: isPaid ? 'PAID' : 'AWAITING_PAYMENT', at: when, apptId, caseId, platformRate: appt.bookingFee?.commissionRate ?? platformRateOf(s, doctorId), bookingFee: appt.bookingFee, ...(onAccount ? { onAccount: true } : {}) }, ...s.doc_consults],
                        specialistRequests: requestId
                            ? s.specialistRequests.map((r) => (r.id === requestId ? { ...r, status: 'booked', responses: r.responses.map((x) => ({ ...x, chosen: x.doctorId === responseDoctorId })) } : r))
                            : s.specialistRequests,
                        careCases: caseId
                            ? s.careCases.map((c) =>
                                  c.id === caseId
                                      ? {
                                            ...c,
                                            ...(caseExtra || {}),
                                            status: caseStatus,
                                            assignedTo: doctorId,
                                            doctorId,
                                            ...(bookedBy ? { bookedBy } : {}),
                                            timeline: [...(c.timeline || []), { at: now(), text: log ? `${log} · ${apptId}` : `${d.name} বুক হয়েছে — ${modeBn} · ৳${fee} (${onAccount ? `${payer} — বাকিতে, হিসাবে লেখা` : `${payer} টাকা দিয়েছে`})` }],
                                        }
                                      : c,
                              )
                            : s.careCases,
                    };
                });
                notify(onAccount ? 'বুকিং হয়ে গেছে — ফি বাকির হিসাবে লেখা হলো' : isPaid ? 'বুকিং হয়ে গেছে — সময়মতো ডাক্তার যুক্ত হবেন' : 'বুকিং রাখা হলো — ফি দিলেই ডাক্তার দেখাতে পারবেন', isPaid ? 'success' : 'info');
                return apptId;
            },

            /** Doctor is unavailable → direct request to that doctor. */
            doc_directRequest: ({ from, doctorId, caseId, patientId, mode, note }) => {
                const s0 = getState();
                const d = doctorOf(s0, doctorId);
                const id = nextId('SR');
                setState((s) => ({
                    ...s,
                    specialistRequests: [{ id, type: 'direct', targetDoctorId: doctorId, caseId, patientId, from, specialty: d.specialty, modes: [mode], within: 'আজ', budget: null, at: now(), status: 'open', responses: [], note }, ...s.specialistRequests],
                }));
                notify(`${d.name}-কে Request পাঠানো হয়েছে — সময় জানালে বুক করতে পারবেন`);
                return id;
            },

            doc_cancelRequest: (reqId) => {
                setState((s) => ({ ...s, specialistRequests: s.specialistRequests.map((r) => (r.id === reqId ? { ...r, status: 'cancelled' } : r)) }));
                notify('Request বাতিল');
            },

            /** Specialist async case review answer. */
            doc_reviewAnswer: (caseId, doctorId, text) => {
                setState((s) => {
                    const d = doctorOf(s, doctorId);
                    return {
                        ...s,
                        careCases: s.careCases.map((c) =>
                            c.id === caseId ? { ...c, review: { by: doctorId, text, at: now() }, timeline: [...(c.timeline || []), { at: now(), text: `Case review — ${d.name}: ${text.slice(0, 80)}` }] } : c,
                        ),
                    };
                });
                notify('Case review উত্তর প্রোভাইডারের কাছে গেছে');
            },

            doc_addReferral: (ref) => {
                const id = nextId('RF');
                patch('doc_referrals', (r) => [{ id, at: now(), status: 'sent', ...ref }, ...r]);
                if (ref.caseId) {
                    setState((s) => ({ ...s, careCases: s.careCases.map((c) => (c.id === ref.caseId ? { ...c, timeline: [...(c.timeline || []), { at: now(), text: `Referral — ${ref.to}` }] } : c)) }));
                }
                notify(ref.type === 'emergency' ? 'Emergency referral পাঠানো — রোগীকে এখনই হাসপাতালে যেতে বলুন' : 'Referral summary পাঠানো হয়েছে');
                return id;
            },
            doc_setReferralStatus: (id, status) => patch('doc_referrals', (r) => r.map((x) => (x.id === id ? { ...x, status } : x))),

            /* ---------- follow-ups ---------- */
            /**
             * The doctor's answer on a report the patient sent ("রিপোর্ট পাঠান") — one tap: ঠিক আছে / আবার টেস্ট / দেখা করুন.
             * Closes the loop: before, "ডাক্তার দেখে জানাবেন" never changed (field review 2026-11-23). The patient gets a free
             * app notice; off the app → one SMS (important news, owner's SMS rule). PATCH /followups/{id}/report-review
             */
            doc_reviewReport: (id, verdict, rxId) => {
                const WORD = { ok: 'রিপোর্ট দেখেছি — ঠিক আছে', retest: 'রিপোর্ট দেখেছি — আবার টেস্ট করান', visit: 'রিপোর্ট দেখেছি — দেখা করুন', rx: 'রিপোর্ট দেখেছি — নতুন প্রেসক্রিপশন দিলাম' };
                const s0 = getState();
                const f = (s0.followups || []).find((x) => x.id === id);
                if (!f) return;
                const d = (s0.doctors || []).find((x) => x.id === f.doctorId);
                const line = `${d?.name || 'ডাক্তার'}: ${WORD[verdict]}`;
                const acc = appHolderOf(s0, f.patientId);
                const pt = (s0.patients || []).find((p) => p.id === f.patientId);
                setState((s) => ({
                    ...s,
                    followups: s.followups.map((x) => (x.id === id ? { ...x, status: 'reviewed', reviewedAt: now(), reportVerdict: verdict, ...(rxId ? { reportRxId: rxId } : {}) } : x)),
                    ...(acc
                        ? { ch_pushes: [{ id: nextId('PU'), at: now(), patientId: acc.id, forPatientId: f.patientId, ref: f.reportId, kind: 'report_review', text: line }, ...(s.ch_pushes || [])] }
                        : pt?.phone
                          ? { sales_smsLog: [{ id: nextId('SMS'), at: now(), to: pt.name, phone: pt.phone, kind: 'report_review', ref: f.reportId, text: line }, ...(s.sales_smsLog || [])] }
                          : {}),
                }));
                if (verdict !== 'rx') notify(`রোগীকে জানানো হলো — ${WORD[verdict].split(' — ')[1]}`, 'success'); // Rx: the pad already says so
            },

            doc_setFollowup: (id, changes, msg) => {
                setState((s) => ({ ...s, followups: s.followups.map((f) => (f.id === id ? { ...f, ...changes } : f)) }));
                if (msg) notify(msg);
            },

            /**
             * How the treatment ended — one optional tap when the doctor closes a follow-up: 'cured' (সেরে গেছেন) / 'referred'.
             * Saved on the follow-up and its Rx, so the patient's history and the doctor's patient file say "শেষ" instead of a
             * guess. "Didn't come back" is never a tap: an unanswered follow-up shows as "খোঁজ নেওয়া বাকি", not a failure.
             * Real build: PATCH /followups/{id} { status: reviewed, outcome } → prescriptions.outcome (+ at, by).
             */
            doc_setOutcome: (id, outcome) => {
                const at = now();
                setState((s) => {
                    const f = (s.followups || []).find((x) => x.id === id);
                    return {
                        ...s,
                        followups: s.followups.map((x) => (x.id === id ? { ...x, status: 'reviewed', reviewedAt: at, outcome } : x)),
                        prescriptions: f?.rxId ? s.prescriptions.map((r) => (r.id === f.rxId ? { ...r, outcome: { kind: outcome, at, by: f.doctorId } } : r)) : s.prescriptions,
                    };
                });
                notify(outcome === 'cured' ? 'রাখা হলো — সেরে গেছেন, চিকিৎসা শেষ' : 'রাখা হলো — অন্য ডাক্তার / হাসপাতালে পাঠানো', 'success');
            },

            /** Demo: simulate the patient answering a scheduled check-in (ভালো / একই / খারাপ). */
            doc_simulateAnswer: (id) => {
                const opts = [
                    { answer: 'ভালো', priority: 'green', report: '✓ Symptoms improved ✓ Medicines being taken ✓ No side effects' },
                    { answer: 'একই', priority: 'yellow', report: '• Symptoms same ✓ Medicines being taken ⚠ Mild nausea' },
                    { answer: 'খারাপ', priority: 'red', report: '⚠ Symptoms worsening ⚠ New warning symptom (breathing difficulty). AI did not suggest medicine — escalated.' },
                ];
                const o = opts[Math.floor(Math.random() * opts.length)];
                setState((s) => ({ ...s, followups: s.followups.map((f) => (f.id === id ? { ...f, status: 'answered', due: localDay(), ...o } : f)) }));
                notify(`রোগীর উত্তর: ${o.answer}`);
            },

            /* ---------- pharmacy orders & credit ---------- */
            doc_orderForPatient: ({ doctorId, patientId, pharmacyId, rxId, lines, delivery, payment, responsibility, total, note }) => {
                const id = nextId('ORD');
                setState((s) => ({
                    ...s,
                    orders: [{ id, at: now(), status: 'new', patientId, forPatientId: patientId, pharmacyId, rxId, delivery, payment, deliveryCharge: delivery === 'home' ? 40 : 0, lines, orderedBy: { type: 'doctor', id: doctorId }, paymentResponsibility: responsibility }, ...s.orders],
                    doc_credit: responsibility === 'doctor_credit' ? [{ id: nextId('CR'), doctorId, pharmacyId, amount: total, type: 'order', ref: id, at: now(), note: note || 'Doctor credit' }, ...s.doc_credit] : s.doc_credit,
                }));
                notify(responsibility === 'doctor_credit' ? `অর্ডার ${id} — ডাক্তারের ক্রেডিটে লেখা হয়েছে` : `অর্ডার ${id} পাঠানো হয়েছে — ফার্মেসি কনফার্ম করবে`);
                return id;
            },

            doc_settleCredit: (doctorId, pharmacyId, amount) => {
                patch('doc_credit', (c) => [{ id: nextId('CR'), doctorId, pharmacyId, amount: -amount, type: 'settlement', ref: 'bKash', at: now(), note: 'টাকা দেওয়া' }, ...c]);
                notify(`ফার্মেসিকে ৳${amount} দেওয়া হলো — হিসাবে লেখা হয়েছে`);
            },

            doc_connectPharmacy: (doctorId, pharmacyId) => {
                patch('doc_connections', (c) => (c.some((x) => x.doctorId === doctorId && x.pharmacyId === pharmacyId) ? c : [...c, { doctorId, pharmacyId, preferred: false, creditLimit: 0, pending: true }]));
                notify('Connection request পাঠানো — ফার্মেসি ক্রেডিট লিমিট ঠিক করবে');
            },

            /* ---------- partners & accounts ("পার্টনার ও বাকি") ---------- */
            /** Doctor's setting per partner: বাকিতে বুকিং চালু/বন্ধ, সীমা, শোধের সময়. New / unverified partners can't be put on credit. */
            doc_setPartner: (doctorId, partnerId, patch) => {
                const p = (getState().doc_partners || []).find((x) => x.doctorId === doctorId && x.partnerId === partnerId);
                if (patch.credit && !(p?.verified && p?.connected)) {
                    notify('ভেরিফায়েড ও কানেক্টেড না হলে বাকি চালু করা যায় না', 'error');
                    return false;
                }
                setState((s) => ({
                    ...s,
                    doc_partners: p
                        ? s.doc_partners.map((x) => (x === p || (x.doctorId === doctorId && x.partnerId === partnerId) ? { ...x, ...patch, limit: Math.max(0, Number(patch.limit ?? x.limit) || 0) } : x))
                        : [...(s.doc_partners || []), { id: nextId('PR'), doctorId, partnerId, partnerType: partnerTypeOf(s, partnerId), verified: false, connected: true, credit: false, limit: 0, cycle: 'weekly', since: now(), ...patch }],
                }));
                notify(patch.credit === false ? 'বাকি বন্ধ — এখন থেকে আগে টাকা দিয়ে বুকিং' : 'পার্টনার সেটিং সেভ হয়েছে');
                return true;
            },

            /** Payer side "শোধ করুন" (bKash / bank, demo): counts at once, the doctor confirms with "পেয়েছি". */
            doc_partnerPay: (doctorId, partnerId, amount, method = 'bKash') => {
                const amt = Math.round(Number(amount) || 0);
                if (amt <= 0) return;
                setState((s) => ({ ...s, doc_accountRows: [{ id: nextId('AR'), doctorId, partnerId, at: now(), kind: 'payment', amount: -amt, method, status: 'sent', note: 'শোধ — ডাক্তারের নিশ্চিত করা বাকি' }, ...(s.doc_accountRows || [])] }));
                notify(`৳${amt} ${method}-এ পাঠানো হয়েছে (ডেমো) — ডাক্তার “পেয়েছি” দিলে মিলে যাবে`);
            },

            /** Doctor side "পেয়েছি": confirm a payment the partner sent, or record cash / bKash received directly. */
            doc_partnerReceived: (doctorId, partnerId, { rowId, amount, method = 'নগদ' } = {}) => {
                if (rowId) {
                    setState((s) => ({ ...s, doc_accountRows: s.doc_accountRows.map((r) => (r.id === rowId ? { ...r, status: 'received', note: 'শোধ — পেয়েছি', receivedAt: now() } : r)) }));
                    return notify('পেয়েছি — স্টেটমেন্টে মিলে গেছে');
                }
                const amt = Math.round(Number(amount) || 0);
                if (amt <= 0) return;
                setState((s) => ({ ...s, doc_accountRows: [{ id: nextId('AR'), doctorId, partnerId, at: now(), kind: 'payment', amount: -amt, method, status: 'received', note: `${method} পেয়েছি` }, ...(s.doc_accountRows || [])] }));
                notify(`৳${amt} পেয়েছি — ${partnerName(getState(), partnerId)}-এর বাকি কমেছে`);
            },

            /**
             * No-show / auto-cancel (demo buttons): doctor did not join, or nobody joined within 15 min → full refund —
             * to the payment method or as the booker's credit for the next booking (patient credit only comes from refunds).
             * Patient no-show → the doctor's published policy (demo: 50% charged).
             */
            /**
             * Refund choice (owner decision) for app bookings: refundTo 'credit' = "পরের বুকিংয়ে ব্যবহার করুন" (instant, any doctor,
             * expires in 6 months, can later be withdrawn) | 'source' = "টাকা ফেরত নিন" — only to the original method/account,
             * 'processing' (৩–৭ কর্মদিবস) until pat_completeRefund. Credit used on the booking always goes back to credit.
             * Booked by a pharmacy / doctor / provider → the refund lands on THAT booker's statement, never the patient's.
             * The booker-side fee the patient paid is refunded too (the fee is charged at most once and never kept on a no-show).
             */
            doc_noShow: (apptId, who = 'doctor', { refundTo = 'source' } = {}) => {
                const s0 = getState();
                const a = s0.appointments.find((x) => x.id === apptId);
                if (!a) return;
                const d = doctorOf(s0, a.doctorId);
                const patientBooker = (a.bookerType || 'patient') === 'patient';
                const partnerRows = !patientBooker && (s0.doc_accountRows || []).some((r) => r.apptId === apptId && r.kind === 'consult');
                const full = who !== 'patient';
                const rr = feesOf(s0).refund;
                // Patient never came: the doctor keeps their own no-show % (Doctor → সময় ও ফি, Admin cap); the rest goes back.
                const keepPct = who === 'patient' ? changePolicyOf(s0, a.doctorId).noShowPct : 0;
                const why = who === 'doctor' ? `${d?.name || 'ডাক্তার'} যোগ দেননি` : who === 'auto' ? `${bnNum(rr.autoCancelMin)} মিনিটে কেউ যোগ দেননি — নিজে থেকে বাতিল` : `রোগী আসেননি — ডাক্তারের নিয়ম: ${bnNum(keepPct)}% কাটা${keepPct < 100 ? `, ${bnNum(100 - keepPct)}% ফেরত` : ''}`;
                // Only bookings made in the patient app write to the app's credit / refund history (walk-ins paid by bKash link get it back the same way).
                const inApp = patientBooker && !(s0.networkPharmacies || []).some((p) => p.id === a.bookedBy);
                const cons = (s0.doc_consults || []).find((c) => c.apptId === apptId);
                const ptFee = a.bookingFee?.payer === 'patient' ? Number(a.bookingFee.amount) || 0 : 0;
                const total = a.paid ? Math.round(((Number(a.fee) || 0) * (100 - keepPct)) / 100) + (full ? ptFee : 0) : 0;
                const fromCredit = Math.min(total, Number(a.creditUsed) || 0);
                const toCredit = inApp && total > 0 && refundTo === 'credit';
                const cash = toCredit ? 0 : total - fromCredit;
                const creditAmt = inApp ? (toCredit ? total : fromCredit) : 0;
                const method = a.payment && a.payment !== 'ক্রেডিট' ? a.payment : cons?.method || 'bKash';
                const account = a.payAccount || (s0.patients || []).find((p) => p.id === (a.bookerId || a.patientId))?.phone || '';
                const owner = a.bookerId || a.patientId;
                const refundTxt = !total
                    ? ''
                    : !inApp
                      ? partnerRows ? ` · ৳${a.fee} ${partnerName(s0, a.bookerId)}-এর হিসাবে ফেরত` : ` · ৳${total} একই মাধ্যমে ফেরত`
                      : toCredit
                        ? ` · পুরো ৳${total} ক্রেডিটে — যেকোনো ডাক্তারে, ${bnNum(rr.creditMonths)} মাস মেয়াদ`
                        : ` · ৳${cash} ${maskAccount(method, account)}-এ ফেরত আসছে (${rr.refundDays})${fromCredit ? ` + ৳${fromCredit} ক্রেডিটে` : ''}`;
                setState((s) => ({
                    ...s,
                    // a "this month's free booking" that never happened goes back to the pharmacy
                    fee_usage: full && a.bookingFee?.reason === 'quota' && !a.bookingFee.refunded ? chargeQuota(s, a.bookingFee, -1) : s.fee_usage,
                    appointments: s.appointments.map((x) => (x.id === apptId ? { ...x, status: 'cancelled', cancelReason: why, noShow: who, ...(full && x.bookingFee ? { bookingFee: { ...x.bookingFee, refunded: true } } : {}) } : x)),
                    doc_consults: s.doc_consults.map((c) =>
                        c.apptId === apptId ? { ...c, ...(full ? {} : { noShowPct: keepPct }), state: full ? (who === 'doctor' ? 'DOCTOR_NO_SHOW' : 'CANCELLED') : 'PATIENT_NO_SHOW', refundState: full ? 'REFUNDED' : undefined, refundTo: full ? (toCredit ? 'credit' : !inApp && partnerRows ? 'booker' : 'source') : undefined, note: `${why}${refundTxt}` } : c,
                    ),
                    doc_accountRows: full && partnerRows ? [{ id: nextId('AR'), doctorId: a.doctorId, partnerId: a.bookerId, at: now(), kind: 'refund', amount: -a.fee, apptId, patientId: a.patientId, mode: a.mode, status: 'received', note: `ফেরত — ${why}` }, ...s.doc_accountRows] : s.doc_accountRows,
                    pat_credits: creditAmt > 0
                        ? [{ id: nextId('CRD'), patientId: owner, amount: creditAmt, at: now(), expiresAt: creditExpiry(s), source: 'refund', ref: apptId, origin: { method, account }, note: `${why} — যেকোনো ডাক্তারের পরের বুকিংয়ে`, status: 'available' }, ...(s.pat_credits || [])]
                        : s.pat_credits,
                    pat_refunds: inApp && cash > 0
                        ? [{ id: nextId('RFD'), patientId: owner, amount: cash, method, account, status: 'processing', at: now(), ref: apptId, for: full ? `${d?.name || ''} যোগ দেননি (${apptId})` : `আসেননি — ${bnNum(100 - keepPct)}% ফেরত (${apptId})` }, ...(s.pat_refunds || [])]
                        : s.pat_refunds,
                    careCases: a.caseId ? s.careCases.map((c) => (c.id === a.caseId ? { ...c, status: full && ['doctor', 'specialist', 'payment_pending'].includes(c.status) ? (c.openedBy === 'patient-ai' ? 'ai' : 'awaiting_doctor') : c.status, timeline: [...(c.timeline || []), { at: now(), text: `${apptId} বাতিল — ${why}${refundTxt}` }] } : c)) : s.careCases,
                }));
                notify(`${why}${refundTxt}`, full ? 'info' : 'error');
            },

            /**
             * Booker cancels before the start (pharmacy counter / patient). The rule comes from changeRules():
             * inside the doctor's free window → full refund; later → the doctor keeps cutPct %, the rest goes back.
             * Booked on a partner account → the refund is a statement row for THAT booker (like doc_noShow).
             * Paid by the patient's own bKash link → back to the same method (processing).
             * The pharmacy's own money with the patient (ডাক্তার ফি খাতা) is settled by the pharmacy screen.
             * Returns { back, cut } or null when the rule does not allow it.
             */
            appt_cancel: (apptId, { by = 'pharmacy', reason = '', refundTo = 'source' } = {}) => {
                const s0 = getState();
                const a = s0.appointments.find((x) => x.id === apptId);
                const r = changeRules(s0, a);
                if (!a || !r.canCancel) {
                    notify('এই বুকিং এখন আর বাতিল করা যাবে না — সময় পার হয়ে গেছে', 'error');
                    return null;
                }
                const fee = a.paid ? Number(a.fee) || 0 : Number(a.advance) || 0; // paid in full, or only the chamber advance
                const cut = fee ? Math.round((fee * r.cutPct) / 100) : 0;
                const back = fee ? fee - cut : 0;
                const d = doctorOf(s0, a.doctorId);
                const partnerRows = (a.bookerType || 'patient') !== 'patient' && (s0.doc_accountRows || []).some((x) => x.apptId === apptId && x.kind === 'consult');
                // Patient paid themselves (app / bKash link): doctor's fee minus the cut + their সুবিধা ফি inside the free window.
                // Credit they used comes back as credit; the rest goes where they chose (refundTo: source | credit).
                const patientBooker = (a.bookerType || 'patient') === 'patient';
                const ptFee = a.bookingFee?.payer === 'patient' ? Number(a.bookingFee.amount) || 0 : 0;
                const ptTotal = patientBooker && fee ? back + (cut ? 0 : ptFee) : 0;
                const fromCredit = Math.min(ptTotal, Number(a.creditUsed) || 0);
                const toCredit = refundTo === 'credit' ? ptTotal : fromCredit;
                const toSource = ptTotal - toCredit;
                const why = `বাতিল (${by === 'pharmacy' ? 'ফার্মেসি' : by === 'patient' ? 'রোগী' : by})${reason ? ` — ${reason}` : ''}`;
                const money = !fee ? '' : cut ? ` · ডাক্তারের নিয়মে ${r.cutPct}% (৳${cut}) কাটা, ৳${patientBooker ? ptTotal : back} ফেরত` : ` · পুরো ৳${patientBooker ? ptTotal : back} ফেরত`;
                setState((s) => ({
                    ...s,
                    fee_usage: !cut && a.bookingFee?.reason === 'quota' && !a.bookingFee.refunded ? chargeQuota(s, a.bookingFee, -1) : s.fee_usage,
                    appointments: s.appointments.map((x) =>
                        x.id === apptId ? { ...x, status: 'cancelled', cancelReason: why, cancelledBy: by, cancelledAt: now(), refund: back, cut, ...(!cut && x.bookingFee ? { bookingFee: { ...x.bookingFee, refunded: true } } : {}) } : x,
                    ),
                    doc_consults: (s.doc_consults || []).map((c) => (c.apptId === apptId ? { ...c, state: 'CANCELLED', note: `${why}${money}` } : c)),
                    doc_accountRows:
                        partnerRows && back > 0
                            ? [{ id: nextId('AR'), doctorId: a.doctorId, partnerId: a.bookerId, at: now(), kind: 'refund', amount: -back, apptId, patientId: a.patientId, mode: a.mode, status: 'received', note: `ফেরত — ${why}${cut ? ` (${r.cutPct}% কাটা)` : ''}` }, ...s.doc_accountRows]
                            : s.doc_accountRows,
                    pat_refunds:
                        toSource > 0
                            ? [{ id: nextId('RFD'), patientId: a.bookerId || a.patientId, amount: toSource, method: a.payment || 'bKash', account: a.payAccount || (s.patients || []).find((p) => p.id === a.patientId)?.phone || '', status: 'processing', at: now(), ref: apptId, for: `${d?.name || ''} বুকিং বাতিল (${apptId})` }, ...(s.pat_refunds || [])]
                            : s.pat_refunds,
                    pat_credits:
                        toCredit > 0
                            ? [{ id: nextId('CRD'), patientId: a.bookerId || a.patientId, amount: toCredit, at: now(), expiresAt: creditExpiry(s), source: 'refund', ref: apptId, origin: { method: a.payment, account: a.payAccount }, note: `${d?.name || ''} বুকিং বাতিল — যেকোনো ডাক্তারের পরের বুকিংয়ে`, status: 'available' }, ...(s.pat_credits || [])]
                            : s.pat_credits,
                    careCases: a.caseId
                        ? s.careCases.map((c) =>
                              c.id === a.caseId
                                  ? { ...c, status: ['doctor', 'specialist', 'payment_pending'].includes(c.status) ? (c.openedBy === 'patient-ai' ? 'ai' : 'awaiting_doctor') : c.status, doctorId: undefined, timeline: [...(c.timeline || []), { at: now(), text: `${apptId} ${why}${money}` }] }
                                  : c,
                          )
                        : s.careCases,
                }));
                return { back: patientBooker ? ptTotal : back, cut, cutPct: r.cutPct, doctorName: d?.name, toCredit, toSource };
            },

            /**
             * Doctor added leave on a day that already had bookings: each patient gets one SMS, and the booking is marked
             * leaveHit so moving or cancelling is free with a full refund (changeRules) — wherever they booked (app or pharmacy).
             */
            appt_doctorLeave: (ids, reason = '') => setState((s) => applyDoctorLeave(s, ids, reason, nextId)),

            /**
             * The doctor takes back a leave day. Everyone the leave touched is told the good news once:
             *  - still booked that day (leave mark, not moved / cancelled) → "বসবেন — আপনার সিরিয়াল আগের মতোই"; mark cleared;
             *  - already moved away from that day → "চাইলে আগের দিনে ফিরতে পারেন" (their new booking stays).
             * App → free notification; off the app → SMS (they may otherwise stay home). DELETE /doctor/leaves/{id}.
             */
            doc_leaveLifted: (doctorId, date, chamberId) => {
                const s0 = getState();
                const d = doctorOf(s0, doctorId);
                const day = new Date(`${date}T12:00:00`).toDateString();
                const here = (a) => a.doctorId === doctorId && (!chamberId || a.chamberId === chamberId);
                const stay = s0.appointments.filter((a) => here(a) && a.leaveHit && !['cancelled', 'done'].includes(a.status) && new Date(a.at).toDateString() === day);
                const moved = s0.appointments.filter((a) => here(a) && a.status !== 'cancelled' && (a.moveLog || []).some((m) => m.leave && new Date(m.from).toDateString() === day));
                const bnN = (v) => String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
                const when = new Date(`${date}T12:00:00`).toLocaleDateString('bn-BD', { weekday: 'long', day: 'numeric', month: 'long' });
                const at = now();
                const pushes = [];
                const sms = [];
                const told = new Set(); // one message per contact (a family hears it once)
                const tell = (a, text) => {
                    const r = reachOf(s0, a);
                    if (r.kind === 'none' || told.has(r.key)) return;
                    told.add(r.key);
                    if (r.kind === 'app') pushes.push({ id: nextId('PU'), at, patientId: r.account.id, forPatientId: a.patientId, apptId: a.id, kind: 'leave_lifted', text });
                    else sms.push({ id: nextId('SMS'), at, to: r.name, phone: r.phone, kind: 'leave_lifted', ref: a.id, text });
                };
                for (const a of stay) tell(a, `সুখবর: ${d?.name || 'ডাক্তার'} ${when} বসবেন। আপনার সিরিয়াল ${bnN(a.serial)} আগের মতোই আছে — সময়মতো আসুন।`);
                for (const a of moved) tell(a, `সুখবর: ${d?.name || 'ডাক্তার'} ${when} বসবেন। আপনার নতুন সময় ঠিক আছে; চাইলে আগের দিনে ফিরতে পারেন।`);
                setState((s) => ({
                    ...s,
                    doctors: s.doctors.map((x) => (x.id === doctorId ? { ...x, leaves: (x.leaves || []).filter((l) => !(l.date === date && (l.chamberId || '') === (chamberId || ''))) } : x)),
                    appointments: s.appointments.map((a) => (stay.some((x) => x.id === a.id) ? { ...a, leaveHit: undefined } : a)),
                    ch_pushes: [...pushes, ...(s.ch_pushes || [])],
                    sales_smsLog: [...sms, ...(s.sales_smsLog || [])],
                }));
                const n = pushes.length + sms.length;
                notify(n ? `ছুটি বাতিল — ${bnN(n)} জনকে জানানো হয়েছে (${bnN(pushes.length)} অ্যাপে, ${bnN(sms.length)} SMS)` : 'ছুটি বাতিল হয়েছে');
            },

            /**
             * The doctor / assistant cancels ONE serial (not a day off). The doctor's side caused it, so never the
             * patient-cancel cut: anything paid comes back in full, and the patient is told — app → free notification,
             * off the app → SMS (important: saves a wasted trip). POST /doctor/appointments/{id}/cancel {reason}.
             */
            doc_cancelSerial: (apptId, reason = '') => {
                const s0 = getState();
                const a = s0.appointments.find((x) => x.id === apptId);
                if (!a) return;
                const d = doctorOf(s0, a.doctorId);
                const r = reachOf(s0, a);
                const bnN = (v) => String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
                const back = a.paid ? Number(a.fee) || 0 : 0;
                const at = now();
                const text = `দুঃখিত, ${d?.name || 'ডাক্তার'}-এর সিরিয়াল ${bnN(a.serial)} বাতিল হয়েছে${reason ? ` (${reason})` : ''}। ${r.kind === 'app' ? 'অ্যাপে এক চাপে নতুন সময় নিন' : 'ফোন করে নতুন সময় নিন'}${back ? ` — ৳${bnN(back)} পুরোটা ফেরত` : ''}।`;
                setState((s) => ({
                    ...s,
                    appointments: s.appointments.map((x) => (x.id === apptId ? { ...x, status: 'cancelled', cancelledBy: 'doctor', cancelReason: `বাতিল (ডাক্তার)${reason ? ` — ${reason}` : ''}`, cancelledAt: at, refund: back, cut: 0 } : x)),
                    pat_refunds:
                        back && (a.bookerType || 'patient') === 'patient'
                            ? [{ id: nextId('RFD'), patientId: a.bookerId || a.patientId, amount: back, method: a.payment || 'bKash', account: a.payAccount || '', status: 'processing', at, ref: apptId, for: `${d?.name || ''} সিরিয়াল বাতিল (${apptId})` }, ...(s.pat_refunds || [])]
                            : s.pat_refunds,
                    ch_pushes: r.kind === 'app' ? [{ id: nextId('PU'), at, patientId: r.account.id, forPatientId: a.patientId, apptId, kind: 'serial_cancel', text }, ...(s.ch_pushes || [])] : s.ch_pushes,
                    sales_smsLog: r.kind === 'sms' ? [{ id: nextId('SMS'), at, to: r.name, phone: r.phone, kind: 'serial_cancel', ref: apptId, text }, ...(s.sales_smsLog || [])] : s.sales_smsLog,
                }));
                notify(r.kind === 'app' ? 'সিরিয়াল বাতিল — রোগী অ্যাপে জেনে গেছেন' : r.kind === 'sms' ? 'সিরিয়াল বাতিল — রোগীকে SMS গেছে' : 'সিরিয়াল বাতিল — রোগীর নম্বর নেই, ফোন করে জানান');
            },

            /** Move a booking to another time (inside the doctor's rule: before the start, up to maxMoves). Nothing is charged. */
            appt_move: (apptId, iso, { by = 'pharmacy' } = {}) => {
                const s0 = getState();
                const a = s0.appointments.find((x) => x.id === apptId);
                const r = changeRules(s0, a);
                if (!a || !r.canMove) {
                    notify('এই বুকিংয়ের সময় আর বদলানো যাবে না', 'error');
                    return false;
                }
                const serial = serialFor(s0.appointments, { ...a, at: iso }, apptId);
                setState((s) => ({
                    ...s,
                    appointments: s.appointments.map((x) =>
                        // A move forced by the doctor's leave does not count against the patient's moves.
                        x.id === apptId ? { ...x, at: iso, serial, moves: (x.moves || 0) + (x.leaveHit ? 0 : 1), leaveHit: undefined, moveLog: [...(x.moveLog || []), { from: x.at, to: iso, at: now(), by, ...(x.leaveHit ? { leave: true } : {}) }] } : x,
                    ),
                    doc_consults: (s.doc_consults || []).map((c) => (c.apptId === apptId ? { ...c, at: iso } : c)),
                    careCases: a.caseId ? s.careCases.map((c) => (c.id === a.caseId ? { ...c, timeline: [...(c.timeline || []), { at: now(), text: `${apptId} সময় বদল (${by === 'pharmacy' ? 'ফার্মেসি' : by})` }] } : c)) : s.careCases,
                }));
                return true;
            },

            /** Doctor / provider subscription (demo checkout) — applies to NEW bookings; old consults keep their snapshot. */
            doc_setPlan: (doctorId, planId) => {
                setState((s) => ({ ...s, doc_plans: { ...(s.doc_plans || {}), [doctorId]: planId } }));
                const s1 = getState();
                const p = plansFor(s1, docAudience(s1, doctorId)).find((x) => x.id === planId) || currentPlan(s1, docAudience(s1, doctorId), doctorId);
                notify(p.paid ? `${p.name} চালু — ${p.line} (ডেমো)` : `ফ্রি প্ল্যানে ফিরেছেন — ${p.line}`);
            },

            /* ---------- earnings ---------- */
            doc_setConsultState: (id, state, note) => {
                patch('doc_consults', (c) => c.map((x) => (x.id === id ? { ...x, state, note: note || x.note } : x)));
                notify(`Consultation → ${state}`);
            },

            doc_requestPayout: (doctorId, amount, method, account) => {
                patch('doc_payouts', (p) => [{ id: nextId('PO'), doctorId, amount, method, account, status: 'requested', at: now() }, ...p]);
                notify(`৳${amount} payout request — ${method}-এ ১–২ কার্যদিবসে`);
            },
        };
    },
};
