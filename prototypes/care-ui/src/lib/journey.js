// চলমান চিকিৎসা (long-term follow-up: pregnancy, diabetes, BP, 2–4 month treatments) — the ONE rule file.
//   • JOURNEY_TYPES: what the doctor picks when starting (each with its own check-in questions)
//   • CHECKIN_Q: the questions the app asks the patient by itself every N days — rules, no AI model cost
//   • rateCheckin(): green / amber / red from the answers (red = "এখনই হাসপাতালে", the doctor sees it on top)
//   • pregnancyWeek(): week + expected date from the LMP (the doctor gives only the LMP)
//   • autoReply(): the AI helper's first answer to a patient message — ONLY from the patient's own file (next checkup,
//     medicine times), danger words → hospital now, outside reply hours → when the doctor answers. Never medical advice.
// The chat itself is the booking thread store (cs_threads, key = journey id) — one conversation system for the app.
import { RATE } from './vitals';
import { lx } from './format';

const bn = (x) => String(x).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

// `specs`: the doctor's departments this ready type comes FIRST for (order only — every doctor can still pick it
// under "আরও"; a rural provider or a medicine doctor may follow a pregnancy too). Empty = everyone's first list.
// `bn` stays Bangla (it is written into chat / SMS text by mock/slices/journey.js); `en` = English; `label` = the one
// to SHOW (follows the app language).
const jt = (bn, en, rest) => ({ bn, en, get label() { return lx(bn, en); }, ...rest });
export const JOURNEY_TYPES = {
    general: jt('সাধারণ ফলো-আপ', 'General follow-up', { icon: '🩺', every: 7, specs: [] }),
    pregnancy: jt('গর্ভকালীন', 'Pregnancy', { icon: '🤰', every: 7, specs: ['Gynecology'] }),
    diabetes: jt('ডায়াবেটিস', 'Diabetes', { icon: '🩸', every: 7, specs: ['Medicine', 'General Physician', 'Diabetes', 'Endocrinology'] }),
    bp: jt('প্রেশার (BP)', 'Blood pressure (BP)', { icon: '❤️', every: 7, specs: ['Medicine', 'General Physician', 'Cardiology', 'Diabetes'] }),
};

/**
 * Name + icon of a journey for SCREENS (a ready type, or the doctor's own type copied onto the journey when it started).
 * `bn` / `label` here follow the app language (typeOf is display-only; saved text uses JOURNEY_TYPES[k].bn). The doctor's
 * own type name is what they typed — never translated.
 */
export const typeOf = (j) => {
    if (j?.typeName) return { bn: j.typeName, en: j.typeName, label: j.typeName, icon: j.icon || '📋' };
    const t = JOURNEY_TYPES[j?.type] || JOURNEY_TYPES.general;
    return { ...t, bn: t.label, label: t.label };
};

// level: 1 = ডাক্তার দেখবেন (amber), 2 = এখনই হাসপাতাল (red). `on` = which answer raises it.
const FEEL = { k: 'feel', q: 'আজ কেমন আছেন?', type: 'choice', opts: [['good', 'ভালো'], ['same', 'আগের মতো'], ['bad', 'খারাপ']], flag: { bad: 1 } };
const MEDS = { k: 'meds', q: 'ওষুধ নিয়মিত খাচ্ছেন?', type: 'yesno', flag: { no: 1 }, why: 'ওষুধ নিয়মিত খাচ্ছেন না' };
const NEWP = { k: 'newp', q: 'নতুন কোনো সমস্যা হয়েছে?', type: 'yesno', flag: { yes: 1 }, why: 'নতুন সমস্যা' };

export const CHECKIN_Q = {
    general: [FEEL, MEDS, NEWP],
    pregnancy: [
        FEEL,
        { k: 'vomit', q: 'বমি বা বমি ভাব খুব বেশি?', type: 'yesno', flag: { yes: 1 }, why: 'বমি বেশি' },
        { k: 'bleed', q: 'রক্ত যাচ্ছে বা পানি ভাঙছে?', type: 'yesno', flag: { yes: 2 }, why: 'রক্ত / পানি ভাঙা' },
        { k: 'headache', q: 'খুব মাথাব্যথা বা চোখে ঝাপসা দেখছেন?', type: 'yesno', flag: { yes: 2 }, why: 'খুব মাথাব্যথা / ঝাপসা দেখা' },
        { k: 'swell', q: 'হাত, পা বা মুখ হঠাৎ ফুলে গেছে?', type: 'yesno', flag: { yes: 1 }, why: 'হঠাৎ ফোলা' },
        { k: 'move', q: 'বাচ্চার নড়াচড়া আগের চেয়ে কম?', type: 'yesno', flag: { yes: 2 }, why: 'বাচ্চার নড়াচড়া কম', fromWeek: 20 },
        { k: 'bp', q: 'প্রেশার মেপেছেন? (জানা থাকলে লিখুন)', type: 'bp', optional: true },
    ],
    diabetes: [
        FEEL,
        { k: 'sugar', q: 'আজ সুগার কত? (জানা থাকলে)', type: 'sugar', optional: true },
        { k: 'low', q: 'হাত কাঁপা, ঘাম, মাথা ঘোরা হয়েছে?', type: 'yesno', flag: { yes: 2 }, why: 'সুগার কমে যাওয়ার লক্ষণ' },
        { k: 'foot', q: 'পায়ে ঘা বা কাটা আছে?', type: 'yesno', flag: { yes: 1 }, why: 'পায়ে ঘা' },
        MEDS,
    ],
    bp: [
        FEEL,
        { k: 'bp', q: 'আজ প্রেশার কত? (জানা থাকলে)', type: 'bp', optional: true },
        { k: 'chest', q: 'বুকে ব্যথা বা শ্বাসকষ্ট?', type: 'yesno', flag: { yes: 2 }, why: 'বুকে ব্যথা / শ্বাসকষ্ট' },
        { k: 'headache', q: 'খুব মাথাব্যথা বা মাথা ঘোরা?', type: 'yesno', flag: { yes: 1 }, why: 'মাথাব্যথা / মাথা ঘোরা' },
        MEDS,
    ],
};

/**
 * Ready questions a doctor picks from when making their own type ("কিডনি ফলো-আপ", "অপারেশনের পরে" …) — one tap each,
 * the colour rule comes with it. Plus "নিজের প্রশ্ন" (yes / no; the doctor says if "হ্যাঁ" is হলুদ or লাল).
 */
export const QUESTION_BANK = [
    FEEL,
    MEDS,
    NEWP,
    { k: 'fever', q: 'জ্বর আছে?', type: 'yesno', flag: { yes: 1 }, why: 'জ্বর' },
    { k: 'pain', q: 'ব্যথা কতটা?', type: 'choice', opts: [['none', 'নেই'], ['some', 'একটু'], ['much', 'অনেক']], flag: { much: 1 }, why: 'ব্যথা অনেক' },
    { k: 'breath', q: 'শ্বাসকষ্ট হচ্ছে?', type: 'yesno', flag: { yes: 2 }, why: 'শ্বাসকষ্ট' },
    { k: 'wound', q: 'সেলাই / কাটার জায়গা লাল, ফোলা বা পুঁজ?', type: 'yesno', flag: { yes: 1 }, why: 'ঘা লাল / পুঁজ' },
    { k: 'urine', q: 'প্রস্রাব কম হচ্ছে?', type: 'yesno', flag: { yes: 1 }, why: 'প্রস্রাব কম' },
    { k: 'swell', q: 'হাত, পা বা মুখ ফুলে গেছে?', type: 'yesno', flag: { yes: 1 }, why: 'ফোলা' },
    { k: 'vomit', q: 'বমি বা পাতলা পায়খানা?', type: 'yesno', flag: { yes: 1 }, why: 'বমি / পাতলা পায়খানা' },
    { k: 'chest', q: 'বুকে ব্যথা?', type: 'yesno', flag: { yes: 2 }, why: 'বুকে ব্যথা' },
    { k: 'bp', q: 'প্রেশার কত? (জানা থাকলে)', type: 'bp', optional: true },
    { k: 'sugar', q: 'সুগার কত? (জানা থাকলে)', type: 'sugar', optional: true },
];

/** The questions of THIS journey: its own copy (doctor's type), else the ready type's. */
export const qsOf = (j) => j?.qs || CHECKIN_Q[j?.type] || CHECKIN_Q.general;

/** Start list order for a doctor: own types → ready types of their departments → সাধারণ → the rest ("আরও"). */
export function startTypes(doctor, ownTypes = []) {
    const specs = doctor?.specialties?.length ? doctor.specialties : [doctor?.specialty].filter(Boolean);
    const ready = Object.entries(JOURNEY_TYPES).map(([k, t]) => ({ k, ...t, bn: t.label })); // display list: bn = shown name
    const mine = ready.filter((t) => t.k !== 'general' && t.specs.some((x) => specs.includes(x)));
    return {
        own: ownTypes,
        first: [...mine, ready.find((t) => t.k === 'general')],
        more: ready.filter((t) => t.k !== 'general' && !mine.includes(t)),
    };
}

const DAY = 864e5;
/** Week of pregnancy + expected date (LMP + 280 days). null without an LMP. */
export function pregnancyWeek(lmp, now = Date.now()) {
    if (!lmp) return null;
    const start = new Date(lmp).getTime();
    const days = Math.max(0, Math.floor((now - start) / DAY));
    return { week: Math.floor(days / 7), day: days % 7, edd: new Date(start + 280 * DAY).toISOString(), left: Math.round((start + 280 * DAY - now) / DAY) };
}

/** The questions for this journey today (week-based ones only when they apply). */
export function questionsFor(j, now = Date.now()) {
    const w = pregnancyWeek(j.lmp, now)?.week ?? 0;
    return qsOf(j).filter((q) => !j.off?.includes(q.k) && (!q.fromWeek || w >= q.fromWeek));
}

/** Answers → { level 0|1|2, why: [..] }. Readings use the same thresholds as everywhere else (lib/vitals RATE). */
export function rateCheckin(j, answers = {}) {
    let level = 0;
    const why = [];
    for (const q of qsOf(j)) {
        const a = answers[q.k];
        if (a == null || a === '') continue;
        let l = 0;
        if (q.type === 'bp' && a.sys && a.dia) {
            const r = RATE.bp?.(a);
            l = r?.n >= 3 ? 2 : r?.n >= 2 ? 1 : 0;
            if (l) why.push(`প্রেশার ${bn(a.sys)}/${bn(a.dia)}`);
        } else if (q.type === 'sugar' && a.v) {
            const r = RATE.sugar?.(a);
            l = r?.n >= 3 ? 2 : r?.n >= 2 ? 1 : 0;
            if (l) why.push(`সুগার ${bn(a.v)}`);
        } else {
            l = q.flag?.[a] || 0;
            if (l) why.push(q.why || (q.k === 'feel' ? 'শরীর খারাপ' : q.q));
        }
        level = Math.max(level, l);
    }
    return { level, why };
}

// Display only — each index is a getter, so LEVEL_BN[level] follows the app language.
const LEVEL_TX = [['ভালো আছেন', 'Doing well'], ['ডাক্তার দেখবেন', 'Doctor will review'], ['জরুরি — হাসপাতাল', 'Urgent — hospital']];
export const LEVEL_BN = LEVEL_TX.reduce((arr, [bn, en], i) => Object.defineProperty(arr, i, { get: () => lx(bn, en), enumerable: true }), []);

// Words that must never wait for a reply (pregnancy + general emergencies).
const DANGER = /রক্ত|ব্লিড|পানি ভাঙ|অজ্ঞান|খিঁচুনি|শ্বাস.*কষ্ট|শ্বাস নিতে|বুকে ব্যথা|নড়াচড়া (কম|নেই|করছে না)|খুব ব্যথা|ঝাপসা|bleed|faint/i;

/**
 * The AI helper's first answer (rules only — the patient's own file, no model call).
 * Returns { text, urgent } or null (then nothing is sent; the doctor answers).
 */
export function autoReply({ text, journey, doctor, nextVisit, meds = [], now = new Date() }) {
    if (!journey?.ai?.answer) return null;
    const t = String(text || '');
    if (DANGER.test(t))
        return { urgent: true, text: 'এটা জরুরি হতে পারে — অপেক্ষা না করে এখনই কাছের হাসপাতালে যান (দরকারে ৯৯৯)। ডাক্তারকে লাল চিহ্ন দিয়ে জানানো হলো।' };
    if (/কবে|তারিখ|চেকআপ|দেখাতে আসব|আসব কবে/.test(t) && nextVisit) return { text: `আপনার খাতা অনুযায়ী পরের চেকআপ ${nextVisit}। বদলাতে চাইলে "সিরিয়াল" থেকে নিন।` };
    if (/ওষুধ|ঔষধ|কখন খাব|খাবো কখন|ডোজ/.test(t) && meds.length) return { text: `শেষ প্রেসক্রিপশনে: ${meds.slice(0, 4).join(' · ')}। ওষুধ বদলানো শুধু ডাক্তার করবেন।` };
    const hours = doctor?.replyHours;
    if (hours) return { text: `ডাক্তার সাধারণত ${hours} উত্তর দেন — আপনার মেসেজ পৌঁছেছে। জরুরি হলে হাসপাতালে যান।` };
    return null;
}
