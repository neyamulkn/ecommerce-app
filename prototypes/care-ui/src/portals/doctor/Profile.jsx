import { useState } from 'react';
import { BadgeCheck, Upload, Star, Video, Pencil, EyeOff, ShieldCheck, Clock } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, FormDrawer, Input, PageHeader, SectionTitle, StatusBadge } from '../../ui/kit';
import { cx, digits, taka } from '../../lib/format';
import { useDoc, TYPE_LABEL } from './lib';
import { useStore } from '../../mock/store';
import { CheckGroup } from './common';
import { SmsWalletCard } from '../../ui/SmsWallet';

import DeptPicker from '../../ui/DeptPicker';
import { specsOf, alsoLine, SPECIALTY_BN, specialtyName } from '../../lib/careEngine';
import ProfileParts from './ProfileParts';
import { currentJobs, jobLine, treatsOf } from '../../lib/doctorProfile';
import CareerTimeline from '../../ui/CareerTimeline';
import { DoctorProfileStudioCard } from './DoctorProfileStudio';
import { careerTimeline } from '../../lib/doctorProfile';

/** The doctor's own public page (/d/:id) — one link for Facebook, WhatsApp and the chamber board; patients book from it. */
function PublicLink({ me, notify }) {
    const { L } = useStore();
    const url = `${window.location.origin}${window.location.pathname}#/d/${me.id}`;
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            notify(L('লিংক কপি হয়েছে — Facebook বা WhatsApp-এ পেস্ট করুন', 'Link copied — paste it on Facebook or WhatsApp'), 'success');
        } catch {
            notify(url, 'info');
        }
    };
    return (
        <Card className="rx-paper flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
                <div className="font-semibold text-brand-900">{L('আপনার প্রোফাইলের লিংক', 'Your profile link')}</div>
                <div className="mt-0.5 text-sm text-slate-700">{L('রোগীরা এই লিংক খুলে চেম্বার, সময়, ফি দেখে সিরিয়াল নিতে পারবেন — Facebook পেজ বা চেম্বারের বোর্ডে দিন।', 'Patients open this link to see chambers, hours and fees and book a serial — put it on your Facebook page or chamber board.')}</div>
            </div>
            <a href={`#/d/${me.id}`} target="_blank" rel="noreferrer" className="press inline-flex h-11 items-center rounded-xl bg-white px-4 text-sm font-medium text-brand-800 ring-1 ring-brand-200">{L('দেখুন', 'View')}</a>
            <Button onClick={copy}>{L('লিংক কপি করুন', 'Copy link')}</Button>
        </Card>
    );
}

export default function Profile() {
    const { me, isProvider, doc_updateDoctor, notify, adm_verifyRules, L } = useDoc();
    const [edit, setEdit] = useState(false);
    const fromMe = () => ({ name: me.name, degrees: me.degrees, bmdc: me.bmdc || '', experience: me.experience, specialty: me.specialty, specialties: specsOf(me), languages: me.languages, about: me.about || '' });
    const [f, setF] = useState(fromMe);
    const docs = me.documents || [
        { name: isProvider ? 'LMAF certificate' : 'BMDC registration certificate', status: 'verified' },
        { name: 'NID', status: 'verified' },
        ...(isProvider ? [] : [{ name: 'Postgraduate degree (FCPS/DCH)', status: me.type === 'specialist' || /FCPS/.test(me.degrees) ? 'verified' : 'pending' }]),
    ];
    const steps = [
        { label: L('ফোন ও NID', 'Phone & NID'), done: true },
        { label: isProvider ? L('পল্লী চিকিৎসকের সনদ', 'Village doctor certificate') : L('BMDC যাচাই', 'BMDC verification'), done: !!me.verified },
        { label: L('ডিগ্রি / বিশেষজ্ঞতা', 'Degree / specialty'), done: docs.every((d) => d.status === 'verified') },
        { label: L('রোগীরা প্রোফাইল দেখতে পান', 'Patients can see the profile'), done: !isProvider && !!me.verified },
    ];

    return (
        <div className="space-y-4">
            <PageHeader
                title="প্রোফাইল ও যাচাই"
                en="Profile & Verification"
                actions={
                    <Button variant="outline" onClick={() => (setF(fromMe()), setEdit(true))}>
                        <Pencil className="h-4 w-4" /> {L('বদলান', 'Edit')}
                    </Button>
                }
            />
            {!isProvider && me.verified && <PublicLink me={me} notify={notify} />}
            {/* who sees what (patients, pharmacies, other doctors) + services — same studio as every portal */}
            <DoctorProfileStudioCard />
            {/* the rest of the profile, one part at a time (education, job, expertise …) — first on this page */}
            {!isProvider && <ProfileParts onAbout={() => (setF(fromMe()), setEdit(true))} />}
            {/* কর্মজীবন — year by year, the same picture patients see on the public page */}
            {!isProvider && careerTimeline(me).length > 0 && (
                <Card className="p-4">
                    <SectionTitle>{L('কর্মজীবন', 'Career')}</SectionTitle>
                    <CareerTimeline doctor={me} />
                    <p className="mt-3 text-xs text-muted">{L('শিক্ষা বা কর্মস্থল বদলাতে ওপরের “পুরো প্রোফাইল” থেকে খুলুন।', 'To change education or workplaces, open “Full profile” above.')}</p>
                </Card>
            )}
            {/* the doctor's SMS (own chamber news, Rx code, follow-ups) — plan's SMS + bought packs */}
            <div id="sms">
                <SmsWalletCard payer={`doc:${me.id}`} />
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
                <div className="space-y-4">
                    <Card className="p-4">
                        <SectionTitle>{L('আমার তথ্য', 'My details')}</SectionTitle>
                        <dl className="grid grid-cols-[110px_1fr] gap-y-2 text-sm">
                            <dt className="text-muted">{L('ধরন', 'Type')}</dt>
                            <dd>
                                <Badge tone={TYPE_LABEL[me.type].tone}>{L(TYPE_LABEL[me.type].bn, TYPE_LABEL[me.type].en)}</Badge>
                            </dd>
                            <dt className="text-muted">{L('ডিগ্রি', 'Degree')}</dt>
                            <dd>{me.degrees}</dd>
                            <dt className="text-muted">BMDC</dt>
                            <dd>{me.bmdc ? <span className="inline-flex items-center gap-1">{me.bmdc} <BadgeCheck className="h-4 w-4 text-emerald-600" /></span> : <span className="text-muted">{L('প্রযোজ্য নয় (নিবন্ধিত চিকিৎসক নন)', 'Not applicable (not a registered physician)')}</span>}</dd>
                            <dt className="text-muted">{L('বিভাগ', 'Department')}</dt>
                            <dd>{specialtyName(me.specialty)} {L('(প্রধান)', '(main)')}{alsoLine(me) ? ` · ${alsoLine(me)}` : ''}</dd>
                            <dt className="text-muted">{L('অভিজ্ঞতা', 'Experience')}</dt>
                            <dd>{digits(me.experience)} {L('বছর', 'years')}</dd>
                            <dt className="text-muted">{L('ভাষা', 'Languages')}</dt>
                            <dd>{me.languages.join(', ')}</dd>
                            <dt className="text-muted">{L('যা করতে পারেন', 'Can do')}</dt>
                            <dd>{isProvider ? L('পরামর্শপত্র, বড় ডাক্তার দেখানো, রোগীর তথ্য ও vitals — প্রেসক্রিপশন ✕', 'Advice slip, refer to senior doctor, patient info and vitals — prescription ✕') : me.type === 'specialist' ? L('প্রেসক্রিপশন ✓ · আসা কেস ✓ · দ্বিতীয় মতামত ✓', 'Prescription ✓ · incoming cases ✓ · second opinion ✓') : L('প্রেসক্রিপশন ✓ · বিশেষজ্ঞকে জিজ্ঞাসা ✓ · ডাক্তার লিস্টে ✓', 'Prescription ✓ · ask a specialist ✓ · in doctor list ✓')}</dd>
                        </dl>
                    </Card>
                    <Card className="p-4">
                        <SectionTitle>{L('যাচাই', 'Verification')}</SectionTitle>
                        <ol className="space-y-2">
                            {steps.map((s, i) => (
                                <li key={i} className="flex items-center gap-2 text-sm">
                                    <span className={cx('grid h-6 w-6 place-items-center rounded-full text-xs', s.done ? 'bg-emerald-500 text-white' : 'bg-slate-200')}>{s.done ? '✓' : digits(i + 1)}</span>
                                    {s.label}
                                </li>
                            ))}
                        </ol>
                        <div className="mt-3 space-y-2">
                            {docs.map((d) => (
                                <div key={d.name} className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-line p-2.5 text-sm">
                                    <span className="min-w-0 truncate">{d.name}</span>
                                    <StatusBadge status={d.status} />
                                </div>
                            ))}
                            <Button
                                variant="outline"
                                className="w-full"
                                onClick={() => {
                                    doc_updateDoctor(me.id, { documents: [...docs, { name: `Document ${docs.length + 1}.pdf`, status: 'pending' }] }, L('ডকুমেন্ট আপলোড — Admin যাচাই করবে', 'Document uploaded — Admin will verify'));
                                }}
                            >
                                <Upload className="h-4 w-4" /> {L('ডকুমেন্ট আপলোড', 'Upload document')}
                            </Button>
                        </div>
                    </Card>
                </div>

                <div>
                    <div className="mb-2 text-sm font-semibold">{L('রোগী আপনার প্রোফাইল যেমন দেখবেন', 'How patients see your profile')}</div>
                    {isProvider ? (
                        <Card>
                            <EmptyState icon={EyeOff} tone="slate" title={L('ডাক্তার লিস্টে দেখায় না', 'Not shown in the doctor list')} text={L('পল্লী চিকিৎসকের প্রোফাইল রোগীর সার্চে আসে না। আপনার চেম্বারের রোগীরা সরাসরি আসবেন; জটিল কেস বড় ডাক্তারের কাছে পাঠান।', 'A village doctor profile does not appear in patient search. Your chamber patients come directly; send complex cases to a senior doctor.')} />
                        </Card>
                    ) : (
                        <Card className="overflow-hidden">
                            <div className="bg-gradient-to-br from-brand-700 to-brand-900 p-4 text-white">
                                <div className="flex items-center gap-3">
                                    {me.photo ? <img src={me.photo} alt="" className="h-14 w-14 rounded-full object-cover ring-2 ring-white/40" /> : <span className="grid h-14 w-14 place-items-center rounded-full bg-white/15 text-xl font-bold">{me.name.split(' ')[1]?.[0] || me.name[0]}</span>}
                                    <div>
                                        <div className="text-lg font-semibold">{me.name}</div>
                                        <div className="text-sm opacity-90">{me.degrees}</div>
                                        <div className="mt-1 flex gap-1.5 text-xs">
                                            <span className="rounded-full bg-white/15 px-2 py-0.5">{L('BMDC যাচাই করা ✓', 'BMDC verified ✓')}</span>
                                            <span className="rounded-full bg-white/15 px-2 py-0.5">
                                                <Star className="inline h-3 w-3" /> {digits(me.rating)} ({digits(me.reviews)})
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="space-y-3 p-4 text-sm">
                                <div>
                                    {specialtyName(me.specialty)}{alsoLine(me) ? ` · ${alsoLine(me)}` : ''} · {digits(me.experience)} {L('বছর', 'years')} · {me.languages.join(', ')}
                                </div>
                                {currentJobs(me).map((j, i) => <div key={i} className="text-slate-700">{L('বর্তমানে', 'Currently')}: {jobLine(j)}</div>)}
                                {me.about && <p className="text-slate-600">{me.about}</p>}
                                <div className="flex flex-wrap gap-1.5">
                                    {treatsOf(me).slice(0, 6).map((t) => <span key={t} className="rounded-lg bg-slate-50 px-2 py-1 text-xs ring-1 ring-line">{t}</span>)}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        ['video', L('ভিডিও কল', 'Video call'), me.fees.video],
                                        ['fu', L('ফলো-আপ', 'Follow-up'), me.fees.followup],
                                        ['review', L('কেস দেখা', 'Case review'), me.fees.review],
                                        ['chamber', L('চেম্বার', 'Chamber'), me.fees.chamber],
                                    ].map(([k, l, v]) => (
                                        <div key={k} className="rounded-xl bg-slate-50 p-2">
                                            <div className="text-xs text-muted">{l}</div>
                                            <div className="font-semibold">{me.fees.freeConsult && k === 'video' ? L('ফ্রি', 'Free') : taka(v)}</div>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex items-center gap-2">
                                    <Clock className="h-4 w-4" /> {me.availableNow ? <Badge tone="green">{L('এখন রোগী দেখছেন', 'Seeing patients now')}</Badge> : <span>{L('পরের সময়', 'Next')}: {me.nextAvailable || L('সময়সূচি দেখুন', 'See schedule')}</span>}
                                </div>
                                {me.chambers.map((c) => (
                                    <div key={c.id} className="text-xs text-muted">
                                        📍 {c.name} — {c.address} · {c.days} {c.time}
                                    </div>
                                ))}
                                <Button className="w-full" onClick={() => notify(L('নমুনা — রোগীর অ্যাপে এখান থেকে সিরিয়াল নেওয়া যাবে', 'Sample — in the patient app, booking starts here'))}>
                                    <Video className="h-4 w-4" /> {L('সিরিয়াল নিন', 'Book serial')}
                                </Button>
                                <p className="text-xs text-muted">{L('শুধু তথ্য দিয়ে খোঁজা যায় — “সেরা ডাক্তার #১” ধরনের র‍্যাংকিং নেই।', 'Search is by facts only — no “best doctor #1” style ranking.')}</p>
                            </div>
                        </Card>
                    )}
                </div>
            </div>

            <FormDrawer
                open={edit}
                onClose={() => setEdit(false)}
                title={L('প্রোফাইল বদলান', 'Edit profile')}
                dirty={f.name !== me.name || f.degrees !== me.degrees || f.bmdc !== (me.bmdc || '') || String(f.experience) !== String(me.experience) || f.about !== (me.about || '')}
                saveText={
                    <>
                        <ShieldCheck className="h-4 w-4" /> {L('সেভ', 'Save')}
                    </>
                }
                onSave={() => {
                    const credentialChanged = f.bmdc !== (me.bmdc || '') || f.degrees !== me.degrees || f.specialty !== me.specialty; // the main department = the specialist title → checked again
                    doc_updateDoctor(me.id, { ...f, bmdc: f.bmdc || null, experience: Number(f.experience) || 0, ...(credentialChanged ? { _credential: true } : {}) }, credentialChanged && adm_verifyRules?.doctorDegreeCheck ? L('ডিগ্রি / BMDC / প্রধান বিভাগ বদলেছে — আবার যাচাই হবে', 'Degree / BMDC / main department changed — will be verified again') : L('প্রোফাইল সেভ হয়েছে', 'Profile saved'));
                }}
            >
                <div className="space-y-3">
                    <Field label={L('নাম', 'Name')}>
                        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                    </Field>
                    <Field label={L('ডিগ্রি', 'Degree')}>
                        <Input value={f.degrees} onChange={(e) => setF({ ...f, degrees: e.target.value })} />
                    </Field>
                    {!isProvider && (
                        <Field label={L('BMDC নম্বর', 'BMDC number')}>
                            <Input value={f.bmdc} onChange={(e) => setF({ ...f, bmdc: e.target.value })} />
                        </Field>
                    )}
                    <Field label={L('অভিজ্ঞতা (বছর)', 'Experience (years)')}>
                        <Input inputMode="numeric" value={f.experience} onChange={(e) => setF({ ...f, experience: e.target.value.replace(/\D/g, '') })} />
                    </Field>
                    <div>
                        <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('বিভাগ', 'Department')}</span>
                        <DeptPicker value={f.specialties} onChange={(v) => setF({ ...f, specialties: v, specialty: v[0] || f.specialty })} />
                    </div>
                    <div>
                        <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('ভাষা', 'Languages')}</span>
                        <CheckGroup options={['বাংলা', 'English', 'Hindi']} value={f.languages} onChange={(v) => setF({ ...f, languages: v.length ? v : f.languages })} />
                    </div>
                    <Field label={L('নিজের সম্পর্কে', 'About me')}>
                        <textarea className="min-h-20 w-full rounded-xl border border-line bg-white p-3 text-[15px] outline-none focus:border-brand-500" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} />
                    </Field>
                </div>
            </FormDrawer>
        </div>
    );
}
