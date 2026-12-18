// Health facilities (প্রতিষ্ঠান) — ONE model for lab, diagnostic centre, clinic, hospital, ambulance.
// Each type switches features on/off here, so adding clinic / hospital later = flip `ready` and fill its menus.
// Pure helpers: take the store state, return plain data. The portal, the patient app, pharmacy booking and Find all read these.

import { isInside } from './locations';
import { haversineKm, placeGeo } from './geo';

const HOME_KM = 15; // a lab with no "কোন এলাকায় নমুনা নিতে যান" set: home collection only this close
import { LAB_TESTS } from '../mock/slices/patient';

/**
 * features:
 *   tests      — publishes a test price list and takes lab bookings (sample at home / at the centre)
 *   bookings   — booking inbox (accept → sample → lab → report)
 *   reviews    — verified reviews after a finished booking
 *   statement  — monthly booking-fee statement for pharmacies
 *   call       — listed with a call button (ambulance), no in-app booking
 *   fleet      — vehicle kinds + starting fare (ambulance)
 */
export const FACILITY_TYPES = {
    lab: { bn: 'ল্যাব', en: 'Lab', ready: true, features: ['tests', 'bookings', 'reviews', 'statement'] },
    diagnostic: { bn: 'ডায়াগনস্টিক সেন্টার', en: 'Diagnostic centre', ready: true, features: ['tests', 'bookings', 'reviews', 'statement'] },
    ambulance: { bn: 'অ্যাম্বুলেন্স', en: 'Ambulance', ready: true, features: ['call', 'fleet', 'reviews'] },
    clinic: { bn: 'ক্লিনিক', en: 'Clinic', ready: false, features: ['tests', 'bookings', 'reviews'], next: 'ডাক্তার দেখানোর ফি, প্যাকেজ' },
    hospital: { bn: 'হাসপাতাল', en: 'Hospital', ready: false, features: ['tests', 'bookings', 'reviews'], next: 'কেবিন/বেডের আনুমানিক খরচ, প্যাকেজ (যেমন ডেলিভারি)' },
};
export const hasFeature = (fac, f) => !!FACILITY_TYPES[fac?.type]?.features.includes(f);
export const typeBn = (t) => FACILITY_TYPES[t]?.bn || t;

export const AMBULANCE_KINDS = [
    { id: 'basic', bn: 'সাধারণ' },
    { id: 'ac', bn: 'AC' },
    { id: 'icu', bn: 'ICU' },
    { id: 'freezer', bn: 'লাশবাহী (ফ্রিজার)' },
];

/** Review questions per type (one tap each; text optional). */
export const REVIEW_ASPECTS = {
    tests: [
        { k: 'clean', q: 'পরিষ্কার ছিল?' },
        { k: 'wait', q: 'অপেক্ষা কম ছিল?' },
        { k: 'behavior', q: 'ব্যবহার ভালো?' },
        { k: 'onTime', q: 'রিপোর্ট সময়মতো?' },
    ],
    ambulance: [
        { k: 'onTime', q: 'সময়মতো এসেছে?' },
        { k: 'fair', q: 'যে ভাড়া বলেছিল, তাই নিয়েছে?' },
        { k: 'behavior', q: 'ব্যবহার ভালো?' },
        { k: 'clean', q: 'গাড়ি পরিষ্কার?' },
    ],
};
export const aspectsFor = (fac) => (fac?.type === 'ambulance' ? REVIEW_ASPECTS.ambulance : REVIEW_ASPECTS.tests);

/** Average is shown only after this many verified reviews (1–2 reviews can't judge a place). */
export const MIN_REVIEWS = 5;

export const facilities = (st) => st.fc_facilities || [];
export const facilityById = (st, id) => facilities(st).find((f) => f.id === id);

/** Price of one test at one facility; null = this facility doesn't offer it. */
export const priceAt = (fac, code) => (fac?.prices && fac.prices[code] != null ? fac.prices[code] : null);

/**
 * Facilities that can do ALL these tests, cheapest first, with totals.
 * home: true → only places that collect at home for every test (X-ray / ECG never at home).
 */
export function labOptions(st, codes = [], { home = false } = {}) {
    const tests = codes.map((c) => LAB_TESTS.find((t) => t.code === c)).filter(Boolean);
    const homeOk = tests.every((t) => t.home);
    const myArea = st.my_place?.locationId || null;
    return facilities(st)
        .filter((f) => f.active !== false && hasFeature(f, 'tests') && FACILITY_TYPES[f.type].ready)
        .map((f) => {
            const missing = codes.filter((c) => priceAt(f, c) == null);
            const subtotal = codes.reduce((a, c) => a + (priceAt(f, c) || 0), 0);
            // the lab goes only to its own areas (an upazila covers every village inside); no areas set → only within
            // HOME_KM of the person; the person's place unknown → don't block
            const g = placeGeo(f);
            const reach = f.homeAreas?.length
                ? !myArea || f.homeAreas.some((id) => isInside(st.adm_locations || [], myArea, id))
                : !st.my_place || !g || haversineKm(st.my_place, g) <= HOME_KM;
            const canHome = homeOk && f.homeCollection !== false && reach;
            return { fac: f, missing, subtotal, canHome, total: subtotal + (home && canHome ? f.homeFee || 0 : 0), stats: reviewStats(st, f.id) };
        })
        .filter((x) => !x.missing.length)
        .sort((a, b) => a.total - b.total);
}

/** Lowest price of a test across facilities (for "৳৩৫০ থেকে" labels). */
export function fromPrice(st, code) {
    const p = facilities(st).filter((f) => hasFeature(f, 'tests')).map((f) => priceAt(f, code)).filter((x) => x != null);
    return p.length ? Math.min(...p) : null;
}

/** Verified review summary. avg/aspects hidden until MIN_REVIEWS. */
export function reviewStats(st, facilityId) {
    const rows = (st.fc_reviews || []).filter((r) => r.facilityId === facilityId);
    const count = rows.length;
    const avg = count ? rows.reduce((a, r) => a + r.stars, 0) / count : 0;
    const aspects = {};
    for (const r of rows) for (const [k, v] of Object.entries(r.answers || {})) {
        aspects[k] ||= { yes: 0, total: 0 };
        aspects[k].total++;
        if (v) aspects[k].yes++;
    }
    return { count, avg: Math.round(avg * 10) / 10, show: count >= MIN_REVIEWS, aspects, rows };
}

/** A booking can be reviewed once, by its patient, after it is finished. */
export const canReview = (st, booking) => booking?.status === 'ready' && !(st.fc_reviews || []).some((r) => r.bookingId === booking.id);

/** Where a booking came from (shown to the lab — helps them see which partner sends patients). */
export const sourceOf = (b) => (b.bookedBy ? 'ফার্মেসি' : b.fromRx ? 'ডাক্তারের প্রেসক্রিপশন' : 'রোগীর অ্যাপ');
