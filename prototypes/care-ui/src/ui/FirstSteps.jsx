// প্রথম দিনের কার্ড — what a report page shows in a brand-new shop (owner 2026-11-24: "খালি দোকান" check). Instead of
// a page full of ৳০ cards, empty charts and "অন্য দিন বাছুন" (wrong advice when there is no day to pick), one card says
// what will appear here and gives the one or two real first steps. Used by কেনা-বেচার হিসাব, স্টকের হিসাব, লাভ-লোকসান …
//   <FirstSteps icon={BarChart3} title="…" text="…" steps={[{ to: '/pharmacy/pos', label: 'প্রথম বিক্রি' }, { to, label }]} />
// The first step is the main (filled) button; the rest are outline.

import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { cx } from '../lib/format';

export default function FirstSteps({ icon: Icon = Sparkles, title, text, steps = [], className }) {
    return (
        <div className={cx('rounded-2xl border border-dashed border-brand-200 bg-brand-50/50 px-5 py-8 text-center', className)}>
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand-700 ring-1 ring-brand-100">
                <Icon className="h-7 w-7" />
            </span>
            <div className="mt-3 text-base font-semibold">{title}</div>
            {text && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{text}</p>}
            {steps.length > 0 && (
                <div className="mt-4 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
                    {steps.map((s, i) => (
                        <Link
                            key={s.to}
                            to={s.to}
                            className={cx(
                                'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-medium',
                                i === 0 ? 'bg-brand-700 text-white shadow-sm hover:bg-brand-800' : 'bg-white text-brand-800 ring-1 ring-line hover:bg-slate-50',
                            )}
                        >
                            {s.icon && <s.icon className="h-4 w-4" />}
                            {s.label}
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}
