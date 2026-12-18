import {
    ArrowUpRight, Globe, Heart, MapPin, Phone,
    RefreshCw, Star, UserCheck, UserPlus, Users,
} from "lucide-react";
import { KpiCard, RBadge, RBar, ReportHeader, ReportPage, Section, panel } from "./ReportUi";

/* ── data ── */
const segments = [
    { label: "New customers",      count: 412,  pct: 34, revenue: "BDT 1.98Cr", color: "bg-blue-500",    tone: "blue"    },
    { label: "Returning customers",count: 526,  pct: 43, revenue: "BDT 7.40Cr", color: "bg-emerald-500", tone: "emerald" },
    { label: "VIP / high-value",   count: 84,   pct: 7,  revenue: "BDT 3.36Cr", color: "bg-violet-500",  tone: "violet"  },
    { label: "Corporate accounts", count: 62,   pct: 5,  revenue: "BDT 2.29Cr", color: "bg-amber-500",   tone: "amber"   },
    { label: "Referral",           count: 138,  pct: 11, revenue: "BDT 0.82Cr", color: "bg-sky-400",     tone: "sky"     },
];

const topCustomers = [
    { name: "Meghna Holdings",    type: "Corporate", orders: 24, revenue: "BDT 48.6L", since: "Mar 2022", status: "Active",  avatar: "MH", tone: "bg-violet-100 text-violet-700" },
    { name: "Rahman Group",       type: "Referral", orders: 18, revenue: "BDT 18.6L", since: "Jan 2023", status: "Active",  avatar: "RG", tone: "bg-amber-100 text-amber-700"   },
    { name: "Karim Family",       type: "Individual", orders: 12, revenue: "BDT 14.2L", since: "Jun 2022", status: "Active",  avatar: "KF", tone: "bg-blue-100 text-blue-700"     },
    { name: "Eastern Garments",   type: "Corporate", orders: 9,  revenue: "BDT 12.8L", since: "Aug 2022", status: "Active",  avatar: "EG", tone: "bg-emerald-100 text-emerald-700"},
    { name: "Alam Brothers",      type: "Individual", orders: 8,  revenue: "BDT 9.6L",  since: "Feb 2023", status: "Active",  avatar: "AB", tone: "bg-rose-100 text-rose-700"     },
    { name: "Naim Corporation",   type: "Corporate", orders: 7,  revenue: "BDT 8.4L",  since: "Oct 2022", status: "VIP",     avatar: "NC", tone: "bg-teal-100 text-teal-700"     },
];

const acquisitionSources = [
    { source: "Direct / walk-in",   count: 186, pct: 45, color: "bg-blue-500"   },
    { source: "Word of mouth",      count: 96,  pct: 23, color: "bg-emerald-500"},
    { source: "Social media",       count: 62,  pct: 15, color: "bg-violet-500" },
    { source: "Referral program",   count: 42,  pct: 10, color: "bg-amber-500"  },
    { source: "Google / SEO",       count: 26,  pct: 7,  color: "bg-rose-400"   },
];

const geoDist = [
    { city: "Dhaka",       count: 624, flag: "🏙️", pct: 51 },
    { city: "Chittagong",  count: 186, flag: "🏭", pct: 15 },
    { city: "Sylhet",      count: 124, flag: "🌿", pct: 10 },
    { city: "Rajshahi",    count: 84,  flag: "🌾", pct: 7  },
    { city: "Comilla",     count: 62,  flag: "🌳", pct: 5  },
    { city: "Others",      count: 144, flag: "🗺️", pct: 12 },
];

const clvData = [
    { segment: "VIP",       clv: "BDT 4.0L",  retention: "92%", avgOrders: "4.8/yr", color: "bg-violet-500" },
    { segment: "Returning", clv: "BDT 1.41L", retention: "68%", avgOrders: "2.4/yr", color: "bg-emerald-500"},
    { segment: "New",       clv: "BDT 48.2K", retention: "—",   avgOrders: "1/yr",   color: "bg-blue-500"   },
];

export default function CustomerReport() {
    return (
        <ReportPage>
            <ReportHeader
                eyebrow="Customer analytics"
                title="Customer Report"
                description="Customer segmentation, lifetime value, acquisition sources, geographic spread and top accounts."
            />

            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard icon={Users}     label="Total customers – Jun" value="1,222"      change="+8.6%"  changeLabel="vs May" tone="bg-blue-50 text-blue-600"    />
                <KpiCard icon={UserPlus}  label="New this month"        value="412"          change="+12.4%" changeLabel="vs May" tone="bg-emerald-50 text-emerald-600"/>
                <KpiCard icon={UserCheck} label="Repeat customers"      value="38.4%"        change="+2.1pt" changeLabel="vs May" tone="bg-violet-50 text-violet-600" />
                <KpiCard icon={Heart}     label="Avg customer rating"   value="4.6 / 5"      change="+0.1"  changeLabel="vs May" tone="bg-rose-50 text-rose-600"     />
            </div>

            <div className="grid gap-5 2xl:grid-cols-[1.2fr_1fr]">
                {/* segment donut + breakdown */}
                <Section title="Customer segmentation" subtitle="By type — revenue contribution">
                    <div className="p-5">
                        <div className="mb-4 flex h-4 overflow-hidden rounded-full">
                            {segments.map(s => <div key={s.label} className={s.color} style={{ width: `${s.pct}%` }} />)}
                        </div>
                        <div className="space-y-3">
                            {segments.map((s) => (
                                <div key={s.label} className="flex items-center gap-3">
                                    <span className={`h-2.5 w-2.5 rounded-full ${s.color}`} />
                                    <span className="flex-1 text-sm text-slate-700">{s.label}</span>
                                    <span className="font-bold text-slate-900">{s.count}</span>
                                    <span className="text-xs text-slate-400">{s.pct}%</span>
                                    <span className="w-20 text-right text-xs font-semibold text-slate-600">{s.revenue}</span>
                                </div>
                            ))}
                        </div>
                        {/* CLV table */}
                        <div className="mt-5 border-t border-slate-100 pt-5">
                            <p className="mb-3 text-xs font-bold uppercase text-slate-400">Customer lifetime value by segment</p>
                            <div className="grid gap-3 sm:grid-cols-3">
                                {clvData.map((c) => (
                                    <div key={c.segment} className="rounded-xl border border-slate-100 p-3 text-center">
                                        <span className={`inline-block h-2 w-8 rounded-full ${c.color} mb-2`} />
                                        <p className="text-xs font-semibold text-slate-500">{c.segment}</p>
                                        <p className="text-base font-bold text-slate-900">{c.clv}</p>
                                        <p className="text-xs text-slate-400">{c.avgOrders}</p>
                                        {c.retention !== "—" && <p className="text-xs font-semibold text-emerald-600">{c.retention} retention</p>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </Section>

                {/* acquisition sources */}
                <div className="space-y-5">
                    <Section title="Acquisition sources" subtitle="How new customers find us">
                        <div className="divide-y divide-slate-50">
                            {acquisitionSources.map((s) => (
                                <div key={s.source} className="flex items-center gap-3 px-5 py-3.5">
                                    <span className={`h-2.5 w-2.5 rounded-full ${s.color}`} />
                                    <span className="flex-1 text-sm text-slate-700">{s.source}</span>
                                    <span className="font-bold text-slate-900">{s.count}</span>
                                    <div className="w-24"><RBar value={s.pct * 1.8} color={s.color} /></div>
                                    <span className="w-8 text-right text-xs text-slate-400">{s.pct}%</span>
                                </div>
                            ))}
                        </div>
                    </Section>

                    <Section title="Geographic distribution" subtitle="Orders by city">
                        <div className="divide-y divide-slate-50">
                            {geoDist.map((g) => (
                                <div key={g.city} className="flex items-center gap-3 px-5 py-3">
                                    <span className="text-lg">{g.flag}</span>
                                    <span className="flex-1 text-sm font-medium text-slate-700">{g.city}</span>
                                    <span className="font-bold">{g.count}</span>
                                    <div className="w-20"><RBar value={g.pct * 1.5} /></div>
                                    <span className="w-8 text-right text-xs text-slate-400">{g.pct}%</span>
                                </div>
                            ))}
                        </div>
                    </Section>
                </div>
            </div>

            {/* top customers */}
            <Section title="Top customers by revenue" subtitle="Jun 2026 · All categories" className="mt-5">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[750px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-400">
                            <tr>{["Customer","Type","Orders","Revenue","Customer since","Status"].map(h=><th key={h} className="px-5 py-3 font-semibold">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {topCustomers.map((c, i) => (
                                <tr key={c.name} className="hover:bg-slate-50/70">
                                    <td className="px-5 py-4">
                                        <div className="flex items-center gap-3">
                                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${c.tone}`}>{c.avatar}</span>
                                            <div>
                                                <p className="font-semibold text-slate-900">{c.name}</p>
                                                <p className="text-xs text-slate-400">Rank #{i+1}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-5 py-4"><RBadge tone={c.type === "Corporate" ? "violet" : c.type === "VIP" ? "amber" : "slate"}>{c.type}</RBadge></td>
                                    <td className="px-5 py-4 font-semibold">{c.orders}</td>
                                    <td className="px-5 py-4 font-bold text-slate-900">{c.revenue}</td>
                                    <td className="px-5 py-4 text-xs text-slate-500">{c.since}</td>
                                    <td className="px-5 py-4"><RBadge tone={c.status === "VIP" ? "amber" : "emerald"}>{c.status}</RBadge></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>
        </ReportPage>
    );
}
