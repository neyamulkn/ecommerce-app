import { Spinner } from "@backend/components/ui/spinner";

function AppLoadingScreen({
    label = "Loading application",
    description = "Please wait while the application is getting ready.",
}) {
    return (
        <div className="relative flex min-h-svh items-center justify-center overflow-hidden bg-background px-6 py-10">
            <div className="absolute inset-x-0 top-0 h-56 bg-linear-to-b from-muted/80 to-transparent" />
            <div className="absolute -top-24 right-[-6rem] size-72 rounded-full bg-primary/10 blur-3xl" />
            <div className="absolute -bottom-32 left-[-7rem] size-80 rounded-full bg-muted blur-3xl" />

            <div
                className="relative w-full max-w-md rounded-3xl border border-border/80 bg-card/90 p-6 shadow-xl backdrop-blur-sm sm:p-8"
                role="status"
                aria-live="polite"
            >
                <div>
                    <div className="flex items-center gap-3">
                        <Spinner className="size-5 text-primary" />
                        <h1 className="text-lg font-semibold text-foreground">{label}</h1>
                    </div>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
                </div>

                <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className="h-full w-2/3 animate-pulse rounded-full bg-primary" />
                </div>

                <div className="mt-6 space-y-3 rounded-2xl border border-border/70 bg-muted/40 p-4">
                    <div className="flex items-center gap-3">
                        <div className="size-9 animate-pulse rounded-xl bg-muted" />
                        <div className="flex-1 space-y-2">
                            <div className="h-2.5 w-2/3 animate-pulse rounded-full bg-muted" />
                            <div className="h-2 w-1/2 animate-pulse rounded-full bg-muted" />
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        <div className="h-12 animate-pulse rounded-xl bg-background" />
                        <div className="h-12 animate-pulse rounded-xl bg-background" />
                        <div className="h-12 animate-pulse rounded-xl bg-background" />
                    </div>
                </div>
            </div>
        </div>
    );
}

export { AppLoadingScreen };
