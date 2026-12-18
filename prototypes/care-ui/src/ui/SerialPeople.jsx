// "কার জন্য সিরিয়াল" — one form for every place a serial is taken by phone number: the pharmacy desk, the doctor /
// assistant taking a call, and the doctor's public page (no login). The phone decides (lib/contact.js):
//   • desk / doctor: everyone known on that number shows as a chip — tap who is coming (one or several);
//   • public page: names are NEVER shown for a typed phone (privacy) — the person just writes the names; the store
//     matches them to existing patients on that phone, so nobody is created twice;
//   • someone without a phone of their own (old father, a child) → just a name on the caller's phone;
//   • on the app or not is shown on the desk, never asked.
// value = { phone, picked: [patientId], extra: [{ name, age }] } · peopleOf(value) → the `people` list for ch_addSerial.

import { useStore } from '../mock/store';
import { queueOf, MAX_PER_CONTACT } from '../mock/slices/chamberDay';
import { peopleOnPhone, appAccountByPhone, fullPhone } from '../lib/contact';
import { Field, Input } from './kit';
import { CareChip as Chip } from './CareQuestion';
import { cx, digits, lx } from '../lib/format';

export const emptyPeople = { phone: '', picked: [], extra: [] };

/** Rows to show: a fresh number with nobody known on it starts with one name row. */
const rowsOf = (st, v, isPublic) => (fullPhone(v.phone) && (isPublic || !peopleOnPhone(st, v.phone).length) && !v.extra.length ? [{ name: '', age: '' }] : v.extra);

export function peopleCount(st, v, isPublic = false) {
    return v.picked.length + rowsOf(st, v, isPublic).filter((x) => x.name.trim()).length;
}
export function peopleOf(st, v, isPublic = false) {
    return [...v.picked.map((patientId) => ({ patientId })), ...rowsOf(st, v, isPublic).filter((x) => x.name.trim()).map((x) => ({ name: x.name, age: x.age }))];
}

export default function SerialPeople({ value: v, onChange, d, ch, walkin = false, isPublic = false, phoneLabel }) {
    const st = useStore();
    const known = isPublic ? [] : peopleOnPhone(st, v.phone);
    const acc = isPublic ? null : appAccountByPhone(st, v.phone);
    const todayQ = d && ch ? queueOf(st, d.id, ch.id) : [];
    const has = (pid) => todayQ.find((a) => a.patientId === pid);
    const rows = rowsOf(st, v, isPublic);
    const count = peopleCount(st, v, isPublic);
    const set = (patch) => onChange({ ...v, ...patch });
    const setRow = (i, patch) => set({ extra: rows.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
    const toggle = (id) => set({ picked: v.picked.includes(id) ? v.picked.filter((x) => x !== id) : count >= MAX_PER_CONTACT ? v.picked : [...v.picked, id] });
    return (
        <div className="space-y-3">
            <Field label={phoneLabel || (walkin ? lx('মোবাইল (থাকলে)', 'Mobile (if any)') : lx('যিনি ফোন করছেন — তাঁর মোবাইল', "Caller's mobile"))}>
                <Input inputMode="tel" value={v.phone} onChange={(e) => onChange({ phone: e.target.value, picked: [], extra: [] })} placeholder="01XXXXXXXXX" autoFocus />
            </Field>
            {!isPublic && fullPhone(v.phone) && (
                <div className={cx('rounded-xl p-2.5 text-xs', acc ? 'bg-emerald-50 text-emerald-900' : 'bg-slate-50 text-slate-700')}>
                    {acc ? lx(`অ্যাপে আছেন (${acc.name}) — খবর অ্যাপে যাবে, SMS লাগবে না`, `On the app (${acc.name}) — news goes to the app, no SMS needed`) : lx('অ্যাপে নেই — ডাক্তার দেরি করলে বা না এলে শুধু তখন SMS যাবে', 'Not on the app — an SMS goes only if the doctor is late or does not come')}
                </div>
            )}
            {known.length > 0 && (
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{lx('কার জন্য? (একাধিক বাছা যায়)', 'For whom? (pick one or more)')}</div>
                    <div className="flex flex-wrap gap-2">
                        {known.map((p) => {
                            const a = has(p.id);
                            return (
                                <Chip key={p.id} on={v.picked.includes(p.id)} onClick={() => !a && toggle(p.id)} className={cx('min-h-11 px-3 text-sm', a && 'opacity-50')}>
                                    {p.name}
                                    <span className="ml-1 text-[11px] text-muted">{a ? lx(`আগেই ${digits(a.serial)}`, `Already #${a.serial}`) : [p.relation, p.age ? lx(`${digits(p.age)} বছর`, `${p.age} yrs`) : ''].filter(Boolean).join(' · ')}</span>
                                </Chip>
                            );
                        })}
                    </div>
                </div>
            )}
            {rows.map((x, i) => (
                <div key={i} className="grid grid-cols-[1fr_80px] gap-2">
                    <Field label={known.length || i ? lx('অন্য কেউ — নাম', 'Someone else — name') : lx('রোগীর নাম', 'Patient name')}>
                        <Input value={x.name} onChange={(e) => setRow(i, { name: e.target.value })} placeholder={lx('যেমন: বাবা — আবুল কাশেম', 'e.g. Father — Abul Kashem')} />
                    </Field>
                    <Field label={lx('বয়স', 'Age')}>
                        <Input inputMode="numeric" value={x.age} onChange={(e) => setRow(i, { age: e.target.value.replace(/\D/g, '') })} />
                    </Field>
                </div>
            ))}
            {(walkin || fullPhone(v.phone)) && count < MAX_PER_CONTACT && (
                <button type="button" onClick={() => set({ extra: [...rows, { name: '', age: '' }] })} className="text-sm font-medium text-brand-700 underline">
                    + {known.length || rows.length ? lx('আরেকজন', 'Another person') : lx('রোগীর নাম', 'Patient name')} {lx('(নিজের ফোন না থাকলেও হবে)', '(no phone of their own needed)')}
                </button>
            )}
        </div>
    );
}
