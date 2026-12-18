// Owner: Agent P2. DGDA registers:
//   Dispensing register      — every Rx-only / controlled line sold (from P1's `reg_dispensing`)
//   Controlled-drug register — per controlled medicine, per day: opening · received · dispensed · other out · closing
//   Expiry / Destruction     — expiry claims, return challans, quarantine and destruction entries
//   VAT                      — monthly taxable sales + VAT (moved here from the old সব রিপোর্ট, owner 2026-11-24)
// Page name: সরকারি খাতা (DGDA registers + VAT — what an inspector / the VAT office asks for).
// Export = CSV built in the browser (Latin digits for spreadsheets); Print = paper view.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import VatReport from './VatReport';
import { ScrollText, ShieldAlert, CalendarX2, Download, Printer, Search, Info, ShoppingCart, ClipboardList, FileText } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, Field, Input, PageHeader, Select, Stat, ChipTabs, EmptyState, CheckRow, statusLabel } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { fmtDate, fmtTime, fmtNum, fmtQty, unitBase, unitName, taka, cx } from '../../lib/format';
import { downloadCsv, PrintSheet, PrintHeader } from './P2_shared';

/** the Rx reference as the owner reads it — a paper prescription is stored as "Paper Rx" */
const rxRefBn = (v) => String(v || '').replace(/^Paper Rx/, 'কাগজের প্রেসক্রিপশন');
const dayKey = (iso) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Local calendar day key, offset days from today (lib daysFromNow() is UTC-based). */
const localDay = (offset = 0) => dayKey(new Date(Date.now() + offset * 864e5).toISOString());
// Both spellings ever written are read ('Sale Return' from returns, 'Opening Stock' from import) — new writes use the first.
const IN_TYPES = ['Purchase', 'Goods Receive', 'Transfer In', 'Quarantine Release', 'Sales Return', 'Sale Return', 'Opening', 'Opening Stock'];
const csvDate = (v) => fmtDate(v, 'en');
const when = (iso) => `${fmtDate(iso)} ${fmtTime(iso)}`;

/**
 * Register rows = the live register only (an inspection book never shows made-up rows). Rows of a voided bill are
 * left out of the book and every count; `voided` says how many were left out.
 */
export function useDispensing() {
    const { reg_dispensing } = useStore();
    const live = Array.isArray(reg_dispensing) ? reg_dispensing : [];
    return { rows: live.filter((r) => !r.voided), voided: live.filter((r) => r.voided).length, demo: false, empty: !live.length };
}

export default function Registers() {
    const { L } = useStore();
    // ?tab= so other pages can open one register (old সব রিপোর্ট → VAT / নিয়ন্ত্রিত ওষুধ links land here)
    const [params, setParams] = useSearchParams();
    const tab = ['dispensing', 'controlled', 'expiry', 'vat'].includes(params.get('tab')) ? params.get('tab') : 'dispensing';
    const setTab = (t) => setParams(t === 'dispensing' ? {} : { tab: t }, { replace: true });
    return (
        <div>
            <PageHeader title="সরকারি খাতা" en="DGDA registers & VAT" subtitle={L('ঔষধ প্রশাসনের পরিদর্শন আর VAT রিটার্নের খাতা — বিক্রি থেকে নিজে থেকে তৈরি, হাতে লেখার দরকার নেই।', 'Inspection-ready registers and VAT, built from sales automatically.')} />
            <HowItWorks
                id="ph-registers"
                steps={[
                    { icon: ShoppingCart, t: 'Rx ওষুধ বিক্রি' },
                    { icon: ClipboardList, t: 'খাতায় নিজে ওঠে' },
                    { icon: FileText, t: 'প্রিন্ট করে সই' },
                ]}
                note="রোগী, ডাক্তার, পরিমাণ বিক্রি থেকে নিজে লেখা হয়। নিয়ন্ত্রিত ওষুধের খাতা প্রিন্ট করে ফার্মাসিস্ট (রেজি. নম্বরসহ) আর মালিক সই করবেন।"
            />
            <ChipTabs
                className="mb-3"
                aria-label={L('রেজিস্টার বাছুন', 'Choose register')}
                items={[
                    { value: 'dispensing', label: L('ওষুধ দেওয়ার খাতা', 'Dispensing') },
                    { value: 'controlled', label: L('নিয়ন্ত্রিত ওষুধ', 'Controlled drug') },
                    { value: 'expiry', label: L('মেয়াদ শেষ ও ধ্বংস', 'Expiry / Destruction') },
                    { value: 'vat', label: 'VAT' },
                ]}
                value={tab}
                onChange={setTab}
            />
            {tab === 'dispensing' && <Dispensing />}
            {tab === 'controlled' && <Controlled />}
            {tab === 'expiry' && <ExpiryRegister />}
            {tab === 'vat' && <VatReport />}
        </div>
    );
}

/* ---------------- Dispensing ---------------- */

function Dispensing() {
    const { medicines, notify, L } = useStore();
    const { rows: all, empty, voided } = useDispensing();
    // one filter object for the card header (core DataTableFilters) — same fields a register endpoint would take
    const DF0 = { search: '', range: '30', from: localDay(-30), from_end: localDay(0), med: '', controlled: '' };
    const [df, setDf] = useState(DF0);
    const { range, from, from_end: to, search: q } = df;
    const medId = df.med || 'all';
    const onlyControlled = !!df.controlled;
    const [print, setPrint] = useState(false);
    const med = (id) => medicines.find((m) => m.id === id);

    const rows = all
        .filter((r) => {
            const d = dayKey(r.at);
            if (range === 'custom') return d >= from && d <= to;
            return !range || range === 'all' || d >= localDay(-Number(range)); // empty = সব সময় (filter reset)
        })
        .filter((r) => (medId === 'all' || r.medicineId === Number(medId)) && (!onlyControlled || r.controlled))
        .filter((r) => !q || `${r.patientName} ${r.patientPhone} ${r.prescriber} ${r.prescriberReg} ${r.rxRef} ${r.invoiceId}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.at.localeCompare(a.at));
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [df] }); // the screen pages; CSV and print take every row

    const exportCsv = () => {
        const ok = downloadCsv(
            `dispensing-register-${localDay(0)}.csv`,
            ['Date', 'Time', 'Invoice', 'Medicine', 'Generic', 'Qty', 'Unit', 'Patient', 'Phone', 'Prescriber', 'Reg no', 'Rx ref', 'Controlled', 'Pharmacist'],
            rows.map((r) => [csvDate(r.at), fmtTime(r.at, 'en'), r.invoiceId, med(r.medicineId)?.brand, med(r.medicineId)?.generic, r.qty, r.unit, r.patientName, r.patientPhone, r.prescriber, r.prescriberReg, r.noRx ? `${r.rxRef} (${r.noRxReason})` : r.rxRef, r.controlled ? 'Yes' : 'No', r.pharmacist]),
        );
        notify(ok ? L(`${fmtNum(rows.length)}টি এন্ট্রি ডাউনলোড হয়েছে`, `${rows.length} entries downloaded`) : L('ডাউনলোড করা যায়নি', 'Export failed'), ok ? 'success' : 'error');
    };

    return (
        <div className="space-y-3">
            {empty && (
                <div className="flex items-start gap-2 rounded-xl bg-sky-50 p-2.5 text-xs text-sky-900 ring-1 ring-sky-200">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" /> {L('এখনো কোনো এন্ট্রি নেই — প্রেসক্রিপশনের / নিয়ন্ত্রিত ওষুধ বিক্রি করলে (কাউন্টার বা অনলাইন অর্ডার) এখানে নিজে থেকে উঠবে।', 'No entries yet — Rx/controlled sales appear here.')}
                </div>
            )}
            {voided > 0 && <p className="text-xs text-muted">{L(`বাতিল বিলের ${fmtNum(voided)}টা এন্ট্রি খাতা ও হিসাব থেকে বাদ — অডিট লগে আছে।`, `${voided} voided entries left out (in the audit log).`)}</p>}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('এন্ট্রি', 'Entries')} value={fmtNum(rows.length)} />
                <Stat label={L('নিয়ন্ত্রিত', 'Controlled')} value={fmtNum(rows.filter((r) => r.controlled).length)} tone="red" />
                <Stat label={L('রোগী', 'Patients')} value={fmtNum(new Set(rows.map((r) => r.patientPhone || r.patientName)).size)} />
                <Stat label={L('ডাক্তার', 'Prescribers')} value={fmtNum(new Set(rows.map((r) => r.prescriberReg || r.prescriber)).size)} className="hidden md:block" />
            </div>
            {/* the same card header + full-width table + paging as every list; CSV / প্রিন্ট sit in the bar */}
            <DataTableFilters
                variant="dropdown"
                title={L('ওষুধ দেওয়ার খাতা', 'Dispensing register')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={df}
                setFilters={setDf}
                onReset={() => setDf({ ...DF0, range: 'all' })}
                toolbarActions={
                    <>
                        <Button variant="outline" onClick={exportCsv} title={L('ডাউনলোড (CSV)', 'Export CSV')}>
                            <Download className="h-4 w-4" /> CSV
                        </Button>
                        <Button variant="outline" onClick={() => setPrint(true)}>
                            <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                        </Button>
                    </>
                }
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('রোগী / ফোন / ডাক্তার / রেজি.', 'Patient / phone / doctor / reg') },
                    { name: 'range', type: 'select', showInToolbar: true, label: L('সময়', 'Range'), placeholder: L('সব সময়', 'All time'), options: [{ value: '7', label: L('৭ দিন', '7 days') }, { value: '30', label: L('৩০ দিন', '30 days') }, { value: 'custom', label: L('তারিখ বাছুন', 'Pick dates') }] },
                    ...(range === 'custom' ? [{ name: 'from', type: 'date-range', label: L('কবে থেকে কবে', 'From – to') }] : []),
                    { name: 'med', type: 'select', label: L('ওষুধ', 'Medicine'), placeholder: L('প্রেসক্রিপশনের সব ওষুধ', 'All Rx medicines'), options: medicines.filter((m) => m.rx || m.controlled).map((m) => ({ value: String(m.id), label: m.brand })) },
                    { name: 'controlled', type: 'toggle', label: L('শুধু নিয়ন্ত্রিত ওষুধ', 'Only controlled') },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('তারিখ', 'Date'), width: '120px' },
                    { label: L('বিল', 'Invoice'), width: '110px' },
                    { label: L('ওষুধ', 'Medicine'), width: '170px' },
                    { label: L('পরিমাণ', 'Qty'), width: '110px' },
                    { label: L('রোগী', 'Patient'), width: '170px' },
                    { label: L('ডাক্তার', 'Prescriber'), width: '180px' },
                    { label: L('প্রেসক্রিপশন', 'Rx'), width: '160px' },
                    { label: L('ফার্মাসিস্ট', 'Pharmacist'), width: '120px' },
                ]}
                data={tbl.data}
                rowKey={(r) => r.id}
                notFoundMessage={L('এই বাছাইয়ে কোনো এন্ট্রি নেই — সময় বা ওষুধ বদলে দেখুন।', 'No entries for this filter')}
                renderRow={(r) => (
                    <DataTableRow key={r.id}>
                        <DataTableCell className="whitespace-nowrap text-xs">{when(r.at)}</DataTableCell>
                        <DataTableCell>{r.invoiceId}</DataTableCell>
                        <DataTableCell>
                            {med(r.medicineId)?.brand} {r.controlled && <Badge tone="red">{L('নি.', 'C')}</Badge>}
                        </DataTableCell>
                        <DataTableCell className="whitespace-nowrap">{fmtQty(r.qty, r.unit)}</DataTableCell>
                        <DataTableCell>
                            {r.patientName}
                            <div className="text-xs text-muted">{r.patientPhone}</div>
                        </DataTableCell>
                        <DataTableCell>
                            {r.prescriber}
                            <div className="text-xs text-muted">{r.prescriberReg}</div>
                        </DataTableCell>
                        <DataTableCell>
                            {r.noRx ? (
                                <span className={r.category === 'Antibiotic' ? 'text-rose-700' : 'text-amber-800'}>
                                    {rxRefBn(r.rxRef)}
                                    <span className="block text-[11px] opacity-80">{r.noRxReason}{r.category === 'Antibiotic' ? ' · অ্যান্টিবায়োটিক' : ''}</span>
                                </span>
                            ) : (
                                rxRefBn(r.rxRef)
                            )}
                        </DataTableCell>
                        <DataTableCell>{r.pharmacist}</DataTableCell>
                    </DataTableRow>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                mobileCard={(r) => {
                            const m = med(r.medicineId);
                            return (
                                <Card key={r.id} className="p-3.5">
                                    <div className="flex items-start gap-2">
                                        <div className="min-w-0 flex-1">
                                            <div className="font-semibold">
                                                {m?.brand} · {fmtQty(r.qty, r.unit)}
                                            </div>
                                            <div className="text-xs text-muted">
                                                {when(r.at)} · {r.invoiceId}
                                            </div>
                                        </div>
                                        {r.controlled && <Badge tone="red">{L('নিয়ন্ত্রিত', 'Controlled')}</Badge>}
                                    </div>
                                    <div className="mt-2 text-sm">
                                        {r.patientName} <span className="text-xs text-muted">{r.patientPhone}</span>
                                    </div>
                                    <div className="text-xs text-muted">
                                        {r.prescriber} · {r.prescriberReg} · {rxRefBn(r.rxRef)}{r.noRx ? ` (${r.noRxReason})` : ''} · {L('ফার্মাসিস্ট', 'Pharmacist')} {r.pharmacist}
                                    </div>
                                </Card>
                            );
                }}
            />
            <PrintSheet open={print} onClose={() => setPrint(false)} title={L('ওষুধ দেওয়ার খাতা — প্রিন্ট', 'Dispensing register — print')}>
                <PrintHeader title={L('ওষুধ দেওয়ার খাতা (প্রেসক্রিপশনের / নিয়ন্ত্রিত)', 'Dispensing Register (Rx-only / Controlled)')} sub={`${fmtNum(rows.length)} ${L('এন্ট্রি', 'entries')} · ${fmtDate(new Date())}`} />
                <DispensingTable rows={rows} med={med} paper />
            </PrintSheet>
        </div>
    );
}

function DispensingTable({ rows, med, paper }) {
    const { L } = useStore();
    const th = paper ? 'py-1 pr-2' : 'px-3 py-2.5';
    const td = paper ? 'py-1 pr-2' : 'px-3 py-2';
    return (
        <table className={cx('w-full', paper ? 'text-[11px]' : 'min-w-[860px] text-sm')}>
            <thead className={cx('text-left text-xs text-muted', !paper && 'bg-slate-50')}>
                <tr>
                    <th className={th}>{L('তারিখ', 'Date')}</th>
                    <th className={th}>{L('বিল', 'Invoice')}</th>
                    <th className={th}>{L('ওষুধ', 'Medicine')}</th>
                    <th className={th}>{L('পরিমাণ', 'Qty')}</th>
                    <th className={th}>{L('রোগী', 'Patient')}</th>
                    <th className={th}>{L('ডাক্তার', 'Prescriber')}</th>
                    <th className={th}>{L('প্রেসক্রিপশন', 'Rx')}</th>
                    <th className={th}>{L('ফার্মাসিস্ট', 'Pharmacist')}</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-line">
                {rows.map((r) => (
                    <tr key={r.id}>
                        <td className={cx(td, 'whitespace-nowrap text-xs')}>{when(r.at)}</td>
                        <td className={td}>{r.invoiceId}</td>
                        <td className={td}>
                            {med(r.medicineId)?.brand} {r.controlled && <Badge tone="red">{L('নি.', 'C')}</Badge>}
                        </td>
                        <td className={cx(td, 'whitespace-nowrap')}>{fmtQty(r.qty, r.unit)}</td>
                        <td className={td}>
                            {r.patientName}
                            <div className="text-xs text-muted">{r.patientPhone}</div>
                        </td>
                        <td className={td}>
                            {r.prescriber}
                            <div className="text-xs text-muted">{r.prescriberReg}</div>
                        </td>
                        <td className={td}>
                            {r.noRx ? (
                                <span className={r.category === 'Antibiotic' ? 'text-rose-700' : 'text-amber-800'}>
                                    {rxRefBn(r.rxRef)}
                                    <span className="block text-[11px] opacity-80">{r.noRxReason}{r.category === 'Antibiotic' ? ' · অ্যান্টিবায়োটিক' : ''}</span>
                                </span>
                            ) : (
                                rxRefBn(r.rxRef)
                            )}
                        </td>
                        <td className={td}>{r.pharmacist}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

/* ---------------- Controlled drug ---------------- */

export function useControlledLedger(medicineId, days) {
    const { medicines, batches, movements, stk_movementHistory = [], sales = [] } = useStore();
    const { rows: reg } = useDispensing();
    return useMemo(() => {
        const m = medicines.find((x) => x.id === medicineId);
        if (!m) return [];
        // A voided bill nets to zero (Sale −, Void +): its Sale and Void movements are both left out.
        const voidedInv = new Set(sales.filter((x) => x.voided).map((x) => x.id));
        const mv = [...movements, ...stk_movementHistory].filter((x) => x.medicineId === medicineId && x.type !== 'Void' && !(x.type === 'Sale' && voidedInv.has(x.ref)));
        const regRows = reg.filter((r) => r.medicineId === medicineId);
        const regInvoices = new Set(regRows.map((r) => r.invoiceId));
        let closing = batches.filter((b) => b.medicineId === medicineId).reduce((a, b) => a + b.qty, 0);
        const out = [];
        for (let d = 0; d < days; d++) {
            const key = localDay(-d);
            const dayMv = mv.filter((x) => dayKey(x.at) === key);
            const received = dayMv.filter((x) => x.qty > 0 && (IN_TYPES.includes(x.type) || x.type === 'Adjustment')).reduce((a, x) => a + x.qty, 0);
            const dayReg = regRows.filter((r) => dayKey(r.at) === key);
            const dispensed =
                dayReg.reduce((a, r) => a + r.qty * unitBase(m, r.unit), 0) + dayMv.filter((x) => x.type === 'Sale' && !regInvoices.has(x.ref)).reduce((a, x) => a - x.qty, 0);
            const other = dayMv.filter((x) => x.qty < 0 && x.type !== 'Sale').reduce((a, x) => a - x.qty, 0);
            const opening = closing - received + dispensed + other;
            out.push({ day: key, opening, received, dispensed, other, closing, entries: dayReg });
            closing = opening;
        }
        return out;
    }, [medicines, batches, movements, stk_movementHistory, reg, sales, medicineId, days]);
}

function Controlled() {
    const { medicines, notify, L, lang } = useStore();
    const controlled = medicines.filter((m) => m.controlled);
    const [medId, setMedId] = useState(controlled[0]?.id);
    const [days, setDays] = useState('7');
    const [print, setPrint] = useState(false);
    const m = medicines.find((x) => x.id === Number(medId));
    const ledger = useControlledLedger(m?.id, Number(days));
    // card header filters (core DataTableFilters): medicine + period in the bar; a medicine is always picked
    const cf = { med: String(medId ?? ''), days };
    const setCf = (fn) => {
        const nx = typeof fn === 'function' ? fn(cf) : fn;
        if (nx.med) setMedId(Number(nx.med));
        setDays(nx.days || '7');
    };
    const ltbl = useLocalTable(ledger, { perPage: 25, resetOn: [medId, days] });
    const etbl = useLocalTable(
        ledger.flatMap((d) => d.entries),
        { perPage: 25, resetOn: [medId, days] },
    );
    if (!controlled.length)
        return (
            <EmptyState
                icon={ShieldAlert}
                tone="slate"
                title={L('কোনো নিয়ন্ত্রিত ওষুধ নেই', 'No controlled medicines')}
                text={L('ওষুধের তথ্যে “নিয়ন্ত্রিত” চিহ্ন দিলে এখানে খাতা তৈরি হবে।', 'Mark a medicine “Controlled” to build its register.')}
                actionLabel={L('ওষুধের লিস্ট', 'Medicines')}
                to="/pharmacy/medicines"
            />
        );
    const u = m.pack[m.pack.length - 1].unit;
    const uName = unitName(u, lang);
    const entries = ledger.flatMap((d) => d.entries);
    const n = (v) => (v ? fmtNum(v) : '—');

    const exportCsv = () => {
        const ok = downloadCsv(
            `controlled-${m.brand.replace(/\s+/g, '-')}-${localDay(0)}.csv`,
            ['Date', 'Opening', 'Received', 'Dispensed', 'Other out', 'Closing'],
            ledger.map((d) => [d.day, d.opening, d.received, d.dispensed, d.other, d.closing]),
        );
        notify(ok ? L('নিয়ন্ত্রিত ওষুধের খাতা ডাউনলোড হয়েছে', 'Controlled register downloaded') : L('ডাউনলোড করা যায়নি', 'Export failed'), ok ? 'success' : 'error');
    };

    const table = (paper) => (
        <table className={cx('w-full', paper ? 'text-[11px]' : 'text-sm')}>
            <thead className="text-left text-xs text-muted">
                <tr>
                    <th className="py-2 pr-3">{L('তারিখ', 'Date')}</th>
                    <th className="py-2 pr-3 text-right">{L('শুরুতে', 'Opening')}</th>
                    <th className="py-2 pr-3 text-right">{L('এসেছে', 'Received')}</th>
                    <th className="py-2 pr-3 text-right">{L('বিক্রি', 'Dispensed')}</th>
                    <th className="py-2 pr-3 text-right">{L('অন্য বাদ', 'Other out')}</th>
                    <th className="py-2 pr-3 text-right">{L('দিনশেষে', 'Closing')}</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
                {ledger.map((d) => (
                    <tr key={d.day}>
                        <td className="py-2 pr-3">{fmtDate(d.day)}</td>
                        <td className="py-2 pr-3 text-right">{fmtNum(d.opening)}</td>
                        <td className={cx('py-2 pr-3 text-right', d.received && 'text-emerald-700')}>{n(d.received)}</td>
                        <td className={cx('py-2 pr-3 text-right', d.dispensed && 'font-semibold text-rose-700')}>{n(d.dispensed)}</td>
                        <td className="py-2 pr-3 text-right">{n(d.other)}</td>
                        <td className="py-2 pr-3 text-right font-semibold">{fmtNum(d.closing)}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );

    return (
        <div className="space-y-3">
            <Card className="border-rose-200 bg-rose-50/60 p-3 text-sm text-rose-900">
                <b>{L('নিয়ন্ত্রিত ওষুধের খাতা:', 'Controlled-drug register:')}</b>{' '}
                {L(
                    `নারকোটিক / সাইকোট্রপিক ওষুধের প্রতিদিনের শুরুর স্টক, এসেছে, বিক্রি ও দিনশেষের স্টক — প্রতিটি বিক্রির রোগী ও ডাক্তারসহ (ঔষধ প্রশাসন)। পরিমাণ ${uName}-এ।`,
                    `Daily opening, received, dispensed and closing for narcotic / psychotropic drugs, with patient and prescriber (DGDA). Quantities in ${u}.`,
                )}
            </Card>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('এখন স্টক', 'In stock')} value={fmtQty(ledger[0]?.closing || 0, m.pack)} hint={`${L('তাক', 'Rack')} ${m.rack}`} />
                <Stat label={L('বিক্রি', 'Dispensed')} value={fmtNum(ledger.reduce((a, d) => a + d.dispensed, 0))} tone="red" hint={uName} />
                <Stat label={L('এসেছে', 'Received')} value={fmtNum(ledger.reduce((a, d) => a + d.received, 0))} tone="green" hint={uName} />
                <Stat label={L('এন্ট্রি', 'Entries')} value={fmtNum(entries.length)} />
            </div>
            {/* day ledger: the same card header + full-width table + paging as every list */}
            <DataTableFilters
                variant="dropdown"
                title={L(`দিনের হিসাব (${uName})`, `Daily ledger (${u})`)}
                className="mb-3"
                manual={false}
                debounceMs={0}
                filters={cf}
                setFilters={setCf}
                resetVisible={false}
                toolbarActions={
                    <>
                        <Button variant="outline" onClick={exportCsv} title={L('ডাউনলোড (CSV)', 'Export CSV')}>
                            <Download className="h-4 w-4" /> CSV
                        </Button>
                        <Button variant="outline" onClick={() => setPrint(true)}>
                            <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                        </Button>
                    </>
                }
                fields={[
                    { name: 'med', type: 'select', showInToolbar: true, toolbarClassName: 'w-64', label: L('ওষুধ', 'Medicine'), placeholder: L('ওষুধ বাছুন', 'Pick a medicine'), options: controlled.map((x) => ({ value: String(x.id), label: `${x.brand} — ${x.generic} ${x.strength}` })) },
                    { name: 'days', type: 'select', showInToolbar: true, label: L('সময়', 'Range'), placeholder: L('৭ দিন', '7 days'), options: [{ value: '30', label: L('৩০ দিন', '30 days') }] },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('তারিখ', 'Date'), width: '140px' },
                    { label: L('শুরুতে', 'Opening'), width: '110px', className: 'text-right' },
                    { label: L('এসেছে', 'Received'), width: '110px', className: 'text-right' },
                    { label: L('বিক্রি', 'Dispensed'), width: '110px', className: 'text-right' },
                    { label: L('অন্য বাদ', 'Other out'), width: '110px', className: 'text-right' },
                    { label: L('দিনশেষে', 'Closing'), width: '110px', className: 'text-right' },
                ]}
                data={ltbl.data}
                rowKey={(d) => d.day}
                notFoundMessage={L('এই সময়ে কিছু নেই', 'Nothing in this period')}
                renderRow={(d) => (
                    <DataTableRow key={d.day}>
                        <DataTableCell>{fmtDate(d.day)}</DataTableCell>
                        <DataTableCell className="text-right tabular-nums">{fmtNum(d.opening)}</DataTableCell>
                        <DataTableCell className={cx('text-right tabular-nums', d.received && 'text-emerald-700')}>{n(d.received)}</DataTableCell>
                        <DataTableCell className={cx('text-right tabular-nums', d.dispensed && 'font-semibold text-rose-700')}>{n(d.dispensed)}</DataTableCell>
                        <DataTableCell className="text-right tabular-nums">{n(d.other)}</DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{fmtNum(d.closing)}</DataTableCell>
                    </DataTableRow>
                )}
                footer={<DataTablePagination type={ltbl.type} meta={ltbl.meta} page={ltbl.page} setPage={ltbl.setPage} perPage={ltbl.perPage} onPerPageChange={ltbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={ltbl.loadMore} />}
            />

            {/* who got it: the second list of the register */}
            <div className="mb-2 mt-5 font-semibold">{L('রোগী ও ডাক্তার', 'Patients & prescribers')}</div>
            {entries.length ? (
                <DataTable
                    columns={[
                        { label: L('তারিখ', 'Date'), width: '120px' },
                        { label: L('রোগী', 'Patient'), width: '200px' },
                        { label: L('ডাক্তার', 'Prescriber'), width: '220px' },
                        { label: L('প্রেসক্রিপশন', 'Rx'), width: '140px' },
                        { label: L('পরিমাণ', 'Qty'), width: '120px' },
                        { label: L('বিল · ফার্মাসিস্ট', 'Bill · pharmacist'), width: '180px' },
                    ]}
                    data={etbl.data}
                    rowKey={(r) => r.id}
                    renderRow={(r) => (
                        <DataTableRow key={r.id}>
                            <DataTableCell className="text-xs">{fmtDate(r.at)}</DataTableCell>
                            <DataTableCell>
                                <b className="font-medium">{r.patientName}</b>
                                <div className="text-xs text-muted">{r.patientPhone}</div>
                            </DataTableCell>
                            <DataTableCell>
                                {r.prescriber}
                                <div className="text-xs text-muted">{r.prescriberReg}</div>
                            </DataTableCell>
                            <DataTableCell className="text-xs">{r.rxRef}</DataTableCell>
                            <DataTableCell className="font-semibold">{fmtQty(r.qty, r.unit)}</DataTableCell>
                            <DataTableCell className="text-xs text-muted">
                                {r.invoiceId} · {r.pharmacist}
                            </DataTableCell>
                        </DataTableRow>
                    )}
                    footer={<DataTablePagination type={etbl.type} meta={etbl.meta} page={etbl.page} setPage={etbl.setPage} perPage={etbl.perPage} onPerPageChange={etbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={etbl.loadMore} />}
                />
            ) : (
                <EmptyState compact tone="slate" icon={ScrollText} title={L('এই সময়ে বিক্রি নেই', 'No sales in this period')} />
            )}
            <PrintSheet open={print} onClose={() => setPrint(false)} title={L('নিয়ন্ত্রিত ওষুধের খাতা — প্রিন্ট', 'Controlled register — print')}>
                <PrintHeader title={L('নিয়ন্ত্রিত ওষুধের খাতা', 'Controlled Drug Register')} sub={`${m.brand} (${m.generic} ${m.strength}) · ${m.company} · ${L('একক', 'Unit')}: ${uName}`} />
                {table(true)}
                <div className="mt-8 grid grid-cols-2 gap-6 text-center text-xs">
                    <div className="border-t border-slate-400 pt-1">{L('ফার্মাসিস্টের স্বাক্ষর (রেজি. নম্বর)', 'Pharmacist signature (Reg no)')}</div>
                    <div className="border-t border-slate-400 pt-1">{L('মালিক / লাইসেন্সধারী', 'Owner / licensee')}</div>
                </div>
            </PrintSheet>
        </div>
    );
}

/* ---------------- Expiry / Destruction ---------------- */

function ExpiryRegister() {
    const { medicines, suppliers, stk_claims = [], stk_challans = [], sales_quarantine = [], stk_destruction = [], notify, L, lang } = useStore();
    const EF0 = { search: '', kind: '' };
    const [ef, setEf] = useState(EF0); // card header filters (core DataTableFilters)
    const kind = ef.kind || 'all';
    const [print, setPrint] = useState(false);
    const med = (id) => medicines.find((m) => m.id === id);
    const sup = (id) => suppliers.find((s) => s.id === id)?.name;
    const st = (s) => statusLabel(s, lang);

    const rows = useMemo(
        () =>
            [
                ...stk_claims.map((c) => ({ id: c.id, at: c.at, kind: 'claim', medicineId: c.medicineId, batch: c.batch, expiry: c.expiry, baseQty: c.baseQty, value: c.value, action: `${L('মেয়াদের দাবি', 'Expiry claim')} → ${sup(c.supplierId)} (${st(c.status)})`, ref: c.note || '' })),
                ...stk_challans.flatMap((c) =>
                    c.lines.map((l, i) => ({ id: `${c.id}-${i}`, at: c.at, kind: 'challan', medicineId: l.medicineId, batch: l.batch, expiry: l.expiry, baseQty: l.baseQty, value: l.value, action: `${L('ফেরত চালান', 'Return challan')} → ${sup(c.supplierId)} (${st(c.status)})`, ref: c.id })),
                ),
                ...sales_quarantine.map((q) => ({ id: q.id, at: q.at, kind: 'quarantine', medicineId: q.medicineId, batch: q.batch, expiry: q.expiry, baseQty: q.baseQty, value: q.baseQty * (q.cost ?? med(q.medicineId)?.cost ?? 0), action: `${L('বিক্রি বন্ধ', 'Quarantine')} — ${q.reason} (${st(q.status)})`, ref: q.ref || '' })),
                ...stk_destruction.map((d) => ({ id: d.id, at: d.at, kind: 'destruction', medicineId: d.medicineId, batch: d.batch, expiry: d.expiry, baseQty: d.baseQty, value: d.value, action: `${L('ধ্বংস', 'Destroyed')} — ${d.method}`, ref: `${L('সাক্ষী', 'Witness')}: ${d.witness}` })),
            ].sort((a, b) => b.at.localeCompare(a.at)),
        [stk_claims, stk_challans, sales_quarantine, stk_destruction, medicines, suppliers, lang], // eslint-disable-line react-hooks/exhaustive-deps
    );
    const list = rows.filter((r) => kind === 'all' || r.kind === kind).filter((r) => !ef.search.trim() || `${med(r.medicineId)?.brand || ''} ${r.batch || ''} ${r.ref || ''} ${r.action || ''}`.toLowerCase().includes(ef.search.trim().toLowerCase()));
    const xtbl = useLocalTable(list, { perPage: 25, resetOn: [ef] }); // the screen pages; CSV and print take every row
    const TONE = { claim: 'blue', challan: 'violet', quarantine: 'amber', destruction: 'red' };
    const KIND = { claim: L('দাবি', 'Claim'), challan: L('ফেরত চালান', 'Challan'), quarantine: L('বিক্রি বন্ধ', 'Quarantine'), destruction: L('ধ্বংস', 'Destroyed') };

    const exportCsv = () => {
        const ok = downloadCsv(
            `expiry-destruction-${localDay(0)}.csv`,
            ['Date', 'Type', 'Medicine', 'Batch', 'Expiry', 'Qty (base)', 'Value', 'Action', 'Ref'],
            list.map((r) => [csvDate(r.at), r.kind, med(r.medicineId)?.brand, r.batch, r.expiry ? csvDate(r.expiry) : '', r.baseQty, Math.round(r.value * 100) / 100, r.action, r.ref]),
        );
        notify(ok ? L('মেয়াদ শেষ ও ধ্বংসের খাতা ডাউনলোড হয়েছে', 'Expiry / destruction register downloaded') : L('ডাউনলোড করা যায়নি', 'Export failed'), ok ? 'success' : 'error');
    };

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('দাবি', 'Claims')} value={fmtNum(stk_claims.length)} />
                <Stat label={L('ফেরত চালানের লাইন', 'Challan lines')} value={fmtNum(stk_challans.reduce((a, c) => a + c.lines.length, 0))} />
                <Stat label={L('বিক্রি বন্ধ', 'Quarantine')} value={fmtNum(sales_quarantine.length)} tone="amber" />
                <Stat label={L('ধ্বংস করা মালের দাম', 'Destroyed value')} value={taka(Math.round(stk_destruction.reduce((a, d) => a + d.value, 0)))} tone="red" />
            </div>
            {rows.length ? (
                <>
                    {/* the same card header + full-width table + paging as every list; CSV / প্রিন্ট in the bar */}
                    <DataTableFilters
                        variant="dropdown"
                        title={L('মেয়াদ শেষ ও ধ্বংসের খাতা', 'Expiry & destruction')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={ef}
                        setFilters={setEf}
                        onReset={() => setEf(EF0)}
                        toolbarActions={
                            <>
                                <Button variant="outline" onClick={exportCsv} title={L('ডাউনলোড (CSV)', 'Export CSV')}>
                                    <Download className="h-4 w-4" /> CSV
                                </Button>
                                <Button variant="outline" onClick={() => setPrint(true)}>
                                    <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                                </Button>
                            </>
                        }
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('ওষুধ / ব্যাচ / রেফারেন্স', 'Medicine / batch / ref') },
                            { name: 'kind', type: 'select', showInToolbar: true, label: L('ধরন', 'Type'), placeholder: L('সব ধরন', 'All types'), options: ['claim', 'challan', 'quarantine', 'destruction'].map((k) => ({ value: k, label: KIND[k] })) },
                        ]}
                    />
                    <DataTable
                        columns={[
                            { label: L('তারিখ', 'Date'), width: '110px' },
                            { label: L('ধরন', 'Type'), width: '120px' },
                            { label: L('ওষুধ', 'Medicine'), width: '170px' },
                            { label: L('ব্যাচ', 'Batch'), width: '110px' },
                            { label: L('মেয়াদ', 'Exp'), width: '110px' },
                            { label: L('পরিমাণ', 'Qty'), width: '130px' },
                            { label: L('দাম', 'Value'), width: '100px', className: 'text-right' },
                            { label: L('ডিটেইলস', 'Details'), width: '240px' },
                        ]}
                        data={xtbl.data}
                        rowKey={(r) => r.id}
                        notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing matches')}
                        renderRow={(r) => {
                            const m = med(r.medicineId);
                            return (
                                <DataTableRow key={r.id}>
                                    <DataTableCell className="text-xs">{fmtDate(r.at)}</DataTableCell>
                                    <DataTableCell>
                                        <Badge tone={TONE[r.kind]}>{KIND[r.kind]}</Badge>
                                    </DataTableCell>
                                    <DataTableCell truncate className="font-medium">{m?.brand}</DataTableCell>
                                    <DataTableCell className="text-muted">{r.batch}</DataTableCell>
                                    <DataTableCell className="text-xs">{r.expiry ? fmtDate(r.expiry) : '—'}</DataTableCell>
                                    <DataTableCell>{m ? fmtQty(r.baseQty, m.pack) : fmtNum(r.baseQty)}</DataTableCell>
                                    <DataTableCell className="text-right font-semibold tabular-nums">{taka(Math.round(r.value))}</DataTableCell>
                                    <DataTableCell truncate className="text-xs">
                                        {r.action} {r.ref && <span className="text-muted">· {r.ref}</span>}
                                    </DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        footer={<DataTablePagination type={xtbl.type} meta={xtbl.meta} page={xtbl.page} setPage={xtbl.setPage} perPage={xtbl.perPage} onPerPageChange={xtbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={xtbl.loadMore} />}
                        mobileCard={(r) => {
                        const m = med(r.medicineId);
                        return (
                            <Card key={r.id} className="flex flex-wrap items-start gap-3 p-3">
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">
                                        {m?.brand} <span className="text-xs text-muted">{L('ব্যাচ', 'Batch')} {r.batch}</span>
                                    </div>
                                    <div className="text-xs text-muted">
                                        {fmtDate(r.at)} · {r.expiry ? `${L('মেয়াদ', 'Exp')} ${fmtDate(r.expiry)}` : ''} · {m ? fmtQty(r.baseQty, m.pack) : fmtNum(r.baseQty)}
                                    </div>
                                    <div className="mt-0.5 text-xs">
                                        {r.action} {r.ref && <span className="text-muted">· {r.ref}</span>}
                                    </div>
                                </div>
                                <div className="text-right">
                                    <Badge tone={TONE[r.kind]}>{KIND[r.kind]}</Badge>
                                    <div className="mt-1 text-sm font-semibold tabular-nums">{taka(Math.round(r.value))}</div>
                                </div>
                            </Card>
                        );
                        }}
                    />
                </>
            ) : (
                <EmptyState icon={CalendarX2} tone="slate" title={L('কোনো এন্ট্রি নেই', 'No entries')} text={L('মেয়াদের দাবি, ফেরত বা ধ্বংস করলে এখানে লেখা থাকবে।', 'Claims, returns and destruction appear here.')} />
            )}
            <PrintSheet open={print} onClose={() => setPrint(false)} title={L('মেয়াদ শেষ ও ধ্বংস — প্রিন্ট', 'Expiry / Destruction — print')}>
                <PrintHeader title={L('মেয়াদ শেষ ও ধ্বংসের খাতা', 'Expiry & Destruction Register')} sub={`${fmtNum(list.length)} ${L('এন্ট্রি', 'entries')}`} />
                <table className="w-full text-[11px]">
                    <thead>
                        <tr className="border-b border-slate-300 text-left">
                            <th className="py-1">{L('তারিখ', 'Date')}</th>
                            <th>{L('ওষুধ', 'Medicine')}</th>
                            <th>{L('ব্যাচ', 'Batch')}</th>
                            <th>{L('মেয়াদ', 'Exp')}</th>
                            <th className="text-right">{L('পরিমাণ', 'Qty')}</th>
                            <th className="text-right">{L('দাম', 'Value')}</th>
                            <th>{L('ডিটেইলস', 'Details')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {list.map((r) => (
                            <tr key={r.id} className="border-b border-slate-100">
                                <td className="py-1">{fmtDate(r.at)}</td>
                                <td>{med(r.medicineId)?.brand}</td>
                                <td>{r.batch}</td>
                                <td>{r.expiry ? fmtDate(r.expiry) : '—'}</td>
                                <td className="text-right">{fmtNum(r.baseQty)}</td>
                                <td className="text-right">{taka(Math.round(r.value))}</td>
                                <td>
                                    {r.action} {r.ref}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </PrintSheet>
        </div>
    );
}
