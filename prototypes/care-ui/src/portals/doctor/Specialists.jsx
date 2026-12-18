// Specialist Network — Ask Specialist (Book Slot · Specialist Request · Find for me), Incoming Cases, Second opinion & Referral.
// No bidding: responses always carry the doctor's PUBLISHED fee. Payment secured before booking.

import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Network, Send, CalendarClock, Sparkles, Siren, Building2, Star, Clock, CheckCircle2, Inbox, FileText, Video, ClipboardList, X, Stethoscope, Banknote } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { ActionMenu, Badge, Button, Card, ChipTabs, EmptyState, Field, FormDrawer, FormPopover, Input, Modal, PageHeader, Segmented, Select, SectionTitle, StatusBadge, confirmAsk } from '../../ui/kit';
import { cx, digits, fmtDate, fmtTime, taka } from '../../lib/format';
import { D, useDoc, ageSex, aiAnalysis } from './lib';
import { CasePackage, CheckGroup, PatientPicker } from './common';
import { bookingFeeFor, bookingTerms, partnerFee } from '../../mock/slices/doctor';
import FeeBreakdown, { bookingFeeLine } from '../../ui/FeeBreakdown';
import { providerAdvice, MODES } from '../../lib/careEngine';

const REQ_MAP = { open: { bn: 'অপেক্ষায়', en: 'Waiting', tone: 'amber' }, responded: { bn: 'উত্তর এসেছে', en: 'Replied', tone: 'blue' }, booked: { bn: 'বুক হয়েছে', en: 'Booked', tone: 'green' }, cancelled: { bn: 'বাতিল', en: 'Cancelled', tone: 'slate' } };
const REF_TYPE = { hospital: 'হাসপাতাল', emergency: 'জরুরি', second_opinion: 'দ্বিতীয় মতামত' };
const REF_TYPE_EN = { hospital: 'Hospital', emergency: 'Emergency', second_opinion: 'Second opinion' };
// Saved / parsed option values stay Bangla; only the shown label switches.
const OPT_EN = { '৩০ মিনিট': '30 min', '১ ঘণ্টা': '1 hour', '২ ঘণ্টা': '2 hours', আজ: 'Today', আগামীকাল: 'Tomorrow', এখনই: 'Now', '২০ মিনিট': '20 min', 'রাত ৯:৩০': '9:30 PM', বাংলা: 'Bangla' };

const SPECIALTIES = ['Pediatrics', 'Medicine', 'Gynecology', 'Cardiology', 'Dermatology', 'General Physician'];
const HOSPITALS = [
    'Rangpur Medical College Hospital (RpMCH) — Emergency',
    'Dhaka Shishu (Children) Hospital, Sher-e-Bangla Nagar',
    'Dhaka Medical College Hospital — Emergency',
    'Upazila Health Complex, Mithapukur',
    'National Institute of Cardiovascular Diseases (NICVD)',
];

export default function Specialists() {
    const { isSpecialist, L } = useDoc();
    const [sp] = useSearchParams();
    // ?tab=referral (from the AI panel when it finds a red flag) opens the referral tab directly.
    const [tab, setTab] = useState(sp.get('tab') === 'referral' ? 'referral' : isSpecialist ? 'incoming' : 'ask');
    const tabs = [
        ...(isSpecialist ? [{ value: 'incoming', label: L('আসা কেস', 'Incoming cases') }] : [{ value: 'ask', label: L('বিশেষজ্ঞকে জিজ্ঞেস করুন', 'Ask a specialist') }, { value: 'mine', label: L('আমার পাঠানো', 'Sent by me') }]),
        { value: 'referral', label: L('রেফার ও দ্বিতীয় মতামত', 'Referral & second opinion') },
    ];
    return (
        <div>
            <PageHeader
                title={isSpecialist ? 'আসা কেস' : 'বিশেষজ্ঞ ডাক্তার'}
                en="Specialist network"
                subtitle={isSpecialist ? L('আপনার বিষয়ের কেস — দেখে সাড়া দিন', 'Cases in your specialty — review and respond') : L('রোগীর কেস পাঠান — সময় বুক, অনুরোধ, অথবা “আমার জন্য খুঁজুন”', 'Send a patient\'s case — book a slot, send a request, or “Find for me”')}
            />
            {isSpecialist ? (
                <HowItWorks
                    id="doctor-specialists"
                    steps={[
                        { icon: FileText, t: L('কেস আসে', 'A case arrives') },
                        { icon: Stethoscope, t: L('আপনি সাড়া দিন', 'You respond') },
                        { icon: Banknote, t: L('টাকা দিলে বুক', 'Booked once paid') },
                    ]}
                    note={L('সাড়া দেওয়া মানেই বুকিং নয় · ফি আপনার ঠিক করা, দর কষাকষি নেই', 'Responding is not booking · your own fixed fee, no bargaining')}
                />
            ) : (
                <HowItWorks
                    id="doctor-specialists"
                    steps={[
                        { icon: FileText, t: L('রোগীর কেস পাঠান', 'Send the patient\'s case') },
                        { icon: Stethoscope, t: L('বিশেষজ্ঞ সাড়া দেন', 'Specialist responds') },
                        { icon: CalendarClock, t: L('রোগীর সময় বুক', 'Book the patient\'s slot') },
                    ]}
                    note={L('জরুরি হলে বিশেষজ্ঞ খোঁজা নয় — “রেফার ও দ্বিতীয় মতামত” থেকে সরাসরি হাসপাতালে', 'In an emergency don\'t look for a specialist — go straight to hospital from “Referral & second opinion”')}
                />
            )}
            <ChipTabs items={tabs} value={tab} onChange={setTab} />
            {tab === 'ask' && <AskSpecialist initialCase={sp.get('case')} onSent={() => setTab('mine')} />}
            {tab === 'mine' && <MyRequests />}
            {tab === 'incoming' && <Incoming />}
            {tab === 'referral' && <Referrals />}
        </div>
    );
}

/* ---------------- Ask Specialist ---------------- */

function AskSpecialist({ initialCase, onSent }) {
    const st = useDoc();
    const { me, careCases, patientOf, doctors, upsertCase, doc_createSpecialistRequest, doc_directRequest, notify, L } = st;
    const myCases = careCases.filter((c) => c.openedBy === me.id || c.id === initialCase || c.assignedTo === me.id);
    const [caseId, setCaseId] = useState(initialCase || myCases[0]?.id || '');
    const [way, setWay] = useState('book');
    const [pick, setPick] = useState(false);
    const [booking, setBooking] = useState(null);
    const cc = careCases.find((c) => c.id === caseId);
    const patient = patientOf(cc?.patientId);
    const ai = cc ? aiAnalysis({ complaint: cc.complaint, vitals: Object.fromEntries(Object.entries(cc.vitals || {}).map(([k, v]) => [k, String(v).replace(/[^\d./]/g, '')])), patient, history: cc.notes }) : null;
    // Same care engine as the counter and the patient app, in provider mode: recommendation (not Rx) + specialist route.
    const prov = cc && patient ? providerAdvice(cc, patient) : null;
    const suggested = prov?.route?.key || (patient && patient.age < 12 ? 'Pediatrics' : patient?.sex === 'F' && /গর্ভ|pregnan/i.test(cc?.complaint || '') ? 'Gynecology' : 'Medicine');
    const [specialty, setSpecialty] = useState(suggested);
    const [req, setReq] = useState({ modes: ['Video', 'Case review'], within: '২ ঘণ্টা', lo: 500, hi: 1000 });
    const [find, setFind] = useState({ mode: 'video', when: 'today', max: 1000, lang: 'বাংলা' });

    const newCase = (pid) => {
        const p = patientOf(pid);
        const id = upsertCase({ patientId: pid, openedBy: me.id, status: 'open', urgency: 'yellow', complaint: '', vitals: {}, notes: '', aiSummary: '', attachments: [] }, `কেস খোলা — ${me.name}`);
        setCaseId(id);
        notify(L(`${p?.name}-এর জন্য নতুন কেস — সমস্যা লিখুন`, `New case for ${p?.name} — write the problem`));
    };

    const pool = doctors.filter((d) => d.type !== 'provider' && !d.offApp && d.id !== me.id);
    const bySpec = pool.filter((d) => specialty === 'Any' || d.specialty === specialty);
    const status = (d) => (d.availableNow ? { label: L('এখন ফ্রি', 'Free now'), tone: 'green', cta: L('এখনই কথা বলুন', 'Talk now') } : d.nextAvailable ? { label: L(`পরের সময়: ${d.nextAvailable}`, `Next slot: ${d.nextAvailable}`), tone: 'blue', cta: L('সময় বুক', 'Book slot') } : { label: L('এখন পাওয়া যাচ্ছে না', 'Not available now'), tone: 'slate', cta: null });

    const openBook = (d, mode = 'video', when) => {
        if (!cc) return notify(L('আগে একটি কেস বাছুন', 'Pick a case first'), 'error');
        // Doctor ↔ doctor agreement in force → partner rate (same helper as the pharmacy Care Desk).
        const pf = partnerFee(st, { doctorId: d.id, bookerId: me.id, mode });
        setBooking({ doctor: d, mode, when: when || (d.availableNow ? 'এখনই' : d.nextAvailable || 'আজ'), fee: pf.fee, ...(pf.partnerRate ? { listed: pf.base, rateNote: pf.label } : {}) });
    };

    const found = useMemo(
        () =>
            pool
                .filter((d) => d.specialty === specialty || (specialty === 'Medicine' && d.specialty === 'General Physician'))
                .filter((d) => (find.mode === 'review' ? d.fees.review : d.fees.video) <= find.max)
                .filter((d) => d.languages.includes(find.lang))
                .filter((d) => find.when !== 'now' || d.availableNow)
                .filter((d) => find.when !== 'today' || d.availableNow || /PM|AM/.test(d.nextAvailable || '') && !/Tomorrow/.test(d.nextAvailable || '')),
        [pool, specialty, find],
    );

    return (
        <div className="space-y-4">
            <Card className="p-4">
                <SectionTitle
                    action={
                        <Button variant="ghost" onClick={() => setPick(true)}>
                            {L('+ নতুন কেস', '+ New case')}
                        </Button>
                    }
                >
                    {L('১. কোন রোগীর কেস', '1. Which patient\'s case')}
                </SectionTitle>
                <Select value={caseId} onChange={(e) => setCaseId(e.target.value)} aria-label={L('কেস বাছুন', 'Pick a case')}>
                    <option value="">{L('— কেস বাছুন —', '— Pick a case —')}</option>
                    {myCases.map((c) => (
                        <option key={c.id} value={c.id}>
                            {patientOf(c.patientId)?.name} · {c.complaint?.slice(0, 30) || L('নতুন', 'New')} · {c.id}
                        </option>
                    ))}
                </Select>
                {cc && (
                    <div className="mt-3 space-y-3">
                        {!cc.complaint && (
                            <Field label={L('কী সমস্যা (কেসে যোগ হবে)', 'Problem (added to the case)')}>
                                <Input placeholder={L('জ্বর ৩ দিন…', 'Fever 3 days…')} onBlur={(e) => e.target.value && upsertCase({ id: cc.id, complaint: e.target.value }, 'সমস্যা যোগ হয়েছে')} />
                            </Field>
                        )}
                        <CasePackage cc={cc} />
                        <div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
                            <div className="mb-1 flex items-center gap-1.5 font-semibold">
                                <Sparkles className="h-4 w-4" /> {L('AI কেস গুছিয়ে দিল', 'AI organised the case')} <span className="text-xs font-normal">{L('(AI লেখা)', '(AI-written)')}</span>
                            </div>
                            <div>✓ {L('ইতিহাস', 'History')} {cc.notes ? '' : L('(নোট নেই)', '(no notes)')} ✓ vitals ✓ {L('রিপোর্ট', 'Reports')} ({digits(cc.attachments?.length || 0)})</div>
                            {ai.missing.length > 0 && <div>{L('বাকি', 'Missing')}: {ai.missing.slice(0, 4).join(', ')}</div>}
                            {ai.redFlags.length > 0 && <div className="text-rose-700">⚠ {ai.redFlags.join(', ')}</div>}
                            <div>
                                {L('পরামর্শ', 'Suggested')}: <b>{suggested}</b> {L('বিশেষজ্ঞ — চাইলে অন্য বিষয় বাছতে পারেন', 'specialist — you may pick another specialty')}
                            </div>
                        </div>
                        {prov && (
                            <div data-tour="provider-engine" className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-sm">
                                <div className="font-semibold text-amber-900">{L('কেয়ার ইঞ্জিন', 'Care engine')} — {MODES.provider.label}</div>
                                <p className="mt-0.5 text-xs text-amber-900">{MODES.provider.disclaimer}</p>
                                <p className="mt-1">{prov.why}</p>
                                {prov.reasons?.length > 0 && <p className="text-xs text-muted">{L('কারণ', 'Reasons')}: {prov.reasons.join(', ')} · {L('উৎস', 'Source')}: {prov.from}</p>}
                                {prov.advice.length > 0 && (
                                    <ul className="mt-1 list-disc pl-5 text-xs">
                                        {prov.advice.map((x) => (
                                            <li key={x}>{x}</li>
                                        ))}
                                    </ul>
                                )}
                                {prov.missing.length > 0 && <p className="mt-1 text-xs text-muted">{L('আরো জানুন', 'Also ask')}: {prov.missing.slice(0, 5).join(', ')}</p>}
                            </div>
                        )}
                        {ai.route.startsWith('RED') && (
                            <div className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
                                <Siren className="mt-0.5 h-5 w-5 shrink-0" />
                                {L('জরুরি — রোগীকে এখনই সরাসরি/হাসপাতালে দেখানো দরকার হতে পারে। জরুরি অবস্থায় ডাক্তার বাছাই নয় — “রেফার” ট্যাব থেকে জরুরি রেফার দিন।', 'Urgent — the patient may need to be seen in person / at hospital now. In an emergency don\'t pick a doctor — give an emergency referral from the “Referral” tab.')}
                            </div>
                        )}
                    </div>
                )}
            </Card>

            <Card className="p-4">
                <SectionTitle>{L('২. কীভাবে বিশেষজ্ঞ পাবেন', '2. How to reach a specialist')}</SectionTitle>
                <Segmented
                    options={[
                        { value: 'book', label: L('সময় বুক', 'Book slot') },
                        { value: 'request', label: L('অনুরোধ পাঠান', 'Send request') },
                        { value: 'find', label: L('খুঁজে দিন', 'Find for me') },
                    ]}
                    value={way}
                    onChange={setWay}
                />
                <Field label={L('কোন বিষয়ের ডাক্তার', 'Specialty')} className="mt-3">
                    <Select value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
                        {SPECIALTIES.map((s) => (
                            <option key={s} value={s}>
                                {s} {s === suggested ? L('(AI পরামর্শ)', '(AI suggested)') : ''}
                            </option>
                        ))}
                        <option value="Any">{L('সব বিষয়', 'All specialties')}</option>
                    </Select>
                </Field>

                {way === 'book' && (
                    <div className="mt-3 space-y-2">
                        {bySpec.map((d) => {
                            const s = status(d);
                            return (
                                <div key={d.id} className="rounded-xl border border-line p-3">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-medium">
                                                {d.name} {d.verified && <Badge tone="green">BMDC ✓</Badge>}
                                            </div>
                                            <div className="text-xs text-muted">
                                                {d.degrees} · {L(`${digits(d.experience)} বছর`, `${digits(d.experience)} yrs`)} · <Star className="inline h-3 w-3" /> {digits(d.rating)}
                                            </div>
                                            <div className="mt-1 text-xs">
                                                {L('ভিডিও', 'Video')} {taka(d.fees.video)} · {L('কেস দেখা', 'Case review')} {taka(d.fees.review)} · {L('ফলো-আপ', 'Follow-up')} {taka(d.fees.followup)}
                                            </div>
                                        </div>
                                        <Badge tone={s.tone}>{s.label}</Badge>
                                    </div>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {s.cta && (
                                            <Button onClick={() => openBook(d)}>
                                                <CalendarClock className="h-4 w-4" /> {s.cta}
                                            </Button>
                                        )}
                                        <Button variant="outline" onClick={() => openBook(d, 'review')}>
                                            {L('শুধু কেস দেখান', 'Case review only')}
                                        </Button>
                                        {!d.availableNow && (
                                            <Button
                                                variant="soft"
                                                onClick={() => {
                                                    if (!cc) return notify(L('আগে একটি কেস বাছুন', 'Pick a case first'), 'error');
                                                    doc_directRequest({ from: me.id, doctorId: d.id, caseId: cc.id, patientId: cc.patientId, mode: 'video', note: cc.complaint });
                                                    onSent();
                                                }}
                                            >
                                                <Send className="h-4 w-4" /> {L('অনুরোধ পাঠান', 'Send request')}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        {!bySpec.length && <EmptyState compact icon={Network} tone="slate" title={L('এই বিষয়ে কেউ নেই', 'No one in this specialty')} text={L('“অনুরোধ পাঠান” দিয়ে সবার কাছে পাঠান।', 'Use “Send request” to send it to everyone.')} actionLabel={L('অনুরোধ পাঠান', 'Send request')} onAction={() => setWay('request')} />}
                    </div>
                )}

                {way === 'request' && (
                    <div className="mt-3 space-y-3">
                        <div>
                            <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('কীভাবে দেখবেন', 'How they will see it')}</span>
                            <CheckGroup options={['Video', 'Case review']} labels={{ Video: L('ভিডিও কল', 'Video call'), 'Case review': L('কেস দেখা', 'Case review') }} value={req.modes} onChange={(v) => setReq({ ...req, modes: v })} />
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <Field label={L('কতক্ষণের মধ্যে', 'Within')}>
                                <Select value={req.within} onChange={(e) => setReq({ ...req, within: e.target.value })}>
                                    {['৩০ মিনিট', '১ ঘণ্টা', '২ ঘণ্টা', 'আজ', 'আগামীকাল'].map((x) => (
                                        <option key={x} value={x}>{L(x, OPT_EN[x])}</option>
                                    ))}
                                </Select>
                            </Field>
                            <Field label={L('ফি কম ৳', 'Min fee ৳')}>
                                <Input inputMode="numeric" value={req.lo} onChange={(e) => setReq({ ...req, lo: e.target.value.replace(/\D/g, '') })} />
                            </Field>
                            <Field label={L('ফি বেশি ৳', 'Max fee ৳')}>
                                <Input inputMode="numeric" value={req.hi} onChange={(e) => setReq({ ...req, hi: e.target.value.replace(/\D/g, '') })} />
                            </Field>
                        </div>
                        <p className="text-xs text-muted">{L('শুধু যাচাই করা, এই বিষয়ের, এবং বাজেটের ভেতরে ফি এমন ডাক্তাররা পাবেন। খোলা পোস্ট বা দর কষাকষি নয় — সবাই নিজের ফি দিয়ে সাড়া দেবেন।', 'Only verified doctors of this specialty with a fee inside the budget get it. No open post or bargaining — each responds with their own fee.')}</p>
                        <Button
                            className="w-full"
                            disabled={!cc || !req.modes.length}
                            onClick={() => {
                                doc_createSpecialistRequest({ caseId: cc.id, patientId: cc.patientId, from: me.id, specialty, modes: req.modes.map((m) => (m === 'Video' ? 'video' : 'review')), within: req.within, budget: [Number(req.lo) || 0, Number(req.hi) || 99999] });
                                onSent();
                            }}
                        >
                            <Send className="h-4 w-4" /> {L('অনুরোধ পাঠান', 'Send request')}
                        </Button>
                    </div>
                )}

                {way === 'find' && (
                    <div className="mt-3 space-y-3">
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <Field label={L('কীভাবে', 'Mode')}>
                                <Select value={find.mode} onChange={(e) => setFind({ ...find, mode: e.target.value })}>
                                    <option value="video">{L('ভিডিও কল', 'Video call')}</option>
                                    <option value="review">{L('কেস দেখা', 'Case review')}</option>
                                </Select>
                            </Field>
                            <Field label={L('কখন', 'When')}>
                                <Select value={find.when} onChange={(e) => setFind({ ...find, when: e.target.value })}>
                                    <option value="now">{L('এখনই', 'Now')}</option>
                                    <option value="today">{L('আজ', 'Today')}</option>
                                    <option value="any">{L('যেকোনো', 'Any time')}</option>
                                </Select>
                            </Field>
                            <Field label={L('সর্বোচ্চ ফি ৳', 'Max fee ৳')}>
                                <Input inputMode="numeric" value={find.max} onChange={(e) => setFind({ ...find, max: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
                            </Field>
                            <Field label={L('ভাষা', 'Language')}>
                                <Select value={find.lang} onChange={(e) => setFind({ ...find, lang: e.target.value })}>
                                    <option value="বাংলা">{L('বাংলা', 'Bangla')}</option>
                                    <option>English</option>
                                </Select>
                            </Field>
                        </div>
                        <p className="text-xs text-muted">{L('যারা মেলেন (সেরা-খারাপ ক্রম নয়): বিষয় + যাচাই + সময় + ধরন + ভাষা + ফি। আপনি নিজে বাছবেন — কাউকে চুপচাপ দেওয়া হয় না।', 'Who matches (not a best-to-worst rank): specialty + verified + time + mode + language + fee. You choose — no one is assigned silently.')}</p>
                        {found.map((d) => (
                            <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3">
                                <div className="min-w-0">
                                    <div className="font-medium">{d.name}</div>
                                    <div className="text-xs text-muted">
                                        {d.specialty} · {status(d).label} · {taka(find.mode === 'review' ? d.fees.review : d.fees.video)}
                                    </div>
                                </div>
                                <Button variant="outline" onClick={() => openBook(d, find.mode)}>
                                    {L('বাছুন', 'Choose')}
                                </Button>
                            </div>
                        ))}
                        {!found.length && <EmptyState compact icon={Network} tone="slate" title={L('কেউ মেলেনি', 'No match')} text={L('শর্ত একটু ঢিলা করুন, অথবা অনুরোধ পাঠান।', 'Loosen the filters a little, or send a request.')} actionLabel={L('অনুরোধ পাঠান', 'Send request')} onAction={() => setWay('request')} />}
                    </div>
                )}
            </Card>

            <PatientPicker open={pick} onClose={() => setPick(false)} title={L('কোন রোগীর কেস?', 'Which patient\'s case?')} onPick={newCase} />
            <PaymentSheet booking={booking} onClose={() => setBooking(null)} cc={cc} />
        </div>
    );
}

/** Payment step — Paid by Patient / Provider. Payment secured → slot locked → confirmed. */
function PaymentSheet({ booking, onClose, cc, requestId }) {
    const st = useDoc();
    const { me, patientOf, doc_bookSpecialist, L } = st;
    const [paidBy, setPaidBy] = useState('patient');
    const [method, setMethod] = useState('bKash');
    const [settlePick, setSettle] = useState(null);
    if (!booking) return null;
    const p = patientOf(cc?.patientId);
    // Provider / referring doctor pays: at booking, or on account if this doctor allows it (limit, nothing overdue).
    const bType = me.type === 'provider' ? 'provider' : 'doctor';
    const terms = bookingTerms(st, { doctorId: booking.doctor.id, bookerType: bType, bookerId: me.id, fee: booking.fee });
    const settle = paidBy !== 'provider' ? undefined : settlePick === 'prepay' ? 'prepay' : settlePick === 'account' && terms.mode === 'account' ? 'account' : terms.mode;
    // ONE platform fee per booking (Admin → ফি ও প্ল্যান): Free doctor → the doctor's commission; Pro doctor → the referrer's small fee unless subscribed.
    const bf = bookingFeeFor(st, { doctorId: booking.doctor.id, bookerType: bType, bookerId: me.id, fee: booking.fee });
    const whenIso = () => {
        const d = new Date();
        const m = String(booking.when).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
        if (m) {
            let h = Number(m[1]) % 12;
            if (/PM/i.test(m[3])) h += 12;
            d.setHours(h, Number(m[2]), 0, 0);
            if (/Tomorrow|আগামীকাল/.test(booking.when)) d.setDate(d.getDate() + 1);
        } else if (/মিনিট|min/.test(booking.when)) d.setMinutes(d.getMinutes() + (parseInt(String(booking.when).replace(/\D/g, ''), 10) || 20));
        return d.toISOString();
    };
    return (
        <Modal
            open
            onClose={onClose}
            title={L('আগে টাকা — তারপর বুকিং', 'Pay first — then booking')}
            subtitle={`${booking.doctor.name} · ${taka(booking.fee)}`}
            mobile="sheet"
            footer={
                <Button
                    className="w-full"
                    onClick={() => {
                        doc_bookSpecialist({
                            doctorId: booking.doctor.id, patientId: cc.patientId, caseId: cc.id, mode: booking.mode, when: whenIso(), fee: booking.fee, paidBy, method, requestId, responseDoctorId: booking.doctor.id, from: me.id,
                            bookerType: paidBy === 'patient' ? 'patient' : bType, bookerId: paidBy === 'patient' ? cc.patientId : me.id, settle, bookingFee: bf,
                        });
                        onClose();
                    }}
                >
                    {paidBy === 'patient' ? L('রোগীকে টাকার লিংক পাঠান ও নিশ্চিত করুন', 'Send the payment link to the patient and confirm') : settle === 'account' ? L(`বাকিতে বুক করুন — ${taka(booking.fee)} হিসাবে`, `Book on credit — ${taka(booking.fee)} to account`) : L(`${method}-এ ${taka(booking.fee)} দিন`, `Pay ${taka(booking.fee)} by ${method}`)}
                </Button>
            }
        >
            <div className="space-y-3 text-sm">
                <Card className="p-3">
                    <div className="font-medium">{booking.doctor.name}</div>
                    <div className="text-xs text-muted">
                        {booking.mode === 'review' ? L('কেস দেখা (পরে উত্তর)', 'Case review (answer later)') : L('রোগী পাশে থেকে ভিডিও কল', 'Video call with the patient beside you')} · {L(booking.when, OPT_EN[booking.when] || booking.when)}
                    </div>
                    <div className="mt-2 flex justify-between">
                        <span>{booking.listed ? L('ডাক্তারের ফি (পার্টনার রেট)', 'Doctor\'s fee (partner rate)') : L('ডাক্তারের ফি', 'Doctor\'s fee')}</span>
                        <b>
                            {booking.listed && <s className="mr-1.5 font-normal text-muted">{taka(booking.listed)}</s>}
                            {taka(booking.fee)}
                        </b>
                    </div>
                    {booking.rateNote && <div className="text-xs text-emerald-700">{booking.rateNote}</div>}
                    <div className="text-xs text-muted">{L('রোগী', 'Patient')}: {p?.name}</div>
                </Card>
                <Field label={L('কে টাকা দেবেন', 'Who pays')}>
                    <Segmented options={[{ value: 'patient', label: L('রোগী দেবেন', 'Patient pays') }, { value: 'provider', label: L('আমি দেব', 'I pay') }]} value={paidBy} onChange={setPaidBy} />
                </Field>
                {paidBy === 'provider' && (
                    <div data-tour="provider-book-terms">
                        <div className="mb-1 text-[13px] font-medium text-slate-700">{L('ডাক্তারকে ফি কীভাবে যাবে?', 'How the doctor\'s fee is paid')}</div>
                        <Segmented
                            options={[
                                { value: 'prepay', label: L('আগে টাকা দিন', 'Pay now') },
                                { value: 'account', label: terms.mode === 'account' ? L('বাকিতে (হিসাবে)', 'On credit (account)') : L('বাকি — বন্ধ', 'Credit — off') },
                            ]}
                            value={settle}
                            onChange={(v) => (v === 'account' && terms.mode !== 'account' ? null : setSettle(v))}
                        />
                        <p className={cx('mt-1.5 rounded-lg p-2 text-xs', terms.blocked ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : settle === 'account' ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-50 text-slate-700')}>
                            {terms.blocked ? '⚠ ' : ''}
                            {terms.reason}
                        </p>
                    </div>
                )}
                <FeeBreakdown
                    data-tour="provider-fee-breakdown"
                    onUpsell={onClose}
                    lines={[
                        { key: 'doctor', label: L('ডাক্তারের ফি', 'Doctor\'s fee'), amount: booking.fee, hint: paidBy === 'patient' ? L('রোগী Pay লিংকে দেবেন', 'Patient pays via the Pay link') : settle === 'account' ? L('আপনার হিসাবে (বাকি)', 'To your account (credit)') : L('আপনি দেবেন', 'You pay') },
                        bookingFeeLine(bf, { payerNote: bf.amount ? L('আপনার প্ল্যাটফর্ম বিলে — রোগীর কাছ থেকে নয়', 'On your platform bill — not from the patient') : null }),
                    ]}
                />
                {settle !== 'account' && (
                    <Field label={L('কীভাবে দেবেন', 'Pay by')}>
                        <Segmented options={[['bKash', 'bKash'], ['Nagad', 'Nagad'], ['Card', L('কার্ড', 'Card')], ['Cash→Provider', L('নগদ', 'Cash')]].map(([value, label]) => ({ value, label }))} value={method} onChange={setMethod} />
                    </Field>
                )}
                <p className="text-xs text-muted">
                    {paidBy === 'patient' ? L(`রোগীর ফোনে (${digits(p?.phone || '')}) টাকা দেওয়ার লিংক যাবে।`, `A payment link goes to the patient's phone (${digits(p?.phone || '')}).`) : L('আপনি রোগীর কাছ থেকে নিয়ে প্ল্যাটফর্মে দিচ্ছেন।', 'You collect from the patient and pay the platform.')} {L('টাকা দেওয়া → সময় আটকানো → নিশ্চিত → ডাক্তার জানবেন → কল/মেসেজ চালু। ওয়ালেট নেই।', 'Payment → slot held → confirmed → doctor notified → call/messages open. No wallet.')}
                </p>
            </div>
        </Modal>
    );
}

function MyRequests() {
    const { me, specialistRequests, careCases, patientOf, doctorOf, doc_cancelRequest, appointments, L } = useDoc();
    const nav = useNavigate();
    const [booking, setBooking] = useState(null);
    const list = specialistRequests.filter((r) => r.from === me.id);
    // Calls booked for MY cases (I sit with the patient): join the room, answer "তথ্য চাই" there.
    const myCaseIds = new Set(careCases.filter((c) => c.openedBy === me.id).map((c) => c.id));
    const calls = appointments.filter((a) => a.caseId && myCaseIds.has(a.caseId) && a.doctorId !== me.id && !['cancelled'].includes(a.status));
    return (
        <div className="space-y-3">
            {calls.length > 0 && (
                <Card className="border-brand-200 p-4">
                    <SectionTitle>{L('বুক হওয়া কল', 'Booked calls')} ({digits(calls.length)})</SectionTitle>
                    <ul className="divide-y divide-line">
                        {calls.map((a) => (
                            <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
                                <span className="min-w-0 flex-1 text-sm"><b>{patientOf(a.patientId)?.name}</b> · {doctorOf(a.doctorId)?.name}<span className="block text-xs text-muted">{fmtTime(a.at)} · {a.mode === 'review' ? L('লিখিত', 'Written') : a.mode === 'audio' ? L('অডিও', 'Audio') : L('ভিডিও', 'Video')}{a.status === 'done' ? L(' · শেষ', ' · done') : ''}</span></span>
                                <Button onClick={() => nav(`/room/${a.id}?as=provider`)}><Video className="h-4 w-4" /> {L('কল ও মেসেজ', 'Call & messages')}</Button>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
            {list.map((r) => {
                const cc = careCases.find((c) => c.id === r.caseId);
                const p = patientOf(cc?.patientId || r.patientId);
                return (
                    <Card key={r.id} className="p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="font-medium">
                                    {r.type === 'direct' ? L(`সরাসরি অনুরোধ → ${doctorOf(r.targetDoctorId)?.name}`, `Direct request → ${doctorOf(r.targetDoctorId)?.name}`) : L(`বিশেষজ্ঞের অনুরোধ — ${r.specialty}`, `Specialist request — ${r.specialty}`)}
                                </div>
                                <div className="text-xs text-muted">
                                    {p?.name} · {(r.modes || []).map((m) => (m === 'review' ? L('কেস দেখা', 'Case review') : L('ভিডিও', 'Video'))).join(' / ')} · {L(`${r.within}-এর মধ্যে`, `within ${OPT_EN[r.within] || r.within}`)}
                                    {r.budget ? ` · ${taka(r.budget[0])}–${taka(r.budget[1])}` : ''} · {fmtTime(r.at)}
                                </div>
                            </div>
                            <StatusBadge status={r.status} map={REQ_MAP} />
                        </div>
                        <div className="mt-3 space-y-2">
                            {r.responses.map((x) => {
                                const d = doctorOf(x.doctorId);
                                return (
                                    <div key={x.doctorId} className={cx('flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3', x.chosen ? 'border-emerald-300 bg-emerald-50' : 'border-line')}>
                                        <div className="min-w-0">
                                            <div className="font-medium">
                                                {d?.name} <span className="text-xs text-muted">{d?.specialty}</span>
                                            </div>
                                            <div className="text-xs">
                                                <Clock className="inline h-3 w-3" /> {L(x.when, OPT_EN[x.when] || x.when)} · {x.mode === 'review' ? L('কেস দেখা', 'Case review') : L('ভিডিও', 'Video')} · <b>{taka(x.fee)}</b> <span className="text-muted">{L('(ডাক্তারের ফি)', '(doctor\'s fee)')}</span>
                                            </div>
                                            {x.note && <div className="text-xs text-muted">“{x.note}”</div>}
                                        </div>
                                        {x.chosen ? (
                                            <Badge tone="green">
                                                <CheckCircle2 className="h-3 w-3" /> {L('বুক হয়েছে', 'Booked')}
                                            </Badge>
                                        ) : (
                                            r.status !== 'booked' && r.status !== 'cancelled' && (
                                                <Button onClick={() => setBooking({ booking: { doctor: d, mode: x.mode, when: x.when, fee: x.fee }, cc, requestId: r.id })}>
                                                    {L('বাছুন', 'Choose')}
                                                </Button>
                                            )
                                        )}
                                    </div>
                                );
                            })}
                            {!r.responses.length && r.status === 'open' && <p className="animate-pulse text-sm text-muted">{L(`ডাক্তারদের সাড়ার অপেক্ষা… (${digits(r.notified?.length ?? 1)} জনকে পাঠানো)`, `Waiting for doctors… (sent to ${digits(r.notified?.length ?? 1)})`)}</p>}
                        </div>
                        {['open', 'responded'].includes(r.status) && (
                            <Button variant="ghost" className="mt-2" onClick={async () => { if (await confirmAsk({ title: L('অনুরোধ বাতিল করবেন?', 'Cancel the request?'), confirmText: L('হ্যাঁ, বাতিল', 'Yes, cancel'), tone: 'danger' })) doc_cancelRequest(r.id); }}>
                                <X className="h-4 w-4" /> {L('বাতিল', 'Cancel')}
                            </Button>
                        )}
                    </Card>
                );
            })}
            {!list.length && <EmptyState icon={Network} title={L('কোনো অনুরোধ পাঠাননি', 'No requests sent')} text={L('“বিশেষজ্ঞকে জিজ্ঞেস করুন” থেকে রোগীর কেস পাঠান।', 'Send a patient\'s case from “Ask a specialist”.')} />}
            {booking && <PaymentSheet booking={booking.booking} cc={booking.cc} requestId={booking.requestId} onClose={() => setBooking(null)} />}
        </div>
    );
}

/* ---------------- Incoming (specialist) ---------------- */

function Incoming() {
    const nav = useNavigate();
    const { me, specialistRequests, careCases, appointments, patientOf, doctorOf, doc_respondRequest, doc_reviewAnswer, L } = useDoc();
    const [resp, setResp] = useState({ when: 'এখনই', mode: 'video', note: 'দেখতে পারব' });
    const [review, setReview] = useState(null);
    const [answer, setAnswer] = useState('');
    const open = specialistRequests.filter((r) => ['open', 'responded'].includes(r.status) && (r.targetDoctorId ? r.targetDoctorId === me.id : r.specialty === me.specialty));
    const booked = appointments.filter((a) => a.doctorId === me.id && a.caseId && a.status !== 'done' && careCases.some((c) => c.id === a.caseId));
    const reviewed = careCases.filter((c) => c.review?.by === me.id);

    return (
        <div className="space-y-4">
            <SectionTitle>{L('নতুন অনুরোধ', 'New requests')} ({digits(open.length)})</SectionTitle>
            {open.map((r) => {
                const cc = careCases.find((c) => c.id === r.caseId);
                const mine = r.responses.find((x) => x.doctorId === me.id);
                return (
                    <CasePackage key={r.id} cc={cc || { id: r.caseId || r.id, patientId: r.patientId, complaint: r.note, vitals: {}, openedBy: r.from, openedAt: r.at }}>
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                            <Badge tone="violet">{r.type === 'direct' ? L('আপনাকে সরাসরি', 'Directly to you') : L(`${r.specialty} — সবার কাছে`, `${r.specialty} — to all`)}</Badge>
                            <span className="text-xs text-muted">
                                {doctorOf(r.from)?.name} · {(r.modes || []).map((m) => (m === 'review' ? L('কেস দেখা', 'Case review') : L('ভিডিও', 'Video'))).join('/')} · {L(`${r.within}-এর মধ্যে`, `within ${OPT_EN[r.within] || r.within}`)}
                            </span>
                            {mine ? (
                                <Badge tone="blue">{L('আপনি সাড়া দিয়েছেন', 'You responded')}: {L(mine.when, OPT_EN[mine.when] || mine.when)} · {taka(mine.fee)}</Badge>
                            ) : (
                                <FormPopover
                                    title={L('আমি দেখতে পারব', 'I can see this')}
                                    placement="bottom-end"
                                    width={320}
                                    saveText={L(`সাড়া দিন — ${taka(resp.mode === 'review' ? me.fees.review : me.fees.video)}`, `Respond — ${taka(resp.mode === 'review' ? me.fees.review : me.fees.video)}`)}
                                    footerNote={<p className="text-[11px] text-muted">{L('সাড়া দেওয়া মানেই বুকিং নয়। রোগী/পল্লী চিকিৎসক বেছে টাকা দিলে বুক হবে। ফি বদলানো যায় না — আপনার ঠিক করা ফি।', 'Responding is not booking. It is booked once the patient / rural provider chooses and pays. The fee cannot change — it is your set fee.')}</p>}
                                    onSave={() => doc_respondRequest(r.id, me.id, resp)}
                                    trigger={({ ref, props }) => (
                                        <Button ref={ref} {...props} className="ml-auto">
                                            {L('সাড়া দিন', 'Respond')}
                                        </Button>
                                    )}
                                >
                                    <div className="space-y-3">
                                        <Field label={L('কখন পারবেন', 'When you can')}>
                                            <Segmented options={['এখনই', '২০ মিনিট', 'রাত ৯:৩০', 'আগামীকাল'].map((x) => ({ value: x === 'রাত ৯:৩০' ? '9:30 PM' : x, label: L(x, OPT_EN[x]) }))} value={resp.when} onChange={(v) => setResp({ ...resp, when: v })} />
                                        </Field>
                                        <Field label={L('কীভাবে', 'Mode')}>
                                            <Segmented options={[{ value: 'video', label: L('ভিডিও', 'Video') }, { value: 'review', label: L('কেস দেখা', 'Case review') }]} value={resp.mode} onChange={(v) => setResp({ ...resp, mode: v })} />
                                        </Field>
                                        <Field label={L('ছোট নোট', 'Short note')}>
                                            <Input value={resp.note} onChange={(e) => setResp({ ...resp, note: e.target.value })} />
                                        </Field>
                                    </div>
                                </FormPopover>
                            )}
                        </div>
                    </CasePackage>
                );
            })}
            {!open.length && <EmptyState compact icon={Inbox} tone="slate" title={L('নতুন অনুরোধ নেই', 'No new requests')} text={L('কেউ কেস পাঠালে এখানে আসবে।', 'Cases sent to you appear here.')} />}

            <SectionTitle>{L('আমার বুক করা কেস', 'My booked cases')} ({digits(booked.length)})</SectionTitle>
            {booked.map((a) => {
                const cc = careCases.find((c) => c.id === a.caseId);
                return (
                    <CasePackage key={a.id} cc={cc}>
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                            <Badge tone="green">
                                {a.mode === 'review' ? L('কেস দেখা', 'Case review') : L('ভিডিও', 'Video')} · {fmtDate(a.at)} {fmtTime(a.at)} · {a.paid ? L('টাকা দিয়েছেন', 'Paid') : L('টাকা বাকি', 'Unpaid')}
                            </Badge>
                            <Button onClick={() => nav(`${D}/consult/${a.id}`)}>
                                <Video className="h-4 w-4" /> {L('কেস খুলুন / কলে যোগ দিন', 'Open case / join call')}
                            </Button>
                            <ActionMenu
                                label={L('আরও কাজ', 'More actions')}
                                items={[
                                    { key: 'review', label: L('কেসের লিখিত উত্তর', 'Written case answer'), icon: ClipboardList, onSelect: () => setReview(cc) },
                                    { key: 'rx', label: L(`প্রেসক্রিপশন দিন (সাথে: ${doctorOf(cc.openedBy)?.name || 'পল্লী চিকিৎসক'})`, `Give prescription (with: ${doctorOf(cc.openedBy)?.name || 'rural provider'})`), icon: FileText, onSelect: () => nav(`${D}/rx/new?case=${cc.id}&assisted=${cc.openedBy}`) },
                                ]}
                            />
                        </div>
                    </CasePackage>
                );
            })}
            {!booked.length && <p className="text-sm text-muted">{L('বুক করা কেস নেই', 'No booked cases')}</p>}

            {reviewed.length > 0 && (
                <>
                    <SectionTitle>{L('উত্তর দেওয়া হয়েছে', 'Answered')}</SectionTitle>
                    {reviewed.map((c) => (
                        <Card key={c.id} className="p-3 text-sm">
                            {c.id} · {patientOf(c.patientId)?.name} — {c.review.text}
                        </Card>
                    ))}
                </>
            )}

            <FormDrawer
                open={!!review}
                onClose={() => {
                    setAnswer('');
                    setReview(null);
                }}
                title={L('কেসের লিখিত উত্তর', 'Written case answer')}
                subtitle={review ? `${review.id} · ${patientOf(review.patientId)?.name || ''}` : undefined}
                wide
                saveText={L('উত্তর পাঠান', 'Send answer')}
                saveDisabled={!answer.trim()}
                dirty={!!answer.trim()}
                onSave={() => doc_reviewAnswer(review.id, me.id, answer)}
            >
                {review && <CasePackage cc={review} />}
                <textarea aria-label={L('আপনার উত্তর', 'Your answer')} className="mt-3 min-h-28 w-full rounded-xl border border-line bg-white p-3 text-[15px] outline-none focus:border-brand-500" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder={L('মূল্যায়ন, পরামর্শ, কী দেখতে হবে, কখন হাসপাতালে…', 'Assessment, advice, what to watch, when to go to hospital…')} />
            </FormDrawer>
        </div>
    );
}

/* ---------------- Second opinion & referral ---------------- */

function Referrals() {
    const { me, doc_referrals, patientOf, careCases, doc_addReferral, doc_setReferralStatus, prescriptions, medOf, notify, L } = useDoc();
    const refType = (k) => L(REF_TYPE[k], REF_TYPE_EN[k]);
    const [open, setOpen] = useState(false);
    const [pick, setPick] = useState(false);
    const [f, setF] = useState({ type: 'hospital', patientId: '', to: HOSPITALS[0], reason: '' });
    const list = doc_referrals.filter((r) => r.doctorId === me.id);
    const p = patientOf(f.patientId);
    const cc = careCases.find((c) => c.patientId === f.patientId);
    const lastRx = prescriptions.find((r) => r.patientId === f.patientId && r.status === 'issued');
    const summary = p
        ? `${p.name}, ${p.age} ${p.sex} · ${cc?.complaint || '—'} · Vitals: ${Object.entries(cc?.vitals || {}).map(([k, v]) => `${k} ${v}`).join(', ') || '—'} · Allergy: ${p.allergies.join(', ') || 'none'} · Chronic: ${p.chronic.join(', ') || 'none'} · Current meds: ${lastRx ? lastRx.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(', ') : '—'}`
        : '';
    return (
        <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
                <Card className="flex items-start gap-3 border-rose-200 bg-rose-50 p-4">
                    <Siren className="h-6 w-6 shrink-0 text-rose-600" />
                    <div className="text-sm">
                        <div className="font-semibold text-rose-800">{L('জরুরি হলে ডাক্তার বাছাই নয়', 'In an emergency, don\'t pick a doctor')}</div>
                        {L('বিপদচিহ্ন থাকলে ফি মেলানোর সময় নেই — সরাসরি জরুরি রেফার ও কাছের হাসপাতাল।', 'With red flags there is no time to compare fees — emergency referral to the nearest hospital.')}
                        <Button variant="danger" className="mt-2" onClick={() => { setF({ ...f, type: 'emergency', to: HOSPITALS[0] }); setOpen(true); }}>
                            {L('জরুরি রেফার', 'Emergency referral')}
                        </Button>
                    </div>
                </Card>
                <Card className="flex items-start gap-3 p-4">
                    <Building2 className="h-6 w-6 shrink-0 text-brand-700" />
                    <div className="text-sm">
                        <div className="font-semibold">{L('হাসপাতালে রেফার / দ্বিতীয় মতামত', 'Hospital referral / second opinion')}</div>
                        {L('রেফারের সারাংশ নিজে তৈরি হয় — রোগীর তথ্য, vitals, ওষুধ, অ্যালার্জি।', 'The referral summary builds itself — patient info, vitals, medicines, allergies.')}
                        <Button variant="outline" className="mt-2" onClick={() => { setF({ ...f, type: 'hospital' }); setOpen(true); }}>
                            {L('নতুন রেফার', 'New referral')}
                        </Button>
                    </div>
                </Card>
            </div>
            {list.map((r) => (
                <Card key={r.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                            <div className="font-medium">
                                {patientOf(r.patientId)?.name} → {r.to}
                            </div>
                            <div className="text-xs text-muted">
                                {fmtDate(r.at)} · {r.reason}
                            </div>
                        </div>
                        <Badge tone={r.type === 'emergency' ? 'red' : r.type === 'second_opinion' ? 'violet' : 'blue'}>{REF_TYPE[r.type] ? refType(r.type) : r.type}</Badge>
                    </div>
                    <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs">{r.summary}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <StatusBadge status={r.status} map={{ reached: { bn: 'রোগী পৌঁছেছেন', en: 'Patient reached', tone: 'green' }, sent: { bn: 'পাঠানো হয়েছে', en: 'Sent', tone: 'amber' } }} />
                        <Button variant="outline" onClick={() => notify(L('রেফারের চিঠি প্রিন্ট/PDF (ডেমো)', 'Referral letter print/PDF (demo)'))}>
                            {L('সারাংশ প্রিন্ট', 'Print summary')}
                        </Button>
                        {r.status !== 'reached' && (
                            <Button variant="ghost" onClick={() => doc_setReferralStatus(r.id, 'reached')}>
                                {L('রোগী পৌঁছেছেন', 'Patient reached')}
                            </Button>
                        )}
                    </div>
                </Card>
            ))}
            {!list.length && <EmptyState icon={Building2} tone="slate" title={L('কোনো রেফার নেই', 'No referrals')} text={L('রোগীকে হাসপাতালে বা অন্য ডাক্তারের কাছে পাঠালে এখানে থাকবে।', 'Patients you send to a hospital or another doctor are kept here.')} />}

            <Modal
                open={open}
                onClose={() => setOpen(false)}
                title={f.type === 'emergency' ? L('জরুরি রেফার', 'Emergency referral') : L('রেফার / দ্বিতীয় মতামত', 'Referral / second opinion')}
                wide
                footer={
                    <Button
                        variant={f.type === 'emergency' ? 'danger' : 'primary'}
                        className="w-full"
                        disabled={!p}
                        onClick={() => {
                            doc_addReferral({ doctorId: me.id, patientId: f.patientId, type: f.type, to: f.to, reason: f.reason, summary, caseId: cc?.id });
                            setOpen(false);
                        }}
                    >
                        {L('পাঠান', 'Send')}
                    </Button>
                }
            >
                <div className="space-y-3">
                    <Segmented options={[{ value: 'hospital', label: refType('hospital') }, { value: 'emergency', label: refType('emergency') }, { value: 'second_opinion', label: refType('second_opinion') }]} value={f.type} onChange={(v) => setF({ ...f, type: v })} />
                    <Field label={L('রোগী', 'Patient')}>
                        <Button variant="outline" className="w-full justify-start" onClick={() => setPick(true)}>
                            {p ? `${p.name} · ${ageSex(p)}` : L('রোগী বাছুন', 'Pick patient')}
                        </Button>
                    </Field>
                    <Field label={L('কোথায়', 'Where')}>
                        <Select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>
                            {(f.type === 'second_opinion' ? ['Dr. Nusrat Jahan (Pediatrics)', 'Dr. Farhana Akter (Gynecology)', 'Dr. Mahmudul Hasan (Medicine)'] : HOSPITALS).map((h) => (
                                <option key={h}>{h}</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={L('কারণ', 'Reason')}>
                        <Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder={L('যেমন: খুব পানিশূন্যতা, SpO₂ ৯০%', 'e.g. severe dehydration, SpO₂ 90%')} />
                    </Field>
                    {p && (
                        <div>
                            <div className="mb-1 text-[13px] font-medium">{L('রেফারের সারাংশ (নিজে তৈরি)', 'Referral summary (auto-made)')}</div>
                            <p className="rounded-xl bg-slate-50 p-3 text-xs">{summary}</p>
                        </div>
                    )}
                </div>
            </Modal>
            <PatientPicker open={pick} onClose={() => setPick(false)} onPick={(id) => setF({ ...f, patientId: id })} />
        </div>
    );
}
