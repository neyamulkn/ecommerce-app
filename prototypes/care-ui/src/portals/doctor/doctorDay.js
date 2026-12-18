// ডাক্তারের "আজ" — from data the app already has (ui/DayPage.jsx). Nothing typed here.
//   coming: which chamber(s) that day (weekly hours), booked patients by chamber / video, follow-ups due.
//   done:   patients seen, prescriptions written, video consults, follow-up replies, money paid out.
// Real build: GET /doctor/day?date= (docs/backend/changes-2026-11-16.md §17).

import { Stethoscope, Video, BellRing, FileText, Wallet, Users, MapPin } from 'lucide-react';
import { taka, digits, lx } from '../../lib/format';
import { bnClock, keyOfAt } from '../../ui/DayPage';
import { D } from './lib';
import { isOnline } from '../../lib/booking';

const n = (v) => digits(v);
const on = (at, key) => keyOfAt(at) === key;
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const nameOf = (st, id) => (st.patients || []).find((p) => p.id === id)?.name || lx('রোগী', 'Patient');
const names = (st, list) => {
    const all = [...new Set(list.map((a) => nameOf(st, a.patientId)))];
    return all.slice(0, 4).join(', ') + (all.length > 4 ? ` +${n(all.length - 4)}` : '');
};

export function doctorComing(st, me, key) {
    const rows = [];
    const wd = WD[new Date(`${key}T12:00:00`).getDay()];
    const appts = (st.appointments || []).filter((a) => a.doctorId === me.id && on(a.at, key) && !['done', 'cancelled', 'skipped', 'missed'].includes(a.status));
    // each chamber that sits that day (weekly hours), with how many are booked
    for (const ch of me.chambers || []) {
        const slots = ch.weekly?.[wd];
        if (!slots?.length || isOnline(ch)) continue;
        const booked = appts.filter((a) => a.chamberId === ch.id);
        rows.push({ id: `ch-${ch.id}`, icon: MapPin, text: `${ch.name} — ${slots.map(bnClock).join(', ')}`, sub: booked.length ? lx(`${n(booked.length)} জন সিরিয়ালে: ${names(st, booked)}`, `${n(booked.length)} booked: ${names(st, booked)}`) : lx('এখনো কেউ সিরিয়াল নেয়নি', 'No bookings yet'), to: `${D}/queue` });
    }
    const video = appts.filter((a) => a.mode === 'video' || a.mode === 'review');
    if (video.length) rows.push({ id: 'video', icon: Video, text: lx(`${n(video.length)}টা অনলাইন কল / কেস রিভিউ`, `${n(video.length)} online calls / case reviews`), sub: names(st, video), to: `${D}/consult` });
    const fu = (st.followups || []).filter((f) => f.doctorId === me.id && f.due === key && f.status === 'scheduled');
    if (fu.length) rows.push({ id: 'fu', icon: BellRing, text: lx(`${n(fu.length)} জনের ফলো-আপের দিন`, `${n(fu.length)} follow-ups due`), sub: lx(`রোগীরা নিজে SMS পাবেন${fu.some((f) => f.priority === 'red') ? ' · লাল চিহ্ন আগে দেখুন' : ''}`, `Patients get an SMS themselves${fu.some((f) => f.priority === 'red') ? ' · see red marks first' : ''}`), to: `${D}/followups`, tone: fu.some((f) => f.priority === 'red') ? 'red' : undefined });
    return rows;
}

export function doctorDone(st, me, key) {
    const rows = [];
    const seen = (st.appointments || []).filter((a) => a.doctorId === me.id && on(a.at, key) && a.status === 'done');
    if (seen.length) rows.push({ id: 'seen', icon: Users, text: lx(`${n(seen.length)} জন রোগী দেখেছেন`, `Saw ${n(seen.length)} patients`), sub: names(st, seen), to: `${D}/patients` });
    const rx = (st.prescriptions || []).filter((r) => r.doctorId === me.id && on(r.issuedAt, key) && r.status !== 'draft');
    if (rx.length) rows.push({ id: 'rx', icon: FileText, text: lx(`${n(rx.length)}টা প্রেসক্রিপশন লিখেছেন`, `Wrote ${n(rx.length)} prescriptions`), sub: names(st, rx), to: `${D}/rx` });
    const calls = (st.doc_consults || []).filter((c) => c.doctorId === me.id && on(c.at, key));
    if (calls.length) rows.push({ id: 'calls', icon: Stethoscope, text: lx(`${n(calls.length)}টা অনলাইন পরামর্শ · ফি ${taka(calls.reduce((a, c) => a + (c.fee || 0), 0))}`, `${n(calls.length)} online consults · fee ${taka(calls.reduce((a, c) => a + (c.fee || 0), 0))}`), sub: lx('ভিডিও / কেস রিভিউ', 'Video / case review'), to: `${D}/earnings` });
    const replies = (st.followups || []).filter((f) => f.doctorId === me.id && f.status === 'answered' && on(f.answeredAt || f.smsAt, key));
    if (replies.length) rows.push({ id: 'fu', icon: BellRing, text: lx(`${n(replies.length)} জন ফলো-আপের উত্তর দিয়েছেন`, `${n(replies.length)} answered their follow-up`), sub: names(st, replies), to: `${D}/followups` });
    const pay = (st.doc_payouts || []).filter((p) => p.doctorId === me.id && on(p.at, key));
    if (pay.length) rows.push({ id: 'pay', icon: Wallet, text: lx(`টাকা তোলা · ${taka(pay.reduce((a, p) => a + p.amount, 0))}`, `Withdrawn · ${taka(pay.reduce((a, p) => a + p.amount, 0))}`), sub: pay.map((p) => p.method).join(', '), to: `${D}/earnings` });
    return rows;
}
