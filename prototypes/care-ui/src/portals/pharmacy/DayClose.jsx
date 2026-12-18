// Register — open with opening cash, Cash In / Out, payment-wise closing (Cash / bKash / Nagad / Rocket / Card:
// expected vs counted), shift summary, close (permission) + Owner SMS (logged).

import { useState } from 'react';
import { nonCashKeys, methodLabel } from '../../mock/slices/pharmacyStock';
import { Plus, Lock, Unlock, ArrowDownLeft, ArrowUpRight, MessageSquare, History, Users, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { shopOf } from '../../lib/shop';
import { paidBy } from '../../mock/slices/pharmacySales';
import { accMethod, categoryOf } from '../../mock/slices/finance';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, PageHeader, Segmented, Select, Stat, StatusBadge, Modal, DetailDrawer, FormPopover, LinkButton, InfoButton } from '../../ui/kit';
import { taka, isToday, fmtTime, fmtDate, fmtNum, digits, cx } from '../../lib/format';
import { useCounter } from './P1_counter';
import { pharmacyTotalOf } from '../../lib/saleParts';
import { shiftNumbers, countRequiredOf, inShopDay } from './dayCloseCalc';
import OpeningCash, { lastKept } from './pos/OpeningCash';
import { openQuick, EXP as EXP_CHIPS } from './QuickSheet';
import useCan from '../../lib/useCan';
import { SwapIn, attnClass } from '../../ui/Motion';

const METHOD_BN = { Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Rocket: 'রকেট', Card: 'কার্ড', Bank: 'ব্যাংক', Due: 'বাকি' };
const CHIP = 'min-h-11 rounded-full px-3.5 text-sm ring-1';
// Who may see the expected drawer amount before counting = permission key 'pharmacy-register-expected'
// (lib/permissions.js; owner / managers / accountant by default). Everyone else counts "blind" first.
export const SEE_EXPECTED_KEY = 'pharmacy-register-expected';
// Cash in/out chips that are really another job: a due collection must lower the customer's due (⚡ বাকি আদায়, already
// counted in the drawer through dueCollections), cash to a supplier must move the supplier ledger (stk_recordPayment).
const DUE_IN = 'বাকি আদায় (ক্যাশ)';
const SUP_OUT = 'সাপ্লায়ারকে ক্যাশ';
const CHIP_EN = { 'ভাংতি আনা হয়েছে': 'Change brought in', 'মালিক টাকা দিয়েছেন': 'Owner put money', [DUE_IN]: 'Due collected (cash)', 'মালিক নিয়েছেন': 'Owner took', 'ব্যাংকে জমা': 'Bank deposit', [SUP_OUT]: 'Cash to supplier', 'ভাংতি দেওয়া': 'Change given out', 'বিদ্যুৎ': 'Electricity', 'ভাড়া': 'Rent', 'বেতন': 'Salary', 'যাতায়াত': 'Transport', 'চা-নাস্তা': 'Tea & snacks' };
export const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1];

/** Count an auto-closed day later: type the cash that was really in the drawer → the difference is saved. */
function RecountForm({ expected, onSave, L }) {
    const [v, setV] = useState('');
    const [why, setWhy] = useState('');
    const amount = parseFloat(v);
    const diff = Number.isFinite(amount) ? amount - expected : null;
    return (
        <div className="mt-4 space-y-2 rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
            <p className="font-medium text-amber-900">{L('এই দিন গোনা হয়নি — এখন গুনে মিলিয়ে নিন', 'This day was not counted — count it now')}</p>
            <div className="flex gap-2">
                <Input inputMode="decimal" className="h-10 flex-1 text-right" placeholder={L('ড্রয়ারে আসলে কত ছিল', 'Cash really in the drawer')} value={v} onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, ''))} aria-label={L('গুনে পাওয়া টাকা', 'Counted cash')} />
                <Button className="h-10" disabled={!Number.isFinite(amount)} onClick={() => onSave(amount, why.trim())}>
                    {L('সেভ', 'Save')}
                </Button>
            </div>
            {diff != null && Math.abs(diff) >= 1 && <Input className="h-10" placeholder={L('গরমিলের কারণ (ঐচ্ছিক)', 'Reason for the difference (optional)')} value={why} onChange={(e) => setWhy(e.target.value)} />}
            {diff != null && <p className={cx('text-xs', Math.abs(diff) < 1 ? 'text-emerald-700' : 'text-rose-700')}>{Math.abs(diff) < 1 ? L('মিলেছে', 'Matches') : `${L('গরমিল', 'Difference')} ${diff > 0 ? '+' : '−'}${taka(Math.abs(diff))}`}</p>}
        </div>
    );
}

/** Note-by-note counter: cashier types how many of each note; the total goes into "গুনে পাওয়া টাকা". */
export function NoteCounter({ value, onChange, L }) {
    const total = NOTES.reduce((a, n) => a + n * (parseInt(value[n], 10) || 0), 0);
    return (
        <div className="mt-2 rounded-xl bg-slate-50 p-3">
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-2">
                {NOTES.map((n) => (
                    <label key={n} className="flex items-center gap-2 text-sm">
                        <span className="w-14 shrink-0 text-right font-medium tabular-nums">{taka(n)}</span>
                        <span className="text-muted">×</span>
                        <Input inputMode="numeric" className="h-10 w-16 text-center" value={value[n] ?? ''} placeholder={digits(0)} onChange={(e) => onChange({ ...value, [n]: e.target.value.replace(/\D/g, '') })} aria-label={L(`${digits(n)} টাকার নোট কয়টা`, `${n} notes`)} />
                        <span className="ml-auto text-xs tabular-nums text-muted">{(parseInt(value[n], 10) || 0) > 0 ? taka(n * (parseInt(value[n], 10) || 0)) : ''}</span>
                    </label>
                ))}
            </div>
            <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-semibold">
                <span>{L('মোট গোনা', 'Counted total')}</span>
                <span className="tabular-nums">{taka(total)}</span>
            </div>
        </div>
    );
}

export default function DayClose() {
    const myShop = shopOf(useStore()); // this shop's own name / phone (Settings → profile)
    const store = useStore();
    const { session = {}, sales: allSales, expenses, dueCollections = [], register, fin_addExpense, sales_cashEntries, sales_closings, sales_overrides, registerOpen, registerCash, registerClose, registerRecount, sales_sendSms, stk_settings, sales_offQueue = [], L } = store;
    const unsynced = sales_offQueue.length; // offline work not uploaded yet → day close waits
    const { user, role, can, methods } = useCounter();
    const sales = allSales.filter((s) => !s.voided);
    const [counted, setCounted] = useState('');
    const [digital, setDigital] = useState({}); // { bKash: '1200', ... } counted from merchant statement
    const [exp, setExp] = useState({ head: '', amount: '', category: null });
    const [cash, setCash] = useState({ type: 'in', amount: '', reason: '' });
    const [confirm, setConfirm] = useState(false);
    // কত টাকা ড্রয়ারে রেখে যাচ্ছেন (খুচরার জন্য) — the rest goes to the owner or the bank; tomorrow opens with this
    const [kept, setKept] = useState(null);
    const [restTo, setRestTo] = useState(() => (sales_closings || [])[0]?.restTo || 'owner'); // last night's choice comes back by itself
    const [openNow, setOpenNow] = useState(false); // after a close: the new-shift box only when asked (POS opens it in the morning)
    const [viewClosing, setViewClosing] = useState(null);
    const [notes, setNotes] = useState({});
    const [noteOpen, setNoteOpen] = useState(false);
    const [tab, setTab] = useState('count'); // short tabs instead of one long page; counting first
    const seeExpected = useCan()(SEE_EXPECTED_KEY);
    const suppliers = [...(store.suppliers || [])].sort((a, b) => (b.due || 0) - (a.due || 0)); // who we owe most first
    const supName = (id) => suppliers.find((x) => x.id === id)?.name || '';
    const saveCash = () => {
        const amount = parseFloat(cash.amount);
        if (cash.type === 'out' && cash.reason === SUP_OUT && cash.supplierId != null) {
            // the supplier's due falls (and a connected supplier's book gets the collection) + the drawer row
            store.stk_recordPayment({ dir: 'out', partyType: 'supplier', partyId: cash.supplierId, amount, method: 'Cash', note: 'দিনশেষ — ড্রয়ার থেকে', silent: true });
            return registerCash('out', amount, `${SUP_OUT} — ${supName(cash.supplierId)}`);
        }
        registerCash(cash.type, amount, cash.reason);
    };
    const setNotesAndCount = (v) => {
        setNotes(v);
        const t = NOTES.reduce((a, n) => a + n * (parseInt(v[n], 10) || 0), 0);
        setCounted(t ? String(t) : '');
    };

    const closed = register.status === 'closed';
    // counting is never forced on the owner (his own money); staff count only when Settings says so (owner 2026-11-27:
    // "mendotory kisu korte na hoy auto hobe ba setting") — blank = the app's number, marked "গোনা হয়নি", count later
    const byOwner = ['owner', 'co_owner'].includes(session.role);
    const mustCount = countRequiredOf(store) && !byOwner;
    // numbers shared with the automation (dayCloseCalc.js) — the page only adds what was counted
    const { since, shift, shiftExpenses, by, total, due, profit, spent, dueIn, entries, cashIn, cashOut, desk, expected, doctorFees, cashiers, noRef, toSuppliers, returned } = shiftNumbers(store);
    const [why, setWhy] = useState(''); // reason when the drawer doesn't match
    const diff = counted === '' ? null : (parseFloat(counted) || 0) - expected;
    const overrides = sales_overrides.filter((o) => new Date(o.at) >= since);

    const nonCash = [...new Set([...methods.filter((m) => m !== 'Cash'), ...nonCashKeys(store.stk_accounts || []).filter((m) => by(m) > 0)])];
    const methodRows = [
        { method: 'Cash', expected: expected, counted: counted === '' ? null : parseFloat(counted) || 0 },
        ...nonCash.map((m) => ({ method: m, expected: by(m) + (m === 'bKash' ? desk.bkash : 0), counted: digital[m] == null || digital[m] === '' ? null : parseFloat(digital[m]) || 0 })),
    ].map((r) => ({ ...r, diff: r.counted == null ? null : r.counted - r.expected }));
    const allCounted = methodRows.every((r) => r.counted != null || (r.method !== 'Cash' && r.expected === 0));
    const canClose = can('close_register');

    const summary = {
        openingCash: register.openingCash,
        cashSales: by('Cash'),
        bkash: shiftNumbers(store).mobile, // all mobile banking
        nagad: by('Nagad'),
        rocket: by('Rocket'),
        card: by('Card'),
        methods: Object.fromEntries(methodRows.map((r) => [r.method, { expected: r.expected, counted: r.counted ?? r.expected, diff: r.diff ?? 0 }])),
        closedBy: user,
        due,
        expenses: spent,
        dueIn,
        diffReason: why.trim() || undefined,
        cashIn,
        cashOut,
        expected,
        counted: counted === '' ? expected : parseFloat(counted) || 0,
        diff: diff ?? 0,
        ...(counted === '' ? { uncounted: true } : {}),
        deskCash: desk.cash,
        toSuppliers,
        doctorFees,
        invoices: shift.length,
        total,
    };
    const mismatched = methodRows.filter((r) => r.diff != null && Math.abs(r.diff) >= 1);
    const mName = (m) => methodLabel(m, store.stk_accounts || []); // the owner's account names
    const sms = `${myShop.name} ${fmtDate(new Date())}: বিক্রি ${taka(total - returned)} (${fmtNum(shift.length)}টি বিল${returned ? `, ফেরত ${taka(returned)} বাদে` : ''}), ${['Cash', ...nonCash].filter((m) => m === 'Cash' || by(m) > 0).map((m) => `${mName(m)} ${taka(by(m))}`).join(', ')}, বাকি ${taka(due)}${dueIn ? `, বাকি আদায় ${taka(dueIn)}` : ''}, ক্যাশ খরচ ${taka(spent)}${toSuppliers > 0 ? `, সাপ্লায়ার/স্টাফ/মালিককে ক্যাশ ${taka(toSuppliers)}` : ''}। ${summary.uncounted ? `ড্রয়ার গোনা হয়নি — থাকার কথা ${taka(expected)}` : Math.abs(summary.diff) < 1 ? `ড্রয়ার ${taka(summary.counted)} — মিলেছে` : `ড্রয়ার ${taka(summary.counted)} — গরমিল ${taka(summary.diff)}`}${summary.diffReason ? ` (কারণ: ${summary.diffReason})` : ''}${mismatched.filter((r) => r.method !== 'Cash').length ? ` (অমিল: ${mismatched.filter((r) => r.method !== 'Cash').map((r) => `${mName(r.method)} ${r.diff > 0 ? '+' : '−'}${taka(Math.abs(r.diff))}`).join(', ')})` : ''}${doctorFees ? `, এর মধ্যে ডাক্তারের ফি ${taka(doctorFees)}` : ''}${overrides.length ? `, বাড়তি ছাড়ের অনুমতি ${fmtNum(overrides.length)}টি` : ''}। বন্ধ: ${user}`;
    const ownerPhone = stk_settings?.profile?.phone || '01811-000111';
    // the owner closing the day himself needs no SMS about it (owner 2026-11-24: no SMS for what the app shows) —
    // a staff member's close still tells the owner by SMS
    const prevKept = lastKept(store);
    const countedNow = counted === '' ? expected : parseFloat(counted) || 0;
    const keepDefault = prevKept != null ? Math.min(prevKept, countedNow) : countedNow;
    const keepNum = kept == null || kept === '' ? keepDefault : parseFloat(kept) || 0;
    const bankAcc = (store.stk_accounts || []).find((a) => a.type === 'bank' && a.active !== false);
    const lastClose = (sales_closings || [])[0];

    return (
        <div className="mx-auto max-w-4xl">
            <PageHeader
                title="দিনশেষের হিসাব"
                en="Day close"
                subtitle={
                    closed
                        ? L(`ক্যাশ ড্রয়ার বন্ধ হয়েছে ${fmtTime(register.closedAt)}-এ`, `Closed at ${fmtTime(register.closedAt)}`)
                        : L(`ক্যাশ ড্রয়ার খোলা — ${inShopDay(store, register.openedAt) ? 'আজ' : fmtDate(register.openedAt)} ${fmtTime(register.openedAt)} থেকে`, `Open since ${fmtTime(register.openedAt)}`)
                }
                actions={<StatusBadge status={closed ? 'closed' : 'open'} />}
            />
            {!closed && register.openedAt && !inShopDay(store, register.openedAt) && (
                <div className="mb-4 flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-300">
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                    <div className="text-sm">
                        <p className="font-semibold">{L(`${fmtDate(register.openedAt)}-এর দিনশেষ এখনো হয়নি`, `Day of ${fmtDate(register.openedAt)} is not closed`)}</p>
                        <p className="mt-0.5">{L('ড্রয়ার আগের দিন থেকে খোলা, তাই দুই দিনের বিক্রি মিশে যাচ্ছে। এখনই ড্রয়ারের টাকা গুনে নিচে লিখে দিনশেষ করুন — তারপর আজকের শুরুর ক্যাশ দিয়ে নতুন করে খুলুন।', 'The drawer is still open from an earlier day. Count and close it now, then open today with the opening cash.')}</p>
                    </div>
                </div>
            )}

            {closed ? (
                <>
                    {/* just closed (same shop day): what happened first; the new drawer opens by itself at the first sale (POS) —
                        a big "ড্রয়ার খুলুন" right after closing at night invited a wrong tap */}
                    {lastClose && inShopDay(store, register.closedAt) && !openNow ? (
                        <Card className="mb-4 p-4">
                            <div className="flex items-center gap-2 font-semibold text-emerald-800">
                                <CheckCircle2 className="h-5 w-5" /> {L(`আজকের দিনশেষ হয়েছে — ${fmtTime(register.closedAt)}`, `Day closed at ${fmtTime(register.closedAt)}`)}
                            </div>
                            <dl className="mt-3 space-y-1.5 text-sm">
                                <Row k={L('বিক্রি', 'Sales')} v={taka((lastClose.total || 0) - (lastClose.returned || 0))} />
                                <Row k={L('ক্যাশ', 'Cash')} v={lastClose.uncounted ? <span className="text-amber-700">{L('গোনা হয়নি', 'Not counted')}</span> : Math.abs(lastClose.diff || 0) < 1 ? <span className="text-emerald-700">{L('মিলেছে ✓', 'Matched ✓')}</span> : <span className="text-rose-600">{`${L('গরমিল', 'Difference')} ${taka(lastClose.diff)}`}</span>} />
                                {lastClose.kept != null && <Row k={L('ড্রয়ারে রাখলেন', 'Left in the drawer')} v={taka(lastClose.kept)} />}
                                {lastClose.rest > 0 && <Row k={lastClose.restTo === 'bank' ? L('ব্যাংকে জমা', 'To the bank') : L('মালিকের কাছে', 'With the owner')} v={taka(lastClose.rest)} />}
                            </dl>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                <Button variant="outline" onClick={() => setViewClosing(lastClose)}>{L('পুরো হিসাব', 'Full details')}</Button>
                                <button type="button" onClick={() => setOpenNow(true)} className="min-h-11 rounded-lg px-2 text-sm text-brand-700 hover:bg-brand-50">{L('এখনই নতুন শিফট খুলুন', 'Open a new shift now')}</button>
                            </div>
                            <p className="mt-2 text-xs text-muted">{L(`কাল প্রথম বিক্রির সময় ড্রয়ার নিজে খুলবে — শুরু ${taka(lastClose.kept ?? 0)}`, 'Tomorrow the drawer opens at the first sale')}</p>
                        </Card>
                    ) : (
                        <Card className="mb-4 p-4">
                            <div className="mb-3 flex items-center gap-2 font-semibold">
                                <Unlock className="h-4 w-4" /> {L('নতুন শিফট — ক্যাশ ড্রয়ার খুলুন', 'New shift — open register')}
                            </div>
                            <OpeningCash user={user} onDone={() => (setCounted(''), setDigital({}), setOpenNow(false))} />
                        </Card>
                    )}
                </>
            ) : (
                <>
                    <ChipTabs
                        aria-label={L('দিনশেষের ভাগ', 'Day close sections')}
                        value={tab}
                        onChange={setTab}
                        items={[
                            { value: 'count', label: L('টাকা মেলান', 'Count & close') },
                            { value: 'money', label: L('ক্যাশ ঢোকানো ও খরচ', 'Cash in/out & expenses'), count: entries.length || undefined },
                            { value: 'summary', label: L('শিফটের সারাংশ', 'Shift summary'), count: shift.length || undefined },
                            { value: 'past', label: L('আগের দিন', 'Past days'), count: sales_closings.length || undefined },
                        ]}
                    />
                    <SwapIn k={tab}>
                    {tab === 'summary' && (
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        <Stat label={L('মোট বিক্রি', 'Total sales')} value={taka(total - returned)} hint={L(`${fmtNum(shift.length)}টি বিল${returned ? ` · ফেরত ${taka(returned)} বাদে` : ''}`, `${shift.length} invoices`)} />
                        <Stat label={L('বাকিতে বিক্রি', 'Sold on due')} value={taka(due)} tone="amber" />
                        {can('view_cost') ? <Stat label={L('মোট লাভ', 'Gross profit')} value={taka(profit)} tone="brand" /> : <Stat label={L('বিকাশ/নগদ/কার্ডে', 'Digital')} value={taka(by('bKash') + by('Nagad') + by('Rocket') + by('Card'))} />}
                        <Stat label={L('খরচ', 'Expenses')} value={taka(spent)} />
                    </div>
                    )}

                    <div className={cx('grid gap-4', tab === 'count' && 'lg:grid-cols-2')}>
                        {tab === 'count' && (
                        <Card className="p-4">
                            <h3 className="mb-1 flex items-center font-semibold">
                                {L('টাকা নেওয়ার উপায় অনুযায়ী মিলানো', 'Payment-wise closing')}
                                <InfoButton className="-my-2" title={L('কীভাবে মেলাবেন?', 'How to match?')}>
                                    {L('ক্যাশ ড্রয়ারের টাকা গুনে লিখুন। বিকাশ / নগদ / রকেট / কার্ডের অঙ্ক মার্চেন্ট স্টেটমেন্ট বা মেসেজ দেখে লিখুন। খালি রাখলে হিসাবের অঙ্কই ধরা হবে।', 'Count the drawer; enter MFS/card from the merchant statement. Empty = expected.')}
                                </InfoButton>
                            </h3>
                            <p className="mb-3 text-xs text-muted">{L('ড্রয়ারের টাকা গুনে লিখুন। বিকাশ / নগদ মিললে ঘর খালি রাখুন।', 'Count cash; enter MFS/Card from merchant statement')}</p>
                            <div className="space-y-2 text-sm">
                                <div className="grid grid-cols-[1fr_auto_6.5rem] items-center gap-2 text-[11px] text-muted">
                                    <span>{L('মাধ্যম', 'Method')}</span>
                                    <span>{L('হিসাবে', 'Expected')}</span>
                                    <span className="text-right">{L('গুনে / স্টেটমেন্টে', 'Counted')}</span>
                                </div>
                                {/* a method with nothing today has nothing to count → no box (cash is always counted) */}
                                {methodRows.filter((r) => r.method === 'Cash' || r.expected || digital[r.method]).map((r) => (
                                    <div key={r.method} className="grid grid-cols-[1fr_auto_6.5rem] items-center gap-2">
                                        <span>
                                            {mName(r.method)}
                                            {r.diff != null && (
                                                <span tabIndex={0} data-tip={Math.abs(r.diff) < 1 ? L('হিসাবের সাথে মিলেছে', 'Matches the expected amount') : L('গুনে পাওয়া টাকা আর হিসাবের টাকার গরমিল', 'Counted minus expected')} className={cx('ml-1.5 text-xs', Math.abs(r.diff) < 1 ? 'text-emerald-700' : 'text-rose-600')}>
                                                    {Math.abs(r.diff) < 1 ? '✓' : `${r.diff > 0 ? '+' : '−'}${taka(Math.abs(r.diff))}`}
                                                </span>
                                            )}
                                        </span>
                                        <span className="tabular-nums">{r.method === 'Cash' && !seeExpected ? <span className="text-xs text-muted">{L('গুনে লিখুন', 'count')}</span> : taka(r.expected)}</span>
                                        {r.method === 'Cash' ? (
                                            <Input inputMode="decimal" className="h-11 text-right" value={counted} onChange={(e) => setCounted(e.target.value)} placeholder={digits(0)} aria-label={L('গুনে পাওয়া ক্যাশ', 'Counted cash')} />
                                        ) : (
                                            <Input inputMode="decimal" className="h-11 text-right" value={digital[r.method] ?? ''} onChange={(e) => setDigital({ ...digital, [r.method]: e.target.value })} placeholder={digits(r.expected)} aria-label={mName(r.method)} />
                                        )}
                                    </div>
                                ))}
                                <div className="flex justify-between border-t border-dashed border-line pt-2 text-xs text-muted">
                                    <span>{L('বাকিতে বিক্রি (টাকা আসেনি)', 'Sold on due')}</span>
                                    <span className="tabular-nums">{taka(due)}</span>
                                </div>
                                {/* TrxID is optional (owner 2026-11-27: "trxid na hle cholbe") — the note shows ONLY when that method's
                                    statement amount was typed and does not match; then the bills without TrxID are where to look */}
                                {mismatched.some((r) => r.method !== 'Cash' && noRef?.[r.method] > 0) && (
                                    <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                                        {mismatched.filter((r) => r.method !== 'Cash' && noRef?.[r.method] > 0).map((r) => r.method)
                                            .map((m) => L(`${fmtNum(noRef[m])}টা ${mName(m)}-এ TrxID নেই`, `${noRef[m]} ${m} without TrxID`))
                                            .join(', ')}
                                        {L(' — অমিল খুঁজতে এই বিলগুলো মার্চেন্ট মেসেজের সাথে মিলিয়ে দেখুন', ' — check these bills against the merchant messages')}
                                    </p>
                                )}
                            </div>
                        </Card>
                        )}
                        {tab === 'money' && (
                        <Card className="p-4">
                            <div className="flex items-center justify-between">
                                <h3 className="font-semibold">{L('ক্যাশ ঢোকানো / তোলা', 'Cash in / out')}</h3>
                                <div className="flex gap-1.5">
                                    {[
                                        { type: 'in', icon: ArrowDownLeft, label: L('ঢোকানো', 'In') },
                                        { type: 'out', icon: ArrowUpRight, label: L('তোলা', 'Out') },
                                    ].map((b) => (
                                        // FormPopover: reason + amount next to the In / Out button.
                                        <FormPopover
                                            key={b.type}
                                            title={cash.type === 'in' ? L('ড্রয়ারে টাকা ঢোকানো', 'Cash in') : L('ড্রয়ার থেকে টাকা তোলা', 'Cash out')}
                                            placement="bottom-end"
                                            onOpenChange={(o) => o && setCash({ type: b.type, amount: '', reason: '' })}
                                            saveText={L('সেভ', 'Save')}
                                            saveDisabled={!cash.reason || !parseFloat(cash.amount) || (cash.type === 'out' && cash.reason === SUP_OUT && cash.supplierId == null)}
                                            onSave={saveCash}
                                            trigger={({ ref, props }) => (
                                                <Button ref={ref} {...props} type="button" variant="outline">
                                                    <b.icon className="h-4 w-4" /> {b.label}
                                                </Button>
                                            )}
                                        >
                                            <div className="space-y-3">
                                                <Segmented
                                                    className="[&>button]:h-11"
                                                    value={cash.type}
                                                    onChange={(type) => setCash({ ...cash, type, reason: '' })}
                                                    options={[
                                                        { value: 'in', label: L('ঢোকানো', 'Cash in') },
                                                        { value: 'out', label: L('তোলা', 'Cash out') },
                                                    ]}
                                                />
                                                <div className="flex flex-wrap gap-2">
                                                    {(cash.type === 'in' ? ['ভাংতি আনা হয়েছে', 'মালিক টাকা দিয়েছেন', DUE_IN] : ['মালিক নিয়েছেন', 'ব্যাংকে জমা', SUP_OUT, 'ভাংতি দেওয়া']).map((r) => (
                                                        <button
                                                            key={r}
                                                            type="button"
                                                            // বাকি আদায় → the ⚡ collect flow (customer's due falls; the drawer already counts it) — not a drawer row
                                                            onClick={() => (r === DUE_IN ? openQuick('collect') : setCash({ ...cash, reason: r, supplierId: r === SUP_OUT ? cash.supplierId ?? suppliers[0]?.id : undefined }))}
                                                            className={cx(CHIP, cash.reason === r ? 'bg-ink text-white ring-ink' : 'ring-line')}
                                                        >
                                                            {L(r, CHIP_EN[r] || r)}
                                                            {r === DUE_IN && ' →'}
                                                        </button>
                                                    ))}
                                                </div>
                                                {cash.type === 'out' && cash.reason === SUP_OUT && (
                                                    <Field label={L('সাপ্লায়ার', 'Supplier')} hint={L('তাঁর খাতায় দেনা কমবে', 'Their due goes down')}>
                                                        <Select value={cash.supplierId ?? ''} onChange={(e) => setCash({ ...cash, supplierId: e.target.value === '' ? undefined : suppliers.find((x) => String(x.id) === e.target.value)?.id })}>
                                                            {suppliers.map((x) => (
                                                                <option key={x.id} value={x.id}>
                                                                    {x.name}
                                                                    {x.due > 0 ? L(` — বাকি ${taka(x.due)}`, ` — due ${taka(x.due)}`) : ''}
                                                                </option>
                                                            ))}
                                                        </Select>
                                                    </Field>
                                                )}
                                                <Field label={L('কারণ', 'Reason')}>
                                                    <Input value={cash.reason} onChange={(e) => setCash({ ...cash, reason: e.target.value })} />
                                                </Field>
                                                <Field label={L('টাকা', 'Amount')}>
                                                    <Input autoFocus inputMode="decimal" value={cash.amount} onChange={(e) => setCash({ ...cash, amount: e.target.value })} />
                                                </Field>
                                            </div>
                                        </FormPopover>
                                    ))}
                                </div>
                            </div>
                            <ul className="mt-2 divide-y divide-line text-sm">
                                {!entries.length && <li className="py-2 text-muted">{L('এখনো কোনো এন্ট্রি নেই', 'No entries yet')}</li>}
                                {entries.map((e) => (
                                    <li key={e.id} className="flex justify-between gap-2 py-2">
                                        <span className="min-w-0 truncate">
                                            {e.reason} <span className="text-xs text-muted">· {fmtTime(e.at)}</span>
                                        </span>
                                        <span className={cx('tabular-nums', e.type === 'in' ? 'text-emerald-700' : 'text-rose-600')}>
                                            {e.type === 'in' ? '+' : '−'}
                                            {taka(e.amount)}
                                        </span>
                                    </li>
                                ))}
                            </ul>

                            <div className="mt-4 flex items-center justify-between">
                                <h3 className="font-semibold">{L('আজকের খরচ', 'Today’s expenses')}</h3>
                                {/* FormPopover: খাত + টাকা next to the button. */}
                                <FormPopover
                                    title={L('খরচ যোগ', 'Add expense')}
                                    placement="bottom-end"
                                    onOpenChange={(o) => o && setExp({ head: '', amount: '', category: null })}
                                    saveText={L('সেভ', 'Save')}
                                    saveDisabled={!exp.head || !parseFloat(exp.amount)}
                                    // Same writer as Finance → খরচ: category from the words, paid from the drawer (cash account).
                                    onSave={() => fin_addExpense({ head: exp.head, amount: parseFloat(exp.amount), account: 'cash', category: exp.category || categoryOf(exp.head), note: 'দিনশেষ — ড্রয়ার থেকে' })}
                                    trigger={({ ref, props }) => (
                                        <Button ref={ref} {...props} type="button" variant="outline">
                                            <Plus className="h-4 w-4" /> {L('খরচ যোগ করুন', 'Add expense')}
                                        </Button>
                                    )}
                                >
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap gap-2">
                                            {/* same chips as ⚡ খরচ (QuickSheet EXP); "মালিক নিলেন" is not an expense → ক্যাশ তোলা above */}
                                            {EXP_CHIPS.filter((x) => !x.owner && x.label !== 'অন্যান্য').map((x) => (
                                                <button key={x.label} type="button" onClick={() => setExp({ ...exp, head: x.head || x.label, category: x.key })} className={cx(CHIP, exp.head === (x.head || x.label) ? 'bg-ink text-white ring-ink' : 'ring-line')}>
                                                    {L(x.label, x.en)}
                                                </button>
                                            ))}
                                        </div>
                                        <Field label={L('খাত', 'Head')}>
                                            <Input value={exp.head} onChange={(e) => setExp({ ...exp, head: e.target.value, category: null })} />
                                        </Field>
                                        <Field label={L('টাকা', 'Amount')}>
                                            <Input inputMode="decimal" value={exp.amount} onChange={(e) => setExp({ ...exp, amount: e.target.value })} />
                                        </Field>
                                    </div>
                                </FormPopover>
                            </div>
                            <ul className="mt-2 divide-y divide-line text-sm">
                                {shiftExpenses
                                    .map((e) => (
                                        <li key={e.id} className="flex justify-between gap-2 py-2">
                                            <span className="min-w-0">
                                                {e.head} <span className="text-xs text-muted">· {fmtTime(e.at)}{e.account && accMethod(e.account) !== 'Cash' ? L(' · ড্রয়ার থেকে না', ' · not from drawer') : ''}</span>
                                            </span>
                                            <span className="tabular-nums">{taka(e.amount)}</span>
                                        </li>
                                    ))}
                            </ul>
                            {/* the total the drawer feels (cash only) — what "− ক্যাশ থেকে খরচ" shows on the count tab */}
                            {shiftExpenses.length > 0 && (
                                <div className="mt-1 flex justify-between border-t border-dashed border-line pt-2 text-sm font-semibold">
                                    <span>{L('ড্রয়ার থেকে মোট খরচ', 'Total from the drawer')}</span>
                                    <span className="tabular-nums">{taka(spent)}</span>
                                </div>
                            )}
                        </Card>
                        )}

                        {tab === 'count' && (
                        <Card data-tour="dayclose-count" className="p-4">
                            <h3 className="mb-3 font-semibold">{L('ক্যাশ মিলানো', 'Cash count')}</h3>
                            {!seeExpected && (
                                <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                                    {L('আগে ড্রয়ারের টাকা গুনে নিচে লিখুন — তারপর অ্যাপ বলবে মিলেছে কিনা। কত থাকার কথা, সেটা মালিক / ম্যানেজার দেখেন।', 'Count the drawer first — the app then tells you if it matches. Owner / manager see the expected amount.')}
                                </p>
                            )}
                            {seeExpected && (
                            <dl className="space-y-2 text-sm">
                                <Row k={L('শুরুর ক্যাশ', 'Opening cash')} v={taka(register.openingCash)} />
                                <Row k={L('+ ক্যাশে বিক্রি', '+ Cash sales')} v={taka(by('Cash'))} />
                                {dueIn > 0 && <Row k={L('+ বাকি আদায় (ক্যাশে)', '+ Due collected (cash)')} v={taka(dueIn)} />}
                                {desk.cash + desk.handed > 0 && <Row k={L('+ ডাক্তার বুকিং/চেম্বার ফি (ক্যাশে)', '+ Doctor fees (cash)')} v={taka(desk.cash + desk.handed)} />}
                                {desk.handed > 0 && <Row k={L('− ডাক্তারকে চেম্বারের হিসাব দেওয়া', '− Paid to chamber doctor')} v={taka(desk.handed)} />}
                                <Row k={L('+ ঢোকানো টাকা', '+ Cash in')} v={taka(cashIn)} />
                                <Row k={L('− তোলা টাকা / ফেরত', '− Cash out / refunds')} v={taka(cashOut)} />
                                <Row k={L('− ক্যাশ থেকে খরচ', '− Cash expenses')} v={taka(spent)} />
                                {toSuppliers > 0 && <Row k={L('− সাপ্লায়ার / স্টাফ / মালিককে ক্যাশ', '− Cash to suppliers / staff / owner')} v={taka(toSuppliers)} />}
                                <div className="border-t border-dashed border-line pt-2">
                                    <Row k={<b>{L('ড্রয়ারে থাকার কথা', 'Expected in drawer')}</b>} v={<b className="text-lg">{taka(expected)}</b>} />
                                </div>
                                {doctorFees > 0 && (
                                    <div className="rounded-lg bg-violet-50 p-2 text-xs text-violet-900">
                                        {L(`এর মধ্যে ডাক্তারের ভিজিট ফি ${taka(doctorFees)} — এটা আপনার আয় নয়, চুক্তি অনুযায়ী ডাক্তারকে দিতে হবে (ডাক্তার নেটওয়ার্ক → হিসাব)।`, `Includes doctor visit fees ${taka(doctorFees)} — not your income; pay the doctor per the agreement.`)}
                                    </div>
                                )}
                            </dl>
                            )}
                            <Field label={L('গুনে পাওয়া টাকা', 'Counted cash')} className="mt-4" hint={mustCount || counted !== '' ? null : seeExpected ? L(`ঐচ্ছিক — না গুনলে হিসাবের ${taka(expected)} ধরা হবে, পরে গুনে মেলানো যায়`, `Optional — blank uses ${taka(expected)}; count later if you like`) : L('ঐচ্ছিক — না গুনলে হিসাবের অঙ্ক ধরা হবে', 'Optional')} error={counted !== '' && isNaN(parseFloat(counted)) ? L('শুধু টাকার অঙ্ক লিখুন — যেমন ১৫৪০', 'Enter an amount, e.g. 1540') : null}>
                                <Input data-tour="dayclose-input" inputMode="decimal" className="h-14 text-right text-2xl font-semibold" value={counted} onChange={(e) => (setCounted(e.target.value), setNotes({}))} placeholder={digits(0)} />
                            </Field>
                            <button type="button" onClick={() => setNoteOpen(!noteOpen)} aria-expanded={noteOpen} className="mt-1 min-h-11 rounded-lg px-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                                {noteOpen ? L('নোট গোনা বন্ধ করুন', 'Hide note counter') : L('নোট ধরে গুনুন (১০০০, ৫০০, ১০০ …)', 'Count by notes')}
                            </button>
                            {noteOpen && <NoteCounter value={notes} onChange={setNotesAndCount} L={L} />}
                            {diff !== null && (
                                <div className={cx('mt-3 rounded-xl p-3 text-center text-sm font-medium', Math.abs(diff) < 1 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700')}>
                                    {Math.abs(diff) < 1 ? L('হিসাব মিলেছে ✓', 'Matched ✓') : `${L('গরমিল', 'Difference')} ${diff > 0 ? '+' : '−'}${taka(Math.abs(diff))}`}
                                </div>
                            )}
                            {diff !== null && Math.abs(diff) >= 1 && (
                                <div className="mt-2">
                                    <div className="flex flex-wrap gap-1.5">
                                        {[L('খুচরা ফেরত ভুল', 'Wrong change'), L('বিল করতে ভুলে গেছি', 'Sale not billed'), L('খরচ লেখা হয়নি', 'Expense not entered'), L('জানি না', 'Unknown')].map((r) => (
                                            <button key={r} type="button" onClick={() => setWhy(r)} aria-pressed={why === r} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', why === r ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{r}</button>
                                        ))}
                                    </div>
                                    <p className="mt-1 text-[11px] text-muted">{byOwner ? L('কারণ বাছলে খাতায় লেখা থাকবে (ঐচ্ছিক)', 'Optional — kept in the books') : L('কারণ বাছলে মালিক দেখবেন (ঐচ্ছিক)', 'Optional — the owner sees it')}</p>
                                </div>
                            )}
                            {!allCounted && counted !== '' && <p className="mt-2 text-xs text-amber-700">{L('বিকাশ/নগদ/কার্ডের স্টেটমেন্ট অঙ্ক না দিলে হিসাবের অঙ্কই ধরা হবে।', 'Missing statement amounts are taken as expected.')}</p>}
                            {!canClose && (
                                <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-rose-50 p-2 text-xs text-rose-700">
                                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" /> {L(`${role}-এর দিনশেষ করার অনুমতি নেই (স্টাফ → অনুমতি)`, `${role} can’t close the register (Staff → Permissions)`)}
                                </p>
                            )}
                            {unsynced > 0 && (
                                <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                                    <p className="font-semibold">{L('আগে নেট চালু করে বিক্রি মেলান', 'Go online and sync sales first')}</p>
                                    <p className="mt-0.5 text-xs">
                                        {L(`${fmtNum(unsynced)}টা অফলাইন কাজ (বিক্রি / SMS) এখনো সার্ভারে যায়নি। বিক্রির পাতা খুলে নেট চালু করুন — মিলে গেলে দিনশেষ করা যাবে।`, `${unsynced} offline items not synced yet. Open POS and go online.`)}
                                    </p>
                                    <LinkButton to="/pharmacy/pos" arrow className="mt-1 -ml-2">
                                        {L('বিক্রির পাতা খুলুন', 'Open POS')}
                                    </LinkButton>
                                </div>
                            )}
                            <Button data-tour="dayclose-close" size="lg" className={cx('mt-4 w-full', attnClass((counted !== '' ? !isNaN(parseFloat(counted)) : !mustCount) && canClose && unsynced === 0))} disabled={(mustCount && counted === '') || (counted !== '' && isNaN(parseFloat(counted))) || !canClose || unsynced > 0} onClick={() => setConfirm(true)}>
                                <Lock className="h-4 w-4" /> {L('দিনশেষ করুন', 'Close register')}
                            </Button>
                        </Card>
                        )}
                    </div>

                    {tab === 'summary' && (
                    <Card className="mt-4 p-4">
                        <h3 className="mb-3 flex items-center gap-2 font-semibold">
                            <Users className="h-4 w-4" /> {L('শিফটের সারাংশ — ক্যাশিয়ার অনুযায়ী', 'Shift summary by cashier')}
                        </h3>
                        {!cashiers.length && <p className="text-sm text-muted">{L('এই শিফটে বিক্রি নেই', 'No sales this shift')}</p>}
                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {cashiers.map((c) => (
                                <div key={c.name} className="rounded-xl bg-slate-50 p-3 text-sm">
                                    <div className="flex justify-between font-medium">
                                        <span>{c.name}</span>
                                        <span className="tabular-nums">{taka(c.total)}</span>
                                    </div>
                                    <div className="mt-1 text-xs text-muted">
                                        {L(
                                            `${fmtNum(c.count)}টি বিল · ক্যাশ ${taka(c.cash)} · ডিজিটাল ${taka(c.digital)} · বাকি ${taka(c.due)}`,
                                            `${c.count} invoices · Cash ${taka(c.cash)} · Digital ${taka(c.digital)} · Due ${taka(c.due)}`,
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {overrides.length > 0 && (
                            <p className="mt-3 text-xs text-amber-700">
                                {L('এই শিফটে ম্যানেজারের অনুমতিতে বাড়তি ছাড়:', 'Manager overrides this shift:')} {fmtNum(overrides.length)}{L('টি', '')} ({overrides.map((o) => `${o.cashier} ${digits(o.discountPct)}%`).join(', ')})
                            </p>
                        )}
                    </Card>
                    )}
                    </SwapIn>
                </>
            )}

            {(closed || tab === 'past') && (
            <Card className={cx('mt-4 p-4', !closed && 'swap-in')}>
                <h3 className="mb-3 flex items-center gap-2 font-semibold">
                    <History className="h-4 w-4" /> {L('আগের দিনগুলোর হিসাব', 'Past closings')}
                </h3>
                {!sales_closings.length && <EmptyState compact tone="slate" icon={History} title={L('এখনো কোনো দিনশেষ হয়নি', 'No closings yet')} text={L('দিনশেষ করলে প্রতিদিনের হিসাব এখানে জমা থাকবে।', 'Each day close is kept here.')} />}
                <ul className="divide-y divide-line text-sm">
                    {sales_closings.slice(0, 7).map((c) => (
                        <li key={c.id}>
                            <button className="flex min-h-14 w-full items-center justify-between gap-2 py-2.5 text-left" onClick={() => setViewClosing(c)}>
                                <span>
                                    <b>{fmtDate(c.closedAt || c.date)}</b> · {fmtNum(c.invoices)}{L('টি বিল', ' invoices')}
                                    <span className="block text-xs text-muted">
                                        {L('ক্যাশ', 'Cash')} {taka(c.cashSales)} · {L('বিকাশ', 'bKash')} {taka(c.bkash)} · {L('বন্ধ', 'By')} {c.closedBy}
                                    </span>
                                </span>
                                {c.uncounted ? <Badge tone="amber">{L('গোনা হয়নি', 'Not counted')}</Badge> : <Badge tone={Math.abs(c.diff) < 1 ? 'green' : 'red'}>{Math.abs(c.diff) < 1 ? L('মিলেছে', 'Matched') : `${c.diff > 0 ? '+' : '−'}${taka(Math.abs(c.diff))}`}</Badge>}
                            </button>
                        </li>
                    ))}
                </ul>
            </Card>
            )}

            {/* Modal (money): day close is a big, final decision — review totals + owner SMS first. */}
            <Modal
                open={confirm}
                onClose={() => setConfirm(false)}
                mobile="sheet"
                title={L('আজকের দিনশেষ করবেন?', 'Close the register?')}
                footer={
                    <Button
                        data-tour="dayclose-confirm"
                        size="lg"
                        className="w-full"
                        onClick={() => {
                            const counted0 = summary.counted;
                            const keep = Math.max(0, Math.min(counted0, keepNum));
                            const rest = Math.round((counted0 - keep) * 100) / 100;
                            // the owner reads the night summary in the app's bell (free) — kept on the closing row (ownerText)
                            registerClose({ ...summary, kept: keep, rest, restTo: rest > 0 ? restTo : null, returned, ownerText: sms, byOwner });
                            // the money that left the drawer: to the bank (a transfer) or with the owner (taken out, not an expense)
                            if (rest > 0 && restTo !== 'owner' && bankAcc) store.fin_transfer({ from: 'cash', to: bankAcc.id, amount: rest, note: 'দিনশেষে ড্রয়ার থেকে ব্যাংকে' });
                            else if (rest > 0) store.fin_ownerEntry({ type: 'drawing', account: 'cash', amount: rest, category: 'other', note: 'দিনশেষে দোকানের টাকা মালিকের কাছে', silent: true });
                            setKept(null);
                            // the day's বাকি news: ONE SMS per customer (their বাকি bills + জমা today, and the khata after) —
                            // owner 2026-11-27 "দিনে একবার যোগ করে". Nobody closes → the next morning's job sends it.
                            store.aw_sendDueDigest?.('all');
                            // the owner's bell always gets "দিনশেষ — X বন্ধ করলেন" (free); SMS only when the owner turned it on
                            // (Settings → বিক্রির কাউন্টার → "রাতের সারাংশ SMS-এও পাঠান")
                            if (!byOwner && stk_settings?.pos?.ownerSms) sales_sendSms({ to: 'Owner', phone: ownerPhone, kind: 'owner_summary', text: sms }, { silent: true });
                            setConfirm(false);
                            setCounted('');
                            setDigital({});
                        }}
                    >
                        <Lock className="h-4 w-4" /> {L('দিনশেষ করুন', 'Close the day')}
                    </Button>
                }
            >
                <div className="space-y-3 text-sm">
                    <dl className="space-y-1.5">
                        <Row k={L('মোট বিক্রি', 'Total sales')} v={taka(total - returned)} />
                        {returned > 0 && <p className="-mt-1 text-right text-[11px] text-muted">{L(`বিলে ${taka(total)} − ফেরত ${taka(returned)}`, `Bills ${taka(total)} − returns ${taka(returned)}`)}</p>}
                        <Row k={L('ড্রয়ারে থাকার কথা', 'Expected in drawer')} v={taka(expected)} />
                        {summary.uncounted ? (
                            <Row k={L('গুনে পাওয়া', 'Counted')} v={<span className="text-amber-700">{L('গোনা হয়নি — পরে গোনা যায়', 'Not counted — count later')}</span>} />
                        ) : (
                            <>
                                <Row k={L('গুনে পাওয়া', 'Counted')} v={taka(summary.counted)} />
                                <Row k={L('গরমিল (ক্যাশ)', 'Difference (cash)')} v={<span className={Math.abs(summary.diff) < 1 ? 'text-emerald-700' : 'text-rose-600'}>{Math.abs(summary.diff) < 1 ? L('মিলেছে ✓', 'Matched ✓') : taka(summary.diff)}</span>} />
                            </>
                        )}
                        {methodRows
                            .filter((r) => r.method !== 'Cash' && (r.expected > 0 || r.counted > 0)) // no line for a method not used today
                            .map((r) => (
                                <Row key={r.method} k={L(`${mName(r.method)} (হিসাব / স্টেটমেন্ট)`, `${r.method} (expected / statement)`)} v={<span className={r.diff != null && Math.abs(r.diff) >= 1 ? 'text-rose-600' : ''}>{`${taka(r.expected)} / ${taka(r.counted ?? r.expected)}`}</span>} />
                            ))}
                    </dl>
                    <div className="rounded-2xl bg-slate-50 p-3">
                        <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                            <MessageSquare className="h-3.5 w-3.5" /> {byOwner ? L('আজকের সারাংশ — হিসাবের খাতায় থাকবে', 'Summary of today — kept in the books') : stk_settings?.pos?.ownerSms ? L(`মালিক অ্যাপে আর SMS-এ (${digits(ownerPhone)}) এই সারাংশ পাবেন`, 'The owner gets this in the app and by SMS') : L('মালিক অ্যাপের ঘণ্টায় এই সারাংশ পাবেন', 'The owner gets this summary in the app')}
                        </div>
                        <p className="text-[13px] leading-relaxed">{sms}</p>
                    </div>
                    {!summary.uncounted && Math.abs(summary.diff) >= 1 && <p className="text-xs text-rose-600">{L('গরমিল আছে — দিনশেষ করলে হিসাবের খাতায় কারণসহ থেকে যাবে।', 'There is a difference — it stays in the audit log.')}</p>}
                    {/* what stays in the drawer for tomorrow's change; the rest leaves with the owner / goes to the bank */}
                    <div className="rounded-2xl p-3 ring-1 ring-line">
                        <Field label={L('ড্রয়ারে রাখছেন', 'Leave in the drawer')} hint={L('কালকের খুচরা — কাল সকালে এটাই শুরুর টাকা', 'Change for tomorrow — tomorrow opens with this')}>
                            <Input inputMode="decimal" className="h-11 text-right text-lg font-semibold" value={kept ?? String(keepDefault)} onChange={(e) => setKept(e.target.value.replace(/[^\d.]/g, ''))} aria-label={L('ড্রয়ারে রেখে যাচ্ছেন', 'Leave in the drawer')} />
                        </Field>
                        {summary.counted - keepNum >= 1 && (
                            <div className="mt-2 text-xs">
                                <div className="mb-1.5 text-muted">{L(`বাড়তি ${taka(summary.counted - keepNum)} রাখলেন`, `The other ${taka(summary.counted - keepNum)} went`)}</div>
                                <div className="flex flex-wrap gap-1.5">
                                    {[
                                        { v: 'owner', t: L('মালিকের কাছে', 'With the owner') },
                                        ...(bankAcc ? [{ v: 'bank', t: L(`ব্যাংকে জমা (${bankAcc.name})`, 'Deposited in the bank') }] : []),
                                    ].map((o) => (
                                        <button key={o.v} type="button" onClick={() => setRestTo(o.v)} aria-pressed={restTo === o.v} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', restTo === o.v ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line')}>
                                            {o.t}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </Modal>

            {/* DetailDrawer: a past closing, read-only. */}
            <DetailDrawer
                open={!!viewClosing}
                onClose={() => setViewClosing(null)}
                title={viewClosing ? `${L('দিনশেষ', 'Closing')} ${fmtDate(viewClosing.closedAt || viewClosing.date)}` : ''}
                badges={viewClosing ? [viewClosing.uncounted ? { tone: 'amber', label: viewClosing.auto || viewClosing.closedBy === 'অটো' ? L('গোনা হয়নি — নিজে থেকে বন্ধ', 'Not counted — closed by itself') : L('গোনা হয়নি', 'Not counted') } : { tone: Math.abs(viewClosing.diff) < 1 ? 'green' : 'red', label: Math.abs(viewClosing.diff) < 1 ? L('মিলেছে', 'Matched') : `${L('গরমিল', 'Difference')} ${taka(viewClosing.diff)}` }] : undefined}
            >
                {viewClosing && (
                    <dl className="space-y-1.5 text-sm">
                        <Row k={L('খোলা ছিল', 'Open')} v={`${fmtTime(viewClosing.openedAt)} → ${fmtTime(viewClosing.closedAt)}`} />
                        {/* the drawer lines in the same order as the counting page, so they add up to "থাকার কথা" */}
                        <Row k={L('শুরুর ক্যাশ', 'Opening cash')} v={taka(viewClosing.openingCash)} />
                        <Row k={L('+ ক্যাশে বিক্রি', '+ Cash sales')} v={taka(viewClosing.cashSales)} />
                        {viewClosing.dueIn > 0 && <Row k={L('+ বাকি আদায় (ক্যাশে)', '+ Due collected (cash)')} v={taka(viewClosing.dueIn)} />}
                        {viewClosing.deskCash > 0 && <Row k={L('+ ডাক্তারের ফি (ক্যাশে)', '+ Doctor fees (cash)')} v={taka(viewClosing.deskCash)} />}
                        {viewClosing.cashIn > 0 && <Row k={L('+ ঢোকানো টাকা', '+ Cash in')} v={taka(viewClosing.cashIn)} />}
                        {viewClosing.cashOut > 0 && <Row k={L('− তোলা টাকা / ফেরত', '− Cash out / refunds')} v={taka(viewClosing.cashOut)} />}
                        <Row k={L('− ক্যাশ থেকে খরচ', '− Cash expenses')} v={taka(viewClosing.expenses)} />
                        {viewClosing.toSuppliers > 0 && <Row k={L('− সাপ্লায়ার / স্টাফকে ক্যাশ', '− Cash to suppliers / staff')} v={taka(viewClosing.toSuppliers)} />}
                        <div className="border-t border-dashed border-line pt-1.5">
                            <Row k={<b>{L('থাকার কথা', 'Expected')}</b>} v={<b>{taka(viewClosing.expected)}</b>} />
                        </div>
                        <Row k={L('গুনে পাওয়া', 'Counted')} v={viewClosing.uncounted ? <span className="text-amber-700">{L('গোনা হয়নি', 'Not counted')}</span> : taka(viewClosing.counted)} />
                        {!viewClosing.uncounted && <Row k={L('গরমিল', 'Difference')} v={Math.abs(viewClosing.diff || 0) < 1 ? L('মিলেছে ✓', 'Matched ✓') : taka(viewClosing.diff)} />}
                        {viewClosing.diffReason && <Row k={L('কারণ', 'Reason')} v={viewClosing.diffReason} />}
                        {viewClosing.kept != null && <Row k={L('ড্রয়ারে রাখলেন', 'Left in the drawer')} v={taka(viewClosing.kept)} />}
                        {viewClosing.rest > 0 && <Row k={viewClosing.restTo === 'bank' ? L('ব্যাংকে জমা', 'To the bank') : L('মালিকের কাছে', 'With the owner')} v={taka(viewClosing.rest)} />}
                        {viewClosing.doctorFees > 0 && <p className="rounded-lg bg-violet-50 p-2 text-xs text-violet-900">{L(`এর মধ্যে ডাক্তারের ভিজিট ফি ${taka(viewClosing.doctorFees)} — ডাক্তারকে দিতে হবে`, `Includes doctor fees ${taka(viewClosing.doctorFees)} — owed to the doctor`)}</p>}
                        <div className="border-t border-line pt-1.5" />
                        {/* not in the drawer: digital money (only methods used that day) and sales on due */}
                        {viewClosing.methods ? (
                            Object.entries(viewClosing.methods)
                                .filter(([m, v]) => m !== 'Cash' && (v.expected > 0 || v.counted > 0))
                                .map(([m, v]) => <Row key={m} k={L(`${mName(m)} (হিসাব / স্টেটমেন্ট)`, `${m} (expected / statement)`)} v={`${taka(v.expected)} / ${taka(v.counted)}`} />)
                        ) : (
                            <>
                                {viewClosing.bkash > 0 && <Row k={L('বিকাশ / নগদ', 'bKash / Nagad')} v={taka(viewClosing.bkash)} />}
                                {viewClosing.card > 0 && <Row k={L('কার্ড', 'Card')} v={taka(viewClosing.card)} />}
                            </>
                        )}
                        {viewClosing.due > 0 && <Row k={L('বাকিতে বিক্রি', 'Sold on due')} v={taka(viewClosing.due)} />}
                        <Row k={L('বন্ধ করেছেন', 'Closed by')} v={viewClosing.auto || viewClosing.closedBy === 'অটো' ? L('নিজে থেকে (অ্যাপ)', 'By itself (app)') : viewClosing.closedBy} />
                        {viewClosing.recountedBy && <Row k={L('পরে গুনেছেন', 'Counted later by')} v={viewClosing.recountedBy} />}
                    </dl>
                )}
                {viewClosing?.uncounted && can('close_register') && (
                    <RecountForm
                        expected={viewClosing.expected}
                        L={L}
                        onSave={(amount, reason) => {
                            registerRecount(viewClosing.id, amount, reason);
                            setViewClosing(null);
                        }}
                    />
                )}
            </DetailDrawer>
        </div>
    );
}

const Row = ({ k, v }) => (
    <div className="flex items-center justify-between">
        <dt className="text-muted">{k}</dt>
        <dd className="tabular-nums">{v}</dd>
    </div>
);
