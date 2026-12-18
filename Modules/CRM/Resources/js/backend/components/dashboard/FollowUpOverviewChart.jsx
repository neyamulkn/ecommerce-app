import { Bar, BarChart, CartesianGrid, Cell, LabelList, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@backend/components/ui/chart";

export default function FollowUpOverviewChart({ report = {} }) {
    const rows = [
        { key: "today", label: "Due Today", value: Number(report.today) || 0, fill: "#0ea5e9" },
        { key: "overdue", label: "Overdue", value: Number(report.missed) || 0, fill: "#ef4444" },
        { key: "upcoming", label: report.upcoming_days ? `Upcoming (${report.upcoming_days} days)` : "All Upcoming", value: Number(report.upcoming) || 0, fill: "#f59e0b" },
        { key: "completed", label: "Completed (all time)", value: Number(report.completed) || 0, fill: "#10b981" },
    ];

    return (
        <section className="min-w-0 rounded-xl border common-border-color bg-white p-4 shadow-sm dark:bg-cDarkGray">
            <h2 className="text-base font-semibold text-foreground">Current Follow-ups</h2>
            <p className="mt-1 text-sm text-muted-foreground">Across visible leads and customers, independent of lead filters.</p>
            <ChartContainer config={{ value: { label: "Follow-ups" } }} className="mt-4 h-52 w-full aspect-auto">
                <BarChart accessibilityLayer data={rows} layout="vertical" margin={{ top: 8, right: 36, left: 0, bottom: 0 }}>
                    <CartesianGrid horizontal={false} stroke="currentColor" strokeOpacity={0.08} />
                    <XAxis type="number" allowDecimals={false} domain={[0, (maximum) => Math.max(1, maximum)]} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="label" width={124} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                    <ChartTooltip cursor={{ fill: "currentColor", opacity: 0.04 }} content={<ChartTooltipContent nameKey="label" hideLabel />} />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={22}>
                        {rows.map((row) => <Cell key={row.key} fill={row.fill} />)}
                        <LabelList dataKey="value" position="right" formatter={(value) => Number(value).toLocaleString()} className="fill-foreground" fontSize={12} />
                    </Bar>
                </BarChart>
            </ChartContainer>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Completed includes successful results and contacted follow-ups with a next follow-up scheduled. Due Today may also be overdue. Upcoming starts tomorrow.</p>
        </section>
    );
}
