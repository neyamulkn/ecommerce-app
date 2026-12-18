// "স্টক নেই" flow — one entry point from POS, Care Desk, Rx Inbox, Stock screens (chat 11 Q14–Q15).
//
//  OUT OF STOCK → কেন দরকার?
//   🔴 কাস্টমার অপেক্ষায় → কাছের ফার্মেসি (তাদের share setting মেনে) → Reserve / রোগীকে পাঠান / আমরা এনে দিই
//                          + চাহিদা রেকর্ড (হারানো বিক্রি) + Restock লিস্ট
//   🟠 আজই দরকার        → Preferred → Connected → অন্য লোকাল সাপ্লায়ার, ETA দেখে বাছাই → Offer এলে আপনি বেছে নেবেন
//   🟢 সাধারণ রিস্টক     → চাহিদা জমা → Connected সাপ্লায়ারের Feed-এ নিজে থেকে / দিনশেষের Review-তে

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    MapPin, Phone, Send, Store, Truck, Star, CheckCircle2, Clock, EyeOff, ArrowLeft, Users, PackageSearch, ClipboardCheck,
    Settings2, Bell, TrendingDown, Handshake, Replace, UserPlus, ChevronDown, Plus,
} from 'lucide-react';
import { useStore } from '../../../mock/store';
import ShelfCount, { neverEntered } from '../auto/ShelfCount';
import { MarketPrivacyFields } from '../market/MarketPrivacy';
import { NEED, SELF, SHARING, defaultPick, nearbyView, ownShop, routeFor, supplierChoices, suppliersFor } from '../../../mock/slices/network';
import NearbyMap, { ListMapToggle, toMapItem } from '../../../ui/NearbyMap';
import { etaText } from '../../../mock/slices/supplierOps';
import { PIN } from '../../../ui/mapPins';
import { kmText } from '../../../lib/geo';
import { Badge, Button, Card, Drawer, Field, Input, QtyStepper, Segmented, Select, Stat, SectionTitle, SubTabs } from '../../../ui/kit';
import { AnchoredPanel } from '../../../ui/overlays';
import { SubsRows } from '../pos/SubsList';
import { taka, fmtQty, fmtNum, fmtTime, unitBase, unitName, cx } from '../../../lib/format';

/* ====================== Out-of-stock sheet ====================== */

/** `anchor` = the tapped button → the form opens as a Popover beside it (flips by space; phone = bottom sheet).
 *  No anchor (Care Desk, add dialog, Rx scan …) or the anchor left the page → the Drawer, as before. */
export function OutOfStockSheet({ open, onClose, med, name: typed, unit: unit0, qty: qty0, customer, phone: phone0, anchor, subs = [], onSub, onCounted, returnFocus = true }) {
    if (!open) return null;
    // a name that is in no list (POS "লিস্টে নেই") → the same short form without stock / alternatives / nearby
    if (!med && typed) return <NameFlow key={typed} onClose={onClose} typed={typed} qty0={qty0} unit0={unit0} customer={customer} phone0={phone0} anchor={anchor} returnFocus={returnFocus} />;
    if (!med) return null;
    return <Flow key={med.id + String(qty0)} onClose={onClose} med={med} unit0={unit0} qty0={qty0} customer={customer} phone0={phone0} anchor={anchor} subs={subs} onSub={onSub} onCounted={onCounted} returnFocus={returnFocus} />;
}

// One short form, no "why" choice first (owner 2026-11-21: "base click ba base decision nite na hoy"):
// qty → customer (optional) → one tick "জরুরি" → one save button. The app picks the suppliers for an urgent ask;
// the cashier only changes them if he wants. A customer standing here → small link to nearby pharmacies.
const named = (c) => c && !['Walk-in', 'Walk-in Customer', 'সাধারণ কাস্টমার', '—'].includes(c);
const digitsOnly = (t) => String(t || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '');

function Flow({ onClose, med, unit0, qty0, customer, phone0, anchor, subs = [], onSub, onCounted, returnFocus }) {
    const sub = subs[0] || null;
    const [allSubs, setAllSubs] = useState(false);
    // customer box folded to one line unless we already know who it is (POS customer picked) — most walk-ins give no number
    const [custOpen, setCustOpen] = useState(() => !!(phone0 || named(customer)));
    const { stockOf, networkPharmacies, suppliers, customers = [], net_recordDemand, net_nearbyAction, sendSupplierRequest, pcRequestP2P, notify, lang } = useStore();
    const never = neverEntered(useStore(), med.id); // never entered → counting comes first
    const navigate = useNavigate();
    const [step, setStep] = useState('why'); // why | waiting
    const [unit, setUnit] = useState(unit0 || (med.sell.includes('Strip') ? 'Strip' : med.sell[0]));
    const [qty, setQty] = useState(qty0 || 1);
    const [name, setName] = useState(named(customer) ? customer : '');
    const [phone, setPhone] = useState(phone0 || '');
    const [urgent, setUrgent] = useState(false);
    const ranked = useMemo(() => suppliersFor(suppliers, med), [suppliers, med]);
    const [supIds, setSupIds] = useState(() => {
        const same = ranked.filter((s) => s.sameDay).slice(0, 3);
        return (same.length ? same : ranked.slice(0, 1)).map((s) => s.id);
    });
    const [pickSup, setPickSup] = useState(false);
    const recorded = useRef(null);
    const have = stockOf(med.id);

    // typed a known phone → the name fills itself
    const onPhone = (v) => {
        setPhone(v);
        const d = digitsOnly(v);
        const c = d.length >= 11 && customers.find((x) => x.id && digitsOnly(x.phone) === d);
        if (c && !name) setName(c.name);
    };

    const record = (needType, outcome) => {
        if (recorded.current) return recorded.current;
        recorded.current = net_recordDemand({ med, qty, unit, needType, customer: name.trim() || customer, phone, outcome });
        return recorded.current;
    };

    const chosen = ranked.filter((s) => supIds.includes(s.id));
    const save = () => {
        if (urgent) {
            const top = med.pack[0];
            const base = qty * unitBase(med, unit);
            sendSupplierRequest({ lines: [{ medicineId: med.id, unit: top.unit, qty: Math.max(1, Math.ceil(base / top.base)) }], urgent: true, needType: 'today', visibility: 'selected', supplierIds: supIds });
            record('today');
            const off = chosen.filter((s) => s.status !== 'connected').length;
            notify?.(`"${med.brand}" জরুরি — ${chosen.map((s) => s.name).join(', ')}-কে জানানো হলো${off ? ` (অ্যাপে নেই এমন ${fmtNum(off)} জনকে SMS)` : ''}। দামের প্রস্তাব এলে আপনি বাছবেন।`);
        } else {
            const r = record('normal');
            const where = r.sharedTo ? `${r.sharedTo}-এর লিস্টে যাবে` : r.held ? `আরও ${fmtNum(r.minAsks - r.asks)} জন চাইলে ${r.holdFor || 'সাপ্লায়ার'} দেখবেন` : r.self ? 'নিজে কিনবেন — নতুন কেনায় মনে করিয়ে দেবে' : 'মালিক দেখে পাঠাবেন';
            notify?.(`"${med.brand}" শর্ট লিস্টে উঠল${r.aggregated ? ' (আগের চাওয়ার সাথে যোগ হলো)' : ''} · ${where}`);
        }
        onClose();
    };

    // beside the tapped card the medicine is already in view → its name goes in the title, no strip (keeps the popup short)
    const compact = !!anchor && step === 'why';
    const title = { why: never ? `তাকে আছে? — ${med.brand}` : compact ? `চাওয়া রাখুন — ${med.brand}` : 'শর্ট লিস্টে রাখুন', waiting: 'কাছের ফার্মেসিতে খুঁজুন' }[step];

    const content = (
            <div className={compact ? 'space-y-3' : 'space-y-4'}>
                {/* medicine strip (drawer only) */}
                {!compact && <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600">
                        <PackageSearch className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="font-semibold">{med.brand}</div>
                        <div className="text-xs text-muted">
                            {med.generic} · {med.company} · আমাদের স্টক: <b className={have ? 'text-amber-700' : 'text-rose-600'}>{have ? fmtQty(have, med.pack) : 'নেই'}</b>
                        </div>
                    </div>
                    {step !== 'why' && (
                        <button onClick={() => setStep('why')} className="flex h-11 items-center gap-1 rounded-lg px-2 text-sm text-slate-600 hover:bg-slate-100">
                            <ArrowLeft className="h-4 w-4" /> বদলান
                        </button>
                    )}
                </div>}

                {/* never entered in the app (new shop, still on the paper khata) → counting this one box is the answer: open,
                    first, and the counted medicine goes straight into the cart (full-day walk 2026-11-25) */}
                {step === 'why' && have <= 0 && <ShelfCount med={med} unit0={unit0} qty0={qty0} onDone={(u, n) => (onClose(), onCounted?.(u, n))} />}

                {/* best outcome first: sell the alternative now (same generic + strength, in stock) — one tap, popup closes */}
                {/* several alternatives → all of them, 3 first (owner 2026-11-21); tap a row → cart */}
                {step === 'why' && subs.length > 1 && onSub && (
                    <div className="rounded-2xl bg-emerald-50 px-2.5 pt-2 ring-1 ring-emerald-200">
                        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-emerald-900">
                            <Replace className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden /> বিকল্প আছে {fmtNum(subs.length)}টা (একই ওষুধ) — চাপলে কার্টে
                        </div>
                        <SubsRows orig={med} subs={subs} max={allSubs ? 0 : 3} onPick={(x) => (onSub(x), onClose())} />
                        {subs.length > 3 && !allSubs && (
                            <button type="button" onClick={() => setAllSubs(true)} className="flex h-9 w-full items-center justify-center text-xs font-medium text-brand-700">
                                আরও {fmtNum(subs.length - 3)}টা দেখুন
                            </button>
                        )}
                    </div>
                )}
                {step === 'why' && subs.length === 1 && onSub && (
                    <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-2.5 ring-1 ring-emerald-200">
                        <Replace className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
                        <div className="min-w-0 flex-1 text-sm leading-tight">
                            <div className="text-[11px] text-emerald-800">বিকল্প আছে (একই ওষুধ)</div>
                            <div className="truncate font-semibold text-emerald-900">{sub.brand}</div>
                            <div className="text-[11px] text-emerald-800">
                                {(() => {
                                    const d = unitBase(sub, unit) * sub.mrp - unitBase(med, unit) * med.mrp;
                                    return Math.abs(d) < 0.01 ? 'দাম একই' : `${taka(Math.abs(d))} ${d > 0 ? 'বেশি' : 'কম'} / ${unitName(unit, lang)}`;
                                })()}
                            </div>
                        </div>
                        <Button size="sm" onClick={() => (onSub(sub), onClose())}>
                            কার্টে দিন
                        </Button>
                    </div>
                )}


                {step === 'why' && never && have <= 0 && <div className="pt-1 text-xs font-medium text-muted">তাকেও নেই? তাহলে চাওয়া রাখুন —</div>}
                {step === 'why' && (
                    <div data-tour="oos-why" className="space-y-3">
                        {/* 1. how much — always a number (default 1), so an urgent ask never reaches a supplier without a qty */}
                        <div className="grid grid-cols-[1fr_auto] gap-2">
                            <Field label="কত লাগবে?">
                                <QtyStepper size="sm" value={qty} onChange={setQty} />
                            </Field>
                            <Field label="একক">
                                <Select value={unit} onChange={(e) => setUnit(e.target.value)} className="h-10 w-28">
                                    {med.pack.map((p) => <option key={p.unit} value={p.unit}>{unitName(p.unit, lang)}</option>)}
                                </Select>
                            </Field>
                        </div>

                        {/* 2. who wants it — optional; folded to one line (owner 2026-11-21), open = phone first, name fills itself */}
                        {/* one header line that toggles; closed + filled = shows who (nothing typed is lost) */}
                        <CustomerBox open={custOpen} setOpen={setCustOpen} name={name} setName={setName} phone={phone} onPhone={onPhone} />

                        {/* 3. one tick — urgent goes to suppliers now; the app picks them */}
                        <div className={cx('rounded-xl border px-3 py-1.5', urgent ? 'border-amber-300 bg-amber-50' : 'border-line')}>
                            <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
                                <input type="checkbox" className="h-5 w-5 shrink-0 accent-amber-600" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} disabled={!ranked.length} />
                                <span className="min-w-0 leading-tight">
                                    <span className="block text-sm font-semibold text-amber-900">জরুরি — সাপ্লায়ারকে এখনই জানান</span>
                                    <span className="block text-[11px] text-muted">{!ranked.length ? 'এই কোম্পানির কোনো সাপ্লায়ার যোগ করা নেই' : urgent ? 'সাপ্লায়াররা দাম আর কখন দেবেন জানাবেন — আপনি বাছবেন' : 'টিক না দিলে শুধু লিস্টে থাকবে'}</span>
                                </span>
                            </label>
                            {urgent && (
                                <div className="mt-2 border-t border-amber-200 pt-2 text-sm">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span>
                                            যাবে: <b>{chosen.map((s) => s.name).join(', ') || '—'}</b>
                                            {chosen.some((s) => s.status !== 'connected') && <span className="text-xs text-muted"> · অ্যাপে নেই এমন জনকে SMS</span>}
                                        </span>
                                        <button type="button" onClick={() => setPickSup((v) => !v)} className="h-11 px-2 text-xs font-medium text-brand-700">
                                            {pickSup ? 'ঠিক আছে' : 'বদলান'}
                                        </button>
                                    </div>
                                    {pickSup && <SupplierPick list={ranked} ids={supIds} setIds={setSupIds} />}
                                </div>
                            )}
                        </div>

                    </div>
                )}

                {step === 'waiting' && (
                    <Nearby med={med} qty={qty} unit={unit} networkPharmacies={networkPharmacies} phone={phone} setPhone={setPhone}
                        onAct={(p, kind) => {
                            const q = qty;
                            if (kind === 'bring') pcRequestP2P({ pharmacyId: p.id, medicineId: med.id, qty: q, unit, type: 'borrow', note: `কাস্টমার অপেক্ষায় (${customer || 'সাধারণ কাস্টমার'}) — বিক্রির কাউন্টার থেকে` });
                            else net_nearbyAction({ pharmacy: p, med, qty: q, unit, kind, customer, phone });
                            onClose();
                        }}
                        onBringOurselves={() => { onClose(); navigate(`/pharmacy/stock-network?med=${med.id}`); }}
                    />
                )}
            </div>
    );

    // save button stays in the fixed footer — never scrolled away on a short screen
    const footer = step === 'why' && (
        <div className="space-y-1">
            <Button className="w-full" variant={never && have <= 0 && !urgent ? "outline" : undefined} disabled={urgent && !supIds.length} onClick={save}>
                {urgent ? <><Send className="h-4 w-4" /> রাখুন ও সাপ্লায়ারকে জানান</> : <><CheckCircle2 className="h-4 w-4" /> লিস্টে রাখুন</>}
            </Button>
            <button type="button" onClick={() => { record('waiting', 'customer_waiting'); setStep('waiting'); }} className="flex h-9 w-full items-center justify-center gap-1.5 text-sm font-medium text-brand-700">
                <MapPin className="h-4 w-4" /> কাস্টমার দাঁড়িয়ে? কাছের দোকানে খুঁজুন
            </button>
        </div>
    );

    // The short form sits beside the tapped medicine (like the line-discount box); the nearby list + map needs room → Drawer.
    return (
        <AnchoredPanel anchor={anchor} big={step !== 'why'} onClose={onClose} title={title} returnFocus={returnFocus} footer={footer || undefined}>
            {content}
        </AnchoredPanel>
    );
}

/** Who wants it — optional, folded to one line (owner 2026-11-21); open = phone first, the name fills itself. One box for both forms. */
function CustomerBox({ open, setOpen, name, setName, phone, onPhone }) {
    return (
        <div className={cx('rounded-xl border', open ? 'border-line bg-slate-50' : 'border-dashed border-line')}>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-10 w-full items-center gap-2 px-3 text-left text-sm text-brand-700">
                <UserPlus className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate leading-tight">
                    {!open && (name || phone) ? (
                        <span className="text-ink">{[name, phone].filter(Boolean).join(' · ')}</span>
                    ) : (
                        <>
                            কাস্টমারের নম্বর <span className="text-[11px] text-muted">(ঐচ্ছিক)</span>
                        </>
                    )}
                </span>
                <ChevronDown className={cx('h-4 w-4 shrink-0 transition-transform', open && 'rotate-180')} />
            </button>
            {open && (
                <div className="space-y-2 px-3 pb-3">
                    <Input autoFocus={!phone} inputMode="tel" value={phone} onChange={(e) => onPhone(e.target.value)} placeholder="মোবাইল নম্বর" aria-label="কাস্টমারের মোবাইল" className="h-10" />
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="নাম (পুরোনো কাস্টমার হলে নিজে বসে)" aria-label="কাস্টমারের নাম" className="h-10" />
                </div>
            )}
        </div>
    );
}

const NAME_UNITS = ['Box', 'Strip', 'Tablet', 'Bottle', 'Piece'];

/**
 * POS "লিস্টে নেই" → শর্ট লিস্ট: the same short form for a name in no list (owner 2026-11-28: "chaoya te jamon popup").
 * The typed name can be fixed (counter typos like "sdfdsf" never reach the list as-is), qty + unit, customer folded.
 * No stock / alternatives / urgent-to-supplier / nearby — nobody carries a name we cannot match yet. Saved through the
 * same addRequest as before (reason unknown → শর্ট লিস্টের "অচেনা নাম — মিলিয়ে দিন", later Admin review).
 */
function NameFlow({ onClose, typed, qty0, unit0, customer, phone0, anchor, returnFocus }) {
    const { addRequest, customers = [], lang } = useStore();
    const [med, setMed] = useState(typed);
    const [qty, setQty] = useState(qty0 || 1);
    const [unit, setUnit] = useState(NAME_UNITS.includes(unit0) ? unit0 : 'Strip');
    const [name, setName] = useState(named(customer) ? customer : '');
    const [phone, setPhone] = useState(phone0 || '');
    const [custOpen, setCustOpen] = useState(() => !!(phone0 || named(customer)));
    const onPhone = (v) => {
        setPhone(v);
        const d = digitsOnly(v);
        const c = d.length >= 11 && customers.find((x) => x.id && digitsOnly(x.phone) === d);
        if (c && !name) setName(c.name);
    };
    const save = () => {
        if (!med.trim()) return;
        addRequest({ medicineId: null, name: med.trim(), qty, unit, reason: 'unknown', customer: name.trim() || customer || 'Walk-in', phone: phone.trim(), urgent: false });
        onClose();
    };
    const footer = (
        <Button className="w-full" disabled={!med.trim()} onClick={save}>
            <CheckCircle2 className="h-4 w-4" /> লিস্টে রাখুন
        </Button>
    );
    return (
        <AnchoredPanel anchor={anchor} onClose={onClose} title="চাওয়া রাখুন — লিস্টে নেই" returnFocus={returnFocus} footer={footer}>
            <div className="space-y-3">
                <Field label="ওষুধ" hint="লিস্টে নেই — পরে শর্ট লিস্টে মিলিয়ে দেবেন">
                    <Input value={med} onChange={(e) => setMed(e.target.value)} aria-label="ওষুধের নাম" className="h-10" />
                </Field>
                <div className="grid grid-cols-[1fr_auto] gap-2">
                    <Field label="কত লাগবে?">
                        <QtyStepper size="sm" value={qty} onChange={setQty} />
                    </Field>
                    <Field label="একক">
                        <Select value={unit} onChange={(e) => setUnit(e.target.value)} className="h-10 w-28">
                            {NAME_UNITS.map((u) => <option key={u} value={u}>{unitName(u, lang)}</option>)}
                        </Select>
                    </Field>
                </div>
                <CustomerBox open={custOpen} setOpen={setCustOpen} name={name} setName={setName} phone={phone} onPhone={onPhone} />
            </div>
        </AnchoredPanel>
    );
}

// Big counter targets: two-line labels allowed so nothing overflows at 375px.
const BIG = 'flex min-h-12 items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-center text-[13px] font-medium leading-tight transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40';

function Nearby({ med, qty, unit, networkPharmacies, phone, setPhone, onAct, onBringOurselves }) {
    const [view, setView] = useState('list');
    const [sel, setSel] = useState(null);
    const [askPhone] = useState(!phone); // keep the field while the cashier types
    const need = qty * unitBase(med, unit);
    const shop = ownShop(networkPharmacies);
    const others = networkPharmacies.filter((p) => !p.live);
    // Sharing rules come from nearbyView only; distance is from OUR shop (the customer is standing here).
    const rows = others
        .map((p) => ({ p, view: nearbyView(p, med, need) }))
        .filter((r) => r.view)
        .map((r) => ({ ...r, it: toMapItem(r.p, { from: shop, view: r.view, price: need * med.mrp }) }))
        .sort((a, b) => Number(b.it.open) - Number(a.it.open) || Number(b.view.fresh) - Number(a.view.fresh) || a.it.distanceKm - b.it.distanceKm);
    const hidden = others.filter((p) => (p.stock?.[med.id] || 0) > 0 && p.sharing === 'none').length;
    const byId = Object.fromEntries(rows.map((r) => [r.p.id, r]));
    const act = (it, kind) => onAct({ ...byId[it.id].p, distanceKm: it.distanceKm }, kind);
    const mapActions = (it) => [
        { key: 'bring', label: 'আনিয়ে নিন', icon: Handshake, primary: true, disabled: !it.open, onClick: () => act(it, 'bring') },
        { key: 'send', label: 'কাস্টমারকে পাঠান', icon: Send, onClick: () => act(it, 'redirect') },
        it.phone && { key: 'call', label: 'কল', icon: Phone, href: `tel:${it.phone}` },
    ];

    return (
        <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>চাহিদা রেকর্ড হয়েছে — কাস্টমার অন্য জায়গা থেকে নিলেও "হারানো বিক্রি" হিসাবে থাকবে আর অর্ডারের "কিনতে হবে"-তে যোগ হয়েছে।</span>
            </div>
            {rows.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm text-muted">{fmtNum(rows.length)}টা দোকানে আছে · কাছেরটা আগে</div>
                    <ListMapToggle value={view} onChange={setView} />
                </div>
            )}
            {!rows.length && <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">কাছের কোনো ফার্মেসিতে এই ওষুধের তথ্য নেই। "আজই দরকার" দিয়ে সাপ্লায়ারকে জিজ্ঞেস করুন।</div>}
            {rows.length > 0 && askPhone && (
                <Field label="কাস্টমারের মোবাইল (ঠিকানা SMS করতে)">
                    <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
                </Field>
            )}
            {view === 'map' && rows.length > 0 && (
                <NearbyMap
                    items={rows.map((r) => r.it)}
                    center={shop}
                    me={{ lat: shop.lat, lng: shop.lng, label: 'আমাদের দোকান', kind: 'shop' }}
                    selectedId={sel}
                    onSelect={setSel}
                    actions={mapActions}
                    height={340}
                    note="দাম = গায়ের দাম (MRP) · প্রতিটা দোকান নিজে ঠিক করে কতটা দেখাবে"
                />
            )}
            {view === 'list' && rows.map(({ p, view: v, it }) => (
                <Card key={p.id} className={cx('p-3.5', !it.open && 'opacity-60')}>
                    <div className="flex items-start gap-3">
                        <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: PIN[it.status].bg }} aria-hidden />
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                                {p.name} {p.connected && <Badge tone="brand">যুক্ত</Badge>} {!it.open && <Badge>বন্ধ</Badge>}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {p.area} · <b className="text-ink">{kmText(it.distanceKm)}</b></span>
                                {it.hoursLabel && <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {it.hoursLabel}</span>}
                            </div>
                        </div>
                        <div className="text-right">
                            <div className={cx('text-sm font-semibold', v.fresh ? 'text-emerald-700' : 'text-slate-500')}>{v.fresh ? v.label : 'নিশ্চিত নয়'}</div>
                            <div className="text-[11px] text-muted">{v.fresh ? `আপডেট ${fmtNum(p.syncedMinsAgo)} মিনিট আগে` : 'অনেকক্ষণ আপডেট হয়নি'}</div>
                            <div className="text-xs tabular-nums text-muted">দাম {taka(it.price)}</div>
                        </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                        <button type="button" disabled={!it.open} onClick={() => act(it, 'bring')} className={cx(BIG, v.fresh && p.connected ? 'bg-brand-700 text-white' : 'border border-line bg-white')}>
                            <Handshake className="h-4 w-4 shrink-0" /> আনিয়ে নিন
                        </button>
                        <button type="button" onClick={() => act(it, 'redirect')} className={cx(BIG, 'bg-brand-50 text-brand-800')}>
                            <Send className="h-4 w-4 shrink-0" /> কাস্টমারকে পাঠান
                        </button>
                        <a href={`tel:${p.phone}`} className={cx(BIG, 'border border-line')}>
                            <Phone className="h-4 w-4" /> কল করুন
                        </a>
                    </div>
                    <button type="button" disabled={!it.open} onClick={() => act(it, 'reserve')} className="mt-1 flex h-11 w-full items-center justify-center text-xs text-brand-700 disabled:opacity-40">
                        {v.fresh && p.connected ? 'কাস্টমারের জন্য ধরে রাখতে বলুন' : 'আছে কি না জিজ্ঞেস করুন'}
                    </button>
                </Card>
            ))}
            {hidden > 0 && (
                <p className="flex items-center gap-1.5 text-xs text-muted">
                    <EyeOff className="h-3.5 w-3.5" /> আরও {fmtNum(hidden)}টা ফার্মেসি তাদের স্টক শেয়ার করে না — তাই দেখানো হচ্ছে না।
                </p>
            )}
            <Button variant="outline" className="w-full" onClick={onBringOurselves}>
                <Handshake className="h-4 w-4" /> আমরা নিজে এনে দিই (কিনে / বাকিতে / ধার) — স্টক নেটওয়ার্ক
            </Button>
        </div>
    );
}

/** The urgent ask's suppliers — preselected by the app (same-day first), changed only if the cashier wants. */
function SupplierPick({ list, ids, setIds }) {
    const { sup_cutoff } = useStore(); // supplier 1's own "order before X = today" rule (live ETA)
    const toggle = (id) => setIds((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
    return (
        <div className="mt-2 space-y-2">
            {list.map((s) => (
                <label key={s.id} className={cx('flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border bg-white p-2.5', ids.includes(s.id) ? 'border-brand-500' : 'border-line')}>
                    <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={ids.includes(s.id)} onChange={() => toggle(s.id)} />
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 font-medium">
                            {s.name} {s.preferred && <Star className="h-4 w-4 fill-amber-400 text-amber-400" />}
                            <Badge tone={s.status === 'connected' ? 'green' : 'slate'}>{s.status === 'connected' ? 'অ্যাপে' : 'SMS / ফোন'}</Badge>
                        </div>
                    </div>
                    <div className={cx('flex shrink-0 items-center gap-1 text-xs font-medium', s.sameDay ? 'text-emerald-700' : 'text-slate-500')}>
                        <Clock className="h-3.5 w-3.5" /> {(s.id === 1 && sup_cutoff ? etaText(sup_cutoff) : s.eta) || '—'}
                    </div>
                </label>
            ))}
            <p className="text-xs text-muted">যে আগে রাজি হন তিনিই পাবেন না — দাম, কখন আসবে, মেয়াদ দেখে আপনি বাছবেন।</p>
        </div>
    );
}

const sentNow = (req) => !!req?.sharedTo && typeof req.supplierId === 'number';

/* ====================== Requirement review (Requests page) ====================== */

/**
 * "চাহিদা যাচাই" — every open request, one line per medicine. Each line already shows where it will go (owner's rule
 * or the best supplier); change one line, or tick several and set one supplier for all, then ONE send button
 * (one request per supplier). Lines that went by themselves are shown but not ticked. "নিজে কিনব" stays on the
 * buying list; "কাছে" opens the nearby-pharmacy search for that medicine.
 */
export function RequirementReview() {
    const st = useStore();
    const { requests, medicines, suppliers, net_publishReview, net_settings } = st;
    const navigate = useNavigate();
    const open = requests.filter((r) => r.medicineId && r.status === 'requested');
    const rank = { waiting: 0, today: 1, normal: 2 };

    // One line per medicine, however many customers asked.
    const rows = Object.values(
        open.reduce((acc, r) => {
            const med = medicines.find((m) => m.id === r.medicineId);
            if (!med) return acc;
            const ev = r.events?.length ? r.events : [{ qty: r.qty, unit: r.unit, needType: r.needType || (r.urgent ? 'today' : 'normal') }];
            const g = (acc[r.medicineId] ||= { key: r.medicineId, name: r.name, med, ids: [], signals: 0, known: 0, unknown: 0, sharedTo: null, need: 'normal', pick: defaultPick(st, r, med), by: routeFor(st, med).by });
            g.ids.push(r.id);
            g.signals += ev.length;
            g.known += ev.filter((e) => e.qty).reduce((a, e) => a + e.qty * unitBase(med, e.unit || r.unit), 0);
            g.unknown += ev.filter((e) => !e.qty).length;
            g.sharedTo ||= sentNow(r) ? r.sharedTo : null;
            for (const e of ev) if (rank[e.needType || 'normal'] < rank[g.need]) g.need = e.needType;
            return acc;
        }, {}),
    ).sort((a, b) => rank[a.need] - rank[b.need]);

    const [picks, setPicks] = useState({}); // medicineId → supplier id | 'self' (only lines the owner changed)
    const pickOf = (g) => picks[g.key] ?? g.pick;
    const fresh = rows.filter((g) => !g.sharedTo).map((g) => g.key);
    const [sel, setSel] = useState(fresh);
    useEffect(() => setSel(fresh), [fresh.length]); // eslint-disable-line react-hooks/exhaustive-deps
    const chosen = rows.filter((g) => sel.includes(g.key));
    const allOn = rows.length > 0 && chosen.length === rows.length;
    const toggle = (k) => setSel((x) => (x.includes(k) ? x.filter((i) => i !== k) : [...x, k]));
    const nameOf = (p) => (p === SELF ? 'নিজে কিনব' : suppliers.find((s) => s.id === Number(p))?.name.split(' ').slice(0, 2).join(' ') || '—');

    // "Rahman Medicine: ৩ · নিজে কিনব: ১" under the button — the owner sees exactly what will happen.
    const plan = Object.entries(chosen.reduce((a, g) => ({ ...a, [pickOf(g) ?? '']: (a[pickOf(g) ?? ''] || 0) + 1 }), {})).filter(([p]) => p);
    const send = () => {
        const byReq = {};
        for (const g of chosen) for (const id of g.ids) byReq[id] = pickOf(g);
        net_publishReview(Object.keys(byReq), byReq);
        setPicks({});
    };

    if (!rows.length) return null;
    return (
        <Card className="mb-4 p-4">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold">
                    <ClipboardCheck className="h-5 w-5 text-brand-700" /> চাহিদা যাচাই ও পাঠানো
                </h3>
                <Badge tone="slate">
                    <Bell className="h-3 w-3" /> দৈনিক সারাংশ {fmtTime(net_settings.digestTime)}
                </Badge>
            </div>
            <p className="mb-3 text-xs text-muted">প্রতিটা ওষুধের পাশে কার কাছে যাবে লেখা আছে — দরকার হলে বদলান, বা কয়েকটা বেছে একসাথে সাপ্লায়ার ঠিক করুন। তারপর একবার "পাঠান"।</p>

            {/* select-all + bulk supplier */}
            <div className="mb-2 flex flex-wrap items-center gap-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 text-sm">
                    <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={allOn} onChange={() => setSel(allOn ? [] : rows.map((g) => g.key))} />
                    সব বাছুন ({fmtNum(chosen.length)}/{fmtNum(rows.length)})
                </label>
                {chosen.length > 1 && (
                    <Select
                        value=""
                        aria-label="বাছাই করা ওষুধগুলোর সাপ্লায়ার"
                        className="h-11 min-w-0 flex-1 sm:max-w-xs"
                        onChange={(e) => e.target.value && setPicks((p) => ({ ...p, ...Object.fromEntries(chosen.map((g) => [g.key, e.target.value === SELF ? SELF : Number(e.target.value)])) }))}
                    >
                        <option value="">বাছাই করা {fmtNum(chosen.length)}টা → একই সাপ্লায়ার…</option>
                        {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        <option value={SELF}>নিজে কিনে আনব</option>
                    </Select>
                )}
            </div>

            <div className="space-y-2">
                {rows.map((g) => (
                    <div key={g.key} className={cx('rounded-xl border p-3', sel.includes(g.key) ? 'border-brand-300 bg-brand-50/30' : 'border-line')}>
                        <label className="flex cursor-pointer items-start gap-3">
                            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-700" checked={sel.includes(g.key)} onChange={() => toggle(g.key)} />
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                    {NEED[g.need]?.dot} {g.name}
                                    {g.sharedTo && <Badge tone="green">নিজে থেকে গেছে · {g.sharedTo.split(' ')[0]}</Badge>}
                                    {!g.sharedTo && g.by === 'rule' && <Badge tone="slate">আপনার নিয়ম</Badge>}
                                </div>
                                <div className="text-xs text-muted">
                                    {g.med.company} · {fmtNum(g.signals)} বার চাওয়া{g.known ? ` · ${fmtQty(g.known, g.med.pack)}` : ''}{g.unknown ? ` · ${fmtNum(g.unknown)} জনের পরিমাণ জানা নেই` : ''}
                                </div>
                            </div>
                        </label>
                        <div className="mt-2 flex gap-2 pl-8">
                            <Select
                                value={String(pickOf(g) ?? '')}
                                aria-label={`${g.name} — কার কাছে যাবে`}
                                className="h-11 min-w-0 flex-1"
                                onChange={(e) => {
                                    setPicks((p) => ({ ...p, [g.key]: e.target.value === SELF ? SELF : Number(e.target.value) }));
                                    if (!sel.includes(g.key)) toggle(g.key);
                                }}
                            >
                                {pickOf(g) == null && <option value="">— সাপ্লায়ার বাছুন —</option>}
                                {supplierChoices(suppliers, g.med).map((s) => (
                                    <option key={s.id} value={String(s.id)}>{s.preferred ? '★ ' : ''}{s.name}{s.status !== 'connected' ? ' (SMS)' : ''}</option>
                                ))}
                                <option value={SELF}>নিজে কিনে আনব</option>
                            </Select>
                            <button type="button" onClick={() => navigate(`/pharmacy/stock-network?med=${g.key}`)} className="flex h-11 shrink-0 items-center gap-1 rounded-xl border border-line px-3 text-sm text-slate-700 hover:bg-slate-50" title="কাছের ফার্মেসিতে খুঁজুন">
                                <MapPin className="h-4 w-4" /> কাছে
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Button className="w-full sm:w-auto" disabled={!chosen.length || !plan.length} onClick={send}>
                    <Send className="h-4 w-4" /> পাঠান ({fmtNum(chosen.length)})
                </Button>
                {plan.length > 0 && <span className="text-xs text-muted">{plan.map(([p, c]) => `${nameOf(p)}: ${fmtNum(c)}টা`).join(' · ')}</span>}
            </div>
            <p className="mt-2 text-xs text-muted">প্রতিটা সাপ্লায়ার একটা করে লিস্ট পাবে। দাম এলে "কেনার অর্ডার"-এ তুলনা করে বাছবেন।</p>
        </Card>
    );
}

/* ====================== Lost demand (Requests page) ====================== */

export function LostDemand({ compact } = {}) {
    const { requests, medicines } = useStore();
    const stats = useMemo(() => {
        let signals = 0;
        let redirected = 0;
        let value = 0;
        const top = {};
        for (const r of requests) {
            if (r.status === 'substituted' || r.status === 'sold' || r.adHoc) continue; // an alternative / the item itself was sold — not a lost sale
            const med = medicines.find((m) => m.id === r.medicineId);
            const ev = r.events?.length ? r.events : [{ qty: r.qty, unit: r.unit }];
            signals += ev.length;
            redirected += ev.filter((e) => e.outcome === 'customer_waiting').length;
            if (med) value += ev.reduce((a, e) => a + (e.qty || 1) * unitBase(med, e.unit || r.unit) * med.mrp, 0);
            top[r.name] = (top[r.name] || 0) + ev.length;
        }
        return { signals, redirected, value, top: Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 3) };
    }, [requests, medicines]);
    // Requests page: one quiet line instead of four big boxes (the list is the job; this is just the reminder)
    if (compact)
        return stats.signals ? (
            <p className="mb-3 flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <TrendingDown className="h-4 w-4 shrink-0" />
                <span>
                    {fmtNum(stats.signals)} বার চেয়ে পাননি — আনুমানিক <b>{taka(Math.round(stats.value))}</b> বিক্রি হারিয়েছে
                </span>
            </p>
        ) : null;
    return (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="স্টক নেই — চাওয়া হয়েছে" value={fmtNum(stats.signals)} icon={Users} />
            <Stat label="কাস্টমার অপেক্ষায় ছিলেন" value={fmtNum(stats.redirected)} tone="red" icon={TrendingDown} />
            <Stat label="আনুমানিক হারানো বিক্রি" value={taka(Math.round(stats.value))} tone="amber" />
            <Stat label="সবচেয়ে বেশি চাওয়া" value={stats.top[0]?.[0] ?? '—'} hint={stats.top.slice(1).map((t) => t[0]).join(', ')} className="col-span-2 md:col-span-1" />
        </div>
    );
}

/* ====================== Network settings ====================== */

export function NetworkSettingsButton() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button variant="outline" onClick={() => setOpen(true)}>
                <Settings2 className="h-4 w-4" /> সেটিং
            </Button>
            <NetworkSettingsSheet open={open} onClose={() => setOpen(false)} />
        </>
    );
}

/** On the শর্ট লিস্ট page (owner 2026-11-24): only the শর্ট লিস্ট's own settings; the shop's privacy stays in সেটিংস. */
export function NetworkSettingsSheet({ open, onClose }) {
    return (
        <Drawer open={open} onClose={onClose} title="শর্ট লিস্ট সেটিং">
            <div className="space-y-5">
                <ShortListSettingsFields />
                <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-line">
                    কাছের দোকান আর সাপ্লায়াররা আপনার কী দেখবে —{' '}
                    <Link to="/pharmacy/settings?sec=network" className="font-semibold text-brand-700 underline">
                        সেটিংস → নেটওয়ার্ক ও প্রাইভেসি
                    </Link>
                </p>
            </div>
        </Drawer>
    );
}

/** Where a শর্ট লিস্ট request goes and when the shop hears about it — used in the drawer and in সেটিংস. */
export function ShortListSettingsFields() {
    const { net_settings: s, net_setSettings } = useStore();
    return (
        <div className="space-y-5">
            <div>
                <SectionTitle>কোন সাপ্লায়ার পাবে</SectionTitle>
                {/* ONE rule (owner 2026-11-24): "who brings it" is set only in অটো অর্ডার — company first, a medicine
                    can differ — and the same rule routes the শর্ট লিস্ট requests and the low-stock signals. */}
                <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm ring-1 ring-line">
                    কোন কোম্পানি বা ওষুধ কোন সাপ্লায়ার আনবেন — এক জায়গায় সেট করুন:{' '}
                    <Link to="/pharmacy/auto-order" className="font-semibold text-brand-700 underline">
                        অটো অর্ডার
                    </Link>
                </p>
                {/* owner 2026-11-20: "koto qty hole supplier dekte parbe" — one ask must not flood the supplier's feed */}
                <Field label="শর্ট লিস্টের রিকোয়েস্ট" hint="অ্যাপে নেই এমন সাপ্লায়ারকে সবসময় আপনি পাঠাবেন (SMS / ফোন)" className="mt-3">
                    <Segmented value={s.requestMode || 'auto'} onChange={(v) => net_setSettings({ requestMode: v })} options={[{ value: 'auto', label: 'অটো যাবে' }, { value: 'manual', label: 'আমি দেখে পাঠাব' }]} />
                </Field>
                <Field label="কতবার চাইলে সাপ্লায়ার জানবে" hint="স্টক একদম শেষ হলে বা জরুরি টিক দিলে সাথে সাথে দেখবেন" className="mt-3">
                    <Segmented
                        value={String(s.minAsks ?? 2)}
                        onChange={(v) => net_setSettings({ minAsks: Number(v) })}
                        options={[
                            { value: '1', label: '১ বার' },
                            { value: '2', label: '২ বার' },
                            { value: '3', label: '৩ বার' },
                        ]}
                    />
                </Field>
                <Field label="আমার সাপ্লায়ার ছাড়া অন্যদের কাছে" hint="অটো অর্ডারে যে ওষুধে কোনো সাপ্লায়ার বাছা নেই, সেগুলো" className="mt-3">
                    <Segmented value={s.publishPublic} onChange={(v) => net_setSettings({ publishPublic: v })} options={[{ value: 'manual', label: 'আমি দেখে পাঠাব' }, { value: 'auto', label: 'অটো পাঠাবে' }]} />
                </Field>
            </div>
            <div>
                <SectionTitle>নোটিফিকেশন</SectionTitle>
                <Toggle label="জরুরি হলে সাথে সাথে জানাবে" hint="কাস্টমার দাঁড়িয়ে আছে বা জরুরি টিক দেওয়া" on={s.urgentInstant} onChange={(v) => net_setSettings({ urgentInstant: v })} />
                <Field label="বাকিগুলোর সারাংশ — দিনে একবার" className="mt-3">
                    <Select value={s.digestTime} onChange={(e) => net_setSettings({ digestTime: e.target.value })}>
                        {['12:00', '15:00', '18:00', '21:00'].map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
                    </Select>
                </Field>
            </div>
        </div>
    );
}

/**
 * সেটিংস → নেটওয়ার্ক ও প্রাইভেসি — the full set, three short tabs: what nearby shops / patients see of my stock ·
 * what suppliers see of my shop · the শর্ট লিস্ট's own settings (the same fields as its drawer).
 */
export function NetworkSettingsFields() {
    const { net_settings: s, net_setSettings } = useStore();
    const [tab, setTab] = useState('near');
    return (
            <div className="space-y-4">
                <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900 ring-1 ring-emerald-200">সব আগে থেকেই ঠিক করা আছে — দরকার হলেই বদলান।</p>
                <SubTabs
                    aria-label="নেটওয়ার্ক সেটিং"
                    value={tab}
                    onChange={setTab}
                    items={[
                        { value: 'near', label: 'কাছের দোকান' },
                        { value: 'supplier', label: 'সাপ্লায়ার' },
                        { value: 'short', label: 'শর্ট লিস্ট' },
                    ]}
                />
                {tab === 'near' && (
                <div>
                    <SectionTitle>আমার স্টক কাছের ফার্মেসি / রোগী কতটা দেখবে</SectionTitle>
                    <div className="space-y-2">
                        {SHARING.map((o) => (
                            <label key={o.value} className={cx('flex cursor-pointer items-start gap-3 rounded-xl border p-3', s.sharing === o.value ? 'border-brand-500 bg-brand-50/50' : 'border-line')}>
                                <input type="radio" name="sharing" className="mt-1 h-4 w-4 accent-brand-700" checked={s.sharing === o.value} onChange={() => net_setSettings({ sharing: o.value })} />
                                <div>
                                    <div className="font-medium">{o.label} {o.value === 'availability' && <Badge tone="brand">ডিফল্ট</Badge>}</div>
                                    <div className="text-xs text-muted">{o.hint}</div>
                                </div>
                            </label>
                        ))}
                    </div>
                </div>
                )}
                {tab === 'supplier' && (
                <div>
                    <SectionTitle>সাপ্লায়াররা আমার দোকানের কী দেখবে</SectionTitle>
                    <MarketPrivacyFields />
                </div>
                )}
                {tab === 'short' && <ShortListSettingsFields />}
            </div>
    );
}

/**
 * Company rules (owner 2026-11-24): a real shop has 50–100 companies, so the list shows only the ones the owner set
 * (+ "কোম্পানি যোগ করুন"); the rest is one folded line — the app picks whoever usually brings it — with "সব দেখুন".
 * "৯টা ওষুধ ›" opens that company's medicines (switch per medicine, own limit) via onOpenCompany.
 */
export function SupplierRules({ onOpenCompany }) {
    const { medicines, suppliers, net_settings, net_setRule, notify } = useStore();
    const rules = net_settings.rules || {};
    const companies = Object.entries(medicines.filter((m) => !m.archived).reduce((a, m) => ({ ...a, [m.company]: (a[m.company] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
    const mine = companies.filter(([c]) => rules[c]);
    const rest = companies.filter(([c]) => !rules[c]);
    const [showRest, setShowRest] = useState(false);
    const [adding, setAdding] = useState(false);
    const change = (company, v) => {
        if (!v) net_setRule(company, null);
        else if (v === SELF) net_setRule(company, { supplierId: SELF });
        else net_setRule(company, { supplierId: Number(v) });
        notify(`${company}-এর নিয়ম সেভ হয়েছে`);
    };
    const card = (company, count) => {
        const rule = rules[company];
        const auto = suppliersFor(suppliers, { company })[0];
        return (
            <div key={company} className={cx('rounded-xl border p-3', rule ? 'border-brand-300 bg-brand-50/30' : 'border-line')}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                    <b>{company}</b>
                    {onOpenCompany ? (
                        <button type="button" onClick={() => onOpenCompany(company)} className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-brand-700 hover:bg-brand-50" title="এই কোম্পানির ওষুধ আলাদা করে বদলান">
                            {fmtNum(count)}টা ওষুধ ›
                        </button>
                    ) : (
                        <span className="text-xs text-muted">{fmtNum(count)}টা ওষুধ</span>
                    )}
                </div>
                <Select value={rule ? String(rule.supplierId) : ''} aria-label={`${company} — কে আনবে`} onChange={(e) => change(company, e.target.value)}>
                    <option value="">অ্যাপ বাছবে{auto ? ` — ${auto.name.split(' ').slice(0, 2).join(' ')}` : ''}</option>
                    {supplierChoices(suppliers, { company }).map((x) => (
                        <option key={x.id} value={String(x.id)}>
                            {x.name}
                            {x.companies.includes(company) ? '' : ' — এই কোম্পানি রাখে না'}
                        </option>
                    ))}
                    <option value={SELF}>নিজে কিনে আনব</option>
                </Select>
            </div>
        );
    };
    return (
        <div className="space-y-2">
            {mine.length > 0 ? mine.map(([c, n]) => card(c, n)) : <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">এখনো নিজে কিছু বসাননি — সব কোম্পানির সাপ্লায়ার অ্যাপ বাছছে।</p>}
            {adding ? (
                <div className="rounded-xl border border-brand-300 p-3">
                    <Select
                        autoFocus
                        value=""
                        aria-label="কোন কোম্পানি"
                        onChange={(e) => {
                            if (!e.target.value) return;
                            const c = e.target.value;
                            const auto = suppliersFor(suppliers, { company: c })[0];
                            net_setRule(c, auto ? { supplierId: auto.id } : { supplierId: SELF });
                            notify(`${c} যোগ হলো — এখন সাপ্লায়ার বদলান`);
                            setAdding(false);
                        }}
                    >
                        <option value="">কোন কোম্পানি — বাছুন</option>
                        {rest.map(([c, n]) => (
                            <option key={c} value={c}>
                                {c} — {fmtNum(n)}টা ওষুধ
                            </option>
                        ))}
                    </Select>
                    <button type="button" onClick={() => setAdding(false)} className="mt-1 min-h-9 text-sm text-muted">
                        বাদ দিন
                    </button>
                </div>
            ) : (
                rest.length > 0 && (
                    <Button variant="outline" className="w-full" onClick={() => setAdding(true)}>
                        <Plus className="h-4 w-4" /> কোম্পানি যোগ করুন
                    </Button>
                )
            )}
            {rest.length > 0 && (
                <div className="rounded-xl bg-slate-50 ring-1 ring-line">
                    <button type="button" onClick={() => setShowRest((v) => !v)} aria-expanded={showRest} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm">
                        <span className="min-w-0 flex-1">
                            বাকি <b>{fmtNum(rest.length)}টা</b> কোম্পানি: অ্যাপ নিজে বাছে — যার কাছ থেকে সাধারণত কেনেন
                        </span>
                        <span className="shrink-0 font-semibold text-brand-700">{showRest ? 'লুকান' : 'সব দেখুন'}</span>
                    </button>
                    {showRest && <div className="space-y-2 p-2 pt-0">{rest.map(([c, n]) => card(c, n))}</div>}
                </div>
            )}
        </div>
    );
}

function Toggle({ label, hint, on, onChange }) {
    return (
        <button type="button" onClick={() => onChange(!on)} className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left">
            <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{label}</div>
                {hint && <div className="text-xs text-muted">{hint}</div>}
            </div>
            <span className={cx('relative h-6 w-11 shrink-0 rounded-full transition', on ? 'bg-brand-600' : 'bg-slate-300')}>
                <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', on ? 'left-[22px]' : 'left-0.5')} />
            </span>
        </button>
    );
}

/** Small helper so other screens can open the flow with one line. */
export function useOutOfStock({ returnFocus } = {}) {
    const [state, setState] = useState(null);
    const sheet = <OutOfStockSheet open={!!state} onClose={() => setState(null)} returnFocus={returnFocus} {...(state || {})} />;
    // args.anchor (optional) = the tapped element → opens as a popover beside it
    return [(args) => setState(args), sheet];
}

/**
 * "কোম্পানি ধরে সাপ্লায়ার" — the company level of the ONE "who brings it" rule (owner 2026-11-24). Shown inside
 * অটো অর্ডার above the per-medicine list; a medicine's own choice there wins over its company's.
 */
export function CompanyRules({ onOpenCompany }) {
    return <SupplierRules onOpenCompany={onOpenCompany} />;
}
