// One cart line: name + generic, unit chips (changing unit resets qty to 1), qty −/+ (number, not a dropdown),
// line total; discount / batch / rack in a row expander. Phones: bigger targets and swipe-left to delete.
// Owner 2026-11-22: the 4-row line stays (name · rack/generic · unit + qty · stock left + delete), only smaller text and buttons.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Trash2, Percent, MapPin, Replace, AlertTriangle, FileText, Star, Check } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, FormPopover, Popover } from '../../../ui/kit';
import { taka, unitBase, fmtDate as shortDate, fmtQty, unitName, daysUntil, cx } from '../../../lib/format';
import { bnNum, prefUnit, sellUnits } from './logic';

/**
 * onEdit(anchorEl) opens the line discount Popover at that element ("% ছাড় / দাম" button or the "−৫%" chip).
 * canBatch + onBatch(batchNo | null) → the FEFO chip opens a batch Popover. returnFocus → where focus goes after popovers.
 */
// lines already shown once this session — re-opening the cart (phone sheet) must not flash every line again
const seenLines = new Set();

export function CartLine({ line, available, plan, active, open, onToggle, onSelect, onOpen, onQty, onUnit, onRemove, onEdit, onShort, onPrefUnit, onDone, onType, qtyRef, big, rxQty, offline, canBatch, onBatch, returnFocus = true }) {
    const { L, medicineById, lang, batches } = useStore();
    const med = line.med;
    const base = unitBase(med, line.unit);
    const inUnit = Math.floor(Math.max(0, available) / base);
    const near = plan?.[0] && plan[0].days < 90;
    const sub = line.subFor ? medicineById(line.subFor) : null;
    const unitPrice = line.price ?? base * (line.mrp ?? med.mrp);
    const pool = useMemo(
        () => (canBatch ? batches.filter((b) => b.medicineId === med.id && b.qty > 0 && daysUntil(b.expiry) >= 0 && !b.hold).sort((a, b) => a.expiry.localeCompare(b.expiry)) : []),
        [batches, med.id, canBatch],
    );
    const discChip = line.price != null ? L('দাম বদল', 'Price') : line.discPct > 0 ? `−${bnNum(line.discPct, lang)}%` : null;
    const [dx, setDx] = useState(0);
    const touch = useRef(null);

    const step = (d) => onQty(Math.max(0, line.qty + d));
    // rack tag glows ONCE when this medicine is newly added or its qty goes up (feedback: "fetch it from here");
    // never loops, never on a plain re-render (owner 2026-11-21; motion rules: feedback only)
    const lineKey = line.key ?? `${line.medicineId}|${line.unit}`;
    const [flash, setFlash] = useState(() => !seenLines.has(lineKey));
    const prevQty = useRef(line.qty);
    useEffect(() => {
        seenLines.add(lineKey);
    }, [lineKey]);
    useEffect(() => {
        if (line.qty > prevQty.current) setFlash((f) => (f === true ? 1 : f + 1 || true));
        prevQty.current = line.qty;
    }, [line.qty]);
    const btn = big ? 'h-10 w-9 text-lg' : 'h-7 w-7 text-sm';
    const units = sellUnits(med);
    const unitLabel = (u) => (lang === 'en' ? (u === 'Tablet' ? 'Tab' : u === 'Capsule' ? 'Cap' : u) : unitName(u, lang));

    return (
        // anim-added: a line flashes softly once when it first appears (keys are stable, so only new lines animate).
        <div data-cart-line={line.key} className="anim-added relative overflow-hidden rounded-2xl">
            {big && dx < 0 && (
                <div className="absolute inset-0 flex items-center justify-end rounded-2xl bg-rose-600 pr-5 text-sm font-semibold text-white">
                    <Trash2 className="mr-1 h-4 w-4" /> {L('মুছুন', 'Delete')}
                </div>
            )}
            <div
                onClick={onSelect}
                // (portal popovers bubble React events through here — only swipes that start on the line itself count)
                onTouchStart={big ? (e) => (touch.current = e.currentTarget.contains(e.target) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null) : undefined}
                onTouchMove={
                    big
                        ? (e) => {
                              if (!touch.current) return;
                              const mx = e.touches[0].clientX - touch.current.x;
                              const my = e.touches[0].clientY - touch.current.y;
                              if (Math.abs(mx) > Math.abs(my)) setDx(Math.min(0, mx));
                          }
                        : undefined
                }
                onTouchEnd={
                    big
                        ? () => {
                              if (dx < -96) onRemove();
                              setDx(0);
                              touch.current = null;
                          }
                        : undefined
                }
                style={dx ? { transform: `translateX(${dx}px)` } : undefined}
                className={cx(
                    'relative rounded-2xl border bg-white transition-[border-color,box-shadow]',
                    big ? 'px-3 py-2' : 'px-2.5 py-1.5',
                    active ? 'border-brand-500 ring-2 ring-brand-100' : 'border-line',
                )}
            >
                {/* tap name / price → "লাইন বদলান" box (unit, qty, batch with permission) */}
                <div
                    role={onOpen ? 'button' : undefined}
                    tabIndex={onOpen ? 0 : undefined}
                    aria-label={onOpen ? L(`${med.brand} — লাইন বদলান`, `${med.brand} — edit line`) : undefined}
                    onClick={onOpen ? (e) => (e.stopPropagation(), onOpen()) : undefined}
                    onKeyDown={onOpen ? (e) => e.key === 'Enter' && (e.preventDefault(), e.stopPropagation(), onOpen()) : undefined}
                    className={cx('flex items-start gap-2', onOpen && 'cursor-pointer')}
                >
                    <div className="min-w-0 flex-1">
                        {/* name up to 2 lines, badges wrap after it — the strength is never cut ("Savlon Liquid 100 ml" on a
                            320px phone, owner rule 2026-11-21) */}
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 [&>span:not(:first-child)]:shrink-0 [&>span:not(:first-child)]:whitespace-nowrap">
                            <span className={cx('line-clamp-2 min-w-0 break-words font-semibold leading-tight', big ? 'text-[15px]' : 'text-sm')} title={med.brand}>{med.brand}</span>
                            {med.controlled ? <Badge tone="red">{L('নিয়ন্ত্রিত', 'Controlled')}</Badge> : med.rx ? <Badge tone="violet">{L('প্রেসক্রিপশন', 'Rx')}</Badge> : null}
                            {/* fast mode doesn't stop for low stock — this tag says it instead (stock before this line ≤ reorder level) */}
                            {available + line.baseQty <= med.reorder && <Badge tone="amber">{L('কম আছে', 'Low')}</Badge>}
                            {near && <Badge tone="amber">{L('আগে বিক্রি করুন', 'Sell first')}</Badge>}
                            {line.batch && <Badge tone="blue">{line.batch}</Badge>}
                        </div>
                        {/* wraps: a long shop-named rack ("কাউন্টারের নিচের ড্রয়ার ৩") is shown in full — the generic drops below it */}
                        <div className={cx('flex min-w-0 flex-wrap items-center gap-x-1.5 text-muted', big ? 'text-xs' : 'text-xs')}>
                            {/* rack right under the name in bold brand text — info, not a button (no box, owner 2026-11-21: a grey box looked
                                like one more control next to the unit buttons) */}
                            {med.rack && (
                                <span
                                    key={String(flash)}
                                    title={`${L('তাক', 'Rack')}: ${med.rack}`}
                                    className={cx('-mx-1 inline-flex min-h-4 max-w-full items-center gap-0.5 rounded-md px-1 leading-tight text-brand-700', flash && 'rack-flash')}
                                >
                                    <MapPin className="h-3 w-3 shrink-0" aria-hidden /> <span className="sr-only">{L('তাক', 'Rack')}</span>
                                    <span className="break-words">{med.rack}</span>
                                </span>
                            )}
                            {/* colour alone marks the rack (not bold); a dot keeps it apart from the generic (owner 2026-11-21) */}
                            {med.rack && <span aria-hidden className="-mx-0.5 shrink-0">·</span>}
                            <span className="min-w-[6rem] flex-1 truncate">
                            {med.generic} · {med.strength}
                            {sub && <span className="text-emerald-700"> · {L(`${sub.brand}-এর বদলে`, `instead of ${sub.brand}`)}</span>}
                            </span>
                        </div>
                    </div>
                    <div className="shrink-0 text-right">
                        <div className={cx('font-bold tabular-nums', big ? 'text-base' : 'text-[15px]')}>{taka(line.net)}</div>
                        <div className="flex items-center justify-end gap-1 text-xs tabular-nums text-muted">
                            {discChip && (
                                <button
                                    type="button"
                                    onClick={(e) => (e.stopPropagation(), onEdit?.(e.currentTarget))}
                                    onKeyDown={(e) => e.stopPropagation()}
                                    className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                                    aria-label={L(`লাইন ছাড় ${discChip} — বদলান`, `Line discount ${discChip} — change`)}
                                    aria-haspopup="dialog"
                                >
                                    {discChip}
                                </button>
                            )}
                            <span>
                                {bnNum(line.qty, lang)} × {taka(unitPrice)}
                                {line.cartDisc + line.itemDisc > 0.009 && <span className="text-emerald-700"> −{taka(line.cartDisc + line.itemDisc)}</span>}
                            </span>
                        </div>
                    </div>
                </div>

                <div className={cx('@container flex flex-nowrap items-center gap-1.5', big ? 'mt-1.5' : 'mt-1')}>
                    {/* dropdown: always for 4+ units; for 2–3 units only when the row is too narrow for the buttons */}
                    <select
                        value={line.unit}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => onUnit(e.target.value)}
                        aria-label={L('ইউনিট', 'Unit')}
                        className={cx('min-w-0 shrink rounded-lg border border-line bg-white pl-2 pr-6 font-semibold', big ? 'h-9 text-xs' : 'h-7 text-xs', units.length <= 3 && (big ? '@[292px]:hidden' : '@[248px]:hidden'))}
                    >
                        {units.map((u) => (
                            <option key={u} value={u}>
                                {unitLabel(u)}
                            </option>
                        ))}
                    </select>
                    {/* light unit buttons: no grey tray; each has a thin outline so it reads as a button (owner 2026-11-21), the chosen
                        one green-outlined on a light green fill; one tap as before */}
                    {units.length <= 3 && (
                        <div className={cx('hidden shrink-0 gap-1', big ? '@[292px]:inline-flex' : '@[248px]:inline-flex')} role="radiogroup" aria-label={L('ইউনিট', 'Unit')}>
                            {units.map((u, i) => (
                                <button
                                    key={u}
                                    role="radio"
                                    aria-checked={line.unit === u}
                                    title={`Alt+${i + 1}`}
                                    onClick={(e) => (e.stopPropagation(), line.unit !== u && onUnit(u))}
                                    className={cx(
                                        'shrink-0 whitespace-nowrap rounded-md font-bold transition',
                                        lang === 'en' && 'uppercase tracking-wide',
                                        big ? 'h-9 px-2 text-xs' : 'h-6 px-1.5 text-xs',
                                        line.unit === u ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-500' : 'bg-white text-slate-600 ring-1 ring-line hover:bg-slate-50 hover:text-ink',
                                    )}
                                >
                                    {unitLabel(u)}
                                </button>
                            ))}
                        </div>
                    )}
                    <span className="flex-1" />
                    <div className={cx('flex shrink-0 items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100')} onClick={(e) => e.stopPropagation()}>
                        <button type="button" aria-label={L('কমান', 'Decrease')} className={cx(btn, 'text-slate-600 active:bg-slate-100')} onClick={() => step(-1)}>
                            −
                        </button>
                        <input
                            ref={qtyRef}
                            inputMode="numeric"
                            aria-label={`${med.brand} ${L('পরিমাণ', 'quantity')}`}
                            className={cx('no-ring min-w-0 bg-transparent text-center font-bold tabular-nums outline-none', big ? 'h-10 w-8 text-base' : 'h-7 w-8 text-sm')}
                            value={line.qty}
                            onFocus={(e) => (e.target.select(), onSelect?.())}
                            onChange={(e) => {
                                const letters = e.target.value.replace(/[\d\s+\-.]/g, '');
                                if (letters && onType) return onType(letters); // pasted / IME text → search
                                onQty(parseInt(e.target.value.replace(/\D/g, '') || '0', 10), { typing: true });
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === 'Escape') {
                                    e.preventDefault();
                                    if (line.qty === 0) onQty(1);
                                    onDone?.();
                                } else if (e.key === '+' || e.key === 'ArrowUp') {
                                    e.preventDefault();
                                    step(1);
                                } else if (e.key === '-' || e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    step(-1);
                                } else if (e.key.length === 1 && /[^\d]/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
                                    // typing a name while in qty → back to search with that letter
                                    e.preventDefault();
                                    onType?.(e.key);
                                }
                            }}
                        />
                        <button type="button" aria-label={L('বাড়ান', 'Increase')} className={cx(btn, 'text-slate-600 active:bg-slate-100')} onClick={() => step(1)}>
                            +
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={(e) => (e.stopPropagation(), onToggle())}
                        aria-expanded={open}
                        aria-label={L('আরও', 'More')}
                        className={cx('grid shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100', big ? 'h-10 w-8' : 'h-7 w-7')}
                    >
                        <ChevronDown className={cx(big ? 'h-5 w-5' : 'h-4 w-4', 'transition', open && 'rotate-180')} />
                    </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                    <div className={cx('min-w-0 truncate', big ? 'mt-0.5 text-xs' : 'text-xs', available <= 0 ? 'text-rose-600' : near || inUnit < 3 ? 'text-amber-700' : 'text-muted')}>
                        {/* the whole rest ("৮ ট্যাবলেট"), not only whole strips ("০ স্ট্রিপ" read as finished) */}
                        {L('আরও আছে', 'More in stock')}: {available > 0 ? fmtQty(available, med.pack) : L('আর নেই', 'none')}
                        {rxQty && <span className="text-violet-700"> · {L('প্রেসক্রিপশনে', 'Rx')}: {rxQty}</span>}
                    </div>
                    {/* remove: small icon, always visible, bottom-right of the line */}
                    <button
                        type="button"
                        onClick={(e) => (e.stopPropagation(), onRemove())}
                        aria-label={L(`${med.brand} বাদ দিন`, `Remove ${med.brand}`)}
                        title={L('বাদ দিন', 'Remove')}
                        className={cx('-mr-1 grid shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600', big ? 'h-8 w-8' : 'h-5 w-6')}
                    >
                        <Trash2 className={big ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
                    </button>
                </div>

                {line.short > 0 && (
                    <button onClick={(e) => (e.stopPropagation(), onShort())} className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl bg-amber-50 px-3 text-left text-sm text-amber-900 ring-1 ring-amber-200">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span className="min-w-0 flex-1">{L(`আরও ${fmtQty(line.short, line.unit)} নেই`, `${line.short} ${line.unit} short`)}</span>
                        <b className="shrink-0">{offline ? L('নেট এলে খুঁজুন', 'Find when online') : L('শর্ট লিস্টে রাখুন →', 'Keep a request →')}</b>
                    </button>
                )}

                {open && (
                    <div className="mt-2 space-y-2 border-t border-line pt-2 text-xs" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {/* rack moved to the always-visible stock line above (one place only) */}
                            {line.batch ? (
                                <BatchChip line={line} pool={pool} canBatch={canBatch} onBatch={onBatch} returnFocus={returnFocus} L={L} lang={lang}>
                                    {L('বাছাই ব্যাচ', 'Chosen')} {line.batch}
                                </BatchChip>
                            ) : (
                                (plan || []).map((b, i) =>
                                    i === 0 && canBatch && pool.length > 1 ? (
                                        <BatchChip key={b.batch} line={line} pool={pool} canBatch={canBatch} onBatch={onBatch} returnFocus={returnFocus} L={L} lang={lang} tone={b.days < 90 ? 'amber' : 'blue'}>
                                            {L('ব্যাচ', 'FEFO')} {b.batch} · {L('মেয়াদ', 'exp')} {shortDate(b.expiry)}
                                            {plan.length > 1 && ` · ${bnNum(b.take, lang)}`}
                                        </BatchChip>
                                    ) : (
                                        <Badge key={b.batch} tone={b.days < 90 ? 'amber' : 'blue'}>
                                            {L('ব্যাচ', 'FEFO')} {b.batch} · {L('মেয়াদ', 'exp')} {shortDate(b.expiry)}
                                            {plan.length > 1 && ` · ${bnNum(b.take, lang)}`}
                                        </Badge>
                                    ),
                                )
                            )}
                            {!plan?.length && <Badge tone="red">{L('বিক্রির মতো ব্যাচ নেই', 'No sellable batch')}</Badge>}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            <button onClick={(e) => onEdit?.(e.currentTarget)} aria-haspopup="dialog" className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ring-1 ring-line hover:bg-slate-50">
                                <Percent className="h-3.5 w-3.5" /> {L('% ছাড় / দাম', 'Disc / price')}
                            </button>
                            {prefUnit(med) === line.unit ? (
                                <button disabled className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs ring-1 ring-line disabled:opacity-50">
                                    <Star className="h-3.5 w-3.5" /> {L(`সবসময় ${unitName(line.unit, lang)}-এ আসে`, `Always adds as ${line.unit}`)}
                                </button>
                            ) : (
                                <FormPopover
                                    title={L('সবসময় এই ইউনিটে দিন?', 'Always add in this unit?')}
                                    placement="top"
                                    returnFocus={returnFocus}
                                    saveText={L(`হ্যাঁ, সবসময় ${unitName(line.unit, lang)}`, `Yes, always ${line.unit}`)}
                                    cancelText={L('না', 'No')}
                                    onSave={() => onPrefUnit()}
                                    trigger={({ ref, props }) => (
                                        <button ref={ref} {...props} type="button" className="flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ring-1 ring-line hover:bg-slate-50" title={L('এই ওষুধ সবসময় এই ইউনিটে আসবে', 'Always add this medicine in this unit')}>
                                            <Star className="h-3.5 w-3.5" /> {L(`সবসময় ${unitName(line.unit, lang)}-এ দিন`, `Always add as ${line.unit}`)}
                                        </button>
                                    )}
                                >
                                    <p className="text-sm text-slate-700">
                                        {L(`এখন থেকে ${med.brand} খুঁজলে/স্ক্যান করলে সবসময় ${unitName(line.unit, lang)}-এ যোগ হবে।`, `${med.brand} will always be added as ${line.unit}.`)}
                                    </p>
                                    <p className="mt-1 text-xs text-muted">
                                        {L('এখন', 'Now')}: {unitName(prefUnit(med), lang)} → {unitName(line.unit, lang)}
                                    </p>
                                </FormPopover>
                            )}
                        </div>
                        {line.price != null && <p className="text-amber-700">{L('দাম বদল', 'Price override')}: {L('গায়ের দাম', 'MRP')} {taka(base * med.mrp)} → {taka(line.price)}</p>}
                        {sub && (
                            <p className="flex items-center gap-1 text-emerald-700">
                                <Replace className="h-3.5 w-3.5" /> {L(`বদলি — ${sub.brand} স্টকে ছিল না, কাস্টমারকে জানানো হয়েছে`, `Substitute for ${sub.brand}`)}
                            </p>
                        )}
                        {rxQty && (
                            <p className="flex items-center gap-1 text-violet-700">
                                <FileText className="h-3.5 w-3.5" /> {L('প্রেসক্রিপশনে লেখা', 'Prescribed')}: {rxQty} · {L('বিক্রি', 'sold')}: {fmtQty(line.qty, line.unit)}
                            </p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

/** FEFO / chosen-batch chip → Popover with the sellable batches (nearest expiry first; FEFO = automatic). */
function BatchChip({ line, pool, canBatch, onBatch, returnFocus, L, lang, tone = 'blue', children }) {
    if (!canBatch || pool.length < 2) return <Badge tone={tone}>{children}</Badge>;
    const base = unitBase(line.med, line.unit);
    return (
        <Popover
            title={L('ব্যাচ বদলান', 'Change batch')}
            placement="bottom-start"
            width={300}
            returnFocus={returnFocus}
            trigger={({ ref, props, open }) => (
                <button ref={ref} {...props} type="button" className={cx('inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 text-xs font-medium ring-1', tone === 'amber' ? 'bg-amber-50 text-amber-800 ring-amber-200' : 'bg-sky-50 text-sky-700 ring-sky-200', open && 'ring-2')}>
                    {children} <ChevronDown className="h-3 w-3" />
                </button>
            )}
        >
            {({ close }) => (
                <div className="-mx-1 space-y-1" role="radiogroup" aria-label={L('ব্যাচ', 'Batch')}>
                    {[{ batch: null, label: L('নিজে থেকে (যেটার মেয়াদ আগে শেষ)', 'Automatic (FEFO)') }, ...pool].map((b, i) => {
                        const on = (line.batch || null) === b.batch;
                        const fits = b.batch ? Math.floor(b.qty / base) : null;
                        return (
                            <button
                                key={b.batch || 'auto'}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                disabled={b.batch && fits < line.qty}
                                onClick={() => (onBatch?.(b.batch), close())}
                                className={cx('flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm hover:bg-slate-50 disabled:opacity-40', on && 'bg-brand-50')}
                            >
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate font-medium">{b.label || b.batch}</span>
                                    {b.batch && (
                                        <span className={cx('block text-xs', daysUntil(b.expiry) < 90 ? 'text-amber-700' : 'text-muted')}>
                                            {L('মেয়াদ', 'exp')} {shortDate(b.expiry)} · {fmtQty(fits, line.unit)} {L('আছে', 'in stock')}
                                            {i === 1 && ` · ${L('আগে বিক্রি', 'FEFO first')}`}
                                        </span>
                                    )}
                                </span>
                                {on && <Check className="h-4 w-4 shrink-0 text-brand-700" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </Popover>
    );
}
