// বিভাগ বাছাই — one or more (up to 3) from Admin's list (Admin → ড্রপডাউন লিস্ট → ডাক্তার; defaults = careEngine SPECIALTY_BN). The first is the main one
// (shown on the doctor's card); tap a chosen chip to remove it. Same picker at signup and in the doctor's profile.
import { useState } from 'react';
import { X } from 'lucide-react';
import { SPECIALTY_BN } from '../lib/careEngine';
import { useStore } from '../mock/store';
import { pickListOf } from '../lib/pickLists';
import { cx, digits, lx } from '../lib/format';

export const MAX_DEPTS = 3;
export const deptBn = (k) => SPECIALTY_BN[k] || k;
// a Bangla name from Admin's list → the routing key when it is a known department, else the name itself is the key
const KEY_OF = Object.fromEntries(Object.entries(SPECIALTY_BN).map(([k, bn]) => [bn, k]));
export const deptKey = (name) => KEY_OF[name] || name;

export default function DeptPicker({ value = [], onChange, skip = [] }) {
    const toggle = (k) => onChange(value.includes(k) ? value.filter((x) => x !== k) : value.length >= MAX_DEPTS ? value : [...value, k]);
    const [all, setAll] = useState(false);
    const st = useStore();
    const rest = pickListOf(st, 'doc.dept').map(deptKey).filter((k) => !value.includes(k) && !skip.includes(k));
    const shown = all ? rest : rest.slice(0, 8); // the common ones first; the rest one tap away
    return (
        <div className="space-y-2">
            {value.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {value.map((k, i) => (
                        <button key={k} type="button" onClick={() => toggle(k)} aria-label={lx(`${deptBn(k)} বাদ দিন`, `Remove ${deptBn(k)}`)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-50 px-3 text-sm font-medium text-brand-800 ring-1 ring-brand-300">
                            {deptBn(k)}
                            {i === 0 && value.length > 1 && <span className="text-[10px] font-normal text-brand-600">{lx('প্রধান', 'Main')}</span>}
                            <X className="h-3.5 w-3.5" />
                        </button>
                    ))}
                </div>
            )}
            {value.length < MAX_DEPTS && (
                <div className="flex flex-wrap gap-1.5">
                    {shown.map((k) => (
                        <button key={k} type="button" onClick={() => toggle(k)} className={cx('min-h-9 rounded-full bg-white px-3 text-sm text-slate-700 ring-1 ring-line')}>
                            + {deptBn(k)}
                        </button>
                    ))}
                    {!all && rest.length > shown.length && (
                        <button type="button" onClick={() => setAll(true)} className="min-h-9 rounded-full px-3 text-sm font-medium text-brand-700">
                            {lx('আরও বিভাগ', 'More departments')} ({digits(rest.length - shown.length)})
                        </button>
                    )}
                </div>
            )}
            <p className="text-[11px] text-muted">{value.length >= MAX_DEPTS ? lx('সর্বোচ্চ ৩টা — বদলাতে উপরের একটা চাপ দিয়ে বাদ দিন', 'Up to 3 — to change, tap one above to remove it') : lx('সর্বোচ্চ ৩টা। প্রথমটা প্রধান (কার্ডে "বিশেষজ্ঞ"), বাকিগুলো "এছাড়া দেখেন" — সব বিভাগেই খুঁজে পাবেন।', 'Up to 3. The first is the main one ("Specialist" on the card), the rest "Also sees" — patients find you under all of them.')}</p>
        </div>
    );
}
