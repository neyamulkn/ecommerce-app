// Patient app → ডাক্তার খুঁজুন → "ফার্মেসিতে ডাক্তার বসেন": shops where a doctor sits, one "সিরিয়াল নিন" each → the shared
// 3-step sheet (ui/ChamberSerialSheet.jsx). No payment now: the fee is paid at the chamber, like every BD chamber. The serial
// lands in the shop's "আজকের চেম্বার" line and shows live in this app (no SMS). Doctors not on the app are listed
// here because the pharmacy vouches for them.

import { useState } from 'react';
import { Store, MapPin, Stethoscope, CalendarClock } from 'lucide-react';
import { useStore } from '../../mock/store';
import { chamberPharmacies, MAX_PER_CONTACT } from '../../mock/slices/chamberDay';
import { chamberFee, chamberAdvance } from '../../lib/booking';
import { Badge, Button, Card } from '../../ui/kit';
import ChamberSerialSheet, { daysLine } from '../../ui/ChamberSerialSheet';
import { cx, digits, taka } from '../../lib/format';
import { Avatar, ME, PaySheet, PtModal, creditAvailable, usePatient } from './common';

export default function PharmacyChambers() {
    const st = useStore();
    const { active } = usePatient();
    const list = chamberPharmacies(st);
    const [open, setOpen] = useState(null);
    const [forIds, setForIds] = useState([active.id]);
    const [extra, setExtra] = useState([]); // someone not in the family yet [{ name, age, relation, keep }]
    const named = extra.filter((x) => x.name.trim());
    if (!list.length) return null;
    return (
        <div data-tour="pt-pharmacy-chambers" className="space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-semibold">
                <Store className="h-4 w-4 text-brand-700" /> {st.L('ফার্মেসিতে ডাক্তার বসেন — সিরিয়াল নিন', 'Doctors sit at pharmacies — book a serial')}
            </div>
            {list.map(({ p, list: docs }) => (
                <Card key={p.id} className="p-3">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <div className="font-semibold">{p.name}</div>
                            <div className="flex items-center gap-1 text-xs text-muted">
                                <MapPin className="h-3.5 w-3.5" /> {p.area}
                            </div>
                        </div>
                        <Badge tone="brand">{st.L(`${digits(docs.length, 'bn')} জন ডাক্তার`, `${digits(docs.length)} doctors`)}</Badge>
                    </div>
                    <ul className="mt-2 space-y-1">
                        {docs.map(({ d, ch }) => (
                            <li key={ch.id} className="flex items-start gap-2 text-sm">
                                <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                                <span className="min-w-0 flex-1">
                                    <b>{d.name}</b> <span className="text-xs text-muted">· {daysLine(d, ch)} · {st.L('ফি', 'Fee')} {taka(chamberFee(d, ch))}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                    <Button className="mt-3 w-full" onClick={() => setOpen({ p, docs })}>
                        <CalendarClock className="h-4 w-4" /> {st.L('সিরিয়াল নিন', 'Book serial')}
                    </Button>
                </Card>
            ))}
            {open && (
                <ChamberSerialSheet
                    p={open.p}
                    docs={open.docs}
                    Frame={PtModal}
                    onClose={() => setOpen(null)}
                    who={<WhoPicker ids={forIds} setIds={setForIds} extra={extra} setExtra={setExtra} />}
                    whoReady={forIds.length + named.length > 0}
                    // the doctor may ask a small advance for app serials in this chamber → pay it here, the rest at the chamber
                    advanceOf={(d, ch) => chamberAdvance(d, ch)}
                    count={Math.max(1, forIds.length + named.length)}
                    PayUi={PaySheet}
                    credit={creditAvailable(st)}
                    onBook={({ d, ch, w, advance }) => {
                        const me = (st.patients || []).find((x) => x.id === ME) || {};
                        const people = [...forIds.map((patientId) => ({ patientId })), ...named.map((x) => ({ name: x.name, age: x.age, relation: x.relation, keep: x.keep }))];
                        const r = st.ch_addSerial({ doctorId: d.id, chamberId: ch.id, people, phone: me.phone, via: 'app', date: w.iso, bookedBy: ME, bookerType: 'patient', advance });
                        if (r && advance) {
                            if (advance.creditUsed) st.pat_useCredit(advance.creditUsed, r.id);
                            st.pat_addPayment({ for: `চেম্বারের অগ্রিম — ${d.name} (${r.id})`, amount: advance.total - (advance.creditUsed || 0), method: advance.method });
                        }
                        return r;
                    }}
                />
            )}
        </div>
    );
}

/**
 * "কার জন্য" — tap one or more family members (back-to-back serials, one notification), or "+ অন্য কেউ": just a name
 * for this serial, or kept in the family ("পরিবারে রাখুন", on by default) so next time it is one tap. News always comes
 * to THIS app — the patient does not need a phone of their own.
 */
function WhoPicker({ ids, setIds, extra, setExtra }) {
    const { members, relation } = usePatient();
    const { L } = useStore();
    const total = ids.length + extra.length;
    const toggle = (id) => setIds(ids.includes(id) ? ids.filter((x) => x !== id) : total >= MAX_PER_CONTACT ? ids : [...ids, id]);
    const setRow = (i, patch) => setExtra(extra.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    return (
        <div className="space-y-2">
            <div className="no-scrollbar flex flex-wrap gap-2">
                {members.map((m) => (
                    <button key={m.id} type="button" onClick={() => toggle(m.id)} className={cx('flex h-12 items-center gap-2 rounded-xl px-3 text-sm ring-1', ids.includes(m.id) ? 'bg-brand-50 ring-brand-500' : 'bg-white ring-line')}>
                        <Avatar person={m} size="sm" />
                        <span className="text-left leading-tight">
                            <span className="block font-medium">{m.id === ME ? L('আমি', 'Me') : m.name}</span>
                            <span className="block text-[11px] text-muted">{relation(m)}</span>
                        </span>
                    </button>
                ))}
            </div>
            {extra.map((x, i) => (
                <div key={i} className="space-y-1.5 rounded-xl bg-slate-50 p-2">
                    <div className="grid grid-cols-[1fr_70px] gap-2">
                        <input value={x.name} onChange={(e) => setRow(i, { name: e.target.value })} placeholder={L('নাম — যেমন: নানি', 'Name — e.g. Grandma')} aria-label={L('নাম', 'Name')} className="h-10 rounded-lg border border-line px-2 text-sm" />
                        <input inputMode="numeric" value={x.age} onChange={(e) => setRow(i, { age: e.target.value.replace(/\D/g, '') })} placeholder={L('বয়স', 'Age')} aria-label={L('বয়স', 'Age')} className="h-10 rounded-lg border border-line px-2 text-sm" />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input type="checkbox" checked={x.keep} onChange={(e) => setRow(i, { keep: e.target.checked })} /> {L('পরিবারে রাখুন — পরের বার এক চাপে', 'Keep in family — one tap next time')}
                    </label>
                </div>
            ))}
            {total < MAX_PER_CONTACT && (
                <button type="button" onClick={() => setExtra([...extra, { name: '', age: '', keep: true }])} className="text-sm font-medium text-brand-700 underline">
                    {L('+ অন্য কেউ (নিজের ফোন না থাকলেও হবে)', '+ Someone else (no phone needed)')}
                </button>
            )}
            {total > 1 && <p className="text-xs text-muted">{L(`${digits(total, 'bn')} জনের পাশাপাশি সিরিয়াল হবে — খবর এই অ্যাপে একবারেই আসবে।`, `${digits(total)} serials side by side — the news comes to this app once.`)}</p>}
        </div>
    );
}
