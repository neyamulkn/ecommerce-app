// The patient app's bell — one list for the whole family, built from live state (real build: app_notifications + FCM).
//   now    — things to do right now; they leave by themselves once done (dose due, order to confirm, Rx access asked …)
//   offers — a question with two buttons ("আপনার নম্বরে নতুন: Rahima — পরিবারে রাখবেন?")
//   news   — what happened (serial booked by the desk, "রওনা দিন", doctor late, missed, new prescription, lab ready);
//            read / unread by `pat_notesSeenAt` (closing the bell = read), kept 7 days, newest first.
// Real-life rules: a family member's item says whose it is; one booking → its latest serial news only (no pile of 5
// "serial" rows); every row opens the page where it is handled; nothing here costs an SMS.

import { statusLabel } from '../../ui/kit';
import { digits, fmtTime, lx } from '../../lib/format';
import { peopleOnPhone } from '../../lib/contact';
import { asksOnPhone } from '../../lib/requestArrive';
import { ME, dosesFor, medLabel } from './common';

const WEEK = 7 * 864e5;
// a function, so the tags follow the language switch
const CHAMBER_KIND = () => ({ chamber_booked: lx('সিরিয়াল', 'Serial'), chamber_eta: lx('রওনা দিন', 'Start now'), chamber_late: lx('ডাক্তার দেরিতে', 'Doctor late'), chamber_missed: lx('আসেননি', 'Missed'), chamber_noshow: lx('অগ্রিম', 'Advance'), chamber_requeue: lx('আবার লাইনে', 'Back in line'), chamber_off: lx('ডাক্তার বসবেন না', 'Doctor not sitting'), care_reminder: lx('মনে করিয়ে দিচ্ছি', 'Reminder'), followup: lx('ফলো-আপ', 'Follow-up'), packet: lx('মাসিক প্যাকেট', 'Monthly packet'), journey_invite: lx('চলমান চিকিৎসা', 'Ongoing treatment'), journey_checkin: lx('ডাক্তার জানতে চান', 'Doctor asks'), journey_update: lx('চলমান চিকিৎসা', 'Ongoing treatment'), journey_reply: lx('ডাক্তারের উত্তর', 'Doctor’s reply') });

export function patientFeed(st, { me, members, ids, doseList }) {
    const nameOf = (id) => (id === ME ? '' : members.find((m) => m.id === id)?.name || (st.patients || []).find((p) => p.id === id)?.name || '');
    const who = (id) => (nameOf(id) ? `${nameOf(id)}: ` : '');
    // never opened yet → only the last day counts as new (a fresh install is not "15 new")
    const seenAt = st.pat_notesSeenAt ? new Date(st.pat_notesSeenAt).getTime() : Date.now() - 864e5;

    /* ---- now ---- */
    const dueNow = members.flatMap((m) =>
        dosesFor(doseList, m.id, new Date(), st.pat_doseLog, st.pat_timePrefs)
            .filter((d) => !d.log || d.log.status === 'snoozed')
            .filter((d) => {
                const [h, mi] = d.time.split(':').map(Number);
                const t = new Date();
                t.setHours(h, mi, 0, 0);
                return t <= new Date();
            })
            .map((d) => ({ ...d, member: m })),
    );
    const now = [
        ...(st.pat_accessRequests || []).filter((r) => r.status === 'pending').map((r) => ({ id: r.id, text: lx(`${(st.networkPharmacies || []).find((p) => p.id === r.pharmacyId)?.name} আপনার Rx দেখতে চায়`, `${(st.networkPharmacies || []).find((p) => p.id === r.pharmacyId)?.name} wants to see your Rx`), to: '/patient/rx?tab=access', tone: 'amber' })),
        ...(st.orders || []).filter((o) => o.patientId === ME && o.status === 'quote').map((o) => ({ id: `q-${o.id}`, text: lx(`ফার্মেসি আপনার Rx-ছবি থেকে কার্ট পাঠিয়েছে (${o.id}) — কনফার্ম করুন`, `The pharmacy sent a cart from your Rx photo (${o.id}) — please confirm`), to: '/patient/orders', tone: 'amber' })),
        // the shop's শর্ট লিস্ট on my phone: came in → kept for me (free notice, no SMS — lib/requestArrive)
        ...asksOnPhone(st, me?.phone)
            .filter((r) => ['kept', 'arrived'].includes(r.stage))
            .map((r) => ({
                id: `ask-${r.id}`,
                text: r.stage === 'kept' ? lx(`আপনার চাওয়া ${r.name} এসেছে — দোকানে রাখা আছে, এসে নিয়ে যান`, `${r.name} you asked for has come — kept at the shop, come and collect`) : lx(`আপনার চাওয়া ${r.name} এসেছে`, `${r.name} you asked for has come`),
                to: '/patient/waiting',
                tone: 'green',
            })),
        ...(st.pat_waitlist || []).filter((w) => !w.requestId && w.status === 'available').map((w) => ({ id: w.id, text: lx(`${st.medicineById(w.medicineId)?.brand} স্টকে এসেছে — রিজার্ভ করুন`, `${st.medicineById(w.medicineId)?.brand} is in stock — reserve it`), to: '/patient/waiting', tone: 'green' })),
        ...dueNow.slice(0, 4).map((d) => ({ id: d.key, text: `${who(d.member.id)}${medLabel(d.item, st.medicineById)} — ${lx(`${fmtTime(d.time)}-এর ডোজ বাকি`, `${fmtTime(d.time)} dose not taken yet`)}`, to: '/patient', tone: 'brand' })),
        ...(st.orders || []).filter((o) => o.patientId === ME && ['accepted', 'preparing', 'out', 'ready'].includes(o.status)).map((o) => ({ id: o.id, text: `${lx('অর্ডার', 'Order')} ${o.id} — ${statusLabel(o.status, st.lang)}`, to: '/patient/orders', tone: 'blue' })),
    ];

    /* ---- offers: people a desk booked on MY phone who are not in my family yet ---- */
    const skip = st.pat_famSkip || [];
    const offers = peopleOnPhone(st, me?.phone)
        .filter((p) => p.id !== ME && !(me?.family || []).includes(p.id) && !skip.includes(p.id) && !p.app)
        .map((p) => ({ id: `fam-${p.id}`, pid: p.id, text: lx(`আপনার নম্বরে নতুন: ${p.name}${p.age ? ` (${digits(p.age, 'bn')} বছর)` : ''} — পরিবারে রাখবেন? পরের বার এক চাপে সিরিয়াল / ওষুধ।`, `New on your number: ${p.name}${p.age ? ` (${digits(p.age)} years)` : ''} — keep in family? Next time serial / medicine in one tap.`) }));

    /* ---- news ---- */
    const appts = st.appointments || [];
    const fresh = (iso) => iso && Date.now() - new Date(iso).getTime() < WEEK;
    // one booking → only its latest serial news (the old ones are history, not a pile of rows)
    const latestByAppt = new Map();
    for (const n of st.ch_pushes || []) {
        if (!(n.patientId === ME || ids.includes(n.forPatientId)) || !fresh(n.at)) continue;
        const k = n.apptId || n.id;
        if (!latestByAppt.has(k) || new Date(n.at) > new Date(latestByAppt.get(k).at)) latestByAppt.set(k, n);
    }
    // a group booking sends one message for everyone — show it once, not once per serial
    const seenText = new Set();
    const serialNews = [...latestByAppt.values()]
        .filter((n) => (seenText.has(n.text) ? false : seenText.add(n.text)))
        .map((n) => {
            const a = appts.find((x) => x.id === n.apptId);
            const today = a && new Date(a.at).toDateString() === new Date().toDateString();
            const single = !/আপনাদের/.test(n.text) && n.forPatientId && n.forPatientId !== ME;
            // follow-up question → Home (the check-in is there); today's chamber visit → its live page; else my bookings
            const to = n.kind === 'followup' || n.kind === 'packet' ? '/patient' : today && a.chamberId && a.status !== 'done' ? `/q/${a.chamberId}?s=${a.serial}` : '/patient/doctors?tab=appts';
            // the text already says whose it is (follow-up "Ayaan: …", packet "Abul Kashem-এর …") — no second name
            const already = (n.kind === 'followup' && /^\S+: /.test(n.text)) || n.kind === 'packet';
            return { id: n.id, at: n.at, tag: CHAMBER_KIND()[n.kind] || lx('চেম্বার', 'Chamber'), text: `${single && !already ? who(n.forPatientId) : ''}${n.text}`, to };
        });
    const rxNews = (st.prescriptions || [])
        .filter((r) => ids.includes(r.patientId) && r.doctorId && fresh(r.issuedAt) && r.status !== 'cancelled')
        .map((r) => ({ id: `rx-${r.id}`, at: r.issuedAt, tag: lx('প্রেসক্রিপশন', 'Prescription'), text: `${who(r.patientId)}${lx(`নতুন প্রেসক্রিপশন — ${(st.doctors || []).find((d) => d.id === r.doctorId)?.name || 'ডাক্তার'}। ওষুধের সময় রিমাইন্ডারে উঠেছে।`, `New prescription — ${(st.doctors || []).find((d) => d.id === r.doctorId)?.name || 'Doctor'}. Medicine times are added to reminders.`)}`, to: '/patient/rx' }));
    // Lab: every step is news in the app (free) — who comes for the sample, sample taken, report ready (→ records).
    const labStep = (b, x) =>
        x.s === 'assigned'
            ? b.home
                ? `${who(b.patientId)}${lx(`ল্যাব বুকিং নেওয়া হয়েছে — নমুনা নিতে আসবেন ${b.techName || 'ল্যাবের লোক'}`, `Lab booking taken — ${b.techName || 'the lab person'} will come for the sample`)}${b.techPhone ? ` (${b.techPhone})` : ''}, ${b.slot || ''}`
                : `${who(b.patientId)}${lx(`ল্যাব বুকিং নেওয়া হয়েছে — ${b.slot || 'সময়মতো'} সেন্টারে আসুন`, `Lab booking taken — come to the centre ${b.slot || 'on time'}`)}`
            : x.s === 'collected'
              ? `${who(b.patientId)}${lx('নমুনা নেওয়া হয়েছে — রিপোর্ট এলে জানাব', 'Sample taken — we will tell you when the report comes')}`
              : x.s === 'ready'
                ? `${who(b.patientId)}${lx(`ল্যাব রিপোর্ট রেডি (${b.id}) — হেলথ রেকর্ডে দেখুন`, `Lab report ready (${b.id}) — see it in health records`)}`
                : null;
    const labNews = (st.pat_labBookings || [])
        .filter((b) => ids.includes(b.patientId))
        .flatMap((b) => {
            const steps = b.log?.length ? b.log : b.status === 'ready' && b.readyAt ? [{ s: 'ready', at: b.readyAt }] : [];
            const last = steps.filter((x) => labStep(b, x) && fresh(x.at)).pop(); // one line per booking — its latest step
            return last ? [{ id: `lab-${b.id}-${last.s}`, at: last.at, tag: lx('ল্যাব', 'Lab'), text: labStep(b, last), to: last.s === 'ready' ? '/patient/records' : '/patient/lab' }] : [];
        });
    const news = [...serialNews, ...rxNews, ...labNews].sort((x, y) => new Date(y.at) - new Date(x.at)).map((n) => ({ ...n, unread: new Date(n.at).getTime() > seenAt }));

    const count = now.length + offers.length + news.filter((n) => n.unread).length;
    return { now, offers, news, count };
}
