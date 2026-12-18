import { ruleHits } from './communityPlus';
import { reputation, levelOf, trustRules, LINK_RE } from '../../portals/community/lib';
import { localDay } from '../../lib/format';
// Slice owned by: Agent C2 — Health Community (7th layer, shared by every portal).
// Contract: seed() returns NEW state keys (prefix com_); actions(api) returns functions.
// api = { setState, getState, notify, nextId, deductFefo }.
//
// The community never copies doctor / pharmacy / patient records: authors and targets are KEYS that point at the
// owning module — 'pt:<patientId>', 'doc:<doctorId>', 'ph:<networkPharmacyId>', 'sup:<id>', 'par:<id>', 'u:<com_users id>'.
// Keys:
//   com_me        current community identity key (set from the portal you came from, or the identity switcher)
//   com_users     community-only members (people with no patient record in this demo) { id, name, area, visits:[doctorId], since }
//   com_rep       per author key: { base (points before this demo), strikes, warnings:[text], suspended }
//   com_posts     { id, type, author, anon, groupId, area, title, body, tags, at, status: live|pending|removed,
//                   helpful:[key], recommend:[key], saved:[key], replies:[Reply], doctorId, pharmacyId, hospitalId, rating, dept,
//                   medicineId, qty, unit, flags:[{rule, label}], correction, fb:{ on, status, externalId, reactions, comments:[] } }
//                   Reply = { id, author, body, at, helpful:[key], accepted, source: community|facebook, replyTo }
//   com_groups    { id, kind: condition|local, name, en, emoji, desc, base, memberKeys:[key] }
//   com_hospitals hospitals & clinics directory (community-owned; no hospital module exists yet)
//   com_recs      explicit recommendations { id, target: 'doc:d1'|'ph:lazz'|'hos:h1', by, area, text, at }
//                 tier (verified visit) is DERIVED from appointments / prescriptions, never stored
//   com_blood     blood requests { id, group, bags, hospital, area, needBy, reason, contact, author, at, status, offers:[{key, at}], givenBy? }
//   com_donors    donor registry { id, key?, name, group, area, lastDonated, available }
//   com_alerts    local health alerts { id, area, title, body, level, source, status: pending|approved|rejected, by, at, reviewedBy }
//   com_events    events & health camps { id, title, org, area, date, time, kind, free, seats, going:[key] }
//   com_articles  medically reviewed articles { id, title, summary, body:[para], tags, reviewedBy (doctorId), reviewedAt, readMin, helpful:[key] }
//   com_reports   moderation queue { id, postId, replyId, reason, by, at, status: open|kept|removed|warned|dismissed, auto, note, resolvedAt }
//   com_fbPages   connected Facebook Pages per author key (shared Social Integration Layer in the real app)
//
// v4 additions (all optional on a post — older saved posts still render):
//   post.poll        { question?, options:[{ id, text, votes:[key] }], endsAt, show: 'always'|'after_vote' }   (type 'poll')
//   post.journey     { steps:[{ k, text }], meds:[{ name, dose }], updates:[{ id, at, text }] }                 (type 'journey')
//                    dose is stored for admins/doctors but never shown publicly
//   post.support     'mental'|'financial'|'advice'                                                           (type 'need_support')
//   post.fake        { medicine, medicineId?, batch, phArea, phName (PRIVATE until confirmed), photo, problem,
//                      status: 'checking'|'confirmed'|'wrong', alertId? }                                    (type 'fake_med')
//                    3+ reports of the same medicine + batch → a pending com_alerts row (fakeKey) for admin review
//   post.strength / form / needBy ('today'|'24h'|'3d')                                                        (type 'med_avail')
//   Reply.followUps  [{ id, author, body, at }]  follow-up questions under an answer (and the answerer's replies)
//   Reply.updatedAt / history:[{ body, at }]      answer updated by its author
//   com_follows   per key: { posts:[postId], people:[key], topics:[tag] } — followed post = reply notifications
//   com_privacy   per key: { show: 'name'|'area'|'anon' }  (anon = new sensitive posts start anonymous)
//   com_notes     in-app notifications { id, to, postId, text, at, read }
//
// Trust additions:
//   com_verify    per key: { status: 'pending'|'verified', via: 'nid', at } — optional level-2 identity check (result only)
//   Reply.docCheck { by: 'doc:<id>', verdict: 'ok'|'fix', note, at } — a verified doctor's seal / correction on an answer
//   Level (1 phone · 2 person · 3 professional · 4 organisation) and trust are DERIVED in portals/community/lib.js

const ago = (mins) => new Date(Date.now() - mins * 60000).toISOString();
const ahead = (mins) => new Date(Date.now() + mins * 60000).toISOString();
const dayIso = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return localDay(d);
};

/* ---------- AI screening (rule-based demo of: Spam → Medical claim → Drug advice → Emergency) ---------- */

const RULES = [
    { rule: 'spam', label: 'Spam / বিজ্ঞাপন', hold: true, re: /(১০০%|100%)\s*(গ্যারান্টি|guarantee)|অর্ডার করতে কল|call now|whatsapp\s*করুন|হারবাল.*(অফার|ছাড়)|bit\.ly|ডিসকাউন্ট কোড/i },
    { rule: 'misinformation', label: 'ভুল চিকিৎসা-তথ্যের ঝুঁকি', hold: true, re: /চিরতরে (ভালো|সেরে)|ইনসুলিন (বন্ধ|লাগবে না)|টিকা (ক্ষতিকর|দেবেন না)|ক্যান্সার.*(সারে|ভালো হয়)|পুরো কোর্স লাগে না|অ্যান্টিবায়োটিক.*ভাইরাস.*সারে/i },
    { rule: 'drug_advice', label: 'ডোজ পরামর্শ — ডাক্তার/ফার্মাসিস্ট যাচাই করবেন', hold: false, re: /\d+\s*(mg|এমজি|টা ট্যাবলেট|টি ট্যাবলেট|ml)\b.*(খান|খাবেন|খাওয়ান)/i },
    { rule: 'emergency', label: 'জরুরি লক্ষণ', hold: false, re: /বুকে (ব্যথা|চাপ)|শ্বাস নিতে কষ্ট|অজ্ঞান|খিঁচুনি|আত্মহত্যা|রক্তবমি|stroke/i },
];

/** Returns the rules a text trips. Doctors' drug-dose wording is not flagged (they are verified prescribers). */
/**
 * Admin rules (cp_rules, owned by communityPlus) applied on post / reply.
 * Returns hold-flags in the same shape as aiScreen so the existing moderation queue handles them.
 */
function adminRuleFlags(s, author, text, isPost) {
    const rules = s.cp_rules;
    if (!rules) return [];
    const verifiedPro = /^(doc|ph):/.test(author);
    const hits = ruleHits(text, rules).filter((h) => !(verifiedPro && h.startsWith('ডাক্তার দাবি')));
    const flags = hits.map((label) => ({ label: `নিয়ম: ${label}`, hold: true }));
    if (isPost && rules.newMemberApproval && !verifiedPro) {
        // Accepted contributions = live posts + replies; only a truly new member waits for approval.
        const posts = s.com_posts || [];
        const done = posts.filter((p) => p.author === author && p.status === 'live').length
            + posts.reduce((a, p) => a + (p.replies || []).filter((r) => r.author === author).length, 0);
        if (done < (rules.newMemberPosts || 3)) flags.push({ label: 'নতুন সদস্য — প্রথম পোস্টগুলো যাচাই হয়', hold: true });
    }
    // Links from low-trust accounts wait for a moderator (most health scams are a link).
    if (!verifiedPro && LINK_RE.test(text) && reputation(author, s).trust < trustRules(s).linksFrom) {
        flags.push({ label: 'লিংক — নতুন সদস্যের লিংক যাচাই হয়', hold: true });
    }
    return flags;
}

/**
 * Only verified prescribers skip the dose-advice flag: BMDC-verified doctors (level 3), not rural providers
 * (doc:p*, type 'provider') and not unverified accounts. `st` is optional (admin test box passes none → everyone flagged).
 */
export function aiScreen(text, authorKey = '', st = null) {
    const t = String(text || '');
    const id = authorKey.startsWith('doc:') ? authorKey.slice(4) : null;
    const doc = id && st?.doctors?.find((d) => d.id === id);
    const prescriber = !!doc && doc.verified && doc.type !== 'provider';
    return RULES.filter((r) => r.re.test(t)).filter((r) => !(r.rule === 'drug_advice' && prescriber)).map(({ rule, label, hold }) => ({ rule, label, hold }));
}

/** 3 strikes → posting suspended. */
export const STRIKE_LIMIT = 3;

/* ---------- seed ---------- */

const R = (id, author, body, mins, extra = {}) => ({ id, author, body, at: ago(mins), helpful: [], source: 'community', ...extra });

const users = [
    { id: 'u1', name: 'রহিম উদ্দিন', area: 'Pallabi', visits: ['d1'], since: '2025-03-02' },
    { id: 'u2', name: 'সালমা খাতুন', area: 'Mirpur 2', visits: ['d2'], since: '2025-06-18' },
    { id: 'u3', name: 'করিম মিয়া', area: 'Mithapukur, Rangpur', visits: [], since: '2025-09-11' },
    { id: 'u4', name: 'তানজিলা রহমান', area: 'Mirpur 11', visits: ['d3'], since: '2025-01-27' },
    { id: 'u5', name: 'মেহেদী হাসান', area: 'Kazipara', visits: [], since: '2026-02-05' },
    { id: 'u6', name: 'শাহনাজ পারভীন', area: 'Mirpur 10', visits: ['d1', 'd4'], since: '2024-11-30' },
    { id: 'u7', name: 'HealthDeal24', area: 'Dhaka', visits: [], since: '2026-10-30' },
    { id: 'u8', name: 'আরিফ হোসেন', area: 'Pallabi', visits: [], since: '2025-07-14' },
];

const groups = [
    { id: 'g_diab', kind: 'condition', name: 'ডায়াবেটিস কেয়ার', en: 'Diabetes Care', emoji: '🩸', desc: 'সুগার নিয়ন্ত্রণ, খাবার, HbA1c — অভিজ্ঞতা ও প্রশ্ন', base: 4820, memberKeys: ['pt:pt1', 'u:u6'] },
    { id: 'g_heart', kind: 'condition', name: 'হার্ট ও প্রেশার', en: 'Heart Health', emoji: '❤️', desc: 'উচ্চ রক্তচাপ, কোলেস্টেরল, হার্টের যত্ন', base: 2310, memberKeys: ['u:u8'] },
    { id: 'g_child', kind: 'condition', name: 'শিশুর স্বাস্থ্য', en: 'Child Health', emoji: '🧸', desc: 'জ্বর, টিকা, খাবার — মা-বাবাদের আলোচনা', base: 6140, memberKeys: ['pt:pt3', 'u:u2'] },
    { id: 'g_women', kind: 'condition', name: 'নারীর স্বাস্থ্য', en: "Women's Health", emoji: '🌸', desc: 'পিরিয়ড, গর্ভকাল, মেনোপজ — নিরাপদ পরিবেশে', base: 3970, memberKeys: ['u:u4', 'pt:pt3'] },
    { id: 'g_mind', kind: 'condition', name: 'মানসিক সুস্থতা', en: 'Mental Wellness', emoji: '🌿', desc: 'স্ট্রেস, ঘুম, উদ্বেগ — বিচার নয়, সহমর্মিতা', base: 1890, memberKeys: ['u:u4'] },
    { id: 'g_senior', kind: 'condition', name: 'প্রবীণদের যত্ন', en: 'Senior Health', emoji: '👴', desc: 'বাবা-মায়ের ওষুধ, হাঁটাচলা, নিয়মিত চেকআপ', base: 1420, memberKeys: ['pt:pt3', 'u:u8'] },
    { id: 'g_nutri', kind: 'condition', name: 'পুষ্টি ও ফিটনেস', en: 'Nutrition & Fitness', emoji: '🥗', desc: 'খাবারের লিস্ট, ওজন, হাঁটা', base: 2750, memberKeys: [] },
    { id: 'l_mirpur', kind: 'local', name: 'মিরপুর হেলথ কমিউনিটি', en: 'Mirpur', emoji: '📍', desc: 'মিরপুর ১–১৪ এর ডাক্তার, ফার্মেসি, হাসপাতাল', base: 8210, memberKeys: ['pt:pt3', 'pt:pt1', 'u:u6', 'u:u2', 'u:u4', 'ph:shifa'] },
    { id: 'l_pallabi', kind: 'local', name: 'পল্লবী হেলথ কমিউনিটি', en: 'Pallabi', emoji: '📍', desc: 'পল্লবী ও আশেপাশের এলাকা', base: 2140, memberKeys: ['u:u1', 'u:u8'] },
    { id: 'l_rangpur', kind: 'local', name: 'রংপুর হেলথ কমিউনিটি', en: 'Rangpur', emoji: '📍', desc: 'রংপুর শহর, মিঠাপুকুর, পীরগঞ্জ', base: 3320, memberKeys: ['u:u3', 'doc:p1', 'ph:rahman'] },
    { id: 'l_ctg', kind: 'local', name: 'চট্টগ্রাম হেলথ কমিউনিটি', en: 'Chattogram', emoji: '📍', desc: 'চট্টগ্রাম শহর ও জেলা', base: 4050, memberKeys: [] },
    { id: 'l_dhaka', kind: 'local', name: 'ঢাকা হেলথ কমিউনিটি', en: 'Dhaka', emoji: '📍', desc: 'সারা ঢাকার স্বাস্থ্যসেবা নিয়ে আলোচনা', base: 15600, memberKeys: ['u:u5'] },
];

// name = Bangla (old field), en = English (old field); nameBn / nameEn / areaBn are the shared place shape (lib/names.js placeLabel).
const hospitals = [
    { id: 'h_shishu', name: 'ঢাকা শিশু হাসপাতাল', nameBn: 'ঢাকা শিশু হাসপাতাল', en: 'Dhaka Shishu Hospital', nameEn: 'Dhaka Shishu Hospital', aliases: ['shishu hospital', 'শিশু হাসপাতাল'], area: 'Sher-e-Bangla Nagar', areaBn: 'শেরেবাংলা নগর', type: 'হাসপাতাল', depts: ['Pediatric Emergency', 'NICU', 'Pediatric Medicine'], phone: '02-9116061' },
    { id: 'h_delta', name: 'ডেল্টা মেডিকেল কলেজ হাসপাতাল', nameBn: 'ডেল্টা মেডিকেল কলেজ হাসপাতাল', en: 'Delta Medical College Hospital', nameEn: 'Delta Medical College Hospital', aliases: ['delta hospital', 'ডেল্টা'], area: 'Mirpur 1', areaBn: 'মিরপুর ১', type: 'হাসপাতাল', depts: ['Gynae & Obs', 'Medicine', 'Blood Bank'], phone: '01713-000000' },
    { id: 'h_alhelal', name: 'আল-হেলাল স্পেশালাইজড হাসপাতাল', nameBn: 'আল-হেলাল স্পেশালাইজড হাসপাতাল', en: 'Al-Helal Specialized Hospital', nameEn: 'Al-Helal Specialized Hospital', aliases: ['al helal', 'alhelal', 'আল হেলাল'], area: 'Mirpur 10', areaBn: 'মিরপুর ১০', type: 'হাসপাতাল', depts: ['Cardiology', 'Medicine', 'Diagnostics'], phone: '02-9006820' },
    { id: 'h_ibnsina', name: 'ইবনে সিনা ডায়াগনস্টিক, কল্যাণপুর', nameBn: 'ইবনে সিনা ডায়াগনস্টিক, কল্যাণপুর', en: 'Ibn Sina Diagnostic, Kallyanpur', nameEn: 'Ibn Sina Diagnostic, Kallyanpur', aliases: ['ibne sina', 'ibnsina', 'ইবনসিনা'], area: 'Kallyanpur', areaBn: 'কল্যাণপুর', type: 'ডায়াগনস্টিক', depts: ['Lab', 'Imaging', 'Consultation'], phone: '09610-009610' },
    { id: 'h_rmch', name: 'রংপুর মেডিকেল কলেজ হাসপাতাল', nameBn: 'রংপুর মেডিকেল কলেজ হাসপাতাল', en: 'Rangpur Medical College Hospital', nameEn: 'Rangpur Medical College Hospital', aliases: ['rmch', 'rangpur medical', 'রমেক'], area: 'Rangpur', areaBn: 'রংপুর', type: 'সরকারি হাসপাতাল', depts: ['Medicine', 'Pediatrics', 'Blood Bank'], phone: '0521-63128' },
];

function posts() {
    return [
        {
            id: 'CP-101', type: 'question', author: 'u:u6', groupId: 'l_mirpur', area: 'Mirpur 10', at: ago(95),
            title: 'মিরপুরে ভালো মেডিসিন বিশেষজ্ঞ কোথায় দেখাবো?',
            body: 'বাবার বয়স ৬৮, প্রেশার আর ডায়াবেটিস দুটোই আছে। কয়েকদিন ধরে দুর্বল লাগছে। অভিজ্ঞ মেডিসিন ডাক্তার ও কাছের চেম্বারের পরামর্শ চাই।',
            tags: ['Doctor Recommendation', 'Mirpur', 'Medicine'], helpful: ['u:u1', 'pt:pt3', 'u:u2'], recommend: ['u:u1', 'pt:pt1'], saved: ['pt:pt3'],
            replies: [
                R('RP-1', 'u:u1', 'আমি Dr. Mahmudul Hasan-কে দেখিয়েছি, Shifa Pharmacy চেম্বারে বসেন। খুব সময় নিয়ে কথা শোনেন, অপ্রয়োজনীয় টেস্ট দেন না।', 80, { helpful: ['u:u6', 'pt:pt3', 'u:u2', 'pt:pt1'], accepted: true }),
                R('RP-2', 'pt:pt1', 'আমিও Dr. Mahmudul Hasan recommend করি — আমার জ্বর আর গ্যাস্ট্রিকের চিকিৎসা ওনার কাছেই।', 70, { helpful: ['u:u6'] }),
                R('RP-3', 'ph:shifa', 'চেম্বারের সময়: শনি, সোম, বুধ — সন্ধ্যা ৬টা থেকে ৯টা। সিরিয়াল অ্যাপ থেকেই নেওয়া যায়।', 60, { helpful: ['u:u6', 'u:u1'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-102', type: 'med_avail', author: 'pt:pt3', groupId: 'l_mirpur', area: 'Mirpur 10', at: ago(35),
            title: 'Azithrocin 500 কোথায় পাওয়া যাবে?', body: 'ডাক্তার লিখে দিয়েছেন, ১ স্ট্রিপ লাগবে। আশেপাশে কোথায় আছে?',
            medicineId: 8, qty: 1, unit: 'Strip', strength: '500 mg', form: 'Tablet', needBy: 'today', tags: ['Medicine Availability', 'Mirpur'], helpful: ['u:u6'], recommend: [], saved: [], replies: [], fb: { on: false },
        },
        {
            id: 'CP-103', type: 'doctor_rec', author: 'u:u1', groupId: 'l_pallabi', area: 'Pallabi', at: ago(260),
            title: 'Dr. Mahmudul Hasan — ডায়াবেটিসের চিকিৎসায় ভালো অভিজ্ঞতা', doctorId: 'd1',
            body: '২ বছর ধরে ওনার কাছে চিকিৎসা নিচ্ছি। প্রতি ভিজিটে আগের রিপোর্ট দেখে ওষুধ ঠিক করেন। ফি ৫০০ টাকা, অনলাইনেও দেখান।',
            tags: ['Doctor Recommendation', 'Diabetes'], helpful: ['u:u6', 'pt:pt1', 'u:u8'], recommend: ['u:u6', 'pt:pt1', 'u:u2', 'u:u8', 'pt:pt3'], saved: [], replies: [
                R('RP-4', 'u:u6', 'একমত। আমার বাবাকেও উনি দেখেন।', 240, { helpful: ['u:u1'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-104', type: 'question', author: 'u:u4', anon: true, groupId: 'g_women', area: 'Mirpur 11', at: ago(410),
            title: '৩ মাস ধরে পিরিয়ড অনিয়মিত — কোন ডাক্তার দেখাব?',
            body: 'বয়স ২৭। ওজন একটু বেড়েছে, মুখে ব্রণ হচ্ছে। কারো সাথে সামনাসামনি বলতে সংকোচ লাগে, তাই নাম ছাড়া জিজ্ঞেস করছি।',
            tags: ["Women's Health", 'Gynecology'], helpful: ['u:u2', 'pt:pt3'], recommend: [], saved: ['pt:pt3'],
            replies: [
                R('RP-5', 'doc:d3', 'এ ধরনের লক্ষণ PCOS সহ কয়েকটি কারণে হতে পারে — নিশ্চিত হতে একজন গাইনি বিশেষজ্ঞকে দেখানো দরকার। সাধারণত হরমোন টেস্ট ও আল্ট্রাসনোগ্রাম লাগে। নিজে থেকে হরমোনের ওষুধ শুরু করবেন না।', 380, { helpful: ['u:u4', 'u:u2', 'pt:pt3', 'u:u6', 'u:u1', 'u:u8'], accepted: true }),
                R('RP-6', 'u:u2', 'আমারও একই সমস্যা ছিল, গাইনি দেখিয়ে নিয়ম মেনে চলায় এখন অনেক ভালো। ভয় পাবেন না।', 300, { helpful: ['u:u4'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-105', type: 'experience', author: 'pt:pt1', groupId: 'g_diab', area: 'Mirpur 10', at: ago(1440 + 200),
            title: '৬ মাসে HbA1c 9.1 থেকে 7.2 — যা যা বদলেছি',
            body: '১) রাতের ভাত অর্ধেক করেছি ২) প্রতিদিন ৩০ মিনিট হাঁটা ৩) ওষুধ একদিনও বাদ দিইনি — রিমাইন্ডার চালু রেখেছি ৪) প্রতি মাসে সুগার চার্ট নিয়ে ডাক্তারের কাছে গেছি। ওষুধ ডাক্তারের পরামর্শেই চলছে।',
            tags: ['Diabetes', 'Experience'], helpful: ['u:u6', 'u:u1', 'pt:pt3', 'u:u8', 'u:u2', 'u:u5'], recommend: [], saved: ['u:u6'], replies: [
                R('RP-7', 'doc:d1', 'চমৎকার অগ্রগতি। সবার জন্য মনে রাখার মতো: খাবার ও হাঁটার নিয়ম সবচেয়ে বড় ওষুধ। ওষুধের ডোজ নিজে বদলাবেন না।', 1440, { helpful: ['pt:pt1', 'u:u6', 'u:u1'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-106', type: 'awareness', author: 'doc:d1', groupId: 'l_mirpur', area: 'Mirpur 10', at: ago(1440 * 2),
            title: 'ডেঙ্গু মৌসুমে জ্বর হলে ৫টি জরুরি কথা',
            body: '১) জ্বরের ১ম দিনেই NS1 টেস্ট করুন ২) শুধু প্যারাসিটামল — ব্যথার অন্য ওষুধ (আইবুপ্রোফেন, অ্যাসপিরিন) খাবেন না ৩) প্রচুর তরল খান ৪) পেটে ব্যথা, বমি, মাড়ি থেকে রক্ত হলে দেরি না করে হাসপাতালে যান ৫) জ্বর কমার পরের ২ দিন সবচেয়ে ঝুঁকির।',
            tags: ['Dengue', 'Awareness'], helpful: ['u:u6', 'u:u1', 'pt:pt3', 'pt:pt1', 'u:u2', 'u:u4', 'u:u8', 'u:u5'], recommend: [], saved: ['pt:pt3', 'u:u2'], replies: [],
            fb: { on: true, status: 'published', externalId: 'fb_1182_77341', reactions: 324, comments: [
                { id: 'FC-1', name: 'Sabbir Ahmed', body: 'খুব দরকারি পোস্ট, শেয়ার করলাম।', at: ago(1440 * 2 - 30) },
                { id: 'FC-2', name: 'Moushumi Akter', body: 'NS1 টেস্ট মিরপুরে কোথায় কম খরচে হয়?', at: ago(1440 * 2 - 60) },
            ] },
        },
        {
            id: 'CP-107', type: 'hospital_review', author: 'u:u2', groupId: 'g_child', area: 'Mirpur 2', at: ago(1440 * 3), hospitalId: 'h_shishu', rating: 4, dept: 'Pediatric Emergency',
            title: 'ঢাকা শিশু হাসপাতাল — রাত ২টায় ইমার্জেন্সির অভিজ্ঞতা',
            body: 'ছেলের খিঁচুনি হয়েছিল। ইমার্জেন্সিতে ১০ মিনিটের মধ্যে ডাক্তার দেখেছেন। ভিড় অনেক, বসার জায়গা কম — কিন্তু চিকিৎসা ভালো।',
            tags: ['Hospital Review', 'Child'], helpful: ['pt:pt3', 'u:u4'], recommend: ['pt:pt3', 'u:u6'], saved: [], replies: [], fb: { on: false },
        },
        {
            id: 'CP-108', type: 'pharmacy_rec', author: 'u:u6', groupId: 'l_mirpur', area: 'Mirpur 10', at: ago(1440 * 3 + 300), pharmacyId: 'shifa',
            title: 'Shifa Pharmacy — রাতেও ডেলিভারি, ফার্মাসিস্ট ডোজ বুঝিয়ে দেন',
            body: 'রাত ১০টায় বাবার প্রেশারের ওষুধ শেষ হয়ে গিয়েছিল, ৪০ মিনিটে বাসায় দিয়ে গেছে। প্রতিটা ওষুধের মোড়কে খাওয়ার নিয়ম লিখে দেয়।',
            tags: ['Pharmacy Recommendation', 'Mirpur'], helpful: ['pt:pt3', 'u:u1'], recommend: ['pt:pt3', 'u:u1', 'pt:pt1'], saved: [], replies: [], fb: { on: false },
        },
        {
            id: 'CP-109', type: 'med_discussion', author: 'u:u5', groupId: 'l_dhaka', area: 'Kazipara', at: ago(1440 * 4),
            title: 'Seclo আর Sergel কি একই ওষুধ?',
            body: 'দোকানে Seclo না থাকায় Sergel দিতে চাইল। দুটো কি একই? বদলে খাওয়া যাবে?',
            tags: ['Medicine Discussion', 'Gastric'], helpful: ['u:u1', 'u:u8'], recommend: [], saved: [], replies: [
                R('RP-8', 'ph:lazz', 'Seclo-তে Omeprazole, Sergel-এ Esomeprazole — কাছাকাছি গ্রুপের কিন্তু একই জেনেরিক না। প্রেসক্রিপশনের ওষুধ বদলাতে ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলে নিন।', 1440 * 4 - 40, {
                    helpful: ['u:u5', 'u:u1'], docCheck: { by: 'doc:d4', verdict: 'ok', note: '', at: ago(1440 * 4 - 95) },
                }),
                R('RP-9', 'doc:d4', 'ফার্মেসির কথা ঠিক। সাধারণ গ্যাস্ট্রিকে অনেক সময় একটার বদলে অন্যটা দেওয়া হয়, তবে ডোজ আলাদা হতে পারে — যিনি লিখেছেন তাকে জানিয়ে বদলাবেন।', 1440 * 4 - 90, { helpful: ['u:u5', 'u:u8', 'u:u1'], accepted: true }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-110', type: 'question', author: 'u:u2', groupId: 'g_child', area: 'Mirpur 2', at: ago(180),
            title: '৭ বছরের বাচ্চার ১০২° জ্বর — কখন হাসপাতালে নেব?',
            body: 'গতকাল রাত থেকে জ্বর, সিরাপ দিলে কমে আবার আসে। খাচ্ছে কম। কোন লক্ষণ দেখলে দেরি না করে হাসপাতালে যাব?',
            tags: ['Child', 'Fever'], helpful: ['pt:pt3', 'u:u4', 'u:u6'], recommend: [], saved: ['pt:pt3'], replies: [
                R('RP-10', 'doc:d2', 'এই লক্ষণগুলো দেখলে দেরি করবেন না: খিঁচুনি, ঝিমিয়ে পড়া/জাগানো কঠিন, শ্বাস দ্রুত, ৮ ঘণ্টা প্রস্রাব না হওয়া, শরীরে লাল দানা, বারবার বমি। জ্বর ৩ দিনের বেশি হলে ডাক্তার দেখিয়ে CBC ও NS1 করুন। সিরাপের ডোজ ওজন অনুযায়ী হয়।', 150, {
                    helpful: ['u:u2', 'pt:pt3', 'u:u4', 'u:u6', 'u:u1'], accepted: true, updatedAt: ago(40),
                    history: [{ body: 'খিঁচুনি, ঝিমিয়ে পড়া, শ্বাস দ্রুত হলে দেরি করবেন না। জ্বর ৩ দিনের বেশি হলে ডাক্তার দেখান।', at: ago(150) }],
                    followUps: [
                        { id: 'FU-1', author: 'u:u2', body: 'রাতে জ্বর বেশি আসে — রাতেও কি CBC করানো যায়, নাকি সকাল পর্যন্ত অপেক্ষা করব?', at: ago(120) },
                        { id: 'FU-2', author: 'doc:d2', body: 'বিপদচিহ্ন না থাকলে সকালে করালেই হবে। বিপদচিহ্ন থাকলে রাতেই হাসপাতালের ইমার্জেন্সিতে যান।', at: ago(45) },
                    ],
                }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-111', type: 'doctor_answer', author: 'doc:d2', groupId: 'g_child', area: 'Online', at: ago(1440 * 5),
            title: 'শিশুর জ্বরের সিরাপ: ডোজ চামচে নয়, ওজনে',
            body: 'অনেক অভিভাবক "এক চামচ" হিসেবে সিরাপ দেন — এতে কম বা বেশি হয়ে যায়। বোতলের সাথে দেওয়া মাপার কাপ ব্যবহার করুন, আর ডোজ শিশুর ওজন জেনে ডাক্তার/ফার্মাসিস্টের কাছ থেকে লিখে নিন। ৪–৬ ঘণ্টার আগে আবার দেবেন না।',
            tags: ['Child', 'Fever', 'Doctor Answer'], helpful: ['pt:pt3', 'u:u2', 'u:u4', 'u:u6', 'u:u1', 'u:u5', 'u:u8'], recommend: [], saved: ['pt:pt3'], replies: [], fb: { on: false },
        },
        {
            id: 'CP-112', type: 'question', author: 'u:u3', groupId: 'l_rangpur', area: 'Mithapukur, Rangpur', at: ago(600),
            title: 'মিঠাপুকুরে শিশু বিশেষজ্ঞ কি বসেন?',
            body: 'ভাতিজার বার বার ঠান্ডা লাগে। রংপুর শহরে যেতে ২ ঘণ্টা লাগে। কাছে কোথাও দেখানো যাবে?',
            tags: ['Child', 'Rangpur'], helpful: ['u:u5'], recommend: [], saved: [], replies: [
                R('RP-11', 'doc:p1', 'আমি রাহমান ফার্মেসিতে সকাল ৯টা–১টা বসি (পল্লী চিকিৎসক)। প্রাথমিকভাবে দেখে দরকার হলে এখান থেকেই অনলাইনে শিশু বিশেষজ্ঞ Dr. Nusrat Jahan-এর সাথে ভিডিও কনসাল্টেশন করিয়ে দিই।', 560, { helpful: ['u:u3', 'u:u5'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-113', type: 'experience', author: 'u:u4', groupId: 'g_mind', area: 'Mirpur 11', at: ago(1440 * 6),
            title: 'অফিসের চাপে ঘুম হচ্ছিল না — কাউন্সেলিং নিয়ে যা শিখলাম',
            body: 'ঘুমের ওষুধ নিজে কিনে খাওয়ার কথা ভাবছিলাম। শেষে একজন সাইকিয়াট্রিস্ট দেখাই — ঘুমের রুটিন, স্ক্রিন বন্ধ, আর সপ্তাহে একবার কথা বলা। ৩ সপ্তাহে অনেক ভালো আছি। কেউ একা কষ্ট পাবেন না।',
            tags: ['Mental Wellness', 'Sleep'], helpful: ['u:u2', 'pt:pt3', 'u:u6', 'u:u8'], recommend: [], saved: [], replies: [], fb: { on: false },
        },
        {
            id: 'CP-114', type: 'hospital_review', author: 'u:u1', groupId: 'l_mirpur', area: 'Pallabi', at: ago(1440 * 7), hospitalId: 'h_alhelal', rating: 3, dept: 'Diagnostics',
            title: 'আল-হেলাল — ডাক্তার ভালো, রিপোর্ট পেতে দেরি',
            body: 'কার্ডিওলজির ডাক্তার খুব ভালোভাবে দেখেছেন। কিন্তু ইকো রিপোর্ট পেতে ২ দিন লেগেছে, ফোনে কেউ ঠিকমতো জানাতে পারেনি।',
            tags: ['Hospital Review'], helpful: ['u:u6'], recommend: [], saved: [], replies: [], fb: { on: false },
        },
        {
            id: 'CP-115', type: 'awareness', author: 'ph:shifa', groupId: 'l_mirpur', area: 'Mirpur 10', at: ago(1440 + 30),
            title: 'শুক্রবার ফ্রি ডায়াবেটিস স্ক্রিনিং ক্যাম্প — Shifa Pharmacy',
            body: 'সকাল ৯টা–১টা, Mirpur 10। সুগার, প্রেশার, BMI ফ্রি মাপা হবে। Dr. Mahmudul Hasan পরামর্শ দেবেন। নিচে "Events" থেকে নাম লেখান।',
            tags: ['Health Camp', 'Diabetes'], helpful: ['u:u6', 'pt:pt1'], recommend: [], saved: [], replies: [],
            fb: { on: true, status: 'published', externalId: 'fb_2231_90812', reactions: 89, comments: [{ id: 'FC-3', name: 'Rafiqul Islam', body: 'বয়স্কদের জন্য আলাদা লাইন হবে?', at: ago(1440) }] },
        },
        {
            id: 'CP-116', type: 'awareness', author: 'u:u7', groupId: 'g_diab', area: 'Dhaka', at: ago(25), status: 'pending',
            title: '১০০% গ্যারান্টি! ডায়াবেটিস চিরতরে ভালো',
            body: 'আমাদের হারবাল পাউডারে ডায়াবেটিস চিরতরে ভালো হয়, ইনসুলিন লাগবে না। অর্ডার করতে কল করুন 01XXX-XXXXXX — আজ ৫০% ছাড়!',
            tags: [], helpful: [], recommend: [], saved: [], replies: [], fb: { on: false },
            flags: [{ rule: 'spam', label: 'Spam / বিজ্ঞাপন', hold: true }, { rule: 'misinformation', label: 'ভুল চিকিৎসা-তথ্যের ঝুঁকি', hold: true }],
        },
        {
            id: 'CP-117', type: 'question', author: 'u:u8', groupId: 'g_senior', area: 'Pallabi', at: ago(1440 + 500),
            title: 'বাবার প্রেশারের ওষুধ খাওয়ার পর মাথা ঘোরে — স্বাভাবিক?',
            body: 'নতুন ওষুধ শুরু হয়েছে ৫ দিন আগে। সকালে উঠে দাঁড়ালে মাথা ঘোরে।',
            tags: ['Senior', 'Blood Pressure'], helpful: ['u:u6'], recommend: [], saved: [], replies: [
                R('RP-12', 'doc:d1', 'নতুন প্রেশারের ওষুধে শুরুতে এমন হতে পারে, বিশেষ করে হঠাৎ উঠে দাঁড়ালে। ধীরে উঠবেন, পানি পর্যাপ্ত খাবেন। বাসায় প্রেশার মেপে লিখে রাখুন এবং যিনি ওষুধ দিয়েছেন তাকে জানান — নিজে ডোজ বদলাবেন না বা বন্ধ করবেন না।', 1440 + 420, { helpful: ['u:u8', 'u:u6', 'pt:pt3'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-118', type: 'med_avail', author: 'u:u3', groupId: 'l_rangpur', area: 'Mithapukur, Rangpur', at: ago(140),
            title: 'Napa Syrup মিঠাপুকুরে কোথায় পাব?', body: 'বাচ্চার জন্য ১ বোতল লাগবে, বাজারের দোকানে নেই।',
            medicineId: 12, qty: 1, unit: 'Bottle', strength: '120 mg/5 ml', form: 'Syrup 60 ml', needBy: 'today', tags: ['Medicine Availability', 'Rangpur'], helpful: [], recommend: [], saved: [], replies: [], fb: { on: false },
        },
        {
            id: 'CP-119', type: 'doctor_rec', author: 'u:u2', groupId: 'g_child', area: 'Mirpur 2', at: ago(1440 * 8), doctorId: 'd2',
            title: 'Dr. Nusrat Jahan — ভিডিও কলে খুব ধৈর্য নিয়ে দেখেন',
            body: 'রাত ৯টায় ভিডিও কলে মেয়েকে দেখিয়েছি। প্রতিটা ওষুধ কেন দিচ্ছেন বুঝিয়ে বলেছেন, ১০ দিনের মধ্যে ফলো-আপ ফ্রি।',
            tags: ['Doctor Recommendation', 'Pediatrics'], helpful: ['pt:pt3', 'u:u4'], recommend: ['pt:pt3', 'u:u4', 'u:u3'], saved: [], replies: [], fb: { on: false },
        },
        {
            id: 'CP-120', type: 'question', author: 'pt:pt3', groupId: 'g_nutri', area: 'Mirpur 10', at: ago(1440 * 2 + 100),
            title: 'ডায়াবেটিস রোগীর সকালের নাস্তায় কী রাখা ভালো?',
            body: 'বাবার জন্য জিজ্ঞেস করছি — রুটি, ওটস, ডিম কোনটা কতটুকু?',
            tags: ['Diabetes', 'Nutrition'], helpful: ['u:u6', 'pt:pt1'], recommend: [], saved: [], replies: [
                R('RP-13', 'u:u6', 'আমার বাবা ২টা লাল আটার রুটি, সবজি আর ১টা ডিম খান। চিনি ছাড়া চা।', 1440 * 2, { helpful: ['pt:pt3'] }),
                R('RP-14', 'doc:d4', 'সাধারণ পরামর্শ: আঁশযুক্ত শর্করা (লাল আটা/ওটস) পরিমাণে কম, সাথে প্রোটিন (ডিম/ডাল) ও সবজি। ফলের রস নয়, আস্ত ফল। ঠিক পরিমাণ সুগার রিপোর্ট দেখে ডাক্তার/পুষ্টিবিদ ঠিক করবেন।', 1440 * 2 - 60, { helpful: ['pt:pt3', 'u:u6', 'pt:pt1'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-121', type: 'med_discussion', author: 'u:u5', groupId: 'l_dhaka', area: 'Kazipara', at: ago(300),
            title: 'অ্যান্টিবায়োটিক ৩ দিন খেলেই তো হয়?',
            body: 'জ্বর কমে গেলে অ্যান্টিবায়োটিক পুরো কোর্স লাগে না, ৩ দিন খেলেই যথেষ্ট — আমি সবসময় এভাবেই খাই।',
            tags: ['Antibiotic'], helpful: [], recommend: [], saved: [], replies: [
                R('RP-15', 'ph:shifa', 'এটা ঠিক না। কোর্স শেষ না করলে জীবাণু আবার ফিরে আসতে পারে এবং ওষুধ কাজ না করার ঝুঁকি (Antibiotic resistance) বাড়ে। ডাক্তার যত দিন লিখেছেন তত দিনই খাবেন।', 280, { helpful: ['u:u6', 'u:u1'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-122', type: 'med_avail', author: 'u:u5', groupId: 'l_dhaka', area: 'Kazipara', at: ago(1440 + 60),
            title: 'Monas 10 লাগবে — কাজীপাড়া/মিরপুরে?', body: 'অ্যাজমার ওষুধ, প্রেসক্রিপশন আছে। ১ স্ট্রিপ।',
            medicineId: 7, qty: 1, unit: 'Strip', strength: '10 mg', form: 'Tablet', needBy: '3d', tags: ['Medicine Availability'], helpful: [], recommend: [], saved: [], replies: [], fb: { on: false },
        },
        /* ---- v4: poll · journey · need support · fake medicine report ---- */
        {
            id: 'CP-123', type: 'poll', author: 'u:u6', groupId: 'g_diab', area: 'Mirpur 10', at: ago(220),
            title: 'ডায়াবেটিস থাকলে আপনি সুগার কত দিন পরপর মাপেন?', body: 'নতুন রোগীদের জন্য জানতে চাই — সবাই কীভাবে নিয়ম রাখেন।',
            tags: ['Diabetes', 'Poll'], helpful: ['u:u1'], recommend: [], saved: [], replies: [
                R('RP-16', 'doc:d1', 'ইনসুলিন নিলে দিনে অন্তত একবার, শুধু ট্যাবলেট হলে সপ্তাহে ২–৩ বার — তবে নিজের নিয়ম ডাক্তারের সাথে ঠিক করুন।', 200, { helpful: ['u:u6', 'pt:pt1'] }),
            ],
            poll: {
                endsAt: ahead(3 * 1440), show: 'after_vote',
                options: [
                    { id: 'o1', text: 'প্রতিদিন', votes: ['pt:pt1', 'u:u1', 'u:u8'] },
                    { id: 'o2', text: 'সপ্তাহে ২–৩ বার', votes: ['u:u2', 'u:u4', 'u:u5', 'doc:d4'] },
                    { id: 'o3', text: 'মাসে একবার', votes: ['u:u3'] },
                    { id: 'o4', text: 'শুধু ডাক্তারের কাছে গেলে', votes: ['ph:shifa'] },
                ],
            },
            fb: { on: false },
        },
        {
            id: 'CP-124', type: 'poll', author: 'doc:d2', groupId: 'g_child', area: 'Online', at: ago(1440 * 2 + 40),
            title: 'শিশুর টিকার কার্ড আপনি কোথায় রাখেন?', body: '',
            tags: ['Child', 'Vaccine', 'Poll'], helpful: ['pt:pt3', 'u:u2'], recommend: [], saved: [], replies: [],
            poll: {
                endsAt: ahead(1440), show: 'always',
                options: [
                    { id: 'o1', text: 'কাগজের কার্ড, আলমারিতে', votes: ['u:u2', 'u:u4', 'u:u6', 'u:u1', 'u:u8'] },
                    { id: 'o2', text: 'মোবাইলে ছবি তুলে', votes: ['pt:pt3', 'u:u5'] },
                    { id: 'o3', text: 'হারিয়ে গেছে 😟', votes: ['u:u3'] },
                ],
            },
            fb: { on: false },
        },
        {
            id: 'CP-125', type: 'journey', author: 'u:u2', groupId: 'g_women', area: 'Mirpur 2', at: ago(1440 * 3 + 120),
            title: 'থাইরয়েড ধরা পড়া থেকে আবার স্বাভাবিক জীবন — ১ বছরের অভিজ্ঞতা', body: '',
            tags: ['Thyroid', "Women's Health", 'Journey'], helpful: ['u:u4', 'pt:pt3', 'u:u6', 'u:u1'], recommend: ['u:u4'], saved: ['u:u4'], replies: [
                R('RP-17', 'u:u4', 'আমারও একই রকম ক্লান্তি ছিল, আপনার লেখা পড়ে টেস্ট করাতে সাহস পেলাম। ধন্যবাদ।', 1440 * 2, { helpful: ['u:u2'] }),
            ],
            journey: {
                steps: [
                    { k: 'start', text: 'সারাক্ষণ ক্লান্ত লাগত, ওজন বাড়ছিল, চুল পড়ছিল। ভেবেছিলাম কাজের চাপ।' },
                    { k: 'doctor', text: 'প্রথমে মেডিসিন ডাক্তার, তিনি TSH টেস্ট দিয়ে এন্ডোক্রাইনোলজিস্ট দেখাতে বলেন।' },
                    { k: 'treatment', text: 'প্রতিদিন সকালে খালি পেটে একটা ওষুধ। প্রতি ৩ মাসে রক্ত পরীক্ষা। প্রথম মাসে একটু অস্থির লাগত।' },
                    { k: 'after', text: '৬ মাসে ক্লান্তি অনেক কমেছে, ওজন ৪ কেজি কমেছে। এখন অফিস ও সংসার দুটোই সামলাতে পারি।' },
                    { k: 'advice', text: 'লক্ষণ থাকলে লজ্জা বা দেরি না করে টেস্ট করান। ওষুধ নিজে বন্ধ করবেন না — রিপোর্ট দেখে ডাক্তার ঠিক করবেন।' },
                ],
                meds: [{ name: 'Thyrox', dose: '50 mcg সকালে' }],
                updates: [{ id: 'JU-1', at: ago(1440), text: '১ বছর পর: TSH স্বাভাবিক। ডাক্তার এখন ৬ মাস পরপর টেস্ট করাতে বলেছেন।' }],
            },
            fb: { on: false },
        },
        {
            id: 'CP-126', type: 'need_support', author: 'u:u5', anon: true, support: 'mental', groupId: 'g_mind', area: 'Kazipara', at: ago(90),
            title: 'কয়েক সপ্তাহ ধরে কিছুই ভালো লাগছে না, কাউকে বলতে পারছি না',
            body: 'চাকরি চলে যাওয়ার পর থেকে রাতে ঘুম হয় না, বাসায় কাউকে বলতে লজ্জা লাগে। কীভাবে শুরু করব বুঝতে পারছি না।',
            tags: ['Mental Wellness', 'Support'], helpful: [], recommend: ['u:u4', 'u:u2', 'pt:pt3'], saved: [], replies: [
                R('RP-18', 'u:u4', 'আপনি একা নন। আমিও এমন সময় পার করেছি — একজন কাউন্সেলরের সাথে কথা বলা আমার অনেক কাজে দিয়েছে। নিচের হেল্পলাইনে নাম না বলেও কথা বলা যায়।', 70, { helpful: ['u:u5'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-127', type: 'need_support', author: 'u:u3', anon: true, support: 'financial', groupId: 'l_rangpur', area: 'Mithapukur, Rangpur', at: ago(1440 + 300),
            title: 'বাবার ডায়ালাইসিসের খরচ আর চালাতে পারছি না — কোথায় সাহায্য পাব?',
            body: 'সপ্তাহে ২ বার ডায়ালাইসিস লাগে। সরকারি হাসপাতালে সিরিয়াল পেতে দেরি হয়। কোনো ফাউন্ডেশন বা সরকারি সাহায্যের খোঁজ জানলে বলবেন।',
            tags: ['Kidney', 'Support'], helpful: ['u:u5'], recommend: ['u:u5', 'doc:p1'], saved: [], replies: [
                R('RP-19', 'doc:p1', 'রংপুর মেডিকেলের সমাজসেবা অফিসে (হাসপাতালের ভেতরেই) আবেদন করুন — দরিদ্র রোগীদের খরচে সাহায্য করে। কাগজ: রোগীর ভর্তির কাগজ ও চেয়ারম্যান সার্টিফিকেট।', 1440 + 200, { helpful: ['u:u3', 'u:u5'] }),
            ],
            fb: { on: false },
        },
        {
            id: 'CP-128', type: 'fake_med', author: 'u:u6', groupId: 'l_mirpur', area: 'Mirpur 10', at: ago(1440 * 2 + 30),
            title: 'Seclo 20 — মোড়কের রং আলাদা, স্বাদও অন্যরকম', body: 'স্ট্রিপের লেখা ঝাপসা, ক্যাপসুল খুললে গুঁড়ার রং অন্যরকম।',
            tags: ['Fake Medicine', 'Mirpur'], helpful: ['u:u1', 'pt:pt3'], recommend: [], saved: [], replies: [],
            fake: { medicine: 'Seclo 20', batch: 'SC2417', phArea: 'Mirpur 10', phName: 'নিউ আল-মদিনা মেডিকেল হল', photo: true, problem: 'মোড়ক/লেখা আলাদা', status: 'checking' },
            fb: { on: false },
        },
        {
            id: 'CP-129', type: 'fake_med', author: 'u:u1', groupId: 'l_mirpur', area: 'Pallabi', at: ago(1440 + 80),
            title: 'Seclo 20 খেয়ে কাজ হচ্ছে না, ব্যাচ নম্বর মিলিয়ে দেখুন', body: 'একই ব্যাচ SC2417 — আগের স্ট্রিপের সাথে মেলালে ফয়েলের রং আলাদা।',
            tags: ['Fake Medicine'], helpful: ['u:u6'], recommend: [], saved: [], replies: [],
            fake: { medicine: 'Seclo 20', batch: 'SC2417', phArea: 'Mirpur 10', phName: 'নিউ আল-মদিনা মেডিকেল হল', photo: false, problem: 'ওষুধে কাজ হচ্ছে না', status: 'checking' },
            fb: { on: false },
        },
        {
            id: 'CP-130', type: 'fake_med', author: 'pt:pt1', groupId: 'l_dhaka', area: 'Kazipara', at: ago(1440 * 6),
            title: 'Napa Extra — মেয়াদের তারিখ ঘষে বদলানো', body: 'মেয়াদের তারিখের উপর নতুন স্টিকার লাগানো ছিল।',
            tags: ['Fake Medicine'], helpful: ['u:u5', 'u:u6', 'u:u2'], recommend: [], saved: [], replies: [
                R('RP-20', 'ph:shifa', 'ধন্যবাদ রিপোর্টের জন্য। কেনার সময় স্ট্রিপের পেছনের মেয়াদ ও ব্যাচ নম্বর দেখে নিন; স্টিকার থাকলে নেবেন না।', 1440 * 5, { helpful: ['pt:pt1'] }),
            ],
            fake: { medicine: 'Napa Extra', batch: 'NX0925', phArea: 'Kazipara', phName: 'রহমত ফার্মেসি (কাজীপাড়া বাসস্ট্যান্ড)', photo: true, problem: 'মেয়াদ বদলানো', status: 'confirmed' },
            correction: { text: 'মডারেটর যাচাই করেছেন: ঐ দোকানের এই ব্যাচের মেয়াদ শেষ ছিল। DGDA-কে জানানো হয়েছে।', by: 'Moderator', at: ago(1440 * 4) },
            fb: { on: false },
        },
    ];
}

const recs = [
    { id: 'REC-1', target: 'doc:d1', by: 'u:u1', area: 'Pallabi', text: 'অপ্রয়োজনীয় টেস্ট দেন না', at: ago(1440 * 9) },
    { id: 'REC-2', target: 'doc:d1', by: 'u:u6', area: 'Mirpur 10', text: 'বয়স্কদের সাথে ধৈর্য নিয়ে কথা বলেন', at: ago(1440 * 12) },
    { id: 'REC-3', target: 'doc:d1', by: 'pt:pt1', area: 'Mirpur 10', text: 'জ্বর-গ্যাস্ট্রিকে দ্রুত ভালো হয়েছি', at: ago(1440 * 1) },
    { id: 'REC-4', target: 'doc:d1', by: 'u:u2', area: 'Mirpur 2', text: 'প্রতিবেশীর কাছে শুনে', at: ago(1440 * 20) },
    { id: 'REC-5', target: 'doc:d1', by: 'u:u5', area: 'Kazipara', text: '', at: ago(1440 * 30) },
    { id: 'REC-6', target: 'doc:d1', by: 'pt:pt6', area: 'Pallabi', text: 'অ্যাজমার ফলো-আপ নিয়মিত খেয়াল রাখেন', at: ago(1440 * 3) },
    { id: 'REC-7', target: 'doc:d2', by: 'u:u2', area: 'Mirpur 2', text: 'শিশুদের সাথে খুব আন্তরিক', at: ago(1440 * 8) },
    { id: 'REC-8', target: 'doc:d2', by: 'u:u3', area: 'Mithapukur, Rangpur', text: 'গ্রাম থেকেও অনলাইনে দেখা যায়', at: ago(1440 * 5) },
    { id: 'REC-9', target: 'doc:d2', by: 'pt:pt3', area: 'Mirpur 10', text: 'ছেলের জ্বরে ভালো পরামর্শ', at: ago(1440 * 2) },
    { id: 'REC-10', target: 'doc:d2', by: 'u:u4', area: 'Mirpur 11', text: '', at: ago(1440 * 40) },
    { id: 'REC-11', target: 'doc:d3', by: 'u:u4', area: 'Mirpur 11', text: 'সংকোচ ছাড়া কথা বলা যায়', at: ago(1440 * 6) },
    { id: 'REC-12', target: 'doc:d3', by: 'u:u2', area: 'Mirpur 2', text: '', at: ago(1440 * 15) },
    { id: 'REC-13', target: 'doc:d4', by: 'pt:pt3', area: 'Mirpur 10', text: 'সকালেও অনলাইনে পাওয়া যায়', at: ago(1440 * 4) },
    { id: 'REC-14', target: 'doc:d4', by: 'u:u6', area: 'Mirpur 10', text: '', at: ago(1440 * 18) },
    { id: 'REC-15', target: 'ph:shifa', by: 'u:u6', area: 'Mirpur 10', text: 'রাতেও ডেলিভারি', at: ago(1440 * 3) },
    { id: 'REC-16', target: 'ph:shifa', by: 'pt:pt3', area: 'Mirpur 10', text: 'ডোজ লিখে দেয়', at: ago(1440 * 10) },
    { id: 'REC-17', target: 'ph:shifa', by: 'u:u1', area: 'Pallabi', text: '', at: ago(1440 * 14) },
    { id: 'REC-18', target: 'ph:lazz', by: 'u:u2', area: 'Mirpur 2', text: 'সব ওষুধ এক জায়গায়', at: ago(1440 * 7) },
    { id: 'REC-19', target: 'ph:lazz', by: 'u:u5', area: 'Kazipara', text: '', at: ago(1440 * 22) },
    { id: 'REC-20', target: 'ph:rahman', by: 'u:u3', area: 'Mithapukur, Rangpur', text: 'গ্রামে একমাত্র ভরসা', at: ago(1440 * 9) },
    { id: 'REC-21', target: 'hos:h_shishu', by: 'u:u2', area: 'Mirpur 2', text: 'Pediatric Emergency', at: ago(1440 * 3) },
    { id: 'REC-22', target: 'hos:h_delta', by: 'u:u6', area: 'Mirpur 10', text: 'Gynae & Obs', at: ago(1440 * 25) },
];

const donors = [
    { id: 'DN-1', key: 'u:u8', name: 'আরিফ হোসেন', group: 'B+', area: 'Pallabi', lastDonated: dayIso(-130), available: true },
    { id: 'DN-2', key: 'u:u1', name: 'রহিম উদ্দিন', group: 'B+', area: 'Pallabi', lastDonated: dayIso(-40), available: true },
    { id: 'DN-3', name: 'নাঈম ইসলাম', group: 'O+', area: 'Mirpur 10', lastDonated: dayIso(-200), available: true },
    { id: 'DN-4', name: 'সুমাইয়া আক্তার', group: 'B-', area: 'Mirpur 2', lastDonated: dayIso(-150), available: true },
    { id: 'DN-5', name: 'জাহিদ হাসান', group: 'O-', area: 'Mirpur 1', lastDonated: dayIso(-95), available: true },
    { id: 'DN-6', name: 'রাকিব হোসেন', group: 'A+', area: 'Mirpur 11', lastDonated: dayIso(-300), available: true },
    { id: 'DN-7', name: 'মাহফুজুর রহমান', group: 'O-', area: 'Rangpur', lastDonated: dayIso(-180), available: true },
    { id: 'DN-8', name: 'শিউলি বেগম', group: 'O+', area: 'Mithapukur, Rangpur', lastDonated: dayIso(-120), available: true },
    { id: 'DN-9', name: 'তানভীর আলম', group: 'AB+', area: 'Kazipara', lastDonated: dayIso(-60), available: false },
    { id: 'DN-10', name: 'ফারজানা ইয়াসমিন', group: 'B+', area: 'Mirpur 10', lastDonated: dayIso(-210), available: true },
];

const articles = [
    {
        id: 'AR-1', title: 'ডেঙ্গু: কখন ঘরে, কখন হাসপাতালে', summary: 'জ্বরের প্রথম ৫ দিনের করণীয় ও বিপদচিহ্ন', reviewedBy: 'd1', reviewedAt: dayIso(-12), readMin: 4, tags: ['Dengue'], helpful: ['u:u6', 'pt:pt3', 'u:u1'],
        body: [
            'ডেঙ্গু ভাইরাসজনিত রোগ — অ্যান্টিবায়োটিকে এটি সারে না। বেশিরভাগ রোগী বিশ্রাম, তরল খাবার ও প্যারাসিটামলে ভালো হয়ে যান।',
            'জ্বরের প্রথম দিনেই NS1 টেস্ট সবচেয়ে কার্যকর। ৫ দিন পর IgM/IgG টেস্ট করা হয়।',
            'বিপদচিহ্ন: পেটে তীব্র ব্যথা, বারবার বমি, মাড়ি/নাক থেকে রক্ত, কালো পায়খানা, অস্থিরতা বা ঝিমুনি, প্রস্রাব কমে যাওয়া। এর যেকোনো একটি হলে দেরি না করে হাসপাতালে যান।',
            'জ্বর কমে যাওয়ার পরের ২৪–৪৮ ঘণ্টা সবচেয়ে ঝুঁকিপূর্ণ — এই সময় আরও বেশি নজর রাখুন।',
        ],
    },
    {
        id: 'AR-2', title: 'অ্যান্টিবায়োটিক কেন পুরো কোর্স খেতে হয়', summary: 'মাঝপথে বন্ধ করলে কী ক্ষতি হয়', reviewedBy: 'd4', reviewedAt: dayIso(-20), readMin: 3, tags: ['Antibiotic'], helpful: ['u:u1'],
        body: [
            'জ্বর বা ব্যথা কমে যাওয়া মানেই জীবাণু পুরোপুরি মরে গেছে তা নয়।',
            'কোর্স শেষ না করলে বেঁচে থাকা জীবাণু ওষুধ-প্রতিরোধী হয়ে ফিরে আসতে পারে — তখন সাধারণ ওষুধ আর কাজ করে না (Antibiotic resistance)।',
            'ভাইরাল জ্বর, সাধারণ সর্দি-কাশিতে অ্যান্টিবায়োটিক লাগে না। ডাক্তারের প্রেসক্রিপশন ছাড়া অ্যান্টিবায়োটিক কিনবেন না।',
        ],
    },
    {
        id: 'AR-3', title: 'ডায়াবেটিসে পায়ের যত্ন — প্রতিদিন ২ মিনিট', summary: 'ছোট ক্ষত থেকে বড় বিপদ এড়ানোর উপায়', reviewedBy: 'd1', reviewedAt: dayIso(-35), readMin: 3, tags: ['Diabetes'], helpful: ['pt:pt1', 'u:u6'],
        body: [
            'ডায়াবেটিসে পায়ের অনুভূতি কমে যেতে পারে, তাই ছোট কাটা-ছেঁড়াও চোখে পড়ে না।',
            'প্রতিদিন রাতে পা দেখুন — আয়না ব্যবহার করতে পারেন। আঙুলের ফাঁক শুকনো রাখুন।',
            'খালি পায়ে হাঁটবেন না। আরামদায়ক জুতা পরুন। ক্ষত ২ দিনে না শুকালে ডাক্তার দেখান।',
        ],
    },
    {
        id: 'AR-4', title: 'শিশুর ডায়রিয়ায় খাবার স্যালাইন ঠিকভাবে বানানো', summary: 'ভুল মাপে স্যালাইন উপকারের বদলে ক্ষতি করতে পারে', reviewedBy: 'd2', reviewedAt: dayIso(-8), readMin: 2, tags: ['Child', 'Diarrhoea'], helpful: ['pt:pt3', 'u:u2'],
        body: [
            'এক প্যাকেট ORS আধা লিটার (৫০০ ml) বিশুদ্ধ পানিতে গুলাবেন — কম বা বেশি পানিতে নয়।',
            'বানানো স্যালাইন ১২ ঘণ্টার মধ্যে শেষ করুন, তারপর ফেলে দিন।',
            'প্রতিবার পাতলা পায়খানার পর অল্প অল্প করে খাওয়ান। বুকের দুধ ও স্বাভাবিক খাবার চালিয়ে যান।',
            'শিশু ঝিমিয়ে পড়লে, খেতে না পারলে বা পায়খানায় রক্ত গেলে দ্রুত হাসপাতালে নিন।',
        ],
    },
];

export default {
    seed: () => ({
        com_me: 'pt:pt3',
        com_users: users,
        com_rep: {
            'doc:d1': { base: 380 }, 'doc:d2': { base: 520 }, 'doc:d3': { base: 210 }, 'doc:d4': { base: 140 }, 'doc:p1': { base: 90 },
            'ph:shifa': { base: 260 }, 'ph:lazz': { base: 120 }, 'ph:rahman': { base: 40 },
            'u:u1': { base: 160 }, 'u:u2': { base: 220 }, 'u:u6': { base: 310 }, 'u:u4': { base: 95 }, 'u:u8': { base: 70 }, 'pt:pt1': { base: 60 }, 'pt:pt3': { base: 45 },
            'u:u7': { base: 0, strikes: 1, warnings: ['লিংক দিয়ে ওষুধ বিক্রির বিজ্ঞাপন (সতর্ক করা হয়েছে)'] },
        },
        com_posts: posts().map((p) => ({ status: 'live', flags: [], ...p })),
        com_groups: groups,
        com_hospitals: hospitals,
        com_recs: recs,
        com_blood: [
            {
                id: 'BL-1', group: 'B+', bags: 2, hospital: 'ডেল্টা মেডিকেল কলেজ হাসপাতাল', area: 'Mirpur 1', needBy: ahead(6 * 60), reason: 'সিজারিয়ান অপারেশন — মা ও শিশু',
                contact: '01711-xxx-482', author: 'u:u6', at: ago(70), status: 'open', offers: [{ key: 'u:u8', at: ago(40) }],
            },
            {
                id: 'BL-2', group: 'O-', bags: 1, hospital: 'রংপুর মেডিকেল কলেজ হাসপাতাল', area: 'Rangpur', needBy: ahead(20 * 60), reason: 'থ্যালাসেমিয়া রোগী, নিয়মিত রক্ত লাগে',
                contact: '01755-xxx-119', author: 'u:u3', at: ago(200), status: 'open', offers: [],
            },
        ],
        com_donors: donors,
        com_alerts: [
            {
                id: 'AL-1', area: 'Mirpur', title: 'মিরপুরে ডেঙ্গু রোগী বাড়ছে', level: 'high',
                body: 'গত ৭ দিনে মিরপুর ১০, ১১ ও পল্লবীতে ডেঙ্গু রোগী আগের সপ্তাহের প্রায় দ্বিগুণ। জমে থাকা পানি ফেলুন, দিনে মশারি ব্যবহার করুন, জ্বর হলে প্রথম দিনেই NS1 টেস্ট করুন।',
                source: 'DGHS দৈনিক তথ্য + নেটওয়ার্কের ফার্মেসিতে NS1 কিট বিক্রি', status: 'approved', by: 'doc:d1', at: ago(1440), reviewedBy: 'Nadia Islam (Moderator)',
            },
            {
                id: 'AL-2', area: 'Pallabi', title: 'পল্লবীতে ডায়রিয়া রোগী বেশি — পানি ফুটিয়ে খান', level: 'medium',
                body: 'সেকশন ১১-তে কয়েকটি পরিবারে একসাথে ডায়রিয়া। WASA লাইনের পানি ফুটিয়ে খান, শিশুদের ORS দিন।',
                source: 'স্থানীয় সদস্যের রিপোর্ট', status: 'pending', by: 'u:u1', at: ago(120),
            },
        ],
        com_events: [
            { id: 'EV-1', title: 'ফ্রি ডায়াবেটিস স্ক্রিনিং ক্যাম্প', org: 'Shifa Pharmacy + Dr. Mahmudul Hasan', orgKey: 'ph:shifa', area: 'Mirpur 10', date: dayIso(2), time: '9:00 AM–1:00 PM', kind: 'camp', free: true, seats: 120, going: ['pt:pt1', 'u:u6'] },
            { id: 'EV-2', title: 'অনলাইন সেশন: শিশুর জ্বর ও খিঁচুনি', org: 'Dr. Nusrat Jahan', orgKey: 'doc:d2', area: 'Online', date: dayIso(4), time: '9:00 PM', kind: 'webinar', free: true, seats: 500, going: ['pt:pt3', 'u:u2'] },
            { id: 'EV-3', title: 'স্বেচ্ছায় রক্তদান ক্যাম্প', org: 'পল্লবী যুব সংঘ + সন্ধানী', area: 'Pallabi', date: dayIso(6), time: '10:00 AM–4:00 PM', kind: 'blood', free: true, seats: 80, going: ['u:u8'] },
            { id: 'EV-4', title: 'ফ্রি চক্ষু পরীক্ষা ক্যাম্প', org: 'Rahman Pharmacy + স্থানীয় ক্লাব', orgKey: 'ph:rahman', area: 'Mithapukur, Rangpur', date: dayIso(9), time: '9:00 AM–3:00 PM', kind: 'camp', free: true, seats: 200, going: ['u:u3'] },
        ],
        com_articles: articles,
        com_reports: [
            { id: 'RPT-1', postId: 'CP-116', reason: 'AI: Spam / বিজ্ঞাপন + ভুল চিকিৎসা-তথ্যের ঝুঁকি', by: 'system', at: ago(25), status: 'open', auto: true },
            { id: 'RPT-2', postId: 'CP-121', reason: 'ভুল চিকিৎসা-তথ্য', by: 'u:u6', at: ago(260), status: 'open', note: 'অ্যান্টিবায়োটিক কোর্স নিয়ে ভুল তথ্য' },
            { id: 'RPT-3', postId: 'CP-099', reason: 'Spam / বিজ্ঞাপন', by: 'u:u2', at: ago(1440 * 4), status: 'removed', note: 'লিংক দিয়ে ওষুধ বিক্রির বিজ্ঞাপন — Strike দেওয়া হয়েছে', resolvedAt: ago(1440 * 4 - 30), author: 'u:u7' },
        ],
        com_fbPages: { 'ph:shifa': 'Shifa Pharmacy (Facebook Page)', 'doc:d1': 'Dr. Mahmudul Hasan — Medicine', 'doc:d2': 'Dr. Nusrat Jahan — Child Care', 'ph:lazz': 'Lakeside Pharma Mirpur' },
        com_follows: {
            'pt:pt3': { posts: ['CP-110', 'CP-102'], people: ['doc:d2', 'u:u6'], topics: ['Child', 'Diabetes'] },
            'pt:pt1': { posts: ['CP-105'], people: ['doc:d1'], topics: ['Diabetes'] },
            'u:u2': { posts: ['CP-110', 'CP-125'], people: ['doc:d2'], topics: ['Child'] },
        },
        com_privacy: { 'u:u4': { show: 'anon' }, 'u:u5': { show: 'area' } },
        // Optional identity checks (result only — the NID number lives in the identity service, never here).
        com_verify: { 'u:u8': { status: 'verified', via: 'nid', at: ago(1440 * 90) } },
        com_notes: [
            { id: 'NT-1', to: 'pt:pt3', postId: 'CP-110', text: 'Dr. Nusrat Jahan "৭ বছরের বাচ্চার ১০২° জ্বর" প্রশ্নে উত্তর আপডেট করেছেন', at: ago(40), read: false },
            { id: 'NT-2', to: 'pt:pt3', postId: 'CP-123', text: 'আপনার ফলো করা "Diabetes" বিষয়ে নতুন ভোট: সুগার কত দিন পরপর মাপেন?', at: ago(220), read: false },
            { id: 'NT-3', to: 'pt:pt3', postId: 'CP-102', text: 'Azithrocin 500 — Shifa Pharmacy-তে স্টক আছে', at: ago(30), read: true },
        ],
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        const me = () => getState().com_me;
        const mapPost = (id, fn) => setState((s) => ({ ...s, com_posts: s.com_posts.map((p) => (p.id === id ? fn(p) : p)) }));
        const toggleIn = (list = [], key) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
        const suspended = (key) => (getState().com_rep?.[key]?.strikes || 0) >= STRIKE_LIMIT;
        const addStrike = (s, key, warning) => {
            const r = s.com_rep?.[key] || { base: 0 };
            return { ...s.com_rep, [key]: { ...r, strikes: (r.strikes || 0) + 1, warnings: [...(r.warnings || []), warning] } };
        };

        const now = () => new Date().toISOString();
        const followsOf = (s, key) => ({ posts: [], people: [], topics: [], ...(s.com_follows?.[key] || {}) });
        /** Notification rows for everyone following a post (except `except`). Ids generated here, outside setState. */
        const notesFor = (postId, text, except, extraTo = []) => {
            const s = getState();
            const to = new Set(extraTo);
            for (const [k, f] of Object.entries(s.com_follows || {})) if (f?.posts?.includes(postId)) to.add(k);
            to.delete(except);
            return [...to].map((k) => ({ id: nextId('NT'), to: k, postId, text, at: now(), read: false }));
        };
        // Medicine NAME + batch (free-text reports may or may not match a catalogue medicineId).
        const fakeKey = (f = {}) => `${String(f.medicine || '').trim().toLowerCase().replace(/\s+/g, ' ')}|${String(f.batch || '').trim().toUpperCase().replace(/\s+/g, '')}`;

        const acts = {
            /** Switch who you are in the community (demo; real app = the logged-in account). */
            com_setMe: (key, silent) => {
                setState((s) => ({ ...s, com_me: key }));
                if (!silent) notify('পরিচয় বদলানো হয়েছে');
            },

            /** Fill defaults on posts saved by an older demo build (no-op when already normalised). */
            com_migrate: () => {
                if (!(getState().com_posts || []).some((p) => !p.status)) return;
                setState((s) => ({ ...s, com_posts: s.com_posts.map((p) => ({ status: 'live', flags: [], ...p })) }));
            },

            /** Create a post. AI screening holds spam / misinformation for a moderator. Returns { id, held }. */
            com_post: (data) => {
                const author = me();
                if (suspended(author)) {
                    notify(`${STRIKE_LIMIT}টি Strike — পোস্ট করা সাময়িক বন্ধ`, 'error');
                    return null;
                }
                if (getState().cp_bans?.[author]) {
                    notify('আপনাকে কমিউনিটিতে নিষিদ্ধ করা হয়েছে — পোস্ট করা যাবে না', 'error');
                    return null;
                }
                // Low-trust accounts: a few posts a day (stops spam bursts from fresh accounts; answers stay unlimited).
                const tr = trustRules(getState());
                if (reputation(author, getState()).trust < tr.dailyBelow) {
                    const today = new Date().toDateString();
                    const n = getState().com_posts.filter((p) => p.author === author && new Date(p.at).toDateString() === today).length;
                    if (n >= tr.dailyPosts) {
                        notify(`নতুন সদস্য দিনে ${tr.dailyPosts}টা পোস্ট করতে পারেন — কাল আবার পারবেন। উত্তর দেওয়া চালু আছে।`, 'error');
                        return null;
                    }
                }
                const id = nextId('CP');
                const text = `${data.title || ''} ${data.body || ''}`;
                const flags = [...aiScreen(text, author, getState()), ...adminRuleFlags(getState(), author, text, true)];
                const held = flags.some((f) => f.hold);
                const pages = getState().com_fbPages || {};
                const fbOn = !!data.fb && !held && !!pages[author];
                const post = {
                    id, author, at: now(), tags: [], helpful: [], recommend: [], saved: [], replies: [], ...data,
                    status: held ? 'pending' : 'live', flags,
                    fb: fbOn ? { on: true, status: 'published', externalId: `fb_${Date.now()}`, reactions: 0, comments: [] } : { on: false },
                };
                if (post.type === 'fake_med') post.fake = { status: 'checking', ...post.fake };
                const report = held ? { id: nextId('RPT'), postId: id, reason: `AI: ${flags.filter((f) => f.hold).map((f) => f.label).join(' + ')}`, by: 'system', at: post.at, status: 'open', auto: true } : null;
                setState((s) => {
                    const f = followsOf(s, author);
                    return {
                        ...s,
                        com_posts: [post, ...s.com_posts],
                        com_reports: report ? [report, ...s.com_reports] : s.com_reports,
                        // You always follow your own post (reply notifications).
                        com_follows: { ...(s.com_follows || {}), [author]: { ...f, posts: [...new Set([id, ...f.posts])] } },
                    };
                });
                if (held) notify('পোস্টটি মডারেটরের যাচাইয়ের জন্য রাখা হয়েছে', 'error');
                else notify(fbOn ? 'পোস্ট হয়েছে — Facebook Page-এও প্রকাশিত' : post.type === 'fake_med' ? 'রিপোর্ট জমা হয়েছে — যাচাই না হওয়া পর্যন্ত দোকানের নাম গোপন থাকবে' : 'পোস্ট হয়েছে');

                // Same medicine + batch reported 3+ times → pending area alert for the moderator (never auto-published).
                if (post.type === 'fake_med') {
                    const k = fakeKey(post.fake);
                    const s1 = getState(); // state before this post (ref updates on render) → add the new post ourselves
                    const same = [post, ...s1.com_posts.filter((p) => p.type === 'fake_med' && p.status !== 'removed' && fakeKey(p.fake) === k)];
                    const exists = (s1.com_alerts || []).some((a) => a.fakeKey === k);
                    if (same.length >= 3 && !exists) {
                        acts.com_submitAlert({
                            fakeKey: k, area: post.fake.phArea || post.area, level: 'high', by: 'system', postIds: same.map((p) => p.id),
                            title: `${post.fake.medicine} (Batch ${post.fake.batch}) — নকল/ভেজাল সন্দেহ`,
                            body: `${post.fake.phArea || post.area} এলাকা থেকে একই ব্যাচ নিয়ে ${same.length}টি রিপোর্ট এসেছে। যাচাই না হওয়া পর্যন্ত এই ব্যাচ কেনার আগে মোড়ক ও ব্যাচ নম্বর মিলিয়ে নিন।`,
                            source: `কমিউনিটি রিপোর্ট (${same.length}টি) — স্বয়ংক্রিয়`,
                        }, true);
                        notify(`একই ব্যাচে ${same.length}টি রিপোর্ট — মডারেটরের কাছে এলাকার সতর্কতা পাঠানো হয়েছে`);
                    }
                }
                return { id, held };
            },

            /** Helpful / Recommend / Save toggles for the current identity. */
            com_react: (postId, kind) => {
                const key = me();
                const p0 = getState().com_posts.find((p) => p.id === postId);
                if (kind !== 'saved' && p0?.author === key) return notify('নিজের পোস্টে দেওয়া যায় না', 'error');
                const on = !p0?.[kind]?.includes(key);
                mapPost(postId, (p) => ({ ...p, [kind]: toggleIn(p[kind], key) }));
                const msg = {
                    helpful: on ? 'Helpful দিয়েছেন — লেখক পয়েন্ট পাবেন' : 'Helpful তুলে নেওয়া হয়েছে',
                    recommend: on ? 'Recommend করেছেন' : 'Recommend তুলে নেওয়া হয়েছে',
                    saved: on ? 'সেভ হয়েছে — "আমি" ট্যাবে পাবেন' : 'সেভ থেকে সরানো হয়েছে',
                }[kind];
                notify(msg);
            },

            com_reply: (postId, body, extra = {}) => {
                const author = me();
                if (suspended(author)) return notify(`${STRIKE_LIMIT}টি Strike — উত্তর দেওয়া সাময়িক বন্ধ`, 'error');
                if (getState().cp_bans?.[author]) return notify('আপনাকে কমিউনিটিতে নিষিদ্ধ করা হয়েছে — উত্তর দেওয়া যাবে না', 'error');
                const flags = [...aiScreen(body, author, getState()), ...adminRuleFlags(getState(), author, body, false)];
                if (flags.some((f) => f.hold)) {
                    setState((s) => ({
                        ...s,
                        com_reports: [{ id: nextId('RPT'), postId, reason: `AI (উত্তর আটকানো): ${flags.map((f) => f.label).join(' + ')}`, by: 'system', at: new Date().toISOString(), status: 'open', auto: true, heldText: body, author }, ...s.com_reports],
                    }));
                    return notify('উত্তরটি মডারেটরের যাচাইয়ের জন্য রাখা হয়েছে', 'error');
                }
                const r = { id: nextId('RP'), author, body, at: now(), helpful: [], source: 'community', flags, ...extra };
                const p0 = getState().com_posts.find((p) => p.id === postId);
                const notes = p0 ? notesFor(postId, `"${p0.title}" — নতুন উত্তর এসেছে`, author, [p0.author]) : [];
                setState((s) => ({
                    ...s,
                    com_posts: s.com_posts.map((p) => (p.id === postId ? { ...p, replies: [...p.replies, r] } : p)),
                    com_notes: notes.length ? [...notes, ...(s.com_notes || [])] : s.com_notes,
                }));
                notify(extra.source === 'facebook' ? 'উত্তর Facebook-এর সেই কমেন্ট থ্রেডে পাঠানো হয়েছে' : 'উত্তর দেওয়া হয়েছে');
            },

            com_replyHelpful: (postId, replyId) => {
                const key = me();
                const r0 = getState().com_posts.find((p) => p.id === postId)?.replies.find((r) => r.id === replyId);
                if (r0?.author === key) return notify('নিজের উত্তরে Helpful দেওয়া যায় না', 'error');
                mapPost(postId, (p) => ({
                    ...p,
                    replies: p.replies.map((r) => (r.id === replyId ? { ...r, helpful: toggleIn(r.helpful, key) } : r)),
                }));
                notify(r0?.helpful.includes(key) ? 'Helpful তুলে নেওয়া হয়েছে' : 'উত্তরটিতে Helpful দেওয়া হলো');
            },

            /**
             * Doctor's seal on someone else's answer: verdict 'ok' (✓ ঠিক আছে) or 'fix' (needs a short correction).
             * Only BMDC-verified doctors; same verdict again removes the seal. Answer author +5 points for 'ok'.
             */
            com_docCheck: (postId, replyId, verdict, note = '') => {
                const key = me();
                const s0 = getState();
                if (!key.startsWith('doc:') || levelOf(key, s0) < 3) return notify('শুধু BMDC-যাচাইকৃত ডাক্তার এটা করতে পারেন', 'error');
                const p0 = s0.com_posts.find((p) => p.id === postId);
                const r0 = p0?.replies.find((r) => r.id === replyId);
                if (!r0 || r0.author === key) return;
                if (verdict === 'fix' && note.trim().length < 5) return notify('কী ঠিক করতে হবে, ছোট করে লিখুন', 'error');
                const off = r0.docCheck?.by === key && r0.docCheck.verdict === verdict;
                const check = off ? null : { by: key, verdict, note: note.trim(), at: now() };
                const notes = off ? [] : [{ id: nextId('NT'), to: r0.author, postId, text: verdict === 'ok' ? `একজন ডাক্তার আপনার উত্তর "ঠিক আছে" বলেছেন — +৫ পয়েন্ট` : `একজন ডাক্তার আপনার উত্তরে সংশোধন দিয়েছেন — দেখে আপডেট করুন`, at: now(), read: false }];
                mapPost(postId, (p) => ({ ...p, replies: p.replies.map((r) => (r.id === replyId ? { ...r, docCheck: check } : r)) }));
                if (notes.length) setState((s) => ({ ...s, com_notes: [...notes, ...(s.com_notes || [])] }));
                notify(off ? 'সিল তুলে নেওয়া হয়েছে' : verdict === 'ok' ? 'উত্তরে "ডাক্তার যাচাই করেছেন" সিল দেওয়া হলো' : 'সংশোধন যোগ হয়েছে — সবাই দেখবে');
            },

            /**
             * Optional identity check (level 2). Real app: NID number + selfie → NID server match / admin queue.
             * Demo: approved at once. The NID itself is never stored in the community — only the result.
             */
            com_verifyId: (nidLast4) => {
                const key = me();
                if (!/^\d{4}$/.test(String(nidLast4 || ''))) return notify('NID-এর শেষ ৪টা সংখ্যা দিন', 'error');
                setState((s) => ({ ...s, com_verify: { ...(s.com_verify || {}), [key]: { status: 'verified', via: 'nid', at: now() } } }));
                notify('পরিচয় যাচাই হয়েছে — আপনার সুপারিশ এখন গোনা হবে (ডেমো: সাথে সাথে; আসলে কয়েক ঘণ্টা)');
            },

            /** Only the asker can accept (one accepted answer per question). */
            com_accept: (postId, replyId) => {
                const p0 = getState().com_posts.find((p) => p.id === postId);
                if (p0?.author !== me()) return notify('শুধু যিনি প্রশ্ন করেছেন তিনিই এটা চাপতে পারেন', 'error');
                mapPost(postId, (p) => ({ ...p, replies: p.replies.map((r) => ({ ...r, accepted: r.id === replyId ? !r.accepted : false })) }));
                notify('Accepted answer চিহ্নিত হয়েছে');
            },

            com_report: (postId, replyId, reason, note) => {
                const rid = nextId('RPT');
                const s0 = getState();
                const limit = s0.cp_rules?.autoHide || 0;
                const openOnPost = s0.com_reports.filter((r) => r.postId === postId && !r.replyId && r.status === 'open').length + 1;
                const autoHide = !replyId && limit > 0 && openOnPost >= limit;
                setState((s) => ({
                    ...s,
                    com_reports: [{ id: rid, postId, replyId, reason, note, by: s.com_me, at: new Date().toISOString(), status: 'open' }, ...s.com_reports],
                    // Admin rule: N open reports → post leaves the feed until a moderator decides.
                    com_posts: autoHide ? s.com_posts.map((p) => (p.id === postId && p.status === 'live' ? { ...p, status: 'pending' } : p)) : s.com_posts,
                }));
                notify(autoHide ? `${openOnPost}টি রিপোর্ট — পোস্টটি সাময়িক লুকানো হয়েছে, মডারেটর দেখবেন` : 'রিপোর্ট পাঠানো হয়েছে — মডারেটর দেখবেন');
            },

            /**
             * Moderator decision on a report. action: keep | remove | warn | dismiss.
             * remove → post hidden + strike; warn → strike only; keep → post goes live (held posts) / stays.
             * correction → "Medical correction" note shown on the post.
             */
            com_moderate: (reportId, action, { note, correction } = {}) => {
                setState((s) => {
                    const rep = s.com_reports.find((r) => r.id === reportId);
                    if (!rep) return s;
                    const post = s.com_posts.find((p) => p.id === rep.postId);
                    const target = rep.replyId ? post?.replies.find((r) => r.id === rep.replyId)?.author : rep.author || post?.author;
                    let com_rep = s.com_rep;
                    if ((action === 'remove' || action === 'warn') && target) com_rep = addStrike(s, target, note || rep.reason);
                    const com_posts = s.com_posts.map((p) => {
                        if (p.id !== rep.postId) return p;
                        let q = { ...p };
                        if (correction) q.correction = { text: correction, by: 'Moderator', at: new Date().toISOString() };
                        if (action === 'remove') {
                            if (rep.replyId) q.replies = q.replies.filter((r) => r.id !== rep.replyId);
                            else q.status = 'removed';
                        }
                        if (action === 'keep' && q.status === 'pending') q.status = 'live';
                        return q;
                    });
                    const status = { keep: 'kept', remove: 'removed', warn: 'warned', dismiss: 'dismissed' }[action];
                    // One decision closes every open report on the same post/reply.
                    const com_reports = s.com_reports.map((r) =>
                        r.id === reportId || (r.status === 'open' && r.postId === rep.postId && r.replyId === rep.replyId) ? { ...r, status, note: note || r.note, resolvedAt: new Date().toISOString(), author: target } : r,
                    );
                    return { ...s, com_posts, com_rep, com_reports };
                });
                notify({ keep: 'পোস্ট রাখা হয়েছে', remove: 'সরানো হয়েছে + Strike', warn: 'সতর্ক করা হয়েছে + Strike', dismiss: 'রিপোর্ট খারিজ' }[action]);
            },

            /** Clear strikes (appeal accepted). */
            com_clearStrikes: (key) => {
                setState((s) => ({ ...s, com_rep: { ...s.com_rep, [key]: { ...(s.com_rep[key] || {}), strikes: 0 } } }));
                notify('Strike মুছে ফেলা হয়েছে (আপিল মানা হলো)');
            },

            com_deletePost: (postId) => {
                setState((s) => ({ ...s, com_posts: s.com_posts.map((p) => (p.id === postId ? { ...p, status: 'removed', removedBy: 'author' } : p)) }));
                notify('পোস্ট মুছে ফেলা হয়েছে');
            },

            /** Facebook Page sync on/off (Community stays the master record). Demo: webhook brings a few comments. */
            com_fbToggle: (postId) => {
                const s0 = getState();
                const p0 = s0.com_posts.find((p) => p.id === postId);
                if (!p0) return;
                if (!s0.com_fbPages?.[p0.author]) return notify('এই অ্যাকাউন্টে কোনো Facebook Page কানেক্ট নেই (Settings → Social Channels)', 'error');
                if (p0.status !== 'live') return notify('যাচাই না হওয়া পোস্ট Facebook-এ যায় না', 'error');
                const on = !p0.fb?.on;
                mapPost(postId, (p) => ({
                    ...p,
                    fb: on
                        ? {
                              on: true, status: 'published', externalId: p.fb?.externalId || `fb_${Date.now()}`, reactions: (p.fb?.reactions || 0) + 12,
                              comments: p.fb?.comments?.length ? p.fb.comments : [
                                  { id: nextId('FC'), name: 'Rubel Hossain', body: 'ধন্যবাদ, খুব কাজের তথ্য।', at: new Date().toISOString() },
                                  { id: nextId('FC'), name: 'Nasima Khatun', body: 'এটা কি সব বয়সের জন্য?', at: new Date().toISOString() },
                              ],
                          }
                        : { ...p.fb, on: false, status: 'unpublished' },
                }));
                notify(on ? 'Facebook Page-এ প্রকাশিত — কমেন্ট Webhook দিয়ে এখানে আসবে' : 'Facebook থেকে সরানো হয়েছে — Community-তে পোস্ট থাকছে');
            },

            com_joinGroup: (groupId) => {
                const key = me();
                const g = getState().com_groups.find((x) => x.id === groupId);
                const joined = g?.memberKeys.includes(key);
                setState((s) => ({ ...s, com_groups: s.com_groups.map((x) => (x.id === groupId ? { ...x, memberKeys: toggleIn(x.memberKeys, key) } : x)) }));
                notify(joined ? `${g.name} থেকে বের হয়েছেন` : `${g.name}-এ যোগ দিয়েছেন`);
            },

            /** Recommend a doctor / pharmacy / hospital (one per person per target; tap again to withdraw). */
            com_recommend: (target, { text = '', area } = {}) => {
                const key = me();
                const s0 = getState();
                const existing = s0.com_recs.find((r) => r.target === target && r.by === key);
                if (target === key) return notify('নিজেকে recommend করা যায় না', 'error');
                if (existing) {
                    setState((s) => ({ ...s, com_recs: s.com_recs.filter((r) => r.id !== existing.id) }));
                    return notify('Recommendation তুলে নেওয়া হয়েছে');
                }
                setState((s) => ({ ...s, com_recs: [{ id: nextId('REC'), target, by: key, area: area || 'Mirpur 10', text, at: new Date().toISOString() }, ...s.com_recs] }));
                notify(levelOf(key, s0) >= 2 ? 'Recommendation যোগ হয়েছে' : 'সেভ হয়েছে — পরিচয় যাচাই হলে সবার কাছে গোনা হবে ("আমি" → যাচাই)');
            },

            com_bloodRequest: (req) => {
                const id = nextId('BL');
                setState((s) => ({ ...s, com_blood: [{ id, at: new Date().toISOString(), status: 'open', offers: [], author: s.com_me, ...req }, ...s.com_blood] }));
                notify('রক্তের অনুরোধ প্রকাশিত — মিলে যাওয়া ডোনারদের SMS/Push পাঠানো হয়েছে');
                return id;
            },
            com_bloodOffer: (id) => {
                const key = me();
                const b = getState().com_blood.find((x) => x.id === id);
                if (b?.author === key) return notify('নিজের অনুরোধে দান অফার করা যায় না', 'error');
                const already = b?.offers.some((o) => o.key === key);
                setState((s) => ({
                    ...s,
                    com_blood: s.com_blood.map((x) => (x.id === id ? { ...x, offers: already ? x.offers.filter((o) => o.key !== key) : [...x.offers, { key, at: new Date().toISOString() }] } : x)),
                }));
                notify(already ? 'অফার তুলে নেওয়া হয়েছে' : 'ধন্যবাদ! অনুরোধকারী আপনার নম্বর পাবেন (শুধু তিনি)');
            },
            /**
             * Close a request. `donor` (optional, on 'fulfilled') = the donor's community key or donor id who gave —
             * their lastDonated becomes today, so the 90-day rule stops asking them for a while.
             */
            com_bloodStatus: (id, status, donor) => {
                const isDonor = (d) => donor && (d.key === donor || d.id === donor);
                const gave = status === 'fulfilled' && donor;
                setState((s) => ({
                    ...s,
                    com_blood: s.com_blood.map((x) => (x.id === id ? { ...x, status, ...(gave ? { givenBy: donor } : {}) } : x)),
                    ...(gave ? { com_donors: s.com_donors.map((d) => (isDonor(d) ? { ...d, lastDonated: dayIso(0) } : d)) } : {}),
                }));
                notify(status === 'fulfilled' ? 'রক্ত পাওয়া গেছে — অনুরোধ বন্ধ' : 'অনুরোধ বাতিল');
            },
            /** The donor says "আজ রক্ত দিলাম" — lastDonated = today for the current identity (90 days before the next ask). */
            com_donatedToday: () => {
                const key = me();
                if (!getState().com_donors.some((d) => d.key === key)) return notify('আগে ডোনার হিসেবে নাম লিখুন', 'error');
                setState((s) => ({ ...s, com_donors: s.com_donors.map((d) => (d.key === key ? { ...d, lastDonated: dayIso(0) } : d)) }));
                notify('ধন্যবাদ! ৯০ দিন পর আবার অনুরোধ পাবেন', 'success');
            },
            /** Register / update the current identity as a donor. */
            com_setDonor: ({ group, area, available, name }) => {
                const key = me();
                setState((s) => {
                    const ex = s.com_donors.find((d) => d.key === key);
                    const row = { ...(ex || { id: nextId('DN'), key, lastDonated: null }), name, group, area, available };
                    return { ...s, com_donors: ex ? s.com_donors.map((d) => (d.key === key ? row : d)) : [row, ...s.com_donors] };
                });
                notify('ডোনার প্রোফাইল সেভ হয়েছে — নম্বর কখনো পাবলিক হয় না');
            },

            com_submitAlert: (alert, silent) => {
                const id = nextId('AL');
                setState((s) => ({ ...s, com_alerts: [{ id, at: now(), status: 'pending', by: s.com_me, ...alert }, ...s.com_alerts] }));
                if (!silent) notify('Alert জমা হয়েছে — মডারেটর যাচাই করে প্রকাশ করবেন');
                return id;
            },
            com_reviewAlert: (id, status) => {
                setState((s) => ({ ...s, com_alerts: s.com_alerts.map((a) => (a.id === id ? { ...a, status, reviewedBy: 'Nadia Islam (Moderator)', reviewedAt: new Date().toISOString() } : a)) }));
                notify(status === 'approved' ? 'Alert প্রকাশিত — এলাকার সদস্যরা নোটিফিকেশন পাবেন' : 'Alert বাতিল');
            },

            com_eventGo: (id) => {
                const key = me();
                const ev = getState().com_events.find((e) => e.id === id);
                const going = ev?.going.includes(key);
                if (!going && ev && ev.going.length >= ev.seats) return notify('সিট পূর্ণ', 'error');
                setState((s) => ({ ...s, com_events: s.com_events.map((e) => (e.id === id ? { ...e, going: toggleIn(e.going, key) } : e)) }));
                notify(going ? 'নাম তুলে নেওয়া হয়েছে' : 'নাম লেখা হয়েছে — আগের দিন SMS রিমাইন্ডার যাবে');
            },
            com_addEvent: (ev) => {
                setState((s) => ({ ...s, com_events: [...s.com_events, { id: nextId('EV'), going: [], free: true, orgKey: s.com_me, ...ev }] }));
                notify('ইভেন্ট প্রকাশিত');
            },

            com_articleHelpful: (id) => {
                const key = me();
                const was = getState().com_articles.find((a) => a.id === id)?.helpful.includes(key);
                setState((s) => ({ ...s, com_articles: s.com_articles.map((a) => (a.id === id ? { ...a, helpful: toggleIn(a.helpful, key) } : a)) }));
                notify(was ? 'Helpful তুলে নেওয়া হয়েছে' : 'ধন্যবাদ — লেখাটি Helpful');
            },

            /* ---------- v4: polls, journeys, follow, answer updates, privacy, fake-medicine status ---------- */

            /** One vote per member; a vote cannot be changed (keeps results honest). */
            com_vote: (postId, optionId) => {
                const key = me();
                const p0 = getState().com_posts.find((p) => p.id === postId);
                if (!p0?.poll) return;
                if (new Date(p0.poll.endsAt) < new Date()) return notify('ভোট শেষ হয়ে গেছে', 'error');
                if (p0.poll.options.some((o) => o.votes.includes(key))) return notify('আপনি আগেই ভোট দিয়েছেন', 'error');
                mapPost(postId, (p) => ({ ...p, poll: { ...p.poll, options: p.poll.options.map((o) => (o.id === optionId ? { ...o, votes: [...o.votes, key] } : o)) } }));
                notify('ভোট দেওয়া হয়েছে — ফলাফল দেখুন');
            },

            /** Author adds a later step to a Health Journey ("৬ মাস পর…"). */
            com_journeyUpdate: (postId, text) => {
                const p0 = getState().com_posts.find((p) => p.id === postId);
                if (!p0 || p0.author !== me()) return notify('শুধু লেখক আপডেট যোগ করতে পারেন', 'error');
                const row = { id: nextId('JU'), at: now(), text };
                const notes = notesFor(postId, `"${p0.title}" — লেখক নতুন আপডেট দিয়েছেন`, me());
                setState((s) => ({
                    ...s,
                    com_posts: s.com_posts.map((p) => (p.id === postId ? { ...p, journey: { ...(p.journey || { steps: [] }), updates: [...(p.journey?.updates || []), row] } } : p)),
                    com_notes: notes.length ? [...notes, ...(s.com_notes || [])] : s.com_notes,
                }));
                notify('আপডেট যোগ হয়েছে — যারা ফলো করছেন তারা জানবেন');
            },

            /** Answer author edits their answer; old text kept in history, "আপডেট করা হয়েছে" shown. */
            com_updateReply: (postId, replyId, body) => {
                const key = me();
                const p0 = getState().com_posts.find((p) => p.id === postId);
                const r0 = p0?.replies.find((r) => r.id === replyId);
                if (!r0 || r0.author !== key) return notify('শুধু উত্তরদাতা আপডেট করতে পারেন', 'error');
                const flags = aiScreen(body, key, getState());
                if (flags.some((f) => f.hold)) return notify('এই লেখা মডারেটর যাচাই ছাড়া রাখা যাবে না', 'error');
                const at = now();
                const notes = notesFor(postId, `"${p0.title}" — একটি উত্তর আপডেট হয়েছে`, key, [p0.author]);
                setState((s) => ({
                    ...s,
                    com_posts: s.com_posts.map((p) => (p.id !== postId ? p : {
                        ...p,
                        replies: p.replies.map((r) => (r.id === replyId ? { ...r, body, flags, updatedAt: at, history: [...(r.history || []), { body: r.body, at: r.updatedAt || r.at }] } : r)),
                    })),
                    com_notes: notes.length ? [...notes, ...(s.com_notes || [])] : s.com_notes,
                }));
                notify('উত্তর আপডেট হয়েছে');
            },

            /** Follow-up question under an answer (or the answerer's reply to it). */
            com_followUp: (postId, replyId, body) => {
                const key = me();
                if (suspended(key)) return notify(`${STRIKE_LIMIT}টি Strike — লেখা সাময়িক বন্ধ`, 'error');
                const flags = aiScreen(body, key, getState());
                if (flags.some((f) => f.hold)) return notify('এই লেখা মডারেটরের যাচাই ছাড়া যাবে না', 'error');
                const p0 = getState().com_posts.find((p) => p.id === postId);
                const r0 = p0?.replies.find((r) => r.id === replyId);
                if (!r0) return;
                const row = { id: nextId('FU'), author: key, body, at: now() };
                const notes = notesFor(postId, `"${p0.title}" — উত্তরের নিচে নতুন প্রশ্ন/জবাব`, key, [r0.author, p0.author]);
                setState((s) => ({
                    ...s,
                    com_posts: s.com_posts.map((p) => (p.id !== postId ? p : { ...p, replies: p.replies.map((r) => (r.id === replyId ? { ...r, followUps: [...(r.followUps || []), row] } : r)) })),
                    com_notes: notes.length ? [...notes, ...(s.com_notes || [])] : s.com_notes,
                }));
                notify(r0.author === key ? 'জবাব দেওয়া হয়েছে' : 'প্রশ্ন পাঠানো হয়েছে — উত্তরদাতা জানবেন');
            },

            /** Follow / unfollow. kind: 'posts' | 'people' | 'topics'. */
            com_follow: (kind, value) => {
                const key = me();
                if (kind === 'people' && value === key) return notify('নিজেকে ফলো করা যায় না', 'error');
                const on = !followsOf(getState(), key)[kind].includes(value);
                setState((s) => {
                    const f = followsOf(s, key);
                    return { ...s, com_follows: { ...(s.com_follows || {}), [key]: { ...f, [kind]: toggleIn(f[kind], value) } } };
                });
                notify(on
                    ? { posts: 'ফলো করছেন — নতুন উত্তর এলে জানানো হবে', people: 'ফলো করছেন — তার নতুন পোস্ট "ফলো" ট্যাবে দেখবেন', topics: `"${value}" বিষয় ফলো করছেন` }[kind]
                    : 'আনফলো করা হয়েছে');
            },

            com_readNotes: () => {
                const key = me();
                if (!(getState().com_notes || []).some((n) => n.to === key && !n.read)) return;
                setState((s) => ({ ...s, com_notes: (s.com_notes || []).map((n) => (n.to === key ? { ...n, read: true } : n)) }));
            },

            /** Privacy: show: 'name' | 'area' | 'anon'. */
            com_setPrivacy: (patch) => {
                const key = me();
                setState((s) => ({ ...s, com_privacy: { ...(s.com_privacy || {}), [key]: { show: 'name', ...(s.com_privacy?.[key] || {}), ...patch } } }));
                notify('গোপনীয়তা সেটিং সেভ হয়েছে');
            },

            /**
             * Moderator verdict on a fake-medicine report: 'checking' | 'confirmed' | 'wrong'.
             * confirmed → pharmacy name becomes public on the report; { alert: true } also queues an area alert.
             * Applies to every report of the same medicine + batch.
             */
            com_fakeStatus: (postId, status, { alert } = {}) => {
                const s0 = getState();
                const p0 = s0.com_posts.find((p) => p.id === postId);
                if (!p0?.fake) return;
                const k = fakeKey(p0.fake);
                setState((s) => ({
                    ...s,
                    com_posts: s.com_posts.map((p) => (p.type === 'fake_med' && fakeKey(p.fake) === k ? { ...p, fake: { ...p.fake, status, reviewedAt: now() } } : p)),
                }));
                if (alert && status === 'confirmed' && !(s0.com_alerts || []).some((a) => a.fakeKey === k && a.status !== 'rejected')) {
                    acts.com_submitAlert({
                        fakeKey: k, area: p0.fake.phArea || p0.area, level: 'high', by: 'system', postIds: [postId],
                        title: `${p0.fake.medicine} (Batch ${p0.fake.batch}) — নকল/ভেজাল নিশ্চিত`,
                        body: `${p0.fake.phArea || p0.area}-এ এই ব্যাচ কিনবেন না। কেনা থাকলে ব্যবহার বন্ধ করে ফার্মেসিতে ফেরত দিন।`,
                        source: 'মডারেটর যাচাই',
                    }, true);
                }
                notify({ confirmed: 'নিশ্চিত — দোকানের নাম এখন রিপোর্টে দেখাবে', wrong: 'ভুল রিপোর্ট — বাদ দেওয়া হলো', checking: 'যাচাই চলছে' }[status]);
            },
        };
        return acts;
    },
};
