// স্বাস্থ্য মাপা — one screen at the counter: who → type only what you measured → colour + one line → save.
// Saved readings join the patient's health record (patient + their doctor see them), SMS goes out automatically,
// red results go straight to the Care Desk with the patient and readings filled in. Fee is the pharmacy's choice (default off).

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeartPulse, Search, UserPlus, X, MessageSquare, Stethoscope, Phone, History, Settings2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { shopOf } from '../../lib/shop';
import { accessOf } from '../../mock/slices/session';
import { Button, Card, Field, FormPopover, Input, PageHeader, StickyBar } from '../../ui/kit';
import { cx, digits, fmtDate, fmtTime, taka } from '../../lib/format';
import { FIELDS, SUGAR_WHEN, VLEVEL, RATE, rateReading, filled, show, trend, smsText } from '../../lib/vitals';

const OWNER_ROLES = ['owner', 'co_owner', 'general_manager', 'branch_manager', 'manager'];
const blank = () => ({ bp: { sys: '', dia: '' }, sugar: { v: '', when: 'random' }, temp: { v: '' }, spo2: { v: '' }, pulse: { v: '' }, weight: { v: '' } });
const onlyNum = (v) => String(v || '').replace(/\D/g, '');
const numIn = (v, dec) => (dec ? v.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1') : v.replace(/\D/g, '')).slice(0, 5);

/** Coloured dot + short state under one field. */
function State({ k, value }) {
    const r = RATE[k](value);
    if (!r) return null;
    return (
        <span className="mt-1 flex items-center gap-1.5 text-xs">
            <span className={cx('h-2 w-2 rounded-full', VLEVEL[r.n].dot)} />
            {VLEVEL[r.n].label}
        </span>
    );
}

/** Patient picker: phone/name search, or quick new / walk-in (walk-in hidden with noWalkIn). Shared with ল্যাব টেস্ট বুকিং. */
export function WhoPicker({ onPick, noWalkIn }) {
    const { patients } = useStore();
    const [q, setQ] = useState('');
    const [nw, setNw] = useState(null);
    const d = onlyNum(q);
    const list = q.trim().length >= 2 ? patients.filter((p) => (d.length >= 3 && onlyNum(p.phone).includes(d)) || p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 5) : [];
    if (nw) {
        return (
            <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                    <Field label="নাম"><Input autoFocus value={nw.name} onChange={(e) => setNw({ ...nw, name: e.target.value })} /></Field>
                    <Field label="বয়স"><Input inputMode="numeric" value={nw.age} onChange={(e) => setNw({ ...nw, age: numIn(e.target.value) })} /></Field>
                </div>
                <Field label="ফোন (SMS ও পরের বার খুঁজতে)"><Input inputMode="tel" value={nw.phone} onChange={(e) => setNw({ ...nw, phone: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => setNw(null)}>পেছনে</Button>
                    <Button disabled={!nw.name.trim()} onClick={() => onPick({ newPatient: { name: nw.name.trim(), age: Number(nw.age) || 0, phone: nw.phone.trim() } })}>ঠিক আছে</Button>
                </div>
            </div>
        );
    }
    return (
        <div className="space-y-2">
            <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="ফোন নম্বর বা নাম" className="pl-9" aria-label="রোগী খুঁজুন" />
            </div>
            {list.map((p) => (
                <button key={p.id} type="button" onClick={() => onPick({ patientId: p.id })} className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-slate-50 px-3 text-left hover:bg-slate-100">
                    <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium">{p.name}</span><span className="block text-xs text-muted">{p.phone} · {digits(p.age)} বছর{p.chronic?.length ? ` · ${p.chronic.join(', ')}` : ''}</span></span>
                </button>
            ))}
            <div className={cx('grid gap-2', !noWalkIn && 'grid-cols-2')}>
                <Button variant="soft" onClick={() => setNw({ name: '', age: '', phone: /^\d/.test(q) ? q : '' })}><UserPlus className="h-4 w-4" /> নতুন রোগী</Button>
                {!noWalkIn && <Button variant="outline" onClick={() => onPick({ walkIn: true })}>নাম ছাড়াই মাপুন</Button>}
            </div>
        </div>
    );
}

/** Pharmacy's own choice: charge for measuring or not (owners only). */
function FeeSetting() {
    const st = useStore();
    const s = st.pc_careSettings || {};
    const [on, setOn] = useState(!!s.vitalsFeeOn);
    const [amt, setAmt] = useState(String(s.vitalsFee ?? 20));
    return (
        <FormPopover
            title="মাপার ফি"
            width={300}
            saveText="সেভ"
            onOpenChange={(o) => o && (setOn(!!s.vitalsFeeOn), setAmt(String(s.vitalsFee ?? 20)))}
            onSave={() => st.pcSetCareSettings({ vitalsFeeOn: on, vitalsFee: Number(amt) || 0 })}
            trigger={({ ref, props }) => (
                <button ref={ref} {...props} type="button" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-slate-600 hover:bg-slate-100">
                    <Settings2 className="h-4 w-4" /> ফি: {s.vitalsFeeOn ? taka(s.vitalsFee) : 'নেই'}
                </button>
            )}
        >
            <label className="flex min-h-11 items-center justify-between gap-2 text-sm">
                <span>মাপার জন্য ফি নিন</span>
                <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={on} onChange={(e) => setOn(e.target.checked)} />
            </label>
            <Field label="ফি (৳)"><Input inputMode="numeric" disabled={!on} value={amt} onChange={(e) => setAmt(numIn(e.target.value))} /></Field>
            <p className="mt-2 text-[11px] text-muted">চালু করলে সেভ করার পর বিলে আলাদা লাইন যোগ হয়। আপনার সিদ্ধান্ত — প্ল্যাটফর্ম এখান থেকে কিছু নেয় না।</p>
        </FormPopover>
    );
}

export default function Vitals() {
    const st = useStore();
    const navigate = useNavigate();
    const { patients, vitals = [], pc_careSettings: cs = {}, session } = st;
    const acc = accessOf(st);
    const [who, setWho] = useState(null); // { patientId } | { newPatient } | { walkIn }
    const [r, setR] = useState(blank);
    const [sms, setSms] = useState(true);
    const [saved, setSaved] = useState(null); // { id, patientId, level }

    const patient = who?.patientId ? patients.find((p) => p.id === who.patientId) : null;
    const phone = patient?.phone || who?.newPatient?.phone || '';
    const name = patient?.name || who?.newPatient?.name || (who?.walkIn ? 'নাম ছাড়া' : '');
    const history = useMemo(() => (patient ? vitals.filter((v) => v.patientId === patient.id).sort((a, b) => b.at.localeCompare(a.at)) : []), [vitals, patient]);
    const today = vitals.filter((v) => new Date(v.at).toDateString() === new Date().toDateString());
    const keys = filled(r);
    const rating = rateReading(r);
    const lv = VLEVEL[rating.level];
    const fee = cs.vitalsFeeOn ? Number(cs.vitalsFee) || 0 : 0;
    const set = (k, patch) => setR((x) => ({ ...x, [k]: { ...x[k], ...patch } }));

    const reset = () => {
        setWho(null);
        setR(blank());
        setSms(true);
        setSaved(null);
    };

    const save = () => {
        let patientId = who.patientId || null;
        if (who.newPatient) patientId = st.pcAddPatient({ ...who.newPatient, sex: '', weight: Number(r.weight.v) || null, walkIn: true });
        const row = { patientId, name: patientId ? undefined : 'Walk-in', level: rating.level, sms: !!phone && sms };
        for (const k of keys) row[k] = r[k];
        const id = st.pcSaveVitals(row);
        setSaved({ id, patientId, level: rating.level, sms: row.sms ? smsText(r, shopOf(st).name) : '' });
        // Fee on → straight to the bill with the service line (customer usually buys medicine too).
        if (fee) {
            st.sendToPos([], { services: [{ label: 'স্বাস্থ্য মাপা', amount: fee, kind: 'vitals_fee' }], customerName: patient?.name || who.newPatient?.name });
            navigate('/pharmacy/pos');
        }
    };

    const toDoctor = () => {
        if (!acc.addons.includes('ai_care')) {
            st.notify('কেয়ার ডেস্ক চালু নেই — রোগীকে কাছের ডাক্তার/হাসপাতালে পাঠান', 'error');
            return;
        }
        navigate(`/pharmacy/care-desk?new=1&patient=${saved.patientId}&vitals=${saved.id}`);
    };

    return (
        <div className="mx-auto max-w-5xl">
            <PageHeader
                title="স্বাস্থ্য মাপা"
                en="Health check"
                subtitle={`যা মেপেছেন শুধু সেটুকু লিখুন — বাকিটা নিজে থেকেই হবে · আজ ${digits(today.length)} জন`}
                actions={OWNER_ROLES.includes(session?.role) ? <FeeSetting /> : null}
            />

            {saved ? (
                <Card className={cx('mx-auto max-w-lg p-5 ring-1', lv.box)}>
                    <div className="flex items-center gap-2 text-lg font-semibold"><HeartPulse className="h-5 w-5" /> {name} — {VLEVEL[saved.level].label}</div>
                    {rating.notes.length > 0 && <ul className="mt-2 space-y-1 text-sm">{rating.notes.map((n) => <li key={n}>• {n}</li>)}</ul>}
                    {saved.sms && <p className="mt-3 rounded-xl bg-white/70 p-2.5 text-xs"><MessageSquare className="mr-1 inline h-3.5 w-3.5" /> {phone}: “{saved.sms}”</p>}
                    <p className="mt-2 text-xs opacity-80">{saved.patientId ? 'রোগী ও তাঁর ডাক্তার রেকর্ডে দেখতে পাবেন।' : 'নাম ছাড়া মাপ — শুধু আজকের লিস্টে থাকবে।'}</p>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                        {saved.level >= 2 && saved.patientId && <Button onClick={toDoctor}><Stethoscope className="h-4 w-4" /> ডাক্তার দেখান (কেয়ার ডেস্ক)</Button>}
                        {saved.level === 3 && <a href="tel:999" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 font-medium text-white"><Phone className="h-4 w-4" /> ৯৯৯ — জরুরি</a>}
                        <Button variant={saved.level >= 2 ? 'outline' : 'primary'} onClick={reset}>পরের জন</Button>
                    </div>
                </Card>
            ) : (
                <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
                    <div className="space-y-4">
                        {/* 1. who */}
                        <Card className="p-4">
                            <div className="mb-2 flex items-center justify-between">
                                <span className="text-sm font-semibold">কার মাপ</span>
                                {who && <button type="button" onClick={() => setWho(null)} className="grid h-11 w-11 place-items-center text-slate-500" aria-label="বদলান"><X className="h-4 w-4" /></button>}
                            </div>
                            {who ? (
                                <div className="text-[15px]">
                                    <b>{name}</b>
                                    {patient && <span className="text-sm text-muted"> · {digits(patient.age)} বছর{patient.chronic?.length ? ` · ${patient.chronic.join(', ')}` : ''}</span>}
                                </div>
                            ) : (
                                <WhoPicker onPick={setWho} />
                            )}
                        </Card>

                        {/* 2. readings — only what was measured */}
                        {who && (
                            <Card className="p-4">
                                <div className="mb-3 text-sm font-semibold">মাপ <span className="font-normal text-muted">— যা মাপেননি খালি রাখুন</span></div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {FIELDS.map((f) => (
                                        <div key={f.key} className="rounded-xl bg-slate-50 p-3">
                                            <div className="mb-1.5 flex items-baseline justify-between text-sm"><span className="font-medium">{f.label}</span><span className="text-[11px] text-muted">{f.unit}</span></div>
                                            {f.key === 'bp' ? (
                                                <div className="flex items-center gap-2">
                                                    <Input inputMode="numeric" aria-label="উপরের সংখ্যা" placeholder="১২০" value={r.bp.sys} onChange={(e) => set('bp', { sys: numIn(e.target.value) })} className="text-center text-lg" />
                                                    <span className="text-lg text-muted">/</span>
                                                    <Input inputMode="numeric" aria-label="নিচের সংখ্যা" placeholder="৮০" value={r.bp.dia} onChange={(e) => set('bp', { dia: numIn(e.target.value) })} className="text-center text-lg" />
                                                </div>
                                            ) : (
                                                <Input inputMode="decimal" aria-label={f.label} value={r[f.key].v} onChange={(e) => set(f.key, { v: numIn(e.target.value, true) })} className="text-center text-lg" />
                                            )}
                                            {f.key === 'sugar' && r.sugar.v && (
                                                <div className="mt-2 flex flex-wrap gap-1">
                                                    {SUGAR_WHEN.map((w) => (
                                                        <button key={w.id} type="button" onClick={() => set('sugar', { when: w.id })} aria-pressed={r.sugar.when === w.id} className={cx('min-h-9 rounded-full px-2.5 text-xs ring-1', r.sugar.when === w.id ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{w.label}</button>
                                                    ))}
                                                </div>
                                            )}
                                            <State k={f.key} value={r[f.key]} />
                                        </div>
                                    ))}
                                </div>
                            </Card>
                        )}
                    </div>

                    {/* 3. result + history */}
                    <div className="space-y-4">
                        {who && keys.length > 0 && (
                            <Card className={cx('p-4 ring-1', lv.box)}>
                                <div className="text-lg font-semibold">{lv.label}</div>
                                {rating.notes.length ? <ul className="mt-1 space-y-1 text-sm">{rating.notes.map((n) => <li key={n}>• {n}</li>)}</ul> : <p className="mt-1 text-sm">সব মাপ স্বাভাবিক সীমায়।</p>}
                                <p className="mt-2 text-[11px] opacity-75">এটা মাপের ফল, রোগ নির্ণয় নয়।</p>
                            </Card>
                        )}
                        {who && phone && (
                            <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-white px-3 ring-1 ring-line">
                                <MessageSquare className="h-4 w-4 text-slate-500" />
                                <span className="flex-1 text-sm">ফলাফল SMS-এ পাঠান <span className="block text-[11px] text-muted">{phone}</span></span>
                                <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={sms} onChange={(e) => setSms(e.target.checked)} />
                            </label>
                        )}
                        {history.length > 0 && (
                            <Card className="p-4">
                                <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><History className="h-4 w-4" /> আগের মাপ</div>
                                <ul className="space-y-2">
                                    {history.slice(0, 4).map((h, i) => {
                                        const prev = history[i + 1];
                                        return (
                                            <li key={h.id} className="flex items-start gap-2 text-sm">
                                                <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', VLEVEL[h.level ?? 0].dot)} />
                                                <span className="min-w-0 flex-1">
                                                    <span className="text-xs text-muted">{fmtDate(h.at)}</span>
                                                    <span className="block">{filled(h).filter((k) => k !== 'weight' || i === 0).map((k) => `${FIELDS.find((f) => f.key === k).label.split(' (')[0]} ${show(k, h)}${trend(k, h, prev) && trend(k, h, prev) !== '=' ? ` ${trend(k, h, prev)}` : ''}`).join(' · ')}</span>
                                                </span>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <p className="mt-2 text-[11px] text-muted">↑↓ = আগের বারের চেয়ে বেশি/কম</p>
                            </Card>
                        )}
                        {!who && today.length > 0 && (
                            <Card className="p-4">
                                <div className="mb-2 text-sm font-semibold">আজ মাপা হয়েছে</div>
                                <ul className="space-y-1.5 text-sm">
                                    {today.slice(0, 6).map((v) => (
                                        <li key={v.id} className="flex items-center gap-2">
                                            <span className={cx('h-2 w-2 rounded-full', VLEVEL[v.level ?? 0].dot)} />
                                            <span className="flex-1 truncate">{patients.find((p) => p.id === v.patientId)?.name || 'নাম ছাড়া'} · {filled(v).map((k) => show(k, v)).join(' · ')}</span>
                                            <span className="text-xs text-muted">{fmtTime(v.at)}</span>
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        )}
                    </div>
                </div>
            )}

            {who && !saved && (
                <StickyBar>
                    <Button size="lg" className="w-full lg:w-auto" disabled={!keys.length} onClick={save}>
                        {fee ? `সেভ করে বিলে যান (${taka(fee)})` : 'সেভ করুন'}
                    </Button>
                </StickyBar>
            )}
        </div>
    );
}
