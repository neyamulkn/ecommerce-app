// Medicine Requests — the digital replacement for the "ওষুধ আনতে হবে" notebook.
// ONE simple list (owner + Gemini / ChatGPT discussion 2026-11-20): one card per medicine with everyone who asked
// under it; four chips (কিনতে হবে · অর্ডার দেওয়া · মাল এসেছে · সম্পন্ন) + search; tick → one bar at the bottom that
// splits the order by supplier by itself. A request is never removed when ordered — it waits with "অর্ডার দেওয়া"
// until the stock comes in (savePurchase / GRN flip it to received), so nobody orders it twice.

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SelectableCard } from '@backend/components/table/DataTable';
import BulkBar from '../../ui/BulkBar';
import { Plus, Phone, Bell, ShoppingCart, ClipboardList, Send, Lock, BellRing, Users, ChevronDown, Search, Share2, MapPin, PackageCheck, Clock } from 'lucide-react';
import { useStore, reservedIn } from '../../mock/store';
import { Badge, Button, Card, EmptyState, Field, FormDrawer, Input, LinkButton, PageHeader, Segmented, Select } from '../../ui/kit';
import { cx, fmtTime, fmtDate, fmtQty, digits, isToday, taka, unitBase, unitName } from '../../lib/format';
import { NEED, SELF, defaultPick, routeFor, supplierChoices } from '../../mock/slices/network';
import { inProgress, progressTextShop } from '../../mock/slices/orderDeal';
import { buyNeed } from './auto/reorder';
import { searchMeds } from '../../lib/search';
import { LostDemand, NetworkSettingsButton } from './flows/OutOfStock';
import { UnknownRequests } from './P2_shared';

const REASON = {
    low_stock: { label: 'স্টক কম', tone: 'amber' },
    out_of_stock: { label: 'স্টক নেই', tone: 'red' },
    not_stocked: { label: 'রাখি না', tone: 'slate' },
    customer: { label: 'কাস্টমার চেয়েছেন', tone: 'blue' },
    need: { label: 'কিনতে হবে', tone: 'slate' }, // staff: just needed (no customer, stock not at zero)
    unknown: { label: 'অজানা ওষুধ', tone: 'violet' },
};
const STATUS_BN = { requested: 'চাওয়া হয়েছে', planned: 'অর্ডারের লিস্টে', ordered: 'অর্ডার দেওয়া', received: 'মাল এসেছে', notified: 'জানানো হয়েছে', fulfilled: 'দেওয়া শেষ' };
const TABS = [
    { value: 'buy', label: 'কিনতে হবে', sts: ['requested', 'planned'] },
    { value: 'ordered', label: 'অর্ডার দেওয়া', sts: ['ordered'] },
    { value: 'arrived', label: 'মাল এসেছে', sts: ['received', 'notified'] },
    { value: 'done', label: 'শেষ', sts: ['fulfilled'] },
];
const UNITS = ['Tablet', 'Capsule', 'Strip', 'Box', 'Bottle', 'Sachet'];
const realName = (a) => a.customer && !['Walk-in', '—', 'কাস্টমার'].includes(a.customer);
const named = (a) => realName(a) || String(a.phone || '').replace(/\D/g, '').length >= 11;
// where an ask came from (ChatGPT §8: one medicine, many sources) — old rows without `src` are read from the name
const srcOf = (a) => a.src || (named(a) ? 'customer' : 'shop');
const askLabel = (a) => (srcOf(a) === 'auto' ? 'অ্যাপ: স্টক শেষ হয়ে আসছে' : named(a) ? (realName(a) ? a.customer : 'কাস্টমার') : `দোকানের জন্য${a.by ? ` — ${a.by}` : ''}`);
// নেই / কম from the stock as it is NOW (sellable, kept-for-others left out) — the reason saved at the ask goes stale
const liveReason = (r, c) => (c.stock != null && ['low_stock', 'out_of_stock'].includes(r.reason) ? (c.stock > 0 ? 'low_stock' : 'out_of_stock') : r.reason);
const whole = (t) => Math.max(1, parseInt(String(t).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, ''), 10) || 1);

export default function Requests() {
    const st = useStore();
    const { bl_add, requests, setRequestStatus, addRequest, medicines, notify, sendSupplierRequest, pcReserveRequest, pcTellArrived, sendToPos, customers, sales_addCustomer, receiveCustomerPayment, suppliers = [], createPO, net_publishReview, stockOf, markRequestsPhoneOrdered, stk_closeRequest, purchaseOrders = [], net_settings } = st;
    const navigate = useNavigate();
    const [tab, setTab] = useState('buy');
    const [q, setQ] = useState('');
    const [pick, setPick] = useState({}); // card key → ticked
    const [sup, setSup] = useState({}); // card key → supplier id | SELF (only the ones the owner changed)
    const [buyQty, setBuyQty] = useState({}); // card key → top packs to buy (only changed ones)
    const [openWho, setOpenWho] = useState({});
    const [creating, setCreating] = useState(false);
    const BLANK = { medicineId: '', name: '', qty: 1, unit: 'Strip', reason: 'out_of_stock', customer: '', phone: '', urgent: 'normal' };
    const [medQ, setMedQ] = useState(''); // the form's medicine search (the same picker as ⚡ "শর্ট লিস্টে লিখুন")
    const [form, setForm] = useState(BLANK);

    const keyOf = (r) => `${r.medicineId ?? String(r.name).toLowerCase()}|${r.status}`;
    // ONE "what to buy" calculation (sales speed + delivery days + waiting customers) — the same the buy list uses
    const need = useMemo(() => new Map(buyNeed(st).map((l) => [l.medicineId, l])), [st]);
    const going = useMemo(() => inProgress(st), [st]);
    // every request row → one card per medicine and step, with each ask (customer · qty · time) listed under it
    const allCards = useMemo(
        () =>
            Object.values(
                requests.reduce((acc, r) => {
                    const k = keyOf(r);
                    const c = (acc[k] ||= { key: k, rows: [], asks: [], med: medicines.find((m) => m.id === r.medicineId) });
                    c.rows.push(r);
                    const ev = r.events?.length ? r.events : [{ at: r.at, qty: r.qty, unit: r.unit, customer: r.customer, phone: r.phone }];
                    c.asks.push(...ev.map((e) => ({ ...e, rowId: r.id })));
                    return acc;
                }, {}),
            ).map((c) => {
                const r = c.rows[0];
                const base = c.med ? c.asks.reduce((a, e) => a + (e.qty ? e.qty * unitBase(c.med, e.unit || r.unit) : 0), 0) : 0;
                const last = c.asks.reduce((a, e) => (String(e.at) > String(a) ? e.at : a), r.at);
                const top = c.med?.pack[0];
                // customer demand in whole packs, or the app's sales-based suggestion when that is bigger (owner can change)
                const plan = c.med ? need.get(c.med.id) : null;
                const suggest = top ? Math.max(1, Math.ceil(base / top.base), plan?.qty || 0) : 1;
                const srcs = c.asks.reduce((a, e) => ({ ...a, [srcOf(e)]: (a[srcOf(e)] || 0) + 1 }), {});
                // stock kept for OTHER people (শর্ট লিস্টে তুলে রাখা, accepted online orders — the POS warning's rule) is not
                // free: the card shows what can be sold, then who it is kept for (owner 2026-11-28)
                const ids = c.rows.map((x) => x.id);
                const keptRows = c.med ? reservedIn(st, c.med.id).rows.filter((x) => !ids.includes(x.id)) : [];
                const kept = keptRows.reduce((a, x) => a + x.qty, 0);
                const stock = c.med ? Math.max(0, stockOf(c.med.id) - kept) : null;
                return { ...c, r, ids, named: c.asks.filter(named), base, last, top, suggest, plan, srcs, stock, kept, keptRows };
            }),
        [requests, medicines, stockOf, need, st.orders],
    );
    // the app sees these running out, nobody asked yet — one tap puts them in the same list (source "অ্যাপ")
    const openIds = new Set(requests.filter((r) => r.medicineId && ['requested', 'planned', 'ordered'].includes(r.status)).map((r) => r.medicineId));
    const lowSoon = [...need.values()].filter((l) => !openIds.has(l.medicineId) && !l.waiting);
    const tabOf = (c) => TABS.find((t) => t.sts.includes(c.r.status))?.value;
    const count = (v) => allCards.filter((c) => tabOf(c) === v).length;
    const term = q.trim().toLowerCase();
    const cards = allCards
        .filter((c) => tabOf(c) === tab)
        // a name not in the catalog waits in the "অজানা ওষুধ" box at the top — not twice
        .filter((c) => !(tab === 'buy' && !c.med))
        .filter((c) => !term || c.r.name.toLowerCase().includes(term) || c.asks.some((a) => `${a.customer} ${a.phone}`.toLowerCase().includes(term)))
        .sort((a, b) => String(b.last).localeCompare(String(a.last)));

    // tick → the bar puts them in অর্ডার দিন's list (ordering, prices and sharing live there only — owner 2026-11-24)
    // already on an order / sent card / buy list (or ordered by phone) → not ticked again (ChatGPT §4: no double order)
    const goingOf = (c) => (c.med ? going.get(c.med.id) : null);
    const toOrderList = () => {
        bl_add(picked.map((c) => ({ medicineId: c.med.id, qty: qtyOf(c), unit: c.top.unit, source: 'request' })), 'request');
        setPick({});
        navigate('/pharmacy/buy-list');
    };
    const canPick = (c) => tab === 'buy' && !!c.med && !goingOf(c);
    const supOf = (c) => sup[c.key] ?? defaultPick(st, c.r, c.med);
    const qtyOf = (c) => buyQty[c.key] ?? c.suggest;
    const picked = cards.filter((c) => canPick(c) && pick[c.key]);
    const pickable = cards.filter(canPick);

    const setAll = (c, status) => c.ids.forEach((id) => setRequestStatus(id, status));
    // the open order that carries this medicine (this card's own order first) and, after a short delivery, what came
    const poOf = (c) => {
        if (!c.med) return null;
        const open = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && ['ordered', 'dispatched'].includes(p.status) && p.lines.some((l) => l.medicineId === c.med.id));
        return open.find((p) => Array.isArray(p.fromRequest) && p.fromRequest.some((id) => c.ids.includes(id))) || open[0] || null;
    };
    const partOf = (c, po) => {
        const prev = po?.backorderOf && purchaseOrders.find((p) => p.id === po.backorderOf);
        const was = prev?.lines.find((l) => l.medicineId === c.med.id);
        const rest = po?.lines.find((l) => l.medicineId === c.med.id);
        return was && rest ? { got: was.accepted ?? 0, rest: rest.qty, unit: rest.unit } : null;
    };
    // "মাল বুঝে নিন": app order already sent → its receive sheet · order not sent / off-app → মাল কেনা filled from it
    // · ordered by phone (no order) → মাল কেনা with this one medicine
    const receive = (c) => {
        const po = poOf(c);
        if (po?.status === 'dispatched') return navigate(`/pharmacy/buy-list?tab=receive&grn=${po.id}`);
        if (po) return navigate(`/pharmacy/purchase?po=${po.id}`);
        navigate(`/pharmacy/purchase?med=${c.med.id}&qty=${c.suggest}${typeof c.r.supplierId === 'number' ? `&sup=${c.r.supplierId}` : ''}`);
    };
    // arrived but not collected: days since the goods came (or since we told them)
    const idleDays = (r) => Math.floor((Date.now() - new Date(r.notifiedAt || r.receivedAt || r.at).getTime()) / 864e5);
    const waitingElsewhere = (c) => requests.filter((x) => x.medicineId && x.medicineId === c.r.medicineId && !c.ids.includes(x.id) && ['received', 'notified'].includes(x.status));

    // বিক্রি করুন: the first waiting customer's ask goes into the cart with them as the customer (one bill per person)
    const sell = (c) => {
        const a = c.named[0] || c.asks[0] || {};
        const ph = String(a.phone || '').replace(/\D/g, '').slice(-11);
        const cust = ph ? customers.find((x) => String(x.phone || '').replace(/\D/g, '').slice(-11) === ph) : null;
        if (c.med) sendToPos([{ medicineId: c.med.id, qty: a.qty || 1, unit: a.unit || c.r.unit }], { customerId: cust?.id, customerName: cust ? undefined : realName(a) ? a.customer : undefined, title: `শর্ট লিস্ট — ${realName(a) ? a.customer : 'কাস্টমার'}-এর জন্য ${c.r.name}` });
        setAll(c, 'fulfilled');
        navigate('/pharmacy/pos');
    };

    const save = () => {
        const med = medicines.find((m) => m.id === Number(form.medicineId));
        const adv = parseFloat(form.advance) || 0;
        // Deposit: kept on the customer (found by phone, or a new customer record) — never in someone's memory.
        if (adv > 0) {
            const ph = form.phone.replace(/\D/g, '');
            let cid = customers.find((c) => ph && String(c.phone).replace(/\D/g, '') === ph)?.id;
            if (cid == null && sales_addCustomer) cid = sales_addCustomer({ name: form.customer || 'কাস্টমার', phone: form.phone });
            if (cid != null) receiveCustomerPayment(cid, adv, 'Cash', `অগ্রিম — ${med?.brand || form.name}`, true);
        }
        addRequest({
            advance: adv || undefined,
            medicineId: med?.id ?? null,
            name: med?.brand ?? form.name.trim(),
            qty: Number(form.qty) || 1,
            unit: form.unit,
            // why it must come (owner 2026-11-24: the শর্ট লিস্ট is not only customers' asks)
            reason: med ? form.reason : 'unknown',
            customer: form.reason === 'customer' ? form.customer.trim() || 'Walk-in' : '—',
            phone: form.reason === 'customer' ? form.phone : '',
            urgent: form.urgent === 'urgent',
        });
        setCreating(false);
        setForm(BLANK);
        setMedQ('');
    };

    return (
        <div>
            <PageHeader
                // the shop's "আনতে হবে" notebook (owner 2026-11-24): out · low · a customer asked · just needed
                title="শর্ট লিস্ট"
                en="Short list"
                subtitle={
                    <>
                        স্টক শেষ, কম, কাস্টমার চেয়েছেন বা এমনি লাগবে — যা আনতে হবে লিখে রাখুন। সব নিজে চলে যায়{' '}
                        <Link to="/pharmacy/buy-list" className="font-semibold text-brand-700 underline">
                            অর্ডার দিন
                        </Link>
                        -এর লাগবে লিস্টে।
                    </>
                }
                // the same settings as সেটিংস → নেটওয়ার্ক ও প্রাইভেসি, opened right here in a drawer (owner 2026-11-24)
                actions={<NetworkSettingsButton />}
                primary={{ label: 'লিখে রাখুন', icon: Plus, onClick: () => setCreating(true) }}
            />

            <UnknownRequests compact="chip" />

            {/* search + 4 chips — that is the whole page */}
            <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ওষুধ, কাস্টমারের নাম বা মোবাইল" className="pl-9" aria-label="চাহিদা খুঁজুন" />
            </div>
            <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="চাহিদার অবস্থা">
                {TABS.map((t) => (
                    <button
                        key={t.value}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.value}
                        onClick={() => (setTab(t.value), setPick({}))}
                        className={cx('flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm ring-1', tab === t.value ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}
                    >
                        {t.label}
                        <span className={cx('rounded-full px-1.5 text-xs tabular-nums', tab === t.value ? 'bg-white/20' : 'bg-slate-100 text-slate-600')}>{digits(count(t.value))}</span>
                    </button>
                ))}
            </div>

            {tab === 'arrived' && allCards.some((c) => c.r.status === 'received' && c.asks.some((a) => a.phone)) && (
                <Card className="mb-3 flex flex-wrap items-center justify-between gap-2 p-3">
                    <span className="text-sm">মাল এসেছে — যাঁরা অপেক্ষায়, তাঁদের এখনো জানানো হয়নি</span>
                    <Button onClick={() => pcTellArrived()}>
                        <BellRing className="h-4 w-4" /> সবাইকে জানান
                    </Button>
                </Card>
            )}
            {!cards.length && (
                <EmptyState
                    icon={ClipboardList}
                    title={term ? 'এই নামে কিছু নেই' : tab === 'buy' ? 'কিনতে হবে এমন কিছু নেই' : tab === 'ordered' ? 'অর্ডারে থাকা কিছু নেই' : tab === 'arrived' ? 'নতুন মাল আসা কোনো চাহিদা নেই' : 'এখনো কোনো চাহিদা পূরণ হয়নি'}
                    text="কাস্টমার এমন ওষুধ চাইলে যা দোকানে নেই — বিক্রির পাতা থেকেই “চাওয়া রাখুন” চাপুন, এখানে চলে আসবে।"
                    actionLabel={tab === 'buy' ? 'নতুন চাহিদা' : undefined}
                    onAction={() => setCreating(true)}
                />
            )}
            {/* ChatGPT §6/§8: the app's own "running out" list sits here too — nobody asked yet, one tap adds it */}
            {tab === 'buy' && !term && lowSoon.length > 0 && (
                <Link to="/pharmacy/buy-list" className="mb-3 flex min-h-11 items-center gap-2 rounded-xl bg-white px-3 text-sm ring-1 ring-line hover:bg-slate-50">
                    <span className="min-w-0 flex-1">কেউ লেখেননি, কিন্তু স্টক কম আরও <b>{digits(lowSoon.length)}টা</b> ওষুধ</span>
                    <span className="shrink-0 font-semibold text-brand-700">অর্ডার দিন-এ দেখুন →</span>
                </Link>
            )}

            <div className="grid gap-2 md:grid-cols-2">
                {cards.map((c) => {
                    const { r } = c;
                    const on = !!pick[c.key];
                    const many = c.asks.length > 1;
                    const whoOpen = !!openWho[c.key];
                    const need = c.rows.map((x) => x.needType).find((n) => n && NEED[n]);
                    const urgent = c.rows.some((x) => x.urgent);
                    const reserved = c.rows.find((x) => x.reservedUntil && new Date(x.reservedUntil) > new Date());
                    // কিনতে হবে + in the catalog + not already going → can be ticked (hold the card on a phone, round tick on PC)
                    const card = (
                        <Card className="h-full p-3.5">
                            {/* 1. name · how much · when · badges */}
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold">{r.name}</div>
                                    <div className="text-xs text-muted">
                                        {c.base ? `চাওয়া ${fmtQty(c.base, c.med.pack)}` : !many && r.qty ? `চাওয়া ${fmtQty(r.qty, r.unit)}` : 'পরিমাণ জানা নেই'}
                                        {c.stock != null && (c.kept ? ` · বিক্রির জন্য ${c.stock > 0 ? fmtQty(c.stock, c.med.pack) : 'নেই'}` : ` · দোকানে এখন ${c.stock > 0 ? fmtQty(c.stock, c.med.pack) : 'নেই'}`)}
                                        {c.kept > 0 && ` · ${fmtQty(c.kept, c.med.pack)} রাখা (${c.keptRows.length === 1 ? c.keptRows[0].who : `${digits(c.keptRows.length)} জন`})`}
                                        {' · '}
                                        {isToday(c.last) ? fmtTime(c.last) : fmtDate(c.last)}
                                    </div>
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                    {tab === 'buy' ? <Badge tone={REASON[liveReason(r, c)]?.tone}>{REASON[liveReason(r, c)]?.label}</Badge> : <Badge tone={tab === 'ordered' ? 'blue' : tab === 'arrived' ? 'green' : 'slate'}>{STATUS_BN[r.status]}</Badge>}
                                    {need && need !== 'normal' ? <Badge tone={NEED[need].tone}>{NEED[need].dot} {NEED[need].short}</Badge> : urgent && <Badge tone="red">জরুরি</Badge>}
                                </div>
                            </div>
                            {/* came back from an order that did not cover it (lib/requestArrive stillShort) — why it is here again */}
                            {tab === 'buy' && c.rows.find((x) => x.backNote) && <div className="mt-1.5 text-xs font-medium text-amber-800">{c.rows.find((x) => x.backNote).backNote}</div>}

                            {/* 2. who asked — one line for one person, a drop-down list for several */}
                            {!many ? (
                                (c.named.length > 0 || srcOf(c.asks[0]) !== 'customer') && (
                                    <div className="mt-2 flex items-center gap-2 text-sm">
                                        <Users className="h-4 w-4 shrink-0 text-muted" />
                                        <span className={cx('min-w-0 truncate', !c.named.length && 'text-muted')}>{c.named.length ? c.named[0].customer : askLabel(c.asks[0])}</span>
                                        {c.named[0]?.phone && (
                                            <LinkButton href={`tel:${c.named[0].phone}`} className="-my-2">
                                                <Phone className="h-3.5 w-3.5" /> {digits(c.named[0].phone)}
                                            </LinkButton>
                                        )}
                                    </div>
                                )
                            ) : (
                                <div className="mt-2">
                                    <button
                                        type="button"
                                        onClick={() => setOpenWho((o) => ({ ...o, [c.key]: !o[c.key] }))}
                                        aria-expanded={whoOpen}
                                        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 text-sm"
                                    >
                                        <span className="flex min-w-0 items-center gap-1.5">
                                            <Users className="h-4 w-4 shrink-0 text-muted" />
                                            <span className="truncate">
                                                {[
                                                    c.srcs.customer && `কাস্টমার ${digits(c.srcs.customer)} জন`,
                                                    c.srcs.shop && `দোকানের জন্য ${digits(c.srcs.shop)} বার`,
                                                    c.srcs.auto && 'অ্যাপের হিসাব',
                                                ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </span>
                                        </span>
                                        <ChevronDown className={cx('h-4 w-4 shrink-0 transition-transform', whoOpen && 'rotate-180')} />
                                    </button>
                                    {whoOpen && (
                                        <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
                                            {c.asks.map((a, i) => (
                                                <li key={i} className="flex items-center gap-2 px-3 py-2 text-sm">
                                                    <div className="min-w-0 flex-1">
                                                        <div className={cx('truncate', !named(a) && 'text-muted')}>{askLabel(a)}</div>
                                                        <div className="text-xs text-muted">
                                                            {a.qty ? fmtQty(a.qty, a.unit || r.unit) : 'পরিমাণ জানা নেই'}
                                                            {a.at ? ` · ${isToday(a.at) ? fmtTime(a.at) : fmtDate(a.at)}` : ''}
                                                        </div>
                                                    </div>
                                                    {a.phone && (
                                                        <LinkButton href={`tel:${a.phone}`} className="-my-2 shrink-0" aria-label={`${a.customer}-কে ফোন`}>
                                                            <Phone className="h-3.5 w-3.5" /> {digits(a.phone)}
                                                        </LinkButton>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            )}

                            {/* 3. কিনতে হবে: the app's sales-based reason, "already going" guard, who brings it + how much to buy */}
                            {tab === 'buy' && c.plan?.why && !goingOf(c) && <p className="mt-2 text-xs text-slate-600">অ্যাপের হিসাব: {[String(c.plan.why).split(' · ').filter((w) => w !== 'শর্ট লিস্টে আছে').join(' · '), `${digits(c.plan.qty)} ${unitName(c.plan.unit)} কেনা ভালো`].filter(Boolean).join(' — ')}</p>}
                            {tab === 'buy' && goingOf(c) && (
                                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                    {goingOf(c).phone ? 'ফোনে অর্ডার দেওয়া আছে' : progressTextShop(st, goingOf(c))}
                                    {goingOf(c).ref && !goingOf(c).phone ? ` (${goingOf(c).ref})` : ''} — আবার অর্ডার দেবেন না
                                </p>
                            )}
                            {tab === 'buy' && c.med && !goingOf(c) && (
                                <p className="mt-1 text-[11px] text-muted">অর্ডার দিন → স্টক কম লিস্টে আছে — টিক দিয়ে এখান থেকেও তুলতে পারেন</p>
                            )}
                            {tab === 'ordered' &&
                                (() => {
                                    const po = poOf(c);
                                    const part = po && c.med ? partOf(c, po) : null;
                                    return (
                                        <>
                                            <p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-800">
                                                {r.orderedVia === 'phone' ? 'ফোনে / SR-কে' : 'অ্যাপে'} অর্ডার দেওয়া হয়েছে{po ? ` (${po.id}${po.status === 'dispatched' ? ' — সাপ্লায়ার পাঠিয়েছেন' : ''})` : ''} — আবার অর্ডার দেবেন না।
                                            </p>
                                            {/* short delivery: what came, what is still coming — the card stays until the rest comes */}
                                            {part && (
                                                <p className="mt-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                                    কিছু এসেছে: <b>{digits(part.got)} {unitName(part.unit)}</b> · বাকি <b>{digits(part.rest)} {unitName(part.unit)}</b> আসছে
                                                </p>
                                            )}
                                            {c.med && (
                                                <Button variant={po?.status === 'dispatched' ? 'primary' : 'outline'} className="mt-2 w-full" onClick={() => receive(c)}>
                                                    <PackageCheck className="h-4 w-4" /> মাল এসেছে? বুঝে নিন
                                                </Button>
                                            )}
                                        </>
                                    );
                                })()}
                            {r.sharedTo && tab === 'buy' && <div className="mt-1 text-[11px] text-emerald-700">✓ {r.sharedTo} দেখছেন — দাম এলে অর্ডার দিন → "দরদাম চলছে"-তে আসবে</div>}

                            {/* 4. arrived: who is waiting, hold for them */}
                            {tab === 'arrived' && (
                                <div className="mt-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                                    {reserved ? (
                                        <div className="flex items-center gap-1.5 text-emerald-700">
                                            <Lock className="h-3.5 w-3.5" /> তুলে রাখা — {fmtDate(reserved.reservedUntil)} {fmtTime(reserved.reservedUntil)} পর্যন্ত
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-muted">
                                                অপেক্ষায়: {c.named.length ? c.named.map((a) => a.customer).join(', ') : r.customer}
                                                {waitingElsewhere(c).length ? ` + আরও ${digits(waitingElsewhere(c).length)} জন` : ''}
                                            </span>
                                            {!many && (
                                                <Button variant="outline" onClick={() => pcReserveRequest(r.id)}>
                                                    <Lock className="h-4 w-4" /> ২৪ ঘণ্টা তুলে রাখুন
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* not collected for 2+ days: call again or close (no automatic SMS — SMS cost rule) */}
                            {tab === 'arrived' && !reserved && idleDays(r) >= 2 && (
                                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                    <Clock className="h-3.5 w-3.5 shrink-0" />
                                    <span className="min-w-0 flex-1">{digits(idleDays(r))} দিন হলো নেননি — আবার ফোন দিন, নয়তো বন্ধ করুন</span>
                                    {c.named[0]?.phone && (
                                        <LinkButton href={`tel:${c.named[0].phone}`} className="-my-2">
                                            <Phone className="h-3.5 w-3.5" /> ফোন
                                        </LinkButton>
                                    )}
                                    <button type="button" onClick={() => c.ids.forEach((id) => stk_closeRequest(id, 'cancelled', 'কাস্টমার নেননি'))} className="min-h-10 font-medium underline">
                                        বন্ধ করুন
                                    </button>
                                </div>
                            )}

                            {/* 5. the one next step for this card */}
                            {(tab === 'arrived' || (tab === 'buy' && !c.med)) && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {r.status === 'received' && c.asks.some((a) => a.phone) && (
                                        <Button
                                            // the app user gets a free notice in the app, the rest an SMS (pcTellArrived decides per phone)
                                            onClick={() => pcTellArrived(c.ids)}
                                        >
                                            <Bell className="h-4 w-4" /> {c.asks.filter((a) => a.phone).length > 1 ? `${digits(c.asks.filter((a) => a.phone).length)} জনকে জানান` : 'কাস্টমারকে জানান'}
                                        </Button>
                                    )}
                                    {tab === 'arrived' && (
                                        <button type="button" onClick={() => sell(c)} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-[15px] font-medium hover:bg-slate-50">
                                            <ShoppingCart className="h-4 w-4" /> বিক্রি করুন
                                        </button>
                                    )}
                                    {tab === 'buy' && !c.med && <span className="text-xs text-muted">লিস্টে নেই — উপরে "সমাধান করুন" দিয়ে আগে ওষুধটা মিলিয়ে নিন</span>}
                                </div>
                            )}
                            {tab === 'buy' && c.med && !goingOf(c) && (
                                <div className="mt-1 flex flex-wrap gap-x-4">
                                    {/* real life: the SR came by / a phone call — record it so the app never orders it again */}
                                    <button type="button" onClick={() => markRequestsPhoneOrdered(c.ids, supOf(c))} className="flex min-h-10 items-center gap-1 text-xs font-medium text-brand-700">
                                        <Phone className="h-3.5 w-3.5" /> ফোনে / SR-কে অর্ডার দিয়েছি
                                    </button>
                                    <button type="button" onClick={() => navigate(`/pharmacy/stock-network?med=${c.med.id}`)} className="flex min-h-10 items-center gap-1 text-xs font-medium text-brand-700">
                                        <MapPin className="h-3.5 w-3.5" /> কাছের ফার্মেসিতে আছে?
                                    </button>
                                </div>
                            )}
                        </Card>
                    );
                    return canPick(c) ? (
                        <SelectableCard key={c.key} selected={on} selecting={picked.length > 0} onToggle={() => setPick((p) => ({ ...p, [c.key]: !on }))}>
                            {card}
                        </SelectableCard>
                    ) : (
                        <div key={c.key}>{card}</div>
                    );
                })}
            </div>


            {/* one bar, one job (owner 2026-11-24): the শর্ট লিস্ট is the notebook — ordering, prices, sharing all
                happen in অর্ডার দিন. Ticked medicines go to its list with the asked qty, then you are taken there. */}
            <BulkBar
                entityName="টা ওষুধ"
                selectedIds={picked.map((c) => c.key)}
                total={pickable.length}
                onSelectAll={() => setPick(Object.fromEntries(pickable.map((c) => [c.key, true])))}
                onClear={() => setPick({})}
                actions={[{ key: 'order', label: 'অর্ডারের লিস্টে তুলুন', short: 'অর্ডারে তুলুন', icon: ShoppingCart, permission: 'pharmacy-buy-list', handler: () => (toOrderList(), false) }]}
            />

            {/* how much was lost because it was not there — a look-back, so at the bottom */}
            <LostDemand compact />

            {/* short create form → FormDrawer (Enter saves, typed customer/name asks before closing) */}
            <FormDrawer
                open={creating}
                onClose={() => (setCreating(false), setMedQ(''))}
                title="শর্ট লিস্টে লিখুন"
                onSave={save}
                saveDisabled={!form.medicineId && !form.name}
                dirty={!!(form.medicineId || form.name || form.customer || form.phone)}
            >
                <div className="space-y-3">
                    {(() => {
                        const chosen = form.medicineId ? medicines.find((m) => m.id === Number(form.medicineId)) : null;
                        if (chosen) {
                            const have = stockOf(chosen.id);
                            return (
                                <Field label="ওষুধ">
                                    <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-medium">{chosen.brand}</span>
                                            <span className={cx('block text-xs', have > 0 ? 'text-emerald-700' : 'text-rose-700')}>{have > 0 ? `স্টকে আছে ${fmtQty(have, chosen.pack)}` : 'স্টক নেই'}</span>
                                        </span>
                                        <button type="button" onClick={() => (setForm({ ...form, medicineId: '', name: '' }), setMedQ(''))} className="min-h-10 shrink-0 rounded-lg px-2 text-sm text-brand-700 hover:bg-brand-50">
                                            বদলান
                                        </button>
                                    </div>
                                </Field>
                            );
                        }
                        const hits = medQ.trim() ? searchMeds(medicines, medQ).slice(0, 6) : [];
                        return (
                            <Field label="ওষুধ" hint={form.name ? `"${form.name}" — লিস্টে নেই, পরে মিলিয়ে নেওয়া যাবে` : null}>
                                <Input autoFocus value={medQ} onChange={(e) => (setMedQ(e.target.value), setForm({ ...form, name: '' }))} placeholder="নাম লিখুন — যেমন নাপা" aria-label="ওষুধের নাম" />
                                {medQ.trim() && !form.name && (
                                    <ul className="mt-1 divide-y divide-line rounded-xl ring-1 ring-line">
                                        {hits.map((m) => {
                                            const have = stockOf(m.id);
                                            return (
                                                <li key={m.id}>
                                                    <button type="button" onClick={() => setForm({ ...form, medicineId: String(m.id), name: '', unit: m.pack[1]?.unit || m.pack[0].unit, ...(['out_of_stock', 'low_stock'].includes(form.reason) ? { reason: have > 0 ? 'low_stock' : 'out_of_stock' } : {}) })} className="flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left hover:bg-slate-50">
                                                        <span className="truncate font-medium">{m.brand}</span>
                                                        <span className={cx('shrink-0 text-xs', have > 0 ? 'text-emerald-700' : 'text-muted')}>{have > 0 ? `স্টকে আছে ${fmtQty(have, m.pack)}` : 'স্টক নেই'}</span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                        {!hits.some((m) => m.brand.toLowerCase() === medQ.trim().toLowerCase()) && (
                                            <li>
                                                <button type="button" onClick={() => setForm({ ...form, medicineId: '', name: medQ.trim() })} className="flex min-h-11 w-full items-center px-3 text-left text-sm font-medium text-brand-700 hover:bg-slate-50">
                                                    “{medQ.trim()}” — যেমন লিখেছেন তেমন লিখে রাখুন
                                                </button>
                                            </li>
                                        )}
                                    </ul>
                                )}
                            </Field>
                        );
                    })()}
                    <div className="grid grid-cols-2 gap-2">
                        <Field label="পরিমাণ">
                            <Input inputMode="numeric" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
                        </Field>
                        <Field label="একক">
                            <Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                                {UNITS.map((u) => (
                                    <option key={u} value={u}>
                                        {unitName(u)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                    </div>
                    <Field label="কেন লাগবে">
                        <Segmented
                            value={form.reason}
                            onChange={(v) => setForm({ ...form, reason: v })}
                            options={[
                                { value: 'out_of_stock', label: 'স্টক শেষ' },
                                { value: 'low_stock', label: 'স্টক কম' },
                                { value: 'customer', label: 'কাস্টমার' },
                                { value: 'need', label: 'এমনি লাগবে' },
                            ]}
                        />
                    </Field>
                    {form.reason === 'customer' && (
                    <>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label="কাস্টমারের নাম">
                            <Input value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} />
                        </Field>
                        <Field
                            label="মোবাইল"
                            // a known customer is found by phone (the store does the same on save) — no need to type the name
                            hint={(() => {
                                const ph = form.phone.replace(/\D/g, '').slice(-11);
                                const k = ph.length === 11 ? customers.find((x) => String(x.phone || '').replace(/\D/g, '').slice(-11) === ph) : null;
                                return k ? `আগের কাস্টমার: ${k.name}` : null;
                            })()}
                        >
                            <Input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                        </Field>
                    </div>
                    <Field label="অগ্রিম (ঐচ্ছিক)" hint="বিশেষ ওষুধ আনাতে আগে টাকা নিলে — কাস্টমারের নামে জমা থাকবে, বিক্রির সময় বিলে নিজে থেকে কাটবে">
                        <Input inputMode="decimal" value={form.advance || ''} onChange={(e) => setForm({ ...form, advance: e.target.value })} placeholder="০" />
                    </Field>
                    </>
                    )}
                    <Field label="কতটা জরুরি">
                        <Segmented
                            value={form.urgent}
                            onChange={(v) => setForm({ ...form, urgent: v })}
                            options={[
                                { value: 'normal', label: 'সাধারণ' },
                                { value: 'urgent', label: 'জরুরি' },
                            ]}
                        />
                    </Field>
                </div>
            </FormDrawer>
        </div>
    );
}
