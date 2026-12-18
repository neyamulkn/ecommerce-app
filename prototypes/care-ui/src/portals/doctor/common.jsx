// Shared doctor-portal components.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, AlertTriangle, HelpCircle, Lightbulb, Route as RouteIcon, Search, UserPlus, Paperclip, Bot, Check, Plus, ChevronRight } from 'lucide-react';
import { Badge, Button, Card, Drawer, EmptyState, Field, Input, Menu, Segmented } from '../../ui/kit';
import { cx, digits, fmtDate, fmtTime, lx } from '../../lib/format';
import { useStore } from '../../mock/store';
import { qrCells, useDoc, aiAnalysis, ageSex, patternOf, OPTION_BN, D } from './lib';
import { doseLineBn } from '../../mock/slices/patient';
import { dentalLine, dentalPlanned, dentalTotal } from './DentalChart';

export function QrCode({ code, size = 112 }) {
    const n = 21;
    const cells = qrCells(code, n);
    const finder = (x, y) => (
        <g key={`${x}-${y}`}>
            <rect x={x} y={y} width="7" height="7" fill="#0f172a" />
            <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
            <rect x={x + 2} y={y + 2} width="3" height="3" fill="#0f172a" />
        </g>
    );
    return (
        <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} width={size} height={size} className="rounded-lg bg-white" role="img" aria-label={`QR ${code}`}>
            <rect x="-1" y="-1" width={n + 2} height={n + 2} fill="#fff" />
            {cells.map(([x, y]) => (
                <rect key={`${x}.${y}`} x={x} y={y} width="1" height="1" fill="#0f172a" />
            ))}
            {finder(0, 0)}
            {finder(n - 7, 0)}
            {finder(0, n - 7)}
        </svg>
    );
}

export function Toggle({ checked, onChange, label, hint }) {
    return (
        <button type="button" role="switch" aria-checked={!!checked} onClick={() => onChange(!checked)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
            <span>
                <span className="block text-[15px] font-medium">{label}</span>
                {hint && <span className="block text-xs text-muted">{hint}</span>}
            </span>
            <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-emerald-500' : 'bg-slate-300')}>
                <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')} />
            </span>
        </button>
    );
}

/** Multi-select chips (44px). `labels` maps stored values → shown text (OPTION_BN by default). */
export function CheckGroup({ options, value, onChange, labels = OPTION_BN }) {
    const { lang } = useStore();
    return (
        <div className="flex flex-wrap gap-2">
            {options.map((o) => {
                const on = value.includes(o);
                return (
                    <button
                        type="button"
                        key={o}
                        aria-pressed={on}
                        onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
                        className={cx('inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-sm ring-1 transition', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-600 ring-line')}
                    >
                        {on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        {lang === 'en' ? o : labels?.[o] || o}
                    </button>
                );
            })}
        </div>
    );
}

/** Find a patient by phone (or add new) — used by walk-in, new consultation, new Rx. */
/**
 * Who is this for? (owner 2026-11-18: serial first, never the whole patient list).
 *   আজকের সিরিয়াল — this doctor's patients today (inside first, then by serial) — one tap, the serial is linked
 *   আমার রোগী      — only people this doctor has seen / written for before (search by phone or name)
 *   এই নম্বরে      — anyone else only when the FULL phone number matches (family on one phone) — privacy
 *   নতুন রোগী      — with "কোথায়": in the chamber (added to today's serial as a walk-in) or without a serial
 *                    (home visit, hospital, anywhere — owner: "serial sarao jekno somoy rogi dekte pare")
 * onPick(patientId, { apptId?, place?: 'chamber' | 'other' }). `showToday` = the Rx pad's picker.
 */
export function PatientPicker({ open, onClose, onPick, title: titleIn, showToday = false }) {
    const { me, patients, appointments = [], prescriptions = [], doc_visits = [], doc_addPatient, L } = useDoc();
    const title = titleIn ?? L('রোগী বাছুন', 'Pick patient');
    const [q, setQ] = useState('');
    const [adding, setAdding] = useState(false);
    const [form, setForm] = useState({ name: '', phone: '', age: '', sex: 'M', weight: '', place: 'chamber' });
    const qDigits = q.replace(/\D/g, '');
    const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();
    const today = showToday
        ? appointments
              .filter((a) => a.doctorId === me.id && isToday(a.at) && ['in', 'waiting', 'confirmed'].includes(a.status))
              .sort((a, b) => Number(b.status === 'in') - Number(a.status === 'in') || (a.serial || 99) - (b.serial || 99) || a.at.localeCompare(b.at))
        : [];
    // "my" patients = this doctor has a booking, a prescription or a visit with them (newest first)
    const mine = (() => {
        const last = {};
        const touch = (pid, at) => pid && (last[pid] = last[pid] && last[pid] > at ? last[pid] : at || '');
        appointments.filter((a) => a.doctorId === me.id).forEach((a) => touch(a.patientId, a.at));
        prescriptions.filter((r) => r.doctorId === me.id).forEach((r) => touch(r.patientId, r.issuedAt || r.at));
        doc_visits.filter((v) => v.doctorId === me.id).forEach((v) => touch(v.patientId, v.at));
        return patients.filter((p) => last[p.id] !== undefined).sort((a, b) => String(last[b.id]).localeCompare(String(last[a.id])));
    })();
    const match = (p) => !q || (qDigits.length >= 3 && p.phone.replace(/\D/g, '').includes(qDigits)) || (!qDigits && p.name.toLowerCase().includes(q.trim().toLowerCase()));
    const mineShown = mine.filter(match).slice(0, q ? 12 : 6);
    const onPhone = qDigits.length >= 11 ? patients.filter((p) => p.phone.replace(/\D/g, '') === qDigits.slice(-11) && !mine.includes(p)) : [];
    const close = () => {
        setAdding(false);
        setQ('');
        onClose();
    };
    const pick = (id, meta) => {
        onPick(id, meta);
        close();
    };
    const save = () => {
        const { place, ...rest } = form;
        const id = doc_addPatient({ ...rest, age: Number(rest.age) || 0, weight: Number(rest.weight) || undefined });
        pick(id, showToday ? { place } : undefined);
    };
    const Row = ({ p, right, onClick }) => (
        <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border border-line p-3 text-left hover:bg-slate-50">
            <span className="min-w-0">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block truncate text-xs text-muted">
                    {digits(p.phone)} · {ageSex(p)}
                    {p.relation ? ` · ${p.relation}` : ''}
                </span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
                {p.allergies?.length > 0 && <Badge tone="red">{L('অ্যালার্জি', 'Allergy')}</Badge>}
                {right}
            </span>
        </button>
    );
    const H = ({ children }) => <div className="mb-1.5 mt-3 text-[13px] font-semibold text-slate-600 first:mt-0">{children}</div>;
    return (
        <Drawer
            open={open}
            onClose={close}
            title={adding ? L('নতুন রোগী', 'New patient') : title}
            dirty={adding && !!(form.name || form.phone)}
            footer={
                adding ? (
                    <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" onClick={() => setAdding(false)}>
                            {L('পেছনে', 'Back')}
                        </Button>
                        <Button className="flex-1" disabled={!form.name || form.phone.replace(/\D/g, '').length < 11} onClick={save}>
                            {L('সেভ করে বাছাই', 'Save and pick')}
                        </Button>
                    </div>
                ) : (
                    <Button variant="soft" className="w-full" onClick={() => setAdding(true)}>
                        <UserPlus className="h-4 w-4" /> {L('নতুন রোগী — সিরিয়াল ছাড়াও', 'New patient — with or without serial')}
                    </Button>
                )
            }
        >
            {adding ? (
                <div className="grid grid-cols-2 gap-3">
                    <Field label={L('নাম', 'Name')} className="col-span-2">
                        <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={L('রোগীর নাম', 'Patient name')} />
                    </Field>
                    <Field label={L('ফোন', 'Phone')} className="col-span-2">
                        <Input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                    </Field>
                    <Field label={L('বয়স', 'Age')}>
                        <Input inputMode="numeric" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
                    </Field>
                    <Field label={L('ওজন (kg)', 'Weight (kg)')}>
                        <Input inputMode="decimal" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} />
                    </Field>
                    <Field label={L('লিঙ্গ', 'Sex')} className="col-span-2">
                        <Segmented options={[{ value: 'M', label: L('পুরুষ', 'Male') }, { value: 'F', label: L('মহিলা', 'Female') }]} value={form.sex} onChange={(v) => setForm({ ...form, sex: v })} />
                    </Field>
                    {showToday && (
                        <Field label={L('কোথায় দেখছেন', 'Where are you seeing them')} className="col-span-2" hint={form.place === 'chamber' ? L('আজকের সিরিয়ালে যোগ হবে — হিসাব ও "পরের রোগী" মিলবে', 'Added to today’s serial — accounts and "next patient" stay in sync') : L('বাসায় গিয়ে, হাসপাতালে, ফোনে বা যেকোনো জায়গায় — সিরিয়াল লাগবে না', 'At home, in hospital, on the phone or anywhere — no serial needed')}>
                            <Segmented options={[{ value: 'chamber', label: L('চেম্বারে', 'In chamber') }, { value: 'other', label: L('সিরিয়াল ছাড়া', 'Without serial') }]} value={form.place} onChange={(v) => setForm({ ...form, place: v })} />
                        </Field>
                    )}
                </div>
            ) : (
                <>
                    {today.length > 0 && !q && (
                        <>
                            <H>{L('আজকের সিরিয়াল', 'Today’s serial')}</H>
                            <div className="space-y-2">
                                {today.map((a) => {
                                    const p = patients.find((x) => x.id === a.patientId);
                                    if (!p) return null;
                                    return (
                                        <Row
                                            key={a.id}
                                            p={p}
                                            onClick={() => pick(p.id, { apptId: a.id })}
                                            right={
                                                <span className={cx('grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm font-bold tabular-nums', a.status === 'in' ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700')} title={a.status === 'in' ? L('ভেতরে', 'Inside') : L('অপেক্ষায়', 'Waiting')}>
                                                    {a.mode && a.mode !== 'chamber' ? L('অন', 'On') : digits(a.serial || '—')}
                                                </span>
                                            }
                                        />
                                    );
                                })}
                            </div>
                        </>
                    )}
                    <div className="relative mb-1 mt-3">
                        <Search className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                        <Input inputMode="tel" autoFocus={!today.length} className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('ফোন নম্বর বা নাম', 'Phone number or name')} aria-label={L('রোগী খুঁজুন', 'Search patient')} />
                    </div>
                    <H>{q ? L('আমার রোগী', 'My patients') : L('আমার সাম্প্রতিক রোগী', 'My recent patients')}</H>
                    <div className="space-y-2">
                        {mineShown.map((p) => <Row key={p.id} p={p} onClick={() => pick(p.id)} />)}
                        {!mineShown.length && <p className="text-sm text-muted">{q ? L('আপনার রোগীদের মধ্যে নেই।', 'Not among your patients.') : L('এখনো কেউ নেই।', 'Nobody yet.')}</p>}
                    </div>
                    {onPhone.length > 0 && (
                        <>
                            <H>{L('এই নম্বরে', 'On this number')}</H>
                            <div className="space-y-2">{onPhone.map((p) => <Row key={p.id} p={p} onClick={() => pick(p.id)} />)}</div>
                        </>
                    )}
                    <p className="mt-3 text-xs text-muted">{L('অন্য রোগীদের লিস্ট দেখায় না — পুরো ফোন নম্বর লিখলে সেই নম্বরের রোগী আসবে। না পেলে নিচে "নতুন রোগী"।', 'Other patients are not listed — type the full phone number to find patients on it. Not found? "New patient" below.')}</p>
                </>
            )}
        </Drawer>
    );
}

/** AI Clinical Assistant panel — decision support only. */
export function AiPanel({ input, onUse, compact }) {
    const nav = useNavigate();
    const { L } = useStore();
    const [ran, setRan] = useState(false);
    const [loading, setLoading] = useState(false);
    const res = aiAnalysis(input);
    const run = () => {
        setLoading(true);
        setTimeout(() => {
            setLoading(false);
            setRan(true);
        }, 700);
    };
    return (
        <Card className="overflow-hidden border-violet-200">
            <div className="flex items-center justify-between gap-2 bg-violet-50 px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-violet-800">
                    <Sparkles className="h-4 w-4" /> {L('AI সহায়তা — সিদ্ধান্ত আপনার', 'AI help — your decision')}
                    <Badge tone="violet">{L('অ্যাড-অন', 'Add-on')}</Badge>
                </div>
                <Button variant="outline" onClick={run}>
                    <Bot className="h-4 w-4" /> {loading ? L('দেখছে…', 'Checking…') : ran ? L('আবার দেখুন', 'Check again') : L('AI দিয়ে দেখুন', 'Check with AI')}
                </Button>
            </div>
            <div className="px-4 py-3 text-sm">
                <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 ring-1 ring-amber-200">⚠ {L('AI শুধু সাহায্য করে — সিদ্ধান্ত ডাক্তারের। AI কোনো প্রেসক্রিপশন বা রোগনির্ণয় চূড়ান্ত করে না।', 'AI only helps — the doctor decides. AI never finalises a prescription or diagnosis.')}</p>
                <div className="mb-3">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{L('তথ্য কতটা পূর্ণ', 'Information completeness')}</span>
                        <b className="tabular-nums">{digits(res.completeness)}%</b>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className={cx('h-full rounded-full', res.completeness >= 80 ? 'bg-emerald-500' : res.completeness >= 50 ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: `${res.completeness}%` }} />
                    </div>
                    {res.missing.length > 0 && <div className="mt-1 text-[11px] text-muted">{L('বাকি', 'Missing')}: {res.missing.slice(0, 4).join(', ')}</div>}
                </div>
                {!ran ? (
                    <p className="text-muted">{L('সমস্যা, আগের ইতিহাস ও vitals লিখে “AI দিয়ে দেখুন” চাপুন — বাকি প্রশ্ন, বিপদচিহ্ন ও বিবেচনার বিষয় দেখাবে।', 'Write the problem, history and vitals, then tap “Check with AI” — it shows missing questions, red flags and things to consider.')}</p>
                ) : (
                    <div className={cx('grid gap-3', !compact && 'sm:grid-cols-2')}>
                        <Section icon={HelpCircle} title={L('বাকি প্রশ্ন', 'Missing questions')} items={res.missing} empty={L('প্রয়োজনীয় তথ্য আছে', 'Required information is there')} tone="text-sky-700" />
                        <Section icon={AlertTriangle} title={L('বিপদচিহ্ন', 'Red flags')} en={L('Red flags', '')} items={res.redFlags} empty={L('কোনো বিপদচিহ্ন পাওয়া যায়নি', 'No red flags found')} tone="text-rose-700" />
                        <Section icon={Lightbulb} title={L('বিবেচনার বিষয়', 'Differential')} en={L('Differential', '')} items={res.considerations} tone="text-violet-700" />
                        <div>
                            <div className="mb-1 flex items-center gap-1.5 font-medium text-slate-700">
                                <RouteIcon className="h-4 w-4" /> {L('পরের পথ', 'Next step')}
                            </div>
                            <Badge tone={/RED/.test(res.route) ? 'red' : /Specialist|review/.test(res.route) ? 'amber' : 'green'}>{res.route}</Badge>
                            <p className="mt-1 text-xs text-muted">{L('AI শুধু কোন ধরনের ডাক্তার লাগবে বলে, নির্দিষ্ট ডাক্তার নয়।', 'AI only says which kind of doctor is needed, not a specific doctor.')}</p>
                            {/* The doctor decides; one tap if they agree — bigger doctor's opinion, or hospital referral on a red flag. */}
                            {/RED/.test(res.route) ? (
                                <Button variant="danger" className="mt-2 w-full" onClick={() => nav(`${D}/specialists?tab=referral`)}>{L('হাসপাতালে রেফার করুন', 'Refer to hospital')}</Button>
                            ) : (
                                <Button variant="outline" className="mt-2 w-full" onClick={() => nav(`${D}/specialists${input.caseId ? `?case=${input.caseId}` : ''}`)}>{L('বড় ডাক্তারের মত নিন', 'Get a senior doctor’s opinion')}</Button>
                            )}
                        </div>
                    </div>
                )}
                {ran && onUse && (
                    <Button
                        variant="soft"
                        className="mt-3"
                        onClick={() => onUse(`AI-generated summary (doctor reviewed): Missing — ${res.missing.join('; ') || 'none'}. Red flags — ${res.redFlags.join('; ') || 'none'}. Considerations — ${res.considerations.join('; ')}.`)}
                    >
                        {L('নোটে যোগ করুন', 'Add to notes')}
                    </Button>
                )}
            </div>
        </Card>
    );
}

function Section({ icon: Icon, title, en, items, empty, tone }) {
    return (
        <div>
            <div className={cx('mb-1 flex items-center gap-1.5 font-medium', tone)}>
                <Icon className="h-4 w-4" /> {title}
                {en && <span className="text-[11px] font-normal text-muted">{en}</span>}
            </div>
            {items.length ? (
                <ul className="list-disc space-y-0.5 pl-5 text-slate-700">
                    {items.map((x) => (
                        <li key={x}>{x}</li>
                    ))}
                </ul>
            ) : (
                <p className="text-muted">{empty}</p>
            )}
        </div>
    );
}

/** Care case package (patient, vitals, notes, AI summary, attachments) — auto-filled. */
export function CasePackage({ cc, children }) {
    const { patientOf, doctorOf, networkPharmacies = [], L } = useDoc();
    if (!cc) return null;
    const p = patientOf(cc.patientId);
    const opener = doctorOf(cc.openedBy);
    const openerPharmacy = networkPharmacies.find((x) => x.id === cc.openedBy);
    const LV = { red: ['red', L('🔴 জরুরি', '🔴 Urgent')], yellow: ['amber', L('🟠 ডাক্তার দেখান', '🟠 See a doctor')], review: ['amber', L('🟡 ফার্মাসিস্ট দেখবেন', '🟡 Pharmacist to check')], green: ['green', L('🟢 নিজে যত্ন', '🟢 Self care')] }[cc.urgency] || ['green', L('🟢 সাধারণ', '🟢 Routine')];
    return (
        <Card className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="text-xs text-muted">{L('কেস', 'Case')} {cc.id}</div>
                    <div className="font-semibold">
                        {p?.name} · {ageSex(p)}
                        {p?.weight ? ` · ${digits(p.weight)} ${L('কেজি', 'kg')}` : ''}
                    </div>
                </div>
                <Badge tone={LV[0]}>{LV[1]}</Badge>
            </div>
            <p className="mt-2 text-sm">{cc.complaint}</p>
            {cc.reasons?.length > 0 && <p className="mt-1 text-xs text-slate-600">{L('নিয়মে পাওয়া', 'Found by rules')}: {cc.reasons.join(', ')}</p>}
            {cc.completeness != null && <p className="mt-0.5 text-xs text-muted">{L('তথ্য কতটা পূর্ণ', 'Completeness')}: {digits(cc.completeness)}%{cc.missing?.length ? ` · ${L('বাকি', 'missing')}: ${cc.missing.join(', ')}` : ''}</p>}
            {cc.answers?.meds && <p className="mt-0.5 text-xs text-slate-600">{L('চলমান ওষুধ', 'Current medicines')}: {cc.answers.meds}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(cc.vitals || {}).map(([k, v]) => (
                    <Badge key={k} tone="blue">
                        {k.toUpperCase()} {v}
                    </Badge>
                ))}
                {(p?.allergies || []).map((a) => (
                    <Badge key={a} tone="red">
                        {L('অ্যালার্জি', 'Allergy')}: {a}
                    </Badge>
                ))}
            </div>
            {cc.notes && <p className="mt-2 text-sm text-slate-600">📝 {cc.notes}</p>}
            {cc.aiSummary && <p className="mt-2 rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-800">✨ {cc.aiSummary}</p>}
            {/* Photos the patient sent in the AI chat (skin, eye, wound, report) — seen before the call */}
            {cc.photos?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                    {cc.photos.map((ph, i) => (
                        <a key={i} href={ph.src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl ring-1 ring-line" title={ph.name}>
                            <img src={ph.src} alt={L(`রোগীর পাঠানো ছবি ${i + 1}`, `Photo from patient ${i + 1}`)} className="h-20 w-20 object-cover" />
                        </a>
                    ))}
                </div>
            )}
            {cc.attachments?.length > 0 && !cc.photos?.length && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                    {cc.attachments.map((a) => (
                        <Badge key={a}>
                            <Paperclip className="h-3 w-3" /> {a}
                        </Badge>
                    ))}
                </div>
            )}
            <div className="mt-2 text-xs text-muted">
                {L('খুলেছেন', 'Opened by')}: {opener?.name || openerPharmacy?.name || (cc.openedBy === 'patient-ai' ? L('রোগীর নিজের AI চেক', 'Patient’s own AI check') : cc.openedBy)} · {fmtDate(cc.openedAt)} {fmtTime(cc.openedAt)}
            </div>
            {cc.review && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{L('কেস মতামত', 'Case opinion')} ({doctorOf(cc.review.by)?.name}): {cc.review.text}</p>}
            {children}
        </Card>
    );
}

const ACCENT = { teal: 'border-brand-700 text-brand-800', violet: 'border-violet-600 text-violet-800', amber: 'border-amber-500 text-amber-800', slate: 'border-slate-700 text-slate-800' };

/** Prescription rendered with the doctor's Layout Template. */
export function RxPaper({ rx, layout, doctor, patient, medOf }) {
    const L = layout || {};
    const isRec = rx.kind === 'recommendation';
    // পল্লী চিকিৎসক (account type provider / doctor type rural): never "BMDC", never "প্রেসক্রিপশন দিয়েছেন"
    const rural = doctor?.type === 'provider' || doctor?.dtype === 'rural';
    // Header place = where this Rx was written (own chamber / pharmacy / online) — no separate pad per chamber.
    const place = (doctor?.chambers || []).find((c) => c.id === rx.chamberId);
    const placeLine = place ? (/^online$/i.test(place.name) || place.online ? 'অনলাইন পরামর্শ (ভিডিও / অডিও)' : [place.name, place.address, place.days && place.time ? `${place.days} · ${place.time}` : '', doctor?.phone ? `সিরিয়াল: ${doctor.phone}` : ''].filter(Boolean).join(' · ')) : L.chamber;
    // Own printed pad (owner 2026-11-18; most BD doctors use one per chamber): the header is already on the paper — leave
    // that space blank and print only the writing. Per chamber: `padChambers` = chamber ids that use a printed pad.
    const printedPad = !!rx.chamberId && (L.padChambers || []).includes(rx.chamberId);
    const where = place ? placeLine : rx.seenAt ? rx.seenAt.note || 'চেম্বারের বাইরে দেখা' : placeLine;
    return (
        <div className={cx('mx-auto w-full rounded-xl border bg-white p-4 text-[13px] shadow-sm sm:p-6', L.paper === 'A4' ? 'max-w-2xl' : 'max-w-lg')}>
            {printedPad && (
                <div style={{ height: `${Number(L.padTopMm) || 40}mm` }} className="relative flex items-start justify-between gap-3 border-b border-dashed border-slate-300">
                    <span className="text-[11px] text-slate-400 print:hidden">{lx('এখানে আপনার ছাপানো প্যাডের মাথা থাকবে — প্রিন্টে এই জায়গা খালি থাকে', 'Your printed pad header goes here — this space stays blank in print')}</span>
                    {L.showQr && rx.status === 'issued' && (
                        <span className="text-center">
                            <QrCode code={rx.code} size={56} />
                            <span className="block font-mono text-[10px] font-semibold">{rx.code}</span>
                        </span>
                    )}
                </div>
            )}
            <div className={cx('flex items-start justify-between gap-3 border-b-2 pb-3', ACCENT[L.accent] || ACCENT.teal, printedPad && 'hidden')}>
                <div className="min-w-0">
                    {L.showLogo && <div className="mb-1 inline-grid h-8 w-8 place-items-center rounded-lg bg-current/10 text-xs font-bold">✚</div>}
                    <div className="text-base font-bold">{L.header || doctor?.name}</div>
                    <div className="text-xs text-slate-600">{L.sub || doctor?.degrees}</div>
                    <div className="text-xs text-slate-500">{where}</div>
                </div>
                {L.showQr && rx.status === 'issued' && (
                    <div className="text-center">
                        <QrCode code={rx.code} size={72} />
                        <div className="mt-0.5 font-mono text-[11px] font-semibold">{rx.code}</div>
                    </div>
                )}
            </div>
            {isRec && <div className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-center text-xs font-semibold text-amber-800">পরামর্শপত্র — এটা প্রেসক্রিপশন নয়</div>}
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-700">
                <span>
                    <b>{patient?.name}</b> · {ageSex(patient)}
                    {patient?.weight ? ` · ${patient.weight} kg` : ''}
                </span>
                <span>{fmtDate(rx.issuedAt || new Date())}</span>
            </div>
            <div className="mt-3 grid gap-4 sm:grid-cols-[38%_1fr]">
                <div className="space-y-2 border-slate-200 text-xs sm:border-r sm:pr-3">
                    {rx.complaint && (
                        <div>
                            <div className="font-semibold">C/C</div>
                            {rx.complaint}
                        </div>
                    )}
                    {rx.hpi && (
                        <div>
                            <div className="font-semibold">HPI</div>
                            {rx.hpi}
                        </div>
                    )}
                    {rx.history && (rx.history.past || rx.history.drug || rx.history.family) && (
                        <div>
                            {rx.history.past && (
                                <div>
                                    <span className="font-semibold">P/H:</span> {rx.history.past}
                                </div>
                            )}
                            {rx.history.drug && (
                                <div>
                                    <span className="font-semibold">D/H:</span> {rx.history.drug}
                                </div>
                            )}
                            {rx.history.family && (
                                <div>
                                    <span className="font-semibold">F/H:</span> {rx.history.family}
                                </div>
                            )}
                        </div>
                    )}
                    {((rx.vitals && Object.values(rx.vitals).some(Boolean)) || rx.oe) && (
                        <div>
                            <div className="font-semibold">O/E</div>
                            {Object.entries(rx.vitals || {})
                                .filter(([, v]) => v)
                                .map(([k, v]) => `${k.toUpperCase()}: ${v}`)
                                .join(' · ')}
                            {rx.oe && <div className="whitespace-pre-line">{rx.oe}</div>}
                        </div>
                    )}
                    {patient?.allergies?.length > 0 && (
                        <div className="text-rose-700">
                            <span className="font-semibold">Allergy:</span> {patient.allergies.join(', ')}
                        </div>
                    )}
                    {rx.diagnosis && (
                        <div>
                            <div className="font-semibold">Dx</div>
                            {rx.diagnosis}
                        </div>
                    )}
                    {rx.dental?.length > 0 && (
                        <div>
                            <div className="font-semibold">Dental</div>
                            {rx.dental.map((r, i) => (
                                <div key={i}>
                                    {dentalLine(r)}
                                    {r.price ? ` — ৳${digits(r.price.toLocaleString('en-IN'))}` : ''}
                                </div>
                            ))}
                            {(dentalTotal(rx.dental) > 0 || rx.dentalPrevDue > 0) && (
                                <div className="mt-0.5 font-medium">
                                    {[rx.dentalPrevDue > 0 && `আগের বাকি ৳${digits(rx.dentalPrevDue.toLocaleString('en-IN'))}`, dentalTotal(rx.dental) > 0 && `এবারের খরচ ৳${digits(dentalTotal(rx.dental).toLocaleString('en-IN'))}`, rx.dentalPaid > 0 && `আজ দিয়েছেন ৳${digits(rx.dentalPaid.toLocaleString('en-IN'))}`, rx.dentalDueAfter != null && `মোট বাকি ৳${digits(rx.dentalDueAfter.toLocaleString('en-IN'))}`].filter(Boolean).join(' · ')}
                                </div>
                            )}
                            {dentalPlanned(rx.dental) > 0 && <div className="text-xs">পরে লাগবে (আনুমানিক): ৳{digits(dentalPlanned(rx.dental).toLocaleString('en-IN'))}</div>}
                            {rx.dentalConsent && <div className="text-xs">রোগীর সম্মতি নেওয়া হয়েছে ✓</div>}
                            {rx.dentalFiles?.length > 0 && <div className="text-xs text-muted">এক্স-রে / ছবি: {digits(rx.dentalFiles.length)}টা সংযুক্ত</div>}
                        </div>
                    )}
                    {rx.tests?.length > 0 && (
                        <div>
                            <div className="font-semibold">Ix</div>
                            {rx.tests.join(', ')}
                        </div>
                    )}
                </div>
                <div>
                    <div className="mb-1 text-lg font-bold italic">℞</div>
                    <ol className="space-y-2">
                        {rx.items.map((i, n) => {
                            const m = medOf(i.medicineId);
                            return (
                                <li key={n}>
                                    <div className="font-semibold">
                                        {n + 1}. {m?.form?.split(' ')[0]} {i.name || m?.brand} <span className="font-normal text-slate-500">({i.generic || m?.generic})</span>
                                    </div>
                                    {/* the patient reads this line (same words as the patient app's "শুনুন") */}
                                    <div className="pl-4 text-slate-800">
                                        {doseLineBn({ ...i, pattern: patternOf(i.perDay, i.timing, i.pattern) })}
                                        {i.instruction ? ` — ${i.instruction}` : ''}
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                    {rx.advice && (
                        <div className="mt-3 text-xs">
                            <span className="font-semibold">উপদেশ:</span> {rx.advice}
                        </div>
                    )}
                    {rx.diet && (
                        <div className="mt-1 text-xs">
                            <span className="font-semibold">খাবার:</span> {rx.diet}
                        </div>
                    )}
                    {rx.referral?.to && (
                        <div className={cx('mt-2 rounded-md px-2 py-1 text-xs', rx.referral.urgency === 'emergency' ? 'bg-rose-50 text-rose-700' : 'bg-slate-50')}>
                            <span className="font-semibold">রেফার:</span> {rx.referral.to}
                            {rx.referral.reason ? ` — ${rx.referral.reason}` : ''} {rx.referral.urgency && rx.referral.urgency !== 'routine' ? `(${{ urgent: 'তাড়াতাড়ি', emergency: 'জরুরি' }[rx.referral.urgency] || rx.referral.urgency})` : ''}
                        </div>
                    )}
                    {rx.followUpDays ? <div className="mt-1 text-xs font-medium">আবার দেখাবেন (Follow-up): {digits(rx.followUpDays)} দিন পর</div> : null}
                </div>
            </div>
            <div className="mt-4 flex items-end justify-between gap-3 border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                <span>{L.footer}</span>
                <span className="text-right">
                    {isRec || rural ? 'পরামর্শ দিয়েছেন' : 'প্রেসক্রিপশন দিয়েছেন'}: {doctor?.name}
                    {/* a rural provider has no BMDC — the field holds the training certificate */}
                    {doctor?.bmdc ? (rural ? ` · সনদ: ${doctor.bmdc}` : ` · BMDC ${doctor.bmdc}`) : ''}
                    {rx.assistedBy && <span className="block">সহায়তা: {rx.assistedByName || rx.assistedBy}</span>}
                </span>
            </div>
        </div>
    );
}

