// Slice owned by: Agent Q — Health Community v4 "new spaces & admin" (Care Circle, Local Demand, Safety, moderation rules, pulse).
// Contract: seed() returns NEW state keys (prefix cp_); actions(api) returns functions. api = { setState, getState, notify, nextId }.
// Reads com_* / patients / prescriptions / appointments / requests / networkPharmacies — never copies them.
// Keys:
//   cp_circles     private Care Circles (family / caregivers, max 10 members). Only members see a circle.
//                  { id, name, emoji, patientKey ('pt:pt5' or null), patientName, ownerKey, at,
//                    members:[{ id, key?, name, phone (masked), role: patient|carer|family, status: joined|invited, at }],
//                    chat:[{ id, by (key), name, text, at }],
//                    todos:[{ id, text, kind: medicine|doctor|other, due?, done, by, at }],
//                    questions:[{ id, text, by, at, asked }],
//                    consent:{ rx, appts, at, by } }   ← patient (or guardian) lets the circle see Rx / appointments read-only
//   cp_fakeMeds    fallback fake / substandard medicine reports (used beside com_posts type 'fake_med' from Agent P)
//                  { id, medicine, medicineId?, batch, area, phName (PRIVATE until confirmed), problem, by, at, status: checking|confirmed|wrong }
//   cp_searches    area-level "searched but not found" counts this week (aggregate, never per person) { area, medicineId?, name, count }
//   cp_specialtyAsks area-level doctor specialties people ask for { area, specialty, count }
//   cp_rules       moderation rules { autoHide, newMemberApproval, newMemberPosts, blockedWords:[], doctorClaimBadge }
//   cp_bans        { [authorKey]: { at, reason } } members banned from the community
//   cp_pulse       seeded history for aggregates { reportsBase:[7 numbers, oldest→today], activeBase, firstAnswerBaseMins }
//   cp_dgdaGenuine demo list of batch codes the DGDA SMS check answers "আসল" for

const ago = (mins) => new Date(Date.now() - mins * 60000).toISOString();

/* ---------- area helpers (area-level only — never a person or exact address) ---------- */

export const AREA_GROUPS = [
    { id: 'Mirpur', bn: 'মিরপুর' },
    { id: 'Pallabi', bn: 'পল্লবী' },
    { id: 'Uttara', bn: 'উত্তরা' },
    { id: 'Kazipara', bn: 'কাজীপাড়া' },
    { id: 'Rangpur', bn: 'রংপুর' },
];
export const areaBn = (id) => AREA_GROUPS.find((a) => a.id === id)?.bn || id;

/** 'Mirpur 10, Senpara' → 'Mirpur', 'Mithapukur, Rangpur' → 'Rangpur'. */
export function areaOf(a = '') {
    const s = String(a);
    if (/Pallabi/i.test(s)) return 'Pallabi';
    if (/Mirpur/i.test(s)) return 'Mirpur';
    if (/Uttara/i.test(s)) return 'Uttara';
    if (/Kazipara|Kallyanpur/i.test(s)) return 'Kazipara';
    if (/Rangpur|Mithapukur/i.test(s)) return 'Rangpur';
    if (/Chattogram/i.test(s)) return 'Chattogram';
    return 'Dhaka';
}

/* ---------- fake medicine reports (merged: P's com_posts fake_med + our own cp_fakeMeds) ---------- */

export const FAKE_STATUS = {
    checking: { label: 'যাচাই হচ্ছে', tone: 'amber' },
    confirmed: { label: 'নিশ্চিত — নকল/ভেজাল', tone: 'red' },
    wrong: { label: 'ভুল রিপোর্ট', tone: 'slate' },
};

const norm = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, '');

/** One list of fake-medicine reports, whichever slice holds them. */
export function fakeReports(st) {
    const fromPosts = (st.com_posts || [])
        .filter((p) => p.type === 'fake_med' && p.status !== 'removed')
        .map((p) => {
            const f = p.fake || {};
            const status = f.status || 'checking';
            return {
                id: p.id, source: 'post', medicine: f.medicine || p.medicine || p.title, medicineId: f.medicineId ?? p.medicineId, batch: f.batch || p.batch || '—',
                area: f.phArea || f.area || p.area || '', phName: f.phName || p.phName || '', problem: f.problem || p.body || '', by: p.author, at: p.at, status,
            };
        });
    const own = (st.cp_fakeMeds || []).map((r) => ({ ...r, source: 'cp' }));
    return [...fromPosts, ...own].map((r) => ({ ...r, key: `${norm(r.medicine)}|${norm(r.batch)}` })).sort((a, b) => b.at.localeCompare(a.at));
}

/** Same medicine + batch reported by several people → one group (3+ = strong signal). */
export function fakeGroups(st) {
    const map = new Map();
    for (const r of fakeReports(st)) {
        const g = map.get(r.key) || { key: r.key, medicine: r.medicine, batch: r.batch, reports: [], areas: new Set() };
        g.reports.push(r);
        g.areas.add(areaOf(r.area));
        map.set(r.key, g);
    }
    return [...map.values()].map((g) => {
        const s = g.reports.map((r) => r.status);
        const status = s.includes('confirmed') ? 'confirmed' : s.every((x) => x === 'wrong') ? 'wrong' : 'checking';
        return { ...g, areas: [...g.areas], status, latest: g.reports[0].at };
    });
}

/* ---------- local demand (area aggregates) ---------- */

const TAG_SPECIALTY = {
    Child: 'শিশু বিশেষজ্ঞ', Fever: 'মেডিসিন', Diabetes: 'ডায়াবেটিস ও হরমোন', "Women's Health": 'গাইনি', Gynecology: 'গাইনি',
    'Mental Wellness': 'মানসিক স্বাস্থ্য', Sleep: 'মানসিক স্বাস্থ্য', Senior: 'মেডিসিন', 'Blood Pressure': 'হৃদরোগ', Gastric: 'গ্যাস্ট্রো-লিভার', Dengue: 'মেডিসিন',
};

/**
 * Area demand: medicines searched/asked but not found, specialties people ask for, active alerts.
 * Sources: cp_searches (search log aggregate), com_posts med_avail, the pharmacy's own customer `requests` (Shifa, Mirpur).
 */
export function areaDemand(st, area) {
    const meds = new Map();
    const add = (medicineId, name, n) => {
        const k = medicineId != null ? `m${medicineId}` : `n${norm(name)}`;
        const row = meds.get(k) || { k, medicineId: medicineId ?? null, name, count: 0 };
        row.count += n;
        meds.set(k, row);
    };
    for (const s of st.cp_searches || []) if (s.area === area) add(s.medicineId, s.name, s.count);
    for (const p of st.com_posts || []) {
        if (p.type !== 'med_avail' || p.status !== 'live' || areaOf(p.area) !== area) continue;
        const m = st.medicineById?.(p.medicineId);
        add(p.medicineId ?? null, m?.brand || p.title, 1 + (p.helpful?.length || 0));
    }
    const shifa = (st.networkPharmacies || []).find((x) => x.live);
    if (shifa && areaOf(shifa.area) === area) {
        for (const r of st.requests || []) if (['requested', 'planned'].includes(r.status)) add(r.medicineId, r.name, r.qty > 3 ? 2 : 1);
    }
    for (const row of meds.values()) if (row.medicineId != null) row.name = st.medicineById?.(row.medicineId)?.brand || row.name;

    const spec = new Map();
    for (const s of st.cp_specialtyAsks || []) if (s.area === area) spec.set(s.specialty, (spec.get(s.specialty) || 0) + s.count);
    for (const p of st.com_posts || []) {
        if (p.status !== 'live' || areaOf(p.area) !== area || !['question', 'need_support', 'experience'].includes(p.type)) continue;
        const sp = (p.tags || []).map((t) => TAG_SPECIALTY[t]).find(Boolean);
        if (sp) spec.set(sp, (spec.get(sp) || 0) + 1);
    }
    const alerts = (st.com_alerts || []).filter((a) => a.status === 'approved' && areaOf(a.area) === area);
    return {
        medicines: [...meds.values()].sort((a, b) => b.count - a.count),
        specialties: [...spec.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
        alerts,
    };
}

/** Text checked against moderation rules (demo of what the real post pipeline would do). */
export function ruleHits(text, rules) {
    const t = String(text || '').toLowerCase();
    const hits = [];
    for (const w of rules?.blockedWords || []) if (w && t.includes(w.toLowerCase())) hits.push(`নিষিদ্ধ শব্দ: "${w}"`);
    if (/01[3-9]\d{2}[-\s]?\d{6}/.test(t.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)))) hits.push('ফোন নম্বর (Spam হতে পারে)');
    if (rules?.doctorClaimBadge && /(আমি|i am|i'm)\s*(একজন)?\s*(ডাক্তার|doctor|ডা\.)/i.test(text)) hits.push('ডাক্তার দাবি — Verified ব্যাজ ছাড়া চলবে না');
    return hits;
}

/* ---------- seed ---------- */

const circles = [
    {
        id: 'CC-1', name: 'আব্বার যত্ন', emoji: '👴', patientKey: 'pt:pt5', patientName: 'Abul Kashem', ownerKey: 'pt:pt3', at: ago(1440 * 40),
        members: [
            { id: 'M1', key: 'pt:pt5', name: 'Abul Kashem', phone: '01644-xxx-299', role: 'patient', status: 'joined', at: ago(1440 * 40) },
            { id: 'M2', key: 'pt:pt3', name: 'Nasrin Akter', phone: '01644-xxx-299', role: 'carer', status: 'joined', at: ago(1440 * 40) },
            { id: 'M3', name: 'রাশেদ (ভাই)', phone: '01712-xxx-845', role: 'family', status: 'joined', at: ago(1440 * 38) },
            { id: 'M4', name: 'শিল্পী (বোন, সৌদি আরব)', phone: '01819-xxx-204', role: 'family', status: 'invited', at: ago(1440 * 2) },
        ],
        chat: [
            { id: 'CM1', by: 'u:rashed', name: 'রাশেদ (ভাই)', text: 'আব্বার সকালের প্রেশার কত ছিল আজ?', at: ago(300) },
            { id: 'CM2', by: 'pt:pt3', name: 'Nasrin Akter', text: '১৩৮/৮৮। সুগার খালি পেটে ৮.৬। ওষুধ খেয়েছেন।', at: ago(280) },
            { id: 'CM3', by: 'u:rashed', name: 'রাশেদ (ভাই)', text: 'Bislol শেষ হয়ে আসছে, আমি শুক্রবার নিয়ে আসব ইনশাআল্লাহ।', at: ago(150) },
        ],
        todos: [
            { id: 'TD1', text: 'Bislol 2.5 — ৩০টা কিনতে হবে', kind: 'medicine', due: 'শুক্রবার', done: false, by: 'u:rashed', at: ago(150) },
            { id: 'TD2', text: 'Dr. Mahmudul Hasan — ভিডিও ফলো-আপ', kind: 'doctor', due: 'আজ রাত ৯:৪৫', done: false, by: 'pt:pt3', at: ago(1440) },
            { id: 'TD3', text: 'HbA1c টেস্ট করানো', kind: 'other', due: 'এই মাসে', done: false, by: 'pt:pt3', at: ago(1440 * 3) },
            { id: 'TD4', text: 'Comet 500 — ৬০টা কেনা হয়েছে', kind: 'medicine', done: true, by: 'pt:pt3', at: ago(1440 * 5) },
        ],
        questions: [
            { id: 'Q1', text: 'খালি পেটে সুগার ৮–৯ থাকছে — Comet-এর ডোজ কি বদলাতে হবে?', by: 'pt:pt3', at: ago(1440), asked: false },
            { id: 'Q2', text: 'রাতে পায়ে ঝিঁঝি ধরে — এটা কি ডায়াবেটিসের জন্য?', by: 'u:rashed', at: ago(600), asked: false },
            { id: 'Q3', text: 'প্রেশারের ওষুধ সকালে না রাতে?', by: 'pt:pt3', at: ago(1440 * 8), asked: true },
        ],
        consent: { rx: true, appts: true, at: ago(1440 * 39), by: 'pt:pt3' },
    },
    {
        id: 'CC-2', name: 'নিজের ডায়াবেটিস', emoji: '🩸', patientKey: 'pt:pt1', patientName: 'Abdul Karim', ownerKey: 'pt:pt1', at: ago(1440 * 12),
        members: [
            { id: 'M1', key: 'pt:pt1', name: 'Abdul Karim', phone: '01711-xxx-344', role: 'patient', status: 'joined', at: ago(1440 * 12) },
            { id: 'M2', name: 'রহিমা (স্ত্রী)', phone: '01913-xxx-560', role: 'carer', status: 'joined', at: ago(1440 * 12) },
        ],
        chat: [{ id: 'CM1', by: 'pt:pt1', name: 'Abdul Karim', text: 'আজ সন্ধ্যায় ডাক্তার দেখাতে যাচ্ছি।', at: ago(1440) }],
        todos: [{ id: 'TD1', text: 'Napa ও Seclo কিনতে হবে', kind: 'medicine', done: false, by: 'pt:pt1', at: ago(1440) }],
        questions: [],
        consent: { rx: false, appts: false },
    },
];

// Fallback only — real reports are com_posts type 'fake_med' (Agent P). Filled by cp_reportFake when that type is missing.
const fakeMeds = [];

const searches = [
    { area: 'Mirpur', medicineId: 8, name: 'Azithrocin 500', count: 46 },
    { area: 'Mirpur', medicineId: 7, name: 'Monas 10', count: 31 },
    { area: 'Mirpur', medicineId: 16, name: 'Rivotril 0.5', count: 18 },
    { area: 'Mirpur', medicineId: null, name: 'Insulin Mixtard 30', count: 22 },
    { area: 'Mirpur', medicineId: 13, name: 'Orsaline-N', count: 15 },
    { area: 'Pallabi', medicineId: 13, name: 'Orsaline-N', count: 38 },
    { area: 'Pallabi', medicineId: 12, name: 'Napa Syrup', count: 24 },
    { area: 'Pallabi', medicineId: 9, name: 'Comet 500', count: 11 },
    { area: 'Uttara', medicineId: 10, name: 'Bislol 2.5', count: 19 },
    { area: 'Uttara', medicineId: null, name: 'Insulin Mixtard 30', count: 27 },
    { area: 'Uttara', medicineId: 6, name: 'Fexo 120', count: 9 },
    { area: 'Kazipara', medicineId: 7, name: 'Monas 10', count: 14 },
    { area: 'Kazipara', medicineId: 8, name: 'Azithrocin 500', count: 12 },
    { area: 'Rangpur', medicineId: 12, name: 'Napa Syrup', count: 29 },
    { area: 'Rangpur', medicineId: 9, name: 'Comet 500', count: 17 },
    { area: 'Rangpur', medicineId: null, name: 'Zinc সিরাপ', count: 13 },
];

const specialtyAsks = [
    { area: 'Mirpur', specialty: 'শিশু বিশেষজ্ঞ', count: 34 }, { area: 'Mirpur', specialty: 'ডায়াবেটিস ও হরমোন', count: 28 }, { area: 'Mirpur', specialty: 'গাইনি', count: 21 }, { area: 'Mirpur', specialty: 'চর্মরোগ', count: 12 },
    { area: 'Pallabi', specialty: 'শিশু বিশেষজ্ঞ', count: 19 }, { area: 'Pallabi', specialty: 'মেডিসিন', count: 16 }, { area: 'Pallabi', specialty: 'হৃদরোগ', count: 8 },
    { area: 'Uttara', specialty: 'হৃদরোগ', count: 22 }, { area: 'Uttara', specialty: 'মানসিক স্বাস্থ্য', count: 14 }, { area: 'Uttara', specialty: 'গাইনি', count: 13 },
    { area: 'Kazipara', specialty: 'মেডিসিন', count: 11 }, { area: 'Kazipara', specialty: 'চর্মরোগ', count: 7 },
    { area: 'Rangpur', specialty: 'শিশু বিশেষজ্ঞ', count: 26 }, { area: 'Rangpur', specialty: 'গাইনি', count: 18 }, { area: 'Rangpur', specialty: 'মেডিসিন', count: 15 },
];

export const MAX_CIRCLE = 10;

export default {
    seed: () => ({
        cp_circles: circles,
        cp_fakeMeds: fakeMeds,
        cp_searches: searches,
        cp_specialtyAsks: specialtyAsks,
        cp_rules: {
            autoHide: 5,
            newMemberApproval: true,
            newMemberPosts: 2,
            blockedWords: ['ক্যাশ অন ডেলিভারি', 'ওষুধ বিক্রি', 'হোম ডেলিভারি দিচ্ছি', 'ইনবক্স করুন', 'whatsapp করুন'],
            doctorClaimBadge: true,
            // Trust thresholds: below dailyBelow → dailyPosts posts a day; links need linksFrom; helper invite at helperFrom.
            trust: { dailyPosts: 3, dailyBelow: 40, linksFrom: 50, helperFrom: 80 },
        },
        cp_bans: {},
        cp_pulse: { reportsBase: [4, 6, 3, 7, 5, 8, 2], activeBase: 1240, firstAnswerBaseMins: 48 },
        cp_dgdaGenuine: ['SQ-2401', 'BX-2290', 'AC-6012', 'RN-1120', 'IN-0815'],
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        const me = () => getState().com_me;
        const nameOf = (key) => {
            const s = getState();
            const [k, id] = String(key).split(':');
            if (k === 'pt') return s.patients.find((p) => p.id === id)?.name || 'সদস্য';
            if (k === 'doc') return s.doctors.find((d) => d.id === id)?.name || 'ডাক্তার';
            if (k === 'ph') return s.networkPharmacies.find((p) => p.id === id)?.name || 'ফার্মেসি';
            if (k === 'u') return (s.com_users || []).find((u) => u.id === id)?.name || 'সদস্য';
            return 'সদস্য';
        };
        const mapCircle = (id, fn) => setState((s) => ({ ...s, cp_circles: s.cp_circles.map((c) => (c.id === id ? fn(c) : c)) }));
        const circle = (id) => getState().cp_circles.find((c) => c.id === id);
        const now = () => new Date().toISOString();

        return {
            /* ----- Care Circle ----- */

            /** Create a circle. patientKey: 'pt:<id>' when the patient has a record (self or family), else null. Returns id. */
            cp_createCircle: ({ name, emoji = '💚', patientKey = null, patientName, myRole = 'carer' }) => {
                const key = me();
                const id = nextId('CC');
                const at = now();
                const members = [{ id: nextId('M'), key, name: nameOf(key), phone: '—', role: patientKey === key ? 'patient' : myRole, status: 'joined', at }];
                if (patientKey && patientKey !== key) members.push({ id: nextId('M'), key: patientKey, name: patientName, phone: '—', role: 'patient', status: 'joined', at });
                const row = { id, name, emoji, patientKey, patientName, ownerKey: key, at, members, chat: [], todos: [], questions: [], consent: { rx: false, appts: false } };
                setState((s) => ({ ...s, cp_circles: [row, ...s.cp_circles] }));
                notify('Care Circle তৈরি হয়েছে — এখন পরিবারকে যোগ করুন');
                return id;
            },

            cp_invite: (circleId, { name, phone, role }) => {
                const c = circle(circleId);
                if (!c) return false;
                if (c.members.length >= MAX_CIRCLE) {
                    notify(`একটি সার্কেলে সর্বোচ্চ ${MAX_CIRCLE} জন`, 'error');
                    return false;
                }
                const digits = String(phone).replace(/\D/g, '');
                if (c.members.some((m) => m.phone.replace(/\D/g, '').slice(-3) === digits.slice(-3) && m.phone.slice(0, 5) === digits.slice(0, 5))) {
                    notify('এই নম্বর আগেই যোগ করা আছে', 'error');
                    return false;
                }
                const masked = digits.replace(/^(\d{5})\d{3}(\d{3})$/, '$1-xxx-$2');
                const row = { id: nextId('M'), name, phone: masked, role, status: 'invited', at: now() };
                mapCircle(circleId, (x) => ({ ...x, members: [...x.members, row] }));
                notify(`${name}-কে SMS-এ আমন্ত্রণ পাঠানো হয়েছে`);
                return true;
            },

            /** Demo: the invited person accepted from their phone. */
            cp_markJoined: (circleId, memberId) => {
                mapCircle(circleId, (x) => ({ ...x, members: x.members.map((m) => (m.id === memberId ? { ...m, status: 'joined', at: now() } : m)) }));
                notify('সদস্য যোগ দিয়েছেন');
            },

            cp_setRole: (circleId, memberId, role) => {
                mapCircle(circleId, (x) => ({ ...x, members: x.members.map((m) => (m.id === memberId ? { ...m, role } : m)) }));
                notify('ভূমিকা বদলানো হয়েছে');
            },

            cp_removeMember: (circleId, memberId) => {
                const c = circle(circleId);
                const m = c?.members.find((x) => x.id === memberId);
                if (!m) return;
                if (m.key && m.key === c.ownerKey) return notify('যিনি সার্কেল খুলেছেন তাঁকে সরানো যায় না', 'error');
                mapCircle(circleId, (x) => ({ ...x, members: x.members.filter((y) => y.id !== memberId) }));
                notify(`${m.name} সার্কেল থেকে সরানো হয়েছে`);
            },

            cp_leaveCircle: (circleId) => {
                const key = me();
                const c = circle(circleId);
                if (c?.ownerKey === key) return notify('আপনি এই সার্কেলের মালিক — আগে অন্য কাউকে দায়িত্ব দিন', 'error');
                mapCircle(circleId, (x) => ({ ...x, members: x.members.filter((m) => m.key !== key) }));
                notify('সার্কেল থেকে বের হয়েছেন');
            },

            cp_sendChat: (circleId, text) => {
                const key = me();
                const row = { id: nextId('CM'), by: key, name: nameOf(key), text, at: now() };
                mapCircle(circleId, (x) => ({ ...x, chat: [...x.chat, row] }));
            },

            cp_addTodo: (circleId, { text, kind = 'other', due = '' }) => {
                const row = { id: nextId('TD'), text, kind, due, done: false, by: me(), at: now() };
                mapCircle(circleId, (x) => ({ ...x, todos: [row, ...x.todos] }));
                notify('কাজ যোগ হয়েছে — সবাই দেখবেন');
            },

            cp_toggleTodo: (circleId, todoId) => {
                const t = circle(circleId)?.todos.find((x) => x.id === todoId);
                mapCircle(circleId, (x) => ({ ...x, todos: x.todos.map((y) => (y.id === todoId ? { ...y, done: !y.done, doneBy: me() } : y)) }));
                if (t && !t.done) notify('কাজ শেষ ✓');
            },

            cp_removeTodo: (circleId, todoId) => mapCircle(circleId, (x) => ({ ...x, todos: x.todos.filter((y) => y.id !== todoId) })),

            cp_addQuestion: (circleId, text) => {
                const row = { id: nextId('Q'), text, by: me(), at: now(), asked: false };
                mapCircle(circleId, (x) => ({ ...x, questions: [...x.questions, row] }));
                notify('প্রশ্ন লিস্টে যোগ হয়েছে');
            },

            cp_toggleAsked: (circleId, qId) => mapCircle(circleId, (x) => ({ ...x, questions: x.questions.map((q) => (q.id === qId ? { ...q, asked: !q.asked } : q)) })),

            cp_removeQuestion: (circleId, qId) => mapCircle(circleId, (x) => ({ ...x, questions: x.questions.filter((q) => q.id !== qId) })),

            /** Only the patient (or their guardian on record) may change what the circle sees. */
            cp_setConsent: (circleId, patch) => {
                const s = getState();
                const c = circle(circleId);
                const key = me();
                const pid = c?.patientKey?.slice(3);
                const guardian = s.patients.find((p) => p.id === pid)?.guardian;
                if (!c?.patientKey || !(key === c.patientKey || key === `pt:${guardian}`)) return notify('শুধু রোগী বা তাঁর অভিভাবক অনুমতি বদলাতে পারেন', 'error');
                mapCircle(circleId, (x) => ({ ...x, consent: { ...x.consent, ...patch, at: now(), by: key } }));
                const on = Object.values(patch).some(Boolean);
                notify(on ? 'অনুমতি দেওয়া হয়েছে — সদস্যরা শুধু দেখতে পারবেন' : 'অনুমতি বন্ধ — সদস্যরা আর দেখবেন না');
            },

            /* ----- Safety ----- */

            /** Fallback report form (used when the community composer has no 'fake_med' type). */
            cp_reportFake: ({ medicine, medicineId = null, batch, area, phName = '', problem = '' }) => {
                const row = { id: nextId('FM'), medicine, medicineId, batch: batch || '—', area, phName, problem, by: me(), at: now(), status: 'checking' };
                setState((s) => ({ ...s, cp_fakeMeds: [row, ...s.cp_fakeMeds] }));
                notify('রিপোর্ট পাঠানো হয়েছে — যাচাইয়ের আগে ফার্মেসির নাম কেউ দেখবে না');
                return row.id;
            },

            /**
             * Admin decision on the fallback cp_ reports of one group (same medicine + batch). status: confirmed | wrong | checking.
             * Reports that are com_posts are decided with com_fakeStatus (Agent P) — the admin screen calls both.
             */
            cp_reviewFakeGroup: (groupKey, status, { silent } = {}) => {
                const ownIds = new Set(fakeReports(getState()).filter((r) => r.key === groupKey && r.source === 'cp').map((r) => r.id));
                if (!ownIds.size) return;
                const at = now();
                setState((s) => ({ ...s, cp_fakeMeds: s.cp_fakeMeds.map((r) => (ownIds.has(r.id) ? { ...r, status, reviewedAt: at } : r)) }));
                if (!silent) notify({ confirmed: 'নিশ্চিত করা হয়েছে', wrong: 'ভুল রিপোর্ট হিসেবে বন্ধ', checking: 'আবার যাচাইয়ে' }[status]);
            },

            /* ----- Moderation rules & bans ----- */

            cp_setRules: (patch) => {
                setState((s) => ({ ...s, cp_rules: { ...s.cp_rules, ...patch } }));
                notify('নিয়ম সেভ হয়েছে');
            },

            cp_addBlockedWord: (word) => {
                const w = String(word).trim();
                if (!w) return;
                if (getState().cp_rules.blockedWords.includes(w)) return notify('এই শব্দ আগেই আছে', 'error');
                setState((s) => ({ ...s, cp_rules: { ...s.cp_rules, blockedWords: [...s.cp_rules.blockedWords, w] } }));
                notify(`"${w}" নিষিদ্ধ লিস্টে যোগ হয়েছে`);
            },

            cp_removeBlockedWord: (word) => setState((s) => ({ ...s, cp_rules: { ...s.cp_rules, blockedWords: s.cp_rules.blockedWords.filter((w) => w !== word) } })),

            cp_ban: (key, reason) => {
                if (!key) return;
                setState((s) => ({ ...s, cp_bans: { ...s.cp_bans, [key]: { at: now(), reason } } }));
                notify('সদস্য নিষিদ্ধ — আর পোস্ট বা উত্তর দিতে পারবেন না');
            },

            cp_unban: (key) => {
                setState((s) => {
                    const next = { ...s.cp_bans };
                    delete next[key];
                    return { ...s, cp_bans: next };
                });
                notify('নিষেধ তুলে নেওয়া হয়েছে');
            },
        };
    },
};
