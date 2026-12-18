// তাক বাছাই — one box for every rack field (new medicine, medicine setup / edit, bulk "তাক বদল").
// The shop names its own racks ("A-01", "ফ্রিজ ১", "উপরের তাক বাম দিক"): the box lists the racks this shop already
// uses (most used first) so the same rack is never typed two ways, and "+ নতুন তাক যোগ করুন" adds a new one.
// Short names are best — a long one is fine but the POS card shows it with "…" (the cart shows it in full), so the
// box says so under it. Latin codes are upper-cased (a-01 → A-01); Bangla is kept as typed. (owner 2026-11-21)

import { useMemo } from 'react';
import { useStore } from '../../mock/store';
import ComboSelect from '../../ui/ComboSelect';

/** a-01 → A-01 · "ফ্রিজ ১" stays · extra spaces trimmed */
export const tidyRack = (t) => {
    const s = String(t || '').replace(/\s+/g, ' ').trim();
    return /^[\x20-\x7E]+$/.test(s) ? s.toUpperCase() : s;
};

/** The racks this shop already uses, most used first. */
export function useRacks() {
    const { medicines = [] } = useStore();
    return useMemo(() => {
        const n = {};
        medicines.forEach((m) => {
            const r = tidyRack(m.rack);
            if (r && r !== '—') n[r] = (n[r] || 0) + 1;
        });
        return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b, 'bn', { numeric: true }));
    }, [medicines]);
}

const LONG = 14; // letters — beyond this the POS card shows "…"

export default function RackPicker({ value, onChange, className }) {
    const racks = useRacks();
    const long = String(value || '').trim().length > LONG;
    return (
        <div className={className}>
            <ComboSelect
                value={value || ''}
                options={racks}
                onPick={(t) => onChange(tidyRack(t))}
                addLabel="নতুন তাক যোগ করুন"
                customLabel={(t) => `“${tidyRack(t)}” — নতুন তাক`}
                placeholder="তাক খুঁজুন বা লিখুন — যেমন A-01, ফ্রিজ-১"
                aria-label="তাক"
                max={10}
            />
            <p className={long ? 'mt-1 text-[11px] text-amber-700' : 'mt-1 text-[11px] text-muted'}>
                {long ? 'লম্বা নাম — বিক্রির কার্ডে শেষে কেটে (…) দেখাবে, কার্টে পুরো দেখাবে। ছোট নাম ভালো।' : 'ছোট নাম ভালো — যেমন A-01, ফ্রিজ-১। আগের তাক লিস্ট থেকে বাছুন।'}
            </p>
        </div>
    );
}
