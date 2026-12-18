// One business partner on one page — the frame core uses for Customer / Booking / Lead details
// (resources/js/backend/pages/customers/CustomerProfile.jsx):
//   back link · ONE white head card (initial, name + badge, area / phone, one-tap jobs on the right) ·
//   ONE white tab bar (icon + name, the open one dark) · the open tab's content in cards below.
// Owner 2026-11-26: the loose big pills + floating chips under the name "valo lagse na" — everything now sits in a box,
// like core's Customer Details. The open tab is kept in the link (?tab=) so Back / a shared link opens the same place.
// Phone: the head card stacks (jobs as 4 tiles), the tab bar is one line that scrolls sideways (nothing hidden under
// "আরও"), the open tab scrolled into view.
// Used by: supplier → one pharmacy (portals/supplier/PharmacyProfile.jsx) · pharmacy → one supplier (portals/pharmacy/SupplierProfile.jsx).

import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTab } from '../portals/admin/common';
import { digits, cx, lx } from '../lib/format';

/**
 * back: { to, label } · title / subtitle · badge · initial (one letter in the round box) · actions: the one-tap jobs ·
 * summary: optional block above the tabs · tabs: [{ value, label, icon?, count? }] · children: (tab) => the open tab
 */
export default function PartyProfile({ back, title, subtitle, badge, initial, summary, tabs, children, actions, actionCols = 4, first }) {
    const [tab, setTab] = useTab(first || tabs[0]?.value);
    const open = tabs.some((t) => t.value === tab) ? tab : tabs[0]?.value;
    const barRef = useRef(null);
    useEffect(() => {
        const el = barRef.current?.querySelector('[aria-selected="true"]');
        const bar = barRef.current;
        if (el && bar && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: el.offsetLeft - (bar.clientWidth - el.clientWidth) / 2, behavior: 'smooth' });
    }, [open]);
    return (
        <div className="space-y-3">
            {back && (
                <Link to={back.to} className="-ml-1 inline-flex min-h-9 items-center gap-1 rounded-lg px-1 text-sm text-muted hover:text-ink">
                    <ArrowLeft className="h-4 w-4" /> {back.label}
                </Link>
            )}
            <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-line sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                    {initial && <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100 text-lg font-semibold text-brand-800">{initial}</span>}
                    <div className="min-w-0">
                        <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
                            {/* phone: the full name on up to 2 lines ("Rahman Medicine Distribution" was cut); wider: one line */}
                            <span className="line-clamp-2 min-w-0 break-words sm:line-clamp-1">{title}</span>
                            {badge}
                        </h1>
                        {subtitle && <div className="mt-0.5 text-sm text-muted">{subtitle}</div>}
                    </div>
                </div>
                {actions && <div className={cx('grid gap-2 sm:flex sm:shrink-0 sm:flex-wrap sm:justify-end', actionCols === 5 ? 'grid-cols-5' : 'grid-cols-4')}>{actions}</div>}
            </div>
            {summary}
            {/* one bar for all tabs — every tab in sight (no "আরও +৩", the owner did not read hidden choices) */}
            <div ref={barRef} role="tablist" aria-label={lx('অংশ', 'Sections')} className="no-scrollbar flex gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 ring-1 ring-line">
                {tabs.map((t) => {
                    const on = t.value === open;
                    return (
                        <button
                            key={t.value}
                            type="button"
                            role="tab"
                            aria-selected={on}
                            onClick={() => setTab(t.value)}
                            className={cx('inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-medium transition', on ? 'bg-ink text-white' : 'text-slate-600 hover:bg-slate-100')}
                        >
                            {t.icon && <t.icon className="h-4 w-4" />}
                            {t.label}
                            {t.count != null && <span className={cx('rounded-full px-1.5 text-xs tabular-nums', on ? 'bg-white/20' : 'bg-slate-100')}>{digits(t.count)}</span>}
                        </button>
                    );
                })}
            </div>
            <section className="space-y-3">{children(open)}</section>
        </div>
    );
}
