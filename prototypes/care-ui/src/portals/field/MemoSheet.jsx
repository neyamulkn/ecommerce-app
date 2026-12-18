// Memo at the shop counter (মাঠের খাতা): pick the shop, tap medicines, qty, own rate, what was paid now → done.
// Shop on the app gets it as goods to receive; other shops get the memo by SMS (employer's name, MR signature).
import { useMemo, useState } from 'react';
import { Search, X, ReceiptText, Smartphone } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Field, FormDrawer, Input, QtyStepper, Segmented, Select } from '../../ui/kit';
import { taka, fmtQty, cx } from '../../lib/format';
import { defaultRate } from '../../mock/slices/field';

/** initialLines / note: a draft from the chat (AI read the shop's messages) · onDone(memoId). */
export default function MemoSheet({ open, onClose, shopId: preset, initialLines, note, onDone }) {
    if (!open) return null;
    return <Form key={preset || 'x'} onClose={onClose} preset={preset} initialLines={initialLines} note={note} onDone={onDone} />;
}

function Form({ onClose, preset, initialLines, note, onDone }) {
    const st = useStore();
    const shops = st.field_shops;
    const [shopId, setShopId] = useState(preset || shops[0]?.id);
    const [q, setQ] = useState('');
    const [lines, setLines] = useState(initialLines || []);
    const [paid, setPaid] = useState('');
    const [method, setMethod] = useState('Cash');
    const [when, setWhen] = useState(null); // same question as the company app: এখনই দিলাম / পরে দেব
    const shop = shops.find((x) => x.id === shopId);
    const whenEff = when ?? (shop?.onApp ? 'later' : 'now');
    const items = useMemo(() => st.medicines.filter((m) => !q || `${m.brand} ${m.generic} ${m.nameBn || ''}`.toLowerCase().includes(q.toLowerCase())).slice(0, 10), [st.medicines, q]);
    const total = lines.reduce((a, l) => a + l.qty * (Number(l.rate) || 0), 0);
    const add = (m) => setLines((x) => (x.some((l) => l.medicineId === m.id) ? x : [...x, { medicineId: m.id, unit: m.pack[0].unit, qty: 1, rate: defaultRate(m) }]));
    const set = (id, k, v) => setLines((x) => x.map((l) => (l.medicineId === id ? { ...l, [k]: v } : l)));
    return (
        <FormDrawer
            open
            onClose={onClose}
            title="মেমো দিন"
            wide
            saveText={<><ReceiptText className="h-4 w-4" /> {whenEff === 'later' ? 'অর্ডার নিন' : 'মেমো দিন'} · {taka(total)}</>}
            saveDisabled={!lines.length || !shop}
            onSave={() => {
                const id = st.field_memo({ shopId, lines: lines.map((l) => ({ ...l, rate: Number(l.rate) || 0 })), paid: whenEff === 'now' ? parseFloat(paid) || 0 : 0, method, later: whenEff === 'later' });
                if (id) onDone?.(id);
                onClose();
            }}
        >
            <div className="space-y-4">
                {note && <div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900 ring-1 ring-violet-100">{note}</div>}
                <Field label="দোকান">
                    <Select value={shopId} onChange={(e) => setShopId(e.target.value)}>
                        {shops.map((s) => <option key={s.id} value={s.id}>{s.name}{s.onApp ? ' ✓ অ্যাপে' : ''} — বাকি {taka(s.due)}</option>)}
                    </Select>
                </Field>
                {shop?.onApp ? (
                    <p className="flex items-start gap-1.5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><Smartphone className="mt-0.5 h-4 w-4 shrink-0" /> এই দোকান অ্যাপে আছে — মেমো তাদের "মাল বুঝে নিন"-এ যাবে, গুনে নিলে তাদের স্টক আর বাকি নিজে থেকে বাড়বে।</p>
                ) : (
                    <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">মেমো SMS-এ যাবে — নাম থাকবে মালিকের ব্যবসার, নিচে আপনার নাম ও ফোন।</p>
                )}

                {lines.length > 0 && (
                    <ul className="space-y-2">
                        {lines.map((l) => {
                            const m = st.medicineById(l.medicineId);
                            return (
                                <li key={l.medicineId} className="rounded-xl border border-line p-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="font-medium">{m.brand} <span className="text-xs text-muted">· {fmtQty(1, l.unit)}</span></div>
                                        <button type="button" aria-label="বাদ দিন" onClick={() => setLines((x) => x.filter((y) => y.medicineId !== l.medicineId))} className="-m-1 grid h-11 w-11 place-items-center rounded-lg text-slate-500"><X className="h-4 w-4" /></button>
                                    </div>
                                    <div className="mt-1 grid grid-cols-[auto_1fr_auto] items-center gap-2">
                                        <QtyStepper value={l.qty} onChange={(v) => set(l.medicineId, 'qty', v)} />
                                        <Input inputMode="decimal" value={l.rate} onChange={(e) => set(l.medicineId, 'rate', e.target.value)} aria-label="দর" className="h-11" />
                                        <b className="tabular-nums">{taka(l.qty * (Number(l.rate) || 0))}</b>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}

                <div>
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ওষুধ খুঁজুন — চাপলেই যোগ হবে" className="pl-9" />
                    </div>
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {items.map((m) => {
                            const inMemo = lines.some((l) => l.medicineId === m.id);
                            return (
                                <button key={m.id} type="button" disabled={inMemo} onClick={() => add(m)} className={cx('flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 text-left text-sm', inMemo ? 'border-brand-300 bg-brand-50/50 opacity-70' : 'border-line')}>
                                    <span className="truncate font-medium">{m.brand}</span>
                                    <span className="shrink-0 text-xs text-muted">{taka(defaultRate(m))}/{fmtQty(1, m.pack[0].unit)}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <Segmented value={whenEff} onChange={setWhen} options={[{ value: 'now', label: 'এখনই দিলাম' }, { value: 'later', label: 'পরে দেব' }]} />
                {whenEff === 'later' && <p className="-mt-2 text-xs text-muted">{shop?.onApp ? 'দোকান অ্যাপে "ঠিক আছে" বলবে; মাল দেওয়ার দিন "আমার হিসাব"-এ "মাল দিলাম" চাপবেন।' : 'মাল দেওয়ার দিন "আমার হিসাব"-এ "মাল দিলাম" চাপলে মেমো SMS যাবে।'}</p>}
                {whenEff === 'now' && <div className="grid grid-cols-[1fr_auto] gap-2">
                    <Input inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} placeholder={`এখন কত নিলেন (বাকি থাকবে ${taka(Math.max(0, total - (parseFloat(paid) || 0)))})`} />
                    <Segmented value={method} onChange={setMethod} options={[{ value: 'Cash', label: 'নগদ' }, { value: 'bKash', label: 'bKash' }]} />
                </div>}
            </div>
        </FormDrawer>
    );
}
