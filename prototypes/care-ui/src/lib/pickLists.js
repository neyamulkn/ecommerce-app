// One registry for every dropdown / chip list on the site (owner 2026-11-18: "whole site a … sob admin thake add edit
// option … pattern korio jate onno sob gula same vabe manage kora jai"). Today: the prescription pad. Next areas (pharmacy
// POS reasons, patient symptoms, supplier return reasons …) add a LIST_AREAS row + their PICK_LISTS rows — the Admin page
// (Admin → ড্রপডাউন লিস্ট), the store actions and `pickListOf` work unchanged.
//
// How a list is built for one person:  Admin's list (or the defaults)  +  what THIS person added (kept by their id).
// What someone adds is theirs at once; Admin sees every addition with who added it, and "সবার জন্য চালু" puts it on
// everyone's list. "বাদ" only stops it going global — the person keeps their own copy (never take away their words).
//
// type: text (any words) · number (a positive number: days, ml…) · pattern (a dose like 1+0+1, ½+0+½)
// required: values the code needs — Admin cannot remove them (e.g. "প্রতিদিন" = every 1 day).
//
// Real build: `pick_list_items` (list_key, value, sort, active, updated_by) · `user_pick_items` (user_id, list_key, value,
// created_at) · `pick_item_decisions` (list_key, value, decision added|rejected, decided_by, decided_at).

import { shopIdOf, shopOf } from './shop';
import { SPECIALTY_BN } from './careEngine';

export const LIST_AREAS = {
    // one area = one page of the app = one tab in Admin → সেটিংস → ড্রপডাউন লিস্ট; groups split a page into small parts
    rx: { bn: 'প্রেসক্রিপশন', en: 'Prescription', who: 'ডাক্তার' },
    pos: { bn: 'POS (বিক্রি)', en: 'POS', who: 'ফার্মেসি' },
    doctor: { bn: 'ডাক্তার', en: 'Doctor', who: 'ডাক্তার' },
    profile: { bn: 'প্রোফাইল — সার্ভিস', en: 'Profile services', who: 'ফার্মেসি, সাপ্লায়ার, ডাক্তার' },
};

const RX = 'rx';
export const PICK_LISTS = {
    // the words a doctor writes
    'rx.cc': { area: RX, bn: 'অভিযোগ (C/C)', hint: 'রোগী যা বলেন — জ্বর, কাশি…', type: 'text', defaults: ['জ্বর', 'কাশি', 'মাথাব্যথা', 'গলা ব্যথা', 'পেটে ব্যথা', 'বমি', 'পাতলা পায়খানা', 'শ্বাসকষ্ট', 'বুকে ব্যথা', 'দুর্বলতা', 'চুলকানি', 'কোমর ব্যথা', 'মাথা ঘোরা', 'হাঁচি, সর্দি'] },
    'rx.dx': { area: RX, bn: 'রোগনির্ণয় (Dx)', hint: 'Viral fever, URTI…', type: 'text', defaults: ['Viral fever', 'URTI', 'Acute gastritis', 'Hypertension', 'Type 2 DM', 'Migraine', 'Allergic rhinitis', 'UTI', 'Acute diarrhoea', 'Dyspepsia'] },
    'rx.tests': { area: RX, bn: 'টেস্ট (Ix)', hint: 'CBC, RBS…', type: 'text', defaults: ['CBC', 'Dengue NS1', 'Urine R/E', 'RBS', 'HbA1c', 'S. Creatinine', 'Lipid profile', 'Chest X-ray', 'ECG', 'Widal', 'USG W/A'] },
    'rx.advice': { area: RX, bn: 'উপদেশ', hint: 'প্রচুর পানি পান করুন…', type: 'text', defaults: ['প্রচুর পানি পান করুন', 'বিশ্রাম নিন', 'তেল-মশলা কম খাবেন', 'লবণ কম খাবেন', 'প্রতিদিন ৩০ মিনিট হাঁটবেন', 'মিষ্টি এড়িয়ে চলুন', 'ধুলো-ধোঁয়া থেকে দূরে থাকুন'] },
    'rx.when': { area: RX, bn: 'কখন (অন্য)', hint: 'খাবারের পরে, ব্যথা হলে…', type: 'text', defaults: ['খাবারের পরে', 'খাবারের আগে', 'খাবারের সাথে', 'খালি পেটে', 'রাতে শোয়ার আগে', 'সকালে', 'বমির পরে', 'প্রয়োজনে', 'ব্যথা হলে', 'জ্বর ১০০°F-এর বেশি হলে', 'বমি হলে', 'পাতলা পায়খানার পরে', 'কাশি বেশি হলে', 'ঘুম না এলে', 'শ্বাসকষ্ট হলে'] },
    'rx.dentalProc': { area: RX, bn: 'দাঁতের চিকিৎসা', hint: 'দন্ত চিকিৎসকের প্যাডে — স্কেলিং, RCT…', type: 'text', defaults: ['স্কেলিং ও পলিশ', 'ফিলিং', 'রুট ক্যানাল (RCT)', 'দাঁত তোলা', 'ক্যাপ / ক্রাউন', 'এক্স-রে (IOPA)', 'ফ্লুরাইড', 'ড্রেসিং', 'ব্রেস পরামর্শ', 'নকল দাঁত (ডেঞ্চার)'] },
    'rx.dentalAdvice': { area: RX, bn: 'দাঁতের চিকিৎসার পরের উপদেশ', hint: 'দন্ত চিকিৎসকের প্যাডে এক চাপে উপদেশে বসে', type: 'text', defaults: ['দাঁত তোলার পর ২৪ ঘণ্টা থুথু ফেলবেন না, গরম খাবার-পানীয় খাবেন না', 'তুলা ৩০–৪৫ মিনিট কামড়ে রাখুন', 'আজ নরম ও ঠান্ডা খাবার খাবেন', 'কাল থেকে কুসুম গরম লবণ-পানিতে দিনে ৩–৪ বার কুলি করুন', 'চিকিৎসা চলাকালীন ওই দিকে শক্ত কিছু চিবাবেন না', 'দিনে ২ বার ব্রাশ করুন, রাতে ব্রাশ করে ঘুমাবেন', 'ধূমপান ও পান-জর্দা বন্ধ রাখুন', 'রক্ত বন্ধ না হলে বা মুখ ফুলে গেলে সাথে সাথে আসবেন'] },
    'rx.route': { area: RX, bn: 'কীভাবে নেবেন', hint: 'মুখে, চোখে…', type: 'text', defaults: ['Oral', 'Topical', 'Inhalation', 'IV', 'IM', 'Rectal', 'Eye/Ear drop', 'মুখে', 'চামড়ায় লাগাবেন', 'চোখে', 'কানে', 'নাকে', 'জিভের নিচে', 'ইনহেলার / নেবুলাইজার'] },
};

// POS (owner 2026-11-18 "POS aano"). Reasons with their own logic (return reasons → stock back or not) stay in code.
Object.assign(PICK_LISTS, {
    'pos.noRx': { area: 'pos', bn: 'প্রেসক্রিপশন ছাড়া দেওয়ার কারণ', hint: 'রেজিস্টারে কারণ আর বিক্রেতার নাম লেখা থাকে; নিয়ন্ত্রিত ওষুধে কখনো নয়', type: 'text', defaults: ['প্রেসক্রিপশন আনেননি', 'নিয়মিত খান — আগের প্রেসক্রিপশন', 'ডাক্তার ফোনে বলেছেন', 'জরুরি — পরে দেখাবেন'] },
    'pos.void': { area: 'pos', bn: 'বিল বাতিলের কারণ', hint: 'বাতিলে কারণ লিখতেই হয় — এগুলো এক চাপে', type: 'text', defaults: ['ভুল কাস্টমার', 'ভুল আইটেম/পরিমাণ', 'কাস্টমার নেয়নি', 'ডুপ্লিকেট ইনভয়েস', 'দামের ভুল'] },
});

// Doctor (owner 2026-11-19): the department list at signup / profile / search — Admin adds or removes; the first 8 show
// first in the picker. Values are the Bangla names; known ones map back to the routing keys (careEngine SPECIALTY_BN).
Object.assign(PICK_LISTS, {
    'doc.dept': { area: 'doctor', bn: 'ডাক্তারের বিভাগ', hint: 'সাইন-আপ আর প্রোফাইলে চিপ — প্রথম ৮টা আগে দেখায়; ডাক্তার সর্বোচ্চ ৩টা নেন', type: 'text', defaults: Object.values(SPECIALTY_BN) },
});

/**
 * Fixed lists — the same everywhere, nobody needs to add to them (owner 2026-11-18: "jeh gula fix … add/edit opiton
 * dorkar nai static thakle hobe just lang wise"). No Admin card, no "own" additions; a one-off value is still typed on
 * the spot ("+ আরও" → প্রতি [৩] দিনে, [২১] দিন, ছাড় "অন্য"). Labels follow the app's language via pickLabel / L().
 */
export const STATIC_LISTS = {
    'rx.pattern': { area: RX, bn: 'ডোজ (সকাল+দুপুর+রাত)', hint: '১+০+১, ১+১+০ — "দরকারে" সবসময় থাকে', type: 'pattern', defaults: ['1+0+0', '0+0+1', '1+0+1', '1+1+1', '0+1+0', '1+1+0', '0+1+1', '1+1+1+1'] },
    'rx.doseTab': { area: RX, bn: 'একবারে কত (ট্যাবলেট)', hint: '০.৫ = আধা', type: 'number', unit: 'টা', defaults: [0.5, 1, 2] },
    'rx.doseMl': { area: RX, bn: 'একবারে কত (সিরাপ ml)', hint: '২.৫, ৫, ১০', type: 'number', unit: 'ml', defaults: [2.5, 5, 10] },
    'rx.food': { area: RX, bn: 'খাবারের আগে / পরে', hint: 'চিপ হিসেবে আসে', type: 'text', defaults: ['খাবারের আগে', 'খাবারের পরে'] },
    'rx.every': { area: RX, bn: 'কত দিন পরপর', hint: '১ = প্রতিদিন, ৭ = সপ্তাহে ১ দিন', type: 'number', unit: 'দিন পরপর', defaults: [1, 2, 7, 10, 15, 30], required: [1] },
    'rx.days': { area: RX, bn: 'কত দিন', hint: 'প্রতিদিনের ওষুধ', type: 'number', unit: 'দিন', defaults: [3, 5, 7, 10, 14, 30, 60, 90] },
    'rx.weeks': { area: RX, bn: 'কত দিন (সাপ্তাহিক ওষুধ)', hint: 'দিনে লিখুন — ২৮ = ৪ সপ্তাহ', type: 'number', unit: 'দিন', defaults: [28, 56, 84, 180] },
    'pos.quickQty': { area: 'pos', bn: 'এক চাপে পরিমাণ', hint: 'ওষুধ যোগ করার সময় ১ / ২ / ৫ …', type: 'number', unit: 'টা', max: 1000, defaults: [1, 2, 3, 5, 10] },
    'pos.quickDisc': { area: 'pos', bn: 'এক চাপে ছাড় (%)', hint: 'যার যত সীমা তার বেশি হলে ম্যানেজারের PIN লাগে — এটা শুধু বাটন', type: 'number', unit: '%', max: 100, defaults: [5, 10, 15] },
};

export const listsOfArea = (area) => Object.entries(PICK_LISTS).filter(([, d]) => d.area === area).map(([key, d]) => ({ key, ...d }));

const BN_D = '০১২৩৪৫৬৭৮৯';
const enDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => BN_D.indexOf(d));

/** Clean one value for a list, or null when it does not fit (a pattern must look like 1+0+1; a number must be > 0). */
export function normalizePick(key, raw) {
    const def = PICK_LISTS[key];
    if (!def) return null;
    if (def.type === 'number') {
        const n = Number(enDigits(raw).replace(/[^\d.]/g, ''));
        return n > 0 && n <= (def.max || 3650) ? n : null;
    }
    if (def.type === 'pattern') {
        const p = enDigits(raw).replace(/\s+/g, '').replace(/[-–]/g, '+').replace(/1\/2|0?\.5/g, '½');
        return /^(\d|½)(\+(\d|½)){2,3}$/.test(p) && /[1-9½]/.test(p) ? p : null;
    }
    const t = String(raw ?? '').replace(/\s+/g, ' ').trim();
    return t && t.length <= 80 ? t : null;
}

/** Admin's list for a key (saved, else the defaults; old prototype saves of the Rx lists still count). */
export function adminListOf(st, key) {
    const legacy = key.startsWith('rx.') ? st.rx_lists?.[key.slice(3)] : null;
    return st.pick_lists?.[key] || legacy || PICK_LISTS[key]?.defaults || [];
}

/** What one person added to a list (by their id). */
export function ownListOf(st, key, userId) {
    if (!userId) return [];
    const legacy = key.startsWith('rx.') ? st.doc_rxCustom?.[userId]?.[key.slice(3)] : null;
    return st.pick_custom?.[userId]?.[key] || legacy || [];
}

/** The list one person sees: Admin's + their own (no duplicates; numbers in order). */
export function pickListOf(st, key, userId) {
    if (STATIC_LISTS[key]) return STATIC_LISTS[key].defaults; // fixed — same for everyone
    const all = [...new Set([...adminListOf(st, key), ...ownListOf(st, key, userId)])];
    return PICK_LISTS[key]?.type === 'number' ? all.map(Number).sort((a, b) => a - b) : all;
}

/**
 * Admin's review list: every value people added that is not on Admin's list yet, with who added it (ids) —
 * status pending | rejected (added ones are simply on Admin's list now). Most-added first.
 */
export function customsOf(st, area) {
    const rows = new Map();
    const users = { ...(st.doc_rxCustom || {}) };
    Object.entries(st.pick_custom || {}).forEach(([u, lists]) => (users[u] = { ...(users[u] || {}), ...lists }));
    Object.entries(users).forEach(([userId, lists]) =>
        Object.entries(lists || {}).forEach(([k, values]) => {
            const key = PICK_LISTS[k] ? k : `rx.${k}`; // old saves used "cc", "when"…
            const def = PICK_LISTS[key];
            if (!def || (area && def.area !== area)) return;
            const admin = adminListOf(st, key);
            (values || []).forEach((v) => {
                if (admin.includes(v)) return;
                const id = `${key}|${v}`;
                const row = rows.get(id) || { id, key, value: v, users: [], status: st.pick_decisions?.[key]?.[v] || 'pending' };
                if (!row.users.includes(userId)) row.users.push(userId);
                rows.set(id, row);
            });
        })
    );
    return [...rows.values()].sort((a, b) => (a.status === b.status ? b.users.length - a.users.length : a.status === 'pending' ? -1 : 1));
}

/** Who a user id is, for Admin (doctors today; other portals' people when their lists arrive). */
export function pickUserName(st, id) {
    if (id === shopIdOf(st)) return shopOf(st).name; // this demo's own shop
    return (st.doctors || []).find((d) => d.id === id)?.name || (st.pharmacies || []).find((p) => p.id === id)?.name || id;
}

/** How a value reads on a chip / in Admin. */
export function pickLabel(key, v) {
    const def = PICK_LISTS[key] || STATIC_LISTS[key];
    const bn = (x) => String(x).replace(/\d/g, (d) => BN_D[d]);
    if (!def) return String(v);
    if (key === 'rx.every') return Number(v) === 1 ? 'প্রতিদিন' : { 2: 'একদিন পরপর', 7: 'সপ্তাহে ১ দিন', 30: 'মাসে ১ দিন' }[v] || `${bn(v)} দিনে ১ দিন`;
    if (key === 'rx.weeks') return Number(v) === 180 ? '৬ মাস' : Number(v) % 7 === 0 ? `${bn(v / 7)} সপ্তাহ` : `${bn(v)} দিন`;
    if (key === 'rx.doseTab') return Number(v) === 0.5 ? '½ করে' : `${bn(v)}টা করে`;
    if (def.type === 'number') return ['%', 'টা'].includes(def.unit) ? `${bn(v)}${def.unit}` : `${bn(v)} ${def.unit}`;
    if (def.type === 'pattern') return bn(v);
    return String(v);
}

// Profile services (owner 2026-11-25: "কারা কী সার্ভিস দেয় / কী পাওয়া যায়") — what a shop / supplier offers, shown on its
// profile and used as a filter on the find pages. Things the app already knows (delivery, doctors, same-day…) are not here:
// lib/profile.js adds them by itself.
Object.assign(PICK_LISTS, {
    'profile.pharmacyServices': {
        area: 'profile',
        bn: 'ফার্মেসির সার্ভিস',
        hint: 'দোকানের প্রোফাইলে চিপ — রোগী এগুলো দিয়ে দোকান খোঁজে',
        type: 'text',
        defaults: ['প্রেশার মাপা', 'সুগার মাপা', 'ওজন মাপা', 'ইনজেকশন দেওয়া', 'নেবুলাইজার', 'ড্রেসিং / ক্ষত পরিষ্কার', 'ঠান্ডা ওষুধ রাখা হয় (ইনসুলিন)', 'বিকাশ / নগদে টাকা নেয়', 'কার্ডে টাকা নেয়', 'সার্জিক্যাল জিনিস', 'বেবি ফুড ও প্রসাধনী'],
    },
    'profile.doctorServices': {
        area: 'profile',
        bn: 'ডাক্তারের সার্ভিস',
        hint: 'ডাক্তারের পাতায় চিপ — রোগী আর ফার্মেসি এগুলো দিয়ে ডাক্তার খোঁজে',
        type: 'text',
        defaults: ['ডায়াবেটিস ফলো-আপ', 'প্রেশারের নিয়মিত চেক-আপ', 'ECG দেখে বলা', 'দ্বিতীয় মতামত', 'গর্ভকালীন চেক-আপ', 'শিশুর টিকা পরামর্শ', 'ছোট অপারেশন / সেলাই', 'ইনজেকশন / স্যালাইন', 'ড্রেসিং', 'মেডিকেল সার্টিফিকেট'],
    },
    'profile.supplierServices': {
        area: 'profile',
        bn: 'সাপ্লায়ারের সার্ভিস',
        hint: 'সাপ্লায়ারের কার্ডে চিপ — ফার্মেসি এগুলো দিয়ে সাপ্লায়ার খোঁজে',
        type: 'text',
        defaults: ['মেয়াদ শেষের মাল ফেরত নেয়', 'ভাঙা মাল বদলে দেয়', 'স্কিম / অফার দেয়', 'MR নিয়মিত আসে', 'ফোনে অর্ডার নেয়', 'বিকাশ / নগদে টাকা নেয়', 'চেক নেয়', 'ঠান্ডা চেইনের ওষুধ (ইনসুলিন, ভ্যাকসিন)', 'সার্জিক্যাল জিনিস'],
    },
});
