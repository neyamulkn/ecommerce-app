// "স্বাস্থ্য মাপা" — simple counter readings (BP, sugar, temperature, SpO2, pulse, weight) and what they mean.
// Measurement, not diagnosis: the pharmacy shows a colour + one plain line, and sends red results to a doctor.
// Ranges are common adult screening cut-offs (to be signed off by the medical advisor before launch).

import { digits } from './format';

/** 0 ঠিক আছে · 1 নজর রাখুন · 2 ডাক্তার দেখান · 3 জরুরি */
export const VLEVEL = [
    { n: 0, label: 'ঠিক আছে', tone: 'green', dot: 'bg-emerald-500', box: 'bg-emerald-50 text-emerald-900 ring-emerald-200' },
    { n: 1, label: 'নজর রাখুন', tone: 'amber', dot: 'bg-amber-400', box: 'bg-amber-50 text-amber-900 ring-amber-200' },
    { n: 2, label: 'ডাক্তার দেখান', tone: 'orange', dot: 'bg-orange-500', box: 'bg-orange-50 text-orange-900 ring-orange-200' },
    { n: 3, label: 'জরুরি', tone: 'red', dot: 'bg-red-600', box: 'bg-red-50 text-red-900 ring-red-200' },
];

export const SUGAR_WHEN = [
    { id: 'fasting', label: 'খালি পেটে' },
    { id: 'after', label: 'খাওয়ার ২ ঘণ্টা পর' },
    { id: 'random', label: 'যেকোনো সময়' },
];

const num = (v) => (v === '' || v == null ? null : Number(v));

/** Each check returns { n, note } or null when not measured. */
export const RATE = {
    bp: ({ sys, dia }) => {
        const s = num(sys);
        const d = num(dia);
        if (!s || !d) return null;
        if (s >= 180 || d >= 120) return { n: 3, note: 'প্রেশার অনেক বেশি — এখনই ডাক্তার/হাসপাতাল' };
        if (s < 80 || d < 50) return { n: 3, note: 'প্রেশার অনেক কম — মাথা ঘোরা/অজ্ঞান ভাব থাকলে জরুরি' };
        if (s >= 140 || d >= 90) return { n: 2, note: 'প্রেশার বেশি — ডাক্তার দেখান' };
        if (s < 90 || d < 60) return { n: 1, note: 'প্রেশার একটু কম — পানি খান, বিশ্রাম নিন' };
        if (s >= 130 || d >= 85) return { n: 1, note: 'প্রেশার একটু বেশি — লবণ কমান, আবার মাপুন' };
        return { n: 0, note: 'প্রেশার স্বাভাবিক' };
    },
    sugar: ({ v, when = 'random' }) => {
        const g = num(v);
        if (!g) return null;
        if (g < 3.0) return { n: 3, note: 'সুগার অনেক কম — এখনই মিষ্টি/গ্লুকোজ দিন, ডাক্তার ডাকুন' };
        if (g < 3.9) return { n: 2, note: 'সুগার কম — কিছু মিষ্টি খান, ১৫ মিনিট পর আবার মাপুন' };
        if (g >= 25) return { n: 3, note: 'সুগার অনেক বেশি — আজই হাসপাতাল' };
        if (g >= 16.7) return { n: 2, note: 'সুগার অনেক বেশি — আজই ডাক্তার দেখান' };
        const high = when === 'fasting' ? 7.0 : 11.1;
        const watch = when === 'fasting' ? 6.1 : 7.8;
        if (g >= high) return { n: 2, note: 'সুগার বেশি — ডাক্তার দেখান' };
        if (g >= watch) return { n: 1, note: 'সুগার একটু বেশি — খাবারে নজর দিন, আবার মাপুন' };
        return { n: 0, note: 'সুগার স্বাভাবিক' };
    },
    temp: ({ v }) => {
        const t = num(v);
        if (!t) return null;
        if (t >= 104) return { n: 3, note: 'অনেক বেশি জ্বর — এখনই ডাক্তার' };
        if (t >= 103) return { n: 2, note: 'বেশি জ্বর — ডাক্তার দেখান' };
        if (t >= 100.4) return { n: 1, note: 'জ্বর আছে — পানি বেশি খান' };
        if (t < 95) return { n: 2, note: 'শরীর বেশি ঠান্ডা — ডাক্তার দেখান' };
        return { n: 0, note: 'তাপমাত্রা স্বাভাবিক' };
    },
    spo2: ({ v }) => {
        const o = num(v);
        if (!o) return null;
        if (o < 92) return { n: 3, note: 'অক্সিজেন কম — এখনই হাসপাতাল' };
        if (o < 95) return { n: 2, note: 'অক্সিজেন একটু কম — ডাক্তার দেখান' };
        return { n: 0, note: 'অক্সিজেন স্বাভাবিক' };
    },
    pulse: ({ v }) => {
        const p = num(v);
        if (!p) return null;
        if (p > 140 || p < 40) return { n: 3, note: 'নাড়ি অস্বাভাবিক — এখনই ডাক্তার' };
        if (p > 120 || p < 50) return { n: 2, note: 'নাড়ি বেশি/কম — ডাক্তার দেখান' };
        if (p > 100 || p < 60) return { n: 1, note: 'নাড়ি একটু বেশি/কম — বিশ্রামের পর আবার মাপুন' };
        return { n: 0, note: 'নাড়ি স্বাভাবিক' };
    },
    weight: () => null, // recorded for trends and doses; no judgement
};

/** Fields as shown on the counter — order = how often they're measured in Bangladesh pharmacies. */
export const FIELDS = [
    { key: 'bp', label: 'প্রেশার (BP)', unit: 'mmHg' },
    { key: 'sugar', label: 'সুগার', unit: 'mmol/L' },
    { key: 'temp', label: 'তাপমাত্রা', unit: '°F' },
    { key: 'spo2', label: 'অক্সিজেন (SpO2)', unit: '%' },
    { key: 'pulse', label: 'নাড়ি (পালস)', unit: '/মিনিট' },
    { key: 'weight', label: 'ওজন', unit: 'kg' },
];

/** All checks for one reading → { level, notes[] } (level = worst). */
export function rateReading(r = {}) {
    const res = FIELDS.map((f) => (r[f.key] ? { key: f.key, ...RATE[f.key](r[f.key]) } : null)).filter((x) => x && x.n != null);
    const level = res.reduce((m, x) => Math.max(m, x.n), 0);
    return { level, results: res, notes: res.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.note) };
}

export const filled = (r = {}) =>
    FIELDS.filter((f) => {
        const v = r[f.key];
        if (!v) return false;
        if (f.key === 'bp') return num(v.sys) && num(v.dia);
        return num(v.v);
    }).map((f) => f.key);

/** Short text for one field, e.g. "১৫০/৯৫", "৮.৪ (খালি পেটে)" — digits follow the app language; raw = stored form. */
export function show(key, r, raw = false) {
    const v = r?.[key];
    if (!v) return '';
    let out = '';
    if (key === 'bp') out = v.sys && v.dia ? `${v.sys}/${v.dia}` : '';
    else if (key === 'sugar') out = v.v ? `${v.v}${v.when ? ` (${SUGAR_WHEN.find((w) => w.id === v.when)?.label})` : ''}` : '';
    else out = v.v ? String(v.v) : '';
    return raw ? out : digits(out);
}

/** Readings in the Care Case's `vitals` text shape. */
export function vitalsForCase(r) {
    const out = {};
    const s = (k) => show(k, r, true);
    if (s('bp')) out.bp = s('bp');
    if (s('sugar')) out.sugar = `${s('sugar')} mmol/L`;
    if (s('temp')) out.temp = `${s('temp')}°F`;
    if (s('spo2')) out.spo2 = `${s('spo2')}%`;
    if (s('pulse')) out.pulse = s('pulse');
    if (s('weight')) out.weight = `${s('weight')} kg`;
    return out;
}

/** Change vs the previous reading (for chronic patients): ↑ / ↓ / = on the main number. */
export function trend(key, now, prev) {
    const a = key === 'bp' ? num(now?.bp?.sys) : num(now?.[key]?.v);
    const b = key === 'bp' ? num(prev?.bp?.sys) : num(prev?.[key]?.v);
    if (a == null || b == null) return '';
    const d = a - b;
    const step = { bp: 5, sugar: 0.5, temp: 0.5, spo2: 1, pulse: 5, weight: 0.5 }[key] || 1;
    return Math.abs(d) < step ? '=' : d > 0 ? '↑' : '↓';
}

/** Latest pharmacy reading of a patient within `days` (null if none) — attached to a new AI case automatically. */
export function recentReading(rows = [], patientId, days = 7) {
    const from = Date.now() - days * 864e5;
    return rows.filter((v) => v.patientId === patientId && new Date(v.at).getTime() >= from).sort((a, b) => b.at.localeCompare(a.at))[0] || null;
}

/**
 * Which readings would help the doctor for this case and are still missing: জ্বর for fever, প্রেশার for
 * high-BP patients / 40+, সুগার for diabetes. Returns plain labels ([] = nothing to suggest).
 */
export function missingReadings(c, p) {
    const v = c?.vitals || {};
    const out = [];
    const chronic = [...(p?.chronic || []), ...(c?.answers?.chronic || [])].join(' ');
    if ((c?.complaints || []).includes('fever') && !v.temp) out.push('জ্বর');
    if (!v.bp && (/Hypertension|রক্তচাপ/i.test(chronic) || (p?.age || 0) >= 40)) out.push('প্রেশার');
    if (!v.sugar && /Diabetes|ডায়াবেটিস/i.test(chronic)) out.push('সুগার');
    return out;
}

/** SMS the patient gets (Bangla, short, no diagnosis). */
export function smsText(r, pharmacyName) {
    const parts = filled(r).map((k) => `${FIELDS.find((f) => f.key === k).label.split(' (')[0]} ${show(k, r)}`);
    const { level } = rateReading(r);
    return `${pharmacyName}: আজকের মাপ — ${parts.join(', ')}। ${VLEVEL[level].label}।${level >= 2 ? ' ডাক্তার দেখান।' : ''}`;
}
