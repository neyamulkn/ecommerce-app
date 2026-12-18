// Shared motion + guidance pieces (docs/cross/motion-and-guidance.md). Small on purpose — use these, don't hand-roll.
//   <Skeleton/>     waiting: grey shapes the size of what will come (no layout jump)
//   <CountUp/>      a money/number tile counts up once when it first shows (400 ms, skipped with less motion)
//   <SwapIn k/>     same place, new content: a tab body fades in when `k` changes
//   <CoachMark/>    first visit only: one small bubble next to the main action; "বুঝেছি" or using it once hides it forever
//   attnClass(on)   'attn-once' — the ONE next action glows twice when the page opens (index.css)
//   <HowItWorks/>   a hard page's 3 steps as small pictures (open on first visits, then one folded line)
//   <MoneySplit/>   where the money goes, as one bar ("৳৫০০ → ডাক্তার ৳৪৫০ · দোকান ৳৫০")
// Everything respects "নড়াচড়া কম", reduced motion and weak phones (lib/motion.js + index.css).

import { useEffect, useRef, useState } from 'react';
import { Lightbulb, X, ChevronDown, ArrowRight } from 'lucide-react';
import { cx, getFormatLang, lx } from '../lib/format';
import { motionOff } from '../lib/motion';

/** Grey placeholder rows / cards with the same rough size as the real content. */
export function Skeleton({ rows = 3, cards = 0, className, label = lx('লোড হচ্ছে', 'Loading') }) {
    return (
        <div className={cx('animate-pulse space-y-2.5', className)} aria-busy="true" aria-label={label}>
            {cards > 0 && (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {Array.from({ length: cards }, (_, i) => (
                        <div key={i} className="h-20 rounded-2xl bg-slate-200/60" />
                    ))}
                </div>
            )}
            {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line">
                    <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-200/70" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="h-3.5 w-2/3 rounded bg-slate-200/70" />
                        <div className="h-3 w-1/3 rounded bg-slate-200/50" />
                    </div>
                </div>
            ))}
        </div>
    );
}

/** Counts from 0 to `value` once on first show (then follows changes instantly). `format` turns the number into text. */
export function CountUp({ value, format = (v) => String(v), duration = 400, className }) {
    const target = Number(value) || 0;
    const [shown, setShown] = useState(() => (motionOff() ? target : 0));
    const done = useRef(motionOff());
    useEffect(() => {
        if (done.current) return setShown(target);
        let raf;
        const t0 = performance.now();
        const tick = (t) => {
            const p = Math.min(1, (t - t0) / duration);
            const eased = 1 - (1 - p) ** 3;
            setShown(Math.round(target * eased));
            if (p < 1) raf = requestAnimationFrame(tick);
            else done.current = true;
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target]);
    return <span className={cx('tabular-nums', className)}>{format(shown)}</span>;
}

/** Wrap a tab's body: when `k` changes the new content fades in (150–200 ms). */
export function SwapIn({ k, className, children }) {
    return (
        <div key={k} className={cx('swap-in', className)}>
            {children}
        </div>
    );
}

/** The class for the page's ONE next action (glows twice on open). Pass a condition so it only shows when it matters. */
export const attnClass = (on = true) => (on ? 'attn-once' : '');

/* ---------------------------------------------------------------- "কীভাবে কাজ করে" + money split */

const HOW_KEY = 'care-ui-how';
const readHow = () => {
    try {
        return JSON.parse(localStorage.getItem(HOW_KEY) || '{}');
    } catch {
        return {};
    }
};
const writeHow = (id, patch) => {
    try {
        const all = readHow();
        all[id] = { ...(all[id] || {}), ...patch };
        localStorage.setItem(HOW_KEY, JSON.stringify(all));
    } catch {
        /* private mode — fine */
    }
};

/**
 * "কীভাবে কাজ করে" — the 3 (max 4) steps of a hard page as small pictures, so nobody has to read a help page
 * (docs/cross/motion-and-guidance.md §৫ক). Open on the first 3 visits, then one folded line that still names the steps;
 * the person's own open / close is remembered. `active` (0-based) marks where this item / day stands right now.
 *   <HowItWorks id="expiry-claims" steps={[{ icon: Clock, t: 'মেয়াদ কাছে' }, { icon: Truck, t: 'সাপ্লায়ারকে ফেরত' }, { icon: Receipt, t: 'ক্রেডিট নোট' }]} />
 * One per page, at the top. Real build: the seen / open state per account (GET/PUT /me/ui-hints, same as coach marks).
 */
export function HowItWorks({ id, steps = [], active = -1, title = getFormatLang() === 'en' ? 'How it works' : 'কীভাবে কাজ করে', note, className }) {
    const [open, setOpen] = useState(() => {
        const s = readHow()[id] || {};
        return s.open ?? (s.views || 0) < 3;
    });
    useEffect(() => {
        const s = readHow()[id] || {};
        writeHow(id, { views: (s.views || 0) + 1 });
    }, [id]);
    const toggle = () => {
        writeHow(id, { open: !open });
        setOpen(!open);
    };
    const names = steps.map((s) => s.t).join(' → ');
    return (
        <section aria-label={title} className={cx('mb-3 rounded-2xl bg-white ring-1 ring-line', className)}>
            <button type="button" onClick={toggle} aria-expanded={open} className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left">
                <Lightbulb className="h-4 w-4 shrink-0 text-marigold-600" aria-hidden="true" />
                {/* truncate on the flex child (an inline span cannot truncate): one line ending in "…" before the ▾,
                    instead of the steps running under the chevron on a phone (field check 2026-11-21) */}
                <span className="min-w-0 flex-1 truncate text-[13px]">
                    <b className="font-semibold text-ink">{title}</b>
                    {!open && <span className="ml-1.5 text-muted">· {names}</span>}
                </span>
                <ChevronDown className={cx('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} aria-hidden="true" />
            </button>
            {open && (
                <div className="swap-in px-3 pb-3">
                    <ol className="flex items-start gap-1">
                        {steps.map((s, i) => {
                            const Icon = s.icon;
                            const on = i === active;
                            const done = active > i;
                            return (
                                <li key={s.t} className="flex min-w-0 flex-1 items-start gap-1">
                                    <div className="flex min-w-0 flex-1 flex-col items-center text-center">
                                        <span
                                            className={cx(
                                                'grid h-10 w-10 place-items-center rounded-2xl ring-1 transition-colors',
                                                on ? 'bg-brand-700 text-white ring-brand-700' : done ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-canvas text-brand-700 ring-line',
                                            )}
                                            aria-current={on ? 'step' : undefined}
                                        >
                                            {Icon ? <Icon className="h-5 w-5" aria-hidden="true" /> : <b className="text-sm">{i + 1}</b>}
                                        </span>
                                        <span className={cx('mt-1.5 text-[12px] font-semibold leading-tight', on ? 'text-brand-800' : 'text-ink')}>{s.t}</span>
                                        {s.sub && <span className="mt-0.5 text-[11px] leading-tight text-muted">{s.sub}</span>}
                                    </div>
                                    {i < steps.length - 1 && <ArrowRight className={cx('mt-3 h-4 w-4 shrink-0', done ? 'text-emerald-500' : 'text-slate-300')} aria-hidden="true" />}
                                </li>
                            );
                        })}
                    </ol>
                    {note && <p className="mt-2.5 rounded-xl bg-canvas px-2.5 py-2 text-[12px] leading-snug text-slate-600">{note}</p>}
                </div>
            )}
        </section>
    );
}

const SPLIT_TONE = { brand: 'bg-brand-600', emerald: 'bg-emerald-500', amber: 'bg-amber-400', sky: 'bg-sky-500', slate: 'bg-slate-400', rose: 'bg-rose-500', violet: 'bg-violet-500' };

/**
 * Where the money goes, as one bar — e.g. a chamber fee: ৳৫০০ → ডাক্তার ৳৪৫০ · দোকান ৳৫০. Plain divs (no image, < 1 KB).
 * parts: [{ label, amount, tone }] — amounts in taka; `format` turns a number into "৳…" text (pass the page's taka()).
 */
export function MoneySplit({ parts = [], format = (v) => `৳${v}`, caption, className }) {
    const total = parts.reduce((a, p) => a + (Number(p.amount) || 0), 0) || 1;
    return (
        <figure className={cx('rounded-xl bg-canvas p-2.5', className)}>
            {caption && <figcaption className="mb-1.5 text-[12px] font-semibold text-ink">{caption}</figcaption>}
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                {parts.map((p) => (
                    <span key={p.label} className={cx('h-full', SPLIT_TONE[p.tone] || SPLIT_TONE.brand)} style={{ width: `${((Number(p.amount) || 0) / total) * 100}%` }} />
                ))}
            </div>
            <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
                {parts.map((p) => (
                    <li key={p.label} className="flex items-center gap-1.5">
                        <span className={cx('h-2.5 w-2.5 rounded-sm', SPLIT_TONE[p.tone] || SPLIT_TONE.brand)} aria-hidden="true" />
                        <span className="text-slate-600">{p.label}</span>
                        <b className="tabular-nums text-ink">{format(p.amount)}</b>
                    </li>
                ))}
            </ul>
        </figure>
    );
}

/* ---------------------------------------------------------------- coach marks (first visit, once) */

const SEEN_KEY = 'care-ui-coach-seen';
const readSeen = () => {
    try {
        return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'));
    } catch {
        return new Set();
    }
};
const markSeen = (id) => {
    try {
        const s = readSeen();
        s.add(id);
        localStorage.setItem(SEEN_KEY, JSON.stringify([...s]));
    } catch {
        /* private mode — shows again next visit, harmless */
    }
};
// one bubble on screen at a time: the first mounted wins, the rest wait for a later visit
let activeCoach = null;

/**
 * <CoachMark id="pos-pay" text="এখানে চাপলে টাকা নেওয়া শুরু">…the main button…</CoachMark>
 * Shows a small bubble under (or `above`) the wrapped element on the first visit only. Hides for good on "বুঝেছি",
 * on ✕, or when the wrapped element is used once. `block` = the wrapper takes the full width (for full-width buttons).
 * Real build: seen ids per account (GET/PUT /me/ui-hints) so a new phone doesn't show them again.
 */
/** Top edge of the nearest box that would clip us (an overflow-hidden / scrolling parent), else the window's top. */
const clipTop = (el) => {
    for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p);
        if (/(hidden|auto|scroll|clip)/.test(`${o.overflow}${o.overflowY}`)) return Math.max(0, p.getBoundingClientRect().top);
    }
    return 0;
};

export function CoachMark({ id, text, title, above: wantAbove = false, block = false, align = 'left', className, children }) {
    const [show, setShow] = useState(false);
    // "above" only when there is room: near the top of the POS (no banner) the tip was cut off and only "বুঝেছি"
    // showed — then it opens below instead (owner 2026-11-23)
    const anchorRef = useRef(null);
    const noteRef = useRef(null);
    const [above, setAbove] = useState(wantAbove);
    useEffect(() => {
        if (!show || !wantAbove) return;
        const a = anchorRef.current;
        const n = noteRef.current;
        if (!a || !n) return;
        const room = a.getBoundingClientRect().top - clipTop(a);
        setAbove(room >= n.offsetHeight + 12);
    }, [show, wantAbove]);
    useEffect(() => {
        if (readSeen().has(id) || (activeCoach && activeCoach !== id)) return undefined;
        activeCoach = id;
        setShow(true);
        return () => {
            if (activeCoach === id) activeCoach = null;
        };
    }, [id]);
    const close = () => {
        markSeen(id);
        setShow(false);
        if (activeCoach === id) activeCoach = null;
    };
    return (
        <span ref={anchorRef} className={cx('relative', block ? 'block' : 'inline-block', className)} onClickCapture={show ? close : undefined}>
            {children}
            {show && (
                <span
                    ref={noteRef}
                    role="note"
                    className={cx(
                        'coach-in absolute z-40 w-64 max-w-[78vw] rounded-2xl bg-ink p-3 text-left text-[13px] leading-snug text-white shadow-xl',
                        above ? 'bottom-full mb-2.5' : 'top-full mt-2.5',
                        align === 'right' ? 'right-0' : 'left-0',
                    )}
                    onClickCapture={(e) => e.stopPropagation()}
                >
                    <span className={cx('absolute h-3 w-3 rotate-45 bg-ink', above ? '-bottom-1.5' : '-top-1.5', align === 'right' ? 'right-5' : 'left-5')} aria-hidden="true" />
                    <span className="relative flex items-start gap-2">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-marigold-300" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                            {title && <b className="block">{title}</b>}
                            {text}
                        </span>
                        <button type="button" onClick={close} aria-label={lx('বন্ধ করুন', 'Close')} className="-m-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10">
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </span>
                    <button type="button" onClick={close} className="relative mt-2 h-8 rounded-lg bg-white/15 px-3 text-xs font-semibold hover:bg-white/25">
                        {getFormatLang() === 'en' ? 'Got it' : 'বুঝেছি'}
                    </button>
                </span>
            )}
        </span>
    );
}
