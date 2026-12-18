export const MIN_COLUMN_WIDTH_PERCENT = 8;

export const parsePercentWidth = (rawWidth) => {
    const match = String(rawWidth || '').trim().match(/^(-?\d*\.?\d+)%$/);
    return match ? Number(match[1]) : null;
};

export const parseWidthValue = (raw) => {
    const text = String(raw || '').trim().toLowerCase();

    if (text === 'auto') {
        return { value: 0, unit: 'auto' };
    }

    const unitMatch = text.match(/^(-?\d*\.?\d+)(fr|px|%|em|rem|vh|vw)$/i);
    if (unitMatch) {
        return {
            value: Number(unitMatch[1]),
            unit: unitMatch[2].toLowerCase(),
        };
    }

    return { value: 100, unit: '%' };
};

export const resolveLayoutColumnWidths = (widths = []) => {
    if (!Array.isArray(widths) || widths.length === 0) return [];

    const parsed = widths.map((width) => {
        const text = String(width || '').trim().toLowerCase();
        const frMatch = text.match(/^(-?\d*\.?\d+)fr$/);
        if (frMatch) {
            return { kind: 'fr', value: Number(frMatch[1]) || 1, raw: width || '1fr' };
        }

        const percent = parsePercentWidth(text);
        if (percent !== null) {
            return { kind: 'percent', value: percent, raw: width || '100%' };
        }

        return { kind: 'other', value: null, raw: width || '100%' };
    });

    const rows = [];
    let currentRow = [];
    let fixedPercent = 0;

    parsed.forEach((item, index) => {
        const shouldBreakForPercent =
            item.kind === 'percent' &&
            currentRow.length > 0 &&
            fixedPercent + item.value > 100.0001;

        const shouldBreakForFr =
            item.kind === 'fr' &&
            currentRow.length > 0 &&
            fixedPercent >= 100;

        if (shouldBreakForPercent || shouldBreakForFr) {
            rows.push(currentRow);
            currentRow = [];
            fixedPercent = 0;
        }

        currentRow.push({ ...item, index });
        if (item.kind === 'percent') fixedPercent += item.value;
    });

    if (currentRow.length > 0) rows.push(currentRow);

    const resolved = new Array(widths.length).fill('100%');

    rows.forEach((row) => {
        const fixed = row
            .filter((item) => item.kind === 'percent')
            .reduce((sum, item) => sum + item.value, 0);

        const frItems = row.filter((item) => item.kind === 'fr');
        const frTotal = frItems.reduce((sum, item) => sum + Math.max(0.0001, item.value), 0);
        const remaining = Math.max(0, 100 - fixed);

        row.forEach((item) => {
            if (item.kind === 'percent') {
                resolved[item.index] = `${item.value.toFixed(2)}%`;
                return;
            }

            if (item.kind === 'fr') {
                const value = frTotal > 0 ? (item.value / frTotal) * remaining : 100;
                resolved[item.index] = `${Math.max(0.01, value).toFixed(2)}%`;
                return;
            }

            resolved[item.index] = item.raw || '100%';
        });
    });

    return resolved;
};

const parseLayoutPercent = (rawWidth) => {
    const parsed = parsePercentWidth(rawWidth);
    if (parsed !== null) return parsed;

    const fallback = parseWidthValue(rawWidth);
    if (fallback.unit === '%') return fallback.value;
    return null;
};

export const buildGapAdjustedWidths = (widths = [], gap = 0) => {
    const safeGap = Math.max(0, Number(gap) || 0);
    const percents = widths.map((width) => parseLayoutPercent(width));

    // Keep original widths when any item uses non-percent units (px/rem/em/vw/vh/etc).
    if (percents.some((percent) => percent === null)) {
        return widths;
    }

    const rows = [];
    let currentRow = [];
    let currentTotal = 0;

    percents.forEach((percent, index) => {
        const safePercent = Math.max(0.01, Number(percent) || 0.01);

        if (currentRow.length > 0 && currentTotal + safePercent > 100.0001) {
            rows.push(currentRow);
            currentRow = [];
            currentTotal = 0;
        }

        currentRow.push({ index, percent: safePercent });
        currentTotal += safePercent;
    });

    if (currentRow.length > 0) {
        rows.push(currentRow);
    }

    const nextWidths = new Array(widths.length).fill('100%');

    rows.forEach((row) => {
        const rowPercentTotal = Math.max(0.01, row.reduce((sum, item) => sum + item.percent, 0));
        const rowGapPixels = Math.max(0, row.length - 1) * safeGap;

        row.forEach((item) => {
            const gapShare = rowGapPixels * (item.percent / rowPercentTotal);
            nextWidths[item.index] = `calc(${item.percent.toFixed(2)}% - ${gapShare.toFixed(2)}px)`;
        });
    });

    return nextWidths;
};

export const calculateNextColumnWidth = (existingWidths = []) => {
    const normalizedWidths = resolveLayoutColumnWidths(existingWidths);
    let currentRowTotal = 0;

    normalizedWidths.forEach((width) => {
        const percent = parsePercentWidth(width);

        if (percent === null) {
            currentRowTotal = 100;
            return;
        }

        if (currentRowTotal + percent > 100.0001) {
            currentRowTotal = percent;
            return;
        }

        currentRowTotal += percent;
    });

    const remaining = 100 - currentRowTotal;
    return remaining >= MIN_COLUMN_WIDTH_PERCENT
        ? `${remaining.toFixed(2)}%`
        : '100%';
};

export const resolveColumnRows = (widths = []) => {
    const normalizedWidths = resolveLayoutColumnWidths(widths);
    const rows = [];
    let currentRow = [];
    let currentTotal = 0;

    normalizedWidths.forEach((width, index) => {
        const percent = parsePercentWidth(width);
        const safePercent = percent === null
            ? 100
            : Math.max(0.01, Math.min(100, percent));

        if (currentRow.length > 0 && currentTotal + safePercent > 100.0001) {
            rows.push({ indexes: currentRow, total: currentTotal });
            currentRow = [];
            currentTotal = 0;
        }

        currentRow.push(index);
        currentTotal += safePercent;
    });

    if (currentRow.length > 0) {
        rows.push({ indexes: currentRow, total: currentTotal });
    }

    return { normalizedWidths, rows };
};

export const calculateInlineColumnInsertion = (widths = [], anchorIndex = 0) => {
    const { normalizedWidths, rows } = resolveColumnRows(widths);
    const safeAnchorIndex = Math.max(
        0,
        Math.min(Number(anchorIndex) || 0, Math.max(0, normalizedWidths.length - 1))
    );
    const anchorRow = rows.find((row) => row.indexes.includes(safeAnchorIndex));
    const rowEndIndex = anchorRow
        ? Math.max(...anchorRow.indexes) + 1
        : safeAnchorIndex + 1;
    const remainingWidth = anchorRow ? Math.max(0, 100 - anchorRow.total) : 100;

    if (remainingWidth >= MIN_COLUMN_WIDTH_PERCENT) {
        return {
            newWidth: `${remainingWidth.toFixed(2)}%`,
            rowEndIndex,
            startNewRow: false,
        };
    }

    return {
        newWidth: '100%',
        rowEndIndex,
        startNewRow: true,
    };
};
