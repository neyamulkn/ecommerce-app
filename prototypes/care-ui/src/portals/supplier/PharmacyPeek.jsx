// এক নজরে — one pharmacy in a drawer (owner 2026-11-27: same three layers as customers — row job · quick drawer · full
// page). Opened from the pharmacy list and from every pharmacy name (PharmacyLink) anywhere on the supplier side, so the
// list behind stays where it was. Only what a distributor needs today, the full page one tap away:
//   4 jobs (অর্ডার নিন · টাকা নিন · কল · মেসেজ / WhatsApp) · 4 numbers · ≤3 "এখন যা করার" (pharmacyBook.js — the page
//   shows the same list) · আবার লাগার সময় → অর্ডারে বসান · শেষ ৫টা বিল / টাকা (tap → that record) · "পুরো পাতা →".
// Rule: 4 numbers, 3 to-dos, 5 medicines, 5 lines — anything more belongs on the page.
// One host (PharmacyPeekHost, in the supplier shell) holds the drawer + the order / money drawers it opens.

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardPen, Wallet, Phone, MessageCircle, MessagesSquare, ChevronRight, AlertTriangle, CheckCircle2, Receipt, Undo2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Drawer } from '../../ui/kit';
import { useTakeOrder } from './NewOrder';
import CollectForm from './CollectForm';
import RecordDrawer from './RecordDrawer';
import { useReturns } from './Orders';
import { pharmacyData, pharmacyTodo } from './pharmacyBook';
import { shopLedger } from './shopLedger';
import { creditOf, dueBuckets, waTo } from './util';
import { orgAccess } from '../../mock/slices/orgStaff';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { taka, fmtDate, fmtQty, digits, cx } from '../../lib/format';

const EVT = 'pharmacy-peek';
const tk = (n) => taka(Math.round(n || 0));
/** Open the drawer for one pharmacy from anywhere on the supplier side. */
export const openPharmacyPeek = (id) => window.dispatchEvent(new CustomEvent(EVT, { detail: { id } }));
/** A row's daily job straight away, no drawer: job = 'take' (অর্ডার নিন) | 'collect' (টাকা নিন). */
export const openPharmacyJob = (id, job) => window.dispatchEvent(new CustomEvent(EVT, { detail: { id, job } }));

function TodoAct({ act, page, onClose }) {
    const cls = 'shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200';
    if (act.run) return <button type="button" className={cls} onClick={act.run}>{act.label}</button>;
    if (act.href) return <a className={cls} href={act.href}>{act.label}</a>;
    return (
        <Link className={cls} to={act.tab ? `${page}?tab=${act.tab}` : act.to} onClick={onClose}>
            {act.label}
        </Link>
    );
}

function PharmacyPeek({ id, onClose, onTake, onCollect }) {
    const s = useStore();
    const { L } = s;
    const o = (s.supplierOutletBook || []).find((x) => x.id === id);
    const returnsAll = useReturns();
    const acc = orgAccess(s, 'supplier');
    const [rec, setRec] = useState(null);
    const data = useMemo(() => (o ? pharmacyData(s, o) : null), [s, o]);
    const book = useMemo(() => (o ? shopLedger(s, o) : []), [s, o]);
    const due0 = data?.habits?.filter((h) => h.due) || [];
    const [pick, setPick] = useState({});
    useEffect(() => setPick(Object.fromEntries(due0.map((h) => [h.medicineId, true]))), [id]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!o || !data) return null;
    const page = `/supplier/pharmacies/${o.id}`;
    const onApp = o.id === OUR_OUTLET;
    const cr = creditOf(s, o);
    const due = dueBuckets(s, o);
    const returns = returnsAll.filter((r) => r.outletId === o.id || r.pharmacy === o.name);
    const todo = pharmacyTodo(s, o, data, { cr, due, openReturns: returns.filter((r) => !r.decision), L, collect: onCollect, take: () => onTake() }).slice(0, 3);
    const tile = '!h-14 flex-col !gap-0.5 !px-1 whitespace-nowrap !text-xs';
    const btn = cx('inline-flex items-center justify-center rounded-xl border border-line font-medium hover:bg-slate-50', tile);
    const cells = [
        { k: L('বাকি', 'Due'), v: tk(o.outstanding), tone: o.outstanding > 0 && 'text-rose-700', sub: due.bills.length ? L(`পুরোনো বিল ${digits(due.oldestDays)} দিনের · শর্ত ${digits(due.terms)}`, `oldest ${digits(due.oldestDays)} d · terms ${digits(due.terms)}`) : L('বাকি নেই', 'No due'), late: due.late },
        { k: L('বাকির সীমা', 'Credit limit'), v: cr?.hold ? L('বাকি বন্ধ', 'Stopped') : cr?.limit ? tk(cr.available) : '—', tone: cr?.hold && 'text-rose-700', sub: cr?.hold ? L('নতুন মাল নগদে', 'new goods for cash') : cr?.limit ? L(`খালি · সীমা ${tk(cr.limit)}`, `free · limit ${tk(cr.limit)}`) : L('ঠিক করা নেই', 'not set') },
        { k: L('এই মাসে বিক্রি', 'Sold this month'), v: tk(data.month.sales), sub: L(`${digits(data.month.bills)}টা বিল`, `${digits(data.month.bills)} bills`) },
        { k: L('শেষ অর্ডার', 'Last order'), v: o.lastOrder ? fmtDate(o.lastOrder) : '—', sub: `${L('শেষ ভিজিট', 'last visit')} ${o.lastVisit ? fmtDate(o.lastVisit) : '—'}` },
    ];
    const picked = due0.filter((h) => pick[h.medicineId]);
    const last = book.filter((r) => r.rec).slice(-5).reverse();
    const ICON = { bill: Receipt, pay: Wallet, credit: Undo2 };
    return (
        <>
            <Drawer
                open
                onClose={onClose}
                title={o.name}
                subtitle={[onApp ? L('অ্যাপে যুক্ত', 'On the app') : null, o.area, o.phone].filter(Boolean).join(' · ')}
                headerExtra={
                    <Link to={page} onClick={onClose} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
                        {L('পুরো পাতা', 'Full page')} <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                }
            >
                <div className="space-y-4">
                    <div className="grid grid-cols-4 gap-2">
                        {acc.can('take_order') ? (
                            <Button className={tile} onClick={() => onTake()}>
                                <ClipboardPen className="h-4 w-4 shrink-0" /> {L('অর্ডার নিন', 'Take order')}
                            </Button>
                        ) : (
                            <span />
                        )}
                        <Button variant="outline" className={tile} onClick={onCollect}>
                            <Wallet className="h-4 w-4 shrink-0" /> {L('টাকা নিন', 'Take money')}
                        </Button>
                        {o.phone ? (
                            <a href={`tel:${o.phone}`} className={btn}>
                                <Phone className="h-4 w-4 shrink-0" /> {L('কল', 'Call')}
                            </a>
                        ) : (
                            <span className={cx(btn, 'border-dashed text-muted')}>{L('নম্বর নেই', 'No number')}</span>
                        )}
                        {onApp ? (
                            <Link to={`/supplier/messages?o=${o.id}`} onClick={onClose} className={cx(btn, 'text-emerald-700 hover:bg-emerald-50')}>
                                <MessagesSquare className="h-4 w-4 shrink-0" /> {L('মেসেজ', 'Message')}
                            </Link>
                        ) : o.phone ? (
                            <a href={waTo(o.phone, `${s.sup_profile?.name || ''}: `)} target="_blank" rel="noreferrer" className={cx(btn, 'text-emerald-700 hover:bg-emerald-50')}>
                                <MessageCircle className="h-4 w-4 shrink-0" /> WhatsApp
                            </a>
                        ) : (
                            <span />
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                        {cells.map((x) => (
                            <div key={x.k} className="rounded-xl bg-slate-50 p-3">
                                <div className="text-xs text-muted">{x.k}</div>
                                <div className={cx('text-lg font-semibold tabular-nums', x.tone)}>{x.v}</div>
                                <div className={cx('text-[11px]', x.late ? 'text-rose-700' : 'text-muted')}>{x.sub}</div>
                            </div>
                        ))}
                    </div>

                    <section>
                        <div className="mb-1.5 text-[13px] font-medium">{L('এখন যা করার', 'To do now')}</div>
                        {!todo.length ? (
                            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                                <CheckCircle2 className="h-4 w-4" /> {L('এই ফার্মেসির সাথে কিছু আটকে নেই।', 'Nothing waiting with this pharmacy.')}
                            </p>
                        ) : (
                            <ul className="space-y-2">
                                {todo.map((x, i) => (
                                    <li key={i} className={cx('flex items-center gap-3 rounded-xl px-3 py-2 ring-1', x.tone === 'red' ? 'bg-rose-50 ring-rose-200' : x.tone === 'green' ? 'bg-emerald-50 ring-emerald-200' : x.tone === 'slate' ? 'bg-slate-50 ring-line' : 'bg-amber-50 ring-amber-200')}>
                                        <AlertTriangle className={cx('h-4 w-4 shrink-0', x.tone === 'red' ? 'text-rose-600' : 'text-amber-600')} />
                                        <span className="min-w-0 flex-1 text-sm">
                                            <span className="block font-medium">{x.t}</span>
                                            {x.sub && <span className="block text-xs text-muted">{x.sub}</span>}
                                        </span>
                                        {x.act && <TodoAct act={x.act} page={page} onClose={onClose} />}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    {due0.length > 0 && (
                        <section>
                            <div className="mb-1.5 text-[13px] font-medium">{L('আবার লাগার সময় হয়েছে', 'Due to order again')}</div>
                            <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                                {due0.slice(0, 5).map((h) => (
                                    <li key={h.medicineId}>
                                        <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                                            <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={!!pick[h.medicineId]} onChange={(e) => setPick({ ...pick, [h.medicineId]: e.target.checked })} />
                                            <span className="min-w-0 flex-1">
                                                <span className="font-medium">{s.medicineById(h.medicineId)?.brand}</span>
                                                <span className="block text-xs text-muted">{L(`সাধারণত ${digits(h.gap)} দিনে · ${digits(h.since)} দিন হলো`, `usually every ${digits(h.gap)} days · ${digits(h.since)} days now`)}</span>
                                            </span>
                                            <span className="shrink-0 text-xs text-muted">{fmtQty(h.qty, h.unit)}</span>
                                        </label>
                                    </li>
                                ))}
                            </ul>
                            {acc.can('take_order') && (
                                <Button className="mt-2" disabled={!picked.length} onClick={() => onTake(picked.map((h) => ({ medicineId: h.medicineId, unit: h.unit, qty: h.qty })))}>
                                    <ClipboardPen className="h-4 w-4" /> {L(`অর্ডারে বসান (${digits(picked.length)})`, `Put in an order (${digits(picked.length)})`)}
                                </Button>
                            )}
                        </section>
                    )}

                    <section>
                        <div className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium">
                            <span>{L('শেষ ৫টা বিল ও টাকা', 'Last 5 bills & money')}</span>
                            <Link to={`${page}?tab=money`} onClick={onClose} className="text-xs font-normal text-brand-700">
                                {L('পুরো খাতা →', 'Full ledger →')}
                            </Link>
                        </div>
                        {!last.length ? (
                            <p className="text-sm text-muted">{L('এখনো কোনো বিল বা টাকা নেই।', 'No bills or money yet.')}</p>
                        ) : (
                            <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                                {last.map((r) => {
                                    const I = ICON[r.kind] || Receipt;
                                    return (
                                        <li key={r.id}>
                                            <button type="button" onClick={() => setRec(r.rec)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50">
                                                <I className="h-4 w-4 shrink-0 text-muted" />
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate">{r.text}</span>
                                                    <span className="block text-xs text-muted">
                                                        {fmtDate(r.at)}
                                                        {r.state ? ` · ${r.state}` : ''}
                                                    </span>
                                                </span>
                                                <b className={cx('shrink-0 tabular-nums', r.dr ? 'text-rose-700' : 'text-emerald-700')}>
                                                    {r.dr ? '+' : '−'}
                                                    {tk(r.amt)}
                                                </b>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>

                    {cr?.hold && <Badge tone="red">{L('বাকি বন্ধ — নতুন মাল নগদে', 'Credit stopped — new goods for cash')}</Badge>}
                    <Link to={page} onClick={onClose} className="flex h-11 items-center justify-center gap-1 rounded-xl bg-slate-50 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-brand-50">
                        {L('পুরো পাতা — অর্ডার, ওষুধ, খাতা, হিস্ট্রি, শর্ত', 'Full page — orders, medicines, ledger, history, terms')} <ChevronRight className="h-4 w-4" />
                    </Link>
                </div>
            </Drawer>
            {rec && <RecordDrawer rec={rec} onClose={() => setRec(null)} onOpen={setRec} o={o} returns={returns} />}
        </>
    );
}

/** Mounted once in the supplier shell: the drawer + the order and money drawers it opens. */
export default function PharmacyPeekHost() {
    const s = useStore();
    const { L } = s;
    const acc = orgAccess(s, 'supplier');
    const [id, setId] = useState(null);
    const takeOrder = useTakeOrder(); // অর্ডার নিন is a page now (NewOrder.jsx)
    const [collecting, setCollecting] = useState(null); // outlet id
    useEffect(() => {
        const on = (e) => {
            const d = e.detail || {};
            if (d.job === 'take') return takeOrder({ shop: d.id });
            if (d.job === 'collect') return setCollecting(d.id);
            setId(d.id || null);
        };
        window.addEventListener(EVT, on);
        return () => window.removeEventListener(EVT, on);
    }, []);
    const col = (s.supplierOutletBook || []).find((x) => x.id === collecting);
    return (
        <>
            {id && <PharmacyPeek id={id} onClose={() => setId(null)} onTake={(lines) => (setId(null), takeOrder({ shop: id, lines }))} onCollect={() => (setCollecting(id), setId(null))} />}
            <Drawer open={!!col} onClose={() => setCollecting(null)} title={L(`টাকা নিন — ${col?.name || ''}`, `Take money — ${col?.name || ''}`)} subtitle={col ? L(`বাকি ${tk(col.outstanding)}`, `Due ${tk(col.outstanding)}`) : ''}>
                {col && <CollectForm head={false} outletId={col.id} by={acc.member?.name || 'Office'} onDone={() => setCollecting(null)} onCancel={() => setCollecting(null)} />}
            </Drawer>
        </>
    );
}
