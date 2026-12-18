// Health Community helpers: who is who (from the owning modules), post types, trust, live medicine availability.
// Nothing here copies doctor / pharmacy / patient records — everything is resolved from shared store data by key.

import {
    HelpCircle, Stethoscope, Store, Pill, MessagesSquare, HeartHandshake, Hospital, Megaphone, BadgeCheck, BarChart3, Route, LifeBuoy, ShieldAlert,
} from 'lucide-react';
import { packText, unitBase } from '../../lib/format';
import { PAGE_KIND } from '../../lib/account';

export const C = '/community';

/** Post types (chat 16 table). tone = Tailwind palette name used for the type rail / chip. */
export const POST_TYPES = [
    { id: 'question', bn: 'প্রশ্ন', hint: 'কিছু জানতে চান', icon: HelpCircle, tone: 'sky' },
    { id: 'doctor_rec', bn: 'ডাক্তারের সুপারিশ', hint: 'ভালো ডাক্তারের কথা জানান', icon: Stethoscope, tone: 'violet' },
    { id: 'pharmacy_rec', bn: 'ফার্মেসির সুপারিশ', hint: 'ভালো ফার্মেসির কথা জানান', icon: Store, tone: 'emerald' },
    { id: 'med_avail', bn: 'ওষুধ কোথায় পাব', hint: 'স্টক সাথে সাথে দেখাবে', icon: Pill, tone: 'teal' },
    { id: 'med_discussion', bn: 'ওষুধ নিয়ে আলোচনা', hint: 'ওষুধ সম্পর্কে জানুন', icon: MessagesSquare, tone: 'indigo' },
    { id: 'experience', bn: 'রোগের অভিজ্ঞতা', hint: 'নিজের অভিজ্ঞতা শেয়ার', icon: HeartHandshake, tone: 'rose' },
    { id: 'hospital_review', bn: 'হাসপাতাল রিভিউ', hint: 'হাসপাতাল/ক্লিনিকের সেবা', icon: Hospital, tone: 'orange' },
    { id: 'awareness', bn: 'স্বাস্থ্য সচেতনতা', hint: 'সবার জানা দরকার', icon: Megaphone, tone: 'amber' },
    { id: 'doctor_answer', bn: 'ডাক্তারের পরামর্শ', hint: 'শুধু Verified ডাক্তার', icon: BadgeCheck, tone: 'brand', doctorOnly: true },
    { id: 'poll', bn: 'ভোট / জরিপ', hint: 'সবার মত জানুন', icon: BarChart3, tone: 'fuchsia' },
    { id: 'journey', bn: 'চিকিৎসার যাত্রা', hint: 'ধাপে ধাপে অভিজ্ঞতা', icon: Route, tone: 'cyan' },
    { id: 'need_support', bn: 'সাহায্য দরকার', hint: 'মানসিক / আর্থিক / পরামর্শ', icon: LifeBuoy, tone: 'pink' },
    { id: 'fake_med', bn: 'নকল ওষুধ রিপোর্ট', hint: 'ভেজাল/নকল সন্দেহ জানান', icon: ShieldAlert, tone: 'red' },
];

/** Types where "নাম গোপন রাখুন" is offered (admin can still see who). need_support starts anonymous. */
export const ANON_TYPES = ['question', 'experience', 'journey', 'need_support'];

/** Health Journey — fixed 5 steps. */
export const JOURNEY_STEPS = [
    { k: 'start', bn: 'শুরুর সমস্যা', hint: 'কী লক্ষণ ছিল, কতদিন' },
    { k: 'doctor', bn: 'কোন ডাক্তার দেখালেন', hint: 'কোন বিশেষজ্ঞ, কীভাবে খুঁজে পেলেন' },
    { k: 'treatment', bn: 'চিকিৎসার অভিজ্ঞতা', hint: 'টেস্ট, ওষুধ, খরচ, কষ্ট' },
    { k: 'after', bn: 'পরে কী বদলাল', hint: 'এখন কেমন আছেন' },
    { k: 'advice', bn: 'অন্যদের জন্য পরামর্শ', hint: 'যা জানলে আপনার সুবিধা হতো' },
];

export const SUPPORT_KINDS = [
    { id: 'mental', bn: 'মানসিক', emoji: '🌿', hint: 'মন খারাপ, দুশ্চিন্তা, একা লাগা' },
    { id: 'financial', bn: 'আর্থিক', emoji: '🤲', hint: 'চিকিৎসার খরচ, সরকারি/ফাউন্ডেশনের সাহায্য' },
    { id: 'advice', bn: 'পরামর্শ', emoji: '🧭', hint: 'কোথায় যাব, কী করব বুঝছি না' },
];
export const supportOf = (id) => SUPPORT_KINDS.find((s) => s.id === id) || SUPPORT_KINDS[2];

/** Helplines shown on "সাহায্য দরকার" posts. Numbers marked demo where not verified. */
export const HELPLINES = {
    all: [
        { label: 'জরুরি সেবা', number: '999', note: 'পুলিশ, অ্যাম্বুলেন্স, ফায়ার — বিনা খরচে' },
        { label: 'স্বাস্থ্য বাতায়ন', number: '16263', note: '২৪ ঘণ্টা ডাক্তারের পরামর্শ' },
    ],
    mental: [{ label: 'মানসিক সহায়তা হেল্পলাইন', number: '09612-119911', note: 'নাম না বলেও কথা বলা যায় (ডেমো নম্বর)' }],
    financial: [{ label: 'সরকারি তথ্য সেবা', number: '333', note: 'হাসপাতালের সমাজসেবা অফিস ও সাহায্যের খোঁজ' }],
    advice: [],
};

export const FAKE_PROBLEMS = ['মোড়ক/লেখা আলাদা', 'মেয়াদ বদলানো', 'ওষুধে কাজ হচ্ছে না', 'রং/স্বাদ/গন্ধ আলাদা', 'দাম অস্বাভাবিক কম', 'অন্য কিছু'];
export const FAKE_STATUS = {
    checking: { bn: 'যাচাই হচ্ছে', tone: 'amber' },
    confirmed: { bn: 'নিশ্চিত — নকল/ভেজাল', tone: 'red' },
    wrong: { bn: 'ভুল রিপোর্ট', tone: 'slate' },
};

export const NEED_BY = [
    { id: 'today', bn: 'আজই' },
    { id: '24h', bn: '২৪ ঘণ্টায়' },
    { id: '3d', bn: '৩ দিনে' },
];
export const needByBn = (id) => NEED_BY.find((n) => n.id === id)?.bn;

/** Hide doses in public text: "50 mcg", "৫০০ এমজি", "২টা ট্যাবলেট" → "•••". */
export const hideDose = (text = '') =>
    String(text).replace(/[\d০-৯][\d০-৯.]*\s*(mg|mcg|ml|iu|এমজি|মিগ্রা|মিলি|টা ট্যাবলেট|টি ট্যাবলেট|ফোঁটা|চামচ|ইউনিট)/gi, '•••');

/** Sample text for the voice-to-text demo. */
export const VOICE_SAMPLE = {
    question: 'আমার মায়ের কয়েকদিন ধরে হাঁটুতে ব্যথা, সিঁড়ি দিয়ে উঠতে কষ্ট হয়। মিরপুরে কোন ডাক্তার দেখালে ভালো হবে?',
    need_support: 'কয়েকদিন ধরে খুব দুশ্চিন্তা হচ্ছে, রাতে ঘুম আসে না। কার সাথে কথা বলব বুঝতে পারছি না।',
    default: 'গত সপ্তাহে বাবাকে নিয়ে হাসপাতালে গিয়েছিলাম। ডাক্তার খুব যত্ন নিয়ে দেখেছেন, টেস্টের রিপোর্ট একদিনেই পেয়েছি।',
};

/* ---------- follow · privacy ---------- */

export const followsOf = (key, st) => ({ posts: [], people: [], topics: [], ...(st.com_follows?.[key] || {}) });
export const privacyOf = (key, st) => ({ show: 'name', ...(st.com_privacy?.[key] || {}) });

/** Posts from people / topics / posts I follow, plus groups I joined. */
export function isFollowed(p, key, st) {
    const f = followsOf(key, st);
    return f.posts.includes(p.id) || (!p.anon && f.people.includes(p.author)) || (p.tags || []).some((t) => f.topics.includes(t)) ||
        (st.com_groups || []).some((g) => g.id === p.groupId && g.memberKeys.includes(key));
}

/** Trending = Helpful + replies (+ votes) in the last 7 days. */
export function trendScore(p) {
    if (Date.now() - new Date(p.at) > 7 * 864e5) return 0;
    const votes = p.poll ? p.poll.options.reduce((a, o) => a + o.votes.length, 0) : 0;
    return p.helpful.length * 2 + p.replies.length * 3 + (p.recommend?.length || 0) + Math.round(votes / 2);
}

/* ---------- contribution (Me → অবদান) ---------- */

export function contributions(key, st) {
    const live = (st.com_posts || []).filter((p) => p.status === 'live');
    const myReplies = live.flatMap((p) => p.replies.filter((r) => r.author === key));
    return {
        helpfulAnswers: myReplies.filter((r) => r.helpful.length > 0 || r.accepted).length,
        recommends: (st.com_recs || []).filter((r) => r.by === key).length + live.filter((p) => p.recommend?.includes(key)).length,
        correctReports: (st.com_reports || []).filter((r) => r.by === key && ['removed', 'warned'].includes(r.status)).length +
            live.filter((p) => p.type === 'fake_med' && p.author === key && p.fake?.status === 'confirmed').length,
        bloodHelp: (st.com_blood || []).filter((b) => b.offers.some((o) => o.key === key)).length,
        votes: live.filter((p) => p.poll?.options.some((o) => o.votes.includes(key))).length,
    };
}
export const typeOf = (id) => POST_TYPES.find((t) => t.id === id) || POST_TYPES[0];

/** Static class maps (Tailwind needs literal class names). */
export const TONE = {
    sky: { chip: 'bg-sky-50 text-sky-700', rail: 'bg-sky-400', icon: 'bg-sky-100 text-sky-700' },
    violet: { chip: 'bg-violet-50 text-violet-700', rail: 'bg-violet-400', icon: 'bg-violet-100 text-violet-700' },
    emerald: { chip: 'bg-emerald-50 text-emerald-700', rail: 'bg-emerald-400', icon: 'bg-emerald-100 text-emerald-700' },
    teal: { chip: 'bg-teal-50 text-teal-700', rail: 'bg-teal-400', icon: 'bg-teal-100 text-teal-700' },
    indigo: { chip: 'bg-indigo-50 text-indigo-700', rail: 'bg-indigo-400', icon: 'bg-indigo-100 text-indigo-700' },
    rose: { chip: 'bg-rose-50 text-rose-700', rail: 'bg-rose-400', icon: 'bg-rose-100 text-rose-700' },
    orange: { chip: 'bg-orange-50 text-orange-700', rail: 'bg-orange-400', icon: 'bg-orange-100 text-orange-700' },
    amber: { chip: 'bg-amber-50 text-amber-800', rail: 'bg-amber-400', icon: 'bg-amber-100 text-amber-800' },
    brand: { chip: 'bg-brand-50 text-brand-800', rail: 'bg-brand-500', icon: 'bg-brand-100 text-brand-800' },
    fuchsia: { chip: 'bg-fuchsia-50 text-fuchsia-700', rail: 'bg-fuchsia-400', icon: 'bg-fuchsia-100 text-fuchsia-700' },
    cyan: { chip: 'bg-cyan-50 text-cyan-800', rail: 'bg-cyan-400', icon: 'bg-cyan-100 text-cyan-800' },
    pink: { chip: 'bg-pink-50 text-pink-700', rail: 'bg-pink-400', icon: 'bg-pink-100 text-pink-700' },
    red: { chip: 'bg-red-50 text-red-700', rail: 'bg-red-500', icon: 'bg-red-100 text-red-700' },
};

/** Feed filter chips. */
export const FEED_FILTERS = [
    { value: 'all', label: 'সব' },
    { value: 'question', label: 'প্রশ্ন', types: ['question'] },
    { value: 'doctor', label: 'ডাক্তার', types: ['doctor_rec', 'doctor_answer'] },
    { value: 'medicine', label: 'ওষুধ', types: ['med_avail', 'med_discussion'] },
    { value: 'pharmacy', label: 'ফার্মেসি', types: ['pharmacy_rec'] },
    { value: 'experience', label: 'অভিজ্ঞতা', types: ['experience', 'journey'] },
    { value: 'poll', label: 'ভোট', types: ['poll'] },
    { value: 'support', label: 'সাহায্য', types: ['need_support'] },
    { value: 'hospital', label: 'হাসপাতাল', types: ['hospital_review'] },
    { value: 'awareness', label: 'সচেতনতা', types: ['awareness'] },
    { value: 'safety', label: 'নকল ওষুধ', types: ['fake_med'] },
];

/** Feed tabs (decision: Explore/Trending is a feed tab, not a menu). */
export const FEED_TABS = [
    { value: 'foryou', label: 'আপনার জন্য' },
    { value: 'following', label: 'ফলো' },
    { value: 'near', label: 'আমার এলাকা' },
    { value: 'trending', label: 'ট্রেন্ডিং' },
    { value: 'new', label: 'নতুন' },
];

export const AREAS = ['Mirpur 10', 'Mirpur 1', 'Mirpur 2', 'Mirpur 11', 'Pallabi', 'Kazipara', 'Kallyanpur', 'Dhaka', 'Mithapukur, Rangpur', 'Rangpur', 'Chattogram'];

/** Area of patients in this demo (patient records hold no address). */
const PATIENT_AREA = { pt1: 'Mirpur 10', pt2: 'Mirpur 2', pt3: 'Mirpur 10', pt4: 'Mirpur 10', pt5: 'Mirpur 10', pt6: 'Pallabi' };

/** Identities the demo can act as. Real app: the logged-in account. */
export const IDENTITIES = [
    { key: 'pt:pt3', group: 'রোগী / সাধারণ সদস্য', back: '/patient' },
    { key: 'pt:pt1', group: 'রোগী / সাধারণ সদস্য', back: '/patient' },
    { key: 'u:u5', group: 'রোগী / সাধারণ সদস্য', back: '/' }, // new member: phone-only (level 1) — shows the limits
    { key: 'doc:d1', group: 'ডাক্তার', back: '/doctor' },
    { key: 'doc:d2', group: 'ডাক্তার', back: '/doctor' },
    { key: 'doc:d3', group: 'ডাক্তার', back: '/doctor' },
    { key: 'doc:p1', group: 'ডাক্তার', back: '/doctor' },
    { key: 'ph:shifa', group: 'ফার্মেসি', back: '/pharmacy' },
    { key: 'ph:lazz', group: 'ফার্মেসি', back: '/pharmacy' },
    { key: 'sup:rahman', group: 'সাপ্লায়ার / পার্টনার', back: '/supplier' },
    { key: 'par:mizan', group: 'সাপ্লায়ার / পার্টনার', back: '/partner' },
];

/** ?as= value coming from a portal menu → identity key. */
export function identityFromParam(as, st) {
    if (!as) return null;
    if (as.includes(':')) return as;
    return { pt: 'pt:pt3', patient: 'pt:pt3', doc: `doc:${st.doc_current || 'd1'}`, doctor: `doc:${st.doc_current || 'd1'}`, ph: 'ph:shifa', pharmacy: 'ph:shifa', sup: 'sup:rahman', par: 'par:mizan' }[as] || null;
}

/**
 * Resolve an author key to a public profile.
 * badge: what to show next to the name; verified: identity checked by the platform.
 */
export function who(key, st) {
    const [kind, id] = String(key || '').split(':');
    if (kind === 'pt') {
        const p = st.patients.find((x) => x.id === id);
        return { key, kind: 'patient', name: p?.name || 'রোগী', area: PATIENT_AREA[id] || 'Dhaka', badge: 'রোগী', verified: false, initial: p?.name?.[0] || 'র', tone: 'bg-rose-100 text-rose-700' };
    }
    if (kind === 'doc') {
        const d = st.doctors.find((x) => x.id === id);
        const provider = d?.type === 'provider';
        const ch = d?.chambers?.find((c) => c.name !== 'Online');
        return {
            key, kind: provider ? 'provider' : 'doctor', name: d?.name || 'ডাক্তার', area: ch ? (ch.address.includes('Rangpur') ? 'Mithapukur, Rangpur' : ch.address.split(',')[0]) : 'Online',
            sub: provider ? 'পল্লী চিকিৎসক' : `${d?.specialty} · ${d?.degrees}`, badge: provider ? 'Healthcare Provider' : 'Verified Doctor', verified: !!d?.verified, doctor: d,
            initial: (d?.name || 'D').replace(/^(Dr\.|Md\.)\s*/, '')[0], tone: 'bg-brand-100 text-brand-800',
        };
    }
    if (kind === 'ph') {
        const ph = st.networkPharmacies.find((x) => x.id === id);
        const verified = !!(ph?.live || ph?.connected);
        return { key, kind: 'pharmacy', name: ph?.name || 'ফার্মেসি', area: ph?.area || '', badge: verified ? 'Verified Pharmacy' : 'Pharmacy', verified, pharmacy: ph, initial: ph?.name?.[0] || 'F', tone: 'bg-emerald-100 text-emerald-800' };
    }
    if (kind === 'sup') return { key, kind: 'supplier', name: 'Rahman Medicine Distribution', area: 'Mirpur', badge: 'Verified Supplier', verified: true, initial: 'R', tone: 'bg-amber-100 text-amber-800' };
    if (kind === 'par') return { key, kind: 'partner', name: 'Mizanur Rahman', area: 'Rangpur', badge: 'Care Partner', verified: true, initial: 'M', tone: 'bg-sky-100 text-sky-800' };
    if (kind === 'u') {
        const u = (st.com_users || []).find((x) => x.id === id);
        return { key, kind: 'member', name: u?.name || 'সদস্য', area: u?.area || '', badge: 'সদস্য', verified: false, initial: u?.name?.[0] || 'স', tone: 'bg-violet-100 text-violet-700', user: u };
    }
    // A page made automatically when someone joined a portal (lib/account.js). Badge says "checking" until verified.
    if (kind === 'pg') {
        const pg = (st.com_pages || []).find((x) => x.id === id);
        const k = PAGE_KIND[pg?.kind] || { bn: 'পেজ', badge: 'পেজ', tone: 'bg-slate-100 text-slate-700' };
        return {
            key, kind: 'page', pageKind: pg?.kind, name: pg?.name || 'পেজ', area: pg?.area || '', sub: [pg?.sub, k.bn].filter(Boolean).join(' · '),
            badge: pg?.verified ? k.badge : `${k.bn} · যাচাই চলছে`, verified: !!pg?.verified, page: pg, initial: pg?.name?.replace(/^(ডা\.|Dr\.?)\s*/i, '')[0] || 'প', tone: k.tone,
        };
    }
    return { key, kind: 'system', name: 'সিস্টেম', area: '', badge: '', verified: false, initial: 'S', tone: 'bg-slate-100 text-slate-600' };
}

/** A visit that actually happened: finished, or seen and its time already passed (a future booking is not a visit). */
export const visitHappened = (a) => a.status === 'done' || a.status === 'completed' || (['in', 'confirmed'].includes(a.status) && new Date(a.at) <= new Date());

/** Did this person really visit this doctor? (past appointment or a prescription — also via family). */
export function hasVisited(key, doctorId, st) {
    const [kind, id] = String(key).split(':');
    if (kind === 'pt') {
        const p = st.patients.find((x) => x.id === id);
        const ids = [id, ...(p?.family || [])];
        return (
            st.appointments.some((a) => ids.includes(a.patientId) && a.doctorId === doctorId && visitHappened(a)) ||
            (st.prescriptions || []).some((r) => ids.includes(r.patientId) && r.doctorId === doctorId && r.status !== 'draft')
        );
    }
    if (kind === 'u') return !!(st.com_users || []).find((u) => u.id === id)?.visits?.includes(doctorId);
    return false;
}

/* ---------- verification level (sign-up stays easy: phone + OTP only) ---------- */

/**
 * Ladder of checks. Level 1 is all a new member needs; every next step is optional and unlocks more.
 * base = starting trust score for that level (activity, account age and strikes move it from there).
 */
export const LEVELS = [
    { n: 1, id: 'phone', label: 'ফোন যাচাই', short: 'সদস্য', base: 30, how: 'মোবাইল নম্বরে OTP — রেজিস্ট্রেশনের সময়েই হয়ে যায়' },
    { n: 2, id: 'person', label: 'পরিচয় যাচাই', short: 'যাচাইকৃত সদস্য', base: 45, how: 'NID + সেলফি, অথবা নেটওয়ার্কের ডাক্তার/ফার্মেসিতে আসল সেবা নেওয়া' },
    { n: 3, id: 'pro', label: 'পেশাজীবী যাচাই', short: 'যাচাইকৃত পেশাজীবী', base: 60, how: 'BMDC / নার্সিং / ফার্মাসিস্ট রেজিস্ট্রেশন — অ্যাডমিন মিলিয়ে দেখেন' },
    { n: 4, id: 'org', label: 'প্রতিষ্ঠান যাচাই', short: 'যাচাইকৃত প্রতিষ্ঠান', base: 60, how: 'ড্রাগ লাইসেন্স / ট্রেড লাইসেন্স' },
];

/** Derived, never stored: comes from the owning module (BMDC, drug licence, real visits) or com_verify (NID). */
export function levelOf(key, st) {
    const [kind, id] = String(key || '').split(':');
    if (kind === 'doc') return st.doctors.find((x) => x.id === id)?.verified ? 3 : 1;
    if (kind === 'ph') {
        const ph = st.networkPharmacies.find((x) => x.id === id);
        return ph?.live || ph?.connected ? 4 : 1;
    }
    if (kind === 'sup') return 4;
    if (kind === 'par') return 2;
    if (st.com_verify?.[key]?.status === 'verified') return 2;
    if (kind === 'pt') {
        const seen = st.appointments.some((a) => a.patientId === id && visitHappened(a)) || (st.prescriptions || []).some((r) => r.patientId === id && r.status !== 'draft');
        return seen ? 2 : 1;
    }
    if (kind === 'u') return (st.com_users || []).find((u) => u.id === id)?.visits?.length ? 2 : 1;
    return 0;
}

/** How level 2 was reached — shown to the member, never the NID itself. */
export function levelVia(key, st) {
    if (st.com_verify?.[key]?.status === 'verified') return 'NID দিয়ে';
    return levelOf(key, st) === 2 && /^(pt|u):/.test(key) ? 'আসল সেবা নেওয়ার রেকর্ড দিয়ে' : '';
}

export const TRUST_BANDS = [
    { min: 70, id: 'trusted', label: 'বিশ্বস্ত', tone: 'green' },
    { min: 40, id: 'regular', label: 'নিয়মিত', tone: 'amber' },
    { min: 0, id: 'new', label: 'নতুন', tone: 'slate' },
];
export const trustBand = (trust) => TRUST_BANDS.find((b) => trust >= b.min);

/** Admin-controlled thresholds (Admin → Community → নিয়ম). */
export const trustRules = (st) => ({ dailyPosts: 3, dailyBelow: 40, linksFrom: 50, helperFrom: 80, ...(st.cp_rules?.trust || {}) });
export const LINK_RE = /(https?:\/\/|www\.|bit\.ly|\.com\b|\.xyz\b)/i;

/** Months since a member joined (organisations / patients without a date count as 12). */
function monthsSince(key, st) {
    const since = key.startsWith('u:') ? (st.com_users || []).find((u) => `u:${u.id}` === key)?.since : null;
    if (!since) return 12;
    return Math.max(0, Math.floor((Date.now() - new Date(since)) / (30 * 864e5)));
}

/** Recommendation intelligence for a target ('doc:d1' / 'ph:lazz' / 'hos:h1'). Count ≠ quality: shown separately from rating. */
export function recStats(target, st) {
    const all = (st.com_recs || []).filter((r) => r.target === target);
    // Only identity-checked people (level 2+) are counted — a fresh phone-only account can't inflate a doctor.
    const rows = all.filter((r) => levelOf(r.by, st) >= 2);
    const [kind, id] = target.split(':');
    const verified = kind === 'doc' ? rows.filter((r) => hasVisited(r.by, id, st)) : [];
    const byArea = {};
    for (const r of rows) byArea[r.area] = (byArea[r.area] || 0) + 1;
    const areas = Object.entries(byArea).sort((a, b) => b[1] - a[1]);
    // Recommend taps on posts that are about this target also count.
    const field = kind === 'doc' ? 'doctorId' : kind === 'ph' ? 'pharmacyId' : 'hospitalId';
    const postRecs = (st.com_posts || []).filter((p) => p.status === 'live' && p[field] === id).reduce((a, p) => a + p.recommend.length, 0);
    return { rows, total: rows.length, waiting: all.length - rows.length, verified: verified.length, areas, postRecs, mine: all.find((r) => r.by === st.com_me) };
}

/* ---------- reputation ---------- */

export function reputation(key, st) {
    const posts = (st.com_posts || []).filter((p) => p.status === 'live');
    const mine = posts.filter((p) => p.author === key);
    const replies = posts.flatMap((p) => p.replies.filter((r) => r.author === key).map((r) => ({ ...r, post: p })));
    const helpfulGot = mine.reduce((a, p) => a + p.helpful.length, 0) + replies.reduce((a, r) => a + r.helpful.length, 0);
    const accepted = replies.filter((r) => r.accepted).length;
    const recGot = mine.reduce((a, p) => a + p.recommend.length, 0);
    const docChecked = replies.filter((r) => r.docCheck?.verdict === 'ok').length;
    const checksGiven = posts.reduce((a, p) => a + p.replies.filter((r) => r.docCheck?.by === key).length, 0);
    const rep = st.com_rep?.[key] || {};
    const points = (rep.base || 0) + mine.length * 5 + replies.length * 3 + helpfulGot * 2 + accepted * 10 + recGot + docChecked * 5 + checksGiven * 2;
    const w = who(key, st);
    const strikes = rep.strikes || 0;
    const visits = (st.com_recs || []).filter((r) => r.by === key && r.target.startsWith('doc:') && hasVisited(key, r.target.slice(4), st)).length;
    const level = levelOf(key, st);
    const months = monthsSince(key, st);
    // trust = level base + activity (max 25) + account age (max 10) + real visit (5) − 15 per strike
    const parts = {
        base: LEVELS.find((l) => l.n === level)?.base ?? 20,
        activity: Math.min(25, Math.round(points / 12)),
        age: Math.min(10, Math.floor(months / 2)),
        visit: visits ? 5 : 0,
        strikes: -strikes * 15,
    };
    const trust = Math.max(0, Math.min(100, parts.base + parts.activity + parts.age + parts.visit + parts.strikes));
    const badges = [];
    if (w.kind === 'doctor' && replies.length + mine.filter((p) => ['doctor_answer', 'awareness'].includes(p.type)).length >= 2) badges.push({ id: 'educator', label: 'Community Educator', emoji: '🎓' });
    if (helpfulGot >= 10) badges.push({ id: 'helpful', label: 'Helpful Voice', emoji: '🤝' });
    if (accepted >= 1) badges.push({ id: 'answer', label: 'সেরা উত্তরদাতা', emoji: '✅' });
    if (visits >= 1) badges.push({ id: 'visit', label: 'Verified Visitor', emoji: '🩺' });
    if ((st.com_blood || []).some((b) => b.offers.some((o) => o.key === key))) badges.push({ id: 'blood', label: 'Blood Hero', emoji: '🩸' });
    if (mine.filter((p) => p.groupId?.startsWith('l_')).length >= 2) badges.push({ id: 'local', label: 'Local Guide', emoji: '📍' });
    if (docChecked >= 1) badges.push({ id: 'checked', label: 'ডাক্তার-যাচাইকৃত উত্তর', emoji: '🩺' });
    if (checksGiven >= 1) badges.push({ id: 'reviewer', label: 'উত্তর যাচাইকারী ডাক্তার', emoji: '🔍' });
    return {
        points, trust, band: trustBand(trust), level, parts, months, strikes, warnings: rep.warnings || [], badges,
        posts: mine.length, replies: replies.length, helpfulGot, accepted, docChecked, checksGiven,
    };
}

/** What this person can do now, and what unlocks the rest (shown on "আমি"). */
export function perksFor(key, st, r = reputation(key, st)) {
    const t = trustRules(st);
    const kind = who(key, st).kind;
    return [
        { id: 'basic', label: 'প্রশ্ন, উত্তর, Helpful ও ভোট', on: r.level >= 1, need: 'ফোন যাচাই' },
        { id: 'daily', label: 'দিনে যত খুশি পোস্ট', on: r.trust >= t.dailyBelow, need: `Trust ${bn(t.dailyBelow)}+ (এখন দিনে ${bn(t.dailyPosts)}টা)` },
        { id: 'links', label: 'পোস্ট বা উত্তরে লিংক', on: r.trust >= t.linksFrom, need: `Trust ${bn(t.linksFrom)}+ (এখন লিংক থাকলে যাচাই হয়)` },
        { id: 'recs', label: 'আপনার সুপারিশ সবার কাছে গোনা হয়', on: r.level >= 2, need: 'পরিচয় যাচাই' },
        { id: 'helper', label: 'কমিউনিটি সহায়ক হওয়ার আমন্ত্রণ', on: r.level >= 2 && r.trust >= t.helperFrom, need: `পরিচয় যাচাই + Trust ${bn(t.helperFrom)}+` },
        kind === 'doctor' && { id: 'seal', label: 'অন্যের উত্তরে ডাক্তারের সিল', on: r.level >= 3, need: 'BMDC যাচাই' },
    ].filter(Boolean);
}

/**
 * Answers waiting for a doctor's look — picked automatically so a busy doctor only taps ✓.
 * Non-doctor answers (members, pharmacies, rural providers) on health questions with no seal yet;
 * answers in the doctor's own field first, then the most-read (Helpful) ones.
 */
export function checkQueue(docKey, st, n = 3) {
    const d = who(docKey, st).doctor;
    const field = `${d?.specialty || ''}`.toLowerCase();
    const myTag = /child|pediatric|শিশু/.test(field) ? 'Child' : /gyn|women|স্ত্রী/.test(field) ? "Women's Health" : /psych|mental/.test(field) ? 'Mental Wellness' : '';
    return (st.com_posts || [])
        // Health-information answers only — "which doctor is good" threads are not for a doctor to judge (conflict of interest).
        .filter((p) => p.status === 'live' && ['question', 'med_discussion', 'experience'].includes(p.type) && !p.findDoctor && !(p.tags || []).includes('Doctor Recommendation'))
        .flatMap((p) => p.replies.filter((r) => r.source !== 'facebook' && !r.docCheck && r.author !== docKey && who(r.author, st).kind !== 'doctor').map((r) => ({ p, r })))
        .map((x) => ({ ...x, mine: myTag && (x.p.tags || []).includes(myTag) ? 1 : 0 }))
        .sort((a, b) => b.mine - a.mine || b.r.helpful.length - a.r.helpful.length)
        .slice(0, n);
}

/* ---------- leaderboard ---------- */

export const BOARD_KINDS = [
    { value: 'all', label: 'সবাই' },
    { value: 'member', label: 'সদস্য', kinds: ['patient', 'member'] },
    { value: 'doctor', label: 'ডাক্তার', kinds: ['doctor', 'provider'] },
    { value: 'org', label: 'ফার্মেসি ও অন্যান্য', kinds: ['pharmacy', 'supplier', 'partner'] },
];

/**
 * Contribution ranking for a window (days = 0 → all time, includes points earned before this demo).
 * Anonymous posts never count (a rank would reveal who wrote them). Suspended / banned people are left out.
 */
export function leaderboard(st, { days = 30, area = 'all', kind = 'all', limit = 3 } = {}) {
    const from = days ? Date.now() - days * 864e5 : 0;
    const inRange = (iso) => new Date(iso).getTime() >= from;
    const rows = {};
    const row = (k) => (rows[k] ||= { key: k, posts: 0, answers: 0, helpful: 0, accepted: 0, checked: 0, checks: 0 });
    for (const p of (st.com_posts || []).filter((x) => x.status === 'live')) {
        if (!p.anon && inRange(p.at)) {
            const r = row(p.author);
            r.posts++;
            r.helpful += p.helpful.length;
        }
        for (const x of p.replies) {
            if (x.source === 'facebook') continue;
            if (inRange(x.at) && !(p.anon && x.author === p.author)) {
                const r = row(x.author);
                r.answers++;
                r.helpful += x.helpful.length;
                if (x.accepted) r.accepted++;
                if (x.docCheck?.verdict === 'ok') r.checked++;
            }
            if (x.docCheck && inRange(x.docCheck.at)) row(x.docCheck.by).checks++;
        }
    }
    if (!days) for (const k of Object.keys(st.com_rep || {})) row(k);
    const want = BOARD_KINDS.find((b) => b.value === kind)?.kinds;
    const list = Object.values(rows)
        .map((r) => {
            const p = who(r.key, st);
            const rep = st.com_rep?.[r.key] || {};
            const score = r.posts * 5 + r.answers * 3 + r.helpful * 2 + r.accepted * 10 + r.checked * 5 + r.checks * 2 + (days ? 0 : rep.base || 0);
            return { ...r, p, score, out: (rep.strikes || 0) >= limit || !!st.cp_bans?.[r.key] };
        })
        .filter((r) => r.score > 0 && !r.out && r.p.kind !== 'system')
        .filter((r) => !want || want.includes(r.p.kind))
        .filter((r) => area === 'all' || (r.p.area || '').includes(area))
        .sort((a, b) => b.score - a.score || b.accepted - a.accepted);
    return list.map((r, i) => ({ ...r, rank: i + 1 }));
}

/* ---------- medicine availability (live answer) ---------- */

/**
 * Live availability of one medicine across the network, respecting each pharmacy's `sharing` choice.
 * Shifa (our own, `live`) reads real batches through stockOf. Returns { rows, hidden }.
 */
export function availability(medicineId, qty, unit, st, areaHint = '') {
    const med = st.medicineById(medicineId);
    if (!med) return { rows: [], hidden: 0, med };
    const need = unitBase(med, unit) * (qty || 1);
    const local = areaHint.includes('Rangpur') ? 'Rangpur' : 'Mirpur';
    let hidden = 0;
    const rows = [];
    for (const ph of st.networkPharmacies) {
        if (!ph.live && ph.sharing === 'none') {
            hidden++;
            continue;
        }
        const have = ph.live ? st.stockOf(medicineId) : ph.stock?.[medicineId] || 0;
        const stale = !ph.live && ph.syncedMinsAgo > 120;
        const status = stale ? 'unsure' : have >= need * 3 ? 'available' : have >= need ? 'limited' : 'out';
        const share = ph.live ? 'quantity' : ph.sharing;
        let label;
        if (status === 'unsure') label = 'নিশ্চিত নয় — ফোন করুন';
        else if (status === 'out') label = 'এখন নেই';
        else if (share === 'quantity') label = `${packText(have, med.pack)} আছে`;
        else if (share === 'approximate') label = status === 'available' ? 'যথেষ্ট আছে' : 'অল্প আছে';
        else label = 'আছে';
        rows.push({
            ph, have, need, status, label, stale, price: need * med.mrp, canReserve: (ph.live || ph.connected) && ph.open && (status === 'available' || status === 'limited'),
            near: ph.area.includes(local), synced: ph.live ? 'লাইভ' : `${ph.syncedMinsAgo} মিনিট আগে`,
        });
    }
    const rank = { available: 0, limited: 1, unsure: 2, out: 3 };
    rows.sort((a, b) => Number(b.near) - Number(a.near) || rank[a.status] - rank[b.status] || Number(b.ph.open) - Number(a.ph.open) || a.ph.distanceKm - b.ph.distanceKm);
    return { rows, hidden, med, need };
}

/* ---------- blood ---------- */

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const CAN_RECEIVE = {
    'A+': ['A+', 'A-', 'O+', 'O-'], 'A-': ['A-', 'O-'], 'B+': ['B+', 'B-', 'O+', 'O-'], 'B-': ['B-', 'O-'],
    'AB+': BLOOD_GROUPS, 'AB-': ['AB-', 'A-', 'B-', 'O-'], 'O+': ['O+', 'O-'], 'O-': ['O-'],
};
/** Donors who can give to this request: compatible group, available, ≥ 90 days since last donation; same area first. */
export function matchDonors(req, donors) {
    const ok = CAN_RECEIVE[req.group] || [req.group];
    const city = (a) => (a || '').includes('Rangpur') ? 'Rangpur' : 'Dhaka';
    return donors
        .filter((d) => ok.includes(d.group))
        .map((d) => {
            const days = d.lastDonated ? Math.round((Date.now() - new Date(d.lastDonated)) / 864e5) : 999;
            return { ...d, days, eligible: d.available && days >= 90, exact: d.group === req.group, sameArea: city(d.area) === city(req.area) };
        })
        .sort((a, b) => Number(b.sameArea) - Number(a.sameArea) || Number(b.eligible) - Number(a.eligible) || Number(b.exact) - Number(a.exact));
}

/* ---------- text ---------- */

export const bn = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

export function ago(iso) {
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return 'এইমাত্র';
    if (m < 60) return `${bn(m)} মিনিট আগে`;
    const h = Math.round(m / 60);
    if (h < 24) return `${bn(h)} ঘণ্টা আগে`;
    const d = Math.round(h / 24);
    if (d < 30) return `${bn(d)} দিন আগে`;
    return new Date(iso).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' });
}

export function until(iso) {
    const m = Math.round((new Date(iso) - Date.now()) / 60000);
    if (m <= 0) return 'সময় পার হয়েছে';
    if (m < 60) return `${bn(m)} মিনিটের মধ্যে`;
    const h = Math.round(m / 60);
    if (h < 24) return `${bn(h)} ঘণ্টার মধ্যে`;
    return `${bn(Math.round(h / 24))} দিনের মধ্যে`;
}

export const dateBn = (isoDate) => new Date(isoDate).toLocaleDateString('bn-BD', { weekday: 'short', day: 'numeric', month: 'long' });

/** Simple keyword overlap — "Similar discussions" before posting (chat 09). */
export function similarPosts(text, posts, limit = 3) {
    const words = String(text).toLowerCase().split(/[\s,।?!]+/).filter((w) => w.length > 2);
    if (words.length < 2) return [];
    return posts
        .filter((p) => p.status === 'live')
        .map((p) => {
            const hay = `${p.title} ${p.body} ${(p.tags || []).join(' ')}`.toLowerCase();
            return { p, score: words.filter((w) => hay.includes(w)).length };
        })
        .filter((x) => x.score >= 2)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((x) => x.p);
}
