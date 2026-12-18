// মাঠের খাতা — a personal workbook for a field person (MR / delivery man) whose EMPLOYER is not on the app yet.
// The person's own phone, own shops, own memos and cash; the employer still sees the day by SMS (no app needed);
// shops on the app get the memo as goods to receive and confirm cash themselves; when the employer joins, the owner
// approves which shops / dues move into the company book and the person becomes that company's MR.
// Demo: Rubel Hossain, MR of "Karim Enterprise" (Shifa Pharmacy already keeps Karim as a local supplier, id 4).

import { medicines } from '../data';
import { daysFromNow, digits, fmtQty } from '../../lib/format';

const now = () => new Date().toISOString();
const ago = (d, h = 11) => {
    const x = new Date();
    x.setDate(x.getDate() - d);
    x.setHours(h, 0, 0, 0);
    return x.toISOString();
};
const med = (id) => medicines.find((m) => m.id === id);
const t = (n) => digits(`৳${Math.round(n).toLocaleString('en-IN')}`);
export const isToday = (iso) => iso && new Date(iso).toDateString() === new Date().toDateString();

/** Default selling rate per top pack for a medicine (the person can change it; the employer's list replaces it later). */
export const defaultRate = (m) => Math.round(m.cost * m.pack[0].base);

/** Today's numbers + cash in hand (collected cash − handed to the owner). */
export function fieldDay(st) {
    const memos = (st.field_memos || []).filter((m) => isToday(m.at));
    const cols = (st.field_collections || []).filter((c) => isToday(c.at) && c.status !== 'disputed');
    const handed = (st.field_handovers || []).filter((h) => isToday(h.at)).reduce((a, h) => a + h.amount, 0);
    const cash = cols.filter((c) => c.method === 'Cash').reduce((a, c) => a + c.amount, 0);
    return {
        memos: memos.length,
        sold: memos.reduce((a, m) => a + m.total, 0),
        collected: cols.reduce((a, c) => a + c.amount, 0),
        cash,
        inHand: Math.max(0, cash - handed),
        handed,
        due: (st.field_shops || []).reduce((a, s) => a + (s.due || 0), 0),
    };
}

/** What the employer gets every night by SMS — the whole day in one line. */
export function summarySms(st) {
    const ws = st.field_ws;
    const d = fieldDay(st);
    return `${ws.employer.name}: আজ ${ws.name} — মেমো ${digits(d.memos)}টা ${t(d.sold)} · তোলা ${t(d.collected)} (নগদ ${t(d.cash)}) · হাতে ${t(d.inHand)} · বাজারে বাকি ${t(d.due)}। বিস্তারিত: nkpharmix.app/f/${ws.id}`;
}

const seed = () => ({
    field_ws: {
        id: 'fw1', name: 'Rubel Hossain', phone: '01715-246810', role: 'mr', status: 'solo', startedAt: ago(20), zone: 'ঢাকা — মিরপুর',
        employer: { name: 'Karim Enterprise', owner: 'Abdul Karim', phone: '01911-778899', supplierId: 4 },
    },
    field_shops: [
        { id: 'fs1', name: 'Shifa Pharmacy', area: 'Mirpur 10', phone: '01811-000111', onApp: true, due: 28000, lastVisit: ago(3) },
        { id: 'fs2', name: 'Lakeside Pharma', area: 'Mirpur 2', phone: '01833-000333', due: 2600, lastVisit: ago(6) },
        { id: 'fs3', name: 'Maa Pharmacy', area: 'Kazipara', phone: '01844-000444', due: 0, lastVisit: ago(9) },
        { id: 'fs4', name: 'New Life Pharmacy', area: 'Mirpur 12', phone: '01866-000666', due: 1800, lastVisit: ago(12) },
    ],
    field_memos: [{ id: 'FM-3', at: ago(3, 12), shopId: 'fs2', lines: [{ medicineId: 7, unit: 'Box', qty: 2, rate: 384 }], total: 768, paid: 0 }],
    field_collections: [{ id: 'FC-2', at: ago(3, 13), shopId: 'fs2', amount: 1500, method: 'Cash', status: 'ok' }],
    field_handovers: [],
    field_sms: [],
    field_route: [], // shop ids to deliver today (delivery role)
    // Other people keeping a workbook for the SAME employer phone (other districts). The owner finds them all at once on
    // joining. Summary rows only in the demo — each is a whole workbook like Rubel's in the real app. demo: true = নমুনা.
    field_books: [
        { id: 'fw2', name: 'Sohel Rana', phone: '01722-334455', role: 'mr', zone: 'চট্টগ্রাম', shops: 31, due: 184500, inHand: 6200, disputed: 1, status: 'solo', demo: true },
        { id: 'fw3', name: 'Jamal Uddin', phone: '01755-667788', role: 'delivery', zone: 'সিলেট', shops: 22, due: 96300, inHand: 0, disputed: 0, status: 'solo', demo: true },
    ],
    field_company: null, // after the owner joins: { name, owner, mrs: [...], zones: [...], shops, due, trialUntil }
});

export default {
    seed,
    actions: ({ setState, getState, notify, nextId }) => ({
        field_setRole: (role) => setState((s) => ({ ...s, field_ws: { ...s.field_ws, role } })),

        field_addShop: ({ name, phone, area }) => {
            const s0 = getState();
            const id = nextId('FS');
            // A shop already on the app (same phone) is linked: it will get memos as goods to receive.
            const onApp = (s0.supplierOutletBook || []).some((o) => o.status === 'connected' && o.phone.replace(/\D/g, '') === phone.replace(/\D/g, '') && o.name === 'Shifa Pharmacy');
            setState((s) => ({ ...s, field_shops: [...s.field_shops, { id, name, phone, area, due: 0, onApp }] }));
            notify(onApp ? `${name} অ্যাপে আছে — মেমো তাদের "মাল বুঝে নিন"-এ যাবে` : `${name} যোগ হয়েছে`);
            return id;
        },

        /**
         * Memo at the shop: lines [{ medicineId, unit, qty, rate }], paid now. Shop on the app → goods arrive in its
         * "মাল বুঝে নিন" (from the employer, which it keeps as a local supplier) and the cash waits for its "ঠিক আছে".
         * Other shops → SMS memo in the employer's name, signed by the MR.
         */
        field_memo: ({ shopId, lines, paid = 0, method = 'Cash', later = false }) => {
            const s0 = getState();
            const ws = s0.field_ws;
            const shop = s0.field_shops.find((x) => x.id === shopId);
            if (!shop || !lines.length) return;
            // "পরে দেব": an order first (same as the company app) — app shop confirms it; nothing is due until delivered.
            if (later) {
                const mid = nextId('FM');
                const poId = shop.onApp ? nextId('PO') : null;
                const total0 = lines.reduce((a, l) => a + l.qty * l.rate, 0);
                setState((s) => ({
                    ...s,
                    field_memos: [{ id: mid, at: now(), shopId, lines, total: total0, paid: 0, status: 'ordered', ...(poId ? { poId } : {}) }, ...s.field_memos],
                    purchaseOrders: poId ? [{ id: poId, supplierId: ws.employer.supplierId, pharmacyId: 'shifa', at: now(), status: 'proposed', fromField: true, takenBy: `${ws.name} (MR)`, lines: lines.map((l) => ({ ...l, expiry: daysFromNow(540) })) }, ...s.purchaseOrders] : s.purchaseOrders,
                }));
                notify(shop.onApp ? `অর্ডার ${shop.name}-এর অ্যাপে গেছে — "ঠিক আছে" বললে মাল দিয়ে আসবেন` : 'অর্ডার খাতায় উঠেছে — মাল দেওয়ার দিন "মাল দিলাম" চাপুন');
                return mid;
            }
            const total = lines.reduce((a, l) => a + l.qty * l.rate, 0);
            const pay = Math.min(Number(paid) || 0, total);
            const ids = { memo: nextId('FM'), col: nextId('FC'), sms: nextId('SMS'), po: nextId('PO') };
            const items = lines.map((l) => `${med(l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join(', ');
            const smsText = `${ws.employer.name}: মেমো — ${items}। মোট ${t(total)}${pay ? `, দিলেন ${t(pay)}` : ''}। মোট বাকি ${t((shop.due || 0) + total - pay)}। MR: ${ws.name} ${ws.phone}`;
            setState((s) => ({
                ...s,
                field_memos: [{ id: ids.memo, at: now(), shopId, lines, total, paid: pay, ...(shop.onApp ? { poId: ids.po } : {}) }, ...s.field_memos],
                field_shops: s.field_shops.map((x) => (x.id === shopId ? { ...x, due: (x.due || 0) + total - pay, lastVisit: now() } : x)),
                field_collections: pay > 0 ? [{ id: ids.col, at: now(), shopId, amount: pay, method, status: shop.onApp ? 'pending' : 'ok', memoId: ids.memo }, ...s.field_collections] : s.field_collections,
                field_sms: shop.onApp ? s.field_sms : [{ id: ids.sms, at: now(), to: shop.name, phone: shop.phone, text: smsText }, ...s.field_sms],
                // Shop on the app: the goods are in its hands already → a "dispatched" order from that supplier to receive.
                purchaseOrders: shop.onApp
                    ? [{ id: ids.po, supplierId: ws.employer.supplierId, pharmacyId: 'shifa', at: now(), status: 'dispatched', dispatchedAt: now(), fromField: true, takenBy: `${ws.name} (MR)`, lines: lines.map((l) => ({ ...l, expiry: daysFromNow(540) })) }, ...s.purchaseOrders]
                    : s.purchaseOrders,
            }));
            notify(shop.onApp ? `${shop.name}-এর অ্যাপে "মাল বুঝে নিন"-এ গেছে` : `মেমো SMS গেছে ${shop.name}-কে`);
            return ids.memo;
        },

        /**
         * A "পরে দেব" order is handed over now: due goes up in the workbook; app shop → its confirmed order moves to
         * "মাল বুঝে নিন" (dispatched); other shop → the SMS memo goes now.
         */
        field_deliverMemo: (memoId) => {
            const s0 = getState();
            const m = s0.field_memos.find((x) => x.id === memoId);
            const shop = m && s0.field_shops.find((x) => x.id === m.shopId);
            if (!m || !shop) return;
            const ws = s0.field_ws;
            const smsId = nextId('SMS');
            const items = m.lines.map((l) => `${med(l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join(', ');
            setState((s) => ({
                ...s,
                field_memos: s.field_memos.map((x) => (x.id === memoId ? { ...x, status: 'delivered', deliveredAt: now() } : x)),
                field_shops: s.field_shops.map((x) => (x.id === m.shopId ? { ...x, due: (x.due || 0) + m.total, lastVisit: now() } : x)),
                purchaseOrders: m.poId ? s.purchaseOrders.map((p) => (p.id === m.poId ? { ...p, status: 'dispatched', dispatchedAt: now() } : p)) : s.purchaseOrders,
                field_sms: shop.onApp ? s.field_sms : [{ id: smsId, at: now(), to: shop.name, phone: shop.phone, text: `${ws.employer.name}: মেমো — ${items}। মোট ${t(m.total)}। মোট বাকি ${t((shop.due || 0) + m.total)}। MR: ${ws.name} ${ws.phone}` }, ...s.field_sms],
            }));
            notify(shop.onApp ? `${shop.name}-এর "মাল বুঝে নিন"-এ গেছে` : `মেমো SMS গেছে ${shop.name}-কে`);
        },

        /** Cash / bKash taken at a shop. Shop on the app confirms it ("ঠিক আছে") before its own book changes. */
        field_collect: ({ shopId, amount, method = 'Cash' }) => {
            const s0 = getState();
            const shop = s0.field_shops.find((x) => x.id === shopId);
            const id = nextId('FC');
            setState((s) => ({
                ...s,
                field_collections: [{ id, at: now(), shopId, amount, method, status: shop?.onApp ? 'pending' : 'ok' }, ...s.field_collections],
                field_shops: s.field_shops.map((x) => (x.id === shopId ? { ...x, due: Math.max(0, (x.due || 0) - amount), lastVisit: now() } : x)),
            }));
            notify(shop?.onApp ? `৳${amount} লেখা হলো — ${shop.name} অ্যাপে "ঠিক আছে" বলবে` : `৳${amount} তোলা লেখা হলো`);
        },

        /** Pharmacy (on the app) answers a collection written by the MR. */
        field_answerCollection: (colId, ok) => {
            setState((s) => ({ ...s, field_collections: s.field_collections.map((c) => (c.id === colId ? { ...c, status: ok ? 'confirmed' : 'disputed' } : c)) }));
        },

        field_handover: (amount) => {
            setState((s) => ({ ...s, field_handovers: [{ id: nextId('FH'), at: now(), amount }, ...s.field_handovers] }));
            notify(`৳${amount} মালিককে দেওয়া লেখা হলো`);
        },

        /** Tonight's summary to the employer's phone (the real app sends it by itself at 9 pm). */
        field_sendSummary: () => {
            const s0 = getState();
            setState((s) => ({ ...s, field_sms: [{ id: nextId('SMS'), at: now(), to: s.field_ws.employer.owner, phone: s.field_ws.employer.phone, text: summarySms(s0), kind: 'summary' }, ...s.field_sms] }));
            notify(`আজকের হিসাব SMS-এ গেছে ${s0.field_ws.employer.owner}-কে`);
        },

        field_toggleRoute: (shopId) => setState((s) => ({ ...s, field_route: s.field_route.includes(shopId) ? s.field_route.filter((x) => x !== shopId) : [...s.field_route, shopId] })),

        /** Invite the employer to the app (they see the benefit already through the night SMS). */
        field_invite: () => {
            setState((s) => ({ ...s, field_ws: { ...s.field_ws, status: 'invited', invitedAt: now() }, field_sms: [{ id: nextId('SMS'), at: now(), to: s.field_ws.employer.owner, phone: s.field_ws.employer.phone, kind: 'invite', text: `${s.field_ws.name} আপনার দোকানগুলোর হিসাব NKPharmix-এ রাখছেন। আপনি যুক্ত হলে সব অর্ডার, বাকি আর টাকা আপনার নিজের অ্যাপে পাবেন: nkpharmix.app/join` }, ...s.field_sms] }));
            notify('মালিককে আমন্ত্রণ SMS গেছে');
        },

        /** Demo only: the employer signed up. The app finds every workbook that named this owner's phone. */
        field_simJoin: () => setState((s) => ({ ...s, field_ws: { ...s.field_ws, status: 'joined', joinedAt: now() } })),

        /** Owner asks the people he picked to join his company (Rubel already asked him, so he is in). Each says yes on
         *  their own phone — demo: they say yes after a moment. Nobody's book moves without both sides agreeing. */
        field_ownerInvite: (ids) => {
            setState((s) => ({ ...s, field_books: s.field_books.map((b) => (ids.includes(b.id) ? { ...b, status: 'asked' } : b)) }));
            notify(`${ids.length} জনকে আমন্ত্রণ গেছে — তাঁরা "হ্যাঁ" বললে খাতা দেখা যাবে`);
            setTimeout(() => setState((s) => ({ ...s, field_books: s.field_books.map((b) => (ids.includes(b.id) && b.status === 'asked' ? { ...b, status: 'accepted' } : b)) })), 1500);
        },

        /** Owner approved: the chosen shops (with dues) of every accepted workbook move into the company book; zones are
         *  made from each person's area; everyone becomes the company's MR / delivery; the company starts on the team
         *  plan (trial). Pharmacies that kept this employer as a local supplier now see it on the app — same row, same due. */
        field_merge: ({ shopIds, bookIds = [] }) => {
            const s0 = getState();
            const ws = s0.field_ws;
            const books = s0.field_books.filter((b) => bookIds.includes(b.id) && b.status === 'accepted');
            const mine = s0.field_shops.filter((x) => shopIds.includes(x.id));
            const people = [{ name: ws.name, role: ws.role, zone: ws.zone, shops: mine.length, due: mine.reduce((a, x) => a + (x.due || 0), 0) }, ...books.map((b) => ({ name: b.name, role: b.role, zone: b.zone, shops: b.shops, due: b.due }))];
            const trial = new Date();
            trial.setDate(trial.getDate() + 30);
            setState((s) => ({
                ...s,
                field_ws: { ...s.field_ws, status: 'linked', linkedAt: now(), merged: shopIds },
                field_books: s.field_books.map((b) => (bookIds.includes(b.id) && b.status === 'accepted' ? { ...b, status: 'linked' } : b)),
                field_company: { name: ws.employer.name, owner: ws.employer.owner, people, zones: people.map((p) => p.zone), shops: people.reduce((a, p) => a + p.shops, 0), due: people.reduce((a, p) => a + p.due, 0), trialUntil: trial.toISOString(), at: now() },
                suppliers: (s.suppliers || []).map((x) => (x.id === ws.employer.supplierId ? { ...x, status: 'connected', joinedAt: now() } : x)),
            }));
            notify(`${ws.employer.name}-এর খাতায় ${people.length} জনের হিসাব গেছে — সবাই এখন কোম্পানির টিমে`);
        },
    }),
};
