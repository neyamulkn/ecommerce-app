// ONE AI engine for every portal (owner 2026-11-17: "ai engine hobe aktai"). Portals differ only in their settings
// (lib/ai/portals.js: topics, wording, which buttons) — the thinking is here, once.
//
// Prototype: deterministic rules on top of lib/careEngine (questions, red flags, levels, specialty route) and
// lib/medInfo (medicine facts). Real build: the same input → POST /ai/sessions/{id}/messages → Claude with a
// per-portal system prompt + tools (patient history, find doctors, medicine facts); booking still needs the person's tap.
//
// One turn: aiTurn(st, session, text) → { messages: [aiMessage], patch: {…session fields} }.
// aiMessage = { role: 'ai', text, card?, actions?, chips? }
//   card:    { type: 'result' | 'clinical' | 'med' | 'doctor' | 'report' | 'history', … }
//   actions: [{ kind: 'book' | 'link' | 'pos' | 'call' | 'status', label, … }] — every one needs a human tap
//   chips:   quick replies shown above the input

import {
    COMPLAINTS, QUESTIONS, LEVEL, PATIENT_LEVEL, SPECIALTY_BN, assess, complaintLabel, detectComplaints, answersFromText, questionsFor,
    prefillFromProfile, pickDoctorFor, suggestSpecialty, completeness,
} from '../careEngine';
import { answerMedQuestion } from '../medInfo';
import { dataAnswer, unknownMessage } from './dataAnswers';
import { pageByKey } from './pages';
import { SUGGESTED as SHOP_ASKS } from '../../portals/pharmacy/F_engine';
import { BIZ_ASKS } from './supplierAnswers';
import { firstChamber, firstOnline, takesOnline, whenText, whenTextBn } from '../booking';
import { canSeeCase, canSeeTalk } from './access';

const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);
const toN = (s) => {
    const d = String(s).replace(/[০-৯]/g, (c) => BN.indexOf(c));
    const m = d.match(/\d+(\.\d+)?/);
    return m ? Number(m[0]) : null;
};
const now = () => new Date().toISOString();
const dayMs = 864e5;
const ago = (iso) => {
    const d = Math.floor((Date.now() - new Date(iso)) / dayMs);
    return d <= 0 ? 'আজ' : d === 1 ? 'গতকাল' : d < 7 ? `${bn(d)} দিন আগে` : d < 30 ? `${bn(Math.floor(d / 7))} সপ্তাহ আগে` : `${bn(Math.floor(d / 30))} মাস আগে`;
};

/* ---------------------------------------------------------------- knowledge (নমুনা, Admin-editable later) */

/** "সম্ভাব্য কারণ" — common, plain words; never a diagnosis (shown with "নিশ্চিত নয়"). */
export const CAUSES = {
    fever: ['ভাইরাল জ্বর — সবচেয়ে বেশি হয়', 'ডেঙ্গু — বর্ষা ও তার পরের সময়ে', 'টাইফয়েড বা অন্য ইনফেকশন — জ্বর ৩ দিনের বেশি থাকলে'],
    cough: ['ঠান্ডা লাগা / ভাইরাল', 'ধুলো-ধোঁয়ায় অ্যালার্জি', '২ সপ্তাহের বেশি হলে যক্ষ্মা বা ফুসফুসের অন্য সমস্যা'],
    diarrhea: ['খাবার বা পানি থেকে পেটের ইনফেকশন', 'ফুড পয়জনিং'],
    headache: ['ঘুম কম, পানি কম খাওয়া বা টেনশন', 'মাইগ্রেন', 'রক্তচাপ বেশি — বয়স ৪০-এর বেশি হলে মেপে দেখুন'],
    allergy: ['ধুলো, ঠান্ডা বা ফুলের রেণু', 'ঠান্ডা লাগা'],
    pain: ['পেশিতে টান বা বেশি খাটুনি', 'বয়সের সঙ্গে জোড়ার ক্ষয়'],
    acidity: ['অনিয়মিত খাওয়া, তেল-মশলা', 'ব্যথার ওষুধ খালি পেটে খাওয়া', 'অনেক দিন ধরে হলে পাকস্থলীর ঘা (আলসার)'],
    chest: ['হৃদরোগ — এটা আগে বাদ দিতে হবে', 'অ্যাসিডিটি', 'বুকের পেশির ব্যথা'],
    rash: ['অ্যালার্জি — নতুন সাবান, খাবার বা ওষুধ', 'ছত্রাক বা অন্য চর্মরোগ', 'জ্বরের সঙ্গে হলে ডেঙ্গু বা হাম'],
    eye: ['চোখ ওঠা (কনজাংটিভাইটিস)', 'অ্যালার্জি', 'ধুলো বা আঘাত'],
    wound: ['সাধারণ কাটা বা পোড়া', 'লাল-ফোলা-পুঁজ হলে ইনফেকশন'],
};

/** Doctor view: what to check next (decision support — the doctor orders). */
export const TESTS = {
    fever: ['CBC', 'Dengue NS1 (জ্বর ১–৫ দিন)', 'জ্বর ৫ দিনের বেশি হলে Widal / Blood C/S'],
    cough: ['CBC', '২ সপ্তাহের বেশি হলে Chest X-ray + Sputum AFB'],
    diarrhea: ['Stool R/E', 'পানিশূন্যতা থাকলে Serum Electrolytes'],
    headache: ['রক্তচাপ', 'ডায়াবেটিস থাকলে RBS', 'চোখের পাওয়ার'],
    acidity: ['২ সপ্তাহের বেশি হলে H. pylori'],
    chest: ['ECG — এখনই', 'Troponin'],
    rash: ['CBC (জ্বর থাকলে)'],
    pain: ['জোড়ার ব্যথায় X-ray', 'বয়স ৫০+ হলে Uric acid'],
    wound: ['টিটেনাস টিকা কবে নেওয়া'],
};

const SPEC_WORDS = [
    ['Pediatrics', /শিশু|বাচ্চা/], ['Gynecology', /গাইনি|মহিলা ডাক্তার|গর্ভ/], ['Cardiology', /হার্ট|হৃদ|বুকে|বুক ব্যথা|বুকের/] /* not "বুক করে" (= book) */, ['Ophthalmology', /চোখ/],
    ['Dental', /দাঁত|মাড়ি|ডেন্টাল|dental/i], ['Dermatology', /চর্ম|স্কিন|ত্বক/], ['Orthopedics', /হাড়|জোড়া|কোমর|হাঁটু/], ['Medicine', /মেডিসিন|সাধারণ/],
];

/* ---------------------------------------------------------------- context ("AI যা জানে") */

const medName = (st, id) => (st.medicines || []).find((m) => m.id === id)?.brand || (st.adm_globalMedicines || []).find((m) => m.id === id)?.brand;

/** Everything the AI may use for this patient — the same list is shown to the person as "AI যা জানে". */
/**
 * A finished / earlier case in 2–3 short words — the AI's "memory" (ai-agent.md §১০.৬). Made by rules from the case
 * fields, no model cost; real build saves it once at close (ai_memory_summaries) and sends only these, not old chats.
 */
export function caseMemory(c) {
    const out = { otc: 'দোকানের ওষুধ', dispensed: 'ডাক্তারের Rx', referred: 'হাসপাতালে পাঠানো' }[c.outcome] || (c.doctorId ? 'ডাক্তার দেখানো' : null);
    const how = { good: 'ভালো হয়েছে', same: 'একই ছিল', worse: 'খারাপ হয়েছিল', danger: 'বিপদচিহ্ন এসেছিল' }[c.followUp?.reply] || (['closed', 'referred'].includes(c.status) ? null : 'এখনো চলছে');
    return [c.complaint || complaintLabel(c.complaints || []), ago(c.openedAt || c.at || now()), out, how].filter(Boolean).join(' · ');
}

/** viewer = the asking portal (lib/ai/portals.js) — the AI reads only what that person may see (lib/ai/access.js). */
export function contextFor(st, patientId, sessionId, viewer) {
    const p = (st.patients || []).find((x) => x.id === patientId) || null;
    if (!p) return { p: null, knows: [], past: [] };
    const since = Date.now() - 90 * dayMs;
    const meds = [
        ...new Set(
            (st.prescriptions || [])
                .filter((r) => r.patientId === patientId && ['issued', 'dispensed'].includes(r.status) && new Date(r.issuedAt || 0) > since)
                .flatMap((r) => (r.items || []).map((i) => i.name || medName(st, i.medicineId)))
                .filter(Boolean),
        ),
    ];
    const past = (st.ai_sessions || [])
        .filter((s) => s.patientId === patientId && s.id !== sessionId && s.topic === 'health' && s.complaints?.length && canSeeTalk(s, viewer))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 4);
    const cases = (st.careCases || [])
        .filter((c) => c.patientId === patientId && c.status !== 'draft' && !past.some((s) => s.caseId === c.id) && canSeeCase(st, c, viewer))
        .sort((a, b) => String(b.openedAt || '').localeCompare(String(a.openedAt || '')))
        .slice(0, 3);
    // newest first; numbers the AI read from a photo count only after the patient checked them
    const reports = (st.pat_reports || []).filter((r) => r.patientId === patientId && !(r.aiRead && !r.checked)).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3);
    const chronic = (p.chronic || []).map((x) => ({ 'Type 2 Diabetes': 'ডায়াবেটিস', Hypertension: 'উচ্চ রক্তচাপ', Asthma: 'হাঁপানি' })[x] || x);
    const knows = [
        `${bn(p.age)} বছর · ${p.sex === 'F' ? 'মহিলা' : 'পুরুষ'}`,
        ...chronic,
        ...(p.allergies?.length ? [`অ্যালার্জি: ${p.allergies.join(', ')}`] : []),
        ...(meds.length ? [`ওষুধ চলছে: ${meds.slice(0, 3).join(', ')}`] : []),
        ...past.slice(0, 2).map((s) => `আগের আলাপ: ${complaintLabel(s.complaints)} (${ago(s.updatedAt)})`),
        ...cases.slice(0, 2).map((c) => `আগের কেস: ${caseMemory(c)}`),
        ...(reports.length ? [`রিপোর্ট: ${reports[0].name}`] : []),
    ];
    return { p, chronic, meds, past, cases, reports, knows };
}

/** One visible ID per person — family members get the guardian's code + a number (owner: unique id per patient). */
export function patientCode(st, p) {
    if (!p) return '';
    if (p.memberCode) return p.memberCode;
    const g = (st.patients || []).find((x) => x.id === p.guardian);
    if (g?.memberCode) return `${g.memberCode}-${bn((g.family || []).indexOf(p.id) + 2)}`;
    return `PT-${String(p.id).replace(/\D/g, '').padStart(6, '0')}`;
}

/* ---------------------------------------------------------------- the conversation */

const QUICK = {
    yn: ['হ্যাঁ', 'না'],
    ynu: ['হ্যাঁ', 'না', 'জানি না'],
    days: ['আজ থেকে', '২ দিন', '৪ দিন', '১ সপ্তাহের বেশি'],
    temp: ['১০০', '১০২', '১০৪', 'মাপিনি'],
    num: ['৩ বার', '৫ বার', '৮ বারের বেশি'],
    cough: ['শুকনো', 'কফ আছে', 'রক্ত আসে'],
    text: ['নেই'],
    chronic: ['নেই', 'ডায়াবেটিস', 'উচ্চ রক্তচাপ'],
};

/** A reply to the question asked last → the answer value, or undefined when it does not fit. */
function parseAnswer(q, text) {
    const t = String(text).trim();
    if (q.type === 'yn' || q.type === 'ynu') {
        if (/জানি না|জানিনা|বুঝছি না|unknown/i.test(t)) return q.type === 'ynu' ? 'unknown' : undefined;
        if (/^(হ্যাঁ|হা|হুম|yes|আছে|হচ্ছে|পারছে|পারছি|ঠিক)/i.test(t) || /হ্যাঁ/.test(t)) return 'yes';
        if (/^(না|নেই|no|নাই)/i.test(t) || /\bনা\b|নেই|পারছে না|পারছি না/.test(t)) return 'no';
        return undefined;
    }
    if (q.type === 'days') {
        if (/সপ্তাহের বেশি|অনেক দিন/.test(t)) return 8;
        if (/আজ/.test(t)) return 0;
        const fromText = answersFromText(t).a.duration;
        return fromText ?? toN(t) ?? undefined;
    }
    if (q.type === 'temp') {
        if (/মাপিনি|মাপা হয়নি|জানি না/.test(t)) return 'unmeasured';
        const n = toN(t);
        return n >= 95 && n <= 107 ? n : undefined;
    }
    if (q.type === 'num') return /বেশি/.test(t) ? 8 : toN(t) ?? undefined;
    if (q.type === 'cough') return /রক্ত/.test(t) ? 'blood' : /কফ|শ্লেষ্মা/.test(t) ? 'wet' : /শুকনো|শুকনা/.test(t) ? 'dry' : undefined;
    if (q.type === 'text') return /^(নেই|না|নাই)$/.test(t) ? '' : t;
    if (q.type === 'chronic') return /নেই|না/.test(t) ? [] : ['ডায়াবেটিস', 'উচ্চ রক্তচাপ', 'হাঁপানি', 'হৃদরোগ', 'কিডনি রোগ'].filter((c) => t.includes(c.split(' ')[0]));
    return t;
}

const asked = (a, q) => a[q.key] !== undefined;

/** Questions still worth asking in a chat: duration, temperature, every red flag, then at most 2 others. */
function nextQuestion(complaints, p, a, skip) {
    const qs = questionsFor(complaints, p, a, { skip });
    const must = qs.filter((q) => q.key === 'duration' || q.key === 'temp' || q.red);
    const rest = qs.filter((q) => !must.includes(q)).slice(0, 2);
    return [...must, ...rest].find((q) => !asked(a, q)) || null;
}

const levelOf = (mode, urgency) => (mode === 'patient' ? PATIENT_LEVEL[urgency === 'review' ? 'green' : urgency] : LEVEL[urgency]);

const INTENT = {
    book: /বুক|সিরিয়াল|অ্যাপয়েন্টমেন্ট|appointment|ডাক্তার (দেখা|খুঁজ|লাগবে)|কোন ডাক্তার|ডাক্তারের কাছে/i,
    why: /কেন|কারণ|কী হয়েছে|কি হয়েছে|why/i,
    better: /ভালো আছি|ভালো হয়েছে|সেরে গেছে|কমে গেছে|ভালো লাগছে/i,
    worse: /খারাপ হয়েছে|বেড়েছে|বাড়ছে|আরও খারাপ|কমেনি/i,
    same: /একই রকম|আগের মতো|একই/i,
    emergency: /অজ্ঞান|খিঁচুনি|শ্বাস নিতে পারছে না|প্রচুর রক্ত/i,
};

/** Doctor offer for a specialty — earliest real free time, same booking engine as everywhere. */
function doctorOffer(st, specKey, cfg) {
    const r = pickDoctorFor(st.doctors, st.appointments, specKey, { fallback: 'Medicine', firstOnline, firstChamber, takesOnline });
    if (!r) return null;
    const fee = r.online ? r.doc.fees?.video : r.doc.fees?.chamber;
    return {
        card: { type: 'doctor', doctorId: r.doc.id, name: r.doc.name, spec: SPECIALTY_BN[r.doc.specialty] || r.doc.specialty, when: whenTextBn(r.iso), online: r.online, fee, fellBack: r.fellBack, place: r.online ? 'ভিডিও কল' : r.ch?.name },
        actions: [
            cfg.book === 'patient' ? { kind: 'book', label: 'এই ডাক্তারের সিরিয়াল নিন', doctorId: r.doc.id, online: r.online } : { kind: 'link', label: cfg.book === 'doctor' ? 'বিশেষজ্ঞের কাছে পাঠান' : 'রোগীর জন্য বুক করুন', to: cfg.bookTo },
            { kind: 'link', label: 'নিজে ডাক্তার খুঁজব', to: `${cfg.findTo}${cfg.findTo.includes('?') ? '&' : '?'}specialty=${encodeURIComponent(specKey)}`, quiet: true },
        ],
    };
}

/** The result of a health conversation, in this portal's words. */
function resultMessage(st, session, ctx, cfg, text) {
    const p = ctx.p || session.guest || { age: 30, sex: 'M' };
    const complaints = session.complaints;
    const a = session.answers || {};
    const r = assess({ mode: cfg.mode === 'supplier' ? 'pharmacy' : cfg.mode, p, complaints, text: session.firstText || text, a, medicines: st.medicines || [] });
    // the same problem again within 30 days (earlier chats / cases) — a third time is never "just home care"
    const repeat = ctx.past?.filter((s) => s.complaints.some((k) => complaints.includes(k)) && Date.now() - new Date(s.updatedAt) < 30 * dayMs) || [];
    let urgency = r.urgency;
    const reasons = [...r.reasons];
    if (repeat.length >= 2 && ['green', 'review'].includes(urgency)) {
        urgency = 'yellow';
        reasons.unshift(`৩০ দিনে ${bn(repeat.length + 1)} বার একই সমস্যা`);
    }
    for (let i = 0; i < reasons.length; i++) if (!/[A-Za-z]{3}/.test(reasons[i])) reasons[i] = bn(reasons[i]); // "4 দিন" → "৪ দিন" (medicine names stay Latin)
    const lv = levelOf(cfg.mode, urgency);
    const specialty = urgency === 'red' ? null : r.specialty || suggestSpecialty(p, complaints, a);
    const causes = [...new Set(complaints.flatMap((k) => CAUSES[k] || []))].slice(0, 4);
    const who = ctx.p ? (cfg.mode === 'patient' && session.self ? 'আপনার' : `${ctx.p.name}-এর`) : 'রোগীর';
    const history = repeat[0] ? `আগেও ${ago(repeat[0].updatedAt)} ${complaintLabel(repeat[0].complaints)} নিয়ে কথা হয়েছিল — সেটাও মিলিয়ে দেখেছি।` : null;

    if (cfg.mode === 'doctor' || cfg.mode === 'provider') {
        const comp = completeness(complaints, p, a);
        return {
            urgency, specialty,
            msg: {
                role: 'ai',
                text: `${who} তথ্য মিলিয়ে সারাংশ — সিদ্ধান্ত আপনার।`,
                card: {
                    type: 'clinical', level: urgency, levelBn: lv.bn, emoji: lv.emoji, summary: bn(r.summary), reasons, history,
                    differentials: causes, tests: [...new Set(complaints.flatMap((k) => TESTS[k] || []))].slice(0, 4), missing: comp.missing.slice(0, 4),
                    safety: [...(ctx.p?.allergies?.length ? [`অ্যালার্জি: ${ctx.p.allergies.join(', ')}`] : []), ...(ctx.meds?.length ? [`চলমান: ${ctx.meds.join(', ')} — interaction দেখুন`] : [])],
                },
                actions: [
                    { kind: 'link', label: cfg.mode === 'provider' ? 'পরামর্শপত্র লিখুন' : 'প্রেসক্রিপশন লিখুন', to: `/doctor/rx/new${ctx.p ? `?patient=${ctx.p.id}` : ''}` },
                    { kind: 'link', label: cfg.mode === 'provider' ? 'বড় ডাক্তার দেখান' : 'বিশেষজ্ঞের মত নিন', to: '/doctor/specialists', quiet: true },
                ],
                chips: ['কেন এমন মনে হচ্ছে?', 'আর কী জিজ্ঞেস করব?', `${complaints[0] === 'fever' ? 'Napa' : 'Seclo'} কী কাজ করে?`],
            },
        };
    }

    const red = urgency === 'red';
    const actions = [];
    if (red) actions.push({ kind: 'call', label: 'এখনই ৯৯৯-এ কল করুন', to: 'tel:999' });
    let doc = null;
    if (!red && urgency === 'yellow' && specialty) doc = doctorOffer(st, specialty.key, cfg);
    if (cfg.mode === 'pharmacy' && r.otc?.length) actions.push({ kind: 'pos', label: 'এই ওষুধ POS-এ দিন', lines: r.otc.slice(0, 3).map((o) => ({ medicineId: o.med.id, unit: o.med.pack?.[0]?.unit || 'Strip', qty: 1 })) });
    return {
        urgency, specialty,
        msg: {
            role: 'ai',
            text: red ? 'বিপদের লক্ষণ পেয়েছি — আলাপ পরে, আগে হাসপাতাল।' : `${who} কথা শুনে যা বুঝলাম:`,
            card: {
                type: 'result', level: urgency, levelBn: lv.bn, emoji: lv.emoji, why: r.why, reasons: red ? reasons : reasons.slice(0, 3), history,
                causes: red ? [] : causes, advice: r.advice.slice(0, 3), danger: r.danger.slice(0, 4),
                specialty: specialty && !red ? { bn: specialty.bn, why: specialty.why } : null,
                otc: cfg.mode === 'pharmacy' ? (r.otc || []).slice(0, 3).map((o) => ({ brand: o.med.brand, why: o.why })) : [],
            },
            actions: [...actions, ...(doc?.actions || [])],
            ...(doc ? { extra: doc.card } : {}),
            chips: red ? [] : urgency === 'yellow' ? ['ডাক্তার বুক করে দাও', 'কেন এমন হচ্ছে?', 'ঘরে কী করব?'] : ['কেন এমন হচ্ছে?', 'কখন ডাক্তার দেখাব?', 'ডাক্তার বুক করে দাও'],
        },
    };
}

/** Medicine question → facts card (same verified facts as "ওষুধ জানুন"). */
function medMessage(st, text, cfg) {
    const pool = [...(st.adm_globalMedicines || []), ...(st.medicines || [])];
    const ans = answerMedQuestion(text, pool, cfg.mode === 'patient' ? 'patient' : 'staff');
    if (!ans || ans.notFound) return null;
    return {
        role: 'ai',
        text: ans.meds.length > 1 ? `${ans.meds.map((m) => m.brand).join(' আর ')} — যা জানি:` : `${ans.meds[0].brand} — যা জানি:`,
        card: { type: 'med', rows: ans.rows, warn: ans.warn, footer: ans.footer },
        chips: [`${ans.meds[0].brand}-এর পার্শ্বপ্রতিক্রিয়া?`, `${ans.meds[0].brand} কখন খাব?`, 'শিশুকে দেওয়া যায়?'],
    };
}

/** Report topic: the patient's latest lab values in plain words. */
function reportMessage(st, ctx) {
    const rep = ctx.reports?.[0];
    if (!rep) return { role: 'ai', text: 'এখনো কোনো ল্যাব রিপোর্ট নেই। অ্যাপ থেকে টেস্ট করালে রিপোর্ট এলে এখানে সহজ করে বুঝিয়ে দেব।', actions: [{ kind: 'link', label: 'টেস্ট বুক করুন', to: '/patient/lab' }] };
    const off = (rep.values || []).filter((v) => v.flag && v.flag !== 'ok');
    return {
        role: 'ai',
        text: `${rep.name} (${rep.date}) — সহজ কথায়:`,
        card: {
            type: 'report', name: rep.name, demo: rep.demo,
            rows: (rep.values || []).map((v) => ({ k: v.k, v: `${v.v} ${v.unit || ''}`.trim(), ref: v.ref, flag: v.flag, say: v.flag === 'low' ? 'স্বাভাবিকের চেয়ে কম' : v.flag === 'high' ? 'স্বাভাবিকের চেয়ে বেশি' : 'স্বাভাবিক' })),
            note: off.length ? `${bn(off.length)}টা মান স্বাভাবিকের বাইরে — নিজে ওষুধ শুরু না করে যে ডাক্তার টেস্ট দিয়েছেন তাঁকে রিপোর্টটা দেখান।` : 'সব মান স্বাভাবিক সীমার মধ্যে। তবু ডাক্তার যে কারণে টেস্ট দিয়েছেন, সেটা তাঁকে দেখিয়ে নিন।',
        },
        source: 'আপনার রিপোর্ট + স্বাভাবিক মানের সীমা — ব্যাখ্যা AI-এর, রোগ নির্ণয় নয়',
        chips: off.length ? ['এটা কি বিপজ্জনক?', 'কোন ডাক্তার দেখাব?'] : ['ধন্যবাদ'],
    };
}

/* ---------------------------------------------------------------- doctor's Clinical Assistant */

/** The doctor drawer's one-tap jobs — shown as chips whenever a patient is in the talk. */
export const DOCTOR_TOOLS = ['ইতিহাসের সারাংশ', 'রেফার চিঠি', 'রোগীকে বুঝিয়ে বলুন'];

function doctorTool(st, session, ctx, cfg, t) {
    const which = DOCTOR_TOOLS.findIndex((k) => t.startsWith(k));
    if (which < 0) return null;
    const p = ctx.p;
    if (!p) return { role: 'ai', text: 'আগে রোগী বাছুন — রোগীর ফোন নম্বর লিখুন (১১ সংখ্যা)।' };
    const who = `${p.name} · ${bn(p.age)} বছর · ${p.sex === 'F' ? 'মহিলা' : 'পুরুষ'}`;
    const complaint = session.firstText || complaintLabel(session.complaints || []);
    const src = 'রোগীর রেকর্ড — শুধু যা আপনার দেখার অনুমতি আছে';

    if (which === 0) {
        // history summary: one screen, newest first, every line with its date
        const lines = [
            who,
            ...(ctx.chronic.length ? [`পুরনো রোগ: ${ctx.chronic.join(', ')}`] : []),
            ...(p.allergies?.length ? [`অ্যালার্জি: ${p.allergies.join(', ')}`] : ['অ্যালার্জি: জানা নেই']),
            ...(ctx.meds.length ? [`ওষুধ চলছে (৯০ দিন): ${ctx.meds.join(', ')}`] : []),
            ...ctx.cases.map((c) => `আগের কেস: ${caseMemory(c)}`),
            ...ctx.past.slice(0, 2).map((x) => `আগের আলাপ: ${complaintLabel(x.complaints)} (${ago(x.updatedAt)})`),
            ...ctx.reports.slice(0, 2).map((r) => `রিপোর্ট: ${r.name}`),
            ...(complaint ? [`এখন: ${complaint}`] : []),
        ];
        return { role: 'ai', text: `ইতিহাসের সারাংশ\n• ${lines.join('\n• ')}`, source: src, chips: DOCTOR_TOOLS.slice(1) };
    }
    if (which === 1) {
        // referral letter to a senior / specialist doctor — the doctor checks, then books from বিশেষজ্ঞ খুঁজুন
        const spec = session.specialty?.bn || (session.complaints?.length ? suggestSpecialty(p, session.complaints, session.answers || {})?.bn : null) || 'বিশেষজ্ঞ';
        const me = (st.doctors || []).find((d) => d.id === cfg.caseBy);
        const letter = [
            `প্রতি: ${spec} বিশেষজ্ঞ`,
            `রোগী: ${who} · ID ${patientCode(st, p)}`,
            `সমস্যা: ${complaint || '—'}${session.answers?.duration ? ` · ${bn(session.answers.duration)} দিন` : ''}`,
            ...(session.result?.reasons?.length ? [`যা পেয়েছি: ${session.result.reasons.join(', ')}`] : []),
            ...(ctx.chronic.length ? [`পুরনো রোগ: ${ctx.chronic.join(', ')}`] : []),
            ...(ctx.meds.length ? [`চলমান ওষুধ: ${ctx.meds.join(', ')}`] : []),
            ...(p.allergies?.length ? [`অ্যালার্জি: ${p.allergies.join(', ')}`] : []),
            'অনুরোধ: পরীক্ষা করে মতামত দিন।',
            `— ${me?.name || 'ডাক্তার'}`,
        ];
        return {
            role: 'ai', text: `রেফার চিঠির খসড়া (দেখে নিন, দরকারে বদলান):\n\n${letter.join('\n')}`, source: 'খসড়া — রোগীর রেকর্ড থেকে, পাঠাবেন আপনি',
            // most specialists are not on the app yet — the patient carries the printed letter (paper is what they trust)
            actions: [
                ...(cfg.bookTo ? [{ kind: 'link', label: `${spec} বিশেষজ্ঞ খুঁজুন`, to: cfg.bookTo }] : []),
                { kind: 'print', label: 'প্রিন্ট', title: `রেফার চিঠি — ${p.name}`, text: letter.join('\n'), quiet: true },
            ],
        };
    }
    // explain to the patient — plain everyday Bangla, to read out, print or send
    if (!session.complaints?.length) return { role: 'ai', text: 'কী সমস্যা, আগে সেটা লিখুন — তারপর রোগীকে বোঝানোর লেখা বানাব।' };
    const r = assess({ mode: 'patient', p, complaints: session.complaints, a: session.answers || {} });
    const causes = [...new Set(session.complaints.flatMap((k) => CAUSES[k] || []))].slice(0, 3);
    const text = [
        `${p.name}, আপনার ${complaint}।`,
        ...(causes.length ? [`সম্ভাব্য কারণ (নিশ্চিত নয়): ${causes.join(', ')}।`] : []),
        ...(r.advice?.length ? [`ঘরে যা করবেন: ${r.advice.slice(0, 3).join(', ')}।`] : []),
        ...(r.danger?.length ? [`এগুলো হলে সাথে সাথে আসবেন বা হাসপাতালে যাবেন: ${r.danger.slice(0, 3).join(', ')}।`] : []),
        'ওষুধ যেভাবে লিখে দিয়েছি সেভাবে খাবেন, নিজে বন্ধ করবেন না।',
    ];
    // to read out at the table — no print / send: the printed Rx already carries the advice
    return { role: 'ai', text: `রোগীকে বলার জন্য (সহজ কথায়):\n\n${text.join('\n')}`, source: 'খসড়া — সিদ্ধান্ত আপনার', chips: DOCTOR_TOOLS.slice(0, 2) };
}

/** First message of a new session (or when one is reopened). */
export function greeting(st, session, cfg) {
    const ctx = contextFor(st, session.patientId, session.id, cfg);
    const name = ctx.p ? (cfg.mode === 'patient' && session.self ? 'আপনার' : `${ctx.p.name}-এর`) : '';
    if (session.topic === 'medicine') {
        const mine = (ctx.meds || []).slice(0, 3);
        return { role: 'ai', text: 'কোন ওষুধ নিয়ে জানতে চান? নাম লিখুন — কী কাজ করে, পার্শ্বপ্রতিক্রিয়া, কারা খাবেন না, দুটো একসাথে খাওয়া যায় কিনা।', chips: mine.length ? mine.map((m) => `${m} কী কাজ করে?`) : ['Napa কী কাজ করে?', 'Seclo খালি পেটে খাব?', 'Napa আর Napa Extra একসাথে?'] };
    }
    if (session.topic === 'report') return reportMessage(st, ctx);
    // opened from a page (header ✨): say which page, offer its real questions — answers come from the site's data
    if (session.topic === 'page') {
        const pg = pageByKey(session.page);
        return { role: 'ai', text: `আপনি এখন "${pg?.bn || 'এই'}" পাতায় আছেন। নিচের প্রশ্নে চাপুন, বা নিজের ভাষায় লিখুন — উত্তর আসবে সাইটের আসল তথ্য থেকে।`, chips: pg?.asks || [] };
    }
    if (session.topic === 'biz') return { role: 'ai', text: 'ব্যবসার হিসাব নিয়ে কী জানতে চান? উত্তর আসবে আপনার বিল, আদায় আর গুদামের খাতা থেকে — বানানো সংখ্যা নয়।', chips: BIZ_ASKS };
    if (session.topic === 'shop') return { role: 'ai', text: 'দোকানের হিসাব নিয়ে কী জানতে চান? উত্তর আসবে আপনার দোকানের খাতা থেকে — বানানো সংখ্যা নয়।', chips: SHOP_ASKS.slice(0, 5) };
    if (session.topic === 'doctor') return { role: 'ai', text: 'কী সমস্যার জন্য ডাক্তার খুঁজছেন? এক লাইনে বলুন — ঠিক বিভাগের ডাক্তার খুঁজে দেব।', chips: ['শিশুর জ্বর', 'চোখের সমস্যা', 'চর্মরোগ', 'হাড় ও জোড়ার ব্যথা'] };
    if (session.topic === 'brands') return { role: 'ai', text: 'কোন ওষুধের অন্য কোম্পানির একই ওষুধ দেখতে চান? নাম লিখুন।', chips: ['Napa', 'Seclo 20', 'Fexo 120'] };
    // opened from a case (Care Desk / doctor): the case answers are already here — say so, offer the next steps
    if (session.caseId && session.complaints?.length) {
        const lv = levelOf(cfg.mode, session.level || session.result?.level || 'green');
        return {
            role: 'ai',
            text: `${ctx.p ? `${ctx.p.name} — ` : ''}কেস: ${session.firstText || complaintLabel(session.complaints)} (${lv?.bn || 'দেখা হচ্ছে'})। কেসের উত্তর আর মাপ আমার কাছে আছে — আবার লিখতে হবে না। নতুন কিছু থাকলে লিখুন, বা নিচে চাপুন।`,
            chips: cfg.mode === 'doctor' || cfg.mode === 'provider' ? [...DOCTOR_TOOLS, 'কেন এমন হচ্ছে?'] : ['কেন এমন হচ্ছে?', 'ঘরে কী করবে?', 'ডাক্তার খুঁজে দাও'],
        };
    }
    // health — an earlier talk about the same patient is offered first (continuity)
    const last = ctx.past?.[0];
    if (session.followOf) {
        const prev = (st.ai_sessions || []).find((s) => s.id === session.followOf);
        return { role: 'ai', text: `আগের আলাপে ${prev ? `${ago(prev.updatedAt)} ${complaintLabel(prev.complaints)}` : 'সমস্যা'} নিয়ে কথা হয়েছিল। এখন কেমন ${cfg.mode === 'patient' && session.self ? 'আছেন' : 'আছেন উনি'}?`, chips: ['ভালো হয়েছে', 'একই রকম', 'আরও খারাপ হয়েছে', 'নতুন কিছু হয়েছে'] };
    }
    const intro = cfg.mode === 'doctor' || cfg.mode === 'provider'
        ? `${ctx.p ? `${ctx.p.name} (${bn(ctx.p.age)} বছর)` : 'রোগী'} — সমস্যাটা লিখুন। আমি আগের ইতিহাস মিলিয়ে বাকি প্রশ্ন, বিপদচিহ্ন আর কী পরীক্ষা লাগতে পারে দেখাব।`
        : cfg.mode === 'pharmacy'
          ? `${ctx.p ? `${ctx.p.name}` : 'রোগী'} কী সমস্যার কথা বলছেন? যেভাবে বলছেন সেভাবেই লিখুন।${ctx.p ? '' : ' রোগীর ফোন নম্বর লিখলে আগের ইতিহাস মিলিয়ে দেখব — না দিলেও চলবে।'}`
          : `${name ? `${name} ` : ''}কী সমস্যা হচ্ছে? নিজের ভাষায় লিখুন বা 🎤 চেপে বলুন।`;
    return {
        role: 'ai',
        text: intro + (last ? ` (আগে ${ago(last.updatedAt)} ${complaintLabel(last.complaints)} নিয়ে কথা হয়েছিল — সেটাও মনে আছে।)` : ''),
        chips: COMPLAINTS.slice(0, 6).map((c) => c.label),
    };
}

/**
 * One turn of any session. Pure: returns what to append + what changed on the session.
 * `cfg` = the portal's AI settings (lib/ai/portals.js).
 */
export function aiTurn(st, session, text, cfg) {
    const t = String(text || '').trim();
    const ctx = contextFor(st, session.patientId, session.id, cfg);
    // every answer carries where it came from: site data (set by dataAnswers), the checked medicine list, the
    // person's own report, or the AI's explanation (never a diagnosis)
    const SRC = { result: 'AI-এর ব্যাখ্যা — রোগ নির্ণয় নয়, ডাক্তার নিশ্চিত করবেন', clinical: 'AI-এর ব্যাখ্যা — সিদ্ধান্ত ডাক্তারের', med: 'যাচাই করা ওষুধের তথ্য (ওষুধের লিস্ট)', report: 'আপনার রিপোর্ট + স্বাভাবিক মানের সীমা — ব্যাখ্যা AI-এর', doctor: 'ডাক্তারের লিস্ট ও খালি সময়', brands: 'ওষুধের লিস্ট (একই জেনেরিক)' };
    const say = (m, patch = {}) => ({ messages: [{ ...m, source: m.source ?? SRC[m.card?.type] ?? (m.extra ? SRC.doctor : undefined), at: now() }], patch });

    if (INTENT.emergency.test(t)) return say({ role: 'ai', text: 'এটা জরুরি অবস্থা। এখনই ৯৯৯-এ কল করুন বা নিকটস্থ হাসপাতালে যান। চ্যাট চালিয়ে দেরি করবেন না।', card: { type: 'result', level: 'red', emoji: '🔴', levelBn: 'জরুরি', why: 'অজ্ঞান, খিঁচুনি, শ্বাসকষ্ট বা প্রচুর রক্তপাত — এখনই চিকিৎসা দরকার।', reasons: [], causes: [], advice: [], danger: [] }, actions: [{ kind: 'call', label: 'এখনই ৯৯৯-এ কল করুন', to: 'tel:999' }] }, { level: 'red', status: 'doctor' });

    // pharmacy / doctor without a patient: an 11-digit phone attaches that patient (history, allergies) — optional
    if (!session.patientId && cfg.mode !== 'patient') {
        const ph = t.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '');
        if (ph.length === 11) {
            const found = (st.patients || []).filter((x) => String(x.phone || '').replace(/\D/g, '') === ph);
            if (found.length) {
                const x = found[0];
                const pq = session.pending ? QUESTIONS.find((q) => q.key === session.pending) : null; // the question that was waiting
                return say({ role: 'ai', text: `পেয়েছি: ${x.name} (${bn(x.age)} বছর)${found.length > 1 ? ` — এই নম্বরে আরও ${bn(found.length - 1)} জন আছেন` : ''}। আগের ইতিহাস আর অ্যালার্জি মিলিয়ে দেখব।${pq ? ` এখন বলুন — ${pq.text}` : ' এখন সমস্যাটা লিখুন।'}`, chips: pq ? QUICK[pq.type] || [] : COMPLAINTS.slice(0, 6).map((c) => c.label) }, { patientId: x.id, title: session.title || `${x.name}` });
            }
            return say({ role: 'ai', text: 'এই নম্বরে কোনো রোগী পাইনি। রোগী ছাড়াই চালিয়ে যান — সমস্যাটা লিখুন।' });
        }
    }

    // doctor's Clinical Assistant — three one-tap jobs (ai-agent.md §১০.৩; ref: patient overview + right-side assistant)
    if (cfg.mode === 'doctor' || cfg.mode === 'provider') {
        const tool = doctorTool(st, session, ctx, cfg, t);
        if (tool) return say(tool);
    }

    // a photo (report / prescription / skin) — the real build reads it with a vision model; the demo says what will happen
    // patient app: a report / prescription photo goes to the ONE record (রেকর্ড / প্রেসক্রিপশন) — AI reads it there, the
    // patient checks the numbers, then it counts everywhere (history, doctor, this chat). Real build: the same read in-chat.
    if (t.startsWith('📷') && cfg.mode === 'patient')
        return say({
            role: 'ai', text: 'ছবি পেয়েছি। কী এটা? রিপোর্ট হলে রেকর্ডে যোগ করুন — AI মানগুলো পড়বে, আপনি মিলিয়ে নেবেন, তারপর এখানে "রিপোর্ট বুঝিয়ে দাও" লিখলে বুঝিয়ে বলব। কাগজের প্রেসক্রিপশন হলে প্রেসক্রিপশনে যোগ করুন — ওষুধের সময় মনে করাব।',
            actions: [{ kind: 'link', label: 'রিপোর্ট যোগ করুন', to: '/patient/records?tab=reports' }, { kind: 'link', label: 'প্রেসক্রিপশন যোগ করুন', to: '/patient/rx?upload=1', quiet: true }],
            chips: ['রিপোর্ট বুঝিয়ে দাও', 'কোন ডাক্তার দেখাব?'],
        });
    if (t.startsWith('📷')) return say({ role: 'ai', text: 'ছবি পেয়েছি (ডেমো)। আসল অ্যাপে AI ছবিটা পড়বে — রিপোর্ট হলে মানগুলো সহজ করে বলবে, প্রেসক্রিপশন হলে ওষুধের নাম আর নিয়ম, ত্বকের ছবি হলে কোন ডাক্তার দেখাবেন। এখন লিখে বলুন কী জানতে চান।', chips: ['রিপোর্ট বুঝিয়ে দাও', 'কোন ডাক্তার দেখাব?'] });

    if (/রিপোর্ট বুঝ/.test(t)) return say(reportMessage(st, ctx));

    // the site's own data (sales, stock, due, my medicines, my orders, which shop has it) — with its source
    if (!session.pending) {
        const d = dataAnswer(st, t, cfg, session);
        if (d) return say(d);
    }

    // medicine questions are answered in every topic (owner: "osud bisoy suggest nite parbe")
    if (session.topic === 'medicine' || session.topic === 'brands' || (!session.pending && /কী কাজ|কি কাজ|পার্শ্ব|সাইড|খাওয়া যাবে|খাব\?|একসাথে|ডোজ/.test(t))) {
        if (session.topic === 'brands') {
            const pool = st.adm_globalMedicines || [];
            const hit = pool.find((m) => t.toLowerCase().includes(String(m.brand).toLowerCase().split(' ')[0]));
            if (!hit) return say({ role: 'ai', text: 'এই নামে ওষুধ পাইনি — বানানটা আরেকবার দেখুন বা ইংরেজিতে লিখুন।' });
            const same = pool.filter((m) => m.id !== hit.id && m.generic === hit.generic && m.strength === hit.strength && m.form === hit.form).sort((a, b) => (a.mrp || 0) - (b.mrp || 0)).slice(0, 5);
            return say({ role: 'ai', text: `${hit.brand} (${hit.generic} ${hit.strength}) — একই ওষুধ অন্য কোম্পানির:`, card: { type: 'brands', rows: same.map((m) => ({ brand: m.brand, company: m.company, mrp: m.mrp })) }, chips: ['Seclo 20', 'Fexo 120'] }, { title: `${hit.brand} — অন্য কোম্পানি` });
        }
        const m = medMessage(st, t, cfg);
        if (m) return say(m, session.title ? {} : { title: `${m.text.split(' — ')[0]} — ওষুধ জানুন` });
        if (session.topic === 'medicine') return say({ role: 'ai', text: 'এই নামে ওষুধ লিস্টে পাইনি। বাক্সে লেখা নামটা লিখুন (যেমন Napa 500, Seclo 20)।' });
    }

    if (session.topic === 'report') return say({ role: 'ai', text: /বিপজ্জনক|ভয়/.test(t) ? 'একটা-দুটো মান সামান্য কম-বেশি হওয়া সাধারণত বিপজ্জনক নয়, তবে কারণটা ডাক্তার বলবেন। খুব দুর্বল লাগলে, মাথা ঘুরলে বা রক্তপাত হলে আজই দেখান।' : 'রিপোর্ট যিনি দিয়েছেন সেই ডাক্তারকে দেখানো সবচেয়ে ভালো। চাইলে মেডিসিনের ডাক্তার খুঁজে দিতে পারি।', chips: ['ডাক্তার বুক করে দাও'] });

    // "find me a doctor" — any time
    if (INTENT.book.test(t) || session.topic === 'doctor') {
        const fromWords = SPEC_WORDS.find(([, re]) => re.test(t))?.[0];
        const ks = session.complaints?.length ? session.complaints : detectComplaints(t);
        const key = fromWords || session.specialty?.key || (ks.length ? suggestSpecialty(ctx.p || { age: 30 }, ks, session.answers || {}, t).key : null);
        if (!key) return say({ role: 'ai', text: 'কী সমস্যার জন্য ডাক্তার লাগবে? এক লাইনে বলুন।', chips: ['জ্বর', 'শিশুর সমস্যা', 'চোখ', 'ত্বক'] });
        const offer = doctorOffer(st, key, cfg);
        if (!offer) return say({ role: 'ai', text: 'এই মুহূর্তে খালি সময়ের ডাক্তার পাইনি — পুরো লিস্টে পরের দিনের সময় আছে।', actions: [{ kind: 'link', label: 'ডাক্তার লিস্ট', to: cfg.findTo }] });
        return say({ role: 'ai', text: `${SPECIALTY_BN[key] || key} বিভাগের ডাক্তার — সবচেয়ে আগে যাঁর সময় খালি:${offer.card.fellBack ? ' (এই বিভাগে কেউ নেই, তাই মেডিসিন — দরকারে তিনি পাঠাবেন)' : ''}`, extra: offer.card, actions: offer.actions }, { specialty: { key, bn: SPECIALTY_BN[key] || key }, ...(session.topic === 'doctor' && !session.title ? { title: `${SPECIALTY_BN[key] || key} ডাক্তার খোঁজা` } : {}) });
    }

    // a page / shop chat that is not about health or a medicine: never guess — say so, offer a person
    if ((session.topic === 'page' || session.topic === 'shop' || session.topic === 'biz') && !detectComplaints(t).length) return say(unknownMessage(cfg));

    // ---- health conversation
    const p = ctx.p || session.guest || { age: 30, sex: 'M' };
    let answers = { ...(session.answers || {}) };
    let complaints = [...(session.complaints || [])];
    const patch = {};
    // profile facts are never asked again (allergy, long-term illness, medicines, pregnancy)
    const pre = ctx.p ? prefillFromProfile(ctx.p, { meds: ctx.meds }) : { a: {}, skip: [] };
    const fill = () => {
        for (const [k, v] of Object.entries(pre.a)) if (answers[k] === undefined) answers[k] = v;
    };

    // follow-up of an earlier talk (or the same talk days later): "ভালো / একই / খারাপ"
    if (session.followOf && !complaints.length) {
        const prev = (st.ai_sessions || []).find((s) => s.id === session.followOf);
        if (prev) {
            complaints = [...prev.complaints];
            answers = { ...(prev.answers || {}) };
            patch.complaints = complaints;
            patch.firstText = prev.firstText;
            patch.since = prev.updatedAt;
        }
    }
    if ((session.followOf || session.result) && complaints.length && !detectComplaints(t).length) {
        if (INTENT.better.test(t)) return say({ role: 'ai', text: 'ভালো খবর! আলাপটা "ভালো হয়েছে" হিসেবে রাখলাম। আবার কিছু হলে এখানেই লিখবেন।', chips: [] }, { ...patch, status: 'done' });
        if (INTENT.worse.test(t)) answers.worse = 'yes';
        // still the same days later → the problem is that many days older (a fever on day 4 is no longer "home care")
        if (INTENT.same.test(t) || INTENT.worse.test(t)) {
            const since = patch.since || session.since || session.updatedAt;
            const extra = Math.max(0, Math.floor((Date.now() - new Date(since)) / dayMs));
            if (answers.duration !== undefined && extra) answers.duration = Number(answers.duration) + extra;
            fill();
            const res = resultMessage(st, { ...session, answers, complaints, firstText: session.firstText || patch.firstText }, ctx, cfg, t);
            return say({ ...res.msg, text: `আগের তথ্যের সঙ্গে আজকের অবস্থা মিলিয়ে নতুন করে দেখলাম (${extra ? `এখন ${bn(answers.duration)} দিন` : 'আজ'}):` }, {
                ...patch, answers, complaints, pending: null, level: res.urgency, specialty: res.specialty ? { key: res.specialty.key, bn: res.specialty.bn } : session.specialty || null,
                result: { level: res.urgency, reasons: res.msg.card?.reasons || [] }, status: res.urgency === 'red' || res.urgency === 'yellow' ? 'doctor' : 'open', since: now(),
            });
        }
    }

    // the answer to the question asked last
    if (session.pending) {
        const q = QUESTIONS.find((x) => x.key === session.pending);
        const v = q ? parseAnswer(q, t) : undefined;
        if (q && v !== undefined) answers[q.key] = v;
        else if (q && !detectComplaints(t).length && !INTENT.why.test(t)) return say({ role: 'ai', text: `বুঝতে পারিনি — ${q.pt && cfg.mode === 'patient' ? q.pt : q.text}`, chips: QUICK[q.type] || [] });
    }
    // anything new they mention ("কাশিও আছে", "২ দিন, ১০১")
    const more = detectComplaints(t).filter((k) => !complaints.includes(k));
    complaints = [...complaints, ...more];
    const said = answersFromText(t).a;
    for (const [k, v] of Object.entries(said)) if (answers[k] === undefined) answers[k] = v;
    if (!session.firstText && complaints.length) patch.firstText = t;

    if (!complaints.length) {
        if (INTENT.why.test(t) && session.result) return say({ role: 'ai', text: 'আগের ফলাফলে কারণগুলো দেখানো আছে। নতুন কোনো লক্ষণ থাকলে লিখুন, আবার মিলিয়ে দেখব।' });
        return say({ role: 'ai', text: 'সমস্যাটা আরেকটু খুলে বলুন — কোথায়, কেমন লাগছে, কত দিন ধরে? যেমন "৩ দিন ধরে জ্বর আর কাশি"।', chips: COMPLAINTS.slice(0, 6).map((c) => c.label) }, patch);
    }

    fill();

    // after a result: "কেন" / "ঘরে কী করব" are answered from the result, new symptoms re-run it
    // (an earlier "খারাপ" answer — e.g. a case opened after a bad follow-up — must not block these plain explanations)
    if (session.result && !more.length) {
        if (INTENT.why.test(t)) {
            const causes = [...new Set(complaints.flatMap((k) => CAUSES[k] || []))];
            const found = (session.result.reasons || []).filter(Boolean);
            return say({ role: 'ai', text: `${causes.length ? `সম্ভাব্য কারণ (নিশ্চিত নয় — ডাক্তার পরীক্ষা করে বলবেন):\n• ${causes.join('\n• ')}` : 'এই লক্ষণ থেকে কারণ বলা যাচ্ছে না — ডাক্তার পরীক্ষা করে বলবেন।'}${found.length ? `\n\nউত্তরে যা পেয়েছি: ${found.join(', ')}।` : ''}`, chips: ['ডাক্তার বুক করে দাও', 'ঘরে কী করব?'] }, { answers, complaints });
        }
        if (/ঘরে|কী করব|কি করব/.test(t)) return say({ role: 'ai', text: `ঘরে যা করবেন:\n• ${assess({ mode: 'patient', p, complaints, a: answers }).advice.join('\n• ')}`, chips: ['কখন ডাক্তার দেখাব?'] }, { answers, complaints });
        if (/কখন ডাক্তার/.test(t)) return say({ role: 'ai', text: `এগুলো হলে দেরি না করে ডাক্তার দেখান:\n• ${assess({ mode: 'patient', p, complaints, a: answers }).danger.join('\n• ')}`, chips: ['ডাক্তার বুক করে দাও'] }, { answers, complaints });
    }

    const q = nextQuestion(complaints, p, answers, pre.skip);
    const redHit = Object.keys(answers).some((k) => QUESTIONS.find((x) => x.key === k)?.red && (QUESTIONS.find((x) => x.key === k).inverse ? answers[k] === 'no' : answers[k] === 'yes'));
    if (q && !redHit) {
        return say(
            { role: 'ai', text: (more.length && session.complaints?.length ? `${complaintLabel(more)} — এটাও লিখে রাখলাম। ` : '') + ((cfg.mode === 'patient' && q.pt) || q.text), chips: QUICK[q.type] || [] },
            { ...patch, answers, complaints, pending: q.key, title: session.title || `${ctx.p ? `${ctx.p.name} · ` : ''}${complaintLabel(complaints)}` },
        );
    }
    const res = resultMessage(st, { ...session, answers, complaints, firstText: session.firstText || patch.firstText }, ctx, cfg, t);
    return say(res.msg, {
        ...patch, answers, complaints, pending: null,
        level: res.urgency, specialty: res.specialty ? { key: res.specialty.key, bn: res.specialty.bn } : session.specialty || null,
        result: { level: res.urgency, reasons: res.msg.card?.reasons || [] },
        status: res.urgency === 'red' || res.urgency === 'yellow' ? 'doctor' : 'open',
        title: session.title || `${ctx.p ? `${ctx.p.name} · ` : ''}${complaintLabel(complaints)}`,
    });
}
