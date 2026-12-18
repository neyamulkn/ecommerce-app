// ফেরত / বদল — ONE drawer, opened from: the bill drawer (bill already picked), a bill row's ⋯, the বিক্রির খাতা
// header button, the home tile, and POS (bill number typed in the search box). Owner 2026-11-27: "page or drawer —
// whichever is easiest": a drawer keeps the list / counter behind it, a phone gets a full-screen sheet.
// Steps: (bill) → which medicine, how many → reason → condition → how the money goes. Amount + the one button stay
// pinned at the bottom (before: the button was two screens down). After saving: close + toast (no result card).
// No bill at all → "রসিদ ছাড়া ফেরত": medicine + qty + reason, today's selling price (else MRP); the batch the shop
// sells first is pre-picked so the strip really goes back into stock.

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Undo2, ArrowLeftRight, Banknote, BookOpen, Receipt, ArrowLeft } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { saleLines, RETURN_REASONS, refundAmount, returnMoney } from '../../../mock/slices/pharmacySales';
import { Badge, Button, EmptyState, Field, Input, QtyStepper, Segmented, LinkButton, Drawer } from '../../../ui/kit';
import { taka, fmtDate, fmtTime, fmtQty, unitName, unitBase, isToday, cx } from '../../../lib/format';
import { searchMeds } from '../../../lib/search';

const toEnDigits = (t) => String(t || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
const todayKey = () => new Date().toISOString().slice(0, 10);

export { billIdIn } from './billId';

/**
 * open, onClose · invoiceId = start on that bill (null = find step) · onBack = shows "← বিল" (came from the bill drawer).
 * onPrint(returnId) = the toast after saving gets a "স্লিপ প্রিন্ট" button (the parent shows returns/ReturnSlip.jsx).
 * The parent gives it a `key` per bill so every opening starts clean.
 */
export default function ReturnDrawer({ open, onClose, invoiceId = null, onBack, onPrint }) {
    const store = useStore();
    const { sales, customers, sales_seedLines, sales_returns, medicineById, saveSaleReturn, sendToPos, notify, L, medicines = [], batches = [] } = store;
    const navigate = useNavigate();
    const [q, setQ] = useState('');
    const [invId, setInvId] = useState(invoiceId);
    const [picked, setPicked] = useState({}); // medicineId → baseQty
    const [loose, setLoose] = useState({}); // medicineId → count single pieces instead of the sold unit
    const [reason, setReason] = useState('changed');
    const [condition, setCondition] = useState('good');
    const [refund, setRefund] = useState('cash');
    const [note, setNote] = useState('');
    // রসিদ ছাড়া
    const [noRc, setNoRc] = useState(false);
    const [nrQ, setNrQ] = useState('');
    const [nrMed, setNrMed] = useState(null);
    const [nrQty, setNrQty] = useState(0);
    const [nrBatch, setNrBatch] = useState(null);

    const name = (id) => (id ? customers.find((c) => c.id === id)?.name : null) ?? L('সাধারণ কাস্টমার', 'Walk-in');
    const when = (iso) => (isToday(iso) ? `${L('আজ', 'Today')} ${fmtTime(iso)}` : fmtDate(iso));
    const sale = sales.find((s) => s.id === invId);
    const lines = useMemo(() => (sale ? saleLines(sale, sales_seedLines, medicineById) : []), [sale, sales_seedLines, medicineById]);

    /* ---------- find the bill: number / name / phone (4+ digits) / a medicine bought in the last 7 days ---------- */
    const matches = useMemo(() => {
        const s = q.trim().toLowerCase();
        if (!s) return sales.filter((x) => !x.voided).slice(0, 8).map((x) => ({ sale: x }));
        const dq = toEnDigits(s).replace(/\D/g, '');
        const meds = s.length >= 2 && !/^(inv-?)?\d*$/i.test(s) ? searchMeds(medicines, s, { limit: 6 }) : [];
        const medIds = new Set(meds.map((m) => m.id));
        const weekAgo = Date.now() - 7 * 864e5;
        const phoneOf = (id) => String(customers.find((c) => c.id === id)?.phone || '').replace(/\D/g, '');
        const out = [];
        for (const x of sales) {
            if (x.voided) continue;
            const byText = `${x.id} ${name(x.customerId)}`.toLowerCase().includes(toEnDigits(s));
            const byPhone = dq.length >= 4 && x.customerId && phoneOf(x.customerId).includes(dq);
            const raw = medIds.size && new Date(x.at).getTime() >= weekAgo ? (x.lines?.length ? x.lines : sales_seedLines?.[x.id] || []) : [];
            const hit = raw.filter((l) => medIds.has(l.medicineId)).map((l) => medicineById(l.medicineId)?.brand).filter(Boolean);
            if (byText || byPhone || hit.length) out.push({ sale: x, meds: [...new Set(hit)] });
            if (out.length >= 10) break;
        }
        return out;
    }, [q, sales, medicines, customers, sales_seedLines]); // eslint-disable-line react-hooks/exhaustive-deps

    const pickSale = (id) => (setInvId(id), setPicked({}), setRefund('cash'));
    const pickReason = (r) => (setReason(r), setCondition(r === 'damaged' ? 'damaged' : r === 'expired' ? 'expired' : 'good'));

    /* ---------- bill return: amount + where the money goes ---------- */
    const chosen = lines
        .filter((l) => picked[l.medicineId] > 0)
        .map((l) => ({ medicineId: l.medicineId, baseQty: picked[l.medicineId], amount: Math.round((l.amount / l.baseQty) * picked[l.medicineId] * 100) / 100 }));
    const amount = refundAmount(sale, sales_returns, chosen.reduce((a, l) => a + l.amount, 0)); // never more than was paid
    const money = returnMoney(sale, sales_returns, amount); // { dueCut: off this bill's unpaid part, back: to hand back }
    const canDue = sale && sale.customerId !== 0;

    /* ---------- no receipt ---------- */
    const nrMedObj = nrMed != null ? medicines.find((m) => m.id === nrMed) : null;
    const nrUnit = useMemo(() => {
        if (!nrMedObj) return { unit: '', base: 1 };
        return nrMedObj.pack.find((p) => p.unit === 'Strip') || nrMedObj.pack[nrMedObj.pack.length - 1];
    }, [nrMedObj]);
    const nrPrice = useMemo(() => {
        if (!nrMedObj) return { per: 0, today: false };
        let amt = 0;
        let base = 0;
        for (const s of sales) {
            if (s.voided || !isToday(s.at)) continue;
            for (const l of s.lines || []) if (l.medicineId === nrMedObj.id && l.amount != null && l.baseQty) (amt += l.amount), (base += l.baseQty);
        }
        return base ? { per: amt / base, today: true } : { per: nrMedObj.mrp, today: false };
    }, [nrMedObj, sales]);
    const nrAmount = Math.round(nrPrice.per * nrQty * 100) / 100;
    // soonest-expiring batch that is still good = the one the counter sells first → most likely the one coming back
    const nrBatches = useMemo(() => (nrMedObj ? batches.filter((b) => b.medicineId === nrMedObj.id && b.expiry >= todayKey()).sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 4) : []), [nrMedObj, batches]);
    const nrHits = nrQ.trim() ? searchMeds(medicines, nrQ, { limit: 6 }) : [];
    const pickNrMed = (m) => {
        setNrMed(m.id);
        setNrQty(unitBase(m, m.sell?.includes('Strip') ? 'Strip' : m.pack[m.pack.length - 1].unit));
        const first = batches.filter((b) => b.medicineId === m.id && b.expiry >= todayKey()).sort((a, b) => a.expiry.localeCompare(b.expiry))[0];
        setNrBatch(first?.batch || null);
    };

    /* ---------- save ---------- */
    const finish = (res, { exchange, noStock, cond }) => {
        if (exchange) {
            sendToPos([], { source: 'exchange', returnId: res.id, credit: res.back ?? res.amount, customerId: sale?.customerId || 0 });
            onClose();
            navigate('/pharmacy/pos');
            return;
        }
        const give = res.back ?? res.amount;
        const moneyText =
            res.dueCut > 0 && !(give > 0)
                ? L(`বিলের বাকি থেকে কাটা ${taka(res.dueCut)} — টাকা দিতে হবে না`, `${taka(res.dueCut)} off the bill's due — nothing to give`)
                : refund === 'due'
                  ? L(`কাস্টমারের বাকি থেকে বাদ ${taka(give)}`, `${taka(give)} off the customer's due`)
                  : L(`ক্যাশ ফেরত দিন ${taka(give)}`, `Give ${taka(give)} cash back`);
        const stockText = noStock ? L('স্টক বদলায়নি', 'stock unchanged') : cond === 'good' ? L('স্টকে ফিরেছে', 'back in stock') : L('বিক্রি বন্ধ রাখা হলো', 'quarantined');
        notify(`${L('ফেরত', 'Return')} ${res.id} — ${moneyText} · ${stockText}`, 'success', onPrint ? { action: { label: L('স্লিপ প্রিন্ট', 'Print slip'), onClick: () => onPrint(res.id) }, duration: 8000 } : undefined);
        onClose();
    };
    const submit = () => {
        const res = saveSaleReturn({ invoiceId: sale.id, customerId: sale.customerId, lines: chosen, reason, condition, refund, note });
        finish(res, { exchange: refund === 'exchange', cond: condition });
    };
    const submitNoReceipt = () => {
        const res = saveSaleReturn({ invoiceId: null, customerId: 0, lines: [{ medicineId: nrMedObj.id, baseQty: nrQty, amount: nrAmount, ...(condition === 'good' && nrBatch ? { batch: nrBatch } : {}) }], reason, condition, refund, note, noReceipt: true });
        finish(res, { exchange: refund === 'exchange', noStock: condition === 'good' && !nrBatch, cond: condition });
    };

    /* ---------- pinned footer: what happens to the money + the one button ---------- */
    const ready = sale ? chosen.length > 0 : noRc && nrMedObj && nrQty > 0;
    const give = sale ? money.back : nrAmount;
    const footLabel =
        refund === 'exchange'
            ? L('নতুন বিলে জমা', 'Credit on the new bill') // exchange: no cash leaves the drawer (before: "ফেরত দিতে হবে")
            : sale && money.dueCut > 0 && !(money.back > 0)
              ? L('বিলের বাকি থেকে কাটা', 'Off the bill’s due')
              : refund === 'due'
                ? L('বাকি থেকে বাদ', 'Off the due')
                : L('ক্যাশ ফেরত দিন', 'Give cash back');
    const footAmount = sale && money.dueCut > 0 && !(money.back > 0) ? money.dueCut : give;
    const footer = (sale || (noRc && nrMedObj)) && (
        <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
                <div className="truncate text-xs text-muted">{footLabel}</div>
                <div className="text-xl font-bold tabular-nums">{taka(footAmount || 0)}</div>
            </div>
            <Button data-tour="return-save" size="lg" className="shrink-0" disabled={!ready} onClick={sale ? submit : submitNoReceipt}>
                {refund === 'exchange' ? <ArrowLeftRight className="h-4 w-4" /> : <Undo2 className="h-4 w-4" />}
                {refund === 'exchange' ? L('বদল করুন', 'Exchange') : L('ফেরত নিন', 'Take return')}
            </Button>
        </div>
    );

    const reasonChips = (
        <div className="grid grid-cols-2 gap-2">
            {RETURN_REASONS.map((r) => (
                <button key={r.value} type="button" onClick={() => pickReason(r.value)} aria-pressed={reason === r.value} className={cx('h-11 rounded-xl px-2 text-sm font-medium ring-1', reason === r.value ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                    {L(r.bn, r.en)}
                </button>
            ))}
        </div>
    );
    const step = (n, title) => (
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs text-brand-800">{n}</span>
            {title}
        </div>
    );

    return (
        <Drawer
            open={open}
            onClose={onClose}
            wide
            dirty={chosen.length > 0 || (noRc && !!nrMedObj)}
            dirtyText={L('ফেরত সেভ হয়নি — বাদ দেবেন?', 'Return not saved — discard?')}
            title={L('ফেরত / বদল', 'Return / exchange')}
            subtitle={sale ? `${sale.id} · ${name(sale.customerId)} · ${when(sale.at)}` : noRc ? L('রসিদ ছাড়া', 'No receipt') : L('কোন বিলের ফেরত?', 'Which bill?')}
            headerExtra={
                onBack && (
                    <button type="button" onClick={onBack} className="flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        <ArrowLeft className="h-4 w-4" /> {L('বিল', 'Bill')}
                    </button>
                )
            }
            footer={footer}
        >
            <div className="space-y-5">
                {/* ---- find step ---- */}
                {!sale && !noRc && (
                    <div>
                        <div data-tour="return-find" className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand-500">
                            <Search className="h-4 w-4 shrink-0 text-slate-400" />
                            <input
                                autoFocus
                                className="h-full w-full min-w-0 bg-transparent outline-none"
                                placeholder={L('বিল নম্বর / নাম / ফোন / ওষুধের নাম', 'Invoice / name / phone / medicine')}
                                aria-label={L('বিল খুঁজুন', 'Find invoice')}
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                // Enter = the first bill in the list (keyboard counters; before nothing happened)
                                onKeyDown={(e) => e.key === 'Enter' && matches[0] && (e.preventDefault(), pickSale(matches[0].sale.id))}
                            />
                        </div>
                        <div className="mt-2 divide-y divide-line">
                            {matches.map(({ sale: s, meds }, i) => (
                                <button key={s.id} type="button" onClick={() => pickSale(s.id)} className={cx('flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-1 py-2.5 text-left text-sm hover:bg-slate-50', i === 0 && q.trim() && 'bg-brand-50/50')}>
                                    <span className="min-w-0">
                                        <b>{s.id}</b> · {name(s.customerId)}
                                        <span className="block text-xs text-muted">
                                            {when(s.at)}
                                            {meds?.length > 0 && <span className="text-brand-700"> · {meds.join(', ')}</span>}
                                        </span>
                                    </span>
                                    <span className="tabular-nums">{taka(s.total)}</span>
                                </button>
                            ))}
                            {!matches.length && <EmptyState compact icon={Search} title={L('কোনো বিল মেলেনি', 'No invoice found')} text={L('বিল নম্বর, নাম, ফোন বা ওষুধের নাম দিয়ে খুঁজুন — না পেলে নিচে "রসিদ ছাড়া ফেরত"।', 'Search by number, name, phone or medicine — or return without a receipt below.')} />}
                        </div>
                        <button type="button" onClick={() => (setNoRc(true), setNrMed(null), setNrQty(0), setNrBatch(null), setRefund('cash'))} className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl bg-slate-50 px-3 text-left text-sm font-medium text-slate-700 ring-1 ring-line hover:bg-slate-100">
                            <Receipt className="h-4 w-4 shrink-0" /> {L('রসিদ ছাড়া ফেরত — বিল খুঁজে পাচ্ছেন না', 'Return without a receipt')}
                        </button>
                    </div>
                )}

                {/* ---- bill return ---- */}
                {sale && (
                    <>
                        {!onBack && (
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                                <span className="min-w-0 truncate">
                                    <b>{sale.id}</b> · {name(sale.customerId)} · {taka(sale.total)}
                                </span>
                                <LinkButton onClick={() => setInvId(null)}>{L('অন্য বিল', 'Other bill')}</LinkButton>
                            </div>
                        )}
                        <section>
                            {step('১', L('কোন ওষুধ, কতটা', 'Which item, how many'))}
                            {!lines.length && <p className="text-sm text-muted">{L('এই বিলে আইটেমের বিস্তারিত নেই।', 'No item details on this invoice.')}</p>}
                            <div className="space-y-2">
                                {lines.map((l) => {
                                    const already = sale.returned?.[l.medicineId] || 0;
                                    const max = Math.max(0, l.baseQty - already);
                                    const val = picked[l.medicineId] || 0;
                                    const baseU = l.med.pack[l.med.pack.length - 1].unit;
                                    const soldU = l.unit && unitBase(l.med, l.unit) > 1 && unitBase(l.med, l.unit) <= max ? l.unit : baseU;
                                    const stepU = loose[l.medicineId] ? baseU : soldU;
                                    const per = unitBase(l.med, stepU) || 1;
                                    return (
                                        <div key={l.medicineId} className={cx('rounded-xl border p-3', val > 0 ? 'border-brand-500 bg-brand-50/40' : 'border-line')}>
                                            <div className="flex items-start justify-between gap-2 text-sm">
                                                <div className="min-w-0">
                                                    <div className="font-medium">{l.med.brand}</div>
                                                    <div className="text-xs text-muted">
                                                        {L('বিক্রি', 'Sold')} {fmtQty(l.baseQty, l.med.pack)} · {taka(Math.round(l.amount))}
                                                        {already > 0 && ` · ${L('আগে ফেরত', 'Returned before')} ${fmtQty(already, l.med.pack)}`}
                                                    </div>
                                                </div>
                                                {val > 0 && <b className="tabular-nums">{taka(Math.round((l.amount / l.baseQty) * val))}</b>}
                                            </div>
                                            {max > 0 ? (
                                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                                    <div className="w-36">
                                                        <QtyStepper value={Math.floor(val / per)} min={0} onChange={(v) => setPicked({ ...picked, [l.medicineId]: Math.min(max, v * per) })} />
                                                    </div>
                                                    {soldU !== baseU ? (
                                                        <button type="button" onClick={() => setLoose({ ...loose, [l.medicineId]: !loose[l.medicineId] })} className="min-h-9 rounded-lg px-2 text-xs font-medium text-brand-700 ring-1 ring-line" title={L('চাপ দিলে একক বদলাবে', 'Tap to switch unit')}>
                                                            {unitName(stepU)} ⇄
                                                        </button>
                                                    ) : (
                                                        <span className="text-xs text-muted">{unitName(baseU)}</span>
                                                    )}
                                                    {val % per !== 0 && <span className="text-xs text-muted">= {fmtQty(val, l.med.pack)}</span>}
                                                    <Button variant="outline" className="ml-auto" onClick={() => setPicked({ ...picked, [l.medicineId]: max })}>
                                                        {L('সব', 'All')} ({fmtQty(max, l.med.pack)})
                                                    </Button>
                                                </div>
                                            ) : (
                                                <Badge tone="slate" className="mt-2">
                                                    {L('পুরোটা ফেরত হয়ে গেছে', 'Fully returned')}
                                                </Badge>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                        <section>
                            {step('২', L('কারণ', 'Reason'))}
                            {reasonChips}
                        </section>
                        <section>
                            {step('৩', L('ওষুধের অবস্থা', 'Condition'))}
                            <Segmented
                                className="[&>button]:h-11"
                                value={condition}
                                onChange={setCondition}
                                options={[
                                    { value: 'good', label: L('ভালো', 'Good') },
                                    { value: 'damaged', label: L('নষ্ট', 'Damaged') },
                                    { value: 'expired', label: L('মেয়াদ শেষ', 'Expired') },
                                ]}
                            />
                            <p className="mt-1.5 text-xs text-muted">{condition === 'good' ? L('→ আগের ব্যাচে, বিক্রির স্টকে ফিরবে', '→ back to its batch as sellable stock') : L('→ বিক্রি বন্ধ থাকবে; পরে সাপ্লায়ারকে ফেরত বা নষ্ট করা', '→ quarantined; later return to supplier or dispose')}</p>
                        </section>
                        <section>
                            {step('৪', L('টাকা', 'Money'))}
                            {money.dueCut > 0 && (
                                <p className="mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                                    {money.back > 0
                                        ? L(`এই বিলের ${taka(money.dueCut)} বাকি ছিল — আগে সেটা কাটা যাবে, ফেরত শুধু ${taka(money.back)}।`, `${taka(money.dueCut)} of this bill was unpaid — cut first; only ${taka(money.back)} goes back.`)
                                        : L('এই বিলের টাকা এখনো দেওয়া হয়নি — বাকি থেকে কাটা যাবে, ক্যাশ দিতে হবে না।', 'Not paid yet — comes off the due; no cash back.')}
                                </p>
                            )}
                            <div className={cx('grid grid-cols-3 gap-2', !(money.back > 0) && amount > 0 && 'hidden')}>
                                {[
                                    { v: 'cash', label: L('ক্যাশ ফেরত', 'Cash back'), icon: Banknote },
                                    { v: 'due', label: L('বাকি থেকে বাদ', 'Adjust due'), icon: BookOpen, disabled: !canDue },
                                    { v: 'exchange', label: L('অন্য ওষুধে বদল', 'Exchange'), icon: ArrowLeftRight },
                                ].map((o) => (
                                    <button key={o.v} type="button" disabled={o.disabled} onClick={() => setRefund(o.v)} aria-pressed={refund === o.v} className={cx('flex h-16 flex-col items-center justify-center gap-1 rounded-xl px-1 text-center text-sm font-medium leading-tight ring-1 disabled:opacity-40', refund === o.v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                        <o.icon className="h-4 w-4" /> {o.label}
                                    </button>
                                ))}
                            </div>
                            {!canDue && <p className="mt-1.5 text-xs text-muted">{L('সাধারণ কাস্টমারের বাকির খাতা নেই।', 'Walk-in customers have no due ledger.')}</p>}
                            {refund === 'exchange' && <p className="mt-1.5 text-xs text-muted">{L('বদল করুন চাপলে বিক্রির পাতা খুলবে — টাকাটা নতুন বিল থেকে বাদ যাবে, হাতে দিতে হবে না।', 'Opens POS — the money comes off the new bill, nothing is handed back now.')}</p>}
                        </section>
                        <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: স্ট্রিপ খোলা হয়নি', 'e.g. strip unopened')} />
                        </Field>
                    </>
                )}

                {/* ---- no receipt ---- */}
                {noRc && !sale && (
                    <>
                        <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-semibold">{L('রসিদ ছাড়া ফেরত', 'Return without a receipt')}</div>
                            <LinkButton onClick={() => setNoRc(false)}>{L('বিল খুঁজুন', 'Find bill')}</LinkButton>
                        </div>
                        {!nrMedObj ? (
                            <div className="space-y-2">
                                <Input autoFocus value={nrQ} onChange={(e) => setNrQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && nrHits[0] && (e.preventDefault(), pickNrMed(nrHits[0]))} placeholder={L('কোন ওষুধ ফেরত দিচ্ছেন?', 'Which medicine?')} aria-label={L('ওষুধের নাম', 'Medicine name')} />
                                <ul className="divide-y divide-line rounded-xl ring-1 ring-line empty:hidden">
                                    {nrHits.map((m, i) => (
                                        <li key={m.id}>
                                            <button type="button" onClick={() => pickNrMed(m)} className={cx('flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left text-sm hover:bg-slate-50', i === 0 && 'bg-brand-50/50')}>
                                                <span className="font-medium">{m.brand}</span>
                                                <span className="text-xs text-muted">{m.strength}</span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ) : (
                            <>
                                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                                    <span className="min-w-0">
                                        <b>{nrMedObj.brand}</b> · {nrMedObj.strength}
                                        <span className="block text-xs text-muted">{nrPrice.today ? L(`আজ যে দামে বিক্রি হয়েছে: ${taka(nrPrice.per * nrUnit.base)}/${unitName(nrUnit.unit)}`, `Sold today at ${taka(nrPrice.per * nrUnit.base)}/${nrUnit.unit}`) : L(`এখনকার গায়ের দাম: ${taka(nrPrice.per * nrUnit.base)}/${unitName(nrUnit.unit)}`, `Current MRP ${taka(nrPrice.per * nrUnit.base)}/${nrUnit.unit}`)}</span>
                                    </span>
                                    <LinkButton onClick={() => setNrMed(null)}>{L('বদলান', 'Change')}</LinkButton>
                                </div>
                                <section>
                                    {step('১', L('কতটা', 'How many'))}
                                    <div className="flex flex-wrap items-center gap-2">
                                        <div className="w-36">
                                            <QtyStepper value={nrQty} min={0} onChange={setNrQty} />
                                        </div>
                                        <span className="text-xs text-muted">
                                            {unitName(nrMedObj.pack[nrMedObj.pack.length - 1].unit)} = {fmtQty(nrQty, nrMedObj.pack)}
                                        </span>
                                        {nrUnit.base > 1 && (
                                            <Button variant="outline" className="ml-auto" onClick={() => setNrQty(nrQty + nrUnit.base)}>
                                                + ১ {unitName(nrUnit.unit)}
                                            </Button>
                                        )}
                                    </div>
                                </section>
                                <section>
                                    {step('২', L('কারণ', 'Reason'))}
                                    {reasonChips}
                                </section>
                                {condition === 'good' && nrBatches.length > 0 && (
                                    <section>
                                        {step('৩', L('কোন ব্যাচ', 'Which batch'))}
                                        <div className="flex flex-wrap gap-1.5">
                                            {nrBatches.map((b, i) => (
                                                <button key={b.id} type="button" onClick={() => setNrBatch(nrBatch === b.batch ? null : b.batch)} aria-pressed={nrBatch === b.batch} className={cx('min-h-11 rounded-xl px-3 text-xs font-medium ring-1', nrBatch === b.batch ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                                                    {b.batch} · {L('মেয়াদ', 'exp')} {fmtDate(b.expiry)}
                                                    {i === 0 && <span className="ml-1 opacity-80">· {L('আগে বিক্রি হয়', 'sold first')}</span>}
                                                </button>
                                            ))}
                                        </div>
                                        <p className="mt-1 text-xs text-muted">{nrBatch ? L('এই ব্যাচের স্টকে ফিরবে — অন্য ব্যাচ হলে বদলে দিন।', 'Goes back into this batch — change it if it was another.') : L('ব্যাচ না বাছলে শুধু টাকা ফেরত — স্টক বদলাবে না।', 'No batch → money back only, stock unchanged.')}</p>
                                    </section>
                                )}
                                {condition !== 'good' && <p className="text-xs text-muted">{L('নষ্ট / মেয়াদ শেষ → বিক্রি বন্ধ লিস্টে যাবে।', 'Damaged / expired → quarantine.')}</p>}
                                <section>
                                    {step(condition === 'good' && nrBatches.length > 0 ? '৪' : '৩', L('টাকা', 'Money'))}
                                    <div className="grid grid-cols-2 gap-2">
                                        {[
                                            { v: 'cash', label: L('ক্যাশ ফেরত', 'Cash back'), icon: Banknote },
                                            { v: 'exchange', label: L('অন্য ওষুধে বদল', 'Exchange'), icon: ArrowLeftRight },
                                        ].map((o) => (
                                            <button key={o.v} type="button" onClick={() => setRefund(o.v)} aria-pressed={refund === o.v} className={cx('flex h-14 items-center justify-center gap-1.5 rounded-xl text-sm font-medium ring-1', refund === o.v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                                <o.icon className="h-4 w-4" /> {o.label}
                                            </button>
                                        ))}
                                    </div>
                                </section>
                                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={L('যেমন: কাস্টমারের ফোন নম্বর', 'e.g. customer phone')} />
                                </Field>
                            </>
                        )}
                    </>
                )}
            </div>
        </Drawer>
    );
}
