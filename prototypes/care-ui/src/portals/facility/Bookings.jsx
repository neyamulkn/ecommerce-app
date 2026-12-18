// Booking inbox — every booking shows ONE next button (accept → sample taken → sent to lab → report).
// Bookings come from the patient app, a pharmacy counter or a doctor's prescription — all the same record (pat_labBookings).
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Home as HomeIcon, Building2, Droplet, Phone, Inbox, Paperclip, ClipboardList, FlaskConical, FileText, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { LAB_STEPS, LAB_TESTS, DEMO_VALUES } from '../../mock/slices/patient';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, PageHeader, Select } from '../../ui/kit';
import { cx, digits, fmtDate, taka } from '../../lib/format';
import { facilityById, sourceOf } from '../../lib/facilities';
import { orgAccess } from '../../mock/slices/orgStaff';

/** status → the one action the front desk takes next. */
// perm = who may press it (orgStaff ORG_ROLES.facility). "রিপোর্ট দিন" = sign → only a pathologist / the owner-doctor.
export const NEXT_STEP = {
    booked: { todo: 'নতুন বুকিং — বুকিং নিন', btn: 'বুকিং নিন', perm: 'accept', who: 'রিসেপশন' },
    assigned: { todo: 'নমুনা নেওয়া বাকি', btn: 'নমুনা নেওয়া হলো', perm: 'sample', who: 'টেকনোলজিস্ট' },
    collected: { todo: 'ল্যাবে পাঠাতে হবে', btn: 'ল্যাবে পাঠানো হলো', perm: 'sample', who: 'টেকনোলজিস্ট' },
    processing: { todo: 'রিপোর্ট দিতে হবে', btn: 'রিপোর্ট যাচাই করে সই দিন', perm: 'sign_report', who: 'প্যাথলজিস্ট' },
};

export const labBookings = (st, facId) => (st.pat_labBookings || []).filter((b) => b.labId === facId).sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.at.localeCompare(b.at));

const stepBn = (k) => LAB_STEPS.find(([x]) => x === k)?.[1] || (k === 'cancelled' ? 'বাতিল' : k);

/** "12–15.5" + value → low / high / ok (anything else → ok; the pathologist reads it anyway). */
const flagOf = (v, ref) => {
    const m = String(ref || '').match(/([\d.]+)\s*[–-]\s*([\d.]+)/);
    const n = Number(v);
    if (!m || Number.isNaN(n)) return 'ok';
    return n < Number(m[1]) ? 'low' : n > Number(m[2]) ? 'high' : 'ok';
};

/**
 * The real report (no invented values): for each test the lab types the values (rows = that test's parameters with
 * unit + normal range) or attaches the machine's PDF. Sign is enabled only when every test has one or the other.
 */
function ResultForm({ b, onDone }) {
    const st = useStore();
    const me = (st.org_members?.facility || []).find((m) => m.id === st.org_active?.facility);
    const tmpl = (t) => (DEMO_VALUES[t] || [{ k: 'ফলাফল / মন্তব্য', unit: '', ref: '' }]).map((r) => ({ k: r.k, unit: r.unit, ref: r.ref, v: '' }));
    const [rows, setRows] = useState(() => Object.fromEntries(b.tests.map((t) => [t, tmpl(t)])));
    const [files, setFiles] = useState({});
    const done = (t) => files[t] || rows[t].every((r) => String(r.v).trim() !== '');
    const ready = b.tests.every(done);
    const set = (t, i, v) => setRows({ ...rows, [t]: rows[t].map((r, j) => (j === i ? { ...r, v } : r)) });
    const sign = () => {
        const results = Object.fromEntries(b.tests.filter((t) => !files[t]).map((t) => [t, rows[t].map((r) => ({ ...r, v: Number.isNaN(Number(r.v)) ? r.v : Number(r.v), flag: flagOf(r.v, r.ref) }))]));
        st.pat_advanceLab(b.id, { results, files, signedBy: me?.name || 'প্যাথলজিস্ট' });
        onDone();
    };
    return (
        <div className="mt-3 space-y-3 rounded-2xl bg-canvas p-3 ring-1 ring-line">
            {b.tests.map((t) => (
                <div key={t}>
                    <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{LAB_TESTS.find((x) => x.code === t)?.name || t}</span>
                        <label className="inline-flex min-h-9 cursor-pointer items-center gap-1 text-xs font-medium text-brand-700">
                            <Paperclip className="h-3.5 w-3.5" /> {files[t] ? files[t] : 'PDF যুক্ত করুন'}
                            <input type="file" accept="application/pdf,image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && setFiles({ ...files, [t]: e.target.files[0].name })} />
                        </label>
                    </div>
                    {!files[t] && (
                        <div className="grid gap-2 sm:grid-cols-2">
                            {rows[t].map((r, i) => (
                                <Field key={r.k} label={`${r.k}${r.unit ? ` (${r.unit})` : ''}`} hint={r.ref ? `স্বাভাবিক ${r.ref}` : undefined}>
                                    <Input value={r.v} inputMode={r.ref ? 'decimal' : 'text'} onChange={(e) => set(t, i, e.target.value)} />
                                </Field>
                            ))}
                        </div>
                    )}
                </div>
            ))}
            <div className="flex flex-wrap gap-2">
                <Button disabled={!ready} onClick={sign}>যাচাই করে সই দিন{me ? ` — ${me.name}` : ''}</Button>
                <Button variant="ghost" onClick={onDone}>পরে</Button>
            </div>
            {!ready && <p className="text-xs text-muted">প্রতিটা টেস্টে মান লিখুন, অথবা মেশিনের PDF যুক্ত করুন — তবেই সই করা যাবে।</p>}
        </div>
    );
}

export default function Bookings() {
    const st = useStore();
    const acc = orgAccess(st, 'facility');
    const fac = facilityById(st, st.fc_current);
    const [sp, setSp] = useSearchParams();
    const tab = sp.get('tab') || 'open';
    const all = labBookings(st, fac?.id);
    const patientOf = (id) => st.patients.find((p) => p.id === id);
    const pharmacyName = (id) => (id === 'shifa' ? 'Shifa Pharmacy' : st.networkPharmacies.find((p) => p.id === id)?.name || id);
    const list = all.filter((b) => (tab === 'open' ? NEXT_STEP[b.status] : tab === 'done' ? ['ready', 'cancelled'].includes(b.status) : b.status === tab));
    // who can go to a home: the lab's technologists (and the pathologist / owner if needed)
    const ORDER = { technologist: 0, pathologist: 1, owner: 2 };
    const collectors = (st.org_members?.facility || []).filter((m) => m.active !== false && m.role in ORDER).sort((a, b) => ORDER[a.role] - ORDER[b.role]);
    const [tech, setTech] = useState({});
    const [signing, setSigning] = useState(null);

    return (
        <div className="mx-auto max-w-4xl space-y-4">
            <PageHeader title="বুকিং" en="Bookings" subtitle="প্রতিটা বুকিংয়ে একটাই বাটন — পরের ধাপ" />
            <HowItWorks
                id="facility-bookings"
                steps={[
                    { icon: ClipboardList, t: 'বুকিং গ্রহণ' },
                    { icon: FlaskConical, t: 'নমুনা → ল্যাব' },
                    { icon: FileText, t: 'রিপোর্টে সই' },
                    { icon: CheckCircle2, t: 'রোগী পেল' },
                ]}
                note="নীল ব্যাজে “ফার্মেসি: …” = সেই দোকান বুক করেছে — শেষ হলে মাসে তাদের নির্দিষ্ট ফি"
            />
            <ChipTabs
                value={tab}
                onChange={(v) => setSp(v === 'open' ? {} : { tab: v }, { replace: true })}
                items={[
                    { value: 'open', label: 'চলমান', count: all.filter((b) => NEXT_STEP[b.status]).length },
                    ...Object.entries(NEXT_STEP).map(([k, v]) => ({ value: k, label: stepBn(k), count: all.filter((b) => b.status === k).length || null })),
                    { value: 'done', label: 'শেষ' },
                ]}
            />
            {!list.length && <EmptyState icon={Inbox} title="এখানে কিছু নেই" text="রোগীর অ্যাপ, ফার্মেসি বা ডাক্তারের প্রেসক্রিপশন থেকে বুকিং এলে এখানে আসবে।" />}
            <div className="space-y-3">
                {list.map((b) => {
                    const p = patientOf(b.patientId);
                    const next = NEXT_STEP[b.status];
                    return (
                        <Card key={b.id} className="p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-semibold">{p?.name || 'রোগী'} <span className="text-sm font-normal text-muted">· {p?.age ? `${digits(p.age)} বছর` : ''}</span></div>
                                    <div className="text-sm">{b.tests.join(', ')}</div>
                                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                                        <span className="inline-flex items-center gap-1">{b.home ? <HomeIcon className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5" />}{b.home ? `বাসা থেকে · ${b.address || ''}` : 'সেন্টারে আসবেন'}</span>
                                        <span>{fmtDate(b.date)} · {digits(b.slot)}</span>
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                        <Badge tone={b.bookedBy ? 'blue' : 'slate'}>{b.bookedBy ? `${sourceOf(b)}: ${pharmacyName(b.bookedBy)}` : sourceOf(b)}</Badge>
                                        {b.fasting && <Badge tone="amber"><Droplet className="h-3 w-3" /> খালি পেটে</Badge>}
                                        {b.status !== 'booked' && <Badge>{stepBn(b.status)}</Badge>}
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="font-semibold tabular-nums">{taka(b.total)}</div>
                                    <div className="text-[11px] text-muted">{b.payment === 'COD' ? (b.home ? 'নমুনার সময় নেবেন' : 'সেন্টারে নেবেন') : 'অ্যাপে দেওয়া'}</div>
                                </div>
                            </div>
                            {/* home collection: who goes — picked from the lab's own staff; the patient sees name + phone */}
                            {b.status === 'booked' && b.home && acc.can('accept') && (
                                <Field label="কে নমুনা নিতে যাবেন" className="mt-3">
                                    <Select value={tech[b.id] ?? ''} onChange={(e) => setTech({ ...tech, [b.id]: e.target.value })}>
                                        <option value="">বাছুন…</option>
                                        {collectors.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.phone}</option>)}
                                    </Select>
                                </Field>
                            )}
                            {b.techName && b.status !== 'ready' && <p className="mt-2 text-xs text-muted">নমুনা নেবেন: {b.techName} · {b.techPhone}</p>}
                            {/* the report: the lab types each value (or attaches the PDF) — then the pathologist signs */}
                            {b.status === 'processing' && acc.can('sign_report') && signing === b.id && <ResultForm b={b} onDone={() => setSigning(null)} />}
                            <div className="mt-3 flex flex-wrap gap-2">
                                {next && acc.can(next.perm) && signing !== b.id && (
                                    <Button
                                        disabled={b.status === 'booked' && b.home && !tech[b.id]}
                                        onClick={() => {
                                            if (b.status === 'processing') return setSigning(b.id);
                                            const m = collectors.find((x) => x.id === tech[b.id]);
                                            st.pat_advanceLab(b.id, m ? { technician: { name: m.name, phone: m.phone } } : {});
                                        }}
                                    >
                                        {b.status === 'processing' ? 'রেজাল্ট লিখে সই দিন' : next.btn}
                                    </Button>
                                )}
                                {next && !acc.can(next.perm) && <span className="self-center rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-muted">পরের ধাপ: {next.who}-এর কাজ</span>}
                                {p?.phone && <a href={`tel:${p.phone}`} className={cx('inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-700 ring-1 ring-line')}><Phone className="h-4 w-4" /> কল</a>}
                                {b.status === 'processing' && <span className="self-center text-[11px] text-muted">রিপোর্ট দিলে রোগীর রেকর্ড আর ডাক্তারের কাছে নিজে থেকেই যাবে</span>}
                            </div>
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}
