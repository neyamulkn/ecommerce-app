// Festival calendar — Ramadan, Eid, Puja … move every year, and demand moves with them (Ramadan → gastric / ORS,
// Eid-ul-Adha → gastric + stomach upset after meat, Puja → gastric / pain). This adds those lifts on top of the
// month-season in demandPlan.js.
//
// Who sets the dates:
//   - NK (platform admin) keeps the national calendar once a year for every shop — PLATFORM_FESTIVALS below
//     (real build: admin → "উৎসবের ক্যালেন্ডার", table festival_calendar). Moon-based dates are marked আনুমানিক.
//   - The pharmacy owner can move a date (moon sighted a day early / late), turn a festival off, or add a local one
//     (মেলা, ওরস, পরীক্ষা …): state aw_festivalEdits { [id]: { start?, off? } } + aw_ownFestivals [ {…} ].
// Alerts: each festival says how many days before to remind (prep time — Ramadan needs more than a 1-day mela).
//
// lifts: { category: fraction } — e.g. Gastric 0.4 = 40% more per day during the festival days.

import { demand } from '../F_engine';
import { supplierFor } from './reorder';

export const FEST_CATS = ['Gastric', 'Gastro', 'Pain & Fever', 'Vitamin', 'Diabetes', 'Cardiac', 'Allergy', 'Respiratory', 'Antibiotic'];
export const CAT_BN = { General: 'সাধারণ', 'Neuro / Psychiatric': 'স্নায়ু / মানসিক', 'Non-medicine': 'ওষুধ ছাড়া অন্য জিনিস', Gastric: 'গ্যাস্ট্রিক', Gastro: 'পেটের অসুখ / স্যালাইন', 'Pain & Fever': 'ব্যথা / জ্বর', Vitamin: 'ভিটামিন', Diabetes: 'ডায়াবেটিস', Cardiac: 'হার্ট / প্রেশার', Allergy: 'এলার্জি', Respiratory: 'শ্বাসকষ্ট', Antibiotic: 'অ্যান্টিবায়োটিক' };

/** National calendar (demo: 2027). Real build: admin-maintained rows, pushed to every shop. */
export const PLATFORM_FESTIVALS = [
    { id: 'ramadan-2027', name: 'রমজান', start: '2027-02-08', days: 30, moon: true, notifyDays: 30, lifts: { Gastric: 0.4, Gastro: 0.3, Vitamin: 0.15 }, why: 'রোজায় গ্যাস্ট্রিক, পানিশূন্যতা আর দুর্বলতা বাড়ে' },
    { id: 'eid-fitr-2027', name: 'ঈদুল ফিতর', start: '2027-03-10', days: 4, moon: true, notifyDays: 14, lifts: { Gastric: 0.3, Gastro: 0.2, 'Pain & Fever': 0.15 }, why: 'ঈদের খাওয়া আর যাতায়াত — অনেক দোকান কয়েক দিন বন্ধ থাকে, আগে রাখুন' },
    { id: 'boishakh-2027', name: 'পহেলা বৈশাখ', start: '2027-04-14', days: 1, moon: false, notifyDays: 7, lifts: { Gastro: 0.2, Gastric: 0.15 }, why: 'বাইরের খাবার আর গরম' },
    { id: 'eid-adha-2027', name: 'ঈদুল আজহা', start: '2027-05-17', days: 5, moon: true, notifyDays: 21, lifts: { Gastric: 0.5, Gastro: 0.4, 'Pain & Fever': 0.15 }, why: 'কোরবানির মাংস — গ্যাস্ট্রিক আর পেটের অসুখ অনেক বাড়ে' },
    { id: 'puja-2027', name: 'দুর্গাপূজা', start: '2027-10-14', days: 5, moon: false, notifyDays: 14, lifts: { Gastric: 0.25, 'Pain & Fever': 0.15 }, why: 'পূজার খাওয়া আর ঘোরাঘুরি' },
];

const day0 = (d) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
};
const addDays = (iso, n) => {
    const d = new Date(iso);
    d.setDate(d.getDate() + n);
    return d;
};

/**
 * Yearly repeat (kept simple, owner's choice): once a festival is over it comes back on the SAME date next year.
 * Moon / almanac festivals (ঈদ, রমজান, পূজা) really move — the owner just moves the date ("তারিখ") when it differs;
 * NK can also publish the new year's dates in the national calendar.
 */
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function nextOccurrence(f) {
    const t0 = day0(new Date());
    const start = new Date(`${f.start}T00:00:00`);
    let rolled = 0;
    while (addDays(iso(start), f.days || 1) < t0 && rolled < 20) {
        start.setFullYear(start.getFullYear() + 1);
        rolled++;
    }
    return rolled ? { ...f, start: iso(start), rolled, moved: false } : f;
}

/** Platform calendar + the owner's edits + the owner's own events, each moved to its next date. */
export function festivalsOf(st) {
    const edits = st.aw_festivalEdits || {};
    return [
        ...PLATFORM_FESTIVALS.map((f) => ({ ...f, ...(edits[f.id] || {}), source: 'platform', moved: !!edits[f.id]?.start && edits[f.id].start !== f.start })),
        ...(st.aw_ownFestivals || []).map((f) => ({ ...f, ...(edits[f.id] || {}), source: 'own' })),
    ]
        .map(nextOccurrence)
        .sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Upcoming festivals (not off, not over), each with: daysTo, show (inside its notify window and something to stock),
 * items [{ m, daily, lift, extraBase, unit, boxes, supplier, ordered }], todo (not yet ordered), note (PO note).
 * extra per medicine = today's daily sale × lift × festival days, in the buying unit.
 */
export function festivalOutlook(st, { horizon = 400 } = {}) {
    const dem = demand(st);
    const open = (st.purchaseOrders || []).filter((p) => p.pharmacyId === 'shifa' && ['ordered', 'proposed', 'accepted', 'dispatched'].includes(p.status));
    const t0 = day0(new Date());
    return festivalsOf(st)
        .filter((f) => !f.off && addDays(f.start, f.days || 1) >= t0)
        .map((f) => {
            const daysTo = Math.ceil((day0(f.start) - t0) / 864e5);
            const note = `${f.name}-এর আগাম অর্ডার`;
            const items = (st.medicines || [])
                .filter((m) => f.lifts?.[m.category] && (dem[m.id]?.daily || 0) > 0)
                .map((m) => {
                    const daily = dem[m.id].daily;
                    const lift = f.lifts[m.category];
                    const extraBase = daily * lift * (f.days || 1);
                    const unit = m.pack[0];
                    return { m, daily, lift, extraBase, unit: unit.unit, boxes: Math.max(1, Math.ceil(extraBase / unit.base)), supplier: supplierFor(st, m), ordered: open.some((p) => p.note === note && (p.lines || []).some((l) => l.medicineId === m.id)) };
                })
                .sort((a, b) => Number(a.ordered) - Number(b.ordered) || b.lift - a.lift || b.extraBase - a.extraBase);
            const todo = items.filter((x) => !x.ordered);
            return { ...f, daysTo, note, items, todo, show: daysTo <= (f.notifyDays || 14) && todo.length > 0 };
        })
        .filter((f) => f.daysTo <= horizon);
}
