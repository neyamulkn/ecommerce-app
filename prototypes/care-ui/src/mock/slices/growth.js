// Slice: growth & partnerships (docs/growth-marketplace.md) — prototype phase 1/2.
// Contract: seed() returns NEW state keys (prefix gr_); actions(api) returns functions. api = { setState, getState, notify, nextId }.
//
// State keys:
//   gr_agreements — doctor ↔ pharmacy / doctor agreements, versioned (shape + helpers in slices/doctor.js: agreementsOf,
//                   activeAgreement, partnerFee). Accepting one writes its credit terms into doc_partners (the booking rule).
//   gr_chats      — partner chat threads { id, doctorId, partnerId, messages: [{ id, at, from: doctor|partner, text, kind?: 'agreement', agreementId? }] }
//                   (case chat is the Care Case thread — not here).
//   gr_referrals  — patient "বন্ধুকে আনুন" { id, ownerId, friend, phone, status: invited|joined|rewarded, at, joinedAt?, bookedAt?, reward }
//   gr_invites    — pharmacy "অন্য দোকান বা ডাক্তার আনুন" { id, by, kind: pharmacy|doctor, name, phone, area?, status: invited|trial|paid, at, paidAt? }
//   gr_interest   — landing "কেয়ার হেল্পার — শীঘ্রই" interest list { id, at, name, phone, area, services: [] }

import { partnerName, partnerTypeOf } from './doctor';
import { lx } from '../../lib/format';

const now = () => new Date().toISOString();
const ago = (days, h = 10, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() - days);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};
const dateOnly = (iso) => String(iso).slice(0, 10);

export const PATIENT_REWARD = 50; // ৳ credit for both, after the friend's first booking
export const HELPER_SERVICES = [
    { key: 'escort', bn: 'হাসপাতালে সাথে যাওয়া', en: 'Hospital escort' },
    { key: 'nurse', bn: 'বাসায় নার্স', en: 'Home nurse' },
    { key: 'ambulance', bn: 'অ্যাম্বুলেন্স', en: 'Ambulance' },
    { key: 'sample', bn: 'বাসা থেকে নমুনা সংগ্রহ', en: 'Home sample collection' },
];
// `bn` is display text → a getter that follows the app language (`en` = English).
const refStatus = (bn, en, tone) => ({ get bn() { return lx(bn, en); }, en, tone });
export const REF_STATUS = { invited: refStatus('লিংক পাঠানো', 'Link sent', 'slate'), joined: refStatus('যোগ দিয়েছেন — প্রথম বুকিং বাকি', 'Joined — first booking pending', 'amber'), rewarded: refStatus('৳৫০ ক্রেডিট পেয়েছেন দুজনেই', 'Both got ৳50 credit', 'green') };
export const INVITE_STATUS = { invited: { bn: 'আমন্ত্রণ পাঠানো', tone: 'slate' }, trial: { bn: 'ট্রায়ালে — টাকা দিলে ১ মাস ফ্রি', tone: 'amber' }, paid: { bn: 'টাকা দিয়েছে — ১ মাস ফ্রি পেয়েছেন', tone: 'green' } };

/**
 * Light patient-data detector for partner chat (backend does the real moderation): 11-digit phone, "রোগী" + a name,
 * a known patient's name, or an Rx / case id. Returns a reason string or ''.
 */
export function patientDataIn(text, patients = []) {
    const t = String(text || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
    if (/\d{11}/.test(t.replace(/[\s\-+().]/g, '').replace(/^88/, ''))) return 'ফোন নম্বর';
    if (/\b(RX|CC)-[A-Z0-9-]{4,}/i.test(t)) return 'প্রেসক্রিপশন / কেস নম্বর';
    if (/রোগী(র|কে)?\s*(নাম)?\s*[:：–-]\s*\S{2,}/.test(t) || /রোগী(র|কে)?\s+(নাম\s+)?[A-Z][a-z]{2,}/.test(t) || /patient\s*(name)?\s*[:-]?\s*[A-Z][a-z]{2,}/i.test(t)) return 'রোগীর নাম';
    const words = new Set(t.split(/[^A-Za-zঀ-৿]+/).filter(Boolean).map((w) => w.toLowerCase()));
    // first names only (surnames like Akter / Islam / Begum are shared with doctors and shop names)
    if (patients.some((p) => { const first = String(p.name || '').replace(/^(md|mst|mohammad)\.?\s+/i, '').split(/\s+/)[0]; return first.length > 3 && words.has(first.toLowerCase()); })) return 'রোগীর নাম';
    return '';
}

const AG = (id, doctorId, partnerId, version, status, terms) => ({ id, doctorId, partnerId, partnerType: partnerId === 'shifa' || partnerId === 'lazz' ? 'pharmacy' : 'doctor', version, status, paused: false, endsAt: null, ...terms });

const seedAgreements = () => [
    AG('AG-1', 'd1', 'shifa', 1, 'closed', {
        creditMode: 'limit', limit: 5000, cycle: 'weekly', rates: {}, startsAt: dateOnly(ago(210)), proposedBy: 'doctor', proposedAt: ago(211, 11), acceptedAt: ago(210, 9),
        log: [
            { at: ago(211, 11), by: 'Dr. Mahmudul Hasan', text: 'প্রস্তাব v1 — সীমা পর্যন্ত ৳৫,০০০, সাপ্তাহিক' },
            { at: ago(210, 9), by: 'Shifa Pharmacy', text: 'গ্রহণ করেছে — চালু' },
            { at: ago(30, 16), by: 'সিস্টেম', text: 'v2 চালু হওয়ায় বন্ধ' },
        ],
    }),
    AG('AG-2', 'd1', 'shifa', 2, 'active', {
        creditMode: 'open', limit: 0, cycle: 'monthly', rates: { video: 400, review: 300 }, startsAt: dateOnly(ago(30)), proposedBy: 'partner', proposedAt: ago(31, 20), acceptedAt: ago(30, 16),
        note: 'চেম্বার আমাদের দোকানে — নিয়মিত রোগীদের ভিডিও কনসাল্টে কম দাম',
        log: [
            { at: ago(31, 20), by: 'Shifa Pharmacy', text: 'প্রস্তাব v2 — সীমা ছাড়া, মাসিক, ভিডিও ৳৭০০ → ৳৪০০, কেস রিভিউ ৳৪০০ → ৳৩০০' },
            { at: ago(30, 16), by: 'Dr. Mahmudul Hasan', text: 'গ্রহণ করেছেন — চালু' },
        ],
    }),
    AG('AG-3', 'd1', 'lazz', 1, 'proposed', {
        creditMode: 'prepay', limit: 0, cycle: 'weekly', rates: { video: 600, review: 350 }, startsAt: dateOnly(ago(1)), proposedBy: 'partner', proposedAt: ago(1, 19, 30),
        note: 'সন্ধ্যায় অনেক বয়স্ক রোগী আসেন — পার্টনার রেট দিলে রোগীর খরচ কমবে। লাইসেন্স যাচাই হলে বাকির কথা বলব।',
        log: [{ at: ago(1, 19, 30), by: 'Lakeside Pharma', text: 'প্রস্তাব v1 — আগে টাকা, ভিডিও ৳৭০০ → ৳৬০০, কেস রিভিউ ৳৪০০ → ৳৩৫০' }],
    }),
    AG('AG-4', 'd2', 'shifa', 1, 'active', {
        creditMode: 'open', limit: 0, cycle: 'monthly', rates: { video: 700 }, startsAt: dateOnly(ago(60)), proposedBy: 'doctor', proposedAt: ago(61, 21), acceptedAt: ago(60, 11),
        log: [
            { at: ago(61, 21), by: 'Dr. Nusrat Jahan', text: 'প্রস্তাব v1 — সীমা ছাড়া, মাসিক, ভিডিও ৳৮০০ → ৳৭০০' },
            { at: ago(60, 11), by: 'Shifa Pharmacy', text: 'গ্রহণ করেছে — চালু' },
        ],
    }),
];

const M = (id, at, from, text, extra = {}) => ({ id, at, from, text, ...extra });
const seedChats = () => [
    {
        id: 'CH-1', doctorId: 'd1', partnerId: 'shifa',
        messages: [
            M('MS-101', ago(31, 20), 'partner', 'স্যার, চুক্তির নতুন প্রস্তাব পাঠালাম — মাসিক হিসাব আর ভিডিওতে পার্টনার রেট।'),
            M('MS-102', ago(31, 20, 1), 'partner', '', { kind: 'agreement', agreementId: 'AG-2' }),
            M('MS-103', ago(30, 16), 'doctor', 'ঠিক আছে, গ্রহণ করলাম। মাসের শেষে একবারে শোধ করবেন।'),
            M('MS-104', ago(3, 18), 'partner', 'স্যার, আগামী সপ্তাহে শুক্রবার সন্ধ্যার চেম্বারে বসবেন?'),
            M('MS-105', ago(3, 19), 'doctor', 'শুক্রবার না, শনিবার ৬টা থেকে বসব। সিরিয়াল সেভাবে নিন।'),
            M('MS-106', ago(1, 21), 'partner', 'এই মাসের হিসাব মাসের শেষে bKash-এ পাঠাব।'),
        ],
    },
    {
        id: 'CH-2', doctorId: 'd1', partnerId: 'lazz',
        messages: [
            M('MS-201', ago(1, 19, 29), 'partner', 'আসসালামু আলাইকুম স্যার, আমরা Mirpur 2-এর Lakeside Pharma। একটা চুক্তির প্রস্তাব দিলাম, দেখবেন।'),
            M('MS-202', ago(1, 19, 30), 'partner', '', { kind: 'agreement', agreementId: 'AG-3' }),
        ],
    },
    {
        id: 'CH-3', doctorId: 'd2', partnerId: 'shifa',
        messages: [
            M('MS-301', ago(2, 20), 'doctor', 'পুরনো দুইটা কনসাল্টের বাকি ৩০ দিন পার হয়েছে — এই সপ্তাহে শোধ করবেন?'),
            M('MS-302', ago(2, 21), 'partner', 'জি আপা, বৃহস্পতিবার দিয়ে দেব।'),
        ],
    },
];

const termsText = (t) =>
    `${{ prepay: 'আগে টাকা', limit: `সীমা পর্যন্ত ৳${t.limit}`, open: 'সীমা ছাড়া' }[t.creditMode]}, ${t.cycle === 'monthly' ? 'মাসিক' : 'সাপ্তাহিক'}${Object.entries(t.rates || {}).filter(([, v]) => v).map(([k, v]) => `, ${{ video: 'ভিডিও', review: 'কেস রিভিউ', chamber: 'চেম্বার' }[k]} ৳${v}`).join('')}`;

/** Write an accepted / paused agreement's credit terms into doc_partners (bookingTerms reads them). */
function syncPartner(s, ag, nextId) {
    const list = s.doc_partners || [];
    const p = list.find((x) => x.doctorId === ag.doctorId && x.partnerId === ag.partnerId);
    const can = p ? p.verified && p.connected : false;
    const terms = { credit: can && ag.creditMode !== 'prepay' && ag.status === 'active' && !ag.paused, unlimited: ag.creditMode === 'open', limit: ag.creditMode === 'limit' ? Number(ag.limit) || 0 : 0, cycle: ag.cycle, paused: !!ag.paused && ag.status === 'active' };
    if (p) return list.map((x) => (x === p ? { ...x, ...terms } : x));
    return [...list, { id: nextId('PR'), doctorId: ag.doctorId, partnerId: ag.partnerId, partnerType: partnerTypeOf(s, ag.partnerId), verified: false, connected: true, since: now(), ...terms, credit: false }];
}

export default {
    seed: () => ({
        gr_agreements: seedAgreements(),
        gr_chats: seedChats(),
        gr_referrals: [
            { id: 'RF-1', ownerId: 'pt3', friend: 'Shirin Sultana', phone: '01913-XXXX21', status: 'rewarded', at: ago(42), joinedAt: ago(40), bookedAt: ago(32), reward: PATIENT_REWARD },
            { id: 'RF-2', ownerId: 'pt3', friend: 'Rafiq Islam', phone: '01556-XXXX08', status: 'joined', at: ago(7), joinedAt: ago(6), reward: 0 },
            { id: 'RF-3', ownerId: 'pt3', friend: '', phone: '01822-XXXX90', status: 'invited', at: ago(2), reward: 0 },
        ],
        gr_invites: [
            { id: 'IV-1', by: 'shifa', kind: 'pharmacy', name: 'Medicare Pharmacy', area: 'Mirpur 11', phone: '01712-XXXX45', status: 'paid', at: ago(40), paidAt: ago(25) },
            { id: 'IV-2', by: 'shifa', kind: 'doctor', name: 'Dr. Sabrina Karim', area: 'Pallabi', phone: '01818-XXXX12', status: 'paid', at: ago(20), paidAt: ago(12) },
            { id: 'IV-3', by: 'shifa', kind: 'pharmacy', name: 'Popular Drug House', area: 'Pallabi', phone: '01670-XXXX33', status: 'trial', at: ago(5) },
            { id: 'IV-4', by: 'shifa', kind: 'doctor', name: 'Dr. Kamrul Hasan', area: 'Kazipara', phone: '01911-XXXX70', status: 'invited', at: ago(1) },
        ],
        gr_interest: [
            { id: 'HI-1', at: ago(3, 22), name: 'Farzana Rahman', phone: '01715-334290', area: 'Mirpur 12', services: ['escort', 'nurse'], note: 'বাবাকে প্রতি মাসে হাসপাতালে নিতে হয়' },
            { id: 'HI-2', at: ago(1, 9), name: 'Tanvir Hossain', phone: '01819-662014', area: 'Uttara', services: ['sample'] },
        ],
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        const who = (s, ag, by) => (by === 'doctor' ? (s.doctors || []).find((d) => d.id === ag.doctorId)?.name || 'ডাক্তার' : partnerName(s, ag.partnerId));
        const post = (s, doctorId, partnerId, msg) => {
            const chats = s.gr_chats || [];
            const th = chats.find((c) => c.doctorId === doctorId && c.partnerId === partnerId);
            const m = { id: nextId('MS'), at: now(), ...msg };
            return th ? chats.map((c) => (c === th ? { ...c, messages: [...c.messages, m] } : c)) : [...chats, { id: nextId('CH'), doctorId, partnerId, messages: [m] }];
        };
        const logged = (a, by, text) => ({ ...a, log: [...(a.log || []), { at: now(), by, text }] });

        return {
            /** Either side proposes a new version (FormDrawer). A newer proposal replaces an older pending one. Posts the card in partner chat. */
            gr_proposeAgreement: ({ doctorId, partnerId, by, terms }) => {
                const s0 = getState();
                const p = (s0.doc_partners || []).find((x) => x.doctorId === doctorId && x.partnerId === partnerId);
                if (terms.creditMode !== 'prepay' && p && !p.verified) {
                    notify('ভেরিফায়েড না হওয়া পর্যন্ত বাকির চুক্তি হয় না — “আগে টাকা” বাছুন', 'error');
                    return null;
                }
                const id = nextId('AG');
                setState((s) => {
                    const mine = (s.gr_agreements || []).filter((a) => a.doctorId === doctorId && a.partnerId === partnerId);
                    const version = Math.max(0, ...mine.map((a) => a.version)) + 1;
                    const name = by === 'doctor' ? (s.doctors || []).find((d) => d.id === doctorId)?.name : partnerName(s, partnerId);
                    const ag = { id, doctorId, partnerId, partnerType: partnerTypeOf(s, partnerId), version, status: 'proposed', paused: false, proposedBy: by, proposedAt: now(), ...terms, log: [{ at: now(), by: name, text: `প্রস্তাব v${version} — ${termsText(terms)}` }] };
                    return {
                        ...s,
                        gr_agreements: [...(s.gr_agreements || []).map((a) => (a.doctorId === doctorId && a.partnerId === partnerId && a.status === 'proposed' ? logged({ ...a, status: 'closed' }, 'সিস্টেম', `নতুন প্রস্তাব v${version} আসায় বাতিল`) : a)), ag],
                        gr_chats: post(s, doctorId, partnerId, { from: by, text: '', kind: 'agreement', agreementId: id }),
                    };
                });
                notify('চুক্তির প্রস্তাব পাঠানো হলো — অন্য পক্ষ গ্রহণ করলে চালু হবে');
                return id;
            },

            /** The other side accepts in one tap → active; the previous active version closes; credit terms go to doc_partners. */
            gr_acceptAgreement: (id, by) => {
                const ag0 = (getState().gr_agreements || []).find((a) => a.id === id);
                if (!ag0 || ag0.status !== 'proposed') return;
                if (ag0.proposedBy === by) return notify('নিজের প্রস্তাব নিজে গ্রহণ করা যায় না — অন্য পক্ষ করবে', 'error');
                setState((s) => {
                    const name = who(s, ag0, by);
                    const active = { ...logged({ ...ag0, status: 'active', acceptedAt: now(), acceptedBy: by }, name, 'গ্রহণ করেছেন — চালু'), startsAt: ag0.startsAt || dateOnly(now()) };
                    const list = (s.gr_agreements || []).map((a) => (a.id === id ? active : a.doctorId === ag0.doctorId && a.partnerId === ag0.partnerId && a.status === 'active' ? logged({ ...a, status: 'closed' }, 'সিস্টেম', `v${ag0.version} চালু হওয়ায় বন্ধ`) : a));
                    return { ...s, gr_agreements: list, doc_partners: syncPartner(s, active, nextId), gr_chats: post(s, ag0.doctorId, ag0.partnerId, { from: by, text: `চুক্তি v${ag0.version} গ্রহণ করলাম ✓` }) };
                });
                notify(`চুক্তি v${ag0.version} চালু — পার্টনার রেট পরের বুকিং থেকে`);
            },

            /** Decline (other side) or withdraw (own proposal). Kept in history. */
            gr_declineAgreement: (id, by) => {
                const ag0 = (getState().gr_agreements || []).find((a) => a.id === id);
                if (!ag0 || ag0.status !== 'proposed') return;
                const own = ag0.proposedBy === by;
                setState((s) => ({ ...s, gr_agreements: s.gr_agreements.map((a) => (a.id === id ? logged({ ...a, status: 'closed' }, who(s, a, by), own ? 'প্রস্তাব ফিরিয়ে নিয়েছেন' : 'গ্রহণ করেননি') : a)) }));
                notify(own ? 'প্রস্তাব ফিরিয়ে নেওয়া হলো' : 'প্রস্তাব গ্রহণ করা হয়নি — ইতিহাসে থাকল', 'info');
            },

            /** "সীমা ছাড়া" safety: the doctor pauses credit in one tap (new bookings prepay) and resumes later. */
            gr_pauseAgreement: (id, paused) => {
                setState((s) => {
                    const ag0 = (s.gr_agreements || []).find((a) => a.id === id);
                    if (!ag0) return s;
                    const next = logged({ ...ag0, paused }, who(s, ag0, 'doctor'), paused ? 'বাকি থামিয়েছেন — নতুন বুকিং আগে টাকায়' : 'বাকি আবার চালু');
                    return { ...s, gr_agreements: s.gr_agreements.map((a) => (a.id === id ? next : a)), doc_partners: syncPartner(s, next, nextId) };
                });
                notify(paused ? 'বাকি থামানো হলো — দুই পক্ষকে জানানো হয়েছে, নতুন বুকিং আগে টাকায়' : 'বাকি আবার চালু');
            },

            /** End the agreement (either side). Credit off, partner rate stops; existing due stays on the statement. */
            gr_closeAgreement: (id, by) => {
                setState((s) => {
                    const ag0 = (s.gr_agreements || []).find((a) => a.id === id);
                    if (!ag0) return s;
                    const next = logged({ ...ag0, status: 'closed', endsAt: dateOnly(now()) }, who(s, ag0, by), 'চুক্তি বন্ধ করেছেন');
                    return { ...s, gr_agreements: s.gr_agreements.map((a) => (a.id === id ? next : a)), doc_partners: syncPartner(s, next, nextId) };
                });
                notify('চুক্তি বন্ধ — এখন থেকে প্রকাশিত ফি ও আগে টাকা; পুরনো বাকি স্টেটমেন্টে থাকল', 'info');
            },

            /** Partner chat message (the UI already blocked patient data). */
            gr_sendMessage: (doctorId, partnerId, from, text) => {
                const t = String(text || '').trim();
                if (!t) return;
                setState((s) => ({ ...s, gr_chats: post(s, doctorId, partnerId, { from, text: t }) }));
            },

            /** Patient invites a friend by phone (SMS with the member-code link, demo). */
            gr_inviteFriend: (ownerId, phone) => {
                const d = String(phone || '').replace(/\D/g, '');
                setState((s) => ({ ...s, gr_referrals: [{ id: nextId('RF'), ownerId, friend: '', phone: `${d.slice(0, 5)}-XXXX${d.slice(-2)}`, status: 'invited', at: now(), reward: 0 }, ...(s.gr_referrals || [])] }));
                notify('আমন্ত্রণের SMS গেছে (ডেমো) — বন্ধু প্রথম বুকিং করলে দুজনেই ৳৫০ ক্রেডিট');
            },

            /** Pharmacy invites another shop or a doctor. */
            gr_inviteBusiness: (by, { kind, name, phone, area }) => {
                setState((s) => ({ ...s, gr_invites: [{ id: nextId('IV'), by, kind, name: name.trim(), area: area?.trim() || '', phone, status: 'invited', at: now() }, ...(s.gr_invites || [])] }));
                notify(`${name} — আমন্ত্রণ SMS/WhatsApp গেছে (ডেমো)`);
            },

            /** Landing interest card ("আগ্রহী হলে নম্বর দিন"). */
            gr_addInterest: ({ name, phone, area, services }) => {
                setState((s) => ({ ...s, gr_interest: [{ id: nextId('HI'), at: now(), name: name?.trim() || '', phone, area: area?.trim() || '', services }, ...(s.gr_interest || [])] }));
                notify('ধন্যবাদ! সেবা চালু হলে আপনাকে জানাব।');
            },
        };
    },
};
