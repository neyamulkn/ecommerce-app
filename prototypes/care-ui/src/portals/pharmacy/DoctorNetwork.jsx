// Doctor Network (Pro) — connected doctors, connection requests, chamber serial for doctors sitting at Shifa,
// doctor orders + credit ledger, and pharmacy-paid consultation billing.

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PayerAccounts } from '../../ui/BookingAccount';
import { partnerAccount } from '../../mock/slices/doctor';
import { OUR } from '../../mock/slices/pharmacyCare';
import { CareFeeIncomeCard } from './care/ServiceFee';
import { ChamberDesk } from './Chamber';
import { Stethoscope, BadgeCheck, UserPlus, Check, X, Clock, Users, Plus, Package, HandCoins, Receipt, CalendarDays, PhoneCall, MapPin } from 'lucide-react';
import { useStore } from '../../mock/store';
import { doctorAutoServices, doctorKey, seen, servicesOf } from '../../lib/profile';
import { takesOnline } from '../../lib/booking';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, PageHeader, Segmented, Stat, StatusBadge, SectionTitle, FormDrawer, FormPopover } from '../../ui/kit';
import { taka, fmtTime, fmtDate, fmtQty, digits, isToday, unitBase, cx } from '../../lib/format';

const APPT = { waiting: { bn: 'অপেক্ষায়', en: 'Waiting', tone: 'amber' }, confirmed: { bn: 'অপেক্ষায়', en: 'Waiting', tone: 'amber' }, in: { bn: 'ভেতরে', en: 'Inside', tone: 'blue' }, done: { bn: 'শেষ', en: 'Done', tone: 'green' }, cancelled: { bn: 'বাতিল', en: 'Cancelled', tone: 'slate' } };

export default function DoctorNetwork() {
    const st = useStore();
    const { doctors, pc_doctorLinks, pc_consultBills, appointments, L } = st;
    const [params] = useSearchParams();
    const [tab, setTab] = useState(() => params.get('tab') || 'serial');
    const owed = [...new Set((st.doc_accountRows || []).filter((r) => r.partnerId === OUR).map((r) => r.doctorId))].reduce((a, id) => a + partnerAccount(st, id, OUR).due, 0);
    const linkOf = (l) => (l.doctorId ? doctors.find((d) => d.id === l.doctorId) : null);
    const connected = pc_doctorLinks.filter((l) => l.status === 'connected');
    const pending = pc_doctorLinks.filter((l) => l.status === 'pending');
    const todaySerial = appointments.filter((a) => a.chamberId === 'c1' && isToday(a.at));

    return (
        <div>
            <PageHeader
                title="ডাক্তার নেটওয়ার্ক"
                en="Doctor Network"
                subtitle={L('যুক্ত ডাক্তার, চেম্বার সিরিয়াল, ডাক্তারের অর্ডার ও হিসাব', 'Connected doctors, chamber serial, orders & billing')}
                actions={<InvitePopover />}
            />
            <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
                <Stat label="যুক্ত ডাক্তার" value={digits(connected.length)} tone="brand" />
                <Stat label="আজ সিরিয়াল" value={digits(todaySerial.length)} />
                <Stat label="ডাক্তারকে দেবো" value={taka(owed)} tone="amber" hint={`পুরনো কনসাল্ট বিল ${taka(pc_consultBills.filter((b) => b.status === 'unpaid').reduce((a, b) => a + b.fee, 0))}`} />
            </div>
            <ChipTabs
                aria-label="ডাক্তার নেটওয়ার্কের অংশ"
                items={[
                    { value: 'serial', label: 'চেম্বার সিরিয়াল', count: digits(todaySerial.filter((a) => a.status !== 'done').length) },
                    { value: 'doctors', label: 'ডাক্তার', count: digits(connected.length) },
                    { value: 'requests', label: 'অনুরোধ', count: digits(pending.length) },
                    { value: 'account', label: 'ডাক্তারের হিসাব' },
                    { value: 'orders', label: 'অর্ডার ও বাকি' },
                    { value: 'billing', label: 'কনসাল্ট বিল' },
                ]}
                value={tab}
                onChange={setTab}
            />

            {/* The full chamber desk (status, live serial, fee, settlement) — same as রোগী সেবা → আজকের চেম্বার. */}
            {tab === 'serial' && <ChamberDesk />}

            {tab === 'doctors' && !connected.length && (
                <EmptyState icon={Stethoscope} title="এখনো কোনো ডাক্তার যুক্ত নেই" text="উপরের “ডাক্তারকে আমন্ত্রণ” দিয়ে ডাক্তারকে যুক্ত করুন — তাঁর চেম্বার সিরিয়াল ও অর্ডার এখানে দেখবেন।" />
            )}
            {tab === 'doctors' && (
                <div className="grid gap-2 md:grid-cols-2">
                    {connected.map((l) => {
                        const d = linkOf(l);
                        if (!d) return null;
                        const ch = d.chambers.find((c) => c.pharmacyId === 'shifa');
                        return (
                            <Card key={l.id} className="p-3.5">
                                <DoctorHead d={d} />
                                <div className="mt-2 space-y-1 text-xs">
                                    {d.chambers.map((c) => (
                                        <div key={c.id} className={cx('flex items-center gap-1.5', c.pharmacyId === 'shifa' && 'font-medium text-brand-800')}>
                                            {c.name === 'Online' ? <PhoneCall className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
                                            {c.name} · {c.days} · {c.time}
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-2 text-xs text-muted">{l.note} · {fmtDate(l.since)} থেকে যুক্ত</div>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {ch && <Button variant="soft" onClick={() => setTab('serial')}><CalendarDays className="h-4 w-4" /> আজকের সিরিয়াল</Button>}
                                    <Link to="/pharmacy/care-desk" className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-[15px] font-medium hover:bg-slate-50">কেয়ার ডেস্ক থেকে রেফার</Link>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {tab === 'requests' && <Requests pending={pending} linkOf={linkOf} />}
            {tab === 'account' && (
                <div className="space-y-4">
                    <PayerAccounts partnerId={OUR} />
                    <CareFeeIncomeCard />
                </div>
            )}
            {tab === 'orders' && <OrdersCredit />}
            {tab === 'billing' && <Billing />}
        </div>
    );
}

function DoctorHead({ d }) {
    const st = useStore();
    const key = doctorKey(d.id);
    const mobile = d.phone && seen(st, 'doctor', key, 'mobile', 'pharmacy'); // the doctor decides (profile → ফার্মেসি)
    const services = servicesOf(st, key, doctorAutoServices(d, takesOnline(d)));
    return (
        <div className="flex items-start gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700">
                <Stethoscope className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 font-medium">{d.name} {d.verified && <BadgeCheck className="h-4 w-4 text-sky-600" />}</div>
                <div className="text-xs text-muted">{d.degrees} · {d.specialty}</div>
                {d.bmdc && <div className="text-xs">BMDC <span className="font-mono">{d.bmdc}</span></div>}
                {mobile && (
                    <a href={`tel:${d.phone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-8 items-center gap-1 text-xs font-medium text-brand-700">
                        <PhoneCall className="h-3.5 w-3.5" /> {digits(d.phone)}
                    </a>
                )}
                {services.length > 0 && <div className="text-xs text-muted">সেবা: {services.slice(0, 4).join(' · ')}</div>}
            </div>
            {d.availableNow ? <Badge tone="green">এখন আছেন</Badge> : <Badge><Clock className="h-3 w-3" /> {d.nextAvailable}</Badge>}
        </div>
    );
}

// (The old one-doctor ChamberSerial + WalkInSheet were replaced by ./Chamber.jsx ChamberDesk — status, ETA SMS, fee, settlement.)

function Requests({ pending, linkOf }) {
    const { pcSetDoctorLink, notify } = useStore();
    if (!pending.length) return <EmptyState icon={UserPlus} title="কোনো অনুরোধ নেই" text="ডাক্তার যুক্ত হতে চাইলে বা আপনি আমন্ত্রণ পাঠালে এখানে দেখাবে।" />;
    return (
        <div className="grid gap-2 md:grid-cols-2">
            {pending.map((l) => {
                const d = linkOf(l);
                return (
                    <Card key={l.id} className="p-3.5">
                        {d ? <DoctorHead d={d} /> : (
                            <div>
                                <div className="font-medium">{l.external?.name}</div>
                                <div className="text-xs text-muted">{l.external?.phone && digits(l.external.phone)} {l.external?.bmdc && `· BMDC ${l.external.bmdc}`}</div>
                            </div>
                        )}
                        <div className="mt-2 flex items-center gap-2 text-xs">
                            <Badge tone={l.direction === 'incoming' ? 'blue' : 'slate'}>{l.direction === 'incoming' ? 'ডাক্তার পাঠিয়েছেন' : 'আমরা পাঠিয়েছি'}</Badge>
                            <span className="text-muted">{l.note}</span>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {l.direction === 'incoming' ? (
                                <>
                                    <Button variant="outline" onClick={() => pcSetDoctorLink(l.id, 'connected')}><Check className="h-4 w-4" /> রাজি</Button>
                                    <Button variant="ghost" onClick={() => pcSetDoctorLink(l.id, 'declined')}><X className="h-4 w-4" /> না</Button>
                                </>
                            ) : (
                                <>
                                    <Button variant="outline" onClick={() => notify('মনে করিয়ে দেওয়া হয়েছে')}>আবার মনে করান</Button>
                                    {d && <Button variant="soft" onClick={() => pcSetDoctorLink(l.id, 'connected')}>ডেমো: ডাক্তার রাজি হয়েছেন</Button>}
                                    <Button variant="ghost" onClick={() => pcSetDoctorLink(l.id, 'declined')}>বাতিল</Button>
                                </>
                            )}
                        </div>
                    </Card>
                );
            })}
        </div>
    );
}

function OrdersCredit() {
    const { pc_doctorOrders, pc_doctorCredit, doctors, medicineById, pcSupplyDoctorOrder, pcDoctorPayment } = useStore();
    const [pay, setPay] = useState('');
    const docName = (id) => doctors.find((d) => d.id === id)?.name;
    const balances = Object.entries(pc_doctorCredit.reduce((acc, r) => ({ ...acc, [r.doctorId]: (acc[r.doctorId] || 0) + r.amount }), {}));

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <div>
                <SectionTitle>ডাক্তারের অর্ডার (চেম্বারের ওষুধ)</SectionTitle>
                <div className="space-y-2">
                    {pc_doctorOrders.map((o) => (
                        <Card key={o.id} className="p-3.5">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <div className="font-medium">{o.id} · {docName(o.doctorId)}</div>
                                    <div className="text-xs text-muted">{isToday(o.at) ? fmtTime(o.at) : fmtDate(o.at)} {o.note && `· ${o.note}`}</div>
                                </div>
                                <Badge tone={o.status === 'pending' ? 'amber' : 'green'}>{o.status === 'pending' ? 'নতুন' : 'দেওয়া হয়েছে'}</Badge>
                            </div>
                            <ul className="mt-2 text-sm">
                                {o.lines.map((l) => {
                                    const m = medicineById(l.medicineId);
                                    return <li key={l.medicineId}>• {m?.brand} — {fmtQty(l.qty, l.unit)} <span className="text-xs text-muted">({taka(l.qty * unitBase(m, l.unit) * m.mrp)})</span></li>;
                                })}
                            </ul>
                            {o.amount != null && <div className="mt-1 text-sm">মোট: <b>{taka(o.amount)}</b></div>}
                            {o.status === 'pending' && (
                                <Button variant="outline" className="mt-3" onClick={() => pcSupplyDoctorOrder(o.id)}><Package className="h-4 w-4" /> ওষুধ দিন (বাকিতে)</Button>
                            )}
                        </Card>
                    ))}
                </div>
            </div>
            <div>
                <SectionTitle>ডাক্তারের বাকির খাতা</SectionTitle>
                {!balances.length && <EmptyState compact icon={HandCoins} title="কোনো বাকি নেই" text="ডাক্তারকে বাকিতে ওষুধ দিলে হিসাব এখানে থাকবে।" />}
                {balances.map(([id, bal]) => (
                    <Card key={id} className="mb-2 p-3.5">
                        <div className="flex items-center justify-between">
                            <div className="font-medium">{docName(id)}</div>
                            <div className={cx('text-lg font-semibold tabular-nums', bal > 0 ? 'text-amber-700' : 'text-emerald-700')}>{bal > 0 ? `বাকি ${taka(bal)}` : 'মিটে গেছে'}</div>
                        </div>
                        {bal > 0 && (
                            <div className="mt-2 flex gap-2">
                                <Input inputMode="decimal" value={pay} onChange={(e) => setPay(e.target.value)} placeholder={digits(bal)} aria-label="জমার পরিমাণ" />
                                <Button onClick={() => { pcDoctorPayment(id, parseFloat(pay) || bal); setPay(''); }}><HandCoins className="h-4 w-4" /> জমা</Button>
                            </div>
                        )}
                        <div className="mt-3 divide-y divide-line text-sm">
                            {pc_doctorCredit.filter((r) => r.doctorId === id).map((r) => (
                                <div key={r.id} className="flex justify-between gap-2 py-2">
                                    <div className="min-w-0">
                                        <div className="truncate">{r.text}</div>
                                        <div className="text-xs text-muted">{fmtDate(r.at)}</div>
                                    </div>
                                    <div className={cx('tabular-nums', r.amount < 0 ? 'text-emerald-700' : '')}>{taka(r.amount)}</div>
                                </div>
                            ))}
                        </div>
                    </Card>
                ))}
            </div>
        </div>
    );
}

function Billing() {
    const { pc_consultBills, doctors, pcPayConsultBill, notify } = useStore();
    const unpaid = pc_consultBills.filter((b) => b.status === 'unpaid');
    return (
        <>
            <Card className="mb-3 p-3.5 text-sm">
                পুরনো কনসাল্ট বিল (আগের নিয়ম)। নতুন বুকিংয়ের ফি এখন “ডাক্তার হিসাব” ট্যাবে — আগে টাকা বা ডাক্তারের দেওয়া সীমার ভেতরে বাকিতে।
                <div className="mt-2 font-semibold">বাকি: {taka(unpaid.reduce((a, b) => a + b.fee, 0))}</div>
            </Card>
            {!pc_consultBills.length && <EmptyState icon={Receipt} title="কোনো বিল নেই" text="পুরনো নিয়মের কনসাল্ট বিল থাকলে এখানে দেখাবে।" />}
            <div className="grid gap-2 md:grid-cols-2">
                {pc_consultBills.map((b) => (
                    <Card key={b.id} className="p-3.5">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <div className="font-medium">{b.patientName}</div>
                                <div className="text-xs text-muted">{doctors.find((d) => d.id === b.doctorId)?.name} · {b.id} {b.caseId && `· ${b.caseId}`} · {fmtDate(b.at)}</div>
                            </div>
                            <div className="text-right">
                                <div className="font-semibold">{taka(b.fee)}</div>
                                <StatusBadge status={b.status} />
                            </div>
                        </div>
                        {b.status === 'unpaid' && (
                            <div className="mt-3 flex flex-wrap gap-2">
                                <Button variant="outline" onClick={() => pcPayConsultBill(b.id)}>ডাক্তারকে টাকা দিন</Button>
                                <Button variant="ghost" onClick={() => notify('পরের বিক্রির বিলে কনসাল্টেশন ফি যোগ হবে (রোগীর সম্মতিতে)', 'info')}>রোগীর বিলে যোগ</Button>
                            </div>
                        )}
                    </Card>
                ))}
            </div>
        </>
    );
}

/** Doctor invite (name, mobile, BMDC) → FormPopover anchored to the header button. */
function InvitePopover() {
    const { pcInviteDoctor } = useStore();
    const blank = { name: '', phone: '', bmdc: '' };
    const [f, setF] = useState(blank);
    return (
        <FormPopover
            title="ডাক্তারকে আমন্ত্রণ"
            placement="bottom-end"
            onOpenChange={(o) => o && setF(blank)}
            saveText="আমন্ত্রণ পাঠান"
            saveDisabled={!f.name || f.phone.replace(/\D/g, '').length < 11}
            onSave={() => pcInviteDoctor(f)}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} type="button" variant="outline">
                    <UserPlus className="h-4 w-4" /> ডাক্তারকে আমন্ত্রণ
                </Button>
            )}
        >
            <div className="space-y-3">
                <Field label="ডাক্তারের নাম"><Input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Dr. …" /></Field>
                <Field label="মোবাইল"><Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
                <Field label="BMDC নম্বর" hint="যাচাইয়ের জন্য — অ্যাডমিন দেখবেন"><Input value={f.bmdc} onChange={(e) => setF({ ...f, bmdc: e.target.value })} placeholder="A-12345" /></Field>
            </div>
        </FormPopover>
    );
}
