// Counter safety check: the same engine the doctor's Rx pad uses (allergy, same generic twice, known interaction,
// condition, child form) run on the POS cart. Shown only when something is found; "দেখেছি" hides that exact set
// until the cart changes. Advice only — the sale is never blocked here (the pharmacist decides).
//
// Size (owner 2026-11-21, short laptop screens): an ordinary warning is ONE line (first finding + "ঠিক আছে", ▾ opens
// the full list) so the cart keeps its room. A critical one (allergy, dangerous interaction) always opens in full —
// safety first, never hidden behind a tap.
import { useState } from 'react';
import { ChevronDown, ShieldAlert } from 'lucide-react';
import { safetyChecks } from '../../doctor/lib';
import { cx } from '../../../lib/format';
import { useStore } from '../../../mock/store';

// Pharmacy customer → patient profile (allergies / chronic / age) by phone, when the person is on the app.
export const patientFor = (patients, customer) => {
    const digits = (x) => String(x || '').replace(/\D/g, '').slice(-10);
    const ph = digits(customer?.phone);
    if (!ph || !customer?.id) return null;
    return (patients || []).find((p) => digits(p.phone) === ph && (!p.guardian || p.name === customer.name)) || null;
};

const bn = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

export default function SafetyBar({ lines, patient, medicineById }) {
    const { L } = useStore();
    const [seen, setSeen] = useState('');
    const [open, setOpen] = useState(false);
    const items = [...new Set(lines.map((l) => l.medicineId))].map((medicineId) => ({ medicineId }));
    if (items.length === 0) return null;
    const checks = safetyChecks(items, patient, medicineById).filter((c) => c.level !== 'info' || patient);
    const sig = checks.map((c) => c.text).join('|');
    if (!checks.length || seen === sig) return null;
    const critical = checks.some((c) => c.level === 'critical');
    const full = critical || open;
    const ok = (
        <button type="button" className="shrink-0 rounded-lg bg-white/80 px-2.5 py-1 text-xs font-medium ring-1 ring-current/20" onClick={() => setSeen(sig)} title={L('দেখেছি — ঠিক আছে, বিক্রি চালু রাখুন', 'Seen — OK, keep selling')}>
            {full ? L('দেখেছি — ঠিক আছে, বিক্রি চালু রাখুন', 'Seen — OK, keep selling') : L('ঠিক আছে', 'OK')}
        </button>
    );

    if (!full)
        return (
            <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-2.5 py-1.5 text-[13px] text-amber-950 ring-1 ring-amber-200">
                <button type="button" onClick={() => setOpen(true)} aria-expanded={false} className="flex min-h-8 min-w-0 flex-1 items-center gap-1.5 text-left">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
                    <span className="min-w-0 flex-1 truncate">
                        <b>{L('দেখে নিন:', 'Check:')}</b> {checks[0].text}
                    </span>
                    {checks.length > 1 && <span className="shrink-0 rounded-full bg-amber-200/70 px-1.5 text-[11px] font-semibold">+{bn(checks.length - 1)}</span>}
                    <ChevronDown className="h-4 w-4 shrink-0 text-amber-700" />
                </button>
                {ok}
            </div>
        );

    return (
        <div className={cx('rounded-xl p-3 text-sm ring-1', critical ? 'bg-rose-50 text-rose-950 ring-rose-300' : 'bg-amber-50 text-amber-950 ring-amber-200')}>
            <button type="button" onClick={() => !critical && setOpen(false)} aria-expanded className={cx('flex w-full items-center gap-2 text-left font-semibold', critical && 'cursor-default')}>
                <ShieldAlert className={cx('h-4 w-4', critical ? 'text-rose-700' : 'text-amber-700')} />
                <span className="flex-1">
                    {critical ? L('থামুন — দেখে দিন', 'Stop — check this') : L('একবার দেখে নিন', 'Please check')}
                    {patient && <span className="font-normal opacity-70"> · {patient.name}</span>}
                </span>
                {!critical && <ChevronDown className="h-4 w-4 rotate-180 text-amber-700" />}
            </button>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">
                {checks.map((c) => (
                    <li key={c.text}>{c.text}</li>
                ))}
            </ul>
            <div className="mt-2 [&>button]:w-full [&>button]:py-1.5">{ok}</div>
        </div>
    );
}
