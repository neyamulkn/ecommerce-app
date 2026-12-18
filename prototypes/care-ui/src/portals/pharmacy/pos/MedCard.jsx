// Medicine card for the POS grid (fast movers and search results): picture, name + strength, generic, company,
// price per preferred unit (big), stock in human units, rack — badges only when they matter (Rx, নিয়ন্ত্রিত, স্টক কম,
// মেয়াদ কাছে, স্টকে নেই + বিকল্প, in-cart "২ ✓"). One accent per state, no clutter. `showImage` off = text card.

import { MapPin, PackageSearch, Replace, WifiOff } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { MedImage, MedCover } from '../../../ui/MedPack';
import { taka, unitBase, unitName, cx } from '../../../lib/format';
import { bnNum, humanStock, prefUnit, shelfMrp } from './logic';
import { neverEntered } from '../auto/neverEntered';

const Pill = ({ tone, children }) => (
    <span
        className={cx(
            'inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-md px-1.5 text-xs font-semibold leading-none',
            tone === 'red' ? 'bg-rose-50 text-rose-700' : tone === 'violet' ? 'bg-violet-50 text-violet-700' : tone === 'amber' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600',
        )}
    >
        {children}
    </span>
);

/** "২✓" — how many of this medicine are in the cart (compact, ring so it reads on the picture too). */
const CartBadge = ({ n, lang, className }) => (
    <span className={cx('pointer-events-none absolute z-[1] rounded-full bg-brand-700 px-1.5 py-0.5 text-xs font-bold leading-none text-white ring-2 ring-white', className)}>
        {typeof n === 'number' ? `${bnNum(n, lang)}✓` : '✓'}
    </span>
);

export function MedCard({ med, avail, expDays, inCart, showImage, imgTop = false, placeholder, active, onPick, onHover, onOos, sub, subCount = sub ? 1 : 0, onSub, offline, tourOos }) {
    const mst = useStore();
    const { L, lang, batches } = mst;
    // never entered in the app (paper-khata shop) — not "out", just not counted yet; a tap counts it (auto/ShelfCount)
    const never = neverEntered(mst, med.id);
    const u = prefUnit(med);
    const price = unitBase(med, u) * shelfMrp(batches, med);
    const out = avail <= 0;
    const low = !out && avail <= med.reorder;
    const near = !out && expDays != null && expDays <= 90;
    const subU = sub ? prefUnit(sub) : null;
    const subDiff = sub ? unitBase(sub, subU) * sub.mrp - unitBase(med, subU) * med.mrp : 0;

    return (
        <div
            className={cx(
                'lift relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-card',
                active ? 'border-brand-500 ring-2 ring-brand-100' : inCart ? 'border-brand-500 bg-brand-50/40' : 'border-line',
            )}
        >
            <button type="button" onClick={onPick} onMouseEnter={onHover} className={cx('press flex flex-col gap-1 p-2 text-left', out && 'pb-0.5')} aria-label={`${med.brand} — ${unitName(u, lang)} ${taka(price)}`}>
                {/* "ছবি: ওপরে বড়" — the picture across the card, everything else below it (owner 2026-11-22) */}
                {showImage && imgTop && (
                    <span className="relative -mx-2 -mt-2 mb-0.5 block">
                        <MedCover med={med} placeholder={placeholder} className="h-24 w-full border-b border-line" />
                        {!!inCart && <CartBadge n={inCart} lang={lang} className="right-1.5 top-1.5" />}
                    </span>
                )}
                <div className="flex items-start gap-2">
                    {/* in-cart "২✓" sits on the picture's corner (shop-app style) — the name keeps its full width, so the
                        strength ("Seclo 20") is not cut on a 320px phone. Text-only cards: top-right, name leaves room. */}
                    {showImage && !imgTop && (
                        <div className="relative shrink-0">
                            <MedImage med={med} size={36} className="block" placeholder={placeholder} />
                            {!!inCart && <CartBadge n={inCart} lang={lang} className="-right-2 -top-1.5" />}
                        </div>
                    )}
                    <div className={cx('min-w-0 flex-1', inCart && !showImage ? 'pr-7' : 'pr-1')}>
                        {/* up to 2 lines (owner 2026-11-21): the strength must never be cut — "Azithrocin 250" vs "500" */}
                        <div className="line-clamp-2 break-words text-sm font-semibold leading-tight" title={med.brand} data-med-name>
                            {med.brand}
                        </div>
                        {/* the rack gets this line first (shop-named racks can be long: "কাউন্টারের নিচের ড্রয়ার ৩"); company · generic follow
                            only if ≥3rem is left — otherwise it wraps to a hidden 2nd line (one fixed line, nothing half cut); both on hover */}
                        <div
                            className="flex h-5 min-w-0 flex-wrap items-center gap-x-1 overflow-hidden text-xs leading-5 text-muted"
                            title={[med.rack && med.rack !== 'NEW' && `${L('তাক', 'Rack')}: ${med.rack}`, med.company, med.generic].filter(Boolean).join(' · ')}
                        >
                            {med.rack && med.rack !== 'NEW' && (
                                <span className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-0.5 text-brand-700">
                                    <MapPin className="h-3 w-3 shrink-0" aria-hidden /> <span className="sr-only">{L('তাক', 'Rack')}</span>
                                    <span className="min-w-0 truncate" data-rack>{med.rack}</span>
                                </span>
                            )}
                            <span className="min-w-[3rem] flex-1 truncate">
                                {med.rack && med.rack !== 'NEW' ? '· ' : ''}
                                {[med.company, med.generic].filter((x) => x && x !== '—').join(' · ') || (med.submitted ? L('নতুন — অ্যাডমিন দেখছেন', 'New — admin reviewing') : '')}
                            </span>
                        </div>
                    </div>
                </div>
                {/* ONE row: stock left · "৳৮০/বোতল" right (owner 2026-11-22: price + unit were 2 lines with empty space beside
                    them — every card was a row taller than needed) */}
                <div className="flex items-center justify-between gap-1">
                    {/* stock may take 2 lines on a 320px phone ("১ স্ট্রিপ + ৮ ট্যাবলেট") — never cut, it decides the sale */}
                    <div className={cx('line-clamp-2 min-w-0 flex-1 break-words text-xs leading-tight tabular-nums', out && never ? 'font-medium text-amber-700' : out ? 'font-semibold text-rose-600' : low ? 'text-amber-700' : 'text-muted')}>
                        {out && never ? L('গোনা হয়নি', 'Not counted') : out ? L('স্টকে নেই', 'Out of stock') : humanStock(avail, med.pack, lang)}
                    </div>
                    <div className="shrink-0 whitespace-nowrap text-right leading-none">
                        <span className="text-base font-bold tabular-nums">{taka(price)}</span>
                        <span className="text-xs text-muted">/{unitName(u, lang)}</span>
                    </div>
                </div>
                {/* warning badges: their OWN full-width line (rack moved under the name); (beside the price a narrow phone card squeezed "মেয়াদ কাছে" onto
                    two lines over the card, field check 2026-11-21). One fixed-height line; a badge that still does not fit
                    wraps to the hidden 2nd line (never half cut) and is in the tooltip. Most important first. */}
                {!out && (
                    <div
                        className="flex h-6 min-w-0 flex-wrap items-center gap-x-1 gap-y-2 overflow-hidden text-xs text-muted"
                        title={[med.controlled ? L('নিয়ন্ত্রিত', 'Controlled') : med.rx && 'Rx', low && L('স্টক কম', 'Low stock'), near && L('মেয়াদ কাছে', 'Expiry near')].filter(Boolean).join(' · ')}
                    >
                        {med.controlled ? <Pill tone="red">{L('নিয়ন্ত্রিত', 'Controlled')}</Pill> : med.rx && <Pill tone="violet">Rx</Pill>}
                        {low && <Pill tone="amber">{L('কম', 'Low')}</Pill>}
                        {near && <Pill tone="amber">{L('মেয়াদ কাছে', 'Exp. near')}</Pill>}
                    </div>
                )}
            </button>
            {!!inCart && !showImage && <CartBadge n={inCart} lang={lang} className="right-1 top-1" />}
            {/* in the card's flow (not floating): it used to sit on top of "স্টকে নেই" on a phone (field check 2026-11-20).
                Wraps: on a 320px phone the alternative goes to its own line instead of shrinking to "2…" (2026-11-21).
                Same height as the badge line of an in-stock card (button pb-0.5 + 22px buttons + pb-2 = gap 4 + 20 + 8; tightened 2026-11-22) so the
                stock-out card is not taller than its neighbours (owner 2026-11-21: "card space bare jasse"). */}
            {out && (
                <div className="@container flex min-w-0 flex-wrap gap-1 px-2 pb-2">
                    <button
                        type="button"
                        data-tour={tourOos ? 'pos-oos-request' : undefined}
                        onClick={onOos}
                        title={never ? L('তাকে আছে — গুনে বিক্রি করুন', 'On the shelf — count and sell') : L('শর্ট লিস্টে রাখুন / কাছের দোকানে খুঁজুন', 'Save request / find nearby')}
                        className="flex h-6 shrink-0 items-center gap-1 rounded-md bg-amber-50 px-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                    >
                        {offline ? <WifiOff className="h-3 w-3" /> : <PackageSearch className="h-3 w-3" />} {never ? L('তাকে আছে — গুনুন', 'On the shelf — count') : L('চাওয়া রাখুন', 'Request')}
                    </button>
                    {sub && (
                        <button
                            type="button"
                            onClick={onSub}
                            className="flex h-6 max-w-full shrink-0 items-center gap-1 rounded-md bg-emerald-50 px-1.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200"
                            aria-haspopup={subCount > 1 ? 'dialog' : undefined}
                            title={subCount > 1 ? L(`বিকল্প ${subCount}টা — একই জেনেরিক ও স্ট্রেংথ, চাপলে লিস্ট`, `${subCount} alternatives — tap for the list`) : `${L('বিকল্প — একই জেনেরিক ও স্ট্রেংথ', 'Alternative — same generic & strength')}: ${sub.brand} · ${Math.abs(subDiff) < 0.01 ? L('একই দাম', 'same price') : `${subDiff > 0 ? '+' : '−'}${taka(Math.abs(subDiff))}`}`}
                        >
                            {/* narrow card (phone): no icon, so both buttons stay on ONE line; the tooltip still says "বিকল্প" */}
                            <Replace className="hidden h-3 w-3 shrink-0 @[10.5rem]:block" />
                            {/* one → its name (one tap adds it) · several → "বিকল্প ৩টা" opens the list (owner 2026-11-21) */}
                            <span className="min-w-0 truncate">{subCount > 1 ? L(`বিকল্প ${bnNum(subCount, lang)}টা`, `${subCount} options`) : sub.brand}</span>
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
