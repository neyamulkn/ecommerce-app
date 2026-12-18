// Several medicines at once → which supplier has how many, what the whole list costs (offers counted), and two
// suggestions on top: "এক জায়গা থেকে সব" (cheapest supplier that has everything) and "ভাগ করে কিনলে সবচেয়ে সস্তা"
// (each medicine from its cheapest supplier, with the saving). Suppliers who hide prices still show what they carry.

import { Sparkles, Split, Store } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Card, EmptyState } from '../../../ui/kit';
import { masterOf } from '../../../lib/master';
import { fmtNum, taka } from '../../../lib/format';
import { pricesVisible, quotesFor, unitBn } from './marketData';
import { passSupplier } from './Filters';

/** → { rows: [{ s, have: [{ it, m, q }], missing: [m], total, priced }], single, split } */
export function basketOf(st, items, f, area) {
    const master = masterOf(st);
    const lines = items.map((it) => ({ it, m: master.find((x) => x.id === it.medicineId) })).filter((x) => x.m);
    const quotes = lines.map((l) => ({ ...l, qs: quotesFor(st, l.m) }));
    const byS = new Map();
    for (const l of quotes)
        for (const q of l.qs) {
            if (!passSupplier(q.supplier, f, area, q)) continue;
            const row = byS.get(q.supplier.id) || { s: q.supplier, have: [] };
            row.have.push({ ...l, q });
            byS.set(q.supplier.id, row);
        }
    const rows = [...byS.values()].map((r) => {
        const priced = pricesVisible(r.s);
        const total = priced ? r.have.reduce((a, h) => a + h.q.effective * h.it.qty, 0) : null;
        return { ...r, missing: lines.filter((l) => !r.have.some((h) => h.m.id === l.m.id)).map((l) => l.m), total, priced };
    });
    const full = rows.filter((r) => !r.missing.length && r.priced).sort((a, b) => a.total - b.total);
    const single = full[0] || null;
    // cheapest per medicine (priced suppliers that pass the filters)
    const parts = quotes.map((l) => {
        const best = l.qs.filter((q) => pricesVisible(q.supplier) && passSupplier(q.supplier, f, area, q)).sort((a, b) => a.effective - b.effective)[0];
        return best ? { m: l.m, it: l.it, q: best, cost: best.effective * l.it.qty } : { m: l.m, it: l.it, q: null };
    });
    const splitOk = parts.every((p) => p.q);
    const splitTotal = splitOk ? parts.reduce((a, p) => a + p.cost, 0) : null;
    const split = splitOk ? { parts, total: splitTotal, suppliers: [...new Set(parts.map((p) => p.q.supplier.name))] } : null;
    rows.sort((a, b) => a.missing.length - b.missing.length || (a.total ?? 1e12) - (b.total ?? 1e12));
    return { rows, single, split, count: lines.length };
}

export default function BasketResults({ items, f, area, renderCard }) {
    const st = useStore();
    const { rows, single, split, count } = basketOf(st, items, f, area);
    const save = single && split ? Math.round(single.total - split.total) : 0;
    return (
        <div className="space-y-3">
            <div className="grid gap-2 md:grid-cols-2">
                <Card className="space-y-1 bg-emerald-50/60 p-3.5 ring-1 ring-emerald-200">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-900">
                        <Store className="h-4 w-4" /> এক জায়গা থেকে সব
                    </div>
                    {single ? (
                        <p className="text-sm">
                            <b>{single.s.name}</b> — {fmtNum(count)}টাই দেয়, মোট <b className="tabular-nums">{taka(single.total)}</b>
                            {single.total < single.s.minOrder && <span className="block text-xs text-amber-800">সর্বনিম্ন অর্ডার {taka(single.s.minOrder)} — আরও কিছু যোগ করতে হবে</span>}
                        </p>
                    ) : (
                        <p className="text-sm text-muted">কেউ একাই সবগুলো দেয় না (বা দাম খোলা নয়) — নিচে কে কয়টা দেয় দেখুন।</p>
                    )}
                </Card>
                <Card className="space-y-1 bg-violet-50/60 p-3.5 ring-1 ring-violet-200">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-violet-900">
                        <Split className="h-4 w-4" /> ভাগ করে কিনলে সবচেয়ে সস্তা
                    </div>
                    {split ? (
                        <>
                            <p className="text-sm">
                                মোট <b className="tabular-nums">{taka(split.total)}</b> · {fmtNum(split.suppliers.length)} জন সাপ্লায়ার
                                {save > 0 && <span className="font-medium text-emerald-700"> · {taka(save)} বাঁচে</span>}
                            </p>
                            <ul className="text-xs text-muted">
                                {split.parts.map((p) => (
                                    <li key={p.m.id}>
                                        {p.m.brand} ×{fmtNum(p.it.qty)} → {p.q.supplier.name} ({taka(p.q.effective)}/{unitBn(p.q.unit)})
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p className="text-sm text-muted">কিছু ওষুধের দাম খোলা নেই বা কেউ দেয় না — “দাম চান” দিন।</p>
                    )}
                </Card>
            </div>
            {!rows.length && <EmptyState icon={Sparkles} title="ফিল্টারে কাউকে পাওয়া যায়নি" text="ফিল্টার কমিয়ে দেখুন।" compact />}
            <div className="grid gap-2 md:grid-cols-2">
                {rows.map((r) =>
                    renderCard(
                        r,
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge tone={r.missing.length ? 'amber' : 'green'}>
                                    {r.missing.length ? `${fmtNum(count)}টার মধ্যে ${fmtNum(r.have.length)}টা দেয়` : `${fmtNum(count)}টাই দেয়`}
                                </Badge>
                                {r.priced ? <b className="text-lg tabular-nums">{taka(r.total)}</b> : <span className="text-sm text-muted">দাম খোলা নেই — “দাম চান”</span>}
                                {r === single && <Badge tone="green">এক জায়গায় সবচেয়ে কম</Badge>}
                            </div>
                            {r.priced && (
                                <ul className="text-xs text-muted">
                                    {r.have.map((h) => (
                                        <li key={h.m.id}>
                                            {h.m.brand} ×{fmtNum(h.it.qty)} — {taka(h.q.effective)}/{unitBn(h.q.unit)}
                                            {h.q.offer ? ' (অফারসহ)' : ''}
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {r.missing.length > 0 && <p className="text-xs text-amber-800">নেই: {r.missing.map((m) => m.brand).join(', ')}</p>}
                        </div>,
                    ),
                )}
            </div>
        </div>
    );
}
