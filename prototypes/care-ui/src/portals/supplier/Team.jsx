// Team — MR / Sales Rep / Zone Manager, territory, MR visit log with add visit.

import { useState } from 'react';
import { Plus, MapPinned, ClipboardList } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, EmptyState, Field, FormDrawer, FormPopover, Input, PageHeader, Select, SectionTitle } from '../../ui/kit';
import { fmtDate as shortDate, fmtTime as timeOf, fmtNum, lx } from '../../lib/format';
import { FormSheet } from '../admin/common';
import Targets from './Targets';

export const ROLE_BN = { 'MR / Sales Rep': 'MR / সেলস', 'Zone Manager': 'এলাকা ম্যানেজার', 'Delivery Man': 'ডেলিভারি', Delivery: 'ডেলিভারি', Accounts: 'হিসাবরক্ষক' };
export const ROLE_EN = { 'MR / Sales Rep': 'MR / Sales', 'Zone Manager': 'Zone manager', 'Delivery Man': 'Delivery', Delivery: 'Delivery', Accounts: 'Accounts' };
/** Role name in the current language (falls back to the stored role). */
export const roleName = (r) => lx(ROLE_BN[r], ROLE_EN[r]) || r;

export default function Team() {
    const { supplierTeam, sup_visits, supplierOutletBook, bizAdd, bizUpdate, sup_addVisit, L } = useStore();
    const [adding, setAdding] = useState(false);
    const [territory, setTerritory] = useState(null);
    const [visit, setVisit] = useState(null);

    const mrs = supplierTeam.filter((m) => m.role !== 'Zone Manager');

    return (
        <div>
            <PageHeader
                title="টিম ও ভিজিট"
                en="Team"
                subtitle={L('MR, সেলস ও ডেলিভারির লোক — কে কোন এলাকায়, আজ কত দোকানে গেছে', 'MR, sales and delivery staff — who covers which area, shops visited today')}
                actions={<Button variant="outline" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> {L('সদস্য', 'Member')}</Button>}
                primary={<Button onClick={() => setVisit({ mrId: mrs[0]?.id || '', outlet: '', note: '', order: '' })}><ClipboardList className="h-4 w-4" /> {L('ভিজিট লিখুন', 'Log visit')}</Button>}
            />
            <Targets />
            <div className="grid gap-3 md:grid-cols-3">
                {supplierTeam.map((m) => (
                    <Card key={m.id} className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800">{m.name[0]}</div>
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold">{m.name}</div>
                                <Badge tone={m.role === 'Zone Manager' ? 'violet' : 'brand'}>{roleName(m.role)}</Badge>
                            </div>
                        </div>
                        <FormPopover
                            title={L(`এলাকা — ${m.name}`, `Area — ${m.name}`)}
                            onOpenChange={(o) => o && setTerritory(m.territory || '')}
                            saveDisabled={!String(territory || '').trim()}
                            onSave={() => bizUpdate('supplierTeam', m.id, { territory: territory.trim() }, L('এলাকা আপডেট হয়েছে', 'Area updated'))}
                            trigger={({ ref, props }) => (
                                <button ref={ref} {...props} type="button" aria-label={L(`${m.name}-এর এলাকা বদলান`, `Change area of ${m.name}`)} className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-xl bg-slate-50 px-3 text-left text-sm hover:bg-slate-100">
                                    <MapPinned className="h-4 w-4 shrink-0 text-slate-500" /> {m.territory}
                                </button>
                            )}
                        >
                            <Field label={L('এলাকা *', 'Area *')}><Input autoFocus data-autofocus value={territory || ''} onChange={(e) => setTerritory(e.target.value)} /></Field>
                        </FormPopover>
                        <div className="mt-2 grid grid-cols-2 gap-2 text-center text-sm">
                            <div className="rounded-xl bg-slate-50 p-2"><div className="text-xs text-muted">{L('আজ ভিজিট', 'Visits today')}</div><b>{fmtNum(m.visitsToday)}</b></div>
                            <div className="rounded-xl bg-slate-50 p-2"><div className="text-xs text-muted">{L('আজ অর্ডার', 'Orders today')}</div><b>{fmtNum(m.ordersToday)}</b></div>
                        </div>
                    </Card>
                ))}
            </div>

            <SectionTitle><span className="mt-5 block">{L('দোকান ভিজিটের খাতা', 'Shop visit log')}</span></SectionTitle>
            {sup_visits.length === 0 && <EmptyState compact icon={ClipboardList} title={L('এখনো কোনো ভিজিট লেখা হয়নি', 'No visits logged yet')} text={L('MR দোকানে গেলে “ভিজিট লিখুন” চাপুন — কী কথা হলো, অর্ডার হলো কিনা।', 'When an MR visits a shop, tap “Log visit” — what was said, any order.')} />}
            <div className="space-y-2">
                {sup_visits.map((v) => (
                    <Card key={v.id} className="p-3.5">
                        <div className="flex justify-between gap-2 text-sm">
                            <span className="font-medium">{v.outlet}</span>
                            <span className="text-xs text-muted">{shortDate(v.at)} {timeOf(v.at)}</span>
                        </div>
                        <div className="text-xs text-muted">{supplierTeam.find((m) => m.id === v.mrId)?.name}</div>
                        <div className="mt-1 text-sm">{v.note}</div>
                        {v.order && <Badge tone="green" className="mt-1">{L('অর্ডার', 'Order')}: {v.order}</Badge>}
                    </Card>
                ))}
            </div>

            <FormSheet
                open={adding}
                onClose={() => setAdding(false)}
                title={L('নতুন টিম সদস্য', 'New team member')}
                fields={[
                    { key: 'name', label: L('নাম', 'Name'), required: true },
                    { key: 'phone', label: L('মোবাইল', 'Mobile'), type: 'tel', required: true, hint: L('লগইন লিংক SMS-এ যাবে', 'Login link goes by SMS') },
                    { key: 'role', label: L('কাজ', 'Role'), type: 'select', options: Object.keys(ROLE_BN).map((value) => ({ value, label: roleName(value) })), required: true },
                    { key: 'territory', label: L('এলাকা', 'Area'), required: true, placeholder: L('যেমন পল্লবী, মিরপুর ১২', 'e.g. Pallabi, Mirpur 12') },
                ]}
                onSave={(v) => { bizAdd('supplierTeam', { ...v, visitsToday: 0, ordersToday: 0 }, { msg: L('সদস্য যোগ — অ্যাপ লিংক SMS-এ গেছে', 'Member added — app link sent by SMS'), prefix: 'mr' }); setAdding(false); }}
            />
            <FormDrawer
                open={!!visit}
                onClose={() => setVisit(null)}
                title={L('দোকান ভিজিট লগ', 'Shop visit log')}
                dirty={!!(visit?.outlet || visit?.note || visit?.order)}
                saveDisabled={!visit?.mrId || !visit?.outlet || !visit?.note}
                onSave={() => sup_addVisit(visit)}
            >
                {visit && (
                    <div className="space-y-3">
                        <Field label="MR">
                            <Select value={visit.mrId} onChange={(e) => setVisit({ ...visit, mrId: e.target.value })}>
                                {mrs.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                            </Select>
                        </Field>
                        <Field label={L('দোকান', 'Shop')}>
                            <Select value={visit.outlet} onChange={(e) => setVisit({ ...visit, outlet: e.target.value })}>
                                <option value="">{L('— বাছুন —', '— Choose —')}</option>
                                {supplierOutletBook.map((o) => <option key={o.id} value={o.name}>{o.name} · {o.area}</option>)}
                            </Select>
                        </Field>
                        <Field label={L('নোট', 'Note')}><Input value={visit.note} onChange={(e) => setVisit({ ...visit, note: e.target.value })} placeholder={L('কী কথা হলো', 'What was said')} /></Field>
                        <Field label={L('অর্ডার (ঐচ্ছিক)', 'Order (optional)')}><Input value={visit.order} onChange={(e) => setVisit({ ...visit, order: e.target.value })} placeholder={L('যেমন Napa 10 Box', 'e.g. Napa 10 Box')} /></Field>
                    </div>
                )}
            </FormDrawer>
        </div>
    );
}
