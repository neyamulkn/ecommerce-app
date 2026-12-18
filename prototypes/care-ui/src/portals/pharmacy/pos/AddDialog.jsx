// "কার্টে যোগ করুন" box — one dialog for adding a medicine and for editing a cart line.
// Easy mode opens it on every tap / Enter; fast mode only when something needs a look (controlled, more than stock,
// nearest batch expiring ≤ 30 days, a look-alike name). Rx and low stock never open it in fast mode (Rx is asked once at
// payment; low stock is a "কম আছে" tag on the cart line). Phone = full-screen sheet, desktop = centred Modal (src/ui/overlays).
// Keys: type the qty straight away (field is focused), Enter = add, Alt+1/2/3 = unit, +/− = qty, Esc = close.

import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Layers, AlertTriangle, FileText, ShieldAlert, CalendarClock, Boxes, PackageSearch, WifiOff, ClipboardList, Trash2 } from 'lucide-react';
import { pickListOf } from '../../../lib/pickLists';
import { useStore } from '../../../mock/store';
import { Badge, Button, CheckRow, Modal } from '../../../ui/kit';
import { MedImage } from '../../../ui/MedPack';
import { CounterFacts } from './TableParts';
import { taka, unitBase, baseUnit, fmtDate as shortDate, daysUntil, cx } from '../../../lib/format';
import { bnNum, humanStock, sellUnits, unitName, confirmLookAlike } from './logic';

const QUICK = [1, 2, 3, 5, 10];
const ICON = { rx: FileText, controlled: ShieldAlert, over: AlertTriangle, low: Boxes, expiry: CalendarClock };
const TONE = {
    violet: 'bg-violet-50 text-violet-800 ring-violet-200',
    red: 'bg-rose-50 text-rose-700 ring-rose-200',
    amber: 'bg-amber-50 text-amber-900 ring-amber-200',
};

/**
 * data: { med, unit, qty, mode: 'add'|'edit', reasons: [{key,tone,bn,en}], batch? }
 * avail: sellable base units for this line (edit: without the line itself).
 */
export function AddDialog({ data, avail, canBatch, offline, showImage = true, onConfirm, onCancel, onRemove, onOos, onRequest, onSwap, returnFocus }) {
    const { L } = useStore();
    return (
        // Modal (UI_PATTERNS): must be finished first; phone = full-screen sheet.
        <Modal open={!!data} onClose={onCancel} title={data?.mode === 'edit' ? L('লাইন বদলান', 'Edit line') : L('কার্টে যোগ করুন', 'Add to cart')} returnFocus={returnFocus}>
            {data && <Body key={`${data.med.id}-${data.mode}-${data.key || ''}`} data={data} avail={avail} canBatch={canBatch} offline={offline} showImage={showImage} onConfirm={onConfirm} onCancel={onCancel} onRemove={onRemove} onOos={onOos} onRequest={onRequest} onSwap={onSwap} />}
        </Modal>
    );
}

function Body({ data, avail, canBatch, offline, showImage, onConfirm, onCancel, onRemove, onOos, onRequest, onSwap }) {
    const st = useStore();
    const { L, lang, batches } = st;
    const { med, mode } = data;
    const units = sellUnits(med);
    const [unit, setUnit] = useState(units.includes(data.unit) ? data.unit : units[0]);
    const [qty, setQty] = useState(Math.max(1, data.qty || 1));
    const [batch, setBatch] = useState(data.batch || null);
    const [force, setForce] = useState(false);
    const [alikeOk, setAlikeOk] = useState(false); // look-alike: "এটাই" tapped
    const qtyRef = useRef(null);

    const pool = useMemo(
        () => batches.filter((b) => b.medicineId === med.id && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold).sort((a, b) => a.expiry.localeCompare(b.expiry)),
        [batches, med.id],
    );
    const fefo = pool[0];
    const chosen = pool.find((b) => b.batch === batch) || fefo;
    const base = unitBase(med, unit);
    const want = qty * base;
    const out = avail <= 0;
    const over = want > avail;
    const fitQty = Math.floor(Math.max(0, avail) / base);
    const mrpNow = chosen?.mrp ?? med.mrp; // the batch going out — old stock at its old printed price
    const unitPrice = base * mrpNow;
    const bu = baseUnit(med);

    useEffect(() => {
        const t = setTimeout(() => {
            qtyRef.current?.focus();
            qtyRef.current?.select();
        }, 60);
        return () => clearTimeout(t);
    }, []);

    const confirm = () => {
        if (qty <= 0) return;
        if (out && !force) return;
        onConfirm({ unit, qty, batch: batch && batch !== fefo?.batch ? batch : null, force });
    };
    const pickUnit = (u) => {
        if (u === unit) return;
        setUnit(u);
        setQty(1); // chat rule: changing unit resets qty to 1
        setTimeout(() => qtyRef.current?.select(), 0);
    };

    const onKey = (e) => {
        if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'TEXTAREA') {
            e.preventDefault();
            confirm();
        } else if (e.altKey && /^[1-9]$/.test(e.key)) {
            e.preventDefault();
            const u = units[Number(e.key) - 1];
            if (u) pickUnit(u);
        }
    };

    return (
        <div className="space-y-3.5" onKeyDown={onKey}>
            <div className="flex items-start gap-3">
                {showImage && <MedImage med={med} size={56} />}
                <div className="min-w-0 flex-1">
                    <div className="text-lg font-bold leading-tight">{med.brand}</div>
                    <div className="text-xs text-muted">
                        {[med.company, med.generic, med.strength].filter((x) => x && x !== '—').join(' · ')}
                    </div>
                </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
                <Badge tone={out ? 'red' : avail <= med.reorder ? 'amber' : 'green'}>
                    <Boxes className="h-3 w-3" /> {out ? L('স্টকে নেই', 'Out of stock') : humanStock(avail, med.pack, lang)}
                </Badge>
                {/* rack = green 📍, same as card / cart (owner 2026-11-21) */}
                <Badge tone="brand">
                    <MapPin className="h-3 w-3" /> {L('তাক', 'Rack')} {med.rack}
                </Badge>
                {chosen && (
                    <Badge tone={daysUntil(chosen.expiry) <= 90 ? 'amber' : 'blue'}>
                        <Layers className="h-3 w-3" /> {chosen === fefo ? L('আগে মেয়াদ · ', 'FEFO ') : ''}
                        {chosen.batch} · {L('মেয়াদ', 'exp')} {shortDate(chosen.expiry)}
                    </Badge>
                )}
            </div>
            {/* what it is for · who must not take it · same medicine in stock from another company (master facts) */}
            <CounterFacts big med={med} medicines={st.medicines || []} stockOf={st.stockOf} />

            {data.reasons?.length > 0 && (
                <ul className="space-y-1.5">
                    {data.reasons.map((r) => {
                        const Icon = ICON[r.key] || AlertTriangle;
                        // look-alike name: both medicines as big choices — this one stays, the other re-opens the box for it
                        if (r.key === 'lookalike')
                            return alikeOk ? null : (
                                <li key={r.key} className={cx('space-y-2 rounded-xl px-3 py-2.5 text-sm ring-2', TONE.red)}>
                                    <div className="flex items-start gap-2 font-semibold">
                                        <Icon className="mt-0.5 h-4 w-4 shrink-0" /> {L(r.bn, r.en)}
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" onClick={() => (setAlikeOk(true), confirmLookAlike(med.id))} className="min-h-14 rounded-xl bg-white px-2 text-left ring-2 ring-brand-500">
                                            <span className="block font-bold text-ink">{med.brand}</span>
                                            <span className="block text-[11px] text-muted">{med.strength} · {L('এটাই', 'This one')} ✓</span>
                                        </button>
                                        {(r.others || []).map((id) => st.medicineById(id)).filter(Boolean).map((o) => (
                                            <button key={o.id} type="button" onClick={() => onSwap?.(o)} className="min-h-14 rounded-xl bg-white px-2 text-left ring-1 ring-line hover:bg-slate-50">
                                                <span className="block font-bold text-ink">{o.brand}</span>
                                                <span className="block text-[11px] text-muted">{o.strength} · {L('এটা দিন', 'Give this')}</span>
                                            </button>
                                        ))}
                                    </div>
                                </li>
                            );
                        return (
                            <li key={r.key} className={cx('flex items-start gap-2 rounded-xl px-3 py-2 text-sm ring-1', TONE[r.tone] || TONE.amber)}>
                                <Icon className="mt-0.5 h-4 w-4 shrink-0" /> {L(r.bn, r.en)}
                            </li>
                        );
                    })}
                </ul>
            )}

            {out && (
                <div className="space-y-2 rounded-2xl bg-slate-50 p-3 text-sm">
                    {offline ? (
                        <p className="flex items-start gap-2 text-amber-900">
                            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
                            {L('এই ডিভাইসের হিসাবে স্টক নেই। নেট নেই, তাই কাছের ফার্মেসি খোঁজা যাবে না — "চাওয়া ওষুধ" হিসেবে রাখুন, নেট এলে যাবে।', 'No stock on this device. No internet — keep a request, it goes out when online.')}
                        </p>
                    ) : (
                        <p className="text-muted">{L('স্টকে নেই — কাছের ফার্মেসিতে খুঁজুন বা শর্ট লিস্টে রাখুন', 'Out of stock — nearby or request')}</p>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                        {offline ? (
                            <Button variant="outline" className="h-11" onClick={() => onRequest?.(med, unit, qty)}>
                                <ClipboardList className="h-4 w-4" /> {L('শর্ট লিস্টে রাখুন', 'Keep request')}
                            </Button>
                        ) : (
                            <Button variant="amber" className="h-11" onClick={() => onOos?.(med, unit, qty)}>
                                <PackageSearch className="h-4 w-4" /> {L('কাছে খুঁজুন', 'Find nearby')}
                            </Button>
                        )}
                    </div>
                </div>
            )}

            <div>
                <div className="mb-1.5 text-xs font-medium text-muted">{L('ইউনিট', 'Unit')}</div>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={L('ইউনিট', 'Unit')}>
                    {units.map((u, i) => (
                        <button
                            key={u}
                            type="button"
                            role="radio"
                            aria-checked={unit === u}
                            title={`Alt+${i + 1}`}
                            onClick={() => pickUnit(u)}
                            className={cx('flex min-h-10 flex-col items-center justify-center rounded-lg px-1 py-1 ring-1 transition', unit === u ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50')}
                        >
                            <span className={cx('text-xs font-bold', lang === 'en' && 'uppercase tracking-wide')}>{lang === 'en' ? (u === 'Tablet' ? 'Tab' : u === 'Capsule' ? 'Cap' : u) : unitName(u, lang)}</span>
                            <span className={cx('text-[11px] tabular-nums', unit === u ? 'text-white/85' : 'text-muted')}>{taka(unitBase(med, u) * mrpNow)}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <div className="flex w-36 shrink-0 items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                    <button type="button" aria-label={L('কমান', 'Decrease')} className="h-10 w-10 shrink-0 text-xl text-slate-600 active:bg-slate-100" onClick={() => setQty((q) => Math.max(1, q - 1))}>
                        −
                    </button>
                    <input
                        ref={qtyRef}
                        inputMode="numeric"
                        aria-label={L('পরিমাণ', 'Quantity')}
                        className="h-10 min-w-0 flex-1 bg-transparent text-center text-lg font-bold tabular-nums outline-none no-ring"
                        value={qty || ''}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setQty(parseInt(e.target.value.replace(/\D/g, '') || '0', 10))}
                        onKeyDown={(e) => {
                            if (e.key === '+' || e.key === 'ArrowUp') {
                                e.preventDefault();
                                setQty((q) => q + 1);
                            } else if (e.key === '-' || e.key === 'ArrowDown') {
                                e.preventDefault();
                                setQty((q) => Math.max(1, q - 1));
                            }
                        }}
                    />
                    <button type="button" aria-label={L('বাড়ান', 'Increase')} className="h-10 w-10 shrink-0 text-xl text-slate-600 active:bg-slate-100" onClick={() => setQty((q) => q + 1)}>
                        +
                    </button>
                </div>
            {/* Counter reality: "দুই পাতা দিন" → tap ২ → it's in the cart (one tap, no extra "যোগ করুন").
                Only when the stock covers it; otherwise the chip just sets the number so the shortage note shows first. */}
            <div className="grid min-w-[12rem] flex-1 grid-cols-5 gap-1">
                {pickListOf(st, 'pos.quickQty').map((n) => {
                    const direct = mode !== 'edit' && !out && n * base <= avail;
                    return (
                        <button
                            key={n}
                            type="button"
                            onClick={() => (direct ? onConfirm({ unit, qty: n, batch: batch && batch !== fefo?.batch ? batch : null, force: false }) : setQty(n))}
                            className={cx('h-10 rounded-lg text-sm font-semibold ring-1', qty === n ? 'bg-brand-50 text-brand-800 ring-brand-200' : 'ring-line hover:bg-slate-50')}
                        >
                            {bnNum(n, lang)}
                        </button>
                    );
                })}
            </div>
            </div>
            {mode !== 'edit' && !out && <p className="-mt-2 text-center text-[11px] text-muted">{L('সংখ্যায় চাপ দিলেই কার্টে যোগ হবে', 'Tap a number to add it straight to the cart')}</p>}

            <div className="flex items-end justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-2.5">
                <div className="text-sm text-muted tabular-nums">
                    = {bnNum(want, lang)} {unitName(bu, lang)}
                    <div className="text-[11px]">
                        {bnNum(qty, lang)} × {taka(unitPrice)}
                    </div>
                </div>
                <div className="text-right">
                    <div className="text-[11px] text-muted">{L('লাইন মোট (গায়ের দামে)', 'Line total (MRP)')}</div>
                    <div className="text-xl font-bold tabular-nums">{taka(want * mrpNow)}</div>
                </div>
            </div>

            {over && !out && (
                <div className="space-y-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                    <p>
                        {L(`স্টকে আছে মাত্র ${humanStock(avail, med.pack, lang)} — ${bnNum(fitQty, lang)} ${unitName(unit, lang)} যোগ হবে`, `Only ${fitQty} ${unit} in stock`)}
                    </p>
                    {!offline && onOos && (
                        <button type="button" className="min-h-11 font-semibold underline" onClick={() => onOos(med, unit, Math.max(1, qty - fitQty))}>
                            {L(`বাকি ${bnNum(Math.max(1, qty - fitQty), lang)} ${unitName(unit, lang)} শর্ট লিস্টে রাখুন — এলে জানাব →`, `Note the rest (${Math.max(1, qty - fitQty)} ${unit}) — we tell when it comes →`)}
                        </button>
                    )}
                </div>
            )}
            {offline && (over || out) && (
                <CheckRow className="rounded-2xl bg-white px-3 ring-1 ring-line" checked={force} onChange={(on) => setForce(on)} label={L('তাকে আছে — তবু পুরোটা বিক্রি করুন (নেট এলে মালিককে "স্টক মেলান" জানাবে)', 'On the shelf — sell anyway (owner gets a stock-check alert after sync)')} />
            )}

            {canBatch && pool.length > 1 && (
                <div>
                    <div className="mb-1.5 text-xs font-medium text-muted">{L('ব্যাচ (না বদলালে যেটার মেয়াদ আগে শেষ)', 'Batch (permission — FEFO by default)')}</div>
                    <div className="flex flex-wrap gap-1.5">
                        {pool.map((b) => (
                            <button
                                key={b.id}
                                type="button"
                                onClick={() => setBatch(b.batch === fefo.batch ? null : b.batch)}
                                className={cx('min-h-11 rounded-xl px-3 text-xs font-medium ring-1', (batch || fefo.batch) === b.batch ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}
                            >
                                {b.batch} · {L('মেয়াদ', 'exp')} {shortDate(b.expiry)} · {humanStock(b.qty, med.pack, lang, 1)}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* sticks to the bottom of the scrolling body (same look as a Modal footer): with 2–3 warnings the box is taller
                than a 768px laptop / phone, and the add button must never need a scroll (2026-11-26) */}
            <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex gap-2 border-t border-line bg-white px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
                {mode === 'edit' ? (
                    <Button variant="ghost" className="h-11 shrink-0 text-rose-600" onClick={onRemove} aria-label={L('বাদ দিন', 'Remove')}>
                        <Trash2 className="h-5 w-5" /> <span className="sr-only sm:not-sr-only">{L('বাদ দিন', 'Remove')}</span>
                    </Button>
                ) : (
                    <Button variant="outline" className="h-11 flex-1" onClick={onCancel}>
                        {L('বাতিল', 'Cancel')}
                    </Button>
                )}
                <Button data-tour="pos-add-confirm" className="h-11 flex-[2] text-[15px] font-semibold" disabled={qty <= 0 || (out && !force)} onClick={confirm}>
                    {mode === 'edit' ? L('আপডেট করুন', 'Update') : L('কার্টে যোগ করুন', 'Add to cart')} <kbd className="ml-1 rounded bg-white/20 px-1.5 text-xs font-normal">⏎</kbd>
                </Button>
            </div>
        </div>
    );
}
