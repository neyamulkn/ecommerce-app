// Pieces for the "টেবিল" and "দ্রুত লিস্ট" POS layouts. They only DRAW the sale — every action calls the same
// handlers the card layout uses (setLineQty, setLineUnit, removeLine, openLineDialog, pick, oosFor …).

import { Trash2, MapPin, Plus, Minus, Percent, Star, MoreVertical } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { taka, unitBase, unitName, fmtQty, fmtDate as shortDate, cx } from '../../../lib/format';
import { MedImage } from '../../../ui/MedPack';
import { ScrollRow, Menu } from '../../../ui/kit';
import { bnNum, humanStock, prefUnit, sellUnits, shelfMrp } from './logic';
import { neverEntered } from '../auto/neverEntered';
import { medInfoFor } from '../../../lib/medInfo';

const unitShort = (u, lang) => (lang === 'en' ? (u === 'Tablet' ? 'Tab' : u === 'Capsule' ? 'Cap' : u) : unitName(u, lang));

/** Cart as a table: # · name · unit · stock · qty · total · ⋯ · delete. Tap the name → the same "লাইন বদলান" box.
 *  ⋯ → "% ছাড় / দাম বদল" (same popover as the card layout) and "সবসময় এই ইউনিটে" (preferred unit). */
export function CartTable({ lines, availOf, activeKey, onSelect, onOpen, onQty, onUnit, onRemove, onEdit, onPref, qtyRef }) {
    const { L, lang } = useStore();
    const th = 'py-2 font-medium';
    return (
        <table className="w-full table-fixed text-sm">
            <colgroup>
                <col className="w-5" />
                <col />
                <col className="w-[4.25rem]" />
                <col className="w-9" />
                <col className="w-[5.5rem]" />
                <col className="w-14" />
                <col className="w-12" />
            </colgroup>
            <thead className="sticky top-0 z-[1] bg-white text-xs text-muted">
                <tr className="border-b border-line">
                    <th className={cx(th, 'text-left')}>#</th>
                    <th className={cx(th, 'text-left')}>{L('ওষুধ', 'Medicine')}</th>
                    <th className={cx(th, 'text-left')}>{L('ইউনিট', 'Unit')}</th>
                    <th className={cx(th, 'text-right')}>{L('স্টক', 'Stock')}</th>
                    <th className={cx(th, 'text-center')}>{L('পরিমাণ', 'Qty')}</th>
                    <th className={cx(th, 'text-right')}>{L('মোট', 'Total')}</th>
                    <th />
                </tr>
            </thead>
            <tbody className="divide-y divide-line">
                {lines.map((l, i) => {
                    const med = l.med;
                    const base = unitBase(med, l.unit);
                    const left = Math.floor(Math.max(0, availOf(l)) / base);
                    const units = sellUnits(med);
                    const disc = l.price != null ? L('দাম বদল', 'Price') : l.discPct > 0 ? `−${bnNum(l.discPct, lang)}%` : null;
                    const isPref = prefUnit(med) === l.unit;
                    let anchorEl = null;
                    return (
                        <tr key={l.key} data-cart-line={l.key} onClick={() => onSelect(l.key)} className={cx('anim-added align-middle', activeKey === l.key && 'bg-brand-50/60')}>
                            <td className="py-1.5 text-xs text-muted tabular-nums">{bnNum(i + 1, lang)}</td>
                            <td className="py-1.5 pr-1">
                                <button type="button" onClick={(e) => (e.stopPropagation(), onOpen(l))} className="block w-full min-w-0 text-left" title={`${med.brand} — ${med.generic}`} aria-label={L(`${med.brand} — লাইন বদলান`, `${med.brand} — edit line`)}>
                                    <span className="block truncate text-[13px] font-semibold leading-tight">{med.brand}</span>
                                    <span className="block truncate text-xs text-muted">
                                        {med.generic}
                                        {med.rx && <span className="text-violet-700"> · Rx</span>}
                                    </span>
                                </button>
                            </td>
                            <td className="py-1.5 pr-1" onClick={(e) => e.stopPropagation()}>
                                <select value={l.unit} onChange={(e) => onUnit(l.key, e.target.value)} aria-label={L('ইউনিট', 'Unit')} className="h-8 w-full rounded-md border border-line bg-white px-1 text-xs font-semibold">
                                    {units.map((u) => (
                                        <option key={u} value={u}>
                                            {unitShort(u, lang)}
                                        </option>
                                    ))}
                                </select>
                            </td>
                            <td className={cx('py-1.5 text-right text-xs tabular-nums', availOf(l) <= 0 ? 'text-rose-600' : left < 3 ? 'text-amber-700' : 'text-emerald-700')} title={`${L('আরও আছে', 'More in stock')}: ${availOf(l) > 0 ? humanStock(availOf(l), med.pack, lang) : L('আর নেই', 'none')}`}>
                                {/* no whole strip left but loose tablets are → say them ("৮ ট্যাবলেট"), not "০" (read as finished) */}
                                {left >= 1 ? bnNum(left, lang) : availOf(l) > 0 ? humanStock(availOf(l), med.pack, lang) : '—'}
                                {/* whole strips + loose tablets → "২" and "+৮ ট্যাবলেট" under it (same stock the card view's "আরও আছে" shows) */}
                                {left >= 1 && availOf(l) - left * base > 0 && (
                                    <span className="block text-xs leading-tight text-muted">+{bnNum(availOf(l) - left * base, lang)} {unitShort(med.pack[med.pack.length - 1].unit, lang)}</span>
                                )}
                            </td>
                            <td className="py-1.5" onClick={(e) => e.stopPropagation()}>
                                <div className="mx-auto flex w-fit items-center overflow-hidden rounded-md border border-line bg-white focus-within:border-brand-500">
                                    <button type="button" className="h-8 w-6 text-sm text-slate-600 active:bg-slate-100" onClick={() => onQty(l.key, Math.max(0, l.qty - 1))} aria-label={L('কমান', 'Decrease')}>
                                        −
                                    </button>
                                    <input
                                        ref={qtyRef(l.key)}
                                        inputMode="numeric"
                                        value={l.qty}
                                        onFocus={(e) => (e.target.select(), onSelect(l.key))}
                                        onChange={(e) => onQty(l.key, parseInt(e.target.value.replace(/\D/g, '') || '0', 10), { typing: true })}
                                        onKeyDown={(e) => {
                                            if (e.key === '+' || e.key === 'ArrowUp') (e.preventDefault(), onQty(l.key, l.qty + 1));
                                            else if (e.key === '-' || e.key === 'ArrowDown') (e.preventDefault(), onQty(l.key, Math.max(0, l.qty - 1)));
                                        }}
                                        aria-label={`${med.brand} ${L('পরিমাণ', 'quantity')}`}
                                        className="no-ring h-8 w-7 bg-transparent text-center text-[13px] font-bold tabular-nums outline-none"
                                    />
                                    <button type="button" className="h-8 w-6 text-sm text-slate-600 active:bg-slate-100" onClick={() => onQty(l.key, l.qty + 1)} aria-label={L('বাড়ান', 'Increase')}>
                                        +
                                    </button>
                                </div>
                            </td>
                            <td className="py-1.5 text-right tabular-nums">
                                <span className="block text-[13px] font-semibold">{taka(l.net)}</span>
                                {disc && <span className="block text-xs text-emerald-700">{disc}</span>}
                            </td>
                            <td className="py-1.5 text-right" onClick={(e) => e.stopPropagation()}>
                                <div className="flex justify-end">
                                    <Menu
                                        title={med.brand}
                                        width={230}
                                        items={[
                                            { key: 'disc', icon: Percent, label: L('% ছাড় / দাম বদল', 'Discount / price'), onSelect: () => onEdit(l, anchorEl) },
                                            { key: 'pref', icon: Star, label: isPref ? L(`সবসময় ${unitShort(l.unit, lang)}-এ আসে`, `Always adds as ${l.unit}`) : L(`সবসময় ${unitShort(l.unit, lang)}-এ দিন`, `Always add as ${l.unit}`), disabled: isPref, onSelect: () => onPref(l) },
                                            { key: 'del', icon: Trash2, label: L('বাদ দিন', 'Remove'), danger: true, onSelect: () => onRemove(l.key) },
                                        ]}
                                        trigger={({ ref, props, open }) => (
                                            <button
                                                ref={(el) => ((anchorEl = el), typeof ref === 'function' ? ref(el) : ref && (ref.current = el))}
                                                type="button"
                                                {...props}
                                                aria-expanded={open}
                                                aria-label={L(`${med.brand} — আরও`, `${med.brand} — more`)}
                                                className="grid h-8 w-6 place-items-center rounded-md text-slate-500 hover:bg-slate-100"
                                            >
                                                <MoreVertical className="h-4 w-4" />
                                            </button>
                                        )}
                                    />
                                    <button type="button" onClick={() => onRemove(l.key)} className="grid h-8 w-6 place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={L(`${med.brand} মুছুন`, `Remove ${med.brand}`)}>
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

/** Info strip under the medicines (table layout): the medicine just added / selected — price, last buy, stock, batch. */
export function ItemInfo({ med, plan, stock, showCost, showImage }) {
    const { L, lang, medicines = [], stockOf, batches } = useStore();
    if (!med) return <div className="flex min-h-16 items-center border-t border-line bg-white px-3 text-xs text-muted">{L('ওষুধ যোগ করলে এখানে তার দাম, স্টক আর ব্যাচ দেখাবে', 'Add a medicine to see its price, stock and batch here')}</div>;
    const u = prefUnit(med);
    const base = unitBase(med, u);
    const cell = (k, v, tone) => (
        <div className="min-w-0">
            <div className="text-xs text-muted">{k}</div>
            <div className={cx('truncate text-xs font-semibold tabular-nums', tone)}>{v}</div>
        </div>
    );
    return (
        <div className="flex min-h-16 items-center gap-3 border-t border-line bg-white px-3 py-2" aria-live="polite">
            {showImage && <MedImage med={med} size={44} />}
            <div className="w-36 min-w-0 shrink-0">
                <div className="truncate text-sm font-semibold">{med.brand}</div>
                <div className="truncate text-xs text-muted">{med.generic} · {med.strength}</div>
                <CounterFacts med={med} medicines={medicines} stockOf={stockOf} />
            </div>
            <div className="grid min-w-0 flex-1 grid-cols-3 gap-x-3 gap-y-1 xl:grid-cols-6">
                {cell(`${L('দাম', 'Price')} / ${unitShort(u, lang)}`, taka(base * shelfMrp(batches, med)))}
                {showCost && cell(L('শেষ কেনা', 'Last buy'), taka(base * (med.cost || 0)))}
                {cell(L('স্টক', 'Stock'), humanStock(stock, med.pack, lang), stock <= med.reorder ? 'text-amber-700' : 'text-emerald-700')}
                {cell(L('কম হলে অর্ডার', 'Reorder at'), fmtQty(med.reorder, med.pack))}
                {cell(L('তাক', 'Rack'), med.rack || '—')}
                {cell(L('ব্যাচ / মেয়াদ', 'Batch / exp'), plan ? `${plan.batch} · ${shortDate(plan.expiry)}` : '—', plan && plan.days < 90 ? 'text-amber-700' : undefined)}
            </div>
        </div>
    );
}

/**
 * Help to suggest at the counter, from the master's reviewed facts: what it is for, who must not take it (hover / long-press),
 * and the same medicine from another company that is IN STOCK here (generic + strength + form) — handy when a brand is out.
 */
export function CounterFacts({ med, medicines, stockOf, big = false }) {
    const { L } = useStore();
    const facts = medInfoFor(med);
    const group = facts?.map(({ info }) => info.group).filter(Boolean)[0];
    const avoid = facts ? [...new Set(facts.flatMap(({ info }) => [...info.avoid, ...info.serious.slice(0, 1)]))] : [];
    const norm = (v) => String(v || '').toLowerCase().replace(/\s+/g, '');
    const alts = medicines.filter((m) => m.id !== med.id && norm(m.generic) === norm(med.generic) && norm(m.strength) === norm(med.strength) && norm(m.form) === norm(med.form) && (stockOf?.(m.id) || 0) > 0).slice(0, 2);
    if (!group && !avoid.length && !alts.length) return null;
    return (
        <div className={cx('flex min-w-0 flex-wrap items-center gap-1', big ? 'text-xs' : 'mt-0.5 text-xs')}>
            {group && <span className="truncate text-violet-700">{group}</span>}
            {/* add box (big): the reason written out — a chip's tip needs a hover / long-press nobody finds on a phone (2026-11-27) */}
            {avoid.length > 0 && big && (
                <span className="w-full rounded-lg bg-rose-50 px-2 py-1 text-rose-800 ring-1 ring-rose-200">
                    <b>{L('সাবধান', 'Caution')}:</b> {avoid.join(' · ')}
                </span>
            )}
            {avoid.length > 0 && !big && (
                <span tabIndex={0} data-tip={`${L('সাবধান', 'Caution')}: ${avoid.join(' · ')}`} aria-label={`${L('সাবধান', 'Caution')}: ${avoid.join(', ')}`} className="rounded-full bg-rose-50 px-1.5 font-medium text-rose-700 ring-1 ring-rose-200">
                    {L('সাবধান', 'Caution')}
                </span>
            )}
            {alts.length > 0 && <span className="truncate text-emerald-700" title={L('একই ওষুধ, অন্য কোম্পানি — স্টকে আছে', 'Same medicine, other company — in stock')}>{L('বিকল্প', 'Alternative')}: {alts.map((m) => m.brand).join(', ')}</span>}
        </div>
    );
}

const COLS = 'grid grid-cols-[minmax(0,1fr)_3.5rem_6.5rem_5.5rem_7.25rem] items-center gap-2 sm:gap-3'; // last = ＋ or − qty ＋

/** Column names above the quick list (sticky while scrolling). */
export function MedRowHead() {
    const { L } = useStore();
    return (
        <div className={cx(COLS, 'sticky top-0 z-[1] border-b border-line bg-slate-50 px-3 py-1.5 text-xs font-medium text-muted')}>
            <span>{L('ওষুধ', 'Medicine')}</span>
            <span>{L('তাক', 'Rack')}</span>
            <span className="text-right">{L('স্টক', 'Stock')}</span>
            <span className="text-right">{L('দাম', 'Price')}</span>
            <span />
        </div>
    );
}

/**
 * One medicine as a slim row (quick list layout): name · rack · stock · price · ＋. The whole row adds (or, out of stock,
 * finds it nearby). Once in the cart the ＋ becomes − [qty] ＋ (owner 2026-11-22) — change the amount right here, no
 * need to go to the cart; − at 1 removes it (with undo). qty = the cart line in the row's unit (strip / tablet …).
 */
// unit / onUnit: the price is also the unit picker ("৳১২/স্ট্রিপ ▾" → বক্স ৳১২০ · স্ট্রিপ ৳১২ · ট্যাবলেট ৳১.২); + then adds
// in that unit — no chips on every row (owner 2026-11-23). Default = the unit the shop sells most (prefUnit).
export function MedRow({ med, avail, inCart, active, expDays, onPick, onHover, onOos, lineQty, onQty, showImage, placeholder, unit, onUnit }) {
    const tst = useStore();
    const { L, lang, batches } = tst;
    const never = neverEntered(tst, med.id); // not counted yet (auto/ShelfCount)
    const u = unit || prefUnit(med);
    const units = sellUnits(med);
    const mrpNow = shelfMrp(batches, med);
    const price = unitBase(med, u) * mrpNow;
    const out = avail <= 0;
    const low = !out && avail <= med.reorder;
    const near = !out && expDays != null && expDays <= 90;
    const stepper = lineQty != null && onQty;
    const stop = (fn) => (e) => (e.stopPropagation(), fn(e));
    return (
        <div
            role="button"
            tabIndex={0}
            onClick={out && !stepper ? onOos : onPick}
            onKeyDown={(e) => e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), (out && !stepper ? onOos : onPick)(e))}
            onMouseEnter={onHover}
            aria-label={`${med.brand} — ${out ? L('স্টকে নেই', 'out of stock') : `${unitShort(u, lang)} ${taka(price)}`}`}
            className={cx(
                COLS,
                'group w-full cursor-pointer border-b border-l-2 border-b-line px-3 py-1.5 text-left last:border-b-0 hover:bg-slate-50',
                active ? 'border-l-brand-500 bg-brand-50' : inCart ? 'border-l-brand-500 bg-brand-50/40' : 'border-l-transparent',
            )}
        >
            {/* small picture left of the name when "ছবি দেখান" is on (owner 2026-11-22) — same row height */}
            <span className="flex min-w-0 items-center gap-2">
                {showImage && <MedImage med={med} size={28} rounded="rounded-lg" className="shrink-0" placeholder={placeholder} />}
                <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold">{med.brand}</span>
                    {med.controlled ? <span className="shrink-0 rounded bg-rose-50 px-1 text-xs font-semibold text-rose-700">{L('নিয়ন্ত্রিত', 'Ctrl')}</span> : med.rx && <span className="shrink-0 rounded bg-violet-50 px-1 text-xs font-semibold text-violet-700">Rx</span>}
                    {near && <span className="shrink-0 rounded bg-amber-50 px-1 text-xs font-semibold text-amber-800">{L('মেয়াদ কাছে', 'Exp. near')}</span>}
                    {inCart > 0 && !stepper && <span className="shrink-0 rounded bg-brand-700 px-1.5 text-xs font-semibold text-white">{bnNum(inCart, lang)} ✓</span>}
                </span>
                <span className="block truncate text-xs text-muted">
                    {[med.company, med.generic, med.strength].filter((x) => x && x !== '—').join(' · ')}
                </span>
                </span>
            </span>
            <span className="flex items-center gap-0.5 truncate text-xs text-brand-700">
                <MapPin className="h-3 w-3 shrink-0" /> {med.rack}
            </span>
            <span className={cx('truncate text-right text-xs tabular-nums', out && never ? 'font-medium text-amber-700' : out ? 'font-semibold text-rose-600' : low ? 'font-medium text-amber-700' : 'text-slate-600')}>
                {out && never ? L('গোনা হয়নি', 'Not counted') : out ? L('স্টকে নেই', 'Out of stock') : humanStock(avail, med.pack, lang)}
            </span>
            <span className="relative text-right tabular-nums">
                <span className="text-sm font-bold">{taka(price)}</span>
                <span className={cx('text-xs', onUnit && units.length > 1 ? 'font-medium text-brand-700 underline decoration-dotted underline-offset-2' : 'text-muted')}>
                    /{unitShort(u, lang)}
                    {onUnit && units.length > 1 && ' ▾'}
                </span>
                {/* the phone's own picker over the price — big, familiar, no new space on the row */}
                {onUnit && units.length > 1 && (
                    <select
                        value={u}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) => onUnit(e.target.value)}
                        aria-label={L(`${med.brand} — কোন এককে বিক্রি`, `${med.brand} — sell unit`)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    >
                        {units.map((x) => (
                            <option key={x} value={x}>
                                {unitName(x, lang)} — {taka(unitBase(med, x) * mrpNow)}
                            </option>
                        ))}
                    </select>
                )}
            </span>
            {stepper ? (
                <span className="flex items-center justify-self-end rounded-full bg-white ring-1 ring-brand-300" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={stop(() => onQty(lineQty - 1))} className="grid h-8 w-8 place-items-center rounded-full text-brand-700 hover:bg-brand-50" aria-label={L(`${med.brand} এক কম`, `${med.brand} one less`)}>
                        <Minus className="h-4 w-4" />
                    </button>
                    <input
                        inputMode="numeric"
                        value={lineQty || ''}
                        onChange={(e) => onQty(Number(e.target.value.replace(/\D/g, '')) || 0, { typing: true })}
                        onBlur={() => !lineQty && onQty(0)}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        onFocus={(e) => e.target.select()}
                        className="h-8 w-9 bg-transparent text-center text-sm font-bold tabular-nums outline-none"
                        aria-label={L(`${med.brand} কত ${unitShort(u, lang)}`, `${med.brand} quantity`)}
                    />
                    <button type="button" disabled={out} onClick={stop(() => onQty(lineQty + 1))} className="grid h-8 w-8 place-items-center rounded-full text-brand-700 hover:bg-brand-50 disabled:text-slate-300" aria-label={L(`${med.brand} এক বেশি`, `${med.brand} one more`)}>
                        <Plus className="h-4 w-4" />
                    </button>
                </span>
            ) : out ? (
                <span className="justify-self-end rounded-md bg-amber-50 px-1.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200" aria-hidden>
                    {L('কাছে', 'Find')}
                </span>
            ) : (
                <span className="grid h-8 w-8 place-items-center justify-self-end rounded-full text-brand-700 ring-1 ring-brand-200 transition group-hover:bg-brand-700 group-hover:text-white group-hover:ring-brand-700" aria-hidden>
                    <Plus className="h-4 w-4" />
                </span>
            )}
        </div>
    );
}

/** Category chips for the table layout (one row). */
export function CategoryChips({ cats, value, onChange, L }) {
    return (
        <ScrollRow className="mt-2" label={L('ক্যাটাগরি', 'Category')}>
            {cats.map((c) => (
                <button
                    key={c.v}
                    type="button"
                    aria-pressed={value === c.v}
                    onClick={() => onChange(c.v)}
                    className={cx('flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-medium ring-1', value === c.v ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-600 ring-line hover:bg-slate-50')}
                >
                    {c.label}
                    {c.n != null && <span className={cx('rounded-full px-1 text-xs', value === c.v ? 'bg-white/20' : 'bg-slate-100')}>{c.n}</span>}
                </button>
            ))}
        </ScrollRow>
    );
}
