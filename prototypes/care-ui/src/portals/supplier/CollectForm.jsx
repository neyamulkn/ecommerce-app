// ONE collection form for the whole supplier side — হিসাব → টাকা আদায়, হোম "আজ কোথায় টাকা তুলবেন", ডেলিভারি রুট,
// ভিজিটের লিস্ট "টাকা নিন", and the payment part of "অর্ডার নিন" (PayFields with its own ready amounts).
//   ready amounts (AmountChips) → method ক্যাশ / bKash / Nagad / Rocket / চেক
//   mobile money: TrxID or last 4 digits (optional) · চেক: number + bank + date → waits as "চেক — জমার অপেক্ষায়"
//   until হিসাব → "জমা হয়েছে" (cleared = paid) / "ফেরত এসেছে" (bounced = due stays, PayHabit counts it).
// Saved through the one collection action: sup_recordCollection(outletId, amount, method, by, { trx } | { cheque }).
import { useState } from 'react';
import { useStore } from '../../mock/store';
import { Button, Field, Input } from '../../ui/kit';
import { cx, localDay, taka, fmtDate, lx } from '../../lib/format';
import { OUR_OUTLET } from '../../mock/supplierSync';
import AmountChips from './AmountChips';

export const PAY_METHODS = [
    { value: 'Cash', get label() { return lx('ক্যাশ', 'Cash'); } }, // not "নগদ" — that reads as the Nagad wallet; getter = follows the language switch
    { value: 'bKash', get label() { return lx('বিকাশ', 'bKash'); } },
    { value: 'Nagad', get label() { return lx('নগদ', 'Nagad'); } },
    { value: 'Rocket', get label() { return lx('রকেট', 'Rocket'); } },
    { value: 'Cheque', get label() { return lx('চেক', 'Cheque'); } },
];
const MOBILE = ['bKash', 'Nagad', 'Rocket'];
const BANKS = ['Sonali Bank', 'Janata Bank', 'Agrani Bank', 'Rupali Bank', 'Islami Bank', 'Dutch-Bangla Bank', 'BRAC Bank', 'City Bank', 'Pubali Bank', 'Uttara Bank'];

/** A fresh draft (amount prefilled when given). */
export const newPay = (amount = '') => ({ amount: amount ? String(amount) : '', method: 'Cash', trx: '', chqNo: '', bank: '', chqDate: localDay() });
/** Amount > 0; a cheque also needs its number, bank and date. */
export const payOk = (p) => parseFloat(p.amount) > 0 && (p.method !== 'Cheque' || (p.chqNo.trim() && p.bank.trim() && !!p.chqDate));
/** Extra fields for the collection row: { trx } | { cheque: { no, bank, date } } | {}. */
export const payExtraOf = (p) =>
    p.method === 'Cheque' ? { cheque: { no: p.chqNo.trim(), bank: p.bank.trim(), date: p.chqDate } } : MOBILE.includes(p.method) && p.trx.trim() ? { trx: p.trx.trim() } : {};

/** One line under the form: what happens after the tap, for this shop + method. */
export const afterSave = (outletId, method) =>
    method === 'Cheque'
        ? lx(`চেক জমা হলে তবেই বাকি কমবে${outletId === OUR_OUTLET ? '' : ' — দোকান এখনই রসিদ SMS পাবে'}।`, `Due drops only when the cheque clears${outletId === OUR_OUTLET ? '' : ' — the shop gets a receipt SMS now'}.`)
        : outletId === OUR_OUTLET
          ? lx('দোকান অ্যাপে "ঠিক আছে" দিলেই দুই দিকের বাকি কমবে।', 'Due drops on both sides once the shop taps "OK" in the app.')
          : lx('বাকি এখনই কমবে, দোকান রসিদ SMS পাবে।', 'Due drops now; the shop gets a receipt SMS.');

/** "চেক 004512 · Sonali Bank · ২০ নভে" / "bKash · 8K2Q" / "ক্যাশ" — how a collection row was paid. */
export const payHow = (c) => {
    const m = PAY_METHODS.find((x) => x.value === c.method)?.label || c.method;
    if (c.cheque) return `${lx('চেক', 'Cheque')} ${c.cheque.no} · ${c.cheque.bank} · ${fmtDate(c.cheque.date)}`;
    return c.trx ? `${m} · ${c.trx}` : m;
};

/** The fields only (amount, ready amounts, method, TrxID / cheque) — for forms that bring their own buttons. */
export function PayFields({ outletId, value: p, onChange, chips, placeholder, autoFocus = true, big = false }) {
    const { L } = useStore();
    const set = (patch) => onChange({ ...p, ...patch });
    return (
        <div className="space-y-2">
            <Input autoFocus={autoFocus} data-autofocus={autoFocus || undefined} onFocus={(e) => e.target.select()} className={big ? 'h-14 text-2xl font-semibold tabular-nums' : undefined} inputMode="decimal" value={p.amount} onChange={(e) => set({ amount: e.target.value })} placeholder={placeholder || L('কত টাকা নিলেন', 'Amount taken')} aria-label={L('টাকা', 'Amount')} />
            {/* ready amounts so the collector rarely types: full due, the part past credit days, half (or the caller's own) */}
            {chips !== undefined ? chips : <AmountChips outletId={outletId} value={p.amount} onPick={(v) => set({ amount: v })} />}
            {/* how it came — always in sight as one row of buttons (same as the pharmacy's টাকা নিন sheet): a bKash payment
                saved as cash makes the evening cash not match */}
            <div className="text-xs font-medium text-muted">{L('কীভাবে দিলেন', 'How they paid')}</div>
            <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={L('কীভাবে দিল', 'How paid')}>
                {PAY_METHODS.map((m) => (
                    <button key={m.value} type="button" role="radio" aria-checked={p.method === m.value} onClick={() => set({ method: m.value })} className={cx('min-h-11 rounded-xl px-1 text-sm font-medium ring-1', p.method === m.value ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50')}>
                        {m.label}
                    </button>
                ))}
            </div>
            {MOBILE.includes(p.method) && <Input value={p.trx} onChange={(e) => set({ trx: e.target.value })} placeholder={L('TrxID বা শেষ ৪ সংখ্যা (ঐচ্ছিক)', 'TrxID or last 4 digits (optional)')} aria-label="TrxID" />}
            {p.method === 'Cheque' && (
                <div className="grid grid-cols-2 gap-2">
                    <Input value={p.chqNo} onChange={(e) => set({ chqNo: e.target.value })} inputMode="numeric" placeholder={L('চেক নং', 'Cheque no.')} aria-label={L('চেক নং', 'Cheque no.')} />
                    <Input value={p.bank} onChange={(e) => set({ bank: e.target.value })} list="sup-bank-list" placeholder={L('ব্যাংক', 'Bank')} aria-label={L('ব্যাংক', 'Bank')} />
                    <datalist id="sup-bank-list">
                        {BANKS.map((b) => (
                            <option key={b} value={b} />
                        ))}
                    </datalist>
                    <Field label={L('চেকের তারিখ', 'Cheque date')} className="col-span-2">
                        <Input type="date" value={p.chqDate} onChange={(e) => set({ chqDate: e.target.value })} />
                    </Field>
                </div>
            )}
        </div>
    );
}

/**
 * Inline form with its own বাতিল / সেভ (home, route, visit list). by = who holds the money (MR / van man / Office).
 * prefill = the amount to start with (e.g. the overdue part on the MR's visit card).
 */
export default function CollectForm({ outletId, by = 'Office', prefill, onDone, onCancel, head = true }) {
    // head = the name + বাকি box; off inside a drawer whose title already says both
    const { supplierOutletBook = [], sup_recordCollection, L } = useStore();
    const o = supplierOutletBook.find((x) => x.id === outletId);
    // the usual case is the full due → already in the box (prefill = a caller's own amount, e.g. this delivery)
    const [p, setP] = useState(() => newPay(prefill ?? (o?.outstanding > 0 ? Math.round(o.outstanding) : '')));
    const ok = payOk(p);
    const n = parseFloat(p.amount) || 0;
    const save = () => {
        if (!ok) return;
        sup_recordCollection(outletId, n, p.method, by, payExtraOf(p));
        onDone?.();
    };
    return (
        <div className="space-y-3">
            {o && head && (
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                    <span className="font-medium">{o.name}</span>
                    <span className="text-right">
                        <span className="block text-xs text-muted">{L('বাকি', 'Due')}</span>
                        <b className="tabular-nums text-rose-700">{taka(o.outstanding || 0)}</b>
                    </span>
                </div>
            )}
            <PayFields big outletId={outletId} value={p} onChange={setP} placeholder={L('কত টাকা', 'How much')} />
            {/* the next question is "এখন কত বাকি?" — answered while typing (a cheque moves nothing until it clears) */}
            {o && n > 0 && p.method !== 'Cheque' && (
                <p className={cx('rounded-xl px-3 py-2 text-sm', (o.outstanding || 0) - n > 0.5 ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900')}>
                    {(o.outstanding || 0) - n > 0.5 ? L(`এর পরে বাকি ${taka((o.outstanding || 0) - n)}`, `Due after this ${taka((o.outstanding || 0) - n)}`) : (o.outstanding || 0) - n < -0.5 ? L(`বাকির চেয়ে ${taka(-((o.outstanding || 0) - n))} বেশি — অঙ্কটা আবার দেখুন`, `${taka(-((o.outstanding || 0) - n))} more than the due — check the amount`) : L('এর পরে বাকি ৳০ — সব শোধ', 'Due after this ৳0 — all paid')}
                </p>
            )}
            <Button className="h-14 w-full text-base" disabled={!ok} onClick={save}>
                {n > 0 ? `${taka(n)} ${p.method === 'Cheque' ? L('চেক নিলাম', 'cheque taken') : L('নিলাম', 'taken')}` : L('টাকা নিলাম', 'Money taken')}
            </Button>
            <p className="text-center text-[11px] text-muted">{afterSave(outletId, p.method)}</p>
            {onCancel && (
                <button type="button" onClick={onCancel} className="block min-h-10 w-full text-sm text-muted">
                    {L('বাতিল', 'Cancel')}
                </button>
            )}
        </div>
    );
}

/** A cheque that waits for the bank: two answers, one tap each. */
export function ChequeActions({ c, className }) {
    const { sup_chequeResult, L } = useStore();
    if (c.cheque?.state !== 'pending') return null;
    return (
        <span className={cx('inline-flex gap-1.5', className)}>
            <Button size="sm" variant="outline" onClick={() => sup_chequeResult(c.id, true)}>
                {L('জমা হয়েছে', 'Cleared')}
            </Button>
            <Button size="sm" variant="ghost" className="text-rose-700" onClick={() => sup_chequeResult(c.id, false)}>
                {L('ফেরত এসেছে', 'Bounced')}
            </Button>
        </span>
    );
}
