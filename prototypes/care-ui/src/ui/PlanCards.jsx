// Plan cards — the one plan-choice layout for every portal (owner 2026-11-17, from a SaaS pricing screenshot):
// plans side by side (phone: one under another, the popular one first), "সবচেয়ে জনপ্রিয়" on one, big price, short ✓
// list (more behind "আরও দেখুন"), one button. Monthly / yearly switch (yearly = 10 months' price, "২ মাস ফ্রি").
// Under the cards: what every plan has + "change any time, nothing is deleted".
// Data: ui/planCardData.js (everything comes from Admin). The caller decides what "choose" does (pay sheet, confirm…).

import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Crown, Pencil, Phone, Plus } from 'lucide-react';
import { Badge, Button } from './kit';
import { cx, fmtNum, lx, taka } from '../lib/format';

const SHOW = 6; // ✓ lines before "আরও দেখুন"

/**
 * plans: planCardsFor(...) · currentId · onChoose(plan, cycle 'month' | 'year') · contact: phone for the biggest plan
 * everyPlan: one plain line of what every plan has · trialId: the plan on trial (button says "এখনই নিন")
 * admin: { onEdit(p), onMove(p, -1 | 1), onAdd(), usersOf(p) } — Admin edits right on the cards (tap a card = edit)
 */
export default function PlanCards({ plans, currentId, onChoose, contact, everyPlan, trialId, admin, className }) {
    const [cycle, setCycle] = useState('month');
    const [open, setOpen] = useState({});
    const rank = (id) => plans.findIndex((p) => p.id === id);
    const anyPaid = plans.some((p) => p.price);
    // phone: the popular plan first (Admin: keep the real order — it IS the size)
    const order = admin ? plans : [...plans].sort((a, b) => (b.popular ? 1 : 0) - (a.popular ? 1 : 0));
    const cols = plans.length + (admin?.onAdd ? 1 : 0);
    return (
        <div className={cx('space-y-3', className)}>
            {anyPaid && (
                <div className="flex justify-center">
                    <div className="inline-flex rounded-full bg-slate-100 p-1 text-sm" role="radiogroup" aria-label={lx('কীভাবে দেবেন', 'How to pay')}>
                        {[
                            ['month', lx('মাসে মাসে', 'Monthly')],
                            ['year', lx('বছরে একবার · ২ মাস ফ্রি', 'Yearly · 2 months free')],
                        ].map(([v, l]) => (
                            <button key={v} type="button" role="radio" aria-checked={cycle === v} onClick={() => setCycle(v)} className={cx('min-h-9 rounded-full px-3', cycle === v ? 'bg-white font-medium shadow-sm' : 'text-muted')}>
                                {l}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div className={cx('grid gap-3', cols >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : cols === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
                {order.map((p) => {
                    const cur = p.id === currentId;
                    const up = rank(p.id) > rank(currentId);
                    const last = rank(p.id) === plans.length - 1 && plans.length >= 3;
                    const price = cycle === 'year' ? p.priceYear || p.price * 10 : p.price;
                    const more = open[p.id];
                    return (
                        <div
                            key={p.id}
                            style={{ order: rank(p.id) }}
                            className={cx('relative flex flex-col rounded-2xl p-4 ring-1 max-md:!order-none', p.popular ? 'bg-brand-50/60 ring-2 ring-brand-500' : 'bg-white ring-line', cur && !admin && 'ring-2 ring-emerald-500', admin && 'cursor-pointer hover:shadow-md')}
                            onClick={admin ? () => admin.onEdit(p) : undefined}
                        >
                            {p.popular && <span className="absolute -top-2.5 right-4 rounded-full bg-brand-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">{lx('সবচেয়ে জনপ্রিয়', 'Most popular')}</span>}
                            <div className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-lg font-bold">
                                    {p.paid && <Crown className="h-4 w-4 text-amber-500" />}
                                    {p.name}
                                </span>
                                {admin ? <Badge tone="slate">{admin.usersOf?.(p) ? lx(`এখন ${fmtNum(admin.usersOf(p))} জন`, `${admin.usersOf(p)} now`) : rank(p.id) === 0 ? lx('শুরুর প্ল্যান', 'Starter plan') : lx('কেউ নেই', 'Nobody')}</Badge> : cur && <Badge tone="green">{trialId === p.id ? lx('ট্রায়াল চলছে', 'On trial') : lx('এখন চালু', 'Current')}</Badge>}
                            </div>
                            {p.tag && <p className="text-sm text-muted">{p.tag}</p>}
                            <div className="mt-2 text-3xl font-bold tabular-nums">
                                {price ? taka(price) : lx('ফ্রি', 'Free')}
                                {price > 0 && <span className="ml-1 text-sm font-normal text-muted">/{cycle === 'year' ? lx('বছর', 'year') : lx('মাস', 'month')}</span>}
                            </div>
                            {cycle === 'year' && p.price > 0 && <p className="text-xs text-emerald-700">{lx(`মাসে ${taka(Math.round(price / 12))} পড়ে · ${taka(Math.max(0, p.price * 12 - price))} বাঁচে`, `${taka(Math.round(price / 12))} a month · save ${taka(Math.max(0, p.price * 12 - price))}`)}</p>}
                            <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                                {(more ? p.bullets : p.bullets.slice(0, SHOW)).map((b) => (
                                    <li key={b} className={cx('flex gap-1.5', b.endsWith('সাথে:') && 'font-medium')}>
                                        {!b.endsWith('সাথে:') && <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />}
                                        {b}
                                    </li>
                                ))}
                            </ul>
                            {p.bullets.length > SHOW && (
                                <button type="button" onClick={(e) => (e.stopPropagation(), setOpen({ ...open, [p.id]: !more }))} className="mt-1 self-start text-xs font-medium text-brand-700">
                                    {more ? lx('কম দেখুন', 'Show less') : lx(`আরও ${fmtNum(p.bullets.length - SHOW)}টা দেখুন`, `Show ${p.bullets.length - SHOW} more`)}
                                </button>
                            )}
                            {admin ? (
                                // Admin: ← smaller · ✏️ edit · bigger → (the order is the size)
                                <div className="mt-3 flex gap-2" onClick={(e) => e.stopPropagation()}>
                                    <Button variant="outline" size="icon" aria-label={lx(`${p.name} ছোটর দিকে`, `Move ${p.name} smaller`)} disabled={rank(p.id) === 0} onClick={() => admin.onMove(p, -1)}>
                                        <ChevronLeft className="h-4 w-4" />
                                    </Button>
                                    <Button className="flex-1" variant="outline" onClick={() => admin.onEdit(p)}>
                                        <Pencil className="h-4 w-4" /> {lx('এডিট', 'Edit')}
                                    </Button>
                                    <Button variant="outline" size="icon" aria-label={lx(`${p.name} বড়র দিকে`, `Move ${p.name} bigger`)} disabled={rank(p.id) === plans.length - 1} onClick={() => admin.onMove(p, 1)}>
                                        <ChevronRight className="h-4 w-4" />
                                    </Button>
                                </div>
                            ) : last && contact && !cur ? (
                                <a href={`tel:${contact}`} className="mt-3 inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-ink text-sm font-medium text-white">
                                    <Phone className="h-4 w-4" /> {lx('কথা বলুন', 'Talk to us')}
                                </a>
                            ) : (
                                <Button className="mt-3 w-full" variant={cur ? 'soft' : p.popular || up ? 'primary' : 'outline'} disabled={cur && trialId !== p.id} onClick={() => onChoose(p, cycle)}>
                                    {cur ? (trialId === p.id ? lx('এখনই নিন', 'Get it now') : lx('চালু আছে', 'Active')) : p.button || (!p.price ? lx('ফ্রিতে চালান', 'Use free') : up ? lx(`${p.name} নিন`, `Get ${p.name}`) : lx(`${p.name}-এ যান`, `Switch to ${p.name}`))}
                                </Button>
                            )}
                        </div>
                    );
                })}
                {admin?.onAdd && (
                    <button type="button" onClick={admin.onAdd} style={{ order: plans.length }} className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line p-4 text-muted hover:border-brand-500 hover:text-brand-700">
                        <Plus className="h-6 w-6" />
                        <span className="font-medium">{lx('নতুন প্ল্যান', 'New plan')}</span>
                        <span className="text-xs">{lx('একটা প্ল্যানের মতো করে শুরু করুন', 'Start from an existing plan')}</span>
                    </button>
                )}
            </div>
            <p className="text-center text-xs text-muted">
                {lx(`${everyPlan ? `সব প্ল্যানে: ${everyPlan}। ` : ''}যেকোনো সময় প্ল্যান বদলান — কোনো হিসাব মোছে না।`, `${everyPlan ? `Every plan: ${everyPlan}. ` : ''}Change plan any time — no records are deleted.`)}
            </p>
        </div>
    );
}
