// Slice owned by: Agent S — attendance, shifts, salary, loyalty.
// Contract: seed() returns NEW state keys (prefix wf_); actions(api) returns functions.
// api = { setState, getState, notify, nextId, deductFefo }.
//
// State
//   wf_roster        { [staffId]: { outletId, week: [Sun..Sat] of 'morning'|'evening'|'off' } }   weekly shift pattern
//   wf_shiftOverride { 'staffId|YYYY-MM-DD': shift }          one-day changes (approved swaps, manager edits)
//   wf_attendance    [{ id, staffId, date, outletId, shift, in, out, late, status:'present'|'late'|'absent'|'leave', method:'pin'|'selfie'|'manager', note }]
//                    A scheduled past day with no row counts as absent.
//   wf_swaps         [{ id, at, staffId, date, withStaffId, reason, status:'pending'|'approved'|'rejected' }]
//   wf_salary        { [staffId]: { basic, allowance, method } }       monthly salary (৳)
//   wf_rules         { graceMin, latePenalty (3 late = ½ day), perDayBase: 30 }
//   wf_advances      [{ id, at, staffId, amount, recovered, method, note }]     advance = money out, not an expense
//   wf_salaryAdj     [{ id, at, staffId, month, kind:'bonus'|'deduction', amount, note }]
//   wf_payslips      [{ id, at, staffId, name, month, basic, allowance, bonus, absentDays, absentDeduct, lateDeduct, otherDeduct,
//                       earned, advance, net, method, account, expenseId, by }]
//   wf_loyalty       { perTaka, points, pointValue, minRedeem }        1 point per ৳100, 1 point = ৳1
//   wf_pointsOpening { [customerId]: points }                          points earned before this demo
//   wf_redemptions   [{ id, at, customerId, points, value, code, status:'issued'|'used'|'cancelled', by }]
//   wf_groups        [{ id, name, note, discountPct, members:[customerId] }]
//   wf_helpDone      [helpTopicId]                                     user-guide cards marked as learned
//
// Salary "Pay" writes a core `expenses` row { id, at, head, amount, category:'Salary', account, source:'salary', staffId, payslipId }
// (amount = earned salary), debits the paying account by the cash actually paid (earned − advance recovered) and logs stk_payments.

import { accountFor } from './pharmacyStock';
import { ensureDemoStaff } from './session';
import { doctorFeeOf } from '../../lib/saleParts';

/* ---------- date helpers (local time, not UTC) ---------- */

export const ymd = (d = new Date()) => {
    const x = new Date(d);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const monthKey = (d = new Date()) => ymd(d).slice(0, 7);
export const prevMonthKey = () => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    return monthKey(d);
};
const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
export const monthLabel = (mk) => `${BN_MONTHS[Number(mk.slice(5, 7)) - 1]} ${mk.slice(0, 4)}`;
export const daysOfMonth = (mk) => {
    const [y, m] = mk.split('-').map(Number);
    const n = new Date(y, m, 0).getDate();
    return Array.from({ length: n }, (_, i) => `${mk}-${String(i + 1).padStart(2, '0')}`);
};
const parseDay = (date) => {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(y, m - 1, d);
};
const atMin = (date, minutes) => {
    const d = parseDay(date);
    d.setMinutes(minutes);
    return d.toISOString();
};
const minOfDay = (iso) => {
    const d = new Date(iso);
    return d.getHours() * 60 + d.getMinutes();
};
export const WEEKDAYS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'];

/* ---------- shifts ---------- */

export const SHIFTS = {
    morning: { id: 'morning', bn: 'সকাল', en: 'Morning', start: 8 * 60, end: 15 * 60, time: '৮টা – ৩টা' },
    evening: { id: 'evening', bn: 'বিকাল', en: 'Evening', start: 15 * 60, end: 23 * 60, time: '৩টা – ১১টা' },
    off: { id: 'off', bn: 'ছুটি', en: 'Off', start: null, end: null, time: 'সাপ্তাহিক ছুটি' },
};

/** Shift of a staff member on a date (override → weekly roster → off). */
export function shiftOf(s, staffId, date) {
    const o = (s.wf_shiftOverride || {})[`${staffId}|${date}`];
    if (o) return o;
    const r = (s.wf_roster || {})[staffId];
    if (!r) return 'off';
    return r.week[parseDay(date).getDay()] || 'off';
}

export const attendanceRow = (s, staffId, date) => (s.wf_attendance || []).find((a) => a.staffId === staffId && a.date === date);

/** Day status for the sheet: present | late | absent | leave | off | pending (today, not in yet) | future. */
export function dayStatus(s, staffId, date) {
    const today = ymd();
    const row = attendanceRow(s, staffId, date);
    if (row) return row.status;
    if (date > today) return 'future';
    const sh = shiftOf(s, staffId, date);
    if (sh === 'off') return 'off';
    if (date === today) return 'pending';
    return 'absent';
}

/** Monthly totals for one staff. */
export function attendanceSummary(s, staffId, mk) {
    const out = { present: 0, late: 0, absent: 0, leave: 0, off: 0, scheduled: 0, lateMin: 0 };
    for (const d of daysOfMonth(mk)) {
        const st = dayStatus(s, staffId, d);
        if (st === 'future' || st === 'pending') continue;
        if (st === 'off') out.off++;
        else {
            out.scheduled++;
            if (st === 'present') out.present++;
            if (st === 'late') {
                out.present++;
                out.late++;
                out.lateMin += attendanceRow(s, staffId, d)?.late || 0;
            }
            if (st === 'absent') out.absent++;
            if (st === 'leave') out.leave++;
        }
    }
    return out;
}

/** Salary for a month: earned = basic + allowance + bonus − absent − late − other deductions; net = earned − advance. */
export function salaryCalc(s, staffId, mk) {
    const cfg = (s.wf_salary || {})[staffId] || { basic: 0, allowance: 0, method: 'Cash' };
    const rules = s.wf_rules || { graceMin: 10, latePenalty: true, perDayBase: 30 };
    const sum = attendanceSummary(s, staffId, mk);
    const perDay = cfg.basic / (rules.perDayBase || 30);
    const adj = (s.wf_salaryAdj || []).filter((a) => a.staffId === staffId && a.month === mk);
    const bonus = adj.filter((a) => a.kind === 'bonus').reduce((a, x) => a + x.amount, 0);
    const otherDeduct = adj.filter((a) => a.kind === 'deduction').reduce((a, x) => a + x.amount, 0);
    const absentDeduct = Math.round(perDay * sum.absent);
    const lateDeduct = rules.latePenalty ? Math.round(perDay * 0.5 * Math.floor(sum.late / 3)) : 0;
    const gross = cfg.basic + (cfg.allowance || 0) + bonus;
    const earned = Math.max(0, gross - absentDeduct - lateDeduct - otherDeduct);
    const outstanding = (s.wf_advances || []).filter((a) => a.staffId === staffId).reduce((a, x) => a + (x.amount - (x.recovered || 0)), 0);
    const advance = Math.min(outstanding, earned);
    const paid = (s.wf_payslips || []).find((p) => p.staffId === staffId && p.month === mk) || null;
    return { ...cfg, sum, perDay, bonus, otherDeduct, absentDeduct, lateDeduct, gross, earned, advance, outstanding, net: earned - advance, paid, adj };
}

/* ---------- loyalty ---------- */

export const TIERS = [
    { id: 'gold', bn: 'গোল্ড', min: 500, tone: 'amber' },
    { id: 'silver', bn: 'সিলভার', min: 250, tone: 'slate' },
    { id: 'regular', bn: 'সাধারণ', min: 0, tone: 'brand' },
];

/** Points of a customer: opening + earned from sales − returned − redeemed. */
export function loyaltyOf(s, customerId) {
    const cfg = s.wf_loyalty || { perTaka: 100, points: 1, pointValue: 1, minRedeem: 100 };
    const pts = (amount) => Math.floor((amount || 0) / cfg.perTaka) * cfg.points;
    // Customers are shared by every outlet: points come from bills at ANY outlet (s.__all = un-scoped lists).
    // Doctor visit fees are the doctor's money — no points on them (lib/saleParts).
    const all = s.__all || s;
    // Points only on money actually paid: a বাকি bill earns on what was paid now; the rest earns when the due is
    // paid at the counter (dueCollections, minus any part kept as advance). Unpaid due never earns points.
    const onBills = (all.sales || []).filter((x) => x.customerId === customerId && !x.voided).reduce((a, x) => a + pts(Math.max(0, Math.min(x.total || 0, x.paid ?? x.total ?? 0) - doctorFeeOf(x))), 0);
    const onDuePaid = (all.dueCollections || []).filter((d) => d.customerId === customerId).reduce((a, d) => a + pts(Math.max(0, (d.amount || 0) - (d.advance || 0))), 0);
    const earned = onBills + onDuePaid;
    const returned = (all.sales_returns || []).filter((r) => r.customerId === customerId).reduce((a, r) => a + pts(r.amount), 0);
    const opening = (s.wf_pointsOpening || {})[customerId] || 0;
    const redeemed = (s.wf_redemptions || []).filter((r) => r.customerId === customerId && r.status !== 'cancelled').reduce((a, r) => a + r.points, 0);
    const lifetime = opening + earned - returned;
    const balance = Math.max(0, lifetime - redeemed);
    const tier = TIERS.find((t) => lifetime >= t.min) || TIERS[TIERS.length - 1];
    return { cfg, opening, earned, returned, redeemed, lifetime, balance, value: balance * cfg.pointValue, tier, canRedeem: balance >= cfg.minRedeem };
}

/* ---------- seed ---------- */

const rnd = (key) => {
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    return ((h >>> 0) % 10000) / 10000;
};

const week = (shift, offDay) => Array.from({ length: 7 }, (_, i) => (i === offDay ? 'off' : shift));

const ROSTER = {
    U2: { outletId: 'main', week: week('morning', 5) },
    U3: { outletId: 'main', week: week('evening', 6) },
    U4: { outletId: 'mirpur1', week: week('morning', 5) },
    U5: { outletId: 'warehouse', week: week('morning', 5) },
    U7: { outletId: 'main', week: week('morning', 2) },
    U8: { outletId: 'main', week: week('morning', 4) },
    U9: { outletId: 'warehouse', week: week('evening', 0) },
    U11: { outletId: 'main', week: week('morning', 5) },
    U12: { outletId: 'main', week: week('evening', 1) },
    U13: { outletId: 'main', week: week('morning', 5) },
    U14: { outletId: 'warehouse', week: week('morning', 6) },
    U15: { outletId: 'main', week: week('morning', 5) },
    U16: { outletId: 'main', week: week('evening', 3) },
};

const SALARY = {
    U2: { basic: 12000, allowance: 1500, method: 'bKash' },
    U3: { basic: 22000, allowance: 2000, method: 'Bank' },
    U4: { basic: 30000, allowance: 3000, method: 'Bank' },
    U5: { basic: 14000, allowance: 1500, method: 'bKash' },
    U7: { basic: 28000, allowance: 2500, method: 'Bank' },
    U8: { basic: 20000, allowance: 2000, method: 'Bank' },
    U9: { basic: 13000, allowance: 1500, method: 'Nagad' },
    U11: { basic: 45000, allowance: 5000, method: 'Bank' },
    U12: { basic: 28000, allowance: 2500, method: 'Bank' },
    U13: { basic: 25000, allowance: 2000, method: 'Bank' },
    U14: { basic: 22000, allowance: 2000, method: 'Bank' },
    U15: { basic: 24000, allowance: 2000, method: 'Bank' },
    U16: { basic: 10000, allowance: 1000, method: 'bKash' },
};

function seedAttendance(seedState) {
    const rows = [];
    const now = new Date();
    const today = ymd(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    for (let d = new Date(start); ymd(d) <= today; d.setDate(d.getDate() + 1)) {
        const date = ymd(d);
        for (const staffId of Object.keys(ROSTER)) {
            const sh = shiftOf(seedState, staffId, date);
            if (sh === 'off') continue;
            const S = SHIFTS[sh];
            const r = rnd(`${staffId}|${date}`);
            if (date === today) {
                if (staffId === 'U15') continue; // Tanvir not in yet today — shows as "আসেননি"
                if (nowMin < S.start - 15) continue;
            }
            if (r < 0.045) continue; // absent (no row)
            const leave = r < 0.07;
            const lateMin = r < 0.13 ? 12 + Math.round(rnd(`${date}|${staffId}`) * 35) : 0;
            const inMin = leave ? null : S.start + (lateMin || -Math.round(rnd(`${staffId}${date}i`) * 14));
            const outMin = leave ? null : S.end + Math.round(rnd(`${staffId}${date}o`) * 25) - 5;
            const done = date < today || nowMin >= outMin;
            rows.push({
                id: `AT-${staffId}-${date}`, staffId, date, outletId: ROSTER[staffId].outletId, shift: sh,
                in: inMin != null ? atMin(date, inMin) : null,
                out: inMin != null && done ? atMin(date, outMin) : null,
                late: lateMin, status: leave ? 'leave' : lateMin ? 'late' : 'present', method: rnd(`${staffId}${date}m`) < 0.3 ? 'selfie' : 'pin',
                note: leave ? (r < 0.055 ? 'অসুস্থতার ছুটি' : 'পারিবারিক কাজ — মঞ্জুর') : '',
            });
        }
    }
    return rows;
}

const tAt = (dayOffset, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

function seed() {
    const base = { wf_roster: ROSTER, wf_shiftOverride: {} };
    const tomorrow = ymd(new Date(Date.now() + 864e5));
    return {
        ...base,
        wf_attendance: seedAttendance(base),
        wf_swaps: [
            { id: 'SW-1', at: tAt(0, 9, 40), staffId: 'U3', date: tomorrow, withStaffId: ['U8', 'U7', 'U13', 'U15'].find((id) => shiftOf(base, id, tomorrow) === 'morning') || 'U8', reason: 'সকালে ডাক্তারের অ্যাপয়েন্টমেন্ট — বিকালের বদলে সকাল চাই', status: 'pending' },
            { id: 'SW-0', at: tAt(-6, 18, 0), staffId: 'U16', date: ymd(new Date(Date.now() - 4 * 864e5)), withStaffId: 'U12', reason: 'ভাইয়ের বিয়ে', status: 'approved' },
        ],
        wf_salary: SALARY,
        wf_rules: { graceMin: 10, latePenalty: true, perDayBase: 30 },
        wf_advances: [
            { id: 'ADV-1', at: tAt(-6, 13, 0), staffId: 'U2', amount: 2000, recovered: 0, method: 'bKash', note: 'মায়ের চিকিৎসা' },
            { id: 'ADV-2', at: tAt(-3, 20, 0), staffId: 'U16', amount: 1000, recovered: 0, method: 'Cash', note: '' },
        ],
        wf_salaryAdj: [
            { id: 'SA-1', at: tAt(-9, 12, 0), staffId: 'U8', month: prevMonthKey(), kind: 'bonus', amount: 1000, note: 'DGDA পরিদর্শনে রেজিস্টার ঠিক রাখার জন্য' },
            { id: 'SA-2', at: tAt(-9, 12, 0), staffId: 'U9', month: prevMonthKey(), kind: 'deduction', amount: 500, note: 'Seclo ১ বক্স ভাঙা (অর্ধেক দায়)' },
        ],
        wf_payslips: [],
        wf_loyalty: { perTaka: 100, points: 1, pointValue: 1, minRedeem: 100 },
        wf_pointsOpening: { 1: 340, 2: 185, 3: 520, 4: 95, 5: 260 },
        wf_redemptions: [{ id: 'RD-1', at: tAt(-8, 17, 30), customerId: 1, points: 100, value: 100, code: 'LOY-K7Q2', status: 'used', by: 'Rahim' }],
        wf_groups: [
            { id: 'G1', name: 'ডায়াবেটিস — নিয়মিত রোগী', note: 'মাসিক ওষুধ, রিফিল রিমাইন্ডার', discountPct: 5, members: [1, 5] },
            { id: 'G2', name: 'বয়স্ক (৬০+) — ফ্রি হোম ডেলিভারি', note: 'Mirpur 10–11 এর মধ্যে', discountPct: 3, members: [2, 3] },
            { id: 'G3', name: 'মা ও শিশু', note: 'বেবি ফুড, ORS, ভিটামিন', discountPct: 0, members: [4] },
        ],
        wf_helpDone: [],
    };
}

/* ---------- actions ---------- */

/** The shop's own account name for an account id or a method word (toasts). */
const accLabel = (s, m) => (s.stk_accounts || []).find((a) => a.id === accountFor(m, s.stk_accounts))?.name || m;
const moveAccount = (accounts, method, delta) => (accounts || []).map((a) => (a.id === accountFor(method, accounts) ? { ...a, balance: Math.round((a.balance + delta) * 100) / 100 } : a));
const nameOf = (s, staffId) => (s.stk_staff || []).find((u) => u.id === staffId)?.name || staffId;
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

const actions = ({ setState, getState, notify, nextId }) => ({
    /** Make sure demo staff / new roles exist in older saved data. Safe to call often. */
    wf_ensure: () => setState((s) => ensureDemoStaff(s)),

    /** One-tap clock in for today (PIN or selfie — demo). */
    wf_clockIn: (staffId, method = 'pin') => {
        const s = getState();
        const date = ymd();
        if (attendanceRow(s, staffId, date)?.in) return notify(`${nameOf(s, staffId)} আজ আগেই হাজিরা দিয়েছেন`, 'error');
        const sh = shiftOf(s, staffId, date);
        const S = SHIFTS[sh];
        const nowIso = new Date().toISOString();
        const grace = s.wf_rules?.graceMin ?? 10;
        const late = S.start != null ? Math.max(0, minOfDay(nowIso) - S.start) : 0;
        const isLate = late > grace;
        const row = {
            id: `AT-${staffId}-${date}`, staffId, date, outletId: s.wf_roster?.[staffId]?.outletId || s.session?.outletId || 'main', shift: sh,
            in: nowIso, out: null, late: isLate ? late : 0, status: isLate ? 'late' : 'present', method, note: sh === 'off' ? 'ছুটির দিনে কাজ' : '',
        };
        setState((x) => ({ ...x, wf_attendance: [row, ...(x.wf_attendance || []).filter((a) => !(a.staffId === staffId && a.date === date))] }));
        notify(`${nameOf(s, staffId)} — হাজিরা হয়েছে ${fmtTime(nowIso)}${isLate ? ` · ${late} মিনিট দেরি` : ''}`);
    },

    wf_clockOut: (staffId) => {
        const s = getState();
        const date = ymd();
        const row = attendanceRow(s, staffId, date);
        if (!row?.in) return notify('আগে হাজিরা (Clock in) দিন', 'error');
        const out = new Date().toISOString();
        setState((x) => ({ ...x, wf_attendance: x.wf_attendance.map((a) => (a.id === row.id ? { ...a, out } : a)) }));
        const h = (new Date(out) - new Date(row.in)) / 36e5;
        notify(`${nameOf(s, staffId)} — ছুটি ${fmtTime(out)} · আজ ${h.toFixed(1)} ঘণ্টা`);
    },

    /** Manager correction of one day: present | late | absent | leave | clear. */
    wf_markDay: (staffId, date, status, note = '') => {
        const s = getState();
        const sh = shiftOf(s, staffId, date);
        const S = SHIFTS[sh];
        setState((x) => {
            const rest = (x.wf_attendance || []).filter((a) => !(a.staffId === staffId && a.date === date));
            if (status === 'clear') return { ...x, wf_attendance: rest };
            const old = attendanceRow(x, staffId, date);
            const start = S.start ?? 9 * 60;
            const row = {
                id: `AT-${staffId}-${date}`, staffId, date, outletId: x.wf_roster?.[staffId]?.outletId || 'main', shift: sh,
                in: status === 'present' || status === 'late' ? old?.in || atMin(date, start + (status === 'late' ? 30 : 0)) : null,
                out: old?.out || null, late: status === 'late' ? old?.late || 30 : 0, status, method: 'manager', note: note || `${x.session?.userName || 'Manager'} সংশোধন`,
            };
            return { ...x, wf_attendance: [row, ...rest] };
        });
        const label = { present: 'উপস্থিত', late: 'দেরি', absent: 'অনুপস্থিত', leave: 'ছুটি (মঞ্জুর)', clear: 'মুছে দেওয়া' }[status];
        notify(`${nameOf(s, staffId)} · ${date} → ${label}`);
    },

    /** Weekly roster: set shift of one weekday. */
    wf_setWeekShift: (staffId, dayIdx, shift) => {
        setState((s) => {
            const r = s.wf_roster?.[staffId] || { outletId: 'main', week: week('off', -1) };
            const w = [...r.week];
            w[dayIdx] = shift;
            return { ...s, wf_roster: { ...s.wf_roster, [staffId]: { ...r, week: w } } };
        });
        notify(`${WEEKDAYS_BN[dayIdx]}বার → ${SHIFTS[shift].bn}`);
    },
    wf_setRosterOutlet: (staffId, outletId) => {
        setState((s) => {
            const r = s.wf_roster?.[staffId] || { outletId, week: week('morning', 5) };
            return { ...s, wf_roster: { ...s.wf_roster, [staffId]: { ...r, outletId } } };
        });
        notify('আউটলেট বদলানো হয়েছে');
    },
    /** One-day override (e.g. cover for someone). */
    wf_setDayShift: (staffId, date, shift) => {
        setState((s) => ({ ...s, wf_shiftOverride: { ...(s.wf_shiftOverride || {}), [`${staffId}|${date}`]: shift } }));
        notify(`${date}: ${SHIFTS[shift].bn} শিফট`);
    },

    wf_requestSwap: ({ staffId, date, withStaffId, reason }) => {
        const id = nextId('SW');
        setState((s) => ({ ...s, wf_swaps: [{ id, at: new Date().toISOString(), staffId, date, withStaffId, reason, status: 'pending' }, ...(s.wf_swaps || [])] }));
        notify('শিফট বদলের অনুরোধ পাঠানো হয়েছে — ম্যানেজার অনুমোদন দেবেন');
    },
    wf_decideSwap: (id, approve) => {
        const s = getState();
        const sw = (s.wf_swaps || []).find((x) => x.id === id);
        if (!sw) return;
        setState((x) => {
            const ov = { ...(x.wf_shiftOverride || {}) };
            if (approve) {
                const a = shiftOf(x, sw.staffId, sw.date);
                const b = shiftOf(x, sw.withStaffId, sw.date);
                ov[`${sw.staffId}|${sw.date}`] = b;
                ov[`${sw.withStaffId}|${sw.date}`] = a;
            }
            return { ...x, wf_shiftOverride: ov, wf_swaps: x.wf_swaps.map((w) => (w.id === id ? { ...w, status: approve ? 'approved' : 'rejected', decidedBy: x.session?.userName } : w)) };
        });
        notify(approve ? `অনুমোদিত — ${nameOf(s, sw.staffId)} ও ${nameOf(s, sw.withStaffId)}-এর শিফট বদল হলো` : 'অনুরোধ বাতিল করা হয়েছে');
    },

    /* ---------- salary ---------- */

    wf_setSalary: (staffId, patch) => {
        setState((s) => ({ ...s, wf_salary: { ...(s.wf_salary || {}), [staffId]: { basic: 0, allowance: 0, method: 'Cash', ...(s.wf_salary || {})[staffId], ...patch } } }));
        notify('বেতন সেভ হয়েছে');
    },
    wf_setRules: (patch) => setState((s) => ({ ...s, wf_rules: { ...(s.wf_rules || {}), ...patch } })),

    /** Advance = cash out now (account debit), recovered from the next salary. Not an expense. */
    wf_giveAdvance: ({ staffId, amount, method = 'Cash', note = '' }) => {
        const s = getState();
        const id = nextId('ADV');
        const at = new Date().toISOString();
        setState((x) => ({
            ...x,
            wf_advances: [{ id, at, staffId, amount, recovered: 0, method, note }, ...(x.wf_advances || [])],
            stk_accounts: moveAccount(x.stk_accounts, method, -amount),
            stk_payments: [{ id: nextId('PAY'), at, dir: 'out', partyType: 'staff', partyId: staffId, amount, method, ref: id, note: `অগ্রিম বেতন — ${nameOf(x, staffId)}` }, ...(x.stk_payments || [])],
        }));
        notify(`${nameOf(s, staffId)}-কে ৳${amount} অগ্রিম (${accLabel(s, method)}) — পরের বেতন থেকে কাটা হবে`);
    },

    wf_addSalaryAdj: ({ staffId, month, kind, amount, note }) => {
        const s = getState();
        setState((x) => ({ ...x, wf_salaryAdj: [{ id: nextId('SA'), at: new Date().toISOString(), staffId, month, kind, amount, note }, ...(x.wf_salaryAdj || [])] }));
        notify(`${nameOf(s, staffId)} — ${kind === 'bonus' ? 'বোনাস' : 'কর্তন'} ৳${amount} যোগ হয়েছে`);
    },
    wf_removeSalaryAdj: (id) => {
        setState((x) => ({ ...x, wf_salaryAdj: (x.wf_salaryAdj || []).filter((a) => a.id !== id) }));
        notify('মুছে ফেলা হয়েছে');
    },

    /** Pay a month's salary → payslip + expense (Salary) + account debit + advance recovery. Returns payslip id. */
    wf_paySalary: ({ staffId, month, method }) => {
        const s = getState();
        const c = salaryCalc(s, staffId, month);
        if (c.paid) {
            notify('এই মাসের বেতন আগেই দেওয়া হয়েছে', 'error');
            return c.paid.id;
        }
        if (!c.basic) {
            notify('আগে বেতনের পরিমাণ সেট করুন', 'error');
            return null;
        }
        const pm = method || c.method || 'Cash';
        const id = nextId('PSL');
        const expenseId = nextId('EXP');
        const at = new Date().toISOString();
        const name = nameOf(s, staffId);
        const slip = {
            id, at, staffId, name, month, basic: c.basic, allowance: c.allowance || 0, bonus: c.bonus, absentDays: c.sum.absent, lateDays: c.sum.late, leaveDays: c.sum.leave,
            absentDeduct: c.absentDeduct, lateDeduct: c.lateDeduct, otherDeduct: c.otherDeduct, earned: c.earned, advance: c.advance, net: c.net,
            method: pm, account: accountFor(pm, s.stk_accounts), expenseId, by: s.session?.userName || 'Hasan Ali',
        };
        setState((x) => {
            let left = c.advance;
            const advances = (x.wf_advances || []).map((a) => {
                if (a.staffId !== staffId || left <= 0) return a;
                const take = Math.min(left, a.amount - (a.recovered || 0));
                left -= take;
                return take > 0 ? { ...a, recovered: (a.recovered || 0) + take, recoveredIn: id } : a;
            });
            return {
                ...x,
                wf_payslips: [slip, ...(x.wf_payslips || [])],
                wf_advances: advances,
                expenses: [
                    { id: expenseId, at, head: `বেতন — ${name} (${monthLabel(month)})`, amount: c.earned, category: 'Salary', account: accountFor(pm, s.stk_accounts), source: 'salary', staffId, payslipId: id, addedBy: slip.by },
                    ...(x.expenses || []),
                ],
                stk_accounts: moveAccount(x.stk_accounts, pm, -c.net),
                stk_payments: [{ id: nextId('PAY'), at, dir: 'out', partyType: 'expense', partyId: id, amount: c.net, method: pm, ref: id, note: `বেতন — ${name} (${monthLabel(month)})` }, ...(x.stk_payments || [])],
            };
        });
        notify(`${name}-এর বেতন ৳${c.net.toLocaleString('en-IN')} (${accLabel(s, pm)}) দেওয়া হয়েছে — খরচে যোগ হলো`);
        return id;
    },

    /* ---------- loyalty ---------- */

    wf_setLoyalty: (patch) => {
        setState((s) => ({ ...s, wf_loyalty: { ...(s.wf_loyalty || {}), ...patch } }));
        notify('পয়েন্টের নিয়ম সেভ হয়েছে');
    },
    /** Redeem points → one-time discount code the cashier types as a discount at POS. Returns the code. */
    wf_redeemPoints: (customerId, points) => {
        const s = getState();
        const l = loyaltyOf(s, customerId);
        if (points < l.cfg.minRedeem || points > l.balance) {
            notify(`কমপক্ষে ${l.cfg.minRedeem} ও সর্বোচ্চ ${l.balance} পয়েন্ট`, 'error');
            return null;
        }
        const code = `LOY-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        const value = points * l.cfg.pointValue;
        setState((x) => ({ ...x, wf_redemptions: [{ id: nextId('RD'), at: new Date().toISOString(), customerId, points, value, code, status: 'issued', by: x.session?.userName }, ...(x.wf_redemptions || [])] }));
        notify(`কোড ${code} — ৳${value} ছাড় (POS-এ ছাড় হিসেবে দিন)`);
        return code;
    },
    wf_setRedemption: (id, status) => {
        setState((s) => ({ ...s, wf_redemptions: (s.wf_redemptions || []).map((r) => (r.id === id ? { ...r, status } : r)) }));
        notify(status === 'used' ? 'কোড ব্যবহার হয়েছে' : 'কোড বাতিল — পয়েন্ট ফেরত গেছে');
    },
    wf_saveGroup: (g) => {
        setState((s) => {
            const list = s.wf_groups || [];
            return { ...s, wf_groups: g.id && list.some((x) => x.id === g.id) ? list.map((x) => (x.id === g.id ? { ...x, ...g } : x)) : [...list, { members: [], discountPct: 0, note: '', ...g, id: nextId('G') }] };
        });
        notify('গ্রুপ সেভ হয়েছে');
    },
    wf_deleteGroup: (id) => {
        setState((s) => ({ ...s, wf_groups: (s.wf_groups || []).filter((g) => g.id !== id) }));
        notify('গ্রুপ মুছে ফেলা হয়েছে');
    },
    wf_toggleMember: (groupId, customerId) => {
        const g = (getState().wf_groups || []).find((x) => x.id === groupId);
        const has = g?.members.includes(customerId);
        setState((s) => ({ ...s, wf_groups: (s.wf_groups || []).map((x) => (x.id === groupId ? { ...x, members: has ? x.members.filter((m) => m !== customerId) : [...x.members, customerId] } : x)) }));
        notify(has ? `${g?.name} থেকে বাদ` : `${g?.name}-এ যোগ হয়েছে`);
    },
    /** Help card marked as learned (Learning Center → user guide). */
    wf_helpToggle: (id) => {
        const on = !(getState().wf_helpDone || []).includes(id);
        setState((s) => ({ ...s, wf_helpDone: on ? [...(s.wf_helpDone || []), id] : (s.wf_helpDone || []).filter((x) => x !== id) }));
        notify(on ? 'শিখেছেন ✓ — চমৎকার!' : 'আবার শেখার লিস্টে');
    },
});

export default { seed, actions };
