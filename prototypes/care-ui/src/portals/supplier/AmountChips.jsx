// Ready amounts for writing a collection — full due, the part past the shop's credit days, round notes — so the collector
// rarely types a number. Part of the one collection form (CollectForm.jsx → PayFields); overdue = util dueBuckets.
import { useStore } from '../../mock/store';
import { taka, cx } from '../../lib/format';
import { overdueOf } from './util';

export default function AmountChips({ outletId, value, onPick }) {
    const s = useStore();
    if (!outletId) return null;
    const { overdue, total } = overdueOf(s, outletId);
    // no "অর্ধেক" (owner rule, 2026-11-27 — same as the pharmacy sheet): nobody hands over ৳৬,২৫০; round notes they do
    const rounds = [10000, 5000, 2000, 1000].filter((v) => v < total && v !== overdue).slice(0, 2);
    const chips = [total > 0 && [s.L('পুরো', 'Full'), total], overdue > 0 && overdue < total && [s.L('মেয়াদ পার অংশ', 'Overdue part'), overdue], ...rounds.map((v) => [null, v])].filter(Boolean);
    if (!chips.length) return null;
    return (
        <div className="flex flex-wrap gap-1.5">
            {chips.map(([l, v]) => (
                <button key={l || v} type="button" onClick={() => onPick(String(v))} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', Number(value) === v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                    {l ? `${l} ${taka(v)}` : taka(v)}
                </button>
            ))}
        </div>
    );
}
