// ল্যাব টেস্ট বুকিং — from the counter, one screen: who → tests (the doctor's tests are already ticked) → lab → home / at lab → day → book.
// The patient pays the LAB (at collection or at the lab) — the pharmacy never holds that money. The lab pays the pharmacy a
// fixed booking fee per completed booking (shown openly; it is never added to the patient's price). Report lands in the
// patient's Health Records and reaches their doctor. Reuses the patient app's lab list, prices and booking action.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FlaskConical, X, Home as HomeIcon, Building2, Check, MessageSquare, Star, Info, Users, Wallet } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks, MoneySplit } from '../../ui/Motion';
import { shopOf } from '../../lib/shop';
import { LABS, LAB_TESTS, LAB_STEPS } from '../../mock/slices/patient';
import { Button, Card, Field, Input, PageHeader, StickyBar } from '../../ui/kit';
import { cx, digits, fmtDate, taka } from '../../lib/format';
import { WhoPicker } from './Vitals';
import { labFeeOf } from './money';
import { labOptions, facilityById } from '../../lib/facilities';
import { ReviewSummary } from '../../ui/FacilityReviews';

const SLOTS = ['07:00–09:00', '09:00–11:00', '11:00–13:00', '16:00–18:00'];
const DAYS = [
    { n: 0, label: 'আজ' },
    { n: 1, label: 'কাল' },
    { n: 2, label: 'পরশু' },
];
const dateKey = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const stepBn = (k) => LAB_STEPS.find(([x]) => x === k)?.[1] || (k === 'cancelled' ? 'বাতিল' : k);

export default function LabBooking() {
    const myShop = shopOf(useStore()); // this shop's own name / phone (Settings → profile)
    const st = useStore();
    const { patients, prescriptions = [], doctors = [], pat_labBookings = [] } = st;
    const [who, setWho] = useState(null);
    const [picked, setPicked] = useState([]);
    const [labId, setLabId] = useState('popular');
    const [home, setHome] = useState(false);
    const [address, setAddress] = useState('');
    const [day, setDay] = useState(1);
    const [slot, setSlot] = useState(SLOTS[0]);
    const [done, setDone] = useState(null);

    const patient = who?.patientId ? patients.find((p) => p.id === who.patientId) : null;
    const name = patient?.name || who?.newPatient?.name || '';
    const phone = patient?.phone || who?.newPatient?.phone || '';

    // Tests the doctor wrote on this patient's prescriptions → ticked automatically.
    const advised = useMemo(() => {
        if (!patient) return [];
        const out = [];
        prescriptions
            .filter((r) => r.patientId === patient.id && r.status !== 'draft')
            .forEach((r) => (r.tests || []).forEach((t) => LAB_TESTS.some((x) => x.code === t) && !out.some((o) => o.code === t) && out.push({ code: t, by: doctors.find((d) => d.id === r.doctorId)?.name })));
        return out;
    }, [patient, prescriptions, doctors]);

    const pick = (w) => {
        setWho(w);
        const p = w.patientId ? patients.find((x) => x.id === w.patientId) : null;
        const adv = p
            ? [...new Set(prescriptions.filter((r) => r.patientId === p.id && r.status !== 'draft').flatMap((r) => r.tests || []).filter((t) => LAB_TESTS.some((x) => x.code === t)))]
            : [];
        setPicked(adv);
        setHome(!!(p && p.age >= 60)); // older patients: home collection first
    };

    const tests = picked.map((c) => LAB_TESTS.find((t) => t.code === c)).filter(Boolean);
    const homeOk = tests.every((t) => t.home);
    // Real price lists from the lab / diagnostic portal; only places that do ALL picked tests, cheapest first.
    const options = labOptions(st, picked);
    const opt = options.find((o) => o.fac.id === labId) || options[0];
    const lab = opt?.fac || LABS.find((l) => l.id === labId);
    const atHome = home && homeOk && !!opt?.canHome;
    const fasting = tests.some((t) => t.fasting);
    const subtotal = opt ? opt.subtotal : tests.reduce((a, t) => a + t.price, 0);
    const total = subtotal + (atHome ? lab.homeFee || 0 : 0);
    const labFee = labFeeOf(lab?.id, st); // per completed booking, paid by the lab monthly (never added to the patient's price)
    const toggle = (c) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
    const recent = pat_labBookings.filter((b) => b.bookedBy === 'shifa').slice(0, 6);

    const reset = () => {
        setWho(null);
        setPicked([]);
        setDone(null);
        setAddress('');
        setDay(1);
    };

    const book = () => {
        let patientId = who.patientId;
        if (who.newPatient) patientId = st.pcAddPatient({ ...who.newPatient, sex: '', walkIn: true });
        const id = st.pat_bookLab({
            patientId, labId: lab.id, tests: picked, home: atHome, address: atHome ? address || 'Mirpur 10' : null, date: dateKey(day), slot,
            total, payment: 'COD', fasting, bookedBy: 'shifa',
        });
        const sms = `${myShop.name}: ${lab.name}-এ ${picked.join(', ')} বুক হয়েছে — ${DAYS[day].label} ${digits(slot)}${atHome ? ', বাসা থেকে নমুনা নেবে' : ', ল্যাবে যাবেন'}। মোট ${digits(total)} টাকা ল্যাবকে দেবেন।${fasting ? ' আগের রাত ১০টার পর কিছু খাবেন না (পানি চলবে)।' : ''}`;
        setDone({ id, sms });
    };

    return (
        <div className="mx-auto max-w-5xl">
            <PageHeader title="ল্যাব টেস্ট বুকিং" en="Lab tests" subtitle="প্রেসক্রিপশনের টেস্ট নিজে থেকেই বাছা থাকে — ল্যাব আর সময় বেছে বুক করুন" />
            <HowItWorks
                id="ph-lab"
                steps={[
                    { icon: Users, t: 'রোগী ও টেস্ট' },
                    { icon: FlaskConical, t: 'ল্যাব ও সময়' },
                    { icon: Wallet, t: 'রোগী ল্যাবকে দেন' },
                ]}
                note="দোকান রোগীর টাকা রাখে না — টেস্ট হলে ল্যাব মাসে একবার দোকানকে বুকিং ফি দেয়, রোগীর দাম বাড়ে না।"
            />

            {done ? (
                <Card className="mx-auto max-w-lg p-5">
                    <div className="flex items-center gap-2 text-lg font-semibold text-emerald-800"><Check className="h-5 w-5" /> বুক হয়েছে — {name}</div>
                    <p className="mt-1 text-sm text-slate-700">{lab.name} · {DAYS[day].label} {digits(slot)} · {atHome ? 'বাসা থেকে নমুনা' : 'ল্যাবে যাবেন'}</p>
                    <p className="mt-1 text-sm">রোগী ল্যাবকে দেবেন: <b className="tabular-nums">{taka(total)}</b></p>
                    {phone && <p className="mt-3 rounded-xl bg-slate-50 p-2.5 text-xs"><MessageSquare className="mr-1 inline h-3.5 w-3.5" /> {phone}: “{done.sms}”</p>}
                    <p className="mt-2 text-xs text-muted">রিপোর্ট রেডি হলে রোগীর হেলথ রেকর্ডে যাবে, ডাক্তারও দেখতে পাবেন।</p>
                    <Button className="mt-4 w-full" size="lg" onClick={reset}>পরের জন</Button>
                </Card>
            ) : (
                <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
                    <div className="space-y-4">
                        <Card className="p-4">
                            <div className="mb-2 flex items-center justify-between">
                                <span className="text-sm font-semibold">কার টেস্ট</span>
                                {who && <button type="button" onClick={reset} className="grid h-11 w-11 place-items-center text-slate-500" aria-label="বদলান"><X className="h-4 w-4" /></button>}
                            </div>
                            {who ? (
                                <div className="text-[15px]"><b>{name}</b>{patient && <span className="text-sm text-muted"> · {digits(patient.age)} বছর · {patient.phone}</span>}</div>
                            ) : (
                                <WhoPicker onPick={pick} noWalkIn />
                            )}
                        </Card>

                        {who && (
                            <Card className="p-4">
                                <div className="mb-2 text-sm font-semibold">টেস্ট</div>
                                {advised.length > 0 && (
                                    <p className="mb-2 rounded-xl bg-brand-50 p-2.5 text-xs text-brand-900">
                                        প্রেসক্রিপশনে লেখা টেস্ট আগে থেকেই বাছা আছে{advised[0].by ? ` (${advised[0].by})` : ''}। দরকার হলে বদলান।
                                    </p>
                                )}
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {LAB_TESTS.map((t) => {
                                        const on = picked.includes(t.code);
                                        return (
                                            <button key={t.code} type="button" onClick={() => toggle(t.code)} aria-pressed={on} className={cx('flex min-h-12 items-center gap-2 rounded-xl px-3 text-left text-sm ring-1', on ? 'bg-brand-50 ring-brand-400' : 'bg-white ring-line')}>
                                                <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300')}>{on && <Check className="h-3.5 w-3.5" />}</span>
                                                <span className="min-w-0 flex-1">{t.name}{advised.some((a) => a.code === t.code) && <span className="block text-[11px] text-brand-700">ডাক্তার লিখেছেন</span>}</span>
                                                <span className="tabular-nums text-muted">{taka(t.price)}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </Card>
                        )}

                        {who && tests.length > 0 && (
                            <Card className="p-4">
                                <div className="mb-2 text-sm font-semibold">ল্যাব <span className="font-normal text-muted">— কম দাম আগে</span></div>
                                {!options.length && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">এই টেস্টগুলো একসাথে কোনো পার্টনার ল্যাবে হয় না — একটা টেস্ট কমিয়ে দেখুন।</p>}
                                <div className="grid gap-2 sm:grid-cols-2">
                                    {options.map(({ fac: l, subtotal: sub, canHome }, i) => (
                                        <button key={l.id} type="button" onClick={() => setLabId(l.id)} aria-pressed={lab?.id === l.id} className={cx('rounded-xl p-3 text-left ring-1', lab?.id === l.id ? 'bg-brand-50 ring-brand-400' : 'bg-white ring-line')}>
                                            <div className="flex items-start justify-between gap-2">
                                                <span className="text-sm font-medium">{l.nameBn || l.name}</span>
                                                <span className="text-right"><b className="tabular-nums">{taka(sub)}</b>{i === 0 && options.length > 1 && <span className="block text-[10px] text-emerald-700">সবচেয়ে কম</span>}</span>
                                            </div>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted"><ReviewSummary facilityId={l.id} compact /> · {l.areaBn || l.area}</div>
                                            <div className="mt-1 text-xs">{canHome ? `বাসা থেকে নেওয়া +${taka(l.homeFee)}` : 'শুধু সেন্টারে'}</div>
                                        </button>
                                    ))}
                                </div>

                                <div className="mt-4 mb-2 text-sm font-semibold">নমুনা কোথায় দেবেন</div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" onClick={() => setHome(false)} aria-pressed={!atHome} className={cx('flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm ring-1', !atHome ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}><Building2 className="h-4 w-4" /> ল্যাবে গিয়ে</button>
                                    <button type="button" disabled={!homeOk || !opt?.canHome} onClick={() => setHome(true)} aria-pressed={atHome} className={cx('flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm ring-1 disabled:opacity-40', atHome ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}><HomeIcon className="h-4 w-4" /> বাসা থেকে</button>
                                </div>
                                {!homeOk && <p className="mt-1 text-xs text-muted">X-ray / ECG বাসা থেকে হয় না — ল্যাবে যেতে হবে।</p>}
                                {homeOk && opt && !opt.canHome && <p className="mt-1 text-xs text-muted">এই ল্যাব বাসা থেকে নমুনা নেয় না।</p>}
                                {atHome && <Field label="ঠিকানা" className="mt-2"><Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="বাসা, রোড, এলাকা" /></Field>}

                                <div className="mt-4 mb-2 text-sm font-semibold">কবে</div>
                                <div className="flex flex-wrap gap-2">
                                    {DAYS.map((d) => <button key={d.n} type="button" onClick={() => setDay(d.n)} aria-pressed={day === d.n} className={cx('min-h-11 rounded-full px-4 text-sm ring-1', day === d.n ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{d.label}</button>)}
                                </div>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {SLOTS.map((s) => <button key={s} type="button" onClick={() => setSlot(s)} aria-pressed={slot === s} className={cx('min-h-11 rounded-full px-3 text-sm ring-1', slot === s ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>{digits(s)}</button>)}
                                </div>
                            </Card>
                        )}
                    </div>

                    <div className="space-y-4">
                        {who && tests.length > 0 && (
                            <Card className="p-4">
                                <div className="text-sm font-semibold">মোট (রোগী ল্যাবকে দেবেন)</div>
                                <div className="text-2xl font-bold tabular-nums">{taka(total)}</div>
                                <div className="mt-1 text-xs text-muted">{digits(tests.length)}টি টেস্ট {taka(subtotal)}{atHome ? ` + বাসা থেকে নেওয়া ${taka(lab.homeFee)}` : ''}</div>
                                {fasting && <p className="mt-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900">খালি পেটে দিতে হবে — আগের রাত ১০টার পর কিছু খাবেন না (পানি চলবে)।</p>}
                                {/* where the patient's money goes: the lab keeps it, minus the booking fee it pays this shop monthly */}
                                {labFee > 0 && total > labFee && (
                                    <MoneySplit
                                        className="mt-2"
                                        format={taka}
                                        caption={`রোগীর ${taka(total)} — কার কত`}
                                        parts={[
                                            { label: 'ল্যাব', amount: total - labFee, tone: 'sky' },
                                            { label: 'দোকানের ফি (মাসে)', amount: labFee, tone: 'emerald' },
                                        ]}
                                    />
                                )}
                                <p className="mt-2 flex items-start gap-1.5 text-[11px] text-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> বুকিংয়ের জন্য ল্যাব ফার্মেসিকে {taka(labFee)} দেয় — রোগীর দাম বাড়ে না।</p>
                            </Card>
                        )}
                        {recent.length > 0 && (
                            <Card className="p-4">
                                <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><FlaskConical className="h-4 w-4" /> সাম্প্রতিক বুকিং</div>
                                <ul className="divide-y divide-line text-sm">
                                    {recent.map((b) => (
                                        <li key={b.id} className="py-2">
                                            <div className="flex items-center gap-2">
                                                <span className="min-w-0 flex-1 truncate">{patients.find((p) => p.id === b.patientId)?.name || '—'} · {b.tests.join(', ')}</span>
                                                <span className={cx('shrink-0 rounded-full px-2 py-0.5 text-[11px]', b.status === 'ready' ? 'bg-emerald-50 text-emerald-700' : b.status === 'cancelled' ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-800')}>{stepBn(b.status)}</span>
                                            </div>
                                            <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                                                <span className="flex-1">{(facilityById(st, b.labId) || LABS.find((l) => l.id === b.labId))?.name} · {fmtDate(b.date)}</span>
                                                {!['ready', 'cancelled'].includes(b.status) && <button type="button" onClick={() => st.pat_advanceLab(b.id)} className="min-h-9 rounded-lg px-2 text-brand-700 hover:bg-brand-50">পরের ধাপ (ডেমো)</button>}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                                <Link to="/pharmacy" className="mt-2 block text-xs text-brand-700">ড্যাশবোর্ডে "ওষুধের বাইরে আয়" দেখুন</Link>
                            </Card>
                        )}
                    </div>
                </div>
            )}

            {who && !done && (
                <StickyBar>
                    <Button size="lg" className="w-full lg:w-auto" disabled={!tests.length || !options.length} onClick={book}>
                        {tests.length ? `বুক করুন · ${taka(total)}` : 'টেস্ট বাছুন'}
                    </Button>
                </StickyBar>
            )}
        </div>
    );
}
