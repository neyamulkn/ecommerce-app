// Support — tickets (reply / resolve), announcements, onboarding tasks.

import { useState } from 'react';
import { Plus, Send, Check, Megaphone } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, DetailDrawer, EmptyState, Input, LinkButton, PageHeader, StatusBadge as KitStatus } from '../../ui/kit';
import { fmtDate as shortDate, fmtTime as timeOf, fmtNum, cx } from '../../lib/format';
import { DataTable, FormSheet, StatusBadge, useTab } from './common';

const TK = { open: { label: 'খোলা', tone: 'red' }, pending: { label: 'উত্তর দেওয়া হয়েছে', tone: 'amber' }, resolved: { label: 'সমাধান হয়েছে', tone: 'green' } };
const PR = { high: { label: 'বেশি জরুরি', tone: 'red' }, medium: { label: 'মাঝারি', tone: 'amber' }, low: { label: 'কম', tone: 'slate' } };
const TASKS = { catalog: 'ওষুধের লিস্ট', stock: 'শুরুর স্টক', staff: 'কর্মী', supplier: 'সাপ্লায়ার', firstSale: 'প্রথম বিক্রি', printer: 'প্রিন্টার' };

export default function Support() {
    const { adm_tickets } = useStore();
    const [tab, setTab] = useTab('tickets');
    return (
        <div>
            <PageHeader title="সাপোর্ট" en="Support" subtitle="অভিযোগ/প্রশ্ন, ঘোষণা আর নতুন ফার্মেসির সেটআপ" />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'tickets', label: 'টিকিট', count: fmtNum(adm_tickets.filter((t) => t.status !== 'resolved').length) },
                    { value: 'announcements', label: 'ঘোষণা' },
                    { value: 'onboarding', label: 'সেটআপের কাজ' },
                ]}
            />
            {tab === 'tickets' && <Tickets />}
            {tab === 'announcements' && <Announcements />}
            {tab === 'onboarding' && <Onboarding />}
        </div>
    );
}

function Tickets() {
    const { adm_tickets, adm_pharmacies, bizUpdate } = useStore();
    const [open, setOpen] = useState(null);
    const [reply, setReply] = useState('');
    const t = adm_tickets.find((x) => x.id === open);
    const ph = t && adm_pharmacies.find((p) => p.name === t.org);
    const send = () => {
        bizUpdate('adm_tickets', t.id, (x) => ({ status: 'pending', messages: [...x.messages, { by: 'Support', at: new Date().toISOString(), text: reply }] }), 'উত্তর পাঠানো হয়েছে (অ্যাপ + SMS)');
        setReply('');
    };
    return (
        <>
            <DataTable
                rows={adm_tickets}
                onRow={(r) => setOpen(r.id)}
                empty={{ icon: Check, title: 'কোনো টিকিট নেই', text: 'ফার্মেসি বা ডাক্তার সাহায্য চাইলে এখানে আসবে।' }}
                columns={[
                    { key: 'subject', label: 'বিষয়', render: (r) => <div><div className="font-medium">{r.subject}</div><div className="text-xs text-muted">{r.id} · {r.org}</div></div> },
                    { key: 'priority', label: 'জরুরি কতটা', render: (r) => <StatusBadge map={PR} value={r.priority} /> },
                    { key: 'at', label: 'সময়', render: (r) => `${shortDate(r.at)} ${timeOf(r.at)}`, hideMobile: true },
                    { key: 'status', label: 'অবস্থা', render: (r) => <StatusBadge map={TK} value={r.status} /> },
                ]}
            />
            <DetailDrawer
                open={!!t}
                onClose={() => setOpen(null)}
                title={t?.subject}
                subtitle={t ? `${t.id} · ${t.org}` : ''}
                dirty={!!reply.trim()}
                dirtyText="উত্তর এখনো পাঠানো হয়নি — বন্ধ করলে মুছে যাবে।"
                badges={t ? <><StatusBadge map={TK} value={t.status} /><StatusBadge map={PR} value={t.priority} /><Badge>{t.org}</Badge></> : null}
                actions={
                    t && t.status !== 'resolved' && (
                        <div className="flex gap-2">
                            <Input value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && reply.trim() && send()} placeholder="উত্তর লিখুন…" aria-label="উত্তর" />
                            <Button size="icon" disabled={!reply.trim()} onClick={send} aria-label="পাঠান" title="পাঠান"><Send className="h-4 w-4" /></Button>
                            <Button variant="outline" onClick={() => { bizUpdate('adm_tickets', t.id, { status: 'resolved' }, { msg: 'টিকিট সমাধান হয়েছে', audit: 'Ticket resolved', target: t.id }); setReply(''); setOpen(null); }}><Check className="h-4 w-4" /> সমাধান</Button>
                        </div>
                    )
                }
            >
                {t && (
                    <div className="space-y-3">
                        {t.messages.length === 0 && <EmptyState compact tone="slate" title="এখনো কোনো মেসেজ নেই" />}
                        {t.messages.map((m, i) => (
                            <div key={i} className={cx('max-w-[85%] rounded-2xl p-3 text-sm', m.by === 'Support' ? 'ml-auto bg-brand-50' : 'bg-slate-100')}>
                                <div className="text-xs text-muted">{m.by === 'Support' ? 'সাপোর্ট' : m.by} · {timeOf(m.at)}</div>
                                {m.text}
                            </div>
                        ))}
                        {ph && <LinkButton to={`/admin/orgs?tab=pharmacies&open=${ph.id}`} arrow>ফার্মেসির প্রোফাইল / দেখার অনুমতি</LinkButton>}
                    </div>
                )}
            </DetailDrawer>
        </>
    );
}

function Announcements() {
    const { adm_announcements, bizAdd, bizUpdate } = useStore();
    const [adding, setAdding] = useState(false);
    return (
        <>
            <div className="mb-3 flex justify-end"><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> নতুন ঘোষণা</Button></div>
            {adm_announcements.length === 0 && <EmptyState icon={Megaphone} title="এখনো কোনো ঘোষণা নেই" text="নতুন ফিচার বা বন্ধের খবর সবাইকে একসাথে জানান।" />}
            <div className="space-y-2">
                {adm_announcements.map((a) => (
                    <Card key={a.id} className="flex items-center gap-3 p-3.5">
                        <Megaphone className="h-5 w-5 shrink-0 text-brand-700" />
                        <div className="min-w-0 flex-1">
                            <div className="font-medium">{a.title}</div>
                            <div className="text-xs text-muted">{a.audience} · {shortDate(a.at)}</div>
                        </div>
                        {a.status === 'draft' ? (
                            <Button variant="outline" onClick={() => bizUpdate('adm_announcements', a.id, { status: 'published', at: new Date().toISOString() }, { msg: 'প্রকাশ হয়েছে — ড্যাশবোর্ড ব্যানার ও নোটিফিকেশনে দেখাবে', audit: 'Announcement published', target: a.title })}>প্রকাশ করুন</Button>
                        ) : (
                            <KitStatus status="published" map={{ published: { bn: 'প্রকাশিত', en: 'Published', tone: 'green' } }} />
                        )}
                    </Card>
                ))}
            </div>
            <FormSheet
                open={adding}
                onClose={() => setAdding(false)}
                title="নতুন ঘোষণা"
                fields={[
                    { key: 'title', label: 'শিরোনাম', required: true },
                    { key: 'audience', label: 'কারা দেখবে', type: 'select', options: ['সব ফার্মেসি', 'Pro/Enterprise', 'সব সাপ্লায়ার', 'সব ডাক্তার', 'Partners'], required: true },
                ]}
                onSave={(v) => { bizAdd('adm_announcements', { ...v, at: new Date().toISOString(), status: 'draft' }, { msg: 'খসড়া সেভ হয়েছে', prefix: 'AN' }); setAdding(false); }}
            />
        </>
    );
}

function Onboarding() {
    const { adm_onboarding, bizUpdate } = useStore();
    if (!adm_onboarding.length) return <EmptyState icon={Check} title="সেটআপের কোনো কাজ বাকি নেই" text="নতুন ফার্মেসি যোগ দিলে তাদের সেটআপের লিস্ট এখানে আসবে।" />;
    return (
        <div className="grid gap-3 lg:grid-cols-3">
            {adm_onboarding.map((o) => {
                const done = Object.values(o.tasks).filter(Boolean).length;
                const total = Object.keys(o.tasks).length;
                return (
                    <Card key={o.id} className="p-4">
                        <div className="flex items-center justify-between"><div className="font-semibold">{o.org}</div><Badge tone={done === total ? 'green' : 'amber'}>{fmtNum(done)}/{fmtNum(total)}</Badge></div>
                        <div className="text-xs text-muted">দায়িত্বে: {o.owner}</div>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-brand-600" style={{ width: `${(done / total) * 100}%` }} /></div>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            {Object.entries(o.tasks).map(([k, v]) => (
                                <button key={k} type="button" aria-pressed={v} onClick={() => bizUpdate('adm_onboarding', o.id, (x) => ({ tasks: { ...x.tasks, [k]: !v } }), v ? '' : `${TASKS[k]} ✓`)} className={cx('flex min-h-11 items-center gap-2 rounded-xl px-3 text-left text-sm ring-1', v ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-white ring-line')}>
                                    <Check className={cx('h-4 w-4 shrink-0', v ? 'opacity-100' : 'opacity-20')} /> {TASKS[k]}
                                </button>
                            ))}
                        </div>
                    </Card>
                );
            })}
        </div>
    );
}
