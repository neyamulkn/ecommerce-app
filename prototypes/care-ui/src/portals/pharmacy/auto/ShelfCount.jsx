// "স্টক না গুনেই শুরু" — a new shop starts selling on day one without counting 2,000 medicines.
// When the app says "স্টক নেই" but the medicine is on the shelf (never entered), the cashier counts just that one:
// quantity + expiry on the box → Opening Stock batch (cost = WAC / last rate), and the sale continues.
// The shop's stock fills itself in a few weeks of normal selling. Turn off in Settings when the count is complete.

import { useState } from 'react';
import { ChevronDown, PackageCheck } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Button, Input, Segmented } from '../../../ui/kit';
import { unitBase, unitName, fmtDate, cx } from '../../../lib/format';
import { parseExpiry } from '../Purchase';
import { neverEntered } from './neverEntered';
export { neverEntered };

export default function ShelfCount({ med, unit0, qty0, onDone }) {
    const st = useStore();
    const { importOpeningStock } = st;
    // open at once: for a medicine never entered this IS the job (owner 2026-11-25 "sotti kaje lageh")
    const [open, setOpen] = useState(true);
    const [unit, setUnit] = useState(med.pack[Math.min(1, med.pack.length - 1)].unit);
    const [qty, setQty] = useState('');
    const [exp, setExp] = useState('');
    // Only for medicines that were never entered (no batch at all) — real "out of stock" keeps the normal flow.
    if (!neverEntered(st, med.id)) return null;
    const expiry = parseExpiry(exp);
    const n = parseInt(qty, 10) || 0;

    // one slim line (owner 2026-11-21: "chato koro") — tap toggles the count form open / closed
    const head = (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-10 w-full items-center gap-2 px-3 text-left">
            <PackageCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            <span className="min-w-0 flex-1 text-sm leading-tight text-emerald-900">
                <span className="text-[13px] text-emerald-900">{st.L('অ্যাপে এখনো তোলা হয়নি — গুনে দিন, বিক্রি চলবে', 'Not in the app yet — count it and keep selling')}</span>
            </span>
            <ChevronDown className={cx('h-4 w-4 shrink-0 text-emerald-700 transition-transform', open && 'rotate-180')} />
        </button>
    );
    if (!open) return <div className="rounded-xl border border-emerald-300 bg-emerald-50/60">{head}</div>;

    return (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/60">
            {head}
            <div className="space-y-3 px-3 pb-3">
            <Segmented value={unit} onChange={setUnit} options={med.pack.map((p) => ({ value: p.unit, label: unitName(p.unit) }))} />
            <div className="grid grid-cols-2 gap-2">
                <label className="text-xs">
                    <span className="mb-1 block font-medium">{st.L('পরিমাণ', 'Quantity')} ({unitName(unit)})</span>
                    <Input autoFocus inputMode="numeric" className="text-lg" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} />
                </label>
                <label className="text-xs">
                    <span className="mb-1 block font-medium">{st.L('মেয়াদ (বাক্সে যা লেখা)', 'Expiry (as on the box)')}</span>
                    <Input inputMode="numeric" placeholder="MM/YY" className={cx('text-center', exp && !expiry && 'border-amber-400')} value={exp} onChange={(e) => setExp(e.target.value)} />
                </label>
            </div>
            {expiry && <p className="text-xs text-emerald-800">{st.L(`মেয়াদ ${fmtDate(expiry)} পর্যন্ত`, `Good until ${fmtDate(expiry)}`)}</p>}
            <Button
                className="w-full"
                disabled={!n || !expiry}
                onClick={() => {
                    const base = n * unitBase(med, unit);
                    importOpeningStock([{ medicineId: med.id, batch: 'SHELF', expiry, baseQty: base, costPerBase: med.cost }], 'shelf');
                    // the customer is waiting: what they asked for goes into the cart (never more than was counted)
                    const askU = unit0 && med.pack.some((p) => p.unit === unit0) ? unit0 : unit;
                    const want = Math.min(qty0 || 1, Math.floor(base / unitBase(med, askU)));
                    onDone?.(askU, want);
                }}
            >
                {st.L('স্টকে তুলে কার্টে দিন', 'Add to stock and to cart')}
            </Button>
            <p className="text-[11px] text-muted">{st.L('কেনা দাম ধরা হলো আগের গড় দাম। পরে মাল কিনলে নিজে থেকে ঠিক হবে।', 'Buying price is taken as the past average. It fixes itself when you buy stock later.')}</p>
            </div>
        </div>
    );
}
