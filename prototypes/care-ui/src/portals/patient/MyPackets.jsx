// Patient / family side of the pharmacy's মাসিক প্যাকেট: when it comes, what is in it, how much — and one tap
// "ঠিক আছে" or "এ মাসে লাগবে না" (the same answer as replying 1 / 2 to the SMS). Changing medicines = call the shop.
import { useState } from 'react';
import { Package, Check, Phone, Plus, Clock } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, Field, Input, Segmented, Select } from '../../ui/kit';
import { cycleOf, packetTotal, packetText, dateBn, rxMonthLines } from '../../mock/slices/pharmacyPacket';
import { ME, PtFormDrawer, bnDigits, usePatient } from './common';

const SHOP_PHONE = '01811-000111';
const digitsOnly = (x) => String(x || '').replace(/\D/g, '');

export default function MyPackets() {
    const { pk_packets = [], patients = [], medicineById, pk_reply, networkPharmacies = [], L } = useStore();
    const { members } = usePatient();
    const ids = new Set([ME, ...members.map((m) => m.id)]);
    const myPhone = digitsOnly(patients.find((p) => p.id === ME)?.phone);
    const mine = pk_packets.filter((p) => ['active', 'requested'].includes(p.status) && ((p.patientId && ids.has(p.patientId)) || (myPhone && digitsOnly(p.phone) === myPhone)));
    if (!mine.length) return null;
    return (
        <div className="space-y-2">
            {mine.map((p) => {
                const c = cycleOf(p);
                const rec = c.rec;
                const shop = networkPharmacies.find((x) => x.id === p.pharmacyId)?.name || 'Shifa Pharmacy';
                const near = c.left <= 5;
                return (
                    <Card key={p.id} className={near ? 'border-brand-200 bg-brand-50/50 p-3.5' : 'p-3.5'}>
                        <div className="flex items-start gap-3">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-brand-700 ring-1 ring-line">
                                <Package className="h-5 w-5" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="text-xs text-muted">{L(`${p.forName ? `${p.forName.replace(/\s*\(.*\)/, '')}-এর ` : ''}মাসিক ওষুধ`, `${p.forName ? `${p.forName.replace(/\s*\(.*\)/, '')}'s ` : ''}Monthly medicine`)} · {shop}</div>
                                <div className="font-semibold">
                                    {p.status === 'requested' ? L(`প্রতি মাসের ${bnDigits(p.day)} তারিখ`, `Day ${bnDigits(p.day)} of every month`) : dateBn(c.due)} · {p.mode === 'home' ? L('বাসায় আসবে', 'Comes home') : L('দোকান থেকে নেবেন', 'Pick up from shop')}
                                </div>
                                <div className="text-sm">{packetText(p, medicineById)}</div>
                                <div className="text-sm font-medium">৳{bnDigits(packetTotal(p, medicineById))}</div>
                            </div>
                        </div>
                        {p.status === 'requested' ? (
                            <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                                <Clock className="h-4 w-4 shrink-0" /> {L('অনুরোধ পাঠানো — দোকান দাম মিলিয়ে চালু করলে অ্যাপে জানাবে', 'Request sent — the app will tell you when the shop checks prices and starts it')}
                            </div>
                        ) : rec.ready ? (
                            <div className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">✓ {L('রেডি', 'Ready')} — {p.mode === 'home' ? L('আজ বাসায় পৌঁছাবে', 'Reaches home today') : L('সুবিধামতো নিয়ে যান', 'Pick up when you like')}</div>
                        ) : rec.reply === 'ok' ? (
                            <div className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                                <Check className="mr-1 inline h-4 w-4" /> {L('জানানো হয়েছে — রেডি হলে SMS পাবেন', 'Told the shop — you will get an SMS when ready')}
                            </div>
                        ) : near ? (
                            <div className="mt-3 grid grid-cols-2 gap-2">
                                <Button onClick={() => pk_reply(p.id, 'ok')}>
                                    <Check className="h-4 w-4" /> {L('ঠিক আছে', 'OK')}
                                </Button>
                                <Button variant="outline" onClick={() => pk_reply(p.id, 'skip')}>
                                    {L('এ মাসে লাগবে না', 'Not needed this month')}
                                </Button>
                            </div>
                        ) : null}
                        {!rec.ready && p.status !== 'requested' && (
                            <a href={`tel:${SHOP_PHONE}`} className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-xs text-brand-700">
                                <Phone className="h-3.5 w-3.5" /> {L('ওষুধ বা তারিখ বদলাতে দোকানে ফোন করুন', 'Call the shop to change medicine or date')}
                            </a>
                        )}
                    </Card>
                );
            })}
        </div>
    );
}

/**
 * Reminders → "আবার কেনা": the family's monthly packets + "প্রতি মাসে ওষুধ চাই" (one request to the shop).
 * The ONE "every month" system is the shop's মাসিক প্যাকেট (it works for people without the app too — SMS 1 / 2);
 * the app only adds the one-tap ask and answer. (The old patient-side auto-order subscription was removed 2026-11-19.)
 */
export function PacketsTab() {
    const [ask, setAsk] = useState(false);
    const { L } = useStore();
    return (
        <div className="space-y-3">
            <p className="text-sm text-muted">{L('প্রতি মাসে একই ওষুধ লাগে (প্রেশার, ডায়াবেটিস, থাইরয়েড)? দোকান তারিখের ৩ দিন আগে জানাবে — আপনি এক চাপে "ঠিক আছে" বলবেন, ব্যাগে রেডি থাকবে।', 'Need the same medicine every month (BP, diabetes, thyroid)? The shop tells you 3 days before — you say "OK" in one tap and the bag will be ready.')}</p>
            <MyPackets />
            <Button variant="soft" className="w-full" onClick={() => setAsk(true)}>
                <Plus className="h-4 w-4" /> {L('প্রতি মাসে ওষুধ চাই', 'I want medicine every month')}
            </Button>
            {ask && <AskPacket onClose={() => setAsk(false)} />}
        </div>
    );
}

function AskPacket({ onClose }) {
    const { pk_packets = [], medicineById, pk_request, notify, L } = useStore();
    const { me, rxList, memberName, relation, members } = usePatient();
    const longRx = rxList.filter((r) => rxMonthLines(r, medicineById).length);
    const [rxId, setRxId] = useState(longRx[0]?.id || '');
    const [day, setDay] = useState('5');
    const [mode, setMode] = useState('pickup');
    const [address, setAddress] = useState('');
    const rx = longRx.find((r) => r.id === rxId);
    const lines = rx ? rxMonthLines(rx, medicineById) : [];
    const draft = { lines };
    const save = () => {
        if (!rx) return (notify(L('নিয়মিত ওষুধের প্রেসক্রিপশন বাছুন', 'Choose a prescription with regular medicine'), 'error'), false);
        // one packet per medicine per person — the same tablet in two packets = bought twice
        const meds = new Set(lines.map((l) => l.medicineId));
        const same = pk_packets.find((p) => ['active', 'requested'].includes(p.status) && (p.rxId === rx.id || (p.patientId === rx.patientId && (p.lines || []).some((l) => meds.has(l.medicineId)))));
        if (same) return (notify(L(`${(same.lines || []).filter((l) => meds.has(l.medicineId)).map((l) => medicineById(l.medicineId)?.brand).filter(Boolean).join(', ') || 'এই ওষুধ'} আগেই ${memberName(rx.patientId)}-এর মাসিক প্যাকেটে আছে — বদলাতে দোকানে ফোন করুন`, `${(same.lines || []).filter((l) => meds.has(l.medicineId)).map((l) => medicineById(l.medicineId)?.brand).filter(Boolean).join(', ') || 'This medicine'} is already in ${memberName(rx.patientId)}'s monthly packet — call the shop to change it`), 'info'), false);
        if (mode === 'home' && !address.trim()) return (notify(L('ঠিকানা লিখুন', 'Write the address'), 'error'), false);
        const who = members.find((m) => m.id === rx.patientId);
        pk_request({ name: me.name, phone: me.phone, patientId: rx.patientId, forName: rx.patientId !== ME && who ? `${who.name} (${relation(who)})` : undefined, rxId: rx.id, lines, day: Number(day), mode, address: mode === 'home' ? address.trim() : undefined });
    };
    return (
        <PtFormDrawer open onClose={onClose} title={L('প্রতি মাসে ওষুধ', 'Medicine every month')} saveText={L('দোকানকে জানান', 'Tell the shop')} onSave={save}>
            {!longRx.length ? (
                <p className="text-sm text-muted">{L('লম্বা সময়ের (১৪ দিনের বেশি) ওষুধের কোনো প্রেসক্রিপশন নেই। দোকানে বললে দোকানও প্যাকেট বানিয়ে দিতে পারে।', 'No prescription with long-term (over 14 days) medicine. You can also ask the shop to make a packet.')}</p>
            ) : (
                <div className="space-y-4">
                    <Field label={L('কোন প্রেসক্রিপশনের ওষুধ', 'Medicine from which prescription')}>
                        <Select value={rxId} onChange={(e) => setRxId(e.target.value)}>
                            {longRx.map((r) => (
                                <option key={r.id} value={r.id}>
                                    {memberName(r.patientId)} · {r.code} · {r.diagnosis || r.complaint}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    {rx && (
                        <div className="rounded-xl bg-slate-50 p-3 text-sm">
                            <div className="text-xs text-muted">{L('এক মাসের ওষুধ', 'One month of medicine')}</div>
                            {packetText(draft, medicineById)} · <b>৳{bnDigits(packetTotal(draft, medicineById))}</b>
                            <div className="mt-1 text-[11px] text-muted">{L('দাম আনুমানিক — দোকান মিলিয়ে চালু করবে', 'Price is a guess — the shop will check and start it')}</div>
                        </div>
                    )}
                    <Field label={L('প্রতি মাসের কোন তারিখে', 'Which day each month')}>
                        <Segmented value={day} onChange={setDay} options={['1', '5', '10', '15', '20', '25'].map((v) => ({ value: v, label: bnDigits(v) }))} />
                    </Field>
                    <Field label={L('কীভাবে নেবেন', 'How you will get it')}>
                        <Segmented value={mode} onChange={setMode} options={[{ value: 'pickup', label: L('দোকান থেকে নেব', 'I will pick up') }, { value: 'home', label: L('বাসায় দিন', 'Bring home') }]} />
                    </Field>
                    {mode === 'home' && (
                        <Field label={L('ঠিকানা', 'Address')}>
                            <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={L('বাসা, রোড, এলাকা', 'House, road, area')} />
                        </Field>
                    )}
                    <p className="text-xs text-muted">{L('দোকান: Shifa Pharmacy। টাকা নেওয়ার সময় দেবেন — আগে কিছু দিতে হবে না। যেকোনো মাসে "এ মাসে লাগবে না" বলতে পারবেন।', 'Shop: Shifa Pharmacy. Pay when you collect — nothing to pay first. Any month you can say "Not needed this month".')}</p>
                </div>
            )}
        </PtFormDrawer>
    );
}
