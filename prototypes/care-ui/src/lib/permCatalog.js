// Permission catalog — one shape for every portal (pharmacy, doctor, supplier, diagnostic, admin).
// Like gofly-app's Roles editor (group → module → action, tri-state "all" per group) but small and in plain Bangla:
// each portal has 3–6 groups that follow its menu, each group 2–7 actions a shop owner understands.
//
//   risky: money / stock risk → red "টাকার ঝুঁকি" tag, audited
//   locked: never given to another role whatever the owner ticks (shown with a lock)
//
// Keys are the permission keys the app already checks (stk_perms, org roles) so nothing that works today changes.
// Real build: these become Spatie permissions `<portal>.<key>` with module = group key (backend/changes-2026-11-15.md §12).

export const CATALOG = {
    pharmacy: [
        {
            key: 'sales', bn: 'বিক্রি', en: 'Sales', tone: 'emerald',
            items: [
                { key: 'return', bn: 'ফেরত নেওয়া', hint: 'কাস্টমারের ওষুধ ফেরত, টাকা ফেরত' },
                { key: 'void', bn: 'বিল বাতিল', hint: 'হয়ে যাওয়া বিক্রি মুছে ফেলা', risky: true },
                { key: 'discount_cap', bn: 'সীমার বেশি ছাড়', hint: 'দোকানের ঠিক করা সীমার ওপরে', risky: true },
                { key: 'price_override', bn: 'দাম বদলানো', hint: 'বিলে ওষুধের দাম হাতে বসানো', risky: true },
                { key: 'below_cost', bn: 'কেনা দামের নিচে বিক্রি', hint: 'লোকসানে বিক্রি', risky: true },
                { key: 'credit_limit', bn: 'সীমার বেশি বাকি', hint: 'কাস্টমারের বাকির সীমা পার করে', risky: true },
                { key: 'batch_change', bn: 'ব্যাচ বদলানো', hint: 'আগে-মেয়াদ-আগে-বিক্রির বদলে অন্য ব্যাচ' },
            ],
        },
        {
            key: 'money', bn: 'টাকা ও হিসাব', en: 'Money', tone: 'amber',
            items: [
                { key: 'close_register', bn: 'দিনশেষ করা', hint: 'ড্রয়ার গুনে দিন বন্ধ' },
                { key: 'approve_expense', bn: 'খরচ অনুমোদন', hint: 'কর্মীর লেখা খরচ পাস করা' },
                { key: 'view_cost', bn: 'কেনা দাম ও লাভ দেখা', hint: 'রিপোর্ট, POS আর স্টকে', risky: true },
            ],
        },
        {
            key: 'stock', bn: 'স্টক', en: 'Stock', tone: 'sky',
            items: [
                { key: 'stock_adjust', bn: 'স্টক ঠিক করা', hint: 'হারানো, ভাঙা, গোনায় গরমিল', risky: true },
                { key: 'approve_transfer', bn: 'ট্রান্সফার অনুমোদন', hint: 'এক দোকান থেকে আরেক দোকানে মাল' },
            ],
        },
        {
            key: 'purchase', bn: 'কেনা', en: 'Purchase', tone: 'violet',
            items: [{ key: 'approve_purchase', bn: 'কেনা অনুমোদন', hint: 'অর্ডার আর মাল বুঝে নেওয়া পাস করা' }],
        },
    ],
    doctor: [
        {
            key: 'chamber', bn: 'চেম্বার ও সিরিয়াল', en: 'Chamber', tone: 'emerald',
            items: [
                { key: 'queue', bn: 'সিরিয়াল ডাকা ও সাজানো', hint: 'রোগী এলো, ভেতরে পাঠানো' },
                { key: 'schedule', bn: 'সময়সূচি বদলানো', hint: 'চেম্বারের দিন-সময়, ছুটি' },
                { key: 'vitals', bn: 'রোগীর মাপ লেখা', hint: 'প্রেশার, সুগার, ওজন' },
            ],
        },
        {
            key: 'patients', bn: 'রোগী', en: 'Patients', tone: 'sky',
            items: [
                { key: 'followups', bn: 'ফলো-আপ', hint: 'রোগীকে মনে করানো, খোঁজ নেওয়া' },
                { key: 'history', bn: 'রোগীর পুরো ইতিহাস দেখা', hint: 'আগের প্রেসক্রিপশন, রিপোর্ট', risky: true },
                { key: 'rx', bn: 'প্রেসক্রিপশন লেখা ও সই', hint: 'শুধু ডাক্তার — কখনো সহকারী নয়', locked: true },
            ],
        },
        {
            key: 'money', bn: 'টাকা', en: 'Money', tone: 'amber',
            items: [{ key: 'fees', bn: 'ফি নেওয়া ও আয় দেখা', hint: 'চেম্বারের ফি, অনলাইন আয়', risky: true }],
        },
    ],
    supplier: [
        {
            key: 'orders', bn: 'অর্ডার', en: 'Orders', tone: 'emerald',
            items: [
                { key: 'demand', bn: 'চাহিদা দেখা ও অফার', hint: 'ফার্মেসির চাওয়া ওষুধ' },
                { key: 'take_order', bn: 'অর্ডার নেওয়া', hint: 'দোকানে গিয়ে বা ফোনে' },
                { key: 'dispatch', bn: 'মাল পাঠানো', hint: 'চালান, ডেলিভারিতে দেওয়া' },
                { key: 'route', bn: 'ডেলিভারি রুট', hint: 'নিজের রুটের দোকান' },
            ],
        },
        {
            key: 'money', bn: 'টাকা', en: 'Money', tone: 'amber',
            items: [
                { key: 'collect', bn: 'টাকা তোলা', hint: 'দোকান থেকে বাকি আদায়' },
                { key: 'finance', bn: 'হিসাব ও টাকার পাতা', hint: 'পাওনা, খরচ, কোম্পানির হিসাব', risky: true },
                { key: 'view_cost', bn: 'কেনা দাম ও লাভ দেখা', hint: 'কোম্পানির রেট আর মার্জিন', risky: true },
            ],
        },
        {
            key: 'stock', bn: 'স্টক ও দোকান', en: 'Stock & shops', tone: 'sky',
            items: [
                { key: 'stock', bn: 'স্টক', hint: 'গুদামের মাল তোলা-নামানো' },
                { key: 'all_shops', bn: 'সব দোকান দেখা', hint: 'নিজের এলাকার বাইরেরও' },
                { key: 'messages', bn: 'মেসেজ', hint: 'ফার্মেসির সাথে কথা' },
            ],
        },
        {
            key: 'team', bn: 'টিম', en: 'Team', tone: 'violet',
            items: [{ key: 'team', bn: 'টিম ও টার্গেট', hint: 'MR-দের টার্গেট আর কাজ' }],
        },
    ],
    facility: [
        {
            key: 'front', bn: 'রিসেপশন', en: 'Front desk', tone: 'emerald',
            items: [
                { key: 'accept', bn: 'বুকিং গ্রহণ', hint: 'টেস্ট বা সেবার বুকিং' },
                { key: 'calls', bn: 'অ্যাম্বুলেন্স কল', hint: 'কল নেওয়া ও যাওয়া' },
            ],
        },
        {
            key: 'lab', bn: 'ল্যাব', en: 'Lab', tone: 'sky',
            items: [
                { key: 'sample', bn: 'নমুনা ও রেজাল্ট লেখা', hint: 'নমুনা নেওয়া, ল্যাবে পাঠানো' },
                { key: 'sign_report', bn: 'রিপোর্ট যাচাই ও সই', hint: 'শুধু প্যাথলজিস্ট', locked: true },
            ],
        },
        {
            key: 'money', bn: 'টাকা', en: 'Money', tone: 'amber',
            items: [{ key: 'money', bn: 'টাকা নেওয়া ও হিসাব', hint: 'বিল, ফেরত, দিনের হিসাব', risky: true }],
        },
    ],
    admin: [
        {
            key: 'people', bn: 'প্রতিষ্ঠান ও যাচাই', en: 'Accounts', tone: 'emerald',
            items: [
                { key: 'orgs', bn: 'প্রতিষ্ঠান দেখা ও বদলানো', hint: 'ফার্মেসি, সাপ্লায়ার, ডাক্তার' },
                { key: 'verification', bn: 'কাগজ যাচাই', hint: 'লাইসেন্স, BMDC, অনুমোদন' },
                { key: 'support', bn: 'সাপোর্ট টিকেট', hint: 'ইউজারের সমস্যা' },
            ],
        },
        {
            key: 'catalog', bn: 'ওষুধ ও কন্টেন্ট', en: 'Catalog', tone: 'sky',
            items: [
                { key: 'master', bn: 'ওষুধের লিস্ট', hint: 'নতুন ওষুধ, দাম, DGDA' },
                { key: 'community', bn: 'কমিউনিটি মডারেশন', hint: 'পোস্ট, রিপোর্ট, নিষেধ' },
                { key: 'marketplace', bn: 'মার্কেটপ্লেস', hint: 'অফার, ডিল' },
                { key: 'locations', bn: 'এলাকা ও লোকেশন', hint: 'বিভাগ, জেলা, এলাকা' },
            ],
        },
        {
            key: 'money', bn: 'টাকা', en: 'Money', tone: 'amber',
            items: [
                { key: 'billing', bn: 'বিলিং ও পেমেন্ট', hint: 'প্ল্যানের টাকা, রসিদ', risky: true },
                { key: 'fees', bn: 'ফি ও প্ল্যানের দাম বদলানো', hint: 'সব পোর্টালে প্রভাব পড়ে', risky: true },
            ],
        },
        {
            key: 'system', bn: 'রিপোর্ট ও সিস্টেম', en: 'System', tone: 'violet',
            items: [
                { key: 'reports', bn: 'রিপোর্ট', hint: 'প্ল্যাটফর্মের সংখ্যা' },
                { key: 'growth', bn: 'বৃদ্ধি ও পার্টনার', hint: 'লিড, পার্টনার, ক্যাম্পেইন' },
                { key: 'ai', bn: 'AI সেটিং', hint: 'AI-এর নিয়ম ও খরচ' },
                { key: 'system', bn: 'সিস্টেম সেটিং', hint: 'ব্যাকআপ, ইন্টিগ্রেশন', risky: true },
            ],
        },
    ],
};

/** Admin's own built-in roles (platform staff). The owner role "সুপার অ্যাডমিন" has everything and can't be edited. */
export const ADMIN_ROLES = [
    { key: 'super', bn: 'সুপার অ্যাডমিন', duty: 'সব কিছু — বদলানো যায় না', perms: '*' },
    { key: 'verifier', bn: 'যাচাইকারী', duty: 'নতুন প্রতিষ্ঠানের কাগজ যাচাই', perms: ['orgs', 'verification'] },
    { key: 'support', bn: 'সাপোর্ট', duty: 'ইউজারের সমস্যা, প্রতিষ্ঠানের তথ্য', perms: ['orgs', 'support'] },
    { key: 'catalog', bn: 'ওষুধ লিস্ট দেখাশোনা', duty: 'ওষুধ, দাম, DGDA', perms: ['master', 'locations'] },
    { key: 'moderator', bn: 'কমিউনিটি মডারেটর', duty: 'পোস্ট, রিপোর্ট, নিষেধ', perms: ['community'] },
    { key: 'accounts', bn: 'হিসাব', duty: 'বিলিং, রিপোর্ট', perms: ['billing', 'reports'] },
];

export const allKeys = (portal) => (CATALOG[portal] || []).flatMap((g) => g.items.map((i) => i.key));

/** perms '*' | string[] | { key: bool } → { key: bool } over the portal catalog. */
export function permMap(portal, perms) {
    const keys = allKeys(portal);
    if (perms === '*') return Object.fromEntries(keys.map((k) => [k, true]));
    if (Array.isArray(perms)) return Object.fromEntries(keys.map((k) => [k, perms.includes(k)]));
    return Object.fromEntries(keys.map((k) => [k, !!perms?.[k]]));
}
