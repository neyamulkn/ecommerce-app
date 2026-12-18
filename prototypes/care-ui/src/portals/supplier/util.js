// Supplier-portal selectors (demo user = supplier 1, Rahman Medicine Distribution).

import { supplierUser } from '../../mock/trade';
import { fmtQty, lx } from '../../lib/format';

export const ME = supplierUser;

/** Pharmacy display name + area for a request / PO. */
export function pharmacyOf(s, pharmacyId, fallbackName) {
    const np = s.networkPharmacies.find((p) => p.id === pharmacyId);
    const name = fallbackName || np?.name || pharmacyId;
    const book = s.supplierOutletBook.find((o) => name.startsWith(o.name) || o.name === np?.name);
    return { name, area: np?.area || book?.area || '—', connected: book?.status === 'connected' };
}

/** Requests this supplier may see: selected-for-me or zone-public. Private ones never. */
export function visibleRequests(s) {
    return s.supplierRequests
        .filter((r) => r.visibility !== 'private' && ((r.visibility === 'selected' && r.supplierIds.includes(ME)) || r.visibility === 'zone'))
        .map((r) => {
            const ph = pharmacyOf(s, r.pharmacyId, r.pharmacyName);
            return { ...r, ph, mine: r.offers.find((o) => o.supplierId === ME) };
        });
}

export const isOpenReq = (r) => ['open', 'offered'].includes(r.status);

export const myPOs = (s) => s.purchaseOrders.filter((p) => p.supplierId === ME);

// bills are in whole taka (scheme free goods leave paisa on the line rates)
/**
 * Where an order came from — one small tag on every order row, so the office sees how shops order
 * (and who still needs the app). po.source is written by sup_takeOrder; older rows: taken by our MR = 'self', else the
 * shop's own app. app = দোকানের অ্যাপ · msg = WhatsApp / SMS / list photo / voice note · phone = ফোনে · self = MR / office took it.
 */
export const orderSource = (po) => po.source || (po.fromMr ? 'self' : 'app');
export const SOURCE_TX = { app: ['অ্যাপে', 'On app'], msg: ['মেসেজে', 'By message'], phone: ['ফোনে', 'By phone'], self: ['নিজে নেওয়া', 'Taken by us'] };
export const SOURCE_TONE = { app: 'green', msg: 'blue', phone: 'violet', self: 'slate' };

export const poTotal = (po) => Math.round(po.lines.reduce((a, l) => a + l.qty * (l.rate || 0), 0));

// Demo credit terms until the supplier sets its own (stored on supplierOutletBook rows: creditLimit, creditDays, creditHold).
const DEFAULT_CREDIT = { o1: [30000, 15], o2: [10000, 7], o3: [20000, 15], o4: [15000, 7], o5: [5000, 7], o6: [10000, 7] };

/** Credit position of a pharmacy (by outlet row or name). BNPL-style: limit − outstanding = available. */
export function creditOf(s, outletOrName) {
    const o = typeof outletOrName === 'object' ? outletOrName : s.supplierOutletBook.find((x) => outletOrName && (outletOrName.startsWith(x.name) || x.name === outletOrName));
    if (!o) return null;
    const [defLimit, defDays] = DEFAULT_CREDIT[o.id] || [0, 0];
    const limit = o.creditLimit ?? defLimit;
    const used = o.outstanding || 0;
    return { outlet: o, limit, used, available: Math.max(0, limit - used), days: o.creditDays ?? defDays, hold: !!o.creditHold, pct: limit ? Math.min(100, Math.round((used / limit) * 100)) : 0 };
}

/**
 * How this shop actually pays (last 90 days, first-in-first-out): average days from invoice to money, late count
 * (beyond its credit days), bounced cheques → 🟢 ভালো · 🟡 নজর রাখুন · 🔴 নগদে দিন. Read from the books only.
 */
export function payHabit(s, outletOrId) {
    const o = typeof outletOrId === 'object' ? outletOrId : s.supplierOutletBook.find((x) => x.id === outletOrId);
    if (!o) return null;
    const since = Date.now() - 90 * 864e5;
    const inv = (s.sup_invoices || []).filter((i) => i.outletId === o.id && new Date(i.at).getTime() >= since).sort((a, b) => a.at.localeCompare(b.at));
    if (!inv.length) return null;
    const cols = (s.sup_collections || []).filter((c) => c.outletId === o.id && (!c.status || c.status === 'confirmed')).sort((a, b) => a.at.localeCompare(b.at));
    // cheques written with the shared collection form (CollectForm) that came back — status 'bounced'
    const bounced = (s.sup_collections || []).filter((c) => c.outletId === o.id && c.status === 'bounced').length;
    const terms = creditOf(s, o)?.days || 7;
    // FIFO: money (paid on the invoice first, then collections in date order) clears the oldest invoice first.
    const left = inv.map((i) => ({ at: i.at, due: i.amount - (i.paid || 0), doneAt: i.paid >= i.amount ? i.at : null }));
    for (const c of cols) {
        let amt = c.amount;
        for (const l of left) {
            if (amt <= 0) break;
            if (l.due <= 0) continue;
            const take = Math.min(amt, l.due);
            l.due -= take;
            amt -= take;
            if (l.due <= 0.5) l.doneAt = c.at;
        }
    }
    const days = left.map((l) => ((l.doneAt ? new Date(l.doneAt) : new Date()) - new Date(l.at)) / 864e5);
    const avg = Math.round(days.reduce((a, d) => a + d, 0) / days.length);
    const late = days.filter((d) => d > terms).length;
    const tone = bounced || avg > terms * 2 ? 'red' : avg > terms || late >= 2 ? 'amber' : 'green';
    return { avg, late, bounced, terms, tone, label: { green: lx('ভালো', 'Good'), amber: lx('নজর রাখুন', 'Watch'), red: lx('নগদে দিন', 'Cash only') }[tone] };
}

// whole calendar days since `at` (a date-only string is a local day, like daysUntil)
const ageDays = (at) => {
    const d = typeof at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(at) ? new Date(`${at}T00:00:00`) : new Date(at);
    const t = new Date();
    d.setHours(0, 0, 0, 0);
    t.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((t - d) / 864e5)) || 0;
};

/**
 * THE due-age rule (one place): what a shop owes, bill by bill. Money in (cash, cheques that cleared, returns, money
 * paid with a memo) always clears the OLDEST bill first (FIFO) — so whatever is still owed (the book's `outstanding`)
 * sits on the NEWEST bills. A shop that keeps ordering can no longer hide a 60-day-old bill behind today's order.
 * Due older than every bill in the book (opening balance) is one "আগের বাকি" row dated at the oldest bill.
 * → { total, oldestDays, overdue (৳ past the credit days), late, old (30+), terms, bills: [{ id, at, amount, due, days, late }] }
 */
export function dueBuckets(s, outletOrId) {
    const o = typeof outletOrId === 'object' ? outletOrId : (s.supplierOutletBook || []).find((x) => x.id === outletOrId);
    const terms = (o && creditOf(s, o)?.days) || 15; // no terms set → 15 days (same as everywhere on the supplier side)
    const total = Math.max(0, Math.round(o?.outstanding || 0));
    if (!o || !total) return { total: 0, oldestDays: 0, overdue: 0, late: false, old: false, terms, bills: [] };
    const inv = (s.sup_invoices || []).filter((i) => i.outletId === o.id).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const bills = [];
    let left = total;
    for (const i of inv) {
        if (left <= 0) break;
        const due = Math.min(left, Math.round(i.amount || 0));
        left -= due;
        if (due > 0) bills.push({ id: i.id, at: i.at, amount: i.amount, due });
    }
    if (left > 0) bills.push({ id: 'opening', at: inv[inv.length - 1]?.at || o.lastOrder || o.since || new Date().toISOString(), amount: left, due: left, opening: true });
    const rows = bills.reverse().map((b) => ({ ...b, days: ageDays(b.at), late: ageDays(b.at) > terms }));
    const oldestDays = rows[0]?.days || 0;
    return { total, oldestDays, overdue: rows.filter((b) => b.late).reduce((a, b) => a + b.due, 0), late: oldestDays > terms, old: oldestDays > 30, terms, bills: rows };
}

/** Money past the shop's credit days — the amount a collector should ask for today. → { overdue, total } (dueBuckets). */
export function overdueOf(s, outletId) {
    const { overdue, total } = dueBuckets(s, outletId);
    return { overdue, total };
}

/** Pill colour for a due's age: green within credit days, amber past them, red 30+ (Finance, home, visit list). */
export const ageTone = (d) => (d.old ? 'bg-rose-50 text-rose-700 ring-rose-200' : d.late ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200');

// wa.me / sms: links need the number only; wa.me wants the country code (01XXXXXXXXX → 8801XXXXXXXXX)
export const waTo = (phone, text) => `https://wa.me/${String(phone || '').replace(/\D/g, '').replace(/^0/, '880')}?text=${encodeURIComponent(text)}`;
// the collector's own phone sends it (no platform SMS cost) — for the off-app shop's copy of a statement
export const smsTo = (phone, text) => `sms:${String(phone || '').replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`;

export const linesText =(s, lines) => lines.map((l) => `${s.medicineById(l.medicineId)?.brand || lx('ওষুধ', 'Medicine')} × ${fmtQty(l.qty, l.unit)}`).join(', ');
