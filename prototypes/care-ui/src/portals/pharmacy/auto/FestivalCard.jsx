// Stock → বিক্রির গতি → "সামনের উৎসব". The calendar (national dates from NK + the owner's own), each with a countdown
// and what sells more; a festival inside its reminder window opens its list → tick → early order (one PO per supplier).
// The owner can move a date (moon), turn one off, or add a local event. Numbers: festivals.js.

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PartyPopper, CalendarDays, Plus, ShoppingCart, Pencil, X } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Card, Field, Input, FormDrawer } from '../../../ui/kit';
import { fmtDate, fmtQty, digits, cx } from '../../../lib/format';
import { festivalOutlook, festivalsOf, FEST_CATS, CAT_BN } from './festivals';

const liftText = (lifts) =>
    Object.entries(lifts || {})
        .map(([c, v]) => `${CAT_BN[c] || c} +${digits(Math.round(v * 100))}%`)
        .join(' · ');

export default function FestivalCard() {
    const st = useStore();
    const { L, createPO, aw_editFestival, aw_addFestival, aw_removeFestival } = st;
    const nav = useNavigate();
    const list = useMemo(() => festivalOutlook(st), [st.medicines, st.sales, st.purchaseOrders, st.aw_festivalEdits, st.aw_ownFestivals]); // eslint-disable-line react-hooks/exhaustive-deps
    const off = useMemo(() => festivalsOf(st).filter((f) => f.off), [st.aw_festivalEdits, st.aw_ownFestivals]); // eslint-disable-line react-hooks/exhaustive-deps
    const [open, setOpen] = useState(() => list.find((f) => f.show)?.id || null);
    const [skip, setSkip] = useState({});
    const [form, setForm] = useState(null); // add / edit in a popup form (FestivalForm)
    const [all, setAll] = useState(false); // phone: only what needs action + the next one, rest folded
    const visible = all ? list : list.filter((f, i) => f.show || i === 0 || f.daysTo <= 0);

    const order = (f) => {
        const bySup = {};
        for (const it of f.items.filter((x) => !x.ordered && !skip[`${f.id}:${x.m.id}`] && x.supplier)) (bySup[it.supplier.id] ||= []).push({ medicineId: it.m.id, unit: it.unit, qty: it.boxes, rate: Math.round(it.m.cost * it.m.pack[0].base) });
        Object.entries(bySup).forEach(([sid, lines]) => createPO({ supplierId: Number(sid), lines, fromRequest: null, note: f.note }));
        nav('/pharmacy/buy-list?tab=po');
    };

    return (
        <Card className="border-amber-200 p-4">
            <div className="flex flex-wrap items-center gap-2">
                <PartyPopper className="h-4 w-4 text-amber-600" />
                <h3 className="font-semibold">{L('সামনের উৎসব — আগে থেকে রাখুন', 'Upcoming festivals')}</h3>
                <Button variant="ghost" className="ml-auto" onClick={() => setForm({ mode: 'add' })}>
                    <Plus className="h-4 w-4" /> {L('নিজের উৎসব / মেলা', 'Add local event')}
                </Button>
            </div>
            <p className="mt-1 text-xs text-muted">{L('প্রতি বছর একই তারিখে নিজে থেকে আসবে। ঈদ / রমজান / পূজার তারিখ আলাদা হলে "তারিখ" চেপে বদলে নিন। নির্দিষ্ট দিন আগে থেকে মনে করাবে।', 'Comes back on the same date every year. If Eid / Ramadan / Puja falls on another day, tap "Date" to move it.')}</p>

            <ul className="mt-3 divide-y divide-line">
                {visible.map((f) => {
                    const isOpen = open === f.id;
                    const ticked = f.items.filter((x) => !x.ordered && !skip[`${f.id}:${x.m.id}`]);
                    return (
                        <li key={f.id} className="py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <button type="button" onClick={() => setOpen(isOpen ? null : f.id)} className="min-w-0 flex-1 text-left">
                                    <span className="flex flex-wrap items-center gap-1.5">
                                        <b>{f.name}</b>
                                        <Badge tone={f.daysTo <= 0 ? 'green' : f.show ? 'amber' : 'slate'}>{f.daysTo <= 0 ? L('চলছে', 'On now') : L(`${digits(f.daysTo)} দিন বাকি`, `${f.daysTo} days`)}</Badge>
                                        {f.moon && !f.moved && <Badge>{L('চাঁদ দেখে বদলাতে পারে', 'May move with the moon')}</Badge>}
                                        {f.moved && <Badge tone="blue">{L('তারিখ বদলানো', 'Date moved')}</Badge>}
                                        {f.source === 'own' && <Badge tone="violet">{L('নিজের', 'Own')}</Badge>}
                                        {f.items.length > 0 && f.todo.length === 0 && <Badge tone="green">✓ {L('আগাম অর্ডার দেওয়া', 'Ordered')}</Badge>}
                                    </span>
                                    <span className="block text-xs text-muted">
                                        {fmtDate(f.start)}{f.days > 1 ? ` · ${digits(f.days)} ${L('দিন', 'days')}` : ''} · {liftText(f.lifts)} · {L(`${digits(f.notifyDays || 14)} দিন আগে মনে করাবে`, `reminds ${f.notifyDays || 14} days before`)} · {L('প্রতি বছর একই তারিখে', 'same date every year')}
                                    </span>
                                </button>
                                <button type="button" onClick={() => setForm({ mode: 'edit', f })} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm text-brand-700 hover:bg-brand-50" aria-label={L('বদলান', 'Edit')}>
                                    <Pencil className="h-3.5 w-3.5" /> {L('বদলান', 'Edit')}
                                </button>
                                <button type="button" onClick={() => (f.source === 'own' ? aw_removeFestival(f.id) : aw_editFestival(f.id, { off: true }))} className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm text-muted hover:bg-slate-100" aria-label={L('বন্ধ', 'Turn off')}>
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            {isOpen && (
                                <div className="mt-2 rounded-xl bg-amber-50/60 p-3">
                                    <p className="text-xs text-muted">{f.why}</p>
                                    {f.items.length ? (
                                        <>
                                            <ul className="mt-2 space-y-1.5">
                                                {f.items.map((it) => (
                                                    <li key={it.m.id}>
                                                        <label className="flex cursor-pointer items-center gap-2 text-sm">
                                                            <input type="checkbox" className="h-5 w-5" disabled={it.ordered} checked={!it.ordered && !skip[`${f.id}:${it.m.id}`]} onChange={() => setSkip((p) => ({ ...p, [`${f.id}:${it.m.id}`]: !p[`${f.id}:${it.m.id}`] }))} />
                                                            <span className="min-w-0 flex-1 truncate">
                                                                {it.m.brand} <span className="text-xs text-muted">+{digits(Math.round(it.lift * 100))}% · {it.supplier?.name}</span>
                                                            </span>
                                                            {it.ordered ? <Badge tone="green">✓</Badge> : <b className="shrink-0">{fmtQty(it.boxes, it.unit)}</b>}
                                                        </label>
                                                    </li>
                                                ))}
                                            </ul>
                                            <Button className="mt-2 w-full" disabled={!ticked.length} onClick={() => order(f)}>
                                                <ShoppingCart className="h-4 w-4" /> {L(`${f.name}-এর আগাম অর্ডার (${digits(ticked.length)}টা)`, `Order early (${ticked.length})`)}
                                            </Button>
                                        </>
                                    ) : (
                                        <p className="mt-1 text-sm text-muted">{L('এই ধরনের কোনো ওষুধ এখন বিক্রি হচ্ছে না।', 'None of these medicines sell now.')}</p>
                                    )}
                                </div>
                            )}
                        </li>
                    );
                })}
                {!list.length && <li className="py-2 text-sm text-muted">{L('সামনে কোনো উৎসব নেই।', 'No upcoming festivals.')}</li>}
            </ul>
            {list.length > visible.length && (
                <button type="button" onClick={() => setAll(true)} className="mt-1 min-h-11 text-sm font-medium text-brand-700">
                    {L(`সব উৎসব দেখুন (${digits(list.length)}টা)`, `See all festivals (${list.length})`)}
                </button>
            )}
            {all && list.length > 1 && (
                <button type="button" onClick={() => setAll(false)} className="mt-1 min-h-11 text-sm font-medium text-brand-700">
                    {L('কম দেখুন', 'Show less')}
                </button>
            )}
            {off.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <CalendarDays className="h-3.5 w-3.5" /> {L('বন্ধ রাখা:', 'Turned off:')}
                    {off.map((f) => (
                        <button key={f.id} type="button" onClick={() => aw_editFestival(f.id, { off: false })} className="min-h-9 rounded-full border border-line px-2 hover:bg-slate-50">
                            {f.name} · {L('চালু করুন', 'turn on')}
                        </button>
                    ))}
                </div>
            )}
            {form && <FestivalForm form={form} onClose={() => setForm(null)} onAdd={aw_addFestival} onEdit={aw_editFestival} L={L} />}
        </Card>
    );
}

/**
 * Add a local event or edit one, in a popup form (bottom sheet on a phone). A national festival: only the date, days
 * and reminder can change (NK sets the rest); an own event: everything. Saves on "সেভ" / Enter.
 */
function FestivalForm({ form, onClose, onAdd, onEdit, L }) {
    const f0 = form.f;
    const own = form.mode === 'add' || f0?.source === 'own';
    const firstCats = f0 ? Object.keys(f0.lifts || {}) : ['Gastric'];
    const firstPct = f0 ? Math.round((Object.values(f0.lifts || {})[0] || 0.2) * 100) : 20;
    const [init] = useState(() => ({ name: f0?.name || '', start: f0?.start || '', days: String(f0?.days || 1), notify: String(f0?.notifyDays || 7), cats: firstCats, pct: String(firstPct) }));
    const [v, setV] = useState(init);
    const changed = JSON.stringify(v) !== JSON.stringify(init); // ask before closing only when something was typed
    const set = (k) => (e) => setV({ ...v, [k]: typeof e === 'string' ? e : e.target.value });
    const ok = v.start && (!own || (v.name.trim() && v.cats.length));
    const save = () => {
        if (!ok) return;
        const base = { start: v.start, days: Math.max(1, parseInt(v.days, 10) || 1), notifyDays: Math.max(1, parseInt(v.notify, 10) || 7) };
        const ownBits = own ? { name: v.name.trim(), lifts: Object.fromEntries(v.cats.map((c) => [c, (parseInt(v.pct, 10) || 20) / 100])) } : {};
        if (form.mode === 'add') onAdd({ ...base, ...ownBits, why: L('আপনার এলাকার উৎসব', 'Your local event') });
        else onEdit(f0.id, { ...base, ...ownBits });
        onClose();
    };
    return (
        <FormDrawer
            open
            onClose={onClose}
            title={form.mode === 'add' ? L('নিজের উৎসব / মেলা যোগ', 'Add a local event') : L(`${f0.name} — বদলান`, `Edit ${f0.name}`)}
            subtitle={form.mode === 'edit' && !own ? L('NK-এর ক্যালেন্ডার — তারিখ, কত দিন আর কবে মনে করাবে বদলানো যায়', 'National calendar — date, days and reminder can change') : undefined}
            onSave={save}
            saveText={L('সেভ', 'Save')}
            saveDisabled={!ok}
            dirty={changed}
        >
            <div className="space-y-3" onKeyDown={(e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && save()}>
                {own && (
                    <Field label={L('নাম', 'Name')}>
                        <Input autoFocus placeholder={L('যেমন: এলাকার মেলা', 'e.g. local fair')} value={v.name} onChange={set('name')} />
                    </Field>
                )}
                <div className="grid grid-cols-2 gap-3">
                    <Field label={L('শুরুর তারিখ', 'Start date')}>
                        <Input type="date" autoFocus={!own} value={v.start} onChange={set('start')} />
                    </Field>
                    <Field label={L('কত দিন', 'Days')}>
                        <Input inputMode="numeric" value={v.days} onChange={(e) => setV({ ...v, days: e.target.value.replace(/\D/g, '') })} />
                    </Field>
                </div>
                <Field label={L('কত দিন আগে মনে করাবে', 'Remind how many days before')}>
                    <div className="flex flex-wrap gap-1.5">
                        {['3', '7', '14', '21', '30'].map((d) => (
                            <button key={d} type="button" onClick={() => set('notify')(d)} className={cx('min-h-10 rounded-full border px-3 text-sm', v.notify === d ? 'border-brand-500 bg-brand-50 font-medium text-brand-800' : 'border-line text-slate-600')}>
                                {digits(Number(d))} {L('দিন', 'd')}
                            </button>
                        ))}
                    </div>
                </Field>
                {own && (
                    <>
                        <Field label={L('কোন ধরনের ওষুধ বেশি চলে', 'What sells more')}>
                            <div className="flex flex-wrap gap-1.5">
                                {FEST_CATS.map((c) => {
                                    const on = v.cats.includes(c);
                                    return (
                                        <button key={c} type="button" onClick={() => setV({ ...v, cats: on ? v.cats.filter((x) => x !== c) : [...v.cats, c] })} className={cx('min-h-10 rounded-full border px-3 text-sm', on ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line text-slate-600')}>
                                            {CAT_BN[c]}
                                        </button>
                                    );
                                })}
                            </div>
                        </Field>
                        <Field label={L('কত % বেশি চলে', 'How much more (%)')}>
                            <Input inputMode="numeric" className="w-28" value={v.pct} onChange={(e) => setV({ ...v, pct: e.target.value.replace(/\D/g, '') })} />
                        </Field>
                    </>
                )}
                <p className="text-xs text-muted">{L('প্রতি বছর একই তারিখে নিজে থেকে আসবে।', 'Comes back on the same date every year.')}</p>
            </div>
        </FormDrawer>
    );
}
