// পাশের দোকান (/pharmacy/shops, every plan): shops / pharmacies that are NOT on the app. Stock Network only links here.
// ONE net ledger per shop (its row in the supplier list, kind 'shop'): what we bought from them on credit and what
// we gave them on credit cancel out → "আমি দেব ৳x" or "সে দেবে ৳y". Borrow (ধার) = given now, returned in kind →
// "ফেরত পেয়েছি" puts the same batches back in stock. Shops on the app use the other tabs (both sides auto).

import { useMemo, useState } from 'react';
import { Plus, Undo2, Store, Phone, Trash2, Wallet } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Drawer, EmptyState, Field, FormPopover, Input, Modal, PageHeader, Segmented, Select, Stat } from '../../ui/kit';
import ComboPick from '../../ui/ComboPick';
import NewSupplierFields, { blankSupplier, supplierOk, supplierPayload } from './NewSupplierFields';
import { searchMeds } from '../../lib/search';
import { cx, fmtDate, fmtNum, fmtQty, humanStock, taka, unitName } from '../../lib/format';

const MODES = [
    { value: 'borrow', label: 'ধার (ওষুধে ফেরত)' },
    { value: 'credit', label: 'বাকিতে' },
    { value: 'cash', label: 'নগদে' },
];
const TAKE_MODES = [
    { value: 'borrow', label: 'ধার (ওষুধে ফেরত দেব)' },
    { value: 'credit', label: 'বাকিতে' },
    { value: 'cash', label: 'নগদে' },
];
const MODE_BN = { borrow: 'ধার', credit: 'বাকি', cash: 'নগদ' };

export default function ShopLending() {
    const { suppliers, stk_shopLends = [], medicineById, stk_shopReturn, stk_shopGiveBack, stk_shopSettle } = useStore();
    // null | 'give' (we gave them) | 'take' (we took from them — a customer was waiting)
    const [form, setForm] = useState(null);
    const [settle, setSettle] = useState({ amount: '', dir: 'in' });
    const shops = suppliers.filter((s) => s.kind === 'shop' || stk_shopLends.some((l) => l.shopId === s.id));
    const theyOwe = shops.reduce((a, s) => a + Math.max(0, -(s.due || 0)), 0);
    const weOwe = shops.reduce((a, s) => a + Math.max(0, s.due || 0), 0);
    const openBorrows = stk_shopLends.filter((l) => l.status === 'out');
    const owedByUs = stk_shopLends.filter((l) => l.status === 'owe');
    const linesText = (l) => l.lines.map((x) => `${medicineById(x.medicineId)?.brand} ${fmtQty(x.qty, x.unit)}`).join(', ');

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
                <Stat label="দোকানগুলো আমাকে দেবে" value={taka(theyOwe)} tone="green" />
                <Stat label="আমি দেব" value={taka(weOwe)} tone="red" />
                <Stat label="ধার: ফেরত পাব / দেব" value={`${fmtNum(openBorrows.length)} / ${fmtNum(owedByUs.length)}`} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">অ্যাপে নেই এমন পাশের দোকান। নেওয়া-দেওয়া একটাই খাতায়, নিট হিসাব।</p>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setForm('give')}>
                        <Undo2 className="h-4 w-4" /> দোকানকে দিলাম
                    </Button>
                    <Button onClick={() => setForm('take')}>
                        <Plus className="h-4 w-4" /> দোকান থেকে নিলাম
                    </Button>
                </div>
            </div>
            {!shops.length && <EmptyState icon={Store} title="এখনো কোনো দোকান নেই" text="পাশের দোকান থেকে ওষুধ আনলে “দোকান থেকে নিলাম”, দিলে “দোকানকে দিলাম” চাপুন।" compact />}
            <div className="grid gap-2 md:grid-cols-2">
                {shops.map((s) => {
                    const mine = stk_shopLends.filter((l) => l.shopId === s.id);
                    const out = mine.filter((l) => l.status === 'out');
                    const owe = mine.filter((l) => l.status === 'owe');
                    return (
                        <Card key={s.id} className="space-y-2 p-3.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-medium">{s.name}</div>
                                    {s.phone && (
                                        <a href={`tel:${s.phone}`} className="inline-flex items-center gap-1 text-xs text-brand-700">
                                            <Phone className="h-3 w-3" /> {s.phone}
                                        </a>
                                    )}
                                </div>
                                <div className={cx('shrink-0 text-right font-semibold tabular-nums', s.due < 0 ? 'text-emerald-700' : s.due > 0 ? 'text-rose-700' : 'text-slate-400')}>
                                    {s.due < 0 ? `সে দেবে ${taka(-s.due)}` : s.due > 0 ? `আমি দেব ${taka(s.due)}` : 'হিসাব সমান'}
                                </div>
                            </div>
                            {out.map((l) => (
                                <div key={l.id} className="flex items-center gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                                    <span className="min-w-0 flex-1">
                                        ধার দেওয়া ({fmtDate(l.at)}): {l.lines.map((x) => `${medicineById(x.medicineId)?.brand} ${fmtQty(x.qty, x.unit)}`).join(', ')}
                                    </span>
                                    <Button size="sm" variant="outline" onClick={() => stk_shopReturn(l.id)}>
                                        <Undo2 className="h-3.5 w-3.5" /> ফেরত পেয়েছি
                                    </Button>
                                </div>
                            ))}
                            {owe.map((l) => (
                                <div key={l.id} className="flex items-center gap-2 rounded-lg bg-sky-50 px-2.5 py-2 text-xs text-sky-900 ring-1 ring-sky-200">
                                    <span className="min-w-0 flex-1">
                                        ধার নিয়েছি ({fmtDate(l.at)}): {linesText(l)}
                                    </span>
                                    <Button size="sm" variant="outline" onClick={() => stk_shopGiveBack(l.id)}>
                                        <Undo2 className="h-3.5 w-3.5" /> ফেরত দিলাম
                                    </Button>
                                </div>
                            ))}
                            {mine.filter((l) => !['out', 'owe'].includes(l.status)).slice(0, 2).map((l) => (
                                <div key={l.id} className="text-xs text-muted">
                                    {fmtDate(l.at)} · {l.dir === 'in' ? 'নিলাম' : 'দিলাম'} · {MODE_BN[l.mode]}{l.status === 'returned' ? (l.dir === 'in' ? ' (ফেরত দিয়েছি)' : ' (ফেরত এসেছে)') : ''} · {linesText(l)}
                                    {l.amount > 0 && ` · ${taka(l.amount)}`}
                                </div>
                            ))}
                            {s.due !== 0 && (
                                <FormPopover
                                    title={s.due < 0 ? `${s.name} টাকা দিল` : `${s.name}-কে টাকা দিলাম`}
                                    onOpenChange={(o) => o && setSettle({ amount: String(Math.abs(s.due)), dir: s.due < 0 ? 'in' : 'out' })}
                                    saveDisabled={!(parseFloat(settle.amount) > 0)}
                                    onSave={() => stk_shopSettle({ shopId: s.id, amount: settle.amount, dir: settle.dir })}
                                    trigger={({ ref, props }) => (
                                        <Button ref={ref} {...props} size="sm" variant="soft">
                                            <Wallet className="h-3.5 w-3.5" /> {s.due < 0 ? 'টাকা পেলাম' : 'টাকা দিলাম'}
                                        </Button>
                                    )}
                                >
                                    <Field label="টাকা">
                                        <Input autoFocus data-autofocus inputMode="decimal" value={settle.amount} onChange={(e) => setSettle({ ...settle, amount: e.target.value.replace(/[^\d.]/g, '') })} />
                                    </Field>
                                </FormPopover>
                            )}
                        </Card>
                    );
                })}
            </div>
            <Drawer
                open={!!form}
                onClose={() => setForm(null)}
                title={form === 'take' ? 'দোকান থেকে নিলাম' : 'দোকানকে দিলাম'}
                subtitle={form === 'take' ? 'কাস্টমার দাঁড়িয়ে, ওষুধ নেই — পাশের দোকান থেকে আনলেন' : 'পাশের দোকান আপনার কাছ থেকে নিল'}
                wide
            >
                {form && <GiveForm key={form} take={form === 'take'} shops={shops} onDone={() => setForm(null)} />}
            </Drawer>
        </div>
    );
}

// take = we took from the shop (stock comes in, no stock limit) · else we gave (only what is in stock)
function GiveForm({ shops, onDone, take = false }) {
    const { medicines, stockOf, stk_giveToShop, stk_takeFromShop, stk_addSupplier, lang } = useStore();
    const [shopId, setShopId] = useState(null);
    const [newShop, setNewShop] = useState(null);
    const [mode, setMode] = useState('borrow');
    const [lines, setLines] = useState([]); // { medicineId, qty, unit }
    const [amount, setAmount] = useState('');
    const shop = shops.find((s) => s.id === shopId) || null;
    const inStock = useMemo(() => (take ? medicines.filter((m) => !m.archived) : medicines.filter((m) => stockOf(m.id) > 0)), [medicines, stockOf, take]);
    const med = (id) => medicines.find((m) => m.id === id);
    const base = (l) => (med(l.medicineId)?.pack.find((p) => p.unit === l.unit)?.base || 1) * (Number(l.qty) || 0);
    // between shops usually at cost — shown as a start, editable
    const atCost = lines.reduce((a, l) => a + base(l) * (med(l.medicineId)?.cost || 0), 0);
    const total = amount === '' ? Math.round(atCost) : Number(amount) || 0;
    const ok = shop && lines.length && lines.every((l) => base(l) > 0 && (take || base(l) <= stockOf(l.medicineId))) && (mode === 'borrow' || total > 0);

    return (
        <div className="space-y-4 text-sm">
            <Field label="কোন দোকান">
                <ComboPick
                    value={shop?.name || ''}
                    options={shops.map((s) => ({ value: s.id, label: s.name, sub: [s.phone, s.due < 0 ? `সে দেবে ${taka(-s.due)}` : s.due > 0 ? `আমি দেব ${taka(s.due)}` : ''].filter(Boolean).join(' · ') }))}
                    placeholder="দোকানের নাম খুঁজুন"
                    customHint="নতুন দোকান হিসেবে যোগ করুন"
                    onPick={(v, o) => (o ? setShopId(v) : setNewShop(blankSupplier(v)))}
                />
            </Field>
            <Field label={take ? "কীভাবে নিলেন" : "কীভাবে দিচ্ছেন"}>
                <Segmented value={mode} onChange={setMode} options={take ? TAKE_MODES : MODES} />
            </Field>
            <div className="space-y-2">
                <div className="text-[13px] font-medium text-slate-700">ওষুধ</div>
                {lines.map((l, i) => {
                    const m = med(l.medicineId);
                    const over = !take && base(l) > stockOf(l.medicineId);
                    return (
                        <div key={l.medicineId} className="grid grid-cols-[minmax(0,1fr)_4.5rem_6.5rem_2.5rem] items-center gap-2">
                            <div className="min-w-0">
                                <div className="truncate font-medium">{m.brand}</div>
                                <div className={cx('text-xs', over ? 'text-rose-700' : 'text-muted')}>স্টকে {humanStock(stockOf(m.id), m.pack, lang)}</div>
                            </div>
                            <Input inputMode="numeric" aria-label={`${m.brand} পরিমাণ`} value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, '') } : x)))} />
                            <Select aria-label={`${m.brand} একক`} value={l.unit} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))}>
                                {m.pack.map((p) => (
                                    <option key={p.unit} value={p.unit}>
                                        {unitName(p.unit, lang)}
                                    </option>
                                ))}
                            </Select>
                            <button type="button" aria-label="বাদ দিন" onClick={() => setLines(lines.filter((_, j) => j !== i))} className="grid h-10 w-10 place-items-center rounded-lg text-rose-600 hover:bg-rose-50">
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </div>
                    );
                })}
                <ComboPick
                    value=""
                    custom={false}
                    options={(t) => (t.trim() ? searchMeds(inStock, t) : inStock).filter((m) => !lines.some((l) => l.medicineId === m.id)).slice(0, 20).map((m) => ({ value: m.id, label: m.brand, sub: `স্টকে ${humanStock(stockOf(m.id), m.pack, lang)}` }))}
                    placeholder={take ? "ওষুধ যোগ — নাম লিখুন" : "ওষুধ যোগ — নাম লিখুন (শুধু স্টকে যা আছে)"}
                    onPick={(v) => {
                        const m = med(v);
                        setLines([...lines, { medicineId: v, qty: '1', unit: m.pack.find((p) => p.unit === 'Strip')?.unit || m.pack[m.pack.length - 1].unit }]);
                    }}
                />
            </div>
            {mode !== 'borrow' && (
                <Field label={take ? (mode === 'credit' ? 'কত টাকা দিতে হবে' : 'কত টাকা দিলেন') : mode === 'credit' ? 'কত টাকা পাওনা হবে' : 'কত টাকা পেলেন'} hint={`কেনা দামে ${taka(atCost)} — দোকানে দোকানে সাধারণত কেনা দামেই`}>
                    <Input inputMode="decimal" value={amount} placeholder={String(Math.round(atCost))} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
                </Field>
            )}
            {mode === 'borrow' && take && <p className="rounded-xl bg-sky-50 p-2.5 text-xs text-sky-900 ring-1 ring-sky-200">ধার: এখনই স্টকে উঠবে, POS-এ বিক্রি করতে পারবেন। নিজের মাল এলে একই ওষুধ ফেরত দিয়ে “ফেরত দিলাম” চাপুন।</p>}
            {mode === 'borrow' && !take && <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">ধার: এখন স্টক থেকে বাদ যাবে। দোকান একই ওষুধ ফেরত দিলে “ফেরত পেয়েছি” চাপুন — স্টকে আবার উঠবে।</p>}
            <Button
                size="lg"
                className="w-full"
                disabled={!ok}
                onClick={() => {
                    (take ? stk_takeFromShop : stk_giveToShop)({ shopId: shop.id, mode, amount: total, lines: lines.map((l) => ({ medicineId: l.medicineId, qty: Number(l.qty), unit: l.unit, baseQty: base(l) })) });
                    onDone();
                }}
            >
                {take ? (mode === 'borrow' ? 'ধার নিলাম — স্টকে তুলুন' : mode === 'credit' ? `বাকিতে নিলাম — ${taka(total)}` : `নগদে নিলাম — ${taka(total)}`) : mode === 'borrow' ? 'ধার দিন' : mode === 'credit' ? `বাকিতে দিন — ${taka(total)}` : `নগদে দিন — ${taka(total)}`}
            </Button>
            <Modal open={!!newShop} onClose={() => setNewShop(null)} title="নতুন দোকান">
                {newShop && (
                    <div className="space-y-3">
                        <NewSupplierFields shop value={newShop} onChange={setNewShop} />
                        <Button
                            className="w-full"
                            disabled={!supplierOk(newShop)}
                            onClick={() => {
                                const id = stk_addSupplier(supplierPayload(newShop, { kind: 'shop' }));
                                setShopId(id);
                                setNewShop(null);
                            }}
                        >
                            <Plus className="h-4 w-4" /> যোগ করুন
                        </Button>
                    </div>
                )}
            </Modal>
        </div>
    );
}

/**
 * "পাশের দোকান" as its own page (owner 2026-11-24): taking a strip from the shop next door when a customer waits is a
 * small daily thing for EVERY shop, so this ledger is on every plan. স্টক নেটওয়ার্ক (Pro) no longer has it as a tab
 * (2026-11-26: too many tabs, one door) — it links here. Menu: সাপ্লায়ার → পাশের দোকান.
 */
export function ShopsPage() {
    return (
        <div className="mx-auto max-w-4xl">
            <PageHeader title="পাশের দোকান" en="Nearby shops" subtitle="অ্যাপে নেই এমন দোকান থেকে ওষুধ নেওয়া / দেওয়া — ধার, বাকি বা নগদ, এক খাতায়" />
            <ShopLending />
        </div>
    );
}
