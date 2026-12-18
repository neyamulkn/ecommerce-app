// ওষুধ কেনার ব্যবস্থা — self or any family member (owner 2026-11-26). Rules: lib/carePlan.js.
//   CarePlanSheet — set / change any time: area & address, the shop, how to buy (ask me / by itself), who pays
//   BuySheet      — "কোথা থেকে কিনবেন?" at the moment of need; with a plan it is one tap ("অর্ডার দিন")
//   CarePlanRow   — one-line summary + বদলান (Family card, Reminders → সেটিং)
//   FamilyToday   — home: one line per family member (doses today · medicine left · order on its way · doctor), problems
//                   first, 3 shown + "আরও N জন" — works for 2 or 12 people; hidden for someone who uses the app alone
// No code on the parent's phone: the shop / rider marks "দিয়েছি" → the guardian sees "ওষুধ পৌঁছেছে" here.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronRight, ShoppingBag, Store, Truck } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Field, Input } from '../../ui/kit';
import { cx, fmtDate, taka, unitBase } from '../../lib/format';
import { courseRows } from '../../lib/medCourse';
import { PAY_LABEL, hasNewRx, oldLinesToAsk, packetsOf, receiptAsk, khataBills, careDaysLeft, careDue, careLines, careOrder, careOrders, openCareOrder, planFor, shopsFor } from '../../lib/carePlan';
import { ME, PtModal, bnDigits, dosesFor, matchPharmacies, medLabel, usePatient } from './common';

const DEFAULT_ADDRESS = 'House 12, Road 4, Mirpur 10, Dhaka';
const dayKey = (d) => new Date(d).toDateString();

/**
 * The API seam for "ওষুধ কেনা" (docs/patient/medicine-care-handoff.md §২). Pages call ONLY these; each is one endpoint /
 * one server transaction. Prototype: several store actions in a row; real build: replace each body with the HTTP call.
 *   orderNow → POST /patient/care-orders   (save plan + order + bKash intent)
 *   payKhata → POST /patient/khata/pay     (payment + the pharmacy's customer due down)
 */
export function useCareApi() {
    const st = useStore();
    const { memberName } = usePatient();
    return {
        orderNow(memberId, plan, rows) {
            const { set: _s, ...rest } = plan;
            st.pat_setCarePlan(memberId, { ...rest, lastOrderAt: new Date().toISOString() }, { quiet: true });
            const body = careOrder(st, memberId, plan, rows, { me: ME });
            const id = st.placeOrder(body);
            const ph = (st.networkPharmacies || []).find((x) => x.id === plan.pharmacyId);
            if (plan.pay === 'me') st.pat_addPayment({ for: `${ph?.name || 'ফার্মেসি'} — ${memberName(memberId)}-এর ওষুধ (${id})`, amount: body.total, method: 'bKash' });
            return id;
        },
        payKhata(bill) {
            const name = bill.ph?.name || 'ফার্মেসি';
            // a pharmacy on the app keeps this khata itself — the money lands there as বাকি আদায় (same path as the counter)
            if (bill.ph?.live && st.receiveCustomerPayment) {
                const me = (st.patients || []).find((x) => x.id === ME);
                const cust = (st.customers || []).find((c) => c.id !== 0 && String(c.phone || '').replace(/\D/g, '') === String(me?.phone || '').replace(/\D/g, ''));
                if (cust) st.receiveCustomerPayment(cust.id, bill.total, 'bKash', 'অ্যাপে খাতার হিসাব শোধ');
            }
            st.pat_payKhata(bill.orders.map((o) => o.id), bill.total, name);
        },
    };
}

function Chip({ on, onClick, children }) {
    return (
        <button type="button" aria-pressed={on} onClick={onClick} className={cx('min-h-11 rounded-xl px-3 py-2 text-left text-[15px] ring-1', on ? 'bg-brand-700 font-semibold text-white ring-brand-700' : 'bg-white ring-line')}>
            {children}
        </button>
    );
}

/** The questions (shared by the settings sheet and the buy sheet). */
function PlanFields({ memberId, plan, set, lines, showBuy }) {
    const st = useStore();
    const { members, relation } = usePatient();
    const [more, setMore] = useState(false);
    const [add, setAdd] = useState(null); // { name, phone } — a shop that is not on the list
    const self = memberId === ME;
    const m = members.find((x) => x.id === memberId);
    const rel = self ? '' : relation(m);
    const shops = shopsFor(st, plan.area, lines, matchPharmacies);
    const list = more ? shops : shops.slice(0, 4);
    if (plan.pharmacyId && !list.some((x) => x.ph.id === plan.pharmacyId)) list.unshift(shops.find((x) => x.ph.id === plan.pharmacyId));
    return (
        <div className="space-y-4">
            <Field label={self ? st.L('আমার এলাকা', 'My area') : st.L(`${rel}র এলাকা`, `${rel}'s area`)}>
                <Input value={plan.area} onChange={(e) => set({ area: e.target.value })} placeholder={st.L('যেমন: Mithapukur, Rangpur', 'e.g. Mithapukur, Rangpur')} />
            </Field>
            <div>
                <div className="mb-1.5 text-[13px] font-medium text-slate-700">{st.L('ফার্মেসি', 'Pharmacy')}</div>
                <div className="space-y-2">
                    {list.filter(Boolean).map(({ ph, m: mt, near }) => {
                        const on = plan.pharmacyId === ph.id;
                        const app = ph.live || ph.connected;
                        return (
                            <button key={ph.id} type="button" aria-pressed={on} onClick={() => set({ pharmacyId: ph.id })} className={cx('w-full rounded-xl p-3 text-left ring-1', on ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-white ring-line')}>
                                <div className="flex items-center gap-2">
                                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{ph.nameBn || ph.name}</span>
                                    {on && <Check className="h-5 w-5 shrink-0 text-brand-700" />}
                                </div>
                                <div className="text-sm text-slate-600">{ph.areaBn || ph.area}</div>
                                <div className="mt-1 flex flex-wrap gap-1">
                                    {near && <Badge tone="green">{st.L('এলাকায়', 'Nearby')}</Badge>}
                                    {mt && lines.length > 0 && <Badge tone={mt.okCount === mt.total ? 'green' : 'amber'}>{mt.okCount === mt.total ? st.L('সব ওষুধ আছে', 'Has all medicines') : st.L(`${bnDigits(mt.total)}টার ${bnDigits(mt.okCount)}টা আছে`, `Has ${bnDigits(mt.okCount)} of ${bnDigits(mt.total)}`)}</Badge>}
                                    <Badge tone={ph.delivery ? 'blue' : 'slate'}>{ph.delivery ? `${st.L('বাসায় দেয়', 'Home delivery')}${ph.deliveryCharge ? ` · ${taka(ph.deliveryCharge)}` : ''}` : st.L('ফার্মেসি থেকে নিতে হবে', 'Pick up from the pharmacy')}</Badge>
                                    {!app && <Badge>{st.L('অ্যাপে নেই — ফোনে নিশ্চিত করা হবে', 'Not on the app — will be confirmed by phone')}</Badge>}
                                </div>
                            </button>
                        );
                    })}
                </div>
                <div className="flex flex-wrap gap-x-4">
                    {shops.length > 4 && (
                        <Button variant="link" onClick={() => setMore((v) => !v)}>
                            {more ? st.L('কম দেখান', 'Show less') : st.L(`আরও ${bnDigits(shops.length - 4)}টা ফার্মেসি`, `${bnDigits(shops.length - 4)} more pharmacies`)}
                        </Button>
                    )}
                    {!add && (
                        <Button variant="link" onClick={() => setAdd({ name: '', phone: '' })}>
                            {st.L('লিস্টে নেই? যোগ করুন', 'Not on the list? Add it')}
                        </Button>
                    )}
                </div>
                {add && (
                    <div className="mt-2 space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-line">
                        <Input value={add.name} onChange={(e) => setAdd((a) => ({ ...a, name: e.target.value }))} placeholder={st.L('ফার্মেসির নাম', 'Pharmacy name')} aria-label={st.L('ফার্মেসির নাম', 'Pharmacy name')} />
                        <Input inputMode="tel" value={add.phone} onChange={(e) => setAdd((a) => ({ ...a, phone: e.target.value.replace(/[^\d-]/g, '') }))} placeholder={st.L('ফোন নম্বর', 'Phone number')} aria-label={st.L('ফোন নম্বর', 'Phone number')} />
                        <div className="flex gap-2">
                            <Button
                                size="sm"
                                onClick={() => {
                                    if (!add.name.trim() || add.phone.replace(/\D/g, '').length < 11) return st.notify(st.L('নাম আর ১১ অঙ্কের ফোন নম্বর দিন', 'Give a name and an 11-digit phone number'), 'error');
                                    const id = st.pat_addShop({ name: add.name.trim(), phone: add.phone, area: plan.area });
                                    set({ pharmacyId: id });
                                    setAdd(null);
                                }}
                            >
                                {st.L('যোগ করুন', 'Add')}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setAdd(null)}>
                                {st.L('বাতিল', 'Cancel')}
                            </Button>
                        </div>
                        <p className="text-xs text-muted">{st.L('অ্যাপে না থাকলেও চলবে — অর্ডার গেলে আমরা ফোন করে নিশ্চিত করব।', "It's fine if they're not on the app — we'll call to confirm when an order goes.")}</p>
                    </div>
                )}
            </div>
            {(st.networkPharmacies || []).find((x) => x.id === plan.pharmacyId)?.delivery && (
                <Field label={st.L('বাসার ঠিকানা', 'Home address')}>
                    <Input value={plan.address} onChange={(e) => set({ address: e.target.value })} placeholder={st.L('বাসা, রোড / গ্রাম, এলাকা', 'House, road / village, area')} />
                </Field>
            )}
            <div>
                <div className="mb-1.5 text-[13px] font-medium text-slate-700">{st.L('টাকা', 'Payment')}</div>
                <div className="grid gap-2">
                    {['me', 'member', 'khata'].map((k) => (
                        <Chip key={k} on={plan.pay === k} onClick={() => set({ pay: k })}>
                            {PAY_LABEL[k](self, rel)}
                        </Chip>
                    ))}
                </div>
            </div>
            {showBuy && (
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{st.L('ওষুধ শেষ হওয়ার আগে', 'Before medicines run out')}</div>
                    <div className="grid gap-2">
                        <Chip on={plan.buy !== 'auto'} onClick={() => set({ buy: 'ask' })}>
                            {st.L('আমাকে জিজ্ঞেস করো — এক চাপে অর্ডার', 'Ask me — order in one tap')}
                        </Chip>
                        <Chip on={plan.buy === 'auto'} onClick={() => set({ buy: 'auto' })}>
                            {st.L('নিজে থেকে অর্ডার যাক (নতুন প্রেসক্রিপশন এলে আগে জিজ্ঞেস করবে)', 'Order by itself (will ask first when a new prescription comes)')}
                        </Chip>
                    </div>
                </div>
            )}
        </div>
    );
}

const linesOfPerson = (st, memberId) => careLines(courseRows(st, { patientId: memberId }).filter((r) => r.long || r.state !== 'done'));

/** Set / change the plan any time. */
export function CarePlanSheet({ memberId, onClose }) {
    const st = useStore();
    const { memberName } = usePatient();
    const [plan, setPlan] = useState(() => planFor(st, memberId, { self: memberId === ME, defaultAddress: DEFAULT_ADDRESS }));
    const set = (p) => setPlan((x) => ({ ...x, ...p }));
    const save = () => {
        if (!plan.pharmacyId) return st.notify(st.L('একটা ফার্মেসি বাছুন', 'Choose a pharmacy'), 'error');
        const { set: _s, ...rest } = plan;
        st.pat_setCarePlan(memberId, rest);
        onClose();
    };
    return (
        <PtModal
            open
            onClose={onClose}
            title={st.L(`${memberName(memberId)} — ওষুধ কেনা`, `${memberName(memberId)} — buying medicines`)}
            footer={
                <div className="grid w-full grid-cols-2 gap-2">
                    <Button variant="outline" onClick={onClose}>
                        {st.L('বাতিল', 'Cancel')}
                    </Button>
                    <Button onClick={save}>{st.L('সেভ করুন', 'Save')}</Button>
                </div>
            }
        >
            <PlanFields memberId={memberId} plan={plan} set={set} lines={linesOfPerson(st, memberId)} showBuy />
            {packetsOf(st, memberId).length > 0 && (
                <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
                    📦 {packetsOf(st, memberId).flatMap((p) => p.lines || []).map((l) => st.medicineById(l.medicineId)?.brand).filter(Boolean).join(', ')} {st.L('মাসিক প্যাকেটে আছে — ওগুলো প্যাকেটেই আসবে, এখান থেকে আবার অর্ডার যাবে না (দুবার ওষুধ / টাকা নয়)। বাকিগুলো এই ব্যবস্থায়।', 'are in the monthly packet — they come in the packet, no second order from here (no double medicine / money). The rest use this plan.')}
                </p>
            )}
        </PtModal>
    );
}

/** "কোথা থেকে কিনবেন?" — asked once (then remembered); with a plan, one tap. */
export function BuySheet({ memberId, onClose }) {
    const st = useStore();
    const api = useCareApi();
    const navigate = useNavigate();
    const { memberName } = usePatient();
    const rows = careDue(st, memberId, { notBought: true });
    const [plan, setPlan] = useState(() => planFor(st, memberId, { self: memberId === ME, defaultAddress: DEFAULT_ADDRESS }));
    const [edit, setEdit] = useState(!plan.set);
    const set = (p) => setPlan((x) => ({ ...x, ...p }));
    const lines = careLines(rows);
    const ph = (st.networkPharmacies || []).find((x) => x.id === plan.pharmacyId);
    const total = lines.reduce((a, l) => {
        const med = st.medicineById(l.medicineId);
        return a + (med ? unitBase(med, l.unit) * l.qty * med.mrp : 0);
    }, 0);
    const order = () => {
        if (!plan.pharmacyId) return st.notify(st.L('একটা ফার্মেসি বাছুন', 'Choose a pharmacy'), 'error');
        if (ph?.delivery && !plan.address?.trim()) return st.notify(st.L('বাসার ঠিকানা লিখুন', 'Write the home address'), 'error');
        api.orderNow(memberId, plan, rows);
        onClose();
    };
    return (
        <PtModal
            open
            onClose={onClose}
            title={plan.set && !edit ? st.L(`${memberName(memberId)}-এর ওষুধ`, `${memberName(memberId)}'s medicines`) : st.L('কোথা থেকে কিনবেন?', 'Where to buy from?')}
            footer={
                rows.length > 0 && (
                    <Button size="lg" className="w-full" onClick={order}>
                        <ShoppingBag className="h-5 w-5" /> {st.L('অর্ডার দিন', 'Order')}{plan.set ? '' : st.L(' — এভাবেই মনে রাখুন', ' — remember this way')}
                    </Button>
                )
            }
        >
            {!rows.length ? (
                <p className="text-sm text-muted">{st.L('এখন কেনার মতো কিছু নেই — শেষ হওয়ার আগে জানাবো।', "Nothing to buy now — we'll tell you before it runs out.")}</p>
            ) : (
                <div className="space-y-4">
                    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-line">
                        <div className="text-xs text-muted">{st.L('এক মাসের ওষুধ', "One month's medicines")}</div>
                        <ul className="mt-1 space-y-0.5 text-[15px]">
                            {rows.map((r, i) => (
                                <li key={r.key} className="flex justify-between gap-2">
                                    <span className="truncate">{medLabel(r.item, st.medicineById)}</span>
                                    <span className="shrink-0 text-slate-600">
                                        {bnDigits(lines[i].qty)}{['Tablet', 'Capsule'].includes(r.item.unit) ? st.L('টা', ' pcs') : ` ${r.item.unit}`}
                                        {r.daysLeft != null && r.daysLeft >= 0 ? st.L(` · আর ${bnDigits(r.daysLeft)} দিন`, ` · ${bnDigits(r.daysLeft)} days left`) : r.state === 'out' ? st.L(' · শেষ', ' · finished') : ''}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        {/* the same total the order carries: medicines + the pharmacy's home delivery charge (no surprise later) */}
                        <div className="mt-1 text-sm font-semibold">
                            {st.L('আনুমানিক', 'About')} {taka(Math.round(total + (ph?.delivery && plan.address ? ph.deliveryCharge || 0 : 0)))}
                            {ph?.delivery && plan.address && ph.deliveryCharge ? <span className="font-normal text-muted"> ({st.L('বাসায় দেওয়া', 'delivery')} {taka(ph.deliveryCharge)} {st.L('সহ', 'incl.')})</span> : null}
                        </div>
                    </div>
                    {plan.set && !edit ? (
                        <div className="space-y-2 rounded-xl p-3 text-[15px] ring-1 ring-line">
                            <div className="flex items-center gap-2">
                                <Store className="h-4 w-4 shrink-0 text-brand-700" /> {ph?.nameBn || ph?.name || '—'}
                            </div>
                            <div className="flex items-center gap-2">
                                <Truck className="h-4 w-4 shrink-0 text-brand-700" /> {ph?.delivery && plan.address ? st.L(`বাসায়: ${plan.address}`, `To home: ${plan.address}`) : st.L('ফার্মেসি থেকে নিতে হবে', 'Pick up from the pharmacy')}
                            </div>
                            <div className="text-sm text-slate-600">{st.L('টাকা', 'Payment')}: {PAY_LABEL[plan.pay](memberId === ME)}</div>
                            <Button variant="link" onClick={() => setEdit(true)}>
                                {st.L('বদলান', 'Change')}
                            </Button>
                        </div>
                    ) : (
                        <PlanFields memberId={memberId} plan={plan} set={set} lines={lines} />
                    )}
                    <Button variant="ghost" className="w-full" onClick={() => (onClose(), navigate(rows[0]?.rx ? `/patient/medicines?rx=${rows[0].rx.id}` : '/patient/medicines'))}>
                        {st.L('অন্য ফার্মেসিতে দাম মিলিয়ে দেখুন', 'Compare prices at other pharmacies')}
                    </Button>
                </div>
            )}
        </PtModal>
    );
}

/** One line: how this person's medicines are bought + বদলান. */
export function CarePlanRow({ memberId, className = '' }) {
    const st = useStore();
    const [open, setOpen] = useState(false);
    const plan = planFor(st, memberId, { self: memberId === ME, defaultAddress: DEFAULT_ADDRESS });
    const ph = (st.networkPharmacies || []).find((x) => x.id === plan.pharmacyId);
    return (
        <div className={cx('flex items-center gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-line', className)}>
            <ShoppingBag className="h-5 w-5 shrink-0 text-brand-700" />
            <div className="min-w-0 flex-1 text-sm">
                <div className="font-medium">{st.L('ওষুধ কেনা', 'Buying medicines')}</div>
                <div className="text-slate-600">{plan.set ? `${ph?.nameBn || ph?.name || '—'} · ${plan.buy === 'auto' ? st.L('নিজে থেকে', 'By itself') : st.L('জিজ্ঞেস করে', 'Asks first')} · ${PAY_LABEL[plan.pay](memberId === ME).replace(/ —.*/, '')}` : st.L('ঠিক করা নেই — দরকারের সময় জিজ্ঞেস করবো', "Not set — we'll ask when needed")}</div>
                {packetsOf(st, memberId).map((p) => (
                    <div key={p.id} className="text-slate-600">
                        📦 {st.L('মাসিক প্যাকেট চলছে', 'Monthly packet on')} — {(st.networkPharmacies || []).find((x) => x.id === p.pharmacyId)?.nameBn || st.L('ফার্মেসি', 'Pharmacy')}, {st.L(`প্রতি মাসের ${bnDigits(p.day)} তারিখ`, `day ${bnDigits(p.day)} of every month`)} ({(p.lines || []).map((l) => st.medicineById(l.medicineId)?.brand).filter(Boolean).join(', ')} {st.L('প্যাকেটেই আসে', 'come in the packet')})
                    </div>
                ))}
            </div>
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
                {plan.set ? st.L('বদলান', 'Change') : st.L('ঠিক করুন', 'Set up')}
            </Button>
            {open && <CarePlanSheet memberId={memberId} onClose={() => setOpen(false)} />}
        </div>
    );
}

/**
 * Home: a newer prescription left out an earlier, still-running medicine → "চলবে / বন্ধ — ডাক্তার বলেছেন" (every
 * family member, once per new prescription). Not answered = not ordered (see careDue).
 */
export function OldMedsCheck({ className = '' }) {
    const st = useStore();
    const { members, memberName } = usePatient();
    const me = members.find((m) => m.id === ME);
    const list = members.flatMap((m) => oldLinesToAsk(st, m.id).map((x) => ({ ...x, m })));
    if (!list.length) return null;
    const docName = (r) => (st.doctors || []).find((d) => d.id === r.doctorId)?.name || st.L('ডাক্তার', 'Doctor');
    return (
        <Card className={cx('space-y-3 border-sky-200 bg-sky-50/60 p-4', className)}>
            <div>
                <div className="text-[15px] font-semibold">{st.L('নতুন প্রেসক্রিপশনে নেই — আগের এগুলো কি চলবে?', 'Not in the new prescription — keep taking these old ones?')}</div>
                <p className="text-sm text-slate-600">{st.L('ডাক্তার বন্ধ করতে বললে "বন্ধ" চাপুন। উত্তর না দেওয়া পর্যন্ত এগুলো অর্ডার হবে না।', 'If the doctor said to stop, tap "Stop". These will not be ordered until you answer.')}</p>
            </div>
            {list.map((x) => (
                <div key={`${x.rx.id}|${x.idx}`} className="rounded-xl bg-white p-3 ring-1 ring-line">
                    <div className="text-[15px] font-semibold">
                        {medLabel(x.item, st.medicineById)}
                        {x.m.id !== ME ? <span className="font-normal text-muted"> — {memberName(x.m.id)}</span> : null}
                    </div>
                    <div className="text-xs text-muted">
                        {st.L('আগের', 'Old')}: {docName(x.rx)}, {fmtDate(x.rx.issuedAt)} · {st.L('নতুন', 'New')}: {docName(x.latest)}, {fmtDate(x.latest.issuedAt)}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                        <Button size="sm" variant="outline" onClick={() => st.pat_keepLine(`${x.rx.id}|${x.idx}`, x.latest.id)}>
                            {st.L('চলবে', 'Keep taking')}
                        </Button>
                        <Button size="sm" variant="outline" className="text-rose-700" onClick={() => (st.rx_stopLine(x.rx.id, x.idx, 'patient', me?.name || ''), st.notify(st.L('বন্ধ করা হলো — রিমাইন্ডার আর আবার কেনার খবর আসবে না', 'Stopped — no more reminders or buy-again alerts')))}>
                            {st.L('বন্ধ — ডাক্তার বলেছেন', 'Stop — doctor said so')}
                        </Button>
                    </div>
                </div>
            ))}
        </Card>
    );
}

/** The shops' khata for what the guardian put "on the khata" — month-end hisab, paid in one tap (bKash). */
export function KhataLine({ className = '' }) {
    const st = useStore();
    const bills = khataBills(st, ME);
    if (!bills.length) return null;
    const api = useCareApi();
    const pay = (b) => api.payKhata(b);
    return (
        <div className={cx('space-y-2', className)}>
            {bills.map((b) => (
                <div key={b.ph?.id || 'x'} className={cx('flex items-center gap-3 rounded-xl p-3 ring-1', b.late ? 'bg-amber-50 ring-amber-200' : 'bg-slate-50 ring-line')}>
                    <div className="min-w-0 flex-1 text-sm">
                        <div className="font-semibold">{b.ph?.nameBn || b.ph?.name || st.L('ফার্মেসি', 'Pharmacy')} — {st.L('খাতা', 'Credit book')}</div>
                        <div className="text-slate-600">
                            {st.L(`${bnDigits(b.orders.length)}টা অর্ডার`, `${bnDigits(b.orders.length)} orders`)} · {taka(b.total)}
                            {b.late ? st.L(' · মাসের হিসাব', ' · monthly bill') : ''}
                        </div>
                    </div>
                    <Button size="sm" variant={b.late ? 'primary' : 'outline'} onClick={() => pay(b)}>
                        {st.L('bKash-এ শোধ', 'Pay by bKash')}
                    </Button>
                </div>
            ))}
        </div>
    );
}

/** Home: every other family member in one line each — problems first. */
export function FamilyToday({ className = '' }) {
    const st = useStore();
    const { members, active, doseList, relation, memberName } = usePatient();
    const [all, setAll] = useState(false);
    const [buy, setBuy] = useState(null);
    const others = members.filter((m) => m.id !== active.id);
    if (!others.length) return null; // someone using the app only for themself
    const now = new Date();
    const rows = others.map((m) => {
        const doses = dosesFor(doseList, m.id, now, st.pat_doseLog, st.pat_timePrefs);
        const ok = doses.filter((d) => ['taken', 'assumed'].includes(d.log?.status)).length;
        const lateHm = new Date(now.getTime() - 60 * 60000);
        const late = doses.filter((d) => !d.log && d.time < `${String(lateHm.getHours()).padStart(2, '0')}:${String(lateHm.getMinutes()).padStart(2, '0')}`).length;
        const due = careDue(st, m.id);
        const minLeft = careDaysLeft(st, m.id);
        const onWay = openCareOrder(st, m.id);
        const got = careOrders(st, m.id).find((o) => o.status === 'delivered' && dayKey((o.log || []).slice(-1)[0]?.at || o.at) === now.toDateString());
        const plan = st.pat_carePlans?.[m.id];
        const delivered = careOrders(st, m.id).filter((o) => o.status === 'delivered').length;
        const offerAuto = plan && plan.buy !== 'auto' && !plan.autoAsked && delivered >= 2;
        const appt = (st.appointments || []).filter((a) => a.patientId === m.id && !['cancelled', 'done'].includes(a.status) && new Date(a.at) > now).sort((a, b) => a.at.localeCompare(b.at))[0];
        const newRx = plan?.buy === 'auto' && due.length > 0 && hasNewRx(st, m.id, plan.lastOrderAt || plan.updatedAt);
        const ask = receiptAsk(onWay); // off-app shop agreed a day ago — did it reach home?
        const packet = packetsOf(st, m.id)[0];
        const assumed = careOrders(st, m.id).find((o) => o.receivedBy === 'assumed' && Date.now() - new Date((o.log || []).slice(-1)[0]?.at || o.at).getTime() < 3 * 864e5);
        const problem = late > 0 || (due.length > 0 && !onWay) || ask === 'ask';
        return { m, doses, ok, late, due, minLeft, onWay, got, offerAuto, appt, newRx, problem, ask, packet, assumed };
    });
    rows.sort((a, b) => Number(b.problem) - Number(a.problem));
    const shown = all ? rows : rows.slice(0, 3);
    return (
        <Card className={cx('p-0', className)}>
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span className="text-[15px] font-semibold">{st.L('পরিবার আজ', 'Family today')}</span>
                <span className="text-xs text-muted">{bnDigits(rows.filter((r) => !r.problem).length)}/{bnDigits(rows.length)} {st.L('জন ঠিক আছেন', 'are fine')}</span>
            </div>
            <ul className="divide-y divide-line">
                {shown.map((r) => (
                    <li key={r.m.id} className="px-4 py-3">
                        <button
                            type="button"
                            onClick={() => (st.pat_setMember(r.m.id), window.scrollTo({ top: 0, behavior: 'smooth' }))}
                            className="flex w-full items-center gap-2 text-left"
                            aria-label={st.L(`${r.m.name}-এর জন্য দেখুন`, `See for ${r.m.name}`)}
                        >
                            <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', r.problem ? 'bg-amber-500' : 'bg-emerald-500')} aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-semibold">
                                    {r.m.name} <span className="font-normal text-muted">({relation(r.m)})</span>
                                </span>
                                <span className="block text-sm text-slate-600">
                                    {[
                                        r.doses.length ? (r.late ? st.L(`⚠ ${bnDigits(r.late)}টা ওষুধ বাকি`, `⚠ ${bnDigits(r.late)} doses pending`) : st.L(`ওষুধ ${bnDigits(r.ok)}/${bnDigits(r.doses.length)} ✓`, `Medicines ${bnDigits(r.ok)}/${bnDigits(r.doses.length)} ✓`)) : null,
                                        r.onWay ? st.L('🚚 ওষুধ আসছে', '🚚 Medicines on the way') : r.got ? st.L('✓ ওষুধ পৌঁছেছে আজ', '✓ Medicines arrived today') : r.due.length ? (r.minLeft != null && r.minLeft >= 0 ? st.L(`ওষুধ আর ${bnDigits(r.minLeft)} দিন`, `Medicines for ${bnDigits(r.minLeft)} more days`) : st.L('ওষুধ শেষ', 'Medicines finished')) : r.minLeft != null ? st.L(`ওষুধ আছে ${bnDigits(r.minLeft)} দিন`, `Medicines for ${bnDigits(r.minLeft)} days`) : null,
                                        r.packet ? st.L(`📦 প্যাকেট ${bnDigits(r.packet.day)} তারিখে`, `📦 Packet on day ${bnDigits(r.packet.day)}`) : null,
                                        r.appt ? st.L(`ডাক্তার ${fmtDate(r.appt.at)}`, `Doctor ${fmtDate(r.appt.at)}`) : null,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                        </button>
                        {r.ask === 'ask' && (
                            <div className="mt-2 rounded-xl bg-amber-50 p-2.5 pl-4 text-sm">
                                {(st.networkPharmacies || []).find((x) => x.id === r.onWay.pharmacyId)?.nameBn || st.L('ফার্মেসি', 'The pharmacy')} {st.L('অ্যাপে নেই — ওষুধ বাসায় পৌঁছেছে? (বাসায় ফোন করে দেখুন)', 'is not on the app — did the medicines reach home? (call home to check)')}
                                <div className="mt-2 flex gap-2">
                                    <Button size="sm" onClick={() => st.ord_markReceived(r.onWay.id)}>
                                        {st.L('হ্যাঁ, পেয়েছে', 'Yes, received')}
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => st.ord_notYet(r.onWay.id)}>
                                        {st.L('এখনো না', 'Not yet')}
                                    </Button>
                                </div>
                            </div>
                        )}
                        {r.assumed && (
                            <div className="mt-2 flex items-center gap-2 pl-4 text-xs text-slate-600">
                                <span className="min-w-0 flex-1">{st.L('৩ দিনে উত্তর আসেনি — ওষুধ পৌঁছেছে ধরে নেওয়া হলো', 'No answer in 3 days — we took it that the medicines arrived')}</span>
                                <Button size="sm" variant="ghost" onClick={() => st.ord_notYet(r.assumed.id)}>
                                    {st.L('ভুল? এখনো পায়নি', 'Wrong? Not received yet')}
                                </Button>
                            </div>
                        )}
                        {r.due.length > 0 && !r.onWay && (
                            <div className="mt-2 flex items-center gap-2 pl-4">
                                {r.newRx && <span className="min-w-0 flex-1 text-xs text-amber-800">{st.L('নতুন প্রেসক্রিপশন — একবার দেখে অর্ডার দিন', 'New prescription — check once, then order')}</span>}
                                <Button size="sm" className={r.newRx ? '' : 'ml-auto'} onClick={() => setBuy(r.m.id)}>
                                    <ShoppingBag className="h-4 w-4" /> {st.L('অর্ডার দিন', 'Order')}
                                </Button>
                            </div>
                        )}
                        {r.offerAuto && (
                            <div className="mt-2 rounded-xl bg-brand-50 p-2.5 pl-4 text-sm">
                                {st.L(`দুইবার ঠিকঠাক এসেছে — এরপর থেকে ${memberName(r.m.id)}-এর ওষুধ নিজে থেকে অর্ডার যাবে?`, `Came fine twice — order ${memberName(r.m.id)}'s medicines by itself from now on?`)}
                                <div className="mt-2 flex gap-2">
                                    <Button size="sm" onClick={() => st.pat_setCarePlan(r.m.id, { buy: 'auto', autoAsked: true })}>
                                        {st.L('হ্যাঁ', 'Yes')}
                                    </Button>
                                    <Button size="sm" variant="ghost" onClick={() => st.pat_setCarePlan(r.m.id, { autoAsked: true }, { quiet: true })}>
                                        {st.L('না, জিজ্ঞেস করেই', 'No, ask me')}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            <KhataLine className="border-t border-line p-3" />
            {rows.length > 3 && (
                <button type="button" onClick={() => setAll((v) => !v)} className="min-h-11 w-full border-t border-line text-sm font-medium text-brand-700">
                    {all ? st.L('কম দেখান', 'Show less') : st.L(`আরও ${bnDigits(rows.length - 3)} জন`, `${bnDigits(rows.length - 3)} more`)}
                </button>
            )}
            {buy && <BuySheet memberId={buy} onClose={() => setBuy(null)} />}
        </Card>
    );
}
