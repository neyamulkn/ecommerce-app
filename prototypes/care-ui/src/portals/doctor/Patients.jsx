import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Search, UserPlus, FileText, Stethoscope, Paperclip, Plus, X, ChevronRight, BellRing, Users, Phone } from 'lucide-react';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, FormPopover, Input, PageHeader, SectionTitle, StatusBadge, useUndoToast } from '../../ui/kit';
import { digits as fmtDigits, fmtDate, fmtNum, fmtTime } from '../../lib/format';
import { D, useDoc, ageSex, PRIORITY, MODE_LABEL } from './lib';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';

const RX_MAP = { dispensed: { bn: 'ওষুধ দেওয়া হয়েছে', en: 'Dispensed', tone: 'blue' } };
const FU_METHOD_BN = { notification: 'অ্যাপ', message: 'SMS', ai: 'AI', doctor: 'ডাক্তার' };
const FU_METHOD_EN = { notification: 'App', message: 'SMS', ai: 'AI', doctor: 'Doctor' };
import { PatientPicker } from './common';
import VitalsCard from '../../ui/VitalsCard';
import AdherenceCard from './AdherenceCard';
import { StartJourney } from './Journeys';
import { typeOf } from '../../lib/journey';
import { OUTCOME } from '../../lib/outcome';
import { useStore } from '../../mock/store';

export default function Patients() {
    const nav = useNavigate();
    const { me, patients, appointments, prescriptions, L } = useDoc();

    const [scope, setScope] = useState('mine');
    const [add, setAdd] = useState(false);
    const seen = new Set([...appointments.filter((a) => a.doctorId === me.id).map((a) => a.patientId), ...prescriptions.filter((r) => r.doctorId === me.id).map((r) => r.patientId)]);
    // card header filters (core DataTableFilters) + paging (useLocalTable) — a doctor's list grows to thousands
    const PF0 = { search: '', cond: '' };
    const [pf, setPf] = useState(PF0);
    const q = pf.search;
    const qDigits = q.replace(/\D/g, '');
    // last time this doctor saw the patient (a visit or an Rx) and how many Rx — for the table and the sort
    const lastSeen = {};
    const rxCount = {};
    for (const a of appointments) if (a.doctorId === me.id && (!lastSeen[a.patientId] || a.at > lastSeen[a.patientId])) lastSeen[a.patientId] = a.at;
    for (const r of prescriptions)
        if (r.doctorId === me.id) {
            rxCount[r.patientId] = (rxCount[r.patientId] || 0) + 1;
            if (!lastSeen[r.patientId] || r.at > lastSeen[r.patientId]) lastSeen[r.patientId] = r.at;
        }
    const conds = [...new Set(patients.flatMap((p) => p.chronic || []))];
    const list = patients
        .filter((p) => scope === 'all' || seen.has(p.id))
        .filter((p) => !pf.cond || (pf.cond === '__allergy' ? p.allergies?.length : (p.chronic || []).includes(pf.cond)))
        .filter((p) => !q || (qDigits && p.phone.replace(/\D/g, '').includes(qDigits)) || p.name.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => String(lastSeen[b.id] || '').localeCompare(String(lastSeen[a.id] || '')));
    const tbl = useLocalTable(list, { perPage: 25, resetOn: [pf, scope] });
    const open = (p) => nav(`${D}/patients/${p.id}`);
    const tags = (p) => (
        <div className="flex flex-wrap gap-1">
            {p.chronic?.map((c) => (
                <Badge key={c} tone="amber">
                    {c}
                </Badge>
            ))}
            {p.allergies?.map((a) => (
                <Badge key={a} tone="red">
                    {a}
                </Badge>
            ))}
        </div>
    );

    return (
        <div>
            <PageHeader title="রোগী" en="Patients" subtitle={L('ফোন নম্বর বা নাম দিয়ে খুঁজুন', 'Search by phone number or name')} primary={{ label: L('নতুন রোগী', 'New patient'), icon: UserPlus, onClick: () => setAdd(true) }} />
            <ChipTabs
                value={scope}
                onChange={setScope}
                items={[
                    { value: 'mine', label: L('আমার রোগী', 'My patients'), count: fmtNum(seen.size) },
                    { value: 'all', label: L('সব রোগী', 'All patients') },
                ]}
            />
            {/* the same card header + full-width table + paging + row actions as every list (core /admin/crm/leads) */}
            <div data-tour="doc-patient-list">
                <DataTableFilters
                    variant="dropdown"
                    title={scope === 'mine' ? L('আমার রোগী', 'My patients') : L('সব রোগী', 'All patients')}
                    className="mb-3"
                    manual={false}
                    debounceMs={200}
                    filters={pf}
                    setFilters={setPf}
                    onReset={() => setPf(PF0)}
                    fields={[
                        { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('01XXX-XXXXXX বা নাম', '01XXX-XXXXXX or name') },
                        { name: 'cond', type: 'select', showInToolbar: true, label: L('রোগ', 'Condition'), placeholder: L('সব রোগী', 'All patients'), options: [...conds.map((c) => ({ value: c, label: c })), { value: '__allergy', label: L('অ্যালার্জি আছে', 'Has allergy') }] },
                    ]}
                />
                <DataTable
                    columns={[
                        { label: L('রোগী', 'Patient'), width: '240px' },
                        { label: L('রোগ / অ্যালার্জি', 'Conditions / allergies'), width: '240px' },
                        { label: L('শেষ দেখা', 'Last seen'), width: '120px' },
                        { label: L('প্রেসক্রিপশন', 'Prescriptions'), width: '110px' },
                        { label: L('কাজ', 'Actions'), width: '130px', className: 'text-right' },
                    ]}
                    data={tbl.data}
                    rowKey={(p) => p.id}
                    notFoundMessage={scope === 'mine' ? L('“সব রোগী” ট্যাবে খুঁজে দেখুন, বা নতুন রোগী যোগ করুন।', 'Try the “All patients” tab, or add a new patient.') : L('নম্বর ঠিক আছে কিনা দেখুন, বা নতুন রোগী যোগ করুন।', 'Check the number, or add a new patient.')}
                    renderRow={(p) => (
                        <DataTableRow key={p.id} className="cursor-pointer" onClick={() => open(p)}>
                            <DataTableCell>
                                <div className="flex items-center gap-2.5">
                                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800">{p.name[0]}</span>
                                    <div className="min-w-0">
                                        <div className="truncate font-medium">{p.name}</div>
                                        <div className="text-xs text-muted">
                                            {fmtDigits(p.phone)} · {ageSex(p)}
                                        </div>
                                    </div>
                                </div>
                            </DataTableCell>
                            <DataTableCell>{tags(p)}</DataTableCell>
                            <DataTableCell className="text-xs text-muted">{lastSeen[p.id] ? fmtDate(lastSeen[p.id]) : '—'}</DataTableCell>
                            <DataTableCell>{rxCount[p.id] ? L(`${fmtNum(rxCount[p.id])}টা`, fmtNum(rxCount[p.id])) : '—'}</DataTableCell>
                            <DataTableCell>
                                <RowActions
                                    onView={() => open(p)}
                                    items={[
                                        { key: 'rx', icon: FileText, label: L('প্রেসক্রিপশন লিখুন', 'Write prescription'), onSelect: () => nav(`${D}/rx/new?patient=${p.id}`) },
                                        p.phone && { key: 'call', icon: Phone, label: L('কল', 'Call'), onSelect: () => window.open(`tel:${p.phone}`) },
                                    ]}
                                />
                            </DataTableCell>
                        </DataTableRow>
                    )}
                    mobileCard={(p) => (
                        <Link to={`${D}/patients/${p.id}`} className="lift flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-card">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-50 font-semibold text-brand-800">{p.name[0]}</span>
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{p.name}</div>
                                <div className="text-xs text-muted">
                                    {fmtDigits(p.phone)} · {ageSex(p)}
                                </div>
                                <div className="mt-1">{tags(p)}</div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-slate-400" />
                        </Link>
                    )}
                    footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                />
            </div>
            <PatientPicker open={add} onClose={() => setAdd(false)} title={L('নতুন রোগী', 'New patient')} onPick={(id) => nav(`${D}/patients/${id}`)} />
        </div>
    );
}

export function PatientTimeline() {
    const { id } = useParams();
    const nav = useNavigate();
    const { me, patientOf, prescriptions, doc_visits, doc_reports, followups, appointments, doctorOf, medOf, doc_updatePatient, doc_addReport, doc_addWalkIn, notify, canPrescribe, L } = useDoc();
    const p = patientOf(id);
    const [rep, setRep] = useState({ name: '', result: '' });
    const [startJ, setStartJ] = useState(false);
    const st = useDoc();
    const journey = (st.cj_journeys || []).find((j) => j.doctorId === me.id && j.patientId === id && j.status === 'active');
    const undoToast = useUndoToast();
    if (!p) return <EmptyState icon={Users} title={L('রোগী পাওয়া যায়নি', 'Patient not found')} text={L('হয়তো মুছে ফেলা হয়েছে বা লিংক ভুল।', 'It may have been deleted, or the link is wrong.')} actionLabel={L('রোগীর লিস্ট', 'Patient list')} to={`${D}/patients`} />;

    const rxs = prescriptions.filter((r) => r.patientId === id);
    const events = [
        ...doc_visits.filter((v) => v.patientId === id).map((v) => ({ at: v.at, type: 'visit', v })),
        ...rxs.map((r) => ({ at: r.issuedAt || new Date().toISOString(), type: 'rx', r })),
        ...doc_reports.filter((r) => r.patientId === id).map((r) => ({ at: r.at, type: 'report', r })),
        ...followups.filter((f) => f.patientId === id).map((f) => ({ at: `${f.due}T09:00:00`, type: 'fu', f })),
        ...appointments.filter((a) => a.patientId === id && a.status !== 'done' && new Date(a.at) > new Date()).map((a) => ({ at: a.at, type: 'appt', a })),
    ].sort((a, b) => b.at.localeCompare(a.at));

    const startConsult = () => {
        const existing = appointments.find((a) => a.patientId === id && a.doctorId === me.id && ['waiting', 'confirmed', 'in'].includes(a.status));
        const apptId = existing?.id || doc_addWalkIn({ doctorId: me.id, patientId: id, status: 'in' });
        nav(`${D}/consult/${apptId}`);
    };

    const addTag = (field, val) => {
        if (!val) return;
        doc_updatePatient(id, { [field]: [...(p[field] || []), val] });
        notify(field === 'allergies' ? L('অ্যালার্জি যোগ — Rx safety check-এ ধরা পড়বে', 'Allergy added — the Rx safety check will catch it') : L('যোগ হয়েছে', 'Added'));
    };
    const removeTag = (field, x) => {
        const before = p[field] || [];
        doc_updatePatient(id, { [field]: before.filter((a) => a !== x) });
        undoToast(L(`${x} বাদ দেওয়া হলো`, `${x} removed`), () => doc_updatePatient(id, { [field]: before }));
    };

    return (
        <div className="space-y-4">
            <PageHeader
                title={p.name}
                subtitle={`${ageSex(p)} · ${fmtDigits(p.phone)}${p.weight ? ` · ${fmtDigits(p.weight)} ${L('কেজি', 'kg')}` : ''}${p.memberCode ? ` · ${p.memberCode}` : ''}`}
                actions={
                    <>
                        <Button variant="outline" onClick={() => nav(`${D}/rx/new?patient=${id}`)}>
                            <FileText className="h-4 w-4" /> {canPrescribe ? L('নতুন প্রেসক্রিপশন', 'New prescription') : L('নতুন পরামর্শপত্র', 'New advice slip')}
                        </Button>
                        {journey ? (
                            <Button variant="soft" onClick={() => nav(`${D}/followups/j/${journey.id}`)}>
                                {typeOf(journey).icon} {L('চলমান চিকিৎসা', 'Ongoing care')}
                            </Button>
                        ) : (
                            <Button variant="outline" onClick={() => setStartJ(true)}>
                                <BellRing className="h-4 w-4" /> {L('চলমান চিকিৎসা শুরু', 'Start ongoing care')}
                            </Button>
                        )}
                    </>
                }
                primary={{ label: L('রোগী দেখা শুরু', 'Start consultation'), icon: Stethoscope, onClick: startConsult }}
            />

            {/* Readings from network pharmacies — the doctor sees the trend without asking the patient */}
            {startJ && <StartJourney patient={p} open onClose={() => setStartJ(false)} />}
            <VitalsCard patientId={id} className="mb-3" />
            <AdherenceCard patientId={id} />
            <div className="grid gap-3 sm:grid-cols-3">
                <TagCard title={L('অ্যালার্জি', 'Allergies')} tone="red" items={p.allergies} addTitle={L('অ্যালার্জি যোগ', 'Add allergy')} addLabel={L('ওষুধ / গ্রুপ (যেমন Penicillin, Sulfa, NSAID)', 'Medicine / group (e.g. Penicillin, Sulfa, NSAID)')} onAdd={(v) => addTag('allergies', v)} onRemove={(x) => removeTag('allergies', x)} />
                <TagCard title={L('দীর্ঘমেয়াদি রোগ', 'Chronic conditions')} tone="amber" items={p.chronic} addTitle={L('দীর্ঘমেয়াদি রোগ যোগ', 'Add chronic condition')} addLabel={L('যেমন Hypertension, Asthma, CKD', 'e.g. Hypertension, Asthma, CKD')} onAdd={(v) => addTag('chronic', v)} onRemove={(x) => removeTag('chronic', x)} />
                <Card className="p-4">
                    <SectionTitle
                        action={
                            <FormPopover
                                title={L('রিপোর্ট যোগ', 'Add report')}
                                placement="bottom-end"
                                saveText={L('সেভ', 'Save')}
                                saveDisabled={!rep.name.trim()}
                                onOpenChange={(o) => !o && setRep({ name: '', result: '' })}
                                onSave={() => {
                                    doc_addReport({ patientId: id, ...rep, file: `${rep.name}.pdf` });
                                    setRep({ name: '', result: '' });
                                }}
                                trigger={({ ref, props }) => (
                                    <Button ref={ref} {...props} size="icon" variant="ghost" aria-label={L('রিপোর্ট যোগ', 'Add report')}>
                                        <Plus className="h-4 w-4" />
                                    </Button>
                                )}
                            >
                                <div className="space-y-3">
                                    <Field label={L('টেস্ট', 'Test')}>
                                        <Input autoFocus value={rep.name} onChange={(e) => setRep({ ...rep, name: e.target.value })} placeholder="CBC, RBS…" />
                                    </Field>
                                    <Field label={L('ফলাফল / নোট', 'Result / note')}>
                                        <Input value={rep.result} onChange={(e) => setRep({ ...rep, result: e.target.value })} />
                                    </Field>
                                    <Button type="button" variant="outline" className="w-full" onClick={() => notify(L('ক্যামেরা/ফাইল থেকে ছবি — আসল অ্যাপে আপলোড হবে', 'Photo from camera/file — uploads in the real app'))}>
                                        <Paperclip className="h-4 w-4" /> {L('ছবি / PDF সংযুক্ত', 'Attach photo / PDF')}
                                    </Button>
                                </div>
                            </FormPopover>
                        }
                    >
                        {L('রিপোর্ট', 'Reports')}
                    </SectionTitle>
                    <div className="text-sm">
                        {doc_reports
                            .filter((r) => r.patientId === id)
                            .map((r) => (
                                <button key={r.id} className="flex min-h-11 w-full items-center gap-2 text-left hover:text-brand-700" onClick={() => notify(L(`${r.file || r.name} খোলা হচ্ছে (ডেমো)`, `Opening ${r.file || r.name} (demo)`))}>
                                    <Paperclip className="h-3.5 w-3.5 shrink-0" /> {r.name} — <span className="truncate text-muted">{r.result}</span>
                                </button>
                            ))}
                        {!doc_reports.some((r) => r.patientId === id) && <span className="text-sm text-muted">{L('নেই', 'None')}</span>}
                    </div>
                </Card>
            </div>

            <Card className="p-4">
                <SectionTitle>{L('রোগীর ইতিহাস', 'Patient history')}</SectionTitle>
                <ol className="relative ml-3 space-y-4 border-l border-line pl-5">
                    {events.map((e, i) => (
                        <li key={i} className="relative">
                            <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-brand-600 ring-4 ring-white" />
                            <div className="text-xs text-muted">
                                {fmtDate(e.at)} {e.type !== 'fu' && fmtTime(e.at)}
                            </div>
                            {e.type === 'visit' && (
                                <div>
                                    <div className="font-medium">
                                        {L('দেখা হয়েছে', 'Seen')} — {doctorOf(e.v.doctorId)?.name} {e.v.mode === 'video' && <Badge tone="blue">{L('ভিডিও', 'Video')}</Badge>}
                                    </div>
                                    <div className="text-sm text-slate-600">{e.v.complaint}</div>
                                    <div className="text-xs text-muted">
                                        {Object.entries(e.v.vitals || {})
                                            .filter(([, v]) => v)
                                            .map(([k, v]) => `${k.toUpperCase()} ${v}`)
                                            .join(' · ')}
                                    </div>
                                </div>
                            )}
                            {e.type === 'rx' && (
                                <Link to={`${D}/rx/${e.r.id}`} className="block rounded-xl border border-line p-2.5 hover:bg-slate-50">
                                    <div className="flex flex-wrap items-center gap-2 font-medium">
                                        {e.r.kind === 'recommendation' ? L('পরামর্শপত্র', 'Advice slip') : L('প্রেসক্রিপশন', 'Prescription')} {e.r.code && <span className="font-mono text-xs">{e.r.code}</span>}
                                        <StatusBadge status={e.r.status} map={RX_MAP} />
                                        {OUTCOME[e.r.outcome?.kind] && <Badge tone={OUTCOME[e.r.outcome.kind].tone}>{OUTCOME[e.r.outcome.kind].done}</Badge>}
                                    </div>
                                    <div className="text-xs text-muted">
                                        {doctorOf(e.r.doctorId)?.name} · {e.r.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(', ')}
                                    </div>
                                </Link>
                            )}
                            {e.type === 'report' && (
                                <div className="text-sm">
                                    <Paperclip className="mr-1 inline h-3.5 w-3.5" />
                                    <b>{L('রিপোর্ট', 'Report')}:</b> {e.r.name} — {e.r.result}
                                </div>
                            )}
                            {e.type === 'fu' && (
                                <div className="flex flex-wrap items-center gap-1 text-sm">
                                    <BellRing className="h-3.5 w-3.5" />
                                    <b>{L('ফলো-আপ', 'Follow-up')}</b> ({L(FU_METHOD_BN[e.f.method], FU_METHOD_EN[e.f.method]) || e.f.method}) — {e.f.status === 'answered' ? `${PRIORITY[e.f.priority]?.dot} ${e.f.answer}` : <StatusBadge status={e.f.status} />}
                                </div>
                            )}
                            {e.type === 'appt' && (
                                <div className="text-sm">
                                    📅 <b>{L('সামনে দেখা', 'Upcoming visit')}</b> — {doctorOf(e.a.doctorId)?.name} · {MODE_LABEL[e.a.mode] || e.a.mode}
                                </div>
                            )}
                        </li>
                    ))}
                    {!events.length && <li className="text-sm text-muted">{L('এখনো কোনো রেকর্ড নেই', 'No records yet')}</li>}
                </ol>
            </Card>

        </div>
    );
}

function TagCard({ title, tone, items = [], onAdd, onRemove, addTitle, addLabel }) {
    const { L } = useStore();
    const [val, setVal] = useState('');
    return (
        <Card className="p-4">
            <SectionTitle
                action={
                    <FormPopover
                        title={addTitle}
                        placement="bottom-end"
                        saveText={L('যোগ করুন', 'Add')}
                        saveDisabled={!val.trim()}
                        onOpenChange={(o) => !o && setVal('')}
                        onSave={() => {
                            onAdd(val.trim());
                            setVal('');
                        }}
                        trigger={({ ref, props }) => (
                            <Button ref={ref} {...props} size="icon" variant="ghost" aria-label={addTitle}>
                                <Plus className="h-4 w-4" />
                            </Button>
                        )}
                    >
                        <Field label={addLabel}>
                            <Input autoFocus value={val} onChange={(e) => setVal(e.target.value)} />
                        </Field>
                    </FormPopover>
                }
            >
                {title}
            </SectionTitle>
            <div className="flex flex-wrap gap-1.5">
                {items.map((x) => (
                    <button key={x} type="button" onClick={() => onRemove(x)} aria-label={L(`${x} বাদ দিন`, `Remove ${x}`)} className="inline-flex min-h-11 items-center">
                        <Badge tone={tone}>
                            {x}
                            <X className="h-3 w-3" />
                        </Badge>
                    </button>
                ))}
                {!items.length && <span className="text-sm text-muted">{L('নেই', 'None')}</span>}
            </div>
        </Card>
    );
}
