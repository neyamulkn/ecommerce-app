// মাল তুলুন (কোম্পানি থেকে) — the company depot's challan into the godown, the way it is read off the paper:
//   1. কোম্পানি (+ চালান নম্বর, optional)
//   2. ওষুধ: "কম আছে" ones in one tap, or search → tap = one line (no long dropdown per line)
//   3. each line: কত বক্স (−/+) · ফ্রি (scheme, folded) · দাম / বক্স (last time's price filled, change if the challan
//      differs) · ব্যাচ · মেয়াদ MM/YY (typed or picked — NEVER filled by itself)
//   4. কোম্পানিকে কত দিলেন (পুরো / অর্ধেক / এখন না) + কীভাবে
// Save stays off until every line has qty, price, batch and a real expiry — the button says what is missing.
// Free goods: the stock gets qty + free, the company bill only qty × price, so the cost per box is the true one.
// API: POST /api/v1/supplier/stock/in { company, ref, paid, method, lines[{ medicine_id, unit, qty, free, rate, batch, expiry }] }

import { useMemo, useState } from 'react';
import { Search, X, Gift, AlertTriangle, PackagePlus, Plus } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Field, FormDrawer, Input, MiniStepper, Segmented, Select } from '../../ui/kit'; // Input: full-width boxes only
import MonthYearPick, { expMask, expIso } from '../../ui/MonthYearPick';
import { taka, fmtQty, fmtNum, digits, daysUntil, cx, unitName } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { supStockOf, isLowStock, needFromCompany } from '../../mock/slices/supplierTrade';

const SHORT_DAYS = 180; // under ~6 months a shop does not want it — say so before it is in the godown
const r2 = (n) => Math.round(n * 100) / 100;
// missing-field keys stay Bangla (used as keys below); en = what is shown in English
const MISS_EN = { কত: 'qty', দাম: 'price', ব্যাচ: 'batch', মেয়াদ: 'expiry', 'মেয়াদ পার': 'expired' };

/** preset: { medicineId } from a "কম আছে" row → opens with that company and that line. */
export default function StockIn({ open, onClose, companies, preset }) {
    if (!open) return null;
    return <Form key={preset?.medicineId || 'new'} onClose={onClose} companies={companies} preset={preset} />;
}

function Form({ onClose, companies, preset }) {
    const s = useStore();
    const { sup_catalog, sup_stock = [], medicineById, sup_stockIn, L } = s;
    const presetMed = preset?.medicineId ? medicineById(preset.medicineId) : null;
    // opens on the company shops are waiting for, if any (else the preset's, else the first)
    const [company, setCompany] = useState(() => presetMed?.company || needFromCompany(s).map((w) => medicineById(w.medicineId)?.company).find((c) => companies.includes(c)) || companies[0] || '');
    const [ref, setRef] = useState('');
    const [q, setQ] = useState('');
    const [paid, setPaid] = useState('');
    const [method, setMethod] = useState('Bank');
    const [tried, setTried] = useState(false);

    const catalog = useMemo(() => sup_catalog.map((c) => ({ ...c, m: medicineById(c.medicineId) })).filter((c) => c.m), [sup_catalog, medicineById]);
    const mine = catalog.filter((c) => c.m.company === company);
    // last time's price per box = the newest batch's cost (what the depot charged), never a guess at batch / expiry
    const lastRate = (m) => {
        const b = [...sup_stock].filter((x) => x.medicineId === m.id && x.cost > 0).sort((a, z) => z.id - a.id)[0];
        return b ? r2(b.cost * m.pack[0].base) : '';
    };
    const newLine = (m, qty = 1) => ({ medicineId: m.id, qty, free: 0, showFree: false, rate: String(lastRate(m)), fromLast: !!lastRate(m), batch: '', expText: '' });
    const [lines, setLines] = useState(() => (presetMed ? [newLine(presetMed, suggestQty(sup_stock, presetMed))] : []));
    const has = (id) => lines.some((l) => l.medicineId === id);
    const add = (m, qty) => !has(m.id) && setLines((x) => [...x, newLine(m, qty)]);
    const set = (id, p) => setLines((x) => x.map((l) => (l.medicineId === id ? { ...l, ...p } : l)));
    const drop = (id) => setLines((x) => x.filter((l) => l.medicineId !== id));

    // shops already ordered it and the godown cannot cover it ("পরে দেব" + new orders) — bring these first
    const wanted = needFromCompany(s)
        .map((w) => ({ ...w, m: medicineById(w.medicineId) }))
        .filter((w) => w.m && w.m.company === company && mine.some((c) => c.m.id === w.m.id) && !has(w.m.id))
        .map((w) => ({ ...w, boxes: Math.ceil(w.need / w.m.pack[0].base) }));
    const low = mine.filter((c) => isLowStock(sup_stock, c.m) && !has(c.m.id) && !wanted.some((w) => w.m.id === c.m.id));
    const found = q.trim() ? searchMeds(mine.map((c) => c.m), q, { limit: 6 }) : [];

    const rows = lines.map((l) => {
        const m = medicineById(l.medicineId);
        const expiry = expIso(l.expText);
        const days = expiry ? daysUntil(expiry) : null;
        const missing = [!(l.qty > 0) && 'কত', !(parseFloat(l.rate) > 0) && 'দাম', !l.batch.trim() && 'ব্যাচ', !expiry && 'মেয়াদ', days != null && days < 0 && 'মেয়াদ পার'].filter(Boolean);
        return { ...l, m, expiry, days, missing, amount: (l.qty || 0) * (parseFloat(l.rate) || 0) };
    });
    const total = Math.round(rows.reduce((a, r) => a + r.amount, 0));
    const freeCount = rows.filter((r) => r.free > 0).length;
    const bad = rows.filter((r) => r.missing.length);
    const payNum = Math.min(parseFloat(paid) || 0, total);

    const save = () => {
        setTried(true);
        if (!rows.length || bad.length) return false; // FormDrawer stays open; the red lines say what is missing
        sup_stockIn({
            company,
            ref: ref.trim(),
            paid: payNum,
            method,
            lines: rows.map((r) => ({ medicineId: r.medicineId, unit: r.m.pack[0].unit, qty: r.qty, free: r.free || 0, rate: parseFloat(r.rate), batch: r.batch.trim(), expiry: r.expiry })),
        });
        onClose();
    };

    const saveText = !rows.length ? L('ওষুধ বাছুন', 'Pick medicines') : bad.length ? L(`${digits(bad.length)}টা লাইনে ঘর বাকি`, `${digits(bad.length)} lines incomplete`) : <>{L('গুদামে তুলুন', 'Add to godown')} · {taka(total)}</>;

    return (
        <FormDrawer open onClose={onClose} title={L('মাল তুলুন (কোম্পানি থেকে)', 'Stock in (from company)')} subtitle={L('ডিপোর চালান দেখে — কোন ওষুধ, কত, দাম, ব্যাচ, মেয়াদ', 'From the depot challan — medicine, qty, price, batch, expiry')} wide dirty={lines.length > 0} saveText={saveText} saveDisabled={!rows.length} onSave={save}>
            <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                    <Field label={L('কোম্পানি', 'Company')}>
                        <Select value={company} onChange={(e) => (setCompany(e.target.value), setLines([]), setQ(''))}>
                            {companies.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label={L('চালান নম্বর (ঐচ্ছিক)', 'Challan no. (optional)')}>
                        <Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="DEP-2211" />
                    </Field>
                </div>

                {/* shops are already waiting for these — the depot order starts here, not from memory */}
                {wanted.length > 0 && (
                    <div className="rounded-xl bg-rose-50 p-3 ring-1 ring-rose-200">
                        <div className="flex items-center gap-2 text-sm text-rose-900">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 flex-1">
                                {L('দোকান চেয়েছে, গুদামে নেই —', 'Shops asked, not in godown —')} <b>{L(`${digits(wanted.length)}টা`, digits(wanted.length))}</b> {L('ওষুধ', 'medicines')}
                            </span>
                            <button type="button" onClick={() => setLines((x) => [...x, ...wanted.map((w) => newLine(w.m, w.boxes))])} className="min-h-9 shrink-0 rounded-full bg-white px-3 text-xs font-semibold text-rose-900 ring-1 ring-rose-300 hover:bg-rose-100">
                                {L('সব বসান', 'Add all')}
                            </button>
                        </div>
                        <ul className="mt-2 space-y-1.5">
                            {wanted.map((w) => (
                                <li key={w.m.id}>
                                    <button type="button" onClick={() => add(w.m, w.boxes)} className="flex min-h-10 w-full items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-left text-xs ring-1 ring-rose-200 hover:bg-rose-100">
                                        <Plus className="h-3.5 w-3.5 shrink-0 text-rose-700" />
                                        <span className="min-w-0 flex-1">
                                            <b className="text-sm">{w.m.brand}</b> · {L('লাগবে', 'need')} {fmtQty(w.boxes, w.m.pack[0].unit)}
                                            <span className="block truncate text-muted">{w.shops.join(' · ')}</span>
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {/* what is running low from this company — usually what the depot just sent */}
                {low.length > 0 && (
                    <div className="rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
                        <div className="flex items-center gap-2 text-sm text-amber-900">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 flex-1">
                                {L(`${company}-এর`, `${company}:`)} <b>{L(`${digits(low.length)}টা`, digits(low.length))}</b> {L('ওষুধ কম আছে', 'medicines low')}
                            </span>
                            <button type="button" onClick={() => setLines((x) => [...x, ...low.map((c) => newLine(c.m, suggestQty(sup_stock, c.m)))])} className="min-h-9 shrink-0 rounded-full bg-white px-3 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100">
                                {L('সব বসান', 'Add all')}
                            </button>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {low.slice(0, 8).map((c) => (
                                <button key={c.id} type="button" onClick={() => add(c.m, suggestQty(sup_stock, c.m))} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 text-xs ring-1 ring-amber-200 hover:bg-amber-100">
                                    <Plus className="h-3 w-3" /> {c.m.brand} <span className="text-muted">· {L('আছে', 'have')} {supStockOf(sup_stock, c.m.id) ? fmtQty(supStockOf(sup_stock, c.m.id), c.m.pack) : L('নেই', 'none')}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* search → tap = one line (instead of a long dropdown on every line) */}
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key !== 'Enter') return;
                            e.preventDefault();
                            const m = found.find((x) => !has(x.id));
                            if (m) (add(m), setQ(''));
                        }}
                        placeholder={L(`${company}-এর ওষুধ খুঁজুন ⏎`, `Search ${company} medicines ⏎`)}
                        className="pl-9 pr-10"
                        aria-label={L('ওষুধ খুঁজুন', 'Search medicine')}
                    />
                    {q && (
                        <button type="button" onClick={() => setQ('')} aria-label={L('মুছুন', 'Clear')} className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-400 hover:bg-slate-100">
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>
                {q.trim() && (
                    <ul className="space-y-1">
                        {found.map((m) => (
                            <li key={m.id}>
                                <button type="button" disabled={has(m.id)} onClick={() => (add(m), setQ(''))} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-line bg-white px-3 text-left text-sm hover:border-brand-400 disabled:opacity-50">
                                    <span className="min-w-0 flex-1 font-medium">{m.brand}</span>
                                    <span className="text-xs text-muted">{L('আছে', 'have')} {supStockOf(sup_stock, m.id) ? fmtQty(supStockOf(sup_stock, m.id), m.pack) : L('নেই', 'none')}</span>
                                    {has(m.id) ? <Badge tone="green">{L('যোগ হয়েছে', 'Added')}</Badge> : <Plus className="h-4 w-4 text-brand-700" />}
                                </button>
                            </li>
                        ))}
                        {!found.length && <li className="rounded-xl bg-slate-50 p-3 text-sm text-muted">“{q.trim()}” {L(`${company}-এর ক্যাটালগে নেই — আগে ক্যাটালগে যোগ করুন।`, `is not in the ${company} catalog — add it to the catalog first.`)}</li>}
                    </ul>
                )}
                {!lines.length && !q.trim() && <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">{L('চালানের প্রথম ওষুধের নাম লিখুন, বা উপরে "কম আছে" থেকে চাপুন।', 'Type the first medicine on the challan, or tap from "Low" above.')}</p>}

                {/* the lines — one card each, the challan's columns in the same order */}
                <ul className="space-y-2">
                    {rows.map((r) => (
                        <Line key={r.medicineId} r={r} tried={tried} onChange={(p) => set(r.medicineId, p)} onDrop={() => drop(r.medicineId)} />
                    ))}
                </ul>

                {rows.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-line p-3">
                        <div className="flex items-baseline justify-between">
                            <span className="text-sm text-muted">
                                {L(`${fmtNum(rows.length)}টা ওষুধ`, `${fmtNum(rows.length)} medicines`)}{freeCount ? L(` · ${digits(freeCount)}টায় ফ্রি`, ` · free on ${digits(freeCount)}`) : ''}
                            </span>
                            <b className="text-xl tabular-nums">{taka(total)}</b>
                        </div>
                        <Field label={L('কোম্পানিকে এখন কত দিলেন', 'Paid to company now')} hint={L(`বাকি ${taka(Math.max(0, total - payNum))} → "কোম্পানির হিসাব"-এ পাওনা হিসেবে উঠবে`, `Rest ${taka(Math.max(0, total - payNum))} → goes to "Company accounts" as owed`)}>
                            <div className="mb-2 flex flex-wrap gap-1.5">
                                {[
                                    [L('পুরো', 'Full'), total],
                                    [L('অর্ধেক', 'Half'), Math.round(total / 2)],
                                    [L('এখন না', 'Not now'), 0],
                                ].map(([l, v]) => (
                                    <button key={l} type="button" onClick={() => setPaid(v ? String(v) : '')} className={cx('min-h-10 rounded-full px-3 text-xs ring-1', (parseFloat(paid) || 0) === v ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                                        {l}
                                        {v ? ` · ${taka(v)}` : ''}
                                    </button>
                                ))}
                            </div>
                            <Input inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value.replace(/[^\d.]/g, ''))} placeholder="০" />
                        </Field>
                        {payNum > 0 && (
                            <Segmented
                                value={method}
                                onChange={setMethod}
                                options={[
                                    { value: 'Bank', label: L('ব্যাংক / DD', 'Bank / DD') },
                                    { value: 'Cash', label: L('নগদ', 'Cash') },
                                    { value: 'bKash', label: 'bKash' },
                                ]}
                            />
                        )}
                    </div>
                )}
            </div>
        </FormDrawer>
    );
}

/** One challan line: কত · ফ্রি · দাম · ব্যাচ · মেয়াদ. Red edge + the missing names after a save try. */
function Line({ r, tried, onChange, onDrop }) {
    const { L } = useStore();
    const m = r.m;
    const u = unitName(m.pack[0].unit);
    const red = tried && r.missing.length > 0;
    const short = r.days != null && r.days >= 0 && r.days < SHORT_DAYS;
    const box = (miss) => cx(tried && r.missing.includes(miss) && 'border-rose-400');
    return (
        <li className={cx('rounded-xl border p-3', red ? 'border-rose-300 bg-rose-50/40' : 'border-line bg-white')}>
            <div className="flex items-center gap-2">
                <PackagePlus className="h-4 w-4 shrink-0 text-brand-700" />
                <b className="min-w-0 flex-1 truncate">{m.brand}</b>
                {r.amount > 0 && <span className="tabular-nums">{taka(Math.round(r.amount))}</span>}
                <button type="button" onClick={onDrop} aria-label={L('লাইন বাদ দিন', 'Remove line')} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600">
                    <X className="h-4 w-4" />
                </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <MiniStepper value={r.qty} onChange={(v) => (v <= 0 ? onDrop() : onChange({ qty: v }))} />
                <span className="text-sm text-muted">{u}</span>
                {r.showFree || r.free ? (
                    <span className="inline-flex items-center gap-1 text-sm text-violet-800">
                        <Gift className="h-4 w-4" /> {L('ফ্রি', 'Free')}
                        <input inputMode="numeric" value={r.free || ''} onChange={(e) => onChange({ free: Math.max(0, parseInt(e.target.value.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, '') || '0', 10)) })} className="h-10 w-16 rounded-xl border border-line bg-white text-center text-[15px] outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" aria-label={L('ফ্রি কত', 'Free qty')} placeholder="০" />
                        {u}
                    </span>
                ) : (
                    <button type="button" onClick={() => onChange({ showFree: true })} className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-xs text-violet-800 ring-1 ring-violet-200 hover:bg-violet-50">
                        <Gift className="h-3.5 w-3.5" /> {L('ফ্রি আছে?', 'Any free?')}
                    </button>
                )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Field label={L(`দাম / ${u}`, `Price / ${u}`)} hint={r.fromLast && parseFloat(r.rate) > 0 ? L('গতবারের দাম', 'Last time\'s price') : null}>
                    <Input inputMode="decimal" value={r.rate} onChange={(e) => onChange({ rate: e.target.value.replace(/[^\d.]/g, ''), fromLast: false })} placeholder="৳" className={box('দাম')} />
                </Field>
                <Field label={L('ব্যাচ', 'Batch')}>
                    <Input value={r.batch} onChange={(e) => onChange({ batch: e.target.value.toUpperCase() })} placeholder="NP2701" className={box('ব্যাচ')} />
                </Field>
                <Field label={L('মেয়াদ', 'Expiry')}>
                    <MonthYearPick
                        value={r.expText}
                        onChange={(v) => onChange({ expText: expMask(v) })}
                        aria-label={L(`${m.brand}-এর মেয়াদ`, `${m.brand} expiry`)}
                        inputClassName={cx('h-11 w-full rounded-xl border border-line bg-white px-3 text-center text-[15px] tracking-widest outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100', short && 'border-amber-400', tried && (r.missing.includes('মেয়াদ') || r.missing.includes('মেয়াদ পার')) && 'border-rose-400')}
                    />
                </Field>
            </div>
            {r.free > 0 && r.qty > 0 && parseFloat(r.rate) > 0 && (
                <p className="mt-1.5 text-xs text-violet-800">
                    {L('গুদামে উঠবে', 'Into godown')} {fmtQty(r.qty + r.free, m.pack[0].unit)} · {L('আসল খরচ', 'true cost')} {taka(r2((r.qty * parseFloat(r.rate)) / (r.qty + r.free)))}/{u}
                </p>
            )}
            {short && <p className="mt-1.5 text-xs font-medium text-amber-800">{L(`মেয়াদ মাত্র ${digits(Math.round(r.days / 30))} মাস — দোকান নিতে চাইবে না; ডিপোকে এখনই বলুন বা কম দামে আগে বিক্রি করুন।`, `Only ${digits(Math.round(r.days / 30))} months to expiry — shops won't want it; tell the depot now or sell first at a lower price.`)}</p>}
            {red && <p className="mt-1.5 text-xs font-medium text-rose-700">{L('বাকি', 'Missing')}: {r.missing.map((x) => L(x, MISS_EN[x])).join(', ')}</p>}
        </li>
    );
}

/** A "কম আছে" medicine: enough to reach ~2× the low mark (10 boxes) — only a starting number, the −/+ is right there. */
function suggestQty(stock, m) {
    const per = m.pack[0].base;
    const have = Math.floor(supStockOf(stock, m.id) / per);
    return Math.max(1, 10 - have);
}
