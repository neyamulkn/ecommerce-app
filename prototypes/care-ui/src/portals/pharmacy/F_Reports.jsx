// সাপ্লায়ার তুলনা — used by স্টকের হিসাব (Reports.jsx). The other old সব রিপোর্ট parts (ওষুধ / ক্যাটাগরির লাভ, কেনা বনাম
// বিক্রি, কত দিন চলবে) were removed 2026-11-24: কেনা-বেচার হিসাব and নতুন অর্ডার show the same numbers.

import { useMemo, useState } from 'react';
import { Search, Trophy } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Card, Input, Stat, EmptyState } from '../../ui/kit';
import { digits, unitName, cx } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { rateBook, supplierRates } from './F_engine';
import { tk } from './F_ui';


export function SupplierCompare() {
    const st = useStore();
    const { L, medicines, suppliers } = st;
    const [q, setQ] = useState('');
    const rates = useMemo(() => rateBook(st), [st]);
    const supName = (id) => suppliers.find((s) => s.id === id)?.name || `${L('সাপ্লায়ার', 'Supplier')} ${id}`;
    const rows = searchMeds(medicines, q)
        .map((m) => ({ m, list: supplierRates(rates, m.id) }))
        .filter((r) => r.list.length);
    const savings = rows.reduce((a, r) => a + Math.max(0, (r.m.cost - r.list[0].rate) * r.m.pack[0].base), 0);
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
                <Stat label={L('তুলনা করা ওষুধ', 'Medicines compared')} value={digits(rows.length)} />
                <Stat label={L('প্রতি বক্সে সম্ভাব্য সাশ্রয় (মোট)', 'Possible saving per box (sum)')} value={tk(savings)} tone="green" />
            </div>
            <p className="text-xs text-muted">{L('প্রতিটি সাপ্লায়ারের সর্বশেষ রেট (কেনা, অর্ডার, অফার, হট ডিল থেকে)। সবুজ = সবচেয়ে কম দাম।', 'Last rate of every supplier (purchases, POs, offers, hot deals). Green = cheapest.')}</p>
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('ওষুধ খুঁজুন', 'Search medicine')} />
            </div>
            {!rows.length && <EmptyState compact icon={Search} tone="slate" title={L('তুলনা করার মতো রেট নেই', 'No rates to compare')} text={L('কেনা বা সাপ্লায়ারের অফার এলে এখানে দাম পাশাপাশি দেখাবে।', 'Rates show up once you buy or get supplier offers.')} />}
            <div className="grid gap-3 md:grid-cols-2">
                {rows.map(({ m, list }) => {
                    const box = m.pack[0];
                    return (
                        <Card key={m.id} className="p-4">
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="truncate font-semibold">{m.brand}</div>
                                    <div className="text-xs text-muted">
                                        {L('এখন গড় কেনা দাম', 'Current avg cost')} {tk(m.cost * box.base)}/{unitName(box.unit)}
                                    </div>
                                </div>
                                {list.length > 1 && <Badge tone="green">{L(`${tk((list[list.length - 1].rate - list[0].rate) * box.base)} কম`, 'cheaper')}</Badge>}
                            </div>
                            <ul className="space-y-1.5">
                                {list.map((r, i) => (
                                    <li key={r.supplierId} className={cx('flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm', i === 0 ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'bg-slate-50')}>
                                        <span className="min-w-0 flex-1 truncate">
                                            {i === 0 && <Trophy className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />}
                                            {supName(r.supplierId)}
                                            <span className="ml-1 text-xs text-muted">· {r.source}</span>
                                        </span>
                                        <b className="tabular-nums">
                                            {tk(r.rate * box.base)}/{unitName(box.unit)}
                                        </b>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}

/* ---------------- Purchase vs sales ---------------- */

