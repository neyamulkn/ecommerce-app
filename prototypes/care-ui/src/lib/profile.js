// Profiles — one engine for every portal (owner 2026-11-25: "Facebook-এর মতো view as … প্রোফাইল সেটিং with view and
// find … কারা কী সার্ভিস দেয় … portal wise profile ভিন্ন"). Each portal lists:
//   audiences — who looks (the "কে দেখছে" switch in the studio)
//   sections  — each one is: always (🔒 trust / law: name, licence…) · never (dues, cost, profit — no switch at all) ·
//               choice (the owner's switch per audience, kept in prof_hide) · linked (an existing setting, shown here
//               so there is ONE door: e.g. the pharmacy's "নতুন সাপ্লায়ার খুঁজে পাবে" = net_settings.market.listed)
//   services  — what you can get there: some are read from the app itself (auto, nothing to tick), the rest are picked
//               from Admin's list (PICK_LISTS `profile.*Services`, new words allowed → Admin's review).
// The same answers drive the real pages (public /p/:id, the find pages' cards and filters) — never only a preview.
// Owner key: pharmacy = its shop id ('pharmacy:shifa'); supplier = its phone digits (the pharmacy side knows a supplier
// by phone; the real build uses the organization id for both).
// Real build: profile_visibility (owner_type, owner_id, section, audience, visible) · profile_services (owner, service_id).
// Studio UI: ui/ProfileStudio.jsx. Rules doc: docs/cross/profiles.md.

import { pickListOf } from './pickLists';

const digits = (v) => String(v || '').replace(/\D/g, '');
export const pharmacyKey = (shopId) => `pharmacy:${shopId}`;
export const supplierKey = (phone) => `supplier:${digits(phone)}`;
export const doctorKey = (doctorId) => `doctor:${doctorId}`;

export const PROFILES = {
    pharmacy: {
        bn: 'ফার্মেসি',
        audiences: [
            { k: 'public', bn: 'রোগী ও সবাই', hint: 'অ্যাপ আর ওয়েবসাইটে দোকানের পাতা' },
            { k: 'supplier', bn: 'নতুন সাপ্লায়ার', hint: 'সাপ্লায়ারের “ফার্মেসি খুঁজুন”' },
            { k: 'mySupplier', bn: 'আমার সাপ্লায়ার', hint: 'যাদের সাথে যুক্ত আছেন' },
        ],
        sections: [
            { k: 'basic', bn: 'নাম, এলাকা, ড্রাগ লাইসেন্স', rule: 'always', hint: 'ভরসার জন্য সবসময় দেখায়' },
            { k: 'services', bn: 'সার্ভিস — কী পাওয়া যায়', rule: 'always' },
            { k: 'phone', bn: 'ফোন নম্বর', rule: 'choice' },
            { k: 'address', bn: 'পুরো ঠিকানা', rule: 'choice', hint: 'বন্ধ করলে শুধু এলাকা দেখায়' },
            { k: 'hours', bn: 'খোলার সময়, এখন খোলা কিনা', rule: 'always', for: ['public'] },
            { k: 'stock', bn: 'কোন ওষুধ দোকানে আছে', rule: 'linked', for: ['public'] },
            { k: 'listed', bn: 'আমার দোকান খুঁজে পাবে', rule: 'linked', for: ['supplier'] },
            { k: 'level', bn: 'কোন ওষুধ বেশি চলে (বেশি / মাঝারি / কম)', rule: 'linked', for: ['supplier'] },
            { k: 'message', bn: 'প্রথম মেসেজ দিতে পারবে', rule: 'linked', for: ['supplier'] },
            { k: 'never', bn: 'বাকি, কেনা দাম, লাভ, আসল বিক্রির সংখ্যা, রোগীর তথ্য', rule: 'never' },
        ],
        servicesKey: 'profile.pharmacyServices',
        servicesTitle: 'দোকানে কী পাওয়া যায়',
        servicesWho: 'রোগী আর সাপ্লায়ার',
    },
    supplier: {
        bn: 'সাপ্লায়ার',
        audiences: [
            { k: 'pharmacy', bn: 'নতুন ফার্মেসি', hint: 'ফার্মেসির “সাপ্লায়ার খুঁজুন”' },
            { k: 'myPharmacy', bn: 'আমার ফার্মেসি', hint: 'যে দোকানগুলো আপনার সাথে যুক্ত' },
        ],
        sections: [
            { k: 'basic', bn: 'নাম, কোন কোম্পানির ওষুধ, কোন এলাকায় দেন', rule: 'always', hint: 'এগুলো দিয়েই ফার্মেসি খোঁজে' },
            { k: 'services', bn: 'সার্ভিস — কী সুবিধা দেন', rule: 'always' },
            { k: 'phone', bn: 'ফোন নম্বর', rule: 'choice' },
            { k: 'address', bn: 'অফিস / গুদামের ঠিকানা', rule: 'choice' },
            { k: 'listed', bn: 'আমাকে খুঁজে পাবে', rule: 'linked', for: ['pharmacy'] },
            { k: 'prices', bn: 'আমার দাম কে দেখবে', rule: 'linked', for: ['pharmacy'] },
            { k: 'message', bn: 'প্রথম মেসেজ দিতে পারবে', rule: 'linked', for: ['pharmacy'] },
            { k: 'never', bn: 'সর্বনিম্ন দামের নিয়ম, স্টকের পরিমাণ, কোন দোকানের কত বাকি', rule: 'never' },
        ],
        servicesKey: 'profile.supplierServices',
        servicesTitle: 'আপনি কী সুবিধা দেন',
        servicesWho: 'ফার্মেসি',
    },
    doctor: {
        bn: 'ডাক্তার',
        audiences: [
            { k: 'public', bn: 'রোগী ও সবাই', hint: 'আপনার পাতা (/d/…) আর ডাক্তার খুঁজুন' },
            { k: 'pharmacy', bn: 'ফার্মেসি', hint: 'চেম্বার বসানো, রোগী পাঠানো — ফার্মেসির “ডাক্তার নেটওয়ার্ক”' },
            { k: 'doctor', bn: 'অন্য ডাক্তার', hint: 'রেফার আর দ্বিতীয় মতামতের সময়' },
        ],
        sections: [
            { k: 'basic', bn: 'নাম, ডিগ্রি, BMDC, বিভাগ, যাচাই', rule: 'always', hint: 'ভরসার জন্য সবসময় দেখায়' },
            { k: 'services', bn: 'সার্ভিস — কী কী দেখেন / করেন', rule: 'always' },
            { k: 'fees', bn: 'ফি', rule: 'always', for: ['public'], hint: 'সিরিয়াল নিতে লাগে — লুকানো যায় না' },
            { k: 'rating', bn: 'রোগীর রিভিউ', rule: 'always', for: ['public'], hint: 'কয়েকটা রিভিউ জমলে তবেই তারা দেখায় — সৎ রাখতে লুকানো যায় না' },
            { k: 'online', bn: 'অনলাইনে রোগী দেখেন', rule: 'linked', for: ['public'] },
            { k: 'chamberPhone', bn: 'চেম্বারের সিরিয়ালের নম্বর', rule: 'choice', for: ['public'] },
            { k: 'mobile', bn: 'আমার নিজের মোবাইল', rule: 'choice', off: ['public'], hint: 'রোগীদের কাছে শুরুতে বন্ধ' },
            { k: 'experience', bn: 'কত বছরের অভিজ্ঞতা', rule: 'choice' },
            { k: 'jobs', bn: 'বর্তমান কর্মস্থল ও কর্মজীবন', rule: 'choice' },
            { k: 'never', bn: 'রোগীর লিস্ট, প্রেসক্রিপশন, আয়', rule: 'never' },
        ],
        servicesKey: 'profile.doctorServices',
        servicesTitle: 'আপনি কী কী দেখেন / করেন',
        servicesWho: 'রোগী আর ফার্মেসি',
    },
};

/** Sections that matter for one audience (a section without `for` is for everyone). */
export const sectionsFor = (portal, aud) => PROFILES[portal].sections.filter((x) => !x.for || x.for.includes(aud));

/** Is a choice section shown to this audience? (always → yes · never → no · choice → not in prof_hide) */
export function seen(st, portal, ownerKey, section, aud) {
    const def = PROFILES[portal]?.sections.find((x) => x.k === section);
    if (!def || def.rule === 'never') return false;
    if (def.rule !== 'choice') return true;
    const set = st.prof_vis?.[ownerKey]?.[section]?.[aud];
    if (typeof set === 'boolean') return set; // the owner's own choice
    if ((st.prof_hide?.[ownerKey]?.[section] || []).includes(aud)) return false; // older saved shape
    return !(def.off || []).includes(aud); // the default (most sections on; a doctor's own mobile off for the public)
}

/** The services list an owner picks from: Admin's list + what this owner added (theirs at once). */
export const serviceOptions = (st, portal, ownerKey) => pickListOf(st, PROFILES[portal].servicesKey, ownerKey);

/** Picked services + the ones the app already knows (auto first, never ticked by hand). */
export function servicesOf(st, ownerKey, auto = []) {
    const picked = st.prof_services?.[ownerKey] || [];
    return [...new Set([...auto.filter(Boolean), ...picked])];
}

/** What the app already knows a pharmacy offers (network row `p`; own shop: also its monthly packets). */
export function pharmacyAutoServices(st, p) {
    if (!p) return [];
    const own = p.live;
    return [
        p.delivery && 'হোম ডেলিভারি',
        p.open24 && '২৪ ঘণ্টা খোলা',
        (st.doctors || []).some((d) => d.chambers?.some((c) => c.pharmacyId === p.id)) && 'ডাক্তার বসেন',
        own && (st.pk_packets || []).some((x) => x.status === 'active') && 'মাসিক ওষুধের প্যাকেট',
    ].filter(Boolean);
}

/** What the app already knows a supplier offers (market row from marketSuppliers). */
export function supplierAutoServices(s) {
    if (!s) return [];
    return [s.sameDay && 'একই দিনে ডেলিভারি', s.credit > 0 && `বাকিতে দেয় (${s.credit} দিন)`].filter(Boolean);
}

/** What the app already knows a doctor offers. online = takesOnline(d) from lib/booking (passed in — no import cycle). */
export function doctorAutoServices(d, online) {
    if (!d) return [];
    const places = (d.chambers || []).filter((c) => c.mode !== 'online' && !c.online);
    return [
        places.length > 0 && 'চেম্বারে দেখেন',
        online && 'অনলাইনে ভিডিও / অডিও পরামর্শ',
        d.fees?.review != null && 'রিপোর্ট দেখে লিখে পরামর্শ',
        d.fees?.followup != null && 'কম ফিতে ফলো-আপ',
        d.homeVisit && 'বাসায় গিয়ে দেখেন',
    ].filter(Boolean);
}
