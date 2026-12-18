import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Camera, FileText, ImagePlus, MessageSquare, Search, ShieldCheck, Upload, Clock, FlaskConical, Lightbulb, BadgeCheck, Store, Bell, Plus, ChevronRight, Volume2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { doseLineBn } from '../../mock/slices/patient';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, SectionTitle, confirmAsk } from '../../ui/kit';
import { cx, fmtDate, fmtQty, fmtTime, localDay } from '../../lib/format';
import { GenericName, MedName } from '../../ui/Names';
import { rxLeftItems } from '../../lib/rxDispense';
import { medInfoFor } from '../../lib/medInfo';
import { MedicineInfoSheet } from './Medicines';
import { dentalLine, dentalPlanned, dentalTotal } from '../doctor/DentalChart';
import { safetyChecks } from '../doctor/lib';
import MedCourses, { usePatientCourses } from './MedCourses';
import { FakeQR, MemberPicker, PtDetailDrawer, PtFormDrawer, PtModal, SubNav, bnDigits, dosesFor, shareText, statusBn, time12, usePatient, rxDaysLeft } from './common';
import RxOriginal from '../../ui/RxOriginal';
import { RxStartAsk } from './DoseTime';

/**
 * "শুনুন" — reads a plain-Bangla line aloud (elderly parents, weak eyes, can't read): the phone's own voice, free, no
 * internet needed. bn-BD voice, else bn-IN, else the default voice with lang bn-BD. Hidden when the phone has no speech.
 */
export function ListenButton({ text, className }) {
    const { L } = useStore();
    const ok = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
    if (!ok || !text) return null;
    const speak = (e) => {
        e.stopPropagation();
        const synth = window.speechSynthesis;
        synth.cancel();
        const u = new window.SpeechSynthesisUtterance(text);
        const voices = synth.getVoices?.() || [];
        const v = voices.find((x) => /^bn[-_]BD/i.test(x.lang)) || voices.find((x) => /^bn[-_]IN/i.test(x.lang)) || voices.find((x) => /^bn/i.test(x.lang));
        u.lang = v?.lang || 'bn-BD';
        if (v) u.voice = v;
        u.rate = 0.9;
        synth.speak(u);
    };
    return (
        <button type="button" onClick={speak} aria-label={`${L('শুনুন', 'Listen')}: ${text}`} className={cx('inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-brand-50 px-3 text-xs font-semibold text-brand-800 ring-1 ring-brand-200', className)}>
            <Volume2 className="h-4 w-4" /> {L('শুনুন', 'Listen')}
        </button>
    );
}

/** Enter an Rx code (or scan) — opens it if it belongs to the family, else explains OTP access. */
export function ScanRxSheet({ open, onClose }) {
    const { prescriptions, notify, L } = useStore();
    const { ids } = usePatient();
    const navigate = useNavigate();
    const [code, setCode] = useState('');
    const find = () => {
        const c = code.trim().toUpperCase().replace(/^RX-26-/, '');
        const rx = prescriptions.find((r) => r.code === c);
        if (!rx) return notify(L('এই কোড পাওয়া যায়নি — আবার দেখুন', 'Code not found — check again'), 'error');
        if (rx.status === 'draft') return notify(L('ডাক্তার এখনো প্রেসক্রিপশনটি দেননি', "The doctor hasn't given this prescription yet"), 'error');
        if (!ids.includes(rx.patientId)) return notify(L('এটি অন্য রোগীর প্রেসক্রিপশন — রোগীর ফোনে OTP দিয়ে অনুমতি লাগবে', "This is another patient's prescription — permission by OTP on the patient's phone is needed"), 'error');
        onClose();
        setCode('');
        navigate(`/patient/rx?open=${rx.id}`);
    };
    return (
        <PtModal open={open} onClose={onClose} title={L('প্রেসক্রিপশন যোগ করুন', 'Add a prescription')} closeOnOutside>
            <div className="space-y-4">
                <button onClick={() => notify(L('ক্যামেরা খুলবে — প্রেসক্রিপশনের QR স্ক্যান করুন (ডেমো: নিচে কোড লিখুন)', "The camera will open — scan the prescription's QR (demo: type the code below)"))} className="grid h-40 w-full place-items-center rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/50 text-brand-700">
                    <div className="text-center">
                        <Camera className="mx-auto h-8 w-8" />
                        <div className="mt-1 text-sm font-medium">{L('QR স্ক্যান করুন', 'Scan QR')}</div>
                    </div>
                </button>
                <Field label={L('অথবা Rx কোড লিখুন', 'Or type the Rx code')} hint={L('যেমন 5TB3N7 বা 3QW9D1', 'e.g. 5TB3N7 or 3QW9D1')}>
                    <div className="flex gap-2">
                        <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder={L('৬ অক্ষরের কোড', '6-letter code')} className="uppercase tracking-widest" />
                        <Button className="shrink-0" onClick={find}>{L('খুলুন', 'Open')}</Button>
                    </div>
                </Field>
                <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                        onClose();
                        navigate('/patient/rx?upload=1');
                    }}
                >
                    <ImagePlus className="h-4 w-4" /> {L('কাগজের প্রেসক্রিপশনের ছবি দিন', 'Add a photo of a paper prescription')}
                </Button>
            </div>
        </PtModal>
    );
}

function RxDetail({ rx: rx0, onClose }) {
    const st = useStore();
    const { doctors, medicineById, notify, networkPharmacies, medicines, prescriptions, aw_setRxPick, rx_stopLine, rx_resumeLine } = st;
    const [about, setAbout] = useState(null); // medicine whose full facts are open
    const [paper, setPaper] = useState(false); // আসল প্রেসক্রিপশন (doctor's paper)
    const rx = prescriptions.find((r) => r.id === rx0?.id) || rx0; // live copy, so the pick chips update at once
    const { memberName } = usePatient();
    const navigate = useNavigate();
    const courses = usePatientCourses({ rxId: rx0?.id });
    if (!rx) return null;
    const doc = doctors.find((d) => d.id === rx.doctorId);
    const msg = `${memberName(rx.patientId)}-এর প্রেসক্রিপশন — Rx কোড: ${rx.code}। যেকোনো ফার্মেসিতে কোড দেখান।`;
    return (
        <PtDetailDrawer
            open
            onClose={onClose}
            title={`${st.L('প্রেসক্রিপশন', 'Prescription')} · ${rx.code}`}
            subtitle={`${memberName(rx.patientId)} · ${doc?.name || ''}`}
            actions={
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => navigate(`/patient/reminders?rx=${rx.id}`)}>
                        <Bell className="h-4 w-4" /> {st.L('রিমাইন্ডার', 'Reminders')}
                    </Button>
                    <Button onClick={() => navigate(`/patient/medicines?rx=${rx.id}`)}>
                        <Search className="h-4 w-4" /> {st.L('ওষুধ খুঁজুন', 'Find medicines')}
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="flex items-center gap-4 rounded-2xl bg-slate-50 p-3">
                    <FakeQR value={rx.id} size={104} />
                    <div className="min-w-0">
                        <div className="text-xs text-muted">{st.L('Rx কোড', 'Rx code')}</div>
                        <div className="font-mono text-2xl font-bold tracking-[0.2em]">{rx.code}</div>
                        <div className="text-xs text-muted">{rx.id}</div>
                        <Badge tone={rx.status === 'dispensed' ? 'blue' : 'green'} className="mt-1">{statusBn[rx.status]}</Badge>
                        {rx.partial && rx.status === 'issued' && <Badge tone="amber" className="ml-1 mt-1">{st.L('কিছু ওষুধ নেওয়া বাকি', 'Some medicines still to collect')}</Badge>}
                    </div>
                </div>
                <RxStartAsk rxId={rx.id} />
                {/* ওষুধের হিসাব — কত দিনের কেনা, কবে শেষ, খাওয়ার টিক (lib/medCourse.js) */}
                {courses.length > 0 && (
                    <Card className="px-3 pt-2">
                        <div className="pt-1 text-sm font-semibold">{st.L('ওষুধের হিসাব', 'Medicine tracker')}</div>
                        <MedCourses rows={courses} />
                    </Card>
                )}
                {/* the doctor's own paper, one tap away — for another doctor, a shop not on the app, print, office */}
                <div className="grid grid-cols-2 gap-2">
                    <Button variant="soft" onClick={() => setPaper(true)}>
                        <FileText className="h-4 w-4" /> {st.L('আসল প্রেসক্রিপশন', 'Original prescription')}
                    </Button>
                    <Button variant="soft" className="bg-emerald-50 text-emerald-800" onClick={() => shareText(msg, 'WhatsApp', notify)}>
                        <MessageSquare className="h-4 w-4" /> WhatsApp
                    </Button>
                </div>

                <Card className="p-3">
                    <div className="flex items-start gap-3">
                        <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                        <div className="text-sm">
                            <div className="font-semibold">{doc?.name}</div>
                            <div className="text-muted">{doc?.degrees} · {doc?.specialty}</div>
                            {/* a rural provider's field holds the training certificate — never shown as BMDC */}
                            <div className="text-muted">{doc?.type === 'provider' || doc?.dtype === 'rural' ? st.L('পল্লী চিকিৎসক · সনদ', 'Village doctor · certificate') : 'BMDC'} {doc?.bmdc} · {doc?.chambers?.[0]?.name}</div>
                        </div>
                    </div>
                    <div className="mt-2 border-t border-line pt-2 text-sm">
                        <span className="text-muted">{st.L('রোগী', 'Patient')}:</span> {memberName(rx.patientId)} · <span className="text-muted">{st.L('তারিখ', 'Date')}:</span> {rx.issuedAt ? fmtDate(rx.issuedAt) : '—'}
                        {rx.complaint && <div><span className="text-muted">{st.L('সমস্যা', 'Problem')}:</span> {rx.complaint}</div>}
                        {rx.diagnosis && <div><span className="text-muted">{st.L('রোগ নির্ণয়', 'Diagnosis')}:</span> {rx.diagnosis}</div>}
                        {/* only what the doctor measured — empty fields made a bare "BP · PULSE · TEMP …" line */}
                        {Object.values(rx.vitals || {}).some((v) => String(v ?? '').trim()) && (
                            <div className="text-muted">{Object.entries(rx.vitals).filter(([, v]) => String(v ?? '').trim()).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(' · ')}</div>
                        )}
                    </div>
                </Card>

                {/* same checks as the doctor's pad, across ALL live prescriptions (two doctors often give the same kind of
                    medicine) — worded as "ডাক্তারকে জিজ্ঞেস করুন", never "ভুল চিকিৎসা" (the patient must not stop on their own) */}
                {(() => {
                    const pt = (st.patients || []).find((p) => p.id === rx.patientId);
                    const mine = (rx.items || []).filter((it) => !it.stoppedAt);
                    // inside this Rx: allergy, two of the same, known clashes (the doctor's own checks)
                    const notes = safetyChecks(mine, pt, medicineById);
                    // across Rx: the same medicine (or generic) from another live prescription — say who and when
                    const gen = (id) => String(medicineById(id)?.generic || '').toLowerCase();
                    (prescriptions || [])
                        .filter((r) => r.id !== rx.id && r.patientId === rx.patientId && ['issued', 'dispensed'].includes(r.status) && (Date.now() - new Date(r.issuedAt || 0)) / 864e5 < 60)
                        .forEach((r) =>
                            (r.items || []).filter((x) => !x.stoppedAt).forEach((x) => {
                                const hit = mine.find((it) => it.medicineId === x.medicineId || (gen(it.medicineId) && gen(it.medicineId) === gen(x.medicineId)));
                                if (!hit) return;
                                const who = doctors.find((d) => d.id === r.doctorId)?.name || r.doctorName || st.L('আরেক ডাক্তার', 'another doctor');
                                notes.push({ text: st.L(`${medicineById(hit.medicineId)?.brand || hit.name} — আরেক প্রেসক্রিপশনেও আছে (${who} · ${fmtDate(r.issuedAt)})। দুটো একসাথে খাবেন কিনা জিজ্ঞেস করুন।`, `${medicineById(hit.medicineId)?.brand || hit.name} — also in another prescription (${who} · ${fmtDate(r.issuedAt)}). Ask whether to take both together.`) });
                            }),
                        );
                    if (!notes.length) return null;
                    return (
                        <Card className="space-y-1.5 border-amber-200 bg-amber-50/70 p-3 text-sm">
                            <div className="font-semibold text-amber-900">{st.L('ডাক্তারকে জিজ্ঞেস করুন', 'Ask your doctor')}</div>
                            <ul className="list-disc space-y-1 pl-5 text-amber-950">{[...new Set(notes.map((n) => n.text))].slice(0, 3).map((t) => <li key={t}>{t}</li>)}</ul>
                            <p className="text-xs text-amber-800">{st.L('নিজে থেকে কোনো ওষুধ বন্ধ করবেন না — যিনি দিয়েছেন তাঁকে বা ফার্মাসিস্টকে দেখান।', "Don't stop any medicine on your own — show it to the doctor who gave it or a pharmacist.")}</p>
                        </Card>
                    );
                })()}

                <div>
                    <SectionTitle>{st.L('ওষুধ — সহজ বাংলায়', 'Medicines — in simple words')}</SectionTitle>
                    <div className="space-y-2">
                        {rx.items.map((it, i) => {
                            const med = medicineById(it.medicineId);
                            return (
                                <Card key={i} className="p-3">
                                    <div className="flex items-baseline justify-between gap-2">
                                        <div className="flex min-w-0 gap-1 font-semibold">
                                            <span>{bnDigits(i + 1)}.</span>
                                            <MedName med={med || it} bn truncate={false} />
                                        </div>
                                        <span className="shrink-0 text-xs text-muted">{fmtQty(it.qty, it.unit)}</span>
                                    </div>
                                    <div className="text-xs text-muted">
                                        <GenericName med={med || it} bn /> {med?.strength}
                                    </div>
                                    {(() => {
                                        // Why this medicine: the doctor's diagnosis + what this medicine is for (Admin-reviewed facts, lib/medInfo.js)
                                        const facts = medInfoFor(med);
                                        const uses = facts ? [...new Set(facts.flatMap(({ info }) => info.use))].slice(0, 2) : [];
                                        const group = facts?.map(({ info }) => info.group).filter(Boolean)[0];
                                        if (!uses.length && !group) return null;
                                        return (
                                            <div className="mt-2 rounded-lg bg-violet-50 p-2 text-[13px] text-violet-950">
                                                <span className="text-[11px] text-violet-700">{st.L('কেন দিয়েছেন — ', 'Why it was given — ')}</span>
                                                {group && <b>{group}{st.L('। ', '. ')}</b>}
                                                {uses.length > 0 && <>{st.L('সাধারণত দেওয়া হয়', 'Usually given for')}: {uses.join('; ')}{st.L('।', '.')}</>}
                                                {rx.diagnosis && <span className="block text-[11px] text-violet-700">{st.L('আপনার জন্য ডাক্তার লিখেছেন', 'The doctor wrote for you')}: {rx.diagnosis}</span>}
                                            </div>
                                        );
                                    })()}
                                    {/* same words as the printed paper; "শুনুন" reads them aloud */}
                                    <div className="mt-2 flex items-start gap-2">
                                        <p className="min-w-0 flex-1 text-sm font-medium text-ink">{doseLineBn(it)}{it.instruction ? ` — ${it.instruction}` : ''}</p>
                                        <ListenButton text={`${it.name || med?.brand || ''}। ${doseLineBn(it)}${it.instruction ? `। ${it.instruction}` : ''}`} />
                                    </div>
                                    {/* stopped by the doctor (new Rx / told in the chamber) → no more reminders or refill; off-app
                                        doctors: the patient marks it (field review 2026-11-23) */}
                                    {it.stoppedAt ? (
                                        <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-slate-100 px-2 py-1.5 text-xs text-slate-700">
                                            <span className="min-w-0 flex-1">{st.L('বন্ধ', 'Stopped')} — {it.stoppedBy === 'doctor' ? st.L(`${it.stoppedByName || 'ডাক্তার'} বন্ধ করেছেন`, `stopped by ${it.stoppedByName || 'the doctor'}`) : st.L('ডাক্তার বন্ধ করতে বলেছেন', 'the doctor said to stop')} ({fmtDate(it.stoppedAt)}) · {st.L('রিমাইন্ডার আর আসবে না', 'no more reminders')}</span>
                                            {it.stoppedBy === 'patient' && <button type="button" onClick={() => rx_resumeLine(rx.id, i)} className="min-h-9 shrink-0 font-medium text-brand-700">{st.L('ফিরিয়ে নিন', 'Bring back')}</button>}
                                        </div>
                                    ) : (
                                        it.medicineId && it.perDay !== 'SOS' && (
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    if (await confirmAsk({ title: st.L(`${it.name || med?.brand || 'এই ওষুধ'} বন্ধ?`, `Stop ${it.name || med?.brand || 'this medicine'}?`), body: st.L('শুধু ডাক্তার বন্ধ করতে বললে চাপুন। রিমাইন্ডার আর আবার কেনার কথা বন্ধ হবে।', 'Tap only if the doctor said to stop. Reminders and buy-again alerts will stop.'), confirmText: st.L('হ্যাঁ, ডাক্তার বলেছেন', 'Yes, the doctor said so'), cancelText: st.L('না', 'No') })) {
                                                        rx_stopLine(rx.id, i, 'patient');
                                                        notify(st.L('বন্ধ করা হলো — রিমাইন্ডার আর আসবে না', 'Stopped — no more reminders'));
                                                    }
                                                }}
                                                className="mt-1 inline-flex min-h-9 items-center text-xs text-muted underline-offset-2 hover:underline"
                                            >
                                                {st.L('ডাক্তার বন্ধ করতে বলেছেন?', 'Doctor said to stop?')}
                                            </button>
                                        )
                                    )}
                                    {med && (
                                        <button type="button" onClick={() => setAbout(med)} className="mt-1.5 inline-flex min-h-9 items-center text-xs font-medium text-brand-700">
                                            {st.L('এই ওষুধ সম্পর্কে জানুন — পার্শ্বপ্রতিক্রিয়া, কারা খাবেন না →', 'About this medicine — side effects, who should not take it →')}
                                        </button>
                                    )}
                                    {rx.status === 'issued' && (() => {
                                        const left = rxLeftItems(rx, medicines).find((x) => x.medicineId === it.medicineId);
                                        if (!left) return <div className="mt-2 text-xs text-emerald-700">{st.L('✓ এই ওষুধ নেওয়া হয়ে গেছে', '✓ This medicine is collected')}</div>;
                                        const pk = rx.patientPick?.[it.medicineId];
                                        const cur = pk?.skip ? 'skip' : pk?.days ? `d${pk.days}` : 'all';
                                        const opts = [['all', st.L('পুরো নেব', 'Take all')], ...(it.days > 7 ? [['d7', st.L('৭ দিনের', 'For 7 days')]] : []), ...(it.days > 3 ? [['d3', st.L('৩ দিনের', 'For 3 days')]] : []), ['skip', st.L('এবার নেব না', 'Not this time')]];
                                        return (
                                            <div className="mt-2">
                                                <div className="mb-1 text-[11px] text-muted">{st.L('দোকানে কতটা নেবেন? (ফার্মেসিতে আগে থেকে বাছা থাকবে)', 'How much to buy? (the pharmacy will see your choice)')}{rx.partial ? st.L(` · বাকি ${fmtQty(left.leftQty, left.leftUnit)}`, ` · left ${fmtQty(left.leftQty, left.leftUnit)}`) : ''}</div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {opts.map(([v, l]) => (
                                                        <button key={v} type="button" onClick={() => aw_setRxPick(rx.id, it.medicineId, v === 'all' ? null : v === 'skip' ? { skip: true } : { days: Number(v.slice(1)) })} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', cur === v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                                            {l}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </Card>
                            );
                        })}
                    </div>
                </div>

                {rx.tests?.length > 0 && (
                    <div className="flex items-start gap-2 text-sm">
                        <FlaskConical className="mt-0.5 h-4 w-4 text-violet-600" />
                        <div><span className="font-medium">{st.L('পরীক্ষা', 'Tests')}:</span> {rx.tests.join(', ')}</div>
                    </div>
                )}
                {/* dentist's work + the estimate (DentalChart) */}
                {rx.dental?.length > 0 && (
                    <div className="rounded-xl bg-slate-50 p-3 text-sm">
                        <div className="font-medium">{st.L('দাঁতের চিকিৎসা', 'Dental treatment')}</div>
                        {rx.dental.map((r, i) => (
                            <div key={i} className="flex justify-between gap-2">
                                <span>{dentalLine(r)}</span>
                                {r.price ? <span className="shrink-0">৳{bnDigits(r.price.toLocaleString('en-IN'))}</span> : null}
                            </div>
                        ))}
                        {dentalTotal(rx.dental) > 0 && (
                            <div className="mt-1 flex justify-between border-t border-line pt-1 font-semibold">
                                <span>{st.L('এবারের খরচ', 'Cost this time')}</span>
                                <span>৳{bnDigits(dentalTotal(rx.dental).toLocaleString('en-IN'))}</span>
                            </div>
                        )}
                        {dentalPlanned(rx.dental) > 0 && (
                            <div className="flex justify-between text-xs text-muted">
                                <span>{st.L('পরে লাগবে (আনুমানিক)', 'Needed later (approx.)')}</span>
                                <span>৳{bnDigits(dentalPlanned(rx.dental).toLocaleString('en-IN'))}</span>
                            </div>
                        )}
                        {(rx.dentalPaid > 0 || rx.dentalDueAfter != null) && (
                            <div className="flex justify-between text-xs">
                                <span>{rx.dentalPaid > 0 ? `${st.L('দিয়েছেন', 'Paid')} ৳${bnDigits(rx.dentalPaid.toLocaleString('en-IN'))}` : ''}</span>
                                <span className="font-medium">{st.L('মোট বাকি', 'Total due')} ৳{bnDigits((rx.dentalDueAfter ?? Math.max(0, dentalTotal(rx.dental) - (rx.dentalPaid || 0))).toLocaleString('en-IN'))}</span>
                            </div>
                        )}
                        {rx.dentalFiles?.length > 0 && <div className="mt-1 text-xs text-muted">🖼 {st.L('এক্স-রে / ছবি', 'X-rays / photos')}: {st.L(`${bnDigits(rx.dentalFiles.length)}টা — ডাক্তারের কাছে রাখা আছে`, `${bnDigits(rx.dentalFiles.length)} — kept with the doctor`)}</div>}
                    </div>
                )}
                {rx.advice && (
                    <div className="flex items-start gap-2 text-sm">
                        <Lightbulb className="mt-0.5 h-4 w-4 text-amber-600" />
                        <div><span className="font-medium">{st.L('পরামর্শ', 'Advice')}:</span> {rx.advice}</div>
                    </div>
                )}
                {rx.followUpDays && (
                    <div className="flex items-start gap-2 text-sm">
                        <Clock className="mt-0.5 h-4 w-4 text-brand-700" />
                        <div>{st.L(`${bnDigits(rx.followUpDays)} দিন পরে ফলো-আপ`, `Follow-up after ${bnDigits(rx.followUpDays)} days`)}{rx.refill ? st.L(` · নিয়মিত ওষুধ — ${bnDigits(Math.max(0, rxDaysLeft(rx)))} দিন বাকি`, ` · regular medicine — ${bnDigits(Math.max(0, rxDaysLeft(rx)))} days left`) : ''}</div>
                    </div>
                )}

                <div>
                    <SectionTitle>{st.L('কে দেখেছে', 'Who has seen it')}</SectionTitle>
                    {(rx.access || []).length === 0 ? (
                        <p className="text-sm text-muted">{st.L('এখনো কোনো ফার্মেসি দেখেনি।', 'No pharmacy has seen it yet.')}</p>
                    ) : (
                        <div className="space-y-1 text-sm">
                            {rx.access.map((a, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    <Store className="h-4 w-4 text-slate-400" /> {networkPharmacies.find((p) => p.id === a.grantee)?.name || a.grantee} · {fmtDate(a.at)} {fmtTime(a.at)} {a.once && <Badge>{st.L('একবারের অনুমতি', 'One-time permission')}</Badge>}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
            {about && <MedicineInfoSheet med={about} onClose={() => setAbout(null)} />}
            <RxOriginal rx={rx} open={paper} onClose={() => setPaper(false)} />
        </PtDetailDrawer>
    );
}

function UploadSheet({ open, onClose, onSaved }) {
    const { pat_uploadRx, notify, L } = useStore();
    const { active } = usePatient();
    const [form, setForm] = useState({ patientId: active.id, doctorName: '', date: localDay(), note: '', image: null });
    const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
    const save = () => {
        if (!form.image) {
            notify(L('প্রথমে ছবি দিন', 'Add a photo first'), 'error');
            return false; // keep the drawer open
        }
        const rec = { patientId: form.patientId, doctorName: form.doctorName || 'অজানা ডাক্তার', date: form.date, note: form.note, image: form.image };
        const id = pat_uploadRx(rec);
        setForm((f) => ({ ...f, doctorName: '', note: '', image: null }));
        // first 5 minutes (owner 2026-11-26): straight on to "মিলিয়ে নিন" — before, the photo went to the bottom of the
        // list and an elderly user had to find "মিলিয়ে নিন" there before any reminder could start
        onSaved?.({ id, ...rec });
    };
    return (
        <PtFormDrawer
            open={open}
            onClose={onClose}
            title={L('কাগজের প্রেসক্রিপশন আপলোড', 'Upload paper prescription')}
            dirty={!!(form.image || form.doctorName.trim() || form.note.trim())}
            saveText={
                <>
                    <Upload className="h-4 w-4" /> {L('সেভ করুন', 'Save')}
                </>
            }
            onSave={save}
        >
            <div className="space-y-4">
                <div>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কার প্রেসক্রিপশন?', 'Whose prescription?')}</div>
                    <MemberPicker value={form.patientId} onChange={(v) => set('patientId', v)} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                    {[
                        ['camera', L('ছবি তুলুন', 'Take photo'), Camera],
                        ['gallery', L('গ্যালারি', 'Gallery'), ImagePlus],
                    ].map(([k, l, I]) => (
                        <button key={k} type="button" onClick={() => set('image', `rx_${k}_${Date.now()}.jpg`)} className={cx('grid h-28 place-items-center rounded-2xl border-2 border-dashed', form.image?.includes(k) ? 'border-brand-500 bg-brand-50' : 'border-line')}>
                            <div className="text-center text-sm">
                                <I className="mx-auto h-7 w-7 text-brand-700" />
                                {form.image?.includes(k) ? L('✓ ছবি নেওয়া হয়েছে', '✓ Photo taken') : l}
                            </div>
                        </button>
                    ))}
                </div>
                <Field label={L('ডাক্তারের নাম (ঐচ্ছিক)', "Doctor's name (optional)")}>
                    <Input value={form.doctorName} onChange={(e) => set('doctorName', e.target.value)} placeholder={L('যেমন Dr. Kamrul Islam', 'e.g. Dr. Kamrul Islam')} />
                </Field>
                <Field label={L('তারিখ', 'Date')}>
                    <Input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
                </Field>
                <Field label={L('নোট', 'Note')}>
                    <Input value={form.note} onChange={(e) => set('note', e.target.value)} placeholder={L('চেম্বার / হাসপাতাল', 'Chamber / hospital')} />
                </Field>
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{L('AI ছবি পড়ে ওষুধের লিস্ট বানাবে — সেভের পর "মিলিয়ে নিন" চেপে দেখে নিন; অস্পষ্ট লাইন আপনি বেছে দেবেন। তারপরই রিমাইন্ডার চালু হবে।', 'AI will read the photo and make the medicine list — after saving, tap "Check" to look it over; you choose any unclear line. Then reminders start.')}</p>
            </div>
        </PtFormDrawer>
    );
}

/**
 * Paper prescription photo → what AI read, line by line → reminders. Clear lines come ticked; an unclear line
 * ("১+?+১") is never guessed — the patient taps what the paper says (or asks the pharmacist). Nothing reminds until
 * "রিমাইন্ডার চালু করুন". Demo reader; real build: OCR → parser → master match → same confidence rule.
 */
const SHOW_PAT = (p) => (p ? bnDigits(p) : ''); // Bangla digits in Bangla mode (lang-aware)
function ReviewSheet({ upload, onClose }) {
    const st = useStore();
    const { medicines, pat_reviewUpload, L } = st;
    const navigate = useNavigate();
    const { doseList } = usePatient();
    const [started, setStarted] = useState(0); // reminders on → show the next medicine here (no hunting for it)
    const find = (brand, i) => medicines.find((m) => m.brand === brand) || medicines[i] || medicines[0];
    const [lines, setLines] = useState(() => [
        { key: 1, med: find('Napa 500', 0), read: 'Tab. Napa 500 — 1+0+1 — PC — 5 days', pattern: '1+0+1', timing: 'খাবারের পরে', days: 5, conf: 96, on: true },
        { key: 2, med: find('Seclo 20', 1), read: 'Cap. Seclo 20 — 1+0+0 — AC — 14 days', pattern: '1+0+0', timing: 'খাবারের আগে', days: 14, conf: 93, on: true },
        { key: 3, med: find('Fexo 120', 2), read: 'Tab. Fexo 120 — 1+?+1 — 7 days', pattern: null, unclear: '1+?+1', choices: ['1+0+1', '1+1+1'], timing: 'খাবারের পরে', days: 7, conf: 58, on: true },
    ]);
    const upd = (k, patch) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));
    const chosen = lines.filter((l) => l.on);
    const waiting = chosen.filter((l) => !l.pattern).length;
    const unit = (m) => m?.pack?.[m.pack.length - 1]?.unit || 'Tablet';
    const activate = () => {
        pat_reviewUpload(
            upload.id,
            chosen.map((l) => ({ medicineId: l.med?.id, name: l.med?.brand, dose: `1 ${unit(l.med)}`, pattern: l.pattern, timing: l.timing, days: l.days, read: l.read })),
        );
        setStarted(chosen.length);
    };
    if (started) {
        // the next dose of THIS person (today, else tomorrow's first) — from the same dose engine
        const now = new Date();
        const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const today = dosesFor(doseList, upload.patientId, now, st.pat_doseLog, st.pat_timePrefs).filter((d) => !d.log && d.time >= hm);
        const tmr = today[0] ? [] : dosesFor(doseList, upload.patientId, new Date(now.getTime() + 864e5), st.pat_doseLog, st.pat_timePrefs);
        const pick = today[0] ? today : tmr;
        // every medicine due at that same first time ("Fexo 120, Napa 500"), not only the first one
        const next = pick[0] ? { d: pick[0], when: today[0] ? '' : L('কাল ', 'Tomorrow '), names: pick.filter((x) => x.time === pick[0].time).map((x) => x.item.name || st.medicineById(x.item.medicineId)?.brand) } : null;
        return (
            <PtModal
                open
                onClose={onClose}
                title={L('রিমাইন্ডার চালু হয়েছে', 'Reminders are on')}
                footer={
                    <div className="grid w-full gap-2">
                        <Button size="lg" onClick={() => (st.pat_setMember?.(upload.patientId), onClose(), navigate('/patient'))}>
                            {L('হোমে দেখুন', 'See on home')}
                        </Button>
                        <Button variant="ghost" onClick={onClose}>
                            {L('ঠিক আছে', 'OK')}
                        </Button>
                    </div>
                }
            >
                <div className="space-y-3 text-center">
                    <div className="text-[17px] font-semibold">✓ {L(`${bnDigits(started)}টা ওষুধের রিমাইন্ডার চালু`, `Reminders on for ${started} medicines`)}</div>
                    {next && (
                        <div className="rounded-2xl bg-brand-50 p-3 ring-1 ring-brand-200">
                            <div className="text-xs text-brand-900">{L('পরের ওষুধ', 'Next medicine')}</div>
                            <div className="text-2xl font-bold text-brand-900">{next.when}{time12(next.d.time)}</div>
                            <div className="text-[15px]">{[...new Set(next.names)].join(', ')}</div>
                        </div>
                    )}
                    <p className="text-sm text-slate-600">{L('সময় হলে ফোনে মনে করাবো — “খেয়েছি” চাপলেই হবে।', "We'll remind you on the phone — just tap “Taken”.")}</p>
                </div>
            </PtModal>
        );
    }
    return (
        <PtModal
            open
            onClose={onClose}
            title={L('প্রেসক্রিপশন থেকে যা পড়া গেছে', 'What was read from the prescription')}
            subtitle={`${upload.doctorName} · ${fmtDate(upload.date)}`}
            footer={
                <Button size="lg" className="w-full" disabled={!chosen.length || waiting > 0} onClick={activate}>
                    {waiting ? L(`${bnDigits(waiting)}টা লাইনে ডোজ বেছে দিন`, `Choose the dose on ${bnDigits(waiting)} lines`) : L(`রিমাইন্ডার চালু করুন — ${bnDigits(chosen.length)}টা ওষুধ`, `Start reminders — ${bnDigits(chosen.length)} medicines`)}
                </Button>
            }
        >
            <div className="space-y-2">
                {lines.map((l) => (
                    <Card key={l.key} className={cx('p-3', !l.on && 'opacity-60', l.on && !l.pattern && 'border-amber-300 bg-amber-50/50')}>
                        <label className="flex items-start gap-2">
                            <input type="checkbox" className="mt-1 h-5 w-5 accent-brand-700" checked={l.on} onChange={(e) => upd(l.key, { on: e.target.checked })} />
                            <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-1.5 font-medium">
                                    {l.med?.brand} <Badge tone={l.conf >= 90 ? 'green' : 'amber'}>{l.conf >= 90 ? L('পরিষ্কার পড়া গেছে', 'Read clearly') : L('অস্পষ্ট', 'Unclear')}</Badge>
                                </span>
                                <span className="block font-mono text-[11px] text-muted">{l.read}</span>
                                {l.pattern ? (
                                    <span className="mt-1 block text-sm">
                                        {SHOW_PAT(l.pattern)} · {l.timing} · {L(`${bnDigits(l.days)} দিন`, `${bnDigits(l.days)} days`)}
                                    </span>
                                ) : (
                                    <span className="mt-1 block text-sm text-amber-900">{L(`দুপুরের ডোজ পরিষ্কার পড়া যায়নি (${SHOW_PAT(l.unclear)}) — কাগজে যা লেখা সেটা বাছুন:`, `The noon dose couldn't be read clearly (${SHOW_PAT(l.unclear)}) — choose what the paper says:`)}</span>
                                )}
                            </span>
                        </label>
                        {l.choices && (
                            <div className="mt-2 flex flex-wrap gap-1.5 pl-7">
                                {l.choices.map((c) => (
                                    <button key={c} type="button" aria-pressed={l.pattern === c} onClick={() => upd(l.key, { pattern: c })} className={cx('min-h-11 rounded-full px-4 text-sm ring-1', l.pattern === c ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                        {SHOW_PAT(c)}
                                    </button>
                                ))}
                            </div>
                        )}
                    </Card>
                ))}
                <p className="text-xs text-muted">{L('ভুল মনে হলে টিক তুলে দিন বা ফার্মাসিস্টকে কাগজটা দেখান। ডোজ বা ওষুধ AI নিজে ঠিক করে না — কাগজে যা আছে তাই।', "If something looks wrong, untick it or show the paper to a pharmacist. AI doesn't decide the dose or medicine — only what's on the paper.")}</p>
            </div>
        </PtModal>
    );
}

export default function Prescriptions() {
    const st = useStore();
    const { doctors, networkPharmacies, grantRxAccess, pat_resolveAccess, pat_reviewUpload, notify, prescriptions } = st;
    const { members, rxList, memberName } = usePatient();
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const tab = params.get('tab') || 'list';
    const [who, setWho] = useState('all');
    const [scan, setScan] = useState(false);
    const [upload, setUpload] = useState(params.get('upload') === '1');
    const [review, setReview] = useState(null); // the paper Rx whose AI-read lines the patient is checking
    const openId = params.get('open');
    const openRx = openId && prescriptions.find((r) => r.id === openId);

    useEffect(() => {
        if (params.get('upload') === '1') setUpload(true);
    }, [params]);

    const closeParam = (k) => {
        const p = new URLSearchParams(params);
        p.delete(k);
        setParams(p, { replace: true });
    };

    const pending = st.pat_accessRequests.filter((r) => r.status === 'pending');
    const shown = rxList.filter((r) => who === 'all' || r.patientId === who);
    const uploads = st.pat_uploads.filter((u) => who === 'all' || u.patientId === who);

    return (
        <div>
            <SubNav
                items={[
                    { to: '/patient/rx', label: st.L('আমার প্রেসক্রিপশন', 'My prescriptions'), active: tab === 'list' },
                    { to: '/patient/rx?tab=access', label: st.L('দেখার অনুমতি', 'View permission'), active: tab === 'access', count: pending.length },
                ]}
            />

            {tab === 'list' && (
                <>
                    <Button className="mb-3 w-full" size="lg" onClick={() => setScan(true)}>
                        <Plus className="h-4 w-4" /> {st.L('প্রেসক্রিপশন যোগ করুন', 'Add a prescription')}
                    </Button>
                    {members.length > 1 && (
                        <ChipTabs
                            aria-label={st.L('কার প্রেসক্রিপশন', 'Whose prescription')}
                            value={who}
                            onChange={setWho}
                            items={[{ value: 'all', label: st.L('সবাই', 'Everyone') }, ...members.map((m) => ({ value: m.id, label: memberName(m.id) }))]}
                        />
                    )}

                    <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
                        {shown.map((rx) => {
                            const doc = doctors.find((d) => d.id === rx.doctorId);
                            return (
                                // Looks like a prescription slip: ruled pad header with ℞, doctor + date, then the code to show at any pharmacy.
                                <Card key={rx.id} className="lift overflow-hidden">
                                    <button className="block w-full text-left" onClick={() => setParams({ open: rx.id })} aria-label={st.L(`${rx.code} — বিস্তারিত দেখুন`, `${rx.code} — see details`)}>
                                        <div className="rx-paper relative flex items-start gap-3 px-3.5 pb-2.5 pt-3">
                                            <span aria-hidden="true" className="font-display -mt-1 text-[2.1rem] leading-none text-brand-700/70">℞</span>
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-[15px] font-semibold text-ink">{doc?.name || st.L('ডাক্তার', 'Doctor')}</div>
                                                <div className="truncate text-xs text-slate-600">
                                                    {fmtDate(rx.issuedAt)} · {st.L(`${bnDigits(rx.items.length)}টি ওষুধ`, `${bnDigits(rx.items.length)} medicines`)}
                                                </div>
                                            </div>
                                            <Badge tone="violet">{memberName(rx.patientId)}</Badge>
                                        </div>
                                        <div className="flex items-center gap-2 px-3.5 py-2.5">
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate font-medium">{rx.diagnosis || rx.complaint}</div>
                                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                                    <span className="rounded-md bg-slate-50 px-2 py-0.5 font-mono text-sm font-semibold tracking-wider ring-1 ring-line">{rx.code}</span>
                                                    <Badge tone={rx.status === 'dispensed' ? 'blue' : 'green'}>{statusBn[rx.status]}</Badge>
                                                </div>
                                            </div>
                                            <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
                                        </div>
                                    </button>
                                    <div className="px-3.5 pb-3.5">
                                        <Button variant="soft" className="w-full" onClick={() => navigate(`/patient/medicines?rx=${rx.id}`)}>
                                            <Search className="h-4 w-4" /> {st.L('ওষুধ কোথায় পাবো', 'Where to get medicines')}
                                        </Button>
                                    </div>
                                </Card>
                            );
                        })}

                        {uploads.length > 0 && <div className="lg:col-span-2"><SectionTitle>{st.L('আপলোড করা কাগজের প্রেসক্রিপশন', 'Uploaded paper prescriptions')}</SectionTitle></div>}
                        {uploads.map((u) => (
                            <Card key={u.id} className="flex items-center gap-3 p-3">
                                <div className="grid h-16 w-14 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400">
                                    <FileText className="h-6 w-6" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium">{u.doctorName}</div>
                                    <div className="truncate text-xs text-muted">{memberName(u.patientId)} · {fmtDate(u.date)} · {u.note || st.L('ছবি আপলোড', 'Photo upload')}</div>
                                    {u.review === 'verified' ? <Badge tone="green" className="mt-1">{st.L('মিলিয়ে নেওয়া হয়েছে', 'Checked')}</Badge> : <Badge tone="amber" className="mt-1">{st.L('AI পড়েছে — মিলিয়ে নিন', 'Read by AI — please check')}</Badge>}
                                </div>
                                {u.review !== 'verified' && (
                                    <Button variant="soft" className="shrink-0" onClick={() => setReview(u)}>{st.L('মিলিয়ে নিন', 'Check')}</Button>
                                )}
                                {u.review === 'verified' && u.items?.length > 0 && <Badge tone="blue" className="shrink-0">{st.L(`${bnDigits(u.items.length)}টা রিমাইন্ডার চালু`, `${bnDigits(u.items.length)} reminders on`)}</Badge>}
                            </Card>
                        ))}
                        {shown.length === 0 && uploads.length === 0 && (
                            <div className="lg:col-span-2">
                                <EmptyState icon={FileText} title={st.L('কোনো প্রেসক্রিপশন নেই', 'No prescriptions')} text={st.L('ডাক্তারের প্রেসক্রিপশন নিজে থেকে এখানে আসবে, অথবা কাগজের প্রেসক্রিপশনের ছবি দিন।', "Doctors' prescriptions come here by themselves, or add a photo of a paper prescription.")} actionLabel={st.L('কাগজের ছবি দিন', 'Add paper photo')} onAction={() => setUpload(true)} />
                            </div>
                        )}
                    </div>
                </>
            )}

            {tab === 'access' && (
                <div className="space-y-3">
                    <Card className="flex gap-3 bg-sky-50 p-3 text-sm text-sky-900">
                        <ShieldCheck className="h-5 w-5 shrink-0" />
                        <div>{st.L('আপনার অনুমতি ছাড়া কোনো ফার্মেসি প্রেসক্রিপশন দেখতে পারে না।', 'No pharmacy can see your prescription without your permission.')} <b>{st.L('একবারের অনুমতি', 'One-time permission')}</b> {st.L('= শুধু এবার, ১৫ মিনিটের জন্য।', '= only this time, for 15 minutes.')}</div>
                    </Card>
                    {pending.length === 0 && <EmptyState icon={ShieldCheck} tone="slate" title={st.L('নতুন কোনো অনুরোধ নেই', 'No new requests')} text={st.L('কোনো ফার্মেসি আপনার প্রেসক্রিপশন দেখতে চাইলে এখানে জানতে চাইবে।', 'If a pharmacy wants to see your prescription, it will ask here.')} />}
                    {pending.map((r) => {
                        const rx = prescriptions.find((x) => x.id === r.rxId);
                        const ph = networkPharmacies.find((p) => p.id === r.pharmacyId);
                        return (
                            <Card key={r.id} className="p-3">
                                <div className="flex items-start gap-3">
                                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700"><Store className="h-5 w-5" /></div>
                                    <div className="min-w-0 flex-1 text-sm">
                                        <div className="font-semibold">{ph?.name} <span className="font-normal text-muted">· {ph?.area}</span></div>
                                        <div>{st.L(`প্রেসক্রিপশন ${rx?.code} (${memberName(rx?.patientId)}) দেখতে চায়`, `Wants to see prescription ${rx?.code} (${memberName(rx?.patientId)})`)}</div>
                                        <div className="text-xs text-muted">{r.reason} · {fmtTime(r.at)}</div>
                                    </div>
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-2">
                                    <Button variant="outline" onClick={() => pat_resolveAccess(r.id, 'rejected')}>{st.L('না, দেব না', "No, don't allow")}</Button>
                                    <Button
                                        onClick={() => {
                                            grantRxAccess(r.rxId, r.pharmacyId, 'patient');
                                            pat_resolveAccess(r.id, 'allowed');
                                        }}
                                    >
                                        {st.L('একবার দেখতে দিন', 'Allow once')}
                                    </Button>
                                </div>
                            </Card>
                        );
                    })}
                    {st.pat_accessRequests.some((r) => r.status !== 'pending') && (
                        <>
                            <SectionTitle>{st.L('আগের সিদ্ধান্ত', 'Past decisions')}</SectionTitle>
                            {st.pat_accessRequests
                                .filter((r) => r.status !== 'pending')
                                .map((r) => (
                                    <div key={r.id} className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 text-sm ring-1 ring-line">
                                        <span className="min-w-0 truncate">{networkPharmacies.find((p) => p.id === r.pharmacyId)?.name} · {prescriptions.find((x) => x.id === r.rxId)?.code}</span>
                                        <Badge tone={r.status === 'allowed' ? 'green' : 'red'}>{r.status === 'allowed' ? st.L('একবার দেখতে দিয়েছেন', 'Allowed once') : st.L('দেননি', 'Not allowed')}</Badge>
                                    </div>
                                ))}
                        </>
                    )}
                    <Button variant="ghost" className="w-full" onClick={() => notify(st.L('রোগীর ফোনে OTP যাবে — ফার্মেসি OTP দিয়ে একবার দেখতে পারবে (ডেমো)', "An OTP goes to the patient's phone — with it the pharmacy can see it once (demo)"))}>
                        {st.L('ফোন + OTP কীভাবে কাজ করে?', 'How does phone + OTP work?')}
                    </Button>
                </div>
            )}

            <ScanRxSheet open={scan} onClose={() => setScan(false)} />
            <UploadSheet
                open={upload}
                onSaved={(u) => setReview(u)}
                onClose={() => {
                    setUpload(false);
                    if (params.get('upload')) closeParam('upload');
                }}
            />
            {openRx && <RxDetail rx={openRx} onClose={() => closeParam('open')} />}
            {review && <ReviewSheet upload={review} onClose={() => setReview(null)} />}
        </div>
    );
}
