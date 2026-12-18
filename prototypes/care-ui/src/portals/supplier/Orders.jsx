// Orders & Deliveries — POs for supplier 1: dispatch with batch & expiry per line, delivered (sent vs accepted), short/damage claims.

import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Package, Truck, AlertTriangle, Check, Undo2, ShieldAlert, ClipboardPen, MessagesSquare, Phone, Printer, PackageSearch } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, Drawer, EmptyState, Field, FormDrawer, FormPopover, Input, PageHeader, Select, Modal } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtTime as timeOf, fmtNum, fmtQty, unitBase, lx } from '../../lib/format';
import { printChallan, printPickList, pickRows } from './papers';
import { pickFromStock, supStockOf, canFill } from '../../mock/slices/supplierTrade';
import { NEW_ORDER, useTakeOrder } from './NewOrder';
import PayHabit from './PayHabit';
import BulkBar from '../../ui/BulkBar';
import { SelectableCard } from '@backend/components/table/DataTable';
import { orgAccess, shopsInScope } from '../../mock/slices/orgStaff';
import { useTab, Note, ReasonSheet } from '../admin/common';
import { roleName } from './Team';
import { ME, myPOs, pharmacyOf, poTotal, creditOf, orderSource, SOURCE_TX, SOURCE_TONE } from './util';
import PharmacyLink from './PharmacyLink';

// the rows come as "3 Box" / "40 pcs" — said the Bangla way on screen ("৩ বক্স", "৪০টা")
const qtyBn = (q) => {
    const m = String(q || '').match(/^(\d+(?:\.\d+)?)\s*(\w+)$/);
    if (!m) return q;
    return /^pcs?$/i.test(m[2]) ? lx(`${fmtNum(Number(m[1]))}টা`, `${fmtNum(Number(m[1]))} pcs`) : fmtQty(Number(m[1]), m[2]);
};

const KIND = { return: { label: 'ফেরত', en: 'Return', tone: 'blue' }, expiry: { label: 'মেয়াদ শেষের দাবি', en: 'Expiry claim', tone: 'amber' }, damage: { label: 'ভাঙা/নষ্ট', en: 'Broken/damaged', tone: 'red' } };
const n = (v) => fmtNum(v);

/** Returns + expiry claims sent to this supplier: Shifa's own (pharmacy portal) + other pharmacies (demo seed). */
export function useReturns() {
    const s = useStore();
    const dec = s.sup_returnDecisions || {};
    const shifa = s.supplierOutletBook.find((o) => o.name === 'Shifa Pharmacy');
    const fromShifa = [
        ...(s.stk_purchaseReturns || []).filter((r) => r.supplierId === ME).map((r) => ({ id: r.id, kind: /ড্যামেজ|ভাঙা|damage/i.test(r.reason || '') ? 'damage' : 'return', pharmacy: 'Shifa Pharmacy', outletId: shifa?.id, medicineId: r.medicineId, batch: r.batch, qty: `${r.baseQty} pcs`, value: r.value, at: r.at, note: r.reason, ref: r.purchaseId })),
        ...(s.stk_claims || []).filter((c) => c.supplierId === ME).map((c) => ({ id: c.id, kind: 'expiry', pharmacy: 'Shifa Pharmacy', outletId: shifa?.id, medicineId: c.medicineId, batch: c.batch, qty: `${c.baseQty} pcs`, value: c.value, at: c.at, note: c.note, pharmacyStatus: c.status, claim: true })),
    ];
    return [...fromShifa, ...(s.sup_returns || [])]
        .map((r) => ({ ...r, decision: dec[r.id] || (r.pharmacyStatus && r.pharmacyStatus !== 'submitted' ? { status: r.pharmacyStatus, credit: r.value } : null) }))
        .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

function ReturnsTab({ rows }) {
    const s = useStore();
    const { medicineById, sup_decideReturn, sup_creditNotes = [], L } = s;
    const [accept, setAccept] = useState(null);
    const [credit, setCredit] = useState('');
    const [reject, setReject] = useState(null);
    const open = rows.filter((r) => !r.decision);
    const total = sup_creditNotes.reduce((a, c) => a + c.amount, 0);

    const doAccept = () => {
        // ONE call moves both books for a shop on the app (sup_decideReturn: supplier's book + the shop's due + its claim /
        // return row). Calling stk_decideClaim as well cut the due twice and wrote two credit notes (walkthrough 2026-11-25).
        sup_decideReturn(accept, 'accepted', parseFloat(credit) || accept.value);
        setAccept(null);
    };

    return (
        <>
            <Note>{L('ফার্মেসি থেকে ফেরত মাল ও মেয়াদ শেষ হওয়া ওষুধের দাবি। মাল/ছবি দেখে মেনে নিলে ক্রেডিট নোট — ফার্মেসির বাকি থেকে কমে, দুই পক্ষের হিসাবে যায়।', 'Returned goods and expiry claims from pharmacies. Accept after checking the goods/photo to give a credit note — it comes off the pharmacy due and goes into both books.')}</Note>
            <div className="my-3 grid grid-cols-3 gap-2">
                <Card className="p-3 text-center"><div className="text-xs text-muted">{L('অপেক্ষায়', 'Waiting')}</div><div className="text-lg font-semibold">{n(open.length)}</div></Card>
                <Card className="p-3 text-center"><div className="text-xs text-muted">{L('দাম (অপেক্ষায়)', 'Value (waiting)')}</div><div className="text-lg font-semibold tabular-nums">{taka(open.reduce((a, r) => a + r.value, 0))}</div></Card>
                <Card className="p-3 text-center"><div className="text-xs text-muted">{L('ক্রেডিট নোট দেওয়া', 'Credit notes given')}</div><div className="text-lg font-semibold tabular-nums text-emerald-700">{taka(total)}</div></Card>
            </div>
            {rows.length === 0 && <EmptyState icon={Undo2} title={L('কোনো ফেরত নেই', 'No returns')} text={L('ফার্মেসি মাল ফেরত দিলে বা মেয়াদের দাবি করলে এখানে আসবে।', 'Returns and expiry claims from pharmacies come here.')} />}
            <div className="grid gap-3 lg:grid-cols-2">
                {rows.map((r) => {
                    const m = medicineById(r.medicineId);
                    return (
                        <Card key={r.id} className="p-4">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-semibold">{m?.brand} · {qtyBn(r.qty)}</div>
                                    <div className="text-xs text-muted">{r.pharmacy} · {r.id} · {shortDate(r.at)}</div>
                                    <div className="text-xs text-muted">{L('ব্যাচ', 'Batch')} {r.batch}{r.ref ? ` · ${r.ref}` : ''}</div>
                                </div>
                                <div className="text-right">
                                    <Badge tone={KIND[r.kind].tone}>{L(KIND[r.kind].label, KIND[r.kind].en)}</Badge>
                                    <div className="mt-1 font-semibold tabular-nums">{taka(r.value)}</div>
                                </div>
                            </div>
                            {r.note && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">“{r.note}”</p>}
                            {r.decision ? (
                                <Badge tone={r.decision.status === 'accepted' ? 'green' : 'red'} className="mt-3">
                                    {r.decision.status === 'accepted' ? L(`ক্রেডিট নোট ${taka(r.decision.credit)}`, `Credit note ${taka(r.decision.credit)}`) : L('বাতিল', 'Refused')}
                                </Badge>
                            ) : (
                                <div className="mt-3 grid grid-cols-2 gap-2">
                                    <Button variant="outline" onClick={() => setReject(r)}>{L('বাতিল', 'Refuse')}</Button>
                                    <FormPopover
                                        title={L(`ক্রেডিট নোট — ${r.pharmacy}`, `Credit note — ${r.pharmacy}`)}
                                        placement="top-end"
                                        onOpenChange={(o) => { if (o) { setAccept(r); setCredit(String(r.value)); } }}
                                        saveText={L(`ক্রেডিট নোট দিন · ${taka(parseFloat(credit) || 0)}`, `Give credit note · ${taka(parseFloat(credit) || 0)}`)}
                                        saveDisabled={!(parseFloat(credit) > 0)}
                                        onSave={doAccept}
                                        trigger={({ ref, props }) => <Button ref={ref} {...props}><Check className="h-4 w-4" /> {L('মেনে নিন', 'Accept')}</Button>}
                                    >
                                        <div className="space-y-3">
                                            <Field label={L('কত টাকা ক্রেডিট (৳)', 'Credit amount (৳)')} hint={L(`দাবি: ${taka(r.value)} — কম দিলে কারণ নোটে লিখুন`, `Claim: ${taka(r.value)} — if you give less, write the reason in the note`)}>
                                                <Input autoFocus data-autofocus inputMode="decimal" value={credit} onChange={(e) => setCredit(e.target.value.replace(/[^\d.]/g, ''))} />
                                            </Field>
                                            <p className="text-xs text-muted">{r.kind === 'expiry' ? L('মেয়াদ শেষের মাল কোম্পানির কাছে দাবি করা যাবে — MR নিতে এলে চালান মিলিয়ে নেবেন।', 'Expired goods can be claimed from the company — match the challan when the MR collects.') : r.kind === 'damage' ? L('ভাঙা মাল — কোম্পানির ড্যামেজ দাবিতে দিতে পারেন; MR নিতে এলে মিলিয়ে নেবেন।', 'Broken goods — you can add them to the company damage claim; match when the MR collects.') : L('ফেরত মাল গুদামে ফেরত তুলুন — ভালো থাকলে আবার বিক্রি হবে।', 'Put returned goods back in the warehouse — if good, they sell again.')}</p>
                                        </div>
                                    </FormPopover>
                                </div>
                            )}
                        </Card>
                    );
                })}
            </div>
            <ReasonSheet open={!!reject} onClose={() => setReject(null)} title={L('ফেরত না নেওয়ার কারণ', 'Reason for refusing the return')} presets={[L('আমাদের দেওয়া ব্যাচ নয়', 'Not a batch we gave'), L('ফেরতের সময় পেরিয়ে গেছে', 'Return time is over'), L('সিল খোলা / কাটা পাতা', 'Seal open / strip cut')]} onSubmit={() => { sup_decideReturn(reject, 'rejected'); setReject(null); }} />
        </>
    );
}

export default function Orders() {
    const s = useStore();
    const { medicineById, dispatchPO, sup_deliverOffApp, sup_claimDecisions, sup_stock = [], bizSet, notify, L } = s;
    const [tab, setTab] = useTab('new');
    const [dispatching, setDispatching] = useState(null);
    const [cancelPo, setCancelPo] = useState(null);
    const [lines, setLines] = useState([]);
    // old links /supplier/orders?take=1[&shop=][&text=] → the order page (it is a page now: /supplier/orders/new)
    const [params] = useSearchParams();
    const nav = useNavigate();
    const takeOrder = useTakeOrder();
    useEffect(() => {
        if (!params.get('take')) return;
        const x = new URLSearchParams();
        ['shop', 'text'].forEach((k) => params.get(k) && x.set(k, params.get(k)));
        nav(`${NEW_ORDER}${x.size ? `?${x}` : ''}`, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const [paid, setPaid] = useState('');
    // Delivery people first — they carry most orders.
    const team = [...(s.supplierTeam || [])].sort((a, b) => Number(b.role === 'Delivery') - Number(a.role === 'Delivery'));
    const [carrier, setCarrier] = useState(team[0]?.name || '');
    // Bulk: route day — tick several orders (or a whole area) → one carrier, all dispatched together.
    const [pick, setPick] = useState({});
    const [bulkSend, setBulkSend] = useState(false);

    const acc = orgAccess(s, 'supplier');
    const scope = new Set(shopsInScope(s, acc).map((o) => o.id));
    // MR: orders of their own shops only; packing / dispatch needs the 'dispatch' permission (godown, office, owner).
    const pos = myPOs(s).filter((p) => scope.has(p.outletId || (p.pharmacyId === 'shifa' ? 'o1' : p.outletId)) || acc.can('all_shops'));
    const canDispatch = acc.can('dispatch');
    const claims = pos.filter((p) => p.status === 'received').flatMap((p) => p.lines.map((l, i) => ({ po: p, l, i, short: l.qty - (l.accepted ?? l.qty) })).filter((x) => x.short > 0));
    const groups = { new: pos.filter((p) => ['ordered', 'proposed'].includes(p.status)), dispatched: pos.filter((p) => p.status === 'dispatched'), delivered: pos.filter((p) => p.status === 'received') };
    const returns = useReturns();
    const openClaims = claims.filter((c) => !sup_claimDecisions[`${c.po.id}-${c.i}`]).length;
    const openReturns = returns.filter((r) => !r.decision).length;

    // Batch + expiry come from the godown (FEFO) — the MR no longer invents them; the pharmacy receives the same batch.
    const linesOf = (po) =>
        po.lines.map((l, i) => {
            const m = medicineById(l.medicineId);
            const fromStock = pickFromStock(sup_stock, l.medicineId, l.qty * unitBase(m, l.unit)).picks[0];
            // nothing in the godown → empty (it was a made-up batch "NA2611" + "today + 18 months"); that line does not go
            return { ...l, batch: l.batch || fromStock?.batch || '', expiry: l.expiry || fromStock?.expiry || '' };
        });
    // partial = "কিছুটা পাঠান": the supplier sets how much of each line goes (credit limit, saving stock for others…);
    // the shop sees "চেয়েছিলেন ৫, এসেছে ৩" and is billed only for what came.
    const [partial, setPartial] = useState(false);
    const startDispatch = (po, part = false) => {
        setDispatching(po);
        setPartial(part);
        setPaid('');
        setLines(linesOf(po).map((l) => ({ ...l, ordered: l.qty })));
    };
    // what the shop is told: lines sent less than ordered (or not at all)
    const shortText = (ls) =>
        ls
            .filter((l) => (Number(l.qty) || 0) < l.ordered)
            .map((l) => `${medicineById(l.medicineId)?.brand} ${n(Number(l.qty) || 0)}/${n(l.ordered)}`)
            .join(', ');
    const sendNow = () => {
        const out = lines.map((l) => ({ ...l, qty: Math.max(0, Math.min(l.ordered, Number(l.qty) || 0)) })).filter((l) => l.qty > 0);
        if (!out.length) return notify(L('কিছুই পাঠানো হচ্ছে না — অন্তত একটা লাইনে পরিমাণ দিন, বা অর্ডারটা কারণসহ বাতিল করুন', 'Nothing is being sent — put a quantity on at least one line, or cancel the order with a reason'), 'error');
        const short = shortText(lines);
        const who = team.find((m) => m.name === carrier);
        const meta = { deliveryBy: carrier || null, deliveryPhone: who?.phone || null, ...(short ? { shortNote: `কম পাঠানো: ${short}` } : {}) };
        if (dispatching.offApp) { if (sup_deliverOffApp(dispatching.id, out, parseFloat(paid) || 0, 'Cash', 'Office', carrier || null)) setTab('delivered'); }
        else { dispatchPO(dispatching.id, out, meta); setTab('dispatched'); }
        if (short) notify(L(`কম পাঠানো হলো — দোকান দেখবে: ${short}`, `Sent less — the shop will see: ${short}`), 'info');
    };
    // Which orders can go in a bulk send: ordered, on the app, within the credit limit (others need a decision / memo).
    const overLimit = (p) => {
        const cr = creditOf(s, pharmacyOf(s, p.pharmacyId, p.pharmacyName).name);
        return cr && cr.limit > 0 && (cr.hold || poTotal(p) > cr.available);
    };
    const bulkOk = (p) => (tab === 'new' ? canDispatch && p.status === 'ordered' && !p.offApp && !overLimit(p) : tab === 'dispatched');
    const pickable = (groups[tab] || []).filter(bulkOk);
    const picked = pickable.filter((p) => pick[p.id]);
    const areas = [...new Set(pickable.map((p) => pharmacyOf(s, p.pharmacyId, p.pharmacyName).area).filter(Boolean))];
    const setLine = (i, k, v) => setLines((x) => x.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
    // godown pick list: the ticked orders, else every confirmed new order (not the ones still waiting for the shop's OK)
    const [picking, setPicking] = useState(false);
    // a "পরে দেব" order the godown still cannot fill has nothing to pick yet
    const toPack = picked.length && tab === 'new' ? picked : (groups.new || []).filter((p) => p.status === 'ordered' && (!p.waitStock || canFill(sup_stock, p)));

    const card = (p) => {
        const ph = pharmacyOf(s, p.pharmacyId, p.pharmacyName);
        return (
            <Card key={p.id} className="h-full p-4">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                        <div className="font-semibold">{p.id} · <PharmacyLink id={p.outletId || (p.pharmacyId === 'shifa' ? 'o1' : null)}>{ph.name}</PharmacyLink></div>
                        <div className="text-xs text-muted">{ph.area} · {shortDate(p.at)} {timeOf(p.at)}{p.fromRequest && ` · ${p.fromRequest}`}{p.takenBy && L(` · অর্ডার নিয়েছেন ${p.takenBy}`, ` · order taken by ${p.takenBy}`)}</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                            {/* where the order came from: অ্যাপে · মেসেজে · ফোনে · নিজে নেওয়া (util.orderSource) */}
                            <Badge tone={SOURCE_TONE[orderSource(p)]}>{L(...SOURCE_TX[orderSource(p)])}</Badge>
                            {/* the day the shop was told (next route day) */}
                            {p.deliverOn && ['ordered', 'proposed'].includes(p.status) && <Badge tone="slate">{L(`যাবে ${shortDate(p.deliverOn)}`, `goes ${shortDate(p.deliverOn)}`)}</Badge>}
                            {p.edits?.length > 0 && <Badge tone="amber">{L(`বদলানো ${n(p.edits.length)} বার`, `changed ${p.edits.length}×`)}</Badge>}
                            {p.status === 'proposed' && <Badge tone="amber">{L('দোকানের "ঠিক আছে"-র অপেক্ষায়', 'Waiting for the shop\'s "OK"')}</Badge>}
                            {/* "পরে দেব": the part the godown did not have — waits here, says when it can go */}
                            {p.status === 'ordered' && p.waitStock && (canFill(sup_stock, p) ? <Badge tone="green">{L(`পরে দেব (${p.backorderOf}) — মাল এসেছে, এখন পাঠান`, `Give later (${p.backorderOf}) — goods arrived, send now`)}</Badge> : <Badge tone="red">{L(`পরে দেব (${p.backorderOf}) — গুদামে নেই, কোম্পানি থেকে আনুন`, `Give later (${p.backorderOf}) — not in warehouse, bring from company`)}</Badge>)}
                            {p.status === 'ordered' && !p.waitStock && !canFill(sup_stock, p) && <Badge tone="amber">{L('গুদামে সব নেই — যা আছে তা যাবে, বাকিটা "পরে দেব"-এ থাকবে', 'Not all in warehouse — what is there goes, the rest stays in "Give later"')}</Badge>}
                            {p.offApp && !p.memo && <Badge tone="slate">{L('দোকান অ্যাপে নেই — পাঠালে মেমো SMS যাবে', 'Shop not on the app — a memo SMS goes when sent')}</Badge>}
                            {p.memo && <Badge tone="green">{L('মেমো দেওয়া · SMS গেছে', 'Memo given · SMS sent')}</Badge>}
                            {/* an off-app shop cannot read in-app chat — call it instead */}
                            {p.offApp && (s.supplierOutletBook || []).find((x) => x.id === p.outletId)?.phone && (
                                <a href={`tel:${(s.supplierOutletBook || []).find((x) => x.id === p.outletId).phone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-6 items-center gap-1 rounded-full bg-slate-100 px-2 text-[11px] text-slate-700">
                                    <Phone className="h-3 w-3" /> {L('ফোন', 'Call')}
                                </a>
                            )}
                            {!p.offApp && (p.outletId || p.pharmacyId === 'shifa') && (
                                <Link to={`/supplier/messages?o=${p.outletId || 'o1'}`} className="inline-flex min-h-6 items-center gap-1 rounded-full bg-slate-100 px-2 text-[11px] text-slate-700">
                                    <MessagesSquare className="h-3 w-3" /> {L('কথা', 'Chat')}
                                </Link>
                            )}
                        </div>
                    </div>
                    <div className="shrink-0 text-right">
                        <div className="font-semibold tabular-nums">{taka(poTotal(p))}</div>
                        {/* the paper that goes with the goods (shop signs) — off-app shop's only bill */}
                        {/* the shop called back "আরও ২ বক্স দিয়েন" — change it while it is not sent (same order page) */}
                        {['ordered', 'proposed'].includes(p.status) && !p.waitStock && acc.can('take_order') && (
                            <button type="button" onClick={() => takeOrder({ edit: p.id })} className="mt-1 flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 hover:bg-brand-50">
                                <ClipboardPen className="h-3.5 w-3.5" /> {L('যোগ / বদলান', 'Add / change')}
                            </button>
                        )}
                        {p.status !== 'proposed' && (
                            <button type="button" onClick={() => printChallan(s, p)} className="mt-1 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-brand-700 hover:bg-brand-50">
                                <Printer className="h-3.5 w-3.5" /> {L('চালান', 'Challan')}
                            </button>
                        )}
                    </div>
                </div>
                <div className="mt-3 divide-y divide-line rounded-xl bg-slate-50 px-3 text-sm">
                    {p.lines.map((l, i) => (
                        <div key={i} className="flex flex-wrap items-center justify-between gap-x-3 py-2">
                            <span>{medicineById(l.medicineId)?.brand} × {fmtQty(l.qty, l.unit)} <span className="text-muted">@ {taka(l.rate)}</span></span>
                            {l.batch && <span className="text-xs text-muted">{L('ব্যাচ', 'Batch')} {l.batch} · {L('মেয়াদ', 'Exp')} {shortDate(l.expiry)}</span>}
                            {p.status === 'received' && !p.memo && (
                                <span className="text-xs">
                                    {L('পাঠানো', 'Sent')} {n(l.qty)} · {L('বুঝে নিয়েছে', 'Received')} <b className={l.accepted < l.qty ? 'text-rose-600' : 'text-emerald-700'}>{n(l.accepted ?? l.qty)}</b>
                                </span>
                            )}
                        </div>
                    ))}
                </div>
                {p.status === 'ordered' && !canDispatch && <p className="mt-3 text-xs text-muted">{L('গুদাম / অফিস প্যাক করে পাঠাবে।', 'Warehouse / office will pack and send.')}</p>}
                {p.status === 'ordered' && canDispatch && (() => {
                    const cr = creditOf(s, ph.name);
                    const over = cr && cr.limit > 0 && (cr.hold || poTotal(p) > cr.available);
                    return (
                        <>
                            {cr?.outlet && <div className="mt-3"><PayHabit outlet={cr.outlet} /></div>}
                            {/* within the limit → the green "ভালো" line above says enough; the box shows only when over */}
                            {cr && cr.limit > 0 && over && (
                                <div className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2 text-xs ${over ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>
                                    {over ? <ShieldAlert className="h-4 w-4 shrink-0" /> : <Check className="h-4 w-4 shrink-0" />}
                                    <span>
                                        {L(`বাকির সীমা: বাকি ${taka(cr.used)} / সীমা ${taka(cr.limit)} · খালি ${taka(cr.available)}`, `Credit limit: due ${taka(cr.used)} / limit ${taka(cr.limit)} · free ${taka(cr.available)}`)}
                                        {over ? (cr.hold ? L(' — বাকি দেওয়া বন্ধ', ' — credit stopped') : L(` — এই অর্ডারে ${taka(poTotal(p) - cr.available)} বেশি`, ` — this order is ${taka(poTotal(p) - cr.available)} over`)) : L(' — ঠিক আছে', ' — OK')}
                                    </span>
                                </div>
                            )}
                            <div className="mt-3 grid grid-cols-2 gap-2">
                                <Button variant="outline" onClick={() => startDispatch(p, true)}>{L('কিছুটা পাঠান', 'Send part')}</Button>
                                <Button data-tour="sup-dispatch" variant={over ? 'amber' : 'primary'} onClick={() => { if (over) notify(L('বাকির সীমা পেরিয়েছে — নগদ / কিছু টাকা নিয়ে পাঠান (অডিটে থাকবে)', 'Over the credit limit — take cash / some money and send (kept in audit)'), 'error'); startDispatch(p); }}>
                                    <Truck className="h-4 w-4" /> {over ? L('তবুও পাঠান', 'Send anyway') : L('পাঠান', 'Send')}
                                </Button>
                            </div>
                            {/* company short / will not come → tell the shop now, so it buys elsewhere (no silent "পরে দেব") */}
                            <button type="button" onClick={() => setCancelPo(p)} className="mt-1 min-h-9 px-1 text-xs font-medium text-rose-700 hover:underline">
                                {p.waitStock ? L('বাকিটা দিতে পারব না — দোকানকে জানান', 'Cannot give the rest — tell the shop') : L('দিতে পারব না — অর্ডার বাতিল', 'Cannot supply — cancel order')}
                            </button>
                        </>
                    );
                })()}
                {p.status === 'dispatched' && (
                    <div className="mt-3 flex items-center justify-between gap-2 text-sm">
                        <span className="text-muted">{L('পাঠানো: ', 'Sent: ')}{timeOf(p.dispatchedAt)} — {L('ফার্মেসি মাল বুঝে নিলে স্টক বাড়বে', 'stock goes up when the pharmacy receives')}</span>
                        <Button variant="ghost" onClick={() => notify(L(`${ph.name}-কে মনে করিয়ে দেওয়া হয়েছে: "মাল বুঝে নিন"`, `${ph.name} reminded: "Receive the goods"`))}>{L('মনে করান', 'Remind')}</Button>
                    </div>
                )}
            </Card>
        );
    };

    return (
        <div>
            <PageHeader title="অর্ডার ও ডেলিভারি" en="Orders & deliveries" subtitle={L('অর্ডার → পাঠানো → পৌঁছানো → ফার্মেসি বুঝে নিল', 'Order → sent → arrived → pharmacy received')} primary={acc.can('take_order') ? { label: L('অর্ডার নিন', 'Take order'), icon: ClipboardPen, onClick: () => takeOrder() } : undefined} />
            <ChipTabs
                value={tab}
                onChange={setTab}
                // short names; "কম / নষ্ট" and "ফেরত" show only when something waits there (or when opened from the menu)
                items={[
                    { value: 'new', label: L('নতুন', 'New'), count: n(groups.new.length) },
                    { value: 'dispatched', label: L('পথে', 'On the way'), count: n(groups.dispatched.length) },
                    { value: 'delivered', label: L('পৌঁছেছে', 'Arrived'), count: n(groups.delivered.length) },
                    { value: 'claims', label: L('কম / নষ্ট', 'Short / damaged'), count: n(openClaims), hide: !openClaims && tab !== 'claims' },
                    { value: 'returns', label: L('ফেরত', 'Returns'), count: n(openReturns), hide: !openReturns && tab !== 'returns' },
                ].filter((x) => !x.hide)}
            />

            {tab === 'returns' && <ReturnsTab rows={returns} />}

            {groups[tab] && (
                <>
                    {groups[tab].length === 0 && (
                        <EmptyState
                            icon={Package}
                            title={{ new: L('এখন নতুন অর্ডার নেই', 'No new orders now'), dispatched: L('পথে কোনো অর্ডার নেই', 'No orders on the way'), delivered: L('এখনো কোনো অর্ডার পৌঁছায়নি', 'No order has arrived yet') }[tab]}
                            text={tab === 'new' ? L('ফার্মেসি আপনার অফার নিলে বা সরাসরি অর্ডার দিলে এখানে আসবে।', 'When a pharmacy takes your offer or orders directly, it comes here.') : tab === 'dispatched' ? L('নতুন অর্ডার “পাঠান” চাপলে এখানে চলে আসবে।', 'Tap “Send” on a new order and it moves here.') : L('ফার্মেসি মাল বুঝে নিলে এখানে দেখাবে।', 'Shows here once the pharmacy receives the goods.')}
                            actionLabel={tab === 'new' ? L('চাহিদা দেখুন', 'See demand') : undefined}
                            to="/supplier/demand"
                        />
                    )}
                    {/* godown: one list for all orders to pack (or only the ticked ones) instead of a hand-written slip */}
                    {tab === 'new' && canDispatch && toPack.length > 0 && (
                        <button type="button" onClick={() => setPicking(true)} className="mb-3 flex min-h-12 w-full items-center gap-2 rounded-xl bg-brand-50 px-3 text-left text-sm text-brand-900 ring-1 ring-brand-200 hover:bg-brand-100">
                            <PackageSearch className="h-5 w-5 shrink-0" />
                            <span className="min-w-0 flex-1">
                                <b>{L('গুদাম থেকে কী বের করবেন', 'What to take out of the warehouse')}</b> — {picked.length ? L(`বাছা ${n(toPack.length)}টা`, `${n(toPack.length)} picked`) : L(`${n(toPack.length)}টা`, n(toPack.length))} {L('অর্ডারের মোট, কোন ব্যাচ আগে', 'orders in total, which batch first')}
                            </span>
                            <span className="shrink-0 text-xs font-semibold">{L('লিস্ট দেখুন', 'See list')}</span>
                        </button>
                    )}
                    {/* route day: one tap ticks a whole area (cards: hold on a phone, round tick on PC) */}
                    {pickable.length > 1 && tab === 'new' && (areas.length > 1 || (groups.new || []).some((p) => p.status === 'ordered' && !bulkOk(p))) && (
                        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                            {areas.length > 1 && <span className="text-xs text-muted">{L('এলাকা ধরে বাছুন:', 'Pick by area:')}</span>}
                            {areas.length > 1 && areas.map((a) => {
                                const inArea = pickable.filter((p) => pharmacyOf(s, p.pharmacyId, p.pharmacyName).area === a);
                                return (
                                    <button key={a} type="button" onClick={() => setPick((x) => ({ ...x, ...Object.fromEntries(inArea.map((p) => [p.id, true])) }))} className="inline-flex min-h-10 items-center rounded-full border border-line px-3 hover:bg-slate-50">
                                        {a} · {n(inArea.length)}
                                    </button>
                                );
                            })}
                            {tab === 'new' && (groups.new || []).some((p) => p.status === 'ordered' && !bulkOk(p)) && <span className="text-xs text-muted">{L('বাকির সীমা পার বা অ্যাপে নেই এমন দোকানের অর্ডার আলাদা পাঠান।', 'Send orders of shops over the credit limit or not on the app one by one.')}</span>}
                        </div>
                    )}
                    <div data-tour="sup-orders" className="grid gap-3 lg:grid-cols-2">
                        {groups[tab].map((p) =>
                            bulkOk(p) ? (
                                <SelectableCard key={p.id} selected={!!pick[p.id]} selecting={picked.length > 0} onToggle={() => setPick((x) => ({ ...x, [p.id]: !x[p.id] }))}>
                                    {card(p)}
                                </SelectableCard>
                            ) : (
                                card(p)
                            ),
                        )}
                    </div>
                    <BulkBar
                        entityName={L('টা অর্ডার', 'orders')}
                        summary={taka(picked.reduce((a, p) => a + poTotal(p), 0))}
                        selectedIds={picked.map((p) => p.id)}
                        total={pickable.length}
                        onSelectAll={() => setPick(Object.fromEntries(pickable.map((p) => [p.id, true])))}
                        onClear={() => setPick({})}
                        actions={[
                            tab === 'new'
                                ? { key: 'send', label: L('একসাথে পাঠান', 'Send together'), short: L('পাঠান', 'Send'), icon: Truck, handler: () => (setBulkSend(true), false) }
                                : { key: 'remind', label: L('মনে করান', 'Remind'), icon: Check, handler: () => (notify(L(`${n(picked.length)}টা দোকানকে মনে করানো হয়েছে: "মাল বুঝে নিন"`, `${n(picked.length)} shops reminded: "Receive the goods"`)), true) },
                        ]}
                    />
                    {bulkSend && (
                        <Modal
                            open
                            onClose={() => setBulkSend(false)}
                            title={L(`${n(picked.length)}টা অর্ডার একসাথে পাঠান`, `Send ${n(picked.length)} orders together`)}
                            footer={
                                <Button
                                    size="lg"
                                    className="w-full"
                                    onClick={() => {
                                        picked.forEach((p) => dispatchPO(p.id, linesOf(p), { deliveryBy: carrier || null, deliveryPhone: team.find((m) => m.name === carrier)?.phone || null }));
                                        notify(L(`${n(picked.length)}টা অর্ডার পাঠানো হলো${carrier ? ` — নিয়ে যাচ্ছেন ${carrier}` : ''}`, `${n(picked.length)} orders sent${carrier ? ` — carried by ${carrier}` : ''}`));
                                        setPick({});
                                        setBulkSend(false);
                                        setTab('dispatched');
                                    }}
                                >
                                    <Truck className="h-4 w-4" /> {L(`${n(picked.length)}টা পাঠান`, `Send ${n(picked.length)}`)}
                                </Button>
                            }
                        >
                            <Field label={L('কে নিয়ে যাবেন', 'Who carries')}>
                                <Select value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                                    {team.map((t) => (
                                        <option key={t.id || t.name} value={t.name}>{t.name}{t.role ? ` · ${t.role}` : ''}</option>
                                    ))}
                                </Select>
                            </Field>
                            <ul className="mt-3 divide-y divide-line rounded-xl border border-line text-sm">
                                {picked.map((p) => (
                                    <li key={p.id} className="flex justify-between gap-2 px-3 py-2">
                                        <span className="truncate">{p.id} · {pharmacyOf(s, p.pharmacyId, p.pharmacyName).name}</span>
                                        <b className="tabular-nums">{taka(poTotal(p))}</b>
                                    </li>
                                ))}
                            </ul>
                            <p className="mt-2 text-xs text-muted">{L('ব্যাচ ও মেয়াদ গুদামের স্টক থেকে আগে-মেয়াদ-আগে নিয়মে নিজে বসবে — প্রতিটা আলাদা খুলে লিখতে হবে না।', 'Batch and expiry fill in from warehouse stock, first-expiry-first — no need to open each one.')}</p>
                        </Modal>
                    )}
                </>
            )}

            {tab === 'claims' && (
                <>
                    <Note>{L('দোকান যতটা বুঝে নিয়েছে, বিল শুধু ততটার — কম / নষ্ট মালের টাকা বাকিতে ওঠেনি। বাকিটা আবার পাঠানোর অর্ডার নিজে খোলা আছে। ঠিক থাকলে "মেনে নিলাম", না হলে আপত্তি।', 'The bill is only for what the shop received — short / damaged goods were not added to the due. A re-send order for the rest is already open. If right, "Accepted", else dispute.')}</Note>
                    {claims.length === 0 && <EmptyState icon={Check} title={L('কোনো দাবি নেই', 'No claims')} text={L('ফার্মেসি সব মাল পুরোটা বুঝে নিয়েছে।', 'The pharmacy received all goods in full.')} />}
                    <div className="mt-3 space-y-2">
                        {claims.map((c) => {
                            const key = `${c.po.id}-${c.i}`;
                            const d = sup_claimDecisions[key];
                            return (
                                <Card key={key} className="flex flex-wrap items-center gap-3 p-4">
                                    <AlertTriangle className="h-5 w-5 text-amber-500" />
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium">{medicineById(c.l.medicineId)?.brand} — {fmtQty(c.short, c.l.unit)} {L('কম', 'short')}</div>
                                        <div className="text-xs text-muted">{c.po.id} · {L('পাঠানো', 'sent')} {n(c.l.qty)}, {L('বুঝে নিয়েছে', 'received')} {n(c.l.accepted)} · {taka(c.short * c.l.rate)}</div>
                                    </div>
                                    {d ? (
                                        <Badge tone={d === 'credited' ? 'green' : 'amber'}>{d === 'credited' ? L('মেনে নেওয়া — আবার পাঠানো হবে', 'Accepted — will be sent again') : L('আপত্তি পাঠানো', 'Dispute sent')}</Badge>
                                    ) : (
                                        <div className="flex gap-2">
                                            <Button variant="outline" onClick={() => bizSet('sup_claimDecisions', (x) => ({ ...x, [key]: 'disputed' }), L('আপত্তি পাঠানো — দোকানের কাছে ছবি / প্রমাণ চাওয়া হয়েছে', 'Dispute sent — photo / proof asked from the shop'))}>{L('আপত্তি', 'Dispute')}</Button>
                                            {/* the bill already left it out → nothing to credit; the re-send order is open (c.po.backorderId) */}
                                            <Button onClick={() => bizSet('sup_claimDecisions', (x) => ({ ...x, [key]: 'credited' }), L(`মেনে নেওয়া হলো — ${fmtQty(c.short, c.l.unit)} আবার পাঠানোর অর্ডার "নতুন"-এ আছে${c.po.backorderId ? ` (${c.po.backorderId})` : ''}`, `Accepted — re-send order for ${fmtQty(c.short, c.l.unit)} is in "New"${c.po.backorderId ? ` (${c.po.backorderId})` : ''}`))}>{L('মেনে নিলাম', 'Accepted')}</Button>
                                        </div>
                                    )}
                                </Card>
                            );
                        })}
                    </div>
                </>
            )}

            <ReasonSheet
                open={!!cancelPo}
                onClose={() => setCancelPo(null)}
                title={cancelPo ? L(`${cancelPo.id} — কেন দিতে পারবেন না?`, `${cancelPo.id} — why can't you supply?`) : ''}
                presets={[L('কোম্পানিতে শর্ট — শিগগির আসবে না', 'Company short — not coming soon'), L('এই ওষুধ আর রাখি না', 'We no longer carry it'), L('বাকি বন্ধ — আগে পুরোনো বাকি দিন', 'Credit stopped — clear old dues first')]}
                cta={L('বাতিল করে দোকানকে জানান', 'Cancel and tell the shop')}
                onSubmit={(reason) => {
                    if (s.sup_cancelOrder(cancelPo.id, reason)) setCancelPo(null);
                }}
            />

            {/* গুদামের লিস্ট — on the godown phone, or printed and ticked by hand */}
            <Drawer
                open={picking}
                onClose={() => setPicking(false)}
                title={L('গুদাম থেকে কী বের করবেন', 'What to take out of the warehouse')}
                subtitle={L(`${n(toPack.length)}টা অর্ডার: ${toPack.map((p) => p.id).join(', ')}`, `${n(toPack.length)} orders: ${toPack.map((p) => p.id).join(', ')}`)}
                footer={
                    <Button size="lg" variant="outline" className="w-full" onClick={() => printPickList(s, toPack)}>
                        <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                    </Button>
                }
            >
                <ul className="space-y-2">
                    {pickRows(s, toPack).map((r) => (
                        <li key={r.m.id} className="rounded-xl border border-line p-3">
                            <div className="flex items-baseline justify-between gap-2">
                                <b>{r.m.brand}</b>
                                <b className="tabular-nums">{fmtQty(r.base, r.m.pack)}</b>
                            </div>
                            <div className="mt-0.5 text-xs text-muted">
                                {r.lots.length ? `${L('আগে: ', 'First: ')}${r.lots.map((x) => `${L('ব্যাচ', 'batch')} ${x.batch} (${L('মেয়াদ', 'exp')} ${shortDate(x.expiry)})`).join(', ')}` : ''}
                                {r.have < r.base && <span className="font-medium text-rose-600">{r.lots.length ? ' · ' : ''}{L('গুদামে', 'In warehouse')} {r.have ? L(`শুধু ${fmtQty(r.have, r.m.pack)}`, `only ${fmtQty(r.have, r.m.pack)}`) : L('নেই', 'none')}</span>}
                            </div>
                            <div className="mt-1 text-xs text-slate-600">{r.shops.join(' · ')}</div>
                        </li>
                    ))}
                </ul>
            </Drawer>

            <FormDrawer
                open={!!dispatching}
                onClose={() => setDispatching(null)}
                title={`${partial ? L('কিছুটা পাঠান', 'Send part') : L('পাঠান', 'Send')} — ${dispatching?.id || ''}`}
                subtitle={dispatching ? pharmacyOf(s, dispatching.pharmacyId, dispatching.pharmacyName)?.name : ''}
                saveText={<><Truck className="h-4 w-4" /> {dispatching?.offApp ? L('মেমো দিয়ে পাঠান', 'Send with memo') : L('পাঠান', 'Send')}</>}
                // a line the godown cannot give is simply left out — it must not block the rest of the order
                saveDisabled={lines.some((l) => Number(l.qty) > 0 && supStockOf(sup_stock, l.medicineId) > 0 && (!l.batch || !l.expiry))}
                onSave={sendNow}
            >
                <div className="space-y-4">
                    <p className="text-sm text-muted">{L('ব্যাচ আর মেয়াদ নিজে বসেছে (আগে যেটার মেয়াদ শেষ, সেটা আগে যায়) — শুধু দেখে পাঠান।', 'Batch and expiry are filled in (first to expire goes first) — just check and send.')}{dispatching?.offApp ? L(' দোকান মেমো SMS-এ পাবে, বাকি খাতায় উঠবে।', ' The shop gets the memo by SMS, the due goes in the book.') : L(' দোকান মাল বুঝে নিলে বিল দুই দিকের খাতায় উঠবে।', ' When the shop receives, the bill goes into both books.')}</p>
                    {lines.map((l, i) => {
                        const m = medicineById(l.medicineId);
                        const have = supStockOf(sup_stock, l.medicineId);
                        const need = l.qty * unitBase(m, l.unit);
                        return (
                        <Card key={i} className="p-3">
                            <div className="mb-1 font-medium">{m?.brand} × {fmtQty(l.ordered ?? l.qty, l.unit)}</div>
                            {/* "কিছুটা পাঠান": how much of this line goes now (0 = not this time) */}
                            {partial && (
                                <Field label={L(`কতটা পাঠাবেন (${l.unit})`, `How much to send (${l.unit})`)} hint={Number(l.qty) < l.ordered ? L(`দোকান দেখবে: চেয়েছিলেন ${n(l.ordered)}, যাচ্ছে ${n(Number(l.qty) || 0)}`, `Shop will see: asked ${n(l.ordered)}, going ${n(Number(l.qty) || 0)}`) : L('পুরোটা যাচ্ছে', 'All going')} className="mb-2">
                                    <Input inputMode="numeric" value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value.replace(/\D/g, ''))} />
                                </Field>
                            )}
                            {/* short in the godown: say plainly what leaves and what is billed (mock takeStock → billSent) */}
                            <div className={`mb-2 text-xs ${have < need ? 'text-rose-600' : 'text-muted'}`}>
                                {have >= need ? L(`গুদামে ${fmtQty(have, m.pack)} আছে`, `${fmtQty(have, m.pack)} in warehouse`) : have ? L(`গুদামে শুধু ${fmtQty(have, m.pack)} — এটুকুই যাবে, বিলেও এটুকু ধরা হবে`, `Only ${fmtQty(have, m.pack)} in warehouse — only this goes and is billed`) : L('গুদামে নেই — এখন যাবে না, বিলেও ধরা হবে না; "পরে দেব" হয়ে দোকানের নামে খোলা থাকবে', 'Not in warehouse — will not go now, not billed; stays open for the shop as "Give later"')}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <Field label={L('ব্যাচ', 'Batch')}><Input value={l.batch} onChange={(e) => setLine(i, 'batch', e.target.value.toUpperCase())} /></Field>
                                <Field label={L('মেয়াদ', 'Expiry')}><Input type="date" value={l.expiry} onChange={(e) => setLine(i, 'expiry', e.target.value)} /></Field>
                            </div>
                        </Card>
                        );
                    })}
                    <Field label={L('কে নিয়ে যাবে', 'Who carries')} hint={L("তার ফোনের 'ডেলিভারি রুট'-এ উঠবে — দোকানে পৌঁছে টাকা নিলে রাতের জমায় নিজে থেকে আসবে", "It shows on their phone's 'Delivery route' — money taken at the shop comes into the night deposit by itself")}>
                        <Select value={carrier} onChange={(e) => setCarrier(e.target.value)}>
                            <option value="">{L('কেউ না — দোকান নিজে নিয়ে গেছে / কুরিয়ার', 'No one — shop took it / courier')}</option>
                            {team.map((m) => <option key={m.id} value={m.name}>{m.name} ({roleName(m.role)})</option>)}
                        </Select>
                    </Field>
                    {dispatching?.offApp && (
                        <Field label={L('এখন কত টাকা নিলেন (ঐচ্ছিক)', 'Money taken now (optional)')} hint={L(`মোট ${taka(poTotal(dispatching))} — বাকিটা দোকানের খাতায়`, `Total ${taka(poTotal(dispatching))} — the rest goes to the shop's book`)}>
                            <Input inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={L('০', '0')} />
                        </Field>
                    )}
                </div>
            </FormDrawer>
        </div>
    );
}
