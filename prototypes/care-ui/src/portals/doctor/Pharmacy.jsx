// Medicine & Pharmacy — medicine search, Prescription Match (5/5, 4/5…), order for patient, connected pharmacies + credit.

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Store, Truck, MapPin, ShoppingBag, Link2, Pill, CheckCircle2, XCircle, ChevronDown } from 'lucide-react';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, FormPopover, InfoButton, Input, Menu, Modal, PageHeader, Segmented, SectionTitle, StatusBadge } from '../../ui/kit';
import { cx, digits, fmtDate, fmtKm, taka, unitName, getFormatLang } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { useDoc } from './lib';

const PRICE_FACTOR = { shifa: 1, lazz: 0.97, popular: 1.02, maa: 0.99, rahman: 1 };

export default function PharmacyPage() {
    const { L } = useDoc();
    const [sp] = useSearchParams();
    const [tab, setTab] = useState(sp.get('rx') ? 'match' : 'search');
    return (
        <div>
            <PageHeader title="ওষুধ ও ফার্মেসি" en="Medicine & Pharmacy" subtitle={L('ওষুধ বিক্রির কোনো কমিশন ডাক্তার পান না — শুধু রোগীর সুবিধার জন্য', 'Doctors get no commission on medicine sales — this is only for the patient’s ease')} />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'search', label: L('ওষুধ খুঁজুন', 'Find medicine') },
                    { value: 'match', label: L('কোথায় সব ওষুধ আছে', 'Where all medicines are') },
                    { value: 'network', label: L('ফার্মেসি ও বাকি', 'Pharmacies & credit') },
                ]}
            />
            {tab === 'search' && <MedSearch />}
            {tab === 'match' && <Match initialRx={sp.get('rx')} />}
            {tab === 'network' && <Network />}
        </div>
    );
}

const unitOf = (m) => unitName(m.pack[m.pack.length - 1].unit, getFormatLang());

function MedSearch() {
    const { catalog, L } = useDoc();
    const [q, setQ] = useState('');
    const [sel, setSel] = useState(null);
    const list = searchMeds(catalog, q);
    const same = sel ? catalog.filter((m) => m.generic === sel.generic && m.id !== sel.id) : [];
    return (
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
            <div>
                <div className="relative mb-3">
                    <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                    <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('ওষুধের নাম, জেনেরিক বা কোম্পানি', 'Medicine name, generic or company')} />
                </div>
                <div className="space-y-2">
                    {list.map((m) => (
                        <button key={m.id} onClick={() => setSel(m)} className={cx('flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border bg-white p-3 text-left', sel?.id === m.id ? 'border-brand-500' : 'border-line')}>
                            <div className="min-w-0">
                                <div className="font-medium">
                                    {m.brand} <span className="text-xs text-muted">{m.strength}</span>
                                </div>
                                <div className="truncate text-xs text-muted">
                                    {m.generic} · {m.form} · {m.company}
                                </div>
                            </div>
                            <div className="shrink-0 text-right text-xs">
                                <div>
                                    {taka(m.mrp)}/{unitOf(m)}
                                </div>
                                {m.rx ? <Badge tone="blue">Rx</Badge> : <Badge>OTC</Badge>}
                            </div>
                        </button>
                    ))}
                    {!list.length && <EmptyState compact icon={Pill} tone="slate" title={L('ওষুধ পাওয়া যায়নি', 'No medicine found')} text={L('বানান বদলে বা জেনেরিক নামে খুঁজে দেখুন।', 'Try another spelling or the generic name.')} />}
                </div>
            </div>
            <div className="lg:sticky lg:top-20 lg:self-start">
                {sel ? (
                    <Card className="p-4">
                        <div className="text-lg font-semibold">{sel.brand}</div>
                        <div className="text-sm text-muted">
                            {sel.generic} {sel.strength} · {sel.form}
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                            <dt className="text-muted">{L('কোম্পানি', 'Company')}</dt>
                            <dd>{sel.company}</dd>
                            <dt className="text-muted">{L('ধরন', 'Category')}</dt>
                            <dd>{sel.category}</dd>
                            <dt className="text-muted">{L('প্যাক', 'Pack')}</dt>
                            <dd>{sel.pack.map((p) => `${unitName(p.unit, getFormatLang())} ${digits(p.base)}`).join(' · ')}</dd>
                            <dt className="text-muted">MRP</dt>
                            <dd>
                                {taka(sel.mrp)} / {unitOf(sel)}
                            </dd>
                            <dt className="text-muted">{L('বিক্রি', 'Sale')}</dt>
                            <dd>{sel.rx ? L('প্রেসক্রিপশন লাগে', 'Prescription needed') : L('প্রেসক্রিপশন ছাড়া (OTC)', 'Without prescription (OTC)')}</dd>
                        </dl>
                        <SectionTitle>{L('একই জেনেরিকের অন্য ব্র্যান্ড', 'Other brands, same generic')}</SectionTitle>
                        {same.map((m) => (
                            <div key={m.id} className="text-sm">
                                {m.brand} — {m.company} · {taka(m.mrp)}
                            </div>
                        ))}
                        {!same.length && <p className="text-sm text-muted">{L('নেই', 'None')}</p>}
                        <p className="mt-2 text-xs text-muted">{L('জেনেরিক নিজে থেকে বদলায় না — ডাক্তার/ফার্মাসিস্টের অনুমতি লাগবে।', 'The brand never switches by itself — needs doctor/pharmacist approval.')}</p>
                    </Card>
                ) : (
                    <EmptyState icon={Pill} tone="slate" title={L('একটি ওষুধ বাছুন', 'Pick a medicine')} text={L('জেনেরিক, ব্র্যান্ড, প্যাক ও দাম দেখাবে', 'Shows generic, brand, pack and price')} />
                )}
            </div>
        </div>
    );
}

function Match({ initialRx }) {
    const { me, prescriptions, patientOf, networkPharmacies, stockOf, medOf, doc_orderForPatient, doc_connections, L } = useDoc();
    const rxs = prescriptions.filter((r) => r.doctorId === me.id && ['issued', 'draft', 'recommendation'].includes(r.status));
    const [rxId, setRxId] = useState(initialRx || rxs[0]?.id || '');
    const [order, setOrder] = useState(null);
    const [o, setO] = useState({ delivery: 'home', responsibility: 'patient_cod', note: '' });
    const rx = prescriptions.find((r) => r.id === rxId);
    const rxLabel = (r) => L(`${r.code || 'খসড়া'} · ${patientOf(r.patientId)?.name || ''} · ${digits(r.items.length)}টি ওষুধ`, `${r.code || 'Draft'} · ${patientOf(r.patientId)?.name || ''} · ${digits(r.items.length)} medicines`);

    const rows = rx
        ? networkPharmacies
              .map((ph) => {
                  const lines = rx.items.map((i) => {
                      const m = medOf(i.medicineId);
                      const need = i.qty * (m?.pack.find((p) => p.unit === i.unit)?.base ?? 1);
                      const have = ph.live ? stockOf(i.medicineId) : ph.stock?.[i.medicineId] || 0;
                      return { i, m, need, ok: !!m && have >= need, price: (m?.mrp || 0) * need * (PRICE_FACTOR[ph.id] || 1) };
                  });
                  const okCount = lines.filter((l) => l.ok).length;
                  return { ph, lines, okCount, total: Math.round(lines.filter((l) => l.ok).reduce((a, l) => a + l.price, 0)) };
              })
              .sort((a, b) => b.okCount - a.okCount || Number(b.ph.open) - Number(a.ph.open) || Number(!!b.ph.delivery) - Number(!!a.ph.delivery) || a.ph.distanceKm - b.ph.distanceKm)
        : [];
    const connected = (id) => doc_connections.find((c) => c.doctorId === me.id && c.pharmacyId === id && !c.pending);

    if (!rxs.length) return <EmptyState icon={Store} title={L('কোনো প্রেসক্রিপশন নেই', 'No prescriptions')} text={L('প্রেসক্রিপশন লিখলে এখানে দেখবেন কোন ফার্মেসিতে সব ওষুধ আছে।', 'Once you write a prescription, see here which pharmacy has all the medicines.')} />;

    return (
        <div className="space-y-3">
            <div>
                <span className="mb-1 flex items-center text-[13px] font-medium text-slate-700">
                    {L('প্রেসক্রিপশন', 'Prescription')}
                    <InfoButton title={L('সাজানোর নিয়ম', 'Sort order')} className="-my-2">
                        {L('যেখানে সব ওষুধ আছে সেটি আগে, তারপর খোলা দোকান, হোম ডেলিভারি, কাছের দূরত্ব। এক দোকান থেকে সব নেওয়া সবচেয়ে ভালো।', 'Pharmacies with all medicines first, then open ones, home delivery, nearest. Getting everything from one pharmacy is best.')}
                    </InfoButton>
                </span>
                <Menu
                    title={L('প্রেসক্রিপশন বাছুন', 'Pick a prescription')}
                    width={320}
                    items={rxs.map((r) => ({ key: r.id, label: rxLabel(r), checked: r.id === rxId, onSelect: () => setRxId(r.id) }))}
                    trigger={({ ref, props, open }) => (
                        <button ref={ref} type="button" {...props} aria-expanded={open} className="flex h-11 w-full items-center gap-2 rounded-xl border border-line bg-white px-3 text-left text-[15px]">
                            <span className="min-w-0 flex-1 truncate">{rx ? rxLabel(rx) : L('বাছুন', 'Pick')}</span>
                            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                        </button>
                    )}
                />
            </div>
            {rows.map(({ ph, lines, okCount, total }) => (
                <Card key={ph.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                            <div className="font-medium">
                                {ph.name} {connected(ph.id) && <Badge tone="brand">{L('যুক্ত', 'Connected')}</Badge>}
                            </div>
                            <div className="text-xs text-muted">
                                <MapPin className="inline h-3 w-3" /> {ph.area} · {fmtKm(ph.distanceKm)} · {ph.open ? L('খোলা', 'Open') : L('বন্ধ', 'Closed')} · {ph.delivery ? L(`ডেলিভারি ${taka(ph.deliveryCharge)}`, `Delivery ${taka(ph.deliveryCharge)}`) : L('শুধু দোকান থেকে নিতে হবে', 'Pickup only')}
                            </div>
                        </div>
                        <div className="text-right">
                            <Badge tone={okCount === lines.length ? 'green' : okCount ? 'amber' : 'red'}>
                                {digits(okCount)}/{digits(lines.length)} {L('আছে', 'in stock')}
                            </Badge>
                            <div className="mt-1 text-sm font-semibold">{taka(total)}</div>
                        </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {lines.map((l, n) => (
                            <span key={n} className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs', l.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}>
                                {l.ok ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                                {l.i.name || l.m?.brand} × {digits(l.i.qty)}
                            </span>
                        ))}
                    </div>
                    <Button variant="outline" className="mt-3" disabled={!okCount || !ph.open} onClick={() => setOrder({ ph, lines, total })}>
                        <ShoppingBag className="h-4 w-4" /> {L('রোগীর জন্য অর্ডার', 'Order for patient')}
                    </Button>
                </Card>
            ))}

            <Modal
                open={!!order}
                onClose={() => setOrder(null)}
                title={L(`অর্ডার — ${order?.ph.name}`, `Order — ${order?.ph.name}`)}
                subtitle={rx ? `${patientOf(rx.patientId)?.name || ''} · ${rx.code || rx.id}` : undefined}
                mobile="sheet"
                footer={
                    <Button
                        className="w-full"
                        disabled={o.responsibility === 'doctor_credit' && !connected(order?.ph.id)}
                        onClick={() => {
                            const ok = order.lines.filter((l) => l.ok);
                            doc_orderForPatient({
                                doctorId: me.id,
                                patientId: rx.patientId,
                                pharmacyId: order.ph.id,
                                rxId: rx.id,
                                lines: ok.map((l) => ({ medicineId: l.i.medicineId, unit: l.i.unit, qty: l.i.qty })),
                                delivery: order.ph.delivery ? o.delivery : 'pickup',
                                payment: o.responsibility === 'doctor_credit' ? 'Doctor credit' : o.responsibility === 'patient_online' ? 'bKash' : 'COD',
                                responsibility: o.responsibility,
                                total: order.total,
                                note: o.note || `${patientOf(rx.patientId)?.name} — ${rx.code || rx.id}`,
                            });
                            setOrder(null);
                        }}
                    >
                        {L('অর্ডার পাঠান', 'Send order')} · {taka(order?.total || 0)}
                    </Button>
                }
            >
                {order && (
                    <div className="space-y-3 text-sm">
                        <div>
                            {L('রোগী', 'Patient')}: <b>{patientOf(rx.patientId)?.name}</b> · {digits(patientOf(rx.patientId)?.phone || '')}
                        </div>
                        {order.lines
                            .filter((l) => l.ok)
                            .map((l, n) => (
                                <div key={n} className="flex justify-between gap-2">
                                    <span>
                                        {l.i.name || l.m?.brand} × {digits(l.i.qty)} {unitName(l.i.unit, getFormatLang())}
                                    </span>
                                    <span>{taka(Math.round(l.price))}</span>
                                </div>
                            ))}
                        {order.ph.delivery && (
                            <Field label={L('কীভাবে পাবেন', 'How to get it')}>
                                <Segmented options={[{ value: 'home', label: L(`বাসায় (${taka(order.ph.deliveryCharge)})`, `Home (${taka(order.ph.deliveryCharge)})`) }, { value: 'pickup', label: L('দোকান থেকে', 'Pickup') }]} value={o.delivery} onChange={(v) => setO({ ...o, delivery: v })} />
                            </Field>
                        )}
                        <Field label={L('টাকা কে দেবেন', 'Who pays')}>
                            <Segmented
                                options={[
                                    { value: 'patient_cod', label: L('রোগী (হাতে)', 'Patient (cash)') },
                                    { value: 'patient_online', label: L('রোগী (অনলাইন)', 'Patient (online)') },
                                    { value: 'doctor_credit', label: L('আমার বাকিতে', 'On my credit') },
                                ]}
                                value={o.responsibility}
                                onChange={(v) => setO({ ...o, responsibility: v })}
                            />
                        </Field>
                        {o.responsibility === 'doctor_credit' &&
                            (connected(order.ph.id) ? (
                                <Field label={L('বাকির নোট', 'Credit note')} hint={L(`বাকির সীমা ${taka(connected(order.ph.id).creditLimit)} — রোগীর কাছ থেকে আপনি নেবেন, ফার্মেসি আপনার কাছ থেকে`, `Credit limit ${taka(connected(order.ph.id).creditLimit)} — you collect from the patient, the pharmacy from you`)}>
                                    <Input value={o.note} onChange={(e) => setO({ ...o, note: e.target.value })} placeholder={L('যেমন: রোগী নগদ দিয়েছে, শুক্রবার শোধ', 'e.g. patient paid cash, settle Friday')} />
                                </Field>
                            ) : (
                                <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">{L('এই ফার্মেসির সাথে বাকির ব্যবস্থা নেই — “ফার্মেসি ও বাকি” থেকে যুক্ত হন।', 'No credit set up with this pharmacy — connect from “Pharmacies & credit”.')}</p>
                            ))}
                        <p className="text-xs text-muted">{L('অর্ডার দিয়েছেন: ডাক্তার · ফার্মেসি নিশ্চিত করে ওষুধ রেখে দেবে। ওষুধের দাম ফার্মেসির আয়।', 'Ordered by: doctor · the pharmacy confirms and keeps the medicines aside. The medicine price is the pharmacy’s income.')}</p>
                    </div>
                )}
            </Modal>
        </div>
    );
}

function Network() {
    const { me, networkPharmacies, doc_connections, doc_credit, doc_connectPharmacy, doc_settleCredit, orders, L } = useDoc();
    const [amt, setAmt] = useState('');
    const mine = doc_connections.filter((c) => c.doctorId === me.id);
    const balance = (pid) => doc_credit.filter((c) => c.doctorId === me.id && c.pharmacyId === pid).reduce((a, c) => a + c.amount, 0);
    const myOrders = orders.filter((o) => o.orderedBy?.id === me.id);
    const CONN = { pending: { bn: 'অপেক্ষায়', en: 'Pending', tone: 'amber' }, preferred: { bn: 'প্রিয়', en: 'Preferred', tone: 'brand' }, connected: { bn: 'যুক্ত', en: 'Connected', tone: 'brand' } };
    return (
        <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {networkPharmacies.map((ph) => {
                    const c = mine.find((x) => x.pharmacyId === ph.id);
                    const bal = balance(ph.id);
                    return (
                        <Card key={ph.id} className="p-4">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-medium">{ph.name}</div>
                                    <div className="text-xs text-muted">
                                        {ph.area} · {fmtKm(ph.distanceKm)} {ph.delivery && <Truck className="inline h-3 w-3" aria-label={L('ডেলিভারি আছে', 'Delivers')} />}
                                    </div>
                                </div>
                                {c && <StatusBadge status={c.pending ? 'pending' : c.preferred ? 'preferred' : 'connected'} map={CONN} />}
                            </div>
                            {c && !c.pending ? (
                                <>
                                    <div className="mt-3 flex justify-between text-sm">
                                        <span className="text-muted">{L('বাকি আছে', 'Due')}</span>
                                        <b className={bal > 0 ? 'text-amber-700' : ''}>{taka(bal)}</b>
                                    </div>
                                    <div className="flex justify-between text-xs text-muted">
                                        <span>{L('সীমা', 'Limit')}</span>
                                        <span>{taka(c.creditLimit)}</span>
                                    </div>
                                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                                        <div className="h-full bg-amber-500" style={{ width: `${Math.min(100, (bal / (c.creditLimit || 1)) * 100)}%` }} />
                                    </div>
                                    <FormPopover
                                        title={L(`বাকি শোধ — ${ph.name}`, `Settle credit — ${ph.name}`)}
                                        saveText={L('শোধ লিখে রাখুন', 'Record payment')}
                                        saveDisabled={!Number(amt)}
                                        onOpenChange={(o) => o && setAmt(String(bal))}
                                        onSave={() => doc_settleCredit(me.id, ph.id, Number(amt))}
                                        trigger={({ ref, props }) => (
                                            <Button ref={ref} {...props} variant="outline" className="mt-3" disabled={bal <= 0}>
                                                {L('বাকি শোধ', 'Settle credit')}
                                            </Button>
                                        )}
                                    >
                                        <Field label={L('টাকা', 'Amount')}>
                                            <Input inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, ''))} />
                                        </Field>
                                    </FormPopover>
                                </>
                            ) : (
                                !c && (
                                    <Button variant="soft" className="mt-3" onClick={() => doc_connectPharmacy(me.id, ph.id)}>
                                        <Link2 className="h-4 w-4" /> {L('যুক্ত হন', 'Connect')}
                                    </Button>
                                )
                            )}
                        </Card>
                    );
                })}
            </div>
            <Card className="p-4">
                <SectionTitle>{L('বাকির হিসাব ও আমার অর্ডার', 'Credit account & my orders')}</SectionTitle>
                <div className="divide-y divide-line text-sm">
                    {doc_credit
                        .filter((c) => c.doctorId === me.id)
                        .map((c) => (
                            <div key={c.id} className="flex min-h-11 items-center justify-between gap-2 py-2">
                                <div className="min-w-0">
                                    <div className="truncate">
                                        {networkPharmacies.find((p) => p.id === c.pharmacyId)?.name} · {c.ref}
                                    </div>
                                    <div className="truncate text-xs text-muted">
                                        {fmtDate(c.at)} · {c.note}
                                    </div>
                                </div>
                                <span className={c.amount < 0 ? 'text-emerald-700' : 'text-amber-700'}>{c.amount < 0 ? `−${taka(-c.amount)}` : `+${taka(c.amount)}`}</span>
                            </div>
                        ))}
                    {myOrders.map((o) => (
                        <div key={o.id} className="flex min-h-11 items-center justify-between gap-2 py-2">
                            <span className="min-w-0 truncate">
                                {o.id} → {networkPharmacies.find((p) => p.id === o.pharmacyId)?.name}
                            </span>
                            <StatusBadge status={o.status} />
                        </div>
                    ))}
                    {!myOrders.length && !doc_credit.some((c) => c.doctorId === me.id) && <p className="py-3 text-sm text-muted">{L('এখনো কোনো বাকি বা অর্ডার নেই', 'No credit or orders yet')}</p>}
                </div>
            </Card>
        </div>
    );
}
