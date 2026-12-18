const TableLoadingSkeleton = ({ showHeader = true, columns = 8 }) => {
    // Always 10 rows as requested
    const rows = Array.from({ length: 10 }, (_, index) => index);
    const headerColumns = Array.from({ length: columns }, (_, index) => index);

    return (
        <div className="h-full overflow-hidden">
            <div className="bg-white dark:bg-cDarkView animate-pulse px-5 w-full">
                {/* Conditional Header */}
                {showHeader && (
                    <>
                        <div className="bg-white dark:bg-cDarkView animate-pulse p-4 border-b border-gray-200 dark:border-cDarkCharcoal">
                            <div className="flex items-center justify-between">
                                {/* Left side - Tabs */}
                                <div className="flex items-center space-x-3">
                                    {Array.from({ length: 3 }).map((_, index) => (
                                        <div key={index} className="flex items-center">
                                            {/* Tab skeleton */}
                                            <div
                                                className={`px-4 py-2 rounded-lg flex items-center space-x-2 ${
                                                    index === 0
                                                        ? "bg-blue-100 dark:bg-blue-900/30"
                                                        : "bg-gray-100 dark:bg-cDarkGray"
                                                }`}
                                            >
                                                <div
                                                    className={`h-4 rounded ${
                                                        index === 0
                                                            ? "bg-blue-300 dark:bg-blue-600 w-20"
                                                            : "bg-gray-300 dark:bg-cDarkCharcoal w-16"
                                                    }`}
                                                />
                                                {/* Badge skeleton for first tab */}
                                                {index === 0 && (
                                                    <div className="w-6 h-5 bg-blue-500 dark:bg-blue-600 rounded-full" />
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Right side - Search and Actions */}
                                <div className="flex items-center space-x-3">
                                    {/* Search skeleton */}
                                    <div className="relative">
                                        <div className="w-80 h-10 bg-gray-100 dark:bg-cDarkGray rounded-lg border border-gray-200 dark:border-cDarkCharcoal flex items-center px-3">
                                            <div className="w-4 h-4 bg-gray-300 dark:bg-cDarkCharcoal rounded mr-3" />
                                            <div className="w-40 h-4 bg-gray-300 dark:bg-cDarkCharcoal rounded" />
                                        </div>
                                    </div>

                                    {/* Action buttons skeleton */}
                                    <div className="flex items-center space-x-2">
                                        {/* Filters button */}
                                        <div className="h-10 bg-gray-100 dark:bg-cDarkGray rounded-lg border border-gray-200 dark:border-cDarkCharcoal flex items-center px-4">
                                            <div className="w-4 h-4 bg-gray-300 dark:bg-cDarkCharcoal rounded mr-2" />
                                            <div className="w-12 h-4 bg-gray-300 dark:bg-cDarkCharcoal rounded" />
                                        </div>

                                        {/* Sort button */}
                                        <div className="h-10 bg-gray-100 dark:bg-cDarkGray rounded-lg border border-gray-200 dark:border-cDarkCharcoal flex items-center px-4">
                                            <div className="w-4 h-4 bg-gray-300 dark:bg-cDarkCharcoal rounded mr-2" />
                                            <div className="w-16 h-4 bg-gray-300 dark:bg-cDarkCharcoal rounded" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Header Column Skeletons */}
                        <div className="flex justify-between px-3 py-2 mt-3 mb-6 bg-gray-200 rounded dark:bg-cGray700 h-fit">
                            {headerColumns.map((_, index) => (
                                <div
                                    key={index}
                                    className="w-24 h-6 bg-white rounded dark:bg-cDarkGray"
                                />
                            ))}
                        </div>
                    </>
                )}

                {/* Table Rows - Always 10 rows */}
                <div className="mt-3">
                    {rows.map((_, index) => (
                        <div
                            key={index}
                            className={`h-6 mb-6 rounded ${
                                index % 2 === 0
                                    ? "bg-gray-100 dark:bg-cDarkGray"
                                    : "bg-gray-200 dark:bg-cGray700"
                            }`}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
};

export default TableLoadingSkeleton;
