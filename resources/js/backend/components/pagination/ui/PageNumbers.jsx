import { cn } from "@backend/lib/utils";

export default function PageNumbers({ meta, page:currentPage, setPage, loading = false, compact = false, className }) {
    if (!meta) return;
    const totalPages = Number(meta.last_page || 1);
    const page = Number(currentPage || meta.current_page || 1);
    const handlePageClick = (nextPage) => {
        if (nextPage === '...' || nextPage < 1 || nextPage > totalPages || loading) return;
        setPage(nextPage);
    };



    const getPageNumbers = () => {
        const pages = [];
        const showMax = 5; // Show first 5 pages before truncating
        const siblingCount = 1; // Number of pages to show immediately before/after current

        const leftSiblingIndex = Math.max(page - siblingCount, 1);
        const rightSiblingIndex = Math.min(page + siblingCount, totalPages);

        const showLeftEllipsis = leftSiblingIndex > 2;
        const showRightEllipsis = rightSiblingIndex < totalPages - 1;

        //Total pages is small, show all numbers
        if (totalPages <= showMax + 2) {
            for (let i = 1; i <= totalPages; i++) {
                pages.push(i);
            }
        } else {
            //Show dots logic
            if (showLeftEllipsis && showRightEllipsis) {
                // Show both ellipses
                pages.push(1, '...');
                for (let i = leftSiblingIndex; i <= rightSiblingIndex; i++) pages.push(i);
                pages.push('...', totalPages);
            } else if (!showLeftEllipsis) {
                // Show right ellipsis only (near the start)
                for (let i = 1; i <= showMax; i++) pages.push(i);
                pages.push('...', totalPages);
            } else if (!showRightEllipsis) {
                // Show left ellipsis only (near the end)
                pages.push(1, '...');
                for (let i = totalPages - showMax + 1; i <= totalPages; i++) pages.push(i);
            }
        }
        return pages;
    };

    const controls = (
        <nav className="isolate inline-flex items-center gap-1" aria-label="Pagination">
            <button
                disabled={page === 1 || loading}
                onClick={() => handlePageClick(page - 1)}
                className="relative inline-flex h-9 items-center rounded-br8 border border-cGray200 bg-white px-3 text-sm font-medium text-cGray700 transition-all hover:bg-cGray100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cDarkCharcoal dark:bg-cDarkView"
            >
                Previous
            </button>

            <div className="hidden items-center gap-1 sm:flex">
                {getPageNumbers().map((pageNo, index) => (
                    <button
                        key={`${pageNo}-${index}`}
                        type="button"
                        disabled={pageNo === '...' || loading}
                        onClick={() => handlePageClick(pageNo)}
                        className={cn(
                            "h-9 min-w-9 rounded-br8 px-2 text-sm font-medium transition-all disabled:cursor-default",
                            pageNo === page
                                ? "bg-cPrimary600 text-white shadow-sm"
                                : pageNo === '...'
                                    ? "text-cTextLightGray"
                                    : "border border-cGray200 bg-white text-cGray700 hover:bg-cHintBlue hover:text-cPrimary700 dark:border-cDarkCharcoal dark:bg-cDarkView"
                        )}
                    >
                        {pageNo}
                    </button>
                ))}
            </div>

            <button
                disabled={page === totalPages || loading}
                onClick={() => handlePageClick(page + 1)}
                className="relative inline-flex h-9 items-center rounded-br8 border border-cGray200 bg-white px-3 text-sm font-medium text-cGray700 transition-all hover:bg-cGray100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cDarkCharcoal dark:bg-cDarkView"
            >
                Next
            </button>
        </nav>
    );

    if (compact) {
        return <div className={cn("flex items-center justify-end", className)}>{controls}</div>;
    }

    return (
        <div className="flex items-center justify-between mt-2 rounded-sm border-gray-200 bg-white px-4 py-3 sm:px-6">
            {/* Mobile View: Simple Next/Prev */}
            <div className="flex flex-1 justify-between sm:hidden">
                <button
                onClick={() => handlePageClick(page - 1)}
                disabled={page === 1 || loading}
                className="relative inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-all active:scale-95"
                >
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20"><path d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" /></svg> Previous
                </button>
                <button
                onClick={() => handlePageClick(page + 1)}
                disabled={page === totalPages || loading}
                className="relative ml-3 inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-all active:scale-95"
                >
                Next <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20"><path d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" /></svg>
                </button>
            </div>

            {/* Desktop View */}
            <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
                <div>
                <p className="text-sm text-gray-700">
                    Showing page <span className="font-semibold text-indigo-600">{page}</span> of <span className="font-semibold">{totalPages}</span>
                </p>
                </div>

                <div>
                    {controls}
                </div>
            </div>
        </div>
    );
}
