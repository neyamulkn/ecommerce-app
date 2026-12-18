// রিস্টক — the supplier sees, without walking market to market, which shop is running low on what it brings:
//   আমার দোকান  — shops that chose ME for these medicines; a medicine shows when its stock reaches the shop's limit
//                  (or, if the shop allows "সবসময়", every medicine I bring with its stock now). Tick, set qty →
//                  "নিয়ে আসব? — প্রস্তাব পাঠান" = an order card at the shop's own price; the shop only taps রাজি.
//   খোলা সুযোগ  — medicines nobody was chosen for (the shop opened them to the area): offer, the shop picks one.
//                  Name hidden until the shop accepts (its choice).
// Rules: mock/slices/restock.js · cards: mock/slices/orderDeal.js (dl_deals).

import { useMemo, useState } from 'react';
import { RefreshCw, Send, Store, Eye, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../../mock/store';
import { supplierHas } from '../../mock/slices/supplierOps';
import { Badge, Button, Card, ChipTabs, EmptyState, Input, MiniStepper, PageHeader } from '../../ui/kit';
import { cx, digits, fmtNum, fmtQty, fmtTime, taka, unitName } from '../../lib/format';
import { LEVEL_BN, LEVEL_TONE, godownQty, restockRows, rsSettingsOf } from '../../mock/slices/restock';
import { inProgress, progressTextSupplier, shopRate } from '../../mock/slices/orderDeal';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { ME } from './util';
import { counterRows, courseDemand, courseRows } from '../../lib/medCourse';

export default function Restock() {
    const st = useStore();
    const { rs_offer, rs_offerMarket, rs_market = [], rs_marketOffers = [], sup_catalog = [], supplierOutletBook = [], networkPharmacies = [], medicineById, L } = st;
    const [tab, setTab] = useState('mine');
    const set = rsSettingsOf(st);
    const rows = restockRows(st);
    const inCatalog = (id) => sup_catalog.some((c) => c.medicineId === id && c.available);
    const shop = supplierOutletBook.find((o) => o.id === OUR_OUTLET);
    // our demo shop (Shifa) — medicines it gave to ME
    const mine = rows.filter((r) => r.rule.supplierId === ME);
    const mineLow = set.see === 'none' ? [] : mine.filter((r) => r.low && !r.busy);
    // open: our shop's unassigned low medicines (if it opened them) + other shops' open opportunities
    const ownOpen = set.open && set.see !== 'none' ? rows.filter((r) => r.rule.supplierId == null && r.low && !r.busy) : [];
    const market = rs_market.filter((o) => !rs_marketOffers.includes(o.id));
    const openN = ownOpen.length + market.length;

    return (
        <div className="mx-auto max-w-4xl pb-24">
            <PageHeader title="রিস্টক" en="Restock" subtitle={L('কোন দোকানে আপনার আনা ওষুধ কমেছে — দোকানে না গিয়েই দেখুন, “নিয়ে আসব?” পাঠান; দোকান রাজি দিলেই অর্ডার', 'Which shop is low on what you bring — see it without visiting, send “Shall I bring?”; order once the shop agrees')} />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'mine', label: L('আমার দোকান', 'My shops'), count: mineLow.length ? fmtNum(mineLow.length) : undefined },
                    { value: 'open', label: L('খোলা সুযোগ', 'Open chances'), count: openN ? fmtNum(openN) : undefined },
                ]}
            />
            {tab === 'mine' &&
                (set.see === 'none' && mine.length ? (
                    <EmptyState icon={Store} title={L(`${shop?.name || 'দোকান'} স্টক দেখায় না`, `${shop?.name || 'Shop'} does not share stock`)} text={L('দোকানের আগের কেনা দেখে “ভিজিটের লিস্ট”-তে নিজে লিস্ট তৈরি হবে — সেখান থেকে জানান বা অর্ডার নিন।', 'A list is made in “Visit list” from the shop\'s past buying — tell them or take an order from there.')} compact />
                ) : mine.length ? (
                    <ShopCard
                        title={shop?.name || 'Shifa Pharmacy'}
                        sub={`${shop?.area || ''} · ${L('এই ওষুধগুলো আপনি আনেন', 'you bring these medicines')}`}
                        rows={mine}
                        seeAll={set.see === 'always'}
                        inCatalog={inCatalog}
                        onSend={(lines, note) => rs_offer(lines, note)}
                    />
                ) : (
                    <EmptyState icon={Store} title={L('এখনো কোনো দোকান আপনাকে বাছেনি', 'No shop has chosen you yet')} text={L('দোকান কেনার লিস্টের “নিজে থেকে”-তে আপনাকে বাছলে, তাদের স্টক কমলেই এখানে আসবে।', 'When a shop picks you in its buy list “Auto”, its low stock shows here.')} compact />
                ))}
            {/* only when the shop shares "সবসময়": totals of what its prescription customers will need — never who */}
            {tab === 'mine' && set.see === 'always' && <RxNeed st={st} medicineIds={mine.map((r) => r.med.id)} />}
            {tab === 'open' && !supplierHas(st, 'restock-market') && (
                <EmptyState icon={Store} title={L('খোলা সুযোগ — বিজনেস প্ল্যানে', 'Open chances — Business plan')} text={L('যেসব দোকান কোনো সাপ্লায়ার বাছেনি, তাদের কম পড়া ওষুধে প্রস্তাব পাঠিয়ে নতুন কাস্টমার পান। আপনার নিজের দোকানগুলোর রিস্টক সব প্ল্যানেই চলে।', 'Offer on low medicines of shops that chose no supplier and win new customers. Restock for your own shops works on every plan.')} compact action={<Link to="/supplier/settings" className="text-sm font-medium text-brand-700">{L('প্ল্যান দেখুন →', 'See plans →')}</Link>} />
            )}
            {tab === 'open' && supplierHas(st, 'restock-market') && (
                <div className="space-y-3">
                    <p className="text-xs text-muted">{L('এসব ওষুধে দোকান কোনো সাপ্লায়ার বাছেনি — যিনি আগে ভালো প্রস্তাব দেবেন, দোকান তাঁকেই বাছবে। দোকান রাজি হলে নাম আর ঠিকানা দেখবেন।', 'No supplier chosen for these — the first good offer wins. You see the name and address once the shop agrees.')}</p>
                    {ownOpen.length > 0 && <ShopCard title={set.hideName ? L(`${shop?.area || 'Mirpur 10'}-এর একটা ফার্মেসি`, `A pharmacy in ${shop?.area || 'Mirpur 10'}`) : shop?.name} sub={L('খোলা — কোনো সাপ্লায়ার বাছা নেই', 'Open — no supplier chosen')} rows={ownOpen} inCatalog={inCatalog} onSend={(lines) => rs_offer(lines, 'খোলা সুযোগে প্রস্তাব')} open />}
                    {market.map((o) => {
                        const m = medicineById(o.medicineId);
                        const p = networkPharmacies.find((x) => x.id === o.pharmacyId);
                        const ok = inCatalog(o.medicineId);
                        return (
                            <Card key={o.id} className="flex flex-wrap items-center gap-3 p-3.5">
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                        {set.hideName ? L(`${o.area}-এর একটা ফার্মেসি`, `A pharmacy in ${o.area}`) : p?.name}
                                        {o.demo && <Badge>{L('নমুনা', 'Sample')}</Badge>}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-sm">
                                        {m?.brand} <Badge tone={LEVEL_TONE[o.level]}>{LEVEL_BN[o.level]}</Badge>
                                        <span className="text-xs text-muted">· {L('লাগবে', 'needs')} {fmtQty(o.need, o.unit)} · {fmtTime(o.at)}</span>
                                    </div>
                                    {!ok && <div className="text-xs text-amber-800">{L('আপনার ক্যাটালগে নেই', 'Not in your catalog')}</div>}
                                </div>
                                <Button size="sm" disabled={!ok} onClick={() => rs_offerMarket([o.id])}>
                                    <Send className="h-4 w-4" /> {L('প্রস্তাব পাঠান', 'Send offer')}
                                </Button>
                            </Card>
                        );
                    })}
                    {!openN && <EmptyState icon={RefreshCw} title={L('এখন কোনো খোলা সুযোগ নেই', 'No open chances now')} compact />}
                    {rs_marketOffers.length > 0 && (
                        <p className="flex items-center gap-1 text-xs text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" /> {L(`${fmtNum(rs_marketOffers.length)}টা নমুনা দোকানে প্রস্তাব রাখা — আসল অ্যাপে রাজি হলে “ফার্মেসির অর্ডার ও দরদাম”-এ আসবে`, `Offer left at ${fmtNum(rs_marketOffers.length)} sample shops — in the real app, an accept shows in “Shop orders & bargaining”`)}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * সামনের ১৪ দিন — the shop's prescription customers' ongoing medicines (lib/medCourse.js), as TOTALS only: no patient,
 * no prescription, no patient count. Only medicines this supplier brings for the shop, only when the shop shares "সবসময়".
 */
function RxNeed({ st, medicineIds }) {
    const { L } = st;
    const rows = useMemo(() => courseDemand([...courseRows(st, { pharmacyId: 'shifa', refillFor: 'shifa' }), ...counterRows(st)], 14).filter((m) => medicineIds.includes(m.medicineId)), [st.prescriptions, st.pat_purchases, st.sales_refills, medicineIds.join()]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!rows.length) return null;
    return (
        <Card className="mt-3 p-4">
            <div className="font-semibold">{L('সামনের ১৪ দিনে এই দোকানে লাগতে পারে', 'This shop may need in the next 14 days')}</div>
            <p className="text-xs text-muted">{L('দোকানের নিয়মিত রোগীদের চলমান ওষুধ থেকে — শুধু মোট সংখ্যা; রোগীর নাম বা প্রেসক্রিপশন দেখা যায় না।', 'From the ongoing medicines of the shop\'s regular patients — totals only; no patient names or prescriptions.')}</p>
            <ul className="mt-2 divide-y divide-line text-sm">
                {rows.map((m) => (
                    <li key={m.medicineId} className="flex items-center justify-between gap-2 py-2">
                        <span>{m.name}</span>
                        <b>~{digits(m.total)} {L('পিস', 'pcs')}</b>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

/**
 * One shop: its low medicines (tick + qty, prefilled with what it needs) → one offer card. When the shop allows
 * "সবসময়", every medicine I bring is listed with its stock now (I can bring early).
 */
function ShopCard({ title, sub, rows, seeAll, inCatalog, onSend, open }) {
    const st = useStore();
    const { L } = st;
    const low = rows.filter((r) => r.low && !r.busy);
    // only what the supplier changed; anything else = ticked with what the shop needs (when it is in my catalog)
    const [edits, setPick] = useState({});
    // ticked by itself with what the shop needs — but never more than my godown has
    const have = (r) => godownQty(st, r.med, r.unit);
    const qtyOf = (id) => {
        if (edits[id] != null) return edits[id];
        const r = low.find((x) => x.med.id === id);
        return r && inCatalog(id) ? Math.min(r.need, have(r)) : 0;
    };
    const [showAll, setShowAll] = useState(false);
    const [note, setNote] = useState(''); // a word with the offer, like the SR says it ("আজ নিলে ২% ছাড়") — shown on the shop's card
    const sendable = useMemo(() => low.filter((r) => qtyOf(r.med.id) > 0 && inCatalog(r.med.id)), [low, edits, inCatalog]); // eslint-disable-line react-hooks/exhaustive-deps
    const total = sendable.reduce((a, r) => a + qtyOf(r.med.id) * shopRate(st, ME, r.med, r.unit), 0);
    const rest = rows.filter((r) => !(r.low && !r.busy));
    // low but already going on (the shop's list / a card / an order) — said once, not offered again
    const prog = inProgress(st);
    const going = open ? [] : rows.filter((r) => r.low && r.busy);
    return (
        <Card className="space-y-3 p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <div className="font-semibold">{title}</div>
                    <div className="text-xs text-muted">{sub}</div>
                </div>
                {seeAll && (
                    <Badge tone="blue">
                        <Eye className="h-3 w-3" /> {L('দোকান স্টক দেখতে দিয়েছে', 'Shop shares its stock')}
                    </Badge>
                )}
            </div>
            {low.length ? (
                <ul className="divide-y divide-line">
                    {low.map((r) => {
                        const ok = inCatalog(r.med.id);
                        const on = qtyOf(r.med.id) > 0;
                        const rate = shopRate(st, ME, r.med, r.unit);
                        return (
                            <li key={r.med.id} className={cx('flex flex-wrap items-center gap-2 py-2.5', !ok && 'opacity-60')}>
                                <input type="checkbox" className="h-5 w-5 accent-brand-700" disabled={!ok} checked={on} onChange={(e) => setPick((x) => ({ ...x, [r.med.id]: e.target.checked ? r.need : 0 }))} aria-label={L(`${r.med.brand} বাছুন`, `Pick ${r.med.brand}`)} />
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                        {r.med.brand} <Badge tone={LEVEL_TONE[r.level]}>{LEVEL_BN[r.level]}</Badge>
                                    </div>
                                    <div className="text-xs text-muted">
                                        {open ? L('স্টক সীমার নিচে', 'Stock below limit') : L(`স্টক ${fmtQty(r.stock, r.med.pack)} · দোকানের সীমা ${fmtQty(r.rule.min, r.med.pack)}`, `Stock ${fmtQty(r.stock, r.med.pack)} · shop limit ${fmtQty(r.rule.min, r.med.pack)}`)}
                                        {ok ? ` · ${taka(rate)}/${unitName(r.unit)}` : L(' · আপনার ক্যাটালগে নেই', ' · not in your catalog')}
                                    </div>
                                    {ok && have(r) < r.need && <div className="text-xs text-rose-700">{have(r) ? L(`দোকানের লাগবে ${fmtQty(r.need, r.unit)}, গুদামে আছে ${fmtQty(have(r), r.unit)} — এটুকুই প্রস্তাবে যাবে`, `Shop needs ${fmtQty(r.need, r.unit)}, godown has ${fmtQty(have(r), r.unit)} — only that goes in the offer`) : L('গুদামে নেই — প্রস্তাবে যাবে না', 'Not in godown — left out of the offer')}</div>}
                                </div>
                                {on && (
                                    <div className="flex items-center gap-1.5">
                                        <MiniStepper value={qtyOf(r.med.id)} onChange={(v) => setPick((x) => ({ ...x, [r.med.id]: Math.max(0, v) }))} label={L(`${r.med.brand} পরিমাণ`, `${r.med.brand} qty`)} />
                                        <span className="text-xs text-muted">{unitName(r.unit)}</span>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="text-sm text-muted">{L('এখন কোনো ওষুধ দোকানের সীমার নিচে নেই।', 'No medicine is below the shop\'s limit now.')}</p>
            )}
            {going.length > 0 && (
                <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                    <b className="font-medium">{L('আগেই চলছে:', 'Already going:')}</b> {going.map((r) => `${r.med.brand} — ${progressTextSupplier(prog.get(r.med.id), ME)}`).join(' · ')}
                </p>
            )}
            {low.some((r) => inCatalog(r.med.id)) && (
                <div className="space-y-2">
                    {sendable.length > 0 && (
                        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder={L('দোকানকে কিছু বলবেন? (ঐচ্ছিক — যেমন: আজ নিলে ২% ছাড়, কাল সকালে দেব)', 'A word for the shop? (optional — e.g. 2% off if taken today)')} aria-label={L('প্রস্তাবের সাথে ছোট বার্তা', 'Short note with the offer')} />
                    )}
                    <Button className="w-full" disabled={!sendable.length} onClick={() => (onSend(sendable.map((r) => ({ medicineId: r.med.id, qty: qtyOf(r.med.id), unit: r.unit })), note), setPick({}), setNote(''))}>
                        <Send className="h-4 w-4" /> {L(`নিয়ে আসব? — প্রস্তাব পাঠান · ${fmtNum(sendable.length)}টা`, `Shall I bring? — send offer · ${fmtNum(sendable.length)}`)} · {taka(Math.round(total))}
                    </Button>
                </div>
            )}
            {seeAll && rest.length > 0 && (
                <div>
                    <button type="button" onClick={() => setShowAll((v) => !v)} className="text-sm font-medium text-brand-700">
                        {showAll ? L('লুকান ▴', 'Hide ▴') : L(`আরও ${digits(rest.length)}টা ওষুধের এখনকার স্টক ▾`, `Stock now of ${digits(rest.length)} more medicines ▾`)}
                    </button>
                    {showAll && (
                        <ul className="mt-2 space-y-1 text-sm">
                            {rest.map((r) => (
                                <li key={r.med.id} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5">
                                    <span>{r.med.brand}</span>
                                    <span className="text-xs text-muted">
                                        {fmtQty(r.stock, r.med.pack)} · {L('সীমা', 'limit')} {fmtQty(r.rule.min, r.med.pack)}
                                        {r.busy ? L(' · অর্ডারে আছে', ' · on order') : ''}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </Card>
    );
}
