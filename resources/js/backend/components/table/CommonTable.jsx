/* eslint-disable import/order */
import { ArrowRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef } from "react";

import NextArrowGrayIcon from "@/backend/assets/svgIcon/PreviousArrowIcon";
import { useIsMobile } from "@/backend/hooks/use-mobile";

import CommonTitle from "../CommonTitle";
import CommonSearchBox from "../input/CommonSearchBox";
import InputSelect from "../input/InputSelect";
import EmptyTable from "./Empty";
import TableHeader from "./TableHeader";
import TableLoadingSkeleton from "./TableSkeleton";

const CommonTable = ({
    tableWidth = "w-full",
    topBar,
    isShowCheckbox = false,
    items,
    showPagination = false,
    headers = [],
    showSearchBox = false,

    isLoading = false,
    topBorder = true,
    topRightComponent = <></>,
    titleRightComponent = <></>,
    topLeftComponent = <div></div>,
    showBorder = true,
    topContentBottomPadding = "mb-2 md:mb-3",
    tableList = [],
    emptyBody,
    searchValue = "",
    searchOnClear,
    paginationOnClick = () => {},
    onChangeSearch = () => {},
    isFilterApply = false,
    tableTitle = "",
    searchPlaceholder = "Search",
    width,
    rounded = "rounded-br12",
    sortCurrentValue,

    fromOverview = false,
    filterAppliedNotFoundTitle = "No Data Found!",
    filterAppliedNotFoundDesc = "Try adjusting your search or filter to find what your looking for.",
    headerAlignments = [],
    checkboxClick,
    isAllSelected = false,
    minHeight = tableList?.data?.length < 10
        ? tableList?.data?.length > 0
            ? "min-h-[71vh]"
            : ""
        : "",
    tutorialGuide,
    requiredHeaders = [],
    onLimitChange,
    currentLimit = 10,
}) => {
    const isMobileView = useIsMobile();

    const hasDataLoadedBefore = useRef(false);
    const isFirstLoad = useRef(true);

    const hasTableData = useMemo(() => {
        return tableList?.data?.length > 0 || tableList?.length > 0;
    }, [tableList?.data?.length, tableList?.length]);

    useEffect(() => {
        if (hasTableData && !hasDataLoadedBefore.current) {
            hasDataLoadedBefore.current = true;
            isFirstLoad.current = false;
        }
    }, [hasTableData]);

    useEffect(() => {
        if (!hasTableData && !isLoading && hasDataLoadedBefore.current) {
            isFirstLoad.current = false;
        }
    }, [hasTableData, isLoading]);

    const cardTable = useMemo(() => {
        return `dark:bg-cDarkView bg-white ${
            showBorder
                ? `${
                      fromOverview ? "border-x border-b" : "border"
                  } md:pt-4 pt-2 dark:border-cDarkCharcoal border-cBorderGrayLight`
                : ""
        } shadow-sales-report`;
    }, [fromOverview, showBorder]);

    const containerWidth = useMemo(() => {
        return tableWidth || (isMobileView ? "w-[calc(100vw-33px)]" : "w-screen-minus-80");
    }, [tableWidth, isMobileView]);

    const containerClasses = useMemo(() => {
        return `dark:bg-cDarkView ${minHeight} ${containerWidth} h-fit dark:text-cDarkText ${rounded} ${cardTable}`;
    }, [minHeight, containerWidth, rounded, cardTable]);

    const paginationData = useMemo(() => {
        const currentPage = Number(tableList?.pagination?.currentPage);
        const totalPages = Number(tableList?.pagination?.totalPages);
        return { currentPage, totalPages };
    }, [tableList?.pagination?.currentPage, tableList?.pagination?.totalPages]);

    const showTitleSection = useMemo(() => {
        return tableTitle || titleRightComponent;
    }, [tableTitle, titleRightComponent]);

    const showPaginationControls = useMemo(() => {
        return (
            hasTableData &&
            showPagination &&
            tableList?.pagination &&
            !(tableList?.pagination?.totalPages === 1 && tableList?.data?.length < 11)
        );
    }, [hasTableData, showPagination, tableList?.pagination, tableList?.data?.length]);

    const isSearchOrFilterLoading = useMemo(() => {
        return isLoading && !isFirstLoad.current;
    }, [isLoading]);

    const pageNumbers = useMemo(() => {
        const { currentPage, totalPages } = paginationData;
        const numbers = [];

        if (totalPages <= 5) {
            for (let i = 1; i <= totalPages; i++) {
                numbers.push(i);
            }
        } else {
            if (currentPage <= 3) {
                numbers.push(1, 2, 3, 4, 5, "...", totalPages);
            } else if (currentPage >= totalPages - 2) {
                numbers.push(1, "...", totalPages - 2, totalPages - 1, totalPages);
            } else {
                numbers.push(
                    1,
                    "...",
                    currentPage - 1,
                    currentPage,
                    currentPage + 1,
                    "...",
                    totalPages
                );
            }
        }
        return numbers;
    }, [paginationData]);

    const handleSearchChange = useCallback(
        (value) => {
            onChangeSearch(value);
        },
        [onChangeSearch]
    );

    const handlePageClick = useCallback(
        (page) => {
            if (typeof page === "number") {
                paginationOnClick(page);
            }
        },
        [paginationOnClick]
    );

    const handlePreviousClick = useCallback(() => {
        const { currentPage } = paginationData;
        if (currentPage > 1) {
            paginationOnClick(currentPage - 1);
        }
    }, [paginationData, paginationOnClick]);

    const handleNextClick = useCallback(() => {
        const { currentPage, totalPages } = paginationData;
        if (currentPage < totalPages) {
            paginationOnClick(currentPage + 1);
        }
    }, [paginationData, paginationOnClick]);

    const handleLimitChange = useCallback(
        (value) => {
            if (onLimitChange) {
                onLimitChange(value);
            }
        },
        [onLimitChange]
    );

    const limitOptions = useMemo(() => {
        const options = [
            { label: "10", value: 10 },
            { label: "25", value: 25 },
            { label: "50", value: 50 },
        ];

        const dataLength = tableList?.data?.length || 0;

        if (dataLength > 0 && dataLength <= 50 && ![10, 25, 50].includes(dataLength)) {
            options.push({
                label: `${dataLength}`,
                value: dataLength,
            });
        }

        return options;
    }, [tableList?.data?.length]);

    const emptyTableRow = useMemo(
        () => (
            <tr>
                <td colSpan={headers.length} className="py-25 text-center">
                    <div className="flex flex-col items-center justify-center">
                        {/* <TableFilteredNotFound /> */}
                        <p className="text-lg font-semibold text-gray-900 mt-4">
                            {filterAppliedNotFoundTitle}
                        </p>
                        {!fromOverview && (
                            <p className="text-sm text-cGray600 dark:text-cGray100 max-w-xl">
                                {filterAppliedNotFoundDesc}
                            </p>
                        )}
                    </div>
                </td>
            </tr>
        ),
        [filterAppliedNotFoundDesc, filterAppliedNotFoundTitle, fromOverview, headers.length]
    );

    const renderTableContent = useCallback(
        () => (
            <>
                <div className={topContentBottomPadding}>
                    {topBar && <div className="px-2 md:px-6 md:mb-3 mb-2">{topBar}</div>}
                    <div className="flex flex-wrap md:flex-row flex-col justify-start items-start md:items-center md:justify-between lg:gap-5 md:gap-3 gap-2 px-2 md:px-4">
                        <div className="flex items-center justify-center md:w-fit w-full">
                            {topLeftComponent}
                        </div>
                        <div className="md:w-fit w-full flex flex-wrap md:items-center justify-end lg:gap-5 md:gap-3 gap-1 md:flex-row flex-col">
                            {showSearchBox && (
                                <CommonSearchBox
                                    value={searchValue}
                                    onChange={handleSearchChange}
                                    searchOnClear={searchOnClear}
                                    placeholder={searchPlaceholder}
                                    isWidthFull={true}
                                    autoFocus={false}
                                />
                            )}
                            <div className="flex items-center justify-between gap-x-3">
                                {topRightComponent}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="overflow-x-auto overflow-y-hidden custom-scroller">
                    <div className="min-w-fit w-full">
                        <table
                            className={`min-w-full w-full ${
                                topBorder && "border-t"
                            } common-border-color`}
                        >
                            <TableHeader
                                isShowCheckbox={isShowCheckbox}
                                headers={headers}
                                headerAlignments={headerAlignments}
                                requiredHeaders={requiredHeaders}
                                checkboxClick={checkboxClick}
                                isAllSelected={isAllSelected}
                            />
                            {isSearchOrFilterLoading ? (
                                <tbody className="w-full">
                                    <tr>
                                        <td colSpan={headers.length}>
                                            <TableLoadingSkeleton showHeader={false} />
                                        </td>
                                    </tr>
                                </tbody>
                            ) : (
                                <tbody>{hasTableData ? <>{items}</> : emptyTableRow}</tbody>
                            )}
                        </table>
                    </div>
                </div>
            </>
        ),
        [
            topContentBottomPadding,
            topBar,
            topLeftComponent,
            showSearchBox,
            searchValue,
            handleSearchChange,
            searchOnClear,
            searchPlaceholder,
            topRightComponent,
            topBorder,
            isShowCheckbox,
            headers,
            headerAlignments,
            checkboxClick,
            isAllSelected,
            isSearchOrFilterLoading,
            hasTableData,
            items,
            emptyTableRow,
            requiredHeaders,
        ]
    );

    const mainContent = useMemo(() => {
        if (isLoading && isFirstLoad.current) {
            return <TableLoadingSkeleton columns={headers.length} showHeader={true} />;
        }

        if (hasTableData || isFilterApply || searchValue || sortCurrentValue) {
            return renderTableContent();
        }

        if (emptyBody) {
            return emptyBody;
        }

        return <EmptyTable />;
    }, [
        isLoading,
        hasTableData,
        isFilterApply,
        searchValue,
        sortCurrentValue,
        emptyBody,
        headers.length,
        renderTableContent,
    ]);

    return (
        <>
            <div>
                {showTitleSection && (
                    <div className="flex justify-between pb-5 gap-y-3 flex-wrap">
                        <CommonTitle title={tableTitle} />
                        <div className="flex items-center gap-x-3">
                            {tutorialGuide && tutorialGuide}
                            {(isFilterApply || hasTableData) && <div>{titleRightComponent}</div>}
                        </div>
                    </div>
                )}

                <div style={{ width: width }} className={containerClasses}>
                    {mainContent}
                </div>

                {showPaginationControls && (
                    <div className="flex flex-col md:flex-row items-center md:justify-between justify-center mt-4">
                        {onLimitChange && (
                            <div className="flex items-center gap-x-2 mb-2 md:mb-0 max-w-fit">
                                <span className="text-fs12 text-cGray600 dark:text-cGray400 font-medium whitespace-nowrap">
                                    Show
                                </span>
                                <InputSelect
                                    className="min-w-[70px]"
                                    triggerClassName="h-9 min-h-9"
                                    placeholder=""
                                    value={currentLimit}
                                    options={limitOptions}
                                    onChange={handleLimitChange}
                                    ariaLabel="Items per page"
                                />
                                <span className="text-fs12 text-cGray600 dark:text-cGray400 font-medium whitespace-nowrap">
                                    per page
                                </span>
                            </div>
                        )}
                        <div className="w-full flex items-center justify-center gap-x-1.5 md:gap-x-2">
                            <button
                                onClick={handlePreviousClick}
                                disabled={paginationData.currentPage === 1}
                                className={`md:px-3.5 px-1.5 max-h-7 min-h-7 md:max-h-9 md:min-h-9  flex justify-center items-center gap-x-1 font-fw500 dark:bg-cDarkGray bg-cWhite text-sm text-cGray600 leading-5 border common-border-color rounded-br6 ${
                                    paginationData.currentPage === 1
                                        ? "cursor-not-allowed opacity-50"
                                        : "cursor-pointer"
                                }`}
                            >
                                <NextArrowGrayIcon />
                                <span className="hidden md:inline">Previous</span>
                            </button>

                            {pageNumbers.map((page, index) => (
                                <div
                                    key={index}
                                    onClick={() => handlePageClick(page)}
                                    className={`md:px-2.5 px-1.5 md:size-7 size-6 flex justify-center items-center rounded-br6 leading-6 text-sm font-fw500 hover:bg-cGray200 dark:hover:bg-cDarkGray ${
                                        paginationData.currentPage === page
                                            ? "bg-cPrimary600 text-cHintBlue hover:bg-cPrimary700"
                                            : "cursor-pointer text-cGray500"
                                    }`}
                                >
                                    {page}
                                </div>
                            ))}

                            <button
                                onClick={handleNextClick}
                                disabled={paginationData.currentPage === paginationData.totalPages}
                                className={`md:px-3.5 px-1.5 max-h-7 min-h-7 md:max-h-9 md:min-h-9 flex justify-center items-center font-fw500 gap-x-1 bg-cWhite dark:bg-cDarkGray text-sm text-cGray500 leading-5 border common-border-color rounded-br6 ${
                                    paginationData.currentPage === paginationData.totalPages
                                        ? "cursor-not-allowed opacity-50"
                                        : "cursor-pointer"
                                }`}
                            >
                                <span className="hidden md:inline">Next</span>
                                <ArrowRight />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </>
    );
};

export default CommonTable;
