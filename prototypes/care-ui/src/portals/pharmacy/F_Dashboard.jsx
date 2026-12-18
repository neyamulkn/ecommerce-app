// Agent F — Dashboard widget: AI business insight (this month's real profit + top proactive alerts).
// Numbers come from F_engine; the card links to the Assistant, P&L and the item each alert is about.

import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ChevronRight, Lock } from 'lucide-react';
import { useStore } from '../../mock/store';
import { accessOf } from '../../mock/slices/session';
import { Card, SectionTitle, Badge } from '../../ui/kit';
import { cx, digits } from '../../lib/format';
import { alerts, computePnl, rangeFor, prevRange } from './F_engine';
import { Delta, tk } from './F_ui';

const DOT = { red: 'bg-rose-500', amber: 'bg-amber-500', blue: 'bg-sky-500', green: 'bg-emerald-500' };

export default function InsightCard() {
    const st = useStore();
    const { L } = st;
    const acc = accessOf(st);
    const on = acc.addons.includes('ai_business');
    const seeCost = acc.can('view_cost');
    const d = useMemo(() => {
        if (!on || !seeCost) return null;
        const r = rangeFor('this_month');
        return { cur: computePnl(st, r), prev: computePnl(st, prevRange('this_month', r)), list: alerts(st) };
    }, [st, on, seeCost]);

    if (!on)
        return (
            <Link to="/pharmacy/assistant" className="block">
                <Card className="flex min-h-12 items-center gap-3 p-4 hover:bg-slate-50">
                    <Lock className="h-5 w-5 text-slate-400" />
                    <div className="flex-1 text-sm">{L('AI ব্যবসা সহকারী — লাভ-খরচ বুঝিয়ে দেয় (অতিরিক্ত সুবিধা)', 'AI Business Assistant (add-on)')}</div>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                </Card>
            </Link>
        );
    if (!d) return null;
    const { cur, prev, list } = d;
    return (
        <Card className="overflow-hidden">
            <div className="bg-gradient-to-r from-brand-50 to-white p-4">
                <SectionTitle action={<Badge tone="brand">AI</Badge>}>
                    <span className="flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-brand-700" /> {L('ব্যবসার পরামর্শ', 'Business insights')}
                    </span>
                </SectionTitle>
                <Link to="/pharmacy/profit-loss?p=this_month" className="flex flex-wrap items-end gap-x-3 gap-y-1">
                    <div>
                        <div className="text-xs text-muted">{L('এ মাসের আসল লাভ (এখন পর্যন্ত)', 'Real profit this month so far')}</div>
                        <div className={cx('text-2xl font-semibold tabular-nums', cur.netOp >= 0 ? 'text-emerald-700' : 'text-rose-700')}>{tk(cur.netOp)}</div>
                    </div>
                    <div className="pb-1 text-xs text-muted">
                        <Delta cur={cur.netOp} prev={prev.netOp} /> {L('গত মাসের একই দিনের তুলনায়', 'vs same days last month')}
                    </div>
                </Link>
                <div className="mt-1 text-xs text-muted">
                    {L('বিক্রি', 'Sales')} {tk(cur.net)} − {L('ওষুধের দাম', 'medicine cost')} {tk(cur.cogs)} − {L('খরচ ও ক্ষতি', 'costs & losses')} {tk(cur.expenses.total + cur.losses.total + cur.charges.total)}
                </div>
            </div>
            <ul className="divide-y divide-line">
                {list.slice(0, 3).map((a) => (
                    <li key={a.key}>
                        <Link to={a.link} className="flex min-h-12 items-start gap-2.5 px-4 py-2.5 hover:bg-slate-50">
                            <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', DOT[a.tone] || DOT.amber)} />
                            <span className="min-w-0 flex-1 text-sm">
                                <b className="font-medium">{a.title}</b> <span className="text-muted">— {a.text}</span>
                            </span>
                            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        </Link>
                    </li>
                ))}
                {!list.length && <li className="px-4 py-3 text-sm text-muted">{L('আজ বিশেষ কোনো সতর্কতা নেই।', 'Nothing needs attention today.')}</li>}
            </ul>
            <Link to="/pharmacy/assistant" className="flex h-12 items-center justify-center gap-1.5 border-t border-line text-sm font-medium text-brand-700 hover:bg-brand-50">
                <Sparkles className="h-4 w-4" /> {L(list.length > 3 ? `আরও ${digits(list.length - 3)}টি · AI-কে প্রশ্ন করুন` : 'AI-কে প্রশ্ন করুন', 'Ask the AI')}
            </Link>
        </Card>
    );
}
