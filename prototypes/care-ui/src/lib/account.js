// One NK account per phone number. Every portal (patient, doctor, pharmacy, supplier, lab, partner) is a "role" on that
// one account — no second signup. Joining any portal also gives the person a community profile, and a business a
// community page (Facebook-style), made automatically. Real app: NK Point identity service (users.uid ULID,
// member_code) + community service; this file is the shared vocabulary.

export const digitsOf = (p) => String(p || '').replace(/\D/g, '');
export const memberCodeOf = (phone) => `NK${digitsOf(phone).slice(-8).padStart(8, '0')}`;

/**
 * Portals one account can switch on. `page`: the community page kind a role gets (null = the person's own profile).
 * `free`: what the free start gives (plain words; numbers are the plan seeds — Admin can change them).
 * `ask`: the only extra fields asked when turning it on (everything else can wait for the portal's own setup).
 */
export const PORTALS = [
    { key: 'patient', bn: 'রোগী ও পরিবার', short: 'রোগী', to: '/patient', page: null, free: 'সিরিয়াল, ওষুধ খোঁজা, রিমাইন্ডার, পরিবারের যত্ন — সব ফ্রি', ask: [] },
    { key: 'doctor', bn: 'ডাক্তার', short: 'ডাক্তার', to: '/doctor', page: 'doctor', free: 'ফ্রি: প্রোফাইল, সিরিয়াল, প্রেসক্রিপশন, মাসে ২০ SMS', ask: [{ k: 'specialty', bn: 'বিভাগ', ph: 'মেডিসিন / শিশু / গাইনি' }, { k: 'bmdc', bn: 'BM&DC নম্বর', ph: 'A-12345' }], check: 'BM&DC নম্বর মিলিয়ে যাচাই হবে' },
    { key: 'rural', bn: 'পল্লী চিকিৎসক', short: 'পল্লী চিকিৎসক', to: '/doctor', page: 'rural', free: 'ফ্রি: রোগী পাঠানো, বিশেষজ্ঞের পরামর্শ, মাসে ২০ SMS', ask: [{ k: 'org', bn: 'চেম্বার বা দোকানের নাম', ph: 'মা ফার্মেসি ও চেম্বার' }] },
    { key: 'pharmacy', bn: 'ফার্মেসি', short: 'ফার্মেসি', to: '/pharmacy', page: 'pharmacy', free: '১৪ দিন সব ফিচার ফ্রি, তারপর প্ল্যান বাছাই', ask: [{ k: 'org', bn: 'দোকানের নাম', ph: 'শিফা ফার্মেসি' }], check: 'ড্রাগ লাইসেন্স দেখে যাচাই হবে' },
    { key: 'supplier', bn: 'সাপ্লায়ার / কোম্পানি', short: 'সাপ্লায়ার', to: '/supplier?ws=team', page: 'supplier', free: 'ফ্রি: ক্যাটালগ, দোকানের অর্ডার নেওয়া', ask: [{ k: 'org', bn: 'প্রতিষ্ঠানের নাম', ph: 'রহমান মেডিসিন ডিস্ট্রিবিউশন' }], check: 'ট্রেড লাইসেন্স দেখে যাচাই হবে' },
    { key: 'lab', bn: 'ল্যাব ও ডায়াগনস্টিক', short: 'ল্যাব', to: '/facility', page: 'lab', free: 'ফ্রি: টেস্টের দাম দেখানো, বুকিং নেওয়া', ask: [{ k: 'org', bn: 'ল্যাবের নাম', ph: 'পপুলার ডায়াগনস্টিক' }], check: 'লাইসেন্স দেখে যাচাই হবে' },
    { key: 'partner', bn: 'এলাকার পার্টনার', short: 'পার্টনার', to: '/partner', page: null, free: 'ফ্রি: দোকান যুক্ত করে আয়', ask: [] },
];
export const portalOf = (key) => PORTALS.find((p) => p.key === key);

/**
 * One "ডাক্তার / চিকিৎসক" door, then the type (owner 2026-11-17). The type decides who verifies, what the paper is
 * called and what may be written; how they see patients (chamber / online / home visit) is a setting for everyone.
 *   portal: the account role it turns on (rural keeps its own role — পরামর্শপত্র rules); page: community page kind.
 *   Homeo / Unani-Ayurveda: left out on purpose (owner 2026-11-17) — doing them right needs a medicine "system" in the
 *   master list, Rx and POS. Add them back as one separate phase when real homeo doctors / shops ask (docs/STATUS.md).
 */
export const DOCTOR_TYPES = [
    { k: 'mbbs', bn: 'MBBS / বিশেষজ্ঞ', portal: 'doctor', page: 'doctor', paper: 'প্রেসক্রিপশন', ask: [{ k: 'specialty', bn: 'বিভাগ', ph: 'মেডিসিন / শিশু / গাইনি' }, { k: 'bmdc', bn: 'BM&DC নম্বর', ph: 'A-12345' }], check: 'BM&DC নম্বর মিলিয়ে যাচাই হবে' },
    { k: 'dental', bn: 'দন্ত চিকিৎসক (BDS)', portal: 'doctor', page: 'doctor', paper: 'প্রেসক্রিপশন', specialty: 'দন্ত', ask: [{ k: 'bmdc', bn: 'BM&DC নম্বর', ph: 'D-1234' }], check: 'BM&DC নম্বর মিলিয়ে যাচাই হবে' },
    { k: 'rural', bn: 'পল্লী চিকিৎসক', portal: 'rural', page: 'rural', paper: 'পরামর্শপত্র', ask: [{ k: 'org', bn: 'চেম্বার বা দোকানের নাম', ph: 'মা ফার্মেসি ও চেম্বার' }, { k: 'bmdc', bn: 'ট্রেনিং / সনদ', ph: 'LMAF, RMP, প্যারামেডিক…' }], check: 'সনদ দেখে যাচাই হবে' },
];
export const doctorType = (k) => DOCTOR_TYPES.find((t) => t.k === k) || DOCTOR_TYPES[0];

/** Community page look per kind (badge until verified says so honestly). */
export const PAGE_KIND = {
    doctor: { bn: 'ডাক্তার', badge: 'Verified Doctor', tone: 'bg-brand-100 text-brand-800' },
    rural: { bn: 'পল্লী চিকিৎসক', badge: 'Healthcare Provider', tone: 'bg-sky-100 text-sky-800' },
    pharmacy: { bn: 'ফার্মেসি', badge: 'Verified Pharmacy', tone: 'bg-emerald-100 text-emerald-800' },
    supplier: { bn: 'সাপ্লায়ার', badge: 'Verified Supplier', tone: 'bg-amber-100 text-amber-800' },
    lab: { bn: 'ল্যাব', badge: 'Verified Lab', tone: 'bg-violet-100 text-violet-800' },
};

/** The account behind a community identity ('doc:d1', 'u:u12', 'pg:PG-3' …). */
export const accountOfKey = (st, key) => (st.acc_accounts || []).find((a) => a.roles.some((r) => r.comKey === key));
export const accountByPhone = (st, phone) => (st.acc_accounts || []).find((a) => digitsOf(a.phone) === digitsOf(phone));

/** URL of anyone's community profile / page. */
export const pageUrl = (key) => `/community/u/${encodeURIComponent(key)}`;
