import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileText, Search, Plus, Printer, Share2, Send, Store, Download, ScanLine, Trash2, Pencil, MessageSquare, LayoutTemplate } from 'lucide-react';
import { ActionMenu, Badge, Button, Card, CheckRow, ChipTabs, EmptyState, Field, FormPopover, Input, LinkButton, PageHeader, Segmented, SectionTitle, StatusBadge, confirmAsk } from '../../ui/kit';
import { cx, digits, fmtDate, fmtTime } from '../../lib/format';
import { D, useDoc } from './lib';
import { QrCode, RxPaper, Toggle } from './common';
import { appHolderOf } from '../../lib/contact';
import { walletOf } from '../../lib/smsWallet';
import { rxFullText, rxSmsText } from '../../mock/slices/doctor';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';

// wa.me wants the number with the country code (01XXXXXXXXX → 8801XXXXXXXXX); opens on the doctor's own phone — free
const waLink = (phone, text) => `https://wa.me/${String(phone || '').replace(/\D/g, '').replace(/^0/, '880')}?text=${encodeURIComponent(text)}`;

const RX_MAP = { dispensed: { bn: 'ওষুধ দেওয়া হয়েছে', en: 'Dispensed', tone: 'blue' }, recommendation: { bn: 'পরামর্শপত্র', en: 'Recommendation', tone: 'violet' } };

export default function Prescriptions() {
    const nav = useNavigate();
    const { me, prescriptions, patientOf, medOf, canPrescribe, doc_deleteRx, notify, L } = useDoc();
    const [tab, setTab] = useState(canPrescribe ? 'issued' : 'recommendation');
    const mine = prescriptions.filter((r) => r.doctorId === me.id);
    const by = (s) => mine.filter((r) => (s === 'issued' ? ['issued', 'dispensed'].includes(r.status) : r.status === s));
    const tabs = canPrescribe
        ? [
              { value: 'issued', label: L('দেওয়া হয়েছে', 'Issued'), count: digits(by('issued').length) },
              { value: 'draft', label: L('খসড়া', 'Drafts'), count: digits(by('draft').length) },
              { value: 'templates', label: L('টেমপ্লেট', 'Templates') },
          ]
        : [
              { value: 'recommendation', label: L('আমার পরামর্শপত্র', 'My recommendations'), count: digits(by('recommendation').length) },
              { value: 'templates', label: L('টেমপ্লেট', 'Templates') },
          ];
    // "আগেরবার কী দিয়েছিলেন?" — one box: patient name / phone, medicine (brand or generic), or diagnosis.
    // card header filters (core DataTableFilters) + paging — the search box is the same "আগেরবার কী দিয়েছিলেন?" one
    const RF0 = { search: '', period: '', state: '' };
    const [rf, setRf] = useState(RF0);
    const q = rf.search;
    const qq = q.trim().toLowerCase();
    const qDigits = qq.replace(/\D/g, '');
    const hit = (r) => {
        if (!qq) return true;
        const p = patientOf(r.patientId);
        if (qDigits.length >= 4 && (p?.phone || '').replace(/\D/g, '').includes(qDigits)) return true;
        const meds = r.items.flatMap((i) => [i.name, medOf(i.medicineId)?.brand, medOf(i.medicineId)?.generic]);
        return [p?.name, r.diagnosis, r.code, ...meds].some((x) => String(x || '').toLowerCase().includes(qq));
    };
    const all = tab === 'templates' ? [] : by(tab);
    const inPeriod = (r) => !rf.period || Date.now() - new Date(r.issuedAt || r.at || 0).getTime() <= Number(rf.period) * 864e5;
    const list = all.filter(hit).filter(inPeriod).filter((r) => !rf.state || r.status === rf.state);
    const tbl = useLocalTable(list, { perPage: 25, resetOn: [rf, tab] });
    const delRx = async (r) => (await confirmAsk({ title: L('মুছে ফেলবেন?', 'Delete?'), body: L(`${patientOf(r.patientId)?.name || ''} — এটি আর ফেরত আনা যাবে না।`, `${patientOf(r.patientId)?.name || ''} — this cannot be undone.`), confirmText: L('হ্যাঁ, মুছুন', 'Yes, delete'), tone: 'danger' })) && doc_deleteRx(r.id);
    const issuedAll = by('issued');
    const newLabel = canPrescribe ? L('নতুন প্রেসক্রিপশন', 'New prescription') : L('নতুন পরামর্শপত্র', 'New recommendation');

    return (
        <div>
            <PageHeader
                title={canPrescribe ? 'প্রেসক্রিপশন' : 'পরামর্শপত্র'}
                en={canPrescribe ? 'Prescriptions' : 'Recommendations'}
                subtitle={L('Rx কোড + QR দিয়ে যেকোনো ফার্মেসি (রোগীর অনুমতিতে) খুলতে পারে', 'Any pharmacy can open it with the Rx code + QR (with the patient\'s consent)')}
                actions={
                    <Button variant="outline" onClick={() => notify(L('কাগজের প্রেসক্রিপশন স্ক্যান (AI অ্যাড-অন): ছবি → লেখা পড়া → ডাক্তার মিলিয়ে নেবেন', 'Paper prescription scan (AI add-on): photo → text read → doctor checks'))}>
                        <ScanLine className="h-4 w-4" /> {L('স্ক্যান', 'Scan')}
                    </Button>
                }
                primary={{ label: newLabel, icon: Plus, onClick: () => nav(`${D}/rx/new`) }}
            />
            <ChipTabs items={tabs} value={tab} onChange={setTab} />
            {tab === 'templates' ? (
                <Templates key={me.id} />
            ) : !all.length ? (
                <EmptyState
                    icon={FileText}
                    title={tab === 'draft' ? L('কোনো খসড়া নেই', 'No drafts') : canPrescribe ? L('এখনো কোনো প্রেসক্রিপশন দেননি', 'No prescriptions yet') : L('এখনো কোনো পরামর্শপত্র নেই', 'No recommendations yet')}
                    text={L('রোগী দেখে লিখলে এখানে জমা থাকবে, রোগীর ফোনেও যাবে।', 'What you write after seeing a patient is kept here and goes to the patient\'s phone.')}
                    actionLabel={newLabel}
                    to={`${D}/rx/new`}
                />
            ) : (
                <>
                    {/* the same card header + full-width table + paging + row actions as every list (core /admin/crm/leads) */}
                    <DataTableFilters
                        variant="dropdown"
                        title={tab === 'issued' ? L(`মোট ${digits(issuedAll.length)}টা · ${digits(new Set(issuedAll.map((r) => r.patientId)).size)} জন রোগী`, `Total ${digits(issuedAll.length)} · ${digits(new Set(issuedAll.map((r) => r.patientId)).size)} patients`) : tab === 'draft' ? L('খসড়া', 'Drafts') : L('পরামর্শপত্র', 'Recommendations')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={rf}
                        setFilters={setRf}
                        onReset={() => setRf(RF0)}
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('রোগীর নাম / ফোন, ওষুধ বা রোগ', 'Patient name / phone, medicine or diagnosis') },
                            { name: 'period', type: 'select', showInToolbar: true, label: L('সময়', 'Time'), placeholder: L('সব সময়', 'All time'), options: [{ value: '7', label: L('গত ৭ দিন', 'Last 7 days') }, { value: '30', label: L('গত ৩০ দিন', 'Last 30 days') }, { value: '365', label: L('এই বছর', 'This year') }] },
                            ...(tab === 'issued' ? [{ name: 'state', type: 'select', label: L('ফার্মেসি', 'Pharmacy'), placeholder: L('সব', 'All'), options: [{ value: 'issued', label: L('এখনো ওষুধ নেয়নি', 'Not dispensed yet') }, { value: 'dispensed', label: L('ওষুধ দেওয়া হয়েছে', 'Dispensed') }] }] : []),
                        ]}
                    />
                    <DataTable
                        columns={[
                            { label: L('রোগী', 'Patient'), width: '190px' },
                            { label: L('রোগ', 'Diagnosis'), width: '170px' },
                            { label: L('ওষুধ', 'Medicines'), width: '260px' },
                            { label: L('তারিখ', 'Date'), width: '110px' },
                            { label: L('অবস্থা', 'Status'), width: '170px' },
                            { label: L('কাজ', 'Actions'), width: '150px', className: 'text-right' },
                        ]}
                        data={tbl.data}
                        rowKey={(r) => r.id}
                        notFoundMessage={L('কিছু পাওয়া যায়নি — অন্য বানান, ফোনের শেষ ৪ সংখ্যা বা ওষুধের জেনেরিক নাম দিয়ে দেখুন।', 'Nothing found — try another spelling, the last 4 digits of the phone or the generic name.')}
                        renderRow={(r) => {
                            const p = patientOf(r.patientId);
                            const editable = r.status !== 'issued' && r.status !== 'dispensed';
                            const isDraft = editable && r.status !== 'recommendation';
                            const go = () => nav(isDraft ? `${D}/rx/new?draft=${r.id}` : `${D}/rx/${r.id}`);
                            return (
                                <DataTableRow key={r.id} className="cursor-pointer" onClick={go}>
                                    <DataTableCell>
                                        <div className="truncate font-medium">{p?.name}</div>
                                        {!isDraft && <div className="font-mono text-xs text-muted">{r.code}</div>}
                                    </DataTableCell>
                                    <DataTableCell truncate className="text-xs font-medium">{r.diagnosis || '—'}</DataTableCell>
                                    <DataTableCell truncate className="text-xs text-muted">{r.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(' · ')}</DataTableCell>
                                    <DataTableCell className="text-xs">{r.issuedAt ? fmtDate(r.issuedAt) : '—'}</DataTableCell>
                                    <DataTableCell>
                                        <div className="flex flex-wrap gap-1">
                                            <StatusBadge status={r.status} map={RX_MAP} />
                                            {(r.access || []).length > 0 && <Badge tone="blue">{digits(r.access.length)} {L('ফার্মেসি', 'pharmacy')}</Badge>}
                                        </div>
                                    </DataTableCell>
                                    <DataTableCell>
                                        {isDraft ? (
                                            <RowActions onView={go} viewLabel={L('খুলে লিখুন', 'Open & edit')} viewIcon={Pencil} items={[{ key: 'del', icon: Trash2, label: L('মুছে ফেলুন', 'Delete'), danger: true, onSelect: () => delRx(r) }]} />
                                        ) : (
                                            <RowActions
                                                onView={go}
                                                items={[
                                                    canPrescribe && { key: 'new', icon: Plus, label: L('এই রোগীর নতুন প্রেসক্রিপশন', 'New prescription for this patient'), hint: L('লেখার পাতায় "আগের মতো" দিয়ে একই ওষুধ', 'Same medicines with "As before" on the pad'), onSelect: () => nav(`${D}/rx/new?patient=${r.patientId}`) },
                                                    { key: 'pt', icon: FileText, label: L('রোগীর পাতা', 'Patient page'), onSelect: () => nav(`${D}/patients/${r.patientId}`) },
                                                    editable && { key: 'del', icon: Trash2, label: L('মুছে ফেলুন', 'Delete'), danger: true, onSelect: () => delRx(r) },
                                                ]}
                                            />
                                        )}
                                    </DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                        mobileCard={(r) => {
                        const p = patientOf(r.patientId);
                        const editable = r.status !== 'issued' && r.status !== 'dispensed';
                        const isDraft = editable && r.status !== 'recommendation';
                        return (
                            <Card key={r.id} className="flex items-start gap-2 p-3">
                                <Link to={isDraft ? `${D}/rx/new?draft=${r.id}` : `${D}/rx/${r.id}`} className="block min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate font-medium">{p?.name}</span>
                                        {!isDraft && <span className="font-mono text-xs font-semibold">{r.code}</span>}
                                    </div>
                                    {r.diagnosis && <div className="mt-0.5 truncate text-xs font-medium text-ink">{r.diagnosis}</div>}
                                    <div className="mt-0.5 truncate text-xs text-muted">{r.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(' · ')}</div>
                                    <div className="mt-2 flex flex-wrap gap-1">
                                        <StatusBadge status={r.status} map={RX_MAP} />
                                        {r.issuedAt && <Badge>{fmtDate(r.issuedAt)}</Badge>}
                                        {r.caseId && <Badge tone="violet">{r.caseId}</Badge>}
                                        {(r.access || []).length > 0 && <Badge tone="blue">{L(`${digits(r.access.length)}টি ফার্মেসি দেখেছে`, `Seen by ${digits(r.access.length)} pharmacy`)}</Badge>}
                                    </div>
                                </Link>
                                {editable && (
                                    <ActionMenu
                                        label={L('আরও কাজ', 'More actions')}
                                        items={[
                                            { key: 'edit', label: L('খুলে লিখুন', 'Open & edit'), icon: Pencil, onSelect: () => nav(`${D}/rx/new?draft=${r.id}`) },
                                            { key: 'del', label: L('মুছে ফেলুন', 'Delete'), icon: Trash2, danger: true, confirm: { title: L('মুছে ফেলবেন?', 'Delete?'), body: L(`${p?.name || ''} — এটি আর ফেরত আনা যাবে না।`, `${p?.name || ''} — this cannot be undone.`), confirmText: L('হ্যাঁ, মুছুন', 'Yes, delete') }, onSelect: () => doc_deleteRx(r.id) },
                                        ]}
                                    />
                                )}
                            </Card>
                        );
                        }}
                    />
                </>
            )}
        </div>
    );
}

function Templates() {
    const { me, canPrescribe, medOf, doc_templates, doc_deleteTemplate, doc_layouts, doc_saveLayout, doctorOf, L } = useDoc();
    const [layout, setLayout] = useState(doc_layouts[me.id] || { paper: 'A5', header: me.name, sub: me.degrees, chamber: '', footer: '', accent: 'teal', showQr: true, showLogo: false });
    const [previewChamber, setPreviewChamber] = useState(me.chambers?.[0]?.id);
    const sample = {
        code: 'DEMO42', status: 'issued', chamberId: previewChamber, kind: canPrescribe ? 'prescription' : 'recommendation', issuedAt: new Date().toISOString(),
        complaint: 'জ্বর ৩ দিন', diagnosis: 'Viral fever', vitals: { bp: '120/80', temp: '101°F' }, tests: ['CBC'], advice: 'প্রচুর পানি পান করুন', followUpDays: 5,
        items: [{ medicineId: 1, name: 'Napa 500', generic: 'Paracetamol', dose: '1 Tablet', perDay: 3, timing: 'খাবারের পরে', days: 5, qty: 15, unit: 'Tablet' }],
    };
    const myTpl = doc_templates.filter((t) => t.doctorId === me.id);
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
                <SectionTitle>{L('প্যাডের ডিজাইন', 'Pad design')}</SectionTitle>
                <div className="space-y-3">
                    <Field label={L('কাগজের মাপ', 'Paper size')}>
                        <Segmented options={[{ value: 'A5', label: L('A5 (ছোট)', 'A5 (small)') }, { value: 'A4', label: L('A4 (বড়)', 'A4 (large)') }]} value={layout.paper} onChange={(v) => setLayout({ ...layout, paper: v })} />
                    </Field>
                    <Field label={L('উপরে নাম', 'Name at top')}>
                        <Input value={layout.header} onChange={(e) => setLayout({ ...layout, header: e.target.value })} />
                    </Field>
                    <Field label={L('ডিগ্রি / BMDC লাইন', 'Degrees / BMDC line')}>
                        <Input value={layout.sub} onChange={(e) => setLayout({ ...layout, sub: e.target.value })} />
                    </Field>
                    <Field label={L('চেম্বার / সময়', 'Chamber / hours')} hint={L('প্রেসক্রিপশন যে চেম্বারে লেখেন, সেই চেম্বারের নাম-ঠিকানা-সময় নিজে বসে। জায়গা না জানলে এই লেখা বসবে।', 'The chamber where you write the Rx fills its name, address and hours by itself. If the place is unknown, this text is used.')}>
                        <Input value={layout.chamber} onChange={(e) => setLayout({ ...layout, chamber: e.target.value })} />
                    </Field>
                    <Field label={L('নিচের লেখা', 'Footer text')}>
                        <Input value={layout.footer} onChange={(e) => setLayout({ ...layout, footer: e.target.value })} />
                    </Field>
                    <Field label={L('রং', 'Colour')}>
                        <Segmented
                            options={[{ value: 'teal', label: L('সবুজ', 'Green') }, { value: 'violet', label: L('বেগুনি', 'Purple') }, { value: 'amber', label: L('কমলা', 'Orange') }, { value: 'slate', label: L('ধূসর', 'Grey') }]}
                            value={layout.accent}
                            onChange={(v) => setLayout({ ...layout, accent: v })}
                        />
                    </Field>
                    {/* own printed pad per chamber: header left blank (it is on the paper already), only the writing prints */}
                    <div className="rounded-xl bg-slate-50 p-3">
                        <div className="text-sm font-medium">{L('কোন চেম্বারে নিজের ছাপানো প্যাড ব্যবহার করেন?', 'Chambers where you use your own printed pad')}</div>
                        <p className="text-xs text-muted">{L('টিক দিলে সেই চেম্বারের প্রেসক্রিপশনে মাথার অংশ ছাপা হবে না — ওপরে খালি জায়গা থাকবে, শুধু লেখা প্রিন্ট হবে।', 'When ticked, the header is not printed for that chamber — space is left at the top and only the writing prints.')}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {(me.chambers || []).filter((c) => !c.online && !/^online$/i.test(c.name)).map((c) => {
                                const on = (layout.padChambers || []).includes(c.id);
                                return (
                                    <button key={c.id} type="button" aria-pressed={on} onClick={() => setLayout({ ...layout, padChambers: on ? (layout.padChambers || []).filter((x) => x !== c.id) : [...(layout.padChambers || []), c.id] })} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', on ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                        {on ? '✓ ' : ''}{c.name}
                                    </button>
                                );
                            })}
                        </div>
                        {(layout.padChambers || []).length > 0 && (
                            <Field label={L('ওপরে কত জায়গা খালি থাকবে (মিমি)', 'Blank space at top (mm)')} hint={L('প্যাডের ছাপানো মাথা যতটা লম্বা — সাধারণত ৩৫–৫০ মিমি', 'As tall as the printed pad header — usually 35–50 mm')} className="mt-2">
                                <Segmented options={[30, 40, 50, 60].map((n) => ({ value: n, label: `${n}` }))} value={Number(layout.padTopMm) || 40} onChange={(v) => setLayout({ ...layout, padTopMm: v })} />
                            </Field>
                        )}
                        {(layout.padChambers || []).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1 text-xs">
                                <span className="text-muted">{L('নমুনা দেখুন:', 'Preview:')}</span>
                                {(me.chambers || []).filter((c) => !c.online && !/^online$/i.test(c.name)).map((c) => (
                                    <button key={c.id} type="button" onClick={() => setPreviewChamber(c.id)} className={cx('min-h-9 rounded-full px-2.5 ring-1', previewChamber === c.id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>{c.name}</button>
                                ))}
                            </div>
                        )}
                    </div>
                    <Toggle checked={layout.showQr} onChange={(v) => setLayout({ ...layout, showQr: v })} label={L('QR + Rx কোড দেখান', 'Show QR + Rx code')} />
                    <Toggle checked={layout.showLogo} onChange={(v) => setLayout({ ...layout, showLogo: v })} label={L('লোগো দেখান', 'Show logo')} />
                    <Button className="w-full" onClick={() => doc_saveLayout(me.id, layout)}>
                        {L('সেভ', 'Save')}
                    </Button>
                </div>
            </Card>
            <div className="space-y-4">
                <div>
                    <div className="mb-2 text-sm font-semibold">{L('দেখতে যেমন হবে', 'How it will look')}</div>
                    <RxPaper rx={sample} layout={layout} doctor={doctorOf(me.id)} patient={{ name: 'নমুনা রোগী', age: 30, sex: 'M', allergies: [] }} medOf={medOf} />
                </div>
                <Card className="p-4">
                    <SectionTitle action={<LinkButton to={`${D}/rx/new`} arrow>{L('লেখার পাতা', 'Rx pad')}</LinkButton>}>{L('ওষুধের টেমপ্লেট', 'Medicine templates')}</SectionTitle>
                    <div className="space-y-2">
                        {myTpl.map((t) => (
                            <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-line p-3">
                                <div className="min-w-0">
                                    <div className="font-medium">{t.name}</div>
                                    <div className="truncate text-xs text-muted">{t.items.map((i) => medOf(i.medicineId)?.brand).join(' · ')}</div>
                                </div>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label={L(`${t.name} টেমপ্লেট মুছুন`, `Delete template ${t.name}`)}
                                    onClick={async () => {
                                        if (await confirmAsk({ title: L(`“${t.name}” টেমপ্লেট মুছবেন?`, `Delete template “${t.name}”?`), confirmText: L('হ্যাঁ, মুছুন', 'Yes, delete'), tone: 'danger' })) doc_deleteTemplate(t.id);
                                    }}
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        ))}
                        {!myTpl.length && <EmptyState compact icon={LayoutTemplate} title={L('কোনো টেমপ্লেট নেই', 'No templates')} text={L('প্রেসক্রিপশন লেখার সময় “টেমপ্লেট হিসেবে সেভ” চাপলে এখানে আসবে।', 'Tap “Save as template” while writing a prescription and it appears here.')} />}
                    </div>
                </Card>
            </div>
        </div>
    );
}

/** /doctor/rx/:id — Rx Code + QR card, output and sharing. */
export function RxView() {
    const { id } = useParams();
    const nav = useNavigate();
    const { prescriptions, patientOf, doctorOf, medOf, doc_layouts, networkPharmacies, grantRxAccess, notify, me } = useDoc();
    const rx = prescriptions.find((r) => r.id === id);
    const [pharm, setPharm] = useState('shifa');
    // the patient's say (BMDC/DGHS: an Rx goes to a pharmacy only with the patient's consent; the patient picks the shop).
    // Practical (owner: no heavy consent layers): the doctor asks in the room and ticks; the patient's app shows where it went.
    const [agreed, setAgreed] = useState(false);
    const usedBefore = (phId) => (prescriptions || []).some((x) => x.patientId === rx?.patientId && ((x.dispenseLog || []).some((d) => d.pharmacyId === phId) || (x.access || []).some((a) => a.grantee === phId)));
    const [channel, setChannel] = useState('whatsapp');
    const [phone, setPhone] = useState('');
    const st = useDoc();
    const L = st.L;
    if (!rx) return <EmptyState icon={FileText} title={L('প্রেসক্রিপশন পাওয়া যায়নি', 'Prescription not found')} text={L('লিংক ভুল বা মুছে ফেলা হয়েছে।', 'Wrong link or it was deleted.')} actionLabel={L('সব প্রেসক্রিপশন', 'All prescriptions')} to={`${D}/rx`} />;
    const p = patientOf(rx.patientId);
    const doc = doctorOf(rx.doctorId);
    const issued = ['issued', 'dispensed'].includes(rx.status);
    const pharmName = (gid) => networkPharmacies.find((x) => x.id === gid)?.name || gid;
    // how it already reached the patient (newest first): app notice / SMS / SMS that could not go
    const onApp = !!appHolderOf(st, rx.patientId);
    const smsEmpty = walletOf(st, `doc:${rx.doctorId}`).empty;
    const sent = [
        ...(st.ch_pushes || []).filter((m) => m.ref === rx.id && m.kind === 'rx').map((m) => ({ at: m.at, t: L('অ্যাপে গেছে', 'Sent to app') })),
        ...(st.sales_smsLog || []).filter((m) => m.ref === rx.id && m.kind === 'rx').map((m) => ({ at: m.at, t: m.status === 'blocked' ? L('SMS যায়নি — SMS শেষ ছিল', 'SMS not sent — no SMS left') : L(`SMS গেছে (${digits(m.phone || '')})`, `SMS sent (${digits(m.phone || '')})`) })),
    ].sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const sentLine = sent.length ? L(`আগে: ${sent[0].t} · ${fmtTime(sent[0].at)}`, `Earlier: ${sent[0].t} · ${fmtTime(sent[0].at)}`) : L('এখনো পাঠানো হয়নি', 'Not sent yet');

    return (
        <div className="space-y-4">
            <PageHeader
                title={rx.kind === 'recommendation' ? 'পরামর্শপত্র' : issued ? 'প্রেসক্রিপশন দেওয়া হয়েছে' : 'প্রেসক্রিপশন খসড়া'}
                en={rx.kind === 'recommendation' ? 'Recommendation' : issued ? 'Prescription issued' : 'Prescription draft'}
                subtitle={`${p?.name} · ${doc?.name}`}
                actions={
                    <ActionMenu
                        label={L('প্রিন্ট ও শেয়ার', 'Print & share')}
                        items={[
                            { key: 'print', label: L(`প্রিন্ট (${doc_layouts[rx.doctorId]?.paper || 'A5'})`, `Print (${doc_layouts[rx.doctorId]?.paper || 'A5'})`), icon: Printer, onSelect: () => window.print() },
                            { key: 'pdf', label: 'PDF', icon: Download, onSelect: () => notify(L('PDF তৈরি হয়েছে (ডেমো) — আসল অ্যাপে ডাউনলোড হবে', 'PDF created (demo) — the real app will download it')) },
                            { key: 'img', label: L('ছবি হিসেবে শেয়ার', 'Share as image'), icon: Share2, onSelect: () => notify(L('প্রেসক্রিপশনের ছবি তৈরি — WhatsApp/Messenger-এ শেয়ার করা যাবে', 'Prescription image ready — share on WhatsApp/Messenger')) },
                            issued && { key: 'match', label: L('কোন ফার্মেসিতে ওষুধ আছে', 'Which pharmacy has the medicines'), icon: Store, onSelect: () => nav(`${D}/pharmacy?rx=${rx.id}`) },
                        ]}
                    />
                }
                primary={!issued && rx.doctorId === me.id ? { label: L('খুলে লিখুন', 'Open & edit'), icon: Pencil, onClick: () => nav(`${D}/rx/new?draft=${rx.id}`) } : undefined}
            />
            {issued && (
                <Card className="flex flex-col items-center gap-4 border-emerald-200 bg-emerald-50/60 p-4 sm:flex-row">
                    <QrCode code={rx.code} size={128} />
                    <div className="flex-1 text-center sm:text-left">
                        <div className="text-xs text-muted">{L('Rx কোড', 'Rx code')}</div>
                        <div className="font-mono text-3xl font-bold tracking-widest">{rx.code}</div>
                        <div className="mt-1 text-sm text-slate-600">
                            {fmtDate(rx.issuedAt)} {fmtTime(rx.issuedAt)} · {L(`${digits(rx.items.length)}টি ওষুধ`, `${digits(rx.items.length)} medicines`)}
                        </div>
                        <p className="mt-1 text-xs text-muted">{L('ফার্মেসি শুধু Rx কোড / QR / ফোন + OTP দিয়ে খুলতে পারবে — নাম দিয়ে নয়।', 'A pharmacy can open it only with the Rx code / QR / phone + OTP — not by name.')}</p>
                    </div>
                    <div data-tour="rx-send" className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-1">
                        {/* It already went by itself when issued (app → free notice, no app → one short SMS). This is only for
                            "again": lost it, wants WhatsApp, or a family member's number. Owner 2026-11-23. */}
                        <FormPopover
                            title={L('আবার পাঠান', 'Send again')}
                            placement="bottom-end"
                            onOpenChange={(o) => o && (setChannel(onApp ? 'app' : 'whatsapp'), setPhone(p?.phone || ''))}
                            saveText={
                                <>
                                    <MessageSquare className="h-4 w-4" /> {L('পাঠান', 'Send')}
                                </>
                            }
                            saveDisabled={channel === 'sms' && smsEmpty}
                            onSave={() => {
                                if (channel === 'whatsapp') {
                                    window.open(waLink(phone, rxFullText(rx, doc)), '_blank', 'noopener');
                                    return notify(L('WhatsApp খুলেছে — আপনার ফোন থেকে যাবে (ফ্রি)', 'WhatsApp opened — it goes from your phone (free)'));
                                }
                                st.doc_resendRx(rx.id, channel, phone);
                            }}
                            trigger={({ ref, props }) => (
                                <Button ref={ref} {...props}>
                                    <Send className="h-4 w-4" /> {L('আবার পাঠান', 'Send again')}
                                </Button>
                            )}
                        >
                            <p className="mb-2 text-xs text-muted">{sentLine}</p>
                            <p className="mb-2 text-sm font-medium">{p?.name}</p>
                            <Segmented options={[...(onApp ? [{ value: 'app', label: L('অ্যাপ', 'App') }] : []), { value: 'whatsapp', label: 'WhatsApp' }, { value: 'sms', label: 'SMS' }]} value={channel} onChange={setChannel} />
                            {channel !== 'app' && <Input className="mt-3" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-label={L('কোন নম্বরে', 'To which number')} placeholder={L('কোন নম্বরে (পরিবারের কারো হলে বদলান)', 'To which number (change for a family member)')} />}
                            <p className="mt-3 whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm">“{channel === 'whatsapp' ? rxFullText(rx, doc) : channel === 'sms' ? rxSmsText(rx, doc) : `${doc?.name}: আপনার প্রেসক্রিপশন (${rx.code})`}”</p>
                            <p className="mt-2 text-xs text-muted">
                                {channel === 'whatsapp' ? L('আপনার ফোনের WhatsApp থেকে যাবে — খরচ নেই, পুরো নিয়ম লেখা থাকে', 'Goes from your phone\'s WhatsApp — free, with full instructions') : channel === 'app' ? L('অ্যাপে খবর — খরচ নেই', 'App notice — free') : smsEmpty ? L('SMS শেষ — WhatsApp-এ পাঠান বা কাগজ দিন (প্রোফাইল → SMS-এ কিনুন)', 'No SMS left — send on WhatsApp or give paper (Profile → buy SMS)') : L('১টা SMS — আপনার SMS থেকে কাটবে', '1 SMS — taken from your SMS balance')}
                            </p>
                        </FormPopover>
                        <FormPopover
                            title={L('ফার্মেসিতে পাঠান', 'Send to pharmacy')}
                            placement="bottom-end"
                            saveText={
                                <>
                                    <Store className="h-4 w-4" /> {L('পাঠান', 'Send')}
                                </>
                            }
                            saveDisabled={!agreed}
                            onSave={() => {
                                grantRxAccess(rx.id, pharm, 'doctor');
                                setAgreed(false);
                                notify(L(`${pharmName(pharm)}-এ পাঠানো হয়েছে — রোগী অ্যাপে দেখবেন কোথায় গেছে`, `Sent to ${pharmName(pharm)} — the patient sees where it went in the app`));
                            }}
                            trigger={({ ref, props }) => (
                                <Button ref={ref} {...props} variant="outline">
                                    <Store className="h-4 w-4" /> {L('ফার্মেসিতে পাঠান', 'Send to pharmacy')}
                                </Button>
                            )}
                        >
                            <div className="-mx-1 max-h-56 overflow-y-auto">
                                {/* the patient's own shop first (where they bought before), then the rest */}
                                {[...networkPharmacies].sort((a, b) => Number(usedBefore(b.id)) - Number(usedBefore(a.id))).map((ph) => (
                                    <CheckRow key={ph.id} radio name="rx-pharm" value={ph.id} checked={pharm === ph.id} onChange={() => setPharm(ph.id)} label={ph.name} hint={`${usedBefore(ph.id) ? L('রোগী আগে এখান থেকে কিনেছেন · ', 'Patient bought here before · ') : ''}${ph.area}${ph.open ? '' : L(' · বন্ধ', ' · closed')}`} />
                                ))}
                            </div>
                            <label className="mt-3 flex min-h-11 items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900 ring-1 ring-amber-200">
                                <input type="checkbox" className="mt-0.5 h-5 w-5" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                                <span>{L('রোগী এই ফার্মেসিতে পাঠাতে রাজি (জিজ্ঞেস করেছি)', 'Patient agrees to send to this pharmacy (I asked)')}</span>
                            </label>
                            <p className="mt-2 text-xs text-muted">{L('শুধু এই প্রেসক্রিপশন যায়, রোগীর বাকি ইতিহাস নয়। রোগী অ্যাপে দেখবেন কোথায় গেছে; অন্য দোকান থেকেও কিনতে পারবেন।', 'Only this prescription goes, not the rest of the history. The patient sees where it went in the app and can still buy elsewhere.')}</p>
                        </FormPopover>
                    </div>
                </Card>
            )}
            <RxPaper rx={rx} layout={doc_layouts[rx.doctorId]} doctor={doc} patient={p} medOf={medOf} />
            {(rx.access || []).length > 0 && (
                <Card className="p-4">
                    <SectionTitle>{L('কে কে দেখেছে', 'Who has seen it')}</SectionTitle>
                    {rx.access.map((a, i) => (
                        <div key={i} className="py-1 text-sm">
                            {pharmName(a.grantee)} — {fmtDate(a.at)} {fmtTime(a.at)} {a.once ? L('(একবারের অনুমতি)', '(one-time access)') : ''}
                        </div>
                    ))}
                </Card>
            )}
        </div>
    );
}
