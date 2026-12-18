import { Skeleton } from "@backend/components/skeletons/skeleton";

const summarySkeletonTones = [
    "border-indigo-100 bg-indigo-50/70",
    "border-blue-100 bg-blue-50/70",
    "border-amber-100 bg-amber-50/70",
    "border-red-100 bg-red-50/70",
    "border-rose-100 bg-rose-50/70",
    "border-teal-100 bg-teal-50/70",
];

const skeletonAccentFills = [
    "bg-sky-200/80",
    "bg-teal-200/80",
    "bg-amber-200/80",
    "bg-violet-200/80",
    "bg-rose-200/80",
    "bg-slate-300/80",
];

export default function CRMDashboardSkeleton() {
    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="space-y-2">
                <Skeleton className="h-8 w-56 rounded-md" />
                <Skeleton className="h-4 w-[min(420px,80vw)] rounded-md" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
                {summarySkeletonTones.map((tone, index) => (
                    <div key={index} className={`rounded-lg border p-4 shadow-sm ${tone}`}>
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-3">
                                <Skeleton className="h-4 w-24 rounded-md bg-white/80" />
                                <Skeleton className="h-8 w-20 rounded-md bg-white/90" />
                            </div>
                            <Skeleton className="size-10 shrink-0 rounded-md bg-white/80" />
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <DashboardPanelSkeleton variant="bars" />
                <DashboardPanelSkeleton variant="chart" />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <DashboardPanelSkeleton variant="bars" />
                <DashboardPanelSkeleton variant="bars" />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <DashboardPanelSkeleton variant="timeline" />
                <DashboardPanelSkeleton variant="timeline" />
            </div>
        </div>
    );
}

function DashboardPanelSkeleton({ variant }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                    <Skeleton className="h-5 w-40 rounded-md bg-slate-200" />
                    <Skeleton className="h-3 w-56 max-w-[60vw] rounded-md bg-slate-100" />
                </div>
                <Skeleton className="h-8 w-20 rounded-md bg-slate-100" />
            </div>

            {variant === "chart" ? <ChartSkeleton /> : null}
            {variant === "bars" ? <BarsSkeleton /> : null}
            {variant === "donut" ? <DonutSkeleton /> : null}
            {variant === "timeline" ? <TimelineSkeleton /> : null}
            {variant === "calendar" ? <CalendarSkeleton /> : null}
        </div>
    );
}

function ChartSkeleton() {
    return (
        <div className="mt-6 h-64 rounded-md border border-slate-100 bg-slate-50 p-4">
            <div className="flex h-full items-end gap-3">
                {[46, 72, 54, 88, 63, 78].map((height, index) => (
                    <Skeleton key={index} className={`w-full rounded-t-md ${skeletonAccentFills[index % skeletonAccentFills.length]}`} style={{ height: `${height}%` }} />
                ))}
            </div>
        </div>
    );
}

function BarsSkeleton() {
    return (
        <div className="mt-6 space-y-4">
            {[72, 46, 88, 60, 35].map((width, index) => (
                <div key={index} className="space-y-2">
                    <div className="flex justify-between gap-3">
                        <Skeleton className="h-3 w-28 rounded-md bg-slate-200" />
                        <Skeleton className="h-3 w-12 rounded-md bg-slate-100" />
                    </div>
                    <Skeleton className={`h-3 rounded-full ${skeletonAccentFills[index % skeletonAccentFills.length]}`} style={{ width: `${width}%` }} />
                </div>
            ))}
        </div>
    );
}

function DonutSkeleton() {
    return (
        <div className="mt-6 flex items-center gap-5">
            <Skeleton className="size-32 shrink-0 rounded-full bg-gradient-to-br from-sky-100 via-teal-100 to-amber-100" />
            <div className="min-w-0 flex-1 space-y-3">
                {[1, 2, 3, 4].map((item) => (
                    <div key={item} className="flex items-center gap-2">
                        <Skeleton className={`size-3 rounded-full ${skeletonAccentFills[(item - 1) % skeletonAccentFills.length]}`} />
                        <Skeleton className="h-3 w-full rounded-md bg-slate-100" />
                    </div>
                ))}
            </div>
        </div>
    );
}

function TimelineSkeleton() {
    return (
        <div className="mt-6 space-y-4">
            {[1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="flex gap-3">
                    <Skeleton className="size-8 shrink-0 rounded-full bg-sky-100" />
                    <div className="min-w-0 flex-1 space-y-2">
                        <Skeleton className="h-4 w-3/4 rounded-md bg-slate-200" />
                        <Skeleton className="h-3 w-1/2 rounded-md bg-slate-100" />
                    </div>
                </div>
            ))}
        </div>
    );
}

function CalendarSkeleton() {
    return (
        <div className="mt-6 grid grid-cols-7 gap-2">
            {Array.from({ length: 35 }).map((_, index) => (
                <Skeleton key={index} className={`aspect-square rounded-md ${index % 7 === 0 ? "bg-sky-100" : "bg-slate-100"}`} />
            ))}
        </div>
    );
}
