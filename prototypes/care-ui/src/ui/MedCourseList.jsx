// "ওষুধের হিসাব" list — the same lines for doctor, pharmacy and patient (lib/medCourse.js). Each portal adds its own
// buttons through `action`. Three facts shown apart (never mixed): কেনা · চলবে কত দিন · খাওয়ার টিক (who marked it).
import { Pill } from 'lucide-react';
import { Badge } from './kit';
import { cx, digits, lx } from '../lib/format';
import { STATE_BN, courseLine } from '../lib/medCourse';

const STATE_EN = { not_bought: 'Not bought', running: 'Running', ending: 'Ending soon', out: 'Finished — needed again', done: 'Course done', stopped: 'Stopped' };
const TONE = { not_bought: 'amber', running: 'green', ending: 'amber', out: 'red', done: 'slate' };

/** "খেয়েছেন ১২/১৪ · ভুলে বাদ ১ · ইচ্ছে করে বাদ ১ (পার্শ্বপ্রতিক্রিয়া) · জানা নেই ২" — or null when nothing was marked. */
export function takenLine(t) {
    if (!t || t.taken + t.skipped + t.missed === 0) return null;
    const why = Object.keys(t.reasons || {});
    return [
        `${lx('খেয়েছেন', 'Taken')} ${digits(t.taken)}${t.expected ? `/${digits(t.expected)}` : ''}`,
        t.missed ? `${lx('ভুলে বাদ', 'Forgot')} ${digits(t.missed)}` : null,
        t.skipped ? `${lx('ইচ্ছে করে বাদ', 'Skipped on purpose')} ${digits(t.skipped)}${why.length ? ` (${why.join(', ')})` : ''}` : null,
        t.unknown ? `${lx('জানা নেই', 'Unknown')} ${digits(t.unknown)}` : null,
    ]
        .filter(Boolean)
        .join(' · ');
}

export default function MedCourseList({ rows, action, showTaken = true, who, className, empty = null }) {
    if (!rows.length) return empty;
    return (
        <ul className={cx('divide-y divide-line', className)}>
            {rows.map((r) => {
                const tl = showTaken ? takenLine(r.taken) : null;
                const where = [...new Set(r.buys.map((b) => b.where))].join(', ');
                return (
                    <li key={r.key} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 py-2.5">
                        <Pill className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                        <div className="min-w-0 flex-1 text-sm">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <b>{r.name}</b>
                                <Badge tone={TONE[r.state]}>{r.snoozed ? lx('এখনো আছে (রোগী বলেছেন)', 'Still has some (patient said)') : lx(STATE_BN[r.state], STATE_EN[r.state] || STATE_BN[r.state])}</Badge>
                                {who && <span className="text-xs text-muted">{who(r)}</span>}
                            </div>
                            <div className="text-xs text-slate-600">
                                {courseLine(r, digits)}
                                {where ? ` · ${where}` : ''}
                            </div>
                            {tl && <div className="text-xs text-slate-600">{tl} <span className="text-muted">— {lx('রোগী / পরিবারের টিক', 'ticked by patient / family')}</span></div>}
                        </div>
                        {action && <div className="flex flex-wrap gap-1.5">{action(r)}</div>}
                    </li>
                );
            })}
        </ul>
    );
}
