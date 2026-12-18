"use client";

import { IconDeviceDesktop, IconDeviceMobile, IconTrendingUp } from "@tabler/icons-react";
import * as React from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";

import InputSelect from "@backend/components/input/InputSelect";
import { Badge } from "@backend/components/ui/badge";
import {
    Card,
    CardAction,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@backend/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@backend/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@backend/components/ui/toggle-group";
import { useIsMobile } from "@backend/hooks/use-mobile";
import { cn } from "@backend/lib/utils";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";

// ─── Sample data (replace with API response) ─────────────────────────────────

const SAMPLE_DATA = [
    { date: "2024-04-01", desktop: 222, mobile: 150 },
    { date: "2024-04-02", desktop: 97, mobile: 180 },
    { date: "2024-04-03", desktop: 167, mobile: 120 },
    { date: "2024-04-04", desktop: 242, mobile: 260 },
    { date: "2024-04-05", desktop: 373, mobile: 290 },
    { date: "2024-04-06", desktop: 301, mobile: 340 },
    { date: "2024-04-07", desktop: 245, mobile: 180 },
    { date: "2024-04-08", desktop: 409, mobile: 320 },
    { date: "2024-04-09", desktop: 59, mobile: 110 },
    { date: "2024-04-10", desktop: 261, mobile: 190 },
    // ... add remaining days or replace with API data
];

// ─── Chart config ─────────────────────────────────────────────────────────────

const chartConfig = {
    visitors: { label: "Visitors" },
    desktop: { label: "Desktop", color: "var(--color-chart-desktop, #185FA5)" },
    mobile: { label: "Mobile", color: "var(--color-chart-mobile, #1D9E75)" },
};

// ─── Stat pill ────────────────────────────────────────────────────────────────

function StatPill({ label, value, variant = "neutral" }) {
    return (
        <div className="flex flex-1 flex-col gap-0.5 rounded-lg bg-muted/50 px-3 py-2">
            <span className="text-[10px] text-muted-foreground">{label}</span>
            <span
                className={cn(
                    "text-sm font-medium tabular-nums",
                    variant === "up" && "text-emerald-600 dark:text-emerald-400",
                    variant === "down" && "text-red-600 dark:text-red-400",
                    variant === "neutral" && "text-foreground"
                )}
            >
                {value}
            </span>
        </div>
    );
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ChartAreaInteractive({
    data = SAMPLE_DATA,
    title = "Visitor Traffic",
    description,
    isLoading = false,
}) {
    const isMobile = useIsMobile();
    const [timeRange, setTimeRange] = React.useState("90d");

    React.useEffect(() => {
        if (isMobile) setTimeRange("7d");
    }, [isMobile]);

    const filteredData = React.useMemo(() => {
        const days = timeRange === "30d" ? 30 : timeRange === "7d" ? 7 : 90;
        const ref = new Date("2024-06-30");
        const start = new Date(ref);
        start.setDate(start.getDate() - days);
        return data.filter((d) => new Date(d.date) >= start);
    }, [data, timeRange]);

    const stats = React.useMemo(() => {
        const total = filteredData.reduce((s, d) => s + d.desktop + d.mobile, 0);
        const deskTotal = filteredData.reduce((s, d) => s + d.desktop, 0);
        const mobTotal = filteredData.reduce((s, d) => s + d.mobile, 0);
        return {
            total: total.toLocaleString(),
            desktop: deskTotal.toLocaleString(),
            mobile: mobTotal.toLocaleString(),
        };
    }, [filteredData]);

    const labelledDesc =
        description ??
        (isMobile
            ? "Last " +
              (timeRange === "7d" ? "7 days" : timeRange === "30d" ? "30 days" : "3 months")
            : "Total visitors for the selected period");

    return (
        <Card className="@container/card overflow-hidden">
            <CardHeader className="flex flex-col gap-1 pb-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-0.5">
                    <CardTitle className="text-base font-semibold">{title}</CardTitle>
                    <CardDescription>{labelledDesc}</CardDescription>
                </div>

                <CardAction className="flex items-center gap-2">
                    {/* Desktop: toggle group */}
                    <ToggleGroup
                        type="single"
                        value={timeRange}
                        onValueChange={(v) => v && setTimeRange(v)}
                        variant="outline"
                        className="hidden *:data-[slot=toggle-group-item]:px-4! @[640px]/card:flex"
                    >
                        <ToggleGroupItem value="90d">3 months</ToggleGroupItem>
                        <ToggleGroupItem value="30d">30 days</ToggleGroupItem>
                        <ToggleGroupItem value="7d">7 days</ToggleGroupItem>
                    </ToggleGroup>

                    {/* Mobile: select */}
                    <InputSelect
                        className="w-36 @[640px]/card:hidden"
                        triggerClassName="min-h-8 py-1"
                        ariaLabel="Select time range"
                        value={timeRange}
                        onChange={setTimeRange}
                        options={[
                            { value: "90d", label: "Last 3 months" },
                            { value: "30d", label: "Last 30 days" },
                            { value: "7d", label: "Last 7 days" },
                        ]}
                    />
                </CardAction>
            </CardHeader>

            {/* Legend */}
            <div className="flex items-center gap-4 px-6 pb-2">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <IconDeviceDesktop className="size-3.5 text-blue-600" />
                    <span>Desktop</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <IconDeviceMobile className="size-3.5 text-emerald-600" />
                    <span>Mobile</span>
                </div>
                <Badge variant="outline" className="ml-auto gap-1 text-xs">
                    <IconTrendingUp className="size-3" />
                    Live
                </Badge>
            </div>

            <CardContent className="px-2 pt-0 sm:px-4">
                {isLoading ? (
                    <div className="flex h-55 items-center justify-center">
                        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    </div>
                ) : (
                    <ChartContainer config={chartConfig} className="aspect-auto h-55 w-full">
                        <AreaChart
                            data={filteredData}
                            margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
                        >
                            <defs>
                                <linearGradient id="gradDesktop" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#185FA5" stopOpacity={0.18} />
                                    <stop offset="95%" stopColor="#185FA5" stopOpacity={0.02} />
                                </linearGradient>
                                <linearGradient id="gradMobile" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#1D9E75" stopOpacity={0.15} />
                                    <stop offset="95%" stopColor="#1D9E75" stopOpacity={0.02} />
                                </linearGradient>
                            </defs>

                            <CartesianGrid
                                vertical={false}
                                strokeDasharray="3 3"
                                stroke="currentColor"
                                strokeOpacity={0.07}
                            />

                            <XAxis
                                dataKey="date"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={8}
                                minTickGap={36}
                                tick={{
                                    fontSize: 11,
                                    fill: "currentColor",
                                    opacity: 0.5,
                                }}
                                tickFormatter={(v) =>
                                    formatDateTime(v, "M d", "date")
                                }
                            />

                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                tickMargin={4}
                                width={36}
                                tick={{
                                    fontSize: 11,
                                    fill: "currentColor",
                                    opacity: 0.5,
                                }}
                                tickFormatter={(v) =>
                                    v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                                }
                            />

                            <ChartTooltip
                                cursor={{
                                    stroke: "currentColor",
                                    strokeOpacity: 0.1,
                                }}
                                content={
                                    <ChartTooltipContent
                                        labelFormatter={(v) =>
                                            formatDateTime(v, "M d", "date")
                                        }
                                        indicator="dot"
                                    />
                                }
                            />

                            <Area
                                dataKey="mobile"
                                type="monotone"
                                stroke="#1D9E75"
                                strokeWidth={2}
                                fill="url(#gradMobile)"
                                dot={false}
                                activeDot={{ r: 4, strokeWidth: 0 }}
                            />
                            <Area
                                dataKey="desktop"
                                type="monotone"
                                stroke="#185FA5"
                                strokeWidth={2}
                                fill="url(#gradDesktop)"
                                dot={false}
                                activeDot={{ r: 4, strokeWidth: 0 }}
                            />
                        </AreaChart>
                    </ChartContainer>
                )}

                {/* Summary stats */}
                <div className="mt-3 flex gap-2 border-t pt-3">
                    <StatPill label="Total visits" value={stats.total} />
                    <StatPill label="Desktop" value={stats.desktop} />
                    <StatPill label="Mobile" value={stats.mobile} />
                </div>
            </CardContent>
        </Card>
    );
}
