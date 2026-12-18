// কেনা-বেচার হিসাব → "দিন / মাস ধরে কেনা আর বিক্রি" (owner 2026-11-24: "report view kisu chart"). One chart, one job:
// did we buy more than we sold, and on which days / months. Shop totals only (with a "শুধু …" pin the list below and
// the medicine sheet tell that story). Grouped bars, one taka axis (never two scales); বিক্রি = brand green, কেনা = blue
// (CSS --chart-sell / --chart-buy, validated light + dark). Built on core's ChartContainer + recharts (owner 2026-11-24: same
// as the admin reports, "but better"): a one-line story (did the stock grow?), Bangla tooltip, tap a bar = open that day.
// Numbers: each bar is salesBook() for that day / month (same as the cards and লাভ-লোকসান) — bars add up to the cards.

import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip } from '@backend/components/ui/chart';
import { useStore } from '../../mock/store';
import { Card } from '../../ui/kit';
import { dkey, addDays, today0 } from './F_engine';
import { salesBook } from './salesBookCalc';
import { taka, digits, fmtNum, cx } from '../../lib/format';

const BN_MONTH = (y, m, withYear) => new Date(y, m - 1, 1).toLocaleDateString('bn-BD', withYear ? { month: 'short', year: '2-digit' } : { month: 'short' });

/** ৳১২ হাজার / ৳১.৫ লাখ — short money for the axis */
const short = (n) => (n >= 100000 ? `৳${fmtNum(n / 100000, { decimals: 1 })} লাখ` : n >= 1000 ? `৳${fmtNum(Math.round(n / 1000))} হাজার` : `৳${fmtNum(Math.round(n))}`);

/** { unit: 'day' | 'month', rows: [{ key, label, sell, buy, profit }] } for a range; a one-day range shows the last 7 days. */
export function buySellSeries(st, range, outlet = 'all') {
    const t0 = today0();
    let { from, to } = range;
    if (from === to) from = dkey(addDays(new Date(`${to}T00:00:00`), -6)); // "আজ" alone is one bar — show the week it ends
    const days = Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 864e5) + 1;
    const unit = days > 45 ? 'month' : 'day';
    const bucket = (d) => (unit === 'month' ? d.slice(0, 7) : d);
    const rows = new Map();
    const multiYear = from.slice(0, 4) !== to.slice(0, 4);
    // empty buckets too, so a quiet day shows as a gap, not as a missing day
    for (let d = new Date(`${from}T00:00:00`); dkey(d) <= to; d = addDays(d, 1)) {
        const k = bucket(dkey(d));
        if (!rows.has(k)) {
            const [y, m, day] = k.split('-').map(Number);
            const label = unit === 'month' ? BN_MONTH(y, m, multiYear) : k === dkey(t0) ? 'আজ' : digits(`${day}/${m}`);
            rows.set(k, { key: k, label, sell: 0, buy: 0, profit: 0 });
        }
    }
    // each bar = the SAME calculation as the cards above (salesBook, this outlet) for that day / month — so the bars
    // always add up to the cards (owner test 2026-11-24: an own count once showed কেনা ৳৪৪,৭৫৬ vs the card's ৳৬,০৩৯)
    for (const r of rows.values()) {
        const rr = unit === 'month' ? monthSpan(r.key, from, to) : { from: r.key, to: r.key };
        const tot = salesBook(st, rr, { by: 'med', outlet }).total;
        r.sell = tot.net;
        r.profit = tot.net - tot.cogs;
        r.buy = tot.bought;
    }
    return { unit, from, to, rows: [...rows.values()] };
}

/** the part of month "YYYY-MM" inside [from, to] */
function monthSpan(ym, from, to) {
    const [y, m] = ym.split('-').map(Number);
    const a = dkey(new Date(y, m - 1, 1));
    const b = dkey(new Date(y, m, 0));
    return { from: a < from ? from : a, to: b > to ? to : b };
}

export default function BuySellChart({ range, seeCost, outlet = 'all', onPick }) {
    const st = useStore();
    const { L } = st;
    const s = useMemo(() => buySellSeries(st, range, outlet), [st, range.from, range.to, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    const totalSell = s.rows.reduce((a, r) => a + r.sell, 0);
    const totalBuy = s.rows.reduce((a, r) => a + r.buy, 0);
    const soldCost = s.rows.reduce((a, r) => a + (r.sell - r.profit), 0); // what the sold goods cost us
    if (!totalSell && !totalBuy) return null;
    // the khata question in one line (better than a bare chart): did the shelf grow or shrink?
    const diff = totalBuy - soldCost;
    const story = !seeCost
        ? null
        : Math.abs(diff) < Math.max(500, soldCost * 0.05)
          ? { tone: 'text-muted', text: L('যত মাল বেচেছেন প্রায় তত কিনেছেন — স্টক একই রকম আছে।', 'Bought about what was sold — stock steady.') }
          : diff > 0
            ? { tone: 'text-sky-800', text: L(`বিক্রি হওয়া মালের দাম ${taka(Math.round(soldCost))}, কিনেছেন ${taka(Math.round(totalBuy))} — স্টকে ${taka(Math.round(diff))} বেশি টাকা আটকেছে।`, `Bought ${taka(Math.round(diff))} more than sold — stock grew.`) }
            : { tone: 'text-emerald-800', text: L(`বিক্রি হওয়া মালের দাম ${taka(Math.round(soldCost))}, কিনেছেন ${taka(Math.round(totalBuy))} — স্টক থেকে ${taka(Math.round(-diff))} বেরিয়ে টাকা হয়েছে।`, `Sold ${taka(Math.round(-diff))} more than bought — stock shrank.`) };
    const config = { sell: { label: L('বিক্রি', 'Sold'), color: 'var(--chart-sell)' }, buy: { label: L('কেনা', 'Bought'), color: 'var(--chart-buy)' } };
    const pick = (row) => {
        if (!onPick || !row) return;
        onPick(s.unit === 'month' ? monthSpan(row.key, s.from, s.to) : { from: row.key, to: row.key });
    };

    return (
        <Card className="p-3 sm:p-4">
            <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                <h3 className="min-w-0 flex-1 text-sm font-semibold">{s.unit === 'month' ? L('মাস ধরে কেনা আর বিক্রি', 'Bought and sold by month') : L('দিন ধরে কেনা আর বিক্রি', 'Bought and sold by day')}</h3>
                {/* legend — always for two series; text in ink, the swatch carries the colour */}
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--chart-sell)' }} aria-hidden /> {L('বিক্রি', 'Sold')} <b className="text-ink">{taka(Math.round(totalSell))}</b>
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: 'var(--chart-buy)' }} aria-hidden /> {L('কেনা', 'Bought')} <b className="text-ink">{taka(Math.round(totalBuy))}</b>
                </span>
            </div>
            {story && <p className={cx('mb-2 text-xs', story.tone)}>{story.text}</p>}

            {/* core's chart wrapper (ChartContainer + recharts) — same look, tooltip and dark mode as the admin reports */}
            <ChartContainer config={config} className="aspect-auto h-52 w-full sm:h-60" role="img" aria-label={L(`মোট বিক্রি ${taka(Math.round(totalSell))}, মোট কেনা ${taka(Math.round(totalBuy))}`, 'Bought and sold chart')}>
                <BarChart data={s.rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap={s.rows.length > 20 ? '18%' : '28%'} onClick={(e) => pick(e?.activePayload?.[0]?.payload)} style={{ cursor: onPick ? 'pointer' : undefined }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={6} minTickGap={14} fontSize={11} />
                    <YAxis tickLine={false} axisLine={false} width={64} fontSize={11} tickFormatter={short} />
                    <ChartTooltip cursor={{ fill: 'var(--color-slate-100)', opacity: 0.6 }} content={<DayTip seeCost={seeCost} canPick={!!onPick} L={L} />} />
                    <Bar dataKey="sell" fill="var(--color-sell)" radius={[4, 4, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="buy" fill="var(--color-buy)" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
            </ChartContainer>
            <p className="mt-1 text-[11px] text-muted">
                {onPick ? L('কোনো দিনের বারে চাপুন — সেদিনের পুরো হিসাব খুলবে। ', 'Tap a bar to open that day. ') : ''}
                {L('পুরো দোকানের হিসাব।', 'Whole shop.')}
            </p>

            {/* the same numbers as a table, for screen readers */}
            <table className="sr-only">
                <caption>{L('কেনা আর বিক্রি', 'Bought and sold')}</caption>
                <thead>
                    <tr>
                        <th>{s.unit === 'month' ? 'মাস' : 'দিন'}</th>
                        <th>বিক্রি</th>
                        <th>কেনা</th>
                    </tr>
                </thead>
                <tbody>
                    {s.rows.map((r) => (
                        <tr key={r.key}>
                            <td>{r.label}</td>
                            <td>{taka(Math.round(r.sell))}</td>
                            <td>{taka(Math.round(r.buy))}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </Card>
    );
}

/** the hovered / tapped day — plain words, and a hint when more was bought than sold */
function DayTip({ active, payload, seeCost, canPick, L }) {
    if (!active || !payload?.length) return null;
    const r = payload[0].payload;
    return (
        <div className="min-w-44 rounded-lg bg-white px-3 py-2 text-xs shadow-card ring-1 ring-line">
            <div className="mb-1 font-semibold text-ink">{r.label}</div>
            <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ background: 'var(--chart-sell)' }} />
                {L('বিক্রি', 'Sold')}
                <b className="ml-auto pl-3 tabular-nums">{taka(Math.round(r.sell))}</b>
            </div>
            <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ background: 'var(--chart-buy)' }} />
                {L('কেনা', 'Bought')}
                <b className="ml-auto pl-3 tabular-nums">{taka(Math.round(r.buy))}</b>
            </div>
            {seeCost && (
                <div className="mt-0.5 flex text-muted">
                    {L('লাভ', 'Profit')}
                    <b className="ml-auto pl-3 tabular-nums text-ink">{taka(Math.round(r.profit))}</b>
                </div>
            )}
            {canPick && <div className="mt-1 text-[10px] text-brand-700">{L('চাপলে এই দিনের হিসাব', 'Tap to open')}</div>}
        </div>
    );
}
