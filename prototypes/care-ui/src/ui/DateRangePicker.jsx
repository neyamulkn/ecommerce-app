// One range calendar for every "তারিখ বাছুন" (owner 2026-11-24: core's DateRangeInput — /admin/crm/leads "Created Date" —
// "but better, every device"). What it adds over core's:
//   - dates in English (owner: "BD-তে তারিখ ইংরেজিতেই পড়ে / ফিল্টার করে") — month names, digits, Su–Sa heads; the words
//     around them (quick picks, buttons, the footer line) in Bangla
//   - quick picks inside the calendar: আজ · গতকাল · শেষ ৭ দিন · শেষ ৩০ দিন · এই মাস · গত মাস (one tap = done)
//   - laptop: two months side by side; tablet / phone: one month, full-width day cells (≥ 40px), bottom sheet on phones
//   - while picking, the range is previewed under the mouse; the footer says "১০ নভে – ২২ নভে · ১৩ দিন"
//   - days after `max` (default today) cannot be picked — reports never have tomorrow's numbers
//   - "ঠিক আছে" applies, "বাদ দিন" clears; a one-day range is fine (tap the same day twice, or ঠিক আছে after one tap)
// Real build: port this back to core (resources/js/backend/components/input/DateRangeInput.jsx) as the shared picker.
//
//   <DateRangePicker value={{ from, to }} onChange={({ from, to }) => …} max="2026-11-24" placeholder="তারিখ বাছুন" />
//   page quick picks (owner 2026-11-24: "কবেকার" itself opens the calendar — one control, not a menu + a date box):
//   <DateRangePicker quick={[{ key: 'today', label: 'আজ' }, …]} quickValue={preset} onQuick={(k) => …} text="কবেকার: এই মাস" … />
//   autoOpen — open as soon as it appears (a list filter's "তারিখ বাছুন" opens the calendar at once)

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Popover } from './overlays/Popover';
import { cx, digits, lx } from '../lib/format';

const pad = (n) => String(n).padStart(2, '0');
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (k) => (k ? new Date(`${k}T00:00:00`) : null);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const today = () => {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
};
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']; // Sunday first, like core and printed calendars
const monthTitle = (d) => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const short = (k) => (k ? parse(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');
const shortY = (k) => (k ? parse(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5) + 1;

function presets(maxKey) {
    const t = parse(maxKey) || today();
    const m0 = new Date(t.getFullYear(), t.getMonth(), 1);
    const p0 = new Date(t.getFullYear(), t.getMonth() - 1, 1);
    const p1 = new Date(t.getFullYear(), t.getMonth(), 0);
    return [
        { label: lx('আজ', 'Today'), from: key(t), to: key(t) },
        { label: lx('গতকাল', 'Yesterday'), from: key(addDays(t, -1)), to: key(addDays(t, -1)) },
        { label: lx('শেষ ৭ দিন', 'Last 7 days'), from: key(addDays(t, -6)), to: key(t) },
        { label: lx('শেষ ৩০ দিন', 'Last 30 days'), from: key(addDays(t, -29)), to: key(t) },
        { label: lx('এই মাস', 'This month'), from: key(m0), to: key(t) },
        { label: lx('গত মাস', 'Last month'), from: key(p0), to: key(p1) },
    ];
}

/** 6 rows × 7 days for the month of `first`, Sunday first; null = a day outside the month */
function weeks(first) {
    const lead = first.getDay(); // Sun = 0
    const start = addDays(first, -lead);
    return Array.from({ length: 42 }, (_, i) => {
        const d = addDays(start, i);
        return d.getMonth() === first.getMonth() ? d : null;
    });
}

function Month({ first, from, to, hover, maxKey, minKey, onDay, onHover }) {
    const cells = weeks(first);
    const end = to || (from && hover && hover >= from ? hover : null); // preview while picking the second day
    return (
        <div className="min-w-0 flex-1">
            <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-muted">
                {DAYS.map((d) => (
                    <div key={d} className="py-1.5">
                        {d}
                    </div>
                ))}
            </div>
            <div className="grid grid-cols-7" onMouseLeave={() => onHover(null)}>
                {cells.map((d, i) => {
                    if (!d) return <div key={i} className="h-10" />;
                    const k = key(d);
                    const off = (maxKey && k > maxKey) || (minKey && k < minKey);
                    const isFrom = k === from;
                    const isTo = k === end;
                    const inside = from && end && k > from && k < end;
                    const isToday = k === key(today());
                    return (
                        <div key={k} className={cx('relative h-10', inside && 'bg-brand-50', isFrom && end && end !== from && 'rounded-l-full bg-brand-50', isTo && from !== end && 'rounded-r-full bg-brand-50')}>
                            <button
                                type="button"
                                disabled={off}
                                onClick={() => onDay(k)}
                                onMouseEnter={() => onHover(k)}
                                aria-pressed={isFrom || isTo}
                                aria-label={d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                                className={cx(
                                    'mx-auto grid h-10 w-10 place-items-center rounded-full text-sm tabular-nums transition',
                                    off ? 'cursor-not-allowed text-slate-300' : 'hover:bg-brand-100',
                                    (isFrom || isTo) && 'bg-brand-700 font-semibold text-white hover:bg-brand-700',
                                    !isFrom && !isTo && isToday && 'font-semibold text-brand-700 ring-1 ring-brand-300',
                                )}
                            >
                                {d.getDate()}
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default function DateRangePicker({ value, onChange, max, min, placeholder = lx('তারিখ বাছুন', 'Pick a date'), label = lx('তারিখ', 'Date'), className, quick: pageQuick, quickValue, onQuick, text: textProp, active, autoOpen = false, onOpened }) {
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (autoOpen) (setOpen(true), onOpened?.()); // after mount, so the button is there to anchor to
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    const maxKey = max === undefined ? key(today()) : max || null;
    const [draft, setDraft] = useState({ from: value?.from || '', to: value?.to || '' });
    const [hover, setHover] = useState(null);
    const [view, setView] = useState(() => {
        const d = parse(value?.to || value?.from) || today();
        return new Date(d.getFullYear(), d.getMonth(), 1);
    });
    const quick = useMemo(() => presets(maxKey), [maxKey, lx('bn', 'en')]); // eslint-disable-line react-hooks/exhaustive-deps
    const has = value?.from || value?.to;
    const text = textProp ?? (has ? (value.from === value.to || !value.to ? shortY(value.from) : `${short(value.from)} – ${shortY(value.to)}`) : placeholder);
    const lit = active ?? has; // the button looks "set"
    const prevMonth = new Date(view.getFullYear(), view.getMonth() - 1, 1);
    const canNext = !maxKey || key(new Date(view.getFullYear(), view.getMonth() + 1, 1)) <= maxKey;

    const onDay = (k) => {
        // first tap = start (a one-day range already); second tap = end (before the start → they swap)
        if (!draft.from || draft.to) return setDraft({ from: k, to: '' });
        setDraft(k < draft.from ? { from: k, to: draft.from } : { from: draft.from, to: k });
    };
    const reset = () => setDraft({ from: value?.from || '', to: value?.to || '' });
    const apply = (close, r = draft) => {
        if (!r.from) return close();
        onChange?.({ from: r.from, to: r.to || r.from });
        close();
    };
    const summary = draft.from ? (draft.to && draft.to !== draft.from ? `${short(draft.from)} – ${short(draft.to)} · ${digits(daysBetween(draft.from, draft.to))} ${lx('দিন', 'days')}` : `${short(draft.from)} · ${lx('১ দিন — শেষের দিনও বাছতে পারেন', '1 day — you can pick an end day too')}`) : lx('শুরুর দিনে চাপুন', 'Tap the start day');

    return (
        <Popover
            title={label}
            placement="bottom-start"
            width={660}
            className="max-w-[min(660px,calc(100vw-16px))]!" /* the calendar needs more than Popover's usual 320px cap */
            sheetMaxH="88vh"
            data-nested-layer=""
            open={open}
            onOpenChange={(o) => (setOpen(o), o && (reset(), setView(new Date((parse(value?.to || value?.from) || today()).getFullYear(), (parse(value?.to || value?.from) || today()).getMonth(), 1))))}
            trigger={({ ref, props, open }) => (
                <button
                    ref={ref}
                    type="button"
                    {...props}
                    aria-expanded={open}
                    className={cx('inline-flex h-10 min-w-0 items-center gap-2 rounded-xl border bg-white px-3 text-sm', lit ? 'border-brand-500 text-brand-800' : 'border-line text-muted', className)}
                >
                    <CalendarDays className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 truncate">{text}</span>
                </button>
            )}
            footer={({ close }) => (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 text-sm text-muted">{summary}</span>
                    {(draft.from || has) && (
                        <button type="button" onClick={() => (setDraft({ from: '', to: '' }), onChange?.({ from: '', to: '' }), close())} className="inline-flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm text-muted hover:bg-slate-50">
                            <X className="h-4 w-4" /> {lx('বাদ দিন', 'Clear')}
                        </button>
                    )}
                    <button type="button" disabled={!draft.from} onClick={() => apply(close)} className="min-h-10 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-40">
                        {lx('ঠিক আছে', 'OK')}
                    </button>
                </div>
            )}
        >
            {({ close }) => (
                <div className="flex flex-col gap-3 md:flex-row">
                    {/* quick picks — one tap applies (a row that scrolls on phones, a column on laptops) */}
                    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 md:mx-0 md:w-32 md:shrink-0 md:flex-col md:overflow-visible md:border-r md:border-line md:px-0 md:pr-3">
                        {pageQuick
                            ? pageQuick.map((q) => (
                                  <button key={q.key} type="button" onClick={() => (onQuick?.(q.key), close())} className={cx('min-h-10 shrink-0 rounded-xl px-3 text-left text-sm', quickValue === q.key ? 'bg-brand-700 font-semibold text-white' : 'bg-slate-50 hover:bg-brand-50 md:bg-transparent')}>
                                      {q.label}
                                  </button>
                              ))
                            : quick.map((q) => {
                            const on = draft.from === q.from && (draft.to || draft.from) === q.to;
                            return (
                                <button key={q.label} type="button" onClick={() => (setDraft(q), apply(close, q))} className={cx('min-h-10 shrink-0 rounded-xl px-3 text-left text-sm', on ? 'bg-brand-700 font-semibold text-white' : 'bg-slate-50 hover:bg-brand-50 md:bg-transparent')}>
                                    {q.label}
                                </button>
                            );
                        })}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-2">
                            <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))} aria-label={lx('আগের মাস', 'Previous month')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-100">
                                <ChevronLeft className="h-4 w-4" />
                            </button>
                            {/* laptop: two titles over two months; phone / tablet: one */}
                            <div className="grid flex-1 text-center text-sm font-semibold md:grid-cols-2">
                                <span className="hidden md:block">{monthTitle(prevMonth)}</span>
                                <span>{monthTitle(view)}</span>
                            </div>
                            <button type="button" disabled={!canNext} onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))} aria-label={lx('পরের মাস', 'Next month')} className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-100 disabled:opacity-30">
                                <ChevronRight className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="flex gap-4">
                            <div className="hidden min-w-0 flex-1 md:block">
                                <Month first={prevMonth} from={draft.from} to={draft.to} hover={hover} maxKey={maxKey} minKey={min} onDay={onDay} onHover={setHover} />
                            </div>
                            <Month first={view} from={draft.from} to={draft.to} hover={hover} maxKey={maxKey} minKey={min} onDay={onDay} onHover={setHover} />
                        </div>
                    </div>
                </div>
            )}
        </Popover>
    );
}
