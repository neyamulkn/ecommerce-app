// "How many" numbers under a page header (owner 2026-11-26).
// Laptop (sm+): separate cards — ● label, big number, one small line that says what to do (like core's Visa dashboard).
// Phone: one slim strip — number + label only, so the list stays near the top (short app-like pages).
// items: [{ key, label, value, tone?: 'default'|'green'|'red'|'amber'|'brand', sub?, subTo?, onClick?, active? }]
// onClick = the number area filters the list below; subTo / onSubClick = the small line is its own link or job
// (never nested in the button). Rule: only numbers that lead to a job today — no "nice to know" cards.
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cx } from '../lib/format';

// phone has no dot (no room) → the number carries the colour; laptop: dot carries it, number stays ink
const NUM = { default: 'text-ink', brand: 'text-brand-700', green: 'text-emerald-700 sm:text-ink', red: 'text-rose-700', amber: 'text-amber-700 sm:text-ink' };
const DOT = { default: 'bg-slate-400', brand: 'bg-brand-600', green: 'bg-emerald-500', red: 'bg-rose-500', amber: 'bg-amber-500' };

export default function TotalsBar({ items, className, ...rest }) {
    const list = items.filter(Boolean);
    return (
        <div
            className={cx(
                'mb-3 grid overflow-hidden rounded-2xl border border-line bg-white shadow-card',
                'sm:gap-3 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent sm:shadow-none',
                className,
            )}
            style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
            {...rest}
        >
            {list.map((x, i) => {
                const Main = x.onClick ? 'button' : 'div';
                const tone = x.tone || 'default';
                return (
                    <div
                        key={x.key}
                        className={cx(
                            'relative flex min-w-0 flex-col',
                            i > 0 && 'border-l border-line',
                            'sm:rounded-2xl sm:border sm:border-line sm:bg-white sm:shadow-card',
                            x.active && 'bg-brand-50/70 sm:bg-brand-50/50 sm:ring-2 sm:ring-brand-100',
                        )}
                    >
                        <Main
                            type={x.onClick ? 'button' : undefined}
                            onClick={x.onClick}
                            aria-pressed={x.onClick ? !!x.active : undefined}
                            className={cx(
                                'flex min-w-0 flex-1 flex-col px-2.5 py-2.5 text-left sm:items-center sm:px-4 sm:pb-1 sm:pt-3.5 sm:text-center',
                                x.onClick && 'transition hover:bg-brand-50/60 sm:rounded-t-2xl',
                            )}
                        >
                            {/* phone: number on top; laptop: ● label on top */}
                            <span className={cx('order-1 truncate text-lg font-semibold leading-tight tabular-nums sm:order-2 sm:mt-1 sm:text-[1.7rem]', NUM[tone])}>{x.value}</span>
                            <span className="order-2 mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted sm:order-1 sm:mt-0 sm:text-sm">
                                <span className={cx('hidden h-2 w-2 shrink-0 rounded-full sm:block', DOT[tone])} aria-hidden />
                                <span className="line-clamp-2 leading-snug sm:truncate">{x.label}</span>
                            </span>
                        </Main>
                        {x.sub &&
                            (x.onSubClick ? (
                                <button type="button" onClick={x.onSubClick} className="hidden min-h-9 items-center justify-center gap-0.5 truncate px-3 pb-3 text-[13px] font-medium text-brand-700 hover:underline sm:flex">
                                    {x.sub} <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                                </button>
                            ) : x.subTo ? (
                                <Link to={x.subTo} className="hidden min-h-9 items-center justify-center gap-0.5 truncate px-3 pb-3 text-[13px] font-medium text-brand-700 hover:underline sm:flex">
                                    {x.sub} <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                                </Link>
                            ) : (
                                <span className="hidden min-h-9 items-center justify-center truncate px-3 pb-3 text-[13px] text-muted sm:flex">{x.sub}</span>
                            ))}
                        {x.active && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-brand-600 sm:hidden" aria-hidden />}
                    </div>
                );
            })}
        </div>
    );
}
