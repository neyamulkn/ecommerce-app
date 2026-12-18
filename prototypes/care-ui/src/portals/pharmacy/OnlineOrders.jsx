// Online Orders (Pro) — patient app orders to Shifa: new → accepted → preparing → ready / out_for_delivery → delivered (or rejected).
// Stock is deducted only when the order is handed over (Ready / Dispatch) via completeSale.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, Bike, Store, CheckCircle2, XCircle, Package, Truck, Settings2, FileText, MapPin, Plus, X, Phone, ShoppingCart, Users } from 'lucide-react';
import { useStore, reservedIn } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { shopOf } from '../../lib/shop';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, Select, ChipTabs, Stat, DetailDrawer, FormPopover, StatusBadge, LinkButton, statusLabel } from '../../ui/kit';
import { taka, unitBase, fmtQty, fmtNum, fmtTime, fmtDate, isToday, cx, minsBn } from '../../lib/format';
import { PhotoOrders } from './flows/Connections';
import { LocationSheet } from './FirstDay';

// Page-specific labels on top of the shared STATUS_LABELS.
const STATUS_MAP = {
    new: { bn: 'নতুন', en: 'New', tone: 'red' },
    quote: { bn: 'রোগীর উত্তরের অপেক্ষা', en: 'Waiting for patient', tone: 'amber' },
    ready: { bn: 'পিকআপের জন্য তৈরি', en: 'Ready for pickup', tone: 'violet' },
    out_for_delivery: { bn: 'ডেলিভারিতে', en: 'Out for delivery', tone: 'violet' },
    rejected: { bn: 'বাতিল', en: 'Rejected', tone: 'slate' },
};
const statusText = (s, lang) => (STATUS_MAP[s] ? (lang === 'en' ? STATUS_MAP[s].en : STATUS_MAP[s].bn) : statusLabel(s, lang));
const EMPTY = {
    new: { title: 'এখনো কোনো অনলাইন অর্ডার নেই', text: 'রোগী অ্যাপ থেকে অর্ডার করলে এখানে আসবে, সাথে নোটিফিকেশন পাবেন।' },
    active: { title: 'এখন কোনো চলমান অর্ডার নেই', text: 'নতুন অর্ডার নিলে সেটি প্যাক ও ডেলিভারি পর্যন্ত এখানে থাকবে।' },
    done: { title: 'এখনো কোনো অর্ডার শেষ হয়নি', text: 'ডেলিভারি হওয়া বা বাতিল হওয়া অর্ডার এখানে জমা থাকবে।' },
};
/** Pickup orders are paid at the counter — "ক্যাশ অন ডেলিভারি" there confused the field test (2026-11-23). */
const payWord = (o) => (o.payment === 'COD' ? (o.delivery === 'pickup' ? 'দোকানে নগদ' : 'ক্যাশ অন ডেলিভারি') : o.payment);
const FLOW = ['new', 'accepted', 'preparing', 'dispatch', 'delivered'];
const digits = (s) => (s || '').replace(/\D/g, '');
// A patient is waiting: a new order should be answered within this many minutes (amber at half, red after).
const ANSWER_MIN = 10;
const waitMin = (o) => Math.max(0, Math.round((Date.now() - new Date(o.at)) / 60000));
const STEP_BN = { new: 'অর্ডার এসেছে', quote: 'বদলানো কার্ট পাঠানো', accepted: 'নেওয়া হয়েছে', preparing: 'প্যাক শুরু', ready: 'পিকআপের জন্য তৈরি', out_for_delivery: 'রাইডারের হাতে', delivered: 'ডেলিভারি হয়েছে', rejected: 'বাতিল', cancelled: 'রোগী বাতিল করেছেন' };
export const DEFAULT_RIDERS = [{ name: 'Rakib (দোকানের রাইডার)', phone: '01711-000441' }];

function useOrderMath() {
    const store = useStore();
    const { medicineById, stockOf } = store;
    return (o) => {
        const lines = o.lines.map((l) => {
            const med = medicineById(l.medicineId);
            const base = l.qty * unitBase(med, l.unit);
            // What is free for THIS order: shelf stock minus what others were promised (other accepted orders, "তুলে রাখা").
            const res = reservedIn(store, l.medicineId).rows.filter((r) => r.id !== o.id).reduce((a, r) => a + r.qty, 0);
            const have = o.invoiceId ? stockOf(l.medicineId) : Math.max(0, stockOf(l.medicineId) - res);
            return { ...l, med, base, have, ok: have >= base, amount: Math.round(base * med.mrp) };
        });
        const sub = lines.reduce((a, l) => a + l.amount, 0);
        return { lines, sub, total: sub + (o.deliveryCharge || 0), allOk: lines.every((l) => l.ok), profit: Math.round(lines.reduce((a, l) => a + l.base * (l.med.mrp - l.med.cost), 0)) };
    };
}

export default function OnlineOrders() {
    const { orders, patients, pc_delivery, setOrderStatus, placeOrder, notify, L, stk_settings } = useStore();
    // no area yet → nearby patients cannot find the shop; ask right here (owner 2026-11-24, "ask when needed")
    const noArea = !stk_settings?.profile?.location?.area && !stk_settings?.profile?.address;
    const [areaOpen, setAreaOpen] = useState(false);
    const math = useOrderMath();
    const [tab, setTab] = useState('new');
    const [openId, setOpenId] = useState(null);
    const mine = orders.filter((o) => o.pharmacyId === 'shifa');
    const groups = {
        // oldest first — the one waiting longest is answered first
        new: mine.filter((o) => o.status === 'new').sort((a, b) => a.at.localeCompare(b.at)),
        active: mine.filter((o) => ['quote', 'accepted', 'preparing', 'ready', 'out_for_delivery'].includes(o.status)),
        done: mine.filter((o) => ['delivered', 'rejected', 'cancelled'].includes(o.status)),
    };
    // the waiting minutes on new orders move by themselves
    const [, tick] = useState(0);
    useEffect(() => {
        if (!groups.new.length) return undefined;
        const t = setInterval(() => tick((x) => x + 1), 30000);
        return () => clearInterval(t);
    }, [groups.new.length]);

    // Auto-accept: only orders that are fully in stock.
    useEffect(() => {
        if (!pc_delivery.autoAccept) return;
        const ready = groups.new.filter((o) => math(o).allOk);
        if (!ready.length) return;
        ready.forEach((o) => setOrderStatus(o.id, 'accepted'));
        notify(`${fmtNum(ready.length)}টি অর্ডার নিজে থেকে নেওয়া হয়েছে`, 'info');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pc_delivery.autoAccept, groups.new.length]);

    const demoOrder = () =>
        placeOrder({
            patientId: 'pt2', pharmacyId: 'shifa', delivery: 'home', address: 'Block C, Road 7, Mirpur 11', payment: 'bKash', deliveryCharge: pc_delivery.charge,
            // Azithrocin (8) is not in the shop's stock → shows the real-life case: send what we have, patient confirms
            lines: [{ medicineId: 1, unit: 'Strip', qty: 2 }, { medicineId: 11, unit: 'Strip', qty: 1 }, { medicineId: 6, unit: 'Tablet', qty: 10 }, { medicineId: 8, unit: 'Strip', qty: 1 }],
        });

    const todayRevenue = mine.filter((o) => o.status === 'delivered' && isToday(o.at)).reduce((a, o) => a + math(o).total, 0);

    return (
        <div>
            <PageHeader
                title="অনলাইন অর্ডার"
                en="Online Orders"
                subtitle={L('রোগীর অ্যাপ থেকে আসা অর্ডার — হোম ডেলিভারি বা পিকআপ', 'Orders from the patient app')}
                actions={
                    <>
                        <Button variant="outline" onClick={demoOrder}><Plus className="h-4 w-4" /> {L('ডেমো অর্ডার', 'Demo order')}</Button>
                        <Button variant="ghost" onClick={() => setTab('settings')}><Settings2 className="h-4 w-4" /> {L('ডেলিভারি সেটিং', 'Delivery settings')}</Button>
                    </>
                }
            />
            {noArea && (
                <button type="button" onClick={() => setAreaOpen(true)} className="mb-4 flex min-h-14 w-full items-center gap-3 rounded-2xl bg-amber-50 px-3 py-2 text-left ring-1 ring-amber-200">
                    <MapPin className="h-5 w-5 shrink-0 text-amber-700" />
                    <span className="min-w-0 flex-1 text-sm text-amber-900">
                        <b>{L('দোকানের এলাকা দিন', 'Add your shop area')}</b>
                        <span className="block text-xs">{L('এলাকা না দিলে কাছের রোগী অ্যাপে আপনার দোকান খুঁজে পাবে না — ১ মিনিট।', 'Without it nearby patients cannot find you — 1 minute.')}</span>
                    </span>
                </button>
            )}
            {areaOpen && <LocationSheet onClose={() => setAreaOpen(false)} />}
            <HowItWorks
                id="ph-online-orders"
                steps={[
                    { icon: ShoppingCart, t: 'অর্ডার এল' },
                    { icon: Package, t: 'কম হলে কার্ট বদলান' },
                    { icon: Users, t: 'রোগী রাজি হন' },
                    { icon: Truck, t: 'প্যাক ও ডেলিভারি' },
                ]}
                note="সব ওষুধ থাকলে সরাসরি “অর্ডার নিন”। স্টক কমে রাইডারকে দিলে বা পিকআপের জন্য তৈরি করলে — তার আগে নয়।"
            />
            <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
                <Stat label={L('নতুন', 'New')} value={fmtNum(groups.new.length)} tone="red" />
                <Stat label={L('চলমান', 'Active')} value={fmtNum(groups.active.length)} tone="amber" />
                <Stat label={L('আজ ডেলিভারি', 'Delivered today')} value={taka(todayRevenue)} tone="green" />
            </div>
            <BusySwitch />
            <PhotoOrders />
            <ChipTabs
                aria-label={L('অর্ডারের ধাপ', 'Order stage')}
                items={[
                    { value: 'new', label: L('নতুন', 'New'), count: fmtNum(groups.new.length) },
                    { value: 'active', label: L('চলমান', 'Active'), count: fmtNum(groups.active.length) },
                    { value: 'done', label: L('শেষ', 'Done'), count: fmtNum(groups.done.length) },
                    { value: 'settings', label: L('সেটিং', 'Settings') },
                ]}
                value={tab}
                onChange={setTab}
            />

            {tab !== 'settings' && (
                <>
                    {!groups[tab].length && (
                        <Card>
                            <EmptyState
                                icon={Globe}
                                title={EMPTY[tab].title}
                                text={EMPTY[tab].text}
                                actionLabel={tab === 'new' ? 'দোকানের প্রোফাইল দেখুন' : undefined}
                                to={tab === 'new' ? '/pharmacy/settings' : undefined}
                                action={tab !== 'new' ? <LinkButton onClick={() => setTab('new')}>নতুন অর্ডার দেখুন</LinkButton> : undefined}
                            />
                            {tab === 'new' && (
                                <div className="-mt-8 pb-6 text-center">
                                    <LinkButton onClick={demoOrder}>অথবা একটি ডেমো অর্ডার আনুন</LinkButton>
                                </div>
                            )}
                        </Card>
                    )}
                    <div className="grid gap-2 md:grid-cols-2">
                        {groups[tab].map((o) => {
                            const p = patients.find((x) => x.id === o.patientId);
                            const m = math(o);
                            return (
                                <button key={o.id} className="text-left" onClick={() => setOpenId(o.id)}>
                                    <Card className="p-3.5 hover:border-brand-500">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="font-medium">{o.id} · {p?.name}</div>
                                                <div className="text-xs text-muted">
                                                    {isToday(o.at) ? fmtTime(o.at) : fmtDate(o.at)} · {fmtNum(o.lines.length)}টি ওষুধ · {payWord(o)}
                                                </div>
                                                {o.status === 'new' && (
                                                    <div className={cx('mt-0.5 text-xs font-semibold', waitMin(o) >= ANSWER_MIN ? 'text-rose-700' : waitMin(o) >= ANSWER_MIN / 2 ? 'text-amber-700' : 'text-emerald-700')}>
                                                        রোগী {minsBn(waitMin(o))} ধরে অপেক্ষায়{waitMin(o) >= ANSWER_MIN ? ' — এখনই উত্তর দিন' : ''}
                                                    </div>
                                                )}
                                            </div>
                                            <StatusBadge status={o.status} map={STATUS_MAP} />
                                        </div>
                                        <div className="mt-2 flex items-center justify-between text-sm">
                                            <span className="flex items-center gap-1.5 text-slate-600">
                                                {o.delivery === 'home' ? <Bike className="h-4 w-4" /> : <Store className="h-4 w-4" />}
                                                {o.delivery === 'home' ? 'হোম ডেলিভারি' : 'পিকআপ'}
                                                {o.rxId && <Badge tone="blue">Rx</Badge>}
                                                {!m.allOk && ['new', 'accepted', 'preparing'].includes(o.status) && <Badge tone="red">স্টকে কম</Badge>}
                                            </span>
                                            <span className="font-semibold tabular-nums">{taka(m.total)}</span>
                                        </div>
                                    </Card>
                                </button>
                            );
                        })}
                    </div>
                </>
            )}

            {tab === 'settings' && <DeliverySettings />}
            {openId && <OrderSheet id={openId} onClose={() => setOpenId(null)} />}
        </div>
    );
}

function OrderSheet({ id, onClose }) {
    const myShop = shopOf(useStore()); // this shop's own name / address (Settings → profile)
    const { orders, patients, prescriptions, doctors, customers, setOrderStatus, completeSale, pcRejectOrder, pcPatchOrder, pcSendPartial, pat_confirmQuote, pc_delivery, sales_codCollected, sales_recordDispensing, session, notify, lang } = useStore();
    const math = useOrderMath();
    const [reason, setReason] = useState('ওষুধ স্টকে নেই');
    const riders = pc_delivery?.riders?.length ? pc_delivery.riders : DEFAULT_RIDERS;
    const [rider, setRider] = useState(0);
    const o = orders.find((x) => x.id === id);
    if (!o) return null;
    const p = patients.find((x) => x.id === o.patientId);
    const forP = o.forPatientId && patients.find((x) => x.id === o.forPatientId);
    const rx = o.rxId && prescriptions.find((r) => r.id === o.rxId);
    const doc = rx && doctors.find((d) => d.id === rx.doctorId);
    const m = math(o);
    const step = ['rejected', 'cancelled'].includes(o.status) ? -1 : o.status === 'quote' ? 0 : ['ready', 'out_for_delivery'].includes(o.status) ? 3 : FLOW.indexOf(o.status);

    const handOver = () => {
        if (!m.allOk) return notify('সব ওষুধ স্টকে নেই — কাছের ফার্মেসি থেকে আনুন বা রোগীর সাথে কথা বলুন', 'error');
        const cust = customers.find((c) => c.id !== 0 && digits(c.phone) === digits(p?.phone));
        // Cash on delivery: nothing is received yet at hand-over → the bill waits as "COD বাকি" until delivered.
        const cod = o.payment === 'COD';
        const khata = o.payment === 'due'; // guardian's khata — settled monthly, nothing received now
        const inv = completeSale({
            lines: m.lines.map((l) => ({ medicineId: l.medicineId, baseQty: l.base })),
            customerId: cust?.id ?? 0, method: cod ? 'COD' : o.payment, paid: cod || khata ? 0 : m.total, total: m.total, profit: m.profit, codPending: cod,
            rxId: o.rxId, note: `Online order ${o.id}`,
        });
        // DGDA dispensing register: Rx-only / controlled lines sold online are entered just like at the counter.
        const rxLines = m.lines.filter((l) => l.med?.rx || l.med?.controlled);
        if (rxLines.length)
            sales_recordDispensing(
                rxLines.map((l) => ({
                    invoiceId: inv, medicineId: l.medicineId, qty: l.qty, unit: l.unit, baseQty: l.base,
                    patientName: (forP || p)?.name || 'Online', patientPhone: p?.phone || '',
                    prescriber: doc?.name || '—', prescriberReg: doc?.bmdc || '—', rxRef: rx?.code || (o.rxId ? o.rxId : '—'), rxId: o.rxId || null,
                    controlled: !!l.med?.controlled, ...(!o.rxId ? { noRx: true, noRxReason: 'অনলাইন অর্ডার — প্রেসক্রিপশন দেওয়া হয়নি', category: l.med?.category } : {}),
                    pharmacist: session?.userName || 'Hasan Ali', via: 'online', orderId: o.id,
                })),
            );
        const r = o.delivery === 'home' ? riders[rider] : null;
        pcPatchOrder(o.id, { invoiceId: inv, status: o.delivery === 'home' ? 'out_for_delivery' : 'ready', ...(r ? { rider: { name: r.name, phone: r.phone } } : {}) });
        // app users get a free notification (no SMS — owner's SMS rule); the tracking link shows the rider's number
        notify(o.delivery === 'home' ? `${r?.name || 'রাইডার'}-কে দেওয়া হয়েছে — রোগী নম্বর দেখতে পাচ্ছেন (${inv})` : `পিকআপের জন্য তৈরি — রোগীকে অ্যাপে জানানো হয়েছে (${inv})`);
    };

    // Not everything in stock → a changed cart for the patient to confirm (instead of rejecting the whole order).
    const partial = m.lines
        .map((l) => {
            const per = l.base / l.qty; // base units in one ordered unit
            const qty = l.ok ? l.qty : Math.floor(l.have / per);
            return { l, qty, amount: Math.round(qty * per * l.med.mrp) };
        })
        .filter((x) => x.qty > 0);
    const sendPartial = () => {
        const short = m.lines.filter((l) => !l.ok).map((l) => {
            const got = partial.find((x) => x.l.medicineId === l.medicineId);
            return got ? `${l.med.brand} ${fmtNum(got.qty)}টা আছে (চেয়েছিলেন ${fmtNum(l.qty)})` : `${l.med.brand} নেই`;
        });
        pcSendPartial(o.id, partial.map((x) => ({ medicineId: x.l.medicineId, unit: x.l.unit, qty: x.qty })), partial.reduce((a, x) => a + x.amount, 0) + (o.deliveryCharge || 0), `${short.join('; ')}। বাকিগুলো দিয়ে পাঠাব — রাজি থাকলে কনফার্ম করুন।`);
    };

    const footer =
        o.status === 'new' ? (
            <div className="space-y-2">
            {/* short on stock: send what we have for the patient to confirm — better than a flat "no" */}
            {!m.allOk && partial.length > 0 && (
                <Button size="lg" variant="soft" className="w-full" onClick={sendPartial}>
                    <Package className="h-4 w-4" /> যা আছে তা দিয়ে কার্ট পাঠান · {taka(partial.reduce((a, x) => a + x.amount, 0) + (o.deliveryCharge || 0))}
                </Button>
            )}
            <div className="grid grid-cols-2 gap-2">
                {/* FormPopover: one reason, anchored to Reject. */}
                <FormPopover
                    title="অর্ডার বাতিল"
                    placement="top-start"
                    saveText="বাতিল করুন"
                    saveTone="danger"
                    onSave={() => pcRejectOrder(o.id, reason)}
                    trigger={({ ref, props }) => (
                        <Button ref={ref} {...props} type="button" size="lg" variant="outline"><XCircle className="h-4 w-4" /> বাতিল</Button>
                    )}
                >
                    <Field label="কারণ (রোগী দেখবেন)">
                        <Select autoFocus value={reason} onChange={(e) => setReason(e.target.value)}>
                            {['ওষুধ স্টকে নেই', 'ডেলিভারি এলাকার বাইরে', 'বৈধ প্রেসক্রিপশন লাগবে', 'দোকান বন্ধ'].map((r) => <option key={r}>{r}</option>)}
                        </Select>
                    </Field>
                </FormPopover>
                <Button size="lg" onClick={() => { setOrderStatus(o.id, 'accepted'); notify('অর্ডার নেওয়া হয়েছে — রোগীকে জানানো হয়েছে, ওষুধ তুলে রাখা হলো'); }}><CheckCircle2 className="h-4 w-4" /> অর্ডার নিন</Button>
            </div>
            </div>
        ) : o.status === 'quote' ? (
            <Button size="lg" variant="ghost" className="w-full" onClick={() => pat_confirmQuote(o.id, true)}>ডেমো: রোগী বদলানো কার্টে রাজি</Button>
        ) : o.status === 'accepted' ? (
            <Button size="lg" className="w-full" onClick={() => setOrderStatus(o.id, 'preparing')}><Package className="h-4 w-4" /> প্যাক করা শুরু</Button>
        ) : o.status === 'preparing' ? (
            <Button size="lg" className="w-full" onClick={handOver}>
                {o.delivery === 'home' ? <><Truck className="h-4 w-4" /> রাইডারকে দিন (স্টক কমবে)</> : <><Store className="h-4 w-4" /> পিকআপের জন্য তৈরি (স্টক কমবে)</>}
            </Button>
        ) : ['ready', 'out_for_delivery'].includes(o.status) ? (
            <Button
                size="lg"
                className="w-full"
                onClick={() => {
                    if (o.payment === 'COD' && o.invoiceId) sales_codCollected(o.invoiceId);
                    pcPatchOrder(o.id, { status: 'delivered', deliveredAt: new Date().toISOString() });
                    notify(o.payment === 'COD' ? `অর্ডার শেষ — ${taka(m.total)} ক্যাশ পাওয়া গেছে (আজকের ক্যাশে যোগ হলো)` : 'অর্ডার শেষ');
                }}
            >
                <CheckCircle2 className="h-4 w-4" /> {o.delivery === 'home' ? (o.payment === 'COD' ? `ডেলিভারি হয়েছে · ${taka(m.total)} পেয়েছি` : 'ডেলিভারি হয়েছে') : o.payment === 'COD' ? `রোগী নিয়ে গেছেন · ${taka(m.total)} পেয়েছি` : 'রোগী নিয়ে গেছেন'}
            </Button>
        ) : null;

    return (
        // DetailDrawer (wide): order detail + next step in the sticky footer.
        <DetailDrawer open onClose={onClose} title={`${o.id} — ${o.status === 'delivered' && o.delivery === 'pickup' ? 'রোগী নিয়ে গেছেন' : statusText(o.status, lang)}`} subtitle={`${p?.name ?? ''} · ${taka(m.total)}`} actions={footer} wide>
            <div className="space-y-4">
                {step >= 0 && (
                    <div className="flex gap-1">
                        {FLOW.map((f, i) => <div key={f} className={cx('h-1.5 flex-1 rounded-full', i <= step ? 'bg-brand-600' : 'bg-slate-200')} />)}
                    </div>
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-slate-50 p-3 text-sm">
                        <div className="text-xs text-muted">অর্ডার করেছেন</div>
                        <div className="font-medium">{p?.name}</div>
                        <a href={`tel:${p?.phone}`} className="-my-2 flex min-h-11 items-center gap-1 text-xs text-brand-700"><Phone className="h-3 w-3" /> {p?.phone}</a>
                        {forP && <div className="mt-1 text-xs">রোগী: <b>{forP.name}</b>{forP.relation ? ` (${forP.relation})` : ''}</div>}
                        {forP && o.payBy && <div className="mt-1 text-xs">টাকা: <b>{o.payBy === 'me' ? `${p?.name} অ্যাপে দিয়েছেন (bKash)` : o.payBy === 'khata' ? `${p?.name}-এর খাতায় — মাসে শোধ করবেন` : `${forP.name} নগদ দেবেন`}</b>{o.auto ? ' · নিজে থেকে আসা অর্ডার' : ''}</div>}
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3 text-sm">
                        <div className="text-xs text-muted">{o.delivery === 'home' ? 'হোম ডেলিভারি' : 'দোকান থেকে পিকআপ'}</div>
                        {o.delivery === 'home' ? <div className="flex items-start gap-1"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {o.address}</div> : <div>{[myShop.name, myShop.address].filter(Boolean).join(', ')}</div>}
                        <div className="mt-1 text-xs">পেমেন্ট: <b>{payWord(o)}</b></div>
                    </div>
                </div>
                {rx && (
                    <Link to="/pharmacy/prescriptions" className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm hover:border-brand-500">
                        <FileText className="h-5 w-5 text-brand-700" />
                        <div className="min-w-0 flex-1">
                            <div className="font-medium">যুক্ত প্রেসক্রিপশন <span className="font-mono">{rx.code}</span></div>
                            <div className="text-xs text-muted">{doc?.name} · BMDC {doc?.bmdc} · {(rx.access || []).some((a) => a.grantee === 'shifa') ? 'দেখার অনুমতি আছে' : 'দেখার অনুমতি লাগবে'}</div>
                        </div>
                    </Link>
                )}
                <div className="divide-y divide-line rounded-xl border border-line">
                    {m.lines.map((l) => (
                        <div key={l.medicineId} className="flex items-center gap-3 p-3 text-sm">
                            {l.ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /> : <XCircle className="h-5 w-5 shrink-0 text-rose-600" />}
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">{l.med.brand} · {fmtQty(l.qty, l.unit)}</div>
                                <div className={cx('text-xs', l.ok ? 'text-muted' : 'text-rose-700')}>স্টক {fmtQty(l.have, l.med.pack)} · {l.med.rack}</div>
                            </div>
                            <div className="tabular-nums">{taka(l.amount)}</div>
                        </div>
                    ))}
                    <div className="space-y-1 p-3 text-sm">
                        <div className="flex justify-between"><span className="text-muted">ওষুধের দাম</span><span>{taka(m.sub)}</span></div>
                        <div className="flex justify-between"><span className="text-muted">ডেলিভারি চার্জ</span><span>{taka(o.deliveryCharge)}</span></div>
                        <div className="flex justify-between font-semibold"><span>মোট</span><span>{taka(m.total)}</span></div>
                    </div>
                </div>
                {!m.allOk && ['new', 'accepted', 'preparing'].includes(o.status) && (
                    <Link to={`/pharmacy/stock-network?med=${m.lines.find((l) => !l.ok).medicineId}`} className="block rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                        কিছু ওষুধ কম আছে — কাছের ফার্মেসি থেকে আনুন →
                    </Link>
                )}
                {o.status === 'quote' && (
                    <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                        <div className="font-medium">বদলানো কার্ট রোগীকে পাঠানো হয়েছে — উত্তরের অপেক্ষা</div>
                        {o.pharmacistNote && <div className="mt-0.5 text-xs">{o.pharmacistNote}</div>}
                    </div>
                )}
                {/* home delivery: who takes it — the patient and the tracking link see this name + number */}
                {o.status === 'preparing' && o.delivery === 'home' && (
                    <Field label="কোন রাইডার নিয়ে যাবেন">
                        <Select value={rider} onChange={(e) => setRider(Number(e.target.value))}>
                            {riders.map((r, i) => <option key={r.phone} value={i}>{r.name} · {r.phone}</option>)}
                        </Select>
                    </Field>
                )}
                {o.rider && (
                    <div className="flex items-center gap-2 rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
                        <Bike className="h-4 w-4" /> রাইডার: <b>{o.rider.name}</b>
                        <a href={`tel:${digits(o.rider.phone)}`} className="ml-auto inline-flex min-h-10 items-center gap-1 font-medium"><Phone className="h-4 w-4" /> {o.rider.phone}</a>
                    </div>
                )}
                {/* what happened when (the same log the patient's timeline shows) */}
                {o.log?.length > 0 && (
                    <ol className="space-y-1 rounded-xl border border-line p-3 text-xs" aria-label="কখন কী হলো">
                        {o.log.map((x, i) => (
                            <li key={i} className="flex justify-between gap-2"><span>{STEP_BN[x.s] || x.s}</span><span className="tabular-nums text-muted">{fmtTime(x.at)}</span></li>
                        ))}
                    </ol>
                )}
                {o.invoiceId && <div className="text-xs text-muted">বিল নং: {o.invoiceId}</div>}
                {o.rejectReason && <div className="text-sm text-rose-700">বাতিলের কারণ: {o.rejectReason}</div>}
            </div>
        </DetailDrawer>
    );
}

// Rush hour / one person at the counter: stop new online orders for a while instead of rejecting them one by one.
// The patient app shows "এখন অর্ডার নিচ্ছে না — ৮টায় আবার" and the order button is off; it turns back on by itself.
function BusySwitch() {
    const { pc_delivery: d, pcSetDelivery, notify } = useStore();
    const until = d.pausedUntil && new Date(d.pausedUntil) > new Date() ? new Date(d.pausedUntil) : null;
    const pause = (mins, label) => {
        const t = new Date();
        if (mins) t.setMinutes(t.getMinutes() + mins);
        else t.setHours(23, 59, 0, 0);
        pcSetDelivery({ pausedUntil: t.toISOString() });
        notify(`অনলাইন অর্ডার বন্ধ — ${label}। রোগীর অ্যাপে "এখন নিচ্ছে না" দেখাচ্ছে`, 'info');
    };
    if (until)
        return (
            <Card className="mb-4 flex flex-wrap items-center gap-3 border-amber-300 bg-amber-50 p-3.5 text-amber-950">
                <div className="min-w-0 flex-1 text-sm">
                    <b>⏳ ব্যস্ত — নতুন অনলাইন অর্ডার বন্ধ</b>
                    <div className="text-xs">{until.toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' })} পর্যন্ত · তারপর নিজে থেকে চালু হবে</div>
                </div>
                <Button onClick={() => (pcSetDelivery({ pausedUntil: null }), notify('অনলাইন অর্ডার আবার চালু'))}>এখনই চালু করুন</Button>
            </Card>
        );
    return (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">ভিড়/লোক কম? নতুন অর্ডার থামান:</span>
            {[
                [30, '৩০ মিনিট'],
                [60, '১ ঘণ্টা'],
                [0, 'আজকের জন্য'],
            ].map(([m, label]) => (
                <button key={label} type="button" onClick={() => pause(m, label)} className="min-h-10 rounded-full px-3 ring-1 ring-line hover:bg-amber-50">
                    {label}
                </button>
            ))}
        </div>
    );
}

function DeliverySettings() {
    const { pc_delivery: d, pcSetDelivery, notify } = useStore();
    const [area, setArea] = useState('');
    const [rd, setRd] = useState({ name: '', phone: '' });
    const num = (k) => (e) => pcSetDelivery({ [k]: Number(e.target.value.replace(/\D/g, '')) || 0 });
    const toggle = (k, label) => (
        <button type="button" role="switch" aria-checked={!!d[k]} onClick={() => pcSetDelivery({ [k]: !d[k] })} className="flex h-12 w-full items-center justify-between rounded-xl border border-line px-3 text-left hover:bg-slate-50">
            <span className="text-sm">{label}</span>
            <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', d[k] ? 'bg-brand-600' : 'bg-slate-300')}>
                <span className={cx('absolute top-1 h-5 w-5 rounded-full bg-white transition-all', d[k] ? 'left-6' : 'left-1')} />
            </span>
        </button>
    );
    return (
        <Card className="space-y-4 p-4">
            <div className="font-semibold">ডেলিভারি সেটিং</div>
            <Field label="ডেলিভারি এলাকা">
                <div className="flex flex-wrap gap-2">
                    {d.areas.map((a) => (
                        <span key={a} className="inline-flex h-11 items-center gap-1 rounded-full bg-brand-50 pl-3 pr-0.5 text-sm text-brand-800">
                            {a}
                            <button type="button" aria-label={`${a} বাদ দিন`} className="grid h-10 w-10 place-items-center rounded-full hover:bg-brand-100" onClick={() => pcSetDelivery({ areas: d.areas.filter((x) => x !== a) })}><X className="h-3.5 w-3.5" /></button>
                        </span>
                    ))}
                </div>
                <div className="mt-2 flex gap-2">
                    <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder="নতুন এলাকা" />
                    <Button variant="outline" disabled={!area.trim()} onClick={() => { pcSetDelivery({ areas: [...d.areas, area.trim()] }); setArea(''); }}>যোগ</Button>
                </div>
            </Field>
            <Field label="রাইডার (রোগী নাম আর নম্বর দেখবেন)">
                <div className="space-y-1.5">
                    {(d.riders || DEFAULT_RIDERS).map((r) => (
                        <div key={r.phone} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-sm">
                            <Bike className="h-4 w-4 text-slate-500" /> <span className="flex-1">{r.name} · {r.phone}</span>
                            <button type="button" aria-label={`${r.name} বাদ দিন`} className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-200" onClick={() => pcSetDelivery({ riders: (d.riders || DEFAULT_RIDERS).filter((x) => x.phone !== r.phone) })}><X className="h-3.5 w-3.5" /></button>
                        </div>
                    ))}
                </div>
                <div className="mt-2 grid grid-cols-[1fr_1fr_auto] gap-2">
                    <Input value={rd.name} onChange={(e) => setRd({ ...rd, name: e.target.value })} placeholder="নাম" />
                    <Input value={rd.phone} onChange={(e) => setRd({ ...rd, phone: e.target.value })} placeholder="মোবাইল" inputMode="tel" />
                    <Button variant="outline" disabled={!rd.name.trim() || digits(rd.phone).length < 11} onClick={() => { pcSetDelivery({ riders: [...(d.riders || DEFAULT_RIDERS), { name: rd.name.trim(), phone: rd.phone.trim() }] }); setRd({ name: '', phone: '' }); }}>যোগ</Button>
                </div>
            </Field>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Field label="ডেলিভারি চার্জ ৳"><Input inputMode="numeric" value={d.charge} onChange={num('charge')} /></Field>
                <Field label="এর বেশি হলে ফ্রি ৳"><Input inputMode="numeric" value={d.freeAbove} onChange={num('freeAbove')} /></Field>
                <Field label="সর্বনিম্ন অর্ডার ৳"><Input inputMode="numeric" value={d.minOrder} onChange={num('minOrder')} /></Field>
                <Field label="সময়"><Input value={d.hours} onChange={(e) => pcSetDelivery({ hours: e.target.value })} /></Field>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
                {toggle('autoAccept', 'নিজে থেকে অর্ডার নিন (স্টকে থাকলে)')}
                {toggle('pickup', 'দোকান থেকে পিকআপ')}
                {toggle('cod', 'ক্যাশ অন ডেলিভারি')}
                {toggle('bkash', 'bKash')}
            </div>
            <Button onClick={() => notify('সেটিং সেভ হয়েছে — রোগীর অ্যাপে আপডেট হয়েছে')}>সেভ করুন</Button>
        </Card>
    );
}
