const EDGE_SIZE = 6;
const MIN_COLUMN_WIDTH = 48;
const MIN_ROW_HEIGHT = 28;

const getCell = (target, root) => {
    const cell = target instanceof Element ? target.closest('td, th') : null;
    return cell && root.contains(cell) ? cell : null;
};

const getResizeIntent = (event, cell) => {
    const rect = cell.getBoundingClientRect();
    const leftDistance = Math.abs(rect.left - event.clientX);
    const rightDistance = Math.abs(rect.right - event.clientX);
    const bottomDistance = Math.abs(rect.bottom - event.clientY);
    const columnDistance = Math.min(leftDistance, rightDistance);

    if (columnDistance <= EDGE_SIZE && columnDistance <= bottomDistance) {
        if (rightDistance <= leftDistance) return 'column-right';
        if (cell.cellIndex > 0) return 'column-left';
    }
    if (bottomDistance <= EDGE_SIZE) return 'row';
    return null;
};

const cellsInColumn = (table, columnIndex) => Array.from(table.rows)
    .map((row) => row.cells[columnIndex])
    .filter(Boolean);

const setColumnWidth = (table, columnIndex, width) => {
    cellsInColumn(table, columnIndex).forEach((cell) => {
        cell.style.width = `${Math.round(width)}px`;
    });
};

const prepareColumns = (table) => {
    const referenceRow = Array.from(table.rows).find((row) => row.cells.length > 0);
    if (!referenceRow) return [];

    const widths = Array.from(referenceRow.cells, (cell) => cell.getBoundingClientRect().width);
    widths.forEach((width, index) => setColumnWidth(table, index, width));
    table.style.tableLayout = 'fixed';
    table.style.width = `${Math.round(table.getBoundingClientRect().width)}px`;
    return widths;
};

export const pasteHtmlWithTableDimensions = (quill, html) => {
    const source = String(html || '');
    if (!/<table\b/i.test(source)) {
        quill.clipboard.dangerouslyPasteHTML(source, 'silent');
        return;
    }
    const parsed = new DOMParser().parseFromString(source, 'text/html');
    const dimensions = Array.from(parsed.body.querySelectorAll('table'), (table) => ({
        width: table.style.width,
        tableLayout: table.style.tableLayout,
        rows: Array.from(table.rows, (row) => ({
            height: row.style.height,
            cells: Array.from(row.cells, (cell) => ({
                width: cell.style.width,
                height: cell.style.height,
                backgroundColor: cell.style.backgroundColor,
                color: cell.style.color,
                padding: cell.style.padding,
                borderColor: cell.style.borderColor,
                borderWidth: cell.style.borderWidth,
                borderStyle: cell.style.borderStyle,
                textAlign: cell.style.textAlign,
                verticalAlign: cell.style.verticalAlign,
            })),
        })),
    }));

    quill.clipboard.dangerouslyPasteHTML(source, 'silent');

    Array.from(quill.root.querySelectorAll('table')).forEach((table, tableIndex) => {
        const savedTable = dimensions[tableIndex];
        if (!savedTable) return;

        if (savedTable.width) table.style.width = savedTable.width;
        if (savedTable.tableLayout) table.style.tableLayout = savedTable.tableLayout;

        Array.from(table.rows).forEach((row, rowIndex) => {
            const savedRow = savedTable.rows[rowIndex];
            if (!savedRow) return;
            if (savedRow.height) row.style.height = savedRow.height;

            Array.from(row.cells).forEach((cell, cellIndex) => {
                const savedCell = savedRow.cells[cellIndex];
                if (!savedCell) return;
                if (savedCell.width) cell.style.width = savedCell.width;
                if (savedCell.height) cell.style.height = savedCell.height;
                if (savedCell.backgroundColor) cell.style.backgroundColor = savedCell.backgroundColor;
                if (savedCell.color) cell.style.color = savedCell.color;
                if (savedCell.padding) cell.style.padding = savedCell.padding;
                if (savedCell.borderColor) cell.style.borderColor = savedCell.borderColor;
                if (savedCell.borderWidth) cell.style.borderWidth = savedCell.borderWidth;
                if (savedCell.borderStyle) cell.style.borderStyle = savedCell.borderStyle;
                if (savedCell.textAlign) cell.style.textAlign = savedCell.textAlign;
                if (savedCell.verticalAlign) cell.style.verticalAlign = savedCell.verticalAlign;
            });
        });
    });
};

export const enableTableResizing = (root, onResizeEnd) => {
    let resize = null;

    const setCursor = (cursor = '') => {
        root.classList.toggle('ql-table-column-resize', cursor === 'col-resize');
        root.classList.toggle('ql-table-row-resize', cursor === 'row-resize');
    };

    const handlePointerMove = (event) => {
        if (resize) {
            const delta = resize.mode === 'column'
                ? event.clientX - resize.startPointer
                : event.clientY - resize.startPointer;

            if (resize.mode === 'column') {
                let width = Math.max(MIN_COLUMN_WIDTH, resize.startSize + delta);

                if (resize.nextColumnIndex !== null) {
                    width = Math.min(width, resize.startSize + resize.nextWidth - MIN_COLUMN_WIDTH);
                    const nextWidth = resize.startSize + resize.nextWidth - width;
                    setColumnWidth(resize.table, resize.nextColumnIndex, nextWidth);
                } else {
                    width = Math.min(width, Math.max(MIN_COLUMN_WIDTH, resize.startSize + resize.maxTableWidth - resize.tableWidth));
                    resize.table.style.width = `${Math.round(resize.tableWidth + width - resize.startSize)}px`;
                }

                setColumnWidth(resize.table, resize.columnIndex, width);
            } else {
                const height = Math.max(MIN_ROW_HEIGHT, resize.startSize + delta);
                resize.row.style.height = `${Math.round(height)}px`;
                Array.from(resize.row.cells).forEach((cell) => {
                    cell.style.height = `${Math.round(height)}px`;
                });
            }

            event.preventDefault();
            return;
        }

        const cell = getCell(event.target, root);
        const intent = cell ? getResizeIntent(event, cell) : null;
        setCursor(intent?.startsWith('column') ? 'col-resize' : intent === 'row' ? 'row-resize' : '');
    };

    const finishResize = () => {
        if (!resize) return;
        resize = null;
        document.removeEventListener('pointermove', handlePointerMove);
        setCursor();
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        onResizeEnd?.();
    };

    const handlePointerDown = (event) => {
        if (event.button !== 0) return;

        const cell = getCell(event.target, root);
        const intent = cell ? getResizeIntent(event, cell) : null;
        if (!cell || !intent) return;

        const table = cell.closest('table');
        if (!table) return;
        const mode = intent.startsWith('column') ? 'column' : 'row';

        if (mode === 'column') {
            const widths = prepareColumns(table);
            if (!widths.length) return;
            const columnIndex = intent === 'column-left' ? cell.cellIndex - 1 : cell.cellIndex;
            const nextColumnIndex = columnIndex + 1 < widths.length ? columnIndex + 1 : null;

            resize = {
                mode,
                table,
                columnIndex,
                nextColumnIndex,
                startPointer: event.clientX,
                startSize: widths[columnIndex],
                nextWidth: nextColumnIndex === null ? 0 : widths[nextColumnIndex],
                tableWidth: table.getBoundingClientRect().width,
                maxTableWidth: root.clientWidth - parseFloat(getComputedStyle(root).paddingLeft || 0) - parseFloat(getComputedStyle(root).paddingRight || 0),
            };
        } else {
            resize = {
                mode,
                row: cell.parentElement,
                startPointer: event.clientY,
                startSize: cell.parentElement.getBoundingClientRect().height,
            };
        }

        document.body.style.cursor = mode === 'column' ? 'col-resize' : 'row-resize';
        document.body.style.userSelect = 'none';
        setCursor(mode === 'column' ? 'col-resize' : 'row-resize');
        document.addEventListener('pointermove', handlePointerMove);
        event.preventDefault();
        event.stopPropagation();
    };

    const handlePointerLeave = () => {
        if (!resize) setCursor();
    };

    root.addEventListener('pointermove', handlePointerMove);
    root.addEventListener('pointerdown', handlePointerDown);
    root.addEventListener('pointerleave', handlePointerLeave);
    document.addEventListener('pointerup', finishResize);
    document.addEventListener('pointercancel', finishResize);

    return () => {
        root.removeEventListener('pointermove', handlePointerMove);
        root.removeEventListener('pointerdown', handlePointerDown);
        root.removeEventListener('pointerleave', handlePointerLeave);
        document.removeEventListener('pointerup', finishResize);
        document.removeEventListener('pointercancel', finishResize);
        document.removeEventListener('pointermove', handlePointerMove);
        setCursor();
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
    };
};
