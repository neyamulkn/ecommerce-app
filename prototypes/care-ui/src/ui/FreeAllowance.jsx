// The free allowance on screen — same two pieces in every portal (rule: lib/allowance.js):
//   <FreeLine a={a} />    "আজ ফ্রি বাকি ২/৩" — small, only on free plans
//   <FreeUsedUp a={a} />  "আজকের ৩টা ফ্রি শেষ — কাল সকালে আবার ৩টা" + what the paid plan gives
// useAllowance(account, meterKey) → the rule with used / left, or null (no limit).

import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useStore } from '../mock/store';
import { allowanceOf } from '../lib/allowance';
import { cx, fmtNum, lx } from '../lib/format';

// callers pass `what` / `paid` in Bangla; in English a Bangla word is swapped for a plain one
const hasBn = (s) => /[\u0980-\u09FF]/.test(String(s || ''));

export const useAllowance = (account, key) => allowanceOf(useStore(), account, key);

/** true = may run now (no limit, or some free left). */
export const canRun = (a) => !a || a.left > 0;

export function FreeLine({ a, className }) {
    if (!a) return null;
    return (
        <span className={cx('inline-flex items-center gap-1 text-xs', a.left ? 'text-violet-800' : 'text-amber-800', className)}>
            <Sparkles className="h-3.5 w-3.5" />
            {a.left
                ? lx(`${a.perBn} ফ্রি বাকি ${fmtNum(a.left)}/${fmtNum(a.n)}`, `Free left ${a.perEn || 'today'}: ${a.left}/${a.n}`)
                : lx(`${a.titleBn} ফ্রি শেষ — ${a.resetBn} আবার`, `${a.titleEn || "Today's"} free uses are over — more ${a.resetEn || 'tomorrow'}`)}
        </span>
    );
}

/**
 * what: the feature in plain words ("AI রোগী যাচাই") · paid: what to buy ("প্রো" / "AI Care অ্যাড-অন") · to: where to buy
 */
export function FreeUsedUp({ a, what, paid, to, className }) {
    if (!a || a.left > 0) return null;
    return (
        <div className={cx('rounded-2xl bg-amber-50 p-4 text-amber-950 ring-1 ring-amber-200', className)}>
            <div className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-4 w-4" /> {lx(`${a.titleBn} ${fmtNum(a.n)}টা ফ্রি ${what || ''} শেষ`, `${a.titleEn || "Today's"} ${a.n} free ${what && !hasBn(what) ? what : 'uses'} are over`)}
            </div>
            <p className="mt-1 text-sm">
                {lx(
                    `${a.resetBn} আবার ${fmtNum(a.n)}টা পাবেন — কিছুই হারাবে না। ${paid ? `${paid} নিলে সীমা নেই।` : ''}`,
                    `You get ${a.n} more ${a.resetEn || 'tomorrow'} — nothing is lost. ${paid ? `${hasBn(paid) ? 'A paid plan' : paid} has no limit.` : ''}`,
                )}
            </p>
            {to && (
                <Link to={to} className="mt-2 inline-flex h-10 items-center rounded-xl bg-white px-3 text-sm font-medium text-amber-900 ring-1 ring-amber-300">
                    {lx('প্ল্যান দেখুন', 'See plans')}
                </Link>
            )}
        </div>
    );
}
