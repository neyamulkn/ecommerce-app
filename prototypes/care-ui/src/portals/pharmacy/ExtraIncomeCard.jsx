// "ওষুধের বাইরে আয়" — this month's own income besides medicine margin (lab, service fees, delivery, chamber rent).
// A monthly number, so it lives on লাভ-লোকসান → সারাংশ (it used to sit on the home page; moved 2026-11-16).
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Card, SectionTitle } from '../../ui/kit';
import { digits, taka } from '../../lib/format';
import { extraIncome } from './money';

export default function ExtraIncomeCard() {
    const st = useStore();
    const { L } = st;
    const { total, rows } = extraIncome(st);
    const earning = rows.filter((r) => r.amount > 0);
    const idle = rows.filter((r) => r.amount === 0 && r.off);
    return (
        <Card className="p-4">
            <SectionTitle action={<span className="text-xs text-muted">{L('এই মাস', 'This month')}</span>}>{L('ওষুধের বাইরে আয়', 'Income besides medicine')}</SectionTitle>
            <div className="text-2xl font-bold tabular-nums text-emerald-700">{taka(total)}</div>
            <p className="text-xs text-muted">{L('আপনার নিজের আয় — ডাক্তারের ফি এখানে ধরা নেই', "Your own income — doctors' fees are not counted")}</p>
            {earning.length > 0 && (
                <ul className="mt-3 divide-y divide-line text-sm">
                    {earning.map((r) => (
                        <li key={r.key}>
                            <Link to={r.to} className="flex min-h-11 items-center gap-2 py-1.5">
                                <span className="flex-1">{r.label} <span className="text-xs text-muted">· {digits(r.count)}{L('টি', '')}</span></span>
                                <span className="font-medium tabular-nums">{taka(r.amount)}</span>
                                <ChevronRight className="h-4 w-4 text-slate-300" />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            {idle.map((r) => (
                <Link key={r.key} to={r.to} className="mt-2 flex min-h-11 items-center gap-2 rounded-xl bg-amber-50 px-3 text-sm text-amber-900">
                    <span className="flex-1">{r.label}: {L('বন্ধ আছে', 'off')} <span className="text-xs">— {r.hint}</span></span>
                    <ChevronRight className="h-4 w-4" />
                </Link>
            ))}
        </Card>
    );
}

