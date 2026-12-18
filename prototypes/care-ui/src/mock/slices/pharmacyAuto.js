// Pharmacy automation — things the shop used to do in the khata by hand, now done by the app on its own.
//   aw_runs           { reorder: 'YYYY-MM-DD', dueSms: 'YYYY-MM-DD' } — last day each daily job ran (real build: scheduler)
//   aw_reorderMeta    { [medicineId]: { daily, lead, safety, level, at } } — why a reorder level is what it is
//   aw_seen           { [alertKey]: 'YYYY-MM-DD' } — leak-watch alerts the owner marked "দেখেছি"
//   aw_dueAuto        { on, rule: 'weekly'|'over_limit', weekday: 0-6, minDue, payLink }
//   aw_duePending     [{ id, day, customerId, kind: 'sale'|'pay', amount, ref, at }] — a named customer's বাকি bills + জমা
//                     waiting for the day's ONE SMS (owner 2026-11-27: "দিনে একবার যোগ করে" — before: one SMS per event)
//   aw_softStart      true → "তাকে আছে?" shelf count at POS while the shop is still moving off the paper khata
//   aw_staffHistory   last-30-day staff events before this demo (voids, returns, cash short, big discounts) — demo seed
//   aw_khataImports   [{ id, at, rows, total }] — khata photo imports (audit)
//   aw_festivalEdits  { [festivalId]: { start?, off? } } — owner moved a national festival date / turned it off
//   aw_ownFestivals   [{ id, name, start, days, notifyDays, lifts: { category: fraction }, why }] — local events the owner added
// Real build: every action here is one endpoint (docs/backend/api-index.md, "Automation") and the daily jobs are in
// docs/backend/jobs-scheduler.md.

import { taka } from '../../lib/format';
import { shopOf } from '../../lib/shop';
import { billDueOf } from './pharmacySales';

/**
 * The waiting বাকি news, read again against the khata: a bill voided / returned / moved to another customer, or a জমা
 * undone with 'ভুল?', drops out (the queue only remembers what happened, the khata is the truth). rows = aw_duePending.
 */
export function liveDuePending(s, rows = s.aw_duePending || []) {
    return rows
        .map((x) => {
            if (x.kind === 'pay') return (s.dueCollections || []).find((d) => d.id === x.ref)?.voided ? null : x;
            const sale = (s.sales || []).find((y) => y.id === x.ref);
            if (!sale) return x;
            if (sale.customerId !== x.customerId) return null;
            const amount = Math.min(x.amount, billDueOf(sale, s.sales_returns || []));
            return amount > 0.009 ? { ...x, amount } : null;
        })
        .filter(Boolean);
}

const now = () => new Date().toISOString();
const ago = (d, h = 20) => {
    const x = new Date();
    x.setDate(x.getDate() - d);
    x.setHours(h, 10, 0, 0);
    return x.toISOString();
};
const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}; // local day (Bangladesh), not UTC

const seed = () => ({
    aw_runs: {},
    aw_reorderMeta: {},
    aw_seen: {},
    aw_dueAuto: { on: true, rule: 'weekly', weekday: 6, minDue: 200, payLink: true },
    aw_softStart: true,
    aw_khataImports: [],
    aw_festivalEdits: {},
    aw_ownFestivals: [],
    aw_duePending: [],
    // Patient's own medicine list (patient app → "দোকানে দেখান" QR). { [patientId]: [{ medicineId, unit, qty }] }
    aw_patientLists: {
        pt3: [
            { medicineId: 1, unit: 'Strip', qty: 2 },
            { medicineId: 13, unit: 'Sachet', qty: 5 },
            { medicineId: 11, unit: 'Strip', qty: 1 },
        ],
    },
    // Demo history (last 30 days) so leak watch has something real-looking to read. Live events are added on top.
    aw_staffHistory: [
        { id: 'SH1', at: ago(2), kind: 'cash_short', by: 'Rahim', amount: 120 },
        { id: 'SH2', at: ago(6), kind: 'cash_short', by: 'Rahim', amount: 90 },
        { id: 'SH3', at: ago(11), kind: 'cash_short', by: 'Rahim', amount: 110 },
        { id: 'SH4', at: ago(9), kind: 'cash_short', by: 'Sumi', amount: 20 },
        { id: 'SH5', at: ago(3, 21), kind: 'void', by: 'Rahim', amount: 640, invoiceId: 'INV-0988' },
        { id: 'SH6', at: ago(5, 21), kind: 'void', by: 'Rahim', amount: 410, invoiceId: 'INV-0951' },
        { id: 'SH7', at: ago(8, 22), kind: 'void', by: 'Rahim', amount: 380, invoiceId: 'INV-0902' },
        { id: 'SH8', at: ago(12, 21), kind: 'void', by: 'Rahim', amount: 520, invoiceId: 'INV-0870' },
        { id: 'SH9', at: ago(7, 13), kind: 'void', by: 'Sumi', amount: 90, invoiceId: 'INV-0921' },
        { id: 'SH10', at: ago(4, 18), kind: 'discount', by: 'Sumi', pct: 10, amount: 150 },
        { id: 'SH11', at: ago(10, 18), kind: 'discount', by: 'Sumi', pct: 10, amount: 95 },
        { id: 'SH12', at: ago(14, 19), kind: 'discount', by: 'Sumi', pct: 10, amount: 130 },
        { id: 'SH13', at: ago(18, 19), kind: 'discount', by: 'Sumi', pct: 9.5, amount: 120 },
        { id: 'SH14', at: ago(6, 12), kind: 'count_short', by: 'Monthly count', medicineId: 16, baseQty: 20 },
        { id: 'SH15', at: ago(20, 12), kind: 'count_short', by: 'Monthly count', medicineId: 16, baseQty: 10 },
        { id: 'SH16', at: ago(13, 12), kind: 'count_short', by: 'Monthly count', medicineId: 2, baseQty: 30 },
        // 2026-11-23 samples: cash refunds + বাকি to names with no phone (leakWatch rules cashReturnTimes / dueNoPhoneTimes)
        { id: 'SH17', at: ago(2, 20), kind: 'cash_return', by: 'Rahim', amount: 260, invoiceId: 'INV-1012', note: 'Sergel 20 — ২ পাতা' },
        { id: 'SH18', at: ago(9, 21), kind: 'cash_return', by: 'Rahim', amount: 340, invoiceId: 'INV-0934', note: 'Monas 10 — ২ পাতা' },
        { id: 'SH19', at: ago(16, 20), kind: 'cash_return', by: 'Rahim', amount: 180, invoiceId: 'INV-0861', note: 'Fexo 120 — ১ পাতা' },
        { id: 'SH20', at: ago(3, 19), kind: 'due_no_phone', by: 'Sumi', amount: 450, invoiceId: 'INV-0991', note: 'করিম ভাই' },
        { id: 'SH21', at: ago(8, 20), kind: 'due_no_phone', by: 'Sumi', amount: 620, invoiceId: 'INV-0915', note: 'রাজু' },
        { id: 'SH22', at: ago(15, 18), kind: 'due_no_phone', by: 'Sumi', amount: 380, invoiceId: 'INV-0877', note: 'মামা' },
    ],
});

const actions = ({ setState, getState, notify }) => ({
    /** Festival calendar (auto/festivals.js): move a date / turn off (national or own). patch = { start? , off? } */
    aw_editFestival: (id, patch) => setState((s) => ({ ...s, aw_festivalEdits: { ...s.aw_festivalEdits, [id]: { ...(s.aw_festivalEdits?.[id] || {}), ...patch } } })),
    aw_addFestival: (f) => {
        const id = `own-${Date.now().toString(36)}`;
        setState((s) => ({ ...s, aw_ownFestivals: [...(s.aw_ownFestivals || []), { notifyDays: 7, days: 1, ...f, id }] }));
        notify(`${f.name} ক্যালেন্ডারে যোগ হলো — আগে থেকে মনে করাবে`);
        return id;
    },
    aw_removeFestival: (id) => setState((s) => ({ ...s, aw_ownFestivals: (s.aw_ownFestivals || []).filter((x) => x.id !== id) })),
    /** Daily job: write auto reorder levels (manual levels stay — medicine.reorderManual). */
    aw_applyReorder: (levels) =>
        setState((s) => ({
            ...s,
            medicines: s.medicines.map((m) => (m.reorderManual || levels[m.id] == null ? m : { ...m, reorder: levels[m.id].level })),
            aw_reorderMeta: { ...s.aw_reorderMeta, ...levels },
            aw_runs: { ...s.aw_runs, reorder: today() },
        })),

    /** Owner sets a level by hand → it stops being automatic for that medicine. null = back to automatic. */
    aw_setManualReorder: (medicineId, level) => {
        setState((s) => ({
            ...s,
            medicines: s.medicines.map((m) => (m.id === medicineId ? (level == null ? { ...m, reorderManual: false } : { ...m, reorder: level, reorderManual: true }) : m)),
            aw_runs: { ...s.aw_runs, reorder: level == null ? '' : s.aw_runs.reorder },
        }));
        notify(level == null ? 'আবার নিজে থেকে হিসাব হবে' : 'এই ওষুধের সীমা আপনি ঠিক করলেন');
    },

    /** Patient app: what to take at the pharmacy for one Rx item — null (all), { days }, { skip: true }. */
    aw_setRxPick: (rxId, medicineId, pick) =>
        setState((s) => ({
            ...s,
            prescriptions: s.prescriptions.map((r) => (r.id === rxId ? { ...r, patientPick: { ...(r.patientPick || {}), [medicineId]: pick } } : r)),
        })),

    aw_setPatientList: (patientId, list) => setState((s) => ({ ...s, aw_patientLists: { ...s.aw_patientLists, [patientId]: list } })),

    aw_seeAlert: (key) => setState((s) => ({ ...s, aw_seen: { ...s.aw_seen, [key]: today() } })),

    aw_setDueAuto: (patch) => setState((s) => ({ ...s, aw_dueAuto: { ...s.aw_dueAuto, ...patch } })),
    aw_setSoftStart: (on) => setState((s) => ({ ...s, aw_softStart: on })),

    /** Daily job: send due reminders that are due today. rows: [{ customerId, phone, text }]. */
    aw_sendDueReminders: (rows) => {
        if (!rows.length) return setState((s) => ({ ...s, aw_runs: { ...s.aw_runs, dueSms: today() } }));
        setState((s) => ({
            ...s,
            sales_smsLog: [...rows.map((r, i) => ({ id: `SMS-A${Date.now()}${i}`, at: now(), to: r.name, phone: r.phone, kind: 'due', auto: true, text: r.text })), ...(s.sales_smsLog || [])],
            aw_runs: { ...s.aw_runs, dueSms: today() },
        }));
        notify(`${rows.length} জনকে বাকির SMS নিজে থেকে গেছে`, 'info');
    },

    /**
     * The day's due news as ONE SMS per customer: "আজ বাকিতে নিলেন ৳১৭১ (২টা বিল), জমা দিলেন ৳৫০০। এখন মোট বাকি ৳৮৭৩।"
     * mode 'all' = day close (today's too) · 'old' = catch-up for earlier days when nobody closed the day.
     * The total is read at send time, so it is the real khata after the whole day. Returns how many SMS went.
     */
    aw_sendDueDigest: (mode = 'all') => {
        const s0 = getState();
        const t = today();
        const pick = (s0.aw_duePending || []).filter((x) => mode === 'all' || x.day < t);
        if (!pick.length) return 0;
        const live = liveDuePending(s0, pick);
        const shop = shopOf(s0).name;
        const byCust = live.reduce((m, x) => ((m[x.customerId] = m[x.customerId] || []).push(x), m), {});
        const rows = Object.entries(byCust)
            .map(([cid, xs]) => {
                const c = (s0.customers || []).find((y) => String(y.id) === String(cid));
                if (!c) return null;
                const sold = xs.filter((x) => x.kind === 'sale');
                const paid = xs.filter((x) => x.kind === 'pay').reduce((a, x) => a + x.amount, 0);
                const days = [...new Set(xs.map((x) => x.day))];
                const when = days.length === 1 && days[0] === t ? 'আজ' : days.length === 1 ? `${days[0].slice(8, 10)}/${days[0].slice(5, 7)} তারিখে` : 'গত কয়েক দিনে';
                const parts = [
                    sold.length && `${when} বাকিতে নিলেন ${taka(sold.reduce((a, x) => a + x.amount, 0))}${sold.length > 1 ? ` (${sold.length}টা বিল)` : ''}`,
                    paid > 0 && (sold.length ? `জমা দিলেন ${taka(paid)}` : `${when} জমা দিলেন ${taka(paid)}`),
                ].filter(Boolean);
                const left = c.due > 0.009 ? `এখন মোট বাকি ${taka(c.due)}` : c.advance > 0.009 ? `বাকি নেই, অগ্রিম ${taka(c.advance)}` : 'বাকি শোধ';
                return { id: `SMS-D${Date.now()}${cid}`, at: now(), to: c.name, phone: c.phone, kind: 'due', digest: true, ref: xs.map((x) => x.ref).join(','), text: `${shop}: ${parts.join(', ')}। ${left}। ধন্যবাদ।` };
            })
            .filter(Boolean);
        const ids = new Set(pick.map((x) => x.id));
        setState((s) => ({ ...s, aw_duePending: (s.aw_duePending || []).filter((x) => !ids.has(x.id)), sales_smsLog: [...rows, ...(s.sales_smsLog || [])] }));
        return rows.length;
    },

    /** Khata photo import: rows [{ name, phone, due, customerId? }] → new customers or added opening due. */
    aw_importKhata: (rows) => {
        const s0 = getState();
        let nextIdN = Math.max(0, ...s0.customers.map((c) => c.id)) + 1;
        const add = [];
        const plus = {};
        for (const r of rows) {
            if (r.customerId) plus[r.customerId] = (plus[r.customerId] || 0) + r.due;
            else add.push({ id: nextIdN++, name: r.name.trim(), phone: (r.phone || '').trim(), due: r.due, limit: Math.max(2000, Math.ceil(r.due / 500) * 500), createdAt: now(), openingDue: r.due, source: 'khata' });
        }
        const total = rows.reduce((a, r) => a + r.due, 0);
        setState((s) => ({
            ...s,
            customers: [...s.customers.map((c) => (plus[c.id] ? { ...c, due: c.due + plus[c.id], openingDue: (c.openingDue || 0) + plus[c.id] } : c)), ...add],
            aw_khataImports: [{ id: `KH-${Date.now().toString().slice(-5)}`, at: now(), rows: rows.length, total }, ...s.aw_khataImports],
        }));
        notify(`খাতা থেকে ${rows.length} জনের বাকি উঠেছে`);
    },
});

export default { seed, actions };
