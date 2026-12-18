// AI conversations, ChatGPT-style sessions (owner 2026-11-17): every portal keeps its own list, each session is about
// one thing (a patient's problem, a medicine, a doctor search) and can be reopened and continued. A health session
// that reaches a result becomes / updates the patient's Care Case — so booking, the doctor's view and the Rx link stay.
// Real build: ai_conversations (+ ai_messages, ai_memory_summaries) — docs/backend/changes-2026-11-17.md §18c.

import { aiTurn, greeting } from '../../lib/ai/engine';
import { SPECIALTY_BN, complaintLabel, detectComplaints } from '../../lib/careEngine';

const at = (daysAgo, h = 10, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

// নমুনা conversations — written like real ones so every portal opens with history to continue.
const SEED = () => [
    {
        id: 'AIS-1', portal: 'patient', by: 'pt:pt3', topic: 'health', patientId: 'pt5', self: false, title: 'Abul Kashem · মাথাব্যথা', status: 'doctor', level: 'yellow',
        complaints: ['headache'], answers: { duration: 5, stiffNeck: 'no', vomiting: 'no', worse: 'yes' }, firstText: 'বাবার ৫ দিন ধরে মাথাব্যথা, মাঝে মাঝে মাথা ঘোরে',
        specialty: { key: 'Medicine', bn: 'মেডিসিন' }, result: { level: 'yellow', reasons: ['দিন দিন খারাপ হচ্ছে'] }, at: at(9, 20), updatedAt: at(9, 20, 6), demo: true,
        messages: [
            { role: 'ai', at: at(9, 20), text: 'Abul Kashem-এর কী সমস্যা হচ্ছে? নিজের ভাষায় লিখুন বা 🎤 চেপে বলুন।' },
            { role: 'user', at: at(9, 20, 1), text: 'বাবার ৫ দিন ধরে মাথাব্যথা, মাঝে মাঝে মাথা ঘোরে' },
            { role: 'ai', at: at(9, 20, 2), text: 'হঠাৎ খুব তীব্র মাথাব্যথা, ঘাড় শক্ত বা অজ্ঞান ভাব?', chips: ['হ্যাঁ', 'না'] },
            { role: 'user', at: at(9, 20, 3), text: 'না' },
            { role: 'ai', at: at(9, 20, 4), text: 'দিন দিন খারাপ হচ্ছে?', chips: ['হ্যাঁ', 'না'] },
            { role: 'user', at: at(9, 20, 5), text: 'হ্যাঁ' },
            {
                role: 'ai', at: at(9, 20, 6), text: 'Abul Kashem-এর কথা শুনে যা বুঝলাম:',
                card: {
                    type: 'result', level: 'yellow', levelBn: 'ডাক্তার দেখান', emoji: '🟠', why: 'ঘরে যত্নে শেষ করা ঠিক হবে না — আজ বা কালকের মধ্যে ডাক্তার দেখান। অনলাইনেই দেখানো যায়।',
                    reasons: ['দিন দিন খারাপ হচ্ছে', 'উচ্চ রক্তচাপ ও ডায়াবেটিস আছে'], causes: ['রক্তচাপ বেশি — বয়স ৪০-এর বেশি হলে মেপে দেখুন', 'ঘুম কম, পানি কম খাওয়া বা টেনশন', 'মাইগ্রেন'],
                    advice: ['পর্যাপ্ত ঘুম ও পানি', 'রক্তচাপ মেপে লিখে রাখুন'], danger: ['হঠাৎ তীব্র মাথাব্যথা', 'কথা জড়িয়ে যাওয়া বা একপাশ দুর্বল', 'অজ্ঞান হয়ে যাওয়া'],
                    specialty: { bn: 'মেডিসিন', why: 'মাথাব্যথা — মেডিসিনের ডাক্তার প্রথমে দেখেন, দরকার হলে বিশেষজ্ঞের কাছে পাঠান' }, otc: [],
                },
                chips: ['ডাক্তার বুক করে দাও', 'কেন এমন হচ্ছে?'],
            },
        ],
    },
    {
        id: 'AIS-2', portal: 'patient', by: 'pt:pt3', topic: 'health', patientId: 'pt4', self: false, title: 'Ayaan · জ্বর, কাশি', status: 'open', level: 'green',
        complaints: ['fever', 'cough'], answers: { duration: 2, temp: 100, breath: 'no', bleeding: 'no', rash: 'no' }, firstText: 'ছেলের ২ দিন ধরে জ্বর আর কাশি, ১০০',
        specialty: { key: 'Pediatrics', bn: 'শিশু' }, result: { level: 'green', reasons: ['কোনো বিপদচিহ্ন পাওয়া যায়নি'] }, at: at(2, 9), updatedAt: at(2, 9, 5), demo: true,
        messages: [
            { role: 'ai', at: at(2, 9), text: 'Ayaan-এর কী সমস্যা হচ্ছে? নিজের ভাষায় লিখুন বা 🎤 চেপে বলুন।' },
            { role: 'user', at: at(2, 9, 1), text: 'ছেলের ২ দিন ধরে জ্বর আর কাশি, ১০০' },
            { role: 'ai', at: at(2, 9, 2), text: 'শ্বাসকষ্ট হচ্ছে?', chips: ['হ্যাঁ', 'না', 'জানি না'] },
            { role: 'user', at: at(2, 9, 3), text: 'না' },
            { role: 'ai', at: at(2, 9, 4), text: 'নাক / দাঁতের মাড়ি দিয়ে রক্ত, বা কালো পায়খানা?', chips: ['হ্যাঁ', 'না'] },
            { role: 'user', at: at(2, 9, 4), text: 'না' },
            {
                role: 'ai', at: at(2, 9, 5), text: 'Ayaan-এর কথা শুনে যা বুঝলাম:',
                card: {
                    type: 'result', level: 'green', levelBn: 'ঘরে যত্ন', emoji: '🟢', why: 'কোনো বিপদচিহ্ন পাওয়া যায়নি। ঘরে যত্নে সাধারণত ভালো হয়ে যায়। ওষুধ লাগলে কাছের ফার্মেসিতে ফার্মাসিস্টের সাথে কথা বলুন — নিজে নিজে ওষুধ শুরু করবেন না।',
                    reasons: ['কোনো বিপদচিহ্ন পাওয়া যায়নি'], causes: ['ভাইরাল জ্বর — সবচেয়ে বেশি হয়', 'ঠান্ডা লাগা / ভাইরাল'], advice: ['প্রচুর পানি, ডাবের পানি বা খাবার স্যালাইন খান', 'বিশ্রাম নিন, হালকা কাপড় পরুন'],
                    danger: ['জ্বর ৩ দিনের বেশি থাকা', 'শ্বাসকষ্ট', 'শিশু নিস্তেজ হয়ে যাওয়া / দুধ না খাওয়া'], specialty: { bn: 'শিশু', why: 'বয়স ১২-র কম — শিশু বিশেষজ্ঞ ওজন আর বয়স মিলিয়ে ওষুধ দেন' }, otc: [],
                },
                chips: ['কেন এমন হচ্ছে?', 'কখন ডাক্তার দেখাব?'],
            },
        ],
    },
    {
        id: 'AIS-3', portal: 'pharmacy', by: 'ph:shifa', topic: 'health', patientId: 'pt1', title: 'Abdul Karim · অ্যাসিডিটি', status: 'open', level: 'review',
        complaints: ['acidity'], answers: { duration: 4, blackStool: 'no', chestPain: 'no', vomiting: 'no' }, firstText: '৪ দিন ধরে গ্যাস আর বুক জ্বালা',
        result: { level: 'review', reasons: ['দীর্ঘমেয়াদি রোগ: ডায়াবেটিস'] }, at: at(6, 18), updatedAt: at(6, 18, 4), demo: true,
        messages: [
            { role: 'ai', at: at(6, 18), text: 'Abdul Karim কী সমস্যার কথা বলছেন? যেভাবে বলছেন সেভাবেই লিখুন।' },
            { role: 'user', at: at(6, 18, 1), text: '৪ দিন ধরে গ্যাস আর বুক জ্বালা' },
            { role: 'ai', at: at(6, 18, 2), text: 'বুকে ব্যথা বা চাপ লাগছে?', chips: ['হ্যাঁ', 'না'] },
            { role: 'user', at: at(6, 18, 3), text: 'না' },
            {
                role: 'ai', at: at(6, 18, 4), text: 'Abdul Karim-এর কথা শুনে যা বুঝলাম:',
                card: {
                    type: 'result', level: 'review', levelBn: 'ফার্মাসিস্ট দেখবেন', emoji: '🟡', why: 'OTC দেওয়া যায়, কিন্তু ডোজ ও অন্য ওষুধের সাথে মিল ফার্মাসিস্টকে যাচাই করতে হবে।',
                    reasons: ['দীর্ঘমেয়াদি রোগ: ডায়াবেটিস', 'Penicillin-এ অ্যালার্জি'], causes: ['অনিয়মিত খাওয়া, তেল-মশলা', 'ব্যথার ওষুধ খালি পেটে খাওয়া'], advice: ['তেল-মশলা কম, রাতে দেরিতে খাবেন না'],
                    danger: ['কালো পায়খানা বা রক্তবমি', 'বুকে ব্যথা'], specialty: { bn: 'মেডিসিন', why: '২ সপ্তাহের বেশি হলে মেডিসিনের ডাক্তার' }, otc: [{ brand: 'Seclo 20', why: 'অম্বল — Omeprazole' }],
                },
                chips: ['কেন এমন হচ্ছে?', 'কখন ডাক্তার দেখাব?'],
            },
        ],
    },
    {
        id: 'AIS-4', portal: 'doctor', by: 'doc:d1', topic: 'health', patientId: 'pt5', title: 'Abul Kashem · মাথাব্যথা', status: 'open', level: 'yellow',
        complaints: ['headache'], answers: { duration: 6, stiffNeck: 'no', worse: 'yes' }, firstText: '৬ দিন মাথাব্যথা, BP 160/100', at: at(8, 17), updatedAt: at(8, 17, 3), demo: true,
        result: { level: 'yellow', reasons: ['দিন দিন খারাপ হচ্ছে'] },
        messages: [
            { role: 'ai', at: at(8, 17), text: 'Abul Kashem (৬৮ বছর) — সমস্যাটা লিখুন। আমি আগের ইতিহাস মিলিয়ে বাকি প্রশ্ন, বিপদচিহ্ন আর কী পরীক্ষা লাগতে পারে দেখাব।' },
            { role: 'user', at: at(8, 17, 1), text: '৬ দিন মাথাব্যথা, BP 160/100, ঘাড় শক্ত না' },
            {
                role: 'ai', at: at(8, 17, 3), text: 'Abul Kashem-এর তথ্য মিলিয়ে সারাংশ — সিদ্ধান্ত আপনার।',
                card: {
                    type: 'clinical', level: 'yellow', levelBn: 'ডাক্তার দেখান', emoji: '🟠', summary: '৬৮ বছর পুরুষ, মাথাব্যথা · ৬ দিন · ফলাফল: ডাক্তার দেখান — দিন দিন খারাপ হচ্ছে।',
                    reasons: ['দিন দিন খারাপ হচ্ছে'], history: 'বুকিংয়ের সাথে রোগী আগের দিনের AI চেকের সারাংশ শেয়ার করেছেন (মেডিসিন দেখাতে বলা হয়েছিল) — পুরো চ্যাট নয়।',
                    differentials: ['রক্তচাপ বেশি (BP 160/100)', 'টেনশন-টাইপ মাথাব্যথা', 'মাইগ্রেন'], tests: ['রক্তচাপ আবার মাপুন', 'RBS (ডায়াবেটিস আছে)', 'চোখের পাওয়ার'],
                    missing: ['বমি', 'চলমান ওষুধ নিয়মিত কিনা'], safety: ['চলমান: Amlodipine, Metformin — interaction দেখুন'],
                },
                actions: [{ kind: 'link', label: 'প্রেসক্রিপশন লিখুন', to: '/doctor/rx/new?patient=pt5' }],
            },
        ],
    },
];

/** A short code the patient tells the pharmacy / doctor ("ফার্মেসি বা ডাক্তারকে দেখান") — no 0/O or 1/I mix-ups. */
const newShareCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

export default {
    seed: () => ({ ai_sessions: SEED() }),
    actions: ({ setState, getState, notify, nextId }) => {
        /** Health result → the patient's Care Case (created once, then updated) so booking / doctor / Rx stay linked. */
        const toCase = (s, sess, cfg) => {
            if (sess.topic !== 'health' || !sess.patientId || !sess.result) return { careCases: s.careCases, caseId: sess.caseId };
            const id = sess.caseId || nextId('CC');
            const lv = sess.result.level;
            const status = lv === 'red' ? 'referral' : lv === 'yellow' ? 'awaiting_doctor' : cfg.key === 'patient' ? 'ai' : cfg.key === 'pharmacy' ? 'pharmacist' : 'doctor';
            const row = {
                patientId: sess.patientId, openedBy: cfg.caseBy || cfg.by, mode: cfg.mode, status, urgency: lv, complaint: sess.firstText || complaintLabel(sess.complaints),
                complaints: sess.complaints, answers: sess.answers, reasons: sess.result.reasons, specialty: sess.specialty?.key, aiSessionId: sess.id,
            };
            const exists = (s.careCases || []).some((c) => c.id === id);
            const log = { at: new Date().toISOString(), text: `AI আলাপ: ${complaintLabel(sess.complaints)} — ${lv}` };
            // an existing case (AI opened from the case drawer) keeps its owner and step — only the findings update; red always escalates
            const careCases = exists
                ? s.careCases.map((c) => (c.id === id ? { ...c, complaints: row.complaints, answers: row.answers, reasons: row.reasons, urgency: lv, specialty: row.specialty || c.specialty, aiSessionId: sess.id, ...(lv === 'red' && !['closed', 'referred'].includes(c.status) ? { status: 'referral' } : {}), timeline: [...(c.timeline || []), log] } : c))
                : [{ id, openedAt: new Date().toISOString(), timeline: [log], attachments: [], ...(cfg.key === 'patient' ? { shareCode: newShareCode() } : {}), ...row }, ...(s.careCases || [])];
            return { careCases, caseId: id };
        };

        const acts = {
            /**
             * New session. ctx = { topic, patientId?, caseId? (open from a case), self?, followOf? (continue an earlier problem), guest? }.
             * `cfg` = the portal's AI settings (lib/ai/portals.js). Returns the session id.
             */
            ai_start: (cfg, ctx = {}) => {
                const id = nextId('AIS');
                const t = new Date().toISOString();
                const sess = { id, portal: cfg.key, by: cfg.by, topic: ctx.topic || 'health', page: ctx.page || null, patientId: ctx.patientId || null, self: !!ctx.self, followOf: ctx.followOf || null, title: '', status: 'open', complaints: [], answers: {}, messages: [], at: t, updatedAt: t };
                // opened from a case (Care Desk / doctor): the case's answers come along — nobody types them again (ai-agent.md §১০.৩)
                const cs = ctx.caseId && (getState().careCases || []).find((c) => c.id === ctx.caseId);
                if (cs) {
                    // older cases keep Bangla words ("জ্বর") — the engine works on keys (fever)
                    const keys = (cs.complaints || []).length && cs.complaints.every((k) => /^[a-z_]+$/.test(k)) ? cs.complaints : detectComplaints([cs.complaint, ...(cs.complaints || [])].join(' '));
                    Object.assign(sess, {
                        caseId: cs.id, patientId: cs.patientId, complaints: keys, answers: cs.answers || {}, firstText: cs.complaint,
                        result: keys.length ? { level: cs.urgency, reasons: cs.reasons || [] } : undefined, level: cs.urgency,
                        specialty: cs.specialty ? { key: cs.specialty, bn: SPECIALTY_BN[cs.specialty] || cs.specialty } : null, title: `${(getState().patients || []).find((p) => p.id === cs.patientId)?.name || 'রোগী'} · ${cs.complaint || complaintLabel(cs.complaints || [])}`,
                    });
                }
                const first = { ...greeting(getState(), sess, cfg), at: t };
                setState((s) => ({ ...s, ai_sessions: [{ ...sess, messages: [first] }, ...(s.ai_sessions || [])] }));
                return id;
            },

            /**
             * "মানুষের সাথে কথা বলুন" — the AI could not answer: a support ticket with the question (Admin → সাপোর্ট);
             * the chat says so. POST /ai/sessions/{id}/handoff
             */
            /** Admin: switch a page's ✨ questions on / off (lib/ai/pages.js). PUT /admin/ai/pages/{key} */
            adm_setAiPage: (key, on) => {
                setState((s) => ({ ...s, adm_aiPages: { ...(s.adm_aiPages || {}), [key]: !!on } }));
                notify(on ? 'এই পেজে AI-এর প্রশ্ন চালু' : 'এই পেজে AI-এর প্রশ্ন বন্ধ — সাধারণ AI খুলবে');
            },

            /** Patient app "ফার্মেসি বা ডাক্তারকে দেখান": the case code (made once). Only the answers are shared, never the chat. */
            ai_caseCode: (caseId) => {
                const c = (getState().careCases || []).find((x) => x.id === caseId);
                if (!c) return null;
                if (c.shareCode) return c.shareCode;
                const code = newShareCode();
                setState((s) => ({ ...s, careCases: s.careCases.map((x) => (x.id === caseId ? { ...x, shareCode: code } : x)) }));
                return code;
            },

            ai_handoff: (cfg, id) => {
                const s0 = (getState().ai_sessions || []).find((x) => x.id === id);
                if (!s0 || s0.handoff) return;
                const q = [...s0.messages].reverse().find((m) => m.role === 'user')?.text || 'AI-তে প্রশ্ন';
                const t = new Date().toISOString();
                const who = cfg.key === 'patient' ? 'রোগী (অ্যাপ)' : cfg.key === 'pharmacy' ? 'Shifa Pharmacy' : cfg.key;
                const tk = { id: nextId('TK'), org: who, subject: `AI উত্তর দিতে পারেনি: ${q.slice(0, 60)}`, priority: 'medium', status: 'open', at: t, fromAi: id, messages: [{ by: who, at: t, text: q }] };
                setState((s) => ({
                    ...s,
                    adm_tickets: [tk, ...(s.adm_tickets || [])],
                    ai_sessions: (s.ai_sessions || []).map((x) => (x.id === id ? { ...x, handoff: tk.id, updatedAt: t, messages: [...x.messages, { role: 'ai', at: t, text: `আপনার প্রশ্ন আমাদের সাপোর্টে পাঠানো হয়েছে (${tk.id})। উত্তর অ্যাপে আসবে — সাধারণত কয়েক ঘণ্টার মধ্যে।`, source: 'সাপোর্ট টিকিট' }] } : x)),
                }));
                notify('সাপোর্টে পাঠানো হয়েছে — উত্তর অ্যাপে আসবে');
            },

            /** One message from the person → the AI's answer (POST /ai/sessions/{id}/messages). */
            ai_send: (cfg, id, text) => {
                const s0 = getState();
                const sess = (s0.ai_sessions || []).find((x) => x.id === id);
                if (!sess || !String(text || '').trim()) return;
                const t = new Date().toISOString();
                const mine = { role: 'user', text: String(text).trim(), at: t };
                const turn = aiTurn(s0, { ...sess, messages: [...sess.messages, mine] }, text, cfg);
                setState((s) => {
                    let next = null;
                    const ai_sessions = s.ai_sessions.map((x) => {
                        if (x.id !== id) return x;
                        next = { ...x, ...turn.patch, messages: [...x.messages, mine, ...turn.messages], updatedAt: new Date().toISOString() };
                        return next;
                    });
                    const c = next ? toCase(s, next, cfg) : { careCases: s.careCases };
                    return { ...s, careCases: c.careCases, ai_sessions: c.caseId ? ai_sessions.map((x) => (x.id === id ? { ...x, caseId: c.caseId } : x)) : ai_sessions };
                });
            },

            /**
             * Reopening an earlier health talk (ChatGPT-style: the same thread goes on). Some hours later the AI asks
             * first how the person is now; `since` = when it was last talked about, so "একই রকম" adds those days.
             */
            ai_resume: (id) => {
                const s0 = (getState().ai_sessions || []).find((x) => x.id === id);
                if (!s0 || s0.topic !== 'health' || s0.status === 'done' || !s0.complaints?.length || Date.now() - new Date(s0.updatedAt) < 6 * 3600e3) return;
                const d = Math.floor((Date.now() - new Date(s0.updatedAt)) / 864e5);
                const when = d <= 0 ? 'আজ আগে' : d === 1 ? 'গতকাল' : `${String(d).replace(/\d/g, (x) => '০১২৩৪৫৬৭৮৯'[x])} দিন আগে`;
                const own = s0.portal === 'patient';
                const msg = { role: 'ai', at: new Date().toISOString(), text: `${own ? 'আবার এলেন' : 'আবার দেখছেন'} — ${when} ${complaintLabel(s0.complaints)} নিয়ে কথা হয়েছিল। ${own ? 'এখন কেমন আছেন?' : 'রোগী এখন কেমন আছেন?'}`, chips: ['ভালো হয়েছে', 'একই রকম', 'আরও খারাপ হয়েছে'] };
                setState((s) => ({ ...s, ai_sessions: s.ai_sessions.map((x) => (x.id === id ? { ...x, since: x.updatedAt, messages: [...x.messages, msg], updatedAt: msg.at } : x)) }));
            },

            /** "ভালো হয়েছে" / reopen. */
            ai_setStatus: (id, status) => {
                setState((s) => ({ ...s, ai_sessions: (s.ai_sessions || []).map((x) => (x.id === id ? { ...x, status, updatedAt: new Date().toISOString() } : x)) }));
                if (status === 'done') notify('আলাপটা "ভালো হয়েছে" হিসেবে রাখা হলো');
            },
        };
        return acts;
    },
};
