// Background automation (mounted once in main.jsx) — the "backend" jobs of the demo. Users never press anything:
//   • online booking nobody joined within N minutes (Admin → ফি ও প্ল্যান) → cancelled + full refund, one short line to the user;
//   • refund credit expiring in 7 days → SMS reminder (once);
//   • partner with an overdue booking balance → bookings already fall back to "আগে টাকা" (bookingTerms); a polite SMS (once a week);
//   • doctor who missed consults ≥ threshold in 30 days → an admin warning row (once a month);
//   • pharmacy free bookings refill themselves each month (quotaOf reads the month — nothing to run);
//   • booking reminder SMS to the patient — online 1 hour before, chamber 2 hours before (serial + "bring old papers"), once;
//   • expired batches → quarantine (reason Expired) so they can never be sold or counted as stock;
//   • follow-up day → one SMS "কেমন আছেন? ১ ভালো / ২ আগের মতো / ৩ খারাপ" (unless the doctor chose to call themself);
//   • মাসিক প্যাকেট → SMS 3 days before the day (once a month), answered with 1 / 2 or in the patient app.
//   • রিফিল (owner 2026-11-18): a patient who said হ্যাঁ at the counter — 3 days before their medicine runs out the
//     app tells them (free, always); no app → one SMS only if the shop turned on "নিজে থেকে SMS" (Settings → POS),
//     else it waits in the refill list for "জানান". Once per run-out; "এখনো আছে" / STOP / বন্ধ stops it.
//   • দিনশেষ: drawer still open from an earlier day → that day closes by itself ("গোনা হয়নি") and today opens with its cash;
//     staffed shop → owner told; owner's night summary SMS at closing time every day (portals/pharmacy/dayCloseCalc.js).
//   • চেম্বারের অগ্রিম (owner 2026-11-19): a serial marked "আসেননি" and its day is over → the advance goes to the doctor,
//     one free app notice to the patient (ch_keepMissedAdvance). Same day late = still counts in the fee.
//   • চলমান চিকিৎসা (2026-11-19): check-in day came → the disease-wise questions go by themselves (app free; SMS only when
//     the doctor allows), a journey past its end date closes (cj_autoRun, lib/journey.js).
//   (The Rx itself → one SMS with code + "সকাল-রাত, খাবারের পরে, ৫ দিন" per medicine — doc_afterIssue.)
// Everything it does is written to adm_autoLog (Admin → ফি ও প্ল্যান → অটোমেশন).

import { useEffect, useRef } from 'react';
import { useStore } from '../mock/store';
import { doctorNoShows, noShowWarnOf, partnerAccount, partnerName } from '../mock/slices/doctor';
import { creditLive } from '../mock/slices/patient';
import { bnD, refundRules, tk } from '../mock/slices/fees';
import { whenText, whenTextBn } from '../lib/booking';
import { packetsToRemind } from '../mock/slices/pharmacyPacket';
import { appAccountByPhone, shopAppByPhone, appHolderOf } from '../lib/contact';
import { refillNoticesDue } from '../lib/medCourse';
import { careAutoDue, careOrder, receiptAsk } from '../lib/carePlan';
import { closeAt, countRequiredOf, shiftNumbers, autoCloseSummary, ownerSummaryText, dayStartOf } from '../portals/pharmacy/dayCloseCalc';
import { localDay } from '../lib/format';

const DAY = 864e5;
const done = new Set(); // StrictMode runs effects twice before state updates land — never act twice on the same item

/** What the automation would do right now (also listed on the admin page). */
export function findAutomation(s, now = Date.now()) {
    const min = Number(refundRules(s).autoCancelMin) || 15;
    const cancel = (s.appointments || []).filter(
        (a) => a.autoCancel && a.paid && ['confirmed', 'waiting'].includes(a.status) && !['chamber', 'review'].includes(a.mode) && new Date(a.at).getTime() + min * 60000 < now && !(s.doc_visits || []).some((v) => v.apptId === a.id),
    );
    const credits = (s.pat_credits || []).filter((c) => creditLive(c) && !c.remindedAt && c.expiresAt && new Date(c.expiresAt).getTime() - now <= 7 * DAY);
    const partners = (s.doc_partners || [])
        .map((p) => ({ p, acc: partnerAccount(s, p.doctorId, p.partnerId) }))
        .filter(({ p, acc }) => acc.overdue.amount > 0 && (!p.prepayNoticeAt || now - new Date(p.prepayNoticeAt).getTime() > 7 * DAY));
    const warn = noShowWarnOf(s);
    const doctors = (s.doctors || []).map((d) => ({ d, n: doctorNoShows(s, d.id).length })).filter(({ d, n }) => n >= warn && (!s.adm_noShowWarned?.[d.id] || now - new Date(s.adm_noShowWarned[d.id]).getTime() > 30 * DAY));
    // Reminder SMS: online 1 hour before, chamber 2 hours before (time to travel) — once per booking, written reviews none.
    const reminders = (s.appointments || []).filter((a) => {
        if (a.remindedAt || a.leaveHit || a.mode === 'review' || !['confirmed', 'waiting'].includes(a.status)) return false;
        const left = new Date(a.at).getTime() - now;
        // > 15 min: an "এখনই" booking (10 min away) was just made — no point reminding.
        return left > 15 * 60000 && left <= (a.mode === 'chamber' ? 120 : 60) * 60000;
    });
    // Follow-up day: "কেমন আছেন? ১/২/৩" by SMS (works without the app) — not when the doctor chose to call themself.
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const followups = (s.followups || []).filter((f) => f.status === 'scheduled' && !f.smsAt && f.method !== 'doctor' && f.due && f.due <= todayKey && f.due >= localDay(new Date(now - 3 * DAY)));
    return { cancel, credits, partners, doctors, reminders, followups, min };
}

/** The one reminder line a patient gets — plain words, what to do, nothing to open. */
export function reminderText(s, a) {
    const d = (s.doctors || []).find((x) => x.id === a.doctorId);
    const ch = d?.chambers.find((c) => c.id === a.chamberId);
    const shop = (s.networkPharmacies || []).find((p) => p.id === a.bookedBy)?.name;
    const at = whenTextBn(a.at);
    if (a.mode === 'chamber') return `মনে করিয়ে দিচ্ছি: ${at} থেকে ${ch?.name || 'চেম্বারে'} ${d?.name || 'ডাক্তার'} বসবেন। আপনার সিরিয়াল ${bnD(a.serial || 1)}। একটু আগে আসুন, আগের প্রেসক্রিপশন/রিপোর্ট সাথে আনুন।`;
    if (a.join === 'shop') return `মনে করিয়ে দিচ্ছি: ${at}-এ ${d?.name || 'ডাক্তার'}-এর সাথে ${a.mode === 'audio' ? 'কল' : 'ভিডিও কল'}। ${shop ? `${shop}-তে` : 'ফার্মেসিতে'} ১০ মিনিট আগে চলে আসুন।`;
    return `মনে করিয়ে দিচ্ছি: ${at}-এ ${d?.name || 'ডাক্তার'}-এর সাথে ${a.mode === 'audio' ? 'অডিও কল' : 'ভিডিও কল'}। সময় হলে এই লিংক চাপুন: care.app/v/${a.id} — নেট চালু রাখুন।`;
}

/** Do it. `st` = the store value (state + actions). Returns how many items were handled. */
export function runAutomation(st) {
    const { cancel, credits, partners, doctors, reminders, followups, min } = findAutomation(st);
    const key = (k) => (done.has(k) ? false : (done.add(k), true));
    const fu = followups.filter((f) => key(`fu:${f.id}`));
    fu.forEach((f) => {
        st.doc_followupSms?.(f.id);
        st.fee_logAuto('remind', `${(st.patients || []).find((p) => p.id === f.patientId)?.name || 'রোগী'}-কে ফলো-আপের SMS: “কেমন আছেন? ১/২/৩”`);
    });
    const rm = reminders.filter((a) => key(`rm:${a.id}`));
    rm.forEach((a) => {
        const p = (st.patients || []).find((x) => x.id === a.patientId);
        const text = reminderText(st, a);
        // SMS cost rule: on the app → free notification (to whoever booked); off the app → SMS only for an online call
        // (it carries the join link) — a chamber serial was told on the call / is on the doctor's page.
        const how = st.ch_notify ? st.ch_notify(a.id, text, 'care_reminder', { important: a.mode !== 'chamber' }) : 'none';
        if (how !== 'none') st.fee_logAuto('remind', `${p?.name || 'রোগী'}-কে ${how === 'app' ? 'অ্যাপে' : 'SMS'}: “${text}”`);
    });
    const c = cancel.filter((a) => key(`ap:${a.id}`));
    const cr = credits.filter((x) => key(`cr:${x.id}`));
    const pa = partners.filter(({ p }) => key(`pa:${p.id}:${p.prepayNoticeAt || ''}`));
    const dr = doctors.filter(({ d }) => key(`dr:${d.id}:${st.adm_noShowWarned?.[d.id] || ''}`));
    c.forEach((a) => {
        st.doc_noShow(a.id, 'auto', { refundTo: 'source' });
        st.fee_logAuto('cancel', `${a.id} — ${bnD(min)} মিনিটে কেউ যোগ দেননি → বাতিল, পুরো টাকা ফেরত`);
    });
    cr.forEach((x) => {
        const who = (st.patients || []).find((p) => p.id === x.patientId)?.name || 'রোগী';
        st.fee_logAuto('credit', `${who}-কে SMS: “আপনার ${tk(x.amount)} ক্রেডিটের মেয়াদ শেষ হবে ${new Date(x.expiresAt).toLocaleDateString('bn-BD')} — যেকোনো ডাক্তারের বুকিংয়ে ব্যবহার করুন।”`);
    });
    pa.forEach(({ p, acc }) => {
        const doc = (st.doctors || []).find((d) => d.id === p.doctorId)?.name || 'ডাক্তার';
        st.fee_logAuto('overdue', `${partnerName(st, p.partnerId)}-কে SMS: “আসসালামু আলাইকুম, ${doc}-এর ${tk(acc.overdue.amount)} বাকি ${bnD(acc.overdue.days)} দিন দেরি। শোধ না হওয়া পর্যন্ত নতুন বুকিং আগে টাকায় হবে। ধন্যবাদ।”`);
    });
    dr.forEach(({ d, n }) => st.fee_logAuto('noshow', `সতর্কতা: ${d.name} ৩০ দিনে ${bnD(n)} বার কনসাল্টে যোগ দেননি — রিপোর্টে দেখুন`));
    // মাসিক প্যাকেট: 3 days before the day → "ঠিক থাকলে 1, এ মাসে না লাগলে 2" SMS (once per month per packet).
    const pk = packetsToRemind(st).filter((p) => key(`pk:${p.id}:${new Date().toISOString().slice(0, 7)}`));
    if (pk.length) {
        st.pk_autoRemind?.();
        pk.forEach((p) => st.fee_logAuto?.('remind', `${p.forName || p.name}-এর মাসিক প্যাকেটের খবর গেছে — ${shopAppByPhone(st, p.phone) ? 'অ্যাপে' : `SMS (${p.phone})`}`));
    }
    // রিফিল — app notice by itself (free); SMS only when the shop allows (it costs the shop's SMS balance).
    if (st.sales_refillNotified && st.prescriptions) {
        const shopName = st.stk_settings?.profile?.name || 'Shifa Pharmacy';
        const due = refillNoticesDue(st, { shopName, appOf: (r, p) => (r.src === 'counter' ? shopAppByPhone(st, r.phone) : appHolderOf(st, r.patientId)) }).filter((x) => key(`rf:${x.r.key}:${x.r.runOut ? new Date(x.r.runOut).toDateString() : ''}`));
        const autoSms = !!st.stk_settings?.pos?.refillAutoSms;
        const told = [];
        due.forEach((x) => {
            if (x.app) told.push({ key: x.r.key, refillId: x.r.refillWith?.id, to: x.app.name, via: 'app', text: x.text });
            else if (autoSms && x.phone.length === 11 && st.sales_sendSms) {
                st.sales_sendSms({ to: x.who, phone: x.phone, kind: 'refill', text: x.text, ref: x.r.key }, { silent: true });
                told.push({ key: x.r.key, refillId: x.r.refillWith?.id, to: x.who, via: 'sms', text: x.text });
            }
        });
        if (told.length) {
            st.sales_refillNotified(told);
            const app = told.filter((x) => x.via === 'app').length;
            st.fee_logAuto?.('refill', `রিফিলের খবর গেছে — ${bnD(told.length)} জন (অ্যাপে ${bnD(app)}, SMS ${bnD(told.length - app)})`);
        }
    }
    // off-app shop's order, 3 days after it agreed and nobody answered "পৌঁছেছে?" → taken as received (can be changed)
    if (st.ord_markReceived) (st.orders || []).filter((o) => receiptAsk(o) === 'assume' && key(`rc:${o.id}`)).forEach((o) => st.ord_markReceived(o.id, 'assumed'));
    // ওষুধ কেনার ব্যবস্থা "নিজে থেকে" — running out, nothing on its way, no new prescription since → order by itself
    if (st.placeOrder && st.pat_carePlans) {
        careAutoDue(st)
            .filter((x) => key(`ca:${x.patientId}:${x.rows.map((r) => r.key).join(',')}:${new Date().toDateString()}`))
            .forEach(({ patientId, plan, rows }) => {
                const p = (st.patients || []).find((x) => x.id === patientId);
                st.pat_setCarePlan(patientId, { lastOrderAt: new Date().toISOString() }, { quiet: true });
                const id = st.placeOrder(careOrder(st, patientId, plan, rows, { by: 'auto', me: p?.guardian || patientId }));
                st.fee_logAuto?.('remind', `${p?.name || 'রোগী'}-এর ওষুধ নিজে থেকে অর্ডার গেছে (${id})`);
            });
    }
    // চলমান চিকিৎসা — the app asks by itself when the day comes (once per check-in)
    if (st.cj_autoRun && key(`cj:${new Date().toDateString()}:${new Date().getHours()}`)) {
        const n = st.cj_autoRun();
        if (n) st.fee_logAuto?.('remind', `চলমান চিকিৎসা — ${bnD(n)} জনের কাছে নিয়মিত খোঁজ গেছে`);
    }
    // চেম্বারের অগ্রিম — no-show after the day is over → the doctor keeps it (once per serial, free app notice)
    if (st.ch_keepMissedAdvance && key(`nsa:${new Date().toDateString()}:${(st.appointments || []).filter((a) => a.status === 'missed' && a.advance > 0 && !a.advanceKept).length}`)) {
        const n = st.ch_keepMissedAdvance();
        if (n) st.fee_logAuto?.('advance', `সিরিয়ালে আসেননি — ${bnD(n)} জনের অগ্রিম ডাক্তারের কাছে গেছে (রোগীকে অ্যাপে জানানো)`);
    }
    // দিনশেষ — days never mix, selling is never blocked (pharmacy only; per outlet register in the real build).
    if (st.register && st.sales_closings && st.registerClose) {
        const reg = st.register;
        // the shop day, not the calendar: a closing time after midnight keeps the evening running (dayStartOf)
        const start = dayStartOf(st);
        const ownerPhone = st.stk_settings?.profile?.phone;
        const ownerName = st.stk_settings?.profile?.owner || 'মালিক';
        if (reg.status !== 'closed' && reg.openedAt && new Date(reg.openedAt) < start && key(`roll:${reg.openedAt}`)) {
            const day = new Date(reg.openedAt);
            // The old day ends at its last moment (late sales after closing time stay in that day); the new drawer
            // starts at today's 00:00 — never on the old date, or it would look "earlier day" again and roll every tick.
            const end = new Date(dayStartOf(st, day));
            end.setDate(end.getDate() + 1);
            end.setMilliseconds(end.getMilliseconds() - 1);
            const n = shiftNumbers(st, { ...reg, closedAt: end.toISOString() });
            st.registerClose(autoCloseSummary(st, n), { at: end.toISOString(), silent: true });
            st.registerOpen(Math.round(n.expected), 'অটো', { auto: true, silent: true, at: start.toISOString() });
            const dayText = day.toLocaleDateString('bn-BD', { day: 'numeric', month: 'long' });
            st.fee_logAuto?.('dayclose', `${dayText}-এর দিনশেষ হয়নি — নিজে থেকে বন্ধ (গোনা হয়নি), ড্রয়ারে থাকার কথা ${tk(n.expected)}`);
            // owner on the app → the bell says it ("দিনশেষ হয়নি"); SMS only when the owner asked (Settings → "রাতের সারাংশ SMS-এও পাঠান")
            if (countRequiredOf(st) && st.stk_settings?.pos?.ownerSms && ownerPhone && st.sales_sendSms) {
                const who = n.cashiers.map((c) => c.name).filter((x) => x !== '—').join(', ') || 'কাউন্টার';
                st.sales_sendSms({ to: ownerName, phone: ownerPhone, kind: 'owner_alert', text: `${dayText}: দিনশেষে ক্যাশ গোনা হয়নি (${who})। হিসাবে ড্রয়ারে থাকার কথা ${tk(n.expected)} — দিনশেষ পাতা থেকে গুনে মিলিয়ে নিন।` }, { silent: true });
            }
        }
        // Owner's night summary: at closing time, every day, closed or not — once a day.
        const now = new Date();
        const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        if (now >= closeAt(st) && st.sales_ownerSummaryOn !== todayKey && key(`sum:${todayKey}`)) {
            const closedToday = (st.sales_closings || []).find((c) => c.closedAt && new Date(c.closedAt).toDateString() === now.toDateString());
            // A counted close already sent its own detailed SMS (Day close page) — don't send a second one.
            if (!(closedToday && !closedToday.uncounted) && st.stk_settings?.pos?.ownerSms && ownerPhone && st.sales_sendSms) {
                const text = ownerSummaryText(st, shiftNumbers(st), { closed: !!closedToday, uncounted: !!closedToday?.uncounted });
                st.sales_sendSms({ to: ownerName, phone: ownerPhone, kind: 'owner_summary', text }, { silent: true });
                st.fee_logAuto?.('summary', `মালিকের রাতের সারাংশ গেছে: “${text}”`);
            }
            st.sales_markOwnerSummary?.(todayKey);
        }
    }
    // Expired batches → quarantine by themselves (checked every minute; acts only when something has expired).
    const expiredNow = (st.batches || []).some((b) => b.qty > 0 && b.expiry && new Date(b.expiry).getTime() < new Date().setHours(0, 0, 0, 0));
    if (expiredNow && key(`qx:${new Date().toDateString()}:${(st.batches || []).length}`)) {
        const n = st.stk_autoQuarantineExpired?.({ silent: !String(window.location.hash).startsWith('#/pharmacy') }) || 0;
        if (n) st.fee_logAuto?.('expiry', `মেয়াদ শেষ ${bnD(n)}টা ব্যাচ নিজে থেকে কোয়ারেন্টাইনে`);
    }
    if (cr.length || pa.length || dr.length || rm.length) st.fee_markAuto({ credits: cr.map((x) => x.id), partners: pa.map(({ p }) => p.id), doctors: dr.map(({ d }) => d.id), reminders: rm.map((a) => a.id) });
    return c.length + cr.length + pa.length + dr.length + rm.length + fu.length + pk.length;
}

export default function AutoRunner() {
    const st = useStore();
    const ref = useRef(st);
    ref.current = st;
    useEffect(() => {
        const tick = () => ref.current && runAutomation(ref.current); // store not ready (demo reset mid-tick) → wait for the next one
        const first = setTimeout(tick, 1500);
        const id = setInterval(tick, 60000);
        return () => (clearTimeout(first), clearInterval(id));
    }, []);
    return null;
}
