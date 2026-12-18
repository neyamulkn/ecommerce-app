// SMS wallet — the owner's rule (2026-11-16): every subscription includes some SMS a month; after that only bought packs.
//   • free SMS of the plan are used first and end with the month (no carry-over);
//   • bought SMS never expire;
//   • OTP always goes (platform's cost); a type the shop switched off does not go;
//   • when both are empty a message is NOT sent — it is logged "যায়নি — SMS শেষ" (status 'blocked'); urgent chamber news
//     then shows as a call list at the desk (ui/SmsCallList.jsx) so no patient makes a wasted trip.
// Who pays: a pharmacy chamber's / the shop's own messages → the shop ('ph:shifa'); the doctor's OWN chamber, the Rx
// SMS and follow-ups → the doctor ('doc:d1'). Other parties in the demo network are not metered here.
// Enforced once, where every SMS is written (store.jsx setState → meterSms), so no sender can skip it.
// Real build: sms_wallets (owner_type, owner_id, bought_left) + sms_outbox.status (sent / blocked / off) + paid_from.

import { fullPhone } from './contact';

export const OUR_PH = 'ph:shifa';
const monthOf = (iso) => String(iso || '').slice(0, 7);
const thisMonth = () => new Date().toISOString().slice(0, 7);

/** Defaults; Admin → ফি ও প্ল্যান can change them (adm_fees.smsIncluded / smsPacks). */
export const SMS_INCLUDED = { pharmacy_starter: 150, pharmacy_pro: 400, pharmacy_enterprise: 1000, doctor_free: 20, doctor_pro: 150, provider_free: 20, provider_plus: 50 };
export const SMS_PACKS = [500, 1000, 5000];
export const SMS_RATE = 0.35;

/** Urgent = saves a wasted trip; never switched off by the shop, shown as a call list when it cannot go. */
export const URGENT_KINDS = ['chamber_late', 'care_leave'];
/** Types a shop can switch off (Settings → মেসেজ ও জানানো); the key in stk_settings.notify. */
export const SHOP_KIND_SWITCH = { due: 'aw_dueAuto.on', owner_summary: 'ownerDaily', refill: 'refillSms', packet: 'packetSms' };

/** Who pays for this SMS row. */
export function payerOf(s, row) {
    if (row.payer) return row.payer;
    if (row.kind === 'otp') return 'platform';
    const a = (s.appointments || []).find((x) => x.id === row.ref);
    if (a) {
        const d = (s.doctors || []).find((x) => x.id === a.doctorId);
        const ch = d?.chambers?.find((c) => c.id === a.chamberId);
        if (ch?.pharmacyId) return ch.pharmacyId === 'shifa' ? OUR_PH : `ph:${ch.pharmacyId}`;
        if (a.bookedBy === 'shifa' && row.kind !== 'care_leave' && row.kind !== 'chamber_late') return OUR_PH;
        return `doc:${a.doctorId}`;
    }
    const rx = (s.prescriptions || []).find((r) => r.id === row.ref);
    if (rx?.doctorId) return `doc:${rx.doctorId}`;
    const fu = (s.followups || []).find((f) => f.id === row.ref);
    if (fu?.doctorId) return `doc:${fu.doctorId}`;
    return OUR_PH;
}

/** Metered payers: our shop and in-app doctors. */
export const metered = (s, payer) => payer === OUR_PH || (payer.startsWith('doc:') && (s.doctors || []).some((d) => `doc:${d.id}` === payer && !d.offApp));

/** Free SMS this payer's plan gives each month. */
export function includedOf(s, payer) {
    const inc = { ...SMS_INCLUDED, ...(s.adm_fees?.smsIncluded || {}) };
    if (payer === OUR_PH) {
        const plan = s.stk_plan?.current || 'starter';
        const outlets = Math.max(1, (s.outlets || []).filter((o) => o.kind !== 'warehouse').length || 1);
        return plan === 'enterprise' ? inc.pharmacy_enterprise * outlets : inc[`pharmacy_${plan}`] ?? inc.pharmacy_starter;
    }
    const id = payer.slice(4);
    const d = (s.doctors || []).find((x) => x.id === id);
    const plan = s.doc_plans?.[id] || 'free';
    return d?.type === 'provider' ? inc[`provider_${plan}`] ?? inc.provider_free : inc[`doctor_${plan}`] ?? inc.doctor_free;
}

/** Wallet now: { included, planUsed, planLeft, boughtLeft, left, pct, low, empty } */
export function walletOf(s, payer) {
    const included = includedOf(s, payer);
    const m = thisMonth();
    const planUsed = (s.sales_smsLog || []).filter((r) => monthOf(r.at) === m && (r.paidFrom === 'plan' || (!r.paidFrom && !r.status)) && payerOf(s, r) === payer && r.kind !== 'otp').length;
    const planLeft = Math.max(0, included - planUsed);
    const boughtLeft = Math.max(0, s.sms_wallets?.[payer]?.bought || 0);
    const left = planLeft + boughtLeft;
    const pct = included ? Math.min(100, Math.round((planUsed / included) * 100)) : 100;
    return { included, planUsed, planLeft, boughtLeft, left, pct, low: planLeft <= included * 0.2 && boughtLeft < 50, empty: left <= 0 };
}

/** Is this type switched on by the shop? (urgent / OTP / doctor's messages always on) */
// due reminders have ONE switch: the Customers page auto bar (aw_dueAuto.on) — Settings shows the same switch (2026-11-19)
const kindOn = (s, payer, kind) => (payer !== OUR_PH || !SHOP_KIND_SWITCH[kind] ? true : kind === 'due' ? s.aw_dueAuto?.on !== false : s.stk_settings?.notify?.[SHOP_KIND_SWITCH[kind]] !== false);

/**
 * Called with every state change: new SMS rows (not seen in `prev`) get their fate — sent from the plan, sent from bought
 * SMS, 'off' (type switched off) or 'blocked' (nothing left). Returns the next state (unchanged when no new rows).
 */
export function meterSms(prev, next) {
    const rows = next.sales_smsLog;
    if (!rows || rows === prev.sales_smsLog || !rows.length) return next;
    const old = new Set((prev.sales_smsLog || []).map((r) => r.id));
    const fresh = rows.filter((r) => !old.has(r.id) && !r.status && !r.paidFrom);
    if (!fresh.length) return next;
    const left = {};
    const wallets = { ...(next.sms_wallets || {}) };
    const fate = new Map();
    for (const r of fresh) {
        const payer = payerOf(next, r);
        if (r.kind === 'otp' || !metered(next, payer)) {
            fate.set(r.id, { payer, paidFrom: 'platform' });
            continue;
        }
        if (!fullPhone(r.phone)) continue;
        if (!kindOn(next, payer, r.kind)) {
            fate.set(r.id, { payer, status: 'off' });
            continue;
        }
        if (!(payer in left)) {
            const w = walletOf(prev, payer);
            left[payer] = { plan: w.planLeft, bought: w.boughtLeft };
        }
        const L = left[payer];
        if (L.plan > 0) {
            L.plan -= 1;
            fate.set(r.id, { payer, paidFrom: 'plan' });
        } else if (L.bought > 0) {
            L.bought -= 1;
            wallets[payer] = { ...(wallets[payer] || {}), bought: L.bought };
            fate.set(r.id, { payer, paidFrom: 'bought' });
        } else fate.set(r.id, { payer, status: 'blocked' });
    }
    if (!fate.size) return next;
    return { ...next, sms_wallets: wallets, sales_smsLog: rows.map((r) => (fate.has(r.id) ? { ...r, ...fate.get(r.id) } : r)) };
}

/** Today's urgent messages that could not go (SMS শেষ) and nobody has phoned yet — the desk's call list. */
export const blockedUrgent = (s, payer) =>
    (s.sales_smsLog || []).filter((r) => r.status === 'blocked' && URGENT_KINDS.includes(r.kind) && !r.calledAt && !r.retried && new Date(r.at).toDateString() === new Date().toDateString() && (!payer || payerOf(s, r) === payer));
