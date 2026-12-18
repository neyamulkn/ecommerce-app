// আজ (pharmacy) — the shared day page (ui/DayPage.jsx) with the shop's own rows: the home checklist on today,
// what happened (dayEvents.doneOn) and what is coming (dayEvents.comingOn). Nothing is typed here.

import { useStore } from '../../mock/store';
import { accessOf } from '../../mock/slices/session';
import { taka } from '../../lib/format';
import DayPage from '../../ui/DayPage';
import { computePnl } from './F_engine';
import { TodayTasks, useKpis } from './Dashboard';
// not "./today" — on Windows that name would also match this file (Today.jsx); the engine lives in dayEvents.js
import { comingOn, doneOn } from './dayEvents';

export default function Today() {
    const st = useStore();
    const { L } = st;
    const k = useKpis();
    const acc = accessOf(st);
    const seeMoney = acc.can?.('view_cost') ?? true;
    const money = (key) => {
        if (!seeMoney) return null;
        const P = computePnl(st, { from: key, to: key }, { outlet: 'all' });
        return {
            to: '/pharmacy/finance?tab=ledger',
            cta: L('দিনের হিসাব →', 'Day account →'),
            text: (
                <>
                    {/* each "label amount" pair stays on one line — a phone never shows "লাভ −" / "৳৮১৬" split */}
                    <span className="whitespace-nowrap">{L('বিক্রি', 'Sales')} <b>{taka(Math.round(P.net))}</b></span> · <span className="whitespace-nowrap">{L('খরচ', 'Expenses')} <b>{taka(Math.round(P.expenses.total))}</b></span> ·{' '}
                    <span className="whitespace-nowrap">{L('লাভ', 'Profit')} <b className={P.netOp >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{taka(Math.round(P.netOp))}</b></span>
                </>
            ),
        };
    };
    return <DayPage done={(key) => doneOn(st, key)} coming={(key) => comingOn(st, key)} money={money} todo={<TodayTasks k={k} role={acc.role} full />} />;
}
