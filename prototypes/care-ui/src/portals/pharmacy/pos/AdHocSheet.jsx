// "তবু বিক্রি করুন" — the customer wants a medicine the shop's list doesn't have (it IS on the shelf, just never entered).
// Pick it from the platform master (lib/master.js) or type name + MRP + qty → it goes on the bill as a non-stock line
// (kind 'adhoc': no stock deducted, no discount) and, after the sale, the owner gets it in "অজানা ওষুধ" (Requests →
// match / create the medicine) so the list catches up. Real build: sale_service_lines(kind='adhoc') + a request row.

import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { pickListOf } from '../../../lib/pickLists';
import { useStore } from '../../../mock/store';
import { Button, Input, Modal, QtyStepper } from '../../../ui/kit';
import { taka, cx } from '../../../lib/format';
import { searchMeds } from '../../../lib/search';
import { masterOf, packOfMaster, inShop } from '../../../lib/master';
import { bnNum } from './logic';

const QTY = [1, 2, 3, 5, 10];

/** Price of one strip (or one piece when the medicine has no strip) from a master row. */
const unitOfMaster = (g) => {
    const pack = packOfMaster(g);
    const strip = pack.find((p) => p.unit === 'Strip');
    const u = strip || pack[pack.length - 1] || { unit: 'Piece', base: 1 };
    return { unit: u.unit, price: Math.round((Number(g.mrp) || 0) * (u.base || 1) * 100) / 100 };
};
// the units a counter sells a loose medicine in (owner 2026-11-28: "add time a unit set option nai")
const UNITS = ['Strip', 'Piece', 'Box', 'Bottle'];
const UNIT_BN = { Strip: 'পাতা', Tablet: 'পিস', Capsule: 'পিস', Bottle: 'বোতল', Box: 'বক্স', Sachet: 'স্যাশে', Piece: 'পিস', Tube: 'টিউব' };

/** term: what was typed in the POS search. init: the cart line being changed (tap on the line). onAdd({ name, mrp, qty, unit, masterId }) */
export function AdHocSheet({ open, term, init = null, onAdd, onClose }) {
    const { L } = useStore();
    return (
        <Modal open={open} onClose={onClose} title={init ? L('বদলান — লিস্টে নেই', 'Change — not in list') : L('লিস্টে নেই — তবু বিক্রি করুন', 'Not in list — sell anyway')}>
            {open && <Body key={init?.key || term} term={term} init={init} onAdd={onAdd} />}
        </Modal>
    );
}

function Body({ term, init, onAdd }) {
    const st = useStore();
    const { L } = st;
    const [name, setName] = useState(init?.name || term || '');
    const [mrp, setMrp] = useState(init?.mrp ? String(init.mrp) : '');
    const [unit, setUnit] = useState(init?.unit || 'Strip');
    const [qty, setQty] = useState(init?.qty || 1);
    const [masterId, setMasterId] = useState(init?.masterId ?? null);
    // master rows the shop doesn't keep yet (the ones it keeps were already searched in the POS)
    const hits = useMemo(() => (name.trim() && !masterId ? searchMeds(masterOf(st).filter((g) => !inShop(st.medicines, g)), name, { limit: 5 }) : []), [name, masterId, st]);
    const price = parseFloat(mrp) || 0;
    const ok = name.trim() && price > 0 && qty > 0;

    const pickMaster = (g) => {
        const u = unitOfMaster(g);
        setName(`${g.brand}${g.strength && !String(g.brand).includes(g.strength) ? ` ${g.strength}` : ''}`);
        setMrp(u.price ? String(u.price) : '');
        setUnit(u.unit);
        setMasterId(g.id);
    };
    const add = () => ok && onAdd({ name: name.trim(), mrp: price, qty, unit, masterId });

    return (
        <div className="space-y-3" onKeyDown={(e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && (e.preventDefault(), add())}>
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                {L('বিলে যোগ হবে, স্টক থেকে কাটবে না। বিক্রির পরে মালিকের "অজানা ওষুধ" লিস্টে যাবে — সেখান থেকে লিস্টে যোগ করবেন।', 'Goes on the bill, no stock deducted. The owner gets it in "unknown medicines" to add to the list.')}
            </p>
            <Input autoFocus value={name} onChange={(e) => (setName(e.target.value), setMasterId(null))} placeholder={L('ওষুধের নাম', 'Medicine name')} aria-label={L('ওষুধের নাম', 'Medicine name')} />
            {hits.length > 0 && (
                <div>
                    <div className="mb-1 text-xs text-muted">{L('সব ওষুধের লিস্টে পাওয়া গেছে — চাপলে নাম ও দাম বসবে', 'Found in the master list — tap to fill name and price')}</div>
                    <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                        {hits.map((g) => {
                            const u = unitOfMaster(g);
                            return (
                                <li key={g.id}>
                                    <button type="button" onClick={() => pickMaster(g)} className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left hover:bg-slate-50">
                                        <span className="min-w-0">
                                            <span className="block truncate font-medium">{g.brand} {g.strength}</span>
                                            <span className="block truncate text-[11px] text-muted">{[g.company, g.generic].filter(Boolean).join(' · ')}</span>
                                        </span>
                                        {u.price > 0 && <span className="shrink-0 text-xs tabular-nums text-muted">{taka(u.price)}/{L(UNIT_BN[u.unit] || u.unit, u.unit)}</span>}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
            {/* একক first — the price below is per this unit */}
            <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={L('একক', 'Unit')}>
                {[...new Set([...UNITS, unit])].map((u) => (
                    <button key={u} type="button" role="radio" aria-checked={unit === u} onClick={() => setUnit(u)} className={cx('h-11 rounded-lg text-sm font-semibold ring-1', unit === u ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                        {L(UNIT_BN[u] || u, u)}
                    </button>
                ))}
            </div>
            <div className="flex items-center gap-2">
                <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand-500">
                    <span className="shrink-0 text-xs text-muted">{L(`গায়ের দাম / ${UNIT_BN[unit] || unit}`, `MRP / ${unit}`)}</span>
                    <input inputMode="decimal" value={mrp} onChange={(e) => setMrp(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" aria-label={L('গায়ের দাম', 'MRP')} className="h-full w-full min-w-0 bg-transparent text-right text-lg font-bold tabular-nums outline-none" />
                </label>
            </div>
            {/* any number with −/+ (4, 20 …), the chips for the usual ones */}
            <div className="flex items-center gap-2">
                <span className="shrink-0 text-xs text-muted">{L(`কত ${UNIT_BN[unit] || unit}`, `How many ${unit}`)}</span>
                <div className="w-40"><QtyStepper size="sm" value={qty} onChange={setQty} /></div>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
                {pickListOf(st, 'pos.quickQty').map((n) => (
                    <button key={n} type="button" onClick={() => setQty(n)} className={cx('h-11 rounded-lg text-sm font-semibold ring-1', qty === n ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                        {bnNum(n, st.lang)}
                    </button>
                ))}
            </div>
            <Button className="h-12 w-full text-base" disabled={!ok} onClick={add}>
                <Check className="h-5 w-5" /> {init ? L('বদলান', 'Save change') : L('বিলে যোগ করুন', 'Add to bill')} {ok ? `· ${taka(price * qty)}` : ''}
            </Button>
        </div>
    );
}
