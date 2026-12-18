// Marketplace — consultations, orders (shared data), disputes, refunds, commission rules, settlements/payouts.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { platformRateOf } from '../../mock/slices/fees';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, DetailDrawer, LinkButton, PageHeader, Stat, StatusBadge as KitStatus, confirmAsk } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtTime as timeOf, fmtNum, digits } from '../../lib/format';
import { DataTable, FormSheet, KV, ReasonSheet, StatusBadge, useTab } from './common';

const AP = { done: { label: 'শেষ', tone: 'green' }, in: { label: 'চলছে', tone: 'blue' }, waiting: { label: 'অপেক্ষায়', tone: 'amber' }, confirmed: { label: 'নিশ্চিত', tone: 'brand' }, cancelled: { label: 'বাতিল', tone: 'red' } };
const OR = { new: { label: 'নতুন', tone: 'amber' }, confirmed: { label: 'নিশ্চিত', tone: 'blue' }, packed: { label: 'প্যাক হয়েছে', tone: 'blue' }, out: { label: 'পথে', tone: 'violet' }, delivered: { label: 'পৌঁছেছে', tone: 'green' }, cancelled: { label: 'বাতিল', tone: 'red' } };
const MODE = { chamber: 'চেম্বার', video: 'ভিডিও', audio: 'অডিও', online: 'অনলাইন' };

export default function Marketplace() {
    const s = useStore();
    const [tab, setTab] = useTab('consultations');
    return (
        <div>
            <PageHeader title="মার্কেটপ্লেস" en="Marketplace" subtitle="অনলাইন পরামর্শ ও অর্ডার — ডাক্তারের ফি নিয়ে কোনো নিলাম (bidding) নেই" />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'consultations', label: 'পরামর্শ', count: fmtNum(s.appointments.length) },
                    { value: 'orders', label: 'অর্ডার', count: fmtNum(s.orders.length) },
                    { value: 'disputes', label: 'অভিযোগ', count: fmtNum(s.adm_disputes.filter((d) => d.status === 'open').length) },
                    { value: 'refunds', label: 'টাকা ফেরত' },
                    { value: 'commission', label: 'কমিশনের নিয়ম' },
                    { value: 'settlements', label: 'বাকি মেটানো' },
                ]}
            />
            {tab === 'consultations' && <Consultations />}
            {tab === 'orders' && <Orders />}
            {tab === 'disputes' && <Disputes />}
            {tab === 'refunds' && <Refunds />}
            {tab === 'commission' && <Commission />}
            {tab === 'settlements' && <Settlements />}
        </div>
    );
}

function Consultations() {
    const s = useStore();
    const { appointments, doctors, patients } = s;
    // The ONE platform fee snapshotted on each booking (doctor commission OR booker fee); older rows: the doctor's current rate.
    const platformOf = (x) => (x.bookingFee ? (x.bookingFee.commission || 0) + (x.bookingFee.amount || 0) : x.mode !== 'chamber' ? Math.round(x.fee * platformRateOf(s, x.doctorId)) : 0);
    const live = appointments.filter((x) => x.paid && x.status !== 'cancelled');
    const gross = live.reduce((a, x) => a + x.fee, 0);
    const comm = live.reduce((a, x) => a + platformOf(x), 0);
    return (
        <>
            <div className="mb-3 grid grid-cols-3 gap-3">
                <Stat label="মোট" value={fmtNum(appointments.length)} />
                <Stat label="পেইড ফি" value={taka(gross)} />
                <Stat label="প্ল্যাটফর্ম ফি" value={taka(comm)} tone="green" hint="গেটওয়ের খরচ প্ল্যাটফর্মের" />
            </div>
            <DataTable
                rows={[...appointments].sort((a, b) => b.at.localeCompare(a.at))}
                columns={[
                    { key: 'id', label: 'নম্বর', render: (a) => <span className="font-mono text-xs">{a.id}</span> },
                    { key: 'doc', label: 'ডাক্তার', render: (a) => doctors.find((d) => d.id === a.doctorId)?.name },
                    { key: 'pt', label: 'রোগী', render: (a) => patients.find((p) => p.id === a.patientId)?.name },
                    { key: 'mode', label: 'ধরন ও সময়', render: (a) => `${MODE[a.mode] || a.mode} · ${shortDate(a.at)} ${timeOf(a.at)}` },
                    { key: 'fee', label: 'ফি', render: (a) => <span>{taka(a.fee)} {!a.paid && <Badge tone="amber">বাকি</Badge>}</span> },
                    { key: 'status', label: 'অবস্থা', render: (a) => <StatusBadge map={AP} value={a.status} /> },
                ]}
            />
        </>
    );
}

function Orders() {
    const { orders, patients, networkPharmacies, medicineById } = useStore();
    return (
        <DataTable
            rows={orders}
            columns={[
                { key: 'id', label: 'অর্ডার', render: (o) => <span className="font-mono text-xs">{o.id}</span> },
                { key: 'pt', label: 'রোগী', render: (o) => patients.find((p) => p.id === o.patientId)?.name },
                { key: 'ph', label: 'ফার্মেসি', render: (o) => networkPharmacies.find((p) => p.id === o.pharmacyId)?.name || o.pharmacyId },
                { key: 'lines', label: 'আইটেম', render: (o) => o.lines.map((l) => medicineById(l.medicineId)?.brand).filter(Boolean).join(', '), hideMobile: true },
                { key: 'pay', label: 'পেমেন্ট', render: (o) => `${o.payment} · ${o.delivery}` },
                { key: 'status', label: 'অবস্থা', render: (o) => <StatusBadge map={OR} value={o.status} /> },
            ]}
        />
    );
}

const DISPUTE = { open: { label: 'খোলা', tone: 'red' }, resolved: { label: 'সমাধান হয়েছে', tone: 'green' } };

function Disputes() {
    const { adm_disputes, bizUpdate, bizAdd } = useStore();
    const [open, setOpen] = useState(null);
    const [rejecting, setRejecting] = useState(null);
    const d = adm_disputes.find((x) => x.id === open);
    return (
        <>
            <DataTable
                rows={adm_disputes}
                onRow={(r) => setOpen(r.id)}
                columns={[
                    { key: 'id', label: 'নম্বর', render: (x) => <span className="font-mono text-xs">{x.id} · {x.ref}</span> },
                    { key: 'party', label: 'পক্ষ' },
                    { key: 'issue', label: 'অভিযোগ', hideMobile: true },
                    { key: 'amount', label: 'টাকা', render: (x) => taka(x.amount) },
                    { key: 'status', label: 'অবস্থা', render: (x) => <StatusBadge map={DISPUTE} value={x.status} /> },
                ]}
            />
            <DetailDrawer
                open={!!d}
                onClose={() => setOpen(null)}
                title={`অভিযোগ ${d?.id || ''}`}
                subtitle={d?.party}
                badges={d ? [{ tone: d.status === 'open' ? 'red' : 'green', label: DISPUTE[d.status]?.label || d.status }, d.resolution && { tone: 'green', label: `সমাধান: ${d.resolution}` }] : null}
                actions={
                    d?.status === 'open'
                        ? [
                              // closes the drawer first — the reason Modal never stacks on it
                              { label: 'অভিযোগ খারিজ', variant: 'outline', onClick: () => { setOpen(null); setRejecting(d); } },
                              {
                                  label: 'টাকা ফেরত দিন',
                                  variant: 'primary',
                                  onClick: async () => {
                                      if (!(await confirmAsk({ title: `${taka(d.amount)} ফেরত দেবেন?`, body: `${d.party.split(' ↔ ')[0]} — bKash-এ ফেরতের লিস্টে যাবে।`, confirmText: 'হ্যাঁ, ফেরত দিন' }))) return;
                                      bizUpdate('adm_disputes', d.id, { status: 'resolved', resolution: `পূর্ণ refund ${taka(d.amount)}` }, { audit: 'Dispute resolved with refund', target: d.id });
                                      bizAdd('adm_refunds', { ref: d.ref, to: d.party.split(' ↔ ')[0], amount: d.amount, method: 'bKash', reason: d.issue, status: 'pending' }, { msg: 'ফেরতের লিস্টে গেছে', prefix: 'RFD' });
                                      setOpen(null);
                                  },
                              },
                          ]
                        : null
                }
                sections={
                    d
                        ? [
                              { key: 'kv', content: <dl><KV k="ধরন" v={d.type} /><KV k="রেফারেন্স" v={d.ref} /><KV k="পক্ষ" v={d.party} /><KV k="টাকা" v={taka(d.amount)} /><KV k="তারিখ" v={shortDate(d.at)} /></dl> },
                              { key: 'issue', title: 'অভিযোগ', content: <div className="rounded-2xl bg-slate-50 p-3 text-sm">{d.issue}</div> },
                          ]
                        : []
                }
            />
            <ReasonSheet
                open={!!rejecting}
                onClose={() => setRejecting(null)}
                title="অভিযোগ খারিজ"
                presets={['প্রমাণ পাওয়া যায়নি', 'সেবা দেওয়া হয়েছে (call log)', 'নীতিমালার বাইরে']}
                onSubmit={(r) => { bizUpdate('adm_disputes', rejecting.id, { status: 'resolved', resolution: `খারিজ: ${r}` }, { msg: 'দুই পক্ষকে জানানো হয়েছে', audit: 'Dispute rejected', target: rejecting.id }); setRejecting(null); setOpen(null); }}
            />
        </>
    );
}

function Refunds() {
    const { adm_refunds, bizUpdate } = useStore();
    return (
        <DataTable
            rows={adm_refunds}
            columns={[
                { key: 'id', label: 'নম্বর', render: (r) => <span className="font-mono text-xs">{r.id} · {r.ref}</span> },
                { key: 'to', label: 'কাকে' },
                { key: 'amount', label: 'টাকা', render: (r) => taka(r.amount) },
                { key: 'reason', label: 'কারণ', hideMobile: true },
                { key: 'status', label: 'অবস্থা', render: (r) => (r.status === 'pending' ? <Button variant="outline" onClick={() => bizUpdate('adm_refunds', r.id, { status: 'done' }, { msg: `${r.method}-এ ${taka(r.amount)} ফেরত গেছে`, audit: 'Refund processed', target: r.id })}>ফেরত পাঠান</Button> : <KitStatus status="refunded" />) },
            ]}
        />
    );
}

function Commission() {
    const { adm_commissionRules, bizUpdate } = useStore();
    const [edit, setEdit] = useState(null);
    return (
        <>
            <Card className="mb-3 p-3 text-sm">
                ডাক্তার বুকিংয়ের কমিশন ও বুকিং ফি এখন এক জায়গায় —{' '}
                <LinkButton to="/admin/fees" className="-my-2 px-1 underline">ফি ও প্ল্যান</LinkButton>। এখানে বাকি নিয়মগুলো।
            </Card>
            <DataTable
                rows={adm_commissionRules}
                columns={[
                    { key: 'scope', label: 'কোথায়', render: (r) => <span className="font-medium">{r.scope}</span> },
                    { key: 'rate', label: 'হার', render: (r) => `${digits(r.rate)}%` },
                    { key: 'base', label: 'কিসের ওপর' },
                    { key: 'payer', label: 'কে দেবে' },
                    { key: 'e', label: 'কাজ', className: 'text-right', render: (r) => <Button variant="ghost" onClick={() => setEdit(r)}><Pencil className="h-4 w-4" /> বদলান</Button> },
                ]}
            />
            <FormSheet
                open={!!edit}
                onClose={() => setEdit(null)}
                title={edit?.scope}
                initial={edit || {}}
                fields={[{ key: 'rate', label: 'হার (%)', type: 'number', required: true }, { key: 'payer', label: 'কে দেবে', type: 'select', options: ['ডাক্তার', 'ফার্মেসি', 'রোগী', 'প্ল্যাটফর্ম'] }]}
                onSave={(v) => { bizUpdate('adm_commissionRules', edit.id, v, { msg: 'কমিশনের নিয়ম আপডেট — নতুন লেনদেন থেকে চালু', audit: `Commission ${v.rate}%`, target: edit.scope }); setEdit(null); }}
            />
        </>
    );
}

function Settlements() {
    const { adm_settlements, bizUpdate } = useStore();
    return (
        <DataTable
            rows={adm_settlements}
            columns={[
                { key: 'payee', label: 'কে পাবে', render: (r) => <div><div className="font-medium">{r.payee}</div><div className="text-xs text-muted">{r.period}</div></div> },
                { key: 'gross', label: 'মোট', render: (r) => taka(r.gross) },
                { key: 'commission', label: 'কমিশন', render: (r) => taka(r.commission) },
                { key: 'net', label: 'হাতে পাবে', render: (r) => <b>{taka(r.net)}</b> },
                { key: 'status', label: 'অবস্থা', render: (r) => (r.status === 'pending' ? <Button variant="outline" onClick={() => bizUpdate('adm_settlements', r.id, { status: 'paid' }, { msg: `${r.method}-এ টাকা পাঠানো হয়েছে`, audit: 'Settlement paid', target: r.payee })}>পাঠান ({r.method})</Button> : <KitStatus status="paid" />) },
            ]}
        />
    );
}
