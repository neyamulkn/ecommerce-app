// শেখা (NK Health Academy, working name) — ONE course catalog for every portal (decided from the learning chat:
// central learning service + a door in each portal). A course says who it is for (`for`: pharmacy / doctor / patient /
// supplier / community) and how it is sold (free / paid / demo = first lessons free / live = webinar or seminar).
// Instructors (pharmacist, doctor, trainer, institute) apply → Admin checks the person + reviews the content → publish.
// Money: the learner pays the platform; instructor share is a PROPOSAL (70 / 25 platform / 5 payment) set later by Admin.
// Certificates are the platform's own completion certificate — never shown as a government / PCB certificate.
//
// Actions: lx_join (enroll / buy), lx_lesson (class done), lx_quiz (end quiz → certificate), lx_giveStaff (owner → staff),
//          lx_apply (partner request — small version: a contact, not a self-serve studio), lx_decideApp (Admin).
// Own keys (prefix lx_):
//   lx_enroll  { [courseId]: { at, paid, method, done } }          the logged-in person's courses (demo: one learner)
//   lx_assign  [{ id, courseId, staffId, name, at, by, done }]       pharmacy owner → staff training
//   lx_apps    [{ id, at, name, phone, role, topic, kind, price, status:'pending' }]  "এখানে কোর্স করান" requests
// Real build: learning_core / enrollment / instructor / payment modules (see docs/cross/learning-academy.md).

const iso = (dayOffset, h = 10, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

export const KIND_BN = { free: 'ফ্রি', paid: 'পেইড', demo: 'কিছু ক্লাস ফ্রি', live: 'লাইভ' };
export const FOR_BN = { pharmacy: 'ফার্মেসি', doctor: 'ডাক্তার', patient: 'রোগী ও পরিবার', supplier: 'সাপ্লায়ার / MR', community: 'সবার জন্য' };
export const SHARE = { instructor: 70, platform: 25, payment: 5 }; // proposal — Admin sets the real split

// নমুনা catalog. `tags` feed the "সম্পর্কিত" suggestions in every portal's ask box.
export const LX_COURSES = [
    { id: 'LX-1', title: 'ফার্মেসি ব্যবসার A–Z', sub: 'লাইসেন্স, কেনা, স্টক, লাভ-ক্ষতি, বাকি — হাতে-কলমে', for: ['pharmacy', 'community'], kind: 'demo', price: 1500, by: 'রাশেদা খাতুন', byRole: 'ফার্মাসিস্ট (Grade A)', lessons: 24, demoLessons: 3, mins: 420, rating: 4.7, learners: 318, tags: ['ব্যবসা', 'লাভ', 'স্টক', 'লাইসেন্স', 'হিসাব'], outline: ['দোকান শুরু ও লাইসেন্স', 'কোথা থেকে কিনবেন, কেনা দাম', 'স্টক, ব্যাচ, মেয়াদ (FEFO)', 'আসল লাভ বোঝা', 'বাকি ও দেনা-পাওনা'] },
    { id: 'LX-2', title: 'OTC না প্রেসক্রিপশন — নিয়ম ও নিরাপত্তা', sub: 'কোন ওষুধ প্রেসক্রিপশন ছাড়া নয়, অ্যান্টিবায়োটিক আইন, কখন ডাক্তারের কাছে পাঠাবেন', for: ['pharmacy', 'community'], kind: 'free', price: 0, by: 'NK টিম + ডা. মাহমুদুল হাসান', byRole: 'রিভিউ: মেডিসিন বিশেষজ্ঞ', lessons: 8, mins: 90, rating: 4.8, learners: 1204, tags: ['OTC', 'অ্যান্টিবায়োটিক', 'আইন', 'নিরাপত্তা', 'প্রেসক্রিপশন'], outline: ['OTC লিস্ট', 'অ্যান্টিবায়োটিক বিক্রির আইন', 'শিশু, গর্ভবতী, বয়স্ক', 'কখন ডাক্তারের কাছে পাঠাবেন'] },
    { id: 'LX-3', title: 'কাউন্টার স্টাফ ট্রেনিং', sub: 'POS, কাস্টমার সার্ভিস, ভুল কমানো — মালিক স্টাফকে দিতে পারেন', for: ['pharmacy'], kind: 'paid', price: 600, by: 'NK Academy', byRole: 'প্রশিক্ষক টিম', lessons: 10, mins: 120, rating: 4.6, learners: 540, tags: ['স্টাফ', 'POS', 'কাস্টমার', 'কাউন্টার'], outline: ['বিল করা ও ফেরত', 'রিসিটে কী লিখবেন', 'রাগী কাস্টমার সামলানো', 'ক্যাশ মেলানো'] },
    { id: 'LX-4', title: 'ওষুধ কীভাবে রাখবেন, ফ্রিজ ও মেয়াদ', sub: 'তাপমাত্রা, ইনসুলিন, মেয়াদ শেষ ওষুধের বিক্রি বন্ধ', for: ['pharmacy', 'supplier'], kind: 'free', price: 0, by: 'রাশেদা খাতুন', byRole: 'ফার্মাসিস্ট (Grade A)', lessons: 6, mins: 60, rating: 4.7, learners: 690, tags: ['ওষুধ রাখা', 'ফ্রিজ', 'মেয়াদ', 'ইনসুলিন'], outline: ['কোন ওষুধ ফ্রিজে', 'তাপমাত্রা লগ', 'মেয়াদ শেষ হলে কী করবেন'] },
    { id: 'LX-5', title: 'ডায়াবেটিস নিয়ে ভালো থাকা', sub: 'সুগার মাপা, খাবার, ওষুধের নিয়ম, পায়ের যত্ন', for: ['patient', 'community'], kind: 'free', price: 0, by: 'ডা. মাহমুদুল হাসান', byRole: 'মেডিসিন বিশেষজ্ঞ', lessons: 7, mins: 70, rating: 4.9, learners: 2210, tags: ['ডায়াবেটিস', 'সুগার', 'মেটফরমিন', 'খাবার'], outline: ['সুগার কখন মাপবেন', 'কী খাবেন', 'ওষুধ বাদ পড়লে', 'পায়ের যত্ন'] },
    { id: 'LX-6', title: 'উচ্চ রক্তচাপ: ঘরে মাপা ও নিয়ম', sub: 'সঠিকভাবে প্রেশার মাপা, লবণ, ওষুধ নিয়মিত খাওয়া', for: ['patient', 'community'], kind: 'free', price: 0, by: 'ডা. কামাল উদ্দিন', byRole: 'হৃদরোগ বিশেষজ্ঞ', lessons: 5, mins: 45, rating: 4.8, learners: 1530, tags: ['প্রেশার', 'রক্তচাপ', 'বিসোপ্রোলল', 'লবণ'], outline: ['প্রেশার মাপার নিয়ম', 'কতটা লবণ', 'ওষুধ কেন বন্ধ করবেন না'] },
    { id: 'LX-7', title: 'শিশুর জ্বর ও ডায়রিয়া — মায়েদের জন্য', sub: 'কখন ঘরে, কখন হাসপাতালে; স্যালাইন বানানো; ওজন অনুযায়ী সিরাপ', for: ['patient', 'community'], kind: 'demo', price: 300, by: 'ডা. নুসরাত জাহান', byRole: 'শিশু বিশেষজ্ঞ', lessons: 9, demoLessons: 2, mins: 80, rating: 4.9, learners: 870, tags: ['শিশু', 'জ্বর', 'ডায়রিয়া', 'স্যালাইন', 'সিরাপ'], outline: ['জ্বর মাপা', 'বিপদচিহ্ন', 'স্যালাইন বানানো', 'ওজন দিয়ে সিরাপ'] },
    { id: 'LX-8', title: 'অনলাইনে রোগী দেখা — ভালো নিয়ম', sub: 'ভিডিও কনসাল্টে প্রশ্ন, কখন চেম্বারে ডাকবেন, প্রেসক্রিপশন লেখা', for: ['doctor'], kind: 'live', price: 1200, by: 'ডা. ফারহানা আক্তার', byRole: 'গাইনি বিশেষজ্ঞ', lessons: 4, mins: 180, rating: 4.6, learners: 96, live: iso(5, 21, 0), tags: ['টেলিমেডিসিন', 'অনলাইন', 'প্রেসক্রিপশন'], outline: ['ভিডিওতে কী দেখা যায় না', 'রেড ফ্ল্যাগ ধরা', 'রেফার করার নিয়ম'] },
    { id: 'LX-9', title: 'অ্যান্টিবায়োটিক সঠিক ব্যবহার (সেমিনার)', sub: 'ডাক্তার ও ফার্মাসিস্ট একসাথে — প্রতিরোধ (AMR) কমানো', for: ['doctor', 'pharmacy'], kind: 'live', price: 0, by: 'NK Academy + ডা. মাহমুদুল হাসান', byRole: 'অতিথি বক্তা', lessons: 1, mins: 90, rating: 4.8, learners: 412, live: iso(3, 20, 0), tags: ['অ্যান্টিবায়োটিক', 'AMR', 'অ্যাজিথ্রোমাইসিন'], outline: ['কেন ভাইরাসে অ্যান্টিবায়োটিক নয়', 'পুরো কোর্স', 'প্রশ্নোত্তর'] },
    { id: 'LX-10', title: 'MR-এর পণ্য জ্ঞান ও বিক্রি', sub: 'ওষুধ কী কাজ করে সহজ করে বলা, ফার্মেসির সাথে সম্পর্ক, অর্ডার নেওয়া', for: ['supplier'], kind: 'paid', price: 800, by: 'তানভীর হাসান', byRole: 'সাবেক এরিয়া ম্যানেজার', lessons: 12, mins: 150, rating: 4.5, learners: 230, tags: ['MR', 'বিক্রি', 'পণ্য', 'অর্ডার'], outline: ['জেনেরিক ও ব্র্যান্ড', 'পার্শ্বপ্রতিক্রিয়া সৎভাবে বলা', 'ফার্মেসি ভিজিট'] },
    { id: 'LX-11', title: 'ডিস্ট্রিবিউশনের হিসাব: বাকি আদায় ও রুট', sub: 'কোন দোকানে কত বাকি, কবে যাবেন, ক্যাশ জমা', for: ['supplier'], kind: 'free', price: 0, by: 'NK টিম', byRole: 'প্রশিক্ষক টিম', lessons: 5, mins: 50, rating: 4.4, learners: 180, tags: ['বাকি', 'আদায়', 'রুট', 'ডিস্ট্রিবিউশন'], outline: ['বাকির বয়স', 'আদায়ের রুট', 'দিনশেষে জমা'] },
    { id: 'LX-12', title: 'প্রাথমিক চিকিৎসা (First aid)', sub: 'কাটা, পোড়া, অজ্ঞান, সাপের কামড় — হাসপাতালের আগে', for: ['community', 'patient', 'pharmacy'], kind: 'free', price: 0, by: 'রেড ক্রিসেন্ট প্রশিক্ষক (নমুনা)', byRole: 'প্রশিক্ষক', lessons: 8, mins: 75, rating: 4.9, learners: 3120, tags: ['প্রাথমিক চিকিৎসা', 'কাটা', 'পোড়া', 'ক্ষত'], outline: ['রক্ত থামানো', 'পোড়ায় পানি', 'অজ্ঞান হলে', 'কামড়'] },
];

// Small version (owner, 15/11): courses are made only by NK + 2–3 trusted partner pharmacists / doctors; no self-serve
// instructor studio or automatic payouts yet. A short end quiz on the training courses; certificate after the last lesson.
const QUIZ = {
    'LX-2': [
        { q: 'প্রেসক্রিপশন ছাড়া অ্যান্টিবায়োটিক বিক্রি করা যায়?', a: ['হ্যাঁ, কাস্টমার চাইলে', 'না — ডাক্তারের প্রেসক্রিপশন লাগে', 'শুধু ২ দিনের জন্য'], ok: 1 },
        { q: 'কোন রোগীকে সাথে সাথে ডাক্তারের কাছে পাঠাবেন?', a: ['হালকা সর্দি', 'বুকে ব্যথা, ঘাম, শ্বাসকষ্ট', 'একদিনের মাথাব্যথা'], ok: 1 },
        { q: 'গর্ভবতী কাস্টমার ব্যথার ওষুধ চাইলে —', a: ['যেকোনোটা দিন', 'ডাক্তার / ফার্মাসিস্টের পরামর্শ ছাড়া নয়', 'দ্বিগুণ ডোজ দিন'], ok: 1 },
    ],
    'LX-3': [
        { q: 'কাস্টমার বিল ছাড়া যেতে চাইলে —', a: ['ঠিক আছে, পরে লিখব', 'বিল করে রসিদ দিন — স্টক আর হিসাব মিলবে', 'খাতায় লিখে রাখুন'], ok: 1 },
        { q: 'দিনশেষে ক্যাশ কম হলে প্রথমে কী করবেন?', a: ['চুপ থাকবেন', 'আবার গুনে, কারণ লিখে মালিককে জানাবেন', 'নিজের টাকা দিয়ে মিলিয়ে দেবেন'], ok: 1 },
        { q: 'রাগী কাস্টমার এলে —', a: ['তর্ক করবেন', 'শান্ত থেকে আগে তাঁর কথা শুনবেন', 'অন্যদিন আসতে বলবেন'], ok: 1 },
    ],
    'LX-4': [
        { q: 'ইনসুলিন কোথায় রাখবেন?', a: ['তাকে, রোদে', 'ফ্রিজে (২–৮°C), ফ্রিজারে নয়', 'ফ্রিজারে'], ok: 1 },
        { q: 'মেয়াদ শেষ ওষুধ —', a: ['ছাড় দিয়ে বিক্রি', 'আলাদা করে রেখে সাপ্লায়ারকে ফেরত / নষ্ট', 'নতুনের সাথে মিশিয়ে রাখা'], ok: 1 },
        { q: 'FEFO মানে —', a: ['যেটা আগে এসেছে আগে বিক্রি', 'যেটার মেয়াদ আগে শেষ, সেটা আগে বিক্রি', 'দামি আগে বিক্রি'], ok: 1 },
    ],
    'LX-12': [
        { q: 'পোড়া জায়গায় প্রথমে —', a: ['টুথপেস্ট', '১০–২০ মিনিট ঠান্ডা চলমান পানি', 'বরফ ঘষা'], ok: 1 },
        { q: 'কাটা থেকে রক্ত পড়লে —', a: ['খোলা রাখুন', 'পরিষ্কার কাপড় দিয়ে চেপে ধরুন', 'মাটি লাগান'], ok: 1 },
        { q: 'সাপে কাটলে —', a: ['ওঝার কাছে', 'নড়াচড়া কম, দ্রুত হাসপাতাল', 'কেটে রক্ত বের করা'], ok: 1 },
    ],
};
// Lessons = the outline (one class per line) — real courses add their own lessons; the demo keeps them in step.
LX_COURSES.forEach((c) => {
    c.lessons = c.outline.length;
    if (c.demoLessons) c.demoLessons = Math.min(c.demoLessons, c.lessons - 1);
    if (QUIZ[c.id]) c.quiz = QUIZ[c.id];
});

export const CATEGORIES = [
    { key: 'health', bn: 'স্বাস্থ্য ও পরিবার', match: (c) => c.for.includes('patient') || c.for.includes('community') },
    { key: 'pharmacy', bn: 'ফার্মেসি ও স্টাফ', match: (c) => c.for.includes('pharmacy') },
    { key: 'doctor', bn: 'ডাক্তার', match: (c) => c.for.includes('doctor') },
    { key: 'supplier', bn: 'সাপ্লায়ার / MR', match: (c) => c.for.includes('supplier') },
    { key: 'live', bn: 'লাইভ ক্লাস', match: (c) => c.kind === 'live' },
    { key: 'free', bn: 'ফ্রি', match: (c) => c.kind === 'free' },
];

export const coursesFor = (portal) => LX_COURSES.filter((c) => portal === 'community' || c.for.includes(portal));

export default {
    seed: () => ({
        lx_enroll: { 'LX-2': { at: iso(-6), paid: 0, done: 5 } },
        lx_assign: [{ id: 'LA-1', courseId: 'LX-3', staffId: 'U16', name: 'Mitu Akter', at: iso(-3), by: 'Hasan Ali', done: 4 }],
        // নমুনা applications waiting for Admin → যাচাই (identity + BMDC / PCB number, then content review).
        lx_apps: [
            { id: 'LXA-1', at: iso(-2, 11), name: 'ফাতেমা জোহরা', phone: '01712-448800', role: 'ফার্মাসিস্ট', reg: 'PCB A-10442', topic: 'ফার্মেসির হিসাব রাখা — খাতা থেকে অ্যাপ', kind: 'paid', price: 700, status: 'pending' },
            { id: 'LXA-2', at: iso(-1, 16, 30), name: 'ডা. মাহমুদুল হাসান', phone: '01711-000001', role: 'ডাক্তার', reg: 'BMDC A-45210', topic: 'ডায়াবেটিস রোগীর খাবার (লাইভ প্রশ্নোত্তর)', kind: 'live', price: 0, status: 'pending' },
        ],
    }),
    actions: ({ setState, notify, nextId }) => ({
        /** Join a course. Paid → demo payment (bKash/card) recorded; demo course → first lessons open without paying. */
        lx_join: (courseId, { method = null } = {}) => {
            const c = LX_COURSES.find((x) => x.id === courseId);
            if (!c) return;
            const paid = c.kind === 'paid' || (c.kind === 'live' && c.price) ? c.price : 0;
            setState((s) => ({ ...s, lx_enroll: { ...(s.lx_enroll || {}), [courseId]: { at: new Date().toISOString(), paid, method, done: 0 } } }));
            notify(c.kind === 'live' ? 'নাম লেখা হয়েছে — লাইভের আগে মনে করিয়ে দেব' : paid ? `৳${paid} দেওয়া হয়েছে (ডেমো) — কোর্স খুলে গেছে` : 'কোর্স শুরু করুন — আপনার লিস্টে যোগ হয়েছে');
        },
        /** A class finished: done = how many classes are complete (idx = the class just finished; none → next one). */
        lx_lesson: (courseId, idx) =>
            setState((s) => {
                const c = LX_COURSES.find((x) => x.id === courseId);
                const cur = s.lx_enroll?.[courseId];
                if (!c || !cur) return s;
                const done = Math.min(c.lessons, Math.max(cur.done || 0, idx == null ? (cur.done || 0) + 1 : idx + 1));
                // No quiz → the certificate is issued with the last class.
                const certAt = !c.quiz && done >= c.lessons ? cur.certAt || new Date().toISOString() : cur.certAt;
                return { ...s, lx_enroll: { ...s.lx_enroll, [courseId]: { ...cur, done, certAt } } };
            }),
        /** End quiz: pass = 2 of 3 → certificate. Retry any time. */
        lx_quiz: (courseId, score) => {
            const c = LX_COURSES.find((x) => x.id === courseId);
            const pass = c?.quiz && score >= Math.ceil(c.quiz.length * 0.66);
            setState((s) => {
                const cur = s.lx_enroll?.[courseId];
                if (!cur) return s;
                return { ...s, lx_enroll: { ...s.lx_enroll, [courseId]: { ...cur, score, ...(pass ? { certAt: cur.certAt || new Date().toISOString() } : {}) } } };
            });
            notify(pass ? 'পাস করেছেন — সার্টিফিকেট তৈরি হয়েছে' : 'আরেকবার চেষ্টা করুন — ৩টার মধ্যে ২টা ঠিক হলে পাস', pass ? 'success' : 'info');
            return pass;
        },
        /** Pharmacy owner gives a course to staff (the shop pays once per staff; staff sees it in their শেখা). */
        lx_giveStaff: (courseId, staff) => {
            setState((s) => ({ ...s, lx_assign: [...staff.map((u) => ({ id: nextId('LA'), courseId, staffId: u.id, name: u.name, at: new Date().toISOString(), by: s.session?.userName, done: 0 })), ...(s.lx_assign || [])] }));
            notify(`${staff.length} জন স্টাফকে কোর্স দেওয়া হয়েছে — কে কতটা করল এখানে দেখবেন`);
        },
        /** "এখানে কোর্স করান" — instructor request; Admin verifies identity/qualification and reviews content first. */
        lx_apply: (data) => {
            setState((s) => ({ ...s, lx_apps: [{ id: nextId('LXA'), at: new Date().toISOString(), status: 'pending', ...data }, ...(s.lx_apps || [])] }));
            notify('আবেদন জমা হয়েছে — পরিচয় ও কনটেন্ট যাচাই করে জানানো হবে');
        },
        /** Admin → যাচাই: approve (they can now build the course; content is reviewed before publishing) or reject with a reason. */
        lx_decideApp: (id, status, reason = '') => {
            setState((s) => {
                const a = (s.lx_apps || []).find((x) => x.id === id);
                return {
                    ...s,
                    lx_apps: (s.lx_apps || []).map((x) => (x.id === id ? { ...x, status, reason, decidedAt: new Date().toISOString() } : x)),
                    adm_audit: [{ id: `AU-${Date.now()}-lx`, at: new Date().toISOString(), actor: 'Nadia Islam (Super Admin)', action: status === 'approved' ? 'Instructor approved' : `Instructor rejected: ${reason}`, target: a?.name }, ...(s.adm_audit || [])].slice(0, 300),
                    sales_smsLog: a?.phone ? [{ id: nextId('SMS'), at: new Date().toISOString(), to: a.name, phone: a.phone, kind: 'learning', text: status === 'approved' ? `NK Academy: আপনার "${a.topic}" কোর্সের আবেদন অনুমোদিত — এখন ভিডিও/PDF/কুইজ যোগ করুন, রিভিউর পর প্রকাশ হবে।` : `NK Academy: আবেদন এখন নেওয়া গেল না — ${reason}`, ref: id }, ...(s.sales_smsLog || [])] : s.sales_smsLog,
                };
            });
            notify(status === 'approved' ? 'শিক্ষক অনুমোদিত — SMS গেছে' : 'বাতিল — কারণসহ SMS গেছে');
        },
    }),
};
