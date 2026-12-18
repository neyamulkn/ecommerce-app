// "আজ" — the same day page for every portal (pharmacy, doctor, supplier, partner, patient).
// Day chips: গতকাল · আজ · কাল · পরের ৭ দিন + "অন্য দিন" (any past day — the business's whole history, one day at a time). Nothing is typed here; each portal hands in what to show:
//   done(key)   → rows that happened that day (past / today)
//   coming(key) → rows due that day (today / later)
//   money(key)  → optional one-line money summary { text, to }  (past / today)
//   todo        → optional node shown on today only (the portal's own checklist)
// A row: { id, icon, text, sub, to, tone?: 'red'|'amber' }. A tap opens the page where that work lives.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CheckCircle2, ChevronRight, Clock } from 'lucide-react';
import { useStore } from '../mock/store';
import { Card, PageHeader } from './kit';
import { cx, digits, lx } from '../lib/format';

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const keyPlus = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return dayKey(d);
};
export const todayKey = () => dayKey(new Date());
/** iso / date string → local day key ('2026-11-16') — same day as the user sees it. */
export const keyOfAt = (at) => (at ? (/^\d{4}-\d{2}-\d{2}$/.test(at) ? at : dayKey(new Date(at))) : '');
/** '18:00' → 'সন্ধ্যা ৬টা', '13:30' → 'দুপুর ১:৩০' — how people say time (no 24-hour clock); '18:00-21:00' → a range. */
export function bnClock(t) {
    const s = String(t || '');
    if (s.includes('-')) return s.split('-').map(bnClock).join('–');
    const [h, m = 0] = s.split(':').map(Number);
    if (Number.isNaN(h)) return s;
    // English: '6 pm', '1:30 pm' (UI only — follows the app language)
    if (lx('bn', 'en') === 'en') return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
    const part = h >= 4 && h < 12 ? 'সকাল' : h < 15 && h >= 12 ? 'দুপুর' : h >= 15 && h < 18 ? 'বিকেল' : h >= 18 && h < 20 ? 'সন্ধ্যা' : 'রাত';
    const h12 = h % 12 || 12;
    const bn = (v) => digits(v);
    return `${part} ${bn(h12)}${m ? `:${bn(String(m).padStart(2, '0'))}` : 'টা'}`;
}
/** Two Dates → "সন্ধ্যা ৬:৩০–৬:৪৫" (the day-part word once when both are in the same part). */
export function bnWindow(from, to) {
    const a = bnClock(`${from.getHours()}:${from.getMinutes()}`);
    const b = bnClock(`${to.getHours()}:${to.getMinutes()}`);
    if (lx('bn', 'en') === 'en') {
        const sa = a.slice(-3);
        return `${b.endsWith(sa) ? a.slice(0, -3) : a}–${b}`;
    }
    const pa = a.split(' ')[0];
    return `${a}–${b.startsWith(`${pa} `) ? b.slice(pa.length + 1) : b}`;
}
const dayTitle = (key) => new Date(`${key}T12:00:00`).toLocaleDateString(lx('bn-BD', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' });

const DAYS = [
    { v: -1, label: 'গতকাল', en: 'Yesterday' },
    { v: 0, label: 'আজ', en: 'Today' },
    { v: 1, label: 'কাল', en: 'Tomorrow' },
    { v: 7, label: 'পরের ৭ দিন', en: 'Next 7 days' },
];

export default function DayPage({ done = () => [], coming = () => [], money, todo, emptyComing, className }) {
    const st = useStore(); // re-render on any change — rows are always live
    const { L } = st;
    const [day, setDay] = useState(0);
    const key = day === 7 ? null : keyPlus(day);
    const isToday = day === 0;
    const doneRows = useMemo(() => (key && day <= 0 ? done(key) : []), [st, key, day]); // eslint-disable-line react-hooks/exhaustive-deps
    const comingRows = useMemo(() => (key && day >= 0 ? coming(key) : []), [st, key, day]); // eslint-disable-line react-hooks/exhaustive-deps
    const week = useMemo(() => (day === 7 ? [1, 2, 3, 4, 5, 6, 7].map((d) => ({ key: keyPlus(d), rows: coming(keyPlus(d)) })).filter((x) => x.rows.length) : []), [st, day]); // eslint-disable-line react-hooks/exhaustive-deps
    const m = key && day <= 0 && money ? money(key) : null;

    return (
        <div className={cx('mx-auto max-w-3xl space-y-4 pb-24', className)}>
            <PageHeader title="আজ" en="Today" subtitle={key ? dayTitle(key) : L('পরের ৭ দিনে যা আছে', 'What is in the next 7 days')} />
            <div className="flex flex-wrap gap-2">
                {DAYS.map((d) => (
                    <button key={d.v} type="button" aria-pressed={day === d.v} onClick={() => setDay(d.v)} className={cx('min-h-10 rounded-full px-4 text-sm ring-1', day === d.v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                        {L(d.label, d.en)}
                    </button>
                ))}
                {/* any earlier day: "গত মঙ্গলবার কী হয়েছিল?" — same rows, nothing new to learn */}
                <label className={cx('relative inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm ring-1', day < -1 ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                    <CalendarDays className="h-4 w-4" /> {day < -1 ? new Date(`${key}T12:00:00`).toLocaleDateString(L('bn-BD', 'en-GB'), { day: 'numeric', month: 'short' }) : L('অন্য দিন', 'Other day')}
                    <input
                        type="date"
                        aria-label={L('অন্য দিন দেখুন', 'See another day')}
                        max={keyPlus(-1)}
                        value={day < -1 ? key : ''}
                        onChange={(e) => {
                            if (!e.target.value) return;
                            const diff = Math.round((new Date(`${e.target.value}T12:00:00`) - new Date(`${todayKey()}T12:00:00`)) / 86400000);
                            if (diff <= 0) setDay(diff);
                        }}
                        className="absolute inset-0 cursor-pointer opacity-0"
                    />
                </label>
            </div>

            {m && (
                <Link to={m.to} className="flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm ring-1 ring-line hover:bg-slate-100">
                    <span className="min-w-0 flex-1">{m.text}</span>
                    <span className="shrink-0 text-xs font-medium text-brand-700">{m.cta || L('হিসাব →', 'Accounts →')}</span>
                </Link>
            )}

            {isToday && todo}

            {day >= 0 && day !== 7 && <DaySection title={isToday ? L('আজ যা আছে', 'Today') : L('যা আছে', 'Coming')} icon={Clock} rows={comingRows} empty={isToday ? L('আজ আলাদা কিছু নেই', 'Nothing special today') : emptyComing || L('আলাদা কিছু নেই — স্বাভাবিক দিন', 'Nothing special — a normal day')} />}
            {day <= 0 && <DaySection title={L('যা হয়ে গেছে', 'Done')} icon={CheckCircle2} rows={doneRows} empty={isToday ? L('এখনো কিছু হয়নি — হলে নিজে উঠবে', 'Nothing yet — it shows up by itself') : L('এই দিনে কিছু লেখা নেই', 'Nothing recorded on this day')} done />}

            {day === 7 &&
                (week.length ? (
                    week.map((w) => <DaySection key={w.key} title={dayTitle(w.key)} icon={CalendarDays} rows={w.rows} />)
                ) : (
                    <p className="rounded-2xl bg-slate-50 p-4 text-sm text-muted">{L('পরের ৭ দিনে আলাদা কিছু নেই।', 'Nothing special in the next 7 days.')}</p>
                ))}
        </div>
    );
}

/** Top-bar entry to the day page (portal.topExtra): a calendar icon on a phone, "আজ" on a wider screen. */
export function TodayTopLink({ to }) {
    const { L } = useStore();
    return (
        <Link to={to} aria-label={L('আজ', 'Today')} title={L('আজ — কী করতে হবে, কী হলো, কাল কী আছে', 'Today — what to do, what happened, what is tomorrow')} className="flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
            <CalendarDays className="h-5 w-5 text-brand-700" />
            <span className="hidden sm:inline">{L('আজ', 'Today')}</span>
        </Link>
    );
}

/** A titled list of rows; each row opens the page where that work lives. */
export function DaySection({ title, icon: Icon, rows, empty, done }) {
    if (!rows.length && !empty) return null;
    return (
        <Card className="p-4">
            <h2 className="mb-1 flex items-center gap-2 font-semibold">
                <Icon className={cx('h-4 w-4', done ? 'text-emerald-600' : 'text-brand-700')} /> {title}
            </h2>
            {!rows.length ? (
                <p className="py-2 text-sm text-muted">{empty}</p>
            ) : (
                <ul className="divide-y divide-line">
                    {rows.map((r) => {
                        const inner = (
                            <>
                                <r.icon className={cx('h-5 w-5 shrink-0', r.tone === 'red' ? 'text-rose-600' : r.tone === 'amber' ? 'text-amber-600' : done ? 'text-emerald-600' : 'text-brand-700')} />
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-medium">{r.text}</span>
                                    {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
                                </span>
                                {r.to && <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                            </>
                        );
                        return (
                            <li key={r.id}>
                                {r.to ? (
                                    <Link to={r.to} className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-slate-50">
                                        {inner}
                                    </Link>
                                ) : (
                                    <div className="flex min-h-14 items-center gap-3 py-1.5">{inner}</div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Card>
    );
}
