// Free allowance — owner 2026-11-17: free / starter plans get a small taste of the paid AI (e.g. ৩টা রোগী যাচাই a day),
// so people try it and get interested; when today's (or this week's) free uses are gone, that feature waits until the
// next day / week. Paid plan or the matching add-on → no limit. Nothing else stops; the emergency check is never limited.
//
//   use_free  { [planKey]: { [meterKey]: { n, per: 'day' | 'week' | 'month' } } }   — Admin → ফি ও প্ল্যান edits
//   planKey   'pharmacy_starter' · 'doctor_free' · 'provider_free' · 'supplier_starter' · 'field_free' · 'patient_free'
//             (a pharmacy plan without its own row uses 'pharmacy_any': AI is an add-on there, on every plan)
// Counting is the usage meter's (lib/usage.js meter → use_day); this file only reads it.
// Real build: the AI gateway checks the same rule before calling the model and answers 429 { left: 0, resets_at }.

import { fmtNum, localDay, lx } from './format';
import { accessOf } from '../mock/slices/session';

export const FREE_DEFAULTS = {
    patient_free: { 'ai:care': { n: 3, per: 'day' }, 'ai:med_info': { n: 5, per: 'day' } },
    pharmacy_any: { 'ai:rx_scan': { n: 3, per: 'day' }, 'ai:care': { n: 3, per: 'day' }, 'ai:market_chat': { n: 10, per: 'day' }, 'ai:assistant': { n: 3, per: 'day' }, 'ai:invoice_scan': { n: 2, per: 'week' }, 'ai:khata_scan': { n: 1, per: 'week' }, 'ai:med_info': { n: 10, per: 'day' } },
    doctor_free: { 'ai:doctor_rx': { n: 3, per: 'day' }, 'ai:med_info': { n: 5, per: 'day' } },
    provider_free: { 'ai:med_info': { n: 5, per: 'day' } },
    supplier_starter: { 'ai:trade_chat': { n: 3, per: 'day' }, 'ai:med_info': { n: 5, per: 'day' } },
    field_free: { 'ai:trade_chat': { n: 2, per: 'day' } },
};
export const PER_BN = { day: 'আজ', week: 'এই সপ্তাহে', month: 'এ মাসে' };
const RESET_BN = { day: 'কাল সকালে', week: 'শনিবার', month: 'আগামী মাসে' };
const TITLE_BN = { day: 'আজকের', week: 'এ সপ্তাহের', month: 'এ মাসের' };
// English twins — *Bn fields stay Bangla (callers build Bangla sentences around them); per / title / reset follow the app language.
export const PER_EN = { day: 'today', week: 'this week', month: 'this month' };
const RESET_EN = { day: 'tomorrow morning', week: 'on Saturday', month: 'next month' };
const TITLE_EN = { day: "Today's", week: "This week's", month: "This month's" };

// pharmacy AI features that a bought add-on makes unlimited
const ADDON_OF = { 'ai:rx_scan': 'ai_scan', 'ai:invoice_scan': 'ai_scan', 'ai:khata_scan': 'ai_scan', 'ai:market_chat': 'ai_scan', 'ai:care': 'ai_care', 'ai:assistant': 'ai_business' };

/** Pharmacy add-ons that still open with a small free allowance (Admin gave the shop's plan > 0 of one of its AI meters):
 *  their pages stay in the menu; the add-on only lifts the limit. */
export function tasteAddons(st) {
    const free = st.use_free || FREE_DEFAULTS;
    const rules = { ...(free.pharmacy_any || {}), ...(free[planKeyOf(st, 'ph:shifa')] || {}) };
    return [...new Set(Object.entries(ADDON_OF).filter(([k]) => rules[k]?.n > 0).map(([, a]) => a))];
}

/** The plan an account is on, as a use_free key. */
export function planKeyOf(st, account) {
    const [kind, id] = String(account).split(':');
    if (kind === 'ph') return `pharmacy_${st.stk_plan?.current || 'starter'}`;
    if (kind === 'doc') return `${String(id).startsWith('p') ? 'provider' : 'doctor'}_${st.doc_plans?.[id] || 'free'}`;
    if (kind === 'sup') return `supplier_${st.sup_package || 'business'}`;
    if (kind === 'field') return 'field_free';
    if (kind === 'pt') return `patient_${st.pat_membership || 'free'}`;
    return 'platform';
}

/** Days of the current window: today · since Saturday (Bangladesh week) · since the 1st. */
function windowDays(per) {
    const d = new Date();
    const out = [];
    const n = per === 'day' ? 1 : per === 'week' ? ((d.getDay() + 1) % 7) + 1 : d.getDate(); // Sat = 0 days back
    for (let i = 0; i < n; i++) {
        const x = new Date(d);
        x.setDate(d.getDate() - i);
        out.push(localDay(x));
    }
    return out;
}

/**
 * null = no limit (paid plan / add-on). Otherwise { n, per, used, left, perBn, resetBn, titleBn } (+ perEn / resetEn / titleEn,
 * and perText / resetText / titleText that follow the app language).
 */
export function allowanceOf(st, account, key) {
    if (String(account).startsWith('ph:') && ADDON_OF[key] && accessOf(st).addons.includes(ADDON_OF[key])) return null;
    const plan = planKeyOf(st, account);
    const free = st.use_free || FREE_DEFAULTS;
    const rule = free[plan]?.[key] || (plan.startsWith('pharmacy_') ? free.pharmacy_any?.[key] : null);
    if (!rule) return null;
    const days = windowDays(rule.per);
    const used = days.reduce((a, day) => a + (st.use_day?.[account]?.[day]?.[key] || 0), 0);
    const left = Math.max(0, rule.n - used);
    return { ...rule, used, left, nBn: fmtNum(rule.n), leftBn: fmtNum(left), perBn: PER_BN[rule.per], titleBn: TITLE_BN[rule.per], resetBn: RESET_BN[rule.per],
        perEn: PER_EN[rule.per], titleEn: TITLE_EN[rule.per], resetEn: RESET_EN[rule.per],
        get perText() { return lx(PER_BN[rule.per], PER_EN[rule.per]); },
        get titleText() { return lx(TITLE_BN[rule.per], TITLE_EN[rule.per]); },
        get resetText() { return lx(RESET_BN[rule.per], RESET_EN[rule.per]); },
    };
}

/** Pure: add n to one meter of an account for a day (keeps the last 40 days). */
export function bumpDay(useDay, account, key, n = 1, day = localDay()) {
    const acc = { ...(useDay?.[account] || {}) };
    acc[day] = { ...(acc[day] || {}), [key]: (acc[day]?.[key] || 0) + n };
    const keep = Object.keys(acc).sort().slice(-40);
    return { ...(useDay || {}), [account]: Object.fromEntries(keep.map((k) => [k, acc[k]])) };
}
