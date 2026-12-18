// টাকার অ্যাকাউন্ট — the shop's own list of where money is kept (Settings → টাকার অ্যাকাউন্ট, also Finance → কাজ ▾).
// ONE list for everything: POS chips, every "কোথা থেকে / কোথায়" picker, balances, day close, the books.
// Cash is always on; বাকি is a switch (not an account). The owner adds only what the shop really has — a second
// bKash number, three bank accounts, or none — turns one off (at ৳0), marks which one the counter uses.

import { useEffect, useState } from 'react';
import { Banknote, Landmark, Smartphone, Plus, Pencil, CreditCard } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Field, Input, FormDrawer, LinkButton, confirmAsk } from '../../../ui/kit';
import { accountUsed } from '../../../mock/slices/finance';
import { cx, digits } from '../../../lib/format';
import { ACCOUNT_TYPES, typeBn } from '../../../mock/slices/pharmacyStock';
import { tk, ChipPick, MoneyInput } from '../F_ui';

const ICON = { cash: Banknote, bank: Landmark, mfs: Smartphone };

function Switch({ checked, onChange, disabled, label }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={!!checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={cx('relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50', checked ? 'bg-brand-600' : 'bg-slate-300')}
        >
            <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')} />
        </button>
    );
}

/**
 * addSignal: a number the page bumps when its own "+ নতুন অ্যাকাউন্ট" (top right of the section) is tapped.
 * showAdd: show the button here (Finance drawer has no section header).
 */
export default function MoneyAccounts({ addSignal = 0, showAdd = true }) {
    const st = useStore();
    const { L, stk_accounts = [], stk_settings = {}, fin_toggleAccount, stk_setSetting } = st;
    const [form, setForm] = useState(null); // null | {} (new) | account (edit)
    useEffect(() => {
        if (addSignal) setForm({});
    }, [addSignal]);
    const list = [...stk_accounts].sort((a, b) => (a.id === 'cash' ? -1 : b.id === 'cash' ? 1 : (a.active === false) - (b.active === false)));
    const dueOn = stk_settings.payments?.Due !== false;
    return (
        <div className="space-y-3">
            {showAdd && (
                <div className="flex justify-end">
                    <Button onClick={() => setForm({})}>
                        <Plus className="h-4 w-4" /> {L('নতুন অ্যাকাউন্ট', 'New account')}
                    </Button>
                </div>
            )}
            <ul className="divide-y divide-line">
                {list.map((a) => {
                    const Icon = ICON[a.type] || Landmark;
                    const off = a.active === false;
                    return (
                        <li key={a.id} className={cx('flex items-center gap-3 py-2.5', off && 'opacity-60')}>
                            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
                                <Icon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium">{a.name}</div>
                                <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
                                    {a.id !== 'cash' && <span>{typeBn(a.type)}{a.number ? ` · ${digits(a.number)}` : ''}</span>}
                                    {!off && a.counter && a.type !== 'bank' && <Badge tone="green">{L('কাউন্টারে', 'At counter')}</Badge>}
                                    {!off && a.type === 'bank' && a.counter && <Badge tone="green">{L('কাউন্টারে', 'At counter')}</Badge>}
                                    {!off && a.card && <Badge tone="blue">{L('কার্ড মেশিন', 'Card machine')}</Badge>}
                                    {off && <Badge tone="slate">{L('বন্ধ', 'Off')}</Badge>}
                                </div>
                            </div>
                            <div className="shrink-0 text-right text-sm font-semibold tabular-nums">{tk(a.balance)}</div>
                            {a.id !== 'cash' && (
                                <button type="button" onClick={() => setForm(a)} aria-label={L(`${a.name} বদলান`, `Edit ${a.name}`)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100">
                                    <Pencil className="h-4 w-4" />
                                </button>
                            )}
                            <Switch checked={!off} disabled={a.id === 'cash'} onChange={() => fin_toggleAccount(a.id)} label={L(`${a.name} চালু / বন্ধ`, `${a.name} on / off`)} />
                        </li>
                    );
                })}
                {/* বাকি — not an account, a switch: sell on credit at the counter or not */}
                <li className="flex items-center gap-3 py-2.5">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">৳</div>
                    <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">{L('বাকিতে বিক্রি', 'Sell on credit')}</div>
                        <div className="text-xs text-muted">{L('কাউন্টারে "বাকি" বাটন — টাকা কাস্টমারের বাকি খাতায় ওঠে', 'Shows "Due" at the counter')}</div>
                    </div>
                    <Switch checked={dueOn} onChange={(v) => stk_setSetting('payments', 'Due', v)} label={L('বাকিতে বিক্রি চালু / বন্ধ', 'Credit sales on / off')} />
                </li>
            </ul>

            <p className="text-xs text-muted">{L('যেটা দোকানে নেই সেটা বন্ধ রাখুন — কাউন্টার আর সব লিস্ট থেকে সরে যাবে। টাকা থাকা অ্যাকাউন্ট বন্ধ করা যায় না, আগে টাকা সরান। পুরনো হিসাব থেকে যায়।', 'Turn off what the shop does not use.')}</p>
            {form && <AccountForm init={form} onClose={() => setForm(null)} />}
        </div>
    );
}

function AccountForm({ init, onClose }) {
    const st = useStore();
    const { L, fin_saveAccount, fin_deleteAccount, fin_toggleAccount, stk_accounts = [] } = st;
    const canDelete = !isNewOf(init) && init.id !== 'cash' && !accountUsed(st, init.id);
    const isNew = isNewOf(init);
    // type = how it behaves (mobile banking: TrxID box, mobile number; bank: card machine) — the name can be any provider
    const [type, setType] = useState(init.type && init.type !== 'cash' ? init.type : 'mfs');
    const [name, setName] = useState(init.name || '');
    const [number, setNumber] = useState(init.number || '');
    const [opening, setOpening] = useState('');
    const [counter, setCounter] = useState(init.id ? !!init.counter : (init.type || 'mfs') !== 'bank'); // a bank comes to the counter through the card machine
    const [card, setCard] = useState(!!init.card);
    const [charge, setCharge] = useState(init.chargePct != null ? String(init.chargePct) : '');
    const bank = type === 'bank';
    const isCash = init.id === 'cash';
    const dirty = name !== (init.name || '') || number !== (init.number || '') || !!opening;
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={isNew ? L('নতুন অ্যাকাউন্ট', 'New account') : L(`${init.name} বদলান`, 'Edit account')}
            dirty={dirty}
            saveText={L('সেভ করুন', 'Save')}
            cancelText={L('বাতিল', 'Cancel')}
            saveDisabled={!name.trim()}
            onSave={() => fin_saveAccount({ id: init.id, name, type, number, counter, card: bank && card, chargePct: charge, opening: isNew ? parseFloat(opening) || 0 : 0 })}
        >
            <div className="space-y-4">
                {!isCash && (
                    <Field label={L('ধরন', 'Type')}>
                        <ChipPick value={type} onChange={(t) => (setType(t), isNew && setCounter(t !== 'bank'))} options={ACCOUNT_TYPES.map((t) => ({ value: t.type, label: t.bn }))} />
                    </Field>
                )}
                <Field label={L('অ্যাকাউন্টের নাম', 'Account name')}>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={bank ? L('যেমন: ইসলামী ব্যাংক কারেন্ট', 'e.g. Islami Bank current') : L('যেমন: বিকাশ মার্চেন্ট, নগদ, উপায়, ট্যাপ', 'e.g. bKash merchant, Upay')} autoFocus />
                </Field>
                <Field label={bank ? L('অ্যাকাউন্ট নম্বর (ঐচ্ছিক)', 'Account number (optional)') : L('নম্বর (ঐচ্ছিক)', 'Number (optional)')}>
                    <Input inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} placeholder={bank ? '1234' : '01XXX-XXXXXX'} />
                </Field>
                {isNew && (
                    <Field label={L('বর্তমান ব্যালান্স (ঐচ্ছিক)', 'Current balance (optional)')}>
                        <MoneyInput value={opening} onChange={setOpening} />
                    </Field>
                )}
                <label className="flex min-h-11 items-center gap-3">
                    <input type="checkbox" className="h-5 w-5" checked={counter} onChange={(e) => setCounter(e.target.checked)} />
                    <span className="text-sm">
                        {L('কাউন্টারে দেখাবে', 'Show at counter')}
                    </span>
                </label>
                {!isCash && (type === 'mfs' || card) && (
                    <Field label={L('চার্জ % (ঐচ্ছিক)', 'Charge % (optional)')}>
                        <Input inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value.replace(/[^d.]/g, ''))} placeholder="1.5" />
                    </Field>
                )}
                {bank && (
                    <label className="flex min-h-11 items-center gap-3">
                        <input type="checkbox" className="h-5 w-5" checked={card} onChange={(e) => setCard(e.target.checked)} />
                        <span className="text-sm">
                            <CreditCard className="mr-1 inline h-4 w-4 text-slate-500" />
                            {L('কার্ড মেশিন আছে', 'Card machine')}
                        </span>
                    </label>
                )}
                {!isNew && init.id !== 'cash' && (
                    <div className="border-t border-line pt-3">
                        {canDelete ? (
                            <button
                                type="button"
                                className="min-h-11 text-sm font-medium text-rose-700"
                                onClick={async () => {
                                    const ok = await confirmAsk({ title: L(`${init.name} মুছে ফেলবেন?`, 'Delete account?'), body: L('এই অ্যাকাউন্টে কোনো লেনদেন হয়নি, তাই পুরোপুরি মুছে যাবে।', 'It was never used.'), confirmText: L('হ্যাঁ, মুছুন', 'Delete'), tone: 'danger' });
                                    if (ok && fin_deleteAccount(init.id)) onClose();
                                }}
                            >
                                {L('অ্যাকাউন্টটা মুছে ফেলুন', 'Delete this account')}
                            </button>
                        ) : (
                            <p className="text-xs text-muted">{L('এই অ্যাকাউন্টে টাকা আছে বা লেনদেন হয়েছে — মুছা যাবে না (পুরনো হিসাব থাকতে হবে)। দরকার না হলে লিস্টে সুইচ দিয়ে বন্ধ করুন।', 'Used — turn it off instead of deleting.')}</p>
                        )}
                    </div>
                )}
            </div>
        </FormDrawer>
    );
}

const isNewOf = (init) => !init.id;

/** Small link-style door used on Finance (opens the same list in a drawer). */
export function MoneyAccountsDoor({ onOpen }) {
    const { L } = useStore();
    return (
        <LinkButton onClick={onOpen} arrow>
            {L('অ্যাকাউন্ট যোগ / চালু-বন্ধ', 'Add / turn accounts on or off')}
        </LinkButton>
    );
}
