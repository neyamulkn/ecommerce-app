// "লাগবে থেকে যোগ" on মাল কেনা (owner 2026-11-23): while a memo is being entered — the MR is at the counter, or the
// goods of a phone / SMS order just came — see what the shop needs and what was already ordered, tick, and they become
// memo lines (batch + expiry still typed from the memo). Same board as কেনার লিস্ট → লাগবে / চলছে (auto/needBoard.js).
//
// Works with the supplier on the app or not: an off-app order (SMS / WhatsApp) or a "ফোনে অর্ডার দিয়েছি" line fills
// from its order, and saving closes that order + the customers' requests (savePurchase / bl_markReceived). An on-app
// order is NOT filled here — its goods are counted on "মাল বুঝে নিন" (batch + expiry come with it).

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, CheckRow, Drawer, EmptyState, Field, Select } from '../../../ui/kit';
import { digits, fmtQty } from '../../../lib/format';
import { needBoard, byReason } from '../auto/needBoard';
import { suppliesMed } from '../../../mock/slices/orderDeal';

/** How many lines the drawer would offer (for the button's count) — same filter as the drawer's first view. */
export function needCountFor(st, memoSid, inMemo) {
    return needBoard(st).filter((r) => fits(st, r, memoSid) && !inMemo.has(r.medicineId) && r.channel !== 'app').length;
}

function fits(st, r, sid) {
    if (!sid) return true;
    if (r.state === 'going') return r.supplierId === sid;
    return r.supplierId === sid || suppliesMed(st, sid, st.medicineById(r.medicineId));
}

export default function NeedDrawer({ open, onClose, memoSid, inMemo, onAdd }) {
    const st = useStore();
    const { suppliers = [] } = st;
    const [sid, setSid] = useState(memoSid ? String(memoSid) : '');
    const [why, setWhy] = useState('all');
    const [pick, setPick] = useState(() => new Set());
    const board = useMemo(() => (open ? needBoard(st) : []), [open, st]);
    const rows = board.filter((r) => !inMemo.has(r.medicineId) && fits(st, r, Number(sid) || null) && byReason(r, why));
    const need = rows.filter((r) => r.state !== 'going');
    const ordered = rows.filter((r) => r.state === 'going' && r.channel !== 'app');
    const onApp = rows.filter((r) => r.state === 'going' && r.channel === 'app');
    const key = (r) => `${r.medicineId}-${r.ref || r.state}`;
    const toggle = (r) => setPick((s) => { const n = new Set(s); n.has(key(r)) ? n.delete(key(r)) : n.add(key(r)); return n; });
    const chosen = [...need, ...ordered].filter((r) => pick.has(key(r)));
    const supName = (id) => suppliers.find((s) => s.id === id)?.name || '';

    const row = (r) => (
        <CheckRow
            key={key(r)}
            checked={pick.has(key(r))}
            onChange={() => toggle(r)}
            label={
                <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">{st.medicineById(r.medicineId)?.brand}</span>
                    {r.customers.length > 0 && <Badge tone="blue">{r.customers.slice(0, 2).join(', ')}{r.customers.length > 2 ? ` +${digits(r.customers.length - 2)}` : ''} চেয়েছেন</Badge>}
                    {r.stockWhy && <Badge tone="amber">{r.stockWhy}</Badge>}
                    {r.state === 'list' && <Badge tone="slate">অর্ডারের লিস্টে</Badge>}
                </span>
            }
            hint={[fmtQty(r.qty, r.unit), supName(r.supplierId), r.state === 'going' && `${r.channelBn} অর্ডার দেওয়া`].filter(Boolean).join(' · ')}
        />
    );

    return (
        <Drawer
            open={open}
            onClose={onClose}
            title="লাগবে থেকে যোগ"
            subtitle="টিক দিন → মেমোতে লাইন হবে; ব্যাচ আর মেয়াদ মেমো দেখে লিখুন"
            footer={
                <Button className="w-full" disabled={!chosen.length} onClick={() => (onAdd(chosen), setPick(new Set()), onClose())}>
                    মেমোতে যোগ করুন{chosen.length ? ` (${digits(chosen.length)})` : ''}
                </Button>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                    <Field label="সাপ্লায়ার">
                        <Select value={sid} onChange={(e) => setSid(e.target.value)}>
                            <option value="">সব সাপ্লায়ার</option>
                            {suppliers.filter((s) => s.kind !== 'shop').map((s) => (
                                <option key={s.id} value={String(s.id)}>
                                    {s.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="কেন লাগবে">
                        <Select value={why} onChange={(e) => setWhy(e.target.value)}>
                            <option value="all">সব</option>
                            <option value="short">শর্ট লিস্ট</option>
                            <option value="customer">কাস্টমার চেয়েছেন</option>
                            <option value="stock">শুধু স্টক কম</option>
                        </Select>
                    </Field>
                </div>

                {ordered.length > 0 && (
                    <section>
                        <h3 className="mb-1 text-sm font-semibold">আগেই অর্ডার দেওয়া — মাল এলে এখান থেকে তুলুন</h3>
                        <div className="space-y-1">{ordered.map(row)}</div>
                    </section>
                )}
                {need.length > 0 && (
                    <section>
                        <h3 className="mb-1 text-sm font-semibold">লাগবে — এখনো অর্ডার হয়নি</h3>
                        <div className="space-y-1">{need.map(row)}</div>
                    </section>
                )}
                {onApp.length > 0 && (
                    <p className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">
                        <Truck className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                            অ্যাপে অর্ডার দেওয়া {digits(onApp.length)}টা ওষুধ এখানে নেই — ওই মাল এলে{' '}
                            <Link to="/pharmacy/buy-list?tab=receive" className="font-semibold underline">
                                মাল বুঝে নিন
                            </Link>{' '}
                            থেকে গুনে নিন (ব্যাচ-মেয়াদ সাথেই আসে)।
                        </span>
                    </p>
                )}
                {!need.length && !ordered.length && <EmptyState icon={Truck} compact title="এখন কিছু লাগবে না" text={sid ? 'এই সাপ্লায়ারের কাছ থেকে কিছু লাগবে না। “সব সাপ্লায়ার” বেছে দেখুন।' : 'স্টক ঠিক আছে, কেউ কিছু চেয়ে অপেক্ষায় নেই।'} />}
            </div>
        </Drawer>
    );
}
