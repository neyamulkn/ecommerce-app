// মাসিক ওষুধের প্যাকেট — the notebook of "who takes what every month" made automatic. See slices/pharmacyPacket.js.
// The page answers three counter questions: কাকে এই সপ্তাহে দিতে হবে? কোন ওষুধ কম পড়বে? কার কী অবস্থা (SMS / উত্তর / রেডি / দেওয়া)?
// One main button per card, in the order the work happens: SMS → রেডি → বিক্রি.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Package, Plus, MessageSquare, PackageCheck, ShoppingCart, Pencil, Bike, Store, AlertTriangle, X, CalendarClock } from 'lucide-react';
import { useStore, sellableIn } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, ChipTabs, Drawer, EmptyState, Field, Input, PageHeader, QtyStepper, Segmented, Select, Stat } from '../../ui/kit';
import MedPicker from '../../ui/MedPicker';
import BulkBar from '../../ui/BulkBar';
import { SelectableCard } from '@backend/components/table/DataTable';
import { cx, digits, fmtQty, taka, unitBase } from '../../lib/format';
import { cycleOf, thisMonthOf, packetTotal, packetText, dateBn, PAY_BN, UNIT_BN, rxMonthLines } from '../../mock/slices/pharmacyPacket';

const whenText = (left) => (left < 0 ? `${digits(-left)} দিন দেরি` : left === 0 ? 'আজ' : left === 1 ? 'কাল' : `${digits(left)} দিন পর`);

export default function Packets() {
    const s = useStore();
    const { pk_packets = [], medicineById, sendToPos, pk_remind, pk_ready, pk_reply, addRequest, notify } = s;
    const nav = useNavigate();
    const [params, setParams] = useSearchParams();
    const [tab, setTab] = useState('soon');
    const [edit, setEdit] = useState(null); // packet (new or existing)
    // Bulk (month start = many packets at once): tick → "SMS দিন" or "রেডি" for all ticked; billing stays one by one.
    const [pick, setPick] = useState({});

    // From a POS bill ("প্রতি মাসে লাগে? মাসিক প্যাকেট বানান") → editor prefilled with that bill.
    useEffect(() => {
        const from = params.get('from');
        if (!from) return;
        const sale = (s.sales || []).find((x) => x.id === from);
        if (sale) setEdit(draftFromSale(s, sale));
        params.delete('from');
        setParams(params, { replace: true });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const rows = useMemo(
        () =>
            pk_packets
                .filter((p) => p.pharmacyId === 'shifa' && p.status !== 'requested')
                .map((p) => ({ p, c: cycleOf(p), m: thisMonthOf(p), total: packetTotal(p, medicineById) }))
                .sort((a, b) => a.c.left - b.c.left),
        [pk_packets, medicineById],
    );
    // asked from the patient app — the shop checks price / stock, then চালু (nothing happens before that)
    const requests = pk_packets.filter((p) => p.pharmacyId === 'shifa' && p.status === 'requested');
    const active = rows.filter((r) => r.p.status === 'active');
    const soon = active.filter((r) => r.c.left <= 7);
    const doneThisMonth = rows.filter((r) => ['done', 'skipped'].includes(r.m.status));
    const list = tab === 'soon' ? soon : tab === 'done' ? doneThisMonth : rows;

    // Next 7 days: total need per medicine vs sellable stock → what to order now (not on the day).
    const need = {};
    soon.filter((r) => !r.c.rec.status).forEach(({ p }) =>
        p.lines.forEach((l) => {
            const m = medicineById(l.medicineId);
            if (m) need[l.medicineId] = (need[l.medicineId] || 0) + unitBase(m, l.unit) * l.qty;
        }),
    );
    const short = Object.entries(need)
        .map(([id, base]) => ({ med: medicineById(Number(id)), base, have: sellableIn(s, Number(id)) }))
        .filter((x) => x.base > x.have);
    const asked = new Set((s.requests || []).filter((r) => r.reason === 'packet' && ['requested', 'planned', 'ordered'].includes(r.status)).map((r) => r.medicineId));

    const stepOf = (r) => {
        const rec = r.c.rec;
        if (r.p.status !== 'active' || ['done', 'skipped'].includes(r.m.status) || rec.status) return null;
        if (!rec.asked && !rec.reply) return 'sms';
        if (!rec.ready) return 'ready';
        return null;
    };
    const pickable = tab === 'soon' ? list.filter((r) => stepOf(r)) : [];
    const picked = pickable.filter((r) => pick[r.p.id]);
    const smsOnes = picked.filter((r) => stepOf(r) === 'sms');
    const readyOnes = picked.filter((r) => stepOf(r) === 'ready');
    const doBulk = (kind) => {
        const ones = kind === 'sms' ? smsOnes : readyOnes;
        ones.forEach((r) => (kind === 'sms' ? pk_remind(r.p.id) : pk_ready(r.p.id)));
        setPick((p) => ({ ...p, ...Object.fromEntries(ones.map((r) => [r.p.id, false])) }));
        notify(kind === 'sms' ? `${digits(ones.length)} জনকে SMS গেছে — "ঠিক থাকলে 1, এ মাসে না লাগলে 2"` : `${digits(ones.length)}টা প্যাকেট রেডি — কাস্টমারদের "এসে নিয়ে যান" SMS গেছে`);
    };

    const sell = ({ p, c }) => {
        sendToPos(p.lines, { customerId: p.customerId, customerName: p.name, packetId: p.id, title: `মাসিক প্যাকেট — ${p.forName || p.name} (${dateBn(c.due)})` });
        nav('/pharmacy/pos');
    };

    return (
        <div>
            <PageHeader
                title="মাসিক প্যাকেট"
                en="Monthly packets"
                subtitle="প্রতি মাসে একই ওষুধ যাঁরা নেন — তারিখের ৩ দিন আগে নিজে থেকে খবর (অ্যাপে থাকলে ফ্রি, না থাকলে SMS), রেডি হলে আবার খবর, এক চাপে বিল"
                primary={{ label: 'নতুন প্যাকেট', icon: Plus, onClick: () => setEdit(blankPacket()) }}
            />
            {/* the same order as the one main button on each card: SMS → রেডি → বিল */}
            <HowItWorks
                id="ph-packets"
                steps={[
                    { icon: MessageSquare, t: 'SMS: এ মাসে লাগবে?' },
                    { icon: PackageCheck, t: 'ব্যাগে তুলে রেডি' },
                    { icon: ShoppingCart, t: 'নিলে বিল' },
                ]}
                note="রোগী SMS-এ 1 দিলে ঠিক আছে, 2 দিলে এ মাসে বাদ। উত্তর না এলে ফোন করে “ফোনে বললেন ঠিক আছে” চাপুন।"
            />
            <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
                <Stat label="চালু প্যাকেট" value={digits(active.length)} tone="brand" icon={Package} />
                <Stat label="৭ দিনে দিতে হবে" value={digits(soon.filter((r) => !r.c.rec.status).length)} tone="amber" icon={CalendarClock} />
                <Stat label="প্রতি মাসে নিশ্চিত বিক্রি" value={taka(active.reduce((a, r) => a + r.total, 0))} tone="green" />
            </div>

            {requests.length > 0 && (
                <Card className="mb-4 border-brand-200 bg-brand-50/60 p-3.5">
                    <div className="mb-2 text-sm font-semibold text-brand-900">অ্যাপ থেকে অনুরোধ — {digits(requests.length)} জন প্রতি মাসে ওষুধ চান</div>
                    <div className="space-y-2">
                        {requests.map((p) => (
                            <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-2.5 ring-1 ring-line">
                                <div className="min-w-0 flex-1 text-sm">
                                    <b>{p.forName || p.name}</b> <span className="text-xs text-muted">· {digits(p.phone)} · প্রতি মাসের {digits(p.day)} তারিখ · {p.mode === 'home' ? 'বাসায়' : 'দোকানে নেবেন'}</span>
                                    <div className="text-xs text-slate-600">{packetText(p, medicineById)} · ৳{digits(packetTotal(p, medicineById))}</div>
                                </div>
                                <Button size="sm" onClick={() => setEdit(p)}>
                                    দেখে চালু করুন
                                </Button>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            {short.length > 0 && (
                <Card className="mb-4 border-amber-300 bg-amber-50 p-3.5 text-amber-950">
                    <div className="flex items-center gap-2 font-semibold">
                        <AlertTriangle className="h-4 w-4" /> সামনের প্যাকেটে কম পড়বে
                    </div>
                    <ul className="mt-1 space-y-0.5 text-sm">
                        {short.map((x) => (
                            <li key={x.med.id}>
                                {x.med.brand}: লাগবে {fmtQty(x.base, x.med.pack)}, আছে {fmtQty(x.have, x.med.pack)}
                                {asked.has(x.med.id) && <span className="text-xs text-emerald-700"> · ✓ অর্ডার লিস্টে</span>}
                            </li>
                        ))}
                    </ul>
                    {short.some((x) => !asked.has(x.med.id)) && (
                        <Button
                            variant="amber"
                            className="mt-2 w-full"
                            onClick={() => {
                                short.filter((x) => !asked.has(x.med.id)).forEach((x) => addRequest({ medicineId: x.med.id, name: x.med.brand, qty: x.base - x.have, unit: x.med.pack[x.med.pack.length - 1]?.unit || 'Tablet', reason: 'packet', customer: 'মাসিক প্যাকেট', phone: '', urgent: false }));
                                notify('কম পড়া ওষুধ অর্ডার লিস্টে গেছে — ক্রয় → চাহিদা থেকে অর্ডার দিন');
                            }}
                        >
                            কম পড়াগুলো অর্ডার লিস্টে দিন
                        </Button>
                    )}
                </Card>
            )}

            <ChipTabs
                aria-label="প্যাকেটের লিস্ট"
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'soon', label: 'এই সপ্তাহে', count: digits(soon.length) },
                    { value: 'all', label: 'সব', count: digits(rows.length) },
                    { value: 'done', label: 'এ মাসে দেওয়া', count: digits(doneThisMonth.length) },
                ]}
            />
            {!list.length && (
                <Card>
                    <EmptyState
                        icon={Package}
                        title={tab === 'soon' ? 'এই সপ্তাহে কারো প্যাকেট নেই' : 'কোনো প্যাকেট নেই'}
                        text="প্রেশার/ডায়াবেটিসের যে কাস্টমার প্রতি মাসে একই ওষুধ নেন, তাঁর জন্য একবার প্যাকেট বানান — বাকিটা নিজে চলবে। বিক্রির পরও “মাসিক প্যাকেট বানান” চাপা যায়।"
                        actionLabel="নতুন প্যাকেট"
                        onAction={() => setEdit(blankPacket())}
                    />
                </Card>
            )}
            <div className="grid gap-2 md:grid-cols-2">
                {list.map((r) => {
                    const card = (
                    <PacketCard r={r} tab={tab} onEdit={() => setEdit(r.p)} onRemind={() => pk_remind(r.p.id)} onReady={() => pk_ready(r.p.id)} onSkip={() => pk_reply(r.p.id, 'skip', { by: 'staff' })} onConfirm={() => pk_reply(r.p.id, 'ok', { by: 'staff' })} onSell={() => sell(r)} />
                    );
                    // SMS or রেডি still due → can be ticked (hold the card on a phone, round tick on PC)
                    return tab === 'soon' && stepOf(r) ? (
                        <SelectableCard key={r.p.id} selected={!!pick[r.p.id]} selecting={picked.length > 0} onToggle={() => setPick((p) => ({ ...p, [r.p.id]: !p[r.p.id] }))}>
                            {card}
                        </SelectableCard>
                    ) : (
                        <div key={r.p.id}>{card}</div>
                    );
                })}
            </div>
            <BulkBar
                entityName="টা প্যাকেট"
                selectedIds={picked.map((r) => r.p.id)}
                total={pickable.length}
                onSelectAll={() => setPick(Object.fromEntries(pickable.map((r) => [r.p.id, true])))}
                onClear={() => setPick({})}
                actions={[
                    { key: 'sms', label: `SMS দিন (${digits(smsOnes.length)})`, icon: MessageSquare, visible: smsOnes.length > 0, permission: 'pharmacy-packets', handler: () => doBulk('sms') },
                    { key: 'ready', label: `রেডি (${digits(readyOnes.length)})`, icon: PackageCheck, visible: readyOnes.length > 0, permission: 'pharmacy-packets', handler: () => doBulk('ready') },
                ]}
            />
            {edit && <PacketEditor initial={edit} onClose={() => setEdit(null)} />}
        </div>
    );
}

function PacketCard({ r, tab, onEdit, onRemind, onReady, onSkip, onConfirm, onSell }) {
    const { medicineById, sales = [] } = useStore();
    const { p, c, m, total } = r;
    const rec = c.rec;
    const paused = p.status !== 'active';
    // "এ মাসে দেওয়া" tab and finished months show this month's result; otherwise the working cycle.
    const showDone = tab === 'done' || (['done', 'skipped'].includes(m.status) && c.left > 7);
    const late = !paused && c.left < 0 && !rec.status;
    const inv = m.invoiceId && sales.find((x) => x.id === m.invoiceId);
    const steps = [
        rec.asked && { t: rec.auto ? 'SMS গেছে (নিজে থেকে)' : 'SMS গেছে', tone: 'slate' },
        rec.reply === 'ok' && { t: rec.by === 'staff' ? 'কনফার্ম (ফোনে)' : 'রোগী: ঠিক আছে', tone: 'green' },
        rec.ready && { t: 'রেডি', tone: 'blue' },
    ].filter(Boolean);
    return (
        <Card className={cx('h-full p-3.5', late && 'border-rose-300', paused && 'opacity-60')}>
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">{p.forName || p.name}</div>
                    <div className="text-xs text-muted">
                        {p.forName ? `${p.name} · ` : ''}
                        {digits(p.phone)} · প্রতি মাসের {digits(p.day)} তারিখ · {p.mode === 'home' ? 'বাসায়' : 'দোকানে নেবেন'} · {PAY_BN[p.pay]}
                    </div>
                </div>
                {paused ? (
                    <Badge tone="slate">বন্ধ</Badge>
                ) : showDone ? (
                    <Badge tone={m.status === 'done' ? 'green' : 'slate'}>{m.status === 'done' ? 'দেওয়া হয়েছে' : 'এ মাসে না'}</Badge>
                ) : (
                    <Badge tone={late ? 'red' : c.left <= 2 ? 'amber' : 'slate'}>
                        {dateBn(c.due)} · {whenText(c.left)}
                    </Badge>
                )}
            </div>
            <div className="mt-2 text-sm">{packetText(p, medicineById)}</div>
            <div className="mt-1 flex items-center justify-between text-sm">
                <span className="flex items-center gap-1 text-slate-600">{p.mode === 'home' ? <Bike className="h-4 w-4" /> : <Store className="h-4 w-4" />}{p.mode === 'home' ? p.address || 'ঠিকানা' : 'পিকআপ'}</span>
                <b className="tabular-nums">{taka(total)}</b>
            </div>
            {showDone ? (
                <div className="mt-2 text-xs text-muted">{m.status === 'done' ? `বিল ${m.invoiceId}${inv ? ` · ${taka(inv.total)}` : ' (নমুনা)'} · পরের বার ${dateBn(c.due)}` : `পরের বার ${dateBn(c.due)}`}</div>
            ) : (
                !paused && (
                    <>
                        {steps.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                                {steps.map((x) => (
                                    <Badge key={x.t} tone={x.tone}>✓ {x.t}</Badge>
                                ))}
                            </div>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                            {!rec.asked && !rec.reply ? (
                                <Button onClick={onRemind}>
                                    <MessageSquare className="h-4 w-4" /> SMS দিন
                                </Button>
                            ) : !rec.ready ? (
                                <Button onClick={onReady}>
                                    <PackageCheck className="h-4 w-4" /> ব্যাগে তুলেছি — রেডি
                                </Button>
                            ) : (
                                <Button onClick={onSell}>
                                    <ShoppingCart className="h-4 w-4" /> বিল করুন
                                </Button>
                            )}
                            {rec.ready ? null : rec.asked && !rec.reply ? (
                                <Button variant="outline" onClick={onConfirm}>
                                    ফোনে বললেন ঠিক আছে
                                </Button>
                            ) : rec.reply ? (
                                <Button variant="outline" onClick={onSell}>
                                    সরাসরি বিল
                                </Button>
                            ) : null}
                            <Button variant="ghost" onClick={onSkip}>
                                এ মাসে না
                            </Button>
                            <Button variant="ghost" size="icon" onClick={onEdit} aria-label="প্যাকেট বদলান">
                                <Pencil className="h-4 w-4" />
                            </Button>
                        </div>
                    </>
                )
            )}
            {paused && (
                <Button variant="ghost" className="mt-2" onClick={onEdit}>
                    <Pencil className="h-4 w-4" /> খুলে দেখুন
                </Button>
            )}
        </Card>
    );
}

const blankPacket = () => ({ customerId: null, name: '', phone: '', forName: '', lines: [], day: new Date().getDate() > 28 ? 1 : new Date().getDate(), mode: 'pickup', address: '', pay: 'cash' });

function draftFromSale(s, sale) {
    const c = (s.customers || []).find((x) => x.id === sale.customerId && x.id !== 0);
    const merged = {};
    (sale.lines || []).forEach((l) => {
        const k = `${l.medicineId}|${l.unit}`;
        merged[k] = { medicineId: l.medicineId, unit: l.unit, qty: (merged[k]?.qty || 0) + (Number(l.qty) || 1) };
    });
    return { ...blankPacket(), customerId: c?.id ?? null, name: c?.name || '', phone: c?.phone || '', lines: Object.values(merged), rxId: sale.rxId || undefined, day: Math.min(28, new Date().getDate()) };
}

function PacketEditor({ initial, onClose }) {
    const s = useStore();
    const { customers = [], medicines, medicineById, stockOf, pk_save, pk_setStatus, pk_remove, prescriptions = [], patients = [] } = s;
    const [p, setP] = useState(initial);
    const [picking, setPicking] = useState(false);
    const set = (patch) => setP((x) => ({ ...x, ...patch }));
    const people = customers.filter((c) => c.id !== 0);
    const lastSale = p.customerId != null ? (s.sales || []).filter((x) => x.customerId === p.customerId && !x.voided).sort((a, b) => b.at.localeCompare(a.at))[0] : null;
    // Patient on the app with the same phone → their long-course Rx (30 days) as a one-tap fill.
    const pt = patients.find((x) => x.phone && p.phone && x.phone.replace(/\D/g, '') === p.phone.replace(/\D/g, '') && (!x.guardian || x.chronic?.length));
    const famRx = prescriptions.filter((r) => r.status !== 'draft' && patients.some((x) => x.id === r.patientId && x.phone?.replace(/\D/g, '') === p.phone.replace(/\D/g, '')) && r.items?.some((i) => i.days >= 14)).sort((a, b) => String(b.issuedAt).localeCompare(String(a.issuedAt)))[0];
    const fromRx = (rx) => {
        const who = patients.find((x) => x.id === rx.patientId);
        set({
            rxId: rx.id,
            patientId: rx.patientId,
            forName: who && who.name !== p.name ? `${who.name}${who.relation ? ` (${who.relation})` : ''}` : p.forName,
            lines: rxMonthLines(rx, medicineById),
        });
    };
    const ok = p.name.trim() && p.phone.replace(/\D/g, '').length === 11 && p.lines.length > 0 && (p.mode !== 'home' || p.address?.trim());
    const save = () => {
        pk_save({ ...p, name: p.name.trim(), patientId: p.patientId || pt?.id || undefined });
        onClose();
    };
    return (
        <Drawer
            open
            onClose={onClose}
            title={initial.id ? 'প্যাকেট বদলান' : 'নতুন মাসিক প্যাকেট'}
            subtitle="একবার লিখুন — প্রতি মাসে নিজে মনে করাবে"
            footer={
                <Button size="lg" className="w-full" disabled={!ok} onClick={save}>
                    {initial.status === 'requested' ? 'চালু করুন — রোগীকে জানাবে' : initial.id ? 'সেভ করুন' : 'প্যাকেট চালু করুন'} · {taka(packetTotal(p, medicineById))}/মাস
                </Button>
            }
        >
            <div className="space-y-4">
                <Field label="কাস্টমার">
                    <Select
                        value={p.customerId ?? ''}
                        onChange={(e) => {
                            const c = people.find((x) => String(x.id) === e.target.value);
                            set(c ? { customerId: c.id, name: c.name, phone: c.phone } : { customerId: null });
                        }}
                        className="h-12"
                    >
                        <option value="">— খাতার কাস্টমার বাছুন বা নিচে লিখুন —</option>
                        {people.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name} · {c.phone}
                            </option>
                        ))}
                    </Select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                    <Field label="নাম">
                        <Input value={p.name} onChange={(e) => set({ name: e.target.value })} />
                    </Field>
                    <Field label="মোবাইল (SMS যাবে)">
                        <Input inputMode="tel" value={p.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="01XXXXXXXXX" />
                    </Field>
                </div>
                <Field label="কার জন্য (অন্য কেউ হলে)" hint="যেমন: বাবা, মা — ছেলে/মেয়ের ফোনে SMS যাবে">
                    <Input value={p.forName || ''} onChange={(e) => set({ forName: e.target.value })} placeholder="নিজের হলে ফাঁকা রাখুন" />
                </Field>

                <div>
                    <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[13px] font-medium text-slate-700">ওষুধ (প্রতি মাসে)</span>
                        <span className="flex gap-1">
                            {lastSale && (
                                <button type="button" className="min-h-9 rounded-full px-2.5 text-xs ring-1 ring-line hover:bg-slate-50" onClick={() => set({ lines: draftFromSale(s, lastSale).lines })}>
                                    শেষ বিল থেকে
                                </button>
                            )}
                            {famRx && (
                                <button type="button" className="min-h-9 rounded-full px-2.5 text-xs ring-1 ring-line hover:bg-slate-50" onClick={() => fromRx(famRx)}>
                                    প্রেসক্রিপশন থেকে
                                </button>
                            )}
                        </span>
                    </div>
                    <div className="space-y-2">
                        {p.lines.map((l, i) => {
                            const m = medicineById(l.medicineId);
                            return (
                                <div key={`${l.medicineId}-${i}`} className="rounded-xl border border-line p-2.5">
                                    <div className="flex items-center gap-2">
                                        <span className="min-w-0 flex-1 truncate font-medium">{m?.brand}</span>
                                        <button type="button" aria-label="বাদ দিন" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100" onClick={() => set({ lines: p.lines.filter((_, j) => j !== i) })}>
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                                        <QtyStepper value={l.qty} onChange={(v) => set({ lines: p.lines.map((x, j) => (j === i ? { ...x, qty: v } : x)) })} />
                                        <Select value={l.unit} onChange={(e) => set({ lines: p.lines.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)) })} className="h-12">
                                            {(m?.sell || [l.unit]).map((u) => (
                                                <option key={u} value={u}>
                                                    {UNIT_BN[u] || u}
                                                </option>
                                            ))}
                                        </Select>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    {picking ? (
                        <div className="mt-2">
                            <MedPicker
                                medicines={medicines}
                                stockOf={stockOf}
                                onPick={(m) => {
                                    set({ lines: [...p.lines, { medicineId: m.id, unit: m.sell.includes('Strip') ? 'Strip' : m.sell[0], qty: 1 }] });
                                    setPicking(false);
                                }}
                            />
                        </div>
                    ) : (
                        <Button variant="outline" className="mt-2 w-full" onClick={() => setPicking(true)}>
                            <Plus className="h-4 w-4" /> ওষুধ যোগ
                        </Button>
                    )}
                </div>

                <Field label="প্রতি মাসের কোন তারিখে">
                    <div className="flex flex-wrap gap-1.5">
                        {[1, 5, 7, 10, 15, 20, 25].concat(p.day && ![1, 5, 7, 10, 15, 20, 25].includes(Number(p.day)) ? [Number(p.day)] : []).sort((a, b) => a - b).map((d) => (
                            <button key={d} type="button" onClick={() => set({ day: d })} className={cx('h-11 min-w-11 rounded-full px-3 text-sm ring-1', Number(p.day) === d ? 'bg-brand-600 text-white ring-brand-600' : 'ring-line hover:bg-slate-50')}>
                                {digits(d)}
                            </button>
                        ))}
                        <Input inputMode="numeric" className="h-11 w-20 text-center" value={p.day} onChange={(e) => set({ day: Math.min(28, Number(e.target.value.replace(/\D/g, '')) || 1) })} aria-label="অন্য তারিখ" />
                    </div>
                    <p className="mt-1 text-xs text-muted">বেতনের পর বা আগের প্যাকেট শেষ হওয়ার ২–৩ দিন আগের তারিখ ভালো। ২৮-এর বেশি নয় (সব মাসে থাকে)।</p>
                </Field>
                <Field label="কীভাবে দেবেন">
                    <Segmented value={p.mode} onChange={(v) => set({ mode: v })} options={[{ value: 'pickup', label: 'দোকানে নেবেন' }, { value: 'home', label: 'বাসায় দেব' }]} />
                </Field>
                {p.mode === 'home' && (
                    <Field label="ঠিকানা">
                        <Input value={p.address || ''} onChange={(e) => set({ address: e.target.value })} />
                    </Field>
                )}
                <Field label="টাকা">
                    <Segmented value={p.pay} onChange={(v) => set({ pay: v })} options={[{ value: 'cash', label: 'নগদ' }, { value: 'due', label: 'বাকির খাতায়' }, { value: 'bkash', label: 'bKash' }]} />
                </Field>
                {initial.id && (
                    <div className="flex gap-2 border-t border-line pt-3">
                        {initial.status !== 'requested' && (
                            <Button variant="outline" className="flex-1" onClick={() => (pk_setStatus(initial.id, initial.status === 'paused' ? 'active' : 'paused'), onClose())}>
                                {initial.status === 'paused' ? 'আবার চালু করুন' : 'কিছুদিন বন্ধ রাখুন'}
                            </Button>
                        )}
                        <Button variant="ghost" onClick={() => (pk_remove(initial.id), onClose())}>
                            {initial.status === 'requested' ? 'অনুরোধ বাদ দিন' : 'মুছে ফেলুন'}
                        </Button>
                    </div>
                )}
            </div>
        </Drawer>
    );
}
