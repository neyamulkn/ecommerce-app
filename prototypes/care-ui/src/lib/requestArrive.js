// ওষুধ এসেছে → শর্ট লিস্টের কাস্টমার. ONE rule for every way goods come in (app order "মাল বুঝে নিন", মাল কেনা)
// and for the manual "কাস্টমারকে জানান" button (owner 2026-11-28: "real life a sotti need hoy" — the counter forgets
// to press it, then sells the medicine to someone else). Pure helpers: they read a state snapshot and return a patch,
// so any slice can use them (a slice cannot call another slice's action).
// Real build: the same logic runs on the server after a GRN / purchase is saved (requests.arrived event).
import { shopAppByPhone } from './contact';
import { patientUser } from '../mock/care';

export const HOLD_HOURS = 24;
const bnD = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const OPEN = ['requested', 'planned', 'ordered'];
const baseOf = (s, r) => {
    const med = (s.medicines || []).find((m) => m.id === r.medicineId);
    return (Number(r.qty) || 1) * (med?.pack?.find((p) => p.unit === r.unit)?.base ?? 1);
};

/**
 * Which open requests the goods cover — first come first served: held ones first, then urgent, then oldest.
 * got = { [medicineId]: base qty that came in }. A request the qty does not cover keeps waiting (no false "এসেছে").
 */
export function serveRequests(s, got) {
    const left = { ...got };
    const rank = (r) => `${r.reservedUntil ? 0 : 1}${r.urgent ? 0 : 1}${r.at || ''}`;
    const served = new Set();
    (s.requests || [])
        .filter((r) => r.medicineId != null && left[r.medicineId] > 0 && OPEN.includes(r.status))
        .sort((a, b) => rank(a).localeCompare(rank(b)))
        .forEach((r) => {
            const need = baseOf(s, r);
            if (left[r.medicineId] >= need) {
                left[r.medicineId] -= need;
                served.add(r.id);
            }
        });
    return served;
}

/**
 * Asks the goods did NOT cover whose order is now over → back to "কিনতে হবে" (owner 2026-11-28: before, Nasrin's
 * 6 tablets stayed "অর্ডার দেওয়া" for ever after the order closed with 3, so nobody ordered the rest).
 * Kept as they are when the medicine is still coming: this delivery's own "বাকি মাল" (comingMeds), another open app
 * order, or a phone / SR order to a different supplier. "planned" goes back too — মাল কেনা clears the buy list line.
 * Returns Map id → reason line for the short-list card.
 */
export function stillShort(s, got, served, { poId = null, supplierId = null, comingMeds = [] } = {}) {
    const back = new Map();
    const openPo = (medId) =>
        (s.purchaseOrders || []).some((p) => p.id !== poId && p.pharmacyId === 'shifa' && ['proposed', 'ordered', 'dispatched'].includes(p.status) && (p.lines || []).some((l) => l.medicineId === medId));
    for (const r of s.requests || []) {
        if (r.medicineId == null || !(got[r.medicineId] > 0) || served.has(r.id) || !['ordered', 'planned'].includes(r.status)) continue;
        if (comingMeds.includes(r.medicineId) || openPo(r.medicineId)) continue;
        if (r.orderedVia === 'phone' && r.supplierId != null && r.supplierId !== supplierId) continue;
        const med = (s.medicines || []).find((m) => m.id === r.medicineId);
        const unit = med?.pack?.[med.pack.length - 1]?.unit;
        back.set(r.id, `${bnD(got[r.medicineId])} ${unit === 'Tablet' ? 'ট্যাবলেট' : unit === 'Capsule' ? 'ক্যাপসুল' : 'টা'} এসেছিল — পুরোটা হয়নি, আবার কিনতে হবে`);
    }
    return back;
}

/**
 * Tell the waiting customers of these requests and keep the medicine for them (HOLD_HOURS).
 * App user → free notice in the app (the patient app reads it by phone); others → one SMS; one message per phone.
 * Requests with nobody to tell (shop's own ask, no phone) just stay "মাল এসেছে" — nothing is held for them.
 * Returns { patch(s) → new state, app, sms } so the caller can write it inside its own setState.
 */
export function arrivedPatch(s0, ids, back = new Map()) {
    const shop = s0.stk_settings?.profile?.name || 'ফার্মেসি';
    const rows = (s0.requests || []).filter((r) => ids.has(r.id));
    const seen = new Set();
    const app = [];
    const sms = [];
    let quiet = 0; // app users who turned off "অর্ডার আপডেট ও স্টকে এলে" — still held, seen in their app list, no ping / SMS
    const told = new Set();
    for (const r of rows) {
        const asks = r.events?.length ? r.events : [{ customer: r.customer, phone: r.phone }];
        for (const a of asks) {
            const ph = String(a.phone || '').replace(/\D/g, '');
            if (ph.length < 11) continue;
            told.add(r.id);
            if (seen.has(ph)) continue;
            seen.add(ph);
            const name = String(r.name).replace(/\s*\((not in catalog|লিস্টে নেই)\)\s*$/i, '');
            const text = `${shop}: আপনার চাওয়া ${name} এসেছে — ${bnD(HOLD_HOURS)} ঘণ্টা আপনার জন্য রাখা আছে, এসে নিয়ে যান।`;
            const holder = shopAppByPhone(s0, a.phone);
            // the demo patient's own switch (patient app → আমি → নোটিফিকেশন); real build: that account's notification_preferences
            if (holder && holder.id === patientUser && s0.pat_notif?.orders === false) {
                quiet++;
                continue;
            }
            (holder ? app : sms).push({ to: a.customer, phone: a.phone, text, ref: r.id });
        }
    }
    const at = new Date().toISOString();
    const until = new Date(Date.now() + HOLD_HOURS * 3600e3).toISOString();
    const stamp = Date.now();
    const patch = (s) => ({
        requests: s.requests.map((r) =>
            ids.has(r.id)
                ? told.has(r.id)
                    ? { ...r, status: 'notified', backNote: undefined, receivedAt: r.receivedAt || at, notifiedAt: at, reservedUntil: r.reservedUntil && new Date(r.reservedUntil) > new Date() ? r.reservedUntil : until }
                    : { ...r, status: 'received', backNote: undefined, receivedAt: r.receivedAt || at }
                : back.has(r.id)
                  ? { ...r, status: 'requested', orderedVia: undefined, orderedAt: undefined, backNote: back.get(r.id), backAt: at }
                  : r,
        ),
        sales_appNotices: [...app.map((x, i) => ({ id: `AN-R${stamp}${i}`, at, kind: 'request', to: x.to, phone: x.phone, text: x.text, ref: x.ref })), ...(s.sales_appNotices || [])].slice(0, 300),
        sales_smsLog: [...sms.map((x, i) => ({ id: `SMS-R${stamp}${i}`, at, to: x.to, phone: x.phone, kind: 'request', text: x.text, ref: x.ref })), ...(s.sales_smsLog || [])],
    });
    return { patch, app: app.length, sms: sms.length, quiet, told: told.size };
}

/** Toast tail, e.g. " · ২ জনকে জানানো হলো (১ অ্যাপে ফ্রি, ১ SMS) — ২৪ ঘণ্টা তুলে রাখা". Empty when nobody was told. */
export function arrivedText({ app = 0, sms = 0, quiet = 0, told }) {
    if (!told) return '';
    const parts = [app && `${bnD(app)} অ্যাপে ফ্রি`, sms && `${bnD(sms)} SMS`].filter(Boolean);
    const said = app + sms ? ` · ${bnD(app + sms)} জনকে জানানো হলো (${parts.join(', ')})` : '';
    const hush = quiet ? ` · ${bnD(quiet)} জন খবর বন্ধ রেখেছেন — অ্যাপের লিস্টে দেখবেন` : '';
    return `${said}${hush} — ${bnD(HOLD_HOURS)} ঘণ্টা তুলে রাখা`;
}

const CLOSED = ['done', 'closed', 'sold', 'cancelled', 'picked', 'fulfilled'];
const keyOf = (p) => String(p || '').replace(/\D/g, '').slice(-11);
/**
 * The patient app's view of the shop's শর্ট লিস্ট: every open ask made on this phone (at the counter or from the app).
 * stage: waiting · ordered · kept (held for them, `until`) · arrived. The shop's request is the one record — the app
 * only reads it (no second "waiting" copy to keep in step).
 */
export function asksOnPhone(s, phone) {
    const k = keyOf(phone);
    if (k.length < 11) return [];
    return (s.requests || [])
        .filter((r) => !CLOSED.includes(r.status) && (r.events?.length ? r.events : [r]).some((a) => keyOf(a.phone) === k))
        .map((r) => ({ ...r, stage: askStage(r) }));
}
export function askStage(r, now = Date.now()) {
    if (['received', 'notified'].includes(r.status)) return r.reservedUntil && new Date(r.reservedUntil).getTime() > now ? 'kept' : 'arrived';
    return r.status === 'ordered' ? 'ordered' : 'waiting';
}
