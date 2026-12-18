// Hot deals / schemes pushed to connected pharmacies, and the MRP update feed (publish price change → pharmacies notified).

import { useState } from 'react';
import { Flame, Plus, Send, TrendingUp, TrendingDown, Eye, ShoppingCart, BellRing, Store } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, FormDrawer, Input, PageHeader, Segmented, Select, StatusBadge, confirmAsk } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtNum, fmtQty, digits, daysFromNow, daysUntil, cx } from '../../lib/format';
import { Note, useTab } from '../admin/common';

const KIND = { scheme: ['স্কিম (ফ্রি)', 'Scheme (free)'], discount: ['ছাড় %', 'Discount %'], flash: ['আজকের ছাড়', 'Today\'s deal'] };
const n = (v) => fmtNum(v);

export default function Deals() {
    const [tab, setTab] = useTab('deals');
    const { sup_deals = [], sup_mrpFeed = [], L } = useStore();
    return (
        <div>
            <PageHeader title="হট ডিল · MRP বদল" en="Deals & MRP" subtitle={L('সংযুক্ত ফার্মেসিতে স্কিম/অফার পাঠান — দাম বদলালে সবাই সাথে সাথে জানবে', 'Send schemes/offers to linked pharmacies — price changes reach everyone at once')} />
            <HowItWorks
                id="supplier-deals"
                steps={[
                    { icon: Flame, t: L('স্কিম / ছাড় বানান', 'Make scheme / discount') },
                    { icon: Store, t: L('দোকানে পাঠান', 'Send to shops') },
                    { icon: ShoppingCart, t: L('অর্ডার আসে', 'Orders come') },
                ]}
                note={L('শুধু সংযুক্ত দোকানে যায় · MRP বদল জানালে দোকান নিজের দাম নিজে নিশ্চিত করে', 'Goes to linked shops only · on an MRP change, each shop confirms its own price')}
            />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'deals', label: L('হট ডিল / স্কিম', 'Hot deals / schemes'), count: n(sup_deals.filter((d) => d.status === 'live').length) },
                    { value: 'mrp', label: L('MRP বদলের খবর', 'MRP changes'), count: n(sup_mrpFeed.length) },
                ]}
            />
            {tab === 'deals' ? <DealsTab /> : <MrpTab />}
        </div>
    );
}

function DealsTab() {
    const { sup_deals = [], sup_catalog, supplierOutletBook, medicineById, sup_pushDeal, bizUpdate, notify, L } = useStore();
    const connected = supplierOutletBook.filter((o) => o.status === 'connected');
    const blank = () => ({ medicineId: sup_catalog[0]?.medicineId, kind: 'scheme', buyQty: 10, freeQty: 1, discountPct: 5, days: 14, outletIds: connected.map((o) => o.id) });
    const [f, setF] = useState(null);
    const set = (p) => setF((x) => ({ ...x, ...p }));
    const m = f && medicineById(Number(f.medicineId));
    const unit = f && (sup_catalog.find((c) => c.medicineId === Number(f.medicineId))?.unit || 'Box');
    const title = f && m ? (f.kind === 'scheme' ? `${m.brand} — ${fmtQty(Number(f.buyQty) || 0, unit)}-এ ${fmtQty(Number(f.freeQty) || 0, unit)} ফ্রি` : f.kind === 'discount' ? `${m.brand} — ${digits(f.discountPct)}% ছাড়` : `${m.brand} — আজকের বিশেষ দর (${digits(f.discountPct)}% কম)`) : '';

    const push = () => {
        if (!f.outletIds.length) {
            notify(L('অন্তত একটি ফার্মেসি বাছুন', 'Pick at least one pharmacy'), 'error');
            return false; // FormDrawer stays open
        }
        sup_pushDeal({ title, medicineId: Number(f.medicineId), kind: f.kind, buyQty: Number(f.buyQty) || 0, freeQty: Number(f.freeQty) || 0, discountPct: Number(f.discountPct) || 0, unit, validTill: daysFromNow(f.kind === 'flash' ? 0 : Number(f.days) || 7), audience: 'connected', outletIds: f.outletIds });
        setF(null);
    };

    return (
        <>
            <div className="mb-3 flex justify-end">
                <Button onClick={() => setF(blank())}>
                    <Plus className="h-4 w-4" /> {L('নতুন ডিল', 'New deal')}
                </Button>
            </div>
            {sup_deals.length === 0 && <EmptyState icon={Flame} title={L('এখনো কোনো ডিল নেই', 'No deals yet')} text={L('স্কিম বা ছাড় দিয়ে সংযুক্ত ফার্মেসিতে একসাথে জানান — অর্ডার বাড়বে।', 'Tell all linked pharmacies at once with a scheme or discount — more orders.')} actionLabel={L('নতুন ডিল', 'New deal')} onAction={() => setF(blank())} />}
            <div className="grid gap-3 md:grid-cols-2">
                {sup_deals.map((d) => {
                    const live = d.status === 'live' && daysUntil(d.validTill) >= 0;
                    return (
                        <Card key={d.id} className={cx('p-4', live && 'border-amber-300')}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 font-semibold">
                                        <Flame className={cx('h-4 w-4', live ? 'text-amber-500' : 'text-slate-300')} /> {d.title}
                                    </div>
                                    <div className="text-xs text-muted">
                                        {KIND[d.kind] ? L(...KIND[d.kind]) : d.kind} · {L('মেয়াদ', 'till')} {shortDate(d.validTill)} · {L(`${n(d.outletIds.length)}টি ফার্মেসি`, `${n(d.outletIds.length)} pharmacies`)}
                                    </div>
                                </div>
                                <StatusBadge status={live ? 'active' : 'closed'} label={live ? L('চলছে', 'Live') : L('শেষ', 'Ended')} />
                            </div>
                            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                                <div className="rounded-xl bg-slate-50 p-2"><BellRing className="mx-auto h-4 w-4 text-slate-400" />{n(d.outletIds.length)} {L('পাঠানো', 'sent')}</div>
                                <div className="rounded-xl bg-slate-50 p-2"><Eye className="mx-auto h-4 w-4 text-slate-400" />{n(d.views)} {L('দেখেছে', 'seen')}</div>
                                <div className="rounded-xl bg-slate-50 p-2"><ShoppingCart className="mx-auto h-4 w-4 text-slate-400" />{n(d.orders)} {L('অর্ডার', 'orders')}</div>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {live && (
                                    <>
                                        <Button variant="outline" onClick={() => bizUpdate('sup_deals', d.id, (x) => ({ views: x.views + 1 }), L('রিমাইন্ডার পাঠানো — যারা দেখেনি তারা আবার পাবে', 'Reminder sent — those who did not see it get it again'))}>
                                            <Send className="h-4 w-4" /> {L('আবার মনে করান', 'Remind again')}
                                        </Button>
                                        <Button variant="ghost" onClick={() => bizUpdate('sup_deals', d.id, (x) => ({ orders: x.orders + 1, views: x.views + 1 }), L('ডেমো: একটি ফার্মেসি এই ডিলে অর্ডার দিয়েছে', 'Demo: a pharmacy ordered on this deal'))}>
                                            {L('ডেমো: অর্ডার এলো', 'Demo: order came')}
                                        </Button>
                                        <Button variant="ghost" className="text-rose-600" onClick={async () => { if (await confirmAsk({ title: L('ডিল বন্ধ করবেন?', 'End this deal?'), body: L(`${d.title} — ফার্মেসিতে আর দেখাবে না।`, `${d.title} — pharmacies will no longer see it.`), confirmText: L('হ্যাঁ, বন্ধ করুন', 'Yes, end it'), tone: 'danger' })) bizUpdate('sup_deals', d.id, { status: 'ended' }, L('ডিল বন্ধ — ফার্মেসিতে আর দেখাবে না', 'Deal ended — pharmacies no longer see it')); }}>
                                            {L('বন্ধ', 'End')}
                                        </Button>
                                    </>
                                )}
                            </div>
                        </Card>
                    );
                })}
            </div>

            <FormDrawer open={!!f} onClose={() => setF(null)} title={L('হট ডিল পাঠান', 'Send hot deal')} saveText={<><Send className="h-4 w-4" /> {L(`${n(f?.outletIds.length || 0)}টি ফার্মেসিতে পাঠান`, `Send to ${n(f?.outletIds.length || 0)} pharmacies`)}</>} onSave={push}>
                {f && (
                    <div className="space-y-4">
                        <Field label={L('পণ্য', 'Product')}>
                            <Select value={f.medicineId} onChange={(e) => set({ medicineId: Number(e.target.value) })}>
                                {sup_catalog.filter((c) => c.available).map((c) => (
                                    <option key={c.id} value={c.medicineId}>
                                        {medicineById(c.medicineId)?.brand} — {taka(c.rate)} {L('প্রতি', 'per')} {fmtQty(1, c.unit)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Segmented value={f.kind} onChange={(v) => set({ kind: v })} options={Object.entries(KIND).map(([value, label]) => ({ value, label: L(...label) }))} />
                        {f.kind === 'scheme' ? (
                            <div className="grid grid-cols-2 gap-2">
                                <Field label={L(`কত ${fmtQty(1, unit).replace(/^\S+\s/, '')} কিনলে`, `Buy how many ${fmtQty(1, unit).replace(/^\S+\s/, '')}`)}>
                                    <Input inputMode="numeric" value={f.buyQty} onChange={(e) => set({ buyQty: e.target.value.replace(/\D/g, '') })} />
                                </Field>
                                <Field label={L(`কত ${fmtQty(1, unit).replace(/^\S+\s/, '')} ফ্রি`, `How many ${fmtQty(1, unit).replace(/^\S+\s/, '')} free`)}>
                                    <Input inputMode="numeric" value={f.freeQty} onChange={(e) => set({ freeQty: e.target.value.replace(/\D/g, '') })} />
                                </Field>
                            </div>
                        ) : (
                            <Field label={L('ছাড় %', 'Discount %')}>
                                <Input inputMode="decimal" value={f.discountPct} onChange={(e) => set({ discountPct: e.target.value.replace(/[^\d.]/g, '') })} placeholder={L('যেমন ৫', 'e.g. 5')} />
                            </Field>
                        )}
                        {f.kind !== 'flash' && (
                            <Field label={L('কত দিন চলবে', 'How many days')}>
                                <Segmented value={String(f.days)} onChange={(v) => set({ days: Number(v) })} options={['3', '7', '14', '30'].map((v) => ({ value: v, label: L(`${digits(v)} দিন`, `${digits(v)} days`) }))} />
                            </Field>
                        )}
                        <div>
                            <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কোন ফার্মেসি (সংযুক্ত)', 'Which pharmacies (linked)')}</div>
                            <div className="flex flex-wrap gap-2">
                                {connected.map((o) => {
                                    const on = f.outletIds.includes(o.id);
                                    return (
                                        <button key={o.id} type="button" aria-pressed={on} onClick={() => set({ outletIds: on ? f.outletIds.filter((x) => x !== o.id) : [...f.outletIds, o.id] })} className={cx('min-h-11 rounded-full px-4 text-sm ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line')}>
                                            {o.name}
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="mt-1 text-xs text-muted">{L('শুধু সংযুক্ত ফার্মেসি — অচেনা দোকানে একসাথে মেসেজ নয়।', 'Linked pharmacies only — no mass messages to unknown shops.')}</p>
                        </div>
                        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                            <b>{L('দেখতে যেমন হবে:', 'Shops will see:')}</b> 🔥 {title} · {f.kind === 'flash' ? 'আজ রাত পর্যন্ত' : `${digits(f.days)} দিন`}
                        </div>
                    </div>
                )}
            </FormDrawer>
        </>
    );
}

function MrpTab() {
    const { sup_mrpFeed = [], sup_catalog, supplierOutletBook, medicineById, sup_publishMrp, notify, L } = useStore();
    const [f, setF] = useState(null);
    const connected = supplierOutletBook.filter((o) => o.status === 'connected').length;
    const m = f && medicineById(Number(f.medicineId));

    const publish = () => {
        const v = parseFloat(f.newMrp);
        if (!(v > 0) || v === m.mrp) {
            notify(!(v > 0) ? L('নতুন MRP দিন', 'Enter the new MRP') : L('দাম একই — কিছু বদলায়নি', 'Same price — nothing changed'), 'error');
            return false; // FormDrawer stays open
        }
        sup_publishMrp({ medicineId: m.id, newMrp: v, effective: f.effective, note: f.note });
        setF(null);
    };

    return (
        <>
            <Note>{L('কোম্পানির নতুন দামের লিস্ট এলে এখানে জানান — সংযুক্ত ফার্মেসি নোটিফিকেশন পাবে, তাদের “দাম আপডেট” পাতায় পরামর্শ যাবে (নিজের দাম নিজে নিশ্চিত করবে)। অ্যাডমিন যাচাই করে সবার লিস্টে দেবে।', 'When a company sends a new price list, post it here — linked pharmacies get a notification and a tip on their “Price update” page (they confirm their own price). Admin checks it and adds it to everyone\'s list.')}</Note>
            <div className="my-3 flex justify-end">
                <Button onClick={() => setF({ medicineId: sup_catalog[0]?.medicineId, newMrp: '', effective: daysFromNow(0), note: '' })}>
                    <Plus className="h-4 w-4" /> {L('MRP বদল জানান', 'Post MRP change')}
                </Button>
            </div>
            {sup_mrpFeed.length === 0 && <EmptyState icon={TrendingUp} title={L('এখনো কোনো MRP বদল জানানো হয়নি', 'No MRP change posted yet')} text={L('কোম্পানি দাম বদলালে এখানে জানান — সংযুক্ত ফার্মেসি সাথে সাথে পাবে।', 'When a company changes a price, post it here — linked pharmacies get it at once.')} />}
            <div className="space-y-2">
                {sup_mrpFeed.map((x) => {
                    const med = medicineById(x.medicineId);
                    const up = x.newMrp > x.oldMrp;
                    return (
                        <Card key={x.id} className="flex items-center gap-3 p-3">
                            <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', up ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600')}>{up ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}</span>
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">
                                    {med?.brand} <span className="tabular-nums">{taka(x.oldMrp)} → <b>{taka(x.newMrp)}</b></span>
                                </div>
                                <div className="truncate text-xs text-muted">
                                    {L('চালু', 'From')} {shortDate(x.effective)} · {x.note || '—'} · {L(`${n(x.notified)}টি ফার্মেসি জানানো হয়েছে`, `${n(x.notified)} pharmacies told`)}
                                </div>
                            </div>
                            <Badge tone="green">{L('জানানো হয়েছে', 'Posted')}</Badge>
                        </Card>
                    );
                })}
            </div>

            <FormDrawer open={!!f} onClose={() => setF(null)} title={L('MRP বদল জানান', 'Post MRP change')} dirty={!!(f?.newMrp || f?.note)} saveText={<><Send className="h-4 w-4" /> {L(`${n(connected)}টি ফার্মেসিকে জানান`, `Tell ${n(connected)} pharmacies`)}</>} onSave={publish}>
                {f && (
                    <div className="space-y-4">
                        <Field label={L('পণ্য', 'Product')}>
                            <Select value={f.medicineId} onChange={(e) => setF({ ...f, medicineId: Number(e.target.value) })}>
                                {sup_catalog.map((c) => (
                                    <option key={c.id} value={c.medicineId}>
                                        {medicineById(c.medicineId)?.brand}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <div className="grid grid-cols-2 gap-2">
                            <Field label={L('এখনকার MRP (প্রতি ছোট একক)', 'Current MRP (per smallest unit)')}>
                                <Input disabled value={m ? m.mrp : ''} />
                            </Field>
                            <Field label={L('নতুন MRP', 'New MRP')}>
                                <Input inputMode="decimal" value={f.newMrp} onChange={(e) => setF({ ...f, newMrp: e.target.value.replace(/[^\d.]/g, '') })} placeholder="৳" />
                            </Field>
                        </div>
                        <Field label={L('কবে থেকে চালু', 'Effective from')}>
                            <Input type="date" value={f.effective} onChange={(e) => setF({ ...f, effective: e.target.value })} />
                        </Field>
                        <Field label={L('সূত্র / নোট', 'Source / note')}>
                            <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={L('যেমন: Square দামের লিস্ট — নভেম্বর ২০২৬', 'e.g. Square price list — November 2026')} />
                        </Field>
                        <p className="text-xs text-muted">{L('পুরোনো দামের স্টক ফার্মেসি পুরোনো MRP-তেই বেচতে পারবে — নতুন ব্যাচে নতুন MRP।', 'Pharmacies can sell old stock at the old MRP — new MRP on new batches.')}</p>
                    </div>
                )}
            </FormDrawer>
        </>
    );
}
