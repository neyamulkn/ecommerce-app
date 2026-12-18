// এক নজরে — the quick drawer when a customer is tapped (owner 2026-11-27: "main summery jeh gula daily lage … drawer a,
// full details new page"). Only what a counter needs today, the full page one tap away:
//   4 jobs (বিক্রি করুন · টাকা নিন · কল · WhatsApp) · 4 numbers · ≤3 "এখন যা করার" · নিয়মিত ওষুধ → "আবার দিন" ·
//   শেষ ৫টা কেনা (tap → that bill on the full page) · "পুরো পাতা →".
// The parts are exported and the full page's ওভারভিউ uses the same ones — one calculation (customerBook.js), two sizes.
// Rule (so the drawer never grows into a page): 4 numbers, 3 to-dos, 5 medicines, 5 bills. Anything more → the page.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, HandCoins, Phone, MessageCircle, ChevronRight, AlertTriangle, RotateCcw, CheckCircle2, Receipt } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Drawer } from '../../ui/kit';
import { openQuick } from './QuickSheet';
import { comingLess } from './auto/comingLess';
import { customerApp } from '../../lib/contact';
import { CUSTOMER_PEEK_EVT } from './PartyLink';
import { customerBills, customerMeds, customerSums } from './customerBook';
import useCan from '../../lib/useCan';
import { taka, fmtDate, fmtQty, digits as numText, daysUntil, cx } from '../../lib/format';

const phoneOk = (c) => String(c?.phone || '').replace(/\D/g, '').length >= 11;
const waLink = (phone) => `https://wa.me/88${String(phone || '').replace(/\D/g, '')}`;

/** Everything the drawer and the page read for one customer. */
export function useCustomer(id) {
    const st = useStore();
    const c = (st.customers || []).find((x) => x.id === Number(id) || String(x.id) === String(id));
    const bills = useMemo(() => customerBills(st, c), [st, c]);
    const meds = useMemo(() => customerMeds(bills), [bills]);
    const sums = useMemo(() => customerSums(bills), [bills]);
    return { st, c, bills, meds, sums };
}

/** Start a sale for this customer (with lines = "আবار দিন"): the sale page opens with them picked. */
export function useSellTo() {
    const { sendToPos, L } = useStore();
    const nav = useNavigate();
    return (c, lines = []) => {
        sendToPos(lines, { customerId: c.id, title: lines.length ? L(`${c.name} — আগের ওষুধ আবার`, `${c.name} — same medicines again`) : L(`${c.name}-এর বিক্রি`, `Sale for ${c.name}`) });
        nav('/pharmacy/pos');
    };
}

/** The 4 daily jobs. variant 'grid' (drawer) or 'head' (page header: a row of 4 tiles on a phone). */
export function CustomerJobs({ c, className, tile = '!h-14 flex-col !gap-0.5 !px-1 whitespace-nowrap !text-xs', bare, noSell }) {
    // drawer default: icon over the word — 4 equal tiles fit a 360px phone and the 420px drawer without cutting a label
    const { L } = useStore();
    const can = useCan();
    const sell = useSellTo();
    const btn = cx('inline-flex items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium hover:bg-slate-50', tile || 'h-11');
    const Wrap = bare ? ({ children }) => <>{children}</> : ({ children }) => <div className={cx('grid grid-cols-4 gap-2', className)}>{children}</div>;
    return (
        <Wrap>
            {!noSell && (
                <Button onClick={() => sell(c)} className={tile}>
                    <ShoppingCart className="h-4 w-4 shrink-0" /> {L('বিক্রি', 'Sell')}
                </Button>
            )}
            {can('pharmacy-dues-collect') ? (
                <Button variant="outline" onClick={() => openQuick('collect', { customerId: c.id })} className={tile}>
                    <HandCoins className="h-4 w-4 shrink-0" /> {L('টাকা নিন', 'Take money')}
                </Button>
            ) : (
                <span />
            )}
            {phoneOk(c) ? (
                <a href={`tel:${c.phone}`} className={btn}>
                    <Phone className="h-4 w-4 shrink-0" /> {L('কল', 'Call')}
                </a>
            ) : (
                <span className={cx(btn, 'border-dashed text-xs text-muted hover:bg-transparent')}>{L('নম্বর নেই', 'No number')}</span>
            )}
            {phoneOk(c) ? (
                <a href={waLink(c.phone)} target="_blank" rel="noreferrer" className={cx(btn, 'text-emerald-700 hover:bg-emerald-50')}>
                    <MessageCircle className="h-4 w-4 shrink-0" /> WhatsApp
                </a>
            ) : (
                <span />
            )}
        </Wrap>
    );
}

/** 4 numbers: বাকি · শেষ এসেছেন · এই মাসে · মোট কেনা. */
export function CustomerNumbers({ c, sums, className }) {
    const { L } = useStore();
    const age = c.due > 0 && c.since ? -daysUntil(c.since) : 0;
    const lastDays = sums.last ? -daysUntil(String(sums.last).slice(0, 10)) : null;
    const cells = [
        { k: L('বাকি', 'Due'), v: taka(c.due), tone: c.due > 0 && 'text-amber-700', sub: c.due > 0 ? [age > 0 ? L(`${numText(age)} দিনের`, `${numText(age)} days old`) : L('আজকের', 'today'), c.limit ? L(`সীমা ${taka(c.limit)}`, `limit ${taka(c.limit)}`) : ''].filter(Boolean).join(' · ') : c.advance > 0 ? L(`অগ্রিম ${taka(c.advance)}`, `advance ${taka(c.advance)}`) : L('বাকি নেই', 'No due') },
        { k: L('শেষ এসেছেন', 'Last came'), v: sums.last ? fmtDate(sums.last) : '—', sub: lastDays == null ? '' : lastDays <= 0 ? L('আজ', 'today') : L(`${numText(lastDays)} দিন আগে`, `${numText(lastDays)} days ago`) },
        { k: L('এই মাসে', 'This month'), v: taka(sums.month), sub: L(`${numText(sums.monthVisits)} বার`, `${numText(sums.monthVisits)} times`) },
        { k: L('মোট কেনা', 'Bought in all'), v: taka(sums.spent), sub: [L(`${numText(sums.visits)} বার`, `${numText(sums.visits)} times`), sums.first && L(`${fmtDate(sums.first)} থেকে`, `since ${fmtDate(sums.first)}`)].filter(Boolean).join(' · ') },
    ];
    return (
        <div className={cx('grid grid-cols-2 gap-2', className)}>
            {cells.map((x) => (
                <div key={x.k} className="rounded-xl bg-slate-50 p-3">
                    <div className="text-xs text-muted">{x.k}</div>
                    <div className={cx('text-lg font-semibold tabular-nums', x.tone)}>{x.v}</div>
                    {x.sub && <div className="text-[11px] text-muted">{x.sub}</div>}
                    {x.k === L('বাকি', 'Due') && c.limit && c.due > c.limit ? <Badge tone="red" className="mt-1">{L('সীমা পার', 'Over limit')}</Badge> : null}
                </div>
            ))}
        </div>
    );
}

/** ≤3 things to do with this customer today, each with its button. */
export function CustomerTodo({ c, meds, max = 3 }) {
    const st = useStore();
    const { L } = st;
    const sell = useSellTo();
    const can = useCan();
    const due = meds.filter((m) => m.dueAgain);
    const less = useMemo(() => comingLess(st).find((x) => x.c?.id === c.id), [st, c.id]);
    const age = c.due > 0 && c.since ? -daysUntil(c.since) : 0;
    const items = [
        c.due > 0 && age >= 30 && { tone: 'red', t: L(`বাকি ${taka(c.due)} — ${numText(age)} দিনের পুরোনো`, `Due ${taka(c.due)} — ${numText(age)} days old`), act: can('pharmacy-dues-collect') && { label: L('টাকা নিন', 'Take money'), run: () => openQuick('collect', { customerId: c.id }) } },
        c.limit && c.due > c.limit && { tone: 'red', t: L('বাকির সীমা পার — আর বাকিতে দেবেন না', 'Over the credit limit — no more credit') },
        due.length > 0 && { tone: 'amber', t: L(`আবার লাগার সময়: ${due.map((m) => m.m.brand).join(', ')}`, `Due again: ${due.map((m) => m.m.brand).join(', ')}`), act: { label: L('আবার দিন', 'Give again'), run: () => sell(c, due.map((m) => ({ medicineId: m.id, qty: m.lastQty, unit: m.unit }))) } },
        less && { tone: 'amber', t: L(`আসা কমেছে — ${numText(less.daysSince)} দিন আসেননি`, `Coming less — ${numText(less.daysSince)} days since`), act: phoneOk(c) && { label: L('কল', 'Call'), href: `tel:${c.phone}` } },
    ]
        .filter(Boolean)
        .slice(0, max);
    if (!items.length)
        return (
            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                <CheckCircle2 className="h-4 w-4" /> {L('এই কাস্টমারের সাথে কিছু আটকে নেই।', 'Nothing waiting with this customer.')}
            </p>
        );
    const cls = { red: 'bg-rose-50 ring-rose-200', amber: 'bg-amber-50 ring-amber-200' };
    return (
        <ul className="space-y-2">
            {items.map((x, i) => (
                <li key={i} className={cx('flex items-center gap-3 rounded-xl px-3 py-2 ring-1', cls[x.tone])}>
                    <AlertTriangle className={cx('h-4 w-4 shrink-0', x.tone === 'red' ? 'text-rose-600' : 'text-amber-600')} />
                    <span className="min-w-0 flex-1 text-sm font-medium">{x.t}</span>
                    {x.act &&
                        (x.act.href ? (
                            <a href={x.act.href} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200">
                                {x.act.label}
                            </a>
                        ) : (
                            <button type="button" onClick={x.act.run} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200">
                                {x.act.label}
                            </button>
                        ))}
                </li>
            ))}
        </ul>
    );
}

/** নিয়মিত ওষুধ (3+ times) — tick and "আবার দিন" fills the sale with the last quantity of each. */
export function RegularMeds({ c, meds, max = 5, onMore }) {
    const { L } = useStore();
    const sell = useSellTo();
    const regular = meds.filter((m) => m.regular);
    const shown = regular.slice(0, max);
    const [pick, setPick] = useState(() => Object.fromEntries(shown.map((m) => [m.id, regular.some((x) => x.dueAgain) ? m.dueAgain : true])));
    if (!regular.length) return <p className="text-sm text-muted">{L('এখনো ৩ বারের বেশি কোনো ওষুধ নেননি।', 'No medicine bought 3+ times yet.')}</p>;
    const picked = shown.filter((m) => pick[m.id]);
    return (
        <div>
            <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                {shown.map((m) => (
                    <li key={m.id}>
                        <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                            <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={!!pick[m.id]} onChange={(e) => setPick({ ...pick, [m.id]: e.target.checked })} />
                            <span className="min-w-0 flex-1">
                                <span className="font-medium">{m.m.brand}</span> {m.dueAgain && <Badge tone="amber">{L('আবার লাগবে', 'Due again')}</Badge>}
                                <span className="block text-xs text-muted">
                                    {[L(`${numText(m.times)} বার`, `${numText(m.times)} times`), m.gap && L(`~${numText(m.gap)} দিনে`, `~every ${numText(m.gap)} days`), L(`শেষ ${fmtDate(m.last)}`, `last ${fmtDate(m.last)}`)].filter(Boolean).join(' · ')}
                                </span>
                            </span>
                            <span className="shrink-0 text-xs text-muted">{fmtQty(m.lastQty, m.unit)}</span>
                        </label>
                    </li>
                ))}
            </ul>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button disabled={!picked.length} onClick={() => sell(c, picked.map((m) => ({ medicineId: m.id, qty: m.lastQty, unit: m.unit })))}>
                    <RotateCcw className="h-4 w-4" /> {L(`আবার দিন (${numText(picked.length)})`, `Give again (${numText(picked.length)})`)}
                </Button>
                {(regular.length > shown.length || onMore) && (
                    <button type="button" onClick={onMore} className="text-xs font-medium text-brand-700">
                        {L(`সব ওষুধ (${numText(meds.length)}টা) →`, `All medicines (${numText(meds.length)}) →`)}
                    </button>
                )}
            </div>
        </div>
    );
}

/** The quick drawer itself. */
export default function CustomerPeek({ id, onClose }) {
    const { st, c, bills, meds, sums } = useCustomer(id);
    const { L } = st;
    const nav = useNavigate();
    if (!c) return null;
    const page = `/pharmacy/customers/${c.id}`;
    return (
        <Drawer
            open
            onClose={onClose}
            title={c.name}
            subtitle={[customerApp(st, c) && L('অ্যাপে আছে', 'On the app'), c.nickname && `“${c.nickname}”`, c.phone && numText(c.phone), c.address].filter(Boolean).join(' · ') || L('নম্বর নেই', 'No number')}
            headerExtra={
                <Link to={page} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
                    {L('পুরো পাতা', 'Full page')} <ChevronRight className="h-3.5 w-3.5" />
                </Link>
            }
        >
            <div className="space-y-4">
                <CustomerJobs c={c} />
                <CustomerNumbers c={c} sums={sums} />
                <section>
                    <div className="mb-1.5 text-[13px] font-medium">{L('এখন যা করার', 'To do now')}</div>
                    <CustomerTodo c={c} meds={meds} />
                </section>
                <section>
                    <div className="mb-1.5 text-[13px] font-medium">{L('নিয়মিত যে ওষুধ নেন', 'Medicines they take regularly')}</div>
                    <RegularMeds c={c} meds={meds} onMore={() => nav(`${page}?tab=meds`)} />
                </section>
                <section>
                    <div className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium">
                        <span>{L('শেষ ৫টা কেনা', 'Last 5 purchases')}</span>
                        <Link to={`${page}?tab=bills`} className="text-xs font-normal text-brand-700">
                            {L(`সব (${numText(bills.length)}) →`, `All (${numText(bills.length)}) →`)}
                        </Link>
                    </div>
                    {!bills.length ? (
                        <p className="text-sm text-muted">{L('এই নামে এখনো কোনো বিক্রি নেই।', 'No sale in this name yet.')}</p>
                    ) : (
                        <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                            {bills.slice(0, 5).map((b) => (
                                <li key={b.id}>
                                    <Link to={`${page}?tab=bills&bill=${encodeURIComponent(b.id)}`} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                                        <Receipt className="h-4 w-4 shrink-0 text-muted" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate">{b.lines.map((l) => l.m?.brand).filter(Boolean).join(', ') || (b.old ? L('আগের খাতা', 'Old book') : b.id)}</span>
                                            <span className="block text-xs text-muted">
                                                {fmtDate(b.at)}
                                                {b.total > b.paid ? ` · ${L('বাকি', 'due')} ${taka(b.total - b.paid)}` : ''}
                                            </span>
                                        </span>
                                        <b className="shrink-0 tabular-nums">{taka(b.total)}</b>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
                <Link to={page} className="flex h-11 items-center justify-center gap-1 rounded-xl bg-slate-50 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-brand-50">
                    {L('পুরো পাতা — খাতা, সব ওষুধ, রোগী, পয়েন্ট', 'Full page — book, all medicines, patient, points')} <ChevronRight className="h-4 w-4" />
                </Link>
            </div>
        </Drawer>
    );
}

/** Mounted once in the pharmacy shell: the customer drawer any CustomerLink opens (the customer list keeps its own). */
export function CustomerPeekHost() {
    const [id, setId] = useState(null);
    useEffect(() => {
        const on = (e) => setId(e.detail?.id ?? null);
        window.addEventListener(CUSTOMER_PEEK_EVT, on);
        return () => window.removeEventListener(CUSTOMER_PEEK_EVT, on);
    }, []);
    return id != null ? <CustomerPeek id={id} onClose={() => setId(null)} /> : null;
}
