// Per-portal AI settings — the ONE engine (lib/ai/engine.js) is the same; only these differ (owner 2026-11-17:
// "ai engine aktai, ui portal wise vinno"). topics = the chips in "কী নিয়ে কথা বলবেন?"; `to` = a topic that is a page.
//   mode     — wording + what the answer may contain (patient: no medicine names in health answers; pharmacy: OTC;
//              doctor: clinical summary; provider: পরামর্শপত্র wording)
//   patient  — the topic is about one patient (pharmacy / doctor search by phone, patient app picks a family member)
//   usage    — which free-allowance meter a topic spends (lib/allowance.js); health safety is never blocked
//   book     — what "বুক করুন" does here: 'patient' = the patient's own booking sheet; 'link' = the portal's booking page

import { patientUser as ME } from '../../mock/care'; // the patient app's own person (same as portals/patient/common ME)

const BASE = {
    patient: {
        mode: 'patient', title: 'AI-কে বলুন', sub: 'আপনার ও পরিবারের স্বাস্থ্য সহকারী', book: 'patient', findTo: '/patient/doctors?tab=find', caseBy: 'patient-ai',
        topics: [
            { k: 'health', bn: 'আমার / পরিবারের অসুখ', patient: true },
            { k: 'medicine', bn: 'ওষুধ জানুন' },
            { k: 'doctor', bn: 'ডাক্তার খুঁজুন' },
            { k: 'report', bn: 'রিপোর্ট বুঝুন', patient: true },
        ],
        usage: { medicine: 'ai:med_info' },
        disclaimer: 'AI সহায়তা — রোগ নির্ণয় নয়। নিশ্চিত হতে ডাক্তার দেখান।',
    },
    pharmacy: {
        mode: 'pharmacy', title: 'AI সহায়তা', sub: 'রোগী দেখা আর ওষুধের তথ্য', book: 'link', bookTo: '/pharmacy/doctor-booking', findTo: '/pharmacy/doctor-booking', caseBy: 'shifa', search: true,
        topics: [
            { k: 'health', bn: 'রোগী দেখুন', patient: true },
            { k: 'medicine', bn: 'ওষুধ জানুন' },
            { k: 'shop', bn: 'দোকানের হিসাব' }, // was a separate page (/pharmacy/assistant) — now the same engine, in the drawer
        ],
        usage: { health: 'ai:care', medicine: 'ai:med_info' },
        disclaimer: 'AI সহায়তা — সিদ্ধান্ত ফার্মাসিস্টের।',
    },
    doctor: {
        mode: 'doctor', title: 'AI সহকারী', sub: 'রোগীর ইতিহাস, বিপদচিহ্ন, ওষুধ', book: 'doctor', bookTo: '/doctor/specialists', findTo: '/doctor/specialists', search: true,
        topics: [
            { k: 'health', bn: 'রোগী', patient: true },
            { k: 'medicine', bn: 'ওষুধ ও ডোজ' },
            { k: 'specialist', bn: 'বিশেষজ্ঞ খুঁজুন', to: '/doctor/specialists' },
        ],
        usage: { medicine: 'ai:med_info' },
        disclaimer: 'Decision support — সিদ্ধান্ত ডাক্তারের।',
    },
    supplier: {
        mode: 'supplier', title: 'AI সহায়তা', sub: 'ওষুধের তথ্য ও বিকল্প ব্র্যান্ড', book: 'link', bookTo: '/supplier', findTo: '/supplier',
        topics: [
            { k: 'medicine', bn: 'ওষুধের তথ্য' },
            { k: 'biz', bn: 'ব্যবসার হিসাব' }, // sales, dues, quiet shops, profit, low stock — from the supplier's own books
            { k: 'brands', bn: 'একই ওষুধ, অন্য কোম্পানি' },
            { k: 'order', bn: 'অর্ডার বানান', to: '/supplier/order-talk' },
        ],
        usage: { medicine: 'ai:med_info', brands: 'ai:med_info' },
        disclaimer: 'সাধারণ তথ্য — রোগীর চিকিৎসার সিদ্ধান্ত নয়।',
    },
};

const KEY_OF_HOME = { '/patient': 'patient', '/pharmacy': 'pharmacy', '/doctor': 'doctor', '/supplier': 'supplier' };

/** The AI settings for a portal home path (null = no AI button there), with who is asking right now. */
export function aiPortalFor(home, st) {
    const key = KEY_OF_HOME[home];
    if (!key) return null;
    const cfg = { key, ...BASE[key] };
    if (key === 'patient') return { ...cfg, by: `pt:${ME}`, account: `pt:${ME}` };
    if (key === 'pharmacy') return { ...cfg, by: 'ph:shifa', account: 'ph:shifa' };
    if (key === 'supplier') return { ...cfg, by: 'sup:rahman', account: 'sup:rahman' };
    const d = (st.doctors || []).find((x) => x.id === st.doc_current) || st.doctors?.[0];
    const provider = d?.type === 'provider';
    return { ...cfg, by: `doc:${d?.id}`, account: `doc:${d?.id}`, caseBy: d?.id, mode: provider ? 'provider' : 'doctor', title: provider ? 'AI সহায়তা' : cfg.title };
}
