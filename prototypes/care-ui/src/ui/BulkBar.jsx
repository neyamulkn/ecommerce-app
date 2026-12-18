// Bulk action bar — appears only while rows are ticked (owner 2026-11-25: ticks always on, bar at the BOTTOM).
// Same props as core resources/js/backend/components/bulk-actions/BulkActions.jsx (actions / selectedIds / onClear /
// can / entityName) so the real build can swap it; core's bar sits on top of the toolbar — this one floats under the
// list (sticky), because on a long list a top bar scrolls away and on phones the thumb is at the bottom.
//   <BulkBar entityName="জন" selectedIds={ids} total={list.length} onSelectAll={…} onClear={…}
//            actions={[{ key, label, icon, variant: 'danger', permission, more?, handler: ({ selectedIds }) => … }]} />
// At most 2 actions show as buttons (the danger one last, red); the rest — or any with `more: true` — go under "আরও ▾".
// On phones the buttons show only the icon + a short label. A handler does its own confirm (it knows what will be
// skipped and why) and returns true to clear the selection.

import { useEffect } from 'react';
import { ChevronDown, MoreHorizontal, X } from 'lucide-react';
import useCan from '../lib/useCan';
import { cx, digits as numText, lx } from '../lib/format';
import { Menu } from './overlays/Popover';

const btn = 'press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-medium disabled:opacity-40 sm:px-4';

export default function BulkBar({ actions = [], selectedIds = [], onClear, entityName = lx('টা', 'items'), total, onSelectAll, summary, className }) {
    const can = useCan();
    const list = actions.filter((a) => a && a.visible !== false && can(a.permission));
    const count = selectedIds.length;
    // Esc clears the ticks (PC)
    useEffect(() => {
        if (!count) return undefined;
        const onKey = (e) => e.key === 'Escape' && !document.querySelector('[role="dialog"], [role="menu"]') && onClear?.();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [count, onClear]);
    if (!count || !list.length) return null;
    const run = async (a) => (await a.handler({ selectedIds, action: a })) && onClear?.();
    // the danger action always stays a button; up to one more beside it; the rest go to "আরও"
    const danger = list.filter((a) => a.variant === 'danger' && !a.more);
    const plain = list.filter((a) => a.variant !== 'danger' && !a.more);
    const shown = [...plain.slice(0, Math.max(0, 2 - danger.length)), ...danger];
    const more = list.filter((a) => !shown.includes(a));
    return (
        <div className={cx('pointer-events-none sticky bottom-20 z-20 mt-3 flex justify-center lg:bottom-4', className)}>
            <div role="region" aria-label={lx('বাছাই করা', 'Selected')} className="anim-rise pointer-events-auto flex w-full max-w-2xl items-center gap-1.5 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-brand-200 sm:gap-2 sm:p-2">
                <button type="button" onClick={onClear} aria-label={lx('বাছাই বাদ দিন', 'Clear selection')} title={lx('বাছাই বাদ দিন (Esc)', 'Clear selection (Esc)')} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100">
                    <X className="h-5 w-5" />
                </button>
                <div className="min-w-[4.5rem] flex-1 whitespace-nowrap leading-tight">
                    <div className="truncate font-semibold">
                        {numText(count)} {entityName}
                        {summary ? <span className="font-normal text-muted"> · {summary}</span> : null}
                    </div>
                    {onSelectAll && total > count ? (
                        <button type="button" onClick={onSelectAll} className="max-w-full truncate text-xs font-medium text-brand-700 hover:underline">
                            {lx('সব', 'All')} {numText(total)} {entityName}
                        </button>
                    ) : (
                        <div className="text-xs text-muted">{lx('বাছাই', 'selected')}</div>
                    )}
                </div>
                {more.length > 0 && (
                    <Menu
                        title={lx('আরও কাজ', 'More actions')}
                        width={230}
                        placement="top-end"
                        items={more.map((a) => ({ key: a.key, icon: a.icon, label: a.label, danger: a.variant === 'danger', disabled: a.disabled, onSelect: () => run(a) }))}
                        trigger={({ ref, props, open }) => (
                            // phone: just ⋯ (room for the count); PC: "আরও ▾"
                            <button ref={ref} type="button" {...props} aria-expanded={open} aria-label={lx('আরও কাজ', 'More actions')} className={cx(btn, 'w-10 justify-center bg-slate-100 px-0 text-slate-700 hover:bg-slate-200 sm:w-auto sm:px-4')}>
                                <MoreHorizontal className="h-5 w-5 sm:hidden" />
                                <span className="hidden items-center gap-1 sm:inline-flex">
                                    {lx('আরও', 'More')} <ChevronDown className="h-4 w-4" />
                                </span>
                            </button>
                        )}
                    />
                )}
                {shown.map((a) => {
                    const Icon = a.icon;
                    return (
                        <button
                            key={a.key}
                            type="button"
                            disabled={a.disabled}
                            title={a.label}
                            aria-label={a.label}
                            onClick={() => run(a)}
                            className={cx(btn, a.variant === 'danger' ? 'bg-rose-600 text-white hover:bg-rose-700' : 'bg-brand-50 text-brand-800 hover:bg-brand-100')}
                        >
                            {Icon && <Icon className="h-4 w-4" />}
                            {/* phone: the red (danger) button keeps its word; the others show only the icon when there is no room */}
                            {/* `short` = the phone word, the full label from sm up */}
                            <span className={cx(a.variant !== 'danger' && Icon && shown.length + (more.length ? 1 : 0) > 1 && 'hidden sm:inline')}>
                                {a.short ? (
                                    <>
                                        <span className="sm:hidden">{a.short}</span>
                                        <span className="hidden sm:inline">{a.label}</span>
                                    </>
                                ) : (
                                    a.label
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
