// Owner: Agent P2. Supplier network pieces used by Suppliers.jsx:
// Find suppliers on the platform (search by company / area → Connect) and the per-distributor
// "Deals · Rates · Credit" view (hot deals, rates, outstanding, BNPL-style credit, order again).

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Star, Send, CheckCircle2, Clock, Flame, CreditCard, Repeat, Gift, Zap } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, Input, LinkButton, SectionTitle } from '../../ui/kit';
import { taka, fmtDate, fmtNum, fmtQty, unitName, daysUntil, unitBase, cx } from '../../lib/format';

export function P2FindSuppliers({ onOpen }) {
    const { stk_platformSuppliers = [], stk_connectRequests = [], suppliers, stk_requestConnect, stk_acceptConnect, L } = useStore();
    const [q, setQ] = useState('');
    const [area, setArea] = useState('all');
    const areas = [...new Set(stk_platformSuppliers.map((p) => p.area))];
    const list = stk_platformSuppliers.filter(
        (p) => (area === 'all' || p.area === area) && (!q || `${p.name} ${p.companies.join(' ')} ${p.area}`.toLowerCase().includes(q.toLowerCase())),
    );
    const reqOf = (id) => stk_connectRequests.find((r) => r.platformId === id);

    return (
        <div className="space-y-3">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input className="pl-9" placeholder={L('কোম্পানি (Square, Incepta…) বা এলাকা', 'Company or area')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ChipTabs bleed={false} aria-label="এলাকা" value={area} onChange={setArea} items={['all', ...areas].map((a) => ({ value: a, label: a === 'all' ? 'সব এলাকা' : a }))} />
            {list.length ? (
                <div className="space-y-2">
                    {list.map((p) => {
                        const r = reqOf(p.id);
                        const connected = r?.status === 'connected' ? suppliers.find((s) => s.id === r.supplierId) : null;
                        return (
                            <Card key={p.id} className="p-3.5">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">{p.name}</div>
                                        <div className="text-xs text-muted">
                                            {p.area} · {p.companies.join(', ')}
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            <Badge tone="amber">
                                                <Star className="h-3 w-3 fill-amber-400 text-amber-400" /> {fmtNum(p.rating)}
                                            </Badge>
                                            {p.sameDay && <Badge tone="green">একই দিনে ডেলিভারি</Badge>}
                                        </div>
                                    </div>
                                    {connected ? (
                                        <Button variant="outline" onClick={() => onOpen(connected.id)}>
                                            <CheckCircle2 className="h-4 w-4" /> খুলুন
                                        </Button>
                                    ) : r ? (
                                        <div className="flex flex-col items-end gap-1">
                                            <Badge tone="blue">
                                                <Clock className="h-3 w-3" /> অপেক্ষায়
                                            </Badge>
                                            <LinkButton className="text-xs" onClick={() => stk_acceptConnect(r.id)}>
                                                সাপ্লায়ার রাজি (ডেমো)
                                            </LinkButton>
                                        </div>
                                    ) : (
                                        <Button variant="outline" onClick={() => stk_requestConnect(p.id)}>
                                            <Send className="h-4 w-4" /> যুক্ত হতে অনুরোধ
                                        </Button>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            ) : (
                <EmptyState icon={Search} tone="slate" compact title="মিল পাওয়া যায়নি" text="নাম / নম্বর জানলে “নতুন সাপ্লায়ার” দিয়ে লোকাল খাতা খুলে আমন্ত্রণ পাঠান।" />
            )}
        </div>
    );
}

export function P2DealsCredit({ s }) {
    const { stk_supplierTerms = {}, stk_schemes = [], medicines, purchases, stk_pastPurchases = [], purchaseOrders = [], createPO, notify, L } = useStore();
    const nav = useNavigate();
    const terms = stk_supplierTerms[s.id] || { creditLimit: 0, termsDays: 0, deals: [] };
    const med = (id) => medicines.find((m) => m.id === id);
    const openPO = purchaseOrders.filter((p) => p.supplierId === s.id && p.status !== 'received').reduce((a, p) => a + p.lines.reduce((x, l) => x + l.qty * (l.rate || 0), 0), 0);
    const used = s.due + openPO;
    const available = Math.max(0, terms.creditLimit - used);
    const pctUsed = terms.creditLimit ? Math.min(100, (used / terms.creditLimit) * 100) : 0;

    const history = useMemo(
        () => [...purchases, ...stk_pastPurchases].filter((p) => p.supplierId === s.id).sort((a, b) => b.at.localeCompare(a.at)),
        [purchases, stk_pastPurchases, s.id],
    );
    // Last rate per medicine from purchase history.
    const rates = useMemo(() => {
        const out = {};
        for (const p of [...history].reverse()) for (const l of p.lines) if (l.rate) out[l.medicineId] = { rate: l.rate, unit: l.unit, at: p.at };
        return Object.entries(out).map(([id, v]) => ({ m: med(Number(id)), ...v }));
    }, [history, medicines]); // eslint-disable-line react-hooks/exhaustive-deps
    const deals = [...terms.deals.filter((d) => daysUntil(d.validTill) >= 0), ...stk_schemes.filter((x) => x.supplierId === s.id && daysUntil(x.validTill) >= 0).map((x) => ({ id: x.id, medicineId: x.medicineId, unit: x.unit, note: x.note, validTill: x.validTill, scheme: true }))];

    const orderAgain = (p) => {
        const lines = p.lines.map((l) => ({ medicineId: l.medicineId, unit: l.unit, qty: l.qty, rate: l.rate || Math.round((med(l.medicineId)?.cost || 0) * unitBase(med(l.medicineId), l.unit)) }));
        const total = lines.reduce((a, l) => a + l.qty * l.rate, 0);
        if (terms.creditLimit && total > available) notify(`সতর্কতা: অর্ডার ${taka(total)}, কিন্তু বাকিতে নেওয়া যাবে ${taka(available)} — সাপ্লায়ার কিছু নগদ চাইতে পারে`, 'error');
        createPO({ supplierId: s.id, lines, fromRequest: null, reorderOf: p.id });
        nav('/pharmacy/buy-list?tab=po');
    };
    const dealPO = (d) => {
        const m = med(d.medicineId);
        createPO({ supplierId: s.id, lines: [{ medicineId: d.medicineId, unit: d.unit, qty: d.scheme ? 10 : 3, rate: d.rate || Math.round(m.cost * m.pack[0].base) }], fromRequest: null, deal: d.id });
        nav('/pharmacy/buy-list?tab=po');
    };

    return (
        <div className="space-y-4">
            <Card className="p-3.5">
                <div className="mb-2 flex items-center gap-2 font-semibold">
                    <CreditCard className="h-4 w-4 text-brand-700" /> {L('ক্রেডিট (বাকিতে কেনা)', 'Credit line')}
                </div>
                {terms.creditLimit ? (
                    <>
                        <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                            <div className={cx('h-full rounded-full', pctUsed > 85 ? 'bg-rose-500' : pctUsed > 60 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${pctUsed}%` }} />
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                            <div>
                                <div className="text-muted">সীমা</div>
                                <b className="text-sm tabular-nums">{taka(terms.creditLimit)}</b>
                            </div>
                            <div>
                                <div className="text-muted">ব্যবহার (দেনা + চলতি অর্ডার)</div>
                                <b className="text-sm tabular-nums text-amber-700">{taka(used)}</b>
                            </div>
                            <div>
                                <div className="text-muted">আরও নেওয়া যাবে</div>
                                <b className="text-sm tabular-nums text-emerald-700">{taka(available)}</b>
                            </div>
                        </div>
                        <p className="mt-2 text-xs text-muted">
                            টাকা দেওয়ার সময় {fmtNum(terms.termsDays)} দিন · বাকি {taka(s.due)}
                            {openPO > 0 && ` · চলতি অর্ডার ${taka(openPO)}`}
                        </p>
                    </>
                ) : (
                    <p className="text-sm text-muted">এই সাপ্লায়ার এখনো বাকির সীমা দেয়নি — অ্যাপে যুক্ত হলে সাপ্লায়ার নিজের অ্যাপ থেকে দেবে।</p>
                )}
            </Card>

            <div>
                <SectionTitle>
                    <span className="flex items-center gap-1.5">
                        <Flame className="h-4 w-4 text-rose-500" /> গরম অফার ও স্কিম
                    </span>
                </SectionTitle>
                {deals.length ? (
                    <div className="space-y-2">
                        {deals.map((d) => (
                            <div key={d.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                                {d.scheme ? <Gift className="h-5 w-5 text-emerald-600" /> : <Zap className="h-5 w-5 text-rose-500" />}
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium">{med(d.medicineId)?.brand}</div>
                                    <div className="text-xs text-muted">
                                        {d.note} · {fmtNum(daysUntil(d.validTill))} দিন বাকি
                                    </div>
                                </div>
                                <Button variant="outline" onClick={() => dealPO(d)}>
                                    অর্ডার
                                </Button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-muted">এখন কোনো অফার নেই</p>
                )}
            </div>

            <div>
                <SectionTitle>{L('শেষ কেনা রেট', 'Last rates')}</SectionTitle>
                {rates.length ? (
                    <ul className="divide-y divide-line rounded-2xl border border-line text-sm">
                        {rates.map((r) => (
                            <li key={r.m?.id} className="flex items-center gap-2 px-3 py-2">
                                <span className="flex-1">{r.m?.brand}</span>
                                <span className="text-xs text-muted">{fmtDate(r.at)}</span>
                                <b className="tabular-nums">
                                    {taka(r.rate)}/{unitName(r.unit)}
                                </b>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-muted">এখনো কেনা হয়নি</p>
                )}
            </div>

            <div>
                <SectionTitle>
                    <span className="flex items-center gap-1.5">
                        <Repeat className="h-4 w-4" /> {L('আগের অর্ডার আবার দিন', 'Order again')}
                    </span>
                </SectionTitle>
                {history.length ? (
                    <div className="space-y-2">
                        {history.slice(0, 4).map((p) => (
                            <div key={p.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium">
                                        {p.id} · {fmtDate(p.at)}
                                    </div>
                                    <div className="truncate text-xs text-muted">{p.lines.map((l) => `${med(l.medicineId)?.brand} × ${fmtQty(l.qty, l.unit)}`).join(', ')}</div>
                                </div>
                                <Button variant="outline" onClick={() => orderAgain(p)}>
                                    <Repeat className="h-4 w-4" /> আবার
                                </Button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-muted">আগের কোনো অর্ডার নেই</p>
                )}
            </div>
        </div>
    );
}
