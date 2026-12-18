// Guided demo tours ("ডেমো ট্যুর") as plain data — the same step lists are printed in the field-test guide.
// Read by: src/tour/Tour.jsx (overlay, chooser, results). Keep tour ids and step ids stable.
//
// Tour  = { id, title, who, minutes, icon, intro, start?(st), steps }
// Step  = {
//   id, title, body, task?,
//   route?   hash path (or (state) => path) opened when the step starts; skipped if already on that pathname,
//   keep?    true = don't navigate when already on the route's pathname (keeps the query the tester arrived with),
//   paths?   extra pathnames that count as "on this step" (otherwise a "go back to this step's page" link shows),
//   setup?   (st) => void — e.g. sign in the right demo user before the page opens (st = useStore() value),
//   target?  CSS selector or [selectors] in priority order — first visible one is spotlighted,
//   dim?     false = ring only, no dark backdrop (for steps where the tester works across the page),
//   place?   'top' | 'bottom' — force the card position on phones,
//   snap?    (state) => value saved when the step starts (for done checks that compare "before / after"),
//   done?    (state, ctx) => boolean — ctx = { since, snap, pathname }; true shows a green "হয়েছে ✓".
// }
// `since` is the ISO time the tour started — store rows carry ISO `at` stamps, so `after(since)(row.at)` = "made in this tour".

import { DEMO_USERS } from '../mock/slices/session';

// "made in this tour": stamped after the tour started and not in the future — seed rows are stamped at fixed hours of
// today (e.g. a due sale at 09:48), so a morning field test must not count them as the tester's own work.
const after = (since) => (x) => !!x && String(x) > since && String(x) <= new Date(Date.now() + 60000).toISOString();
const len = (a) => (Array.isArray(a) ? a.length : 0);

/** Sign in the demo user of `role` unless already signed in as that role (same call Login.jsx makes). */
const asRole = (role) => (st) => {
    if (st.session?.loggedIn && st.session.role === role) return;
    const u = DEMO_USERS.find((d) => d.role === role);
    if (u) st.sessionLogin({ ...u, setupDone: true });
};
const asDoctor = (st) => {
    if (st.doc_current !== 'd1') st.doc_switch('d1');
};
const community = (key) => (st) => {
    if (st.com_me !== key) st.com_setMe(key, true);
};

/** Login page spotlight: the role's demo-user button → (once picked) "OTP পাঠান" → the code box. :has() keeps it CSS-only. */
const loginTargets = (role) => ['[data-tour=login-code]', `body:has([data-tour=login-${role}].border-brand-500) [data-tour=login-send]`, `[data-tour=login-${role}]`, '[data-tour=login-demo-users]'];

// Day close: confirm sheet → "দিনশেষ করুন" (once a count is typed) → the counted-cash box → the whole card.
const DAYCLOSE = ['[data-tour=dayclose-confirm]', '[data-tour=dayclose-close]:not(:disabled)', '[data-tour=dayclose-input]', '[data-tour=dayclose-count]'];

const isSaleOf = (s, medicineId, minBase) => s.lines?.some((l) => l.medicineId === medicineId && l.baseQty >= minBase);

// Care Desk tour helpers — cases this pharmacy opened during the tour.
const ageOf = (s, pid) => (s.patients || []).find((p) => p.id === pid)?.age ?? 99;
const careNew = (s, since, fn = () => true) => (s.careCases || []).filter((c) => c.openedBy === 'shifa' && after(since)(c.openedAt) && fn(c));
const lastBookedCase = (s) =>
    [...(s.careCases || [])].filter((c) => c.bookedBy === 'shifa' && c.doctorId).sort((a, b) => String(b.openedAt).localeCompare(String(a.openedAt)))[0];
// New-case box: result step's next button ("OTC বাছুন" / "অনলাইনে ডাক্তার দেখান") → the question → complaint chips → walk-in → "নতুন কেস".
const CARE_NEW = ['[data-tour=care-next]', '[data-tour=care-question]', '[data-tour=care-complaints]', '[data-tour=care-walkin]', '[data-tour=care-new]'];
const asCaseDoctor = (st) => {
    const id = lastBookedCase(st)?.doctorId;
    if (id && st.doc_current !== id) st.doc_switch(id);
};
// POS spotlight, first visible wins: add box → pay sheet's finish button → search results (only while typing — the empty
// "বেশি বিক্রি হয়" grid is too big to ring) → phone "টাকা নিন" bar → search box.
const POS = ['[data-tour=pos-add-confirm]', '[data-tour=pos-pay]', '[data-tour=pos-add][role=listbox]', '[data-tour=pos-pay-open]', '[data-tour=pos-search]'];

export const TOURS = [
    {
        id: 'owner',
        title: 'ফার্মেসি মালিক',
        who: 'দোকানের মালিক / ম্যানেজার',
        minutes: 10,
        icon: 'store',
        intro: 'বিক্রি, মাল কেনা, বাকি আদায়, মেয়াদ, স্টক নেই হলে কী করবেন, দিনশেষ আর লাভ — দোকানের একটা পুরো দিন।',
        start: (st) => st.sessionLogout(),
        steps: [
            {
                id: 'o-intro',
                route: '/for/pharmacy',
                target: '#role-h',
                title: 'এটা কি আপনার জন্য?',
                body: 'এই পেজে লেখা আছে ফার্মেসির প্রতিদিনের কোন ঝামেলাগুলো এই অ্যাপ কমায়।',
                task: 'পাতাটা একটু নিচে স্ক্রল করে পড়ুন — আপনার দোকানের সমস্যাগুলো কি এখানে আছে?',
            },
            {
                id: 'o-login',
                route: '/login',
                paths: ['/pharmacy'],
                target: loginTargets('owner'),
                title: 'মালিক হিসেবে ঢুকুন',
                body: 'পাসওয়ার্ড লাগে না — মোবাইল নম্বর দিলে ফোনে কোড যায়। ডেমোতে কোড সবসময় 123456।',
                task: '“Hasan Ali — মালিক” ট্যাপ করুন → “OTP পাঠান” → 123456 লিখুন।',
                done: (s) => !!s.session?.loggedIn && s.session.role === 'owner',
            },
            {
                id: 'o-today',
                route: '/pharmacy',
                setup: asRole('owner'),
                target: '[data-tour=today-tasks]',
                title: 'আজকের কাজ',
                body: 'ড্যাশবোর্ডের এই লিস্টে আজ কী কী করতে হবে তা টিক চিহ্ন দিয়ে দেখায় — কাজ হলে নিজে থেকে টিক পড়ে।',
                task: 'লিস্টটা দেখুন — আজ কোন কাজগুলো এখনো বাকি?',
            },
            {
                id: 'o-sale',
                route: '/pharmacy/pos',
                setup: asRole('owner'),
                target: POS,
                dim: false,
                title: 'বিক্রি করুন (POS)',
                body: 'ওষুধের নাম লিখলেই লিস্ট আসে। স্ট্রিপ / পাতা / বক্স — যেভাবে বিক্রি করেন সেভাবেই।',
                task: 'এবার নিজে Napa Extra ২ স্ট্রিপ বিক্রি করুন: উপরের ঘরে “Napa Extra” লিখুন → কার্ডে চাপুন (বা Enter) → বক্সে “স্ট্রিপ” বাছা থাকে, নিচের সংখ্যা “২” চাপলেই কার্টে যোগ হয় → নিচের “টাকা নিন” → নগদ আর ঠিক টাকা বাছা থাকে → “বিক্রি শেষ করুন”।',
                done: (s, { since }) => (s.sales || []).some((x) => after(since)(x.at) && x.method === 'Cash' && isSaleOf(x, 2, 20)),
            },
            {
                id: 'o-receipt',
                paths: ['/pharmacy/pos'],
                target: '[data-tour=pos-receipt]',
                dim: false,
                title: 'রসিদ',
                body: 'বিক্রির সাথে সাথে রসিদ তৈরি হয় — প্রিন্ট করা যায়, কাস্টমারের ফোনে SMS-ও যায়। স্টক নিজে থেকেই কমে গেছে।',
                task: 'রসিদটা দেখুন → নিচে “SMS রসিদ — মোবাইল” ঘরে যেকোনো ১১ সংখ্যার নম্বর লিখে “SMS” চাপুন। (পরে “নতুন বিক্রি” চাপলে রসিদ বন্ধ হয়।)',
                done: (s, { since }) => (s.sales_smsLog || []).some((m) => m.kind === 'receipt' && after(since)(m.at)),
            },
            {
                id: 'o-purchase',
                route: '/pharmacy/purchase',
                paths: ['/pharmacy/stock'], // saving a purchase opens the stock page
                setup: asRole('owner'),
                target: ['body:has([data-tour=purchase-lines] li) [data-tour=purchase-save]', '[data-tour=purchase-lines]'],
                dim: false,
                title: 'যে মাল এলো, তুলুন',
                body: 'মেমো দেখে শুধু লিখুন কী এসেছে — কার কাছ থেকে, অ্যাপ নিজে বসায়। মেয়াদ রাখলে মেয়াদের হিসাব নিজে থেকে হবে। যতটুকু টাকা দেননি, সেই সাপ্লায়ারের বাকিতে যাবে।',
                task: '“হাতে লিখুন” → ওষুধ বাছুন (“থেকে” নিজে বসে) → পরিমাণ, দাম, মেয়াদ → “যোগ করে শেষ” → ডানে সারাংশে সাপ্লায়ার ধরে হিসাব দেখুন → “কেনা সেভ করুন”।',
                done: (s, { since }) => (s.purchases || []).some((p) => after(since)(p.at)),
            },
            {
                id: 'o-due',
                route: '/pharmacy/customers',
                setup: asRole('owner'),
                target: ['[data-tour=customer-collect]', '[data-tour=customer-list]'],
                dim: false,
                title: 'বাকির খাতা',
                body: 'কার কাছে কত বাকি, কতদিনের — খাতা খুঁজতে হয় না। এক ট্যাপে টাকা জমা বা SMS-এ মনে করিয়ে দেওয়া যায়।',
                task: 'বাকি আছে এমন একজন কাস্টমার খুলুন → “টাকা জমা নিন”-এ টাকা লিখে “জমা” চাপুন, অথবা “SMS” দিয়ে মনে করিয়ে দিন।',
                snap: (s) => (s.customers || []).reduce((a, c) => a + (c.due || 0), 0),
                done: (s, { since, snap }) =>
                    (s.customers || []).reduce((a, c) => a + (c.due || 0), 0) < (snap ?? Infinity) || (s.sales_smsLog || []).some((m) => m.kind === 'due' && after(since)(m.at)),
            },
            {
                id: 'o-expiry',
                route: '/pharmacy/stock?tab=expiring',
                setup: asRole('owner'),
                target: '[data-tour=stock-expiry-buckets]',
                title: 'মেয়াদ শেষ হওয়ার আগে',
                body: 'কোন ওষুধের মেয়াদ ৩০ / ৬০ / ৯০ দিনে শেষ হবে, আর তাতে কত টাকা আটকে আছে — আগে থেকেই দেখা যায়।',
                task: '“৩০ দিনের মধ্যে” বাকেটে ট্যাপ করুন — কোন ওষুধ আগে বিক্রি বা সাপ্লায়ারকে ফেরত দিতে হবে দেখুন।',
            },
            {
                id: 'o-oos',
                route: '/pharmacy/pos',
                setup: asRole('owner'),
                target: ['[data-tour=oos-why]', '[data-tour=pos-oos-request]', '[data-tour=pos-search]'],
                dim: false,
                title: 'স্টকে নেই? কাস্টমার ফেরত যাবে না',
                body: 'ওষুধ না থাকলে এক চাপে শর্ট লিস্টে রাখা যায়। জরুরি হলে টিক দিন — অ্যাপ নিজে সাপ্লায়ার বেছে জানাবে। কাস্টমার দাঁড়িয়ে থাকলে কাছের দোকানেও খোঁজা যায়।',
                task: 'POS-এ “Azithrocin” লিখুন (স্টকে নেই) → কার্ডের “চাওয়া রাখুন” চাপুন → পরিমাণ দিয়ে “লিস্টে রাখুন” চাপুন।',
                done: (s, { since }) => (s.requests || []).some((r) => after(since)(r.at) || (r.events || []).some((e) => after(since)(e.at))),
            },
            {
                id: 'o-dayclose',
                route: '/pharmacy/day-close',
                setup: asRole('owner'),
                target: DAYCLOSE,
                dim: false,
                title: 'দিনশেষ — ক্যাশ মেলান',
                body: 'ড্রয়ারে কত টাকা থাকার কথা অ্যাপ নিজে হিসাব করে দেয়। আপনি শুধু গুনে লিখবেন — কম-বেশি হলে সাথে সাথে দেখাবে।',
                task: '“গুনে পাওয়া টাকা” ঘরে ড্রয়ারের টাকা লিখুন → “দিনশেষ করুন” → “দিনশেষ করুন + মালিককে SMS”।',
                done: (s, { since }) => (s.sales_closings || []).some((c) => after(since)(c.closedAt)),
            },
            {
                id: 'o-pnl',
                route: '/pharmacy/profit-loss',
                setup: asRole('owner'),
                target: '[data-tour=pnl-story]',
                title: 'আসল লাভ কত হলো?',
                body: 'বিক্রি থেকে ওষুধের কেনা দাম, দোকান খরচ, নষ্ট/মেয়াদ শেষ — সব বাদ দিয়ে হাতে কত থাকলো, সহজ ভাষায়।',
                task: 'আজ লাভ না লোকসান — বড় অঙ্কটা দেখুন। তারপর উপরে “আরও” → “এই মাস” বেছে মাসের হিসাবও দেখে নিন।',
            },
            {
                id: 'o-simple',
                route: '/pharmacy',
                setup: asRole('owner'),
                target: ['[data-tour=simple-toggle]', '[data-tour=help-btn]'],
                title: 'সহজ মোড, সাহায্য আর থিম',
                body: 'ডানদিকে আপনার নামের অক্ষরে চাপুন → “এই পেজের সাহায্য”। সেখানে “সহজ মোড” চালু করলে শুধু প্রতিদিনের কাজের মেনু থাকে।',
                task: 'ডানদিকে নামের অক্ষরে চাপুন → “এই পেজের সাহায্য” → “সহজ মোড” চালু করুন → নিচে “থিম (রং)”-এ লাইট / ডার্ক বদলে দেখুন।',
                done: () => {
                    try {
                        return localStorage.getItem('care-ui-simple') === '1';
                    } catch {
                        return false;
                    }
                },
            },
        ],
    },
    {
        id: 'cashier',
        title: 'ক্যাশিয়ার',
        who: 'কাউন্টারের স্টাফ',
        minutes: 6,
        icon: 'cash',
        intro: 'ক্যাশিয়ারের দিন — নগদ বিক্রি, বাকিতে বিক্রি, ফেরত আর দিনশেষ। ক্যাশিয়ার কেনা দাম বা লাভ দেখতে পান না।',
        start: (st) => st.sessionLogout(),
        steps: [
            {
                id: 'c-login',
                route: '/login',
                paths: ['/pharmacy'],
                target: loginTargets('cashier'),
                title: 'ক্যাশিয়ার হিসেবে ঢুকুন',
                body: 'ক্যাশিয়ার ঢুকলেই সরাসরি বিক্রির পাতা (POS) খোলে। ডেমো OTP 123456।',
                task: '“Rahim — ক্যাশিয়ার” ট্যাপ করুন → “OTP পাঠান” → 123456 লিখুন।',
                done: (s) => !!s.session?.loggedIn && s.session.role === 'cashier',
            },
            {
                id: 'c-cash',
                route: '/pharmacy/pos',
                setup: asRole('cashier'),
                target: POS,
                dim: false,
                title: 'নগদ বিক্রি',
                body: 'নাম লিখুন বা কার্ডে চাপুন, বক্সে পরিমাণ দেখে যোগ করুন, টাকা নিন — রসিদ তৈরি, স্টক কমে যায়। (সহজ মোড — ⋯ মেনু থেকে দ্রুত মোড করা যায়।)',
                task: 'উপরের ঘরে “Napa 500” লিখুন → কার্ডে চাপুন → বক্সে সংখ্যা “১” চাপুন (বা “কার্টে যোগ করুন”) → নিচের “টাকা নিন” → “বিক্রি শেষ করুন”। নগদ আর ঠিক টাকা আগে থেকেই বাছা থাকে। রসিদ এলে “নতুন বিক্রি”।',
                done: (s, { since }) => (s.sales || []).some((x) => after(since)(x.at) && x.method === 'Cash' && x.role === 'cashier'),
            },
            {
                id: 'c-due',
                route: '/pharmacy/pos',
                setup: asRole('cashier'),
                // add box → pay sheet: "বাকি" chip until it is picked (the unpicked বাকি chip is amber), then "বাকিতে দিন" → results → "টাকা নিন" bar → customer chip
                target: ['[data-tour=pos-add-confirm]', '[data-tour=pos-methods]:has(.text-amber-800)', '[data-tour=pos-pay]', '[data-tour=pos-add][role=listbox]', '[data-tour=pos-pay-open]', '[data-tour=pos-customer]'],
                dim: false,
                title: 'বাকিতে বিক্রি',
                body: 'পরিচিত কাস্টমারকে বাকিতে দিলে সেটা তার বাকির খাতায় চলে যায় — সীমা পার হলে অ্যাপ সতর্ক করে।',
                task: 'উপরের “কাস্টমার” চিপে চাপুন → একজন বাছুন (যেমন Rokeya Begum) → ওষুধ লিখে কার্ডে চাপুন → সংখ্যায় চাপ দিন (কার্টে যোগ হয়) → নিচের “টাকা নিন” → “বাকি” চিপ → “বাকিতে দিন”।',
                done: (s, { since }) => (s.sales || []).some((x) => after(since)(x.at) && x.paid < x.total && x.customerId),
            },
            {
                id: 'c-return',
                route: '/pharmacy/returns',
                setup: (st) => {
                    asRole('cashier')(st);
                    // the cashier role has no "return" permission by default — the demo owner switches it on (Staff → অনুমতি)
                    if (!st.stk_perms?.Cashier?.return) st.stk_togglePerm('Cashier', 'return');
                },
                target: ['[data-tour=return-save]:not(:disabled)', '[data-tour=return-find]'],
                dim: false,
                title: 'ফেরত নিন',
                body: 'ইনভয়েস খুঁজে কোন ওষুধ কতটা ফেরত — ভালো থাকলে স্টকে ফেরে, নষ্ট হলে বিক্রি বন্ধ রাখা হয়। (ডেমোতে মালিক ক্যাশিয়ারকে “ফেরত” অনুমতি দিয়ে রেখেছেন — আসল দোকানে স্টাফ → অনুমতি থেকে চালু হয়।)',
                task: 'লিস্টের উপরের (এইমাত্র করা) বিলটা বাছুন → ওষুধের পাশে “সব” বা + দিয়ে পরিমাণ → কারণ ও অবস্থা বাছুন → নিচে “ফেরত নিন”।',
                snap: (s) => len(s.sales_returns),
                done: (s, { snap }) => len(s.sales_returns) > (snap ?? Infinity),
            },
            {
                id: 'c-dayclose',
                route: '/pharmacy/day-close',
                setup: asRole('cashier'),
                target: DAYCLOSE,
                dim: false,
                title: 'শিফট শেষ — ক্যাশ জমা',
                body: 'ক্যাশিয়ার শুধু নিজের শিফটের টাকা মেলান। মালিকের ফোনে দিনের সারাংশ SMS যায়।',
                task: '“গুনে পাওয়া টাকা” লিখুন → “দিনশেষ করুন” → “দিনশেষ করুন + মালিককে SMS”।',
                done: (s, { since }) => (s.sales_closings || []).some((c) => after(since)(c.closedAt)),
            },
            {
                id: 'c-noprofit',
                route: '/pharmacy/profit-loss',
                setup: asRole('cashier'),
                target: ['[data-tour=pnl-blocked]', '[data-tour=no-access]', '[data-tour=pnl-story]'],
                title: 'লাভ দেখা যায় না',
                body: 'ক্যাশিয়ারের কাছে কেনা দাম আর লাভ লুকানো থাকে। মালিক চাইলে স্টাফ → অনুমতি থেকে খুলে দিতে পারেন।',
                task: 'দেখুন — লাভ-লোকসানের পাতা ক্যাশিয়ারের জন্য বন্ধ।',
            },
        ],
    },
    {
        id: 'care',
        title: 'কেয়ার ডেস্ক (ফার্মাসিস্ট)',
        who: 'ফার্মাসিস্ট / কাউন্টারের দায়িত্বে যিনি',
        minutes: 12,
        icon: 'care',
        intro: 'রোগী বললেন “জ্বর, ওষুধ দিন” — প্রশ্ন, বিপদচিহ্ন যাচাই, OTC, POS আর ফলো-আপ। তারপর একটা শিশুর কেস: অনলাইন ডাক্তার → Rx ফিরে আসে → POS। AI সহায়তা করে, সিদ্ধান্ত আপনার।',
        start: asRole('pharmacist'),
        steps: [
            {
                id: 'cr-pos',
                route: '/pharmacy/pos',
                paths: ['/pharmacy/care-desk'],
                setup: asRole('pharmacist'),
                target: ['[data-tour=pos-care]', '[data-tour=pos-search]'],
                dim: false,
                title: 'রোগী: “২ দিন জ্বর, ওষুধ দিন”',
                body: 'সরাসরি ওষুধ না দিয়ে আগে কয়েকটা প্রশ্ন — বিপদচিহ্ন থাকলে কাউন্টারে ওষুধ নয়। POS থেকেই এক চাপে কেয়ার ডেস্ক।',
                task: 'POS-এ “রোগীর সমস্যা? (AI)” চাপুন।',
                done: (s, { pathname, since }) => pathname === '/pharmacy/care-desk' || careNew(s, since).length > 0,
            },
            {
                id: 'cr-ask',
                route: '/pharmacy/care-desk',
                keep: true,
                setup: asRole('pharmacist'),
                target: CARE_NEW,
                dim: false,
                title: '১ কে · ২ কী সমস্যা',
                body: 'প্রশ্ন আসে একটা একটা করে, বড় বাটনে। উত্তর অনুযায়ী প্রশ্ন বদলায়। উপরে “তথ্য কতটা পূর্ণ %” দেখায়।',
                task: '“নতুন রোগী (Walk-in)” → নাম Karim, বয়স 30, পুরুষ → “এগিয়ে যান” → “জ্বর” চিপ → “2 দিন” → “ঠিক আছে” · তাপমাত্রা 100.4°F “ঠিক আছে” · বাকি সব “না” (অ্যালার্জি / ওষুধ / দীর্ঘমেয়াদি রোগ “নেই”) → “ফলাফল দেখুন” → 🟢 “OTC বাছুন”।',
                done: (s, { since }) => careNew(s, since, (c) => (c.complaints || []).includes('fever') && ageOf(s, c.patientId) >= 12 && ['green', 'review'].includes(c.urgency)).length > 0,
            },
            {
                id: 'cr-otc',
                route: '/pharmacy/care-desk',
                keep: true,
                paths: ['/pharmacy/pos'], // "POS-এ পাঠান" opens the sale page
                setup: asRole('pharmacist'),
                target: ['[data-tour=care-otc-pos]', '[data-tour=care-otc]', '[data-tour=care-list]'],
                dim: false,
                title: '৩ ফলাফল → OTC (আপনার সিদ্ধান্ত)',
                body: 'শুধু প্রেসক্রিপশন ছাড়া বিক্রি করা যায় এমন ওষুধ, অ্যালার্জি বাদ দিয়ে — দরকার অনুযায়ী, স্টক দেখে নয়। পরামর্শপত্রে রোগীর বিপদচিহ্ন লাল করে লেখা থাকে।',
                task: 'একটু উপরে স্ক্রল করুন: Napa 500 আর ORS বাছা আছে — পরিমাণ দেখুন → “ফলো-আপ SMS”-এ “৪৮ ঘণ্টা” → চাইলে “পরামর্শপত্র প্রিন্ট করুন” → “ঠিক আছে — POS-এ পাঠান”।',
                done: (s, { since }) => careNew(s, since, (c) => c.status === 'otc_pending' || !!c.saleId).length > 0,
            },
            {
                id: 'cr-sell',
                route: '/pharmacy/pos',
                keep: true,
                setup: asRole('pharmacist'),
                target: POS,
                dim: false,
                title: 'বিক্রি — কেসের সাথে যুক্ত',
                body: 'উপরে “Care Case …” লেখা মানে এই বিল কেসের সাথে যাবে। বিক্রির পর কেসে ইনভয়েস নম্বর বসে আর ফলো-আপ SMS লাইনে যায়।',
                task: 'নিচের “টাকা নিন” → নগদ আর ঠিক টাকা বাছা থাকে → “বিক্রি শেষ করুন”। রসিদ এলে “নতুন বিক্রি”।',
                done: (s, { since }) => (s.sales || []).some((x) => after(since)(x.at) && x.caseId && x.lines?.length),
            },
            {
                id: 'cr-fu',
                route: '/pharmacy/care-desk?tab=fu',
                paths: ['/pharmacy/care-desk'],
                setup: asRole('pharmacist'),
                target: ['[data-tour=care-fu]', '[data-tour=care-list]'],
                dim: false,
                title: 'ফলো-আপ — রোগী কেমন আছেন',
                body: 'নির্দিষ্ট সময় পর রোগীর ফোনে SMS যায়: “ভালো / একই / খারাপ”। একই বা খারাপ হলে ডাক্তার দেখানোর পরামর্শ, নতুন বিপদচিহ্ন হলে জরুরি। (লিস্টে Sumon Mia-র উত্তর “একই আছে” — উদাহরণ।)',
                task: 'আপনার Karim-এর কেস খুলুন → “ডেমো: এখনই SMS পাঠান” → রোগীর উত্তর “ভালো” বাছুন।',
                done: (s, { since }) => careNew(s, since, (c) => c.followUp && ['answered', 'done'].includes(c.followUp.status)).length > 0,
            },
            {
                id: 'cr-child',
                route: '/pharmacy/care-desk',
                keep: true,
                setup: asRole('pharmacist'),
                target: CARE_NEW,
                dim: false,
                title: 'শিশুর জ্বর আর র‍্যাশ',
                body: 'একই প্রশ্ন, কিন্তু নিয়ম বলছে: জ্বরের সাথে র‍্যাশ = 🟠 ডাক্তার দেখান। কাউন্টারে ওষুধ দিয়ে শেষ নয়।',
                task: 'খোলা কেস থাকলে “← ফিরুন” → উপরে “নতুন কেস” → “নতুন রোগী (Walk-in)” → Mim, বয়স 4, মহিলা → “এগিয়ে যান” → “জ্বর” → 3 দিন · 102° · শ্বাসকষ্ট না · র‍্যাশ হ্যাঁ · বাকি না · পানি/দুধ খেতে পারছে হ্যাঁ · অ্যালার্জি/ওষুধ “নেই” → “ফলাফল দেখুন” → 🟠 → “অনলাইনে ডাক্তার দেখান”।',
                done: (s, { since }) => careNew(s, since, (c) => ageOf(s, c.patientId) < 12 && c.urgency === 'yellow').length > 0,
            },
            {
                id: 'cr-book',
                route: '/pharmacy/care-desk',
                keep: true,
                paths: ['/pharmacy/pos'],
                setup: asRole('pharmacist'),
                target: ['[data-tour=care-book-confirm]', '[data-tour=care-book-quick]', '[data-tour=care-book]', '[data-tour=care-book-open]', '[data-tour=pos-pay]', '[data-tour=pos-pay-open]', '[data-tour=care-list]'],
                dim: false,
                title: 'অনলাইন ডাক্তার — ফি আগে',
                body: 'AI বিভাগ বলে (শিশু), “সেরা ডাক্তার” নয়। ক্রম: পছন্দের → কানেক্টেড → অন্যরা, ফি ডাক্তারের নির্ধারিত। ফি নিয়ে তবেই বুক — টাকা “ডাক্তার ফি খাতায়” ওঠে, ওষুধের বিক্রিতে মেশে না।',
                task: 'সবুজ “এক চাপে বুক” কার্ডে Dr. Nusrat Jahan · ভিডিও · সবচেয়ে আগের সময় বাছা থাকে → “৳… ক্যাশ নিলাম — বুক করুন” → “ঠিক আছে”। সময় বা টাকার ধরন বদলাতে চাইলে নিচের “পরের ধাপ”। (বক্স বন্ধ হয়ে গেলে: লিস্টে Mim-এর কেস → “অনলাইনে ডাক্তার দেখান”)',
                done: (s, { since }) => (s.appointments || []).some((a) => a.bookedBy === 'shifa' && a.paid && careNew(s, since, (c) => c.id === a.caseId).length > 0),
            },
            {
                id: 'cr-doctor',
                route: '/doctor/queue',
                paths: ['/doctor'],
                setup: asCaseDoctor,
                target: ['[data-tour=rx-actions]', '[data-tour=doc-case-join]'],
                dim: false,
                title: 'ডাক্তারের দিক',
                body: 'ডাক্তার কেসটা পান রোগীর উত্তর আর AI সারাংশসহ — আবার সব জিজ্ঞেস করতে হয় না। ফার্মাসিস্ট রোগীর পাশে বসে থাকেন।',
                task: '“অনলাইন কল”-এ Mim-এর কেসে “কলে যোগ দিন” → উপরে “Rx লিখুন” ট্যাব → ওষুধ খুঁজে যোগ করুন (যেমন “Napa” লিখে Napa Syrup) → নিচে “প্রেসক্রিপশন দিন” → “হ্যাঁ, দিন” → সবুজ “দেখা শেষ করুন”।',
                done: (s, { since }) => (s.prescriptions || []).some((r) => r.caseId && after(since)(r.issuedAt) && careNew(s, since, (c) => c.id === r.caseId).length > 0),
            },
            {
                id: 'cr-rx',
                route: '/pharmacy/care-desk?tab=rx',
                paths: ['/pharmacy/care-desk', '/pharmacy/pos'],
                setup: asRole('pharmacist'),
                target: ['[data-tour=care-rx-pos]', '[data-tour=care-list]', ...POS],
                dim: false,
                title: 'Rx ফিরে এসেছে — একই দোকানে',
                body: 'রোগী রাজি ছিলেন, তাই ডাক্তারের Rx সরাসরি এই ফার্মেসিতে এসেছে। উপরের 🔔-তে “Rx এসেছে”। হাতের লেখা পড়ার ঝামেলা নেই।',
                task: 'Mim-এর কেসে “প্রেসক্রিপশন বিক্রির পাতায় নিন” → নিচের “টাকা নিন” → “বিক্রি শেষ করুন”। কেসটা নিজে থেকে বন্ধ হয়।',
                done: (s, { since }) => (s.sales || []).some((x) => after(since)(x.at) && x.rxId && x.caseId),
            },
            {
                id: 'cr-account',
                route: '/pharmacy/doctors?tab=account',
                paths: ['/pharmacy/doctors'],
                setup: asRole('owner'),
                target: ['[data-tour=payer-accounts]'],
                dim: false,
                title: 'ডাক্তারের হিসাব — আগে টাকা না বাকি (মালিক)',
                body: 'Dr. Mahmudul-এর সাথে চুক্তি চালু — সীমা ছাড়া, মাসিক শোধ, পার্টনার রেট (ভিডিও ৳৭০০ → ৳৪০০) — তাই তাঁকে বুক করলে “বাকিতে — হিসাবে” আর কম দামে চলে। Dr. Nusrat-এর সাথেও সীমা ছাড়া, কিন্তু ৩০ দিনের বেশি পুরনো বাকি — তাই লাল সতর্কতা। দুই পক্ষ একই স্টেটমেন্ট ও চুক্তি দেখে; “কথা বলুন” দিয়ে চ্যাট। নিচে আপনার “সেবা ফি” আয় আলাদা।',
                task: 'Dr. Mahmudul Hasan-এর কার্ডে “শোধ করুন” → bKash → “৳… bKash-এ পাঠান”। (চাইলে আগে “স্টেটমেন্ট” খুলে দেখুন)',
                // a settlement has no apptId — the "আগে টাকা" row written when Mim's visit fee was paid at POS must not count
                done: (s, { since }) => (s.doc_accountRows || []).some((r) => r.partnerId === 'shifa' && r.kind === 'payment' && !r.apptId && after(since)(r.at)),
            },
        ],
    },
    {
        id: 'doctor',
        title: 'ডাক্তার',
        who: 'MBBS / বিশেষজ্ঞ ডাক্তার',
        minutes: 6,
        icon: 'doctor',
        intro: 'ডিজিটাল প্রেসক্রিপশন লিখে রোগী ও ফার্মেসিতে পাঠানো, ফলো-আপ, রোগীর ইতিহাস আর কমিউনিটিতে প্রশ্নের উত্তর।',
        start: asDoctor,
        steps: [
            {
                id: 'd-home',
                route: '/doctor',
                setup: asDoctor,
                title: 'ডাক্তারের ড্যাশবোর্ড',
                body: 'আজকের রোগীর লাইন, কার ফলো-আপ বাকি, আজকের আয় — এক জায়গায়।',
                task: 'পাতাটা স্ক্রল করে দেখুন — আজ কতজন রোগী অপেক্ষায়?',
            },
            {
                id: 'd-rx',
                route: '/doctor/rx/new',
                paths: ['/doctor/rx'],
                setup: asDoctor,
                // "রোগী বাছুন" until a patient is picked, then the sticky "প্রেসক্রিপশন দিন" bar (the card sits above it)
                target: ['[data-tour=rx-pick-patient]', '[data-tour=rx-actions]'],
                dim: false,
                title: 'ডিজিটাল প্রেসক্রিপশন লিখুন',
                body: 'ওষুধের নাম লিখলেই আসে, ডোজ বাছলে কত পিস লাগবে নিজে হিসাব হয়। রোগীর অ্যালার্জি থাকলে সাথে সাথে থামিয়ে দেয়।',
                task: '“রোগী বাছুন” → একজন রোগী → “কী সমস্যা” চিপ বাছুন বা লিখুন → “℞ ওষুধ”-এ নাম লিখে (যেমন Napa) ওষুধ যোগ করুন → নিচে “প্রেসক্রিপশন দিন” → “হ্যাঁ, দিন”। (কার্ডটা ছোট করে নিলে পুরো পাতা দেখা যায়)',
                done: (s, { since }) => (s.prescriptions || []).some((r) => r.doctorId === 'd1' && after(since)(r.issuedAt)),
            },
            {
                id: 'd-send',
                route: (s) => {
                    const mine = (s.prescriptions || []).filter((r) => r.doctorId === 'd1' && ['issued', 'dispensed'].includes(r.status));
                    const last = mine.sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')))[0];
                    return last ? `/doctor/rx/${last.id}` : '/doctor/rx';
                },
                paths: ['/doctor/rx'],
                setup: asDoctor,
                target: '[data-tour=rx-send]',
                title: 'ফার্মেসিতে পাঠান',
                body: 'প্রতিটা প্রেসক্রিপশনের একটা Rx Code আর QR থাকে। রোগীর সম্মতিতে ফার্মেসি সেটা দেখে ঠিক ওষুধ দেয় — হাতের লেখা পড়ার ঝামেলা নেই।',
                task: '“ফার্মেসিতে পাঠান” → Shifa Pharmacy → “রোগীর সম্মতিতে পাঠান”। চাইলে “রোগীকে পাঠান”-ও চেষ্টা করুন।',
                done: (s, { since }) => (s.prescriptions || []).some((r) => (r.access || []).some((a) => after(since)(a.at))),
            },
            {
                id: 'd-followup',
                route: '/doctor/followups',
                setup: asDoctor,
                target: '[data-tour=fu-queue]',
                dim: false,
                title: 'ফলো-আপ',
                body: 'রোগী কেমন আছেন অ্যাপ নিজে জিজ্ঞেস করে। লাল = আগে দেখুন, হলুদ = আজ দেখুন, সবুজ = ঠিক আছে।',
                task: 'একজন রোগীর উত্তর পড়ুন → বড় “পরামর্শ” বাটনটা চাপুন (লাল = কল, হলুদ = পরের খালি সময়ে এক চাপে বুক, সবুজ = দেখা হলো)। অন্য কিছু চাইলে নিচের “সময় দিন” বা “দেখা হলো”।',
                snap: (s) => (s.followups || []).filter((f) => ['reviewed', 'consult_booked'].includes(f.status)).length,
                done: (s, { snap }) => (s.followups || []).filter((f) => ['reviewed', 'consult_booked'].includes(f.status)).length > (snap ?? Infinity),
            },
            {
                id: 'd-history',
                route: '/doctor/patients',
                paths: ['/doctor/patients'], // the opened patient (/doctor/patients/:id) is still this step
                setup: asDoctor,
                target: '[data-tour=doc-patient-list]',
                title: 'রোগীর ইতিহাস',
                body: 'আগের প্রেসক্রিপশন, রিপোর্ট, অ্যালার্জি, ভিজিট — রোগীর ফোন নম্বর দিয়ে এক জায়গায়।',
                task: 'লিস্ট থেকে একজন রোগী খুলুন — তার আগের সব প্রেসক্রিপশন দেখুন।',
                done: (s, { pathname }) => /^\/doctor\/patients\/.+/.test(pathname),
            },
            {
                id: 'd-partners',
                route: '/doctor/partners',
                setup: asDoctor,
                target: ['[data-tour=doc-partners]'],
                dim: false,
                title: 'পার্টনার ও বাকি',
                body: 'কে আপনাকে বাকিতে বুক করতে পারবে আপনি ঠিক করেন — চুক্তি (বাকির ধরন, শোধের সময়, পার্টনার রেট) বা বাকি সেটিং। Shifa-র সাথে চুক্তি v2 চালু; Lakeside একটা প্রস্তাব পাঠিয়েছে — এক ট্যাপে গ্রহণ করা যায় (ভেরিফায়েড না হওয়ায় শুধু আগে টাকা)। দেরি হলে (Md. Abdur Rahim) পরের বুকিং আগে টাকায়।',
                task: 'Shifa Pharmacy-র “স্টেটমেন্ট” → “টাকা পেয়েছি” ঘরে টাকা লিখে “পেয়েছি”। (চাইলে পরে কারো “বাকি সেটিং”-ও খুলে দেখুন)',
                done: (s, { since }) => (s.doc_accountRows || []).some((r) => r.doctorId === 'd1' && r.kind === 'payment' && !r.apptId && after(since)(r.receivedAt || r.at)),
            },
            {
                id: 'd-community',
                route: '/community/qa',
                paths: ['/community'],
                setup: community('doc:d1'),
                target: ['[data-tour=post-reply]', '[data-tour=qa-list]'],
                dim: false,
                title: 'কমিউনিটিতে উত্তর দিন',
                body: 'মানুষের স্বাস্থ্য-প্রশ্নের উত্তর দিলে আপনার নামের পাশে “যাচাইকৃত ডাক্তার” দেখায় — নতুন রোগী আপনাকে চিনবে।',
                task: 'একটা প্রশ্ন খুলুন → নিচে উত্তর লিখে পাঠান (সাধারণ পরামর্শ, প্রেসক্রিপশন নয়)।',
                done: (s, { since }) => (s.com_posts || []).some((p) => (p.replies || []).some((r) => String(r.author || '').startsWith('doc:') && after(since)(r.at))),
            },
        ],
    },
    {
        id: 'patient',
        title: 'রোগী / পরিবার',
        who: 'রোগী বা পরিবারের যে কেউ',
        minutes: 6,
        icon: 'patient',
        intro: 'কাছের ফার্মেসিতে ওষুধ খোঁজা ও রিজার্ভ, ওষুধ খাওয়ার রিমাইন্ডার, পরিবারের সবার হিসাব, ডাক্তার বুকিং আর কমিউনিটি।',
        start: community('pt:pt3'),
        steps: [
            {
                id: 'p-search',
                route: '/',
                paths: ['/patient/medicines'], // "অর্ডার / রিজার্ভ করুন" opens the medicine list
                target: '#hero-med',
                title: 'ওষুধ খুঁজুন',
                body: 'কোন কাছের ফার্মেসিতে ওষুধটা আছে আর দাম কত — ঘুরে ঘুরে খুঁজতে হয় না।',
                task: 'এখানে “Napa” লিখুন → লিস্ট থেকে একটা ওষুধ ট্যাপ করুন → নিচে স্ক্রল করে কাছের ফার্মেসি আর দাম দেখুন → “অর্ডার / রিজার্ভ করুন” চাপুন।',
                done: (s, { pathname }) => pathname.startsWith('/patient/medicines'),
            },
            {
                id: 'p-order',
                route: '/patient/medicines?add=2',
                keep: true,
                paths: ['/patient/orders'], // sending the order opens "my orders"
                target: '[data-tour=pt-pharmacy-results]',
                dim: false,
                title: 'রিজার্ভ বা অর্ডার',
                body: 'যে ফার্মেসিতে সব ওষুধ আছে সেটা সবুজ দেখায়। দোকানে গিয়ে নেবেন (রিজার্ভ) অথবা বাসায় ডেলিভারি।',
                task: 'নিচের লিস্ট থেকে একটা ফার্মেসি বাছুন → “দোকানে নেব” বা “বাসায় দিন” → নিচের “রেখে দিতে বলুন” / “অর্ডার করুন”।',
                done: (s, { since }) => (s.orders || []).some((o) => after(since)(o.at)),
            },
            {
                id: 'p-reminders',
                route: '/patient/reminders',
                target: '[data-tour=pt-doses]',
                title: 'ওষুধ খাওয়ার রিমাইন্ডার',
                body: 'ডাক্তারের প্রেসক্রিপশন থেকে নিজে থেকেই সময় ধরে মনে করিয়ে দেয় — খেয়েছেন কি না টিক দিয়ে রাখুন।',
                task: 'আজকের একটা ডোজে “খেয়েছি” (✓) ট্যাপ করুন।',
                done: (s, { since }) => Object.values(s.pat_doseLog || {}).some((d) => after(since)(d?.at)),
            },
            {
                id: 'p-family',
                route: '/patient/family',
                target: '[data-tour=fam-add]',
                title: 'পরিবারের সবাই এক অ্যাকাউন্টে',
                body: 'মা-বাবা, বাচ্চা — সবার প্রেসক্রিপশন, রিমাইন্ডার, টিকা এক ফোনে।',
                task: '“সদস্য যোগ করুন” → নাম, সম্পর্ক, বয়স → “সেভ করুন”। অথবা কারো পাশে “এঁর জন্য দেখুন” চাপুন।',
                snap: (s) => ({ n: len(s.patients), m: s.pat_member }),
                done: (s, { snap }) => !!snap && (len(s.patients) > snap.n || s.pat_member !== snap.m),
            },
            {
                id: 'p-doctor',
                route: '/patient/doctors?tab=find',
                target: '[data-tour=pt-doctor-list]',
                dim: false,
                title: 'ডাক্তার খুঁজে বুক করুন',
                body: 'বিশেষজ্ঞ, ফি, ভাষা দেখে ডাক্তার বাছুন — চেম্বারে বা ভিডিওতে।',
                task: 'একজন ডাক্তারের “প্রোফাইল” → “সিরিয়াল নিন” → কার জন্য, কীভাবে, দিন ও সময় বাছুন → “টাকা দিতে যান” → “৳… দিন”।',
                snap: (s) => len(s.appointments),
                done: (s, { snap }) => len(s.appointments) > (snap ?? Infinity),
            },
            {
                id: 'p-community',
                route: '/community/qa',
                paths: ['/community'],
                setup: community('pt:pt3'),
                target: '[data-tour=qa-ask]',
                title: 'প্রশ্ন করুন',
                body: 'ডাক্তার, ফার্মাসিস্ট আর অভিজ্ঞ মানুষ উত্তর দেন। চাইলে নাম গোপন রেখেও জিজ্ঞেস করা যায়।',
                task: '“প্রশ্ন করুন” চাপুন → আপনার প্রশ্ন লিখে “প্রশ্ন পোস্ট করুন”।',
                done: (s, { since }) => (s.com_posts || []).some((p) => p.author === s.com_me && after(since)(p.at)),
            },
            {
                id: 'p-blood',
                route: '/community/blood',
                paths: ['/community'],
                setup: community('pt:pt3'),
                target: '[data-tour=blood-request]',
                title: 'রক্তের দরকার হলে',
                body: 'রক্তের গ্রুপ আর হাসপাতাল দিলে কাছের ডোনারদের কাছে খবর যায় — ফোন নম্বর গোপন থাকে।',
                task: '“রক্তের অনুরোধ করুন” চাপুন → গ্রুপ, হাসপাতাল আর যোগাযোগের নম্বর দিন → “অনুরোধ প্রকাশ করুন”। (অথবা শুধু দেখে নিন)',
                done: (s, { since }) => (s.com_blood || []).some((b) => after(since)(b.at)),
            },
        ],
    },
    {
        id: 'supplier',
        title: 'সাপ্লায়ার',
        who: 'ডিস্ট্রিবিউটর / কোম্পানি / MR',
        minutes: 5,
        icon: 'truck',
        intro: 'ফার্মেসি থেকে আসা অর্ডার, কোন দোকানে কত বাকি, আর কোন এলাকায় কোন ওষুধের চাহিদা।',
        steps: [
            {
                id: 's-home',
                route: '/supplier',
                target: ['[data-tour=sup-claim]'],
                dim: false,
                title: 'সাপ্লায়ারের ড্যাশবোর্ড',
                body: 'নতুন অর্ডার, ডেলিভারি, বাকি আর চাহিদা — এক নজরে। প্রোফাইল দাবি করলে যে ফার্মেসিগুলো আপনাকে আগে থেকে রেখেছে, সব এখানে চলে আসে।',
                task: '“OTP পাঠান” → যেকোনো ৬ সংখ্যা → “যাচাই করুন” → “…সম্পর্ক যুক্ত করুন” → “ড্যাশবোর্ডে যান” (বক্স না এলে উপরের “প্রোফাইল দাবি করুন”)। তারপর দেখুন — আজ কতগুলো অর্ডার নতুন?',
                done: (s) => !!s.sup_profile?.claimed,
            },
            {
                id: 's-orders',
                route: '/supplier/orders?tab=new',
                target: ['[data-tour=sup-dispatch]', '[data-tour=sup-orders]'],
                dim: false,
                title: 'ফার্মেসির অর্ডার',
                body: 'ফার্মেসি অর্ডার দিলে এখানে আসে, বাকির সীমাও পাশে দেখায়। Dispatch করলে ফার্মেসি নোটিফিকেশন পায়।',
                task: 'নতুন অর্ডারে (PO-79 · Shifa Pharmacy) “পাঠান” চাপুন → প্রতিটা ওষুধের ব্যাচ ও মেয়াদ দেখে নিচে আবার “পাঠান”।',
                done: (s, { since }) => (s.purchaseOrders || []).some((p) => after(since)(p.dispatchedAt)),
            },
            {
                id: 's-dues',
                route: '/supplier/finance?tab=receivables',
                target: ['[data-tour=sup-collect]', '[data-tour=sup-finance]'], // first shop's "টাকা নিন" in the dues list
                dim: false,
                title: 'বাকির হিসাব',
                body: 'কোন দোকানে কত টাকা কতদিন ধরে বাকি — খাতা ছাড়াই। কালেকশন লিখলে দুই পক্ষের হিসাব মিলে যায়।',
                task: 'নিচের লিস্টে একটা দোকানের পাশে “টাকা নিন” → “পুরো বাকি” বা “অর্ধেক” চাপুন (অথবা টাকা লিখুন) → “সেভ করুন”।',
                snap: (s) => len(s.sup_collections),
                done: (s, { snap }) => len(s.sup_collections) > (snap ?? Infinity),
            },
            {
                id: 's-insight',
                route: '/supplier/insights',
                target: ['[data-tour=sup-insights]', '[data-tour=sup-insights-grid]'],
                title: 'এলাকার চাহিদা',
                body: 'কোন এলাকায় কোন ওষুধ বেশি চাওয়া হচ্ছে, কোন চাহিদা আপনি মিস করেছেন — আগে থেকে জানলে আগে মাল পৌঁছায়।',
                task: '“৩০ দিন ফ্রি চালু করুন” চাপুন → এলাকা অনুযায়ী চাহিদা দেখুন।',
                done: (s) => !!s.sup_insightsTrial,
            },
        ],
    },
];

export const tourById = (id) => TOURS.find((t) => t.id === id);

/** Landing role page (/for/:role) → tour id. */
export const TOUR_FOR_ROLE = { pharmacy: 'owner', doctor: 'doctor', patient: 'patient', supplier: 'supplier', rural: 'doctor' };
