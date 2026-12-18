// Derived admin data (never stored).

import { planPrice } from '../../mock/slices/fees';

/** Own seeded submissions + any `sales_masterSubmissions` another slice adds, normalised, with decision applied. */
export function allSubmissions(s) {
    const foreign = (s.sales_masterSubmissions || []).map((x, i) => ({
        id: x.id || `SMS-${i + 1}`,
        type: x.type || x.kind || (x.unit && !x.brand ? 'unit' : 'medicine'),
        name: x.name || x.brand || x.title || x.unit || 'Unnamed',
        detail: x.detail || [x.generic, x.strength, x.form, x.company].filter(Boolean).join(' · ') || x.note || '',
        from: x.from || x.pharmacyName || 'Shifa Pharmacy',
        at: x.at || x.createdAt || new Date().toISOString(),
        generic: x.generic, strength: x.strength, form: x.form, company: x.company, mrp: x.mrp,
        medicineId: x.medicineId, // the shop's own row — the decision is written back to it
        foreign: true,
    }));
    // The same submission can be seeded on both sides (e.g. MS-41) — show it once.
    const seen = new Set(foreign.map((x) => x.id));
    const own = (s.adm_submissions || []).filter((x) => !seen.has(x.id));
    return [...foreign, ...own].map((x) => ({ ...x, decision: s.adm_submissionDecisions?.[x.id] }));
}

/** Pharmacy plan price — the one source is Admin → "ফি ও প্ল্যান" (adm_fees.prices). */
export const PLAN_PRICE = (s, planId) => planPrice(s, `pharmacy_${planId}`);

export function mrr(s) {
    return s.adm_pharmacies.filter((p) => p.status === 'active').reduce((a, p) => a + PLAN_PRICE(s, p.plan), 0);
}

export const ORG_STATUS = {
    active: { label: 'চালু', tone: 'green' },
    trial: { label: 'ট্রায়াল', tone: 'blue' },
    expired: { label: 'মেয়াদ শেষ', tone: 'red' },
    suspended: { label: 'স্থগিত', tone: 'slate' },
};

export const LEAD_STATUS = [
    { value: 'discovered', label: 'খুঁজে পাওয়া' },
    { value: 'not_contacted', label: 'যোগাযোগ হয়নি' },
    { value: 'contacted', label: 'যোগাযোগ হয়েছে' },
    { value: 'interested', label: 'আগ্রহী' },
    { value: 'invitation_sent', label: 'দাওয়াত পাঠানো' },
    { value: 'registered', label: 'রেজিস্টার করেছে' },
    { value: 'verified', label: 'যাচাই হয়েছে' },
    { value: 'activated', label: 'চালু হয়েছে' },
];
