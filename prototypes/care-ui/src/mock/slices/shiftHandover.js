// শিফট বদল (shift handover) — the morning person leaves at 3, the evening person takes the same drawer. Today it is a
// line in a notebook ("ক্যাশ ৮,৪৫০ বুঝিয়ে দিলাম") and a few words said at the door; the 200 taka gap found at night
// belongs to nobody, and "Karim bhai will come for his Monas at 6" is forgotten.
// Here: outgoing counts the drawer (blind), the app lists what is still open (held bills, customers waiting for a
// medicine, arrived medicine to hand over, online orders running, packets ready, notes) → incoming counts again and
// taps "বুঝে নিলাম". A gap is pinned to the shift it happened in and goes to the owner the same minute.
//
// Own keys (prefix sh_):
//   sh_handovers [{ id, at, outletId, from, fromId, to, toId, expected, counted, diff, shiftDiff, sales:{ count, total, cash, digital, due },
//                   tasks:[{ key, kind, text, to? }], note, status:'waiting'|'accepted'|'cancelled', acceptedAt?, toCounted?, toDiff?, gap? }]
//   register.holder — who has the drawer now (set at accept; DayClose / POS show it).
// Real build: POST /api/v1/pharmacy/shifts/handover, /accept; owner push + SMS on a gap.

import { taka, fmtTime } from '../../lib/format';

const at = (dayOffset, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

export const lastHandover = (s, outletId = 'main') => (s.sh_handovers || []).filter((h) => h.status === 'accepted' && (h.outletId || 'main') === outletId).sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt))[0] || null;
export const waitingHandover = (s, outletId = 'main') => (s.sh_handovers || []).find((h) => h.status === 'waiting' && (h.outletId || 'main') === outletId) || null;

export default {
    seed: () => ({
        sh_handovers: [
            {
                id: 'HO-41', at: at(-1, 15, 5), outletId: 'main', from: 'Rahim', fromId: 'U2', to: 'Mitu Akter', toId: 'U16',
                expected: 8650, counted: 8630, diff: -20, shiftDiff: -20, sales: { count: 46, total: 12840, cash: 6650, digital: 4120, due: 2070 },
                tasks: [
                    { key: 't1', kind: 'request', text: 'Abdul Karim — Azithrocin 500 আনা বাকি, সন্ধ্যায় আসবেন' },
                    { key: 't2', kind: 'note', text: 'ফ্রিজের ইনসুলিন গুনে দেখা হয়েছে — ১২টা' },
                ],
                note: '২০ টাকা খুচরা ফেরত দিতে গিয়ে কম হয়েছে মনে হয়', status: 'accepted', acceptedAt: at(-1, 15, 12), toCounted: 8630, toDiff: 0,
            },
        ],
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        /** Outgoing: hand the drawer over. Returns the handover id. */
        sh_give: (data) => {
            const id = nextId('HO');
            setState((s) => ({ ...s, sh_handovers: [{ id, at: new Date().toISOString(), outletId: s.session?.outletId && s.session.outletId !== 'all' ? s.session.outletId : 'main', status: 'waiting', ...data }, ...(s.sh_handovers || [])] }));
            notify(`বুঝিয়ে দেওয়া হলো — ${data.to} গুনে "বুঝে নিলাম" চাপলে শেষ`);
            return id;
        },
        sh_cancel: (id) => {
            setState((s) => ({ ...s, sh_handovers: s.sh_handovers.map((h) => (h.id === id ? { ...h, status: 'cancelled' } : h)) }));
            notify('শিফট বদল বাতিল — ড্রয়ার আগের জনের কাছেই', 'info');
        },
        /**
         * Incoming: counted the drawer again → accepted. toDiff = incoming count − outgoing count (≠ 0 → both counted
         * differently, the owner decides). A gap at the outgoing count (shiftDiff) or between the two counts → SMS to the owner.
         */
        sh_accept: (id, { toCounted }) => {
            const s0 = getState();
            const h = s0.sh_handovers.find((x) => x.id === id);
            if (!h) return;
            const toDiff = Math.round((Number(toCounted) || 0) - h.counted);
            const gap = Math.abs(h.shiftDiff) >= 1 || Math.abs(toDiff) >= 1;
            const ownerPhone = s0.stk_settings?.profile?.phone || '01711-000001';
            const text = `শিফট বদল ${fmtTime(new Date().toISOString())}: ${h.from} → ${h.to}। হিসাবে ড্রয়ারে ${taka(h.expected)}, ${h.from} গুনেছেন ${taka(h.counted)}${h.shiftDiff ? ` (${h.shiftDiff > 0 ? 'বেশি' : 'কম'} ${taka(Math.abs(h.shiftDiff))})` : ' (মিলেছে)'}${toDiff ? `, ${h.to} পেয়েছেন ${taka(Number(toCounted) || 0)} (আরও ${toDiff > 0 ? 'বেশি' : 'কম'} ${taka(Math.abs(toDiff))})` : ''}।${h.note ? ` নোট: ${h.note}` : ''}`;
            setState((s) => ({
                ...s,
                register: { ...s.register, holder: h.to, holderSince: new Date().toISOString() },
                sh_handovers: s.sh_handovers.map((x) => (x.id === id ? { ...x, status: 'accepted', acceptedAt: new Date().toISOString(), toCounted: Number(toCounted) || 0, toDiff, gap } : x)),
                ...(gap ? { sales_smsLog: [{ id: nextId('SMS'), at: new Date().toISOString(), to: 'মালিক', phone: ownerPhone, kind: 'owner_summary', text, ref: id }, ...(s.sales_smsLog || [])] } : {}),
            }));
            notify(gap ? 'বুঝে নিলেন — টাকার অমিল মালিককে SMS-এ জানানো হয়েছে' : `বুঝে নিলেন — ড্রয়ার এখন ${h.to}-এর কাছে`, gap ? 'info' : 'success');
        },
    }),
};
