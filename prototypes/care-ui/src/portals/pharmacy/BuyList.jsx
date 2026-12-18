// অর্ডার দিন — the order list (status tabs) + নতুন অর্ডার (/pharmacy/buy-list/new, the cart below) (owner 2026-11-24).
// The cart's two steps, from the old কেনার লিস্ট ও অর্ডার page (docs/cross/order-deal.md): Same two steps as the MR's order book:
//   লিস্ট → ১ বাছুন : the shop's medicines ARE the page. One box: type a name (the list filters), a whole list
//            ("নাপা ১০ বক্স, সেকলো ৫ পাতা" + Enter), 🎤 or 📷. Chips: লাগবে (low stock + customers asked — opens first) ·
//            লিস্টে · সব · কোম্পানি. Tap a row = added (suggested qty, its usual supplier, the top unit); −/+ and
//            the unit (only what that supplier sells) right on the row. Bottom bar: "দেখে পাঠান · ৫টা · ২ জন".
//          → ২ দেখে পাঠান (?step=review): grouped by supplier (never mixed); per line a price tap — সাধারণ · গতবার ·
//            বাজারে কম · −২% · −৫% · নিজে ৳ ("এই দামে চাই") — and the supplier; "পাঠান" per supplier or সবাইকে.
//   দরদাম  : order cards in progress (yours to answer first) — <DealCard side="pharmacy" />.
//   শেষ    : ordered / cancelled. `?d=<deal id>` opens that card.

import { useEffect, useMemo, useState } from 'react';
import { strengthOf } from '../../lib/names';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft, Camera, ClipboardList, Mic, MicOff, Plus, Search, Send, Sparkles, Tag, X, Truck, CheckCircle2, ShoppingCart, SlidersHorizontal, Target, Phone, ChevronRight } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, Drawer, EmptyState, Field, Input, LinkButton, MiniStepper, PageHeader, Segmented, Select, confirmAsk } from '../../ui/kit';
import { Popover } from '../../ui/overlays/Popover';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { cx, digits, fmtDate, fmtNum, fmtQty, taka, unitName } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { masterOf, inShop } from '../../lib/master';
import { medFromGlobal } from '../../mock/slices/pharmacySales';
import NewMedicineForm from './NewMedicineForm';
import { parseSpoken, useSpeech } from './auto/voice';
import { quotesFor } from './market/marketData';
import DealCard, { unitHint } from '../../ui/DealCard';
import { buyNeed } from './auto/reorder';
import { needBoard, byReason } from './auto/needBoard';
import { targetProgress } from './salesBookCalc';
import { rangeFor } from './F_engine';
import { defaultSupplier, inProgress, lastRate, progressTextShop, shopPctAt, shopRate, suppliesMed, suppliersOf, supplierRuleOf, unitsFor } from '../../mock/slices/orderDeal';
import { shopOf } from '../../lib/shop';
import { UnknownRequests } from './P2_shared';
import { MedImage } from '../../ui/MedPack';
import { WEEKDAY_BN, nextVisitToShop, weekdayName } from '../../mock/slices/mrRoute';
import RestockRules from './RestockRules';
import PurchaseOrders, { MrOrders } from './PurchaseOrders';
import { orderRows, ORDER_STATUS } from './orderRows';

/** "আজ / কাল / বুধবার আসছেন" — the supplier's route day, so the shop never has to think when to order. */
function VisitLine({ visit }) {
    const { L } = useStore();
    if (!visit) return null;
    const d = new Date(Date.now() + visit.inDays * 864e5);
    const when = visit.inDays === 0 ? L('আজ', 'today') : visit.inDays === 1 ? L('কাল', 'tomorrow') : weekdayName(d.getDay());
    return (
        <div className="text-xs text-emerald-700">
            {L(`${when} আসছেন`, `Comes ${when}`)}{visit.mrName ? ` (${visit.mrName})` : ''}
            {/* the weekly days only when there is more than the one already said ("সোমবার আসছেন · আসেন সোম" said it twice) */}
            {visit.days.length > 1 && <> · {L('আসেন', 'Visits')} {visit.days.map((x) => L(WEEKDAY_BN[x], weekdayName(x))).join(', ')}</>}
        </div>
    );
}

/** On the app (connected) → the supplier's own price for this shop; not on the app → the supplier says the price. */
const onApp = (sup) => sup?.status === 'connected';
const priceOf = (st, sup, med, unit) => (onApp(sup) ? shopRate(st, sup.id, med, unit) : null);
/** The plain list the supplier gets by SMS / WhatsApp — names, qty, unit; no prices. */
const smsText = (st, items) =>
    `${shopOf(st)?.name || 'আমাদের দোকান'}: অর্ডার — ${items.map((i) => `${st.medicineById(i.medicineId)?.brand} ${fmtQty(i.qty, i.unit)}`).join(', ')}। দাম জানিয়ে মাল পাঠান।`;

const SRC_BN = { low: 'স্টক কম', request: 'কাস্টমার চেয়েছেন', voice: 'বলে যোগ', photo: 'ছবি থেকে', short: 'গতবার কম এসেছিল' };
const SRC_EN = { low: 'Low stock', request: 'Customer asked', voice: 'Added by voice', photo: 'From photo', short: 'Came short last time' };
const ORDER_STATUS_EN = { talk: 'Negotiating', ordered: 'Ordered', coming: 'On the way', done: 'Done', cancelled: 'Cancelled' };
// a list = more than one line / item, two numbers ("নাপা ৫০০ ১০ বক্স"), or a number + unit ("সেকলো ৫ পাতা").
// A name with its strength ("Sergel 20", "Napa 500") is a search — it used to count as a list (owner test 2026-11-24).
const QTY_UNIT = /[\d০-৯]+\s*(বক্স|পাতা|স্ট্রিপ|ট্যাবলেট|ক্যাপসুল|বোতল|পিস|টা|টি|box|boxes|strip|strips|pcs|pc|tab|tabs|bottle|bottles)/i; // no \b: it does not work after Bangla letters
const looksLikeList = (t) => /[,\n،]|\s(আর|এবং|and)\s/i.test(t) || (t.match(/[\d০-৯]+(\.[\d০-৯]+)?/g) || []).length >= 2 || QTY_UNIT.test(t);

/* ======================= অর্ডার দিন = অর্ডারের লিস্ট ======================= */
// Owner 2026-11-24 ("ecommerce product order moto … status wise order"): the page opens on the shop's orders, one row
// per order, status tabs on top (like core All Bookings). "+ নতুন অর্ডার" opens its own page (the cart: /buy-list/new).
// What to buy is never hidden: the "কিনতে হবে" card stays on top of the list. Old ?tab= links land in the right place.

const STATUS_TABS = ['all', 'talk', 'ordered', 'coming', 'done', 'cancelled'];
const ORDER_EMPTY = { search: '', supplier: '' };

export default function BuyList() {
    const st = useStore();
    const { L } = st;
    const { bl_items = [], dl_deals = [], suppliers = [] } = st;
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();

    // old links (?tab=list|deals|po|receive|auto, ?d=, ?step=review, ?new=po) → the new places, once
    useEffect(() => {
        const tab = params.get('tab');
        const d = params.get('d');
        if (tab === 'auto') return navigate('/pharmacy/auto-order', { replace: true });
        if (tab === 'list' || params.get('step') === 'review' || params.get('new') === 'po')
            return navigate(`/pharmacy/buy-list/new${params.get('step') === 'review' ? '?step=review' : ''}`, { replace: true });
        if (!tab && !d) return;
        const q = new URLSearchParams();
        const status = { deals: 'talk', requests: 'talk', offers: 'talk', po: 'ordered', receive: 'coming', done: 'done' }[tab];
        if (status) q.set('status', status);
        if (d) (q.set('open', `deal:${d}`), q.set('status', 'talk'));
        if (params.get('grn')) (q.set('open', `po:${params.get('grn')}`), q.set('grn', params.get('grn')), q.set('status', 'coming'));
        setParams(q, { replace: true });
    }, [params.get('tab'), params.get('d'), params.get('step'), params.get('new')]); // eslint-disable-line react-hooks/exhaustive-deps

    const status = STATUS_TABS.includes(params.get('status')) ? params.get('status') : 'all';
    const setStatus = (v) => setParams(v === 'all' ? {} : { status: v });
    const openKey = params.get('open');
    const setOpen = (k) => {
        const q = new URLSearchParams(params);
        if (k) q.set('open', k);
        else (q.delete('open'), q.delete('grn'));
        setParams(q);
    };

    const all = orderRows(st);
    const [filters, setFilters] = useState(ORDER_EMPTY);
    const s = filters.search.trim().toLowerCase();
    const rows = all.filter(
        (r) =>
            (status === 'all' || r.status === status) &&
            (!filters.supplier || r.supplierId === Number(filters.supplier)) &&
            (!s || `${r.ref} ${r.supplier} ${r.names}`.toLowerCase().includes(s)),
    );
    const tbl = useLocalTable(rows, { perPage: 20, resetOn: [status, filters] });
    const count = (k) => all.filter((r) => r.status === k).length;
    const open = all.find((r) => r.key === openKey) || null;

    // কিনতে হবে — the same need list the new-order page opens with
    const need = needBoard(st).filter((r) => r.state === 'need');
    const asked = need.filter((r) => r.customers.length || r.noted).length;

    return (
        <div className="mx-auto max-w-5xl pb-24">
            <PageHeader
                title={L('অর্ডার দিন', 'Orders to suppliers')}
                en="Orders to suppliers"
                subtitle={
                    <>
                        {L('মাল এখনো আসেনি — সাপ্লায়ারকে অর্ডার দিন, এখানে দেখুন কোনটা কোথায়। মাল আর মেমো হাতে থাকলে →', 'Goods not here yet — order from suppliers and see where each one is. Goods and memo in hand →')}{' '}
                        <Link to="/pharmacy/purchase" className="font-semibold text-brand-700 underline">
                            {L('মাল কেনা', 'Purchase')}
                        </Link>
                    </>
                }
                actions={
                    <LinkButton to="/pharmacy/auto-order" className="inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[15px] font-medium ring-1 ring-line hover:bg-slate-50">
                        <Sparkles className="h-4 w-4" /> {L('অটো অর্ডার', 'Auto order')}
                    </LinkButton>
                }
                primary={{ label: L('নতুন অর্ডার', 'New order'), icon: Plus, to: '/pharmacy/buy-list/new' }}
            />

            {/* what to buy stays on top — never behind the button only */}
            {(need.length > 0 || bl_items.length > 0) && (
                <div className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl bg-violet-50 px-4 py-3 ring-1 ring-violet-200">
                    <Sparkles className="h-5 w-5 shrink-0 text-violet-700" />
                    <div className="min-w-0 flex-1">
                        <div className="font-semibold text-violet-950">
                            {bl_items.length ? L(`লিস্টে ${fmtNum(bl_items.length)}টা ওষুধ বাছা আছে — পাঠানো হয়নি`, `${fmtNum(bl_items.length)} medicines picked in the list — not sent`) : L(`${fmtNum(need.length)}টা ওষুধ কিনতে হবে`, `${fmtNum(need.length)} medicines to buy`)}
                        </div>
                        <div className="text-xs text-violet-800">
                            {bl_items.length && need.length ? L(`আরও ${fmtNum(need.length)}টা কিনতে হবে · `, `${fmtNum(need.length)} more to buy · `) : ''}
                            {asked ? L(`${fmtNum(asked)}টা কাস্টমার / শর্ট লিস্ট থেকে`, `${fmtNum(asked)} from customers / short list`) : L('স্টক কমে গেছে', 'Stock is low')}
                        </div>
                    </div>
                    <Button onClick={() => navigate(bl_items.length ? '/pharmacy/buy-list/new?step=review' : '/pharmacy/buy-list/new')}>
                        {bl_items.length ? L('শেষ করুন', 'Finish') : L('অর্ডার বানান', 'Make order')} <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
            )}

            {/* the supplier's MR took an order at the counter → one tap to OK it (stays apart: it waits for the shop) */}
            <MrOrders />

            <ChipTabs
                className="mb-3"
                value={status}
                onChange={setStatus}
                aria-label={L('অর্ডারের অবস্থা', 'Order status')}
                items={[
                    { value: 'all', label: L('সব', 'All') },
                    ...Object.entries(ORDER_STATUS).map(([k, v]) => ({ value: k, label: L(v.bn, ORDER_STATUS_EN[k]), count: count(k) || undefined })),
                ]}
            />
            <DataTableFilters
                variant="dropdown"
                title={L('অর্ডার', 'Orders')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={filters}
                setFilters={setFilters}
                onReset={() => setFilters(ORDER_EMPTY)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('অর্ডার নং, সাপ্লায়ার বা ওষুধ', 'Order no., supplier or medicine') },
                    { name: 'supplier', type: 'select', showInToolbar: true, label: L('সাপ্লায়ার', 'Supplier'), placeholder: L('সব সাপ্লায়ার', 'All suppliers'), options: suppliers.filter((x) => x.kind !== 'shop').map((x) => ({ value: String(x.id), label: x.name })) },
                ]}
            />
            {!all.length ? (
                <EmptyState icon={ClipboardList} title={L('এখনো কোনো অর্ডার নেই', 'No orders yet')} text={L('“নতুন অর্ডার” চাপুন — অ্যাপ বলে দেবে কী কিনতে হবে।', 'Press “New order” — the app tells you what to buy.')} />
            ) : (
                <DataTable
                    columns={[
                        { label: L('অর্ডার', 'Order'), width: '150px' },
                        { label: L('সাপ্লায়ার', 'Supplier'), width: '210px' },
                        { label: L('ওষুধ', 'Medicines'), width: '70px' },
                        { label: L('মোট', 'Total'), width: '110px', className: 'text-right' },
                        { label: L('কিভাবে', 'How'), width: '100px' },
                        { label: L('অবস্থা', 'Status'), width: '120px' },
                        { label: L('কাজ', 'Actions'), width: '170px', className: 'text-right' },
                    ]}
                    data={tbl.data}
                    rowKey={(r) => r.key}
                    notFoundMessage={L('এই অবস্থায় কোনো অর্ডার নেই', 'No orders in this status')}
                    renderRow={(r) => (
                        <DataTableRow key={r.key} className="cursor-pointer" onClick={() => act(r)}>
                            <DataTableCell>
                                <div className="font-medium">{r.kind === 'phone' ? L('ফোনে অর্ডার', 'Phone order') : r.ref}</div>
                                <div className="text-xs text-muted">{fmtDate(r.at)}</div>
                            </DataTableCell>
                            <DataTableCell truncate>{r.supplier}</DataTableCell>
                            <DataTableCell>{L(`${fmtNum(r.count)}টা`, `${fmtNum(r.count)} items`)}</DataTableCell>
                            <DataTableCell className="text-right tabular-nums">{r.total != null ? <b>{taka(Math.round(r.total))}</b> : <span className="text-xs text-muted">{r.kind === 'market' ? L('অফারে দাম', 'Price in offer') : L('মেমোতে দাম', 'Price on memo')}</span>}</DataTableCell>
                            <DataTableCell className="text-xs">{r.channelBn}</DataTableCell>
                            <DataTableCell>
                                <Badge tone={ORDER_STATUS[r.status].tone}>{L(ORDER_STATUS[r.status].bn, ORDER_STATUS_EN[r.status])}</Badge>
                            </DataTableCell>
                            <DataTableCell className="text-right">
                                <Button variant={r.attn ? 'primary' : 'outline'} className="min-h-9 px-3 text-sm" onClick={(e) => (e.stopPropagation(), act(r))}>
                                    {r.next}
                                </Button>
                            </DataTableCell>
                        </DataTableRow>
                    )}
                    mobileCard={(r) => (
                        <button type="button" className="block w-full text-left" onClick={() => act(r)}>
                            <Card className={cx('p-3.5', r.attn && 'ring-2 ring-amber-300')}>
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-semibold">{r.supplier}</div>
                                        <div className="truncate text-xs text-muted">
                                            {r.kind === 'phone' ? L('ফোনে অর্ডার', 'Phone order') : r.ref} · {fmtDate(r.at)} · {L(`${fmtNum(r.count)}টা ওষুধ`, `${fmtNum(r.count)} medicines`)} · {r.channelBn}
                                        </div>
                                    </div>
                                    <Badge tone={ORDER_STATUS[r.status].tone}>{L(ORDER_STATUS[r.status].bn, ORDER_STATUS_EN[r.status])}</Badge>
                                </div>
                                <div className="mt-2 flex items-center justify-between gap-2">
                                    <span className="text-sm tabular-nums">{r.total != null ? <b>{taka(Math.round(r.total))}</b> : <span className="text-xs text-muted">{r.kind === 'market' ? L('দাম অফারে আসবে', 'Price comes in offer') : L('দাম মেমোতে আসবে', 'Price comes on memo')}</span>}</span>
                                    <span className={cx('text-sm font-semibold', r.attn ? 'text-amber-700' : 'text-brand-700')}>{r.next} ›</span>
                                </div>
                            </Card>
                        </button>
                    )}
                    footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} loadMore={tbl.loadMore} />}
                />
            )}

            <Drawer open={!!open} onClose={() => setOpen(null)} title={open ? (open.kind === 'phone' ? L('ফোনে অর্ডার', 'Phone order') : open.ref) : ''} subtitle={open ? `${open.supplier} · ${L(ORDER_STATUS[open.status].bn, ORDER_STATUS_EN[open.status])}` : ''}>
                {open?.kind === 'deal' && dl_deals.find((d) => d.id === open.ref) && <DealCard deal={dl_deals.find((d) => d.id === open.ref)} side="pharmacy" open />}
                {(open?.kind === 'po' || open?.kind === 'market') && <PurchaseOrders embedded onlyId={open.ref} />}
                {open?.kind === 'phone' && (
                    <div className="space-y-3">
                        <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                            {open.requests.map((q) => (
                                <li key={q.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                                    <span className="font-medium">{st.medicineById(q.medicineId)?.brand || q.name}</span>
                                    <span className="text-muted">{q.qty ? fmtQty(q.qty, q.unit) : ''}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="text-xs text-muted">{L('ফোনে বলা হয়েছে — মাল আর মেমো এলে “মাল কেনা”-য় তুলুন, তখন স্টকে উঠবে।', 'Told by phone — when goods and memo come, enter them in “Purchase”, then stock goes up.')}</p>
                        <Button className="w-full" onClick={() => navigate('/pharmacy/purchase')}>
                            {L('মাল এসেছে — কেনা তুলুন', 'Goods came — enter purchase')}
                        </Button>
                    </div>
                )}
            </Drawer>
        </div>
    );

    /** A row's button: off-app / phone goods come with a memo → মাল কেনা; everything else opens the order. */
    function act(r) {
        if (r.kind === 'po' && r.status === 'ordered' && r.channel !== 'app' && !r.late) return navigate(`/pharmacy/purchase?po=${r.ref}`);
        if (r.kind === 'po' && r.status === 'coming') {
            const q = new URLSearchParams(params);
            q.set('open', r.key);
            q.set('grn', r.ref);
            return setParams(q);
        }
        setOpen(r.key);
    }
}

/* ======================= নতুন অর্ডার = the cart (/pharmacy/buy-list/new) ======================= */
// ① বাছুন (the need list, search, voice, photo) → ② দেখে পাঠান (?step=review). The list is kept (bl_items), so a half
// made order waits — the order list says "লিস্টে Nটা ওষুধ বাছা আছে — শেষ করুন". Sent → back to the order list.

export function NewOrder() {
    const st = useStore();
    const { L } = st;
    const { bl_items = [] } = st;
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const review = params.get('step') === 'review' && bl_items.length > 0;
    const sentAll = params.get('step') === 'review' && bl_items.length === 0;
    useEffect(() => {
        if (sentAll) navigate('/pharmacy/buy-list', { replace: true });
    }, [sentAll]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <div className={cx('mx-auto pb-24', review ? 'max-w-4xl' : 'max-w-6xl')}>
            {/* one back link per step: the review step has its own "← আরও যোগ করুন" */}
            {!review && (
                <Link to="/pharmacy/buy-list" className="mb-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                    <ArrowLeft className="h-4 w-4" /> {L('অর্ডারের লিস্ট', 'Order list')}
                </Link>
            )}
            <PageHeader title={review ? L('দেখে পাঠান', 'Review and send') : L('নতুন অর্ডার', 'New order')} en="New order" subtitle={review ? L('সাপ্লায়ার ধরে আলাদা অর্ডার যায় — দাম দেখে পাঠান।', 'Each supplier gets a separate order — check prices and send.') : L('কী আনবেন বাছুন — অ্যাপ বলে দিচ্ছে কী লাগবে। বাছা শেষে নিচে “দেখে পাঠান”।', 'Pick what to bring — the app shows what is needed. When done, press “Review and send” below.')} />
            {review ? (
                <Review onBack={() => setParams({})} onSent={() => navigate('/pharmacy/buy-list')} />
            ) : (
                // laptop: like the POS — pick on the left, the order list (cart) stays on the right with the আনুমানিক total
                <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-4">
                    <Pick onReview={() => setParams({ step: 'review' })} />
                    <Cart onReview={() => setParams({ step: 'review' })} />
                </div>
            )}
        </div>
    );
}

/* ============================== ১ বাছুন ============================== */

function Pick({ onReview }) {
    const st = useStore();
    const { L } = st;
    const [params] = useSearchParams();
    const { bl_items = [], medicines = [], suppliers, bl_add, bl_update, bl_remove } = st;
    const [q, setQ] = useState('');
    const [show, setShow] = useState(null); // null = লাগবে when there is something to buy, else সব
    const [slabsOpen, setSlabsOpen] = useState(false); // company targets: one line until tapped (owner check 2026-11-27 — they pushed the list off the phone screen)
    const [company, setCompany] = useState(() => params.get('company') || ''); // ?company=Square (কেনা-বেচার হিসাব → কোম্পানির ড্রয়ার → নতুন অর্ডার)
    // "Rahman-এর SR এসেছে": pick a supplier → only what they bring (needed first), and what you add goes to them.
    // No supplier = everything; on send the list still splits by supplier by itself.
    const [sup, setSup] = useState(() => params.get('sup') || ''); // ?sup=<id> — home "আজ X আসবেন" → only what X brings
    const supList = (suppliers || []).filter((s) => s.kind !== 'shop');
    const bySup = (m) => !sup || suppliesMed(st, sup, m);
    const sug = buyNeed(st)
        .filter((x) => {
            const m = medicines.find((y) => y.id === x.medicineId);
            return bySup(m) && (!company || m?.company === company); // "সব তুলুন" adds only what is on screen
        }); // not yet in the list — the one "what to buy" (auto/reorder.js); ALL of it, paging shows the rest
    const sugBy = Object.fromEntries(sug.map((x) => [x.medicineId, x]));
    const prog = inProgress(st); // started already (an offer / sent / ordered) → the row says so instead of "+"
    const inList = new Set(bl_items.map((i) => i.medicineId));
    const view = show ?? (sug.length ? 'need' : 'all');
    // কেন লাগবে: সব / কাস্টমার চেয়েছেন / শুধু স্টক কম — the same board the মাল কেনা drawer reads (auto/needBoard.js)
    const [why, setWhy] = useState('all');
    const [goingOpen, setGoingOpen] = useState(false);
    const [unknownOpen, setUnknownOpen] = useState(false);
    // শর্ট লিস্টে লেখা কিন্তু অ্যাপের ওষুধের লিস্টে নেই — মিলিয়ে দিলেই "লাগবে"-তে চলে আসে
    const unknownCount = (st.requests || []).filter((r) => !r.medicineId && ['requested', 'planned', 'ordered'].includes(r.status)).length;
    const board = needBoard(st);
    const boardBy = new Map(board.map((r) => [r.medicineId, r]));
    const asked = (mid) => {
        const r = boardBy.get(mid);
        return r && (r.customers.length || r.noted) ? 1 : 0;
    };
    const reasonOk = (mid) => why === 'all' || byReason(boardBy.get(mid) || { customers: [] }, why);
    // চলছে: already sent / bargaining / ordered (app, SMS, WhatsApp, phone) or the supplier's own restock offer
    const goingRows = board.filter((r) => r.state === 'going' && (!sup || r.supplierId === Number(sup)) && reasonOk(r.medicineId));
    const shopMeds = medicines.filter((m) => !m.archived);
    const companies = [...new Set(shopMeds.map((m) => m.company).filter(Boolean))].sort();
    const base =
        q.trim() && !looksLikeList(q)
            ? searchMeds(shopMeds, q)
              : view === 'need'
              ? shopMeds.filter((m) => (sugBy[m.id] || (inList.has(m.id) && bl_items.find((i) => i.medicineId === m.id)?.source !== 'manual')) && reasonOk(m.id))
              : view === 'list'
                ? shopMeds.filter((m) => inList.has(m.id))
                : shopMeds;
    const rows = base
        .filter((m) => (!company || m.company === company) && bySup(m))
        .sort((a, b) => (q.trim() ? 0 : (sugBy[b.id] ? 1 : 0) - (sugBy[a.id] ? 1 : 0) || asked(b.id) - asked(a.id) || st.stockOf(a.id) / (a.reorder || 1) - st.stockOf(b.id) / (b.reorder || 1)));
    // two parts, never mixed (owner 2026-11-24): what you already put in your list (top) · what the app says to buy
    // (or, after a search, what matched). Searching shows one list — picked ones stay highlighted in place.
    const searching = !!q.trim();
    // not in this shop yet, but in the platform's medicine list — only on a search, never a 35k browse (owner 2026-11-24:
    // a new medicine, a doctor started writing it, a customer asked, the SR offers it). Same as the POS search.
    const term = q.trim();
    const masterHits = useMemo(
        () => (term.length >= 3 && !looksLikeList(term) ? searchMeds(masterOf(st).filter((g) => g.status !== 'retired' && !inShop(medicines, g)), term, { limit: 6 }) : []),
        [term, medicines, st.adm_globalMedicines], // eslint-disable-line react-hooks/exhaustive-deps
    );
    const [creating, setCreating] = useState(false);
    /** one tap: the medicine joins the shop's list (stock 0) AND this order */
    const addFromMaster = (g) => {
        const row = medFromGlobal(g);
        const id = st.addCatalogMedicine(row);
        addNew(id, { ...row, id });
    };
    // the new row is not in the store yet on this tick → pass it along (master), or add on the next tick (own form)
    const addNew = (id, med) => {
        const put = () => {
            bl_add([{ medicineId: id, med, qty: 1, ...(sup ? { supplierId: Number(sup) } : {}), source: 'manual' }], 'manual', { silent: true });
            st.notify(L('অর্ডারের লিস্টে উঠল — ওষুধের লিস্টেও যোগ হলো (স্টক ০)', 'Added to the order list — also added to the medicine list (stock 0)'));
        };
        if (med) put();
        else window.setTimeout(put, 0);
    };
    const listRows = searching ? [] : bl_items.map((i) => medicines.find((m) => m.id === i.medicineId)).filter(Boolean);
    const restRows = searching ? rows : rows.filter((m) => !inList.has(m.id));
    const pg = useLocalTable(restRows, { perPage: 30, resetOn: [restRows.length, q, view, company, sup] });
    const rowProps = (m) => ({
        m,
        item: bl_items.find((i) => i.medicineId === m.id),
        going: prog.get(m.id)?.stage !== 'list' ? prog.get(m.id) : null,
        sug: sugBy[m.id],
        reason: boardBy.get(m.id),
        suppliers,
        onAdd: () => addRow(m),
        onChange: (id, p) => bl_update(id, p),
        onRemove: (id) => bl_remove(id),
    });

    const addRow = (m) => {
        const s = sugBy[m.id];
        bl_add(
            [
                {
                    medicineId: m.id,
                    qty: s?.qty || 1,
                    unit: s?.unit || m.pack[0].unit,
                    ...(sup ? { supplierId: Number(sup) } : {}),
                    source: s ? (/চেয়েছেন|শর্ট লিস্টে/.test(s.why) ? 'request' : 'low') : 'manual',
                },
            ],
            'manual',
            { silent: true },
        );
    };
    const groups = new Set(bl_items.map((i) => i.supplierId ?? 'none'));
    const est = bl_items.reduce(
        (a, it) =>
            a +
            it.qty *
                (it.want ??
                    priceOf(
                        st,
                        suppliers.find((s) => s.id === it.supplierId),
                        st.medicineById(it.medicineId),
                        it.unit,
                    ) ??
                    0),
        0,
    );
    // কোম্পানির স্ল্যাব this month (SR's offer, measured on purchases — salesBookCalc.targetProgress), only unfinished ones
    const slabs = (st.sb_targets || [])
        .map((t) => {
            const p = targetProgress(st, t, rangeFor('this_month'));
            const inList = bl_items.reduce((a, it) => {
                const m = st.medicineById(it.medicineId);
                if (m?.company !== t.company) return a;
                return a + it.qty * (it.want ?? priceOf(st, suppliers.find((x) => x.id === it.supplierId), m, it.unit) ?? 0);
            }, 0);
            return { t, p, inList };
        })
        .filter(({ p }) => p.left > 0);
    const needCount = new Set([...sug.map((x) => x.medicineId), ...bl_items.filter((i) => i.source !== 'manual').map((i) => i.medicineId)]).size;
    const viewOpts = [
        { value: 'need', label: L(`লাগবে ${fmtNum(needCount)}`, `Need ${fmtNum(needCount)}`) },
        { value: 'all', label: L('সব ওষুধ', 'All medicines') },
    ];
    // লাগবে is the normal view; সব (every medicine) is a filter choice — counts as one when picked
    const nFilters = (sup ? 1 : 0) + (company ? 1 : 0) + (why !== 'all' && view !== 'all' ? 1 : 0) + (show === 'all' && sug.length ? 1 : 0);

    return (
        <div className="space-y-3">
            {/* ONE row (owner 2026-11-23/24): the box you type in + ফিল্টার (লাগবে / সব ওষুধ, কেন লাগবে, supplier, company —
                used now and then, so behind one button: a popup on the laptop, a bottom sheet on the phone). On the phone
                লাগবে / সব also moves into that sheet so the box keeps its width; the purple "অ্যাপ বলছে লাগবে" line still
                shows the need list. What is already picked shows highlighted in place and on the bottom bar. */}
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <AddBox q={q} setQ={setQ} onAdd={(items, source) => bl_add(items, source)} />
                </div>
                <Popover
                    title={L('ফিল্টার', 'Filter')}
                    placement="bottom-end"
                    width={300}
                    trigger={({ ref, props, open }) => (
                        <button
                            ref={ref}
                            type="button"
                            {...props}
                            aria-expanded={open}
                            aria-label={L('ফিল্টার', 'Filter')}
                            className={cx('relative inline-flex h-12 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium', nFilters ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line bg-white text-slate-700 hover:bg-slate-50')}
                        >
                            <SlidersHorizontal className="h-4 w-4" />
                            <span className="hidden sm:inline">{L('ফিল্টার', 'Filter')}</span>
                            {nFilters > 0 && <span className="rounded-full bg-brand-700 px-1.5 text-xs text-white">{digits(nFilters)}</span>}
                        </button>
                    )}
                >
                    {({ close }) => (
                        <div className="space-y-3">
                            <Field label={L('দেখান', 'Show')}>
                                <Segmented options={viewOpts} value={view} onChange={setShow} />
                            </Field>
                            <Field label={L('সাপ্লায়ার', 'Supplier')}>
                                <Select value={sup} onChange={(e) => setSup(e.target.value)}>
                                    <option value="">{L('সব সাপ্লায়ার', 'All suppliers')}</option>
                                    {supList.map((x) => (
                                        <option key={x.id} value={String(x.id)}>
                                            {x.name}
                                        </option>
                                    ))}
                                </Select>
                            </Field>
                            {view !== 'all' && (
                                <Field label={L('কেন লাগবে', 'Why needed')}>
                                    <Select value={why} onChange={(e) => setWhy(e.target.value)}>
                                        <option value="all">{L('সব', 'All')}</option>
                                        <option value="short">{L('শর্ট লিস্ট', 'Short list')}</option>
                                        <option value="customer">{L('কাস্টমার চেয়েছেন', 'Customer asked')}</option>
                                        <option value="stock">{L('শুধু স্টক কম', 'Low stock only')}</option>
                                    </Select>
                                </Field>
                            )}
                            {(
                                <Field label={L('কোম্পানি', 'Company')}>
                                    <Select value={company} onChange={(e) => setCompany(e.target.value)}>
                                        <option value="">{L('সব কোম্পানি', 'All companies')}</option>
                                        {companies.map((c) => (
                                            <option key={c} value={c}>
                                                {c}
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                            )}
                            <div className="flex gap-2">
                                {nFilters > 0 && (
                                    <Button variant="outline" className="flex-1" onClick={() => (setSup(''), setCompany(''), setWhy('all'))}>
                                        {L('সব মুছুন', 'Clear all')}
                                    </Button>
                                )}
                                <Button className="flex-1" onClick={close}>
                                    {L('দেখান', 'Show')}
                                </Button>
                            </div>
                        </div>
                    )}
                </Popover>
            </div>
            {sup && (
                <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-900 ring-1 ring-brand-200">
                    {L('শুধু', 'Only')} <b>{supList.find((x) => String(x.id) === sup)?.name}</b> {L('যা দেন — এখান থেকে যোগ করলে এই সাপ্লায়ারের অর্ডারে যাবে।', 'supplies — adding from here goes to this supplier order.')}{' '}
                    <button type="button" onClick={() => setSup('')} className="font-semibold underline">
                        {L('সব সাপ্লায়ার', 'All suppliers')}
                    </button>
                </p>
            )}
            {/* ① what is already in the list — qty / unit / supplier right on the card */}
            {listRows.length > 0 && (
                <section className="space-y-1.5 lg:hidden">
                    <h3 className="flex items-center gap-1.5 px-1 text-sm font-semibold">
                        <ClipboardList className="h-4 w-4 text-brand-700" /> {L(`আপনার লিস্টে (${fmtNum(listRows.length)}টা)`, `In your list (${fmtNum(listRows.length)})`)}
                    </h3>
                    <ul className="space-y-1.5">
                        {listRows.map((m) => (
                            <PickRow key={m.id} {...rowProps(m)} />
                        ))}
                    </ul>
                </section>
            )}
            {/* ② what the app says to buy (or every medicine / search results) — each row says "লিস্টে তুলুন" */}
            {!searching && restRows.length > 0 && (
                <div className="flex min-h-10 items-center gap-2 px-1 pt-1">
                    {view === 'need' ? <Sparkles className="h-4 w-4 shrink-0 text-violet-700" /> : <Search className="h-4 w-4 shrink-0 text-slate-500" />}
                    <h3 className="min-w-0 flex-1 text-sm font-semibold">{view === 'need' ? L(`কিনতে হবে (${fmtNum(restRows.length)}টা)`, `To buy (${fmtNum(restRows.length)})`) : L(`সব ওষুধ (${fmtNum(restRows.length)}টা)`, `All medicines (${fmtNum(restRows.length)})`)}</h3>
                    {view === 'need' && sug.length > 1 && (
                        <button
                            type="button"
                            onClick={() => bl_add(sug.map((x) => ({ ...x, ...(sup ? { supplierId: Number(sup) } : {}), source: /চেয়েছেন|শর্ট লিস্টে/.test(x.why) ? 'request' : 'low' })))}
                            className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-violet-50 px-3 text-sm font-semibold text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100"
                        >
                            <Plus className="h-4 w-4" /> {L('সব তুলুন', 'Add all')}
                        </button>
                    )}
                </div>
            )}
            {!q.trim() && slabs.length > 0 && !slabsOpen && !company && (
                <button type="button" onClick={() => setSlabsOpen(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-amber-50 px-3 text-xs font-medium text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100">
                    <Target className="h-3.5 w-3.5" /> {L(`${fmtNum(slabs.length)}টা কোম্পানির টার্গেট — দেখুন`, `${slabs.length} company targets — see`)}
                </button>
            )}
            {!q.trim() && slabs.length > 0 && (slabsOpen || company) && (
                <ul className="space-y-1 px-1" aria-label={L('কোম্পানির স্ল্যাব', 'Company slabs')}>
                    {slabs.map(({ t, p, inList }) => {
                        const after = Math.max(0, p.left - inList);
                        return (
                            <li key={t.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-amber-50/70 px-3 py-2 text-sm text-amber-950 ring-1 ring-amber-200">
                                <Target className="h-4 w-4 shrink-0 text-amber-700" />
                                <span className="min-w-0 flex-1">
                                    <b>{t.company}</b> {L('স্ল্যাব:', 'slab:')} {after > 0 ? L(<>আর <b>{taka(Math.round(after))}</b>-এর মাল কিনলে</>, <>buy <b>{taka(Math.round(after))}</b> more</>) : <b>{L('এই লিস্ট পাঠালেই পূরণ', 'filled once this list is sent')}</b>}
                                    {t.reward ? ` — ${t.reward}` : ''}
                                    <span className="block text-xs text-amber-800">
                                        {L('এই মাসে কেনা', 'Bought this month')} {taka(Math.round(p.bought))} / {taka(t.amount)}
                                        {inList > 0 ? L(` · লিস্টে ${t.company} ${taka(Math.round(inList))}`, ` · in list ${t.company} ${taka(Math.round(inList))}`) : ''}
                                        {p.lastsIfFilled > 60 ? L(` · সব কিনলে স্টক চলবে ~${fmtNum(p.lastsIfFilled)} দিন — যা চলে শুধু তাই নিন`, ` · buying all lasts ~${fmtNum(p.lastsIfFilled)} days — take only what sells`) : ''}
                                    </span>
                                </span>
                                <button type="button" onClick={() => setCompany(company === t.company ? '' : t.company)} className="min-h-9 shrink-0 rounded-lg px-2 font-semibold text-amber-900 hover:bg-amber-100">
                                    {company === t.company ? L('সব কোম্পানি', 'All companies') : L(`শুধু ${t.company} →`, `Only ${t.company} →`)}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {/* two small chips under the title, not full-width bars (owner 2026-11-24: the bars looked like medicine rows):
                আগেই চলছে = just to know (grey) · অচেনা নাম = a job left (violet). Each opens its drawer; hidden when 0. */}
            {!q.trim() && (goingRows.length > 0 || unknownCount > 0) && (
                <div className="flex flex-wrap gap-2 px-1">
                    {goingRows.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setGoingOpen(true)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-slate-100 px-3 text-sm text-slate-700 hover:bg-slate-200"
                        >
                            <Truck className="h-4 w-4 shrink-0" />
                            {L(`${fmtNum(goingRows.length)}টা আগেই চলছে`, `${fmtNum(goingRows.length)} already going`)}
                            <ChevronRight className="h-4 w-4 shrink-0" />
                        </button>
                    )}
                    {unknownCount > 0 && (
                        <button
                            type="button"
                            onClick={() => setUnknownOpen(true)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-violet-50 px-3 text-sm font-medium text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100"
                        >
                            <ClipboardList className="h-4 w-4 shrink-0" />
                            {L(`${fmtNum(unknownCount)}টা অচেনা নাম — মিলিয়ে দিন`, `${fmtNum(unknownCount)} unknown names — match them`)}
                            <ChevronRight className="h-4 w-4 shrink-0" />
                        </button>
                    )}
                </div>
            )}
            <Drawer open={unknownOpen && unknownCount > 0} onClose={() => setUnknownOpen(false)} title={L('অচেনা নাম', 'Unknown names')} subtitle={L('মিলিয়ে দিলে বা নতুন ওষুধ যোগ করলে এটা সাথে সাথে “লাগবে”-তে চলে আসবে', 'Once matched or added as a new medicine, it moves to “Need” right away')}>
                <UnknownRequests compact />
            </Drawer>
            <Drawer open={goingOpen} onClose={() => setGoingOpen(false)} title={L('আগেই চলছে', 'Already going')} subtitle={L('অর্ডার দেওয়া, দরদামে আছে বা সবার কাছে দাম চাওয়া — একই ওষুধ দুবার অর্ডার হবে না', 'Ordered, in negotiation or price asked from all — the same medicine is not ordered twice')}>
                <GoingList rows={goingRows} />
            </Drawer>

            {/* laptop: POS-like boxes, 3 a row (owner 2026-11-24); phone: one row each — the qty words stay readable */}
            <ul className="space-y-1.5 lg:grid lg:grid-cols-3 lg:gap-2 lg:space-y-0">
                {pg.data.map((m) => (
                    <PickRow key={m.id} {...rowProps(m)} />
                ))}
            </ul>
            {searching && term.length >= 3 && !looksLikeList(term) && (
                <section className="space-y-1.5 pt-1">
                    {masterHits.length > 0 && (
                        <>
                            <h3 className="px-1 text-xs font-semibold text-muted">{L('আপনার দোকানে তোলা নেই — সব ওষুধের মূল লিস্টে আছে', 'Not in your shop yet — in the main medicine list')}</h3>
                            <ul className="space-y-1.5 lg:grid lg:grid-cols-3 lg:gap-2 lg:space-y-0">
                                {masterHits.map((g) => (
                                    <li key={g.id} className="lg:h-full">
                                        <button
                                            type="button"
                                            onClick={() => addFromMaster(g)}
                                            className="flex h-full min-h-14 w-full items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-left hover:border-brand-400 lg:flex-col lg:items-stretch lg:gap-1.5 lg:p-3"
                                        >
                                            <span className="flex min-w-0 flex-1 items-center gap-2">
                                                <MedImage med={g} size={36} rounded="rounded-lg" />
                                                <span className="min-w-0">
                                                    <span className="block truncate font-semibold">
                                                        {g.brand} {strengthOf(g) && <span className="text-xs font-normal text-muted">{strengthOf(g)}</span>}
                                                    </span>
                                                    <span className="block truncate text-xs text-muted">{[g.company, g.generic].filter((x) => x && x !== '—').join(' · ')}</span>
                                                    {/* phone: under the name, so the name keeps its width */}
                                                    <span className="block text-xs font-medium text-sky-700 lg:hidden">{L('নতুন — স্টকে নেই', 'New — not in stock')}</span>
                                                </span>
                                            </span>
                                            <span className="flex shrink-0 items-center justify-between gap-2 lg:mt-auto lg:flex-wrap">
                                                <span className="hidden lg:inline-flex">
                                                    <Badge tone="blue">{L('নতুন — স্টকে নেই', 'New — not in stock')}</Badge>
                                                </span>
                                                <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand-50 px-3 text-sm font-medium text-brand-700">
                                                    <Plus className="h-4 w-4" /> {L('লিস্টে তুলুন', 'Add to list')}
                                                </span>
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                    <button
                        type="button"
                        onClick={() => setCreating(true)}
                        className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 text-left text-sm text-slate-600 hover:bg-slate-50"
                    >
                        <Plus className="h-4 w-4 shrink-0 text-brand-700" />
                        <span className="min-w-0 flex-1">
                            {masterHits.length ? L('এগুলোর মধ্যেও নেই?', 'Not among these?') : L('মূল লিস্টেও নেই?', 'Not in the main list?')} <b className="text-brand-700">{L(`“${term}” নতুন ওষুধ হিসেবে যোগ করুন`, `Add “${term}” as a new medicine`)}</b>
                        </span>
                    </button>
                </section>
            )}
            <Drawer open={creating} onClose={() => setCreating(false)} title={L('নতুন ওষুধ', 'New medicine')} subtitle={L('সেভ করলে ওষুধের লিস্টে যোগ হবে, আর এই অর্ডারে উঠবে', 'Saving adds it to the medicine list and to this order')}>
                {creating && (
                    <NewMedicineForm
                        initialBrand={term}
                        saveLabel={L('ওষুধ যোগ করে অর্ডারে তুলুন', 'Add medicine to the order')}
                        note={L('সবার লিস্টে নেই — আপনার নিজের ওষুধ হিসেবে যোগ হবে (স্টক ০), আর এই অর্ডারে উঠবে। মাল এলে স্টকে উঠবে। অ্যাডমিন দেখে সবার লিস্টে তুলবেন।', 'Not in the common list — it is added as your own medicine (stock 0) and to this order. Stock goes up when goods come. Admin will check and add it to the common list.')}
                        onBack={() => setCreating(false)}
                        onDone={(id) => (setCreating(false), addNew(id), setQ(''))}
                        onPickMaster={(g) => (setCreating(false), addFromMaster(g), setQ(''))}
                    />
                )}
            </Drawer>
            {!restRows.length && !listRows.length && !(searching && term.length >= 3) && (
                <EmptyState
                    icon={ClipboardList}
                    title={
                        sup && rows.length === 0 && (q.trim() || base.length)
                            ? L('এই সাপ্লায়ার এগুলো দেন না', 'This supplier does not supply these')
                            : q.trim()
                              ? L(`“${q.trim()}” আপনার ওষুধের লিস্টে নেই`, `“${q.trim()}” is not in your medicine list`)
                              : view === 'need'
                                ? L('এখন কিছু লাগবে না', 'Nothing needed now')
                                : L('লিস্ট খালি', 'List is empty')
                    }
                    text={
                        sup && (q.trim() || base.length)
                            ? L('উপরে “সব সাপ্লায়ার” বাছুন — তখন সব ওষুধ দেখাবে, পাঠানোর সময় যার যার কাছে যাবে।', 'Pick “All suppliers” above — then all medicines show, and each goes to its own supplier when sent.')
                            : q.trim()
                              ? L('পুরো নামের ৩টা অক্ষর লিখুন — মূল লিস্টে খুঁজে দেখাবে, না থাকলে নতুন যোগ করা যাবে।', 'Type 3 letters of the name — it searches the main list; if not found, you can add it new.')
                              : view === 'need'
                                ? L('স্টক ঠিক আছে, কেউ কিছু চেয়ে পায়নি। “সব” থেকে বাছতে পারেন।', 'Stock is fine and no one was turned away. You can pick from “All”.')
                                : L('ওপরে নাম লিখুন, বলুন বা ছবি দিন।', 'Type a name above, say it or add a photo.')
                    }
                    compact
                />
            )}
            <DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} loadMore={pg.loadMore} />

            {bl_items.length > 0 && (
                <div className="sticky bottom-20 z-20 lg:hidden">
                    <button
                        type="button"
                        onClick={onReview}
                        className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-brand-700 px-4 text-left text-white shadow-lg hover:bg-brand-800"
                    >
                        <span className="text-sm">
                            {L(`লিস্টে ${fmtNum(bl_items.length)}টা ওষুধ · ${fmtNum([...groups].filter((g) => g !== 'none').length)} জন সাপ্লায়ার`, `${fmtNum(bl_items.length)} medicines in list · ${fmtNum([...groups].filter((g) => g !== 'none').length)} suppliers`)}{est ? L(` · আনুমানিক ${taka(Math.round(est))}`, ` · about ${taka(Math.round(est))}`) : ''}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 font-semibold">
                            {L('দেখে পাঠান', 'Review and send')} <Send className="h-4 w-4" />
                        </span>
                    </button>
                </div>
            )}
        </div>
    );
}

/**
 * চলছে — what is already asked for, so nobody orders it twice. Each row: why (customers / the supplier's own restock
 * offer), where it stands and HOW it went (অ্যাপে / SMS / WhatsApp / ফোনে), and the one next step:
 * app card → দরদাম · app order → অর্ডার / মাল বুঝে নিন · off-app or phone order → "মাল এলে মেমো তুলুন" (+ call).
 */
function GoingList({ rows }) {
    const st = useStore();
    const { L } = st;
    const { suppliers = [], purchaseOrders = [] } = st;
    if (!rows.length) return <EmptyState icon={Truck} title={L('এখন কিছু চলছে না', 'Nothing going now')} text={L('লিস্ট থেকে সাপ্লায়ারকে পাঠালে বা ফোনে অর্ডার দিলে এখানে দেখাবে — একই ওষুধ দুবার অর্ডার হবে না।', 'Shows here when you send a list to a supplier or order by phone — the same medicine is not ordered twice.')} compact />;
    const next = (r) => {
        const po = r.poId && purchaseOrders.find((p) => p.id === r.poId);
        if (r.channel === 'phone') return { to: `/pharmacy/purchase?med=${r.medicineId}&qty=${r.qty}${r.supplierId ? `&sup=${r.supplierId}` : ''}`, label: L('মাল এলে মেমো তুলুন', 'Enter memo when goods come') };
        if (po?.offApp) return { to: `/pharmacy/purchase?po=${po.id}`, label: L('মাল এলে মেমো তুলুন', 'Enter memo when goods come') };
        if (po?.status === 'dispatched') return { to: `/pharmacy/buy-list?tab=receive&grn=${po.id}`, label: L('মাল বুঝে নিন', 'Receive goods') };
        if (po) return { to: '/pharmacy/buy-list?tab=po', label: L('অর্ডার দেখুন', 'See order') };
        if (r.market) return { to: '/pharmacy/buy-list?tab=deals', label: L('অফার দেখুন', 'See offers') };
        return { to: `/pharmacy/buy-list?tab=deals&d=${r.ref}`, label: r.by === 'supplier' ? L('রাজি দিন', 'Agree') : L('দরদাম দেখুন', 'See negotiation') };
    };
    return (
        <ul className="space-y-1.5">
            {rows.map((r) => {
                const m = st.medicineById(r.medicineId);
                const sp = suppliers.find((s) => s.id === r.supplierId);
                const n = next(r);
                const offApp = r.channel && r.channel !== 'app';
                return (
                    <li key={`${r.medicineId}-${r.ref}`} className="rounded-xl border border-line bg-white p-3">
                        <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold">{m?.brand}</span>
                                    <span className="text-xs text-muted">{m?.strength}</span>
                                    <ReasonBadges r={r} />
                                    {r.by === 'supplier' && <Badge tone="violet">{L('স্টক কমেছে দেখে সাপ্লায়ার নিজে দিয়েছেন', 'Supplier offered on seeing low stock')}</Badge>}
                                </div>
                                <div className="mt-0.5 text-xs text-muted">
                                    {fmtQty(r.qty, r.unit)} · {r.market ? L('এলাকার সব সাপ্লায়ার', 'All suppliers in the area') : sp?.name || L('সাপ্লায়ার', 'Supplier')} · <span className="text-ink">{r.status}</span>
                                    {r.channelBn && !r.market && <span className={cx('ml-1 rounded px-1', offApp ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800')}>{r.channelBn}</span>}
                                </div>
                            </div>
                            {offApp && sp?.phone && (
                                <a href={`tel:${sp.phone.replace(/[^\d+]/g, '')}`} aria-label={L(`${sp.name}-কে ফোন`, `Call ${sp.name}`)} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-brand-700 ring-1 ring-line hover:bg-brand-50">
                                    <Phone className="h-4 w-4" />
                                </a>
                            )}
                            <Link to={n.to} className="inline-flex min-h-10 shrink-0 items-center rounded-lg px-3 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-brand-50">
                                {n.label}
                            </Link>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

/** One medicine: not in the list → tap adds; in the list → qty, unit, supplier (one line), "= ২০ পাতা". */
/** One small badge per reason (owner 2026-11-24: "প্রায় শেষ · শর্ট লিস্টে আছে" as one long badge was hard to read). */
function ReasonBadges({ r, stock, short = false }) {
    const { L } = useStore();
    if (!r) return null;
    const stockWord = short && r.stockWhy?.startsWith('সীমা') ? L('সীমার নিচে', 'Below limit') : r.stockWhy;
    return (
        <>
            {r.stockWhy && <Badge tone={stock <= 0 ? 'red' : 'amber'}>{stockWord}</Badge>}
            {r.noted && <Badge tone="violet">{L('শর্ট লিস্ট', 'Short list')}</Badge>}
            {r.customers?.length > 0 && (
                <Badge tone="blue">
                    {r.customers.slice(0, 2).join(', ')}
                    {r.customers.length > 2 ? ` +${digits(r.customers.length - 2)}` : ''}{L(' চেয়েছেন', ' asked')}
                </Badge>
            )}
        </>
    );
}

function PickRow({ m, item, going, sug, reason, suppliers, onAdd, onChange, onRemove }) {
    const st = useStore();
    const { L } = st;
    const stock = st.stockOf(m.id);
    const sid = item ? item.supplierId : defaultSupplier(st, m);
    const unit = item?.unit || sug?.unit || m.pack[0].unit;
    const sup = suppliers.find((s) => s.id === sid);
    const rate = priceOf(st, sup, m, unit); // this shop's price at that supplier (its standing discount in)
    // already ordered → a tap asks first, then adds more (never twice by a slip of the finger)
    const addMore = async () => {
        const ok = await confirmAsk({
            title: L('আগেই অর্ডারে আছে', 'Already on order'),
            body: L(`${m.brand} — ${progressTextShop(st, going)}।\nতবুও আরও লাগলে লিস্টে তুলুন — আলাদা অর্ডার হবে।`, `${m.brand} — already going.\nAdd more anyway — it becomes a separate order.`),
            confirmText: L('তবুও লিস্টে তুলুন', 'Add anyway'),
        });
        if (ok) st.bl_add([{ medicineId: m.id, qty: sug?.qty || 1, unit }], 'manual', { force: true });
    };
    const why = item?.source && item.source !== 'manual' ? L(SRC_BN[item.source], SRC_EN[item.source]) : sug?.why;
    // small picture, same as the POS (owner 2026-11-24): staff know a medicine by its pack
    const ph = (st.adm_categories || []).find((c) => c.name === m.category)?.image;
    // "Beximco · Paracetamol" — orders go by company (the SR's visit), so the company comes FIRST: a long generic is cut
    // with "…", never the company (owner 2026-11-24). The POS uses the same order (after its rack).
    const gc = [m.company, m.generic].filter((x) => x && x !== '—').join(' · ');
    if (!item)
        return (
            <li className="lg:h-full">
                {/* laptop box: name · why · stock · need · price + "লিস্টে তুলুন"; the whole box adds (like a POS tile).
                    Supplier is not on the box — the cart on the right groups by supplier. */}
                <button
                    type="button"
                    onClick={going ? addMore : onAdd}
                    title={going ? L(`আগেই চলছে — ${progressTextShop(st, going)}`, `Already going — ${progressTextShop(st, going)}`) : undefined}
                    className={cx('hidden h-full w-full flex-col gap-1.5 rounded-xl border border-line bg-white p-3 text-left lg:flex', going ? 'opacity-80 hover:opacity-100' : 'hover:border-brand-400 hover:shadow-card')}
                >
                    <span className="flex min-w-0 items-center gap-2">
                        <MedImage med={m} size={40} placeholder={ph} rounded="rounded-lg" />
                        <span className="min-w-0">
                            <span className="block truncate font-semibold">
                                {m.brand} {strengthOf(m) && <span className="text-xs font-normal text-muted">{strengthOf(m)}</span>}
                            </span>
                            {gc && <span className="block truncate text-xs text-muted">{gc}</span>}
                        </span>
                    </span>
                    {(sug || why) && (
                        <span className="flex flex-wrap gap-1">
                            {sug && reason?.state === 'need' ? <ReasonBadges r={reason} stock={stock} short /> : why && <Badge tone={stock <= 0 ? 'red' : 'amber'}>{why}</Badge>}
                        </span>
                    )}
                    <span className="text-xs text-muted">{L('স্টকে', 'In stock')} {fmtQty(stock, m.pack)}</span>
                    {sug && <span className="text-sm font-medium">{L('লাগবে', 'Need')} {fmtQty(sug.qty, sug.unit)}</span>}
                    {going && <span className="text-xs font-medium text-emerald-700">{L('আগেই চলছে · আরও লাগলে চাপুন', 'Already going · tap to add more')}</span>}
                    {!going && (
                        <span className="mt-auto flex items-end justify-between gap-2 pt-1">
                            <span className="text-sm tabular-nums">
                                {rate != null ? (
                                    <>
                                        {taka(rate)}
                                        <span className="text-[11px] text-muted">/{unitName(unit)}</span>
                                    </>
                                ) : (
                                    <span className="text-xs text-muted">{L('দাম সাপ্লায়ার বলবেন', 'Supplier will tell the price')}</span>
                                )}
                            </span>
                            <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand-50 px-3 text-sm font-medium text-brand-700">
                                <Plus className="h-4 w-4" /> {L('লিস্টে তুলুন', 'Add to list')}
                            </span>
                        </span>
                    )}
                </button>
                <button type="button" onClick={going ? addMore : onAdd} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-white px-3 py-2 text-left hover:border-brand-400 lg:hidden">
                    <MedImage med={m} size={36} placeholder={ph} rounded="rounded-lg" />
                    <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-medium">{m.brand}</span>
                            {strengthOf(m) && <span className="text-xs text-muted">{strengthOf(m)}</span>}
                            {sug && reason?.state === 'need' ? <ReasonBadges r={reason} stock={stock} short /> : why && <Badge tone={stock <= 0 ? 'red' : 'amber'}>{why}</Badge>}
                        </span>
                        {gc && <span className="block truncate text-xs text-muted">{gc}</span>}
                        {/* phone: no supplier name, price on its own line — with the picture the row stayed too tight */}
                        <span className="block text-xs text-muted">
                            {L('স্টকে', 'In stock')} {fmtQty(stock, m.pack)}
                            {sug && (
                                <>
                                    {L(' · লাগবে ', ' · need ')}
                                    <b className="font-medium text-ink">{fmtQty(sug.qty, sug.unit)}</b>
                                </>
                            )}
                        </span>
                        {rate != null && !going && (
                            <span className="block text-xs tabular-nums">
                                {taka(rate)}/{unitName(unit)}
                            </span>
                        )}
                        {going && <span className="block text-xs font-medium text-emerald-700">{L('আগেই চলছে —', 'Already going —')} {progressTextShop(st, going)}</span>}
                    </span>
                    {/* says what the tap does (owner 2026-11-24: a bare "+" was not understood) */}
                    {!going && (
                        <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand-50 px-3 text-sm font-medium text-brand-700">
                            <Plus className="h-4 w-4" /> {L('লিস্টে তুলুন', 'Add to list')}
                        </span>
                    )}
                </button>
            </li>
        );
    const units = unitsFor(st, item.supplierId, m);
    return (
        <li className="anim-added rounded-xl border border-brand-300 bg-brand-50/40 p-2.5 lg:h-full lg:border-2 lg:border-brand-500 lg:p-3">
            {/* laptop box, already in the list: qty is changed in the cart on the right */}
            <div className="hidden h-full flex-col gap-1.5 lg:flex">
                <span className="flex min-w-0 items-center gap-2">
                    <MedImage med={m} size={40} placeholder={ph} rounded="rounded-lg" />
                    <span className="min-w-0">
                        <span className="block truncate font-semibold">
                            {m.brand} {strengthOf(m) && <span className="text-xs font-normal text-muted">{strengthOf(m)}</span>}
                        </span>
                        {gc && <span className="block truncate text-xs text-muted">{gc}</span>}
                    </span>
                </span>
                <span className="text-xs text-muted">{L('স্টকে', 'In stock')} {fmtQty(stock, m.pack)}</span>
                <span className="mt-auto inline-flex items-center gap-1 self-start rounded-full bg-brand-100 px-3 py-1.5 text-sm font-medium text-brand-800">
                    <CheckCircle2 className="h-4 w-4" /> {L('লিস্টে ·', 'In list ·')} {fmtQty(item.qty, item.unit)}
                </span>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
                <MedImage med={m} size={36} placeholder={ph} rounded="rounded-lg" />
                <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-semibold">{m.brand}</span>
                        {why && <span className="text-[11px] text-violet-800">{why}</span>}
                    </span>
                    {gc && <span className="block truncate text-xs text-muted">{gc}</span>}
                    <span className="block text-xs text-muted">
                        {L('স্টকে', 'In stock')} {fmtQty(stock, m.pack)}
                        {rate != null ? ` · ${taka(item.want ?? rate)}/${unitName(item.unit)}` : ''}
                    </span>
                </span>
                {rate != null && <b className="shrink-0 tabular-nums lg:hidden">{taka(Math.round(item.qty * (item.want ?? rate)))}</b>}
                <span className="hidden shrink-0 items-center gap-1 rounded-full bg-brand-100 px-3 py-1.5 text-sm font-medium text-brand-800 lg:inline-flex">
                    <CheckCircle2 className="h-4 w-4" /> {L('লিস্টে ·', 'In list ·')} {fmtQty(item.qty, item.unit)}
                </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 lg:hidden">
                <MiniStepper value={item.qty} onChange={(v) => (v <= 0 ? onRemove(item.id) : onChange(item.id, { qty: v }))} label={L(`${m.brand} পরিমাণ`, `${m.brand} quantity`)} />
                {units.length > 1 && (
                    <div className="flex overflow-hidden rounded-xl ring-1 ring-line" role="group" aria-label={L('একক', 'Unit')}>
                        {units.map((u) => (
                            <button
                                key={u}
                                type="button"
                                aria-pressed={item.unit === u}
                                onClick={() => onChange(item.id, { unit: u, want: null })}
                                className={cx('min-h-10 px-3 text-sm', item.unit === u ? 'bg-brand-700 text-white' : 'bg-white hover:bg-slate-50')}
                            >
                                {unitName(u)}
                            </button>
                        ))}
                    </div>
                )}
            </div>
            {/* supplier is picked by itself (last bought from); changing it is rare → only on the "দেখে পাঠান" step */}
            <p className="mt-1.5 text-xs text-muted lg:hidden">
                {fmtQty(item.qty, item.unit)} {unitHint(m, item.qty, item.unit)} · {sup ? sup.name : <span className="text-amber-700">{L('সাপ্লায়ার পরের ধাপে বাছবেন', 'Pick supplier in the next step')}</span>}
            </p>
        </li>
    );
}

/* ============================== অর্ডারের লিস্ট (কার্ট) ============================== */
// Owner 2026-11-24 ("pos ar moto … niche আনুমানিক total"): laptop only, sticky on the right. Grouped by supplier (one
// order each when sent); per line − / + , the unit, ✕ and the amount; at the bottom আনুমানিক মোট + "দেখে পাঠান".
// Price talk, supplier change and SMS / WhatsApp stay on the দেখে পাঠান step (too much for a narrow column).

function Cart({ onReview }) {
    const st = useStore();
    const { L } = st;
    const { bl_items = [], suppliers, medicineById, bl_update, bl_remove } = st;
    const groups = new Map();
    for (const it of bl_items) groups.set(it.supplierId ?? 'none', [...(groups.get(it.supplierId ?? 'none') || []), it]);
    const lineAmt = (it, sup) => {
        const r = it.want ?? priceOf(st, sup, medicineById(it.medicineId), it.unit);
        return r == null ? null : it.qty * r;
    };
    let total = 0;
    let unpriced = 0;
    for (const it of bl_items) {
        const a = lineAmt(it, suppliers.find((x) => x.id === it.supplierId));
        if (a == null) unpriced += 1;
        else total += a;
    }
    const nSup = [...groups.keys()].filter((k) => k !== 'none').length;
    return (
        <aside className="hidden flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100vh-6rem)]">
            <div className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-3">
                <ShoppingCart className="h-5 w-5 text-brand-700" />
                <h3 className="flex-1 font-semibold">{L('অর্ডারের লিস্ট', 'Order list')}</h3>
                {bl_items.length > 0 && <Badge tone="brand">{L(`${fmtNum(bl_items.length)}টা`, `${fmtNum(bl_items.length)}`)}</Badge>}
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
                {!bl_items.length ? (
                    <EmptyState icon={ShoppingCart} title={L('লিস্ট খালি', 'List is empty')} text={L('বাম থেকে “লিস্টে তুলুন” চাপুন — এখানে জমা হবে।', 'Press “Add to list” on the left — items collect here.')} compact />
                ) : (
                    [...groups.entries()].map(([sid, items]) => {
                        const sup = suppliers.find((x) => x.id === sid);
                        const amts = items.map((it) => lineAmt(it, sup));
                        const sub = amts.reduce((a, x) => a + (x || 0), 0);
                        return (
                            <section key={sid}>
                                <div className="mb-1 flex items-baseline justify-between gap-2 px-1">
                                    <span className="truncate text-sm font-semibold">{sup ? sup.name : L('সাপ্লায়ার পরের ধাপে', 'Supplier in next step')}</span>
                                    <span className="shrink-0 text-xs text-muted">{amts.some((x) => x == null) ? L('দাম সাপ্লায়ার বলবেন', 'Supplier will tell the price') : taka(Math.round(sub))}</span>
                                </div>
                                <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                                    {items.map((it, i) => {
                                        const m = medicineById(it.medicineId);
                                        const units = unitsFor(st, it.supplierId, m);
                                        return (
                                            <li key={it.id} className="space-y-1.5 px-2.5 py-2">
                                                <div className="flex items-start gap-2">
                                                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{m?.brand}</span>
                                                    <span className="shrink-0 text-sm tabular-nums">{amts[i] != null ? taka(Math.round(amts[i])) : '—'}</span>
                                                    <button type="button" onClick={() => bl_remove(it.id)} aria-label={L(`${m?.brand} বাদ দিন`, `Remove ${m?.brand}`)} className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                                                        <X className="h-4 w-4" />
                                                    </button>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <MiniStepper value={it.qty} onChange={(v) => (v <= 0 ? bl_remove(it.id) : bl_update(it.id, { qty: v }))} label={L(`${m?.brand} পরিমাণ`, `${m?.brand} quantity`)} />
                                                    {units.length > 1 ? (
                                                        <select
                                                            value={it.unit}
                                                            onChange={(e) => bl_update(it.id, { unit: e.target.value, want: null })}
                                                            aria-label={L(`${m?.brand} একক`, `${m?.brand} unit`)}
                                                            className="h-10 min-w-0 flex-1 rounded-xl bg-white px-2 text-sm ring-1 ring-line"
                                                        >
                                                            {units.map((u) => (
                                                                <option key={u} value={u}>
                                                                    {unitName(u)}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <span className="text-sm text-muted">{unitName(it.unit)}</span>
                                                    )}
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        );
                    })
                )}
            </div>
            {bl_items.length > 0 && (
                <div className="shrink-0 space-y-2 border-t border-line px-4 py-3">
                    <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm text-muted">{L('আনুমানিক মোট', 'Estimated total')}</span>
                        <b className="text-xl tabular-nums">{taka(Math.round(total))}</b>
                    </div>
                    <p className="text-xs text-muted">
                        {L(`${fmtNum(bl_items.length)}টা ওষুধ · ${fmtNum(nSup)} জন সাপ্লায়ার`, `${fmtNum(bl_items.length)} medicines · ${fmtNum(nSup)} suppliers`)}
                        {unpriced ? L(` · ${fmtNum(unpriced)}টার দাম সাপ্লায়ার বলবেন (মোটে নেই)`, ` · supplier will price ${fmtNum(unpriced)} (not in total)`) : ''}
                    </p>
                    <Button className="min-h-12 w-full text-base" onClick={onReview}>
                        {L('দেখে পাঠান', 'Review and send')} <Send className="h-4 w-4" />
                    </Button>
                </div>
            )}
        </aside>
    );
}

/* ============================== ২ দেখে পাঠান ============================== */

function Review({ onBack, onSent }) {
    const st = useStore();
    const { L } = st;
    const { bl_items = [], suppliers, medicineById, bl_update, bl_remove, dl_send, bl_sendOffApp, bl_orderDirect } = st;
    const groups = useMemo(() => {
        const g = new Map();
        for (const it of bl_items) g.set(it.supplierId ?? 'none', [...(g.get(it.supplierId ?? 'none') || []), it]);
        return [...g.entries()].sort((a, b) => (a[0] === 'none') - (b[0] === 'none'));
    }, [bl_items]);
    // "সবাইকে পাঠান" = the suppliers on the app (order cards); off-app ones get their own SMS / WhatsApp / phone buttons
    const ready = groups.filter(([sid]) => sid !== 'none' && onApp(suppliers.find((s) => s.id === sid)));
    // every supplier in the shop's book (on the app or kept by hand) — not market stalls / other shops
    const choices = suppliers.filter((s) => s.kind !== 'shop');
    const sendOff = (sid, via) => (bl_sendOffApp(sid, via), groups.length === 1 && onBack());
    const sendAll = () => {
        // same rule as each supplier's own button: a lower price asked on a line → price talk, otherwise a plain order
        for (const [sid, items] of ready) items.some((it) => it.want != null) ? dl_send(sid) : bl_orderDirect(sid);
        onSent();
    };
    // ONE way to ask (owner 2026-11-23): the same list goes either to its supplier(s) below, or — when the shop doesn't
    // know who is cheapest / who has it — to every supplier in the area at once. Their offers come back to the same
    // "দরদাম" tab as the cards (no separate চাহিদা / অফার pages any more).
    const askAll = () => {
        st.sendSupplierRequest({ lines: bl_items.map((i) => ({ medicineId: i.medicineId, qty: i.qty, unit: i.unit })), visibility: 'zone', supplierIds: [], urgent: false, note: '' });
        bl_items.forEach((i) => bl_remove(i.id));
        onSent();
    };
    return (
        <div className="space-y-3">
            <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                <ArrowLeft className="h-4 w-4" /> {L('আরও যোগ করুন', 'Add more')}
            </button>
            {groups.map(([sid, items]) => {
                const sup = suppliers.find((s) => s.id === sid);
                const app = onApp(sup);
                const est = items.reduce((a, it) => a + it.qty * (it.want ?? priceOf(st, sup, medicineById(it.medicineId), it.unit) ?? 0), 0);
                const text = sup && !app ? smsText(st, items) : '';
                const phone = String(sup?.phone || '').replace(/\D/g, '');
                return (
                    <Card key={sid} className="space-y-2 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                                    {sup ? sup.name : L('সাপ্লায়ার বাছা হয়নি', 'No supplier picked')}
                                    {sup && !app && <Badge>{L('অ্যাপে নেই', 'Not on app')}</Badge>}
                                </div>
                                <VisitLine visit={nextVisitToShop(st, sid)} />
                            </div>
                            {sup && (
                                <span className="text-xs text-muted">
                                    {L(`${fmtNum(items.length)}টা ওষুধ`, `${fmtNum(items.length)} medicines`)} ·{' '}
                                    {app ? (
                                        <>
                                            {L('আনুমানিক', 'About')} <b className="text-ink">{taka(Math.round(est))}</b>
                                        </>
                                    ) : (
                                        L('দাম সাপ্লায়ার বলবেন', 'Supplier will tell the price')
                                    )}
                                </span>
                            )}
                        </div>
                        <ul className="divide-y divide-line">
                            {items.map((it) => (
                                <ReviewLine key={it.id} it={it} sup={sup} choices={choices} onChange={(p) => bl_update(it.id, p)} onRemove={() => bl_remove(it.id)} />
                            ))}
                        </ul>
                        {sup && app ? (
                            items.some((it) => it.want != null) ? (
                                <div className="space-y-1">
                                    <Button className="w-full" onClick={() => (dl_send(sid), ready.length === 1 && groups.length === 1 && onSent())}>
                                        <Send className="h-4 w-4" /> {L(`এই দামে চেয়ে পাঠান — ${sup.name}`, `Ask these prices — ${sup.name}`)}
                                    </Button>
                                    <p className="text-center text-xs text-muted">{L('সাপ্লায়ার রাজি হলে বা নতুন দাম বললে অর্ডারের লিস্টে দেখবেন', 'You will see the reply in the order list')}</p>
                                </div>
                            ) : (
                                <div className="space-y-1">
                                    <Button className="w-full" onClick={() => (bl_orderDirect(sid), groups.length === 1 && onSent())}>
                                        <Send className="h-4 w-4" /> {L(`অর্ডার দিন — ${sup.name}`, `Place order — ${sup.name}`)}
                                    </Button>
                                    {/* price talk is optional: a lower price is asked from the price tag on a line, or here for all */}
                                    <button
                                        type="button"
                                        onClick={() => (dl_send(sid), ready.length === 1 && groups.length === 1 && onSent())}
                                        className="min-h-10 w-full rounded-lg text-sm font-medium text-brand-700 hover:bg-brand-50"
                                    >
                                        {L('দাম কমাতে বলবেন? আগে দাম জেনে নিন', 'Want a lower price? Ask first')}
                                    </button>
                                </div>
                            )
                        ) : sup ? (
                            // not on the app: the same list goes by WhatsApp / SMS (no prices) — or it was said on the phone
                            <div className="space-y-2">
                                <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-700">“{text}”</p>
                                <div className="grid grid-cols-3 gap-2">
                                    <a
                                        href={`https://wa.me/88${phone.replace(/^88/, '')}?text=${encodeURIComponent(text)}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        onClick={() => sendOff(sid, 'whatsapp')}
                                        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-700"
                                    >
                                        WhatsApp
                                    </a>
                                    <a
                                        href={`sms:${phone}?body=${encodeURIComponent(text)}`}
                                        onClick={() => sendOff(sid, 'sms')}
                                        className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-brand-700 text-sm font-medium text-white hover:bg-brand-800"
                                    >
                                        SMS
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => sendOff(sid, 'phone')}
                                        className="inline-flex min-h-11 items-center justify-center rounded-xl text-sm font-medium ring-1 ring-line hover:bg-slate-50"
                                    >
                                        {L('ফোনে বলেছি', 'Told by phone')}
                                    </button>
                                </div>
                                <p className="text-xs text-muted">{L('মাল এলে “মাল কেনা”-য় এই লিস্ট এক চাপে ভরবে — তখন শুধু মেমোর দাম, ব্যাচ আর মেয়াদ লিখবেন।', 'When goods come, this list fills “Purchase” in one tap — then just enter the memo price, batch and expiry.')}</p>
                            </div>
                        ) : (
                            <p className="text-xs text-muted">
                                {L('প্রতিটা লাইনে “থেকে” বেছে দিন — না থাকলে', 'Pick “from” on each line — if there is none,')}{' '}
                                <Link to="/pharmacy/find-suppliers" className="font-medium text-brand-700">
                                    {L('সাপ্লায়ার খুঁজুন →', 'Find suppliers →')}
                                </Link>
                            </p>
                        )}
                    </Card>
                );
            })}
            {ready.length > 1 && (
                <>
                    <p className="text-xs text-muted">{L('আলাদা সাপ্লায়ারের লাইন আলাদা অর্ডারে যায় — একই অর্ডারে দুই সাপ্লায়ার মেশে না।', 'Lines of different suppliers go in separate orders — two suppliers never mix in one order.')}</p>
                    <div className="sticky bottom-20 z-20 lg:bottom-4">
                        <Button className="min-h-14 w-full text-base shadow-lg" onClick={sendAll}>
                            <Send className="h-4 w-4" /> {L(`সবাইকে অর্ডার দিন — ${fmtNum(ready.length)} জন সাপ্লায়ার`, `Order from all — ${fmtNum(ready.length)} suppliers`)}
                        </Button>
                    </div>
                </>
            )}
            {/* don't know who is cheapest / who has it → the whole list to every supplier in the area; offers come to "দরদাম" */}
            <p className="text-center text-xs text-muted">
                {L('কে কম দামে দেবে জানেন না?', 'Not sure who is cheapest?')}{' '}
                <button type="button" onClick={askAll} className="min-h-9 font-medium text-brand-700 hover:underline">
                    {L('এলাকার সব সাপ্লায়ারের কাছে দাম চান', 'Ask all suppliers in the area')}
                </button>
            </p>
        </div>
    );
}

/** Review line: qty, and a price tap — সাধারণ · গতবার · বাজারে কম · −২% · −৫% · নিজে ("এই দামে চাই"); supplier. */
function ReviewLine({ it, sup, choices, onChange, onRemove }) {
    const st = useStore();
    const { L } = st;
    const [open, setOpen] = useState(false);
    const med = st.medicineById(it.medicineId);
    const std = priceOf(st, sup, med, it.unit); // this shop's price (null when the supplier is not on the app)
    const pct = sup ? shopPctAt(st, sup.id, med) : 0;
    const last = it.supplierId ? lastRate(st, it.supplierId, it.medicineId, it.unit) : null;
    const gm = med?.globalId != null ? masterOf(st).find((m) => m.id === med.globalId) : null;
    const quotes = gm && it.unit === med.pack[0].unit ? quotesFor(st, gm).map((q) => q.effective) : [];
    const market = quotes.length ? Math.min(...quotes) : null;
    // prices people say aloud: whole taka for a box (৳৫০+), paisa only for a strip / piece (same as the MR's order book)
    const r = (n) => (n >= 50 ? Math.round(n) : Math.round(n * 100) / 100);
    const price = it.want ?? std;
    const givers = new Set(suppliersOf(st, med).map((x) => x.s.id));
    const supChoices = [...choices]
        .map((s) => ({ s, rate: priceOf(st, s, med, it.unit), last: lastRate(st, s.id, it.medicineId, it.unit), gives: givers.has(s.id) }))
        .sort((a, b) => b.gives - a.gives);
    const priced = supChoices.map((x) => ({ id: x.s.id, v: x.rate ?? x.last })).filter((x) => x.v != null);
    const cheapest = priced.length > 1 ? priced.reduce((a, b) => (b.v < a.v ? b : a)).id : null;
    const chip = (on) => cx('min-h-9 rounded-full px-3 text-xs ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50');
    const opts =
        std != null
            ? [
                  [L('সাধারণ', 'Standard'), null],
                  last != null && last !== std && [L(`গতবার ${taka(last)}`, `Last time ${taka(last)}`), last],
                  market != null && market < std && [L(`বাজারে কম ${taka(market)}`, `Market low ${taka(market)}`), market],
                  [L('−২%', '−2%'), r(std * 0.98)],
                  [L('−৫%', '−5%'), r(std * 0.95)],
              ].filter(Boolean)
            : [];
    return (
        <li className="space-y-2 py-2.5">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="font-medium">
                        {med?.brand} <span className="text-xs font-normal text-muted">{strengthOf(med)}</span>
                    </div>
                    <div className="text-xs text-muted">
                        {fmtQty(it.qty, it.unit)} {unitHint(med, it.qty, it.unit)}
                        {std != null && pct > 0 && <span className="text-emerald-700">{L(` · আপনার দাম (${digits(pct)}% ছাড়)`, ` · your price (${digits(pct)}% off)`)}</span>}
                    </div>
                </div>
                {price != null && <b className="shrink-0 tabular-nums">{taka(Math.round(it.qty * price))}</b>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <MiniStepper value={it.qty} onChange={(v) => (v <= 0 ? onRemove() : onChange({ qty: v }))} label={L(`${med?.brand} পরিমাণ`, `${med?.brand} quantity`)} />
                {std != null && (
                    <button
                        type="button"
                        onClick={() => setOpen((v) => !v)}
                        className={cx(
                            'inline-flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm ring-1',
                            it.want != null ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'ring-line hover:bg-slate-50',
                        )}
                    >
                        <Tag className="h-3.5 w-3.5" /> {taka(price)}/{unitName(it.unit)}
                        {it.want != null && <span className="text-[11px]">{L(' · চাইছি', ' · asking')}</span>}
                    </button>
                )}
                <Select
                    value={it.supplierId ?? ''}
                    onChange={(e) => onChange({ supplierId: e.target.value ? Number(e.target.value) : null, want: null })}
                    aria-label={L('সাপ্লায়ার', 'Supplier')}
                    className="h-10 w-auto min-w-0 flex-1 text-sm"
                >
                    <option value="">{L('সাপ্লায়ার বাছুন', 'Pick supplier')}</option>
                    {/* who gives this medicine first, each with its price for this unit — compare before changing
                        (owner 2026-11-28, ChatGPT "Square: A ৳৮০ · B ৳৮২"): app = today's rate, else what we paid last time */}
                    {supChoices.map(({ s, rate, last: was }) => (
                        <option key={s.id} value={s.id}>
                            {s.name}
                            {rate != null ? ` — ${taka(rate)}` : was != null ? L(` — গতবার ${taka(was)}`, ` — last ${taka(was)}`) : ''}
                            {s.id === cheapest ? L(' · সবচেয়ে কম', ' · lowest') : ''}
                            {onApp(s) ? '' : L(' (অ্যাপে নেই)', ' (not on app)')}
                        </option>
                    ))}
                </Select>
            </div>
            {/* the owner's own rule says this one is bought by hand — say why no supplier is set */}
            {it.supplierId == null && supplierRuleOf(st, med) === 'self' && <p className="text-xs text-muted">{L('আপনার নিয়ম: এটা নিজে কিনবেন (বাজার / দোকান থেকে) — চাইলে সাপ্লায়ার বাছুন', 'Your rule: you buy this yourself — pick a supplier if you want')}</p>}
            {open && std != null && (
                <div className="space-y-2 rounded-xl bg-slate-50 p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {opts.map(([l, v]) => (
                            <button key={l} type="button" className={chip((it.want ?? null) === v)} onClick={() => onChange({ want: v })}>
                                {l}
                            </button>
                        ))}
                        <Input
                            inputMode="decimal"
                            placeholder={L('নিজে ৳', 'Own ৳')}
                            value={it.want != null && !opts.some(([, v]) => v === it.want) ? it.want : ''}
                            onChange={(e) => onChange({ want: e.target.value === '' ? null : Number(e.target.value.replace(/[^\d.]/g, '')) })}
                            className="h-9 w-24 text-xs"
                            aria-label={L(`${med?.brand} চাওয়া দাম`, `${med?.brand} asked price`)}
                        />
                    </div>
                    <p className="text-xs text-muted">
                        {pct > 0 ? L(`আপনার দাম (${digits(pct)}% ছাড়)`, `Your price (${digits(pct)}% off)`) : L('সাধারণ দাম', 'Standard price')} {taka(std)}
                        {last != null ? L(` · গতবার ${taka(last)}`, ` · last time ${taka(last)}`) : ''}
                        {market != null ? L(` · বাজারে সবচেয়ে কম ${taka(market)}`, ` · lowest in market ${taka(market)}`) : ''} {L('— কম চাইলে সাপ্লায়ার রাজি হতে পারে, না-ও পারে।', '— if you ask lower, the supplier may or may not agree.')}
                    </p>
                </div>
            )}
        </li>
    );
}

/* ============================== add box ============================== */

/**
 * ONE box: a name filters the list below (tap a row to add); a whole list typed + Enter or spoken → added at once;
 * 📷 photo of the খাতা page (demo: reads the low-stock list).
 */
function AddBox({ q, setQ, onAdd }) {
    const st = useStore();
    const { L } = st;
    const sp = useSpeech();
    const addText = (text, source) => {
        const found = parseSpoken(text, st.medicines).filter((x) => x.medicineId);
        if (!found.length) return st.notify(L('কোনো ওষুধ চেনা যায়নি — নাম আর পরিমাণ বলুন, যেমন “নাপা ১০ বক্স”', 'No medicine recognised — say a name and quantity, like “Napa 10 box”'), 'info');
        onAdd(
            found.map((x) => ({ medicineId: x.medicineId, qty: x.qty || 1, unit: x.unit || x.med?.pack?.[0]?.unit, source })),
            source,
        );
        setQ('');
    };
    const enter = () => {
        if (!q.trim()) return;
        if (looksLikeList(q)) return addText(q, 'manual');
        const hits = searchMeds(st.medicines, q);
        if (hits[0]) (onAdd([{ medicineId: hits[0].id }], 'manual'), setQ(''));
    };
    // speech finished → read the whole sentence as a list
    useEffect(() => {
        if (!sp.listening && sp.text) {
            addText(sp.text, 'voice');
            sp.setText('');
        }
    }, [sp.listening]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <div>
            <div className="flex h-12 items-center gap-1 rounded-xl border border-line bg-white pl-3 pr-1">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                    className="no-ring h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), enter())}
                    placeholder={L('নাম লিখুন — বা পুরো লিস্ট: নাপা ১০ বক্স, সেকলো ৫ পাতা', 'Type a name — or a whole list: Napa 10 box, Seclo 5 strip')}
                    aria-label={L('অর্ডারের লিস্টে যোগ করুন', 'Add to order list')}
                />
                {q && (
                    <button type="button" onClick={() => setQ('')} aria-label={L('মুছুন', 'Clear')} className="grid h-10 w-10 place-items-center rounded-lg text-slate-400 hover:bg-slate-100">
                        <X className="h-4 w-4" />
                    </button>
                )}
                <button
                    type="button"
                    aria-label={sp.listening ? L('থামুন', 'Stop') : L('বলে যোগ করুন', 'Add by voice')}
                    onClick={() => (sp.listening ? sp.stop() : sp.supported ? sp.start() : st.notify(L('এই ব্রাউজারে মাইক চলে না — লিখে দিন', 'Mic does not work in this browser — please type'), 'info'))}
                    className={cx('grid h-10 w-10 place-items-center rounded-lg', sp.listening ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-100')}
                >
                    {sp.listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>
                <label aria-label={L('খাতার পাতার ছবি', 'Photo of the notebook page')} className="grid h-10 w-10 cursor-pointer place-items-center rounded-lg text-slate-600 hover:bg-slate-100">
                    <Camera className="h-5 w-5" />
                    <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                            e.target.value = '';
                            // stand-in for reading the photo: the shop's low-stock medicines (like a handwritten "কিনতে হবে" list)
                            const sug = buyNeed(st).slice(0, 4);
                            if (!sug.length) return st.notify(L('ছবিতে কিছু পড়া যায়নি', 'Could not read anything in the photo'), 'info');
                            onAdd(
                                sug.map((x) => ({ ...x, source: 'photo' })),
                                'photo',
                            );
                        }}
                    />
                </label>
            </div>
            {sp.listening && <p className="mt-1 rounded-lg bg-rose-50 px-3 py-1.5 text-sm text-rose-800">{L('শুনছি…', 'Listening…')} “{sp.text || 'নাপা দশ বক্স, সেকলো পাঁচ পাতা'}”</p>}
            {q.trim() && looksLikeList(q) && <p className="mt-1 text-xs text-muted">Enter {L('চাপুন — পুরো লিস্ট একসাথে যোগ হবে', 'to add the whole list at once')}</p>}
        </div>
    );
}
