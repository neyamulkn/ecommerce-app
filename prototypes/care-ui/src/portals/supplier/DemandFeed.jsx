// Demand Feed — requests visible to supplier 1 (selected for me / zone public / connected priority). Send Offer.

import { useMemo, useState } from 'react';
import { Zap, Send, Star, MapPin, CheckCircle2, Shuffle, Lock, ClipboardList, ShoppingCart } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, FormDrawer, Input, PageHeader, SectionTitle } from '../../ui/kit';
import { taka, fmtTime as timeOf, fmtDate as shortDate, fmtNum, fmtQty, cx } from '../../lib/format';
import { useTab } from '../admin/common';
import { ME, visibleRequests, isOpenReq } from './util';
import { priceAfter, shopPctFor } from '../../mock/slices/orderDeal';
import { Bars } from '../admin/common';

// Pharmacy's alternative preference on a request (set by the pharmacy portal). Older demo rows get a sample value.
const DEMO_PREF = { 'SRQ-14': 'generic', 'SRQ-09': 'company' };
const prefOf = (r) => {
    const v = String(r.preference || r.alternative || r.altPref || DEMO_PREF[r.id] || 'exact').toLowerCase();
    return /generic|equivalent/.test(v) ? 'generic' : /company/.test(v) ? 'company' : 'exact';
};
const PREF = { exact: { label: 'শুধু এই ব্র্যান্ড', en: 'This brand only', tone: 'slate' }, company: { label: 'একই কোম্পানি চলবে', en: 'Same company OK', tone: 'blue' }, generic: { label: 'একই জেনেরিক চলবে', en: 'Same generic OK', tone: 'green' } };
const n = (v) => fmtNum(v);

// the Bangla ETA is saved on the offer and the shop sees it; en = button label only
const ETAS = ['২ ঘণ্টায়', 'আজ সন্ধ্যা ৬টা', 'আগামীকাল সকাল', '২ দিনে'];
const ETA_EN = { '২ ঘণ্টায়': 'In 2 hours', 'আজ সন্ধ্যা ৬টা': 'Today 6 pm', 'আগামীকাল সকাল': 'Tomorrow morning', '২ দিনে': 'In 2 days' };

/** Exact-brand vs equivalent-generic demand (30 days + open now) with win-rate per type. */
function DemandSplit({ live }) {
    const { sup_demandSplit = [], sup_profile, medicineById, L } = useStore();
    const rows = sup_demandSplit.map((d) => {
        const now = live.filter((r) => r.lines.some((l) => l.medicineId === d.medicineId));
        const exact = d.exact + now.filter((r) => prefOf(r) === 'exact').length;
        const generic = d.generic + now.filter((r) => prefOf(r) !== 'exact').length;
        return { ...d, exact, generic, total: exact + generic, m: medicineById(d.medicineId) };
    });
    const T = rows.reduce((a, r) => ({ exact: a.exact + r.exact, generic: a.generic + r.generic, wonExact: a.wonExact + r.wonExact, wonGeneric: a.wonGeneric + r.wonGeneric }), { exact: 0, generic: 0, wonExact: 0, wonGeneric: 0 });
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const chances = rows.filter((r) => r.generic > r.exact && pct(r.wonGeneric, r.generic) < 40).sort((a, b) => b.generic - a.generic);

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card className="p-3.5"><div className="text-[13px] text-muted">{L('শুধু একই ব্র্যান্ড', 'Same brand only')}</div><div className="text-xl font-semibold">{n(pct(T.exact, T.exact + T.generic))}%</div><div className="text-xs text-muted">{L(`${n(T.exact)}টি চাহিদা`, `${n(T.exact)} requests`)}</div></Card>
                <Card className="p-3.5"><div className="text-[13px] text-muted">{L('জেনেরিক / বিকল্প চলবে', 'Generic / substitute OK')}</div><div className="text-xl font-semibold text-emerald-700">{n(pct(T.generic, T.exact + T.generic))}%</div><div className="text-xs text-muted">{L(`${n(T.generic)}টি চাহিদা`, `${n(T.generic)} requests`)}</div></Card>
                <Card className="p-3.5"><div className="text-[13px] text-muted">{L('অর্ডার পেয়েছেন — একই ব্র্যান্ড', 'Won — same brand')}</div><div className="text-xl font-semibold">{n(pct(T.wonExact, T.exact))}%</div></Card>
                <Card className="p-3.5"><div className="text-[13px] text-muted">{L('অর্ডার পেয়েছেন — জেনেরিক', 'Won — generic')}</div><div className="text-xl font-semibold text-amber-700">{n(pct(T.wonGeneric, T.generic))}%</div></Card>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <SectionTitle>{L('ওষুধ অনুযায়ী ভাগ (৩০ দিন + খোলা)', 'Split by medicine (30 days + open)')}</SectionTitle>
                    <div className="space-y-3">
                        {rows.map((r) => (
                            <div key={r.medicineId}>
                                <div className="mb-1 flex justify-between text-sm">
                                    <span className="truncate">{r.m?.brand} <span className="text-xs text-muted">{r.m?.generic}</span></span>
                                    <span className="text-xs tabular-nums text-muted">{n(r.exact)} / {n(r.generic)}</span>
                                </div>
                                <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                                    <div className="bg-slate-600" style={{ width: `${pct(r.exact, r.total)}%` }} />
                                    <div className="bg-emerald-500" style={{ width: `${pct(r.generic, r.total)}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="mt-3 flex gap-3 text-[11px] text-muted">
                        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-slate-600" /> {L('একই ব্র্যান্ড', 'Same brand')}</span>
                        <span className="flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-full bg-emerald-500" /> {L('জেনেরিক চলবে', 'Generic OK')}</span>
                    </div>
                </Card>
                <Card className="p-4">
                    <SectionTitle>{L('সুযোগ — জেনেরিক চলবে কিন্তু আপনি কম পাচ্ছেন', 'Chance — generic OK but you win few')}</SectionTitle>
                    {chances.length === 0 && <EmptyState compact tone="slate" title={L('এখন বড় কোনো ফাঁক নেই', 'No big gap now')} />}
                    <Bars data={chances.map((r) => ({ label: `${r.m?.generic} (${r.m?.strength})`, value: r.generic - r.wonGeneric }))} format={(v) => L(`${n(v)}টি হাতছাড়া`, `${n(v)} missed`)} tone="bg-amber-500" />
                    <p className="mt-3 text-xs text-muted">{L(`এই জেনেরিকে আপনার কোম্পানির (${sup_profile.companies.join(', ')}) ব্র্যান্ড দিয়ে অফার দিন — অফার পাঠানোর সময় “বিকল্প ব্র্যান্ড” বাছা যায়।`, `Offer your companies' (${sup_profile.companies.join(', ')}) brands for these generics — pick a “substitute brand” when sending the offer.`)}</p>
                </Card>
            </div>
        </div>
    );
}

export default function DemandFeed() {
    const s = useStore();
    const { submitOffer, medicineById, sup_catalog, L } = s;
    const [tab, setTab] = useTab('all');
    const [offerFor, setOfferFor] = useState(null);
    const [rates, setRates] = useState([]);
    const [eta, setEta] = useState(ETAS[1]);
    const [note, setNote] = useState('');
    const [brands, setBrands] = useState([]);

    const all = visibleRequests(s).filter(isOpenReq);
    // Brands from my catalog that can replace a line (same generic + strength) when the pharmacy allows it.
    const subsFor = (r, l) => {
        const m = medicineById(l.medicineId);
        const p = prefOf(r);
        if (p === 'exact' || !m) return [];
        return sup_catalog
            .map((c) => medicineById(c.medicineId))
            .filter((x, i, arr) => x && x.id !== m.id && arr.findIndex((y) => y?.id === x.id) === i && x.generic === m.generic && x.strength === m.strength && (p === 'generic' || x.company === m.company));
    };
    const filters = {
        all: () => true,
        selected: (r) => r.visibility === 'selected',
        zone: (r) => r.visibility === 'zone',
        connected: (r) => r.ph.connected,
    };
    const rows = all.filter(filters[tab] || filters.all).sort((a, b) => Number(b.ph.connected) - Number(a.ph.connected) || Number(b.urgent) - Number(a.urgent) || b.at.localeCompare(a.at));

    const byZone = useMemo(() => {
        const z = {};
        for (const r of all) {
            for (const l of r.lines) {
                const key = `${r.ph.area}|${l.medicineId}|${l.unit}`;
                z[key] = z[key] || { area: r.ph.area, medicineId: l.medicineId, unit: l.unit, qty: 0, n: 0 };
                z[key].qty += l.qty;
                z[key].n += 1;
            }
        }
        return Object.values(z).sort((a, b) => a.area.localeCompare(b.area) || b.qty - a.qty);
    }, [all]);

    const openOffer = (r) => {
        setOfferFor(r);
        // the price is already known — the supplier's own list (box ↔ strip converted) minus THIS shop's standing discount,
        // the same number the MR's order book shows. Typed by hand every offer before (walkthrough 2026-11-25).
        const outlet = (s.supplierOutletBook || []).find((o) => r.ph?.name && (o.name === r.ph.name || r.ph.name.startsWith(o.name)));
        setRates(
            r.lines.map((l) => {
                const m = medicineById(l.medicineId);
                const auto = m ? priceAfter(s, ME, m, l.unit, shopPctFor(outlet, m).pct) : 0;
                return auto > 0 ? String(auto) : String(sup_catalog.find((c) => c.medicineId === l.medicineId && c.unit === l.unit)?.rate || '');
            }),
        );
        setEta(r.urgent ? ETAS[0] : ETAS[1]);
        setNote('');
        setBrands(r.lines.map((l) => l.medicineId));
    };
    const send = () => {
        const lineRates = rates.map((x) => parseFloat(x) || 0);
        const swapped = brands.some((b, i) => b !== offerFor.lines[i].medicineId);
        submitOffer(offerFor.id, { supplierId: ME, rate: lineRates[0], unit: offerFor.lines[0].unit, lineRates, lineBrands: brands, substitute: swapped, eta, note: swapped ? `${note ? `${note} · ` : ''}বিকল্প brand: ${brands.map((b) => medicineById(b)?.brand).join(', ')}` : note });
        setOfferFor(null);
    };
    const offerTotal = offerFor ? offerFor.lines.reduce((a, l, i) => a + l.qty * (parseFloat(rates[i]) || 0), 0) : 0;

    return (
        <div>
            <PageHeader title="দাম চেয়েছে — অফার দিন" en="Demand feed" subtitle={L('ফার্মেসি দাম জানতে চেয়েছে, অর্ডার এখনো হয়নি — আপনার দাম দিন। সরাসরি অর্ডার আসে “ফার্মেসির অর্ডার ও দরদাম”-এ।', 'Shops asked for prices, no order yet — quote yours')} />
            <HowItWorks
                id="supplier-demand"
                steps={[
                    { icon: ClipboardList, t: L('দোকান চাইল', 'Shop asks') },
                    { icon: Send, t: L('লাইন ধরে দর', 'Price per line') },
                    { icon: ShoppingCart, t: L('রাজি হলে অর্ডার', 'Order if accepted') },
                ]}
                note={L('অন্য ব্র্যান্ড দেওয়া যায় শুধু যেখানে দোকান “জেনেরিক / একই কোম্পানি চলবে” বলেছে', 'Another brand only where the shop said “generic / same company OK”')}
            />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'all', label: L('সব', 'All'), count: n(all.length) },
                    { value: 'connected', label: L('সংযুক্ত ফার্মেসি', 'Linked pharmacies'), count: n(all.filter(filters.connected).length) },
                    { value: 'selected', label: L('আপনাকে বেছেছে', 'Chose you'), count: n(all.filter(filters.selected).length) },
                    { value: 'zone', label: L('আমার এলাকায় খোলা', 'Open in my area'), count: n(all.filter(filters.zone).length) },
                    { value: 'split', label: L('ব্র্যান্ড বনাম জেনেরিক', 'Brand vs generic') },
                ]}
            />

            {tab === 'split' && <DemandSplit live={all} />}

            <div className={cx('grid gap-4 lg:grid-cols-3', tab === 'split' && 'hidden')}>
                <div className="space-y-3 lg:col-span-2">
                    {rows.length === 0 && <EmptyState icon={CheckCircle2} title={L('এই লিস্টে এখন চাহিদা নেই', 'No demand in this list now')} text={L('ফার্মেসি ওষুধ চাইলে এখানে আসবে — তখন দর দিয়ে অফার পাঠাতে পারবেন।', 'When a pharmacy asks for medicine it shows here — then quote and send an offer.')} />}
                    {rows.map((r) => (
                        <Card key={r.id} className={cx('p-4', r.urgent && 'ring-1 ring-rose-200')}>
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                                        {r.ph.name}
                                        {r.ph.connected && <Star className="h-4 w-4 fill-amber-400 text-amber-400" />}
                                    </div>
                                    <div className="flex items-center gap-1 text-xs text-muted"><MapPin className="h-3 w-3" /> {r.ph.area} · {shortDate(r.at)} {timeOf(r.at)}{r.updatedAt && L(` · শেষ যোগ ${timeOf(r.updatedAt)}`, ` · last added ${timeOf(r.updatedAt)}`)}</div>
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                    {r.urgent && <Badge tone="red"><Zap className="h-3 w-3" /> {L('জরুরি', 'Urgent')}</Badge>}
                                    <Badge tone={r.visibility === 'selected' ? 'violet' : 'blue'}>{r.auto ? L('জমা চাহিদা — নিজে থেকে আসে', 'Saved demand — comes by itself') : r.visibility === 'selected' ? L('আপনাকে বেছেছে', 'Chose you') : L('এলাকায় খোলা', 'Open in area')}</Badge>
                                    <Badge tone={PREF[prefOf(r)].tone}>{prefOf(r) === 'exact' ? <Lock className="h-3 w-3" /> : <Shuffle className="h-3 w-3" />} {L(PREF[prefOf(r)].label, PREF[prefOf(r)].en)}</Badge>
                                </div>
                            </div>
                            <div className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                                {r.lines.map((l, i) => {
                                    const m = medicineById(l.medicineId);
                                    return (
                                        <div key={i} className="flex justify-between gap-2">
                                            <span className="truncate">{m?.brand} <span className="text-muted">({m?.company})</span>{l.asks > 1 && <span className="text-xs text-amber-700"> · {L(`${n(l.asks)} বার চাওয়া`, `asked ${n(l.asks)}×`)}</span>}</span>
                                            <span className="shrink-0 font-medium tabular-nums">{fmtQty(l.qty, l.unit)}</span>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="mt-3 flex items-center justify-between gap-2">
                                <span className="text-xs text-muted">{L(`${n(r.offers.length)}টি অফার এসেছে`, `${n(r.offers.length)} offers in`)}</span>
                                {r.mine ? (
                                    <Badge tone="green">{L('আপনার অফার', 'Your offer')}: {taka(r.mine.rate)} {L('প্রতি', 'per')} {fmtQty(1, r.mine.unit)} · {r.mine.eta}</Badge>
                                ) : (
                                    <Button onClick={() => openOffer(r)}><Send className="h-4 w-4" /> {L('অফার পাঠান', 'Send offer')}</Button>
                                )}
                            </div>
                        </Card>
                    ))}
                </div>

                <Card className="h-fit p-4">
                    <SectionTitle>{L('এলাকা অনুযায়ী চাহিদা', 'Demand by area')}</SectionTitle>
                    <p className="mb-2 text-xs text-muted">{L('একই ওষুধের সব চাহিদা একসাথে — বারবার নয়, মোট চাহিদা।', 'All demand for one medicine together — the total, not repeated.')}</p>
                    {byZone.length === 0 && <EmptyState compact tone="slate" title={L('খোলা চাহিদা নেই', 'No open demand')} />}
                    {byZone.map((z, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 border-t border-line py-2 text-sm">
                            <div className="min-w-0">
                                <div className="truncate font-medium">{medicineById(z.medicineId)?.brand}</div>
                                <div className="text-xs text-muted">{z.area} · {L(`${n(z.n)}টি চাহিদা`, `${n(z.n)} requests`)}</div>
                            </div>
                            <span className="shrink-0 tabular-nums">{fmtQty(z.qty, z.unit)}</span>
                        </div>
                    ))}
                </Card>
            </div>

            <FormDrawer
                open={!!offerFor}
                onClose={() => setOfferFor(null)}
                title={L(`অফার — ${offerFor?.ph.name || ''}`, `Offer — ${offerFor?.ph.name || ''}`)}
                subtitle={offerFor?.ph.area}
                saveText={<><Send className="h-4 w-4" /> {L('অফার পাঠান', 'Send offer')} · {taka(offerTotal)}</>}
                saveDisabled={rates.some((x) => !(parseFloat(x) > 0))}
                onSave={send}
            >
                {offerFor && (
                    <div className="space-y-3">
                        {offerFor.lines.map((l, i) => {
                            const m = medicineById(l.medicineId);
                            const subs = subsFor(offerFor, l);
                            return (
                                <Field key={i} label={`${m?.brand} — ${fmtQty(l.qty, l.unit)}`} hint={L(`MRP প্রতি ${fmtQty(1, l.unit)}: ${taka(m.mrp * (m.pack.find((p) => p.unit === l.unit)?.base || 1))} · দাম আপনার লিস্ট আর এই দোকানের ছাড় থেকে বসানো — দরকারে বদলান`, `MRP per ${fmtQty(1, l.unit)}: ${taka(m.mrp * (m.pack.find((p) => p.unit === l.unit)?.base || 1))} · price set from your list and this shop's discount — change if needed`)}>
                                    {subs.length > 0 && (
                                        <div className="mb-2 flex flex-wrap gap-1.5">
                                            {[m, ...subs].map((b) => (
                                                <button
                                                    key={b.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setBrands((x) => x.map((y, j) => (j === i ? b.id : y)));
                                                        const outlet = (s.supplierOutletBook || []).find((o) => offerFor.ph?.name && (o.name === offerFor.ph.name || offerFor.ph.name.startsWith(o.name)));
                                                        const rate = priceAfter(s, ME, b, l.unit, shopPctFor(outlet, b).pct) || sup_catalog.find((c) => c.medicineId === b.id && c.unit === l.unit)?.rate;
                                                        if (rate) setRates((r) => r.map((x, j) => (j === i ? String(rate) : x)));
                                                    }}
                                                    aria-pressed={brands[i] === b.id}
                                                    className={cx('min-h-11 rounded-full px-3 text-xs ring-1', brands[i] === b.id ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}
                                                >
                                                    {b.brand} <span className="opacity-70">({b.company})</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    <div className="flex items-center gap-2">
                                        <Input inputMode="decimal" value={rates[i] || ''} onChange={(e) => setRates((r) => r.map((x, j) => (j === i ? e.target.value : x)))} placeholder={L(`দর প্রতি ${fmtQty(1, l.unit)} (৳)`, `Rate per ${fmtQty(1, l.unit)} (৳)`)} />
                                        <span className="shrink-0 text-sm text-muted">= {taka(l.qty * (parseFloat(rates[i]) || 0))}</span>
                                    </div>
                                </Field>
                            );
                        })}
                        <Field label={L('কখন পৌঁছাবে', 'When it arrives')}>
                            <div className="flex flex-wrap gap-2">
                                {ETAS.map((e) => (
                                    <button key={e} type="button" aria-pressed={eta === e} onClick={() => setEta(e)} className={cx('min-h-11 rounded-full px-4 text-sm ring-1', eta === e ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{L(e, ETA_EN[e])}</button>
                                ))}
                            </div>
                        </Field>
                        <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: নতুন ব্যাচ, মেয়াদ ২০২৭', 'e.g. new batch, expiry 2027')} />
                        </Field>
                    </div>
                )}
            </FormDrawer>
        </div>
    );
}
