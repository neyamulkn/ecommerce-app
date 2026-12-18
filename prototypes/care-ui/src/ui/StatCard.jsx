// One money card for report pages (owner 2026-11-24: "core-এর মতো, কিন্তু আরও ভালো"). From core's FinanceMetricCard
// (admin Accounts Dashboard): an icon in a soft square, a small period tag, the big number. Better for a shop:
//   - the comparison says it in words: "আগের চেয়ে ১২% বেশি" (core shows "↗ 0% vs previous month")
//   - up is green / down red only where up is good (sales, profit); for buying or stock it stays neutral
//   - the whole card opens the page behind the number (with a › so it reads as tappable), like core's metric cards
//
//   <StatCard icon={TrendingUp} label="বিক্রি" tag="এই মাস" value="৳১২,০০০" cur={12000} prev={10000} goodUp to="/pharmacy/sales" />

import { Link } from 'react-router-dom';
import { ChevronRight, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { cx, fmtNum, lx } from '../lib/format';

const TONE = {
    brand: { icon: 'bg-brand-50 text-brand-700', value: 'text-brand-700' },
    green: { icon: 'bg-emerald-50 text-emerald-700', value: 'text-emerald-700' },
    blue: { icon: 'bg-sky-50 text-sky-700', value: 'text-sky-700' },
    amber: { icon: 'bg-amber-50 text-amber-700', value: 'text-amber-700' },
    slate: { icon: 'bg-slate-100 text-slate-600', value: 'text-ink' },
};

/** "আগের চেয়ে ১২% বেশি" — null when there is nothing to compare with */
function change(cur, prev) {
    if (cur == null || !(prev > 0)) return null;
    const pct = ((cur - prev) / prev) * 100;
    if (Math.abs(pct) < 0.5) return { dir: 0, text: lx('আগের মতোই', 'Same as before') };
    const p = fmtNum(Math.round(Math.abs(pct)));
    return { dir: pct > 0 ? 1 : -1, text: lx(`আগের চেয়ে ${p}% ${pct > 0 ? 'বেশি' : 'কম'}`, `${p}% ${pct > 0 ? 'more' : 'less'} than before`) };
}

export default function StatCard({ icon: Icon, label, tag, value, tone = 'slate', cur, prev, goodUp, sub, to, onClick }) {
    const t = TONE[tone] || TONE.slate;
    const c = change(cur, prev);
    const color = !c || c.dir === 0 || goodUp == null ? 'text-muted' : (c.dir > 0) === goodUp ? 'text-emerald-700' : 'text-rose-700';
    const body = (
        <>
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] text-muted">{label}</div>
                    {tag && <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{tag}</div>}
                </div>
                {Icon && (
                    <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', t.icon)} aria-hidden>
                        <Icon className="h-4.5 w-4.5" />
                    </span>
                )}
            </div>
            <div className={cx('mt-1.5 truncate text-xl font-bold tabular-nums sm:text-2xl', t.value)}>{value}</div>
            <div className="mt-0.5 flex min-h-4 items-center gap-1 text-xs">
                {c ? (
                    <span className={cx('inline-flex min-w-0 items-center gap-0.5 truncate', color)}>
                        {c.dir > 0 ? <ArrowUpRight className="h-3.5 w-3.5 shrink-0" /> : c.dir < 0 ? <ArrowDownRight className="h-3.5 w-3.5 shrink-0" /> : null}
                        {c.text}
                    </span>
                ) : (
                    <span className="truncate text-muted">{sub}</span>
                )}
                {(to || onClick) && <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-slate-400" aria-hidden />}
            </div>
            {c && sub && <div className="truncate text-[11px] text-muted">{sub}</div>}
        </>
    );
    const box = 'block rounded-2xl border border-line bg-white p-3.5 text-left shadow-card sm:p-4';
    if (to)
        return (
            <Link to={to} className={cx(box, 'transition hover:border-brand-300 hover:shadow-md')}>
                {body}
            </Link>
        );
    if (onClick)
        return (
            <button type="button" onClick={onClick} className={cx(box, 'w-full transition hover:border-brand-300 hover:shadow-md')}>
                {body}
            </button>
        );
    return <div className={box}>{body}</div>;
}
