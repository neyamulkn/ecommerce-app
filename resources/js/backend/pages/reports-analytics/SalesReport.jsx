import {
    ArrowDownRight, ArrowRight, ArrowUpRight, CircleDollarSign,
    PackageSearch, ShoppingCart, TrendingUp, UserCheck,
} from "lucide-react";
import { KpiCard, RBadge, RBar, ReportHeader, ReportPage, Section, panel } from "./ReportUi";

/* ── Sales funnel data ── */
const funnel = [
    { stage: "Enquiries",        count: 3840, pct: 100, color: "bg-slate-300"   },
    { stage: "Quotations sent",  count: 2186, pct: 57,  color: "bg-blue-300"    },
    { stage: "Follow-up done",   count: 1424, pct: 37,  color: "bg-blue-400"    },
    { stage: "Proposal accepted",count: 844,  pct: 22,  color: "bg-blue-500"    },
    { stage: "Order confirmed",  count: 562,  pct: 15,  color: "bg-blue-600"    },
    { stage: "Paid & closed",    count: 498,  pct: 13,  color: "bg-emerald-600" },
];

/* ── Sales by channel ── */
const channels = [
    { name: "Direct / walk-in", amount: "BDT 7.81Cr", pct: 52, count: 636, color: "bg-blue-600",    bgLight: "bg-blue-50 text-blue-700" },
    { name: "Marketplace",      amount: "BDT 3.91Cr", pct: 26, count: 318, color: "bg-violet-500",  bgLight: "bg-violet-50 text-violet-700" },
    { name: "Online / portal",  amount: "BDT 3.31Cr", pct: 22, count: 270, color: "bg-emerald-500", bgLight: "bg-emerald-50 text-emerald-700" },
];

/* ── Top products ── */
const topPackages = [
    { name: "Wireless Earbuds Pro",       module: "Electronics", sold: 84,  revenue: "BDT 5.84Cr", margin: "18.2%", trend: "up"   },
    { name: "Smart Watch Series 5",      module: "Electronics", sold: 46,  revenue: "BDT 1.31Cr", margin: "22.0%", trend: "up"   },
    { name: "Cotton Panjabi",            module: "Fashion",       sold: 224, revenue: "BDT 41.2L",  margin: "34.1%", trend: "up"   },
    { name: "Classic Denim Jacket",      module: "Fashion",       sold: 186, revenue: "BDT 27.1L",  margin: "31.8%", trend: "same" },
    { name: "Ceramic Dinner Set",         module: "Home & Living",       sold: 142, revenue: "BDT 59.6L",  margin: "28.4%", trend: "up"   },
    { name: "Ergonomic Office Chair",     module: "Home & Living",       sold: 38,  revenue: "BDT 76.0L",  margin: "19.2%", trend: "down" },
];

/* ── Monthly comparison ── */
const comparison = [
    { metric: "Gross sales",   jun: "BDT 15.03Cr", may: "BDT 12.70Cr", change: "+18.3%", up: true  },
    { metric: "Net revenue",   jun: "BDT 12.42Cr", may: "BDT 10.61Cr", change: "+17.1%", up: true  },
    { metric: "Avg order size",jun: "BDT 48,200",  may: "BDT 44,800",  change: "+7.6%",  up: true  },
    { metric: "Cancellations", jun: "52",           may: "48",           change: "+8.3%",  up: false },
    { metric: "Conversion rate",jun:"13.0%",        may: "12.1%",        change: "+0.9pt", up: true  },
];

export default function SalesReport() {
    return (
        <ReportPage>
            <ReportHeader
                eyebrow="Sales analytics"
                title="Sales Report"
                description="Conversion funnel, channel mix, top-performing products and month-on-month sales comparison."
            />

            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard icon={CircleDollarSign} label="Gross sales – Jun"   value="BDT 15.03Cr" change="+18.3%" changeLabel="vs May" tone="bg-blue-50 text-blue-600"    />
                <KpiCard icon={ShoppingCart}     label="Paid orders"       value="498"          change="+14.7%" changeLabel="vs May" tone="bg-emerald-50 text-emerald-600"/>
                <KpiCard icon={TrendingUp}       label="Conversion rate"     value="13.0%"        change="+0.9pt" changeLabel="vs May" tone="bg-violet-50 text-violet-600" />
                <KpiCard icon={UserCheck}        label="Avg deal size"       value="BDT 48,200"   change="+7.6%"  changeLabel="vs May" tone="bg-amber-50 text-amber-600"   />
            </div>

            <div className="grid gap-5 lg:grid-cols-[1fr_360px]">

                {/* sales funnel */}
                <Section title="Sales funnel" subtitle="Enquiry to closed order · Jun 2026">
                    <div className="p-5">
                        <div className="space-y-2">
                            {funnel.map((f, i) => (
                                <div key={f.stage}>
                                    <div className="mb-1 flex items-center justify-between text-sm">
                                        <span className="font-medium text-slate-700">{f.stage}</span>
                                        <div className="flex items-center gap-3">
                                            <span className="font-bold text-slate-900">{f.count.toLocaleString()}</span>
                                            <span className="w-10 text-right text-xs text-slate-400">{f.pct}%</span>
                                        </div>
                                    </div>
                                    <div className="h-8 overflow-hidden rounded-lg bg-slate-50">
                                        <div className={`flex h-full items-center justify-end pr-2 ${f.color} text-[10px] font-bold text-white`} style={{ width: `${f.pct}%` }}>
                                            {f.pct > 20 ? `${f.pct}%` : ""}
                                        </div>
                                    </div>
                                    {i < funnel.length - 1 && (
                                        <div className="my-1 flex items-center gap-2 pl-2">
                                            <ArrowDownRight size={12} className="text-slate-300" />
                                            <span className="text-[10px] text-slate-400">{Math.round((funnel[i+1].count / f.count) * 100)}% moved to next stage</span>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                </Section>

                {/* channel mix + comparison */}
                <div className="space-y-5">
                    <Section title="Sales channel mix">
                        <div className="p-5">
                            <div className="mb-4 flex h-3 overflow-hidden rounded-full">
                                {channels.map(c => <div key={c.name} className={c.color} style={{ width: `${c.pct}%` }} />)}
                            </div>
                            <div className="space-y-3">
                                {channels.map((c) => (
                                    <div key={c.name} className={`flex items-center justify-between rounded-xl p-3.5 ${c.bgLight}`}>
                                        <div>
                                            <p className="text-sm font-bold">{c.name}</p>
                                            <p className="text-xs opacity-75">{c.count} orders · {c.pct}%</p>
                                        </div>
                                        <p className="text-base font-bold">{c.amount}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Section>

                    <Section title="MoM comparison">
                        <div className="divide-y divide-slate-50">
                            {comparison.map((r) => (
                                <div key={r.metric} className="flex items-center justify-between px-5 py-3 text-sm">
                                    <span className="text-slate-600">{r.metric}</span>
                                    <div className="flex items-center gap-3">
                                        <span className="text-xs text-slate-400">{r.may}</span>
                                        <ArrowRight size={12} className="text-slate-300" />
                                        <span className="font-semibold text-slate-900">{r.jun}</span>
                                        <span className={`flex items-center gap-0.5 text-xs font-bold ${r.up ? "text-emerald-600" : "text-rose-600"}`}>
                                            {r.up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}{r.change}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Section>
                </div>
            </div>

            {/* top products */}
            <Section title="Top performing products" subtitle="Sorted by revenue · Jun 2026" className="mt-5">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[700px] text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-400">
                            <tr>{["Product","Category","Units sold","Revenue","Margin","Trend"].map(h=><th key={h} className="px-5 py-3 font-semibold">{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {topPackages.map((p, i) => (
                                <tr key={p.name} className="hover:bg-slate-50/70">
                                    <td className="px-5 py-4">
                                        <div className="flex items-center gap-2">
                                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">{i+1}</span>
                                            <span className="font-semibold text-slate-900">{p.name}</span>
                                        </div>
                                    </td>
                                    <td className="px-5 py-4"><RBadge tone={p.module === "Electronics" ? "emerald" : p.module === "Fashion" ? "blue" : "amber"}>{p.module}</RBadge></td>
                                    <td className="px-5 py-4 font-semibold">{p.sold}</td>
                                    <td className="px-5 py-4 font-bold text-slate-900">{p.revenue}</td>
                                    <td className="px-5 py-4">
                                        <div className="w-24">
                                            <div className="mb-1 text-xs font-semibold text-slate-700">{p.margin}</div>
                                            <RBar value={parseInt(p.margin)} color="bg-blue-500" />
                                        </div>
                                    </td>
                                    <td className="px-5 py-4">
                                        <span className={`flex items-center gap-1 text-xs font-bold ${p.trend === "up" ? "text-emerald-600" : p.trend === "down" ? "text-rose-600" : "text-slate-400"}`}>
                                            {p.trend === "up" ? <ArrowUpRight size={14} /> : p.trend === "down" ? <ArrowDownRight size={14} /> : "→"}{p.trend === "same" ? "Stable" : p.trend}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>
        </ReportPage>
    );
}
