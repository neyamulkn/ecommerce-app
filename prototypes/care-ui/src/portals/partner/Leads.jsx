// Leads — add pharmacy/doctor lead with visit note; pipeline Discovered → Contacted → Demo → Trial → Paid.

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Phone, Store, Stethoscope, MessageSquarePlus, ChevronRight, UserPlus, Hourglass, Wallet } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, ChipTabs, DetailDrawer, EmptyState, Field, Input, PageHeader, StatusBadge } from '../../ui/kit';
import { fmtDate, fmtTime, fmtNum, daysFromNow } from '../../lib/format';
import { FormSheet, Note, Pipeline } from '../admin/common';
import { STEPS, STEP_STATUS } from './util';

export default function Leads() {
    const { ptn_leads: leads, ptn_addLead, ptn_addNote, ptn_setLeadStatus, bizUpdate } = useStore();
    const [params, setParams] = useSearchParams();
    const tab = params.get('tab') || 'all';
    const adding = params.get('add') === '1';
    const openId = params.get('open');
    const [note, setNote] = useState('');

    const setParam = (k, v) => setParams((p) => { const n = new URLSearchParams(p); v == null ? n.delete(k) : n.set(k, v); return n; }, { replace: true });
    const lead = leads.find((l) => l.id === openId);
    const rows = leads.filter((l) => tab === 'all' || l.status === tab);
    const stepLabel = STEPS.find((s) => s.value === tab)?.label;

    return (
        <div>
            <PageHeader title="লিড" en="Leads" subtitle="দোকানে গিয়ে সাথে সাথে লিড ও ভিজিটের কথা লিখে রাখুন" primary={{ label: 'নতুন লিড', icon: Plus, onClick: () => setParam('add', '1') }} />
            <HowItWorks
                id="partner-leads"
                steps={[
                    { icon: Store, t: 'দোকান খুঁজে পেলাম' },
                    { icon: Phone, t: 'কথা ও ডেমো' },
                    { icon: Hourglass, t: 'ট্রায়ালে' },
                    { icon: Wallet, t: 'টাকা দিয়েছে' },
                ]}
                note="ট্রায়ালে কমিশন নেই — দোকান টাকা দিলে নিজে থেকেই “টাকা দিয়েছে” হয়, তখন কমিশন"
            />
            <ChipTabs
                value={tab}
                onChange={(v) => setParam('tab', v)}
                max={6}
                items={[{ value: 'all', label: 'সব', count: fmtNum(leads.length) }, ...STEPS.map((s) => ({ value: s.value, label: s.label, count: fmtNum(leads.filter((l) => l.status === s.value).length) }))]}
            />

            {rows.length === 0 && (
                <EmptyState
                    icon={UserPlus}
                    title={tab === 'all' ? 'এখনো কোনো লিড নেই' : `“${stepLabel}” ধাপে কোনো লিড নেই`}
                    text="নতুন দোকান বা ডাক্তারের সাথে দেখা হলে লিড যোগ করুন — নাম, মোবাইল আর কী কথা হলো।"
                    actionLabel="নতুন লিড"
                    onAction={() => setParam('add', '1')}
                />
            )}
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {rows.map((l) => (
                    <button key={l.id} type="button" className="rounded-2xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500" onClick={() => setParam('open', l.id)}>
                        <Card className="h-full min-h-16 p-3.5 transition hover:border-brand-500">
                            <div className="flex items-start gap-3">
                                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100">{l.kind === 'doctor' ? <Stethoscope className="h-5 w-5 text-violet-600" /> : <Store className="h-5 w-5 text-brand-700" />}</div>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-semibold">{l.name}</div>
                                    <div className="truncate text-xs text-muted">{l.area} · {l.phone}</div>
                                </div>
                                <StatusBadge status={l.status} map={STEP_STATUS} />
                                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                            </div>
                            {l.notes?.length > 0 && <div className="mt-2 truncate text-sm text-slate-600">“{l.notes[l.notes.length - 1].text}”</div>}
                        </Card>
                    </button>
                ))}
            </div>

            <DetailDrawer
                open={!!lead}
                onClose={() => { setNote(''); setParam('open', null); }}
                title={lead?.name}
                subtitle={lead?.area}
                dirty={!!note.trim()}
                dirtyText="নোট এখনো যোগ হয়নি — বন্ধ করলে মুছে যাবে।"
                badges={
                    lead && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={lead.kind === 'doctor' ? 'violet' : 'brand'}>{lead.kind === 'doctor' ? 'ডাক্তার / সেবাদাতা' : 'ফার্মেসি'}</Badge>
                            {lead.owner && lead.owner !== '—' && <span className="text-sm">{lead.owner}</span>}
                            <a href={`tel:${lead.phone}`} className="flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm text-brand-700 hover:bg-brand-50"><Phone className="h-4 w-4" /> {lead.phone}</a>
                        </div>
                    )
                }
            >
                {lead && (
                    <div className="space-y-4">
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">কোন ধাপে আছে (চাপ দিয়ে বদলান)</div>
                            <Pipeline steps={STEPS} value={lead.status} onPick={(v) => v !== lead.status && ptn_setLeadStatus(lead.id, v)} />
                            {lead.status === 'trial' && <p className="mt-1.5 text-xs text-muted">আসল অ্যাপে ফার্মেসি টাকা দিলে নিজে থেকেই “টাকা দিয়েছে” হবে; তখনই কমিশন তৈরি হবে।</p>}
                        </div>
                        <Field label="পরের ভিজিট" hint={lead.nextVisit ? `দিন: ${fmtDate(lead.nextVisit)}` : undefined}>
                            <Input type="date" value={lead.nextVisit || ''} onChange={(e) => bizUpdate('ptn_leads', lead.id, { nextVisit: e.target.value }, 'ভিজিটের তারিখ সেভ হয়েছে')} />
                        </Field>
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">ভিজিটের নোট</div>
                            {(lead.notes || []).length === 0 && <div className="text-sm text-muted">এখনো নোট নেই</div>}
                            <div className="space-y-2">
                                {[...(lead.notes || [])].reverse().map((n, i) => (
                                    <div key={i} className="rounded-xl bg-slate-50 p-2.5 text-sm">
                                        <div className="text-xs text-muted">{fmtDate(n.at)} {fmtTime(n.at)}</div>
                                        {n.text}
                                    </div>
                                ))}
                            </div>
                            <div className="mt-2 flex gap-2">
                                <Input value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && note.trim()) { ptn_addNote(lead.id, note.trim()); setNote(''); } }} placeholder="আজ কী কথা হলো…" aria-label="নতুন নোট" />
                                <Button size="icon" disabled={!note.trim()} onClick={() => { ptn_addNote(lead.id, note.trim()); setNote(''); }} aria-label="নোট যোগ করুন"><MessageSquarePlus className="h-4 w-4" /></Button>
                            </div>
                        </div>
                        {lead.kind === 'doctor' && <Note tone="slate">পল্লী চিকিৎসক হলে: রোগীর কেস ও রেফারেল চালাতে পারবেন, প্রেসক্রিপশন দিতে পারবেন না।</Note>}
                    </div>
                )}
            </DetailDrawer>

            <FormSheet
                open={adding}
                onClose={() => setParam('add', null)}
                title="নতুন লিড"
                // Same bazaar as the last lead (a partner walks one market a day) — one field less to type.
                initial={{ kind: 'pharmacy', area: [...leads].sort((a, b) => String(b.at).localeCompare(String(a.at)))[0]?.area || '' }}
                fields={[
                    { key: 'kind', label: 'ধরন', type: 'select', options: [{ value: 'pharmacy', label: 'ফার্মেসি' }, { value: 'doctor', label: 'ডাক্তার / পল্লী চিকিৎসক' }], required: true },
                    { key: 'name', label: 'নাম', required: true, placeholder: 'যেমন বিসমিল্লাহ ফার্মেসি' },
                    { key: 'owner', label: 'মালিক / যোগাযোগ', placeholder: 'যেমন করিম সাহেব' },
                    { key: 'phone', label: 'মোবাইল', type: 'tel', required: true, placeholder: 'যেমন 01712345678' },
                    { key: 'area', label: 'এলাকা / বাজার', required: true, placeholder: 'যেমন মিরপুর ১০ বাজার' },
                    { key: 'note', label: 'ভিজিটের নোট', type: 'textarea', placeholder: 'কী সফটওয়্যার/খাতা ব্যবহার করে, আগ্রহ কেমন' },
                ]}
                onSave={(v) => {
                    // No visit date given → come back in 3 days (shows in হোম → আজকের কাজ that day), so no lead is forgotten.
                    const id = ptn_addLead({ ...v, status: v.note ? 'contacted' : 'discovered', nextVisit: v.nextVisit || daysFromNow(3) });
                    setParams({ open: id }, { replace: true });
                }}
            />
        </div>
    );
}
