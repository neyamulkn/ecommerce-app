// Organizations — pharmacies (plan, usage, Support Access), suppliers, doctors/providers, partners.

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Lock, ShieldCheck, Clock, Eye, Phone, Plus } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, DetailDrawer, EmptyState, Field, FormPopover, Input, LinkButton, PageHeader, Select, Segmented, SectionTitle, StatusBadge as KitStatus, confirmAsk } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtTime as timeOf, fmtNum, daysFromNow, daysUntil } from '../../lib/format';
import { DataTable, KV, Note, SearchBox, StatusBadge, FormSheet } from './common';
import { ORG_STATUS, PLAN_PRICE } from './selectors';

export default function Organizations() {
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') || 'pharmacies';
    const { adm_pharmacies, suppliers, doctors, adm_partners } = useStore();
    return (
        <div>
            <PageHeader title="প্রতিষ্ঠান" en="Organizations" subtitle="সব ফার্মেসি, সাপ্লায়ার, ডাক্তার ও পার্টনার" />
            <ChipTabs
                value={tab}
                onChange={(v) => setParams({ tab: v }, { replace: true })}
                items={[
                    { value: 'pharmacies', label: 'ফার্মেসি', count: fmtNum(adm_pharmacies.length) },
                    { value: 'suppliers', label: 'সাপ্লায়ার', count: fmtNum(suppliers.length) },
                    { value: 'doctors', label: 'ডাক্তার / সেবাদাতা', count: fmtNum(doctors.length) },
                    { value: 'partners', label: 'পার্টনার', count: fmtNum(adm_partners.length) },
                ]}
            />
            {tab === 'pharmacies' && <Pharmacies openId={params.get('open')} />}
            {tab === 'suppliers' && <Suppliers />}
            {tab === 'doctors' && <Doctors />}
            {tab === 'partners' && <Partners />}
        </div>
    );
}

/* ---------------- Pharmacies ---------------- */

function Pharmacies({ openId }) {
    const s = useStore();
    const { adm_pharmacies, adm_plans, bizUpdate, adm_requestSupportAccess, adm_setSupportAccess } = s;
    const [q, setQ] = useState('');
    const [st, setSt] = useState('all');
    const [open, setOpen] = useState(openId);
    const [hours, setHours] = useState('2');
    const [reason, setReason] = useState('');
    const changePlan = async (ph, plan) => {
        const name = adm_plans.find((pl) => pl.id === plan)?.name || plan;
        const ok = await confirmAsk({ title: `প্ল্যান বদলাবেন — ${name}?`, body: `${ph.name}: ${ph.plan.toUpperCase()} → ${name}। পরের ইনভয়েসে বাকি দিনের হিসাবে (prorate) দাম ধরা হবে।`, confirmText: 'হ্যাঁ, বদলান' });
        if (ok) bizUpdate('adm_pharmacies', ph.id, { plan }, { msg: 'প্ল্যান বদলেছে — পরের ইনভয়েসে হিসাব হবে', audit: `Plan → ${plan}`, target: ph.name });
    };

    const rows = adm_pharmacies.filter((p) => (st === 'all' || p.status === st) && `${p.name} ${p.district} ${p.area} ${p.phone}`.toLowerCase().includes(q.toLowerCase()));
    const p = adm_pharmacies.find((x) => x.id === open);
    const sa = p?.supportAccess;
    const saLive = sa?.status === 'granted' && sa.until && new Date(sa.until) > new Date();

    return (
        <>
            <SearchBox value={q} onChange={setQ} placeholder="নাম, জেলা, এলাকা, মোবাইল…" />
            <Segmented
                className="mb-3 max-w-lg"
                value={st}
                onChange={setSt}
                options={[{ value: 'all', label: 'সব' }, { value: 'active', label: 'চালু' }, { value: 'trial', label: 'ট্রায়াল' }, { value: 'expired', label: 'মেয়াদ শেষ' }]}
            />
            <DataTable
                rows={rows}
                onRow={(r) => setOpen(r.id)}
                empty={{ title: 'কোনো ফার্মেসি মেলেনি', text: 'নাম, জেলা বা মোবাইল নম্বর দিয়ে আবার খুঁজুন।' }}
                columns={[
                    { key: 'name', label: 'ফার্মেসি', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted">{r.owner} · {r.phone}</div></div> },
                    { key: 'district', label: 'জেলা / এলাকা', render: (r) => `${r.district} · ${r.area}` },
                    { key: 'plan', label: 'প্ল্যান', render: (r) => <Badge tone="brand">{r.plan.toUpperCase()}</Badge> },
                    { key: 'outlets', label: 'শাখা', className: 'tabular-nums', render: (r) => fmtNum(r.outlets), hideMobile: true },
                    { key: 'usage', label: 'ব্যবহার (মাস)', render: (r) => `${fmtNum(r.usage.invoices)} বিল · ${fmtNum(r.usage.aiScans)} AI`, hideMobile: true },
                    { key: 'renewal', label: 'রিনিউ', render: (r) => shortDate(r.renewal) },
                    { key: 'status', label: 'অবস্থা', render: (r) => <StatusBadge map={ORG_STATUS} value={r.status} /> },
                ]}
            />

            <DetailDrawer
                open={!!p}
                onClose={() => setOpen(null)}
                title={p?.name}
                subtitle={p ? `${p.owner} · ${p.area}, ${p.district}` : ''}
                wide
                badges={
                    p && (
                        <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge map={ORG_STATUS} value={p.status} />
                            <Badge tone="brand">{p.plan.toUpperCase()}</Badge>
                            {p.partner && <Badge tone="violet">পার্টনার: {p.partner}</Badge>}
                            <a href={`tel:${p.phone}`} className="flex min-h-11 items-center gap-1 text-sm text-brand-700"><Phone className="h-4 w-4" /> {p.phone}</a>
                        </div>
                    )
                }
            >
                {p && (
                    <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Card className="p-3">
                                <dl>
                                    <KV k="মালিক" v={p.owner} />
                                    <KV k="এলাকা" v={`${p.area}, ${p.district}`} />
                                    <KV k="ড্রাগ লাইসেন্স" v={`${p.licence}${p.licenceExpiry ? ` · মেয়াদ ${shortDate(p.licenceExpiry)}` : ''}`} />
                                    <KV k="যোগ দিয়েছে" v={shortDate(p.joined)} />
                                    <KV k="রিনিউ" v={`${shortDate(p.renewal)} (${fmtNum(daysUntil(p.renewal))} দিন)`} />
                                </dl>
                            </Card>
                            <Card className="p-3">
                                <dl>
                                    <KV k="শাখা / কর্মী" v={`${fmtNum(p.outlets)} / ${fmtNum(p.staff)}`} />
                                    <KV k="ইনভয়েস (মাস)" v={fmtNum(p.usage.invoices)} />
                                    <KV k="ওষুধের ধরন (SKU)" v={fmtNum(p.usage.skus)} />
                                    <KV k="AI স্ক্যান" v={fmtNum(p.usage.aiScans)} />
                                    <KV k="মাসিক বিল" v={taka(PLAN_PRICE(s, p.plan))} />
                                </dl>
                            </Card>
                        </div>

                        <div className="grid gap-2 sm:grid-cols-3">
                            <Field label="প্ল্যান বদলান">
                                <Select value={p.plan} onChange={(e) => changePlan(p, e.target.value)}>
                                    {adm_plans.map((pl) => <option key={pl.id} value={pl.id}>{pl.name} — {taka(PLAN_PRICE(s, pl.id))}</option>)}
                                </Select>
                            </Field>
                            <div className="flex items-end">
                                <Button variant="outline" className="w-full" onClick={() => bizUpdate('adm_pharmacies', p.id, (x) => ({ renewal: daysFromNow(Math.max(0, daysUntil(x.renewal)) + 7), status: x.status === 'expired' ? 'trial' : x.status }), { msg: 'মেয়াদ ৭ দিন বাড়ানো হয়েছে', audit: 'Trial/renewal +7 days', target: p.name })}>
                                    <Clock className="h-4 w-4" /> +৭ দিন
                                </Button>
                            </div>
                            <div className="flex items-end">
                                {p.status === 'suspended' ? (
                                    <Button variant="soft" className="w-full" onClick={() => bizUpdate('adm_pharmacies', p.id, { status: 'active' }, { msg: 'আবার চালু', audit: 'Reactivated', target: p.name })}>আবার চালু করুন</Button>
                                ) : (
                                    <Button
                                        variant="outline"
                                        className="w-full text-rose-600"
                                        onClick={async () => {
                                            if (await confirmAsk({ title: `${p.name} স্থগিত করবেন?`, body: 'ডেটা থাকবে, কিন্তু ফার্মেসির সবার লগইন বন্ধ হবে। পরে আবার চালু করা যাবে।', confirmText: 'হ্যাঁ, স্থগিত করুন', tone: 'danger' }))
                                                bizUpdate('adm_pharmacies', p.id, { status: 'suspended' }, { msg: 'স্থগিত — ডেটা থাকবে, লগইন বন্ধ', audit: 'Suspended', target: p.name });
                                        }}
                                    >
                                        স্থগিত (Suspend)
                                    </Button>
                                )}
                            </div>
                        </div>

                        <Card className="p-3.5">
                            <SectionTitle>
                                <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" /> সাপোর্টের জন্য দেখার অনুমতি</span>
                            </SectionTitle>
                            <p className="mb-3 text-sm text-muted">মালিকের অনুমতি নিয়ে, নির্দিষ্ট সময়ের জন্য — শুধু দেখা যাবে (read-only)। অ্যাডমিন কখনো বিক্রি বদলায় না; সব কাজ অডিট লগে থাকে।</p>
                            {!sa || sa.status === 'revoked' || (sa.status === 'granted' && !saLive) ? (
                                <FormPopover
                                    title="দেখার অনুমতি চান"
                                    width={320}
                                    placement="top-start"
                                    sheetMaxH="80vh"
                                    saveText="মালিকের কাছে অনুরোধ পাঠান"
                                    saveDisabled={!reason.trim()}
                                    onSave={() => { adm_requestSupportAccess(p.id, { hours: Number(hours), reason }); setReason(''); }}
                                    trigger={({ ref, props }) => <Button ref={ref} {...props}><Lock className="h-4 w-4" /> অনুমতি চাই</Button>}
                                >
                                    <div className="space-y-3">
                                        <Field label="সময়সীমা">
                                            <Segmented value={hours} onChange={setHours} options={[{ value: '1', label: '১ ঘণ্টা' }, { value: '2', label: '২ ঘণ্টা' }, { value: '24', label: '২৪ ঘণ্টা' }]} />
                                        </Field>
                                        <Field label="কারণ (মালিক দেখবেন)">
                                            <textarea autoFocus data-autofocus className="min-h-20 w-full rounded-xl border border-line p-3 text-[15px] outline-none focus:border-brand-500" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="যেমন: Ticket TK-301 — প্রিন্টার সেটিং দেখা" />
                                        </Field>
                                        <p className="text-xs text-muted">মালিক SMS ও অ্যাপে নোটিফিকেশন পাবেন। সময় শেষে অনুমতি নিজে থেকেই বন্ধ হবে।</p>
                                    </div>
                                </FormPopover>
                            ) : sa.status === 'requested' ? (
                                <div className="space-y-2">
                                    <Note tone="amber">অনুরোধ পাঠানো {timeOf(sa.at)} — {fmtNum(sa.hours)} ঘণ্টার জন্য · কারণ: {sa.reason}। মালিকের অনুমতির অপেক্ষায়।</Note>
                                    <div className="flex flex-wrap gap-2">
                                        <Button variant="soft" onClick={() => adm_setSupportAccess(p.id, 'granted')}>ডেমো: মালিক অনুমতি দিলেন</Button>
                                        <Button variant="ghost" onClick={() => adm_setSupportAccess(p.id, 'revoked')}>অনুরোধ বাতিল</Button>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <Note tone="green">অনুমতি চালু — {timeOf(sa.until)} পর্যন্ত · শুধু দেখা যাবে</Note>
                                    <div className="flex flex-wrap gap-2">
                                        <Button variant="outline" onClick={() => s.notify('শুধু-দেখার ভিউ খুলবে (বিক্রি/স্টক দেখা যাবে, বদলানো যাবে না) — অডিট লগে থাকবে')}><Eye className="h-4 w-4" /> ডেটা দেখুন</Button>
                                        <Button variant="ghost" className="text-rose-600" onClick={() => adm_setSupportAccess(p.id, 'revoked')}>এখনই বন্ধ করুন</Button>
                                    </div>
                                </div>
                            )}
                        </Card>
                    </div>
                )}
            </DetailDrawer>
        </>
    );
}

/* ---------------- Suppliers ---------------- */

function Suppliers() {
    const { suppliers, sup_profile, sup_relationships, adm_unclaimedSuppliers } = useStore();
    const rows = suppliers.map((x) => {
        const central = x.id === 1 ? sup_profile.claimed : x.status === 'connected';
        return { ...x, central, links: x.id === 1 ? sup_relationships.filter((r) => r.linked).length || sup_relationships.length : x.status === 'connected' ? 3 : 1 };
    });
    return (
        <>
            <Note>ফার্মেসির নিজের সাপ্লায়ার রেকর্ড আর প্ল্যাটফর্মের সাপ্লায়ার প্রতিষ্ঠান আলাদা। সাপ্লায়ার দাবি (claim) করলে রেকর্ড যুক্ত হয় — পুরোনো হিসাব মোছে না বা মেশে না।</Note>
            <div className="mt-3">
                <DataTable
                    rows={rows}
                    columns={[
                        { key: 'name', label: 'সাপ্লায়ার', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted">{r.phone}</div></div> },
                        { key: 'companies', label: 'কোম্পানি', render: (r) => r.companies.join(', ') },
                        { key: 'links', label: 'যুক্ত ফার্মেসি', className: 'tabular-nums', render: (r) => fmtNum(r.links) },
                        { key: 'central', label: 'অবস্থা', render: (r) => (r.central ? <Badge tone="green">দাবি করা হয়েছে</Badge> : r.status === 'invited' ? <Badge tone="blue">দাওয়াত পাঠানো</Badge> : <Badge>দাবি হয়নি</Badge>) },
                    ]}
                />
            </div>
            <LinkButton to="/admin/growth?tab=suppliers" arrow className="mt-2">
                দাবি না-করা সাপ্লায়ার ({fmtNum(adm_unclaimedSuppliers.length)}) — নেটওয়ার্ক বৃদ্ধি
            </LinkButton>
        </>
    );
}

/* ---------------- Doctors ---------------- */

const DOC_TYPE = { physician: { label: 'রেজিস্টার্ড ডাক্তার', tone: 'blue' }, specialist: { label: 'বিশেষজ্ঞ', tone: 'violet' }, provider: { label: 'পল্লী চিকিৎসক', tone: 'amber' } };

function Doctors() {
    const { doctors, bizUpdate } = useStore();
    return (
        <>
            <Note>পল্লী চিকিৎসক (Healthcare Provider) প্রেসক্রিপশন দিতে পারেন না এবং অনলাইন মার্কেটপ্লেসে লিস্টে থাকেন না।</Note>
            <div className="mt-3">
                <DataTable
                    rows={doctors}
                    columns={[
                        { key: 'name', label: 'নাম', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted">{r.degrees}</div></div> },
                        { key: 'type', label: 'ধরন', render: (r) => <StatusBadge map={DOC_TYPE} value={r.type} /> },
                        { key: 'bmdc', label: 'BMDC', render: (r) => r.bmdc || '— (প্রযোজ্য নয়)' },
                        { key: 'specialty', label: 'বিভাগ', hideMobile: true },
                        { key: 'listed', label: 'মার্কেটপ্লেস', render: (r) => (r.type === 'provider' ? <Badge>লিস্টে নেই</Badge> : r.suspended ? <KitStatus status="suspended" /> : <Badge tone="green">লিস্টে আছে</Badge>) },
                        {
                            key: 'verified', label: 'যাচাই', render: (r) => (
                                <div className="flex items-center justify-end gap-2 md:justify-start">
                                    <KitStatus status={r.verified ? 'verified' : 'pending'} />
                                    {r.type !== 'provider' && (
                                        <Button variant="ghost" onClick={() => bizUpdate('doctors', r.id, (d) => ({ suspended: !d.suspended }), { msg: r.suspended ? 'লিস্টে আবার চালু' : 'লিস্ট থেকে বন্ধ — রোগীরা আর বুক করতে পারবে না', audit: r.suspended ? 'Doctor listing restored' : 'Doctor listing suspended', target: r.name })}>
                                            {r.suspended ? 'চালু করুন' : 'বন্ধ করুন'}
                                        </Button>
                                    )}
                                </div>
                            ),
                        },
                    ]}
                />
            </div>
        </>
    );
}

/* ---------------- Partners ---------------- */

const KYC_DOCS = [['nid', 'জাতীয় পরিচয়পত্র'], ['photo', 'ছবি'], ['agreement', 'পার্টনার চুক্তি']];

function Partners() {
    const { adm_partners, ptn_commissions, ptn_payouts, ptn_profile, ptn_leads = [], adm_invoices = [], bizUpdate, bizAdd, adm_payPartnerPayout } = useStore();
    const [adding, setAdding] = useState(false);
    const [trx, setTrx] = useState('');
    // commissions from a paid invoice approve themselves — only ones WITHOUT proof (old / manual) wait here
    const pending = ptn_commissions.filter((c) => c.status === 'pending');
    const requested = ptn_payouts.filter((p) => p.status === 'requested');
    // paid shops counted live for the logged-in demo partner (others: seed number)
    const paidShops = (r) => (r.id === ptn_profile?.id ? ptn_leads.filter((l) => l.kind === 'pharmacy' && l.status === 'paid').length : r.pharmacies);
    const kycOf = (p) => adm_partners.find((x) => x.id === (p.partnerId || ptn_profile?.id))?.kyc;
    const [kycFor, setKycFor] = useState(null);
    const [kycDoc, setKycDoc] = useState(null);
    const [kycSeen, setKycSeen] = useState({}); // { partnerId: [doc keys opened this visit] }
    // the demo partner's own uploads are known (ptn_profile.kyc); other partners: treated as submitted
    const kycHas = (k) => !(kycFor?.id === ptn_profile?.id && ptn_profile?.kyc?.[k] && ptn_profile.kyc[k] !== 'done');
    const kycReady = !!kycFor && ['nid', 'agreement'].every((k) => (kycSeen[kycFor.id] || []).includes(k));
    return (
        <>
            <div className="mb-3 flex justify-end">
                <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> নতুন পার্টনার</Button>
            </div>
            <DataTable
                rows={adm_partners}
                columns={[
                    { key: 'name', label: 'পার্টনার', render: (r) => <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted">{r.phone}</div></div> },
                    { key: 'territory', label: 'এলাকা' },
                    { key: 'pharmacies', label: 'পেইড ফার্মেসি', className: 'tabular-nums', render: (r) => fmtNum(paidShops(r)) },
                    { key: 'kyc', label: 'KYC', render: (r) => (r.kyc === 'verified' ? <KitStatus status="verified" /> : <Button variant="soft" onClick={() => { setKycFor(r); setKycDoc(null); }}>KYC যাচাই করুন</Button>) },
                ]}
            />

            {/* KYC: open the NID + agreement first, then approve (money goes to this person later) */}
            <DetailDrawer
                open={!!kycFor}
                onClose={() => setKycFor(null)}
                title={kycFor ? `KYC — ${kycFor.name}` : ''}
                subtitle={kycFor ? `${kycFor.phone} · ${kycFor.territory}` : ''}
                actions={
                    kycFor && (
                        <div className="space-y-1.5">
                            {!kycReady && <p className="text-xs text-amber-800">আগে জাতীয় পরিচয়পত্র আর চুক্তি খুলে দেখুন</p>}
                            <Button
                                className="w-full"
                                disabled={!kycReady}
                                onClick={() => {
                                    bizUpdate('adm_partners', kycFor.id, { kyc: 'verified', status: 'active' }, { msg: 'KYC যাচাই হয়েছে', audit: 'Partner KYC verified (NID + চুক্তি দেখা হয়েছে)', target: kycFor.name });
                                    setKycFor(null);
                                }}
                            >
                                <ShieldCheck className="h-4 w-4" /> KYC অনুমোদন
                            </Button>
                        </div>
                    )
                }
            >
                {kycFor && (
                    <div className="space-y-3">
                        <div className="flex flex-wrap gap-2">
                            {KYC_DOCS.map(([k, label]) => {
                                const missing = !kycHas(k);
                                return (
                                    <Button key={k} size="sm" variant={kycDoc === k ? 'primary' : 'outline'} disabled={missing} onClick={() => { setKycDoc(k); setKycSeen((x) => ({ ...x, [kycFor.id]: [...new Set([...(x[kycFor.id] || []), k])] })); }}>
                                        <Eye className="h-4 w-4" /> {label}{missing ? ' — জমা হয়নি' : (kycSeen[kycFor.id] || []).includes(k) ? ' ✓' : ''}
                                    </Button>
                                );
                            })}
                        </div>
                        {kycDoc ? (
                            <div className="grid aspect-[4/3] place-items-center rounded-2xl bg-slate-100 p-3 text-center text-sm text-muted ring-1 ring-line">
                                <div>
                                    <div className="font-medium text-ink">{KYC_DOCS.find(([k]) => k === kycDoc)?.[1]}</div>
                                    <div>{kycFor.name} · {kycFor.phone}</div>
                                    <div className="mt-1 text-xs">নমুনা — আসল অ্যাপে জমা দেওয়া ছবি / সই করা চুক্তি খুলবে</div>
                                </div>
                            </div>
                        ) : (
                            <p className="text-sm text-muted">একটা কাগজ বাছুন — নাম আর ছবি মিলিয়ে দেখুন।</p>
                        )}
                    </div>
                )}
            </DetailDrawer>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <SectionTitle>কমিশন অনুমোদন ({fmtNum(pending.length)})</SectionTitle>
                    <p className="mb-2 text-xs text-muted">দোকানের প্রথম ইনভয়েস পেইড হলে কমিশন নিজে থেকে অনুমোদিত হয়। এখানে শুধু প্রমাণ ছাড়া কমিশন — ইনভয়েস মিলিয়ে তবে অনুমোদন দিন।</p>
                    {pending.length === 0 && <EmptyState compact tone="slate" title="কিছু বাকি নেই" />}
                    {pending.map((c) => {
                        const inv = adm_invoices.find((i) => i.status === 'paid' && (i.org === c.name || i.id === c.invoiceId));
                        return (
                        <div key={c.id} className="flex items-center gap-2 border-t border-line py-2.5 text-sm">
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{c.name}</div>
                                <div className="text-xs text-muted">{c.plan} · {shortDate(c.at)} · {inv ? <span className="text-emerald-700">পেইড ইনভয়েস: {inv.id}</span> : <span className="text-amber-700">পেইড ইনভয়েস পাওয়া যায়নি</span>}</div>
                            </div>
                            <span className="tabular-nums">{taka(c.amount)}</span>
                            <Button variant="outline" onClick={() => bizUpdate('ptn_commissions', c.id, { status: 'approved', invoiceId: inv?.id }, { msg: 'কমিশন অনুমোদিত', audit: 'Partner commission approved', target: c.name })}>অনুমোদন</Button>
                        </div>
                        );
                    })}
                </Card>
                <Card className="p-4">
                    <SectionTitle>টাকা তোলার অনুরোধ ({fmtNum(requested.length)})</SectionTitle>
                    {requested.length === 0 && <EmptyState compact tone="slate" title="কিছু বাকি নেই" />}
                    {requested.map((p) => (
                        <div key={p.id} className="flex items-center gap-2 border-t border-line py-2.5 text-sm">
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">{p.method} → {p.to}</div>
                                <div className="text-xs text-muted">{shortDate(p.at)}</div>
                            </div>
                            <span className="tabular-nums">{taka(p.amount)}</span>
                            {kycOf(p) !== 'verified' ? (
                                <span className="text-xs font-medium text-amber-700">KYC আগে</span>
                            ) : (
                                // money out only with the bKash TrxID — proof the partner can match on their phone
                                <FormPopover
                                    title={`${taka(p.amount)} পাঠানো হয়েছে`}
                                    placement="bottom-end"
                                    onOpenChange={(o) => o && setTrx('')}
                                    saveText="পাঠানো হয়েছে"
                                    saveDisabled={trx.trim().length < 6}
                                    onSave={() => adm_payPartnerPayout(p.id, trx)}
                                    trigger={({ ref, props }) => <Button ref={ref} {...props} variant="outline">পাঠানো হয়েছে</Button>}
                                >
                                    <Field label="bKash TrxID" hint="পার্টনার নিজের ফোনের SMS-এর সাথে মেলাতে পারবেন">
                                        <Input autoFocus data-autofocus value={trx} onChange={(e) => setTrx(e.target.value)} placeholder="যেমন: 9KJ7X2PQ1A" />
                                    </Field>
                                </FormPopover>
                            )}
                        </div>
                    ))}
                </Card>
            </div>

            <FormSheet
                open={adding}
                onClose={() => setAdding(false)}
                title="নতুন পার্টনার"
                fields={[
                    { key: 'name', label: 'নাম', required: true },
                    { key: 'phone', label: 'মোবাইল', type: 'tel', required: true },
                    { key: 'territory', label: 'এলাকা (জেলা/উপজেলা)', required: true },
                ]}
                onSave={(v) => {
                    bizAdd('adm_partners', { ...v, pharmacies: 0, kyc: 'pending', status: 'pending' }, { msg: 'পার্টনার যোগ হয়েছে — KYC লিংক SMS-এ গেছে', audit: 'Partner added', prefix: 'PTN' });
                    setAdding(false);
                }}
            />
        </>
    );
}
