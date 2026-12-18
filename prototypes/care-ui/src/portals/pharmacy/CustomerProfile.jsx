// One customer, everything with them — /pharmacy/customers/:id (owner 2026-11-27: quick drawer for the daily jobs, the
// full page for everything). Same frame as the supplier / pharmacy pages (ui/PartyProfile): head card with the 4 jobs,
// one tab bar, every list with the site's filter + table + paging (a regular has 100+ bills a year), a row opens it.
//   head     — টাকা নিন · কল · WhatsApp · এডিট · ডিলিট (no বিক্রি here — owner 2026-11-27)
//   ওভারভিউ  — the drawer's parts, bigger: 4 numbers · এখন যা করার · নিয়মিত ওষুধ → আবার দিন
//   কেনাকাটা — every bill (today's sales + older visits), filter, tap → the bill with its medicines
//   ওষুধ     — one row per medicine: কতবার · মোট কত · শেষ কবে · কত দিন পরপর · আবার লাগবে; tick → আবার দিন;
//              tap → every time it was bought
//   বাকি ও পেমেন্ট — the due, take money, the khata from the first day (PastCollections: wrong জমা → বাতিল with reason)
//   রোগী · পয়েন্ট ও গ্রুপ
// Numbers: customerBook.js (one calculation for drawer + page).

import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LayoutDashboard, Receipt, Pill, Wallet, HeartPulse, Gift, Pencil, Trash2, Undo2, Users, RotateCcw, HandCoins, MapPin, Phone } from 'lucide-react';
import { Badge, Button, Card, Drawer, EmptyState } from '../../ui/kit';
import PartyProfile from '../../ui/PartyProfile';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import useCan from '../../lib/useCan';
import { useCustomer, useSellTo, CustomerJobs, CustomerNumbers, CustomerTodo, RegularMeds } from './CustomerPeek';
import { customerMeds } from './customerBook';
import { PastCollections, PointsCard, PatientPart, useRemoveCustomers } from './Customers';
import { QuickAddCustomerForm } from './P1_CustomerPicker';
import { openQuick } from './QuickSheet';
import { customerApp } from '../../lib/contact';
import { useTab } from '../admin/common';
import { taka, fmtDate, fmtTime, fmtQty, digits as numText, cx } from '../../lib/format';

const DAY = 864e5;
const WHEN = (L) => [
    { value: '30', label: L('৩০ দিন', '30 days') },
    { value: '90', label: L('৩ মাস', '3 months') },
    { value: '180', label: L('৬ মাস', '6 months') },
    { value: '365', label: L('১ বছর', '1 year') },
];
const fromOf = (days) => (days ? new Date(Date.now() - Number(days) * DAY) : null);
const tile = '!h-14 flex-col !gap-0.5 !px-1 !text-xs sm:!h-11 sm:flex-row sm:!gap-1.5 sm:!px-4 sm:!text-sm';

export default function CustomerProfile() {
    const { id } = useParams();
    const { st, c, bills, meds, sums } = useCustomer(id);
    const { L } = st;
    const can = useCan();
    const nav = useNavigate();
    const removeCustomers = useRemoveCustomers();
    const [, setTab] = useTab('overview');
    const [editing, setEditing] = useState(false);
    if (!c) return <EmptyState icon={Users} title={L('এই কাস্টমার নেই', 'Customer not found')} text={L('হয়তো লিস্ট থেকে সরানো হয়েছে, বা লিংক ভুল।', 'Maybe removed, or a wrong link.')} actionLabel={L('কাস্টমার লিস্ট', 'Customer list')} to="/pharmacy/customers" />;
    const canEdit = ['pharmacy-customers-edit', 'pharmacy-customers-credit', 'pharmacy-customers-opening-due'].some(can);
    const due = meds.filter((m) => m.dueAgain).length;
    const tabs = [
        { value: 'overview', icon: LayoutDashboard, label: L('ওভারভিউ', 'Overview') },
        { value: 'bills', icon: Receipt, label: L('কেনাকাটা', 'Purchases'), count: numText(bills.length) },
        { value: 'meds', icon: Pill, label: L('ওষুধ', 'Medicines'), count: due ? numText(due) : undefined },
        { value: 'due', icon: Wallet, label: L('বাকি ও পেমেন্ট', 'Due & payments') },
        { value: 'patient', icon: HeartPulse, label: L('রোগী', 'Patient') },
        { value: 'points', icon: Gift, label: L('পয়েন্ট ও গ্রুপ', 'Points & groups') },
    ];
    return (
        <>
            <PartyProfile
                back={{ to: '/pharmacy/customers', label: L('কাস্টমার ও রোগী', 'Customers & patients') }}
                title={c.name}
                initial={c.photo ? <img src={c.photo} alt="" className="h-full w-full rounded-2xl object-cover" /> : c.name[0]}
                badge={
                    <>
                        {/* on the app → their name / phone are theirs (edit form says so) */}
                        {customerApp(st, c) && <Badge tone="blue">{L('অ্যাপে আছে', 'On the app')}</Badge>}
                        {c.archived ? <Badge tone="slate">{L('লিস্ট থেকে সরানো', 'Removed from list')}</Badge> : c.limit && c.due > c.limit ? <Badge tone="red">{L('সীমা পার', 'Over limit')}</Badge> : null}
                    </>
                }
                subtitle={
                    <span className="inline-flex flex-wrap items-center gap-x-2">
                        <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="h-3.5 w-3.5" /> {c.phone ? numText(c.phone) : L('নম্বর নেই', 'No number')}
                        </span>
                        {c.nickname && <span className="text-ink">“{c.nickname}”</span>}
                        {c.address && (
                            <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" /> {c.address}
                            </span>
                        )}
                    </span>
                }
                // owner 2026-11-27: বিক্রি off the page head (selling starts at the counter, or from "আবার দিন" below);
                // এডিট / ডিলিট up here instead of at the bottom of ওভারভিউ — found without scrolling, on every tab
                actionCols={5}
                actions={
                    <>
                        <CustomerJobs c={c} bare tile={tile} noSell />
                        {canEdit && c.id !== 0 && (
                            <Button variant="outline" className={tile} onClick={() => setEditing(true)}>
                                <Pencil className="h-4 w-4 shrink-0" /> {L('এডিট', 'Edit')}
                            </Button>
                        )}
                        {can('pharmacy-customers-delete') && c.id !== 0 &&
                            (c.archived ? (
                                <Button variant="outline" className={tile} onClick={() => removeCustomers([c], true)}>
                                    <Undo2 className="h-4 w-4 shrink-0" /> {L('ফিরিয়ে আনুন', 'Restore')}
                                </Button>
                            ) : (
                                <Button variant="outline" className={cx(tile, 'text-rose-700 hover:bg-rose-50')} onClick={async () => (await removeCustomers([c])) && nav('/pharmacy/customers')}>
                                    <Trash2 className="h-4 w-4 shrink-0" /> {L('ডিলিট', 'Delete')}
                                </Button>
                            ))}
                    </>
                }
                tabs={tabs}
            >
                {(tab) => (
                    <>
                        {tab === 'overview' && (
                            <div className="space-y-3">
                                <Card className="p-2">
                                    <CustomerNumbers c={c} sums={sums} className="lg:grid-cols-4" />
                                </Card>
                                <Card className="p-4">
                                    <div className="mb-2 font-semibold">{L('এখন যা করার', 'To do now')}</div>
                                    <CustomerTodo c={c} meds={meds} max={5} />
                                </Card>
                                <Card className="p-4">
                                    <div className="mb-2 font-semibold">{L('নিয়মিত যে ওষুধ নেন', 'Medicines they take regularly')}</div>
                                    <RegularMeds c={c} meds={meds} max={10} onMore={() => setTab('meds')} />
                                </Card>
                            </div>
                        )}
                        {tab === 'bills' && <BillsTab st={st} c={c} bills={bills} />}
                        {tab === 'meds' && <MedsTab st={st} c={c} bills={bills} />}
                        {tab === 'due' && (
                            <div className="space-y-3">
                                <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                                    <div>
                                        <div className="text-sm text-muted">{L('এখন বাকি', 'Due now')}</div>
                                        <div className={cx('text-2xl font-semibold tabular-nums', c.due > 0 && 'text-amber-700')}>{taka(c.due)}</div>
                                        <div className="text-xs text-muted">
                                            {[c.limit && L(`সীমা ${taka(c.limit)}`, `limit ${taka(c.limit)}`), c.since && c.due > 0 && L(`প্রথম বাকি ${fmtDate(c.since)}`, `first due ${fmtDate(c.since)}`), c.advance > 0 && L(`অগ্রিম ${taka(c.advance)}`, `advance ${taka(c.advance)}`)].filter(Boolean).join(' · ')}
                                        </div>
                                    </div>
                                    {can('pharmacy-dues-collect') && (
                                        <Button onClick={() => openQuick('collect', { customerId: c.id })}>
                                            <HandCoins className="h-4 w-4" /> {L('টাকা নিন', 'Take money')}
                                        </Button>
                                    )}
                                </Card>
                                <Card className="p-4">
                                    <PastCollections c={c} />
                                </Card>
                            </div>
                        )}
                        {tab === 'patient' && <PatientPart c={c} />}
                        {tab === 'points' && <PointsCard c={c} />}
                    </>
                )}
            </PartyProfile>
            <Drawer open={editing} onClose={() => setEditing(false)} title={L('কাস্টমার এডিট', 'Edit customer')}>
                {editing && <QuickAddCustomerForm key={c.id} customer={c} onCancel={() => setEditing(false)} onSaved={() => setEditing(false)} />}
            </Drawer>
        </>
    );
}

/** One bill opened: its medicines, paid / due, how. Older visits say they came from before the app. */
function BillDrawer({ st, b, onClose, onMed }) {
    const { L } = st;
    return (
        <Drawer open onClose={onClose} title={b.old ? L('আগের কেনা', 'Earlier purchase') : `${L('বিল', 'Bill')} ${b.id}`} subtitle={`${fmtDate(b.at)} ${fmtTime(b.at)}`}>
            <div className="space-y-3">
                <dl className="divide-y divide-line rounded-xl text-sm ring-1 ring-line">
                    {[
                        [L('মোট', 'Total'), taka(b.total)],
                        !b.old && [L('দিলেন', 'Paid'), taka(b.paid)],
                        b.total > b.paid && [L('বাকিতে', 'On credit'), taka(b.total - b.paid)],
                        b.method && [L('কীভাবে', 'How'), L({ Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Rocket: 'রকেট', Card: 'কার্ড', Bank: 'ব্যাংক', Due: 'বাকিতে', Split: 'ভাগ করে' }[b.method] || b.method, b.method)],
                        b.rxId && [L('প্রেসক্রিপশন', 'Prescription'), b.rxId],
                        b.voided && [L('অবস্থা', 'State'), L('বাতিল', 'Voided')],
                    ]
                        .filter(Boolean)
                        .map(([k, v]) => (
                            <div key={k} className="flex justify-between gap-3 px-3 py-2">
                                <dt className="text-muted">{k}</dt>
                                <dd className="font-medium">{v}</dd>
                            </div>
                        ))}
                </dl>
                <ul className="divide-y divide-line rounded-xl text-sm ring-1 ring-line">
                    {b.lines.map((l, i) => (
                        <li key={i}>
                            <button type="button" onClick={() => l.m && onMed(l.medicineId)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50">
                                <span>
                                    {l.m?.brand || '—'} <span className="text-xs text-muted">· {fmtQty(l.qty, l.unit)}</span>
                                </span>
                                <b className="tabular-nums">{l.amount != null ? taka(l.amount) : '—'}</b>
                            </button>
                        </li>
                    ))}
                </ul>
                {b.old && <p className="text-xs text-muted">{L('অ্যাপ চালুর আগের কেনা (নমুনা) — টাকা দিনের মোট হিসাবে আছে।', 'A purchase from before the app (sample) — its money is in the day totals.')}</p>}
            </div>
        </Drawer>
    );
}

/** কেনাকাটা — every bill; ?bill= opens one (the drawer's "শেষ ৫টা" links here). */
function BillsTab({ st, c, bills }) {
    const { L } = st;
    const [params, setParams] = useSearchParams();
    const openId = params.get('bill');
    const setOpen = (v) => {
        const p = new URLSearchParams(params);
        if (v) p.set('bill', v);
        else p.delete('bill');
        setParams(p, { replace: true });
    };
    const [medOpen, setMedOpen] = useState(null);
    const F0 = { search: '', kind: '', when: '' };
    const [f, setF] = useState(F0);
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        const from = fromOf(f.when);
        return bills
            .filter((b) => !from || new Date(b.at) >= from)
            .filter((b) => !f.kind || (f.kind === 'credit' ? b.total > b.paid : f.kind === 'old' ? b.old : !b.old && b.total <= b.paid))
            .filter((b) => !q || `${b.id} ${b.lines.map((l) => l.m?.brand || '').join(' ')}`.toLowerCase().includes(q));
    }, [bills, f]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f] });
    const open = bills.find((b) => b.id === openId);
    if (!bills.length) return <EmptyState icon={Receipt} title={L('কোনো কেনাকাটা নেই', 'No purchases')} text={L('এই কাস্টমারের নামে বিক্রি করলে বিলগুলো এখানে দেখাবে।', 'Bills show here when you sell in this customer name.')} />;
    const names = (b) => b.lines.map((l) => l.m?.brand).filter(Boolean).join(', ');
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={L('কেনাকাটা', 'Purchases')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('বিল নং / ওষুধ', 'Bill no. / medicine') },
                    { name: 'when', type: 'select', showInToolbar: true, label: L('কবে', 'When'), placeholder: L('সব সময়', 'All time'), options: WHEN(L) },
                    { name: 'kind', type: 'select', label: L('ধরন', 'Kind'), placeholder: L('সব', 'All'), options: [{ value: 'credit', label: L('বাকিতে', 'On credit') }, { value: 'paid', label: L('পুরো দাম দিয়ে', 'Fully paid') }, { value: 'old', label: L('অ্যাপের আগের', 'Before the app') }] },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('কবে', 'When'), width: '130px' },
                    { label: L('ওষুধ', 'Medicines') },
                    { label: L('বিল', 'Bill'), width: '130px' },
                    { label: L('মোট', 'Total'), width: '120px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(b) => b.id}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                renderRow={(b) => (
                    <DataTableRow key={b.id} onClick={() => setOpen(b.id)} className="cursor-pointer">
                        <DataTableCell className="text-xs text-muted">{fmtDate(b.at)}</DataTableCell>
                        <DataTableCell className="text-sm">{names(b) || '—'}</DataTableCell>
                        <DataTableCell className="text-xs text-muted">{b.old ? L('আগের খাতা', 'Old book') : b.id}</DataTableCell>
                        <DataTableCell className="text-right">
                            <b className="tabular-nums">{taka(b.total)}</b>
                            {b.total > b.paid && <div className="text-xs text-amber-700">{L('বাকি', 'due')} {taka(b.total - b.paid)}</div>}
                        </DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(b) => (
                    <Card className="p-3.5" onClick={() => setOpen(b.id)}>
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 text-sm">
                                <div className="truncate font-medium">{names(b) || '—'}</div>
                                <div className="text-xs text-muted">
                                    {fmtDate(b.at)} · {b.old ? L('আগের খাতা', 'Old book') : b.id}
                                </div>
                            </div>
                            <div className="shrink-0 text-right">
                                <b className="tabular-nums">{taka(b.total)}</b>
                                {b.total > b.paid && <div className="text-xs text-amber-700">{L('বাকি', 'due')} {taka(b.total - b.paid)}</div>}
                            </div>
                        </div>
                    </Card>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
            {open && <BillDrawer st={st} b={open} onClose={() => setOpen(null)} onMed={(mid) => (setOpen(null), setMedOpen(mid))} />}
            {medOpen && <MedDrawer st={st} c={c} med={customerMeds(bills).find((m) => m.id === medOpen)} onClose={() => setMedOpen(null)} onBill={(bid) => (setMedOpen(null), setOpen(bid))} />}
        </div>
    );
}

/** One medicine with this customer: every time it was bought (date, how much, money) — a bill opens. */
function MedDrawer({ st, c, med, onClose, onBill }) {
    const { L } = st;
    const sell = useSellTo();
    if (!med) return null;
    return (
        <Drawer open onClose={onClose} title={med.m.brand} subtitle={c.name}>
            <div className="space-y-3">
                <dl className="grid grid-cols-2 gap-2 text-sm">
                    {[
                        [L('কতবার', 'Times'), L(`${numText(med.times)} বার`, `${numText(med.times)} times`)],
                        [L('মোট', 'In all'), fmtQty(med.total, med.unit)],
                        [L('কত দিন পরপর', 'Every'), med.gap ? L(`~${numText(med.gap)} দিনে`, `~${numText(med.gap)} days`) : '—'],
                        [L('মোট টাকা', 'Money'), taka(med.amount)],
                    ].map(([k, v]) => (
                        <div key={k} className="rounded-xl bg-slate-50 p-2.5">
                            <dt className="text-xs text-muted">{k}</dt>
                            <dd className="font-semibold">{v}</dd>
                        </div>
                    ))}
                </dl>
                {med.dueAgain && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">{L(`আবার লাগার সময় হয়েছে — শেষ নিয়েছেন ${numText(med.since)} দিন আগে`, `Due again — last taken ${numText(med.since)} days ago`)}</p>}
                <Button onClick={() => sell(c, [{ medicineId: med.id, qty: med.lastQty, unit: med.unit }])}>
                    <RotateCcw className="h-4 w-4" /> {L(`আবার দিন — ${fmtQty(med.lastQty, med.unit)}`, `Give again — ${fmtQty(med.lastQty, med.unit)}`)}
                </Button>
                <div className="text-xs font-medium text-muted">{L('প্রতিবার — চাপলে বিল খোলে', 'Every time — tap to open the bill')}</div>
                <ul className="divide-y divide-line rounded-xl text-sm ring-1 ring-line">
                    {med.bills.map((x, i) => (
                        <li key={i}>
                            <button type="button" onClick={() => onBill(x.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50">
                                <span>
                                    {fmtDate(x.at)} · {fmtQty(x.qty, x.unit)} <span className="text-xs text-muted">· {x.old ? L('আগের খাতা', 'old book') : x.id}</span>
                                </span>
                                <b className="tabular-nums">{taka(x.amount)}</b>
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        </Drawer>
    );
}

/** ওষুধ — one row per medicine (filter: কবে · দেখান সব / নিয়মিত / আবার লাগবে), tick → আবার দিন, tap → its history. */
function MedsTab({ st, c, bills }) {
    const { L } = st;
    const sell = useSellTo();
    const F0 = { search: '', when: '', show: '' };
    const [f, setF] = useState(F0);
    const [sel, setSel] = useState({});
    const [open, setOpen] = useState(null);
    const [bill, setBill] = useState(null);
    const all = useMemo(() => customerMeds(bills, { from: fromOf(f.when) }), [bills, f.when]);
    const rows = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return all.filter((m) => (f.show === 'regular' ? m.regular : f.show === 'due' ? m.dueAgain : true)).filter((m) => !q || `${m.m.brand} ${m.m.generic || ''} ${m.m.company || ''}`.toLowerCase().includes(q));
    }, [all, f]);
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f] });
    if (!bills.length) return <EmptyState icon={Pill} title={L('এখনো কোনো ওষুধ নেননি', 'No medicines yet')} text={L('এই নামে বিক্রি করলে ওষুধ ধরে হিসাব এখানে দেখাবে।', 'Sell in this name and the medicine-wise list shows here.')} />;
    const picked = all.filter((m) => sel[m.id]);
    const ids = tbl.data.map((m) => m.id);
    const selection = {
        isSelected: (id) => !!sel[id],
        toggleOne: (id, on) => setSel((p) => ({ ...p, [id]: on })),
        togglePage: (on) => setSel((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, on])) })),
        isPageSelected: ids.length > 0 && ids.every((id) => sel[id]),
        isPagePartiallySelected: ids.some((id) => sel[id]) && !ids.every((id) => sel[id]),
        entityName: L('ওষুধ', 'medicine'),
        anySelected: picked.length > 0,
    };
    const giveAgain = () => sell(c, picked.map((m) => ({ medicineId: m.id, qty: m.lastQty, unit: m.unit })));
    const meta = (m) => [m.gap ? L(`~${numText(m.gap)} দিনে`, `~every ${numText(m.gap)} days`) : '', L(`শেষ ${fmtDate(m.last)}`, `last ${fmtDate(m.last)}`)].filter(Boolean).join(' · ');
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={L(`ওষুধ · ${numText(all.length)}টা`, `Medicines · ${numText(all.length)}`)}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                toolbarActions={
                    <Button disabled={!picked.length} onClick={giveAgain}>
                        <RotateCcw className="h-4 w-4" /> {L(`আবার দিন (${numText(picked.length)})`, `Give again (${numText(picked.length)})`)}
                    </Button>
                }
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / জেনেরিক', 'Medicine / generic') },
                    { name: 'show', type: 'select', showInToolbar: true, label: L('দেখান', 'Show'), placeholder: L('সব ওষুধ', 'All medicines'), options: [{ value: 'regular', label: L('নিয়মিত (৩+ বার)', 'Regular (3+ times)') }, { value: 'due', label: L('আবার লাগবে', 'Due again') }] },
                    { name: 'when', type: 'select', label: L('কবে', 'When'), placeholder: L('সব সময়', 'All time'), options: WHEN(L) },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('ওষুধ', 'Medicine') },
                    { label: L('কতবার', 'Times'), width: '90px', className: 'text-right' },
                    { label: L('মোট কত', 'How much'), width: '120px', className: 'text-right' },
                    { label: L('কত দিন পরপর · শেষ', 'Every · last'), width: '210px' },
                    { label: L('টাকা', 'Money'), width: '110px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(m) => m.id}
                selection={selection}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                renderRow={(m) => (
                    <DataTableRow key={m.id} onClick={() => setOpen(m.id)} className="cursor-pointer">
                        <DataTableCell>
                            <div className="font-medium">{m.m.brand}</div>
                            <div className="flex flex-wrap gap-1 text-xs text-muted">
                                {m.m.generic}
                                {m.dueAgain && <Badge tone="amber">{L('আবার লাগবে', 'Due again')}</Badge>}
                            </div>
                        </DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{numText(m.times)}</DataTableCell>
                        <DataTableCell className="text-right tabular-nums">{fmtQty(m.total, m.unit)}</DataTableCell>
                        <DataTableCell className="text-xs text-muted">{meta(m)}</DataTableCell>
                        <DataTableCell className="text-right tabular-nums">{taka(m.amount)}</DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(m) => (
                    <Card className="p-3.5" onClick={() => setOpen(m.id)}>
                        <div className="flex items-start gap-3">
                            <input type="checkbox" className="mt-1 h-5 w-5 accent-brand-600" checked={!!sel[m.id]} onClick={(e) => e.stopPropagation()} onChange={(e) => setSel({ ...sel, [m.id]: e.target.checked })} aria-label={m.m.brand} />
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">
                                    {m.m.brand} {m.dueAgain && <Badge tone="amber">{L('আবার লাগবে', 'Due again')}</Badge>}
                                </div>
                                <div className="text-xs text-muted">
                                    {L(`${numText(m.times)} বার · মোট ${fmtQty(m.total, m.unit)}`, `${numText(m.times)} times · ${fmtQty(m.total, m.unit)} in all`)}
                                </div>
                                <div className="text-xs text-muted">{meta(m)}</div>
                            </div>
                            <b className="shrink-0 tabular-nums">{taka(m.amount)}</b>
                        </div>
                    </Card>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
            />
            {/* phone: the toolbar button is hidden in the filter sheet → a sticky one at the bottom while something is ticked */}
            {picked.length > 0 && (
                <div className="sticky bottom-20 z-10 mt-3 flex justify-center md:hidden">
                    <Button onClick={giveAgain} className="shadow-lg">
                        <RotateCcw className="h-4 w-4" /> {L(`আবার দিন (${numText(picked.length)})`, `Give again (${numText(picked.length)})`)}
                    </Button>
                </div>
            )}
            {open != null && <MedDrawer st={st} c={c} med={all.find((m) => m.id === open)} onClose={() => setOpen(null)} onBill={(bid) => (setOpen(null), setBill(bid))} />}
            {bill && bills.find((b) => b.id === bill) && <BillDrawer st={st} b={bills.find((b) => b.id === bill)} onClose={() => setBill(null)} onMed={(mid) => (setBill(null), setOpen(mid))} />}
        </div>
    );
}
