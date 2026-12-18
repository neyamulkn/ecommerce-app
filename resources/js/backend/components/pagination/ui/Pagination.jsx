import InfiniteScroll from "@backend/components/pagination/ui/InfiniteScroll";
import LoadMoreButton from "@backend/components/pagination/ui/LoadMoreButton";
import PageNumbers from "@backend/components/pagination/ui/PageNumbers";
import Simple from "@backend/components/pagination/ui/Simple";
import { cn } from "@backend/lib/utils";

const cleanPageSizes = (options, currentSize) =>
    Array.from(
        new Set([
            ...options.map(Number).filter((option) => option > 0),
            ...(currentSize > 0 ? [currentSize] : []),
        ])
    ).sort((first, second) => first - second);

export default function Pagination({
    type = "simple",
    meta = {},
    page = 1,
    setPage,
    cursor = null,
    setCursor,
    loading = false,
    hasMore,
    loadMore,
    showTotal,
    showPerPage,
    perPage = 15,
    onPerPageChange,
    perPageOptions = [15, 25, 50, 100, 500],
    totalLabel = "Total",
    perPageLabel = "Show",
    className,
}) {
    const paginationMeta = meta ?? {};
    const isCursorPagination = paginationMeta.pagination_type === "cursor";
    const currentPage = Number(paginationMeta.current_page || page || 1);
    const total =
        paginationMeta.total === undefined || paginationMeta.total === null
            ? null
            : Number(paginationMeta.total);
    const lastPage = Number(paginationMeta.last_page || 0);
    const pageSize = Number(perPage || paginationMeta.per_page || 0);
    const pageSizes = cleanPageSizes(perPageOptions, pageSize);
    const hasKnownTotal = total !== null && Number.isFinite(total);
    const hasNextPage =
        typeof hasMore === "boolean"
            ? hasMore
            : Boolean(paginationMeta.has_more || (lastPage && currentPage < lastPage));
    const hasPreviousPage = isCursorPagination
        ? Boolean(paginationMeta.previous_cursor)
        : currentPage > 1;

    const canChangePageSize = showPerPage ?? Boolean(onPerPageChange);
    const canShowTotal = showTotal ?? hasKnownTotal;
    const showNavigation =
        hasKnownTotal && pageSize > 0
            ? total > pageSize
            : Boolean(lastPage > 1 || hasNextPage || hasPreviousPage);
    const showFooter = showNavigation || (canChangePageSize && (!hasKnownTotal || total > 0));

    if (!showFooter) return null;

    const from =
        paginationMeta.from ??
        (hasKnownTotal && pageSize > 0 && total > 0 ? (currentPage - 1) * pageSize + 1 : null);
    const to =
        paginationMeta.to ??
        (hasKnownTotal && pageSize > 0 ? Math.min(currentPage * pageSize, total) : null);

    const goNext = () =>
        isCursorPagination ? setCursor?.(paginationMeta.next_cursor) : setPage?.(currentPage + 1);
    const goPrevious = () =>
        isCursorPagination
            ? setCursor?.(paginationMeta.previous_cursor)
            : setPage?.(currentPage - 1);

    const summaryInfo = (
        <div className="flex flex-wrap items-center gap-4">
            {canChangePageSize ? (
                <label className="flex items-center gap-2 text-sm text-cGray900 dark:text-cDarkText">
                    <span>{perPageLabel}:</span>
                    <select
                        value={pageSize || ""}
                        onChange={(event) => onPerPageChange?.(Number(event.target.value))}
                        disabled={loading}
                        className="h-9 min-w-20 rounded-br8 border border-cGray200 bg-white px-2 text-sm outline-none transition-all duration-200 focus:border-cPrimary600 disabled:bg-cGray100 disabled:text-cTextLightGray dark:border-cDarkCharcoal dark:bg-cDarkView"
                    >
                        {pageSizes.map((option) => (
                            <option key={option} value={option}>
                                {option}
                            </option>
                        ))}
                    </select>
                </label>
            ) : null}

            {canShowTotal && hasKnownTotal ? (
                <span className="text-sm text-cGray900 dark:text-cDarkText">
                    {from && to
                        ? `Showing ${from} to ${to} of ${total}`
                        : `${totalLabel}: ${total}`}
                </span>
            ) : null}
        </div>
    );

    if (type === "infiniteScroll") {
        return (
            <div
                className={cn(
                    "flex min-h-12 items-center justify-between gap-3 border-t common-border-color px-4 text-sm text-cTextLightGray",
                    className
                )}
            >
                {summaryInfo}
                {showNavigation ? (
                    <InfiniteScroll
                        loading={loading}
                        hasMore={hasNextPage}
                        loadMore={loadMore || goNext}
                    />
                ) : null}
            </div>
        );
    }

    if (type === "loadMoreButton") {
        return (
            <div
                className={cn(
                    "flex items-center justify-between border-t common-border-color px-4 py-3 text-sm text-cTextLightGray",
                    className
                )}
            >
                {summaryInfo}
                {showNavigation ? (
                    <LoadMoreButton
                        page={currentPage}
                        meta={paginationMeta}
                        loading={loading}
                        hasMore={hasNextPage}
                        loadMore={loadMore || goNext}
                    />
                ) : null}
            </div>
        );
    }

    return (
        <div
            className={cn(
                "flex flex-col gap-3 border-t common-border-color px-4 py-3 text-sm text-cTextLightGray sm:flex-row sm:items-center sm:justify-between",
                className
            )}
        >
            {summaryInfo}
            {showNavigation ? (
                !isCursorPagination && (lastPage || type === "paginate") ? (
                    <PageNumbers
                        compact
                        meta={paginationMeta}
                        page={currentPage}
                        setPage={setPage}
                        loading={loading}
                    />
                ) : (
                    <Simple
                        meta={paginationMeta}
                        page={currentPage}
                        setPage={setPage}
                        loading={loading}
                        hasMore={hasNextPage}
                        hasPrevious={hasPreviousPage}
                        onNext={goNext}
                        onPrevious={goPrevious}
                        disablePrevious={isCursorPagination ? !cursor && !hasPreviousPage : false}
                    />
                )
            ) : null}
        </div>
    );
}
