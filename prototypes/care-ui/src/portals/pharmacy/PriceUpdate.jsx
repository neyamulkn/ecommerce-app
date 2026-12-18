// Price Update — company MRP change applied in one go, with history.

import { useMemo, useState } from 'react';
import { Percent, CheckCircle2, History, Info, Truck, Package } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, EmptyState, Field, InfoButton, Input, PageHeader, Select, Segmented, SectionTitle, StickyBar } from '../../ui/kit';
import { SupplierMrpFeed } from './flows/Connections';
import { taka, fmtDate, fmtNum, unitName, cx } from '../../lib/format';

export default function PriceUpdate() {
    const { medicines, batches, sales_priceHistory, applyPriceUpdate, L, lang } = useStore();
    const un = (u) => unitName(u, lang);
    const companies = useMemo(() => [...new Set(medicines.map((m) => m.company))].sort(), [medicines]);
    const [company, setCompany] = useState(companies.includes('Square') ? 'Square' : companies[0]);
    const [newMrp, setNewMrp] = useState({}); // medicineId → text (per base unit)
    const [bulk, setBulk] = useState('');
    const [scope, setScope] = useState('new_batches');
    const [note, setNote] = useState('');

    const list = medicines.filter((m) => m.company === company);
    // company price lists and the packet say the STRIP price (৳৬০ / স্ট্রিপ), not one tablet — type it the way it is printed
    const perOf = (m) => (m.pack.length > 1 ? m.pack[m.pack.length - 2] : m.pack[0]);
    const baseOf = (m, text) => (parseFloat(text) || 0) / perOf(m).base;
    const changes = list
        .filter((m) => newMrp[m.id] !== undefined && newMrp[m.id] !== '' && Math.abs(baseOf(m, newMrp[m.id]) - m.mrp) > 0.0001 && parseFloat(newMrp[m.id]) > 0)
        .map((m) => ({ medicineId: m.id, brand: m.brand, old: m.mrp, new: Math.round(baseOf(m, newMrp[m.id]) * 10000) / 10000 }));

    const applyBulk = () => {
        const p = parseFloat(bulk);
        if (!p) return;
        setNewMrp(Object.fromEntries(list.map((m) => [m.id, String(Math.round(m.mrp * perOf(m).base * (1 + p / 100) * 100) / 100)])));
    };

    const apply = () => {
        applyPriceUpdate({ company, changes, scope, note: note || `${company} MRP বদল` });
        setNewMrp({});
        setBulk('');
        setNote('');
    };

    return (
        <div className="mx-auto max-w-4xl">
            <PageHeader title="দাম আপডেট" en="Price update" subtitle={L('কোম্পানি MRP বদলালে সব ওষুধে একসাথে বদলান', 'Apply a company MRP change at once')} />
            <HowItWorks
                id="ph-price-update"
                steps={[
                    { icon: Truck, t: 'কোম্পানি দাম বদলায়' },
                    { icon: Percent, t: 'নতুন MRP লিখুন' },
                    { icon: Package, t: 'নতুন মাল নতুন দামে' },
                ]}
                note="আগের স্টক আগের দামে বিক্রি হবে, নতুন মাল নতুন দামে — প্যাকেটে ছাপা দামের বেশি নেওয়া যায় না।"
            />
            <SupplierMrpFeed />

            <Card className="space-y-3 p-4">
                <Field label="কোম্পানি">
                    <Select
                        value={company}
                        onChange={(e) => {
                            setCompany(e.target.value);
                            setNewMrp({});
                        }}
                    >
                        {companies.map((c) => (
                            <option key={c}>{c}</option>
                        ))}
                    </Select>
                </Field>
                <div className="flex items-end gap-2">
                    <Field label="সব ওষুধে কত % বদলাবে" className="flex-1">
                        <Input inputMode="decimal" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder="যেমন 5 বা -3" />
                    </Field>
                    <Button variant="soft" onClick={applyBulk} disabled={!parseFloat(bulk)}>
                        <Percent className="h-4 w-4" /> প্রয়োগ
                    </Button>
                </div>
            </Card>

            <div className="mt-4 space-y-2">
                {list.map((m) => {
                    const baseU = m.pack[m.pack.length - 1].unit;
                    const per = perOf(m);
                    const val = newMrp[m.id] ?? '';
                    const n = baseOf(m, val); // per base unit
                    const changed = val !== '' && n > 0 && Math.abs(n - m.mrp) > 0.0001;
                    const live = batches.filter((b) => b.medicineId === m.id && b.qty > 0);
                    return (
                        <Card key={m.id} className={cx('p-3.5', changed && 'border-brand-500')}>
                            {/* name keeps ≥10rem: on a phone the old / new price go to the next line instead of squeezing
                                "Seclo 20" into 3 lines under the price (field check 2026-11-21) */}
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="min-w-[10rem] flex-1">
                                    <div className="font-medium">{m.brand}</div>
                                    <div className="text-xs text-muted">
                                        {m.generic} · {fmtNum(live.length)}টি ব্যাচ স্টকে
                                        {live.some((b) => b.mrp != null && Math.abs(b.mrp - m.mrp) > 0.0001) && ` · পুরোনো দামের ব্যাচ: ${live.filter((b) => b.mrp != null && Math.abs(b.mrp - m.mrp) > 0.0001).map((b) => `${b.batch} ${taka(Math.round(b.mrp * per.base * 100) / 100)}`).join(', ')}`}
                                    </div>
                                </div>
                                <div className="text-right text-sm">
                                    <div className="text-xs text-muted">এখন / {un(per.unit)}</div>
                                    <div className="tabular-nums">{taka(Math.round(m.mrp * per.base * 100) / 100)}</div>
                                </div>
                                <div className="w-28">
                                    <div className="text-xs text-muted">নতুন / {un(per.unit)}</div>
                                    <Input inputMode="decimal" className="text-right" value={val} placeholder={String(Math.round(m.mrp * per.base * 100) / 100)} onChange={(e) => setNewMrp({ ...newMrp, [m.id]: e.target.value.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)) })} aria-label={`${m.brand} নতুন দাম / ${un(per.unit)}`} />
                                </div>
                            </div>
                            {changed && (
                                <div className="mt-2 text-xs text-muted">
                                    {per.base > 1 ? <>প্রতি {un(baseU)}: {taka(m.mrp)} → <b className="text-ink">{taka(Math.round(n * 100) / 100)}</b> </> : null}({n > m.mrp ? '+' : ''}
                                    {fmtNum(((n - m.mrp) / m.mrp) * 100, { decimals: 1 })}%){n < m.cost && <span className="ml-1 text-rose-600">· কেনা দামের নিচে!</span>}
                                </div>
                            )}
                        </Card>
                    );
                })}
            </div>

            <Card className="mt-4 space-y-3 p-4">
                <div>
                    <div className="mb-1.5 flex items-center text-[13px] font-medium text-slate-700">
                        নতুন দাম কোন স্টকে চলবে
                        <InfoButton className="-my-2" title="ব্যাচ অনুযায়ী MRP">
                            প্রতিটি ব্যাচের প্যাকেটে আলাদা MRP ছাপা থাকে। প্যাকেটে ছাপা দামের বেশি নেওয়া যায় না।
                        </InfoButton>
                    </div>
                    <Segmented
                        value={scope}
                        onChange={setScope}
                        options={[
                            { value: 'new_batches', label: 'শুধু নতুন ব্যাচে' },
                            { value: 'all', label: 'সব স্টকে এখনই' },
                        ]}
                    />
                    <p className="mt-1.5 flex items-start gap-1.5 text-xs text-muted">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {scope === 'new_batches'
                            ? 'দোকানে থাকা ব্যাচ তাদের গায়ে ছাপা পুরোনো MRP-তেই বিক্রি হবে (POS নিজে ধরবে); এর পরে কেনা ব্যাচ নতুন দামে। ক্যাটালগে নতুন দাম দেখাবে।'
                            : 'দোকানে থাকা সব ব্যাচ নতুন MRP-তে বিক্রি হবে — প্যাকেটের ছাপা দামের বেশি নেওয়া যাবে না।'}
                    </p>
                </div>
                <Field label="নোট">
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={`${company} দামের লিস্ট`} />
                </Field>
            </Card>
            <StickyBar desktop="sticky">
                <Button size="lg" className="w-full" disabled={!changes.length} onClick={apply}>
                    <CheckCircle2 className="h-4 w-4" /> {fmtNum(changes.length)}টি ওষুধের MRP আপডেট করুন
                </Button>
            </StickyBar>

            <Card className="mt-4 p-4">
                <SectionTitle>
                    <span className="flex items-center gap-1.5">
                        <History className="h-4 w-4" /> ইতিহাস
                    </span>
                </SectionTitle>
                {!sales_priceHistory.length && <EmptyState compact tone="slate" icon={History} title="এখনো কোনো দাম বদলানো হয়নি" text="উপরে নতুন দাম দিয়ে আপডেট করলে এখানে দেখাবে।" />}
                <ul className="divide-y divide-line text-sm">
                    {sales_priceHistory.map((h) => (
                        <li key={h.id} className="py-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span>
                                    <b>{h.company}</b> · {fmtDate(h.at)} · {h.note}
                                </span>
                                <Badge>{h.scope === 'all' ? 'সব স্টক' : 'নতুন ব্যাচ'}</Badge>
                            </div>
                            <div className="text-xs text-muted">{h.changes.map((c) => { const m = medicines.find((x) => x.id === c.medicineId); const per = m ? perOf(m) : { base: 1 }; const r = (v) => taka(Math.round(v * per.base * 100) / 100); return `${c.brand} ${r(c.old)}→${r(c.new)}${m && per.base > 1 ? `/${un(per.unit)}` : ""}`; }).join(", ")}</div>
                        </li>
                    ))}
                </ul>
            </Card>
        </div>
    );
}
