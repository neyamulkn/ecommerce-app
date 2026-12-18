// Shared helpers for the Patient portal: current user + family, prescriptions → doses,
// doctor slots, a demo QR, payment sheet and small phone-app building blocks.

import { isOpenNow } from '../../lib/geo';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, CreditCard, Smartphone, ShieldCheck } from 'lucide-react';
import { useStore } from '../../mock/store';
import { patientUser } from '../../mock/care';
import { creditLive, slotOf } from '../../mock/slices/patient';
import { Button, DetailDrawer, Drawer, Field, FormDrawer, Input, Modal, Segmented } from '../../ui/kit';
import { cx, digits, fmtTime, lx, taka, unitBase } from '../../lib/format';

export const ME = patientUser; // 'pt3'

/* ---------- overlays inside the phone frame ---------- */
// Kit overlays portal to <body>. Phones (<640px): the app is full-screen, so the kit's sheets already fit.
// 640–1023px the app is a phone-width column (max-w-md, centred — see PatientLayout), so drawers are pinned onto that
// column (not the page's right edge) and modals are narrowed to it. lg+: the app column sits right of the side menu
// inside a 72rem frame, so drawers pin to that column's right edge. Popover / Menu anchor to their trigger, no change.
const FRAME_DRAWER =
    'sm:left-[calc(50%_-_14rem)]! sm:right-auto! sm:w-[28rem]! sm:max-w-[28rem]! sm:border-x lg:left-auto! lg:right-[calc(max(0px,(100vw_-_72rem)/2)_+_1.5rem)]! lg:inset-y-6! lg:overflow-hidden lg:rounded-[2rem] lg:border-0!';
const FRAME_MODAL = 'sm:max-w-[28rem]!';

/** Drawer that sits on the patient app column (phone = full sheet with “← ফিরুন”). */
export const PtDrawer = ({ className, ...p }) => <Drawer {...p} className={cx(FRAME_DRAWER, className)} />;
/** DetailDrawer on the patient app column — doctor profile, pharmacy, report, order detail. */
export const PtDetailDrawer = ({ className, ...p }) => <DetailDrawer {...p} className={cx(FRAME_DRAWER, className)} />;
/** FormDrawer on the patient app column — short add / edit forms (family member, medicine, reading). */
export const PtFormDrawer = ({ className, ...p }) => <FormDrawer {...p} className={cx(FRAME_DRAWER, className)} />;
/** Modal for confirm / pay / must-finish steps — bottom sheet on phones, column-width on desktop. */
export const PtModal = ({ className, mobile = 'sheet', ...p }) => <Modal mobile={mobile} {...p} className={cx(FRAME_MODAL, className)} />;

/**
 * Bottom action bar inside the app column: sits just above the bottom tabs on phones/tablets (adds its own spacer),
 * plain block at the end of the page on desktop (lg — no bottom tabs there). Declares data-sticky-bar (toasts lift).
 */
export function PtStickyBar({ children, className, ...props }) {
    return (
        <>
            <div aria-hidden="true" className="h-16 lg:hidden" />
            <div
                data-sticky-bar=""
                className={cx(
                    'pb-safe fixed inset-x-0 bottom-16 z-30 mx-auto max-w-md border-t border-line bg-white/95 p-3 backdrop-blur lg:static lg:mt-4 lg:max-w-none lg:rounded-2xl lg:border',
                    className,
                )}
                {...props}
            >
                <div className="flex items-center gap-2">{children}</div>
            </div>
        </>
    );
}

/* ---------- dates ---------- */

/** As-needed line: perDay 'SOS', or free-text timing like "দরকার হলে" / "জ্বর হলে" (paper Rx, older seeds). */
export const isPrnItem = (it) => it.perDay === 'SOS' || /দরকার হলে|জ্বর হলে|ব্যথা হলে|\bSOS\b|\bPRN\b/i.test(`${it.timing || ''} ${it.instruction || ''}`);

const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d, n) => {
    const x = new Date(d);
    x.setDate(x.getDate() + n);
    return x;
};
/** Digits in the app language (Bangla digits when lang = bn). */
export const bnDigits = (v) => digits(v);
export const dayNameBn = (d) => lx(['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'][d.getDay()], ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]);
/** "20:30" → "রাত ৮:৩০" (follows the app language). */
export const time12 = (hhmm) => fmtTime(hhmm);
export const slotOfTime = slotOf; // the one rule (mock/slices/patient.js) — same words as the Rx paper
export const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return lx('সুপ্রভাত', 'Good morning');
    if (h < 16) return lx('শুভ দুপুর', 'Good afternoon');
    if (h < 20) return lx('শুভ সন্ধ্যা', 'Good evening');
    return lx('শুভ রাত্রি', 'Good night');
};

/* ---------- prescriptions → doses ---------- */

// The course starts the day the medicine was bought (owner 2026-11-26) — rx.startedAt ('YYYY-MM-DD', set by usePatient
// from the first purchase or the patient's answer) — else the issue day. 'notyet' = not bought yet: no reminders, and
// the whole course still ahead.
export const rxStart = (rx) => {
    const d = rx.startedAt === 'notyet' ? new Date() : new Date(rx.startedAt ? `${rx.startedAt}T00:00:00` : rx.issuedAt || Date.now());
    d.setHours(0, 0, 0, 0);
    return d;
};
export const rxEnd = (rx) => addDays(rxStart(rx), Math.max(...rx.items.map((i) => i.days || 1)) - 1);
export const rxDaysLeft = (rx) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((rxEnd(rx) - today) / 864e5) + 1;
};
const itemActiveOn = (rx, item, d) => {
    if (rx.startedAt === 'notyet') return false;
    const start = rxStart(rx);
    const end = addDays(start, (item.days || 1) - 1);
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    // weekly / every N days: a reminder only on the days it is taken (day 0, N, 2N … of the course)
    const every = Number(item.everyDays) || 1;
    return x >= start && x <= end && Math.round((x - start) / 864e5) % every === 0;
};

/** The family the logged-in patient manages + their prescriptions. */
export function usePatient() {
    const st = useStore();
    return useMemo(() => {
        const me = st.patients.find((p) => p.id === ME);
        const members = [me, ...(me?.family || []).map((id) => st.patients.find((p) => p.id === id)).filter(Boolean)];
        const active = members.find((m) => m.id === st.pat_member) || me;
        const ids = members.map((m) => m.id);
        const rxList = (st.prescriptions || [])
            .filter((r) => ids.includes(r.patientId) && ['issued', 'dispensed'].includes(r.status))
            .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''))
            .map((r) => {
                // first purchase: a shop on the app (dispenseLog) or "অন্য দোকান থেকে কিনেছি" (pat_purchases)
                const boughtAt = [...(r.dispenseLog || []).map((x) => x.at), ...(st.pat_purchases || []).filter((p) => p.rxId === r.id).map((p) => p.at)].filter(Boolean).sort()[0];
                const own = st.pat_rxStarts?.[r.id];
                if (own) return { ...r, startedAt: own, startBy: 'patient', boughtAt };
                const bk = boughtAt && dateKey(new Date(boughtAt));
                if (bk && r.issuedAt && bk > dateKey(new Date(r.issuedAt))) return { ...r, startedAt: bk, startBy: 'buy', boughtAt };
                return boughtAt ? { ...r, boughtAt } : r;
            });
        const memberName = (id) => (id === ME ? lx('আমি', 'Me') : members.find((m) => m.id === id)?.name || '—');
        const relation = (m) => (m.id === ME ? lx('নিজে', 'Self') : m.relation || lx('পরিবার', 'Family'));
        // Medicines the patient added manually become pseudo-prescriptions so the same dose engine schedules them.
        const myMeds = (st.pat_myMeds || []).filter((m) => m.active && ids.includes(m.patientId));
        const manualRx = myMeds
            .filter((m) => !m.prn && m.times?.length)
            .map((m) => ({
                id: m.id, code: lx('নিজে যোগ', 'Added by me'), manual: true, patientId: m.patientId, status: 'issued', issuedAt: new Date(`${m.start}T00:00:00`).toISOString(),
                items: [{ medicineId: m.medicineId, name: m.name, dose: m.dose, perDay: m.times.length, timing: m.note || lx('নিজের রিমাইন্ডার', 'My own reminder'), days: m.days || 3650, schedule: [...m.times].sort() }],
            }));
        // Paper prescriptions the patient photographed and checked line by line → same dose engine, from the day checked.
        const paperRx = (st.pat_uploads || [])
            .filter((u) => u.review === 'verified' && u.items?.length && ids.includes(u.patientId))
            .map((u) => ({ id: u.id, code: lx('কাগজের Rx', 'Paper Rx'), paper: true, patientId: u.patientId, status: 'issued', issuedAt: u.reviewedAt || u.at, doctorName: u.doctorName, items: u.items }));
        // Same medicine in two live prescriptions (e.g. a new doctor gives Napa again) → only the NEWEST one schedules
        // doses; the older line stays visible on its prescription but gets no reminders (no double dose). Items keep
        // their index (dose-log keys use it) — the older line just loses its schedule.
        const seen = new Set();
        const rxDoses = rxList.map((r) => ({
            ...r,
            items: r.items.map((it) => {
                const k = `${r.patientId}:${it.medicineId}`;
                if (it.stoppedAt) return { ...it, schedule: [], stopped: true }; // doctor / patient stopped it — no reminders
                if (!it.medicineId || !it.schedule?.length) return it;
                if (seen.has(k)) return { ...it, schedule: [], supersededBy: true };
                seen.add(k);
                return it;
            }),
        }));
        // "জ্বর হলে ১+১+১" written as free text (paper Rx, older lines) is still as-needed: never ring it on a clock
        // or count it as a missed dose — it goes to the SOS card only.
        const noClock = (r) => ({ ...r, items: r.items.map((it) => (isPrnItem(it) && it.schedule?.length ? { ...it, schedule: [] } : it)) });
        // Newest wins ACROSS the doctor's app prescriptions and checked paper ones (2026-11-26: the same paper uploaded twice,
        // or a new paper repeating a medicine, rang the same medicine twice at the same time — a double-dose risk).
        const seenAll = new Set();
        const newestFirst = [...rxDoses, ...paperRx].sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')));
        const deduped = newestFirst.map((r) => ({
            ...r,
            items: r.items.map((it) => {
                if (!it.medicineId || !it.schedule?.length) return it;
                const k = `${r.patientId}:${it.medicineId}`;
                if (seenAll.has(k)) return { ...it, schedule: [], supersededBy: true };
                seenAll.add(k);
                return it;
            }),
        }));
        const doseList = [...deduped, ...manualRx].map(noClock);
        // As-needed (SOS / PRN): manual PRN medicines + Rx lines that are as-needed. One card per medicine per person.
        const prnSeen = new Set();
        const prnList = [
            ...myMeds.filter((m) => m.prn).map((m) => ({ ref: m.id, patientId: m.patientId, medicineId: m.medicineId, name: m.name, dose: m.dose, note: m.note, maxPerDay: m.maxPerDay || 4, minGapH: m.minGapH ?? 6, source: lx('নিজে যোগ', 'Added by me'), manual: true })),
            ...rxList.flatMap((r) => r.items.map((it, idx) => ({ it, idx, r })).filter(({ it }) => isPrnItem(it) && !it.stoppedAt).map(({ it, idx, r }) => ({ ref: `${r.id}|${idx}`, patientId: r.patientId, medicineId: it.medicineId, name: it.name, dose: it.dose, note: it.instruction || it.timing, maxPerDay: 4, minGapH: 6, source: `Rx ${r.code}` }))),
        ].filter((p) => {
            const k = p.medicineId ? `${p.patientId}:${p.medicineId}` : p.ref;
            if (prnSeen.has(k)) return false;
            prnSeen.add(k);
            return true;
        });
        return { me, members, active, ids, rxList, doseList, prnList, myMeds, memberName, relation };
    }, [st.patients, st.pat_member, st.prescriptions, st.pat_myMeds, st.pat_uploads, st.pat_purchases, st.pat_rxStarts, st.lang]); // lang: the labels above follow the language switch
}

/** Display name of a dose / Rx line: snapshot name (manual or Rx) → medicine master brand. */
export const medLabel = (item, medicineById) => item?.name || medicineById(item?.medicineId)?.brand || lx('ওষুধ', 'Medicine');

/**
 * "আমার দিনের রুটিন" (set once — pat_timePrefs.__routine { on, breakfast, lunch, dinner, sleep }): a dose's reminder time
 * comes from the patient's own meal / sleep time + the doctor's "খাবারের আগে / পরে / শোয়ার আগে". The doctor's slot
 * (orig) never changes; a time the patient set by hand for one dose still wins.
 */
export const DEFAULT_ROUTINE = { on: false, breakfast: '08:00', lunch: '13:30', dinner: '21:00', sleep: '23:00' };
const addMin = (hhmm, m) => {
    const [h, mi] = String(hhmm).split(':').map(Number);
    const t = (((h * 60 + mi + m) % 1440) + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
export function routineTime(orig, timing = '', r) {
    if (!r?.on) return orig;
    const h = Number(String(orig).split(':')[0]);
    if (/শোয়ার|ঘুম/.test(timing)) return addMin(r.sleep, -30);
    const meal = h < 11 ? r.breakfast : h < 17 ? r.lunch : r.dinner;
    if (/খালি পেটে/.test(timing)) return addMin(meal, -45);
    if (/আগে/.test(timing)) return addMin(meal, -30);
    if (/পরে|সাথে/.test(timing)) return addMin(meal, 15);
    return meal;
}

/**
 * The patient's own reminder time is kept per person + medicine + part of day (owner 2026-11-26), so it survives the
 * next prescription of the same medicine. (Older saves keyed by rxId|idx|HH:MM still win where they exist.)
 */
export const doseTimeKey = (memberId, item, orig) => `m|${memberId}|${item.medicineId || item.name}|${slotOfTime(orig).key}`;

/** Doses for a member on a date, with the patient's own time preference and logged status. */
export function dosesFor(rxList, memberId, d, doseLog, timePrefs) {
    const dk = dateKey(d);
    const out = [];
    const routine = timePrefs?.__routine;
    // "টিক না দিলে খেয়েছি ধরে নাও" (owner 2026-11-26) — per person, from the day it was turned on; 2 h after the time
    // with no answer → status 'assumed' (never written to the log; shown as "✓ ধরে নেওয়া", the doctor sees it apart)
    const autoSince = timePrefs?.__autoTaken?.[memberId];
    for (const rx of rxList.filter((r) => r.patientId === memberId)) {
        rx.items.forEach((item, idx) => {
            if (!item.schedule?.length || !itemActiveOn(rx, item, d)) return;
            for (const orig of item.schedule) {
                const slotKey = `${rx.id}|${idx}|${orig}`;
                const timeKey = doseTimeKey(memberId, item, orig);
                const own = timePrefs?.[slotKey] || timePrefs?.[timeKey];
                const auto = rx.manual ? orig : routineTime(orig, item.timing, routine);
                const time = own || auto;
                const key = `${slotKey}|${dk}`;
                let log = doseLog?.[key];
                if (!log && autoSince && dk >= autoSince && Date.now() - new Date(`${dk}T${time}:00`).getTime() > 2 * 36e5) log = { status: 'assumed', virtual: true };
                out.push({ key, slotKey, timeKey, rx, item, idx, time, orig, auto, own: !!own, log });
            }
        });
    }
    return out.sort((a, b) => a.time.localeCompare(b.time));
}

/** Adherence over the last n days (today excluded unless logged). */
export function adherence(rxList, memberId, doseLog, timePrefs, n = 7) {
    let assumed = 0;
    let taken = 0;
    let missed = 0;
    const days = [];
    for (let i = n - 1; i >= 0; i--) {
        const d = addDays(new Date(), -i);
        const doses = dosesFor(rxList, memberId, d, doseLog, timePrefs);
        const t = doses.filter((x) => x.log?.status === 'taken').length;
        // Unlogged past doses stay "unconfirmed" — not counted either way.
        const m = doses.filter((x) => x.log?.status === 'missed').length;
        // Skipped on purpose (doctor's advice, side effect…) is neutral — neither taken nor missed.
        const sk = doses.filter((x) => x.log?.status === 'skipped').length;
        const as = doses.filter((x) => x.log?.status === 'assumed').length; // no tick, setting on — counted, shown apart
        taken += t;
        missed += m;
        assumed += as;
        days.push({ d, total: doses.length, taken: t, missed: m, skipped: sk, assumed: as, unconfirmed: i === 0 ? 0 : doses.length - t - m - sk - as });
    }
    const pctVal = taken + assumed + missed ? Math.round(((taken + assumed) / (taken + assumed + missed)) * 100) : null;
    return { taken, missed, assumed, pct: pctVal, days };
}

/* ---------- medicines matching ---------- */

/** lines: [{ medicineId, unit, qty }] → per pharmacy availability, sorted by completeness then distance. */
export function matchPharmacies(lines, pharmacies, medicineById, stockOf) {
    return pharmacies
        .filter((ph) => ph.sharing !== 'none') // a pharmacy that does not share stock never appears to patients
        .map((ph) => {
            const rows = lines.map((l) => {
                const med = medicineById(l.medicineId);
                const need = unitBase(med, l.unit) * l.qty;
                const have = ph.live ? stockOf(l.medicineId) : ph.stock?.[l.medicineId] || 0;
                return { ...l, med, need, have, ok: have >= need, price: need * med.mrp };
            });
            const okRows = rows.filter((r) => r.ok);
            return { ph, rows, okCount: okRows.length, total: lines.length, price: okRows.reduce((a, r) => a + r.price, 0) };
        })
        .sort((a, b) => b.okCount - a.okCount || Number(isOpenNow(b.ph)) - Number(isOpenNow(a.ph)) || a.ph.distanceKm - b.ph.distanceKm);
}

/* ---------- doctors ---------- */

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* ---------- UI bits ---------- */

/** Deterministic demo QR (not scannable) — real app renders a signed QR. */
export function FakeQR({ value, size = 140, className }) {
    const n = 25;
    let h = 2166136261;
    for (const c of String(value)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const rnd = () => {
        h ^= h << 13;
        h ^= h >>> 17;
        h ^= h << 5;
        return (h >>> 0) / 4294967296;
    };
    const cells = [];
    const finder = (x, y) => {
        const inBox = (ox, oy) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
        for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
            if (inBox(ox, oy)) {
                const dx = x - ox;
                const dy = y - oy;
                return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) ? 1 : 0;
            }
            if (x >= ox - 1 && x <= ox + 7 && y >= oy - 1 && y <= oy + 7) return 0;
        }
        return null;
    };
    for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
            const f = finder(x, y);
            if (f === 1 || (f === null && rnd() > 0.52)) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" />);
        }
    return (
        <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} width={size} height={size} className={cx('rounded-xl bg-white', className)} aria-label={`QR ${value}`}>
            <g fill="#0f172a">{cells}</g>
        </svg>
    );
}

export function Avatar({ person, size = 'md', className }) {
    const s = size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm';
    const colors = { pt3: 'bg-rose-100 text-rose-700', pt4: 'bg-sky-100 text-sky-700', pt5: 'bg-amber-100 text-amber-800' };
    return (
        <div className={cx('grid shrink-0 place-items-center rounded-full font-semibold', s, colors[person?.id] || 'bg-violet-100 text-violet-700', className)}>
            {person?.name?.[0] || '?'}
        </div>
    );
}

/** Big tappable row used in menus. */
export function RowLink({ to, onClick, icon: Icon, title, text, right, tone = 'brand' }) {
    const tones = { brand: 'bg-brand-50 text-brand-700', sky: 'bg-sky-50 text-sky-700', amber: 'bg-amber-50 text-amber-700', rose: 'bg-rose-50 text-rose-700', violet: 'bg-violet-50 text-violet-700', slate: 'bg-slate-100 text-slate-600' };
    const body = (
        <div className="flex min-h-14 items-center gap-3 px-4 py-3 active:bg-slate-50">
            {Icon && (
                <div className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', tones[tone])}>
                    <Icon className="h-5 w-5" />
                </div>
            )}
            <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-medium">{title}</div>
                {text && <div className="truncate text-[13px] text-muted">{text}</div>}
            </div>
            {right ?? <ChevronRight className="h-5 w-5 text-slate-300" />}
        </div>
    );
    if (to) return <Link to={to}>{body}</Link>;
    return (
        <button type="button" onClick={onClick} className="block w-full text-left">
            {body}
        </button>
    );
}

export function Toggle({ checked, onChange, label }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            onClick={() => onChange(!checked)}
            className="-my-2 grid h-11 w-14 shrink-0 place-items-center"
        >
            <span className={cx('relative h-7 w-12 rounded-full transition', checked ? 'bg-brand-600' : 'bg-slate-300')}>
                <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
            </span>
        </button>
    );
}

/** Sub-navigation inside a section (sticky pills). */
export function SubNav({ items }) {
    return (
        <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
            {items.map((i) => (
                <Link
                    key={i.to}
                    to={i.to}
                    aria-current={i.active ? 'page' : undefined}
                    className={cx('flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium', i.active ? 'bg-ink text-white' : 'bg-white text-slate-600 ring-1 ring-line')}
                >
                    {i.label}
                    {i.count ? <span className={cx('rounded-full px-1.5 text-xs', i.active ? 'bg-white/20' : 'bg-rose-100 text-rose-700')}>{digits(i.count)}</span> : null}
                </Link>
            ))}
        </div>
    );
}

/** Member picker inside forms: "for whom?" */
export function MemberPicker({ value, onChange }) {
    const { members, relation } = usePatient();
    return (
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {members.map((m) => (
                <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange(m.id)}
                    className={cx('flex h-12 shrink-0 items-center gap-2 rounded-xl px-3 text-sm ring-1', value === m.id ? 'bg-brand-50 ring-brand-500' : 'bg-white ring-line')}
                >
                    <Avatar person={m} size="sm" />
                    <span className="text-left leading-tight">
                        <span className="block font-medium">{m.id === ME ? lx('আমি', 'Me') : m.name}</span>
                        <span className="block text-[11px] text-muted">{relation(m)}</span>
                    </span>
                </button>
            ))}
        </div>
    );
}

/** Refund credit the family can use on a booking (credit only ever comes from refunds — no wallet top-up). */
export const creditAvailable = (st) => (st.pat_credits || []).filter(creditLive).reduce((a, c) => a + c.amount, 0);

/**
 * Payment step: bKash / Nagad / Card (no wallet, chat decision). `credit` = refund credit that may be used first —
 * onPaid(method, creditUsed, account) — account = the bKash/Nagad number (a refund can only go back there). `note` = breakdown line.
 */
export function PaySheet({ open, onClose, amount, title, onPaid, allowCod = false, credit = 0, note, membership = false }) {
    const { me } = usePatient();
    const { L } = useStore();
    const [method, setMethod] = useState('bKash');
    const [phone, setPhone] = useState(me?.phone || '');
    const [busy, setBusy] = useState(false);
    const [useCredit, setUseCredit] = useState(true);
    const creditUsed = useCredit ? Math.min(credit, amount) : 0;
    const toPay = amount - creditUsed;
    const methods = [
        { value: 'bKash', label: 'bKash' },
        { value: 'Nagad', label: 'Nagad' },
        { value: 'Card', label: L('কার্ড', 'Card') },
        ...(allowCod ? [{ value: 'COD', label: L('হাতে নগদ', 'Cash on delivery') }] : []),
    ];
    const pay = () => {
        setBusy(true);
        setTimeout(() => {
            setBusy(false);
            onPaid(toPay > 0 ? method : 'ক্রেডিট', creditUsed, toPay > 0 && ['bKash', 'Nagad'].includes(method) ? phone : toPay > 0 && method === 'Card' ? 'কার্ড' : undefined);
        }, 700);
    };
    return (
        <PtModal
            open={open}
            onClose={busy ? undefined : onClose}
            title={title || L('পেমেন্ট', 'Payment')}
            footer={
                <Button data-tour="pt-pay" className="w-full" size="lg" onClick={pay} disabled={busy}>
                    {busy ? L('হচ্ছে…', 'Working…') : toPay > 0 ? L(`${taka(toPay)} দিন`, `Pay ${taka(toPay)}`) : L('ক্রেডিট দিয়ে নিশ্চিত করুন', 'Confirm with credit')}
                </Button>
            }
        >
            <div className="space-y-4">
                <div className="rounded-2xl bg-slate-50 p-4 text-center">
                    <div className="text-sm text-muted">{creditUsed ? L('ক্রেডিটের পর দিতে হবে', 'To pay after credit') : L('মোট', 'Total')}</div>
                    <div className="text-3xl font-bold tabular-nums">{taka(toPay)}</div>
                    {note && <div className="mt-1 text-xs text-slate-600">{note}</div>}
                    {creditUsed > 0 && <div className="mt-1 text-xs text-emerald-700">{L('মোট', 'Total')} {taka(amount)} − {L('ক্রেডিট', 'credit')} {taka(creditUsed)}</div>}
                    {!membership && <div className="mt-1 text-xs text-muted">{L('নির্দিষ্ট ফি — কোনো দরকষাকষি/বিডিং নেই', 'Fixed fee — no bargaining or bidding')}</div>}
                </div>
                {credit > 0 && (
                    <label data-tour="pt-credit" className="flex min-h-12 items-center gap-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
                        <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} />
                        <span className="flex-1">
                            {L(`ক্রেডিট ব্যবহার করুন — ${taka(credit)} আছে`, `Use credit — ${taka(credit)} available`)}
                            <span className="block text-xs opacity-80">{L('আগের বুকিংয়ের ফেরত টাকা থেকে (টপ-আপ করা যায় না)', 'From refunds of earlier bookings (cannot be topped up)')}</span>
                        </span>
                    </label>
                )}
                {toPay > 0 && <Segmented options={methods} value={method} onChange={setMethod} />}
                {toPay > 0 && method === 'Nagad' && <div className="rounded-xl border border-line p-3 text-sm">{L('Nagad অ্যাপে পেমেন্ট কনফার্ম করবেন (ডেমো)', 'You will confirm the payment in the Nagad app (demo)')}</div>}
                {toPay > 0 && method === 'bKash' && (
                    <Field label={L('bKash নম্বর', 'bKash number')} hint={L('ডেমো: আসল অ্যাপে bKash পেজে PIN দিয়ে কনফার্ম করবেন', 'Demo: in the real app you confirm with your PIN on the bKash page')}>
                        <div className="relative">
                            <Smartphone className="absolute left-3 top-3 h-5 w-5 text-pink-600" />
                            <Input inputMode="tel" className="pl-10" value={phone} onChange={(e) => setPhone(e.target.value)} />
                        </div>
                    </Field>
                )}
                {toPay > 0 && method === 'Card' && (
                    <div className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
                        <CreditCard className="h-5 w-5 text-slate-500" />
                        <span>{L('ব্যাংকের সুরক্ষিত পেমেন্ট পেজে কার্ডের তথ্য দেবেন (ডেমো)', 'You will give card details on the bank’s safe payment page (demo)')}</span>
                    </div>
                )}
                {toPay > 0 && method === 'COD' && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{L('ওষুধ হাতে পেয়ে টাকা দেবেন।', 'Pay when you get the medicine.')}</div>}
                <div className="flex items-center gap-2 text-xs text-muted">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" /> {membership ? L('মাসে মাসে — যেকোনো সময় বন্ধ করা যায়, কোনো হিসাব মোছে না।', 'Month by month — stop any time, no records are deleted.') : L('টাকা নিশ্চিত না হলে ডাক্তার দেখানো শুরু হয় না। আলাদা ওয়ালেট নেই।', 'The doctor visit starts only after payment is confirmed. There is no separate wallet.')}
                </div>
            </div>
        </PtModal>
    );
}

/** Copy text (Rx code etc.) and tell the user what the real share sheet would do. */
export function shareText(text, channel, notify) {
    try {
        navigator.clipboard?.writeText(text);
    } catch {
        /* ignore */
    }
    notify(lx(`${channel} শেয়ার খুলবে — লেখা কপি হয়েছে`, `${channel} share will open — text copied`));
}

// getters: each read follows the language switch (same shape: statusBn[rx.status])
export const statusBn = {
    get issued() { return lx('চালু', 'Active'); },
    get dispensed() { return lx('ওষুধ নেওয়া হয়েছে', 'Medicine taken'); },
    get draft() { return lx('খসড়া', 'Draft'); },
};
