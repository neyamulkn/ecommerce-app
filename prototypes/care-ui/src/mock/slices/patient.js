// Slice owned by: Agent E — Patient portal.
// Contract: seed() returns NEW state keys (prefix them to avoid clashes);
// actions(api) returns functions. api = { setState, getState, notify, nextId, deductFefo }.
// Actions may update shared keys (e.g. batches, movements, prescriptions) with setState(s => ...).
//
// State keys (all prefixed pat_):
//   pat_member        selected family member id (pt3 | pt4 | pt5 | …)
//   pat_doseLog       { [doseKey]: { status: 'taken'|'missed'|'snoozed', at, until? } }, doseKey = rxId|itemIdx|HH:MM|YYYY-MM-DD
//   pat_timePrefs     { [rxId|itemIdx|HH:MM]: 'HH:MM' } patient's own reminder time (clinical instruction stays unchanged)
//   pat_checkins      follow-up answers [{ id, patientId, rxId, answer, priority, at }]
//   pat_uploads       paper Rx images [{ id, patientId, doctorName, date, note, source, review, at }]
//   pat_accessRequests pharmacy → patient requests to open an Rx [{ id, rxId, pharmacyId, at, status }]
//   pat_waitlist      medicines the patient waits for [{ id, patientId, medicineId, pharmacyId, qty, unit, notify, status, at }]
//   pat_reminderPrefs { app, sms, whatsapp, caregiver }  (refill timing: lib/medCourse.js — 3 days before, by what was bought)
//   pat_reports, pat_vitals, pat_vaccines, pat_documents  health records
//   pat_aiChecks      AI Health Assistant results
//   pat_payments      payment history (bKash / Card / COD — no wallet)
//   pat_credits       refund credit only (doctor no-show / auto-cancel) [{ id, patientId, amount, at, source:'refund', ref, note, status: available|used, usedFor }]
//                     — never topped up by the patient (no wallet), used on the next booking with ANY doctor.
//                     + expiresAt (6 months), origin { method, account } (where a withdrawal goes), status also 'withdrawn'.
//   pat_refunds       money going back to the ORIGINAL method only [{ id, patientId, amount, method, account, status: processing|done, at, doneAt, ref, for }]
//                     — doctor no-show "টাকা ফেরত নিন" or a credit withdrawal; 'processing' = ৩–৭ কর্মদিবস.
//   pat_membership    'free' | 'plus' | 'care'
//   pat_consent, pat_notif  privacy + notification toggles
//   pat_myMeds        medicines/reminders the patient added manually
//                     [{ id, patientId, medicineId|null, name, dose, times: ['08:00'], days|null (ongoing), start, prn, maxPerDay, minGapH, note, active }]
//   pat_prnLog        as-needed (SOS/PRN) doses taken [{ id, patientId, ref, name, at }]  ref = 'rxId|idx' or 'MM-…'
//   (refill subscriptions pat_subs removed 2026-11-19 — "every month" = the shop's মাসিক প্যাকেট, slices/pharmacyPacket.js)
//   pat_labBookings   lab tests [{ id, patientId, labId, tests: [code], home, address, date, slot, total, payment, status, reportId, at }]
//   (orders.return)   return request lives on the shared order: { status: requested|approved|refunded|rejected, lines, reason, refundTo, at }
//   (orders.kind 'photo') prescription-photo orders: status photo_review → quote (pharmacy built cart) → new (patient confirmed)

import { planOf } from '../../lib/planList';
import { refundRules, creditExpiry } from './fees';
import { fmtNum, localDay, lx } from '../../lib/format';
import { meter } from '../../lib/usage';
import { withStatus } from './shared';

/* ---------- one plain-Bangla dose line (printed paper = patient app = read aloud) ---------- */
// Lives here (store code, loaded by every portal) so the doctor's printed Rx / পরামর্শপত্র and the patient app say the
// SAME words without one portal pulling the other's code. Real app: a shared lib (docs/backend note).
const BN = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const amt = (n) => (n === 0.5 ? '½' : n === 1.5 ? '১½' : BN(n));
// per-dose unit after the number ("সকালে ১" for tablets, "সকালে ৫ মিলি" for syrup)
const DOSE_UNIT = { ml: ' মিলি', sachet: ' প্যাকেট', drop: ' ফোঁটা', drops: ' ফোঁটা', puff: ' চাপ', spoon: ' চামচ' };
// total line ("মোট ১০টা ট্যাবলেট")
const QTY_UNIT = { tablet: 'টা ট্যাবলেট', capsule: 'টা ক্যাপসুল', bottle: ' বোতল', sachet: 'টা প্যাকেট', tube: 'টা টিউব', strip: 'টা পাতা', vial: 'টা ভায়াল', ampoule: 'টা অ্যাম্পুল', inhaler: 'টা ইনহেলার', piece: 'টা' };
const SLOT3 = ['সকালে', 'দুপুরে', 'রাতে'];
const SLOT4 = ['সকালে', 'দুপুরে', 'বিকেলে', 'রাতে'];
// Bangla slot words (Rx paper text uses these — never English) + English twins for screens.
const SLOT_WORDS = {
    morning: { bn: 'সকাল', at: 'সকালে', en: 'Morning', atEn: 'in the morning', icon: '🌅' },
    noon: { bn: 'দুপুর', at: 'দুপুরে', en: 'Midday', atEn: 'at midday', icon: '☀️' },
    evening: { bn: 'বিকেল', at: 'বিকেলে', en: 'Afternoon', atEn: 'in the afternoon', icon: '🌇' },
    night: { bn: 'রাত', at: 'রাতে', en: 'Night', atEn: 'at night', icon: '🌙' },
};
const slotKey = (hhmm) => {
    const h = Number(String(hhmm).slice(0, 2));
    return h < 11 ? 'morning' : h < 16 ? 'noon' : h < 19 ? 'evening' : 'night';
};
/**
 * ONE time-of-day rule for the whole app (Rx paper, reminders, home, doctor) — 2026-11-19.
 * Screen helper: `bn` / `at` follow the app language (headings "সকাল" / "Morning"); `bnText` / `atBn` are always Bangla.
 */
export const slotOf = (hhmm) => {
    const key = slotKey(hhmm);
    const w = SLOT_WORDS[key];
    return { key, bn: lx(w.bn, w.en), at: lx(w.at, w.atEn), en: w.en, bnText: w.bn, atBn: w.at, icon: w.icon };
};
const slotAt = (hhmm) => SLOT_WORDS[slotKey(hhmm)].at; // Rx dose line — always Bangla
const doseDayOf = (key) => String(key).split('|').pop(); // dose key = rxId|idx|HH:MM|YYYY-MM-DD
/**
 * One Rx line in plain Bangla: "সকালে ১, রাতে ১ — খাবারের পরে — ৫ দিন · মোট ১০টা ট্যাবলেট".
 * From the pattern (1+0+1), else the reminder times, else times a day (same defaults as the doctor's builder).
 */
export function doseLineBn(item = {}) {
    const doseNum = Number(item.doseQty) || parseFloat(item.dose) || 1;
    const doseUnit = DOSE_UNIT[String(item.dose || '').trim().split(/\s+/)[1]?.toLowerCase()] || '';
    let when;
    if (item.perDay === 'SOS') when = `দরকার হলে ${amt(doseNum)}${doseUnit}`;
    else {
        const pat = item.pattern || '';
        const parts = /^[\d½.]+(\+[\d½.]+)+$/.test(pat) ? pat.split('+').map((x) => (x === '½' ? 0.5 : Number(x))) : null;
        let slots;
        if (parts) {
            const names = parts.length === 4 ? SLOT4 : SLOT3;
            slots = parts.map((n, i) => n > 0 && `${names[i] || ''} ${amt(doseUnit ? doseNum : n * doseNum)}${doseUnit}`).filter(Boolean);
        } else if (item.schedule?.length) slots = item.schedule.map((t) => `${slotAt(t)} ${amt(doseNum)}${doseUnit}`);
        else {
            const n = Number(item.perDay) || 1;
            const names = n === 1 ? [/রাত/.test(item.timing || '') ? 'রাতে' : 'সকালে'] : n === 2 ? ['সকালে', 'রাতে'] : n === 3 ? SLOT3 : SLOT4;
            slots = names.slice(0, n).map((x) => `${x} ${amt(doseNum)}${doseUnit}`);
        }
        when = slots.join(', ');
    }
    // every N days (weekly vitamin D, every 10 days …) — said first so nobody takes it daily
    const every = Number(item.everyDays) || 1;
    if (every > 1 && item.perDay !== 'SOS') when = `${{ 2: 'একদিন পরপর', 7: 'সপ্তাহে ১ দিন', 30: 'মাসে ১ দিন' }[every] || `${BN(every)} দিনে ১ দিন`}: ${when}`;
    const timing = item.timing && !when.includes(String(item.timing).trim()) ? item.timing : '';
    const unit = QTY_UNIT[String(item.unit || '').toLowerCase()];
    const total = item.qty ? `মোট ${BN(item.qty)}${unit ?? ` ${item.unit || ''}`}`.trim() : '';
    return [when, timing, item.days ? `${BN(item.days)} দিন` : ''].filter(Boolean).join(' — ') + (total ? ` · ${total}` : '');
}

/* ---------- a lab report → the doctor who asked for that test ---------- */
const testKey = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** "CBC (Complete Blood Count)" is the "CBC" the doctor wrote; "Lipid Profile" = "Lipid profile". */
const sameTest = (reportName, test) => {
    const r = testKey(reportName.split('(')[0]);
    const t = testKey(test);
    return !!t && !!r && (r === t || r.startsWith(t) || t.startsWith(r));
};
/**
 * Which prescription asked for this report (the newest one of the same patient, written before the report, whose
 * `tests` has it) → { rx, doctor, days, win, free }. Free while inside that Rx's follow-up window (max of the Rx's
 * "আবার দেখাবেন" days and the doctor's free follow-up days). null = no match → the general doctor finder.
 */
export function reportDoctorOf(s, rep) {
    if (!rep) return null;
    const until = new Date(rep.date || Date.now()).getTime() + 864e5;
    const rx = (s.prescriptions || [])
        .filter((r) => r.patientId === rep.patientId && ['issued', 'dispensed'].includes(r.status) && new Date(r.issuedAt || 0).getTime() <= until && (r.tests || []).some((t) => sameTest(rep.name, t)))
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''))[0];
    const doctor = rx && (s.doctors || []).find((d) => d.id === rx.doctorId);
    if (!doctor) return null;
    const days = Math.max(0, Math.floor((Date.now() - new Date(rx.issuedAt)) / 864e5));
    const win = Math.max(Number(rx.followUpDays) || 0, Number(doctor.fees?.freeWindowDays) || 0);
    return { rx, doctor, days, win, free: !!win && days <= win };
}

/**
 * Reports this doctor asked for that they have not answered yet (last 60 days, numbers checked) — the queue shows
 * "রিপোর্ট আছে (n)" so the doctor knows before the patient sits down; the pad lists them under "আজ দেখবেন".
 * Works the same online and in the chamber: the report lives in the app, not on paper.
 */
export function pendingReportsFor(s, patientId, doctorId) {
    return (s.pat_reports || []).filter((r) => {
        if (r.patientId !== patientId || (r.aiRead && !r.checked) || Date.now() - new Date(r.date || 0) > 60 * 864e5) return false;
        if ((s.followups || []).some((f) => f.kind === 'report' && f.reportId === r.id && f.status === 'reviewed')) return false;
        return reportDoctorOf(s, r)?.doctor.id === doctorId;
    });
}

/** A refund credit that can still be used (available and not past its expiry — months set by Admin). */
export const creditLive = (c) => c.status === 'available' && (!c.expiresAt || new Date(c.expiresAt).getTime() > Date.now());

/**
 * Lab partners + test catalogue (demo prices in ৳, home collection where possible).
 * pharmacyFee = fixed amount the lab pays a pharmacy per completed counter booking (agreement; never a % and never added to the patient's price).
 */
export const LABS = [
    { id: 'popular', name: 'Popular Diagnostic Centre', nameEn: 'Popular Diagnostic Centre', nameBn: 'পপুলার ডায়াগনস্টিক সেন্টার', area: 'Mirpur 10', areaBn: 'মিরপুর ১০', homeFee: 200, rating: 4.6, pharmacyFee: 50 },
    { id: 'ibnsina', name: 'Ibn Sina Diagnostic', nameEn: 'Ibn Sina Diagnostic', nameBn: 'ইবনে সিনা ডায়াগনস্টিক', area: 'Kallyanpur', areaBn: 'কল্যাণপুর', homeFee: 150, rating: 4.5, pharmacyFee: 40 },
    { id: 'praava', name: 'Praava Health', nameEn: 'Praava Health', nameBn: 'প্রাভা হেলথ', area: 'Banani', areaBn: 'বনানী', homeFee: 300, rating: 4.8, pharmacyFee: 60 },
];
// `tat` (report time) is display text → a getter that follows the app language; `tatBn` stays Bangla.
const TAT_EN = { 'একই দিন': 'Same day', 'সাথে সাথে': 'Right away', '৪ ঘণ্টা': '4 hours', '৬ ঘণ্টা': '6 hours', '২৪ ঘণ্টা': '24 hours', '৪৮ ঘণ্টা': '48 hours' };
const withTat = (t) => {
    const tatBn = t.tat;
    return Object.defineProperty({ ...t, tatBn }, 'tat', { get: () => lx(tatBn, TAT_EN[tatBn] || tatBn), enumerable: true });
};
export const LAB_TESTS = [
    { code: 'CBC', name: 'CBC (Complete Blood Count)', price: 400, home: true, fasting: false, tat: 'একই দিন' },
    { code: 'RBS', name: 'Blood Sugar (RBS)', price: 150, home: true, fasting: false, tat: '৪ ঘণ্টা' },
    { code: 'FBS', name: 'Fasting Blood Sugar (FBS)', price: 150, home: true, fasting: true, tat: '৪ ঘণ্টা' },
    { code: 'HbA1c', name: 'HbA1c', price: 1100, home: true, fasting: false, tat: '২৪ ঘণ্টা' },
    { code: 'Lipid profile', name: 'Lipid Profile', price: 1200, home: true, fasting: true, tat: '২৪ ঘণ্টা' },
    { code: 'S. Creatinine', name: 'S. Creatinine', price: 500, home: true, fasting: false, tat: 'একই দিন' },
    { code: 'TSH', name: 'Thyroid (TSH)', price: 900, home: true, fasting: false, tat: '২৪ ঘণ্টা' },
    { code: 'Dengue NS1', name: 'Dengue NS1 Antigen', price: 500, home: true, fasting: false, tat: '৬ ঘণ্টা' },
    { code: 'Urine R/E', name: 'Urine R/E', price: 300, home: true, fasting: false, tat: 'একই দিন' },
    { code: 'Vitamin D', name: 'Vitamin D (25-OH)', price: 2500, home: true, fasting: false, tat: '৪৮ ঘণ্টা' },
    { code: 'Chest X-ray', name: 'Chest X-ray P/A view', price: 600, home: false, fasting: false, tat: 'একই দিন' },
    { code: 'ECG', name: 'ECG', price: 400, home: false, fasting: false, tat: 'সাথে সাথে' },
].map(withTat);
// [key, label] — label (index 1) is a getter that follows the app language; keys never change.
const step = (k, bn, en) => Object.defineProperty([k], 1, { get: () => lx(bn, en), enumerable: true });
export const LAB_STEPS = [
    step('booked', 'বুক হয়েছে', 'Booked'),
    step('assigned', 'টেকনোলজিস্ট নির্ধারিত', 'Technologist assigned'),
    step('collected', 'স্যাম্পল নেওয়া', 'Sample collected'),
    step('processing', 'ল্যাবে পরীক্ষা', 'Testing at the lab'),
    step('ready', 'রিপোর্ট রেডি', 'Report ready'),
];


/** Demo result values per test, so a finished booking puts a believable report in Health Records. */
// Each test's parameters (name, unit, normal range) — the lab's result form uses them as the template; the values here
// are only the demo fallback when nothing was typed.
export const DEMO_VALUES = {
    CBC: [
        { k: 'Hemoglobin', v: 11.6, unit: 'g/dL', ref: '12–15.5', flag: 'low' },
        { k: 'WBC', v: 6.8, unit: '×10⁹/L', ref: '4–11', flag: 'ok' },
        { k: 'Platelet', v: 240, unit: '×10⁹/L', ref: '150–450', flag: 'ok' },
    ],
    RBS: [{ k: 'Glucose (random)', v: 7.4, unit: 'mmol/L', ref: '< 7.8', flag: 'ok' }],
    FBS: [{ k: 'Glucose (fasting)', v: 6.4, unit: 'mmol/L', ref: '3.9–6.1', flag: 'high' }],
    HbA1c: [{ k: 'HbA1c', v: 7.1, unit: '%', ref: '< 6.5', flag: 'high' }],
    'Lipid profile': [
        { k: 'Total Cholesterol', v: 196, unit: 'mg/dL', ref: '< 200', flag: 'ok' },
        { k: 'LDL', v: 118, unit: 'mg/dL', ref: '< 100', flag: 'high' },
        { k: 'Triglyceride', v: 142, unit: 'mg/dL', ref: '< 150', flag: 'ok' },
    ],
    'S. Creatinine': [{ k: 'Creatinine', v: 0.9, unit: 'mg/dL', ref: '0.6–1.2', flag: 'ok' }],
    TSH: [{ k: 'TSH', v: 2.4, unit: 'mIU/L', ref: '0.4–4.0', flag: 'ok' }],
    'Dengue NS1': [{ k: 'NS1 Antigen', v: 'Negative', unit: '', ref: 'Negative', flag: 'ok' }],
    'Urine R/E': [{ k: 'Pus cell', v: '2–4', unit: '/HPF', ref: '0–5', flag: 'ok' }],
    'Vitamin D': [{ k: '25-OH Vitamin D', v: 18, unit: 'ng/mL', ref: '30–100', flag: 'low' }],
    'Chest X-ray': [{ k: 'Impression', v: 'No active lung lesion', unit: '', ref: '', flag: 'ok' }],
    ECG: [{ k: 'Rhythm', v: 'Normal sinus rhythm', unit: '', ref: '', flag: 'ok' }],
};

const iso = (dayOffset, h = 9, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};
const day = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Nasrin's own digital prescription — inserted into the shared registry on first open of the portal. */
export const PAT_OWN_RX = {
    id: 'RX-26-5TB3N7', code: '5TB3N7', patientId: 'pt3', doctorId: 'd4', status: 'issued', issuedAt: iso(-2, 11, 25),
    complaint: 'বুক জ্বালা, পেট ফাঁপা; হাঁচি-সর্দি ৩ দিন', diagnosis: 'Acid peptic disease, Allergic rhinitis',
    vitals: { bp: '110/70', temp: '98.4°F', weight: '56 kg' },
    items: [
        { medicineId: 3, dose: '1 Capsule', perDay: 2, timing: 'খাবারের আগে', days: 14, route: 'Oral', qty: 28, unit: 'Capsule', schedule: ['07:30', '19:30'] },
        { medicineId: 6, dose: '1 Tablet', perDay: 1, timing: 'রাতে', days: 7, route: 'Oral', qty: 7, unit: 'Tablet', schedule: ['22:00'] },
        { medicineId: 1, dose: '1 Tablet', perDay: 3, timing: 'খাবারের পরে (দরকার হলে)', days: 3, route: 'Oral', qty: 10, unit: 'Tablet', schedule: ['09:00', '15:00', '21:00'] },
        { medicineId: 11, dose: '1 Tablet', perDay: 1, timing: 'খাবারের পরে', days: 15, route: 'Oral', qty: 15, unit: 'Tablet', schedule: ['14:00'] },
    ],
    tests: ['CBC'], advice: 'ঝাল-তেল কম খাবেন, রাতে খাবারের ২ ঘণ্টা পরে শোবেন। ধুলাবালি এড়িয়ে চলুন।', followUpDays: 7,
    access: [],
    // নমুনা: bought at Shifa the same day — Seclo only 7 days' worth (of 14)
    dispense: { 3: 14, 6: 7, 1: 10, 11: 15 }, partial: true,
    dispenseLog: [{ at: iso(-2, 12, 10), by: 'Shifa Pharmacy', pharmacyId: 'shifa', saleId: 'INV-S-2195', lines: [{ medicineId: 3, base: 14 }, { medicineId: 6, base: 7 }, { medicineId: 1, base: 10 }, { medicineId: 11, base: 15 }] }],
};

/** A few days of dose history so adherence % has something to show. */
function seedDoseLog() {
    const log = {};
    const put = (rxId, idx, time, offset, status) => {
        log[`${rxId}|${idx}|${time}|${day(offset)}`] = { status, at: iso(offset, Number(time.slice(0, 2)), Number(time.slice(3))) };
    };
    for (let o = -5; o <= -1; o++) {
        put('RX-26-3QW9D1', 0, '08:00', o, o === -3 ? 'missed' : 'taken');
        put('RX-26-3QW9D1', 1, '09:00', o, 'taken');
        put('RX-26-3QW9D1', 1, '21:00', o, o === -2 || o === -4 ? 'missed' : 'taken');
    }
    for (let o = -2; o <= -1; o++) {
        put('RX-26-5TB3N7', 0, '07:30', o, 'taken');
        put('RX-26-5TB3N7', 0, '19:30', o, o === -1 ? 'missed' : 'taken');
        put('RX-26-5TB3N7', 1, '22:00', o, 'taken');
        put('RX-26-5TB3N7', 3, '14:00', o, 'taken');
    }
    return log;
}

export default {
    seed: () => ({
        pat_member: 'pt3',
        pat_doseLog: seedDoseLog(),
        // "ওষুধের হিসাব" (lib/medCourse.js): bought elsewhere (not on the app) · "এখনো আছে" (no refill nudges until then)
        // নমুনা (v114): father's Monas — 14 bought (two weeks) from the village pharmacy the day of the Rx → by the count it
        // is finished → tonight's dose asks "শেষ হওয়ার কথা — আছে?" (medicine-care-handoff.md §৬ case 4)
        pat_purchases: [{ id: 'PP-1', rxId: 'RX-26-9DL4X2', idx: 1, qty: 14, where: 'গ্রামের ফার্মেসি', at: iso(-15, 19, 0), demo: true }],
        pat_refillSnooze: {},
        pat_timePrefs: {},
        // { patientId: { pharmacyId, area, address, buy:'ask'|'auto', pay:'me'|'member'|'khata', ... } } — lib/carePlan.js
        // নমুনা (v114): father's medicine from Shifa, asked before it runs out, on the khata (case 1)
        pat_carePlans: { pt5: { pharmacyId: 'shifa', area: 'Mirpur 10', address: 'House 12, Road 4, Mirpur 10', buy: 'ask', pay: 'khata', lastOrderAt: iso(-14, 10, 0), updatedAt: iso(-34, 9, 0), demo: true } },
        pat_rxStarts: {}, // { rxId: 'YYYY-MM-DD' | 'notyet' } — the patient's answer "কবে থেকে খাওয়া শুরু করলেন?"
        pat_checkins: [],
        pat_uploads: [
            { id: 'UP-11', patientId: 'pt5', doctorName: 'Prof. Dr. A K M Fazlul Haque (Cardiology)', date: day(-40), note: 'NICVD চেম্বার — কাগজের প্রেসক্রিপশন', source: 'scanned_prescription', review: 'verified', at: iso(-40, 12) },
        ],
        pat_accessRequests: [
            { id: 'AR-71', rxId: 'RX-26-3QW9D1', pharmacyId: 'lazz', at: iso(0, 9, 55), status: 'pending', reason: 'বাবার ওষুধ নিতে আসা ব্যক্তি Rx দেখাতে চেয়েছেন' },
            { id: 'AR-70', rxId: 'RX-26-5TB3N7', pharmacyId: 'popular', at: iso(0, 8, 40), status: 'pending', reason: 'কাউন্টারে Rx Code দিয়ে খোঁজা হয়েছে' },
        ],
        pat_waitlist: [
            { id: 'WL-21', patientId: 'pt3', medicineId: 8, pharmacyId: 'shifa', qty: 3, unit: 'Tablet', notify: true, status: 'waiting', at: iso(-1, 18, 20) },
            { id: 'WL-19', patientId: 'pt5', medicineId: 7, pharmacyId: 'popular', qty: 1, unit: 'Strip', notify: true, status: 'available', at: iso(-3, 10, 5), reservedUntil: iso(1, 10, 5) },
        ],
        pat_reminderPrefs: { app: true, sms: true, whatsapp: false, caregiver: true },
        pat_reports: [
            {
                id: 'RP-8', patientId: 'pt3', name: 'CBC (Complete Blood Count)', lab: 'Popular Diagnostic Centre, Mirpur', date: day(-1),
                values: [
                    { k: 'Hemoglobin', v: 10.8, unit: 'g/dL', ref: '12–15.5', flag: 'low' },
                    { k: 'WBC', v: 7.2, unit: '×10⁹/L', ref: '4–11', flag: 'ok' },
                    { k: 'Platelet', v: 265, unit: '×10⁹/L', ref: '150–450', flag: 'ok' },
                    { k: 'ESR', v: 28, unit: 'mm/1st hr', ref: '0–20', flag: 'high' },
                    { k: 'MCV', v: 76, unit: 'fL', ref: '80–100', flag: 'low' },
                ],
            },
            {
                id: 'RP-6', patientId: 'pt5', name: 'HbA1c', lab: 'Ibn Sina Diagnostic, Kallyanpur', date: day(-9),
                values: [{ k: 'HbA1c', v: 7.6, unit: '%', ref: '< 6.5 (diabetic target < 7)', flag: 'high' }],
            },
            // an older HbA1c — the report and history show "আগে ৮.১ → এখন ৭.৬" (KEY v103)
            {
                id: 'RP-3', patientId: 'pt5', name: 'HbA1c', lab: 'Ibn Sina Diagnostic, Kallyanpur', date: day(-130),
                values: [{ k: 'HbA1c', v: 8.1, unit: '%', ref: '< 6.5 (diabetic target < 7)', flag: 'high' }],
            },
            {
                id: 'RP-5', patientId: 'pt5', name: 'Lipid Profile', lab: 'Ibn Sina Diagnostic, Kallyanpur', date: day(-9),
                values: [
                    { k: 'Total Cholesterol', v: 212, unit: 'mg/dL', ref: '< 200', flag: 'high' },
                    { k: 'LDL', v: 128, unit: 'mg/dL', ref: '< 100', flag: 'high' },
                    { k: 'HDL', v: 44, unit: 'mg/dL', ref: '> 40', flag: 'ok' },
                    { k: 'Triglyceride', v: 168, unit: 'mg/dL', ref: '< 150', flag: 'high' },
                ],
            },
        ],
        pat_vitals: [
            ...[
                [-12, 146, 92], [-10, 142, 90], [-8, 138, 88], [-6, 140, 90], [-4, 134, 86], [-2, 130, 84], [-1, 128, 82],
            ].map(([o, sys, dia], i) => ({ id: `VT-B${i}`, patientId: 'pt5', type: 'bp', sys, dia, at: iso(o, 8, 15) })),
            ...[
                [-12, 9.4], [-10, 8.8], [-8, 9.1], [-6, 8.2], [-4, 7.9], [-2, 7.4], [-1, 7.1],
            ].map(([o, v], i) => ({ id: `VT-S${i}`, patientId: 'pt5', type: 'sugar', value: v, fasting: true, at: iso(o, 7, 30) })),
            { id: 'VT-N1', patientId: 'pt3', type: 'bp', sys: 110, dia: 70, at: iso(-2, 11) },
        ],
        pat_vaccines: [
            { id: 'VX-1', patientId: 'pt4', name: 'BCG', dose: 'জন্মের সময়', due: day(-2550), status: 'given', place: 'EPI Centre, Mirpur' },
            { id: 'VX-2', patientId: 'pt4', name: 'Pentavalent + OPV + PCV', dose: '৩ ডোজ (৬, ১০, ১৪ সপ্তাহ)', due: day(-2450), status: 'given', place: 'EPI Centre, Mirpur' },
            { id: 'VX-3', patientId: 'pt4', name: 'MR (হাম-রুবেলা)', dose: '২ ডোজ (৯ ও ১৫ মাস)', due: day(-2100), status: 'given', place: 'EPI Centre, Mirpur' },
            { id: 'VX-4', patientId: 'pt4', name: 'Hepatitis A', dose: '২ ডোজ', due: day(-1900), status: 'given', place: 'Dhaka Shishu Hospital' },
            { id: 'VX-5', patientId: 'pt4', name: 'Influenza (বার্ষিক)', dose: '১ ডোজ — প্রতি বছর', due: day(12), status: 'due' },
            { id: 'VX-6', patientId: 'pt4', name: 'Typhoid Conjugate (TCV) booster', dose: 'বুস্টার', due: day(45), status: 'due' },
            { id: 'VX-7', patientId: 'pt4', name: 'Tdap booster', dose: '১০–১২ বছর বয়সে', due: day(1100), status: 'due' },
        ],
        pat_documents: [
            { id: 'DC-3', patientId: 'pt5', name: 'ECG — NICVD', kind: 'PDF', date: day(-40) },
            { id: 'DC-2', patientId: 'pt4', name: 'জন্ম নিবন্ধন ও টিকা কার্ড', kind: 'Image', date: day(-300) },
            { id: 'DC-1', patientId: 'pt3', name: 'Ultrasound — Whole abdomen', kind: 'PDF', date: day(-120) },
        ],
        // AI checks done in the app (one Care Case each — see care.js CC-10321 🟠 booked, CC-10322 🟢 self-care + check-in).
        pat_aiChecks: [
            { id: 'AI-21', at: iso(0, 7, 40), patientId: 'pt3', level: 'green', urgency: 'green', complaints: ['headache'], reasons: ['কোনো বিপদচিহ্ন পাওয়া যায়নি'], caseId: 'CC-10322' },
            { id: 'AI-20', at: iso(-1, 19, 5), patientId: 'pt4', level: 'yellow', urgency: 'yellow', complaints: ['diarrhea'], reasons: ['দিনে ৮ বারের বেশি পাতলা পায়খানা'], caseId: 'CC-10321' },
        ],
        // Patient credit — ONLY from refunds (doctor no-show etc.), used on the next booking. No wallet top-up (BD e-money licensing).
        pat_credits: [
            { id: 'CRD-1', patientId: 'pt3', amount: 500, at: iso(-3, 21, 30), expiresAt: iso(180, 21, 30), source: 'refund', ref: 'AP-899', origin: { method: 'bKash', account: '01644-112299' }, note: 'Dr. Farhana Akter যোগ দেননি — যেকোনো ডাক্তারের পরের বুকিংয়ে', status: 'available' },
        ],
        pat_refunds: [],
        pat_payments: [
            { id: 'PAY-46', at: iso(-1, 19, 12), for: 'Video consult — Dr. Nusrat Jahan (Ayaan, AP-910) · AI কেস CC-10321', amount: 800, method: 'bKash', status: 'paid' },
            { id: 'PAY-45', at: iso(-3, 21, 30), for: 'টাকা ফেরত → ক্রেডিট — Dr. Farhana Akter যোগ দেননি (AP-899)', amount: -500, method: 'ক্রেডিট', status: 'refunded' },
            { id: 'PAY-44', at: iso(0, 9, 10), for: 'Video consult — Dr. Tanvir Ahmed (AP-906)', amount: 400, method: 'bKash', status: 'paid' },
            { id: 'PAY-43', at: iso(0, 8, 5), for: 'Video consult — Dr. Nusrat Jahan (Ayaan, AP-905)', amount: 800, method: 'bKash', status: 'paid' },
            { id: 'PAY-41', at: iso(-1, 20, 30), for: 'Video consult — Dr. Mahmudul Hasan (বাবা, AP-904)', amount: 700, method: 'Card', status: 'paid' },
            { id: 'PAY-40', at: iso(-4, 20, 0), for: 'Case review — Dr. Farhana Akter (AP-899)', amount: 500, method: 'bKash', status: 'paid' },
            { id: 'PAY-38', at: iso(-12, 19, 0), for: 'Lakeside Pharma — ওষুধ (COD)', amount: 1260, method: 'COD', status: 'paid' },
        ],
        pat_membership: 'free',
        pat_consent: { doctorsWithAppointment: true, pharmacyByCode: true, caregiverFamily: true, aiSummary: true, anonResearch: false },
        pat_notif: { dose: true, followup: true, orders: true, offers: false },
        pat_myMeds: [
            { id: 'MM-3', patientId: 'pt3', medicineId: null, name: 'Calbo-D (Calcium + Vit D)', dose: '1 Tablet', times: ['13:30'], days: null, start: day(-20), prn: false, note: 'নিজে যোগ করা — গাইনি ডাক্তারের পরামর্শে', active: true },
            { id: 'MM-2', patientId: 'pt3', medicineId: 1, name: 'Napa 500', dose: '1 Tablet', times: [], days: null, start: day(-30), prn: true, maxPerDay: 4, minGapH: 6, note: 'মাথা ব্যথা / জ্বর হলে', active: true },
            { id: 'MM-1', patientId: 'pt5', medicineId: null, name: 'Nitroglycerin spray', dose: '1 puff (জিভের নিচে)', times: [], days: null, start: day(-40), prn: true, maxPerDay: 3, minGapH: 0.1, note: 'বুকে ব্যথা হলে — ৩ বারে না কমলে হাসপাতালে যান', active: true },
        ],
        pat_prnLog: [{ id: 'PRN-1', patientId: 'pt3', ref: 'MM-2', name: 'Napa 500', at: iso(-1, 16, 10) }],
        pat_labBookings: [
            { id: 'LB-12', patientId: 'pt5', labId: 'ibnsina', tests: ['HbA1c', 'Lipid profile'], home: true, address: 'House 12, Road 4, Mirpur 10, Dhaka', date: day(-9), slot: '07:00–09:00', total: 2450, payment: 'bKash', status: 'ready', reportId: 'RP-6', at: iso(-10, 20) },
            // Booked at Shifa's counter (bookedBy) — the lab pays Shifa its fixed booking fee; the patient pays the lab.
            { id: 'LB-15', patientId: 'pt8', labId: 'popular', tests: ['Lipid profile', 'S. Creatinine'], home: false, date: day(-3), slot: '09:00–11:00', total: 1700, payment: 'COD', status: 'ready', bookedBy: 'shifa', at: iso(-4, 18) },
            { id: 'LB-16', patientId: 'pt10', labId: 'popular', tests: ['FBS', 'HbA1c'], home: true, address: 'Mirpur 10', date: day(-1), slot: '07:00–09:00', total: 1450, payment: 'COD', status: 'processing', bookedBy: 'shifa', at: iso(-2, 19) },
            { id: 'LB-17', patientId: 'pt1', labId: 'ibnsina', tests: ['CBC'], home: false, date: day(0), slot: '16:00–18:00', total: 400, payment: 'COD', status: 'booked', bookedBy: 'shifa', at: iso(0, 10) },
        ],
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        pat_setMember: (id) => setState((s) => ({ ...s, pat_member: id })),

        /** Make sure the patient's own digital Rx exists in the shared registry (idempotent). */
        pat_ensureOwnRx: () => {
            if ((getState().prescriptions || []).some((r) => r.id === PAT_OWN_RX.id)) return;
            setState((s) => (s.prescriptions.some((r) => r.id === PAT_OWN_RX.id) ? s : { ...s, prescriptions: [...s.prescriptions, PAT_OWN_RX] }));
        },

        /** Mark a dose. Double tap on the same status does nothing (no double count). */
        pat_logDose: (key, status) => {
            const cur = getState().pat_doseLog[key];
            if (cur?.status === status && status !== 'snoozed') return;
            const until = status === 'snoozed' ? new Date(Date.now() + 30 * 60000).toISOString() : undefined;
            const late = doseDayOf(key) < localDay() || undefined; // answered on a later day ("পরে দেওয়া" — the doctor sees it)
            setState((s) => ({ ...s, pat_doseLog: { ...s.pat_doseLog, [key]: { status, at: new Date().toISOString(), until, late } } }));
            notify(
                status === 'taken' ? 'ডোজ নেওয়া হয়েছে ✓' : status === 'missed' ? 'খাননি হিসেবে লেখা হলো' : status === 'skipped' ? 'এবার বাদ দেওয়া হলো — নিয়ম ভাঙা ধরা হবে না' : '৩০ মিনিট পরে আবার মনে করাবো',
                status === 'missed' ? 'error' : 'success',
            );
        },

        /** The patient's own photo of a medicine (their pack looks different from Admin's picture). '' = back to Admin's. */
        pat_setMedPhoto: (medicineId, photo, { quiet } = {}) => {
            setState((s) => {
                const all = { ...(s.pat_medPhotos || {}) };
                if (photo) all[medicineId] = photo;
                else delete all[medicineId];
                return { ...s, pat_medPhotos: all };
            });
            if (!quiet) notify(photo ? 'আপনার ছবি রাখা হলো — এখন থেকে এটাই দেখাবে' : 'Admin-এর ছবি আবার দেখাবে');
        },

        /** Several doses at once — "হ্যাঁ, সব খেয়েছি" for the days the patient forgot to tick. One message. */
        pat_logDoses: (keys, status) => {
            if (!keys.length) return;
            const at = new Date().toISOString();
            setState((s) => {
                const log = { ...s.pat_doseLog };
                keys.forEach((k) => (log[k] = { status, at, late: doseDayOf(k) < localDay() || undefined }));
                return { ...s, pat_doseLog: log };
            });
            notify(`${keys.length}টা ডোজ "${status === 'taken' ? 'খেয়েছেন' : 'খাননি'}" লেখা হলো — পরে বদলাতে পারবেন`);
        },
        /** "টিক না দিলে খেয়েছি ধরে নাও" for one person — from today on (older unticked days stay as they are). */
        pat_setAutoTaken: (memberId, on) => {
            setState((s) => {
                const all = { ...(s.pat_timePrefs?.__autoTaken || {}) };
                if (on) all[memberId] = all[memberId] || localDay();
                else delete all[memberId];
                return { ...s, pat_timePrefs: { ...s.pat_timePrefs, __autoTaken: all } };
            });
            notify(on ? 'চালু — টিক না দিলে ২ ঘণ্টা পরে "খেয়েছেন" ধরা হবে (হালকা ✓)' : 'বন্ধ — টিক না দিলে "নিশ্চিত না" থাকবে');
        },
        /** "মনে নেই" on the catch-up card — stop asking about unticked doses up to this day. */
        pat_catchupSeen: (memberId, day) => setState((s) => ({ ...s, pat_reminderPrefs: { ...s.pat_reminderPrefs, catchupSeen: { ...(s.pat_reminderPrefs?.catchupSeen || {}), [memberId]: day } } })),

        /** "অন্য দোকান থেকে কিনেছি" — a purchase the app did not see (shop not on the app). qty in the prescribed unit. */
        pat_addPurchase: ({ rxId, idx, qty, where }) => {
            if (!(Number(qty) > 0)) return;
            setState((s) => ({ ...s, pat_purchases: [...(s.pat_purchases || []), { id: nextId('PP'), rxId, idx, qty: Number(qty), where: where || 'অন্য দোকান', at: new Date().toISOString() }] }));
            notify('কেনা যোগ হলো — কত দিন চলবে তা নতুন করে হিসাব হলো');
        },

        /** "এখনো আছে" — no refill nudge (app, pharmacy list) for these days. key = rxId|idx */
        pat_snoozeRefill: (key, days = 3) => {
            const until = new Date(Date.now() + days * 864e5).toISOString();
            setState((s) => ({ ...s, pat_refillSnooze: { ...(s.pat_refillSnooze || {}), [key]: until } }));
            notify(`ঠিক আছে — ${days === 3 ? '৩' : days === 7 ? '৭' : days} দিন আর মনে করানো হবে না`);
        },

        /** Skip a dose on purpose (with reason) — different from forgetting (missed). */
        pat_skipDose: (key, reason) => {
            setState((s) => ({ ...s, pat_doseLog: { ...s.pat_doseLog, [key]: { status: 'skipped', reason, at: new Date().toISOString() } } }));
            notify(`এবার বাদ — ${reason}। “খাননি” ধরা হবে না।`);
        },

        /** Make sure the demo has one delivered order of the patient (to try Return). */
        pat_ensureDemoOrder: () => {
            if ((getState().orders || []).some((o) => o.id === 'ORD-488')) return;
            setState((s) =>
                s.orders.some((o) => o.id === 'ORD-488')
                    ? s
                    : {
                          ...s,
                          orders: [
                              ...s.orders,
                              {
                                  id: 'ORD-488', patientId: 'pt3', forPatientId: 'pt3', pharmacyId: 'lazz', at: iso(-2, 18, 20), deliveredAt: iso(-2, 20, 5), status: 'delivered', delivery: 'home',
                                  address: 'House 12, Road 4, Mirpur 10', payment: 'COD', deliveryCharge: 60, total: 348,
                                  lines: [
                                      { medicineId: 3, unit: 'Strip', qty: 2 },
                                      { medicineId: 6, unit: 'Strip', qty: 1 },
                                      { medicineId: 1, unit: 'Strip', qty: 2 },
                                  ],
                              },
                          ],
                      },
            );
        },

        /* ---------- manual medicines + as-needed (PRN) ---------- */
        pat_saveMyMed: (med) => {
            const id = med.id || nextId('MM');
            setState((s) => {
                const exists = s.pat_myMeds.some((m) => m.id === id);
                const row = { active: true, start: localDay(), times: [], ...med, id };
                return { ...s, pat_myMeds: exists ? s.pat_myMeds.map((m) => (m.id === id ? row : m)) : [row, ...s.pat_myMeds] };
            });
            notify(med.id ? 'আপডেট হয়েছে' : med.prn ? 'প্রয়োজনে (SOS) ওষুধ যোগ হয়েছে' : 'ওষুধ ও রিমাইন্ডার যোগ হয়েছে');
            return id;
        },
        pat_removeMyMed: (id) => {
            setState((s) => ({ ...s, pat_myMeds: s.pat_myMeds.map((m) => (m.id === id ? { ...m, active: false } : m)) }));
            notify('রিমাইন্ডার বন্ধ করা হয়েছে');
        },
        pat_takePrn: ({ patientId, ref, name }) => {
            setState((s) => ({ ...s, pat_prnLog: [{ id: nextId('PRN'), patientId, ref, name, at: new Date().toISOString() }, ...s.pat_prnLog] }));
            notify(`${name} — নেওয়া রেকর্ড হয়েছে`);
        },

        /* ---------- order return ---------- */
        pat_requestReturn: (orderId, req) => {
            setState((s) => ({ ...s, orders: s.orders.map((o) => (o.id === orderId ? { ...o, return: { id: nextId('RET'), status: 'requested', at: new Date().toISOString(), ...req } } : o)) }));
            notify('ফেরতের অনুরোধ ফার্মেসিতে গেছে — তারা যোগাযোগ করবে');
        },
        /** Demo: the pharmacy answers the return (approved → refunded, or rejected). */
        pat_resolveReturn: (orderId, status) => {
            const o = getState().orders.find((x) => x.id === orderId);
            setState((s) => ({ ...s, orders: s.orders.map((x) => (x.id === orderId && x.return ? { ...x, return: { ...x.return, status, resolvedAt: new Date().toISOString() } } : x)) }));
            if (status === 'refunded' && o?.return) {
                setState((s) => ({ ...s, pat_payments: [{ id: nextId('PAY'), at: new Date().toISOString(), for: `টাকা ফেরত — ${o.id} ফেরত`, amount: -o.return.amount, method: o.return.refundTo, status: 'refunded' }, ...s.pat_payments] }));
            }
            notify(status === 'approved' ? 'ফার্মেসি ফেরত মেনে নিয়েছে — পিকআপ আসবে' : status === 'refunded' ? `টাকা ফেরত ${o?.return?.refundTo === 'bKash' ? 'bKash-এ' : 'নগদে'} পাঠানো হয়েছে` : 'ফার্মেসি ফেরত নেয়নি', status === 'rejected' ? 'error' : 'success');
        },

        /* ---------- prescription-photo order ---------- */
        pat_photoOrder: ({ forPatientId, pharmacyId, photo, delivery, address, note }) => {
            const id = nextId('ORD');
            setState((s) => ({
                ...s,
                orders: [{ id, kind: 'photo', patientId: 'pt3', forPatientId, pharmacyId, photo, note, delivery, address, payment: 'COD', deliveryCharge: delivery === 'home' ? 40 : 0, at: new Date().toISOString(), status: 'photo_review', lines: [] }, ...s.orders],
            }));
            notify('ছবি পাঠানো হয়েছে — ফার্মাসিস্ট দেখে কার্ট বানিয়ে দেবেন');
            return id;
        },
        /** Demo stand-in for the pharmacy: pharmacist reads the photo and builds the cart. */
        pat_demoBuildCart: (orderId) => {
            setState((s) => {
                const o = s.orders.find((x) => x.id === orderId);
                if (!o) return s;
                const lines = [
                    { medicineId: 3, unit: 'Strip', qty: 2 },
                    { medicineId: 9, unit: 'Strip', qty: 3 },
                    { medicineId: 1, unit: 'Strip', qty: 1 },
                ];
                const meds = s.medicines;
                const sub = lines.reduce((a, l) => {
                    const m = meds.find((x) => x.id === l.medicineId);
                    return a + (m ? (m.pack.find((p) => p.unit === l.unit)?.base || 1) * l.qty * m.mrp : 0);
                }, 0);
                return { ...s, orders: s.orders.map((x) => (x.id === orderId ? { ...x, status: 'quote', lines, total: Math.round(sub + (x.deliveryCharge || 0)), pharmacistNote: 'Rx অনুযায়ী ৩টি ওষুধ। ২য় লাইন একটু অস্পষ্ট — Comet 500 (Metformin) ধরে নিয়েছি, ভুল হলে জানাবেন।' } : x)) };
            });
            notify('ফার্মেসি কার্ট পাঠিয়েছে — দেখে কনফার্ম করুন');
        },
        pat_confirmQuote: (orderId, ok) => {
            setState((s) => ({ ...s, orders: s.orders.map((x) => (x.id === orderId ? { ...withStatus(x, ok ? 'accepted' : 'cancelled'), confirmedAt: new Date().toISOString() } : x)) }));
            notify(ok ? 'কনফার্ম হয়েছে — ফার্মেসি ওষুধ গোছাচ্ছে' : 'অর্ডার বাতিল', ok ? 'success' : 'error');
        },

        /* ---------- lab test booking ---------- */
        pat_bookLab: (b) => {
            const id = nextId('LB');
            setState((s) => ({ ...s, pat_labBookings: [{ id, status: 'booked', at: new Date().toISOString(), ...b }, ...s.pat_labBookings] }));
            notify(b.home ? 'টেস্ট বুক হয়েছে — নির্ধারিত সময়ে বাসা থেকে স্যাম্পল নেবে' : 'টেস্ট বুক হয়েছে — ল্যাবে গিয়ে স্যাম্পল দিন');
            return id;
        },
        /** Cancel before the sample is taken: money paid by bKash/card goes back the same way (refund row → "ফেরত আসছে"). */
        pat_cancelLab: (id) => {
            const b = getState().pat_labBookings.find((x) => x.id === id);
            if (!b || !['booked', 'assigned'].includes(b.status)) return;
            const paid = b.payment && b.payment !== 'COD' ? Number(b.total) || 0 : 0;
            const owner = b.patientId;
            const account = (getState().patients || []).find((p) => p.id === b.patientId)?.phone || '';
            const rid = paid ? nextId('RFD') : null;
            setState((s) => ({
                ...s,
                pat_labBookings: s.pat_labBookings.map((x) => (x.id === id ? { ...x, status: 'cancelled', cancelledAt: new Date().toISOString(), ...(rid ? { refundId: rid } : {}) } : x)),
                pat_refunds: rid ? [{ id: rid, patientId: owner, amount: paid, method: b.payment, account, status: 'processing', at: new Date().toISOString(), ref: id, for: `ল্যাব টেস্ট বাতিল (${id})` }, ...(s.pat_refunds || [])] : s.pat_refunds,
            }));
            notify(paid ? `বুকিং বাতিল — ৳${paid} ${b.payment}-এ ফেরত আসছে (${refundRules(getState()).refundDays})` : 'বুকিং বাতিল — কোনো টাকা দেওয়া হয়নি', 'info');
        },
        /**
         * Move a lab booking to its next step (lab portal; one button per step). Every step is logged (`log`) — the
         * patient's bell shows it free in the app (no SMS: the page shows it). extra:
         *   accept (→ assigned): technician { name, phone } — the lab's own staff who goes to the home;
         *   sign (→ ready):      results { [testCode]: [{ k, v, unit, ref, flag }] } typed by the lab, and/or
         *                        files { [testCode]: 'report.pdf' }, signedBy. Nothing typed → demo values, marked demo.
         * POST /lab/bookings/{id}/advance { technician_id | results | files }.
         */
        pat_advanceLab: (id, extra = {}) => {
            const s0 = getState();
            const b = s0.pat_labBookings.find((x) => x.id === id);
            if (!b) return;
            const order = LAB_STEPS.map(([k]) => k);
            const next = order[order.indexOf(b.status) + 1];
            if (!next) return;
            // Facility registry first (lab portal), the old static list as fallback.
            const lab = (s0.fc_facilities || []).find((l) => l.id === b.labId) || LABS.find((l) => l.id === b.labId);
            const reportId = next === 'ready' ? nextId('RP') : b.reportId;
            const at = new Date().toISOString();
            const tech = next === 'assigned' && extra.technician ? extra.technician : null;
            setState((s) => ({
                ...s,
                pat_labBookings: s.pat_labBookings.map((x) =>
                    x.id === id
                        ? {
                              ...x, status: next, reportId, readyAt: next === 'ready' ? at : x.readyAt,
                              log: [...(x.log || []), { s: next, at }],
                              ...(tech ? { technician: `${tech.name} (${tech.phone})`, techName: tech.name, techPhone: tech.phone } : {}),
                              ...(next === 'ready' && extra.signedBy ? { signedBy: extra.signedBy } : {}),
                          }
                        : x,
                ),
                pat_reports:
                    next === 'ready'
                        ? [
                              ...b.tests.map((t, i) => {
                                  const typed = extra.results?.[t]?.filter((r) => String(r.v ?? '').trim() !== '');
                                  return {
                                      id: i === 0 ? reportId : `${reportId}-${i}`, patientId: b.patientId, name: LAB_TESTS.find((x) => x.code === t)?.name || t, lab: `${lab?.name}, ${lab?.area}`,
                                      date: localDay(), values: typed?.length ? typed : extra.files?.[t] ? [] : DEMO_VALUES[t] || [], bookingId: id,
                                      ...(extra.files?.[t] ? { file: extra.files[t] } : {}), ...(extra.signedBy ? { signedBy: extra.signedBy } : {}),
                                      ...(!typed?.length && !extra.files?.[t] ? { demo: true } : {}),
                                  };
                              }),
                              ...s.pat_reports,
                          ]
                        : s.pat_reports,
            }));
            notify(next === 'ready' ? 'রিপোর্ট রেডি — রোগীর হেলথ রেকর্ডে গেছে, রোগী অ্যাপে জানলেন' : `আপডেট: ${LAB_STEPS.find(([k]) => k === next)[1]} — রোগী অ্যাপে দেখছেন`);
        },

        pat_undoDose: (key) =>
            setState((s) => {
                const { [key]: _drop, ...rest } = s.pat_doseLog;
                return { ...s, pat_doseLog: rest };
            }),

        /**
         * Several reminder times at once ("সকালের সব ওষুধ একসাথে"). map = { timeKey: 'HH:MM' | null } (null = back to
         * the doctor's / routine time); drop = older rxId|idx|HH:MM keys of the same doses, replaced by these.
         */
        pat_setTimePrefs: (map, drop = []) => {
            setState((s) => {
                const p = { ...(s.pat_timePrefs || {}) };
                drop.forEach((k) => delete p[k]);
                Object.entries(map).forEach(([k, v]) => (v ? (p[k] = v) : delete p[k]));
                return { ...s, pat_timePrefs: p };
            });
            notify('রিমাইন্ডারের সময় বদলানো হলো — প্রতিদিন এই সময়ে আসবে');
        },
        /**
         * A pharmacy that is not on the list (the parents' village shop): name + phone → it joins the list as "not on
         * the app"; orders to it are confirmed by phone (ord_phoneConfirm), the same as other off-app shops.
         */
        pat_addShop: ({ name, phone, area }) => {
            const id = nextId('SHOP');
            setState((s) => ({ ...s, networkPharmacies: [...(s.networkPharmacies || []), { id, name, nameEn: name, area: area || '', address: area || '', phone, open: true, delivery: false, live: false, connected: false, sharing: 'none', addedBy: 'patient', addedAt: new Date().toISOString() }] }));
            notify(`${name} যোগ হলো — অর্ডার গেলে আমরা ফোন করে নিশ্চিত করব`);
            return id;
        },
        /** The guardian paid a shop's khata bill (these orders) — one payment row, the orders marked paid. */
        pat_payKhata: (orderIds, amount, shopName) => {
            const at = new Date().toISOString();
            setState((s) => ({
                ...s,
                orders: s.orders.map((o) => (orderIds.includes(o.id) ? { ...o, khataPaidAt: at } : o)),
                pat_payments: [{ id: nextId('PAY'), at, status: 'paid', for: `${shopName} — খাতার হিসাব (${String(orderIds.length).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])}টা অর্ডার)`, amount, method: 'bKash' }, ...(s.pat_payments || [])],
            }));
            notify(`${shopName}-এর খাতা শোধ হলো — ফার্মেসি খবর পেয়েছে`);
        },
        /** "চলবে" — an earlier medicine the newer prescription did not repeat goes on (asked once per new prescription). */
        pat_keepLine: (key, latestRxId) => {
            setState((s) => ({ ...s, pat_rxKeep: { ...(s.pat_rxKeep || {}), [key]: latestRxId } }));
            notify('ঠিক আছে — এটা চলবে, রিমাইন্ডার থাকবে');
        },
        /** "হাতে আছে" correction: what was really left from the earlier prescription (base units; null = the app's estimate). */
        pat_setCarry: (key, base) => {
            setState((s) => {
                const all = { ...(s.pat_carry || {}) };
                if (base == null) delete all[key];
                else all[key] = Math.max(0, Math.round(base));
                return { ...s, pat_carry: all };
            });
            notify('হাতে কত আছে ঠিক করা হলো — কবে শেষ হবে নতুন করে হিসাব হলো');
        },
        /** ওষুধ কেনার ব্যবস্থা for one person (lib/carePlan.js) — merged, so a tap can change one thing. */
        pat_setCarePlan: (patientId, patch, { quiet } = {}) => {
            setState((s) => ({ ...s, pat_carePlans: { ...(s.pat_carePlans || {}), [patientId]: { buy: 'ask', ...(s.pat_carePlans?.[patientId] || {}), ...patch, updatedAt: new Date().toISOString() } } }));
            if (!quiet) notify('ওষুধ কেনার ব্যবস্থা রাখা হলো — যেকোনো সময় বদলাতে পারবেন');
        },
        /** "কবে থেকে খাওয়া শুরু করলেন?" — 'YYYY-MM-DD', 'notyet' (not bought yet) or null (back to automatic). */
        pat_setRxStart: (rxId, day) => {
            setState((s) => {
                const all = { ...(s.pat_rxStarts || {}) };
                if (day) all[rxId] = day;
                else delete all[rxId];
                return { ...s, pat_rxStarts: all };
            });
            notify(day === 'notyet' ? 'ঠিক আছে — কিনলে জানাবেন, তখন থেকে রিমাইন্ডার শুরু হবে' : 'কোর্স সেই দিন থেকে গোনা হবে');
        },

        pat_setTimePref: (slotKey, time) => {
            setState((s) => ({ ...s, pat_timePrefs: { ...s.pat_timePrefs, [slotKey]: time } }));
            notify('রিমাইন্ডারের সময় বদলানো হয়েছে — ডাক্তারের নির্দেশনা একই থাকবে');
        },

        /** "আমার দিনের রুটিন" — meal / sleep times; every dose's reminder follows it (kept in pat_timePrefs.__routine). */
        pat_setRoutine: (patch) => {
            setState((s) => ({ ...s, pat_timePrefs: { ...s.pat_timePrefs, __routine: { on: false, breakfast: '08:00', lunch: '13:30', dinner: '21:00', sleep: '23:00', ...(s.pat_timePrefs?.__routine || {}), ...patch } } }));
        },

        /** Follow-up check-in. Also lands in the doctor's follow-up queue (shared `followups`). */
        pat_checkin: ({ patientId, rxId, doctorId, answer }) => {
            const priority = answer === 'ভালো' ? 'green' : answer === 'একই' ? 'yellow' : 'red';
            const id = nextId('FU');
            const at = new Date().toISOString();
            setState((s) => {
                // the doctor already set a follow-up on this prescription → answer THAT one (no second row in the
                // doctor's list); only a check-in without one creates a new row
                const open = (s.followups || []).find((f) => f.rxId && f.rxId === rxId && f.patientId === patientId && f.status === 'scheduled');
                const ans = { status: 'answered', priority, answer, answeredAt: at, method: open?.method === 'ai' ? 'app' : open?.method || 'app', report: `Patient app check-in: "${answer}"` };
                return {
                    ...s,
                    pat_checkins: [{ id, patientId, rxId, answer, priority, at }, ...s.pat_checkins],
                    followups: open
                        ? s.followups.map((f) => (f.id === open.id ? { ...f, ...ans } : f))
                        : [{ id, rxId, patientId, doctorId, due: at.slice(0, 10), ...ans }, ...(s.followups || [])],
                };
            });
            notify(priority === 'green' ? 'ধন্যবাদ! ভালো থাকুন' : 'ডাক্তারকে জানানো হয়েছে', priority === 'green' ? 'success' : 'error');
        },

        /**
         * "রিপোর্ট পাঠান" — free inside the Rx follow-up window: the report goes to the doctor who asked for the test as a
         * follow-up item (shared `followups`, kind 'report', status answered → the doctor's আজকের কাজ + ফলো-আপ queue).
         * Out of range values → yellow ("আবার দেখুন" is the doctor's one tap), all normal → green. Once per report.
         */
        pat_sendReport: (reportId) => {
            const s = getState();
            const rep = (s.pat_reports || []).find((r) => r.id === reportId);
            const m = reportDoctorOf(s, rep);
            if (!m || !m.free) {
                notify('এই রিপোর্ট ফ্রি পাঠানোর সময় পার হয়েছে — “রিপোর্ট দেখানো” বুক করুন', 'error');
                return null;
            }
            if ((s.followups || []).some((f) => f.kind === 'report' && f.reportId === reportId)) {
                notify(`আগেই পাঠানো হয়েছে — ${m.doctor.name} দেখবেন`, 'info');
                return null;
            }
            const off = rep.values.filter((v) => v.flag !== 'ok');
            const id = nextId('FU');
            const at = new Date().toISOString();
            const flagBn = { low: 'কম', high: 'বেশি' };
            const row = {
                id, kind: 'report', reportId, rxId: m.rx.id, patientId: rep.patientId, doctorId: m.doctor.id, due: at.slice(0, 10), status: 'answered', method: 'app', answeredAt: at,
                priority: off.length ? 'yellow' : 'green',
                answer: `রিপোর্ট পাঠিয়েছেন — ${rep.name}`,
                report: rep.values.length ? `${rep.lab} · ${off.length ? off.map((v) => `${v.k} ${v.v} ${v.unit} (${flagBn[v.flag] || v.flag})`).join(', ') : 'সব মান স্বাভাবিক'}` : `${rep.lab} · রিপোর্টের ছবি`,
            };
            setState((x) => ({ ...x, followups: [row, ...(x.followups || [])] }));
            notify(`রিপোর্ট ${m.doctor.name}-কে পাঠানো হলো — ফ্রি (ফলো-আপের মধ্যে) · উনি দেখে জানাবেন`, 'success');
            return id;
        },

        pat_uploadRx: (rec) => {
            const id = nextId('UP');
            setState((s) => ({ ...s, pat_uploads: [{ id, source: 'scanned_prescription', review: 'needs_review', at: new Date().toISOString(), ...rec }, ...s.pat_uploads] }));
            notify('কাগজের Rx সেভ হয়েছে — AI পড়া অংশ রিভিউ করুন');
            return id;
        },

        /**
         * The patient checked what the photo said. items (optional): [{ medicineId, name, dose, pattern '1+0+1', timing,
         * days }] → stored with reminder times (সকাল ৮ · দুপুর ২ · রাত ১০ from the pattern) and the same dose engine
         * schedules them from today. Without items it only marks the photo as checked (old behaviour).
         */
        pat_reviewUpload: (id, items) => {
            const SLOT = { 3: ['08:00', '14:00', '22:00'], 4: ['06:00', '12:00', '18:00', '22:00'] };
            const timesOf = (p) => {
                const parts = String(p || '').split('+');
                return parts.map((x, i) => (Number(x) > 0 ? (SLOT[parts.length] || SLOT[3])[i] : null)).filter(Boolean);
            };
            const rows = (items || []).map((it) => ({ ...it, perDay: timesOf(it.pattern).length, schedule: timesOf(it.pattern) }));
            setState((s) => ({ ...s, pat_uploads: s.pat_uploads.map((u) => (u.id === id ? { ...u, review: 'verified', reviewedAt: new Date().toISOString(), ...(rows.length ? { items: rows } : {}) } : u)) }));
            notify(rows.length ? `${rows.length}টা ওষুধের রিমাইন্ডার চালু হয়েছে — আজ থেকে মনে করাবো` : 'রিভিউ শেষ');
        },

        /** status: allowed | rejected. Granting itself is done by the shared grantRxAccess. */
        pat_resolveAccess: (id, status) => {
            setState((s) => ({ ...s, pat_accessRequests: s.pat_accessRequests.map((r) => (r.id === id ? { ...r, status, resolvedAt: new Date().toISOString() } : r)) }));
            if (status === 'rejected') notify('Request বাতিল করা হয়েছে', 'error');
        },

        pat_addWait: (row) => {
            const id = nextId('WL');
            setState((s) => ({ ...s, pat_waitlist: [{ id, notify: true, status: 'waiting', at: new Date().toISOString(), ...row }, ...s.pat_waitlist] }));
            notify('স্টকে এলেই জানানো হবে (Notify me)');
            return id;
        },
        pat_updateWait: (id, patch) => setState((s) => ({ ...s, pat_waitlist: s.pat_waitlist.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
        pat_removeWait: (id) => setState((s) => ({ ...s, pat_waitlist: s.pat_waitlist.filter((w) => w.id !== id) })),

        pat_setPrefs: (patch) => setState((s) => ({ ...s, pat_reminderPrefs: { ...s.pat_reminderPrefs, ...patch } })),
        /**
         * A family member with their OWN phone but no app (old father, basic phone) → each dose time an SMS goes to THAT
         * phone (pat_reminderPrefs.memberSms[pid]). Paid patient plans only (SMS costs money; same rule as the SMS row).
         */
        pat_setMemberSms: (pid, on) => {
            const s = getState();
            const m = s.patients.find((p) => p.id === pid);
            if (on && !m?.ownPhone) return notify('আগে পরিবার পাতায় ওঁর ফোন নম্বর দিন', 'error');
            if (on && (s.pat_membership || 'free') === 'free') return notify('ওঁর ফোনে SMS রিমাইন্ডার Plus / Care প্ল্যানে — অ্যাপের নোটিফিকেশন ফ্রি', 'error');
            setState((x) => ({ ...x, pat_reminderPrefs: { ...x.pat_reminderPrefs, memberSms: { ...(x.pat_reminderPrefs?.memberSms || {}), [pid]: !!on } } }));
            notify(on ? `${m.name}-এর ফোনে (${m.ownPhone}) ওষুধের সময় SMS যাবে` : `${m?.name || ''}-এর ফোনে SMS বন্ধ`, 'success');
        },

        /** rep.aiRead = values came from the photo (lib/reportReader) → "মিলিয়ে নিন" until the patient confirms. */
        pat_addReport: (rep) => {
            const id = nextId('RP');
            setState((s) => ({ ...s, pat_reports: [{ id, values: [], ...rep }, ...s.pat_reports] }));
            notify(rep.aiRead && rep.values?.length ? 'রিপোর্ট যোগ হয়েছে — AI-র পড়া মানগুলো ছবির সাথে মিলিয়ে নিন' : 'রিপোর্ট যোগ হয়েছে');
            return id;
        },
        /** The patient checked the AI-read numbers against the photo (fixed ones re-flag from the lab's range). */
        pat_checkReport: (id, values) => {
            setState((s) => ({ ...s, pat_reports: s.pat_reports.map((r) => (r.id === id ? { ...r, values, checked: true } : r)) }));
            notify('ঠিক আছে — রিপোর্ট সেভ হলো');
        },
        pat_addVital: (v) => {
            const id = nextId('VT');
            setState((s) => ({ ...s, pat_vitals: [...s.pat_vitals, { id, at: new Date().toISOString(), ...v }] }));
            notify('রিডিং সেভ হয়েছে');
        },
        pat_setVaccine: (id, patch) => {
            setState((s) => ({ ...s, pat_vaccines: s.pat_vaccines.map((v) => (v.id === id ? { ...v, ...patch } : v)) }));
            notify(patch.status === 'given' ? 'টিকা দেওয়া হয়েছে ✓' : 'আপডেট হয়েছে');
        },
        pat_addDocument: (doc) => {
            const id = nextId('DC');
            setState((s) => ({ ...s, pat_documents: [{ id, date: localDay(), ...doc }, ...s.pat_documents] }));
            notify('ডকুমেন্ট আপলোড হয়েছে');
        },

        pat_saveAiCheck: (row) => {
            const id = nextId('AI');
            // one AI check: counts for this person's free allowance + the platform's cost page (lib/usage.js)
            meter('pt:me', 'ai:care');
            meter('pt:all', 'ai:care');
            setState((s) => ({ ...s, pat_aiChecks: [{ id, at: new Date().toISOString(), ...row }, ...s.pat_aiChecks] }));
            return id;
        },

        pat_addPayment: (p) => setState((s) => ({ ...s, pat_payments: [{ id: nextId('PAY'), at: new Date().toISOString(), status: 'paid', ...p }, ...s.pat_payments] })),

        /** Use refund credit on a booking (oldest first). Returns the amount actually used. */
        pat_useCredit: (amount, ref) => {
            const need = Math.max(0, Math.round(Number(amount) || 0));
            const avail = (getState().pat_credits || []).filter(creditLive).reduce((a, c) => a + c.amount, 0);
            const used = Math.min(need, avail);
            if (!used) return 0;
            setState((s) => {
                let left = used;
                const pat_credits = (s.pat_credits || [])
                    .slice()
                    .sort((a, b) => a.at.localeCompare(b.at))
                    .flatMap((c) => {
                        if (!creditLive(c) || left <= 0) return [c];
                        const take = Math.min(c.amount, left);
                        left -= take;
                        const usedRow = { ...c, id: take === c.amount ? c.id : nextId('CRD'), amount: take, status: 'used', usedAt: new Date().toISOString(), usedFor: ref };
                        return take === c.amount ? [usedRow] : [usedRow, { ...c, amount: c.amount - take }];
                    });
                return { ...s, pat_credits };
            });
            return used;
        },

        /** "টাকা ফেরত নিন" on a credit: the whole credit goes back to its original method only (processing ৩–৭ কর্মদিবস). */
        pat_withdrawCredit: (creditId, fallback = {}) => {
            const c = (getState().pat_credits || []).find((x) => x.id === creditId);
            if (!c || !creditLive(c)) return;
            const method = c.origin?.method || fallback.method || 'bKash';
            const account = c.origin?.account || fallback.account || '';
            setState((s) => ({
                ...s,
                pat_credits: s.pat_credits.map((x) => (x.id === creditId ? { ...x, status: 'withdrawn', withdrawnAt: new Date().toISOString() } : x)),
                pat_refunds: [{ id: nextId('RFD'), patientId: c.patientId, amount: c.amount, method, account, status: 'processing', at: new Date().toISOString(), ref: c.ref, for: `ক্রেডিট তোলা (${c.ref || c.id})` }, ...(s.pat_refunds || [])],
            }));
            notify(`৳${c.amount} ${method}-এ ফেরত আসছে — ${refundRules(getState()).refundDays} (ডেমো)`, 'info');
        },

        /** Demo: the gateway confirms a refund → "ফেরত দেওয়া হয়েছে" + a payment-history row. */
        pat_completeRefund: (refundId) => {
            const r = (getState().pat_refunds || []).find((x) => x.id === refundId);
            if (!r || r.status === 'done') return;
            setState((s) => ({
                ...s,
                pat_refunds: s.pat_refunds.map((x) => (x.id === refundId ? { ...x, status: 'done', doneAt: new Date().toISOString() } : x)),
                pat_payments: [{ id: nextId('PAY'), at: new Date().toISOString(), for: `টাকা ফেরত — ${r.for}`, amount: -r.amount, method: r.method, status: 'refunded' }, ...(s.pat_payments || [])],
            }));
            notify(`ফেরত দেওয়া হয়েছে — ৳${r.amount} ${r.method}-এ`, 'success');
        },

        /** A refund still on its way to bKash → the patient prefers to use it now as credit (instant, any doctor). */
        pat_refundToCredit: (refundId) => {
            const r = (getState().pat_refunds || []).find((x) => x.id === refundId);
            if (!r || r.status !== 'processing') return;
            setState((s) => ({
                ...s,
                pat_refunds: s.pat_refunds.map((x) => (x.id === refundId ? { ...x, status: 'converted', doneAt: new Date().toISOString() } : x)),
                pat_credits: [{ id: nextId('CRD'), patientId: r.patientId, amount: r.amount, at: new Date().toISOString(), expiresAt: creditExpiry(s), source: 'refund', ref: r.ref, origin: { method: r.method, account: r.account }, note: `${r.for} — রোগী নিজে ক্রেডিট নিয়েছেন`, status: 'available' }, ...(s.pat_credits || [])],
            }));
            notify(`৳${r.amount} ক্রেডিটে যোগ হয়েছে — পরের বুকিংয়ে নিজে থেকে কাটবে`, 'success');
        },

        /** Patient shows their AI case to a pharmacy (consent) — it appears in that pharmacy's Care Desk with all answers. */
        pat_shareCase: (caseId, pharmacyId) => {
            const ph = (getState().networkPharmacies || []).find((p) => p.id === pharmacyId);
            setState((s) => ({
                ...s,
                careCases: s.careCases.map((c) =>
                    c.id === caseId ? { ...c, sharedWith: [...new Set([...(c.sharedWith || []), pharmacyId])], timeline: [...(c.timeline || []), { at: new Date().toISOString(), text: `রোগী কেস শেয়ার করেছেন — ${ph?.name || pharmacyId}` }] } : c,
                ),
            }));
            notify(`${ph?.name || 'ফার্মেসি'}-তে কেস শেয়ার হয়েছে — ফার্মাসিস্ট আপনার উত্তর দেখে কথা বলবেন`);
        },

        pat_setMembership: (plan) => setState((s) => ({ ...s, pat_membership: plan })),
        pat_setConsent: (patch) => setState((s) => ({ ...s, pat_consent: { ...s.pat_consent, ...patch } })),
        pat_setNotif: (patch) => setState((s) => ({ ...s, pat_notif: { ...s.pat_notif, ...patch } })),

        /** Edit the logged-in patient's own profile (shared `patients`). */
        pat_updateProfile: (id, patch) => {
            setState((s) => ({ ...s, patients: s.patients.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
            notify('প্রোফাইল আপডেট হয়েছে');
        },

        /** Add or edit a family member in the shared `patients` list and link to the guardian. */
        pat_saveMember: (member, guardianId = 'pt3') => {
            // family size by plan (Admin → রোগী plan → "পরিবারের কত জন"); people added before always stay
            if (!member.id) {
                const s0 = getState();
                const lim = planOf(s0, 'patient', s0.pat_membership || 'free')?.family;
                const have = (s0.patients.find((p) => p.id === guardianId)?.family || []).length;
                if (lim && have >= lim) {
                    notify(`এই প্ল্যানে পরিবারের ${fmtNum(lim)} জন — Care নিলে ৫ জন পর্যন্ত`, 'error');
                    return null;
                }
            }
            const id = member.id || nextId('pt');
            // ownPhone = the member's OWN phone (optional; an old father often has a basic phone). `phone` stays the
            // guardian's, so booking news keeps going to the one who manages it. No OTP gate for adults (practical rule):
            // ONE notice SMS to that phone when it is new — "না চাইলে STOP" — and that is all.
            const s0 = getState();
            const before = s0.patients.find((p) => p.id === id);
            const guardian0 = s0.patients.find((p) => p.id === guardianId);
            const own = String(member.ownPhone || '').replace(/\D/g, '');
            const notice = own.length >= 11 && own !== String(before?.ownPhone || '').replace(/\D/g, '') && own !== String(guardian0?.phone || '').replace(/\D/g, '');
            setState((s) => {
                const exists = s.patients.some((p) => p.id === id);
                const guardian = s.patients.find((p) => p.id === guardianId);
                const row = { phone: guardian?.phone, allergies: [], chronic: [], ...member, ownPhone: own || undefined, id, guardian: guardianId, ...(exists ? {} : { addedAt: new Date().toISOString() }) };
                let patients = exists ? s.patients.map((p) => (p.id === id ? { ...p, ...row } : p)) : [...s.patients, row];
                patients = patients.map((p) => (p.id === guardianId && !(p.family || []).includes(id) ? { ...p, family: [...(p.family || []), id] } : p));
                const sms = notice ? [{ id: nextId('SMS'), at: new Date().toISOString(), to: member.name, phone: own, kind: 'family_notice', ref: id, text: `${guardian?.name || 'আপনার পরিবারের একজন'} আপনাকে NKPharmix-এ পরিবারের লিস্টে যোগ করেছেন — ওষুধের সময় ও রিপোর্ট দেখবেন। না চাইলে STOP লিখে পাঠান।` }] : [];
                return { ...s, patients, sales_smsLog: sms.length ? [...sms, ...(s.sales_smsLog || [])] : s.sales_smsLog };
            });
            notify(`${member.id ? 'সদস্যের তথ্য আপডেট হয়েছে' : 'নতুন সদস্য যোগ হয়েছে'}${notice ? ` · ${member.name}-এর ফোনে একটা জানানো SMS গেল` : ''}`);
            return id;
        },

        /** First-day home (lib/firstDay.js): a step answered without doing it ("দরকার নেই" for family). */
        pat_firstDayMark: (accountId, step) => setState((s) => ({ ...s, pat_firstDay: { ...(s.pat_firstDay || {}), [accountId]: { ...(s.pat_firstDay?.[accountId] || {}), [step]: true } } })),

        /* ---------- notifications (portals/patient/notes.js) ---------- */
        /** Closing the bell = everything shown is read (the red count drops; old news stays in the list, greyed). */
        pat_seenNotes: () => setState((s) => ({ ...s, pat_notesSeenAt: new Date().toISOString() })),
        /**
         * Someone booked on MY phone at a desk (old father, an aunt) → "পরিবারে রাখুন": joins my family as is (their
         * history, allergies stay) so next time it is one tap. "না" → never asked again for that person.
         */
        pat_keepInFamily: (pid, guardianId = 'pt3') => {
            setState((s) => ({
                ...s,
                patients: s.patients.map((p) => (p.id === guardianId && !(p.family || []).includes(pid) ? { ...p, family: [...(p.family || []), pid] } : p.id === pid ? { ...p, guardian: p.guardian || guardianId } : p)),
            }));
            notify(`${getState().patients.find((p) => p.id === pid)?.name || 'সদস্য'} পরিবারে যোগ হয়েছেন`, 'success');
        },
        pat_skipFamilyOffer: (pid) => setState((s) => ({ ...s, pat_famSkip: [...new Set([...(s.pat_famSkip || []), pid])] })),
    }),
};
