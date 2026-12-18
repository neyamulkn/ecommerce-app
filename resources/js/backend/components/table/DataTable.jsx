import { createContext, isValidElement, memo, useContext, useMemo } from "react";

import { Checkbox } from "@backend/components/ui/checkbox";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@backend/components/ui/table";
import { cn } from "@backend/lib/utils";

const RowSelectionContext = createContext(null);
const selectionCellClass = "max-w-none px-2 text-center md:px-2";

function normalizeColumn(column, index) {
    if (typeof column === "string") {
        return {
            key: `${column}-${index}`,
            label: column,
        };
    }

    return {
        key: column.key || column.label || index,
        label: column.label || column.name || "",
        width: column.width,
        minWidth: column.minWidth,
        className: column.className,
        headerClassName: column.headerClassName,
    };
}

function getPixelSize(size) {
    if (typeof size === "number") return size;
    if (typeof size !== "string" || !size.endsWith("px")) return 0;

    return Number(size.replace("px", "")) || 0;
}

export function DataTableRow({ children, className, ...props }) {
    const selectionCell = useContext(RowSelectionContext);

    return (
        <TableRow
            className={cn(
                "common-table-row border-b last:border-b-0 common-border-color dark-text",
                className
            )}
            {...props}
        >
            <RowSelectionContext.Provider value={null}>
                {selectionCell}
                {children}
            </RowSelectionContext.Provider>
        </TableRow>
    );
}

export function DataTableCell({ className, truncate = false, ...props }) {
    return (
        <TableCell
            className={cn(
                "common-table-row-info max-w-0 dark-text",
                truncate && "truncate",
                className
            )}
            {...props}
        />
    );
}

const DataTableSkeleton = memo(function DataTableSkeleton({ columns, rows }) {
    return Array.from({ length: rows }).map((_, rowIndex) => (
        <TableRow
            key={`table-skeleton-${rowIndex}`}
            className="common-table-row border-b last:border-b-0 common-border-color hover:bg-transparent"
        >
            {columns.map((column, columnIndex) => (
                <TableCell
                    key={`${column.key}-${columnIndex}`}
                    className="common-table-row-info overflow-hidden"
                >
                    <div
                        className={cn(
                            "h-4 w-full animate-pulse rounded bg-cGray100 dark:bg-cDarkGray",
                            columnIndex === columns.length - 1 && "ml-auto"
                        )}
                    />
                </TableCell>
            ))}
        </TableRow>
    ));
});

const DataTable = memo(function DataTable({
    columns = [],
    data = [],
    loading = false,
    skeletonRows = 5,
    notFoundMessage = "No data found.",
    rowKey,
    renderRow,
    renderBody,
    children,
    className,
    tableClassName = "min-w-full table-fixed",
    tableStyle,
    headerClassName,
    bodyClassName,
    selection,
    footer,
}) {
    const normalizedColumns = useMemo(() => {
        const dataColumns = columns.map(normalizeColumn);

        if (!selection) return dataColumns;

        return [
            {
                key: "__selection",
                label: (
                    <div className="flex items-center justify-center">
                        <Checkbox
                            checked={
                                selection.isPageSelected
                                    ? true
                                    : selection.isPagePartiallySelected
                                      ? "indeterminate"
                                      : false
                            }
                            disabled={selection.disabled || data.length === 0}
                            onCheckedChange={(checked) => selection.togglePage(checked === true)}
                            aria-label={selection.selectAllLabel || "Select all rows on this page"}
                            title={selection.selectAllLabel || "Select all rows on this page"}
                        />
                    </div>
                ),
                width: "44px",
                className: selectionCellClass,
                headerClassName: "overflow-visible text-clip",
            },
            ...dataColumns,
        ];
    }, [columns, data.length, selection]);
    const colSpan = Math.max(normalizedColumns.length, 1);
    const items = useMemo(() => (Array.isArray(data) ? data : []), [data]);
    const hasData = items.length > 0;
    const tableMinWidth = useMemo(() => {
        const totalPixelWidth = normalizedColumns.reduce(
            (total, column) =>
                total + Math.max(getPixelSize(column.width), getPixelSize(column.minWidth)),
            0
        );

        return totalPixelWidth > 0 ? `${totalPixelWidth}px` : undefined;
    }, [normalizedColumns]);

    const rows = useMemo(() => {
        const withSelection = (renderedRow, item, index) => {
            if (!selection || !isValidElement(renderedRow)) return renderedRow;

            const id = selection.getId ? selection.getId(item) : item?.id;
            const selectionCell = (
                <DataTableCell className={selectionCellClass}>
                    <div className="flex items-center justify-center">
                        <Checkbox
                            checked={selection.isSelected(id)}
                            disabled={selection.disabled || selection.isRowDisabled?.(item)}
                            onCheckedChange={(checked) => selection.toggleOne(id, checked === true)}
                            aria-label={`Select ${selection.entityName || "row"}`}
                            title={`Select ${selection.entityName || "row"}`}
                        />
                    </div>
                </DataTableCell>
            );

            return (
                <RowSelectionContext.Provider key={renderedRow.key ?? id ?? index} value={selectionCell}>
                    {renderedRow}
                </RowSelectionContext.Provider>
            );
        };

        if (loading && !hasData) {
            return <DataTableSkeleton columns={normalizedColumns} rows={skeletonRows} />;
        }

        // renderRow: normal CRUD tables; DataTable maps data and keeps skeleton/empty state.
        if (hasData && renderRow) {
            return items.map((item, index) => withSelection(renderRow(item, index), item, index));
        }

        // renderBody: advanced bodies like grouped rows, summary rows, or expandable sections.
        if (renderBody) {
            return renderBody({ data: items, columns: normalizedColumns, colSpan });
        }
        // children: fully manual rows for one-off tables that still need the shared table shell.
        if (children) {
            return children;
        }

        if (hasData) {
            return items.map((item, index) => (
                withSelection(<DataTableRow key={rowKey ? rowKey(item, index) : item?.id || index}>
                    {normalizedColumns.filter((column) => column.key !== "__selection").map((column) => (
                        <TableCell key={column.key} className="overflow-hidden text-ellipsis">
                            {item?.[column.key] ?? "-"}
                        </TableCell>
                    ))}
                </DataTableRow>, item, index)
            ));
        }

        return (
            <TableRow className="hover:bg-transparent">
                <TableCell colSpan={colSpan} className="py-10 text-center text-cTextLightGray">
                    {notFoundMessage}
                </TableCell>
            </TableRow>
        );
    }, [
        children,
        colSpan,
        hasData,
        items,
        loading,
        normalizedColumns,
        notFoundMessage,
        renderBody,
        renderRow,
        rowKey,
        selection,
        skeletonRows,
    ]);

    return (
        <div
            className={cn(
                "data-table-shell overflow-x-auto overflow-y-hidden border common-border-color bg-white shadow-sales-report dark:bg-cDarkView",
                className
            )}
            aria-busy={loading}
        >
            <Table
                className={tableClassName}
                style={{
                    minWidth: tableMinWidth,
                    ...tableStyle,
                }}
            >
                <colgroup>
                    {normalizedColumns.map((column) => (
                        <col
                            key={column.key}
                            style={{
                                width: column.width || column.minWidth,
                                minWidth: column.minWidth,
                            }}
                        />
                    ))}
                </colgroup>
                <TableHeader
                    className={cn("bg-cGray50 text-cBlack300 dark:bg-cDarkGray", headerClassName)}
                >
                    <TableRow className="border-b common-border-color hover:bg-transparent">
                        {normalizedColumns.map((column) => (
                            <TableHead
                                key={column.key}
                                className={cn(
                                    "table-header max-w-0 overflow-hidden text-ellipsis",
                                    column.className,
                                    column.headerClassName
                                )}
                            >
                                {column.label}
                            </TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody className={cn("bg-white dark:bg-cDarkView", bodyClassName)}>
                    {rows}
                </TableBody>
            </Table>
            {footer}
        </div>
    );
});

export default DataTable;
