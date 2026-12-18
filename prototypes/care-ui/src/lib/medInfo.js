// ওষুধ জানুন (AI) — one knowledge base per GENERIC, read by every portal with a different "voice":
//   staff / doctor / supplier → full: how it works, side effects, interactions, cautions, storage;
//   patient → plain: what it is for, common side effects, when to call a doctor — never "change your dose".
// Prototype: hand-written label/insert facts for the demo catalog (নমুনা). Real build: `drug_monographs` table
// (generic → sections, source, reviewed_by pharmacist/doctor, reviewed_at) + the language model only REPHRASES those
// reviewed sections for the question asked; it never invents a dose or a new indication. See docs/cross/medicine-info.md.

export const GENERIC_INFO = {
    Paracetamol: {
        bn: 'প্যারাসিটামল', group: 'জ্বর ও ব্যথা কমানোর ওষুধ',
        use: ['জ্বর কমায়', 'মাথাব্যথা, গা ব্যথা, দাঁত ব্যথা কমায়'],
        how: 'মস্তিষ্কে ব্যথা ও জ্বরের সংকেত কমিয়ে দেয়। পেটে সাধারণত সমস্যা করে না।',
        side: ['সাধারণত খুব কম — কখনো বমি ভাব বা র‍্যাশ'],
        serious: ['বেশি খেলে লিভারের ক্ষতি — বড়দের ২৪ ঘণ্টায় ৪ গ্রামের (৫০০ mg-এর ৮টা) বেশি নয়', 'অনেক সর্দি-কাশির ওষুধেও প্যারাসিটামল থাকে — একসাথে দুটো নয়'],
        avoid: ['প্যারাসিটামলে অ্যালার্জি থাকলে', 'লিভারের গুরুতর রোগে ডাক্তারের পরামর্শ ছাড়া নয়'],
        caution: ['লিভারের রোগ বা নিয়মিত মদ্যপান থাকলে ডাক্তারকে বলুন'],
        food: 'খাবারের আগে বা পরে — দুটোই চলে।', pregnancy: 'সাধারণত নিরাপদ ধরা হয়, তবু ডাক্তারের পরামর্শে।', child: 'শিশুদের সিরাপ/ড্রপ ওজন অনুযায়ী।',
        storage: 'ঠান্ডা, শুকনো জায়গায়।', otc: true,
    },
    Caffeine: {
        bn: 'ক্যাফেইন', group: 'ব্যথার ওষুধের সাথে মেশানো',
        use: ['প্যারাসিটামলের ব্যথা কমানোর কাজ একটু বাড়ায়'],
        how: 'স্নায়ুকে সজাগ রাখে।',
        side: ['ঘুম কম হওয়া', 'বুক ধড়ফড়', 'অস্থিরতা'],
        serious: [],
        caution: ['রাতে খেলে ঘুমের সমস্যা', 'হৃদরোগ / বুক ধড়ফড় থাকলে সাবধান', 'চা-কফি কম খাবেন'],
        food: 'খাবারের পরে।', pregnancy: 'ডাক্তারের পরামর্শ ছাড়া নয়।', child: '১২ বছরের কম শিশুদের নয়।', otc: true,
    },
    Omeprazole: {
        bn: 'ওমিপ্রাজল', group: 'গ্যাস্ট্রিক / অ্যাসিডিটির ওষুধ (PPI)',
        use: ['বুক জ্বালা, টক ঢেকুর, অ্যাসিডিটি', 'পাকস্থলীর ঘা (আলসার) সারাতে', 'ব্যথার ওষুধের সাথে পেট রক্ষা'],
        how: 'পাকস্থলীতে অ্যাসিড তৈরি কমিয়ে দেয়।',
        side: ['মাথাব্যথা', 'পেট ফাঁপা বা পাতলা পায়খানা', 'বমি ভাব'],
        serious: ['কালো পায়খানা বা রক্তবমি হলে সাথে সাথে ডাক্তার', 'অনেক মাস একটানা খেলে ডাক্তার দেখিয়ে নিন'],
        avoid: ['এই ধরনের (PPI) ওষুধে অ্যালার্জি থাকলে'],
        caution: ['দুই সপ্তাহের বেশি নিজে নিজে না খাওয়া ভালো'],
        food: 'সকালে খালি পেটে, খাবারের ৩০ মিনিট আগে।', pregnancy: 'ডাক্তারের পরামর্শে।', otc: true,
    },
    Esomeprazole: {
        bn: 'ইসোমিপ্রাজল', group: 'গ্যাস্ট্রিক / অ্যাসিডিটির ওষুধ (PPI)',
        use: ['বুক জ্বালা, অ্যাসিডিটি, GERD', 'আলসার'],
        how: 'ওমিপ্রাজলের মতোই — পাকস্থলীর অ্যাসিড কমায়।',
        side: ['মাথাব্যথা', 'পেট ফাঁপা', 'পাতলা পায়খানা'],
        serious: ['কালো পায়খানা / রক্তবমি হলে সাথে সাথে ডাক্তার'],
        caution: ['ওমিপ্রাজল আর ইসোমিপ্রাজল একসাথে নয় — একই ধরনের ওষুধ'],
        food: 'সকালে খালি পেটে, খাবারের ৩০ মিনিট আগে।', pregnancy: 'ডাক্তারের পরামর্শে।', otc: true,
    },
    Fexofenadine: {
        bn: 'ফেক্সোফেনাডিন', group: 'অ্যালার্জির ওষুধ (অ্যান্টিহিস্টামিন)',
        use: ['হাঁচি, নাক দিয়ে পানি পড়া', 'চুলকানি, চামড়ায় লাল চাকা (আর্টিকেরিয়া)'],
        how: 'শরীরের হিস্টামিন নামের অ্যালার্জি-সংকেত আটকায়। পুরোনো অ্যালার্জির ওষুধের চেয়ে ঘুম কম আনে।',
        side: ['মাথাব্যথা', 'হালকা ঝিমুনি'],
        serious: ['মুখ-ঠোঁট ফোলা বা শ্বাসকষ্ট হলে সাথে সাথে হাসপাতালে'],
        caution: ['ফলের জুস (কমলা, আপেল) একসাথে খেলে কাজ কমে — পানি দিয়ে খান', 'অ্যান্টাসিডের সাথে ২ ঘণ্টা ব্যবধান'],
        food: 'পানি দিয়ে, খাবারের আগে ভালো।', pregnancy: 'ডাক্তারের পরামর্শে।', child: 'শিশুর আলাদা মাত্রা — ডাক্তার বলবেন।', otc: true,
    },
    Montelukast: {
        bn: 'মন্টিলুকাস্ট', group: 'হাঁপানি ও অ্যালার্জি প্রতিরোধের ওষুধ',
        use: ['হাঁপানির টান প্রতিরোধ (নিয়মিত খেতে হয়)', 'নাকের অ্যালার্জি'],
        how: 'শ্বাসনালি ফোলা ও সরু হওয়ার একটা সংকেত (লিউকোট্রিন) আটকায়।',
        side: ['মাথাব্যথা', 'পেট ব্যথা'],
        serious: ['মন খারাপ, দুঃস্বপ্ন, অস্থিরতা বা আচরণে বদল দেখলে ডাক্তারকে জানান'],
        caution: ['হঠাৎ শ্বাসকষ্টের সময় কাজ করে না — তখন ইনহেলার / হাসপাতাল'],
        food: 'রাতে, খাবারের আগে বা পরে।', pregnancy: 'ডাক্তারের পরামর্শে।', otc: false,
    },
    Azithromycin: {
        bn: 'অ্যাজিথ্রোমাইসিন', group: 'অ্যান্টিবায়োটিক (প্রেসক্রিপশন লাগে)',
        use: ['ব্যাকটেরিয়ার সংক্রমণ — ডাক্তার যেটার জন্য দেন'],
        how: 'ব্যাকটেরিয়ার প্রোটিন বানানো বন্ধ করে। ভাইরাসে (সাধারণ সর্দি-জ্বর) কাজ করে না।',
        side: ['পাতলা পায়খানা', 'পেট ব্যথা', 'বমি ভাব'],
        serious: ['বুক ধড়ফড় / অজ্ঞান ভাব হলে সাথে সাথে ডাক্তার (হার্টের ছন্দে প্রভাব)', 'রক্ত মেশানো পাতলা পায়খানা হলে ডাক্তার'],
        caution: ['ডাক্তার যত দিন বলেছেন পুরো কোর্স শেষ করুন', 'প্রেসক্রিপশন ছাড়া বিক্রি নয় (আইন)', 'হার্টের ছন্দের ওষুধ চললে ডাক্তারকে বলুন'],
        interact: ['Ciprofloxacin'],
        food: 'খালি পেটে বা খাবারের ২ ঘণ্টা পরে (ট্যাবলেট খাবারের সাথেও চলে — লেবেল দেখুন)।', pregnancy: 'শুধু ডাক্তারের পরামর্শে।', otc: false,
    },
    Metformin: {
        bn: 'মেটফরমিন', group: 'ডায়াবেটিসের ওষুধ (প্রেসক্রিপশন লাগে)',
        use: ['টাইপ-২ ডায়াবেটিসে রক্তের সুগার কমায়'],
        how: 'লিভারে সুগার তৈরি কমায় আর শরীরকে ইনসুলিন ভালোভাবে ব্যবহার করতে সাহায্য করে।',
        side: ['শুরুতে পেট খারাপ, বমি ভাব, মুখে ধাতব স্বাদ — খাবারের সাথে খেলে কমে'],
        serious: ['খুব দুর্বল, শ্বাস দ্রুত, পেট ব্যথা হলে সাথে সাথে ডাক্তার (বিরল ল্যাকটিক অ্যাসিডোসিস)'],
        caution: ['কিডনির রোগ থাকলে ডোজ ঠিক করতে হয়', 'CT স্ক্যানে কনট্রাস্ট দেওয়ার আগে ডাক্তারকে বলুন', 'অনেক বছর খেলে ভিটামিন B12 মাঝে মাঝে দেখা'],
        food: 'খাবারের সাথে বা ঠিক পরে।', pregnancy: 'ডাক্তারের পরামর্শে।', otc: false,
    },
    Bisoprolol: {
        bn: 'বিসোপ্রোলল', group: 'প্রেশার ও হার্টের ওষুধ (বিটা-ব্লকার)',
        use: ['উচ্চ রক্তচাপ', 'বুক ধড়ফড়, কিছু হার্টের রোগ'],
        how: 'হার্টের গতি একটু ধীর করে আর চাপ কমায়।',
        side: ['ক্লান্তি', 'হাত-পা ঠান্ডা', 'মাথা ঘোরা'],
        serious: ['নাড়ি খুব ধীর (৫০-এর নিচে) বা অজ্ঞান ভাব হলে ডাক্তার', 'হঠাৎ বন্ধ করবেন না — ডাক্তার ধীরে কমান'],
        caution: ['হাঁপানি থাকলে ডাক্তারকে আগে বলুন', 'ডায়াবেটিসে সুগার কমার লক্ষণ ঢাকা পড়তে পারে'],
        interact: ['Salbutamol'],
        food: 'সকালে, খাবারের আগে বা পরে।', pregnancy: 'শুধু ডাক্তারের পরামর্শে।', otc: false,
    },
    'Vitamin C': {
        bn: 'ভিটামিন সি', group: 'ভিটামিন',
        use: ['ভিটামিন সি-এর ঘাটতি', 'ক্ষত শুকাতে সহায়তা'],
        how: 'শরীরের কোষ ও চামড়া-রক্তনালির গঠনে লাগে।',
        side: ['বেশি খেলে পেট খারাপ'],
        serious: ['কিডনিতে পাথরের ইতিহাস থাকলে বেশি মাত্রায় নয়'],
        caution: [],
        food: 'খাবারের পরে, চুষে বা চিবিয়ে।', pregnancy: 'সাধারণ মাত্রায় চলে।', otc: true,
    },
    'Oral Rehydration Salt': {
        bn: 'খাবার স্যালাইন (ORS)', group: 'পানিশূন্যতা পূরণ',
        use: ['পাতলা পায়খানা, বমি বা জ্বরে শরীরের পানি ও লবণ পূরণ'],
        how: 'সঠিক মাপের লবণ-চিনি পানি শরীরে দ্রুত টানতে সাহায্য করে।',
        side: ['ভুল মাপে বানালে বমি ভাব'],
        serious: ['প্রস্রাব খুব কম, চোখ বসে গেছে, শিশু খেতে পারছে না — হাসপাতালে'],
        caution: ['১ প্যাকেট পুরো আধা লিটার পানিতে — কম পানিতে নয়', 'বানানো স্যালাইন ১২ ঘণ্টা পর ফেলে দিন'],
        food: 'অল্প অল্প করে বারবার।', pregnancy: 'নিরাপদ।', child: 'প্রতিবার পাতলা পায়খানার পর একটু একটু।', otc: true,
    },
    Antiseptic: {
        bn: 'অ্যান্টিসেপটিক', group: 'ক্ষত পরিষ্কারের জন্য (বাইরে ব্যবহার)',
        use: ['ছোট কাটা-ছেঁড়া পরিষ্কার'],
        how: 'চামড়ার ওপরের জীবাণু মেরে ফেলে।',
        side: ['জ্বালা করা'],
        serious: ['খাওয়া যাবে না', 'গভীর ক্ষত বা কুকুরের কামড়ে শুধু এটা যথেষ্ট নয় — হাসপাতাল'],
        caution: ['চোখে যেন না যায়'], food: 'খাওয়ার জিনিস নয়।', otc: true,
    },
    Clonazepam: {
        bn: 'ক্লোনাজেপাম', group: 'নিয়ন্ত্রিত ওষুধ — ঘুম / খিঁচুনি / উদ্বেগ (কড়া প্রেসক্রিপশন)',
        use: ['খিঁচুনি', 'প্যানিক / উদ্বেগ — শুধু ডাক্তারের তত্ত্বাবধানে'],
        how: 'স্নায়ুকে শান্ত করে।',
        side: ['ঝিমুনি', 'ভারসাম্য কম', 'মনোযোগ কম'],
        serious: ['অভ্যাস তৈরি হয় — নিজে নিজে বাড়ানো বা হঠাৎ বন্ধ নয়', 'মদ বা অন্য ঘুমের ওষুধের সাথে বিপজ্জনক'],
        caution: ['গাড়ি চালানো নয়', 'নিয়ন্ত্রিত ওষুধ — রেজিস্টারে লিখে, প্রেসক্রিপশন দেখে বিক্রি'],
        food: 'ডাক্তার যেভাবে বলেছেন।', pregnancy: 'শুধু ডাক্তারের পরামর্শে।', otc: false,
    },
};

const parts = (g) => String(g || '').split('+').map((x) => x.trim()).filter(Boolean);

// Admin → Medicine Master → "ওষুধ জানুন" edits (state adm_monographs, per generic) sit on top of the hand-written
// facts above. The store hands them over on every render (setMonographs), so every portal reads the reviewed text.
let OVERRIDES = {};
export const setMonographs = (m) => {
    OVERRIDES = m || {};
};
const LISTS = ['use', 'side', 'serious', 'avoid', 'caution'];
/** One generic's facts: hand-written + Admin's edits; lists always arrays. null when nothing is known. */
export function monographOf(generic) {
    const base = GENERIC_INFO[generic];
    const over = OVERRIDES[generic];
    if (!base && !over) return null;
    const x = { ...(base || {}), ...(over || {}) };
    for (const k of LISTS) x[k] = Array.isArray(x[k]) ? x[k].filter(Boolean) : [];
    return x.use.length || x.side.length || x.how || x.group ? x : null;
}

/** All info rows for one medicine (combination brands merge their generics). */
export function medInfoFor(med) {
    if (!med) return null;
    const list = parts(med.generic).map((g) => ({ g, info: monographOf(g) })).filter((x) => x.info);
    return list.length ? list : null;
}

const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9ঀ-৿]/g, '');
/**
 * Up to 2 medicines NAMED in a sentence — strict: a word must be the start of a brand / generic name (English or
 * Bangla), so "কখন খাবে" never matches a medicine. "Azithrocin-এর" → "Azithrocin"; "Napa Extra" (2 words) wins over "Napa".
 */
export function findMedsIn(text, medicines) {
    const words = String(text || '')
        .replace(/[?।,!]/g, ' ')
        .split(/[\s-]+/)
        .map((w) => key(w.replace(/(এর|র|টা|টি|কে|গুলো)$/, '')))
        .filter((w) => w.length >= 3);
    const names = (m) => [m.brand, m.generic, m.nameBn, m.genericBn, ...(m.aliases || []).filter((a) => !/\s/.test(a))].map(key).filter(Boolean);
    const first = (m) => key(String(m.brand).split(/\s+/)[0]);
    const found = [];
    for (let i = 0; i < words.length && found.length < 2; i++) {
        const two = words[i + 1] ? words[i] + words[i + 1] : null;
        const free = medicines.filter((m) => !found.some((f) => f.id === m.id));
        const hit2 = two && free.find((m) => key(m.brand).startsWith(two));
        if (hit2) {
            found.push(hit2);
            i++;
            continue;
        }
        const w = words[i];
        const hit = free.find((m) => first(m) === w) || free.find((m) => names(m).some((n) => n.startsWith(w) && w.length >= 4));
        if (hit) found.push(hit);
    }
    return found;
}

const INTENTS = [
    { key: 'side', re: /পার্শ্ব|সাইড|side|সমস্যা হয়|ক্ষতি|খারাপ কিছু/i, bn: 'পার্শ্বপ্রতিক্রিয়া' },
    { key: 'use', re: /কী কাজ|কি কাজ|কিসের|কীসের|কেন খায়|কাজ কী|use|কোন রোগে/i, bn: 'কী কাজে লাগে' },
    { key: 'how', re: /কীভাবে কাজ|কিভাবে কাজ|how/i, bn: 'কীভাবে কাজ করে' },
    { key: 'food', re: /কখন খা|খালি পেটে|ভরা পেটে|খাবারের আগে|খাবারের পরে|when/i, bn: 'কখন খাবেন' },
    { key: 'pregnancy', re: /গর্ভ|প্রেগন্যান্ট|pregnan|দুধ খাওয়া/i, bn: 'গর্ভাবস্থায়' },
    { key: 'child', re: /শিশু|বাচ্চা|child/i, bn: 'শিশুদের' },
    { key: 'together', re: /একসাথে|একই সাথে|সাথে খাওয়া|together/i, bn: 'একসাথে খাওয়া যায়?' },
];

/**
 * A question in plain Bangla → { meds, intent, rows:[{ title, lines }], warn, notFound }.
 * audience 'patient' hides storage/selling rules and adds "ডাক্তার/ফার্মাসিস্টকে জিজ্ঞেস করুন".
 */
export function answerMedQuestion(q, medicines, audience = 'staff') {
    const text = String(q || '').trim();
    if (!text) return null;
    const intent = INTENTS.find((x) => x.re.test(text)) || null;
    const found = findMedsIn(text, medicines);
    if (!found.length) return { notFound: true, intent };
    const rows = [];
    const warn = [];
    const pick = intent?.key;
    found.forEach((m) => {
        const info = medInfoFor(m);
        if (!info) {
            rows.push({ title: m.brand, lines: ['এই ওষুধের যাচাই করা তথ্য এখনো যোগ হয়নি — ফার্মাসিস্ট / ডাক্তারকে জিজ্ঞেস করুন।'] });
            return;
        }
        info.forEach(({ g, info: x }) => {
            const head = `${m.brand} — ${x.bn || g}${x.group ? ` (${x.group})` : ''}`; // Admin-only generics may have no Bangla name / group yet
            const all = [
                ['use', 'কী কাজে লাগে', x.use],
                ['how', 'কীভাবে কাজ করে', [x.how]],
                ['side', 'সাধারণ পার্শ্বপ্রতিক্রিয়া', x.side],
                ['side', 'সাবধান — এগুলো হলে ডাক্তার', x.serious],
                ['caution', 'কারা খাবেন না', x.avoid || []],
                ['caution', 'খেয়াল রাখুন', x.caution],
                ['food', 'কখন খাবেন', [x.food]],
                ['pregnancy', 'গর্ভাবস্থায়', [x.pregnancy]],
                ['child', 'শিশুদের', [x.child]],
                ...(audience !== 'patient' ? [['storage', 'রাখবেন', [x.storage]], ['rx', 'বিক্রি', [x.otc ? 'প্রেসক্রিপশন ছাড়া (OTC) বিক্রি করা যায়' : 'প্রেসক্রিপশন দেখে বিক্রি']]] : []),
            ].filter(([, , l]) => l && l.filter(Boolean).length);
            const show = pick && pick !== 'together' ? all.filter(([k]) => k === pick || (pick === 'side' && k === 'caution')) : all.filter(([k, t]) => ['use', 'how', 'side', 'food'].includes(k) || t === 'কারা খাবেন না' || (audience !== 'patient' && ['caution', 'rx'].includes(k))); // who must not take it: shown to patients too
            rows.push({ title: head, sections: (show.length ? show : all.slice(0, 3)).map(([, t, l]) => ({ t, l: l.filter(Boolean) })), g });
        });
    });
    // Two medicines → same generic twice / known interaction (same rules as the doctor's safety check).
    if (found.length === 2) {
        const [a, b] = found;
        const ga = parts(a.generic);
        const gb = parts(b.generic);
        const same = ga.filter((g) => gb.includes(g));
        if (same.length) warn.push(`${a.brand} আর ${b.brand} — দুটোতেই ${same.join(', ')}। একসাথে খেলে মাত্রা বেশি হয়ে যায়।`);
        const ix = ga.some((g) => (GENERIC_INFO[g]?.interact || []).some((x) => gb.includes(x))) || gb.some((g) => (GENERIC_INFO[g]?.interact || []).some((x) => ga.includes(x)));
        if (ix) warn.push(`${a.brand} + ${b.brand} — একসাথে সাবধান, ডাক্তারকে জিজ্ঞেস করুন।`);
        if (!same.length && !ix && pick === 'together') warn.push('আমাদের লিস্টে এই দুটোর মধ্যে জানা কোনো সমস্যা নেই — তবু অন্য রোগ বা ওষুধ থাকলে ফার্মাসিস্টকে বলুন।');
    }
    return { meds: found, intent, rows, warn, footer: audience === 'patient' ? 'এটা সাধারণ তথ্য — নিজে নিজে ডোজ বাড়াবেন-কমাবেন না বা বন্ধ করবেন না। প্রশ্ন থাকলে ডাক্তার / ফার্মাসিস্টকে জিজ্ঞেস করুন।' : 'লেবেল / ইনসার্টের সাধারণ তথ্য (নমুনা) — রোগীর অবস্থা বুঝে সিদ্ধান্ত নিন।' };
}
