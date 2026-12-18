// Transfers & Outlets — Draft → Approved → Dispatched → Received.
// Main-outlet stock leaves FEFO on Dispatch; the receiving side gets it on Receive.
// Enterprise feature: lower plans see TransfersLocked (PlanCard upsell + a preview of the page).

import { useMemo, useState } from 'react';
import { ArrowRightLeft, Plus, Trash2, Store, Warehouse, Check, Truck, PackageCheck, X, Lock, ShieldCheck, History, Boxes, ClipboardList } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { accessOf, PLAN_RANK } from '../../mock/slices/session';
import PlanCard from '../../ui/PlanCard';
import { Badge, Button, Card, Drawer, Field, Input, PageHeader, Select, ChipTabs, EmptyState, Stat, StatusBadge, confirmAsk, SubTabs } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';
import { fmtQty, fmtNum, fmtTime, fmtDate, unitBase, unitName, taka, cx } from '../../lib/format';
import { outletStockOf, sessionOutlet, isMulti } from '../../lib/outlets';
import { transferRights } from '../../mock/slices/pharmacyStock';

const FLOW = ['draft', 'approved', 'dispatched', 'received'];
const STATUSES = ['draft', 'approved', 'dispatched', 'received', 'cancelled'];

/** Locked view for plans below Enterprise: what you get + a sample of the page + PlanCard upgrade. */
export function TransfersLocked() {
    const { stk_plan, stk_setPlan, L } = useStore();
    const benefits = [
        { icon: ArrowRightLeft, text: 'এক দোকান বা গুদাম থেকে আরেকটিতে ওষুধ পাঠান' },
        { icon: ShieldCheck, text: 'পাঠানোর আগে ম্যানেজারের অনুমোদন' },
        { icon: Boxes, text: 'আগে-মেয়াদ-আগে ব্যাচ নিজে থেকে বাছাই হয়' },
        { icon: History, text: 'কে কখন পাঠাল, কে বুঝে নিল — সব লেখা থাকে' },
    ];
    const sample = [
        { id: 'TRF-31', from: 'মূল দোকান', to: 'মিরপুর ১', line: 'Napa 500 × ১০ স্ট্রিপ', status: 'dispatched', step: 2 },
        { id: 'TRF-30', from: 'গুদাম', to: 'মূল দোকান', line: 'Seclo 20 × ৫ বক্স', status: 'received', step: 3 },
    ];
    return (
        <div>
            <PageHeader title="ট্রান্সফার ও আউটলেট" en="Transfers" subtitle={L('এই সুবিধা Enterprise প্ল্যানে আছে', 'Available on the Enterprise plan')} />
            <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
                <div className="space-y-3">
                    <Card className="p-4">
                        <div className="mb-2 flex items-center gap-2 font-semibold">
                            <Lock className="h-4 w-4 text-amber-600" /> আপগ্রেড করলে যা পাবেন
                        </div>
                        <ul className="space-y-2 text-sm">
                            {benefits.map((b) => (
                                <li key={b.text} className="flex items-start gap-2">
                                    <b.icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" /> {b.text}
                                </li>
                            ))}
                        </ul>
                    </Card>
                    <div className="text-xs font-medium text-muted">পাতাটি দেখতে এমন হবে (নমুনা)</div>
                    <div aria-hidden="true" className="pointer-events-none grid select-none gap-2 opacity-70 md:grid-cols-2">
                        {sample.map((t) => (
                            <Card key={t.id} className="p-3.5">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">{t.id}</div>
                                        <div className="flex items-center gap-1 text-xs text-muted">
                                            {t.from} <ArrowRightLeft className="h-3 w-3" /> {t.to}
                                        </div>
                                    </div>
                                    <StatusBadge status={t.status} />
                                </div>
                                <div className="mt-3 grid grid-cols-4 gap-1">
                                    {FLOW.map((f, i) => (
                                        <div key={f} className={cx('h-1.5 rounded-full', i <= t.step ? 'bg-brand-600' : 'bg-slate-200')} />
                                    ))}
                                </div>
                                <div className="mt-2 text-sm">{t.line}</div>
                            </Card>
                        ))}
                    </div>
                </div>
                <PlanCard audience="pharmacy" currentId={stk_plan?.current} targetId="enterprise" savings="একাধিক আউটলেট ও গুদামের স্টক এক জায়গা থেকে চালান।" onUpgrade={(pl) => stk_setPlan(pl.id)} />
            </div>
        </div>
    );
}

export default function Transfers() {
    const store = useStore();
    const { stk_transfers = [], stk_outlets = [], medicines, stk_transferStep, L } = store;
    const [tab, setTab] = useState('transfers');
    const [creating, setCreating] = useState(false);
    const outlet = (id) => stk_outlets.find((o) => o.id === id);
    const med = (id) => medicines.find((m) => m.id === id);
    const avail = (o, id) => outletStockOf(store, o, id); // each outlet's own sellable batches (lib/outlets)
    const [receiving, setReceiving] = useState(null);
    // ট্রান্সফারের লিস্ট: card header filters + paging (core DataTableFilters / useLocalTable); hooks before any return
    const TF0 = { search: '', status: 'open', outlet: '' };
    const [tf, setTf] = useState(TF0);
    const [openT, setOpenT] = useState(null);
    const trows = useMemo(() => {
        const q = tf.search.trim().toLowerCase();
        return stk_transfers
            .filter((t) => (tf.status === 'open' ? !['received', 'cancelled'].includes(t.status) : !tf.status || t.status === tf.status))
            .filter((t) => !tf.outlet || t.from === tf.outlet || t.to === tf.outlet)
            .filter((t) => !q || `${t.id} ${t.lines.map((l) => medicines.find((m) => m.id === l.medicineId)?.brand || '').join(' ')}`.toLowerCase().includes(q));
    }, [stk_transfers, tf, medicines]);
    const ttbl = useLocalTable(trows, { perPage: 25, resetOn: [tf] });
    const openTr = stk_transfers.find((t) => t.id === openT);

    // Transfers come with the 2nd outlet (the plan already limits how many outlets) — one shop has nothing to move.
    if (!isMulti(store)) return <OneOutlet />;

    const openCount = stk_transfers.filter((t) => !['received', 'cancelled'].includes(t.status)).length;
    const statusText = { draft: 'খসড়া', approved: 'অনুমোদিত', dispatched: 'পাঠানো হয়েছে', received: 'বুঝে পেয়েছে', cancelled: 'বাতিল' };
    // one transfer, in full (log, batches picked, short, the step buttons) — phone card and the table's drawer
    const card = (t) => {
        const step = FLOW.indexOf(t.status);
        return (
        <Card key={t.id} className="p-3.5">
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">{t.id}</div>
                    <div className="flex items-center gap-1 text-xs text-muted">
                        {outlet(t.from)?.name} <ArrowRightLeft className="h-3 w-3" /> {outlet(t.to)?.name}
                    </div>
                </div>
                <StatusBadge status={t.status} />
            </div>
            {t.status !== 'cancelled' && (
                <div className="mt-3 grid grid-cols-4 gap-1">
                    {FLOW.map((f, i) => (
                        <div key={f} className={cx('h-1.5 rounded-full', i <= step ? 'bg-brand-600' : 'bg-slate-200')} title={statusText[f]} />
                    ))}
                </div>
            )}
            <ul className="mt-2 space-y-0.5 text-sm">
                {t.lines.map((l, i) => (
                    <li key={i}>
                        {med(l.medicineId)?.brand} × {fmtQty(l.qty, l.unit)}
                    </li>
                ))}
            </ul>
            {t.picked?.length > 0 && <div className="mt-1 text-xs text-muted">ব্যাচ (আগে মেয়াদ আগে): {t.picked.map((p) => `${p.batch} (${fmtNum(p.qty)})`).join(', ')}</div>}
            <div className="mt-1 text-xs text-muted">{t.log.map((x) => `${x.text}${x.by ? ` (${x.by})` : ''} ${fmtTime(x.at)}`).join(' → ')}</div>
            {t.short?.length > 0 && (
                <div className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    কম এসেছে: {t.short.map((x) => `${med(x.medicineId)?.brand} ${fmtQty(x.baseQty, med(x.medicineId)?.pack)} (${x.reason})`).join(', ')} — মালিকের সতর্কতায় উঠেছে
                </div>
            )}
            <StepActions t={t} outlet={outlet} onReceive={() => (setOpenT(null), setReceiving(t))} />
        </Card>
        );
    };

    return (
        <div>
            <PageHeader
                title="ট্রান্সফার ও আউটলেট"
                en="Transfers & Outlets"
                subtitle="এক আউটলেট / গুদাম থেকে আরেকটিতে মাল পাঠান — প্রতিটি ধাপ রেকর্ড হয়।"
                primary={{ label: L('নতুন ট্রান্সফার', 'New transfer'), icon: Plus, onClick: () => setCreating(true) }}
            />
            {/* the same 4 steps as the bar on each transfer card (FLOW) */}
            <HowItWorks
                id="ph-transfers"
                steps={[
                    { icon: ClipboardList, t: 'লিস্ট বানান' },
                    { icon: ShieldCheck, t: 'ম্যানেজার অনুমোদন' },
                    { icon: Truck, t: 'মাল পাঠানো' },
                    { icon: Store, t: 'ওপাশে বুঝে নেয়' },
                ]}
                note="পাঠালেই যেখান থেকে যায় সেখানের স্টক কমে; ওপাশে “গুনে বুঝে নিন” না চাপা পর্যন্ত সেখানে বিক্রি হয় না। কম এলে সেটাও লিখুন।"
            />
            <ChipTabs
                aria-label="পাতা"
                items={[
                    { value: 'transfers', label: 'ট্রান্সফার', count: fmtNum(openCount) },
                    { value: 'outlets', label: 'আউটলেট', count: fmtNum(stk_outlets.length) },
                ]}
                value={tab}
                onChange={setTab}
            />

            {tab === 'transfers' && (
                <>
                    {stk_transfers.length ? (
                        <>
                            {/* the same card header + full-width table + paging as every list; "দেখুন" opens the full
                                card (log, batches, short, the step buttons) in a drawer — phones keep the card itself */}
                            <DataTableFilters
                                variant="dropdown"
                                title="ট্রান্সফারের লিস্ট"
                                className="mb-3"
                                manual={false}
                                debounceMs={200}
                                filters={tf}
                                setFilters={setTf}
                                onReset={() => setTf({ ...TF0, status: '' })}
                                fields={[
                                    { name: 'search', type: 'search', label: 'খুঁজুন', placeholder: 'নম্বর / ওষুধ' },
                                    { name: 'status', type: 'select', showInToolbar: true, label: 'অবস্থা', placeholder: 'সব', options: [{ value: 'open', label: 'চলমান' }, ...STATUSES.map((k) => ({ value: k, label: statusText[k] }))] },
                                    { name: 'outlet', type: 'select', label: 'আউটলেট', placeholder: 'সব আউটলেট', options: stk_outlets.map((o) => ({ value: o.id, label: o.name })) },
                                ]}
                            />
                            <DataTable
                                columns={[
                                    { label: 'ট্রান্সফার', width: '140px' },
                                    { label: 'কোথা থেকে → কোথায়', width: '260px' },
                                    { label: 'ধাপ', width: '170px' },
                                    { label: 'ওষুধ', width: '260px' },
                                    { label: 'শুরু', width: '110px' },
                                    { label: 'কাজ', width: '110px', className: 'text-right' },
                                ]}
                                data={ttbl.data}
                                rowKey={(t) => t.id}
                                notFoundMessage={tf.status === 'open' ? 'এখন কোনো চলমান ট্রান্সফার নেই — "অবস্থা: সব" দেখুন।' : 'এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।'}
                                renderRow={(t) => {
                                    const step = FLOW.indexOf(t.status);
                                    return (
                                        <DataTableRow key={t.id} className="cursor-pointer" onClick={() => setOpenT(t.id)}>
                                            <DataTableCell className="font-medium">{t.id}</DataTableCell>
                                            <DataTableCell>
                                                <span className="flex items-center gap-1 truncate text-sm">
                                                    {outlet(t.from)?.name} <ArrowRightLeft className="h-3 w-3 shrink-0 text-muted" /> {outlet(t.to)?.name}
                                                </span>
                                            </DataTableCell>
                                            <DataTableCell>
                                                <StatusBadge status={t.status} />
                                                {t.status !== 'cancelled' && (
                                                    <div className="mt-1 grid w-28 grid-cols-4 gap-0.5">
                                                        {FLOW.map((f, i) => (
                                                            <div key={f} className={cx('h-1 rounded-full', i <= step ? 'bg-brand-600' : 'bg-slate-200')} title={statusText[f]} />
                                                        ))}
                                                    </div>
                                                )}
                                            </DataTableCell>
                                            <DataTableCell truncate className="text-xs">
                                                {t.lines.map((l) => `${med(l.medicineId)?.brand} × ${fmtQty(l.qty, l.unit)}`).join(', ')}
                                                {t.short?.length > 0 && <div className="text-rose-700">কম এসেছে</div>}
                                            </DataTableCell>
                                            <DataTableCell className="text-xs text-muted">{t.log?.[0] ? fmtDate(t.log[0].at) : '—'}</DataTableCell>
                                            <DataTableCell>
                                                <RowActions onView={() => setOpenT(t.id)} />
                                            </DataTableCell>
                                        </DataTableRow>
                                    );
                                }}
                                footer={<DataTablePagination type={ttbl.type} meta={ttbl.meta} page={ttbl.page} setPage={ttbl.setPage} perPage={ttbl.perPage} onPerPageChange={ttbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={ttbl.loadMore} />}
                                mobileCard={(t) => card(t)}
                            />
                            <Drawer open={!!openTr} onClose={() => setOpenT(null)} title={openTr?.id} subtitle={openTr ? `${outlet(openTr.from)?.name} → ${outlet(openTr.to)?.name}` : ''} wide>
                                {openTr && card(openTr)}
                            </Drawer>
                        </>
                    ) : (
                        <Card>
                            <EmptyState icon={ArrowRightLeft} title="এখনো কোনো ট্রান্সফার নেই" text="এক আউটলেটে ওষুধ বেশি, আরেকটিতে কম? নতুন ট্রান্সফার করে পাঠিয়ে দিন।" actionLabel="নতুন ট্রান্সফার" onAction={() => setCreating(true)} />
                        </Card>
                    )}
                </>
            )}
            {tab === 'outlets' && (
                <div className="grid gap-3 md:grid-cols-3">
                    {stk_outlets.map((o) => {
                        const value = medicines.reduce((a, m) => a + avail(o.id, m.id) * m.cost, 0);
                        const skus = medicines.filter((m) => avail(o.id, m.id) > 0).length;
                        const Icon = o.type === 'warehouse' ? Warehouse : Store;
                        return (
                            <Card key={o.id} className="p-4">
                                <div className="flex items-start gap-3">
                                    <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
                                        <Icon className="h-5 w-5" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">{o.name}</div>
                                        <div className="text-xs text-muted">
                                            {o.address} · ম্যানেজার {o.manager}
                                        </div>
                                    </div>
                                    {o.id === sessionOutlet(store) && <Badge tone="brand">এই আউটলেট</Badge>}
                                </div>
                                <div className="mt-3 grid grid-cols-2 gap-2">
                                    <Stat label="ওষুধের ধরন" value={fmtNum(skus)} />
                                    <Stat label="স্টকের দাম" value={taka(Math.round(value))} />
                                </div>
                                <details className="mt-2 text-sm">
                                    <summary className="flex h-11 cursor-pointer items-center text-brand-700">স্টক দেখুন</summary>
                                    <ul className="space-y-0.5 text-xs">
                                        {medicines
                                            .filter((m) => avail(o.id, m.id) > 0)
                                            .map((m) => (
                                                <li key={m.id} className="flex justify-between">
                                                    <span>{m.brand}</span>
                                                    <span className="text-muted">{fmtQty(avail(o.id, m.id), m.pack)}</span>
                                                </li>
                                            ))}
                                    </ul>
                                </details>
                            </Card>
                        );
                    })}
                </div>
            )}

            {creating && <NewTransfer onClose={() => setCreating(false)} avail={avail} />}
            {receiving && <ReceiveSheet t={receiving} onClose={() => setReceiving(null)} />}
        </div>
    );
}

function NewTransfer({ onClose, avail }) {
    const store = useStore();
    const { stk_outlets = [], medicines, stk_createTransfer, lang } = store;
    // Start from the outlet you are standing in, to the first other one.
    const ids = stk_outlets.map((o) => o.id);
    const here = sessionOutlet(store);
    const [from, setFrom] = useState(ids.includes(here) ? here : ids[0]);
    const [to, setTo] = useState(() => ids.find((x) => x !== (ids.includes(here) ? here : ids[0])) || ids[0]);
    const [lines, setLines] = useState([{ medicineId: 1, unit: 'Strip', qty: 10 }]);
    const [note, setNote] = useState('');
    const upd = (i, patch) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    const lineOk = (l) => {
        const m = medicines.find((x) => x.id === Number(l.medicineId));
        return l.qty > 0 && l.qty * unitBase(m, l.unit) <= avail(from, m.id);
    };
    const ok = from !== to && lines.length && lines.every(lineOk);

    // draft only (stock moves on Dispatch) → Drawer beside the list
    return (
        <Drawer
            open
            onClose={onClose}
            title="নতুন ট্রান্সফার"
            wide
            dirty={!!note.trim()}
            footer={
                <Button
                    size="lg"
                    className="w-full"
                    disabled={!ok}
                    onClick={() => {
                        stk_createTransfer({ from, to, lines: lines.map((l) => ({ ...l, medicineId: Number(l.medicineId) })), note });
                        onClose();
                    }}
                >
                    ট্রান্সফার তৈরি করুন
                </Button>
            }
        >
            <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                    <Field label="কোথা থেকে">
                        <Select value={from} onChange={(e) => setFrom(e.target.value)}>
                            {stk_outlets.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="কোথায় যাবে">
                        <Select value={to} onChange={(e) => setTo(e.target.value)}>
                            {stk_outlets.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                </div>
                {from === to && <p className="text-xs text-rose-600">একই আউটলেটে ট্রান্সফার হয় না</p>}
                {lines.map((l, i) => {
                    const m = medicines.find((x) => x.id === Number(l.medicineId));
                    const a = avail(from, m.id);
                    return (
                        <div key={i} className={cx('rounded-xl border p-2.5', lineOk(l) ? 'border-line' : 'border-rose-300')}>
                            <div className="flex gap-2">
                                <Select value={l.medicineId} onChange={(e) => upd(i, { medicineId: Number(e.target.value), unit: medicines.find((x) => x.id === Number(e.target.value)).pack[0].unit })}>
                                    {medicines.map((x) => (
                                        <option key={x.id} value={x.id}>
                                            {x.brand}
                                        </option>
                                    ))}
                                </Select>
                                <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-rose-600 hover:bg-rose-50" onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label="লাইন বাদ দিন">
                                    <Trash2 className="h-4 w-4" />
                                </button>
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <Select value={l.unit} onChange={(e) => upd(i, { unit: e.target.value })}>
                                    {m.pack.map((p) => (
                                        <option key={p.unit} value={p.unit}>
                                            {unitName(p.unit, lang)}
                                        </option>
                                    ))}
                                </Select>
                                <Input inputMode="numeric" aria-label="পরিমাণ" value={l.qty} onChange={(e) => upd(i, { qty: parseInt(e.target.value || '0', 10) })} />
                            </div>
                            <div className="mt-1 text-xs text-muted">যেখান থেকে যাবে সেখানে আছে: {fmtQty(a, m.pack)}</div>
                        </div>
                    );
                })}
                <Button variant="soft" onClick={() => setLines([...lines, { medicineId: medicines[0]?.id, unit: medicines[0]?.pack[0].unit, qty: 1 }])}>
                    <Plus className="h-4 w-4" /> আরেকটি ওষুধ যোগ করুন
                </Button>
                <Field label="নোট">
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন: Mirpur 1-এ Fexo শেষ" />
                </Field>
                <p className="text-xs text-muted">অনুমোদন দিতে "ট্রান্সফার অনুমোদন" অনুমতি লাগে। পাঠানো হলেই উৎসের স্টক আগে-মেয়াদ-আগে অনুযায়ী কমবে।</p>
            </div>
        </Drawer>
    );
}

/**
 * Next-step buttons of one transfer, decided by transferRights (same rule the action enforces):
 * maker ≠ approver, source outlet sends, destination outlet counts and receives. Who cannot act sees who will.
 */
function StepActions({ t, outlet, onReceive }) {
    const store = useStore();
    const { stk_transferStep } = store;
    const r = transferRights(store, t);
    const wait = (text) => <span className="flex min-h-11 items-center text-xs text-muted">{text}</span>;
    const cancel = r.cancel && ['draft', 'approved', 'dispatched'].includes(t.status) && (
        <Button
            variant="ghost"
            onClick={async () =>
                (await confirmAsk({
                    title: `${t.id} বাতিল করবেন?`,
                    body: t.status === 'dispatched' ? 'পাঠানো মাল আবার আগের আউটলেটের স্টকে ফিরবে।' : 'ট্রান্সফার বাতিল হবে — ফেরানো যাবে না।',
                    confirmText: 'হ্যাঁ, বাতিল',
                    tone: 'danger',
                })) && stk_transferStep(t.id, 'cancelled')
            }
        >
            <X className="h-4 w-4" /> বাতিল
        </Button>
    );
    return (
        <div className="mt-3 flex flex-wrap gap-2">
            {t.status === 'draft' &&
                (r.approve ? (
                    <Button onClick={() => stk_transferStep(t.id, 'approved')}>
                        <Check className="h-4 w-4" /> অনুমোদন দিন
                    </Button>
                ) : (
                    wait(`অনুমোদনের অপেক্ষায় — ${r.approveWhy}`)
                ))}
            {t.status === 'approved' &&
                (r.dispatch ? (
                    <Button
                        variant="amber"
                        onClick={async () =>
                            // stock leaves the source outlet → confirm first
                            (await confirmAsk({ title: `${t.id} পাঠাবেন?`, body: `${outlet(t.from)?.name}-এর স্টক আগে-মেয়াদ-আগে অনুযায়ী এখনই কমবে।`, confirmText: 'হ্যাঁ, পাঠান' })) && stk_transferStep(t.id, 'dispatched')
                        }
                    >
                        <Truck className="h-4 w-4" /> পাঠান
                    </Button>
                ) : (
                    wait(r.dispatchWhy)
                ))}
            {t.status === 'dispatched' &&
                (r.receive ? (
                    <Button onClick={onReceive}>
                        <PackageCheck className="h-4 w-4" /> গুনে বুঝে নিন ({outlet(t.to)?.name.split(' — ')[0]})
                    </Button>
                ) : (
                    wait(r.receiveWhy)
                ))}
            {cancel}
        </div>
    );
}

const SHORT_REASONS = ['কম এসেছে', 'ভাঙা / নষ্ট', 'ভুল ওষুধ এসেছে'];

/** The receiving outlet counts what arrived. Everything matches → one tap. Less → reason; the gap becomes a loss + owner alert. */
function ReceiveSheet({ t, onClose }) {
    const { medicines, stk_transferStep } = useStore();
    const med = (id) => medicines.find((m) => m.id === id);
    const sent = {};
    for (const p of t.picked || []) sent[p.medicineId] = (sent[p.medicineId] || 0) + p.qty;
    if (!Object.keys(sent).length) for (const l of t.lines) sent[l.medicineId] = (sent[l.medicineId] || 0) + l.qty * unitBase(med(l.medicineId), l.unit);
    const [got, setGot] = useState(() => ({ ...sent }));
    const [reason, setReason] = useState(SHORT_REASONS[0]);
    const short = Object.entries(sent).some(([id, q]) => (got[id] ?? q) < q);
    return (
        <Drawer
            open
            onClose={onClose}
            title={`${t.id} — গুনে বুঝে নিন`}
            footer={
                <Button
                    size="lg"
                    className="w-full"
                    variant={short ? 'amber' : 'primary'}
                    onClick={() => {
                        stk_transferStep(t.id, 'received', { got: Object.fromEntries(Object.entries(got).map(([k, v]) => [Number(k), Number(v) || 0])), reason });
                        onClose();
                    }}
                >
                    {short ? 'কম পেয়েছি — যা এসেছে তা স্টকে নিন' : 'সব ঠিক আছে — স্টকে নিন'}
                </Button>
            }
        >
            <div className="space-y-3">
                <p className="text-sm text-muted">প্যাকেট খুলে গুনুন। সব মিললে কিছু বদলাতে হবে না।</p>
                {Object.entries(sent).map(([id, q]) => {
                    const m = med(Number(id));
                    const base = m?.pack?.[m.pack.length - 1]?.unit;
                    const v = got[id] ?? q;
                    return (
                        <div key={id} className={cx('rounded-xl border p-3', v < q ? 'border-amber-300 bg-amber-50' : 'border-line')}>
                            <div className="flex items-center justify-between gap-2">
                                <div className="font-medium">{m?.brand}</div>
                                <div className="text-xs text-muted">পাঠানো: {fmtQty(q, m?.pack)}</div>
                            </div>
                            <Field label={`পেয়েছি (${unitName(base) || 'পিস'})`} className="mt-2">
                                <Input type="number" inputMode="numeric" min={0} max={q} value={v} onChange={(e) => setGot({ ...got, [id]: Math.max(0, Math.min(q, Number(e.target.value) || 0)) })} />
                            </Field>
                            {v < q && <div className="mt-1 text-xs text-amber-800">কম: {fmtQty(q - v, m?.pack)}</div>}
                        </div>
                    );
                })}
                {short && (
                    <Field label="কেন কম?">
                        <Select value={reason} onChange={(e) => setReason(e.target.value)}>
                            {SHORT_REASONS.map((x) => (
                                <option key={x}>{x}</option>
                            ))}
                        </Select>
                    </Field>
                )}
                {short && <p className="text-xs text-muted">যতটা কম, ততটা "হারানো" হিসেবে লাভ-লোকসানে উঠবে আর মালিকের সতর্কতায় যাবে (কে পাঠিয়েছিলেন সহ)।</p>}
            </div>
        </Drawer>
    );
}

/** One shop: nothing to move. Say so simply and show the way to add a branch or warehouse. */
function OneOutlet() {
    return (
        <div>
            <PageHeader title="ট্রান্সফার" en="Transfers" subtitle="এক দোকান থেকে আরেক দোকান বা গুদামে মাল পাঠানো" />
            <Card>
                <EmptyState
                    icon={ArrowRightLeft}
                    title="আপনার একটাই দোকান — ট্রান্সফারের দরকার নেই"
                    text="নতুন শাখা বা গুদাম খুললে সেটিং → আউটলেট ও গুদাম থেকে যোগ করুন। তখন ট্রান্সফার, আউটলেট বদলানো আর সব দোকান একসাথে দেখা নিজে থেকেই চালু হবে।"
                    actionLabel="আউটলেট যোগ করুন"
                    to="/pharmacy/settings?sec=outlets"
                />
            </Card>
        </div>
    );
}
