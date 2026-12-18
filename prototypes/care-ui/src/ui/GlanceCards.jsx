// "এক নজরে" count cards for every portal home (owner 2026-11-17: "dashboard deke buja jai kothai ki hosse sob page na
// view kore o — linkable info / count card"). Each card = one page: icon, the number, what it is, one short line; tap →
// that page. Same positions every day (zero turns grey, never disappears) so people learn where to look.
//
// item: { key, to, icon, label, n?, value?, sub?, tone?: 'brand'|'red'|'amber'|'green'|'violet'|'sky', urgent? }
//   n      — the count (0 → grey card with ✓); value — what to show instead of n (money, "বাকি" …)
//   urgent — a small pulsing dot (something waits on a person right now)

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cx, digits, lx } from '../lib/format';

const TONES = {
    brand: { icon: 'bg-brand-50 text-brand-700', num: 'text-brand-800' },
    red: { icon: 'bg-rose-50 text-rose-700', num: 'text-rose-700' },
    amber: { icon: 'bg-amber-50 text-amber-700', num: 'text-amber-800' },
    green: { icon: 'bg-emerald-50 text-emerald-700', num: 'text-emerald-700' },
    violet: { icon: 'bg-violet-50 text-violet-700', num: 'text-violet-800' },
    sky: { icon: 'bg-sky-50 text-sky-700', num: 'text-sky-800' },
    muted: { icon: 'bg-slate-50 text-slate-400', num: 'text-slate-400' },
};

export function GlanceCard({ item, className }) {
    const zero = item.value == null && !item.n;
    const t = TONES[zero ? 'muted' : item.tone || 'brand'];
    const shown = item.value ?? (zero ? '✓' : digits(item.n));
    const Icon = item.icon;
    return (
        <Link
            to={item.to}
            aria-label={`${item.label}: ${zero ? lx('কিছু বাকি নেই', 'Nothing left') : shown}${item.sub ? ` — ${item.sub}` : ''}`}
            className={cx('press lift group relative flex min-h-24 flex-col rounded-2xl p-3 shadow-card ring-1 transition hover:ring-brand-300', zero ? 'bg-slate-50/60 ring-line/70' : 'bg-white ring-line', className)}
        >
            <span className="flex items-center gap-2.5">
                <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', t.icon)}>{Icon && <Icon className="h-[18px] w-[18px]" />}</span>
                <span className={cx('min-w-0 flex-1 truncate font-semibold leading-none tabular-nums', String(shown).length > 6 ? 'text-lg' : 'text-2xl', t.num)}>{shown}</span>
                {item.urgent && !zero ? (
                    <span className="pulse-ring h-2 w-2 shrink-0 rounded-full bg-rose-500" aria-hidden="true" />
                ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-brand-600" aria-hidden="true" />
                )}
            </span>
            <span className={cx('mt-2 line-clamp-2 text-[13px] font-medium leading-snug', zero && 'text-muted')}>{item.label}</span>
            {item.sub && <span className="mt-0.5 truncate text-xs text-muted">{item.sub}</span>}
        </Link>
    );
}

/**
 * Grid of GlanceCards. `max`: show the first N, the rest behind "আরও N" (caller orders the list — open work first).
 * `done`: finished items kept behind "শেষ হয়েছে N" (greyed when opened).
 */
export default function GlanceCards({ items, max, done = [], className, cols = 'grid-cols-2 md:grid-cols-4', ...rest }) {
    const [more, setMore] = useState(false);
    const [showDone, setShowDone] = useState(false);
    const list = items.filter(Boolean);
    const shown = max && !more ? list.slice(0, max) : list;
    const hidden = list.length - shown.length;
    return (
        <div className={className} {...rest}>
            <div className={cx('grid gap-2.5 sm:gap-3', cols)}>
                {shown.map((it) => <GlanceCard key={it.key || it.to + it.label} item={it} />)}
                {showDone && done.map((it) => <GlanceCard key={`d-${it.key || it.to + it.label}`} item={{ ...it, n: 0, value: undefined }} />)}
            </div>
            {(hidden > 0 || (max && more && list.length > max) || done.length > 0) && (
                <div className="mt-1.5 flex flex-wrap gap-x-4">
                    {(hidden > 0 || (more && list.length > max)) && (
                        <button type="button" onClick={() => setMore((v) => !v)} className="min-h-10 text-sm font-medium text-brand-700">
                            {more ? lx('কম দেখান ▴', 'Show less ▴') : lx(`আরও ${digits(hidden)}টা ▾`, `${hidden} more ▾`)}
                        </button>
                    )}
                    {done.length > 0 && (
                        <button type="button" onClick={() => setShowDone((v) => !v)} className="min-h-10 text-sm text-muted">
                            {showDone ? lx('শেষগুলো লুকান', 'Hide finished') : lx(`শেষ হয়েছে ${digits(done.length)}টা`, `${done.length} finished`)}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
