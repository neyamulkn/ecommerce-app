// হিসাব (Finance) — the owner views placed in Finance.jsx tabs: ব্যালান্স শিট = PositionView, লেনদেন = TimelineView,
// মাস শেষ = MonthView, হিসাবরক্ষকের খাতা = BooksView (link under মাস শেষ, permission only). All read the double-entry book (F_ledger.js).
//   এখন কোথায়   what the business owns / owes, its total worth, and how that came about (proof line)
//   মাসের হিসাব  month-end page of the khata: checklist before closing, sales / buying / costs / profit, start → end,
//               why profit ≠ cash, গরমিল (day-close shortages, bank / bKash not matching) with reasons, close + WhatsApp
//   টাইমলাইন    every event in plain Bangla: where the money came from and where it went; tap → full detail
//   খাতা        accountant door (permission `pharmacy-finance-books`): trial balance + one account's ledger
// Plus the two forms the app cannot fill by itself: loan (take / repay) and a shop asset bought.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    ArrowDownLeft, ArrowUpRight, CheckCircle2, AlertTriangle, ChevronRight, Scale, Download, Minus, Circle, Lock, Share2, Printer,
    ShoppingCart, CalendarCheck, Package, Undo2, HandCoins, Truck, Receipt, ArrowLeftRight, PiggyBank, Building2, Armchair, Percent, Users, Banknote, BookOpen,
} from 'lucide-react';
import { useStore } from '../../../mock/store';
import { balancesOf } from '../../../lib/ledger/core';
import { Badge, Button, Card, Field, Input, SubTabs, ChoiceMenu, EmptyState, LinkButton, FormDrawer, Select, DetailDrawer, ActionMenu, confirmAsk, Drawer, InfoButton } from '../../../ui/kit';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../../lib/useLocalTable';
import { cx, digits, fmtDate, fmtTime } from '../../../lib/format';
import useCan from '../../../lib/useCan';
import { ACCOUNTS, DRAW_CATEGORIES, CHECK_REASONS } from '../../../mock/slices/finance';
import { shopOf } from '../../../lib/shop';
import { bookOf, positionOf, timeline, explainEntry, moneyMove, moneyPath, trialBalance, accountRows, GROUPS, KIND, TIMELINE_TYPES, monthReport, monthText, monthKey, monthBn, SHORT_REASONS } from '../F_ledger';
import { fromKey, dkey, today0, addDays, bnDate as rawBnDate, downloadCsv, balances } from '../F_engine';
import { tk, ChipPick, MoneyInput, AccountPick } from '../F_ui';

const bnDate = (k) => digits(rawBnDate(k));
const monthStart = (back = 0) => {
    const t = today0();
    return dkey(new Date(t.getFullYear(), t.getMonth() - back, 1));
};
const monthEnd = (back = 0) => {
    const t = today0();
    return back ? dkey(new Date(t.getFullYear(), t.getMonth() - back + 1, 0)) : dkey(t);
};
function periodRange(p, start) {
    const t = dkey(today0());
    if (p === 'today') return { from: t, to: t };
    if (p === '7') return { from: dkey(addDays(today0(), -6)), to: t };
    if (p === 'last_month') return { from: monthStart(1), to: monthEnd(1) };
    if (p === 'all') return { from: start, to: t };
    return { from: monthStart(0), to: t };
}

/* =================================================================== এখন কোথায় */

// Level 0 (progressive-detail.md): today's money path first, the worth as ONE tappable line; the full balance sheet,
// "how it came about" and drawings open in a drawer. Nothing removed — only moved one tap away.
export function PositionView({ goTimeline, onAccount, onAccounts }) {
    const st = useStore();
    const { L } = st;
    const pos = useMemo(() => positionOf(st), [st]);
    const [worth, setWorth] = useState(false);
    const tookTooMuch = pos.story.drawings > Math.max(0, pos.story.profit) && pos.story.drawings > 0;
    return (
        <div className="space-y-4">
            <MoneyPathCard start={pos.start} goTimeline={goTimeline} />

            <button type="button" onClick={() => setWorth(true)} className="press group flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-card ring-1 ring-line transition hover:ring-brand-300">
                <Scale className="h-6 w-6 shrink-0 text-brand-700" />
                <span className="min-w-0 flex-1">
                    <span className="block text-sm text-muted">{L('ব্যবসার মোট ভ্যালু', 'Business worth')}</span>
                    <span className="block text-xl font-semibold tabular-nums">{tk(pos.net)}</span>
                    <span className="block truncate text-xs text-muted">
                        {L('যা আছে', 'Owns')} {tk(pos.ownsTotal)} − {L('যা দেবো', 'Owes')} {tk(pos.owesTotal)}
                    </span>
                </span>
                <span className="flex shrink-0 items-center gap-0.5 text-sm font-medium text-brand-700">
                    {L('ডিটেইলস', 'Details')} <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </span>
            </button>
            {/* never hidden: books not matching, or taking out more than the profit */}
            {!pos.ok && (
                <p className="flex gap-1.5 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {L('হিসাবে গরমিল — হিসাবরক্ষকের খাতা দেখুন', 'Books do not balance')}
                </p>
            )}
            {tookTooMuch && (
                <p className="flex gap-1.5 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {L('এই সময়ে লাভের চেয়ে বেশি তুলেছেন — ব্যবসার টাকা কমছে।', 'You took out more than the profit.')}
                </p>
            )}
            {worth && <WorthDrawer pos={pos} onClose={() => setWorth(false)} onAccount={onAccount} onAccounts={onAccounts} />}
        </div>
    );
}

/** টাকা কোথায় আছে — cash / bank / bKash one row each, tap → that account's entries. Opened from the "মোট টাকা" card. */
export function MoneyWhereDrawer({ onClose, onAccount, onAccounts }) {
    const st = useStore();
    const { L } = st;
    const pos = useMemo(() => positionOf(st), [st]);
    const money = pos.owns.find((x) => x.key === 'money');
    const parts = money?.parts?.length ? money.parts : money ? [money] : [];
    return (
        <DetailDrawer
            open
            onClose={onClose}
            title={L('ক্যাশ ও অ্যাকাউন্ট ব্যালান্স', 'Cash & account balances')}
            hero={<div className="text-3xl font-semibold tabular-nums">{tk(money?.amount || 0)}</div>}
            sections={[
                {
                    key: 'acc',
                    title: L('অ্যাকাউন্টে ট্যাপ করলে লেনদেন দেখাবে', 'Tap an account for its entries'),
                    content: (
                        <ul className="divide-y divide-line">
                            {parts.map((p) => (
                                <li key={p.label}>
                                    <button type="button" disabled={!p.code} onClick={() => (onAccount(p.code), onClose())} className="flex min-h-12 w-full items-center gap-2 text-left hover:bg-slate-50">
                                        <span className="min-w-0 flex-1 truncate">{p.label}</span>
                                        <span className="shrink-0 font-semibold tabular-nums">{tk(p.amount)}</span>
                                        {p.code && <ChevronRight className="h-4 w-4 shrink-0 text-muted" />}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ),
                },
            ]}
        >
            {onAccounts && (
                <LinkButton onClick={onAccounts} arrow>
                    {L('অ্যাকাউন্ট যোগ / বদল', 'Add / change accounts')}
                </LinkButton>
            )}
        </DetailDrawer>
    );
}

function WorthDrawer({ pos, onClose, onAccount, onAccounts }) {
    const { L } = useStore();
    const [open, setOpen] = useState('');
    const [tab, setTab] = useState('now');
    return (
        <DetailDrawer
            open
            wide
            onClose={onClose}
            title={L('ব্যবসার মোট ভ্যালু', 'Business worth')}
            hero={
                <div>
                    <div className="text-3xl font-semibold tabular-nums">{tk(pos.net)}</div>
                    <div className={cx('mt-2 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-medium', pos.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}>
                        {pos.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                        {pos.ok ? L('হিসাব মিলেছে', 'Books balance') : L('হিসাবে গরমিল', 'Books do not balance')}
                    </div>
                </div>
            }
        >
            <SubTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'now', label: L('যা আছে · যা দেবো', 'Owns · owes') },
                    { value: 'how', label: L('কীভাবে হলো', 'How it came about') },
                ]}
            />
            {tab === 'now' && (
            <div className="grid gap-4">
                <Card className="p-4">
                    <h3 className="mb-2 font-semibold">{L('যা আছে', 'What the business has')}</h3>
                    <ul className="divide-y divide-line">
                        {pos.owns.map((x) => (
                            <PosRow key={x.key} x={x} open={open === x.key} onToggle={() => setOpen(open === x.key ? '' : x.key)} onPart={onAccount} onAccounts={onAccounts} />
                        ))}
                    </ul>
                    <div className="mt-2 flex justify-between border-t border-line pt-2 font-semibold">
                        <span>{L('মোট', 'Total')}</span>
                        <span className="tabular-nums">{tk(pos.ownsTotal)}</span>
                    </div>
                </Card>
                <Card className="p-4">
                    <h3 className="mb-2 font-semibold">{L('যা দেবো', 'What the business owes')}</h3>
                    <ul className="divide-y divide-line">
                        {pos.owes.map((x) => (
                            <PosRow key={x.key} x={x} open={open === x.key} onToggle={() => setOpen(open === x.key ? '' : x.key)} owe />
                        ))}
                    </ul>
                    <div className="mt-2 flex justify-between border-t border-line pt-2 font-semibold">
                        <span>{L('মোট', 'Total')}</span>
                        <span className="tabular-nums">{tk(pos.owesTotal)}</span>
                    </div>
                </Card>
            </div>
            )}

            {/* how the worth came about — the owner's own money story */}
            {tab === 'how' && (
            <Card className="p-4">
                <h3 className="mb-1 font-semibold">{L('এই ভ্যালু কীভাবে হলো', 'How it came about')}</h3>
                <p className="mb-3 text-xs text-muted">{L(`খাতা শুরু ${bnDate(pos.start)} থেকে`, `Since the books started on ${pos.start}`)}</p>
                <ul className="space-y-1.5 text-sm">
                    <StoryRow label={L(`খাতা শুরুর দিনে (${bnDate(pos.start)}) ব্যবসায় আপনার অংশ`, 'Your share on the first day')} value={pos.story.opening} />
                    <StoryRow sign="+" label={L('এরপর আপনি ব্যবসায় দিলেন', 'You put in')} value={pos.story.capital} />
                    <StoryRow sign={pos.story.profit < 0 ? '−' : '+'} label={L('ব্যবসার লাভ (বিক্রি − কেনা দাম − খরচ − ক্ষতি)', 'Business profit')} value={Math.abs(pos.story.profit)} tone={pos.story.profit < 0 ? 'text-rose-700' : 'text-emerald-700'} />
                    <StoryRow sign="−" label={L('আপনি নিজের জন্য তুললেন', 'You took out')} value={pos.story.drawings} tone="text-violet-700" />
                    <li className="flex justify-between gap-2 border-t border-line pt-2 font-semibold">
                        <span>= {L('ব্যবসার মোট ভ্যালু', 'Business worth')}</span>
                        <span className="tabular-nums">{tk(pos.proof)}</span>
                    </li>
                </ul>
                {pos.drawByKind.length > 0 && (
                    <div className="mt-3 rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
                        <div className="mb-1 font-medium">{L('যে কাজে তুলেছেন', 'Taken out for')}</div>
                        {pos.drawByKind.map((d) => (
                            <div key={d.label} className="flex justify-between gap-2">
                                <span className="min-w-0 truncate">{d.label}</span>
                                <span className="shrink-0 tabular-nums">{tk(d.amount)}</span>
                            </div>
                        ))}
                        <div className="mt-1 text-xs">{L('এগুলো দোকানের খরচ নয় — লাভ থেকে বাদ যায়নি, আলাদা দেখানো হলো।', 'Not shop expenses — shown apart from profit.')}</div>
                    </div>
                )}
            </Card>
            )}
            <p className="text-xs text-muted">{L('মনে রাখুন: লাভ মানে হাতে টাকা নয় — ওষুধ কেনা টাকা স্টকে থাকে, বাকিতে বিক্রির টাকা কাস্টমারের কাছে।', 'Profit is not cash: purchases sit in stock, credit sales sit with customers.')}</p>
        </DetailDrawer>
    );
}

function PosRow({ x, open, onToggle, owe, onPart, onAccounts }) {
    const { L } = useStore();
    const hasParts = x.parts?.length > 1;
    const body = (
        <>
            <div className="min-w-0 flex-1">
                <div className={cx('text-sm', x.warn && Math.abs(x.amount) >= 1 && 'text-amber-800')}>{x.label}</div>
                {x.hint && <div className="truncate text-xs text-muted">{digits(x.hint)}</div>}
            </div>
            <div className={cx('shrink-0 font-semibold tabular-nums', owe && 'text-rose-700')}>{tk(x.amount)}</div>
            {(hasParts || x.to) && <ChevronRight className={cx('h-4 w-4 shrink-0 text-muted transition', hasParts && open && 'rotate-90')} />}
        </>
    );
    return (
        <li className="py-2">
            {hasParts ? (
                <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-11 w-full items-center gap-2 text-left">
                    {body}
                </button>
            ) : x.to ? (
                <Link to={x.to} className="flex min-h-11 items-center gap-2">
                    {body}
                </Link>
            ) : (
                <div className="flex min-h-11 items-center gap-2">{body}</div>
            )}
            {hasParts && open && (
                <ul className="mb-1 ml-3 mt-1 space-y-1 border-l-2 border-line pl-3 text-sm">
                    {x.parts.map((p) => (
                        <li key={p.label}>
                            {p.code && onPart ? (
                                <button type="button" onClick={() => onPart(p.code)} className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg text-left hover:bg-slate-50">
                                    <span className="min-w-0 truncate text-muted">{p.label}</span>
                                    <span className="flex shrink-0 items-center gap-1 tabular-nums">
                                        {tk(p.amount)} <ChevronRight className="h-3.5 w-3.5 text-muted" />
                                    </span>
                                </button>
                            ) : (
                                <span className="flex justify-between gap-2">
                                    <span className="min-w-0 truncate text-muted">{p.label}</span>
                                    <span className="shrink-0 tabular-nums">{tk(p.amount)}</span>
                                </span>
                            )}
                        </li>
                    ))}
                    {x.key === 'money' && onAccounts && (
                        <li>
                            <LinkButton onClick={onAccounts} arrow>
                                {L('অ্যাকাউন্ট যোগ / বদল', 'Add / change accounts')}
                            </LinkButton>
                        </li>
                    )}
                    {x.to && (
                        <li>
                            <LinkButton to={x.to} arrow>
                                {L('বিস্তারিত', 'Details')}
                            </LinkButton>
                        </li>
                    )}
                </ul>
            )}
        </li>
    );
}

function StoryRow({ label, value, sign, tone }) {
    return (
        <li className="flex justify-between gap-2">
            <span className="min-w-0">
                {sign && <span className="mr-1 inline-block w-3 text-center font-semibold">{sign}</span>}
                {label}
            </span>
            <span className={cx('shrink-0 tabular-nums', tone)}>{tk(value)}</span>
        </li>
    );
}

/** টাকার পথ — money in by source, money out by use, opening → closing (own-account transfers left out). */
function MoneyPathCard({ start, goTimeline }) {
    const st = useStore();
    const { L } = st;
    const [p, setP] = useState('today');
    const [all, setAll] = useState(false); // top 3 per side; the rest behind "আরও N টা"
    const r = periodRange(p, start);
    const path = useMemo(() => moneyPath(bookOf(st), r), [st, r.from, r.to]); // eslint-disable-line react-hooks/exhaustive-deps
    const max = Math.max(1, ...path.ins.map((x) => x.amount), ...path.outs.map((x) => x.amount));
    const hidden = Math.max(0, path.ins.length - 3) + Math.max(0, path.outs.length - 3);
    const Col = ({ title, rows, tone, total }) => (
        <div>
            <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="text-sm font-medium">{title}</span>
                <span className={cx('text-sm font-semibold tabular-nums', tone === 'in' ? 'text-emerald-700' : 'text-rose-700')}>{tk(total)}</span>
            </div>
            <ul className="space-y-2">
                {(all ? rows : rows.slice(0, 3)).map((x) => (
                    <li key={x.label} className="text-sm">
                        <div className="mb-0.5 flex justify-between gap-2">
                            <span className="min-w-0 truncate">{x.label}</span>
                            <span className="shrink-0 tabular-nums">{tk(x.amount)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div className={cx('h-full rounded-full', tone === 'in' ? 'bg-emerald-500' : 'bg-rose-400')} style={{ width: `${(x.amount / max) * 100}%` }} />
                        </div>
                    </li>
                ))}
                {!rows.length && <li className="text-sm text-muted">{L('কিছু নেই', 'Nothing')}</li>}
            </ul>
        </div>
    );
    return (
        <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{L('ক্যাশ ইন / ক্যাশ আউট', 'Cash in / cash out')}</h3>
                <ChoiceMenu
                    value={p}
                    onChange={setP}
                    options={[
                        { value: 'today', label: L('আজ', 'Today') },
                        { value: 'month', label: L('এই মাস', 'This month') },
                        { value: 'last_month', label: L('গত মাস', 'Last month') },
                        { value: '7', label: L('৭ দিন', '7 days') },
                        { value: 'all', label: L('খাতা শুরু থেকে', 'Since start') },
                    ]}
                />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
                <Col title={L('টাকা এলো', 'Came in')} rows={path.ins} tone="in" total={path.tIn} />
                <Col title={L('টাকা গেলো', 'Went out')} rows={path.outs} tone="out" total={path.tOut} />
            </div>
            {(hidden > 0 || all) && (
                <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="mt-3 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand-700">
                    {all ? L('কম দেখুন', 'Show less') : L(`আরও ${digits(hidden)}টা দেখুন`, `${hidden} more`)}
                    <ChevronRight className={cx('h-4 w-4 transition', all ? '-rotate-90' : 'rotate-90')} />
                </button>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                <span className="text-muted">{L('শুরুতে ছিল', 'Opening')}</span>
                <span className="font-medium tabular-nums">{tk(path.opening)}</span>
                <span className="text-emerald-700">+ {tk(path.tIn)}</span>
                <span className="text-rose-700">− {tk(path.tOut)}</span>
                <span>=</span>
                <span className="font-semibold tabular-nums">{tk(path.closing)}</span>
                <span className="text-muted">{L('(ক্যাশ + ব্যাংক + মোবাইল)', '(cash + bank + mobile)')}</span>
            </div>
            <LinkButton className="mt-2" arrow onClick={goTimeline}>
                {L('প্রতিটা লেনদেন টাইমলাইনে দেখুন', 'See every entry in the timeline')}
            </LinkButton>
        </Card>
    );
}

/* =================================================================== মাসের হিসাব */

export function MonthView({ open, onBooks }) {
    const st = useStore();
    const { L, fin_explainShort, fin_closeMonth } = st;
    const [month, setMonth] = useState(() => (Number(dkey(today0()).slice(8)) <= 7 ? monthKey(1) : monthKey(0))); // first week → last month (closing time)
    const rep = useMemo(() => monthReport(st, month), [st, month]);
    const shop = shopOf(st);
    const text = monthText(rep, shop?.name);
    const p = rep.pnl;
    const startCash = rep.accounts.reduce((a, x) => a + x.start, 0);
    const endCash = rep.accounts.reduce((a, x) => a + x.end, 0);
    const [okOpen, setOkOpen] = useState(false);
    const [cashOpen, setCashOpen] = useState(false);
    const doClose = async () => {
        const ok = await confirmAsk({ title: L(`${monthBn(month)}-এর হিসাব বন্ধ করবেন?`, 'Close this month?'), body: L('বন্ধের পরে এই মাসের পুরনো লেখা বদলানো যাবে না। ভুল পেলে আজকের তারিখে নতুন লেখা দিতে হবে।', 'Rows in a closed month cannot be changed.'), confirmText: L('হ্যাঁ, মাস বন্ধ করুন', 'Close month') });
        if (ok) fin_closeMonth({ month, label: monthBn(month), summary: { sales: Math.round(p.net), profit: Math.round(p.netOp), expenses: Math.round(p.expenses.total), cashEnd: Math.round(endCash), gormil: Math.round(rep.gormilTotal) } });
    };
    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <ChoiceMenu label={L('মাস', 'Month')} value={month} onChange={setMonth} options={[0, 1, 2, 3].map((b) => ({ value: monthKey(b), label: monthBn(monthKey(b)) }))} />
                {rep.closed ? (
                    <Badge tone="slate">
                        <Lock className="mr-1 inline h-3 w-3" />
                        {L(`বন্ধ — ${fmtDate(rep.closed.at)}`, 'Closed')}
                    </Badge>
                ) : (
                    !rep.done && <Badge tone="amber">{L('মাস চলছে', 'Month running')}</Badge>
                )}
            </div>
            {rep.beforeBooks && <p className="text-xs text-muted">{L(`খাতা শুরু ${bnDate(rep.r.from)} — এর আগের দিন এই পেজে নেই।`, 'Days before the books started are not on this page.')}</p>}

            {/* 1 — checklist before closing: each line is one manual khata step */}
            {!rep.closed && (
                <Card className="p-4">
                    <h3 className="mb-2 font-semibold">{rep.done ? L('মাস বন্ধের আগে দেখুন', 'Before closing the month') : L('মাস শেষে যা দেখতে হবে', 'For month end')}</h3>
                    {/* only the lines that still need work; finished ones fold into one ✓ line */}
                    {rep.checklist.some((c) => c.ok) && (
                        <button type="button" onClick={() => setOkOpen(!okOpen)} aria-expanded={okOpen} className="mb-1 flex min-h-9 items-center gap-1.5 text-sm text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" /> {L(`${digits(rep.checklist.filter((c) => c.ok).length)}টা ঠিক আছে`, `${rep.checklist.filter((c) => c.ok).length} done`)}
                            <ChevronRight className={cx('h-4 w-4 transition', okOpen ? '-rotate-90' : 'rotate-90')} />
                        </button>
                    )}
                    <ul className="space-y-1">
                        {rep.checklist.filter((c) => okOpen || !c.ok).map((c) => {
                            const icon = c.ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /> : c.optional && !c.soft ? <Circle className="h-5 w-5 shrink-0 text-slate-400" /> : <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />;
                            const body = (
                                <>
                                    {icon}
                                    <span className={cx('min-w-0 flex-1 text-sm', !c.ok && !c.optional && 'text-amber-900')}>{digits(c.text)}</span>
                                    {!c.ok && <ChevronRight className="h-4 w-4 shrink-0 text-muted" />}
                                </>
                            );
                            if (c.ok) return <li key={c.key} className="flex min-h-10 items-center gap-2">{body}</li>;
                            if (c.to) return <li key={c.key}><Link to={c.to} className="flex min-h-11 items-center gap-2 rounded-lg hover:bg-slate-50">{body}</Link></li>;
                            const act = c.action === 'check' ? () => open?.({ k: 'check', account: c.account }) : () => document.getElementById('month-gormil')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            return <li key={c.key}><button type="button" onClick={act} className="flex min-h-11 w-full items-center gap-2 rounded-lg text-left hover:bg-slate-50">{body}</button></li>;
                        })}
                    </ul>
                </Card>
            )}

            {/* 2 — the month in four numbers, like the last page of the khata */}
            <Card className="p-4">
                <h3 className="mb-3 font-semibold">{L(`${monthBn(month)} — এক নজরে${(st.stk_outlets || []).length > 1 ? " (সব আউটলেট মিলিয়ে)" : ""}`, "The month at a glance")}</h3>
                <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <MonthStat label={L('বিক্রি', 'Sales')} value={p.net} sub={L(`টাকায় ${tk(rep.sales.money)} · বাকিতে ${tk(rep.sales.due)}`, `Paid ${tk(rep.sales.money)} · on credit ${tk(rep.sales.due)}`)} />
                    <MonthStat label={L('মাল কেনা', 'Bought')} value={rep.bought.total} sub={L(`সাপ্লায়ারকে দিলাম ${tk(rep.bought.paid)}`, `Paid to suppliers ${tk(rep.bought.paid)}`)} />
                    <MonthStat label={L('দোকানের খরচ', 'Shop costs')} value={p.expenses.total} sub={rep.topExp.slice(0, 2).map((x) => `${x.label} ${tk(x.amount)}`).join(' · ')} />
                    <MonthStat label={L('আসল লাভ', 'Real profit')} value={p.netOp} tone={p.netOp >= 0 ? 'text-emerald-700' : 'text-rose-700'} sub={L('বিক্রি − ওষুধের কেনা দাম − খরচ − ক্ষতি', 'Sales − cost of medicines − costs − losses')} />
                </div>
                <LinkButton className="mt-2" to={`/pharmacy/profit-loss?p=${month === monthKey(0) ? 'this_month' : 'last_month'}&o=all`} arrow>
                    {L('লাভ-লোকসানের বিস্তারিত', 'Full profit & loss')}
                </LinkButton>
            </Card>

            {/* 3 + 4 — "profit was X, why is cash not X?" and start → end: one tappable line, the detail in a drawer */}
            <button type="button" onClick={() => setCashOpen(true)} className="press group flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-card ring-1 ring-line hover:ring-brand-300">
                <Scale className="h-5 w-5 shrink-0 text-brand-700" />
                <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{L('লাভ হলো, কিন্তু টাকা কোথায়?', 'Profit made — where is the cash?')}</span>
                    <span className="block truncate text-xs text-muted">
                        {rep.cashChange >= 0 ? L('হাতের টাকা বাড়লো', 'Cash went up') : L('হাতের টাকা কমলো', 'Cash went down')} {tk(Math.abs(rep.cashChange))} · {L('ওপেনিং → ক্লোজিং', 'opening → closing')}
                    </span>
                </span>
                <span className="flex shrink-0 items-center text-sm font-medium text-brand-700">
                    {L('দেখুন', 'Open')} <ChevronRight className="h-4 w-4" />
                </span>
            </button>
            <Drawer open={cashOpen} onClose={() => setCashOpen(false)} title={L('লাভ হলো, কিন্তু টাকা কোথায়?', 'Profit made — where is the cash?')} wide>
            <div className="space-y-4">
            <Card className="p-4">
                <p className="mb-3 text-xs text-muted">{L('লাভের টাকা সব হাতে থাকে না — কোথায় কোথায় গেল, নিচে।', 'Profit does not all stay as cash.')}</p>
                <ul className="space-y-1.5 text-sm">
                    <li className="flex justify-between gap-2 font-medium">
                        <span>{L('এ মাসের লাভ', 'Profit this month')}</span>
                        <span className="tabular-nums">{tk(p.netOp)}</span>
                    </li>
                    {rep.bridge.map((b) => (
                        <li key={b.label} className="flex justify-between gap-2">
                            <span className="min-w-0">
                                <span className="mr-1 inline-block w-3 text-center font-semibold">{b.amount >= 0 ? '+' : '−'}</span>
                                {b.label}
                            </span>
                            <span className={cx('shrink-0 tabular-nums', b.amount >= 0 ? 'text-emerald-700' : 'text-rose-700')}>{tk(Math.abs(b.amount))}</span>
                        </li>
                    ))}
                    <li className="flex justify-between gap-2 border-t border-line pt-2 font-semibold">
                        <span>= {rep.cashChange >= 0 ? L('হাতের টাকা বাড়লো', 'Cash went up') : L('হাতের টাকা কমলো', 'Cash went down')}</span>
                        <span className="tabular-nums">{tk(Math.abs(rep.cashChange))}</span>
                    </li>
                </ul>
                <p className="mt-2 text-xs text-muted">{L(`হাতে ও অ্যাকাউন্টে মোট: মাসের শুরুতে ${tk(startCash)} → এখন ${tk(endCash)}`, '')}</p>
            </Card>

            {/* 4 — start → end of the month, like carrying the balance to the next page */}
            <Card className="overflow-x-auto p-0">
                <table className="w-full min-w-[360px] text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-muted">
                        <tr>
                            <th className="px-3 py-2">{L('কী', 'What')}</th>
                            <th className="px-3 py-2 text-right">{L('শুরুতে', 'Start')}</th>
                            <th className="px-3 py-2 text-right">{L('শেষে', 'End')}</th>
                            <th className="px-3 py-2 text-right">{L('বদল', 'Change')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {[...rep.accounts.filter((a) => Math.abs(a.start) >= 1 || Math.abs(a.end) >= 1).map((a) => ({ label: a.label, start: a.start, end: a.end, change: a.end - a.start, sub: true })), ...rep.buckets.filter((b) => b.label !== 'হাতে ও অ্যাকাউন্টে টাকা')].map((b) => (
                            <tr key={b.label} className="border-t border-line">
                                <td className={cx('px-3 py-1.5', b.sub && 'text-muted')}>{b.label}</td>
                                <td className="px-3 py-1.5 text-right tabular-nums">{tk(b.start)}</td>
                                <td className="px-3 py-1.5 text-right tabular-nums">{tk(b.end)}</td>
                                <td className={cx('px-3 py-1.5 text-right tabular-nums', Math.abs(b.change) < 1 ? 'text-muted' : (b.owe ? -b.change : b.change) > 0 ? 'text-emerald-700' : 'text-rose-700')}>
                                    {Math.abs(b.change) < 1 ? '—' : `${b.change > 0 ? '+' : '−'}${tk(Math.abs(b.change))}`}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Card>
            </div>
            </Drawer>

            {/* 5 — গরমিল: where the hisab did not match, and why */}
            <Card id="month-gormil" className="scroll-mt-20 p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1 font-semibold">
                        {L('হিসাব কোথায় মেলেনি', 'Where it did not match')}
                        <InfoButton label={L('ক্যাশ কম পড়ার সাধারণ কারণ', 'Usual reasons')}>{L('ক্যাশ কম পড়লে সাধারণ কারণ: মালিক / কর্মচারী টাকা নিয়েছেন কিন্তু লেখেননি, ছোট খরচ লেখা হয়নি, ভাংতি ফেরতে ভুল। কারণ বাছলে টাকা আবার কাটা হয় না — শুধু ঠিক খাতে চলে যায়।', 'Picking a reason only moves the amount to the right place.')}</InfoButton>
                    </h3>
                    {!rep.closed && (
                        <Button variant="outline" onClick={() => open?.({ k: 'check' })}>
                            {L('টাকা মেলান', 'Check money')}
                        </Button>
                    )}
                </div>
                {!rep.shorts.length && !rep.checks.some((c) => c.diff) ? (
                    <p className="flex items-center gap-1.5 text-sm text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" /> {L('এ মাসে কোনো গরমিল নেই', 'No mismatch this month')}
                    </p>
                ) : (
                    <ul className="divide-y divide-line">
                        {rep.shorts.map((x) => (
                            <li key={x.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                                <span className="w-16 shrink-0 text-xs text-muted">{bnDate(x.date)}</span>
                                <span className="min-w-0 flex-1">
                                    {L('দিনশেষে ক্যাশ', 'Day close cash')} {x.diff < 0 ? L('কম', 'short') : L('বেশি', 'over')}
                                    <span className="block truncate text-xs text-muted">{x.reason || L('কারণ লেখা নেই', 'No reason')}</span>
                                </span>
                                <span className={cx('shrink-0 font-medium tabular-nums', x.diff < 0 ? 'text-rose-700' : 'text-emerald-700')}>{x.diff < 0 ? '−' : '+'}{tk(Math.abs(x.diff))}</span>
                                {x.diff < 0 && !rep.closed && (
                                    <ActionMenu
                                        title={L('কেন কম হয়েছিল?', 'Why was it short?')}
                                        trigger={({ ref, props }) => (
                                            <button ref={ref} {...props} type="button" className={cx('min-h-9 shrink-0 rounded-lg border px-2.5 text-xs font-medium', x.explained ? 'border-line text-slate-600' : 'border-amber-300 bg-amber-50 text-amber-900')}>
                                                {x.explained ? L('কারণ বদলান', 'Change reason') : L('কারণ বাছুন', 'Pick reason')}
                                            </button>
                                        )}
                                        items={SHORT_REASONS.map((r) => ({ key: r.value, label: r.bn, onSelect: () => fin_explainShort({ closingId: x.id, kind: r.value, category: r.value === 'expense' ? 'Other' : r.value === 'drawing' ? 'home' : undefined, label: r.bn }) }))}
                                    />
                                )}
                            </li>
                        ))}
                        {rep.checks.filter((c) => c.diff).map((c) => (
                            <li key={c.id} className="flex items-center gap-2 py-2 text-sm">
                                <span className="w-16 shrink-0 text-xs text-muted">{bnDate(dkey(new Date(c.at)))}</span>
                                <span className="min-w-0 flex-1">
                                    {st.stk_accounts?.find((a) => a.id === c.account)?.name || c.account} {L('মেলেনি', 'did not match')}
                                    <span className="block truncate text-xs text-muted">{CHECK_REASONS.find((r) => r.value === c.reason)?.bn}</span>
                                </span>
                                <span className={cx('shrink-0 font-medium tabular-nums', c.diff < 0 ? 'text-rose-700' : 'text-emerald-700')}>{c.diff < 0 ? '−' : '+'}{tk(Math.abs(c.diff))}</span>
                            </li>
                        ))}
                    </ul>
                )}
                {rep.gormilTotal > 0 && <p className="mt-2 text-sm text-rose-800">{L(`এ মাসে কারণ ছাড়া ক্ষতি ${tk(rep.gormilTotal)} — লাভ থেকে বাদ গেছে।`, `Unexplained loss ${tk(rep.gormilTotal)}.`)}</p>}
            </Card>

            {/* 6 — close the month + send */}
            <div className="flex flex-wrap gap-2">
                {!rep.closed && rep.done && (
                    <Button size="lg" onClick={doClose} disabled={!rep.ready} className="flex-1 sm:flex-none">
                        <Lock className="h-5 w-5" /> {L('মাস বন্ধ করুন', 'Close the month')}
                    </Button>
                )}
                <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-medium hover:bg-slate-50">
                    <Share2 className="h-4 w-4" /> {L('WhatsApp-এ পাঠান', 'Send on WhatsApp')}
                </a>
                <Button variant="outline" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" /> {L('প্রিন্ট', 'Print')}
                </Button>
            </div>
            {!rep.closed && rep.done && !rep.ready && <p className="text-xs text-muted">{L('উপরের হলুদ লাইনগুলো ঠিক হলে মাস বন্ধ করা যাবে।', 'Fix the yellow lines above to close the month.')}</p>}
            {onBooks && (
                <LinkButton onClick={onBooks} arrow>
                    {L('হিসাবরক্ষকের খাতা (ট্রায়াল ব্যালেন্স, খাতা)', 'Accountant books')}
                </LinkButton>
            )}
        </div>
    );
}

function MonthStat({ label, value, sub, tone }) {
    return (
        <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-muted">{label}</div>
            <div className={cx('text-lg font-semibold tabular-nums', tone)}>{tk(value)}</div>
            {sub && <div className="mt-0.5 line-clamp-2 text-[11px] text-muted">{digits(sub)}</div>}
        </div>
    );
}

/** "ব্যাংক / বিকাশে আসলে কত আছে?" — type the real balance; a difference is booked by its reason. */
export function BalanceCheckSheet({ onClose, init }) {
    const st = useStore();
    const { L, fin_balanceCheck } = st;
    const bal = useMemo(() => balances(st), [st]);
    const [account, setAccount] = useState(init || 'bank');
    const [actual, setActual] = useState('');
    const [reason, setReason] = useState('');
    const app = Math.round((bal[account] || 0) * 100) / 100;
    const real = parseFloat(actual);
    const diff = Number.isFinite(real) ? Math.round((real - app) * 100) / 100 : null;
    const isCash = account === 'cash';
    const reasons = CHECK_REASONS.filter((r) => (!r.side || (diff != null && (diff < 0 ? r.side === 'out' : r.side === 'in'))) && (r.cash == null || r.cash === isCash));
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={L('টাকা মেলান', 'Check a balance')}
            dirty={!!actual}
            saveDisabled={diff == null || (diff !== 0 && !reason)}
            saveText={diff ? L('মিলিয়ে সেভ করুন', 'Save') : L('মিলেছে — সেভ করুন', 'Matches — save')}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => fin_balanceCheck({ account, app, actual: real, reason: diff ? reason : null })}
        >
            <div className="space-y-4">
                <AccountPick value={account} onChange={(v) => (setAccount(v), setReason(''))} />
                <div className="rounded-xl bg-slate-50 p-3 text-sm">
                    {L('অ্যাপে ব্যালান্স', 'App balance')} <b className="tabular-nums">{tk(app)}</b>
                </div>
                <Field label={isCash ? L('দোকানে আসলে কত ক্যাশ', 'Cash in the shop now') : L('আসল ব্যালান্স', 'Actual balance')} hint={isCash ? L('ড্রয়ার আর দোকানে রাখা সব ক্যাশ গুনে', 'Drawer and any other shop cash') : null}>
                    <MoneyInput value={actual} onChange={setActual} autoFocus />
                </Field>
                {diff === 0 && <p className="flex items-center gap-1.5 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> {L('মিলেছে', 'Matches')}</p>}
                {diff != null && diff !== 0 && (
                    <div>
                        <p className={cx('mb-2 text-sm font-medium', diff < 0 ? 'text-rose-700' : 'text-emerald-700')}>{diff < 0 ? L(`আসলে ${tk(-diff)} কম`, `${tk(-diff)} less`) : L(`আসলে ${tk(diff)} বেশি`, `${tk(diff)} more`)} — {L('কেন?', 'why?')}</p>
                        <ChipPick value={reason} onChange={setReason} options={reasons.map((r) => ({ value: r.value, label: r.bn }))} />
                    </div>
                )}
                <p className="text-xs text-muted">{isCash ? L('দিনশেষ না করলেও চলে — মাসে একবার ক্যাশ গুনে এখানে লিখলেই অ্যাপের ক্যাশ আসলটার সমান হয়। কম পেলে যা হয়েছে শুধু সেটা বাছুন; না জানলে "জানি না"।', 'No day close needed — count cash once a month here.') : L('মাসে একবার করলেই হয়। সেভ করলে অ্যাপের ব্যালান্স আসলটার সমান হয়ে যাবে, আর গরমিলটা ঠিক খাতে লেখা হবে।', 'Once a month is enough.')}</p>
            </div>
        </FormDrawer>
    );
}

/* =================================================================== টাইমলাইন */

export function TimelineView({ open, account = 'all' }) {
    const st = useStore();
    const { L } = st;
    const book = useMemo(() => bookOf(st), [st]);
    const [p, setP] = useState('7');
    const [type, setType] = useState('all');
    const [acc, setAcc] = useState(account);
    const [pick, setPick] = useState(null);
    const r = periodRange(p, book.start);
    const rows = useMemo(() => timeline(book, { ...r, type, account: acc }), [book, r.from, r.to, type, acc]); // eslint-disable-line react-hooks/exhaustive-deps
    const pg = useLocalTable(rows, { perPage: 30, resetOn: [p, type, acc] });
    const moneyAccs = book.chart.filter((a) => a.money && !a.off);
    // one account chosen → its balance at the start and end of the period (what the old "দিনের হিসাব" showed)
    const accStart = acc === 'all' ? 0 : balancesOf(book.entries, { upTo: dkey(addDays(fromKey(r.from), -1)) })[acc] || 0;
    const accEnd = acc === 'all' ? 0 : balancesOf(book.entries, { upTo: r.to })[acc] || 0;
    // the shown rows grouped by day, with the day's money in / out (transfers between own accounts left out)
    const days = useMemo(() => {
        const out = [];
        for (const e of pg.data) {
            let d = out[out.length - 1];
            if (!d || d.key !== e.key) out.push((d = { key: e.key, rows: [], in: 0, out: 0 }));
            d.rows.push(e);
            if (e.type === 'opening' || (acc === 'all' && e.type === 'transfer')) continue; // own-account moves count only when one account is chosen
            const mv = moveOf(book, e, acc);
            if (mv > 0) d.in += mv;
            else d.out -= mv;
        }
        return out;
    }, [pg.data, book, acc]);
    return (
        <>
            <div className="mb-3 flex flex-wrap gap-2">
                <ChoiceMenu
                    label={L('সময়', 'Period')}
                    value={p}
                    onChange={setP}
                    options={[
                        { value: '7', label: L('৭ দিন', '7 days') },
                        { value: 'today', label: L('আজ', 'Today') },
                        { value: 'month', label: L('এই মাস', 'This month') },
                        { value: 'last_month', label: L('গত মাস', 'Last month') },
                        { value: 'all', label: L('খাতা শুরু থেকে', 'Since start') },
                    ]}
                />
                <ChoiceMenu label={L('ধরন', 'Type')} value={type} onChange={setType} options={TIMELINE_TYPES.map((t) => ({ value: t.value, label: t.label }))} />
                <ChoiceMenu label={L('অ্যাকাউন্ট', 'Account')} value={acc} onChange={setAcc} options={[{ value: 'all', label: L('সব', 'All') }, ...moneyAccs.map((a) => ({ value: a.code, label: a.name }))]} />
            </div>
            {acc !== 'all' && (
                <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                    <span className="font-medium">{book.byCode[acc]?.name}</span>
                    <span className="text-muted">{L('শুরুতে', 'Start')}</span>
                    <span className="tabular-nums">{tk(accStart)}</span>
                    <span className="text-muted">→ {L('শেষে', 'End')}</span>
                    <b className="tabular-nums">{tk(accEnd)}</b>
                </div>
            )}
            {/* one block per day, like a page of the khata */}
            <div className="space-y-5">
                {days.map((d) => (
                    <section key={d.key} aria-label={bnDate(d.key)}>
                        <div className="mb-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-line pb-1.5">
                            <h3 className="text-sm font-semibold">{dayName(d.key, L)}</h3>
                            <span className="text-xs text-muted">{L(`${digits(d.rows.length)}টা লেনদেন`, `${d.rows.length} entries`)}</span>
                            <span className="ml-auto text-xs tabular-nums">
                                {d.in > 0 && <span className="text-emerald-700">{L('এলো', 'In')} {tk(d.in)}</span>}
                                {d.in > 0 && d.out > 0 && <span className="text-muted"> · </span>}
                                {d.out > 0 && <span className="text-rose-700">{L('গেলো', 'Out')} {tk(d.out)}</span>}
                            </span>
                        </div>
                        <ol className="relative">
                            {/* the thin line the icons sit on */}
                            <span aria-hidden="true" className="absolute bottom-4 left-[17px] top-4 w-px bg-line" />
                            {d.rows.map((e) => (
                                <TimelineRow key={e.id} book={book} e={e} acc={acc} onOpen={() => setPick(e)} />
                            ))}
                        </ol>
                    </section>
                ))}
                {!rows.length && <EmptyState icon={Scale} title={L('এই সময়ে কোনো লেনদেন নেই', 'Nothing in this period')} text={L('অন্য সময় বা ধরন বাছুন।', 'Pick another period or type.')} />}
                <DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} loadMore={pg.loadMore} />
            </div>
            {pick && <EntryDrawer book={book} e={pick} onClose={() => setPick(null)} open={open} />}
        </>
    );
}

const TONE = {
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    red: 'bg-rose-50 text-rose-700 ring-rose-200',
    amber: 'bg-amber-50 text-amber-700 ring-amber-200',
    blue: 'bg-sky-50 text-sky-700 ring-sky-200',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200',
    slate: 'bg-slate-100 text-slate-600 ring-slate-200',
};
const KIND_ICON = {
    sale: ShoppingCart, sale_day: CalendarCheck, purchase: Package, return: Undo2, collection: HandCoins, supplier_pay: Truck, expense: Receipt,
    income: ArrowDownLeft, transfer: ArrowLeftRight, capital: PiggyBank, drawing: HandCoins, loan_in: Building2, loan_pay: Building2, asset: Armchair,
    loss: AlertTriangle, charge: Percent, staff: Users, register: Banknote, gormil: AlertTriangle, adjust: Scale, opening: BookOpen, other: Circle,
};
/** Money moved by an entry — all money accounts, or only the one account being looked at. */
const moveOf = (book, e, acc) => (acc === 'all' ? moneyMove(book, e) : Math.round(e.lines.reduce((a, l) => a + (l.code === acc ? l.dr - l.cr : 0), 0) * 100) / 100);

/** "আজ" / "গতকাল" / "১৯ নভে". */
function dayName(key, L) {
    const t = dkey(today0());
    if (key === t) return L('আজ', 'Today');
    if (key === dkey(addDays(today0(), -1))) return L('গতকাল', 'Yesterday');
    return bnDate(key);
}

/** One plain sentence of what moved: money first ("ক্যাশে এলো ৳৬১২"), then the most useful other change. */
function movedText(book, e, L) {
    const { money, other } = explainEntry(book, e);
    const short = (x) => x.replace(/ \(.+\)$/, ''); // "ক্যাশ (দোকানের ড্রয়ার)" → "ক্যাশ"
    const parts = money.map((m) => ({ ...m, label: short(m.label) })).map((m) => (m.dir === 'in' ? L(`${m.label}-এ এলো ${tk(m.amount)}`, `${tk(m.amount)} into ${m.label}`) : L(`${m.label} থেকে গেলো ${tk(-m.amount)}`, `${tk(-m.amount)} from ${m.label}`)));
    // the other side people care about: stock, dues, loan, owner — not the income / expense line that only repeats the title
    const keep = other.filter((o) => o.group === 'asset' || o.group === 'liability' || (!money.length && o.group !== 'equity'));
    for (const o of keep.slice(0, money.length ? 1 : 2)) parts.push(`${o.label.replace(/ \(.+\)$/, '').replace(' (কেনা দামে)', '')} ${o.up ? L('বাড়লো', 'up') : L('কমলো', 'down')} ${tk(Math.abs(o.amount))}`);
    return parts.join(' · ');
}

function TimelineRow({ book, e, acc = 'all', onOpen }) {
    const { L } = useStore();
    const k = KIND[e.type] || KIND.other;
    const Icon = KIND_ICON[e.type] || Circle;
    const mv = moveOf(book, e, acc);
    const ref = e.source?.id && /^(INV|PUR|RT|EXP|INC|PAY)-/i.test(String(e.source.id)) && !String(e.title).includes(e.source.id) ? e.source.id : null; // not twice
    return (
        <li>
            <button type="button" onClick={onOpen} className="group relative flex w-full items-start gap-3 rounded-xl px-0 py-2.5 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:px-1">
                <span className={cx('relative z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1', TONE[k.tone] || TONE.slate)}>
                    <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm">
                            <b className="font-semibold">{k.bn}</b>
                            <span className="text-muted"> · </span>
                            {e.title}
                        </span>
                        <span className={cx('shrink-0 text-sm font-semibold tabular-nums', mv > 0 ? 'text-emerald-700' : mv < 0 ? 'text-rose-700' : 'text-slate-400')}>
                            {mv ? `${mv > 0 ? '+' : '−'}${tk(Math.abs(mv))}` : <span className="text-xs font-normal">{L('টাকা নড়েনি', 'no cash')}</span>}
                        </span>
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[13px] text-slate-600">{movedText(book, e, L) || '—'}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        {e.type !== 'opening' && e.type !== 'sale_day' && <span>{fmtTime(e.at)}</span>}
                        {ref && (
                            <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-brand-700">{ref}</span>
                            </>
                        )}
                        <ChevronRight className="ml-auto h-4 w-4 opacity-0 transition group-hover:opacity-100" />
                    </span>
                </span>
            </button>
        </li>
    );
}

function EntryDrawer({ book, e, onClose, open }) {
    const st = useStore();
    const { L } = st;
    const written = e.type === 'expense' ? (st.expenses || []).find((x) => x.id === e.id) : e.type === 'income' ? (st.fin_incomes || []).find((x) => x.id === e.id) : null;
    const can = useCan();
    const k = KIND[e.type] || KIND.other;
    const { money, other } = explainEntry(book, e);
    const name = (code) => book.byCode[code]?.name || code;
    // a sale shows what it earned: income on the bill − what those medicines cost
    const income = e.lines.reduce((a, l) => a + (book.byCode[l.code]?.group === 'income' ? l.cr - l.dr : 0), 0);
    const cogs = e.lines.reduce((a, l) => a + (book.byCode[l.code]?.cogs ? l.dr - l.cr : 0), 0);
    const earned = ['sale', 'sale_day', 'return'].includes(e.type) && cogs ? income - cogs : null;
    return (
        <DetailDrawer
            open
            onClose={onClose}
            title={e.title}
            subtitle={`${fmtDate(e.at)} ${e.type === 'opening' ? '' : fmtTime(e.at)}`}
            badges={[{ label: k.bn, tone: k.tone }]}
            hero={earned != null && <div className={cx('rounded-xl p-3 text-sm font-medium', earned >= 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800')}>{L('এতে লাভ', 'Profit on this')} {tk(earned)}</div>}
            actions={
                written && open ? (
                    <Button className="w-full" variant="outline" onClick={() => (onClose(), open({ k: 'edit', kind: e.type, row: written }))}>
                        {L('বদলান / মুছুন', 'Change / remove')}
                    </Button>
                ) : e.source?.to ? (
                    <Link to={e.source.to} className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-line text-sm font-medium hover:bg-slate-50">{L('মূল কাগজ / পাতা দেখুন', 'Open the source')}</Link>
                ) : null
            }
            sections={[
                money.length > 0 && {
                    title: L('টাকা', 'Money'),
                    content: (
                        <ul className="space-y-1 text-sm">
                            {money.map((m) => (
                                <li key={m.label + m.dir} className="flex justify-between gap-2">
                                    <span>{m.dir === 'in' ? L(`${m.label}-এ এলো`, `Came into ${m.label}`) : L(`${m.label} থেকে গেলো`, `Went out of ${m.label}`)}</span>
                                    <span className={cx('tabular-nums font-medium', m.dir === 'in' ? 'text-emerald-700' : 'text-rose-700')}>{tk(Math.abs(m.amount))}</span>
                                </li>
                            ))}
                        </ul>
                    ),
                },
                other.length > 0 && {
                    title: money.length ? L('আর যা বদলালো', 'What else changed') : L('যা বদলালো (টাকা নড়েনি)', 'What changed (no cash moved)'),
                    content: (
                        <ul className="space-y-1 text-sm">
                            {other.map((o) => (
                                <li key={o.label} className="flex justify-between gap-2">
                                    <span className="min-w-0">{o.label}</span>
                                    <span className="shrink-0 tabular-nums">
                                        {o.group === 'income' || o.group === 'expense' ? tk(Math.abs(o.amount)) : `${o.up ? '+' : '−'}${tk(Math.abs(o.amount))}`}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ),
                },
                can('pharmacy-finance-books') && {
                    title: L('হিসাবরক্ষকের চোখে (ডেবিট / ক্রেডিট)', 'Journal (debit / credit)'),
                    content: (
                        <table className="w-full text-xs">
                            <tbody>
                                {e.lines.map((l, i) => (
                                    <tr key={i} className="border-b border-line last:border-0">
                                        <td className="py-1 pr-2">{name(l.code)}{l.party?.name ? ` · ${l.party.name}` : ''}</td>
                                        <td className="py-1 text-right tabular-nums">{l.dr ? tk(l.dr) : ''}</td>
                                        <td className="py-1 pl-2 text-right tabular-nums">{l.cr ? tk(l.cr) : ''}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ),
                },
            ]}
        />
    );
}

/* =================================================================== হিসাবরক্ষকের খাতা */

export function BooksView({ onBack }) {
    const st = useStore();
    const { L } = st;
    const book = useMemo(() => bookOf(st), [st]);
    const [view, setView] = useState('trial');
    const [code, setCode] = useState(book.chart[0]?.code);
    const [p, setP] = useState('month');
    const tb = useMemo(() => trialBalance(book.chart, book.entries), [book]);
    const r = periodRange(p, book.start);
    const ledger = useMemo(() => accountRows(book.chart, book.entries, code, r), [book, code, r.from, r.to]); // eslint-disable-line react-hooks/exhaustive-deps
    const pg = useLocalTable(ledger.rows, { perPage: 40, resetOn: [code, p] });
    const csv = () =>
        view === 'trial'
            ? downloadCsv('trial-balance', [['Code', 'Account', 'Group', 'Debit', 'Credit'], ...tb.rows.map((x) => [x.code, x.name, x.group, x.dr.toFixed(2), x.cr.toFixed(2)]), ['', 'Total', '', tb.tDr.toFixed(2), tb.tCr.toFixed(2)]])
            : downloadCsv(`ledger-${code}`, [['Date', 'Entry', 'Debit', 'Credit', 'Balance'], ...ledger.rows.map((x) => [x.e.key, x.e.title, x.l.dr.toFixed(2), x.l.cr.toFixed(2), x.after.toFixed(2)])]);
    return (
        <>
            {onBack && (
                <div className="mb-2 flex items-center gap-2">
                    <LinkButton onClick={onBack}>← {L('মাস শেষ', 'Month end')}</LinkButton>
                    <h2 className="font-semibold">{L('হিসাবরক্ষকের খাতা', 'Accountant books')}</h2>
                </div>
            )}
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <ChoiceMenu label={L('দেখুন', 'View')} value={view} onChange={setView} options={[{ value: 'trial', label: L('ট্রায়াল ব্যালেন্স', 'Trial balance') }, { value: 'ledger', label: L('খাতা (একটা অ্যাকাউন্ট)', 'Account ledger') }]} />
                {view === 'ledger' && (
                    <>
                        <Select className="w-auto max-w-[60vw]" value={code} onChange={(e) => setCode(e.target.value)} aria-label={L('অ্যাকাউন্ট', 'Account')}>
                            {book.chart.map((a) => (
                                <option key={a.code} value={a.code}>
                                    {a.name}
                                </option>
                            ))}
                        </Select>
                        <ChoiceMenu value={p} onChange={setP} options={[{ value: 'month', label: L('এই মাস', 'This month') }, { value: 'last_month', label: L('গত মাস', 'Last month') }, { value: 'all', label: L('খাতা শুরু থেকে', 'Since start') }]} />
                    </>
                )}
                <Button variant="outline" onClick={csv} className="ml-auto">
                    <Download className="h-4 w-4" /> CSV
                </Button>
            </div>

            {view === 'trial' && (
                <Card className="overflow-x-auto p-0">
                    <table className="w-full min-w-[480px] text-sm">
                        <thead className="bg-slate-50 text-left text-xs text-muted">
                            <tr>
                                <th className="px-3 py-2">{L('অ্যাকাউন্ট', 'Account')}</th>
                                <th className="px-3 py-2 text-right">{L('ডেবিট', 'Debit')}</th>
                                <th className="px-3 py-2 text-right">{L('ক্রেডিট', 'Credit')}</th>
                            </tr>
                        </thead>
                        {Object.entries(GROUPS).map(([g, meta]) => {
                            const rows = tb.rows.filter((x) => x.group === g);
                            if (!rows.length) return null;
                            return (
                                <tbody key={g}>
                                    <tr>
                                        <td colSpan={3} className="bg-slate-50/60 px-3 py-1.5 text-xs font-semibold text-slate-600">{meta.bn}</td>
                                    </tr>
                                    {rows.map((x) => (
                                        <tr key={x.code} className="cursor-pointer border-t border-line hover:bg-slate-50" onClick={() => (setCode(x.code), setView('ledger'))}>
                                            <td className="px-3 py-1.5">{x.name}</td>
                                            <td className="px-3 py-1.5 text-right tabular-nums">{x.dr ? tk(x.dr) : ''}</td>
                                            <td className="px-3 py-1.5 text-right tabular-nums">{x.cr ? tk(x.cr) : ''}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            );
                        })}
                        <tfoot>
                            <tr className="border-t-2 border-line font-semibold">
                                <td className="px-3 py-2">
                                    {L('মোট', 'Total')} {tb.ok ? <Badge tone="green">{L('মিলেছে', 'Balanced')}</Badge> : <Badge tone="red">{L('মেলেনি', 'Not balanced')}</Badge>}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums">{tk(tb.tDr)}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{tk(tb.tCr)}</td>
                            </tr>
                        </tfoot>
                    </table>
                </Card>
            )}

            {view === 'ledger' && (
                <Card className="p-0">
                    <div className="flex flex-wrap justify-between gap-2 border-b border-line px-3 py-2 text-sm">
                        <span className="text-muted">
                            {L('শুরুতে', 'Opening')} <b className="tabular-nums text-ink">{tk(ledger.opening)}</b>
                        </span>
                        <span className="text-muted">
                            {L('শেষে', 'Closing')} <b className="tabular-nums text-ink">{tk(ledger.closing)}</b>
                        </span>
                    </div>
                    <ul className="divide-y divide-line">
                        {pg.data.map((x, i) => (
                            <li key={`${x.e.id}-${i}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                                <span className="w-16 shrink-0 text-xs text-muted">{bnDate(x.e.key)}</span>
                                <span className="min-w-0 flex-1 truncate">{x.e.title}</span>
                                <span className={cx('shrink-0 tabular-nums', x.amount < 0 ? 'text-rose-700' : 'text-emerald-700')}>{x.amount < 0 ? '−' : '+'}{tk(Math.abs(x.amount))}</span>
                                <span className="w-24 shrink-0 text-right tabular-nums text-muted">{tk(x.after)}</span>
                            </li>
                        ))}
                        {!ledger.rows.length && <li className="px-3 py-6 text-center text-sm text-muted">{L('এই সময়ে এই অ্যাকাউন্টে কিছু নেই', 'No entries')}</li>}
                    </ul>
                    <div className="px-3 pb-3">
                        <DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} loadMore={pg.loadMore} />
                    </div>
                </Card>
            )}
            <p className="mt-3 text-xs text-muted">{L('এখানে কিছু হাতে লিখতে হয় না — বিক্রি, কেনা, পেমেন্ট, খরচ সেভ হলেই খাতায় দুই দিকে অটো লেখা হয়। ভুল হলে মুছে নয়, উল্টো এন্ট্রি দিয়ে ঠিক হয়।', 'Nothing is typed here — every saved event posts itself.')}</p>
        </>
    );
}

/* =================================================================== forms the app cannot fill itself */

export function LoanSheet({ onClose }) {
    const st = useStore();
    const { L, fin_loan } = st;
    const book = useMemo(() => bookOf(st), [st]);
    const lenders = [...new Set(book.entries.flatMap((e) => e.lines.filter((l) => l.code === '2300' && l.party).map((l) => l.party.name)))];
    const [kind, setKind] = useState(lenders.length ? 'repay' : 'take');
    const [lender, setLender] = useState(lenders[0] || '');
    const [account, setAccount] = useState('bank');
    const [amount, setAmount] = useState('');
    const [interest, setInterest] = useState('');
    const [note, setNote] = useState('');
    const take = kind === 'take';
    const amt = parseFloat(amount) || 0;
    const int = take ? 0 : parseFloat(interest) || 0;
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={L('লোন', 'Loan')}
            dirty={!!amount || !!interest || !!note.trim()}
            saveDisabled={!lender.trim() || !(amt + int > 0)}
            saveText={take ? L(`লোন নিলাম ${amt ? tk(amt) : ''}`, 'Save loan') : L(`কিস্তি দিলাম ${amt + int ? tk(amt + int) : ''}`, 'Save instalment')}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => fin_loan({ kind, lender, account, amount: amt, interest: int, note })}
        >
            <div className="space-y-4">
                <ChipPick value={kind} onChange={setKind} options={[{ value: 'take', label: L('লোন নিলাম', 'Took a loan') }, { value: 'repay', label: L('কিস্তি দিলাম', 'Paid instalment') }]} />
                <Field label={L('লোনদাতা', 'Lender')}>
                    <Input value={lender} onChange={(e) => setLender(e.target.value)} placeholder={L('যেমন: BRAC ব্যাংক, মামা, সমিতি', 'e.g. bank, relative')} list="loan-lenders" />
                    <datalist id="loan-lenders">
                        {lenders.map((x) => (
                            <option key={x} value={x} />
                        ))}
                    </datalist>
                </Field>
                <div className={cx('grid gap-3', !take && 'grid-cols-2')}>
                    <Field label={take ? L('লোনের টাকা', 'Loan amount') : L('আসল', 'Principal')}>
                        <MoneyInput value={amount} onChange={setAmount} autoFocus />
                    </Field>
                    {!take && (
                        <Field label={L('সুদ', 'Interest')}>
                            <MoneyInput value={interest} onChange={setInterest} />
                        </Field>
                    )}
                </div>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('অ্যাকাউন্ট', 'Account')}</div>
                    <AccountPick value={account} onChange={setAccount} />
                </div>
                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={take ? L('যেমন: ১২ কিস্তি, মাসে ১০ তারিখ', 'e.g. 12 instalments') : L('যেমন: ৩য় কিস্তি', 'e.g. 3rd instalment')} />
                </Field>
                <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
                    {take ? L('লোনের টাকা আয় নয় — এটা দেনা। "টাকা কোথায়"-তে "যা দেবো"-র ঘরে থাকবে।', 'A loan is not income — it is owed.') : L('আসল টাকা দিলে দেনা কমে, লাভ কমে না। শুধু সুদটা দোকানের খরচ।', 'Principal lowers the loan; only interest is an expense.')}
                </p>
            </div>
        </FormDrawer>
    );
}

export function AssetSheet({ onClose }) {
    const { L, fin_buyAsset } = useStore();
    const [name, setName] = useState('');
    const [account, setAccount] = useState('cash');
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const amt = parseFloat(amount) || 0;
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={L('দোকানের জিনিস কিনলাম', 'Bought something for the shop')}
            dirty={!!name.trim() || !!amount || !!note.trim()}
            saveDisabled={!name.trim() || !(amt > 0)}
            saveText={L(`সেভ করুন ${amt ? tk(amt) : ''}`, 'Save')}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => fin_buyAsset({ name, account, amount: amt, note })}
        >
            <div className="space-y-4">
                <Field label={L('জিনিসের নাম', 'Item')}>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={L('যেমন: ফ্রিজ, তাক, কম্পিউটার, AC', 'e.g. fridge, rack, computer')} autoFocus />
                </Field>
                <Field label={L('দাম', 'Price')}>
                    <MoneyInput value={amount} onChange={setAmount} />
                </Field>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('অ্যাকাউন্ট', 'Account')}</div>
                    <AccountPick value={account} onChange={setAccount} />
                </div>
                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                    <Input value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
                <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{L('যা দোকানে অনেক দিন থাকবে তা খরচ নয় — "দোকানের জিনিসপত্র"-তে যোগ হবে, ব্যবসার ভ্যালু কমবে না। মেরামত বা ছোট জিনিস (বাল্ব, কাগজ) হলে "খরচ" দিন।', 'Lasting things are assets, not expenses. Repairs and small items are expenses.')}</p>
            </div>
        </FormDrawer>
    );
}

export { DRAW_CATEGORIES };
