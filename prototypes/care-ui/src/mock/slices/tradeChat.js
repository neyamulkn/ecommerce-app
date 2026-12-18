// "কথা" — one conversation per pharmacy ↔ supplier pair (not per order). Text, photo, voice (kept as Bangla text).
// Order / delivery / payment events are NOT copied in: the timeline reads them from the books (POs, collections,
// payments, cheques), so the chat and the account can never disagree — and every argument has its proof.
// A photo or voice list can become an order draft (AI reads it, a person confirms — never auto-sent).
//
// Pair key: `${supplierId}:${outletId}`. The supplier portal is supplier 1 (ME); our pharmacy is its outlet o1.
// From the pharmacy side, other suppliers use outlet 'shifa'.

import { supplierUser as ME } from '../trade';
import { OUR_OUTLET } from '../supplierSync';
import { medicines } from '../data';
import { digits, taka } from '../../lib/format';

const now = () => new Date().toISOString();
const ago = (mins) => new Date(Date.now() - mins * 60000).toISOString();

export const pairKey = (supplierId, outletId) => `${supplierId}:${outletId || (Number(supplierId) === ME ? OUR_OUTLET : 'shifa')}`;
// demo: other suppliers chat with us in-app; a book row linked to a pharmacy found in the market (row.pharmacyId) is on the app too
export const onAppPair = (supplierId, outletId, row) => Number(supplierId) !== ME || outletId === OUR_OUTLET || !!row?.pharmacyId;

/** Unread = messages from the other side not seen yet. side: 'pharmacy' | 'supplier'. */
export const unreadOf = (st, key, side) => (st.tc_threads?.[key] || []).filter((m) => m.from !== side && m.from !== 'system' && !m.seenAt).length;

/** A small "photo of a handwritten list" for the demo (SVG data URL — no network). */
const listPhoto = (lines) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='190'><rect width='300' height='190' fill='#fdf8e7'/>${lines
            .map((l, i) => `<line x1='0' x2='300' y1='${42 + i * 34}' y2='${42 + i * 34}' stroke='#e6dcb8'/><text x='18' y='${34 + i * 34}' font-family='Segoe Print, Comic Sans MS, cursive' font-size='20' fill='#1e3a8a'>${l}</text>`)
            .join('')}</svg>`,
    )}`;

/* ---------- list → order lines (rule-based now; an LLM/vision reader later, same output) ---------- */

const BN = '০১২৩৪৫৬৭৮৯';
const toEn = (s) => String(s).replace(/[০-৯]/g, (d) => BN.indexOf(d));
const UNIT_WORDS = [
    [/বক্স|box|bx/i, 'Box'],
    [/স্ট্রিপ|পাতা|strip|stp/i, 'Strip'],
    [/বোতল|bottle|btl/i, 'Bottle'],
];

/**
 * Read a free list ("Napa 500 - 5 box, Seclo 20 ৩ বক্স, নাপা এক্সট্রা ২") into catalog lines.
 * Longest brand first so "Napa Extra" wins over "Napa". Unknown words are ignored; qty defaults to 1 top pack.
 */
export function readList(text, catalog) {
    const src = toEn(text || '').replace(/[।,;\n]+/g, ' | ');
    const items = catalog
        .map((c) => ({ c, m: medicines.find((x) => x.id === c.medicineId) }))
        .filter((x) => x.m)
        .flatMap(({ c, m }) => [m.brand, m.nameBn, ...(m.aliases || [])].filter(Boolean).map((name) => ({ c, m, name: toEn(name) })))
        .sort((a, b) => b.name.length - a.name.length);
    const found = [];
    let rest = ` ${src} `;
    for (const it of items) {
        const esc = it.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`${esc}\\s*[-–:x×]?\\s*(\\d+)?\\s*([^\\s|]*)`, 'i');
        const hit = rest.match(re);
        if (!hit || found.some((f) => f.medicineId === it.m.id)) continue;
        // Said in strips but sold in boxes → round up to whole boxes (the MR can still change it).
        const unitWord = UNIT_WORDS.find(([r]) => r.test(hit[2] || ''))?.[1];
        const per = (u) => it.m.pack.find((p) => p.unit === u)?.base;
        const n = Number(hit[1]) || 1;
        const qty = unitWord && per(unitWord) && unitWord !== it.c.unit ? Math.max(1, Math.ceil((n * per(unitWord)) / (per(it.c.unit) || 1))) : n;
        // "Fexo বাদ / লাগবে না / cancel" right after the name = take it off the list.
        const at0 = rest.indexOf(hit[0]);
        const tail = rest.slice(at0, at0 + hit[0].length + 14);
        const drop = /বাদ|লাগবে\s*না|cancel|no need/i.test(tail.slice(it.name.length));
        found.push({ medicineId: it.m.id, unit: it.c.unit, qty, rate: it.c.rate, read: hit[0].trim(), qtyMissing: !hit[1], drop });
        rest = rest.replace(hit[0], ' ');
    }
    return found;
}

/**
 * The order the pharmacy is asking for across the WHOLE conversation since the last order was made:
 * later messages win ("Napa ৫ বক্স" … "Napa ৬ করে দিন"), "X বাদ" removes, a name without a number keeps qty 1
 * and is flagged so the supplier can ask. Nothing is sent — it only fills the order form.
 * → { lines:[{ medicineId, unit, qty, rate, qtyMissing }], from:[msg ids], photos:n }
 */
export function draftFromThread(thread, catalog, cutAt = '') {
    const msgs = thread.filter((m) => m.from === 'pharmacy' && (m.at || '') > (cutAt || ''));
    const map = new Map();
    const from = [];
    for (const m of msgs) {
        const src = m.ocr || m.transcript || m.text || '';
        const got = readList(src, catalog);
        if (got.length) from.push(m.id);
        for (const l of got) {
            if (l.drop) { map.delete(l.medicineId); continue; }
            const prev = map.get(l.medicineId);
            map.set(l.medicineId, prev && l.qtyMissing ? prev : l);
        }
    }
    return { lines: [...map.values()].map(({ read, drop, ...l }) => l), from };
}

const seedThreads = () => ({
    [`${ME}:${OUR_OUTLET}`]: [
        { id: 'TC-1', at: ago(60 * 26), from: 'supplier', by: 'Sohel Rana (MR)', kind: 'text', text: 'ভাই, Seclo-তে এই সপ্তাহে ৫ বক্সে ১ বক্স বোনাস আছে।', seenAt: ago(60 * 25) },
        { id: 'TC-2', at: ago(60 * 25), from: 'pharmacy', by: 'Hasan Ali', kind: 'text', text: 'ঠিক আছে, পরের অর্ডারে নেব।', seenAt: ago(60 * 24) },
        { id: 'TC-3', at: ago(95), from: 'pharmacy', by: 'Hasan Ali', kind: 'photo', img: listPhoto(['Napa 500 — 5 box', 'Seclo 20 — 3 box', 'Fexo 120 — 2 box']), ocr: 'Napa 500 - 5 box, Seclo 20 - 3 box, Fexo 120 - 2 box', text: 'এগুলো লাগবে' },
        { id: 'TC-4', at: ago(40), from: 'pharmacy', by: 'Hasan Ali', kind: 'voice', secs: 9, transcript: 'রহমান ভাই, কাল সকালে নাপা এক্সট্রা ২ বক্স আর Comet 500 ১ বক্স দিয়েন।' },
        { id: 'TC-5', at: ago(12), from: 'pharmacy', by: 'Hasan Ali', kind: 'text', text: 'Fexo 120 লাগবে না, আর Zimax দিয়েন।' },
    ],
    '2:shifa': [{ id: 'TC-21', at: ago(60 * 30), from: 'supplier', by: 'ABC Pharma', kind: 'text', text: 'Sergel-এর নতুন ব্যাচ এসেছে, লাগলে জানাবেন।' }],
});

export default {
    seed: () => ({ tc_threads: seedThreads(), tc_cut: {} }),

    actions: ({ setState, getState, notify, nextId }) => ({
        /** Send in a pair thread. Supplier → a shop not on the app: also goes as SMS with a reply link (no install). */
        tc_send: (key, { from, by, text = '', img, secs, transcript, ocr }) => {
            const id = nextId('TC');
            const [sid, outletId] = key.split(':');
            const s0 = getState();
            const outlet = s0.supplierOutletBook?.find((o) => o.id === outletId);
            const offApp = !onAppPair(sid, outletId, outlet);
            const kind = img ? 'photo' : transcript ? 'voice' : 'text';
            const smsId = offApp && from === 'supplier' ? nextId('SMS') : null;
            setState((s) => ({
                ...s,
                tc_threads: { ...s.tc_threads, [key]: [...(s.tc_threads?.[key] || []), { id, at: now(), from, by, kind, text, img, secs, transcript, ocr, ...(smsId ? { via: 'sms' } : {}) }] },
                ...(smsId ? { sup_smsOut: [{ id: smsId, at: now(), to: outlet?.name, phone: outlet?.phone, text: `${s.sup_profile?.name || 'Rahman Medicine'}: ${transcript || text || 'ছবি পাঠিয়েছে'} — উত্তর দিন: nkpharmix.app/c/${outletId}` }, ...(s.sup_smsOut || [])] } : {}),
            }));
            if (smsId) notify(`${outlet?.name} অ্যাপে নেই — মেসেজটা SMS-এ লিংকসহ গেছে`, 'info');
        },

        /** Opening the thread marks the other side's messages as seen ("দেখেছে ✓" for them). */
        tc_markSeen: (key, side) => {
            const list = getState().tc_threads?.[key] || [];
            if (!list.some((m) => m.from !== side && m.from !== 'system' && !m.seenAt)) return;
            setState((s) => ({ ...s, tc_threads: { ...s.tc_threads, [key]: (s.tc_threads[key] || []).map((m) => (m.from !== side && !m.seenAt ? { ...m, seenAt: now() } : m)) } }));
        },

        /** The draft became an order: its messages show "✓ অর্ডার PO-…", and the next draft starts after now. */
        tc_linkOrder: (key, msgIds, poId) => {
            const ids = [].concat(msgIds || []);
            setState((s) => ({
                ...s,
                tc_threads: { ...s.tc_threads, [key]: (s.tc_threads[key] || []).map((m) => (ids.includes(m.id) ? { ...m, orderId: poId } : m)) },
                tc_cut: { ...(s.tc_cut || {}), [key]: now() },
            }));
        },

        /** "খসড়া বাদ দিন" — nothing in the conversation so far is an order. */
        tc_clearDraft: (key) => setState((s) => ({ ...s, tc_cut: { ...(s.tc_cut || {}), [key]: now() } })),
    }),
};

/**
 * Timeline events read from the books for this pair (no copies): orders, dispatch, receipt, money, cheques.
 * → [{ id, at, icon, text, tone, to }]
 */
export function pairEvents(st, supplierId, outletId, side) {
    const sid = Number(supplierId);
    const isShifa = outletId === OUR_OUTLET || outletId === 'shifa';
    const pos = (st.purchaseOrders || []).filter((p) => p.supplierId === sid && (isShifa ? p.pharmacyId === 'shifa' : p.outletId === outletId));
    const t = (n) => taka(Math.round(n));
    const total = (p) => p.lines.reduce((a, l) => a + l.qty * (l.rate || 0), 0);
    const ordersTo = side === 'supplier' ? '/supplier/orders' : '/pharmacy/buy-list?tab=po';
    const ev = [];
    for (const p of pos) {
        ev.push({ id: `${p.id}-o`, at: p.at, kind: 'order', text: `${p.status === 'proposed' ? 'MR অর্ডার — দোকানের "ঠিক আছে" বাকি' : 'অর্ডার'} ${p.id} · ${t(total(p))}${p.takenBy ? ` · ${p.takenBy}` : ''}`, to: ordersTo });
        if (p.dispatchedAt && !p.memo) ev.push({ id: `${p.id}-d`, at: p.dispatchedAt, kind: 'truck', text: `মাল পাঠানো হয়েছে ${p.id}${p.deliveryBy ? ` · ${p.deliveryBy}` : ''}`, to: ordersTo });
        if (p.memo) ev.push({ id: `${p.id}-m`, at: p.dispatchedAt || p.at, kind: 'truck', text: `মেমো দেওয়া ${p.id} · ${t(total(p))}`, to: ordersTo });
        if (p.receivedAt && !p.memo) ev.push({ id: `${p.id}-r`, at: p.receivedAt, kind: 'check', text: `মাল বুঝে নিয়েছে ${p.id}`, to: ordersTo });
    }
    if (sid === ME) {
        for (const r of (st.sup_recalls || []).filter((x) => x.outlets.some((o) => o.outletId === (isShifa ? OUR_OUTLET : outletId)))) {
            const o = r.outlets.find((x) => x.outletId === (isShifa ? OUR_OUTLET : outletId));
            ev.push({ id: r.id, at: r.at, kind: 'check', text: `রিকল: ${medicines.find((m) => m.id === r.medicineId)?.brand} ব্যাচ ${r.batch} — ${o.status === 'returned' ? 'ফেরত এসেছে' : 'বিক্রি বন্ধ, ফেরত দিন'}`, to: side === 'supplier' ? '/supplier/stock' : '/pharmacy' });
        }
        for (const c of (st.sup_collections || []).filter((c) => c.outletId === (isShifa ? OUR_OUTLET : outletId))) {
            const label = c.status === 'pending' ? 'টাকা — দোকানের "ঠিক আছে" বাকি' : c.status === 'disputed' ? 'টাকা — দোকান বলেছে মেলেনি' : c.status === 'bounced' ? 'চেক ফেরত' : 'টাকা পাওয়া গেছে';
            ev.push({ id: c.id, at: c.at, kind: 'money', text: `${label} ${t(c.amount)} · ${c.method}${c.by ? ` · ${c.by}` : ''}`, to: side === 'supplier' ? '/supplier/finance?tab=collections' : '/pharmacy/suppliers' });
        }
    } else if (isShifa) {
        const MBN = { Cash: 'নগদ', bKash: 'bKash', Nagad: 'নগদ (Nagad)', Bank: 'ব্যাংক', Card: 'কার্ড', Cheque: 'চেক' };
        for (const p of (st.stk_payments || []).filter((x) => x.partyType === 'supplier' && x.partyId === sid)) ev.push({ id: p.id, at: p.at, kind: 'money', text: `টাকা দেওয়া ${t(p.amount)} · ${MBN[p.method] || p.method}`, to: side === 'supplier' ? '/field' : '/pharmacy/suppliers' });
    }
    // order cards (orderDeal.js): one line per card at its latest state → opens the card (docs/cross/order-deal.md)
    const DEAL_BN = { sent: 'লিস্ট পাঠানো — সাপ্লায়ারের উত্তর বাকি', countered: 'দোকান দর কষেছে — সাপ্লায়ারের উত্তর বাকি', answered: 'সাপ্লায়ার উত্তর দিয়েছে — দোকানের "রাজি" বাকি', ordered: 'রাজি — অর্ডার হয়েছে', cancelled: 'বাতিল' };
    for (const d of (st.dl_deals || []).filter((x) => x.supplierId === sid && (isShifa ? x.pharmacyId === 'shifa' : x.outletId === outletId))) {
        ev.push({ id: `deal-${d.id}`, at: d.updatedAt || d.at, kind: d.status === 'ordered' ? 'check' : 'order', text: `অর্ডার কার্ড ${d.id} (${digits(d.lines.length)}টা ওষুধ) · ${DEAL_BN[d.status]}${d.poId ? ` · ${d.poId}` : ''}`, to: side === 'supplier' ? `/supplier/order-talk?d=${d.id}` : `/pharmacy/buy-list?d=${d.id}` });
    }
    return ev;
}
