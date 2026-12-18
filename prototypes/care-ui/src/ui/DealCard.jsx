// <DealCard deal side="pharmacy|supplier" /> — ONE order card, the same on both portals (docs/cross/order-deal.md).
// Lines: medicine · qty + unit (and what that is in strips / pieces) · price now (asked → offered → agreed) · the
// supplier's answer. Bottom: only the action for whoever's turn it is.
//   pharmacy, answered → "রাজি — অর্ডার দিন" (primary) · "দর কষুন" (per line −২% / −৫% / own, or ৳ off the whole order)
//   supplier, sent / countered → per line রাজি / অন্য দাম / কম আছে / নেই (+ ১০+১ বোনাস), "উত্তর পাঠান"
// A card that became an order shows its PO; history is one tap away.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, History, Send, Sparkles, X } from 'lucide-react';
import { useStore } from '../mock/store';
import { strengthOf } from '../lib/names';
import { Badge, Button, Card, Input } from './kit';
import { cx, fmtNum, fmtQty, fmtTime, taka, unitBase, unitName } from '../lib/format';
import { ANSWER, DEAL_STATUS, DEAL_STATUS_SUP, MAX_ROUNDS, dealTotal, floorRate, lastRate, shopPctAt, shopRate } from '../mock/slices/orderDeal';

// prices of ৳50 and above in whole taka (same rule as the price list); small ones to the half taka
const lessBy = (rate, pct) => {
    const v = rate * (1 - pct / 100);
    return v >= 50 ? Math.round(v) : Math.round(v * 2) / 2;
};

// cancel reasons are saved in Bangla (the other side reads them); English is only the chip label
const CANCEL_EN = {
    'অন্য জায়গা থেকে নিয়েছি': 'Bought elsewhere',
    'আর লাগবে না': 'Not needed any more',
    'দাম বেশি': 'Price too high',
    'দেরি হচ্ছে': 'Taking too long',
    'এই মাল এখন নেই': 'Out of stock now',
    'বাকির সীমা পেরিয়েছে': 'Credit limit crossed',
    'এখন ওই এলাকায় পাঠাতে পারছি না': 'Cannot deliver to that area now',
    'দাম মিলছে না': 'Price does not work',
};

/** "২ বক্স = ২০০ ট্যাবলেট" — what the chosen unit means. */
export function unitHint(med, qty, unit) {
    if (!med?.pack?.length) return '';
    const base = unitBase(med, unit);
    const small = med.pack[med.pack.length - 1];
    if (base <= 1) return '';
    const mid = med.pack.find((p) => p.base > 1 && p.base < base);
    return `= ${mid ? `${fmtQty((qty * base) / mid.base, mid.unit)} = ` : ''}${fmtQty(qty * base, small.unit)}`;
}

export default function DealCard({ deal: d, side, open: openInit = false }) {
    const st = useStore();
    const { L } = st;
    const { medicineById, suppliers, supplierOutletBook, dl_reply, dl_counter, dl_agree, dl_cancel } = st;
    const [open, setOpen] = useState(openInit);
    const [showHist, setShowHist] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [asks, setAsks] = useState({}); // pharmacy: line → asked price
    const [disc, setDisc] = useState(0);
    const [ans, setAns] = useState(null); // supplier: draft answers
    const pharmacySide = side === 'pharmacy';
    const ST = pharmacySide ? DEAL_STATUS : DEAL_STATUS_SUP;
    const myTurn = pharmacySide ? d.status === 'answered' : ['sent', 'countered'].includes(d.status);
    const other = pharmacySide ? suppliers.find((s) => s.id === d.supplierId)?.name : supplierOutletBook.find((o) => o.id === d.outletId)?.name || 'Shifa Pharmacy';
    const total = dealTotal(st, d);
    const canCounter = pharmacySide && d.status === 'answered' && d.round < MAX_ROUNDS;
    const asking = Object.values(asks).some((v) => v != null) || disc > 0;
    // the bargain tools stay folded until the shop asks for them — accepting is the usual job (owner check 2026-11-27)
    const [haggle, setHaggle] = useState(false);
    const bargain = canCounter && (haggle || asking);

    // supplier draft starts from what was asked / wanted, else its normal price
    const startAns = () =>
        d.lines.map((l) => {
            const med = medicineById(l.medicineId);
            const rate = l.ask ?? l.want ?? shopRate(st, d.supplierId, med, l.unit); // this shop's price (its standing discount in)
            return { answer: 'ok', rate, availQty: l.qty, bonus: null };
        });
    const draft = ans || (myTurn && !pharmacySide ? startAns() : null);
    const setLine = (i, patch) => setAns((a) => (a || startAns()).map((x, j) => (j === i ? { ...x, ...patch } : x)));

    return (
        <Card className={cx('space-y-3 p-3.5', myTurn && 'ring-2 ring-violet-300')}>
            <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-2 text-left">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        {other} <Badge tone={ST[d.status].tone}>{ST[d.status].label}</Badge>
                        {d.fromRestock && <Badge tone="violet">{d.basis === 'history' ? L('গতবারের কেনা দেখে সাপ্লায়ারের প্রস্তাব', 'Supplier suggestion from your last purchase') : L('আপনার স্টক দেখে সাপ্লায়ারের প্রস্তাব', 'Supplier suggestion from your stock')}</Badge>}
                        {d.demo && <Badge>{L('নমুনা', 'Sample')}</Badge>}
                        {d.auto && d.status === 'answered' && (
                            <Badge tone="green">
                                <Sparkles className="h-3 w-3" /> {L('নিয়মে রাজি', 'Auto-agreed')}
                            </Badge>
                        )}
                    </div>
                    <div className="text-xs text-muted">
                        {d.id} · {L(`${fmtNum(d.lines.length)}টা ওষুধ · মোট`, `${d.lines.length} medicines · total`)} {taka(total)}
                        {d.round > 1 ? L(` · দর ${fmtNum(d.round - 1)} বার`, ` · ${d.round - 1} counter${d.round > 2 ? 's' : ''}`) : ''} · {fmtTime(d.updatedAt || d.at)}
                    </div>
                </div>
                <ChevronDown className={cx('mt-1 h-4 w-4 shrink-0 text-slate-400 transition', open && 'rotate-180')} />
            </button>

            {open && (
                <>
                    <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                        {d.lines.map((l, i) => {
                            const med = medicineById(l.medicineId);
                            const alt = l.altId && medicineById(l.altId);
                            const std = shopRate(st, d.supplierId, med, l.unit); // this shop's price (standing discount in)
                            const pct = shopPctAt(st, d.supplierId, med);
                            const last = pharmacySide ? lastRate(st, d.supplierId, l.medicineId, l.unit) : null;
                            const a = draft?.[i];
                            const now = l.rate ?? l.ask ?? l.want;
                            return (
                                <li key={i} className="space-y-1.5 p-2.5 text-sm">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-medium">
                                                {med?.brand} <span className="text-xs font-normal text-muted">{strengthOf(med)}</span>
                                            </div>
                                            <div className="text-xs text-muted">
                                                {fmtQty(l.qty, l.unit)} {unitHint(med, l.qty, l.unit)}
                                            </div>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <div className="font-semibold tabular-nums">{now != null ? `${taka(now)}/${unitName(l.unit)}` : '—'}</div>
                                            {l.answer && <Badge tone={ANSWER[l.answer].tone}>{ANSWER[l.answer].label}{l.answer === 'short' ? ` — ${fmtNum(l.availQty)}` : ''}</Badge>}
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                                        {l.want != null && <span>{L('চাওয়া দাম', 'Wanted')} {taka(l.want)}</span>}
                                        {l.ask != null && <span className="text-violet-800">{L('দর', 'Counter')} {taka(l.ask)}</span>}
                                        {pharmacySide && last != null && <span>{L('গতবার', 'Last time')} {taka(last)}</span>}
                                        {!pharmacySide && <span>{L('এই দোকানের দাম', 'This shop\'s price')} {taka(std)}{pct ? L(` (${fmtNum(pct)}% ছাড়)`, ` (${fmtNum(pct)}% off)`) : ''} · {L('সর্বনিম্ন', 'Lowest')} {taka(Math.min(floorRate(st, d.supplierId, med, l.unit), std))}</span>}
                                        {l.bonus && <span className="text-emerald-700">{L('বোনাস', 'Bonus')} {fmtNum(l.bonus.buy)}+{fmtNum(l.bonus.free)}</span>}
                                        {alt && <span className="text-amber-800">{L('বদলে', 'Instead')}: {alt.brand}</span>}
                                    </div>

                                    {/* pharmacy: bargain this line */}
                                    {bargain && l.answer !== 'none' && l.rate != null && (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-xs text-muted">{L('দাম কমান', 'Lower price')}:</span>
                                            {[2, 5].map((p) => (
                                                <button key={p} type="button" onClick={() => setAsks({ ...asks, [i]: asks[i] === lessBy(l.rate, p) ? null : lessBy(l.rate, p) })} className={cx('min-h-8 rounded-full px-2.5 text-xs ring-1', asks[i] === lessBy(l.rate, p) ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                                    −{fmtNum(p)}% ({taka(lessBy(l.rate, p))})
                                                </button>
                                            ))}
                                            <Input inputMode="decimal" aria-label={L(`${med?.brand} নিজের দাম`, `${med?.brand} own price`)} placeholder={L('নিজে', 'Own')} value={asks[i] ?? ''} onChange={(e) => setAsks({ ...asks, [i]: e.target.value === '' ? null : Number(e.target.value.replace(/[^\d.]/g, '')) })} className="h-8 w-20 text-xs" />
                                        </div>
                                    )}

                                    {/* supplier: answer this line */}
                                    {a && (
                                        <div className="space-y-1.5 rounded-lg bg-slate-50 p-2">
                                            <div className="flex flex-wrap gap-1.5">
                                                {['ok', 'short', 'none'].map((k) => (
                                                    <button key={k} type="button" onClick={() => setLine(i, { answer: k })} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', a.answer === k || (k === 'ok' && a.answer === 'price') ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                                        {k === 'ok' ? L('আছে', 'In stock') : ANSWER[k].label}
                                                    </button>
                                                ))}
                                                <button type="button" onClick={() => setLine(i, { bonus: a.bonus ? null : { buy: 10, free: 1 } })} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', a.bonus ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white ring-line')}>
                                                    {L('১০+১ বোনাস', '10+1 bonus')}
                                                </button>
                                            </div>
                                            {a.answer !== 'none' ? (
                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                    <label className="flex items-center gap-1">
                                                        {L('দাম', 'Price')} ৳
                                                        <Input inputMode="decimal" value={a.rate} onChange={(e) => setLine(i, { rate: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} className="h-8 w-24 text-xs" aria-label={L(`${med?.brand} দাম`, `${med?.brand} price`)} />
                                                    </label>
                                                    {a.answer === 'short' && (
                                                        <label className="flex items-center gap-1">
                                                            {L('দিতে পারব', 'Can give')}
                                                            <Input inputMode="numeric" value={a.availQty} onChange={(e) => setLine(i, { availQty: Number(e.target.value.replace(/\D/g, '')) || 0 })} className="h-8 w-16 text-xs" aria-label={L(`${med?.brand} কত দিতে পারবেন`, `${med?.brand} quantity you can give`)} />
                                                        </label>
                                                    )}
                                                    {(l.ask ?? l.want) != null && a.rate < floorRate(st, d.supplierId, med, l.unit) && <span className="text-rose-700">{L('সর্বনিম্নের নিচে', 'Below lowest')}</span>}
                                                </div>
                                            ) : (
                                                <p className="text-xs text-muted">{L('দোকান বাকিগুলো নিতে পারবে; এটা আবার তার কেনার লিস্টে যাবে।', 'The shop can take the rest; this goes back to its buy list.')}</p>
                                            )}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>

                    {d.discount > 0 && <p className="text-xs text-emerald-700">{L(`মোট থেকে ${taka(d.discount)} কম দেওয়া হয়েছে`, `${taka(d.discount)} off the total given`)}</p>}
                    {d.discountAsk > 0 && d.status === 'countered' && <p className="text-xs text-violet-800">{L(`দোকান চেয়েছে: মোট থেকে ${taka(d.discountAsk)} কম`, `Shop asked: ${taka(d.discountAsk)} off the total`)}</p>}
                    {d.note && <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs">“{d.note}”</p>}

                    {/* actions — only for whoever's turn it is */}
                    {pharmacySide && d.status === 'answered' && (
                        <div className="space-y-2">
                            {bargain && (
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="text-muted">{L('পুরো অর্ডারে', 'Whole order')}:</span>
                                    {[50, 100].map((v) => (
                                        <button key={v} type="button" onClick={() => setDisc(disc === v ? 0 : v)} className={cx('min-h-8 rounded-full px-2.5 ring-1', disc === v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                            {L(`মোট থেকে ${taka(v)} কম`, `${taka(v)} off total`)}
                                        </button>
                                    ))}
                                </div>
                            )}
                            <div className="flex flex-wrap gap-2">
                                <Button className="flex-[2]" disabled={asking} onClick={() => dl_agree(d.id)}>
                                    <Check className="h-4 w-4" /> {L('রাজি — অর্ডার দিন', 'Agree — place order')} ({taka(total)})
                                </Button>
                                {bargain && (
                                    <Button variant="outline" className="flex-1" disabled={!asking} onClick={() => (dl_counter(d.id, d.lines.map((_, i) => asks[i] ?? null), disc), setAsks({}), setDisc(0))}>
                                        {L('দর পাঠান', 'Send counter')}
                                    </Button>
                                )}
                            </div>
                            {canCounter && !bargain && (
                                <button type="button" onClick={() => setHaggle(true)} className="min-h-10 w-full rounded-lg text-sm font-medium text-brand-700 hover:bg-brand-50">
                                    {L('দাম আরও কমাতে বলবেন?', 'Ask for a lower price?')}
                                </button>
                            )}
                            {asking && <p className="text-xs text-muted">{L(`দর পাঠালে সাপ্লায়ার আবার উত্তর দেবে — ${fmtNum(MAX_ROUNDS - d.round)} বার বাকি`, `The supplier will answer again — ${MAX_ROUNDS - d.round} left`)}</p>}
                            {!canCounter && d.round >= MAX_ROUNDS && <p className="text-xs text-muted">{L('তিনবার দর হয়েছে — এখন রাজি হন বা বাতিল করুন', 'Three counters done — now agree or cancel')}</p>}
                        </div>
                    )}
                    {!pharmacySide && myTurn && draft && (
                        <Button className="w-full" onClick={() => (dl_reply(d.id, draft.map((a, i) => ({ ...a, answer: a.answer === 'ok' && a.rate !== (d.lines[i].ask ?? d.lines[i].want ?? a.rate) ? 'price' : a.answer }))), setAns(null))}>
                            <Send className="h-4 w-4" /> {L('উত্তর পাঠান', 'Send answer')}
                        </Button>
                    )}
                    {!myTurn && ['sent', 'countered', 'answered'].includes(d.status) && <p className="text-xs text-muted">{pharmacySide ? L('সাপ্লায়ার উত্তর দিলে এখানে আর মেসেজে দেখাবে।', 'The supplier\'s answer will show here and in messages.') : L('দোকান রাজি হলে অর্ডার হয়ে "নতুন / চলমান"-এ আসবে।', 'When the shop agrees it becomes an order under "New / Running".')}</p>}
                    {d.poId && (
                        <Link to={pharmacySide ? '/pharmacy/buy-list?tab=po' : '/supplier/orders?tab=new'} className="block text-sm font-medium text-brand-700">
                            {L('অর্ডার', 'Order')} {d.poId} — {L('দেখুন', 'View')} →
                        </Link>
                    )}

                    {d.status === 'cancelled' && d.cancelReason && (
                        <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800">
                            {d.cancelledBy === 'pharmacy' ? L('দোকান', 'Shop') : L('সাপ্লায়ার', 'Supplier')} {L('বাতিল করেছে — কারণ', 'cancelled — reason')}: {d.cancelReason}
                        </p>
                    )}
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <button type="button" onClick={() => setShowHist(!showHist)} className="inline-flex items-center gap-1 text-muted">
                            <History className="h-3.5 w-3.5" /> {L('কী কী হলো', 'History')} ({fmtNum((d.history || []).length)})
                        </button>
                        {['sent', 'countered', 'answered'].includes(d.status) && !cancelling && (
                            <button type="button" onClick={() => setCancelling(true)} className="inline-flex min-h-9 items-center gap-1 font-medium text-rose-700">
                                <X className="h-3.5 w-3.5" /> {L('বাতিল', 'Cancel')}
                            </button>
                        )}
                    </div>
                    {/* the other side always reads WHY — one tap on a reason */}
                    {cancelling && (
                        <div className="rounded-xl bg-rose-50 p-2.5">
                            <div className="mb-1.5 text-xs font-medium text-rose-900">{L('কেন বাতিল করছেন? (অন্য পক্ষ দেখবে)', 'Why cancel? (the other side will see)')}</div>
                            <div className="flex flex-wrap gap-1.5">
                                {(pharmacySide ? ['অন্য জায়গা থেকে নিয়েছি', 'আর লাগবে না', 'দাম বেশি', 'দেরি হচ্ছে'] : ['এই মাল এখন নেই', 'বাকির সীমা পেরিয়েছে', 'এখন ওই এলাকায় পাঠাতে পারছি না', 'দাম মিলছে না']).map((r) => (
                                    <button key={r} type="button" onClick={() => { dl_cancel(d.id, side, r); setCancelling(false); }} className="min-h-9 rounded-full bg-white px-3 text-xs ring-1 ring-rose-200 hover:bg-rose-100">
                                        {L(r, CANCEL_EN[r])}
                                    </button>
                                ))}
                                <button type="button" onClick={() => setCancelling(false)} className="min-h-9 px-2 text-xs text-muted">{L('থাক', 'Keep')}</button>
                            </div>
                        </div>
                    )}
                    {showHist && (
                        <ol className="space-y-1 border-l-2 border-line pl-3 text-xs">
                            {(d.history || []).map((h, i) => (
                                <li key={i}>
                                    <span className="text-muted">{fmtTime(h.at)} · {h.by === 'pharmacy' ? L('দোকান', 'Shop') : L('সাপ্লায়ার', 'Supplier')}:</span> {h.text}
                                </li>
                            ))}
                        </ol>
                    )}
                </>
            )}
        </Card>
    );
}
