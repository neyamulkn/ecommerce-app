// রিপোর্ট → রোগী সেবা রিপোর্ট (owner / manager) — "how many patients did the counter help, where did they go,
// did they get better, what did it earn". Read-only, everything derived from careCases / appointments / sales (nothing stored).

import { PrintButton } from '../../ui/ReportPrint';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import { useStore } from '../../mock/store';
import { OUR, pharmacyCases, careFeeIncome } from '../../mock/slices/pharmacyCare';
import { LEVEL, complaintLabel } from '../../lib/careEngine';
import { Card, ChipTabs, EmptyState, PageHeader } from '../../ui/kit';
import { fmtNum, taka } from '../../lib/format';

const DAYS = { 7: 'গত ৭ দিন', 30: 'গত ৩০ দিন' };
const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0);

function Bar({ label, n, total, color = 'bg-brand-600' }) {
    return (
        <div>
            <div className="flex justify-between text-sm">
                <span>{label}</span>
                <span className="tabular-nums text-muted">
                    {fmtNum(n)} · {fmtNum(pct(n, total))}%
                </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-slate-100">
                <div className={`h-2 rounded-full ${color}`} style={{ width: `${pct(n, total)}%` }} />
            </div>
        </div>
    );
}

function Tile({ label, value, sub, tone = '' }) {
    return (
        <Card className="p-3">
            <div className="text-xs text-muted">{label}</div>
            <div className={`text-xl font-semibold tabular-nums ${tone}`}>{value}</div>
            {sub && <div className="text-[11px] text-muted">{sub}</div>}
        </Card>
    );
}

export default function CareReport() {
    const printRef = useRef(null);
    const st = useStore();
    const { appointments = [], sales = [] } = st;
    const [days, setDays] = useState('30');
    const from = new Date(Date.now() - Number(days) * 864e5).toISOString();
    const cases = pharmacyCases(st).filter((c) => (c.openedAt || '') >= from);
    const total = cases.length;
    const by = (u) => cases.filter((c) => c.urgency === u).length;
    const toDoctor = cases.filter((c) => c.doctorId).length;
    const direct = cases.filter((c) => c.source === 'direct').length;
    const sold = cases.filter((c) => c.saleId);
    const medSales = sales.filter((x) => x.caseId && !x.voided && (x.at || '') >= from).reduce((a, x) => a + (Number(x.total) || 0), 0);
    const bookings = appointments.filter((a) => (a.bookedBy === OUR || a.bookerId === OUR) && (a.at || '') >= from);
    const fee = careFeeIncome(st, from);
    const fu = cases.filter((c) => c.followUp?.reply);
    const reply = (k) => fu.filter((c) => c.followUp.reply === k).length;
    // AI suggestion quality (GPT "Safety Learning Loop"): OTC cases where the pharmacist kept vs changed the suggestion, and why.
    const checked = cases.filter((c) => c.aiCheck);
    const kept = checked.filter((c) => c.aiCheck.accepted).length;
    const whyTop = Object.entries(checked.filter((c) => !c.aiCheck.accepted).reduce((m, c) => ({ ...m, [c.aiCheck.reason || 'কারণ নেই']: (m[c.aiCheck.reason || 'কারণ নেই'] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
    const repeats = cases.filter((c) => (c.reasons || []).some((r) => /বার একই সমস্যা/.test(r))).length;
    const top = Object.entries(cases.flatMap((c) => c.complaints || []).reduce((m, k) => ({ ...m, [k]: (m[k] || 0) + 1 }), {}))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    return (
        <div ref={printRef}>
            <PageHeader actions={<PrintButton title="রোগী সেবা রিপোর্ট" period={DAYS[days]} target={printRef} />} title="রোগী সেবা রিপোর্ট" en="Patient Care Report" subtitle="কতজন রোগী এল, কোথায় পাঠানো হল, ভালো হলেন কিনা, আর কত আয় হল" />
            <ChipTabs className="mb-4" aria-label="সময়" items={Object.entries(DAYS).map(([value, label]) => ({ value, label }))} value={days} onChange={setDays} />
            {!total && !bookings.length ? (
                <EmptyState icon={HeartPulse} title="এই সময়ে কোনো রোগী সেবা নেই" text="রোগী সেবা → নতুন রোগী দেখুন বা ডাক্তার বুকিং করলে এখানে হিসাব আসবে।" />
            ) : (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                        <Tile label="মোট রোগী (কেস)" value={fmtNum(total)} sub={direct ? `সরাসরি ডাক্তার বুকিং ${fmtNum(direct)}` : undefined} />
                        <Tile label="ডাক্তার বুকিং" value={fmtNum(bookings.length)} sub={`ভিজিট ফি ${taka(bookings.reduce((a, b) => a + (Number(b.fee) || 0), 0))} (ডাক্তারের)`} />
                        <Tile label="কেস থেকে ওষুধ বিক্রি" value={taka(medSales)} sub={`${fmtNum(sold.length)}টি কেসে বিক্রি`} tone="text-emerald-700" />
                        <Tile label="পরামর্শ সেবা ফি আয়" value={taka(fee.total)} sub={fee.waived ? `মওকুফ ${fmtNum(fee.waived)}টি` : 'ফার্মেসির নিজের আয়'} tone="text-emerald-700" />
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                        <Card className="space-y-3 p-4">
                            <div className="font-semibold">রোগী কোথায় গেলেন</div>
                            {['green', 'review', 'yellow', 'red'].map((u) => (
                                <Bar key={u} label={`${LEVEL[u].emoji} ${LEVEL[u].bn}`} n={by(u)} total={total} color={LEVEL[u].bar} />
                            ))}
                            <p className="text-[11px] text-muted">ডাক্তারে পাঠানো {fmtNum(toDoctor)} জন · হাসপাতালে {fmtNum(by('red'))} জন</p>
                        </Card>
                        <Card className="space-y-3 p-4">
                            <div className="font-semibold">ফলো-আপে রোগী কেমন আছেন</div>
                            {fu.length ? (
                                <>
                                    <Bar label="ভালো" n={reply('good')} total={fu.length} color="bg-emerald-500" />
                                    <Bar label="একই" n={reply('same')} total={fu.length} color="bg-amber-400" />
                                    <Bar label="খারাপ" n={reply('worse')} total={fu.length} color="bg-orange-500" />
                                    <Bar label="নতুন বিপদচিহ্ন" n={reply('danger')} total={fu.length} color="bg-rose-600" />
                                </>
                            ) : (
                                <p className="text-sm text-muted">এখনো কোনো ফলো-আপ উত্তর আসেনি।</p>
                            )}
                        </Card>
                    </div>
                    <Card className="space-y-3 p-4" data-tour="care-report-ai">
                        <div className="font-semibold">AI-র ওষুধ প্রস্তাব কতটা মেনে নেওয়া হলো</div>
                        {checked.length ? (
                            <>
                                <Bar label="যেমন ছিল তেমন দেওয়া হয়েছে" n={kept} total={checked.length} color="bg-emerald-500" />
                                <Bar label="ফার্মাসিস্ট বদলেছেন" n={checked.length - kept} total={checked.length} color="bg-violet-500" />
                                {whyTop.length > 0 && (
                                    <div className="rounded-xl bg-slate-50 p-3 text-sm">
                                        <div className="mb-1 text-xs font-semibold text-muted">কেন বদলেছেন</div>
                                        {whyTop.map(([w, n]) => (
                                            <div key={w} className="flex justify-between">
                                                <span>{w}</span>
                                                <span className="tabular-nums text-muted">{fmtNum(n)} বার</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <p className="text-[11px] text-muted">বারবার একই কারণে বদলালে প্রস্তাবের নিয়ম ঠিক করা দরকার — প্ল্যাটফর্ম টিম এটা দেখে নিয়ম উন্নত করে (AI নিজে নিয়ম বদলায় না)।</p>
                            </>
                        ) : (
                            <p className="text-sm text-muted">এই সময়ে AI প্রস্তাব থেকে কোনো OTC দেওয়া হয়নি।</p>
                        )}
                        {repeats > 0 && <p className="rounded-xl bg-orange-50 p-2.5 text-xs text-orange-900">বারবার একই সমস্যায় আসা রোগী: {fmtNum(repeats)} জন — তাঁদের ডাক্তার দেখাতে বলা হয়েছে।</p>}
                    </Card>
                    {top.length > 0 && (
                        <Card className="space-y-3 p-4">
                            <div className="font-semibold">বেশি আসা সমস্যা</div>
                            {top.map(([k, n]) => (
                                <Bar key={k} label={complaintLabel([k])} n={n} total={total} />
                            ))}
                            <p className="text-[11px] text-muted">
                                এই ওষুধগুলো স্টকে রাখুন — <Link className="underline" to="/pharmacy/stock">স্টক দেখুন</Link>
                            </p>
                        </Card>
                    )}
                </div>
            )}
        </div>
    );
}
