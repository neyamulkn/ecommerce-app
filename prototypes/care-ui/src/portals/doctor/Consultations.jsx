import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Video, VideoOff, Mic, MicOff, PhoneOff, Phone, PhoneCall, WifiOff, Send, Paperclip, Stethoscope, Plus, UserRound, FileText, CheckCircle2, ChevronRight, Sparkles } from 'lucide-react';
import { openAi } from '../../ui/ai/openAi';
import { Badge, Button, Card, ChipTabs, DetailDrawer, EmptyState, Field, Input, LinkButton, PageHeader, SectionTitle, confirmAsk } from '../../ui/kit';
import { cx, digits, fmtDate, fmtTime } from '../../lib/format';
import { D, useDoc, ageSex, MODE_LABEL } from './lib';
import { AiPanel, CasePackage, PatientPicker } from './common';
import { RxBuilder } from './RxBuilder';
import ConsultChat from '../../ui/ConsultChat';
import { useStore } from '../../mock/store';
import { queueOf, isWaiting } from '../../mock/slices/chamberDay';
import { appHolderOf } from '../../lib/contact';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';

export default function Consultations() {
    const nav = useNavigate();
    const { me, doc_visits, appointments, patientOf, doc_addWalkIn } = useDoc();
    const { L } = useStore();
    const [tab, setTab] = useState('active');
    const [pick, setPick] = useState(false);
    const visits = doc_visits.filter((v) => v.doctorId === me.id);
    const active = [
        ...visits.filter((v) => v.status === 'active'),
        ...appointments.filter((a) => a.doctorId === me.id && a.status === 'in' && !visits.some((v) => v.apptId === a.id)).map((a) => ({ id: a.id, apptId: a.id, patientId: a.patientId, at: a.at, mode: a.mode, pending: true })),
    ];
    const history = visits.filter((v) => v.status === 'done').sort((a, b) => b.at.localeCompare(a.at));
    const list = tab === 'active' ? active : history;
    // আগের: card header filters + paging (core DataTableFilters / useLocalTable)
    const HF0 = { search: '', period: '', mode: '' };
    const [hf, setHf] = useState(HF0);
    const hrows = history
        .filter((v) => !hf.mode || (v.mode || 'chamber') === hf.mode)
        .filter((v) => !hf.period || Date.now() - new Date(v.at).getTime() <= Number(hf.period) * 864e5)
        .filter((v) => {
            const s = hf.search.trim().toLowerCase();
            if (!s) return true;
            const p = patientOf(v.patientId);
            return `${p?.name || ''} ${p?.phone || ''} ${v.complaint || ''}`.toLowerCase().includes(s);
        });
    const htbl = useLocalTable(hrows, { perPage: 25, resetOn: [hf] });
    // phone card for a past visit (same look as the "চলছে" list)
    const card = (v) => {
        const p = patientOf(v.patientId);
        const to = v.apptId ? `${D}/consult/${v.apptId}` : `${D}/patients/${v.patientId}`;
        return (
            <Link to={to} className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-white p-3 hover:bg-slate-50">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">{v.mode === 'chamber' || !v.mode ? <Stethoscope className="h-5 w-5" /> : <Video className="h-5 w-5" />}</span>
                <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{p?.name}</div>
                    <div className="truncate text-xs text-muted">
                        {fmtDate(v.at)} {fmtTime(v.at)} · {MODE_LABEL[v.mode] || L('চেম্বার', 'Chamber')} {v.complaint ? `· ${v.complaint}` : ''}
                    </div>
                </div>
                {v.rxId && <Badge tone="green">{L('Rx দেওয়া', 'Rx given')}</Badge>}
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </Link>
        );
    };

    return (
        <div>
            <PageHeader
                title="রোগী দেখা"
                en="Consultations"
                subtitle={L('সমস্যা · ইতিহাস · vitals · ভিডিও কল — এক জায়গায়', 'Problem · history · vitals · video call — in one place')}
                primary={{ label: L('নতুন রোগী দেখা', 'New consultation'), icon: Plus, onClick: () => setPick(true) }}
            />
            <ChipTabs
                items={[
                    { value: 'active', label: L('চলছে', 'Ongoing'), count: digits(active.length) },
                    { value: 'history', label: L('আগের', 'Past'), count: digits(history.length) },
                ]}
                value={tab}
                onChange={setTab}
            />
            {tab === 'history' && history.length > 0 && (
                <>
                    {/* past visits: the same card header + full-width table + paging + row actions as every list */}
                    <DataTableFilters
                        variant="dropdown"
                        title={L('আগের রোগী দেখা', 'Past consultations')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={hf}
                        setFilters={setHf}
                        onReset={() => setHf(HF0)}
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('রোগীর নাম / ফোন / সমস্যা', 'Patient name / phone / problem') },
                            { name: 'period', type: 'select', showInToolbar: true, label: L('সময়', 'Time'), placeholder: L('সব সময়', 'All time'), options: [{ value: '7', label: L('গত ৭ দিন', 'Last 7 days') }, { value: '30', label: L('গত ৩০ দিন', 'Last 30 days') }, { value: '365', label: L('এই বছর', 'This year') }] },
                            { name: 'mode', type: 'select', label: L('কীভাবে', 'Mode'), placeholder: L('সব', 'All'), options: Object.entries(MODE_LABEL).map(([value, label]) => ({ value, label })) },
                        ]}
                    />
                    <DataTable
                        columns={[
                            { label: L('রোগী', 'Patient'), width: '200px' },
                            { label: L('কবে', 'When'), width: '150px' },
                            { label: L('কীভাবে', 'Mode'), width: '120px' },
                            { label: L('সমস্যা', 'Problem'), width: '240px' },
                            { label: L('প্রেসক্রিপশন', 'Prescription'), width: '120px' },
                            { label: L('কাজ', 'Actions'), width: '130px', className: 'text-right' },
                        ]}
                        data={htbl.data}
                        rowKey={(v) => v.id}
                        notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।', 'Nothing matches — change the filters above or tap "Clear all".')}
                        renderRow={(v) => {
                            const p = patientOf(v.patientId);
                            const to = v.apptId ? `${D}/consult/${v.apptId}` : `${D}/patients/${v.patientId}`;
                            return (
                                <DataTableRow key={v.id} className="cursor-pointer" onClick={() => nav(to)}>
                                    <DataTableCell>
                                        <div className="truncate font-medium">{p?.name}</div>
                                        <div className="text-xs text-muted">{digits(p?.phone || '')}</div>
                                    </DataTableCell>
                                    <DataTableCell className="text-xs text-muted">
                                        {fmtDate(v.at)} {fmtTime(v.at)}
                                    </DataTableCell>
                                    <DataTableCell className="text-xs">{MODE_LABEL[v.mode] || L('চেম্বার', 'Chamber')}</DataTableCell>
                                    <DataTableCell truncate className="text-xs">{v.complaint || '—'}</DataTableCell>
                                    <DataTableCell>{v.rxId ? <Badge tone="green">{L('Rx দেওয়া', 'Rx given')}</Badge> : <span className="text-xs text-muted">—</span>}</DataTableCell>
                                    <DataTableCell>
                                        <RowActions
                                            onView={() => nav(to)}
                                            items={[
                                                v.rxId && { key: 'rx', icon: FileText, label: L('প্রেসক্রিপশন', 'Prescription'), onSelect: () => nav(`${D}/rx/${v.rxId}`) },
                                                { key: 'pt', icon: Stethoscope, label: L('রোগীর পাতা', 'Patient page'), onSelect: () => nav(`${D}/patients/${v.patientId}`) },
                                            ]}
                                        />
                                    </DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        mobileCard={(v) => card(v)}
                        footer={<DataTablePagination type={htbl.type} meta={htbl.meta} page={htbl.page} setPage={htbl.setPage} perPage={htbl.perPage} onPerPageChange={htbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={htbl.loadMore} />}
                    />
                </>
            )}
            <div className={cx('space-y-2', tab === 'history' && history.length > 0 && 'hidden')}>
                {list.map((v) => {
                    const p = patientOf(v.patientId);
                    const to = v.apptId ? `${D}/consult/${v.apptId}` : `${D}/patients/${v.patientId}`;
                    return (
                        <Link key={v.id} to={to} className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-white p-3 hover:bg-slate-50">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">{v.mode === 'chamber' || !v.mode ? <Stethoscope className="h-5 w-5" /> : <Video className="h-5 w-5" />}</span>
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{p?.name}</div>
                                <div className="truncate text-xs text-muted">
                                    {fmtDate(v.at)} {fmtTime(v.at)} · {MODE_LABEL[v.mode] || L('চেম্বার', 'Chamber')} {v.complaint ? `· ${v.complaint}` : ''}
                                </div>
                            </div>
                            {v.rxId && <Badge tone="green">{L('Rx দেওয়া', 'Rx given')}</Badge>}
                            <span className="text-sm font-medium text-brand-700">{tab === 'active' ? L('খুলুন', 'Open') : L('দেখুন', 'View')}</span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </Link>
                    );
                })}
                {!list.length &&
                    (tab === 'active' ? (
                        <EmptyState icon={Stethoscope} title={L('এখন কাউকে দেখছেন না', 'Not seeing anyone now')} text={L('সিরিয়াল থেকে রোগী ডাকুন, অথবা এখনই নতুন রোগী দেখা শুরু করুন।', 'Call a patient from the queue, or start a new consultation now.')} actionLabel={L('নতুন রোগী দেখা', 'New consultation')} onAction={() => setPick(true)} />
                    ) : (
                        <EmptyState icon={Stethoscope} tone="slate" title={L('আগের কোনো দেখা নেই', 'No past consultations')} text={L('রোগী দেখা শেষ হলে এখানে জমা থাকবে।', 'Finished consultations are kept here.')} />
                    ))}
            </div>
            <PatientPicker
                open={pick}
                onClose={() => setPick(false)}
                title={L('নতুন রোগী দেখা — রোগী বাছুন', 'New consultation — pick a patient')}
                onPick={(pid) => {
                    const id = doc_addWalkIn({ doctorId: me.id, patientId: pid, status: 'in' });
                    nav(`${D}/consult/${id}`);
                }}
            />
        </div>
    );
}

const VITALS = [
    // [key, label, inputMode, unit, English label, English unit]
    ['bp', 'প্রেশার', 'text', 'BP', 'BP'],
    ['pulse', 'নাড়ি', 'numeric', '/min', 'Pulse'],
    ['temp', 'জ্বর', 'decimal', '°F', 'Temp'],
    ['spo2', 'অক্সিজেন', 'numeric', 'SpO₂ %', 'Oxygen'],
    ['weight', 'ওজন', 'decimal', 'কেজি', 'Weight', 'kg'],
    ['glucose', 'সুগার', 'decimal', 'mmol/L', 'Sugar'],
];

/** /doctor/consult/:apptId — Consultation + Video Workspace. */
/** One fresh workspace per appointment — "পরের রোগী" opens the next patient without carrying this one's form over. */
export function Workspace() {
    const { apptId } = useParams();
    return <WorkspaceFor key={apptId} />;
}

function WorkspaceFor() {
    const { apptId } = useParams();
    const nav = useNavigate();
    const { me, appointments, doc_visits, careCases, patientOf, prescriptions, doc_startVisit, doc_saveVisit, doc_sendChat, doc_finishAppointment, doc_setCallMode, notify, canPrescribe, doc_reports, medOf } = useDoc();
    const st = useStore();
    const appt = appointments.find((a) => a.id === apptId);
    const visit = doc_visits.find((v) => v.apptId === apptId);
    // Chamber: the doctor's job in the room is the prescription — open on it (vitals are inside the Rx pad too).
    const [tab, setTab] = useState(appt && appt.mode === 'chamber' ? 'rx' : appt?.mode === 'review' ? 'info' : 'video');
    const [issued, setIssued] = useState(null); // Rx just given → "পরের রোগী" panel in place of the pad
    const [mic, setMic] = useState(true);
    const [cam, setCam] = useState(true);
    const [msg, setMsg] = useState('');
    const [form, setForm] = useState(null);
    const [drawer, setDrawer] = useState(null); // 'chat' | 'case' — drawers over the pad, never a new page
    const [bigVideo, setBigVideo] = useState(false);

    useEffect(() => {
        if (appt && !visit) doc_startVisit(apptId);
    }, [appt, visit, apptId, doc_startVisit]);
    useEffect(() => {
        if (visit && !form) setForm({ complaint: visit.complaint, history: visit.history, notes: visit.notes, vitals: visit.vitals, attachments: visit.attachments || [] });
    }, [visit, form]);

    if (!appt) return <EmptyState icon={Video} title={st.L('এই সিরিয়াল পাওয়া যায়নি', 'Serial not found')} text={st.L('হয়তো বাতিল হয়েছে বা লিংক ভুল।', 'It may be cancelled or the link is wrong.')} actionLabel={st.L('সিরিয়ালে ফিরুন', 'Back to queue')} to={`${D}/queue`} />;
    // chamber: the patient is in the room — the pad is the whole job (owner: one door, no call screen)
    if (appt.mode === 'chamber' && appt.status !== 'done') return <Navigate to={`${D}/rx/new?appt=${appt.id}&patient=${appt.patientId}`} replace />;
    if (!visit || !form) return <p className="p-6 text-muted">{st.L('খোলা হচ্ছে…', 'Opening…')}</p>;

    const p = patientOf(appt.patientId);
    const cc = careCases.find((c) => c.id === appt.caseId);
    const online = appt.mode !== 'chamber';
    const review = appt.mode === 'review'; // async case review: written answer, no call
    const unpaid = online && !appt.paid;
    const L = st.L;
    const WHO = { provider: L('পল্লী চিকিৎসক', 'Rural provider'), pharmacy: L('ফার্মাসিস্ট (পাশে)', 'Pharmacist (beside)'), patient: L('রোগী', 'Patient') };
    const done = appt.status === 'done';
    const pastRx = prescriptions.filter((r) => r.patientId === p?.id && ['issued', 'dispensed'].includes(r.status));
    const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
    const save = (m) => doc_saveVisit(apptId, form, m);
    const send = (text) => {
        if (!text.trim()) return;
        doc_sendChat(apptId, text.trim());
        setMsg('');
    };
    const finish = async () => {
        // field test 2026-11-23: "শেষ" with medicines still on the pad lost the Rx silently — ask once (a visit may end
        // with advice only, so it is a question, not a block)
        const gaveRx = issued || prescriptions.some((r) => r.apptId === apptId && r.status !== 'draft');
        if (!gaveRx && !(await confirmAsk({ title: L('প্রেসক্রিপশন এখনো দেওয়া হয়নি', 'Prescription not given yet'), body: L('প্যাডে লেখা ওষুধ রোগীর কাছে যাবে না। আগে নিচে "প্রেসক্রিপশন দিন" চাপুন — না লাগলে এভাবেই শেষ করুন।', 'Medicines on the pad will not reach the patient. Tap "Give prescription" below first — or finish like this if not needed.'), confirmText: L('Rx ছাড়াই শেষ', 'Finish without Rx'), cancelText: L('ফিরে যাই', 'Go back') }))) return;
        save();
        doc_finishAppointment(apptId);
        nav(`${D}/queue`);
    };

    const audio = visit.callMode === 'audio';
    const videoPane = online && !review && (
        <Card className="overflow-hidden">
            {unpaid && <div className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{L('ফি এখনো দেননি — টাকা দিলে কল শুরু হবে (টাকা ছাড়া কল শুরু হয় না)।', 'Fee not paid yet — the call starts after payment (no call without payment).')}</div>}
            {!done && !audio && (
                <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <WifiOff className="h-4 w-4" /> {L('নেটওয়ার্ক দুর্বল হলে ভিডিও আটকে যায় — শুধু কথায় চালিয়ে যান', 'Video freezes on a weak network — continue with voice only')}
                    <button className="ml-auto h-11 rounded-full bg-amber-500 px-4 text-sm font-medium text-white" onClick={() => doc_setCallMode(apptId, 'audio')}>
                        {L('শুধু অডিও', 'Audio only')}
                    </button>
                </div>
            )}
            <div className="relative aspect-video bg-slate-900">
                <div className="absolute inset-0 grid place-items-center text-center text-slate-300">
                    {audio ? (
                        <div>
                            <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-brand-700/40 ring-8 ring-brand-700/20">
                                <Phone className="h-9 w-9" />
                            </div>
                            <div className="mt-3 text-sm">{p?.name} · {L('শুধু অডিও', 'Audio only')}</div>
                            <div className="mt-1 flex items-end justify-center gap-1">
                                {[3, 6, 4, 8, 5, 7, 3].map((h, i) => (
                                    <span key={i} className="w-1 animate-pulse rounded bg-brand-400" style={{ height: h * 3, animationDelay: `${i * 120}ms` }} />
                                ))}
                            </div>
                            <div className="mt-1 text-xs opacity-60">{done ? L('কল শেষ', 'Call ended') : L('কম ডেটা (~২০ KB/s) · ভিডিও বন্ধ', 'Low data (~20 KB/s) · video off')}</div>
                        </div>
                    ) : cam ? (
                        <div>
                            <UserRound className="mx-auto h-16 w-16 opacity-60" />
                            <div className="mt-2 text-sm">
                                {p?.name}
                                {visit.assist === 'provider' || (cc && /^p\d/.test(cc.openedBy || '')) ? L(' + পল্লী চিকিৎসক', ' + rural provider') : visit.assist === 'pharmacy' ? L(' + ফার্মাসিস্ট (দোকান থেকে)', ' + pharmacist (from the pharmacy)') : appt.join === 'sms' ? L(' (নিজের ফোনে)', ' (on own phone)') : ''}
                            </div>
                            <div className="text-xs opacity-60">{done ? L('কল শেষ', 'Call ended') : L(`যুক্ত আছেন · ${digits('04:12')} (ডেমো)`, `Connected · ${digits('04:12')} (demo)`)}</div>
                        </div>
                    ) : (
                        <VideoOff className="h-10 w-10" />
                    )}
                </div>
                {!audio && <div className="absolute bottom-2 right-2 h-16 w-24 rounded-lg bg-slate-700 text-center text-[10px] leading-[4rem] text-slate-300">{L('আপনি', 'You')}</div>}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-line p-2">
                <Button size="icon" variant={mic ? 'outline' : 'danger'} onClick={() => setMic(!mic)} aria-label={mic ? L('মাইক বন্ধ করুন', 'Mute mic') : L('মাইক চালু করুন', 'Unmute mic')} aria-pressed={!mic}>
                    {mic ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </Button>
                {!audio && (
                    <Button size="icon" variant={cam ? 'outline' : 'danger'} onClick={() => setCam(!cam)} aria-label={cam ? L('ক্যামেরা বন্ধ করুন', 'Turn camera off') : L('ক্যামেরা চালু করুন', 'Turn camera on')} aria-pressed={!cam}>
                        {cam ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
                    </Button>
                )}
                <Button variant="outline" disabled={done} onClick={() => doc_setCallMode(apptId, audio ? 'video' : 'audio')}>
                    {audio ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />} {audio ? L('ভিডিও', 'Video') : L('শুধু অডিও', 'Audio only')}
                </Button>
                {audio && (
                    <a
                        href={`tel:${p?.phone?.replace(/\D/g, '')}`}
                        onClick={() => notify(L(`ইন্টারনেট ছাড়া সাধারণ ফোন কল — ${digits(p?.phone || '')} (নম্বর লুকানো থাকবে)`, `Normal phone call without internet — ${digits(p?.phone || '')} (number stays hidden)`))}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm font-medium"
                    >
                        <PhoneCall className="h-4 w-4" /> {L('ফোন কল', 'Phone call')}
                    </a>
                )}
                <Button variant="danger" disabled={done} onClick={finish}>
                    <PhoneOff className="h-4 w-4" /> {L('কল শেষ', 'End call')}
                </Button>
            </div>
            {/* Phone: the doctor writes the Rx while still talking — one tap to the pad (the call bar stays on top). */}
            {!done && canPrescribe && (
                <div className="border-t border-line p-2 lg:hidden">
                    <Button className="w-full" onClick={() => setTab('rx')}>
                        <FileText className="h-4 w-4" /> {L('কথা চলতে চলতে Rx লিখুন', 'Write Rx while talking')}
                    </Button>
                </div>
            )}
        </Card>
    );
    // Phone, not on the call tab: a slim bar keeps the call in sight (who, live, back, end) — nothing hides the call.
    const callBar = online && !review && !done && tab !== 'video' && (
        <div className="sticky top-14 z-20 -mx-4 mb-2 flex items-center gap-2 bg-emerald-700 px-4 py-2 text-sm text-white lg:hidden">
            <span className="pulse-ring h-2 w-2 shrink-0 rounded-full bg-white" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{L('কল চলছে', 'On call')} · {p?.name} · {audio ? L('অডিও', 'Audio') : L('ভিডিও', 'Video')}</span>
            <button type="button" onClick={() => setTab('video')} className="min-h-9 rounded-full bg-white/15 px-3 text-xs font-medium">{L('ফিরুন', 'Back')}</button>
            <button type="button" onClick={finish} aria-label={L('কল শেষ করুন', 'End call')} className="grid h-9 w-9 place-items-center rounded-full bg-rose-600">
                <PhoneOff className="h-4 w-4" />
            </button>
        </div>
    );

    // Shared booking thread (patient / provider / pharmacy see the same messages); "তথ্য চাই" chips ask for readings.
    const chatPane = (
        <Card className="flex flex-col p-3">
            <SectionTitle>{L(`মেসেজ · ${{ provider: 'পল্লী চিকিৎসকের', pharmacy: 'ফার্মাসিস্টের' }[visit.assist] || 'রোগীর'} সাথে`, `Messages · with ${{ provider: 'rural provider', pharmacy: 'pharmacist' }[visit.assist] || 'patient'}`)}</SectionTitle>
            <ConsultChat apptId={apptId} role="doctor" />
            <a href={`#/room/${apptId}?as=${visit.assist || 'patient'}`} target="_blank" rel="noreferrer" className="mt-2 text-[11px] text-brand-700 underline">{L('ডেমো: অন্য পাশ থেকে খুলুন (রোগী / পল্লী চিকিৎসক / ফার্মেসি)', 'Demo: open from the other side (patient / rural provider / pharmacy)')}</a>
        </Card>
    );

    const clinicalPane = (
        <Card className="p-4">
            <SectionTitle
                action={
                    <Button variant="soft" onClick={() => save(L('সেভ হয়েছে', 'Saved'))}>
                        {L('সেভ', 'Save')}
                    </Button>
                }
            >
                {L('সমস্যা · ইতিহাস · vitals', 'Problem · history · vitals')}
            </SectionTitle>
            <div className="space-y-3">
                <Field label={<>{L('কী সমস্যা', 'Problem')} <span className="ml-1 text-[11px] font-normal text-muted">C/C</span></>}>
                    <Input value={form.complaint} onChange={(e) => set('complaint', e.target.value)} placeholder={L('জ্বর ৩ দিন, কাশি…', 'Fever 3 days, cough…')} />
                </Field>
                <Field label={L('আগের রোগ ও চলমান ওষুধ', 'Past illness & current medicines')}>
                    <textarea className="min-h-16 w-full rounded-xl border border-line bg-white p-3 text-[15px] outline-none focus:border-brand-500" value={form.history} onChange={(e) => set('history', e.target.value)} />
                </Field>
                <div className="grid grid-cols-3 gap-2">
                    {VITALS.map(([k, l, im, u, le, ue]) => (
                        <Field key={k} label={<>{L(l, le)} <span className="text-[11px] font-normal text-muted">{L(u, ue || u)}</span></>}>
                            <Input inputMode={im} value={form.vitals[k] || ''} onChange={(e) => set('vitals', { ...form.vitals, [k]: e.target.value })} />
                        </Field>
                    ))}
                </div>
                <div>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('ছবি / রিপোর্ট', 'Photos / reports')}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {form.attachments.map((a) => (
                            <Badge key={a}>
                                <Paperclip className="h-3 w-3" /> {a}
                            </Badge>
                        ))}
                        <Button variant="outline" onClick={() => set('attachments', [...form.attachments, `Photo_${form.attachments.length + 1}.jpg`])}>
                            <Plus className="h-4 w-4" /> {L('যোগ', 'Add')}
                        </Button>
                    </div>
                </div>
                <Field label={L('নোট', 'Notes')}>
                    <textarea className="min-h-16 w-full rounded-xl border border-line bg-white p-3 text-[15px] outline-none focus:border-brand-500" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
                </Field>
            </div>
        </Card>
    );

    const infoPane = (
        <Card className="p-4">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="truncate text-lg font-semibold">{p?.name}</div>
                    <div className="text-xs text-muted">
                        {ageSex(p)} · {digits(p?.phone || '')}
                    </div>
                </div>
                <LinkButton to={`${D}/patients/${p?.id}`} arrow>
                    {L('ইতিহাস', 'History')}
                </LinkButton>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
                {p?.allergies?.map((a) => (
                    <Badge key={a} tone="red">
                        {L('অ্যালার্জি', 'Allergy')}: {a}
                    </Badge>
                ))}
                {p?.chronic?.map((a) => (
                    <Badge key={a} tone="amber">
                        {a}
                    </Badge>
                ))}
                {!p?.allergies?.length && <Badge tone="green">{L('জানা অ্যালার্জি নেই', 'No known allergy')}</Badge>}
            </div>
            <div className="mt-3 text-sm">
                <div className="font-medium">{L('আগের প্রেসক্রিপশন', 'Past prescriptions')}</div>
                {pastRx.slice(0, 3).map((r) => (
                    <Link key={r.id} to={`${D}/rx/${r.id}`} className="flex min-h-11 items-center truncate text-xs text-slate-600 hover:text-brand-700">
                        <span className="truncate">
                            {fmtDate(r.issuedAt)} · {r.diagnosis || r.complaint} — {r.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(', ')}
                        </span>
                    </Link>
                ))}
                {!pastRx.length && <p className="text-xs text-muted">{L('নেই', 'None')}</p>}
                <div className="mt-2 font-medium">{L('রিপোর্ট', 'Reports')}</div>
                {doc_reports
                    .filter((r) => r.patientId === p?.id)
                    .map((r) => (
                        <div key={r.id} className="text-xs text-slate-600">
                            {r.name}: {r.result}
                        </div>
                    ))}
            </div>
        </Card>
    );

    const aiPane = (
        <div className="space-y-3">
            {/* the shared AI (ui/ai): this patient's earlier talks from the patient app / pharmacy + history, as a chat */}
            {p && (
                <button type="button" onClick={() => openAi({ topic: 'health', patientId: p.id, caseId: cc?.id })} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-violet-50 px-3 text-left text-sm font-medium text-violet-900 ring-1 ring-violet-200">
                    <Sparkles className="h-4 w-4 shrink-0" /> <span className="flex-1">{L('রোগীর আগের আলাপ ও ইতিহাস নিয়ে AI-র সঙ্গে কথা বলুন', 'Talk with AI about this patient\'s past chats and history')}</span>
                </button>
            )}
            <AiPanel input={{ complaint: form.complaint, history: form.history, vitals: form.vitals, patient: p }} onUse={(t) => set('notes', `${form.notes ? `${form.notes}\n` : ''}${t}`)} compact />
        </div>
    );
    // Next in this chamber's line (same order as the queue / the shop's desk: serial, came-back patients last).
    const nextUp = !online && appt.chamberId ? queueOf(st, me.id, appt.chamberId).find((a) => isWaiting(a) && a.id !== apptId) : null;
    // Online: the next paid call of today (soonest first) — finishing this one can go straight into it.
    const nextCall = online
        ? appointments
              .filter((a) => a.doctorId === me.id && a.id !== apptId && a.mode !== 'chamber' && a.paid && !['done', 'cancelled'].includes(a.status) && new Date(a.at).toDateString() === new Date().toDateString())
              .sort((a, b) => a.at.localeCompare(b.at))[0]
        : null;
    const leftToday = !online && appt.chamberId ? queueOf(st, me.id, appt.chamberId).filter((a) => isWaiting(a) && a.id !== apptId).length : 0;
    // ONE tap after the Rx: this patient done → next patient inside (SMS to the one 2 places behind, shop screen moves) →
    // their page opens. Online: finish the call here.
    const callNextHere = () => {
        save();
        if (appt.chamberId) st.ch_callNext(me.id, appt.chamberId, { by: 'ডাক্তার' });
        else doc_finishAppointment(apptId);
        if (nextUp) {
            setIssued(null);
            nav(`${D}/consult/${nextUp.id}`);
        } else nav(`${D}/queue`);
    };
    const afterIssue = issued && (
        <Card className="anim-rise space-y-3 border-emerald-300 p-4">
            <div className="flex items-center gap-3">
                <span className="anim-success grid h-12 w-12 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                    <CheckCircle2 className="h-7 w-7" />
                </span>
                <div className="min-w-0">
                    <div className="font-semibold">{L('প্রেসক্রিপশন দেওয়া হয়েছে', 'Prescription given')}</div>
                    <div className="text-xs text-muted">{appHolderOf(st, p?.id) ? L('রোগীর অ্যাপে চলে গেছে — ওষুধের সময় অ্যাপ মনে করাবে', 'Sent to the patient\'s app — the app will remind medicine times') : L('Rx কোড আর লিংক SMS-এ গেছে (১টা SMS)', 'Rx code and link sent by SMS (1 SMS)')} · {p?.name}</div>
                </div>
            </div>
            {online ? (
                nextCall ? (
                    <Button size="lg" className="w-full" onClick={() => (save(), doc_finishAppointment(apptId), nav(`${D}/consult/${nextCall.id}`))}>
                        <PhoneCall className="h-5 w-5" /> {L('দেখা শেষ — পরের কল', 'Done — next call')}: {patientOf(nextCall.patientId)?.name} · {fmtTime(nextCall.at)}
                    </Button>
                ) : (
                    <Button size="lg" className="w-full" onClick={finish}>
                        <CheckCircle2 className="h-5 w-5" /> {L('দেখা শেষ করুন', 'Finish consultation')}
                    </Button>
                )
            ) : nextUp ? (
                <Button size="lg" className="w-full" onClick={callNextHere}>
                    <PhoneCall className="h-5 w-5" /> {L('পরের রোগী ডাকুন — সিরিয়াল', 'Call next patient — serial')} {digits(nextUp.serial)} · {patientOf(nextUp.patientId)?.name}
                </Button>
            ) : (
                <Button size="lg" className="w-full" onClick={callNextHere}>
                    <CheckCircle2 className="h-5 w-5" /> {L('আজকের সবাই দেখা শেষ', 'All of today seen')}
                </Button>
            )}
            {!online && <p className="text-center text-xs text-muted">{leftToday ? L(`আরও ${digits(leftToday)} জন অপেক্ষায়`, `${digits(leftToday)} more waiting`) : L('অপেক্ষায় আর কেউ নেই', 'No one else waiting')}</p>}
            <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => nav(`${D}/rx/${issued}`)}>
                    <FileText className="h-4 w-4" /> {L('Rx দেখুন / প্রিন্ট', 'View / print Rx')}
                </Button>
                <Button variant="outline" onClick={() => setIssued(null)}>
                    {L('আরেকটা লিখুন', 'Write another')}
                </Button>
            </div>
        </Card>
    );
    const rxPane = afterIssue || (
        <RxBuilder
            embedded
            patientId={p?.id}
            apptId={apptId}
            caseId={appt.caseId}
            visit={{ complaint: form.complaint, vitals: form.vitals, history: form.history }}
            onDone={(id) => {
                save();
                notify(L('প্রেসক্রিপশন দেওয়া হয়েছে — Rx কোড রোগীর কাছে গেছে', 'Prescription given — Rx code sent to the patient'));
                setIssued(id);
                setTab('rx');
            }}
        />
    );

    // One base for every visit (owner 2026-11-18: "online hole new kisu mone na hoy … drawer open hobe new page a jate
    // jete na hoy"): the same prescription pad as the chamber. Online adds only a slim call strip on top; messages and
    // the case file open as drawers; patient info, vitals, history and ✨ AI are inside the pad itself.
    const unread = 0;
    const strip = online && (
        <Card className="mb-3 overflow-hidden">
            {unpaid && <div className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{L('ফি এখনো দেননি — টাকা দিলে কল শুরু করুন।', 'Fee not paid yet — start the call after payment.')}</div>}
            <div className="flex flex-wrap items-center gap-2 p-2">
                {!review && (
                    <button type="button" onClick={() => setBigVideo((o) => !o)} aria-label={bigVideo ? L('ভিডিও ছোট করুন', 'Shrink video') : L('ভিডিও বড় করুন', 'Enlarge video')} className="relative grid h-14 w-20 shrink-0 place-items-center rounded-lg bg-slate-900 text-slate-300">
                        {audio ? <Phone className="h-5 w-5" /> : cam ? <UserRound className="h-6 w-6 opacity-70" /> : <VideoOff className="h-5 w-5" />}
                        {!done && <span className="pulse-ring absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />}
                    </button>
                )}
                <div className="min-w-0 flex-1 text-sm">
                    <div className="truncate font-medium">{review ? L('লিখে কেস দেখা', 'Written case review') : done ? L('কল শেষ', 'Call ended') : L(`কল চলছে · ${audio ? 'অডিও' : 'ভিডিও'}`, `On call · ${audio ? 'audio' : 'video'}`)}</div>
                    <div className="truncate text-xs text-muted">
                        {p?.name}
                        {visit.assist ? ` + ${WHO[visit.assist]}` : ''}
                    </div>
                </div>
                {!review && !done && (
                    <>
                        <Button size="icon" variant={mic ? 'outline' : 'danger'} onClick={() => setMic(!mic)} aria-label={mic ? L('মাইক বন্ধ করুন', 'Mute mic') : L('মাইক চালু করুন', 'Unmute mic')}>
                            {mic ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                        </Button>
                        <Button size="icon" variant="outline" onClick={() => doc_setCallMode(apptId, audio ? 'video' : 'audio')} aria-label={audio ? L('ভিডিও চালু', 'Turn video on') : L('শুধু অডিও', 'Audio only')} title={audio ? L('ভিডিও চালু', 'Turn video on') : L('শুধু অডিও (কম নেট)', 'Audio only (low data)')}>
                            {audio ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
                        </Button>
                    </>
                )}
                <Button variant="outline" size="sm" onClick={() => setDrawer('chat')}>
                    <Send className="h-4 w-4" /> {L('মেসেজ', 'Messages')}{unread ? ` (${digits(unread)})` : ''}
                </Button>
                {cc && (
                    <Button variant="outline" size="sm" onClick={() => setDrawer('case')}>
                        <FileText className="h-4 w-4" /> {L('কেস', 'Case')}
                    </Button>
                )}
                {!review && !done && (
                    <Button variant="danger" size="sm" onClick={finish}>
                        <PhoneOff className="h-4 w-4" /> {L('শেষ', 'End')}
                    </Button>
                )}
            </div>
            {bigVideo && !review && <div className="border-t border-line">{videoPane}</div>}
        </Card>
    );

    return (
        <div>
            <PageHeader
                title={online ? (review ? 'কেস দেখা' : 'অনলাইনে রোগী দেখা') : 'রোগী দেখা'}
                en={online ? (review ? 'Case review' : 'Online consult') : 'Consultation'}
                subtitle={`${p?.name} · ${MODE_LABEL[appt.mode] || appt.mode} · ${fmtTime(appt.at)}${cc ? ` · ${L('কেস', 'Case')} ${cc.id}` : ''}`}
                primary={
                    done ? (
                        <Button variant="outline" disabled>
                            <CheckCircle2 className="h-4 w-4" /> {L('দেখা শেষ', 'Finished')}
                        </Button>
                    ) : (
                        { label: L('দেখা শেষ করুন', 'Finish consultation'), icon: CheckCircle2, onClick: finish }
                    )
                }
            />
            {strip}
            {/* the follow-up brief lives in the pad (patient line "আগেরবার" + a warning line) — no second card here */}
            <div id="consult-pad">{rxPane}</div>

            <DetailDrawer open={drawer === 'chat'} onClose={() => setDrawer(null)} title={L('মেসেজ', 'Messages')} subtitle={L(`${{ provider: 'পল্লী চিকিৎসকের', pharmacy: 'ফার্মাসিস্টের' }[visit.assist] || 'রোগীর'} সাথে`, `With ${{ provider: 'rural provider', pharmacy: 'pharmacist' }[visit.assist] || 'patient'}`)}>
                {chatPane}
            </DetailDrawer>
            {cc && (
                <DetailDrawer open={drawer === 'case'} onClose={() => setDrawer(null)} title={`${L('কেস', 'Case')} ${cc.id}`} subtitle={L('যিনি পাঠিয়েছেন তাঁর তথ্য, ছবি, রিপোর্ট', 'Sender\'s info, photos, reports')}>
                    <CasePackage cc={cc} />
                </DetailDrawer>
            )}
        </div>
    );
}
