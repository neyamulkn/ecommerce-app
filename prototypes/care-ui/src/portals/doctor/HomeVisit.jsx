// বাড়িতে রোগী দেখা — the rural provider at the patient's home. ONE simple page, one step at a time:
//   ১ কে রোগী → ২ কী সমস্যা (চাপুন / লিখুন) → ৩ মাপ + ছবি (যা মেপেছেন) → ৪ ছোট প্রশ্ন (বিপদচিহ্ন আগে) → ৫ AI যা বলছে
// The result shows ONE big button for the right path — নিজে সামলান (পরামর্শপত্র, OTC only) · অনলাইনে বড় ডাক্তার · হাসপাতাল —
// and the other two as small links (the provider decides). Same care engine as the pharmacy and the patient app.
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Phone, Siren, Stethoscope, FileText, Hospital, RotateCcw, X, HeartPulse, Sparkles } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { useStore } from '../../mock/store';
import { Button, Card, PageHeader } from '../../ui/kit';
import { cx, digits } from '../../lib/format';
import { COMPLAINTS, LEVEL, assess, detectComplaints, questionsFor, complaintLabel, SPECIALTY_BN } from '../../lib/careEngine';
import { rateReading, vitalsForCase, VLEVEL } from '../../lib/vitals';
import { rankHospitals } from '../../lib/aiSearch';
import { shrinkImage } from '../../lib/image';
import { CareChip, QuestionCard } from '../../ui/CareQuestion';
import VitalsInputs, { blankReading } from '../../ui/VitalsInputs';
import { WhoPicker } from '../pharmacy/Vitals';
import { D, useDoc } from './lib';
import { AiPanel } from './common';

const Step = ({ n, title, done, children }) => (
    <Card className={cx('p-4', done && 'opacity-90')}>
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <span className={cx('grid h-6 w-6 place-items-center rounded-full text-xs', done ? 'bg-emerald-600 text-white' : 'bg-brand-700 text-white')}>{done ? '✓' : digits(n)}</span>
            {title}
        </div>
        {children}
    </Card>
);

export default function HomeVisit() {
    const st = useStore();
    const { me, upsertCase } = useDoc();
    const navigate = useNavigate();
    const { L } = st;
    const [who, setWho] = useState(null);
    const [picked, setPicked] = useState([]);
    const [text, setText] = useState('');
    const [reading, setReading] = useState(blankReading);
    const [photos, setPhotos] = useState([]);
    const [measured, setMeasured] = useState(false); // step 3 confirmed
    const [a, setA] = useState({});
    const [qi, setQi] = useState(0);
    const [caseId, setCaseId] = useState(null);
    const fileRef = useRef(null);

    const patientId = who?.patientId || null;
    const p = patientId ? st.patients.find((x) => x.id === patientId) : who?.newPatient || null;
    const keys = useMemo(() => [...new Set([...picked, ...detectComplaints(text)])], [picked, text]);
    // A thermometer reading answers the temperature question — don't ask it again.
    const pre = reading.temp.v ? { temp: reading.temp.v } : {};
    const answers = { ...pre, ...a };
    const qs = p && keys.length && measured ? questionsFor(keys, p, answers, { skip: Object.keys(pre) }) : [];
    const cur = qi < qs.length ? qs[qi] : null;
    const res = p && keys.length ? assess({ mode: 'provider', p, complaints: keys, text, a: answers }) : null;
    // Readings can raise the level (BP 185/112 = red even if every answer was "না").
    const vl = rateReading(reading).level;
    const urgency = !res ? null : vl >= 3 || res.urgency === 'red' ? 'red' : vl >= 2 || res.urgency === 'yellow' ? 'yellow' : res.urgency;
    const reasons = !res ? [] : [...(vl >= 2 ? rateReading(reading).notes : []), ...res.reasons.filter((x) => x !== 'কোনো বিপদচিহ্ন পাওয়া যায়নি' || vl < 2)];
    const doneQs = measured && keys.length > 0 && (urgency === 'red' || !cur);
    const lv = urgency && LEVEL[urgency];
    const spec = res?.specialty;
    const hospitals = rankHospitals(st, { area: me?.chambers?.[0]?.address?.includes('Rangpur') ? 'Rangpur' : 'Mirpur' }).slice(0, 3);

    const reset = () => {
        setWho(null);
        setPicked([]);
        setText('');
        setReading(blankReading());
        setPhotos([]);
        setMeasured(false);
        setA({});
        setQi(0);
        setCaseId(null);
    };

    /** Save once, then go. */
    const saveCase = () => {
        if (caseId) return caseId;
        let pid = patientId;
        if (!pid && who?.newPatient) pid = st.pcAddPatient({ ...who.newPatient, sex: '', walkIn: true });
        const id = upsertCase(
            {
                patientId: pid, openedBy: me.id, status: urgency === 'red' ? 'referral' : 'open', urgency, via: 'home_visit',
                complaint: text.trim() || complaintLabel(keys), complaints: keys, answers, reasons, specialty: spec?.key,
                vitals: vitalsForCase(reading), photos: photos.map((x, i) => ({ name: `বাড়িতে-${i + 1}.jpg`, src: x, kind: 'home' })), attachments: photos.map((_, i) => `বাড়িতে-${i + 1}.jpg`),
                // When readings raised the level, say so (the rule summary alone would show the lower level).
                aiSummary: `${res.summary}${urgency !== res.urgency ? ` · মাপের কারণে স্তর বাড়ানো: ${LEVEL[urgency].emoji} ${LEVEL[urgency].bn}` : ''}`, notes: '',
            },
            `বাড়িতে রোগী দেখা — ${me.name}`,
        );
        setCaseId(id);
        return id;
    };
    const go = (path) => {
        const id = saveCase();
        navigate(path(id));
    };
    const SELF = { label: L('নিজে সামলান — পরামর্শপত্র', 'Handle yourself — advice slip'), icon: FileText, run: () => go((id) => `${D}/rx/new?patient=${patientId || ''}&case=${id}`) };
    const ONLINE = { label: L(`অনলাইনে বড় ডাক্তার${spec ? ` (${SPECIALTY_BN[spec.key] || spec.bn})` : ''}`, `Senior doctor online${spec ? ` (${SPECIALTY_BN[spec.key] || spec.bn})` : ''}`), icon: Stethoscope, run: () => go((id) => `${D}/specialists?case=${id}`) };
    const HOSP = { label: L('হাসপাতালে পাঠান', 'Send to hospital'), icon: Hospital, run: () => { saveCase(); st.notify(L('কেস সেভ — রোগীকে নিচের হাসপাতালে পাঠান', 'Case saved — send the patient to a hospital below')); } };
    const main = urgency === 'red' ? HOSP : urgency === 'yellow' ? ONLINE : SELF;
    const others = [SELF, ONLINE, HOSP].filter((x) => x !== main);

    const addPhoto = async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        const src = await shrinkImage(f);
        if (src) setPhotos((x) => [...x, src]);
    };

    return (
        <div className="mx-auto max-w-2xl space-y-3">
            <PageHeader title="বাড়িতে রোগী দেখা" en="Home visit" subtitle={L('ধাপে ধাপে — শেষে AI বলবে নিজে সামলাবেন, অনলাইনে বড় ডাক্তার, নাকি হাসপাতাল', 'Step by step — at the end AI says: handle yourself, senior doctor online, or hospital')} actions={who ? <Button variant="ghost" onClick={reset}><RotateCcw className="h-4 w-4" /> {L('নতুন রোগী', 'New patient')}</Button> : null} />
            {/* the rural provider writes a পরামর্শপত্র or refers — never a prescription; `active` follows this visit */}
            <HowItWorks
                id="doctor-visit"
                active={doneQs ? 2 : measured ? 1 : 0}
                steps={[
                    { icon: HeartPulse, t: L('সমস্যা ও মাপ', 'Problem & readings') },
                    { icon: Sparkles, t: L('AI পথ দেখায়', 'AI shows the way'), sub: L('নিজে / অনলাইন MBBS / হাসপাতাল', 'Self / online MBBS / hospital') },
                    { icon: FileText, t: L('পরামর্শপত্র / রেফার', 'Advice slip / refer') },
                ]}
                note={L('পরামর্শপত্রে শুধু সাধারণ (OTC) ওষুধ · এর বেশি লাগলে অনলাইনে MBBS বা হাসপাতাল', 'Advice slip: OTC medicines only · for more, online MBBS or hospital')}
            />

            <Step n={1} title={L('কে রোগী', 'Who is the patient')} done={!!who}>
                {who ? <div className="text-[15px]"><b>{p?.name}</b>{p?.age ? <span className="text-sm text-muted"> · {L(`${digits(p.age)} বছর`, `${digits(p.age)} yrs`)}{p.chronic?.length ? ` · ${p.chronic.join(', ')}` : ''}</span> : null}</div> : <WhoPicker onPick={setWho} noWalkIn />}
            </Step>

            {who && (
                <Step n={2} title={L('কী সমস্যা', 'What is the problem')} done={keys.length > 0 && measured}>
                    <div className="flex flex-wrap gap-1.5">
                        {COMPLAINTS.map((c) => <CareChip key={c.key} on={keys.includes(c.key)} tone={c.key === 'chest' ? 'red' : undefined} onClick={() => setPicked((x) => (x.includes(c.key) ? x.filter((y) => y !== c.key) : [...x, c.key]))} className="min-h-10 px-3 text-sm font-medium">{c.label}</CareChip>)}
                    </div>
                    <input value={text} onChange={(e) => setText(e.target.value)} placeholder={L('নিজের ভাষায় — যেমন: ৩ দিন জ্বর, গায়ে লাল দাগ', 'In your own words — e.g. fever 3 days, red rash')} aria-label={L('সমস্যা লিখুন', 'Write the problem')} className="mt-2 h-12 w-full rounded-xl border border-line px-3 text-[15px]" />
                </Step>
            )}

            {who && keys.length > 0 && (
                <Step n={3} title={L('মাপ আর ছবি — যা মেপেছেন শুধু তা', 'Readings and photos — only what you measured')} done={measured}>
                    <VitalsInputs value={reading} onChange={setReading} />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={addPhoto} />
                        <Button variant="outline" onClick={() => fileRef.current?.click()}><Camera className="h-4 w-4" /> {L('ছবি', 'Photo')}</Button>
                        {photos.map((src, i) => (
                            <span key={i} className="relative">
                                <img src={src} alt={L(`ছবি ${i + 1}`, `Photo ${i + 1}`)} className="h-12 w-12 rounded-lg object-cover" />
                                <button type="button" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))} aria-label={L('ছবি সরান', 'Remove photo')} className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-white ring-1 ring-line"><X className="h-3 w-3" /></button>
                            </span>
                        ))}
                    </div>
                    {!measured && <Button className="mt-3 w-full" size="lg" onClick={() => setMeasured(true)}>{vl ? L(`পরের ধাপ (মাপ: ${VLEVEL[vl].label})`, `Next step (readings: ${VLEVEL[vl].label})`) : L('পরের ধাপ', 'Next step')}</Button>}
                </Step>
            )}

            {measured && keys.length > 0 && !doneQs && cur && (
                <Step n={4} title={L(`ছোট প্রশ্ন ${digits(qi + 1)}/${digits(qs.length)}`, `Quick question ${digits(qi + 1)}/${digits(qs.length)}`)}>
                    <QuestionCard key={cur.key} mode="provider" q={cur} value={answers[cur.key]} onAnswer={(k, v) => { setA((x) => ({ ...x, [k]: v })); setTimeout(() => setQi((i) => i + 1), 120); }} onSkip={() => setQi((i) => i + 1)} onBack={qi > 0 ? () => setQi((i) => i - 1) : null} />
                </Step>
            )}

            {doneQs && lv && (
                <Card className="overflow-hidden">
                    <div className={cx('px-4 py-3 text-white', urgency === 'red' ? 'bg-rose-600' : urgency === 'yellow' ? 'bg-orange-500' : 'bg-emerald-600')}>
                        <div className="text-xs opacity-90">{L('AI যা বলছে', 'AI says')} · {p?.name}</div>
                        <div className="text-lg font-semibold">{lv.emoji} {urgency === 'red' ? L('জরুরি — হাসপাতাল', 'Urgent — hospital') : urgency === 'yellow' ? L('বড় ডাক্তার দেখানো দরকার', 'Needs a senior doctor') : L('নিজে সামলাতে পারেন', 'You can handle it')}</div>
                    </div>
                    <div className="space-y-3 p-4 text-sm">
                        <p className="text-slate-700">{L('কারণ', 'Reasons')}: {reasons.join('; ')}</p>
                        {urgency === 'red' && (
                            <div className="grid grid-cols-2 gap-2">
                                <a href="tel:999" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-rose-600 font-semibold text-white"><Siren className="h-5 w-5" /> {L('৯৯৯', '999')}</a>
                                <a href="#/community/find?tab=ambulance" className="flex h-12 items-center justify-center gap-2 rounded-xl font-semibold text-rose-700 ring-1 ring-rose-300">{L('অ্যাম্বুলেন্স', 'Ambulance')}</a>
                            </div>
                        )}
                        <Button size="lg" className="w-full" variant={urgency === 'red' ? 'danger' : 'primary'} onClick={main.run}><main.icon className="h-5 w-5" /> {main.label}</Button>
                        {urgency === 'red' && (
                            <ul className="space-y-1.5">
                                {hospitals.map(({ h }) => (
                                    <li key={h.id}><a href={`tel:${h.phone}`} className="flex min-h-11 items-center gap-2 rounded-xl px-3 ring-1 ring-line"><Hospital className="h-4 w-4 text-rose-600" /><span className="flex-1">{h.nameBn || h.name}<span className="block text-xs text-muted">{h.areaBn || h.area}</span></span><Phone className="h-4 w-4" /></a></li>
                                ))}
                            </ul>
                        )}
                        <div className="flex flex-wrap gap-3 text-sm">
                            {others.map((o) => <button key={o.label} type="button" onClick={o.run} className="min-h-11 text-brand-700 underline">{o.label}</button>)}
                        </div>
                        {urgency !== 'red' && <AiPanel compact input={{ complaint: text || complaintLabel(keys), history: '', vitals: Object.fromEntries(Object.entries(vitalsForCase(reading)).map(([k, v]) => [k, String(v).replace(/[^\d./]/g, '')])), patient: p }} />}
                        <p className="text-[11px] text-muted">{L('পরামর্শপত্রে শুধু সাধারণ (OTC) ওষুধ দেওয়া যায়; প্রেসক্রিপশনের ওষুধ লাগলে অনলাইনে MBBS ডাক্তার। সিদ্ধান্ত আপনার — AI শুধু সাহায্য করে।', 'An advice slip can only have OTC medicines; for prescription medicines, an online MBBS doctor. The decision is yours — AI only helps.')}</p>
                    </div>
                </Card>
            )}
        </div>
    );
}
