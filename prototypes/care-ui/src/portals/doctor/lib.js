// Doctor-portal helpers: current account, catalog, quantity engine, safety checks, AI assistant (demo rules).

import { useStore } from '../../mock/store';
import { digits, fmtTime, lx } from '../../lib/format';
import { searchMeds, scoreText } from '../../lib/search';
import { medBn } from '../../lib/names';
import { RATE } from '../../lib/vitals';
import { masterOf, customsOf } from '../../lib/master';

export const D = '/doctor';

export const TYPE_LABEL = {
    physician: { bn: 'রেজিস্টার্ড ডাক্তার', en: 'Registered Physician', tone: 'brand' },
    specialist: { bn: 'বিশেষজ্ঞ ডাক্তার', en: 'Specialist', tone: 'violet' },
    provider: { bn: 'পল্লী চিকিৎসক', en: 'Healthcare Provider', tone: 'amber' },
};

/** Current demo account + permissions. Provider (পল্লী চিকিৎসক) can never issue a prescription. */
export function useDoc() {
    const store = useStore();
    const me = store.doctors.find((d) => d.id === store.doc_current) || store.doctors[0];
    // Doctors prescribe from the platform master (same ids as pharmacies and patients), not one shop's list.
    // + this doctor's own medicines not in the master yet (only they see them; Admin reviews)
    const catalog = [...masterOf(store), ...customsOf(store, 'doctor', me.id)];
    const medOf = (id) => catalog.find((m) => m.id === id) || store.medicines.find((m) => m.id === id) || (store.adm_customMeds || []).find((m) => m.id === id);
    const patientOf = (id) => store.patients.find((p) => p.id === id);
    const doctorOf = (id) => store.doctors.find((d) => d.id === id);
    return {
        ...store,
        me,
        canPrescribe: me.type !== 'provider',
        isProvider: me.type === 'provider',
        isSpecialist: me.type === 'specialist',
        catalog,
        medOf,
        patientOf,
        doctorOf,
    };
}

// Labels are getters so they follow the language switch (shape unchanged for every reader).
export const PER_DAY = [
    { value: 1, get label() { return lx('১ বার', '1×'); } },
    { value: 2, get label() { return lx('২ বার', '2×'); } },
    { value: 3, get label() { return lx('৩ বার', '3×'); } },
    { value: 4, get label() { return lx('৪ বার', '4×'); } },
    { value: 'SOS', label: 'SOS' },
];
export const TIMINGS = ['খাবারের পরে', 'খাবারের আগে', 'খাবারের সাথে', 'খালি পেটে', 'রাতে শোয়ার আগে', 'সকালে', 'বমির পরে', 'প্রয়োজনে'];
export const ROUTES = ['Oral', 'Topical', 'Inhalation', 'IV', 'IM', 'Rectal', 'Eye/Ear drop'];
export const COMMON_TESTS = ['CBC', 'Dengue NS1', 'Urine R/E', 'RBS', 'HbA1c', 'S. Creatinine', 'Lipid profile', 'Chest X-ray', 'ECG', 'Widal', 'USG W/A'];
export const FU_METHODS = [
    { value: 'notification', get label() { return lx('অ্যাপে', 'In app'); } },
    { value: 'message', label: 'SMS' },
    { value: 'ai', get label() { return lx('AI খোঁজ', 'AI check'); } },
    { value: 'doctor', get label() { return lx('নিজে', 'Myself'); } },
];
// Stored values stay English (shared data); OPTION_BN gives the plain Bangla label shown on screen.
export const ASK_OPTIONS = ['Symptoms', 'Medicine adherence', 'Side effects', 'Temperature', 'Blood pressure', 'Blood glucose'];
export const ESCALATE_OPTIONS = ['Symptoms worsening', 'New warning symptoms', 'Possible adverse reaction', 'No response in 24h'];
export const OPTION_BN = {
    get Symptoms() { return lx('লক্ষণ কেমন', 'Symptoms'); },
    get 'Medicine adherence'() { return lx('ওষুধ ঠিকমতো খাচ্ছেন কি', 'Taking medicine properly'); },
    get 'Side effects'() { return lx('পার্শ্বপ্রতিক্রিয়া', 'Side effects'); },
    get Temperature() { return lx('তাপমাত্রা', 'Temperature'); },
    get 'Blood pressure'() { return lx('রক্তচাপ (BP)', 'Blood pressure (BP)'); },
    get 'Blood glucose'() { return lx('সুগার', 'Blood sugar'); },
    get 'Symptoms worsening'() { return lx('লক্ষণ বাড়লে', 'Symptoms get worse'); },
    get 'New warning symptoms'() { return lx('নতুন বিপদচিহ্ন দেখা দিলে', 'New warning signs'); },
    get 'Possible adverse reaction'() { return lx('ওষুধে সমস্যা হলে', 'Possible drug reaction'); },
    get 'No response in 24h'() { return lx('২৪ ঘণ্টায় উত্তর না দিলে', 'No reply in 24 h'); },
};

/**
 * "এক লাইনে লিখুন": "জ্বর ৩ দিন, কাশি, BP 120/80, temp 101, 62 kg" → { complaint: 'জ্বর ৩ দিন, কাশি', vitals: { bp, temp, weight } }.
 * Plain rules (no guessing a disease) — numbers are only taken when they are in a sane range. The doctor checks it.
 */
export function parseQuick(text) {
    const BN = '০১২৩৪৫৬৭৮৯';
    let s = String(text || '').replace(/[০-৯]/g, (d) => BN.indexOf(d));
    const vitals = {};
    const take = (key, re, ok, fmt = (m) => m[1]) => {
        for (const m of s.matchAll(re)) {
            if (vitals[key] || !ok(m)) continue;
            vitals[key] = fmt(m);
            s = s.replace(m[0], m[0].trim().startsWith('জ্বর') ? ' জ্বর ' : ' '); // "জ্বর 102" → keep "জ্বর" as the complaint
        }
    };
    take('bp', /(?:bp|b\.p\.?|প্রেশার|প্রেসার)?\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/gi, (m) => +m[1] >= 70 && +m[1] <= 250 && +m[2] >= 40 && +m[2] <= 150, (m) => `${m[1]}/${m[2]}`);
    take('spo2', /(?:spo2|spo₂|o2|অক্সিজেন)\s*[:=]?\s*(\d{2,3})\s*%?/gi, (m) => +m[1] >= 50 && +m[1] <= 100);
    take('temp', /(?:temp|t|তাপ|জ্বর)\s*[:=]?\s*(\d{2,3}(?:\.\d)?)\s*(?:°\s*f|f\b|ডিগ্রি)?/gi, (m) => +m[1] >= 93 && +m[1] <= 108);
    take('temp', /(\d{2,3}(?:\.\d)?)\s*°\s*f?/gi, (m) => +m[1] >= 93 && +m[1] <= 108);
    take('pulse', /(?:pulse|p|নাড়ি|পালস)\s*[:=]?\s*(\d{2,3})/gi, (m) => +m[1] >= 30 && +m[1] <= 220);
    take('weight', /(\d{1,3}(?:\.\d)?)\s*(?:kg|কেজি)/gi, (m) => +m[1] >= 1 && +m[1] <= 250);
    take('glucose', /(?:sugar|rbs|fbs|সুগার)\s*[:=]?\s*(\d{1,2}(?:\.\d)?)/gi, (m) => +m[1] >= 1 && +m[1] <= 40);
    const toBn = (v) => String(v).replace(/\d/g, (d) => BN[d]);
    const complaint = s
        .split(/[,;،।\n]/)
        .map((x) => x.replace(/\s+/g, ' ').trim())
        .filter((x) => x && /[\p{L}]/u.test(x))
        .map(toBn)
        // "জ্বর ৩ দিন, জ্বর 101" → the bare "জ্বর" left by the reading is dropped
        .filter((x, i, arr) => arr.indexOf(x) === i && !arr.some((y) => y !== x && y.startsWith(`${x} `)))
        .join(', ');
    return { complaint, vitals };
}

/**
 * Medicines said or typed in the same line: "নাপা ১+০+১ ৫ দিন খাবারের পরে, সেকলো সকালে রাতে খাবারের আগে ১৪ দিন".
 * A part counts as a medicine only when the name really matches a catalog medicine AND it carries a dose hint
 * (১+০+১ / বেলা / সকালে-রাতে / N দিন / আগে-পরে) — so "জ্বর ৩ দিন" stays a complaint. Returns { meds, rest }.
 */
export function parseMedLines(text, catalog) {
    const BN = '০১২৩৪৫৬৭৮৯';
    const NUMW = { এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, সাত: 7, দশ: 10, চৌদ্দ: 14, পনেরো: 15, ত্রিশ: 30 };
    const parts = String(text || '')
        .replace(/[।]/g, ',')
        .split(/\s*,\s*|\s+(?:আর|এবং|and)\s+/i)
        .map((x) => x.trim())
        .filter(Boolean);
    const meds = [];
    const rest = [];
    for (const p of parts) {
        let s = ` ${p.replace(/[০-৯]/g, (d) => BN.indexOf(d))} `;
        Object.entries(NUMW).forEach(([w, n]) => (s = s.replace(new RegExp(`\\s${w}\\s`, 'g'), ` ${n} `)));
        let pattern = null;
        let days = null;
        let timing = null;
        const pm = s.match(/(\d)\s*[+\-]\s*(\d)\s*[+\-]\s*(\d)(?:\s*[+\-]\s*(\d))?/);
        if (pm) {
            pattern = pm.slice(1).filter((x) => x != null).join('+');
            s = s.replace(pm[0], ' ');
        } else if (/(3|তিন)\s*বেলা|সকাল\S*\s+দুপুর\S*\s+রাত/.test(s)) pattern = '1+1+1';
        else if (/(2|দুই)\s*বেলা|সকাল\S*\s+(ও\s+|আর\s+)?রাত/.test(s)) pattern = '1+0+1';
        else if (/দরকারে|প্রয়োজনে|sos/i.test(s)) pattern = 'SOS';
        else if (/রাতে/.test(s)) pattern = '0+0+1';
        else if (/সকালে/.test(s)) pattern = '1+0+0';
        const dm = s.match(/(\d+)\s*(দিন|day)/i) || s.match(/(\d+)\s*(সপ্তাহ|week)/i) || s.match(/(\d+)\s*(মাস|month)/i);
        if (dm) days = Number(dm[1]) * (/সপ্তাহ|week/i.test(dm[2]) ? 7 : /মাস|month/i.test(dm[2]) ? 30 : 1);
        if (/খাবারের\s*আগে|খালি\s*পেটে|before/i.test(s)) timing = /খালি/.test(s) ? 'খালি পেটে' : 'খাবারের আগে';
        else if (/খাবারের\s*পরে|after/i.test(s)) timing = 'খাবারের পরে';
        const name = s
            .replace(/(\d+)\s*(দিন|day|সপ্তাহ|week|মাস|month)\S*/gi, ' ')
            .replace(/খাবারের\s*(আগে|পরে)|খালি\s*পেটে|before|after|meal/gi, ' ')
            .replace(/\S*বেলা|সকাল\S*|দুপুর\S*|রাত\S*|দরকারে|প্রয়োজনে|খাবেন|একটা|টা|ট্যাবলেট|ক্যাপসুল|সিরাপ|tab\.?|cap\.?|\d+\s*mg/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const hint = pattern || days || timing;
        const hit = name && hint ? searchMeds(catalog, name, { limit: 1 })[0] : null;
        const strong = hit && Math.max(scoreText(name, hit.brand || hit.name || ''), scoreText(name, medBn(hit) || ''), scoreText(name.split(' ')[0], hit.brand || ''), scoreText(name.split(' ')[0], medBn(hit) || '')) >= 60;
        if (strong) meds.push({ med: hit, said: p, pattern, days, timing });
        else rest.push(p);
    }
    return { meds, rest: rest.join(', ') };
}

/**
 * "✨ AI খসড়া" for the doctor — decision support only, every line is a tap the doctor confirms:
 *   • what to ask / red flags / route (aiAnalysis) • possible diagnoses (tap → Dx) • tests, advice, follow-up days
 *   • MEDICINES ARE NOT INVENTED: only the doctor's OWN templates and past prescriptions for similar cases are offered.
 */
const TOPICS = [
    { key: 'fever', words: ['জ্বর', 'fever', 'viral', 'pyrexia'], tests: ['CBC', 'Dengue NS1'], advice: ['প্রচুর পানি পান করুন', 'পূর্ণ বিশ্রাম নিন', 'জ্বর ১০২°F-এর বেশি হলে যোগাযোগ করুন'], fu: 3 },
    { key: 'cough', words: ['কাশি', 'cough', 'urti', 'bronch', 'গলা ব্যথা', 'sore throat'], tests: [], advice: ['কুসুম গরম লবণ-পানিতে গার্গল করুন', 'ঠান্ডা পানি ও ধুলা এড়িয়ে চলুন'], fu: 5 },
    { key: 'gastric', words: ['গ্যাস', 'অম্বল', 'বুক জ্বালা', 'পেট ব্যথা', 'dyspepsia', 'gerd', 'gastr'], tests: [], advice: ['সময়মতো অল্প অল্প খাবেন', 'তেল-মশলা ও খালি পেটে চা এড়িয়ে চলুন'], fu: 14 },
    { key: 'diarrhoea', words: ['পাতলা', 'ডায়রিয়া', 'বমি', 'diarr', 'vomit', 'gastroenteritis'], tests: ['Stool R/E'], advice: ['প্রতিবার পাতলা পায়খানার পর খাবার স্যালাইন খাবেন', 'প্রস্রাব কমে গেলে সাথে সাথে যোগাযোগ করুন'], fu: 3 },
    { key: 'allergy', words: ['সর্দি', 'হাঁচি', 'চুলকানি', 'allerg', 'rhinitis', 'urticaria'], tests: [], advice: ['ধুলা-ধোঁয়া এড়িয়ে চলুন'], fu: 7 },
    { key: 'bp', words: ['প্রেশার', 'রক্তচাপ', 'hypertension', 'htn', 'উচ্চ রক্তচাপ'], tests: ['S. Creatinine', 'Lipid profile', 'ECG'], advice: ['লবণ কম খাবেন, প্রতিদিন ৩০ মিনিট হাঁটবেন'], fu: 30 },
    { key: 'diabetes', words: ['ডায়াবেটিস', 'সুগার', 'diabet', 'dm'], tests: ['RBS', 'HbA1c'], advice: ['মিষ্টি ও ভাত কম খাবেন, প্রতিদিন হাঁটবেন'], fu: 30 },
    { key: 'pain', words: ['মাথা ব্যথা', 'গা ব্যথা', 'কোমর ব্যথা', 'ব্যথা', 'pain', 'headache'], tests: [], advice: ['খালি পেটে ব্যথার ওষুধ খাবেন না'], fu: 7 },
];
export function aiRxDraft({ complaint = '', hpi = '', vitals = {}, patient, myRx = [], templates = [] }) {
    const base = aiAnalysis({ complaint, history: hpi, vitals, patient });
    const text = `${complaint} ${hpi} ${(patient?.chronic || []).join(' ')}`.toLowerCase();
    const sys = Number(String(vitals.bp || '').split('/')[0]);
    const glu = parseFloat(vitals.glucose);
    const hit = TOPICS.filter((t) => t.words.some((w) => text.includes(w.toLowerCase())) || (t.key === 'bp' && sys >= 140) || (t.key === 'diabetes' && glu >= 11));
    const days = Number((String(complaint).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).match(/(\d+)\s*দিন/) || [])[1]) || 0;
    const tests = [...new Set(hit.flatMap((t) => t.tests).concat(hit.some((t) => t.key === 'fever') && days >= 5 ? ['Widal'] : []).concat(hit.some((t) => t.key === 'cough') && days >= 14 ? ['Chest X-ray'] : []))];
    const advice = [...new Set(hit.flatMap((t) => t.advice))];
    const fu = hit.length ? Math.min(...hit.map((t) => t.fu)) : 5;
    const dx = base.considerations.filter((c) => !/^আরও তথ্য|^Chronic:/.test(c));
    // The doctor's own practice for a similar case: templates first, then past prescriptions (newest first).
    const words = hit.flatMap((t) => t.words.map((w) => w.toLowerCase()));
    const match = (s) => words.filter((w) => String(s || '').toLowerCase().includes(w)).length;
    const similar = [
        ...templates.map((t) => ({ kind: 'tpl', id: t.id, name: t.name, items: t.items, score: match(`${t.name} ${t.diagnosis} ${t.complaint}`) + 0.5 })),
        ...myRx.map((r) => ({ kind: 'rx', id: r.id, name: `${r.diagnosis || r.complaint || lx('আগের প্রেসক্রিপশন', 'Earlier prescription')} (${r.code})`, items: r.items, rx: r, score: match(`${r.diagnosis} ${r.complaint}`) })),
    ]
        .filter((x) => x.score >= 1 && (x.items || []).length)
        .sort((a, b) => b.score - a.score)
        .filter((x, i, arr) => arr.findIndex((y) => y.name === x.name) === i)
        .slice(0, 3);
    return { ...base, dx, tests, advice, followUpDays: fu, similar, topics: hit.map((t) => t.key) };
}

export const isLiquid = (med) => /syrup|suspension|ml/i.test(med?.form || '');
export const baseUnitOf = (med) => med.pack[med.pack.length - 1].unit;

/**
 * The way BD doctors write a dose: সকাল+দুপুর+রাত, e.g. "1+0+1". One tap sets times a day AND which times (for the
 * reminder). `perDay` stays the count, so the quantity engine and older prescriptions work unchanged.
 */
export const DOSE_PATTERNS = ['1+0+0', '0+0+1', '1+0+1', '1+1+1', '0+1+0', '1+1+1+1', 'SOS'];
/** The pattern as the doctor writes it, with 'একবারে কত' inside (owner): 0+0+1 × ২টা → 0+0+2, × ½ → ½+0+½ (syrup: ml said apart). */
export const patWithDose = (pattern, dose, liquid) => {
    const d = Number(dose) || 1;
    if (!pattern || pattern === 'SOS' || liquid || d === 1 || !/^[01](\+[01])+$/.test(pattern)) return pattern;
    const t = d === 0.5 ? '½' : String(d);
    return pattern.split('+').map((x) => (x === '1' ? t : x)).join('+');
};
export const perDayOf = (pattern) => (pattern === 'SOS' ? 'SOS' : pattern.split('+').filter((x) => Number(x) > 0).length || 1);
const SLOT_TIMES = { 3: ['08:00', '14:00', '22:00'], 4: ['06:00', '12:00', '18:00', '22:00'] };

export function scheduleFor(perDay, timing, pattern) {
    if (perDay === 'SOS') return [];
    if (pattern && pattern !== 'SOS') {
        const parts = pattern.split('+');
        return parts.map((x, i) => (Number(x) > 0 ? (SLOT_TIMES[parts.length] || SLOT_TIMES[3])[i] : null)).filter(Boolean);
    }
    if (perDay === 1) return [/রাত/.test(timing || '') ? '22:00' : '08:00'];
    return { 2: ['08:00', '20:00'], 3: ['08:00', '14:00', '22:00'], 4: ['06:00', '12:00', '18:00', '22:00'] }[perDay] || [];
}

export function patternOf(perDay, timing, pattern) {
    if (pattern) return pattern;
    if (perDay === 'SOS') return 'SOS';
    if (perDay === 1) return /রাত/.test(timing || '') ? '0+0+1' : '1+0+0';
    return { 2: '1+0+1', 3: '1+1+1', 4: '1+1+1+1' }[perDay] || '';
}

/**
 * How often (owner 2026-11-18: "weekly, 10 din pore…"): every day (1), every other day (2), weekly (7), every 10 / 15
 * days, monthly (30) — or any number of days the doctor types. Quantity and the patient's reminders follow it.
 */
export const FREQUENCIES = [
    { every: 1, bn: 'প্রতিদিন' },
    { every: 2, bn: 'একদিন পরপর' },
    { every: 7, bn: 'সপ্তাহে ১ দিন' },
    { every: 10, bn: '১০ দিনে ১ দিন' },
    { every: 15, bn: '১৫ দিনে ১ দিন' },
    { every: 30, bn: 'মাসে ১ দিন' },
];
export const freqBn = (every) => FREQUENCIES.find((f) => f.every === Number(every))?.bn || `${String(every).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])} দিনে ১ দিন`;
/** Number of days the medicine is actually taken within the course. */
export const takeDays = (days, every = 1) => Math.ceil((Number(days) || 0) / Math.max(1, Number(every) || 1));

/** Quantity engine: tablets/capsules = dose × per day × days taken; syrup = total ml ÷ bottle ml; SOS → doctor sets. */
export function calcQty(med, it) {
    if (!med) return { qty: 0, unit: '' };
    const dose = Number(it.doseQty) || 0;
    if (it.perDay === 'SOS') return { qty: Number(it.sosQty) || 6, unit: isLiquid(med) ? 'Bottle' : baseUnitOf(med), sos: true };
    const days = takeDays(it.days, it.everyDays);
    if (isLiquid(med)) {
        const vol = Number((med.form.match(/(\d+)\s*ml/i) || [])[1]) || 100;
        const ml = dose * it.perDay * days;
        return { qty: Math.max(1, Math.ceil(ml / vol)), unit: 'Bottle', ml };
    }
    return { qty: Math.ceil(dose * it.perDay * days), unit: baseUnitOf(med) };
}

export const doseText = (med, it) => (isLiquid(med) ? `${it.doseQty} ml` : `${it.doseQty} ${med ? baseUnitOf(med) : ''}`);

/** Convert a saved Rx item (shared shape) back into editable builder state. */
export function fromRxItem(i) {
    const n = parseFloat(String(i.dose || '1'));
    return {
        key: Math.random().toString(36).slice(2),
        medicineId: i.medicineId,
        doseQty: i.doseQty ?? (Number.isFinite(n) ? n : 1),
        perDay: i.perDay,
        pattern: i.pattern || patternOf(i.perDay, i.timing),
        timing: i.timing || 'খাবারের পরে',
        days: i.days ?? 5,
        everyDays: Number(i.everyDays) || 1,
        route: i.route ?? 'Oral',
        instruction: i.instruction || '',
        override: !!i.override,
        qty: i.qty,
        sosQty: i.perDay === 'SOS' ? i.qty : 6,
    };
}

/** Builder item → shared prescription item shape (with name snapshot so other portals can render it). */
export function toRxItem(med, it) {
    const c = calcQty(med, it);
    const qty = it.override ? Number(it.qty) || c.qty : c.qty;
    return {
        medicineId: it.medicineId,
        name: med.brand,
        generic: med.generic,
        strength: med.strength,
        form: med.form,
        dose: doseText(med, it),
        doseQty: it.doseQty,
        perDay: it.perDay,
        pattern: it.pattern || patternOf(it.perDay, it.timing),
        timing: it.timing,
        days: it.perDay === 'SOS' ? null : Number(it.days),
        ...(Number(it.everyDays) > 1 ? { everyDays: Number(it.everyDays) } : {}),
        route: it.route,
        instruction: it.instruction,
        qty,
        calculatedQty: c.qty,
        unit: c.unit,
        override: !!it.override,
        schedule: scheduleFor(it.perDay, it.timing, it.pattern),
    };
}

const CLASS = {
    Amoxicillin: 'Penicillin', Flucloxacillin: 'Penicillin', Ampicillin: 'Penicillin',
    Omeprazole: 'PPI', Esomeprazole: 'PPI', Pantoprazole: 'PPI',
    Azithromycin: 'Macrolide', Ciprofloxacin: 'Fluoroquinolone', Bisoprolol: 'Beta-blocker', Paracetamol: 'Analgesic',
};
const parts = (generic) => (generic || '').split('+').map((g) => g.trim()).filter(Boolean);
const classOf = (med) => med.drugClass || CLASS[parts(med.generic)[0]];

// Demo interaction knowledge base (decision support only).
const INTERACTIONS = [
    { a: 'Azithromycin', b: 'Ciprofloxacin', text: 'QT prolongation ঝুঁকি — একসাথে এড়িয়ে চলুন বা ECG দেখুন', en: 'QT prolongation risk — avoid together or check ECG' },
    { a: 'Bisoprolol', b: 'Salbutamol', text: 'Beta-blocker Salbutamol-এর কাজ কমিয়ে দিতে পারে', en: 'Beta-blocker may reduce the effect of Salbutamol' },
];
const CONDITIONS = [
    { generic: 'Bisoprolol', condition: 'Asthma', text: 'Asthma রোগীতে beta-blocker — bronchospasm ঝুঁকি', en: 'Beta-blocker in an asthma patient — bronchospasm risk' },
    { generic: 'Metformin', condition: 'CKD', text: 'Kidney function দেখে dose ঠিক করুন', en: 'Adjust dose by kidney function' },
];

/** Safety engine: allergy, duplicate generic / class, interaction, condition, child dose.
 *  Labels in plain Bangla (owner 2026-11-21) — read at the pharmacy counter by non-tech staff and on the doctor pad. */
export function safetyChecks(items, patient, medOf) {
    const out = [];
    const meds = items.map((i) => medOf(i.medicineId)).filter(Boolean);
    const allergies = (patient?.allergies || []).map((a) => a.toLowerCase());
    meds.forEach((m) => {
        const hit = allergies.find((a) => a === (classOf(m) || '').toLowerCase() || parts(m.generic).some((g) => g.toLowerCase() === a));
        if (hit) out.push({ level: 'critical', text: lx(`অ্যালার্জি: ${m.brand} (${m.generic}) — রোগীর ${patient.allergies.find((a) => a.toLowerCase() === hit)} অ্যালার্জি আছে`, `Allergy: ${m.brand} (${m.generic}) — patient is allergic to ${patient.allergies.find((a) => a.toLowerCase() === hit)}`), medicineId: m.id });
    });
    for (let i = 0; i < meds.length; i++) {
        for (let j = i + 1; j < meds.length; j++) {
            const a = meds[i];
            const b = meds[j];
            const shared = parts(a.generic).filter((g) => parts(b.generic).includes(g));
            if (shared.length) out.push({ level: 'warn', text: lx(`একই ওষুধ দুবার: ${a.brand} ও ${b.brand} দুটোতেই ${shared.join(', ')}`, `Same drug twice: ${a.brand} and ${b.brand} both have ${shared.join(', ')}`) });
            else if (classOf(a) && classOf(a) === classOf(b) && classOf(a) !== 'Analgesic') out.push({ level: 'warn', text: lx(`একই ধরনের ওষুধ (${classOf(a)}): ${a.brand} ও ${b.brand} — দুটো লাগবে কি না দেখুন`, `Same drug class (${classOf(a)}): ${a.brand} and ${b.brand} — check if both are needed`) });
            const ix = INTERACTIONS.find((x) => (parts(a.generic).includes(x.a) && parts(b.generic).includes(x.b)) || (parts(a.generic).includes(x.b) && parts(b.generic).includes(x.a)));
            if (ix) out.push({ level: 'warn', text: lx(`একসাথে খেলে সমস্যা: ${a.brand} + ${b.brand} — ${ix.text}`, `Interaction: ${a.brand} + ${b.brand} — ${ix.en}`) });
        }
    }
    meds.forEach((m) => {
        CONDITIONS.forEach((c) => {
            if (parts(m.generic).includes(c.generic) && (patient?.chronic || []).some((x) => x.toLowerCase().includes(c.condition.toLowerCase()))) out.push({ level: 'warn', text: `${m.brand}: ${lx(c.text, c.en)}` });
        });
        if (patient && patient.age < 12 && /Tablet|Capsule/.test(m.form) && !/Chewable/.test(m.form)) out.push({ level: 'info', text: lx(`${m.brand}: শিশু (${patient.age} বছর) — weight-based dose ও syrup বিবেচনা করুন`, `${m.brand}: child (${patient.age} y) — consider weight-based dose and syrup`) });
    });
    return out;
}

/**
 * AI Clinical Assistant (demo rules). Output is decision support, never a prescription.
 * Returns missing questions, red flags, considerations and a suggested care route.
 */
export function aiAnalysis({ complaint = '', history = '', vitals = {}, patient }) {
    const t = `${complaint} ${history}`.toLowerCase();
    const has = (...w) => w.some((x) => t.includes(x));
    const missing = [];
    const red = [];
    const cons = [];
    if (!/\d/.test(complaint) && !has('দিন', 'day', 'সপ্তাহ', 'week')) missing.push('কতদিন ধরে সমস্যা? (duration)');
    if (!vitals.temp && has('জ্বর', 'fever')) missing.push('বর্তমান তাপমাত্রা');
    if (!vitals.weight && patient && patient.age < 14) missing.push('শিশুর ওজন (weight-based dose)');
    if (!vitals.bp && patient && patient.age >= 40) missing.push('রক্তচাপ (BP)');
    if (!vitals.spo2 && has('কাশি', 'শ্বাস', 'cough', 'breath')) missing.push('SpO₂');
    if (!vitals.glucose && (patient?.chronic || []).some((c) => /diabetes/i.test(c))) missing.push('রক্তে গ্লুকোজ (diabetic)');
    if (has('বমি', 'vomit', 'ডায়রিয়া', 'পাতলা')) missing.push('প্রস্রাবের পরিমাণ / পানিশূন্যতার লক্ষণ');
    if (!history) missing.push('বর্তমানে কোনো ওষুধ খাচ্ছেন কি?');
    if (patient?.sex === 'F' && patient.age >= 15 && patient.age <= 49) missing.push('গর্ভাবস্থা / স্তন্যদান?');

    const temp = parseFloat(vitals.temp);
    const spo2 = parseFloat(vitals.spo2);
    const pulse = parseFloat(vitals.pulse);
    const [sys, dia] = String(vitals.bp || '').split('/').map(Number);
    const glu = parseFloat(vitals.glucose);
    // ONE rule set for every portal (lib/vitals.js RATE — patient app, pharmacy counter, doctor pad):
    // জরুরি (3) → বিপদচিহ্ন · ডাক্তার দেখান (2) → ভাবুন · a child under 5 with 103°F+ → বিপদচিহ্ন (same as careEngine).
    // A child's normal pulse is faster: under 12 only the জরুরি level (> 140) counts.
    [
        [RATE.temp({ v: temp }), `জ্বর ${temp}°F`, true],
        [RATE.spo2({ v: spo2 }), `SpO₂ ${spo2}%`],
        [patient?.age < 12 && pulse <= 140 ? null : RATE.pulse({ v: pulse }), `Pulse ${pulse}/min`],
        [RATE.bp({ sys, dia }), `BP ${vitals.bp}`],
        [RATE.sugar({ v: glu }), `Glucose ${glu} mmol/L`],
    ].forEach(([r, label, fever]) => {
        if (!r || r.n < 2) return;
        if (r.n >= 3 || (fever && patient?.age < 5)) red.push(`${label} — ${r.note}`);
        else cons.push(`${label} — ${r.note}`);
    });
    if (has('শ্বাসকষ্ট', 'breathing', 'শ্বাস নিতে')) red.push('শ্বাসকষ্ট');
    if (has('বুকে ব্যথা', 'chest pain')) red.push('বুকে ব্যথা — cardiac কারণ বাদ দিন');
    if (has('অজ্ঞান', 'খিঁচুনি', 'unconscious', 'seizure')) red.push('অজ্ঞান / খিঁচুনি');
    if (has('রক্ত', 'bleed')) red.push('রক্তপাত — dengue warning sign?');
    if (has('বমি', 'vomit') && patient?.age < 12) red.push('শিশুর বমি — dehydration দেখুন');

    if (has('জ্বর', 'fever')) cons.push('Viral fever', 'Dengue (মৌসুম) — NS1/CBC বিবেচনা', 'Typhoid (৫+ দিন হলে)');
    if (has('কাশি', 'cough')) cons.push('URTI / Bronchitis', (patient?.chronic || []).includes('Asthma') ? 'Asthma exacerbation' : 'Allergic cough');
    if (has('গ্যাস', 'অম্বল', 'পেট ব্যথা', 'dyspepsia')) cons.push('Dyspepsia / GERD');
    if (has('বমি', 'vomit')) cons.push('Acute gastroenteritis');
    if (has('সর্দি', 'হাঁচি')) cons.push('Allergic rhinitis');
    if ((patient?.chronic || []).length) cons.push(`Chronic: ${patient.chronic.join(', ')} — চলমান ওষুধ মিলিয়ে নিন`);
    if (!cons.length) cons.push('আরও তথ্য দিলে AI বিবেচনার লিস্ট দেবে');

    let route = 'Routine — নিজের workflow-এ চিকিৎসা';
    if (red.length >= 2 || red.some((r) => /অজ্ঞান|বুকে|SpO₂/.test(r))) route = 'RED FLAG — Emergency referral বিবেচনা করুন';
    else if (red.length || (patient && patient.age < 12)) route = patient && patient.age < 12 ? 'Specialist review: Pediatrics' : 'Doctor review দরকার';
    // "তথ্য কতটা পূর্ণ %" — share of the basic items present (never an AI confidence score).
    const asked = 4 + (has('জ্বর', 'fever') ? 1 : 0) + (patient && patient.age < 14 ? 1 : 0) + (patient && patient.age >= 40 ? 1 : 0);
    const completeness = Math.max(0, Math.min(100, Math.round(((asked - Math.min(missing.length, asked)) / asked) * 100)));
    return { missing, redFlags: red, considerations: [...new Set(cons)], route, completeness };
}

// Getters: same object shape for every reader, text follows the language switch.
export const MODE_LABEL = {
    get chamber() { return lx('চেম্বার', 'Chamber'); },
    get video() { return lx('ভিডিও', 'Video'); },
    get audio() { return lx('শুধু অডিও', 'Audio only'); },
    get review() { return lx('কেস দেখা', 'Case review'); },
};
export const KIND_LABEL = {
    get chamber() { return lx('চেম্বার', 'Chamber'); },
    get video() { return lx('ভিডিও কল', 'Video call'); },
    get audio() { return lx('অডিও কল', 'Audio call'); },
    get review() { return lx('কেস দেখা', 'Case review'); },
    get second_opinion() { return lx('দ্বিতীয় মতামত', 'Second opinion'); },
    get followup() { return lx('ফলো-আপ', 'Follow-up'); },
};
/** Consultation states in plain Bangla (StatusBadge map). */
export const STATE_MAP = {
    awaiting_payment: { bn: 'টাকা বাকি', en: 'Awaiting payment', tone: 'slate' },
    paid: { bn: 'টাকা দিয়েছেন', en: 'Paid', tone: 'blue' },
    in_progress: { bn: 'চলছে', en: 'In progress', tone: 'amber' },
    completed: { bn: 'শেষ', en: 'Completed', tone: 'brand' },
    settlement_pending: { bn: 'টাকা আসছে', en: 'Settlement pending', tone: 'amber' },
    settled: { bn: 'টাকা পেয়েছেন', en: 'Settled', tone: 'green' },
    patient_no_show: { bn: 'রোগী আসেননি', en: 'Patient no-show', tone: 'red' },
    doctor_no_show: { bn: 'ডাক্তার যোগ দেননি', en: 'Doctor no-show', tone: 'red' },
    refund_pending: { bn: 'টাকা ফেরত হচ্ছে', en: 'Refund pending', tone: 'amber' },
    refunded: { bn: 'টাকা ফেরত', en: 'Refunded', tone: 'slate' },
    cancelled: { bn: 'বাতিল', en: 'Cancelled', tone: 'slate' },
};
export const PRIORITY = {
    red: { dot: '🔴', label: 'জরুরি', en: 'Urgent', tone: 'red' },
    yellow: { dot: '🟡', label: 'দেখুন', en: 'Review', tone: 'amber' },
    green: { dot: '🟢', label: 'ভালো আছেন', en: 'Routine', tone: 'green' },
};

/** Deterministic QR-like pattern for the demo (real app renders a real QR). */
export function qrCells(code, n = 21) {
    let h = 2166136261;
    for (const ch of String(code)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const cells = [];
    const finder = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
    for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
            if (finder(x, y)) continue;
            h = Math.imul(h ^ (x * 31 + y), 16777619);
            if ((h >>> 0) % 100 < 48) cells.push([x, y]);
        }
    }
    return cells;
}

export const ageSex = (p) => (p ? lx(`${digits(p.age)} বছর · ${p.sex === 'M' ? 'পুরুষ' : 'মহিলা'}`, `${digits(p.age)} y · ${p.sex === 'M' ? 'Male' : 'Female'}`) : '');

export const dayKeys = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const dayBn = {
    get Sat() { return lx('শনি', 'Sat'); },
    get Sun() { return lx('রবি', 'Sun'); },
    get Mon() { return lx('সোম', 'Mon'); },
    get Tue() { return lx('মঙ্গল', 'Tue'); },
    get Wed() { return lx('বুধ', 'Wed'); },
    get Thu() { return lx('বৃহস্পতি', 'Thu'); },
    get Fri() { return lx('শুক্র', 'Fri'); },
};
export const weekdayKey = (date) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(date).getDay()];

