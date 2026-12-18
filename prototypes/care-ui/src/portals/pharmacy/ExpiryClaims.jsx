// Expiry Claims — expired / near-expiry batches go back to the company or distributor.
// Submitted → Accepted (credit note lowers supplier due) or Rejected (expiry loss).

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarX2, FileCheck2, Plus, Check, X, FileText, Printer, Send, CalendarClock, Truck, Receipt } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';
import { useStore } from '../../mock/store';
import { CHALLAN_BASIS } from '../../mock/slices/pharmacyStock';
import { Badge, Button, Card, ChipTabs, CheckRow, EmptyState, Field, Input, Modal, PageHeader, Popover, Select, Stat, StatusBadge, Segmented, confirmAsk } from '../../ui/kit';
import { taka, fmtDate, fmtNum, fmtQty, unitName, unitBase, daysUntil, cx } from '../../lib/format';
import { PrintSheet, PrintHeader } from './P2_shared';
import { expirySoonDays } from '../../lib/expiry';
import ExpiryLossCard from './ExpiryLossCard';
import DataTable, { DataTableCell, DataTableRow, SelectableCard } from '@backend/components/table/DataTable';
import BulkBar from '../../ui/BulkBar';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';

const ST = { submitted: { bn: 'জমা দেওয়া', en: 'Submitted', tone: 'blue' }, accepted: { bn: 'মেনে নিয়েছে', en: 'Accepted', tone: 'green' }, rejected: { bn: 'বাতিল করেছে', en: 'Rejected', tone: 'red' } };
const CH_ST = { sent: { bn: 'মাল দেওয়া — উত্তরের অপেক্ষায়', en: 'Sent', tone: 'blue' }, claimed: { bn: 'দাবি করা', en: 'Claimed', tone: 'violet' }, credited: { bn: 'টাকা কাটা হয়েছে', en: 'Credited', tone: 'green' }, rejected: { bn: 'বাতিল করেছে', en: 'Rejected', tone: 'red' } };
const KIND = { expired: 'মেয়াদ শেষ', near_expiry: 'মেয়াদ কাছাকাছি', breakage: 'ভাঙা / নষ্ট' };
const KIND_EN = { expired: 'Expired', near_expiry: 'Expiring soon', breakage: 'Broken / damaged' };
const BASIS_BN = { mrp: 'MRP', cost: 'কেনা দাম', landing: 'কেনা দাম + খরচ' };
const BASIS_EN = { mrp: 'MRP', cost: 'Buying price', landing: 'Buying price + costs' };
const daysText = (d, L = (bn) => bn) => (d < 0 ? L(`${fmtNum(-d)} দিন আগে শেষ`, `expired ${fmtNum(-d)} days ago`) : L(`${fmtNum(d)} দিন বাকি`, `${fmtNum(d)} days left`));

// ONE flow (2026-11-14): ১ ফেরত দেওয়ার মাল (near-expiry batches + everything in quarantine — expired goes there by
// itself) → "ফেরত দিন" → ২ ফেরত চালান = the claim (print, MR signs, take it) → ৩ ফয়সালা (credit lowers the supplier's
// due, or rejected = expiry loss). The old one-batch "দাবি" (stk_claims) is no longer created; old rows still show/decide.
/** The supplier a company's goods go back to (preferred supplier for that company first). */
const supplierOf = (suppliers, m) => suppliers.find((x) => x.preferred && x.companies?.includes(m?.company)) || suppliers.find((x) => x.companies?.includes(m?.company)) || suppliers[0];

/** Everything that can go back: near-expiry / expired batches + held (বিক্রি বন্ধ) stock — each with its supplier. */
function returnCands({ batches = [], sales_quarantine = [], medicines = [], suppliers = [] }, alertDays) {
    const med = (id) => medicines.find((m) => m.id === id);
    return [
        ...sales_quarantine
            .filter((q) => q.status === 'held')
            .map((q) => ({ key: `q${q.id}`, qrId: q.id, medicineId: q.medicineId, batch: q.batch, expiry: q.expiry, max: q.baseQty, cost: q.cost ?? med(q.medicineId)?.cost ?? 0, kind: /expir/i.test(q.reason) ? 'expired' : 'breakage', fixed: true, auto: q.auto, note: q.note })),
        ...batches
            .filter((b) => b.qty > 0 && !b.hold && daysUntil(b.expiry) <= alertDays)
            .sort((a, b) => a.expiry.localeCompare(b.expiry))
            .map((b) => ({ key: `b${b.id}`, batchId: b.id, medicineId: b.medicineId, batch: b.batch, expiry: b.expiry, max: b.qty, cost: b.cost, kind: daysUntil(b.expiry) < 0 ? 'expired' : 'near_expiry' })),
    ].map((c) => ({ ...c, m: med(c.medicineId), supplierId: supplierOf(suppliers, med(c.medicineId))?.id }));
}

export default function ExpiryClaims({ embedded = false }) {
    const { batches, medicines, suppliers, sales_quarantine = [], stk_claims = [], stk_challans = [], stk_settings, stk_decideClaim, L } = useStore();
    const [params] = useSearchParams();
    const t0 = params.get('tab');
    const [tab, setTab] = useState(t0 === 'submitted' ? 'challan' : t0 || 'eligible');
    // ?sup=<id> (home "আজ X আসবেন" → ফেরত): the challan opens with that supplier's goods already in it
    const [builder, setBuilder] = useState(() => {
        const sid = Number(params.get('sup'));
        if (!sid) return null;
        const keys = returnCands({ batches, sales_quarantine, medicines, suppliers }, expirySoonDays({ stk_settings })).filter((c) => c.supplierId === sid).map((c) => c.key);
        return keys.length ? { keys } : null;
    });
    const [print, setPrint] = useState(null);
    const [pick, setPick] = useState({}); // bulk selection: { candKey: true }
    const [bulk, setBulk] = useState(null); // multi-supplier confirm
    const store = useStore();
    const alertDays = expirySoonDays(store); // the one window (lib/expiry.js)
    const med = (id) => medicines.find((m) => m.id === id);
    const sup = (id) => suppliers.find((s) => s.id === id);
    const cands = returnCands(store, alertDays);
    const valueOf = (c) => c.max * c.cost;
    const bySup = suppliers.map((sp) => ({ sp, items: cands.filter((c) => c.supplierId === sp.id) })).filter((g) => g.items.length);
    const picked = cands.filter((c) => pick[c.key]);
    const pickedSups = [...new Set(picked.map((c) => c.supplierId))];
    const toggle = (k) => setPick((p) => ({ ...p, [k]: !p[k] }));
    // Return what is ticked: one supplier → the challan opens with all of it ticked; several → one challan each.
    const returnPicked = () => (pickedSups.length === 1 ? setBuilder({ keys: picked.map((c) => c.key) }) : setBulk(true));

    const near = batches.filter((b) => b.qty > 0 && !b.hold && daysUntil(b.expiry) <= alertDays).sort((a, b) => a.expiry.localeCompare(b.expiry));
    const held = sales_quarantine.filter((q) => q.status === 'held');
    const openCh = stk_challans.filter((c) => c.status === 'sent' || c.status === 'claimed');
    const doneCh = stk_challans.filter((c) => c.status === 'credited' || c.status === 'rejected');
    const oldOpen = stk_claims.filter((c) => c.status === 'submitted');
    const oldDone = stk_claims.filter((c) => c.status !== 'submitted');

    const tabs = [
        { value: 'eligible', label: L('১ · ফেরত দেওয়ার মাল', 'Eligible'), count: fmtNum(near.length + held.length) },
        { value: 'challan', label: L('২ · চালান / দাবি', 'Challans'), count: fmtNum(openCh.length + oldOpen.length) },
        { value: 'done', label: L('৩ · ফয়সালা', 'Decided'), count: fmtNum(doneCh.length + oldDone.length) },
    ];

    const Item = ({ c, on, onTick, onReturn, value }) => (
        // a tap on the medicine ticks it (nothing else to open here); hold works too, PC has the round tick
        <SelectableCard selected={on} selecting={picked.length > 0} onToggle={onTick}>
        <Card className="h-full p-3">
            <div className="flex items-start gap-2">
                <button type="button" onClick={onTick} aria-pressed={on} className="min-w-0 flex-1 text-left">
                    <div className="font-semibold">{c.m?.brand}</div>
                    <div className="text-xs text-muted">
                        {c.m?.company} · {L('ব্যাচ', 'Batch')} {c.batch} · {c.m ? fmtQty(c.max, c.m.pack) : fmtQty(c.max)}
                        {c.fixed ? (c.auto ? L(' · নিজে থেকে আলাদা করা', ' · set aside automatically') : c.note ? ` · ${c.note}` : '') : ''}
                    </div>
                </button>
                <Badge tone={c.fixed ? 'red' : 'amber'}>{c.fixed ? (c.kind === 'expired' ? L('মেয়াদ শেষ', 'Expired') : L('ভাঙা / নষ্ট', 'Broken / damaged')) : daysText(daysUntil(c.expiry), L)}</Badge>
            </div>
            <div className="mt-2 flex items-center justify-between">
                <span className="text-sm tabular-nums">{taka(Math.round(value))}</span>
                <Button variant="outline" onClick={onReturn}>
                    <Plus className="h-4 w-4" /> {L('ফেরত দিন', 'Return')}
                </Button>
            </div>
        </Card>
        </SelectableCard>
    );

    return (
        <div>
            {embedded ? (
                <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="min-w-0 text-sm text-muted">{L('মেয়াদ শেষ / কাছে বা ভাঙা মাল কোম্পানিকে ফেরত দিয়ে ক্রেডিট নিন।', 'Return expired, near-expiry or broken goods to the company and get credit.')}</p>
                    <Button className="shrink-0" onClick={() => setBuilder({})}>
                        <Plus className="h-4 w-4" /> {L('নতুন চালান', 'New challan')}
                    </Button>
                </div>
            ) : (
                <PageHeader
                    title={L('মেয়াদ শেষের দাবি', 'Expiry claims')}
                    en="Expiry Claims"
                    subtitle={L(`মেয়াদ শেষ (নিজে থেকে কোয়ারেন্টাইনে যায়), ${fmtNum(alertDays)} দিনের মধ্যে শেষ হবে বা ভাঙা মাল — এক চালানে কোম্পানি / ডিস্ট্রিবিউটরকে ফেরত দিয়ে ক্রেডিট নিন।`, `Expired (moved to quarantine automatically), expiring within ${fmtNum(alertDays)} days, or broken goods — return them to the company / distributor in one challan and get credit.`)}
                    primary={{ label: L('নতুন ফেরত চালান', 'New return challan'), icon: Plus, onClick: () => setBuilder({}) }}
                />
            )}
            {/* inside কেনার খাতা: no explainer box — the tab line says it */}
            {!embedded && <HowItWorks
                id="ph-expiry-claims"
                steps={[
                    { icon: CalendarClock, t: L('মেয়াদ কাছে', 'Expiry near') },
                    { icon: Truck, t: L('সাপ্লায়ারকে ফেরত', 'Return to supplier') },
                    { icon: Receipt, t: L('ক্রেডিট নোট / টাকা', 'Credit note / money') },
                ]}
                note={L('এক চালানে শুধু এক সাপ্লায়ারের মাল — কোম্পানি বাতিল করলে সেটা মেয়াদের ক্ষতি হিসেবে লেখা হয়।', 'One challan holds goods of one supplier only — if the company rejects it, it is written as expiry loss.')}
            />}
            {/* One card tells the whole story (went bad → paid back → waiting → in shop → lost); replaces the 4 loose numbers. */}
            <ExpiryLossCard nearValue={near.reduce((a, b) => a + b.qty * b.cost, 0)} onOpen={setTab} listOpen={params.get('list') === '1'} />
            <ChipTabs items={tabs} value={tab} onChange={setTab} aria-label={L('দাবির ধাপ', 'Claim steps')} />

            {tab === 'eligible' &&
                (bySup.length ? (
                    <div className="space-y-4">
                        <p className="text-xs text-muted">{L('ওষুধ যে কোম্পানির, তার সাপ্লায়ারের ঘরে আছে — এক চালানে শুধু এক সাপ্লায়ারের মাল যায়। একটার পাশে "ফেরত দিন", এক সাপ্লায়ারের সব "সব ফেরত দিন", বা কয়েকটা বেছে নিচের বার থেকে।', `Each medicine sits under its company's supplier — one challan carries one supplier's goods only. Use "Return" next to one, "Return all" for a whole supplier, or pick a few and use the bar below.`)}</p>
                        {bySup.map((g) => {
                            return (
                                <section key={g.sp.id} className="rounded-2xl border border-line bg-white p-3">
                                    <div className="mb-2 flex flex-wrap items-center gap-2">
                                        <span className="font-semibold">{g.sp.name}</span>
                                        <span className="text-xs text-muted">
                                            {L(`${fmtNum(g.items.length)}টি`, `${fmtNum(g.items.length)} items`)} · {taka(Math.round(g.items.reduce((a, c) => a + valueOf(c), 0)))}
                                        </span>
                                        <Button variant="outline" className="ml-auto" onClick={() => setBuilder({ keys: g.items.map((c) => c.key) })}>
                                            <Send className="h-4 w-4" /> {L('সব ফেরত দিন', 'Return all')}
                                        </Button>
                                    </div>
                                    <div className="grid gap-2 md:grid-cols-2">
                                        {g.items.map((c) => (
                                            <Item key={c.key} c={c} on={!!pick[c.key]} onTick={() => toggle(c.key)} onReturn={() => setBuilder({ keys: [c.key] })} value={valueOf(c)} />
                                        ))}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState icon={CalendarX2} title={L('ফেরত দেওয়ার মতো মাল নেই', 'Nothing to return')} text={L(`কোনো ব্যাচের মেয়াদ ${fmtNum(alertDays)} দিনের মধ্যে শেষ হলে বা কিছু কোয়ারেন্টাইনে গেলে এখানে নিজে থেকেই দেখাবে।`, `When a batch expires within ${fmtNum(alertDays)} days or something goes to quarantine, it shows here by itself.`)} />
                ))}

            {/* bulk bar: what is ticked, how many suppliers, one tap to return */}
            {tab === 'eligible' && (
                <BulkBar
                    entityName={L('টি', 'items')}
                    summary={taka(Math.round(picked.reduce((a, c) => a + valueOf(c), 0)))}
                    selectedIds={picked.map((c) => c.key)}
                    total={cands.length}
                    onSelectAll={() => setPick(Object.fromEntries(cands.map((c) => [c.key, true])))}
                    onClear={() => setPick({})}
                    actions={[
                        {
                            key: 'return',
                            // several suppliers → one challan each (never mixed)
                            label: pickedSups.length === 1 ? L(`ফেরত চালান — ${sup(pickedSups[0])?.name || ''}`, `Return challan — ${sup(pickedSups[0])?.name || ''}`) : L(`${fmtNum(pickedSups.length)} সাপ্লায়ারের ${fmtNum(pickedSups.length)}টা চালান`, `${fmtNum(pickedSups.length)} challans for ${fmtNum(pickedSups.length)} suppliers`),
                            short: pickedSups.length === 1 ? L('ফেরত চালান', 'Return challan') : L(`${fmtNum(pickedSups.length)}টা চালান`, `${fmtNum(pickedSups.length)} challans`),
                            icon: Send,
                            handler: () => (returnPicked(), false),
                        },
                    ]}
                />
            )}

            {tab === 'challan' && (
                <div className="space-y-3">
                    <Challans list={openCh} onPrint={setPrint} title={L('অপেক্ষার চালান', 'Waiting challans')} />
                    {oldOpen.length > 0 && <OldClaims list={oldOpen} med={med} sup={sup} decide={stk_decideClaim} />}
                    {!openCh.length && !oldOpen.length && <EmptyState icon={FileText} tone="slate" title={L('কোনো চালান অপেক্ষায় নেই', 'No challan waiting')} text={L('“ফেরত দেওয়ার মাল” থেকে বেছে চালান বানান।', 'Pick from “Eligible” and make a challan.')} actionLabel={L('নতুন ফেরত চালান', 'New return challan')} onAction={() => setBuilder({})} />}
                </div>
            )}
            {tab === 'done' && (
                <div className="space-y-3">
                    <Challans list={doneCh} onPrint={setPrint} title={L('ফয়সালা হওয়া চালান', 'Decided challans')} />
                    {oldDone.length > 0 && <OldClaims list={oldDone} med={med} sup={sup} />}
                    {!doneCh.length && !oldDone.length && <EmptyState icon={FileCheck2} tone="slate" title={L('এখনো কোনো ফয়সালা হয়নি', 'Nothing decided yet')} text={L('কোম্পানি ক্রেডিট দিলে বা বাতিল করলে চালানে লিখুন — এখানে জমা থাকবে।', 'When the company gives credit or rejects, note it on the challan — it is kept here.')} />}
                </div>
            )}

            {builder && (
                <ChallanBuilder
                    alertDays={alertDays}
                    preKeys={builder.keys || []}
                    onClose={() => setBuilder(null)}
                    onCreated={(id) => {
                        setPick({});
                        setTab('challan');
                        setPrint(id);
                    }}
                />
            )}
            {bulk && <BulkChallans items={picked} sup={sup} onClose={() => setBulk(null)} onDone={() => (setBulk(null), setPick({}), setTab('challan'))} />}
            {print && stk_challans.find((x) => x.id === print) && <ChallanPrint c={stk_challans.find((x) => x.id === print)} onClose={() => setPrint(null)} />}
        </div>
    );
}

/** Earlier one-batch claims (before the single flow) — still decided here. */
function OldClaims({ list, med, sup, decide }) {
    const { L } = useStore();
    return (
        <section>
            <div className="mb-2 text-sm font-semibold text-muted">{L('আগের দাবি', 'Earlier claims')}</div>
            <div className="grid gap-2 md:grid-cols-2">
                {list.map((c) => {
                    const m = med(c.medicineId);
                    return (
                        <Card key={c.id} className="p-3.5">
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold">{m?.brand}</div>
                                    <div className="text-xs text-muted">
                                        {c.id} · {sup(c.supplierId)?.name} · {fmtDate(c.at)} · {L('ব্যাচ', 'Batch')} {c.batch}
                                    </div>
                                </div>
                                <StatusBadge status={c.status} map={ST} />
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2">
                                <span className="text-sm">
                                    {L('দাম', 'Value')} <b className="tabular-nums">{taka(c.value)}</b>
                                    {c.status === 'accepted' && <span className="text-emerald-700">{L(' · ক্রেডিট ', ' · Credit')}{taka(c.credit)}</span>}
                                </span>
                                {c.status === 'submitted' && decide && (
                                    <CreditPopover
                                        title={L(`${c.id} — কোম্পানির সিদ্ধান্ত`, `${c.id} — company decision`)}
                                        initial={c.value}
                                        hint={L('যা ক্রেডিট দিয়েছে লিখুন — সাপ্লায়ারের বাকি থেকে কমবে।', 'Enter the credit given — it lowers the supplier due.')}
                                        acceptText={L('মেনে নিয়েছে — সেভ', 'Accepted — save')}
                                        onReject={() => decide(c.id, 'rejected')}
                                        onAccept={(amt) => decide(c.id, 'accepted', amt)}
                                        trigger={({ ref, props }) => (
                                            <Button ref={ref} {...props} variant="outline">
                                                <FileCheck2 className="h-4 w-4" /> {L('ফলাফল দিন', 'Give result')}
                                            </Button>
                                        )}
                                    />
                                )}
                            </div>
                        </Card>
                    );
                })}
            </div>
        </section>
    );
}

/* ================= Return challans ================= */

function Challans({ list, onPrint, title = 'চালানের লিস্ট' }) {
    const { suppliers, stk_challanStep, L } = useStore();
    const sup = (id) => suppliers.find((s) => s.id === id);
    // the same card header + full-width table + paging as every list (docs/cross/tables-filters.md)
    const F0 = { search: '', supplier: '' };
    const [f, setF] = useState(F0);
    const rows = list.filter((c) => !f.supplier || c.supplierId === Number(f.supplier)).filter((c) => !f.search.trim() || `${c.id} ${sup(c.supplierId)?.name || ''}`.toLowerCase().includes(f.search.trim().toLowerCase()));
    const tbl = useLocalTable(rows, { perPage: 25, resetOn: [f, list.length] });
    if (!list.length) return null;
    const result = (c) =>
        (c.status === 'sent' || c.status === 'claimed') && (
            <CreditPopover
                title={L(`${c.id} — কোম্পানি / সাপ্লায়ারের সিদ্ধান্ত`, `${c.id} — company / supplier decision`)}
                initial={c.total}
                hint={L(`চালানের দাম ${taka(c.total)} — যা ক্রেডিট দিয়েছে লিখুন, ${sup(c.supplierId)?.name}-এর বাকি থেকে কমবে।`, `Challan value ${taka(c.total)} — enter the credit given, it lowers the due of ${sup(c.supplierId)?.name}.`)}
                acceptText={L('ক্রেডিট সেভ', 'Save credit')}
                onReject={() => stk_challanStep(c.id, 'rejected')}
                onAccept={(amt) => stk_challanStep(c.id, 'credited', amt)}
                trigger={({ ref, props }) => (
                    <button ref={ref} {...props} type="button" className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 ring-1 ring-line hover:bg-slate-50">
                        <FileCheck2 className="h-3.5 w-3.5" /> {L('ফলাফল লিখুন', 'Enter result')}
                    </button>
                )}
            />
        );
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={title}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('চালান নং / সাপ্লায়ার', 'Challan no. / supplier') },
                    { name: 'supplier', type: 'select', showInToolbar: true, label: L('সাপ্লায়ার', 'Supplier'), placeholder: L('সব সাপ্লায়ার', 'All suppliers'), options: [...new Set(list.map((c) => c.supplierId))].map((id) => ({ value: String(id), label: sup(id)?.name || id })) },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('চালান', 'Challan'), width: '130px' },
                    { label: L('সাপ্লায়ার', 'Supplier'), width: '200px' },
                    { label: L('কবে', 'Date'), width: '110px' },
                    { label: L('ওষুধ', 'Medicines'), width: '80px' },
                    { label: L('ভিত্তি', 'Basis'), width: '110px' },
                    { label: L('দাম', 'Value'), width: '170px', className: 'text-right' },
                    { label: L('অবস্থা', 'Status'), width: '120px' },
                    { label: L('কাজ', 'Actions'), width: '220px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(c) => c.id}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing matches — change the filters above.')}
                renderRow={(c) => (
                    <DataTableRow key={c.id}>
                        <DataTableCell className="font-medium">{c.id}</DataTableCell>
                        <DataTableCell truncate>{sup(c.supplierId)?.name}</DataTableCell>
                        <DataTableCell className="text-xs text-muted">{fmtDate(c.at)}</DataTableCell>
                        <DataTableCell>{L(`${fmtNum(c.lines.length)}টি`, `${fmtNum(c.lines.length)} items`)}</DataTableCell>
                        <DataTableCell className="text-xs">{L(BASIS_BN[c.basis] || CHALLAN_BASIS[c.basis], BASIS_EN[c.basis])}</DataTableCell>
                        <DataTableCell className="text-right">
                            <b className="tabular-nums">{taka(c.total)}</b>
                            {c.status === 'credited' && <div className="text-xs text-emerald-700">{L('ক্রেডিট', 'Credit')} {taka(c.credit)}</div>}
                        </DataTableCell>
                        <DataTableCell>
                            <StatusBadge status={c.status} map={CH_ST} />
                        </DataTableCell>
                        <DataTableCell>
                            <div className="flex items-center justify-end gap-1.5">
                                {result(c)}
                                <RowActions onView={() => onPrint(c.id)} viewLabel={L('প্রিন্ট', 'Print')} viewIcon={Printer} />
                            </div>
                        </DataTableCell>
                    </DataTableRow>
                )}
                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                mobileCard={(c) => (
                <Card key={c.id} className="p-3.5">
                    <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                            <div className="font-semibold">{c.id}</div>
                            <div className="text-xs text-muted">
                                {sup(c.supplierId)?.name} · {fmtDate(c.at)} · {L(`${fmtNum(c.lines.length)}টি ওষুধ`, `${fmtNum(c.lines.length)} medicines`)} · {L('ভিত্তি', 'Basis')} {L(BASIS_BN[c.basis] || CHALLAN_BASIS[c.basis], BASIS_EN[c.basis])}
                            </div>
                        </div>
                        <StatusBadge status={c.status} map={CH_ST} />
                    </div>
                    <div className="mt-2 text-sm">
                        {L('দাম', 'Value')} <b className="tabular-nums">{taka(c.total)}</b>
                        {c.status === 'credited' && <span className="text-emerald-700">{L(' · ক্রেডিট ', ' · Credit')}{taka(c.credit)}</span>}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <Button variant="outline" onClick={() => onPrint(c.id)}>
                            <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                        </Button>
                        {(c.status === 'sent' || c.status === 'claimed') && (
                            <CreditPopover
                                title={L(`${c.id} — কোম্পানি / সাপ্লায়ারের সিদ্ধান্ত`, `${c.id} — company / supplier decision`)}
                                initial={c.total}
                                hint={L(`চালানের দাম ${taka(c.total)} — যা ক্রেডিট দিয়েছে লিখুন, ${sup(c.supplierId)?.name}-এর বাকি থেকে কমবে।`, `Challan value ${taka(c.total)} — enter the credit given, it lowers the due of ${sup(c.supplierId)?.name}.`)}
                                acceptText={L('ক্রেডিট সেভ', 'Save credit')}
                                onReject={() => stk_challanStep(c.id, 'rejected')}
                                onAccept={(amt) => stk_challanStep(c.id, 'credited', amt)}
                                trigger={({ ref, props }) => (
                                    <Button ref={ref} {...props} variant="outline">
                                        <FileCheck2 className="h-4 w-4" /> {L('ফলাফল লিখুন', 'Enter result')}
                                    </Button>
                                )}
                            />
                        )}
                    </div>
                </Card>
                )}
            />
        </div>
    );
}

/** Pick lines (near-expiry / expired batches + held quarantine) for one supplier, choose valuation basis. */
function ChallanBuilder({ alertDays, preKeys = [], onClose, onCreated }) {
    const store = useStore();
    const { L } = store;
    const { medicines, suppliers, stk_createChallan } = store;
    const med = (id) => medicines.find((m) => m.id === id);

    // Same candidates and supplier rule as the list (returnCands) — one challan = one supplier.
    const cands = returnCands(store, alertDays);
    const groups = suppliers.map((sp) => ({ s: sp, items: cands.filter((c) => c.supplierId === sp.id) })).filter((g) => g.items.length);
    // Opened from the list → those items already ticked; their supplier chosen (add others of the same supplier).
    const pre = cands.filter((c) => preKeys.includes(c.key));
    const [supplierId, setSupplierId] = useState(pre[0]?.supplierId ?? groups[0]?.s.id);
    const [sel, setSel] = useState(Object.fromEntries(pre.filter((c) => c.supplierId === pre[0]?.supplierId).map((c) => [c.key, c.max])));
    const [basis, setBasis] = useState('cost');
    const [landingPct, setLandingPct] = useState('2');
    const group = groups.find((g) => g.s.id === Number(supplierId));
    const rateOf = (c) => {
        const m = med(c.medicineId);
        if (basis === 'mrp') return m.mrp;
        if (basis === 'landing') return c.cost * (1 + (parseFloat(landingPct) || 0) / 100);
        return c.cost;
    };
    const picked = (group?.items || []).filter((c) => sel[c.key] > 0);
    const total = picked.reduce((a, c) => a + sel[c.key] * rateOf(c), 0);

    if (!groups.length)
        return (
            <Modal open onClose={onClose} title={L('নতুন ফেরত চালান', 'New return challan')} closeOnOutside>
                <EmptyState icon={FileText} tone="slate" title={L('ফেরত দেওয়ার মতো মাল নেই', 'Nothing to return')} text={L('মেয়াদ কাছাকাছি / শেষ ব্যাচ বা বিক্রি বন্ধ রাখা মাল এখানে আসবে।', 'Near-expiry / expired batches or goods held from sale come here.')} />
            </Modal>
        );

    // Stock leaves the shelf on create → Modal (must finish; outside click doesn't lose the picked lines).
    return (
        <Modal
            open
            onClose={onClose}
            title={L('নতুন ফেরত চালান', 'New return challan')}
            wide
            dirty={picked.length > 0}
            footer={
                <div className="flex items-center gap-3">
                    <div className="flex-1">
                        <div className="text-xs text-muted">{L(`${fmtNum(picked.length)}টি ওষুধ`, `${fmtNum(picked.length)} medicines`)} · {L(BASIS_BN[basis], BASIS_EN[basis])}</div>
                        <div className="font-semibold tabular-nums">{taka(Math.round(total * 100) / 100)}</div>
                    </div>
                    <Button
                        size="lg"
                        disabled={!picked.length}
                        onClick={() => {
                            const id = stk_createChallan({
                                supplierId: group.s.id,
                                basis,
                                landingPct: basis === 'landing' ? parseFloat(landingPct) || 0 : 0,
                                lines: picked.map((c) => ({ batchId: c.batchId, qrId: c.qrId, medicineId: c.medicineId, batch: c.batch, expiry: c.expiry, baseQty: sel[c.key], kind: c.kind, rate: Math.round(rateOf(c) * 10000) / 10000 })),
                            });
                            onClose();
                            if (id) onCreated(id);
                        }}
                    >
                        {L('চালান বানান', 'Make challan')}
                    </Button>
                </div>
            }
        >
            <div className="space-y-3">
                <Field label={L('সাপ্লায়ার (কোম্পানি অনুযায়ী ভাগ করা)', 'Supplier (split by company)')}>
                    <Select
                        value={supplierId}
                        onChange={(e) => {
                            setSupplierId(e.target.value);
                            setSel({});
                        }}
                    >
                        {groups.map((g) => (
                            <option key={g.s.id} value={g.s.id}>
                                {g.s.name} — {L(`${fmtNum(g.items.length)}টি ওষুধ`, `${fmtNum(g.items.length)} medicines`)}
                            </option>
                        ))}
                    </Select>
                </Field>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('দাম ধরবেন কীভাবে', 'How to price')}</div>
                    <Segmented value={basis} onChange={setBasis} options={Object.keys(CHALLAN_BASIS).map((k) => ({ value: k, label: L(BASIS_BN[k] || CHALLAN_BASIS[k], BASIS_EN[k]) }))} />
                    {basis === 'landing' && (
                        <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                            {L('কেনা দাম +', 'Buying price +')}
                            <Input inputMode="decimal" className="w-20" value={landingPct} onChange={(e) => setLandingPct(e.target.value)} />{L('% (পরিবহন, VAT ইত্যাদি)', '% (transport, VAT etc.)')}
                        </div>
                    )}
                </div>
                <div className="space-y-2">
                    {group.items.map((c) => {
                        const m = med(c.medicineId);
                        const on = sel[c.key] > 0;
                        const d = c.expiry ? daysUntil(c.expiry) : null;
                        const base = m?.pack[m.pack.length - 1].unit;
                        // count in the biggest pack that fits the whole lot (box / strip / bottle), not single tablets
                        // (owner 2026-11-25 claim walk: "পরিমাণ (ট্যাবলেট) 150" for one box)
                        const qp = (m?.pack || []).find((x) => x.base > 1 && x.base <= c.max && c.max % x.base === 0) || { unit: base, base: 1 };
                        return (
                            <div key={c.key} className={cx('rounded-xl border p-1', on ? 'border-brand-500' : 'border-line')}>
                                <CheckRow
                                    checked={on}
                                    onChange={() => setSel({ ...sel, [c.key]: on ? 0 : c.max })}
                                    label={
                                        <span className="font-medium">
                                            {m?.brand} <span className="text-xs font-normal text-muted">{L('ব্যাচ', 'Batch')} {c.batch}</span>
                                        </span>
                                    }
                                    hint={`${L(KIND[c.kind], KIND_EN[c.kind])}${d != null ? ` · ${daysText(d, L)}` : ''} · ${fmtQty(c.max, m?.pack)}${c.fixed ? L(' · বিক্রি বন্ধ', ' · not for sale') : ''}`}
                                    right={
                                        <span className="text-right text-xs tabular-nums">
                                            {taka(Math.round(rateOf(c) * qp.base * 100) / 100)}/{qp.unit ? unitName(qp.unit) : L('পিস', 'pc')}
                                        </span>
                                    }
                                />
                                {on && !c.fixed && (
                                    <div className="mb-1 flex items-center gap-2 pl-11 text-xs">
                                        {L('পরিমাণ', 'Quantity')} ({unitName(qp.unit)})
                                        <Input inputMode="numeric" className="w-24" value={Math.floor(sel[c.key] / qp.base)} onChange={(e) => setSel({ ...sel, [c.key]: Math.min(c.max, parseInt(e.target.value || '0', 10) * qp.base) })} />
                                        <span className="text-muted">/ {fmtQty(c.max, m?.pack)}</span>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
                <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900">{L('চালান বানালেই এই মাল তাক থেকে সরবে (স্টক খাতায়: ফেরত চালান)। বিক্রি বন্ধ রাখা মাল “চালানে গেছে” হবে।', 'Once the challan is made, these goods leave the shelf (stock book: return challan). Goods held from sale become “sent on challan”.')}</p>
            </div>
        </Modal>
    );
}

/** Ticked items from several suppliers → one challan per supplier (never mixed), same valuation for all. */
function BulkChallans({ items, sup, onClose, onDone }) {
    const { medicines, stk_createChallan, L } = useStore();
    const [basis, setBasis] = useState('cost');
    const med = (id) => medicines.find((m) => m.id === id);
    const rateOf = (c) => (basis === 'mrp' ? med(c.medicineId)?.mrp || 0 : c.cost);
    const groups = [...new Set(items.map((c) => c.supplierId))].map((id) => ({ id, items: items.filter((c) => c.supplierId === id) }));
    return (
        <Modal
            open
            onClose={onClose}
            title={L(`${fmtNum(groups.length)}টা ফেরত চালান`, `${fmtNum(groups.length)} return challans`)}
            footer={
                <Button
                    size="lg"
                    className="w-full"
                    onClick={() => {
                        for (const g of groups)
                            stk_createChallan({
                                supplierId: g.id,
                                basis,
                                landingPct: 0,
                                lines: g.items.map((c) => ({ batchId: c.batchId, qrId: c.qrId, medicineId: c.medicineId, batch: c.batch, expiry: c.expiry, baseQty: c.max, kind: c.kind, rate: Math.round(rateOf(c) * 10000) / 10000 })),
                            });
                        onDone();
                    }}
                >
                    <Send className="h-4 w-4" /> {L(`${fmtNum(groups.length)}টা চালান বানান`, `Make ${fmtNum(groups.length)} challans`)}
                </Button>
            }
        >
            <p className="mb-3 text-sm text-muted">{L(`বাছাই করা মাল ${fmtNum(groups.length)} জন সাপ্লায়ারের। প্রত্যেকের জন্য আলাদা চালান হবে — এক কোম্পানির মাল অন্যের কাছে যাবে না। চালান বানালেই মাল তাক থেকে সরবে।`, `The picked goods belong to ${fmtNum(groups.length)} suppliers. Each gets its own challan — one company's goods never go to another. Once made, the goods leave the shelf.`)}</p>
            <div className="mb-3">
                <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('দাম ধরবেন কীভাবে', 'How to price')}</div>
                <Segmented value={basis} onChange={setBasis} options={[{ value: 'cost', label: L('কেনা দামে', 'At buying price') }, { value: 'mrp', label: L('MRP-তে', 'At MRP') }]} />
            </div>
            <div className="space-y-2">
                {groups.map((g) => (
                    <div key={g.id} className="rounded-xl border border-line p-3">
                        <div className="flex justify-between gap-2">
                            <b>{sup(g.id)?.name}</b>
                            <span className="tabular-nums">{taka(Math.round(g.items.reduce((a, c) => a + c.max * rateOf(c), 0)))}</span>
                        </div>
                        <div className="mt-1 text-xs text-muted">{g.items.map((c) => `${c.m?.brand} (${c.batch})`).join(', ')}</div>
                    </div>
                ))}
            </div>
            <p className="mt-3 text-xs text-muted">{L('পরিমাণ কম দিতে চাইলে এক সাপ্লায়ারের মাল বেছে "ফেরত চালান বানান" দিন — সেখানে প্রতিটার পরিমাণ বদলানো যায়।', `To return less, pick one supplier's goods and use "Make return challan" — there you can change each quantity.`)}</p>
        </Modal>
    );
}

function ChallanPrint({ c, onClose }) {
    const { suppliers, medicines, L } = useStore();
    const s = suppliers.find((x) => x.id === c.supplierId);
    return (
        <PrintSheet open onClose={onClose} title={L(`${c.id} — প্রিন্ট ভিউ`, `${c.id} — print view`)}>
            <PrintHeader title={L('ফেরত চালান (ভাঙা / মেয়াদ শেষ)', 'Return challan (broken / expired)')} sub={`${c.id} · ${fmtDate(c.at)}`} />
            <div className="mb-2 grid grid-cols-2 gap-2 text-xs">
                <div>
                    <b>{L('প্রাপক:', 'To:')}</b> {s?.name}
                    <br />
                    {[s?.phone, s?.address, s?.companies.join(', ')].filter(Boolean).join(' · ')}
                </div>
                <div className="text-right">
                    <b>{L('দামের ভিত্তি:', 'Price basis:')}</b> {L(BASIS_BN[c.basis] || CHALLAN_BASIS[c.basis], BASIS_EN[c.basis])}
                    {c.basis === 'landing' ? ` (+${fmtNum(c.landingPct)}%)` : ''}
                </div>
            </div>
            <table className="w-full text-xs">
                <thead>
                    <tr className="border-b border-slate-300 text-left">
                        <th className="py-1">#</th>
                        <th>{L('ওষুধ', 'Medicine')}</th>
                        <th>{L('ব্যাচ', 'Batch')}</th>
                        <th>{L('মেয়াদ', 'Expiry')}</th>
                        <th>{L('ধরন', 'Type')}</th>
                        <th className="text-right">{L('পরিমাণ', 'Qty')}</th>
                        <th className="text-right">{L('দর', 'Rate')}</th>
                        <th className="text-right">{L('দাম', 'Value')}</th>
                    </tr>
                </thead>
                <tbody>
                    {c.lines.map((l, i) => {
                        const m = medicines.find((x) => x.id === l.medicineId);
                        return (
                            <tr key={i} className="border-b border-slate-100">
                                <td className="py-1">{fmtNum(i + 1)}</td>
                                <td>{m?.brand}</td>
                                <td>{l.batch}</td>
                                <td>{l.expiry ? fmtDate(l.expiry) : '—'}</td>
                                <td>{L(KIND[l.kind], KIND_EN[l.kind])}</td>
                                <td className="text-right">{m ? fmtQty(l.baseQty, m.pack) : fmtQty(l.baseQty)}</td>
                                <td className="text-right">{fmtNum(Number(l.rate))}</td>
                                <td className="text-right">{taka(l.value)}</td>
                            </tr>
                        );
                    })}
                </tbody>
                <tfoot>
                    <tr>
                        <td colSpan={7} className="pt-2 text-right font-semibold">
                            {L('মোট', 'Total')}
                        </td>
                        <td className="pt-2 text-right font-semibold">{taka(c.total)}</td>
                    </tr>
                </tfoot>
            </table>
            <div className="mt-8 grid grid-cols-2 gap-6 text-center text-xs">
                <div className="border-t border-slate-400 pt-1">{L('ফার্মেসির স্বাক্ষর', 'Pharmacy signature')}</div>
                <div className="border-t border-slate-400 pt-1">{L('সাপ্লায়ার / MR-এর স্বাক্ষর', 'Supplier / MR signature')}</div>
            </div>
        </PrintSheet>
    );
}

/**
 * Supplier / company decision on a claim or challan: one amount → Popover beside its button.
 * Accept saves the credit note; Rejected (a loss) asks confirmAsk first.
 */
function CreditPopover({ title, initial, hint, acceptText, onAccept, onReject, trigger }) {
    const { L } = useStore();
    const [amt, setAmt] = useState(String(initial));
    const ok = !!parseFloat(amt);
    return (
        <Popover
            title={title}
            width={320}
            placement="bottom-end"
            onOpenChange={(o) => o && setAmt(String(initial))}
            trigger={trigger}
            footer={({ close }) => (
                <div className="flex gap-2">
                    <Button
                        variant="danger"
                        size="sm"
                        className="h-11 flex-1"
                        onClick={async () => {
                            close();
                            if (await confirmAsk({ title: L('বাতিল ধরবেন?', 'Mark as rejected?'), body: L('পুরো দাম মেয়াদ শেষের লোকসান হিসেবে ধরা হবে।', 'The full value will count as expiry loss.'), confirmText: L('হ্যাঁ, বাতিল', 'Yes, rejected'), tone: 'danger' })) onReject();
                        }}
                    >
                        <X className="h-4 w-4" /> {L('বাতিল করেছে', 'Rejected')}
                    </Button>
                    <Button size="sm" className="h-11 flex-[1.6]" disabled={!ok} onClick={() => (onAccept(parseFloat(amt)), close())}>
                        <Check className="h-4 w-4" /> {acceptText}
                    </Button>
                </div>
            )}
        >
            {({ close }) => (
                <>
                    <Field label={L('কত টাকা ক্রেডিট দিয়েছে', 'Credit given (taka)')} hint={hint}>
                        <Input autoFocus inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok && (onAccept(parseFloat(amt)), close())} />
                    </Field>
                    {/* less than asked → say it now, not only after saving (owner 2026-11-25 claim walk) */}
                    {ok && parseFloat(amt) < initial - 0.5 && <p className="mt-1 text-xs font-medium text-rose-700">{L(`${taka(Math.round(initial - parseFloat(amt)))} কম — এটা মেয়াদের লোকসান হিসেবে লেখা হবে`, `${taka(Math.round(initial - parseFloat(amt)))} short — this is written as expiry loss`)}</p>}
                </>
            )}
        </Popover>
    );
}
