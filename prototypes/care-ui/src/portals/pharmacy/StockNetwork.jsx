// Stock Network (Pro) — find a medicine in nearby pharmacies and trade pharmacy-to-pharmacy:
// Sell / Credit / Borrow (return in kind) / Redirect patient (no accounting). Ledger per pharmacy.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, MapPin, Network, ArrowUpRight, ArrowDownLeft, Repeat, BookOpen, Check, X, Truck, PackageCheck, Inbox, Store, Send, Phone } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, LinkButton, PageHeader, QtyStepper, Select, StatusBadge, Drawer, SectionTitle, Stat, Segmented } from '../../ui/kit';
import { taka, fmtQty, fmtNum, fmtKm, fmtTime, fmtDate, unitBase, unitName, isToday, cx } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { SHARING_SHORT, nearbyView, ownShop, withGeo } from '../../mock/slices/network';
import NearbyMap, { ListMapToggle, toMapItem } from '../../ui/NearbyMap';
import { PIN } from '../../ui/mapPins';
import { isOpenNow } from '../../lib/geo';
import { OurLiquidations } from './flows/Connections';

const OUR = 'shifa';
const TYPE = {
    sell: { label: 'নগদে কেনা', en: 'Sell', bn: 'মাল নিয়ে নগদ টাকা', tone: 'blue' },
    credit: { label: 'বাকিতে', en: 'Credit', bn: 'টাকা পরে দেওয়া', tone: 'amber' },
    borrow: { label: 'ধার', en: 'Borrow', bn: 'পরে একই ওষুধ ফেরত', tone: 'violet' },
    redirect: { label: 'রোগী পাঠানো', en: 'Redirect', bn: 'কোনো হিসাব নেই', tone: 'slate' },
};
const STATUS = {
    pending: { bn: 'অপেক্ষায়', en: 'Pending', tone: 'amber' }, accepted: { bn: 'রাজি হয়েছে', en: 'Accepted', tone: 'blue' }, declined: { bn: 'রাজি হয়নি', en: 'Declined', tone: 'slate' },
    completed: { bn: 'শেষ', en: 'Completed', tone: 'green' }, credit_due: { bn: 'টাকা বাকি', en: 'Credit due', tone: 'amber' }, return_pending: { bn: 'ফেরত বাকি', en: 'Return pending', tone: 'violet' },
    settled: { bn: 'মিটে গেছে', en: 'Settled', tone: 'green' }, redirected: { bn: 'রোগী পাঠানো', en: 'Redirected', tone: 'slate' },
};
const when = (iso) => (isToday(iso) ? fmtTime(iso) : fmtDate(iso));
const kmText = (km) => fmtKm(km);

export default function StockNetwork() {
    const { medicines, networkPharmacies, p2p, stockOf, medicineById, pcSimulateIncomingP2P, L } = useStore();
    const [params] = useSearchParams();
    const [tab, setTab] = useState('find');
    const [q, setQ] = useState('');
    const [medId, setMedId] = useState(params.get('med') ? Number(params.get('med')) : null);
    const [reqFor, setReqFor] = useState(null); // pharmacy id

    const others = networkPharmacies.filter((p) => p.id !== OUR);
    const phName = (id) => (id === OUR ? 'Shifa (আমরা)' : networkPharmacies.find((p) => p.id === id)?.name ?? id);
    const matches = q.trim().length >= 2 ? searchMeds(medicines, q, { limit: 6 }) : [];
    const med = medId ? medicineById(medId) : null;
    // Respect each pharmacy's own sharing setting (none / availability / approximate / quantity).
    // Distance + open-now from OUR shop's position (coords), status from nearbyView only.
    const shop = ownShop(networkPharmacies);
    const holders = med
        ? others
              .map((p) => ({ ...p, view: nearbyView(p, med) }))
              .filter((p) => p.view)
              .map((p) => ({ ...p, it: toMapItem(p, { from: shop, view: p.view }) }))
              .sort((a, b) => b.it.open - a.it.open || Number(b.view.fresh) - Number(a.view.fresh) || a.it.distanceKm - b.it.distanceKm)
        : [];
    const [mode, setMode] = useState('list');
    const [hoverId, setHoverId] = useState(null);
    const [selId, setSelId] = useState(null);
    const shopPin = { lat: shop.lat, lng: shop.lng, label: 'আমাদের দোকান', kind: 'shop' };
    const hiddenCount = med ? others.filter((p) => (p.stock?.[med.id] || 0) > 0 && p.sharing === 'none').length : 0;

    const outgoing = p2p.filter((r) => r.to === OUR && r.direction === 'outgoing');
    const incoming = p2p.filter((r) => r.from === OUR && r.direction === 'incoming');
    const isOpen = (r) => ['pending', 'accepted'].includes(r.status);
    const openOut = outgoing.filter(isOpen).length;
    const openIn = incoming.filter(isOpen).length;
    // অনুরোধ tab: open on "আমাদের কাছে চেয়েছে" when someone is waiting for our answer, else on our own requests
    const [side, setSide] = useState(() => (p2p.some((r) => r.from === OUR && r.direction === 'incoming' && isOpen(r)) ? 'in' : 'out'));
    const borrowLent = p2p.filter((r) => r.type === 'borrow' && ['return_pending', 'settled'].includes(r.status));

    const ledger = useMemo(() => {
        const rows = {};
        for (const r of p2p) {
            const other = r.from === OUR ? r.to : r.from;
            rows[other] ??= { id: other, money: 0, owedToUs: [], weOwe: [] };
            if (r.status === 'credit_due') rows[other].money += r.from === OUR ? r.amount : -r.amount;
            if (r.status === 'return_pending') (r.from === OUR ? rows[other].owedToUs : rows[other].weOwe).push(`${fmtQty(r.qty, r.unit)} ${medicineById(r.medicineId)?.brand}`);
        }
        return Object.values(rows);
    }, [p2p, medicineById]);

    return (
        <div>
            <PageHeader
                title="ফার্মেসি নেটওয়ার্ক"
                en="Stock Network"
                subtitle={L('পাশের ফার্মেসি থেকে ওষুধ — নগদে, বাকিতে, ধারে, বা রোগীকে পাঠানো', 'Nearby pharmacy stock — sell, credit, borrow or redirect')}
                actions={<Badge tone="brand">Pro</Badge>}
            />
            {/* 4 tabs, nothing behind "আরও" (owner: too many tabs). চেয়েছি / চেয়েছে = one "অনুরোধ" tab with two halves;
                shops not on the app have their own page (পাশের দোকান, every plan) — one door, so only a link here. */}
            <ChipTabs
                aria-label="নেটওয়ার্ক বিভাগ"
                max={4}
                items={[
                    { value: 'find', label: 'খুঁজুন' },
                    { value: 'req', label: 'অনুরোধ', count: fmtNum(openOut + openIn) },
                    { value: 'borrow', label: 'ধার নেওয়া/দেওয়া', count: fmtNum(borrowLent.filter((r) => r.status === 'return_pending').length) },
                    { value: 'ledger', label: 'ফার্মেসির হিসাব' },
                ]}
                value={tab}
                onChange={setTab}
            />
            <div className="-mt-1 mb-3 text-sm text-muted">
                অ্যাপে নেই এমন দোকানের সাথে ধার / বাকি?{' '}
                <LinkButton to="/pharmacy/shops" arrow className="inline-flex">
                    পাশের দোকান
                </LinkButton>
            </div>

            {tab === 'find' && (
                <>
                    <OurLiquidations />
                    <div className="relative mb-3">
                        <div className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand-500">
                            <Search className="h-5 w-5 text-slate-400" />
                            <input className="h-full w-full bg-transparent outline-none" placeholder="ওষুধের নাম বা জেনেরিক (যেমন Azithrocin)" aria-label="ওষুধ খুঁজুন" value={q} onChange={(e) => setQ(e.target.value)} />
                        </div>
                        {matches.length > 0 && (
                            <Card className="absolute inset-x-0 top-14 z-10 overflow-hidden shadow-lg">
                                {matches.map((m) => (
                                    <button key={m.id} className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-line px-3 py-2.5 text-left last:border-0 hover:bg-slate-50" onClick={() => { setMedId(m.id); setQ(''); }}>
                                        <span>
                                            <span className="font-medium">{m.brand}</span> <span className="text-xs text-muted">{m.generic}</span>
                                        </span>
                                        <span className="text-xs text-muted">আমাদের {fmtQty(stockOf(m.id), m.pack)}</span>
                                    </button>
                                ))}
                            </Card>
                        )}
                    </div>

                    {!med && (
                        <>
                            <EmptyState
                                icon={Network}
                                title="কোন ওষুধ খুঁজছেন?"
                                text="প্রতিটা ফার্মেসি যতটা শেয়ার করে ততটাই দেখাবে (সাধারণত শুধু আছে/নেই, দাম নয়)।"
                                action={
                                    <div className="flex flex-wrap justify-center gap-2">
                                        {[8, 7, 10].map((id) => (
                                            <Button key={id} variant="soft" className="rounded-full" onClick={() => setMedId(id)}>
                                                {medicineById(id)?.brand}
                                            </Button>
                                        ))}
                                    </div>
                                }
                            />
                            <NetworkMap others={others} shop={shop} shopPin={shopPin} />
                        </>
                    )}

                    {med && (
                        <>
                            <Card className="mb-3 flex items-center gap-3 p-3.5">
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold">{med.brand}</div>
                                    <div className="text-xs text-muted">{med.company} · {med.generic} {med.strength}</div>
                                </div>
                                <div className="text-right text-sm">
                                    <div className="text-xs text-muted">আমাদের স্টক</div>
                                    <div className={cx('font-semibold', stockOf(med.id) ? 'text-emerald-700' : 'text-rose-700')}>{fmtQty(stockOf(med.id), med.pack)}</div>
                                </div>
                                <LinkButton onClick={() => setMedId(null)}>বদলান</LinkButton>
                            </Card>
                            {!holders.length && <EmptyState icon={Store} tone="amber" title="কাছের কোনো ফার্মেসিতে নেই" text="চাহিদা লিস্টে যোগ করে সাপ্লায়ারকে অর্ডার দিন।" actionLabel="চাহিদা লিস্ট" to="/pharmacy/requests" />}
                            {holders.length > 0 && (
                                <div className="mb-2 flex items-center justify-between gap-2 lg:hidden">
                                    <span className="text-sm text-muted">{fmtNum(holders.length)}টা ফার্মেসিতে আছে</span>
                                    <ListMapToggle value={mode} onChange={setMode} />
                                </div>
                            )}
                            {holders.length > 0 && (
                                <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-3">
                                    <div className={cx('grid content-start gap-2 md:grid-cols-2 lg:grid-cols-1', mode === 'map' && 'hidden lg:grid')}>
                                        {holders.map((p) => (
                                            <Card
                                                key={p.id}
                                                className={cx('p-3.5 transition', (hoverId === p.id || selId === p.id) && 'ring-2 ring-brand-500')}
                                                onMouseEnter={() => setHoverId(p.id)}
                                                onMouseLeave={() => setHoverId(null)}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 font-medium">
                                                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PIN[p.it.status].bg }} aria-hidden /> {p.name}
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                                            <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {p.area} · {kmText(p.it.distanceKm)}</span>
                                                            {p.it.hoursLabel && <span>{p.it.hoursLabel}</span>}
                                                        </div>
                                                    </div>
                                                    <Badge tone={p.it.open ? 'green' : 'slate'}>{p.it.open ? 'খোলা' : 'বন্ধ'}</Badge>
                                                </div>
                                                <div className="mt-2 flex items-center justify-between text-sm">
                                                    <span>
                                                        স্টক: <b className={p.view.fresh ? 'text-emerald-700' : 'text-slate-500'}>{p.view.fresh ? p.view.label : 'নিশ্চিত নয় — জিজ্ঞেস করুন'}</b>
                                                    </span>
                                                    <span className="text-[11px] text-muted">{p.sharing === 'quantity' ? 'পরিমাণ শেয়ার করে' : p.sharing === 'approximate' ? 'আনুমানিক' : 'শুধু আছে/নেই'}</span>
                                                </div>
                                                <Button className="mt-3 w-full" variant={p.it.open ? 'primary' : 'outline'} disabled={!p.it.open} onClick={() => setReqFor(p.id)}>
                                                    {p.it.open ? 'অনুরোধ পাঠান' : 'এখন বন্ধ'}
                                                </Button>
                                            </Card>
                                        ))}
                                    </div>
                                    <div className={cx(mode === 'list' && 'hidden lg:block')}>
                                        <div className="lg:sticky lg:top-20">
                                            <NearbyMap
                                                items={holders.map((p) => p.it)}
                                                center={shop}
                                                me={shopPin}
                                                selectedId={selId}
                                                onSelect={setSelId}
                                                hoveredId={hoverId}
                                                onHover={setHoverId}
                                                height={420}
                                                actions={(it) => [
                                                    { key: 'req', label: it.open ? 'অনুরোধ পাঠান' : 'এখন বন্ধ', icon: Send, primary: true, disabled: !it.open, onClick: () => setReqFor(it.id) },
                                                    it.phone && { key: 'call', label: 'কল', icon: Phone, href: `tel:${it.phone}` },
                                                ]}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                            {hiddenCount > 0 && <p className="mt-3 text-xs text-muted">আরও {fmtNum(hiddenCount)}টা ফার্মেসি তাদের স্টক শেয়ার করে না — তাই দেখানো হচ্ছে না।</p>}
                        </>
                    )}
                </>
            )}

            {tab === 'req' && (
                <>
                    <Segmented
                        className="mb-3"
                        value={side}
                        onChange={setSide}
                        options={[
                            { value: 'in', label: `আমাদের কাছে চেয়েছে${openIn ? ` · ${fmtNum(openIn)}` : ''}` },
                            { value: 'out', label: `আমরা চেয়েছি${openOut ? ` · ${fmtNum(openOut)}` : ''}` },
                        ]}
                    />
                    {side === 'out' && <TxList rows={outgoing} phName={phName} side="out" />}
                    {side === 'in' && (
                        <>
                            <div className="mb-3 flex justify-end">
                                <Button variant="outline" onClick={pcSimulateIncomingP2P}>
                                    <Inbox className="h-4 w-4" /> ডেমো: নতুন অনুরোধ আসুক
                                </Button>
                            </div>
                            <TxList rows={incoming} phName={phName} side="in" />
                        </>
                    )}
                </>
            )}
            {tab === 'borrow' && <TxList rows={borrowLent} phName={phName} side="borrow" />}

            {tab === 'ledger' && (
                <>
                    <div className="mb-3 grid grid-cols-2 gap-3">
                        <Stat label="অন্যরা আমাদের দেবে" value={taka(ledger.reduce((a, r) => a + Math.max(0, r.money), 0))} tone="green" />
                        <Stat label="আমরা দেব" value={taka(ledger.reduce((a, r) => a + Math.max(0, -r.money), 0))} tone="red" />
                    </div>
                    {!ledger.length && <EmptyState icon={BookOpen} title="কোনো লেনদেন নেই" text="অন্য ফার্মেসির সাথে কেনা, বাকি বা ধার হলে এখানে হিসাব থাকবে।" compact />}
                    <div className="grid gap-2 md:grid-cols-2">
                        {ledger.map((r) => (
                            <Card key={r.id} className="p-3.5">
                                <div className="flex items-center justify-between">
                                    <div className="font-medium">{phName(r.id)}</div>
                                    <div className={cx('font-semibold tabular-nums', r.money > 0 ? 'text-emerald-700' : r.money < 0 ? 'text-rose-700' : 'text-slate-400')}>
                                        {r.money > 0 ? `পাব ${taka(r.money)}` : r.money < 0 ? `দেব ${taka(-r.money)}` : 'টাকা ঠিক আছে'}
                                    </div>
                                </div>
                                <div className="mt-2 space-y-1 text-xs">
                                    {r.owedToUs.map((t) => <div key={t} className="text-emerald-700">ওষুধ পাব: {t}</div>)}
                                    {r.weOwe.map((t) => <div key={t} className="text-rose-700">ওষুধ ফেরত দেব: {t}</div>)}
                                    {!r.owedToUs.length && !r.weOwe.length && <div className="text-muted">ওষুধের কোনো বকেয়া নেই</div>}
                                </div>
                            </Card>
                        ))}
                    </div>
                </>
            )}

            {reqFor && med && <RequestSheet pharmacy={networkPharmacies.find((p) => p.id === reqFor)} med={med} onClose={() => setReqFor(null)} onSent={(type) => { setReqFor(null); if (type !== 'redirect') (setTab('req'), setSide('out')); }} />}
        </div>
    );
}

/** Who is around us on the network and how much each one shares (their own setting — we only display it). */
const SHARE_PIN = { quantity: 'পরিমাণ', approximate: 'আনুমানিক', availability: 'আছে/নেই', none: 'দেখায় না' };
const NETWORK_LEGEND = [
    { status: 'yes', label: 'যুক্ত' },
    { status: 'maybe', label: 'নেটওয়ার্কে আছে, যুক্ত নয়' },
    { status: 'closed', label: 'বন্ধ / স্টক দেখায় না' },
];

function NetworkMap({ others, shop, shopPin }) {
    const [mode, setMode] = useState('list');
    const [selId, setSelId] = useState(null);
    const rows = others
        .map((p) => {
            const g = withGeo(p);
            const open = isOpenNow(g);
            const status = !open || g.sharing === 'none' ? 'closed' : g.connected ? 'yes' : 'maybe';
            return toMapItem(g, { from: shop, status, pinLabel: SHARE_PIN[g.sharing || 'availability'], stockLabel: `শেয়ার: ${SHARING_SHORT[g.sharing || 'availability']}` });
        })
        .sort((a, b) => a.distanceKm - b.distanceKm);
    return (
        <Card className="mt-2 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <SectionTitle>কাছের ফার্মেসি — কে কতটা শেয়ার করে</SectionTitle>
                <ListMapToggle value={mode} onChange={setMode} />
            </div>
            {mode === 'map' ? (
                <NearbyMap
                    items={rows}
                    center={shop}
                    me={shopPin}
                    selectedId={selId}
                    onSelect={setSelId}
                    legend={NETWORK_LEGEND}
                    height={380}
                    actions={(it) => [it.phone && { key: 'call', label: 'কল করুন', icon: Phone, href: `tel:${it.phone}` }]}
                    note="পিনে লেখা = ওই দোকানের শেয়ার সেটিং"
                />
            ) : (
                <ul className="divide-y divide-line">
                    {rows.map((it) => (
                        <li key={it.id} className="flex min-h-12 items-center gap-2 py-2 text-sm">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PIN[it.status].bg }} aria-hidden />
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{it.name} {it.raw.connected && <Badge tone="brand">যুক্ত</Badge>}</div>
                                <div className="truncate text-xs text-muted">{it.area} · {kmText(it.distanceKm)} · {it.open ? 'খোলা' : 'বন্ধ'}</div>
                            </div>
                            <Badge tone={it.raw.sharing === 'none' ? 'slate' : 'blue'}>{SHARING_SHORT[it.raw.sharing || 'availability']}</Badge>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

function RequestSheet({ pharmacy, med, onClose, onSent }) {
    const { pcRequestP2P, lang } = useStore();
    const [type, setType] = useState('sell');
    const [unit, setUnit] = useState(med.sell.includes('Strip') ? 'Strip' : med.sell[0]);
    const [qty, setQty] = useState(1);
    const [note, setNote] = useState('');
    const base = qty * unitBase(med, unit);
    const over = base > (pharmacy.stock?.[med.id] || 0);
    const est = Math.round(base * med.mrp * 0.9);

    // short request form beside the nearby-pharmacy list → Drawer (list stays visible on desktop)
    return (
        <Drawer
            open
            onClose={onClose}
            title={`${pharmacy.name} — ${med.brand}`}
            subtitle={pharmacy.area}
            dirty={!!note.trim()}
            footer={
                <Button size="lg" className="w-full" disabled={!qty || over} onClick={() => { pcRequestP2P({ pharmacyId: pharmacy.id, medicineId: med.id, qty, unit, type, note }); onSent(type); }}>
                    {type === 'redirect' ? 'রোগীকে ঠিকানা পাঠান' : 'অনুরোধ পাঠান'}
                </Button>
            }
        >
            <div className="space-y-3">
                <Field label="লেনদেনের ধরন">
                    <div className="grid grid-cols-2 gap-2">
                        {Object.entries(TYPE).map(([k, t]) => (
                            <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)} className={cx('min-h-11 rounded-xl border p-3 text-left', type === k ? 'border-brand-500 bg-brand-50' : 'border-line')}>
                                <div className="font-medium">{t.label}</div>
                                <div className="text-xs text-muted">{t.bn}</div>
                            </button>
                        ))}
                    </div>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                    <Field label="পরিমাণ">
                        <QtyStepper value={qty} onChange={setQty} />
                    </Field>
                    <Field label="একক">
                        <Select value={unit} onChange={(e) => setUnit(e.target.value)} className="h-12">
                            {med.pack.map((p) => <option key={p.unit} value={p.unit}>{unitName(p.unit, lang)}</option>)}
                        </Select>
                    </Field>
                </div>
                {over && <div className="text-sm text-rose-700">ওদের স্টকে এত নেই ({fmtQty(pharmacy.stock?.[med.id] || 0, med.pack)})</div>}
                <Field label="নোট (ঐচ্ছিক)">
                    <input className="h-11 w-full rounded-xl border border-line px-3 outline-none" value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন রোগী দাঁড়িয়ে আছে" />
                </Field>
                <div className="rounded-xl bg-slate-50 p-3 text-sm">
                    {type === 'sell' && <>আনুমানিক দাম <b>{taka(est)}</b> (পাইকারি দরে) — মাল পেয়ে নগদ দিন।</>}
                    {type === 'credit' && <>আনুমানিক <b>{taka(est)}</b> — “ফার্মেসির হিসাব”-এ বাকি হিসেবে উঠবে।</>}
                    {type === 'borrow' && <>টাকা নয় — একই ওষুধ একই পরিমাণে পরে ফেরত দিতে হবে।</>}
                    {type === 'redirect' && <>কোনো হিসাব হবে না — রোগীকে {pharmacy.name} ({pharmacy.area})-এর ঠিকানা SMS করা হবে।</>}
                </div>
            </div>
        </Drawer>
    );
}

function TxList({ rows, phName, side }) {
    const { medicineById, pcSetP2PStatus, pcDeliverP2P, pcReceiveP2P, pcSettleP2P, notify } = useStore();
    if (!rows.length) return <EmptyState icon={Repeat} title="কোনো লেনদেন নেই" text="“খুঁজুন” থেকে কাছের ফার্মেসিতে ওষুধ চাইলে এখানে দেখাবে।" compact />;
    return (
        <div className="grid gap-2 md:grid-cols-2">
            {rows.map((r) => {
                const med = medicineById(r.medicineId);
                const weAreGiver = r.from === OUR;
                const other = weAreGiver ? r.to : r.from;
                return (
                    <Card key={r.id} className="p-3.5">
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-2">
                                <div className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full', weAreGiver ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600')}>
                                    {weAreGiver ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
                                </div>
                                <div className="min-w-0">
                                    <div className="font-medium">{med?.brand} · {fmtQty(r.qty, r.unit)}</div>
                                    <div className="text-xs text-muted">
                                        {weAreGiver ? 'দিচ্ছি →' : 'নিচ্ছি ←'} {phName(other)} · {r.id} · {when(r.at)}
                                    </div>
                                    {r.note && <div className="text-xs text-slate-600">“{r.note}”</div>}
                                </div>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                                <Badge tone={TYPE[r.type]?.tone}>{TYPE[r.type]?.label}</Badge>
                                <StatusBadge status={r.status} map={STATUS} />
                            </div>
                        </div>
                        {r.amount > 0 && <div className="mt-2 text-sm">দাম: <b>{taka(r.amount)}</b></div>}
                        <div className="mt-3 flex flex-wrap gap-2">
                            {side === 'out' && r.status === 'pending' && (
                                <>
                                    <Button variant="outline" onClick={() => { pcSetP2PStatus(r.id, 'accepted'); notify(`${phName(other)} রাজি হয়েছে — মাল পাঠাচ্ছে`); }}>ডেমো: ওরা রাজি হয়েছে</Button>
                                    <Button variant="ghost" onClick={() => { pcSetP2PStatus(r.id, 'declined'); notify('অনুরোধ বাতিল করা হয়েছে', 'info'); }}>বাতিল</Button>
                                </>
                            )}
                            {side === 'out' && r.status === 'accepted' && (
                                <Button onClick={() => pcReceiveP2P(r.id)}><PackageCheck className="h-4 w-4" /> মাল বুঝে নিন</Button>
                            )}
                            {side === 'in' && r.status === 'pending' && (
                                <>
                                    <Button onClick={() => { pcSetP2PStatus(r.id, 'accepted'); notify('রাজি হয়েছেন — ওষুধ আলাদা করে রাখুন'); }}><Check className="h-4 w-4" /> রাজি</Button>
                                    <Button variant="ghost" onClick={() => { pcSetP2PStatus(r.id, 'declined'); notify('না করা হয়েছে', 'info'); }}><X className="h-4 w-4" /> না</Button>
                                </>
                            )}
                            {side === 'in' && r.status === 'accepted' && (
                                <Button onClick={() => pcDeliverP2P(r.id)}><Truck className="h-4 w-4" /> ডেলিভারি দিন (স্টক কমবে)</Button>
                            )}
                            {r.status === 'credit_due' && (
                                <Button variant="outline" onClick={() => pcSettleP2P(r.id)}>{weAreGiver ? 'টাকা পেয়েছি' : 'টাকা দিয়েছি'}</Button>
                            )}
                            {r.status === 'return_pending' && (
                                <Button variant="outline" onClick={() => pcSettleP2P(r.id)}>{weAreGiver ? 'ওষুধ ফেরত পেয়েছি' : 'ওষুধ ফেরত দিন'}</Button>
                            )}
                        </div>
                    </Card>
                );
            })}
        </div>
    );
}
