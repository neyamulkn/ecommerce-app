// One payment screen (inline in the desktop/tablet cart pane, bottom sheet on phones):
// Cash (quick notes + big change) · bKash / Nagad / Card · বাকি · ভাগ (split); part-paid → due; credit-limit approval.

import { useState } from 'react';
import { ShieldCheck, X, UserCog } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { MANAGER_PIN } from '../../../mock/slices/pharmacySales';
import { Button, Input } from '../../../ui/kit';
import { taka, cx, nameOf } from '../../../lib/format';
import { BLOCKER_TEXT, quickCash, round2 } from './logic';
import { methodLabel, isMobileMethod } from '../../../mock/slices/pharmacyStock';

// "নগদ" is also the Nagad wallet, so Cash = "ক্যাশ" to avoid mix-ups at the counter.
const LABEL = { Cash: ['ক্যাশ', 'Cash'], bKash: ['বিকাশ', 'bKash'], Nagad: ['নগদ', 'Nagad'], Rocket: ['রকেট', 'Rocket'], Upay: ['উপায়', 'Upay'], Card: ['কার্ড', 'Card'], Due: ['বাকি', 'Due'], Split: ['ভাগে', 'Split'] };
/** Mobile money: an optional proof (TrxID or the sender's last 4 digits) is kept on the sale as `ref` — day close lists the ones without. */
export const MFS = ['bKash', 'Nagad'];

/** One light, optional box — never blocks the sale. */
function RefInput({ pay, setPay, compact, L, onSubmit }) {
    return (
        <input
            value={pay.ref || ''}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), onSubmit?.(e.ctrlKey || e.metaKey))}
            onChange={(e) => setPay({ ...pay, ref: e.target.value.replace(/[^\w-]/g, '').slice(0, 20) })}
            placeholder={L('TrxID / নম্বরের শেষ ৪ সংখ্যা (ঐচ্ছিক)', 'TrxID / last 4 digits (optional)')}
            aria-label={L('TrxID বা পাঠানো নম্বরের শেষ ৪ সংখ্যা', 'TrxID or sender’s last 4 digits')}
            className={cx('mt-2 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand-500', compact ? 'h-9' : 'h-11')}
        />
    );
}

export function PayPanel({ calc, pay, setPay, methods, allowDue, customer, canCredit, onCreditApproved, onCustomer, receivedRef, onSubmit, compact, note }) {
    const { L, stk_accounts = [] } = useStore();
    const [pin, setPin] = useState('');
    const [pinReason, setPinReason] = useState('');
    const [pinErr, setPinErr] = useState('');
    const options = [...methods, allowDue && 'Due', methods.length > 1 && 'Split'].filter(Boolean);
    const isDue = pay.method === 'Due';
    const isSplit = pay.method === 'Split';
    const payable = calc.payable;
    // ভাগে: the first row holds "the rest" by itself — type বিকাশ ৫০ in row 2 and row 1 becomes ক্যাশ ২২ (owner 2026-11-23:
    // opening "ভাগে" showed "বাকি খাতায় যাবে ৳৭২" before anything was typed). Editing row 1 yourself stops that.
    const setRow = (i, patch) => {
        // a typed amount marks its row; when exactly ONE row is still untouched it always holds the rest of the bill —
        // "ক্যাশ ২০০" fills "বিকাশ ৭০" by itself, whichever row was typed first (field test 2026-11-27: typing the cash row
        // left bKash at ০ and showed "বাকি খাতায় যাবে ৳৭০")
        let split = pay.split.map((p, j) => (j === i ? { ...p, ...patch, ...('amount' in patch ? { typed: true } : {}) } : p));
        const open = split.filter((p) => !p.typed);
        if ('amount' in patch && open.length === 1) {
            const typedSum = split.reduce((a, p) => a + (p.typed ? parseFloat(p.amount) || 0 : 0), 0);
            split = split.map((p) => (p === open[0] ? { ...p, amount: String(Math.max(0, round2(payable - typedSum))) } : p));
        }
        setPay({ ...pay, split });
    };
    const label = (m) => (m === 'Due' || m === 'Split' ? L(...LABEL[m]) : methodLabel(m, stk_accounts)); // the owner's account names
    const choose = (m) => {
        if (m === 'Split') {
            // start ready: first method = the whole bill, second empty — nothing goes to due unless someone types it
            const [m1, m2] = [methods[0], methods.find((x) => x !== methods[0]) || methods[0]];
            return setPay({ ...pay, method: m, received: null, creditOk: false, split: [{ method: m1, amount: String(round2(payable)) }, { method: m2, amount: '' }] });
        }
        setPay({ ...pay, method: m, received: null, creditOk: false });
        // বাকি for a walk-in → the customer list opens by itself (owner walk-through: one step, not a red note)
        if (m === 'Due' && !customer?.id) onCustomer?.();
    };
    // laptop / desktop (compact): the 6 method chips become ONE dropdown at the start of the amount row — a whole row
    // less, so the cart list keeps its space on short laptop screens (owner 2026-11-21). Phone keeps the big chips.
    const methodSelect = compact && (
        <select
            data-tour="pos-methods"
            value={pay.method}
            onChange={(e) => choose(e.target.value)}
            aria-label={L('পেমেন্টের মাধ্যম', 'Payment method')}
            className={cx('h-10 w-[5.5rem] shrink-0 rounded-xl border border-line bg-white px-2 text-sm font-semibold outline-none focus:border-brand-500', isDue ? 'text-amber-800' : 'text-ink')}
        >
            {options.map((m) => (
                <option key={m} value={m}>
                    {label(m)}
                </option>
            ))}
        </select>
    );

    return (
        <div className={compact ? 'space-y-2' : 'space-y-3'}>
            {/* due / split have no amount row → the dropdown stands alone */}
            {compact && (isDue || isSplit) && <div className="flex items-center gap-2">{methodSelect}<span className="text-xs text-muted">{isDue ? L('পুরো টাকা বাকি খাতায়', 'All on due') : L('কয়েক মাধ্যমে ভাগ করে', 'Split across methods')}</span></div>}
            {!compact && (
            <div data-tour="pos-methods" role="radiogroup" aria-label={L('পেমেন্টের মাধ্যম', 'Payment method')} className={cx('grid gap-1', options.length > 4 ? 'grid-cols-4' : 'grid-cols-3')}>
                {options.map((m) => (
                    <button
                        key={m}
                        role="radio"
                        aria-checked={pay.method === m}
                        onClick={() => choose(m)}
                        className={cx(
                            'min-w-0 truncate px-0.5 font-semibold ring-1 transition',
                            compact ? 'h-8 rounded-lg text-xs' : 'h-11 rounded-xl text-sm',
                            pay.method === m ? 'bg-brand-700 text-white ring-brand-700' : m === 'Due' ? 'bg-white text-amber-800 ring-line' : 'bg-white text-slate-700 ring-line hover:bg-slate-50',
                        )}
                    >
                        {label(m)}
                    </button>
                ))}
            </div>
            )}

            {!isDue && !isSplit && (
                <div>
                    <div className="flex items-stretch gap-2">
                        {methodSelect}
                        <label className={cx('flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100', compact ? 'h-10' : 'h-14')}>
                            <span className="shrink-0 text-xs text-muted">{pay.method === 'Cash' ? L('নিলাম', 'Received') : compact ? L('পেলাম', 'got') : `${label(pay.method)} ${L('পেলাম', 'got')}`}</span>
                            <input
                                ref={receivedRef}
                                inputMode="decimal"
                                className={cx('h-full w-full min-w-0 bg-transparent text-right font-bold tabular-nums outline-none', compact ? 'text-lg' : 'text-2xl')}
                                placeholder={String(payable)}
                                value={pay.received ?? String(payable)}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => setPay({ ...pay, received: e.target.value.replace(/[^\d.]/g, '') })}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        onSubmit?.(e.ctrlKey || e.metaKey);
                                    }
                                }}
                                aria-label={L('নেওয়া টাকা', 'Amount received')}
                            />
                        </label>
                        {compact && pay.method === 'Cash' &&
                            [null, ...quickCash(payable).slice(0, 2)].map((v) => (
                                <button key={v ?? 'exact'} onClick={() => setPay({ ...pay, received: v == null ? null : String(v) })} className={cx('h-10 shrink-0 rounded-lg px-2 text-xs font-semibold tabular-nums ring-1', (v == null ? pay.received == null : pay.received === String(v)) ? 'bg-brand-50 text-brand-800 ring-brand-200' : 'ring-line')}>
                                    {v == null ? L('ঠিক', 'Exact') : taka(v)}
                                </button>
                            ))}
                    </div>
                    {!compact && pay.method === 'Cash' && (
                        <div className="mt-2 grid grid-cols-4 gap-1.5">
                            <button onClick={() => setPay({ ...pay, received: null })} className={cx('h-11 rounded-lg text-sm font-semibold ring-1', pay.received == null ?'bg-brand-50 text-brand-800 ring-brand-200' : 'ring-line')}>
                                {L('ঠিক টাকা', 'Exact')}
                            </button>
                            {quickCash(payable).map((v) => (
                                <button key={v} onClick={() => setPay({ ...pay, received: String(v) })} className={cx('h-11 rounded-lg text-sm font-semibold tabular-nums ring-1', pay.received === String(v) ? 'bg-brand-50 text-brand-800 ring-brand-200' : 'ring-line')}>
                                    {taka(v)}
                                </button>
                            ))}
                        </div>
                    )}
                    {isMobileMethod(pay.method, stk_accounts) && <RefInput pay={pay} setPay={setPay} compact={compact} L={L} onSubmit={onSubmit} />}
                </div>
            )}

            {isSplit && (
                <div className="space-y-1.5">
                    {/* one slim row per method — same height as the single-payment row (the kit Select/Input are
                        full-width h-12, which pushed the amount box off the panel) */}
                    {pay.split.map((p, i) => {
                        const rest = Math.max(0, round2(payable - (calc.splitSum - (parseFloat(p.amount) || 0))));
                        return (
                            <div key={i} className={cx('flex items-center gap-1.5', compact ? 'h-10' : 'h-12')}>
                                <select
                                    value={p.method}
                                    onChange={(e) => setRow(i, { method: e.target.value })}
                                    aria-label={L('মাধ্যম', 'Method')}
                                    className="h-full w-[6.5rem] shrink-0 truncate rounded-xl border border-line bg-white px-2 text-sm font-semibold outline-none focus:border-brand-500"
                                >
                                    {methods.map((m) => (
                                        <option key={m} value={m}>
                                            {label(m)}
                                        </option>
                                    ))}
                                </select>
                                <label className="flex h-full min-w-0 flex-1 items-center rounded-xl border border-line bg-white px-2.5 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
                                    <span className="text-sm text-muted">৳</span>
                                    <input
                                        inputMode="decimal"
                                        className={cx('h-full w-full min-w-0 bg-transparent text-right font-bold tabular-nums outline-none', compact ? 'text-base' : 'text-lg')}
                                        placeholder="0"
                                        value={p.amount}
                                        onFocus={(e) => e.target.select()}
                                        onChange={(e) => setRow(i, { amount: e.target.value.replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[^\d.]/g, '') })}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                onSubmit?.(e.ctrlKey || e.metaKey);
                                            }
                                        }}
                                        aria-label={`${label(p.method)} ${L('টাকা', 'amount')}`}
                                    />
                                </label>
                                {rest > 0.009 && Math.abs(rest - (parseFloat(p.amount) || 0)) > 0.009 && (
                                    // says the amount, not "বাকিটা" — that read like "put it on due" (2026-11-27)
                                    <button className="h-full shrink-0 rounded-lg px-2 text-xs font-medium tabular-nums text-brand-700 ring-1 ring-line hover:bg-slate-50" onClick={() => setRow(i, { amount: String(rest) })} title={L('বিলের বাকি টাকা এই মাধ্যমে নিন', 'Take the rest of the bill by this method')}>
                                        {taka(rest)} {L('এখানে', 'here')}
                                    </button>
                                )}
                                {pay.split.length > 2 && (
                                    <button className="grid h-full w-8 shrink-0 place-items-center text-rose-600" onClick={() => setPay({ ...pay, split: pay.split.filter((_, j) => j !== i) })} aria-label={L('সরান', 'Remove')}>
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                        );
                    })}
                    <div className="flex items-center justify-between text-sm">
                        <button className="min-h-11 font-medium text-brand-700" onClick={() => setPay({ ...pay, split: [...pay.split, { method: methods[methods.length - 1] || 'Card', amount: '' }] })}>
                            + {L('আরেকটি মাধ্যম', 'Add method')}
                        </button>
                        <span className={cx('tabular-nums', Math.abs(calc.splitSum - payable) < 0.01 ? 'text-emerald-700' : 'text-muted')}>
                            {taka(calc.splitSum)} / {taka(payable)}
                        </span>
                    </div>
                    {pay.split.some((p) => isMobileMethod(p.method, stk_accounts) && parseFloat(p.amount) > 0) && <RefInput pay={pay} setPay={setPay} compact={compact} L={L} onSubmit={onSubmit} />}
                </div>
            )}

            {(calc.change > 0 || calc.dueLeft > 0.009) && (
                <div className={cx('flex items-center justify-between rounded-2xl px-4', compact ? 'py-1.5' : 'py-4', calc.change > 0 ? 'bg-emerald-50 text-emerald-800 ring-2 ring-emerald-300' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200')} aria-live="polite">
                    <span className={cx('font-bold', calc.change > 0 ? 'text-lg' : 'text-sm')}>{calc.change > 0 ? (
                            L('ফেরত দিন', 'Give change')
                        ) : customer?.id ? (
                            // whose khata — the cashier checks the name before tapping (full-day walk 2026-11-25)
                            <button type="button" className="text-left underline decoration-dotted underline-offset-4" onClick={onCustomer} title={L('কাস্টমার বদলান', 'Change customer')}>
                                {L(`${nameOf(customer.name)} বাকিতে যাবে`, `Goes to ${customer.name}'s due`)}
                            </button>
                        ) : (
                            L('বাকি খাতায় যাবে', 'Goes to due')
                        )}</span>
                    <span className={cx('font-bold tabular-nums', calc.change > 0 ? (compact ? 'text-2xl' : 'text-5xl') : 'text-3xl')}>{taka(calc.change > 0 ? calc.change : calc.dueLeft)}</span>
                </div>
            )}
            {note && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{note}</p>}

            {calc.blockers.includes('walkin_due') && (
                <button onClick={onCustomer} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-rose-50 px-3 text-left text-sm text-rose-700 ring-1 ring-rose-200">
                    <UserCog className="h-4 w-4 shrink-0" /> {L(...BLOCKER_TEXT.walkin_due)}
                </button>
            )}
            {['due_off', 'split_cash'].filter((b) => calc.blockers.includes(b)).map((b) => (
                <p key={b} className="text-sm text-rose-600">
                    {L(...BLOCKER_TEXT[b])}
                </p>
            ))}

            {calc.overLimit && (
                <div className={cx('space-y-2 rounded-2xl p-3 text-sm ring-1', pay.creditOk ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-rose-50 text-rose-800 ring-rose-200')}>
                    <div className="font-medium">
                        {pay.creditOk ? '✓ ' : ''}
                        {L('বাকির সীমা পার', 'Credit limit exceeded')}: {taka(customer.due)} + {taka(calc.dueLeft)} = {taka(calc.projected)} ({L('সীমা', 'limit')} {taka(customer.limit || 0)})
                    </div>
                    {!pay.creditOk &&
                        (canCredit ? (
                            <Button
                                size="sm"
                                variant="soft"
                                className="h-11"
                                onClick={() => {
                                    onCreditApproved(L('নিজ অনুমতিতে', 'Own permission'), false, calc.projected);
                                    setPay({ ...pay, creditOk: true });
                                }}
                            >
                                <ShieldCheck className="h-4 w-4" /> {L('আমার অনুমতিতে বাকি দিন (অডিট)', 'Allow on my permission (audited)')}
                            </Button>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex gap-2">
                                    <Input inputMode="numeric" type="password" maxLength={6} placeholder={L('ম্যানেজারের PIN', 'Manager PIN')} aria-label={L('ম্যানেজারের PIN', 'Manager PIN')} value={pin} onChange={(e) => (setPin(e.target.value), setPinErr(''))} className="w-32 text-center" />
                                    <Input placeholder={L('কারণ', 'Reason')} value={pinReason} onChange={(e) => setPinReason(e.target.value)} />
                                </div>
                                {pinErr && <p className="text-xs">{pinErr}</p>}
                                <Button
                                    size="sm"
                                    className="h-11"
                                    disabled={!pin || !pinReason.trim()}
                                    onClick={() => {
                                        if (pin !== MANAGER_PIN) return setPinErr(L('PIN ভুল (ডেমো ১২৩৪)', 'Wrong PIN (demo 1234)'));
                                        onCreditApproved(pinReason.trim(), true, calc.projected);
                                        setPay({ ...pay, creditOk: true });
                                    }}
                                >
                                    <ShieldCheck className="h-4 w-4" /> {L('ম্যানেজারের অনুমোদন', 'Manager approve')}
                                </Button>
                            </div>
                        ))}
                </div>
            )}
        </div>
    );
}
