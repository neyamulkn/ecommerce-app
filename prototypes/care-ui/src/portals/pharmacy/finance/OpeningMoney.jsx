// প্রথম দিনের হিসাব — the shop's first-day money, written once: cash in the drawer, bKash / Nagad / bank balances,
// customers who owe us, suppliers we owe, shop equipment, loans. Same form in first-time setup (Onboarding step
// "টাকা ও বাকি") and later from Finance → সারাংশ (banner shows until it is done). Saved by fin_setOpening.
// Stock is not asked here — it comes from the opening-stock step / the shelf.

import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Input, FormDrawer } from '../../../ui/kit';
import { cx } from '../../../lib/format';
import { tk } from '../F_ui';

const n = (v) => Math.max(0, Number(v) || 0);
const sum = (rows, k = 'amount') => (rows || []).reduce((a, r) => a + n(r[k]), 0);

/** Starting data: the shop's accounts as they are now (cash first), empty lists. */
export const openingDraft = (accounts = []) => ({
    accounts: accounts.filter((a) => a.active !== false || a.type === 'cash').map((a) => ({ id: a.id, name: a.name, type: a.type, amount: a.balance ? String(a.balance) : '' })),
    customers: [],
    suppliers: [],
    assets: [],
    loans: [],
});

/** Worth on day one = money + stock + dues to us + equipment − what we owe − loans */
export const openingWorth = (d, stock = 0, known = {}) => {
    const have = sum(d.accounts) + n(stock) + sum(d.customers) + sum(d.assets) + n(known.due);
    const owe = sum(d.suppliers) + sum(d.loans) + n(known.owe);
    return { have, owe, worth: have - owe };
};

function Rows({ rows, onChange, nameLabel, phone, addText, L }) {
    const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
    return (
        <div className="space-y-2">
            {rows.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                    <Input className="min-w-0 flex-1" value={r.name} placeholder={nameLabel} aria-label={nameLabel} onChange={(e) => set(i, 'name', e.target.value)} />
                    {phone && <Input className="hidden !w-32 shrink-0 sm:block" inputMode="tel" value={r.phone || ''} placeholder={L('মোবাইল', 'Mobile')} aria-label={L('মোবাইল', 'Mobile')} onChange={(e) => set(i, 'phone', e.target.value)} />}
                    <Input className="!w-28 shrink-0 text-right tabular-nums" inputMode="decimal" value={r.amount} placeholder="৳ 0" aria-label={L('টাকা', 'Amount')} onChange={(e) => set(i, 'amount', e.target.value.replace(/[^\d.]/g, ''))} />
                    <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} className="grid h-11 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600" aria-label={L('মুছুন', 'Remove')}>
                        <X className="h-4 w-4" />
                    </button>
                </div>
            ))}
            <button type="button" onClick={() => onChange([...rows, { name: '', phone: '', amount: '' }])} className="flex h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">
                <Plus className="h-4 w-4" /> {addText}
            </button>
        </div>
    );
}

function Block({ title, total, children }) {
    return (
        <section className="rounded-2xl bg-white p-4 ring-1 ring-line">
            <div className="mb-3 flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">{title}</h3>
                {total > 0 && <span className="text-sm font-semibold tabular-nums text-slate-700">{tk(total)}</span>}
            </div>
            {children}
        </section>
    );
}

/** The form itself (controlled). value = openingDraft shape; stock = opening stock value at cost. */
export function OpeningForm({ value, onChange, stock = 0, known = {} }) {
    const { L } = useStore();
    const d = value;
    const set = (k) => (rows) => onChange({ ...d, [k]: rows });
    const w = openingWorth(d, stock, known);
    const setAcc = (i, k, v) => set('accounts')(d.accounts.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
    const newAcc = d.accounts.filter((a) => !a.id).length;

    return (
        <div className="space-y-3">
            <p className="text-sm text-muted">{L('আজ দোকানে যা আছে আর যা পাওনা-দেনা — খাতা দেখে লিখুন। না জানলে খালি রাখুন, পরে ঠিক করা যাবে।', 'What the shop has and owes today — copy from your khata. Leave blank if unsure.')}</p>

            <Block title={L('টাকা কোথায় কত', 'Money')} total={sum(d.accounts)}>
                <div className="space-y-2">
                    {d.accounts.map((a, i) => (
                        <div key={a.id || `n${i}`} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                            {a.id ? (
                                <span className="min-w-0 flex-1 truncate text-sm">{a.name}</span>
                            ) : (
                                <>
                                    <div className="w-full sm:w-auto"><div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
                                        {[['mfs', L('মোবাইল', 'Mobile')], ['bank', L('ব্যাংক', 'Bank')]].map(([t, label]) => (
                                            <button key={t} type="button" onClick={() => setAcc(i, 'type', t)} className={cx('h-9 rounded-md px-2 font-semibold', a.type === t ? 'bg-white shadow-sm' : 'text-slate-500')}>{label}</button>
                                        ))}
                                    </div></div>
                                    <Input className="min-w-0 flex-1" value={a.name} placeholder={a.type === 'bank' ? L('যেমন: ইসলামী ব্যাংক', 'e.g. City Bank') : L('যেমন: বিকাশ', 'e.g. bKash')} aria-label={L('অ্যাকাউন্টের নাম', 'Account name')} onChange={(e) => setAcc(i, 'name', e.target.value)} />
                                </>
                            )}
                            <Input className="!w-28 shrink-0 text-right tabular-nums" inputMode="decimal" value={a.amount} placeholder="৳ 0" aria-label={`${a.name || ''} ${L('টাকা', 'amount')}`} onChange={(e) => setAcc(i, 'amount', e.target.value.replace(/[^\d.]/g, ''))} />
                            {!a.id ? (
                                <button type="button" onClick={() => set('accounts')(d.accounts.filter((_, j) => j !== i))} className="grid h-11 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-rose-600" aria-label={L('মুছুন', 'Remove')}>
                                    <X className="h-4 w-4" />
                                </button>
                            ) : <span className="w-9 shrink-0" />}
                        </div>
                    ))}
                    {newAcc < 5 && (
                        <button type="button" onClick={() => set('accounts')([...d.accounts, { name: '', type: 'mfs', amount: '' }])} className="flex h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-brand-700 hover:bg-brand-50">
                            <Plus className="h-4 w-4" /> {L('বিকাশ / নগদ / ব্যাংক যোগ', 'Add bKash / Nagad / bank')}
                        </button>
                    )}
                </div>
            </Block>

            <Block title={L('কাস্টমারের বাকি (আমরা পাব)', 'Customers owe us')} total={sum(d.customers)}>
                <Rows rows={d.customers} onChange={set('customers')} nameLabel={L('কাস্টমারের নাম', 'Customer name')} phone addText={L('কাস্টমার যোগ', 'Add customer')} L={L} />
            </Block>

            <Block title={L('সাপ্লায়ারের পাওনা (আমরা দেব)', 'We owe suppliers')} total={sum(d.suppliers)}>
                <Rows rows={d.suppliers} onChange={set('suppliers')} nameLabel={L('সাপ্লায়ার / কোম্পানি', 'Supplier')} phone addText={L('সাপ্লায়ার যোগ', 'Add supplier')} L={L} />
            </Block>

            <Block title={L('দোকানের জিনিস', 'Shop equipment')} total={sum(d.assets)}>
                <Rows rows={d.assets} onChange={set('assets')} nameLabel={L('যেমন: ফ্রিজ, তাক, কম্পিউটার', 'e.g. fridge, racks')} addText={L('জিনিস যোগ', 'Add item')} L={L} />
            </Block>

            <Block title={L('লোন', 'Loans')} total={sum(d.loans)}>
                <Rows rows={d.loans.map((l) => ({ ...l, name: l.lender ?? l.name ?? '' }))} onChange={(rows) => set('loans')(rows.map(({ name, ...r }) => ({ ...r, lender: name })))} nameLabel={L('কার কাছ থেকে', 'Lender')} addText={L('লোন যোগ', 'Add loan')} L={L} />
            </Block>

            <div className="rounded-2xl bg-brand-50 p-4 text-sm ring-1 ring-brand-100">
                <div className="flex justify-between"><span>{L('টাকা + স্টক + পাওনা + জিনিস', 'Money + stock + dues + equipment')}</span><b className="tabular-nums">{tk(w.have)}</b></div>
                {stock > 0 && <div className="flex justify-between text-xs text-muted"><span>{L('এর মধ্যে স্টক (কেনা দামে)', 'of which stock (at cost)')}</span><span className="tabular-nums">{tk(stock)}</span></div>}
                {n(known.due) + n(known.owe) > 0 && <div className="flex justify-between text-xs text-muted"><span>{L('অ্যাপে আগে থেকে লেখা বাকি / দেনা', 'Dues already in the app')}</span><span className="tabular-nums">{tk(n(known.due))} / {tk(n(known.owe))}</span></div>}
                <div className="flex justify-between"><span>{L('বাদ: দেনা + লোন', 'Less: owed + loans')}</span><b className="tabular-nums">− {tk(w.owe)}</b></div>
                <div className="mt-2 flex justify-between border-t border-brand-200 pt-2 text-base"><span className="font-semibold">{L('দোকানে আপনার মোট', 'Your shop is worth')}</span><b className="tabular-nums text-brand-800">{tk(w.worth)}</b></div>
            </div>
        </div>
    );
}

/** From Finance (when not done at setup) — same form in a drawer. */
export function OpeningSheet({ onClose }) {
    const st = useStore();
    const { L, fin_setOpening } = st;
    const [d, setD] = useState(() => openingDraft(st.stk_accounts));
    const stock = useMemo(() => (st.batches || []).reduce((a, b) => a + Math.max(0, b.qty) * (b.cost || 0), 0), [st.batches]);
    const known = useMemo(() => ({ due: (st.customers || []).reduce((a, c) => a + (c.due || 0), 0), owe: (st.suppliers || []).reduce((a, x) => a + (x.due || 0), 0) }), [st.customers, st.suppliers]);
    const dirty = [d.customers, d.suppliers, d.assets, d.loans].some((r) => r.length) || d.accounts.some((a) => !a.id);
    return (
        <FormDrawer open onClose={onClose} title={L('প্রথম দিনের হিসাব', 'Opening balances')} dirty={dirty} saveText={L('সেভ করুন', 'Save')} cancelText={L('বাতিল', 'Cancel')} onSave={() => fin_setOpening(d)}>
            <OpeningForm value={d} onChange={setD} stock={stock} known={known} />
        </FormDrawer>
    );
}

export default OpeningForm;
