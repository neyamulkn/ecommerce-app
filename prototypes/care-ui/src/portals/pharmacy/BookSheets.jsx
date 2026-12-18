// The drawers behind every report row (owner 2026-11-24: "company hole oy company details, osud hole osud details"):
//   MedSheet   — one medicine: facts line, cards, day-by-day bars, last 5 ledger lines → full ওষুধের খাতা page
//   GroupSheet — a company (with its purchase slab) or a supplier: cards, top 5 medicines (tap → MedSheet), last purchases
//   TargetModal — set / change a company's purchase slab
// Used by কেনা-বেচার হিসাব (SalesBook.jsx) and স্টকের হিসাব (Reports.jsx) — same drawer, same numbers, wherever you tap.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Target } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Drawer, Field, Input, Modal, Select } from '../../ui/kit';
import { taka, fmtQty, fmtNum, fmtDate, digits, unitName, cx } from '../../lib/format';
import { medLedger } from './medLedger';
import { rangeFor, buckets, today0 } from './F_engine';
import { Delta, tk } from './F_ui';
import { salesBook, targetProgress } from './salesBookCalc';

const P = '/pharmacy';
const thisMonth = () => rangeFor('this_month');

export function MedSheet({ id, range, prev, outlet, periodText, seeCost, onClose, stockOf }) {
    const st = useStore();
    const { L, medicines } = st;
    const m = medicines.find((x) => x.id === id);
    const data = useMemo(() => {
        const pin = { type: 'med', id };
        const cur = salesBook(st, range, { by: 'med', pin, outlet }).total;
        const was = salesBook(st, prev, { by: 'med', pin, outlet }).total;
        const bySup = salesBook(st, range, { by: 'supplier', pin, outlet });
        const bks = buckets(range, 7).map((b) => ({ ...b, net: salesBook(st, b, { by: 'med', pin, outlet }).total.net }));
        return { cur, was, bySup, bks };
    }, [st, id, range.from, range.to, prev.from, prev.to, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    const ledger = useMemo(() => medLedger(st, id, range, { outlet }), [st, id, range.from, range.to, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!m) return null;
    const stock = stockOf(m.id);
    const days = Math.max(1, (new Date(range.to) - new Date(range.from)) / 864e5 + 1);
    const perDay = Math.max(0, data.cur.qty) / days;
    const lasts = perDay > 0 ? Math.floor(stock / perDay) : null;
    const top = Math.max(1, ...data.bks.map((b) => b.net));
    const near = (st.batches || []).filter((b) => b.medicineId === m.id && b.qty > 0 && b.expiry).sort((a, b) => String(a.expiry).localeCompare(String(b.expiry)))[0];
    const nearDays = near ? Math.round((new Date(near.expiry) - today0()) / 864e5) : null;
    return (
        <Drawer open onClose={onClose} title={m.brand} subtitle={`${m.company || ''} · ${m.generic || ''} · ${periodText}`}>
            <div className="space-y-4">
                {/* the medicine itself, one line: price, cost, nearest expiry */}
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                    {m.strength && m.strength !== '—' && <span>{m.strength}</span>}
                    <span>{L('বিক্রির দাম', 'MRP')} <b className="text-ink">{tk(m.mrp)}</b>{L('/টা', '/pc')}</span>
                    {seeCost && m.cost != null && <span>{L('কেনা দাম', 'Cost')} <b className="text-ink">{tk(m.cost)}</b>{L('/টা', '/pc')}</span>}
                    {near && <span className={cx(nearDays < 90 && 'font-medium text-amber-800')}>{L('কাছের মেয়াদ', 'Next expiry')} <b>{fmtDate(near.expiry)}</b></span>}
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <Mini label={L('কত পিস', 'Quantity')} value={fmtQty(Math.max(0, data.cur.qty), m.pack)} sub={L(`আগে ${fmtQty(Math.max(0, data.was.qty), m.pack)}`, 'before')} />
                    <Mini label={L('কত টাকা', 'Amount')} value={tk(data.cur.net)} sub={data.was.net > 0 ? <Delta cur={data.cur.net} prev={data.was.net} /> : L('আগের বার বিক্রি ছিল না', 'new')} />
                    {seeCost && <Mini label={L('লাভ', 'Profit')} value={tk(data.cur.net - data.cur.cogs)} />}
                    <Mini label={L('স্টকে আছে', 'In stock')} value={fmtQty(stock, m.pack)} sub={lasts != null ? L(`এই হারে ~${digits(lasts)} দিন চলবে`, `~${lasts} days`) : ''} tone={lasts != null && lasts < 7 ? 'red' : ''} />
                </div>
                <div>
                    <div className="mb-2 text-sm font-semibold">{L('দিনে দিনে', 'Over time')}</div>
                    <div className="flex h-32 gap-1.5">
                        {data.bks.map((b) => (
                            <div key={b.from} className="flex flex-1 flex-col items-center gap-1" title={`${b.from}: ${taka(Math.round(b.net))}`}>
                                <span className="text-[10px] tabular-nums text-muted">{b.net >= 1000 ? `${fmtNum(Math.round(b.net / 100) / 10)}k` : fmtNum(Math.round(b.net))}</span>
                                <div className="flex w-full flex-1 items-end">
                                    <div className="w-full rounded-t-md bg-brand-500/85" style={{ height: `${Math.max(3, (b.net / top) * 100)}%` }} />
                                </div>
                                <span className="text-[10px] text-muted">{digits(b.from.slice(8))}/{digits(String(Number(b.from.slice(5, 7))))}</span>
                            </div>
                        ))}
                    </div>
                </div>
                {/* খাতা — short here (totals + last 5 lines); the whole story with filters, paging and print is the
                    ওষুধের খাতা page (MedLedgerPage.jsx). Owner 2026-11-24: long histories go to a page, not the drawer. */}
                {seeCost && (
                    <div>
                        <div className="mb-1 flex items-baseline justify-between gap-2">
                            <div className="text-sm font-semibold">{L('শেষ কেনা-বেচা', 'Latest')}</div>
                            {ledger.total.loss > 0.5 && <span className="text-xs font-medium text-rose-700">{L('লোকসান', 'Loss')} {tk(ledger.total.loss)}</span>}
                        </div>
                        {ledger.rows.length ? (
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="text-left text-muted">
                                        <th className="py-1 pr-2 font-medium">{L('তারিখ', 'Date')}</th>
                                        <th className="py-1 pr-2 font-medium">{L('কী', 'What')}</th>
                                        <th className="py-1 pr-2 text-right font-medium">{L('পরিমাণ', 'Qty')}</th>
                                        <th className="py-1 text-right font-medium">{L('টাকা', 'Amount')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {ledger.rows.slice(0, 5).map((r, i) => (
                                        <tr key={i} className="align-top">
                                            <td className="py-1.5 pr-2 tabular-nums text-muted">{fmtDate(r.at)}</td>
                                            <td className="py-1.5 pr-2">
                                                <span className={cx('font-medium', r.kind === 'buy' ? 'text-sky-800' : r.loss ? 'text-rose-700' : '')}>{r.bn}</span>
                                                {r.who && <span className="block text-muted">{r.who}{r.rate ? ` · ${tk(r.rate)}/${unitName(r.unit)}` : ''}</span>}
                                                {(r.batch || r.expiry) && <span className="block text-muted">{[r.batch && `ব্যাচ ${r.batch}`, r.expiry && `মেয়াদ ${fmtDate(r.expiry)}`].filter(Boolean).join(' · ')}</span>}
                                            </td>
                                            <td className="py-1.5 pr-2 text-right tabular-nums">{r.qty > 0 ? '+' : r.qty < 0 ? '−' : ''}{fmtQty(Math.abs(r.qty), m.pack)}</td>
                                            <td className="py-1.5 text-right tabular-nums">
                                                {tk(r.amount)}
                                                {r.profit != null && Math.abs(r.profit) > 0.5 && <span className={cx('block', r.profit < 0 ? 'text-rose-700' : 'text-emerald-700')}>{r.profit < 0 ? L('লোকসান ', 'loss ') : L('লাভ ', 'profit ')}{tk(Math.abs(r.profit))}</span>}
                                                {r.loss > 0.5 && <span className="block text-rose-700">{L('লোকসান', 'loss')}</span>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted">{L('এই সময়ে কোনো কেনা-বেচা নেই', 'Nothing in this period')}</p>
                        )}
                        <Link to={`${P}/sales-book/med/${m.id}?from=${range.from}&to=${range.to}`} onClick={onClose} className="mt-2 flex min-h-11 items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 text-sm font-semibold text-brand-800 hover:bg-brand-100">
                            <span>{ledger.rows.length > 5 ? L(`পুরো খাতা দেখুন (${digits(ledger.rows.length)}টা লাইন)`, `Full ledger (${ledger.rows.length} lines)`) : L('পুরো খাতা — প্রিন্ট, ফিল্টার', 'Full ledger — print, filters')}</span>
                            <ChevronRight className="h-4 w-4" />
                        </Link>
                    </div>
                )}
                <div className="flex flex-wrap gap-2">
                    <Link to={`${P}/medicines?med=${m.id}`} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-slate-50">{L('ওষুধের পাতা', 'Medicine')}</Link>
                    <Link to={`${P}/buy-list/new`} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-slate-50">{L('নতুন অর্ডার', 'New order')}</Link>
                </div>
            </div>
        </Drawer>
    );
}

/**
 * Company / supplier drawer (owner 2026-11-24). Company: cards, the purchase slab (or "set one"), top 5 medicines
 * (tap → medicine drawer), last 3 purchases, "সব ওষুধ দেখুন" (= the old tap: filter the list) and নতুন অর্ডার.
 * Supplier: the same without the slab, plus the supplier's own page (dues, payments).
 */
export function GroupSheet({ g, range, prev, outlet, periodText, seeCost, onClose, onMed, onAll, onTarget }) {
    const st = useStore();
    const { L, medicines = [], suppliers = [], sb_targets = [] } = st;
    const isCo = g.type === 'company';
    const pin = { type: g.type, id: g.id };
    const data = useMemo(() => {
        const cur = salesBook(st, range, { by: 'med', pin, outlet });
        const was = salesBook(st, prev, { by: 'med', pin, outlet }).total;
        const medOf = new Map(medicines.map((m) => [m.id, m]));
        const mine = (l, p) => (isCo ? medOf.get(l.medicineId)?.company === g.id : String(p.supplierId) === String(g.id));
        const buys = [];
        for (const p of [...(st.purchases || []), ...(st.stk_pastPurchases || [])]) {
            if (p.voided) continue;
            const amount = (p.lines || []).filter((l) => mine(l, p)).reduce((a, l) => a + (l.total ?? (l.rate || 0) * (l.qty || 0)), 0);
            if (amount > 0) buys.push({ at: p.invoiceDate || p.at, who: isCo ? suppliers.find((x) => x.id === p.supplierId)?.name || L('বাজার / দোকান', 'Market') : `${digits((p.lines || []).filter((l) => mine(l, p)).length)}টা ওষুধ`, amount, ref: p.invoice || p.id });
        }
        buys.sort((a, b) => String(b.at).localeCompare(String(a.at)));
        return { cur, was, buys: buys.slice(0, 3) };
    }, [st, g.type, g.id, range.from, range.to, prev.from, prev.to, outlet]); // eslint-disable-line react-hooks/exhaustive-deps
    const target = isCo ? sb_targets.find((t) => t.company === g.id) : null;
    const tp = useMemo(() => (target ? targetProgress(st, target, thisMonth()) : null), [st, target]);
    const t = data.cur.total;
    const top = data.cur.rows.filter((r) => r.medId).slice(0, 5);
    const kinds = isCo ? medicines.filter((m) => m.company === g.id && !m.archived).length : t.kinds;
    return (
        <Drawer open onClose={onClose} title={g.label} subtitle={`${isCo ? L('কোম্পানি', 'Company') : L('সাপ্লায়ার', 'Supplier')} · ${digits(kinds)}টা ওষুধ · ${periodText}`}>
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                    <Mini label={L('বিক্রি', 'Sold')} value={tk(t.net)} sub={data.was.net > 0 ? <Delta cur={t.net} prev={data.was.net} /> : L('আগের বার বিক্রি ছিল না', 'new')} />
                    {seeCost && <Mini label={L('লাভ', 'Profit')} value={tk(t.net - t.cogs)} sub={t.net > 0 ? L(`১০০ টাকায় ${digits(Math.round(((t.net - t.cogs) / t.net) * 100))} টাকা`, '') : ''} />}
                    {seeCost && <Mini label={L('কেনা', 'Bought')} value={tk(t.bought || 0)} sub={L('এই সময়ে', 'this period')} />}
                    {seeCost && isCo && <Mini label={L('স্টকে আছে', 'In stock')} value={tk(t.stockAll ?? t.stockVal ?? 0)} sub={L('কেনা দামে', 'at cost')} />}
                </div>
                {!isCo && t.approx && <p className="text-xs text-muted">{L('বিক্রি আনুমানিক — পুরনো বিক্রিতে ব্যাচ লেখা নেই, তাই কেনার ভাগে ধরা।', 'Sales are approximate (batch unknown).')}</p>}

                {isCo && seeCost && (tp ? (
                    <div className="rounded-xl bg-slate-50 p-3">
                        <div className="flex items-center gap-2 text-sm">
                            <Target className="h-4 w-4 text-brand-600" />
                            <span className="min-w-0 flex-1 font-semibold">{L(`এই মাসে ${tk(target.amount)}-এর মাল কেনার স্ল্যাব`, `Slab ${tk(target.amount)}`)}</span>
                            <button type="button" onClick={onTarget} className="min-h-9 rounded-lg px-2 text-xs font-medium text-brand-700 hover:bg-white">{L('বদলান', 'Edit')}</button>
                        </div>
                        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white ring-1 ring-line">
                            <div className={cx('h-full rounded-full', tp.pct >= 100 ? 'bg-emerald-500' : 'bg-brand-500')} style={{ width: `${Math.min(100, tp.pct)}%` }} />
                        </div>
                        <div className="mt-1 text-xs text-muted">
                            {tp.pct >= 100 ? L('স্ল্যাব পূরণ হয়েছে — SR-কে মনে করিয়ে দিন', 'Slab reached') : L(`কেনা ${tk(tp.bought)} · বাকি ${tk(tp.left)} · ${digits(tp.daysLeft)} দিন আছে`, `${tk(tp.left)} left`)}
                            {tp.pct < 100 && tp.lastsIfFilled > 60 && <span className="block text-amber-800">{L(`বাকিটা এখন কিনলে স্টক চলবে ~${digits(tp.lastsIfFilled)} দিন — মেয়াদ দেখে নিন`, 'Mind expiry')}</span>}
                        </div>
                    </div>
                ) : (
                    <button type="button" onClick={onTarget} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm text-brand-700 ring-1 ring-dashed ring-line hover:bg-slate-50">
                        <Target className="h-4 w-4" /> {L('কেনার টার্গেট (স্ল্যাব) রাখুন', 'Set a purchase slab')}
                    </button>
                ))}

                <div>
                    <div className="mb-1 text-sm font-semibold">{L('বেশি বিক্রির ওষুধ', 'Top medicines')}</div>
                    {top.length ? (
                        <ul className="divide-y divide-line text-sm">
                            {top.map((r) => (
                                <li key={r.key}>
                                    <button type="button" onClick={() => onMed(r.medId)} className="flex min-h-11 w-full items-center gap-2 py-1.5 text-left hover:bg-slate-50">
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-medium">{r.label}</span>
                                            <span className="block text-xs text-muted">{L('স্টকে', 'Stock')} {fmtQty(st.stockOf ? st.stockOf(r.medId) : 0, r.pack)}</span>
                                        </span>
                                        <span className="shrink-0 text-right tabular-nums">
                                            {tk(r.net)}
                                            <span className="block text-xs text-muted">{fmtQty(Math.max(0, r.qty), r.pack)}</span>
                                        </span>
                                        <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted">{L('এই সময়ে বিক্রি নেই', 'No sales in this period')}</p>
                    )}
                </div>

                {seeCost && data.buys.length > 0 && (
                    <div>
                        <div className="mb-1 text-sm font-semibold">{L('শেষ কেনা', 'Latest purchases')}</div>
                        <ul className="divide-y divide-line text-sm">
                            {data.buys.map((b) => (
                                <li key={b.ref} className="flex min-h-10 items-center gap-2 py-1.5">
                                    <span className="w-24 shrink-0 tabular-nums text-muted">{fmtDate(b.at)}</span>
                                    <span className="min-w-0 flex-1 truncate">{b.who}</span>
                                    <span className="shrink-0 tabular-nums">{tk(b.amount)}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={onAll} className="inline-flex min-h-11 items-center rounded-xl bg-brand-50 px-3 text-sm font-semibold text-brand-800 hover:bg-brand-100">{L(`${g.label}-এর বিক্রি হওয়া সব ওষুধ`, 'All medicines sold')}</button>
                    {isCo ? (
                        <Link to={`${P}/buy-list/new?company=${encodeURIComponent(g.id)}`} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-slate-50">{L('নতুন অর্ডার', 'New order')}</Link>
                    ) : (
                        typeof g.id === 'number' && <Link to={`${P}/suppliers/${g.id}`} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-slate-50">{L('সাপ্লায়ারের পাতা — বাকি, টাকা', 'Supplier page')}</Link>
                    )}
                </div>
            </div>
        </Drawer>
    );
}

function Mini({ label, value, sub, tone }) {
    return (
        <div className="rounded-xl bg-slate-50 p-3">
            <div className="text-xs text-muted">{label}</div>
            <div className={cx('font-semibold tabular-nums', tone === 'red' && 'text-rose-700')}>{value}</div>
            {sub && <div className="text-xs text-muted">{sub}</div>}
        </div>
    );
}

export function TargetModal({ company, onClose }) {
    const { L, medicines, sb_targets = [], sb_setTarget, sb_dropTarget } = useStore();
    const cos = [...new Set(medicines.map((m) => m.company).filter(Boolean))].sort();
    const old = sb_targets.find((t) => t.company === company);
    const [co, setCo] = useState(company || cos[0]);
    const [amount, setAmount] = useState(old ? String(old.amount) : '');
    const [reward, setReward] = useState(old?.reward || '');
    const n = Number(String(amount).replace(/[^\d]/g, ''));
    return (
        <Modal
            open
            onClose={onClose}
            title={L('কোম্পানির স্ল্যাব / টার্গেট', 'Company purchase slab')}
            subtitle={L('SR / কোম্পানি যা বলেছে — "এই মাসে এত টাকার মাল নিলে এই সুবিধা"। কত কেনা হলো অ্যাপ মাল কেনার মেমো থেকে নিজে গুনবে আর মাস শেষের আগে মনে করাবে।', 'What the SR offered — progress is counted from your purchase memos')}
            footer={
                <>
                    {old && <Button variant="ghost" className="mr-auto text-rose-700" onClick={() => (sb_dropTarget(old.id), onClose())}>{L('মুছুন', 'Remove')}</Button>}
                    <Button variant="outline" onClick={onClose}>{L('বাতিল', 'Cancel')}</Button>
                    <Button disabled={!co || !(n > 0)} onClick={() => (sb_setTarget({ company: co, amount: n, reward: reward.trim() }), onClose())}>{L('রাখুন', 'Save')}</Button>
                </>
            }
        >
            <div className="space-y-3">
                <Field label={L('কোম্পানি', 'Company')}>
                    <Select value={co} onChange={(e) => setCo(e.target.value)}>
                        {cos.map((c) => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </Select>
                </Field>
                <Field label={L('মাসে কত টাকার মাল কিনলে', 'Buy this much a month')}>
                    <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="50000" />
                </Field>
                <Field label={L('পেলে কী দেবে (ঐচ্ছিক)', 'Reward (optional)')}>
                    <Input value={reward} onChange={(e) => setReward(e.target.value)} placeholder={L('যেমন ২% ছাড়', 'e.g. 2% off')} />
                </Field>
            </div>
        </Modal>
    );
}
