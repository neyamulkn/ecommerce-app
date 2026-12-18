export default function Simple({
    meta = {},
    page,
    setPage,
    loading = false,
    hasMore,
    hasPrevious,
    onNext,
    onPrevious,
    disablePrevious = false,
}) {
    const currentPage = Number(meta.current_page || page || 1);
    const moreAvailable =
        typeof hasMore === "boolean"
            ? hasMore
            : (meta.has_more ?? (meta.last_page ? currentPage < Number(meta.last_page) : true));

    return (
        <div className="flex flex-1 justify-end">
            <button
                type="button"
                onClick={onPrevious || (() => setPage(currentPage - 1))}
                disabled={
                    disablePrevious ||
                    (typeof hasPrevious === "boolean" ? !hasPrevious : currentPage === 1) ||
                    loading
                }
                className="relative inline-flex h-9 items-center rounded-br8 border border-cGray200 bg-white px-3 text-sm font-medium text-cGray700 transition-all hover:bg-cGray100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cDarkCharcoal dark:bg-cDarkView"
            >
                Previous
            </button>
            <button
                type="button"
                onClick={onNext || (() => setPage(currentPage + 1))}
                disabled={!moreAvailable || loading}
                className="relative ml-2 inline-flex h-9 items-center rounded-br8 border border-cGray200 bg-white px-3 text-sm font-medium text-cGray700 transition-all hover:bg-cGray100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cDarkCharcoal dark:bg-cDarkView"
            >
                Next
            </button>
        </div>
    );
}
