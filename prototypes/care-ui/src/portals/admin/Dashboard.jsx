// Platform Admin dashboard — tenants, revenue, renewals, Needs Attention, AI cost, queue health.

import { Link } from 'react-router-dom';
import { Building2, CreditCard, BadgeCheck, Pill, Link2, Scale, Bot, Activity, ChevronRight, CalendarClock, AlertTriangle, CalendarCheck, HeartHandshake, MessagesSquare, LifeBuoy, ListChecks } from 'lucide-react';
import { HELPER_SERVICES } from '../../mock/slices/growth';
import { useStore } from '../../mock/store';
import { Badge, Card, EmptyState, LinkButton, PageHeader, SectionTitle, Stat } from '../../ui/kit';
import GlanceCards from '../../ui/GlanceCards';
import { customsOf } from '../../lib/pickLists';
import { taka, fmtDate, fmtNum, daysUntil, isToday } from '../../lib/format';
import { allSubmissions, mrr, ORG_STATUS } from './selectors';
import { Columns, StatusBadge } from './common';

export default function Dashboard() {
    const s = useStore();
    const { adm_pharmacies: ph, adm_verifications, adm_claims, adm_disputes, adm_aiUsage, adm_jobs, adm_revenueSeries, adm_duplicates, gr_interest = [], L } = s;

    const count = (st) => fmtNum(ph.filter((p) => p.status === st).length);
    const subs = allSubmissions(s).filter((x) => !x.decision);
    const renewals = ph.filter((p) => p.status !== 'expired' && daysUntil(p.renewal) <= 7).sort((a, b) => a.renewal.localeCompare(b.renewal));
    const aiCost = adm_aiUsage.reduce((a, x) => a + x.cost, 0);

    // ONE work list for the day, most urgent first: money fights → reported posts → people waiting for approval → the rest.
    const pendingVer = adm_verifications.filter((v) => v.status === 'pending').length + (s.lx_apps || []).filter((a) => a.status === 'pending').length;
    const attention = [
        { key: 'disputes', label: L('খোলা অভিযোগ (টাকা)', 'Open disputes'), n: adm_disputes.filter((x) => x.status === 'open').length, to: '/admin/marketplace?tab=disputes', icon: Scale, tone: 'red', why: L('দুই পক্ষের টাকা আটকে আছে', 'money on hold') },
        { key: 'reports', label: L('কমিউনিটির রিপোর্ট', 'Community reports'), n: (s.com_reports || []).filter((r) => r.status === 'open').length, to: '/admin/community', icon: MessagesSquare, tone: 'red', why: L('ভুল তথ্য বা ক্ষতিকর লেখা হতে পারে', 'possible harmful post') },
        { key: 'ver', label: L('যাচাই বাকি (লাইসেন্স · BMDC · শিক্ষক)', 'Pending verifications'), n: pendingVer, to: '/admin/verification', icon: BadgeCheck, tone: 'amber', why: L('মানুষ অনুমোদনের অপেক্ষায়', 'people waiting') },
        { key: 'tickets', label: L('সাপোর্ট টিকিট', 'Support tickets'), n: (s.adm_tickets || []).filter((t) => t.status !== 'resolved').length, to: '/admin/support', icon: LifeBuoy, tone: 'amber', why: L('উত্তরের অপেক্ষায়', 'waiting for a reply') },
        { key: 'claims', label: L('দাবি যাচাই', 'Claims to review'), n: adm_claims.filter((c) => c.status === 'pending').length + adm_duplicates.filter((x) => x.status === 'open').length, to: '/admin/growth?tab=claims', icon: Link2, tone: 'violet', why: L('প্রোফাইলের মালিকানা', 'profile ownership') },
        { key: 'master', label: L('ওষুধ লিস্টে নতুন জমা', 'Master submissions'), n: subs.length, to: '/admin/master?tab=submissions', icon: Pill, tone: 'blue', why: L('ফার্মেসি নতুন ওষুধ যোগ করেছে', 'new medicines sent in') },
        { key: 'lists', label: L('লিস্টে নতুন শব্দ', 'New list items'), n: customsOf(s).filter((x) => x.status === 'pending').length, to: '/admin/settings?tab=business-options&page=custom', icon: ListChecks, tone: 'blue', why: L('ডাক্তাররা নিজে যোগ করেছেন — সবার জন্য চালু?', 'added by users — make global?') },
        { key: 'renew', label: L('৭ দিনে রিনিউ', 'Renewals in 7 days'), n: renewals.length, to: '/admin/billing?tab=subscriptions', icon: CalendarClock, tone: 'slate', why: L('মনে করিয়ে দিন', 'remind them') },
    ];
    const pendingAll = attention.reduce((a, x) => a + x.n, 0);
    // Done today = admin actions written to the audit log today (approvals, replies, moderation…).
    const doneToday = (s.adm_audit || []).filter((a) => isToday(a.at)).length;
    const pct = pendingAll + doneToday ? Math.round((doneToday / (pendingAll + doneToday)) * 100) : 100;
    const first = attention.find((a) => a.n > 0);
    // MRR this month vs last (the headline number).
    const series = adm_revenueSeries || [];
    // The reports series (all income: plans + fees + commissions) — kept apart from the plan-only MRR stat below.
    const cur = series[series.length - 1]?.mrr || mrr(s);
    const prev = series[series.length - 2]?.mrr || cur;
    const growth = prev ? Math.round(((cur - prev) / prev) * 100) : 0;

    return (
        <div>
            <PageHeader title="প্ল্যাটফর্ম ড্যাশবোর্ড" en="Platform dashboard" subtitle={L('সব ফার্মেসি, সাপ্লায়ার, ডাক্তার — এক জায়গায়', 'All tenants at a glance')} />

            <div className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                {/* Headline: the platform's monthly income and where it's going. */}
                <Card className="rx-paper anim-rise p-4">
                    <div className="text-xs font-medium text-brand-800">{L('প্ল্যাটফর্মের মাসিক আয় — সব মিলিয়ে (রিপোর্টের ধারা)', 'Platform revenue per month — all sources')}</div>
                    <div className="mt-1 flex items-end gap-2">
                        <span className="font-display text-[2.1rem] leading-none text-brand-900 tabular-nums">{taka(cur)}</span>
                        <Badge tone={growth >= 0 ? 'green' : 'red'}>{growth >= 0 ? '▲' : '▼'} {fmtNum(Math.abs(growth))}% {L('গত মাসের চেয়ে', 'vs last month')}</Badge>
                    </div>
                    <div className="mt-3 flex h-14 items-end gap-1" aria-hidden="true">
                        {series.slice(-8).map((x, i, arr) => (
                            <span key={x.m} className={`flex-1 rounded-t ${i === arr.length - 1 ? 'bg-brand-600' : 'bg-brand-200'}`} style={{ height: `${Math.max(8, Math.round((x.mrr / Math.max(...arr.map((y) => y.mrr), 1)) * 100))}%` }} />
                        ))}
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-muted">
                        <span>{series.slice(-8)[0]?.m}</span>
                        <span>{series[series.length - 1]?.m}</span>
                    </div>
                </Card>

                {/* আজকের কাজ — every queue in one list, a progress bar, and "আগে এটা". */}
                <Card data-tour="admin-today" className="anim-rise p-4">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h2 className="font-semibold">{L('আজকের কাজ', "Today's work")}</h2>
                            <p className="text-xs text-muted">{pendingAll ? L(`${fmtNum(pendingAll)}টা বাকি · আজ ${fmtNum(doneToday)}টা শেষ`, `${pendingAll} left · ${doneToday} done today`) : L('সব কাজ শেষ — দারুণ!', 'All clear')}</p>
                        </div>
                        <div className="text-lg font-semibold tabular-nums text-brand-700">{fmtNum(pct)}%</div>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="progress-fill h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} />
                    </div>
                    {first && (
                        <Link to={first.to} className="mt-3 flex min-h-12 items-center gap-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-900 ring-1 ring-rose-200 hover:bg-rose-100">
                            <first.icon className="h-5 w-5 shrink-0" />
                            <span className="min-w-0 flex-1">
                                <b>{L('আগে এটা:', 'First:')}</b> {first.label} — {fmtNum(first.n)}টা <span className="text-xs opacity-80">({first.why})</span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0" />
                        </Link>
                    )}
                    {/* every queue as a count card, same place every day (zero = grey ✓) — tap opens that queue */}
                    <GlanceCards
                        className="mt-3"
                        cols="grid-cols-2 sm:grid-cols-3"
                        items={attention.map((a) => ({ key: a.key, to: a.to, icon: a.icon, n: a.n, label: a.label, sub: a.why, tone: { blue: 'sky', slate: 'brand' }[a.tone] || a.tone, urgent: a.tone === 'red' }))}
                    />
                </Card>
            </div>

            {/* the platform in numbers — each opens its list */}
            <GlanceCards
                cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
                items={[
                    { key: 'active', to: '/admin/orgs?tab=pharmacies', icon: Building2, tone: 'green', value: count('active'), label: L('চালু ফার্মেসি', 'Active pharmacies'), sub: L('প্ল্যানে চলছে', 'on a plan') },
                    { key: 'trial', to: '/admin/orgs?tab=pharmacies', icon: CalendarClock, tone: 'brand', value: count('trial'), label: L('ট্রায়ালে', 'On trial'), sub: L('১৪ দিনের ফ্রি', '14-day free') },
                    { key: 'expired', to: '/admin/billing?tab=subscriptions', icon: AlertTriangle, tone: 'red', value: count('expired'), label: L('মেয়াদ শেষ', 'Expired'), sub: L('ফোন করে ফেরান', 'call them back') },
                    { key: 'mrr', to: '/admin/billing?tab=subscriptions', icon: CreditCard, tone: 'green', value: taka(mrr(s)), label: L('প্ল্যান থেকে (MRR)', 'Plan MRR'), sub: L('চালু ফার্মেসি প্ল্যান / মাস', 'Active plans / month') },
                    { key: 'ai', to: '/admin/ai?tab=usage', icon: Bot, tone: 'violet', value: taka(aiCost), label: L('AI খরচ (এই মাস)', 'AI cost (this month)'), sub: L(`${fmtNum(adm_aiUsage.length)}টি প্রতিষ্ঠান`, `${adm_aiUsage.length} tenants`) },
                ]}
            />

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
                <Card className="p-4 lg:col-span-2">
                    <SectionTitle action={<LinkButton to="/admin/reports" arrow>{L('রিপোর্ট', 'Reports')}</LinkButton>}>{L('মাসিক আয়ের ধারা', 'MRR trend')}</SectionTitle>
                    <Columns data={adm_revenueSeries.map((x) => ({ label: x.m, value: x.mrr }))} format={(v) => L(`${fmtNum(Math.round(v / 1000))} হা.`, `${Math.round(v / 1000)}k`)} />
                </Card>

                <Card className="p-4">
                    <SectionTitle action={<CalendarClock className="h-4 w-4 text-slate-400" />}>{L('রিনিউ (৭ দিনে)', 'Renewals (7 days)')}</SectionTitle>
                    <div className="divide-y divide-line">
                        {renewals.length === 0 && <EmptyState compact tone="slate" icon={CalendarCheck} title={L('৭ দিনে কোনো রিনিউ নেই', 'No renewals in 7 days')} />}
                        {renewals.map((p) => (
                            <Link key={p.id} to={`/admin/orgs?tab=pharmacies&open=${p.id}`} className="flex min-h-12 items-center gap-2 py-2.5 text-sm hover:bg-slate-50">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">{p.name}</div>
                                    <div className="text-xs text-muted">{p.plan.toUpperCase()} · {fmtDate(p.renewal)}</div>
                                </div>
                                <StatusBadge map={ORG_STATUS} value={p.status} />
                                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                            </Link>
                        ))}
                    </div>
                </Card>

                <Card className="p-4">
                    <SectionTitle action={<LinkButton to="/admin/ai?tab=usage" arrow>{L('সব', 'All')}</LinkButton>}>{L('AI ব্যবহার ও খরচ', 'AI usage & cost')}</SectionTitle>
                    <div className="divide-y divide-line text-sm">
                        {adm_aiUsage.slice(0, 5).map((u) => (
                            <div key={u.id} className="flex items-center justify-between gap-2 py-2">
                                <span className="truncate">{u.tenant}</span>
                                <span className="shrink-0 tabular-nums text-muted">{L(`${fmtNum(u.scans)} স্ক্যান`, `${u.scans} scans`)} · {taka(u.cost)}</span>
                            </div>
                        ))}
                    </div>
                </Card>

                <Card data-tour="admin-helper-interest" className="p-4 lg:col-span-2">
                    <SectionTitle action={<Badge tone="brand">{L(`${fmtNum(gr_interest.length)} জন`, `${gr_interest.length}`)}</Badge>}>
                        <span className="flex items-center gap-1.5"><HeartHandshake className="h-4 w-4" /> {L('কেয়ার হেল্পার — আগ্রহ', 'Care helper — interest')}</span>
                    </SectionTitle>
                    <div className="mb-2 flex flex-wrap gap-1">
                        {HELPER_SERVICES.map((x) => (
                            <Badge key={x.key} tone="slate">{L(x.bn, x.en)} {fmtNum(gr_interest.filter((i) => i.services?.includes(x.key)).length)}</Badge>
                        ))}
                    </div>
                    <div className="divide-y divide-line text-sm">
                        {gr_interest.slice(0, 4).map((i) => (
                            <div key={i.id} className="py-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="truncate font-medium">{i.name || L('নাম দেননি', 'No name')}</span>
                                    <span className="shrink-0 text-xs tabular-nums text-muted">{fmtDate(i.at)}</span>
                                </div>
                                <div className="truncate text-xs text-muted">{i.phone}{i.area ? ` · ${i.area}` : ''} · {i.services.map((k) => L(HELPER_SERVICES.find((x) => x.key === k)?.bn, HELPER_SERVICES.find((x) => x.key === k)?.en)).join(', ')}</div>
                            </div>
                        ))}
                        {!gr_interest.length && <EmptyState compact tone="slate" icon={HeartHandshake} title={L('এখনো কেউ নম্বর দেননি', 'No sign-ups yet')} />}
                    </div>
                    <p className="mt-2 text-[11px] text-muted">{L('ল্যান্ডিং পেজের “আগ্রহী হলে নম্বর দিন” থেকে — কোন এলাকায় আগে চালু হবে ঠিক করতে।', 'From the landing page — helps pick the launch area.')}</p>
                </Card>

                <Card className="p-4 lg:col-span-3">
                    <SectionTitle action={<LinkButton to="/admin/settings?tab=jobs" arrow>{L('কাজের সারি', 'Jobs')}</LinkButton>}>
                        <span className="flex items-center gap-1.5"><Activity className="h-4 w-4" /> {L('ব্যাকগ্রাউন্ড কাজের অবস্থা', 'Queue health')}</span>
                    </SectionTitle>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {adm_jobs.map((j) => (
                            <div key={j.id} className="rounded-xl bg-slate-50 p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="truncate font-mono text-xs">{j.name}</span>
                                    {j.failed > 0 ? <AlertTriangle className="h-4 w-4 text-amber-500" /> : <span className="h-2 w-2 rounded-full bg-emerald-500" />}
                                </div>
                                <div className="mt-1 text-sm">
                                    {L(`${fmtNum(j.pending)} অপেক্ষায়`, `${j.pending} pending`)} · <span className={j.failed ? 'text-rose-600' : 'text-muted'}>{L(`${fmtNum(j.failed)} আটকে গেছে`, `${j.failed} failed`)}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted">
                <Badge tone="slate">{L('অ্যাডমিন কখনো ফার্মেসির বিক্রি বদলায় না', 'Admin never edits pharmacy sales')}</Badge>
                <Badge tone="slate">{L('সব কাজ অডিট লগে থাকে', 'Everything is in the audit log')}</Badge>
            </div>
        </div>
    );
}
