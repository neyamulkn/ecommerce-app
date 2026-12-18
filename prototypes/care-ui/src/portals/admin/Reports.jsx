// Reports — tenants, revenue, churn, AI cost (derived from state + monthly series).

import { useStore } from '../../mock/store';
import { Badge, Button, Card, EmptyState, PageHeader, SectionTitle, Stat } from '../../ui/kit';
import { bnNum, doctorNoShows, noShowWarnOf } from '../../mock/slices/doctor';
import { taka, fmtNum, digits } from '../../lib/format';
import { Bars, Columns } from './common';
import { mrr } from './selectors';

export default function Reports() {
    const s = useStore();
    const { adm_pharmacies, adm_revenueSeries: rs, adm_plans, notify } = s;
    const last = rs[rs.length - 1];
    const byDistrict = Object.entries(adm_pharmacies.reduce((a, p) => ({ ...a, [p.district]: (a[p.district] || 0) + 1 }), {})).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
    const byPlan = adm_plans.map((p) => ({ label: p.name, value: adm_pharmacies.filter((x) => x.plan === p.id && x.status !== 'expired').length }));
    const NO_SHOW_WARN = noShowWarnOf(s);
    const churnRate = ((last.churn / rs[rs.length - 2].tenants) * 100).toFixed(1);
    const noShowRows = (s.doctors || [])
        .map((d) => {
            const list = doctorNoShows(s, d.id);
            return { d, n: list.length, refunded: list.reduce((a, c) => a + (c.fee || 0), 0) };
        })
        .filter((x) => x.n > 0)
        .sort((a, b) => b.n - a.n);

    return (
        <div>
            <PageHeader title="রিপোর্ট" en="Reports" subtitle="প্রতিষ্ঠান, আয়, ছেড়ে যাওয়া ও AI খরচ" actions={<Button variant="outline" onClick={() => notify('CSV/Excel ফাইল তৈরি হচ্ছে — ইমেইলে লিংক যাবে')}>এক্সপোর্ট</Button>} />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="মোট প্রতিষ্ঠান" value={fmtNum(adm_pharmacies.length)} hint={`হিসাবে: ${fmtNum(last.tenants)}`} />
                <Stat label="মাসিক আয় (MRR)" value={taka(mrr(s))} tone="green" />
                <Stat label="ছেড়ে গেছে (এই মাস)" value={`${digits(churnRate)}%`} tone="amber" hint={`${fmtNum(last.churn)}টি ফার্মেসি`} />
                <Stat label="AI খরচ (মাস)" value={taka(last.ai)} />
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <Card className="p-4"><SectionTitle>মাসিক আয় (MRR)</SectionTitle><Columns data={rs.map((x) => ({ label: x.m, value: x.mrr }))} format={(v) => `${fmtNum(Math.round(v / 1000))} হা.`} /></Card>
                <Card className="p-4"><SectionTitle>প্রতিষ্ঠান বৃদ্ধি</SectionTitle><Columns data={rs.map((x) => ({ label: x.m, value: x.tenants }))} format={(v) => fmtNum(v)} /></Card>
                <Card className="p-4"><SectionTitle>ছেড়ে যাওয়া ফার্মেসি (Churn)</SectionTitle><Columns data={rs.map((x) => ({ label: x.m, value: x.churn }))} format={(v) => fmtNum(v)} height={80} /></Card>
                <Card className="p-4"><SectionTitle>AI খরচ</SectionTitle><Columns data={rs.map((x) => ({ label: x.m, value: x.ai }))} format={(v) => `৳${fmtNum(Math.round(v / 100) / 10)} হা.`} height={80} /></Card>
                <Card className="p-4"><SectionTitle>জেলা অনুযায়ী</SectionTitle><Bars data={byDistrict} format={(v) => fmtNum(v)} /></Card>
                <Card className="p-4"><SectionTitle>প্ল্যান অনুযায়ী (চালু + ট্রায়াল)</SectionTitle><Bars data={byPlan} format={(v) => fmtNum(v)} /></Card>
                <Card data-tour="adm-doctor-noshow" className="p-4 lg:col-span-2">
                    <SectionTitle>ডাক্তার যোগ দেননি — ৩০ দিন</SectionTitle>
                    <div className="divide-y divide-line text-sm">
                        {noShowRows.map(({ d, n, refunded }) => (
                            <div key={d.id} className="flex flex-wrap items-center gap-2 py-2">
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">{d.name}</div>
                                    <div className="text-xs text-muted">{d.specialty} · BMDC {d.bmdc} · রোগীকে ফেরত {taka(refunded)}</div>
                                </div>
                                <Badge tone={n >= NO_SHOW_WARN ? 'red' : 'amber'}>{bnNum(n)} বার{n >= NO_SHOW_WARN ? ' — সতর্কতা' : ''}</Badge>
                                {n >= NO_SHOW_WARN && (
                                    <Button variant="outline" onClick={() => notify(`${d.name}-কে সতর্কবার্তা পাঠানো হয়েছে — আবার হলে প্রোফাইল সাময়িক বন্ধ (ডেমো)`)}>
                                        সতর্ক করুন
                                    </Button>
                                )}
                            </div>
                        ))}
                        {!noShowRows.length && <EmptyState compact tone="slate" title="৩০ দিনে সব ডাক্তার সময়মতো যোগ দিয়েছেন" />}
                    </div>
                </Card>
            </div>
        </div>
    );
}
