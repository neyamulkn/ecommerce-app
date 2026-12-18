// এক নজরে — one supplier in a drawer (owner 2026-11-27: row job · quick drawer · full page, the same three layers as
// customers and the supplier side's pharmacies). Opened from the supplier list (and anything that calls
// openSupplierPeek). Only what the shop needs today, the full page one tap away:
//   4 jobs (অর্ডার দিন · টাকা দিন · কল · মেসেজ / WhatsApp) · 4 numbers · ≤3 "এখন যা করার" (supplierBook.js — the page
//   shows the same list) · কম আছে — এর কাছ থেকে কিনি (≤5) → অর্ডার দিন · শেষ ৫টা লেনদেন (tap → that line) · "পুরো পাতা →".
// Rule: 4 numbers, 3 to-dos, 5 medicines, 5 lines — anything more belongs on the page.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardPen, Wallet, Phone, MessageCircle, MessagesSquare, ChevronRight, AlertTriangle, CheckCircle2, PackageX } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Drawer } from '../../ui/kit';
import useCan from '../../lib/useCan';
import PayForm from './SupplierPayForm';
import { supplierData, supplierTodo, supplierFlags } from './supplierBook';
import { useLedger, LedgerRecord, kindLabel } from './Suppliers';
import { pairKey } from '../../mock/slices/tradeChat';
import { SUPPLIER_PEEK_EVT } from './supplierPeekEvents';
import { taka, fmtDate, fmtQty, digits, cx } from '../../lib/format';

const tk = (n) => taka(Math.round(n || 0));
const waTo = (phone) => `https://wa.me/${String(phone || '').replace(/\D/g, '').replace(/^0/, '880')}`;

function TodoAct({ act, page, onClose }) {
    const cls = 'shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200';
    if (act.run) return <button type="button" className={cls} onClick={act.run}>{act.label}</button>;
    return (
        <Link className={cls} to={act.tab ? `${page}?tab=${act.tab}` : act.to} onClick={onClose}>
            {act.label}
        </Link>
    );
}

function SupplierPeek({ id, onClose, onPay }) {
    const st = useStore();
    const { L } = st;
    const can = useCan();
    const nav = useNavigate();
    const s = (st.suppliers || []).find((x) => String(x.id) === String(id));
    const data = useMemo(() => (s ? supplierData(st, s) : null), [st, s]);
    const ledger = useLedger(s || { id: null });
    const [open, setOpen] = useState(null);
    if (!s || !data) return null;
    const page = `/pharmacy/suppliers/${s.id}`;
    const onApp = s.status === 'connected';
    const flags = supplierFlags(st, data);
    const todo = supplierTodo(st, s, data, { L, ...flags, pay: onPay }).slice(0, 3);
    const oldest = data.openBills.reduce((m, b) => Math.max(m, b.days), 0);
    const month = new Date();
    month.setDate(1);
    month.setHours(0, 0, 0, 0);
    const monthBills = data.bills.filter((b) => new Date(b.at) >= month);
    // medicines we usually buy from this supplier that are low on the shelf now — the reason to call / order today
    const low = (() => {
        const seen = new Map();
        for (const b of data.bills) for (const l of b.lines || []) if (!seen.has(l.medicineId)) seen.set(l.medicineId, l);
        return [...seen.values()]
            .map((l) => ({ l, m: st.medicineById(l.medicineId), left: st.stockOf ? st.stockOf(l.medicineId) : null }))
            .filter((x) => x.m && x.left != null && x.m.reorder && x.left <= x.m.reorder)
            .slice(0, 5);
    })();
    const cells = [
        { k: s.due < 0 ? L('অগ্রিম দেওয়া', 'Advance paid') : L('দেনা', 'Payable'), v: tk(Math.abs(s.due)), tone: s.due > 0 ? 'text-amber-700' : s.due < 0 ? 'text-emerald-700' : '', sub: data.openBills.length ? L(`পুরোনো বিল ${digits(oldest)} দিনের${data.terms.termsDays ? ` · শর্ত ${digits(data.terms.termsDays)}` : ''}`, `oldest ${digits(oldest)} d`) : L('কোনো বিলে বাকি নেই', 'No unpaid bill'), late: data.late.length > 0 },
        { k: L('আর নেওয়া যাবে', 'Room to buy'), v: data.credit ? tk(data.credit.available) : '—', tone: data.credit?.pct >= 90 && 'text-rose-700', sub: data.credit ? L(`সীমা ${tk(data.credit.limit)}`, `limit ${tk(data.credit.limit)}`) : L('সীমা ঠিক করা নেই', 'no limit set') },
        { k: L('এই মাসে কেনা', 'Bought this month'), v: tk(monthBills.reduce((a, b) => a + (b.total || 0), 0)), sub: L(`${digits(monthBills.length)}টা বিল`, `${digits(monthBills.length)} bills`) },
        { k: L('শেষ কেনা', 'Last bought'), v: data.bills[0] ? fmtDate(data.bills[0].at) : s.lastPurchase ? fmtDate(s.lastPurchase) : '—', sub: data.sr ? L(`আজ ${data.sr.mr || 'SR'} আসবেন`, 'SR comes today') : L(`${digits(data.orders.filter((r) => ['ordered', 'coming'].includes(r.status)).length)}টা অর্ডার চলছে`, 'orders open'), subTone: data.sr && 'font-medium text-brand-700' },
    ];
    const tile = '!h-14 flex-col !gap-0.5 !px-1 whitespace-nowrap !text-xs';
    const btn = cx('inline-flex items-center justify-center rounded-xl border border-line font-medium hover:bg-slate-50', tile);
    return (
        <>
            <Drawer
                open
                onClose={onClose}
                title={s.name}
                subtitle={[onApp ? L('অ্যাপে যুক্ত', 'On the app') : null, (s.companies || []).slice(0, 3).join(', '), s.phone].filter(Boolean).join(' · ')}
                headerExtra={
                    <Link to={page} onClick={onClose} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50">
                        {L('পুরো পাতা', 'Full page')} <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                }
            >
                <div className="space-y-4">
                    <div className="grid grid-cols-4 gap-2">
                        {can('pharmacy-buy-list') ? (
                            <Button className={tile} onClick={() => (onClose(), nav(`/pharmacy/buy-list/new?sup=${s.id}`))}>
                                <ClipboardPen className="h-4 w-4 shrink-0" /> {L('অর্ডার দিন', 'Order')}
                            </Button>
                        ) : (
                            <span />
                        )}
                        <Button variant="outline" className={tile} onClick={onPay}>
                            <Wallet className="h-4 w-4 shrink-0" /> {L('টাকা দিন', 'Pay')}
                        </Button>
                        {s.phone ? (
                            <a href={`tel:${s.phone}`} className={btn}>
                                <Phone className="h-4 w-4 shrink-0" /> {L('কল', 'Call')}
                            </a>
                        ) : (
                            <span className={cx(btn, 'border-dashed text-muted')}>{L('নম্বর নেই', 'No number')}</span>
                        )}
                        {onApp ? (
                            <Link to={`/pharmacy/messages?t=tc:${pairKey(s.id)}`} onClick={onClose} className={cx(btn, 'text-emerald-700 hover:bg-emerald-50')}>
                                <MessagesSquare className="h-4 w-4 shrink-0" /> {L('মেসেজ', 'Message')}
                            </Link>
                        ) : s.phone ? (
                            <a href={waTo(s.phone)} target="_blank" rel="noreferrer" className={cx(btn, 'text-emerald-700 hover:bg-emerald-50')}>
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
                                <div className={cx('text-[11px]', x.late ? 'text-rose-700' : x.subTone || 'text-muted')}>{x.sub}</div>
                            </div>
                        ))}
                    </div>

                    <section>
                        <div className="mb-1.5 text-[13px] font-medium">{L('এখন যা করার', 'To do now')}</div>
                        {!todo.length ? (
                            <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                                <CheckCircle2 className="h-4 w-4" /> {L('এই সাপ্লায়ারের সাথে কিছু আটকে নেই।', 'Nothing waiting with this supplier.')}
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

                    {low.length > 0 && (
                        <section>
                            <div className="mb-1.5 text-[13px] font-medium">{L('কম আছে — এর কাছ থেকে কিনি', 'Running low — bought from them')}</div>
                            <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                                {low.map((x) => (
                                    <li key={x.m.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                                        <PackageX className="h-4 w-4 shrink-0 text-amber-600" />
                                        <span className="min-w-0 flex-1 font-medium">{x.m.brand}</span>
                                        <span className={cx('shrink-0 text-xs', x.left > 0 ? 'text-muted' : 'font-medium text-rose-700')}>{x.left > 0 ? L(`আছে ${fmtQty(x.left, x.m.pack)}`, `left ${fmtQty(x.left, x.m.pack)}`) : L('শেষ', 'Out')}</span>
                                    </li>
                                ))}
                            </ul>
                            {can('pharmacy-buy-list') && (
                                <Button className="mt-2" onClick={() => (onClose(), nav(`/pharmacy/buy-list/new?sup=${s.id}`))}>
                                    <ClipboardPen className="h-4 w-4" /> {L('অর্ডার দিন', 'Order')}
                                </Button>
                            )}
                        </section>
                    )}

                    <section>
                        <div className="mb-1.5 flex items-baseline justify-between text-[13px] font-medium">
                            <span>{L('শেষ ৫টা লেনদেন', 'Last 5 entries')}</span>
                            <Link to={`${page}?tab=money`} onClick={onClose} className="text-xs font-normal text-brand-700">
                                {L('পুরো খাতা →', 'Full ledger →')}
                            </Link>
                        </div>
                        {!ledger.length ? (
                            <p className="text-sm text-muted">{L('এখনো কোনো কেনা বা টাকা দেওয়া নেই।', 'No purchases or payments yet.')}</p>
                        ) : (
                            <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                                {ledger.slice(0, 5).map((r) => (
                                    <li key={r.id}>
                                        <button type="button" onClick={() => setOpen(r)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50">
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate">{kindLabel(r.kind, L)}</span>
                                                <span className="block text-xs text-muted">{[fmtDate(r.at), r.ref].filter(Boolean).join(' · ')}</span>
                                            </span>
                                            <b className={cx('shrink-0 tabular-nums', r.amount > 0 ? 'text-amber-700' : 'text-emerald-700')}>
                                                {r.amount > 0 ? '+' : '−'}
                                                {tk(Math.abs(r.amount))}
                                            </b>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    <Link to={page} onClick={onClose} className="flex h-11 items-center justify-center gap-1 rounded-xl bg-slate-50 text-sm font-medium text-brand-700 ring-1 ring-line hover:bg-brand-50">
                        {L('পুরো পাতা — অর্ডার, ওষুধ, খাতা, হিস্ট্রি, শর্ত', 'Full page — orders, medicines, ledger, history, terms')} <ChevronRight className="h-4 w-4" />
                    </Link>
                </div>
            </Drawer>
            {open && <LedgerRecord r={{ ...open, bal: null }} onClose={() => setOpen(null)} />}
        </>
    );
}

/** Mounted once in the pharmacy shell: the drawer + the pay drawer it (or a list row) opens. */
export default function SupplierPeekHost() {
    const st = useStore();
    const { L } = st;
    const [id, setId] = useState(null);
    const [paying, setPaying] = useState(null);
    useEffect(() => {
        const on = (e) => {
            const d = e.detail || {};
            if (d.job === 'pay') return setPaying(d.id);
            setId(d.id || null);
        };
        window.addEventListener(SUPPLIER_PEEK_EVT, on);
        return () => window.removeEventListener(SUPPLIER_PEEK_EVT, on);
    }, []);
    const sp = (st.suppliers || []).find((x) => String(x.id) === String(paying));
    return (
        <>
            {id != null && <SupplierPeek id={id} onClose={() => setId(null)} onPay={() => (setPaying(id), setId(null))} />}
            <Drawer open={!!sp} onClose={() => setPaying(null)} title={L(`টাকা দিন — ${sp?.name || ''}`, `Pay — ${sp?.name || ''}`)} subtitle={sp ? L(`দেনা ${tk(sp.due)}`, `Payable ${tk(sp.due)}`) : ''}>
                {sp && <PayForm head={false} s={sp} onDone={() => setPaying(null)} />}
            </Drawer>
        </>
    );
}
