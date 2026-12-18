export default function TranslationPagination({
    currentPage,
    perPage,
    totalPages,
    totalCount,
    visibleCount,
    onPageChange,
    onPerPageChange,
}) {
    if (totalCount <= perPage) {
        return null;
    }

    return (
        <div className="mt-6 flex items-center justify-between rounded bg-gray-50 p-4">
            <div className="flex items-center gap-4">
                <label className="flex items-center gap-2">
                    <span className="text-sm">Per Page:</span>
                    <select
                        value={perPage}
                        onChange={(event) => onPerPageChange(Number(event.target.value))}
                        className="rounded border px-2 py-1"
                    >
                        <option value="25">25</option>
                        <option value="50">50</option>
                        <option value="100">100</option>
                        <option value="200">200</option>
                        <option value="500">500</option>
                        <option value="1000">1000</option>
                    </select>
                </label>
                <span className="text-sm text-gray-600">
                    Showing {visibleCount > 0 ? ((currentPage - 1) * perPage) + 1 : 0} to {Math.min(currentPage * perPage, totalCount)} of {totalCount}
                </span>
            </div>

            <div className="flex items-center gap-2">
                <button
                    onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    className={`rounded border px-3 py-1 ${currentPage === 1 ? "cursor-not-allowed bg-gray-200 text-gray-400" : "bg-white hover:bg-gray-100"}`}
                >
                    Previous
                </button>

                <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                        <button
                            key={page}
                            onClick={() => onPageChange(page)}
                            className={`rounded border px-3 py-1 ${
                                currentPage === page
                                    ? "bg-blue-500 text-white"
                                    : "bg-white hover:bg-gray-100"
                            }`}
                        >
                            {page}
                        </button>
                    ))}
                </div>

                <button
                    onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                    className={`rounded border px-3 py-1 ${currentPage === totalPages ? "cursor-not-allowed bg-gray-200 text-gray-400" : "bg-white hover:bg-gray-100"}`}
                >
                    Next
                </button>
            </div>
        </div>
    );
}
