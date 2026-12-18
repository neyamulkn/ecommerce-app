// টাকা দিন — paying a supplier (stk_recordPayment / stk_issueCheque). One form for the supplier page header, the quick
// drawer (SupplierPeek) and the supplier card's row button — its own file so they never import each other.
// Same layout as every money sheet (owner 2026-11-27: customer টাকা নিন · supplier টাকা নিন · this): who + দেনা ·
// the full দেনা already in a big box · ready amounts (no "অর্ধেক") · which account it goes out of, always in sight as
// buttons (the shop's own accounts — a wrong account makes the drawer / bank not match) · "এর পরে দেনা" while typing ·
// the amount on the big button.
import { useState } from 'react';
import { Wallet } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Input } from '../../ui/kit';
import { moneyAccounts } from '../../mock/slices/finance';
import { sharesBook } from '../../mock/supplierSync';
import { taka, daysFromNow, cx } from '../../lib/format';

const tk = (n) => taka(Math.round(n || 0));
const short = (name) => String(name || '').replace(/\s*\(.*\)$/, ''); // "ক্যাশ (দোকানের ড্রয়ার)" → "ক্যাশ"

/** bill: { id, invoice, due } — paying from one bill (কেনার খাতা): its amount first, and the payment lands on that bill. */
export default function PayForm({ s, onDone, head = true, bill = null }) {
    const st = useStore();
    const { L } = st;
    const due = Math.max(0, s.due || 0);
    const [pay, setPay] = useState(bill?.due > 0 ? String(Math.round(bill.due)) : due > 0 ? String(Math.round(due)) : '');
    const accounts = moneyAccounts(st);
    const [method, setMethod] = useState(accounts[0]?.id || 'Cash');
    const [chq, setChq] = useState({ no: '', date: daysFromNow(7) });
    const amt = parseFloat(pay) || 0;
    // পুরো · round notes the shop really hands over (no "অর্ধেক" — same rule as every money sheet)
    const chips = due > 0 ? [...(bill?.due > 0 && Math.round(bill.due) !== Math.round(due) ? [[L(`এই বিল ${tk(bill.due)}`, `This bill ${tk(bill.due)}`), Math.round(bill.due)]] : []), [L(`পুরো দেনা ${tk(due)}`, `All ${tk(due)}`), Math.round(due)], ...[10000, 5000, 2000].filter((x) => x < due).slice(0, bill ? 1 : 2).map((x) => [tk(x), x])] : [];
    const left = due - amt;
    const ok = amt > 0 && (method !== 'Cheque' || (chq.no && chq.date));
    const save = () => {
        if (!ok) return;
        const billId = bill?.id || null;
        if (method === 'Cheque') st.stk_issueCheque({ supplierId: s.id, amount: amt, no: chq.no, date: chq.date, billId });
        else st.stk_recordPayment({ dir: 'out', partyType: 'supplier', partyId: s.id, amount: amt, method, billId });
        onDone?.();
    };
    return (
        <div className="space-y-3">
            {bill && (
                <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">{L(`বিল ${bill.invoice || bill.id} — এই বিলে দেনা ${tk(bill.due)}। টাকা আগে এই বিলে বসবে, বেশি দিলে পুরোনো বিলে।`, `Bill ${bill.invoice || bill.id} — owed ${tk(bill.due)}. The payment goes to this bill first.`)}</p>
            )}
            {head && (
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <span className="font-medium">{s.name}</span>
                <span className="text-right">
                    <span className="block text-xs text-muted">{L('দেনা', 'Payable')}</span>
                    <b className="tabular-nums text-amber-700">{tk(due)}</b>
                </span>
            </div>
            )}
            <Input
                className="h-14 text-2xl font-semibold tabular-nums"
                inputMode="decimal"
                placeholder={L('কত টাকা দিলেন', 'Amount paid')}
                value={pay}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setPay(e.target.value.replace(/[^\d.]/g, ''))}
                aria-label={L('কত টাকা', 'Amount')}
            />
            {chips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {chips.map(([label, x]) => (
                        <button key={x} type="button" onClick={() => setPay(String(x))} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', amt === x ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                            {label}
                        </button>
                    ))}
                </div>
            )}
            <div>
                <div className="mb-1.5 text-xs font-medium text-muted">{L('কোথা থেকে দিলেন', 'Paid from')}</div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {[...accounts.map((a) => [a.id, short(a.name)]), ['Cheque', L('চেক', 'Cheque')]].map(([v, n]) => (
                        <button key={v} type="button" aria-pressed={method === v} onClick={() => setMethod(v)} className={cx('min-h-11 truncate rounded-xl px-2 text-sm font-medium ring-1', method === v ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50')}>
                            {n}
                        </button>
                    ))}
                </div>
            </div>
            {method === 'Cheque' && (
                <div className="grid grid-cols-2 gap-2">
                    <Input inputMode="numeric" placeholder={L('চেক নম্বর', 'Cheque no.')} value={chq.no} onChange={(e) => setChq({ ...chq, no: e.target.value })} aria-label={L('চেক নম্বর', 'Cheque no.')} />
                    <Input type="date" value={chq.date} onChange={(e) => setChq({ ...chq, date: e.target.value })} aria-label={L('চেকের তারিখ', 'Cheque date')} />
                </div>
            )}
            {amt > 0 && (
                <p className={cx('rounded-xl px-3 py-2 text-sm', left > 0.5 ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900')}>
                    {left > 0.5 ? L(`এর পরে দেনা ${tk(left)}`, `Payable after this ${tk(left)}`) : left < -0.5 ? L(`দেনার চেয়ে ${tk(-left)} বেশি — অগ্রিম থাকবে, পরের কেনায় কাটবে`, `${tk(-left)} more — kept as advance`) : L('এর পরে দেনা ৳০ — সব শোধ', 'Payable after this ৳0 — all paid')}
                </p>
            )}
            <Button className="h-14 w-full text-base" disabled={!ok} onClick={save}>
                <Wallet className="h-5 w-5" /> {amt > 0 ? (method === 'Cheque' ? L(`${tk(amt)}-এর চেক দিলাম`, `Cheque of ${tk(amt)} given`) : L(`${tk(amt)} দিলাম`, `Paid ${tk(amt)}`)) : L('টাকা দিন', 'Pay')}
            </Button>
            <p className="text-center text-[11px] text-muted">
                {method === 'Cheque' ? L('চেক ব্যাংকে গেলে তবেই অ্যাকাউন্ট থেকে কাটবে; দেনা এখনই কমে।', 'The account is cut when the cheque clears; payable drops now.') : sharesBook(s.id) ? L('সাপ্লায়ার অ্যাপে যুক্ত — তাদের খাতাতেও উঠবে।', 'The supplier is on the app — it goes in their book too.') : L('দেনা এখনই কমবে।', 'Payable drops now.')}
            </p>
        </div>
    );
}
