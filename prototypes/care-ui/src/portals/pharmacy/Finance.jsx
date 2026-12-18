// Finance (হিসাব) — 5 tabs, no sub-tabs (?tab=): summary (default) | ledger | expenses | dues | month (+ books, accountant only).
//   ব্যালান্স শিট = finance/MoneyBook PositionView (worth, where the money is — an account opens its transactions — dues, profit → cash)
//   লেনদেন   = TimelineView (one khata-like list; one account chosen → start → end of the period; written rows can be changed)
//   খরচ / বাকি = ExpensesTab / DuesTab below · মাস শেষ = MonthView (checklist, close, গরমিল, bank / bKash check)
// Every NEW entry goes through ONE button: "+ লিখুন ▾" (plain words, most used first). Old ?tab=position|accounts|cashflow redirect.

import { useEffect, useMemo, useState } from 'react';
import { CustomerLink, SupplierLink } from './PartyLink';
import { Link, useSearchParams } from 'react-router-dom';
import {
    ArrowDownLeft, ArrowUpRight, Plus, Wallet, Landmark, Smartphone, Banknote, Receipt, CalendarCheck, Users, Truck, Stethoscope, Store,
    ArrowLeftRight, HandCoins, PiggyBank, Camera, Check, X, Repeat, MessageSquare, CalendarDays, TrendingUp, Building2, Armchair, CheckCircle2, ChevronRight,
} from 'lucide-react';
import { useStore } from '../../mock/store';
import { shopOf } from '../../lib/shop';
import { PAY_METHODS } from '../../mock/slices/pharmacyStock';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, DRAW_CATEGORIES, catBn } from '../../mock/slices/finance';
import { Badge, Button, Card, Field, Input, PageHeader, Select, Stat, ChipTabs, EmptyState, Modal, FormDrawer, closeIfClean, StickyBar, StatusBadge, LinkButton, CheckRow, statusLabel, PageActions, SubTabs, ChoiceMenu, Drawer, ActionMenu, DetailDrawer, InfoButton } from '../../ui/kit';
import { taka, fmtDate, fmtTime, fmtQty, digits, cx } from '../../lib/format';
import { allFlows, balances, cashFlow, flowBn, allExpenses, receivables, payables, recurringDue, computePnl, keyOf, rangeLabel as rawRangeLabel, bnDate as rawBnDate, dkey, today0, addDays } from './F_engine';
import { appAccountByPhone, shopAppByPhone } from '../../lib/contact';
import { PeriodBar, usePeriod, Bars, ChipPick, askSure, MoneyInput, tk, AccountPick, useAccName } from './F_ui';
import { dueSmsText } from './auto/AutoCards';
import { CareFeeIncomeCard } from './care/ServiceFee';
import { PositionView, MoneyWhereDrawer, TimelineView, MonthView, BooksView, LoanSheet, AssetSheet, BalanceCheckSheet } from './finance/MoneyBook';
import useCan from '../../lib/useCan';
import MoneyAccounts from './finance/MoneyAccounts';
import { OpeningSheet } from './finance/OpeningMoney';

const ACC_ICON = { cash: Banknote, bank: Landmark, mfs: Smartphone, bkash: Smartphone, nagad: Smartphone };
const TYPE_TONE = { sale: 'green', collection: 'green', capital: 'violet', supplier: 'amber', expense: 'red', drawing: 'violet', transfer: 'blue', charge: 'slate', refund: 'red', loan_in: 'violet', loan_pay: 'amber', asset: 'blue', income: 'green', other: 'slate' };
let autoRecurringRan = false; // once per page load (StrictMode safe)
const rangeLabel = (r) => digits(rawRangeLabel(r));
const bnDate = (k) => digits(rawBnDate(k));
const PAY_BN = { Cash: ['নগদ', 'Cash'], bKash: ['বিকাশ', 'bKash'], Nagad: ['নগদ (Nagad)', 'Nagad'], Card: ['কার্ড', 'Card'], Bank: ['ব্যাংক', 'Bank'], Rocket: ['রকেট', 'Rocket'] };
const EXP_STATUS = { pending: { bn: 'অনুমোদনের অপেক্ষায়', en: 'Pending', tone: 'amber' }, rejected: { bn: 'বাতিল', en: 'Rejected', tone: 'red' } };

const CARD_TONE = { brand: 'text-brand-700 bg-brand-50', green: 'text-emerald-700 bg-emerald-50', amber: 'text-amber-700 bg-amber-50', red: 'text-rose-700 bg-rose-50' };
/** One money card: label + icon, the FULL amount on its own line (money is never cut), one short line; tap → where it is explained. */
function MoneyCard({ item }) {
    const Icon = item.icon;
    const tone = CARD_TONE[item.tone] || CARD_TONE.brand;
    const Tag = item.onClick ? 'button' : Link; // a card opens a drawer (onClick) or a tab (to)
    const go = item.onClick ? { type: 'button', onClick: item.onClick } : { to: item.to };
    return (
        <Tag {...go} aria-label={`${item.label}: ${item.value}`} className="press group flex flex-col rounded-2xl bg-white p-3 text-left shadow-card ring-1 ring-line transition hover:ring-brand-300 sm:p-4">
            <span className="flex items-center gap-2 text-[13px] text-muted">
                <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg', tone)}>
                    <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-brand-600" />
            </span>
            <span className={cx('mt-2 text-xl font-semibold tabular-nums sm:text-2xl', tone.split(' ')[0])}>{item.value}</span>
            <span className="mt-0.5 truncate text-xs text-muted">{item.sub}</span>
        </Tag>
    );
}

const OLD_TAB = { position: 'summary', accounts: 'summary', cashflow: 'ledger' }; // links from the dashboard / menu keep working

export default function Finance() {
    const st = useStore();
    const { L, fin_runAutoRecurring } = st;
    const can = useCan();
    const [params, setParams] = useSearchParams();
    const asked = OLD_TAB[params.get('tab')] || params.get('tab');
    const tab = ['ledger', 'expenses', 'dues', 'month', 'books'].includes(asked) ? asked : 'summary';
    // ?acc= one account on লেনদেন (a card / an account tapped), ?side=pay|receive on বাকি — so the cards are plain links
    const ledgerAcc = params.get('acc') || 'all';
    const sideParam = params.get('side');
    const setTab = (t) => setParams(t === 'summary' ? {} : { tab: t }, { replace: true });
    const [sheet, setSheet] = useState(null);
    const [dueSide, setDueSide] = useState(sideParam === 'pay' ? 'pay' : 'receive');
    useEffect(() => {
        if (sideParam) setDueSide(sideParam === 'pay' ? 'pay' : 'receive');
    }, [sideParam]);

    useEffect(() => {
        if (autoRecurringRan) return;
        autoRecurringRan = true;
        fin_runAutoRecurring?.();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // the four numbers an owner looks at first — each card opens where that money is explained
    const bal = useMemo(() => balances(st), [st]);
    const money = Object.values(bal).reduce((a, v) => a + v, 0);
    const owedBy = (st.customers || []).filter((c) => c.due > 0);
    const owedTo = (st.suppliers || []).filter((x) => x.due > 0);
    const glance = [
        { key: 'money', onClick: () => setSheet({ k: 'where' }), icon: Wallet, label: L('মোট টাকা', 'Total money'), value: tk(money), sub: L('অ্যাকাউন্ট অনুযায়ী দেখুন', 'By account'), tone: 'brand' },
        { key: 'cash', to: '/pharmacy/finance?tab=ledger&acc=M:cash', icon: Banknote, label: L('ক্যাশ ড্রয়ারে', 'Cash in drawer'), value: tk(bal.cash || 0), sub: L('আজকের লেনদেন দেখুন', 'See entries'), tone: 'green' },
        { key: 'receive', to: '/pharmacy/finance?tab=dues&side=receive', icon: Users, label: L('কাস্টমার দেবে', 'Customers owe'), value: tk(owedBy.reduce((a, c) => a + c.due, 0)), sub: L(`${digits(owedBy.length)} জন কাস্টমার`, `${owedBy.length} customers`), tone: 'amber' },
        { key: 'pay', to: '/pharmacy/finance?tab=dues&side=pay', icon: Truck, label: L('সাপ্লায়ারকে দেবো', 'We owe suppliers'), value: tk(owedTo.reduce((a, x) => a + x.due, 0)), sub: L(`${digits(owedTo.length)} জন সাপ্লায়ার`, `${owedTo.length} suppliers`), tone: 'red' },
    ];
    const pendingN = (st.expenses || []).filter((e) => e.status === 'pending').length + recurringDue(st).length;
    const close = () => setSheet(null);
    // "+ লিখুন" — every kind of new entry, in plain words, most used first
    const write = [
        { key: 'expense', label: L('খরচ', 'Expense'), icon: Receipt },
        { key: 'in', label: L('বাকি আদায়', 'Due collected'), icon: ArrowDownLeft },
        { key: 'out', label: L('সাপ্লায়ারকে দিলাম', 'Paid a supplier'), icon: Truck },
        { key: 'income', label: L('অন্য আয়', 'Other income'), icon: TrendingUp },
        { key: 'transfer', label: L('টাকা সরানো', 'Move money'), icon: ArrowLeftRight },
        { key: 'drawing', label: L('মালিক টাকা নিলেন', 'Owner took money'), icon: HandCoins },
        { key: 'capital', label: L('মালিক টাকা দিলেন', 'Owner put money in'), icon: PiggyBank },
        { key: 'loan', label: L('লোন / কিস্তি', 'Loan / instalment'), icon: Building2 },
        { key: 'asset', label: L('দোকানের জিনিস কেনা', 'Shop equipment'), icon: Armchair },
    ].map((x) => ({ key: x.key, label: x.label, icon: x.icon, onSelect: () => setSheet({ k: x.key }) }));

    return (
        <div className="pb-6">
            <PageHeader
                title="হিসাব"
                en="Finance"
                subtitle={L('টাকা কোথায় আছে, কোথা থেকে এলো, কোথায় গেলো।', 'Where the money is, where it came from and went.')}
                actions={
                    <div className="flex items-center gap-2">
                        <Link to="/pharmacy/day-close" className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-medium hover:bg-slate-50">
                            <CalendarCheck className="h-4 w-4 text-brand-700" /> {L('দিনশেষ', 'Day close')}
                        </Link>
                        <ActionMenu
                            title={L('কী লিখবেন', 'New entry')}
                            items={write}
                            trigger={({ ref, props }) => (
                                <button ref={ref} {...props} type="button" className="press inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-700 px-4 text-[15px] font-medium text-white shadow-sm hover:bg-brand-800">
                                    <Plus className="h-4 w-4" /> {L('লিখুন', 'Add')}
                                </button>
                            )}
                        />
                    </div>
                }
            />
            {tab !== 'books' && (
                <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                    {glance.map((g) => (
                        <MoneyCard key={g.key} item={g} />
                    ))}
                </div>
            )}
            {tab !== 'books' && (
                <ChipTabs
                    className="mb-4"
                    max={5}
                    aria-label={L('হিসাবের অংশ', 'Finance sections')}
                    items={[
                        { value: 'summary', label: L('ব্যালান্স শিট', 'Balance sheet') },
                        { value: 'ledger', label: L('লেনদেন', 'Entries') },
                        { value: 'expenses', label: L('খরচ', 'Expenses'), count: pendingN || undefined },
                        { value: 'dues', label: L('বাকি', 'Dues') },
                        { value: 'month', label: L('মাস শেষ', 'Month end') },
                    ]}
                    value={tab}
                    onChange={setTab}
                />
            )}

            {tab === 'summary' && (
                <>
                    {!st.fin_books?.openingDone && !st.fin_books?.demo && (
                        <button type="button" onClick={() => setSheet({ k: 'opening' })} className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-amber-50 p-4 text-left ring-1 ring-amber-200 hover:bg-amber-100">
                            <Wallet className="h-6 w-6 shrink-0 text-amber-700" />
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-amber-900">{L('প্রথম দিনের হিসাব লিখুন', 'Write your opening balances')}</span>
                                <span className="block text-xs text-amber-800">{L('দোকানে আজ কত টাকা, কে কত বাকি, কাকে কত দেবেন — একবার লিখলেই হিসাব ঠিক মিলবে', 'Cash, dues and loans today — once, so the books match')}</span>
                            </span>
                            <ChevronRight className="h-5 w-5 shrink-0 text-amber-700" />
                        </button>
                    )}
                    <PositionView goTimeline={() => setTab('ledger')} onAccount={(code) => setParams({ tab: 'ledger', acc: code }, { replace: true })} onAccounts={() => setSheet({ k: 'accounts' })} />
                    <CareFeeIncomeCard className="mt-4" />
                </>
            )}
            {tab === 'ledger' && <TimelineView key={ledgerAcc} account={ledgerAcc} open={setSheet} />}
            {tab === 'expenses' && <ExpensesTab open={setSheet} />}
            {tab === 'dues' && <DuesTab open={setSheet} side={dueSide} setSide={setDueSide} />}
            {tab === 'month' && <MonthView open={setSheet} onBooks={can('pharmacy-finance-books') ? () => setTab('books') : undefined} />}
            {tab === 'books' && can('pharmacy-finance-books') && <BooksView onBack={() => setTab('month')} />}

            {/* one clear primary action on the tabs where the job is obvious, reachable at the bottom on phones */}
            {(tab === 'expenses' || tab === 'dues') && (
                <StickyBar desktop="static" className="lg:mt-4">
                    {tab === 'expenses' && (
                        <Button size="lg" className="w-full lg:w-auto" onClick={() => setSheet({ k: 'expense' })}>
                            <Plus className="h-5 w-5" /> {L('খরচ যোগ করুন', 'Add expense')}
                        </Button>
                    )}
                    {tab === 'dues' && dueSide === 'receive' && (
                        <Button size="lg" className="w-full lg:w-auto" onClick={() => setSheet({ k: 'in' })}>
                            <ArrowDownLeft className="h-5 w-5" /> {L('বাকি টাকা জমা নিন', 'Collect payment')}
                        </Button>
                    )}
                    {tab === 'dues' && dueSide === 'pay' && (
                        <Button size="lg" className="w-full lg:w-auto" onClick={() => setSheet({ k: 'out' })}>
                            <Truck className="h-5 w-5" /> {L('সাপ্লায়ারকে টাকা দিন', 'Pay supplier')}
                        </Button>
                    )}
                </StickyBar>
            )}

            {sheet?.k === 'in' && <ReceiveSheet init={sheet} onClose={close} />}
            {sheet?.k === 'out' && <PaySheet init={sheet} onClose={close} />}
            {sheet?.k === 'expense' && <ExpenseSheet onClose={close} />}
            {sheet?.k === 'income' && <IncomeSheet onClose={close} />}
            {sheet?.k === 'transfer' && <TransferSheet onClose={close} />}
            {(sheet?.k === 'capital' || sheet?.k === 'drawing') && <OwnerSheet type={sheet.k} onClose={close} />}
            {sheet?.k === 'recurring' && <RecurringSheet init={sheet.tpl} onClose={close} />}
            {sheet?.k === 'loan' && <LoanSheet onClose={close} />}
            {sheet?.k === 'asset' && <AssetSheet onClose={close} />}
            {sheet?.k === 'edit' && <EditEntrySheet kind={sheet.kind} row={sheet.row} onClose={close} />}
            {sheet?.k === 'accounts' && (
                <Drawer open onClose={close} title={L('টাকার অ্যাকাউন্ট', 'Money accounts')}>
                    <MoneyAccounts />
                </Drawer>
            )}
            {sheet?.k === 'opening' && <OpeningSheet onClose={close} />}
            {sheet?.k === 'where' && <MoneyWhereDrawer onClose={close} onAccount={(code) => setParams({ tab: 'ledger', acc: code }, { replace: true })} onAccounts={() => setSheet({ k: 'accounts' })} />}
            {sheet?.k === 'check' && <BalanceCheckSheet init={sheet.account} onClose={close} />}
        </div>
    );
}

/* =================================================================== Expenses */

function ExpensesTab({ open }) {
    const st = useStore();
    const accBn = useAccName();
    const { L, fin_recurring = [], fin_postRecurring, fin_skipRecurring, fin_toggleRecurring, fin_decideExpense, session } = st;
    const isOwner = ['owner', 'co_owner', 'manager', 'general_manager', 'accountant'].includes(session?.role || 'owner');
    const per = usePeriod('this_month');
    // Bulk approve: every waiting expense starts ticked — untick the doubtful ones, approve the rest in one tap.
    const [skipX, setSkipX] = useState({});
    // "Are you sure?" → confirmAsk (skip recurring / reject expense)
    const askThen = async (c) => {
        if (await askSure({ title: c.title, text: c.text })) c.ok();
    };
    const [cat, setCat] = useState('all');
    const r = per.range;
    const list = allExpenses(st)
        .filter((e) => {
            const k = keyOf(e.at);
            return k >= r.from && k <= r.to && (cat === 'all' || e.category === cat);
        })
        .sort((a, b) => b.at.localeCompare(a.at));
    const P = computePnl(st, r);
    const byCat = Object.entries(P.expenses.byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ label: catBn(c), value: v }));
    const [allCat, setAllCat] = useState(false);
    const [recOpen, setRecOpen] = useState(false);
    const [show, setShow] = useState(null); // one expense in a drawer
    const due = recurringDue(st);
    const pending = (st.expenses || []).filter((e) => e.status === 'pending');

    return (
        <>
            {due.length > 0 && (
                <Card className="mb-4 border-sky-200 bg-sky-50/50 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2 font-semibold text-sky-900">
                        <Repeat className="h-4 w-4" /> {L('এ মাসের নিয়মিত খরচ — কনফার্ম করুন', 'Recurring expenses due — confirm')}
                        {due.length > 1 && (
                            <Button className="ml-auto" onClick={() => due.forEach((d) => fin_postRecurring(d.id))}>
                                <Check className="h-4 w-4" /> {L(`সব কনফার্ম (${digits(due.length)}) · ${tk(due.reduce((a, d) => a + d.amount, 0))}`, `Confirm all (${due.length})`)}
                            </Button>
                        )}
                    </div>
                    <div className="space-y-2">
                        {due.map((d) => (
                            <div key={d.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 ring-1 ring-sky-100">
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">{d.head}</div>
                                    <div className="text-xs text-muted">
                                        {L(`প্রতি মাসের ${digits(d.day)} তারিখ`, `Day ${d.day} monthly`)} · {accBn(d.account)} {L('থেকে', '')}
                                    </div>
                                </div>
                                <b className="tabular-nums">{tk(d.amount)}</b>
                                <div className="flex w-full gap-2 sm:w-auto">
                                    <Button variant="ghost" className="flex-1 sm:flex-none" onClick={() => askThen({ title: L('এ মাসে বাদ দেবেন?', 'Skip this month?'), text: `${d.head} — ${L('এ মাসে খরচ হিসেবে যোগ হবে না।', 'will not be added this month.')}`, ok: () => fin_skipRecurring(d.id) })}>
                                        {L('বাদ', 'Skip')}
                                    </Button>
                                    <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => open({ k: 'recurring', tpl: d })}>
                                        {L('বদলান', 'Edit')}
                                    </Button>
                                    <Button className="flex-1 sm:flex-none" onClick={() => fin_postRecurring(d.id)}>
                                        <Check className="h-4 w-4" /> {L('কনফার্ম', 'Confirm')}
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            {pending.length > 0 && (
                <Card className="mb-4 border-amber-200 bg-amber-50/50 p-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-amber-900">{L('কর্মীর খরচ — অনুমোদনের অপেক্ষায়', 'Staff expenses waiting for approval')}</span>
                        {isOwner && pending.length > 1 && (() => {
                            const ok = pending.filter((e) => !skipX[e.id]);
                            return (
                                <Button className="ml-auto" disabled={!ok.length} onClick={() => (ok.forEach((e) => fin_decideExpense(e.id, 'approved')), setSkipX({}))}>
                                    <Check className="h-4 w-4" /> {L(`টিক দেওয়াগুলো অনুমোদন (${digits(ok.length)}) · ${tk(ok.reduce((a, e) => a + e.amount, 0))}`, `Approve ticked (${ok.length})`)}
                                </Button>
                            );
                        })()}
                    </div>
                    {isOwner && pending.length > 1 && <p className="-mt-1 mb-2 text-xs text-muted">{L('সব টিক দেওয়া আছে — সন্দেহ হলে টিক তুলে দিন, বাকিগুলো এক চাপে অনুমোদন হবে।', 'All ticked — untick doubtful ones, approve the rest in one tap.')}</p>}
                    <div className="space-y-2">
                        {pending.map((e) => (
                            <div key={e.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 ring-1 ring-amber-100">
                                {isOwner && pending.length > 1 && <input type="checkbox" className="h-5 w-5 shrink-0" checked={!skipX[e.id]} onChange={() => setSkipX((p) => ({ ...p, [e.id]: !p[e.id] }))} aria-label={L(`${e.head} অনুমোদনে রাখুন`, `Keep ${e.head} for approval`)} />}
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">{e.head}</div>
                                    <div className="text-xs text-muted">
                                        {catBn(e.category)} · {e.addedBy} · {fmtDate(e.at)} {e.receipt && `· 📎 ${L('রসিদ আছে', 'receipt')}`}
                                    </div>
                                </div>
                                <b className="tabular-nums">{tk(e.amount)}</b>
                                {isOwner ? (
                                    <div className="flex w-full gap-2 sm:w-auto">
                                        <Button variant="outline" className="flex-1 text-rose-700 sm:flex-none" onClick={() => askThen({ title: L('খরচ বাতিল করবেন?', 'Reject expense?'), text: L(`${e.head} ${tk(e.amount)} — বাতিল হলে টাকা ${accBn(e.account)}-এ ফেরত ধরা হবে।`, 'Money will be counted back.'), ok: () => fin_decideExpense(e.id, 'rejected') })}>
                                            <X className="h-4 w-4" /> {L('বাতিল', 'Reject')}
                                        </Button>
                                        <Button className="flex-1 sm:flex-none" onClick={() => fin_decideExpense(e.id, 'approved')}>
                                            <Check className="h-4 w-4" /> {L('অনুমোদন', 'Approve')}
                                        </Button>
                                    </div>
                                ) : (
                                    <Badge tone="amber">{L('মালিক দেখবেন', 'Owner will review')}</Badge>
                                )}
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            <PeriodBar preset={per.preset} onPreset={per.setPreset} custom={per.custom} onCustom={per.setCustom} presets={[{ value: 'today', bn: 'আজ', en: 'Today' }, { value: 'this_week', bn: 'এই সপ্তাহ', en: 'This week' }, { value: 'this_month', bn: 'এই মাস', en: 'This month' }, { value: 'last_month', bn: 'গত মাস', en: 'Last month' }, { value: 'custom', bn: 'নিজে বাছুন', en: 'Custom' }]} />

            <div className="mb-4 grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <div className="flex items-center gap-1 text-sm text-muted">
                        {L('মোট খরচ', 'Total expenses')} · {rangeLabel(r)}
                        <InfoButton label={L('কোন খরচ এখানে আসে', 'What counts')}>{L('ওষুধ কেনা আর সাপ্লায়ার পেমেন্ট এখানে নেই — ওগুলো দোকানের খরচ নয়, স্টক/দেনা। বেতন: কর্মী → বেতন থেকে দিলে এখানে আসে।', 'Stock purchases and supplier payments are not expenses. Salary comes from Staff → Salary.')}</InfoButton>
                    </div>
                    <div className="mb-3 text-3xl font-semibold tabular-nums text-rose-700">{tk(P.expenses.total)}</div>
                    <Bars rows={byCat.slice(0, allCat ? 99 : 3)} tone="bg-rose-400" empty={L('এই সময়ে খরচ নেই', 'No expenses')} />
                    {byCat.length > 3 && (
                        <button type="button" onClick={() => setAllCat(!allCat)} aria-expanded={allCat} className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand-700">
                            {allCat ? L('কম দেখুন', 'Show less') : L(`আরও ${digits(byCat.length - 3)}টা খাত`, `${byCat.length - 3} more`)}
                            <ChevronRight className={cx('h-4 w-4 transition', allCat ? '-rotate-90' : 'rotate-90')} />
                        </button>
                    )}
                </Card>
                {/* recurring templates = set once, rarely changed → one line here, the list in a drawer */}
                <button type="button" onClick={() => setRecOpen(true)} className="press group flex items-center gap-3 self-start rounded-2xl bg-white p-4 text-left shadow-card ring-1 ring-line hover:ring-brand-300">
                    <Repeat className="h-5 w-5 shrink-0 text-brand-700" />
                    <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{L(`নিয়মিত খরচ (${digits(fin_recurring.filter((t) => t.active).length)}টা চালু)`, `Recurring (${fin_recurring.filter((t) => t.active).length} on)`)}</span>
                        <span className="block truncate text-xs text-muted">{fin_recurring.filter((t) => t.active).map((t) => t.head).join(' · ') || L('ভাড়া, বিল — একবার লিখলে প্রতি মাসে আসে', 'Rent, bills — set once')}</span>
                    </span>
                    <span className="flex shrink-0 items-center text-sm font-medium text-brand-700">
                        {L('দেখুন', 'Open')} <ChevronRight className="h-4 w-4" />
                    </span>
                </button>
            </div>
            <Drawer open={recOpen} onClose={() => setRecOpen(false)} title={L('নিয়মিত খরচ', 'Recurring expenses')} footer={<Button className="w-full" onClick={() => (setRecOpen(false), open({ k: 'recurring' }))}><Plus className="h-4 w-4" /> {L('নতুন নিয়মিত খরচ', 'New recurring')}</Button>}>
                <Card className="p-4">
                    <ul className="divide-y divide-line">
                        {fin_recurring.map((t) => (
                            <li key={t.id} className="flex items-center gap-2 py-2">
                                <button type="button" className="min-h-11 min-w-0 flex-1 text-left" onClick={() => open({ k: 'recurring', tpl: t })}>
                                    <div className={cx('truncate text-sm font-medium', !t.active && 'text-muted line-through')}>{t.head}</div>
                                    <div className="text-xs text-muted">
                                        {tk(t.amount)} · {L(`প্রতি মাসের ${digits(t.day)} তারিখ`, `day ${t.day}`)} · {t.mode === 'auto' ? L('নিজে থেকে যোগ', 'Auto') : L('কনফার্ম করে', 'Confirm')}
                                    </div>
                                </button>
                                <button type="button" role="switch" aria-checked={!!t.active} onClick={() => fin_toggleRecurring(t.id)} className="grid h-11 w-14 shrink-0 place-items-center rounded-full" aria-label={L(`${t.head} চালু/বন্ধ`, `Toggle ${t.head}`)}>
                                    <span className={cx('block h-7 w-12 rounded-full p-0.5 transition', t.active ? 'bg-brand-600' : 'bg-slate-300')}>
                                        <span className={cx('block h-6 w-6 rounded-full bg-white shadow transition', t.active && 'translate-x-5')} />
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-2 text-xs text-muted">{L('বেতন: কর্মী → বেতন থেকে বেতন দিলে এখানে খরচ হিসেবে আসে।', 'Salary is posted from Staff → Salary.')}</p>
                </Card>
            </Drawer>

            <div className="mb-2 flex items-center gap-2">
                <Select className="w-auto" value={cat} onChange={(e) => setCat(e.target.value)} aria-label={L('খাত', 'Category')}>
                    <option value="all">{L('সব খাত', 'All categories')}</option>
                    {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                            {c.bn}
                        </option>
                    ))}
                </Select>
                <span className="text-sm text-muted">{digits(list.length)} {L('টি', 'rows')}</span>
            </div>
            {list.length ? (
                <div className="space-y-2">
                    {/* row = name · category · date + amount; account, who, receipt open on tap */}
                    {list.slice(0, 60).map((e) => (
                        <button key={e.id} type="button" onClick={() => setShow(e)} className="press flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-card ring-1 ring-line hover:ring-brand-300">
                            <Receipt className="h-5 w-5 shrink-0 text-slate-400" />
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{e.head}</div>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                    <span>{catBn(e.category)}</span>·<span>{fmtDate(e.at)}</span>
                                    {(e.status === 'pending' || e.status === 'rejected') && <StatusBadge status={e.status} map={EXP_STATUS} />}
                                </div>
                            </div>
                            <div className={cx('shrink-0 font-semibold tabular-nums', e.status === 'rejected' && 'text-muted line-through')}>{tk(e.amount)}</div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                        </button>
                    ))}
                </div>
            ) : (
                <EmptyState icon={Receipt} title={L('এই সময়ে কোনো খরচ নেই', 'No expenses here')} text={L('ভাড়া, বিল বা চা-নাস্তার খরচ নিচের "খরচ যোগ করুন" বাটন দিয়ে লিখুন।', 'Use “Add expense” below.')} />
            )}
            {show && (
                <DetailDrawer
                    open
                    onClose={() => setShow(null)}
                    title={show.head}
                    subtitle={fmtDate(show.at)}
                    hero={<div className={cx('text-3xl font-semibold tabular-nums', show.status === 'rejected' ? 'text-muted line-through' : 'text-rose-700')}>{tk(show.amount)}</div>}
                    badges={[
                        (show.status === 'pending' || show.status === 'rejected') && { tone: EXP_STATUS[show.status].tone, label: L(EXP_STATUS[show.status].bn, EXP_STATUS[show.status].en) },
                        show.recurringId && { tone: 'slate', label: L('নিয়মিত', 'Recurring') },
                        show.receipt && { tone: 'blue', label: `📎 ${L('রসিদ আছে', 'Receipt')}` },
                    ]}
                    sections={[
                        {
                            key: 'info',
                            content: (
                                <dl className="divide-y divide-line text-sm">
                                    {[
                                        [L('খাত', 'Category'), catBn(show.category)],
                                        [L('পেমেন্ট অ্যাকাউন্ট', 'Paid from'), accBn(show.account)],
                                        [L('এন্ট্রি করেছেন', 'Entered by'), show.addedBy],
                                        show.note && [L('নোট', 'Note'), show.note],
                                    ]
                                        .filter(Boolean)
                                        .map(([k, v]) => (
                                            <div key={k} className="flex justify-between gap-3 py-2">
                                                <dt className="text-muted">{k}</dt>
                                                <dd className="text-right font-medium">{v || '—'}</dd>
                                            </div>
                                        ))}
                                </dl>
                            ),
                        },
                    ]}
                />
            )}
        </>
    );
}

/* =================================================================== Cash flow */

const CF_LINES = [
    ['sale:in', 'কাউন্টার বিক্রিতে এসেছে', 'in'],
    ['collection:in', 'কাস্টমারের বাকি আদায়', 'in'],
    ['income:in', 'অন্য আয় (হাতে লেখা)', 'in'],
    ['capital:in', 'মালিকের দেওয়া টাকা', 'in'],
    ['transfer:in', 'অন্য অ্যাকাউন্ট থেকে এসেছে', 'in'],
    ['other:in', 'অন্যান্য জমা', 'in'],
    ['supplier:out', 'সাপ্লায়ারকে দেওয়া', 'out'],
    ['expense:out', 'দোকানের খরচ', 'out'],
    ['charge:out', 'বিকাশ/নগদ/কার্ড চার্জ', 'out'],
    ['refund:out', 'কাস্টমারকে ফেরত', 'out'],
    ['drawing:out', 'মালিক তুলেছেন', 'out'],
    ['transfer:out', 'অন্য অ্যাকাউন্টে পাঠানো', 'out'],
    ['other:out', 'অন্যান্য খরচ/বের', 'out'],
];

/**
 * দিনের হিসাব — every money row of the period, newest first, in plain words. Almost all fill themselves (sales, dues,
 * supplier payments, salary…); the hand-written ones (আয় / খরচ) carry "বদলান": change the amount or remove, with a
 * reason (fin_editEntry → fin_edits). Today's row: whoever wrote it or the owner; older rows: the owner only.
 */
const ROW_BN = { sale: 'বিক্রি', collection: 'বাকি আদায়', income: 'অন্য আয়', supplier: 'সাপ্লায়ারকে', expense: 'খরচ', charge: 'বিকাশ/কার্ড চার্জ', refund: 'ফেরত', drawing: 'মালিক তুললেন', capital: 'মালিক দিলেন', transfer: 'অ্যাকাউন্ট বদল', other: 'অন্যান্য' };
const FIX_REASONS = ['ভুল টাকা লিখেছিলাম', 'দুবার লেখা হয়েছে', 'অন্য খাতে হবে', 'আসলে হয়নি'];
const FIX_REASONS_EN = ['Wrote the wrong amount', 'Written twice', 'Belongs to another head', 'Did not really happen'];
function EditEntrySheet({ kind, row, onClose }) {
    const { fin_editEntry, session, L } = useStore();
    const [amount, setAmount] = useState(String(row.amount));
    const [reason, setReason] = useState('');
    const owner = ['owner', 'co_owner', 'manager', 'general_manager', 'accountant'].includes(session?.role || 'owner');
    const me = session?.userName || 'Hasan Ali';
    const today = new Date(row.at).toDateString() === new Date().toDateString();
    const may = owner || (today && (row.by || row.addedBy) === me);
    const amt = parseFloat(amount) || 0;
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={`${kind === 'income' ? L('আয়', 'Income') : L('খরচ', 'Expense')} — ${row.head}`}
            subtitle={`${fmtDate(row.at)} · ${row.by || row.addedBy || ''}`}
            saveText={amt && amt !== row.amount ? `${L('বদলান', 'Save')} ${tk(amt)}` : L('বদলান', 'Save')}
            saveDisabled={!may || !amt || amt === row.amount || !reason}
            onSave={() => fin_editEntry(kind, row.id, { patch: { amount: amt }, reason })}
        >
            {may ? (
                <div className="space-y-4">
                    <Field label={L('ঠিক টাকা', 'Correct amount')}>
                        <MoneyInput value={amount} onChange={setAmount} autoFocus />
                    </Field>
                    <div>
                        <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কেন বদলাচ্ছেন?', 'Why?')}</div>
                        <ChipPick value={reason} onChange={setReason} options={FIX_REASONS.map((r, i) => ({ value: r, label: L(r, FIX_REASONS_EN[i]) }))} />
                        <p className="mt-1 text-xs text-muted">{L('কারণসহ মালিকের হিসাবে থেকে যাবে।', 'Kept with the reason for the owner.')}</p>
                    </div>
                    <Button
                        variant="ghost"
                        className="w-full text-rose-700"
                        disabled={!reason}
                        onClick={() => {
                            fin_editEntry(kind, row.id, { remove: true, reason });
                            onClose();
                        }}
                    >
                        <X className="h-4 w-4" /> {reason ? L('পুরোটা মুছে ফেলুন', 'Remove it') : L('মুছতে আগে কারণ বাছুন', 'Pick a reason to remove')}
                    </Button>
                </div>
            ) : (
                <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{L('আগের দিনের হিসাব শুধু মালিক বদলাতে পারেন — মালিককে বলুন।', 'Only the owner can change an older entry.')}</p>
            )}
        </FormDrawer>
    );
}

function IncomeSheet({ onClose }) {
    const { fin_addIncome, L } = useStore();
    const [category, setCategory] = useState('Incentive');
    const [amount, setAmount] = useState('');
    const [account, setAccount] = useState('cash');
    const [note, setNote] = useState('');
    const amt = parseFloat(amount) || 0;
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={L('আয় লিখুন', 'Add income')}
            subtitle={L('বিক্রি আর বাকি আদায় নিজে লেখা হয় — শুধু অন্য আয় এখানে', 'Sales and dues are automatic — only other income here')}
            dirty={!!amount || !!note.trim()}
            saveDisabled={!amt}
            saveText={`${L('লিখুন', 'Save')} ${amt ? tk(amt) : ''}`}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => fin_addIncome({ category, amount: amt, account, head: note })}
        >
            <div className="space-y-4">
                <Field label={L('টাকা', 'Amount')}>
                    <MoneyInput value={amount} onChange={setAmount} autoFocus />
                </Field>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কিসের আয়?', 'From what?')}</div>
                    <ChipPick value={category} onChange={setCategory} options={INCOME_CATEGORIES.map((c) => ({ value: c.value, label: c.bn }))} />
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কোথায় এল?', 'Received in')}</div>
                    <AccountPick value={account} onChange={setAccount} />
                </div>
                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: Square — মাসের ইনসেনটিভ', 'e.g. Square incentive')} />
                </Field>
            </div>
        </FormDrawer>
    );
}

// pharmacy ↔ pharmacy lending words (store keys stay English)
const P2P_BN = { credit: 'বাকিতে', borrow: 'ধার', sell: 'বিক্রি', reserve: 'রিজার্ভ', pending: 'অপেক্ষায়', credit_due: 'টাকা বাকি', return_pending: 'ফেরত বাকি' };
const P2P_EN = { credit: 'On credit', borrow: 'Borrowed', sell: 'Sold', reserve: 'Reserved', pending: 'Waiting', credit_due: 'Money due', return_pending: 'Return due' };

function DuesTab({ open, side, setSide }) {
    const myShop = shopOf(useStore()); // this shop's own name / phone (Settings → profile)
    const st = useStore();
    const { L, stk_doctorCredit = [], p2p = [], networkPharmacies = [], medicines, sales_sendSms, notify } = st;
    const rc = receivables(st);
    const pay = payables(st);
    const bucket = (b) => rc.filter((c) => c.bucket === b);
    const sum = (rows, f = (x) => x.due) => rows.reduce((a, x) => a + f(x), 0);
    const pharm = (id) => networkPharmacies.find((n) => n.id === id)?.name || id;
    const days14 = Array.from({ length: 14 }, (_, i) => dkey(addDays(today0(), i)));
    const overdue = pay.filter((p) => p.inDays < 0);
    const remind = (c) => {
        const text = dueSmsText(c, myShop.name); // the one due text (auto/AutoCards.js)
        // on the app → a free notice there; SMS only for someone off the app (SMS cost rule)
        if (shopAppByPhone(st, c.phone)) return notify(L(`${c.name}-এর অ্যাপে জানানো হলো — ফ্রি`, `Sent in ${c.name}'s app — free`));
        if (sales_sendSms) sales_sendSms({ to: c.name, phone: c.phone, kind: 'due', text });
        else notify(L(`SMS পাঠানো হয়েছে — ${c.name}`, `SMS sent — ${c.name}`));
    };

    return (
        <>
            <ChipPick className="mb-4" value={side} onChange={setSide} options={[{ value: 'receive', label: `${L('পাবো (কাস্টমার)', 'Receivable')} ${tk(sum(rc))}` }, { value: 'pay', label: `${L('দেবো (সাপ্লায়ার)', 'Payable')} ${tk(sum(pay, (p) => p.owe))}` }]} />

            {side === 'receive' && (
                <>
                    <div className="mb-4 grid grid-cols-3 gap-2">
                        {[['0-30', L('০–৩০ দিন', '0–30 d'), 'default'], ['31-60', L('৩১–৬০ দিন', '31–60 d'), 'amber'], ['60+', L('৬০+ দিন', '60+ d'), 'red']].map(([b, lbl, tone]) => (
                            <Stat key={b} label={lbl} value={tk(sum(bucket(b)))} hint={`${digits(bucket(b).length)} ${L('জন', 'people')}`} tone={tone} />
                        ))}
                    </div>
                    <div className="space-y-2">
                        {rc.map((c) => (
                            <Card key={c.id} className="p-3">
                                <div className="flex items-start gap-3">
                                    <div className="min-w-0 flex-1">
                                        <CustomerLink id={c.id} className="block font-medium">{c.name}</CustomerLink>
                                        <div className="text-xs text-muted">
                                            {c.phone} · {digits(c.days)} {L('দিন ধরে', 'days')} {c.limit ? `· ${L('সীমা', 'limit')} ${tk(c.limit)}` : ''}
                                        </div>
                                        {c.limit > 0 && c.due > c.limit && <Badge tone="red" className="mt-1">{L(`সীমা পার — ${tk(c.due - c.limit)} বেশি`, 'Over limit')}</Badge>}
                                    </div>
                                    <div className="text-right">
                                        <div className="text-lg font-semibold tabular-nums">{tk(c.due)}</div>
                                        <Badge tone={c.bucket === '0-30' ? 'slate' : c.bucket === '31-60' ? 'amber' : 'red'}>{digits(c.bucket)} {L('দিন', 'd')}</Badge>
                                    </div>
                                </div>
                                <div className="mt-2 grid grid-cols-2 gap-2">
                                    <Button variant="outline" onClick={() => remind(c)}>
                                        <MessageSquare className="h-4 w-4" /> {shopAppByPhone(st, c.phone) ? L('অ্যাপে মনে করান', 'Remind in app') : L('SMS-এ মনে করান', 'SMS reminder')}
                                    </Button>
                                    <Button onClick={() => open({ k: 'in', customerId: c.id })}>
                                        <ArrowDownLeft className="h-4 w-4" /> {L('জমা নিন', 'Collect')}
                                    </Button>
                                </div>
                            </Card>
                        ))}
                        {!rc.length && <EmptyState icon={Users} title={L('কারো কাছে বাকি নেই', 'No one owes you')} text={L('বাকিতে বিক্রি হলে এখানে দেখাবে।', 'Credit sales will show here.')} />}
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                        <DueCard icon={Stethoscope} title={L('ডাক্তার / চেম্বারের বাকি (পাবো)', 'Doctor / chamber credit')} total={stk_doctorCredit.reduce((a, d) => a + d.amount, 0)} rows={stk_doctorCredit.map((d) => ({ k: d.name, v: d.amount, s: L(`${fmtDate(d.since)} থেকে`, `since ${fmtDate(d.since)}`) }))} />
                        <DueCard
                            icon={Store}
                            title={L('ফার্মেসি ↔ ফার্মেসি লেনদেন', 'Pharmacy ↔ pharmacy (P2P)')}
                            total={p2p.reduce((a, x) => a + (x.amount || 0), 0)}
                            // only what is still open; lent / borrowed goods are owed back as goods, not taka
                            rows={p2p
                                .filter((x) => !['completed', 'done', 'settled', 'cancelled', 'declined'].includes(x.status) && x.type !== 'redirect')
                                .map((x) => {
                                    const weOwe = x.to === 'shifa';
                                    const goods = `${medicines.find((m) => m.id === x.medicineId)?.brand} × ${fmtQty(x.qty, x.unit)}`;
                                    const back = x.type === 'borrow' && !x.amount;
                                    return {
                                        k: `${pharm(weOwe ? x.from : x.to)} — ${back ? (weOwe ? L('মাল ফেরত দেবো', 'we return goods') : L('মাল ফেরত পাবো', 'goods to get back')) : weOwe ? L('আমরা দেবো', 'we owe') : L('আমরা পাবো', 'they owe')}`,
                                        v: x.amount,
                                        vText: back ? fmtQty(x.qty, x.unit) : null,
                                        s: `${goods} · ${L(P2P_BN[x.type], P2P_EN[x.type]) || statusLabel(x.type, L('bn', 'en'))} · ${L(P2P_BN[x.status], P2P_EN[x.status]) || statusLabel(x.status, L('bn', 'en'))}`,
                                    };
                                })}
                            link="/pharmacy/stock-network"
                        />
                    </div>
                </>
            )}

            {side === 'pay' && (
                <>
                    {overdue.length > 0 && (
                        <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                            {L(`${digits(overdue.length)}টি ইনভয়েসের তারিখ পার হয়েছে — মোট ${tk(sum(overdue, (p) => p.owe))}।`, `${overdue.length} invoices overdue.`)}
                        </div>
                    )}
                    <Card className="mb-4 p-3">
                        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                            <CalendarDays className="h-4 w-4 text-slate-400" /> {L('পেমেন্ট ক্যালেন্ডার (১৪ দিন)', 'Due calendar (14 days)')}
                        </div>
                        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
                            {days14.map((k, i) => {
                                const amt = pay.filter((p) => p.dueDate === k || (i === 0 && p.inDays < 0)).reduce((a, p) => a + p.owe, 0);
                                return (
                                    <div key={k} className={cx('w-16 shrink-0 rounded-xl p-2 text-center ring-1', amt ? (i === 0 ? 'bg-rose-50 ring-rose-200' : 'bg-amber-50 ring-amber-200') : 'bg-white ring-line')}>
                                        <div className="text-[11px] text-muted">{i === 0 ? L('আজ', 'Today') : bnDate(k)}</div>
                                        <div className={cx('mt-0.5 text-xs font-semibold tabular-nums', !amt && 'text-slate-300')}>{amt ? L(`${digits(Math.round(amt / 1000))} হা.`, `${Math.round(amt / 1000)}k`) : '—'}</div>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>
                    <div className="space-y-2">
                        {pay.map((p) => (
                            <Card key={p.id} className="p-3">
                                <div className="flex items-start gap-3">
                                    <div className="min-w-0 flex-1">
                                        <SupplierLink id={p.supplierId} className="block font-medium">{p.supplier}</SupplierLink>
                                        <div className="text-xs text-muted">
                                            {p.invoice} {p.at ? `· ${fmtDate(p.at)} · ${L('মোট', 'total')} ${tk(p.total)}` : ''}
                                        </div>
                                        <div className="mt-1">
                                            {p.inDays < 0 ? (
                                                <StatusBadge status="overdue" label={L(`${digits(-p.inDays)} দিন পার`, `${-p.inDays} days late`)} />
                                            ) : p.inDays === 0 ? (
                                                <StatusBadge status="due" label={L('আজ দিতে হবে', 'Due today')} />
                                            ) : (
                                                <Badge tone={p.inDays <= 7 ? 'amber' : 'slate'}>{L(`${bnDate(p.dueDate)} — ${digits(p.inDays)} দিন বাকি`, `due in ${p.inDays} d`)}</Badge>
                                            )}
                                        </div>
                                    </div>
                                    <div className="text-lg font-semibold tabular-nums">{tk(p.owe)}</div>
                                </div>
                                <Button className="mt-2 w-full" variant={p.inDays <= 0 ? 'primary' : 'outline'} onClick={() => open({ k: 'out', supplierId: p.supplierId, amount: p.owe, ref: p.invoice })}>
                                    <ArrowUpRight className="h-4 w-4" /> {L('টাকা দিন', 'Pay')}
                                </Button>
                            </Card>
                        ))}
                        {!pay.length && <EmptyState icon={Truck} title={L('সাপ্লায়ারের কোনো দেনা নেই', 'No supplier dues')} text={L('বাকিতে কেনা হলে এখানে তারিখসহ দেখাবে।', 'Credit purchases show here with due dates.')} />}
                    </div>
                </>
            )}
        </>
    );
}

function DueCard({ icon: Icon, title, total, rows, link }) {
    const { L } = useStore();
    return (
        <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold">
                    <Icon className="h-4 w-4 text-slate-400" /> {title}
                </span>
                <b className="tabular-nums text-amber-700">{taka(total)}</b>
            </div>
            {rows.length ? (
                <ul className="divide-y divide-line text-sm">
                    {rows.map((r, i) => (
                        <li key={i} className="flex items-start justify-between gap-2 py-1.5">
                            <div className="min-w-0">
                                <div className="truncate">{r.k}</div>
                                {r.s && <div className="text-xs text-muted">{r.s}</div>}
                            </div>
                            <span className="shrink-0 tabular-nums">{r.vText || taka(r.v)}</span>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-sm text-muted">{L('কোনো বাকি নেই', 'Nothing due')}</p>
            )}
            {link && (
                <LinkButton to={link} arrow className="mt-1">
                    {L('বিস্তারিত', 'Details')}
                </LinkButton>
            )}
        </Card>
    );
}

/* =================================================================== sheets */

function ReceiveSheet({ init, onClose }) {
    const { customers, receiveCustomerPayment, L } = useStore();
    const due = customers.filter((c) => c.due > 0);
    const [cid, setCid] = useState(init?.customerId ?? due[0]?.id ?? '');
    const c = customers.find((x) => x.id === Number(cid));
    const [amount, setAmount] = useState(c ? String(c.due) : '');
    const [method, setMethod] = useState('Cash');
    return (
        // FormDrawer: customer + amount + method.
        <FormDrawer
            open
            onClose={onClose}
            title={L('কাস্টমার থেকে জমা', 'Collect from customer')}
            saveDisabled={!c || !parseFloat(amount)}
            saveText={`${L('জমা নিন', 'Collect')} ${parseFloat(amount) ? tk(parseFloat(amount)) : ''}`}
            cancelText={L('বাতিল', 'Cancel')}
            // Same path as the counter / Customers page: due first, extra = advance, day close + account both see it.
            onSave={() => receiveCustomerPayment(c.id, parseFloat(amount), method, L('বাকি থেকে জমা', 'Due collected'))}
        >
            <div className="space-y-3">
                <Field label={L('কাস্টমার', 'Customer')} hint={c ? `${L('বাকি', 'Due')} ${taka(c.due)}` : L('কারো বাকি নেই', 'No dues')}>
                    <Select
                        value={cid}
                        onChange={(e) => {
                            setCid(e.target.value);
                            setAmount(String(customers.find((x) => x.id === Number(e.target.value))?.due || ''));
                        }}
                    >
                        {due.map((x) => (
                            <option key={x.id} value={x.id}>
                                {x.name} — {taka(x.due)}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label={L('টাকা', 'Amount')}>
                    <MoneyInput value={amount} onChange={setAmount} />
                </Field>
                <MethodPick value={method} onChange={setMethod} />
            </div>
        </FormDrawer>
    );
}

function PaySheet({ init, onClose }) {
    const { suppliers, stk_recordPayment, L } = useStore();
    const [sid, setSid] = useState(init?.supplierId ?? suppliers.find((s) => s.due > 0)?.id ?? suppliers[0]?.id);
    const [amount, setAmount] = useState(init?.amount ? String(init.amount) : '');
    const [method, setMethod] = useState('Bank');
    const [ref, setRef] = useState(init?.ref || '');
    const s = suppliers.find((x) => x.id === Number(sid));
    return (
        // FormDrawer: supplier + amount + method + ref.
        <FormDrawer
            open
            onClose={onClose}
            title={L('সাপ্লায়ারকে টাকা দিন', 'Pay supplier')}
            dirty={!!ref.trim() && ref !== (init?.ref || '')}
            saveDisabled={!parseFloat(amount)}
            saveText={`${L('টাকা দিন', 'Pay')} ${parseFloat(amount) ? tk(parseFloat(amount)) : ''}`}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => stk_recordPayment({ dir: 'out', partyType: 'supplier', partyId: s.id, amount: parseFloat(amount), method, ref })}
        >
            <div className="space-y-3">
                <Field label={L('সাপ্লায়ার', 'Supplier')} hint={`${L('দেনা', 'Due')} ${taka(s.due)} — ${L('এটা খরচ নয়, আগের দেনা শোধ', 'settles a due, not an expense')}`}>
                    <Select value={sid} onChange={(e) => setSid(e.target.value)}>
                        {suppliers.map((x) => (
                            <option key={x.id} value={x.id}>
                                {x.name} — {taka(x.due)}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label={L('টাকা', 'Amount')}>
                    <MoneyInput value={amount} onChange={setAmount} />
                </Field>
                <MethodPick value={method} onChange={setMethod} />
                <Field label={L('রেফারেন্স / লেনদেন নং (ঐচ্ছিক)', 'Ref / Txn ID (optional)')}>
                    <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={L('যেমন বিকাশ TrxID', 'e.g. bKash TrxID')} />
                </Field>
            </div>
        </FormDrawer>
    );
}

function ExpenseSheet({ onClose }) {
    const { fin_addExpense, fin_saveRecurring, fin_settings, session, L } = useStore();
    const [category, setCategory] = useState('Other');
    const [amount, setAmount] = useState('');
    const [account, setAccount] = useState('cash');
    const [note, setNote] = useState('');
    const [receipt, setReceipt] = useState(null);
    const [monthly, setMonthly] = useState(false);
    const isOwner = ['owner', 'co_owner', 'manager', 'general_manager', 'accountant'].includes(session?.role || 'owner');
    const amt = parseFloat(amount) || 0;
    const needsApproval = !isOwner && amt > (fin_settings?.approvalLimit ?? 500);
    return (
        // FormDrawer: short add form (UI_PATTERNS — expense).
        <FormDrawer
            open
            onClose={onClose}
            title={L('খরচ যোগ', 'Add expense')}
            dirty={!!amount || !!note.trim() || !!receipt}
            saveDisabled={!amt}
            saveText={`${needsApproval ? L('অনুমোদনের জন্য পাঠান', 'Send for approval') : L('সেভ করুন', 'Save')} ${amt ? tk(amt) : ''}`}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => {
                fin_addExpense({ category, amount: amt, account, note, head: note || catBn(category), receipt });
                if (monthly) fin_saveRecurring({ head: note || catBn(category), category, amount: amt, account, outletId: 'main', day: new Date().getDate(), mode: 'confirm' });
            }}
        >
            <div className="space-y-4">
                <Field label={L('টাকা', 'Amount')}>
                    <MoneyInput value={amount} onChange={setAmount} autoFocus />
                </Field>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কিসের খরচ?', 'What for?')}</div>
                    <ChipPick value={category} onChange={setCategory} options={EXPENSE_CATEGORIES.map((c) => ({ value: c.value, label: c.bn }))} />
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কোথা থেকে দিলেন?', 'Paid from')}</div>
                    <AccountPick value={account} onChange={setAccount} />
                </div>
                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: DESCO বিল অক্টোবর', 'e.g. DESCO bill October')} />
                </Field>
                <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line px-3 py-2 text-sm">
                    <Camera className="h-5 w-5 text-slate-400" />
                    <span className="flex-1">{receipt ? `📎 ${receipt}` : L('রসিদের ছবি তুলুন (ঐচ্ছিক)', 'Receipt photo (optional)')}</span>
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setReceipt(e.target.files?.[0]?.name || null)} />
                </label>
                <CheckRow checked={monthly} onChange={(on) => setMonthly(on)} label={L('প্রতি মাসে এই খরচ হয়', 'This repeats every month')} hint={L('নিয়মিত খরচ হিসেবে মনে রাখবে', 'Saves it as a recurring expense')} />
                {needsApproval && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{L(`${tk(fin_settings?.approvalLimit ?? 500)}-এর বেশি খরচ মালিকের অনুমোদন লাগবে। টাকা ${accBn(account)} থেকে বের হিসেবে ধরা হবে।`, 'Above the limit, the owner must approve.')}</p>}
            </div>
        </FormDrawer>
    );
}

function TransferSheet({ onClose }) {
    const { fin_transfer, L } = useStore();
    const [from, setFrom] = useState('cash');
    const [to, setTo] = useState('bank');
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    return (
        // FormDrawer: from / to / amount / note.
        <FormDrawer
            open
            onClose={onClose}
            title={L('এক অ্যাকাউন্ট থেকে আরেকটিতে', 'Transfer between accounts')}
            dirty={!!amount || !!note.trim()}
            saveDisabled={!parseFloat(amount) || from === to}
            saveText={L('ট্রান্সফার করুন', 'Transfer')}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => fin_transfer({ from, to, amount: parseFloat(amount), note })}
        >
            <div className="space-y-4">
                <p className="text-sm text-muted">{L('যেমন দিন শেষে ক্যাশ ব্যাংকে জমা, বা bKash থেকে ব্যাংকে। এটা আয়ও না, খরচও না।', 'E.g. depositing cash in the bank. Not income, not expense.')}</p>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কোথা থেকে', 'From')}</div>
                    <AccountPick value={from} onChange={setFrom} />
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কোথায়', 'To')}</div>
                    <AccountPick value={to} onChange={setTo} exclude={from} />
                </div>
                <Field label={L('টাকা', 'Amount')}>
                    <MoneyInput value={amount} onChange={setAmount} />
                </Field>
                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                    <Input value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
            </div>
        </FormDrawer>
    );
}

function OwnerSheet({ type, onClose }) {
    const { fin_ownerEntry, L } = useStore();
    const [account, setAccount] = useState(type === 'capital' ? 'bank' : 'cash');
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const [category, setCategory] = useState('home');
    const cap = type === 'capital';
    return (
        // Modal (money): owner capital / drawing — must be finished or cancelled; outside click does not close.
        <Modal
            open
            onClose={onClose}
            mobile="sheet"
            dirty={!!amount || !!note.trim()}
            title={cap ? L('মালিক ব্যবসায় টাকা দিলেন', 'Owner adds money (capital)') : L('মালিক নিজের জন্য টাকা তুললেন', 'Owner takes money (drawings)')}
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" size="lg" className="flex-1" onClick={() => closeIfClean(!!amount || !!note.trim(), onClose)}>
                        {L('বাতিল', 'Cancel')}
                    </Button>
                    <Button
                        size="lg"
                        className="flex-[2]"
                        disabled={!parseFloat(amount)}
                        onClick={() => {
                            fin_ownerEntry({ type, account, amount: parseFloat(amount), note, category });
                            onClose();
                        }}
                    >
                        {L('সেভ করুন', 'Save')} {parseFloat(amount) ? tk(parseFloat(amount)) : ''}
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
                    {cap ? L('মালিকের নিজের টাকা ব্যবসায় দিলে সেটা বিক্রি বা আয় নয় — লাভে যোগ হবে না।', 'Owner money is not income.') : L('বাসার খরচ বা নিজের জন্য তোলা টাকা দোকানের খরচ নয় — লাভ থেকে বাদ যাবে না, আলাদা দেখাবে।', 'Drawings are not a shop expense.')}
                </p>
                <Field label={L('টাকা', 'Amount')}>
                    <MoneyInput value={amount} onChange={setAmount} autoFocus />
                </Field>
                {!cap && (
                    <div>
                        <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('খাত', 'Purpose')}</div>
                        <ChipPick value={category} onChange={setCategory} options={DRAW_CATEGORIES.map((c) => ({ value: c.value, label: c.bn }))} />
                    </div>
                )}
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{cap ? L('কোন অ্যাকাউন্টে', 'Into') : L('কোন অ্যাকাউন্ট থেকে', 'From')}</div>
                    <AccountPick value={account} onChange={setAccount} />
                </div>
                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={cap ? L('যেমন: নতুন ফ্রিজের জন্য', 'e.g. for a new fridge') : L('যেমন: বাসা ভাড়া', 'e.g. house rent')} />
                </Field>
            </div>
        </Modal>
    );
}

const T0 = { head: '', category: 'Rent', amount: '', account: 'bank', outletId: 'main', day: 1, mode: 'confirm' };

function RecurringSheet({ init, onClose }) {
    const { fin_saveRecurring, stk_outlets = [], L } = useStore();
    const [t, setT] = useState(init || T0);
    const set = (k, v) => setT({ ...t, [k]: v });
    return (
        // FormDrawer: recurring template (name, amount, day, category, account, outlet, mode).
        <FormDrawer
            open
            onClose={onClose}
            title={init ? L('নিয়মিত খরচ বদলান', 'Edit recurring expense') : L('নতুন নিয়মিত খরচ', 'New recurring expense')}
            dirty={JSON.stringify(t) !== JSON.stringify(init || T0)}
            saveDisabled={!parseFloat(t.amount)}
            saveText={L('সেভ করুন', 'Save')}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => fin_saveRecurring({ ...t, amount: parseFloat(t.amount), day: Math.min(28, Math.max(1, Number(t.day) || 1)), head: t.head || catBn(t.category) })}
        >
            <div className="space-y-4">
                <Field label={L('নাম', 'Name')}>
                    <Input value={t.head} onChange={(e) => set('head', e.target.value)} placeholder={L('যেমন: দোকান ভাড়া', 'e.g. shop rent')} />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                    <Field label={L('টাকা', 'Amount')}>
                        <MoneyInput value={String(t.amount)} onChange={(v) => set('amount', v)} />
                    </Field>
                    <Field label={L('প্রতি মাসের কত তারিখ', 'Day of month')}>
                        <Input inputMode="numeric" value={t.day} onChange={(e) => set('day', e.target.value.replace(/\D/g, ''))} />
                    </Field>
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('খাত', 'Category')}</div>
                    <ChipPick value={t.category} onChange={(v) => set('category', v)} options={EXPENSE_CATEGORIES.map((c) => ({ value: c.value, label: c.bn }))} />
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কোথা থেকে দেবেন', 'Paid from')}</div>
                    <AccountPick value={t.account} onChange={(v) => set('account', v)} />
                </div>
                {stk_outlets.length > 1 && <Field label={L('আউটলেট', 'Outlet')}>
                    <Select value={t.outletId} onChange={(e) => set('outletId', e.target.value)}>
                        {stk_outlets.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.name}
                            </option>
                        ))}
                    </Select>
                </Field>}
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('তারিখ এলে', 'When due')}</div>
                    <ChipPick value={t.mode} onChange={(v) => set('mode', v)} options={[{ value: 'confirm', label: L('আমাকে জিজ্ঞেস করবে', 'Ask me to confirm') }, { value: 'auto', label: L('নিজে থেকে যোগ হবে', 'Add automatically') }]} />
                </div>
            </div>
        </FormDrawer>
    );
}

function MethodPick({ value, onChange }) {
    const { L } = useStore();
    return (
        <div>
            <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('মাধ্যম', 'Method')}</div>
            <AccountPick value={value} onChange={onChange} />
        </div>
    );
}
