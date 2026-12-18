// সেরা অবদানকারী — who helped most (this month / all time), by area and by kind of member.
// Counts real help only: answers that worked, Helpful, doctor-checked answers. Anonymous posts never count.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Info } from 'lucide-react';
import { Badge } from '../../ui/kit';
import { cx } from '../../lib/format';
import { STRIKE_LIMIT } from '../../mock/slices/community';
import { C, BOARD_KINDS, LEVELS, leaderboard, levelOf, bn } from './lib';
import { useCom, Avatar, Chips, EmptyHint } from './ui';

const MEDAL = ['🥇', '🥈', '🥉'];
const WINDOWS = [
    { value: 30, label: 'এই মাস' },
    { value: 0, label: 'সব সময়' },
];

function Row({ r, me }) {
    const { st } = useCom();
    const lv = LEVELS.find((l) => l.n === levelOf(r.key, st));
    return (
        <li className={cx('flex items-center gap-3 px-4 py-3', me && 'bg-brand-50/70')}>
            <span className="w-7 text-center text-lg font-bold tabular-nums text-slate-500">{MEDAL[r.rank - 1] || bn(r.rank)}</span>
            <Avatar p={r.p} size="md" />
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                    <span className="truncate text-[15px] font-semibold">{r.p.name}</span>
                    {me && <span className="text-xs text-muted">(আপনি)</span>}
                </div>
                <div className="truncate text-[11px] text-muted">{[lv?.short, r.p.area].filter(Boolean).join(' · ')}</div>
                <div className="mt-0.5 truncate text-xs text-slate-600">
                    {bn(r.answers)} উত্তর · {bn(r.accepted)} কাজের · {bn(r.helpful)} Helpful{r.checked ? ` · ${bn(r.checked)} ডাক্তার-যাচাইকৃত` : ''}{r.checks ? ` · ${bn(r.checks)} যাচাই করেছেন` : ''}
                </div>
            </div>
            <span className="text-right"><span className="block text-lg font-bold tabular-nums text-brand-700">{bn(r.score)}</span><span className="block text-[10px] text-muted">পয়েন্ট</span></span>
        </li>
    );
}

export default function Top() {
    const { st, key, me } = useCom();
    const [days, setDays] = useState(30);
    const [kind, setKind] = useState('all');
    const myArea = (me.area || '').split(/[ ,]/)[0];
    const [area, setArea] = useState('all');
    const list = leaderboard(st, { days, kind, area, limit: STRIKE_LIMIT });
    const mine = list.find((r) => r.key === key);
    const top = list.slice(0, 20);

    return (
        <div className="space-y-4">
            <div>
                <h1 className="flex items-center gap-2 text-[19px] font-bold"><Trophy className="h-5 w-5 text-amber-600" /> সেরা অবদানকারী</h1>
                <p className="mt-0.5 text-sm text-muted">যাঁদের উত্তর মানুষের সবচেয়ে কাজে লেগেছে। নিজে থেকেই হিসাব হয় — কিছু করতে হয় না।</p>
            </div>

            <Chips items={WINDOWS} value={days} onChange={setDays} />
            <Chips items={BOARD_KINDS} value={kind} onChange={setKind} />
            {myArea && myArea !== 'Online' && (
                <Chips items={[{ value: 'all', label: 'সব এলাকা' }, { value: myArea, label: `আমার এলাকা · ${myArea}` }]} value={area} onChange={setArea} />
            )}

            {mine && mine.rank > 3 && (
                <div className="flex items-center gap-3 rounded-3xl bg-brand-50 p-4 ring-1 ring-brand-200">
                    <span className="text-2xl font-bold tabular-nums text-brand-800">#{bn(mine.rank)}</span>
                    <span className="flex-1 text-sm text-brand-900">
                        আপনার অবস্থান{list[mine.rank - 2] ? ` — আর ${bn(list[mine.rank - 2].score - mine.score + 1)} পয়েন্ট হলে #${bn(mine.rank - 1)}` : ''}
                        <span className="block text-xs">একটা কাজের উত্তর = +১০</span>
                    </span>
                    <Link to={`${C}/qa`} className="inline-flex h-11 items-center rounded-xl bg-brand-700 px-4 text-sm font-medium text-white">উত্তর দিন</Link>
                </div>
            )}

            {top.length ? (
                <ol className="divide-y divide-line overflow-hidden rounded-3xl bg-white ring-1 ring-line">
                    {top.map((r) => <Row key={r.key} r={r} me={r.key === key} />)}
                </ol>
            ) : (
                <EmptyHint icon={Trophy} title="এই সময়ে এখনো কেউ নেই" text="প্রশ্নোত্তরে প্রথম কাজের উত্তরটা দিন — লিস্টে আপনি থাকবেন।" />
            )}

            <div className="flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                    পয়েন্ট: উত্তর +৩ · Helpful +২ · কাজের উত্তর +১০ · ডাক্তার "ঠিক আছে" বললে +৫ · পোস্ট +৫। Like গোনা হয় না, নাম গোপন পোস্ট লিস্টে আসে না,
                    {' '}{bn(STRIKE_LIMIT)}টি Strike হলে লিস্ট থেকে বাদ। <Badge tone="slate">টাকা দিয়ে র‍্যাঙ্ক কেনা যায় না</Badge>
                </span>
            </div>
        </div>
    );
}
