// Stock → বিক্রির গতি → "রোগীদের চলমান ওষুধ": what this shop's own Rx customers will need in the next 14 days, day by
// day — from their ongoing prescriptions and what they bought here (lib/medCourse.js), not from past-sales averages.
// Long treatments (BP, diabetes …) are the steady part; walk-in sales stay on the other tabs (sales speed).
// No patient names here — only medicine, how many patients, how much and on which days.
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Card, EmptyState } from '../../../ui/kit';
import { cx, digits } from '../../../lib/format';
import { counterRows, courseDemand, courseRows } from '../../../lib/medCourse';
import { shopIdOf } from '../../../lib/shop';

export const DEMAND_DAYS = 14;

export function useCourseDemand(days = DEMAND_DAYS) {
    const st = useStore();
    // only patients who said they will take the rest / next refill from here — a sure part of next weeks' need
    return useMemo(() => courseDemand([...courseRows(st, { pharmacyId: shopIdOf(st), refillFor: shopIdOf(st) }), ...counterRows(st)], days), [st.prescriptions, st.pat_purchases, st.pat_refillSnooze, st.sales_refills, st.medicines, st.pat_carePlans, st.pk_packets]); // eslint-disable-line react-hooks/exhaustive-deps
}

export default function CourseDemand() {
    const st = useStore();
    const nav = useNavigate();
    const rows = useCourseDemand();
    if (!rows.length) return <EmptyState icon={Users} title={st.L('এখনো কেউ রিফিলে হ্যাঁ বলেননি', 'No one has said yes to refill yet')} text={st.L('লম্বা সময়ের ওষুধ বিক্রির পর আসা প্রশ্ন “শেষ হওয়ার আগে জানাব?”-তে হ্যাঁ বললে কবে আবার লাগবে তা এখানে দিন ধরে দেখাবে।', 'After selling a long-term medicine, the app asks “Remind before it runs out?”. When customers say yes, you see here, day by day, when they will need it again.')} />;
    return (
        <div className="space-y-3">
            <p className="text-sm text-muted">
                {st.L(`যাঁরা বিক্রির পর "হ্যাঁ, জানাবেন" বলেছেন (অ্যাপ থাকুক বা না থাকুক) — সামনের ${digits(DEMAND_DAYS)} দিনে তাঁদের কোন ওষুধ কত লাগবে, দিন ধরে। বাকি বিক্রি অন্য ট্যাবে (বিক্রির গতি)।`, `People who said "Yes, remind me" after buying (with or without the app) — which medicine they need and how much in the next ${digits(DEMAND_DAYS)} days, day by day. Other sales are in the other tab (sales speed).`)}
            </p>
            {rows.map((m) => {
                const have = st.stockOf(m.medicineId);
                const short = Math.max(0, m.total - have);
                const peak = Math.max(1, ...m.perDay);
                return (
                    <Card key={m.medicineId} className="p-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <b className="min-w-0 flex-1 truncate">{m.name}</b>
                            <Badge tone={short ? 'red' : 'green'}>{short ? st.L(`${digits(short)} কম পড়বে`, `${digits(short)} short`) : st.L('স্টক যথেষ্ট', 'Enough stock')}</Badge>
                        </div>
                        <div className="mt-0.5 text-xs text-muted">
                            {st.L(`${digits(m.patients)} জন রোগী · ${digits(DEMAND_DAYS)} দিনে লাগবে ${digits(m.total)} · দোকানে আছে ${digits(have)}`, `${digits(m.patients)} patients · need ${digits(m.total)} in ${digits(DEMAND_DAYS)} days · in shop ${digits(have)}`)}
                        </div>
                        {/* day by day (today → 14 days) */}
                        <div className="mt-2 flex h-10 items-end gap-0.5" role="img" aria-label={st.L(`দিন ধরে: ${m.perDay.map((x) => digits(x)).join(', ')}`, `Day by day: ${m.perDay.map((x) => digits(x)).join(', ')}`)}>
                            {m.perDay.map((x, i) => (
                                <span key={i} title={`${i === 0 ? st.L('আজ', 'Today') : st.L(`${digits(i)} দিন পর`, `In ${digits(i)} days`)}: ${digits(x)}`} className={cx('flex-1 rounded-t', x ? 'bg-brand-500' : 'bg-slate-100')} style={{ height: `${Math.max(8, (x / peak) * 100)}%` }} />
                            ))}
                        </div>
                        <div className="mt-0.5 flex justify-between text-[11px] text-muted">
                            <span>{st.L('আজ', 'Today')}</span>
                            <span>{st.L(`${digits(DEMAND_DAYS)} দিন পর`, `In ${digits(DEMAND_DAYS)} days`)}</span>
                        </div>
                    </Card>
                );
            })}
            <Button variant="outline" onClick={() => nav('/pharmacy/buy-list?tab=po')}>
                {st.L('কেনার অর্ডারে যান', 'Go to purchase orders')}
            </Button>
        </div>
    );
}
