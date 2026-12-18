// My Pharmacies — registered via partner (Trial → Paid) with an onboarding checklist and ONE "পরের ধাপ" action.

import { Check, Store, PlayCircle, Phone, ArrowRight, PartyPopper, ClipboardList, Boxes, Users, ShoppingCart } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Button, Card, ChipTabs, EmptyState, PageHeader, StatusBadge } from '../../ui/kit';
import { fmtDate, fmtNum, cx } from '../../lib/format';
import { useTab } from '../admin/common';
import { ONBOARDING, ONBOARDING_HINT } from './util';

const KEYS = Object.keys(ONBOARDING);
const STEP_ICON = { catalog: ClipboardList, stock: Boxes, staff: Users, firstSale: ShoppingCart };

export default function MyPharmacies() {
    const { ptn_leads, bizUpdate, ptn_setLeadStatus, notify } = useStore();
    const [tab, setTab] = useTab('all');
    const mine = ptn_leads.filter((l) => l.kind === 'pharmacy' && ['trial', 'paid'].includes(l.status));
    const rows = mine.filter((l) => tab === 'all' || l.status === tab);
    const mark = (l, k, on) => bizUpdate('ptn_leads', l.id, (x) => ({ onboarding: { ...(x.onboarding || {}), [k]: on } }), on ? `${ONBOARDING[k]} ✓` : '');

    return (
        <div>
            <PageHeader title="আমার ফার্মেসি" en="My pharmacies" subtitle="আপনার মাধ্যমে যোগ দেওয়া ফার্মেসি — সেটআপে সাহায্য করলে টাকা দিয়ে চালু রাখার সম্ভাবনা বাড়ে" />
            {/* the same 4 setup steps as each card's checklist (util ONBOARDING) */}
            <HowItWorks
                id="partner-pharmacies"
                title="দোকান চালুর ধাপ"
                steps={KEYS.map((k) => ({ icon: STEP_ICON[k], t: ONBOARDING[k] }))}
                note="দোকান প্ল্যানের টাকা দিলে নিজে থেকেই “টাকা দিয়েছে” হয়, কমিশনও আসে"
            />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'all', label: 'সব', count: fmtNum(mine.length) },
                    { value: 'trial', label: 'ট্রায়ালে', count: fmtNum(mine.filter((l) => l.status === 'trial').length) },
                    { value: 'paid', label: 'টাকা দিয়েছে', count: fmtNum(mine.filter((l) => l.status === 'paid').length) },
                ]}
            />
            {rows.length === 0 && (
                <EmptyState icon={Store} title="এখনো কোনো ফার্মেসি নেই" text="কোনো লিডকে “ট্রায়ালে” নিলে সে এখানে আসবে — তারপর এখান থেকে সেটআপে সাহায্য করুন।" actionLabel="লিড দেখুন" to="/partner/leads" />
            )}
            <div className="grid gap-3 md:grid-cols-2">
                {rows.map((l) => {
                    const ob = l.onboarding || {};
                    const done = KEYS.filter((k) => ob[k]).length;
                    const next = KEYS.find((k) => !ob[k]);
                    return (
                        <Card key={l.id} className="p-4">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-semibold">{l.name}</div>
                                    <div className="text-xs text-muted">{l.owner} · {l.area}</div>
                                </div>
                                <StatusBadge status={l.status} label={l.status === 'paid' ? `টাকা দিয়েছে · ${fmtDate(l.paidAt)}` : 'ট্রায়ালে'} tone={l.status === 'paid' ? 'green' : 'amber'} />
                            </div>

                            <div className="mt-3 flex items-center justify-between text-xs text-muted">
                                <span>সেটআপ</span>
                                <span>{fmtNum(done)}/{fmtNum(KEYS.length)} শেষ</span>
                            </div>
                            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={KEYS.length} aria-valuenow={done} aria-label="সেটআপ কতটা শেষ">
                                <div className="h-full bg-brand-600" style={{ width: `${(done / KEYS.length) * 100}%` }} />
                            </div>

                            {/* checklist: read-only steps in order; the one action below ticks the next step */}
                            <ol className="mt-3 space-y-1">
                                {KEYS.map((k, i) => (
                                    <li key={k} className={cx('flex min-h-9 items-center gap-2.5 text-sm', ob[k] ? 'text-emerald-800' : k === next ? 'font-medium text-ink' : 'text-muted')}>
                                        <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs', ob[k] ? 'bg-emerald-600 text-white' : k === next ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-300' : 'bg-slate-100 text-slate-500')}>
                                            {ob[k] ? <Check className="h-3.5 w-3.5" /> : fmtNum(i + 1)}
                                        </span>
                                        <span className={cx('flex-1', ob[k] && 'line-through decoration-emerald-300')}>{ONBOARDING[k]}</span>
                                        {ob[k] && (
                                            <button type="button" onClick={() => mark(l, k, false)} className="min-h-11 rounded-lg px-2 text-xs text-muted hover:bg-slate-50 hover:text-ink" aria-label={`${ONBOARDING[k]} — আবার বাকি করুন`}>
                                                বাতিল
                                            </button>
                                        )}
                                    </li>
                                ))}
                            </ol>

                            {next ? (
                                <div className="mt-3 rounded-xl bg-brand-50/60 p-3">
                                    <div className="text-xs font-medium text-brand-800">পরের ধাপ: {ONBOARDING[next]}</div>
                                    <p className="mt-0.5 text-xs text-slate-600">{ONBOARDING_HINT[next]}</p>
                                    <Button className="mt-2 w-full" onClick={() => mark(l, next, true)}>
                                        <ArrowRight className="h-4 w-4" /> পরের ধাপ — হয়ে গেছে
                                    </Button>
                                </div>
                            ) : (
                                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                                    <PartyPopper className="h-4 w-4 shrink-0" /> সেটআপ পুরো শেষ — দোকান নিজেরাই চালাতে পারবে।
                                </div>
                            )}

                            <div className="mt-3 flex gap-2">
                                <a href={`tel:${l.phone}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line hover:bg-slate-50" aria-label={`${l.name}-এ কল করুন`}><Phone className="h-4 w-4" /></a>
                                <Button variant="outline" className="flex-1 whitespace-nowrap" onClick={() => notify('সেটআপ ভিডিও ও চেকলিস্ট WhatsApp-এ পাঠানো হয়েছে')}><PlayCircle className="h-4 w-4" /> সেটআপ ভিডিও</Button>
                            </div>
                            {l.status === 'trial' && <p className="mt-2 text-xs text-muted">দোকান প্ল্যানের টাকা দিলে নিজে থেকেই “টাকা দিয়েছে” হবে, কমিশনও আসবে — আপনাকে কিছু চাপতে হবে না।</p>}
                            {l.status === 'trial' && <Button variant="link" className="-ml-2" onClick={() => ptn_setLeadStatus(l.id, 'paid', { demoPay: true })}>ডেমো: দোকান bKash-এ প্রথম মাসের টাকা দিল</Button>}
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}
