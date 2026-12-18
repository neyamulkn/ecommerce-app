// বিকল্প ওষুধ — same generic + strength, in stock (findSubstitutes). One alternative → the card / popup show its name;
// several → "বিকল্প ৩টা" opens this list beside the tapped button (AnchoredPanel; phone = bottom sheet). Each row says
// what the counter needs to choose: company, rack, how much is left, and the price against the asked-for medicine.
// Tap a row → it goes to the cart as "X-এর বদলে" (the sale keeps `subFor`). (owner 2026-11-21)

import { MapPin, Replace } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { AnchoredPanel } from '../../../ui/overlays';
import { taka, unitBase, unitName, cx } from '../../../lib/format';
import { humanStock, prefUnit } from './logic';

/** "৳৫ কম" / "৳৩ বেশি" / "দাম একই" per the alternative's own selling unit */
export function priceVs(sub, orig, lang) {
    const u = prefUnit(sub);
    const d = unitBase(sub, u) * sub.mrp - unitBase(orig, u) * (orig.mrp || 0);
    const en = lang === 'en';
    if (!orig.mrp || Math.abs(d) < 0.01) return { text: en ? 'Same price' : 'দাম একই', tone: 'text-muted' };
    return { text: `${taka(Math.abs(d))} ${d > 0 ? (en ? 'more' : 'বেশি') : en ? 'less' : 'কম'} / ${unitName(u, lang)}`, tone: d > 0 ? 'text-amber-700' : 'text-emerald-700' };
}

/** The rows (used in the popover and inside the out-of-stock popup). */
export function SubsRows({ orig, subs, onPick, max }) {
    const { stockOf, lang, L } = useStore();
    const list = max ? subs.slice(0, max) : subs;
    return (
        <ul className="divide-y divide-line">
            {list.map((s) => {
                const p = priceVs(s, orig, lang);
                return (
                    <li key={s.id}>
                        <button type="button" onClick={() => onPick(s)} className="flex min-h-12 w-full items-center gap-2 py-2 text-left hover:bg-slate-50">
                            <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold leading-tight">
                                    {s.brand} <span className="font-normal text-muted">· {s.company}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
                                    {s.rack && (
                                        <span className="inline-flex items-center gap-0.5 text-brand-700">
                                            <MapPin className="h-3 w-3" aria-hidden /> {s.rack}
                                        </span>
                                    )}
                                    <span>· {humanStock(stockOf(s.id), s.pack, lang)} {L('আছে', 'in stock')}</span>
                                </div>
                            </div>
                            <div className="shrink-0 text-right">
                                <div className="text-sm font-bold tabular-nums">{taka(unitBase(s, prefUnit(s)) * s.mrp)}</div>
                                <div className={cx('text-[11px] tabular-nums', p.tone)}>{p.text}</div>
                            </div>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}

/** Beside the tapped "বিকল্প ৩টা" button. */
export function SubsPopover({ open, orig, subs, anchor, onPick, onClose }) {
    const { L } = useStore();
    if (!open || !orig) return null;
    return (
        <AnchoredPanel anchor={anchor} onClose={onClose} title={L(`${orig.brand} নেই — বিকল্প ${subs.length}টা`, `${orig.brand} out — ${subs.length} alternatives`)}>
            <p className="mb-1 flex items-center gap-1 text-[11px] text-muted">
                <Replace className="h-3 w-3" aria-hidden /> {L('একই ওষুধ ও শক্তি', 'Same medicine & strength')} ({orig.generic} {orig.strength}) · {L('চাপলে কার্টে যাবে', 'tap to add to cart')}
            </p>
            <SubsRows
                orig={orig}
                subs={subs}
                onPick={(s) => {
                    onPick(s);
                    onClose();
                }}
            />
        </AnchoredPanel>
    );
}
