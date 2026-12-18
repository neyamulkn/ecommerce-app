// Slice: chamber day — one doctor sitting in one chamber on one day, run from the pharmacy desk OR the doctor's own app
// (one side or both: whoever presses, both see the same). Real-life problems it solves:
//   • patients wait hours not knowing when to come → public live page (now serial, every serial's time window) + the
//     patient app's live card and an app notification "আর ২ জন — রওনা দিন". NO SMS just to see the serial (cost):
//     off-app patients open the doctor's page / chamber page themselves;
//   • doctor late / not coming → app notification, SMS only to off-app patients (saves a wasted trip), or leave + free
//     change/refund (not coming);
//   • absent when called → "আসেননি", and "এসেছেন" puts them back at the end of the line (no shouting, no fights);
//   • phone bookings written on paper → one sheet: phone + name → serial (the desk says the number on the call);
//   • doctor's fee mixed with shop cash → fees taken at the desk go to the ডাক্তার ফি খাতা (settle 'chamber'), never sales;
//   • end-of-day "how much do I give the doctor?" → deal (রোগী প্রতি / দিনের ভাড়া / % ভাগ) applied by itself → one settle tap
//     + SMS summary to the doctor (works even when the doctor is not on the app).
//
// State:
//   ch_days        { 'chamberId:YYYY-MM-DD': { status: expected|arrived|late|off, lateMin, arrivedAt, at, reason, etaSent: { apptId: iso } } }
//   ch_deals       { chamberId: { kind: none|perPatient|rent|share, amount, pct, note, at } }   (set by the pharmacy; doctor sees it)
//   ch_settlements [{ id, chamberId, doctorId, date, seen, collected, appPaid, keep, toDoctor, method, at, by, sms }]
//   ch_pushes      [{ id, at, patientId, apptId, kind: chamber_eta|chamber_late, text }]   app notifications (free, no SMS)
// Appointment fields used: status waiting|confirmed|in|done|missed|cancelled, serial, requeueAt (back in line after missing),
//   via: app|phone|walkin|pharmacy, calledAt.

import { chamberPlan, dayPlan, whenText, whenTextBn, serialFor, chamberFee, chamberAdvance, dueAtChamber } from '../../lib/booking';
import { applyDoctorLeave } from './doctor';
import { digits, taka } from '../../lib/format';
import { contactFor, reachOf, phoneKey, fullPhone, peopleOnPhone } from '../../lib/contact';
import { payerOf, metered, walletOf } from '../../lib/smsWallet';

const bn = (v) => digits(v, 'bn'); // SMS numbers in Bangla
/** ['৭','৮','৯'] → "৭, ৮ ও ৯" */
export const andList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ও ${xs[xs.length - 1]}` : xs[0] || '');
/** One phone / one app account: at most this many serials in one chamber on one day (stops serial hoarding by touts). */
export const MAX_PER_CONTACT = 4;

const now = () => new Date().toISOString();
export const dayKey = (d = new Date()) => {
    const x = new Date(d);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export const DEAL_BN = { none: 'কোনো ভাগ নেই', perPatient: 'রোগী প্রতি', rent: 'দিনের ভাড়া', share: 'ফি-র ভাগ' };

export const chamberDayOf = (s, chamberId, date = new Date()) => (s.ch_days || {})[`${chamberId}:${dayKey(date)}`] || { status: 'expected' };
export const dealOf = (s, chamberId) => (s.ch_deals || {})[chamberId] || { kind: 'none' };

/** Doctors who sit in this pharmacy's chambers today (weekly says so, or there are bookings). */
export function chambersToday(s, pharmacyId, date = new Date()) {
    const out = [];
    for (const d of s.doctors || []) {
        for (const ch of d.chambers || []) {
            if (ch.pharmacyId !== pharmacyId) continue;
            const plan = dayPlan(d, ch, date.toISOString(), s.appointments, { now: new Date(new Date(date).setHours(0, 0, 0, 0)) });
            const has = (s.appointments || []).some((a) => a.doctorId === d.id && a.chamberId === ch.id && sameDay(a.at, date) && a.status !== 'cancelled');
            if (plan.sits || has) out.push({ d, ch, plan });
        }
    }
    return out;
}

/**
 * Pharmacies where doctors sit (for patients and for other shops): [{ p, list: [{ d, ch }] }]. A shop's own chamber counts
 * only when it switched "ডাক্তারের চেম্বার" on (pc_careSettings.chamberOn — demo: Shifa). Doctors added by the shop who are
 * not on the app ARE listed here (the shop vouches for them), but nowhere else. Village providers are not listed.
 */
export function chamberPharmacies(s, ourId = 'shifa') {
    return (s.networkPharmacies || [])
        .map((p) => ({
            p,
            list: (s.doctors || []).flatMap((d) => (d.type === 'provider' ? [] : (d.chambers || []).filter((c) => c.pharmacyId === p.id).map((ch) => ({ d, ch })))),
        }))
        .filter(({ p, list }) => list.length && (p.id !== ourId || s.pc_careSettings?.chamberOn));
}

/** The line: everyone today in this chamber (not cancelled), in calling order — missed people who came back go last. */
export function queueOf(s, doctorId, chamberId, date = new Date()) {
    const list = (s.appointments || []).filter((a) => a.doctorId === doctorId && a.chamberId === chamberId && sameDay(a.at, date) && a.status !== 'cancelled');
    return list.sort((a, b) => lineOrder(a) - lineOrder(b));
}
/**
 * Calling order: the serial, except a late comer put back by "এসেছেন" — `lineKey` places them after the next 2 waiting
 * (not at the very end). Old rows with only `requeueAt` still go last.
 */
export const lineOrder = (a) => a.lineKey ?? (a.requeueAt ? 1e6 + new Date(a.requeueAt).getTime() / 1e6 : a.serial || 0);
export const isWaiting = (a) => ['waiting', 'confirmed'].includes(a.status);
/** Chamber visit the patient paid in the app (platform holds it) — not cash at the counter / to the doctor. */
export const appPaid = (a) => !!a.paid && a.bookerType === 'patient' && a.payAt !== 'chamber' && !a.paidMethod;

/**
 * Minutes per patient as the doctor really works: today's gaps between one call and the next (needs 2+), else the last
 * 4 weeks in this chamber, else the chamber's set slot. Gaps over 45 min (tea break, doctor out) are left out.
 * → { min, from: 'today'|'weeks'|'slot' }
 */
export function paceOf(s, d, ch, date = new Date()) {
    const slot = Math.max(5, chamberPlan(d, ch).slotMin || 10);
    const gaps = (list) => {
        const t = list.map((a) => new Date(a.calledAt).getTime()).filter(Boolean).sort((x, y) => x - y);
        return t.slice(1).map((x, i) => (x - t[i]) / 60000).filter((g) => g >= 2 && g <= 45);
    };
    const mine = (s.appointments || []).filter((a) => a.doctorId === d.id && a.chamberId === ch.id && a.calledAt);
    const today = gaps(mine.filter((a) => sameDay(a.calledAt, date)));
    const avg = (g) => Math.round(g.reduce((x, y) => x + y, 0) / g.length);
    if (today.length >= 2) return { min: avg(today), from: 'today' };
    const since = Date.now() - 28 * 864e5;
    const byDay = {};
    for (const a of mine.filter((x) => new Date(x.calledAt) >= since && !sameDay(x.calledAt, date))) (byDay[dayKey(new Date(a.calledAt))] ||= []).push(a);
    const weeks = Object.values(byDay).flatMap(gaps);
    if (weeks.length >= 3) return { min: avg(weeks), from: 'weeks' };
    return { min: slot, from: 'slot' };
}

/**
 * When this patient will likely go in, as a window people can plan with ("রাত ৮:২০–৮:৪০"): from the chamber's start
 * (or now, if it has started) + people before × pace; the window is one patient wide (at least 10 min).
 * → { from: Date, to: Date, ahead, pace: { min, from } }
 */
export function etaWindow(s, d, ch, q, a) {
    const pace = paceOf(s, d, ch);
    const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(a.at || Date.now()).getDay()];
    const start = (chamberPlan(d, ch).weekly?.[wd] || [])[0]?.split('-')[0];
    const startAt = start ? new Date(new Date(a.at || Date.now()).setHours(...start.split(':').map(Number), 0, 0)) : new Date();
    const base = Math.max(Date.now(), startAt.getTime());
    const ahead = q.filter((x) => isWaiting(x) && q.indexOf(x) < q.indexOf(a)).length + (q.some((x) => x.status === 'in') ? 1 : 0);
    const day = chamberDayOf(s, ch.id, a.at);
    const fromMs = base + (ahead * pace.min + (day.status === 'late' ? Number(day.lateMin) || 0 : 0)) * 60000;
    return { from: new Date(fromMs), to: new Date(fromMs + Math.max(10, pace.min) * 60000), ahead, pace };
}

/** Minutes until this patient is likely seen: people before them × the doctor's real pace (+ doctor delay). */
export function etaMin(s, d, ch, q, a) {
    const per = paceOf(s, d, ch, a.at ? new Date(a.at) : new Date()).min;
    const day = chamberDayOf(s, ch.id, a.at);
    const ahead = q.filter((x) => isWaiting(x) && q.indexOf(x) < q.indexOf(a)).length + (q.some((x) => x.status === 'in') ? 1 : 0);
    return ahead * per + (day.status === 'late' ? Number(day.lateMin) || 0 : 0);
}

/** Today's chamber money for the day-end settlement — computed, never typed. */
export function chamberMoney(s, d, ch, date = new Date()) {
    const q = queueOf(s, d.id, ch.id, date);
    const seen = q.filter((a) => a.status === 'done');
    const ids = new Set(q.map((a) => a.id));
    // Doctor's fees taken in THIS shop (booking screen or desk) for this chamber's patients that day.
    const rows = (s.pc_doctorFees || []).filter((r) => ids.has(r.apptId) && r.settle === 'chamber');
    const collected = rows.reduce((t, r) => t + (r.fee || 0), 0);
    const cash = rows.filter((r) => r.method === 'cash').reduce((t, r) => t + (r.fee || 0), 0);
    // Paid in the patient app → the platform pays the doctor; not in this shop's drawer.
    const appPaid = q.filter((a) => a.paid && !rows.some((r) => r.apptId === a.id) && (a.bookerType || 'patient') === 'patient').length;
    const deal = dealOf(s, ch.id);
    const keep =
        deal.kind === 'perPatient' ? (Number(deal.amount) || 0) * seen.length : deal.kind === 'rent' ? (seen.length ? Number(deal.amount) || 0 : 0) : deal.kind === 'share' ? Math.round((collected * (Number(deal.pct) || 0)) / 100) : 0;
    const settled = (s.ch_settlements || []).find((x) => x.chamberId === ch.id && x.date === dayKey(date));
    return { q, seen: seen.length, waiting: q.filter(isWaiting).length, collected, cash, appPaid, deal, keep, toDoctor: collected - keep, settled };
}

export default {
    seed: () => ({
        // Demo: the doctor is in (serial 2 inside) at Shifa today.
        ch_days: { [`c1:${dayKey()}`]: { status: 'arrived', arrivedAt: now() } },
        // Shifa keeps ৳50 per patient seen in its chamber (নমুনা) — the doctor gets the rest of the fees taken at the counter.
        ch_deals: { c1: { kind: 'perPatient', amount: 50, note: 'চেম্বার, রিসেপশন আর বিদ্যুৎ — রোগী প্রতি ৳৫০ (নমুনা)', at: now() } },
        ch_settlements: [],
    }),

    actions: ({ setState, getState, notify, nextId }) => {
        // Slices only see state (not other slices' actions) — the SMS goes straight into the shared SMS log.
        const sms = (to, phone, text, ref, kind = 'chamber') => {
            if (!phone) return;
            setState((s) => ({ ...s, sales_smsLog: [{ id: nextId('SMS'), at: now(), to, phone, kind, text, ref }, ...(s.sales_smsLog || [])] }));
        };
        // Tell the right person (lib/contact.js): the app account that holds the booking → free notification; otherwise,
        // only for `important` news (doctor late / not coming), an SMS to the contact phone. Returns 'app' | 'sms' | 'none'.
        const tell = (a, text, kind, { important = false } = {}) => {
            const r = reachOf(getState(), a);
            if (r.kind === 'app') setState((s) => ({ ...s, ch_pushes: [{ id: nextId('PU'), at: now(), patientId: r.account.id, forPatientId: a.patientId, apptId: a.id, kind, text }, ...(s.ch_pushes || [])] }));
            else if (r.kind === 'sms' && important) sms(r.name, r.phone, text, a.id, kind);
            return r.kind === 'sms' && !important ? 'none' : r.kind;
        };
        // Several bookings of the same contact (a mother + her son) → ONE message: "আপনাদের সিরিয়াল ৭ ও ৮".
        const byContact = (s, list) => {
            const m = new Map();
            for (const a of list) m.set(reachOf(s, a).key, [...(m.get(reachOf(s, a).key) || []), a]);
            return [...m.values()];
        };
        // how many of `n` SMS for this chamber's news cannot go (the payer's wallet — lib/smsWallet.js) → call list
        const smsShort = (s, a, n) => {
            if (!a || !n) return 0;
            const payer = payerOf(s, { kind: 'chamber_late', ref: a.id });
            return metered(s, payer) ? Math.max(0, n - walletOf(s, payer).left) : 0;
        };
        const serialsOf = (list) => (list.length > 1 ? `আপনাদের সিরিয়াল ${andList(list.map((x) => bn(x.serial)))}` : `আপনার সিরিয়াল ${bn(list[0].serial)}`);
        const patientOf = (s, id) => (s.patients || []).find((p) => p.id === id);
        const doctorOf = (s, id) => (s.doctors || []).find((d) => d.id === id);
        const patchDay = (chamberId, date, patch) =>
            setState((s) => {
                const k = `${chamberId}:${dayKey(date)}`;
                return { ...s, ch_days: { ...(s.ch_days || {}), [k]: { ...((s.ch_days || {})[k] || { status: 'expected' }), ...patch } } };
            });
        // "আর ২ জন — এখন রওনা দিন" to whoever is 2 places behind the patient now inside (once per patient) — app notification
        // only; off-app patients watch the live page (no SMS for this, cost).
        // `calledId` = the patient just sent inside (state may not show it yet) — never counted as waiting.
        // `gone` = ids just marked আসেননি in the same tap (state may not show it yet) — never pinged.
        const etaPing = (doctorId, chamberId, calledId, gone = []) => {
            const s = getState();
            const d = doctorOf(s, doctorId);
            const ch = d?.chambers.find((c) => c.id === chamberId);
            if (!d || !ch) return;
            const q = queueOf(s, doctorId, chamberId).map((a) => (gone.includes(a.id) ? { ...a, status: 'missed' } : a.id === calledId ? { ...a, status: 'in' } : a.status === 'in' ? { ...a, status: 'done' } : a));
            const waiting = q.filter(isWaiting);
            const target = waiting[1] || null; // 2nd in line: ~2 patients away
            const day = chamberDayOf(s, chamberId);
            if (!target || day.etaSent?.[target.id] || target.via === 'walkin' || target.requeueAt) return; // already at the chamber
            // booked together → one message for all of them, and none of them is pinged again later
            const mates = target.groupId ? waiting.filter((x) => x.groupId === target.groupId) : [target];
            const mins = etaMin(s, d, ch, q, target);
            tell(target, `${d.name}: ${serialsOf(mates)} — আর ২ জন পরে (~${bn(mins)} মিনিট)। এখন রওনা দিন।`, 'chamber_eta');
            patchDay(chamberId, new Date(), { etaSent: { ...(day.etaSent || {}), ...Object.fromEntries(mates.map((x) => [x.id, now()])) } });
        };

        // named so one action can call another (ch_missed → ch_callNext)
        const api = {
            /**
             * Any booking news from outside this slice (AutoRunner reminders …) through the same rule: the app account
             * that holds the booking → free notification; off the app → SMS only when `important`. → 'app' | 'sms' | 'none'
             */
            ch_notify: (apptId, text, kind, { important = false } = {}) => {
                const a = (getState().appointments || []).find((x) => x.id === apptId);
                return a ? tell(a, text, kind, { important }) : 'none';
            },

            /** Doctor status for today — from the pharmacy desk or the doctor's own app. */
            ch_setStatus: (doctorId, chamberId, status, { lateMin = 0, reason = '' } = {}) => {
                const s = getState();
                const d = doctorOf(s, doctorId);
                const ch = d?.chambers.find((c) => c.id === chamberId);
                const q = queueOf(s, doctorId, chamberId);
                const waiting = q.filter(isWaiting);
                if (status === 'off') {
                    // Not coming → today's leave for this chamber: everyone booked is told and may move/cancel free.
                    const leave = { date: dayKey(), reason: reason || 'আজ বসবেন না', chamberId };
                    setState((x) => {
                        const y = { ...x, doctors: x.doctors.map((dd) => (dd.id === doctorId ? { ...dd, leaves: [...(dd.leaves || []).filter((l) => !(l.date === leave.date && l.chamberId === chamberId)), leave] } : dd)) };
                        return waiting.length ? applyDoctorLeave(y, waiting.map((a) => a.id), leave.reason, nextId) : y;
                    });
                    patchDay(chamberId, new Date(), { status: 'off', reason: leave.reason, at: now() });
                    const kinds = byContact(s, waiting).map((l) => reachOf(s, l[0]).kind);
                    const nApp = kinds.filter((k) => k === 'app').length;
                    const nSms = kinds.filter((k) => k === 'sms').length;
                    const short = smsShort(s, waiting[0], nSms);
                    notify(
                        short
                            ? `আজ চেম্বার বন্ধ — কিন্তু SMS শেষ, ${bn(short)} জনকে SMS যায়নি। ওপরের লিস্ট থেকে ফোন করে জানান`
                            : `আজ চেম্বার বন্ধ — লাইনের ${bn(waiting.length)} জনকে জানানো হলো${nApp || nSms ? ` (অ্যাপে ${bn(nApp)}, SMS ${bn(nSms)})` : ''} · এক চাপে নতুন সময় বা পুরো টাকা ফেরত`,
                        short ? 'error' : 'info',
                    );
                    return;
                }
                if (status === 'late') {
                    // a wasted trip costs more than one SMS: app → notification (free), off-app → SMS; walk-ins are already here
                    let smsCount = 0;
                    // already late and still stuck ("আরও দেরি") → same path, the message says it is an update; etaMin already
                    // counts the old delay, so it is taken out before the new total is added
                    const prev = chamberDayOf(s, chamberId);
                    const prevLate = prev.status === 'late' ? Number(prev.lateMin) || 0 : 0;
                    // one message per contact (a family with 2 serials gets one SMS, not two)
                    for (const list of byContact(s, waiting.filter((a) => a.via !== 'walkin' && !a.requeueAt))) {
                        const a = list[0];
                        const eta = Math.round(etaMin(getState(), d, ch, q, a) - prevLate + lateMin);
                        const text = prevLate
                            ? `দুঃখিত, ${d?.name} আরও ${bn(lateMin - prevLate)} মিনিট দেরি করবেন (মোট ~${bn(lateMin)} মিনিট)${reason ? ` (${reason})` : ''}। ${serialsOf(list)} — আনুমানিক ${bn(eta)} মিনিট পরে।`
                            : `দুঃখিত, ${d?.name} আজ ~${bn(lateMin)} মিনিট দেরিতে আসবেন${reason ? ` (${reason})` : ''}। ${serialsOf(list)} — আনুমানিক ${bn(eta)} মিনিট পরে।`;
                        if (tell(a, text, 'chamber_late', { important: true }) === 'sms') smsCount += 1;
                    }
                    patchDay(chamberId, new Date(), { status: 'late', lateMin, reason, at: now() });
                    const short = smsShort(s, waiting[0], smsCount);
                    notify(
                        short
                            ? `SMS শেষ — ${bn(short)} জনকে SMS যায়নি। ওপরের লিস্ট থেকে ফোন করে জানান`
                            : `দেরির খবর গেছে লাইনের সবাইকে${smsCount ? ` (অ্যাপে নেই এমন ${bn(smsCount)}টা নম্বরে SMS)` : ' — অ্যাপে'} — তাঁরা দেরিতে আসবেন, ভিড় কম হবে`,
                        short ? 'error' : 'success',
                    );
                    return;
                }
                patchDay(chamberId, new Date(), { status, arrivedAt: status === 'arrived' ? now() : undefined, lateMin: 0, at: now() });
                if (status === 'arrived') {
                    notify(`${d?.name} এসেছেন — “পরের জনকে ডাকুন” চাপলে শুরু`, 'success');
                    etaPing(doctorId, chamberId);
                }
            },

            /** পরের জন: the one inside is done, the next in line goes in; the patient 2 places behind gets the ETA SMS. */
            // missed = the one inside was not there (ch_missed): it ends as 'missed', not 'done', and earns no payout.
            // alsoMissed = waiting ids marked আসেননি in the same change (the absent one's family booked with them).
            // pick = call THIS waiting patient out of turn (emergency / very old) — same line, the one inside is finished.
            ch_callNext: (doctorId, chamberId, { by = '', auto = false, missed = false, alsoMissed = [], pick } = {}) => {
                const s = getState();
                const q = queueOf(s, doctorId, chamberId);
                const inside = q.find((a) => a.status === 'in');
                const next = (pick && q.find((a) => a.id === pick && isWaiting(a))) || q.find((a) => isWaiting(a) && !alsoMissed.includes(a.id));
                // one line, many hands (doctor · assistant · the shop's desk): a second TAP within 30 s of the last call is
                // ignored — two people pressing together must not skip a patient. (auto = the prescription was given: real.)
                if (!auto && inside?.calledAt && Date.now() - new Date(inside.calledAt) < 30000) {
                    notify(`এইমাত্র ${inside.calledBy || 'কেউ'} ডেকেছেন — সিরিয়াল ${bn(inside.serial)} ভেতরে আছেন`, 'info');
                    return null;
                }
                // Paid in the app before coming: the platform holds that fee → one consult row so it reaches the doctor's
                // "আসছে → তোলা যাবে" (same payout as online). Counter/chamber cash stays with the shop's day-end settlement.
                const payAmt = inside ? (appPaid(inside) ? inside.fee || 0 : Number(inside.advance) || 0) : 0; // full app payment, or the advance
                const payout = !missed && inside && payAmt > 0 && !(s.doc_consults || []).some((c) => c.apptId === inside.id);
                setState((x) => ({
                    ...x,
                    appointments: x.appointments.map((a) => (alsoMissed.includes(a.id) ? { ...a, status: 'missed', missedAt: now() } : a.id === inside?.id ? (missed ? { ...a, status: 'missed', missedAt: now() } : { ...a, status: 'done', doneAt: now() }) : a.id === next?.id ? { ...a, status: 'in', calledAt: now(), calledBy: by || x.session?.userName || 'ডাক্তার' } : a)),
                    doc_visits: inside && !missed ? (x.doc_visits || []).map((v) => (v.apptId === inside.id ? { ...v, status: 'done' } : v)) : x.doc_visits,
                    doc_consults: payout ? [{ id: nextId('CN'), at: now(), doctorId, patientId: inside.patientId, kind: 'chamber', fee: payAmt, channel: 'platform', state: 'COMPLETED', apptId: inside.id, chamberId, note: appPaid(inside) ? 'চেম্বার — অ্যাপে আগে দেওয়া' : 'চেম্বার — অ্যাপে অগ্রিম (বাকিটা চেম্বারে)' }, ...(x.doc_consults || [])] : x.doc_consults,
                }));
                if (!next) {
                    notify(inside && !missed ? 'আজকের সবাই দেখা শেষ' : 'অপেক্ষায় আর কেউ নেই', 'info');
                    return null;
                }
                const day = chamberDayOf(getState(), chamberId);
                if (day.status === 'expected' || day.status === 'late') patchDay(chamberId, new Date(), { status: 'arrived', arrivedAt: now() });
                const p = patientOf(getState(), next.patientId);
                // booked together → the desk knows the family member is next too (they often go in together)
                const mate = next.groupId && q.find((a) => a.id !== next.id && a.groupId === next.groupId && isWaiting(a) && !alsoMissed.includes(a.id));
                // own chamber (no shop desk): the fee is the doctor's / assistant's job — a seen patient who did not pay is
                // flagged right here, not found missing at night
                const own = !doctorOf(s, doctorId)?.chambers?.find((c) => c.id === chamberId)?.pharmacyId;
                const unpaid = own && inside && !missed && !inside.paid && inside.fee > 0 && inside.feeRule !== 'free_followup';
                notify(`সিরিয়াল ${bn(next.serial)} — ${p?.name || 'রোগী'} ভেতরে যান${mate ? ` · সাথে ${bn(mate.serial)} — ${patientOf(getState(), mate.patientId)?.name || ''} (একসাথে)` : ''}${unpaid ? ` · ${bn(inside.serial)} নম্বরের ফি ${taka(inside.fee)} নেওয়া হয়নি` : ''}`, unpaid ? 'info' : 'success');
                etaPing(doctorId, chamberId, next.id, missed && inside ? [inside.id, ...alsoMissed] : alsoMissed);
                return next.id;
            },

            /**
             * Called but not there → আসেননি. When it was the one inside, the next is called in the same tap (the doctor
             * never waits). App user → free notification "এলে কাউন্টারে বলুন"; no SMS (cost rule).
             */
            ch_missed: (apptId, { by = '' } = {}) => {
                const a = (getState().appointments || []).find((x) => x.id === apptId);
                if (!a || ['done', 'cancelled', 'missed'].includes(a.status)) return;
                // family booked together comes together: the absent one's waiting group mates are absent too
                const mates = a.status === 'in' && a.groupId && a.chamberId ? queueOf(getState(), a.doctorId, a.chamberId).filter((x) => x.id !== a.id && x.groupId === a.groupId && isWaiting(x)) : [];
                const all = [a, ...mates];
                tell(a, `ডাকার সময় ${all.length > 1 ? 'আপনাদের' : 'আপনাকে'} পাওয়া যায়নি (${serialsOf(all).replace(/^আপনা(র|দের) /, '')})। এলে কাউন্টারে বলুন — ২ জনের পরে দেখাবেন।${a.advance > 0 && !a.paid ? ` আজ এলে আপনার অগ্রিম ${taka(a.advance)} ফিতেই ধরা হবে।` : ''}`, 'chamber_missed');
                // inside → one state change: this one (+ mates) 'missed' + the next called (no done / payout for a no-show)
                if (a.status === 'in' && a.chamberId && api.ch_callNext(a.doctorId, a.chamberId, { by, auto: true, missed: true, alsoMissed: mates.map((x) => x.id) })) return;
                if (a.status !== 'in' || !a.chamberId) setState((s) => ({ ...s, appointments: s.appointments.map((x) => (x.id === apptId ? { ...x, status: 'missed', missedAt: now() } : x)) }));
                notify(`সিরিয়াল ${andList(all.map((x) => bn(x.serial)))} — আসেননি। এলে "এসেছেন" চাপুন, ২ জনের পরে বসবেন`, 'info');
            },
            /**
             * Came late → back in line AFTER THE NEXT 2 waiting (fair both ways: on-time people are not pushed back much, the
             * late comer doesn't wait all day). Fewer than 2 waiting → next / last.
             */
            // after: 2 (the rule) or 0 = "এখনই পরের জন" (old / emergency — the desk decides). Never interrupts the one inside:
            // the late comer simply becomes next in line, and the usual "পরের জনকে ডাকুন" calls them.
            ch_requeue: (apptId, { after = 2 } = {}) => {
                const s = getState();
                const a = s.appointments.find((x) => x.id === apptId);
                if (!a) return;
                const q0 = queueOf(s, a.doctorId, a.chamberId);
                // a family that missed together comes back together — kept side by side
                const back = [a, ...q0.filter((x) => x.id !== a.id && a.groupId && x.groupId === a.groupId && x.status === 'missed')];
                const ids = back.map((x) => x.id);
                const q = q0.filter((x) => !ids.includes(x.id));
                const waiting = q.filter(isWaiting);
                const inside = q.find((x) => x.status === 'in');
                const k = Math.min(after, waiting.length);
                const prev = k ? lineOrder(waiting[k - 1]) : inside ? lineOrder(inside) : 0;
                const nxt = waiting[k] ? lineOrder(waiting[k]) : prev + 2;
                const keyOf = (i) => prev + ((nxt - prev) * (i + 1)) / (back.length + 1);
                setState((x) => ({ ...x, appointments: x.appointments.map((y) => (ids.includes(y.id) ? { ...y, status: 'waiting', requeueAt: now(), lineKey: keyOf(ids.indexOf(y.id)) } : y)) }));
                tell(a, `${back.length > 1 ? 'আপনাদের' : 'আপনাকে'} আবার লাইনে দেওয়া হলো — ${k ? `${bn(k)} জনের পরে` : 'পরেই'} পালা।`, 'chamber_requeue');
                notify(`আবার লাইনে${back.length > 1 ? ` (${andList(back.map((x) => bn(x.serial)))} একসাথে)` : ''} — ${k ? `${bn(k)} জনের পরে` : 'পরের জন'} ডাকা হবে`, 'success');
            },

            /** Fee taken at the chamber desk → ডাক্তার ফি খাতা (settle 'chamber'), appointment paid. Never a sale. */
            /**
             * Night job (ui/AutoRunner.jsx): a serial the desk marked "আসেননি" whose day is over → the advance goes to the
             * doctor (that is why the doctor asked it). Late the same day = not missed (requeue) → the advance counts in the fee.
             * Only an explicit "আসেননি" — a line never closed by the desk is not treated as a no-show. The patient hears it once,
             * free, in the app: plain words + what to do next time. Doctor on leave → the booking is moved / fully refunded
             * (leaveHit), never here. Returns how many.
             */
            ch_keepMissedAdvance: () => {
                const s = getState();
                const today0 = new Date(new Date().setHours(0, 0, 0, 0));
                const list = (s.appointments || []).filter((a) => a.mode === 'chamber' && a.status === 'missed' && Number(a.advance) > 0 && !a.paid && !a.advanceKept && !a.leaveHit && new Date(a.at) < today0);
                if (!list.length) return 0;
                const ids = new Set(list.map((a) => a.id));
                setState((x) => ({
                    ...x,
                    appointments: x.appointments.map((a) => (ids.has(a.id) ? { ...a, advanceKept: now() } : a)),
                    // platform money → the doctor's "আসছে" (same payout row as a seen patient's advance)
                    doc_consults: [...list.map((a) => ({ id: nextId('CN'), at: now(), doctorId: a.doctorId, patientId: a.patientId, kind: 'chamber', fee: Number(a.advance), channel: 'platform', state: 'COMPLETED', apptId: a.id, chamberId: a.chamberId, noShow: true, note: 'রোগী আসেননি — সিরিয়ালের অগ্রিম' })), ...(x.doc_consults || [])],
                }));
                for (const a of list) {
                    const d = doctorOf(s, a.doctorId);
                    tell(a, `${whenTextBn(a.at)} ${d?.name || 'ডাক্তার'}-এর সিরিয়ালে আসতে পারেননি — তাই অগ্রিম ${taka(a.advance)} ডাক্তারের নিয়মে ডাক্তার পেয়েছেন। আবার দেখাতে চাইলে অ্যাপে নতুন সিরিয়াল নিন। পরের বার আসতে না পারলে আগেই বাতিল করুন — পুরো টাকা ফেরত পাবেন।`, 'chamber_noshow');
                }
                return list.length;
            },

            ch_takeFee: (apptId, method = 'cash', by) => {
                const s = getState();
                const a = s.appointments.find((x) => x.id === apptId);
                if (!a || a.paid) return;
                const due = dueAtChamber(a); // fee − advance paid in the app (never twice)
                setState((x) => ({
                    ...x,
                    appointments: x.appointments.map((y) => (y.id === apptId ? { ...y, paid: true, paidVia: method === 'cash' ? 'ক্যাশ (চেম্বার)' : 'bKash (চেম্বার)' } : y)),
                    pc_doctorFees: [{ id: nextId('DF'), at: now(), apptId, doctorId: a.doctorId, patientId: a.patientId, docFee: due, fee: due, careFee: 0, method, settle: 'chamber', by }, ...(x.pc_doctorFees || [])],
                }));
                notify(`৳${due} ${method === 'cash' ? 'ক্যাশ' : 'bKash'}${a.advance ? ` (অগ্রিম ৳${a.advance} অ্যাপে দেওয়া)` : ''} — ডাক্তারের টাকা, আলাদা খাতায় উঠল`, 'success');
            },

            /**
             * Serial at the desk (phone / walk-in) or from the patient app. One or SEVERAL people at once (`people`: a mother
             * books for herself and her son → back-to-back serials, one `groupId`). `phone` = the contact's phone (who hears
             * the news) — the patient may be someone else (son books for father). New names become patients on that phone.
             * Real-life guards, all automatic:
             *   • the same patient twice in one chamber on one day → skipped with "আগেই সিরিয়াল ৭ আছে";
             *   • one phone / one app account: at most MAX_PER_CONTACT serials per chamber per day (no serial hoarding);
             *   • only as many as are left that day.
             * No SMS (cost): an app account on that phone gets a free notification; others hear the number on the call.
             */
            // date: which day (default today). bookedBy/bookerType: the shop (desk) or the patient (app: "ফার্মেসি খুঁজে সিরিয়াল").
            ch_addSerial: ({ doctorId, chamberId, patientId, name, phone, via = 'phone', payNow = null, by, pharmacyId, date, bookedBy, bookerType, people, fee: feeGiven, advance: advPaid }) => {
                const s = getState();
                const d = doctorOf(s, doctorId);
                const ch = d?.chambers.find((c) => c.id === chamberId);
                const day = date ? new Date(date) : new Date();
                const plan = dayPlan(d, ch, day.toISOString(), s.appointments, { now: sameDay(day, new Date()) ? new Date(new Date().setHours(0, 0, 0, 0)) : new Date() });
                if (plan.leave || (plan.mode === 'serial' && plan.left <= 0)) {
                    notify(plan.leave ? 'এই দিন ডাক্তার বসবেন না — অন্য দিন বাছুন' : 'এই দিনের সিরিয়াল ভর্তি — অন্য দিন বাছুন', 'error');
                    return null;
                }
                // the doctor asks an advance for app serials (Doctor → সময় ও ফি) → an app booking without it is not confirmed
                const advNeed = via === 'app' && (bookerType || 'pharmacy') === 'patient' && !payNow ? chamberAdvance(d, ch, feeGiven ?? chamberFee(d, ch)) : 0;
                if (advNeed > 0 && !(Number(advPaid?.amount) > 0)) {
                    notify(`এই চেম্বারে সিরিয়াল নিশ্চিত করতে ${taka(advNeed)} আগে দিতে হয় — ডাক্তার খুঁজুন → ${d.name} → সিরিয়াল নিন`, 'error');
                    return null;
                }
                const sameDayList = (s.appointments || []).filter((a) => a.doctorId === doctorId && a.chamberId === chamberId && sameDay(a.at, day) && a.status !== 'cancelled');
                // who: one person (old callers) or several
                // a typed name that is already someone on this phone (public page, or the desk typing instead of tapping)
                // → that same patient: no duplicate record, and the "already has a serial" check below still works
                const onPhone = peopleOnPhone(s, phone);
                const same = (a, b) => String(a || '').trim().toLowerCase().replace(/\s+/g, ' ') === String(b || '').trim().toLowerCase().replace(/\s+/g, ' ');
                let list = (people?.length ? people : [{ patientId, name }])
                    .filter((x) => x.patientId || x.name?.trim())
                    .map((x) => (x.patientId ? x : { ...x, patientId: onPhone.find((p) => same(p.name, x.name))?.id }))
                    .filter((x, i, arr) => !x.patientId || arr.findIndex((y) => y.patientId === x.patientId) === i);
                const dupes = list.filter((x) => x.patientId && sameDayList.some((a) => a.patientId === x.patientId));
                if (dupes.length) notify(dupes.map((x) => `${patientOf(s, x.patientId)?.name || 'রোগী'} — ${sameDay(day, new Date()) ? 'আজ' : 'সেদিন'} আগেই সিরিয়াল ${bn(sameDayList.find((a) => a.patientId === x.patientId).serial)} আছে`).join(' · '), list.length > dupes.length ? 'info' : 'error');
                list = list.filter((x) => !dupes.includes(x));
                if (!list.length) return null;
                const contact = contactFor(s, { patientId: list[0].patientId, phone, bookerId: bookedBy, bookerType });
                const hasNum = fullPhone(contact.contactPhone);
                const already = sameDayList.filter((a) => (contact.contactId && a.contactId === contact.contactId) || (hasNum && phoneKey(a.contactPhone || patientOf(s, a.patientId)?.phone) === phoneKey(contact.contactPhone)));
                if (via !== 'walkin' && already.length + list.length > MAX_PER_CONTACT) {
                    notify(`এক নম্বর থেকে একদিনে সর্বোচ্চ ${bn(MAX_PER_CONTACT)}টা সিরিয়াল — এই নম্বরে আগেই ${bn(already.length)}টা আছে`, 'error');
                    return null;
                }
                if (plan.mode === 'serial' && plan.left < list.length) {
                    notify(`আজ আর ${bn(plan.left)}টা সিরিয়াল খালি — ${bn(list.length)} জনের হবে না`, 'error');
                    return null;
                }
                // another day ("শনিবার") without a start time (slot chamber) → that day, never today by mistake
                const at = plan.start ? new Date(Math.max(new Date(plan.start).getTime(), Date.now())).toISOString() : date && !sameDay(day, new Date()) ? day.toISOString() : now();
                const byWho = bookedBy || pharmacyId;
                const bType = bookerType || 'pharmacy';
                // this place's own fee (or the follow-up fee the app already worked out — `feeGiven`)
                const fee = feeGiven ?? chamberFee(d, ch);
                const groupId = list.length > 1 ? nextId('GR') : undefined;
                // New names → patients on the contact's phone (a shared family phone is normal); everything in ONE change.
                const newPts = [];
                const appts = [];
                let pool = [...s.appointments];
                for (const x of list) {
                    let pid = x.patientId;
                    if (!pid) {
                        // Someone with no phone of their own (old father, a child): lives on the booker's phone. `keep` (app) →
                        // also in the booker's family, so next time it is one tap; otherwise just a name for this serial.
                        pid = nextId('pt');
                        const keepIn = x.keep && bType === 'patient' && byWho ? byWho : undefined;
                        newPts.push({ id: pid, name: x.name.trim(), age: Number(x.age) || 0, sex: x.sex || 'M', phone: phone || contact.contactPhone || '', relation: x.relation, allergies: [], chronic: [], walkIn: true, ...(keepIn ? { guardian: keepIn } : {}) });
                    }
                    const serial = serialFor(pool, { doctorId, chamberId, at, mode: 'chamber' });
                    const appt = {
                        id: nextId('AP'), doctorId, patientId: pid, mode: 'chamber', chamberId, at, serial, status: 'waiting', fee, paid: !!payNow, bookedBy: byWho, via, bookerType: bType, bookerId: byWho, settle: 'chamber', payAt: payNow ? undefined : 'chamber',
                        bookedAt: now(), // when it was booked (the doctor's bell: "নতুন সিরিয়াল")
                        // advance paid in the app (platform holds it) — the desk takes only the rest (dueAtChamber)
                        ...(advPaid?.amount > 0 ? { advance: Number(advPaid.amount), advanceMethod: advPaid.method, payment: advPaid.method, payAccount: advPaid.account, creditUsed: advPaid.creditUsed || undefined } : {}),
                        ...contact, ...(groupId ? { groupId } : {}),
                        ...(payNow ? { paidVia: payNow === 'cash' ? 'ক্যাশ (চেম্বার)' : 'bKash (চেম্বার)' } : {}), ...(via === 'walkin' ? { remindedAt: now() } : {}),
                    };
                    pool = [...pool, appt];
                    appts.push(appt);
                }
                setState((x) => ({
                    ...x,
                    // "পরিবারে রাখুন": new people, AND people already on the booker's phone (made earlier at a desk) join the family
                    patients: [
                        ...x.patients.map((p) => {
                            if (bType !== 'patient' || p.id !== byWho) return p;
                            const add = [...newPts.filter((n) => n.guardian === p.id).map((n) => n.id), ...list.filter((y) => y.keep && y.patientId && y.patientId !== p.id).map((y) => y.patientId)].filter((id) => !(p.family || []).includes(id));
                            return add.length ? { ...p, family: [...(p.family || []), ...add] } : p;
                        }),
                        ...newPts,
                    ],
                    appointments: [...x.appointments, ...appts],
                    pc_doctorFees: payNow ? [...appts.map((a) => ({ id: nextId('DF'), at: now(), apptId: a.id, doctorId, patientId: a.patientId, docFee: fee, fee, careFee: 0, method: payNow, settle: 'chamber', by })), ...(x.pc_doctorFees || [])] : x.pc_doctorFees,
                }));
                const nameOf = (a) => newPts.find((p) => p.id === a.patientId)?.name || patientOf(s, a.patientId)?.name || 'রোগী';
                // Desk booking for someone on the app → it shows up in their app by itself + a free notification.
                const reach = via === 'app' ? 'app' : tell(appts[0], `${d.name} (${ch.name}): ${serialsOf(appts)}${appts.length > 1 || appts[0].patientId !== contact.contactId ? ` — ${appts.map(nameOf).join(', ')}` : ''}, ${whenTextBn(at)} থেকে।`, 'chamber_booked');
                if (via !== 'app')
                    notify(
                        `সিরিয়াল ${andList(appts.map((a) => bn(a.serial)))} — ${appts.map(nameOf).join(', ')}${reach === 'app' ? ' · অ্যাপে জানানো হলো' : via === 'phone' ? ' · ফোনেই নম্বর বলে দিন' : ''}${payNow ? ` · ফি ৳${fee * appts.length} নেওয়া` : ''}`,
                        'success',
                    );
                return { id: appts[0].id, ids: appts.map((a) => a.id), serial: appts[0].serial, serials: appts.map((a) => a.serial), at };
            },

            /** The pharmacy's deal with a chamber doctor. */
            ch_setDeal: (chamberId, deal) => {
                setState((s) => ({ ...s, ch_deals: { ...(s.ch_deals || {}), [chamberId]: { ...deal, at: now() } } }));
                notify('চুক্তি সেভ হয়েছে — আজকের হিসাব নতুন নিয়মে', 'success');
            },

            /** Day-end: give the doctor the money (or note what the doctor owes) + SMS summary to the doctor. */
            ch_settle: (doctorId, chamberId, { method = 'cash', by } = {}) => {
                const s = getState();
                const d = doctorOf(s, doctorId);
                const ch = d?.chambers.find((c) => c.id === chamberId);
                const m = chamberMoney(s, d, ch);
                if (m.settled) return;
                // money with commas in the SMS too (৳১,০০০) — same format as every screen
                const text = `${ch.name} — আজকের হিসাব: ${bn(m.seen)} জন দেখেছেন · কাউন্টারে ফি ${taka(m.collected)}${m.appPaid ? ` · অ্যাপে আগে দেওয়া ${bn(m.appPaid)} জন (প্ল্যাটফর্ম দেবে)` : ''} · দোকানের অংশ ${taka(m.keep)} (${DEAL_BN[m.deal.kind]}) · ${m.toDoctor >= 0 ? `আপনাকে দেওয়া হলো ${taka(m.toDoctor)} (${method === 'cash' ? 'ক্যাশ' : 'bKash'})` : `আপনি দোকানকে দেবেন ${taka(-m.toDoctor)}`}। ধন্যবাদ।`;
                const row = { id: nextId('CS'), chamberId, doctorId, date: dayKey(), seen: m.seen, collected: m.collected, appPaid: m.appPaid, keep: m.keep, toDoctor: m.toDoctor, method, at: now(), by, sms: text };
                setState((x) => ({ ...x, ch_settlements: [row, ...(x.ch_settlements || [])] }));
                sms(d.name, d.phone, text, row.id, 'chamber_settle');
                notify(m.toDoctor >= 0 ? `হিসাব মিটেছে — ডাক্তারকে ৳${m.toDoctor} দিন · SMS গেছে` : `ডাক্তার দোকানকে দেবেন ৳${-m.toDoctor} · SMS গেছে`, 'success');
            },

            /**
             * A doctor who sits in this shop but is NOT on the app: the pharmacy keeps a simple record (name, phone, days,
             * time, fee, serial limit) and runs the serial + money; the doctor gets SMS (serial count, day-end summary) and an
             * invite. Not listed to patients/other shops (offApp, unverified) until the doctor joins.
             */
            ch_addLocalDoctor: ({ name, phone, specialty, days, start, end, fee, maxPerDay, pharmacyId, pharmacyName }) => {
                const id = nextId('LD');
                const chId = nextId('LC');
                const weekly = Object.fromEntries(days.map((k) => [k, [`${start}-${end}`]]));
                const doc = {
                    id, name: name.startsWith('Dr') ? name : `Dr. ${name}`, phone, type: 'physician', degrees: '', specialty: specialty || 'Medicine', verified: false, offApp: true, addedBy: pharmacyId,
                    languages: ['বাংলা'], experience: 0, rating: 0, reviews: 0, weekly: {}, slotMin: 10, maxPerDay, fees: { chamber: fee }, bookAheadDays: 7, minLeadMin: 0,
                    chambers: [{ id: chId, name: `${pharmacyName} চেম্বার`, address: '', pharmacyId, mode: 'serial', maxPerDay, weekly, days: '', time: `${start}–${end}` }],
                };
                setState((s) => ({ ...s, doctors: [...s.doctors, doc] }));
                sms(doc.name, phone, `${pharmacyName}: আপনার চেম্বারের সিরিয়াল এখন আমরা NKPharmix-এ রাখছি। রোগী কতজন, কে কখন আসবে আর দিনের হিসাব SMS-এ পাবেন। নিজে দেখতে চাইলে: care.app/join`, id, 'doctor_invite');
                notify(`${doc.name} যোগ হয়েছেন — সিরিয়াল আর হিসাব আপনি চালাবেন, ডাক্তার SMS পাবেন`, 'success');
                return { id, chId };
            },
        };
        return api;
    },
};
