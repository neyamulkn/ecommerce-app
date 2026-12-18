// Shop size → which menus show. A small shop gets a small, clean app; it grows with the shop.
//
//   Automatic (no switch):   2nd outlet → outlet switcher, transfers, all-outlets view (accessOf.multi)
//                            first staff member → attendance, shifts & salary, shift handover (features.team)
//   Owner's choice:          rarely used features below — hidden from the MENU only (data and links keep working)
//   Plan / add-on:           not in the work menu when not on the plan — shown in Settings → Plan with "চালু করুন"
//
// Real build: stk_settings.menu = { size, hidden[] } per pharmacy; menu items carry `feature: <key>`.

export const OPTIONAL_FEATURES = [
    { key: 'packets', bn: 'মাসিক প্যাকেট', en: 'Monthly packets', hBn: 'নিয়মিত রোগীর মাসের ওষুধ আগে গুছিয়ে রাখা', hEn: 'Pack regular patients’ monthly medicines' },
    { key: 'quotations', bn: 'কোটেশন / খসড়া অর্ডার', en: 'Quotations', hBn: 'হাসপাতাল, ক্লিনিক বা অফিসকে দামের প্রস্তাব', hEn: 'Price offers for hospitals / offices' },
    { key: 'doctorBooking', bn: 'ডাক্তার বুকিং', en: 'Doctor booking', hBn: 'কাউন্টার থেকে রোগীর জন্য ডাক্তারের সিরিয়াল', hEn: 'Book a doctor for a patient' },
    { key: 'lab', bn: 'ল্যাব টেস্ট বুকিং', en: 'Lab tests', hBn: 'রোগীর জন্য টেস্ট বুক করা', hEn: 'Book lab tests' },
    { key: 'vitals', bn: 'স্বাস্থ্য মাপা', en: 'Health check', hBn: 'প্রেশার, সুগার মেপে লিখে রাখা', hEn: 'Record BP / sugar' },
    { key: 'online', bn: 'অনলাইন অর্ডার', en: 'Online orders', hBn: 'অ্যাপ থেকে আসা অর্ডার আর ডেলিভারি', hEn: 'Orders from the app' },
    { key: 'planner', bn: 'ব্যবসার পরিকল্পনা', en: 'Business planner', hBn: 'নতুন শাখা, বিনিয়োগের হিসাব', hEn: 'New branch / investment planning' },
];

export const SHOP_SIZES = [
    { v: 'small', bn: 'ছোট দোকান', en: 'Small shop', hBn: 'মালিক একা বা ১–২ জন কর্মী, একটা দোকান', hEn: 'Owner alone or 1–2 staff, one shop', hidden: ['packets', 'quotations', 'doctorBooking', 'lab', 'online', 'planner'] },
    { v: 'medium', bn: 'মাঝারি', en: 'Medium', hBn: 'কয়েকজন কর্মী, রোগী সেবাও দেন', hEn: 'A few staff, some patient services', hidden: ['quotations', 'planner'] },
    { v: 'large', bn: 'বড় / একাধিক শাখা', en: 'Large / branches', hBn: 'অনেক কর্মী, শাখা বা গুদাম', hEn: 'Many staff, branches or a warehouse', hidden: [] },
];

export const presetOf = (size) => SHOP_SIZES.find((x) => x.v === size) || SHOP_SIZES[2];

/**
 * Must every purchase line carry a batch number? Expiry is ALWAYS required; the batch only matters for a company
 * recall, and small / medium shops rarely write it (handwritten memos often don't show it). Owner's switch wins
 * (Settings → স্টক ও মেয়াদ); no choice yet → required only for a large shop / branches.
 */
export const batchRequiredOf = (settings) => settings?.inventory?.batchMandatory ?? settings?.menu?.size === 'large';

/** Menu switches for accessOf().features — true = show. No setting yet → everything shows (old shops keep their menu). */
export function menuFeatures(s) {
    const hidden = s.stk_settings?.menu?.hidden || [];
    const out = Object.fromEntries(OPTIONAL_FEATURES.map((f) => [f.key, !hidden.includes(f.key)]));
    // team: someone other than the owner works here (active / invited) → attendance & salary menus appear
    out.team = (s.stk_staff || []).some((u) => !/owner/i.test(u.role || '') && u.status !== 'inactive' && u.status !== 'left');
    // shifts: more than one shift a day with different people holding the drawer (owner 2026-11-24: a 1–3 person shop has
    // one shift — no "শিফট বদল"; it appears only when the owner turns on Settings → বিক্রির কাউন্টার → "দিনে একাধিক শিফট")
    out.shifts = out.team && !!s.stk_settings?.pos?.multiShift;
    return out;
}
