// "আপনার প্ল্যান" — one small card per portal (doctor Earnings, provider dashboard, patient Me, pharmacy Settings):
// what's included in one line, what you'd save, one-tap upgrade. Prices and lines come from Admin → "ফি ও প্ল্যান".
// The caller handles the upgrade (doctor: confirmAsk; patient: its in-frame PaySheet; pharmacy: plan action).

import { Crown, PartyPopper } from 'lucide-react';
import { useStore } from '../mock/store';
import { Badge, Button, Card } from './kit';
import { cx, digits, lx } from '../lib/format';
import { feesOf, launchOn, plansFor, tk } from '../mock/slices/fees';

const bnD = (v) => digits(v); // follows the app language (UI only)

/** "এই মাসে ফ্রি বাকি: ৩/৫" — pharmacy Starter's monthly free online-doctor bookings (refills itself each month). */
export function FreeQuotaLine({ quota, className }) {
    const pct = quota.limit ? Math.round((quota.left / quota.limit) * 100) : 0;
    return (
        <div className={cx('rounded-lg bg-sky-50 p-2 text-xs text-sky-900', className)}>
            <div className="flex justify-between gap-2">
                <span>{lx('এই মাসে ফ্রি বাকি', 'Free left this month')}: <b>{bnD(quota.left)}/{bnD(quota.limit)}</b></span>
                <span className="text-sky-800">{lx('মাস শুরুতে আবার পূর্ণ হয়', 'Refills at the start of the month')}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white">
                <div className="h-full rounded-full bg-sky-500" style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

/** plans = plansFor(...); currentId; savings = one plain line; extra = e.g. the free-booking counter. */
// targetId: offer this specific plan (e.g. a feature that needs Enterprise) instead of the next one up.
export default function PlanCard({ audience, currentId, savings, extra, onUpgrade, targetId, className, ...rest }) {
    const st = useStore();
    const { L } = st;
    const plans = plansFor(st, audience);
    const cur = plans.find((p) => p.id === currentId) || plans[0];
    const target = targetId ? plans.find((p) => p.id === targetId && p.id !== cur.id) : null;
    const next = target || plans.find((p) => p.paid && p.price > (cur.paid ? cur.price : 0) && p.id !== cur.id);
    const launch = launchOn(st);
    const until = feesOf(st).launch.until;
    return (
        <Card {...rest} className={cx('p-4', className)}>
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="text-xs text-muted">{L('আপনার প্ল্যান', 'Your plan')}</div>
                    <div className="flex items-center gap-1.5 text-lg font-semibold">
                        {cur.paid && <Crown className="h-4 w-4 text-amber-500" />} {cur.name}
                        {cur.price > 0 && <span className="text-sm font-normal text-muted">{tk(cur.price)}/{L('মাস', 'month')}</span>}
                    </div>
                </div>
                {cur.paid && <Badge tone="green">{L('চালু', 'Active')}</Badge>}
            </div>
            <p className="mt-1 text-sm">{cur.line}</p>
            {extra}
            {launch && (
                <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900">
                    <PartyPopper className="h-4 w-4 shrink-0" /> {L('লঞ্চ অফার', 'Launch offer')} — {until ? L(`${bnD(until.split('-').reverse().join('/'))} পর্যন্ত `, `until ${until.split('-').reverse().join('/')} `) : ''}{L('সব প্ল্যাটফর্ম ফি ৳০', 'all platform fees ৳0')}
                </p>
            )}
            {savings && <p className="mt-2 text-xs text-muted">{savings}</p>}
            {next && onUpgrade && (
                <Button size="sm" className="mt-3 w-full" onClick={() => onUpgrade(next)}>
                    {L(`${next.name} নিন`, `Get ${next.name}`)} · {tk(next.price)}/{L('মাস', 'month')}
                </Button>
            )}
        </Card>
    );
}
