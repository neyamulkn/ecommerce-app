// সকালে ক্যাশ ড্রয়ার খোলা — ONE box (owner 2026-11-24: "ager taka thakte pare … kisu tk cash a rakte pare" → then
// "আজ সাথে আনলেন alada ta ager shate just total ta barale hobe"):
//   এখন ড্রয়ারে মোট কত?  [৳৫০০]   ← filled with what last night's close left; type the real total after counting
//   bigger than last night → "কাল ৳৫০০ + আজ যোগ ৳৩০০" (the extra goes in as the owner's money, not income)
//   smaller → "কাল ৳৫০০ ছিল — ৳৫০ কম" (noted on the register)
// No made-up default (it was always ৳২,০০০). First day ever: the box is empty.
// Used by the POS prompt and the দিনশেষ page. lastKept(st) = what the last close left in the drawer (null = unknown).

import { useState } from 'react';
import { Unlock } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Button, Field, Input } from '../../../ui/kit';
import { taka } from '../../../lib/format';

/** what the last day close left in the drawer for change (null = no close yet, or an old close without the number) */
export const lastKept = (st) => {
    const c = (st.sales_closings || [])[0];
    return c && c.kept != null ? Number(c.kept) : null;
};

const num = (v) => (v === '' || v == null ? 0 : parseFloat(String(v).replace(/[^\d.]/g, '')) || 0);

/** open the drawer with the counted total; more than last night = owner's money in, less = a gap noted on the register */
export function openDrawer(st, { total, user, silent = false }) {
    const kept = lastKept(st);
    const diff = kept != null ? Math.round((total - kept) * 100) / 100 : 0;
    const added = diff >= 1 ? diff : 0;
    const gap = diff <= -1 ? diff : 0;
    st.registerOpen(total, user, { silent: true, note: { kept, added, gap } });
    if (added) st.fin_ownerEntry({ type: 'capital', account: 'cash', amount: added, note: 'সকালে ড্রয়ারে খুচরা দিলেন (মালিকের টাকা)', silent: true });
    if (!silent) st.notify(gap ? st.L(`ড্রয়ার খোলা — মোট ${taka(total)} · কাল ছিল ${taka(kept)}, ${taka(-gap)} কম — লেখা থাকল`, `Drawer open — total ${taka(total)} · last night ${taka(kept)}, ${taka(-gap)} short — noted`) : added ? st.L(`ড্রয়ার খোলা — মোট ${taka(total)} (কাল ${taka(kept)} + আজ যোগ ${taka(added)})`, `Drawer open — total ${taka(total)} (last night ${taka(kept)} + added ${taka(added)})`) : st.L(`ড্রয়ার খোলা — মোট ${taka(total)}`, `Drawer open — total ${taka(total)}`));
    return total;
}

export default function OpeningCash({ user, onDone }) {
    const st = useStore();
    const { L } = st;
    const kept = lastKept(st);
    const [v, setV] = useState(kept != null ? String(kept) : '');
    const bad = v !== '' && isNaN(parseFloat(v));
    const total = num(v);
    const diff = kept != null && v !== '' && !bad ? total - kept : 0;
    return (
        <div className="space-y-3 text-sm">
            <Field label={L('এখন ড্রয়ারে মোট কত?', 'How much is in the drawer now?')} error={bad ? L('শুধু টাকার অঙ্ক লিখুন', 'Numbers only') : null}>
                <Input inputMode="decimal" className="h-14 text-right text-2xl font-semibold" value={v} onChange={(e) => setV(e.target.value)} placeholder="০" aria-label={L('ড্রয়ারে মোট টাকা', 'Cash in the drawer')} />
            </Field>
            <p className="text-xs text-muted">
                {kept == null
                    ? L('গুনে লিখুন — খালি হলে ০। খুচরার জন্য নিজের টাকা দিলে সেটাসহ মোট লিখুন।', 'Count it — 0 if empty; include any change you put in.')
                    : diff >= 1
                      ? L(`কাল রেখে গেছেন ${taka(kept)} + আজ যোগ ${taka(diff)} — যোগ করা টাকা মালিকের টাকা হিসেবে লেখা হবে (আয় নয়)`, `Last night ${taka(kept)} + added ${taka(diff)} (owner money)`)
                      : diff <= -1
                        ? L(`কাল রেখে গেছেন ${taka(kept)} — এখন ${taka(-diff)} কম। ঠিক থাকলে খুলুন, কম লেখা থাকবে।`, `Last night ${taka(kept)} — ${taka(-diff)} less; it will be noted.`)
                        : L(`কাল রেখে গেছেন ${taka(kept)} — গুনে মিলিয়ে নিন। খুচরা যোগ করলে নতুন মোটটা লিখুন।`, `Last night ${taka(kept)} — count it; type the new total if you added change.`)}
            </p>
            <Button size="lg" className="w-full" disabled={v === '' || bad} onClick={() => (openDrawer(st, { total, user }), onDone?.())}>
                <Unlock className="h-4 w-4" /> {L(`ড্রয়ার খুলুন — ${taka(total)}`, `Open — ${taka(total)}`)}
            </Button>
        </div>
    );
}
