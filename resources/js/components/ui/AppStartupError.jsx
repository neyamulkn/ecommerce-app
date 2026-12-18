export default function AppStartupError({
    title = "We couldn't open this page",
    description = 'A temporary connection or update issue interrupted loading. Refresh the page to try again.',
}) {
    return (
        <div className="relative flex min-h-screen min-h-[100svh] items-center justify-center overflow-hidden bg-slate-50 px-4 py-12 text-slate-900">
            <div
                className="pointer-events-none absolute -left-24 -top-24 size-72 rounded-full bg-orange-200/40 blur-3xl"
                aria-hidden="true"
            />
            <div
                className="pointer-events-none absolute -bottom-24 -right-24 size-72 rounded-full bg-sky-200/40 blur-3xl"
                aria-hidden="true"
            />

            <main
                className="relative w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-6 text-center shadow-xl shadow-slate-200/60 sm:p-10"
                role="alert"
                aria-live="assertive"
            >
                <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 ring-8 ring-orange-50/60">
                    <svg
                        className="size-8"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="M12 9v4" />
                        <path d="M12 17h.01" />
                        <path d="M10.3 3.4 2.5 17a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.4a2 2 0 0 0-3.4 0Z" />
                    </svg>
                </div>

                <p className="mt-7 text-xs font-semibold uppercase tracking-[0.2em] text-orange-600">
                    Page temporarily unavailable
                </p>
                <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {title}
                </h1>
                <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-600 sm:text-base">
                    {description}
                </p>

                <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 active:translate-y-px"
                    title="Refresh the page and try again"
                >
                    <svg
                        className="size-5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 4v5h5" />
                        <path d="M4 13a8.1 8.1 0 0 0 15.5 2M20 20v-5h-5" />
                    </svg>
                    Refresh page
                </button>

                <p className="mt-5 text-xs leading-5 text-slate-500">
                    Still not loading? Check your internet connection and try again in a moment.
                </p>
            </main>
        </div>
    );
}
