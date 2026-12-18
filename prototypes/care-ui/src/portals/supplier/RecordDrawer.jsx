// One record, opened from any list on the pharmacy page (owner 2026-11-27: "list thakte click korte abar tar details
// deka jabe"): order · bill · payment · credit note · return / claim · one medicine with this shop.
// Each shows what really happened (lines, who, when, state, every fix) and the next job: চালান, সিদ্ধান্ত দিন, and
// "ভুল — ঠিক করুন" for a bill / payment of a shop that is not on the app (sup_fixEntry: amount + reason, never a silent
// delete; the shop gets an SMS). Money people only (finance) may fix.

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer, Pencil, ChevronRight } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Drawer, Input } from '../../ui/kit';
import { payHow } from './CollectForm';
import { printChallan } from './papers';
import { dueBuckets, poTotal } from './util';
import { tradeEvents } from './tradeBookCalc';
import { counts } from './shopLedger';
import { orgAccess } from '../../mock/slices/orgStaff';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { taka, fmtDate, fmtTime, fmtQty, fmtNum, cx } from '../../lib/format';

const tk = (n) => taka(Math.round(n || 0));
const when = (at) => (at ? `${fmtDate(at)} ${fmtTime(at)}` : '—');

function KV({ rows }) {
    return (
        <dl className="divide-y divide-line rounded-xl ring-1 ring-line">
            {rows.filter(Boolean).map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                    <dt className="shrink-0 text-muted">{k}</dt>
                    <dd className="min-w-0 text-right font-medium">{v}</dd>
                </div>
            ))}
        </dl>
    );
}

function Lines({ s, lines }) {
    const { L } = s;
    if (!lines?.length) return <p className="text-sm text-muted">{L('এই বিলে ওষুধের লাইন লেখা নেই।', 'No medicine lines on this bill.')}</p>;
    return (
        <div className="overflow-hidden rounded-xl ring-1 ring-line">
            <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-muted">
                    <tr>
                        <th className="px-3 py-1.5 text-left font-medium">{L('ওষুধ', 'Medicine')}</th>
                        <th className="px-2 py-1.5 text-right font-medium">{L('পরিমাণ', 'Qty')}</th>
                        <th className="px-3 py-1.5 text-right font-medium">{L('টাকা', 'Amount')}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-line">
                    {lines.map((l, i) => (
                        <tr key={i}>
                            <td className="px-3 py-1.5">
                                {s.medicineById(l.medicineId)?.brand || '—'}
                                {l.ordered && l.ordered.qty !== l.qty && <div className="text-xs text-amber-700">{L(`চেয়েছিল ${fmtQty(l.ordered.qty, l.ordered.unit)}`, `asked ${fmtQty(l.ordered.qty, l.ordered.unit)}`)}</div>}
                            </td>
                            <td className="px-2 py-1.5 text-right tabular-nums">{fmtQty(l.qty, l.unit)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{l.rate ? tk(l.qty * l.rate) : '—'}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function Fixes({ s, fixes }) {
    const { L } = s;
    if (!fixes?.length) return null;
    return (
        <div className="rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
            <div className="mb-1 font-medium text-amber-900">{L('ঠিক করা হয়েছে', 'Corrected')}</div>
            <ul className="space-y-1">
                {fixes.map((f, i) => (
                    <li key={i}>
                        <s className="text-muted">{tk(f.from)}</s> → <b>{f.to ? tk(f.to) : L('বাতিল', 'cancelled')}</b>
                        <span className="block text-xs text-muted">
                            {when(f.at)} · {f.by}
                            {f.reason ? ` · ${f.reason}` : ''}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** amount + reason → sup_fixEntry. Says before saving what will move (বাকি, SMS). */
function FixForm({ s, type, r, o, by, onDone }) {
    const { L } = s;
    const REASONS = [L('ভুল অঙ্ক লেখা', 'Wrong amount typed'), L('দুবার লেখা হয়েছে', 'Written twice'), L('অন্য ফার্মেসির', 'Belongs to another pharmacy'), L('অন্য কারণ', 'Other reason')];
    const [amt, setAmt] = useState(String(r.amount || ''));
    const [why, setWhy] = useState(REASONS[0]);
    const [note, setNote] = useState('');
    const to = Math.max(0, Math.round(Number(amt) || 0));
    const counted = type === 'bill' || counts(r);
    const after = Math.max(0, (o.outstanding || 0) + (!counted ? 0 : type === 'bill' ? to - r.amount : r.amount - to));
    const go = (v) => s.sup_fixEntry(type, r.id, v, [why, note.trim()].filter(Boolean).join(' — '), by) && onDone();
    return (
        <div className="space-y-3 rounded-xl p-3 ring-1 ring-brand-200">
            <label className="block text-sm">
                <span className="mb-1 block text-xs text-muted">{L('ঠিক অঙ্ক (৳)', 'Right amount (৳)')}</span>
                <Input inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, ''))} autoFocus />
            </label>
            <div className="flex flex-wrap gap-1.5">
                {REASONS.map((x) => (
                    <button key={x} type="button" aria-pressed={why === x} onClick={() => setWhy(x)} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', why === x ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                        {x}
                    </button>
                ))}
            </div>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('আরও কিছু লিখবেন (ঐচ্ছিক)', 'Anything more (optional)')} />
            <p className="text-xs text-muted">
                {L(`বাকি ${tk(o.outstanding)} → ${tk(after)} হবে।`, `Due ${tk(o.outstanding)} → ${tk(after)}.`)} {o.phone ? L('ফার্মেসিকে ঠিক করার SMS যাবে।', 'The pharmacy gets an SMS about the fix.') : ''} {L('আগের অঙ্কও খাতায় লেখা থাকবে।', 'The old amount stays in the book.')}
            </p>
            <div className="flex flex-wrap gap-2">
                <Button disabled={to === r.amount} onClick={() => go(to)}>{L('ঠিক করুন', 'Save fix')}</Button>
                <Button variant="outline" className="text-rose-600" onClick={() => go(0)}>{L('পুরো বাতিল — ভুল এন্ট্রি', 'Cancel — wrong entry')}</Button>
            </div>
        </div>
    );
}

export default function RecordDrawer({ rec, onClose, onOpen, o, returns = [] }) {
    const s = useStore();
    const { L } = s;
    const acc = orgAccess(s, 'supplier');
    const by = acc.member?.name || 'Office';
    const [fixing, setFixing] = useState(false);
    useEffect(() => setFixing(false), [rec?.type, rec?.id]);
    const onApp = o?.id === OUR_OUTLET;
    const canFix = !onApp && (acc.isOwner || acc.can('finance'));
    const medLines = useMemo(() => (rec?.type === 'med' ? tradeEvents(s, { from: new Date(0), to: new Date(Date.now() + 864e5) }).filter((e) => e.outletId === o.id && e.medicineId === rec.id && ['sale', 'return'].includes(e.kind)) : []), [rec, s, o]);
    if (!rec || !o) return null;

    const fixBtn = (type, r) =>
        canFix &&
        !fixing && (
            <Button variant="outline" onClick={() => setFixing(true)}>
                <Pencil className="h-4 w-4" /> {L('ভুল — ঠিক করুন', 'Wrong — fix it')}
            </Button>
        );
    const onAppNote = onApp && <p className="text-xs text-muted">{L('এই ফার্মেসি অ্যাপে যুক্ত — দুই খাতা এক। বিলে ভুল হলে ক্রেডিট নোট দিন; টাকায় ভুল হলে ফার্মেসি অ্যাপে "মেলেনি" দেবে।', 'This pharmacy is on the app — one shared book. Fix a bill with a credit note; a wrong payment is disputed by the pharmacy in its app.')}</p>;

    let title = '';
    let body = null;
    if (rec.type === 'order') {
        const p = (s.purchaseOrders || []).find((x) => x.id === rec.id);
        title = `${L('অর্ডার', 'Order')} ${rec.id}`;
        body = p && (
            <>
                <KV
                    rows={[
                        [L('মোট', 'Total'), tk(poTotal(p))],
                        [L('অর্ডার', 'Ordered'), `${when(p.at)}${p.takenBy ? ` · ${p.takenBy}` : ''}`],
                        p.dispatchedAt && [L('মাল পাঠানো', 'Sent'), `${when(p.dispatchedAt)}${p.deliveryBy ? ` · ${p.deliveryBy}` : ''}`],
                        p.deliveredAt && [L('পৌঁছেছে', 'Reached'), when(p.deliveredAt)],
                        p.status === 'cancelled' && [L('বাতিল', 'Cancelled'), p.cancelReason || '—'],
                        p.waitStock && [L('পরে দেব', 'Give later'), L('গুদামে এলে পাঠানো হবে', 'Sent when stock comes')],
                    ]}
                />
                <Lines s={s} lines={p.lines} />
                <div className="flex flex-wrap gap-2">
                    {p.status !== 'proposed' && (
                        <Button variant="outline" onClick={() => printChallan(s, p)}>
                            <Printer className="h-4 w-4" /> {L('চালান', 'Challan')}
                        </Button>
                    )}
                    <Link to="/supplier/orders" className="inline-flex h-11 items-center gap-1 rounded-xl px-3 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        {L('অর্ডার পাতায়', 'Orders page')} <ChevronRight className="h-4 w-4" />
                    </Link>
                </div>
            </>
        );
    } else if (rec.type === 'bill') {
        const b = (s.sup_invoices || []).find((x) => x.id === rec.id);
        const po = b?.poId ? (s.purchaseOrders || []).find((x) => x.id === b.poId) : null;
        const open = dueBuckets(s, o).bills.find((x) => x.id === rec.id);
        title = `${L('বিল', 'Bill')} ${rec.id}`;
        body = b && (
            <>
                <KV
                    rows={[
                        [L('বিল', 'Bill'), b.void ? <Badge tone="red">{L('ভুল — বাতিল', 'Wrong — cancelled')}</Badge> : tk(b.amount)],
                        [L('এই বিলে বাকি', 'Still due on it'), open ? tk(open.due) : L('শোধ', 'Paid')],
                        [L('কবে · কে', 'When · who'), `${when(b.at)}${b.takenBy ? ` · ${b.takenBy}` : ''}`],
                        b.memo && [L('মেমো', 'Memo'), L('হাতে দেওয়া / SMS-এ গেছে', 'Handed / sent by SMS')],
                        po && [L('অর্ডার', 'Order'), <button key="po" type="button" className="text-brand-700 underline" onClick={() => onOpen({ type: 'order', id: po.id })}>{po.id}</button>],
                    ]}
                />
                <Lines s={s} lines={b.lines?.length ? b.lines : po?.lines} />
                <Fixes s={s} fixes={b.fixes} />
                {fixing ? <FixForm s={s} type="bill" r={b} o={o} by={by} onDone={() => setFixing(false)} /> : !b.void && fixBtn('bill', b)}
                {onAppNote}
            </>
        );
    } else if (rec.type === 'pay') {
        const c = (s.sup_collections || []).find((x) => x.id === rec.id);
        title = L('টাকা পাওয়া', 'Money received');
        const STATE = { pending: [L('নিশ্চিতের অপেক্ষায় — বাকি এখনো কমেনি', 'Waiting to confirm — due not reduced yet'), 'amber'], bounced: [L('চেক ফেরত — বাকি কমেনি', 'Cheque bounced — due not reduced'), 'red'], disputed: [L('ফার্মেসি মানেনি', 'Pharmacy disputed'), 'red'], void: [L('ভুল — বাতিল', 'Wrong — cancelled'), 'red'], confirmed: [L('নিশ্চিত', 'Confirmed'), 'green'] };
        const stt = c && (STATE[c.status] || [L('বাকি থেকে কমেছে', 'Taken off the due'), 'green']);
        body = c && (
            <>
                <KV
                    rows={[
                        [L('টাকা', 'Amount'), tk(c.amount)],
                        [L('অবস্থা', 'State'), <Badge key="st" tone={stt[1]}>{stt[0]}</Badge>],
                        [L('কীভাবে', 'How'), payHow(c)],
                        [L('কবে · কে নিলেন', 'When · taken by'), `${when(c.at)}${c.by ? ` · ${c.by}` : ''}`],
                        c.trx && ['TrxID', c.trx],
                        c.cheque && [L('চেক', 'Cheque'), `${c.cheque.no} · ${c.cheque.bank} · ${c.cheque.date}`],
                    ]}
                />
                <Fixes s={s} fixes={c.fixes} />
                {fixing ? <FixForm s={s} type="pay" r={c} o={o} by={by} onDone={() => setFixing(false)} /> : !['void', 'bounced'].includes(c.status) && fixBtn('pay', c)}
                {onAppNote}
            </>
        );
    } else if (rec.type === 'credit') {
        const c = (s.sup_creditNotes || []).find((x) => x.id === rec.id);
        title = `${L('ক্রেডিট নোট', 'Credit note')} ${rec.id}`;
        body = c && (
            <KV
                rows={[
                    [L('বাকি থেকে কমেছে', 'Off the due'), tk(c.amount)],
                    [L('কবে', 'When'), when(c.at)],
                    c.ref && [L('কিসের জন্য', 'For'), c.ref],
                    c.medicineId && [L('ওষুধ', 'Medicine'), s.medicineById(c.medicineId)?.brand],
                ]}
            />
        );
    } else if (rec.type === 'return') {
        const r = returns.find((x) => x.id === rec.id);
        const KIND = { return: L('ফেরত', 'Return'), expiry: L('মেয়াদের দাবি', 'Expiry claim'), damage: L('ভাঙা / নষ্ট', 'Broken / damaged') };
        title = `${KIND[r?.kind] || L('ফেরত', 'Return')} ${rec.id}`;
        body = r && (
            <>
                <KV
                    rows={[
                        [L('ওষুধ', 'Medicine'), s.medicineById(r.medicineId)?.brand || '—'],
                        [L('দাম', 'Value'), tk(r.value)],
                        r.qty && [L('পরিমাণ', 'Qty'), r.qty],
                        r.batch && [L('ব্যাচ', 'Batch'), r.batch],
                        [L('কবে', 'When'), when(r.at)],
                        r.note && [L('কারণ', 'Reason'), r.note],
                        [L('সিদ্ধান্ত', 'Decision'), r.decision ? (r.decision.status === 'accepted' ? L(`মেনে নেওয়া · ক্রেডিট ${tk(r.decision.credit)}`, `Accepted · credit ${tk(r.decision.credit)}`) : L('বাতিল', 'Refused')) : <Badge key="d" tone="amber">{L('বাকি', 'Pending')}</Badge>],
                    ]}
                />
                {!r.decision && (
                    <Link to="/supplier/orders?tab=returns" className="inline-flex h-11 items-center gap-1 rounded-xl bg-brand-700 px-4 text-sm font-medium text-white">
                        {L('সিদ্ধান্ত দিন', 'Decide')} <ChevronRight className="h-4 w-4" />
                    </Link>
                )}
            </>
        );
    } else if (rec.type === 'med') {
        const m = s.medicineById(rec.id);
        title = m?.brand || L('ওষুধ', 'Medicine');
        const bills = new Set(medLines.filter((e) => e.kind === 'sale').map((e) => e.ref)).size;
        body = (
            <>
                <KV
                    rows={[
                        [L('মোট বিক্রি', 'Sold in all'), tk(medLines.filter((e) => e.kind === 'sale').reduce((a, e) => a + e.amount, 0))],
                        [L('পরিমাণ', 'Qty'), m ? fmtQty(medLines.filter((e) => e.kind === 'sale').reduce((a, e) => a + e.base, 0), m.pack) : '—'],
                        [L('বিল', 'Bills'), fmtNum(bills)],
                        m?.company && [L('কোম্পানি', 'Company'), m.company],
                    ]}
                />
                <div className="text-xs font-medium text-muted">{L('প্রতিটা বিল — চাপলে বিল খোলে', 'Every bill — tap to open it')}</div>
                <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                    {medLines.map((e, i) => (
                        <li key={i}>
                            <button type="button" onClick={() => e.kind === 'sale' && onOpen({ type: 'bill', id: e.ref })} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50">
                                <span>
                                    {fmtDate(e.at)} · {e.kind === 'sale' ? e.ref : L('ফেরত', 'Return')}
                                    {m && e.base ? <span className="text-xs text-muted"> · {fmtQty(e.base, m.pack)}</span> : null}
                                </span>
                                <b className={cx('tabular-nums', e.kind === 'return' && 'text-amber-700')}>{e.kind === 'return' ? '−' : ''}{tk(e.amount)}</b>
                            </button>
                        </li>
                    ))}
                </ul>
            </>
        );
    }

    return (
        <Drawer open onClose={onClose} title={title} subtitle={o.name}>
            <div className="space-y-3">{body || <p className="text-sm text-muted">{L('এই রেকর্ড আর পাওয়া যাচ্ছে না।', 'This record is no longer here.')}</p>}</div>
        </Drawer>
    );
}
