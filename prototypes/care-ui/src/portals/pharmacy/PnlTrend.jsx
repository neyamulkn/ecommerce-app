// লাভ-লোকসান → "মাস ধরে আয়, খরচ আর লাভ" (owner 2026-11-24: core's Accounts Dashboard has a monthly trend — "but better").
// Last 6 months from the SAME engine as the page (computePnl): আয় = নিট বিক্রি (+ অন্য আয়), খরচ = ওষুধের দাম + দোকান
// খরচ + নষ্ট + চার্জ, লাভ = আসল লাভ. Bars আয় / খরচ, a line for লাভ — one taka axis (never two scales). Better than core:
// a plain line on top ("এ মাসে লাভ ৩ মাসের মধ্যে সবচেয়ে কম"), Bangla tooltip, tap a month = the page shows that month.
// Colours: --chart-sell (আয়) / --chart-buy (খরচ, money out) validated light + dark; লাভ = neutral ink line.

import { useMemo } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis, ReferenceLine } from 'recharts';
import { ChartContainer, ChartTooltip } from '@backend/components/ui/chart';
import { useStore } from '../../mock/store';
import { Card } from '../../ui/kit';
import { computePnl, dkey, today0 } from './F_engine';
import { taka, fmtNum } from '../../lib/format';

const short = (n) => {
    const a = Math.abs(n);
    const s = a >= 100000 ? `${fmtNum(a / 100000, { decimals: 1 })} লাখ` : a >= 1000 ? `${fmtNum(Math.round(a / 1000))} হাজার` : fmtNum(Math.round(a));
    return `${n < 0 ? '−' : ''}৳${s}`;
};

/** last `n` months, oldest first: { key, label, from, to, income, cost, profit } */
export function pnlMonths(st, outlet, n = 6) {
    const t = today0();
    const out = [];
    for (let k = n - 1; k >= 0; k--) {
        const first = new Date(t.getFullYear(), t.getMonth() - k, 1);
        const last = k === 0 ? t : new Date(t.getFullYear(), t.getMonth() - k + 1, 0);
        const r = { from: dkey(first), to: dkey(last) };
        const P = computePnl(st, r, { outlet });
        const income = (P.net || 0) + (P.otherIncome || 0);
        out.push({
            key: r.from.slice(0, 7),
            label: first.toLocaleDateString('bn-BD', { month: 'short' }) + (k === 0 ? ' (চলছে)' : ''),
            ...r,
            income: Math.round(income),
            cost: Math.round(income - (P.netOp || 0)),
            profit: Math.round(P.netOp || 0),
        });
    }
    return out;
}

export default function PnlTrend({ outlet = 'all', onPick }) {
    const st = useStore();
    const { L } = st;
    const rows = useMemo(() => pnlMonths(st, outlet), [st, outlet]);
    if (!rows.some((r) => r.income || r.cost)) return null;
    // one plain line: how the last full month did against the months before it
    const full = rows.slice(0, -1).filter((r) => r.income || r.cost);
    const lastFull = full[full.length - 1];
    const best = full.length > 1 ? full.reduce((a, r) => (r.profit > a.profit ? r : a)) : null;
    const worst = full.length > 1 ? full.reduce((a, r) => (r.profit < a.profit ? r : a)) : null;
    const story = !lastFull
        ? null
        : lastFull.profit < 0
          ? L(`${lastFull.label}-এ লোকসান ${taka(Math.abs(lastFull.profit))} — খরচ আয়ের চেয়ে বেশি ছিল।`, `Loss last month`)
          : best && best.key === lastFull.key
            ? L(`${lastFull.label}-এ লাভ ${taka(lastFull.profit)} — শেষ ${fmtNum(full.length)} মাসে সবচেয়ে বেশি।`, 'Best month')
            : worst && worst.key === lastFull.key
              ? L(`${lastFull.label}-এ লাভ ${taka(lastFull.profit)} — শেষ ${fmtNum(full.length)} মাসে সবচেয়ে কম। মাসে চাপলে সেই মাসের হিসাব আর "কেন" দেখাবে।`, 'Lowest month')
              : L(`${lastFull.label}-এ লাভ ${taka(lastFull.profit)}।`, '');
    const config = {
        income: { label: L('আয়', 'Income'), color: 'var(--chart-sell)' },
        cost: { label: L('খরচ', 'Costs'), color: 'var(--chart-buy)' },
        profit: { label: L('লাভ', 'Profit'), color: 'var(--chart-profit)' },
    };
    const hasLoss = rows.some((r) => r.profit < 0);

    return (
        <Card className="mb-4 p-3 sm:p-4">
            <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                <h3 className="min-w-0 flex-1 text-sm font-semibold">{L('মাস ধরে আয়, খরচ আর লাভ', 'Income, costs and profit by month')}</h3>
                {/* legend — the swatch / line carries identity, text stays in ink */}
                <Key color="var(--chart-sell)" text={L('আয়', 'Income')} />
                <Key color="var(--chart-buy)" text={L('খরচ', 'Costs')} />
                <Key color="var(--chart-profit)" text={L('লাভ', 'Profit')} line />
            </div>
            {story && <p className="mb-2 text-xs text-muted">{story}</p>}
            <ChartContainer config={config} className="aspect-auto h-56 w-full sm:h-64" role="img" aria-label={L('শেষ ৬ মাসের আয়, খরচ আর লাভ', 'Last 6 months income, costs and profit')}>
                <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} onClick={(e) => onPick?.(e?.activePayload?.[0]?.payload)} style={{ cursor: onPick ? 'pointer' : undefined }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={6} fontSize={11} />
                    <YAxis tickLine={false} axisLine={false} width={68} fontSize={11} tickFormatter={short} />
                    {hasLoss && <ReferenceLine y={0} stroke="var(--color-slate-400)" />}
                    <ChartTooltip cursor={{ fill: 'var(--color-slate-100)', opacity: 0.6 }} content={<MonthTip L={L} canPick={!!onPick} />} />
                    <Bar dataKey="income" fill="var(--color-income)" radius={[4, 4, 0, 0]} maxBarSize={34} />
                    <Bar dataKey="cost" fill="var(--color-cost)" radius={[4, 4, 0, 0]} maxBarSize={34} />
                    <Line dataKey="profit" type="monotone" stroke="var(--color-profit)" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: 'var(--color-profit)' }} activeDot={{ r: 5 }} />
                </ComposedChart>
            </ChartContainer>
            <p className="mt-1 text-[11px] text-muted">{onPick ? L('কোনো মাসে চাপুন — এই পাতা সেই মাসের হিসাব দেখাবে। ', 'Tap a month to open it. ') : ''}{L('এ মাস চলছে — শেষ হয়নি।', 'This month is not over yet.')}</p>
            <table className="sr-only">
                <caption>{L('মাস ধরে আয়, খরচ, লাভ', 'Monthly income, costs, profit')}</caption>
                <thead>
                    <tr>
                        <th>মাস</th>
                        <th>আয়</th>
                        <th>খরচ</th>
                        <th>লাভ</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.key}>
                            <td>{r.label}</td>
                            <td>{taka(r.income)}</td>
                            <td>{taka(r.cost)}</td>
                            <td>{taka(r.profit)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </Card>
    );
}

function Key({ color, text, line }) {
    return (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            {line ? <span className="h-0.5 w-3.5 rounded" style={{ background: color }} aria-hidden /> : <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} aria-hidden />}
            {text}
        </span>
    );
}

function MonthTip({ active, payload, L, canPick }) {
    if (!active || !payload?.length) return null;
    const r = payload[0].payload;
    return (
        <div className="min-w-44 rounded-lg bg-white px-3 py-2 text-xs shadow-card ring-1 ring-line">
            <div className="mb-1 font-semibold text-ink">{r.label}</div>
            <Row color="var(--chart-sell)" k={L('আয়', 'Income')} v={taka(r.income)} />
            <Row color="var(--chart-buy)" k={L('খরচ', 'Costs')} v={`− ${taka(r.cost)}`} />
            <div className="mt-1 flex border-t border-line pt-1 font-semibold">
                {r.profit >= 0 ? L('লাভ', 'Profit') : L('লোকসান', 'Loss')}
                <span className={r.profit >= 0 ? 'ml-auto pl-3 tabular-nums text-emerald-700' : 'ml-auto pl-3 tabular-nums text-rose-700'}>{taka(Math.abs(r.profit))}</span>
            </div>
            {canPick && <div className="mt-1 text-[10px] text-brand-700">{L('চাপলে এই মাসের হিসাব', 'Tap to open')}</div>}
        </div>
    );
}

function Row({ color, k, v }) {
    return (
        <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
            {k}
            <b className="ml-auto pl-3 tabular-nums">{v}</b>
        </div>
    );
}
