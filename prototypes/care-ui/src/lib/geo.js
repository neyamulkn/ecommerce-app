// Small geo helpers for the "nearby pharmacies" map (pure functions, no state).
// Distances are straight-line (haversine) — the real app can swap in road distance later.

import { openNow, todayText } from './hours';

/** Demo patient / landing visitor location: Mirpur 10, Dhaka (same as the landing DEMO_AREA). */
export const PATIENT_LOC = { lat: 23.8062, lng: 90.3679, area: 'Mirpur 10' };
/** Where the visitor / patient is: their own "আমার এলাকা" (GPS or picked area, ui/MyPlaceChip) — else the demo point. */
export const myLocOf = (st) => (st?.my_place?.lat != null ? st.my_place : PATIENT_LOC);

const R = 6371; // km
const rad = (d) => (d * Math.PI) / 180;

export function haversineKm(a, b) {
    if (a?.lat == null || b?.lat == null) return null;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

/** Same precision the screens already show: 0.35 · 1.6 · 220. */
export const roundKm = (d) => (d == null ? null : d < 1 ? Math.round(d * 100) / 100 : d < 20 ? Math.round(d * 10) / 10 : Math.round(d));

export const distanceKm = (from, to) => roundKm(haversineKm(from, to));

/** "৩৫০ মি." under 1 km, otherwise "1.6 km" (cashier-friendly). */
const bnD = (v) => String(v).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x]);
// Bangla digits everywhere ("৩৭০ মি.", "২.৪ কিমি") — this is a Bangla-first app.
export const kmText = (d) => (d == null ? '' : d < 1 ? `${bnD(Math.round(d * 1000))} মি.` : `${bnD(d)} কিমি`);
/** Distance to a place whose point is only its area's centre (no GPS / pin yet) → "প্রায় ১ কিমি". */
export const kmNear = (d, approx) => (d == null ? '' : approx && d < 0.5 ? 'একই এলাকায়' : `${approx ? 'প্রায় ' : ''}${kmText(d)}`); // both only an area centre → "প্রায় ০ মি." would mislead
const mins = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + (m || 0);
};

/**
 * Open right now? `open: false` = closed today (manual), `open24` = always open,
 * `hours: '08:00-23:00'` (an end ≤ start means it closes after midnight). No hours → trust `open`.
 */
export function isOpenNow(p, d = new Date()) {
    if (p?.schedule) return openNow(p.schedule, d); // the shop's own week / off days / holidays (lib/hours.js)
    if (!p || p.open === false) return false;
    if (p.open24) return true;
    if (!p.hours) return true;
    const [a, b] = p.hours.split('-').map(mins);
    const t = d.getHours() * 60 + d.getMinutes();
    return b > a ? t >= a && t < b : t >= a || t < b;
}

/** "২৪ ঘণ্টা" · "০৮:০০–২৩:০০" · "আজ বন্ধ". */
export function hoursText(p) {
    if (p?.schedule) return todayText(p.schedule);
    if (!p) return '';
    if (p.open === false) return 'আজ বন্ধ';
    if (p.open24) return '২৪ ঘণ্টা খোলা';
    if (!p.hours) return '';
    const [a, b] = p.hours.split('-');
    return `${bnD(a)}–${bnD(b === '24:00' ? '১২:০০ রাত' : b)}`;
}

/** Area centres for places that only store an area name (doctor chambers, labs, hospitals, ambulances). */
export const AREA_COORDS = {
    'mirpur 10': { lat: 23.8069, lng: 90.3687 },
    'mirpur 1': { lat: 23.7957, lng: 90.3537 },
    'mirpur 2': { lat: 23.8053, lng: 90.3622 },
    'mirpur 11': { lat: 23.8196, lng: 90.3657 },
    pallabi: { lat: 23.8256, lng: 90.3640 },
    kazipara: { lat: 23.7985, lng: 90.3725 },
    kallyanpur: { lat: 23.7807, lng: 90.3601 },
    banani: { lat: 23.7937, lng: 90.4066 },
    'sher-e-bangla nagar': { lat: 23.7731, lng: 90.3707 },
    mohakhali: { lat: 23.7783, lng: 90.4053 },
    mirpur: { lat: 23.8040, lng: 90.3660 },
    dhaka: { lat: 23.7808, lng: 90.3792 },
    mithapukur: { lat: 25.5582, lng: 89.2830 },
    rangpur: { lat: 25.7466, lng: 89.2517 },
    chattogram: { lat: 22.3569, lng: 91.7832 },
};

/** lat/lng for anything with `lat` or an area / address name; a tiny per-id offset keeps pins in one area apart. */
export function placeGeo(p) {
    if (p?.lat != null) return { lat: p.lat, lng: p.lng };
    const text = `${p?.area || ''} ${p?.address || ''}`.toLowerCase();
    const key = Object.keys(AREA_COORDS).sort((a, b) => b.length - a.length).find((k) => text.includes(k));
    if (!key) return null;
    const seed = String(p?.id || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    const j = ((seed % 9) - 4) * 0.0012;
    return { lat: AREA_COORDS[key].lat + j, lng: AREA_COORDS[key].lng - j * 0.8 };
}

/** Public map link that works in any phone browser (sent to customers by SMS). */
export const osmLink = (p) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`;
