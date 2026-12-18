// "লোকসানের হিসাব" — top of Expiry Claims. One card, read top to bottom: how much went bad → paid back →
// waiting → still in the shop → really lost, with the % paid back. Each line opens the matching step below.
// Folded parts: which company pays back well, which medicine keeps expiring (buy less). Numbers: expiryLoss.js.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, CheckCircle2, Hourglass, Store, XCircle, AlertTriangle, List } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Card, ChipTabs, DetailDrawer, Input, SubTabs, ChoiceMenu } from '../../ui/kit';
import { taka, fmtNum, fmtDate, fmtQty, digits, cx } from '../../lib/format';
import { lossSummary, lossItems, lossRange, LOSS_RANGES, KIND_BN, OUTCOME } from './expiryLoss';

const pct = (n) => `${digits(Math.round(n))}%`;

export default function ExpiryLossCard({ nearValue = 0, onOpen, listOpen = false }) {
    const st = useStore();
    const { L } = st;
    const [rk, setRk] = useState('month');
    const [more, setMore] = useState(false);
    const [list, setList] = useState(listOpen); // the item list (which medicines went bad)
    const S = useMemo(() => lossSummary(st, lossRange(rk)), [st, rk]);
    const rows = [
        { k: 'recovered', icon: CheckCircle2, tone: 'text-emerald-700', bar: 'bg-emerald-500', label: L('কোম্পানি ফেরত দিয়েছে', 'Paid back by company'), v: S.recovered, tab: 'done' },
        { k: 'waiting', icon: Hourglass, tone: 'text-brand-700', bar: 'bg-brand-400', label: L('কোম্পানির উত্তরের অপেক্ষায়', 'Waiting for the company'), v: S.waiting, tab: 'challan' },
        { k: 'onHand', icon: Store, tone: 'text-amber-700', bar: 'bg-amber-400', label: L('এখনো দোকানে — ফেরত দিন', 'Still in the shop — return it'), v: S.onHand, tab: 'eligible' },
        { k: 'lost', icon: XCircle, tone: 'text-rose-700', bar: 'bg-rose-500', label: L('আসল লোকসান', 'Real loss'), v: S.lost, tab: 'done' },
    ];
    const lostWhy = [
        S.lostBy.rejected && L(`কোম্পানি নেয়নি ${taka(Math.round(S.lostBy.rejected))}`, `refused ${taka(Math.round(S.lostBy.rejected))}`),
        S.lostBy.partial && L(`কম ফেরত দিয়েছে ${taka(Math.round(S.lostBy.partial))}`, `paid less ${taka(Math.round(S.lostBy.partial))}`),
        S.lostBy.destroyed && L(`ধ্বংস ${taka(Math.round(S.lostBy.destroyed))}`, `destroyed ${taka(Math.round(S.lostBy.destroyed))}`),
        S.lostBy.thrown && L(`ফেলে দেওয়া ${taka(Math.round(S.lostBy.thrown))}`, `thrown away ${taka(Math.round(S.lostBy.thrown))}`),
    ].filter(Boolean);

    return (
        <Card className="mb-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">{L('লোকসানের হিসাব', 'Loss summary')}</h2>
                <ChipTabs aria-label={L('সময়', 'Period')} value={rk} onChange={setRk} items={LOSS_RANGES.map((r) => ({ value: r.value, label: L(r.bn, r.en) }))} />
            </div>

            {S.total > 0 ? (
                <>
                    <button onClick={() => setList(true)} className="mt-2 flex w-full flex-wrap items-baseline gap-x-2 rounded-xl text-left hover:bg-slate-50">
                        <span className="text-sm text-muted">{L('নষ্ট / মেয়াদ শেষ / ফেরত দেওয়া মাল', 'Expired / damaged / returned stock')}</span>
                        <span className="text-2xl font-semibold tabular-nums">{taka(Math.round(S.total))}</span>
                        <span className="ml-auto inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand-700">
                            <List className="h-4 w-4" /> {L('কোন কোন ওষুধ — লিস্ট', 'Which medicines — list')}
                        </span>
                    </button>
                    {/* one bar = the whole amount, split by what happened to it */}
                    <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-slate-100">
                        {rows.filter((r) => r.v > 0).map((r) => (
                            <div key={r.k} className={r.bar} style={{ width: `${(r.v / S.total) * 100}%` }} title={`${r.label}: ${taka(Math.round(r.v))}`} />
                        ))}
                    </div>
                    <ul className="mt-3 divide-y divide-line">
                        {rows.map((r) => (
                            <li key={r.k}>
                                <button onClick={() => onOpen?.(r.tab)} disabled={!r.v} className="flex min-h-11 w-full items-center gap-2 py-1.5 text-left text-sm enabled:hover:bg-slate-50 disabled:opacity-60">
                                    <r.icon className={cx('h-4 w-4 shrink-0', r.tone)} />
                                    <span className="flex-1">
                                        {r.label}
                                        {r.k === 'lost' && lostWhy.length > 0 && <span className="block text-xs text-muted">{lostWhy.join(' · ')}</span>}
                                    </span>
                                    <span className={cx('font-semibold tabular-nums', r.v ? r.tone : 'text-muted')}>{taka(Math.round(r.v))}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    {S.recovered + S.lost > 0 && (
                        <p className="mt-2 text-sm">
                            {L('যেগুলোর ফয়সালা হয়েছে, তার', 'Of what was decided,')} <b className={S.recoveryPct >= 70 ? 'text-emerald-700' : 'text-amber-700'}>{pct(S.recoveryPct)}</b> {L('টাকা ফেরত এসেছে।', 'came back as credit.')}
                        </p>
                    )}
                </>
            ) : (
                <p className="mt-2 text-sm text-muted">{L('এই সময়ে কোনো ওষুধ নষ্ট বা মেয়াদ শেষ হয়নি 👍', 'Nothing expired or damaged in this period')}</p>
            )}

            {nearValue > 0 && (
                <button onClick={() => onOpen?.('eligible')} className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl bg-amber-50 px-3 text-left text-sm text-amber-900 hover:bg-amber-100">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span className="flex-1">{L(`তাকে মেয়াদ কাছাকাছি আরও ${taka(Math.round(nearValue))} — এখনই ফেরত দিলে বা আগে বিক্রি করলে লোকসান হয় না`, `${taka(Math.round(nearValue))} more near expiry on the shelf — return or sell first`)}</span>
                </button>
            )}

            {(S.suppliers.length > 0 || S.repeat.length > 0) && (
                <>
                    <button onClick={() => setMore(!more)} className="mt-2 flex min-h-11 items-center gap-1 text-sm font-medium text-brand-700">
                        <ChevronDown className={cx('h-4 w-4 transition', more && 'rotate-180')} /> {more ? L('কম দেখুন', 'Show less') : L('কোম্পানি আর ওষুধ অনুযায়ী দেখুন', 'By company and medicine')}
                    </button>
                    {more && (
                        <div className="grid gap-4 border-t border-line pt-3 md:grid-cols-2">
                            <div>
                                <h3 className="mb-1 text-sm font-semibold">{L('কোন কোম্পানি কেমন ফেরত নেয়', 'How companies take returns')}</h3>
                                <ul className="space-y-1.5 text-sm">
                                    {S.suppliers.map((s) => (
                                        <li key={s.id} className="flex items-center justify-between gap-2">
                                            <span className="min-w-0 truncate">{s.name}</span>
                                            <span className={cx('shrink-0 tabular-nums', s.pct == null ? 'text-muted' : s.pct >= 70 ? 'text-emerald-700' : 'text-rose-700')}>
                                                {s.pct == null ? L(`${taka(Math.round(s.sent))} অপেক্ষায়`, `${taka(Math.round(s.sent))} waiting`) : L(`${pct(s.pct)} ফেরত দিয়েছে`, `${pct(s.pct)} paid back`)}
                                                {s.rejected > 0 && L(` · ${fmtNum(s.rejected)} বার নেয়নি`, ` · refused ${s.rejected}×`)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                {S.suppliers.some((s) => s.pct != null && s.pct < 70) && <p className="mt-1 text-xs text-muted">{L('কম ফেরত দেয় এমন কোম্পানি থেকে অল্প অল্প করে কিনুন, বা অর্ডারের আগে ফেরতের শর্ত লিখিত নিন।', 'Buy smaller lots from companies that pay back less, or get return terms in writing.')}</p>}
                            </div>
                            <div>
                                <h3 className="mb-1 text-sm font-semibold">{L('বারবার নষ্ট / মেয়াদ পার হয়', 'Keeps expiring')}</h3>
                                {S.repeat.length ? (
                                    <>
                                        <ul className="space-y-1.5 text-sm">
                                            {S.repeat.map((x) => (
                                                <li key={x.med.id} className="flex items-center justify-between gap-2">
                                                    <span className="min-w-0 truncate">{x.med.brand}</span>
                                                    <span className="shrink-0 tabular-nums text-rose-700">{L(`${fmtNum(x.times)} বার · ${taka(Math.round(x.value))}`, `${x.times}× · ${taka(Math.round(x.value))}`)}</span>
                                                </li>
                                            ))}
                                        </ul>
                                        <p className="mt-1 text-xs text-muted">{L('এগুলো কম করে কিনুন — ', 'Buy these in smaller lots — ')}<Link to="/pharmacy/stock" className="text-brand-700 underline">{L('অর্ডার লেভেল ঠিক করুন', 'adjust reorder levels')}</Link></p>
                                    </>
                                ) : (
                                    <p className="text-sm text-muted">{L('কোনো ওষুধ একাধিকবার আসেনি।', 'No medicine came up more than once.')}</p>
                                )}
                            </div>
                        </div>
                    )}
                </>
            )}
            {list && <LossList rk={rk} setRk={setRk} onClose={() => setList(false)} onOpen={onOpen} />}
        </Card>
    );
}

/** নষ্ট ওষুধের লিস্ট — which medicines went bad in the period and what happened to each (filters + search). */
function LossList({ rk, setRk, onClose, onOpen }) {
    const st = useStore();
    const { L } = st;
    const all = useMemo(() => lossItems(st, lossRange(rk)), [st, rk]);
    const [kind, setKind] = useState('all');
    const [out, setOut] = useState('all');
    const [q, setQ] = useState('');
    const s = q.trim().toLowerCase();
    const base = all.filter((x) => (kind === 'all' || x.kind === kind) && (!s || `${x.med.brand} ${x.batch || ''}`.toLowerCase().includes(s)));
    const rows = base.filter((x) => out === 'all' || x.outcome === out);
    const sum = rows.reduce((a, x) => a + x.value, 0);
    const cnt = (k) => base.filter((x) => x.outcome === k).length;
    return (
        <DetailDrawer open onClose={onClose} title={L('নষ্ট ওষুধের লিস্ট', 'Bad stock list')} subtitle={L(`${fmtNum(rows.length)}টি · ${taka(Math.round(sum))}`, `${rows.length} · ${taka(Math.round(sum))}`)}>
            <div className="space-y-2">
                <SubTabs aria-label={L('কী হয়েছিল', 'What happened')} value={kind} onChange={setKind} items={[{ value: 'all', label: L('সব', 'All') }, ...Object.entries(KIND_BN).map(([k, bn]) => ({ value: k, label: bn, count: fmtNum(all.filter((x) => x.kind === k).length) }))]} />
                <div className="flex flex-wrap gap-2">
                    <ChoiceMenu label={L('সময়', 'Period')} value={rk} onChange={setRk} options={LOSS_RANGES.map((r) => ({ value: r.value, label: L(r.bn, r.en) }))} />
                    <ChoiceMenu label={L('এখন', 'Now')} value={out} onChange={setOut} options={[{ value: 'all', label: L('যেকোনো অবস্থা', 'Any') }, ...Object.entries(OUTCOME).map(([k, o]) => ({ value: k, label: o.bn, count: fmtNum(cnt(k)) }))]} />
                </div>
                <Input placeholder={L('ওষুধ বা ব্যাচ খুঁজুন…', 'Find medicine or batch…')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {rows.length ? (
                <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
                    {rows.map((x) => (
                        <li key={x.id}>
                            <button onClick={() => (onOpen?.(x.tab), onClose())} className="w-full px-3 py-2.5 text-left hover:bg-slate-50">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium">{x.med.brand}</div>
                                        <div className="text-xs text-muted">
                                            {x.batch ? L(`ব্যাচ ${x.batch}`, `Batch ${x.batch}`) : ''}{x.expiry ? ` · ${L('মেয়াদ', 'exp')} ${fmtDate(x.expiry)}` : ''} · {fmtQty(x.qty, x.med.pack)}
                                        </div>
                                    </div>
                                    <span className="shrink-0 font-semibold tabular-nums">{taka(Math.round(x.value))}</span>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                                    <Badge tone={x.kind === 'expired' ? 'red' : x.kind === 'damaged' ? 'amber' : 'slate'}>{KIND_BN[x.kind]}</Badge>
                                    <Badge tone={OUTCOME[x.outcome].tone}>{OUTCOME[x.outcome].bn}</Badge>
                                    <span className="text-muted">{fmtDate(x.at)} · {x.note}</span>
                                </div>
                            </button>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="mt-4 text-sm text-muted">{L('এই বাছাইয়ে কিছু নেই।', 'Nothing for this filter.')}</p>
            )}
            <a href="#/pharmacy/stock?tab=expiring" className="mt-3 flex min-h-11 items-center justify-center rounded-xl border border-dashed border-line text-sm font-medium text-brand-700 hover:bg-slate-50">
                {L('যেগুলোর মেয়াদ শিগগির শেষ হবে → স্টক পাতায় দেখুন', 'Expiring soon → see the Stock page')}
            </a>
        </DetailDrawer>
    );
}
