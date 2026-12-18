export default function LeadDetailsSkeleton() {
    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="animate-pulse rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-start gap-3">
                        <div className="h-9 w-9 rounded-md bg-slate-200" />
                        <div className="space-y-2">
                            <div className="h-7 w-56 rounded-md bg-slate-200" />
                            <div className="h-4 w-36 rounded-md bg-slate-100" />
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <div className="h-9 w-24 rounded-md bg-slate-100" />
                        <div className="h-9 w-28 rounded-md bg-slate-100" />
                        <div className="h-9 w-24 rounded-md bg-slate-200" />
                    </div>
                </div>
            </div>

            <div className="grid gap-3 md:grid-cols-5">
                {Array.from({ length: 5 }).map((_, index) => (
                    <div key={index} className="animate-pulse rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="h-4 w-24 rounded-md bg-slate-100" />
                        <div className="mt-3 h-7 w-16 rounded-md bg-slate-200" />
                    </div>
                ))}
            </div>

            <div className="animate-pulse rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex gap-2 overflow-hidden">
                    {Array.from({ length: 7 }).map((_, index) => (
                        <div key={index} className="h-10 w-28 shrink-0 rounded-md bg-slate-100" />
                    ))}
                </div>
                <div className="mt-5 grid gap-4 lg:grid-cols-3">
                    <div className="space-y-3 lg:col-span-2">
                        <div className="h-5 w-40 rounded-md bg-slate-200" />
                        <div className="h-4 w-full rounded-md bg-slate-100" />
                        <div className="h-4 w-5/6 rounded-md bg-slate-100" />
                        <div className="h-4 w-2/3 rounded-md bg-slate-100" />
                    </div>
                    <div className="h-48 rounded-md bg-slate-100" />
                </div>
            </div>
        </div>
    );
}
