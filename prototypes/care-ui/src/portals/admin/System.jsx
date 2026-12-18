// (Old page — routes now open Settings.jsx, which uses these sections.) System — modules & add-ons, admin users & roles, gateway/security settings, audit log, jobs/queues, backups.

import { useState } from 'react';
import { Plus, RefreshCw, HardDrive } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, PageHeader, StatusBadge } from '../../ui/kit';
import { fmtDate as shortDate, fmtTime as timeOf, fmtNum } from '../../lib/format';
import { DataTable, FormSheet, Note, Toggle, useTab } from './common';

const MOD_TYPE = { core: 'মূল', addon: 'অ্যাড-অন' };

export default function System() {
    const [tab, setTab] = useTab('modules');
    return (
        <div>
            <PageHeader title="সিস্টেম" en="System" subtitle="মডিউল, অ্যাডমিন, গেটওয়ে, অডিট লগ ও ব্যাকআপ" />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'modules', label: 'মডিউল ও অ্যাড-অন' },
                    { value: 'users', label: 'অ্যাডমিন ও ভূমিকা' },
                    { value: 'audit', label: 'অডিট লগ' },
                    { value: 'jobs', label: 'কাজের সারি' },
                    { value: 'gateways', label: 'গেটওয়ে ও নিরাপত্তা' },
                    { value: 'backups', label: 'ব্যাকআপ' },
                ]}
            />
            {tab === 'modules' && <Modules />}
            {tab === 'users' && <Users />}
            {tab === 'gateways' && <Gateways />}
            {tab === 'audit' && <Audit />}
            {tab === 'jobs' && <Jobs />}
            {tab === 'backups' && <Backups />}
        </div>
    );
}

export function Modules() {
    const { adm_modules, bizUpdate, notify } = useStore();
    return (
        <>
            <Note tone="slate">মেনু দেখা যায় যখন: পোর্টাল + প্ল্যান + মডিউল চালু + ভূমিকা (Role) + শাখা মেলে। মেনু লুকানোই নিরাপত্তা নয় — সার্ভারেও (API) একই যাচাই হয়।</Note>
            <div className="mt-3 grid gap-2 md:grid-cols-2">
                {adm_modules.map((m) => (
                    <Card key={m.id} className="flex items-center gap-3 p-3">
                        <div className="min-w-0 flex-1"><div className="font-medium">{m.name}</div><Badge tone={m.type === 'core' ? 'brand' : m.type === 'addon' ? 'violet' : 'slate'}>{MOD_TYPE[m.type] || m.type}</Badge></div>
                        <Toggle on={m.on} onChange={(v) => (m.type === 'core' ? notify('মূল মডিউল বন্ধ করা যায় না', 'error') : bizUpdate('adm_modules', m.id, { on: v }, { msg: v ? `${m.name} চালু` : `${m.name} বন্ধ — মেনু ও API দুটোই বন্ধ`, audit: `Module ${v ? 'on' : 'off'}`, target: m.name }))} label={m.name} />
                    </Card>
                ))}
            </div>
        </>
    );
}

export function Users() {
    const { adm_adminUsers, bizAdd, bizUpdate } = useStore();
    const [adding, setAdding] = useState(false);
    const roles = ['Super Admin', 'Support', 'Medicine Curator', 'Finance', 'Sales', 'Verification Officer'];
    return (
        <>
            <div className="mb-3 flex justify-end"><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> নতুন অ্যাডমিন</Button></div>
            <DataTable
                rows={adm_adminUsers}
                columns={[
                    { key: 'name', label: 'নাম', render: (u) => <div><div className="font-medium">{u.name}</div><div className="text-xs text-muted">{u.email}</div></div> },
                    { key: 'role', label: 'ভূমিকা', render: (u) => <Badge tone="brand">{u.role}</Badge> },
                    { key: 'active', label: 'চালু', render: (u) => <Toggle on={u.active} onChange={(v) => bizUpdate('adm_adminUsers', u.id, { active: v }, { msg: v ? 'চালু' : 'বন্ধ — সব ডিভাইস থেকে লগআউট', audit: `Admin user ${v ? 'enabled' : 'disabled'}`, target: u.name })} label={u.name} /> },
                ]}
            />
            <FormSheet
                open={adding}
                onClose={() => setAdding(false)}
                title="নতুন অ্যাডমিন"
                fields={[
                    { key: 'name', label: 'নাম', required: true },
                    { key: 'email', label: 'ইমেইল', required: true },
                    { key: 'role', label: 'ভূমিকা (Role)', type: 'select', options: roles, required: true },
                ]}
                onSave={(v) => { bizAdd('adm_adminUsers', { ...v, active: true }, { msg: 'দাওয়াত ইমেইল গেছে — প্রথম লগইনে 2FA চালু করতে হবে', audit: `Admin user added (${v.role})`, prefix: 'AU' }); setAdding(false); }}
            />
        </>
    );
}

export function Gateways() {
    const { adm_gateways, bizUpdate, notify } = useStore();
    return (
        <>
            <Note tone="slate">পাসওয়ার্ড/API key শুধু সার্ভারের গোপন জায়গায় থাকে — এই পেজে কখনো দেখানো বা টাইপ করা হয় না।</Note>
            <div className="mt-3 grid gap-2 md:grid-cols-2">
                {adm_gateways.map((g) => (
                    <Card key={g.id} className="flex items-center gap-3 p-3">
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2"><span className="font-medium">{g.name}</span><Badge>{g.kind}</Badge></div>
                            <div className="text-xs text-muted">{g.detail}</div>
                        </div>
                        <Button variant="ghost" onClick={() => notify(`${g.name}: পরীক্ষা সফল (ডেমো)`)}>পরীক্ষা</Button>
                        <Toggle on={g.on} onChange={(v) => bizUpdate('adm_gateways', g.id, { on: v }, { msg: v ? 'চালু' : 'বন্ধ', audit: `Gateway ${v ? 'on' : 'off'}`, target: g.name })} label={g.name} />
                    </Card>
                ))}
            </div>
        </>
    );
}

export function Audit() {
    const { adm_audit } = useStore();
    return (
        <DataTable
            rows={adm_audit}
            empty="এখনো কোনো কাজের রেকর্ড নেই"
            columns={[
                { key: 'at', label: 'সময়', render: (a) => `${shortDate(a.at)} ${timeOf(a.at)}` },
                { key: 'actor', label: 'কে' },
                { key: 'action', label: 'কী করেছে', render: (a) => <span className="font-medium">{a.action}</span> },
                { key: 'target', label: 'কার ওপর' },
            ]}
        />
    );
}

export function Jobs() {
    const { adm_jobs, bizUpdate } = useStore();
    return (
        <DataTable
            rows={adm_jobs}
            columns={[
                { key: 'name', label: 'সারি (Queue)', render: (j) => <span className="font-mono text-sm">{j.name}</span> },
                { key: 'pending', label: 'অপেক্ষায়', className: 'tabular-nums', render: (j) => fmtNum(j.pending) },
                { key: 'failed', label: 'আটকে গেছে', render: (j) => <span className={j.failed ? 'font-semibold text-rose-600' : ''}>{fmtNum(j.failed)}</span> },
                { key: 'rate', label: 'গতি' },
                { key: 'a', label: 'কাজ', className: 'text-right', render: (j) => <Button variant="ghost" disabled={!j.failed} onClick={() => bizUpdate('adm_jobs', j.id, (x) => ({ failed: 0, pending: x.pending + x.failed, health: 'ok' }), { msg: 'আটকে থাকা কাজ আবার চালু করা হলো', audit: 'Jobs retried', target: j.name })}><RefreshCw className="h-4 w-4" /> আবার চেষ্টা</Button> },
            ]}
        />
    );
}

export function Backups() {
    const { adm_backups, bizAdd, notify } = useStore();
    return (
        <>
            <div className="mb-3 flex flex-wrap justify-end gap-2">
                <Button onClick={() => bizAdd('adm_backups', { at: new Date().toISOString(), size: '2.4 GB', type: 'Manual (full)', status: 'ok' }, { msg: 'ব্যাকআপ শেষ — এনক্রিপ্ট করা, অন্য জায়গায় কপি রাখা হয়েছে', audit: 'Manual backup', prefix: 'BK' })}><HardDrive className="h-4 w-4" /> এখনই ব্যাকআপ</Button>
            </div>
            <DataTable
                rows={adm_backups}
                empty="এখনো কোনো ব্যাকআপ নেই"
                columns={[
                    { key: 'at', label: 'সময়', render: (b) => `${shortDate(b.at)} ${timeOf(b.at)}` },
                    { key: 'type', label: 'ধরন', render: (b) => (b.type === 'Manual (full)' ? 'হাতে (পুরো)' : b.type) },
                    { key: 'size', label: 'সাইজ' },
                    { key: 'status', label: 'অবস্থা', render: (b) => <span className="flex items-center justify-end gap-1 md:justify-start"><StatusBadge status="ok" map={{ ok: { bn: 'ঠিক আছে', en: 'OK', tone: 'green' } }} /><Button variant="ghost" onClick={() => notify('ফেরত আনা (restore) শুধু Super Admin + দ্বিতীয় অনুমোদনে — পরীক্ষার সার্ভারে টেস্ট শুরু')}>ফেরত আনার পরীক্ষা</Button></span> },
                ]}
            />
        </>
    );
}
