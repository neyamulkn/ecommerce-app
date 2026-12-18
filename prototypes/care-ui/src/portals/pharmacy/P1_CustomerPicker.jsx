// Customer picker for the counter (search by phone → not found → quick add) + quick-add form reused by Customers & Quotations.

import { useState } from 'react';
import { Search, UserPlus, User, ChevronDown, Percent, Camera, X, Check } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Drawer, Field, Input } from '../../ui/kit';
import { squareImage } from '../../ui/MedPack';
import useCan from '../../lib/useCan';
import { taka, fmtNum, cx } from '../../lib/format';
import { digits } from './P1_counter';
import { customerApp } from '../../lib/contact';
import { confirmAsk } from '../../ui/kit';
import { Smartphone } from 'lucide-react';

/** Round customer photo picker (camera on phones / file on PC → 200×200 picture). Empty = the name's first letter. */
function CustomerPhoto({ value, name, onChange, disabled }) {
    const [busy, setBusy] = useState(false);
    const onFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        try {
            onChange(await squareImage(file, 200, 0.8, 0));
        } catch {
            /* unreadable picture — keep the old one */
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="relative shrink-0">
            <label title="ছবি" className="grid h-12 w-12 cursor-pointer place-items-center overflow-hidden rounded-full bg-brand-50 text-brand-800 ring-1 ring-line focus-within:ring-2 focus-within:ring-brand-500 hover:ring-brand-300">
                {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : name.trim() ? <span className="text-lg font-semibold">{name.trim()[0]}</span> : <Camera className="h-5 w-5" />}
                <span className="absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-white text-brand-700 shadow ring-1 ring-line">
                    <Camera className="h-3 w-3" />
                </span>
                <input type="file" accept="image/*" capture="user" aria-label="ছবি" className="sr-only" onChange={onFile} disabled={busy || disabled} />
            </label>
            {value && !disabled && (
                <button type="button" aria-label="ছবি মুছুন" onClick={() => onChange('')} className="absolute -top-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-white text-rose-600 shadow ring-1 ring-line">
                    <X className="h-3 w-3" />
                </button>
            )}
        </div>
    );
}

/**
 * Add form; with `customer` it is the edit form (same fields, filled in). In edit, আগের বাকি = the old-khata due
 * typed earlier — changing it moves the due by the difference (fixes a typo like 3200 for 2300).
 */
export function QuickAddCustomerForm({ initial = {}, customer, onSaved, onCancel, submitLabel }) {
    const st = useStore();
    const { sales_addCustomer, sales_updateCustomer, sales_setAppLink, sales_customerTerms = {}, customers = [], L } = st;
    // what this person may change (core pattern: one key per action, fields without the key are not shown)
    const can = useCan();
    const canEditBase = !customer || can('pharmacy-customers-edit'); // name, phone, address, photo, nickname
    // on the app → name / phone / photo / address are the customer's own (they change them in their app); the shop
    // keeps its own fields + a nickname only it sees (owner 2026-11-27)
    const app = customer ? customerApp(st, customer) : null;
    const canBase = canEditBase && !app;
    const canCredit = can('pharmacy-customers-credit'); // limit + discount
    const canOld = can('pharmacy-customers-opening-due'); // আগের বাকি
    const [f, setF] = useState(() =>
        customer
            ? { nickname: customer.nickname || '', name: customer.name || '', phone: customer.phone || '', limit: String(customer.limit || 0), discountPct: String(sales_customerTerms[customer.id]?.discountPct || 0), openingDue: customer.openingDue ? String(customer.openingDue) : '', address: customer.address || '', photo: customer.photo || '' }
            : { nickname: '', name: '', phone: '', limit: '2000', discountPct: '0', openingDue: '', address: '', photo: '', ...initial },
    );
    const okPhone = digits(f.phone).length === 11 && digits(f.phone).startsWith('01');
    // the paper khata often has a name only ("করিম চাচা") — phone optional; given → reminders / receipts can reach them
    const ok = f.name.trim() && (!digits(f.phone) || okPhone);
    const old = Math.max(0, parseFloat(f.openingDue) || 0);
    const limit = parseFloat(f.limit) || 0;
    // the due after saving: new customer = the old due; edit = today's due moved by the change in the old due
    const dueAfter = customer ? Math.max(0, (customer.due || 0) + old - (customer.openingDue || 0)) : old;
    // due above the limit would mark them "সীমা পার" at once → the limit rises to cover it (0 = no more credit stays 0)
    const limitUp = limit > 0 && dueAfter > limit && old !== (customer?.openingDue || 0) ? Math.ceil(dueAfter / 500) * 500 : 0;
    const save = () => {
        if (!ok) return;
        // only what this person may change is sent (the server checks the same keys); a new customer without the
        // credit key gets the shop's defaults (limit ৳2,000, no discount)
        const data = {
            ...(canBase && { name: f.name, phone: f.phone, address: f.address, photo: f.photo }),
            ...(canEditBase && customer && { nickname: f.nickname }),
            ...((canCredit || limitUp) && { limit: limitUp || limit }),
            ...(canCredit && { discountPct: parseFloat(f.discountPct) || 0 }),
            ...(canOld && { openingDue: old }),
        };
        if (customer) {
            if (sales_updateCustomer(customer.id, data) !== false) onSaved?.(customer.id);
            return;
        }
        onSaved?.(sales_addCustomer({ limit, discountPct: 0, ...data }));
    };
    const oldHint = limitUp
        ? L(`বাকির সীমা ${taka(limitUp)} হবে`, `Credit limit becomes ${taka(limitUp)}`)
        : customer && old !== (customer.openingDue || 0)
          ? L(`এখনকার বাকি ${taka(customer.due || 0)} → ${taka(dueAfter)} হবে`, `Due becomes ${taka(dueAfter)}`)
          : L('পুরোনো খাতায় যা বাকি আছে', 'Due from the old khata');
    return (
        <div className="space-y-3" onKeyDown={(e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && (e.preventDefault(), save())}>
            {app && (
                <div className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">
                    <div className="flex items-center gap-1.5 font-medium">
                        <Smartphone className="h-4 w-4" /> {L('অ্যাপে আছেন', 'On the app')}
                        {app.name && app.name !== customer.name && <span className="font-normal">· {L(`অ্যাপে নাম: ${app.name}`, `App name: ${app.name}`)}</span>}
                    </div>
                    <p className="mt-0.5 text-xs">{L('নাম, ফোন, ছবি, ঠিকানা কাস্টমার নিজে অ্যাপে বদলান। দোকান বদলাতে পারে: ডাকনাম, বাকির সীমা, ছাড়, আগের বাকি।', 'Name, phone, photo, address are changed by the customer in the app. The shop changes: nickname, credit limit, discount, old due.')}</p>
                    {canEditBase && (
                        <button
                            type="button"
                            className="mt-1 min-h-9 text-xs font-medium text-sky-800 underline"
                            onClick={async () => {
                                const yes = await confirmAsk({ title: L('অ্যাপের সাথে জোড়া খুলবেন?', 'Unlink from the app?'), body: L(`এই নম্বরের অ্যাপ একাউন্ট (${app.name}) আর দোকানের ${customer.name} আলাদা মানুষ হলে খুলুন — তখন এই কাস্টমারের তথ্য দোকান বদলাতে পারবে। বাকি, বিল, খাতা সব থাকবে।`, `Unlink if the app account on this number (${app.name}) is not the shop's ${customer.name}. Dues, bills and the book stay.`), confirmText: L('জোড়া খুলুন', 'Unlink') });
                                if (yes) sales_setAppLink(customer.id, false);
                            }}
                        >
                            {L('অন্য মানুষ? অ্যাপের সাথে জোড়া খুলুন', 'Different person? Unlink from the app')}
                        </button>
                    )}
                </div>
            )}
            {customer?.appUnlinked && canEditBase && (
                <p className="text-xs text-muted">
                    {L('অ্যাপের সাথে জোড়া খোলা আছে।', 'Unlinked from the app.')}{' '}
                    <button type="button" className="font-medium text-brand-700 underline" onClick={() => sales_setAppLink(customer.id, true)}>
                        {L('আবার জুড়ুন', 'Link again')}
                    </button>
                </p>
            )}
            <Field label={L('মোবাইল নম্বর (ঐচ্ছিক)', 'Mobile (optional)')} hint={!okPhone && f.phone ? L('১১ সংখ্যার নম্বর দিন (01XXXXXXXXX)', '11 digits') : L('দিলে বাকির রসিদ আর মনে করানো যাবে', 'Lets receipts and reminders reach them')}>
                <Input disabled={!canBase} inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" autoFocus={!f.phone} />
            </Field>
            <div className="flex items-end gap-3">
                <CustomerPhoto disabled={!canBase} value={f.photo} name={f.name} onChange={(photo) => setF((x) => ({ ...x, photo }))} />
                <Field className="min-w-0 flex-1" label={L('নাম', 'Name')}>
                    <Input disabled={!canBase} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="যেমন: Shahidul Islam" autoFocus={!!f.phone} />
                    {/* same name already in the khata — maybe the same person (pick them), maybe not (add a mark: "Jamal Uddin (সেনপাড়া)") */}
                    {(() => {
                        const same = f.name.trim().length > 2 && customers.filter((c) => !c.archived && c.id !== customer?.id && c.name.trim().toLowerCase() === f.name.trim().toLowerCase());
                        return same && same.length > 0 ? (
                            <span className="mt-1 block text-xs text-amber-700">{L(`এই নামে আরেকজন আছেন (${same.map((c) => c.phone || 'ফোন নেই').join(', ')}) — একই মানুষ হলে তাঁকেই বাছুন, না হলে নামের সাথে চেনার চিহ্ন দিন`, `Someone with this name exists (${same.map((c) => c.phone || 'no phone').join(', ')})`)}</span>
                        ) : null;
                    })()}
                </Field>
            </div>
            {customer && (
                <Field label={L('ডাকনাম (ঐচ্ছিক)', 'Nickname (optional)')} hint={L('শুধু দোকান দেখে — যেমন: করিম ভাই, মসজিদের পাশে', 'Only the shop sees it')}>
                    <Input disabled={!canEditBase} value={f.nickname} onChange={(e) => setF({ ...f, nickname: e.target.value })} />
                </Field>
            )}
            <Field label={L('ঠিকানা (ঐচ্ছিক)', 'Address (optional)')}>
                <Input disabled={!canBase} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="যেমন: বাসা ১২, রোড ৩, মিরপুর ১০" />
            </Field>
            {canOld && (
            <Field
                label={L('আগের বাকি (ঐচ্ছিক)', 'Previous due (optional)')}
                hint={oldHint}
            >
                <Input inputMode="decimal" value={f.openingDue} onChange={(e) => setF({ ...f, openingDue: e.target.value })} placeholder="৳ ০" />
            </Field>
            )}
            {canCredit && (
            <div className="grid grid-cols-2 gap-3">
                <Field label={L('বাকির সীমা (৳)', 'Credit limit')} hint={L('০ = বাকি দেওয়া যাবে না', '0 = no credit')}>
                    <Input inputMode="decimal" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} />
                </Field>
                <Field label={L('ডিফল্ট ছাড় %', 'Default discount %')} hint={L('প্রতি বিলে নিজে বসবে', 'Auto-applied')}>
                    <Input inputMode="decimal" value={f.discountPct} onChange={(e) => setF({ ...f, discountPct: e.target.value })} />
                </Field>
            </div>
            )}
            <div className="flex gap-2 pt-1">
                {onCancel && (
                    <Button variant="outline" className="flex-1" onClick={onCancel}>
                        {L('বাতিল', 'Cancel')}
                    </Button>
                )}
                <Button className="flex-[2]" disabled={!ok} onClick={save}>
                    {customer ? <Check className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />} {submitLabel || (customer ? L('সেভ করুন', 'Save') : L('সেভ করে বাছুন', 'Save & select'))}
                    {ok && <kbd className="ml-1 rounded bg-white/20 px-1.5 text-xs font-normal">Enter</kbd>}
                </Button>
            </div>
        </div>
    );
}

export function CustomerPickerSheet({ open, onClose, value, onPick }) {
    const { L } = useStore();
    const [adding, setAdding] = useState(false);
    const close = () => {
        setAdding(false);
        onClose();
    };
    return (
        <Drawer open={open} onClose={close} title={adding ? L('নতুন কাস্টমার', 'New customer') : L('কাস্টমার বাছাই', 'Select customer')}>
            {open && <CustomerPickerBody value={value} onPick={onPick} onDone={close} adding={adding} setAdding={setAdding} />}
        </Drawer>
    );
}

/**
 * Search list + quick add — the body of the picker, shared by CustomerPickerSheet and the POS customer Popover (F4).
 * onDone() runs after a pick. adding / setAdding optional (lets the container change its title).
 */
export function CustomerPickerBody({ value, onPick, onDone, adding: addingProp, setAdding: setAddingProp, max = 12 }) {
    const { customers, sales_customerTerms = {}, L } = useStore();
    const canAdd = useCan()('pharmacy-customers-create');
    const [q, setQ] = useState('');
    const [addingOwn, setAddingOwn] = useState(false);
    const adding = addingProp ?? addingOwn;
    const setAdding = setAddingProp || setAddingOwn;
    const s = q.trim().toLowerCase();
    const d = digits(q);
    const list = customers.filter((c) => !c.archived).filter((c) => !s || (d.length >= 3 ? digits(c.phone).includes(d) : `${c.name} ${c.phone}`.toLowerCase().includes(s))).slice(0, max);
    const pick = (id) => {
        onPick(id);
        setQ('');
        setAdding(false);
        onDone?.();
    };
    return (
        <>
            {adding ? (
                <QuickAddCustomerForm initial={{ phone: d.length >= 3 ? q.trim() : '', name: d.length >= 3 ? '' : q.trim() }} onSaved={pick} onCancel={() => setAdding(false)} />
            ) : (
                <div className="space-y-3">
                    <div className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:ring-2 focus-within:ring-brand-500">
                        <Search className="h-4 w-4 text-slate-400" />
                        <input autoFocus inputMode="tel" className="h-full w-full bg-transparent text-base outline-none" placeholder={L('মোবাইল নম্বর বা নাম', 'Phone or name')} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
                                if (e.key !== 'Enter' || !s) return;
                                e.preventDefault();
                                // Enter: pick the top match, or start "new customer" with this number when nobody matches.
                                if (list[0]) pick(list[0].id);
                                else if (canAdd) setAdding(true);
                            }} aria-label={L('কাস্টমার খুঁজুন', 'Search customer')} />
                    </div>
                    <div className="space-y-1.5">
                        {list.map((c) => {
                            const disc = sales_customerTerms[c.id]?.discountPct || 0;
                            return (
                                <button
                                    key={c.id}
                                    onClick={() => pick(c.id)}
                                    className={cx('flex min-h-12 w-full items-center gap-3 rounded-xl border p-2.5 text-left', c.id === value ? 'border-brand-500 bg-brand-50' : 'border-line hover:bg-slate-50')}
                                >
                                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold">{c.name[0]}</div>
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-medium">{c.id === 0 ? L('সাধারণ কাস্টমার', 'Walk-in Customer') : c.name}</div>
                                        <div className="text-xs text-muted">{c.phone || L('ফোন ছাড়া', 'no phone')}</div>
                                    </div>
                                    <div className="flex flex-col items-end gap-0.5 text-xs">
                                        {c.due > 0 && <span className={cx('tabular-nums', c.limit && c.due > c.limit ? 'text-rose-600' : 'text-amber-700')}>বাকি {taka(c.due)}</span>}
                                        {disc > 0 && <Badge tone="green">ছাড় {fmtNum(disc)}%</Badge>}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    {!list.length && (
                        <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                            {L('এই নম্বরে কোনো কাস্টমার নেই।', 'No customer with this number.')}
                        </div>
                    )}
                    {canAdd && (
                    <Button variant={list.length ? 'outline' : 'primary'} className="w-full" onClick={() => setAdding(true)}>
                        <UserPlus className="h-4 w-4" /> {d.length >= 3 ? `${q.trim()} — ${L('নতুন কাস্টমার যোগ করুন', 'add new customer')}` : L('নতুন কাস্টমার যোগ করুন', 'Add new customer')}
                        {!list.length && s && <kbd className="ml-1 rounded bg-white/20 px-1.5 text-xs font-normal">Enter</kbd>}
                    </Button>
                    )}
                </div>
            )}
        </>
    );
}

/** Compact button that shows the chosen customer; opens the picker. */
export function CustomerChip({ customerId, onClick, discountPct }) {
    const { customers, L } = useStore();
    const c = customers.find((x) => x.id === customerId);
    const over = c?.limit && c.due > c.limit;
    return (
        <button onClick={onClick} className="flex h-11 w-full items-center gap-2 rounded-xl border border-line bg-white px-3 text-left text-sm hover:bg-slate-50">
            <User className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="min-w-0 flex-1 truncate">
                <b className="font-medium">{(c?.id !== 0 && c?.name) || L('সাধারণ কাস্টমার', 'Walk-in Customer')}</b>
                {c?.phone && <span className="text-muted"> · {c.phone}</span>}
            </span>
            {discountPct > 0 && (
                <Badge tone="green">
                    <Percent className="h-3 w-3" /> {fmtNum(discountPct)}
                </Badge>
            )}
            {c?.due > 0 && <Badge tone={over ? 'red' : 'amber'}>বাকি {taka(c.due)}</Badge>}
            {c?.advance > 0 && <Badge tone="green">অগ্রিম {taka(c.advance)}</Badge>}
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        </button>
    );
}
