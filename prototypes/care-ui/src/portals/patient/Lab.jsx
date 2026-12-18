// Lab test booking with home sample collection: pick tests (doctor-advised first) → lab → home/visit → slot → pay.
// The booking moves booked → technician assigned → sample collected → processing → report ready (lands in Health Records).

import MyPlaceChip from '../../ui/MyPlaceChip';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FlaskConical, Home as HomeIcon, Building2, Check, Clock, Star, FileText, Droplet, Info } from 'lucide-react';
import { useStore } from '../../mock/store';
import { LABS, LAB_STEPS, LAB_TESTS } from '../../mock/slices/patient';
import { Badge, Button, Card, CheckRow, ChipTabs, EmptyState, Field, Input, SectionTitle, Segmented, confirmAsk } from '../../ui/kit';
import { cx, fmtDate, fmtTime, taka } from '../../lib/format';
import { AreaName, PlaceName } from '../../ui/Names';
import { labOptions, fromPrice, priceAt, facilityById, canReview } from '../../lib/facilities';
import { ReviewButton, ReviewSummary } from '../../ui/FacilityReviews';
import { MemberPicker, PaySheet, PtModal, PtStickyBar, addDays, bnDigits, dateKey, dayNameBn, usePatient } from './common';

const SLOTS = ['07:00–09:00', '09:00–11:00', '11:00–13:00', '16:00–18:00'];
// today: a slot whose end has passed can't be booked (walkthrough 2026-11-26: "সকাল ৭–৯" was pickable at 12:47)
const slotOver = (s, day) => day === 0 && s.split('–')[1] <= new Date().toTimeString().slice(0, 5);
const firstOpenSlot = (day) => SLOTS.find((s) => !slotOver(s, day));
/** "07:00–09:00" → "সকাল ৭:০০–৯:০০" (stored value stays the same). */
const slotText = (s) => {
    const [a, b] = String(s).split('–');
    return b ? `${fmtTime(a)}–${fmtTime(b).replace(/^\S+\s/, '')}` : s;
};
const DEFAULT_ADDRESS = 'House 12, Road 4, Mirpur 10, Dhaka';
// English for mock/slices/patient.js words (Bangla only there): lab steps and report times
const STEP_EN = { booked: 'Booked', assigned: 'Technologist set', collected: 'Sample taken', processing: 'Testing at lab', ready: 'Report ready' };
const TAT_EN = { 'একই দিন': 'Same day', 'সাথে সাথে': 'Right away', '২৪ ঘণ্টা': '24 hours', '৪ ঘণ্টা': '4 hours', '৪৮ ঘণ্টা': '48 hours', '৬ ঘণ্টা': '6 hours' };

export default function LabTests() {
    const st = useStore();
    const { pat_labBookings, pat_bookLab, pat_cancelLab, pat_advanceLab, pat_addPayment, notify, doctors, L } = st;
    const { active, rxList, ids, memberName } = usePatient();
    const navigate = useNavigate();
    const [tab, setTab] = useState('book');
    const [forId, setForId] = useState(active.id);
    // From the public test-price page: /patient/lab?tests=CBC,TSH&lab=ibnsina&home=0 → the same choice, ready to book
    const [params] = useSearchParams();
    const [picked, setPicked] = useState(() => (params.get('tests') || '').split(',').filter((c) => LAB_TESTS.some((t) => t.code === c)));
    const [sheet, setSheet] = useState(false);
    const [pay, setPay] = useState(false);
    const [f, setF] = useState({ labId: params.get('lab') || 'popular', home: params.get('home') !== '0', day: 1, slot: SLOTS[0], address: DEFAULT_ADDRESS, payment: 'COD' });

    // Doctor-advised tests from the member's prescriptions (shown first).
    const advised = useMemo(() => {
        const out = [];
        rxList
            .filter((r) => r.patientId === forId)
            .forEach((r) => (r.tests || []).forEach((t) => LAB_TESTS.some((x) => x.code === t) && !out.some((o) => o.code === t) && out.push({ code: t, by: doctors.find((d) => d.id === r.doctorId)?.name, rx: r.code })));
        return out;
    }, [rxList, forId, doctors]);

    const tests = picked.map((c) => LAB_TESTS.find((t) => t.code === c));
    const homeOk = tests.every((t) => t.home);
    // Real price lists from the lab / diagnostic portal — cheapest first. Only places that do ALL picked tests.
    const options = labOptions(st, picked, { home: f.home && homeOk });
    const opt = options.find((o) => o.fac.id === f.labId) || options[0];
    const lab = opt?.fac || LABS.find((l) => l.id === f.labId);
    const home = f.home && homeOk && opt?.canHome !== false;
    const fasting = tests.some((t) => t.fasting);
    const subtotal = opt ? opt.subtotal : tests.reduce((a, t) => a + t.price, 0);
    const total = subtotal + (home ? lab?.homeFee || 0 : 0);
    const cheapest = options[0]?.subtotal;
    const toggle = (c) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));

    const book = (method) => {
        const date = dateKey(addDays(new Date(), f.day));
        pat_bookLab({ patientId: forId, labId: lab.id, tests: picked, home, address: home ? f.address : null, date, slot: f.slot, total, payment: method, fasting });
        if (method !== 'COD') pat_addPayment({ for: `ল্যাব টেস্ট — ${lab.name} (${picked.join(', ')})`, amount: total, method });
        setPay(false);
        setSheet(false);
        setPicked([]);
        setTab('mine');
    };

    const mine = pat_labBookings.filter((b) => ids.includes(b.patientId));

    return (
        <div>
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'book', label: L('টেস্ট বুক করুন', 'Book a test') },
                    { value: 'mine', label: L('আমার বুকিং', 'My bookings'), count: mine.filter((b) => !['ready', 'cancelled'].includes(b.status)).length ? bnDigits(mine.filter((b) => !['ready', 'cancelled'].includes(b.status)).length) : null },
                ]}
            />

            {tab === 'book' && (
                <div className="space-y-4">
                    {/* home sample: only labs that go to this area (lab → "কোন এলাকায় নমুনা নিতে যান") */}
                    <MyPlaceChip />
                    <MemberPicker value={forId} onChange={(v) => { setForId(v); setPicked([]); }} />

                    {advised.length > 0 && (
                        <Card className="border-brand-200 bg-brand-50 p-3">
                            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand-900">
                                <FileText className="h-4 w-4" /> {L('ডাক্তারের দেওয়া টেস্ট', 'Tests from your doctor')}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {advised.map((a) => (
                                    <button key={a.code} aria-pressed={picked.includes(a.code)} onClick={() => toggle(a.code)} className={cx('h-11 rounded-full px-3 text-sm ring-1', picked.includes(a.code) ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-brand-200')}>
                                        {picked.includes(a.code) && <Check className="mr-1 inline h-3.5 w-3.5" />}
                                        {a.code} <span className="text-[11px] opacity-70">· {L('প্রেসক্রিপশন', 'Prescription')} {a.rx}</span>
                                    </button>
                                ))}
                            </div>
                            <Button variant="link" className="mt-1" onClick={() => setPicked((p) => [...new Set([...p, ...advised.map((a) => a.code)])])}>
                                {L('সবগুলো যোগ করুন', 'Add all')}
                            </Button>
                        </Card>
                    )}

                    <section>
                        <SectionTitle>{L('সব টেস্ট', 'All tests')}</SectionTitle>
                        <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0">
                            {LAB_TESTS.map((t) => (
                                <CheckRow
                                    key={t.code}
                                    checked={picked.includes(t.code)}
                                    onChange={() => toggle(t.code)}
                                    className={cx('rounded-2xl border bg-white p-3', picked.includes(t.code) ? 'border-brand-500' : 'border-line')}
                                    label={<span className="text-sm font-medium">{t.name}</span>}
                                    hint={
                                        <span className="flex flex-wrap items-center gap-1">
                                            {L('রিপোর্ট', 'Report')}: {L(t.tat, TAT_EN[t.tat] || t.tat)}
                                            {t.fasting && <Badge tone="amber">{L('খালি পেটে', 'Empty stomach')}</Badge>}
                                            {!t.home && <Badge>{L('ল্যাবে যেতে হবে', 'Must go to lab')}</Badge>}
                                        </span>
                                    }
                                    right={fromPrice(st, t.code) != null ? <span className="text-right"><span className="block text-[10px] text-muted">{L('থেকে', 'from')}</span><span className="font-semibold tabular-nums">{taka(fromPrice(st, t.code))}</span></span> : <span className="text-xs text-muted">—</span>}
                                />
                            ))}
                        </div>
                    </section>

                    {picked.length > 0 && (
                        <PtStickyBar>
                            <Button className="w-full" size="lg" disabled={!options.length} onClick={() => { setF((x) => ({ ...x, labId: ((x.home && homeOk && options.find((o) => o.canHome)) || options[0])?.fac.id || x.labId })); setSheet(true); }}>
                                {options.length ? L(`${bnDigits(picked.length)}টি টেস্ট · ${taka(cheapest)} থেকে — দাম তুলনা করুন`, `${bnDigits(picked.length)} tests · from ${taka(cheapest)} — compare prices`) : L('এই টেস্টগুলো একসাথে কোথাও হয় না', 'No place does all these tests together')}
                            </Button>
                        </PtStickyBar>
                    )}
                </div>
            )}

            {tab === 'mine' && (
                <div className="space-y-3">
                    {!mine.length && <EmptyState icon={FlaskConical} title={L('কোনো বুকিং নেই', 'No bookings')} text={L('বাসা থেকে স্যাম্পল নিয়ে যাবে, রিপোর্ট ফোনে আসবে।', 'The sample is taken from home and the report comes to your phone.')} actionLabel={L('টেস্ট বুক করুন', 'Book a test')} onAction={() => setTab('book')} />}
                    {mine.map((b) => {
                        const l = facilityById(st, b.labId) || LABS.find((x) => x.id === b.labId);
                        const idx = LAB_STEPS.findIndex(([k]) => k === b.status);
                        const cancelled = b.status === 'cancelled';
                        return (
                            <Card key={b.id} className="p-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="font-semibold">{b.tests.join(', ')}</div>
                                        <div className="text-xs text-muted">
                                            {memberName(b.patientId)} · {l?.name} · {b.id}
                                        </div>
                                        <div className="mt-0.5 flex items-center gap-1 text-xs">
                                            {b.home ? <HomeIcon className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5" />}
                                            {b.home ? L('বাসা থেকে স্যাম্পল', 'Sample from home') : L('ল্যাবে গিয়ে', 'At the lab')} · {fmtDate(b.date)} · {slotText(b.slot)}
                                        </div>
                                        {b.technician && b.status !== 'ready' && <div className="text-xs text-muted">{L('টেকনোলজিস্ট', 'Technologist')}: {b.technician}</div>}
                                    </div>
                                    <div className="text-right">
                                        <div className="font-semibold tabular-nums">{taka(b.total)}</div>
                                        <div className="text-[11px] text-muted">{b.payment === 'COD' ? (b.home ? L('স্যাম্পলের সময় ক্যাশে', 'Cash at sample time') : L('ল্যাবে দেবেন', 'Pay at lab')) : b.payment}{b.bookedBy === 'shifa' ? L(' · Shifa Pharmacy থেকে বুক', ' · booked by Shifa Pharmacy') : ''}</div>
                                    </div>
                                </div>
                                {cancelled ? (
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                        <Badge tone="red">{L('বাতিল', 'Cancelled')}</Badge>
                                        {b.refundId && (() => {
                                            const r = (st.pat_refunds || []).find((x) => x.id === b.refundId);
                                            return r ? <Badge tone={r.status === 'done' ? 'green' : 'amber'}>{r.status === 'done' ? L(`${taka(r.amount)} ফেরত দেওয়া হয়েছে`, `${taka(r.amount)} refunded`) : L(`${taka(r.amount)} ফেরত আসছে`, `${taka(r.amount)} refund coming`)}</Badge> : null;
                                        })()}
                                    </div>
                                ) : (
                                    <div className="mt-3 flex items-start">
                                        {LAB_STEPS.map(([k, label], i) => (
                                            <div key={k} className="flex flex-1 flex-col items-center text-center">
                                                <div className={cx('grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold', i <= idx ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500')}>{i < idx || k === 'ready' && i === idx ? <Check className="h-3.5 w-3.5" /> : bnDigits(i + 1)}</div>
                                                <div className={cx('mt-1 text-[10px] leading-tight', i === idx ? 'font-semibold' : 'text-muted')}>{L(label, STEP_EN[k] || label)}</div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {b.fasting && ['booked', 'assigned'].includes(b.status) && (
                                    <p className="mt-2 flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-800">
                                        <Droplet className="h-3.5 w-3.5" /> {L('আগের রাত ১০টার পর পানি ছাড়া কিছু খাবেন না (১০–১২ ঘণ্টা খালি পেটে)', 'After 10 pm the night before, take nothing but water (10–12 hours empty stomach)')}
                                    </p>
                                )}
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {b.status === 'ready' && (
                                        <Button onClick={() => navigate('/patient/records')}>
                                            <FileText className="h-4 w-4" /> {L('রিপোর্ট দেখুন', 'See report')}
                                        </Button>
                                    )}
                                    {!cancelled && b.status !== 'ready' && (
                                        <Button variant="ghost" onClick={() => pat_advanceLab(b.id)}>
                                            {L('ডেমো: ল্যাবের পরের ধাপ', 'Demo: next lab step')}
                                        </Button>
                                    )}
                                    {['booked', 'assigned'].includes(b.status) && (
                                        <Button
                                            variant="ghost"
                                            className="text-rose-600"
                                            onClick={async () => {
                                                if (await confirmAsk({ title: L('ল্যাব বুকিং বাতিল করবেন?', 'Cancel the lab booking?'), body: b.payment && b.payment !== 'COD' ? L(`স্যাম্পল নেওয়ার আগে বাতিল — পুরো ${taka(b.total)} ${b.payment}-এ ফেরত আসবে।`, `Cancelled before the sample — the full ${taka(b.total)} goes back to ${b.payment}.`) : L('কোনো টাকা কাটা হবে না।', 'No money will be taken.'), confirmText: L('হ্যাঁ, বাতিল করুন', 'Yes, cancel'), cancelText: L('না, রাখুন', 'No, keep it'), tone: 'danger' })) pat_cancelLab(b.id);
                                            }}
                                        >
                                            {L('বাতিল', 'Cancel')}
                                        </Button>
                                    )}
                                    {b.status === 'ready' && (
                                        <Button variant="ghost" onClick={() => notify(L('রিপোর্ট পরের বার ডাক্তার দেখানোর সময় শেয়ার হবে (আপনার অনুমতি অনুযায়ী)', 'The report will be shared at your next doctor visit (as you allow)'))}>
                                            {L('ডাক্তারকে দেখান', 'Show the doctor')}
                                        </Button>
                                    )}
                                    {/* Verified review — only after the booking finished, once */}
                                    {canReview(st, b) || (st.fc_reviews || []).some((r) => r.bookingId === b.id) ? <ReviewButton facilityId={b.labId} bookingId={b.id} patientId={b.patientId} /> : null}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* booking step — steps aside while the payment step is open (no stacking) */}
            <PtModal
                open={sheet && !pay}
                onClose={() => setSheet(false)}
                title={L('ল্যাব ও সময়', 'Lab and time')}
                subtitle={L(`${bnDigits(tests.length)}টি টেস্ট · ${taka(total)}`, `${bnDigits(tests.length)} tests · ${taka(total)}`)}
                footer={
                    <Button className="w-full" size="lg" onClick={() => (f.payment === 'COD' ? book('COD') : setPay(true))}>
                        {L('বুক করুন', 'Book')} · {taka(total)}
                    </Button>
                }
            >
                <div className="space-y-4">
                    {/* Price comparison: every place that does ALL picked tests, cheapest first */}
                    <div className="space-y-2">
                        {options.map(({ fac: l, subtotal: sub, canHome }, i) => (
                            <button key={l.id} aria-pressed={lab?.id === l.id} onClick={() => setF({ ...f, labId: l.id, ...(f.home && !canHome ? { home: false } : {}) })} className={cx('flex min-h-14 w-full items-center gap-3 rounded-xl p-3 text-left ring-1', lab?.id === l.id ? 'bg-brand-50 ring-brand-500' : 'ring-line')}>
                                <Building2 className="h-5 w-5 shrink-0 text-brand-700" />
                                <div className="min-w-0 flex-1">
                                    <PlaceName place={l} className="text-sm" mainClassName="font-medium" />
                                    <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                                        <AreaName area={l} /> · <ReviewSummary facilityId={l.id} compact /> · {canHome ? L(`বাসা থেকে +${taka(l.homeFee)}`, `From home +${taka(l.homeFee)}`) : L('শুধু সেন্টারে', 'At centre only')}
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="font-semibold tabular-nums">{taka(sub)}</div>
                                    {i === 0 && options.length > 1 && <div className="text-[10px] text-emerald-700">{L('সবচেয়ে কম', 'Cheapest')}</div>}
                                </div>
                            </button>
                        ))}
                    </div>
                    <Segmented
                        value={home ? 'home' : 'lab'}
                        onChange={(v) => {
                            if (v === 'home' && !homeOk) return notify(L('X-ray/ECG-এর জন্য ল্যাবে যেতে হবে', 'For X-ray/ECG you must go to the lab'), 'error');
                            if (v === 'home' && opt && !opt.canHome) {
                                // the picked lab only works at its centre — "বাসা থেকে" must not quietly stay a centre booking
                                const comes = options.find((o) => o.canHome);
                                if (!comes) return notify(L('এই টেস্টে কোনো ল্যাব আপনার এলাকায় বাসায় আসে না — ল্যাবে যেতে হবে', 'No lab comes to homes in your area for these tests — you must go to the lab'), 'error');
                                notify(L(`${opt.fac.nameBn || opt.fac.name} বাসায় আসে না — বাসায় আসে এমন সবচেয়ে কমটা বাছা হলো: ${comes.fac.nameBn || comes.fac.name}`, `${opt.fac.name} does not come home — picked the cheapest one that does: ${comes.fac.name}`));
                                return setF({ ...f, home: true, labId: comes.fac.id });
                            }
                            setF({ ...f, home: v === 'home' });
                        }}
                        options={[
                            { value: 'home', label: homeOk ? L('বাসা থেকে স্যাম্পল', 'Sample from home') : L('বাসা থেকে হবে না', 'Not possible from home') },
                            { value: 'lab', label: L('ল্যাবে যাব', 'I will go to lab') },
                        ]}
                    />
                    {home && (
                        <Field label={L('ঠিকানা', 'Address')}>
                            <Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
                        </Field>
                    )}
                    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
                        {[0, 1, 2, 3, 4].map((i) => {
                            const d = addDays(new Date(), i);
                            return (
                                <button key={i} aria-pressed={f.day === i} disabled={!firstOpenSlot(i)} title={!firstOpenSlot(i) ? L('আজ আর সময় নেই', 'No time left today') : undefined} onClick={() => setF({ ...f, day: i, slot: slotOver(f.slot, i) ? firstOpenSlot(i) : f.slot })} className={cx('flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl text-sm ring-1', f.day === i ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                                    <span className="text-[11px] opacity-80">{i === 0 ? L('আজ', 'Today') : dayNameBn(d)}</span>
                                    <span className="text-lg font-semibold">{bnDigits(d.getDate())}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {SLOTS.map((s) => (
                            <button key={s} aria-pressed={f.slot === s} disabled={slotOver(s, f.day)} onClick={() => setF({ ...f, slot: s })} className={cx('flex min-h-11 items-center justify-center gap-1 rounded-xl px-1 text-[13px] ring-1 disabled:opacity-40', f.slot === s ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line')}>
                                <Clock className="h-3.5 w-3.5 shrink-0" /> {slotText(s)}
                            </button>
                        ))}
                    </div>
                    {fasting && f.slot !== SLOTS[0] && (
                        <p className="flex items-start gap-1.5 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {L('খালি পেটের টেস্ট আছে — সকাল ৭–৯টার স্লট ভালো।', 'There is an empty-stomach test — the 7–9 am slot is best.')}
                        </p>
                    )}
                    <Segmented value={f.payment} onChange={(v) => setF({ ...f, payment: v })} options={[{ value: 'COD', label: home ? L('স্যাম্পলের সময় ক্যাশে', 'Cash at sample time') : L('ল্যাবে দেব', 'Pay at lab') }, { value: 'bKash', label: L('bKash / কার্ড', 'bKash / Card') }]} />
                    <div className="space-y-1 rounded-2xl bg-slate-50 p-3 text-sm">
                        {tests.map((t) => (
                            <div key={t.code} className="flex justify-between">
                                <span>{t.name}</span>
                                <span className="tabular-nums">{taka(priceAt(lab, t.code) ?? t.price)}</span>
                            </div>
                        ))}
                        {home && (
                            <div className="flex justify-between">
                                <span>{L('বাসা থেকে নেওয়ার ফি', 'Home collection fee')}</span>
                                <span className="tabular-nums">{taka(lab.homeFee)}</span>
                            </div>
                        )}
                        <div className="flex justify-between border-t border-line pt-1 font-semibold">
                            <span>{L('মোট', 'Total')}</span>
                            <span className="tabular-nums">{taka(total)}</span>
                        </div>
                    </div>
                    <p className="text-xs text-muted">{L('প্রতিটা ধাপ (কে নমুনা নিতে আসবেন, নমুনা নেওয়া, রিপোর্ট রেডি) অ্যাপেই জানাবে — রিপোর্ট হেলথ রেকর্ডে নিজে থেকে যোগ হবে।', 'The app tells you every step (who comes for the sample, sample taken, report ready) — the report is added to health records by itself.')}</p>
                </div>
            </PtModal>
            <PaySheet open={pay} onClose={() => setPay(false)} amount={total} title={L('ল্যাব টেস্ট পেমেন্ট', 'Lab test payment')} onPaid={book} />
        </div>
    );
}
