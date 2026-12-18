// Stock Adjustments — the only manual way to change stock. Reason is mandatory,
// every change writes a movement + audit row. Permission-gated per role.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, ShieldCheck, ShieldAlert, Plus, Minus, ClipboardCheck, Package, Boxes, ClipboardList } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { ADJ_REASONS } from '../../mock/slices/pharmacyStock';
import { staffRole } from '../../mock/slices/session';
import { Badge, Button, Card, EmptyState, Field, FormDrawer, Input, LinkButton, PageHeader, Segmented, Select, Stat, ChipTabs } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { fmtQty, fmtNum, fmtDate, fmtTime, unitBase, unitName, daysFromNow, cx, taka } from '../../lib/format';
import { stockWord } from './P2_shared';


export default function Adjustments({ embedded = false }) {
    const st = useStore();
    const { medicines, batches, stk_adjustments = [], stk_adjust, stk_staff = [], notify, lang, L } = st;
    const [asUser, setAsUser] = useState('U1');
    const user = stk_staff.find((u) => u.id === asUser) || { name: 'Hasan Ali', role: 'Owner' };
    // role defaults + owner edits + custom roles (staffRole) — the owner can always
    const ri = staffRole(st, user.role);
    const allowed = ri.role === 'owner' || !!ri.perms.stock_adjust;
    const role = (r) => (lang === 'en' ? staffRole(st, r).en : staffRole(st, r).bn);
    const w = (v) => stockWord(v, lang);

    const [params] = useSearchParams();
    const [medicineId, setMedicineId] = useState(() => (medicines.some((m) => m.id === Number(params.get('med'))) ? Number(params.get('med')) : medicines[0]?.id)); // from a medicine's "স্টক ঠিক করুন"
    const med = medicines.find((m) => m.id === Number(medicineId));
    const medBatches = batches.filter((b) => b.medicineId === med.id).sort((a, b) => a.expiry.localeCompare(b.expiry));
    const [batchId, setBatchId] = useState('');
    const [dir, setDir] = useState('minus');
    const [unit, setUnit] = useState(med.pack[med.pack.length - 1].unit);
    const [qty, setQty] = useState('');
    const [reason, setReason] = useState('');
    const [note, setNote] = useState('');
    const [nb, setNb] = useState({ batch: '', expiry: daysFromNow(365) });
    // filters + paging for the history (core DataTableFilters / useLocalTable — same as every list)
    const AF0 = { search: '', reason: '', dir: '' };
    const [af, setAf] = useState(AF0);
    const [formOpen, setFormOpen] = useState(() => !!params.get('med')); // a medicine's "স্টক ঠিক করুন" opens the form at once

    const isNew = batchId === 'new';
    const batch = medBatches.find((b) => b.id === Number(batchId));
    const base = (parseInt(qty || '0', 10) || 0) * unitBase(med, unit);
    const over = dir === 'minus' && batch && base > batch.qty;
    const can = allowed && base > 0 && reason && !over && (!isNew || (dir === 'plus' && nb.batch));

    const pickMed = (id) => {
        const m = medicines.find((x) => x.id === Number(id));
        setMedicineId(m.id);
        setUnit(m.pack[m.pack.length - 1].unit);
        setBatchId('');
    };

    const save = () => {
        if (!allowed) return notify(L(`${role(user.role)}-এর স্টক বদলানোর অনুমতি নেই — মালিক/ম্যানেজারের অনুমতি লাগবে`, `${role(user.role)} cannot change stock — needs owner/manager permission`), 'error');
        stk_adjust({ medicineId: med.id, batchId: isNew ? null : batch?.id || null, baseQty: dir === 'minus' ? -base : base, reason, note, newBatch: isNew ? nb : undefined, by: user.name });
        setQty('');
        setNote('');
        setReason('');
    };

    const list = useMemo(() => {
        const q = af.search.trim().toLowerCase();
        return stk_adjustments
            .filter((a) => !af.reason || a.reason === af.reason)
            .filter((a) => !af.dir || (af.dir === 'plus' ? a.baseQty > 0 : a.baseQty < 0))
            .filter((a) => !q || `${medicines.find((x) => x.id === a.medicineId)?.brand || ''} ${a.batch || ''} ${a.by || ''} ${a.note || ''}`.toLowerCase().includes(q));
    }, [stk_adjustments, af, medicines]);
    const tbl = useLocalTable(list, { perPage: 25, resetOn: [af] });
    const plus = stk_adjustments.filter((a) => a.baseQty > 0).length;

    return (
        <div>
            {embedded ? (
                <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="min-w-0 text-sm text-muted">{L('নষ্ট, হারানো, গোনায় গরমিল — কারণ ছাড়া স্টক বদলানো যাবে না। সব হিসাব খাতায় থাকে।', 'Damaged, lost, count mismatch — stock cannot change without a reason. Everything stays in the book.')}</p>
                    <Button className="shrink-0" onClick={() => setFormOpen(true)}>
                        <Plus className="h-4 w-4" /> {L('স্টক ঠিক করুন', 'Adjust stock')}
                    </Button>
                </div>
            ) : (
                <PageHeader
                    title="স্টক ঠিক করুন"
                    en="Stock Adjustment"
                    subtitle={L('নষ্ট, হারানো, গোনায় গরমিল — কারণ ছাড়া স্টক বদলানো যাবে না। সব হিসাব খাতায় থাকে।', 'Damaged, lost, count mismatch — stock cannot change without a reason. Everything stays in the book.')}
                    actions={
                        <LinkButton to="/pharmacy/stock-count">
                            <ClipboardCheck className="h-4 w-4" /> {L('স্টক গণনা', 'Stock count')}
                        </LinkButton>
                    }
                    primary={{ label: L('স্টক ঠিক করুন', 'Adjust stock'), icon: Plus, onClick: () => setFormOpen(true) }}
                />
            )}
            <HowItWorks
                id="ph-adjustments"
                steps={[
                    { icon: Package, t: L('ওষুধ ও ব্যাচ', 'Medicine and batch') },
                    { icon: Boxes, t: L('কমান / বাড়ান', 'Reduce / add') },
                    { icon: ClipboardList, t: L('কারণসহ সেভ', 'Save with a reason') },
                ]}
                note={L('ভাঙা বা মেয়াদ শেষের মাল আগে “মেয়াদ শেষের দাবি”-তে সাপ্লায়ারকে ফেরত দিন — ফেরত না নিলে তবেই এখানে কমান।', 'Return broken or expired goods to the supplier first in “Expiry claims” — reduce here only if they do not take it back.')}
            />
            {/* the form: a side drawer (it used to take the left 400px, squeezing the history) */}
            <FormDrawer
                open={formOpen}
                onClose={() => setFormOpen(false)}
                title={L('স্টক ঠিক করুন', 'Adjust stock')}
                subtitle={med?.brand}
                dirty={!!qty || !!note}
                saveDisabled={!can}
                saveText={dir === 'minus' ? L('− কমিয়ে সেভ করুন', '− Reduce and save') : L('+ বাড়িয়ে সেভ করুন', '+ Add and save')}
                onSave={() => (save(), setFormOpen(false))}
            >
                <div className="space-y-3">
                    <div className={cx('flex items-start gap-2 rounded-xl p-2.5 text-xs', allowed ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900')}>
                        {allowed ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> : <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />}
                        <div className="flex-1">
                            <b>{L('অনুমতি:', 'Permission:')}</b> {L('স্টক বদলানো সংবেদনশীল কাজ।', 'Changing stock is a sensitive task.')}{' '}
                            {allowed ? L(`${role(user.role)} হিসেবে আপনি করতে পারবেন।`, `As ${role(user.role)} you can do it.`) : L(`${role(user.role)}-এর অনুমতি নেই — "কর্মী ও অনুমতি" থেকে বদলান।`, `${role(user.role)} has no permission — change it in "Staff and permissions".`)}
                        </div>
                    </div>
                    <Field label={L('ডেমো: কে করছেন', 'Demo: who is doing it')}>
                        <Select value={asUser} onChange={(e) => setAsUser(e.target.value)}>
                            {stk_staff.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name} — {role(u.role)}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={L('ওষুধ', 'Medicine')}>
                        <Select value={medicineId} onChange={(e) => pickMed(e.target.value)}>
                            {medicines.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.brand}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Segmented
                        className="[&>button]:h-11"
                        value={dir}
                        onChange={(v) => {
                            setDir(v);
                            if (v === 'minus' && isNew) setBatchId('');
                        }}
                        options={[
                            { value: 'minus', label: L('− কমান', '− Reduce') },
                            { value: 'plus', label: L('+ বাড়ান', '+ Add') },
                        ]}
                    />
                    <Field label={L('ব্যাচ', 'Batch')} hint={dir === 'minus' && !batch ? L('ব্যাচ না দিলে যেটার মেয়াদ আগে শেষ হবে সেটা থেকে কমবে', 'With no batch, it reduces from the one that expires first') : ''}>
                        <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                            <option value="">{dir === 'minus' ? L('নিজে থেকে (আগে মেয়াদ শেষ যেটার)', 'Automatic (earliest expiry)') : L('সর্বশেষ ব্যাচ', 'Latest batch')}</option>
                            {medBatches.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.batch} · {fmtQty(b.qty, med.pack)} · {L('মেয়াদ', 'Expiry')} {fmtDate(b.expiry)}
                                </option>
                            ))}
                            {dir === 'plus' && <option value="new">{L('+ নতুন ব্যাচ (শুরুর স্টক)', '+ New batch (opening stock)')}</option>}
                        </Select>
                    </Field>
                    {isNew && (
                        <div className="grid grid-cols-2 gap-2">
                            <Field label={L('ব্যাচ নম্বর', 'Batch number')}>
                                <Input value={nb.batch} onChange={(e) => setNb({ ...nb, batch: e.target.value.toUpperCase() })} placeholder="OP001" />
                            </Field>
                            <Field label={L('মেয়াদ', 'Expiry')}>
                                <Input type="date" value={nb.expiry} onChange={(e) => setNb({ ...nb, expiry: e.target.value })} />
                            </Field>
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={L('একক', 'Unit')}>
                            <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                                {med.pack.map((p) => (
                                    <option key={p.unit} value={p.unit}>
                                        {unitName(p.unit, lang)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label={L('পরিমাণ', 'Quantity')} hint={over ? L('এই ব্যাচে এত নেই', 'This batch does not have that many') : base ? `= ${fmtQty(base, med.pack[med.pack.length - 1].unit)}` : ''}>
                            <Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} placeholder="০" />
                        </Field>
                    </div>
                    <div>
                        <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কারণ (অবশ্যই দিন)', 'Reason (required)')}</div>
                        <ChipTabs wrap bleed={false} max={Infinity} aria-label={L('কারণ', 'Reason')} className="mb-0" value={reason} onChange={setReason} items={ADJ_REASONS.filter((r) => dir === 'minus' || r !== 'Owner use').map((r) => ({ value: r, label: w(r) }))} />
                        {reason === 'Owner use' && <p className="mt-1.5 text-xs text-muted">{L('মালিকের নিজের নেওয়ায় লেখা হবে (কেনা দামে) — দোকানের লোকসান নয়', 'Written as owner use (at buying price) — not a shop loss')}</p>}
                    </div>
                    <Field label={L('নোট', 'Note')}>
                        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: ইঁদুরে কেটেছে', 'e.g. chewed by rats')} />
                    </Field>
                    {base > 0 && <p className="text-xs text-muted">{L('টাকার হিসাবে প্রায়', 'In money about')} {taka(base * (batch?.cost ?? med.cost))}</p>}
                </div>
            </FormDrawer>

            {/* the history: full width, the same card header + paging as every list (core DataTable pattern) */}
            <div className="mb-3 grid grid-cols-3 gap-3">
                <Stat label={L('মোট', 'Total')} value={fmtNum(stk_adjustments.length)} />
                <Stat label={L('+ বেড়েছে', '+ Added')} value={fmtNum(plus)} tone="green" />
                <Stat label={L('− কমেছে', '− Reduced')} value={fmtNum(stk_adjustments.length - plus)} tone="red" />
            </div>
            {!stk_adjustments.length ? (
                <EmptyState icon={SlidersHorizontal} title={L('এখনো স্টক ঠিক করা হয়নি', 'No stock adjustments yet')} text={L('"স্টক ঠিক করুন" চেপে কারণসহ স্টক কমান বা বাড়ান।', 'Press "Adjust stock" to reduce or add stock with a reason.')} compact />
            ) : (
                <>
                    <DataTableFilters
                        variant="dropdown"
                        title={L('স্টক ঠিক করার খাতা', 'Stock adjustment book')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={af}
                        setFilters={setAf}
                        onReset={() => setAf(AF0)}
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / ব্যাচ / কে করেছেন', 'Medicine / batch / done by') },
                            { name: 'reason', type: 'select', showInToolbar: true, label: L('কারণ', 'Reason'), placeholder: L('সব কারণ', 'All reasons'), options: ADJ_REASONS.map((r) => ({ value: r, label: w(r) })) },
                            { name: 'dir', type: 'select', label: L('বেড়েছে / কমেছে', 'Added / reduced'), placeholder: L('দুটোই', 'Both'), options: [{ value: 'plus', label: L('+ বেড়েছে', '+ Added') }, { value: 'minus', label: L('− কমেছে', '− Reduced') }] },
                        ]}
                    />
                    <DataTable
                        columns={[
                            { label: L('ওষুধ', 'Medicine'), width: '200px' },
                            { label: L('কবে', 'When'), width: '140px' },
                            { label: L('কে', 'Who'), width: '130px' },
                            { label: L('ব্যাচ', 'Batch'), width: '110px' },
                            { label: L('কারণ', 'Reason'), width: '150px' },
                            { label: L('পরিমাণ', 'Quantity'), width: '140px', className: 'text-right' },
                            { label: L('নোট', 'Note'), width: '200px' },
                        ]}
                        data={tbl.data}
                        rowKey={(a) => a.id}
                        notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।', 'Nothing for this filter — change the filters above or press "Clear all".')}
                        renderRow={(a) => {
                            const m = medicines.find((x) => x.id === a.medicineId);
                            return (
                                <DataTableRow key={a.id}>
                                    <DataTableCell truncate className="font-medium">{m?.brand}</DataTableCell>
                                    <DataTableCell className="text-xs text-muted">
                                        {fmtDate(a.at)} {fmtTime(a.at)}
                                    </DataTableCell>
                                    <DataTableCell truncate>{a.by}</DataTableCell>
                                    <DataTableCell className="text-muted">{a.batch || '—'}</DataTableCell>
                                    <DataTableCell>
                                        <Badge tone="amber">{w(a.reason)}</Badge>
                                    </DataTableCell>
                                    <DataTableCell className={cx('text-right font-semibold tabular-nums', a.baseQty > 0 ? 'text-emerald-700' : 'text-rose-700')}>
                                        {a.baseQty > 0 ? '+' : '−'}
                                        {m ? fmtQty(Math.abs(a.baseQty), m.pack) : fmtNum(Math.abs(a.baseQty))}
                                    </DataTableCell>
                                    <DataTableCell truncate className="text-xs text-muted">{a.note ? `“${a.note}”` : ''}</DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        mobileCard={(a) => {
                            const m = medicines.find((x) => x.id === a.medicineId);
                            return (
                                <Card className="flex items-start gap-3 p-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium">{m?.brand}</div>
                                        <div className="text-xs text-muted">
                                            {fmtDate(a.at)} {fmtTime(a.at)} · {a.by} · {L('ব্যাচ', 'Batch')} {a.batch || '—'}
                                        </div>
                                        {a.note && <div className="text-xs text-muted">“{a.note}”</div>}
                                    </div>
                                    <div className="text-right">
                                        <div className={cx('font-semibold tabular-nums', a.baseQty > 0 ? 'text-emerald-700' : 'text-rose-700')}>
                                            {a.baseQty > 0 ? '+' : '−'}
                                            {m ? fmtQty(Math.abs(a.baseQty), m.pack) : fmtNum(Math.abs(a.baseQty))}
                                        </div>
                                        <Badge tone="amber">{w(a.reason)}</Badge>
                                    </div>
                                </Card>
                            );
                        }}
                        footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                    />
                </>
            )}
        </div>
    );
}
