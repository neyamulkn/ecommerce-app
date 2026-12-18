// Row actions for every table (owner 2026-11-23, same as core /admin/crm/leads): "দেখুন" first, then the rest —
// 2+ extra actions go under ⋮ (a menu), a single extra action shows as its own small button. Hidden / not-allowed
// actions are simply left out by the page (pass `false`), so the ⋮ never opens an empty or one-line menu.
//   <RowActions onView={() => open(id)} items={[{ key, label, icon, onSelect, danger?, disabled?, hint? }, false, …]} />
// Clicks never reach the row (the row itself may also open the same drawer).

import { Eye, MoreVertical } from 'lucide-react';
import { Menu } from './overlays/Popover';
import { cx, lx } from '../lib/format';

const btn = 'inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ring-1 transition';

export default function RowActions({ onView, viewLabel, viewIcon: ViewIcon = Eye, items = [], className }) {
    const list = items.filter(Boolean);
    const stop = (e) => e.stopPropagation();
    return (
        <div className={cx('flex items-center justify-end gap-1.5', className)} onClick={stop} onKeyDown={stop}>
            {onView && (
                <button type="button" onClick={onView} className={cx(btn, 'bg-emerald-50 text-emerald-800 ring-emerald-200 hover:bg-emerald-100')}>
                    <ViewIcon className="h-3.5 w-3.5" /> {viewLabel || lx('দেখুন', 'View')}
                </button>
            )}
            {list.length === 1 && (
                <button type="button" onClick={list[0].onSelect} disabled={list[0].disabled} title={list[0].hint} className={cx(btn, list[0].danger ? 'text-rose-700 ring-rose-200 hover:bg-rose-50' : 'bg-white text-slate-700 ring-line hover:bg-slate-50', 'disabled:opacity-40')}>
                    {list[0].icon && (() => { const I = list[0].icon; return <I className="h-3.5 w-3.5" />; })()}
                    {list[0].label}
                </button>
            )}
            {list.length > 1 && (
                <Menu
                    title={lx('আরও', 'More')}
                    width={220}
                    items={list}
                    trigger={({ ref, props, open }) => (
                        <button ref={ref} type="button" {...props} aria-label={lx('আরও', 'More')} aria-expanded={open} className={cx(btn, 'w-8 justify-center px-0 bg-white text-slate-600 ring-line hover:bg-slate-50')}>
                            <MoreVertical className="h-4 w-4" />
                        </button>
                    )}
                />
            )}
        </div>
    );
}
