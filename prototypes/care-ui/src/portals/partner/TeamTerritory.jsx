// Team & territory — sub-agents with their leads/conversions.

import { useState } from 'react';
import { Plus, MapPinned, Users } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, EmptyState, PageHeader } from '../../ui/kit';
import { fmtNum } from '../../lib/format';
import { FormSheet, Toggle } from '../admin/common';

export default function TeamTerritory() {
    const { ptn_team, ptn_profile, bizAdd, bizUpdate } = useStore();
    const [adding, setAdding] = useState(false);
    return (
        <div>
            <PageHeader title="টিম ও এলাকা" en="Team & territory" subtitle="আপনার সাথে কাজ করা সহকারী এজেন্ট" primary={{ label: 'সহকারী যোগ', icon: Plus, onClick: () => setAdding(true) }} />
            <Card className="mb-4 flex items-center gap-3 p-4">
                <MapPinned className="h-6 w-6 text-brand-700" />
                <div><div className="text-xs text-muted">আপনার এলাকা</div><div className="font-semibold">{ptn_profile.territory}</div></div>
            </Card>
            {ptn_team.length === 0 && <EmptyState icon={Users} title="এখনো কোনো সহকারী নেই" text="আপনার এলাকায় আরও লোক কাজ করলে সহকারী এজেন্ট হিসেবে যোগ করুন।" actionLabel="সহকারী যোগ" onAction={() => setAdding(true)} />}
            <div className="grid gap-3 md:grid-cols-2">
                {ptn_team.map((a) => (
                    <Card key={a.id} className="flex items-center gap-3 p-4">
                        <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800">{a.name[0]}</div>
                        <div className="min-w-0 flex-1">
                            <div className="font-semibold">{a.name}</div>
                            <div className="text-xs text-muted">{a.area} · {a.phone}</div>
                            <div className="mt-1 flex gap-1"><Badge>{fmtNum(a.leads)} লিড</Badge><Badge tone="green">{fmtNum(a.conversions)} টাকা দিয়েছে</Badge></div>
                        </div>
                        <Toggle on={a.active} onChange={(v) => bizUpdate('ptn_team', a.id, { active: v }, v ? 'চালু' : 'বন্ধ — নতুন লিড নিতে পারবে না')} label={a.name} />
                    </Card>
                ))}
            </div>
            <FormSheet
                open={adding}
                onClose={() => setAdding(false)}
                title="নতুন সহকারী এজেন্ট"
                fields={[
                    { key: 'name', label: 'নাম', required: true },
                    { key: 'phone', label: 'মোবাইল', type: 'tel', required: true },
                    { key: 'area', label: 'এলাকা', required: true },
                ]}
                onSave={(v) => { bizAdd('ptn_team', { ...v, leads: 0, conversions: 0, active: true }, { msg: 'সহকারী যোগ হয়েছে — KYC লিংক SMS-এ গেছে', prefix: 'sa' }); setAdding(false); }}
            />
        </div>
    );
}
