// কর্মজীবন — one vertical line: year · degree or post · where. Used on the doctor's own profile and the public page.
import { Briefcase, GraduationCap } from 'lucide-react';
import { cx, digits, lx } from '../lib/format';
import { careerTimeline } from '../lib/doctorProfile';

const span = (r) => {
    if (r.kind === 'edu') return r.year ? digits(r.year) : '';
    const now = lx('এখন', 'Now');
    if (!r.year) return r.current ? now : '';
    return `${digits(r.year)} — ${r.end === 'now' ? now : r.end ? digits(r.end) : ''}`.replace(/ — $/, '');
};

export default function CareerTimeline({ doctor, className }) {
    const rows = careerTimeline(doctor);
    if (!rows.length) return null;
    return (
        <ol className={cx('relative space-y-3 border-l-2 border-line pl-5', className)}>
            {rows.map((r, i) => {
                const Icon = r.kind === 'edu' ? GraduationCap : Briefcase;
                return (
                    <li key={i} className="relative">
                        <span className={cx('absolute -left-[31px] grid h-6 w-6 place-items-center rounded-full ring-4 ring-white', r.current ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600')}>
                            <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="text-xs font-medium text-muted">{span(r)}</div>
                        <div className="text-[15px] font-semibold">{r.title}{r.current && <span className="ml-1.5 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800">{lx('এখন', 'Now')}</span>}</div>
                        {r.sub && <div className="text-sm text-muted">{r.sub}</div>}
                    </li>
                );
            })}
        </ol>
    );
}
