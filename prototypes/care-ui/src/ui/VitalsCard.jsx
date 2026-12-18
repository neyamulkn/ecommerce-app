// Shared "মাপের রেকর্ড" card — readings taken at network pharmacies, shown to the patient and their doctor.
// Read-only. Latest reading big, the rest as a short list with ↑↓ against the previous one.

import { HeartPulse } from 'lucide-react';
import { useStore } from '../mock/store';
import { shopOf } from '../lib/shop';
import { cx, fmtDate, lx } from '../lib/format';
import { FIELDS, VLEVEL, filled, show, trend } from '../lib/vitals';

export default function VitalsCard({ patientId, title = lx('মাপের রেকর্ড', 'Health readings'), limit = 5, className }) {
    const st = useStore();
    const { vitals = [], networkPharmacies = [] } = st;
    const rows = vitals.filter((v) => v.patientId === patientId).sort((a, b) => b.at.localeCompare(a.at));
    if (!rows.length) return null;
    const [last, ...rest] = rows;
    const place = (v) => (v.by === 'shifa' ? shopOf(st).name : networkPharmacies.find((p) => p.id === v.by)?.name || '');
    const label = (k) => FIELDS.find((f) => f.key === k).label.split(' (')[0];
    return (
        <div className={cx('rounded-2xl border border-line bg-white p-4', className)}>
            <div className="mb-3 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold"><HeartPulse className="h-4 w-4 text-rose-600" /> {title}</span>
                <span className="text-[11px] text-muted">{lx('ফার্মেসিতে মাপা', 'Measured at the pharmacy')}</span>
            </div>
            <div className={cx('rounded-xl p-3 ring-1', VLEVEL[last.level ?? 0].box)}>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {filled(last).map((k) => (
                        <span key={k} className="text-sm">
                            <span className="text-xs opacity-75">{label(k)}</span>{' '}
                            <b className="tabular-nums">{show(k, last)}</b>
                            {trend(k, last, rest[0]) && trend(k, last, rest[0]) !== '=' && <span className="ml-0.5">{trend(k, last, rest[0])}</span>}
                        </span>
                    ))}
                </div>
                <div className="mt-1 text-[11px] opacity-75">{fmtDate(last.at)} · {place(last)} · {VLEVEL[last.level ?? 0].label}</div>
            </div>
            {rest.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {rest.slice(0, limit - 1).map((v) => (
                        <li key={v.id} className="flex items-center gap-2">
                            <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', VLEVEL[v.level ?? 0].dot)} />
                            <span className="w-20 shrink-0 text-muted">{fmtDate(v.at)}</span>
                            <span className="truncate">{filled(v).filter((k) => k !== 'weight').map((k) => `${label(k)} ${show(k, v)}`).join(' · ')}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
