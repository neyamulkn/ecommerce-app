// Subscriptions & Billing — plans (editable), add-ons, subscriptions, invoices, coupons, SaaS credit.

import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Send, Check, Gift } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, DetailDrawer, Field, FormPopover, Input, LinkButton, PageHeader, SectionTitle, Stat } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtNum, digits } from '../../lib/format';
import { DataTable, FormSheet, StatusBadge, Toggle, useTab, Note } from './common';
import { ORG_STATUS, PLAN_PRICE, mrr } from './selectors';
import { OUR_PH, walletOf } from '../../lib/smsWallet';

const INV = { paid: { label: 'পেইড', tone: 'green' }, due: { label: 'বাকি', tone: 'amber' }, overdue: { label: 'দেরি হয়েছে', tone: 'red' } };
const n = (v) => fmtNum(v);
const PortalPlans = lazy(() => import('./PortalPlans'));
const UsageCost = lazy(() => import('./UsageCost'));

export default function Billing() {
    const [tab, setTab] = useTab('plans');
    return (
        <div>
            <PageHeader title="বিলিং" en="Subscriptions & billing" subtitle="টাকা নেওয়া হয় bKash / Nagad / কার্ডে — কোনো ওয়ালেট নেই" />
            <ChipTabs
                max={6}
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'plans', label: 'প্ল্যান ও অ্যাড-অন' },
                    { value: 'usage', label: 'ব্যবহার ও খরচ' },
                    { value: 'subscriptions', label: 'সাবস্ক্রিপশন' },
                    { value: 'invoices', label: 'ইনভয়েস' },
                    { value: 'sms', label: 'SMS ক্রেডিট' },
                    { value: 'coupons', label: 'কুপন · ক্রেডিট' },
                ]}
            />
            {tab === 'sms' && <SmsUsage />}
            {tab === 'plans' && <Plans />}
            {tab === 'usage' && (
                <Suspense fallback={null}>
                    <UsageCost />
                </Suspense>
            )}
            {tab === 'subscriptions' && <Subscriptions />}
            {tab === 'invoices' && <Invoices />}
            {tab === 'coupons' && <Coupons />}
        </div>
    );
}

const GW_COST = { gw1: 0.28, gw2: 0.22 }; // our cost per SMS (demo); pharmacies pay ৳0.35
const KIND_BN = {
    due: 'বাকির রিমাইন্ডার', refill: 'রিফিল', receipt: 'রসিদ', otp: 'OTP', owner_summary: 'মালিকের সারাংশ', redirect: 'অন্য দোকানের ঠিকানা',
    chamber_late: 'চেম্বার — ডাক্তার দেরিতে', care_leave: 'চেম্বার — ডাক্তার বসবেন না', chamber_settle: 'ডাক্তারকে দিনের হিসাব', doctor_invite: 'ডাক্তারকে আমন্ত্রণ',
    care_reminder: 'বুকিংয়ের রিমাইন্ডার (অনলাইন কল)', followup: 'ফলো-আপ — কেমন আছেন?', packet: 'মাসিক প্যাকেট', other: 'অন্যান্য',
};

/**
 * SMS credit balance + gateway usage per pharmacy. Live SMS (sales_smsLog) are charged to whoever caused them: a
 * pharmacy chamber / the shop's own messages → Shifa; the doctor's OWN chamber (no shop) → shown apart — whose balance
 * pays for those is still the owner's decision (SMS quota), so they are not taken from a pharmacy's credit.
 */
function SmsUsage() {
    const { adm_smsUsage = [], adm_gateways, adm_addons, sales_smsLog = [], appointments = [], doctors = [], adm_topupSms, bizUpdate, notify } = useStore();
    const [qty, setQty] = useState(1000);
    const [detail, setDetail] = useState(null);
    const rate = adm_addons.find((a) => a.id === 'sms')?.price || 0.35;
    const ownChamberDoc = (x) => {
        const a = appointments.find((ap) => ap.id === x.ref);
        const d = a && doctors.find((dd) => dd.id === a.doctorId);
        const ch = d?.chambers?.find((c) => c.id === a.chamberId);
        return ch && !ch.pharmacyId ? d : null;
    };
    const docSms = sales_smsLog.filter(ownChamberDoc);
    const shopSms = sales_smsLog.filter((x) => !ownChamberDoc(x));
    const liveKinds = shopSms.reduce((m, x) => ({ ...m, [x.kind || 'other']: (m[x.kind || 'other'] || 0) + 1 }), {});
    // Shifa = the live wallet (plan SMS this month + bought left); other rows are seed numbers
    const st = useStore();
    const shifaW = walletOf(st, OUR_PH);
    const rows = adm_smsUsage.map((r) =>
        r.id === 'ph1'
            ? { ...r, used: r.used + shopSms.length, balance: shifaW.boughtLeft, plan: shifaW, live: shopSms.length, byKind: Object.entries(liveKinds).reduce((m, [k, v]) => ({ ...m, [k]: (m[k] || 0) + v }), { ...r.byKind }) }
            : r,
    );
    const docWallets = [...new Set(docSms.map((x) => ownChamberDoc(x)?.id).filter(Boolean))].map((id) => ({ d: doctors.find((x) => x.id === id), w: walletOf(st, `doc:${id}`) }));
    const gws = adm_gateways.filter((g) => g.kind === 'SMS');
    const used = rows.reduce((a, r) => a + r.used, 0);
    const failed = rows.reduce((a, r) => a + r.failed, 0);
    const low = rows.filter((r) => r.balance <= r.lowAt);

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="এই মাসে পাঠানো" value={n(used)} />
                <Stat label="যায়নি" value={`${digits(((failed / Math.max(1, used)) * 100).toFixed(1))}%`} tone={failed / used > 0.02 ? 'amber' : 'green'} hint={`${n(failed)} SMS`} />
                <Stat label="SMS থেকে আয়" value={taka(used * rate)} tone="green" hint={`৳${digits(rate)}/SMS`} />
                <Stat label="ব্যালান্স কম" value={n(low.length)} tone={low.length ? 'red' : 'default'} hint="টপ-আপ দরকার" />
            </div>

            <div className="grid gap-3 md:grid-cols-2">
                {gws.map((g) => {
                    const mine = rows.filter((r) => r.gateway === g.id);
                    const sent = mine.reduce((a, r) => a + r.used, 0);
                    const fail = mine.reduce((a, r) => a + r.failed, 0);
                    return (
                        <Card key={g.id} className="p-4">
                            <div className="flex items-center justify-between">
                                <div className="font-semibold">{g.name}</div>
                                {g.on ? <Badge tone="green">চালু</Badge> : <Badge>বন্ধ</Badge>}
                            </div>
                            <div className="text-xs text-muted">{g.detail}</div>
                            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                                <div className="rounded-xl bg-slate-50 p-2"><div className="text-muted">পাঠানো</div><div className="font-semibold tabular-nums">{n(sent)}</div></div>
                                <div className="rounded-xl bg-slate-50 p-2"><div className="text-muted">পৌঁছেছে</div><div className="font-semibold tabular-nums">{digits((100 - (fail / Math.max(1, sent)) * 100).toFixed(1))}%</div></div>
                                <div className="rounded-xl bg-slate-50 p-2"><div className="text-muted">খরচ</div><div className="font-semibold tabular-nums">{taka(sent * (GW_COST[g.id] || 0.25))}</div></div>
                            </div>
                            <div className="mt-2 text-xs text-muted">{n(mine.length)}টি ফার্মেসি এই গেটওয়েতে</div>
                        </Card>
                    );
                })}
            </div>

            {docSms.length > 0 && (
                <Note>
                    ডাক্তারের নিজের চেম্বারের SMS: <b>{n(docSms.length)}টা</b> ({[...new Set(docSms.map((x) => KIND_BN[x.kind] || x.kind))].join(', ')}) — ডাক্তারের নিজের প্ল্যান / কেনা SMS থেকে কাটা হয়, কোনো ফার্মেসির ব্যালান্স থেকে নয়।
                    {docWallets.map(({ d, w }) => (
                        <span key={d?.id} className="mt-1 block">
                            {d?.name}: প্ল্যানে {n(w.planUsed)}/{n(w.included)} · কেনা বাকি {n(w.boughtLeft)}
                            {w.empty && <b className="text-rose-700"> · SMS শেষ</b>}
                        </span>
                    ))}
                </Note>
            )}

            {low.length > 0 && (
                <Note tone="amber">
                    {low.map((r) => r.org).join(', ')} — ব্যালান্স কম। শেষ হলে OTP ছাড়া অন্য SMS বন্ধ থাকবে (OTP সবসময় যায়, প্ল্যাটফর্মের খরচে)।
                    <Button variant="link" className="ml-1" onClick={() => notify(`${n(low.length)}টি ফার্মেসিকে ব্যালান্স কমের নোটিফিকেশন + bKash টপ-আপ লিংক পাঠানো হয়েছে`)}>সবাইকে জানান</Button>
                </Note>
            )}

            <DataTable
                rows={rows}
                onRow={setDetail}
                columns={[
                    { key: 'org', label: 'ফার্মেসি', render: (r) => <div><div className="font-medium">{r.org}</div><div className="text-xs text-muted">{r.masking ? `নিজের নামে: ${r.sender}` : 'সাধারণ নম্বর থেকে'}{r.plan ? ` · প্ল্যানে এ মাসে ${n(r.plan.planUsed)}/${n(r.plan.included)}` : ''}</div></div> },
                    { key: 'balance', label: 'ব্যালান্স', render: (r) => <Badge tone={r.balance === 0 ? 'red' : r.balance <= r.lowAt ? 'amber' : 'green'}>{n(r.balance)} SMS</Badge> },
                    { key: 'used', label: 'এই মাসে', render: (r) => <span className="tabular-nums">{n(r.used)} <span className="text-xs text-muted">({n(r.failed)} যায়নি)</span></span> },
                    {
                        key: 'gateway', label: 'গেটওয়ে', render: (r) => (
                            <select
                                aria-label="গেটওয়ে"
                                className="h-11 rounded-xl border border-line bg-white px-2 text-sm"
                                value={r.gateway}
                                onClick={(e) => e.stopPropagation()}
                                onKeyDown={(e) => e.stopPropagation()}
                                onChange={(e) => bizUpdate('adm_smsUsage', r.id, { gateway: e.target.value }, { msg: 'গেটওয়ে বদলানো হয়েছে — পরের SMS থেকে কার্যকর', audit: `SMS gateway → ${e.target.value}`, target: r.org })}
                            >
                                {gws.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                            </select>
                        ),
                    },
                    {
                        key: 'a', label: 'কাজ', render: (r) => (
                            // portal clicks bubble through React — keep them off the row's onClick
                            <span onClick={(e) => e.stopPropagation()}>
                                <FormPopover
                                    title={`SMS টপ-আপ — ${r.org}`}
                                    placement="bottom-end"
                                    onOpenChange={(o) => o && setQty(1000)}
                                    saveText={`${n(qty)} SMS · ${taka(Math.round(qty * rate))}`}
                                    onSave={() => adm_topupSms(r.id, qty, rate)}
                                    trigger={({ ref, props }) => (
                                        <Button ref={ref} {...props} variant="outline"><Plus className="h-4 w-4" /> টপ-আপ</Button>
                                    )}
                                >
                                    <div className="flex flex-wrap gap-2">
                                        {[500, 1000, 5000, 10000].map((q) => (
                                            <Button key={q} variant={qty === q ? 'primary' : 'outline'} onClick={() => setQty(q)}>{n(q)}</Button>
                                        ))}
                                    </div>
                                    <p className="mt-3 text-xs text-muted">অ্যাডমিন থেকে হাতে টপ-আপ (ফার্মেসি নিজে bKash দিয়েও কিনতে পারে)। ইনভয়েস “পেইড” হিসেবে তৈরি হবে।</p>
                                </FormPopover>
                            </span>
                        ),
                    },
                ]}
            />

            <DetailDrawer
                open={!!detail}
                onClose={() => setDetail(null)}
                title={detail ? `${detail.org} — SMS ধরন` : ''}
                subtitle={detail ? (detail.masking ? `নিজের নামে: ${detail.sender}` : 'সাধারণ নম্বর থেকে') : ''}
                badges={detail ? [{ tone: detail.balance === 0 ? 'red' : detail.balance <= detail.lowAt ? 'amber' : 'green', label: `${n(detail.balance)} SMS বাকি` }] : null}
            >
                {detail && (
                    <div className="space-y-2">
                        {Object.entries(detail.byKind).map(([k, v]) => (
                            <div key={k}>
                                <div className="flex justify-between text-sm"><span>{KIND_BN[k] || k}</span><span className="tabular-nums text-muted">{n(v)}</span></div>
                                <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600" style={{ width: `${(v / Math.max(1, ...Object.values(detail.byKind))) * 100}%` }} /></div>
                            </div>
                        ))}
                        <p className="pt-2 text-xs text-muted">মোট কেনা {n(detail.purchased)} · ব্যবহার {n(detail.used)} · কম-ব্যালান্সের সীমা {n(detail.lowAt)}</p>
                    </div>
                )}
            </DetailDrawer>
        </div>
    );
}

function Plans() {
    const s = useStore();
    const { adm_addons, bizUpdate } = s;
    const [editAddon, setEditAddon] = useState(null);
    return (
        <>
            {/* every portal's plans, edited on the cards (PortalPlans.jsx — lib/planList.js) */}
            <Suspense fallback={null}>
                <PortalPlans />
            </Suspense>

            <SectionTitle><span className="mt-5 block">অ্যাড-অন</span></SectionTitle>
            <DataTable
                rows={adm_addons}
                columns={[
                    { key: 'name', label: 'অ্যাড-অন', render: (a) => <span className="font-medium">{a.name}</span> },
                    { key: 'price', label: 'দাম', render: (a) => `${taka(a.price)} / ${a.per}` },
                    { key: 'active', label: 'ব্যবহার করছে', render: (a) => `${n(a.active)}টি প্রতিষ্ঠান` },
                    {
                        key: 'on', label: 'বিক্রি চালু', render: (a) => (
                            <span className="flex items-center justify-end gap-1 md:justify-start">
                                <Toggle on={a.on} onChange={(v) => bizUpdate('adm_addons', a.id, { on: v }, { msg: v ? 'অ্যাড-অন বিক্রি চালু' : 'নতুন বিক্রি বন্ধ (যারা নিয়েছে তাদের চলবে)', audit: `Add-on ${v ? 'enabled' : 'disabled'}`, target: a.name })} label={a.name} />
                                <Button size="icon" variant="ghost" onClick={() => setEditAddon(a)} aria-label={`${a.name} বদলান`}><Pencil className="h-4 w-4" /></Button>
                            </span>
                        ),
                    },
                ]}
            />

            <FormSheet
                open={!!editAddon}
                onClose={() => setEditAddon(null)}
                title={`অ্যাড-অন — ${editAddon?.name || ''}`}
                initial={editAddon || {}}
                fields={[{ key: 'price', label: 'দাম (৳)', type: 'number', required: true }, { key: 'per', label: 'প্রতি', required: true }]}
                onSave={(v) => { bizUpdate('adm_addons', editAddon.id, v, { msg: 'অ্যাড-অন আপডেট', audit: 'Add-on edited', target: editAddon.name }); setEditAddon(null); }}
            />
        </>
    );
}

function Subscriptions() {
    const s = useStore();
    const { adm_pharmacies } = s;
    return (
        <>
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="মাসিক আয় (MRR)" value={taka(mrr(s))} tone="green" />
                <Stat label="ট্রায়ালে" value={n(adm_pharmacies.filter((p) => p.status === 'trial').length)} tone="brand" />
                <Stat label="মেয়াদ শেষ" value={n(adm_pharmacies.filter((p) => p.status === 'expired').length)} tone="red" />
                <Stat label="ট্রায়াল → টাকা দিয়েছে (৯০ দিন)" value="৬২%" hint="ডেমো সংখ্যা" />
            </div>
            <DataTable
                rows={adm_pharmacies}
                columns={[
                    { key: 'name', label: 'ফার্মেসি', render: (p) => <span className="font-medium">{p.name}</span> },
                    { key: 'plan', label: 'প্ল্যান', render: (p) => <Badge tone="brand">{p.plan.toUpperCase()}</Badge> },
                    { key: 'amount', label: 'মাসিক', render: (p) => taka(PLAN_PRICE(s, p.plan)) },
                    { key: 'renewal', label: 'রিনিউ', render: (p) => shortDate(p.renewal) },
                    { key: 'status', label: 'অবস্থা', render: (p) => <StatusBadge map={ORG_STATUS} value={p.status} /> },
                ]}
            />
        </>
    );
}

// how the money came + what proof to write (marking paid can also approve a partner's commission)
const PAY_METHODS = [
    { k: 'bKash', bn: 'bKash', ref: 'bKash TrxID', ph: 'যেমন: 9KJ7X2PQ1A', min: 6 },
    { k: 'Nagad', bn: 'Nagad', ref: 'Nagad TrxID', ph: 'যেমন: 71A9KQ2M', min: 6 },
    { k: 'Bank', bn: 'ব্যাংক', ref: 'ব্যাংকের রেফারেন্স', ph: 'জমার স্লিপ / ট্রান্সফার নম্বর', min: 4 },
    { k: 'Cash', bn: 'ক্যাশ', ref: 'রসিদ নম্বর বা নোট', ph: 'যেমন: রসিদ ১২৩ — রফিক ভাই নিয়েছেন', min: 3 },
];
const methodBn = (k) => PAY_METHODS.find((m) => m.k === k)?.bn || k;

function Invoices() {
    const { adm_invoices, adm_markInvoicePaid, notify } = useStore();
    const [method, setMethod] = useState('bKash');
    const [ref, setRef] = useState('');
    const pm = PAY_METHODS.find((m) => m.k === method);
    return (
        <DataTable
            rows={adm_invoices}
            columns={[
                { key: 'id', label: 'ইনভয়েস', render: (i) => <div><div className="font-mono text-xs">{i.id}</div><div className="font-medium">{i.org}</div></div> },
                { key: 'item', label: 'ডিটেইলস', hideMobile: true },
                { key: 'amount', label: 'টাকা', render: (i) => taka(i.amount), className: 'tabular-nums' },
                { key: 'date', label: 'তারিখ', render: (i) => shortDate(i.date) },
                {
                    key: 'status', label: 'অবস্থা', render: (i) => (
                        <span className="flex flex-wrap items-center justify-end gap-1 md:justify-start">
                            <StatusBadge map={INV} value={i.status} />
                            {i.status === 'paid' && i.method && i.method !== '—' && (
                                <span className="text-xs text-muted">
                                    {methodBn(i.method)}
                                    {i.ref && <> · <span className="font-mono">{i.ref}</span></>}
                                </span>
                            )}
                            {i.status !== 'paid' && (
                                <>
                                    <Button size="icon" variant="ghost" aria-label="রিমাইন্ডার পাঠান" title="রিমাইন্ডার পাঠান" onClick={() => notify(`${i.org}-কে bKash পেমেন্ট লিংকসহ রিমাইন্ডার SMS গেছে`)}><Send className="h-4 w-4" /></Button>
                                    {/* paid only with proof — the ref is what both sides can check later */}
                                    <FormPopover
                                        title={`পেইড — ${i.org} · ${taka(i.amount)}`}
                                        placement="bottom-end"
                                        onOpenChange={(o) => { if (o) { setMethod('bKash'); setRef(''); } }}
                                        saveText="পেইড করুন"
                                        saveDisabled={ref.trim().length < pm.min}
                                        onSave={() => adm_markInvoicePaid(i.id, method, ref)}
                                        trigger={({ ref: tRef, props }) => (
                                            <Button ref={tRef} {...props} size="icon" variant="outline" aria-label="পেইড করুন" title="পেইড করুন"><Check className="h-4 w-4" /></Button>
                                        )}
                                    >
                                        <div className="space-y-3">
                                            <div>
                                                <div className="mb-1 text-[13px] font-medium text-slate-700">কীভাবে টাকা এসেছে</div>
                                                <div className="flex flex-wrap gap-2">
                                                    {PAY_METHODS.map((m) => (
                                                        <Button key={m.k} size="sm" variant={method === m.k ? 'primary' : 'outline'} aria-pressed={method === m.k} onClick={() => { setMethod(m.k); setRef(''); }}>{m.bn}</Button>
                                                    ))}
                                                </div>
                                            </div>
                                            <Field label={pm.ref} hint={method === 'Cash' ? 'কে টাকা নিয়েছে, রসিদ নম্বর — পরে মেলানোর জন্য' : 'দোকানের SMS / ব্যাংকের স্টেটমেন্টের সাথে মিলিয়ে নিন'}>
                                                <Input autoFocus data-autofocus value={ref} onChange={(e) => setRef(e.target.value)} placeholder={pm.ph} />
                                            </Field>
                                            {/* partner's shop → commission is approved by this payment */}
                                            <p className="text-xs text-amber-800">পেইড করলে দোকানের মেয়াদ বাড়বে; পার্টনারের দোকান হলে কমিশনও নিজে থেকে অনুমোদিত হবে।</p>
                                        </div>
                                    </FormPopover>
                                </>
                            )}
                        </span>
                    ),
                },
            ]}
        />
    );
}

function Coupons() {
    const { adm_coupons, adm_credits, adm_pharmacies, bizAdd, bizUpdate } = useStore();
    const [sheet, setSheet] = useState(null);
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <div>
                <SectionTitle action={<Button variant="outline" onClick={() => setSheet('coupon')}><Plus className="h-4 w-4" /> কুপন</Button>}>কুপন</SectionTitle>
                <div className="space-y-2">
                    {adm_coupons.map((c) => (
                        <Card key={c.id} className="flex items-center gap-3 p-3.5">
                            <div className="min-w-0 flex-1">
                                <div className="font-mono font-semibold">{c.code}</div>
                                <div className="text-sm text-muted">{c.discount} · {n(c.uses)}/{n(c.limit)} ব্যবহার · মেয়াদ {shortDate(c.expires)}</div>
                            </div>
                            <Toggle on={c.active} onChange={(v) => bizUpdate('adm_coupons', c.id, { active: v }, { msg: v ? 'কুপন চালু' : 'কুপন বন্ধ', audit: `Coupon ${v ? 'on' : 'off'}`, target: c.code })} label={c.code} />
                        </Card>
                    ))}
                </div>
            </div>
            <div>
                <SectionTitle action={<Button variant="outline" onClick={() => setSheet('credit')}><Gift className="h-4 w-4" /> ক্রেডিট দিন</Button>}>সাবস্ক্রিপশন ক্রেডিট</SectionTitle>
                <Note tone="slate">নগদ পুরস্কারের বদলে সাবস্ক্রিপশনের ক্রেডিট — রেফারেল, ক্ষতিপূরণ, ক্যাম্পেইন।</Note>
                <div className="mt-2 space-y-2">
                    {adm_credits.map((c) => (
                        <Card key={c.id} className="p-3.5">
                            <div className="flex justify-between gap-2"><span className="font-medium">{c.org}</span><span className="font-semibold tabular-nums text-emerald-700">+{taka(c.amount)}</span></div>
                            <div className="text-sm text-muted">{c.reason}</div>
                            <div className="text-xs text-muted">{shortDate(c.at)}</div>
                        </Card>
                    ))}
                </div>
            </div>

            <FormSheet
                open={sheet === 'coupon'}
                onClose={() => setSheet(null)}
                title="নতুন কুপন"
                fields={[
                    { key: 'code', label: 'কোড', required: true, placeholder: 'WINTER25' },
                    { key: 'discount', label: 'ছাড়', required: true, placeholder: '২৫% প্রথম ২ মাস' },
                    { key: 'limit', label: 'সর্বোচ্চ ব্যবহার', type: 'number', required: true },
                ]}
                onSave={(v) => { bizAdd('adm_coupons', { ...v, code: v.code.toUpperCase(), uses: 0, expires: new Date(Date.now() + 60 * 864e5).toISOString(), active: true }, { msg: 'কুপন তৈরি হয়েছে', audit: 'Coupon created', prefix: 'CP' }); setSheet(null); }}
            />
            <FormSheet
                open={sheet === 'credit'}
                onClose={() => setSheet(null)}
                title="ক্রেডিট দিন"
                fields={[
                    { key: 'org', label: 'ফার্মেসি', type: 'select', options: adm_pharmacies.map((p) => p.name), required: true },
                    { key: 'amount', label: 'টাকা', type: 'number', required: true },
                    { key: 'reason', label: 'কারণ', required: true },
                ]}
                onSave={(v) => { bizAdd('adm_credits', { ...v, at: new Date().toISOString() }, { msg: 'ক্রেডিট যোগ হয়েছে — পরের ইনভয়েসে কাটা যাবে', audit: `SaaS credit ৳${v.amount}`, prefix: 'CR' }); setSheet(null); }}
            />
        </div>
    );
}
