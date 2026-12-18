// Network Growth — unclaimed suppliers/pharmacies (lead score, consent, DNC, pipeline),
// possible duplicates (Review & Link), claims, invitations, referral conversions.

import { useState } from 'react';
import { Phone, Send, Link2, Check, X, Gift, ShieldAlert } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, DetailDrawer, EmptyState, Field, PageHeader, Select, Stat, StatusBadge as KitStatus } from '../../ui/kit';
import { fmtDate as shortDate, fmtNum, cx } from '../../lib/format';
import { DataTable, KV, Note, StatusBadge, Toggle, useTab } from './common';
import { LEAD_STATUS } from './selectors';
import { withGeo } from '../../mock/slices/network';
import NearbyMap, { ListMapToggle, toMapItem } from '../../ui/NearbyMap';
import { isOpenNow } from '../../lib/geo';

const SCORE = { High: { label: 'বেশি সম্ভাবনা', tone: 'green' }, Medium: { label: 'মাঝারি', tone: 'amber' }, Low: { label: 'কম', tone: 'slate' } };
const leadLabel = (v) => LEAD_STATUS.find((x) => x.value === v)?.label || v;
const n = (v) => fmtNum(v);

export default function NetworkGrowth() {
    const s = useStore();
    const [tab, setTab] = useTab('suppliers');
    return (
        <div>
            <PageHeader title="নেটওয়ার্ক বৃদ্ধি" en="Network growth" subtitle="ফার্মেসির খাতায় থাকা সাপ্লায়ার, সাপ্লায়ারের খাতায় থাকা ফার্মেসি — এদের প্ল্যাটফর্মে আনুন" />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'suppliers', label: 'দাবি না-করা সাপ্লায়ার', count: n(s.adm_unclaimedSuppliers.length) },
                    { value: 'pharmacies', label: 'দাবি না-করা ফার্মেসি', count: n(s.adm_unclaimedPharmacies.length) },
                    { value: 'claims', label: 'দাবি', count: n(s.adm_claims.filter((x) => x.status === 'pending').length) },
                    { value: 'duplicates', label: 'একই হতে পারে', count: n(s.adm_duplicates.filter((x) => x.status === 'open').length) },
                    { value: 'coverage', label: 'এলাকার ম্যাপ', count: n(coverageRows(s.networkPharmacies, s.adm_unclaimedPharmacies).filter((a) => !a.count).length) },
                    { value: 'invitations', label: 'দাওয়াত', count: n(s.adm_invitations.length) },
                    { value: 'referrals', label: 'রেফারেল' },
                ]}
            />
            {tab === 'coverage' && <Coverage onLeads={() => setTab('pharmacies')} />}
            {tab === 'suppliers' && <Leads listKey="adm_unclaimedSuppliers" kind="supplier" />}
            {tab === 'pharmacies' && <Leads listKey="adm_unclaimedPharmacies" kind="pharmacy" />}
            {tab === 'duplicates' && <Duplicates />}
            {tab === 'claims' && <Claims />}
            {tab === 'invitations' && <Invitations />}
            {tab === 'referrals' && <Referrals />}
        </div>
    );
}

/* ---------- Coverage map (sales team): where the network is thin ---------- */

// Mirpur cluster target areas (approximate centres). A network pharmacy belongs to the area named first in its `area`.
const COVERAGE_AREAS = [
    { name: 'Mirpur 1', lat: 23.7985, lng: 90.3535 },
    { name: 'Mirpur 2', lat: 23.8075, lng: 90.3555 },
    { name: 'Mirpur 6', lat: 23.8165, lng: 90.3575 },
    { name: 'Mirpur 10', lat: 23.8069, lng: 90.3687 },
    { name: 'Mirpur 11', lat: 23.816, lng: 90.368 },
    { name: 'Mirpur 12', lat: 23.8285, lng: 90.3655 },
    { name: 'Pallabi', lat: 23.8215, lng: 90.3615 },
    { name: 'Mirpur 14', lat: 23.7985, lng: 90.387 },
    { name: 'Kazipara', lat: 23.7965, lng: 90.373 },
    { name: 'Shewrapara', lat: 23.7895, lng: 90.3755 },
];
const areaKey = (s) => String(s || '').split(',')[0].trim().toLowerCase();
const COVER = {
    gap: { label: 'ফাঁকা এলাকা', tone: 'red', color: '#e11d48' },
    thin: { label: 'কম (১টা)', tone: 'amber', color: '#f59e0b' },
    ok: { label: 'ঠিক আছে', tone: 'green', color: '#059669' },
};

function coverageRows(pharmacies = [], leads = []) {
    return COVERAGE_AREAS.map((a) => {
        const k = a.name.toLowerCase();
        const list = pharmacies.filter((p) => areaKey(p.area) === k);
        const leadCount = leads.filter((l) => areaKey(l.area) === k).length;
        const level = !list.length ? 'gap' : list.length === 1 ? 'thin' : 'ok';
        return { ...a, list, count: list.length, leadCount, level };
    }).sort((x, y) => x.count - y.count || y.leadCount - x.leadCount);
}

function Coverage({ onLeads }) {
    const { networkPharmacies, adm_unclaimedPharmacies } = useStore();
    const [mode, setMode] = useState('map');
    const rows = coverageRows(networkPharmacies, adm_unclaimedPharmacies);
    const known = new Set(COVERAGE_AREAS.map((a) => a.name.toLowerCase()));
    const elsewhere = networkPharmacies.filter((p) => !known.has(areaKey(p.area)));
    const items = networkPharmacies.map((p) => {
        const g = withGeo(p);
        const open = isOpenNow(g);
        return toMapItem(g, { status: !open ? 'closed' : g.live || g.connected ? 'yes' : 'maybe', stockLabel: g.live || g.connected ? 'যাচাই করা / Connected' : 'নেটওয়ার্কে, Connected নয়' });
    });
    const circles = rows.map((a) => ({ id: a.name, lat: a.lat, lng: a.lng, radius: 520, color: COVER[a.level].color, dashed: a.level === 'gap', label: a.level === 'gap' ? `${a.name} · ফাঁকা` : null }));
    const centre = COVERAGE_AREAS.find((a) => a.name === 'Mirpur 10');

    return (
        <>
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="এলাকা (মিরপুর)" value={n(rows.length)} />
                <Stat label="ফাঁকা এলাকা" value={n(rows.filter((a) => a.level === 'gap').length)} tone="red" />
                <Stat label="মাত্র ১টি ফার্মেসি" value={n(rows.filter((a) => a.level === 'thin').length)} tone="amber" />
                <Stat label="ঢাকার বাইরে" value={n(elsewhere.length)} hint={elsewhere.map((p) => p.area).join(', ')} />
            </div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <Note tone="slate">লাল দাগ = নেটওয়ার্কে কোনো ফার্মেসি নেই — সেলস টিম আগে সেখানে যাক। রোগীর অবস্থান এখানে কখনো দেখানো হয় না।</Note>
                <ListMapToggle value={mode} onChange={setMode} mapLabel="ম্যাপ" listLabel="টেবিল" className="md:hidden" />
            </div>
            <div className="lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-3">
                <div className={cx(mode === 'list' && 'hidden md:block')}>
                    <NearbyMap
                        items={items}
                        center={centre}
                        circles={circles}
                        fitMaxKm={6}
                        height={460}
                        searchArea={false}
                        ariaLabel="নেটওয়ার্ক কভারেজ ম্যাপ"
                        legend={[
                            { status: 'yes', label: 'Connected ফার্মেসি' },
                            { status: 'maybe', label: 'Connected নয়' },
                            { color: COVER.gap.color, label: 'ফাঁকা এলাকা' },
                            { color: COVER.thin.color, label: 'মাত্র ১টা' },
                        ]}
                        actions={(it) => [it.phone && { key: 'call', label: 'কল করুন', icon: Phone, href: `tel:${it.phone}` }]}
                    />
                </div>
                <div className={cx('mt-3 lg:mt-0', mode === 'map' && 'hidden md:block')}>
                    <Card className="divide-y divide-line">
                        {rows.map((a) => (
                            <div key={a.name} className="flex min-h-12 items-center gap-2 px-3 py-2 text-sm">
                                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COVER[a.level].color }} aria-hidden />
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">{a.name}</div>
                                    <div className="truncate text-xs text-muted">{a.count ? a.list.map((p) => p.name).join(', ') : 'নেটওয়ার্কে কেউ নেই'}{a.leadCount ? ` · ${n(a.leadCount)}টি সম্ভাব্য ফার্মেসি` : ''}</div>
                                </div>
                                <Badge tone={COVER[a.level].tone}>{COVER[a.level].label}</Badge>
                            </div>
                        ))}
                    </Card>
                    <Button variant="outline" className="mt-2 w-full" onClick={onLeads}>দাবি না-করা ফার্মেসি দেখুন</Button>
                </div>
            </div>
        </>
    );
}

function Leads({ listKey, kind }) {
    const s = useStore();
    const rows = s[listKey];
    const [open, setOpen] = useState(null);
    const [minScore, setMinScore] = useState('all');
    const lead = rows.find((x) => x.id === open);
    const count = (x) => (kind === 'supplier' ? x.mentions : x.addedBy);
    const phones = new Set(rows.map((x) => x.phone)).size;
    const shown = rows.filter((x) => minScore === 'all' || x.score === minScore).sort((a, b) => count(b) - count(a));
    const update = (patch, msg, audit) => s.bizUpdate(listKey, lead.id, patch, { msg, audit, target: lead.name });

    const invite = () => {
        if (lead.dnc) return s.notify('“যোগাযোগ করবেন না” চালু — দাওয়াত পাঠানো যাবে না', 'error');
        update({ status: 'invitation_sent' }, 'দাওয়াত পাঠানো হয়েছে', 'Invite sent');
        s.bizAdd('adm_invitations', { from: 'Platform (Admin)', to: lead.name, toKind: kind, channel: 'SMS', at: new Date().toISOString(), status: 'sent' }, { prefix: 'IV' });
    };

    return (
        <>
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="মোট" value={n(rows.length)} />
                <Stat label="আলাদা মোবাইল নম্বর" value={n(phones)} />
                <Stat label={kind === 'supplier' ? '২+ ফার্মেসির খাতায় আছে' : '২+ সাপ্লায়ারের খাতায় আছে'} value={n(rows.filter((x) => count(x) >= 2).length)} />
                <Stat label="বেশি সম্ভাবনা" value={n(rows.filter((x) => x.score === 'High').length)} tone="green" />
            </div>
            <ChipTabs aria-label="সম্ভাবনা" value={minScore} onChange={setMinScore} items={[{ value: 'all', label: 'সব' }, { value: 'High', label: 'বেশি সম্ভাবনা' }, { value: 'Medium', label: 'মাঝারি' }, { value: 'Low', label: 'কম' }]} />
            <DataTable
                rows={shown}
                onRow={(r) => setOpen(r.id)}
                columns={[
                    { key: 'name', label: 'নাম', render: (r) => <div><div className="font-medium">{r.name} {r.dnc && <Badge tone="red">যোগাযোগ নিষেধ</Badge>}</div><div className="text-xs text-muted">{r.phone} · {r.area}</div></div> },
                    { key: 'count', label: kind === 'supplier' ? 'কতজনের খাতায়' : 'কতজনের খাতায়', render: (r) => `${n(count(r))} ${kind === 'supplier' ? 'ফার্মেসি' : 'সাপ্লায়ার'}` },
                    { key: 'source', label: 'কোথা থেকে', hideMobile: true },
                    { key: 'score', label: 'সম্ভাবনা', render: (r) => <StatusBadge map={SCORE} value={r.score} /> },
                    { key: 'status', label: 'অবস্থা', render: (r) => <Badge tone="blue">{leadLabel(r.status)}</Badge> },
                ]}
            />

            <DetailDrawer
                open={!!lead}
                onClose={() => setOpen(null)}
                title={lead?.name}
                subtitle={lead ? `${lead.phone} · ${lead.area}` : ''}
                badges={lead ? <><StatusBadge map={SCORE} value={lead.score} /><Badge tone="blue">{leadLabel(lead.status)}</Badge>{lead.dnc && <Badge tone="red">যোগাযোগ নিষেধ</Badge>}</> : null}
                actions={
                    lead && (
                        <div className="grid grid-cols-2 gap-2">
                            <Button variant="outline" disabled={lead.dnc} onClick={() => update({ status: lead.status === 'discovered' || lead.status === 'not_contacted' ? 'contacted' : lead.status }, 'কল লগ হয়েছে (ডেমো — আসল অ্যাপে ডায়ালার খুলবে)', 'Call logged')}><Phone className="h-4 w-4" /> কল</Button>
                            <Button disabled={lead.dnc || lead.status === 'invitation_sent'} onClick={invite}><Send className="h-4 w-4" /> দাওয়াত দিন</Button>
                        </div>
                    )
                }
            >
                {lead && (
                    <div className="space-y-4">
                        <dl>
                            <KV k="মোবাইল" v={lead.phone} />
                            <KV k="এলাকা" v={lead.area} />
                            <KV k="নম্বর কোথা থেকে" v={lead.source} />
                            <KV k="লেনদেনের প্রমাণ" v={kind === 'supplier' ? `${n(lead.mentions)} ফার্মেসি · ${n(lead.purchases)} কেনা · ${n(lead.areas)} এলাকা` : `${n(lead.addedBy)} সাপ্লায়ারের খাতায়`} />
                            <KV k="শেষ লেনদেন" v={shortDate(lead.lastActivity || lead.lastTxn)} />
                            <KV k="সম্ভাবনা" v={<StatusBadge map={SCORE} value={lead.score} />} />
                        </dl>
                        <Field label="অবস্থা">
                            <Select value={lead.status} onChange={(e) => update({ status: e.target.value }, `স্ট্যাটাস: ${leadLabel(e.target.value)}`, 'Lead status changed')}>
                                {LEAD_STATUS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                            </Select>
                        </Field>
                        <Card className="divide-y divide-line">
                            <div className="flex items-center justify-between px-3">
                                <div className="py-2 text-sm"><div className="font-medium">প্রচারের অনুমতি</div><div className="text-xs text-muted">কাজের জন্য যোগাযোগ আর প্রচারের অনুমতি এক নয়</div></div>
                                <Toggle on={lead.consent} onChange={(v) => update({ consent: v }, v ? 'অনুমতি রেকর্ড হয়েছে' : 'অনুমতি সরানো হয়েছে', `Consent ${v}`)} label="প্রচারের অনুমতি" />
                            </div>
                            <div className="flex items-center justify-between px-3">
                                <div className="py-2 text-sm"><div className="font-medium">যোগাযোগ করবেন না</div><div className="text-xs text-muted">চালু থাকলে কল/দাওয়াত বন্ধ</div></div>
                                <Toggle on={lead.dnc} onChange={(v) => update({ dnc: v }, v ? '“যোগাযোগ করবেন না” চালু' : '“যোগাযোগ করবেন না” বন্ধ', `DNC ${v}`)} label="যোগাযোগ করবেন না" />
                            </div>
                        </Card>
                        <Note tone="slate">
                            <b>ফোনে যা বলবেন:</b>{' '}
                            {kind === 'supplier'
                                ? `"আপনাকে ইতিমধ্যে ${n(lead.mentions)}টি ফার্মেসি তাদের সাপ্লায়ার হিসেবে রেখেছে। সাপ্লায়ার প্রোফাইল দাবি করলে তাদের ওষুধের চাহিদা ও অর্ডার সরাসরি পাবেন।"`
                                : `"আপনার ফার্মেসি ইতিমধ্যে ${n(lead.addedBy)} জন সাপ্লায়ারের খাতায় আছে। প্রোফাইল দাবি করলে অর্ডার, স্টেটমেন্ট ও বাকি দেখতে পারবেন।"`}
                        </Note>
                        {lead.dnc && <Note tone="amber"><ShieldAlert className="mr-1 inline h-4 w-4" /> যোগাযোগ নিষেধ — কল বা দাওয়াত বন্ধ।</Note>}
                    </div>
                )}
            </DetailDrawer>
        </>
    );
}

function Duplicates() {
    const { adm_duplicates, adm_resolveDuplicate } = useStore();
    const open = adm_duplicates.filter((x) => x.status === 'open');
    return (
        <>
            <Note>নাম কাছাকাছি হলেও নিজে থেকে মেশানো হয় না। পুরোনো হিসাব না মুছে একটি পরিচয়ে <b>যুক্ত</b> করা হয়।</Note>
            {open.length === 0 && <EmptyState icon={Check} title="একই হতে পারে এমন কিছু বাকি নেই" />}
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {adm_duplicates.map((x) => (
                    <Card key={x.id} className={cx('p-4', x.status !== 'open' && 'opacity-60')}>
                        <div className="mb-2 flex items-center justify-between gap-2"><Badge tone="amber">একই {x.kind === 'supplier' ? 'সাপ্লায়ার' : 'ফার্মেসি'} হতে পারে</Badge><span className="text-xs text-muted">{x.reason}</span></div>
                        {[x.a, x.b].map((r, i) => (
                            <div key={i} className="flex justify-between border-t border-line py-2 text-sm">
                                <div><div className="font-medium">{r.name}</div><div className="text-xs text-muted">{r.phone}</div></div>
                                <span className="text-muted">{n(r.count)} {x.kind === 'supplier' ? 'ফার্মেসি' : 'সাপ্লায়ার'}</span>
                            </div>
                        ))}
                        {x.status === 'open' ? (
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <Button variant="outline" onClick={() => adm_resolveDuplicate(x.id, 'not_same')}><X className="h-4 w-4" /> আলাদা</Button>
                                <Button onClick={() => adm_resolveDuplicate(x.id, 'linked')}><Link2 className="h-4 w-4" /> দেখে যুক্ত করুন</Button>
                            </div>
                        ) : (
                            <Badge tone={x.status === 'linked' ? 'green' : 'slate'}>{x.status === 'linked' ? 'যুক্ত করা হয়েছে' : 'যুক্ত নয়'}</Badge>
                        )}
                    </Card>
                ))}
            </div>
        </>
    );
}

function Claims() {
    const { adm_claims, adm_decideClaim } = useStore();
    return (
        <DataTable
            rows={adm_claims}
            columns={[
                { key: 'name', label: 'কে দাবি করেছে', render: (c) => <div><div className="font-medium">{c.name}</div><div className="text-xs text-muted">{c.kind === 'supplier' ? 'সাপ্লায়ার' : c.kind === 'pharmacy' ? 'ফার্মেসি' : c.kind} · {c.phone}</div></div> },
                { key: 'matched', label: 'মিল পাওয়া রেকর্ড', render: (c) => `${n(c.matched)}টি` },
                { key: 'otp', label: 'OTP', render: (c) => (c.otp ? <KitStatus status="verified" /> : <Badge>না</Badge>) },
                { key: 'at', label: 'তারিখ', render: (c) => shortDate(c.at), hideMobile: true },
                {
                    key: 'status', label: 'অবস্থা', render: (c) =>
                        c.status === 'pending' ? (
                            <span className="flex justify-end gap-1 md:justify-start">
                                <Button variant="ghost" className="text-rose-600" onClick={() => adm_decideClaim(c.id, 'rejected')}>বাতিল</Button>
                                <Button variant="outline" onClick={() => adm_decideClaim(c.id, 'approved')}>অনুমোদন</Button>
                            </span>
                        ) : (
                            <KitStatus status={c.status} />
                        ),
                },
            ]}
        />
    );
}

const INV = { sent: { label: 'পাঠানো', tone: 'slate' }, opened: { label: 'খুলেছে', tone: 'blue' }, registered: { label: 'রেজিস্টার করেছে', tone: 'green' } };

function Invitations() {
    const { adm_invitations } = useStore();
    return (
        <DataTable
            rows={adm_invitations}
            columns={[
                { key: 'to', label: 'কাকে', render: (r) => <div><div className="font-medium">{r.to}</div><div className="text-xs text-muted">{r.toKind === 'supplier' ? 'সাপ্লায়ার' : r.toKind === 'pharmacy' ? 'ফার্মেসি' : r.toKind}</div></div> },
                { key: 'from', label: 'কে পাঠিয়েছে' },
                { key: 'channel', label: 'কীভাবে' },
                { key: 'at', label: 'তারিখ', render: (r) => shortDate(r.at) },
                { key: 'status', label: 'অবস্থা', render: (r) => <StatusBadge map={INV} value={r.status} /> },
            ]}
            empty="এখনো কোনো দাওয়াত পাঠানো হয়নি"
        />
    );
}

function Referrals() {
    const { adm_referrals, adm_grantReferral } = useStore();
    return (
        <>
            <Note>পুরস্কার শুধু দাওয়াত → সাইনআপ → যাচাই → <b>প্রথম আসল লেনদেন</b> হলে — নগদ নয়, সাবস্ক্রিপশন ক্রেডিট / ট্রায়াল।</Note>
            <div className="mt-3">
                <DataTable
                    rows={adm_referrals}
                    empty="এখনো কোনো রেফারেল নেই"
                    columns={[
                        { key: 'referrer', label: 'কে দাওয়াত দিয়েছে' },
                        { key: 'referred', label: 'কাকে' },
                        { key: 'stage', label: 'ধাপ' },
                        { key: 'reward', label: 'পুরস্কার', hideMobile: true },
                        {
                            key: 'q', label: 'অবস্থা', render: (r) =>
                                !r.qualified ? <Badge>এখনো যোগ্য নয়</Badge> : r.granted ? <Badge tone="green">পুরস্কার দেওয়া হয়েছে</Badge> : <Button variant="outline" onClick={() => adm_grantReferral(r.id)}><Gift className="h-4 w-4" /> পুরস্কার দিন</Button>,
                        },
                    ]}
                />
            </div>
        </>
    );
}
