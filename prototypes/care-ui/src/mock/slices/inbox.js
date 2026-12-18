// মেসেজ — ONE inbox per portal (rules: docs/cross/messaging-inbox.md). Phase 1: supplier ↔ pharmacy, pharmacy ↔
// pharmacy, team. Two stores feed it:
//   tc_threads (tradeChat.js) — connected pharmacy ↔ supplier pairs (orders / money events come from the books)
//   ib_msgs (here)            — every other thread, keyed by kind:
//       'mk:<platformId>'   pharmacy ↔ a platform supplier it is NOT connected to yet (first contact from "সাপ্লায়ার খুঁজুন").
//                           On connect (stk_acceptConnect) these messages MOVE into the pair's tc thread — one conversation for life.
//       'p2p:<pharmacyId>'  pharmacy ↔ another pharmacy (stock network: borrow / give / settle)
//       'team:pharmacy' | 'team:supplier'  everyone in the same organisation
// Message: { id, at, from: 'us' | 'them', by, text, img?, card?: { type, title, to }, seenAt? }  ('us' = this portal's org)
// A thread exists only where a real relationship exists; this file never lets a supplier reach a patient or doctor.

import { supplierUser as ME } from '../trade';
import { pairKey, unreadOf, onAppPair } from './tradeChat';
import { orgAccess, shopsInScope } from './orgStaff';

const now = () => new Date().toISOString();
const ago = (mins) => new Date(Date.now() - mins * 60000).toISOString();

// Pharmacy roles that see the business buckets (supplier money, other pharmacies). Everyone sees "টিম".
const TRADE_ROLES = ['owner', 'co_owner', 'general_manager', 'branch_manager', 'manager', 'accountant', 'inventory_manager', 'purchase_manager', 'store'];

export const BUCKETS = {
    pharmacy: [
        { value: 'all', label: 'সব' },
        { value: 'supplier', label: 'সাপ্লায়ার' },
        { value: 'p2p', label: 'অন্য ফার্মেসি' },
        { value: 'team', label: 'টিম' },
    ],
    supplier: [
        { value: 'all', label: 'সব' },
        { value: 'shop', label: 'ফার্মেসি' },
        { value: 'team', label: 'টিম' },
    ],
};

export const QUICK = {
    mk: ['আপনার দামের লিস্ট পাঠাবেন?', 'বাকিতে দেবেন? কত দিনের?', 'আমার এলাকায় ডেলিভারি দেন?'],
    p2p: ['আছে, পাঠাচ্ছি', 'এখন নেই', 'কাল ফেরত দেব', 'হিসাবটা মিলিয়ে নিই'],
    team: ['ঠিক আছে', 'করছি', 'শেষ হয়েছে', 'একটু পরে'],
};

/** Who am I on this portal (name shown on my messages). */
export const meName = (st, side) => (side === 'supplier' ? orgAccess(st, 'supplier')?.member?.name || 'Rahman Medicine' : st.session?.userName || 'Hasan Ali');

const ibUnread = (list, me) => list.filter((m) => !m.seenAt && (m.from === 'them' || (m.from === 'us' && m.by !== me && m.team))).length;

/**
 * Inbox rows for a portal: [{ key, store:'tc'|'ib', bucket, title, sub, last, unread, onApp, phone, tc?: { supplierId, outletId } }].
 * side: 'pharmacy' | 'supplier'. Staff only get the buckets their role may see.
 */
export function inboxThreads(st, side, role) {
    const rows = [];
    const me = meName(st, side);
    const ib = st.ib_msgs || {};
    const lastOf = (list) => list[list.length - 1];
    if (side === 'pharmacy') {
        const trade = !role || TRADE_ROLES.includes(role);
        if (trade) {
            for (const s of st.suppliers || []) {
                const key = pairKey(s.id);
                const list = st.tc_threads?.[key] || [];
                if (s.status !== 'connected' && !list.length) continue;
                rows.push({ key: `tc:${s.id}`, store: 'tc', tc: { supplierId: s.id }, bucket: 'supplier', title: s.name, sub: s.companies?.join(', '), last: lastOf(list), unread: unreadOf(st, key, 'pharmacy'), onApp: true, phone: s.phone });
            }
            for (const [k, list] of Object.entries(ib)) {
                if (k.startsWith('mk:')) {
                    const p = (st.stk_platformSuppliers || []).find((x) => x.id === k.slice(3));
                    rows.push({ key: k, store: 'ib', bucket: 'supplier', title: p?.name || 'সাপ্লায়ার', sub: 'এখনো যুক্ত নন', last: lastOf(list), unread: ibUnread(list, me), onApp: true, phone: p?.phone });
                }
                if (k.startsWith('p2p:')) {
                    const p = (st.networkPharmacies || []).find((x) => x.id === k.slice(4));
                    rows.push({ key: k, store: 'ib', bucket: 'p2p', title: p?.name || 'ফার্মেসি', sub: p?.area, last: lastOf(list), unread: ibUnread(list, me), onApp: true, phone: p?.phone });
                }
            }
        }
        const team = ib['team:pharmacy'] || [];
        rows.push({ key: 'team:pharmacy', store: 'ib', bucket: 'team', title: 'দোকানের টিম', sub: 'মালিক আর সব কর্মী', last: lastOf(team), unread: ibUnread(team, me), onApp: true, team: true });
    } else {
        for (const o of shopsInScope(st, orgAccess(st, 'supplier'))) {
            const key = pairKey(ME, o.id);
            const list = st.tc_threads?.[key] || [];
            rows.push({ key: `tc:${o.id}`, store: 'tc', tc: { supplierId: ME, outletId: o.id }, bucket: 'shop', title: o.name, sub: o.area, last: lastOf(list), unread: unreadOf(st, key, 'supplier'), onApp: onAppPair(ME, o.id, o), phone: o.phone });
        }
        const team = ib['team:supplier'] || [];
        rows.push({ key: 'team:supplier', store: 'ib', bucket: 'team', title: 'আমাদের টিম', sub: 'অফিস, MR, ডেলিভারি', last: lastOf(team), unread: ibUnread(team, me), onApp: true, team: true });
    }
    return rows.sort((a, b) => b.unread - a.unread || (b.last?.at || '').localeCompare(a.last?.at || ''));
}

/** Total unread for the 💬 badge. */
export const inboxUnread = (st, side, role) => inboxThreads(st, side, role).reduce((a, r) => a + r.unread, 0);

const seedMsgs = () => ({
    'p2p:lazz': [
        { id: 'IB-1', at: ago(60 * 20), from: 'them', by: 'Mahbub (Lakeside Pharma)', text: 'P2P-12-এর ৬টা ট্যাবলেটের হিসাবটা দেখে নেবেন? কাল মিলিয়ে নিই।', card: { type: 'p2p', title: 'স্টক নেটওয়ার্ক · P2P-12', to: '/pharmacy/stock-network' } },
    ],
    'team:pharmacy': [
        { id: 'IB-2', at: ago(70), from: 'us', team: true, by: 'Shirin Akter', text: 'Napa 500 প্রায় শেষ, ২ বক্স আছে।', seenAt: ago(60) },
        { id: 'IB-3', at: ago(62), from: 'us', team: true, by: 'Hasan Ali', text: 'ঠিক আছে, রহমান ভাইকে বলে দিচ্ছি।' },
        { id: 'IB-4', at: ago(25), from: 'us', team: true, by: 'Shirin Akter', text: 'রহমানের মাল এসেছে, Seclo-র একটা বক্স ভাঙা — ছবি তুলে রেখেছি।' },
    ],
    'team:supplier': [{ id: 'IB-5', at: ago(90), from: 'us', team: true, by: 'Sohel Rana', text: 'Popular Medicine থেকে ৫,০০০ নিয়েছি, কাল অফিসে জমা দেব।' }],
});

export default {
    seed: () => ({ ib_msgs: seedMsgs() }),

    actions: ({ setState, getState, notify, nextId }) => {
        const add = (key, row) => setState((s) => ({ ...s, ib_msgs: { ...(s.ib_msgs || {}), [key]: [...((s.ib_msgs || {})[key] || []), { id: nextId('IB'), at: now(), ...row }] } }));
        return {
            /** Send in an inbox thread. Demo: a supplier / pharmacy on the other side answers a moment later. */
            ib_send: (key, { by, text = '', img, card }) => {
                const t = String(text || '').trim();
                if (!t && !img && !card) return;
                const team = key.startsWith('team:');
                add(key, { from: 'us', by, text: t, img, card, ...(team ? { team: true } : {}) });
                if (key.startsWith('mk:')) {
                    const p = (getState().stk_platformSuppliers || []).find((x) => x.id === key.slice(3));
                    setTimeout(() => add(key, { from: 'them', by: p?.name || 'সাপ্লায়ার', text: `ধন্যবাদ! ${p?.name || 'আমরা'} — দর আর ডেলিভারির সময় জানাচ্ছি। যুক্ত হলে সব দাম আর সরাসরি অর্ডার পাবেন।` }), 1500);
                }
                if (key.startsWith('p2p:')) {
                    const p = (getState().networkPharmacies || []).find((x) => x.id === key.slice(4));
                    setTimeout(() => add(key, { from: 'them', by: p?.name || 'ফার্মেসি', text: 'ঠিক আছে ভাই, দেখছি।' }), 1500);
                }
            },

            /** Opening a thread marks what the other side (or other team members) wrote as seen. */
            ib_markSeen: (key, me) => {
                const list = getState().ib_msgs?.[key] || [];
                const isOther = (m) => m.from === 'them' || (m.team && m.by !== me);
                if (!list.some((m) => isOther(m) && !m.seenAt)) return;
                setState((s) => ({ ...s, ib_msgs: { ...s.ib_msgs, [key]: (s.ib_msgs[key] || []).map((m) => (isOther(m) && !m.seenAt ? { ...m, seenAt: now() } : m)) } }));
            },

            /** Start (or open) a thread with another pharmacy — only from a stock-network relation. */
            ib_open: (key) => {
                if (!(getState().ib_msgs || {})[key]) setState((s) => ({ ...s, ib_msgs: { ...(s.ib_msgs || {}), [key]: [] } }));
                return key;
            },
        };
    },
};
