import {
    Activity, ArrowUpRight, BarChart3, CalendarDays,
    CircleDollarSign, Globe, Shirt, ShoppingBag, Smartphone, Sofa,
    TrendingUp, Users,
} from "lucide-react";
import { KpiCard, RBar, RBadge, ReportHeader, ReportPage, Section, panel } from "./ReportUi";

/* ── data ── */
const monthlyTrend = [
    { m: "Jan", rev: 68, book: 142 }, { m: "Feb", rev: 82, book: 178 }, { m: "Mar", rev: 94, book: 196 },
    { m: "Apr", rev: 88, book: 181 }, { m: "May", rev: 110, book: 224 }, { m: "Jun", rev: 128, book: 262 },
];
const maxRev = Math.max(...monthlyTrend.map(d => d.rev));

const modules = [
    { name: "Electronics", revenue: "BDT 4.82Cr", orders: 342, share: 32, color: "bg-emerald-500", icon: Smartphone },
    { name: "Fashion",     revenue: "BDT 3.14Cr", orders: 286, share: 21, color: "bg-blue-500",    icon: Shirt      },
    { name: "Home & Living", revenue: "BDT 3.61Cr", orders: 318, share: 24, color: "bg-amber-500", icon: Sofa      },
    { name: "Beauty",      revenue: "BDT 2.40Cr", orders: 194, share: 16, color: "bg-violet-500",  icon: ShoppingBag },
    { name: "Other",      revenue: "BDT 1.06Cr", orders: 84,  share: 7,  color: "bg-slate-300",   icon: Activity   },
];

const topCountries = [
    { name: "Dhaka",        orders: 184, flag: "📍", share: 15 },
    { name: "Chattogram",   orders: 142, flag: "📍", share: 12 },
    { name: "Sylhet",       orders: 118, flag: "📍", share: 10 },
    { name: "Khulna",       orders: 96,  flag: "📍", share: 8  },
    { name: "Rajshahi",     orders: 84,  flag: "📍", share: 7  },
    { name: "Barishal",     orders: 76,  flag: "📍", share: 6  },
];

/* weekly activity heatmap 7 days × 4 weeks */
const heatmapData = [
    [8,14,22,18,28,12, 4],
    [10,20,30,25,32,15, 6],
    [12,18,28,22,36,14, 8],
    [6, 16,24,19,30,11, 5],
];
const weekDays = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const maxCell = 36;
function cellColor(v) {
    const pct = v / maxCell;
    if (pct > 0.8) return "bg-blue-600";
    if (pct > 0.6) return "bg-blue-400";
    if (pct > 0.4) return "bg-blue-300";
    if (pct > 0.2) return "bg-blue-200";
    return "bg-slate-100";
}

export default function DashboardAnalytics() {
    return (
        <ReportPage>
            <ReportHeader
                eyebrow="Analytics overview"
                title="Dashboard Analytics"
                description="Executive summary of orders, revenue, customer acquisition and category performance across all channels."
            />

            {/* KPI strip */}
            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard icon={CircleDollarSign} label="Total revenue – Jun" value="BDT 15.03Cr" change="+18.4%" changeLabel="vs May" tone="bg-blue-50 text-blue-600" />
                <KpiCard icon={BarChart3}        label="Total orders"      value="1,224"        change="+14.2%" changeLabel="vs May" tone="bg-emerald-50 text-emerald-600" />
                <KpiCard icon={Users}            label="New customers"       value="412"           change="+8.6%"  changeLabel="vs May" tone="bg-violet-50 text-violet-600" />
                <KpiCard icon={TrendingUp}       label="Blended margin"      value="17.8%"         change="+1.2%" changeLabel="pts"    tone="bg-amber-50 text-amber-600" />
            </div>

            {/* main 3-col grid */}
            <div className="grid gap-5 2xl:grid-cols-[1.6fr_1fr_0.8fr]">

                {/* monthly trend — dual bar */}
                <Section title="Monthly performance" subtitle="Revenue (BDT Lakh) and orders, Jan–Jun 2026">
                    <div className="p-5">
                        <div className="flex gap-4 mb-4 text-xs text-slate-500">
                            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />Revenue (L)</span>
                            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-200" />Orders</span>
                        </div>
                        <div className="flex h-44 items-end gap-2 border-b border-slate-100">
                            {monthlyTrend.map((d) => (
                                <div key={d.m} className="flex flex-1 flex-col items-center gap-1">
                                    <div className="flex w-full items-end justify-center gap-0.5">
                                        <div className="flex-1 rounded-t-sm bg-blue-500" style={{ height: `${(d.rev / maxRev) * 140}px` }} />
                                        <div className="flex-1 rounded-t-sm bg-blue-200" style={{ height: `${(d.book / 262) * 140}px` }} />
                                    </div>
                                    <span className="text-[10px] text-slate-400">{d.m}</span>
                                </div>
                            ))}
                        </div>
                        <div className="mt-4 grid grid-cols-3 gap-3">
                            {[["H1 revenue","BDT 57Cr"],["H1 orders","1,183"],["Avg/order","BDT 48.2K"]].map(([l,v]) => (
                                <div key={l} className="rounded-xl bg-slate-50 p-3">
                                    <p className="text-xs text-slate-400">{l}</p>
                                    <p className="mt-0.5 font-bold text-slate-900">{v}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </Section>

                {/* module breakdown */}
                <Section title="Revenue by category" subtitle="Share of total BDT 15.03Cr">
                    <div className="p-5">
                        <div className="mb-4 flex h-3 overflow-hidden rounded-full">
                            {modules.map(m => <div key={m.name} title={m.name} className={m.color} style={{ width: `${m.share}%` }} />)}
                        </div>
                        <div className="space-y-3">
                            {modules.map((m) => {
                                const Icon = m.icon;
                                return (
                                    <div key={m.name} className="flex items-center gap-2.5">
                                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${m.color.replace("bg-", "bg-").replace("-500", "-50").replace("-300", "-50")} text-${m.color.replace("bg-", "").replace("-500", "-700").replace("-300", "-600")}`}>
                                            <Icon size={13} />
                                        </span>
                                        <span className="flex-1 text-sm font-medium text-slate-700">{m.name}</span>
                                        <div className="w-20 text-right">
                                            <p className="text-xs font-bold text-slate-900">{m.revenue}</p>
                                            <p className="text-[10px] text-slate-400">{m.orders} orders</p>
                                        </div>
                                        <span className="w-8 text-right text-xs font-semibold text-slate-400">{m.share}%</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </Section>

                {/* quick stats */}
                <aside className="space-y-4">
                    <div className={`${panel} p-5`}>
                        <h2 className="mb-4 font-bold text-slate-900">Quick stats</h2>
                        {[
                            ["Avg order value",  "BDT 48,200"],
                            ["Repeat customers",   "38.4%"],
                            ["Cancellation rate",  "4.2%"],
                            ["Marketplace channel", "26% of sales"],
                            ["Walk-in / direct",   "52% of sales"],
                            ["Online / portal",    "22% of sales"],
                        ].map(([l, v]) => (
                            <div key={l} className="flex justify-between border-b border-slate-50 py-2.5 text-sm last:border-0">
                                <span className="text-slate-500">{l}</span>
                                <span className="font-bold text-slate-900">{v}</span>
                            </div>
                        ))}
                    </div>
                    <div className={`${panel} p-5`}>
                        <div className="flex items-center gap-2 mb-3"><Globe size={16} className="text-blue-500" /><h2 className="font-bold text-slate-900">YoY growth</h2></div>
                        {[["Revenue","+22.4%","bg-emerald-500"],["Orders","+18.1%","bg-blue-500"],["New customers","+14.6%","bg-violet-500"]].map(([l,v,c]) => (
                            <div key={l} className="mb-3">
                                <div className="mb-1 flex justify-between text-xs"><span className="text-slate-500">{l}</span><span className="font-bold text-emerald-600">{v}</span></div>
                                <RBar value={parseInt(v)} color={c} />
                            </div>
                        ))}
                    </div>
                </aside>
            </div>

            {/* activity heatmap + top countries */}
            <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
                <Section title="Weekly order activity" subtitle="Heatmap — orders per day across last 4 weeks">
                    <div className="p-5">
                        <div className="mb-2 grid grid-cols-7 gap-1">
                            {weekDays.map(d => <div key={d} className="text-center text-[10px] font-semibold text-slate-400">{d}</div>)}
                        </div>
                        <div className="space-y-1">
                            {heatmapData.map((week, wi) => (
                                <div key={wi} className="grid grid-cols-7 gap-1">
                                    {week.map((v, di) => (
                                        <div key={di} title={`${v} orders`} className={`${cellColor(v)} rounded-md py-2.5 text-center text-[10px] font-bold ${v > 20 ? "text-white" : "text-slate-400"}`}>
                                            {v}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                        <div className="mt-3 flex items-center gap-2 text-[10px] text-slate-400">
                            <span>Less</span>
                            {["bg-slate-100","bg-blue-200","bg-blue-300","bg-blue-400","bg-blue-600"].map(c => <span key={c} className={`h-3 w-3 rounded-sm ${c}`} />)}
                            <span>More</span>
                        </div>
                    </div>
                </Section>

                <Section title="Top delivery cities" subtitle="Orders by city this period">
                    <div className="divide-y divide-slate-50">
                        {topCountries.map((c) => (
                            <div key={c.name} className="flex items-center gap-3 px-5 py-3.5">
                                <span className="text-xl">{c.flag}</span>
                                <span className="flex-1 text-sm font-medium text-slate-700">{c.name}</span>
                                <div className="w-32"><RBar value={c.share * 5} /></div>
                                <div className="w-16 text-right">
                                    <p className="text-sm font-bold text-slate-900">{c.orders}</p>
                                    <p className="text-[10px] text-slate-400">{c.share}%</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </Section>
            </div>
        </ReportPage>
    );
}
