// Orders & Goods Receive — pharmacy → supplier requests, offer comparison,
// purchase orders and the Goods Receive (GRN) sheet. Stock rises ONLY on receive.

import { OUR_OUTLET } from '../../mock/supplierSync';
import { supplierUser } from '../../mock/trade';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Send, Zap, Truck, PackageCheck, AlertTriangle, CheckCircle2, ClipboardList, Lock, Users, Globe2, XCircle, Inbox, EyeOff, Clock, Shuffle, Phone } from 'lucide-react';

/**
 * On the way: who is bringing it (the supplier picked the carrier at dispatch) with a call button, and what the
 * supplier sent less of ("কম পাঠানো: Napa ৩/৫") — the shop knows before the van arrives.
 */
function CarrierInfo({ p }) {
    const { L } = useStore();
    if (p.status !== 'dispatched' || (!p.deliveryBy && !p.shortNote)) return null;
    return (
        <div className="mt-2 space-y-1.5">
            {p.deliveryBy && (
                <div className="flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-violet-900">
                    <Truck className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{L('নিয়ে আসছেন', 'Brought by')} <b>{p.deliveryBy}</b></span>
                    {p.deliveryPhone && (
                        <a href={`tel:${p.deliveryPhone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-10 shrink-0 items-center gap-1 font-medium">
                            <Phone className="h-4 w-4" /> {p.deliveryPhone}
                        </a>
                    )}
                </div>
            )}
            {p.shortNote && <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{p.shortNote}{L(' — বিল শুধু যা এসেছে তার', ' — bill only for what came')}</div>}
        </div>
    );
}
import { useStore } from '../../mock/store';
import { shopOf } from '../../lib/shop';
import { EXTERNAL_REASONS, shortExpiryMonths } from '../../mock/slices/pharmacyStock';
import { moneyAccounts } from '../../mock/slices/finance';
import { drawerNow } from './money';
import { Badge, Button, Card, CheckRow, ChipTabs, EmptyState, Field, FormPopover, Input, Modal, PageHeader, Segmented, Select, Stat, StatusBadge, SubTabs, ChoiceMenu } from '../../ui/kit';
import { taka, fmtDate, fmtTime, fmtNum, fmtQty, unitName, daysFromNow, daysUntil, cx, digits, localDay } from '../../lib/format';
import { expectedOn, lateDays } from './orderRows';
import { etaText } from '../../mock/slices/supplierOps';
import { ShortExpiryBox } from './Purchase';
import { SwapIn, attnClass } from '../../ui/Motion';

const ALT_PREF = {
    exact: { label: 'শুধু এই ব্র্যান্ড', en: 'Exact brand' },
    same_company: { label: 'একই কোম্পানির বিকল্প চলবে', en: 'Same company' },
    generic: { label: 'একই জেনেরিক যেকোনো ব্র্যান্ড', en: 'Equivalent generic' },
};
/** Hours left before a "preferred first" request goes public (demo uses real clock). */
const hoursLeft = (r) => (r.escalate?.publicAfterHours ? r.escalate.publicAfterHours - (Date.now() - new Date(r.at).getTime()) / 36e5 : null);

const REQ_STATUS = {
    open: { bn: 'খোলা', en: 'Open', tone: 'blue' },
    offered: { bn: 'অফার এসেছে', en: 'Offered', tone: 'violet' },
    ordered: { bn: 'অর্ডার হয়েছে', en: 'Ordered', tone: 'brand' },
    completed: { bn: 'মাল এসেছে', en: 'Completed', tone: 'green' },
    closed: { bn: 'অন্যভাবে পেয়েছি', en: 'Fulfilled externally', tone: 'slate' },
};
const PO_STATUS = {
    ordered: { bn: 'অর্ডার দেওয়া', en: 'Ordered', tone: 'blue' },
    dispatched: { bn: 'পথে আছে', en: 'Dispatched', tone: 'amber' },
    received: { bn: 'মাল বুঝে নেওয়া', en: 'Received', tone: 'green' },
    cancelled: { bn: 'বাতিল', en: 'Cancelled', tone: 'slate' },
};
const VIS = {
    private: { label: 'একজন', full: 'একজন সাপ্লায়ার', en: 'One', fullEn: 'One supplier', icon: Lock },
    selected: { label: 'বাছাই করা', full: 'বাছাই করা সাপ্লায়ার', en: 'Selected', fullEn: 'Selected suppliers', icon: Users },
    zone: { label: 'এলাকার সবাই', full: 'এলাকার সব সাপ্লায়ার', en: 'Whole area', fullEn: 'All suppliers in the area', icon: Globe2 },
};

/** Editable list of { medicineId, unit, qty, rate? } lines. */
function LinesEditor({ lines, setLines, withRate, medicines }) {
    const { L } = useStore();
    const upd = (i, patch) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    return (
        <div className="space-y-2">
            {lines.map((l, i) => {
                const med = medicines.find((m) => m.id === Number(l.medicineId));
                return (
                    <div key={i} className="rounded-xl border border-line p-2.5">
                        <div className="flex gap-2">
                            <Select
                                value={l.medicineId}
                                onChange={(e) => {
                                    const m = medicines.find((x) => x.id === Number(e.target.value));
                                    upd(i, { medicineId: m.id, unit: m.pack[0].unit, rate: Math.round(m.cost * m.pack[0].base) });
                                }}
                            >
                                {medicines.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.brand} ({m.company})
                                    </option>
                                ))}
                            </Select>
                            <button className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-rose-600 hover:bg-rose-50" onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label={L('মুছুন', 'Remove')}>
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                        <div className={cx('mt-2 grid gap-2', withRate ? 'grid-cols-3' : 'grid-cols-2')}>
                            <Select value={l.unit} onChange={(e) => upd(i, { unit: e.target.value })} aria-label={L('একক', 'Unit')}>
                                {med.pack.map((p) => (
                                    <option key={p.unit} value={p.unit}>
                                        {unitName(p.unit)}
                                    </option>
                                ))}
                            </Select>
                            <Input inputMode="numeric" aria-label={L('পরিমাণ', 'Quantity')} value={l.qty} onChange={(e) => upd(i, { qty: parseInt(e.target.value || '0', 10) })} placeholder={L('পরিমাণ', 'Qty')} />
                            {withRate && <Input inputMode="decimal" aria-label={L('দর', 'Rate')} value={l.rate} onChange={(e) => upd(i, { rate: parseFloat(e.target.value) || 0 })} placeholder={L('দর', 'Rate')} />}
                        </div>
                    </div>
                );
            })}
            <Button
                variant="outline"
                onClick={() => {
                    const m = medicines[0];
                    setLines([...lines, { medicineId: m.id, unit: m.pack[0].unit, qty: 1, rate: Math.round(m.cost * m.pack[0].base) }]);
                }}
            >
                <Plus className="h-4 w-4" /> {L('আরেকটি ওষুধ', 'Add medicine')}
            </Button>
        </div>
    );
}

/**
 * Owner 2026-11-23: one order page. `embedded` = drawn inside কেনার লিস্ট ও অর্ডার (BuyList.jsx) as its অর্ডার /
 * মাল বুঝে নিন / সবার কাছে চাহিদা / অফার tabs — no own header or tab row there. `?new=po|req` opens a sheet
 * (the buttons at the top of that page).
 */
// `onlyId` = one order / one ask in the order list's drawer (owner 2026-11-24: অর্ডারের লিস্ট → দেখুন)
export default function PurchaseOrders({ embedded = false, market = false, onlyId = null }) {
    const myShop = shopOf(useStore()); // this shop's own name / phone (Settings → profile)
    const store = useStore();
    const { supplierRequests, purchaseOrders, suppliers, medicines, requests, sendSupplierRequest, acceptOffer, createPO, dispatchPO, receivePO, submitOffer, stk_fulfillExternally, stk_escalateRequest, stk_logShortExpiry, stk_recordPayment, po_moveToOther, notify, L } = store;
    const [params, setParams] = useSearchParams();
    const nav = useNavigate();
    const tab = onlyId ? 'po' : params.get('tab') || (embedded ? 'po' : 'requests');
    const setTab = (v) => setParams(v === 'requests' && !embedded ? {} : { tab: v });

    const myReqs = supplierRequests.filter((r) => r.pharmacyId === 'shifa');
    const myPOs = purchaseOrders.filter((p) => p.pharmacyId === 'shifa');
    const withOffers = myReqs.filter((r) => r.offers.length);
    const toReceive = myPOs.filter((p) => p.status === 'dispatched');

    const [newReq, setNewReq] = useState(false);
    const [newPO, setNewPO] = useState(false);
    // the page-top buttons ask for a sheet by ?new= — open it once, then drop the flag
    const wantNew = params.get('new');
    useEffect(() => {
        if (!wantNew) return;
        if (wantNew === 'po') setNewPO(true);
        if (wantNew === 'req') setNewReq(true);
        const q = new URLSearchParams(params);
        q.delete('new');
        setParams(q, { replace: true });
    }, [wantNew]); // eslint-disable-line react-hooks/exhaustive-deps
    // ?grn=PO-… (শর্ট লিস্ট "মাল বুঝে নিন") → the receive sheet of that order opens straight away
    const [grn, setGrn] = useState(() => myPOs.find((p) => p.id === params.get('grn') && p.status === 'dispatched') || null);
    const [poFilter, setPoFilter] = useState('all');

    const med = (id) => medicines.find((m) => m.id === id);
    const sup = (id) => suppliers.find((s) => s.id === id);
    const linesText = (lines) => lines.map((l) => `${med(l.medicineId)?.brand} × ${fmtQty(l.qty, l.unit)}`).join(', ');

    const tabs = [
        { value: 'requests', label: L('চাহিদা পাঠানো', 'Requests'), count: fmtNum(myReqs.filter((r) => ['open', 'offered'].includes(r.status)).length) },
        { value: 'offers', label: L('অফার তুলনা', 'Offers'), count: fmtNum(withOffers.filter((r) => r.status === 'offered').length) },
        { value: 'po', label: L('অর্ডার', 'Purchase Orders'), count: fmtNum(myPOs.filter((p) => p.status !== 'received').length) },
        { value: 'receive', label: L('মাল বুঝে নিন', 'Goods Receive'), count: fmtNum(toReceive.length) },
    ];

    // inside "দরদাম": the lists asked of every supplier, each with its offers right under it (one card = ask + answers)
    if (embedded && (market || (onlyId && myReqs.some((r) => r.id === onlyId)))) return marketList();

    if (embedded)
        return (
            <div>
                {tab === 'po' && !onlyId && <MrOrders />}
                {body()}
            </div>
        );

    return (
        <div>
            <PageHeader
                title={L('অর্ডার ও মাল বুঝে নেওয়া', 'Orders and receiving goods')}
                en="Orders & Goods Receive"
                subtitle={L('চাহিদা → অফার → অর্ডার → মাল পাঠানো → মাল বুঝে নেওয়া। স্টক বাড়বে শুধু মাল বুঝে নিয়ে নিশ্চিত করলে।', 'Request → offer → order → dispatch → receive goods. Stock goes up only after you receive and confirm.')}
                actions={
                    <Button variant="outline" onClick={() => setNewPO(true)}>
                        <ClipboardList className="h-4 w-4" /> {L('সরাসরি অর্ডার', 'Direct order')}
                    </Button>
                }
                primary={{ label: L('নতুন চাহিদা', 'New request'), icon: Send, onClick: () => setNewReq(true) }}
            />
            <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('খোলা চাহিদা', 'Open requests')} value={fmtNum(myReqs.filter((r) => ['open', 'offered'].includes(r.status)).length)} />
                <Stat label={L('নতুন অফার', 'New offers')} value={fmtNum(withOffers.reduce((a, r) => a + r.offers.filter((o) => o.status === 'open').length, 0))} tone="brand" />
                <Stat label={L('পথে আছে', 'On the way')} value={fmtNum(toReceive.length)} tone="amber" />
                <Stat label={L('অপেক্ষায় কাস্টমার', 'Customers waiting')} value={fmtNum(requests.filter((r) => ['requested', 'planned', 'ordered'].includes(r.status)).length)} hint={L('ওষুধের চাহিদা থেকে', 'From medicine requests')} />
            </div>
            <MrOrders />
            <ChipTabs items={tabs} value={tab} onChange={setTab} max={4} aria-label={L('অর্ডারের ধাপ', 'Order steps')} />
            {body()}
        </div>
    );

    /** The offers on one ask, cheapest first; "নিন → অর্ডার" makes the PO. */
    function offerRows(r) {
        const best = Math.min(...r.offers.map((o) => o.rate));
        const canAccept = r.status === 'offered' || r.status === 'open';
        return (
            <div className="space-y-2">
                {[...r.offers]
                    .sort((a, b) => a.rate - b.rate)
                    .map((o) => (
                        <div key={o.id} className={cx('flex flex-wrap items-center gap-3 rounded-xl border p-3', o.rate === best ? 'border-emerald-300 bg-emerald-50/50' : 'border-line')}>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 font-medium">
                                    {sup(o.supplierId)?.name}
                                    {o.rate === best && r.offers.length > 1 && <Badge tone="green">{L('সবচেয়ে কম', 'Lowest')}</Badge>}
                                </div>
                                <div className="text-xs text-muted">
                                    {L('কবে দেবে:', 'Delivery:')} {o.eta} {o.note && `· ${o.note}`}
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="font-semibold tabular-nums">{taka(o.rate)}</div>
                                <div className="text-[11px] text-muted">{L('প্রতি', 'per')} {unitName(o.unit)}</div>
                            </div>
                            {o.status === 'accepted' ? (
                                <Badge tone="green">
                                    <CheckCircle2 className="h-3 w-3" /> {L('নেওয়া হয়েছে', 'Taken')}
                                </Badge>
                            ) : canAccept && o.status === 'open' ? (
                                <Button
                                    variant={o.rate === best ? 'primary' : 'outline'}
                                    onClick={() => {
                                        acceptOffer(r.id, o.id);
                                        if (r.hideIdentity) notify(L(`${sup(o.supplierId)?.name} এখন ${myShop.name}-এর নাম ও ঠিকানা দেখতে পাচ্ছে`, `${sup(o.supplierId)?.name} can now see the name and address of ${myShop.name}`), 'info');
                                    }}
                                >
                                    {L('নিন → অর্ডার', 'Take → order')}
                                </Button>
                            ) : (
                                <StatusBadge status="closed" />
                            )}
                        </div>
                    ))}
            </div>
        );
    }

    /** "সবার কাছে চাওয়া দাম" inside দরদাম: only the asks still waiting / with offers to take. */
    function marketList() {
        const open = myReqs.filter((r) => (onlyId ? r.id === onlyId : ['open', 'offered'].includes(r.status)));
        if (!open.length) return null;
        return (
            <section className="space-y-2">
                {!onlyId && <h3 className="pt-1 text-sm font-semibold">{L('সবার কাছে চাওয়া দাম', 'Prices asked from all')}</h3>}
                {open.map((r) => (
                    <Card key={r.id} className="space-y-2 p-3.5">
                        <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium">{linesText(r.lines)}</div>
                                <div className="text-xs text-muted">
                                    {fmtDate(r.at)} {fmtTime(r.at)} · {L('এলাকার সব সাপ্লায়ার', 'All suppliers in the area')}
                                </div>
                            </div>
                            <StatusBadge status={REQ_STATUS[r.status] ? r.status : 'open'} map={REQ_STATUS} />
                        </div>
                        {r.offers.length ? offerRows(r) : <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted">{L('অফারের অপেক্ষা — সাপ্লায়াররা দাম জানালে এখানে আসবে, সবচেয়ে কমটা উপরে।', 'Waiting for offers — they come here when suppliers send prices, lowest on top.')}</p>}
                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="ghost"
                                onClick={() => {
                                    const sid = [1, 2, 3][r.offers.length % 3];
                                    const l = r.lines[0];
                                    const m = med(l.medicineId);
                                    const base = m.pack.find((p) => p.unit === l.unit)?.base || 1;
                                    submitOffer(r.id, { supplierId: sid, rate: Math.round(m.cost * base * (0.95 + Math.random() * 0.08)), unit: l.unit, eta: 'আগামীকাল দুপুর', note: 'ডেমো অফার' });
                                }}
                            >
                                {L('সাপ্লায়ারের অফার (ডেমো)', 'Supplier offer (demo)')}
                            </Button>
                            <ExternalPopover onSave={(reason) => stk_fulfillExternally(r.id, reason)} />
                        </div>
                    </Card>
                ))}
            </section>
        );
    }

    // the step lists + their sheets — the same on this page and inside the one order page
    function body() {
        return (
        <>
            <SwapIn k={tab}>
            {tab === 'requests' &&
                (myReqs.length ? (
                    <div className="grid gap-2 md:grid-cols-2">
                        {myReqs.map((r) => {
                            const V = VIS[r.visibility] || VIS.zone;
                            return (
                                <Card key={r.id} className="p-3.5">
                                    <div className="flex items-start gap-2">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5 font-semibold">
                                                {r.id}
                                                {r.urgent && (
                                                    <Badge tone="red">
                                                        <Zap className="h-3 w-3" /> {L('জরুরি', 'Urgent')}
                                                    </Badge>
                                                )}
                                            </div>
                                            <div className="text-xs text-muted">
                                                {fmtDate(r.at)} {fmtTime(r.at)} · <V.icon className="inline h-3 w-3" /> {L(V.full, V.fullEn)}
                                                {r.supplierIds?.length ? ` (${r.supplierIds.map((id) => sup(id)?.name.split(' ')[0]).join(', ')})` : ''}
                                            </div>
                                        </div>
                                        <StatusBadge status={REQ_STATUS[r.status] ? r.status : 'open'} map={REQ_STATUS} />
                                    </div>
                                    <div className="mt-2 text-sm">{linesText(r.lines)}</div>
                                    <RequestOptionBadges r={r} />
                                    {r.escalate?.publicAfterHours && !r.escalate.done && r.visibility !== 'zone' && ['open', 'offered'].includes(r.status) && (
                                        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-sky-50 p-2 text-xs text-sky-900">
                                            <Clock className="h-3.5 w-3.5" />
                                            {hoursLeft(r) > 0 ? L(`আগে পছন্দের সাপ্লায়ার — ${fmtNum(Math.ceil(hoursLeft(r)))} ঘণ্টা পর এলাকার সবাই দেখবে`, `Preferred supplier first — the whole area sees it in ${fmtNum(Math.ceil(hoursLeft(r)))} hours`) : L('সময় শেষ — এখন সবাইকে দেখানো যায়', 'Time is up — can show everyone now')}
                                            <Button variant="outline" className="ml-auto" onClick={() => stk_escalateRequest(r.id)}>
                                                <Globe2 className="h-3.5 w-3.5" /> {L('এখনই সবাইকে দেখান', 'Show everyone now')}
                                            </Button>
                                        </div>
                                    )}
                                    {r.closedReason && <div className="mt-1 text-xs text-muted">{L('কারণ:', 'Reason:')} {r.closedReason}</div>}
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        {r.offers.length > 0 && (
                                            <Button variant="outline" onClick={() => setTab('offers')}>
                                                {L(`${fmtNum(r.offers.length)}টি অফার দেখুন`, `See ${fmtNum(r.offers.length)} offers`)}
                                            </Button>
                                        )}
                                        {['open', 'offered'].includes(r.status) && (
                                            <>
                                                <Button
                                                    variant="ghost"
                                                    onClick={() => {
                                                        const sid = r.supplierIds?.[0] || [1, 2, 3][r.offers.length % 3];
                                                        const l = r.lines[0];
                                                        const m = med(l.medicineId);
                                                        const base = m.pack.find((p) => p.unit === l.unit)?.base || 1;
                                                        submitOffer(r.id, { supplierId: sid, rate: Math.round(m.cost * base * (0.95 + Math.random() * 0.08)), unit: l.unit, eta: 'আগামীকাল দুপুর', note: 'ডেমো অফার' });
                                                    }}
                                                >
                                                    {L('সাপ্লায়ারের অফার (ডেমো)', 'Supplier offer (demo)')}
                                                </Button>
                                                <ExternalPopover onSave={(reason) => stk_fulfillExternally(r.id, reason)} />
                                            </>
                                        )}
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState icon={Send} title={L('এখনো কোনো চাহিদা পাঠাননি', 'No requests sent yet')} text={L('যে ওষুধ লাগবে লিখে সাপ্লায়ারদের পাঠান — তারা দাম আর কবে দেবে জানিয়ে অফার দেবে।', 'Write the medicines you need and send to suppliers — they will offer a price and delivery time.')} actionLabel={L('নতুন চাহিদা', 'New request')} onAction={() => setNewReq(true)} />
                ))}

            {tab === 'offers' &&
                (withOffers.length ? (
                    <div className="space-y-3">
                        {withOffers.map((r) => {
                            const best = Math.min(...r.offers.map((o) => o.rate));
                            const canAccept = r.status === 'offered' || r.status === 'open';
                            return (
                                <Card key={r.id} className="p-3.5">
                                    <div className="mb-2 flex items-center justify-between gap-2">
                                        <div>
                                            <div className="font-semibold">{r.id}</div>
                                            <div className="text-xs text-muted">{linesText(r.lines)}</div>
                                            {r.hideIdentity && (
                                                <div className="mt-0.5 text-[11px] text-violet-700">
                                                    <EyeOff className="inline h-3 w-3" /> {L('সাপ্লায়াররা আপনার নাম দেখছে না — অফার নিলে দেখতে পাবে', 'Suppliers cannot see your name — they will once you take an offer')}
                                                </div>
                                            )}
                                        </div>
                                        <StatusBadge status={REQ_STATUS[r.status] ? r.status : 'open'} map={REQ_STATUS} />
                                    </div>
                                    {offerRows(r)}
                                </Card>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState icon={Inbox} tone="slate" title={L('এখনো কোনো অফার নেই', 'No offers yet')} text={L('চাহিদা পাঠালে সাপ্লায়াররা দাম আর কবে দেবে জানিয়ে অফার দেবে — এখানে পাশাপাশি তুলনা করবেন।', 'When you send a request, suppliers offer a price and delivery time — compare them side by side here.')} />
                ))}

            {tab === 'po' && (
                <>
                    {/* inside the one order page the page tabs are already underlined → the status is one small filter there */}
                    {onlyId ? null : embedded ? (
                        <div className="mb-3">
                            <ChoiceMenu label={L('অবস্থা', 'Status')} value={poFilter} onChange={setPoFilter} options={[{ value: 'all', label: L('সব', 'All') }, ...Object.entries(PO_STATUS).map(([k, v]) => ({ value: k, label: L(v.bn, v.en), count: myPOs.filter((p) => p.status === k).length }))]} />
                        </div>
                    ) : (
                        <SubTabs
                            aria-label={L('অর্ডারের অবস্থা', 'Order status')}
                            value={poFilter}
                            onChange={setPoFilter}
                            items={[{ value: 'all', label: L('সব', 'All') }, ...Object.entries(PO_STATUS).map(([k, v]) => ({ value: k, label: L(v.bn, v.en) }))]}
                        />
                    )}
                    <SwapIn k={poFilter}>
                    {!onlyId && !myPOs.some((p) => poFilter === 'all' || p.status === poFilter) && (
                        <EmptyState icon={ClipboardList} tone="slate" compact title={L('এখানে কোনো অর্ডার নেই', 'No orders here')} text={L('অফার নিলে বা সরাসরি অর্ডার দিলে এখানে দেখাবে।', 'Shows here when you take an offer or place a direct order.')} />
                    )}
                    <div className={cx('grid gap-2', !onlyId && 'md:grid-cols-2')}>
                        {myPOs
                            .filter((p) => (onlyId ? p.id === onlyId : poFilter === 'all' || p.status === poFilter))
                            .map((p) => {
                                const total = p.lines.reduce((a, l) => a + l.qty * (l.rate || 0), 0);
                                return (
                                    <Card key={p.id} className="p-3.5">
                                        <div className="flex items-start gap-2">
                                            <div className="min-w-0 flex-1">
                                                <div className="font-semibold">{p.id}</div>
                                                <div className="text-xs text-muted">
                                                    {sup(p.supplierId)?.name} · {fmtDate(p.at)}
                                                    {p.fromRequest && L(` · চাহিদা ${p.fromRequest} থেকে`, ` · from request ${p.fromRequest}`)}
                                                </div>
                                                {p.backorderOf && <div className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">{L(`বাকি মাল — ${p.backorderOf}-এ কম এসেছিল`, `Rest of goods — came short on ${p.backorderOf}`)}</div>}
                                                {p.backorderId && <div className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900 ring-1 ring-amber-200">{L(`কম এসেছে — বাকিটা ${p.backorderId}-এ খোলা`, `Came short — rest is open on ${p.backorderId}`)}</div>}
                                                {/* কবে আসবে / আসেনি — so the shop never has to remember to chase it */}
                                                {expectedOn(store, p) && !lateDays(store, p) && <div className="mt-1 text-xs text-muted">{L(`আসার কথা ${expectedOn(store, p) === localDay() ? 'আজ' : fmtDate(expectedOn(store, p))}`, `Due ${expectedOn(store, p) === localDay() ? 'today' : fmtDate(expectedOn(store, p))}`)}</div>}
                                                {lateDays(store, p) > 0 && (
                                                    <div className="mt-1 flex flex-wrap items-center gap-x-3 rounded-xl bg-amber-50 px-3 py-1.5 text-sm text-amber-900 ring-1 ring-amber-200">
                                                        <span>{L(`আসার কথা ছিল ${fmtDate(expectedOn(store, p))} — ${digits(lateDays(store, p))} দিন দেরি`, `Was due ${fmtDate(expectedOn(store, p))} — ${lateDays(store, p)} day(s) late`)}</span>
                                                        {sup(p.supplierId)?.phone && <a href={`tel:${sup(p.supplierId).phone}`} className="inline-flex min-h-10 items-center font-semibold text-brand-700 underline">{L('কল দিন', 'Call')}</a>}
                                                        <button type="button" className="min-h-10 font-semibold text-brand-700 underline" onClick={() => (po_moveToOther(p.id), nav('/pharmacy/buy-list/new?step=review'))}>{L('অন্য সাপ্লায়ার থেকে আনুন', 'Get it from another supplier')}</button>
                                                    </div>
                                                )}
                                            </div>
                                            <StatusBadge status={p.status} map={PO_STATUS} />
                                        </div>
                                        <div className="mt-2 text-sm">{linesText(p.lines)}</div>
                                        <CarrierInfo p={p} />
                                        {p.offApp ? (
                                            <div className="mt-1 text-xs text-muted">{L(`${{ whatsapp: 'WhatsApp-এ', sms: 'SMS-এ', phone: 'ফোনে' }[p.sentVia] || ''} পাঠানো · সাপ্লায়ার অ্যাপে নেই — দাম মেমোতে আসবে`, `Sent ${{ whatsapp: 'by WhatsApp', sms: 'by SMS', phone: 'by phone' }[p.sentVia] || ''} · supplier not on the app — prices come on the memo`)}</div>
                                        ) : (
                                            <div className="mt-1 text-sm font-semibold tabular-nums">{taka(total)}</div>
                                        )}
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            {/* off-app supplier: no dispatch on the app — the goods come with a memo → মাল কেনা, prefilled */}
                                            {p.status === 'ordered' && p.offApp && (
                                                <Button onClick={() => nav(`/pharmacy/purchase?po=${p.id}`)}>
                                                    <PackageCheck className="h-4 w-4" /> {L('মাল এসেছে — কেনা তুলুন', 'Goods came — enter purchase')}
                                                </Button>
                                            )}
                                            {p.status === 'ordered' && !p.offApp && (
                                                <Button
                                                    variant="outline"
                                                    onClick={() =>
                                                        dispatchPO(
                                                            p.id,
                                                            p.lines.map((l, i) => ({ ...l, batch: l.batch || `${med(l.medicineId).brand.slice(0, 2).toUpperCase()}25${10 + i}`, expiry: l.expiry || daysFromNow(i === 1 ? 120 : 540) })), // 2nd line short-expiry for the demo
                                                        )
                                                    }
                                                >
                                                    <Truck className="h-4 w-4" /> {L('সাপ্লায়ার পাঠিয়েছে (ডেমো)', 'Supplier dispatched (demo)')}
                                                </Button>
                                            )}
                                            {/* "পরে দেব" often never comes — one small link moves the rest to another supplier (via the buy list) */}
                                            {/* the supplier said "দিতে পারব না" — its reason + the same one tap to take it elsewhere */}
                                            {p.status === 'cancelled' && p.cancelledBy === 'supplier' && (
                                                <div className="w-full rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
                                                    {L('সাপ্লায়ার দিতে পারবেন না', 'Supplier cannot supply')}
                                                    {p.cancelReason ? ` — ${p.cancelReason}` : ''}
                                                    {!p.movedToList && (
                                                        <button type="button" className="ml-2 min-h-10 font-semibold text-brand-700 underline" onClick={() => (po_moveToOther(p.id), nav('/pharmacy/buy-list/new?step=review'))}>
                                                            {L('অন্য সাপ্লায়ার থেকে আনুন', 'Get it from another supplier')}
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                            {p.status === 'ordered' && p.backorderOf && (
                                                <button type="button" className="min-h-10 self-center text-sm font-medium text-brand-700 underline" onClick={() => (po_moveToOther(p.id), nav('/pharmacy/buy-list/new?step=review'))}>
                                                    {L('অন্য সাপ্লায়ার থেকে আনুন', 'Get it from another supplier')}
                                                </button>
                                            )}
                                            {p.status === 'dispatched' && (
                                                <Button onClick={() => setGrn(p)}>
                                                    <PackageCheck className="h-4 w-4" /> {L('মাল বুঝে নিন', 'Receive goods')}
                                                </Button>
                                            )}
                                            {p.status === 'received' && <span className="self-center text-xs text-muted">{L('বুঝে নেওয়া', 'Received')} {p.receivedAt ? fmtDate(p.receivedAt) : ''}{L(' · হিসাব খাতায় উঠেছে', ' · added to the ledger')}</span>}
                                            <Button variant="ghost" onClick={() => notify(L('অর্ডারের PDF / WhatsApp-এ সাপ্লায়ারকে শেয়ার হবে (আসল অ্যাপে)', 'Order PDF / WhatsApp share to the supplier (in the real app)'), 'info')}>
                                                {L('শেয়ার', 'Share')}
                                            </Button>
                                        </div>
                                    </Card>
                                );
                            })}
                    </div>
                    </SwapIn>
                </>
            )}

            {tab === 'receive' &&
                (toReceive.length ? (
                    <div className="grid gap-2 md:grid-cols-2">
                        {toReceive.map((p) => (
                            <Card key={p.id} className="border-amber-200 p-3.5">
                                <div className="flex items-center justify-between gap-2">
                                    <div>
                                        <div className="font-semibold">{p.id}</div>
                                        <div className="text-xs text-muted">
                                            {sup(p.supplierId)?.name} · {L('পাঠিয়েছে', 'sent')} {p.dispatchedAt ? `${fmtDate(p.dispatchedAt)} ${fmtTime(p.dispatchedAt)}` : ''}
                                        </div>
                                    </div>
                                    <Badge tone="amber">{L('পথে', 'On the way')}</Badge>
                                </div>
                                <div className="mt-2 text-sm">{linesText(p.lines)}</div>
                                <CarrierInfo p={p} />
                                <Button className={cx('mt-3 w-full', attnClass(toReceive.length === 1))} onClick={() => setGrn(p)}>
                                    <PackageCheck className="h-4 w-4" /> {L('মাল বুঝে নিন', 'Receive goods')}
                                </Button>
                            </Card>
                        ))}
                    </div>
                ) : (
                    <EmptyState
                        icon={PackageCheck}
                        tone="slate"
                        title={L('পথে কোনো মাল নেই', 'No goods on the way')}
                        text={L('সাপ্লায়ার মাল পাঠালে এখানে আসবে। লোকাল সাপ্লায়ারের মাল হলে সরাসরি “নতুন কেনা” করুন।', 'Shows here when a supplier dispatches. For a local supplier, use “New purchase” directly.')}
                        action={
                            <Link to="/pharmacy/purchase" className="inline-flex h-11 items-center rounded-xl border border-line bg-white px-4 text-sm font-medium hover:bg-slate-50">
                                {L('নতুন কেনা', 'New purchase')}
                            </Link>
                        }
                    />
                ))}
            </SwapIn>

            {newReq && <RequestSheet onClose={() => setNewReq(false)} medicines={medicines} suppliers={suppliers} onSend={(r) => (sendSupplierRequest(r), setNewReq(false), setTab('requests'))} />}
            {newPO && <POSheet onClose={() => setNewPO(false)} medicines={medicines} suppliers={suppliers} onCreate={(po) => (createPO(po), setNewPO(false), setTab('po'))} />}
            {grn && (
                <GrnSheet
                    po={grn}
                    med={med}
                    supplier={sup(grn.supplierId)}
                    onClose={() => setGrn(null)}
                    onConfirm={(accepted, issues, sx, extra, pay) => {
                        if (!receivePO(grn.id, accepted, extra)) return;
                        // paid on delivery: the same payment the supplier page records (lowers the due; connected supplier sees it).
                        // Owner's own pocket = owner money in to cash, then out to the supplier — the drawer count stays right.
                        if (pay) {
                            const pocket = pay.via === 'owner';
                            if (pocket) store.fin_ownerEntry({ type: 'capital', account: 'cash', amount: pay.amount, note: `সাপ্লায়ারকে মালিক নিজের পকেট থেকে দিলেন — ${grn.id}`, silent: true });
                            stk_recordPayment({ dir: 'out', partyType: 'supplier', partyId: grn.supplierId, amount: pay.amount, method: pocket ? 'cash' : pay.via, ref: grn.id, note: 'মাল বুঝে নেওয়ার সময় দিলেন', pocket });
                        }
                        if (sx?.length) stk_logShortExpiry({ source: 'grn', ref: grn.id, rows: sx });
                        if (issues) notify(L(`${fmtNum(issues)}টা ওষুধ কম / নষ্ট — ওটুকুর বিল হয়নি, সাপ্লায়ার আবার পাঠাবেন (অর্ডার নিজে খোলা আছে)। নষ্ট মাল MR-কে ফেরত দিন।`, `${fmtNum(issues)} medicines short / damaged — not billed, the supplier will send again (the order stays open). Return damaged goods to the MR.`), 'info');
                        setGrn(null);
                    }}
                />
            )}
        </>
        );
    }
}

/**
 * The supplier's MR took an order at our counter → it waits here for one tap. No paper order slip, and the
 * owner sees exactly what was promised (qty + rate) before goods are sent.
 */
export function MrOrders({ supplierId } = {}) {
    const { purchaseOrders, suppliers, medicines, pc_answerMrOrder, sup_cutoff, L } = useStore();
    // Same card whether the order came from a company on the app or from an MR's field book (supplier not on the app).
    const list = purchaseOrders.filter((p) => p.pharmacyId === 'shifa' && p.status === 'proposed' && (supplierId == null || p.supplierId === supplierId));
    if (!list.length) return null;
    const med = (id) => medicines.find((m) => m.id === id);
    return (
        <div className="mb-4 space-y-2">
            {list.map((p) => {
                const total = p.lines.reduce((a, l) => a + l.qty * (l.rate || 0), 0);
                return (
                    <Card key={p.id} className="border-amber-200 bg-amber-50/60 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                                <div className="font-semibold">{suppliers.find((x) => x.id === p.supplierId)?.name} — {p.takenBy}{L(' অর্ডার নিয়েছেন', ' took the order')}</div>
                                <div className="text-xs text-muted">{p.id} · {L('ঠিক থাকলে নিশ্চিত করুন', 'Confirm if correct')}{sup_cutoff && p.supplierId === 1 ? L(` — এখন নিশ্চিত করলে ${etaText(sup_cutoff)} পৌঁছাবে`, ` — confirm now and it arrives ${etaText(sup_cutoff)}`) : L(', তারপর মাল পাঠাবে', ', then goods are sent')}</div>
                            </div>
                            <b className="tabular-nums">{taka(total)}</b>
                        </div>
                        <ul className="mt-2 space-y-0.5 text-sm">
                            {p.lines.map((l) => (
                                <li key={l.medicineId} className="flex justify-between gap-2">
                                    <span>{med(l.medicineId)?.brand} × {fmtQty(l.qty, l.unit)}</span>
                                    <span className="tabular-nums text-muted">@ {taka(l.rate)}</span>
                                </li>
                            ))}
                        </ul>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button variant="outline" onClick={() => pc_answerMrOrder(p.id, false)}>{L('বাতিল', 'Reject')}</Button>
                            <Button onClick={() => pc_answerMrOrder(p.id, true)}>{L('ঠিক আছে', 'OK')}</Button>
                        </div>
                    </Card>
                );
            })}
        </div>
    );
}

function RequestSheet({ onClose, onSend, medicines, suppliers }) {
    const { L } = useStore();
    const [lines, setLines] = useState([{ medicineId: 8, unit: 'Box', qty: 2 }]);
    const [visibility, setVisibility] = useState('selected');
    const [picked, setPicked] = useState([1]);
    const [single, setSingle] = useState(1);
    const [urgent, setUrgent] = useState(false);
    const [note, setNote] = useState('');
    const [altPref, setAltPref] = useState('exact');
    const [hideIdentity, setHideIdentity] = useState(false);
    const [escalateOn, setEscalateOn] = useState(true);
    const [afterHours, setAfterHours] = useState(2);
    const connected = suppliers;
    const supplierIds = visibility === 'private' ? [Number(single)] : visibility === 'selected' ? picked : [];
    const ok = lines.length && lines.every((l) => l.qty > 0) && (visibility === 'zone' || supplierIds.length);
    const options = { altPref, hideIdentity, escalate: visibility !== 'zone' && escalateOn ? { preferredFirst: true, publicAfterHours: afterHours } : null };

    return (
        // multi-part request sent to suppliers → Modal (must finish; outside click doesn't lose it)
        <Modal
            open
            onClose={onClose}
            title={L('সাপ্লায়ারকে চাহিদা পাঠান', 'Send request to suppliers')}
            wide
            dirty={!!note.trim()}
            footer={
                <Button size="lg" className="w-full" disabled={!ok} onClick={() => onSend({ lines: lines.map(({ rate, ...l }) => l), visibility, supplierIds, urgent, note, ...options })}>
                    <Send className="h-4 w-4" /> {L('চাহিদা পাঠান', 'Send request')}
                </Button>
            }
        >
            <div className="space-y-4">
                <LinesEditor lines={lines} setLines={setLines} medicines={medicines} />
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কারা দেখবে', 'Who sees it')}</div>
                    <Segmented value={visibility} onChange={setVisibility} options={Object.entries(VIS).map(([k, v]) => ({ value: k, label: L(v.label, v.en) }))} />
                    <p className="mt-1 text-xs text-muted">
                        {visibility === 'private' ? L('শুধু একজন সাপ্লায়ার দেখবে।', 'Only one supplier sees it.') : visibility === 'selected' ? L('যাদের বেছে নেবেন শুধু তারাই অফার দিতে পারবে।', 'Only the ones you pick can offer.') : L('আপনার এলাকার (মিরপুর) অ্যাপে যুক্ত সব সাপ্লায়ার দেখবে — দাম তুলনা সহজ।', 'All suppliers on the app in your area (Mirpur) see it — easy to compare prices.')}
                    </p>
                </div>
                {visibility === 'private' && (
                    <Field label={L('সাপ্লায়ার', 'Supplier')}>
                        <Select value={single} onChange={(e) => setSingle(e.target.value)}>
                            {suppliers.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                )}
                {visibility === 'selected' && (
                    <div className="space-y-1.5">
                        {connected.map((s) => (
                            <CheckRow
                                key={s.id}
                                className="border border-line"
                                checked={picked.includes(s.id)}
                                onChange={() => setPicked(picked.includes(s.id) ? picked.filter((x) => x !== s.id) : [...picked, s.id])}
                                label={<span className="text-sm">{s.name}</span>}
                                right={<span className="text-xs text-muted">{s.status === 'connected' ? L('অ্যাপে', 'On app') : L('SMS-এ', 'By SMS')}</span>}
                            />
                        ))}
                    </div>
                )}
                {visibility !== 'zone' && (
                    <div className="rounded-xl border border-line p-1">
                        <CheckRow
                            checked={escalateOn}
                            onChange={setEscalateOn}
                            label={
                                <span className="flex items-center gap-2 text-sm font-medium">
                                    <Clock className="h-4 w-4 text-sky-600" /> {L('আগে পছন্দের সাপ্লায়ার, পরে সবাই', 'Preferred supplier first, then everyone')}
                                </span>
                            }
                        />
                        {escalateOn && (
                            <div className="mb-1 flex flex-wrap items-center gap-2 px-3 text-xs text-muted">
                                {L('সাড়া না দিলে', 'If no reply')}
                                <Select className="w-32 text-sm" value={afterHours} onChange={(e) => setAfterHours(Number(e.target.value))}>
                                    {[1, 2, 4, 8, 24].map((h) => (
                                        <option key={h} value={h}>
                                            {L(`${fmtNum(h)} ঘণ্টা পর`, `after ${fmtNum(h)} hours`)}
                                        </option>
                                    ))}
                                </Select>
                                {L('এলাকার সব সাপ্লায়ার দেখবে', 'all suppliers in the area see it')}
                            </div>
                        )}
                    </div>
                )}
                <div>
                    <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
                        <Shuffle className="h-4 w-4" /> {L('বিকল্প চলবে?', 'Substitute OK?')}
                    </div>
                    <div className="space-y-1.5">
                        {Object.entries(ALT_PREF).map(([k, v]) => (
                            <CheckRow
                                key={k}
                                radio
                                name="alt"
                                value={k}
                                className={cx('border', altPref === k ? 'border-brand-500' : 'border-line')}
                                checked={altPref === k}
                                onChange={() => setAltPref(k)}
                                label={
                                    <span className="text-sm">
                                        {v.label} <span className="text-xs text-muted">({v.en})</span>
                                    </span>
                                }
                            />
                        ))}
                    </div>
                </div>
                <CheckRow
                    className="bg-violet-50 ring-1 ring-violet-200"
                    checked={hideIdentity}
                    onChange={setHideIdentity}
                    label={
                        <span className="flex items-center gap-2 text-sm font-medium text-violet-900">
                            <EyeOff className="h-4 w-4 shrink-0" /> {L('ফার্মেসির নাম গোপন রাখুন (অফার নেওয়া পর্যন্ত)', 'Hide pharmacy name (until an offer is taken)')}
                        </span>
                    }
                />
                <CheckRow
                    className="bg-rose-50 ring-1 ring-rose-200"
                    checked={urgent}
                    onChange={setUrgent}
                    label={
                        <span className="flex items-center gap-2 text-sm font-medium text-rose-800">
                            <Zap className="h-4 w-4 shrink-0" /> {L('জরুরি — কাস্টমার অপেক্ষায়', 'Urgent — customer waiting')}
                        </span>
                    }
                />
                <Field label={L('নোট (ইচ্ছা হলে)', 'Note (optional)')}>
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: মেয়াদ কমপক্ষে ১ বছর', 'e.g. expiry at least 1 year')} />
                </Field>
            </div>
        </Modal>
    );
}

function RequestOptionBadges({ r }) {
    const { L } = useStore();
    if (!r.altPref && !r.hideIdentity) return null;
    return (
        <div className="mt-1.5 flex flex-wrap gap-1">
            {r.altPref && (
                <Badge tone="slate">
                    <Shuffle className="h-3 w-3" /> {L(ALT_PREF[r.altPref]?.label, ALT_PREF[r.altPref]?.en)}
                </Badge>
            )}
            {r.hideIdentity && (
                <Badge tone="violet">
                    <EyeOff className="h-3 w-3" /> {r.status === 'ordered' || r.status === 'completed' ? L('পরিচয় প্রকাশিত', 'Identity shown') : L('পরিচয় গোপন', 'Identity hidden')}
                </Badge>
            )}
            {r.escalatedAt && <Badge tone="blue">{L('সবাইকে দেখানো হয়েছে', 'Shown to all')} {fmtTime(r.escalatedAt)}</Badge>}
        </div>
    );
}

function POSheet({ onClose, onCreate, medicines, suppliers }) {
    const { L } = useStore();
    const [supplierId, setSupplierId] = useState(suppliers[0]?.id);
    const [lines, setLines] = useState([{ medicineId: 1, unit: 'Box', qty: 10, rate: 102 }]);
    const total = lines.reduce((a, l) => a + l.qty * (l.rate || 0), 0);
    return (
        // PO = money commitment to a supplier → Modal
        <Modal
            open
            onClose={onClose}
            title={L('সরাসরি অর্ডার', 'Direct order')}
            wide
            footer={
                <div className="flex items-center gap-3">
                    <div className="flex-1">
                        <div className="text-xs text-muted">{L('মোট', 'Total')}</div>
                        <div className="font-semibold tabular-nums">{taka(total)}</div>
                    </div>
                    <Button size="lg" disabled={!lines.length || !total} onClick={() => onCreate({ supplierId: Number(supplierId), lines, fromRequest: null })}>
                        {L('অর্ডার দিন', 'Place order')}
                    </Button>
                </div>
            }
        >
            <div className="space-y-3">
                <Field label={L('সাপ্লায়ার', 'Supplier')}>
                    <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                        {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </Select>
                </Field>
                <div className="text-xs text-muted">{L('দর = প্রতি এককের কেনা দাম', 'Rate = buying price per unit')}</div>
                <LinesEditor lines={lines} setLines={setLines} medicines={medicines} withRate />
            </div>
        </Modal>
    );
}

function GrnSheet({ po, med, supplier, onClose, onConfirm }) {
    const grnSt = useStore();
    const { stk_settings, stk_accounts = [], sup_collections = [], L } = grnSt;
    // the van man already took cash at the door and wrote it (ডেলিভারি রুট → টাকা নিন) — confirm it HERE, in the same
    // step, instead of "পুরোটা বাকিতে" now + a separate "ঠিক আছে" later (and no risk of paying it twice). Walkthrough 2026-11-25.
    const doorCash = po.supplierId === supplierUser ? sup_collections.find((c) => c.outletId === OUR_OUTLET && c.status === 'pending' && !c.cheque) : null;
    const [doorOk, setDoorOk] = useState(false);
    // SR often takes money on delivery (owner 2026-11-25: "full baki or kisu partial delo or full paid") — same three
    // chips as মাল কেনা: বাকিতে · পুরো দিলাম · কিছু দিলাম (+ a box); paid from an account or the owner's own pocket
    const [payMode, setPayMode] = useState('credit');
    const [part, setPart] = useState('');
    const [payVia, setPayVia] = useState('cash');
    const drawer = drawerNow(grnSt);
    const chip = (on) => cx('min-h-10 rounded-full px-3 text-sm ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50');
    const months = shortExpiryMonths(stk_settings);
    const [rows, setRows] = useState(() => po.lines.map((l) => ({ received: l.qty, damaged: 0, wrong: 0, sxReason: '', expText: '' })));
    const upd = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: Math.max(0, parseInt(v || '0', 10)) } : r)));
    const setReason = (i, v) => setRows(rows.map((r, j) => (j === i ? { ...r, sxReason: v } : r)));
    const setExp = (i, v) => setRows(rows.map((r, j) => (j === i ? { ...r, expText: v } : r)));
    // MM/YY typed at the counter when the supplier's line has no expiry → last day of that month.
    const expOf = (l, i) => {
        if (l.expiry) return l.expiry;
        const m = String(rows[i].expText).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).match(/^(\d{1,2})\s*[/-]\s*(\d{2,4})$/);
        if (!m || +m[1] < 1 || +m[1] > 12) return null;
        const y = m[2].length === 2 ? 2000 + +m[2] : +m[2];
        return new Date(Date.UTC(y, +m[1], 0)).toISOString().slice(0, 10);
    };
    const expiredAt = (l, i) => !!expOf(l, i) && daysUntil(expOf(l, i)) < 0;
    // Never more than the supplier sent (extra = return it or take a new bill); expired lines are never taken.
    const accepted = rows.map((r, i) => (expiredAt(po.lines[i], i) ? 0 : Math.min(po.lines[i].qty, Math.max(0, r.received - r.damaged - r.wrong))));
    const issues = rows.filter((r, i) => r.received !== po.lines[i].qty || r.damaged || r.wrong).length;
    const isShort = (l, i) => !!expOf(l, i) && accepted[i] > 0 && daysUntil(expOf(l, i)) < months * 30;
    const missingReason = po.lines.some((l, i) => isShort(l, i) && !rows[i].sxReason);
    const missingExp = po.lines.some((l, i) => accepted[i] > 0 && !expOf(l, i));
    const sx = po.lines.map((l, i) => (isShort(l, i) ? { medicineId: l.medicineId, batch: l.batch, expiry: expOf(l, i), reason: rows[i].sxReason } : null)).filter(Boolean);
    const extra = { checks: rows.map(({ received, damaged, wrong }) => ({ received, damaged, wrong })), expiries: po.lines.map((l, i) => (l.expiry ? null : expOf(l, i))) };
    const total = useMemo(() => Math.round(po.lines.reduce((a, l, i) => a + accepted[i] * (l.rate || 0), 0)), [po, accepted]);
    const paidNow = payMode === 'full' ? total : payMode === 'some' ? Math.min(total, parseFloat(part) || 0) : 0;
    const left = Math.max(0, total - paidNow);
    const badPart = payMode === 'some' && !(paidNow > 0);
    const pay = paidNow > 0 ? { amount: paidNow, via: payVia } : null;

    return (
        // line-by-line receive review (stock in + supplier ledger) → Modal
        <Modal
            open
            onClose={onClose}
            title={L(`মাল বুঝে নিন — ${po.id}`, `Receive goods — ${po.id}`)}
            wide
            dirty={issues > 0}
            dirtyText={L('গুনে লেখা পরিমাণ এখনো নিশ্চিত হয়নি — বন্ধ করলে বাদ যাবে।', 'Counted quantities are not confirmed yet — closing will drop them.')}
            footer={
                <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="text-xs text-muted">{left > 0 ? (paidNow > 0 ? L(`${taka(paidNow)} দিলেন · বাকিটা দেনায় যোগ হবে`, `Paid ${taka(paidNow)} · rest is owed`) : L('সাপ্লায়ারের দেনায় যোগ হবে', 'Added to what we owe')) : L('পুরো টাকা দেওয়া', 'Fully paid')}</div>
                        <div className="font-semibold tabular-nums">{taka(left > 0 ? left : total)}</div>
                    </div>
                    <Button size="lg" disabled={missingReason || missingExp || badPart} title={missingExp ? L('মেয়াদ লিখুন (MM/YY)', 'Enter expiry (MM/YY)') : undefined} onClick={() => (onConfirm(accepted, issues, sx, extra, doorOk ? null : pay), doorOk && grnSt.stk_answerSupplierCollection(doorCash.id, true))}>
                        <CheckCircle2 className="h-4 w-4" /> {missingExp ? L('মেয়াদ লিখুন', 'Enter expiry') : L('ঠিক আছে — স্টকে তুলুন', 'OK — add to stock')}
                    </Button>
                </div>
            }
        >
            <p className="mb-3 text-sm text-muted">
                {supplier?.name}{L(' — গুনে মিলিয়ে নিন। সব ঠিক থাকলে শুধু নিচের বাটন চাপুন; কম বা নষ্ট হলে সেই ঘরে সংখ্যা লিখুন।', ' — count and check. If all is right just press the button below; if short or damaged, write the number in that box.')}
            </p>
            <div className="space-y-3">
                {po.lines.map((l, i) => {
                    const m = med(l.medicineId);
                    const r = rows[i];
                    const variance = r.received !== l.qty || !!r.damaged || !!r.wrong;
                    return (
                        <Card key={i} className={cx('p-3', variance && 'border-amber-300')}>
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <div className="font-medium">{m?.brand}</div>
                                    <div className="text-xs text-muted">
                                        {L('ব্যাচ', 'Batch')} {l.batch || '—'} · {L('মেয়াদ', 'Expiry')} {l.expiry ? fmtDate(l.expiry) : '—'} · {taka(l.rate)}/{unitName(l.unit)}
                                    </div>
                                </div>
                                <Badge tone="blue">{L('পাঠিয়েছে', 'Sent')} {fmtQty(l.qty, l.unit)}</Badge>
                            </div>
                            {/* the supplier was short: the bill is already only for what came — nothing to claim */}
                            {/* only when less really came. `ordered` is { qty, unit } (godown short) or a plain number in the
                                line's unit (supplier's "কিছুটা পাঠান", offer orders) — same qty = nothing to say */}
                            {(() => {
                                const o = typeof l.ordered === 'number' ? { qty: l.ordered, unit: l.unit } : l.ordered;
                                if (o?.qty == null || (o.unit === l.unit && o.qty <= l.qty)) return null;
                                return (
                                    <p className="mt-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs text-sky-900">
                                        {L(`চেয়েছিলেন ${fmtQty(o.qty, o.unit)} — সাপ্লায়ারের কাছে কম ছিল, তাই ${fmtQty(l.qty, l.unit)} এসেছে। বিলও শুধু এটুকুর। বাকিটা লাগলে অ্যাপ আবার মনে করাবে।`, `You asked for ${fmtQty(o.qty, o.unit)} — the supplier had less, so ${fmtQty(l.qty, l.unit)} came. The bill is only for this. If you need the rest, the app will remind you.`)}
                                    </p>
                                );
                            })()}
                            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                <Field label={L('এসেছে', 'Came')}>
                                    <Input inputMode="numeric" value={r.received} onChange={(e) => upd(i, 'received', e.target.value)} />
                                </Field>
                                <Field label={L('নষ্ট', 'Damaged')}>
                                    <Input inputMode="numeric" value={r.damaged} onChange={(e) => upd(i, 'damaged', e.target.value)} />
                                </Field>
                                <Field label={L('ভুল মাল', 'Wrong item')}>
                                    <Input inputMode="numeric" value={r.wrong} onChange={(e) => upd(i, 'wrong', e.target.value)} />
                                </Field>
                                <Field label={L('নেবেন', 'Take')}>
                                    <div className="grid h-11 place-items-center rounded-xl bg-emerald-50 font-semibold text-emerald-800 tabular-nums">{fmtQty(accepted[i], l.unit)}</div>
                                </Field>
                            </div>
                            {!l.expiry && (
                                <Field label={L('মেয়াদ (MM/YY) — সাপ্লায়ার দেয়নি, প্যাকেট দেখে লিখুন', 'Expiry (MM/YY) — supplier did not give it, read it from the pack')} className="mt-2" error={String(r.expText).trim().length >= 5 && !expOf(l, i) ? L('মাস/বছর এভাবে লিখুন — যেমন 08/27', 'Write month/year like 08/27') : null}>
                                    <Input inputMode="numeric" placeholder={L('যেমন 08/27', 'e.g. 08/27')} value={r.expText} onChange={(e) => setExp(i, e.target.value)} />
                                </Field>
                            )}
                            {expiredAt(l, i) && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-800">{L('মেয়াদ শেষ মাল — নেওয়া যাবে না, পুরোটা সাপ্লায়ারকে ফেরত দিন।', 'Expired goods — cannot take, return all of it to the supplier.')}</p>}
                            {r.received > l.qty && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{L(`পাঠানোর চেয়ে বেশি এসেছে — শুধু ${fmtQty(l.qty, l.unit)} নেওয়া হবে। বাড়তিটা ফেরত দিন বা আলাদা বিল নিন।`, `More came than sent — only ${fmtQty(l.qty, l.unit)} will be taken. Return the extra or take a separate bill.`)}</p>}
                            {isShort(l, i) && (
                                <div className="mt-2">
                                    <ShortExpiryBox days={daysUntil(expOf(l, i))} months={months} reason={r.sxReason} setReason={(v) => setReason(i, v)} />
                                </div>
                            )}
                            {variance && (
                                <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                    {L('মিলছে না: পাঠিয়েছে', 'Mismatch: sent')} {fmtQty(l.qty, l.unit)}, {L('নিচ্ছেন', 'taking')} {fmtQty(accepted[i], l.unit)} ({l.qty - accepted[i] > 0 ? L(`${fmtNum(l.qty - accepted[i])} কম`, `${fmtNum(l.qty - accepted[i])} short`) : L(`${fmtNum(accepted[i] - l.qty)} বেশি`, `${fmtNum(accepted[i] - l.qty)} extra`)}){L(' — সাপ্লায়ার খবর পাবে।', ' — the supplier will be told.')}
                                </div>
                            )}
                        </Card>
                    );
                })}
            </div>
            {/* টাকা: বাকিতে / পুরো দিলাম / কিছু দিলাম — a box only for "কিছু", the account only when money was paid */}
            {total > 0 && (
                <Card className="mt-3 space-y-2 p-3">
                    <div className="flex items-baseline justify-between text-sm">
                        <span className="font-medium">{L('টাকা', 'Money')}</span>
                        <span className="tabular-nums text-muted">{L('মাল', 'Goods')} {taka(total)}</span>
                    </div>
                    {doorCash && (
                        <div className={cx('rounded-xl p-2.5 text-sm ring-1', doorOk ? 'bg-emerald-50 text-emerald-900 ring-emerald-200' : 'bg-amber-50 text-amber-900 ring-amber-200')}>
                            {doorOk
                                ? L(`✓ ${doorCash.by}-কে দেওয়া ${taka(doorCash.amount)} নিশ্চিত হবে — দুই খাতাতেই বাকি কমবে`, `✓ ${taka(doorCash.amount)} given to ${doorCash.by} will be confirmed`)
                                : L(`${doorCash.by} ${taka(doorCash.amount)} ${doorCash.method === 'Cash' ? 'নগদ' : doorCash.method} নিয়েছেন — ঠিক আছে?`, `${doorCash.by} took ${taka(doorCash.amount)} — right?`)}
                            <div className="mt-1.5 flex gap-1.5">
                                <button type="button" className={chip(doorOk)} aria-pressed={doorOk} onClick={() => (setDoorOk(true), setPayMode('credit'))}>{L('হ্যাঁ, দিয়েছি', 'Yes, paid')}</button>
                                {doorOk && <button type="button" className={chip(false)} onClick={() => setDoorOk(false)}>{L('না', 'No')}</button>}
                            </div>
                        </div>
                    )}
                    {!doorOk && (
                    <div className="flex flex-wrap gap-1.5">
                        <button type="button" className={chip(payMode === 'credit')} aria-pressed={payMode === 'credit'} onClick={() => setPayMode('credit')}>
                            {L('পুরোটা বাকিতে', 'All on credit')}
                        </button>
                        <button type="button" className={chip(payMode === 'full')} aria-pressed={payMode === 'full'} onClick={() => setPayMode('full')}>
                            {L('পুরো দিলাম', 'Paid in full')}
                        </button>
                        <button type="button" className={chip(payMode === 'some')} aria-pressed={payMode === 'some'} onClick={() => (setPayMode('some'), setPart(''))}>
                            {L('কিছু দিলাম', 'Paid some')}
                        </button>
                    </div>
                    )}
                    {!doorOk && payMode !== 'credit' && (
                        <div className="flex flex-wrap items-center gap-2">
                            {payMode === 'some' && (
                                <div className="w-32 shrink-0"><Input autoFocus inputMode="decimal" className="h-10 text-sm" placeholder={L('কত দিলেন ৳', 'Amount paid ৳')} value={part} onChange={(e) => setPart(e.target.value.replace(/[^\d.০-৯]/g, '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)))} aria-label={L('কত দিলেন', 'Amount paid')} /></div>
                            )}
                            <div className="w-52 shrink-0"><Select value={payVia} onChange={(e) => setPayVia(e.target.value)} className="h-10 text-sm" aria-label={L('কীভাবে দিলেন', 'Paid how')}>
                                {moneyAccounts({ stk_accounts }).map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.name}
                                    </option>
                                ))}
                                <option value="owner">{L('মালিক নিজে (পকেট থেকে)', 'Owner (own pocket)')}</option>
                            </Select></div>
                        </div>
                    )}
                    {payMode === 'some' && parseFloat(part) >= total && <p className="text-xs text-muted">{L('পুরো টাকাই দিয়েছেন — "পুরো দিলাম" বাছলেও একই।', 'You paid it all — same as picking "Paid in full".')}</p>}
                    {paidNow > 0 && payVia === 'cash' && drawer < paidNow && (
                        <p className="text-xs text-amber-800">{L(`ড্রয়ারে আছে ${taka(Math.max(0, drawer))} — নিজের পকেট থেকে দিলে "মালিক নিজে" বাছুন, নইলে ড্রয়ারের হিসাব মিলবে না।`, `Drawer has ${taka(Math.max(0, drawer))} — if you paid from your own pocket pick "Owner", or the drawer will not match.`)}</p>
                    )}
                    <p className="text-xs text-muted">{doorOk ? L(`মাল ${taka(total)} খাতায় উঠবে, ${taka(doorCash.amount)} দেওয়া বাদ যাবে`, `Goods ${taka(total)} booked, ${taka(doorCash.amount)} paid off`) : left > 0 ? L(`দেনা ${taka(left)} ${supplier?.name || 'সাপ্লায়ার'}-এর খাতায় উঠবে`, `Owed ${taka(left)} goes to the book of ${supplier?.name || 'supplier'}`) : L('কোনো দেনা থাকবে না', 'Nothing owed')}</p>
                </Card>
            )}
        </Modal>
    );
}

/** Pick one reason and close the request → FormPopover beside "Fulfilled externally". */
function ExternalPopover({ onSave }) {
    const { L } = useStore();
    const [reason, setReason] = useState(EXTERNAL_REASONS[0]);
    return (
        <FormPopover
            title={L('অন্যভাবে পেয়ে গেছি', 'Got it elsewhere')}
            onOpenChange={(o) => o && setReason(EXTERNAL_REASONS[0])}
            saveText={
                <>
                    <XCircle className="h-4 w-4" /> {L('চাহিদা বন্ধ করুন', 'Close request')}
                </>
            }
            onSave={() => onSave(reason)}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} variant="outline">
                    {L('অন্যভাবে পেয়েছি', 'Got it elsewhere')}
                </Button>
            )}
        >
            <p className="mb-2 text-xs text-muted">{L('সাপ্লায়াররা দেখবে চাহিদা বন্ধ হয়েছে, আর অফার দিতে পারবে না।', 'Suppliers will see the request is closed and cannot offer anymore.')}</p>
            <div className="space-y-1.5" role="radiogroup">
                {EXTERNAL_REASONS.map((r) => (
                    <CheckRow key={r} radio name="ext" value={r} className="border border-line" checked={reason === r} onChange={() => setReason(r)} label={<span className="text-sm">{r}</span>} />
                ))}
            </div>
        </FormPopover>
    );
}
