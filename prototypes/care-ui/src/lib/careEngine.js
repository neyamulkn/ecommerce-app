// One AI care engine for every portal — deterministic and explainable. These run BEFORE (and without) AI:
//   questions (adaptive, one at a time) → fixed red-flag rules → care levels → next step for THIS portal.
// AI only writes the plain-language summary; it never diagnoses, prescribes or finishes a sale.
//
// `mode` = who is using it (portal permissions — same questions, same red flags everywhere):
//   'patient'  — most conservative: self-care advice + next step only, NO medicine names / doses; prefills from the profile.
//   'pharmacy' — OTC options (pharmacist decides).
//   'provider' — recommendation (not Rx) + specialist route.
//   'doctor'   — copilot summary; interaction / dose checks stay in the doctor portal (lib.safetyChecks).
// One Care Case carries the answers between portals (patient app → counter → doctor), so nobody asks again.

import { RATE } from './vitals';
import { lx } from './format';

// label / disclaimer are getters → they follow the app language (display only).
const mode = (label, disclaimer, medicines) => ({ get label() { return lx(...label); }, get disclaimer() { return lx(...disclaimer); }, medicines });
export const MODES = {
    patient: mode(['রোগীর অ্যাপ', 'Patient app'], ['AI সহায়তা — এটা চিকিৎসা বা রোগ নির্ণয় নয়', 'AI help — this is not treatment or a diagnosis'], false),
    pharmacy: mode(['ফার্মেসি কাউন্টার', 'Pharmacy counter'], ['AI সহায়তা — সিদ্ধান্ত আপনার', 'AI help — the decision is yours'], 'otc'),
    provider: mode(['পল্লী চিকিৎসক', 'Rural provider'], ['পরামর্শ — প্রেসক্রিপশন নয়। দরকারে বড় ডাক্তার দেখান।', 'Advice — not a prescription. See a specialist when needed.'], 'recommendation'),
    doctor: mode(['ডাক্তার', 'Doctor'], ['Decision support — সিদ্ধান্ত ডাক্তারের', 'Decision support — the doctor decides'], 'checks'),
};
export const DISCLAIMER = MODES.patient.disclaimer;

// 4 care levels (product chats): keys kept from v1 so saved cases still read.
export const LEVEL = {
    green: { emoji: '🟢', bn: 'নিজে যত্ন', long: 'নিজে যত্ন — OTC ও পরামর্শ', tone: 'green', bar: 'bg-emerald-500', card: 'bg-emerald-50 text-emerald-900 ring-emerald-200', stat: 'green' },
    review: { emoji: '🟡', bn: 'ফার্মাসিস্ট দেখবেন', long: 'ফার্মাসিস্ট যাচাই করে দেবেন', tone: 'amber', bar: 'bg-amber-400', card: 'bg-amber-50 text-amber-900 ring-amber-200', stat: 'amber' },
    yellow: { emoji: '🟠', bn: 'ডাক্তার দেখান', long: 'ডাক্তার দেখানো দরকার', tone: 'amber', bar: 'bg-orange-500', card: 'bg-orange-50 text-orange-900 ring-orange-200', stat: 'amber' },
    red: { emoji: '🔴', bn: 'জরুরি', long: 'জরুরি — এখনই হাসপাতাল', tone: 'red', bar: 'bg-rose-600', card: 'bg-rose-50 text-rose-900 ring-rose-200', stat: 'red' },
};

/** Patients see 3 outcomes: 🟢 ঘরে যত্ন (incl. "ask a pharmacist") · 🟠 ডাক্তার দেখান · 🔴 জরুরি. */
export const PATIENT_LEVEL = {
    green: { emoji: '🟢', bn: 'ঘরে যত্ন', long: 'ঘরে যত্ন নিন', tone: 'green', head: 'bg-emerald-600' },
    yellow: { emoji: '🟠', bn: 'ডাক্তার দেখান', long: 'ডাক্তার দেখানো দরকার', tone: 'amber', head: 'bg-orange-500' },
    red: { emoji: '🔴', bn: 'জরুরি', long: 'এখনই জরুরি চিকিৎসা নিন', tone: 'red', head: 'bg-rose-600' },
};
export const levelFor = (mode, urgency) => (mode === 'patient' ? (urgency === 'review' ? 'green' : urgency) : urgency);

export const STATUS = {
    draft: 'অসমাপ্ত — শেষ করুন',
    ai: 'রোগীর AI চেক',
    pharmacist: 'ফার্মাসিস্ট দেখছেন',
    otc_pending: 'POS-এ — বিক্রি বাকি',
    awaiting_doctor: 'ডাক্তার বুক করা বাকি',
    payment_pending: 'ভিজিট ফি বাকি',
    doctor: 'ডাক্তারের কাছে',
    specialist: 'Specialist',
    rx_ready: 'Rx এসেছে',
    follow_up: 'ফলো-আপ',
    referral: 'জরুরি রেফার বাকি',
    referred: 'রেফার করা হয়েছে',
    closed: 'বন্ধ',
};
export const isOpenCase = (c) => !['closed', 'referred'].includes(c.status);

export const COMPLAINTS = [
    { key: 'fever', label: 'জ্বর', en: 'Fever', words: ['জ্বর', 'fever'] },
    { key: 'cough', label: 'কাশি', en: 'Cough', words: ['কাশি', 'cough'] },
    { key: 'diarrhea', label: 'পেট খারাপ', en: 'Upset stomach', words: ['পাতলা', 'ডায়রিয়া', 'পেট খারাপ', 'loose'] },
    { key: 'headache', label: 'মাথাব্যথা', en: 'Headache', words: ['মাথা'] },
    { key: 'allergy', label: 'অ্যালার্জি', en: 'Allergy', words: ['অ্যালার্জি', 'চুলকানি', 'হাঁচি', 'সর্দি'] },
    { key: 'pain', label: 'ব্যথা', en: 'Pain', words: ['গা ব্যথা', 'কোমর', 'হাঁটু', 'দাঁত ব্যথা', 'ব্যথা'] },
    { key: 'acidity', label: 'অ্যাসিডিটি', en: 'Acidity', words: ['গ্যাস', 'অম্বল', 'বুক জ্বালা', 'এসিডিটি', 'টক ঢেকুর'] },
    { key: 'chest', label: 'বুক ব্যথা', en: 'Chest pain', words: ['বুকে ব্যথা', 'বুক ব্যথা', 'বুকে চাপ', 'chest'] },
    { key: 'rash', label: 'র‍্যাশ', en: 'Rash', words: ['র‍্যাশ', 'লাল দাগ', 'rash', 'চুলকানি দাগ', 'ফুসকুড়ি', 'মুখে কিছু উঠেছে', 'ব্রণ'] },
    // Photo-friendly complaints (patient chat): eye + wound/burn, each with its own red flags below.
    { key: 'eye', label: 'চোখের সমস্যা', en: 'Eye problem', words: ['চোখ', 'eye'] },
    { key: 'wound', label: 'কাটা / ক্ষত / পোড়া', en: 'Cut / wound / burn', words: ['কাটা', 'ক্ষত', 'পুড়ে', 'পোড়া', 'wound', 'burn', 'কামড়'] },
];
// `label` stays Bangla: it is saved (case.complaint, chat titles/messages), sent as chip text and matched against old rows.
export const complaintLabel = (keys) => keys.map((k) => COMPLAINTS.find((c) => c.key === k)?.label || k).join(', ');
/** Display twin of complaintLabel — follows the app language ("Fever, Cough"). Never save its output. */
export const complaintText = (keys = []) => keys.map((k) => { const c = COMPLAINTS.find((x) => x.key === k); return c ? lx(c.label, c.en) : k; }).join(', ');
/** One complaint's shown name (chips). */
export const complaintName = (c) => (c ? lx(c.label, c.en || c.label) : '');

/** Free text → complaint keys (so "জ্বর আর গা ব্যথা" also asks the fever questions). */
export function detectComplaints(text) {
    const t = String(text || '').toLowerCase();
    return COMPLAINTS.filter((c) => c.words.some((w) => t.includes(w.toLowerCase()))).map((c) => c.key);
}

export const CHRONIC = ['ডায়াবেটিস', 'উচ্চ রক্তচাপ', 'হাঁপানি', 'হৃদরোগ', 'কিডনি রোগ'];

/*
 * Question types: yn (হ্যাঁ/না), ynu (হ্যাঁ/না/জানি না), days / num (stepper), temp (°F stepper + "মাপা হয়নি"),
 * cough (ধরন), text (+ "নেই"), chronic (chips). `red` = a "yes" here is a fixed red flag (stops the questions).
 * `pt` = wording for the patient app (spoken to the patient, not about them).
 */
export const QUESTIONS = [
    { key: 'duration', type: 'days', text: 'কত দিন ধরে?', short: 'কত দিন', when: () => true },
    { key: 'temp', type: 'temp', text: 'থার্মোমিটারে মাপুন — তাপমাত্রা কত?', pt: 'থার্মোমিটারে মেপেছেন? তাপমাত্রা কত?', short: 'তাপমাত্রা', when: ({ has }) => has('fever') },
    { key: 'chestPain', type: 'yn', red: true, text: 'বুকে ব্যথা বা চাপ লাগছে?', short: 'বুকে ব্যথা', when: ({ has, p }) => has('chest') || ((has('cough', 'acidity', 'pain') && p.age >= 30)) },
    { key: 'sweating', type: 'yn', red: true, text: 'ঘামছেন / মাথা ঘুরছে / বমি ভাব?', short: 'ঘাম', when: ({ has, a }) => has('chest') || a.chestPain === 'yes' },
    { key: 'breath', type: 'ynu', red: true, text: 'শ্বাসকষ্ট হচ্ছে?', short: 'শ্বাসকষ্ট', when: ({ has }) => has('fever', 'cough', 'chest', 'allergy') },
    { key: 'swelling', type: 'yn', red: true, text: 'মুখ, ঠোঁট বা চোখ ফুলে গেছে?', short: 'মুখ ফোলা', when: ({ has }) => has('allergy', 'rash') },
    { key: 'rash', type: 'yn', text: 'গায়ে লাল দাগ / র‍্যাশ আছে?', short: 'র‍্যাশ', when: ({ has }) => has('fever', 'rash', 'allergy') },
    { key: 'bleeding', type: 'yn', red: true, text: 'নাক / দাঁতের মাড়ি দিয়ে রক্ত, বা কালো পায়খানা?', short: 'রক্তপাত', when: ({ has }) => has('fever') },
    { key: 'cough', type: 'cough', text: 'কাশি কেমন?', short: 'কাশির ধরন', when: ({ has }) => has('cough') },
    { key: 'weightLoss', type: 'ynu', text: 'ওজন কমছে বা রাতে ঘাম হয়?', short: 'ওজন কমা', when: ({ has, a }) => has('cough') && Number(a.duration) >= 14 },
    { key: 'stools', type: 'num', text: 'দিনে কতবার পাতলা পায়খানা?', short: 'কতবার', when: ({ has }) => has('diarrhea') },
    { key: 'stoolBlood', type: 'yn', text: 'পায়খানায় রক্ত বা আম?', short: 'পায়খানায় রক্ত', when: ({ has }) => has('diarrhea') },
    { key: 'dehydration', type: 'ynu', text: 'প্রস্রাব কম, চোখ বসে গেছে বা খুব দুর্বল?', short: 'পানিশূন্যতা', when: ({ has }) => has('diarrhea') },
    { key: 'vomiting', type: 'yn', text: 'বারবার বমি হচ্ছে?', short: 'বমি', when: ({ has }) => has('fever', 'diarrhea', 'acidity', 'headache') },
    { key: 'drinking', type: 'yn', inverse: true, red: true, text: 'পানি / দুধ খেতে পারছে?', pt: 'পানি / দুধ খেতে পারছেন?', short: 'পানি খাচ্ছে', when: ({ has, p }) => p.age < 5 || has('diarrhea') },
    { key: 'stiffNeck', type: 'yn', red: true, text: 'হঠাৎ খুব তীব্র মাথাব্যথা, ঘাড় শক্ত বা অজ্ঞান ভাব?', short: 'তীব্র মাথাব্যথা', when: ({ has }) => has('headache') },
    { key: 'blackStool', type: 'yn', red: true, text: 'কালো পায়খানা বা রক্তবমি?', short: 'কালো পায়খানা', when: ({ has }) => has('acidity') },
    { key: 'eyeVision', type: 'yn', red: true, text: 'চোখে কম দেখছেন, চোখে আঘাত বা কেমিক্যাল/চুন পড়েছে?', short: 'দেখা কমেছে / আঘাত', when: ({ has }) => has('eye') },
    { key: 'eyePain', type: 'yn', text: 'চোখে তীব্র ব্যথা বা আলোতে তাকাতে কষ্ট?', short: 'চোখে তীব্র ব্যথা', when: ({ has }) => has('eye') },
    { key: 'woundBleed', type: 'yn', red: true, text: '১০ মিনিট চেপে ধরার পরও রক্ত থামছে না, বা ক্ষত খুব গভীর?', short: 'রক্ত থামছে না', when: ({ has }) => has('wound') },
    { key: 'animalBite', type: 'yn', text: 'কুকুর / বিড়াল / অন্য প্রাণী কামড়েছে বা আঁচড় দিয়েছে?', short: 'প্রাণীর কামড়', when: ({ has }) => has('wound') },
    { key: 'woundInfect', type: 'yn', text: 'ক্ষত লাল হয়ে ফুলেছে, পুঁজ বা জ্বর আছে?', short: 'ক্ষতে ইনফেকশন', when: ({ has }) => has('wound') },
    { key: 'worse', type: 'yn', text: 'দিন দিন খারাপ হচ্ছে?', short: 'খারাপ হচ্ছে', when: ({ has }) => !has('chest') },
    { key: 'pregnant', type: 'ynu', text: 'গর্ভবতী?', pt: 'এখন গর্ভবতী?', short: 'গর্ভাবস্থা', when: ({ p }) => p.sex === 'F' && p.age >= 15 && p.age <= 49 },
    { key: 'allergy', type: 'text', text: 'কোনো ওষুধে অ্যালার্জি?', short: 'অ্যালার্জি', placeholder: 'যেমন Penicillin', when: ({ has }) => !has('chest') },
    { key: 'meds', type: 'text', text: 'এখন কোনো ওষুধ খাচ্ছেন?', short: 'চলমান ওষুধ', placeholder: 'ওষুধের নাম', when: ({ has }) => !has('chest') },
    { key: 'chronic', type: 'chronic', text: 'দীর্ঘমেয়াদি রোগ আছে?', short: 'দীর্ঘমেয়াদি রোগ', when: ({ has, p }) => !has('chest') && p.age >= 12 },
];
export const questionText = (q, mode) => (mode === 'patient' && q.pt) || q.text;

const ctxOf = (complaints, p, a) => ({ has: (...k) => k.some((x) => complaints.includes(x)), p, a });

/** Questions for these complaints. `skip` = keys already known (e.g. prefilled from the patient profile) — never re-asked. */
/**
 * What the person already SAID — "২ দিন ধরে জ্বর, ১০১" — becomes answers, so those questions are not asked again.
 * Only safe facts (how many days, a thermometer reading); red-flag questions are always asked.
 * Returns { a, skip, said: ['২ দিন', '১০১°F'] }.
 */
const BN_NUM = { এক: 1, দুই: 2, তিন: 3, চার: 4, পাঁচ: 5, ছয়: 6, সাত: 7, আট: 8, নয়: 9, দশ: 10 };
const toN = (s) => {
    const d = String(s).replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c));
    return /^\d+(\.\d+)?$/.test(d) ? Number(d) : BN_NUM[s] ?? null;
};
export function answersFromText(text) {
    const t = String(text || '');
    const a = {};
    const said = [];
    const days = t.match(/([০-৯\d]+|এক|দুই|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ)\s*(দিন|day|days|সপ্তাহ|week)/i);
    if (days) {
        const n = toN(days[1]);
        if (n != null) {
            a.duration = /সপ্তাহ|week/i.test(days[2]) ? n * 7 : n;
            said.push(`${a.duration} দিন`);
        }
    } else if (/গতকাল|কাল থেকে|yesterday/i.test(t)) {
        a.duration = 1;
        said.push('১ দিন');
    } else if (/আজ থেকে|আজকে|আজ সকাল|today/i.test(t)) {
        a.duration = 0;
        said.push('আজ থেকে');
    }
    // A thermometer number only when the sentence is about fever, and never "১০০ টাকা" / "500 mg".
    const temp = /জ্বর|fever|°|ডিগ্রি|তাপ/i.test(t)
        ? [...t.matchAll(/([০-৯\d]{2,3}(?:\.[০-৯\d])?)(?!\s*(টাকা|tk|৳|mg|ml|মিলি|বছর|কেজি|kg))/gi)].map((x) => toN(x[1])).find((n) => n >= 99 && n <= 107)
        : null;
    if (temp) {
        a.temp = temp;
        said.push(`${temp}°F`);
    }
    return { a, skip: Object.keys(a), said };
}

export const questionsFor =(complaints, p, a, { skip } = {}) => QUESTIONS.filter((q) => q.when(ctxOf(complaints, p, a)) && !(skip && skip.includes(q.key)));

export const isAnswered = (q, v) => {
    if (q.type === 'chronic') return Array.isArray(v);
    if (q.type === 'text') return v !== undefined && v !== null;
    return v !== undefined && v !== null && v !== '' && v !== 'unknown' && v !== 'unmeasured';
};

/** "তথ্য কতটা পূর্ণ %" + which items are still missing (never an AI confidence score). */
export function completeness(complaints, p, a) {
    const qs = questionsFor(complaints, p, a);
    const missing = qs.filter((q) => !isAnswered(q, a[q.key])).map((q) => q.short);
    const pct = qs.length ? Math.round(((qs.length - missing.length) / qs.length) * 100) : 0;
    return { pct, missing };
}

/**
 * Patient mode: what the profile already tells us, so the app asks only what's missing.
 * `meds` = names of medicines the patient is taking now (active prescriptions / own reminders).
 * Returns { a (answers), skip (question keys not to ask), rows (for the "এই তথ্য ঠিক আছে?" card) }.
 */
export function prefillFromProfile(p, { meds = [] } = {}) {
    const a = {};
    const skip = [];
    const rows = [
        { k: 'age', label: 'বয়স', value: p?.age != null ? `${p.age} বছর` : '—' },
        { k: 'sex', label: 'লিঙ্গ', value: p?.sex === 'F' ? 'মহিলা' : 'পুরুষ' },
        { k: 'weight', label: 'ওজন', value: p?.weight ? `${p.weight} kg` : 'জানা নেই' },
    ];
    if (p?.allergies) {
        a.allergy = p.allergies.join(', ');
        skip.push('allergy');
        rows.push({ k: 'allergy', label: 'অ্যালার্জি', value: a.allergy || 'নেই' });
    }
    if (p?.chronic) {
        a.chronic = p.chronic.map((x) => ({ 'Type 2 Diabetes': 'ডায়াবেটিস', Hypertension: 'উচ্চ রক্তচাপ', Asthma: 'হাঁপানি' })[x] || x);
        skip.push('chronic');
        rows.push({ k: 'chronic', label: 'দীর্ঘমেয়াদি রোগ', value: a.chronic.join(', ') || 'নেই' });
    }
    a.meds = meds.join(', ');
    skip.push('meds');
    rows.push({ k: 'meds', label: 'এখন যে ওষুধ চলছে', value: a.meds || 'নেই' });
    if (p?.sex === 'F' && p.age >= 15 && p.age <= 49 && p.pregnant != null) {
        a.pregnant = p.pregnant ? 'yes' : 'no';
        skip.push('pregnant');
        rows.push({ k: 'pregnant', label: 'গর্ভাবস্থা', value: p.pregnant ? 'হ্যাঁ' : 'না' });
    }
    return { a, skip, rows };
}

/** Fixed red-flag + level rules. `a` = answers, `p` = patient ({ age, sex }), `complaints` = keys. Same for every mode. */
export function triage(a, p, complaints = []) {
    const has = (...k) => k.some((x) => complaints.includes(x));
    const red = [];
    const yellow = [];
    const review = [];
    const temp = parseFloat(a.temp) || 0;
    const days = Number(a.duration) || 0;
    if (a.chestPain === 'yes' && a.sweating === 'yes') red.push('বুকে ব্যথা + ঘাম');
    else if (a.chestPain === 'yes') red.push('বুকে ব্যথা / চাপ');
    if (a.breath === 'yes') red.push('শ্বাসকষ্ট');
    if (a.swelling === 'yes') red.push('মুখ/ঠোঁট ফোলা — অ্যালার্জির জরুরি অবস্থা');
    if (a.bleeding === 'yes') red.push('রক্তপাত / কালো পায়খানা — ডেঙ্গুর বিপদচিহ্ন');
    if (a.blackStool === 'yes') red.push('কালো পায়খানা বা রক্তবমি');
    if (a.stiffNeck === 'yes') red.push('তীব্র মাথাব্যথা / ঘাড় শক্ত');
    if (a.cough === 'blood') red.push('কাশির সাথে রক্ত');
    // fever: the shared rules (lib/vitals.js) — জরুরি at 104°F, or "ডাক্তার দেখান" (103°F) in a child under 5
    const fv = RATE.temp({ v: temp });
    if (fv && (fv.n >= 3 || (fv.n >= 2 && p.age < 5))) red.push(`জ্বর ${temp}°F`);
    if (a.drinking === 'no') red.push('পানি / দুধ খেতে পারছে না');
    if (p.age < 5 && a.vomiting === 'yes') red.push('৫ বছরের কম শিশুর বারবার বমি');
    if (a.eyeVision === 'yes') red.push('চোখে দেখা কমেছে / আঘাত / কেমিক্যাল — আজই চোখের হাসপাতাল');
    if (a.woundBleed === 'yes') red.push('রক্ত থামছে না / গভীর ক্ষত');

    if (a.eyePain === 'yes') yellow.push('চোখে তীব্র ব্যথা / আলোতে কষ্ট');
    if (a.animalBite === 'yes') yellow.push('প্রাণীর কামড় — জলাতঙ্কের টিকা আজই দরকার');
    if (a.woundInfect === 'yes') yellow.push('ক্ষতে ইনফেকশনের লক্ষণ');
    if (has('eye') && days > 3) yellow.push(`${days} দিন ধরে চোখের সমস্যা`);

    if (has('fever') && days > 3) yellow.push(`${days} দিন ধরে জ্বর (>৩ দিন)`);
    if (has('cough') && days >= 14) yellow.push('২ সপ্তাহের বেশি কাশি — যক্ষ্মা (TB) পরীক্ষা দরকার');
    else if (!has('fever') && days > 7 && !has('acidity')) yellow.push(`${days} দিন ধরে সমস্যা`);
    if (has('acidity') && days > 14) yellow.push('২ সপ্তাহের বেশি অম্বল');
    if (a.rash === 'yes' && (has('fever') || temp >= 100)) yellow.push('জ্বরের সাথে র‍্যাশ — ডেঙ্গু/হাম যাচাই দরকার');
    if (a.dehydration === 'yes') yellow.push('পানিশূন্যতার লক্ষণ');
    if (a.stoolBlood === 'yes') yellow.push('পায়খানায় রক্ত/আম');
    if (Number(a.stools) >= 8) yellow.push('দিনে ৮ বারের বেশি পাতলা পায়খানা');
    if (a.weightLoss === 'yes') yellow.push('ওজন কমছে / রাতে ঘাম');
    if (a.worse === 'yes') yellow.push('দিন দিন খারাপ হচ্ছে');
    if (has('fever') && p.age < 1) yellow.push('১ বছরের কম শিশুর জ্বর');
    if (has('fever') && p.age < 5 && a.rash === 'yes') yellow.push('৫ বছরের কম শিশু');
    if (temp >= 101 && (a.chronic || []).length) yellow.push('দীর্ঘমেয়াদি রোগীর জ্বর');

    if (a.pregnant === 'yes' || a.pregnant === 'unknown') review.push(a.pregnant === 'yes' ? 'গর্ভবতী — OTC সীমিত' : 'গর্ভাবস্থা নিশ্চিত নয়');
    if ((a.chronic || []).length) review.push(`দীর্ঘমেয়াদি রোগ: ${a.chronic.join(', ')}`);
    if (p.age >= 65) review.push('৬৫+ বয়স — ডোজ ও অন্য ওষুধ যাচাই');
    if (p.age < 2) review.push('২ বছরের কম শিশু — ওজন অনুযায়ী ডোজ');
    if (String(a.meds || '').trim()) review.push(`চলমান ওষুধ: ${a.meds} — interaction যাচাই`);

    const urgency = red.length ? 'red' : yellow.length ? 'yellow' : review.length ? 'review' : 'green';
    const reasons = red.length ? red : yellow.length ? [...new Set(yellow)] : review.length ? review : ['কোনো বিপদচিহ্ন পাওয়া যায়নি'];
    return { urgency, reasons, red, review };
}

/** Plain-Bangla "why" line for the result card (pharmacy wording; see whyFor for other portals). */
export const WHY = {
    green: 'কোনো বিপদচিহ্ন নেই। সাধারণ যত্ন আর OTC ওষুধে ভালো হওয়ার কথা — কোনটা দেবেন সেটা আপনার সিদ্ধান্ত।',
    review: 'OTC দেওয়া যায়, কিন্তু ডোজ ও অন্য ওষুধের সাথে মিল ফার্মাসিস্টকে যাচাই করতে হবে।',
    yellow: 'কাউন্টারে ওষুধ দিয়ে শেষ করা ঠিক হবে না — ডাক্তার দেখানো দরকার। এখান থেকেই অনলাইনে দেখানো যায়।',
    red: 'বিপদচিহ্ন পাওয়া গেছে। কোনো ওষুধ বিক্রি নয় — রোগীকে এখনই হাসপাতালে পাঠান।',
};
const WHY_PATIENT = {
    green: 'কোনো বিপদচিহ্ন পাওয়া যায়নি। ঘরে যত্নে সাধারণত ভালো হয়ে যায়। ওষুধ লাগলে কাছের ফার্মেসিতে ফার্মাসিস্টের সাথে কথা বলুন — নিজে নিজে ওষুধ শুরু করবেন না।',
    review: 'বিপদচিহ্ন নেই, তবে আপনার বয়স / অন্য রোগ / চলমান ওষুধের কারণে ওষুধ নেওয়ার আগে ফার্মাসিস্ট বা ডাক্তারের সাথে কথা বলুন।',
    yellow: 'ঘরে যত্নে শেষ করা ঠিক হবে না — আজ বা কালকের মধ্যে ডাক্তার দেখান। অনলাইনেই দেখানো যায়।',
    red: 'বিপদচিহ্ন পাওয়া গেছে। অনলাইন পরামর্শের জন্য অপেক্ষা করবেন না — এখনই নিকটস্থ হাসপাতালের জরুরি বিভাগে যান।',
};
const WHY_PROVIDER = {
    green: 'বিপদচিহ্ন নেই। ঘরোয়া যত্ন ও পরামর্শ দিন — প্রেসক্রিপশন নয়। ফলো-আপে খোঁজ নিন।',
    review: 'বিপদচিহ্ন নেই, কিন্তু বয়স / অন্য রোগ / চলমান ওষুধের কারণে সাবধানে পরামর্শ দিন; দরকারে বড় ডাক্তার।',
    yellow: 'বড় ডাক্তার দেখানো দরকার — Assisted video / Case review বুক করুন (রোগী পাশে থাকবেন)।',
    red: 'বিপদচিহ্ন — এখনই হাসপাতালে রেফার করুন। অনলাইন marketplace নয়।',
};
export const whyFor = (mode, urgency) => (mode === 'patient' ? WHY_PATIENT : mode === 'provider' ? WHY_PROVIDER : WHY)[urgency];

/** Danger signs to tell the patient (printed in red). */
export function dangerSigns(complaints, p) {
    const out = new Set(['শ্বাসকষ্ট', 'বুকে ব্যথা', 'খিঁচুনি বা অজ্ঞান হয়ে যাওয়া']);
    const has = (k) => complaints.includes(k);
    if (has('fever')) ['জ্বর ৩ দিনের বেশি থাকা', 'নাক/মাড়ি দিয়ে রক্ত বা কালো পায়খানা', 'বারবার বমি, কিছু খেতে না পারা'].forEach((x) => out.add(x));
    if (has('diarrhea')) ['প্রস্রাব একদম কমে যাওয়া', 'পানি খেতে না পারা', 'পায়খানায় রক্ত'].forEach((x) => out.add(x));
    if (has('cough')) ['কাশির সাথে রক্ত', '২ সপ্তাহের বেশি কাশি'].forEach((x) => out.add(x));
    if (has('allergy') || has('rash')) out.add('মুখ, ঠোঁট বা গলা ফুলে যাওয়া');
    if (has('acidity')) out.add('কালো পায়খানা বা রক্তবমি');
    if (has('eye')) ['চোখে কম দেখা', 'চোখে তীব্র ব্যথা'].forEach((x) => out.add(x));
    if (has('wound')) ['রক্ত না থামা', 'ক্ষত লাল-ফোলা, পুঁজ বা জ্বর'].forEach((x) => out.add(x));
    if (p?.age < 5) out.add('শিশু নিস্তেজ হয়ে যাওয়া / দুধ না খাওয়া');
    return [...out];
}

/** Advice lines (no medicine names — safe for every mode, incl. the patient app). */
export function adviceFor(complaints) {
    const has = (k) => complaints.includes(k);
    const out = [];
    if (has('fever')) out.push('প্রচুর পানি, ডাবের পানি বা খাবার স্যালাইন খান', 'বিশ্রাম নিন, হালকা কাপড় পরুন', 'কুসুম গরম পানিতে ভেজা কাপড়ে গা মুছুন');
    if (has('diarrhea')) out.push('প্রতিবার পাতলা পায়খানার পর খাবার স্যালাইন', 'স্বাভাবিক খাবার চালিয়ে যান, শিশুকে বুকের দুধ দিন');
    if (has('acidity')) out.push('তেল-মশলা কম, রাতে দেরিতে খাবেন না', 'খাবারের পর পরই শুয়ে পড়বেন না');
    if (has('cough') || has('allergy')) out.push('কুসুম গরম পানি ও মধু-আদা চা', 'ধুলো-ধোঁয়া থেকে দূরে থাকুন');
    if (has('headache') || has('pain')) out.push('পর্যাপ্ত ঘুম ও পানি', 'ব্যথার ওষুধ খালি পেটে নয়');
    if (has('eye')) out.push('চোখ ঘষবেন না, পরিষ্কার পানিতে ধুয়ে নিন', 'নিজের তোয়ালে আলাদা রাখুন');
    if (has('wound')) out.push('পরিষ্কার পানি ও সাবানে ক্ষত ধুয়ে পরিষ্কার কাপড়ে ঢাকুন', 'পোড়ায় ১০–২০ মিনিট ঠান্ডা (বরফ নয়) পানি ঢালুন');
    if (has('rash')) out.push('চুলকাবেন না, নতুন সাবান/ক্রিম আপাতত বন্ধ রাখুন');
    if (!out.length) out.push('পর্যাপ্ত পানি ও বিশ্রাম');
    return out;
}

/**
 * AI picks a specialty ROUTE — never a "best doctor" and never a disease. Order matters (first match wins):
 * child → শিশু, pregnant → গাইনি, then the body part of the complaint, else মেডিসিন. Each route says WHY in plain words,
 * and `fallback` = who to see when that department has nobody on the app (a মেডিসিন doctor sees first, refers on).
 * Backend: the same table becomes `specialty_routes` (complaint key / text words → specialty, why, fallback), editable by Admin.
 */
export const SPECIALTY_ROUTES = [
    // tooth / gum → the dentist (owner 2026-11-18: dental doctors are a doctor type; first, so a child's toothache also goes to the dentist)
    { key: 'Dental', bn: 'দন্ত', why: 'দাঁত বা মাড়ির সমস্যা — দন্ত চিকিৎসক (BDS) দেখে বলবেন ফিলিং, স্কেলিং না রুট ক্যানাল লাগবে', when: ({ t }) => /দাঁত|মাড়ি|দাঁতে|দাঁতের|tooth|teeth|gum/i.test(t) && !/শিশুর দাঁত ওঠা/.test(t) },
    { key: 'Pediatrics', bn: 'শিশু', why: 'বয়স ১২-র কম — শিশু বিশেষজ্ঞ ওজন আর বয়স মিলিয়ে ওষুধ দেন', when: ({ p }) => p.age < 12 },
    { key: 'Gynecology', bn: 'গাইনি', why: 'গর্ভাবস্থায় যেকোনো ওষুধ বা সমস্যা গাইনি ডাক্তার দেখা ভালো', when: ({ a }) => a.pregnant === 'yes' },
    { key: 'Cardiology', bn: 'হৃদরোগ', why: 'বুকে ব্যথা বা চাপ — হৃদরোগ বিশেষজ্ঞ ECG দেখে নিশ্চিত হবেন', when: ({ has, a }) => has('chest') || a.chestPain === 'yes' },
    { key: 'Ophthalmology', bn: 'চোখ', why: 'চোখের সমস্যা — চোখের ডাক্তার যন্ত্র দিয়ে পরীক্ষা করেন, তাই সাধারণত চেম্বারে', when: ({ has }) => has('eye') },
    { key: 'Dermatology', bn: 'চর্মরোগ', why: 'ত্বকে দাগ / র‍্যাশ / চুলকানি — চর্মরোগ বিশেষজ্ঞ ছবি দেখেও অনেক কিছু বোঝেন', when: ({ has }) => has('rash') },
    { key: 'Orthopedics', bn: 'হাড় ও জোড়া', why: 'কোমর / হাঁটু / জোড়ার ব্যথা — হাড় ও জোড়ার ডাক্তার', when: ({ has, t }) => has('pain') && /কোমর|হাঁটু|জোড়া|ঘাড়|কাঁধ|হাড়/.test(t) },
    { key: 'Surgery', bn: 'সার্জারি', why: 'গভীর কাটা / ক্ষতে ইনফেকশন — সার্জন ক্ষত পরিষ্কার ও সেলাই দেখেন', when: ({ has, a }) => has('wound') && (a.woundInfect === 'yes' || a.woundBleed === 'yes') },
    { key: 'Medicine', bn: 'মেডিসিন', why: 'জ্বর, কাশি, পেট, মাথাব্যথা — মেডিসিনের ডাক্তার প্রথমে দেখেন, দরকার হলে বিশেষজ্ঞের কাছে পাঠান', when: () => true },
];
export function suggestSpecialty(p = {}, complaints = [], a = {}, text = '') {
    const has = (...k) => k.some((x) => complaints.includes(x));
    const r = SPECIALTY_ROUTES.find((x) => x.when({ p, a, has, t: String(text || '') }));
    return { key: r.key, bn: r.bn, why: r.why, fallback: r.key === 'Pediatrics' || r.key === 'Medicine' ? null : 'Medicine' };
}
// The ONE department list (signup, doctor profile, search, চলমান চিকিৎসা order). Real build: Admin-editable list.
// SPECIALTY_BN stays Bangla: values are saved (doctor depts, AI chat text) and mapped back to keys (ui/DeptPicker KEY_OF,
// lib/pickLists defaults). For screens use specialtyName(key) — English = SPECIALTY_EN.
export const SPECIALTY_BN = { Medicine: 'মেডিসিন', 'General Physician': 'সাধারণ ডাক্তার', Pediatrics: 'শিশু', Gynecology: 'গাইনি', Cardiology: 'হৃদরোগ', Diabetes: 'ডায়াবেটিস ও হরমোন', Dermatology: 'চর্মরোগ', Orthopedics: 'হাড় ও জোড়া', Surgery: 'সার্জারি', ENT: 'নাক-কান-গলা', Ophthalmology: 'চোখ', Neurology: 'স্নায়ু (নিউরো)', Nephrology: 'কিডনি', Chest: 'বক্ষব্যাধি (শ্বাস)', Gastro: 'পেটের রোগ (গ্যাস্ট্রো)', Psychiatry: 'মানসিক স্বাস্থ্য', Urology: 'মূত্ররোগ', Oncology: 'ক্যান্সার', Dental: 'দন্ত' };
export const SPECIALTY_EN = { Medicine: 'Medicine', 'General Physician': 'General Physician', Pediatrics: 'Pediatrics', Gynecology: 'Gynecology', Cardiology: 'Cardiology', Diabetes: 'Diabetes & Hormones', Dermatology: 'Dermatology', Orthopedics: 'Orthopedics', Surgery: 'Surgery', ENT: 'ENT', Ophthalmology: 'Eye (Ophthalmology)', Neurology: 'Neurology', Nephrology: 'Kidney (Nephrology)', Chest: 'Chest (Respiratory)', Gastro: 'Gastroenterology', Psychiatry: 'Mental health', Urology: 'Urology', Oncology: 'Cancer (Oncology)', Dental: 'Dental' };
/** Shown name of a department key (or of a saved Bangla name) in the app language. Display only. */
export const specialtyName = (k) => {
    if (!k) return '';
    const key = SPECIALTY_BN[k] ? k : Object.keys(SPECIALTY_BN).find((x) => SPECIALTY_BN[x] === k);
    return key ? lx(SPECIALTY_BN[key], SPECIALTY_EN[key] || key) : k;
};
/** A doctor may have up to 3 departments (the first is the main one, shown on the card); old records have one. */
export const specsOf = (d) => (d?.specialties?.length ? d.specialties : [d?.specialty].filter(Boolean));
/**
 * The doctor's OTHER departments as plain words — shown as "এছাড়া দেখেন: …", never as a second "বিশেষজ্ঞ".
 * Only the main department is matched to the verified degree (FCPS / MD / MS) and carries the specialist title.
 */
export const alsoSees = (d) => specsOf(d).slice(1).map(specialtyName); // display only
export const alsoLine = (d) => (alsoSees(d).length ? `${lx('এছাড়া দেখেন', 'Also sees')}: ${alsoSees(d).join(', ')}` : '');
/** Doctors who fit a specialty route (any of their departments; Medicine also covers General Physicians). */
export const inSpecialty = (d, key) => specsOf(d).includes(key) || (key === 'Medicine' && specsOf(d).includes('General Physician'));

/**
 * "আমার জন্য বুক করে দাও" — the doctor the AI offers first on a route: verified, on the app, not a rural provider;
 * online first when the person asked for / can use online, else the earliest chamber day. Falls back to the route's
 * `fallback` department when nobody is on the app. Returns { doc, iso, online, spec, fellBack } or null.
 * Order is the earliest real free time (same booking engine) — never rating or money ("route, not best doctor").
 */
export function pickDoctorFor(doctors, appointments, specKey, { want = 'any', fallback = 'Medicine', firstOnline, firstChamber, takesOnline }) {
    const pool = (doctors || []).filter((d) => d.type !== 'provider' && d.verified && !d.offApp);
    const pick = (key) => {
        const rows = pool
            .filter((d) => inSpecialty(d, key))
            .flatMap((d) => {
                const out = [];
                if (want !== 'chamber' && takesOnline(d)) {
                    const o = firstOnline(d, appointments);
                    if (o) out.push({ doc: d, iso: o.iso, online: true, now: !!d.availableNow });
                }
                if (want !== 'online') {
                    const c = firstChamber(d, appointments);
                    if (c) out.push({ doc: d, iso: c.iso, online: false, ch: c.ch });
                }
                return out;
            })
            .sort((x, y) => Number(y.now || 0) - Number(x.now || 0) || new Date(x.iso) - new Date(y.iso));
        return rows[0] || null;
    };
    const hit = pick(specKey);
    if (hit) return { ...hit, spec: specKey, fellBack: false };
    const fb = fallback && fallback !== specKey ? pick(fallback) : null;
    return fb ? { ...fb, spec: fallback, fellBack: true } : null;
}

/** Counselling text printed for the patient (pharmacist can edit in the real app). Pharmacy mode only. */
export const COUNSEL = {
    1: 'Napa 500: ১টা করে দিনে ৩ বার, খাবারের পরে। ২৪ ঘণ্টায় ৮টার বেশি নয়।',
    2: 'Napa Extra: ১টা করে দিনে ২–৩ বার, খাবারের পরে। চা/কফি কম খাবেন।',
    3: 'Seclo 20: সকালে খালি পেটে ১টা, খাবারের ৩০ মিনিট আগে।',
    4: 'Sergel 20: সকালে খালি পেটে ১টা, খাবারের ৩০ মিনিট আগে।',
    6: 'Fexo 120: রাতে ১টা। গাড়ি চালালে সাবধানে।',
    11: 'Ceevit 250: দিনে ১টা চুষে খাবেন।',
    12: 'Napa Syrup: ওজন অনুযায়ী (প্রায় ১০–১৫ mg/kg) — ৫ ml করে দিনে ৩ বার, খাবারের পরে।',
    13: 'Orsaline-N: ১ প্যাকেট আধা লিটার পানিতে গুলে, অল্প অল্প করে বারবার।',
};

// Label dosing of common OTC children's syrups (mg per kg per dose, doses a day, mg per day cap per kg).
// Counter math only — what is printed on the pack insert; a doctor's written dose always wins.
const CHILD_SYRUP = {
    Paracetamol: { perKg: 15, times: 'দিনে ৩–৪ বার (৪–৬ ঘণ্টা পরপর)', maxDoses: 4 },
    Ibuprofen: { perKg: 7.5, times: 'দিনে ৩ বার, খাবারের পরে', maxDoses: 3 },
};
const BN = '০১২৩৪৫৬৭৮৯';
const bnNum = (n) => String(n).replace(/\d/g, (d) => BN[d]);

/**
 * "ওজন × ডোজ" for a child's syrup: Napa Syrup (120 mg/5 ml), 15 kg × 15 mg = 225 mg → 9.4 ml → "৯ ml".
 * Rounds DOWN to the nearest 0.5 ml (never above the label dose). Returns null for non-syrups / unknown generics.
 */
export function childSyrupDose(med, weightKg) {
    const rule = CHILD_SYRUP[(med?.generic || '').split('+')[0].trim()];
    const m = String(med?.strength || '').match(/([\d.]+)\s*mg\s*\/\s*([\d.]+)\s*ml/i);
    const w = Number(weightKg);
    if (!rule || !m || !/Syrup|Suspension|Drop/i.test(med?.form || '') || !(w > 0)) return null;
    const mgPerMl = Number(m[1]) / Number(m[2]);
    const ml = Math.floor(((w * rule.perKg) / mgPerMl) * 2) / 2;
    if (ml <= 0) return null;
    return { ml, mg: Math.round(ml * mgPerMl), times: rule.times, text: `${med.brand}: ওজন ${bnNum(w)} কেজি → প্রতিবার ${bnNum(ml)} ml (${bnNum(Math.round(ml * mgPerMl))} mg), ${rule.times}। ২৪ ঘণ্টায় ${bnNum(rule.maxDoses)} বারের বেশি নয়।` };
}

/** Counselling line for one medicine; children's syrups use the child's weight when known. */
export const counselFor = (med, patient) => (patient?.age < 12 && childSyrupDose(med, patient?.weight)?.text) || COUNSEL[med?.id];

/**
 * OTC options (non-Rx only), allergy removed. Order = need → generic → safety → stock (never "because in stock").
 * Returns [{ med, why }]. Patient mode never gets medicine names → [].
 */
export function suggestOtc(c, p, medicines, mode = 'pharmacy') {
    if (mode === 'patient') return [];
    const keys = c.complaints?.length ? c.complaints : detectComplaints(c.complaint);
    const a = c.answers || {};
    const has = (k) => keys.includes(k);
    const want = [];
    const add = (id, why) => !want.some((w) => w.id === id) && want.push({ id, why });
    const child = p.age < 12;
    if (has('fever') || parseFloat(a.temp) >= 99.5) add(child ? 12 : 1, 'জ্বর কমাতে — Paracetamol');
    if (has('fever') || has('diarrhea')) add(13, has('diarrhea') ? 'পানিশূন্যতা ঠেকাতে — ORS' : 'জ্বরে পানির ঘাটতি পূরণ — ORS');
    if (has('pain') || has('headache')) add(child ? 12 : 2, 'ব্যথা — Paracetamol');
    if (has('allergy') && !child) add(6, 'হাঁচি/চুলকানি — Fexofenadine');
    if (has('acidity')) {
        add(3, 'অম্বল — Omeprazole');
        add(4, 'বিকল্প — Esomeprazole');
    }
    if (!want.length) add(11, 'সাধারণ সহায়তা — Vitamin C');
    const allergy = `${a.allergy || ''} ${(p.allergies || []).join(' ')}`.toLowerCase().trim();
    return want
        .map((w) => ({ med: medicines.find((m) => m.id === w.id), why: w.why }))
        .filter((x) => x.med && !x.med.rx && !(allergy && allergy.includes(x.med.generic.toLowerCase().split(' ')[0])));
}

/** Next consult time for a doctor (now + 10 min if available, else the published next slot). */
export function slotIso(d) {
    const t = new Date();
    if (d.availableNow) {
        t.setMinutes(t.getMinutes() + 10);
        return t.toISOString();
    }
    const m = String(d.nextAvailable || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (m) {
        let h = Number(m[1]) % 12;
        if (/PM/i.test(m[3])) h += 12;
        t.setHours(h, Number(m[2]), 0, 0);
        if (/Tomorrow|আগামীকাল/i.test(d.nextAvailable) || t < new Date()) t.setDate(t.getDate() + 1);
    } else t.setHours(t.getHours() + 20);
    return t.toISOString();
}

const HEAD = {
    patient: 'AI সহায়তা (রোগীর অ্যাপ, নিয়মে যাচাই করা):',
    pharmacy: 'AI সহায়তা (নিয়মে যাচাই করা):',
    provider: 'AI সহায়তা (পল্লী চিকিৎসক, নিয়মে যাচাই করা):',
    doctor: 'AI কো-পাইলট সারাংশ:',
};

/** Plain AI-style summary (deterministic in the prototype). Never a diagnosis, never a medicine name. */
export function aiSummaryOf({ p, complaints, text, a, result, aiOff, mode = 'pharmacy' }) {
    if (result.urgency === 'red') return `নিয়ম আগে চলেছে: ${result.reasons.join(', ')} = জরুরি। কোনো ওষুধ নয়। AI ব্যবহার হয়নি।`;
    const yes = QUESTIONS.filter((q) => a[q.key] === 'yes' && q.type !== 'text').map((q) => q.short);
    const no = QUESTIONS.filter((q) => (q.inverse ? a[q.key] === 'yes' : a[q.key] === 'no') && q.red).map((q) => q.short);
    const head = aiOff ? 'শুধু নিয়ম (AI পাওয়া যায়নি):' : HEAD[mode] || HEAD.pharmacy;
    const lv = mode === 'patient' ? PATIENT_LEVEL[levelFor(mode, result.urgency)] : LEVEL[result.urgency];
    return `${head} ` + [
        `${p.age} বছর ${p.sex === 'F' ? 'মহিলা' : 'পুরুষ'}, ${complaintLabel(complaints) || text}`,
        a.duration !== undefined && a.duration !== '' ? `${a.duration} দিন` : null,
        a.temp && a.temp !== 'unmeasured' ? `তাপমাত্রা ${a.temp}°F` : null,
        yes.length ? `আছে: ${yes.join(', ')}` : null,
        no.length ? `নেই: ${no.join(', ')}` : null,
        `ফলাফল: ${lv.bn} — ${result.reasons.join(', ')}।`,
    ]
        .filter(Boolean)
        .join(' · ');
}

/**
 * Everything a portal needs from one answer set, filtered by `mode`.
 * `c` = { complaints, complaint|text, answers }. Returns the level, reasons, why, advice, danger signs, specialty route,
 * OTC options (pharmacy only), information completeness and the AI summary.
 */
export function assess({ mode = 'pharmacy', p, complaints = [], text = '', a = {}, medicines = [], aiOff = false }) {
    const t = triage(a, p, complaints);
    // Patient mode never repeats medicine names back — even the patient's own list becomes a plain instruction.
    const r = mode === 'patient' ? { ...t, reasons: t.reasons.map((x) => (x.startsWith('চলমান ওষুধ:') ? 'এখন অন্য ওষুধ চলছে — নতুন কোনো ওষুধের আগে ফার্মাসিস্টকে বলুন' : x)), review: t.review.map((x) => (x.startsWith('চলমান ওষুধ:') ? 'অন্য ওষুধ চলছে' : x)) } : t;
    const comp = completeness(complaints, p, a);
    return {
        ...r,
        mode,
        level: levelFor(mode, r.urgency),
        why: whyFor(mode, r.urgency),
        advice: r.urgency === 'red' ? [] : adviceFor(complaints),
        danger: dangerSigns(complaints, p),
        specialty: r.urgency === 'red' ? null : suggestSpecialty(p, complaints, a, text),
        otc: mode === 'pharmacy' && ['green', 'review'].includes(r.urgency) ? suggestOtc({ complaints, answers: a }, p, medicines, mode) : [],
        completeness: comp,
        summary: aiSummaryOf({ p, complaints, text, a, result: mode === 'patient' ? t : r, aiOff, mode }),
    };
}

/**
 * Doctor copilot for a Care Case that arrived with answers (from the patient app, the counter or a provider):
 * re-runs the same rules on the saved answers so the doctor sees what was asked, what is missing and why it was routed.
 */
export function copilot(c, p) {
    if (!c || !p) return null;
    const complaints = c.complaints?.length ? c.complaints.filter((k) => COMPLAINTS.some((x) => x.key === k)) : detectComplaints(c.complaint);
    const a = c.answers || {};
    const r = triage(a, p, complaints);
    const comp = completeness(complaints, p, a);
    const asked = QUESTIONS.filter((q) => a[q.key] !== undefined && q.type !== 'chronic').map((q) => `${q.short}: ${a[q.key] === 'yes' ? 'হ্যাঁ' : a[q.key] === 'no' ? 'না' : a[q.key] === '' ? 'নেই' : a[q.key]}`);
    // Older / provider cases may carry only a level and free text — then the case's own level stands until questions are answered.
    const hasAnswers = Object.keys(a).length > 0;
    return {
        level: hasAnswers ? r.urgency : c.urgency || r.urgency,
        reasons: hasAnswers ? r.reasons : c.reasons || (c.urgency ? [`কেসে লেখা স্তর: ${LEVEL[c.urgency]?.bn || c.urgency} — প্রশ্নের উত্তর এখনো নেই`] : r.reasons),
        red: r.red,
        review: r.review,
        missing: comp.missing,
        pct: comp.pct,
        asked,
        from: c.openedBy === 'patient-ai' ? 'রোগীর অ্যাপের AI চেক' : /^p\d/.test(c.openedBy || '') ? 'পল্লী চিকিৎসক' : 'ফার্মেসি কাউন্টার',
        summary: c.aiSummary || aiSummaryOf({ p, complaints, text: c.complaint, a, result: r, mode: 'doctor' }),
    };
}

/** Provider mode: recommendation lines (not an Rx) + the specialist route. */
export function providerAdvice(c, p) {
    const k = copilot(c, p);
    if (!k) return null;
    const complaints = c.complaints?.length ? c.complaints : detectComplaints(c.complaint);
    return {
        ...k,
        why: whyFor('provider', k.level),
        route: k.level === 'red' ? null : suggestSpecialty(p, complaints, c.answers || {}),
        advice: k.level === 'red' ? [] : adviceFor(complaints),
        danger: dangerSigns(complaints, p),
    };
}
