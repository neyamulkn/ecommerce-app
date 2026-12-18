import {
    ArrowDownRight, ArrowUpRight, Banknote, CheckCircle2,
    CircleDollarSign, TrendingDown, TrendingUp, Wallet,
} from "lucide-react";
import { KpiCard, RBar, RBadge, ReportHeader, ReportPage, Section, panel } from "./ReportUi";

/* ── data ── */
const targetVsActual = [
    { month: "Jan", target: 100, actual: 96,  pct: 96  },
    { month: "Feb", target: 110, actual: 118, pct: 107 },
    { month: "Mar", target: 120, actual: 128, pct: 107 },
    { month: "Apr", target: 125, actual: 119, pct: 95  },
    { month: "May", target: 130, actual: 142, pct: 109 },
    { month: "Jun", target: 140, actual: 150, pct: 107 },
];
const maxTarget = 150;

const revenueByModule = [
    { module: "Electronics", jun: 482, may: 408, growth: "+18.1%", margin: "19.8%", colorBar: "bg-emerald-500" },
    { module: "Fashion",     jun: 314, may: 278, growth: "+12.9%", margin: "34.1%", colorBar: "bg-blue-500"    },
    { module: "Home & Living", jun: 361, may: 304, growth: "+18.8%", margin: "24.2%", colorBar: "bg-amber-500"   },
    { module: "Beauty",      jun: 240, may: 198, growth: "+21.2%", margin: "16.7%", colorBar: "bg-violet-500"  },
    { module: "Other",       jun: 106, may: 91,  growth: "+16.5%", margin: "28.4%", colorBar: "bg-slate-400"   },
];

const paymentMethods = [
    { method: "Bank transfer",  pct: 48, amount: "BDT 7.21Cr", color: "bg-blue-500"    },
    { method: "Cash",           pct: 24, amount: "BDT 3.61Cr", color: "bg-emerald-500" },
    { method: "Mobile Wallet", pct: 16, amount: "BDT 2.40Cr", color: "bg-amber-500"   },
    { method: "Card / POS",     pct: 8,  amount: "BDT 1.20Cr", color: "bg-violet-500"  },
    { method: "Cheque",         pct: 4,  amount: "BDT 0.60Cr", color: "bg-slate-300"   },
];

const marginBridge = [
    { label: "Gross revenue",      value: 1503, type: "positive" },
    { label: "Cost of services",   value: -1083,type: "negative" },
    { label: "Gross profit",       value: 420,  type: "subtotal" },
    { label: "Operating expenses", value: -152, type: "negative" },
    { label: "Net profit",         value: 268,  type: "total"    },
];

const forecast = [
    { month: "Jul 2026", forecast: "BDT 1.62Cr", confidence: 88, up: true  },
    { month: "Aug 2026", forecast: "BDT 1.48Cr", confidence: 76, up: false },
    { month: "Sep 2026", forecast: "BDT 1.84Cr", confidence: 72, up: true  },
];

export default function RevenueReport() {
    return (
        <ReportPage>
            <ReportHeader
                eyebrow="Revenue analytics"
                title="Revenue Report"
                description="Target vs actual achievement, category margins, payment mix and 3-month revenue forecast."
            />

            <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard icon={CircleDollarSign} label="Total revenue – Jun" value="BDT 15.03Cr" change="+18.4%" changeLabel="vs May"   tone="bg-blue-50 text-blue-600"    />
                <KpiCard icon={TrendingUp}       label="Target achievement"  value="107.1%"       change="+2.1pt" changeLabel="vs May"   tone="bg-emerald-50 text-emerald-600"/>
                <KpiCard icon={Wallet}           label="Gross margin"        value="27.9%"         change="+1.8pt" changeLabel="vs May"   tone="bg-violet-50 text-violet-600" />
                <KpiCard icon={Banknote}         label="Net profit"          value="BDT 2.68Cr"    change="+21.3%" changeLabel="vs May"   tone="bg-amber-50 text-amber-600"   />
            </div>

            {/* target vs actual chart */}
            <Section title="Target vs actual revenue" subtitle="BDT Lakh · Jan–Jun 2026" className="mb-5">
                <div className="p-5">
                    <div className="mb-4 flex gap-4 text-xs text-slate-500">
                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-300" />Target</span>
                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />Actual</span>
                    </div>
                    <div className="flex h-44 items-end gap-4 border-b border-slate-100">
                        {targetVsActual.map((d) => (
                            <div key={d.month} className="flex flex-1 flex-col items-center gap-1">
                                <span className={`text-[10px] font-bold ${d.pct >= 100 ? "text-emerald-600" : "text-rose-600"}`}>{d.pct}%</span>
                                <div className="relative flex w-full items-end justify-center gap-0.5">
                                    <div className="flex-1 rounded-t-sm bg-slate-200" style={{ height: `${(d.target / maxTarget) * 140}px` }} />
                                    <div className={`flex-1 rounded-t-sm ${d.pct >= 100 ? "bg-blue-500" : "bg-rose-400"}`} style={{ height: `${(d.actual / maxTarget) * 140}px` }} />
                                </div>
                                <span className="text-[10px] text-slate-400">{d.month}</span>
                            </div>
                        ))}
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-3">
                        {[["H1 target","BDT 7.25Cr"],["H1 actual","BDT 7.53Cr"],["H1 achievement","103.9%"]].map(([l,v])=>(
                            <div key={l} className="rounded-xl bg-slate-50 p-3 text-center">
                                <p className="text-xs text-slate-400">{l}</p>
                                <p className="mt-0.5 font-bold text-slate-900">{v}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </Section>

            <div className="grid gap-5 2xl:grid-cols-[1.4fr_1fr]">
                {/* revenue by module table */}
                <Section title="Revenue by category" subtitle="Jun vs May · Growth and margin">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-slate-50 text-xs uppercase text-slate-400"><tr>{["Category","Jun revenue","May revenue","Growth","Margin"].map(h=><th key={h} className="px-5 py-3 font-semibold">{h}</th>)}</tr></thead>
                            <tbody className="divide-y divide-slate-50">
                                {revenueByModule.map((r) => (
                                    <tr key={r.module}>
                                        <td className="px-5 py-4">
                                            <div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${r.colorBar}`} /><span className="font-semibold">{r.module}</span></div>
                                        </td>
                                        <td className="px-5 py-4 font-bold text-slate-900">৳{r.jun}L</td>
                                        <td className="px-5 py-4 text-slate-500">৳{r.may}L</td>
                                        <td className="px-5 py-4">
                                            <span className="flex items-center gap-1 text-xs font-bold text-emerald-600"><ArrowUpRight size={13} />{r.growth}</span>
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="w-24">
                                                <div className="mb-1 text-xs font-semibold text-slate-700">{r.margin}</div>
                                                <RBar value={parseInt(r.margin)} color={r.colorBar} />
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Section>

                <div className="space-y-5">
                    {/* payment methods */}
                    <Section title="Revenue by payment method">
                        <div className="p-5">
                            <div className="mb-3 flex h-3 overflow-hidden rounded-full">
                                {paymentMethods.map(p => <div key={p.method} className={p.color} style={{ width: `${p.pct}%` }} />)}
                            </div>
                            <div className="space-y-2.5">
                                {paymentMethods.map((p) => (
                                    <div key={p.method} className="flex items-center gap-2">
                                        <span className={`h-2 w-2 rounded-full ${p.color}`} />
                                        <span className="flex-1 text-xs text-slate-600">{p.method}</span>
                                        <span className="text-xs font-semibold text-slate-900">{p.amount}</span>
                                        <span className="text-xs text-slate-400">{p.pct}%</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Section>

                    {/* profit bridge */}
                    <Section title="Profit bridge – Jun 2026">
                        <div className="divide-y divide-slate-50">
                            {marginBridge.map((r) => (
                                <div key={r.label} className={`flex items-center justify-between px-5 py-3 text-sm ${r.type === "total" ? "bg-emerald-50 font-bold text-emerald-800" : r.type === "subtotal" ? "bg-slate-50 font-semibold" : ""}`}>
                                    <span className={r.type === "total" ? "text-emerald-800" : "text-slate-600"}>{r.label}</span>
                                    <span className={r.value < 0 ? "text-rose-600 font-semibold" : r.type === "total" ? "text-emerald-800" : "text-slate-900 font-semibold"}>
                                        {r.value > 0 ? `৳${r.value}L` : `-৳${Math.abs(r.value)}L`}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </Section>
                </div>
            </div>

            {/* forecast */}
            <Section title="Revenue forecast" subtitle="3-month forward projection based on trend" className="mt-5">
                <div className="grid gap-4 p-5 sm:grid-cols-3">
                    {forecast.map((f) => (
                        <div key={f.month} className={`rounded-2xl border p-5 ${f.up ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
                            <p className="text-xs font-semibold text-slate-500">{f.month}</p>
                            <p className={`mt-2 text-2xl font-bold ${f.up ? "text-emerald-900" : "text-amber-900"}`}>{f.forecast}</p>
                            <div className="mt-3 flex items-center justify-between text-xs">
                                <span className={f.up ? "text-emerald-700" : "text-amber-700"}>{f.up ? "↑ Growth expected" : "↓ Seasonal dip"}</span>
                                <span className={`font-bold ${f.up ? "text-emerald-700" : "text-amber-700"}`}>{f.confidence}% confidence</span>
                            </div>
                            <div className="mt-2"><RBar value={f.confidence} color={f.up ? "bg-emerald-500" : "bg-amber-400"} /></div>
                        </div>
                    ))}
                </div>
            </Section>
        </ReportPage>
    );
}
