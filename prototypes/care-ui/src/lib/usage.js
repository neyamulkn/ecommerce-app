// Usage meter — counts every costly thing per account per month, so plans can later be priced from real numbers
// (owner 2026-11-17: "demo real data set kore pore just cost calculation kore sey wise plan ready kora jabe").
// Nothing is blocked here — it only COUNTS. Limits per plan come later (Admin → ফি ও প্ল্যান).
//
//   use_meter  { [account]: { [YYYY-MM]: { [meterKey]: count } } }
//   account    'ph:shifa' · 'doc:d1' · 'sup:rahman' · 'field:fw1' · 'prov:p1' · 'pt:all' · 'platform'
//   meterKey   'sms' · 'ai:rx_scan' · 'ai:invoice_scan' · … · 'auto' (one automation run)
//
// Two ways in, so no feature can skip it:
//   1. central (store setState): every SMS that really went (lib/smsWallet meterSms decides) and every automation run
//      written to adm_autoLog are counted by themselves — meterCentral().
//   2. one call where an AI feature runs: meter(account, 'ai:rx_scan') — works outside React too (sink set by the slice).
// Real build: usage_events (account_type, account_id, meter, qty, cost_bdt, at) + monthly rollup; the AI gateway and the
// SMS gateway write them, never the screens. docs/backend/changes-2026-11-17.md §5.

import { localDay } from './format';

/** Every meter: Bangla name, which portals use it, unit, default cost per unit (৳ — নমুনা, Admin edits). */
export const METERS = {
    sms: { bn: 'SMS', unit: 'টা', cost: 0.35, portals: ['pharmacy', 'doctor', 'supplier', 'field', 'provider'] },
    'ai:rx_scan': { bn: 'AI — প্রেসক্রিপশন পড়া', unit: 'বার', cost: 1.2, portals: ['pharmacy'] },
    'ai:invoice_scan': { bn: 'AI — সাপ্লায়ারের বিল পড়া', unit: 'বার', cost: 1.5, portals: ['pharmacy'] },
    'ai:khata_scan': { bn: 'AI — বাকির খাতা পড়া', unit: 'বার', cost: 1.5, portals: ['pharmacy'] },
    'ai:care': { bn: 'AI — কাউন্টারে রোগী সেবা', unit: 'বার', cost: 0.8, portals: ['pharmacy'] },
    'ai:assistant': { bn: 'AI — ব্যবসার সহকারী', unit: 'প্রশ্ন', cost: 0.6, portals: ['pharmacy'] },
    'ai:market_chat': { bn: 'AI — সাপ্লায়ার খোঁজা', unit: 'মেসেজ', cost: 0.4, portals: ['pharmacy'] },
    'ai:trade_chat': { bn: 'AI — চ্যাট থেকে অর্ডার', unit: 'বার', cost: 0.5, portals: ['supplier', 'field'] },
    'ai:doctor_rx': { bn: 'AI — ডাক্তারের Rx সহায়তা', unit: 'বার', cost: 0.7, portals: ['doctor'] },
    'ai:med_info': { bn: 'AI — ওষুধ জানুন', unit: 'প্রশ্ন', cost: 0.3, portals: ['patient', 'pharmacy', 'doctor'] },
    auto: { bn: 'অটোমেশন চলা', unit: 'বার', cost: 0.02, portals: ['pharmacy', 'supplier', 'doctor', 'platform'] },
};

export const PORTAL_BN = { pharmacy: 'ফার্মেসি', supplier: 'সাপ্লায়ার', field: 'মাঠের খাতা', doctor: 'ডাক্তার', provider: 'পল্লী চিকিৎসক', patient: 'রোগী', platform: 'প্ল্যাটফর্ম' };

export const monthKey = (d = new Date()) => localDay(d).slice(0, 7);
/** 'YYYY-MM' n months back. */
export const monthBack = (n) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - n);
    return monthKey(d);
};

/** Pure: add n to one meter of one account in one month. */
export function bump(useMeter, account, key, n = 1, month = monthKey()) {
    const acc = useMeter?.[account] || {};
    const mon = acc[month] || {};
    return { ...(useMeter || {}), [account]: { ...acc, [month]: { ...mon, [key]: (mon[key] || 0) + n } } };
}

// sink: set by the usage slice so meter() works from any file (scan helpers, chat code)
let sink = null;
export const setUsageSink = (fn) => {
    sink = fn;
};
/** Count one costly thing for an account. Safe to call anywhere; does nothing before the store is up. */
export function meter(account, key, n = 1) {
    if (sink && account && key) sink(account, key, n);
}

/** Central count inside store setState: SMS that went (after meterSms) and automation runs. */
export function meterCentral(prev, next) {
    let um = next.use_meter;
    let changed = false;
    if (next.sales_smsLog !== prev.sales_smsLog && next.sales_smsLog?.length) {
        const old = new Map((prev.sales_smsLog || []).map((r) => [r.id, r]));
        for (const r of next.sales_smsLog) {
            const was = old.get(r.id);
            // count once, at the moment the row got its money source (= it really went)
            if (r.paidFrom && !was?.paidFrom && !r.status) {
                um = bump(um, r.payer || 'platform', 'sms');
                changed = true;
            }
        }
    }
    if (next.adm_autoLog !== prev.adm_autoLog && next.adm_autoLog?.length) {
        const old = new Set((prev.adm_autoLog || []).map((r) => r.id));
        const fresh = next.adm_autoLog.filter((r) => !old.has(r.id)).length;
        if (fresh) {
            um = bump(um, 'platform', 'auto', fresh);
            changed = true;
        }
    }
    return changed ? { ...next, use_meter: um } : next;
}

/** { [meterKey]: count } of one account for a month. */
export const countsOf = (st, account, month = monthKey()) => st.use_meter?.[account]?.[month] || {};
/** ৳ cost of a counts object with the current unit costs. */
export const costOf = (st, counts) => Object.entries(counts).reduce((a, [k, n]) => a + n * (st.use_costs?.[k] ?? METERS[k]?.cost ?? 0), 0);
