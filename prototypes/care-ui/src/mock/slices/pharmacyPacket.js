// মাসিক ওষুধের প্যাকেট — BP / diabetes / thyroid patients buy the same medicines every month. Today the shop keeps a
// notebook, phones them, puts a bag aside and writes the khata. Here: one list per person + a day of the month →
// SMS 3 days before ("ঠিক থাকলে 1, এ মাসে না লাগলে 2") by itself → staff taps "রেডি" (SMS: রেডি / আজ পৌঁছাবে) →
// "বিক্রি" opens POS with the lines and the customer → that month is marked দেওয়া হয়েছে.
// The patient (or the son/daughter in the family app) sees the packet and answers with one tap.
//
// Own keys (prefix pk_):
//   pk_packets { id, pharmacyId, customerId, name, phone, patientId?, forName?, lines:[{ medicineId, unit, qty }], day (1–28),
//                mode:'pickup'|'home', address?, pay:'cash'|'due'|'bkash', status:'requested'|'active'|'paused', rxId?, note?, from:'YYYY-MM',
//                requestedAt? (status 'requested' = the patient asked from the app; the shop checks price / stock and turns it on),
//                months: { 'YYYY-MM': { asked?, askedAt?, reply?:'ok'|'skip', replyAt?, ready?, readyAt?, status?:'done'|'skipped', invoiceId?, at? } } }
// Real build: /api/v1/pharmacy/packets (+ a daily job for the SMS, replies through the SMS gateway).

import { unitBase } from '../../lib/format';
import { appAccountByPhone, shopAppByPhone } from '../../lib/contact';

const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);
const DAY = 864e5;
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const addMonth = (key, n = 1) => {
    const [y, m] = key.split('-').map(Number);
    return monthKey(new Date(y, m - 1 + n, 1));
};
const midnight = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * A month of an Rx's long medicines (14+ days) as packet lines — strips where the medicine sells by the strip.
 * The ONE place this is worked out (shop editor "প্রেসক্রিপশন থেকে" and the patient's "প্রতি মাসে চাই").
 */
export function rxMonthLines(rx, medicineById) {
    return (rx?.items || [])
        .filter((i) => i.days >= 14)
        .map((i) => {
            const m = medicineById(i.medicineId);
            const strip = m?.pack?.find((x) => x.unit === 'Strip');
            const perMonth = (i.perDay || 1) * 30;
            return strip && m.sell.includes('Strip') ? { medicineId: i.medicineId, unit: 'Strip', qty: Math.ceil(perMonth / strip.base) } : { medicineId: i.medicineId, unit: i.unit || m?.sell?.[0], qty: i.qty || perMonth };
        })
        .filter((l) => l.medicineId && l.unit);
}

/** Which month the packet is working on now, its due date and days left (negative = late). */
export function cycleOf(p, now = new Date()) {
    let key = monthKey(now);
    if (p.from && p.from > key) key = p.from;
    if (['done', 'skipped'].includes(p.months?.[key]?.status)) key = addMonth(key);
    const [y, m] = key.split('-').map(Number);
    const due = new Date(y, m - 1, Math.min(28, Math.max(1, Number(p.day) || 1)));
    const rec = p.months?.[key] || {};
    return { key, due, rec, left: Math.round((due - midnight(now)) / DAY) };
}

/** This calendar month's record (to show "দেওয়া হয়েছে" / "এ মাসে না" after the cycle has moved on). */
export const thisMonthOf = (p, now = new Date()) => p.months?.[monthKey(now)] || {};

export const packetTotal = (p, medicineById) =>
    Math.round(
        (p.lines || []).reduce((a, l) => {
            const m = medicineById(l.medicineId);
            return a + (m ? m.mrp * unitBase(m, l.unit) * l.qty : 0);
        }, 0),
    );

export const packetText = (p, medicineById) =>
    (p.lines || [])
        .map((l) => `${medicineById(l.medicineId)?.brand || 'ওষুধ'} ${bn(l.qty)} ${UNIT_BN[l.unit] || l.unit}`)
        .join(', ');

export const UNIT_BN = { Strip: 'পাতা', Box: 'বক্স', Tablet: 'টা', Capsule: 'টা', Bottle: 'বোতল', Sachet: 'প্যাকেট', Piece: 'পিস' };
export const PAY_BN = { cash: 'নগদ', due: 'বাকির খাতায়', bkash: 'bKash' };
export const dateBn = (d) => `${bn(d.getDate())} ${['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'][d.getMonth()]}`;

/** Packets whose SMS should go now: active, due within 3 days (or late), not asked / answered / done for that month. */
export const packetsToRemind = (s, now = new Date()) =>
    (s.pk_packets || []).filter((p) => {
        if (p.status !== 'active' || !p.phone) return false;
        const c = cycleOf(p, now);
        return c.left <= 3 && c.left >= -2 && !c.rec.asked && !c.rec.reply && !c.rec.status;
    });

const seedPackets = () => {
    const now = new Date();
    const key = monthKey(now);
    const prev = addMonth(key, -1);
    const d = (off) => Math.min(28, Math.max(1, now.getDate() + off));
    const done = (k, inv) => ({ [k]: { asked: true, reply: 'ok', ready: true, status: 'done', invoiceId: inv, at: new Date(now.getFullYear(), now.getMonth() - (k === prev ? 1 : 0), 3).toISOString() } });
    return [
        {
            id: 'PK-1', pharmacyId: 'shifa', customerId: 4, name: 'Nasrin Akter', phone: '01644-112299', patientId: 'pt5', forName: 'Abul Kashem (বাবা)',
            lines: [{ medicineId: 10, unit: 'Strip', qty: 3 }, { medicineId: 9, unit: 'Strip', qty: 6 }], day: d(2), mode: 'home', address: 'Block C, Road 7, Mirpur 11', pay: 'due',
            status: 'active', rxId: 'RX-26-3QW9D1', from: prev, months: done(prev, 'INV-1872'), note: 'বাবার প্রেশার ও ডায়াবেটিস',
        },
        {
            id: 'PK-2', pharmacyId: 'shifa', customerId: 1, name: 'Abdul Karim', phone: '01711-223344', patientId: 'pt1',
            lines: [{ medicineId: 9, unit: 'Strip', qty: 6 }, { medicineId: 3, unit: 'Strip', qty: 3 }], day: d(-1), mode: 'pickup', pay: 'cash',
            status: 'active', from: prev, months: { ...done(prev, 'INV-1855'), [key]: { asked: true, askedAt: new Date(now - 4 * DAY).toISOString(), reply: 'ok', replyAt: new Date(now - 3 * DAY).toISOString() } },
        },
        {
            id: 'PK-3', pharmacyId: 'shifa', customerId: 2, name: 'Rokeya Begum', phone: '01822-556677',
            lines: [{ medicineId: 7, unit: 'Strip', qty: 2 }], day: d(9), mode: 'pickup', pay: 'cash', status: 'active', from: prev, months: done(prev, 'INV-1861'),
        },
        {
            id: 'PK-4', pharmacyId: 'shifa', customerId: 5, name: 'Jamal Uddin', phone: '01755-334455', patientId: 'pt6',
            lines: [{ medicineId: 7, unit: 'Strip', qty: 3 }, { medicineId: 6, unit: 'Strip', qty: 1 }], day: d(-6), mode: 'home', address: 'Pallabi, Mirpur 12', pay: 'bkash', status: 'active', from: prev,
            months: { ...done(prev, 'INV-1840'), ...done(key, 'INV-1903') },
        },
    ];
};

export default {
    seed: () => ({ pk_packets: seedPackets() }),

    actions: ({ setState, getState, notify, nextId }) => {
        const now = () => new Date().toISOString();
        const shop = (s) => s.stk_settings?.profile?.name || 'Shifa Pharmacy';
        const shopPhone = (s) => s.stk_settings?.profile?.phone || '01811-000111';
        const medOf = (s) => (id) => s.medicines.find((m) => m.id === id);
        // Patch the record of the month the packet is working on (or a given month).
        const patchMonth = (s, id, patch, key) => ({
            ...s,
            pk_packets: s.pk_packets.map((p) => {
                if (p.id !== id) return p;
                const k = key || cycleOf(p).key;
                return { ...p, months: { ...(p.months || {}), [k]: { ...(p.months?.[k] || {}), ...patch } } };
            }),
        });
        // SMS cost rule: the phone is an app account → free app notification (answered on Home), else the SMS (1 / 2 reply)
        const sms = (s, p, kind, text) => {
            const acc = shopAppByPhone(s, p.phone);
            if (acc) return { ...s, ch_pushes: [{ id: nextId('PU'), at: now(), patientId: acc.id, forPatientId: p.patientId, kind, ref: p.id, text: text.replace(/ঠিক থাকলে 1, এ মাসে না লাগলে 2 লিখে উত্তর দিন।/, 'অ্যাপের হোমে এক চাপে জানান।') }, ...(s.ch_pushes || [])] };
            return { ...s, sales_smsLog: [{ id: nextId('SMS'), at: now(), to: p.forName || p.name, phone: p.phone, kind, text, ref: p.id }, ...(s.sales_smsLog || [])] };
        };
        const remindText = (s, p) => {
            const c = cycleOf(p);
            return `${shop(s)}: ${p.forName ? `${p.forName.replace(/\s*\(.*\)/, '')}-এর` : 'আপনার'} মাসিক ওষুধ (${packetText(p, medOf(s))}) ${dateBn(c.due)}-এ ${p.mode === 'home' ? 'বাসায় পাঠানো' : 'রেডি রাখা'} হবে, মোট ৳${bn(packetTotal(p, medOf(s)))}। ঠিক থাকলে 1, এ মাসে না লাগলে 2 লিখে উত্তর দিন। বদলাতে চাইলে ফোন ${shopPhone(s)}।`;
        };

        return {
            /** Create or update. A new packet whose day already passed this month starts next month (no false "দেরি"). */
            pk_save: (data) => {
                const id = data.id || nextId('PK');
                const wasReq = getState().pk_packets.find((p) => p.id === id)?.status === 'requested';
                setState((s) => {
                    const exists = s.pk_packets.some((p) => p.id === id);
                    const today = new Date();
                    const from = exists && !wasReq ? undefined : Number(data.day) < today.getDate() ? addMonth(monthKey(today)) : monthKey(today);
                    const row = { pharmacyId: 'shifa', status: 'active', months: {}, ...data, id, ...(from ? { from } : {}) };
                    const next = { ...s, pk_packets: exists ? s.pk_packets.map((p) => (p.id === id ? { ...p, ...data, ...(wasReq ? { status: 'active', from } : {}) } : p)) : [row, ...s.pk_packets] };
                    if (!wasReq) return next;
                    // the patient asked from the app → one free notice (sms() picks the app when the phone has one)
                    const p = next.pk_packets.find((x) => x.id === id);
                    return sms(next, p, 'packet', `${shop(s)}: আপনার মাসিক ওষুধের প্যাকেট চালু হয়েছে — প্রতি মাসের ${bn(p.day)} তারিখ, মোট ৳${bn(packetTotal(p, medOf(next)))}। তারিখের ৩ দিন আগে জানানো হবে।`);
                });
                notify(wasReq ? 'চালু হলো — রোগীকে জানানো হয়েছে' : data.id ? 'প্যাকেট বদলানো হয়েছে' : 'মাসিক প্যাকেট চালু — তারিখের ৩ দিন আগে নিজে থেকে SMS যাবে');
                return id;
            },
            pk_setStatus: (id, status) => {
                setState((s) => ({ ...s, pk_packets: s.pk_packets.map((p) => (p.id === id ? { ...p, status } : p)) }));
                notify(status === 'paused' ? 'প্যাকেট বন্ধ রাখা হলো — SMS যাবে না' : 'প্যাকেট আবার চালু', 'info');
            },
            /**
             * Patient app: "প্রতি মাসে এই ওষুধ দোকান থেকে চাই" → a packet waiting for the shop (status 'requested').
             * Nothing is asked, packed or sold until the shop checks price / stock and taps চালু.
             */
            pk_request: (data) => {
                const id = nextId('PK');
                setState((s) => ({ ...s, pk_packets: [{ pharmacyId: 'shifa', pay: 'cash', months: {}, ...data, id, status: 'requested', requestedAt: now() }, ...s.pk_packets] }));
                notify('দোকানকে জানানো হলো — দোকান দাম মিলিয়ে চালু করলে অ্যাপে জানাবে', 'success');
                return id;
            },
            pk_remove: (id) => setState((s) => ({ ...s, pk_packets: s.pk_packets.filter((p) => p.id !== id) })),

            /** "আসছে" SMS (staff tap or the automation). */
            pk_remind: (id, { auto = false } = {}) => {
                setState((s) => {
                    const p = s.pk_packets.find((x) => x.id === id);
                    if (!p) return s;
                    return patchMonth(sms(s, p, 'packet', remindText(s, p)), id, { asked: true, askedAt: now(), ...(auto ? { auto: true } : {}) });
                });
                if (!auto) notify(`${shopAppByPhone(getState(), getState().pk_packets?.find((x) => x.id === id)?.phone) ? 'অ্যাপে জানানো হলো' : 'SMS গেছে'} — উত্তর এলে এখানে দেখাবে`, 'info');
            },
            /** Everyone due in the next 3 days who has not been asked — run by AutoRunner. Returns the packets messaged. */
            pk_autoRemind: () => {
                const list = packetsToRemind(getState());
                list.forEach((p) => setState((s) => patchMonth(sms(s, p, 'packet', remindText(s, p)), p.id, { asked: true, askedAt: now(), auto: true })));
                return list;
            },
            /** Answer from the patient app / SMS reply / phone call written by staff. */
            pk_reply: (id, reply, { by = 'patient' } = {}) => {
                setState((s) => patchMonth(s, id, reply === 'skip' ? { reply, replyAt: now(), status: 'skipped', by } : { reply, replyAt: now(), by }));
                notify(reply === 'skip' ? 'এ মাসে লাগবে না — পরের মাসে আবার মনে করানো হবে' : by === 'patient' ? 'জানানো হয়েছে — ফার্মেসি সময়মতো রেডি রাখবে' : 'কনফার্ম লেখা হলো', 'info');
            },
            /** Bag packed → "রেডি" SMS. */
            pk_ready: (id) => {
                setState((s) => {
                    const p = s.pk_packets.find((x) => x.id === id);
                    if (!p) return s;
                    const text = `${shop(s)}: ${p.forName ? `${p.forName.replace(/\s*\(.*\)/, '')}-এর` : 'আপনার'} মাসিক ওষুধ রেডি — ${p.mode === 'home' ? 'আজ বাসায় পৌঁছে যাবে' : 'সুবিধামতো দোকান থেকে নিয়ে যান'}। মোট ৳${bn(packetTotal(p, medOf(s)))}${p.pay === 'due' ? ' (বাকির খাতায় উঠবে)' : ''}।`;
                    return patchMonth(sms(s, p, 'packet', text), id, { ready: true, readyAt: now() });
                });
                notify(`রেডি — কাস্টমারকে ${shopAppByPhone(getState(), getState().pk_packets?.find((x) => x.id === id)?.phone) ? 'অ্যাপে জানানো হলো' : 'SMS গেছে'}`);
            },
            /** POS finished the bill for this packet. */
            pk_markSold: (id, invoiceId) => {
                setState((s) => patchMonth(s, id, { status: 'done', invoiceId, at: now() }));
            },
        };
    },
};
