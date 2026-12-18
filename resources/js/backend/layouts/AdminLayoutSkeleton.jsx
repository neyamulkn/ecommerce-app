import { Skeleton } from "@backend/components/skeletons/skeleton";

const sidebarRows = Array.from({ length: 7 }, (_, index) => index);

export default function AdminLayoutSkeleton() {
    return (
        <div
            className="flex min-h-svh bg-background"
            role="status"
            aria-live="polite"
            aria-label="Loading admin workspace"
        >
            <aside className="sticky top-0 hidden h-svh w-73 shrink-0 p-5 pr-0 md:block">
                <div className="flex h-full flex-col rounded-2xl bg-sidebar px-3 pt-5 pb-3">
                    <Skeleton className="mb-5 h-10 w-36 rounded-xl bg-sidebar-foreground/10" />
                    <div className="flex-1 space-y-1">
                        {sidebarRows.map((row) => (
                            <div key={row} className="flex h-11 items-center gap-3 px-2.5">
                                <Skeleton className="size-7 shrink-0 rounded-lg bg-sidebar-foreground/10" />
                                <Skeleton
                                    className={`h-3 rounded-full bg-sidebar-foreground/10 ${row % 3 === 0 ? "w-28" : "w-36"}`}
                                />
                            </div>
                        ))}
                    </div>
                </div>
            </aside>

            <div className="min-w-0 flex-1 p-3 md:p-5">
                <header className="flex h-16 items-center gap-3 rounded-2xl border bg-card px-3 sm:pl-4">
                    <Skeleton className="size-10 rounded-full" />
                    <div className="ml-auto flex items-center gap-2.5">
                        <Skeleton className="hidden h-10 w-24 rounded-full sm:block" />
                        <Skeleton className="size-10 rounded-full" />
                        <Skeleton className="size-10 rounded-full" />
                    </div>
                </header>
            </div>
        </div>
    );
}
