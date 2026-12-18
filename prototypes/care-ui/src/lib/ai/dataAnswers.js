// Answers that come from the SITE's own data (owner 2026-11-18: price, stock, orders, sales, due — only from the site,
// never from outside or from the model's memory). Every answer says where it came from ("উৎস: …"). When the data
// does not have it, the AI says so ("জানি না") and offers a person (support ticket) — it never guesses.
//
//   pharmacy — sales / profit / expense / stock / reorder / due / cash: the shop's own books (portals/pharmacy/F_engine,
//              needs the "view_cost" permission) + expiry from the batches
//   patient  — my medicines (prescriptions), my orders, which nearby shop has a medicine (shops that share stock)
//   anyone   — "X কোন দোকানে আছে?"
// Real build: the same intents become tools the model may call (read-only, scoped to the asker's shop / own data).

import { answer as shopAnswer } from '../../portals/pharmacy/F_engine';
import { networkPharmacies } from '../../mock/care';
import { accessOf } from '../../mock/slices/session';
import { doseLineBn } from '../../mock/slices/patient';
import { counterRows, courseLine, courseRows, refillDue } from '../medCourse';
import { appHolderOf } from '../contact';
import { BIZ, supplierAnswer } from './supplierAnswers';

const BN = '০১২৩৪৫৬৭৮৯';
const bn = (n) => String(n).replace(/\d/g, (d) => BN[d]);
const tk = (n) => `৳${bn(Math.round(n).toLocaleString('en-IN'))}`;
const time = () => bn(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));

const WHERE = /কোন দোকানে|কোথায় পাব|কোথায় পাওয়া|কোথায় আছে|পাওয়া যাবে|কাছে আছে/;
const SHOP = /বিক্রি|লাভ|লস|খরচ|খাত|বাকি|পাওনা|দেনা|স্টক|আটকে|অর্ডার করা|কী অর্ডার|কিনব|কিনতে|ক্যাশ|হাতে কত|টাকা কত|অবস্থা কেমন|ব্যবসা|মেয়াদ/;
const MY_MEDS = /আমার.*ওষুধ.*(চলছে|কী)|কী কী ওষুধ|কোন ওষুধ খাচ্ছি/;
const MY_ORDER = /অর্ডার (কোথায়|কবে|কী অবস্থা)|অর্ডারের খবর|অর্ডার এল/;
// "মায়ের ডায়াবেটিসের ওষুধ আর ৩ দিন চলবে" · "ওষুধ শেষ হয়ে যাচ্ছে" · "কবে আবার কিনতে হবে" · "রিফিল"
const REFILL = /(ওষুধ|ঔষধ|ট্যাবলেট|ক্যাপসুল).*(শেষ|ফুরি|চলবে|কত দিন|কতদিন|বাকি আছে)|রিফিল|আবার কিন(ব|তে|তে হবে)|কবে কিন/;
const ORDER_BN = { new: 'দোকানে পৌঁছেছে — দোকান দেখছে', accepted: 'দোকান নিয়েছে — গোছানো হচ্ছে', confirmed: 'দোকান নিয়েছে — গোছানো হচ্ছে', packed: 'গোছানো শেষ', ready: 'নিতে আসার জন্য তৈরি', out: 'পথে আছে', delivering: 'পথে আছে', delivered: 'পৌঁছে গেছে', cancelled: 'বাতিল', rejected: 'দোকান নিতে পারেনি', photo_review: 'প্রেসক্রিপশনের ছবি দেখছে দোকান', quote: 'দোকান দাম পাঠিয়েছে — আপনার হ্যাঁ লাগবে' };

/** Refill question → the family's medicine lines: how long each lasts, one tap to buy again or "এখনো আছে". */
function refillAnswer(st, pid) {
    const holder = appHolderOf(st, pid) || (st.patients || []).find((p) => p.id === pid);
    const members = [holder, ...(holder?.family || []).map((id) => (st.patients || []).find((p) => p.id === id))].filter(Boolean);
    const ids = members.map((m) => m.id);
    const phones = [...new Set(members.map((m) => String(m.phone || '').replace(/\D/g, '')).filter(Boolean))];
    const nameOf = (r) => (r.src === 'counter' ? r.who : members.find((m) => m.id === r.patientId)?.name || '');
    const rows = [...courseRows(st, { patientIds: ids }), ...counterRows(st, { phones })].filter((r) => !r.snoozed && r.state !== 'done');
    if (!rows.length) return { role: 'ai', text: 'আপনার পরিবারের কোনো চলমান ওষুধের হিসাব পাইনি। ফার্মেসি থেকে কেনার সময় "শেষ হওয়ার আগে জানাব?"-তে হ্যাঁ বললে, বা অ্যাপের প্রেসক্রিপশনে কিনলে এখানে দেখাবে।', source: 'ওষুধের হিসাব' };
    const due = refillDue(rows).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
    const first = due[0];
    return {
        role: 'ai',
        text: due.length ? `${bn(due.length)}টা ওষুধ শেষ হতে চলেছে বা শেষ — সবচেয়ে আগে ${first.name} (${nameOf(first)})।` : 'এখন কোনো ওষুধ শেষ হতে চলেনি 👍',
        card: { type: 'rows', rows: (due.length ? due : rows).slice(0, 6).map((r) => [`${r.name} · ${nameOf(r)}`, bn(courseLine(r, bn))]) },
        source: `ওষুধের হিসাব — কত দিনের কেনা, দিনে কয়টা · ${time()}`,
        actions: first
            ? [
                  { kind: 'link', label: `আবার কিনুন — ${first.name}`, to: first.rx ? `/patient/medicines?rx=${first.rx.id}` : `/patient/medicines?add=${first.item.medicineId}` },
                  { kind: 'snooze', label: 'এখনো আছে', key: first.key },
              ]
            : [{ kind: 'link', label: 'ওষুধের সময়সূচি', to: '/patient/reminders', quiet: true }],
    };
}

/** "জানি না" — the data does not have it: say so, offer a person. */
export function unknownMessage(cfg) {
    return {
        role: 'ai',
        text: 'এটার উত্তর সাইটের তথ্যে পাইনি — আন্দাজে বলব না। প্রশ্নটা অন্যভাবে লিখতে পারেন, বা নিচের বাটনে আমাদের মানুষের সাথে কথা বলুন।',
        source: 'সাইটের তথ্যে নেই',
        unknown: true,
        actions: [{ kind: 'human', label: 'মানুষের সাথে কথা বলুন' }],
    };
}

const findMed = (st, t) => {
    const s = t.toLowerCase();
    return (st.medicines || []).find((m) => {
        const w = String(m.brand || '').toLowerCase().split(' ')[0];
        return (w.length > 2 && s.includes(w)) || (m.nameBn && t.includes(String(m.nameBn).split(' ')[0]));
    });
};

/** Which shops have it — our own shop live (batches), others only if they share stock. */
function whereToBuy(st, t, asker) {
    const med = findMed(st, t);
    if (!med) return { role: 'ai', text: 'কোন ওষুধ খুঁজছেন? বাক্সে যে নাম লেখা সেটা লিখুন (যেমন "Napa কোন দোকানে আছে?")।', chips: ['Napa কোন দোকানে আছে?', 'Seclo 20 কোথায় পাব?'] };
    const live = (st.batches || []).filter((b) => b.medicineId === med.id && b.qty > 0 && new Date(b.expiry) > new Date()).reduce((a, b) => a + b.qty, 0);
    const rows = [];
    let hidden = 0;
    for (const ph of networkPharmacies) {
        if (!ph.live && ph.sharing === 'none') {
            hidden++;
            continue;
        }
        const have = ph.live ? live : ph.stock?.[med.id] || 0;
        const stale = !ph.live && ph.syncedMinsAgo > 120;
        const label = stale ? 'নিশ্চিত নয় — ফোন করুন' : have > 0 ? (ph.live || ph.sharing === 'quantity' ? `আছে (${bn(have)})` : 'আছে') : 'এখন নেই';
        rows.push({ ok: have > 0 && !stale, row: [`${ph.name}${ph.distanceKm ? ` · ${bn(ph.distanceKm)} কিমি` : ''}${ph.open === false ? ' · বন্ধ' : ''}`, label] });
    }
    rows.sort((a, b) => Number(b.ok) - Number(a.ok));
    const n = rows.filter((r) => r.ok).length;
    return {
        role: 'ai',
        text: n ? `${med.brand} — ${bn(n)}টা দোকানে আছে:` : `${med.brand} — এখন কাছের কোনো দোকানে স্টক দেখাচ্ছে না।`,
        card: { type: 'rows', rows: rows.slice(0, 6).map((r) => r.row) },
        source: `দোকানগুলোর স্টক — শিফা লাইভ, অন্যরা যে যার শেষ হালনাগাদ${hidden ? ` · ${bn(hidden)}টা দোকান স্টক দেখায় না` : ''}`,
        // patient: a ready order to check (shop, quantity, pay) — the patient confirms on the order page
        ...(n && asker === 'patient' ? { actions: [{ kind: 'link', label: 'ওষুধ অর্ডার করুন', to: '/patient/medicines' }] } : {}),
    };
}

/** Batches expiring within 90 days (pharmacy). */
function expiring(st) {
    const soon = Date.now() + 90 * 864e5;
    const list = (st.batches || [])
        .filter((b) => b.qty > 0 && new Date(b.expiry) <= soon)
        .map((b) => ({ b, m: (st.medicines || []).find((x) => x.id === b.medicineId) }))
        .filter((x) => x.m)
        .sort((a, b) => new Date(a.b.expiry) - new Date(b.b.expiry));
    if (!list.length) return { role: 'ai', text: 'আগামী ৯০ দিনে কোনো ওষুধের মেয়াদ শেষ হচ্ছে না।', source: `স্টকের ব্যাচ · ${time()}` };
    const days = (d) => Math.ceil((new Date(d) - Date.now()) / 864e5);
    return {
        role: 'ai',
        text: `${bn(list.length)}টা ব্যাচের মেয়াদ ৯০ দিনের মধ্যে শেষ হবে। আগে এগুলো বিক্রি করুন, বা সাপ্লায়ারকে ফেরত দিন।`,
        card: { type: 'rows', rows: list.slice(0, 6).map(({ b, m }) => [`${m.brand} · ব্যাচ ${b.batch}`, days(b.expiry) < 0 ? 'মেয়াদ শেষ' : `${bn(days(b.expiry))} দিন বাকি · ${bn(b.qty)}টা`]) },
        source: `স্টকের ব্যাচ · ${time()}`,
        actions: [{ kind: 'link', label: 'মেয়াদের লিস্ট দেখুন', to: '/pharmacy/stock?tab=expiry', quiet: true }],
    };
}

/**
 * A data answer for this question, or null (then the normal chat goes on).
 * session.topic 'page' / 'shop' = opened for the page's or shop's questions.
 */
export function dataAnswer(st, t, cfg, session) {
    if (WHERE.test(t)) return whereToBuy(st, t, cfg.mode);
    if (cfg.mode === 'pharmacy' && (SHOP.test(t) || session.topic === 'shop' || session.topic === 'page')) {
        if (/মেয়াদ/.test(t)) return expiring(st);
        if (!SHOP.test(t)) return null;
        if (!accessOf(st).can('view_cost')) return { role: 'ai', text: 'দোকানের লাভ-খরচের হিসাব দেখার অনুমতি আপনার নেই — মালিককে জিজ্ঞেস করুন।', source: 'আপনার ভূমিকার অনুমতি' };
        const r = shopAnswer(st, t);
        if (r.unknown) return unknownMessage(cfg);
        return {
            role: 'ai',
            // the books speak English digits in places ("2টি", "2 Box") — the chat is Bangla
            text: bn([r.text, ...(r.tips || []).slice(0, 2).map((x) => `• ${x}`)].join('\n')),
            card: r.rows?.length ? { type: 'rows', rows: r.rows.slice(0, 8).map((x) => [x[0], bn(x[1])]) } : null,
            source: r.source,
            actions: [
                // a draft to check and confirm — never placed by the AI
                ...(/অর্ডার|কিনব|কিনতে/.test(t) ? [{ kind: 'link', label: 'কেনার লিস্ট দেখে অর্ডার দিন', to: '/pharmacy/buy-list' }] : []),
                ...(/বাকি|পাওনা/.test(t) && !/দেনা/.test(t) ? [{ kind: 'link', label: 'বাকির লিস্ট — মনে করিয়ে দিন', to: '/pharmacy/customers' }] : []),
                ...(r.link ? [{ kind: 'link', label: 'পুরো হিসাব দেখুন', to: r.link, quiet: true }] : []),
            ],
        };
    }
    if (cfg.mode === 'supplier' && (BIZ.test(t) || session.topic === 'biz')) return supplierAnswer(st, t);
    if (cfg.mode === 'patient') {
        const pid = session.patientId;
        // ওষুধের হিসাব (lib/medCourse.js) — the whole family on this account; from what was bought, not guessed
        if (REFILL.test(t)) return refillAnswer(st, pid);
        if (MY_MEDS.test(t)) {
            const since = Date.now() - 90 * 864e5;
            const rx = (st.prescriptions || []).filter((r) => r.patientId === pid && ['issued', 'dispensed'].includes(r.status) && new Date(r.issuedAt || 0) > since);
            const nameOf = (i) => i.name || [...(st.adm_globalMedicines || []), ...(st.medicines || [])].find((m) => m.id === i.medicineId)?.brand || 'ওষুধ';
            const meds = rx.flatMap((r) => (r.items || []).map((i) => [nameOf(i), doseLineBn(i)]));
            if (!meds.length) return { role: 'ai', text: 'গত ৯০ দিনে আপনার কোনো প্রেসক্রিপশন সাইটে নেই। কাগজের প্রেসক্রিপশন থাকলে "প্রেসক্রিপশন" পাতায় ছবি তুলে রাখুন।', source: 'আপনার প্রেসক্রিপশন' };
            return { role: 'ai', text: `গত ৯০ দিনের প্রেসক্রিপশনে ${bn(meds.length)}টা ওষুধ:`, card: { type: 'rows', rows: meds.slice(0, 8) }, source: 'আপনার প্রেসক্রিপশন (গত ৯০ দিন)', actions: [{ kind: 'link', label: 'ওষুধের সময়সূচি', to: '/patient/reminders', quiet: true }] };
        }
        if (MY_ORDER.test(t)) {
            const os = (st.orders || []).filter((o) => o.patientId === pid || o.forPatientId === pid).sort((a, b) => String(b.at).localeCompare(String(a.at)));
            if (!os.length) return { role: 'ai', text: 'আপনার কোনো অর্ডার পাইনি।', source: 'অর্ডারের খাতা' };
            return { role: 'ai', text: `শেষ অর্ডার ${os[0].id}: ${ORDER_BN[os[0].status] || os[0].status}।`, card: { type: 'rows', rows: os.slice(0, 4).map((o) => [o.id, ORDER_BN[o.status] || o.status]) }, source: `অর্ডারের খাতা · ${time()}`, actions: [{ kind: 'link', label: 'অর্ডার দেখুন', to: '/patient/orders', quiet: true }] };
        }
    }
    return null;
}
