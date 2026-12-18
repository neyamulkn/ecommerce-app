// Slice: চলমান চিকিৎসা — a doctor keeps a patient in follow-up for weeks or months (pregnancy, diabetes, BP …).
// Rules live in lib/journey.js. The conversation is the SAME thread store as bookings (cs_threads[journeyId], ConsultChat)
// — one chat system, so the doctor's WhatsApp number can stay private and every message stays in the record.
//
//   cj_journeys [{ id, doctorId, patientId, type: general|pregnancy|diabetes|bp, lmp?, startAt, until?, everyDays,
//                  status: 'active'|'done', nextAt (next check-in), joinedAt?, invitedVia: 'app'|'sms',
//                  ai: { checkin: bool (ask by itself), answer: bool (first answer from the file), sms: bool (no-app → SMS) },
//                  off?: [question keys the doctor turned off], flag?: { level, at, why } (latest amber/red), lastCheckinAt?,
//                  deliveredAt?, babyId? }]
//   cj_types   [{ id, doctorId, name, icon, qs: [question] }] — a doctor's OWN types ("কিডনি ফলো-আপ"), made once from
//              the question bank (lib/journey QUESTION_BANK) + own yes/no questions; starting copies name/icon/qs onto the
//              journey (typeName, icon, qs) so later edits never change old answers.
//   cj_seen   { [journeyId]: { team: iso, patient: iso } } — when each side last opened the chat (unread counts, bell)
//   journey.nurseId: 'doctor' (only the doctor) | a team member id | undefined (everyone with the "journey" permission)
//   journey.ask: { at, by, note } — a nurse sent it to the doctor ("ডাক্তারকে দেখান"); cleared when the doctor writes
// Thread message kinds added here: 'checkin_request' { questions }, 'checkin_reply' { answers, level, why }, from 'ai'.
// Placed AFTER consult in slices/index.js: its seed adds the demo threads to cs_threads (consult seeds an empty one).
import { JOURNEY_TYPES, questionsFor, rateCheckin, autoReply, pregnancyWeek, typeOf } from '../../lib/journey';
import { appHolderOf } from '../../lib/contact';
import { whenText, whenTextBn } from '../../lib/booking';

const DAY = 864e5;
const now = () => new Date().toISOString();
const iso = (d, h = 10) => {
    const x = new Date(Date.now() + d * DAY);
    x.setHours(h, 0, 0, 0);
    return x.toISOString();
};
const bn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

/** The next confirmed visit with this doctor, as words ("১২/১২ সকাল ১০:০০"), for the AI helper. */
export function nextVisitOf(s, j) {
    const a = (s.appointments || []).filter((x) => x.doctorId === j.doctorId && x.patientId === j.patientId && ['waiting', 'confirmed'].includes(x.status) && new Date(x.at) > new Date()).sort((x, y) => x.at.localeCompare(y.at))[0];
    return a ? whenTextBn(a.at) : null;
}
/** Medicine lines of the doctor's latest Rx for this patient ("Napa 500 — ১+০+১, খাবারের পরে"). */
export function lastRxMeds(s, j) {
    const rx = (s.prescriptions || []).filter((r) => r.doctorId === j.doctorId && r.patientId === j.patientId && r.status !== 'draft').sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)))[0];
    const nameOf = (i) => i.name || (s.medicines || []).find((m) => m.id === i.medicineId)?.brand || 'ওষুধ';
    return (rx?.items || []).map((i) => `${nameOf(i)}${i.dose ? ` — ${i.dose}` : ''}${i.timing ? `, ${i.timing}` : ''}`);
}
/** Unanswered check-in in this journey's thread (the patient's to-do). */
/** Messages the other side wrote since this side last opened the chat. side: 'team' (doctor + nurse) | 'patient'. */
export function unreadFor(s, jid, side) {
    const seen = s.cj_seen?.[jid]?.[side] || '';
    const fromOther = side === 'team' ? (m) => m.from === 'patient' : (m) => ['doctor', 'nurse'].includes(m.from) || m.kind === 'checkin_request';
    return (s.cs_threads?.[jid] || []).filter((m) => fromOther(m) && (m.at || '') > seen).length;
}
/** Journeys a team member sees: the doctor all; a nurse those not kept "শুধু আমি" and not given to another nurse. */
export const visibleToMember = (j, acc) => !acc || acc.isOwner || (acc.can?.('journey') && j.nurseId !== 'doctor' && (!j.nurseId || j.nurseId === acc.member?.id));

export const openCheckin = (s, jid) => {
    const t = s.cs_threads?.[jid] || [];
    const done = new Set(t.filter((m) => m.kind === 'checkin_reply').map((m) => m.replyTo));
    return t.filter((m) => m.kind === 'checkin_request' && !done.has(m.id)).pop() || null;
};

export default {
    seed: () => {
        const lmp = new Date(Date.now() - 26 * 7 * DAY).toISOString().slice(0, 10); // ২৬ সপ্তাহ
        return {
            // নমুনা: Dr. Mahmudul Hasan made one type of his own
            cj_types: [
                { id: 'JT-1', doctorId: 'd1', name: 'কিডনি ফলো-আপ', icon: '🫘', qs: [
                    { k: 'feel', q: 'আজ কেমন আছেন?', type: 'choice', opts: [['good', 'ভালো'], ['same', 'আগের মতো'], ['bad', 'খারাপ']], flag: { bad: 1 } },
                    { k: 'urine', q: 'প্রস্রাব কম হচ্ছে?', type: 'yesno', flag: { yes: 1 }, why: 'প্রস্রাব কম' },
                    { k: 'swell', q: 'হাত, পা বা মুখ ফুলে গেছে?', type: 'yesno', flag: { yes: 1 }, why: 'ফোলা' },
                    { k: 'breath', q: 'শ্বাসকষ্ট হচ্ছে?', type: 'yesno', flag: { yes: 2 }, why: 'শ্বাসকষ্ট' },
                    { k: 'bp', q: 'প্রেশার কত? (জানা থাকলে)', type: 'bp', optional: true },
                ] },
            ],
            // when each side last opened the chat (Dr. Farhana has not seen the latest check-in answer yet)
            cj_seen: { 'J-101': { team: iso(-12, 23), patient: iso(-5, 13) }, 'J-102': { team: iso(-7, 11), patient: iso(-7, 12) } },
            cj_journeys: [
                { id: 'J-101', doctorId: 'd3', patientId: 'pt3', type: 'pregnancy', lmp, startAt: iso(-90), everyDays: 7, status: 'active', nextAt: iso(2), joinedAt: iso(-90), invitedVia: 'app', ai: { checkin: true, answer: true, sms: false }, lastCheckinAt: iso(-5) },
                { id: 'J-102', doctorId: 'd1', patientId: 'pt5', type: 'bp', startAt: iso(-40), until: iso(50), everyDays: 7, status: 'active', nextAt: iso(-1), joinedAt: iso(-40), invitedVia: 'app', ai: { checkin: true, answer: true, sms: false }, lastCheckinAt: iso(-8), flag: { level: 1, at: iso(-8), why: ['প্রেশার ১৪৬/৯২'] } },
            ],
            cs_threads: {
                'J-101': [
                    { id: 'MSG-J1', at: iso(-90, 11), from: 'system', kind: 'system', text: 'গর্ভকালীন ফলো-আপ শুরু — Dr. Farhana Akter' },
                    { id: 'MSG-J2', at: iso(-12, 21), from: 'patient', kind: 'text', text: 'ম্যাডাম, আয়রন ট্যাবলেট খেলে পেট জ্বালা করে। কী করব?' },
                    { id: 'MSG-J3', at: iso(-12, 22), from: 'doctor', kind: 'text', text: 'খাবারের পরে খাবেন, পানি বেশি খাবেন। বেশি হলে চেম্বারে আসুন।' },
                    { id: 'MSG-J4', at: iso(-5, 9), from: 'ai', kind: 'checkin_request', questions: ['feel', 'vomit', 'bleed', 'headache', 'swell', 'move', 'bp'], text: 'সাপ্তাহিক খোঁজ' },
                    { id: 'MSG-J5', at: iso(-5, 12), from: 'patient', kind: 'checkin_reply', replyTo: 'MSG-J4', answers: { feel: 'good', vomit: 'no', bleed: 'no', headache: 'no', swell: 'no', move: 'no', bp: { sys: '118', dia: '76' } }, level: 0, why: [], text: '' },
                ],
                'J-102': [
                    { id: 'MSG-K1', at: iso(-40, 18), from: 'system', kind: 'system', text: 'প্রেশারের ফলো-আপ শুরু — Dr. Mahmudul Hasan' },
                    { id: 'MSG-K2', at: iso(-8, 9), from: 'ai', kind: 'checkin_request', questions: ['feel', 'bp', 'chest', 'headache', 'meds'], text: 'সাপ্তাহিক খোঁজ' },
                    { id: 'MSG-K3', at: iso(-8, 20), from: 'patient', kind: 'checkin_reply', replyTo: 'MSG-K2', answers: { feel: 'same', bp: { sys: '146', dia: '92' }, chest: 'no', headache: 'no', meds: 'yes' }, level: 1, why: ['প্রেশার ১৪৬/৯২'], text: '' },
                    { id: 'MSG-K4', at: iso(-7, 10), from: 'doctor', kind: 'text', text: 'লবণ কম খাবেন, ওষুধ চালিয়ে যান। ৩ দিন পর আবার মেপে জানাবেন।' },
                ],
            },
        };
    },

    actions: ({ setState, getState, notify, nextId }) => {
        const push = (jid, msg) => setState((s) => ({ ...s, cs_threads: { ...(s.cs_threads || {}), [jid]: [...(s.cs_threads?.[jid] || []), { id: nextId('MSG'), at: now(), kind: 'text', ...msg }] } }));
        const patch = (jid, p) => setState((s) => ({ ...s, cj_journeys: (s.cj_journeys || []).map((j) => (j.id === jid ? { ...j, ...p } : j)) }));
        const doctorOf = (s, id) => (s.doctors || []).find((d) => d.id === id);
        const patientOf = (s, id) => (s.patients || []).find((p) => p.id === id);
        // App holder → free notice; nobody on the app → SMS (only for the invite, or check-ins when the doctor allows SMS).
        const tell = (s, j, text, kind, { sms = false } = {}) => {
            const acc = appHolderOf(s, j.patientId);
            if (acc) return setState((x) => ({ ...x, ch_pushes: [{ id: nextId('PU'), at: now(), patientId: acc.id, forPatientId: j.patientId, ref: j.id, kind, text }, ...(x.ch_pushes || [])] })), 'app';
            const p = patientOf(s, j.patientId);
            if (sms && p?.phone) return setState((x) => ({ ...x, sales_smsLog: [{ id: nextId('SMS'), at: now(), to: p.name, phone: p.phone, kind, ref: j.id, text }, ...(x.sales_smsLog || [])] })), 'sms';
            return 'none';
        };

        const actions = {
            /** Doctor: "চলমান চিকিৎসা শুরু" — one record, one invite (free in the app, else one SMS with the link). */
            /** A doctor's own type — made once, one tap for every later patient. Returns its id. */
            cj_saveType: ({ id, doctorId, name, icon, qs }) => {
                const tid = id || nextId('JT');
                setState((s) => {
                    const row = { id: tid, doctorId, name: name.trim(), icon: icon || '📋', qs };
                    const has = (s.cj_types || []).some((t) => t.id === tid);
                    return { ...s, cj_types: has ? s.cj_types.map((t) => (t.id === tid ? row : t)) : [row, ...(s.cj_types || [])] };
                });
                notify(`"${name.trim()}" সেভ হলো — পরের রোগীদের জন্য এক চাপ`, 'success');
                return tid;
            },
            cj_start: ({ doctorId, patientId, type = 'general', typeId, everyDays, lmp, months, ai = {} }) => {
                const s = getState();
                if ((s.cj_journeys || []).some((j) => j.doctorId === doctorId && j.patientId === patientId && j.status === 'active')) {
                    notify('এই রোগীর চলমান চিকিৎসা আগেই আছে', 'info');
                    return null;
                }
                const id = nextId('J');
                const d = doctorOf(s, doctorId);
                const own = typeId ? (s.cj_types || []).find((x) => x.id === typeId) : null;
                const t = own ? { bn: own.name, icon: own.icon, every: 7 } : JOURNEY_TYPES[type] || JOURNEY_TYPES.general;
                const every = Number(everyDays) || t.every;
                const j = { id, doctorId, patientId, type: own ? 'custom' : type, ...(own ? { typeId: own.id, typeName: own.name, icon: own.icon, qs: own.qs } : {}), lmp: type === 'pregnancy' ? lmp : undefined, startAt: now(), until: months ? new Date(Date.now() + months * 30 * DAY).toISOString() : undefined, everyDays: every, status: 'active', nextAt: new Date(Date.now() + every * DAY).toISOString(), ai: { checkin: true, answer: true, sms: false, ...ai } };
                setState((x) => ({
                    ...x,
                    cj_journeys: [j, ...(x.cj_journeys || [])],
                    // pregnancy → the Rx safety check knows (pregnancy warnings on every prescription)
                    patients: type === 'pregnancy' ? x.patients.map((p) => (p.id === patientId ? { ...p, pregnant: true } : p)) : x.patients,
                    cs_threads: { ...(x.cs_threads || {}), [id]: [{ id: nextId('MSG'), at: now(), from: 'system', kind: 'system', text: `${t.bn} শুরু — ${d?.name || 'ডাক্তার'}` }] },
                }));
                const link = `nkpharmix.app/c/${id}`;
                const via = tell(getState(), j, `${d?.name || 'ডাক্তার'} আপনাকে "${t.bn}"-এ রাখলেন — এখানে সরাসরি মেসেজ, রিপোর্ট আর পরের তারিখ। ${link}`, 'journey_invite', { sms: true });
                patch(id, { invitedVia: via, ...(via === 'app' ? { joinedAt: now() } : {}) });
                notify(via === 'app' ? 'চালু — রোগীর অ্যাপে জানানো হলো' : via === 'sms' ? 'চালু — রোগীকে লিংকসহ SMS গেছে (OTP দিয়ে ব্রাউজারেই খুলবেন)' : 'চালু — রোগীর ফোন নেই, চেম্বারে বলে দিন', 'success');
                return id;
            },
            /** The chat was opened by this side (clears its unread count). */
            cj_markSeen: (jid, side) => setState((s) => ((s.cj_seen?.[jid]?.[side] || '') >= now().slice(0, 16) ? s : { ...s, cj_seen: { ...(s.cj_seen || {}), [jid]: { ...(s.cj_seen?.[jid] || {}), [side]: now() } } })),
            /** Nurse → "ডাক্তারকে দেখান": goes to the top of the doctor's list and the bell; cleared when the doctor writes. */
            cj_escalate: (jid, by, note = '') => {
                patch(jid, { ask: { at: now(), by, note } });
                push(jid, { from: 'system', kind: 'system', text: `${by} ডাক্তারকে দেখাতে পাঠালেন${note ? ` — ${note}` : ''}` });
                notify('ডাক্তারের লিস্টের উপরে গেল — উনি দেখে উত্তর দেবেন', 'success');
            },
            cj_set: (jid, p, msg) => {
                patch(jid, p);
                if (msg) notify(msg, 'success');
            },
            cj_end: (jid, note, { silent = false } = {}) => {
                const j = getState().cj_journeys.find((x) => x.id === jid);
                patch(jid, { status: 'done', endedAt: now() });
                push(jid, { from: 'system', kind: 'system', text: note || 'চলমান চিকিৎসা শেষ — সব মেসেজ রেকর্ডে থাকল' });
                if (j?.type === 'pregnancy') setState((s) => ({ ...s, patients: s.patients.map((p) => (p.id === j.patientId ? { ...p, pregnant: false } : p)) }));
                if (!silent) notify('শেষ করা হলো — রোগী আগের সব কথা দেখতে পারবেন', 'info');
            },
            /** Pregnancy → "ডেলিভারি হয়েছে": the mother's after-birth follow-up starts and the baby joins the family. */
            cj_delivered: (jid, { babyName = 'নবজাতক', sex = 'F' } = {}) => {
                const s = getState();
                const j = s.cj_journeys.find((x) => x.id === jid);
                if (!j) return;
                const mother = patientOf(s, j.patientId);
                const babyId = nextId('pt');
                const holder = appHolderOf(s, j.patientId)?.id || j.patientId;
                setState((x) => ({
                    ...x,
                    patients: [
                        ...x.patients.map((p) => (p.id === j.patientId ? { ...p, pregnant: false } : p.id === holder ? { ...p, family: [...(p.family || []), babyId] } : p)),
                        { id: babyId, name: babyName, age: 0, sex, phone: mother?.phone || '', guardian: holder, relation: sex === 'F' ? 'মেয়ে' : 'ছেলে', allergies: [], chronic: [], bornAt: now() },
                    ],
                    cj_journeys: x.cj_journeys.map((y) => (y.id === jid ? { ...y, type: 'general', deliveredAt: now(), babyId, lmp: undefined, everyDays: 7, nextAt: new Date(Date.now() + 7 * DAY).toISOString(), until: new Date(Date.now() + 42 * DAY).toISOString(), postnatal: true } : y)),
                }));
                push(jid, { from: 'system', kind: 'system', text: `ডেলিভারি হয়েছে — অভিনন্দন! মায়ের প্রসবের পরের ফলো-আপ ৬ সপ্তাহ চলবে; ${babyName} পরিবারে যোগ হলো (টিকার মনে করানো সেখানে)।` });
                tell(getState(), getState().cj_journeys.find((x) => x.id === jid), `অভিনন্দন! ${babyName} আপনার পরিবারে যোগ হলো। মায়ের ফলো-আপ চলবে — ডাক্তারকে এখানেই জানাবেন।`, 'journey_update');
                notify('ডেলিভারি লেখা হলো — মায়ের ফলো-আপ চলছে, বাচ্চা পরিবারে যোগ হলো', 'success');
            },

            /** Ask the patient now (doctor's "এখনই খোঁজ নিন", or the automation when the day comes). */
            cj_checkinSend: (jid, { auto = false } = {}) => {
                const s = getState();
                const j = s.cj_journeys.find((x) => x.id === jid);
                if (!j || j.status !== 'active') return;
                if (openCheckin(s, jid)) return !auto && notify('আগের প্রশ্নের উত্তর এখনো আসেনি', 'info');
                const qs = questionsFor(j).map((q) => q.k);
                push(jid, { from: auto ? 'ai' : 'doctor', kind: 'checkin_request', questions: qs, text: auto ? 'নিয়মিত খোঁজ' : 'ডাক্তার জানতে চান' });
                patch(jid, { nextAt: new Date(Date.now() + j.everyDays * DAY).toISOString() });
                const d = doctorOf(s, j.doctorId);
                tell(getState(), j, `${d?.name || 'ডাক্তার'} জানতে চান কেমন আছেন — ${bn(qs.length)}টা ছোট প্রশ্ন, এক চাপে উত্তর।`, 'journey_checkin', { sms: !!j.ai?.sms });
                if (!auto) notify('প্রশ্ন গেছে — উত্তর এলে এখানে রং দিয়ে দেখাবে', 'success');
            },
            /** Patient's answers → coloured card in the chat; readings into home readings; red → hospital now + top of the doctor's list. */
            cj_checkinAnswer: (jid, requestId, answers) => {
                const s = getState();
                const j = s.cj_journeys.find((x) => x.id === jid);
                if (!j) return;
                const r = rateCheckin(j, answers);
                push(jid, { from: 'patient', kind: 'checkin_reply', replyTo: requestId, answers, level: r.level, why: r.why, text: '' });
                const vit = [];
                if (answers.bp?.sys && answers.bp?.dia) vit.push({ id: nextId('V'), at: now(), patientId: j.patientId, type: 'bp', sys: Number(answers.bp.sys), dia: Number(answers.bp.dia) });
                if (answers.sugar?.v) vit.push({ id: nextId('V'), at: now(), patientId: j.patientId, type: 'sugar', value: Number(answers.sugar.v) });
                setState((x) => ({ ...x, pat_vitals: vit.length ? [...(x.pat_vitals || []), ...vit] : x.pat_vitals, cj_journeys: x.cj_journeys.map((y) => (y.id === jid ? { ...y, lastCheckinAt: now(), flag: r.level ? { level: r.level, at: now(), why: r.why } : undefined } : y)) }));
                if (r.level === 2) {
                    push(jid, { from: 'ai', kind: 'text', urgent: true, text: `জরুরি লক্ষণ (${r.why.join(', ')}) — অপেক্ষা না করে এখনই কাছের হাসপাতালে যান (দরকারে ৯৯৯)। ডাক্তারকে লাল চিহ্ন দিয়ে জানানো হলো।` });
                    notify('জরুরি লক্ষণ — এখনই কাছের হাসপাতালে যান। ডাক্তারকে জানানো হলো।', 'error');
                } else notify(r.level ? 'পাঠানো হলো — ডাক্তার দেখে জানাবেন' : 'ধন্যবাদ — ডাক্তার দেখতে পাবেন', 'success');
            },
            /** AI helper's first answer to a patient's message (rules from the patient's own file; never medical advice). */
            cj_autoReply: (jid, text) => {
                const s = getState();
                const j = (s.cj_journeys || []).find((x) => x.id === jid);
                if (!j) return;
                const r = autoReply({ text, journey: j, doctor: doctorOf(s, j.doctorId), nextVisit: nextVisitOf(s, j), meds: lastRxMeds(s, j) });
                if (!r) return;
                setTimeout(() => {
                    push(jid, { from: 'ai', kind: 'text', text: r.text, urgent: !!r.urgent });
                    if (r.urgent) patch(jid, { flag: { level: 2, at: now(), why: ['রোগীর মেসেজে জরুরি কথা'] } });
                }, 700);
            },
            /** Automation (ui/AutoRunner.jsx): every active journey whose check-in day came → ask once. Returns how many. */
            /**
             * One message to many (owner's "group" idea, done safely): the doctor's news goes into EACH patient's own chat —
             * nobody sees another patient, and a reply comes back to the doctor privately. App holders get a free notice;
             * patients off the app get an SMS only when the doctor ticks it (their SMS). type: 'all' | a journey type.
             * Returns how many.
             */
            cj_broadcast: ({ doctorId, text, type = 'all', sms = false }) => {
                const s = getState();
                const list = (s.cj_journeys || []).filter((j) => j.doctorId === doctorId && j.status === 'active' && (type === 'all' || j.type === type));
                if (!text?.trim() || !list.length) return 0;
                const d = doctorOf(s, doctorId);
                const at = now();
                setState((x) => ({
                    ...x,
                    cs_threads: { ...(x.cs_threads || {}), ...Object.fromEntries(list.map((j) => [j.id, [...(x.cs_threads?.[j.id] || []), { id: nextId('MSG'), at, from: 'doctor', kind: 'text', text: text.trim(), broadcast: true }]])) },
                }));
                let viaSms = 0;
                list.forEach((j) => (tell(getState(), j, `${d?.name || 'ডাক্তার'}: ${text.trim()}`, 'journey_update', { sms }) === 'sms' ? viaSms++ : 0));
                notify(`${bn(list.length)} জনকে গেছে${viaSms ? ` (${bn(viaSms)} জন SMS-এ)` : ''} — উত্তর এলে যার যার কথায় আসবে`, 'success');
                return list.length;
            },
            cj_autoRun: () => {
                const s = getState();
                const due = (s.cj_journeys || []).filter((j) => j.status === 'active' && j.ai?.checkin && j.nextAt && new Date(j.nextAt) <= new Date() && !openCheckin(s, j.id));
                due.forEach((j) => actions.cj_checkinSend(j.id, { auto: true }));
                // a journey past its end date closes by itself (the doctor can start a new one)
                (s.cj_journeys || []).filter((j) => j.status === 'active' && j.until && new Date(j.until) < new Date()).forEach((j) => actions.cj_end(j.id, 'সময় শেষ — চলমান চিকিৎসা নিজে থেকে বন্ধ হলো', { silent: true }));
                return due.length;
            },
        };
        return actions;
    },
};

export { pregnancyWeek };
