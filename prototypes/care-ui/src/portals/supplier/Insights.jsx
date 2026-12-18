// Demand Insights — paid add-on teaser: zone-wise demand bars, top requested medicines.

import { Lock, Sparkles } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, PageHeader, SectionTitle } from '../../ui/kit';
import { cx, fmtNum } from '../../lib/format';
import { Bars } from '../admin/common';
import { visibleRequests } from './util';

export default function Insights() {
    const s = useStore();
    const { sup_demandZones, sup_insightsTrial, bizSet, medicineById, L } = s;
    const counts = {};
    for (const r of visibleRequests(s)) for (const l of r.lines) counts[l.medicineId] = (counts[l.medicineId] || 0) + l.qty;
    const top = Object.entries(counts).map(([id, value]) => ({ label: medicineById(Number(id))?.brand || id, value })).sort((a, b) => b.value - a.value);
    const locked = !sup_insightsTrial;

    return (
        <div>
            <PageHeader title="চাহিদার বিশ্লেষণ" en="Demand insights" subtitle={L('কোন এলাকায় কোন ওষুধ বেশি চাওয়া হচ্ছে', 'Which medicine is asked for most in which area')} actions={<Badge tone="violet">{L('Pro অ্যাড-অন · ৳১,৫০০/মাস', 'Pro add-on · ৳1,500/month')}</Badge>} />
            {locked && (
                <div data-tour="sup-insights" className="mb-4 rounded-2xl bg-violet-50 p-4 ring-1 ring-violet-200">
                    <div className="flex items-start gap-3">
                        <Sparkles className="h-6 w-6 shrink-0 text-violet-600" />
                        <div className="flex-1">
                            <div className="font-semibold">{L('কোন এলাকায় কোন ওষুধের চাহিদা — আগে থেকে জানুন', 'Know ahead which medicine each area needs')}</div>
                            <p className="mt-1 text-sm text-violet-900">{L('যে চাহিদা আপনি হাতছাড়া করেছেন, কোন দোকান নিয়মিত কোথা থেকে কেনে, এলাকা অনুযায়ী ধারা।', 'Demand you missed, where each shop usually buys, trends by area.')}</p>
                            <Button className="mt-3" onClick={() => bizSet('sup_insightsTrial', true, L('৩০ দিনের ফ্রি ট্রায়াল চালু (৫+ সংযুক্ত ফার্মেসির পুরস্কার)', '30-day free trial on (reward for 5+ linked pharmacies)'))}>{L('৩০ দিন ফ্রি চালু করুন', 'Start 30 days free')}</Button>
                        </div>
                    </div>
                </div>
            )}
            <div data-tour="sup-insights-grid" className={cx('grid gap-4 lg:grid-cols-2', locked && 'pointer-events-none select-none')}>
                <Card className="relative overflow-hidden p-4">
                    <SectionTitle>{L('এলাকা অনুযায়ী চাহিদা (৩০ দিন, চাহিদার সংখ্যা)', 'Demand by area (30 days, no. of requests)')}</SectionTitle>
                    <div className={cx(locked && 'blur-[3px]')}><Bars data={sup_demandZones.map((z) => ({ label: z.zone, value: z.demand }))} format={(v) => fmtNum(v)} /></div>
                    {locked && <Lock className="absolute right-4 top-4 h-5 w-5 text-slate-400" />}
                </Card>
                <Card className="relative overflow-hidden p-4">
                    <SectionTitle>{L('সবচেয়ে বেশি চাওয়া ওষুধ', 'Most asked medicines')}</SectionTitle>
                    <div className={cx(locked && 'blur-[3px]')}><Bars data={top} tone="bg-violet-500" format={(v) => fmtNum(v)} /></div>
                    {locked && <Lock className="absolute right-4 top-4 h-5 w-5 text-slate-400" />}
                </Card>
                <Card className="p-4 lg:col-span-2">
                    <SectionTitle>{L('যে চাহিদা হাতছাড়া হয়েছে', 'Demand you missed')}</SectionTitle>
                    <div className={cx('text-sm', locked && 'blur-[3px]')}>{L('মিরপুর ২-এ গত সপ্তাহে Seclo 20-এর ৫টি চাহিদা, আপনি ১টিতে অফার দিয়েছেন। পল্লবীতে Napa Extra-র চাহিদা ২৮% বেড়েছে।', 'Mirpur 2 last week: 5 requests for Seclo 20, you offered on 1. Napa Extra demand in Pallabi is up 28%.')}</div>
                </Card>
            </div>
        </div>
    );
}
