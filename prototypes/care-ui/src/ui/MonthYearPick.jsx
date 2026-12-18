// মেয়াদের ঘর — an "MM/YY" box that opens a small month + year picker when tapped (calendar icon inside the box).
// Typing still works (০৪২৮ → 04/28): on a computer the cursor stays in the box while the picker is open; reaching the
// box with Tab does not open it, so the keyboard flow of the memo table is unchanged. On a phone the picker is a bottom
// sheet. Medicine boxes and memos print expiry as month / year only, so there is no day. Past months are off (expired
// goods are never bought); an empty box opens two years ahead (most new stock expires in 2–3 years).

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover } from './kit';
import { cx, digits, lx } from '../lib/format';

/**
 * The box as people type it: digits only (Bangla digits too), the "/" comes by itself — "0428" → "04/28",
 * "042028" → "04/2028". Pharmacy purchase + supplier stock-in use the same one.
 */
export const expMask = (v) => {
    const d = String(v || '')
        .replace(/[০-৯]/g, (x) => '০১২৩৪৫৬৭৮৯'.indexOf(x))
        .replace(/\D/g, '')
        .slice(0, 6);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

/** "04/28" / "4/2028" → last day of that month (ISO), '' if not a real month. Boxes print expiry as MM/YY. */
export const expIso = (text) => {
    const m = /^(\d{1,2})\/(\d{2}|\d{4})$/.exec(String(text || '').trim());
    if (!m || +m[1] < 1 || +m[1] > 12) return '';
    const y = m[2].length === 2 ? 2000 + +m[2] : +m[2];
    const last = new Date(y, +m[1], 0);
    return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
};

const MONTHS = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const bn = (n) => digits(n); // follows the app language

/**
 * value: "MM/YY" text · onChange(text) — typed text (mask it yourself) or a picked "MM/YY"
 * inputRef: optional ref to the input (e.g. to focus it) · className: wrapper · inputClassName: the input
 */
export default function MonthYearPick({ value, onChange, label = lx('মেয়াদ বাছুন', 'Pick expiry'), inputRef, className, inputClassName, placeholder = 'MM/YY', 'aria-label': ariaLabel }) {
    const now = new Date();
    const thisYear = now.getFullYear();
    const m = /^(\d{1,2})\/(\d{2}|\d{4})$/.exec(String(value || '').trim());
    const selM = m ? Number(m[1]) : null;
    const selY = m ? (m[2].length === 2 ? 2000 + Number(m[2]) : Number(m[2])) : null;
    const [year, setYear] = useState(selY || thisYear + 2);
    useEffect(() => {
        if (selY) setYear(selY); // typed 0429 → the picker shows 2029
    }, [selY]);
    const own = useRef(null);
    // computer: keep the cursor in the box (typing works with the picker open) · phone: the sheet takes focus (no keyboard)
    const phone = typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;
    // A full month/year typed ("0428" → 04/28) closes the picker by itself: on a phone its sheet covers the form's
    // "যোগ" buttons, and a tap meant for them would land on a month and silently change the expiry (field check 2026-11-20).
    const [open, setOpen] = useState(false);
    const typed = (text) => {
        onChange(text);
        // digits only (the box may or may not have the "/" yet): 4 = MMYY, 6 = MMYYYY, with a real month
        const d = String(text)
            .replace(/[০-৯]/g, (x) => '০১২৩৪৫৬৭৮৯'.indexOf(x))
            .replace(/\D/g, '');
        if ((d.length === 4 || d.length === 6) && Number(d.slice(0, 2)) >= 1 && Number(d.slice(0, 2)) <= 12) setOpen(false);
    };
    return (
        <Popover
            open={open}
            onOpenChange={setOpen}
            title={label}
            width={264}
            placement="bottom-end"
            initialFocus={phone ? undefined : own}
            trigger={({ ref, props }) => (
                <div className={cx('relative', className)}>
                    <input
                        {...props}
                        ref={(el) => {
                            ref(el);
                            own.current = el;
                            if (inputRef) inputRef.current = el;
                        }}
                        inputMode="numeric"
                        value={value}
                        placeholder={placeholder}
                        onClick={(e) => (setYear(selY || thisYear + 2), props.onClick?.(e))}
                        onChange={(e) => typed(e.target.value)}
                        className={cx('w-full pr-8', inputClassName)}
                        aria-label={ariaLabel || label}
                        title={lx('চাপ দিলে মাস-বছর বাছাই · লিখেও দিতে পারেন', 'Tap to pick month-year · or type it')}
                    />
                    <CalendarDays className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                </div>
            )}
        >
            {({ close }) => (
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <button
                            type="button"
                            onClick={() => setYear((y) => y - 1)}
                            disabled={year <= thisYear}
                            className="grid h-10 w-10 place-items-center rounded-lg hover:bg-slate-100 disabled:opacity-30"
                            aria-label={lx('আগের বছর', 'Previous year')}
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>
                        <b className="text-base tabular-nums">{bn(year)}</b>
                        <button
                            type="button"
                            onClick={() => setYear((y) => y + 1)}
                            disabled={year >= thisYear + 10}
                            className="grid h-10 w-10 place-items-center rounded-lg hover:bg-slate-100 disabled:opacity-30"
                            aria-label={lx('পরের বছর', 'Next year')}
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                        {lx(MONTHS, MONTHS_EN).map((name, i) => {
                            const past = year === thisYear && i < now.getMonth();
                            const on = selM === i + 1 && selY === year;
                            return (
                                <button
                                    key={name}
                                    type="button"
                                    disabled={past}
                                    onClick={() => {
                                        onChange(`${String(i + 1).padStart(2, '0')}/${String(year).slice(2)}`);
                                        close();
                                    }}
                                    className={cx(
                                        'h-10 rounded-lg text-sm ring-1',
                                        on ? 'bg-brand-700 font-semibold text-white ring-brand-700' : past ? 'text-slate-300 ring-line' : 'ring-line hover:bg-brand-50',
                                    )}
                                    aria-pressed={on}
                                >
                                    {name}
                                </button>
                            );
                        })}
                    </div>
                    <p className="text-[11px] text-muted">{lx('বাক্সে যেমন লেখা: মাস আর বছর। লিখেও দিতে পারেন — ০৪২৮', 'As printed on the box: month and year. You can also type it — 0428')}</p>
                </div>
            )}
        </Popover>
    );
}
