// Find Medicines (which pharmacy has everything), Orders, Waiting for stock.

import MyPlaceChip from '../../ui/MyPlaceChip';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { medInfoFor } from '../../lib/medInfo';
import { Search, Plus, Trash2, MapPin, Truck, Store, Check, X, Info, Package, Hourglass, Bell, FileText, Split, Camera, Image as ImageIcon, Undo2, RefreshCw, BadgeCheck, Phone, Share2, ShoppingCart } from 'lucide-react';
import { useStore, reservedIn } from '../../mock/store';
import { Badge, Button, Card, CheckRow, EmptyState, Field, Input, LinkButton, QtyStepper, SectionTitle, Segmented, Select, StatusBadge, confirmAsk } from '../../ui/kit';
import { cx, fmtDate, fmtQty, fmtTime, getFormatLang, lx, taka, unitBase, unitName } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { areaText, medBn } from '../../lib/names';
import { AreaName, GenericName, MedName } from '../../ui/Names';
import { attnClass, HowItWorks } from '../../ui/Motion';

/** Unit name in the app language ("Strip" → "স্ট্রিপ"). */
const un = (unit) => unitName(unit, getFormatLang());
import { ME, FakeQR, MemberPicker, PaySheet, PtDetailDrawer, PtFormDrawer, PtModal, SubNav, Toggle, bnDigits, matchPharmacies, usePatient } from './common';
import { rxLeftItems } from '../../lib/rxDispense';
import { asksOnPhone } from '../../lib/requestArrive';
import { masterOf } from '../../lib/master';
import { withGeo } from '../../mock/slices/network';
import NearbyMap, { ListMapToggle, toMapItem } from '../../ui/NearbyMap';
import { myLocOf, isOpenNow, hoursText, kmNear, kmText } from '../../lib/geo';

const DEFAULT_ADDRESS = 'House 12, Road 4, Mirpur 10, Dhaka';
const PH_FILTERS = [
    { key: 'open', label: 'এখন খোলা', en: 'Open now', test: (it) => it.open },
    { key: '24h', label: '২৪ ঘণ্টা', en: '24 hours', test: (it) => !!it.raw.open24 },
    { key: 'delivery', label: 'হোম ডেলিভারি', en: 'Home delivery', test: (it) => !!it.raw.delivery },
    { key: 'stock', label: 'স্টকে আছে', en: 'In stock', test: (it, r) => r.okCount === r.total },
    { key: 'verified', label: 'যাচাই করা', en: 'Verified', test: (it) => it.verified },
];
const useFor = {
    'Pain & Fever': 'ব্যথা ও জ্বর কমায়',
    Gastric: 'গ্যাস্ট্রিক/এসিডিটি ও বুক জ্বালা কমায়',
    Allergy: 'হাঁচি, সর্দি, চুলকানি — অ্যালার্জি কমায়',
    Respiratory: 'হাঁপানি ও অ্যালার্জিজনিত শ্বাসকষ্ট প্রতিরোধ',
    Antibiotic: 'ব্যাকটেরিয়া সংক্রমণে — শুধু ডাক্তারের পরামর্শে, কোর্স শেষ করবেন',
    Diabetes: 'রক্তে সুগার নিয়ন্ত্রণ',
    Cardiac: 'উচ্চ রক্তচাপ ও হার্ট রেট নিয়ন্ত্রণ',
    Vitamin: 'ভিটামিন সি — রোগ প্রতিরোধে সহায়ক',
    Gastro: 'ডায়রিয়া/বমিতে পানিশূন্যতা পূরণ',
};
const useForEn = {
    'Pain & Fever': 'Eases pain and fever',
    Gastric: 'Eases gastric / acidity and heartburn',
    Allergy: 'Sneezing, runny nose, itching — eases allergy',
    Respiratory: 'Prevents asthma and allergy breathing trouble',
    Antibiotic: "For bacterial infections — only on a doctor's advice; finish the course",
    Diabetes: 'Controls blood sugar',
    Cardiac: 'Controls high blood pressure and heart rate',
    Vitamin: 'Vitamin C — helps the body fight illness',
    Gastro: 'Replaces lost water in diarrhoea / vomiting',
};

function SectionNav() {
    const { pathname } = useLocation();
    const st = useStore();
    const { orders, pat_waitlist, L } = st;
    const { me } = usePatient();
    // ready to collect: the shop's asks on my phone that came in + old app-only rows the stock says are here
    const ready = asksOnPhone(st, me?.phone).filter((r) => ['kept', 'arrived'].includes(r.stage)).length + pat_waitlist.filter((w) => !w.requestId && w.status === 'available').length;
    return (
        <SubNav
            items={[
                { to: '/patient/medicines', label: L('ওষুধ খুঁজুন', 'Find medicines'), active: pathname === '/patient/medicines' },
                { to: '/patient/orders', label: L('অর্ডার', 'Orders'), active: pathname === '/patient/orders', count: orders.filter((o) => o.patientId === ME && !['delivered', 'cancelled', 'rejected'].includes(o.status)).length },
                { to: '/patient/waiting', label: L('স্টকের অপেক্ষায়', 'Waiting for stock'), active: pathname === '/patient/waiting', count: ready },
            ]}
        />
    );
}

export function MedicineInfoSheet({ med, onClose }) {
    const st = useStore();
    if (!med) return null;
    // Same medicine (generic + strength + form), other companies — cheapest first. A real money saver for patients;
    // switching a brand the doctor wrote is the doctor's / pharmacist's call (said plainly below).
    const norm = (v) => String(v || '').toLowerCase().replace(/\s+/g, '');
    const alts = masterOf(st) // the platform master: every brand of the same generic + strength + form
        .filter((x) => x.brand !== med.brand && norm(x.generic) === norm(med.generic) && norm(x.strength) === norm(med.strength) && norm(x.form) === norm(med.form))
        .filter((x, i, arr) => arr.findIndex((y) => y.brand === x.brand) === i)
        .sort((a, b) => a.mrp - b.mrp)
        .slice(0, 4);
    return (
        <PtDetailDrawer open onClose={onClose} title={med.brand} subtitle={`${medBn(med)} · ${med.strength}`}>
            <div className="space-y-3 text-sm">
                <div className="rounded-2xl bg-slate-50 p-3">
                    <MedName med={med} bn truncate={false} mainClassName="text-lg font-semibold" bnClassName="text-sm" />
                    <div className="text-muted">
                        <GenericName med={med} bn /> · {med.strength} · {med.form}
                    </div>
                    <div className="text-muted">{med.company}</div>
                </div>
                {/* Reviewed drug facts in the patient's voice (lib/medInfo.js); category line when none yet. */}
                {medInfoFor(med) ? (
                    medInfoFor(med).map(({ g, info: x }) => (
                        <div key={g} className="space-y-1.5 rounded-2xl border border-line p-3">
                            {x.use.length > 0 && <div><b>{st.L('কী কাজে লাগে:', 'What it is for:')}</b> {x.use.join(', ')}</div>}
                            {x.food && <div><b>{st.L('কখন খাবেন:', 'When to take:')}</b> {x.food}</div>}
                            {x.side.length > 0 && <div><b>{st.L('সাধারণ পার্শ্বপ্রতিক্রিয়া:', 'Common side effects:')}</b> {x.side.join(', ')}</div>}
                            {x.serious.length > 0 && <div className="text-rose-800"><b>{st.L('এগুলো হলে ডাক্তার:', 'See a doctor if:')}</b> {x.serious.join('; ')}</div>}
                            {x.avoid.length > 0 && <div className="text-rose-800"><b>{st.L('কারা খাবেন না:', 'Who should not take it:')}</b> {x.avoid.join('; ')}</div>}
                            {x.pregnancy && <div><b>{st.L('গর্ভাবস্থায়:', 'In pregnancy:')}</b> {x.pregnancy}</div>}
                        </div>
                    ))
                ) : (
                    <div><b>{st.L('কী কাজে লাগে:', 'What it is for:')}</b> {st.L(useFor[med.category], useForEn[med.category]) || med.category}</div>
                )}
                <Link to="/patient/learn" className="inline-flex min-h-10 items-center text-xs font-medium text-brand-700">{st.L('আরও প্রশ্ন? AI-কে জিজ্ঞেস করুন →', 'More questions? Ask AI →')}</Link>
                <div><b>{st.L('দাম:', 'Price:')}</b> {taka(med.mrp)} / {un(med.pack[med.pack.length - 1].unit)} (MRP)</div>
                <div><b>{st.L('প্যাক:', 'Pack:')}</b> {med.pack.map((p) => `${un(p.unit)} = ${bnDigits(p.base)}`).join(' · ')}</div>
                {med.rx ? <Badge tone="red">{st.L('প্রেসক্রিপশন লাগবে', 'Prescription needed')}</Badge> : <Badge tone="green">{st.L('OTC — প্রেসক্রিপশন ছাড়া পাওয়া যায়', 'OTC — available without a prescription')}</Badge>}
                {alts.length > 0 && (
                    <div className="rounded-2xl border border-line p-3">
                        <div className="font-medium">{st.L('একই ওষুধ, অন্য কোম্পানি', 'Same medicine, other companies')}</div>
                        <div className="text-xs text-muted">
                            <GenericName med={med} bn /> {med.strength} · {med.form}
                        </div>
                        <ul className="mt-2 space-y-1.5">
                            {alts.map((a) => {
                                const diff = med.mrp - a.mrp;
                                return (
                                    <li key={a.id} className="flex items-center justify-between gap-2">
                                        <span className="min-w-0">
                                            <span className="font-medium">{a.brand}</span> <span className="text-xs text-muted">· {a.company}</span>
                                        </span>
                                        <span className="shrink-0 text-right text-xs tabular-nums">
                                            {taka(a.mrp)}/{un(med.pack[med.pack.length - 1].unit)}
                                            {diff > 0.004 && <span className="block text-emerald-700">{taka(diff)} {st.L('কম', 'less')}</span>}
                                            {diff < -0.004 && <span className="block text-muted">{taka(-diff)} {st.L('বেশি', 'more')}</span>}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                        <p className="mt-2 text-[11px] text-muted">{st.L('ডাক্তার নির্দিষ্ট কোম্পানির ওষুধ লিখলে বদলানোর আগে ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন।', "If the doctor wrote a certain company's medicine, ask the doctor or pharmacist before switching.")}</p>
                    </div>
                )}
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{st.L('সাধারণ তথ্য — ডোজ বা ওষুধ বদলাতে ডাক্তার/ফার্মাসিস্টের সাথে কথা বলুন।', 'General information — talk to a doctor / pharmacist to change a dose or medicine.')}</p>
            </div>
        </PtDetailDrawer>
    );
}

function OrderSheet({ match, forPatientId, rxId, onClose, onDone }) {
    const { placeOrder, pat_addWait, pat_addPayment, pc_delivery, L } = useStore();
    const { ph, rows } = match;
    const [mode, setMode] = useState(ph.delivery ? 'home' : 'pickup');
    const [address, setAddress] = useState(DEFAULT_ADDRESS);
    const [payment, setPayment] = useState('COD');
    const [notifyMissing, setNotifyMissing] = useState(true);
    const [pay, setPay] = useState(false);
    // home delivery with an empty address → red line under the box (nudges again on each try), no order yet
    const [addrTry, setAddrTry] = useState(0);
    const needAddr = mode === 'home' && !address.trim();
    const ok = rows.filter((r) => r.ok);
    const missing = rows.filter((r) => !r.ok);
    // The shop's own delivery rules (Shifa: অনলাইন অর্ডার → সেটিং; others: their listing): charge, free above ৳X, minimum order.
    const rules = ph.id === 'shifa' && pc_delivery ? { charge: pc_delivery.charge, freeAbove: pc_delivery.freeAbove, minOrder: pc_delivery.minOrder } : { charge: ph.deliveryCharge || 0, freeAbove: ph.freeAbove, minOrder: ph.minOrder };
    const subtotal = ok.reduce((a, r) => a + r.price, 0);
    const free = !!rules.freeAbove && subtotal >= rules.freeAbove;
    const charge = mode === 'home' && !free ? Number(rules.charge) || 0 : 0;
    const total = subtotal + charge;
    const belowMin = mode === 'home' && !!rules.minOrder && subtotal < rules.minOrder;
    // Shop pressed "ব্যস্ত" (rush hour / short staff): no new orders until the time it set.
    const busyUntil = ph.id === 'shifa' && pc_delivery?.pausedUntil && new Date(pc_delivery.pausedUntil) > new Date() ? new Date(pc_delivery.pausedUntil) : null;
    const busyAt = busyUntil && busyUntil.toLocaleTimeString(getFormatLang() === 'en' ? 'en-US' : 'bn-BD', { hour: 'numeric', minute: '2-digit' });
    const busyText = busyUntil && L(`এই দোকান এখন অর্ডার নিচ্ছে না — ${busyAt}-এ আবার চালু`, `This shop is not taking orders now — opens again at ${busyAt}`);

    const submit = (method = payment) => {
        const id = placeOrder({
            patientId: ME, forPatientId, pharmacyId: ph.id, rxId: rxId || null,
            lines: ok.map((r) => ({ medicineId: r.medicineId, unit: r.unit, qty: r.qty })),
            delivery: mode, address: mode === 'home' ? address : null, payment: method, deliveryCharge: charge,
            total, reserveMinutes: mode === 'pickup' ? 20 : undefined,
        });
        if (method === 'bKash') pat_addPayment({ for: `${ph.name} — ওষুধ (${id})`, amount: total, method });
        if (notifyMissing) missing.forEach((r) => pat_addWait({ patientId: forPatientId, medicineId: r.medicineId, pharmacyId: ph.id, qty: r.qty, unit: r.unit }));
        onDone();
    };

    return (
        <>
            {/* order step — steps aside while the bKash step is open (no stacking) */}
            <PtModal
                open={!pay}
                onClose={onClose}
                title={ph.name}
                subtitle={mode === 'pickup' ? L('রেখে দেবে — দোকানে গিয়ে নেব', "They'll keep it — I'll pick it up") : L('বাসায় ডেলিভারি', 'Home delivery')}
                footer={
                    <Button className="w-full" size="lg" disabled={!ok.length || !isOpenNow(ph) || belowMin || !!busyUntil} onClick={() => (needAddr ? setAddrTry((n) => n + 1) : payment === 'bKash' ? setPay(true) : submit())}>
                        {!isOpenNow(ph) ? `${L('দোকান এখন বন্ধ', 'Shop closed now')}${hoursText(ph) ? ` · ${hoursText(ph)}` : ''} — ${L('অন্য দোকান বাছুন', 'choose another shop')}` : busyUntil ? L('এখন অর্ডার নিচ্ছে না', 'Not taking orders now') : belowMin ? L(`বাসায় ডেলিভারি ${taka(rules.minOrder)}-এর বেশি হলে`, `Home delivery only above ${taka(rules.minOrder)}`) : `${mode === 'pickup' ? L('রেখে দিতে বলুন', 'Ask them to keep it') : L('অর্ডার করুন', 'Order')} · ${taka(total)}`}
                    </Button>
                }
            >
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                        <MapPin className="h-4 w-4" /> <AreaName area={ph} /> · {kmNear(ph.distanceKm, ph.approx)}
                        {/* open now = the shop's own hours / off days / "আজ বন্ধ" (lib/hours.js) — not the old `open` flag */}
                        {isOpenNow(ph) ? <Badge tone="green">{L('খোলা', 'Open')}</Badge> : <Badge tone="red">{L('এখন বন্ধ', 'Closed now')}</Badge>}
                    </div>
                    {busyText && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">⏳ {busyText}{L('। কাছের অন্য দোকান বাছতে পারেন।', '. You can choose another shop nearby.')}</p>}
                    <div className="space-y-1.5">
                        {rows.map((r) => (
                            <div key={r.medicineId} className={cx('flex items-center gap-2 rounded-xl px-3 py-2 text-sm', r.ok ? 'bg-emerald-50' : 'bg-rose-50')}>
                                {r.ok ? <Check className="h-4 w-4 text-emerald-600" /> : <X className="h-4 w-4 text-rose-600" />}
                                <span className="flex-1">{r.med.brand} · {fmtQty(r.qty, r.unit)}</span>
                                <span className="tabular-nums">{r.ok ? taka(r.price) : L('নেই', 'Not available')}</span>
                            </div>
                        ))}
                    </div>
                    <Segmented
                        value={mode}
                        onChange={(v) => {
                            if (v === 'home' && !ph.delivery) return;
                            setMode(v);
                        }}
                        options={[
                            { value: 'pickup', label: L('দোকানে নেব', 'Pick up at shop') },
                            { value: 'home', label: ph.delivery ? L('বাসায় দিন', 'Deliver home') : L('ডেলিভারি নেই', 'No delivery') },
                        ]}
                    />
                    {mode === 'pickup' && <p className="text-xs text-muted">{L('ফার্মেসি অর্ডার নিলে ২০ মিনিট ওষুধ তুলে রাখা হবে।', 'Once the pharmacy accepts, the medicines are kept aside for 20 minutes.')}</p>}
                    {mode === 'home' && (
                        <p className={cx('rounded-xl px-3 py-2 text-xs', belowMin ? 'bg-amber-50 text-amber-900' : free ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-700')}>
                            {belowMin
                                ? L(`এই দোকান ${taka(rules.minOrder)}-এর কম অর্ডার বাসায় দেয় না — আরও ওষুধ যোগ করুন বা "দোকানে নেব" বাছুন।`, `This shop doesn't deliver orders under ${taka(rules.minOrder)} — add more medicines or choose "Pick up at shop".`)
                                : free
                                  ? L(`ডেলিভারি ফ্রি — ${taka(rules.freeAbove)}-এর বেশি অর্ডার।`, `Free delivery — order above ${taka(rules.freeAbove)}.`)
                                  : `${L('ডেলিভারি চার্জ', 'Delivery charge')} ${taka(charge)}${rules.freeAbove ? L(` · ${taka(rules.freeAbove)}-এর বেশি হলে ফ্রি (আর ${taka(rules.freeAbove - subtotal)})`, ` · free above ${taka(rules.freeAbove)} (${taka(rules.freeAbove - subtotal)} more)`) : ''}`}
                        </p>
                    )}
                    {mode === 'home' && (
                        <Field label={L('ঠিকানা', 'Address')} error={addrTry > 0 && needAddr ? L('বাসার ঠিকানা লিখুন — রাইডার এখানেই আসবে', 'Write the home address — the rider will come here') : null} errorKey={addrTry}>
                            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
                        </Field>
                    )}
                    <div>
                        <div className="mb-1 text-[13px] font-medium text-slate-700">{L('টাকা কীভাবে দেবেন', 'How will you pay')}</div>
                        <Segmented value={payment} onChange={setPayment} options={[{ value: 'COD', label: mode === 'home' ? L('হাতে পেয়ে নগদ', 'Cash on delivery') : L('দোকানে দেব', 'Pay at shop') }, { value: 'bKash', label: 'bKash' }]} />
                    </div>
                    {missing.length > 0 && (
                        <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                            <span>{L(`${bnDigits(missing.length)}টি ওষুধ নেই — স্টকে এলে জানাবেন?`, `${bnDigits(missing.length)} medicines not available — tell you when in stock?`)}</span>
                            <Toggle checked={notifyMissing} onChange={setNotifyMissing} label={L('স্টকে এলে জানাবেন', 'Tell me when in stock')} />
                        </div>
                    )}
                    <div className="space-y-1 rounded-2xl bg-slate-50 p-3 text-sm">
                        <div className="flex justify-between"><span>{L(`ওষুধ (${bnDigits(ok.length)}টি)`, `Medicines (${bnDigits(ok.length)})`)}</span><span className="tabular-nums">{taka(subtotal)}</span></div>
                        <div className="flex justify-between"><span>{L('ডেলিভারি চার্জ', 'Delivery charge')}</span><span className="tabular-nums">{taka(charge)}</span></div>
                        <div className="flex justify-between border-t border-line pt-1 font-semibold"><span>{L('মোট', 'Total')}</span><span className="tabular-nums">{taka(total)}</span></div>
                    </div>
                    <p className="text-xs text-muted">{L('ফার্মেসি স্টক মিলিয়ে কনফার্ম করবে। ফার্মাসিস্টের রিভিউ ছাড়া বিক্রি হয় না।', "The pharmacy will check stock and confirm. Nothing is sold without a pharmacist's review.")}</p>
                </div>
            </PtModal>
            <PaySheet open={pay} onClose={() => setPay(false)} amount={total} title={L('bKash পেমেন্ট', 'bKash payment')} onPaid={(m) => { setPay(false); submit(m); }} />
        </>
    );
}

/** Prescription-photo order: patient sends a photo → pharmacist builds the cart → patient confirms. */
const SAMPLE_PHOTOS = ['Rx_photo_ডা_কামরুল.jpg', 'Rx_photo_হাতে_লেখা.jpg', 'Rx_photo_পুরনো_ফাইল.jpg'];

function PhotoOrderSheet({ onClose, onDone }) {
    const { networkPharmacies, pat_photoOrder, notify, L } = useStore();
    const { active } = usePatient();
    const [forId, setForId] = useState(active.id);
    const [photo, setPhoto] = useState(null);
    const [pharmacyId, setPharmacyId] = useState('shifa');
    const [delivery, setDelivery] = useState('home');
    const [address, setAddress] = useState(DEFAULT_ADDRESS);
    const [note, setNote] = useState('');
    const ph = networkPharmacies.find((p) => p.id === pharmacyId);
    const [addrTry, setAddrTry] = useState(0);
    const needAddr = !!ph?.delivery && delivery === 'home' && !address.trim();
    const send = () => {
        if (!photo) return notify(L('আগে প্রেসক্রিপশনের ছবি দিন', 'Add the prescription photo first'), 'error');
        if (needAddr) return setAddrTry((n) => n + 1);
        pat_photoOrder({ forPatientId: forId, pharmacyId, photo, delivery: ph?.delivery ? delivery : 'pickup', address: ph?.delivery && delivery === 'home' ? address : null, note });
        onDone();
    };
    return (
        <PtModal open onClose={onClose} title={L('প্রেসক্রিপশনের ছবি দিয়ে অর্ডার', 'Order with a prescription photo')} dirty={!!photo || !!note.trim()} footer={<Button className="w-full" size="lg" onClick={send}>{L('ফার্মেসিতে পাঠান', 'Send to pharmacy')}</Button>}>
            <div className="space-y-4">
                <MemberPicker value={forId} onChange={setForId} />
                {photo ? (
                    <div className="flex items-center gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-3">
                        <div className="grid h-16 w-12 place-items-center rounded-lg bg-white text-[10px] text-slate-400 ring-1 ring-line">℞ {L('ছবি', 'photo')}</div>
                        <div className="min-w-0 flex-1 text-sm">
                            <div className="truncate font-medium">{photo}</div>
                            <div className="text-xs text-emerald-700">{L('ছবি পরিষ্কার ✓ — ডাক্তারের নাম ও তারিখ দেখা যাচ্ছে', "Photo is clear ✓ — doctor's name and date are visible")}</div>
                        </div>
                        <Button variant="ghost" className="shrink-0" onClick={() => setPhoto(null)}>{L('বদলান', 'Change')}</Button>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" className="h-20 flex-col" onClick={() => setPhoto(`Camera_${new Date().getHours()}${new Date().getMinutes()}.jpg`)}>
                            <Camera className="h-6 w-6" /> {L('ছবি তুলুন', 'Take photo')}
                        </Button>
                        <Button variant="outline" className="h-20 flex-col" onClick={() => setPhoto(SAMPLE_PHOTOS[Math.floor(Math.random() * SAMPLE_PHOTOS.length)])}>
                            <ImageIcon className="h-6 w-6" /> {L('গ্যালারি থেকে', 'From gallery')}
                        </Button>
                    </div>
                )}
                <div>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কোন ফার্মেসি', 'Which pharmacy')}</div>
                    <div className="-mx-1">
                        {networkPharmacies.filter((p) => p.open && p.connected !== false).map((p) => (
                            <CheckRow key={p.id} radio name="photo-ph" value={p.id} checked={pharmacyId === p.id} onChange={() => setPharmacyId(p.id)} label={p.name} hint={`${areaText(p)}${p.delivery ? L(' · ডেলিভারি দেয়', ' · delivers') : ''}`} />
                        ))}
                    </div>
                </div>
                <Segmented
                    value={ph?.delivery ? delivery : 'pickup'}
                    onChange={(v) => (v === 'home' && !ph?.delivery ? notify(L('এই ফার্মেসি ডেলিভারি দেয় না — নিজে গিয়ে নিন, বা অন্য ফার্মেসি দেখুন', "This pharmacy doesn't deliver — pick it up yourself, or look at another pharmacy"), 'error') : setDelivery(v))}
                    options={[
                        { value: 'home', label: L('বাসায় দিন', 'Deliver home') },
                        { value: 'pickup', label: L('দোকানে নেব', 'Pick up at shop') },
                    ]}
                />
                {ph?.delivery && delivery === 'home' && (
                    <Field label={L('ঠিকানা', 'Address')} error={addrTry > 0 && needAddr ? L('বাসার ঠিকানা লিখুন — রাইডার এখানেই আসবে', 'Write the home address — the rider will come here') : null} errorKey={addrTry}>
                        <Input value={address} onChange={(e) => setAddress(e.target.value)} />
                    </Field>
                )}
                <Field label={L('ফার্মাসিস্টকে কিছু বলবেন?', 'Anything for the pharmacist?')}>
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: শুধু প্রথম ৩টি ওষুধ, ১৫ দিনের জন্য', 'e.g. only the first 3 medicines, for 15 days')} />
                </Field>
                <ol className="space-y-1 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                    <li>{L('১. ফার্মাসিস্ট ছবি দেখে কার্ট বানাবেন (দাম সহ)', '1. The pharmacist looks at the photo and makes the cart (with prices)')}</li>
                    <li>{L('২. আপনি দেখে কনফার্ম করবেন — তার আগে কিছুই বিক্রি হবে না', '2. You check and confirm — nothing is sold before that')}</li>
                    <li>{L('৩. প্রেসক্রিপশন লাগে এমন ওষুধ প্রেসক্রিপশন মিলিয়েই দেওয়া হবে', '3. Prescription medicines are given only after checking the prescription')}</li>
                </ol>
            </div>
        </PtModal>
    );
}

export default function FindMedicines() {
    const st = useStore();
    const { medicines, medicineById, stockOf, networkPharmacies, prescriptions, orders, notify, patients, aw_patientLists = {}, aw_setPatientList } = st;
    const [showQr, setShowQr] = useState(false);
    const { active, memberName, rxList } = usePatient();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const [photoOrder, setPhotoOrder] = useState(params.get('photo') === '1');
    const rxId = params.get('rx');
    const reorderId = params.get('reorder');
    const addIds = params.get('add');
    const rx = rxId && prescriptions.find((r) => r.id === rxId);
    const [cart, setCart] = useState([]);
    const [forId, setForId] = useState(active.id);
    const [q, setQ] = useState('');
    const [info, setInfo] = useState(null);
    const [open, setOpen] = useState(null);

    useEffect(() => {
        if (rx) {
            // Only what is still left on the prescription (part may already be taken at a pharmacy).
            setCart(rxLeftItems(rx, masterOf(st)).map((i) => ({ medicineId: i.medicineId, unit: i.leftUnit, qty: i.leftQty })));
            setForId(rx.patientId);
        } else if (reorderId) {
            const o = orders.find((x) => x.id === reorderId);
            if (o) {
                setCart(o.lines.map((l) => ({ ...l })));
                setForId(o.forPatientId || ME);
            }
        } else if (addIds) {
            setCart(
                addIds
                    .split(',')
                    .map((id) => medicineById(Number(id)))
                    .filter(Boolean)
                    .map((m) => ({ medicineId: m.id, unit: m.sell.includes('Strip') ? 'Strip' : m.sell[m.sell.length - 1], qty: 1 })),
            );
        } else if (aw_patientLists[forId]?.length) setCart(aw_patientLists[forId]); // "আমার লিস্ট" saved for this member
        
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rxId, reorderId, addIds, !!rx]);

    // Switching family member → that member's own saved list.
    useEffect(() => {
        if (!rx && !reorderId && !addIds) setCart(aw_patientLists[forId] || []);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [forId]);
    // The list is saved for the member, so it can be shown at any pharmacy counter (QR) — not only ordered online.
    useEffect(() => {
        if (!rx) aw_setPatientList(forId, cart);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cart, forId]);
    const member = patients.find((p) => p.id === forId);
    const qrCode = member?.memberCode || patients.find((p) => p.id === member?.guardian)?.memberCode;

    const results = useMemo(() => (cart.length ? matchPharmacies(cart, networkPharmacies, medicineById, stockOf) : []), [cart, networkPharmacies, medicineById, stockOf]);
    // List ↔ map (Booking style). Same matchPharmacies result feeds both; the map never sees the patient's
    // position beyond this screen (pharmacies are not told where the patient is).
    const [viewMode, setViewMode] = useState('list');
    const [filters, setFilters] = useState([]);
    const [hoverId, setHoverId] = useState(null);
    const [selId, setSelId] = useState(null);
    const [areaIds, setAreaIds] = useState(null);
    const chipShown = useMemo(
        () =>
            results
                // A shop in another district (Rangpur from Mirpur) is no use for buying medicine today.
                .filter((r) => r.ph.distanceKm == null || r.ph.distanceKm <= 30)
                .map((r) => {
                    const g = withGeo(r.ph);
                    const open = isOpenNow(g);
                    const fresh = g.live || g.syncedMinsAgo == null || g.syncedMinsAgo <= 120;
                    const status = !open ? 'closed' : !r.okCount ? 'no' : r.okCount === r.total && fresh ? 'yes' : 'maybe';
                    const stockLabel = st.L(`${bnDigits(r.okCount)}/${bnDigits(r.total)}টা ওষুধ আছে${fresh ? '' : ' (নিশ্চিত নয়)'}`, `${bnDigits(r.okCount)}/${bnDigits(r.total)} medicines available${fresh ? '' : ' (not sure)'}`);
                    return { r, it: toMapItem(g, { status, stockLabel, price: r.okCount ? r.price : null }) };
                })
                .filter(({ r, it }) => filters.every((f) => PH_FILTERS.find((x) => x.key === f).test(it, r))),
        [results, filters, st.lang], // st.lang: the stock label is in the app language
    );
    const shown = areaIds ? chipShown.filter((x) => areaIds.includes(x.it.id)) : chipShown;
    useEffect(() => {
        if (selId) document.getElementById(`ph-row-${selId}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [selId]);
    const hits = q.trim().length >= 2 ? searchMeds(masterOf(st), q, { limit: 6 }) : []; // patients search the platform master, not one shop's list
    // Empty list helpers: medicines this family bought / was prescribed before, and common over-the-counter picks.
    const recentMeds = useMemo(() => {
        const idsSeen = [
            ...orders.filter((o) => o.patientId === ME).flatMap((o) => o.lines.map((l) => l.medicineId)),
            ...rxList.flatMap((r) => r.items.map((i) => i.medicineId)),
        ];
        return [...new Set(idsSeen)].map((id) => medicineById(id)).filter(Boolean).slice(0, 6);
    }, [orders, rxList, medicineById]);
    const commonMeds = useMemo(() => masterOf(st).filter((m) => !m.rx && !recentMeds.some((r) => r.id === m.id)).slice(0, 6), [st.adm_globalMedicines, recentMeds]);

    const add = (m) => {
        if (cart.some((c) => c.medicineId === m.id)) return notify(st.L('আগেই লিস্টে আছে', 'Already on the list'), 'error');
        // a platform-master medicine has no `sell` (only `pack`) — searching and tapping "যোগ করুন" used to crash here
        const sell = m.sell || medicineById(m.id)?.sell || (m.pack || []).map((p) => p.unit);
        const unit = sell.includes('Strip') ? 'Strip' : sell[sell.length - 1] || 'Strip';
        setCart((c) => [...c, { medicineId: m.id, unit, qty: 1 }]);
        setQ('');
    };
    const setLine = (i, patch) => setCart((c) => c.map((l, j) => (j === i ? { ...l, ...patch } : l)));

    // Split suggestion when no single open pharmacy has everything.
    const best = results.find((r) => isOpenNow(r.ph)); // real open-now (hours, off days, "আজ বন্ধ")
    let split = null;
    if (best && best.okCount < best.total) {
        const parts = [{ ph: best.ph, meds: best.rows.filter((r) => r.ok).map((r) => r.med.brand) }];
        for (const r of best.rows.filter((x) => !x.ok)) {
            const alt = results.find((x) => isOpenNow(x.ph) && x.ph.id !== best.ph.id && x.rows.find((y) => y.medicineId === r.medicineId)?.ok);
            if (alt) {
                const p = parts.find((x) => x.ph.id === alt.ph.id);
                p ? p.meds.push(r.med.brand) : parts.push({ ph: alt.ph, meds: [r.med.brand] });
            }
        }
        split = parts.length > 1 ? parts : null;
    }

    return (
        <div>
            <SectionNav />
            <MyPlaceChip className="mb-3" />

            {rx && (
                <Card className="mb-3 flex items-center gap-3 bg-brand-50 p-3 text-sm">
                    <FileText className="h-5 w-5 text-brand-700" />
                    <div className="min-w-0 flex-1">
                        {st.L('প্রেসক্রিপশন', 'From prescription')} <b className="font-mono">{rx.code}</b>{st.L(' থেকে', '')} — {memberName(rx.patientId)}
                        {/* part already bought → only what is left comes in; say so, or "৪টার মধ্যে ১টা" looks like a mistake (walkthrough 2026-11-26) */}
                        {(() => {
                            const left = rxLeftItems(rx, masterOf(st)).length;
                            const all = (rx.items || []).length;
                            const last = (rx.dispenseLog || []).slice(-1)[0];
                            return left < all ? (
                                <span className="block text-xs text-muted">
                                    {st.L(`${bnDigits(all)}টার মধ্যে বাকি ${bnDigits(left)}টা দেখাচ্ছি — বাকিগুলো ${last ? `${fmtDate(last.at)}-এ ${last.by || 'দোকান'} থেকে` : 'আগেই'} নিয়েছেন`, `Showing the ${bnDigits(left)} left of ${bnDigits(all)} — you got the rest ${last ? `from ${last.by || 'a shop'} on ${fmtDate(last.at)}` : 'earlier'}`)}
                                </span>
                            ) : null;
                        })()}
                    </div>
                    <Button variant="ghost" className="shrink-0" onClick={() => navigate('/patient/medicines')}>{st.L('বদলান', 'Change')}</Button>
                </Card>
            )}

            {!rx && (
                <button onClick={() => setPhotoOrder(true)} className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-dashed border-brand-300 bg-brand-50/60 p-3 text-left active:bg-brand-50">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-brand-700 ring-1 ring-brand-200">
                        <Camera className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{st.L('প্রেসক্রিপশনের ছবি দিয়ে অর্ডার', 'Order with a prescription photo')}</span>
                        <span className="block text-xs text-muted">{st.L('নাম টাইপ করতে হবে না — ফার্মাসিস্ট কার্ট বানিয়ে দেবেন', 'No typing names — the pharmacist makes the cart for you')}</span>
                    </span>
                </button>
            )}

            <div className="relative mb-2">
                <Search className="absolute left-3 top-3 h-5 w-5 text-slate-400" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={st.L('ওষুধের নাম — নাপা, Seclo, প্যারাসিটামল…', 'Medicine name — Napa, Seclo, paracetamol…')} className="h-12 pl-10" />
            </div>
            {hits.length > 0 && (
                <Card className="mb-3 divide-y divide-line">
                    {hits.map((m) => (
                        <div key={m.id} className="flex items-center gap-2 px-3 py-2">
                            <button className="min-h-11 min-w-0 flex-1 text-left" onClick={() => setInfo(m)}>
                                <MedName med={m} bn className="text-sm" mainClassName="font-medium" />
                                <div className="truncate text-xs text-muted">
                                    <GenericName med={m} bn /> · {m.company}
                                </div>
                            </button>
                            <Button variant="soft" className="shrink-0" onClick={() => add(m)}><Plus className="h-4 w-4" /> {st.L('যোগ করুন', 'Add')}</Button>
                        </div>
                    ))}
                </Card>
            )}

            {cart.length === 0 ? (
                <Card className="p-4">
                    <EmptyState compact icon={Package} tone="slate" title={st.L('ওষুধের লিস্ট খালি', 'Medicine list is empty')} text={st.L('উপরে নাম লিখুন, অথবা নিচ থেকে একটায় ট্যাপ করে যোগ করুন।', 'Type a name above, or tap one below to add it.')} />
                    {recentMeds.length > 0 && (
                        <div className="mt-1">
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">{st.L('আগে যা নিয়েছেন', 'Bought before')}</div>
                            <div className="flex flex-wrap gap-2">
                                {recentMeds.map((m) => (
                                    <button key={m.id} type="button" onClick={() => add(m)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand-50 px-3.5 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
                                        <Plus className="h-4 w-4" /> {m.brand}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    <div className="mt-3">
                        <div className="mb-1.5 text-[13px] font-medium text-slate-700">{st.L('সবাই যা বেশি খোঁজে', 'Most searched')}</div>
                        <div className="flex flex-wrap gap-2">
                            {commonMeds.map((m) => (
                                <button key={m.id} type="button" onClick={() => add(m)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm ring-1 ring-line">
                                    <Plus className="h-4 w-4 text-slate-400" /> {m.brand}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="mt-4 text-center">
                        <LinkButton to="/patient/rx" arrow>
                            {st.L('প্রেসক্রিপশন থেকে খুঁজুন', 'Find from a prescription')}
                        </LinkButton>
                    </div>
                </Card>
            ) : (
                <>
                    <SectionTitle action={<Button variant="link" className="text-rose-600" onClick={async () => (cart.length < 2 || (await confirmAsk({ title: st.L('লিস্টের সব ওষুধ মুছবেন?', 'Remove all medicines from the list?'), body: st.L(`${cart.length}টা ওষুধ লিস্ট থেকে যাবে`, `${cart.length} medicines will be removed`), confirmText: st.L('হ্যাঁ, মুছুন', 'Yes, remove'), cancelText: st.L('না, রাখুন', 'No, keep'), tone: 'danger' }))) && setCart([])}>{st.L('সব মুছুন', 'Remove all')}</Button>}>
                        {st.L(`লিস্ট (${bnDigits(cart.length)}টি)`, `List (${bnDigits(cart.length)})`)}
                    </SectionTitle>
                    {qrCode && (
                        <button type="button" onClick={() => setShowQr(true)} className="mb-3 flex min-h-14 w-full items-center gap-3 rounded-2xl bg-brand-600 px-4 text-left text-white">
                            <FakeQR value={qrCode} size={36} className="rounded bg-white p-0.5" />
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold">{st.L('দোকানে দেখান', 'Show at shop')}</div>
                                <div className="text-xs opacity-85">{st.L('যেকোনো ফার্মেসিতে QR দেখালে লিস্ট সরাসরি বিক্রির পাতায় উঠবে', 'Show the QR at any pharmacy and the list goes straight to their sale screen')}</div>
                            </div>
                        </button>
                    )}
                    <PtModal open={showQr} onClose={() => setShowQr(false)} title={st.L('ফার্মেসিতে এই QR দেখান', 'Show this QR at the pharmacy')}>
                        <div className="space-y-3 text-center">
                            <FakeQR value={qrCode} size={180} className="mx-auto" />
                            <div className="font-mono text-lg font-bold tracking-widest">{qrCode}</div>
                            <p className="text-sm text-muted">{st.L('QR দেখানো মানেই আপনি অনুমতি দিলেন — ফার্মেসি শুধু এখনকার লিস্ট আর খোলা প্রেসক্রিপশন দেখবে।', 'Showing the QR means you give permission — the pharmacy sees only this list and open prescriptions.')}</p>
                            <ul className="space-y-1 text-left text-sm">
                                {cart.map((l) => (
                                    <li key={l.medicineId} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                                        <span>{medicineById(l.medicineId)?.brand}</span>
                                        <span>{fmtQty(l.qty, l.unit)}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </PtModal>
                    <div className="space-y-2">
                        {cart.map((l, i) => {
                            const m = medicineById(l.medicineId);
                            return (
                                <Card key={l.medicineId} className="p-3">
                                    <div className="flex items-start gap-2">
                                        <button className="min-w-0 flex-1 text-left" onClick={() => setInfo(m)}>
                                            <MedName med={m} bn mainClassName="font-medium">
                                                <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                            </MedName>
                                            <div className="text-xs text-muted">
                                                <GenericName med={m} bn /> {m.strength} · {taka(unitBase(m, l.unit) * m.mrp)}/{un(l.unit)}
                                            </div>
                                        </button>
                                        <button onClick={() => setCart((c) => c.filter((_, j) => j !== i))} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100" aria-label={st.L(`${m.brand} লিস্ট থেকে সরান`, `Remove ${m.brand} from the list`)}>
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <div className="mt-2 grid grid-cols-[1fr_7rem] gap-2">
                                        <QtyStepper value={l.qty} onChange={(v) => setLine(i, { qty: Math.max(1, v) })} />
                                        <Select value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })} className="h-12" aria-label={st.L('একক', 'Unit')}>
                                            {m.pack.map((p) => <option key={p.unit} value={p.unit}>{un(p.unit)}</option>)}
                                        </Select>
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                    <div className="mt-3">
                        <div className="mb-1 text-[13px] font-medium text-slate-700">{st.L('কার জন্য?', 'For whom?')}</div>
                        <MemberPicker value={forId} onChange={setForId} />
                    </div>

                    {/* The app decides the obvious choice: the nearest OPEN shop that has EVERYTHING → one tap to the order
                        sheet (pickup / delivery + cash already set; the patient sees the total and confirms). */}
                    {(() => {
                        const pick = results.filter((x) => isOpenNow(withGeo(x.ph)) && x.okCount === x.total).sort((a, b) => (a.ph.distanceKm ?? 99) - (b.ph.distanceKm ?? 99))[0];
                        if (!pick) return null;
                        return (
                            <Card data-tour="pt-order-best" className="anim-rise mb-3 border-emerald-300 bg-emerald-50 p-3.5">
                                <div className="text-xs font-semibold text-emerald-800">{st.L('সবচেয়ে সহজ — কাছে, খোলা, সব ওষুধ আছে', 'Easiest — nearby, open, has all medicines')}</div>
                                <div className="mt-1 font-semibold">{pick.ph.name}</div>
                                <div className="text-sm text-slate-700">
                                    {kmNear(pick.ph.distanceKm, pick.ph.approx)} · {st.L(`${bnDigits(pick.total)}টা ওষুধ`, `${bnDigits(pick.total)} medicines`)} · {taka(pick.price)}
                                    {pick.ph.delivery ? st.L(' · বাসায় দেয়', ' · delivers home') : st.L(' · দোকানে রেখে দেবে', ' · keeps it at the shop')}
                                </div>
                                <Button size="lg" className={cx('mt-2 w-full', attnClass())} onClick={() => setOpen(pick)}>
                                    <Package className="h-5 w-5" /> {pick.ph.delivery ? st.L('এখানে অর্ডার করুন', 'Order here') : st.L('রেখে দিতে বলুন', 'Ask them to keep it')}
                                </Button>
                            </Card>
                        );
                    })()}
                    <SectionTitle action={<ListMapToggle value={viewMode} onChange={setViewMode} className="@2xl:hidden" />}>{st.L('কোন ফার্মেসিতে আছে', 'Which pharmacies have it')}</SectionTitle>
                    {split && (
                        <Card className="mb-2 border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                            <div className="flex items-center gap-2 font-semibold"><Split className="h-4 w-4" /> {st.L('এক দোকানে সব নেই — ভাগ করে নিতে পারেন', 'No single shop has everything — you can split it')}</div>
                            {split.map((p) => <div key={p.ph.id}>• {p.ph.name}: {p.meds.join(', ')}</div>)}
                            <p className="mt-1 text-xs">{st.L('সাধারণত এক ফার্মেসি থেকে সব নেওয়াই ভালো। ভাগ করলে প্রতিটি ফার্মেসিতে আলাদা অর্ডার দিন।', "It's usually best to get everything from one pharmacy. If you split, place a separate order at each.")}</p>
                        </Card>
                    )}
                    <div className="no-scrollbar -mx-4 mb-2 flex gap-2 overflow-x-auto px-4" role="group" aria-label={st.L('ফিল্টার', 'Filters')}>
                        {PH_FILTERS.map((f) => (
                            <button
                                key={f.key}
                                type="button"
                                aria-pressed={filters.includes(f.key)}
                                onClick={() => setFilters((x) => (x.includes(f.key) ? x.filter((k) => k !== f.key) : [...x, f.key]))}
                                className={cx('flex h-11 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-medium ring-1 transition', filters.includes(f.key) ? 'bg-ink text-white ring-ink' : 'bg-white text-slate-600 ring-line')}
                            >
                                {filters.includes(f.key) && <Check className="h-3.5 w-3.5" />} {st.L(f.label, f.en)}
                            </button>
                        ))}
                    </div>
                    {areaIds && (
                        <button type="button" onClick={() => setAreaIds(null)} className="mb-2 flex h-11 items-center gap-1 rounded-full bg-slate-100 px-3 text-sm">
                            {st.L(`ম্যাপের এই এলাকা · ${bnDigits(shown.length)}টা`, `This map area · ${bnDigits(shown.length)}`)} <X className="h-4 w-4" /> <span className="sr-only">{st.L('সব দেখান', 'Show all')}</span>
                        </button>
                    )}
                    <div className="@container">
                        <div className="@2xl:grid @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @2xl:gap-3">
                            <div data-tour="pt-pharmacy-results" className={cx('space-y-2', viewMode === 'map' && 'hidden @2xl:block')}>
                                {!shown.length &&
                                    (filters.length || areaIds ? (
                                        <EmptyState compact icon={Store} tone="slate" title={st.L('এই ফিল্টারে কোনো ফার্মেসি নেই', 'No pharmacy matches this filter')} text={st.L('একটা ফিল্টার বন্ধ করে দেখুন।', 'Try turning one filter off.')} actionLabel={st.L('সব ফিল্টার মুছুন', 'Clear all filters')} onAction={() => { setFilters([]); setAreaIds(null); }} />
                                    ) : (
                                        <EmptyState compact icon={Store} tone="slate" title={st.L('কাছের কোনো ফার্মেসিতে পাওয়া যায়নি', 'Not found at any nearby pharmacy')} text={st.L('প্রেসক্রিপশনের ছবি পাঠালে ফার্মাসিস্ট খুঁজে দেবেন।', 'Send a prescription photo and a pharmacist will find it.')} actionLabel={st.L('ছবি দিয়ে অর্ডার', 'Order with photo')} onAction={() => setPhotoOrder(true)} />
                                    ))}
                                {shown.map(({ r, it }) => {
                                    const full = r.okCount === r.total;
                                    const lit = hoverId === it.id || selId === it.id;
                                    return (
                                        <button
                                            key={r.ph.id}
                                            id={`ph-row-${r.ph.id}`}
                                            onClick={() => setOpen(r)}
                                            onMouseEnter={() => setHoverId(it.id)}
                                            onMouseLeave={() => setHoverId(null)}
                                            onFocus={() => setHoverId(it.id)}
                                            onBlur={() => setHoverId(null)}
                                            className={cx('block w-full rounded-2xl border bg-white p-3 text-left transition active:bg-slate-50', full && it.open ? 'border-emerald-300' : 'border-line', !it.open && 'opacity-70', lit && 'ring-2 ring-brand-500')}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 font-semibold"><Store className="h-4 w-4 text-brand-700" /> {r.ph.name} {it.verified && <BadgeCheck className="h-4 w-4 text-brand-600" aria-label={st.L('যাচাই করা', 'Verified')} />}</div>
                                                    <div className="text-xs text-muted"><AreaName area={r.ph} />{!it.open && st.L(' · এখন বন্ধ', ' · closed now')}{it.hoursLabel && ` · ${it.hoursLabel}`}</div>
                                                    {!r.ph.live && r.ph.connected === false && <div className="text-xs font-medium text-sky-700">{st.L('অ্যাপে নেই — অর্ডার ফোনে নিশ্চিত করা হবে', 'Not on the app — the order will be confirmed by phone')}</div>}
                                                </div>
                                                <div className="text-right">
                                                    <div className="font-semibold tabular-nums" data-tip={st.L('এই দোকানে যা আছে, তার মোট দাম', 'Total price of what this shop has')}>{taka(r.price)}</div>
                                                </div>
                                            </div>
                                            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
                                                <Badge tone={full ? 'green' : r.okCount ? 'amber' : 'red'}>
                                                    {st.L(`${bnDigits(r.okCount)}/${bnDigits(r.total)}টি আছে`, `${bnDigits(r.okCount)}/${bnDigits(r.total)} available`)} {full && '✓'}
                                                </Badge>
                                                <Badge><MapPin className="h-3 w-3" /> {kmNear(r.ph.distanceKm, r.ph.approx)}</Badge>
                                                <Badge tone={r.ph.delivery ? 'blue' : 'slate'}><Truck className="h-3 w-3" /> {r.ph.delivery ? st.L('ডেলিভারি আছে', 'Delivers') : st.L('ডেলিভারি নেই', 'No delivery')}</Badge>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            <div className={cx(viewMode === 'list' && 'hidden @2xl:block')}>
                                <div className="@2xl:sticky @2xl:top-20">
                                    <NearbyMap
                                        items={chipShown.map((x) => x.it)}
                                        areaActive={!!areaIds}
                                        me={{ ...myLocOf(st), label: st.L('আপনি এখানে', 'You are here') }}
                                        selectedId={selId}
                                        onSelect={setSelId}
                                        hoveredId={hoverId}
                                        onHover={setHoverId}
                                        onAreaChange={setAreaIds}
                                        height={420}
                                        actions={(it) => {
                                            const r = chipShown.find((x) => x.it.id === it.id)?.r;
                                            return [
                                                r && { key: 'order', label: it.raw.delivery ? st.L('অর্ডার / রেখে দিন', 'Order / keep it') : st.L('রেখে দিতে বলুন', 'Ask them to keep it'), icon: Package, primary: true, disabled: !r.okCount, onClick: () => setOpen(r) },
                                                it.phone && { key: 'call', label: st.L('কল', 'Call'), icon: Phone, href: `tel:${it.phone}` },
                                            ];
                                        }}
                                        note={st.L('দূরত্ব আনুমানিক (সোজা পথে)', 'Distance is approximate (straight line)')}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}

            <MedicineInfoSheet med={info} onClose={() => setInfo(null)} />
            {photoOrder && (
                <PhotoOrderSheet
                    onClose={() => setPhotoOrder(false)}
                    onDone={() => {
                        setPhotoOrder(false);
                        navigate('/patient/orders');
                    }}
                />
            )}
            {open && (
                <OrderSheet
                    match={open}
                    forPatientId={forId}
                    rxId={rx?.id}
                    onClose={() => setOpen(null)}
                    onDone={() => {
                        setOpen(null);
                        navigate('/patient/orders');
                    }}
                />
            )}
        </div>
    );
}

/* ---------------- Orders ---------------- */

// [status, বাংলা, English]
const homeSteps = [['new', 'পাঠানো', 'Sent'], ['accepted', 'ফার্মেসি নিয়েছে', 'Accepted'], ['preparing', 'তৈরি হচ্ছে', 'Preparing'], ['out', 'পথে', 'On the way'], ['delivered', 'পৌঁছেছে', 'Delivered']];
const pickupSteps = [['new', 'পাঠানো', 'Sent'], ['accepted', 'ফার্মেসি নিয়েছে', 'Accepted'], ['preparing', 'তৈরি হচ্ছে', 'Preparing'], ['ready', 'নিতে আসুন', 'Ready to collect'], ['delivered', 'নেওয়া হয়েছে', 'Collected']];
const statusAlias = { out_for_delivery: 'out', dispatched: 'out', completed: 'delivered', confirmed: 'accepted', packed: 'preparing' };

const lineValue = (medicineById, l) => {
    const m = medicineById(l.medicineId);
    return m ? unitBase(m, l.unit) * l.qty * m.mrp : 0;
};
const RETURN_REASONS = ['ভুল ওষুধ এসেছে', 'প্যাকেট ক্ষতিগ্রস্ত / ভাঙা', 'মেয়াদ কম / মেয়াদ শেষ', 'ডাক্তার ওষুধ বদলেছেন', 'বেশি এসেছে']; // saved as-is with the return
const RETURN_REASONS_EN = ['Wrong medicine came', 'Pack damaged / broken', 'Short expiry / expired', 'Doctor changed the medicine', 'Too much came'];
const PAY_BN = { COD: 'হাতে ক্যাশ', Cash: 'ক্যাশ', bKash: 'bKash', Nagad: 'Nagad', Card: 'কার্ড' };
const PAY_EN = { COD: 'Cash on delivery', Cash: 'Cash', bKash: 'bKash', Nagad: 'Nagad', Card: 'Card' };

/** When a step happened (order log; aliases like out_for_delivery → out). */
const stepAt = (o, k) => (o.log || []).filter((x) => (statusAlias[x.s] || x.s) === k).pop()?.at || (k === 'new' ? o.at : null);

/** The no-login tracking link /o/{id}?t= — share sheet on phones (WhatsApp …), copy on desktop. */
async function shareTrack(o, notify) {
    const url = `${window.location.href.split('#')[0]}#/o/${o.id}?t=${o.track}`;
    try {
        if (navigator.share) return await navigator.share({ title: lx(`অর্ডার ${o.id}`, `Order ${o.id}`), text: lx('ওষুধের অর্ডার কোথায় আছে দেখুন', 'See where the medicine order is'), url });
        await navigator.clipboard.writeText(url);
        notify(lx('ট্র্যাকিং লিংক কপি হয়েছে — পরিবারকে পাঠান', 'Tracking link copied — send it to your family'));
    } catch {
        /* share closed */
    }
}
const RETURN_LABEL = { requested: ['ফেরতের অনুরোধ পাঠানো', 'amber', 'Return request sent'], approved: ['ফেরত মেনে নিয়েছে — পিকআপ আসবে', 'blue', 'Return accepted — pickup will come'], refunded: ['টাকা ফেরত হয়েছে', 'green', 'Money refunded'], rejected: ['ফেরত বাতিল', 'red', 'Return declined'] };

function ReturnSheet({ order, onClose }) {
    const { medicineById, pat_requestReturn, notify, L } = useStore();
    const [qty, setQty] = useState(() => order.lines.map(() => 0));
    const [reason, setReason] = useState(RETURN_REASONS[0]);
    const [photo, setPhoto] = useState(false);
    const [refundTo, setRefundTo] = useState(order.payment === 'bKash' ? 'bKash' : 'Cash');
    const amount = Math.round(order.lines.reduce((a, l, i) => a + (lineValue(medicineById, l) / l.qty) * qty[i], 0));
    const send = () => {
        if (!qty.some(Boolean)) return notify(L('কোন ওষুধ ফেরত দেবেন, বাছুন', 'Choose which medicine to return'), 'error');
        pat_requestReturn(order.id, { lines: order.lines.map((l, i) => ({ ...l, qty: qty[i] })).filter((l) => l.qty > 0), reason, photo, refundTo, amount });
        onClose();
    };
    return (
        <PtModal open onClose={onClose} title={`${L('ফেরত', 'Return')} — ${order.id}`} dirty={qty.some(Boolean)} dirtyText={L('বাছাই করা ফেরত বাদ যাবে।', 'Your chosen return will be lost.')} footer={<Button className="w-full" size="lg" onClick={send}>{L('ফেরতের অনুরোধ পাঠান', 'Send return request')} · {taka(amount)}</Button>}>
            <div className="space-y-4">
                <div className="space-y-2">
                    {order.lines.map((l, i) => {
                        const m = medicineById(l.medicineId);
                        return (
                            <div key={i} className="rounded-xl border border-line p-3">
                                <div className="flex items-center justify-between text-sm">
                                    <span className="font-medium">{m?.brand}</span>
                                    <span className="text-xs text-muted">{L('কিনেছেন', 'Bought')} {fmtQty(l.qty, l.unit)}</span>
                                </div>
                                <div className="mt-2 grid grid-cols-[1fr_auto] items-center gap-2">
                                    <QtyStepper min={0} value={qty[i]} onChange={(v) => setQty((q) => q.map((x, j) => (j === i ? Math.min(l.qty, v) : x)))} />
                                    <span className="w-16 text-sm">{un(l.unit)}</span>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div className="space-y-1.5">
                    <div className="text-[13px] font-medium text-slate-700">{L('কারণ', 'Reason')}</div>
                    {RETURN_REASONS.map((r, i) => (
                        <CheckRow key={r} radio name="ret-reason" value={r} checked={reason === r} onChange={() => setReason(r)} label={L(r, RETURN_REASONS_EN[i])} className="ring-1 ring-line" />
                    ))}
                </div>
                <Button variant="outline" className="w-full" onClick={() => setPhoto(!photo)}>
                    <Camera className="h-4 w-4" /> {photo ? L('ছবি যোগ হয়েছে ✓', 'Photo added ✓') : L('ওষুধ/প্যাকেটের ছবি দিন', 'Add a photo of the medicine / pack')}
                </Button>
                <Field label={L('টাকা কোথায় ফেরত নেবেন', 'Where to get the money back')}>
                    <Segmented value={refundTo} onChange={setRefundTo} options={[{ value: 'Cash', label: L('নগদ (পিকআপের সময়)', 'Cash (at pickup)') }, { value: 'bKash', label: 'bKash' }]} />
                </Field>
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{L('ডেলিভারির ৭ দিনের মধ্যে, না খোলা পাতা/বোতল ফেরত নেওয়া হয়। ফ্রিজে রাখা ওষুধ (ইনসুলিন, ভ্যাকসিন) ও কাটা পাতা ফেরত হয় না। ফার্মাসিস্ট দেখে চূড়ান্ত করবেন।', 'Unopened strips / bottles are taken back within 7 days of delivery. Fridge medicines (insulin, vaccines) and cut strips cannot be returned. The pharmacist decides after checking.')}</p>
            </div>
        </PtModal>
    );
}

export function Orders() {
    const { orders, networkPharmacies, medicineById, setOrderStatus, notify, pat_demoBuildCart, pat_confirmQuote, pat_resolveReturn, ord_phoneConfirm, L } = useStore();
    const { memberName } = usePatient();
    const navigate = useNavigate();
    const [ret, setRet] = useState(null);
    const mine = orders.filter((o) => o.patientId === ME);
    return (
        <div>
            <SectionNav />
            {/* each order card below already shows its own steps (the progress row) */}
            <HowItWorks
                id="patient-orders"
                steps={[
                    { icon: ShoppingCart, t: L('অর্ডার দিন', 'Place an order') },
                    { icon: Store, t: L('দোকান রাজি হয়', 'The shop accepts') },
                    { icon: Truck, t: L('বাসায় / দোকান থেকে', 'Home / from the shop') },
                ]}
                note={L('কোনো ওষুধ কম থাকলে দোকান বদলানো কার্ট পাঠায় — আপনি কনফার্ম করলে তবেই প্যাক হয়, না চাইলে বাতিল', "If a medicine is short, the shop sends a changed cart — it's packed only after you confirm; cancel if you don't want it")}
            />
            {mine.length === 0 && <EmptyState icon={Package} title={L('এখনো কোনো অর্ডার নেই', 'No orders yet')} text={L('কাছের ফার্মেসিতে ওষুধ খুঁজে বাসায় আনান বা রেখে দিতে বলুন।', 'Find medicines at a nearby pharmacy and get them delivered or kept for you.')} actionLabel={L('ওষুধ খুঁজুন', 'Find medicines')} to="/patient/medicines" />}
            <div className="space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-3 lg:space-y-0">
                {mine.map((o) => {
                    const ph = networkPharmacies.find((p) => p.id === o.pharmacyId);
                    const steps = o.delivery === 'home' ? homeSteps : pickupSteps;
                    const status = statusAlias[o.status] || o.status;
                    const idx = steps.findIndex(([k]) => k === status);
                    const stopped = ['cancelled', 'rejected'].includes(status);
                    const total = o.total ?? o.lines.reduce((a, l) => a + lineValue(medicineById, l), 0) + (o.deliveryCharge || 0);
                    const photoStage = o.kind === 'photo' && ['photo_review', 'quote'].includes(status);
                    const deliveredAt = o.deliveredAt || o.confirmedAt || o.at;
                    const canReturn = status === 'delivered' && !o.return && Date.now() - new Date(deliveredAt) < 7 * 864e5;
                    return (
                        <Card key={o.id} className={cx('p-3', status === 'quote' && 'border-amber-300')}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                                        {ph?.name}
                                        {o.kind === 'photo' && <Badge tone="violet"><Camera className="h-3 w-3" /> {L('প্রেসক্রিপশনের ছবি', 'Prescription photo')}</Badge>}
                                    </div>
                                    <div className="text-xs text-muted">{o.id} · {fmtDate(o.at)} {fmtTime(o.at)} · {memberName(o.forPatientId || ME)}</div>
                                </div>
                                <div className="shrink-0 text-right">
                                    <div className="font-semibold tabular-nums">{status === 'photo_review' ? '—' : taka(total)}</div>
                                    <div className="text-xs text-muted">{L(PAY_BN[o.payment], PAY_EN[o.payment]) || o.payment} · {o.delivery === 'home' ? L('বাসায়', 'Home') : L('দোকান থেকে', 'From shop')}</div>
                                </div>
                            </div>
                            {o.lines.length > 0 && <div className="mt-2 text-[13px] text-slate-600">{o.lines.map((l) => `${medicineById(l.medicineId)?.brand} × ${fmtQty(l.qty, l.unit)}`).join(', ')}</div>}
                            {status === 'photo_review' && (
                                <div className="mt-2 rounded-xl bg-slate-50 p-3 text-sm">
                                    <div className="flex items-center gap-2 font-medium"><Hourglass className="h-4 w-4 text-amber-600" /> {L('ফার্মাসিস্ট ছবি দেখে কার্ট বানাচ্ছেন', 'The pharmacist is making the cart from the photo')}</div>
                                    <div className="text-xs text-muted">{o.photo}{o.note ? ` · “${o.note}”` : ''}</div>
                                    <Button variant="ghost" className="mt-1" onClick={() => pat_demoBuildCart(o.id)}>{L('ডেমো: ফার্মেসি কার্ট পাঠাল', 'Demo: pharmacy sent the cart')}</Button>
                                </div>
                            )}
                            {status === 'quote' && (
                                <div className="mt-2 rounded-xl bg-amber-50 p-3 text-sm">
                                    <div className="font-medium text-amber-900">{L('ফার্মেসির কার্ট — দেখে কনফার্ম করুন', "Pharmacy's cart — check and confirm")}</div>
                                    <div className="mt-1 space-y-0.5">
                                        {o.lines.map((l, i) => (
                                            <div key={i} className="flex justify-between text-[13px]">
                                                <span>{medicineById(l.medicineId)?.brand} × {fmtQty(l.qty, l.unit)}</span>
                                                <span className="tabular-nums">{taka(lineValue(medicineById, l))}</span>
                                            </div>
                                        ))}
                                        {o.deliveryCharge > 0 && <div className="flex justify-between text-[13px]"><span>{L('ডেলিভারি', 'Delivery')}</span><span className="tabular-nums">{taka(o.deliveryCharge)}</span></div>}
                                    </div>
                                    {o.pharmacistNote && <p className="mt-1 text-xs text-amber-800">💬 {o.pharmacistNote}</p>}
                                    <div className="mt-2 grid grid-cols-2 gap-2">
                                        <Button variant="outline" onClick={() => pat_confirmQuote(o.id, false)}>{L('বাতিল', 'Cancel')}</Button>
                                        <Button onClick={() => pat_confirmQuote(o.id, true)}>{L('কনফার্ম করুন', 'Confirm')} · {taka(total)}</Button>
                                    </div>
                                </div>
                            )}
                            {o.return && (
                                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2 text-xs">
                                    <Undo2 className="h-4 w-4" />
                                    <Badge tone={RETURN_LABEL[o.return.status][1]}>{L(RETURN_LABEL[o.return.status][0], RETURN_LABEL[o.return.status][2])}</Badge>
                                    <span className="text-muted">{L(o.return.reason, RETURN_REASONS_EN[RETURN_REASONS.indexOf(o.return.reason)])} · {taka(o.return.amount)} → {L(PAY_BN[o.return.refundTo], PAY_EN[o.return.refundTo]) || o.return.refundTo}</span>
                                    {o.return.status === 'requested' && (
                                        <Button variant="ghost" onClick={() => pat_resolveReturn(o.id, 'approved')}>{L('ডেমো: ফার্মেসি মেনে নিল', 'Demo: pharmacy accepted')}</Button>
                                    )}
                                    {o.return.status === 'approved' && (
                                        <Button variant="ghost" onClick={() => pat_resolveReturn(o.id, 'refunded')}>{L('ডেমো: পিকআপ ও টাকা ফেরত', 'Demo: pickup and refund')}</Button>
                                    )}
                                </div>
                            )}
                            {photoStage ? null : stopped ? (
                                <Badge tone="red" className="mt-3">{status === 'cancelled' ? L('বাতিল করা হয়েছে', 'Cancelled') : L('ফার্মেসি বাতিল করেছে', 'Cancelled by pharmacy')}</Badge>
                            ) : (
                                <div className="mt-3 flex items-start">
                                    {steps.map(([k, l, en], i) => (
                                        <div key={k} className="flex flex-1 flex-col items-center text-center">
                                            <div className="flex w-full items-center">
                                                <div className={cx('h-0.5 flex-1', i === 0 ? 'bg-transparent' : i <= idx ? 'bg-emerald-500' : 'bg-slate-200')} />
                                                <div className={cx('grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold', i <= idx ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500')}>
                                                    {i < idx || (i === idx && k === 'delivered') ? <Check className="h-3.5 w-3.5" /> : bnDigits(i + 1)}
                                                </div>
                                                <div className={cx('h-0.5 flex-1', i === steps.length - 1 ? 'bg-transparent' : i < idx ? 'bg-emerald-500' : 'bg-slate-200')} />
                                            </div>
                                            <div className={cx('mt-1 text-[11px] leading-tight', i === idx ? 'font-semibold text-ink' : 'text-muted')}>{L(l, en)}</div>
                                            {/* when it happened (order log) */}
                                            {i <= idx && stepAt(o, k) && <div className="text-[10px] tabular-nums text-muted">{fmtTime(stepAt(o, k))}</div>}
                                        </div>
                                    ))}
                                </div>
                            )}
                            {/* the shop is not on the app: confirmed by a phone call, never left waiting */}
                            {o.offApp && status === 'new' && (
                                <div className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                                    <div className="font-medium">{L('এই দোকান অ্যাপে নেই — আমরা ফোন করে নিশ্চিত করছি', "This shop isn't on the app — we're confirming by phone")}</div>
                                    <div className="text-xs">{L('সাধারণত ১৫ মিনিটের মধ্যে। চাইলে নিজেও ফোন করুন', 'Usually within 15 minutes. You can call too')}{ph?.phone ? `: ${ph.phone}` : ''}{L('।', '.')}</div>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {ph?.phone && <a href={`tel:${ph.phone.replace(/[^\d+]/g, '')}`} className="inline-flex h-10 items-center gap-1 rounded-lg bg-white px-3 text-sm font-medium ring-1 ring-sky-200"><Phone className="h-4 w-4" /> {L('দোকানে ফোন', 'Call shop')}</a>}
                                        <Button variant="ghost" onClick={() => ord_phoneConfirm(o.id, true)}>{L('ডেমো: দোকান রাজি', 'Demo: shop agreed')}</Button>
                                        <Button variant="ghost" onClick={() => ord_phoneConfirm(o.id, false)}>{L('ডেমো: দোকানে নেই', 'Demo: shop does not have it')}</Button>
                                    </div>
                                </div>
                            )}
                            {status === 'rejected' && o.rejectReason && <p className="mt-2 text-xs text-rose-700">{L('কারণ', 'Reason')}: {o.rejectReason}</p>}
                            {o.rider && status === 'out' && (
                                <a href={`tel:${o.rider.phone.replace(/[^\d+]/g, '')}`} className="mt-2 flex min-h-11 items-center gap-2 rounded-xl bg-violet-50 px-3 text-sm text-violet-900 dark:bg-violet-950/40 dark:text-violet-200">
                                    <Truck className="h-4 w-4" /> {L('রাইডার', 'Rider')} {o.rider.name} · <span className="font-semibold">{o.rider.phone}</span> <Phone className="ml-auto h-4 w-4" />
                                </a>
                            )}
                            <div className="mt-3 flex flex-wrap gap-2">
                                {status === 'new' && (
                                    <Button
                                        variant="outline"
                                        className="text-rose-600"
                                        onClick={async () => {
                                            if (!(await confirmAsk({ title: L('অর্ডার বাতিল করবেন?', 'Cancel this order?'), body: `${ph?.name || ''} · ${o.id} · ${taka(total)}`, confirmText: L('হ্যাঁ, বাতিল করুন', 'Yes, cancel'), cancelText: L('না, রাখুন', 'No, keep'), tone: 'danger' }))) return;
                                            setOrderStatus(o.id, 'cancelled');
                                            notify(L('অর্ডার বাতিল হয়েছে', 'Order cancelled'), 'error');
                                        }}
                                    >
                                        {L('বাতিল করুন', 'Cancel')}
                                    </Button>
                                )}
                                {!stopped && !photoStage && idx >= 0 && idx < steps.length - 1 && (
                                    <Button variant="ghost" onClick={() => { setOrderStatus(o.id, steps[idx + 1][0]); notify(L(`ডেমো: ফার্মেসি আপডেট — ${steps[idx + 1][1]}`, `Demo: pharmacy update — ${steps[idx + 1][2]}`)); }}>
                                        {L('ডেমো: ফার্মেসির পরের ধাপ', "Demo: pharmacy's next step")}
                                    </Button>
                                )}
                                {(status === 'delivered' || stopped) && (
                                    <Button variant="soft" onClick={() => navigate(`/patient/medicines?reorder=${o.id}`)}>{L('আবার অর্ডার করুন', 'Order again')}</Button>
                                )}
                                {/* family can follow it without the app or an SMS */}
                                {o.track && !stopped && status !== 'delivered' && (
                                    <Button variant="ghost" onClick={() => shareTrack(o, notify)}>
                                        <Share2 className="h-4 w-4" /> {L('ট্র্যাকিং লিংক', 'Tracking link')}
                                    </Button>
                                )}
                                {canReturn && (
                                    <Button variant="outline" onClick={() => setRet(o)}>
                                        <Undo2 className="h-4 w-4" /> {L('ফেরত দিন', 'Return')}
                                    </Button>
                                )}
                                {status === 'delivered' && !o.return && !canReturn && <span className="self-center text-xs text-muted">{L('ফেরতের ৭ দিন পেরিয়ে গেছে', 'The 7-day return time has passed')}</span>}
                            </div>
                        </Card>
                    );
                })}
            </div>
            {ret && <ReturnSheet order={ret} onClose={() => setRet(null)} />}
        </div>
    );
}

/* ---------------- Waiting for stock ---------------- */

export function Waiting() {
    const st = useStore();
    const { pat_waitlist, medicines, medicineById, stockOf, networkPharmacies, pat_updateWait, pat_removeWait, pat_addWait, placeOrder, addRequest } = st;
    const { me, memberName, active } = usePatient();
    const [add, setAdd] = useState(false);
    const [form, setForm] = useState({ medicineId: 8, pharmacyId: 'shifa', qty: 1, unit: 'Strip', patientId: active.id });

    // Our demo shop's asks on my phone come from the shop's শর্ট লিস্ট itself (one record — lib/requestArrive): an ask
    // made at the counter shows here too, and "রাখা আছে" is what the shop really holds, not a guess from the stock.
    const asks = asksOnPhone(st, me?.phone);
    const askById = new Map(asks.map((r) => [r.id, r]));
    const STAGE = { waiting: 'waiting', ordered: 'ordered', kept: 'kept', arrived: 'available' };
    const rows = [
        ...pat_waitlist
            .filter((w) => !w.requestId || askById.has(w.requestId) || w.status === 'reserved')
            .map((w) => {
                const r = w.requestId && askById.get(w.requestId);
                if (r && w.status !== 'reserved') return { ...w, status: STAGE[r.stage], until: r.reservedUntil };
                // stock kept for someone else (শর্ট লিস্টে তুলে রাখা, accepted online orders) is not free to take
                const live = w.pharmacyId === 'shifa' && w.status === 'waiting' && stockOf(w.medicineId) - reservedIn(st, w.medicineId).qty >= unitBase(medicineById(w.medicineId), w.unit) * w.qty;
                return { ...w, status: live ? 'available' : w.status };
            }),
        ...asks
            .filter((r) => r.medicineId != null && !pat_waitlist.some((w) => w.requestId === r.id))
            .map((r) => ({ id: r.id, fromShop: true, patientId: active.id, medicineId: r.medicineId, pharmacyId: 'shifa', qty: r.qty || 1, unit: r.unit || 'Strip', at: r.at, status: STAGE[r.stage], until: r.reservedUntil })),
    ];

    const reserve = (w) => {
        placeOrder({ patientId: ME, forPatientId: w.patientId, pharmacyId: w.pharmacyId, lines: [{ medicineId: w.medicineId, unit: w.unit, qty: w.qty }], delivery: 'pickup', payment: 'COD', deliveryCharge: 0, reserveMinutes: 24 * 60 });
        pat_updateWait(w.id, { status: 'reserved' });
    };

    const save = () => {
        const med = medicineById(Number(form.medicineId));
        // our shop: the ask goes on its শর্ট লিস্ট and this row follows it (requestId)
        const requestId = form.pharmacyId === 'shifa' ? addRequest({ medicineId: med.id, name: med.brand, qty: form.qty, unit: form.unit, reason: 'out_of_stock', customer: me.name, phone: me.phone, urgent: false, source: 'patient-app' }) : undefined;
        pat_addWait({ patientId: form.patientId, medicineId: med.id, pharmacyId: form.pharmacyId, qty: form.qty, unit: form.unit, ...(requestId ? { requestId } : {}) });
        setAdd(false);
    };

    const WAIT_MAP = {
        waiting: { bn: 'অপেক্ষায়', en: 'Waiting', tone: 'amber' },
        ordered: { bn: 'দোকান অর্ডার দিয়েছে', en: 'Shop ordered it', tone: 'blue' },
        kept: { bn: 'আপনার জন্য রাখা', en: 'Kept for you', tone: 'green' },
        available: { bn: 'স্টকে এসেছে', en: 'In stock', tone: 'green' },
        reserved: { bn: 'রেখে দেওয়া', en: 'Reserved', tone: 'blue' },
    };

    return (
        <div>
            <SectionNav />
            <Button variant="soft" className="mb-3 w-full" onClick={() => setAdd(true)}>
                <Plus className="h-4 w-4" /> {st.L('নতুন ওষুধ চান', 'Ask for a medicine')}
            </Button>
            {rows.length === 0 && <EmptyState icon={Hourglass} tone="slate" title={st.L('কোনো ওষুধের অপেক্ষায় নেই', 'Not waiting for any medicine')} text={st.L('দোকানে কোনো ওষুধ না পেলে এখানে যোগ করুন — স্টকে এলে জানাবো।', "If a shop doesn't have a medicine, add it here — we'll tell you when it's in stock.")} />}
            <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
                {rows.map((w) => {
                    const med = medicineById(w.medicineId);
                    const ph = networkPharmacies.find((p) => p.id === w.pharmacyId);
                    return (
                        <Card key={w.id} className={cx('p-3', w.status === 'available' && 'border-emerald-300')}>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-semibold">
                                        {med?.brand} <span className="font-normal text-muted">× {fmtQty(w.qty, w.unit)}</span>
                                    </div>
                                    <div className="text-xs text-muted">
                                        {ph?.name} · {memberName(w.patientId)} · {fmtDate(w.at)}
                                    </div>
                                </div>
                                <StatusBadge status={w.status} map={WAIT_MAP} />
                            </div>
                            {w.status === 'available' && <p className="mt-2 text-[13px] text-emerald-800">{st.L('চাইলে ২৪ ঘণ্টা আপনার জন্য রেখে দেবে।', 'They can keep it for you for 24 hours.')}</p>}
                            {w.status === 'kept' && w.until && <p className="mt-2 text-[13px] font-medium text-emerald-800">{st.L(`${fmtDate(w.until)} ${fmtTime(w.until)} পর্যন্ত রাখা — এসে নিয়ে যান`, `Kept until ${fmtDate(w.until)} ${fmtTime(w.until)} — come and collect`)}</p>}
                            {w.fromShop && <p className="mt-2 text-xs text-muted">{st.L('দোকানে বলেছিলেন — দোকান লিখে রেখেছে', 'You asked at the shop — the shop noted it')}</p>}
                            {!w.fromShop && <div className="mt-3 flex items-center gap-2">
                                <div className="flex min-h-11 flex-1 items-center gap-2 text-sm">
                                    <Bell className="h-4 w-4 shrink-0 text-slate-400" />
                                    <span className="flex-1">{st.L('স্টকে এলে জানাবেন', 'Tell me when in stock')}</span>
                                    <Toggle checked={w.notify} onChange={(v) => pat_updateWait(w.id, { notify: v })} label={st.L(`${med?.brand || ''} স্টকে এলে জানাবেন`, `Tell me when ${med?.brand || ''} is in stock`)} />
                                </div>
                                {w.status === 'available' && <Button onClick={() => reserve(w)}>{st.L('রেখে দিন', 'Keep it for me')}</Button>}
                                <Button size="icon" variant="ghost" onClick={() => pat_removeWait(w.id)} aria-label={st.L(`${med?.brand || ''} লিস্ট থেকে সরান`, `Remove ${med?.brand || ''} from the list`)}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>}
                        </Card>
                    );
                })}
            </div>
            <p className="mt-4 text-center text-xs text-muted">{st.L('মাল এলে অ্যাপে জানাবে (ফ্রি), আর ২৪ ঘণ্টা আপনার জন্য রেখে দেবে।', "When it comes you are told here in the app (free), and it is kept for you for 24 hours.")}</p>

            <PtFormDrawer open={add} onClose={() => setAdd(false)} title={st.L('স্টকে এলে জানান', 'Tell me when in stock')} saveText={st.L('অনুরোধ পাঠান', 'Send request')} onSave={save}>
                <div className="space-y-4">
                    <MemberPicker value={form.patientId} onChange={(v) => setForm((f) => ({ ...f, patientId: v }))} />
                    <Field label={st.L('ওষুধ', 'Medicine')}>
                        <Select value={form.medicineId} onChange={(e) => { const m = medicineById(Number(e.target.value)); setForm((f) => ({ ...f, medicineId: m.id, unit: m.sell.includes('Strip') ? 'Strip' : m.sell[m.sell.length - 1] })); }}>
                            {medicines.map((m) => <option key={m.id} value={m.id}>{m.brand} — {medBn(m)}</option>)}
                        </Select>
                    </Field>
                    <Field label={st.L('ফার্মেসি', 'Pharmacy')}>
                        <Select value={form.pharmacyId} onChange={(e) => setForm((f) => ({ ...f, pharmacyId: e.target.value }))}>
                            {networkPharmacies.map((p) => <option key={p.id} value={p.id}>{p.name} — {areaText(p)}</option>)}
                        </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <QtyStepper value={form.qty} onChange={(v) => setForm((f) => ({ ...f, qty: Math.max(1, v) }))} />
                        <Select value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} className="h-12" aria-label={st.L('একক', 'Unit')}>
                            {medicineById(Number(form.medicineId)).pack.map((p) => <option key={p.unit} value={p.unit}>{un(p.unit)}</option>)}
                        </Select>
                    </div>
                </div>
            </PtFormDrawer>
        </div>
    );
}
