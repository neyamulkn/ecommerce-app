// Owner: Agent L (role pages: Agent R). All public-landing copy + per-role data in one place.
// Every text is a [bangla, english] pair → render with `t(pair)` from parts.jsx (uses the store's L()).
// Claims about other products stay generic and fair: we describe categories (paper khata, delivery apps…), never named rivals' flaws.
// Anything not built yet is marked with `soon(...)` → the role page shows a small "শীঘ্রই" label instead of promising it.

import { Store, Stethoscope, HeartPulse, Truck, Sprout, Droplet, MessageCircle, FlaskConical, Handshake } from 'lucide-react';
import { SUPPORT } from '../lib/support';

/** Product name (demo: NKPharmix) — change it here only. */
export const BRAND = {
    name: 'NKPharmix',
    tagline: ['ওষুধ, ডাক্তার আর পরিবারের স্বাস্থ্য — আপনার এলাকায়, এক অ্যাপে', 'Medicines, doctors and your family’s health — local, in one app'],
    supportPhone: '০১৭২৩-৮২৬৩৪০',
    supportPhoneNote: null, // one number for call + WhatsApp (owner's support line, lib/support.js) — change in one place later
    whatsapp: SUPPORT.whatsapp, // real number (owner) — links via supportWhatsApp() in lib/support.js
    supportHours: ['সকাল ৯টা – রাত ১০টা, প্রতিদিন', '9 am – 10 pm, every day'],
    email: 'help@example.com',
};

/** Hero quick picks for the medicine search (ids from src/mock/data.js). */
export const POPULAR_MEDICINES = [2, 3, 8, 7, 12];

/** Demo visitor location (the demo network sits around Mirpur, Dhaka). */
export const DEMO_AREA = ['মিরপুর ১০, ঢাকা', 'Mirpur 10, Dhaka'];
/** Pharmacies further than this are not "nearby" in the hero search. */
export const NEARBY_KM = 10;

export const HERO = {
    kicker: ['বাংলাদেশের ফার্মেসি ও স্বাস্থ্য নেটওয়ার্ক', 'Bangladesh’s pharmacy & health network'],
    title: ['কোন ওষুধ খুঁজছেন?', 'Which medicine do you need?'],
    sub: ['কাছের কোন দোকানে আছে, কত দামে — বের হওয়ার আগেই দেখে নিন।', 'See which nearby shop has it and at what price — before you leave home.'],
    placeholder: ['ওষুধের নাম লিখুন — যেমন নাপা বা প্যারাসিটামল', 'Type a medicine — e.g. Napa or Paracetamol'],
};

export const HERO_CHIPS = [
    { icon: Stethoscope, label: ['ডাক্তার খুঁজুন', 'Find a doctor'], to: '/patient/doctors?tab=find' },
    { icon: Droplet, label: ['রক্ত দরকার', 'Need blood'], to: '/community/blood' },
    { icon: MessageCircle, label: ['স্বাস্থ্য প্রশ্ন', 'Ask a health question'], to: '/community' },
];

/** Role chooser on the landing page + data for /for/:role. tone = static Tailwind classes. */
export const ROLES = [
    {
        key: 'patient', icon: HeartPulse, tone: 'bg-rose-50 text-rose-700 ring-rose-100',
        label: ['রোগী / পরিবার', 'Patient / family'],
        promise: ['ওষুধ কোথায় আছে দেখুন, ডোজ মনে রাখুন, পরিবারের সব রিপোর্ট এক জায়গায়', 'Find medicine nearby, never miss a dose, keep the family’s records together'],
    },
    {
        key: 'pharmacy', icon: Store, tone: 'bg-brand-50 text-brand-800 ring-brand-100',
        label: ['ফার্মেসি মালিক', 'Pharmacy owner'],
        promise: ['আসল লাভ জানুন, মেয়াদ-লস ও বাকি কমান — ১০ মিনিটে চালু', 'Know your real profit, cut expiry loss and dues — live in 10 minutes'],
    },
    {
        key: 'doctor', icon: Stethoscope, tone: 'bg-sky-50 text-sky-700 ring-sky-100',
        label: ['ডাক্তার', 'Doctor'],
        promise: ['১ মিনিটে পরিষ্কার Rx, রোগী ফলো-আপে ফেরে, ওষুধ কিনল কিনা জানুন', 'Clear Rx in a minute, patients return for follow-up, know if medicine was bought'],
    },
    {
        key: 'rural', icon: Sprout, tone: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
        label: ['পল্লী চিকিৎসক', 'Rural health provider'],
        promise: ['কঠিন রোগীতে বিশেষজ্ঞের সাহায্য, সঠিক রেফার, রোগী আবার আপনার কাছে ফেরে', 'Specialist help on hard cases, the right referral, and patients come back to you'],
    },
    {
        key: 'supplier', icon: Truck, tone: 'bg-amber-50 text-amber-800 ring-amber-100',
        label: ['সাপ্লায়ার / কোম্পানি', 'Supplier / company'],
        promise: ['আসল চাহিদা দেখুন, অর্ডার ও বাকি এক খাতায় — SR খরচ কমান', 'See real demand, orders and dues in one ledger — lower field cost'],
    },
    {
        key: 'lab', icon: FlaskConical, tone: 'bg-violet-50 text-violet-700 ring-violet-100',
        label: ['ল্যাব ও ডায়াগনস্টিক', 'Lab & diagnostics'],
        promise: ['টেস্টের দাম দেখান, ফার্মেসি-ডাক্তার-রোগী থেকে বুকিং পান, রিপোর্ট সরাসরি রোগীর অ্যাপে', 'Show your test prices, get bookings from pharmacies, doctors and patients, send reports straight to the patient'],
    },
    {
        key: 'partner', icon: Handshake, tone: 'bg-orange-50 text-orange-700 ring-orange-100',
        label: ['এলাকার পার্টনার / এজেন্ট', 'Area partner / agent'],
        promise: ['এলাকার ফার্মেসি যুক্ত করুন — প্রথম মাসের ৩০%, তারপর ১২ মাস প্রতি মাসে ১০%, মাসের লক্ষ্যে বোনাস', 'Bring local pharmacies on board — 30% of the first month, then 10% every month for 12 months, plus target bonuses'],
    },
];
export const roleByKey = (key) => ROLES.find((r) => r.key === key);

/**
 * The "কার জন্য কী আছে" hub (/for): one card per role — what you can do, how you earn (or what you gain), cost and
 * what you need to join. Money words stay honest: undecided numbers are marked sample (নমুনা), nothing is promised
 * that the product does not do. `earnKind`: 'earn' = it brings money · 'gain' = it saves time/money (patients).
 */
export const ROLE_HUB = {
    patient: {
        do: [['ডাক্তার খুঁজে সিরিয়াল, বাড়ি থেকে লাইন দেখা', 'Find a doctor, book, watch the queue from home'], ['কাছের কোন দোকানে ওষুধ আছে', 'Which nearby shop has your medicine'], ['পরিবারের সবার ওষুধের সময় আর রিপোর্ট', 'Everyone’s medicine times and reports']],
        earnKind: 'gain',
        earn: ['লাইনে বসে থাকা, ঘোরাঘুরি আর ভুলে যাওয়া ডোজ — সব কমে', 'Less waiting, fewer wasted trips, fewer missed doses'],
        cost: ['মূল সব কাজ ফ্রি · চাইলে Plus ৳৯৯/মাস', 'Everything essential is free · optional Plus ৳99/month'],
        need: ['শুধু একটা ফোন নম্বর', 'Just a phone number'],
        join: ['ফ্রি শুরু করুন', 'Start free'],
    },
    pharmacy: {
        do: [['বিক্রি, স্টক, বাকি — এক ফোনে', 'Sales, stock and dues on one phone'], ['মেয়াদ শেষের আগেই সতর্কতা, সাপ্লায়ারকে ফেরত', 'Expiry alerts in time, returns to suppliers'], ['অনলাইন অর্ডার, মাসিক ওষুধের প্যাকেট', 'Online orders and monthly medicine packets']],
        earnKind: 'earn',
        earn: ['ওষুধ খুঁজে নতুন কাস্টমার আসে · মাসিক প্যাকেটে নিয়মিত বিক্রি · ল্যাব বুকিংয়ে ফি · মেয়াদ-লস ও বাকি কমে লাভ বাঁচে', 'New customers from medicine search · steady monthly packets · a fee on lab bookings · less expiry loss and fewer unpaid dues'],
        cost: ['১৪ দিন সব ফ্রি, তারপর মাসিক প্ল্যান (নমুনা ৳৫০০ থেকে)', '14 days free, then a monthly plan (sample: from ৳500)'],
        need: ['ড্রাগ লাইসেন্স (যাচাই ব্যাজের জন্য)', 'Drug licence (for the verified badge)'],
        join: ['১৪ দিন ফ্রি চালু করুন', 'Start 14 days free'],
    },
    doctor: {
        do: [['সিরিয়াল আর লাইভ লাইন — চেম্বারে ও অনলাইনে', 'Serials and a live queue — chamber and online'], ['১ মিনিটে পরিষ্কার প্রেসক্রিপশন', 'A clear prescription in a minute'], ['ফলো-আপ নিজে থেকে মনে করানো', 'Follow-ups reminded automatically']],
        earnKind: 'earn',
        earn: ['অনলাইনে রোগী দেখার ফি সরাসরি আপনার · প্রোফাইল দেখে নতুন রোগী · ফলো-আপে রোগী ফেরে · পল্লী চিকিৎসকের রেফার', 'Online consult fees go straight to you · new patients from your profile · patients return for follow-up · referrals from rural providers'],
        cost: ['প্রোফাইল, সিরিয়াল, প্রেসক্রিপশন ফ্রি', 'Profile, serials and prescriptions are free'],
        need: ['BM&DC নম্বর', 'BM&DC number'],
        join: ['ফ্রি প্রোফাইল খুলুন', 'Open a free profile'],
    },
    rural: {
        do: [['কঠিন রোগীতে বিশেষজ্ঞের লিখিত পরামর্শ', 'Written specialist advice on hard cases'], ['সঠিক জায়গায় রেফার, রেকর্ড সাথে যায়', 'The right referral, with the record'], ['রোগীর রেকর্ড আর ফলো-আপের লিস্ট', 'Patient records and a follow-up list']],
        earnKind: 'gain',
        earn: ['রেফার করা রোগী আবার আপনার কাছেই ফেরে · যাচাই করা ব্যাজে এলাকায় ভরসা বাড়ে', 'Referred patients come back to you · a verified badge builds trust locally'],
        cost: ['ফ্রি', 'Free'],
        need: ['প্রশিক্ষণের সনদ (ব্যাজের জন্য)', 'Training certificate (for the badge)'],
        join: ['ফ্রি প্রোফাইল খুলুন', 'Open a free profile'],
    },
    supplier: {
        do: [['এলাকার দোকানের আসল চাহিদা দেখা', 'See real demand from local shops'], ['অর্ডার নেওয়া — এক চাপে "আগের মতো"', 'Take orders — “same as last time” in one tap'], ['MR রুট আর বাকি আদায়', 'MR routes and collecting dues']],
        earnKind: 'earn',
        earn: ['নতুন দোকান খুঁজে পান · নিয়মিত অর্ডার বাড়ে · বাকি দ্রুত আদায় হয় · ঘোরাঘুরির খরচ কমে', 'Find new shops · more repeat orders · dues collected faster · less travel cost'],
        cost: ['ফ্রি শুরু · টিম ও কয়েক জেলার প্ল্যান (দাম চূড়ান্ত নয়)', 'Free to start · team and multi-district plans (prices not final)'],
        need: ['ট্রেড লাইসেন্স', 'Trade licence'],
        join: ['ফ্রি শুরু করুন', 'Start free'],
    },
    lab: {
        do: [['টেস্টের দাম আর সময় নিজের পাতায়', 'Your test prices and times on your own page'], ['ফার্মেসি, ডাক্তার, রোগী থেকে বুকিং', 'Bookings from pharmacies, doctors and patients'], ['রিপোর্ট সরাসরি রোগীর অ্যাপে', 'Reports straight to the patient’s app']],
        earnKind: 'earn',
        earn: ['এলাকার ফার্মেসি আর ডাক্তার থেকে নিয়মিত নতুন বুকিং · বাসা থেকে নমুনা নেওয়ার ফি · ভালো রিভিউে আরও রোগী', 'Steady new bookings from local pharmacies and doctors · home-collection fees · more patients from good reviews'],
        cost: ['লিস্টে থাকা ফ্রি · ফার্মেসি বুকিং দিলে ছোট ফি, মাসে একবার', 'Listing is free · a small fee per pharmacy booking, settled monthly'],
        need: ['ল্যাবের লাইসেন্স', 'Lab licence'],
        join: ['ফ্রি লিস্টে যুক্ত হোন', 'List your lab free'],
    },
    partner: {
        do: [['এলাকার দোকান খুঁজে ফোনেই ডেমো দেখানো', 'Find local shops and demo the app on your phone'], ['চালু করতে সাহায্য — প্রথম বিক্রি পর্যন্ত', 'Help them start — up to their first sale'], ['নিজের সহকারী এজেন্টের টিম', 'Your own team of assistant agents']],
        earnKind: 'earn',
        earn: ['দোকান প্রথম মাসের টাকা দিলে ৩০% (Starter ৳৫০০ → ৳১৫০) · তারপর ১২ মাস প্রতি মাসে ১০% (৳৫০/মাস) · এক মাসে ৫টা দোকানে ৳৫০০, ১০টায় ৳১,৫০০ বোনাস। নমুনা: মাসে ১০টা দোকান আনলে ১২তম মাসে প্রায় ৳৮,৫০০।', '30% when a shop pays its first month (Starter ৳500 → ৳150) · then 10% every month for 12 months (৳50/month) · a ৳500 bonus for 5 shops in a month, ৳1,500 for 10. Sample: 10 shops a month → about ৳8,500 in month 12.'],
        cost: ['পার্টনার হতে কোনো টাকা লাগে না', 'No fee to become a partner'],
        need: ['NID আর bKash নম্বর (যাচাই)', 'NID and a bKash number (verified)'],
        join: ['পার্টনার হতে আবেদন', 'Apply as a partner'],
    },
};

/** Trust & safety on the homepage — plain statements, no icons needed. */
export const TRUST = {
    title: ['ভরসার জায়গাগুলো', 'What you can rely on'],
    items: [
        { title: ['যাচাই করার পরেই ব্যাজ', 'A badge only after checks'], text: ['ডাক্তারের BMDC নম্বর, ফার্মেসির ড্রাগ লাইসেন্স, সাপ্লায়ারের কাগজ — দেখে তবেই সবুজ টিক।', 'A doctor’s BMDC number, a pharmacy’s drug licence, a supplier’s papers — checked before the green tick.'] },
        { title: ['আপনার ডেটা আপনারই', 'Your data stays yours'], text: ['আপনার অনুমতি ছাড়া কেউ আপনার প্রেসক্রিপশন বা দোকানের হিসাব দেখে না। যখন খুশি Excel/PDF-এ নামিয়ে নিন।', 'Nobody sees your prescriptions or shop accounts without your consent. Export to Excel/PDF any time.'] },
        { title: ['ডাক্তারের বিকল্প নয়', 'Not a replacement for a doctor'], text: ['এখানের তথ্য আর কমিউনিটির উত্তর শুধু সাহায্যের জন্য। চিকিৎসার সিদ্ধান্ত সবসময় রেজিস্টার্ড ডাক্তারের। AI কোনো কিছু নিজে ঠিক করে না।', 'Information and community answers here only help. Treatment decisions stay with a registered doctor. AI never decides on its own.'] },
        { title: ['সাধারণ ফোনে, দুর্বল নেটেও', 'Basic phones, weak internet'], text: ['সাধারণ Android ফোনেও চলে, দুর্বল 3G/4G-তেও — ডেটাও খুব কম লাগে। নেট পুরো চলে গেলেও বিক্রি চালু রাখার সুবিধা আসছে (শীঘ্রই)।', 'Runs on basic Android phones and weak 3G/4G, using little data. Selling with no internet at all is coming soon.'] },
        { title: ['বাংলায়, মানুষের সাথে কথা', 'A real person, in Bangla'], text: ['ফোন করলে মানুষ ধরবে — সকাল ৯টা থেকে রাত ১০টা।', 'Call and a person answers — 9 am to 10 pm.'] },
    ],
};

export const COMMUNITY = {
    title: ['হেলথ কমিউনিটি', 'Health community'],
    sub: ['এলাকার মানুষ, যাচাই করা ডাক্তার আর ফার্মেসি — প্রশ্ন করুন, অভিজ্ঞতা জানুন', 'Neighbours, verified doctors and pharmacies — ask, and learn from real experience'],
};

export const INSTALL = {
    title: ['ফোনে অ্যাপ হিসেবে রাখুন', 'Keep it on your phone as an app'],
    sub: ['Play Store লাগবে না, ২ MB-এর কম জায়গা — হোম স্ক্রিনে একটা আইকন', 'No Play Store, under 2 MB — just an icon on your home screen'],
    android: ['Android (Chrome): উপরের ⋮ মেনু → "Add to Home screen" / "Install app"', 'Android (Chrome): ⋮ menu → “Add to Home screen” / “Install app”'],
    iphone: ['iPhone (Safari): নিচের Share বাটন → "Add to Home Screen"', 'iPhone (Safari): Share button → “Add to Home Screen”'],
};

/** Plan block note (prices come from the pharmacy plan list in the store slices). */
export const PRICE_NOTE = ['দাম চূড়ান্ত নয় — প্রোটোটাইপের নমুনা দাম', 'Prices not final — sample prototype prices'];

/* ================================================================ role pages (/for/:role) */

/** A list item that is not built yet → rendered with a small "শীঘ্রই" label. */
const soon = (bn, en) => ({ text: [bn, en], soon: true });

/** Shared role-page labels. */
export const ROLE_UI = {
    tour: ['২ মিনিটে দেখে নিন', 'See it in 2 minutes'],
    soon: ['শীঘ্রই', 'Coming soon'],
    soloTitle: ['প্রথম দিন থেকেই যা পাবেন', 'What you get from day one'],
    soloSub: ['এলাকায় আর কেউ যোগ না দিলেও এগুলো কাজ করবে', 'These work even if nobody else nearby joins'],
    networkTitle: ['এলাকায় সবাই যুক্ত হলে বাড়তি যা পাবেন', 'Extra you get as your area joins'],
    networkSub: ['যত বেশি দোকান, ডাক্তার আর পরিবার যুক্ত হবে, তত বেশি', 'The more shops, doctors and families join, the more you get'],
    stepsTitle: ['শুরু করতে তিনটা ধাপ', 'Three steps to start'],
    beforeAfterTitle: ['আগে যেভাবে চলত, এখন যেভাবে চলবে', 'How it worked before, how it works now'],
    before: ['আগে', 'Before'],
    now: ['এখন', 'Now'],
    trustKicker: ['নতুন সাইটে যা জানতে চান', 'What you’d want to know first'],
    trustTitle: ['খরচ, তথ্য আর সাহায্য — খোলাখুলি', 'Cost, data and help — plainly'],
    cost: ['খরচ', 'Cost'],
    data: ['আপনার তথ্য কে দেখতে পারে', 'Who can see your data'],
    help: ['সাহায্য লাগলে', 'If you need help'],
    company: ['আমরা কারা', 'Who we are'],
    companyText: ['প্রতিষ্ঠানের ঠিকানা, ট্রেড লাইসেন্স নম্বর ও দায়িত্বপ্রাপ্ত ব্যক্তির নাম — চূড়ান্ত অ্যাপে এখানে থাকবে।', 'Company address, trade licence number and the responsible person — shown here in the final app.'],
    faqTitle: ['যা সবাই জিজ্ঞেস করেন', 'What people usually ask'],
    others: ['অন্য কারও জন্য দেখছেন?', 'Looking for someone else?'],
};

const FAQ_COMMON = {
    data: { q: ['আমার তথ্য কি নিরাপদ?', 'Is my data safe?'], a: ['হ্যাঁ। তথ্য এনক্রিপ্ট করে রাখা হয়, শুধু আপনি আর আপনি যাকে অনুমতি দেবেন সে দেখবে। যখন খুশি পুরো তথ্য Excel/PDF-এ নামিয়ে নিতে পারবেন।', 'Yes. Data is stored encrypted; only you and the people you allow can see it. You can export everything to Excel/PDF at any time.'] },
    internet: { q: ['নেট দুর্বল হলে চলবে?', 'Will it work on a weak connection?'], a: ['হ্যাঁ। অ্যাপ হালকা — সাধারণ Android ফোনে, দুর্বল 3G/4G-তেও চলে, ডেটাও খুব কম খরচ হয়। নেট পুরো চলে গেলেও কাজ চালিয়ে যাওয়ার সুবিধা আসছে (শীঘ্রই)।', 'Yes. The app is light — it runs on basic Android phones and weak 3G/4G, using very little data. Keeping work going with no internet at all is coming soon.'] },
    bangla: { q: ['পুরোটা কি বাংলায়?', 'Is it all in Bangla?'], a: ['হ্যাঁ, পুরো অ্যাপ বাংলায়। চাইলে এক ট্যাপে English করা যায়। ওষুধের নাম যেমন লেখা থাকে তেমনই থাকবে।', 'Yes, the whole app is in Bangla with a one-tap English switch. Medicine names stay as printed.'] },
    cancel: { q: ['পরে বন্ধ করতে চাইলে?', 'Can I stop later?'], a: ['যেকোনো দিন বন্ধ করতে পারবেন, কোনো চুক্তি নেই। বন্ধের আগে আপনার সব তথ্য নামিয়ে নিন।', 'Stop any day, no contract. Download all your data before you leave.'] },
};

/**
 * Per-role page content for /for/:role.
 * hero.titleB gets the hand-drawn underline. signature.kind picks the role's own section (see role/Signature.jsx).
 */
export const ROLE_PAGES = {
    pharmacy: {
        hero: {
            kicker: ['ফার্মেসি মালিকদের জন্য', 'For pharmacy owners'],
            titleA: ['দোকানের আসল লাভ জানুন —', 'Know your shop’s real profit —'],
            titleB: ['খাতা ছাড়াই', 'without the khata'],
            sub: ['বিক্রি, স্টক, মেয়াদ, বাকি আর স্টাফের ক্যাশ — সব এক ফোনে। ওষুধ না থাকলেও কাস্টমার ফিরে যায় না।', 'Sales, stock, expiry, dues and staff cash — all on one phone. Customers don’t walk away when you’re out of stock.'],
            cta: { label: ['১৪ দিন ফ্রি চালু করুন', 'Start 14 days free'], to: '/login' },
            demo: '/pharmacy',
            note: ['কার্ড লাগবে না · ১০ মিনিটে চালু · তারপর ৳৫০০/মাস থেকে', 'No card needed · live in 10 minutes · then from ৳500/month'],
            annot: ['বিক্রি করলেই আজকের লাভ', 'Today’s profit, as you sell'],
        },
        pains: {
            title: ['দোকান চালাতে যে ঝামেলাগুলো রোজ হয়', 'The hassles of running a shop, every day'],
            sub: ['মালিকদের মুখে যা সবচেয়ে বেশি শুনি', 'What owners tell us most'],
            items: [
                { said: ['“মাস শেষে আসল লাভ কত — বুঝি না।”', '“I can’t tell my real profit at month end.”'], fix: ['প্রতিটা বিক্রিতে কেনা দাম ধরে আজকের লাভ সাথে সাথে দেখায়।', 'Every sale counts its purchase cost, so today’s profit shows instantly.'] },
                { said: ['“মেয়াদ পেরিয়ে ওষুধ ফেলে দিতে হয়।”', '“Medicines expire on the shelf.”'], fix: ['মেয়াদ শেষের ৯০ দিন আগে সতর্কতা, আগে-মেয়াদ-আগে-বিক্রি, সাপ্লায়ারকে ফেরতের ক্লেইম।', 'Alert 90 days before expiry, first-expiry-first-out, return claims to the supplier.'] },
                { said: ['“দিন শেষে ক্যাশে টাকা কম-বেশি হয়।”', '“The cash never matches at day end.”'], fix: ['প্রতি ক্যাশিয়ারের আলাদা হিসাব, দিন-শেষে এক ট্যাপে ক্যাশ মেলান।', 'A separate till per cashier, one-tap day close.'] },
                { said: ['“বাকির টাকা আর ওঠে না।”', '“Dues never get collected.”'], fix: ['কার কাছে কত বাকি এক লিস্টে, ভদ্র SMS রিমাইন্ডার, bKash-এ টাকা আদায়।', 'Who owes what in one list, polite SMS reminders, pay by bKash.'] },
                { said: ['“ওষুধ না থাকলে কাস্টমার অন্য দোকানে চলে যায়।”', '“Out of stock means the customer leaves.”'], fix: ['চাহিদা লিখে রাখুন, কাছের দোকান থেকে আনান বা সাপ্লায়ারকে আজই অর্ডার।', 'Log the demand, borrow from a nearby shop or order from a supplier today.'] },
                { said: ['“স্টাফ কী বিক্রি করল, কত ছাড় দিল — জানি না।”', '“I don’t know what staff sold or discounted.”'], fix: ['প্রতি স্টাফের অনুমতি আলাদা, ছাড়ের সীমা, সব কাজের রেকর্ড।', 'Per-staff permissions, discount limits, every action recorded.'] },
            ],
        },
        signature: {
            kind: 'day',
            kicker: ['সকাল থেকে রাত', 'Morning to night'],
            title: ['দোকানের একটা দিন', 'A day at the shop'],
            sub: ['শাটার তোলা থেকে রাতে হিসাব মেলানো পর্যন্ত — অ্যাপ কোথায় কাজে লাগে', 'From opening the shutter to closing the books — where the app helps'],
            steps: [
                { time: ['সকাল ৯টা', '9 am'], title: ['দোকান খোলা', 'Opening up'], text: ['ফোন খুললেই আজ কী দেখতে হবে — কোন ওষুধ ফুরিয়েছে, কোনটার মেয়াদ কাছে।', 'Open the phone and see what needs you today — what ran out, what expires soon.'], chip: ['Monas 10 — ২২ দিনে মেয়াদ শেষ', 'Monas 10 — expires in 22 days'], tone: 'rose' },
                { time: ['দুপুর ১২টা', '12 noon'], title: ['বিক্রি', 'Selling'], text: ['নাম বা বারকোডে বিক্রি; বক্স-স্ট্রিপ-পিসের হিসাব নিজে থেকে। লাভ সাথে সাথে।', 'Sell by name or barcode; box/strip/piece maths done for you. Profit right away.'], chip: ['Napa Extra ×২ স্ট্রিপ · ৳৬০ · লাভ ৳১১', 'Napa Extra ×2 strips · ৳60 · profit ৳11'], tone: 'brand' },
                { time: ['বিকেল ৩টা', '3 pm'], title: ['মাল এল', 'Stock arrives'], text: ['সাপ্লায়ারের চালান মিলিয়ে মাল রিসিভ; স্টক আর কেনা দাম নিজে থেকে আপডেট।', 'Check the supplier’s challan and receive; stock and cost update by themselves.'], chip: ['চালান #১০৪২ · ১৮ লাইন মিলেছে', 'Challan #1042 · 18 lines matched'], tone: 'sky' },
                { time: ['সন্ধ্যা ৬টা', '6 pm'], title: ['বাকি আদায়', 'Collecting dues'], text: ['কার কাছে কত বাকি এক লিস্টে; এক ট্যাপে ভদ্র SMS, bKash-এ টাকা আদায়।', 'Who owes what in one list; a polite SMS in one tap, paid by bKash.'], chip: ['রোকেয়া বেগম · ৳১,২৫০ · SMS গেছে', 'Rokeya Begum · ৳1,250 · SMS sent'], tone: 'amber' },
                { time: ['রাত ১০টা', '10 pm'], title: ['দিনশেষে লাভ', 'The day’s profit'], text: ['ক্যাশিয়ারের ক্যাশ মিলিয়ে দিন বন্ধ — আজকের বিক্রি, খরচ আর আসল লাভ।', 'Match each till and close the day — today’s sales, costs and real profit.'], chip: ['বিক্রি ৳১৮,৪৫০ · লাভ ৳২,৯৬০', 'Sales ৳18,450 · profit ৳2,960'], tone: 'emerald' },
            ],
        },
        solo: [
            ['দ্রুত বিক্রির স্ক্রিন — বারকোড বা নাম লিখে, বক্স/স্ট্রিপ/পিস সব হিসাব নিজে', 'A fast sales screen — by barcode or name; box/strip/piece maths done for you'],
            ['স্টক, মেয়াদ, বাকি, খরচ আর আজকের লাভ এক স্ক্রিনে', 'Stock, expiry, dues, expenses and today’s profit on one screen'],
            ['স্টাফের আলাদা লগইন, অনুমতি আর ক্যাশের হিসাব', 'Separate staff logins, permissions and till counts'],
            ['কেনার চালানের ছবি তুললেই লাইন তৈরি (AI Scan, ঐচ্ছিক — আলাদা দাম)', 'Snap a purchase invoice and lines are filled in (AI Scan, optional add-on)'],
            soon('নেট ছাড়াও বিক্রি — নেট এলে নিজে থেকে মিলে যাবে', 'Sell with no internet — syncs when the net is back'),
        ],
        network: [
            ['কাছের রোগীরা দেখে আপনার দোকানে ওষুধ আছে, তারপর আসে (কতটুকু দেখাবেন, আপনি ঠিক করবেন)', 'Nearby patients see you have it, then walk in (you choose how much to show)'],
            ['ডাক্তারের ডিজিটাল Rx সরাসরি আপনার কাছে — হাতের লেখা পড়ার ঝামেলা নেই', 'Doctors’ digital Rx come straight to you — no handwriting to decode'],
            ['এক ট্যাপে সাপ্লায়ারদের চাহিদা পাঠান, কয়েকজনের অফার মিলিয়ে দেখুন', 'Send demand to suppliers in one tap and compare offers'],
            ['আশেপাশের ফার্মেসি থেকে জরুরি ওষুধ ধার বা রিজার্ভ', 'Borrow or reserve urgent stock from nearby pharmacies'],
        ],
        steps: [
            { title: ['ফোন নম্বর দিয়ে খুলুন', 'Sign up with your phone'], text: ['OTP দিয়ে লগইন — কোনো পাসওয়ার্ড মনে রাখতে হবে না।', 'Log in with an OTP — no password to remember.'] },
            { title: ['ওষুধের লিস্ট আনুন', 'Bring your medicine list'], text: ['Excel আপলোড করুন বা বিক্রির সময় একটা একটা যোগ করুন।', 'Upload Excel, or add items one by one as you sell.'], soon: ['১০,০০০+ ওষুধের তৈরি লিস্ট', 'A ready list of 10,000+ medicines'] },
            { title: ['প্রথম বিক্রি করুন', 'Make your first sale'], text: ['প্রথম দিন থেকেই লাভ আর স্টক দেখা শুরু।', 'See profit and stock from day one.'] },
        ],
        beforeAfter: [
            { label: ['খাতা / Excel', 'Khata / Excel'], before: ['লিখতে সময় লাগে, ভুল হয়; মেয়াদ বা লাভ আলাদা করে বের করতে হয়।', 'Slow to write, error-prone; expiry and profit need separate work.'], now: ['বিক্রি করলেই স্টক, লাভ আর মেয়াদ নিজে থেকে আপডেট।', 'Every sale updates stock, profit and expiry by itself.'] },
            { label: ['সাধারণ দোকানের সফটওয়্যার', 'General shop software'], before: ['প্রায়ই শুধু কম্পিউটারে চলে, ওষুধের বক্স-স্ট্রিপ-মেয়াদ বোঝে না।', 'Often computer-only, and doesn’t understand box/strip/expiry.'], now: ['ফোনেই চলে, ফার্মেসির জন্যই বানানো।', 'Runs on a phone, built for pharmacies.'] },
            { label: ['অনলাইন ডেলিভারি অ্যাপ', 'Online delivery apps'], before: ['ওরা নিজেরাই ওষুধ বেচে — আপনার কাস্টমার ওদের হয়ে যায়।', 'They sell medicine themselves — your customer becomes theirs.'], now: ['আমরা নিজে ওষুধ বিক্রি করি না — কাস্টমার আপনার দোকানেই আসে।', 'We don’t sell medicine — customers come to your shop.'] },
        ],
        trust: {
            plans: true,
            data: ['বিক্রি, লাভ আর কাস্টমারের হিসাব দেখেন শুধু আপনি আর যে স্টাফকে অনুমতি দেবেন। রোগীরা শুধু দেখে ওষুধ “আছে / নেই” — চাইলে সেটাও বন্ধ রাখতে পারেন। সাপ্লায়ার আপনার বিক্রির হিসাব দেখে না।', 'Only you and the staff you allow see sales, profit and customer accounts. Patients only see “in stock / not” — and you can switch that off. Suppliers never see your sales.'],
            help: ['ফোনে ও ভিডিওতে বাংলায় শেখানো হয়; দরকারে আমাদের লোক দোকানে আসবে।', 'We train by phone and video in Bangla, and can visit your shop if needed.'],
        },
        calculator: true,
        faq: [
            { q: ['খরচ কত, পরে কি দাম বাড়বে?', 'What does it cost — will it go up?'], a: ['প্রথম ১৪ দিন পুরো ফ্রি, কার্ড লাগবে না। তারপর ৳৫০০, ৳১,০০০ বা ৳১,৫০০/মাসের যেকোনো একটা প্যাকেজ — bKash, নগদ বা কার্ডে। এগুলো প্রোটোটাইপের নমুনা দাম; চূড়ান্ত দাম চালুর আগে জানানো হবে, আর দাম বদলালে অন্তত এক মাস আগে জানাব।', 'The first 14 days are free, no card needed. Then one plan of ৳500, ৳1,000 or ৳1,500 a month — by bKash, Nagad or card. These are sample prototype prices; final prices are announced before launch, and any change is notified at least a month ahead.'] },
            { q: ['নেট চলে গেলে কি বিক্রি থেমে যাবে?', 'Will selling stop if the internet goes?'], a: ['এখন বিক্রির জন্য নেট লাগে, তবে অ্যাপ হালকা — দুর্বল 3G/4G-তেও চলে। নেট ছাড়া বিক্রি চালু রাখার সুবিধা আসছে (শীঘ্রই); তখন নেট এলে সব নিজে থেকে মিলে যাবে।', 'Today selling needs the internet, but the app is light and runs on weak 3G/4G. Selling with no internet is coming soon; it will sync by itself when the net is back.'] },
            { q: ['আমার স্টাফ কি চালাতে পারবে?', 'Can my staff use it?'], a: ['হ্যাঁ। ক্যাশিয়ারের জন্য শুধু বিক্রির সহজ স্ক্রিন। ফোনে ও ভিডিওতে বাংলায় শেখানো হয়, দরকারে আমাদের লোক দোকানে আসবে।', 'Yes. Cashiers get a simple sales-only screen. We train by phone and video in Bangla, and can visit your shop if needed.'] },
            { q: ['আমার দোকানের হিসাব কি অন্য কেউ দেখবে?', 'Will anyone else see my shop’s accounts?'], a: ['না। লাভ, বিক্রি আর বাকির হিসাব শুধু আপনি আর আপনার অনুমতি পাওয়া স্টাফ দেখে। রোগীরা শুধু “আছে / নেই” দেখে, সেটাও আপনি বন্ধ রাখতে পারেন।', 'No. Profit, sales and dues are seen only by you and staff you allow. Patients only see “in stock / not”, and you can turn that off.'] },
            FAQ_COMMON.bangla,
            FAQ_COMMON.cancel,
        ],
    },

    doctor: {
        hero: {
            kicker: ['ডাক্তারদের জন্য', 'For doctors'],
            titleA: ['১ মিনিটে পরিষ্কার প্রেসক্রিপশন, রোগী', 'A clear prescription in a minute — and patients'],
            titleB: ['ফলো-আপে ফেরে', 'come back'],
            sub: ['ডিজিটাল Rx, সিরিয়াল, ফলো-আপ রিমাইন্ডার আর রোগীর আগের ইতিহাস — চেম্বারে বা অনলাইনে।', 'Digital Rx, serials, follow-up reminders and patient history — in the chamber or online.'],
            cta: { label: ['ফ্রি প্রোফাইল খুলুন', 'Open a free profile'], to: '/doctor' },
            demo: '/doctor',
            note: ['প্রোফাইল ও Rx ফ্রি · BMDC যাচাই করে ব্যাজ', 'Profile and Rx free · badge after BMDC check'],
            annot: ['আজকের সিরিয়াল আর ফলো-আপ এক নজরে', 'Today’s serials and follow-ups at a glance'],
        },
        pains: {
            title: ['চেম্বারে যা সময় খায়', 'What eats your chamber time'],
            sub: ['ডাক্তারদের মুখে যা সবচেয়ে বেশি শুনি', 'What doctors tell us most'],
            items: [
                { said: ['“হাতে Rx লিখতে সময় লাগে, ফার্মেসি ভুল পড়ে।”', '“Handwritten Rx is slow and gets misread.”'], fix: ['টেমপ্লেট আর ওষুধের লিস্ট থেকে ১ মিনিটে ছাপা-পরিষ্কার Rx।', 'Templates and a medicine list give a clean Rx in a minute.'] },
                { said: ['“সিরিয়াল নিয়ে চেম্বারে ভিড় আর হইচই।”', '“The chamber is crowded over serials.”'], fix: ['অনলাইন সিরিয়াল — রোগী কখন আসবে আগেই জানে, সহকারী এক স্ক্রিনে সামলান।', 'Online serials — patients know when to come; your assistant runs one screen.'] },
                { said: ['“আগের রিপোর্ট রোগী আনতে ভুলে যায়।”', '“Patients forget their old reports.”'], fix: ['রোগীর অনুমতিতে আগের Rx ও রিপোর্ট এক জায়গায়।', 'With the patient’s consent, past Rx and reports in one place.'] },
                { said: ['“রোগী ফলো-আপে আর আসে না।”', '“Patients don’t come back for follow-up.”'], fix: ['ফলো-আপের দিন রোগী নিজে রিমাইন্ডার পায়, আপনি লিস্ট দেখেন।', 'Patients get a reminder on the day; you see the list.'] },
                { said: ['“ওষুধ কিনল কিনা, জানি না।”', '“I don’t know if the medicine was bought.”'], fix: ['ফার্মেসি Rx মিলিয়ে ওষুধ দিলে আপনি দেখেন — কোনটা কেনা হয়নি।', 'When a pharmacy dispenses the Rx, you see what wasn’t bought.'] },
            ],
        },
        signature: {
            kind: 'evening',
            kicker: ['সন্ধ্যা ৬টা – রাত ১০টা', '6 pm – 10 pm'],
            title: ['চেম্বারের এক সন্ধ্যা', 'An evening in the chamber'],
            sub: ['একজন রোগী — সিরিয়াল থেকে ফলো-আপ পর্যন্ত', 'One patient — from serial to follow-up'],
            acts: [
                {
                    title: ['সিরিয়াল', 'Serial'],
                    text: ['রোগী অনলাইনে সিরিয়াল নেয়, কখন আসবে আগেই জানে। সহকারী এক স্ক্রিনে ক্রম সামলান।', 'Patients book online and know when to come. Your assistant manages the queue on one screen.'],
                    head: ['আজকের সিরিয়াল · ১৪ জন', 'Today’s serials · 14'],
                    rows: [
                        [['#৬ সালমা খাতুন', '#6 Salma Khatun'], ['দেখা হয়েছে', 'Seen']],
                        [['#৭ আবদুল করিম, ৫৮', '#7 Abdul Karim, 58'], ['এখন', 'Now']],
                        [['#৮ রহিম উদ্দিন', '#8 Rahim Uddin'], ['৭:৪০-এ আসবেন', 'Due 7:40']],
                    ],
                },
                {
                    title: ['প্রেসক্রিপশন', 'Prescription'],
                    text: ['টেমপ্লেট আর ওষুধের লিস্ট থেকে ১ মিনিটে পরিষ্কার Rx। রোগী SMS-এ কোড পায়, যেকোনো ফার্মেসি QR পড়তে পারে।', 'A clean Rx in a minute from templates and a medicine list. The patient gets a code by SMS; any pharmacy can read the QR.'],
                    head: ['Rx · আবদুল করিম, ৫৮', 'Rx · Abdul Karim, 58'],
                    rows: [
                        [['Amlodipine 5 mg', 'Amlodipine 5 mg'], ['১+০+০ · ৩০ দিন', '1+0+0 · 30 days']],
                        [['Rosuvastatin 10 mg', 'Rosuvastatin 10 mg'], ['০+০+১ · ৩০ দিন', '0+0+1 · 30 days']],
                        [['ফলো-আপ', 'Follow-up'], ['৩০ দিন পর', 'in 30 days']],
                    ],
                },
                {
                    title: ['ফলো-আপ', 'Follow-up'],
                    text: ['ফলো-আপের দিন রোগী নিজে রিমাইন্ডার পায়। কে ফেরেনি, কোন ওষুধ কেনা হয়নি — আপনার লিস্টে।', 'On the day, the patient gets a reminder. Who hasn’t returned and what wasn’t bought — on your list.'],
                    head: ['৩০ দিন পর · রোগীর ফোনে', '30 days later · on the patient’s phone'],
                    bubble: ['আবদুল করিম, আজ Dr. Mahmudul Hasan-এর কাছে ফলো-আপ। সিরিয়াল নিতে ট্যাপ করুন।', 'Abdul Karim, your follow-up with Dr. Mahmudul Hasan is today. Tap to book a serial.'],
                    rows: [[['RX-7Q2K', 'RX-7Q2K'], ['১টা ওষুধ কেনা হয়নি', '1 item not bought']]],
                },
            ],
        },
        solo: [
            ['ডিজিটাল Rx — QR কোডসহ, যেকোনো ফার্মেসি পড়তে পারে', 'Digital Rx with QR — any pharmacy can read it'],
            ['নিজের সময়সূচি, সিরিয়াল আর আয়ের হিসাব', 'Your own schedule, serials and earnings'],
            ['রোগীর অনুমতিতে আগের Rx আর রিপোর্ট', 'Past Rx and reports, with the patient’s consent'],
            soon('ওষুধের ইন্টারঅ্যাকশন সতর্কতা (সিদ্ধান্ত সবসময় আপনার)', 'Drug interaction warnings (the decision is always yours)'),
        ],
        network: [
            ['এলাকার রোগীরা যাচাই করা প্রোফাইল দেখে আপনাকে খুঁজে পায়', 'Local patients find you through a verified profile'],
            ['ফার্মেসি থেকে জানতে পারেন ওষুধ কেনা হয়েছে কিনা', 'Pharmacies let you know whether the medicine was bought'],
            ['পল্লী চিকিৎসকেরা কঠিন রোগী আপনার কাছে পাঠান', 'Rural providers send hard cases to you'],
        ],
        steps: [
            { title: ['ফ্রি প্রোফাইল খুলুন', 'Open a free profile'], text: ['BMDC নম্বর দিন — যাচাই হলে ব্যাজ পাবেন।', 'Enter your BMDC number — get a badge once verified.'] },
            { title: ['চেম্বার ও সময় দিন', 'Add chambers and hours'], text: ['কোন দিন কোথায় বসেন, ফি কত।', 'Where you sit on which day, and your fee.'] },
            { title: ['প্রথম Rx লিখুন', 'Write your first Rx'], text: ['রোগী SMS-এ Rx কোড পায়।', 'The patient gets the Rx code by SMS.'] },
        ],
        beforeAfter: [
            { label: ['কাগজের Rx প্যাড', 'Paper Rx pad'], before: ['হারিয়ে যায়, পড়তে ভুল হয়, ফলো-আপের খবর থাকে না।', 'Gets lost, misread, no follow-up record.'], now: ['রোগীর ফোনে থাকে, ফার্মেসি ঠিক পড়ে, ফলো-আপ মনে করিয়ে দেয়।', 'Lives on the patient’s phone, read correctly, follow-up reminded.'] },
            { label: ['শুধু অনলাইন পরামর্শের অ্যাপ', 'Online-consult-only apps'], before: ['চেম্বারের কাজ আলাদা থাকে, এলাকার ফার্মেসির সাথে যোগ নেই।', 'Chamber work stays separate, no link to local pharmacies.'], now: ['চেম্বার আর অনলাইন এক জায়গায়, কাছের ফার্মেসি ও রোগীর সাথে যুক্ত।', 'Chamber and online in one place, linked to nearby pharmacies and patients.'] },
        ],
        trust: {
            costTitle: ['প্রোফাইল ও Rx ফ্রি', 'Profile and Rx free'],
            cost: ['অনলাইন পরামর্শে ফি আপনি ঠিক করবেন, টাকাও আপনার। প্ল্যাটফর্ম ফি পরে জানানো হবে।', 'You set your online consult fee and keep it. The platform fee will be announced later.'],
            costSample: true,
            data: ['রোগীর Rx ও ইতিহাস দেখেন আপনি আর রোগী যাকে অনুমতি দেন। ফার্মেসি Rx খোলে শুধু কোড/QR বা রোগীর OTP দিয়ে। আপনার আয়ের হিসাব শুধু আপনার।', 'Only you and whoever the patient allows see their Rx and history. A pharmacy opens an Rx only with its code/QR or the patient’s OTP. Your earnings are yours alone.'],
            help: ['১০ মিনিটের বাংলা ভিডিও; সহকারীর জন্য আলাদা ছোট ট্রেনিং।', 'A 10-minute Bangla video, plus a short session for your assistant.'],
        },
        faq: [
            { q: ['ডাক্তারদের খরচ কত?', 'What does it cost doctors?'], a: ['প্রোফাইল, Rx আর সিরিয়াল ফ্রি। অনলাইন পরামর্শের ফি আপনি নিজে ঠিক করবেন; প্ল্যাটফর্ম ফি কত হবে, চালুর আগে জানানো হবে। আমরা ফি নিয়ে দর-কষাকষি করাই না।', 'Profile, Rx and serials are free. You set your own online consult fee; the platform fee is announced before launch. We never run fee bidding.'] },
            { q: ['রোগীর তথ্য কে দেখতে পারে?', 'Who can see patient data?'], a: ['শুধু রোগী যাকে অনুমতি দেন। ফার্মেসি Rx খোলে শুধু কোড/QR বা রোগীর OTP দিয়ে।', 'Only whoever the patient allows. A pharmacy opens an Rx only with its code/QR or the patient’s OTP.'] },
            { q: ['শিখতে কত সময় লাগবে?', 'How long to learn?'], a: ['১০ মিনিটের একটা বাংলা ভিডিও যথেষ্ট। আপনার সহকারীও সিরিয়াল সামলাতে পারবেন।', 'One 10-minute Bangla video is enough. Your assistant can handle serials too.'] },
            { q: ['চেম্বারে নেট দুর্বল — চলবে?', 'Weak internet in my chamber — will it work?'], a: FAQ_COMMON.internet.a },
            { q: ['আমার নিজের প্যাডের মতো Rx দেখাবে?', 'Will the Rx look like my own pad?'], a: ['হ্যাঁ। নাম, ডিগ্রি, চেম্বার আর লোগো দিয়ে নিজের লেআউট সাজাতে পারবেন; ছাপাও যায়।', 'Yes. Set your own layout with name, degrees, chamber and logo; it prints too.'] },
            FAQ_COMMON.cancel,
        ],
    },

    patient: {
        hero: {
            kicker: ['রোগী ও পরিবারের জন্য', 'For patients and families'],
            titleA: ['ওষুধ কোথায় আছে আগে দেখুন,', 'See where the medicine is —'],
            titleB: ['তারপর যান', 'then go'],
            sub: ['পরিবারের সবার প্রেসক্রিপশন, ডোজ রিমাইন্ডার, রিপোর্ট আর যাচাই করা ডাক্তার — এক অ্যাপে।', 'The whole family’s prescriptions, dose reminders, reports and verified doctors — in one app.'],
            cta: { label: ['ফ্রি শুরু করুন', 'Start free'], to: '/patient' },
            demo: '/patient',
            note: ['মূল সুবিধা ফ্রি · চাইলে Plus ৳৯৯/মাস', 'Core features free · optional Plus ৳99/month'],
            annot: ['মায়ের ওষুধ শেষ হওয়ার আগেই খবর', 'A heads-up before Mum’s medicine runs out'],
        },
        pains: {
            title: ['পরিবারের ওষুধ নিয়ে যে দুশ্চিন্তা', 'The worries about the family’s medicines'],
            sub: ['পরিবারের মানুষদের মুখে যা সবচেয়ে বেশি শুনি', 'What families tell us most'],
            items: [
                { said: ['“বাবা-মা ওষুধ খেতে ভুলে যান।”', '“My parents forget their doses.”'], fix: ['সময়মতো রিমাইন্ডার; খেয়েছেন কিনা পরিবারের সবাই দেখতে পারে।', 'Reminders on time, and the family can see if a dose was taken.'] },
                { said: ['“এক ওষুধের জন্য দোকানে দোকানে ঘুরি।”', '“I run shop to shop for one medicine.”'], fix: ['কাছের কোন দোকানে আছে আগে দেখুন, তারপর রিজার্ভ বা হোম ডেলিভারি।', 'See which nearby shop has it, then reserve or get it delivered.'] },
                { said: ['“পুরনো প্রেসক্রিপশন আর রিপোর্ট হারিয়ে যায়।”', '“Old prescriptions and reports get lost.”'], fix: ['সব Rx আর রিপোর্ট ফোনে; ডাক্তারকে দেখাতে এক ট্যাপ।', 'Every Rx and report on your phone; one tap to show a doctor.'] },
                { said: ['“কোন ডাক্তার ভালো, বুঝি না।”', '“I can’t tell which doctor is good.”'], fix: ['BMDC যাচাই, সত্যিকারের রোগীর রিভিউ, অনলাইনে সিরিয়াল।', 'BMDC-verified, reviews from real patients, online serials.'] },
                { said: ['“নকল ওষুধের ভয় লাগে।”', '“I worry about fake medicine.”'], fix: ['যাচাই করা ফার্মেসি; সন্দেহ হলে এক ট্যাপে রিপোর্ট।', 'Verified pharmacies, and one-tap reporting if in doubt.'] },
            ],
        },
        signature: {
            kind: 'week',
            kicker: ['শনিবার থেকে শুক্রবার', 'Saturday to Friday'],
            title: ['পরিবারের ওষুধের এক সপ্তাহ', 'A week of the family’s medicines'],
            sub: ['একটা অ্যাকাউন্ট, সবার আলাদা প্রোফাইল — কার কী লাগবে, অ্যাপই মনে রাখে', 'One account, a profile each — the app remembers who needs what'],
            days: [
                { day: ['শনি', 'Sat'], who: ['মা', 'Mum'], tone: 'rose', title: ['সকাল ৮টা — Bislol 2.5', '8 am — Bislol 2.5'], text: ['মা “খেয়েছি” চাপলেন, আপনার ফোনে সবুজ টিক।', 'Mum taps “Taken” and you get a green tick.'], chip: ['মা · খেয়েছেন ✓', 'Mum · taken ✓'] },
                { day: ['সোম', 'Mon'], who: ['বাবা', 'Dad'], tone: 'sky', title: ['Metformin শেষ হবে ৩ দিনে', 'Metformin runs out in 3 days'], text: ['কাছের দোকানে আছে — এক ট্যাপে রিফিল রিজার্ভ।', 'A nearby shop has it — reserve a refill in one tap.'], chip: ['Shifa Pharmacy · ৪০০ মিটার · রিফিল', 'Shifa Pharmacy · 400 m · refill'] },
                { day: ['মঙ্গল', 'Tue'], who: ['মেয়ে, ৬', 'Daughter, 6'], tone: 'amber', title: ['জ্বর — রাতে ডাক্তার', 'Fever — a doctor tonight'], text: ['শিশু বিশেষজ্ঞের সিরিয়াল রাত ৮টায়; Rx সরাসরি অ্যাপে আসে।', 'A paediatrician’s serial at 8 pm; the Rx lands in the app.'], chip: ['সিরিয়াল #৪ · রাত ৮টা', 'Serial #4 · 8 pm'] },
                { day: ['বৃহঃ', 'Thu'], who: ['আপনি', 'You'], tone: 'brand', title: ['রক্তের রিপোর্ট এল', 'Blood report arrives'], text: ['ছবি তুলে রেখে দিলেন — পরের ভিজিটে ডাক্তারকে দেখাতে এক ট্যাপ।', 'Snap and keep it — one tap to show the doctor next visit.'], chip: ['রিপোর্ট · ফোনে রাখা', 'Report · saved on phone'] },
                { day: ['শুক্র', 'Fri'], who: ['পুরো পরিবার', 'Whole family'], tone: 'emerald', title: ['সপ্তাহের হিসাব', 'The week in one look'], text: ['কে কতটা ডোজ খেয়েছে, কার রিফিল বাকি — এক পাতায়।', 'Who took how many doses, whose refill is due — on one page.'], chip: ['মা ১৪-র মধ্যে ১৩ ডোজ', 'Mum 13 of 14 doses'] },
            ],
        },
        solo: [
            ['ডোজ রিমাইন্ডার আর ওষুধ শেষ হওয়ার আগে সতর্কতা', 'Dose reminders and a warning before medicine runs out'],
            ['পরিবারের সবার আলাদা প্রোফাইল এক অ্যাকাউন্টে', 'A profile for each family member in one account'],
            ['প্রেসক্রিপশন সহজ বাংলায় — কখন, কীভাবে, কত দিন', 'Your prescription in plain Bangla — when, how, how long'],
            ['সব Rx আর রিপোর্ট ফোনে, সাথে সাথে খুঁজে পাওয়া যায়', 'Every Rx and report on your phone, easy to find'],
        ],
        network: [
            ['কাছের ফার্মেসিতে ওষুধ আছে কিনা আর দাম', 'Whether nearby pharmacies have it, and the price'],
            ['যাচাই করা ডাক্তারের সিরিয়াল ও অনলাইন পরামর্শ', 'Serials and online consults with verified doctors'],
            ['এলাকায় রক্তদাতা খোঁজা আর কমিউনিটিতে প্রশ্ন', 'Find blood donors nearby and ask the community'],
        ],
        steps: [
            { title: ['ফোন নম্বর দিন', 'Enter your phone number'], text: ['OTP দিয়ে খুলুন — মূল সুবিধা ফ্রি।', 'Open with an OTP — core features are free.'] },
            { title: ['Rx যোগ করুন', 'Add your Rx'], text: ['ডাক্তারের Rx কোড দিন বা কাগজের ছবি তুলুন।', 'Enter the doctor’s Rx code or snap the paper.'] },
            { title: ['পরিবার যোগ করুন', 'Add the family'], text: ['বাবা-মা, সন্তান — সবার রিমাইন্ডার আপনার ফোন থেকেই।', 'Parents, children — manage everyone’s reminders from your phone.'] },
        ],
        beforeAfter: [
            { label: ['সাধারণ অনলাইন খোঁজ', 'A general web search'], before: ['ওষুধ কী তা বলে, কাছে কোথায় আছে বলে না।', 'Says what a medicine is, not where it is nearby.'], now: ['আপনার এলাকার দোকানে এখন আছে কিনা, দাম আর দূরত্বসহ।', 'Whether a shop near you has it now, with price and distance.'] },
            { label: ['সোশ্যাল মিডিয়ার গ্রুপ', 'Social media groups'], before: ['উত্তর আসতে দেরি, কে আসল ডাক্তার বোঝা যায় না।', 'Slow answers; you can’t tell who is a real doctor.'], now: ['যাচাই করা ডাক্তার ও ফার্মেসির ব্যাজ, সত্যিকারের ভিজিটের রিভিউ।', 'Verified doctor and pharmacy badges, reviews from real visits.'] },
            { label: ['কাগজের ফাইল', 'Paper files'], before: ['ডাক্তারের কাছে যাওয়ার দিন রিপোর্ট খুঁজে পাওয়া যায় না।', 'The report is never there on the day you see the doctor.'], now: ['পরিবারের সবার রেকর্ড ফোনে, তারিখ ধরে সাজানো।', 'Everyone’s records on your phone, sorted by date.'] },
        ],
        trust: {
            costTitle: ['মূল সুবিধা ফ্রি', 'Core features free'],
            cost: ['ওষুধ খোঁজা, রিমাইন্ডার, পরিবারের প্রোফাইল আর Rx রাখা — ফ্রি। চাইলে Plus ৳৯৯/মাস: SMS/WhatsApp রিমাইন্ডার, রিপোর্টের সহজ ব্যাখ্যা, ডেলিভারিতে ছাড়। ওষুধ বা ডাক্তারের টাকা সরাসরি দোকান বা ডাক্তারকে।', 'Finding medicine, reminders, family profiles and keeping Rx — free. Optional Plus at ৳99/month: SMS/WhatsApp reminders, plain explanations of reports, delivery discounts. Medicine and doctor fees go straight to the shop or doctor.'],
            costSample: true,
            data: ['প্রেসক্রিপশন ও রিপোর্ট দেখেন শুধু আপনি আর আপনি যাকে অনুমতি দেন — ফার্মেসি দেখতে চাইলে প্রতিবার আপনার ফোনে জিজ্ঞেস করে। পরিবারের কে কী দেখবে, আপনি ঠিক করবেন।', 'Only you and the people you allow see prescriptions and reports — a pharmacy must ask on your phone every time. You decide what each family member can see.'],
            help: ['ফোন করলে বাংলায় মানুষ ধরবে; বয়স্কদের জন্য বড় লেখা আর বড় বাটন।', 'Call and a person answers in Bangla; big text and big buttons for elders.'],
        },
        faq: [
            { q: ['টাকা লাগবে?', 'Does it cost money?'], a: ['মূল সুবিধা ফ্রি — ওষুধ খোঁজা, রিমাইন্ডার, পরিবারের প্রোফাইল, Rx রাখা। চাইলে Plus (৳৯৯/মাস, নমুনা দাম) নিতে পারেন — SMS/WhatsApp রিমাইন্ডার আর ডেলিভারিতে ছাড়। ওষুধ, ডাক্তারের ফি বা ডেলিভারির টাকা সরাসরি দোকান বা ডাক্তারকে দেবেন।', 'Core features are free — finding medicine, reminders, family profiles, keeping Rx. Plus (৳99/month, sample price) is optional — SMS/WhatsApp reminders and delivery discounts. Medicine, doctor or delivery costs go straight to the shop or doctor.'] },
            { q: ['আমার প্রেসক্রিপশন কে দেখতে পারে?', 'Who can see my prescription?'], a: ['শুধু আপনি যাকে অনুমতি দেন। ফার্মেসি দেখতে চাইলে আপনার ফোনে অনুমতি চাইবে — “একবারের জন্য দিন” বা “না”।', 'Only people you allow. A pharmacy must ask on your phone — “Allow once” or “No”.'] },
            { q: ['বয়স্ক বাবা-মা কি চালাতে পারবেন?', 'Can elderly parents use it?'], a: ['হ্যাঁ। বড় লেখা, বড় বাটন, বাংলা। আপনি নিজের ফোন থেকেই তাদের রিমাইন্ডার সামলাতে পারবেন।', 'Yes. Big text, big buttons, Bangla. You can manage their reminders from your own phone.'] },
            FAQ_COMMON.internet,
            { q: ['অ্যাকাউন্ট মুছতে চাইলে?', 'Can I delete my account?'], a: ['হ্যাঁ, যেকোনো দিন। মোছার আগে সব Rx আর রিপোর্ট PDF-এ নামিয়ে নিতে পারবেন।', 'Yes, any day. Download every Rx and report as PDF before you go.'] },
            FAQ_COMMON.bangla,
        ],
    },

    supplier: {
        hero: {
            kicker: ['সাপ্লায়ার, ডিস্ট্রিবিউটর ও কোম্পানির জন্য', 'For suppliers, distributors and companies'],
            titleA: ['কোন দোকানে কী লাগবে —', 'Know what each shop needs —'],
            titleB: ['আগেই জানুন', 'before you go'],
            sub: ['ফার্মেসির আসল চাহিদা, অর্ডার, ডেলিভারি আর বাকির হিসাব এক জায়গায়। SR-এর ঘোরাঘুরি কমান।', 'Real pharmacy demand, orders, delivery and dues in one place. Fewer wasted field visits.'],
            cta: { label: ['ডেমো দেখুন ও যোগাযোগ', 'See the demo & contact us'], to: '/supplier' },
            demo: '/supplier',
            note: ['দাম কোম্পানির আকার অনুযায়ী · আমরা ফোন করে বুঝিয়ে দেব', 'Priced by company size · we’ll call and explain'],
            annot: ['ফার্মেসির চাহিদা নিজে থেকে আসে', 'Pharmacy demand arrives by itself'],
        },
        pains: {
            title: ['মাঠে যেখানে টাকা আর সময় যায়', 'Where money and time go in the field'],
            sub: ['ডিস্ট্রিবিউটরদের মুখে যা সবচেয়ে বেশি শুনি', 'What distributors tell us most'],
            items: [
                { said: ['“SR ঘুরে ঘুরে অর্ডার আনে — খরচ অনেক।”', '“SRs walk shop to shop — it costs a lot.”'], fix: ['ফার্মেসি নিজেই চাহিদা পাঠায়; SR যায় যেখানে সত্যি দরকার।', 'Pharmacies send demand themselves; SRs go where they’re needed.'] },
                { said: ['“বাকির হিসাব নিয়ে দোকানের সাথে ঝামেলা।”', '“We argue with shops over dues.”'], fix: ['দুই পক্ষ একই চালান ও স্টেটমেন্ট দেখে — মাল রিসিভ হলেই হিসাব ওঠে।', 'Both sides see the same challan and statement — posted on goods receipt.'] },
                { said: ['“এলাকায় আসল চাহিদা কত — জানি না।”', '“I don’t know the real demand in an area.”'], fix: ['কোন ওষুধ কোথায় চাওয়া হচ্ছে — এলাকাভিত্তিক চাহিদার তথ্য।', 'Which medicine is asked for where — area-wise demand.'] },
                { said: ['“নতুন দাম বা স্কিম সবার কাছে পৌঁছায় না।”', '“New prices and schemes don’t reach everyone.”'], fix: ['একবার দিলেই সংযুক্ত সব ফার্মেসি দেখে, এক ট্যাপে নিজের লিস্টে বসায়।', 'Publish once; every connected pharmacy sees it and applies it in one tap.'] },
            ],
        },
        signature: {
            kind: 'route',
            kicker: ['চাহিদা থেকে টাকা পর্যন্ত', 'From demand to payment'],
            title: ['একটা রুট, কম ঘোরাঘুরি', 'One route, less running around'],
            sub: ['মিরপুরের ৯টা দোকানের একটা দিন — অনুমানে নয়, চাহিদা দেখে', 'A day across 9 shops in Mirpur — driven by demand, not guesswork'],
            stops: [
                { title: ['চাহিদা আসে', 'Demand comes in'], text: ['সংযুক্ত ফার্মেসির রিস্টক চাহিদা নিজে থেকে আপনার ফিডে।', 'Connected pharmacies’ restock needs land in your feed.'], stat: ['২৩টা চাহিদা · ৯ দোকান', '23 requests · 9 shops'] },
                { title: ['অর্ডার', 'Order'], text: ['দাম আর সময় দিয়ে অফার পাঠান; ফার্মেসি কনফার্ম করলেই অর্ডার।', 'Send an offer with price and time; the shop confirms and it’s an order.'], stat: ['১৮টা অর্ডার কনফার্ম', '18 orders confirmed'] },
                { title: ['ডেলিভারি', 'Delivery'], text: ['এলাকা ধরে অর্ডার দেখুন, একবারে এক রুটে পাঠান; চালান ফোনেই।', 'See orders by area and send them on one route; the challan is on the phone.'], stat: ['১টা রুট · ৯টা স্টপ', '1 route · 9 stops'] },
                { title: ['কালেকশন', 'Collection'], text: ['মাল রিসিভ হলেই দুই পক্ষের হিসাবে বাকি ওঠে; টাকা নিলে সেখানেই জমা।', 'Dues post for both sides on receipt; payments are logged right there.'], stat: ['৳৪২,৫০০ আদায় বাকি', '৳42,500 to collect'] },
            ],
        },
        solo: [
            ['অর্ডার, ডেলিভারি, চালান আর কালেকশনের হিসাব', 'Orders, delivery, challans and collections'],
            ['টিম ও এলাকা ভাগ করে কাজ', 'Team and territory management'],
            ['প্রতিটা ফার্মেসির স্টেটমেন্ট এক ট্যাপে', 'Each pharmacy’s statement in one tap'],
        ],
        network: [
            ['সংযুক্ত ফার্মেসির রিস্টক চাহিদা নিজে থেকে আপনার ফিডে', 'Connected pharmacies’ restock demand lands in your feed'],
            ['জরুরি চাহিদায় অফার পাঠান — ফার্মেসি দাম ও সময় দেখে বাছবে', 'Send offers on urgent demand — the pharmacy chooses on price and time'],
            ['নতুন এলাকার ফার্মেসির সাথে যোগাযোগ', 'Reach pharmacies in new areas'],
        ],
        steps: [
            { title: ['যোগাযোগ করুন', 'Contact us'], text: ['আপনার কোম্পানি ও এলাকার তথ্য দিন।', 'Tell us your company and areas.'] },
            { title: ['যাচাই ও পণ্যের লিস্ট', 'Verification and catalogue'], text: ['লাইসেন্স যাচাই, তারপর পণ্যের লিস্ট ও দাম।', 'Licence check, then your product list and prices.'] },
            { title: ['ফার্মেসি যুক্ত করুন', 'Connect pharmacies'], text: ['আপনার বর্তমান ফার্মেসিদের আমন্ত্রণ পাঠান।', 'Invite the pharmacies you already serve.'] },
        ],
        beforeAfter: [
            { label: ['SR-এর খাতা ও ফোন কল', 'SR notebooks and phone calls'], before: ['অর্ডার হারায়, বাকি নিয়ে মতভেদ, চাহিদার কোনো রেকর্ড নেই।', 'Orders get lost, dues are disputed, no demand record.'], now: ['প্রতিটা অর্ডার, ডেলিভারি আর টাকা দুই পক্ষের কাছে একই রেকর্ডে।', 'Every order, delivery and payment in one record both sides see.'] },
            { label: ['প্রতি কোম্পানির আলাদা অ্যাপ', 'A separate app per company'], before: ['ফার্মেসিকে অনেকগুলো অ্যাপ চালাতে হয়, তাই কেউ চালায় না।', 'Pharmacies juggle many apps, so nobody uses them.'], now: ['ফার্মেসি যে সফটওয়্যারে বিক্রি করে, সেখান থেকেই আপনার কাছে অর্ডার।', 'Orders come from the same software the pharmacy sells with.'] },
        ],
        trust: {
            costTitle: ['যোগাযোগ করুন', 'Contact us'],
            cost: ['কোম্পানি ও এলাকার আকার অনুযায়ী প্যাকেজ — ছোট ডিস্ট্রিবিউটরের জন্য আলাদা সহজ প্যাকেজ। আমরা ফোন করে বুঝিয়ে দেব।', 'Packages by company size and areas — a simple one for small distributors. We’ll call and explain.'],
            contact: true,
            data: ['আপনার দাম ও অফার দেখে শুধু সেই ফার্মেসি যাকে পাঠান। অন্য সাপ্লায়ার আপনার দাম বা কাস্টমার লিস্ট দেখে না। ফার্মেসির বিক্রির হিসাব আপনি দেখেন না — শুধু ওরা যে চাহিদা পাঠায়।', 'Only the pharmacy you send it to sees your prices and offers. Other suppliers never see your prices or customer list. You don’t see a pharmacy’s sales — only the demand they send.'],
            help: ['SR-দের আধা ঘণ্টার বাংলা ট্রেনিং আমরাই করে দিই।', 'We run a half-hour Bangla training for your SRs.'],
        },
        faq: [
            { q: ['খরচ কত?', 'What does it cost?'], a: ['কোম্পানি ও এলাকার আকার অনুযায়ী — যোগাযোগ করুন। ছোট ডিস্ট্রিবিউটরের জন্য আলাদা সহজ প্যাকেজ আছে।', 'It depends on company size and areas — contact us. Small distributors have a simple package.'] },
            { q: ['অন্য সাপ্লায়ার কি আমার দাম দেখবে?', 'Will other suppliers see my prices?'], a: ['না। আপনার দাম ও অফার শুধু সেই ফার্মেসি দেখে যাকে আপনি পাঠান।', 'No. Your prices and offers are seen only by the pharmacy you send them to.'] },
            { q: ['আমার SR-দের শেখাতে হবে?', 'Do my SRs need training?'], a: ['ফোনের সহজ স্ক্রিন — আধা ঘণ্টার বাংলা ট্রেনিং যথেষ্ট, আমরা করে দেব।', 'A simple phone screen — half an hour of Bangla training is enough, and we run it.'] },
            { q: ['মাঠে নেট দুর্বল — চলবে?', 'Weak internet in the field — will it work?'], a: FAQ_COMMON.internet.a },
            { q: ['আমার বর্তমান ফার্মেসিরা কি যুক্ত হতে চাইবে?', 'Will my current pharmacies want to join?'], a: ['ফার্মেসির জন্য এটা ওদের নিজের দোকান চালানোর সফটওয়্যার — বিক্রি, স্টক, লাভ। আপনার কাছে অর্ডার দেওয়াটা সেখানে বাড়তি সুবিধা, আলাদা কোনো অ্যাপ নয়।', 'For pharmacies this is the software they run their shop on — sales, stock, profit. Ordering from you is an extra inside it, not another app.'] },
            FAQ_COMMON.cancel,
        ],
    },

    rural: {
        hero: {
            kicker: ['পল্লী চিকিৎসকদের জন্য', 'For rural health providers'],
            titleA: ['কঠিন রোগীতে আর', 'Never'],
            titleB: ['একা নন', 'alone with a hard case'],
            sub: ['বিশেষজ্ঞের পরামর্শ, সঠিক জায়গায় রেফার আর রোগীর রেকর্ড — গ্রামে বসেই। রেফার করা রোগী আবার আপনার কাছেই ফেরে।', 'Specialist advice, the right referral and patient records — from the village. Referred patients come back to you.'],
            cta: { label: ['ফ্রি প্রোফাইল খুলুন', 'Open a free profile'], to: '/doctor' },
            demo: '/doctor',
            note: ['প্রোফাইল ও রেকর্ড ফ্রি · প্রশিক্ষণের সনদ দিলে ব্যাজ', 'Profile and records free · badge with your training certificate'],
            annot: ['এক ট্যাপে বিশেষজ্ঞের কাছে কেস', 'Send a case to a specialist in one tap'],
        },
        pains: {
            title: ['গ্রামে একা চিকিৎসা করতে যা কঠিন', 'What’s hard about treating alone in a village'],
            sub: ['পল্লী চিকিৎসকদের মুখে যা সবচেয়ে বেশি শুনি', 'What rural providers tell us most'],
            items: [
                { said: ['“কঠিন রোগী এলে কাকে জিজ্ঞেস করব?”', '“Who do I ask on a hard case?”'], fix: ['রোগীর তথ্য দিয়ে বিশেষজ্ঞকে কেস পাঠান — ডাক্তার লিখিত পরামর্শ ও দরকারে Rx দেন।', 'Send the case to a specialist — the doctor replies in writing and prescribes if needed.'] },
                { said: ['“কোথায় রেফার করব, বুঝি না।”', '“I’m not sure where to refer.”'], fix: ['কাছের যাচাই করা ডাক্তার ও হাসপাতাল; রেফারের সাথে রোগীর রেকর্ড যায়।', 'Nearby verified doctors and hospitals; the record travels with the referral.'] },
                { said: ['“রোগী শহরে গেলে আর ফেরে না।”', '“Patients who go to town never come back.”'], fix: ['রেফার করা রোগীর ফলো-আপ আপনার লিস্টেই ফেরে।', 'Referred patients come back to your follow-up list.'] },
                { said: ['“নতুন চিকিৎসা শেখার সুযোগ কম।”', '“Few chances to keep learning.”'], fix: ['প্রতিটা কেসে বিশেষজ্ঞের লেখা উত্তর থেকে শেখা।', 'Learn from the specialist’s written answer on every case.'], soon: ['বাংলায় ছোট কোর্স ও সার্টিফিকেট', 'Short Bangla courses and certificates'] },
            ],
        },
        signature: {
            kind: 'case',
            kicker: ['দুপুর থেকে এক সপ্তাহ', 'One afternoon, one week'],
            title: ['একটা কঠিন কেস', 'One hard case'],
            sub: ['রোগী আপনার কাছে আসে, আপনার কাছেই ফেরে', 'The patient comes to you — and comes back to you'],
            steps: [
                { title: ['কেস লিখুন', 'Write up the case'], text: ['লক্ষণ, প্রেশার-জ্বর, ছবি — যা দেখছেন লিখে রাখুন।', 'Symptoms, BP, temperature, photos — note what you see.'] },
                { title: ['বিশেষজ্ঞকে জিজ্ঞেস', 'Ask a specialist'], text: ['এক ট্যাপে কেস যায়; বিশেষজ্ঞ লিখে উত্তর দেন।', 'One tap sends the case; the specialist replies in writing.'] },
                { title: ['রেফার', 'Refer'], text: ['দরকার হলে কাছের হাসপাতালে — রোগীর রেকর্ড সাথে যায়।', 'If needed, to a nearby hospital — the record goes along.'] },
                { title: ['ফলো-আপ ফেরে', 'Follow-up returns'], text: ['ছাড়া পাওয়ার পর রোগী আপনার লিস্টে, ডিসচার্জ নোটসহ।', 'After discharge the patient is back on your list, with the notes.'] },
            ],
            thread: [
                { from: 'you', time: ['দুপুর ২:১০', '2:10 pm'], text: ['৬৫ বছর, পুরুষ। ৩ দিন জ্বর, শ্বাস দ্রুত, প্রেশার ৯০/৬০। বুকের ছবি দিলাম।', 'Male, 65. Fever for 3 days, fast breathing, BP 90/60. Chest photo attached.'] },
                { from: 'doc', time: ['দুপুর ২:৫০', '2:50 pm'], who: ['বিশেষজ্ঞ · মেডিসিন', 'Specialist · Medicine'], text: ['লক্ষণ দেখে দেরি করা ঠিক হবে না — আজই হাসপাতালে রেফার করুন। আমি নোট লিখে দিচ্ছি।', 'From these signs it shouldn’t wait — refer to hospital today. I’m writing a note.'] },
                { from: 'sys', time: ['বিকেল ৩:০৫', '3:05 pm'], text: ['রেফার পাঠানো হয়েছে · উপজেলা স্বাস্থ্য কমপ্লেক্স · রেকর্ড সাথে গেছে', 'Referral sent · Upazila Health Complex · record attached'] },
                { from: 'sys', time: ['৭ দিন পর', '7 days later'], text: ['রোগী ছাড়া পেয়েছেন — ফলো-আপ আপনার লিস্টে, ডিসচার্জ নোটসহ', 'Patient discharged — follow-up is on your list, with the notes'], good: true },
            ],
        },
        solo: [
            ['রোগীর রেকর্ড আর ফলো-আপের লিস্ট', 'Patient records and a follow-up list'],
            ['ওষুধের পরামর্শ (Recommendation) লিখে রাখা — প্রেসক্রিপশন নয়', 'Record medicine recommendations — not prescriptions'],
            ['যাচাই হলে এলাকায় “Healthcare Provider” ব্যাজ', 'A “Healthcare Provider” badge once verified'],
            ['বাংলায় শেখার কোর্স ও সার্টিফিকেট', 'Learning courses and certificates in Bangla'],
        ],
        network: [
            ['এক ট্যাপে বিশেষজ্ঞ ডাক্তারের লিখিত পরামর্শ', 'Written specialist advice in one tap'],
            ['কাছের ফার্মেসিতে ওষুধ আছে কিনা দেখা', 'Check whether the nearby pharmacy has the medicine'],
            ['রেফার করা রোগীর খবর হাসপাতাল থেকে আপনার কাছে', 'News on referred patients comes back to you'],
        ],
        steps: [
            { title: ['ফোন নম্বর দিয়ে খুলুন', 'Sign up with your phone'], text: ['আপনার এলাকা ও অভিজ্ঞতা লিখুন।', 'Add your area and experience.'] },
            { title: ['যাচাই', 'Verification'], text: ['প্রশিক্ষণের সনদ দিলে ব্যাজ পাবেন।', 'Share your training certificate to get a badge.'] },
            { title: ['প্রথম কেস', 'First case'], text: ['রোগী দেখুন, দরকারে বিশেষজ্ঞকে পাঠান।', 'See a patient, send to a specialist if needed.'] },
        ],
        beforeAfter: [
            { label: ['পরিচিত ডাক্তারকে ফোন', 'Calling a doctor you know'], before: ['সবসময় পাওয়া যায় না, রোগীর তথ্য মুখে মুখে।', 'Not always reachable; case details passed by word of mouth.'], now: ['বিশেষজ্ঞ লক্ষণ, ছবি আর রিপোর্ট দেখে লিখে উত্তর দেন।', 'The specialist sees symptoms, photos and reports and replies in writing.'] },
            { label: ['মুখে বলে রেফার', 'Referring by word of mouth'], before: ['রোগী শহরে গিয়ে নতুন করে সব বলে, পরে আর খবর থাকে না।', 'The patient repeats everything in town, and you never hear back.'], now: ['রেকর্ড সাথে যায়, ছাড়া পাওয়ার পর খবর আপনার কাছে ফেরে।', 'The record goes along, and news comes back after discharge.'] },
        ],
        trust: {
            costTitle: ['ফ্রি', 'Free'],
            cost: ['প্রোফাইল, রোগীর রেকর্ড আর বিশেষজ্ঞকে কেস পাঠানো ফ্রি। বিশেষজ্ঞের পরামর্শের ফি ডাক্তার নিজে ঠিক করেন, রোগী দেন।', 'Profile, patient records and sending cases are free. Specialists set their own consult fee, paid by the patient.'],
            data: ['বিশেষজ্ঞ দেখেন শুধু যে কেসটা আপনি পাঠান, রোগীর সম্মতিতে। রেফারের সাথে শুধু দরকারি রেকর্ড যায়; আপনার বাকি রোগীদের তথ্য কেউ দেখে না।', 'A specialist sees only the case you send, with the patient’s consent. A referral carries only the record needed; nobody sees your other patients.'],
            help: ['ফোনে বাংলায় শেখানো হয়; প্রথম কেস পাঠাতে আমরা পাশে থাকি।', 'We train by phone in Bangla and help you send your first case.'],
        },
        faq: [
            { q: ['আমি কি প্রেসক্রিপশন লিখতে পারব?', 'Can I write prescriptions?'], a: ['না। আইন অনুযায়ী পল্লী চিকিৎসক Recommendation লিখতে পারেন, প্রেসক্রিপশন দেন রেজিস্টার্ড ডাক্তার। অ্যাপ এটা মেনেই বানানো।', 'No. By law a rural provider writes recommendations; a registered doctor prescribes. The app is built around that.'] },
            { q: ['খরচ কত?', 'What does it cost?'], a: ['প্রোফাইল ও রোগীর রেকর্ড ফ্রি। বিশেষজ্ঞের পরামর্শের ফি ডাক্তার নিজে ঠিক করেন, রোগী দেন।', 'Profile and records are free. Specialists set their own consult fee, paid by the patient.'] },
            { q: ['গ্রামে নেট দুর্বল — চলবে?', 'Weak internet in the village — will it work?'], a: FAQ_COMMON.internet.a },
            { q: ['স্মার্টফোন চালাতে অভ্যস্ত না — শিখতে পারব?', 'I’m not used to smartphones — can I learn?'], a: ['হ্যাঁ। বড় বাটন, বাংলা লেখা। ফোনে আমরা ধাপে ধাপে দেখিয়ে দিই।', 'Yes. Big buttons, Bangla text. We walk you through it by phone.'] },
            FAQ_COMMON.data,
            FAQ_COMMON.cancel,
        ],
    },
    // Lab & diagnostics (facility portal /facility — docs/facility/facility-portal.md). Clinic / hospital later.
    lab: {
        hero: {
            kicker: ['ল্যাব ও ডায়াগনস্টিক সেন্টারের জন্য', 'For labs & diagnostic centres'],
            titleA: ['এলাকার ফার্মেসি আর ডাক্তার থেকে', 'Steady bookings from local'],
            titleB: ['নিয়মিত বুকিং', 'pharmacies and doctors'],
            sub: ['আপনার টেস্টের দাম মানুষ খোঁজার সময়ই দেখে। ফার্মেসির কাউন্টার, ডাক্তারের প্রেসক্রিপশন আর রোগীর অ্যাপ থেকে বুকিং আসে — রিপোর্ট যায় সরাসরি রোগীর অ্যাপে।', 'People see your prices while they search. Bookings come from pharmacy counters, doctors’ prescriptions and the patient app — and reports go straight to the patient.'],
            cta: { label: ['ফ্রি লিস্টে যুক্ত হোন', 'List your lab free'], to: '/join?as=lab' },
            demo: '/facility',
            note: ['লিস্ট ও বুকিং ফ্রি · লাইসেন্স দেখে যাচাই ব্যাজ', 'Listing and bookings free · verified badge after a licence check'],
            annot: ['ফার্মেসি থেকে আসা বুকিং — এক চাপে গ্রহণ', 'A booking from a pharmacy — accept in one tap'],
        },
        pains: {
            title: ['ল্যাব চালাতে যা কঠিন', 'What’s hard about running a lab'],
            sub: ['ল্যাব মালিকদের মুখে যা সবচেয়ে বেশি শুনি', 'What lab owners tell us most'],
            items: [
                { said: ['“আমাদের দাম কম, কিন্তু মানুষ জানে না।”', '“Our prices are lower, but people don’t know.”'], fix: ['মানুষ টেস্ট খুঁজলে আপনার দাম পাশাপাশি দেখায় — সব টেস্ট করেন আর কম দাম হলে আগে আসেন।', 'When people search a test your price shows side by side — if you do them all for less, you come first.'] },
                { said: ['“ফার্মেসি রোগী পাঠায়, হিসাব রাখা ঝামেলা।”', '“Pharmacies send patients, keeping count is a mess.”'], fix: ['কোন ফার্মেসি কয়টা বুকিং দিল, মাসে কত ফি — নিজে থেকে হিসাব হয়।', 'Which pharmacy sent how many bookings and the month’s fee — counted for you.'] },
                { said: ['“রিপোর্ট নিতে রোগী আবার আসে।”', '“Patients come back just to collect reports.”'], fix: ['রিপোর্ট সরাসরি রোগীর অ্যাপে যায়; চাইলে প্রিন্টও দিন।', 'The report goes straight to the patient’s app; print it too if they want.'] },
                { said: ['“বাসা থেকে নমুনা — কে কোথায় গেল জানি না।”', '“Home collection — no idea who went where.”'], fix: ['বাসার বুকিং আলাদা লিস্টে, প্রতিটার ধাপ দেখা যায়।', 'Home bookings in their own list, each with its step.'] },
            ],
        },
        signature: {
            kind: 'day',
            kicker: ['সকাল থেকে মাসের শেষ', 'Morning to month end'],
            title: ['ল্যাবের একটা দিন', 'A day at the lab'],
            sub: ['বুকিং আসা থেকে রিপোর্ট আর হিসাব পর্যন্ত', 'From booking to report and accounts'],
            steps: [
                { time: ['সকাল ৮টা', '8 am'], title: ['বুকিং এসেছে', 'Bookings in'], text: ['রাতে রোগী আর ফার্মেসি যা বুক করেছে, সব এক লিস্টে।', 'Everything booked overnight by patients and pharmacies, in one list.'], chip: ['ফার্মেসি: শিফা ফার্মেসি · FBS + HbA1c', 'Pharmacy: Shifa Pharmacy · FBS + HbA1c'], tone: 'brand' },
                { time: ['সকাল ৯টা', '9 am'], title: ['বাসা থেকে নমুনা', 'Home collection'], text: ['বাসার বুকিং আলাদা — কে যাবে, কখন।', 'Home bookings apart — who goes, when.'], chip: ['মিরপুর ১০ · নমুনা নেওয়া হলো ✓', 'Mirpur 10 · sample taken ✓'], tone: 'sky' },
                { time: ['দুপুর ২টা', '2 pm'], title: ['রিপোর্ট দিন', 'Send the report'], text: ['PDF তুলুন — রোগীর অ্যাপে চলে যায়।', 'Upload the PDF — it reaches the patient’s app.'], chip: ['রিপোর্ট রোগীর অ্যাপে ✓', 'Report in the patient app ✓'], tone: 'emerald' },
                { time: ['সন্ধ্যা', 'Evening'], title: ['রিভিউ', 'Reviews'], text: ['টেস্ট শেষে রোগী জানায় কেমন ছিল।', 'After the test the patient says how it went.'], chip: ['★ ৪.৮ · ৩২ জন', '★ 4.8 · 32 people'], tone: 'amber' },
                { time: ['মাসের শেষ', 'Month end'], title: ['ফার্মেসির হিসাব', 'Pharmacy statement'], text: ['কোন ফার্মেসি কত বুকিং দিল, কত ফি — এক পাতায়।', 'Bookings and fees per pharmacy — on one page.'], chip: ['৪টা ফার্মেসি · ৫৮টা বুকিং', '4 pharmacies · 58 bookings'], tone: 'rose' },
            ],
        },
        solo: [
            ['টেস্টের দাম, সময় আর বাসা থেকে নমুনার ফি — নিজের পাতায়', 'Test prices, times and home-collection fee on your own page'],
            ['বুকিং ইনবক্স: গ্রহণ → নমুনা → রিপোর্ট', 'Booking inbox: accept → sample → report'],
            ['রিভিউ আর মাসের হিসাব', 'Reviews and a monthly statement'],
            soon('ক্লিনিক ও হাসপাতালের প্যাকেজ', 'Clinic and hospital packages'),
        ],
        network: [
            ['ফার্মেসির কাউন্টার থেকে বুকিং', 'Bookings from pharmacy counters'],
            ['ডাক্তার টেস্ট লিখলে রোগী সরাসরি আপনার কাছে বুক করে', 'When a doctor orders a test, the patient books you directly'],
            ['রিপোর্ট রোগীর রেকর্ডে — রোগীর অনুমতিতে ডাক্তারও দেখেন', 'Reports land in the patient’s record — the doctor sees them with the patient’s consent'],
        ],
        steps: [
            { title: ['ফোন নম্বর দিয়ে খুলুন', 'Sign up with your phone'], text: ['ল্যাবের নাম, এলাকা আর সময় লিখুন।', 'Add your lab’s name, area and hours.'] },
            { title: ['দাম বসান', 'Add prices'], text: ['যে টেস্ট করেন তার দাম; ফাঁকা রাখলে "করি না"।', 'Prices for the tests you do; blank means “not offered”.'] },
            { title: ['লাইসেন্স দিন', 'Share your licence'], text: ['যাচাই হলে সবুজ ব্যাজ, তারপর বুকিং আসা শুরু।', 'Once checked you get the green badge and bookings start.'] },
        ],
        beforeAfter: [
            { label: ['দামের লিস্ট', 'Price list'], before: ['দেয়ালে বা কাগজে — রোগী এসে তবে জানে।', 'On the wall or paper — patients only learn on arrival.'], now: ['খোঁজার সময়ই দেখে, পাশের ল্যাবের সাথে তুলনা করে।', 'Seen while searching, side by side with other labs.'] },
            { label: ['ফার্মেসির পাঠানো রোগী', 'Patients sent by pharmacies'], before: ['খাতায় বা মুখে হিসাব, মাস শেষে গোলমাল।', 'Counted in a book or from memory — a mess at month end.'], now: ['প্রতিটা বুকিং কোন ফার্মেসির, নিজে থেকে লেখা; মাসের হিসাব তৈরি।', 'Each booking tagged with its pharmacy; the month’s statement is ready.'] },
        ],
        trust: {
            costTitle: ['লিস্ট ফ্রি', 'Free listing'],
            cost: ['লিস্টে থাকা, বুকিং নেওয়া আর রিপোর্ট পাঠানো ফ্রি। কোনো ফার্মেসি বুকিং দিলে শেষ হওয়া টেস্টে সেই ফার্মেসিকে ছোট ফি — মাসে একবার হিসাব। রোগীর দাম বাড়ে না।', 'Listing, bookings and sending reports are free. When a pharmacy books, a small fee goes to that pharmacy for finished tests — settled monthly. The patient’s price does not go up.'],
            data: ['রিপোর্ট দেখেন শুধু রোগী আর রোগী যাকে অনুমতি দেন। ফার্মেসি দেখে শুধু বুকিং কোন ধাপে আছে।', 'Only the patient — and whoever they allow — sees the report. A pharmacy sees only which step a booking is at.'],
            help: ['ফোনে বাংলায় সেটআপ; দামের লিস্ট আমরা তুলে দিতে পারি।', 'Set-up by phone in Bangla; we can enter your price list for you.'],
        },
        faq: [
            { q: ['খরচ কত?', 'What does it cost?'], a: ['লিস্ট আর বুকিং ফ্রি। ফার্মেসির মাধ্যমে আসা বুকিংয়ে সেই ফার্মেসিকে ছোট ফি, শুধু টেস্ট শেষ হলে।', 'Listing and bookings are free. Bookings that come through a pharmacy carry a small fee to that pharmacy, only for finished tests.'] },
            { q: ['রিপোর্ট কীভাবে রোগীর কাছে যায়?', 'How does the report reach the patient?'], a: ['PDF বা ছবি তুললেই রোগীর অ্যাপে চলে যায়, রোগী খবরও পান।', 'Upload a PDF or photo and it reaches the patient’s app, with a notification.'] },
            { q: ['বাসা থেকে নমুনা নিই না — তবুও চলবে?', 'We don’t do home collection — is that fine?'], a: ['হ্যাঁ। বাসার সুবিধা বন্ধ রাখুন, শুধু ল্যাবে আসা বুকিং পাবেন।', 'Yes. Switch home collection off and you get walk-in bookings only.'] },
            { q: ['হাসপাতাল বা ক্লিনিক কি যোগ দিতে পারবে?', 'Can hospitals or clinics join?'], a: ['শীঘ্রই। এখন ল্যাব, ডায়াগনস্টিক সেন্টার আর অ্যাম্বুলেন্স যোগ দিতে পারে।', 'Soon. Right now labs, diagnostic centres and ambulances can join.'] },
            FAQ_COMMON.data,
            FAQ_COMMON.cancel,
        ],
    },
    // Area partner / field agent (partner portal /partner — docs/partner/). Earnings (owner, 2026-11-17): 30% of the
    // first month + 10% monthly for 12 months + target bonus — ONE rule in lib/partnerEarnings.js (calculator below).
    partner: {
        partnerCalc: true,
        hero: {
            kicker: ['এলাকার পার্টনার ও এজেন্টদের জন্য', 'For area partners & agents'],
            titleA: ['এলাকার দোকান যুক্ত করুন,', 'Bring local shops on board,'],
            titleB: ['প্রতিটায় আয়', 'earn on each one'],
            sub: ['ফার্মেসিকে ফোনেই অ্যাপ দেখান, চালু করতে সাহায্য করুন। দোকান প্রথম মাসের টাকা দিলে ৩০%, তারপর ১২ মাস প্রতি মাসে ১০% — দোকান যত দিন চলে, আপনার আয়ও তত দিন আসে। টাকা তুলুন bKash-এ।', 'Show pharmacies the app on your phone and help them start. 30% when the shop pays its first month, then 10% every month for 12 months — as long as the shop runs, you keep earning. Withdraw to bKash.'],
            cta: { label: ['পার্টনার হতে আবেদন', 'Apply as a partner'], to: '/join?as=partner' },
            demo: '/partner',
            note: ['আবেদন ফ্রি · NID ও bKash যাচাইয়ের পর টাকা তোলা যায়', 'Free to apply · withdraw after NID and bKash are verified'],
            annot: ['আজকের লিড আর কমিশন — এক পাতায়', 'Today’s leads and commission on one page'],
        },
        pains: {
            title: ['মাঠে কাজ করতে যা কঠিন', 'What’s hard about field work'],
            sub: ['এজেন্ট আর মাঠকর্মীদের মুখে যা সবচেয়ে বেশি শুনি', 'What agents and field workers tell us most'],
            items: [
                { said: ['“পরিশ্রম আছে, নিয়মিত আয় নেই।”', '“Plenty of work, no steady income.”'], fix: ['প্রথম মাসে ৩০%, তারপর প্রতি মাসে ১০% — প্রতিটা চালু দোকান থেকে মাসে মাসে টাকা আসে, দোকান যত বাড়ে আয়ও তত বাড়ে।', '30% in the first month, then 10% every month — every live shop pays you month after month, and income grows with each shop.'] },
                { said: ['“দোকানদারকে দেখানোর মতো কিছু নেই।”', '“Nothing to show the shop owner.”'], fix: ['ফোনেই চালু ডেমো, লিফলেট, ছোট ভিডিও আর নিজের QR — সব তৈরি।', 'A working demo on your phone, leaflets, short videos and your own QR — all ready.'] },
                { said: ['“কার কাছে গেলাম, কী বলল — মনে থাকে না।”', '“I forget who I visited and what they said.”'], fix: ['লিড লিস্টে অবস্থা, নোট আর পরের ভিজিটের দিন।', 'A lead list with status, notes and the next visit date.'] },
                { said: ['“টাকা কবে পাব, জানি না।”', '“I never know when I’ll be paid.”'], fix: ['প্রতিটা কমিশন: অপেক্ষায় → অনুমোদিত → bKash-এ পাঠানো — সব দেখা যায়।', 'Every commission: pending → approved → sent to bKash — all visible.'] },
            ],
        },
        signature: {
            kind: 'route',
            kicker: ['একটা দোকান, শুরু থেকে কমিশন', 'One shop, start to commission'],
            title: ['লিড থেকে bKash পর্যন্ত', 'From lead to bKash'],
            sub: ['একজন পার্টনারের সাধারণ পথ', 'A partner’s usual path'],
            stops: [
                { title: ['দোকান খুঁজুন', 'Find a shop'], text: ['এলাকার ফার্মেসি লিড হিসেবে লিখুন — নাম, ফোন, কী বলল।', 'Add a local pharmacy as a lead — name, phone, what they said.'], stat: ['লিড যোগ — ১ মিনিট', 'Add a lead — 1 minute'] },
                { title: ['ফোনে ডেমো', 'Demo on your phone'], text: ['দোকানেই দেখান বিক্রি, স্টক, মেয়াদের সতর্কতা।', 'Show sales, stock and expiry alerts right in the shop.'], stat: ['১৪ দিন ফ্রি ট্রায়াল চালু', '14-day free trial started'] },
                { title: ['চালু করতে সাহায্য', 'Help them start'], text: ['ওষুধের লিস্ট, শুরুর স্টক, স্টাফ — প্রথম বিক্রি পর্যন্ত পাশে।', 'Medicine list, opening stock, staff — beside them up to the first sale.'], stat: ['প্রথম বিক্রি ✓', 'First sale ✓'] },
                { title: ['কমিশন', 'Commission'], text: ['প্রথম মাসে ৩০%, তারপর ১২ মাস প্রতি মাসে ১০% — bKash-এ তুলুন।', '30% in the first month, then 10% monthly for 12 months — withdraw to bKash.'], stat: ['Starter: ৳১৫০ + ৳৫০/মাস', 'Starter: ৳150 + ৳50/month'] },
            ],
        },
        solo: [
            ['লিডের লিস্ট, নোট আর পরের ভিজিট', 'Lead list, notes and next visits'],
            ['আপনার আনা দোকান চালু হতে কতদূর — এক নজরে', 'How far each of your shops is from going live'],
            ['প্রচার সামগ্রী: লিফলেট, ভিডিও, নিজের QR', 'Marketing kit: leaflets, videos, your own QR'],
            ['কমিশন আর bKash-এ টাকা তোলা', 'Commissions and bKash withdrawals'],
        ],
        network: [
            ['নিজের সহকারী এজেন্ট রাখুন, এলাকা ভাগ করুন', 'Add assistant agents and split your area'],
            ['এক মাসে ৫টা দোকানে ৳৫০০, ১০টায় ৳১,৫০০ বোনাস', 'A ৳500 bonus for 5 shops in a month, ৳1,500 for 10'],
            ['বড় প্ল্যানের দোকানে আয়ও বড় (Pro: ৳৩০০ + ৳১০০/মাস)', 'Bigger plan, bigger income (Pro: ৳300 + ৳100/month)'],
            soon('ডাক্তার ও ল্যাব যুক্ত করার পুরস্কার', 'Rewards for bringing doctors and labs'),
        ],
        steps: [
            { title: ['আবেদন করুন', 'Apply'], text: ['ফোন নম্বর আর আপনার এলাকা দিন।', 'Give your phone number and your area.'] },
            { title: ['যাচাই', 'Verification'], text: ['NID, bKash নম্বর আর ছোট একটা চুক্তি।', 'NID, bKash number and a short agreement.'] },
            { title: ['প্রথম লিড', 'First lead'], text: ['এলাকার একটা দোকানে গিয়ে ডেমো দেখান।', 'Visit a local shop and show the demo.'] },
        ],
        beforeAfter: [
            { label: ['লিডের হিসাব', 'Keeping track of leads'], before: ['খাতায় বা মনে — কে কবে কী বলল হারিয়ে যায়।', 'In a notebook or memory — who said what gets lost.'], now: ['প্রতিটা দোকানের অবস্থা, নোট আর পরের ভিজিট ফোনে।', 'Each shop’s status, notes and next visit on your phone.'] },
            { label: ['কমিশনের টাকা', 'Commission money'], before: ['মুখের কথা — কবে, কত পাবেন অনিশ্চিত।', 'A verbal promise — when and how much is unclear.'], now: ['প্রতিটা কমিশন আর তার অবস্থা দেখা যায়, bKash-এ তোলা।', 'Every commission and its status is visible; withdraw to bKash.'] },
        ],
        trust: {
            costTitle: ['ফ্রি', 'Free'],
            cost: ['পার্টনার হতে কোনো টাকা লাগে না। আয়: প্রথম মাসের ৩০% + পরের ১২ মাস প্রতি মাসে ১০% + মাসের লক্ষ্যে বোনাস। ট্রায়ালে কিছু নেই। প্ল্যানের দাম এখনো নমুনা।', 'No fee to become a partner. Income: 30% of the first month + 10% of each month for the next 12 + target bonuses. Nothing on a trial. Plan prices are still samples.'],
            costSample: true,
            data: ['আপনি দেখেন শুধু নিজের লিড আর আপনার আনা দোকান চালু হলো কি না — দোকানের বিক্রি বা হিসাব নয়।', 'You see only your own leads and whether your shops went live — never a shop’s sales or accounts.'],
            help: ['শুরুতে ফোনে বাংলায় শেখানো হয়; প্রথম কয়েকটা দোকানে আমাদের টিম পাশে থাকে।', 'We train you by phone in Bangla; our team backs you on your first few shops.'],
        },
        faq: [
            { q: ['কমিশন কখন পাব?', 'When do I get commission?'], a: ['আপনার আনা দোকান প্রথম মাসের টাকা দিলেই — ইনভয়েসই প্রমাণ, তাই নিজে থেকে অনুমোদিত হয়। তারপর bKash-এ তুলতে পারবেন।', 'As soon as a shop you brought pays its first month — the invoice is the proof, so it is approved by itself. Then withdraw to bKash.'] },
            { q: ['কমিশন কত?', 'How much is the commission?'], a: ['তিন ভাগে: ① প্রথম মাসের টাকার ৩০% (Starter ৳৫০০ → ৳১৫০) ② তারপর ১২ মাস প্রতি মাসের টাকার ১০% (৳৫০/মাস) ③ এক মাসে ৫টা দোকানে ৳৫০০, ১০টায় ৳১,৫০০ বোনাস। দোকান বন্ধ করলে মাসিক ভাগও বন্ধ।', 'Three parts: ① 30% of the first month (Starter ৳500 → ৳150) ② then 10% of each month for 12 months (৳50/month) ③ a ৳500 bonus for 5 shops in a month, ৳1,500 for 10. If a shop stops, its monthly share stops too.'] },
            { q: ['আমার সহকারীদের আনা দোকানের টাকা কে পাবে?', 'Who gets paid for my assistants’ shops?'], a: ['পুরো টাকা আপনার অ্যাকাউন্টে আসে; সহকারীদের আপনি নিজের মতো দেবেন। সহকারীরা অ্যাপ থেকে টাকা তোলেন না।', 'All of it comes to your account; you pay your assistants your own way. Assistants don’t withdraw from the app.'] },
            { q: ['ট্রায়ালে থাকা দোকানে কমিশন হয়?', 'Is there commission on a trial?'], a: ['না, শুধু টাকা দেওয়ার পর। ৩০ দিনের মধ্যে দোকান টাকা ফেরত নিলে সেই কমিশন বাতিল হয়।', 'No, only after payment. If the shop gets a refund within 30 days, that commission is reversed.'] },
            { q: ['সহকারী রাখতে পারব?', 'Can I have assistants?'], a: ['হ্যাঁ। সহকারীরা নিজের লিড আর ভিজিট দেখেন; টাকা তোলা শুধু আপনার।', 'Yes. Assistants see their own leads and visits; only you withdraw money.'] },
            { q: ['অন্য চাকরির পাশে করা যায়?', 'Can I do this alongside another job?'], a: ['হ্যাঁ। সময় আপনার; যত দোকান, তত আয়।', 'Yes. Your time is yours; more shops, more income.'] },
            FAQ_COMMON.data,
        ],
    },
};

/** Estimate model for the pharmacy savings calculator (clearly an estimate). */
export const SAVINGS_MODEL = {
    expiryCut: 0.6, // share of expiry loss avoided with alerts + FEFO + return claims
    duesCollect: 0.2, // extra share of outstanding dues collected per month with reminders
    leakage: 0.005, // counter cash mismatch avoided (share of sales)
    lostSales: 0.01, // sales kept by capturing out-of-stock demand (share of sales)
};
