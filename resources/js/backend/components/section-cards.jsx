import {
    IconChartLine,
    IconCurrencyDollar,
    IconDeviceDesktop,
    IconTrendingDown,
    IconTrendingUp,
    IconUsers,
} from "@tabler/icons-react";

import { Badge } from "@backend/components/ui/badge";
import {
    Card,
    CardAction,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@backend/components/ui/card";

import { cn } from "../lib/utils";

const cards = [
    {
        label: "Total Revenue",
        value: "$1,250.00",
        change: "+12.5%",
        trend: "up",
        foot: "Trending up this month",
        sub: "Visitors for the last 6 months",
        icon: IconCurrencyDollar,
        color: {
            bg: "bg-blue-50 dark:bg-blue-950/40",
            border: "border-blue-200 dark:border-blue-800",
            icon: "bg-blue-600 text-white",
            label: "text-blue-700 dark:text-blue-300",
            value: "text-blue-950 dark:text-blue-50",
            badge: "bg-blue-600 text-blue-50 border-0",
            footMain: "text-blue-800 dark:text-blue-200",
            footSub: "text-blue-600 dark:text-blue-400",
            divider: "border-blue-200 dark:border-blue-800",
        },
    },
    {
        label: "New Customers",
        value: "1,234",
        change: "-20%",
        trend: "down",
        foot: "Down 20% this period",
        sub: "Acquisition needs attention",
        icon: IconUsers,
        color: {
            bg: "bg-emerald-50 dark:bg-emerald-950/40",
            border: "border-emerald-200 dark:border-emerald-800",
            icon: "bg-emerald-600 text-white",
            label: "text-emerald-700 dark:text-emerald-300",
            value: "text-emerald-950 dark:text-emerald-50",
            badge: "bg-red-600 text-red-50 border-0",
            footMain: "text-emerald-800 dark:text-emerald-200",
            footSub: "text-emerald-600 dark:text-emerald-400",
            divider: "border-emerald-200 dark:border-emerald-800",
        },
    },
    {
        label: "Active Accounts",
        value: "45,678",
        change: "+12.5%",
        trend: "up",
        foot: "Strong user retention",
        sub: "Engagement exceeds targets",
        icon: IconDeviceDesktop,
        color: {
            bg: "bg-amber-50 dark:bg-amber-950/40",
            border: "border-amber-200 dark:border-amber-800",
            icon: "bg-amber-600 text-white",
            label: "text-amber-700 dark:text-amber-300",
            value: "text-amber-950 dark:text-amber-50",
            badge: "bg-emerald-600 text-emerald-50 border-0",
            footMain: "text-amber-800 dark:text-amber-200",
            footSub: "text-amber-600 dark:text-amber-400",
            divider: "border-amber-200 dark:border-amber-800",
        },
    },
    {
        label: "Growth Rate",
        value: "4.5%",
        change: "+4.5%",
        trend: "up",
        foot: "Steady performance increase",
        sub: "Meets growth projections",
        icon: IconChartLine,
        color: {
            bg: "bg-violet-50 dark:bg-violet-950/40",
            border: "border-violet-200 dark:border-violet-800",
            icon: "bg-violet-600 text-white",
            label: "text-violet-700 dark:text-violet-300",
            value: "text-violet-950 dark:text-violet-50",
            badge: "bg-violet-600 text-violet-50 border-0",
            footMain: "text-violet-800 dark:text-violet-200",
            footSub: "text-violet-600 dark:text-violet-400",
            divider: "border-violet-200 dark:border-violet-800",
        },
    },
];

export function SectionCards() {
    return (
        <div className="grid grid-cols-1 gap-4 @xl/main:grid-cols-2 @5xl/main:grid-cols-4">
            {cards.map((card) => {
                const Icon = card.icon;
                const TrendIcon = card.trend === "up" ? IconTrendingUp : IconTrendingDown;

                return (
                    <Card
                        key={card.label}
                        className={cn(
                            "@container/card border shadow-none",
                            card.color.bg,
                            card.color.border
                        )}
                    >
                        <CardHeader className="pb-2">
                            <div
                                className={cn(
                                    "mb-3 flex h-9 w-9 items-center justify-center rounded-xl",
                                    card.color.icon
                                )}
                            >
                                <Icon className="size-5" />
                            </div>

                            <CardDescription
                                className={cn(
                                    "text-xs font-medium uppercase tracking-wide",
                                    card.color.label
                                )}
                            >
                                {card.label}
                            </CardDescription>

                            <CardTitle
                                className={cn(
                                    "text-2xl font-semibold tabular-nums @[250px]/card:text-3xl",
                                    card.color.value
                                )}
                            >
                                {card.value}
                            </CardTitle>

                            <CardAction>
                                <Badge
                                    className={cn("gap-1 text-xs font-medium", card.color.badge)}
                                >
                                    <TrendIcon className="size-3" />
                                    {card.change}
                                </Badge>
                            </CardAction>
                        </CardHeader>

                        <CardFooter
                            className={cn(
                                "flex-col items-start gap-1 border-t pt-3 text-sm",
                                card.color.divider
                            )}
                        >
                            <div
                                className={cn(
                                    "flex items-center gap-1.5 font-medium",
                                    card.color.footMain
                                )}
                            >
                                {card.foot}
                                <TrendIcon className="size-3.5" />
                            </div>
                            <div className={cn("text-xs", card.color.footSub)}>{card.sub}</div>
                        </CardFooter>
                    </Card>
                );
            })}
        </div>
    );
}
