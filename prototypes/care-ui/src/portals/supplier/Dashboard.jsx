// Supplier dashboard — requests, orders, deliveries, receivables, claim card + first-visit claim flow.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Radar, Package, Truck, MapPinned, Wallet, BadgeCheck, ChevronRight, ShieldCheck, Clock, CheckCircle2, Phone, Boxes, HandCoins, ClipboardPen, Building2, MessagesSquare, Store, ClipboardList } from 'lucide-react';
import AskSheet from './AskSheet';
import { isLowStock, companyBook, canFill, needFromCompany, openAsks } from '../../mock/slices/supplierTrade';
import { restockRows, rsSettingsOf } from '../../mock/slices/restock';
import { routeDay, orderingLess, orderDueToday } from '../../mock/slices/mrRoute';
import { mrProgress, supplierHas } from '../../mock/slices/supplierOps';
import { orgAccess, shopsInScope } from '../../mock/slices/orgStaff';
import { MrTargetCard } from './Targets';
import { useTakeOrder } from './NewOrder';
import useCan from '../../lib/useCan';
import { routeStops } from './Route';
import PayHabit from './PayHabit';
import CollectForm from './CollectForm';
import { pairKey, unreadOf } from '../../mock/slices/tradeChat';
import { ME, dueBuckets } from './util';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, CheckRow, EmptyState, Input, LinkButton, Modal, PageHeader, SectionTitle, Stat } from '../../ui/kit';
import GlanceCards from '../../ui/GlanceCards';
import { taka, fmtNum, isToday, cx } from '../../lib/format';
import { visibleRequests, isOpenReq, myPOs, poTotal, creditOf } from './util';
import PharmacyLink from './PharmacyLink';

/** Today's money for the supplier: invoices raised, collections confirmed, collections still waiting. */
function dayNumbers(s) {
    const inv = (s.sup_invoices || []).filter((i) => isToday(i.at));
    const cols = (s.sup_collections || []).filter((c) => isToday(c.at));
    const ok = cols.filter((c) => !c.status || c.status === 'confirmed');
    return {
        invoices: inv.length,
        sold: inv.reduce((a, i) => a + i.amount, 0),
        collected: ok.reduce((a, c) => a + c.amount, 0),
        waiting: cols.filter((c) => c.status === 'pending').reduce((a, c) => a + c.amount, 0),
        ok,
    };
}

/** আজকের টাকা — invoiced vs collected today, side by side, with how much of today's sales came in. */
function TodayMoney({ day, n, canBook }) {
    const { L } = useStore();
    const pct = day.sold ? Math.min(100, Math.round((day.collected / day.sold) * 100)) : 0;
    return (
        <section className="col-span-2 overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-card">
            <div className="rx-paper grid grid-cols-2 gap-3 px-4 pb-3 pt-3.5">
                <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-medium text-brand-800"><Package className="h-4 w-4" /> {L('আজ বিক্রি', 'Sold today')}</div>
                    <div className="font-display text-[1.7rem] leading-tight text-ink"><span key={day.sold} className="anim-tick">{taka(day.sold)}</span></div>
                    {/* "আজ কী কী বিক্রি হলো?" — the next question; owner / office (the page is in the হিসাব menu) */}
                    {canBook ? (
                        <Link to="/supplier/trade-book?p=today&by=med" className="text-xs font-medium text-brand-700">
                            {L(`${n(day.invoices)}টা ইনভয়েস · কী কী বিক্রি →`, `${n(day.invoices)} invoices · what sold →`)}
                        </Link>
                    ) : (
                        <div className="text-xs text-slate-600">{L(`${n(day.invoices)}টা ইনভয়েস`, `${n(day.invoices)} invoices`)}</div>
                    )}
                </div>
                <div className="min-w-0 border-l border-brand-200 pl-3">
                    <div className="flex items-center gap-1.5 text-[13px] font-medium text-emerald-800"><Wallet className="h-4 w-4" /> {L('আজ আদায়', 'Collected today')}</div>
                    <div className="font-display text-[1.7rem] leading-tight text-emerald-700"><span key={day.collected} className="anim-tick">{taka(day.collected)}</span></div>
                    <div className="truncate text-xs text-slate-600">{day.waiting ? L(`+ ${taka(day.waiting)} নিশ্চিতের অপেক্ষায়`, `+ ${taka(day.waiting)} waiting to confirm`) : L('নিশ্চিত হওয়া টাকা', 'Confirmed money')}</div>
                </div>
            </div>
            {day.sold > 0 && (
                <div className="flex items-center gap-3 px-4 py-2.5">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={L(`আজকের বিক্রির ${n(pct)}% আদায় হয়েছে`, `${n(pct)}% of today's sales collected`)}>
                        <div className="h-full rounded-full bg-emerald-500 transition-all duration-700" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="shrink-0 text-xs text-slate-600">{L('বিক্রির', 'Of sales')} <b className="tabular-nums">{n(pct)}%</b> {L('আদায়', 'collected')}</span>
                </div>
            )}
        </section>
    );
}

/**
 * বাজারে বাকি — the total, split by risk BILL BY BILL with the same rule as হিসাব → ফার্মেসির বাকি (util dueBuckets:
 * money clears the oldest bill first, each unpaid bill aged on its own, judged against that shop's credit days):
 * green = within its credit days (15 if none set), amber = past them, red = 30+ days.
 */
function DueAging({ shops, receivable, overCount, n }) {
    const s = useStore();
    const { L } = s;
    const bills = shops.filter((o) => o.outstanding > 0).flatMap((o) => dueBuckets(s, o).bills);
    const buckets = [
        { key: 'fresh', label: L('মেয়াদের মধ্যে', 'Within days'), tone: 'bg-emerald-500', dot: 'bg-emerald-500', test: (b) => !b.late },
        { key: 'mid', label: L('মেয়াদ পার', 'Overdue'), tone: 'bg-amber-500', dot: 'bg-amber-500', test: (b) => b.late && b.days <= 30 },
        { key: 'old', label: L('৩০ দিনের বেশি', 'Over 30 days'), tone: 'bg-rose-500', dot: 'bg-rose-500', test: (b) => b.days > 30 },
    ].map((k) => ({ ...k, amount: bills.filter(k.test).reduce((a, b) => a + b.due, 0) }));
    return (
        <Link to="/supplier/finance?tab=receivables" className="lift col-span-2 rounded-2xl border border-line bg-white p-4 shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="text-[13px] text-muted">{L('বাজারে বাকি', 'Due in market')}</div>
                    <div className="font-display text-[1.7rem] leading-tight text-rose-700">{taka(receivable)}</div>
                    <div className="text-xs text-muted">{overCount ? L(`${n(overCount)}টা দোকান সীমা পার`, `${n(overCount)} shops over limit`) : L('সব দোকান সীমার মধ্যে', 'All shops within limit')}</div>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
            </div>
            {receivable > 0 && (
                <>
                    <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={L('বাকি কত পুরোনো', 'How old the due is')}>
                        {buckets.filter((b) => b.amount > 0).map((b) => (
                            <div key={b.key} className={cx('h-full transition-all duration-700 first:rounded-l-full last:rounded-r-full', b.tone)} style={{ width: `${(b.amount / receivable) * 100}%` }} />
                        ))}
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                        {buckets.map((b) => (
                            <li key={b.key} className="flex items-center gap-1.5">
                                <span className={cx('h-2 w-2 rounded-full', b.dot)} aria-hidden="true" /> {b.label} <b className="tabular-nums text-ink">{taka(b.amount)}</b>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </Link>
    );
}

/**
 * "আজকের কাজ" — same pattern as the pharmacy home: count cards (ui/GlanceCards), what is left first; each card opens its
 * page. The first 6 open ones show, the rest and the finished ones behind one tap each (a list of 12 was noise).
 */
const FIRST = 6;
// Open cards: someone is waiting first (a shop's order card / message → orders the godown can send → shops waiting for
// company goods → goods on the road → today's shops), then money, then what can wait. It was the order the list was
// written in — "দোকান চেয়েছে, গুদামে নেই" came 10th, behind "আরও" (owner 2026-11-26).
// due (আজ অর্ডারের দিন) right after answering shops: a call now gets today's order before another supplier does
const RANK = { deals: 1, reply: 2, due: 2.5, pack: 3, stockWait: 4, road: 5, visits: 6, collect: 7, quote: 8, handin: 9, confirm: 10, restock: 11, less: 12, stock: 13, claim: 14 };
const rankOf = (t) => RANK[t.id === 'stock' && t.wait ? 'stockWait' : t.id] ?? 20;
function SupplierTasks({ tasks }) {
    const { L } = useStore();
    const open = tasks.filter((t) => t.n > 0).sort((a, b) => rankOf(a) - rankOf(b));
    const done = tasks.filter((t) => !t.n);
    const pct = Math.round(((tasks.length - open.length) / tasks.length) * 100);
    const card = (t) => ({ key: t.id, to: t.to, icon: t.icon, n: t.n, label: t.t, sub: t.sub, tone: ['collect', 'handin', 'confirm'].includes(t.id) ? 'green' : ['deals', 'reply', 'pack'].includes(t.id) || t.wait ? 'amber' : 'brand', urgent: ['deals', 'reply'].includes(t.id) });
    return (
        <Card className="p-4">
            <div className="flex items-center justify-between gap-3">
                <div>
                    <h2 className="font-semibold">{L('আজকের কাজ', "Today's work")}</h2>
                    <p className="text-xs text-muted">{open.length ? L(`${fmtNum(open.length)}টা কাজ বাকি`, `${fmtNum(open.length)} jobs left`) : L('সব কাজ শেষ — দারুণ!', 'All done — great!')}</p>
                    <Link to="/supplier/today" className="mt-0.5 inline-block text-xs font-medium text-brand-700">
                        {L('আজ কী হলো · কাল কী আছে →', 'What happened today · what is tomorrow →')}
                    </Link>
                </div>
                <div className="text-lg font-semibold tabular-nums text-brand-700">{fmtNum(pct)}%</div>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <GlanceCards className="mt-3" cols="grid-cols-2 md:grid-cols-3" items={open.map(card)} max={FIRST} done={done.map(card)} />
        </Card>
    );
}

/**
 * আজ কোথায় টাকা তুলবেন — shops with dues, over-limit and oldest first, one tap to write a collection right here.
 * Shops on the app (✓) confirm it from their side before both books change.
 */
function CollectRound({ shops, by }) {
    const s = useStore();
    const { L } = s;
    const book = shops || s.supplierOutletBook; // an MR sees only the shops of their area
    const [open, setOpen] = useState(null);
    // age = the oldest unpaid bill (util dueBuckets), not the last order — a shop that keeps ordering can't hide an old bill
    const rows = book
        .filter((o) => o.outstanding > 0)
        .map((o) => ({ o, c: creditOf(s, o), d: dueBuckets(s, o) }))
        .map((r) => ({ ...r, age: r.d.oldestDays, late: r.d.late, over: r.c?.limit && r.c.used > r.c.limit }))
        .sort((a, b) => Number(!!b.over) - Number(!!a.over) || Number(!!b.late) - Number(!!a.late) || b.age - a.age || b.o.outstanding - a.o.outstanding);
    // Written in the field person's name so tonight's "টাকা জমা" knows who holds the cash (demo: first MR).
    const holder = by || (s.supplierTeam || []).find((m) => /MR/.test(m.role))?.name || 'MR';
    return (
        <Card className="p-4">
            <SectionTitle action={!by && <LinkButton to="/supplier/finance?tab=receivables" arrow>{L('সব', 'All')}</LinkButton>}>{L('আজ কোথায় টাকা তুলবেন', 'Where to collect money today')}</SectionTitle>
            {!rows.length && <EmptyState compact tone="slate" icon={Wallet} title={L('কারো কাছে বাকি নেই', 'No one owes anything')} />}
            <ul className="space-y-2">
                {rows.slice(0, 5).map(({ o, c, age, late, over }) => (
                    <li key={o.id} className={cx('lift rounded-xl border p-3', over ? 'border-rose-200' : late ? 'border-amber-200' : 'border-line')}>
                        <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                                    <PharmacyLink id={o.id}>{o.name}</PharmacyLink> {o.status === 'connected' && <Badge tone="green">✓ {L('অ্যাপে', 'on app')}</Badge>}
                                    {over && <Badge tone="red">{L('সীমা পার', 'Over limit')}</Badge>}
                                    {!over && late && <Badge tone="amber">{L(`${fmtNum(age)} দিন পুরোনো`, `${fmtNum(age)} days old`)}</Badge>}
                                    <PayHabit outlet={o} compact />
                                </div>
                                <div className="text-xs text-muted">{o.area}{c?.limit ? ` · ${L('সীমা', 'limit')} ${taka(c.limit)}` : ''}</div>
                            </div>
                            <div className="text-right">
                                <div className="font-semibold tabular-nums text-rose-700">{taka(o.outstanding)}</div>
                            </div>
                        </div>
                        {open === o.id ? (
                            <div className="mt-2">
                                {/* the one collection form (CollectForm.jsx) */}
                                <CollectForm outletId={o.id} by={holder} onDone={() => setOpen(null)} onCancel={() => setOpen(null)} />
                            </div>
                        ) : (
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <a href={`tel:${o.phone}`} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm"><Phone className="h-4 w-4" /> {L('কল', 'Call')}</a>
                                <Button onClick={() => setOpen(o.id)}><Wallet className="h-4 w-4" /> {L('টাকা নিন', 'Take money')}</Button>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
        </Card>
    );
}

/**
 * Cash each field person collected today and has not handed in yet (office / pharmacy-paid / bank money excluded).
 * Replaces the MR's "টাকা জমার খাতা": expected comes from the collections they wrote, not from memory.
 */
export function cashToHandIn(s) {
    const today = (x) => isToday(x.at);
    const rows = {};
    for (const c of (s.sup_collections || []).filter((c) => today(c) && c.method === 'Cash' && !c.fromPharmacy && c.by !== 'Office' && c.status !== 'disputed')) {
        rows[c.by] = (rows[c.by] || 0) + c.amount;
    }
    return Object.entries(rows).map(([by, collected]) => {
        const handed = (s.sup_handovers || []).filter((h) => today(h) && h.by === by).reduce((a, h) => a + h.amount, 0);
        const done = (s.sup_handovers || []).some((h) => today(h) && h.by === by);
        return { by, collected, handed, left: Math.max(0, collected - handed), done };
    });
}

// the value is saved as the note (stays Bangla); the chip shows English in English mode
const SHORT_REASONS = ['খরচ করেছে (রসিদ আছে)', 'কাল দেবে', 'হিসাবে ভুল'];
const SHORT_REASONS_EN = ['Spent it (has receipt)', 'Will give tomorrow', 'Mistake in count'];

function Handover() {
    const s = useStore();
    const { L } = s;
    const rows = cashToHandIn(s);
    const [open, setOpen] = useState(null);
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    if (!rows.length) return null;
    return (
        <div id="handover" className="mt-4 border-t border-line pt-3">
            <div className="mb-2 text-sm font-medium">{L('রাতে টাকা জমা (MR / ডেলিভারি)', 'Night cash hand-in (MR / delivery)')}</div>
            <ul className="space-y-2">
                {rows.map((r) => {
                    const diff = (parseFloat(amount) || 0) - r.left;
                    return (
                        <li key={r.by} className="rounded-xl border border-line p-3">
                            <div className="flex items-center justify-between gap-2 text-sm">
                                <div>
                                    <div className="font-medium">{r.by}</div>
                                    <div className="text-xs text-muted">{L('আজ নগদ তুলেছে', 'Cash collected today')} {taka(r.collected)}{r.handed ? ` · ${L('জমা দিয়েছে', 'handed in')} ${taka(r.handed)}` : ''}</div>
                                </div>
                                {r.left > 0 ? (
                                    <Button onClick={() => { setOpen(r.by); setAmount(String(r.left)); setNote(''); }}>{L('জমা নিন', 'Take in')} {taka(r.left)}</Button>
                                ) : (
                                    <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> {L('জমা হয়েছে', 'Handed in')}</Badge>
                                )}
                            </div>
                            {open === r.by && (
                                <div className="mt-2 space-y-2">
                                    <Input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={L('কত জমা দিল', 'How much handed in')} />
                                    {Math.round(diff) !== 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            <span className="w-full text-xs text-rose-700">{diff < 0 ? L(`${taka(-diff)} কম`, `${taka(-diff)} short`) : L(`${taka(diff)} বেশি`, `${taka(diff)} extra`)} — {L('কারণ বাছুন', 'pick a reason')}</span>
                                            {SHORT_REASONS.map((x, i) => (
                                                <button key={x} type="button" aria-pressed={note === x} onClick={() => setNote(x)} className={cx('min-h-11 rounded-full px-3 text-xs ring-1', note === x ? 'bg-ink text-white ring-ink' : 'ring-line')}>{L(x, SHORT_REASONS_EN[i])}</button>
                                            ))}
                                        </div>
                                    )}
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button variant="outline" onClick={() => setOpen(null)}>{L('বাতিল', 'Cancel')}</Button>
                                        <Button disabled={!(parseFloat(amount) >= 0) || (Math.round(diff) !== 0 && !note)} onClick={() => { s.sup_handover({ by: r.by, expected: r.left, amount: parseFloat(amount) || 0, note }); setOpen(null); }}>
                                            {Math.round(diff) === 0 ? L('মিলেছে — জমা নিলাম', 'Matches — taken in') : L('জমা নিলাম', 'Taken in')}
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

/** MR targets at a glance (live) — tap for the full cards on Team. */
function TeamPace() {
    const s = useStore();
    const { L } = s;
    const rows = Object.keys(s.sup_targets || {}).map((n) => mrProgress(s, n)).filter(Boolean);
    if (!rows.length) return null;
    const pct = (p) => fmtNum(Math.min(999, Math.round(p * 100)));
    return (
        <Card className="mt-4 p-4">
            <SectionTitle action={<LinkButton to="/supplier/team" arrow>{L('বিস্তারিত', 'Details')}</LinkButton>}>{L('MR টার্গেট — এই মাস (লাইভ)', 'MR targets — this month (live)')}</SectionTitle>
            <ul className="divide-y divide-line">
                {rows.map((g) => {
                    const behind = g.pS < g.pace - 0.05 || g.pC < g.pace - 0.05;
                    return (
                        <li key={g.name} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                            <span className="font-medium">{g.name}</span>
                            <span className="flex flex-wrap items-center gap-1.5 text-xs">
                                <Badge tone={g.pS >= g.pace - 0.05 ? 'green' : 'amber'}>{L('বিক্রি', 'Sales')} {pct(g.pS)}%</Badge>
                                <Badge tone={g.pC >= g.pace - 0.05 ? 'green' : 'amber'}>{L('আদায়', 'Collected')} {pct(g.pC)}%</Badge>
                                <span className="text-muted">{g.qualifies ? `${L('ইনসেনটিভ', 'Incentive')} ${taka(g.incentive)}` : behind ? L('পিছিয়ে', 'Behind') : L('ঠিক পথে', 'On track')}</span>
                            </span>
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}

/** দিনের হিসাব — today's collections by method and by person: what each MR must hand in tonight. */
export function DaySummary() {
    const s = useStore();
    const { L } = s;
    const day = dayNumbers(s);
    if (!day.invoices && !day.ok.length && !day.waiting) return null;
    const by = (key) => Object.entries(day.ok.reduce((a, c) => ({ ...a, [c[key]]: (a[c[key]] || 0) + c.amount }), {}));
    const METHOD = { Cash: L('নগদ', 'Cash'), bKash: 'bKash', Bank: L('ব্যাংক', 'Bank'), Nagad: L('নগদ (Nagad)', 'Nagad') };
    return (
        <Card className="mt-4 p-4">
            <SectionTitle>{L('আজকের হিসাব', "Today's account")}</SectionTitle>
            <div className="grid gap-4 sm:grid-cols-3">
                <div>
                    <div className="text-xs text-muted">{L('বিক্রি (ইনভয়েস)', 'Sales (invoices)')}</div>
                    <div className="text-lg font-semibold tabular-nums">{taka(day.sold)}</div>
                    <div className="text-xs text-muted">{L(`${fmtNum(day.invoices)}টা ইনভয়েস`, `${fmtNum(day.invoices)} invoices`)}</div>
                </div>
                <div>
                    <div className="text-xs text-muted">{L('আদায় — মাধ্যম অনুযায়ী', 'Collected — by method')}</div>
                    {by('method').map(([m, v]) => <div key={m} className="flex justify-between text-sm"><span>{METHOD[m] || m}</span><b className="tabular-nums">{taka(v)}</b></div>)}
                    {!day.ok.length && <div className="text-sm text-muted">{L('এখনো কিছু নেই', 'Nothing yet')}</div>}
                </div>
                <div>
                    <div className="text-xs text-muted">{L('কার হাতে কত (রাতে জমা দেবে)', 'Who holds how much (hands in tonight)')}</div>
                    {by('by').map(([p, v]) => <div key={p} className="flex justify-between text-sm"><span className="truncate">{p}</span><b className="tabular-nums">{taka(v)}</b></div>)}
                    {day.waiting > 0 && <div className="mt-1 text-xs text-amber-700">+ {taka(day.waiting)} {L('ফার্মেসির নিশ্চিতের অপেক্ষায়', 'waiting for pharmacy to confirm')}</div>}
                </div>
            </div>
            <Handover />
        </Card>
    );
}


/** Supplier PO status → Bangla badge (ordered = new order waiting for you). */
export const PO_STATUS = {
    ordered: { bn: 'নতুন অর্ডার', en: 'New order', tone: 'amber' },
    dispatched: { bn: 'পাঠানো হয়েছে', en: 'Dispatched', tone: 'blue' },
    received: { bn: 'ফার্মেসি পেয়েছে', en: 'Received', tone: 'green' },
};

// each "আজকের কাজ" line → its permission key (lib/permissions.js); shown only if can(key) — never by role name
const TASK_KEY = {
    visits: 'supplier-visits', restock: 'supplier-restock', deals: 'supplier-deals-reply', quote: 'supplier-demand', reply: 'supplier-messages',
    pack: 'supplier-dispatch', road: 'supplier-route', collect: 'supplier-collections-round', stock: 'supplier-stock', claim: 'supplier-claims',
    handin: 'supplier-cash-handin', confirm: 'supplier-collections-track', less: 'supplier-visits', due: 'supplier-visits',
};
// a task that belongs to a plan extra (sup_planFeatures) — off on a smaller plan; daily tasks have none
const TASK_PLAN = { road: 'route' }; // a pharmacy's restock / claims are never plan-gated (supplierOps sup_planFeatures RULE)
/** (old role → task list, kept only as the reference the default keys were built from — lib/permissions.js) */
const TASKS_BY_ROLE_REFERENCE = {
    owner: ['visits', 'restock', 'deals', 'quote', 'reply', 'pack', 'road', 'collect', 'stock', 'claim', 'handin', 'confirm'],
    office: ['visits', 'restock', 'deals', 'quote', 'reply', 'pack', 'road', 'collect', 'stock', 'claim', 'handin', 'confirm'],
    manager: ['visits', 'restock', 'deals', 'quote', 'reply', 'pack', 'road', 'collect', 'handin', 'confirm'],
    mr: ['visits', 'restock', 'deals', 'quote', 'reply', 'collect', 'handin'],
    delivery: ['road', 'handin'],
    godown: ['pack', 'road', 'stock'],
};

export default function Dashboard() {
    const can = useCan();
    const s = useStore();
    const { sup_profile, sup_relationships, supplierOutletBook, L } = s;
    // no longer opens by itself: every app open is a new session, so it covered home each time; the blue banner above
    // ("প্রোফাইলটা আপনার — একবার যাচাই করে নিন") + its button do the job (audit 2026-11-25)
    const [claimOpen, setClaimOpen] = useState(false);

    const reqs = visibleRequests(s).filter(isOpenReq);
    const newReqs = reqs.filter((r) => !r.mine);
    const pos = myPOs(s);
    // "প্যাক করে পাঠান" = only what the godown can really send; the rest waits for the company ("কোম্পানি থেকে আনুন")
    const pending = pos.filter((p) => p.status === 'ordered' && canFill(s.sup_stock || [], p));
    const wanted = needFromCompany(s); // "পরে দেব" / open orders + short-list asks, beyond the godown
    const todayDeliv = pos.filter((p) => p.status === 'dispatched' || (p.status === 'received' && p.receivedAt && isToday(p.receivedAt)));
    const acc = orgAccess(s, 'supplier');
    const meName = acc.member?.name;
    const field = ['mr', 'delivery'].includes(acc.role); // works for themselves: own shops / own route / own cash
    const shops = shopsInScope(s, acc);
    const shopIds = new Set(shops.map((o) => o.id));
    const receivable = shops.reduce((a, o) => a + o.outstanding, 0);
    const connected = supplierOutletBook.filter((o) => o.status === 'connected').length;
    const n = (v) => fmtNum(v);
    const day = dayNumbers(s);
    const over = supplierOutletBook.map((o) => creditOf(s, o)).filter((c) => c && c.limit && c.used > c.limit);
    const dueShops = shops.filter((o) => o.outstanding > 0);
    const autoLists = newReqs.filter((r) => r.auto).length;
    const dispatched = pos.filter((p) => p.status === 'dispatched');
    const waitingCols = (s.sup_collections || []).filter((c) => c.status === 'pending');
    const lowStock = (s.sup_catalog || []).filter((c) => c.available).map((c) => s.medicineById(c.medicineId)).filter((m) => m && isLowStock(s.sup_stock || [], m));
    const toHandIn = cashToHandIn(s).filter((r) => r.left > 0 && (!field || r.by === meName));
    const stopsLeft = routeStops(s).filter((x) => !x.done && (acc.role !== 'delivery' || x.p.deliveryBy === meName));
    const msgShops = shops.filter((o) => unreadOf(s, pairKey(ME, o.id), 'supplier') > 0);
    const toClaim = (sup_profile.companies || []).map((c) => companyBook(s, c)).filter((b) => b.unclaimed.length);
    const takeOrder = useTakeOrder();
    const [asking, setAsking] = useState(false);

    // The supplier's day in order: quote → pack & send → (on the way) → collect → wait for confirmations.
    // shops' order cards waiting for our answer (new list or the shop bargained) — docs/cross/order-deal.md
    const dealsTodo = (s.dl_deals || []).filter((d) => d.supplierId === ME && ['sent', 'countered'].includes(d.status));
    // shops that chose us: medicines at / under their limit, not yet offered (mock/slices/restock.js)
    const restockLow = rsSettingsOf(s).see === 'none' ? [] : restockRows(s).filter((r) => r.rule.supplierId === ME && r.low && !r.busy);
    // today's route: an MR sees own shops; others see every MR's (mock/slices/mrRoute.js)
    const mrIds = (s.supplierTeam || []).filter((m) => /MR/.test(m.role) && (acc.role !== 'mr' || m.name === acc.member?.name)).map((m) => m.id);
    const quiet = orderingLess(s, shops); // regular shops that went quiet — MR sees own area only
    const dueToday = orderDueToday(s, shops); // today is their order day and nothing came yet — call before they buy elsewhere
    const todayVisits = mrIds.flatMap((id) => routeDay(s, id, new Date())).filter((x) => !x.visited);
    const tasks = [
        { id: 'visits', icon: MapPinned, to: '/supplier/visits', n: todayVisits.length, t: L('আজকের ভিজিট', "Today's visits"), sub: todayVisits.length ? L(`${n(todayVisits.length)}টা দোকান — কী লাগবে, তৈরি আছে`, `${n(todayVisits.length)} shops — what they need is ready`) : L('আজ কোনো দোকান বাকি নেই', 'No shop left today') },
        { id: 'due', icon: Phone, to: '/supplier/pharmacies?tab=today', n: dueToday.length, t: L('আজ অর্ডারের দিন — এখনো আসেনি', "Today is their order day — not in yet"), sub: dueToday.length ? dueToday.slice(0, 3).map((x) => x.outlet.name).join(', ') + L(' — ফোন / WhatsApp করুন, আগের লিস্ট তৈরি', ' — call / WhatsApp, last list is ready') : L('যাদের আজ দেওয়ার কথা, সবাই দিয়েছে', 'Everyone due today has ordered') },
        { id: 'less', icon: Store, to: '/supplier/pharmacies?tab=less', n: quiet.length, t: L('অনেকদিন অর্ডার দেয়নি — খোঁজ নিন', 'Not ordered for long — check in'), sub: quiet.length ? quiet.slice(0, 3).map((x) => `${x.outlet.name} (${L(`${n(x.since)} দিন`, `${n(x.since)} days`)})`).join(', ') : L('নিয়মিত দোকান সবাই অর্ডার দিচ্ছে', 'All regular shops are ordering') },
        { id: 'restock', icon: Package, to: '/supplier/restock', n: restockLow.length, t: L('দোকানে স্টক কমেছে — “নিয়ে আসব?” পাঠান', 'Shop stock is low — send “Shall I bring?”'), sub: restockLow.length ? L(`${n(restockLow.length)}টা ওষুধ: `, `${n(restockLow.length)} medicines: `) + restockLow.slice(0, 3).map((r) => r.med.brand).join(', ') : L('কোনো দোকানে আপনার ওষুধ কমেনি', 'None of your medicines is low at any shop') },
        { id: 'deals', icon: Package, to: '/supplier/order-talk', n: dealsTodo.length, t: L('দোকানের অর্ডারে উত্তর দিন', 'Reply to shop orders'), sub: dealsTodo.length ? L(`${n(dealsTodo.length)}টা — লাইন ধরে আছে / দাম / কম / নেই`, `${n(dealsTodo.length)} — line by line: have / price / less / none`) : L('সব অর্ডারের উত্তর দেওয়া হয়েছে', 'All orders replied') },
        { id: 'quote', icon: Radar, to: '/supplier/demand', n: newReqs.length, t: L('চাহিদায় দাম দিন', 'Give prices on demand'), sub: newReqs.length ? L(`${n(newReqs.length)}টা নতুন${autoLists ? ` · ${n(autoLists)}টা জমা চাহিদা (নিজে থেকে আসে)` : ''}`, `${n(newReqs.length)} new${autoLists ? ` · ${n(autoLists)} saved demand lists (come by themselves)` : ''}`) : L('নতুন চাহিদা নেই', 'No new demand') },
        { id: 'reply', icon: MessagesSquare, to: '/supplier/messages', n: msgShops.length, t: L('দোকানের মেসেজ — উত্তর দিন', 'Shop messages — reply'), sub: msgShops.length ? msgShops.map((o) => o.name).join(', ') : L('নতুন মেসেজ নেই', 'No new messages') },
        { id: 'pack', icon: Package, to: '/supplier/orders?tab=new', n: pending.length, t: L('অর্ডার প্যাক করে পাঠান', 'Pack and send orders'), sub: pending.length ? `${L(`${n(pending.length)}টা অর্ডার`, `${n(pending.length)} orders`)} · ${taka(pending.reduce((a, p) => a + poTotal(p), 0))}` : L('সব অর্ডার পাঠানো হয়েছে', 'All orders sent') },
        { id: 'road', icon: Truck, to: '/supplier/route', n: stopsLeft.length, t: L('ডেলিভারি রুট — দোকানে পৌঁছে দিন', 'Delivery route — deliver to shops'), sub: stopsLeft.length ? `${L(`${n(stopsLeft.length)}টা দোকান`, `${n(stopsLeft.length)} shops`)} · ${[...new Set(stopsLeft.map((x) => x.p.deliveryBy))].join(', ')}` : dispatched.length ? L(`${n(dispatched.length)}টা পথে — ফার্মেসি বুঝে নিলেই ইনভয়েস`, `${n(dispatched.length)} on the way — invoice once the pharmacy receives`) : L('রুটে কিছু নেই', 'Nothing on the route') },
        { id: 'collect', icon: Wallet, to: acc.can('finance') ? '/supplier/finance?tab=receivables' : '/supplier', n: dueShops.length, t: L('আজ টাকা তুলুন', 'Collect money today'), sub: dueShops.length ? L(`${n(dueShops.length)}টা দোকানে ${taka(receivable)} — নিচের লিস্ট`, `${taka(receivable)} at ${n(dueShops.length)} shops — list below`) : L('কারো কাছে বাকি নেই', 'No one owes anything') },
        // shops already waiting comes first: it opens "মাল তুলুন" with those lines on top
        wanted.length
            ? { id: 'stock', wait: true, icon: Boxes, to: '/supplier/stock?in=1', n: wanted.length, t: L('দোকান চেয়েছে, গুদামে নেই — কোম্পানি থেকে আনুন', 'Shops asked, not in warehouse — bring from company'), sub: wanted.slice(0, 3).map((w) => s.medicineById(w.medicineId)?.brand).join(', ') + (lowStock.length ? L(` · আরও ${n(lowStock.length)}টা কম স্টক`, ` · ${n(lowStock.length)} more low stock`) : '') }
            : { id: 'stock', icon: Boxes, to: '/supplier/stock?tab=low', n: lowStock.length, t: L('কম স্টক — কোম্পানিতে অর্ডার দিন', 'Low stock — order from company'), sub: lowStock.length ? lowStock.slice(0, 3).map((m) => m.brand).join(', ') : L('গুদামে সব যথেষ্ট আছে', 'Warehouse has enough of everything') },
        { id: 'claim', icon: Building2, to: '/supplier/companies', n: toClaim.length, t: L('কোম্পানিতে ফেরত/মেয়াদের দাবি পাঠান', 'Send return/expiry claims to companies'), sub: toClaim.length ? toClaim.map((b) => `${b.company} ${taka(b.unclaimedAmount)}`).join(' · ') : L('সব দাবি পাঠানো হয়েছে', 'All claims sent') },
        field
            ? { id: 'handin', icon: HandCoins, to: '/supplier', n: toHandIn.length, t: L('আজকের তোলা টাকা অফিসে জমা দিন', "Hand in today's cash at the office"), sub: toHandIn.length ? L(`আপনার হাতে ${taka(toHandIn[0].left)}`, `You hold ${taka(toHandIn[0].left)}`) : L('জমা দেওয়ার কিছু নেই', 'Nothing to hand in') }
            : { id: 'handin', icon: HandCoins, to: '/supplier/today#handover', n: toHandIn.length, t: L('রাতে MR-এর টাকা জমা নিন', "Take in MRs' cash tonight"), sub: toHandIn.length ? toHandIn.map((r) => `${r.by} ${taka(r.left)}`).join(' · ') : L('হাতে কারো টাকা জমা বাকি নেই', 'No one has cash left to hand in') },
        { id: 'confirm', icon: Clock, to: '/supplier/finance?tab=collections', n: waitingCols.length, t: L('ফার্মেসির নিশ্চিতের অপেক্ষায়', 'Waiting for pharmacy to confirm'), sub: waitingCols.length ? `${L(`${n(waitingCols.length)}টা আদায়`, `${n(waitingCols.length)} collections`)} · ${taka(waitingCols.reduce((a, c) => a + c.amount, 0))}` : L('সব আদায় নিশ্চিত', 'All collections confirmed') },
    ].filter((t) => can(TASK_KEY[t.id]) && supplierHas(s, TASK_PLAN[t.id]));

    return (
        <div>
            <PageHeader
                title={acc.isOwner ? L('আসসালামু আলাইকুম, রহমান ভাই', 'Welcome back') : L(`আসসালামু আলাইকুম, ${meName?.split(' ')[0]}`, `Welcome, ${meName?.split(' ')[0]}`)}
                en="Supplier home"
                subtitle={acc.isOwner ? sup_profile.name : `${acc.roleBn} · ${sup_profile.name}`}
                primary={acc.can('take_order') ? { label: L('অর্ডার নিন', 'Take order'), icon: ClipboardPen, onClick: () => takeOrder() } : undefined}
                // শর্ট লিস্ট — a shop asked, I did not have it (phone / counter); the count says what is waiting
                actions={
                    <Button variant="outline" onClick={() => setAsking(true)}>
                        <ClipboardList className="h-4 w-4" /> {L('নেই — লিখে রাখি', "Don't have — note it")}{openAsks(s).length ? ` · ${n(openAsks(s).length)}` : ''}
                    </Button>
                }
            />
            <AskSheet open={asking} onClose={() => setAsking(false)} />

            {acc.role === 'mr' && <div className="mb-4"><MrTargetCard name={meName} compact /></div>}

            {/* the "N ফার্মেসি আপনাকে…" banner only while the profile is not claimed (then it is a job); after that the
                same numbers live on ফার্মেসি */}
            {acc.isOwner && !sup_profile.claimed && <div className={cx('mb-4 rounded-2xl p-4', sup_profile.claimed ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'bg-brand-700 text-white')}>
                <div className="flex items-start gap-3">
                    <BadgeCheck className="h-7 w-7 shrink-0" />
                    <div className="min-w-0 flex-1">
                        <div className="text-[17px] font-semibold">{L(`${n(sup_relationships.length)}টি ফার্মেসি আপনাকে সাপ্লায়ার হিসেবে রেখেছে`, `${n(sup_relationships.length)} pharmacies keep you as a supplier`)}</div>
                        <div className={cx('mt-0.5 text-sm', sup_profile.claimed ? 'text-emerald-800' : 'text-white/80')}>
                            {sup_profile.claimed
                                ? L(`${n(sup_relationships.filter((r) => r.linked).length)}টি সম্পর্ক যুক্ত · ${n(connected)}টি সংযুক্ত · আপনার এলাকায় ${n(reqs.length)}টি খোলা চাহিদা`, `${n(sup_relationships.filter((r) => r.linked).length)} links added · ${n(connected)} connected · ${n(reqs.length)} open demands in your area`)
                                : L(`${n(connected)}টি সংযুক্ত, আপনার এলাকায় ${n(reqs.length)}টি চাহিদা খোলা। প্রোফাইল দাবি করলে সব এক জায়গায় পাবেন।`, `${n(connected)} connected, ${n(reqs.length)} open demands in your area. Claim the profile to get everything in one place.`)}
                        </div>
                    </div>
                </div>
                {!sup_profile.claimed && (
                    <Button data-tour="sup-claim" variant="soft" className="mt-3 w-full sm:w-auto" onClick={() => setClaimOpen(true)}>
                        <ShieldCheck className="h-4 w-4" /> {L('প্রোফাইলটা আপনার — একবার যাচাই করে নিন', 'This profile is yours — verify it once')}
                    </Button>
                )}
            </div>}

            {acc.can('finance') && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <TodayMoney day={day} n={n} canBook={can('supplier-finance-view')} />
                <DueAging shops={shops} receivable={receivable} overCount={over.length} n={n} />
            </div>}

            <div className={cx('grid gap-4', acc.can('collect') && acc.role !== 'delivery' && 'lg:grid-cols-[1.1fr_1fr]', acc.can('finance') && 'mt-4')}>
                <SupplierTasks tasks={tasks} />
                {acc.can('collect') && acc.role !== 'delivery' && <CollectRound shops={shops} by={field ? meName : undefined} />}
            </div>

            {(acc.isOwner || acc.can('team')) && <TeamPace />}
            {/* "আজকের হিসাব" (by method, by person, MR hand-in) is on আজ (SupplierToday) — today's sale and collection
                are already the first tile here */}
            {!acc.can('finance') && field && toHandIn.length > 0 && (
                <Card className="mt-4 p-4 text-sm">{L('আজ আপনি নগদ তুলেছেন — অফিসে ', 'You collected cash today — hand in ')}<b>{taka(toHandIn[0].left)}</b>{L(' জমা দিন। অফিস "জমা নিন" চাপলে হিসাব মিলবে।', ' at the office. The account matches when the office taps "Take in".')}</Card>
            )}

            {/* "নতুন চাহিদা" / "অর্ডার" preview cards removed — the same work is already a line in "আজকের কাজ" */}
            {acc.isOwner && <ClaimFlow open={claimOpen} onClose={() => setClaimOpen(false)} />}
        </div>
    );
}

function ClaimFlow({ open, onClose }) {
    const { sup_profile, sup_relationships, sup_claim, notify, L } = useStore();
    const [step, setStep] = useState(1);
    const [otp, setOtp] = useState('');
    const [picked, setPicked] = useState(() => sup_relationships.filter((r) => r.phoneMatch).map((r) => r.id));
    const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

    const footer =
        step === 1 ? (
            <Button className="w-full" size="lg" onClick={() => { setStep(2); notify(L(`OTP পাঠানো হয়েছে ${sup_profile.phone}-এ (ডেমো: যেকোনো ৬ সংখ্যা)`, `OTP sent to ${sup_profile.phone} (demo: any 6 digits)`)); }}>{L('OTP পাঠান', 'Send OTP')}</Button>
        ) : step === 2 ? (
            <Button className="w-full" size="lg" disabled={otp.length !== 6} onClick={() => setStep(3)}>{L('যাচাই করুন', 'Verify')}</Button>
        ) : step === 3 ? (
            <Button className="w-full" size="lg" disabled={!picked.length} onClick={() => { sup_claim(picked); setStep(4); }}>{L(`${fmtNum(picked.length)}টি সম্পর্ক যুক্ত করুন`, `Link ${fmtNum(picked.length)} pharmacies`)}</Button>
        ) : (
            <Button className="w-full" size="lg" onClick={onClose}>{L('ড্যাশবোর্ডে যান', 'Go to dashboard')}</Button>
        );

    return (
        // multi-step, must-finish flow → Modal (steps inside the same overlay, no outside-click close)
        <Modal open={open} onClose={onClose} title={step === 3 ? L('আপনার সম্ভাব্য ফার্মেসি', 'Your likely pharmacies') : L('আপনার সাপ্লায়ার প্রোফাইল দাবি করুন', 'Claim your supplier profile')} footer={footer}>
            {step === 1 && (
                <div className="space-y-3 text-sm">
                    <p>{L('বিভিন্ন ফার্মেসি তাদের খাতায় আপনাকে সাপ্লায়ার হিসেবে রেখেছে। প্রোফাইল দাবি করলে তাদের ওষুধের চাহিদা, অর্ডার আর হিসাব সরাসরি এখানে পাবেন।', 'Several pharmacies keep you as a supplier in their books. Claim the profile to get their medicine demand, orders and accounts right here.')}</p>
                    <Card className="p-3">
                        <div className="font-semibold">{sup_profile.name}</div>
                        <div className="text-muted">{sup_profile.code} · {sup_profile.phone}</div>
                    </Card>
                    <p className="text-xs text-muted">{L('এই নম্বরে OTP যাবে। পুরোনো হিসাব কিছু মুছবে না — শুধু যুক্ত হবে।', 'The OTP goes to this number. No old record is deleted — only linked.')}</p>
                </div>
            )}
            {step === 2 && (
                <div className="space-y-2">
                    <div className="text-sm">{L(`${sup_profile.phone}-এ পাঠানো ৬ সংখ্যার কোড দিন`, `Enter the 6-digit code sent to ${sup_profile.phone}`)}</div>
                    <Input inputMode="numeric" autoFocus maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} className="text-center text-2xl tracking-[0.5em]" placeholder="••••••" aria-label={L('OTP কোড', 'OTP code')} />
                    <LinkButton onClick={() => notify(L('OTP আবার পাঠানো হয়েছে', 'OTP sent again'))}>{L('আবার পাঠান', 'Send again')}</LinkButton>
                </div>
            )}
            {step === 3 && (
                <div className="space-y-2">
                    <div className="rounded-2xl bg-brand-50 p-3 text-sm font-medium text-brand-900">{L(`${fmtNum(sup_relationships.length)}টি ফার্মেসির খাতায় আপনাকে পাওয়া গেছে`, `Found you in ${fmtNum(sup_relationships.length)} pharmacy books`)}</div>
                    <p className="text-xs text-muted">{L('ফার্মেসিগুলো আপনাকে বিভিন্ন নামে রেখেছে। যেগুলো আপনার, টিক দিন।', 'Pharmacies saved you under different names. Tick the ones that are yours.')}</p>
                    {sup_relationships.map((r) => (
                        <CheckRow
                            key={r.id}
                            checked={picked.includes(r.id)}
                            onChange={() => toggle(r.id)}
                            className="ring-1 ring-line"
                            label={<span className="font-medium">{r.pharmacy} <span className="font-normal text-muted">· {r.area}</span></span>}
                            hint={L(`"${r.savedAs}" নামে · ${fmtNum(r.purchases)}টি কেনা`, `as "${r.savedAs}" · ${fmtNum(r.purchases)} purchases`)}
                            right={r.phoneMatch ? <Badge tone="green">{L('মোবাইল মিলেছে', 'Mobile matched')}</Badge> : <Badge tone="amber">{L('নাম মিলেছে', 'Name matched')}</Badge>}
                        />
                    ))}
                </div>
            )}
            {step === 4 && (
                <div className="py-6 text-center">
                    <BadgeCheck className="mx-auto h-12 w-12 text-emerald-600" />
                    <div className="mt-2 text-lg font-semibold">{L('প্রোফাইল দাবি হয়েছে', 'Profile claimed')}</div>
                    <p className="mt-1 text-sm text-muted">{L('লাইসেন্স (KYC) যাচাই হলে ✓ যাচাই করা ব্যাজ পাবেন। এখন থেকেই চাহিদা ও অর্ডার পাবেন।', 'Once the licence (KYC) is checked you get the ✓ verified badge. You get demand and orders from now on.')}</p>
                </div>
            )}
        </Modal>
    );
}
