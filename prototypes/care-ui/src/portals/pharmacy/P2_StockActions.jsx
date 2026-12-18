// Owner: Agent P2. Stock Control Center actions: Sell-first, Quarantine, Stock Network liquidation,
// plus the Quarantine list (held → challan / destroy / release).

import { useState } from 'react';
import { Flame, ShieldOff, Network, Trash2, RotateCcw, FileText, MessageCircle, Check, XCircle } from 'lucide-react';
import { useStore } from '../../mock/store';
import { DESTRUCTION_METHODS } from '../../mock/slices/pharmacyStock';
import { Badge, Button, Card, EmptyState, Field, FormPopover, InfoButton, Input, LinkButton, Modal, Select, Segmented, StatusBadge, confirmAsk } from '../../ui/kit';
import { taka, fmtQty, fmtNum, fmtDate, fmtTime, daysUntil, unitBase, unitName } from '../../lib/format';

// Stored values stay as they are (other screens read them); the label is Bangla.
const QR_REASONS = ['Expired', 'Damaged / ভাঙা', 'Recall (কোম্পানি/DGDA)', 'সন্দেহজনক / নকল', 'Temperature breach'];
const QR_REASON_BN = { Expired: 'মেয়াদ শেষ', 'Damaged / ভাঙা': 'নষ্ট / ভাঙা', 'Recall (কোম্পানি/DGDA)': 'কোম্পানি/DGDA ফেরত চেয়েছে', 'Temperature breach': 'ঠান্ডা/গরমে নষ্টের ঝুঁকি' };
const qrLabel = (r) => QR_REASON_BN[r] || r;

const QR_STATUS = {
    supplier: { bn: 'ফেরত চালানে গেছে', en: 'On challan', tone: 'violet' },
    disposed: { bn: 'ধ্বংস', en: 'Destroyed', tone: 'red' },
    released: { bn: 'আবার বিক্রি চালু', en: 'Released', tone: 'green' },
    listed: { bn: 'বিক্রির জন্য দেওয়া', en: 'Listed', tone: 'blue' },
    sold: { bn: 'বিক্রি শেষ', en: 'Sold', tone: 'green' },
};

/** Qty in a chosen pack unit → base, capped to what the batch holds. */
function useQty(m, max, start) {
    const [unit, setUnit] = useState(m.pack[m.pack.length - 1].unit);
    const [qty, setQty] = useState(start ?? Math.floor(max / unitBase(m, m.pack[m.pack.length - 1].unit)));
    const base = qty * unitBase(m, unit);
    return { unit, setUnit, qty, setQty, base, over: base > max };
}

function QtyFields({ m, q, max }) {
    const { lang } = useStore();
    return (
        <div className="grid grid-cols-2 gap-2">
            <Field label="একক">
                <Select value={q.unit} onChange={(e) => q.setUnit(e.target.value)}>
                    {m.pack.map((p) => (
                        <option key={p.unit} value={p.unit}>
                            {unitName(p.unit, lang)}
                        </option>
                    ))}
                </Select>
            </Field>
            <Field label="পরিমাণ" hint={q.over ? 'এই ব্যাচে এত নেই' : `আছে ${fmtQty(max, m.pack)}`}>
                <Input inputMode="numeric" value={q.qty} onChange={(e) => q.setQty(parseInt(e.target.value || '0', 10))} />
            </Field>
        </div>
    );
}

export function QuarantineSheet({ batch, onClose }) {
    const { medicines, stk_quarantine } = useStore();
    const m = medicines.find((x) => x.id === batch.medicineId);
    const q = useQty(m, batch.qty);
    const [reason, setReason] = useState(daysUntil(batch.expiry) < 0 ? 'Expired' : QR_REASONS[1]);
    const [note, setNote] = useState('');
    // Takes stock off sale → Modal (must finish first).
    return (
        <Modal
            open
            onClose={onClose}
            title={`বিক্রি বন্ধ রাখুন — ${m.brand} (${batch.batch})`}
            dirty={!!note.trim()}
            footer={
                <Button
                    size="lg"
                    variant="danger"
                    className="w-full"
                    disabled={!q.base || q.over}
                    onClick={() => {
                        stk_quarantine({ batchId: batch.id, baseQty: q.base, reason, note });
                        onClose();
                    }}
                >
                    <ShieldOff className="h-4 w-4" /> বিক্রির স্টক থেকে সরান
                </Button>
            }
        >
            <div className="space-y-3">
                <QtyFields m={m} q={q} max={batch.qty} />
                <Field label="কারণ">
                    <Select value={reason} onChange={(e) => setReason(e.target.value)}>
                        {QR_REASONS.map((r) => (
                            <option key={r} value={r}>
                                {qrLabel(r)}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label="নোট">
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন: বৃষ্টিতে কার্টন ভিজেছে" />
                </Field>
                <p className="rounded-xl bg-rose-50 p-2.5 text-xs text-rose-900">বিক্রির স্ক্রিনে আর বিক্রি হবে না। পরে সাপ্লায়ারকে ফেরত চালান, ধ্বংস, বা (মেয়াদ থাকলে) আবার বিক্রি চালু করা যাবে।</p>
            </div>
        </Modal>
    );
}

export function SellFirstSheet({ batch, onClose }) {
    const { medicines, stk_setSellFirst, lang } = useStore();
    const m = medicines.find((x) => x.id === batch.medicineId);
    const [disc, setDisc] = useState(Math.min(5, m.maxDisc));
    const d = daysUntil(batch.expiry);
    const unit = m.sell?.[0] || m.pack[m.pack.length - 1].unit;
    const price = m.mrp * unitBase(m, unit);
    // Owner-approved price change on a batch → Modal (phone: bottom sheet, it's one slider).
    return (
        <Modal
            open
            onClose={onClose}
            title={`আগে বিক্রি করুন — ${m.brand}`}
            mobile="sheet"
            footer={
                <Button
                    size="lg"
                    className="w-full"
                    onClick={() => {
                        stk_setSellFirst({ medicineId: m.id, batchId: batch.id, discPct: disc });
                        onClose();
                    }}
                >
                    <Flame className="h-4 w-4" /> বিক্রির স্ক্রিনে দেখান
                </Button>
            }
        >
            <div className="space-y-3 text-sm">
                <div className="rounded-xl bg-amber-50 p-3 text-amber-900">
                    ব্যাচ {batch.batch} · {fmtQty(batch.qty, m.pack)} · {fmtNum(d)} দিন বাকি — এটাই আগে বিক্রি হবে। কাউন্টারে লেখা থাকবে: “{m.brand} — {fmtNum(disc)}% ছাড়ে দিন”।
                </div>
                <Field label={`ছাড় % (সর্বোচ্চ ${fmtNum(m.maxDisc)}% — এই ওষুধে যত ছাড় দেওয়া যায়)`}>
                    <input type="range" min={0} max={m.maxDisc} value={disc} onChange={(e) => setDisc(Number(e.target.value))} className="h-11 w-full accent-brand-700" aria-label="ছাড় %" />
                </Field>
                <div className="flex justify-between rounded-xl bg-slate-50 p-3">
                    <span>
                        প্রতি {unitName(unit, lang)}: <s className="text-muted">{taka(price)}</s> → <b>{taka(Math.round(price * (1 - disc / 100) * 100) / 100)}</b>
                    </span>
                    <Badge tone="brand">{fmtNum(disc)}%</Badge>
                </div>
                <p className="text-xs text-muted">লাভ কমবে, কিন্তু মেয়াদ শেষে পুরো ক্ষতির চেয়ে ভালো। মালিক অনুমোদন দিয়েছেন, তাই ক্যাশিয়ারের ছাড়ের সীমা এই ব্যাচে খাটবে না।</p>
            </div>
        </Modal>
    );
}

export function LiquidateSheet({ medicine: m, batches, onClose }) {
    const { stk_listLiquidation, lang } = useStore();
    const live = batches.filter((b) => b.qty > 0 && daysUntil(b.expiry) >= 0);
    const [batchId, setBatchId] = useState(live[0]?.id);
    const batch = live.find((b) => b.id === Number(batchId)) || live[0];
    const q = useQty(m, batch?.qty || 0);
    const [disc, setDisc] = useState(15);
    const [days, setDays] = useState('15');
    if (!batch) return null;
    const rate = m.mrp * (1 - disc / 100);
    const below = rate < m.cost;
    // Publishes stock for sale to other pharmacies (stock & money) → Modal.
    return (
        <Modal
            open
            onClose={onClose}
            title={`অন্য ফার্মেসিতে বিক্রি করুন — ${m.brand}`}
            footer={
                <Button
                    size="lg"
                    className="w-full"
                    disabled={!q.base || q.over}
                    onClick={() => {
                        stk_listLiquidation({ medicineId: m.id, batchId: batch.id, baseQty: q.base, discPct: disc, validDays: Number(days) });
                        onClose();
                    }}
                >
                    <Network className="h-4 w-4" /> নেটওয়ার্কে দেখান
                </Button>
            }
        >
            <div className="space-y-3">
                <Field label="ব্যাচ">
                    <Select value={batch.id} onChange={(e) => setBatchId(e.target.value)}>
                        {live.map((b) => (
                            <option key={b.id} value={b.id}>
                                {b.batch} · {fmtQty(b.qty, m.pack)} · মেয়াদ {fmtDate(b.expiry)}
                            </option>
                        ))}
                    </Select>
                </Field>
                <QtyFields m={m} q={q} max={batch.qty} />
                <Field label={`গায়ের দাম (MRP) থেকে ছাড় — ${fmtNum(disc)}%`}>
                    <input type="range" min={0} max={40} value={disc} onChange={(e) => setDisc(Number(e.target.value))} className="h-11 w-full accent-brand-700" aria-label="ছাড় %" />
                </Field>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
                    <div>
                        দাম / {unitName(m.pack[m.pack.length - 1].unit, lang)}: <b>{taka(Math.round(rate * 100) / 100)}</b>
                    </div>
                    <div className="text-right">
                        মোট: <b>{taka(Math.round(q.base * rate))}</b>
                    </div>
                    {below && (
                        <div className="col-span-2 flex items-center text-xs text-rose-700">
                            গড় কেনা দামের ({taka(m.cost)}) নিচে — আটকে থাকা টাকা উঠবে, কিছু ক্ষতি হবে।
                            <InfoButton className="-my-2" title="গড় কেনা দাম কী?">
                                বিভিন্ন সময়ে কেনা দামের গড় (WAC)। এর নিচে বিক্রি করলে এই ওষুধে লোকসান হয়।
                            </InfoButton>
                        </div>
                    )}
                </div>
                <Field label="কতদিন দেখাবে">
                    <Segmented
                        value={days}
                        onChange={setDays}
                        options={[
                            { value: '7', label: '৭ দিন' },
                            { value: '15', label: '১৫ দিন' },
                            { value: '30', label: '৩০ দিন' },
                        ]}
                    />
                </Field>
                <p className="text-xs text-muted">৫ কিমির মধ্যে নেটওয়ার্কে থাকা ফার্মেসিগুলো দেখবে (ব্যাচ, মেয়াদ, দাম)। কেউ চাইলে আপনি রাজি হবেন — হিসাব ফার্মেসি-লেনদেন খাতায় যাবে।</p>
            </div>
        </Modal>
    );
}

/** My Stock Network listings with demo inquiries. */
export function LiquidationList() {
    const { stk_liquidations = [], medicines, stk_simulateLiquidationInquiry, stk_acceptLiquidation, stk_withdrawLiquidation } = useStore();
    const list = stk_liquidations.filter((l) => l.status !== 'withdrawn');
    if (!list.length) return null;
    return (
        <Card className="mb-3 p-3.5">
            <div className="mb-2 flex items-center gap-2 font-semibold">
                <Network className="h-4 w-4 text-brand-700" /> নেটওয়ার্কে বিক্রির জন্য দেওয়া
            </div>
            <div className="space-y-2">
                {list.map((l) => {
                    const m = medicines.find((x) => x.id === l.medicineId);
                    return (
                        <div key={l.id} className="rounded-xl border border-line p-2.5">
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1 text-sm">
                                    <b>{m?.brand}</b> · {fmtQty(l.baseQty, m?.pack)} · {fmtNum(l.discPct)}% ছাড় (প্রতি পিস {taka(l.rate)})
                                    <div className="text-xs text-muted">
                                        {l.id} · ব্যাচ {l.batch} · মেয়াদ {fmtDate(l.expiry)} · {fmtDate(l.validTill)} পর্যন্ত
                                    </div>
                                </div>
                                <StatusBadge status={l.status === 'sold' ? 'sold' : 'listed'} map={QR_STATUS} />
                            </div>
                            {l.inquiries.map((i) => (
                                <div key={i.id} className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs">
                                    <MessageCircle className="h-3.5 w-3.5 text-brand-700" />
                                    <span className="flex-1">
                                        {i.pharmacy} ({i.area}) — {fmtQty(i.baseQty, m?.pack)} চায় · {fmtTime(i.at)}
                                    </span>
                                    {i.status === 'open' && l.status === 'listed' ? (
                                        <Button onClick={() => stk_acceptLiquidation(l.id, i.id)}>
                                            <Check className="h-4 w-4" /> রাজি
                                        </Button>
                                    ) : (
                                        <Badge tone={i.status === 'accepted' ? 'green' : 'slate'}>{i.status === 'accepted' ? 'বিক্রি হয়েছে' : 'বন্ধ'}</Badge>
                                    )}
                                </div>
                            ))}
                            {l.status === 'listed' && (
                                <div className="mt-2 flex flex-wrap gap-2">
                                    <Button variant="outline" onClick={() => stk_simulateLiquidationInquiry(l.id)}>
                                        কাছের ফার্মেসির অনুরোধ (ডেমো)
                                    </Button>
                                    <Button variant="ghost" onClick={() => stk_withdrawLiquidation(l.id)}>
                                        <XCircle className="h-4 w-4" /> তুলে নিন
                                    </Button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </Card>
    );
}

/** Quarantine list (shared `sales_quarantine`). */
export function QuarantineList() {
    const { sales_quarantine = [], medicines, stk_releaseQuarantine, stk_destroy } = useStore();
    const held = sales_quarantine.filter((q) => q.status === 'held');
    const done = sales_quarantine.filter((q) => q.status !== 'held');
    return (
        <div>
            {held.length ? (
                <div className="grid gap-2 md:grid-cols-2">
                    {held.map((q) => {
                        const m = medicines.find((x) => x.id === q.medicineId);
                        const expired = q.expiry && daysUntil(q.expiry) < 0;
                        return (
                            <Card key={q.id} className="p-3.5">
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">{m?.brand}</div>
                                        <div className="text-xs text-muted">
                                            {q.id} · ব্যাচ {q.batch} · {m ? fmtQty(q.baseQty, m.pack) : fmtNum(q.baseQty)} · {fmtDate(q.at)}
                                        </div>
                                    </div>
                                    <Badge tone="red">{qrLabel(q.reason)}</Badge>
                                </div>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    <LinkButton to="/pharmacy/expiry-claims?tab=challan" className="border border-line px-3">
                                        <FileText className="h-4 w-4" /> ফেরত চালান
                                    </LinkButton>
                                    <DestroyPopover q={q} onDestroy={stk_destroy} />
                                    {!expired && (
                                        <Button variant="ghost" onClick={() => stk_releaseQuarantine(q.id)}>
                                            <RotateCcw className="h-4 w-4" /> আবার বিক্রি চালু করুন
                                        </Button>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            ) : (
                <EmptyState icon={ShieldOff} tone="slate" title="বিক্রি বন্ধ রাখা কিছু নেই" text="ভাঙা, মেয়াদ শেষ বা কোম্পানি ফেরত চাওয়া ব্যাচ এখানে থাকে — বিক্রি হয় না।" />
            )}
            {done.length > 0 && (
                <div className="mt-4">
                    <div className="mb-1 text-xs font-medium text-muted">আগে বিক্রি বন্ধ করা</div>
                    <ul className="divide-y divide-line rounded-2xl border border-line bg-white text-sm">
                        {done.map((q) => {
                            const m = medicines.find((x) => x.id === q.medicineId);
                            return (
                                <li key={q.id} className="flex items-center gap-2 px-3 py-2">
                                    <span className="flex-1 truncate">
                                        {m?.brand} · {q.batch} · {m ? fmtQty(q.baseQty, m.pack) : fmtNum(q.baseQty)}
                                    </span>
                                    <StatusBadge status={q.status} map={QR_STATUS} />
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
        </div>
    );
}

/** Method + witness (2 fields) → FormPopover beside "ধ্বংস"; irreversible, so confirmAsk before writing the register. */
function DestroyPopover({ q, onDestroy }) {
    const [method, setMethod] = useState(DESTRUCTION_METHODS[0]);
    const [witness, setWitness] = useState('');
    return (
        <FormPopover
            title="ধ্বংস (ধ্বংসের খাতা)"
            saveText={
                <>
                    <Trash2 className="h-4 w-4" /> ধ্বংস নিশ্চিত করুন
                </>
            }
            saveTone="danger"
            saveDisabled={!witness.trim()}
            footerNote={<p className="text-xs text-muted">DGDA পরিদর্শনে ধ্বংসের খাতা দেখাতে হয় — রেজিস্টার পেজ থেকে প্রিন্ট করা যাবে।</p>}
            onSave={async (close) => {
                close();
                const ok = await confirmAsk({ title: 'ধ্বংস করবেন?', body: `${q.id} · ব্যাচ ${q.batch} — ধ্বংসের খাতায় উঠবে, ফেরানো যাবে না।`, confirmText: 'হ্যাঁ, ধ্বংস', tone: 'danger' });
                if (ok) {
                    onDestroy({ qrId: q.id, method, witness: witness.trim() });
                    setWitness('');
                }
            }}
            trigger={({ ref, props }) => (
                <Button ref={ref} {...props} variant="outline">
                    <Trash2 className="h-4 w-4" /> ধ্বংস
                </Button>
            )}
        >
            <div className="space-y-3">
                <Field label="পদ্ধতি">
                    <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                        {DESTRUCTION_METHODS.map((x) => (
                            <option key={x} value={x}>
                                {x === 'অনুমোদিত বর্জ্য সংগ্রহকারী' ? 'অনুমোদিত বর্জ্য সংগ্রহকারী' : x}
                            </option>
                        ))}
                    </Select>
                </Field>
                <Field label="সাক্ষী / প্রতিনিধি (নাম, পদ)">
                    <Input autoFocus value={witness} onChange={(e) => setWitness(e.target.value)} placeholder="যেমন: MR Sohel Rana (Beximco)" />
                </Field>
            </div>
        </FormPopover>
    );
}
