// ওষুধের ইতিহাস — one medicine's whole story on one screen, newest first, grouped by day:
// কেনা → স্টকে ঢোকা → বিক্রি → ফেরত → ঠিক করা → নষ্ট / মেয়াদ শেষ → ট্রান্সফার, plus দাম বদল.
// NOT a new record: it only reads the same stock movements as স্টকের হিসাব (Movements.jsx) and sales_priceHistory.
// Lives as the "ইতিহাস" tab of the medicine drawer (Medicines.jsx). Rules: docs/pharmacy/medicine-timeline.md

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Tag, History } from 'lucide-react';
import { useStore } from '../../mock/store';
import { ChipTabs, EmptyState } from '../../ui/kit';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import { taka, fmtQty, fmtNum, fmtDate, fmtTime, unitName, cx } from '../../lib/format';
import { stockWord } from './P2_shared';

const dayKey = (at) => String(at).slice(0, 10);

/** All events of one medicine (pure — the real build gets the same rows from GET /medicines/{id}/timeline). */
export function timelineOf(medId, { movements = [], history = [], priceHistory = [] }) {
    const moves = [...movements, ...history]
        .filter((m) => m.medicineId === medId)
        .map((m) => ({ kind: 'move', id: `mv-${m.id}`, at: m.at, m }));
    const prices = priceHistory.flatMap((p) =>
        (p.changes || [])
            .filter((c) => c.medicineId === medId && c.old !== c.new)
            .map((c, i) => ({ kind: 'price', id: `pr-${p.id}-${i}`, at: p.at, p, c })),
    );
    return [...moves, ...prices].sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

export default function MedTimeline({ m }) {
    const { movements = [], stk_movementHistory = [], sales_priceHistory = [], purchases = [], stk_pastPurchases = [], suppliers = [], lang, L } = useStore();
    const [view, setView] = useState('all');

    const all = useMemo(
        () => timelineOf(m.id, { movements, history: stk_movementHistory, priceHistory: sales_priceHistory }),
        [m.id, movements, stk_movementHistory, sales_priceHistory],
    );
    const rows = useMemo(
        () =>
            all.filter((e) =>
                view === 'all' ? true : view === 'price' ? e.kind === 'price' : e.kind === 'move' && (view === 'in' ? e.m.qty > 0 : e.m.qty < 0),
            ),
        [all, view],
    );
    // the drawer is always narrow → rows add up ("আরও দেখুন") on every screen; meta is Laravel-shaped like useLocalTable's
    const PER = 20;
    const [shown, setShown] = useState({ key: '', n: PER });
    const key = `${m.id}:${view}`;
    const n = shown.key === key ? shown.n : PER;
    const tbl = {
        data: rows.slice(0, n),
        meta: { current_page: Math.ceil(n / PER), last_page: Math.max(1, Math.ceil(rows.length / PER)), per_page: PER, total: rows.length, from: rows.length ? 1 : 0, to: Math.min(n, rows.length) },
        loadMore: () => setShown({ key, n: n + PER }),
    };

    const supplierOf = (ref) => {
        const p = [...purchases, ...stk_pastPurchases].find((x) => x.id === ref);
        return p ? suppliers.find((s) => s.id === p.supplierId)?.name || p.supplierName : null;
    };
    const small = m.pack[m.pack.length - 1].unit;
    const inQty = all.filter((e) => e.kind === 'move' && e.m.qty > 0).reduce((a, e) => a + e.m.qty, 0);
    const outQty = all.filter((e) => e.kind === 'move' && e.m.qty < 0).reduce((a, e) => a - e.m.qty, 0);
    const count = (v) => (v === 'price' ? all.filter((e) => e.kind === 'price').length : v === 'in' ? all.filter((e) => e.kind === 'move' && e.m.qty > 0).length : all.filter((e) => e.kind === 'move' && e.m.qty < 0).length);

    if (!all.length) return <EmptyState icon={History} title={L('এখনো কোনো ইতিহাস নেই', 'No history yet')} text={L('কেনা, বিক্রি বা স্টক ঠিক করলে এখানে দিন ধরে আসবে।', 'Buying, selling or correcting stock shows here day by day.')} />;

    // group the visible page by day
    const days = [];
    for (const e of tbl.data) {
        const k = dayKey(e.at);
        if (days[days.length - 1]?.k !== k) days.push({ k, items: [] });
        days[days.length - 1].items.push(e);
    }

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-900 ring-1 ring-emerald-100">
                    {L('মোট এসেছে', 'Total in')} <div className="text-sm font-semibold">{fmtQty(inQty, m.pack)}</div>
                </div>
                <div className="rounded-xl bg-rose-50 p-2.5 text-rose-900 ring-1 ring-rose-100">
                    {L('মোট গেছে', 'Total out')} <div className="text-sm font-semibold">{fmtQty(outQty, m.pack)}</div>
                </div>
            </div>

            <ChipTabs
                aria-label={L('কী দেখাবে', 'Show')}
                value={view}
                onChange={setView}
                items={[
                    { value: 'all', label: L('সব', 'All'), count: all.length },
                    { value: 'in', label: L('এসেছে', 'In'), count: count('in') },
                    { value: 'out', label: L('গেছে', 'Out'), count: count('out') },
                    { value: 'price', label: L('দাম বদল', 'Price'), count: count('price') },
                ]}
            />

            {!rows.length ? (
                <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-muted">{L('এই ভাগে কিছু নেই', 'Nothing here')}</p>
            ) : (
                <ol className="space-y-3">
                    {days.map((d) => (
                        <li key={d.k}>
                            <div className="mb-1 text-xs font-semibold text-muted">{fmtDate(d.k)}</div>
                            <ol className="relative space-y-2 border-l-2 border-line pl-4">
                                {d.items.map((e) => (
                                    <li key={e.id} className="relative">
                                        <span
                                            aria-hidden="true"
                                            className={cx(
                                                'absolute -left-[23px] top-1 grid h-3.5 w-3.5 place-items-center rounded-full ring-2 ring-white',
                                                e.kind === 'price' ? 'bg-violet-500' : e.m.qty > 0 ? 'bg-emerald-500' : 'bg-rose-500',
                                            )}
                                        />
                                        {e.kind === 'price' ? (
                                            <div className="flex items-start gap-2">
                                                <Tag className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="font-medium">
                                                        {L('দাম বদল', 'Price change')}: {taka(e.c.old)} → {taka(e.c.new)}/{unitName(small, lang)}
                                                    </div>
                                                    <div className="text-xs text-muted">
                                                        {fmtTime(e.at)}
                                                        {e.p.by && ` · ${e.p.by}`}
                                                        {e.p.note && ` · ${e.p.note}`}
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <MoveRow e={e} m={m} supplier={/^PUR/.test(e.m.ref || '') ? supplierOf(e.m.ref) : null} lang={lang} />
                                        )}
                                    </li>
                                ))}
                            </ol>
                        </li>
                    ))}
                </ol>
            )}

            {rows.length > PER && <DataTablePagination type="loadMoreButton" meta={tbl.meta} page={tbl.meta.current_page} perPage={PER} loadMore={tbl.loadMore} />}

            <Link to={`/pharmacy/movements?med=${m.id}`} className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-line text-sm font-medium">
                {L('টেবিলে পুরো খাতা দেখুন →', 'Full ledger as a table →')}
            </Link>
        </div>
    );
}

function MoveRow({ e, m, supplier, lang }) {
    const mv = e.m;
    const isIn = mv.qty > 0;
    const Icon = isIn ? ArrowDownLeft : ArrowUpRight;
    const sale = /^INV/.test(mv.ref || '');
    return (
        <div className="flex items-start gap-2">
            <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', isIn ? 'text-emerald-600' : 'text-rose-600')} />
            <div className="min-w-0 flex-1">
                <div className="font-medium">
                    {stockWord(mv.type, lang)}
                    {mv.reason && <span className="font-normal text-muted"> · {stockWord(mv.reason, lang)}</span>}
                </div>
                <div className="text-xs text-muted">
                    {fmtTime(mv.at)}
                    {supplier && ` · ${supplier}`}
                    {mv.batch && ` · ব্যাচ ${mv.batch}`}
                    {mv.ref && (sale ? (
                        <>
                            {' · '}
                            <Link to={`/pharmacy/sales?q=${encodeURIComponent(mv.ref)}`} className="text-brand-700 underline-offset-2 hover:underline">{mv.ref}</Link>
                        </>
                    ) : ` · ${mv.ref}`)}
                </div>
            </div>
            <div className={cx('shrink-0 text-right text-sm font-semibold tabular-nums', isIn ? 'text-emerald-700' : 'text-rose-700')}>
                {isIn ? '+' : '−'}
                {fmtQty(Math.abs(mv.qty), m.pack)}
                <div className="text-[11px] font-normal text-muted">{fmtNum(Math.abs(mv.qty))}</div>
            </div>
        </div>
    );
}
