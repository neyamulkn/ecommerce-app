// Slice: platform fees & plans — the ONE source of truth (Admin → বিলিং → "ফি ও প্ল্যান").
// Every portal reads the helpers below; no fee, plan price or refund rule is hard-coded anywhere else.
//
// Owner rule — ONE platform fee per booking, never both sides:
//   • booked doctor on Free  → only the doctor pays (commission % from the payout); the booker pays exactly the listed fee;
//   • booked doctor on a paid plan (ডাক্তার প্রো / প্রোভাইডার প্লাস) and the booker on a free plan → only the booker pays a small
//     convenience fee (patient Free, pharmacy Starter after its monthly free bookings, referring doctor / provider on Free);
//   • both subscribed → nobody pays.  Launch offer on → every platform fee is ৳0.  Gateway charges are absorbed by the platform.
//
// State keys:
//   adm_fees    { commissionPct, fee: { patient, pharmacy, referrer }, pharmacyFreeQuota, prices: {...},
//                 refund: { creditMonths, refundDays, autoCancelMin, noShowWarn },
//                 change: { freeHours, maxFreeHours, lateCutPct, maxLateCutPct, maxMoves }, launch: { on, until 'YYYY-MM-DD' } }
//   doctors[].changePolicy { freeHours, lateCutPct, allowMove, noShowPct } — the doctor's own rule, clamped by changePolicyOf()
//   adm_feeLog  [{ id, at, actor, changes: [{ label, from, to }] }]   — "কে, কখন, কী বদলেছে"
//   fee_usage   { month 'YYYY-MM', byBooker: { [bookerId]: n } }     — free bookings used this month (resets itself each month)
//   adm_autoLog [{ id, at, kind, text }]                             — what the automation did (src/ui/AutoRunner.jsx)

import { ADMIN_ACTOR } from './business';
import { SMS_INCLUDED } from '../../lib/smsWallet';
import { localDay } from '../../lib/format';
import { planListOf } from '../../lib/planList';

const now = () => new Date().toISOString();
const plusDays = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return localDay(d);
};

export const DEFAULT_FEES = {
    commissionPct: 10,
    fee: { patient: 20, pharmacy: 20, referrer: 20 },
    pharmacyFreeQuota: 5,
    prices: { doctor_pro: 999, provider_plus: 299, patient_plus: 99, patient_care: 299, pharmacy_starter: 500, pharmacy_pro: 1000, pharmacy_enterprise: 1500, supplier_starter: 499, supplier_business: 1499, supplier_pro: 3499 },
    refund: { creditMonths: 6, refundDays: '৩–৭ কর্মদিবস', autoCancelMin: 15, noShowWarn: 2 },
    // Booking cancel / time change — Admin sets the defaults AND the limits; each doctor picks their own rule inside the
    // limits (Doctor → সময় ও ফি). freeHours: free cancel/change until this many hours before; lateCutPct: cut on a later
    // cancel (the doctor keeps it); maxMoves: how many times one booking may be moved.
    // noShowPct: patient booked online and never came → the doctor keeps this % (rest back to the patient); Admin cap maxNoShowPct.
    change: { freeHours: 2, maxFreeHours: 6, lateCutPct: 0, maxLateCutPct: 50, maxMoves: 2, noShowPct: 50, maxNoShowPct: 100 },
    launch: { on: false, until: plusDays(30) },
    // SMS included in each plan per month (owner 2026-11-16: plan SMS first, then bought packs). Enterprise = per outlet.
    smsIncluded: { ...SMS_INCLUDED },
};

/** Settings with defaults filled in (older saved demo data may miss a field). */
export function feesOf(s) {
    const f = s?.adm_fees || {};
    return {
        ...DEFAULT_FEES,
        ...f,
        fee: { ...DEFAULT_FEES.fee, ...(f.fee || {}) },
        prices: { ...DEFAULT_FEES.prices, ...(f.prices || {}) },
        refund: { ...DEFAULT_FEES.refund, ...(f.refund || {}) },
        change: { ...DEFAULT_FEES.change, ...(f.change || {}) },
        launch: { ...DEFAULT_FEES.launch, ...(f.launch || {}) },
        smsIncluded: { ...DEFAULT_FEES.smsIncluded, ...(f.smsIncluded || {}) },
    };
}

/**
 * A doctor's cancel / time-change rule = the doctor's own choice (doctors[].changePolicy) clamped to Admin's limits.
 * A doctor can be kinder than the default, never stricter than the limit.
 */
export function changePolicyOf(s, doctorId) {
    const c = feesOf(s).change;
    const own = (s?.doctors || []).find((d) => d.id === doctorId)?.changePolicy || {};
    return {
        freeHours: Math.max(0, Math.min(Number(own.freeHours ?? c.freeHours) || 0, Number(c.maxFreeHours) || 0)),
        lateCutPct: Math.max(0, Math.min(Number(own.lateCutPct ?? c.lateCutPct) || 0, Number(c.maxLateCutPct) || 0)),
        allowMove: own.allowMove ?? true,
        maxMoves: Number(c.maxMoves) || 0,
        noShowPct: Math.max(0, Math.min(Number(own.noShowPct ?? c.noShowPct ?? 50), Number(c.maxNoShowPct ?? 100))),
        own: !!(s?.doctors || []).find((d) => d.id === doctorId)?.changePolicy,
    };
}

/**
 * What the counter may do with one booking right now — computed, never asked:
 * { canCancel, canMove, free (inside the free window), cutPct, freeUntil ISO, movesLeft, policy }.
 * Nothing after the start time (that is a no-show, handled by doc_noShow / auto-cancel).
 */
export function changeRules(s, a, at = new Date()) {
    const p = changePolicyOf(s, a?.doctorId);
    const none = { canCancel: false, canMove: false, free: false, cutPct: 0, freeUntil: null, movesLeft: 0, policy: p };
    if (!a || ['cancelled', 'done', 'completed'].includes(a.status)) return none;
    // Doctor took leave on this day → the patient's choice, always free: move (not counted) or cancel with full refund.
    if (a.leaveHit) return { canCancel: true, canMove: true, free: true, cutPct: 0, freeUntil: a.at, movesLeft: Math.max(1, p.maxMoves - (a.moves || 0)), policy: p, leave: a.leaveHit };
    const hrs = (new Date(a.at).getTime() - at.getTime()) / 36e5;
    if (hrs <= 0) return none;
    const free = hrs >= p.freeHours;
    const movesLeft = Math.max(0, p.maxMoves - (a.moves || 0));
    return {
        canCancel: true,
        canMove: p.allowMove && movesLeft > 0,
        free,
        cutPct: free ? 0 : p.lateCutPct,
        freeUntil: new Date(new Date(a.at).getTime() - p.freeHours * 36e5).toISOString(),
        movesLeft,
        policy: p,
    };
}

/** Bangla digits. */
export const bnD = (v) => String(v ?? '').replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
export const tk = (n) => `৳${bnD(Math.round(Number(n) || 0).toLocaleString('en-IN'))}`;

export const launchActive = (f, at = new Date()) => !!f.launch?.on && (!f.launch.until || localDay(at) <= f.launch.until);
export const launchOn = (s) => launchActive(feesOf(s));
export const planPrice = (s, key) => feesOf(s).prices[key] ?? 0;
/** The yearly price of a plan: Admin's own, else 10 months ("২ মাস ফ্রি"). */
export const planPriceYear = (s, key) => feesOf(s).prices[`${key}_year`] ?? planPrice(s, key) * 10;
export const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

/* ---------- plans (names + one plain line, prices from settings) ---------- */

const PLAN_NAMES = {
    doctor: { free: 'ফ্রি', pro: 'ডাক্তার প্রো' },
    provider: { free: 'ফ্রি', plus: 'প্রোভাইডার প্লাস' },
    patient: { free: 'Free', plus: 'Plus', care: 'Care' },
    pharmacy: { starter: 'Starter', pro: 'Pro', enterprise: 'Enterprise' },
};
const PRICE_KEY = { doctor: { pro: 'doctor_pro' }, provider: { plus: 'provider_plus' }, patient: { plus: 'patient_plus', care: 'patient_care' }, pharmacy: { starter: 'pharmacy_starter', pro: 'pharmacy_pro', enterprise: 'pharmacy_enterprise' } };

/** Plans one audience can pick: [{ id, name, price, line, paid }] — `paid` = subscribed tier (no booking fee). */
export function plansFor(s, audience) {
    const f = feesOf(s);
    // the plan list is Admin's (lib/planList.js) — any number of plans; price = adm_fees.prices[`${audience}_${id}`]
    const price = (id) => f.prices[`${audience}_${id}`] ?? (PRICE_KEY[audience]?.[id] ? f.prices[PRICE_KEY[audience][id]] : 0) ?? 0;
    const line = {
        doctor: {
            free: `প্রোফাইল, Rx, সিরিয়াল ফ্রি · অনলাইন কনসাল্টে ${bnD(f.commissionPct)}% প্ল্যাটফর্ম ফি`,
            pro: 'অনলাইন কনসাল্টে ০% · রেফার করা বুকিংয়ে ফি নেই',
        },
        provider: {
            free: `রেফার করা বুকিংয়ে ${tk(f.fee.referrer)} ফি (প্রো ডাক্তারে)`,
            plus: 'রেফার করা বুকিংয়ে কোনো ফি নেই — ডাক্তার প্রো-র চেয়ে কম দাম',
        },
        patient: {
            free: `কিছু ডাক্তারের বুকিংয়ে ${tk(f.fee.patient)} সুবিধা ফি`,
            plus: 'ডাক্তার বুকিংয়ে সুবিধা ফি নেই',
            care: 'পরিবারের ৫ জন একসাথে',
        },
        pharmacy: {
            starter: `মাসে ${bnD(f.pharmacyFreeQuota)}টি অনলাইন ডাক্তার বুকিং ফ্রি, তারপর ${tk(f.fee.pharmacy)} করে`,
            pro: 'ডাক্তার বুকিংয়ে কোনো ফি নেই',
            enterprise: 'ডাক্তার বুকিংয়ে কোনো ফি নেই · একাধিক আউটলেট',
        },
    }[audience];
    const list = planListOf(s, audience);
    // paid = a subscribed tier (no booking fee) = every plan above the first (as before: Starter / Free are not)
    return list.map((p, i) => ({ id: p.id, name: p.name || PLAN_NAMES[audience]?.[p.id] || p.id, price: price(p.id) || 0, line: line?.[p.id], paid: i > 0 }));
}

/** Audience of a doctor-portal account. */
export const docAudience = (s, id) => ((s?.doctors || []).find((d) => d.id === id)?.type === 'provider' ? 'provider' : 'doctor');
/** Current plan of a doctor / provider / patient / the logged-in pharmacy. */
export function currentPlan(s, audience, id) {
    const pid = audience === 'patient' ? s?.pat_membership || 'free' : audience === 'pharmacy' ? s?.stk_plan?.current || 'starter' : s?.doc_plans?.[id] || 'free';
    const list = plansFor(s, audience);
    return list.find((p) => p.id === pid) || list[0];
}

/** Free bookings this month for one booker (resets itself when the month changes). */
export function quotaOf(s, bookerId) {
    const limit = Number(feesOf(s).pharmacyFreeQuota) || 0;
    const u = s?.fee_usage;
    const used = u?.month === monthKey() ? Number(u.byBooker?.[bookerId]) || 0 : 0;
    return { used, limit, left: Math.max(0, limit - used) };
}

/* ---------- the rule (pure — also drives the admin "উদাহরণ" panel) ---------- */

/**
 * f = settings; fee = doctor's listed fee; doctorPaid = booked doctor subscribed; bookerType patient|pharmacy|doctor|provider;
 * bookerPaid = booker subscribed; quotaLeft = pharmacy Starter free bookings left.
 * → { bookerFee, commissionRate, commission, reason: launch|free|doctor|plan|quota|charged }
 */
export function feeRule(f, { fee, doctorPaid, bookerType, bookerPaid, quotaLeft = 0, at }) {
    const amt = Number(fee) || 0;
    const zero = (reason) => ({ bookerFee: 0, commissionRate: 0, commission: 0, reason });
    if (launchActive(f, at)) return zero('launch');
    if (amt <= 0) return zero('free');
    if (!doctorPaid) {
        const commissionRate = (Number(f.commissionPct) || 0) / 100;
        return { bookerFee: 0, commissionRate, commission: Math.round(amt * commissionRate), reason: 'doctor' };
    }
    if (bookerPaid) return zero('plan');
    if (bookerType === 'pharmacy' && quotaLeft > 0) return zero('quota');
    const bookerFee = Number(bookerType === 'patient' ? f.fee.patient : bookerType === 'pharmacy' ? f.fee.pharmacy : f.fee.referrer) || 0;
    return { bookerFee, commissionRate: 0, commission: 0, reason: 'charged' };
}

/** Commission rate on a booked doctor right now (fallback when a consult has no snapshot). */
export function platformRateOf(s, doctorId) {
    const f = feesOf(s);
    if (launchActive(f)) return 0;
    return currentPlan(s, docAudience(s, doctorId), doctorId).paid ? 0 : (Number(f.commissionPct) || 0) / 100;
}

const UPSELL = {
    patient: { text: 'Plus নিলে এই ফি লাগবে না', to: '/patient/me' },
    pharmacy: { text: 'Pro নিলে এই ফি লাগবে না', to: '/pharmacy/settings?sec=subscription' },
    doctor: { text: 'ডাক্তার প্রো নিলে এই ফি লাগবে না', to: '/doctor/earnings' },
    provider: { text: 'প্রোভাইডার প্লাস নিলে এই ফি লাগবে না', to: '/doctor/earnings' },
};

/**
 * The fee snapshot stored on a booking (appt.bookingFee). One booker fee OR one doctor commission, never both.
 * → { amount, label, note (why ৳0), reason, plan, payer, bookerId, commissionRate, commission, quota?, upsell }
 */
export function bookingFeeFor(s, { doctorId, bookerType = 'patient', bookerId, fee = 1 }) {
    const f = feesOf(s);
    const audience = bookerType === 'patient' ? 'patient' : bookerType === 'pharmacy' ? 'pharmacy' : docAudience(s, bookerId) === 'provider' ? 'provider' : 'doctor';
    const plan = currentPlan(s, audience, bookerId);
    const doctorPaid = doctorId ? currentPlan(s, docAudience(s, doctorId), doctorId).paid : true;
    const quota = audience === 'pharmacy' && !plan.paid ? quotaOf(s, bookerId) : null;
    const r = feeRule(f, { fee, doctorPaid, bookerType: audience === 'patient' ? 'patient' : audience === 'pharmacy' ? 'pharmacy' : 'referrer', bookerPaid: plan.paid, quotaLeft: quota?.left || 0 });
    const note = {
        launch: f.launch.until ? `লঞ্চ অফার — ${bnD(f.launch.until.split('-').reverse().join('/'))} পর্যন্ত সব ফি মাফ` : 'লঞ্চ অফার — সব ফি মাফ',
        free: 'ফ্রি ফলো-আপে কোনো ফি নেই',
        doctor: 'আপনার কোনো ফি নেই',
        plan: `আপনার ${plan.name} প্ল্যানে অন্তর্ভুক্ত`,
        quota: quota ? `এই মাসের ফ্রি বুকিং — এরপর বাকি ${bnD(quota.left - 1)}/${bnD(quota.limit)}` : '',
        charged: null,
    }[r.reason];
    return {
        amount: r.bookerFee,
        label: audience === 'patient' ? 'সুবিধা ফি' : 'প্ল্যাটফর্ম বুকিং ফি',
        note,
        reason: r.reason,
        plan: plan.name,
        payer: audience === 'patient' ? 'patient' : bookerType,
        bookerId,
        commissionRate: r.commissionRate,
        commission: r.commission,
        ...(quota ? { quota } : {}),
        upsell: r.bookerFee > 0 ? UPSELL[audience] : null,
    };
}

/** fee_usage after a booking: a "this month's free booking" counts one. */
export function chargeQuota(s, bf, sign = 1) {
    if (bf?.reason !== 'quota' || !bf.bookerId) return s.fee_usage;
    const u = s.fee_usage?.month === monthKey() ? s.fee_usage : { month: monthKey(), byBooker: {} };
    const n = Math.max(0, (Number(u.byBooker?.[bf.bookerId]) || 0) + sign);
    return { ...u, byBooker: { ...(u.byBooker || {}), [bf.bookerId]: n } };
}

/** Refund rules for messages. */
export const refundRules = (s) => feesOf(s).refund;
export const creditExpiry = (s, from = new Date()) => {
    const d = new Date(from);
    d.setMonth(d.getMonth() + (Number(feesOf(s).refund.creditMonths) || 6));
    return d.toISOString();
};

/* ---------- admin form metadata (plain labels) ---------- */

export const FEE_FIELDS = [
    { group: 'who', path: 'commissionPct', label: 'Free ডাক্তারের কমিশন', unit: '%', hint: 'ডাক্তারের পাওনা থেকে কাটা হয় — রোগী কিছু বাড়তি দেন না' },
    { group: 'who', path: 'fee.patient', label: 'Free রোগীর সুবিধা ফি', unit: '৳', hint: 'শুধু প্রো ডাক্তার বুক করলে' },
    { group: 'who', path: 'fee.pharmacy', label: 'Starter ফার্মেসির বুকিং ফি', unit: '৳', hint: 'ফ্রি বুকিং শেষ হলে, প্রো ডাক্তারে' },
    { group: 'who', path: 'fee.referrer', label: 'Free ডাক্তার/প্রোভাইডার রেফার করলে', unit: '৳', hint: 'প্রো ডাক্তারে রেফার করলে' },
    { group: 'who', path: 'pharmacyFreeQuota', label: 'Starter ফার্মেসির ফ্রি বুকিং (প্রতি মাসে)', unit: 'টি', hint: 'মাস শুরুতে নিজে থেকে আবার পূর্ণ হয়' },
    { group: 'price', path: 'prices.doctor_pro', label: 'ডাক্তার প্রো', unit: '৳/মাস' },
    { group: 'price', path: 'prices.provider_plus', label: 'প্রোভাইডার প্লাস (পল্লী চিকিৎসক)', unit: '৳/মাস' },
    { group: 'price', path: 'prices.patient_plus', label: 'রোগী Plus', unit: '৳/মাস' },
    { group: 'price', path: 'prices.patient_care', label: 'রোগী Care (পরিবার)', unit: '৳/মাস' },
    { group: 'price', path: 'prices.pharmacy_starter', label: 'ফার্মেসি Starter', unit: '৳/মাস' },
    { group: 'price', path: 'prices.pharmacy_pro', label: 'ফার্মেসি Pro', unit: '৳/মাস' },
    { group: 'price', path: 'prices.pharmacy_enterprise', label: 'ফার্মেসি Enterprise', unit: '৳/মাস' },
    { group: 'refund', path: 'refund.creditMonths', label: 'ফেরতের ক্রেডিট কত মাস থাকবে', unit: 'মাস' },
    { group: 'refund', path: 'refund.refundDays', label: 'টাকা ফেরত কত দিনে', unit: '', text: true },
    { group: 'refund', path: 'refund.autoCancelMin', label: 'কেউ যোগ না দিলে অটো-বাতিল', unit: 'মিনিট পর' },
    { group: 'refund', path: 'refund.noShowWarn', label: 'ডাক্তার এতবার না এলে Admin-কে সতর্কতা', unit: 'বার / ৩০ দিন' },
    { group: 'change', path: 'change.freeHours', label: 'ফ্রি বাতিল/সময় বদল — শুরুর কত ঘণ্টা আগে পর্যন্ত (নতুন ডাক্তারের নিয়ম)', unit: 'ঘণ্টা' },
    { group: 'change', path: 'change.maxFreeHours', label: 'ডাক্তার সর্বোচ্চ কত ঘণ্টা আগে চাইতে পারবেন', unit: 'ঘণ্টা' },
    { group: 'change', path: 'change.lateCutPct', label: 'দেরিতে বাতিলে কাটা (নতুন ডাক্তারের নিয়ম)', unit: '%' },
    { group: 'change', path: 'change.maxLateCutPct', label: 'দেরিতে বাতিলে সর্বোচ্চ কাটা', unit: '%' },
    { group: 'change', path: 'change.maxMoves', label: 'একটা বুকিং সর্বোচ্চ কতবার সময় বদল', unit: 'বার' },
    { group: 'sms', path: 'smsIncluded.pharmacy_starter', label: 'ফার্মেসি Starter — মাসে ফ্রি SMS', unit: 'টা' },
    { group: 'sms', path: 'smsIncluded.pharmacy_pro', label: 'ফার্মেসি Pro — মাসে ফ্রি SMS', unit: 'টা' },
    { group: 'sms', path: 'smsIncluded.pharmacy_enterprise', label: 'ফার্মেসি Enterprise — প্রতি আউটলেটে মাসে ফ্রি SMS', unit: 'টা' },
    { group: 'sms', path: 'smsIncluded.doctor_free', label: 'ডাক্তার Free — মাসে ফ্রি SMS (চেম্বারের জরুরি খবর)', unit: 'টা' },
    { group: 'sms', path: 'smsIncluded.doctor_pro', label: 'ডাক্তার প্রো — মাসে ফ্রি SMS', unit: 'টা' },
    { group: 'sms', path: 'smsIncluded.provider_plus', label: 'পল্লী চিকিৎসক প্লাস — মাসে ফ্রি SMS', unit: 'টা' },
    { group: 'launch', path: 'launch.on', label: 'লঞ্চ অফার', bool: true },
    { group: 'launch', path: 'launch.until', label: 'লঞ্চ অফার শেষ', unit: '', date: true },
];

export const getPath = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
export const setPath = (o, p, v) => {
    const [k, ...rest] = p.split('.');
    return { ...o, [k]: rest.length ? setPath(o?.[k] || {}, rest.join('.'), v) : v };
};
const show = (x, v) => (x.bool ? (v ? 'চালু' : 'বন্ধ') : `${bnD(v)}${x.unit ? ` ${x.unit}` : ''}`);
/** [{ label, from, to }] between two settings objects. */
export const diffFees = (a, b) => FEE_FIELDS.filter((x) => String(getPath(a, x.path)) !== String(getPath(b, x.path))).map((x) => ({ label: x.label, from: show(x, getPath(a, x.path)), to: show(x, getPath(b, x.path)) }));

export default {
    seed: () => ({
        adm_fees: DEFAULT_FEES,
        adm_feeLog: [{ id: 'FL-1', at: new Date(Date.now() - 6 * 864e5).toISOString(), actor: ADMIN_ACTOR, changes: [{ label: 'Starter ফার্মেসির ফ্রি বুকিং (প্রতি মাসে)', from: '৩ টি', to: '৫ টি' }] }],
        // Shifa used 2 of 5 free bookings this month → "এই মাসে ফ্রি বাকি: ৩/৫".
        fee_usage: { month: monthKey(), byBooker: { shifa: 2 } },
        adm_autoLog: [],
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        /** Admin saves the whole settings object; one log row lists every change; also lands in the System audit log. */
        fee_save: (next) => {
            const prev = feesOf(getState());
            const changes = diffFees(prev, next);
            if (!changes.length) return;
            setState((s) => ({
                ...s,
                adm_fees: next,
                adm_feeLog: [{ id: nextId('FL'), at: now(), actor: ADMIN_ACTOR, changes }, ...(s.adm_feeLog || [])].slice(0, 200),
                adm_audit: [{ id: nextId('AU'), at: now(), actor: ADMIN_ACTOR, action: `ফি ও প্ল্যান: ${changes.map((c) => `${c.label} ${c.from} → ${c.to}`).join('; ')}`, target: 'ফি ও প্ল্যান' }, ...(s.adm_audit || [])].slice(0, 300),
            }));
            notify('সেভ হয়েছে — সব পোর্টালে নতুন বুকিং থেকে কার্যকর');
        },

        /** Automation log row (silent unless `say`). */
        fee_logAuto: (kind, text, say) => {
            setState((s) => ({ ...s, adm_autoLog: [{ id: nextId('AL'), at: now(), kind, text }, ...(s.adm_autoLog || [])].slice(0, 200) }));
            if (say) notify(text, 'info');
        },

        /** Admin demo: start a new month for the free-booking counter now. */
        fee_resetQuota: () => {
            setState((s) => ({ ...s, fee_usage: { month: monthKey(), byBooker: {} }, adm_autoLog: [{ id: nextId('AL'), at: now(), kind: 'quota', text: 'মাসের ফ্রি বুকিং আবার পূর্ণ হয়েছে (সব Starter ফার্মেসি)' }, ...(s.adm_autoLog || [])] }));
            notify('ফ্রি বুকিং আবার পূর্ণ — নতুন মাস (ডেমো)');
        },

        /** Mark items handled by the automation so it never repeats (credits reminded, partners told, doctors warned). */
        fee_markAuto: ({ credits = [], partners = [], doctors = [], reminders = [] }) =>
            setState((s) => ({
                ...s,
                appointments: reminders.length ? (s.appointments || []).map((a) => (reminders.includes(a.id) ? { ...a, remindedAt: now() } : a)) : s.appointments,
                pat_credits: credits.length ? (s.pat_credits || []).map((c) => (credits.includes(c.id) ? { ...c, remindedAt: now() } : c)) : s.pat_credits,
                doc_partners: partners.length ? (s.doc_partners || []).map((p) => (partners.includes(p.id) ? { ...p, prepayNoticeAt: now() } : p)) : s.doc_partners,
                adm_noShowWarned: doctors.length ? { ...(s.adm_noShowWarned || {}), ...Object.fromEntries(doctors.map((d) => [d, now()])) } : s.adm_noShowWarned,
            })),
    }),
};
