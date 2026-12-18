// Customers & Patients — due book (বাকির খাতা) + patient profile (allergy, chronic, current medicines, refill) + purchase history.
// P1: quick add customer (credit limit + default discount), due reminder SMS with template preview (logged), bulk SMS to all
// due customers, POS refill reminders (sales_refills) next to prescription refills, SMS log.

import { useEffect, useMemo, useState } from 'react';
import { AccountPick } from './F_ui';
import { Phone, MessageSquare, HandCoins, Search, HeartPulse, Pill, CalendarClock, Receipt, AlertTriangle, BellRing, Users, UserPlus, Send, Settings2, History, Gift, Star, Ticket, Plus, Camera, Pencil, Trash2, Undo2, ShoppingCart, ChevronRight } from 'lucide-react';
import { useStore } from '../../mock/store';
import { shopIdOf, shopOf } from '../../lib/shop';
import { counterRows, courseLine, courseRows, planSoon, refillDue } from '../../lib/medCourse';
import MedCourseList from '../../ui/MedCourseList';
import { appAccountByPhone, appHolderOf, shopAppByPhone } from '../../lib/contact';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SMS_TEMPLATES, fillTemplate } from '../../mock/slices/pharmacySales';
import { Badge, Button, Card, CheckRow, ChipTabs, EmptyState, Field, Input, LinkButton, PageActions, PageHeader, StatusBadge, SectionTitle, Modal, Drawer, DetailDrawer, FormDrawer, FormPopover, confirmAsk } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow, SelectAvatar, SelectableCard } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { taka, fmtDate, fmtTime, digits as numText, daysUntil, isToday, cx, localDay } from '../../lib/format';
import RowActions from '../../ui/RowActions';
import { openQuick } from './QuickSheet';
import { allOf } from '../../lib/outlets';
import { QuickAddCustomerForm } from './P1_CustomerPicker';
import { loyaltyOf } from '../../mock/slices/workforce';
import { liveDuePending } from '../../mock/slices/pharmacyAuto';
import { askConfirm } from './Attendance';
import useCan from '../../lib/useCan';
import BulkBar from '../../ui/BulkBar';
import KhataScanSheet from './auto/KhataScanSheet';
import DueAutoBar from './auto/DueAuto';
import ComingLessList from './auto/ComingLessList';
import { comingLess } from './auto/comingLess';
import TotalsBar from '../../ui/TotalsBar';
import CustomerPeek, { useSellTo } from './CustomerPeek';

const digits = (s) => (s || '').replace(/\D/g, '');
/** POS refill: reminder goes 2 days before the medicine runs out. */
const daysFromRemind = (r) => {
    const d = new Date(r.remindOn);
    d.setDate(d.getDate() + 2);
    return d.toISOString();
};
const KIND_LABEL = { due: 'বাকি', refill: 'রিফিল', receipt: 'রসিদ', owner_summary: 'মালিকের সারাংশ', winback: 'আবার আসুন', quote: 'কোটেশন', birthday: 'শুভেচ্ছা', group: 'গ্রুপ', redirect: 'অন্য দোকানের ঠিকানা' };
const KIND_LABEL_EN = { due: 'Due', refill: 'Refill', receipt: 'Receipt', owner_summary: 'Owner summary', winback: 'Come back', quote: 'Quote', birthday: 'Greetings', group: 'Group', redirect: 'Other shop address' };

/** SMS preview + edit → send (logged in sales_smsLog). FormPopover anchored to its SMS button (1 field). */
function SmsPopover({ trigger, to, phone, kind, initial, onSent }) {
    const { sales_sendSms, L } = useStore();
    const [text, setText] = useState(initial);
    return (
        <FormPopover
            title={L('SMS প্রিভিউ', 'SMS preview')}
            width={320}
            trigger={trigger}
            onOpenChange={(o) => o && setText(initial)}
            saveText={L('পাঠান', 'Send')}
            saveDisabled={!text.trim() || digits(phone).length < 11}
            onSave={() => {
                sales_sendSms({ to, phone, kind, text });
                onSent?.();
            }}
        >
            <div className="space-y-2 text-sm">
                <div className="text-muted">
                    {to} · {phone ? numText(phone) : L('ফোন নেই', 'no phone')}
                </div>
                <textarea autoFocus aria-label={L('SMS লেখা', 'SMS text')} className="min-h-32 w-full rounded-xl border border-line bg-white p-3 text-[15px] outline-none focus:border-brand-500" value={text} onChange={(e) => setText(e.target.value)} />
                <div className="text-xs text-muted">
                    {numText(text.length)} {L('অক্ষর', 'chars')} · {numText(Math.max(1, Math.ceil(text.length / 70)))} SMS ({L('বাংলা ৭০ অক্ষরে ১টি', 'Bangla: 70 chars each')})
                </div>
            </div>
        </FormPopover>
    );
}

/**
 * Remove customers from the list (never a hard delete — bills, khata and history stay; "ধরন: লিস্ট থেকে সরানো" brings
 * them back). Anyone with a due is skipped and named before asking (core bulk pattern). Returns true when done.
 */
/** Edit opens for anyone who may change at least one part of a customer (the form shows only those parts). */
// a due unpaid for 30+ days (since = oldest open bill) — the ones to phone first
const isOldDue = (c) => c.due > 0.009 && !!c.since && -daysUntil(c.since) >= 30;
const canEditCustomer = (can) => ['pharmacy-customers-edit', 'pharmacy-customers-credit', 'pharmacy-customers-opening-due'].some(can);

export function useRemoveCustomers() {
    const { fix_archive, notify, L } = useStore();
    return async (rows, restore = false) => {
        const skip = restore ? [] : rows.filter((x) => x.due > 0.009);
        const go = rows.filter((x) => !skip.includes(x));
        if (!go.length) {
            notify(rows.length === 1 ? L(`বাকি ${taka(rows[0].due)} আছে — বাকি শোধ হলে ডিলিট করা যাবে`, `Due ${taka(rows[0].due)} is open — can delete once the due is paid`) : L('সবার বাকি আছে — বাকি শোধ হলে ডিলিট করা যাবে', 'All have dues — can delete once the dues are paid'), 'error');
            return false;
        }
        const one = go.length === 1 ? go[0].name : L(`${numText(go.length)} জন কাস্টমার`, `${numText(go.length)} customers`);
        if (!restore) {
            const ok = await confirmAsk({
                title: L(`${one}-কে ডিলিট করবেন?`, `Delete ${one}?`),
                body: L(`কাস্টমার লিস্ট আর বিক্রির কাস্টমার বাছাইয়ে আর আসবে না। আগের বিল ও খাতা থাকবে — "ধরন: লিস্ট থেকে সরানো" থেকে ফিরিয়ে আনা যাবে।${skip.length ? ` বাকি আছে বলে বাদ যাবে: ${skip.map((x) => x.name).join(', ')}।` : ''}`, `They will no longer show in the customer list or the sale customer picker. Old bills and the book stay — bring them back from "Type: removed from list".${skip.length ? ` Skipped because of due: ${skip.map((x) => x.name).join(', ')}.` : ''}`),
                confirmText: L('ডিলিট', 'Delete'),
                tone: 'danger',
            });
            if (!ok) return false;
        }
        fix_archive('customer', go.map((x) => x.id), !restore);
        return true;
    };
}

export default function Customers() {
    const { customers, patients, prescriptions, medicineById, sales_refills = [], sales_setRefillStatus, sales_sendSms, sales_sendBulkSms, sales_smsLog = [], sales_customerTerms = {}, L } = useStore();
    // customer list filters (core DataTableFilters — docs/cross/tables-filters.md)
    const CF0 = { search: '', due: '', kind: '' };
    const [cf, setCf] = useState(CF0);
    const q = cf.search;
    const [open, setOpen] = useState(null);
    const navigate = useNavigate();
    const [editing, setEditing] = useState(null); // customer id in the edit form
    const removeCustomers = useRemoveCustomers();
    // every button carries its permission key (core pattern — crm-leads: canCreate / canEdit / canDelete)
    const can = useCan();
    const canCreate = can('pharmacy-customers-create');
    const canEdit = canEditCustomer(can);
    const canDelete = can('pharmacy-customers-delete');
    const canCollect = can('pharmacy-dues-collect');
    // row: the one daily job as its own button (বাকি থাকলে "টাকা নিন", না থাকলে "বিক্রি") — owner 2026-11-27: daily work
    // without opening anything; ⋮ = the rest (call, WhatsApp, full page, edit, remove). A tap on the row = the quick drawer.
    const sellTo = useSellTo();
    const mainJob = (x) =>
        canCollect && x.due > 0.009
            ? { label: L('টাকা নিন', 'Take money'), icon: HandCoins, run: () => openQuick('collect', { customerId: x.id }) }
            : { label: L('বিক্রি', 'Sell'), icon: ShoppingCart, run: () => sellTo(x) };
    const custItems = (x) => [
        canCollect && x.due > 0.009 && { key: 'sell', icon: ShoppingCart, label: L('বিক্রি', 'Sell'), onSelect: () => sellTo(x) },
        digits(x.phone).length >= 11 && { key: 'call', icon: Phone, label: L('কল', 'Call'), onSelect: () => window.open(`tel:${x.phone}`) },
        digits(x.phone).length >= 11 && { key: 'wa', icon: MessageSquare, label: 'WhatsApp', onSelect: () => window.open(`https://wa.me/88${digits(x.phone)}`, '_blank', 'noreferrer') },
        { key: 'page', icon: ChevronRight, label: L('পুরো পাতা', 'Full page'), onSelect: () => navigate(`/pharmacy/customers/${x.id}`) },
        canEdit && { key: 'edit', icon: Pencil, label: L('এডিট', 'Edit'), onSelect: () => setEditing(x.id) },
        !canDelete ? false : x.archived
            ? { key: 'restore', icon: Undo2, label: L('আবার লিস্টে আনুন', 'Bring back to list'), onSelect: () => removeCustomers([x], true) }
            : { key: 'remove', icon: Trash2, label: L('ডিলিট', 'Delete'), danger: true, onSelect: () => removeCustomers([x]) },
    ];
    // ticks always on for whoever has a bulk action (core pattern) — the bar appears at the bottom once something is ticked
    const [sel, setSel] = useState({});
    const [params] = useSearchParams();
    const [view, setView] = useState(params.get('view') || 'due'); // ?view=less — opened from বিক্রির হিসাব / the bell
    const [adding, setAdding] = useState(false);
    const [khata, setKhata] = useState(false);
    const [bulk, setBulk] = useState(null); // { tpl, skip: {id:true} }

    const list = customers
        .filter((c) => c.id !== 0)
        .filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase()))
        .filter((c) => (cf.due === 'due' ? c.due > 0 : cf.due === 'over' ? c.limit && c.due > c.limit : cf.due === 'old' ? isOldDue(c) : cf.due === 'none' ? !c.due : true))
        .filter((c) => (cf.kind === 'archived' ? c.archived : !c.archived)) // "লিস্ট থেকে সরানো" only on their own filter
        .filter((c) => (cf.kind === 'patient' ? linked(c) : cf.kind === 'discount' ? sales_customerTerms[c.id]?.discountPct > 0 : cf.kind === 'advance' ? c.advance > 0 : true));
    const tbl = useLocalTable(list, { perPage: 25, resetOn: [cf] });
    const pageIds = tbl.data.map((x) => x.id);
    const selected = list.filter((x) => sel[x.id]);
    const selection = canDelete
        ? {
              isSelected: (id) => !!sel[id],
              toggleOne: (id, on) => setSel((p) => ({ ...p, [id]: on })),
              togglePage: (on) => setSel((p) => ({ ...p, ...Object.fromEntries(pageIds.map((id) => [id, on])) })),
              isPageSelected: pageIds.length > 0 && pageIds.every((id) => sel[id]),
              isPagePartiallySelected: pageIds.some((id) => sel[id]) && !pageIds.every((id) => sel[id]),
              entityName: L('কাস্টমার', 'customer'),
              anySelected: selected.length > 0,
          }
        : null;
    const rowTap = (id) => setOpen(id);
    useEffect(() => setSel({}), [cf]); // a new filter = a new list → old ticks go
    const totalDue = customers.reduce((a, x) => a + x.due, 0);
    const st = useStore();
    const shop = shopIdOf(st);
    // ONE refill list for everyone (owner 2026-11-18: app or no app; app Rx, paper or spoken) — only those who said
    // "হ্যাঁ, জানাবেন"; ending in ≤3 days or already out. Buying elsewhere / "এখনো আছে" / "আর জানাব না" takes a row off.
    const patientOf = (x) => (x.src === 'counter' ? null : patients.find((p) => p.id === x.patientId));
    const ownRows = courseRows(st, { pharmacyId: shop, refillFor: shop });
    // + patients who chose this pharmacy in the app — 7 days ahead, so the medicine is here before their order comes
    const refillList = [...refillDue([...ownRows, ...counterRows(st)]), ...planSoon(ownRows)].sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
    // refills: tick many → "জানান" for all (only those not told yet and reachable)
    const [rPick, setRPick] = useState({});
    const refillPickable = refillList.filter((x) => !x.told && refillMsg(st, x, patientOf(x)).canTell);
    const rPicked = refillPickable.filter((x) => rPick[x.key]);
    // আসা কমেছে leaves out anyone the refill list already reminds (one person, one list — inside comingLess)
    const lessCount = useMemo(() => comingLess(st).length, [st]);
    function linked(c) {
        return patients.some((p) => digits(p.phone) && digits(p.phone) === digits(c.phone));
    }
    const dueList = customers.filter((c) => c.due > 0 && digits(c.phone).length >= 11);
    const dueCount = customers.filter((x) => x.due > 0).length;
    const oldDue = customers.filter(isOldDue);
    const overCount = customers.filter((x) => x.limit && x.due > x.limit).length;

    return (
        <div>
            <PageHeader
                title={L('কাস্টমার ও রোগী', 'Customers & Patients')}
                en="Customers"
                subtitle={L('বাকির খাতা, রোগীর প্রোফাইল, রিফিল মনে করানো', 'Due book, patient profile, refill reminders')}
                // the two rare jobs go in one "কাজ ▾" menu (the weekly due SMS already goes by itself — DueAutoBar)
                actions={
                    <PageActions
                        inline={2}
                        items={[
                            // the khata photo writes old dues → same key as typing an old due
                            { label: L('খাতার ছবি থেকে বাকি', 'Dues from khata photo'), icon: Camera, onClick: () => setKhata(true), show: can('pharmacy-customers-opening-due') },
                            { label: L('সব বাকিদারকে এখনই SMS', 'SMS all due now'), icon: MessageSquare, onClick: () => setBulk({ tpl: SMS_TEMPLATES.due, skip: {} }), show: dueList.length > 0 },
                        ]}
                    />
                }
                primary={canCreate ? { label: L('নতুন কাস্টমার', 'New customer'), icon: UserPlus, onClick: () => setAdding(true) } : undefined}
            />
            <DueAutoBar compact />
            <KhataScanSheet open={khata} onClose={() => setKhata(false)} />
            {/* two numbers that ask for action; a tap filters the list (refill count already sits on its tab) */}
            {/* only numbers that ask for a job (refill / coming-less counts already sit on their tabs) */}
            <TotalsBar
                data-tour="cust-totals"
                className="sm:max-w-3xl"
                items={[
                    { key: 'due', label: L('মোট বাকি', 'Total due'), value: taka(totalDue), tone: totalDue ? 'amber' : 'default', sub: dueCount ? L(`${numText(dueCount)} জনের কাছে`, `${dueCount} people`) : L('কারো কাছে বাকি নেই', 'Nobody owes') }, // "সবাইকে SMS" is the header button — one door
                    { key: 'old', label: L('৩০ দিনের বেশি পুরোনো', 'Older than 30 days'), value: numText(oldDue.length), tone: oldDue.length ? 'red' : 'default', sub: oldDue.length ? L(`${taka(oldDue.reduce((a, x) => a + x.due, 0))} — আগে এদের ফোন করুন`, 'Call these first') : L('পুরোনো বাকি নেই', 'No old dues') },
                    { key: 'over', label: L('সীমা পার হয়েছে', 'Over limit'), value: numText(overCount), tone: overCount ? 'red' : 'default', sub: overCount ? L('আর বাকি দেবেন না', 'Stop giving credit') : L('সবাই সীমার মধ্যে', 'All within limit') },
                ].map((s) => ({ ...s, active: view === 'due' && cf.due === s.key, onClick: () => (setView('due'), setCf({ ...CF0, due: cf.due === s.key ? '' : s.key })) }))}
            />

            <ChipTabs
                aria-label={L('কাস্টমারের অংশ', 'Customer sections')}
                items={[
                    { value: 'due', label: L('কাস্টমার', 'Customers') },
                    { value: 'refill', label: L('রিফিল আসছে', 'Refills due'), count: numText(refillList.length) },
                    { value: 'less', label: L('আসা কমেছে', 'Coming less'), count: lessCount ? numText(lessCount) : undefined },
                    { value: 'loyalty', label: L('পয়েন্ট ও গ্রুপ', 'Loyalty & groups') },
                    { value: 'sms', label: L('পাঠানো SMS', 'SMS log'), count: numText(sales_smsLog.length) },
                ]}
                value={view}
                onChange={setView}
            />

            {view === 'less' && <ComingLessList />}

            {view === 'refill' && (
                <div className="space-y-3">
                    <p className="text-xs text-muted">{L('যাঁরা বিক্রির সময় "হ্যাঁ, জানাবেন" বলেছেন — অ্যাপ থাকুক বা না থাকুক, এক লিস্টে। "জানান" নিজে বোঝে: অ্যাপে থাকলে অ্যাপে (ফ্রি), না থাকলে SMS।', 'Everyone who said "Yes, remind me" at sale — with or without the app, in one list. "Remind" picks the way: in the app if they have it (free), otherwise SMS.')}</p>
                    {!refillList.length ? (
                        <EmptyState icon={CalendarClock} title={L('এখন কারো ওষুধ শেষ হচ্ছে না', 'No refills due now')} text={L('বিক্রির পর "শেষ হওয়ার আগে জানাব?"-তে হ্যাঁ বললে, শেষ হওয়ার ৩ দিন আগে এখানে আসবে।', 'Say yes after a sale; it shows 3 days before it runs out.')} />
                    ) : (
                        <div className="grid gap-2 md:grid-cols-2">
                            {refillList.map((x) => {
                                const row = <RefillRow r={x} patient={patientOf(x)} />;
                                // not told yet + reachable → can be ticked (morning: tell everyone at once)
                                return refillPickable.includes(x) ? (
                                    <SelectableCard key={x.key} selected={!!rPick[x.key]} selecting={rPicked.length > 0} onToggle={() => setRPick((p) => ({ ...p, [x.key]: !p[x.key] }))}>
                                        {row}
                                    </SelectableCard>
                                ) : (
                                    <div key={x.key}>{row}</div>
                                );
                            })}
                        </div>
                    )}
                    <BulkBar
                        entityName={L('জন', 'people')}
                        selectedIds={rPicked.map((x) => x.key)}
                        total={refillPickable.length}
                        onSelectAll={() => setRPick(Object.fromEntries(refillPickable.map((x) => [x.key, true])))}
                        onClear={() => setRPick({})}
                        actions={[
                            {
                                key: 'tell',
                                // the button says what it costs: app = free, the rest = SMS
                                label: (() => {
                                    const sms = rPicked.filter((x) => !refillMsg(st, x, patientOf(x)).app).length;
                                    return sms ? L(`জানান (${numText(sms)}টা SMS)`, `Remind (${numText(sms)} SMS)`) : L('জানান (ফ্রি)', 'Remind (free)');
                                })(),
                                short: L('জানান', 'Remind'),
                                icon: BellRing,
                                handler: () => {
                                    const res = tellRefills(st, rPicked.map((x) => ({ r: x, patient: patientOf(x) })));
                                    st.notify([res.app && L(`${numText(res.app)} জনকে অ্যাপে (ফ্রি)`, `${numText(res.app)} in the app (free)`), res.sms && L(`${numText(res.sms)} জনকে SMS`, `${numText(res.sms)} by SMS`)].filter(Boolean).join(' · ') + L(' — জানানো হলো', ' — reminded'));
                                    return true;
                                },
                            },
                        ]}
                    />
                </div>
            )}

            {view === 'loyalty' && <LoyaltyTab onOpen={setOpen} />}

            {view === 'sms' && (
                <div className="space-y-2">
                    {!sales_smsLog.length && <EmptyState icon={History} title={L('কোনো SMS পাঠানো হয়নি', 'No SMS yet')} text={L('বাকি বা রিফিলের SMS পাঠালে তার হিসাব এখানে থাকবে।', 'Due and refill SMS you send are listed here.')} />}
                    {sales_smsLog.map((m) => (
                        <Card key={m.id} className="p-3.5 text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge tone={m.kind === 'due' ? 'amber' : m.kind === 'refill' ? 'brand' : m.kind === 'quote' ? 'blue' : 'slate'}>{L(KIND_LABEL[m.kind], KIND_LABEL_EN[m.kind]) || m.kind}</Badge>
                                <span className="font-medium">{m.to}</span>
                                <span className="text-xs text-muted">{m.phone && numText(m.phone)}</span>
                                <span className="ml-auto text-xs text-muted">{isToday(m.at) ? L(`আজ ${fmtTime(m.at)}`, `Today ${fmtTime(m.at)}`) : fmtDate(m.at)}</span>
                            </div>
                            <p className="mt-1.5 text-[13px] text-slate-700">{m.text}</p>
                        </Card>
                    ))}
                </div>
            )}

            {view === 'due' && (
                <>
                    <DataTableFilters
                        variant="dropdown"
                        title={L('কাস্টমার', 'Customers')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={cf}
                        setFilters={setCf}
                        onReset={() => setCf(CF0)}
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('নাম বা মোবাইল', 'Name or phone') },
                            { name: 'due', type: 'select', showInToolbar: true, label: L('বাকি', 'Due'), placeholder: L('সবাই', 'Everyone'), options: [{ value: 'due', label: L('বাকি আছে', 'Has due') }, { value: 'old', label: L('৩০ দিনের বেশি পুরোনো', 'Older than 30 days') }, { value: 'over', label: L('সীমা পার', 'Over limit') }, { value: 'none', label: L('বাকি নেই', 'No due') }] },
                            { name: 'kind', type: 'select', label: L('ধরন', 'Type'), placeholder: L('সব ধরন', 'All'), options: [{ value: 'patient', label: L('রোগী প্রোফাইল আছে', 'Has patient profile') }, { value: 'discount', label: L('নিজের ছাড় আছে', 'Own discount') }, { value: 'advance', label: L('অগ্রিম আছে', 'Advance') }, ...(customers.some((x) => x.archived) ? [{ value: 'archived', label: L('লিস্ট থেকে সরানো', 'Removed from list') }] : [])] },
                        ]}
                    />
                    {/* phone: toolbarActions only shows on wide screens → its own button here */}
                    {!customers.some((c) => c.id !== 0) ? (
                        <EmptyState
                            icon={Users}
                            title={L('এখনো কোনো কাস্টমার নেই', 'No customers yet')}
                            text={L('বাকিতে বিক্রি বা রিফিল মনে করাতে কাস্টমারের নাম ও মোবাইল রাখুন।', 'Save name and phone to sell on credit or send refill reminders.')}
                            actionLabel={canCreate ? L('নতুন কাস্টমার', 'New customer') : undefined}
                            onAction={canCreate ? () => setAdding(true) : undefined}
                        />
                    ) : (
                        <div data-tour="customer-list">
                            <DataTable
                                columns={[
                                    { label: L('কাস্টমার', 'Customer'), width: '240px' },
                                    { label: L('মোবাইল', 'Phone'), width: '140px' },
                                    { label: L('যা আছে', 'Tags'), width: '200px' },
                                    { label: L('বাকি', 'Due'), width: '120px', className: 'text-right' },
                                    { label: L('কত দিন', 'Since'), width: '100px', className: 'text-right' },
                                    { label: L('কাজ', 'Actions'), width: '130px', className: 'text-right' },
                                ]}
                                data={tbl.data}
                                rowKey={(x) => x.id}
                                selection={selection}
                                notFoundMessage={L('এই খোঁজে কেউ নেই — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।', 'No match')}
                                renderRow={(x) => {
                                    const age = x.since ? -daysUntil(x.since) : 0;
                                    return (
                                        <DataTableRow key={x.id} className="cursor-pointer" onClick={() => rowTap(x.id)}>
                                            <DataTableCell>
                                                <span className="flex items-center gap-2">
                                                    <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-50 text-sm font-semibold text-brand-800">{x.photo ? <img src={x.photo} alt="" className="h-full w-full object-cover" /> : x.name[0]}</span>
                                                    <span className="truncate font-medium">{x.name}</span>
                                                </span>
                                            </DataTableCell>
                                            <DataTableCell className="tabular-nums text-muted">{numText(x.phone)}</DataTableCell>
                                            <DataTableCell>
                                                {/* row = who + money; ছাড় and পয়েন্ট live in the drawer (progressive-detail.md) */}
                                                <span className="flex flex-wrap gap-1">
                                                    {linked(x) && <Badge tone="brand"><HeartPulse className="h-3 w-3" /> {L('রোগী', 'Patient')}</Badge>}
                                                    {x.advance > 0 && <Badge tone="green">{L('অগ্রিম', 'Advance')} {taka(x.advance)}</Badge>}
                                                </span>
                                            </DataTableCell>
                                            <DataTableCell className={cx('text-right font-semibold tabular-nums', x.due ? 'text-amber-700' : 'text-slate-400')}>
                                                {taka(x.due)}
                                                {x.limit && x.due > x.limit ? <Badge tone="red" className="ml-1">{L('সীমা পার', 'Over limit')}</Badge> : null}
                                            </DataTableCell>
                                            <DataTableCell className="text-right text-muted">{x.due > 0 ? (age > 0 ? L(`${numText(age)} দিন`, `${numText(age)} days`) : L('আজ', 'Today')) : ''}</DataTableCell>
                                            <DataTableCell>
                                                <RowActions onView={() => mainJob(x).run()} viewLabel={mainJob(x).label} viewIcon={mainJob(x).icon} items={custItems(x)} />
                                            </DataTableCell>
                                        </DataTableRow>
                                    );
                                }}
                                mobileCard={(x, _i, sel) => {
                                    const age = x.since ? -daysUntil(x.since) : 0;
                                    return (
                    <button className="w-full min-w-0 text-left" onClick={() => rowTap(x.id)}>
                        <Card className="lift flex items-center gap-3 p-3.5">
                            {/* tap the picture = tick (or press and hold the card) — WhatsApp-style, no checkbox column on phones */}
                            <SelectAvatar sel={sel} className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-50 font-semibold text-brand-800">
                                {x.photo ? <img src={x.photo} alt="" className="h-full w-full object-cover" /> : x.name[0]}
                            </SelectAvatar>
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{x.name}</div>
                                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
                                    {numText(x.phone)} {linked(x) && <Badge tone="brand"><HeartPulse className="h-3 w-3" /> {L('রোগী', 'Patient')}</Badge>}
                                </div>
                            </div>
                            <div className="text-right">
                                <div className={`font-semibold tabular-nums ${x.due ? 'text-amber-700' : 'text-slate-400'}`}>{taka(x.due)}</div>
                                {x.due > 0 && (
                                    <div className="text-[11px]">
                                        {x.limit && x.due > x.limit ? <Badge tone="red">{L('সীমা পার', 'Over limit')}</Badge> : <span className="text-muted">{age > 0 ? L(`${numText(age)} দিন`, `${numText(age)} days`) : L('আজ', 'Today')}</span>}
                                    </div>
                                )}
                                {x.advance > 0 && <Badge tone="green">{L('অগ্রিম', 'Advance')} {taka(x.advance)}</Badge>}
                            </div>
                        </Card>
                    </button>
                                    );
                                }}
                                footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                            />
                        </div>
                    )}

                    <BulkBar
                        entityName={L('জন', 'people')}
                        selectedIds={selected.map((x) => x.id)}
                        total={list.length}
                        onSelectAll={() => setSel(Object.fromEntries(list.map((x) => [x.id, true])))}
                        onClear={() => setSel({})}
                        actions={[
                            cf.kind === 'archived'
                                ? { key: 'restore', label: L('আবার লিস্টে আনুন', 'Bring back to list'), icon: Undo2, permission: 'pharmacy-customers-delete', handler: () => removeCustomers(selected, true) }
                                : { key: 'delete', label: L('ডিলিট', 'Delete'), icon: Trash2, variant: 'danger', permission: 'pharmacy-customers-delete', handler: () => removeCustomers(selected) },
                        ]}
                    />
                </>
            )}

            {open != null && <CustomerPeek id={open} onClose={() => setOpen(null)} />}

            {/* Drawer: short add form (the form brings its own বাতিল / সেভ buttons). */}
            <Drawer open={adding} onClose={() => setAdding(false)} title={L('নতুন কাস্টমার', 'New customer')}>
                {adding && (
                    <QuickAddCustomerForm
                        submitLabel={L('সেভ করুন', 'Save')}
                        onCancel={() => setAdding(false)}
                        onSaved={(id) => {
                            setAdding(false);
                            setView('due');
                            setOpen(id);
                        }}
                    />
                )}
            </Drawer>

            {/* same form, filled in — name, phone, photo, address, আগের বাকি, limit, discount */}
            <Drawer open={editing != null} onClose={() => setEditing(null)} title={L('কাস্টমার এডিট', 'Edit customer')}>
                {editing != null && customers.find((x) => x.id === editing) && (
                    <QuickAddCustomerForm key={editing} customer={customers.find((x) => x.id === editing)} onCancel={() => setEditing(null)} onSaved={() => setEditing(null)} />
                )}
            </Drawer>

            {/* Modal: review recipients + template before a bulk send (must finish or close). */}
            <Modal
                open={!!bulk}
                onClose={() => setBulk(null)}
                title={L('সব বাকিদারকে SMS', 'SMS all due customers')}
                subtitle={bulk ? L(`${numText(dueList.filter((c) => !bulk.skip[c.id]).length)} জন বাছাই করা`, `${dueList.filter((c) => !bulk.skip[c.id]).length} selected`) : ''}
                wide
                dirty={!!bulk && bulk.tpl !== SMS_TEMPLATES.due}
                footer={
                    bulk && (
                        <Button
                            size="lg"
                            className="w-full"
                            disabled={!dueList.some((c) => !bulk.skip[c.id]) || !bulk.tpl.trim()}
                            onClick={() => {
                                sales_sendBulkSms(dueList.filter((c) => !bulk.skip[c.id]).map((c) => ({ to: c.name, phone: c.phone, kind: 'due', text: fillTemplate(bulk.tpl, { name: c.name, due: taka(c.due) }) })));
                                setBulk(null);
                            }}
                        >
                            <Send className="h-4 w-4" /> {numText(dueList.filter((c) => !bulk.skip[c.id]).length)} {L('জনকে পাঠান', 'recipients — send')}
                        </Button>
                    )
                }
            >
                {bulk && (
                    <div className="space-y-3 text-sm">
                        <Field label={L('টেমপ্লেট — {name} ও {due} নিজে বসবে', 'Template — {name} and {due} are filled in')}>
                            <textarea className="min-h-24 w-full rounded-xl border border-line bg-white p-3 outline-none focus:border-brand-500" value={bulk.tpl} onChange={(e) => setBulk({ ...bulk, tpl: e.target.value })} />
                        </Field>
                        {dueList[0] && (
                            <div className="rounded-xl bg-slate-50 p-3 text-[13px]">
                                <div className="mb-1 text-xs text-muted">{L('প্রিভিউ', 'Preview')} — {dueList[0].name}</div>
                                {fillTemplate(bulk.tpl, { name: dueList[0].name, due: taka(dueList[0].due) })}
                            </div>
                        )}
                        <div className="divide-y divide-line rounded-xl border border-line">
                            {dueList.map((c) => (
                                <CheckRow
                                    key={c.id}
                                    className="rounded-none"
                                    checked={!bulk.skip[c.id]}
                                    onChange={(on) => setBulk({ ...bulk, skip: { ...bulk.skip, [c.id]: !on } })}
                                    label={c.name}
                                    hint={numText(c.phone)}
                                    right={<span className={cx('w-20 text-right tabular-nums', c.limit && c.due > c.limit ? 'text-rose-600' : 'text-amber-700')}>{taka(c.due)}</span>}
                                />
                            ))}
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}

/** One refill row — app-Rx and counter (paper / spoken / no app) look and work the same. */
/** Who / how a refill reminder goes — one row's "জানান" and the many-at-once bar use the same thing. */
function refillMsg(st, r, patient) {
    const counter = r.src === 'counter';
    const who = counter ? r.who : patient?.name;
    const app = counter ? shopAppByPhone(st, r.phone) : appHolderOf(st, r.patientId); // on the app → free notice; else SMS
    const phone = digits(app?.phone || patient?.phone || r.phone);
    const text = `${who}-এর ${r.med?.brand} ${r.daysLeft < 0 ? 'শেষ হয়ে গেছে' : 'শেষ হওয়ার পথে'} — ${shopOf(st).name} থেকে আবার নিতে পারেন। বাসায় পৌঁছে দেওয়া যাবে।`;
    return { counter, who, app, phone, text, canTell: !!(app || phone) };
}

/** Send refill reminders for rows [{ r, patient }] — app users free in the app, the rest by SMS. Returns how many. */
function tellRefills(st, rows) {
    const go = rows.map((x) => ({ ...x, m: refillMsg(st, x.r, x.patient) })).filter((x) => x.m.canTell);
    go.filter((x) => !x.m.app).forEach((x) => st.sales_sendSms({ to: x.m.who, phone: x.m.phone, kind: 'refill', text: x.m.text, ref: x.r.key }, { silent: true }));
    if (go.length) st.sales_refillNotified(go.map((x) => ({ key: x.r.key, refillId: x.r.refillWith?.id, to: x.m.app?.name || x.m.who, via: x.m.app ? 'app' : 'sms', text: x.m.text })));
    return { app: go.filter((x) => x.m.app).length, sms: go.filter((x) => !x.m.app).length, first: go[0] };
}

function RefillRow({ r, patient }) {
    const st = useStore();
    const { sendToPos, pk_packets = [], sales_setRefillStatus, notify, L } = st;
    const sent = r.told;
    const nav = useNavigate();
    const { counter, who, app, phone, text } = refillMsg(st, r, patient);
    const hasPacket = pk_packets.some((p) => p.status === 'active' && (counter ? digits(p.phone) === phone : p.patientId === r.patientId) && (p.lines || []).some((l) => l.medicineId === r.item.medicineId));
    const sellNow = () => {
        if (counter) {
            const unit = r.med?.pack?.find((p) => p.base === 1)?.unit || r.med?.pack?.[r.med.pack.length - 1]?.unit;
            sendToPos([{ medicineId: r.item.medicineId, unit, qty: Math.max(1, Math.round(r.boughtDays * r.perDayBase)) }], { customerName: who });
        } else {
            const left = Math.max(1, Math.ceil((r.leftToBuyDays || (r.long ? 30 : r.prescribedDays)) * r.perDayBase / r.per)); // what is left on the Rx first; a long treatment then a month
            sendToPos([{ medicineId: r.item.medicineId, unit: r.item.unit, qty: left }], { rxId: r.rx.id, customerName: who });
        }
        nav('/pharmacy/pos');
    };
    const tell = () => {
        tellRefills(st, [{ r, patient }]);
        notify(app ? L(`${app.name}-এর অ্যাপে জানানো হলো — ফ্রি`, `Reminded ${app.name} in the app — free`) : L(`${who}-কে SMS গেছে`, `SMS sent to ${who}`));
    };
    const stop = () => sales_setRefillStatus(r.refillWith.id, 'off');
    const since = r.refillWith?.at;
    return (
        <Card className="p-3.5">
            <div className="flex items-start gap-3">
                <div className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', r.state === 'out' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700')}>
                    <Pill className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-medium">{r.med?.brand} · {who}</span>
                        {app && <Badge tone="green">{L('অ্যাপে আছেন', 'On the app')}</Badge>}
                    </div>
                    <div className="text-xs text-muted">
                        {courseLine(r, numText)} · {counter ? L('কাগজ / মুখে বলা', 'Paper / told at counter') : L(`প্রেসক্রিপশন ${r.rx.code}`, `Prescription ${r.rx.code}`)}
                    </div>
                    {r.refillWith?.via === 'plan' ? (
                        <div className="text-xs text-emerald-700">{L('অ্যাপে আপনাকে বেছে রেখেছেন', 'Chose you in the app')} — {r.refillWith.auto ? L('অর্ডার নিজে থেকে আসবে', 'the order will come by itself') : L('শেষের আগে অ্যাপ জিজ্ঞেস করবে, এক চাপে অর্ডার', 'the app will ask before it runs out')} · {L('মাল তৈরি রাখুন', 'keep it ready')}</div>
                    ) : (
                        <div className="text-xs text-emerald-700">{L('রাজি', 'Agreed')} — {r.refillWith?.by === 'patient' ? L('অ্যাপে বেছেছেন', 'Chose in the app') : L('কাউন্টারে বলেছেন', 'Said at the counter')}{since ? ` (${fmtDate(since)})` : ''}</div>
                    )}
                </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {phone && (
                    <a href={`tel:${phone}`} aria-label={L('ফোন', 'Phone')} title={L('ফোন', 'Phone')} className="grid h-10 w-10 place-items-center rounded-xl ring-1 ring-line hover:bg-slate-50">
                        <Phone className="h-4 w-4" />
                    </a>
                )}
                {phone && (
                    <a href={`https://wa.me/88${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" aria-label="WhatsApp" title="WhatsApp" className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200">
                        <MessageSquare className="h-4 w-4" />
                    </a>
                )}
                {/* chose this pharmacy in the app → the app asks / orders by itself; the shop sends nothing */}
                {(app || phone) && r.refillWith?.via !== 'plan' && (
                    <Button size="sm" variant={sent ? 'ghost' : 'soft'} onClick={tell}>
                        <BellRing className="h-4 w-4" /> {sent ? L('জানানো হয়েছে', 'Reminded') : app ? L('জানান', 'Remind') : L('জানান (SMS)', 'Remind (SMS)')}
                    </Button>
                )}
                <Button size="sm" variant="outline" onClick={sellNow}>
                    {L('বিক্রি / পৌঁছে দিন', 'Sell / deliver')}
                </Button>
                {hasPacket && <Badge tone="green">{L('মাসিক প্যাকেট চালু', 'Monthly packet on')}</Badge>}
                {r.refillWith?.id && <LinkButton className="ml-auto text-xs text-muted" onClick={stop}>
                    {L('আর জানাব না', 'Stop reminding')}
                </LinkButton>}
            </div>
        </Card>
    );
}

/**
 * The last few collections from this customer, each with "ভুল — বাতিল" (typed 5000 for 500): a reason, then a
 * reversing row — the due comes back, the account goes down, nothing is deleted (mock/slices/corrections.js).
 */
// বাকির খাতা (owner 2026-11-25 "next ki korbe" → baki khata walk): the due as the paper khata reads — every bill that
// left money unpaid (+), every জমা and ফেরত (−), newest on top, with what was left after each line. Money that came from
// the old paper khata / opening due shows as one "আগের বাকি" line so the lines always add up to the due.
// A জমা typed wrong is voided here (reason required, the line stays struck through).
export function PastCollections({ c }) {
    const st = useStore();
    const { dueCollections = [], sales_returns = [], fix_voidCollection, L } = st;
    const [reason, setReason] = useState('');
    const [all, setAll] = useState(false);
    const rows = [];
    for (const sale of allOf(st, 'sales').filter((x) => x.customerId === c.id && !x.voided)) {
        const unpaid = Math.round(((Number(sale.total) || 0) - (Number(sale.paid) || 0)) * 100) / 100;
        if (unpaid > 0.009) rows.push({ id: `s-${sale.id}`, at: sale.at, amt: unpaid, text: L(`বিল ${sale.id} — মোট ${taka(sale.total)}, দিলেন ${taka(sale.paid || 0)}`, `Bill ${sale.id} — total ${taka(sale.total)}, paid ${taka(sale.paid || 0)}`) });
        for (const r of sales_returns.filter((x) => x.invoiceId === sale.id && x.dueCut > 0)) rows.push({ id: `r-${r.id}`, at: r.at, amt: -r.dueCut, text: L(`ফেরত — বিল ${sale.id}`, `Return — bill ${sale.id}`) });
    }
    for (const d of dueCollections.filter((x) => x.customerId === c.id && !x.reverses)) rows.push({ id: `c-${d.id}`, at: d.at, amt: d.voided ? 0 : -d.amount, show: d.amount, text: L(`জমা · ${d.method === 'Cash' ? 'ক্যাশ' : d.method}`, `Payment · ${d.method}`), col: d });
    rows.sort((a, b) => new Date(a.at) - new Date(b.at));
    const net = rows.reduce((a, r) => a + r.amt, 0);
    const opening = Math.round(((c.due || 0) - net) * 100) / 100;
    if (opening > 0.5) rows.unshift({ id: 'open', at: c.since || rows[0]?.at, amt: opening, text: L('আগের বাকি (খাতা থেকে)', 'Old due (from the book)') });
    let bal = 0;
    for (const r of rows) r.bal = bal = Math.max(0, Math.round((bal + r.amt) * 100) / 100);
    const list = rows.slice().reverse();
    const shown = all ? list : list.slice(0, 6);
    if (!rows.length) return null;
    return (
        <div>
            <div className="mb-1 flex items-baseline justify-between text-[13px] font-medium">
                <span>{L('বাকির খাতা', 'Due book')}</span>
                <span className="text-xs font-normal text-muted max-sm:hidden">{L('+ বাকি পড়ল · − জমা / ফেরত · ডানে তখন বাকি', '+ due added · − payment / return · right: due at that time')}</span>
            </div>
            <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                {shown.map((r) => {
                    const d = r.col;
                    return (
                        <li key={r.id} className="flex min-h-11 items-center gap-2 px-3 py-1.5">
                            <div className={cx('min-w-0 flex-1', d?.voided && 'text-muted line-through')}>
                                <div className="truncate">{r.text}</div>
                                <div className="text-xs text-muted no-underline">
                                    {/* "আগের বাকি" since = a calendar day ("2026-11-26", no time) — read as a time it showed "আজ সকাল ৬:০০" */}
                                    {r.at ? (isToday(r.at) ? (String(r.at).length === 10 ? L('আজ', 'Today') : L(`আজ ${fmtTime(r.at)}`, `Today ${fmtTime(r.at)}`)) : fmtDate(r.at)) : ''}
                                    {d?.voided && ` · ${L('বাতিল', 'Cancelled')} — ${d.voided.reason}`}
                                </div>
                            </div>
                            <div className="text-right">
                                <b className={cx('tabular-nums', d?.voided ? 'text-muted line-through' : r.amt > 0 ? 'text-amber-800' : 'text-emerald-700')}>
                                    {d ? '−' : r.amt > 0 ? '+' : '−'}
                                    {taka(Math.abs(d ? r.show : r.amt))}
                                </b>
                                <div className="text-[11px] tabular-nums text-muted">{L('বাকি', 'Due')} {taka(r.bal)}</div>
                            </div>
                            {d && !d.voided && (
                                <FormPopover
                                    title={L('এই জমা বাতিল করবেন?', 'Cancel this payment?')}
                                    placement="bottom-end"
                                    saveText={L('বাতিল করুন', 'Cancel it')}
                                    saveDisabled={!reason.trim()}
                                    onOpenChange={(o) => o && setReason('')}
                                    onSave={() => fix_voidCollection(d.id, reason.trim())}
                                    trigger={({ ref, props }) => (
                                        <button ref={ref} {...props} type="button" className="min-h-9 shrink-0 rounded-lg px-2 text-xs font-medium text-rose-700 hover:bg-rose-50">
                                            {L('ভুল?', 'Wrong?')}
                                        </button>
                                    )}
                                >
                                    <p className="mb-2 text-xs text-muted">{taka(d.amount)} {L('আবার বাকিতে ফিরবে, অ্যাকাউন্ট থেকে কমবে। লেখাটা মুছবে না — "বাতিল" থাকবে।', 'goes back to due and comes off the account. The line is not erased — it stays as "Cancelled".')}</p>
                                    <Field label={L('কারণ (লিখতেই হবে)', 'Reason (required)')}>
                                        <Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={L('যেমন: ৫০০-এর জায়গায় ৫০০০ লিখেছি', 'e.g. wrote 5000 instead of 500')} />
                                    </Field>
                                </FormPopover>
                            )}
                        </li>
                    );
                })}
            </ul>
            {list.length > 6 && (
                <button type="button" onClick={() => setAll(!all)} className="mt-1 min-h-10 w-full rounded-xl text-sm font-medium text-brand-700 hover:bg-brand-50">
                    {all ? L('কম দেখান', 'Show less') : L(`পুরো খাতা — আরও ${numText(list.length - 6)}টি লাইন`, `Full book — ${numText(list.length - 6)} more lines`)}
                </button>
            )}
        </div>
    );
}

/** রোগী — the family on this phone number, allergy / long-term illness, current medicines and refill (lib/medCourse). */
export function PatientPart({ c }) {
    const st0 = useStore();
    const { patients, L } = st0;
    const family = patients.filter((p) => digits(p.phone) && digits(p.phone) === digits(c.phone));
    const main = family.find((p) => !p.guardian) || family[0];
    const [pid, setPid] = useState(main?.id);
    const patient = patients.find((p) => p.id === pid) || main;
    if (!patient) return <EmptyState icon={HeartPulse} title={L('রোগীর প্রোফাইল নেই', 'No patient profile')} text={L('কেয়ার ডেস্ক বা প্রেসক্রিপশন থেকে তৈরি হবে।', 'It is made from the Care desk or a prescription.')} />;
    return (
        <div className="space-y-4">
            {family.length > 1 && (
                <div className="flex flex-wrap gap-2">
                    <Users className="h-4 w-4 self-center text-slate-400" />
                    {family.map((p) => (
                        <button key={p.id} aria-pressed={p.id === patient.id} onClick={() => setPid(p.id)} className={`h-11 rounded-full px-4 text-sm ring-1 ${p.id === patient.id ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50'}`}>
                            {p.name} {p.relation && `(${p.relation})`}
                        </button>
                    ))}
                </div>
            )}
            <Card className="p-3.5">
                <div className="font-semibold">{patient.name}</div>
                <div className="text-xs text-muted">
                    {numText(patient.age)} {L('বছর', 'yrs')} · {patient.sex === 'F' ? L('মহিলা', 'Female') : L('পুরুষ', 'Male')} · {patient.weight != null ? `${numText(patient.weight)} ${L('কেজি', 'kg')}` : '—'} {patient.memberCode && `· ${patient.memberCode}`}
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-rose-50 p-3">
                        <div className="flex items-center gap-1 text-xs font-medium text-rose-800"><AlertTriangle className="h-3.5 w-3.5" /> {L('অ্যালার্জি', 'Allergies')}</div>
                        <div className="mt-1 text-sm">{patient.allergies?.length ? patient.allergies.join(', ') : L('জানা নেই', 'Not known')}</div>
                    </div>
                    <div className="rounded-xl bg-sky-50 p-3">
                        <div className="flex items-center gap-1 text-xs font-medium text-sky-800"><HeartPulse className="h-3.5 w-3.5" /> {L('দীর্ঘমেয়াদি রোগ', 'Long-term illness')}</div>
                        <div className="mt-1 text-sm">{patient.chronic?.length ? patient.chronic.join(', ') : L('নেই', 'None')}</div>
                    </div>
                </div>
            </Card>
            <div>
                <SectionTitle>{L('চলমান ওষুধ ও রিফিল', 'Current medicines and refills')}</SectionTitle>
                {/* ওষুধের হিসাব (lib/medCourse.js): ডাক্তার কত দিনের দিয়েছেন · এখান থেকে কত দিনের কিনেছেন · কবে শেষ.
                    Only what this shop may see; no dose ticks (that is the patient's health data — doctor only). */}
                {(() => {
                    const rows = courseRows(st0, { patientId: patient.id, pharmacyId: shopIdOf(st0) });
                    if (!rows.length) return <EmptyState compact icon={Pill} tone="slate" title={L('চলমান ওষুধ নেই', 'No current medicines')} text={L('এখান থেকে প্রেসক্রিপশনের ওষুধ কিনলে, বা রোগী প্রেসক্রিপশন দিলে এখানে দেখাবে।', 'Shows here when prescription medicines are bought here, or the patient shares a prescription.')} />;
                    return (
                        <div className="rounded-xl border border-line px-3">
                            <MedCourseList rows={rows} showTaken={false} who={(r) => L(`· দেওয়া ${numText(r.prescribedDays)} দিনের · Rx ${r.rx.code}`, `· given for ${numText(r.prescribedDays)} days · Rx ${r.rx.code}`)} />
                        </div>
                    );
                })()}
                <LinkButton to="/pharmacy/prescriptions" arrow className="mt-2 -ml-2">
                    {L('পুরো প্রেসক্রিপশন খুলুন (রোগীর অনুমতিসহ)', 'Open full prescription (with patient permission)')}
                </LinkButton>
            </div>
        </div>
    );
}

/* ---------------- Loyalty, groups & occasions (Agent S) ----------------
 * Points are derived from sales (1 point per ৳100 by default) — POS reads nothing; a redemption gives a one-time
 * discount code the cashier applies as a normal discount. Data lives in the workforce slice (wf_*). */

function PointsBadge({ id }) {
    const st = useStore();
    if (!id) return null;
    const l = loyaltyOf(st, id);
    if (!l.balance) return null;
    return (
        <Badge tone={l.tier.tone}>
            <Star className="h-3 w-3" /> {numText(l.balance)} {st.L('পয়েন্ট', 'points')} {/* a bare number meant nothing to a shopkeeper (walk-through) */}
        </Badge>
    );
}

const tierBn = (l) => l.tier.bn;

/** On the customer sheet: points available + redeem → discount code, and groups. (Birthday removed 2026-11-23 — owner: nobody knows the date, SMS costs money.) */
export function PointsCard({ c }) {
    const st = useStore();
    const { L, wf_redeemPoints, wf_redemptions = [], wf_groups = [], wf_toggleMember } = st;
    const [redeem, setRedeem] = useState(null); // points
    const [code, setCode] = useState(null);
    if (!c.id) return null;
    const l = loyaltyOf(st, c.id);
    const options = [...new Set([l.cfg.minRedeem, Math.floor(l.balance / 2 / 10) * 10, l.balance])].filter((p) => p >= l.cfg.minRedeem && p <= l.balance).sort((a, b) => a - b);
    const issued = wf_redemptions.filter((r) => r.customerId === c.id && r.status === 'issued');
    return (
        <div className="space-y-3 rounded-2xl border border-line p-3">
            <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
                    <Gift className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">
                        {L(`${numText(l.balance)} পয়েন্ট আছে`, `${l.balance} points available`)} <span className="text-sm font-normal text-muted">= {taka(l.value)}</span>
                    </div>
                    <div className="text-xs text-muted">
                        {tierBn(l)} {L('সদস্য', 'member')} · {L('মোট অর্জিত', 'Lifetime')} {numText(l.lifetime)} · {L('ব্যবহৃত', 'Used')} {numText(l.redeemed)}
                    </div>
                </div>
                <Button variant="soft" disabled={!l.canRedeem} onClick={() => setRedeem(options[options.length - 1])}>
                    <Ticket className="h-4 w-4" /> {L('ছাড় নিন', 'Redeem')}
                </Button>
            </div>
            {!l.canRedeem && <p className="text-xs text-muted">{L(`${numText(l.cfg.minRedeem)} পয়েন্ট হলে ছাড় নেওয়া যাবে। প্রতি ${taka(l.cfg.perTaka)} কেনায় ${numText(l.cfg.points)} পয়েন্ট।`, `Redeem from ${l.cfg.minRedeem} points.`)}</p>}
            {redeem != null && (
                <div className="space-y-2 rounded-xl bg-amber-50 p-3">
                    <div className="text-sm font-medium text-amber-900">{L('কত পয়েন্ট ব্যবহার করবেন?', 'How many points?')}</div>
                    <div className="flex flex-wrap gap-2">
                        {options.map((p) => (
                            <button key={p} onClick={() => setRedeem(p)} className={cx('h-11 rounded-xl px-4 text-sm ring-1', redeem === p ? 'bg-ink text-white ring-ink' : 'bg-white ring-amber-200')}>
                                {numText(p)} = {taka(p * l.cfg.pointValue)}
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <Button variant="outline" onClick={() => setRedeem(null)}>
                            {L('বাতিল', 'Cancel')}
                        </Button>
                        <Button
                            onClick={() => {
                                const k = wf_redeemPoints(c.id, redeem);
                                if (k) setCode({ code: k, value: redeem * l.cfg.pointValue });
                                setRedeem(null);
                            }}
                        >
                            {L('কোড তৈরি করুন', 'Create code')}
                        </Button>
                    </div>
                </div>
            )}
            {code && (
                <div className="rounded-xl border-2 border-dashed border-emerald-400 bg-emerald-50 p-3 text-center">
                    <div className="text-xs text-emerald-800">{L('ক্যাশিয়ারকে এই কোড বলুন — বিক্রির সময় ছাড় হিসেবে দিন', 'Give this code to the cashier — apply as discount at POS')}</div>
                    <div className="mt-1 text-2xl font-bold tracking-widest text-emerald-900">{code.code}</div>
                    <div className="text-sm text-emerald-800">{taka(code.value)} {L('ছাড়', 'off')}</div>
                </div>
            )}
            {issued.length > 0 && !code && (
                <div className="text-xs text-muted">
                    {L('চালু কোড', 'Active codes')}: {issued.map((r) => `${r.code} (${taka(r.value)})`).join(', ')}
                </div>
            )}
            {wf_groups.length > 0 && (
                <div>
                    <div className="mb-1 text-[13px] font-medium">{L('গ্রুপ', 'Groups')}</div>
                    <div className="flex flex-wrap gap-1.5">
                        {wf_groups.map((g) => {
                            const on = g.members.includes(c.id);
                            return (
                                <button key={g.id} onClick={() => wf_toggleMember(g.id, c.id)} aria-pressed={on} className={cx('min-h-11 rounded-full px-4 text-sm ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                                    {on ? '✓ ' : '+ '}
                                    {g.name}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

function LoyaltyTab({ onOpen }) {
    const st = useStore();
    const { L, customers, wf_loyalty = {}, wf_groups = [], wf_redemptions = [], wf_setRedemption, stk_settings } = st;
    const [group, setGroup] = useState(null); // group object or {} for new
    const cancelCode = async (r) => {
        const ok = await askConfirm({
            title: L('কোড বাতিল করবেন?', 'Cancel code?'),
            text: L(`${r.code} আর চলবে না, ${numText(r.points)} পয়েন্ট কাস্টমারের কাছে ফেরত যাবে।`, `${r.code} stops working; points return to the customer.`),
            confirmLabel: L('হ্যাঁ, বাতিল', 'Yes, cancel'),
            tone: 'danger',
        });
        if (ok) wf_setRedemption(r.id, 'cancelled');
    };
    const shop = stk_settings?.profile?.name || 'Shifa Pharmacy'; // group SMS signature
    const real = customers.filter((c) => c.id !== 0);
    const members = real.map((c) => ({ c, l: loyaltyOf(st, c.id) })).sort((a, b) => b.l.balance - a.l.balance);
    const issued = wf_redemptions.filter((r) => r.status === 'issued');
    const cname = (id) => customers.find((c) => c.id === id)?.name || id;

    return (
        <div className="space-y-5">
            <Card className="flex flex-wrap items-center gap-3 p-3.5">
                <Star className="h-6 w-6 text-amber-500" />
                <div className="min-w-0 flex-1 text-sm">
                    <div className="font-medium">{L(`প্রতি ${taka(wf_loyalty.perTaka || 100)} কেনায় ${numText(wf_loyalty.points || 1)} পয়েন্ট · ১ পয়েন্ট = ${taka(wf_loyalty.pointValue || 1)}`, `${wf_loyalty.points || 1} pt per ৳${wf_loyalty.perTaka || 100}`)}</div>
                    <div className="text-xs text-muted">{L(`কমপক্ষে ${numText(wf_loyalty.minRedeem || 100)} পয়েন্টে ছাড় · গোল্ড ৫০০+, সিলভার ২৫০+`, 'Tiers: Gold 500+, Silver 250+')}</div>
                </div>
                <RulesPopover />

            </Card>

            <div>
                <SectionTitle action={<Button variant="soft" onClick={() => setGroup({ name: '', note: '', discountPct: 0 })}><Plus className="h-4 w-4" /> {L('নতুন গ্রুপ', 'New group')}</Button>}>
                    {L('কাস্টমার গ্রুপ', 'Customer groups')}
                </SectionTitle>
                {wf_groups.length ? (
                    <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                        {wf_groups.map((g) => (
                            <Card key={g.id} className="p-3.5">
                                <button className="min-h-11 w-full text-left" onClick={() => setGroup(g)}>
                                    <div className="flex items-center gap-2">
                                        <Users className="h-4 w-4 text-brand-700" />
                                        <span className="min-w-0 flex-1 truncate font-medium">{g.name}</span>
                                        {g.discountPct > 0 && <Badge tone="green">{numText(g.discountPct)}%</Badge>}
                                    </div>
                                    <div className="mt-1 text-xs text-muted">{numText(g.members.length)} {L('জন', 'members')} {g.note && `· ${g.note}`}</div>
                                </button>
                                <GroupSmsPopover g={g} shop={shop} />

                            </Card>
                        ))}
                    </div>
                ) : (
                    <EmptyState icon={Users} title={L('কোনো গ্রুপ নেই', 'No groups yet')} text={L('যেমন "ডায়াবেটিস রোগী" বা "বয়স্ক" — একসাথে SMS ও ছাড় দিতে সুবিধা।', 'e.g. "Diabetes" or "Seniors" — for group SMS and offers.')} />
                )}
            </div>

            {issued.length > 0 && (
                <div>
                    <SectionTitle>{L('চালু ছাড়-কোড', 'Active discount codes')}</SectionTitle>
                    <div className="space-y-2">
                        {issued.map((r) => (
                            <Card key={r.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                                <Ticket className="h-4 w-4 text-emerald-600" />
                                <b className="tracking-wider">{r.code}</b>
                                <span className="text-muted">· {cname(r.customerId)} · {taka(r.value)}</span>
                                <div className="ml-auto flex gap-2">
                                    <Button variant="ghost" onClick={() => cancelCode(r)}>{L('বাতিল', 'Cancel')}</Button>
                                    <Button variant="soft" onClick={() => wf_setRedemption(r.id, 'used')}>{L('ব্যবহার হয়েছে', 'Used')}</Button>
                                </div>
                            </Card>
                        ))}
                    </div>
                </div>
            )}

            <div>
                <SectionTitle>{L('পয়েন্ট সবচেয়ে বেশি', 'Top members')}</SectionTitle>
                <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
                    {members.map(({ c, l }) => (
                        <li key={c.id}>
                            <button onClick={() => onOpen(c.id)} className="flex min-h-14 w-full items-center gap-3 px-3 text-left">
                                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800">{c.name[0]}</div>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium">{c.name}</div>
                                    <div className="text-xs text-muted">{numText(c.phone)}</div>
                                </div>
                                <Badge tone={l.tier.tone}>{l.tier.bn}</Badge>
                                <span className="w-24 text-right font-semibold tabular-nums">{L(`${numText(l.balance)} পয়েন্ট`, `${l.balance} pt`)}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            </div>

            {group && <GroupSheet g={group} onClose={() => setGroup(null)} />}
        </div>
    );
}

/** Group SMS → FormPopover anchored to the card's "গ্রুপে SMS দিন" button (one message field). */
function GroupSmsPopover({ g, shop }) {
    const { L, customers, sales_sendBulkSms } = useStore();
    const [text, setText] = useState('');
    return (
        <FormPopover
            title={`${L('SMS', 'SMS')} — ${g.name}`}
            width={320}
            onOpenChange={(o) => o && setText(`প্রিয় {name}, ${shop}: `)}
            saveText={`${numText(g.members.length)} ${L('জনকে পাঠান', 'recipients — send')}`}
            saveDisabled={text.trim().length < 15}
            onSave={() => {
                const rows = g.members.map((id) => customers.find((c) => c.id === id)).filter((c) => c && digits(c.phone).length >= 11).map((c) => ({ to: c.name, phone: c.phone, kind: 'group', text: fillTemplate(text, { name: c.name }) }));
                sales_sendBulkSms(rows);
            }}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} type="button" variant="outline" className="mt-2 w-full" disabled={!g.members.length}>
                    <MessageSquare className="h-4 w-4" /> {L('গ্রুপে SMS দিন', 'SMS group')}
                </Button>
            )}
        >
            <Field label={L('বার্তা — {name} নিজে বসবে', 'Message — {name} is filled in')}>
                <textarea autoFocus className="min-h-28 w-full rounded-xl border border-line bg-white p-3 text-[15px] outline-none focus:border-brand-500" value={text} onChange={(e) => setText(e.target.value)} placeholder={L('ঈদ মোবারক! এই সপ্তাহে ডায়াবেটিস স্ট্রিপে ১০% ছাড়।', 'Eid Mubarak! 10% off diabetes strips this week.')} />
            </Field>
        </FormPopover>
    );
}

/** Points rules (3 numbers) → FormPopover anchored to "নিয়ম". */
function RulesPopover() {
    const { L, wf_loyalty = {}, wf_setLoyalty } = useStore();
    const [rules, setRules] = useState({ perTaka: '', pointValue: '', minRedeem: '' });
    return (
        <FormPopover
            title={L('পয়েন্টের নিয়ম', 'Points rules')}
            placement="bottom-end"
            onOpenChange={(o) => o && setRules({ perTaka: String(wf_loyalty.perTaka || 100), pointValue: String(wf_loyalty.pointValue || 1), minRedeem: String(wf_loyalty.minRedeem || 100) })}
            saveText={L('সেভ করুন', 'Save')}
            onSave={() => wf_setLoyalty({ perTaka: parseFloat(rules.perTaka) || 100, points: 1, pointValue: parseFloat(rules.pointValue) || 1, minRedeem: parseFloat(rules.minRedeem) || 100 })}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} type="button" variant="outline">
                    <Settings2 className="h-4 w-4" /> {L('নিয়ম', 'Rules')}
                </Button>
            )}
        >
            <div className="space-y-3">
                <Field label={L('কত টাকায় ১ পয়েন্ট (৳)', 'Taka per 1 point')}>
                    <Input autoFocus inputMode="numeric" value={rules.perTaka} onChange={(e) => setRules({ ...rules, perTaka: e.target.value })} />
                </Field>
                <Field label={L('১ পয়েন্ট = কত টাকা ছাড় (৳)', '1 point = ৳ off')}>
                    <Input inputMode="decimal" value={rules.pointValue} onChange={(e) => setRules({ ...rules, pointValue: e.target.value })} />
                </Field>
                <Field label={L('কমপক্ষে কত পয়েন্টে ছাড়', 'Minimum points to redeem')}>
                    <Input inputMode="numeric" value={rules.minRedeem} onChange={(e) => setRules({ ...rules, minRedeem: e.target.value })} />
                </Field>
                <p className="text-xs text-muted">{L('পয়েন্ট আসে আসল বিক্রি থেকে; ফেরত দিলে পয়েন্টও কমে।', 'Points come from actual sales; returns reduce them.')}</p>
            </div>
        </FormPopover>
    );
}

function GroupSheet({ g, onClose }) {
    const { L, customers, wf_saveGroup, wf_deleteGroup, wf_toggleMember, wf_groups = [] } = useStore();
    const [name, setName] = useState(g.name || '');
    const [note, setNote] = useState(g.note || '');
    const [disc, setDisc] = useState(String(g.discountPct || 0));
    const live = wf_groups.find((x) => x.id === g.id);
    const dirty = name !== (g.name || '') || note !== (g.note || '') || disc !== String(g.discountPct || 0);
    const remove = async () => {
        const ok = await askConfirm({
            title: L('গ্রুপ মুছবেন?', 'Delete group?'),
            text: L('কাস্টমাররা থাকবেন, শুধু গ্রুপটা মুছে যাবে।', 'Customers stay; only the group is removed.'),
            confirmLabel: L('হ্যাঁ, মুছুন', 'Yes, delete'),
            tone: 'danger',
        });
        if (!ok) return;
        wf_deleteGroup(g.id);
        onClose();
    };
    return (
        // FormDrawer: name / discount / note + member checklist.
        <FormDrawer
            open
            onClose={onClose}
            title={g.id ? g.name : L('নতুন গ্রুপ', 'New group')}
            dirty={dirty}
            saveDisabled={!name.trim()}
            saveText={L('সেভ করুন', 'Save')}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => wf_saveGroup({ ...(g.id ? { id: g.id } : {}), name: name.trim(), note: note.trim(), discountPct: parseFloat(disc) || 0 })}
        >
            <div className="space-y-3">
                <Field label={L('গ্রুপের নাম', 'Group name')}>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={L('যেমন: হার্টের রোগী', 'e.g. Heart patients')} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label={L('গ্রুপ ছাড় %', 'Group discount %')}>
                        <Input inputMode="decimal" value={disc} onChange={(e) => setDisc(e.target.value)} />
                    </Field>
                    <Field label={L('নোট', 'Note')}>
                        <Input value={note} onChange={(e) => setNote(e.target.value)} />
                    </Field>
                </div>
                {live && (
                    <div>
                        <div className="mb-1 text-[13px] font-medium">{L('সদস্য — চাপ দিয়ে যোগ/বাদ', 'Members — tap to add/remove')}</div>
                        <div className="divide-y divide-line rounded-xl border border-line">
                            {customers.filter((c) => c.id !== 0).map((c) => (
                                <CheckRow
                                    key={c.id}
                                    className="rounded-none"
                                    checked={live.members.includes(c.id)}
                                    onChange={() => wf_toggleMember(g.id, c.id)}
                                    label={c.name}
                                    right={<span className="text-xs text-muted">{numText(c.phone)}</span>}
                                />
                            ))}
                        </div>
                    </div>
                )}
                {!g.id && <p className="text-xs text-muted">{L('সেভের পর গ্রুপ খুলে সদস্য যোগ করুন, বা কাস্টমারের পাতায় গ্রুপে চাপ দিন।', 'After saving, open the group to add members.')}</p>}
                <p className="text-xs text-muted">{L('গ্রুপ ছাড় কাউন্টারে নিজে বসে না — ক্যাশিয়ার দেখে ছাড় দেবেন (আসল অ্যাপে বিক্রির পাতায় নিজে বসবে)।', 'Group discount is shown to the cashier (auto at POS in the real app).')}</p>
                {g.id && (
                    <Button type="button" variant="outline" className="w-full text-rose-600" onClick={remove}>
                        {L('গ্রুপ মুছুন', 'Delete group')}
                    </Button>
                )}
            </div>
        </FormDrawer>
    );
}
