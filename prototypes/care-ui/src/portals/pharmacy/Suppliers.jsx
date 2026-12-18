// Suppliers — local records work from day one; "Connect" invites them to the network.
// One supplier = its own page /pharmacy/suppliers/:id (SupplierProfile.jsx, owner 2026-11-26 — same as the supplier
// side's pharmacy page). The pieces it shows (খাতা, টাকা দিন, অফার, মাসের হিসাব, যুক্ত হলে সুবিধা) live here and are exported.

import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Star, Send, CheckCircle2, Gift, AlertTriangle, FileText, Truck, RefreshCw, BellRing, Scale, Search, MapPin, Check, Wallet, ClipboardPen, Phone } from 'lucide-react';
import { useStore } from '../../mock/store';
import NewSupplierFields, { blankSupplier, supplierForm, supplierOk, supplierPayload } from './NewSupplierFields';
import useCan from '../../lib/useCan';
import { noteNewCompanies } from '../../ui/CompanyPick';
import { shopOf } from '../../lib/shop';
import { Badge, Button, Card, Drawer, EmptyState, Field, Input, LinkButton, PageHeader, Select, StatusBadge, confirmAsk } from '../../ui/kit';
import { taka, fmtDate, fmtNum, fmtQty, unitName, daysFromNow, daysUntil, cx, nameOf } from '../../lib/format';
import { PAY_LABEL } from './Purchase';
import { OUR_OUTLET, bookMatch, sharesBook } from '../../mock/supplierSync';
import { pairKey, unreadOf } from '../../mock/slices/tradeChat';
import TotalsBar from '../../ui/TotalsBar';
import { openSupplierPeek, openSupplierJob } from './supplierPeekEvents';
import { supplierData } from './supplierBook';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { srToday } from './auto/srDay';
import { searchItems, searchMeds } from '../../lib/search';
import { supplyReason } from '../../mock/slices/orderDeal';
import { supplyText } from './supplyText';

export const STATUS = {
    connected: { bn: 'অ্যাপে যুক্ত', en: 'Connected', tone: 'green' },
    invited: { bn: 'আমন্ত্রণ পাঠানো', en: 'Invited', tone: 'blue' },
    local: { bn: 'লোকাল', en: 'Local', tone: 'slate' },
};
const ST_STATUS = {
    confirmed: { bn: 'মিলেছে', en: 'Confirmed', tone: 'green' },
    disputed: { bn: 'আপত্তি দেওয়া', en: 'Disputed', tone: 'red' },
    pending: { bn: 'মেলানো বাকি', en: 'Pending', tone: 'amber' },
};

/** Ledger row kinds stay English keys (filters use them); show Bangla. */
export const kindLabel = (k, L = (bn) => bn) => {
    if (k === 'Purchase') return L('কেনা', 'Purchase');
    if (k === 'Return') return L('ফেরত', 'Return');
    if (k === 'Expiry credit note') return L('মেয়াদের ক্রেডিট', 'Expiry credit');
    if (k.startsWith('Payment')) {
        const m = k.split(' · ')[1];
        return L(`টাকা দেওয়া${m ? ` · ${PAY_LABEL[m] || m}` : ''}`, `Paid${m ? ` · ${PAY_LABEL[m] || m}` : ''}`);
    }
    if (k === 'চেক ফেরত') return L(k, 'Cheque bounced');
    return k;
};

/**
 * Add / edit form (owner 2026-11-25, same as customers): name, mobile, ঠিকানা (optional), companies, আগের হিসাব.
 * Fields follow the person's keys; an app-connected supplier's name / number are locked (their own account).
 */
export function SupplierForm({ supplier, onDone, onCancel }) {
    const st = useStore();
    const { L } = st;
    const { stk_addSupplier, stk_updateSupplier } = st;
    const can = useCan();
    // companies of what we already bought from this supplier → one-tap chips (no typing)
    const bought = supplier
        ? [...new Set([...(st.purchases || []), ...(st.stk_pastPurchases || [])].filter((x) => x.supplierId === supplier.id).flatMap((x) => (x.lines || []).map((l) => st.medicineById?.(l.medicineId)?.company)).filter((c) => c && c !== '—'))]
        : [];
    const base = !supplier || can('pharmacy-suppliers-edit');
    const showOpening = can('pharmacy-suppliers-opening');
    const locked = supplier?.status === 'connected';
    const [f, setF] = useState(() => (supplier ? supplierForm(supplier) : blankSupplier()));
    const digitsOf = (v) => String(v || '').replace(/\D/g, '');
    const ok = supplier ? f.name.trim() && (!digitsOf(f.phone) || digitsOf(f.phone).length >= 11) : supplierOk(f);
    const save = () => {
        if (!ok) return;
        const all = supplierPayload(f);
        noteNewCompanies(st, all.companies); // names not on Admin's list → Admin's review
        if (!supplier) return onDone?.(stk_addSupplier({ ...all, opening: showOpening ? all.opening : 0 }));
        // only what this person may change goes (the server checks the same keys)
        const patch = { ...(base && { name: all.name, phone: all.phone, address: all.address, companies: all.companies }), ...(showOpening && { opening: all.opening }) };
        if (stk_updateSupplier(supplier.id, patch) !== false) onDone?.(supplier.id);
    };
    return (
        // Enter saves — except inside a pick box (the company search), where Enter picks the highlighted company
        <div className="space-y-3" onKeyDown={(e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.getAttribute('role') !== 'combobox' && (e.preventDefault(), save())}>
            <NewSupplierFields value={f} onChange={setF} locked={locked} base={base} showOpening={showOpening} suggest={bought} />
            {supplier && showOpening && (Number(f.opening) || 0) * (f.dir === 'they' ? -1 : 1) !== (supplier.opening || 0) && (
                <p className="text-xs text-amber-800">{L('আগের হিসাব বদলালে এখনকার দেনা সেই পরিমাণ বদলাবে (ভুল ঠিক করা — টাকা দেওয়া নয়)।', 'Changing the old balance changes the current payable by the same amount (a correction, not a payment).')}</p>
            )}
            <div className="flex gap-2 pt-1">
                <Button variant="outline" className="flex-1" onClick={onCancel}>
                    {L('বাতিল', 'Cancel')}
                </Button>
                <Button className="flex-[2]" disabled={!ok} onClick={save}>
                    {supplier ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {L('সেভ করুন', 'Save')}
                </Button>
            </div>
        </div>
    );
}

export default function Suppliers() {
    const store = useStore();
    const { suppliers, sup_collections = [], L } = store;
    const can = useCan();
    const toConfirm = sup_collections.filter((c) => c.outletId === OUR_OUTLET && c.status === 'pending').length;
    const [params] = useSearchParams();
    const nav = useNavigate();
    // a tap = the quick drawer (SupplierPeek — owner 2026-11-27: row job · quick drawer · full page); the page is inside it
    const setOpen = (id) => openSupplierPeek(id);
    const [showGone, setShowGone] = useState(false); // "লিস্ট থেকে সরানো" suppliers, only when asked
    const [form, setForm] = useState(null); // null | 'new' | supplier id (edit)
    // one box: supplier name / mobile / company — or a medicine ("napa" → who gives Napa, and why)
    const [q, setQ] = useState('');
    const found = useMemo(() => {
        const text = q.trim();
        if (!text) return null;
        const byName = new Set(searchItems(suppliers, text, (x) => [[x.name, 2], x.phone, ...(x.companies || [])], { min: 40 }).map((x) => x.id));
        const meds = searchMeds(store.medicines || [], text, { limit: 3, min: 60 });
        const why = new Map();
        for (const x of suppliers)
            for (const m of meds) {
                const r = supplyReason(store, x.id, m);
                if (r && !why.has(x.id)) why.set(x.id, { m, r });
            }
        return { ids: new Set([...byName, ...why.keys()]), why };
    }, [q, suppliers, store]);

    const totalDue = suppliers.reduce((a, x) => a + Math.max(0, x.due), 0); // advances are not "দেনা"
    const topDue = suppliers.filter((x) => x.due > 0.009 && !x.archived).sort((a, b) => b.due - a.due)[0];
    const srCome = useMemo(() => srToday(store), [store]); // same list as the home "আজ SR আসবেন" card

    // old links ?open=<id> (কেনার খাতা → টাকা দিন, ওষুধের ড্রয়ার, হোম) → the supplier's page
    if (params.get('open')) return <Navigate to={`/pharmacy/suppliers/${params.get('open')}${params.get('tab') ? `?tab=${params.get('tab')}` : ''}`} replace />;

    return (
        <div>
            <PageHeader
                title={L('সাপ্লায়ার', 'Suppliers')}
                en="Suppliers"
                subtitle={L('শুধু নাম + মোবাইল দিলেই চলবে। অ্যাপে যুক্ত করলে অর্ডার, ডেলিভারি আর হিসাব দুই পক্ষ একসাথে দেখবে।', 'Just a name and mobile is enough. Once connected on the app, both sides see orders, delivery and accounts together.')}
                primary={can('pharmacy-suppliers-create') ? { label: L('নতুন সাপ্লায়ার', 'New supplier'), icon: Plus, onClick: () => setForm('new') } : undefined}
                actions={
                    <>
                        <LinkButton to="/pharmacy/find-suppliers" className="inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-[15px] font-medium ring-1 ring-line hover:bg-slate-50">
                            <Search className="h-4 w-4" /> {L('সাপ্লায়ার খুঁজুন — ওষুধ বা দাম দিয়ে', 'Find suppliers')}
                        </LinkButton>
                    </>
                }
            />
            {/* only numbers that lead to a job (owner 2026-11-26): what we owe + who comes today. Supplier count and
                30-day buying left out — nothing to do with them here (buying total lives in কেনার খাতা). */}
            <TotalsBar
                data-tour="sup-totals"
                className={srCome.length ? 'sm:max-w-2xl' : 'sm:max-w-xs'}
                items={[
                    { key: 'due', label: L('মোট দেনা', 'Total payable'), value: taka(totalDue), tone: totalDue ? 'amber' : 'default', sub: topDue ? L(`সবচেয়ে বেশি ${topDue.name} ${taka(topDue.due)}`, `Most: ${topDue.name} ${taka(topDue.due)}`) : L('কারো কাছে দেনা নেই', 'Nothing owed'), onSubClick: topDue ? () => setOpen(topDue.id) : undefined },
                    srCome.length > 0 && { key: 'sr', label: L('আজ SR আসবেন', 'SRs coming today'), value: fmtNum(srCome.length), tone: 'brand', sub: srCome.slice(0, 2).map((x) => x.supplier.name).join(', ') + (srCome.length > 2 ? L(` +${fmtNum(srCome.length - 2)}`, ` +${srCome.length - 2}`) : ''), onSubClick: () => setOpen(srCome[0].supplier.id) },
                ]}
            />

            {/* money a supplier wrote "আপনি দিয়েছেন" — answered right here with one tap, no hunting for the supplier */}
            {toConfirm > 0 && (
                <div className="mb-4 space-y-2">
                    {suppliers.filter((x) => sharesBook(x.id)).map((x) => (
                        <BookSync key={x.id} s={x} compact />
                    ))}
                </div>
            )}
            <ChequeAlerts />
            {!suppliers.length && <EmptyState icon={Truck} title={L('এখনো কোনো সাপ্লায়ার নেই', 'No suppliers yet')} text={L('উপরের “নতুন সাপ্লায়ার” চেপে নাম আর মোবাইল দিন — বাকির হিসাব এখানেই থাকবে।', 'Tap “New supplier” above and give a name and mobile — the due account stays here.')} />}
            {suppliers.some((x) => x.archived) && (
                <button type="button" onClick={() => setShowGone((v) => !v)} className="mb-2 min-h-9 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                    {showGone ? L('← সব সাপ্লায়ার', '← All suppliers') : L(`লিস্ট থেকে সরানো (${fmtNum(suppliers.filter((x) => x.archived).length)}) দেখুন`, `Show removed (${fmtNum(suppliers.filter((x) => x.archived).length)})`)}
                </button>
            )}
            {suppliers.length > 3 && (
                <div className="relative mb-3 sm:max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('নাম, কোম্পানি বা ওষুধ — কে দেয় খুঁজুন', 'Name, company or medicine — who supplies it')} aria-label={L('সাপ্লায়ার খুঁজুন', 'Search suppliers')} className="pl-9" />
                </div>
            )}
            {found && !found.ids.size && <p className="mb-3 rounded-xl bg-slate-50 p-3 text-sm text-muted">{L('আপনার কোনো সাপ্লায়ার এটা দেয় বলে জানা নেই। উপরের "সাপ্লায়ার খুঁজুন — ওষুধ বা দাম দিয়ে" থেকে এলাকার সবার মধ্যে দেখুন।', 'None of your suppliers is known to supply it. Use "Find suppliers" above to look across the area.')}</p>}
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {suppliers.filter((x) => !!x.archived === showGone && (!found || found.ids.has(x.id))).map((x) => (
                    <div key={x.id} role="button" tabIndex={0} onClick={() => setOpen(x.id)} onKeyDown={(e) => e.key === 'Enter' && setOpen(x.id)} className="cursor-pointer text-left">
                        <Card className="flex h-full flex-col p-4 transition hover:border-brand-500">
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 font-semibold">
                                        <span className="truncate">{x.name}</span>
                                        {x.preferred && <Star className="h-4 w-4 shrink-0 fill-amber-400 text-amber-400" />}
                                    </div>
                                    <div className="text-xs text-muted">{x.companies.join(', ') || '—'}</div>
                                    {found?.why.get(x.id) && (
                                        <div className={cx('mt-1 text-xs font-medium', found.why.get(x.id).r.kind === 'out' ? 'text-muted' : 'text-brand-700')}>
                                            {found.why.get(x.id).m.brand} — {supplyText(found.why.get(x.id).r)}
                                        </div>
                                    )}
                                    {x.address && <div className="flex items-center gap-1 truncate text-xs text-muted"><MapPin className="h-3 w-3 shrink-0" /> {x.address}</div>}
                                </div>
                                <div className="flex flex-col items-end gap-1">
                                    <StatusBadge status={x.status} map={STATUS} />
                                    {((toConfirm > 0 && sharesBook(x.id)) || fieldCashPending(store, x.id).length > 0 || store.purchaseOrders.some((p) => p.supplierId === x.id && p.pharmacyId === 'shifa' && p.status === 'proposed')) && <Badge tone="amber">{L('নিশ্চিত করুন', 'Confirm')}</Badge>}
                                    {unreadOf(store, pairKey(x.id), 'pharmacy') > 0 && <Badge tone="brand">{L('নতুন মেসেজ', 'New message')} {fmtNum(unreadOf(store, pairKey(x.id), 'pharmacy'))}</Badge>}
                                </div>
                            </div>
                            <div className="mt-3 flex items-end justify-between">
                                <div className="text-xs text-muted">{L('শেষ কেনা', 'Last bought')} {fmtDate(x.lastPurchase)}</div>
                                <div className="text-right">
                                    <div className="text-[11px] text-muted">{x.due < 0 ? L('অগ্রিম দেওয়া', 'Advance paid') : L('দেনা', 'Payable')}</div>
                                    <div className={`font-semibold tabular-nums ${x.due > 0 ? 'text-amber-700' : x.due < 0 ? 'text-emerald-700' : ''}`}>{taka(Math.abs(x.due))}</div>
                                </div>
                            </div>
                            {/* the daily job without opening anything: দেনা পার হলে "টাকা দিন", না হলে "অর্ডার দিন" · কল */}
                            {!x.archived && (() => {
                                const late = x.due > 0.009 && supplierData(store, x).late.length > 0;
                                return (
                                    <div className="mt-3 flex gap-2 border-t border-line pt-3" onClick={(e) => e.stopPropagation()}>
                                        {late || !can('pharmacy-buy-list') ? (
                                            <Button size="sm" className="flex-1" onClick={() => openSupplierJob(x.id, 'pay')}>
                                                <Wallet className="h-4 w-4" /> {L('টাকা দিন', 'Pay')}
                                            </Button>
                                        ) : (
                                            <Button size="sm" className="flex-1" onClick={() => nav(`/pharmacy/buy-list/new?sup=${x.id}`)}>
                                                <ClipboardPen className="h-4 w-4" /> {L('অর্ডার দিন', 'Order')}
                                            </Button>
                                        )}
                                        {late && can('pharmacy-buy-list') ? (
                                            <Button size="sm" variant="outline" onClick={() => nav(`/pharmacy/buy-list/new?sup=${x.id}`)}>
                                                <ClipboardPen className="h-4 w-4" /> {L('অর্ডার', 'Order')}
                                            </Button>
                                        ) : x.due > 0.009 ? (
                                            <Button size="sm" variant="outline" onClick={() => openSupplierJob(x.id, 'pay')}>
                                                <Wallet className="h-4 w-4" /> {L('টাকা দিন', 'Pay')}
                                            </Button>
                                        ) : null}
                                        {x.phone && (
                                            <a href={`tel:${x.phone}`} aria-label={L('কল', 'Call')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line hover:bg-slate-50 sm:h-9 sm:w-9">
                                                <Phone className="h-4 w-4" />
                                            </a>
                                        )}
                                    </div>
                                );
                            })()}
                        </Card>
                    </div>
                ))}
            </div>

            {/* add + edit: one short form in a drawer (same as customers) */}
            <Drawer open={form != null} onClose={() => setForm(null)} title={form === 'new' ? L('নতুন সাপ্লায়ার', 'New supplier') : L('সাপ্লায়ার এডিট', 'Edit supplier')}>
                {form != null && (
                    <SupplierForm
                        key={String(form)}
                        supplier={form === 'new' ? null : suppliers.find((x) => x.id === form)}
                        onCancel={() => setForm(null)}
                        onDone={(id) => {
                            setForm(null);
                            if (form === 'new' && id) setOpen(id);
                        }}
                    />
                )}
            </Drawer>
        </div>
    );
}

/** Whole calendar days from today to a YYYY-MM-DD date (0 = today, 1 = tomorrow, < 0 = passed). */
const calDays = (ymd) => {
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    return Math.round((new Date(`${ymd}T00:00:00`) - t) / 864e5);
};

/** Cheques that need attention: date within 2 days (keep money in the bank) or date passed (cleared / bounced?). */
export function chequesToWatch(st) {
    return (st.stk_cheques || [])
        .filter((c) => c.status === 'issued' && calDays(c.date) <= 2)
        .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * চেকের খাতা without the notebook: before the date — "ব্যাংকে আছে ৳X, লাগবে ৳Y"; after it — one tap ক্লিয়ার / ফেরত.
 */
export function ChequeAlerts() {
    const st = useStore();
    const { L } = st;
    const list = chequesToWatch(st);
    if (!list.length) return null;
    const bank = (st.stk_accounts || []).find((a) => a.id === 'bank')?.balance || 0;
    const need = list.reduce((a, c) => a + c.amount, 0);
    const name = (id) => st.suppliers.find((x) => x.id === id)?.name || '—';
    return (
        <Card className="mb-4 border-amber-200 bg-amber-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-amber-950">{L('চেক — ব্যাংকে যাবে / গেছে', 'Cheques — going / gone to bank')}</div>
                <Badge tone={bank >= need ? 'green' : 'red'}>{L('ব্যাংকে আছে', 'In bank')} {taka(bank)} · {L('লাগবে', 'Needed')} {taka(need)}</Badge>
            </div>
            <ul className="mt-2 space-y-2">
                {list.map((c) => {
                    const d = calDays(c.date);
                    return (
                        <li key={c.id} className="rounded-xl bg-white p-3 text-sm ring-1 ring-amber-100">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span><b>{name(c.supplierId)}</b> · {L('চেক', 'Cheque')} {c.no} · {taka(c.amount)}</span>
                                <span className={cx('text-xs font-medium', d < 0 ? 'text-rose-700' : 'text-amber-800')}>{d < 0 ? L(`তারিখ পার — ${fmtDate(c.date)}`, `Date passed — ${fmtDate(c.date)}`) : d === 0 ? L('আজ ব্যাংকে যাবে', 'Goes to bank today') : d === 1 ? L('কাল ব্যাংকে যাবে', 'Goes to bank tomorrow') : L(`${fmtNum(d)} দিন পর`, `in ${fmtNum(d)} days`)}</span>
                            </div>
                            {d <= 0 && (
                                <div className="mt-2 grid grid-cols-2 gap-2">
                                    <Button onClick={() => st.stk_chequeStep(c.id, 'cleared')}>{L('ক্লিয়ার হয়েছে', 'Cleared')}</Button>
                                    <Button
                                        variant="outline"
                                        onClick={async () => {
                                            // adds the money back to the supplier's due — ask once (one stray tap = ৳ on the wrong side)
                                            if (!(await confirmAsk({ title: L(`চেক ${c.no} ফেরত এসেছে?`, `Cheque ${c.no} bounced?`), body: L(`${taka(c.amount)} আবার ${nameOf(name(c.supplierId))} দেনায় যোগ হবে।`, `${taka(c.amount)} will be added back to the payable of ${name(c.supplierId)}.`), confirmText: L('হ্যাঁ, ফেরত এসেছে', 'Yes, bounced'), cancelText: L('না', 'No'), tone: 'danger' }))) return;
                                            st.stk_chequeStep(c.id, 'bounced');
                                            st.notify(L(`চেক ফেরত — ${taka(c.amount)} দেনায় যোগ হলো`, `Cheque bounced — ${taka(c.amount)} added to payable`), 'info');
                                        }}
                                    >
                                        {L('ফেরত এসেছে', 'Bounced')}
                                    </Button>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
            {bank < need && <p className="mt-2 text-xs text-rose-700">{L(`ব্যাংকে ${taka(need - bank)} কম — চেক ফেরত গেলে জরিমানা আর সাপ্লায়ারের আস্থা দুটোই যায়। আজই জমা দিন।`, `${taka(need - bank)} short in bank — a bounced cheque costs a fine and the supplier's trust. Deposit today.`)}</p>}
        </Card>
    );
}

/**
 * Connected supplier with a shared book: "দুই খাতা মিলেছে" + any collection the supplier wrote that waits for us
 * (one tap: ঠিক আছে / মেলেনি). Nothing to show for local suppliers.
 */
export function BookSync({ s, compact = false }) {
    const st = useStore();
    const { L } = st;
    const match = bookMatch(st, s.id);
    if (!match) return null;
    const waiting = (st.sup_collections || []).filter((c) => c.outletId === OUR_OUTLET && c.status === 'pending');
    return (
        <div className="space-y-2">
            {waiting.map((c) => (
                <div key={c.id} className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
                    <div className="font-medium">
                        {s.name.split(' ')[0]} {L(`লিখেছে: আপনি ${taka(c.amount)} দিয়েছেন`, `wrote: you paid ${taka(c.amount)}`)} ({PAY_LABEL[c.method] || c.method} · {c.by})
                    </div>
                    <div className="text-xs text-amber-800">{fmtDate(c.at)} · {L(`ঠিক থাকলে দুই খাতাতেই বাকি কমবে, আপনার ${PAY_LABEL[c.method] || c.method} থেকে বাদ যাবে`, `If correct, the due drops in both books and it is taken from your ${PAY_LABEL[c.method] || c.method}`)}</div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                        <Button onClick={() => st.stk_answerSupplierCollection(c.id, true)}>
                            <CheckCircle2 className="h-4 w-4" /> {L('ঠিক আছে', 'Correct')}
                        </Button>
                        <Button variant="outline" onClick={() => st.stk_answerSupplierCollection(c.id, false)}>
                            {L('মেলেনি', 'Does not match')}
                        </Button>
                    </div>
                </div>
            ))}
            {!compact && (
                <div className={cx('flex items-center gap-2 rounded-xl px-3 py-2 text-sm', match.same ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900')}>
                    {match.same ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
                    {match.same
                        ? <span>{L('দুই খাতা মিলেছে — সাপ্লায়ারের খাতাতেও বাকি', 'Both books match — supplier book also shows due')} <b>{taka(match.theirs)}</b></span>
                        : <span>{L(`খাতা মেলেনি — আপনার হিসাবে ${taka(match.ours)}, সাপ্লায়ারের হিসাবে ${taka(match.theirs)}। "মাসের হিসাব মেলানো" দেখুন।`, `Books do not match — yours ${taka(match.ours)}, supplier ${taka(match.theirs)}. See "Statement".`)}</span>}
                </div>
            )}
        </div>
    );
}

/** Field-book cash waiting for us: the supplier's own MR (employer not on the app) wrote "আপনি ৳X দিয়েছেন". */
export const fieldCashPending = (st, supplierId) =>
    st.field_ws?.employer?.supplierId === supplierId ? (st.field_collections || []).filter((c) => c.status === 'pending') : [];

/**
 * One-side rule for a supplier that is NOT on the app but whose MR is (মাঠের খাতা): his collection waits for our tap.
 * ঠিক আছে → our payment row (cash / bKash out) + this supplier's due falls · মেলেনি → his record shows "মেলেনি".
 */
export function FieldCashConfirm({ s }) {
    const st = useStore();
    const { L } = st;
    const list = fieldCashPending(st, s.id);
    if (!list.length) return null;
    const mr = st.field_ws;
    return (
        <div className="space-y-2">
            {list.map((c) => (
                <div key={c.id} className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
                    <div className="font-medium">{s.name}{L(`-এর MR ${mr.name} লিখেছেন: আপনি ${taka(c.amount)} দিয়েছেন`, ` MR ${mr.name} wrote: you paid ${taka(c.amount)}`)} ({PAY_LABEL[c.method] || c.method})</div>
                    <div className="text-xs text-amber-800">{fmtDate(c.at)} · {L(`ঠিক থাকলে আপনার দেনা কমবে আর ${PAY_LABEL[c.method] || c.method} থেকে বাদ যাবে`, `If correct, your payable drops and it is taken from ${PAY_LABEL[c.method] || c.method}`)}</div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                        <Button onClick={() => { st.stk_recordPayment({ dir: 'out', partyType: 'supplier', partyId: s.id, amount: c.amount, method: c.method, ref: c.id, note: `MR ${mr.name} নিয়েছেন — নিশ্চিত` }); st.field_answerCollection(c.id, true); }}>
                            <CheckCircle2 className="h-4 w-4" /> {L('ঠিক আছে', 'Correct')}
                        </Button>
                        <Button variant="outline" onClick={() => st.field_answerCollection(c.id, false)}>{L('মেলেনি', 'Does not match')}</Button>
                    </div>
                </div>
            ))}
        </div>
    );
}

export function InviteBox({ s, onInvite }) {
    const st = useStore();
    const { L } = st;
    const shopName = shopOf(st).name;
    return (
        <div className="rounded-2xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">
            <div className="font-medium">{L('অ্যাপে যুক্ত করলে যা পাবেন', 'What you get on the app')}</div>
            <p className="mt-1">{L('ফোন ছাড়াই অর্ডার, ডেলিভারি কোথায় আছে দেখা, আর "আমার হিসাবে ১৮ হাজার, আপনার হিসাবে ২৩ হাজার" ঝামেলা শেষ।', 'Orders without calls, see where the delivery is, and no more "18 thousand by my book, 23 by yours" fights.')}</p>
            <div className="mt-2 rounded-xl bg-white p-2.5 text-xs text-slate-600 ring-1 ring-sky-100">
                SMS: “{L(`${shopName} আপনাকে সাপ্লায়ার হিসেবে যুক্ত করেছে। অ্যাপে যোগ দিয়ে অর্ডার পান, নিশ্চিত করুন আর হিসাব মেলান।`, `${shopName} added you as a supplier. Join the app to get orders, confirm them and match accounts.`)}”
            </div>
            <Button className="mt-3 w-full" disabled={s.status === 'invited'} onClick={onInvite}>
                {s.status === 'invited' ? (
                    L('আমন্ত্রণ পাঠানো হয়েছে — অপেক্ষায়', 'Invite sent — waiting')
                ) : (
                    <>
                        <Send className="h-4 w-4" /> {L('অ্যাপে যুক্ত হতে আমন্ত্রণ পাঠান', 'Send app invite')}
                    </>
                )}
            </Button>
        </div>
    );
}

/** Ledger rows: purchases (credit) vs payments / returns / claim credits (debit). */
export function useLedger(s) {
    const { purchases, stk_pastPurchases = [], stk_payments = [], stk_purchaseReturns = [], stk_claims = [], stk_challans = [], stk_cheques = [] } = useStore();
    return useMemo(() => {
        const rows = [
            // A bounced cheque puts the money back on the due.
            ...stk_cheques.filter((c) => c.supplierId === s.id && c.status === 'bounced').map((c) => ({ id: `${c.id}-b`, at: c.doneAt || c.at, kind: 'চেক ফেরত', ref: `চেক ${c.no}`, amount: c.amount })),
            ...[...purchases, ...stk_pastPurchases].filter((p) => p.supplierId === s.id).map((p) => ({ id: p.id, at: p.at, kind: 'Purchase', ref: p.invoice || p.poId || '', amount: p.total })),
            ...stk_payments.filter((p) => p.partyType === 'supplier' && p.partyId === s.id).map((p) => ({ id: p.id, at: p.at, kind: `Payment · ${p.method}`, ref: [p.ref, p.voided ? 'ভুল — বাতিল' : p.fixes?.length ? 'ঠিক করা' : ''].filter(Boolean).join(' · '), amount: -p.amount })),
            ...stk_purchaseReturns.filter((r) => r.supplierId === s.id).map((r) => ({ id: r.id, at: r.at, kind: 'Return', ref: r.reason, amount: -r.value })),
            ...stk_claims.filter((c) => c.supplierId === s.id && c.status === 'accepted').map((c) => ({ id: c.id, at: c.decidedAt || c.at, kind: 'Expiry credit note', ref: c.batch, amount: -c.credit })),
            ...stk_challans.filter((c) => c.supplierId === s.id && c.status === 'credited').map((c) => ({ id: c.id, at: c.decidedAt || c.at, kind: 'Expiry credit note', ref: `চালান · ${fmtNum(c.lines.length)}টি ওষুধ`, amount: -c.credit })),
        ];
        return rows.sort((a, b) => b.at.localeCompare(a.at));
    }, [s.id, purchases, stk_pastPurchases, stk_payments, stk_purchaseReturns, stk_claims, stk_challans, stk_cheques]);
}

export function LedgerSummary({ s }) {
    const rows = useLedger(s).filter((r) => daysUntil(r.at.slice(0, 10)) > -30);
    const sum = (f) => Math.abs(rows.filter(f).reduce((a, r) => a + r.amount, 0));
    // the lines must add up to the দেনা like a khata: what was owed before these 30 days comes first
    const before = Math.round((s.due - rows.reduce((a, r) => a + r.amount, 0)) * 100) / 100;
    const { stk_cheques = [], L } = useStore();
    const waiting = stk_cheques.filter((c) => c.supplierId === s.id && c.status === 'issued');
    return (
        <Card className="p-3">
            <div className="mb-2 text-sm font-medium">{L('হিসাব (গত ৩০ দিন)', 'Account (last 30 days)')}</div>
            <dl className="space-y-1 text-sm">
                {Math.abs(before) >= 1 && <Row k={before > 0 ? L('আগের দেনা', 'Earlier payable') : L('আগে অগ্রিম দেওয়া', 'Earlier advance')} v={taka(Math.abs(before))} />}
                <Row k={L('+ কেনা', '+ Purchases')} v={taka(sum((r) => r.kind === 'Purchase'))} />
                <Row k={L('− টাকা দেওয়া', '− Paid')} v={taka(sum((r) => r.kind.startsWith('Payment')))} />
                <Row k={L('− ফেরত / ক্রেডিট', '− Returns / credit')} v={taka(sum((r) => r.kind === 'Return' || r.kind.startsWith('Expiry')))} />
                {rows.some((r) => r.kind === 'চেক ফেরত') && <Row k={L('+ চেক ফেরত এসেছে', '+ Cheques bounced')} v={taka(sum((r) => r.kind === 'চেক ফেরত'))} />}
                <div className="border-t border-dashed border-line pt-1">
                    <Row k={<b>{s.due < 0 ? L('সাপ্লায়ারের কাছে অগ্রিম', 'Advance with supplier') : L('বর্তমান দেনা', 'Current payable')}</b>} v={<b>{taka(Math.abs(s.due))}</b>} />
                </div>
            </dl>
            {waiting.map((c) => (
                <p key={c.id} className="mt-2 text-xs text-amber-800">
                    {L(`চেক ${c.no} (${taka(c.amount)}) দেওয়া হয়েছে, ব্যাংকে যাবে ${fmtDate(c.date)} — দেনা থেকে কাটা ধরা হয়েছে; ফেরত এলে আবার যোগ হবে।`, `Cheque ${c.no} (${taka(c.amount)}) given, goes to bank ${fmtDate(c.date)} — already cut from payable; added back if it bounces.`)}
                </p>
            ))}
            {s.due < 0 && <p className="mt-2 text-xs text-emerald-800">{L('বেশি দেওয়া টাকা হারায়নি — পরের কেনায় নিজে থেকে কেটে যাবে।', 'Extra money paid is not lost — it is cut from the next purchase by itself.')}</p>}
        </Card>
    );
}

/** পুরো খাতা with one supplier — from the first day: a শুরুর দেনা line (what was owed before this book = today's দেনা −
 *  every line), each purchase (+) / payment, return, credit (−) with the দেনা after it, ending exactly at s.due.
 *  Same list rules as every list (owner 2026-11-27: 100+ / 1000+ lines): filter (খুঁজুন · কী · কবে), table, paging,
 *  phone cards; a row opens the record (lines of a purchase, how a payment went). */
const LEDGER_WHEN = (L) => [
    { value: '7', label: L('৭ দিন', '7 days') },
    { value: '30', label: L('৩০ দিন', '30 days') },
    { value: '90', label: L('৩ মাস', '3 months') },
    { value: '365', label: L('১ বছর', '1 year') },
];
const ledgerGroup = (k) => (k === 'Purchase' ? 'buy' : k.startsWith('Payment') || k === 'চেক ফেরত' ? 'pay' : 'ret');
export function Ledger({ s }) {
    const rows = useLedger(s);
    const st = useStore();
    const { L } = st;
    const F0 = { search: '', kind: '', when: '' };
    const [f, setF] = useState(F0);
    const [open, setOpen] = useState(null);
    // oldest first → running দেনা; a শুরুর দেনা line makes the last one equal today's দেনা
    const book = useMemo(() => {
        const asc = rows.slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
        const opening = Math.round(((s.due || 0) - asc.reduce((a, r) => a + r.amount, 0)) * 100) / 100;
        const list = Math.abs(opening) >= 1 ? [{ id: `open-${s.id}`, at: asc[0] ? new Date(new Date(asc[0].at).getTime() - 864e5).toISOString() : new Date().toISOString(), kind: 'opening', ref: '', amount: opening }, ...asc] : asc;
        let bal = 0;
        return list.map((r) => ({ ...r, bal: Math.round((bal += r.amount) * 100) / 100 }));
    }, [rows, s.due, s.id]);
    const list = useMemo(() => {
        const q = f.search.trim().toLowerCase();
        return book
            .filter((r) => !f.kind || (r.kind !== 'opening' && ledgerGroup(r.kind) === f.kind))
            .filter((r) => !f.when || daysUntil(String(r.at).slice(0, 10)) > -Number(f.when))
            .filter((r) => !q || `${r.id} ${r.ref || ''} ${kindLabel(r.kind === 'opening' ? 'Purchase' : r.kind, L)}`.toLowerCase().includes(q))
            .slice()
            .reverse();
    }, [book, f, L]);
    const tbl = useLocalTable(list, { perPage: 50, resetOn: [f] });
    if (!rows.length) return <EmptyState icon={FileText} tone="slate" compact title={L('এখনো কোনো লেনদেন নেই', 'No transactions yet')} text={L('কেনা, টাকা দেওয়া বা ফেরত হলে এখানে লেখা হবে।', 'Purchases, payments and returns are written here.')} />;
    const label = (r) => (r.kind === 'opening' ? L('শুরুর দেনা — এই খাতার আগের হিসাব', 'Opening payable — before this book') : kindLabel(r.kind, L));
    const amt = (r) => <span className={r.amount > 0 ? 'text-amber-700' : 'text-emerald-700'}>{r.amount > 0 ? '+' : '−'}{taka(Math.abs(r.amount))}</span>;
    const n = (g) => fmtNum(rows.filter((r) => ledgerGroup(r.kind) === g).length);
    return (
        <div>
            <DataTableFilters
                variant="dropdown"
                title={L('পুরো খাতা — শুরু থেকে', 'Full ledger — from the start')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={f}
                setFilters={setF}
                onReset={() => setF(F0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('মেমো নং / চেক / নোট', 'Memo no. / cheque / note') },
                    { name: 'kind', type: 'select', showInToolbar: true, label: L('কী', 'What'), placeholder: L('সব', 'All'), options: [{ value: 'buy', label: `${L('কেনা', 'Purchases')} (${n('buy')})` }, { value: 'pay', label: `${L('টাকা দেওয়া', 'Payments')} (${n('pay')})` }, { value: 'ret', label: `${L('ফেরত / ক্রেডিট', 'Returns / credit')} (${n('ret')})` }] },
                    { name: 'when', type: 'select', label: L('কবে', 'When'), placeholder: L('শুরু থেকে', 'From the start'), options: LEDGER_WHEN(L) },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('তারিখ', 'Date'), width: '120px' },
                    { label: L('বিবরণ', 'Details') },
                    { label: L('+ দেনা / − শোধ', '+ owed / − paid'), width: '160px', className: 'text-right' },
                    { label: L('দেনা', 'Payable'), width: '130px', className: 'text-right' },
                ]}
                data={tbl.data}
                rowKey={(r) => r.id}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing for this filter — change the filter above.')}
                renderRow={(r) => (
                    <DataTableRow key={r.id} onClick={r.kind === 'opening' ? undefined : () => setOpen(r)} className={r.kind === 'opening' ? 'bg-slate-50/60' : 'cursor-pointer'}>
                        <DataTableCell className="text-xs text-muted">{fmtDate(r.at)}</DataTableCell>
                        <DataTableCell>
                            <div className="font-medium">{label(r)}</div>
                            {r.kind !== 'opening' && <div className="truncate text-xs text-muted">{[r.id, r.ref].filter(Boolean).join(' · ')}</div>}
                        </DataTableCell>
                        <DataTableCell className="text-right font-medium tabular-nums">{amt(r)}</DataTableCell>
                        <DataTableCell className="text-right font-semibold tabular-nums">{taka(r.bal)}</DataTableCell>
                    </DataTableRow>
                )}
                mobileCard={(r) => (
                    <Card className="p-3" onClick={r.kind === 'opening' ? undefined : () => setOpen(r)}>
                        <div className="flex items-start justify-between gap-2 text-sm">
                            <div className="min-w-0">
                                <div className="font-medium">{label(r)}</div>
                                <div className="truncate text-xs text-muted">{[fmtDate(r.at), r.kind !== 'opening' && r.ref].filter(Boolean).join(' · ')}</div>
                            </div>
                            <div className="shrink-0 text-right">
                                <div className="font-medium tabular-nums">{amt(r)}</div>
                                <div className="text-xs text-muted">{L('দেনা', 'payable')} {taka(r.bal)}</div>
                            </div>
                        </div>
                    </Card>
                )}
                footer={
                    <>
                        <div className="pt-3 text-right text-xs text-muted">
                            {L('+ দেনা বাড়ে · − দেনা কমে · এখন দেনা', '+ payable up · − payable down · payable now')} <b className="text-ink">{taka(s.due || 0)}</b>
                        </div>
                        <DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[50, 100, 200]} loadMore={tbl.loadMore} />
                    </>
                }
            />
            {open && <LedgerRecord r={open} onClose={() => setOpen(null)} />}
        </div>
    );
}

/** One khata line opened: a purchase's medicine lines, a payment's method / note, a return's medicine and reason. */
export function LedgerRecord({ r, onClose }) {
    const st = useStore();
    const { L } = st;
    const can = useCan();
    const [fixing, setFixing] = useState(false);
    const med = (id) => (st.medicines || []).find((m) => m.id === id)?.brand || '—';
    const buy = r.kind === 'Purchase' ? [...(st.purchases || []), ...(st.stk_pastPurchases || [])].find((p) => p.id === r.id) : null;
    const pay = r.kind.startsWith('Payment') ? (st.stk_payments || []).find((p) => p.id === r.id) : null;
    const ret = r.kind === 'Return' ? (st.stk_purchaseReturns || []).find((x) => x.id === r.id) : null;
    const kv = [
        [L('টাকা', 'Amount'), `${r.amount > 0 ? '+' : '−'}${taka(Math.abs(r.amount))}`],
        [L('তারিখ', 'Date'), fmtDate(r.at)],
        r.ref && [L('রেফ', 'Ref'), r.ref],
        buy?.invoice && [L('মেমো নং', 'Memo no.'), buy.invoice],
        pay && [L('কীভাবে', 'How'), PAY_LABEL[pay.method] || pay.method],
        pay?.note && [L('নোট', 'Note'), pay.note],
        ret && [L('ওষুধ', 'Medicine'), med(ret.medicineId)],
        ret?.reason && [L('কারণ', 'Reason'), ret.reason],
        r.bal != null && [L('এর পরে দেনা', 'Payable after this'), taka(r.bal)],
    ].filter(Boolean);
    return (
        <Drawer open onClose={onClose} title={kindLabel(r.kind, L)} subtitle={r.id}>
            <div className="space-y-3">
                <dl className="divide-y divide-line rounded-xl ring-1 ring-line">
                    {kv.map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3 px-3 py-2 text-sm">
                            <dt className="text-muted">{k}</dt>
                            <dd className="text-right font-medium">{v}</dd>
                        </div>
                    ))}
                </dl>
                {buy?.lines?.length > 0 && (
                    <ul className="divide-y divide-line rounded-xl ring-1 ring-line text-sm">
                        {buy.lines.map((l, i) => (
                            <li key={i} className="flex justify-between gap-2 px-3 py-2">
                                <span>
                                    {med(l.medicineId)} <span className="text-xs text-muted">· {fmtQty(l.qty, l.unit)}</span>
                                </span>
                                <b className="tabular-nums">{l.rate ? taka(l.qty * l.rate) : '—'}</b>
                            </li>
                        ))}
                    </ul>
                )}
                {pay?.fixes?.length > 0 && (
                    <div className="rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
                        <div className="mb-1 font-medium text-amber-900">{L('ঠিক করা হয়েছে', 'Corrected')}</div>
                        {pay.fixes.map((f, i) => (
                            <div key={i}>
                                <s className="text-muted">{taka(f.from)}</s> → <b>{f.to ? taka(f.to) : L('বাতিল', 'cancelled')}</b>
                                <span className="block text-xs text-muted">{fmtDate(f.at)} · {f.by}{f.reason ? ` · ${f.reason}` : ''}</span>
                            </div>
                        ))}
                    </div>
                )}
                {pay && !pay.voided && (can('void') ? (fixing ? <PayFix p={pay} onDone={() => (setFixing(false), onClose())} /> : <Button variant="outline" onClick={() => setFixing(true)}>{L('ভুল — ঠিক করুন', 'Wrong — fix it')}</Button>) : <p className="text-xs text-muted">{L('ভুল হলে মালিক বা ম্যানেজার ঠিক করবেন।', 'The owner or a manager can fix a wrong entry.')}</p>)}
                {buy && (
                    <a href="#/pharmacy/purchase-history" className="inline-flex h-11 items-center rounded-xl px-3 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        {L('কেনার খাতায় খুলুন — ভুল হলে সেখানে "ভুল — বাতিল" →', 'Open in purchases — fix there with "Wrong — cancel" →')}
                    </a>
                )}
            </div>
        </Drawer>
    );
}

/** Right amount + reason → fix_supplierPayment. Says first what moves (দেনা, the account, the supplier's book). */
function PayFix({ p, onDone }) {
    const st = useStore();
    const { L } = st;
    const REASONS = [L('ভুল অঙ্ক লেখা', 'Wrong amount typed'), L('দুবার লেখা হয়েছে', 'Written twice'), L('অন্য সাপ্লায়ারের', 'Belongs to another supplier'), L('অন্য কারণ', 'Other reason')];
    const [amt, setAmt] = useState(String(p.amount || ''));
    const [why, setWhy] = useState(REASONS[0]);
    const [note, setNote] = useState('');
    const to = Math.max(0, Math.round((Number(amt) || 0) * 100) / 100);
    const sp = (st.suppliers || []).find((x) => x.id === p.partyId);
    const after = Math.round(((sp?.due || 0) + (p.amount - to)) * 100) / 100;
    const go = (v) => st.fix_supplierPayment(p.id, v, [why, note.trim()].filter(Boolean).join(' — ')) && onDone();
    return (
        <div className="space-y-3 rounded-xl p-3 ring-1 ring-brand-200">
            <Field label={L('আসলে কত দিয়েছিলেন (৳)', 'Actually paid (৳)')}>
                <Input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ''))} autoFocus />
            </Field>
            <div className="flex flex-wrap gap-1.5">
                {REASONS.map((x) => (
                    <button key={x} type="button" aria-pressed={why === x} onClick={() => setWhy(x)} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', why === x ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                        {x}
                    </button>
                ))}
            </div>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('আরও কিছু লিখবেন (ঐচ্ছিক)', 'Anything more (optional)')} />
            <p className="text-xs text-muted">
                {L(`দেনা ${taka(sp?.due || 0)} → ${taka(after)} হবে; বাড়তি লেখা টাকা যে অ্যাকাউন্ট থেকে গিয়েছিল সেখানে ফিরবে।`, `Payable ${taka(sp?.due || 0)} → ${taka(after)}; the over-written money goes back to its account.`)} {sharesBook(p.partyId) ? L('সাপ্লায়ার অ্যাপে যুক্ত — তাদের খাতাতেও একই ঠিক হবে, তারা দেখবে কে ঠিক করেছে।', 'The supplier is on the app — their book gets the same fix and shows who made it.') : ''} {L('আগের অঙ্ক খাতায় থাকবে।', 'The old amount stays in the book.')}
            </p>
            <div className="flex flex-wrap gap-2">
                <Button disabled={to === p.amount} onClick={() => go(to)}>{L('ঠিক করুন', 'Save fix')}</Button>
                <Button variant="outline" className="text-rose-600" onClick={() => go(0)}>{L('পুরো বাতিল — ভুল এন্ট্রি', 'Cancel — wrong entry')}</Button>
            </div>
        </div>
    );
}

export function Schemes({ s }) {
    const { stk_schemes = [], medicines, stk_addScheme, L } = useStore();
    const list = stk_schemes.filter((x) => x.supplierId === s.id);
    const [f, setF] = useState(null);
    const med = (id) => medicines.find((m) => m.id === Number(id));
    return (
        <div className="space-y-2">
            {list.map((x) => {
                const d = daysUntil(x.validTill);
                return (
                    <Card key={x.id} className="flex items-start gap-3 p-3">
                        <Gift className="mt-0.5 h-5 w-5 text-emerald-600" />
                        <div className="min-w-0 flex-1">
                            <div className="font-medium">{med(x.medicineId)?.brand}</div>
                            <div className="text-xs text-muted">
                                {L(`${fmtQty(x.buyQty, x.unit)} কিনলে ${fmtQty(x.freeQty, x.unit)} ফ্রি`, `Buy ${fmtQty(x.buyQty, x.unit)}, get ${fmtQty(x.freeQty, x.unit)} free`)} · {x.note}
                            </div>
                        </div>
                        <Badge tone={d >= 0 ? 'green' : 'slate'}>{d >= 0 ? L(`${fmtNum(d)} দিন বাকি`, `${fmtNum(d)} days left`) : L('মেয়াদ শেষ', 'Ended')}</Badge>
                    </Card>
                );
            })}
            {!list.length && !f && <EmptyState icon={Gift} tone="slate" compact title={L('কোনো অফার নেই', 'No offers')} text={L('“১০ বক্স কিনলে ১ ফ্রি” ধরনের অফার রাখলে কেনার সময় নিজে থেকে মনে করিয়ে দেবে।', 'Save offers like “buy 10 boxes, get 1 free” and you get reminded when buying.')} />}
            {f ? (
                <Card className="space-y-2 p-3">
                    <Select value={f.medicineId} onChange={(e) => setF({ ...f, medicineId: Number(e.target.value), unit: med(e.target.value).pack[0].unit })}>
                        {medicines.map((m) => (
                            <option key={m.id} value={m.id}>
                                {m.brand}
                            </option>
                        ))}
                    </Select>
                    <div className="grid grid-cols-3 gap-2">
                        <Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} aria-label={L('একক', 'Unit')}>
                            {med(f.medicineId).pack.map((p) => (
                                <option key={p.unit} value={p.unit}>
                                    {unitName(p.unit)}
                                </option>
                            ))}
                        </Select>
                        <Input inputMode="numeric" aria-label={L('কত কিনলে', 'Buy qty')} value={f.buyQty} onChange={(e) => setF({ ...f, buyQty: parseInt(e.target.value || '0', 10) })} placeholder={L('কিনলে', 'Buy')} />
                        <Input inputMode="numeric" aria-label={L('কত ফ্রি', 'Free qty')} value={f.freeQty} onChange={(e) => setF({ ...f, freeQty: parseInt(e.target.value || '0', 10) })} placeholder={L('ফ্রি', 'Free')} />
                    </div>
                    <Field label={L('অফার চলবে যতদিন', 'Offer valid till')}>
                        <Input type="date" value={f.validTill} onChange={(e) => setF({ ...f, validTill: e.target.value })} />
                    </Field>
                    <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" onClick={() => setF(null)}>
                            {L('বাতিল', 'Cancel')}
                        </Button>
                        <Button
                            className="flex-[2]"
                            disabled={!f.buyQty || !f.freeQty}
                            onClick={() => {
                                stk_addScheme({ ...f, supplierId: s.id, note: `${fmtQty(f.buyQty, f.unit)} কিনলে ${fmtQty(f.freeQty, f.unit)} ফ্রি` });
                                setF(null);
                            }}
                        >
                            {L('অফার সেভ', 'Save offer')}
                        </Button>
                    </div>
                </Card>
            ) : (
                <Button variant="outline" className="w-full" onClick={() => setF({ medicineId: medicines[0]?.id, unit: medicines[0]?.pack[0].unit, buyQty: 10, freeQty: 1, validTill: daysFromNow(30) })}>
                    <Plus className="h-4 w-4" /> {L('নতুন অফার', 'New offer')}
                </Button>
            )}
        </div>
    );
}

export function Statement({ s }) {
    const { statements = [], stk_statementResults = {}, stk_answerStatement, L } = useStore();
    const st = statements.find((x) => x.supplierId === s.id);
    const [dispute, setDispute] = useState(false);
    const [note, setNote] = useState('');
    if (!st)
        return (
            <EmptyState
                icon={Scale}
                tone="slate"
                compact
                title={s.status === 'connected' ? L('এই মাসের হিসাব এখনো আসেনি', 'This month statement has not come yet') : L('হিসাব মেলানো যায় শুধু অ্যাপে যুক্ত সাপ্লায়ারের সাথে', 'Statements match only with suppliers on the app')}
                text={s.status === 'connected' ? L('মাস শেষে সাপ্লায়ার হিসাব পাঠালে এখানে মিলিয়ে দেখবেন।', 'When the supplier sends the month-end statement, check it here.') : L('সাপ্লায়ার অ্যাপে যুক্ত হলে দুই পক্ষ একই হিসাব দেখবে।', 'Once the supplier joins the app, both sides see the same account.')}
            />
        );
    const result = stk_statementResults[st.id];
    const status = result?.status || st.pharmacyStatus;
    const diff = st.closing - s.due;
    return (
        <div className="space-y-3">
            <Card className="p-3">
                <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium">{st.month}{L(' — সাপ্লায়ারের পাঠানো হিসাব', ' — statement sent by supplier')}</span>
                    <StatusBadge status={status === 'confirmed' || status === 'disputed' ? status : 'pending'} map={ST_STATUS} />
                </div>
                <dl className="space-y-1 text-sm">
                    <Row k={L('শুরুর বাকি', 'Opening due')} v={taka(st.opening)} />
                    <Row k={L('+ কেনা', '+ Purchases')} v={taka(st.purchases)} />
                    <Row k={L('− টাকা দেওয়া', '− Paid')} v={taka(st.payments)} />
                    <Row k={L('− ফেরত', '− Returns')} v={taka(st.returns)} />
                    <div className="border-t border-dashed border-line pt-1">
                        <Row k={<b>{L('শেষ বাকি (সাপ্লায়ারের হিসাবে)', 'Closing due (supplier book)')}</b>} v={<b>{taka(st.closing)}</b>} />
                    </div>
                    <Row k={L('আমাদের খাতায় দেনা', 'Payable in our book')} v={taka(s.due)} />
                </dl>
                {diff !== 0 && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {L('গরমিল', 'Mismatch')} {taka(Math.abs(diff))} — {diff > 0 ? L('সাপ্লায়ার বেশি দেখাচ্ছে', 'Supplier shows more') : L('আমাদের খাতায় বেশি', 'More in our book')}
                    </div>
                )}
                {result?.note && <div className="mt-2 text-xs text-muted">{L('আপনার নোট:', 'Your note:')} {result.note}</div>}
            </Card>
            {status !== 'confirmed' &&
                (dispute ? (
                    <Card className="space-y-2 p-3">
                        <Field label={L('আপত্তির কারণ', 'Reason')}>
                            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: ১২ তারিখের ৫০০০ টাকা bKash পেমেন্ট ধরা হয়নি', 'e.g. the 5000 taka bKash payment on the 12th is missing')} />
                        </Field>
                        <div className="flex gap-2">
                            <Button variant="outline" className="flex-1" onClick={() => setDispute(false)}>
                                {L('বাতিল', 'Cancel')}
                            </Button>
                            <Button
                                variant="danger"
                                className="flex-[2]"
                                disabled={!note.trim()}
                                onClick={() => {
                                    stk_answerStatement(st.id, 'disputed', note.trim());
                                    setDispute(false);
                                }}
                            >
                                {L('আপত্তি পাঠান', 'Send objection')}
                            </Button>
                        </div>
                    </Card>
                ) : (
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" onClick={() => setDispute(true)}>
                            <Scale className="h-4 w-4" /> {L('মেলেনি — আপত্তি', 'Does not match — object')}
                        </Button>
                        <Button onClick={() => stk_answerStatement(st.id, 'confirmed')}>
                            <CheckCircle2 className="h-4 w-4" /> {L('মিলেছে', 'Matches')}
                        </Button>
                    </div>
                ))}
        </div>
    );
}

export function Benefits({ s, onInvite }) {
    const { L } = useStore();
    const on = s.status === 'connected';
    const items = [
        { icon: Send, t: L('সরাসরি ওষুধ চাওয়া', 'Ask for medicine directly'), d: L('জরুরি চাহিদা সাথে সাথে সাপ্লায়ারের অ্যাপে', 'Urgent requests reach the supplier app at once') },
        { icon: Truck, t: L('অ্যাপে অর্ডার + মাল পাঠানো', 'App orders + delivery'), d: L('ব্যাচ / মেয়াদ সহ মাল আসে, বুঝে নেওয়ার সময় এক চাপে মেলানো', 'Goods come with batch / expiry, match in one tap when receiving') },
        { icon: Scale, t: L('দুই পক্ষে একই হিসাব', 'Same account on both sides'), d: L('মাস শেষে মিলেছে / আপত্তি — হিসাবের ঝগড়া শেষ', 'Month-end match / object — no more account fights') },
        { icon: RefreshCw, t: L('ফেরত ও মেয়াদের দাবি একসাথে', 'Returns and expiry claims together'), d: L('ক্রেডিট নিজে থেকে হিসাব খাতায়', 'Credit goes to the ledger by itself') },
        { icon: Gift, t: L('অফার ও স্কিম', 'Offers and schemes'), d: L('নতুন অফার কেনার সময় দেখাবে', 'New offers show when buying') },
        { icon: BellRing, t: L('ভদ্রভাবে বাকির রিমাইন্ডার', 'Polite due reminders'), d: L('সাপ্লায়ার রিমাইন্ডার দেয় অ্যাপে, ফোনে নয়', 'Supplier reminds on the app, not by phone') },
    ];
    return (
        <div className="space-y-2">
            {items.map((x) => (
                <div key={x.t} className="flex items-start gap-3 rounded-xl border border-line p-3">
                    <x.icon className={cx('mt-0.5 h-5 w-5', on ? 'text-emerald-600' : 'text-slate-400')} />
                    <div className="flex-1">
                        <div className="text-sm font-medium">{x.t}</div>
                        <div className="text-xs text-muted">{x.d}</div>
                    </div>
                    {on ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Badge>{L('লক', 'Locked')}</Badge>}
                </div>
            ))}
            {!on && (
                <Button className="w-full" disabled={s.status === 'invited'} onClick={onInvite}>
                    <Send className="h-4 w-4" /> {s.status === 'invited' ? L('আমন্ত্রণ পাঠানো হয়েছে', 'Invite sent') : L('অ্যাপে যুক্ত হতে আমন্ত্রণ পাঠান', 'Send app invite')}
                </Button>
            )}
        </div>
    );
}

const Row = ({ k, v }) => (
    <div className="flex justify-between">
        <dt className="text-muted">{k}</dt>
        <dd className="tabular-nums">{v}</dd>
    </div>
);
