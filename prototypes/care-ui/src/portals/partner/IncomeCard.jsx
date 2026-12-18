// "এই মাসে আপনার আয়" — the partner's money in plain words: the three parts (নতুন দোকান ৩০% · মাসিক ভাগ ১০% ·
// লক্ষ্য বোনাস), how far the next bonus is, and what comes by itself every month from shops still in their 12 months.
// Rules + numbers: lib/partnerEarnings.js. Used on the partner home and the commissions page.
// Dark-mode note: on this brand-700 card only text-white/xx and marigold-300+ (the theme re-maps 50/100/200 shades).

import { Link } from 'react-router-dom';
import { Store, Repeat, Trophy } from 'lucide-react';
import { useStore } from '../../mock/store';
import { monthIncome, recurringShops } from '../../lib/partnerEarnings';
import { taka, fmtNum, cx } from '../../lib/format';

export default function IncomeCard({ link = false, className }) {
    const s = useStore();
    const m = monthIncome(s);
    const r = m.rules;
    const rec = recurringShops(s);
    const perMonth = rec.reduce((a, x) => a + x.perMonth, 0);
    const monthlyCount = (s.ptn_commissions || []).filter((c) => c.kind === 'monthly' && new Date(c.at).getMonth() === new Date().getMonth() && new Date(c.at).getFullYear() === new Date().getFullYear()).length;
    const top = r.slabs[r.slabs.length - 1];
    const goal = m.next ? m.next.shops : top.shops;
    const pct = Math.min(100, (m.firstCount / goal) * 100);
    const lines = [
        { icon: Store, label: `নতুন দোকান (${fmtNum(r.firstPct)}%)`, sub: m.firstCount ? `${fmtNum(m.firstCount)}টা দোকান প্রথম মাসের টাকা দিয়েছে` : 'এই মাসে এখনো কেউ না', v: m.first },
        { icon: Repeat, label: `মাসিক ভাগ (${fmtNum(r.monthlyPct)}%)`, sub: monthlyCount ? `${fmtNum(monthlyCount)}টা দোকানের এ মাসের টাকা থেকে` : 'আপনার দোকানগুলো টাকা দিলে আসবে', v: m.monthly },
        { icon: Trophy, label: 'লক্ষ্য বোনাস', sub: r.slabs.map((x) => `${fmtNum(x.shops)}টা দোকানে ${taka(x.bonus)}`).join(' · '), v: m.bonus },
    ];
    const body = (
        <div className={cx('rounded-2xl bg-brand-700 p-4 text-white', className)}>
            <div className="flex items-baseline justify-between gap-2">
                <div className="font-medium">এই মাসে আপনার আয়</div>
                <div className="text-2xl font-bold tabular-nums">{taka(m.total)}</div>
            </div>
            <ul className="mt-3 space-y-2">
                {lines.map((x) => (
                    <li key={x.label} className="flex items-center gap-3 rounded-xl bg-white/10 px-3 py-2">
                        <x.icon className="h-5 w-5 shrink-0 text-white/85" />
                        <span className="min-w-0 flex-1 leading-tight">
                            <span className="block text-sm font-semibold">{x.label}</span>
                            <span className="block truncate text-xs text-white/75">{x.sub}</span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">{taka(x.v)}</span>
                    </li>
                ))}
            </ul>
            {/* the next bonus — the one thing to aim for this month */}
            <div className="mt-3">
                <div className="h-2.5 overflow-hidden rounded-full bg-white/20">
                    <div className="progress-fill h-full rounded-full bg-amber-300" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-1.5 text-sm text-white/90">
                    {m.next ? (
                        <>
                            {fmtNum(m.firstCount)}/{fmtNum(m.next.shops)} · আর <b>{fmtNum(m.next.need)}টা</b> দোকান টাকা দিলে <b className="text-marigold-300">+{taka(m.next.extra)} বোনাস</b>
                        </>
                    ) : (
                        <>এই মাসের সবচেয়ে বড় বোনাস পেয়ে গেছেন 🎉</>
                    )}
                </div>
            </div>
            {rec.length > 0 && (
                <div className="mt-3 border-t border-white/15 pt-2.5 text-sm text-white/90">
                    প্রতি মাসে নিজে থেকে আসবে: <b>{fmtNum(rec.length)}টা দোকান</b> থেকে প্রায় <b>{taka(perMonth)}</b>
                    <span className="block text-xs text-white/70">দোকান চালু থাকলে, প্রতিটার প্রথম {fmtNum(r.monthlyMonths)} মাস — তাই দোকানের খোঁজ রাখুন</span>
                </div>
            )}
        </div>
    );
    return link ? (
        <Link to="/partner/commissions" aria-label="এই মাসের আয় — কমিশনের বিস্তারিত" className="mb-4 block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
            {body}
        </Link>
    ) : (
        <div className="mb-4">{body}</div>
    );
}
