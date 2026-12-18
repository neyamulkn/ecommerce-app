// "ফি ও প্ল্যান" — the ONE page where Admin sets every platform fee, plan price and refund rule (adm_fees, slices/fees.js).
// Grouped cards with plain labels, a live "উদাহরণ" panel (same rule the portals use: feeRule), save with a confirm that lists
// every change, and an audit row ("কে, কখন, কী বদলেছে"). Automation is read-only here: it runs by itself (ui/AutoRunner.jsx).

import { useMemo, useState } from 'react';
import { PartyPopper, Save, Undo2, Bot, History, Calculator } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, Field, Input, PageHeader, SectionTitle, SubTabs, confirmAsk } from '../../ui/kit';
import { cx, fmtDate as shortDate, fmtTime as timeOf, fmtNum } from '../../lib/format';
import { FEE_FIELDS, bnD, diffFees, feeRule, feesOf, getPath, launchActive, quotaOf, setPath, tk } from '../../mock/slices/fees';
import { OUR } from '../../mock/slices/pharmacyCare';
import { findAutomation, runAutomation } from '../../ui/AutoRunner';
import { Note, Toggle, useTab } from './common';


export default function FeesPlans() {
    const [tab, setTab] = useTab('settings');
    const st = useStore();
    return (
        <div className="pb-24">
            <PageHeader title="ফি ও নিয়ম" en="Fees & rules" subtitle="সব প্ল্যাটফর্ম ফি এক জায়গায় — এখানে বদলালে সব পোর্টালে নতুন বুকিং থেকে বদলায়" />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'settings', label: 'ফি' },
                    { value: 'auto', label: 'অটোমেশন', count: (st.adm_autoLog || []).length ? fmtNum(st.adm_autoLog.length) : undefined },
                    { value: 'log', label: 'কী কী বদলেছে', count: (st.adm_feeLog || []).length ? fmtNum(st.adm_feeLog.length) : undefined },
                ]}
            />
            {tab === 'settings' && <Settings />}
            {tab === 'auto' && <Automation />}
            {tab === 'log' && <ChangeLog />}
        </div>
    );
}

/* ---------------------------------------------------------------- settings */

function NumField({ x, draft, set }) {
    const v = getPath(draft, x.path);
    return (
        <Field label={x.label} hint={x.hint}>
            <div className="flex items-center gap-2">
                <Input
                    inputMode={x.text ? 'text' : 'decimal'}
                    value={String(v ?? '')}
                    onChange={(e) => set(x.path, x.text ? e.target.value : Math.max(0, Number(e.target.value.replace(/[^\d.]/g, '')) || 0))}
                    aria-label={x.label}
                />
                {x.unit && <span className="shrink-0 text-sm text-muted">{x.unit}</span>}
            </div>
        </Field>
    );
}

function Settings() {
    const st = useStore();
    const saved = feesOf(st);
    const [draft, setDraft] = useState(saved);
    const changes = useMemo(() => diffFees(saved, draft), [saved, draft]);
    const set = (path, v) => setDraft((d) => setPath(d, path, path === 'commissionPct' ? Math.min(100, v) : v));
    const fields = (g) => FEE_FIELDS.filter((x) => x.group === g);
    const launch = launchActive(draft);
    const [sub, setSub] = useState('fees'); // short sub-tabs instead of one long page
    const [showEx, setShowEx] = useState(false); // phone: examples folded

    const save = async () => {
        const ok = await confirmAsk({
            title: `${bnD(changes.length)}টি বদল সেভ করবেন?`,
            body: (
                <div className="space-y-2">
                    <ul className="space-y-0.5">
                        {changes.map((c) => (
                            <li key={c.label}>
                                • {c.label}: <s>{c.from}</s> → <b>{c.to}</b>
                            </li>
                        ))}
                    </ul>
                    <p className="text-xs">নতুন বুকিং থেকে সব পোর্টালে কার্যকর — আগের বুকিং আগের হিসাবেই।</p>
                </div>
            ),
            confirmText: 'হ্যাঁ, সেভ করুন',
        });
        if (ok) st.fee_save(draft);
    };

    return (
        <>
        <SubTabs
            aria-label="ফি সেটিংয়ের ভাগ"
            value={sub}
            onChange={setSub}
            items={[
                { value: 'fees', label: 'বুকিং ফি ও অফার' },
                { value: 'rules', label: 'ফেরত ও বাতিলের নিয়ম' },
            ]}
        />
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
            <div className="space-y-4">
                {sub === 'fees' && (
                <>
                {/* Launch offer */}
                <Card data-tour="adm-fee-launch" className={cx('p-4', launch && 'bg-emerald-50 ring-2 ring-emerald-400')}>
                    <div className="flex items-start gap-3">
                        <PartyPopper className={cx('mt-1 h-6 w-6 shrink-0', launch ? 'text-emerald-700' : 'text-slate-400')} />
                        <div className="min-w-0 flex-1">
                            <div className="text-lg font-semibold">লঞ্চ অফার — সব প্ল্যাটফর্ম ফি মাফ</div>
                            <p className="text-sm text-muted">চালু থাকলে শেষ তারিখ পর্যন্ত কমিশন ও বুকিং ফি সব ৳০ — সবাই “লঞ্চ অফার” লেখা দেখবে। তারিখ পার হলে নিজে থেকে বন্ধ।</p>
                        </div>
                        <Toggle on={!!draft.launch.on} onChange={(v) => set('launch.on', v)} label="লঞ্চ অফার" />
                    </div>
                    {draft.launch.on && (
                        <Field label="শেষ তারিখ" className="mt-3 max-w-xs">
                            <Input type="date" value={draft.launch.until || ''} onChange={(e) => set('launch.until', e.target.value)} />
                        </Field>
                    )}
                    {draft.launch.on && !launch && <p className="mt-2 text-xs text-amber-800">তারিখ পার হয়ে গেছে — অফার এখন চলছে না।</p>}
                </Card>

                {/* Who pays */}
                <Card className="p-4">
                    <SectionTitle>বুকিংয়ে কে কত দেয়</SectionTitle>
                    <ul className="mb-3 space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                        <li>• প্রতি বুকিংয়ে প্ল্যাটফর্ম ফি <b>একবারই</b> — দুই পক্ষ থেকে কখনো না।</li>
                        <li>• ডাক্তার <b>Free</b> → শুধু ডাক্তার দেন (তাঁর পাওনা থেকে কমিশন); রোগী ঠিক ডাক্তারের ফি দেন।</li>
                        <li>• ডাক্তার <b>প্রো</b>, বুককারী Free → বুককারী ছোট ফি দেন।</li>
                        <li>• দুজনেই প্ল্যানে → কেউ কিছু দেন না। গেটওয়ে চার্জ প্ল্যাটফর্মের।</li>
                    </ul>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {fields('who').map((x) => (
                            <NumField key={x.path} x={x} draft={draft} set={set} />
                        ))}
                    </div>
                </Card>

                {/* Plan prices + plan SMS moved to ONE place: প্ল্যান ও মেনু → each plan's ✏️ এডিট (any number of plans) */}
                <Card className="p-4">
                    <SectionTitle>প্ল্যানের দাম আর মাসের SMS</SectionTitle>
                    <p className="text-sm text-muted">এখন এক জায়গায়: বিলিং → প্ল্যান ও অ্যাড-অন → পোর্টাল বাছুন → কার্ডে চাপুন। সেখানে প্ল্যান যোগ / বাদ, ক্রম, দাম (মাস / বছর), SMS আর কার্ডের লেখা — সব। প্রতিটা বদল “কী কী বদলেছে”-তে থাকে।</p>
                    <a href="#/admin/billing?tab=plans" className="mt-2 inline-flex h-10 items-center rounded-xl bg-brand-50 px-3 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
                        প্ল্যান ও অ্যাড-অন খুলুন →
                    </a>
                </Card>

                </>
                )}
                {sub === 'rules' && (
                <>
                {/* Refund rules */}
                <Card className="p-4">
                    <SectionTitle>ফেরত ও নিয়ম</SectionTitle>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {fields('refund').map((x) => (
                            <NumField key={x.path} x={x} draft={draft} set={set} />
                        ))}
                    </div>
                    <p className="mt-2 text-xs text-muted">ডাক্তার যোগ না দিলে বা কেউ না এলে পুরো টাকা নিজে থেকে ফেরত — ফি-সহ।</p>
                </Card>

                {/* Booking cancel / time change — Admin = defaults + limits; each doctor picks inside them (সময় ও ফি). */}
                <Card data-tour="adm-fee-change" className="p-4">
                    <SectionTitle>বুকিং বাতিল ও সময় বদল</SectionTitle>
                    <ul className="mb-3 space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                        <li>• নতুন ডাক্তার শুরুতে আপনার “সাধারণ নিয়ম” পান; চাইলে নিজের নিয়ম বাছেন — কিন্তু আপনার <b>সীমার</b> বেশি কড়া করতে পারেন না।</li>
                        <li>• ফ্রি সময়ের মধ্যে বাতিল = পুরো টাকা ফেরত; পরে বাতিল = ডাক্তারের নিয়মে কাটা; সময় বদলে কোনো টাকা লাগে না।</li>
                        <li>• শুরুর সময় পার হলে আর বদল/বাতিল নয় — তখন “কেউ এলেন না” নিয়ম চলে।</li>
                    </ul>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {fields('change').map((x) => (
                            <NumField key={x.path} x={x} draft={draft} set={set} />
                        ))}
                    </div>
                    {(Number(draft.change.freeHours) > Number(draft.change.maxFreeHours) || Number(draft.change.lateCutPct) > Number(draft.change.maxLateCutPct)) && (
                        <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">সাধারণ নিয়ম সীমার বেশি — সীমাটাই কার্যকর হবে।</p>
                    )}
                </Card>
                </>
                )}
            </div>
            <button type="button" onClick={() => setShowEx((v) => !v)} className="min-h-11 text-sm font-medium text-brand-700 lg:hidden">
                {showEx ? 'উদাহরণ লুকান' : 'উদাহরণ দেখুন — কে কত দেবে'}
            </button>

            <div className={cx('lg:sticky lg:top-4 lg:self-start', !showEx && 'hidden lg:block')}>
                <Examples f={draft} />
            </div>

            {changes.length > 0 && (
                <div data-sticky-bar="" className="fixed inset-x-0 bottom-16 z-30 border-t border-line bg-white/95 p-3 backdrop-blur lg:left-auto lg:right-4 lg:bottom-4 lg:rounded-2xl lg:border lg:shadow-lg">
                    <div className="mx-auto flex max-w-3xl items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm">
                            <b>{bnD(changes.length)}টি বদল</b> <span className="text-muted">— {changes.map((c) => c.label).join(', ')}</span>
                        </span>
                        <Button variant="outline" onClick={() => setDraft(saved)}>
                            <Undo2 className="h-4 w-4" /> বাতিল
                        </Button>
                        <Button data-tour="adm-fee-save" onClick={save}>
                            <Save className="h-4 w-4" /> সেভ করুন
                        </Button>
                    </div>
                </div>
            )}
        </div>
        </>
    );
}

/** Live "উদাহরণ" — same rule as every booking screen. */
const CASES = [
    { who: 'Free রোগী → Free ডাক্তার', payer: 'রোগী', bookerType: 'patient', doctorPaid: false, bookerPaid: false },
    { who: 'Free রোগী → প্রো ডাক্তার', payer: 'রোগী', bookerType: 'patient', doctorPaid: true, bookerPaid: false },
    { who: 'Plus রোগী → প্রো ডাক্তার', payer: 'রোগী', bookerType: 'patient', doctorPaid: true, bookerPaid: true },
    { who: 'Starter ফার্মেসি → প্রো ডাক্তার (ফ্রি বুকিং আছে)', payer: 'ফার্মেসি', bookerType: 'pharmacy', doctorPaid: true, bookerPaid: false, quotaLeft: 1 },
    { who: 'Starter ফার্মেসি → প্রো ডাক্তার (ফ্রি শেষ)', payer: 'ফার্মেসি', bookerType: 'pharmacy', doctorPaid: true, bookerPaid: false, quotaLeft: 0 },
    { who: 'Free প্রোভাইডার → প্রো ডাক্তার', payer: 'প্রোভাইডার', bookerType: 'referrer', doctorPaid: true, bookerPaid: false },
    { who: 'প্রোভাইডার প্লাস → প্রো ডাক্তার', payer: 'প্রোভাইডার', bookerType: 'referrer', doctorPaid: true, bookerPaid: true },
];

function Examples({ f }) {
    const [fee, setFee] = useState('800');
    const amt = Number(fee) || 0;
    return (
        <Card data-tour="adm-fee-example" className="p-4">
            <SectionTitle>
                <span className="flex items-center gap-1.5">
                    <Calculator className="h-4 w-4 text-brand-700" /> উদাহরণ
                </span>
            </SectionTitle>
            <Field label="ডাক্তারের ফি">
                <div className="flex items-center gap-2">
                    <span className="text-muted">৳</span>
                    <Input inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value.replace(/\D/g, ''))} aria-label="ডাক্তারের ফি" />
                </div>
            </Field>
            <div className="mt-3 divide-y divide-line text-sm">
                {CASES.map((c) => {
                    const r = feeRule(f, { fee: amt, ...c });
                    return (
                        <div key={c.who} className="py-2">
                            <div className="flex items-center justify-between gap-2 font-medium">
                                {c.who}
                                {r.reason === 'launch' && <Badge tone="green">লঞ্চ অফার</Badge>}
                            </div>
                            <div className="text-[13px] text-slate-700">
                                {c.payer} দেন <b>{tk(amt + r.bookerFee)}</b>, ডাক্তার পান <b>{tk(amt - r.commission)}</b>, প্ল্যাটফর্ম <b className={r.bookerFee + r.commission ? 'text-amber-700' : 'text-emerald-700'}>{tk(r.bookerFee + r.commission)}</b>
                            </div>
                        </div>
                    );
                })}
            </div>
            <p className="mt-2 text-[11px] text-muted">সংখ্যা বদলালে সাথে সাথে হিসাব বদলায় (সেভ না করেও)। গেটওয়ে চার্জ প্ল্যাটফর্ম বহন করে — কাউকে দেখানো হয় না।</p>
        </Card>
    );
}

/* ---------------------------------------------------------------- automation */

const AUTO = [
    { kind: 'cancel', title: 'কেউ যোগ না দিলে অটো-বাতিল + পুরো টাকা ফেরত', text: (s) => `বুকিংয়ের সময়ের ${bnD(feesOf(s).refund.autoCancelMin)} মিনিট পরেও কনসাল্ট শুরু না হলে` },
    { kind: 'credit', title: 'ক্রেডিটের মেয়াদ শেষের আগে মনে করানো', text: () => 'মেয়াদ শেষের ৭ দিন আগে রোগীকে একবার SMS' },
    { kind: 'quota', title: 'ফার্মেসির ফ্রি বুকিং প্রতি মাসে আবার পূর্ণ', text: (s) => `Starter-এ মাসে ${bnD(feesOf(s).pharmacyFreeQuota)}টি — মাস বদলালেই নিজে থেকে` },
    { kind: 'overdue', title: 'দেরি হলে পার্টনার “আগে টাকা”-তে', text: () => 'বাকি সময়মতো শোধ না হলে নতুন বুকিং আগে টাকায় + ভদ্র SMS (সপ্তাহে একবার)' },
    { kind: 'noshow', title: 'ডাক্তার বারবার না এলে Admin-কে সতর্কতা', text: (s) => `৩০ দিনে ${bnD(feesOf(s).refund.noShowWarn)} বার বা বেশি হলে` },
];

function Automation() {
    const st = useStore();
    const found = findAutomation(st);
    const pending = { cancel: found.cancel.length, credit: found.credits.length, overdue: found.partners.length, noshow: found.doctors.length, quota: 0 };
    const q = quotaOf(st, OUR);
    const log = st.adm_autoLog || [];
    return (
        <div className="space-y-4">
            <Note tone="green">
                <span className="flex items-center gap-1.5">
                    <Bot className="h-4 w-4 shrink-0" /> এগুলো নিজে থেকে চলে — কাউকে কিছু চাপতে হয় না। ব্যবহারকারী শুধু এক লাইনে জানতে পারেন কী হলো।
                </span>
            </Note>
            <div className="grid gap-2 md:grid-cols-2">
                {AUTO.map((a) => (
                    <Card key={a.kind} className="p-3.5">
                        <div className="flex items-start justify-between gap-2">
                            <div className="font-medium">{a.title}</div>
                            <Badge tone="green">চালু</Badge>
                        </div>
                        <div className="text-xs text-muted">{a.text(st)}</div>
                        {a.kind === 'quota' && (
                            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                                <span>Shifa Pharmacy: এই মাসে ফ্রি বাকি {bnD(q.left)}/{bnD(q.limit)}</span>
                                <button type="button" className="min-h-9 text-brand-700 underline" onClick={st.fee_resetQuota}>
                                    ডেমো: নতুন মাস
                                </button>
                            </div>
                        )}
                        {pending[a.kind] > 0 && <div className="mt-1 text-xs text-amber-800">এখন {bnD(pending[a.kind])}টি অপেক্ষায় — পরের মিনিটে নিজে থেকে হবে</div>}
                    </Card>
                ))}
            </div>
            <div className="flex justify-end">
                <Button variant="outline" onClick={() => st.notify(runAutomation(st) ? 'অটোমেশন চালানো হলো' : 'এখন করার মতো কিছু নেই', 'info')}>
                    ডেমো: এখনই একবার চালান
                </Button>
            </div>
            <Card className="p-4">
                <SectionTitle>অটোমেশন যা করেছে</SectionTitle>
                <div className="divide-y divide-line text-sm">
                    {log.map((r) => (
                        <div key={r.id} className="py-2">
                            <div>{r.text}</div>
                            <div className="text-xs text-muted">
                                {shortDate(r.at)} {timeOf(r.at)}
                            </div>
                        </div>
                    ))}
                    {!log.length && <p className="py-3 text-center text-muted">এখনো কিছু করতে হয়নি</p>}
                </div>
            </Card>
        </div>
    );
}

/* ---------------------------------------------------------------- change log */

function ChangeLog() {
    const { adm_feeLog = [] } = useStore();
    return (
        <Card className="p-4">
            <SectionTitle>
                <span className="flex items-center gap-1.5">
                    <History className="h-4 w-4" /> কে, কখন, কী বদলেছে
                </span>
            </SectionTitle>
            <div className="divide-y divide-line text-sm">
                {adm_feeLog.map((r) => (
                    <div key={r.id} className="py-2.5">
                        <div className="flex flex-wrap justify-between gap-2">
                            <b>{r.actor}</b>
                            <span className="text-xs text-muted">
                                {shortDate(r.at)} {timeOf(r.at)}
                            </span>
                        </div>
                        <ul className="mt-1 space-y-0.5">
                            {r.changes.map((c, i) => (
                                <li key={i} className="text-[13px]">
                                    {c.label}: <span className="text-muted line-through">{c.from}</span> → <b>{c.to}</b>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
                {!adm_feeLog.length && <p className="py-3 text-center text-muted">এখনো কিছু বদলানো হয়নি</p>}
            </div>
        </Card>
    );
}
